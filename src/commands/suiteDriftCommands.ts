import * as vscode from 'vscode';
import { COMMAND_IDS } from '../shared/constants';
import type { CommandContext } from './command-context';

interface DriftResult { broken: number; mismatches: number; lines: string[]; }

async function runCheck(ctx: CommandContext): Promise<DriftResult> {
  const { testSuiteService, collectionService } = ctx as any;
  const suites = (await testSuiteService?.getAllSuites?.()) ?? [];
  const collections = collectionService?.getAllCollections?.() ?? [];
  const colById = new Map(collections.map((c: any) => [c.id, c]));

  let broken = 0;
  let mismatches = 0;
  const lines: string[] = [];

  const walkCollect = (nodes: any[], ids: Set<string>) => {
    for (const n of nodes || []) {
      if (!n || typeof n !== 'object') continue;
      if (n.type === 'request' && n.request?.collectionId) ids.add(String(n.request.collectionId));
      if (Array.isArray(n.nodes)) walkCollect(n.nodes, ids);
      if (Array.isArray(n.then)) walkCollect(n.then, ids);
      if (Array.isArray(n.else)) walkCollect(n.else, ids);
    }
  };

  const checkRefs = (nodes: any[], cid: string) => {
    for (const n of nodes || []) {
      if (!n || typeof n !== 'object') continue;
      if (n.type === 'request' && n.request?.collectionId === cid) {
        const req = collectionService?.findRequest?.(cid, n.request.requestId);
        if (!req) {
          broken++;
          lines.push(`- Suite "${n.request?.name ?? '?'}": request "${n.request.requestId}" not found in collection "${cid}"`);
        }
      }
      if (Array.isArray(n.nodes)) checkRefs(n.nodes, cid);
      if (Array.isArray(n.then)) checkRefs(n.then, cid);
      if (Array.isArray(n.else)) checkRefs(n.else, cid);
    }
  };

  for (const suite of suites) {
    const ids = new Set<string>();
    walkCollect(Array.isArray(suite.nodes) ? suite.nodes : [], ids);
    for (const cid of ids) {
      const col = colById.get(cid);
      if (!col) {
        broken++;
        lines.push(`- Suite "${suite.name}": collection "${cid}" not found`);
        continue;
      }
      const pinned = suite.collectionVersions?.[cid];
      if (pinned && (col as any)?.version && String((col as any)?.version) !== String(pinned)) {
        mismatches++;
        lines.push(`- Suite "${suite.name}": collection "${cid}" pinned v${pinned}, current v${(col as any)?.version}`);
      }
      checkRefs(Array.isArray(suite.nodes) ? suite.nodes : [], cid);
    }
  }

  return { broken, mismatches, lines };
}

export function registerSuiteDriftCommands(ctx: CommandContext): void {
  const { context } = ctx as any;

  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_IDS.checkSuiteDrift, async () => {
      const result = await runCheck(ctx);
      const channel = vscode.window.createOutputChannel('HTTP Forge Suite Drift');
      channel.clear();
      channel.appendLine(`Suite drift check: ${result.broken} broken reference(s), ${result.mismatches} version mismatch(es).`);
      result.lines.forEach((l) => channel.appendLine(l));
      channel.show(true);
      if (result.broken + result.mismatches === 0) {
        vscode.window.showInformationMessage('No suite drift detected.');
      } else {
        vscode.window.showWarningMessage(`Suite drift: ${result.broken} broken, ${result.mismatches} version mismatch(es).`);
      }
    })
  );

  // Debounced file watcher: auto-check on collection/suite changes.
  const watcher = vscode.workspace.createFileSystemWatcher('**/assets/{collections,suites}/**');
  let timer: NodeJS.Timeout | undefined;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      const result = await runCheck(ctx);
      if (result.broken + result.mismatches > 0) {
        vscode.window.showWarningMessage(
          `Suite drift detected: ${result.broken} broken, ${result.mismatches} version mismatch(es).`,
          'Review'
        ).then((choice) => {
          if (choice === 'Review') vscode.commands.executeCommand(COMMAND_IDS.checkSuiteDrift);
        });
      }
    }, 2000);
  };
  watcher.onDidChange(trigger);
  watcher.onDidCreate(trigger);
  watcher.onDidDelete(trigger);
  context.subscriptions.push(watcher);

  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_IDS.proposeSuiteUpdates, async () => {
      vscode.window.showInformationMessage('Run MCP tool propose_update (or CLI http-forge drift) to review proposed suite updates. Full diff/apply UI is planned.');
    })
  );
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_IDS.healSuiteAssertions, async () => {
      vscode.window.showInformationMessage('Run MCP tool heal_assertions after a suite run to repair failing assertions. Full apply UI is planned.');
    })
  );
}

