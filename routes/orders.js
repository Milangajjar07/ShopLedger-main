var express = require('express');
var store = require('../lib/store');
var inventory = require('../lib/inventory');
var pricing = require('../lib/pricing');
var coupons = require('../lib/coupons');
var orders = require('../lib/orders');
var ledger = require('../lib/ledger');
var dates = require('../lib/dates');
var requireAdmin = require('../lib/auth');

var router = express.Router();

router.get('/orders', function (req, res) {
  var queryKeys = ['status', 'search', 'from', 'to'];
  for (var i = 0; i < queryKeys.length; i++) {
    var value = req.query[queryKeys[i]];
    if (value != null && typeof value !== 'string') {
      return res.status(400).json({ error: 'Order filters must be text values' });
    }
  }
  if ((req.query.from && !dates.toSortableDateKey(req.query.from)) ||
      (req.query.to && !dates.toSortableDateKey(req.query.to))) {
    return res.status(400).json({ error: 'Date filters must use a valid YYYY-MM-DD date' });
  }
  var db = store.read();
  var filters = {
    status: req.query.status || 'all',
    search: req.query.search || '',
    from: req.query.from || '',
    to: req.query.to || ''
  };
  res.json(orders.list(db, filters));
});

router.get('/orders/:id', function (req, res) {
  var db = store.read();
  var o = orders.get(db, req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  res.json(o);
});

router.post('/orders', requireAdmin, function (req, res) {
  var db = store.read();
  var body = req.body || {};
  var items = [];
  var seenProductIds = Object.create(null);

  if (!Array.isArray(body.items) || !body.items.length) {
    return res.status(400).json({ error: 'Pick at least one item to place an order' });
  }
  if (body.items.length > 100) {
    return res.status(400).json({ error: 'An order cannot contain more than 100 line items' });
  }

  for (var i = 0; i < body.items.length; i++) {
    var submittedItem = body.items[i];
    if (!submittedItem || typeof submittedItem !== 'object' || Array.isArray(submittedItem)) {
      return res.status(400).json({ error: 'Each order line must be an item object' });
    }
    var productId = Number(submittedItem.id);
    if (!Number.isSafeInteger(productId) || productId < 1) {
      return res.status(400).json({ error: 'Each order line must have a valid product ID' });
    }
    var p = inventory.find(db.products, productId);
    if (!p) {
      return res.status(400).json({ error: 'Unknown product ID ' + productId });
    }
    if (seenProductIds[p.id]) {
      return res.status(400).json({ error: 'Each product may appear only once in an order' });
    }
    seenProductIds[p.id] = true;

    var q = submittedItem.qty;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 1) {
      return res.status(400).json({ error: 'Order quantities must be positive whole numbers' });
    }

    // Note: hsn is stored on line items; tax slab is resolved via lib/tax.js
    items.push({
      id: p.id,
      sku: p.sku,
      name: p.name,
      hsn: p.hsn,
      price: p.price,
      qty: q
    });
  }

  var stock = inventory.check(db.products, items);
  if (!stock.ok) {
    return res.status(409).json({ error: stock.msg });
  }

  var sub = pricing.subtotal(items);
  if (body.coupon != null && (typeof body.coupon !== 'string' || body.coupon.length > 64)) {
    return res.status(400).json({ error: 'Coupon code must be text no longer than 64 characters' });
  }
  var rawCoupon = coupons.normalizeCode(body.coupon);
  if (rawCoupon) {
    var checkCoupon = coupons.validate(rawCoupon, sub);
    if (!checkCoupon.valid) {
      return res.status(400).json({ error: checkCoupon.error });
    }
  }

  var totals = pricing.computeTotals(items, rawCoupon);
  if (body.paymentMode != null && typeof body.paymentMode !== 'string') {
    return res.status(400).json({ error: 'Payment mode must be text' });
  }
  var paymentMode = (body.paymentMode || 'cash').toLowerCase();
  if (['cash', 'upi', 'khata'].indexOf(paymentMode) === -1) {
    return res.status(400).json({ error: 'Unsupported payment mode' });
  }

  if (body.status != null && (typeof body.status !== 'string' || ['completed', 'pending'].indexOf(body.status) === -1)) {
    return res.status(400).json({ error: 'Order status must be completed or pending' });
  }
  var status = body.status || 'completed';

  if (body.customer != null && typeof body.customer !== 'string') {
    return res.status(400).json({ error: 'Customer name must be text' });
  }
  var customerName = (body.customer || '').trim() || 'Walk-in';
  if (customerName.length > 120) {
    return res.status(400).json({ error: 'Customer name cannot exceed 120 characters' });
  }

  var customerId = null;
  if (body.customerId != null && body.customerId !== '') {
    customerId = Number(body.customerId);
    if (!Number.isSafeInteger(customerId) || customerId < 1) {
      return res.status(400).json({ error: 'Select a valid customer account' });
    }
    var custObj = ledger.findCustomer(db, customerId);
    if (!custObj) {
      return res.status(400).json({ error: 'Customer account not found' });
    }
    customerName = custObj.name;
  }

  if (paymentMode === 'khata') {
    if (!customerId) {
      return res.status(400).json({ error: 'Select a registered Khata customer account for credit billing' });
    }
    var khataRes = ledger.chargeOrderToKhata(db, customerId, totals.total);
    if (!khataRes.ok) {
      return res.status(409).json({ error: khataRes.error });
    }
  }

  inventory.reserve(db.products, items);

  var order = orders.add(db, {
    customer: customerName,
    customerId: customerId,
    paymentMode: paymentMode,
    status: status,
    items: items,
    coupon: rawCoupon,
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  });

  store.appendAudit(db, 'ORDER_CREATED', 'Order #' + order.id + ' (' + customerName + ') ₹' + order.total.toFixed(2));
  store.write(db);

  res.status(201).json(order);
});

router.post('/orders/:id/cancel', requireAdmin, function (req, res) {
  var orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId < 1) {
    return res.status(400).json({ error: 'Order ID must be a positive whole number' });
  }
  var body = req.body || {};
  if (body.reason != null && (typeof body.reason !== 'string' || body.reason.length > 500)) {
    return res.status(400).json({ error: 'Cancellation reason must be text no longer than 500 characters' });
  }
  var db = store.read();
  var reason = body.reason || 'Cancelled from order desk';
  var result = orders.cancel(db, orderId, reason);

  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }

  store.appendAudit(db, 'ORDER_CANCELLED', 'Order #' + result.order.id + ' cancelled');
  store.write(db);

  res.json(result.order);
});

module.exports = router;
