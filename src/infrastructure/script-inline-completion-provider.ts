/**
 * ScriptInlineCompletionProvider
 *
 * Provides AI-powered inline completions for pre-request.js and post-response.js
 * files opened in VS Code's editor. Honors the BYOK/Copilot provider factory and
 * the `httpForge.ai.autocomplete.*` settings, and caches completions by content.
 */

import * as vscode from 'vscode';
import type { IAiProvider } from '@http-forge/core';
import { createAiProvider, resolveAiProvider } from './ai-provider-factory';
import { completeScriptWithAi } from './ai-script-completion';

interface AutoCompleteSettings {
    enabled: boolean;
    triggerMode: 'aggressive' | 'debounced' | 'manual';
}

export class ScriptInlineCompletionProvider implements vscode.InlineCompletionItemProvider {
    constructor(private readonly secrets?: vscode.SecretStorage) {}

    private readSettings(): AutoCompleteSettings {
        const cfg = vscode.workspace.getConfiguration('httpForge');
        const triggerMode = cfg.get<string>('ai.autocomplete.triggerMode', 'debounced');
        return {
            enabled: cfg.get<boolean>('ai.autocomplete.enabled', false),
            triggerMode: (triggerMode === 'aggressive' || triggerMode === 'manual' ? triggerMode : 'debounced'),
        };
    }

    private async resolveProvider(): Promise<IAiProvider> {
        if (this.secrets) return createAiProvider(this.secrets);
        return resolveAiProvider();
    }

    async provideInlineCompletionItems(
        document: vscode.TextDocument,
        position: vscode.Position,
        context: vscode.InlineCompletionContext,
        token: vscode.CancellationToken,
    ): Promise<vscode.InlineCompletionItem[] | vscode.InlineCompletionList> {
        const settings = this.readSettings();
        if (!settings.enabled) return [];
        // Manual mode is served by the explicit command, not automatic typing.
        if (settings.triggerMode === 'manual' &&
            context.triggerKind === vscode.InlineCompletionTriggerKind.Automatic) {
            return [];
        }

        // Only activate for script files in HTTP Forge collections
        const filePath = document.uri.fsPath;
        if (!filePath.includes('scripts') || !filePath.endsWith('.js')) return [];

        const line = document.lineAt(position.line).text;
        const prefix = line.substring(0, position.character);
        if (!prefix.trim()) return [];

        const startLine = Math.max(0, position.line - 15);
        const endLine = Math.min(document.lineCount - 1, position.line + 15);
        const contextText = document.getText(new vscode.Range(startLine, 0, endLine, 0));

        const isPreRequest = filePath.includes('pre-request');
        const scriptType = isPreRequest ? 'preRequest' : 'postResponse';

        try {
            const provider = await this.resolveProvider();
            const trimmed = await completeScriptWithAi(
                { scriptType, content: contextText, cursorLine: position.line + 1 },
                provider,
            );
            if (!trimmed || token.isCancellationRequested) return [];
            return [new vscode.InlineCompletionItem(trimmed)];
        } catch {
            return [];
        }
    }
}
