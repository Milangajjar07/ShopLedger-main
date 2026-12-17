'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const inventory = require('../lib/inventory');

test('inventory allows selling all remaining sellable units', () => {
  const products = [{ id: 1, name: 'Demo item', stock: 3, reserved: 1 }];
  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 2 }]), { ok: true });
});

test('inventory rejects duplicate lines whose combined quantity exceeds stock', () => {
  const products = [{ id: 1, name: 'Demo item', stock: 5, reserved: 0 }];
  const result = inventory.check(products, [{ id: 1, qty: 3 }, { id: 1, qty: 3 }]);
  assert.equal(result.ok, false);
  assert.match(result.msg, /only 5 sellable units/);
});

test('inventory cancellation restores physical stock using order line IDs', () => {
  const products = [{ id: 1, stock: 2, reserved: 1 }];
  inventory.release(products, [{ id: 1, qty: 3 }]);
  assert.equal(products[0].stock, 5);
  assert.equal(products[0].reserved, 1);
});
