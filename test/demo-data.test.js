'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const projectRoot = path.resolve(__dirname, '..');
const originalCwd = process.cwd();
const temporaryCwd = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-demo-data-'));
process.chdir(temporaryCwd);
delete process.env.SHOPLEDGER_DATA_FILE;
process.env.SHOPLEDGER_ADMIN_TOKEN = 'test-only-demo-data-token-0123456789-abcdef';

const store = require('../lib/store');
const ledger = require('../lib/ledger');
const reports = require('../lib/reports');
const app = require('../server');
const db = store.read();
const server = app.listen(0, '127.0.0.1');
const baseUrl = new Promise(resolve => server.once('listening', () => {
  resolve(`http://127.0.0.1:${server.address().port}`);
}));

function round2(value) {
  return Math.round((Number(value) + 1e-9) * 100) / 100;
}

async function getJson(route, useToken = true) {
  const headers = useToken ? { Authorization: `Bearer ${process.env.SHOPLEDGER_ADMIN_TOKEN}` } : {};
  const response = await fetch(`${await baseUrl}${route}`, {
    headers
  });
  return { response, body: await response.json() };
}

test('default store path loads the complete synthetic database outside the repo cwd', () => {
  assert.equal(db.products.length, 12);
  assert.equal(db.orders.length, 8);
  assert.equal(db.customers.length, 5);
  assert.equal(db.settlements.length, 4);
  assert.equal(db.auditLog.length, 4);

  const customerById = new Map(db.customers.map(customer => [customer.id, customer]));
  const productIds = new Set(db.products.map(product => product.id));
  assert.equal(new Set(db.products.map(product => product.id)).size, db.products.length);
  assert.equal(new Set(db.orders.map(order => order.id)).size, db.orders.length);
  for (const order of db.orders) {
    for (const item of order.items) assert.equal(productIds.has(item.id), true);
    if (order.customerId != null) assert.equal(order.customer, customerById.get(order.customerId).name);
  }
  for (const settlement of db.settlements) {
    assert.equal(settlement.customerName, customerById.get(settlement.customerId).name);
    assert.match(settlement.note, /^Synthetic demo /);
  }
  assert.ok(db.customers.every(customer => /^Demo Customer /.test(customer.name)));
  assert.ok(db.customers.every(customer => /^DEMO-PHONE-/.test(customer.phone)));
});

test('relative SHOPLEDGER_DATA_FILE resolves from project root, not launch cwd', () => {
  const storePath = path.join(projectRoot, 'lib', 'store.js');
  const script = `const db=require(${JSON.stringify(storePath)}).read(); process.stdout.write(String([db.products.length,db.orders.length,db.customers.length].join(',')));`;
  const child = spawnSync(process.execPath, ['-e', script], {
    cwd: temporaryCwd,
    encoding: 'utf8',
    env: { ...process.env, SHOPLEDGER_DATA_FILE: 'data/db.json' }
  });
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stdout, '12,8,5');
});

test('anonymous read APIs return the checked-in synthetic demo data', async () => {
  const products = await getJson('/api/products', false);
  assert.equal(products.response.status, 200);
  assert.equal(products.body.length, 12);
  assert.equal((await getJson('/api/products?search=Indrayani', false)).body.length, 1);
  assert.ok((await getJson('/api/products?category=Staples%20%26%20Grains', false)).body.length > 0);

  const orders = await getJson('/api/orders', false);
  assert.equal(orders.response.status, 200);
  assert.equal(orders.body.length, 8);

  const customers = await getJson('/api/customers', false);
  assert.equal(customers.response.status, 200);
  assert.equal(customers.body.customers.length, 5);
  assert.equal(customers.body.settlements.length, 4);

  const dashboard = await getJson('/api/reports/dashboard', false);
  assert.equal(dashboard.response.status, 200);
  const activeOrders = db.orders.filter(order => order.status !== 'cancelled');
  const expectedRevenue = round2(activeOrders.reduce((sum, order) => sum + Number(order.total || 0), 0));
  const expectedTax = round2(activeOrders.reduce((sum, order) => sum + Number(order.tax || 0), 0));
  const expectedDiscount = round2(activeOrders.reduce((sum, order) => sum + Number(order.discount || 0), 0));
  const expectedKhata = round2(ledger.listCustomers(db).reduce((sum, customer) => sum + customer.balance, 0));
  assert.equal(dashboard.body.summary.grossRevenue, expectedRevenue);
  assert.equal(dashboard.body.summary.totalTaxCollected, expectedTax);
  assert.equal(dashboard.body.summary.totalDiscountGiven, expectedDiscount);
  assert.equal(dashboard.body.summary.totalOrders, 8);
  assert.equal(dashboard.body.summary.inventory.totalSkus, 12);
  assert.equal(dashboard.body.summary.totalKhataReceivable, expectedKhata);
  assert.equal(dashboard.body.recentAudit.length, 4);
  assert.equal(reports.getDashboardSummary(db).grossRevenue, expectedRevenue);
});

after(async () => {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  process.chdir(originalCwd);
  fs.rmSync(temporaryCwd, { recursive: true, force: true });
});
