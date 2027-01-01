/* ==========================================================================
   catalog.js — بيقرا المنتجات وإعدادات التوصيل من Firestore
   لو Firestore مش راجع، الصفحة بتكمل ببيانات data.js المحلية.
   ========================================================================== */
(function () {
  'use strict';

  var readyResolve;
  window.NOUR_CATALOG = {
    ready: new Promise(function (res) { readyResolve = res; }),
    live: false,
    count: 0,
    settings: null
  };

  var KEY = 'AIzaSyAIPXshDnnxoL1rjuJojK_0Ufj7ggsVElU';
  var BASE = 'https://firestore.googleapis.com/v1/projects/al-nour-market/databases/(default)/documents/';

  /* قارئ بسيط لصيغة Firestore REST */
  function val(x) {
    if (!x || typeof x !== 'object') return null;
    if (x.stringValue !== undefined) return x.stringValue;
    if (x.integerValue !== undefined) return Number(x.integerValue);
    if (x.doubleValue !== undefined) return Number(x.doubleValue);
    if (x.booleanValue !== undefined) return x.booleanValue;
    if (x.nullValue !== undefined) return null;
    if (x.timestampValue !== undefined) return x.timestampValue;
    if (x.mapValue !== undefined) {
      var o = {};
      var f = x.mapValue.fields || {};
      Object.keys(f).forEach(function (k) { o[k] = val(f[k]); });
      return o;
    }
    if (x.arrayValue !== undefined) {
      return ((x.arrayValue.values) || []).map(val);
    }
    return null;
  }

  function fields(d) {
    var f = (d && d.fields) || {};
    var o = {};
    Object.keys(f).forEach(function (k) { o[k] = val(f[k]); });
    return o;
  }

  /* السعر اللي الزبون بيدفعه بعد خصم المنتج */
  function effective(price, offer) {
    var p = Number(price) || 0;
    if (!offer || !offer.value) return { now: p, was: null };
    var v = Number(offer.value) || 0;
    if (offer.type === 'percent') {
      var n = Math.round(p * (1 - v / 100) * 100) / 100;
      return n < p && n > 0 ? { now: n, was: p } : { now: p, was: null };
    }
    var f = Math.round((p - v) * 100) / 100;
    return f > 0 && f < p ? { now: f, was: p } : { now: p, was: null };
  }

  function apply(list) {
    PRODUCTS.length = 0;
    list.forEach(function (p) { PRODUCTS.push(p); });
    window.NOUR_CATALOG.live = true;
    window.NOUR_CATALOG.count = list.length;
  }

  function done() { readyResolve(window.NOUR_CATALOG); }

  if (!window.fetch) { done(); return; }

  var pending = 2;
  function settle() { if (--pending <= 0) done(); }
  var timer = setTimeout(done, 4500);

  fetch(BASE + 'products?pageSize=100&key=' + KEY).then(function (r) {
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }).then(function (data) {
    var list = ((data && data.documents) || []).map(function (d) {
      var f = fields(d);
      var id = f.id || d.name.split('/').pop();
      var eff = effective(f.price, f.offer);
      return {
        id: id,
        name: f.name,
        cat: f.cat,
        price: eff.now,
        listPrice: eff.was,
        offer: f.offer || null,
        unit: f.unit,
        img: f.img,
        badge: f.badge || null,
        desc: f.desc || '',
        order: Number(f.order || 0),
        stock: (typeof f.stock === 'number' ? f.stock : null),
        lowStock: (typeof f.lowStock === 'number' ? f.lowStock : 5)
      };
    }).filter(function (p) { return p.id && p.name && p.price > 0; });

    if (list.length) {
      list.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      apply(list);
    }
    clearTimeout(timer);
    settle();
  }).catch(function () { clearTimeout(timer); settle(); });

  fetch(BASE + 'settings/site?key=' + KEY).then(function (r) {
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }).then(function (d) {
    var f = fields(d);
    window.NOUR_CATALOG.settings = f;
    if (typeof STORE !== 'undefined') {
      if (typeof f.deliveryFee === 'number') STORE.deliveryFee = f.deliveryFee;
      if (typeof f.freeOver === 'number') STORE.freeOver = f.freeOver;
      if (Array.isArray(f.slots) && f.slots.length) STORE.slots = f.slots;
      if (Array.isArray(f.areas) && f.areas.length) STORE.areas = f.areas;
    }
    settle();
  }).catch(function () { settle(); });
})();
