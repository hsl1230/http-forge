# Playwright Integration Guide

Use HTTP Forge with Playwright in two ways: typed clients generated from your workspace, or direct requests against the workspace environment.

## Packages

- [`@http-forge/playwright`](https://www.npmjs.com/package/@http-forge/playwright) — runtime and shared types for generated clients. Its root export (`ForgeEnv`) is core-free.
- `@http-forge/playwright/env` — one-shot loader for workspace environments and secrets. Requires `@http-forge/core` (optional peer dependency).
- `@http-forge/playwright/test` — Playwright fixtures (`forge`, `forgeRequest`) backed by the workspace runtime. Requires `@http-forge/core`.
- [`@http-forge/codegen`](https://www.npmjs.com/package/@http-forge/codegen) — generates typed client functions that import from `@http-forge/playwright`.

## Install

```bash
npm install --save-dev @playwright/test @http-forge/playwright @http-forge/core
```

## Option A: Workspace fixtures (recommended)

The `/test` fixture loads the same collections, environments, globals, dynamic variables, and secrets the extension and CLI use. Point it at your workspace and choose an environment:

```ts
// tests/orders.spec.ts
import { test, expect } from '@http-forge/playwright/test';
import { listOrders, createOrder } from '../api-clients/orders-api/01-orders';

test.use({
    // Defaults to process.cwd().
    forgeWorkspace: process.cwd(),
    // Falls back to HTTP_FORGE_ENV, then environments.default in http-forge.config.json.
    forgeEnvironment: 'demo',
});

test('orders API flow', async ({ forge, forgeRequest }) => {
    const listed = await listOrders({ request: forgeRequest, env: forge });
    expect(listed.ok()).toBeTruthy();

    const created = await createOrder({
        request: forgeRequest,
        env: forge,
        body: { item: 'Headphones', quantity: '3' },
    });
    expect(created.status()).toBe(201);
});
```

- `forge` resolves `{{variables}}`, globals, dynamic variables, and `{{secret:...}}` tokens.
- `forgeRequest` is a Playwright `APIRequestContext` configured from `http-forge.config.json > request` (timeout, redirects, TLS, certificates, default headers).
- Without generated clients, call `forgeRequest.get(forge.buildUrl('{{base_url}}/orders'))` directly.

Run the tests from the workspace root with `npx playwright test`.

## Option B: Generated clients with `ForgeEnv`

When you only need variable interpolation and don't want the core dependency, use the root export:

```ts
import { test, expect } from '@playwright/test';
import { ForgeEnv } from '@http-forge/playwright';
import { getUser } from '../api-clients/user-api/get-user';

test('get user', async ({ request }) => {
    const env = ForgeEnv.create({ baseUrl: 'https://api.example.com' });
    const response = await getUser({ request, env, params: { userId: '123' } });
    expect(response.ok()).toBeTruthy();
});
```

`ForgeEnv` also provides `buildUrl` and `resolve` for URL and variable handling.

Generate the clients first:

```bash
http-forge generate client --input ./collections --out ./api-clients
```

## Option C: One-shot loader

Use `loadForgeEnvironment` outside the Playwright test runner:

```ts
import { loadForgeEnvironment } from '@http-forge/playwright/env';

const { env, headers, dispose } = await loadForgeEnvironment({
    workspaceFolder: process.cwd(),
    environment: 'staging',
});

try {
    const url = env.buildUrl('{{baseUrl}}/users/:id', { params: { id: '42' } });
    const auth = headers.Authorization;
} finally {
    dispose();
}
```

## Notes and limitations

- `secretVariables` stored in VS Code SecretStorage are not available in a Node process. Use `{{secret:...}}` tokens with configured providers, or set `allowUnresolvedSecrets: true`.
- `pm` support is limited to `pm.environment`, `pm.variables`, and `pm.globals`. Writes via `pm.*.set()` are in-memory for the test's environment view.
- `forgeEnvironment` is case-insensitive and falls back to `HTTP_FORGE_ENV`, then `environments.default`.

## Reference

- [Generate typed TypeScript clients](codegen.md)
- [Collections and requests](collections-requests.md)
- [Environments and variables](environments-variables.md)
- [Secrets and redaction](security.md)
- [Playwright package on GitHub](https://github.com/hsl1230/http-forge.playwright)
- [Full Playwright docs](https://hsl1230.github.io/http-forge/docs/playwright.html)
