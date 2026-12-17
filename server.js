var express = require('express');
var path = require('path');

var config = require('./config');
var requireAdmin = require('./lib/auth');
var store = require('./lib/store');
var orders = require('./lib/orders');
var invoice = require('./lib/invoice');

var productRoutes = require('./routes/products');
var orderRoutes = require('./routes/orders');
var customerRoutes = require('./routes/customers');
var reportRoutes = require('./routes/reports');

var app = express();
app.disable('x-powered-by');
app.use(function (req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  next();
});
app.use(express.json({ limit: '64kb', inflate: false }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', productRoutes);
app.use('/api', orderRoutes);
app.use('/api', customerRoutes);
app.use('/api', reportRoutes);

// Added Nov 2021 (Neha): Printable HTML invoice view for the accountant
app.use('/orders', requireAdmin);
app.get('/orders/:id/invoice', function (req, res) {
  var db = store.read();
  var o = orders.get(db, req.params.id);
  if (!o) return res.status(404).send('Order not found');
  res.send(invoice.render(o));
});

app.use(function (err, req, res, next) {
  if (res.headersSent) return next(err);
  var status = Number(err.status);
  if (!Number.isInteger(status) || status < 400 || status > 499) status = 500;
  var message = status === 413 ? 'Request body is too large' :
    status === 400 ? 'Invalid request body' : 'Internal server error';
  res.status(status).json({ error: message });
});

// PDF invoice generation is not implemented.

if (require.main === module) {
  app.listen(config.port, config.host, function () {
    console.log('ShopLedger listening on http://' + config.host + ':' + config.port);
  });
}

module.exports = app;
