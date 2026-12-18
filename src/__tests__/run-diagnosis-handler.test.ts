import { describe, expect, it, jest } from '@jest/globals';
import type { FullResultDetails, IResultStorageService, ITestSuiteStore } from '@http-forge/core';
import { RunDiagnosisHandler } from '../presentation/webview/panels/test-suite/handlers/run-diagnosis-handler';

describe('RunDiagnosisHandler', () => {
  it('returns deterministic clusters and value-safe evidence for a saved run', async () => {
    const details: FullResultDetails = {
      index: 0,
      iteration: 1,
      requestId: 'request-1',
      name: 'Get account',
      method: 'GET',
      url: 'https://api.example.test/account?token=hidden-token',
      status: 500,
      statusText: 'Server Error',
      duration: 25,
      passed: false,
      timestamp: 1,
      request: {
        method: 'GET',
        url: 'https://api.example.test/account?token=hidden-token',
        headers: { authorization: 'hidden-secret' },
        query: {},
        params: {},
        body: { type: 'json', content: { password: 'never-return-this' } },
      },
      response: { headers: { 'content-type': 'application/json' }, body: { error: 'private body' } },
      assertions: [],
      error: null,
    };
    const resultStorage = {
      getManifest: async () => ({
        status: 'completed',
        stats: { failed: 1 },
        totalIndexPages: 1,
      }),
      getIndexPage: async () => ({ summaries: [{ i: 0, it: 1, p: false, af: 0, e: null, r: 'request-1' }] }),
      getResultDetails: async () => details,
    } as unknown as IResultStorageService;
    const suiteStore = { getSuite: () => ({ id: 'suite-1' }) } as unknown as ITestSuiteStore;
    const messenger = { postMessage: jest.fn() };
    const handler = new RunDiagnosisHandler(resultStorage, suiteStore);

    await handler.handle('diagnoseRun', { suiteId: 'suite-1', runId: 'run-1' }, messenger as never);
    const message = messenger.postMessage.mock.calls[0][0] as {
      diagnosis: { clusters: Array<{ category: string }>; evidence: unknown[] };
    };

    expect(message.diagnosis.clusters[0].category).toBe('server');
    expect(message.diagnosis.evidence).toHaveLength(1);
    const serialized = JSON.stringify(message);
    expect(serialized).not.toContain('never-return-this');
    expect(serialized).not.toContain('private body');
    expect(serialized).not.toContain('hidden-secret');
    expect(serialized).not.toContain('hidden-token');
    expect(serialized).toContain('$.password');
  });

  it('rejects a run request for a suite other than the open suite', async () => {
    const resultStorage = { getManifest: jest.fn() } as unknown as IResultStorageService;
    const suiteStore = { getSuite: () => ({ id: 'suite-1' }) } as unknown as ITestSuiteStore;
    const messenger = { postMessage: jest.fn() };
    const handler = new RunDiagnosisHandler(resultStorage, suiteStore);

    await handler.handle('diagnoseRun', { suiteId: 'other-suite', runId: 'run-1' }, messenger as never);

    expect(resultStorage.getManifest).not.toHaveBeenCalled();
    expect(messenger.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'runDiagnosisResult', error: expect.any(String) }));
  });
});
