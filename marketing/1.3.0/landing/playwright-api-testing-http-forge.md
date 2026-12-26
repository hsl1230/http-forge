---
title: "Playwright API testing with a real HTTP Forge workspace"
description: "Run typed API clients in Playwright with workspace environments, variables, and secrets. Keep UI and API tests in one runner without duplicating config."
slug: playwright-api-testing-http-forge
primaryKeyword: "Playwright API testing"
utmCampaign: "site-1.3.0"
---

# Playwright API testing with your real API workspace

Playwright is good at more than browser tests: its `APIRequestContext` makes it a practical API test runner beside your UI suite. The friction starts when API tests need their own environment variables, secrets, TLS settings, and typed request wrappers. HTTP Forge removes that duplication by letting Playwright load the same workspace your editor and CI already use.

## Install the runtime and fixtures

```bash
npm install --save-dev @playwright/test @http-forge/playwright @http-forge/core
```

The root `@http-forge/playwright` export (`ForgeEnv`) has no core dependency. The workspace-aware `/test` and `/env` subpaths use `@http-forge/core` as an optional peer dependency.

## Point Playwright at the workspace

```ts
// tests/orders.spec.ts
import { test, expect } from '@http-forge/playwright/test';

test.use({
    forgeWorkspace: process.cwd(), // contains http-forge.config.json
    forgeEnvironment: 'staging',   // falls back to HTTP_FORGE_ENV, then environments.default
});

test('list orders', async ({ forge, forgeRequest }) => {
    const response = await forgeRequest.get(forge.buildUrl('{{base_url}}/orders'));
    expect(response.ok()).toBeTruthy();

    // Same environment variables, globals, dynamic variables, and secrets
    // the extension and CLI resolve.
    expect(forge.resolve('{{content_type}}')).toBeTruthy();
});
```

`forgeRequest` is configured from `http-forge.config.json > request`: timeout, redirects, TLS verification, default headers, and host-matched client certificates. You do not need a second HTTP client configuration.

## Use generated clients

If your workspace collection is your API contract, generate typed clients and call them directly:

```bash
http-forge generate client --input ./collections --out ./api-clients
```

```ts
import { test, expect } from '@http-forge/playwright/test';
import { createOrder, getOrder } from '../api-clients/orders-api/01-orders';

test.use({ forgeEnvironment: 'staging' });

test('create and fetch an order', async ({ forge, forgeRequest }) => {
    const created = await createOrder({
        request: forgeRequest,
        env: forge,
        body: { item: 'Headphones', quantity: '3' },
    });
    expect(created.status()).toBe(201);

    const order = await created.json();
    forge.set('order_id', String(order.id));

    const fetched = await getOrder({ request: forgeRequest, env: forge });
    expect(fetched.ok()).toBeTruthy();
});
```

Generated functions accept `forge` directly, so no adapter layer is needed. See the [codegen guide](/docs/codegen.html) and [full codegen guide](https://github.com/hsl1230/http-forge.codegen/blob/main/docs/codegen-guide.md).

## Why share the HTTP Forge workspace?

- **One environment definition.** Use the same variables and secret providers in VS Code, the CLI, and Playwright.
- **One request contract.** Edit a collection once; run it in CI and call it from tests.
- **One CI story.** Run `http-forge run suite` for collection-level gates and `npx playwright test` for API + UI tests.
- **Local-first and inspectable.** Workspace files are committed JSON; nothing depends on a cloud account.

For secrets and provider configuration, see the [security guide](/docs/security.html) and [Playwright guide](/docs/playwright.html). For a runnable example with a local mock API and generated clients, try the [demo workspace](https://github.com/hsl1230/http-forge/tree/main/demo).

- Migrating existing Postman collections? Start here: [Postman collection to typed TypeScript client](/guides/postman-collection-to-typescript-client.html).
- Running collection suites in pipelines? Read [running Postman collections in CI](/guides/run-postman-collections-in-ci.html).
