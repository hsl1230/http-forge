/**
 * AI assertion repair command.
 *
 * Failed suite result → validated repair proposal → preview → explicit apply.
 * The proposal/validation logic lives in core; this module is the VS Code
 * adapter that selects a failed result and writes the approved script back.
 */

import {
  buildResultFileName,
  proposeAssertionRepair,
  ResultStorageService,
  type AssertionRepairRequest,
  type FullResultDetails,
  type IAiProvider,
  type ResultSummary,
  type RunManifest,
  type TestSuite,
} from '@http-forge/core';
import * as vscode from 'vscode';
import { createAiProvider } from '../infrastructure/ai-provider-factory';
import { COMMAND_IDS } from '../shared/constants';
import type { CommandContext } from './command-context';

/** Failed, errored, or assertion-failing summaries from a run index. */
export function selectFailedSummaries(summaries: ResultSummary[]): ResultSummary[] {
  return summaries.filter((summary) => !summary.p || summary.af > 0 || Boolean(summary.e));
}

function flattenHeaders(headers: Record<string, string | string[]>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers ?? {})) {
    out[key] = Array.isArray(value) ? value.join(', ') : String(value);
  }
  return out;
}

function responseBody(details: FullResultDetails): string | undefined {
  const body = details.response?.body;
  if (body === undefined || body === null) return undefined;
  if (typeof body === 'string') return body;
  try {
    return JSON.stringify(body);
  } catch {
    return String(body);
  }
}

/** Pure mapping from a failed result to the core repair request. */
export function buildRepairRequest(
  details: FullResultDetails,
  currentScript: string,
  businessContext?: string,
): AssertionRepairRequest {
  return {
    currentScript,
    request: {
      name: details.name,
      method: details.method,
      url: details.url,
    },
    response: {
      status: details.status,
      statusText: details.statusText,
      headers: flattenHeaders(details.response?.headers ?? {}),
      body: responseBody(details),
    },
    failedAssertions: (details.assertions ?? [])
      .filter((assertion) => !assertion.passed)
      .map((assertion) => ({
        name: assertion.name,
        message: assertion.message ?? undefined,
      })),
    businessContext,
  };
}

async function pickSuite(ctx: CommandContext): Promise<TestSuite | undefined> {
  const suites = await ctx.testSuiteService.getAllSuites();
  if (suites.length === 0) {
    vscode.window.showWarningMessage('No test suites found.');
    return undefined;
  }
  const picked = await vscode.window.showQuickPick(
    suites.map((suite) => ({
      label: suite.name,
      description: `${suite.nodes?.length ?? 0} node(s)`,
      detail: suite.id,
      suite,
    })),
    { placeHolder: 'Select the suite whose failed assertions should be repaired' },
  );
  return picked?.suite;
}

async function pickRun(
  storage: ResultStorageService,
  suite: TestSuite,
): Promise<RunManifest | undefined> {
  const runs = (await storage.listRuns(suite.id))
    .slice()
    .sort((a, b) => (b.startTime ?? '').localeCompare(a.startTime ?? ''));
  if (runs.length === 0) {
    vscode.window.showWarningMessage(`No saved runs found for suite "${suite.name}". Run it first.`);
    return undefined;
  }
  const picked = await vscode.window.showQuickPick(
    runs.slice(0, 30).map((run) => ({
      label: run.runId,
      description: `${run.status} · ${run.environment} · ${run.startTime}`,
      run,
    })),
    { placeHolder: 'Select a run to repair' },
  );
  return picked?.run;
}

async function pickFailedSummary(
  storage: ResultStorageService,
  suite: TestSuite,
  run: RunManifest,
): Promise<ResultSummary | undefined> {
  const summaries: ResultSummary[] = [];
  for (let page = 1; page <= Math.max(1, run.totalIndexPages); page++) {
    try {
      const indexPage = await storage.getIndexPage(suite.id, run.runId, page);
      summaries.push(...indexPage.summaries);
    } catch {
      // Skip a missing page; the remaining results are still useful.
    }
  }

  const failed = selectFailedSummaries(summaries);
  if (failed.length === 0) {
    vscode.window.showInformationMessage('This run has no failed requests or assertions to repair.');
    return undefined;
  }

  const picked = await vscode.window.showQuickPick(
    failed.map((summary) => ({
      label: summary.n,
      description: `#${summary.i} · ${summary.af} failed assertion(s)${summary.e ? ` · ${summary.e}` : ''}`,
      summary,
    })),
    { placeHolder: 'Select the failed request to repair' },
  );
  return picked?.summary;
}

async function healSuiteAssertions(ctx: CommandContext): Promise<void> {
  const suite = await pickSuite(ctx);
  if (!suite) return;

  const storage = new ResultStorageService(ctx.configService);
  const run = await pickRun(storage, suite);
  if (!run) return;

  const summary = await pickFailedSummary(storage, suite, run);
  if (!summary) return;

  let details: FullResultDetails;
  try {
    details = await storage.getResultDetails(
      suite.id,
      run.runId,
      buildResultFileName(summary.i, summary.it, summary.r),
    );
  } catch (error) {
    vscode.window.showErrorMessage(
      `Could not load result detail: ${error instanceof Error ? error.message : String(error)}`,
    );
    return;
  }

  const collection = details.collectionName
    ? ctx.collectionService.getCollectionByName(details.collectionName)
    : undefined;
  const owningCollection = collection
    ?? ctx.collectionService.getAllCollections()
      .find((candidate) => ctx.collectionService.findRequest(candidate.id, details.requestId));
  if (!owningCollection) {
    vscode.window.showErrorMessage(`Could not find the collection for request "${details.name}".`);
    return;
  }

  const request = ctx.collectionService.getRequestDetail(owningCollection.id, details.requestId)
    ?? ctx.collectionService.findRequest(owningCollection.id, details.requestId);
  if (!request) {
    vscode.window.showErrorMessage(`Could not find request "${details.name}" in collection "${owningCollection.name}".`);
    return;
  }

  const currentScript = ctx.collectionService.getRequestScript(
    owningCollection.id,
    details.requestId,
    'post-response',
  ) ?? '';

  let provider: IAiProvider;
  try {
    provider = await createAiProvider(ctx.context.secrets);
  } catch (error) {
    vscode.window.showErrorMessage(
      `No AI provider available: ${error instanceof Error ? error.message : String(error)}`,
    );
    return;
  }

  const proposal = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: 'HTTP Forge: repairing assertions…' },
    () => proposeAssertionRepair(
      provider,
      buildRepairRequest(details, currentScript),
    ),
  );

  if (!proposal.validation.valid) {
    vscode.window.showErrorMessage(
      `AI repair failed validation: ${proposal.validation.fatal.join('; ')}`,
    );
    return;
  }

  const script = String(proposal.validation.normalized ?? proposal.artifact);
  const warningText = proposal.warnings.length > 0
    ? `\n\nWarnings: ${proposal.warnings.join('; ')}`
    : '';
  const choice = await vscode.window.showInformationMessage(
    `${proposal.preview}${warningText}`,
    { modal: true },
    'Apply',
    'Preview',
  );
  if (!choice) return;

  if (choice === 'Preview') {
    const document = await vscode.workspace.openTextDocument({ content: script, language: 'javascript' });
    await vscode.window.showTextDocument(document, { preview: true });
    const apply = await vscode.window.showInformationMessage(
      'Apply this repaired post-response script?',
      { modal: true },
      'Apply',
    );
    if (apply !== 'Apply') return;
  }

  const saved = await ctx.collectionService.setRequestScript(
    owningCollection.id,
    details.requestId,
    'post-response',
    script,
  );
  if (!saved) {
    vscode.window.showErrorMessage('Failed to save the repaired script.');
    return;
  }
  ctx.collectionsTreeProvider.refresh();
  vscode.window.showInformationMessage(`Repaired assertions for "${details.name}".`);
}

export function registerAssertionRepairCommands(ctx: CommandContext): void {
  ctx.context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_IDS.healSuiteAssertions, () => healSuiteAssertions(ctx)),
  );
}
