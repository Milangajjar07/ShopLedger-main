'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../config');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function item(name, hsn, price, qty) {
  return { name, hsn, price, qty, gstRate: config.tax.hsnSlabs[hsn] };
}

const cases = [
  {
    name: 'order #1001, 5% and 18% items without coupon',
    coupon: '',
    items: [item('Assam CTC Masala Chai', '0902', 140, 2), item('Toor Dal', '0713', 165, 2)],
    invoiceExpected: { subtotal: 610, discount: 0, tax: 66.9, total: 676.9, rates: [18, 5] },
    checkoutExpected: { subtotal: 610, discount: 0, tax: 66.9, total: 676.9 }
  },
  {
    name: 'order #1002, SAVE10 on ₹1,020',
    coupon: 'SAVE10',
    items: [item('Rice', '1006', 640, 1), item('Sunflower Oil', '1512', 190, 2)],
    invoiceExpected: { subtotal: 1020, discount: 102, tax: 45.9, total: 963.9, rates: [5, 5] },
    checkoutExpected: { subtotal: 1020, discount: 102, tax: 45.9, total: 963.9 }
  },
  {
    name: 'order #1004, SAVE10 capped at ₹150 on ₹2,240',
    coupon: 'SAVE10',
    items: [item('Groundnut Oil', '1508', 1120, 2)],
    invoiceExpected: { subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5, rates: [5] },
    checkoutExpected: { subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5 }
  },
  {
    name: 'order #1008, all 18% items without coupon',
    coupon: '',
    items: [item('Packaged Tea', '0902', 140, 1), item('Kokum Sherbet', '2106', 180, 2)],
    invoiceExpected: { subtotal: 500, discount: 0, tax: 90, total: 590, rates: [18, 18] },
    checkoutExpected: { subtotal: 500, discount: 0, tax: 90, total: 590 }
  }
];

for (const sample of cases) {
  test(`CURRENT BEHAVIOUR: ${sample.name}`, () => {
    const order = { id: sample.name, coupon: sample.coupon, items: sample.items };
    const invoiceFigures = invoice.computeInvoiceFigures(order);
    const checkoutFigures = pricing.computeTotals(sample.items, sample.coupon);

    assert.deepEqual(
      { subtotal: invoiceFigures.subtotal, discount: invoiceFigures.discount, tax: invoiceFigures.tax, total: invoiceFigures.total, rates: invoiceFigures.rows.map(row => row.gstPercent) },
      sample.invoiceExpected
    );
    assert.deepEqual(
      { subtotal: checkoutFigures.subtotal, discount: checkoutFigures.discount, tax: checkoutFigures.tax, total: checkoutFigures.total },
      sample.checkoutExpected
    );
  });
}

test('invoice matches checkout GST slabs, coupon allocation, and totals', () => {
  for (const sample of cases) {
    const persistedItems = sample.items.map(({ gstRate, ...line }) => line);
    const invoiceFigures = invoice.computeInvoiceFigures({ coupon: sample.coupon, items: persistedItems });
    const checkoutFigures = pricing.computeTotals(persistedItems, sample.coupon);

    assert.deepEqual(
      {
        subtotal: invoiceFigures.subtotal,
        discount: invoiceFigures.discount,
        tax: invoiceFigures.tax,
        total: invoiceFigures.total,
        cgst: invoiceFigures.cgst,
        sgst: invoiceFigures.sgst,
        rates: invoiceFigures.rows.map(row => row.gstPercent),
        lineTaxes: invoiceFigures.rows.map(row => row.lineTax)
      },
      {
        subtotal: checkoutFigures.subtotal,
        discount: checkoutFigures.discount,
        tax: checkoutFigures.tax,
        total: checkoutFigures.total,
        cgst: checkoutFigures.cgst,
        sgst: checkoutFigures.sgst,
        rates: checkoutFigures.lines.map(line => line.gstPercent),
        lineTaxes: checkoutFigures.lines.map(line => line.tax)
      },
      sample.name
    );
  }
});

test('invoice escapes stored customer and item text before rendering HTML', () => {
  const html = invoice.render({
    id: 1,
    customer: '<script>alert(1)</script>',
    coupon: '',
    items: [{ name: '<img src=x onerror=alert(1)>', sku: 'DEMO', hsn: '1006', price: 10, qty: 1 }]
  });
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
});
