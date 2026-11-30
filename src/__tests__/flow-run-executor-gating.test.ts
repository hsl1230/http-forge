import { describe, expect, it } from '@jest/globals';
import { FlowRunExecutor } from '../presentation/webview/panels/test-suite/handlers/flow-run-executor';

function makeRuntime(logs: string[], warnings: string[]): any {
    return {
        suiteStore: {
            resolveRequestEntry: () => undefined,
        },
        environmentConfigService: undefined,
        scriptExecutor: undefined,
        getSuiteDir: () => undefined,
        isAborted: () => false,
        getCurrentEstimatedTotal: () => 0,
        getIterationData: () => ({}),
        adjustEstimatedTotal: () => {},
        logInfo: (message: string) => logs.push(message),
        logWarn: () => {},
        showWarning: (message: string) => warnings.push(message),
        executeRequest: async () => {
            throw new Error('request should not execute for a false condition');
        },
        handleRequestExecutionResult: async () => ({ variables: {}, completedCount: 0 }),
    };
}

const config = {
    iterations: 1,
    delay: 0,
    environmentId: 'env',
    stopOnError: false,
    loadPersistedEnvironmentValues: false,
    usePersistentCookieJar: false,
    readFromSharedSession: false,
    writeToSharedSession: false,
} as any;

describe('FlowRunExecutor gated blocks', () => {
    it('continues to later blocks when an earlier block condition is false', async () => {
        const logs: string[] = [];
        const warnings: string[] = [];
        const executor = new FlowRunExecutor(makeRuntime(logs, warnings));

        const suite: any = {
            nodes: [
                {
                    type: 'block',
                    name: 'Test',
                    condition: "pm.variables.get('loggedIn') === 'true'",
                    nodes: [{ type: 'request', name: 'gated request', request: {} }],
                },
                {
                    type: 'block',
                    name: 'Teardown',
                    nodes: [
                        {
                            type: 'if',
                            name: 'cleanup',
                            if: "!!pm.variables.get('recordId')",
                            then: [{ type: 'request', name: 'cleanup request', request: {} }],
                        },
                        {
                            type: 'request',
                            name: 'logout',
                            request: {},
                            condition: "pm.variables.get('loggedIn') === 'true'",
                        },
                    ],
                },
            ],
        };

        await executor.executeFlowNodes(
            suite,
            suite.nodes,
            {},
            {} as any,
            'env',
            1,
            1,
            0,
            0,
            { postMessage: () => {} } as any,
            config
        );

        expect(logs).toEqual(expect.arrayContaining([
            expect.stringContaining('skipped block name=Test'),
            expect.stringContaining('entering block name=Teardown'),
            expect.stringContaining('evaluateFlowCondition type=if name=cleanup'),
            expect.stringContaining('skipped request name=logout'),
        ]));
    });
});
