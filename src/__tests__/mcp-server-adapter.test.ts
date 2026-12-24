import { afterEach, describe, expect, it } from '@jest/globals';
import { McpToolError, type McpTool } from '@http-forge/core';
import * as http from 'node:http';
import { createServer } from 'node:net';
import { McpServerService } from '../infrastructure/mcp/mcp-server';
import type { McpExecutor } from '../infrastructure/mcp/mcp-executor';
import type { McpToolRegistry } from '../infrastructure/mcp/mcp-tool-registry';

const DIAGNOSE_TOOL: McpTool = {
  name: 'http_forge_diagnose_run',
  description: 'Diagnose a failed run',
  inputSchema: { type: 'object', properties: {} },
  outputSchema: { type: 'object', additionalProperties: true },
};

const LIST_COLLECTIONS_TOOL: McpTool = {
  name: 'http_forge_list_collections',
  description: 'List collections',
  inputSchema: { type: 'object', properties: {} },
  outputSchema: { type: 'object', additionalProperties: true },
};

const LIST_FOLDERS_TOOL: McpTool = {
  name: 'http_forge_list_folders',
  description: 'List folders',
  inputSchema: { type: 'object', properties: {} },
  outputSchema: { type: 'object', additionalProperties: true },
};

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

function postJson(port: number, payload: Record<string, unknown>, protocolVersion?: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: '/mcp',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        ...(protocolVersion ? { 'Mcp-Protocol-Version': protocolVersion } : {}),
      },
    }, (res) => {
      let responseBody = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { responseBody += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(responseBody));
        } catch (error) {
          reject(error);
        }
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

describe('extension MCP HTTP adapter contract', () => {
  let service: McpServerService | undefined;

  afterEach(async () => {
    await service?.stop();
    service = undefined;
  });

  async function start(options: { tools?: McpTool[]; call?: (name: string, args: Record<string, unknown>) => Promise<string> } = {}): Promise<number> {
    const port = await freePort();
    const registry = {
      buildToolList: async () => options.tools ?? [DIAGNOSE_TOOL],
    } as unknown as McpToolRegistry;
    const executor = {
      call: options.call ?? (async () => JSON.stringify({ summary: 'ok' })),
      getPromptList: () => [],
      callPrompt: async () => ({ description: '', messages: [] }),
    } as unknown as McpExecutor;
    service = new McpServerService(registry, executor, port, undefined, process.cwd());
    await service.start();
    return port;
  }

  it('negotiates protocol versions and filters protocol-only tool fields', async () => {
    const port = await start();

    const init = await postJson(port, {
      jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' },
    });
    expect(init.result).toMatchObject({ protocolVersion: '2025-11-25', serverInfo: { name: 'http-forge' } });
    expect(init.result.instructions).toContain('nextActions');
    expect(init.result.instructions).not.toContain('MUST');

    const legacy = await postJson(port, { jsonrpc: '2.0', id: 2, method: 'tools/list' }, '2024-11-05');
    expect(legacy.result.tools[0]).not.toHaveProperty('outputSchema');

    const modern = await postJson(port, { jsonrpc: '2.0', id: 3, method: 'tools/list' }, '2025-06-18');
    expect(modern.result.tools[0]).toMatchObject({ outputSchema: { type: 'object' } });
  });

  it('returns structuredContent only on structured-output protocol revisions', async () => {
    const port = await start({
      call: async () => JSON.stringify({ status: 'success', summary: 'diagnosed', data: { runId: 'run-1' } }),
    });

    const modern = await postJson(port, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: DIAGNOSE_TOOL.name, arguments: { runId: 'run-1' } },
    }, '2025-06-18');
    expect(modern.result.structuredContent).toMatchObject({ status: 'success', data: { runId: 'run-1' } });
    expect(JSON.parse(modern.result.content[0].text)).toMatchObject({ status: 'success' });

    const legacy = await postJson(port, {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: DIAGNOSE_TOOL.name, arguments: { runId: 'run-1' } },
    }, '2024-11-05');
    expect(legacy.result).not.toHaveProperty('structuredContent');
    expect(JSON.parse(legacy.result.content[0].text)).toMatchObject({ status: 'success' });
  });

  it('deduplicates structuredContent for management tools and passes flat results through', async () => {
    const legacyResult = {
      collections: [{ name: 'Demo' }],
      status: 'success',
      summary: 'Found 1 collection(s).',
      data: { collections: [{ name: 'Demo' }] },
      artifacts: [],
      warnings: [],
      truncated: false,
      nextActions: [],
    };
    const port = await start({
      tools: [LIST_COLLECTIONS_TOOL, LIST_FOLDERS_TOOL],
      call: async (name) => name === LIST_COLLECTIONS_TOOL.name
        ? JSON.stringify(legacyResult)
        : JSON.stringify({ collection: 'Demo', folders: [] }),
    });

    const modern = await postJson(port, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: LIST_COLLECTIONS_TOOL.name, arguments: {} },
    }, '2025-06-18');
    expect(modern.result.structuredContent).toMatchObject({
      status: 'success',
      data: { collections: [{ name: 'Demo' }] },
    });
    expect(modern.result.structuredContent).not.toHaveProperty('collections');
    const modernText = JSON.parse(modern.result.content[0].text);
    expect(modernText).toEqual(modern.result.structuredContent);
    expect(modernText).not.toHaveProperty('collections');

    const flat = await postJson(port, {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: LIST_FOLDERS_TOOL.name, arguments: {} },
    }, '2025-06-18');
    expect(flat.result.structuredContent).toEqual({ collection: 'Demo', folders: [] });
  });

  it('attaches stable error data codes while preserving JSON-RPC messages', async () => {
    const port = await start({
      call: async () => {
        throw new McpToolError('NOT_FOUND', 'Run missing');
      },
    });

    const response = await postJson(port, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: DIAGNOSE_TOOL.name, arguments: { runId: 'missing' } },
    });
    expect(response.error).toMatchObject({
      code: -32603,
      message: 'Run missing',
      data: { code: 'NOT_FOUND' },
    });
  });

  it('recovers after a failed start when the port is already in use', async () => {
    const port = await freePort();
    const blocker = http.createServer();
    await new Promise<void>((resolve, reject) => {
      blocker.once('error', reject);
      blocker.listen(port, '127.0.0.1', () => resolve());
    });

    try {
      const registry = {
        buildToolList: async () => [DIAGNOSE_TOOL],
      } as unknown as McpToolRegistry;
      const executor = {
        call: async () => '{}',
        getPromptList: () => [],
        callPrompt: async () => ({ description: '', messages: [] }),
      } as unknown as McpExecutor;
      service = new McpServerService(registry, executor, port, undefined, process.cwd());

      await expect(service.start()).rejects.toThrow(/already in use/);
      expect(service.isRunning()).toBe(false);

      await new Promise<void>((resolve) => blocker.close(() => resolve()));

      // A retry must bind the port instead of resolving against the failed instance.
      await service.start();
      expect(service.isRunning()).toBe(true);

      const health = await new Promise<any>((resolve, reject) => {
        http.get({ host: '127.0.0.1', port, path: '/health' }, (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => { body += chunk; });
          res.on('end', () => resolve(JSON.parse(body)));
        }).on('error', reject);
      });
      expect(health).toEqual({ status: 'ok', port });
    } finally {
      if (blocker.listening) {
        await new Promise<void>((resolve) => blocker.close(() => resolve()));
      }
    }
  });

  it('adds a structured diagnosis follow-up to failed run summaries without imperative instructions', async () => {
    const port = await start({
      call: async () => JSON.stringify({
        runId: 'run-1',
        status: 'completed',
        summary: { total: 1, passed: 0, failed: 1, allPassed: false },
        failedRequests: [{ name: 'Login', status: 500 }],
      }),
    });

    const response = await postJson(port, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'http_forge_get_run_summary', arguments: { runId: 'run-1' } },
    });
    const text = response.result.content[0].text as string;
    const parsed = JSON.parse(text) as {
      nextActions: Array<{ tool: string; args: Record<string, unknown> }>;
      _nextStep: string;
    };

    expect(parsed.nextActions[0]).toMatchObject({
      tool: 'diagnose_run',
      args: { runId: 'run-1', offset: 0, limit: 50 },
    });
    expect(parsed._nextStep).toContain('diagnose_run');
    expect(parsed._nextStep).not.toContain('MUST');
  });
});
