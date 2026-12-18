/**
 * AiProviderFactory
 *
 * Single Responsibility: resolve the best available AI provider.
 * Tries BYOK first (if configured), then falls back to Copilot.
 */

import type { IAiProvider } from '@http-forge/core';
import * as vscode from 'vscode';
import { CopilotAiProvider } from './copilot-ai-provider';
import { ByokAiProvider } from './byok-ai-provider';
import { getServiceContainer, ServiceIdentifiers } from './services/service-container';

export async function createAiProvider(
    secrets: vscode.SecretStorage,
): Promise<IAiProvider> {
    // 1. Try BYOK
    const byok = await ByokAiProvider.fromSettings(secrets);
    if (byok) return byok;

    // 2. Fall back to Copilot
    return new CopilotAiProvider();
}

/**
 * Resolve the AI provider when the caller only has the service container
 * (webview panels/handlers). Delegates to {@link createAiProvider} using the
 * registered VS Code ExtensionContext, so every AI surface honors BYOK.
 */
export async function resolveAiProvider(): Promise<IAiProvider> {
    const context = getServiceContainer().resolve<vscode.ExtensionContext>(
        ServiceIdentifiers.ExtensionContext,
    );
    return createAiProvider(context.secrets);
}
