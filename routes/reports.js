var express = require('express');
var config = require('../config');
var store = require('../lib/store');
var reports = require('../lib/reports');
var pricing = require('../lib/pricing');
var coupons = require('../lib/coupons');
var requireAdmin = require('../lib/auth');

var router = express.Router();

router.get('/reports/dashboard', function (req, res) {
  var db = store.read();
  res.json({
    shop: config.shop,
    summary: reports.getDashboardSummary(db),
    recentAudit: (db.auditLog || []).slice(0, 12)
  });
});

router.get('/reports/gst-reconciliation', function (req, res) {
  var db = store.read();
  res.json(reports.getGstReconciliation(db));
});

// Cart live preview calculation for the POS drawer
router.post('/pricing/preview', function (req, res) {
  var db = store.read();
  var body = req.body || {};
  var rawItems = body.items || [];
  if (!Array.isArray(rawItems) || rawItems.length > 100) {
    return res.status(400).json({ error: 'Preview items must be an array with at most 100 lines' });
  }
  if (body.coupon != null && (typeof body.coupon !== 'string' || body.coupon.length > 64)) {
    return res.status(400).json({ error: 'Coupon code must be text no longer than 64 characters' });
  }
  var resolved = [];

  for (var i = 0; i < rawItems.length; i++) {
    var rawItem = rawItems[i];
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return res.status(400).json({ error: 'Each preview line must be an item object' });
    }
    var productId = Number(rawItem.id);
    if (!Number.isSafeInteger(productId) || productId < 1 ||
        typeof rawItem.qty !== 'number' || !Number.isSafeInteger(rawItem.qty) || rawItem.qty < 1) {
      return res.status(400).json({ error: 'Preview lines require a valid product ID and positive whole quantity' });
    }
    var p = null;
    for (var j = 0; j < db.products.length; j++) {
      if (db.products[j].id == productId) {
        p = db.products[j];
        break;
      }
    }
    if (!p) {
      return res.status(400).json({ error: 'Unknown product ID ' + productId });
    }
    resolved.push({
      id: p.id,
      name: p.name,
      hsn: p.hsn,
      price: p.price,
      qty: rawItem.qty
    });
  }

  var sub = pricing.subtotal(resolved);
  var code = coupons.normalizeCode(body.coupon);
  var couponStatus = coupons.validate(code, sub);
  var totals = pricing.computeTotals(resolved, couponStatus.valid ? code : '');

  res.json({
    totals: totals,
    couponStatus: couponStatus
  });
});

router.get('/admin/export', requireAdmin, function (req, res) {
  res.json(store.read());
});

module.exports = router;
