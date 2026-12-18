import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { getServiceContainer } from '../../../../infrastructure/services/service-container';
import { RequestContext } from '../../../../shared/utils';
import { WebviewMessageRouter, WebviewMessenger } from '../../shared-interfaces';
import { ScriptFormatHandler } from '../../shared/script-format-handler';
import {
  CookieHandler,
  EnvironmentSelectionHandler,
  GraphQLHandler,
  HistoryHandler,
  OAuth2Handler,
  RequestExecutionHandler,
  RequestPreviewHandler,
  SaveRequestHandler,
  SchemaHandler,
  VariableHandler,
  WebSocketHandler
} from './handlers';
import { SocketIoClientAdapter } from '@http-forge/core';
import type { IMessageHandler } from '../../shared-interfaces';
import type { IPanelContextProvider } from './interfaces';
import type { ICollectionService, IEnvironmentConfigService } from '@http-forge/core';

/**
 * Lazy wrapper for the heavy AI handler (Copilot + 4 sub-handlers).
 * Keeps the initial bundle small; loads the real handler on first AI command.
 */
class LazySuggestAssertionsHandler implements IMessageHandler {
  private real?: IMessageHandler;
  private loading?: Promise<IMessageHandler>;
  constructor(
    private contextProvider: IPanelContextProvider,
    private collectionService?: ICollectionService,
    private envConfigService?: IEnvironmentConfigService
  ) {}
  getSupportedCommands(): string[] {
    return this.real?.getSupportedCommands() ?? [
      'applyAssertions','aiSuggestAssertions','aiExplainResponse','aiFixTest','aiGenerateScript',
      'aiGenerateDocs','aiGenerateBody','aiGenerateContractTests','aiExtractVariables',
      'aiGenerateTypes','aiDetectHardcoded','aiCompareResponses','aiChat','openInCopilot','addExtractedVarsToEnv',
    ];
  }
  async handle(command: string, message: any, messenger: any): Promise<boolean> {
    if (!this.real) {
      if (!this.loading) {
        this.loading = import('./handlers/suggest-assertions-handler').then(m => {
          this.real = new m.SuggestAssertionsHandler(this.contextProvider, this.collectionService, this.envConfigService);
          return this.real;
        });
      }
      await this.loading;
    }
    return this.real!.handle(command, message, messenger);
  }
}
import { PanelDataProvider } from './panel-data-provider';

/**
 * Request Tester Panel - Refactored following SOLID principles
 *
 * Single Responsibility: Panel lifecycle management only
 * Open/Closed: New message handlers can be added via router without modification
 * Liskov Substitution: All handlers implement IMessageHandler interface
 * Interface Segregation: Small focused interfaces (IWebviewMessenger, IMessageHandler, IPanelContextProvider)
 * Dependency Inversion: Depends on abstractions, not concrete implementations
 */
export class RequestTesterPanel implements vscode.Disposable {
  private panel?: vscode.WebviewPanel;
  private messageDisposable?: vscode.Disposable;
  private docSaveDisposable?: vscode.Disposable;
  private webviewReady: boolean = false;
  private readonly panelId: string;
  
  // Track dirty state locally (updated by webview notifications)
  private isDirty: boolean = false;
  private _cachedRequestState: any = null;

  // Event emitter for disposal
  private readonly _onDidDispose = new vscode.EventEmitter<void>();
  public readonly onDidDispose: vscode.Event<void> = this._onDidDispose.event;

  // Composition over inheritance - delegate responsibilities
  private readonly messenger: WebviewMessenger;
  private readonly router: WebviewMessageRouter;
  private readonly dataProvider: PanelDataProvider;

  // Handlers (Single Responsibility)
  private readonly environmentHandler: EnvironmentSelectionHandler;
  private readonly cookieHandler: CookieHandler;
  private readonly variableHandler: VariableHandler;
  private readonly webSocketHandler: WebSocketHandler;

  private constructor(
    private extensionUri: vscode.Uri,
    panelId: string
  ) {
    this.panelId = panelId;
    // Get all services from the container (Dependency Inversion)
    const container = getServiceContainer();
    const envConfigService = container.environmentConfig;
    const historyService = container.requestHistory;
    const httpService = container.httpRequest;
    const cookieService = container.cookie;
    const collectionService = container.collection;

    this.messenger = new WebviewMessenger(undefined);
    this.router = new WebviewMessageRouter();

    // Create handlers with proper dependencies
    this.cookieHandler = new CookieHandler(cookieService);
    this.variableHandler = new VariableHandler(envConfigService, this as any, collectionService);

    // Create environment handler (needed by other handlers)
    this.environmentHandler = new EnvironmentSelectionHandler(
      envConfigService,
      historyService,
      this as any // Will be replaced with dataProvider
    );

    // Create data provider
    this.dataProvider = new PanelDataProvider(
      envConfigService,
      this.environmentHandler,
      this.cookieHandler,
      this.variableHandler,
      collectionService
    );

    // Update handlers with correct context provider
    (this.environmentHandler as any).contextProvider = this.dataProvider;
    (this.variableHandler as any).contextProvider = this.dataProvider;

    // Create remaining handlers
    const requestHandler = new RequestExecutionHandler(
      envConfigService,
      httpService,
      historyService,
      cookieService,
      this.dataProvider,
      this.environmentHandler
    );

    const requestPreviewHandler = new RequestPreviewHandler(
      envConfigService,
      httpService,
      collectionService,
      this.dataProvider
    );

    const historyHandler = new HistoryHandler(
      historyService,
      envConfigService,
      this.dataProvider,
      this.environmentHandler
    );

    const saveRequestHandler = new SaveRequestHandler(this.dataProvider, collectionService, envConfigService);
    this.webSocketHandler = new WebSocketHandler(
      envConfigService,
      container.requestPreparer,
      container.webSocketClient,
      this.dataProvider,
      collectionService,
      new SocketIoClientAdapter()
    );
    const suggestAssertionsHandler: IMessageHandler = new LazySuggestAssertionsHandler(this.dataProvider, collectionService, envConfigService);

    // Schema handler for body/response schema operations
    const schemaInferenceService = container.resolve<any>(Symbol.for('SchemaInferenceService'));
    const schemaHandler = new SchemaHandler(this.dataProvider, collectionService, schemaInferenceService);

    // OAuth2 handler for token management
    const oauth2Handler = new OAuth2Handler(
      container.oauth2TokenManager!,
      envConfigService,
      this.dataProvider
    );

    // GraphQL handler for schema introspection and completions
    const graphqlHandler = new GraphQLHandler(
      container.httpClient,
      envConfigService
    );

    // Register all handlers (Open/Closed - new handlers can be added here)
    this.router.registerHandlers([
      this.environmentHandler,
      requestHandler,
      requestPreviewHandler,
      historyHandler,
      this.cookieHandler,
      this.variableHandler,
      saveRequestHandler,
      schemaHandler,
      suggestAssertionsHandler,
      oauth2Handler,
      graphqlHandler,
      this.webSocketHandler,
      new ScriptFormatHandler()
    ]);
  }

  /**
   * Create a new Request Tester panel with the given context
   * Used by RequestTesterPanelManager for multi-panel support
   */
  public static create(
    extensionUri: vscode.Uri,
    context: RequestContext,
    panelId: string,
    panelTitle: string
  ): RequestTesterPanel {
    const panel = new RequestTesterPanel(extensionUri, panelId);
    panel.createAndShow(context, panelTitle);
    return panel;
  }

  /**
   * @deprecated Use RequestTesterPanelManager.getInstance().show() instead
   * Kept for backward compatibility
   */
  public static show(
    extensionUri: vscode.Uri,
    context: RequestContext
  ): RequestTesterPanel {
    // Import dynamically to avoid circular dependency
    const { RequestTesterPanelManager } = require('./request-tester-panel-manager');
    const manager = RequestTesterPanelManager.getInstance();
    manager.setExtensionUri(extensionUri);
    return manager.show(context);
  }

  /**
   * Reveal this panel
   */
  public reveal(): void {
    this.panel?.reveal(vscode.ViewColumn.One);
  }

  /**
   * Check if this panel is currently active
   */
  public isActive(): boolean {
    return this.panel?.active === true;
  }

  /**
   * Check if the panel has unsaved changes
   */
  public hasUnsavedChanges(): boolean {
    return this.isDirty;
  }

  /**
   * Save the currently cached request state (used by manager before overwriting)
   */
  public async saveCurrentRequest(): Promise<void> {
    if (!this._cachedRequestState) {
      return;
    }
    await this.router.route(
      { command: 'saveRequest', request: this._cachedRequestState },
      this.messenger
    );
  }

  /**
   * Update this panel with new request content
   */
  public async updateContent(context: RequestContext, panelTitle: string): Promise<void> {
    if (!this.panel) {
      return;
    }

    // Reset dirty state when loading new content
    this.isDirty = false;
    this._cachedRequestState = null;

    // Update panel title
    this.panel.title = panelTitle;

    // Update context
    this.dataProvider.setContext(context);

    // Send new data to webview
    if (this.webviewReady) {
      await this.sendInitialData();
    }

    // Reveal the panel
    this.reveal();
  }

  public dispose(): void {
    // Prevent double disposal
    if (!this.panel) {
      return;
    }

    // If there are unsaved changes, prompt user and save before cleanup
    if (this.isDirty && this._cachedRequestState) {
      const requestState = this._cachedRequestState;
      const requestName = requestState.name || 'Untitled Request';
      // Show dialog asynchronously (panel is already closing)
      vscode.window.showWarningMessage(
        `Request "${requestName}" has unsaved changes.`,
        { modal: true },
        'Save',
        'Don\'t Save'
      ).then(async (choice) => {
        if (choice === 'Save') {
          try {
            await this.router.route(
              { command: 'saveRequest', request: requestState },
              this.messenger
            );
          } catch (error: any) {
            vscode.window.showErrorMessage(`Failed to save request: ${error.message}`);
          }
        }
      });
    }

    this.webSocketHandler.dispose();
    this._onDidDispose.fire();
    this._onDidDispose.dispose();
    this.webviewReady = false;
    this.messageDisposable?.dispose();
    this.docSaveDisposable?.dispose();
    this.panel = undefined;
  }

  /**
   * Programmatically close this panel (triggers onDidDispose → dispose)
   */
  public close(): void {
    this.panel?.dispose();
  }

  /**
   * Update tab title to show dirty indicator (● prefix) like VS Code editors
   */
  private updateTitleDirtyIndicator(): void {
    if (!this.panel) return;
    const title = this.panel.title;
    if (this.isDirty) {
      if (!title.startsWith('● ')) {
        this.panel.title = `● ${title}`;
      }
    } else {
      if (title.startsWith('● ')) {
        this.panel.title = title.slice(2);
      }
    }
  }

  /**
   * Notify this panel of an environment change
   */
  public notifyEnvironmentChange(environment: string): void {
    if (this.webviewReady) {
      this.environmentHandler.handleEnvironmentChanged(
        environment,
        this.messenger
      );
    }
  }

  /**
   * Reload data from disk and push to webview.
   * Called when collection files change externally.
   */
  public reloadFromDisk(): void {
    if (this.webviewReady) {
      try {
        const data = this.dataProvider.getInitialData();
        this.messenger.postMessage({ command: 'loadRequest', ...data });
      } catch {
        // Context may no longer be valid (e.g. request deleted)
      }
    }
  }

  private async createAndShow(context: RequestContext, panelTitle: string): Promise<void> {
    this.dataProvider.setContext(context);

    if (!this.panel) {
      this.panel = this.createPanel(panelTitle);
      this.messenger.setPanel(this.panel);
    }

    // Register message handler BEFORE revealing to avoid missing webviewLoaded
    this.registerMessageHandler();
    this.registerDocFileWatcher();
    this.panel.reveal(vscode.ViewColumn.One);
  }

  private createPanel(panelTitle: string): vscode.WebviewPanel {
    const extensionPath = this.extensionUri.fsPath;
    const resourcePath = path.join(extensionPath, 'resources', 'features', 'request-tester');
    const sharedPath = path.join(extensionPath, 'resources', 'shared');

    const panel = vscode.window.createWebviewPanel(
      `request-tester-${this.panelId}`,
      panelTitle,
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.file(resourcePath),
          vscode.Uri.file(sharedPath)
        ]
      }
    );

    panel.iconPath = vscode.Uri.file(
      path.join(extensionPath, 'resources', 'http-forge-icon.svg')
    );

    panel.webview.html = this.getHtmlContent(panel, resourcePath, sharedPath);

    panel.onDidDispose(() => {
      this.dispose();
    });

    return panel;
  }

  private registerMessageHandler(): void {
    this.messageDisposable?.dispose();

    this.messageDisposable = this.panel?.webview.onDidReceiveMessage(async (msg) => {
      const cmd = msg.command || msg.type;

      // Handle webviewLoaded specially (initialization)
      if (cmd === 'webviewLoaded') {
        // A reloaded webview has no live socket state; close the host-side
        // connection before handing it a fresh snapshot.
        this.webSocketHandler.dispose();
        this.webviewReady = true;
        await this.sendInitialData();
        return;
      }

      // Track dirty state from webview
      if (cmd === 'dirtyStateChanged') {
        this.isDirty = msg.isDirty || false;
        if (msg.requestState) {
          this._cachedRequestState = msg.requestState;
        }
        this.updateTitleDirtyIndicator();
        return;
      }

      // Open doc.md file in editor
      if (cmd === 'openDocFile') {
        await this.openDocFile();
        return;
      }

      // Open a module referenced by require() in a script editor
      if (cmd === 'openModule') {
        await this.openModuleFile(String(msg.moduleName || ''));
        return;
      }

      // AI inline completion for script editors
      if (cmd === 'aiCompleteScript') {
        await this.handleAiCompleteScript(msg);
        return;
      }

      // Route all other messages through the router
      await this.router.route(msg, this.messenger);
    });
  }

  private async handleAiCompleteScript(msg: any): Promise<void> {
    const scriptType = msg.scriptType || 'preRequest';
    const isAuto = msg.auto === true;
    const requestId = typeof msg.requestId === 'string' ? msg.requestId : undefined;
    try {
      const { resolveAiProvider } = await import('../../../../infrastructure/ai-provider-factory');
      const { completeScriptWithAi } = await import('../../../../infrastructure/ai-script-completion');
      const provider = await resolveAiProvider();

      const completion = await completeScriptWithAi(
        {
          scriptType,
          content: msg.content || '',
          cursorLine: msg.cursorLine || 1,
        },
        provider,
      );

      // Automatic inline completions get their own message type so the manual
      // "AI Complete" action (which inserts at the cursor) stays independent.
      this.messenger.postMessage(
        isAuto
          ? { type: 'aiInlineCompletion', requestId, scriptType, completion }
          : { command: 'aiScriptCompletion', scriptType, completion },
      );
    } catch (err: any) {
      this.messenger.postMessage(
        isAuto
          ? { type: 'aiInlineCompletion', requestId, scriptType, completion: '', error: err?.message ?? 'AI completion failed.' }
          : { command: 'aiScriptCompletion', scriptType, completion: '', error: err?.message ?? 'AI completion failed.' },
      );
    }
  }

  private async sendInitialData(): Promise<void> {
    try {
      const data = this.dataProvider.getInitialData();
      // Attach HTTP Forge script globals type definitions so the Monaco editor
      // can provide IntelliSense for `_`, `moment`, `CryptoJS`, etc.
      data.globalsTypes = this.loadGlobalsTypes();
      // Inline autocomplete settings (registration is controlled in the webview).
      data.aiCompletion = this.getAiCompletionSettings();
      this.messenger.postMessage({ command: 'init', data });
    } catch (error) {
      console.error('[RequestTesterPanel] Failed to send initial data:', error);
    }
  }

  /** Read the auto-complete settings sent to the webview Monaco provider. */
  private getAiCompletionSettings(): { enabled: boolean; triggerMode: string } {
    const cfg = vscode.workspace.getConfiguration('httpForge');
    return {
      enabled: cfg.get<boolean>('ai.autocomplete.enabled', false),
      triggerMode: cfg.get<string>('ai.autocomplete.triggerMode', 'debounced'),
    };
  }

  /**
   * Load the HTTP Forge script globals type definitions (.d.ts) for Monaco.
   * Tries the workspace copy first, then falls back to the bundled core template.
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

    // 2. Fall back to bundled core template
    try {
      const coreMain = require.resolve('@http-forge/core');
      const coreDir = path.dirname(path.dirname(coreMain)); // dist/ -> package root
      const templatePath = path.join(coreDir, 'dist', 'templates', 'http-forge-globals.d.ts');
      if (fs.existsSync(templatePath)) {
        return fs.readFileSync(templatePath, 'utf-8');
      }
    } catch { /* fall through */ }

    return '';
  }

  /**
   * Watch for doc.md saves and push updated content to the webview
   */
  private registerDocFileWatcher(): void {
    this.docSaveDisposable?.dispose();

    this.docSaveDisposable = vscode.workspace.onDidSaveTextDocument((doc) => {
      if (!this.webviewReady || !doc.fileName.endsWith('doc.md')) {
        return;
      }

      const context = this.dataProvider.getCurrentContext();
      if (!context?.collectionId || !context?.requestId) {
        return;
      }

      // Verify this doc.md belongs to the current request
      const requestJsonPath = path.join(path.dirname(doc.fileName), 'request.json');
      try {
        if (!fs.existsSync(requestJsonPath)) return;
        const metadata = JSON.parse(fs.readFileSync(requestJsonPath, 'utf-8'));
        if (metadata.id !== context.requestId) return;
      } catch {
        return;
      }

      const newContent = doc.getText();
      this.messenger.postMessage({ command: 'docUpdated', doc: newContent });
    });
  }

  /**
   * Open the doc.md file for the current request in VS Code editor
   */
  private async openDocFile(): Promise<void> {
    const context = this.dataProvider.getCurrentContext();
    if (!context?.collectionId || !context?.requestId) {
      return;
    }

    const container = getServiceContainer();
    const collectionsDir = container.config.getCollectionsPath();
    const docPath = this.findDocFile(collectionsDir, context.requestId);

    if (docPath) {
      // Create the file if it doesn't exist
      if (!fs.existsSync(docPath)) {
        fs.writeFileSync(docPath, '', 'utf-8');
      }
      const doc = await vscode.workspace.openTextDocument(docPath);
      await vscode.window.showTextDocument(doc);
    }
  }

  /**
   * Open a module referenced by require() in a script editor.
   * Resolution follows scripts.modulePaths, like the runtime module loader.
   */
  private async openModuleFile(moduleName: string): Promise<void> {
    if (!moduleName) return;

    const container = getServiceContainer();
    const modulePaths = container.config.getModulePaths();
    const candidates: string[] = [];

    for (const modulePath of modulePaths) {
      const root = path.resolve(modulePath);

      if (moduleName.startsWith('./') || moduleName.startsWith('../')) {
        const resolved = path.resolve(root, moduleName);
        candidates.push(resolved, `${resolved}.js`, `${resolved}.json`, `${resolved}.ts`, path.join(resolved, 'index.js'));
      } else {
        try {
          candidates.push(require.resolve(moduleName, { paths: [root] }));
        } catch {
          // Fall through to conventional path candidates below.
        }
        candidates.push(
          path.join(root, moduleName),
          path.join(root, `${moduleName}.js`),
          path.join(root, `${moduleName}.json`),
          path.join(root, moduleName, 'index.js')
        );
      }
    }

    const resolvedPath = candidates.find((candidate) => {
      try {
        return fs.existsSync(candidate) && fs.statSync(candidate).isFile();
      } catch {
        return false;
      }
    });

    const isAllowed = resolvedPath
      ? modulePaths.some((modulePath) => {
          const root = path.resolve(modulePath);
          return resolvedPath === root || resolvedPath.startsWith(root + path.sep);
        })
      : false;

    if (!resolvedPath || !isAllowed) {
      vscode.window.showErrorMessage(`Module not found: ${moduleName}`);
      return;
    }

    const doc = await vscode.workspace.openTextDocument(resolvedPath);
    await vscode.window.showTextDocument(doc);
  }

  /**
   * Search for doc.md in the collections directory for the given request ID
   */
  private findDocFile(basePath: string, requestId: string): string | undefined {
    const searchDir = (dir: string): string | undefined => {
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return undefined;
      }

      for (const entry of entries) {
        if (!entry.isDirectory()) continue;

        const entryPath = path.join(dir, entry.name);
        const requestJsonPath = path.join(entryPath, 'request.json');

        if (fs.existsSync(requestJsonPath)) {
          try {
            const content = fs.readFileSync(requestJsonPath, 'utf-8');
            const metadata = JSON.parse(content);
            if (metadata.id === requestId) {
              return path.join(entryPath, 'doc.md');
            }
          } catch {
            // Skip invalid request.json files
          }
        }

        // Recurse into subdirectories
        const found = searchDir(entryPath);
        if (found) return found;
      }

      return undefined;
    };

    return searchDir(basePath);
  }

  private getHtmlContent(
    panel: vscode.WebviewPanel,
    resourcePath: string,
    sharedPath: string
  ): string {
    const htmlPath = path.join(resourcePath, 'index.html');
    let html = fs.readFileSync(htmlPath, 'utf-8');

    const styleUri = panel.webview.asWebviewUri(
      vscode.Uri.file(path.join(resourcePath, 'style.css'))
    );
    const sharedStyleUri = panel.webview.asWebviewUri(
      vscode.Uri.file(path.join(sharedPath, 'monaco-viewer.css'))
    );
    const sharedScriptUri = panel.webview.asWebviewUri(
      vscode.Uri.file(path.join(sharedPath, 'monaco-viewer.js'))
    );
    const bundleUri = panel.webview.asWebviewUri(
      vscode.Uri.file(path.join(resourcePath, 'bundle.js'))
    );

    const cspContent = `default-src 'none'; style-src ${panel.webview.cspSource} 'unsafe-inline' https://cdnjs.cloudflare.com; script-src ${panel.webview.cspSource} 'unsafe-eval' https://cdnjs.cloudflare.com; font-src ${panel.webview.cspSource} https://cdnjs.cloudflare.com; img-src ${panel.webview.cspSource} data:; connect-src https://cdnjs.cloudflare.com;`;

    html = html
      .replace(/\{\{cspContent\}\}/g, cspContent)
      .replace(/\{\{styleUri\}\}/g, styleUri.toString())
      .replace(/\{\{bundleUri\}\}/g, bundleUri.toString())
      .replace(/\{\{sharedStyleUri\}\}/g, sharedStyleUri.toString())
      .replace(/\{\{sharedScriptUri\}\}/g, sharedScriptUri.toString());

    return html;
  }
}
