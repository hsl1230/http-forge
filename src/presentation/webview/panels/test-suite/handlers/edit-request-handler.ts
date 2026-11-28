/**
 * Edit Request Handler for Test Suite
 *
 * Handles editing suite requests in the Request Tester panel
 * and re-syncing from the source collection.
 */

import { type ITestSuiteStore, TestSuiteService } from '@http-forge/core';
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
        message: { slug?: string; request?: any },
        messenger: IWebviewMessenger
    ): Promise<void> {
        const suite = this.suiteStore.getSuite();
        if (!suite) return;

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
        if (!sr) return;

        // Hydrate the request from the collection when available.
        let fullRequest = sr;
        try {
            const collection = getServiceContainer().collection.getCollection(sr.collectionId)
                || getServiceContainer().collection.getCollectionById(sr.collectionId);
            if (collection) {
                const found = this.findInItems(collection.items || [], sr.requestId)
                    || this.findInItemsByName(collection.items || [], sr.name);
                if (found) fullRequest = { ...sr, ...found };
            } else {
                const detail = getServiceContainer().collection.getRequestDetail?.(sr.collectionId, sr.requestId);
                if (detail) fullRequest = { ...sr, ...detail };
            }
        } catch { /* fall through to snapshot */ }

        const entry = message.slug ? this.suiteStore.getRequestBySlug(message.slug) : null;
        const context: RequestContext = {
            title: `[${suite.name}] ${fullRequest.name || sr.name}`,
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
    private async handleOpenOriginalRequest(message: { slug?: string; request?: any }): Promise<void> {
        const suite = this.suiteStore.getSuite();
        if (!suite) return;

        // The request node may be nested inside a block; prefer the payload
        // sent by the webview, then fall back to a recursive search.
        let sr = message.request || null;
        if (!sr) {
            const findNode = (nodes: any[]): any => {
                for (const n of nodes || []) {
                    if (n?.type === 'request' && n?.request && (!message.slug || n.request.slug === message.slug)) {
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
        if (!sr) return;

        // Hydrate the request from the collection, falling back to the suite
        // snapshot when the collection is light-loaded.
        let request: any = null;
        try {
            const collection = getServiceContainer().collection.getCollection(sr.collectionId)
                || getServiceContainer().collection.getCollectionById(sr.collectionId);
            if (collection) {
                request = this.findInItems(collection.items || [], sr.requestId)
                    || this.findInItemsByName(collection.items || [], sr.name);
            }
            if (!request) {
                const detail = getServiceContainer().collection.getRequestDetail?.(sr.collectionId, sr.requestId);
                if (detail) request = detail;
            }
        } catch { /* fall through to snapshot */ }

        if (!request) request = sr;

        const context: RequestContext = {
            title: request.name || sr.name || 'HTTP Request',
            collectionId: sr.collectionId,
            requestId: sr.requestId,
            collectionName: sr.collectionName,
            request: ensureRequestDefaults(request),
            readonly: false
        };

        await vscode.commands.executeCommand(COMMAND_IDS.openRequest, context);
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
