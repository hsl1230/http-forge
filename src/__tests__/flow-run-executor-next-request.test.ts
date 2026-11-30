import { describe, expect, it } from '@jest/globals';
import { FlowRunExecutor } from '../presentation/webview/panels/test-suite/handlers/flow-run-executor';

/**
 * Minimal runtime double: records execution order and returns a
 * `nextRequest` value per request name, mirroring what
 * `CollectionRequestExecutor` returns after `pm.setNextRequest(...)`.
 */
function makeRuntime(
    order: string[],
    nextByName: Record<string, string | null>,
    warnings: string[] = []
): any {
    return {
        suiteStore: {
            resolveRequestEntry: (request: any) => ({
                request: {
                    id: request?.name,
                    name: request?.name,
                    method: 'GET',
                    url: 'http://example.test',
                },
                suiteRequest: {
                    name: request?.name,
                    collectionId: 'collection',
                    requestId: request?.name,
                    collectionName: 'Collection',
                },
            }),
        },
        environmentConfigService: undefined,
        scriptExecutor: undefined,
        getSuiteDir: () => undefined,
        isAborted: () => false,
        getCurrentEstimatedTotal: () => 10,
        getIterationData: () => ({}),
        adjustEstimatedTotal: () => {},
        logInfo: () => {},
        logWarn: (message: string) => warnings.push(message),
        showWarning: () => {},
        executeRequest: async (entry: any) => {
            const name = entry.suiteRequest.name;
            order.push(name);
            return {
                requestId: name,
                executedRequest: { method: 'GET', url: 'http://example.test' },
                response: { status: 200, statusText: 'OK' },
                duration: 1,
                timestamp: 0,
                passed: true,
                assertions: [],
                nextRequest: nextByName[name],
            };
        },
        handleRequestExecutionResult: async (
            _entry: any,
            _result: any,
            _iteration: number,
            _totalRequests: number,
            completedCount: number,
            _messenger: any,
            _stopOnError: boolean,
            _delayMs: number,
            variables: Record<string, string>
        ) => ({ variables, completedCount: completedCount + 1 }),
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

function requestNode(name: string): any {
    return { type: 'request', request: { name } };
}

async function run(nodes: any[], nextByName: Record<string, string | null>, warnings: string[] = []) {
    const order: string[] = [];
    const executor = new FlowRunExecutor(makeRuntime(order, nextByName, warnings));
    const suite: any = { nodes };
    const outcome = await executor.executeFlowNodes(
        suite,
        nodes,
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
    return { order, outcome, warnings };
}

describe('FlowRunExecutor pm.setNextRequest', () => {
    it('jumps forward to a named sibling and skips intermediate requests', async () => {
        const { order } = await run(
            [requestNode('a'), requestNode('b'), requestNode('c')],
            { a: 'c' }
        );

        expect(order).toEqual(['a', 'c']);
    });

    it('stops the iteration when a script sets nextRequest to null', async () => {
        const { order, outcome } = await run(
            [requestNode('a'), requestNode('b')],
            { a: null }
        );

        expect(order).toEqual(['a']);
        expect(outcome.jumpTo).toBeNull();
    });

    it('returns the unresolved target instead of silently continuing', async () => {
        const { order, outcome } = await run(
            [requestNode('a'), requestNode('b')],
            { a: 'missing' }
        );

        expect(order).toEqual(['a']);
        expect(outcome.jumpTo).toBe('missing');
    });

    it('resolves a jump among a block sibling list', async () => {
        const { order } = await run(
            [{ type: 'block', name: 'Block', nodes: [requestNode('a'), requestNode('b')] }, requestNode('c')],
            { a: 'b' }
        );

        expect(order).toEqual(['a', 'b', 'c']);
    });

    it('propagates a nested jump to a later top-level request', async () => {
        const { order } = await run(
            [{ type: 'block', name: 'Block', nodes: [requestNode('a'), requestNode('b')] }, requestNode('c')],
            { a: 'c' }
        );

        expect(order).toEqual(['a', 'c']);
    });
});
