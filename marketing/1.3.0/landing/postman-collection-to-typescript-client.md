---
title: "Postman collection to TypeScript client — without hand-written DTOs"
description: "Import a Postman collection into HTTP Forge, validate it headlessly, then generate a typed TypeScript client for Playwright with one command."
slug: postman-collection-to-typescript-client
primaryKeyword: "Postman collection to TypeScript client"
utmCampaign: "site-1.3.0"
---

# From a Postman collection to a typed TypeScript client

You already have a Postman collection that describes your API. The missing piece is usually the client: hand-written request wrappers, duplicated types, and a second list of URLs that drifts from the collection. HTTP Forge closes that gap by making the collection itself the source of truth for tests and code.

## 1. Import the collection and its environment

```bash
npm install --global @http-forge/cli
http-forge import collection --postman ./Orders.postman_collection.json --name "Orders API"
http-forge import env --postman ./Orders.postman_environment.json --env staging --overwrite
```

The result is a Git-friendly workspace of JSON files — no account, cloud workspace, or proprietary export format. See the [CLI guide](/docs/cli-standalone.html) for workspace options and [import/export details](/docs/import-export.html).

## 2. Run it once before you generate anything

```bash
http-forge run collection "Orders API" --env staging --exit-code
```

If the collection passes headlessly, the generated client will target the same requests, environments, scripts, and variables. If it fails, fix the request in the workspace first — codegen should not turn a broken request into typed code.

## 3. Generate the typed client

```bash
http-forge generate client \
  --input ./collections \
  --out ./api-clients
```

Generate one collection or request when you need a smaller surface:

```bash
http-forge generate client --input ./collections --out ./api-clients --collection orders-api
http-forge generate client --input ./collections --out ./api-clients --request orders-api/get-order
```

Each request becomes a typed async function with:

- request, query, header, path, and body interfaces;
- `body.schema.json` / `response.schema.json` types when you have schemas, and inferred types from sample bodies otherwise;
- path constraints turned into union types (or documented `string` parameters);
- barrel exports so imports stay stable;
- `{{variable}}` and `{{secret:...}}` resolution through the environment.

The full option list and generated-code reference live in the [codegen guide](/docs/codegen.html).

## 4. Call it from Playwright

```ts
// tests/orders.spec.ts
import { test, expect } from '@http-forge/playwright/test';
import { createOrder, getOrder } from '../api-clients/orders-api/01-orders';

test.use({
    forgeWorkspace: process.cwd(), // the workspace with http-forge.config.json
    forgeEnvironment: 'staging',
});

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

Install the runtime and test runner:

```bash
npm install --save-dev @playwright/test @http-forge/playwright @http-forge/core
npx playwright test
```

`forgeRequest` is a Playwright `APIRequestContext` configured from `http-forge.config.json`; `forge` loads the workspace environment. See the [Playwright guide](/docs/playwright.html) for secrets, fixture options, and limitations.

## What stays in sync

The collection remains the source of truth. Change a request in VS Code (or re-import from Postman), run the suite in CI, then regenerate the client. There is no second API description, no cloud sync step, and no separate credentials file for Playwright.

- Already running Postman collections in CI? Read [how to run Postman collections in CI](/guides/run-postman-collections-in-ci.html).
- Want to see the whole loop locally? Use the [deterministic demo workspace](https://github.com/hsl1230/http-forge/tree/main/demo).
- Ready to write code? Start with the [codegen guide](/docs/codegen.html).
