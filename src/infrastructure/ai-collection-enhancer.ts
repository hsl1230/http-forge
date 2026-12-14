/**
 * AI Collection Enhancer — VS Code adapter
 *
 * Thin wrapper around @http-forge/core's enhanceCollection.
 * All logic (prompts, parsing, applying) lives in core.
 * This file only bridges the VS Code progress API.
 */

import { Collection, enhanceCollection, IAiProvider, ICollectionService } from '@http-forge/core';
import * as vscode from 'vscode';
import { resolveAiProvider } from './ai-provider-factory';

export async function enhanceCollectionWithAi(
    collection: Collection,
    collectionService: ICollectionService,
    progress?: vscode.Progress<{ message?: string; increment?: number }>,
    provider?: IAiProvider
): Promise<void> {
    const ai = provider ?? await resolveAiProvider();
    await enhanceCollection(collection, collectionService, ai, (message, increment) => {
        progress?.report({ message, increment });
    });
}
