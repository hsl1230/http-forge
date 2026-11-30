/**
 * Flow Run Executor
 *
 * Interprets the test-suite node graph (request / block / script / if / switch /
 * while / for) for the suite run handler. Depends only on a narrow `FlowRunRuntime`
 * contract (request execution, result handling, estimation feedback, logging), so it
 * stays free of direct `vscode` imports and can be exercised in isolation.
 */

import type {
    ICookieJar,
    IEnvironmentConfigService,
    IScriptExecutor,
    ITestSuiteStore,
    PreRequestScriptContext,
    RequestAuth,
    SuiteRequestEntry,
} from '@http-forge/core';
import { deserializeTypedRecord, deserializeTypedValue, evaluateExpression, resolveResultGrouping } from '@http-forge/core';
import * as fs from 'fs';
import * as path from 'path';
import { ExecutionResult } from '../../../../../shared/types';
import { IWebviewMessenger } from '../../../shared-interfaces';
import { SuiteRunConfiguration } from '../interfaces';

/**
 * The slice of the run handler that the flow executor needs. Injected so the
 * executor never reaches for globals (vscode, service container) directly.
 */
export interface FlowRunRuntime {
    readonly suiteStore: ITestSuiteStore;
    readonly environmentConfigService?: IEnvironmentConfigService;
    readonly scriptExecutor?: IScriptExecutor;

    /** Directory containing the current suite (for external script/block files). */
    getSuiteDir(): string | undefined;

    isAborted(): boolean;
    getCurrentEstimatedTotal(): number;
    getIterationData(): Record<string, any>;
    adjustEstimatedTotal(plannedCount: number, actualCount: number, completedCount: number): void;
    logInfo(message: string): void;
    logWarn(message: string): void;
    showWarning(message: string): void;

    executeRequest(
        entry: SuiteRequestEntry,
        variables: Record<string, string>,
        cookieJar: ICookieJar,
        environment: string,
        folderAuthChain: RequestAuth[],
        collectionAuth?: RequestAuth,
        iteration?: number,
        iterationCount?: number
    ): Promise<ExecutionResult>;

    handleRequestExecutionResult(
        entry: SuiteRequestEntry,
        result: ExecutionResult,
        iteration: number,
        totalRequests: number,
        completedCount: number,
        messenger: IWebviewMessenger,
        stopOnError: boolean,
        delayMs: number,
        variables: Record<string, string>,
        groupPath?: string,
        groupType?: 'folder' | 'block'
    ): Promise<{ variables: Record<string, string>; completedCount: number }>;
}

/**
 * Result of executing a node list. `jumpTo` carries `pm.setNextRequest`:
 * - `undefined` → continue normally
 * - `null` → stop the current iteration
 * - `string` → jump to the first request node with that name in the nearest
 *   enclosing sibling list; propagate outward when it is not found there.
 */
interface FlowExecutionOutcome {
    variables: Record<string, string>;
    completedCount: number;
    jumpTo?: string | null;
}

export class FlowRunExecutor {
    constructor(private readonly runtime: FlowRunRuntime) {}

    /**
     * Estimate the number of enabled request nodes in a node tree. Used for
     * progress reporting before a run starts and for branch planning during it.
     */
    estimateEnabledRequestNodes(nodes: any[], config: SuiteRunConfiguration): number {
        let count = 0;
        for (const node of nodes || []) {
            if (!node || typeof node !== 'object' || node.enabled === false) {
                continue;
            }
            if (node.type === 'request' && node.request) {
                count++;
                continue;
            }

            if (node.type === 'if') {
                const thenNodes = Array.isArray(node.then) ? node.then : this.getChildNodes(node);
                const branchCounts: number[] = [this.estimateEnabledRequestNodes(thenNodes, config)];
                if (Array.isArray(node.elseif)) {
                    for (const branch of node.elseif) {
                        branchCounts.push(this.estimateEnabledRequestNodes(this.getChildNodes(branch), config));
                    }
                }
                const elseNodes = Array.isArray(node.else) ? node.else : [];
                branchCounts.push(this.estimateEnabledRequestNodes(elseNodes, config));
                count += Math.max(...branchCounts, 0);
                continue;
            }

            if (node.type === 'switch') {
                const branchCounts: number[] = [];
                if (Array.isArray(node.cases)) {
                    for (const caseNode of node.cases) {
                        branchCounts.push(this.estimateEnabledRequestNodes(this.getChildNodes(caseNode), config));
                    }
                }
                const defaultNodes = Array.isArray(node.default) ? node.default : [];
                branchCounts.push(this.estimateEnabledRequestNodes(defaultNodes, config));
                count += Math.max(...branchCounts, 0);
                continue;
            }

            if (node.type === 'for' || node.type === 'while') {
                const perLoop = this.estimateEnabledRequestNodes(this.getChildNodes(node), config);
                count += perLoop * this.estimateLoopIterations(node);
                continue;
            }

            count += this.estimateEnabledRequestNodes(this.resolveChildNodes(node), config);
        }
        return count;
    }

    estimateLoopIterations(node: any): number {
        const configured = Number(node?.maxIterations);
        if (Number.isFinite(configured) && configured > 0) {
            return Math.max(1, Math.min(10_000, Math.floor(configured)));
        }
        return 1;
    }

    async executeFlowNodes(
        suite: any,
        nodes: any[],
        variables: Record<string, string>,
        cookieJar: ICookieJar,
        environmentId: string,
        iteration: number,
        iterationCount: number,
        totalRequests: number,
        completedCount: number,
        messenger: IWebviewMessenger,
        config: SuiteRunConfiguration,
        activeBlockLabel?: string,
        blockDepth: number = 0
    ): Promise<FlowExecutionOutcome> {
        let currentVariables = { ...variables };
        let currentCompleted = completedCount;

        for (let index = 0; index < (nodes?.length ?? 0); index++) {
            if (this.runtime.isAborted()) {
                break;
            }
            const node = nodes[index];
            const outcome = await this.executeFlowNode(
                suite,
                node,
                currentVariables,
                cookieJar,
                environmentId,
                iteration,
                iterationCount,
                totalRequests,
                currentCompleted,
                messenger,
                config,
                activeBlockLabel,
                blockDepth
            );
            currentVariables = outcome.variables;
            currentCompleted = outcome.completedCount;

            if (outcome.jumpTo !== undefined) {
                if (outcome.jumpTo === null) {
                    return { variables: currentVariables, completedCount: currentCompleted, jumpTo: null };
                }
                // Jump within this sibling list, including backwards (same
                // first-match semantics the flat-suite runner used).
                const targetIndex = nodes.findIndex(
                    (candidate) => this.requestNodeName(candidate) === outcome.jumpTo
                );
                if (targetIndex === -1) {
                    return { variables: currentVariables, completedCount: currentCompleted, jumpTo: outcome.jumpTo };
                }
                index = targetIndex - 1;
            }
        }

        return { variables: currentVariables, completedCount: currentCompleted };
    }

    async executeFlowNode(
        suite: any,
        node: any,
        variables: Record<string, string>,
        cookieJar: ICookieJar,
        environmentId: string,
        iteration: number,
        iterationCount: number,
        totalRequests: number,
        completedCount: number,
        messenger: IWebviewMessenger,
        config: SuiteRunConfiguration,
        activeBlockLabel?: string,
        blockDepth: number = 0
    ): Promise<FlowExecutionOutcome> {
        if (!node || typeof node !== 'object' || node.enabled === false) {
            return { variables, completedCount };
        }

        if (!this.evaluateFlowCondition(node.condition, node, variables, environmentId, iteration)) {
            if (node.condition) {
                this.runtime.logInfo(
                    `[FlowRunExecutor] skipped ${node.type || 'node'} name=${node.name || 'unnamed'} condition="${node.condition}" evaluated false`
                );
            }
            return { variables, completedCount };
        }

        if (node.type === 'request' && node.request) {
            const entry = this.runtime.suiteStore.resolveRequestEntry(node.request);
            if (!entry) {
                this.runtime.logWarn(
                    `[FlowRunExecutor] flow request unresolved name=${node.request?.name} collectionId=${node.request?.collectionId} requestId=${node.request?.requestId}`
                );
                this.runtime.showWarning(`Could not resolve request "${node.request?.name}" — check that its collection is loaded.`);
                return { variables, completedCount };
            }

            this.runtime.logInfo(
                `[FlowRunExecutor] executing flow request name=${entry.suiteRequest?.name || entry.request?.name} iteration=${iteration}`
            );

            const result = await this.runtime.executeRequest(
                entry,
                variables,
                cookieJar,
                environmentId,
                (entry as any).folderAuthChain,
                (entry as any).collectionAuth,
                iteration,
                iterationCount
            );

            const requestGrouping = resolveResultGrouping({
                collectionName: (entry as any).resolvedCollectionName || entry.suiteRequest.collectionName || '',
                folderPath: entry.suiteRequest.folderPath || (entry as any).resolvedFolderPath || (entry.request as any)?.folderPath || '',
                blockLabel: activeBlockLabel || undefined
            });
            const requestGroupPath = requestGrouping.groupPath || undefined;

            const handled = await this.runtime.handleRequestExecutionResult(
                entry,
                result,
                iteration,
                totalRequests,
                completedCount,
                messenger,
                config.stopOnError,
                config.delay,
                variables,
                requestGroupPath,
                activeBlockLabel ? 'block' : 'folder'
            );
            return { ...handled, jumpTo: result.nextRequest };
        }

        if (node.type === 'block') {
            const label = typeof node.name === 'string' ? node.name.trim() : '';
            this.runtime.logInfo(
                `[FlowRunExecutor] entering block name=${label || 'unnamed'} depth=${blockDepth}`
            );
            // Any explicit block node in the suite is a user-defined grouping scope.
            // Requests directly under that block should group by its label.
            const nextBlockLabel = label || activeBlockLabel;
            return this.executeFlowNodes(
                suite,
                this.resolveChildNodes(node),
                variables,
                cookieJar,
                environmentId,
                iteration,
                iterationCount,
                totalRequests,
                completedCount,
                messenger,
                config,
                nextBlockLabel,
                blockDepth + 1
            );
        }

        if (node.type === 'script') {
            return {
                variables: await this.runFlowScript(suite, node, undefined, variables, environmentId, iteration, iterationCount),
                completedCount
            };
        }

        if (node.type === 'if') {
            const thenNodes = Array.isArray(node.then) ? node.then : this.getChildNodes(node);
            const elseNodes = Array.isArray(node.else) ? node.else : [];
            const branchCounts: number[] = [this.estimateEnabledRequestNodes(thenNodes, config)];
            if (Array.isArray(node.elseif)) {
                for (const branch of node.elseif) {
                    branchCounts.push(this.estimateEnabledRequestNodes(this.getChildNodes(branch), config));
                }
            }
            branchCounts.push(this.estimateEnabledRequestNodes(elseNodes, config));
            const plannedCount = Math.max(...branchCounts, 0);

            const ifExpr = typeof node.if === 'string' ? node.if : node.condition;
            if (this.evaluateFlowCondition(ifExpr, node, variables, environmentId, iteration)) {
                const actualCount = this.estimateEnabledRequestNodes(thenNodes, config);
                this.runtime.adjustEstimatedTotal(plannedCount, actualCount, completedCount);
                return this.executeFlowNodes(suite, thenNodes, variables, cookieJar, environmentId, iteration, iterationCount, this.runtime.getCurrentEstimatedTotal(), completedCount, messenger, config, activeBlockLabel, blockDepth);
            }
            if (Array.isArray(node.elseif)) {
                for (const branch of node.elseif) {
                    if (this.evaluateFlowCondition(branch?.condition, branch, variables, environmentId, iteration)) {
                        const selectedNodes = this.getChildNodes(branch);
                        const actualCount = this.estimateEnabledRequestNodes(selectedNodes, config);
                        this.runtime.adjustEstimatedTotal(plannedCount, actualCount, completedCount);
                        return this.executeFlowNodes(suite, selectedNodes, variables, cookieJar, environmentId, iteration, iterationCount, this.runtime.getCurrentEstimatedTotal(), completedCount, messenger, config, activeBlockLabel, blockDepth);
                    }
                }
            }
            const actualCount = this.estimateEnabledRequestNodes(elseNodes, config);
            this.runtime.adjustEstimatedTotal(plannedCount, actualCount, completedCount);
            return this.executeFlowNodes(suite, elseNodes, variables, cookieJar, environmentId, iteration, iterationCount, this.runtime.getCurrentEstimatedTotal(), completedCount, messenger, config, activeBlockLabel, blockDepth);
        }

        if (node.type === 'switch') {
            const defaultNodes = Array.isArray(node.default) ? node.default : [];
            const branchCounts: number[] = [];
            if (Array.isArray(node.cases)) {
                for (const caseNode of node.cases) {
                    branchCounts.push(this.estimateEnabledRequestNodes(this.getChildNodes(caseNode), config));
                }
            }
            branchCounts.push(this.estimateEnabledRequestNodes(defaultNodes, config));
            const plannedCount = Math.max(...branchCounts, 0);

            const switchValue = evaluateExpression(String(node.expression ?? ''), this.createFlowExpressionContext(node, variables, environmentId, iteration));
            if (Array.isArray(node.cases)) {
                for (const caseNode of node.cases) {
                    const caseMatches = Object.prototype.hasOwnProperty.call(caseNode ?? {}, 'equals')
                        ? caseNode.equals === switchValue
                        : this.evaluateFlowCondition(caseNode?.condition, caseNode, variables, environmentId, iteration);
                    if (caseMatches) {
                        const selectedNodes = this.getChildNodes(caseNode);
                        const actualCount = this.estimateEnabledRequestNodes(selectedNodes, config);
                        this.runtime.adjustEstimatedTotal(plannedCount, actualCount, completedCount);
                        return this.executeFlowNodes(suite, selectedNodes, variables, cookieJar, environmentId, iteration, iterationCount, this.runtime.getCurrentEstimatedTotal(), completedCount, messenger, config, activeBlockLabel, blockDepth);
                    }
                }
            }
            const actualCount = this.estimateEnabledRequestNodes(defaultNodes, config);
            this.runtime.adjustEstimatedTotal(plannedCount, actualCount, completedCount);
            return this.executeFlowNodes(suite, defaultNodes, variables, cookieJar, environmentId, iteration, iterationCount, this.runtime.getCurrentEstimatedTotal(), completedCount, messenger, config, activeBlockLabel, blockDepth);
        }

        if (node.type === 'while') {
            let currentVariables = { ...variables };
            let currentCompleted = completedCount;
            const maxIterations = Math.max(1, Math.min(10_000, Number(node.maxIterations ?? 100)));
            const perLoopEstimate = this.estimateEnabledRequestNodes(this.getChildNodes(node), config);
            const plannedIterations = this.estimateLoopIterations(node);
            const plannedCount = perLoopEstimate * plannedIterations;
            let executedLoops = 0;
            let count = 0;
            while (this.evaluateFlowCondition(typeof node.while === 'string' ? node.while : node.condition, node, currentVariables, environmentId, iteration)) {
                count++;
                if (count > maxIterations || this.runtime.isAborted()) {
                    break;
                }
                const result = await this.executeFlowNodes(suite, this.getChildNodes(node), currentVariables, cookieJar, environmentId, iteration, iterationCount, this.runtime.getCurrentEstimatedTotal(), currentCompleted, messenger, config, activeBlockLabel, blockDepth);
                currentVariables = result.variables;
                currentCompleted = result.completedCount;
                if (result.jumpTo !== undefined) {
                    return { variables: currentVariables, completedCount: currentCompleted, jumpTo: result.jumpTo };
                }
                executedLoops++;
            }
            const actualCount = perLoopEstimate * executedLoops;
            this.runtime.adjustEstimatedTotal(plannedCount, actualCount, currentCompleted);
            return { variables: currentVariables, completedCount: currentCompleted };
        }

        if (node.type === 'for') {
            let currentVariables = { ...variables };
            let currentCompleted = completedCount;
            const maxIterations = Math.max(1, Math.min(10_000, Number(node.maxIterations ?? 100)));
            const perLoopEstimate = this.estimateEnabledRequestNodes(this.getChildNodes(node), config);
            const plannedIterations = this.estimateLoopIterations(node);
            const plannedCount = perLoopEstimate * plannedIterations;
            currentVariables = await this.runFlowScript(suite, node, this.normalizeFlowScript(node.init), currentVariables, environmentId, iteration, iterationCount);
            this.runtime.logInfo(
                `[FlowRunExecutor] for-init name=${node?.name || 'For'} i=${String(deserializeTypedValue((currentVariables as any)['__i'] ?? (currentVariables as any)['i']))} maxIterations=${maxIterations}`
            );
            const conditionExpr = typeof node.loopCondition === 'string' && node.loopCondition.trim()
                ? node.loopCondition
                : typeof node.condition === 'string' && node.condition.trim()
                    ? node.condition
                    : 'true';
            let count = 0;
            let executedLoops = 0;
            while (this.evaluateFlowCondition(conditionExpr, node, currentVariables, environmentId, iteration)) {
                count++;
                this.runtime.logInfo(
                    `[FlowRunExecutor] for-loop-enter name=${node?.name || 'For'} loopIndex=${count} i=${String(deserializeTypedValue((currentVariables as any)['__i'] ?? (currentVariables as any)['i']))}`
                );
                if (count > maxIterations || this.runtime.isAborted()) {
                    break;
                }
                const result = await this.executeFlowNodes(suite, this.getChildNodes(node), currentVariables, cookieJar, environmentId, iteration, iterationCount, this.runtime.getCurrentEstimatedTotal(), currentCompleted, messenger, config, activeBlockLabel, blockDepth);
                currentVariables = result.variables;
                currentCompleted = result.completedCount;
                if (result.jumpTo !== undefined) {
                    return { variables: currentVariables, completedCount: currentCompleted, jumpTo: result.jumpTo };
                }
                executedLoops++;
                currentVariables = await this.runFlowScript(suite, node, this.normalizeFlowScript(node.update), currentVariables, environmentId, iteration, iterationCount);
                this.runtime.logInfo(
                    `[FlowRunExecutor] for-loop-update name=${node?.name || 'For'} loopIndex=${count} i=${String(deserializeTypedValue((currentVariables as any)['__i'] ?? (currentVariables as any)['i']))}`
                );
            }
            this.runtime.logInfo(
                `[FlowRunExecutor] for-loop-exit name=${node?.name || 'For'} completedLoops=${count} i=${String(deserializeTypedValue((currentVariables as any)['__i'] ?? (currentVariables as any)['i']))}`
            );
            const actualCount = perLoopEstimate * executedLoops;
            this.runtime.adjustEstimatedTotal(plannedCount, actualCount, currentCompleted);
            return { variables: currentVariables, completedCount: currentCompleted };
        }

        return this.executeFlowNodes(suite, this.resolveChildNodes(node), variables, cookieJar, environmentId, iteration, iterationCount, totalRequests, completedCount, messenger, config, activeBlockLabel, blockDepth);
    }

    private getChildNodes(node: any): any[] {
        for (const key of ['nodes', 'then', 'body', 'else', 'elseNodes', 'default', 'defaultNodes']) {
            if (Array.isArray(node?.[key])) {
                return node[key];
            }
        }
        return [];
    }

    /**
     * Name used by `pm.setNextRequest` matching. Mirrors the flat-suite
     * runner, which matched `suiteRequest.name || request.name`.
     */
    private requestNodeName(node: any): string | undefined {
        if (!node || typeof node !== 'object' || node.type !== 'request') {
            return undefined;
        }
        return node.request?.name || node.name;
    }

    /**
     * Resolve an external block's children on demand. External files are read
     * fresh at execution time so edits made outside the suite are reflected;
     * inline blocks use their in-memory nodes.
     */
    private resolveChildNodes(node: any): any[] {
        const inline = this.getChildNodes(node);
        if (node?.type !== 'block' || node.storage !== 'external' || !node.blockRef) {
            return inline;
        }
        const suiteDir = this.runtime.getSuiteDir();
        if (!suiteDir) return inline;
        const ref = String(node.blockRef).replace(/\\/g, '/').replace(/^\.\//, '');
        const rel = ref.startsWith('blocks/')
            ? (ref.endsWith('.block.json') ? ref : `${ref}.block.json`)
            : `blocks/${ref.replace(/\.block\.json$/, '')}.block.json`;
        try {
            const data = JSON.parse(fs.readFileSync(path.join(suiteDir, rel), 'utf-8'));
            return Array.isArray(data.nodes) ? data.nodes : [];
        } catch {
            return inline;
        }
    }

    private readExternalScript(ref: string): string | undefined {
        const suiteDir = this.runtime.getSuiteDir();
        if (!suiteDir) return undefined;
        const name = ref.replace(/\\/g, '/').replace(/^scripts\//, '').replace(/\.js$/, '') + '.js';
        try {
            return fs.readFileSync(path.join(suiteDir, 'scripts', name), 'utf-8');
        } catch {
            return undefined;
        }
    }

    private createFlowExpressionContext(node: any, variables: Record<string, string>, environmentId: string, iteration: number) {
        const decodedVars = deserializeTypedRecord(variables);
        const variablesApi = {
            get: (key: string) => deserializeTypedValue(variables[key]),
            set: (key: string, value: unknown) => {
                if (typeof key === 'string' && key.trim()) {
                    variables[key] = value == null ? '' : String(value);
                }
            },
            unset: (key: string) => {
                if (typeof key === 'string' && key.trim()) {
                    delete variables[key];
                }
            },
            has: (key: string) => Object.prototype.hasOwnProperty.call(variables, key),
            toObject: () => ({ ...decodedVars })
        };

        const environmentApi = {
            get: (key: string) => deserializeTypedValue(this.runtime.environmentConfigService?.getResolvedEnvironment(environmentId)?.variables?.[key]),
            set: (key: string, value: unknown) => {
                if (this.runtime.environmentConfigService && typeof key === 'string' && key.trim()) {
                    this.runtime.environmentConfigService.setEnvironmentVariable(key, value == null ? '' : String(value), environmentId);
                }
            }
        };

        const globalsApi = {
            get: (key: string) => deserializeTypedValue(this.runtime.environmentConfigService?.getGlobalVariables()?.[key]),
            set: (key: string, value: unknown) => {
                if (this.runtime.environmentConfigService && typeof key === 'string' && key.trim()) {
                    this.runtime.environmentConfigService.setGlobalVariable(key, value == null ? '' : String(value));
                }
            }
        };

        const iterationData = this.runtime.getIterationData();
        const iterationDataApi = {
            get: (key: string) => iterationData[key],
            has: (key: string) => key in iterationData,
            toObject: () => ({ ...iterationData })
        };

        const pmApi = {
            variables: variablesApi,
            environment: environmentApi,
            globals: globalsApi,
            iterationData: iterationDataApi
        };

        return {
            vars: decodedVars,
            iteration,
            node,
            pm: pmApi,
            ctx: pmApi,
            hf: pmApi
        };
    }

    private evaluateFlowCondition(expression: unknown, node: any, variables: Record<string, string>, environmentId: string, iteration: number): boolean {
        if (typeof expression !== 'string' || !expression.trim()) {
            return true;
        }
        const value = evaluateExpression(expression, this.createFlowExpressionContext(node, variables, environmentId, iteration));
        if (node?.type === 'for' || node?.type === 'while' || node?.type === 'if') {
            const loopVar = (variables as Record<string, unknown>)['__i'] ?? (variables as Record<string, unknown>)['i'];
            this.runtime.logInfo(
                `[FlowRunExecutor] evaluateFlowCondition type=${node?.type} name=${node?.name || 'unnamed'} expr="${expression}" value=${String(value)} i=${String(deserializeTypedValue(loopVar))}`
            );
        }
        return Boolean(value);
    }

    private normalizeFlowScript(script: unknown): string | undefined {
        if (typeof script === 'string') {
            return script;
        }
        if (Array.isArray(script)) {
            return script.filter((part): part is string => typeof part === 'string').join('\n');
        }
        return undefined;
    }

    private resolveFlowScriptSource(suite: any, node: any): string | undefined {
        const inlineScript = this.normalizeFlowScript(node?.script);
        if (inlineScript) {
            return inlineScript;
        }
        const ref = typeof node?.scriptRef === 'string' ? node.scriptRef.trim() : '';
        if (!ref) return undefined;
        // External refs (explicit storage or path-like) take precedence over the
        // legacy inline script library.
        if (node.storage === 'external' || ref.includes('/') || ref.includes('\\') || ref.endsWith('.js')) {
            const external = this.readExternalScript(ref);
            if (external !== undefined) return external;
        }
        return this.normalizeFlowScript(suite?.scripts?.[ref]);
    }

    private async runFlowScript(
        suite: any,
        node: any,
        source: unknown,
        variables: Record<string, string>,
        environmentId: string,
        iteration: number,
        iterationCount: number
    ): Promise<Record<string, string>> {
        if (!this.runtime.scriptExecutor) {
            return variables;
        }

        const script = typeof source === 'string' ? source : this.resolveFlowScriptSource(suite, node);
        if (!script?.trim()) {
            return variables;
        }

        const context: PreRequestScriptContext = {
            request: {
                url: 'http://flow.local/node',
                method: 'GET',
                headers: {},
                query: {},
                params: {}
            },
            variables: { ...variables },
            iterationData: this.runtime.getIterationData(),
            environmentVariables: this.runtime.environmentConfigService?.getResolvedEnvironment(environmentId)?.variables || {},
            globals: this.runtime.environmentConfigService?.getGlobalVariables() || {},
            environmentName: environmentId,
            info: {
                eventName: 'prerequest',
                requestName: node?.name || node?.type || 'flow-node',
                requestId: String(node?.id || node?.name || node?.type || 'flow-node'),
                collectionName: suite?.name,
                iteration,
                iterationCount
            },
            onEnvironmentChange: (action, key, value) => {
                if (!this.runtime.environmentConfigService) return;
                if (action === 'set' && key && value !== undefined) {
                    this.runtime.environmentConfigService.setEnvironmentVariable(key, value, environmentId);
                } else if (action === 'unset' && key) {
                    this.runtime.environmentConfigService.deleteEnvironmentVariable(key, environmentId);
                } else if (action === 'clear') {
                    this.runtime.environmentConfigService.clearEnvironmentVariables(environmentId);
                }
            },
            onGlobalsChange: (action, key, value) => {
                if (!this.runtime.environmentConfigService) return;
                if (action === 'set' && key && value !== undefined) {
                    this.runtime.environmentConfigService.setGlobalVariable(key, value);
                } else if (action === 'unset' && key) {
                    this.runtime.environmentConfigService.deleteGlobalVariable(key);
                } else if (action === 'clear') {
                    this.runtime.environmentConfigService.clearGlobalVariables();
                }
            }
        };

        const session = this.runtime.scriptExecutor.createRequestSession(context);
        try {
            const result = await session.executePreRequest([{ code: script, filename: 'flow-script.js' }]);
            if (!result.success) {
                throw new Error(result.error || 'Flow script execution failed');
            }

            const resultVariables = (result as any).nonGlobalVariables;
            if (resultVariables && typeof resultVariables === 'object') {
                // Replace with the latest local snapshot so unset/clear operations
                // are not reintroduced by older carried variables.
                return { ...resultVariables };
            }

            const mergedVariables = {
                ...(result.modifiedVariables || {}),
                ...(result.modifiedEnvironmentVariables || {})
            };

            return {
                ...variables,
                ...mergedVariables
            };
        } finally {
            session.dispose?.();
        }
    }
}
