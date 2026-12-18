import * as crypto from 'crypto';
import * as fs from 'fs';
import type { CollectionService, ConfigService, TestSuiteService } from '@http-forge/core';
import {
    buildCoverageTrend,
    computeCoverage,
    renderCoverageReportHtml,
} from '@http-forge/core';
import * as vscode from 'vscode';

/**
 * Coverage Report Panel — visual dashboard for test coverage.
 *
 * Single Responsibility: present the core coverage report (endpoint coverage,
 * trend series from stored runs, HTML export). The calculation and rendering
 * live in @http-forge/core so the CLI/MCP share the same numbers.
 */
export class CoverageReportPanel {
    private static instance: CoverageReportPanel | undefined;
    private panel: vscode.WebviewPanel;
    private lastHtmlExport = '';

    private constructor(
        private readonly extensionUri: vscode.Uri,
        private collectionService: CollectionService,
        private testSuiteService: TestSuiteService,
        private configService?: ConfigService,
    ) {
        this.panel = vscode.window.createWebviewPanel(
            'httpForge.coverageReport',
            'Test Coverage Report',
            vscode.ViewColumn.One,
            { enableScripts: true, retainContextWhenHidden: true },
        );
        this.panel.iconPath = vscode.Uri.joinPath(this.extensionUri, 'resources', 'icons', 'coverage.svg');
        this.panel.onDidDispose(() => { CoverageReportPanel.instance = undefined; });
        this.panel.webview.onDidReceiveMessage((message) => {
            if (message?.command === 'exportCoverage') {
                void this.exportHtml();
            }
        });
        this.render();
    }

    static createOrShow(
        extensionUri: vscode.Uri,
        collectionService: CollectionService,
        testSuiteService: TestSuiteService,
        configService?: ConfigService,
    ): void {
        if (CoverageReportPanel.instance) {
            CoverageReportPanel.instance.panel.reveal();
            CoverageReportPanel.instance.render();
            return;
        }
        CoverageReportPanel.instance = new CoverageReportPanel(
            extensionUri,
            collectionService,
            testSuiteService,
            configService,
        );
    }

    private async render(): Promise<void> {
        const collections = await this.collectionService.getAllCollections();
        const suites = await this.testSuiteService.getAllSuites();
        const report = computeCoverage(collections, suites);

        let trends: ReturnType<typeof buildCoverageTrend> = [];
        try {
            const resultsPath = this.configService?.getResultsPath();
            if (resultsPath) trends = buildCoverageTrend(resultsPath, collections);
        } catch {
            // Trends are best-effort; the panel still renders coverage.
        }

        this.panel.webview.html = renderCoverageReportHtml(report, trends, { nonce: this.nonce() });
        this.lastHtmlExport = renderCoverageReportHtml(report, trends);
    }

    private async exportHtml(): Promise<void> {
        if (!this.lastHtmlExport) {
            vscode.window.showWarningMessage('Coverage report is not ready yet.');
            return;
        }
        const target = await vscode.window.showSaveDialog({
            filters: { HTML: ['html'] },
            saveLabel: 'Export Coverage Report',
            defaultUri: vscode.Uri.file('coverage-report.html'),
        });
        if (!target) return;
        try {
            fs.writeFileSync(target.fsPath, this.lastHtmlExport, 'utf-8');
            const open = await vscode.window.showInformationMessage(
                `Coverage report exported to ${target.fsPath}`,
                'Open'
            );
            if (open === 'Open') {
                await vscode.env.openExternal(target);
            }
        } catch (error: any) {
            vscode.window.showErrorMessage(`Failed to export coverage report: ${error?.message ?? error}`);
        }
    }

    private nonce(): string {
        return crypto.randomBytes(16).toString('base64').replace(/[^a-zA-Z0-9]/g, '');
    }
}
