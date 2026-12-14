/**
 * Mock server commands.
 *
 * Single Responsibility: start/stop a local mock server inside VS Code. Route
 * derivation (collection, AI intent, OpenAPI spec) and the HTTP server itself
 * live in @http-forge/core so the CLI and extension share one implementation.
 */

import * as fs from 'fs';
import * as vscode from 'vscode';
import {
  buildMockRoutesFromCollection,
  createMockServer,
  generateMockRoutesFromIntent,
  generateMockRoutesFromSpec,
  type MockRoute,
  type MockServerHandle,
} from '@http-forge/core';
import { createAiProvider } from '../infrastructure/ai-provider-factory';
import { COMMAND_IDS } from '../shared/constants';
import type { CommandContext } from './command-context';

export function registerMockServerCommands(ctx: CommandContext): void {
  const { context, collectionService } = ctx;

  let active: MockServerHandle | undefined;
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 99);
  context.subscriptions.push(status);

  const updateStatus = (): void => {
    if (active) {
      status.text = `$(server) Mock ● ${active.port}`;
      status.tooltip = `HTTP Forge mock server on ${active.url} — click to stop`;
      status.command = COMMAND_IDS.stopMockServer;
      status.show();
    } else {
      status.hide();
    }
  };

  const stop = async (): Promise<void> => {
    if (!active) return;
    await active.close();
    active = undefined;
    updateStatus();
    vscode.window.showInformationMessage('HTTP Forge mock server stopped.');
  };

  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_IDS.startMockServer, async () => {
      if (active) {
        const choice = await vscode.window.showWarningMessage(
          `A mock server is already running on port ${active.port}.`,
          'Stop it',
          'Cancel'
        );
        if (choice === 'Stop it') await stop();
        return;
      }

      const source = await vscode.window.showQuickPick(
        [
          { label: 'From a collection', action: 'collection' as const },
          { label: 'From a natural-language description (AI)', action: 'intent' as const },
          { label: 'From an OpenAPI spec file (AI)', action: 'spec' as const },
        ],
        { placeHolder: 'Choose how to build mock routes' }
      );
      if (!source) return;

      let routes: MockRoute[] = [];
      try {
        if (source.action === 'collection') {
          routes = await routesFromCollection();
        } else if (source.action === 'intent') {
          routes = await routesFromIntent();
        } else {
          routes = await routesFromSpec();
        }
      } catch (error: any) {
        vscode.window.showErrorMessage(`Mock setup failed: ${error?.message ?? error}`);
        return;
      }
      if (!routes || routes.length === 0) {
        vscode.window.showWarningMessage('No mock routes were produced.');
        return;
      }

      const portInput = await vscode.window.showInputBox({
        prompt: 'Port to listen on',
        value: '3001',
        validateInput: (value) => {
          const port = Number(value);
          return Number.isInteger(port) && port > 0 && port < 65536 ? undefined : 'Enter a valid port (1-65535)';
        },
      });
      if (portInput === undefined) return;

      try {
        active = await createMockServer({ routes, port: Number(portInput) });
        updateStatus();
        const open = await vscode.window.showInformationMessage(
          `Mock server running at ${active.url} (${routes.length} routes).`,
          'Copy URL',
          'Stop'
        );
        if (open === 'Copy URL') {
          await vscode.env.clipboard.writeText(active.url);
        } else if (open === 'Stop') {
          await stop();
        }
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to start mock server: ${error?.message ?? error}`);
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_IDS.stopMockServer, stop),
    new vscode.Disposable(() => { void active?.close(); })
  );

  async function routesFromCollection(): Promise<MockRoute[]> {
    const collections = await collectionService.getAllCollections();
    if (collections.length === 0) {
      vscode.window.showWarningMessage('No collections found. Create a collection first.');
      return [];
    }
    const picked = await vscode.window.showQuickPick(
      collections.map((collection) => ({ label: collection.name, collection })),
      { placeHolder: 'Choose a collection to mock' }
    );
    return picked ? buildMockRoutesFromCollection(picked.collection) : [];
  }

  async function routesFromIntent(): Promise<MockRoute[]> {
    const intent = await vscode.window.showInputBox({
      prompt: 'Describe the API to mock',
      placeHolder: 'e.g. A users API with list, get, create and delete',
    });
    if (!intent) return [];
    const provider = await createAiProvider(ctx.context.secrets);
    return vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Generating mock routes…' },
      () => generateMockRoutesFromIntent(provider, intent)
    );
  }

  async function routesFromSpec(): Promise<MockRoute[]> {
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      filters: { OpenAPI: ['json', 'yaml', 'yml'] },
      openLabel: 'Use this spec',
    });
    if (!picked?.length) return [];
    const specText = fs.readFileSync(picked[0].fsPath, 'utf-8');
    const provider = await createAiProvider(ctx.context.secrets);
    return vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Generating mock routes…' },
      () => generateMockRoutesFromSpec(provider, specText)
    );
  }
}
