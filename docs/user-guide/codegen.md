# Generate Typed API Clients

`@http-forge/codegen` turns HTTP Forge collections into typed, Playwright-ready TypeScript client functions. One collection powers your tests, your CI run, and your Playwright suite.

## Quickstart

```bash
# Install the family CLI
npm install --global @http-forge/cli

# Generate every collection in the workspace
http-forge generate client --input ./collections --out ./api-clients
```

Or generate one collection or request:

```bash
http-forge generate client --input ./collections --out ./api-clients --collection user-api
http-forge generate client --input ./collections --out ./api-clients --request user-api/get-user
```

`--out` and `--output` are both accepted; `--input` / `-i` points at the collections folder.

## What it produces

For each request you get a typed function with request/response interfaces, resolved `{{variables}}`, and barrel `index.ts` files:

```ts
import type { HttpHeaders, BaseRequestContext, BaseApiOptions } from '@http-forge/playwright';
import type { APIResponse } from '@playwright/test';

export interface CreateOrderOptions extends BaseRequestContext<CreateOrderHeaders>, BaseApiOptions {
    body?: CreateOrderBody;
}

export async function createOrder(options: CreateOrderOptions): Promise<APIResponse> {
    const { request, env } = options;
    const url = env.resolve('{{base_url}}/orders');
    return request.post(url, { headers, data: env.resolveObject(body) });
}
```

- `body.schema.json` and `response.schema.json` take priority for precise interfaces; otherwise types are inferred from sample bodies.
- Path parameter constraints (`:id`, `:version(v1|v2)`) become union types or documented `string` params.
- Generated functions accept a Playwright `APIRequestContext` and an environment such as `ForgeEnv` or the `forge` fixture.

## Use generated clients in Playwright

```ts
// tests/orders.spec.ts
import { test, expect } from '@http-forge/playwright/test';
import { listOrders, createOrder } from '../api-clients/orders-api/01-orders';

test.use({ forgeWorkspace: process.cwd(), forgeEnvironment: 'demo' });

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

Install the Playwright stack:

```bash
npm install --save-dev @playwright/test @http-forge/playwright @http-forge/core
npx playwright test
```

The `forge` fixture loads workspace environments, variables, and secrets. From Postman: import the collection with the CLI, run it, then generate a client from the workspace files.

## Programmatic API

```ts
import { generateClients, generateCollection, generateSingleRequest } from '@http-forge/codegen';

await generateClients({ input: './collections', output: './api-clients', overwrite: true });
await generateCollection({ input: './collections', output: './api-clients', collection: 'user-api' });
await generateSingleRequest({ input: './collections', output: './api-clients', request: 'user-api/get-user' });
```

## Standalone codegen

The legacy standalone CLI and library still work:

```bash
npm install --global @http-forge/codegen
http-forge-codegen --input ./collections --output ./api-clients
```

`http-forge-codegen` is a legacy alias; prefer `http-forge generate client --input <collections> --out <clients>`.

## Reference

- [CLI guide](cli-standalone.md)
- [Playwright integration](playwright.md)
- [Collections and requests](collections-requests.md)
- [Environments and variables](environments-variables.md)
- [NPM: @http-forge/codegen](https://www.npmjs.com/package/@http-forge/codegen)
- [NPM: @http-forge/playwright](https://www.npmjs.com/package/@http-forge/playwright)
- [Codegen repository](https://github.com/hsl1230/http-forge.codegen)
