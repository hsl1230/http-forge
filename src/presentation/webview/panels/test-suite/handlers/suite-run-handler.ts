import type {
    ConsoleOutputSource,
    ICookieJar,
    IConfigService,
    IDataFileParser,
    IEnvironmentConfigService,
    ISuiteRunObserver,
    ITestSuiteStore,
    SuiteRequestResultInfo,
} from '@http-forge/core';
import {
    InMemoryCookieJar,
    StatisticsService,
    SuiteExecutor,
} from '@http-forge/core';
import * as path from 'path';
import * as vscode from 'vscode';
import { getServiceContainer } from '../../../../../infrastructure/services/service-container';
import { IMessageHandler, IWebviewMessenger } from '../../../shared-interfaces';
import { SuiteRunConfiguration } from '../interfaces';

/**
 * Handler for suite run operations.
 *
 * Execution, storage, flow control, and per-request scripting are owned by the
 * core `SuiteExecutor`. This handler is a thin VS Code adapter: it parses the
 * data file, supplies the environment/cookie contexts, and translates observer
 * events into webview progress/statistics messages.
 */
export class SuiteRunHandler implements IMessageHandler {
    private static readonly SUPPORTED_COMMANDS = ['startRun', 'stopRun', 'getResultDetails'];

    private isRunning = false;
    private abortController: AbortController | null = null;
    private readonly statisticsService: StatisticsService;

    constructor(
        private readonly dataFileParser: IDataFileParser | undefined,
        public readonly suiteStore: ITestSuiteStore,
        private readonly configService?: IConfigService,
        private readonly environmentConfigService?: IEnvironmentConfigService,
    ) {
        this.statisticsService = new StatisticsService();
    }

    getSupportedCommands(): string[] {
        return SuiteRunHandler.SUPPORTED_COMMANDS;
    }

    /** Directory used to resolve external scripts/blocks and embedded suite requests. */
    private getSuiteDir(): string | undefined {
        const suite = this.suiteStore.getSuite();
        if (!suite) return undefined;
        if (suite.suiteDirOverride) return suite.suiteDirOverride;
        if (!this.configService) return undefined;
        const suitesDir = this.configService.getSuitesPath();
        return suite.folderPath
            ? path.join(suitesDir, ...suite.folderPath.split('/'), suite.id)
            : path.join(suitesDir, suite.id);
    }

    async handle(command: string, message: any, messenger: IWebviewMessenger): Promise<boolean> {
        switch (command) {
            case 'startRun':
                await this.startRun(message.config, messenger);
                return true;
            case 'stopRun':
                this.stopRun(messenger);
                return true;
            case 'getResultDetails':
                await this.handleGetResultDetails(message, messenger);
                return true;
            default:
                return false;
        }
    }

    /**
     * Start a suite run through the core flow engine.
     */
    private async startRun(
        config: SuiteRunConfiguration,
        messenger: IWebviewMessenger
    ): Promise<void> {
        if (this.isRunning) {
            return;
        }

        // Ensure the latest env/global files are loaded before the suite run starts.
        // This avoids stale in-memory globals (for example values in _global.local.json).
        (this.environmentConfigService as any)?.reload?.();

        const suite = this.suiteStore.getSuite();
        if (!suite) {
            vscode.window.showErrorMessage('No suite loaded');
            return;
        }

        const topLevelNodes = Array.isArray(suite.nodes) ? suite.nodes : [];
        if (topLevelNodes.length === 0) {
            vscode.window.showErrorMessage('No executable requests found in this suite.');
            messenger.postMessage({ type: 'runComplete', runId: null, suiteId: suite.id, summary: null });
            return;
        }

        const container = getServiceContainer();
        const environmentId = config.environmentId
            || container.environmentConfig.getSelectedEnvironment()
            || 'default';

        // Parse data file before starting so a malformed file does not create an
        // empty persisted run.
        let dataRows: Record<string, unknown>[] = [];
        if (config.dataFile && this.dataFileParser) {
            try {
                const parsed = this.dataFileParser.parse(config.dataFile.content, config.dataFile.path);
                dataRows = Array.isArray(parsed) ? parsed as Record<string, unknown>[] : [];
            } catch (error: any) {
                vscode.window.showErrorMessage(`Failed to parse data file: ${error.message}`);
                messenger.postMessage({ type: 'runComplete', runId: null, suiteId: suite.id, summary: null });
                return;
            }
        }

        this.scriptExecutor()?.beginRun?.();
        this.isRunning = true;
        this.abortController = new AbortController();

        this.statisticsService.reset();
        this.statisticsService.start();

        // Per-run cookie jar (hoisted for flush in finally).
        const usePersistentCookieJar = config.usePersistentCookieJar ?? config.writeToSharedSession ?? false;
        const cookieJar: ICookieJar = usePersistentCookieJar
            ? container.persistentCookieJar
            : new InMemoryCookieJar();

        // Preserve the legacy "load persisted environment values" behavior by
        // seeding local variables from the shared session store.
        const loadPersistedEnvironmentValues = config.loadPersistedEnvironmentValues
            ?? config.readFromSharedSession
            ?? false;
        const variables: Record<string, unknown> = loadPersistedEnvironmentValues && this.environmentConfigService
            ? { ...this.environmentConfigService.getEnvironmentVariableLocals() }
            : {};

        let runId: string | null = null;
        let suiteId: string = suite.id;
        let reportPath: string | undefined;

        const executor = new SuiteExecutor(
            container,
            this.getSuiteDir(),
            {
                resolveRequestEntry: (request) => this.suiteStore.resolveRequestEntry(request),
            },
        );

        const observer: ISuiteRunObserver = {
            onRunStart: (info) => {
                runId = info.runId;
                suiteId = info.suiteId;
                messenger.postMessage({
                    type: 'runStarted',
                    runId: info.runId,
                    suiteId: info.suiteId,
                    totalRequests: info.totalRequests,
                    iterations: info.iterations,
                });
                container.console.info(
                    `Starting run: ${info.totalRequests} estimated request calls across ${info.iterations} iteration(s)`,
                    'Test Suite'
                );
                container.console.show(true);
            },
            onRequestResult: (info) => {
                this.handleRequestResult(info, messenger);
            },
            onRunFinish: (info) => {
                reportPath = info.reportPath ?? undefined;
                if (info.status === 'error' && info.error) {
                    container.console.error(`Run error: ${info.error}`, 'Test Suite');
                }
            },
            onLog: (level, message) => {
                if (level === 'error') {
                    container.console.error(message, 'Test Suite');
                } else if (level === 'warn') {
                    container.console.warn(message, 'Test Suite');
                } else {
                    container.console.info(message, 'Test Suite');
                }
            },
        };

        try {
            await executor.execute(suite, {
                environment: environmentId,
                iterations: Math.max(1, config.iterations),
                stopOnError: config.stopOnError,
                delay: config.delay,
                concurrency: 1,
                variables,
                dataRows,
                cookieJar,
                abortSignal: this.abortController.signal,
                observer,
                reporters: ['html'],
                onConsoleOutput: (output: string[], source: ConsoleOutputSource) => this.logConsoleOutput(output, source),
            }, 'suite');
        } catch (error: any) {
            vscode.window.showErrorMessage(error.message || 'An error occurred during the run');
            container.console.error(`Run error: ${error.message}`, 'Test Suite');
        } finally {
            this.scriptExecutor()?.endRun?.();
            this.isRunning = false;
            this.abortController = null;

            this.statisticsService.complete();

            const stats = this.statisticsService.getStatistics();
            // The pre-run total is an estimate (loops × maxIterations, max
            // branch). Reconcile the progress bar with the requests that
            // actually executed so the final display is 100% instead of a
            // misleading estimate.
            messenger.postMessage({
                type: 'runProgress',
                current: stats.summary.totalRequests,
                total: Math.max(stats.summary.totalRequests, 1),
                passed: stats.summary.passed,
                failed: stats.summary.failed,
                warned: stats.summary.warned,
                skipped: stats.summary.skipped,
            });
            messenger.postMessage({
                type: 'statisticsUpdate',
                statistics: this.statisticsService.getSerializableStatistics(),
            });
            messenger.postMessage({
                type: 'runComplete',
                runId,
                suiteId,
                summary: stats.summary,
                reportPath,
            });

            container.console.info(
                `Run complete: ${stats.summary.passed} passed, ${stats.summary.warned} warned, ${stats.summary.failed} failed, ${stats.summary.skipped} skipped (${stats.summary.passRate}% pass rate)`,
                'Test Suite'
            );

            // Flush pending cookie operations to persistent store.
            if (cookieJar.flush) {
                await cookieJar.flush();
            }
        }
    }

    /**
     * Feed statistics and post the live result/progress messages.
     */
    private handleRequestResult(info: SuiteRequestResultInfo, messenger: IWebviewMessenger): void {
        const result = info.result;
        const requestKey = `${info.collectionId}::${result.folderPath ?? ''}::${result.requestId ?? result.name}`;

        this.statisticsService.addResult(
            requestKey,
            result.name,
            result.duration,
            result.passed,
            result.response?.statusText === 'Skipped',
            result.error,
            result.warned === true || (result.assertions ?? []).some(a => a.status === 'warned'),
        );

        messenger.postMessage({
            type: 'requestResult',
            result: info.summary,
        });

        const stats = this.statisticsService.getStatistics();
        messenger.postMessage({
            type: 'runProgress',
            current: info.completedCount,
            total: Math.max(info.totalRequests, info.completedCount),
            passed: stats.summary.passed,
            failed: stats.summary.failed,
            warned: stats.summary.warned,
            skipped: stats.summary.skipped,
        });

        messenger.postMessage({
            type: 'statisticsUpdate',
            statistics: this.statisticsService.getSerializableStatistics(),
        });
    }

    private logConsoleOutput(output: string[], source: ConsoleOutputSource): void {
        const consoleService = getServiceContainer().console;
        consoleService.logRawLines(output, `${source.requestName} [${source.phase}]`);
        // Reveal the Output channel so script console output is visible without
        // the user having to open it manually.
        consoleService.show(true);
    }

    private scriptExecutor() {
        return getServiceContainer().scriptExecutor;
    }

    /**
     * Stop suite run.
     */
    private stopRun(messenger: IWebviewMessenger): void {
        if (this.abortController) {
            this.abortController.abort();
            messenger.postMessage({
                type: 'runStopped'
            });
            getServiceContainer().console.warn('Run stopped by user', 'Test Suite');
        }
    }

    /**
     * Handle get result details request.
     * Reads full result from the file path stored in ResultSummary.
     * Rebuilds path from suiteId + runId + filename for memory efficiency.
     */
    private async handleGetResultDetails(
        message: { suiteId: string; runId: string; resultFile: string },
        messenger: IWebviewMessenger
    ): Promise<void> {
        try {
            const fs = await import('fs/promises');
            const path = await import('path');
            const { suiteId, runId, resultFile } = message;

            if (!suiteId || !runId || !resultFile) {
                throw new Error('Missing required parameters: suiteId, runId, or resultFile');
            }

            if (!this.configService) {
                throw new Error('ConfigService not available');
            }
            const basePath = this.configService.getResultsPath();

            const filePath = path.join(
                basePath,
                suiteId,
                runId,
                'results',
                resultFile
            );

            const content = await fs.readFile(filePath, 'utf-8');
            const details = JSON.parse(content);

            messenger.postMessage({
                type: 'resultDetails',
                details
            });
        } catch (error: any) {
            console.error('[SuiteRunHandler] Failed to load result details:', error);
            messenger.postMessage({
                type: 'resultDetailsError',
                error: error.message || 'Failed to load result details'
            });
        }
    }
}
