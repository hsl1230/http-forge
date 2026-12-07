/**
 * API discovery commands.
 *
 * Single Responsibility: register the "Discover APIs" command that scans the
 * workspace and populates the Discovered APIs tree view.
 */

import type { ApiSourceKind } from '@http-forge/core';
import * as vscode from 'vscode';
import { COMMAND_IDS } from '../shared/constants';
import type { CommandContext } from './command-context';

const SOURCE_FILTERS: Array<{ label: string; kind: ApiSourceKind | 'all' }> = [
  { label: 'All sources', kind: 'all' },
  { label: 'Source code', kind: 'source-code' },
  { label: 'OpenAPI', kind: 'openapi' },
  { label: 'HAR capture', kind: 'har' },
  { label: 'cURL', kind: 'curl' },
  { label: 'Postman', kind: 'postman' },
  { label: 'GraphQL', kind: 'graphql' },
  { label: 'Manual', kind: 'manual' },
];

export function registerDiscoveryCommands(ctx: CommandContext): void {
  const { context, discoveredApisTreeProvider } = ctx;

  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_IDS.discoverApis, async () => {
      await discoveredApisTreeProvider.scan();
    }),
    vscode.commands.registerCommand(COMMAND_IDS.filterDiscoveredApisBySource, async () => {
      const current = discoveredApisTreeProvider.getSourceFilter();
      const picked = await vscode.window.showQuickPick(
        SOURCE_FILTERS.map((filter) => ({
          label: filter.label,
          description: filter.kind === current ? 'current' : undefined,
          sourceKind: filter.kind,
        })),
        { placeHolder: 'Filter discovered APIs by inventory source' }
      );
      if (picked) {
        discoveredApisTreeProvider.setSourceFilter(picked.sourceKind);
      }
    })
  );
}
