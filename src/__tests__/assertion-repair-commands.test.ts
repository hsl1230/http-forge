import { describe, expect, it } from '@jest/globals';
import type { FullResultDetails, ResultSummary } from '@http-forge/core';
import {
  buildRepairRequest,
  selectFailedSummaries,
} from '../commands/assertionRepairCommands';

function summary(overrides: Partial<ResultSummary> = {}): ResultSummary {
  return {
    i: 1,
    it: 1,
    n: 'Get user',
    m: 0,
    s: 200,
    d: 10,
    p: true,
    ap: 1,
    af: 0,
    r: 'req-1',
    e: null,
    ...overrides,
  };
}

function details(overrides: Partial<FullResultDetails> = {}): FullResultDetails {
  return {
    index: 1,
    iteration: 1,
    requestId: 'req-1',
    name: 'Get user',
    method: 'GET',
    url: 'https://api.example.com/users/1',
    status: 500,
    statusText: 'Server Error',
    duration: 12,
    passed: false,
    timestamp: 1,
    request: {
      method: 'GET',
      url: 'https://api.example.com/users/1',
      headers: {},
      query: {},
      params: {},
      body: { type: 'none', content: null },
    },
    response: {
      headers: {
        'content-type': ['application/json', 'charset=utf-8'],
        'x-request-id': 'abc',
      },
      body: { error: 'boom' },
      time: 12,
      size: 20,
    },
    assertions: [
      { name: 'status is 200', passed: false, message: 'expected 200 got 500' },
      { name: 'body has id', passed: true, message: null },
    ],
    error: null,
    ...overrides,
  };
}

describe('selectFailedSummaries', () => {
  it('keeps failed, errored, and assertion-failing results only', () => {
    const selected = selectFailedSummaries([
      summary({ i: 1 }),
      summary({ i: 2, p: false }),
      summary({ i: 3, af: 1 }),
      summary({ i: 4, e: 'network error' }),
    ]);

    expect(selected.map((item) => item.i)).toEqual([2, 3, 4]);
  });
});

describe('buildRepairRequest', () => {
  it('maps the failed result into the core repair request', () => {
    const request = buildRepairRequest(
      details(),
      `pm.test('old', () => { pm.response.to.have.status(200); });`,
      'Users API',
    );

    expect(request.currentScript).toContain('pm.test');
    expect(request.request).toEqual({
      name: 'Get user',
      method: 'GET',
      url: 'https://api.example.com/users/1',
    });
    expect(request.response).toMatchObject({
      status: 500,
      statusText: 'Server Error',
      headers: {
        'content-type': 'application/json, charset=utf-8',
        'x-request-id': 'abc',
      },
      body: '{"error":"boom"}',
    });
    expect(request.failedAssertions).toEqual([
      { name: 'status is 200', message: 'expected 200 got 500' },
    ]);
    expect(request.businessContext).toBe('Users API');
  });
});
