'use strict';

var crypto = require('crypto');

var MIN_TOKEN_LENGTH = 32;

function matchesToken(candidate, expected) {
  var candidateDigest = crypto.createHash('sha256').update(candidate).digest();
  var expectedDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(candidateDigest, expectedDigest);
}

module.exports = function requireAdmin(req, res, next) {
  res.set('Cache-Control', 'no-store');
  var expected = process.env.SHOPLEDGER_ADMIN_TOKEN || '';
  if (expected.length < MIN_TOKEN_LENGTH) {
    return res.status(503).json({ error: 'Admin access is not configured on this server' });
  }

  var authorization = req.get('authorization') || '';
  var match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match || !matchesToken(match[1], expected)) {
    return res.status(401).json({ error: 'Admin access token required' });
  }

  next();
};
