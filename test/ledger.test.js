'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ledger = require('../lib/ledger');

function makeDb() {
  return {
    nextSettlementId: 10,
    customers: [{
      id: 1,
      name: 'Demo Customer',
      creditLimit: 500,
      openingBalance: 10,
      totalBilled: 100,
      totalSettled: 5,
      balance: 105
    }],
    settlements: []
  };
}

test('settlement converts a decimal string to a rounded number before adding', () => {
  const db = makeDb();
  const result = ledger.recordSettlement(db, 1, '25.50', 'upi', 'Synthetic test note');
  assert.equal(result.ok, true);
  assert.equal(result.settlement.amount, 25.5);
  assert.equal(typeof db.customers[0].totalSettled, 'number');
  assert.equal(db.customers[0].totalSettled, 30.5);
  assert.equal(db.customers[0].balance, 79.5);
});

test('settlement rejects invalid amounts and unsupported payment modes', () => {
  const db = makeDb();
  assert.equal(ledger.recordSettlement(db, 1, 'nope', 'cash').ok, false);
  assert.equal(ledger.recordSettlement(db, 1, 0, 'cash').ok, false);
  assert.equal(ledger.recordSettlement(db, 1, 1, 'bitcoin').ok, false);
  assert.equal(db.settlements.length, 0);
  assert.equal(db.customers[0].totalSettled, 5);
});

test('Khata charging and reversal use numeric ledger balances', () => {
  const db = makeDb();
  db.customers[0].totalBilled = '100';
  const charged = ledger.chargeOrderToKhata(db, 1, 50);
  assert.equal(charged.ok, true);
  assert.equal(db.customers[0].totalBilled, 150);
  ledger.reverseOrderDebit(db, 1, 50);
  assert.equal(db.customers[0].totalBilled, 100);
  assert.equal(db.customers[0].balance, 105);
});
