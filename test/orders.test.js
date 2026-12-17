'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-orders-'));
const dbFile = path.join(tempDir, 'db.json');
const adminToken = 'test-only-token-not-for-production-0123456789';
process.env.SHOPLEDGER_ADMIN_TOKEN = adminToken;
process.env.SHOPLEDGER_DATA_FILE = dbFile;

function fixture() {
  return {
    nextOrderId: 101,
    nextSettlementId: 10,
    products: [{ id: 1, sku: 'DEMO-1', name: 'Demo Rice', hsn: '1006', price: 10, stock: 5, reserved: 0 }],
    customers: [{ id: 1, name: 'Demo Customer', type: 'Retail', phone: 'DEMO-PHONE', gstin: '', creditLimit: 500, openingBalance: 10, totalBilled: 100, totalSettled: 5, balance: 105 }],
    orders: [],
    settlements: [],
    auditLog: []
  };
}

function resetDb() {
  fs.writeFileSync(dbFile, JSON.stringify(fixture(), null, 2));
}

resetDb();
const app = require('../server');
const server = app.listen(0);
const baseUrl = new Promise((resolve) => server.once('listening', () => {
  resolve(`http://127.0.0.1:${server.address().port}`);
}));

async function request(route, options = {}, useToken = true) {
  const headers = { ...(options.headers || {}) };
  if (useToken) headers.Authorization = `Bearer ${adminToken}`;
  if (options.body != null) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${await baseUrl}${route}`, {
    ...options,
    headers,
    body: options.body == null ? undefined : JSON.stringify(options.body)
  });
  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await response.json() : await response.text();
  return { response, body };
}

test('order API validates status, quantities, and duplicate product lines without writing', async () => {
  for (const order of [
    { items: [{ id: 1, qty: 1 }], status: 'cancelled' },
    { items: [{ id: 1, qty: 1.5 }] },
    { items: [{ id: 1, qty: 1 }, { id: 1, qty: 1 }] }
  ]) {
    resetDb();
    const { response } = await request('/api/orders', { method: 'POST', body: order });
    assert.equal(response.status, 400);
    assert.deepEqual(JSON.parse(fs.readFileSync(dbFile, 'utf8')), fixture());
  }
});

test('order placement may consume exact stock and cancellation restores it once', async () => {
  resetDb();
  const placed = await request('/api/orders', {
    method: 'POST',
    body: { items: [{ id: 1, qty: 5 }], paymentMode: 'cash', status: 'completed' }
  });
  assert.equal(placed.response.status, 201);
  assert.equal(placed.body.total, 52.5);
  let db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  assert.equal(db.products[0].stock, 0);

  const cancelled = await request(`/api/orders/${placed.body.id}/cancel`, { method: 'POST', body: {} });
  assert.equal(cancelled.response.status, 200);
  db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  assert.equal(db.products[0].stock, 5);

  const repeated = await request(`/api/orders/${placed.body.id}/cancel`, { method: 'POST', body: {} });
  assert.equal(repeated.response.status, 400);
  assert.equal(JSON.parse(fs.readFileSync(dbFile, 'utf8')).products[0].stock, 5);
});

test('Khata order cancellation restores both stock and customer balance', async () => {
  resetDb();
  const placed = await request('/api/orders', {
    method: 'POST',
    body: { items: [{ id: 1, qty: 1 }], paymentMode: 'khata', customerId: 1 }
  });
  assert.equal(placed.response.status, 201);
  assert.equal(JSON.parse(fs.readFileSync(dbFile, 'utf8')).customers[0].totalBilled, 110.5);

  const cancelled = await request(`/api/orders/${placed.body.id}/cancel`, { method: 'POST', body: {} });
  assert.equal(cancelled.response.status, 200);
  const db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  assert.equal(db.products[0].stock, 5);
  assert.equal(db.customers[0].totalBilled, 100);
  assert.equal(db.customers[0].balance, 105);
});

test('settlement endpoint converts UI decimal strings to numeric ledger values', async () => {
  resetDb();
  const result = await request('/api/customers/1/settle', {
    method: 'POST',
    body: { amount: '25.50', mode: 'upi', note: 'Synthetic test' }
  });
  assert.equal(result.response.status, 201);
  const db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  assert.equal(db.customers[0].totalSettled, 30.5);
  assert.equal(db.customers[0].balance, 79.5);
  assert.equal(typeof db.settlements[0].amount, 'number');
});

test('demo read APIs are public while writes, exports, and invoices require admin authorization', async () => {
  resetDb();
  const publicPage = await request('/', {}, false);
  assert.equal(publicPage.response.status, 200);

  for (const route of [
    '/api/products', '/api/coupons', '/api/orders', '/api/customers',
    '/api/reports/dashboard', '/api/reports/gst-reconciliation'
  ]) {
    const result = await request(route, {}, false);
    assert.equal(result.response.status, 200, route);
  }
  const preview = await request('/api/pricing/preview', { method: 'POST', body: { items: [] } }, false);
  assert.equal(preview.response.status, 200);
  for (const route of ['/api/admin/export', '/orders/100/invoice']) {
    const result = await request(route, {}, false);
    assert.equal(result.response.status, 401, route);
    assert.equal(result.response.headers.get('cache-control'), 'no-store');
  }

  const deniedWrite = await request('/api/orders', {
    method: 'POST', body: { items: [{ id: 1, qty: 1 }] }
  }, false);
  assert.equal(deniedWrite.response.status, 401);
  const deniedSettlement = await request('/api/customers/1/settle', {
    method: 'POST', body: { amount: 10 }
  }, false);
  assert.equal(deniedSettlement.response.status, 401);
  assert.deepEqual(JSON.parse(fs.readFileSync(dbFile, 'utf8')), fixture());

  const exportResult = await request('/api/admin/export');
  assert.equal(exportResult.response.status, 200);
  assert.equal(exportResult.body.products.length, 1);
});

test('security denies sensitive access when the server token is not configured', async () => {
  const configuredToken = process.env.SHOPLEDGER_ADMIN_TOKEN;
  delete process.env.SHOPLEDGER_ADMIN_TOKEN;
  try {
    const result = await request('/api/admin/export', {}, false);
    assert.equal(result.response.status, 503);
  } finally {
    process.env.SHOPLEDGER_ADMIN_TOKEN = configuredToken;
  }
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  fs.rmSync(tempDir, { recursive: true, force: true });
});
