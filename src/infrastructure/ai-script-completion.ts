/**
 * AI Script Completion — shared helper.
 *
 * Single Responsibility: build the script-completion prompt, call the injected
 * AI provider (BYOK or Copilot), and cache completions by (script type, cursor
 * line, content hash). Both the VS Code inline provider and the webview panels
 * use this so the prompt and cache behavior never drift.
 */

import { UNTRUSTED_DATA_POLICY, redactSensitiveText, untrustedEvidenceBlock, type IAiProvider } from '@http-forge/core';

export interface ScriptCompletionRequest {
    scriptType: 'preRequest' | 'postResponse' | string;
    content: string;
    cursorLine: number;
}

const CACHE_LIMIT = 100;
const cache = new Map<string, string>();

/** Clear the completion cache (e.g. after the provider/settings change). */
export function clearScriptCompletionCache(): void {
    cache.clear();
}

/** Build the instruction sent to the AI provider. */
export function buildScriptCompletionPrompt(request: ScriptCompletionRequest): string {
    const kind = request.scriptType === 'preRequest' ? 'pre-request' : 'post-response';
    return `You are an HTTP Forge script assistant. Complete the following JavaScript code for a ${kind} script. The code uses the pm/ctx/hf API (Postman-compatible). Available globals: pm, ctx, hf, request, response, responseBody, tests, postman, CryptoJS, moment, _, querystring, require, console, Buffer, URL, atob/btoa.

${UNTRUSTED_DATA_POLICY}

${untrustedEvidenceBlock('SCRIPT_CONTEXT', redactSensitiveText(request.content))}

Cursor is at line ${request.cursorLine}. Complete the next part. Return ONLY the completion text (no markdown, no explanation).`;
}

/**
 * Request a completion from the provider, trimming markdown fences. Identical
 * requests are served from an in-memory cache to keep typing cheap.
 */
export async function completeScriptWithAi(
    request: ScriptCompletionRequest,
    provider: IAiProvider,
    options: { useCache?: boolean } = {},
): Promise<string> {
    const useCache = options.useCache !== false;
    const cacheKey = `${request.scriptType}:${request.cursorLine}:${hash(request.content)}`;
    if (useCache) {
        const cached = cache.get(cacheKey);
        if (cached !== undefined) return cached;
    }

    const raw = await provider.complete(buildScriptCompletionPrompt(request));
    const trimmed = raw.trim().replace(/^```[\w]*\n?/, '').replace(/\n?```$/, '');

    if (trimmed && useCache) {
        if (cache.size >= CACHE_LIMIT) {
            const oldest = cache.keys().next().value;
            if (oldest !== undefined) cache.delete(oldest);
        }
        cache.set(cacheKey, trimmed);
    }
    return trimmed;
}

/** djb2 string hash — stable, fast, collision-tolerant for cache keys. */
function hash(value: string): string {
    let h = 5381;
    for (let i = 0; i < value.length; i++) {
        h = ((h << 5) + h) ^ value.charCodeAt(i);
    }
    return (h >>> 0).toString(36);
}
