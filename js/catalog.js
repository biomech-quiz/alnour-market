/* ==========================================================================
   catalog.js — بيقرا المنتجات من Firestore (لو موجودة) وبيحدّث بيانات الصفحة
   لو Firestore مش راجع، الصفحة بتكمل ببيانات data.js المحلية.
   ========================================================================== */
(function () {
  'use strict';

  var readyResolve;
  window.NOUR_CATALOG = {
    ready: new Promise(function (res) { readyResolve = res; }),
    live: false,
    count: 0
  };

  function apply(list) {
    PRODUCTS.length = 0;
    list.forEach(function (p) { PRODUCTS.push(p); });
    window.NOUR_CATALOG.live = true;
    window.NOUR_CATALOG.count = list.length;
  }

  function done() { readyResolve(window.NOUR_CATALOG); }

  if (!window.fetch) { done(); return; }

  /* قراءة عامة من Firestore REST (مفيش SDK هنا، عشان الصفحات تفضل سريعة) */
  var url = 'https://firestore.googleapis.com/v1/projects/al-nour-market/databases/(default)/documents/products?pageSize=100&key=' +
    'AIzaSyAIPXshDnnxoL1rjuJojK_0Ufj7ggsVElU';

  var timer = setTimeout(done, 4000);

  fetch(url).then(function (r) {
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }).then(function (data) {
    var docs = (data && data.documents) || [];
    var list = docs.map(function (d) {
      var f = d.fields || {};
      var v = function (k) { var x = f[k]; return x ? (x.stringValue !== undefined ? x.stringValue : (x.integerValue !== undefined ? Number(x.integerValue) : (x.doubleValue !== undefined ? x.doubleValue : (x.booleanValue !== undefined ? x.booleanValue : null)))) : null; };
      return {
        id: v('id') || d.name.split('/').pop(),
        name: v('name'),
        cat: v('cat'),
        price: Number(v('price')),
        was: v('was') ? Number(v('was')) : null,
        unit: v('unit'),
        img: v('img'),
        badge: v('badge') || null,
        desc: v('desc') || '',
        order: Number(v('order') || 0)
      };
    }).filter(function (p) { return p.id && p.name && p.price > 0; });

    if (list.length) {
      list.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      apply(list);
    }
    clearTimeout(timer);
    done();
  }).catch(function () {
    clearTimeout(timer);
    done();
  });
})();
