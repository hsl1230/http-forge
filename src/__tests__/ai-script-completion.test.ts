import { describe, expect, it, jest } from '@jest/globals';
import type { IAiProvider } from '@http-forge/core';
import {
  buildScriptCompletionPrompt,
  clearScriptCompletionCache,
  completeScriptWithAi,
} from '../infrastructure/ai-script-completion';

function providerReturning(text: string): IAiProvider & { complete: jest.Mock } {
  const complete = jest.fn(async () => text);
  return { complete } as unknown as IAiProvider & { complete: jest.Mock };
}

describe('ai-script-completion', () => {
  it('builds a pre-request prompt with the script and cursor line', () => {
    const prompt = buildScriptCompletionPrompt({
      scriptType: 'preRequest',
      content: 'pm.variables.set("a", 1);',
      cursorLine: 1,
    });
    expect(prompt).toContain('pre-request script');
    expect(prompt).toContain('pm.variables.set("a", 1);');
    expect(prompt).toContain('Cursor is at line 1');
  });

  it('strips markdown fences from the completion', async () => {
    clearScriptCompletionCache();
    const provider = providerReturning('```js\npm.test("ok", () => {});\n```');
    const result = await completeScriptWithAi(
      { scriptType: 'postResponse', content: 'pm.', cursorLine: 2 },
      provider,
    );
    expect(result).toBe('pm.test("ok", () => {});');
    expect(provider.complete).toHaveBeenCalledTimes(1);
  });

  it('caches identical requests by content and cursor position', async () => {
    clearScriptCompletionCache();
    const provider = providerReturning('const x = 1;');
    const request = { scriptType: 'preRequest', content: 'const ', cursorLine: 3 };

    const first = await completeScriptWithAi(request, provider);
    const second = await completeScriptWithAi(request, provider);
    expect(first).toBe('const x = 1;');
    expect(second).toBe(first);
    expect(provider.complete).toHaveBeenCalledTimes(1);

    await completeScriptWithAi({ ...request, cursorLine: 4 }, provider);
    expect(provider.complete).toHaveBeenCalledTimes(2);
  });

  it('does not cache when useCache is false', async () => {
    clearScriptCompletionCache();
    const provider = providerReturning('ok');
    const request = { scriptType: 'preRequest', content: 'a', cursorLine: 1 };
    await completeScriptWithAi(request, provider, { useCache: false });
    await completeScriptWithAi(request, provider, { useCache: false });
    expect(provider.complete).toHaveBeenCalledTimes(2);
  });
});
