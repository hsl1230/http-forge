import path from 'node:path';
import { test, expect } from '@http-forge/playwright/test';
import { listOrders, createOrder, getOrder } from './api-clients/orders-api/01-orders';

test.use({
    // The demo workspace root (contains http-forge.config.json).
    forgeWorkspace: path.resolve(__dirname, '..'),
    forgeEnvironment: 'demo',
});

test('generated clients run against the demo workspace', async ({ forge, forgeRequest }) => {
    const listed = await listOrders({ request: forgeRequest, env: forge });
    expect(listed.status()).toBe(200);

    const orders = await listed.json();
    expect(Array.isArray(orders)).toBe(true);
    expect(orders.length).toBeGreaterThan(0);

    const created = await createOrder({
        request: forgeRequest,
        env: forge,
        body: { item: 'Headphones', quantity: '3' },
    });
    expect(created.status()).toBe(201);

    const order = await created.json();
    expect(order.item).toBe('Headphones');

    // Chain the created id into the next generated request.
    forge.set('order_id', String(order.id));
    const fetched = await getOrder({ request: forgeRequest, env: forge });
    expect(fetched.status()).toBe(200);
    expect((await fetched.json()).id).toBe(order.id);
});
