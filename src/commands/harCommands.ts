/**
 * HAR import commands.
 *
 * Single Responsibility: register the command that imports HAR archives
 * (browser/network captures). Matched captures are recorded as request history;
 * unmatched captures are imported as a new collection. Kept separate from the
 * OpenAPI registrar so each import format owns its own command module.
 */

import { importHarCaptures, parseHar } from '@http-forge/core';
import * as vscode from 'vscode';
import { COMMAND_IDS } from '../shared/constants';
import type { CommandContext } from './command-context';

export function registerHarCommands(ctx: CommandContext): void {
  const {
    context,
    collectionService,
    envConfigService,
    container,
    collectionsTreeProvider,
    environmentsTreeProvider,
  } = ctx;

  // Import HAR Archive
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_IDS.importHar, async () => {
      // File picker
      const fileUri = await vscode.window.showOpenDialog({
        canSelectFiles: true,
        canSelectFolders: false,
        canSelectMany: false,
        filters: {
          'HAR Files': ['har', 'json']
        },
        title: 'Import HAR Archive'
      });
      if (!fileUri?.[0]) return;

      // Quick pick: collection name (used for the unmatched captures collection)
      const fileName = fileUri[0].fsPath.split('/').pop()?.replace(/\.(har|json)$/i, '') || 'Imported from HAR';
      const collectionName = await vscode.window.showInputBox({
        prompt: 'Collection name for unmatched requests',
        value: fileName,
        placeHolder: 'My Session'
      });
      if (!collectionName) return;

      try {
        const fs = await import('fs');
        const raw = await fs.promises.readFile(fileUri[0].fsPath, 'utf-8');

        const result = await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: 'Importing HAR archive...' },
          async () => {
            const { requests } = parseHar(raw, { skipFailed: false });
            return importHarCaptures(
              {
                collection: collectionService,
                environmentConfig: envConfigService,
                requestHistory: container.requestHistory,
              },
              requests,
              { collectionName },
            );
          }
        );

        collectionsTreeProvider.refresh();
        if (result.environmentsCreated.length > 0) {
          environmentsTreeProvider.refresh();
        }

        const parts: string[] = [];
        if (result.collection) {
          parts.push(
            `Created "${result.collection.name}" (${result.createdRequestCount} requests)`,
          );
        }
        if (result.matchedCount > 0) {
          parts.push(`Recorded ${result.matchedCount} matched capture(s) as request history`);
        }
        if (result.environmentsCreated.length > 0) {
          parts.push(`Created environment(s): ${result.environmentsCreated.join(', ')}`);
        }
        vscode.window.showInformationMessage(
          parts.length > 0 ? parts.join('. ') : 'No requests found in HAR archive',
        );
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        vscode.window.showErrorMessage(`Failed to import HAR archive: ${message}`);
      }
    })
  );
}
