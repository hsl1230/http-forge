/**
 * Discovered APIs tree view.
 *
 * Phase 1 UI surface: scans the workspace folder for backend endpoints using
 * core's ApiDiscoveryService (all six providers) and shows them grouped by
 * framework, with method/path/provenance. A refresh action re-scans.
 */

import {
    ApiDiscoveryService,
    ApiInventoryService,
    computeProjectFreshness,
    DiscoveredApi,
    DiscoveryConfig,
    ExpressDiscoveryProvider,
    FastApiDiscoveryProvider,
    FastifyDiscoveryProvider,
    LambdaDiscoveryProvider,
    ManualInventoryAdapter,
    NestDiscoveryProvider,
    SpringDiscoveryProvider,
    type ApiInventory,
    type ApiSourceKind,
} from '@http-forge/core';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';

/**
 * Tree item for a discovered endpoint.
 */
export class DiscoveredEndpointItem extends vscode.TreeItem {
    constructor(public readonly endpoint: DiscoveredApi) {
        super(`${endpoint.method} ${endpoint.pathExpression}`, vscode.TreeItemCollapsibleState.None);
        const sourceBadge = endpoint.sourceKind && endpoint.sourceKind !== 'source-code'
            ? `[${endpoint.sourceKind}] `
            : '';
        this.description = `${sourceBadge}${endpoint.confidence} · ${endpoint.source.filePath.split('/').pop()}:${endpoint.source.line}`;
        this.tooltip = this.buildTooltip();
        this.contextValue = 'discoveredEndpoint';
        this.iconPath = new vscode.ThemeIcon(endpoint.method === 'GET' ? 'search' : 'cloud-upload');
    }

    private buildTooltip(): string {
        const lines = [
            `${this.endpoint.method} ${this.endpoint.pathExpression}`,
            `Framework: ${this.endpoint.framework}`,
            `Confidence: ${this.endpoint.confidence}`,
            `Source: ${this.endpoint.source.filePath}:${this.endpoint.source.line}`,
        ];
        if (this.endpoint.sourceKind) {
            lines.push(`Source kind: ${this.endpoint.sourceKind}`);
        }
        const sourceRefs = this.endpoint.sourceRefs ?? (this.endpoint.sourceRef ? [this.endpoint.sourceRef] : []);
        if (sourceRefs.length > 0) {
            lines.push(`Inventory: ${sourceRefs.map((ref) => `${ref.kind}:${ref.uri}`).join(', ')}`);
        }
        const params = (this.endpoint.params ?? [])
            .map((p) => `${p.name} (${p.location})`)
            .join(', ');
        if (params) lines.push(`Params: ${params}`);
        return lines.join('\n');
    }
}

/**
 * Tree item for a framework group.
 */
export class FrameworkGroupItem extends vscode.TreeItem {
    constructor(
        public readonly framework: string,
        public readonly endpoints: DiscoveredApi[],
        public readonly collapsed: boolean
    ) {
        super(framework, collapsed ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.Expanded);
        this.description = `${endpoints.length} endpoint${endpoints.length !== 1 ? 's' : ''}`;
        this.contextValue = 'discoveredFramework';
        this.iconPath = new vscode.ThemeIcon('globe');
    }
}

/**
 * Tree data provider for the Discovered APIs view.
 */
export class DiscoveredApisTreeProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<vscode.TreeItem | undefined | null | void> =
        new vscode.EventEmitter<vscode.TreeItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<vscode.TreeItem | undefined | null | void> =
        this._onDidChangeTreeData.event;

    private endpoints: DiscoveredApi[] = [];
    private scanning = false;
    private lastScan: { gitHash?: string; maxSourceMtime: number; scannedAt: string } | undefined;
    private sourceFilter: ApiSourceKind | 'all' = 'all';

    constructor(
        private readonly workspaceFolder: string,
        private readonly discoveryConfig?: DiscoveryConfig,
    ) {}

    /** All endpoints from the most recent scan (for actions like generate suite / drift). */
    getEndpoints(): DiscoveredApi[] {
        return this.endpoints;
    }

    /** Freshness fingerprint of the most recent scan (git hash + max mtime). */
    getLastScanFreshness(): { gitHash?: string; maxSourceMtime: number; scannedAt: string } | undefined {
        return this.lastScan;
    }

    getSourceFilter(): ApiSourceKind | 'all' {
        return this.sourceFilter;
    }

    setSourceFilter(filter: ApiSourceKind | 'all'): void {
        this.sourceFilter = filter;
        this.refresh();
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    async scan(): Promise<void> {
        this.scanning = true;
        this._onDidChangeTreeData.fire();
        try {
            const service = new ApiDiscoveryService({
                providers: [
                    new ExpressDiscoveryProvider(),
                    new NestDiscoveryProvider(),
                    new FastifyDiscoveryProvider(),
                    new LambdaDiscoveryProvider(),
                    new SpringDiscoveryProvider(),
                    new FastApiDiscoveryProvider(),
                ],
            });
            const result = await service.discover({
                workspaceFolder: this.workspaceFolder,
                ...this.discoveryConfig,
            });
            const liveEndpoints: DiscoveredApi[] = result.endpoints.map((endpoint): DiscoveredApi => endpoint.sourceKind
                ? endpoint
                : {
                    ...endpoint,
                    sourceKind: 'source-code',
                    sourceRef: { kind: 'source-code', uri: this.workspaceFolder },
                });
            const snapshot = this.readInventorySnapshot();
            if (snapshot && snapshot.inventory.endpoints.length > 0) {
                // Merge the CLI-written snapshot through the core inventory seam
                // so external sources are deduped with live source-code results.
                const inventory = new ApiInventoryService({
                    adapters: [new ManualInventoryAdapter()],
                });
                const merged = await inventory.build({
                    sources: [
                        {
                            kind: 'manual',
                            endpoints: liveEndpoints,
                            sourceRef: { kind: 'source-code', uri: this.workspaceFolder },
                        },
                        {
                            kind: 'manual',
                            endpoints: snapshot.inventory.endpoints,
                            sourceRef: {
                                kind: 'manual',
                                uri: snapshot.path,
                                label: 'CLI inventory snapshot',
                            },
                        },
                    ],
                });
                this.endpoints = merged.endpoints;
            } else {
                this.endpoints = liveEndpoints;
            }
            // Persist the scan fingerprint so drift detection can compare later.
            const freshness = computeProjectFreshness(this.workspaceFolder);
            this.lastScan = {
                gitHash: freshness.gitHash,
                maxSourceMtime: freshness.maxSourceMtime,
                scannedAt: new Date().toISOString(),
            };
        } finally {
            this.scanning = false;
            this.refresh();
        }
    }

    private readInventorySnapshot(): { path: string; inventory: ApiInventory } | undefined {
        const snapshotPath = path.join(this.workspaceFolder, '.http-forge', 'inventory.json');
        if (!fs.existsSync(snapshotPath)) {
            return undefined;
        }
        try {
            const inventory = JSON.parse(fs.readFileSync(snapshotPath, 'utf-8')) as ApiInventory;
            if (!Array.isArray(inventory.endpoints)) {
                return undefined;
            }
            return { path: snapshotPath, inventory };
        } catch (error) {
            console.warn(`HTTP Forge: could not read inventory snapshot ${snapshotPath}:`, error);
            return undefined;
        }
    }

    getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
        return element;
    }

    async getChildren(element?: vscode.TreeItem): Promise<vscode.TreeItem[]> {
        if (this.scanning) {
            return [new vscode.TreeItem('Scanning workspace…', vscode.TreeItemCollapsibleState.None)];
        }

        if (!element) {
            // Root: group by framework, optionally filtered by inventory source.
            const visible = this.sourceFilter === 'all'
                ? this.endpoints
                : this.endpoints.filter((ep) => (ep.sourceKind ?? 'source-code') === this.sourceFilter);
            const byFramework = new Map<string, DiscoveredApi[]>();
            for (const ep of visible) {
                const list = byFramework.get(ep.framework) ?? [];
                list.push(ep);
                byFramework.set(ep.framework, list);
            }
            const groups = [...byFramework.entries()]
                .map(([framework, eps]) => new FrameworkGroupItem(framework, eps, false));
            if (groups.length === 0) {
                return [];
            }
            return groups;
        }

        if (element instanceof FrameworkGroupItem) {
            return element.endpoints.map((ep) => new DiscoveredEndpointItem(ep));
        }

        return [];
    }
}
