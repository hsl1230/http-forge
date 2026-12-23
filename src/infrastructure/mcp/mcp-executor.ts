/**
 * MCP Executor
 *
 * Implements the three tool-call types:
 *   request__<colId>__<reqId>  — execute a single request
 *   collection__<colId>        — run an entire collection sequentially (supports iterations)
 *   suite__<suiteId>           — run a test suite (supports iterations)
 *
 * Both collections and suites use the unified executeSuite() method which:
 *   - Supports configurable iterations for stability testing
 *   - Generates HTML reports
 *   - Returns results in consistent JSON format
 *   - Preserves scripts, auth, cookies, and variable resolution identically to UI flow
 */

import * as vscode from 'vscode';

import {
    buildPromptResult,
    CACHE_BUSTING_TOOLS,
    FileAssertionRepairAuditLog,
    FileMcpMutationAuditLog,
    SharedProposalRegistry,
    ResultStorageService,
    runCollection as coreRunCollection,
    runRequest as coreRunRequest,
    runSuite as coreRunSuite,
    decodeFolderPath,
    dispatchGenericTool,
    flattenRequests,
    GENERIC_TOOL_NAMES,
    ICollectionService,
    IEnvironmentConfigService,
    ITestSuiteService,
    MCP_PROMPTS,
    listMcpResources,
    McpRunStore,
    McpToolError,
    readMcpResource,
    parseMcpToolName,
    resolveFolderToken,
    resolveToken,
    type Collection,
    type GenericToolName,
    type IAiProvider,
    type IConfigService,
    type McpDispatchServices,
    type McpPromptDef,
    type McpRunCallbacks,
    type PromptResult,
    type RunCollectionOptions,
    type RunSuiteOptions,
} from '@http-forge/core';
import type { McpToolRegistry } from './mcp-tool-registry';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Recursively count request nodes in a suite's flow graph. */
function countSuiteRequestNodes(suite: { nodes?: unknown[] }): number {
    const walk = (nodes: unknown[] | undefined): number => {
        if (!Array.isArray(nodes)) return 0;
        let total = 0;
        for (const node of nodes) {
            if (!node || typeof node !== 'object') continue;
            const n = node as Record<string, unknown>;
            if (n.type === 'request') { total += 1; continue; }
            for (const key of ['nodes', 'then', 'else', 'default']) {
                total += walk(n[key] as unknown[] | undefined);
            }
            if (Array.isArray(n.elseif)) {
                for (const b of n.elseif as Record<string, unknown>[]) {
                    total += walk(b.nodes as unknown[] | undefined ?? b.then as unknown[] | undefined);
                }
            }
            if (Array.isArray(n.cases)) {
                for (const c of n.cases as Record<string, unknown>[]) {
                    total += walk(c.nodes as unknown[] | undefined ?? c.then as unknown[] | undefined);
                }
            }
        }
        return total;
    };
    return walk(suite.nodes) || 0;
}

// ─── MCP-layer body truncation (mirrors mcp-dispatcher.ts in core) ────────────
// Applied only here so CLI / SDK consumers always receive full bodies.

const MCP_MAX_BODY_CHARS = 4096;

function truncateMcpBodyField(raw: unknown, include: string[]): unknown {
    if (include.includes('fullBody') || raw == null) return raw;
    const str = typeof raw === 'string' ? raw : JSON.stringify(raw);
    if (str.length <= MCP_MAX_BODY_CHARS) return raw;
    let excerpt: unknown;
    try { excerpt = JSON.parse(str.slice(0, MCP_MAX_BODY_CHARS)); } catch { excerpt = str.slice(0, MCP_MAX_BODY_CHARS); }
    return {
        _truncated: true,
        excerpt,
        totalLength: str.length,
        hint: 'Body truncated. Pass include:["fullBody"] to get the complete body, or include:["report"] (collection/suite runs only) to generate an HTML report with full details.',
    };
}

function applyMcpBodyTruncation(result: unknown, include: string[]): unknown {
    if (include.includes('fullBody') || result == null || typeof result !== 'object') return result;
    const r = result as Record<string, unknown>;
    let changed = false;
    const out: Record<string, unknown> = { ...r };
    if ('body' in out) {
        const t = truncateMcpBodyField(out.body, include);
        if (t !== out.body) { out.body = t; changed = true; }
    }
    if (Array.isArray(out.failedRequests)) {
        out.failedRequests = (out.failedRequests as unknown[]).map((req) => {
            if (req == null || typeof req !== 'object') return req;
            const r2 = req as Record<string, unknown>;
            if (!('body' in r2)) return r2;
            const tb = truncateMcpBodyField(r2.body, include);
            return tb !== r2.body ? { ...r2, body: tb } : r2;
        });
        changed = true;
    }
    return changed ? out : result;
}

// ─── Executor ─────────────────────────────────────────────────────────────

export class McpExecutor {
    private readonly runStore = new McpRunStore();
    private readonly proposalRegistry = new SharedProposalRegistry();

    constructor(
        private readonly collectionService: ICollectionService,
        private readonly envConfigService: IEnvironmentConfigService,
        private readonly testSuiteService: ITestSuiteService,
        private readonly configService: IConfigService,
        private readonly registry: McpToolRegistry,
        private readonly aiProvider?: IAiProvider,
        private readonly extensionUri?: { fsPath: string }
    ) {}

    async call(toolName: string, args: Record<string, any>): Promise<string> {
        const prefix = this.configService.getMcpConfig().toolPrefix ?? '';
        const bare = prefix && toolName.startsWith(prefix) ? toolName.slice(prefix.length) : toolName;

        const profile = this.configService.getMcpConfig().toolProfile ?? 'full';
        if (profile !== 'full') {
            const allowedTools = await this.registry.buildToolList();
            const allowedNames = new Set(allowedTools.map((tool) => {
                const toolPrefix = this.configService.getMcpConfig().toolPrefix ?? '';
                return toolPrefix && tool.name.startsWith(toolPrefix)
                    ? tool.name.slice(toolPrefix.length)
                    : tool.name;
            }));
            if (!allowedNames.has(bare)) {
                throw new McpToolError('FORBIDDEN', `Tool "${toolName}" is not available under toolProfile "${profile}".`);
            }
        }

        if ((Object.values(GENERIC_TOOL_NAMES) as string[]).includes(bare)) {
            return JSON.stringify(await this.callGeneric(bare as GenericToolName, args), null, 2);
        }

        const parsed = parseMcpToolName(bare);
        switch (parsed.kind) {
            case 'request':
                return JSON.stringify(await this.executeRequest(parsed.tokens, args), null, 2);
            case 'collection':
                return JSON.stringify(await this.runCollection(parsed.tokens, args), null, 2);
            case 'folder':
                return JSON.stringify(await this.runFolder(parsed.tokens, args), null, 2);
            case 'suite':
                return JSON.stringify(await this.runTestSuite(parsed.tokens, args), null, 2);
        }
    }

    /** Return the list of available MCP prompts. */
    getPromptList(): McpPromptDef[] {
        return MCP_PROMPTS;
    }

    /** Build a prompt result for the given prompt name and arguments. */
    async callPrompt(name: string, args: Record<string, string>): Promise<PromptResult> {
        return buildPromptResult(name, args, this.collectionService, this.runStore, this.configService.getWorkspacePath());
    }

    /** List read-only MCP resources for this workspace. */
    async listResources() {
        return listMcpResources({
            collectionService: this.collectionService,
            testSuiteService: this.testSuiteService,
            runStore: this.runStore,
            workspaceFolder: this.configService.getWorkspacePath(),
        });
    }

    /** Read one MCP resource by URI. */
    async readResource(uri: string) {
        return readMcpResource(uri, {
            collectionService: this.collectionService,
            testSuiteService: this.testSuiteService,
            runStore: this.runStore,
            workspaceFolder: this.configService.getWorkspacePath(),
        });
    }

    /**
     * Dispatch a generic (argument-selected) MCP tool by delegating to
     * dispatchGenericTool from @http-forge/core, then busting the tool-list
     * cache when the tool modifies collection / suite structure.
     */
    private async callGeneric(tool: GenericToolName, args: Record<string, any>): Promise<object> {
        const services: McpDispatchServices = {
            collection: this.collectionService,
            testSuite: this.testSuiteService,
            environmentConfig: this.envConfigService,
            resultStorage: new ResultStorageService(this.configService),
            workspaceFolder: this.configService.getWorkspacePath(),
            assertionRepairAuditLog: new FileAssertionRepairAuditLog(this.configService.getWorkspacePath()),
            mcpMutationAuditLog: new FileMcpMutationAuditLog(this.configService.getWorkspacePath()),
            auditSource: 'extension',
            proposalRegistry: this.proposalRegistry,
            ...(this.extensionUri ? { docsPath: `${this.extensionUri.fsPath}/resources/docs` } : {}),
            ...(this.aiProvider ? { aiProvider: this.aiProvider } : {}),
            assertionRepairApproval: async (approval) => {
                const safeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(approval.method.toUpperCase());
                const verificationPlan = safeMethod && approval.environment
                    ? `Will run ${approval.method.toUpperCase()} in environment "${approval.environment}" after applying.`
                    : `Will not send a verification request (${safeMethod ? 'no environment selected' : 'method is not safe for automatic verification'}).`;
                const detail = [
                    `Proposal: ${approval.proposalId}`,
                    `SHA-256: ${approval.proposalHash}`,
                    `Target: ${approval.collection} / ${approval.request} (${approval.method})`,
                    `Verification: ${verificationPlan}`,
                    '',
                    'Current post-response script:',
                    approval.baseScript || '(empty)',
                    '',
                    'Proposed post-response script:',
                    approval.proposedScript,
                ].join('\n');
                const choice = await vscode.window.showWarningMessage(
                    `Apply the approved assertion repair to "${approval.request}"?`,
                    { modal: true, detail },
                    'Apply repair',
                    'Cancel',
                );
                return choice === 'Apply repair';
            },
        };
        const callbacks: McpRunCallbacks = {
            runRequest: (col, requestId, runArgs) => {
                if (runArgs.async === true) {
                    const requestName = flattenRequests(col).find(({ request }) => request.id === requestId)?.request.name ?? requestId;
                    return Promise.resolve(this.startAsyncCoreRequest(`${col.name} / ${requestName}`, () =>
                        this.executeRequest([col.id, requestId], { ...runArgs, async: false } as Record<string, any>)));
                }
                return this.executeRequest([col.id, requestId], runArgs as Record<string, any>);
            },
            runFolder: (col, folderPath, runArgs) =>
                this.runFolder([col.id, folderPath], runArgs as Record<string, any>),
            runCollection: (col, runArgs) =>
                this.runCollection([col.id], runArgs as Record<string, any>),
            runSuite: (suiteId, _suiteName, runArgs) =>
                this.runTestSuite([suiteId], runArgs as Record<string, any>),
        };
        const result = await dispatchGenericTool(tool, args, services, this.runStore, callbacks);
        if (CACHE_BUSTING_TOOLS.has(tool)) {
            this.registry.invalidateCache();
        }
        return result as object;
    }
    /** Resolve a collection token (hash or legacy raw id) to a collection. */
    private resolveCollection(token: string): Collection {
        const collections = this.collectionService.getAllCollections();
        const colId = resolveToken(token, collections.map(c => c.id));
        const collection = colId ? collections.find(c => c.id === colId) : undefined;
        if (!collection) throw new Error(`Collection not found for tool token "${token}"`);
        return collection;
    }

    // ── Single request ──────────────────────────────────────────────────

    private async executeRequest(tokens: string[], args: Record<string, any>): Promise<object> {
        const [colToken, reqToken] = tokens;
        const collection = this.resolveCollection(colToken);
        const workspaceFolder = this.configService.getWorkspacePath();
        const sessionVars = this.envConfigService.getEnvironmentVariableLocals();
        const variables = { ...sessionVars, ...(args.variables ?? {}) };

        const requestId = resolveToken(reqToken, flattenRequests(collection).map(f => f.request.id));
        if (!requestId) throw new Error(`Request not found in collection "${collection.name}"`);

        return applyMcpBodyTruncation(await coreRunRequest({
            workspaceFolder,
            collectionId: collection.id,
            requestId,
            environment: args.environment,
            variables,
            headers: args.headers,
            query: args.query,
            body: args.body,
            include: args.include,
            reporters: args.reporters,
        }), Array.isArray(args.include) ? args.include : []) as Promise<object>;
    }

    // ── Entire collection ───────────────────────────────────────────────
    // Refactored to use shared suite execution logic for consistency with UI

    private async runCollection(tokens: string[], args: Record<string, any>): Promise<object> {
        const collection = this.resolveCollection(tokens[0]);
        const workspaceFolder = this.configService.getWorkspacePath();
        const sessionVars = this.envConfigService.getEnvironmentVariableLocals();
        const variables = { ...sessionVars, ...(args.variables ?? {}) };

        if (args.async === true) {
            return this.startAsyncCoreRun(collection.name, args,
                flattenRequests(collection).length,
                (opts) => coreRunCollection({ ...opts, collectionId: collection.id, collectionRef: collection.name }),
                workspaceFolder, variables);
        }

        return applyMcpBodyTruncation(await coreRunCollection({
            workspaceFolder,
            collectionId: collection.id,
            collectionRef: collection.name,
            environment: args.environment,
            iterations: args.iterations,
            concurrency: args.concurrency,
            delay: args.delay,
            stopOnError: args.stopOnError,
            include: args.include,
            variables,
        }), Array.isArray(args.include) ? args.include : []) as object;
    }

    // ── Single folder within a collection ───────────────────────────────

    private async runFolder(tokens: string[], args: Record<string, any>): Promise<object> {
        const [colToken, folderToken] = tokens;
        const collection = this.resolveCollection(colToken);
        const workspaceFolder = this.configService.getWorkspacePath();
        const sessionVars = this.envConfigService.getEnvironmentVariableLocals();
        const variables = { ...sessionVars, ...(args.variables ?? {}) };

        const folderPaths = this.registry.enumerateFolders(collection).map(f => f.folderPath);
        const folderPath = resolveFolderToken(folderToken, folderPaths);
        if (!folderPath) {
            throw new Error(`Folder not found in collection "${collection.name}"`);
        }

        const recursive = args.recursive !== false;
        const target = folderPath.replace(/\/+$/, '');
        const scopedCount = flattenRequests(collection).filter(({ folderPath: fp }) =>
            recursive ? fp === target || fp.startsWith(`${target}/`) : fp === target
        ).length;

        if (scopedCount === 0) {
            throw new Error(
                `No requests found under folder "${folderPath}" in collection "${collection.name}"`
            );
        }

        const label = `${collection.name} / ${decodeFolderPath(target)}`;

        if (args.async === true) {
            return this.startAsyncCoreRun(label, args, scopedCount,
                (opts) => coreRunCollection({ ...opts, collectionId: collection.id, folderPath: target, recursive }),
                workspaceFolder, variables);
        }

        return applyMcpBodyTruncation(await coreRunCollection({
            workspaceFolder,
            collectionId: collection.id,
            folderPath: target,
            recursive,
            environment: args.environment,
            iterations: args.iterations,
            concurrency: args.concurrency,
            delay: args.delay,
            stopOnError: args.stopOnError,
            include: args.include,
            variables,
        }), Array.isArray(args.include) ? args.include : []) as object;
    }

    // ── Test suite ──────────────────────────────────────────────────────

    private async runTestSuite(tokens: string[], args: Record<string, any>): Promise<object> {
        const suites = await this.testSuiteService.getAllSuites();
        const suiteId = resolveToken(tokens[0], suites.map(s => s.id));
        const suite = suiteId ? await this.testSuiteService.getSuite(suiteId) : undefined;
        if (!suite) throw new Error(`Test suite not found for tool token "${tokens[0]}"`);

        const workspaceFolder = this.configService.getWorkspacePath();
        const sessionVars = this.envConfigService.getEnvironmentVariableLocals();
        const variables = { ...sessionVars, ...(args.variables ?? {}) };

        if (args.async === true) {
            const requestNodeCount = countSuiteRequestNodes(suite);
            return this.startAsyncCoreRun(suite.name, args,
                requestNodeCount,
                (opts) => coreRunSuite({ ...opts, suiteId: suite.id }),
                workspaceFolder, variables);
        }

        return applyMcpBodyTruncation(await coreRunSuite({
            workspaceFolder,
            suiteId: suite.id,
            environment: args.environment,
            iterations: args.iterations,
            concurrency: args.concurrency,
            delay: args.delay,
            stopOnError: args.stopOnError,
            requestFilter: args.requestFilter,
            include: args.include,
            variables,
        }), Array.isArray(args.include) ? args.include : []) as object;
    }

    /** Start one request asynchronously so waitMs can use the shared run store. */
    private startAsyncCoreRequest(label: string, run: () => Promise<unknown>): object {
        this.runStore.prune();
        const record = this.runStore.create(label, 1);
        run().then((result: any) => {
            if (record.status === 'cancelled') return;
            record.status = 'completed';
            record.completedAt = Date.now();
            record.allResults = result && typeof result === 'object' ? [result] : [];
            if (typeof result?.allPassed === 'boolean') {
                record.summary = {
                    total: 1,
                    passed: result.allPassed ? 1 : 0,
                    failed: result.allPassed ? 0 : 1,
                    allPassed: result.allPassed,
                };
                if (!result.allPassed) record.failedRequests = [{
                    ...result,
                    name: result.request ?? label,
                    requestId: result.requestId ?? label,
                    iteration: 1,
                    method: result.method ?? result.executedRequest?.method,
                    url: result.url ?? result.executedRequest?.url,
                    requestHeaders: result.requestHeaders ?? result.executedRequest?.headers,
                    requestBody: result.requestBody ?? result.executedRequest?.body,
                }];
            }
            record.reportPath = result?.report?.uri?.replace('file://', '') ?? null;
            record.progress = { completed: 1, total: 1 };
        }).catch((err: Error) => {
            if (record.status === 'cancelled') return;
            record.status = 'failed';
            record.completedAt = Date.now();
            record.error = err.message;
        });
        return { runId: record.id, status: 'running', total: 1, message: 'Run started. Use get_run_status to poll.' };
    }

    /**
     * Fire-and-forget wrapper for async core runs. Creates a run record in the
     * McpRunStore, starts the core function in the background, and returns the
     * run id immediately so the caller can poll via get_run_status.
     */
    private startAsyncCoreRun(
        label: string,
        args: Record<string, any>,
        baseRequestCount: number,
        run: (baseOpts: Pick<RunCollectionOptions & RunSuiteOptions, 'workspaceFolder' | 'environment' | 'iterations' | 'concurrency' | 'delay' | 'stopOnError' | 'requestFilter' | 'include' | 'variables'>) => Promise<unknown>,
        workspaceFolder: string,
        variables: Record<string, string>
    ): object {
        this.runStore.prune();
        const iterations: number = args.iterations ?? 1;
        const total = baseRequestCount * iterations;
        const record = this.runStore.create(label, total);

        run({
            workspaceFolder,
            environment: args.environment,
            iterations,
            concurrency: args.concurrency,
            delay: args.delay,
            stopOnError: args.stopOnError,
            requestFilter: args.requestFilter,
            include: args.include,
            variables,
        }).then((result: any) => {
            if (record.status === 'cancelled') return;
            record.status = 'completed';
            record.completedAt = Date.now();
            record.summary = result?.summary ?? record.summary;
            record.allResults = result?.results ?? [];
            record.failedRequests = result?.failedRequests ?? [];
            record.reportPath = result?.report?.uri?.replace('file://', '') ?? null;
            record.progress = { completed: total, total };
        }).catch((err: Error) => {
            if (record.status === 'cancelled') return;
            record.status = 'failed';
            record.completedAt = Date.now();
            record.error = err.message;
        });

        return { runId: record.id, status: 'running', total, message: 'Run started. Use get_run_status to poll.' };
    }
}
