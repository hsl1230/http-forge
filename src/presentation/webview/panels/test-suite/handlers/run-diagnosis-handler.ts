/** Deterministic run diagnosis for the Test Suite results webview. */

import {
  buildResultFileName,
  buildRunCascadeGroups,
  buildRunFailureClusters,
  buildRunFailureEvidencePage,
  classifyRunFailures,
  type CascadeRequestSource,
  type FullResultDetails,
  type IResultStorageService,
  type ITestSuiteStore,
  type RunDiagnosticResult,
  type RunFailureEvidenceInput,
} from '@http-forge/core';
import type { IMessageHandler, IWebviewMessenger } from '../../../shared-interfaces';

const MAX_FAILURES = 50;

function isFailedSummary(summary: { p?: boolean; af?: number; e?: string | null }): boolean {
  return summary.p === false || (summary.af ?? 0) > 0 || Boolean(summary.e);
}

function toDiagnosticInput(details: FullResultDetails): RunDiagnosticResult {
  return {
    requestId: details.requestId,
    name: details.name,
    iteration: details.iteration,
    passed: false,
    status: details.status,
    error: details.error,
    request: {
      url: details.request?.url ?? details.url,
      headers: details.request?.headers ?? {},
      body: details.request?.body,
    },
    response: {
      status: details.status,
      body: details.response?.body,
      headers: details.response?.headers,
    },
    duration: details.duration,
    assertions: (details.assertions ?? []).map((assertion) => ({
      name: assertion.name,
      passed: assertion.passed,
      message: assertion.message,
      status: assertion.status,
    })),
  };
}

function toEvidenceInput(details: FullResultDetails): RunFailureEvidenceInput {
  const requestBody = details.request?.body;
  return {
    requestId: details.requestId,
    name: details.name,
    iteration: details.iteration,
    method: details.method,
    url: details.url,
    requestHeaders: details.request?.headers,
    // Persisted request bodies use the `{ type, content }` wrapper; the shared
    // evidence builder expects the body value itself (matching the core run store).
    requestBody: requestBody && typeof requestBody === 'object' && 'content' in requestBody
      ? requestBody.content
      : requestBody,
    status: details.status,
    duration: details.duration,
    headers: details.response?.headers,
    body: details.response?.body,
    failedTests: (details.assertions ?? [])
      .filter((assertion) => !assertion.passed)
      .map((assertion) => ({ name: assertion.name })),
  };
}

export class RunDiagnosisHandler implements IMessageHandler {
  private static readonly SUPPORTED_COMMANDS = ['diagnoseRun'];

  constructor(
    private readonly resultStorage: IResultStorageService,
    private readonly suiteStore: ITestSuiteStore,
    /** Resolves request scripts/URLs: saved suites hold only request references. */
    private readonly collections?: CascadeRequestSource,
  ) {}

  getSupportedCommands(): string[] {
    return RunDiagnosisHandler.SUPPORTED_COMMANDS;
  }

  async handle(command: string, message: any, messenger: IWebviewMessenger): Promise<boolean> {
    if (command !== 'diagnoseRun') return false;
    const suite = this.suiteStore.getSuite();
    const runId = typeof message.runId === 'string' ? message.runId : '';
    if (!suite || !runId || message.suiteId !== suite.id) {
      messenger.postMessage({ type: 'runDiagnosisResult', error: 'The selected suite run is no longer available.' });
      return true;
    }

    try {
      const manifest = await this.resultStorage.getManifest(suite.id, runId);
      if (manifest.status === 'running') {
        messenger.postMessage({ type: 'runDiagnosisResult', error: 'Wait for the run to finish before diagnosing it.' });
        return true;
      }
      const failedSummaries = [];
      for (let page = 1; page <= manifest.totalIndexPages && failedSummaries.length <= MAX_FAILURES; page += 1) {
        const indexPage = await this.resultStorage.getIndexPage(suite.id, runId, page);
        for (const summary of indexPage.summaries) {
          if (isFailedSummary(summary)) failedSummaries.push(summary);
          if (failedSummaries.length > MAX_FAILURES) break;
        }
      }

      const shownSummaries = failedSummaries.slice(0, MAX_FAILURES);
      const detailResults = await Promise.all(shownSummaries.map((summary) =>
        this.resultStorage.getResultDetails(
          suite.id,
          runId,
          buildResultFileName(summary.i, summary.it, summary.r),
        ).catch(() => undefined),
      ));
      const details = detailResults.filter((value): value is FullResultDetails => value !== undefined);
      const diagnosticInputs = details.map(toDiagnosticInput);
      const classifications = classifyRunFailures(diagnosticInputs);
      const evidencePage = buildRunFailureEvidencePage(details.map(toEvidenceInput), MAX_FAILURES);
      const evidenceIdByRequest = new Map<string, string>();
      details.forEach((detail, index) => {
        const evidence = evidencePage.evidence[index];
        if (evidence) evidenceIdByRequest.set(`${detail.requestId}\u0000${detail.iteration}`, evidence.evidenceId);
      });

      messenger.postMessage({
        type: 'runDiagnosisResult',
        diagnosis: {
          runId,
          runStatus: manifest.status,
          totalFailures: manifest.stats.failed,
          diagnosed: classifications.length,
          truncated: manifest.stats.failed > details.length || evidencePage.truncated,
          clusters: buildRunFailureClusters(classifications, evidenceIdByRequest),
          cascadeGroups: buildRunCascadeGroups({
            results: diagnosticInputs,
            classifications,
            suite,
            collections: this.collections,
            evidenceIdByFailure: new Map(classifications.map((c) => {
              const id = evidenceIdByRequest.get(`${c.requestId}\u0000${c.iteration}`);
              return [`${c.requestId}\u0000${c.iteration}`, id ? [id] : []] as const;
            })),
          }),
          evidence: evidencePage.evidence,
        },
      });
    } catch (error) {
      messenger.postMessage({
        type: 'runDiagnosisResult',
        error: error instanceof Error ? error.message : 'Could not diagnose this saved run.',
      });
    }
    return true;
  }
}
