import { describe, expect, it } from '@jest/globals';
import { buildMcpToolList, type Collection } from '@http-forge/core';
import { McpToolRegistry } from '../infrastructure/mcp/mcp-tool-registry';

function makeCollection(): Collection {
  return {
    id: 'c1',
    name: 'Demo Collection',
    description: '',
    version: 1,
    items: [{
      type: 'request',
      id: 'r1',
      name: 'Get User',
      method: 'GET',
      url: 'http://example.test/users/1',
      headers: [],
      query: [],
      body: null,
      scripts: {},
    }],
  } as unknown as Collection;
}

describe('B-09 core/extension MCP tool-list parity', () => {
  it('produces identical tool names and input schemas in both servers', async () => {
    const collection = makeCollection();
    const config = {
      toolMode: 'drilldown',
      excludedCollections: [],
      excludedSuites: [],
    } as never;
    const registry = new McpToolRegistry(
      { getAllCollections: () => [collection] } as never,
      { getAllSuites: async () => [] } as never,
      { getMcpConfig: () => config, getWorkspacePath: () => undefined } as never,
    );

    const extensionTools = await registry.buildToolList();
    const coreTools = buildMcpToolList([collection], [], config, undefined);

    expect(extensionTools.map((t) => t.name)).toEqual(coreTools.map((t) => t.name));
    expect(extensionTools.map((t) => t.inputSchema)).toEqual(coreTools.map((t) => t.inputSchema));
    expect(extensionTools.map((t) => t.outputSchema)).toEqual(coreTools.map((t) => t.outputSchema));
    // P0 contract tools all advertise precise output schemas in both.
    for (const name of ['diagnose_run', 'compare_runs', 'run_request', 'run_suite']) {
      expect(extensionTools.find((t) => t.name === name)?.outputSchema).toMatchObject({ type: 'object' });
    }
  });
});
