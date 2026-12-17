'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const dates = require('../lib/dates');
const orders = require('../lib/orders');

test('date normalization rejects impossible calendar dates', () => {
  assert.equal(dates.toSortableDateKey('2022-03-15'), '2022-03-15');
  assert.equal(dates.toSortableDateKey('15/03/2022'), '2022-03-15');
  assert.equal(dates.toSortableDateKey('31/02/2022'), '');
});

test('order filtering and sorting use chronological dates', () => {
  const db = { orders: [
    { id: 1, date: '28/12/2021' },
    { id: 2, date: '05/01/2022' },
    { id: 3, date: '15/03/2022' }
  ] };
  const filtered = orders.list(db, { from: '2022-01-01', to: '2022-03-01' });
  assert.deepEqual(filtered.map(order => order.id), [2]);
  assert.deepEqual(orders.list(db, {}).map(order => order.id), [3, 2, 1]);
});
