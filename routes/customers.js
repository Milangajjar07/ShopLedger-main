var express = require('express');
var store = require('../lib/store');
var ledger = require('../lib/ledger');
var requireAdmin = require('../lib/auth');

var router = express.Router();

router.get('/customers', function (req, res) {
  var db = store.read();
  res.json({
    customers: ledger.listCustomers(db),
    settlements: (db.settlements || []).slice(0, 25)
  });
});

router.post('/customers/:id/settle', requireAdmin, function (req, res) {
  var db = store.read();
  var body = req.body || {};
  var customerId = Number(req.params.id);
  if (!Number.isSafeInteger(customerId) || customerId < 1) {
    return res.status(400).json({ error: 'Customer ID must be a positive whole number' });
  }
  if (body.mode != null && typeof body.mode !== 'string') {
    return res.status(400).json({ error: 'Payment mode must be text' });
  }
  if (body.note != null && (typeof body.note !== 'string' || body.note.length > 500)) {
    return res.status(400).json({ error: 'Settlement note must be text no longer than 500 characters' });
  }

  // Pass amount directly from request payload
  var result = ledger.recordSettlement(
    db,
    customerId,
    body.amount,
    body.mode || 'upi',
    body.note || ''
  );

  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }

  store.appendAudit(
    db,
    'KHATA_SETTLEMENT',
    result.customer.name + ' settled ₹' + body.amount + ' via ' + (body.mode || 'upi').toUpperCase()
  );
  store.write(db);

  res.status(201).json(result);
});

module.exports = router;
