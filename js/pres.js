/* ==========================================================================
   pres.js — محرّك التمرير لصفحة العرض
   ========================================================================== */
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) document.documentElement.classList.add('no-motion');

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };

  /* ---------------- محتوى الأقسام ---------------- */
  function buildCats() {
    var track = $('#cats-track');
    if (!track || typeof CATEGORIES === 'undefined') return;
    track.innerHTML = CATEGORIES.map(function (c) {
      var n = productsByCategory(c.id).length;
      return '' +
        '<a class="cat-panel" href="shop.html?cat=' + c.id + '">' +
          '<img src="' + c.img + '" alt="' + c.name + '" loading="lazy">' +
          '<div class="cp-body">' +
            '<h3>' + c.name + '</h3>' +
            '<span>' + c.note + '</span>' +
            '<div class="cp-count">' + n + ' منتج</div>' +
          '</div>' +
        '</a>';
    }).join('');
  }

  function buildShelf() {
    var strip = $('#shelf-strip');
    if (!strip || !window.WAHA) return;
    function paint() {
      strip.innerHTML = PRODUCTS.map(function (p) { return WAHA.cardHTML(p); }).join('');
      WAHA.observeReveals(strip);
    }
    paint();
    if (window.NOUR_CATALOG && window.NOUR_CATALOG.ready) {
      window.NOUR_CATALOG.ready.then(paint);
    }
  }

  /* ---------------- الحالة ---------------- */
  var acts = $$('.act[data-act]');
  var header = $('.header');
  var railLinks = $$('.rail a');
  var catsTrack = $('#cats-track');
  var panDistance = 0;

  function measure() {
    if (!catsTrack) return;
    panDistance = Math.max(0, catsTrack.scrollWidth - window.innerWidth + 40);
  }

  function progressOf(el) {
    var r = el.getBoundingClientRect();
    var total = r.height - window.innerHeight;
    if (total <= 0) return r.top < window.innerHeight * 0.5 ? 1 : 0;
    return clamp(-r.top / total, 0, 1);
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(frame);
  }

  function frame() {
    ticking = false;
    var y = window.scrollY || window.pageYOffset;

    if (header) header.classList.toggle('solid', y > 70);

    acts.forEach(function (act) {
      var p = progressOf(act);
      var key = act.getAttribute('data-act');
      if (key === '0') {
        act.style.setProperty('--hero', clamp(p * 2.6, 0, 1).toFixed(3));
      } else if (key === '1') {
        act.style.setProperty('--p', forceP ? forceP[1] : p.toFixed(3));
        act.classList.toggle('in-view', p > 0.02);
      } else if (key === '2') {
        if (catsTrack) catsTrack.style.setProperty('--pan', (p * panDistance).toFixed(1));
      } else if (key === '3') {
        act.style.setProperty('--bar', p.toFixed(3));
        $$('.step', act).forEach(function (st, i) {
          var start = i * 0.22;
          st.style.setProperty('--sp', clamp((p - start) / 0.4, 0, 1).toFixed(3));
        });
      }
    });

    /* rail: أقرب قسم لمنتصف الشاشة */
    var mid = window.innerHeight * 0.45;
    var active = 0;
    acts.forEach(function (act, i) {
      var r = act.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) active = i;
    });
    railLinks.forEach(function (a, i) { a.classList.toggle('on', i === active); });
    var light = active === 1 || active === 3 || active === 4;
    document.body.classList.toggle('light-rail', light);
    document.body.classList.toggle('dim-3d', active === 1 || active === 3 || active === 4);
    document.body.classList.toggle('soft-3d', false);
    document.body.classList.toggle('bg-cats', active === 2);
    if (header) header.classList.toggle('solid', y > 70 || light);

    /* المشهد 3D بيتحرك مع التمرير */
    window.dispatchEvent(new CustomEvent('nour:scroll', {
      detail: { y: y, act: active, p: acts[active] ? progressOf(acts[active]) : 0 }
    }));
  }

  /* ---------------- الظهور التدريجي ---------------- */
  function reveals() {
    var items = $$('.reveal');
    if (!('IntersectionObserver' in window)) { items.forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.18 });
    items.forEach(function (e) { io.observe(e); });
  }

  /* ---------------- إقلاع ---------------- */
  /* عرض قسم واحد لوحده للتصوير: ?act=N */
  var forceP = /[?&]p=([\d.]+)/.exec(location.search);
  var only = /[?&]act=(\d)/.exec(location.search);
  if (only) {
    $$('.act[data-act]').forEach(function (a) {
      if (a.getAttribute('data-act') !== only[1]) a.style.display = 'none';
    });
  }

  buildCats();
  buildShelf();

  if ('IntersectionObserver' in window) {
    var io2 = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) e.target.classList.add('in-view'); });
    }, { threshold: 0.25 });
    $$('.act-fresh').forEach(function (el) { io2.observe(el); });
  }
  measure();
  reveals();
  frame();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { measure(); onScroll(); });
  window.addEventListener('load', function () {
    measure();
    var m = /[?&]y=(\d+)/.exec(location.search);
    if (m) window.scrollTo(0, parseInt(m[1], 10));
    onScroll();
    if (m) {
      var g = document.querySelector('.pin-grid');
      var h = g ? g.querySelector('h2') : null;
      var pin = g ? g.closest('.pin') : null;
      var cs = function (el) { if (!el) return '-'; var c = getComputedStyle(el); return [c.color, c.opacity, c.visibility, c.display, c.zIndex].join('|'); };
      var r = function (el) { if (!el) return '-'; var b = el.getBoundingClientRect(); return Math.round(b.top) + ',' + Math.round(b.left) + ',' + Math.round(b.width) + 'x' + Math.round(b.height); };
      document.title = 'DBG pin[' + r(pin) + '][' + cs(pin) + '] grid[' + r(g) + '][' + cs(g) + '] h2[' + r(h) + '][' + cs(h) + ']';
    }
  });

  /* روابط الأقسام تتمرر بنعومة */
  $$('a[href^="#act-"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var t = document.querySelector(a.getAttribute('href'));
      if (!t) return;
      e.preventDefault();
      t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  });
})();
