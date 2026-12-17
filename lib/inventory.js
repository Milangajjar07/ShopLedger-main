var config = require('../config');

function find(products, id) {
  for (var i = 0; i < products.length; i++) {
    if (products[i].id == id) return products[i];
  }
  return null;
}

exports.find = find;

// Vikram (2021-06): sellable stock excludes units held for wholesale quotes
function getSellableStock(product) {
  if (!product) return 0;
  var reserved = Number(product.reserved || 0);
  return Math.max(0, Number(product.stock || 0) - reserved);
}

exports.getSellableStock = getSellableStock;

// returns {ok: true} or {ok: false, msg: '...'}
exports.check = function (products, items) {
  var quantities = Object.create(null);
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    if (!item || !Number.isSafeInteger(Number(item.qty)) || Number(item.qty) < 1) {
      return { ok: false, msg: 'Order quantities must be positive whole numbers' };
    }
    var p = find(products, item.id);
    if (!p) return { ok: false, msg: 'Unknown product ' + items[i].id };
    quantities[p.id] = (quantities[p.id] || 0) + Number(item.qty);
  }

  var productIds = Object.keys(quantities);
  for (var j = 0; j < productIds.length; j++) {
    var product = find(products, productIds[j]);
    var sellable = getSellableStock(product);
    if (quantities[productIds[j]] > sellable) {
      return {
        ok: false,
        msg: product.name + ' has only ' + sellable + ' sellable units available'
      };
    }
  }
  return { ok: true };
};

// Deducts committed order quantities from physical stock
exports.reserve = function (products, items) {
  for (var i = 0; i < items.length; i++) {
    var p = find(products, items[i].id);
    if (p) {
      p.stock -= Number(items[i].qty);
    }
  }
};

// Restores committed order quantities when an order is cancelled
exports.release = function (products, items) {
  for (var i = 0; i < items.length; i++) {
    var productId = items[i].id != null ? items[i].id : items[i].productId;
    var p = find(products, productId);
    if (!p) continue;
    p.stock = Number(p.stock || 0) + Number(items[i].qty);
  }
};

exports.summarize = function (products) {
  var totalSkus = products.length;
  var outOfStockCount = 0;
  var lowStockCount = 0;
  var totalValuation = 0;

  for (var i = 0; i < products.length; i++) {
    var p = products[i];
    var sellable = getSellableStock(p);
    var reorder = p.reorderLevel || config.inventory.defaultReorderLevel;

    totalValuation += Number(p.stock || 0) * Number(p.price || 0);
    if (sellable === 0) {
      outOfStockCount++;
    } else if (sellable <= reorder) {
      lowStockCount++;
    }
  }

  return {
    totalSkus: totalSkus,
    outOfStockCount: outOfStockCount,
    lowStockCount: lowStockCount,
    totalValuation: Math.round(totalValuation * 100) / 100
  };
};
