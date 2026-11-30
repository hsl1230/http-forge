/**
 * Edit Request Handler for Test Suite
 *
 * Handles editing suite requests in the Request Tester panel
 * and re-syncing from the source collection.
 */

import { type ITestSuiteStore, TestSuiteService, materializeExternalContent, resolveSuiteDirectory } from '@http-forge/core';
import * as vscode from 'vscode';
import { getServiceContainer } from '../../../../../infrastructure/services/service-container';
import { COMMAND_IDS } from '../../../../../shared/constants';
import { ensureRequestDefaults, RequestContext } from '../../../../../shared/utils';
import { IMessageHandler, IWebviewMessenger } from '../../../shared-interfaces';
import { RequestTesterPanelManager } from '../../request-tester/request-tester-panel-manager';
import { registerSuiteContext } from '../../request-tester/suite-context-registry';

export class EditRequestHandler implements IMessageHandler {
    private static readonly SUPPORTED_COMMANDS = ['editSuiteRequest', 'resetSuiteRequest', 'openOriginalRequest'];

    constructor(
        private readonly suiteStore: ITestSuiteStore,
        private readonly testSuiteService: TestSuiteService
    ) {}

    getSupportedCommands(): string[] {
        return EditRequestHandler.SUPPORTED_COMMANDS;
    }

    async handle(command: string, message: any, messenger: IWebviewMessenger): Promise<boolean> {
        switch (command) {
            case 'editSuiteRequest':
                await this.handleEditRequest(message, messenger);
                return true;
            case 'resetSuiteRequest':
                await this.handleResetRequest(message, messenger);
                return true;
            case 'openOriginalRequest':
                await this.handleOpenOriginalRequest(message);
                return true;
            default:
                return false;
        }
    }

    /**
     * Open a suite request in the Request Tester panel for editing
     */
    private async handleEditRequest(
        message: { slug?: string; request?: any; collectionId?: string; collectionName?: string; requestId?: string; name?: string },
        messenger: IWebviewMessenger
    ): Promise<void> {
        const suite = this.suiteStore.getSuite();
        if (!suite) return;

        // Resolve the suite request node (top-level or nested in a block).
        let sr = message.request || null;
        const findNode = (nodes: any[]): any => {
            for (const n of nodes || []) {
                if (n?.type === 'request' && n?.request && (!message.slug || n.request.slug === message.slug || n.request.requestId === message.slug)) {
                    return n.request;
                }
                const nested = findNode(n?.nodes || n?.then || n?.else || n?.default || []);
                if (nested) return nested;
                if (Array.isArray(n?.elseif)) {
                    for (const b of n.elseif) {
                        const found = findNode(b?.nodes || []);
                        if (found) return found;
                    }
                }
                if (Array.isArray(n?.cases)) {
                    for (const c of n.cases) {
                        const found = findNode(c?.nodes || []);
                        if (found) return found;
                    }
                }
            }
            return null;
        };
        if (!sr) {
            sr = findNode(suite.nodes || []);
        }
        // External blocks are lazy (`nodes: []`), so their request nodes are not
        // in memory. Materialize block files on demand to recover the node's
        // slug/collection metadata (needed for a correct edit + save-back).
        if (!sr) {
            const suitesDir = getServiceContainer().config?.getSuitesPath?.();
            const suiteDir = suite.suiteDirOverride
                || (suitesDir ? resolveSuiteDirectory(suitesDir, suite) : undefined);
            if (suiteDir) {
                sr = findNode(materializeExternalContent(suite.nodes || [], suiteDir, suite.scripts));
            }
        }
        // Fall back to metadata carried by the webview (e.g. a result row
        // whose request node could not be resolved above).
        if (!sr) {
            const collectionId = message.collectionId;
            const requestId = message.requestId;
            let collectionName = message.collectionName;
            let name = message.name;
            if (!requestId) return;
            let resolvedCollectionId = collectionId;
            if (!resolvedCollectionId && collectionName) {
                const collection = getServiceContainer().collection.getCollectionByName(collectionName);
                if (collection) {
                    resolvedCollectionId = collection.id;
                    collectionName = collection.name;
                }
            }
            if (!resolvedCollectionId && requestId) {
                for (const collection of getServiceContainer().collection.getAllCollections()) {
                    let found = this.findInItems(collection.items || [], requestId)
                        || this.findInItemsByName(collection.items || [], name || '');
                    if (!found) {
                        const detail = getServiceContainer().collection.getRequestDetail?.(collection.id, requestId);
                        if (detail) found = detail;
                    }
                    if (found) {
                        resolvedCollectionId = collection.id;
                        collectionName = collection.name;
                        if (!name) name = found.name;
                        break;
                    }
                }
            }
            if (!resolvedCollectionId) return;
            sr = { collectionId: resolvedCollectionId, collectionName, requestId, name };
        }

        // Prefer the suite's embedded request copy (the customized version) when
        // present; fall back to hydrating from the collection.
        const entry = this.suiteStore.resolveRequestEntry(sr as any);
        let fullRequest = entry?.request ? { ...entry.request } : sr;
        if (!entry?.request) {
            try {
                const collection = getServiceContainer().collection.getCollection(sr.collectionId)
                    || getServiceContainer().collection.getCollectionById(sr.collectionId);
                if (collection) {
                    const found = this.findInItems(collection.items || [], sr.requestId)
                        || this.findInItemsByName(collection.items || [], sr.name || '');
                    if (found) fullRequest = { ...sr, ...found };
                }
                const detail = getServiceContainer().collection.getRequestDetail?.(sr.collectionId, sr.requestId);
                if (detail) fullRequest = { ...fullRequest, ...detail };
            } catch { /* fall through to snapshot */ }
        }

        const context: RequestContext = {
            title: `[${suite.name}] ${fullRequest.name || sr.name || message.name}`,
            collectionId: sr.collectionId,
            requestId: sr.requestId,
            collectionName: sr.collectionName,
            request: ensureRequestDefaults(fullRequest),
            allowSave: true,
            suiteId: suite.id,
            suiteRequestKey: sr.slug || sr.requestId,
            disableSchemas: true,
            disableHistory: true
        };

        registerSuiteContext(suite.id, {
            suiteStore: this.suiteStore,
            testSuiteService: this.testSuiteService
        });
        const panelManager = RequestTesterPanelManager.getInstance();
        await panelManager.show(context, true);
    }

    /**
     * Reset a suite request to the latest version from collection
     */
    private async handleResetRequest(
        message: { slug: string },
        messenger: IWebviewMessenger
    ): Promise<void> {
        const suite = this.suiteStore.getSuite();
        if (!suite) return;

        const updatedRequest = this.suiteStore.resyncFromCollection(message.slug);
        if (!updatedRequest) return;

        // Persist updated suite.json
        await this.testSuiteService.updateSuite(suite);

        // Send refreshed data to webview
        const requests = this.suiteStore.getResolvedRequests();
        messenger.postMessage({
            type: 'setSuite',
            suite,
            requests
        });
    }

    /**
     * Open the original collection request (without suite context)
     */
    private async handleOpenOriginalRequest(message: { slug?: string; request?: any; collectionId?: string; collectionName?: string; requestId?: string; name?: string }): Promise<void> {
        const suite = this.suiteStore.getSuite();
        if (!suite) return;
        try {

        // Resolve the suite request node (top-level or nested in a block).
        let sr = message.request || null;
        if (!sr) {
            const findNode = (nodes: any[]): any => {
                for (const n of nodes || []) {
                    if (n?.type === 'request' && n?.request && (!message.slug || n.request.slug === message.slug || n.request.requestId === message.slug)) {
                        return n.request;
                    }
                    const nested = findNode(n?.nodes || n?.then || n?.else || n?.default || []);
                    if (nested) return nested;
                    if (Array.isArray(n?.elseif)) {
                        for (const b of n.elseif) {
                            const found = findNode(b?.nodes || []);
                            if (found) return found;
                        }
                    }
                    if (Array.isArray(n?.cases)) {
                        for (const c of n.cases) {
                            const found = findNode(c?.nodes || []);
                            if (found) return found;
                        }
                    }
                }
                return null;
            };
            sr = findNode(suite.nodes || []);
        }

        // Fall back to a collection lookup when the node isn't in memory (e.g.
        // a request inside an external block that was never expanded).
        let collectionId = sr?.collectionId || message.collectionId;
        if (!collectionId && message.collectionName) {
            const collection = getServiceContainer().collection.getCollectionByName?.(message.collectionName);
            if (collection) collectionId = collection.id;
        }
        const requestId = sr?.requestId || message.requestId;
        let name = sr?.name || message.name;
        const collectionName = sr?.collectionName || message.collectionName;

        // Last resort: search every collection for the request id/name.
        if (!collectionId && requestId) {
            for (const collection of getServiceContainer().collection.getAllCollections()) {
                let found = this.findInItems(collection.items || [], requestId)
                    || this.findInItemsByName(collection.items || [], name || '');
                if (!found) {
                    const detail = getServiceContainer().collection.getRequestDetail?.(collection.id, requestId);
                    if (detail) found = detail;
                }
                if (found) {
                    collectionId = collection.id;
                    if (!name) name = found.name;
                    break;
                }
            }
        }

        if (!collectionId || !requestId) return;

        // Hydrate the request from the collection. Prefer a fully-loaded item,
        // then fall back to getRequestDetail (which hydrates light-loaded
        // collections), and finally to the suite snapshot.
        let request: any = sr || { collectionId, collectionName, requestId, name };
        try {
            const collection = getServiceContainer().collection.getCollection(collectionId)
                || getServiceContainer().collection.getCollectionById(collectionId);
            if (collection) {
                const found = this.findInItems(collection.items || [], requestId)
                    || this.findInItemsByName(collection.items || [], name || '');
                if (found) request = { ...request, ...found };
            }
            const detail = getServiceContainer().collection.getRequestDetail?.(collectionId, requestId);
            if (detail) request = { ...request, ...detail };
        } catch { /* fall through to snapshot */ }

        const context: RequestContext = {
            title: (request.name || name || 'HTTP Request'),
            collectionId,
            requestId,
            collectionName,
            request: ensureRequestDefaults(request),
            readonly: false
        };

        try {
            await vscode.commands.executeCommand(COMMAND_IDS.openRequest, context);
        } catch (error: any) {
            console.error('[EditRequestHandler] openRequest failed:', error?.message || error);
            vscode.window.showErrorMessage(`Could not open request: ${error?.message || error}`);
        }
        } catch (error: any) {
            console.error('[EditRequestHandler] handleOpenOriginalRequest failed:', error?.message || error);
            vscode.window.showErrorMessage(`Could not open request: ${error?.message || error}`);
        }
    }

    private findInItemsByName(items: any[], name: string): any | undefined {
        for (const item of items) {
            if (item.name === name) return item;
            if (item.type === 'folder' && item.items) {
                const found = this.findInItemsByName(item.items, name);
                if (found) return found;
            }
        }
        return undefined;
    }

    private findInItems(items: any[], id: string): any | undefined {
        for (const item of items) {
            if (item.id === id) return item;
            if (item.type === 'folder' && item.items) {
                const found = this.findInItems(item.items, id);
                if (found) return found;
            }
        }
        return undefined;
    }
}
