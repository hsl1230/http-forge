#!/usr/bin/env node
// Deterministic local API used by the HTTP Forge demos.
// No external network, no secrets, no persistent state.
import http from 'node:http';

const PORT = Number(process.env.DEMO_API_PORT || 4317);
const orders = new Map([
  [1, { id: 1, item: 'Notebook', quantity: 2, status: 'pending' }],
  [2, { id: 2, item: 'Pen', quantity: 5, status: 'shipped' }],
]);

function send(res, status, body) {
  const payload = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (req.method === 'GET' && url.pathname === '/health') {
    return send(res, 200, { status: 'ok' });
  }
  if (req.method === 'GET' && url.pathname === '/orders') {
    return send(res, 200, [...orders.values()]);
  }
  if (req.method === 'POST' && url.pathname === '/orders') {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      let input;
      try {
        input = raw ? JSON.parse(raw) : {};
      } catch {
        return send(res, 400, { error: 'invalid JSON' });
      }
      const id = orders.size + 1;
      const order = {
        id,
        item: String(input.item || 'Notebook'),
        quantity: Number(input.quantity) || 1,
        status: 'pending',
      };
      orders.set(id, order);
      send(res, 201, order);
    });
    return;
  }
  const match = /^\/orders\/(\d+)$/.exec(url.pathname);
  if (req.method === 'GET' && match) {
    const order = orders.get(Number(match[1]));
    return order ? send(res, 200, order) : send(res, 404, { error: 'order not found' });
  }
  send(res, 404, { error: 'not found' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Demo API listening on http://127.0.0.1:${PORT}`);
});
