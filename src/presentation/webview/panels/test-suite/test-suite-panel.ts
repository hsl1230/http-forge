/**
 * Test Suite Panel
 * 
 * Provides UI for running Test Suites with statistics.
 * Supports multi-collection requests.
 */

import { ITestSuiteStore, ResultStorageService, TestSuite, TestSuiteService, TestSuiteStore, isHookSuiteRef, loadSuiteReferencePreview, migrateLegacyNodeScripts, resolveSuiteRef, suiteRefForSuite } from '@http-forge/core';
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { getServiceContainer } from '../../../../infrastructure/services/service-container';
import { WebviewMessageRouter, WebviewMessenger } from '../../shared-interfaces';
import { ScriptFormatHandler } from '../../shared/script-format-handler';
import {
    BrowseDataHandler,
    EditRequestHandler,
    ExportHandler,
    FlowNodesHandler,
    HistoryHandler,
    ReadyHandler,
    RunDiagnosisHandler,
    SaveHandler,
    SuiteFileHandler,
    SuiteRunHandler,
} from './handlers';
import { getSuiteDir, listExternalRefs, normalizeBlockRef, normalizeScriptName } from './external-refs';

export class TestSuitePanel {
    public static currentPanel: TestSuitePanel | undefined;
    public static readonly viewType = 'httpForge.testSuite';

    /** All open suite/block panels, so a saved block can refresh its parents. */
    private static readonly openPanels = new Set<TestSuitePanel>();

    private readonly _panel: vscode.WebviewPanel;
    private readonly _extensionUri: vscode.Uri;
    private readonly _messenger: WebviewMessenger;
    private readonly _suiteStore: ITestSuiteStore;
    private readonly _testSuiteService: TestSuiteService;
    private readonly _router: WebviewMessageRouter;
    private readonly _readyHandler: ReadyHandler;
    private readonly _envConfigService: any;
    private readonly _configService: any;
    private readonly _resultStorage: ResultStorageService;
    private _disposables: vscode.Disposable[] = [];
    private _isDirty: boolean = false;
    private _cachedSuiteState: any = null;
    private _suiteDir: string | undefined;

    /**
     * Notify open panels that external block files changed. Each panel refreshes
     * only the matching external block nodes (it does not reload the whole suite),
     * so unrelated unsaved edits are preserved.
     */
    public static notifyExternalContentChanged(changedPaths: string[]): void {
        if (changedPaths.length === 0) return;
        for (const panel of TestSuitePanel.openPanels) {
            panel.refreshExternalBlocks(changedPaths);
        }
    }

    /** Notify every open suite/block panel that the selected environment changed. */
    public static notifyEnvironmentChanged(environment: string): void {
        for (const panel of TestSuitePanel.openPanels) {
            panel.notifyEnvironmentChange(environment);
        }
    }

    private refreshExternalBlocks(changedPaths: string[]): void {
        if (!this._suiteDir) return;
        const suiteDir = this._suiteDir.replace(/\\/g, '/').replace(/\/+$/, '');
        const blockRefs = new Set<string>();
        for (const changedPath of changedPaths) {
            const normalized = String(changedPath).replace(/\\/g, '/');
            if (!normalized.startsWith(`${suiteDir}/`)) continue;
            const rel = normalized.slice(suiteDir.length + 1);
            if (rel.startsWith('blocks/') && rel.endsWith('.block.json')) {
                blockRefs.add(rel);
            }
        }
        if (blockRefs.size === 0) return;
        this._messenger.postMessage({
            type: 'refreshExternalBlocks',
            blockRefs: Array.from(blockRefs)
        });
    }

    /** Latest completed run start time (ms) for the panel's suite, if any. */
    private async latestRunTime(): Promise<number | undefined> {
        const suite = this._suiteStore.getSuite();
        if (!suite?.id) return undefined;
        try {
            const runs = await this._resultStorage.listRuns(suite.id);
            const times = runs
                .filter((run) => run.status !== 'running')
                .map((run) => Date.parse(run.startTime))
                .filter((time) => Number.isFinite(time));
            return times.length ? Math.max(...times) : undefined;
        } catch {
            return undefined;
        }
    }

    /**
     * Resolve a Suite Ref for editor validation without materializing content.
     * `lastRunAt` enables the "changed since the last run" marker; per-keystroke
     * validation omits it to avoid listing run manifests on every edit.
     */
    private async validateSuiteRefValue(
        ref: string,
        lastRunAt?: number
    ): Promise<{
        valid: boolean;
        ref?: string;
        suiteId?: string;
        name?: string;
        modifiedAt?: number;
        stale?: boolean;
        error?: string;
    }> {
        const trimmed = String(ref ?? '').trim();
        if (!trimmed) return { valid: false, error: 'Suite Ref is required' };
        const resolved = resolveSuiteRef(this._configService.getSuitesPath(), trimmed);
        if (!resolved) return { valid: false, error: `Suite not found: "${trimmed}"` };
        if (isHookSuiteRef(resolved.ref)) {
            return { valid: false, error: 'Hook suites cannot be referenced by a suite node' };
        }
        let name = resolved.ref;
        try {
            const data = JSON.parse(fs.readFileSync(resolved.filePath, 'utf-8'));
            if (typeof data?.name === 'string' && data.name) name = data.name;
        } catch {
            // keep the ref as the display name
        }
        let modifiedAt: number | undefined;
        try {
            modifiedAt = fs.statSync(resolved.filePath).mtimeMs;
        } catch {
            // mtime is best-effort
        }
        const suites = await this._testSuiteService.getAllSuites();
        const suite = suites.find((entry) => suiteRefForSuite(entry) === resolved.ref);
        const stale = lastRunAt !== undefined && modifiedAt !== undefined && modifiedAt > lastRunAt;
        return { valid: true, ref: resolved.ref, suiteId: suite?.id, name, modifiedAt, stale };
    }

    /**
     * Resolve the owning suite directory from a block file path. Block files may
     * be nested (`blocks/sub/x.block.json`), so strip at the `blocks` segment
     * rather than naive double-dirname.
     */
    private suiteDirForBlock(blockPath: string): string {
        const parts = blockPath.split(/[\\/]/);
        const blocksIndex = parts.lastIndexOf('blocks');
        return blocksIndex > 0
            ? parts.slice(0, blocksIndex).join(path.sep)
            : path.dirname(path.dirname(blockPath));
    }

    /**
     * Create or show the Test Suite panel
     */
    private static panelTitle(suite: TestSuite): string {
        if (suite.externalBlockPath) return `Block: ${suite.name}`;
        if (suite.isTemporary) return `Generated Plan: ${suite.name}`;
        return `Test Suite: ${suite.name}`;
    }

    public static createOrShow(
        extensionUri: vscode.Uri, 
        suite: TestSuite,
        testSuiteService: TestSuiteService,
        options?: { forceNew?: boolean }
    ): TestSuitePanel {
        const column = vscode.window.activeTextEditor
            ? vscode.window.activeTextEditor.viewColumn
            : undefined;

        // If we already have a panel, show it and update suite. Never hijack a
        // panel that is editing an external block in place (its unsaved edits
        // belong to that block file).
        const currentIsBlockEditor = !!TestSuitePanel.currentPanel?._suiteStore
            .getSuite()?.externalBlockPath;
        if (TestSuitePanel.currentPanel && !options?.forceNew && !currentIsBlockEditor) {
            TestSuitePanel.currentPanel._panel.reveal(column);
            TestSuitePanel.currentPanel.setSuite(suite);
            return TestSuitePanel.currentPanel;
        }

        // Create a new panel
        const panel = vscode.window.createWebviewPanel(
            TestSuitePanel.viewType,
            TestSuitePanel.panelTitle(suite),
            column || vscode.ViewColumn.One,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [
                    vscode.Uri.joinPath(extensionUri, 'resources'),
                    vscode.Uri.joinPath(extensionUri, 'out')
                ]
            }
        );
        panel.iconPath = vscode.Uri.joinPath(extensionUri, 'resources', 'icons', 'suite.svg');

        TestSuitePanel.currentPanel = new TestSuitePanel(
            panel, 
            extensionUri, 
            suite,
            testSuiteService
        );
        return TestSuitePanel.currentPanel;
    }

    /**
     * Revive panel from serialized state
     */
    public static revive(
        panel: vscode.WebviewPanel, 
        extensionUri: vscode.Uri,
        testSuiteService: TestSuiteService
    ): void {
        // Note: Suite will need to be reloaded
        TestSuitePanel.currentPanel = new TestSuitePanel(
            panel, 
            extensionUri, 
            undefined,
            testSuiteService
        );
    }

    private constructor(
        panel: vscode.WebviewPanel,
        extensionUri: vscode.Uri,
        pendingSuite: TestSuite | undefined,
        testSuiteService: TestSuiteService
    ) {
        this._panel = panel;
        this._extensionUri = extensionUri;
        
        // Create messenger for webview communication
        this._messenger = new WebviewMessenger(panel);
        
        // Get services from container
            const container = getServiceContainer();
            const collectionService = container.collection;
            this._suiteStore = new TestSuiteStore(collectionService);
            this._testSuiteService = testSuiteService;
        
        // Create and configure message router
        this._router = new WebviewMessageRouter();
        const envConfigService = container.environmentConfig;
        this._envConfigService = envConfigService;
        const dataFileParser = container.dataFileParser;
        const configService = container.config;
        this._configService = configService;
        this._resultStorage = new ResultStorageService(configService);
        
        // Create handlers
        this._readyHandler = new ReadyHandler(
            envConfigService, 
            this._suiteStore,
            testSuiteService,
            () => this.loadGlobalsTypes(),
            (suite) => listExternalRefs(getSuiteDir(configService.getSuitesPath(), suite)),
            () => this.getAiCompletionSettings()
        );
        
        if (pendingSuite) {
            this._suiteStore.setSuite(pendingSuite);
            const suiteDir = pendingSuite.suiteDirOverride
                || getSuiteDir(configService.getSuitesPath(), pendingSuite);
            this._suiteDir = suiteDir;
            this._suiteStore.setSuiteDir(suiteDir);
            this._readyHandler.setPendingSuite(pendingSuite);
        }

        TestSuitePanel.openPanels.add(this);
        
        const suiteRunHandler = new SuiteRunHandler(
            dataFileParser,
            this._suiteStore,
            configService,
            envConfigService
        );
        
        const saveHandler = new SaveHandler(
            testSuiteService,
            this._suiteStore,
            configService,
            (blockPath) => TestSuitePanel.notifyExternalContentChanged([blockPath])
        );
        
        const browseDataHandler = new BrowseDataHandler();
        const exportHandler = new ExportHandler();
        const historyHandler = new HistoryHandler(
            this._resultStorage,
            this._suiteStore
        );
        const editRequestHandler = new EditRequestHandler(
            this._suiteStore,
            testSuiteService
        );
        const suiteFileHandler = new SuiteFileHandler(
            testSuiteService,
            this._suiteStore,
            (suite: TestSuite) => this.setSuite(suite),
            () => this._panel.dispose()
        );
        
        // Register handlers with router
        this._router.registerHandlers([
            this._readyHandler,
            suiteRunHandler,
            saveHandler,
            browseDataHandler,
            exportHandler,
            historyHandler,
            new RunDiagnosisHandler(this._resultStorage, this._suiteStore, getServiceContainer().collection),
            editRequestHandler,
            suiteFileHandler,
            new FlowNodesHandler(this._suiteStore),
            new ScriptFormatHandler()
        ]);

        // Set the webview's initial HTML content
        this._update();

        // Listen for when the panel is disposed
        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

        // Handle messages from the webview using router
        this._panel.webview.onDidReceiveMessage(
            async (message) => {
                // Track dirty state from webview
                if (message.type === 'dirtyStateChanged') {
                    this._isDirty = message.isDirty;
                    if (message.suiteState) {
                        this._cachedSuiteState = message.suiteState;
                    }
                    return;
                }

                // Create external block file
                if (message.command === 'createSuiteBlock') {
                    try {
                        const suite = this._suiteStore.getSuite();
                        if (!suite) return;
                        const suiteDir = suite.suiteDirOverride
                            || getSuiteDir(this._configService.getSuitesPath(), suite);
                        // Normalize blockRef
                        let blockRef = (message.blockRef || 'new-block').replace(/^\.\//, '');
                        if (!blockRef.includes('/') && !blockRef.endsWith('.block.json')) {
                            blockRef = `blocks/${blockRef}.block.json`;
                        } else if (!blockRef.endsWith('.block.json')) {
                            blockRef = blockRef + '.block.json';
                        }
                        if (!blockRef.startsWith('blocks/')) {
                            blockRef = 'blocks/' + blockRef;
                        }
                        const blockPath = path.join(suiteDir, blockRef);
                        fs.mkdirSync(path.dirname(blockPath), { recursive: true });
                        if (!fs.existsSync(blockPath)) {
                            const name = blockRef.replace(/^blocks\//, '').replace(/\.block\.json$/, '');
                            fs.writeFileSync(blockPath, JSON.stringify({
                                id: name,
                                name: name,
                                nodes: []
                            }, null, 2), 'utf-8');
                        }
                        this._messenger.postMessage({ type: 'suiteBlockCreated', blockRef });
                    } catch (err: any) {
                        this._messenger.postMessage({ type: 'suiteBlockCreated', blockRef: message.blockRef, error: err?.message });
                    }
                    return;
                }

                // Suite Ref autocomplete + validity for the node editor.
                if (message.command === 'getSuiteRefContext') {
                    try {
                        const suites = (await this._testSuiteService.getAllSuites())
                            .filter((suite: any) => !suite.isTemporary);
                        const available = suites.map((suite: any) => ({
                            ref: suiteRefForSuite(suite),
                            name: suite.name,
                        }));
                        const lastRunAt = await this.latestRunTime();
                        const status: Record<string, unknown> = {};
                        for (const ref of (Array.isArray(message.refs) ? message.refs : [])) {
                            const trimmed = String(ref ?? '').trim();
                            if (trimmed) status[trimmed] = await this.validateSuiteRefValue(trimmed, lastRunAt);
                        }
                        this._messenger.postMessage({ type: 'suiteRefContext', available, status });
                    } catch (err: any) {
                        this._messenger.postMessage({
                            type: 'suiteRefContext',
                            available: [],
                            status: {},
                            error: err?.message,
                        });
                    }
                    return;
                }

                // Validate a Suite Ref while the user edits it.
                if (message.command === 'validateSuiteRef') {
                    this._messenger.postMessage({
                        type: 'suiteRefValidated',
                        requestId: message.requestId,
                        ref: message.ref,
                        ...(await this.validateSuiteRefValue(message.ref || '')),
                    });
                    return;
                }

                // Read-only preview of a referenced suite (`type: "suite"` node).
                if (message.command === 'loadSuiteRef') {
                    try {
                        const preview = loadSuiteReferencePreview(
                            this._configService.getSuitesPath(),
                            message.suiteRef || ''
                        );
                        if (!preview) {
                            this._messenger.postMessage({
                                type: 'suiteRefLoaded',
                                pathKey: message.pathKey,
                                suiteRef: message.suiteRef,
                                error: `Suite reference not found: "${message.suiteRef || ''}"`,
                            });
                        } else {
                            this._messenger.postMessage({
                                type: 'suiteRefLoaded',
                                pathKey: message.pathKey,
                                suiteRef: message.suiteRef,
                                ref: preview.ref,
                                name: preview.name,
                                nodes: preview.nodes,
                            });
                        }
                    } catch (err: any) {
                        this._messenger.postMessage({
                            type: 'suiteRefLoaded',
                            pathKey: message.pathKey,
                            suiteRef: message.suiteRef,
                            error: err?.message || 'Failed to load the referenced suite',
                        });
                    }
                    return;
                }

                // Open a referenced suite in its own panel (exact ref resolution).
                if (message.command === 'openSuiteRef') {
                    try {
                        const result = await this.validateSuiteRefValue(message.suiteRef || '');
                        if (!result.valid) {
                            vscode.window.showErrorMessage(result.error || 'Suite reference not found');
                            return;
                        }
                        const target = result.suiteId
                            ? await this._testSuiteService.getSuite(result.suiteId)
                            : undefined;
                        if (!target) {
                            vscode.window.showErrorMessage(`Referenced suite "${message.suiteRef}" was not found`);
                            return;
                        }
                        TestSuitePanel.createOrShow(this._extensionUri, target, this._testSuiteService, { forceNew: true });
                    } catch (err: any) {
                        vscode.window.showErrorMessage(err?.message || 'Failed to open the referenced suite');
                    }
                    return;
                }

                // Load external block file
                if (message.command === 'loadSuiteBlock') {
                    try {
                        const suite = this._suiteStore.getSuite();
                        if (!suite) return;
                        const suiteDir = suite.suiteDirOverride
                            || getSuiteDir(this._configService.getSuitesPath(), suite);
                        let blockRef = (message.blockRef || '').replace(/^\.\//, '');
                        if (!blockRef.includes('/') && !blockRef.endsWith('.block.json')) {
                            blockRef = `blocks/${blockRef}.block.json`;
                        } else if (!blockRef.endsWith('.block.json')) {
                            blockRef = blockRef + '.block.json';
                        }
                        if (!blockRef.startsWith('blocks/')) {
                            blockRef = 'blocks/' + blockRef;
                        }
                        const blockPath = path.join(suiteDir, blockRef);
                        if (fs.existsSync(blockPath)) {
                            const blockData = JSON.parse(fs.readFileSync(blockPath, 'utf-8'));
                            this._messenger.postMessage({
                                type: 'suiteBlockLoaded',
                                blockRef: message.blockRef,
                                pathKey: message.pathKey,
                                nodes: migrateLegacyNodeScripts(blockData.nodes),
                            });
                        } else {
                            this._messenger.postMessage({
                                type: 'suiteBlockLoaded',
                                blockRef: message.blockRef,
                                pathKey: message.pathKey,
                                nodes: [],
                                error: 'Block file not found',
                            });
                        }
                    } catch (err: any) {
                        this._messenger.postMessage({
                            type: 'suiteBlockLoaded',
                            blockRef: message.blockRef,
                            pathKey: message.pathKey,
                            nodes: [],
                            error: err?.message,
                        });
                    }
                    return;
                }

                // Create external script file
                if (message.command === 'createSuiteScript') {
                    try {
                        const suite = this._suiteStore.getSuite();
                        if (!suite) return;
                        const suiteDir = suite.suiteDirOverride
                            || getSuiteDir(this._configService.getSuitesPath(), suite);
                        const scriptRef = message.scriptRef || 'setup';
                        const scriptName = normalizeScriptName(scriptRef);
                        const scriptPath = path.join(suiteDir, 'scripts', scriptName);
                        fs.mkdirSync(path.dirname(scriptPath), { recursive: true });
                        if (!fs.existsSync(scriptPath)) {
                            fs.writeFileSync(scriptPath, '', 'utf-8');
                        }
                        this._messenger.postMessage({ type: 'suiteScriptCreated', scriptRef: scriptName });
                    } catch (err: any) {
                        this._messenger.postMessage({ type: 'suiteScriptCreated', scriptRef: message.scriptRef, error: err?.message });
                    }
                    return;
                }

                // Load external script file
                if (message.command === 'loadSuiteScript') {
                    try {
                        const suite = this._suiteStore.getSuite();
                        if (!suite) return;
                        const suiteDir = suite.suiteDirOverride
                            || getSuiteDir(this._configService.getSuitesPath(), suite);
                        const scriptRef = message.scriptRef || '';
                        const scriptName = normalizeScriptName(scriptRef);
                        const scriptPath = path.join(suiteDir, 'scripts', scriptName);
                        if (fs.existsSync(scriptPath)) {
                            const scriptContent = fs.readFileSync(scriptPath, 'utf-8');
                            this._messenger.postMessage({
                                type: 'suiteScriptLoaded',
                                scriptRef: scriptName,
                                pathKey: message.pathKey,
                                content: scriptContent,
                            });
                        } else {
                            this._messenger.postMessage({
                                type: 'suiteScriptLoaded',
                                scriptRef: scriptName,
                                pathKey: message.pathKey,
                                content: '',
                                error: 'Script file not found',
                            });
                        }
                    } catch (err: any) {
                        this._messenger.postMessage({
                            type: 'suiteScriptLoaded',
                            scriptRef: message.scriptRef,
                            pathKey: message.pathKey,
                            content: '',
                            error: err?.message,
                        });
                    }
                    return;
                }

                // Open external block file in a new Test Suite panel
                if (message.command === 'openSuiteBlock') {
                    try {
                        const suite = this._suiteStore.getSuite();
                        if (!suite) return;
                        const suiteDir = suite.suiteDirOverride
                            || getSuiteDir(this._configService.getSuitesPath(), suite);
                        const blockRef = normalizeBlockRef(message.blockRef || '');
                        const blockPath = path.join(suiteDir, blockRef);
                        if (fs.existsSync(blockPath)) {
                            const blockData = JSON.parse(fs.readFileSync(blockPath, 'utf-8'));
                            // Edit the block file in place in a dedicated panel that shares the
                            // parent suite directory for external script/block resolution.
                            const blockSuite: TestSuite = {
                                id: blockData.id || path.basename(blockRef, '.block.json'),
                                name: blockData.name || path.basename(blockRef, '.block.json'),
                                nodes: migrateLegacyNodeScripts(blockData.nodes),
                                scripts: suite.scripts,
                                config: suite.config,
                                isTemporary: true,
                                createdAt: Date.now(),
                                updatedAt: Date.now(),
                                suiteDirOverride: suiteDir,
                                externalBlockPath: blockPath,
                            };
                            // Reuse this panel's service so no extra fs.watch is created.
                            TestSuitePanel.createOrShow(this._extensionUri, blockSuite, this._testSuiteService, { forceNew: true });
                        }
                    } catch (err: any) {
                        console.error('[TestSuitePanel] Failed to open block:', err);
                    }
                    return;
                }

                // Open external script file in VS Code editor
                if (message.command === 'openSuiteScript') {
                    try {
                        const suite = this._suiteStore.getSuite();
                        if (!suite) return;
                        const suiteDir = suite.suiteDirOverride
                            || getSuiteDir(this._configService.getSuitesPath(), suite);
                        const scriptRef = message.scriptRef || '';
                        const scriptName = normalizeScriptName(scriptRef);
                        const scriptPath = path.join(suiteDir, 'scripts', scriptName);
                        if (fs.existsSync(scriptPath)) {
                            const uri = vscode.Uri.file(scriptPath);
                            await vscode.window.showTextDocument(uri, { preview: false });
                        } else {
                            // Create the file first
                            fs.mkdirSync(path.dirname(scriptPath), { recursive: true });
                            fs.writeFileSync(scriptPath, '', 'utf-8');
                            const uri = vscode.Uri.file(scriptPath);
                            await vscode.window.showTextDocument(uri, { preview: false });
                        }
                    } catch (err: any) {
                        console.error('[TestSuitePanel] Failed to open script:', err);
                    }
                    return;
                }

                // AI inline completion for script editors
                if (message.command === 'aiCompleteScript') {
                    const isAuto = message.auto === true;
                    const requestId = typeof message.requestId === 'string' ? message.requestId : undefined;
                    try {
                        const [{ resolveAiProvider }, { completeScriptWithAi }] = await Promise.all([
                            import('../../../../infrastructure/ai-provider-factory'),
                            import('../../../../infrastructure/ai-script-completion'),
                        ]);
                        const provider = await resolveAiProvider();
                        const completion = await completeScriptWithAi(
                            {
                                scriptType: message.scriptType,
                                content: message.content,
                                cursorLine: message.cursorLine,
                            },
                            provider,
                        );
                        this._messenger.postMessage(isAuto
                            ? { type: 'aiInlineCompletion', requestId, scriptType: message.scriptType, completion }
                            : { command: 'aiScriptCompletion', scriptType: message.scriptType, completion });
                    } catch (err: any) {
                        this._messenger.postMessage(isAuto
                            ? { type: 'aiInlineCompletion', requestId, scriptType: message.scriptType, completion: '', error: err?.message ?? 'AI completion failed.' }
                            : { command: 'aiScriptCompletion', scriptType: message.scriptType, completion: '', error: err?.message ?? 'AI completion failed.' });
                    }
                    return;
                }

                await this._router.route(message, this._messenger);
            },
            null,
            this._disposables
        );
    }

    /**
     * Set the suite to display/run
     */
    public setSuite(suite: TestSuite): void {
        this._suiteStore.setSuite(suite);
        const suiteDir = suite.suiteDirOverride
            || getSuiteDir(this._configService.getSuitesPath(), suite);
        this._suiteDir = suiteDir;
        this._suiteStore.setSuiteDir(suiteDir);
        this._readyHandler.setPendingSuite(suite);
        this._panel.title = TestSuitePanel.panelTitle(suite);
        
        // Resolve requests with full data (same as ReadyHandler does)
        const requests = this._suiteStore.getResolvedRequests();
        
        const externalRefs = listExternalRefs(suiteDir);

        // Send to webview for display with resolved requests
        this._messenger.postMessage({
            type: 'setSuite',
            suite,
            requests,
            globalsTypes: this.loadGlobalsTypes(),
            scripts: externalRefs.scripts,
            blocks: externalRefs.blocks
        });
    }

    /**
     * Inline autocomplete settings passed to the flow editor's Monaco provider.
     */
    private getAiCompletionSettings(): { enabled: boolean; triggerMode: string } {
        const cfg = vscode.workspace.getConfiguration('httpForge');
        return {
            enabled: cfg.get<boolean>('ai.autocomplete.enabled', false),
            triggerMode: cfg.get<string>('ai.autocomplete.triggerMode', 'debounced'),
        };
    }

    /**
     * Load the HTTP Forge script globals type definitions (.d.ts) for Monaco.
     */
    private loadGlobalsTypes(): string {
        // 1. Try workspace copy
        try {
            const container = getServiceContainer();
            const collectionsPath = container.config?.getCollectionsPath?.();
            if (collectionsPath) {
                const forgeRoot = path.basename(path.dirname(collectionsPath)) === 'assets'
                    ? path.dirname(path.dirname(collectionsPath))
                    : path.dirname(collectionsPath);
                const wsPath = path.join(forgeRoot, 'assets', 'http-forge-globals.d.ts');
                if (fs.existsSync(wsPath)) {
                    return fs.readFileSync(wsPath, 'utf-8');
                }
            }
        } catch { /* fall through */ }

        // 2. Bundled templates shipped beside the extension bundle (out/templates)
        try {
            const bundledPath = path.join(__dirname, 'templates', 'http-forge-globals.d.ts');
            if (fs.existsSync(bundledPath)) {
                return fs.readFileSync(bundledPath, 'utf-8');
            }
        } catch { /* fall through */ }

        // 3. Fall back to the installed core package template
        try {
            const coreMain = require.resolve('@http-forge/core');
            const coreDir = path.dirname(path.dirname(coreMain));
            const templatePath = path.join(coreDir, 'dist', 'templates', 'http-forge-globals.d.ts');
            if (fs.existsSync(templatePath)) {
                return fs.readFileSync(templatePath, 'utf-8');
            }
        } catch { /* fall through */ }

        return '';
    }

    /**
     * Notify the panel of an environment change from external source (e.g., tree view)
     */
    public notifyEnvironmentChange(environment: string): void {
        if (!this._envConfigService) {
            return;
        }

        // Load updated environment list
        const envNames = this._envConfigService.getEnvironmentNames();
        const environments = envNames.map((name: string) => ({
            id: name,
            name: name,
            active: name === environment
        }));

        // Send updated environments plus completion context to the webview
        let resolvedEnvironment: { name: string; variables: Record<string, string> } | null = null;
        let globalVariables: Record<string, string> = {};
        try {
            const resolved = this._envConfigService.getResolvedEnvironment(environment);
            if (resolved) {
                resolvedEnvironment = { name: resolved.name, variables: resolved.variables || {} };
            }
            globalVariables = this._envConfigService.getGlobalVariables() || {};
        } catch {
            // keep empty completion context
        }
        this._messenger.postMessage({
            type: 'setEnvironments',
            environments,
            resolvedEnvironment,
            globalVariables
        });
    }

    /**
     * Update webview HTML content
     */
    private _update(): void {
        const webview = this._panel.webview;
        this._panel.webview.html = this._getHtmlForWebview(webview);
    }

    /**
     * Generate HTML for webview
     */
    private _getHtmlForWebview(webview: vscode.Webview): string {
        const resourcePath = path.join(
            this._extensionUri.fsPath, 
            'resources', 
            'features', 
            'test-suite'
        );
            
        const sharedPath = path.join(this._extensionUri.fsPath, 'resources', 'shared');

        // Read HTML template from external file
        const htmlPath = path.join(resourcePath, 'index.html');
        let html = fs.readFileSync(htmlPath, 'utf8');

        // Generate URIs for resources
        const styleUri = webview.asWebviewUri(
            vscode.Uri.file(path.join(resourcePath, 'style.css'))
        );
        const scriptUri = webview.asWebviewUri(
            vscode.Uri.file(path.join(resourcePath, 'modules', 'main.js'))
        );
        const sharedStyleUri = webview.asWebviewUri(
            vscode.Uri.file(path.join(sharedPath, 'monaco-viewer.css'))
        );
        const sharedScriptUri = webview.asWebviewUri(
            vscode.Uri.file(path.join(sharedPath, 'monaco-viewer.js'))
        );
        const nonce = this._getNonce();

        // Replace placeholders
        html = html
            .replace(/\{\{cspSource\}\}/g, webview.cspSource)
            .replace(/\{\{styleUri\}\}/g, styleUri.toString())
            .replace(/\{\{scriptUri\}\}/g, scriptUri.toString())
            .replace(/\{\{sharedStyleUri\}\}/g, sharedStyleUri.toString())
            .replace(/\{\{sharedScriptUri\}\}/g, sharedScriptUri.toString())
            .replace(/\{\{nonce\}\}/g, nonce);

        return html;
    }

    /**
     * Generate nonce for script security
     */
    private _getNonce(): string {
        let text = '';
        const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        for (let i = 0; i < 32; i++) {
            text += possible.charAt(Math.floor(Math.random() * possible.length));
        }
        return text;
    }

    /**
     * Dispose of resources
     */
    public dispose(): void {
        TestSuitePanel.openPanels.delete(this);
        // Do not clobber a newer panel when several are open (e.g. block editor).
        if (TestSuitePanel.currentPanel === this) {
            TestSuitePanel.currentPanel = undefined;
        }

        // If there are unsaved changes, prompt user
        if (this._isDirty && this._cachedSuiteState) {
            const suiteState = this._cachedSuiteState;
            // Show dialog asynchronously (panel is already closing)
            vscode.window.showWarningMessage(
                `Test Suite "${suiteState.name || 'Untitled'}" has unsaved changes.`,
                { modal: true },
                'Save',
                'Don\'t Save'
            ).then(async (choice) => {
                if (choice === 'Save') {
                    try {
                        this._suiteStore.setSuite(suiteState);
                        const suite = this._suiteStore.getSuite();
                        if (suite) {
                            if (suite.externalBlockPath) {
                                const suiteDir = suite.suiteDirOverride
                                    || this.suiteDirForBlock(suite.externalBlockPath);
                                this._testSuiteService.saveBlockFile(
                                    suite.externalBlockPath,
                                    suiteDir,
                                    { id: suite.id, name: suite.name, nodes: suite.nodes },
                                    suite.scripts
                                );
                                TestSuitePanel.notifyExternalContentChanged([suite.externalBlockPath]);
                            } else if (suite.isTemporary) {
                                await this._testSuiteService.saveTempSuite(suite, suite.name);
                            } else {
                                await this._testSuiteService.updateSuite(suite);
                            }
                            vscode.window.showInformationMessage(`Test Suite "${suite.name}" saved`);
                            vscode.commands.executeCommand('httpForge.refreshTestSuites');
                        }
                    } catch (error: any) {
                        vscode.window.showErrorMessage(`Failed to save suite: ${error.message}`);
                    }
                }
            });
        }

        // Dispose panel
        this._panel.dispose();

        // Dispose all disposables
        while (this._disposables.length) {
            const disposable = this._disposables.pop();
            if (disposable) {
                disposable.dispose();
            }
        }
    }
}
