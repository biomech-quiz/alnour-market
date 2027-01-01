/* ==========================================================================
   checkout.js — إتمام الطلب: البيانات، الميعاد، كود الخصم، المراجعة، التأكيد
   ========================================================================== */
(function () {
  'use strict';

  var root = document.getElementById('co-form');
  if (!root) return;

  var form = root;
  var FREE_OVER = (typeof STORE !== 'undefined' && STORE.freeOver) || 300;

  /* ---------- مواعيد ومناطق من إعدادات اللوحة ---------- */
  var SLOTS = (typeof STORE !== 'undefined' && Array.isArray(STORE.slots) && STORE.slots.length)
    ? STORE.slots
    : [{ id: 'today-pm', label: 'النهاردة', time: '6 – 9 م', capacity: 12 },
       { id: 'tomorrow-am', label: 'بكرة الصبح', time: '9 ص – 12 م', capacity: 12 }];

  var AREAS = (typeof STORE !== 'undefined' && Array.isArray(STORE.areas) && STORE.areas.length)
    ? STORE.areas
    : [{ name: 'العريش', fee: (STORE.deliveryFee || 15) }];

  var step = 1;
  var slot = SLOTS[0].id;
  var areaName = AREAS[0].name;
  var areaFee = Number(AREAS[0].fee) || Number(STORE.deliveryFee) || 15;
  var promo = null;   /* { code, discount } */

  var slotsEl = document.getElementById('co-slots');
  function dayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function slotState(s) {
    var cap = Number(s.capacity) || 0;
    var used = Number(s.used) || 0;
    var left = cap > 0 ? Math.max(0, cap - used) : null;
    return { cap: cap, used: used, left: left, full: left !== null && left <= 0 };
  }
  function drawSlots() {
    slotsEl.innerHTML = SLOTS.map(function (s, i) {
      var st = slotState(s);
      var note = st.left === null ? (i === 0 ? 'الأسرع' : 'تختار انت')
        : (st.full ? 'امتلأ — اختار ميعاد تاني' : 'باقي ' + st.left + ' من ' + st.cap + ' طلب');
      return '' +
        '<label class="slot' + (i === 0 ? ' on' : '') + (st.full ? ' full' : '') + '" data-slot="' + s.id + '">' +
          '<input type="radio" name="slot" value="' + s.id + '"' + (i === 0 ? ' checked' : '') + (st.full ? ' disabled' : '') + '>' +
          '<span class="dot"></span>' +
          '<span><b>' + s.label + ' · ' + s.time + '</b><small>' + note + '</small></span>' +
        '</label>';
    }).join('');
  }

  /* كام طلب اتحجز في كل ميعاد النهاردة — العدّاد محفوظ في Firestore */
  function loadCapacity() {
    var day = dayKey();
    return Promise.all(SLOTS.map(function (s) {
      return fetch(BASE + 'slotload/' + encodeURIComponent(s.id + '__' + day) + '?key=' + KEY)
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { s.used = d ? (Number(fields(d).n) || 0) : 0; })
        .catch(function () { s.used = 0; });
    })).then(function () { drawSlots(); });
  }

  var areaSel = document.getElementById('co-area-sel');
  var areaTxt = document.getElementById('co-area');
  function drawAreas() {
    areaSel.innerHTML = AREAS.map(function (a) {
      return '<option value="' + a.name + '">' + a.name + ' — توصيل ' + money(Number(a.fee) || 0) + ' ' + STORE.currency + '</option>';
    }).join('') + '<option value="__other">منطقة تانية</option>';
    areaSel.value = areaName;
    areaSel.addEventListener('change', function () {
      if (areaSel.value === '__other') {
        areaTxt.hidden = false;
        areaTxt.focus();
        areaName = areaTxt.value.trim();
        areaFee = Number(STORE.deliveryFee) || 15;
      } else {
        areaTxt.hidden = true;
        areaTxt.value = '';
        var a = AREAS.filter(function (x) { return x.name === areaSel.value; })[0];
        areaName = areaSel.value;
        areaFee = a ? Number(a.fee) || 0 : (Number(STORE.deliveryFee) || 15);
      }
      drawSummary();
      drawReviewSafe();
    });
    areaTxt.addEventListener('input', function () {
      areaName = areaTxt.value.trim();
      drawSummary();
    });
  }

  /* ---------- الحسابات ---------- */
  function sub() { return WAHA.subtotal(); }
  function fee() {
    var s = sub();
    if (!s) return 0;
    return s >= FREE_OVER ? 0 : areaFee;
  }
  function disc() { return promo ? promo.discount : 0; }
  function total() { return Math.max(0, sub() + fee() - disc()); }

  /* ---------- كود الخصم ---------- */
  var promoInput = document.getElementById('co-promo');
  var promoMsg = document.getElementById('co-promo-msg');
  var BASE = 'https://firestore.googleapis.com/v1/projects/al-nour-market/databases/(default)/documents/';
  var KEY = 'AIzaSyAIPXshDnnxoL1rjuJojK_0Ufj7ggsVElU';

  function val(x) {
    if (!x || typeof x !== 'object') return null;
    if (x.stringValue !== undefined) return x.stringValue;
    if (x.integerValue !== undefined) return Number(x.integerValue);
    if (x.doubleValue !== undefined) return Number(x.doubleValue);
    if (x.booleanValue !== undefined) return x.booleanValue;
    if (x.timestampValue !== undefined) return x.timestampValue;
    return null;
  }
  function fields(d) {
    var f = (d && d.fields) || {}, o = {};
    Object.keys(f).forEach(function (k) { o[k] = val(f[k]); });
    return o;
  }

  document.getElementById('co-promo-apply').addEventListener('click', function () {
    var code = (promoInput.value || '').trim().toUpperCase();
    if (!code) { promo = null; promoMsg.textContent = ''; drawSummary(); return; }
    promoMsg.className = 'promo-msg';
    promoMsg.textContent = 'بنتأكد من الكود…';
    fetch(BASE + 'promos/' + encodeURIComponent(code) + '?key=' + KEY).then(function (r) {
      if (!r.ok) throw new Error('invalid');
      return r.json();
    }).then(function (d) {
      var f = fields(d);
      var now = Date.now();
      var from = f.startsAt ? new Date(f.startsAt).getTime() : 0;
      var to = f.endsAt ? new Date(f.endsAt).getTime() : 0;
      if (f.active === false) throw new Error('الكود مقفول دلوقتي.');
      if (from && now < from) throw new Error('الكود لسه ما بدأش.');
      if (to && now > to) throw new Error('الكود انتهت مدته.');
      if (f.minSubtotal && sub() < Number(f.minSubtotal)) throw new Error('الكود للطلبات من ' + money(Number(f.minSubtotal)) + ' ' + STORE.currency + ' وطالع.');
      var value = Number(f.value) || 0;
      var d2 = f.type === 'percent'
        ? Math.floor(sub() * value / 100)
        : Math.min(value, Math.floor(sub()));
      if (!(d2 > 0)) throw new Error('الكود مش بيخصم حاجة على الطلب ده.');
      promo = { code: code, discount: d2 };
      promoMsg.className = 'promo-msg ok';
      promoMsg.textContent = 'الكود شغّال — خصم ' + money(d2) + ' ' + STORE.currency;
      drawSummary();
      drawReviewSafe();
    }).catch(function (e) {
      promo = null;
      promoMsg.className = 'promo-msg bad';
      promoMsg.textContent = e && e.message === 'invalid' ? 'الكود مش موجود.' : (e.message || 'الكود مش شغّال.');
      drawSummary();
      drawReviewSafe();
    });
  });

  var slotMsg = null;
  function showSlotMsg(txt) {
    if (!slotMsg) {
      slotMsg = document.createElement('p');
      slotMsg.className = 'promo-msg bad';
      slotMsg.id = 'co-slot-msg';
      slotsEl.parentNode.appendChild(slotMsg);
    }
    slotMsg.textContent = txt || '';
    slotMsg.style.display = txt ? '' : 'none';
  }

  /* ---------- تعبئة من البيانات المحفوظة ---------- */
  var saved = WAHA.customer();
  if (saved.name) form.name.value = saved.name;
  if (saved.phone) form.phone.value = saved.phone;
  if (saved.address) form.address.value = saved.address;
  if (saved.area) {
    var hit = AREAS.filter(function (a) { return a.name === saved.area; })[0];
    if (hit) { areaName = hit.name; areaFee = Number(hit.fee) || areaFee; }
    else { areaName = saved.area; areaTxt.value = saved.area; areaTxt.hidden = false; areaSel.value = '__other'; }
  }

  /* ---------- الملخص ---------- */
  function drawSummary() {
    var ls = WAHA.lines();
    var items = document.getElementById('sum-items');
    var totals = document.getElementById('sum-totals');
    var countEl = document.getElementById('sum-count');
    if (!ls.length) return;

    items.innerHTML = ls.map(function (l) {
      return '' +
        '<div class="co-item">' +
          '<img src="' + l.product.img + '" alt="" loading="lazy">' +
          '<div><div class="ci-name">' + l.product.name + '</div>' +
          '<div class="ci-meta">' + l.qty + ' × ' + money(l.product.price) + ' ' + STORE.currency + '</div></div>' +
          '<div class="ci-sum">' + money(l.total) + ' ' + STORE.currency + '</div>' +
        '</div>';
    }).join('');

    if (countEl) countEl.textContent = WAHA.count() + ' منتج';
    var remain = FREE_OVER - sub();
    totals.innerHTML = '' +
      '<div><span>الإجمالي الفرعي</span><b>' + money(sub()) + ' ' + STORE.currency + '</b></div>' +
      (promo ? '<div class="disc-row"><span>خصم ' + promo.code + '</span><b>− ' + money(disc()) + ' ' + STORE.currency + '</b></div>' : '') +
      '<div><span>التوصيل (' + areaName + ')</span><b>' + (fee() === 0 ? 'مجاني' : money(fee()) + ' ' + STORE.currency) + '</b></div>' +
      '<div class="grand"><span>الإجمالي</span><span>' + money(total()) + ' ' + STORE.currency + '</span></div>' +
      (remain > 0 ? '<div style="display:block;color:var(--muted);font-size:12px">لو ضفت بـ ' + money(remain) + ' ' + STORE.currency + ' كمان، التوصيل يبقى مجاني.</div>' : '');
  }

  /* ---------- التحقق ---------- */
  function bad(name, on) {
    var f = form.querySelector('[data-field="' + name + '"]');
    if (f) f.classList.toggle('bad', !!on);
    return !on;
  }

  function validate() {
    var ok = true;
    var v = {
      name: form.name.value.trim(),
      phone: form.phone.value.replace(/[^\d]/g, ''),
      area: areaName,
      address: form.address.value.trim()
    };
    ok = bad('name', v.name.length < 2) && ok;
    ok = bad('phone', !/^01[0125]\d{8}$/.test(v.phone)) && ok;
    ok = bad('area', !v.area || v.area.length < 2) && ok;
    ok = bad('address', v.address.length < 6) && ok;
    return ok ? v : null;
  }

  form.addEventListener('input', function (e) {
    var f = e.target.closest('.co-field');
    if (f && f.classList.contains('bad')) f.classList.remove('bad');
  });

  /* ---------- الخطوات ---------- */
  function show(n) {
    step = n;
    document.querySelectorAll('.co-panel[data-step]').forEach(function (p) {
      p.hidden = parseInt(p.getAttribute('data-step'), 10) !== n;
    });
    document.querySelectorAll('[data-stepdot]').forEach(function (li) {
      var i = parseInt(li.getAttribute('data-stepdot'), 10);
      li.classList.toggle('on', i === n);
      li.classList.toggle('done', i < n);
    });
    var panel = document.querySelector('.co-panel[data-step="' + n + '"]');
    if (panel) {
      panel.classList.remove('in');
      void panel.offsetWidth;
      panel.classList.add('in');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function drawReview(v) {
    var s = SLOTS.filter(function (x) { return x.id === slot; })[0] || SLOTS[0];
    document.getElementById('rev-customer').innerHTML =
      '<b>' + v.name + '</b> · <span dir="ltr">' + v.phone + '</span><br>' +
      v.area + ' — ' + v.address +
      '<br><span style="color:var(--muted);font-size:13px">التوصيل: ' + s.label + ' · ' + s.time + '</span>' +
      (form.notes.value.trim() ? '<br><span style="color:var(--muted);font-size:13px">ملاحظات: ' + form.notes.value.trim() + '</span>' : '');

    var ls = WAHA.lines();
    document.getElementById('rev-count').textContent = WAHA.count();
    document.getElementById('rev-items').innerHTML = ls.map(function (l) {
      return '<div class="co-item">' +
        '<img src="' + l.product.img + '" alt="" loading="lazy">' +
        '<div><div class="ci-name">' + l.product.name + '</div>' +
        '<div class="ci-meta">' + l.qty + ' × ' + money(l.product.price) + ' ' + STORE.currency + '</div></div>' +
        '<div class="ci-sum">' + money(l.total) + ' ' + STORE.currency + '</div></div>';
    }).join('');

    var box = document.getElementById('rev-totals');
    if (box) {
      box.innerHTML = '<div><span>الإجمالي الفرعي</span><b>' + money(sub()) + ' ' + STORE.currency + '</b></div>' +
        (promo ? '<div><span>خصم ' + promo.code + '</span><b>− ' + money(disc()) + ' ' + STORE.currency + '</b></div>' : '') +
        '<div><span>التوصيل (' + areaName + ')</span><b>' + (fee() === 0 ? 'مجاني' : money(fee()) + ' ' + STORE.currency) + '</b></div>' +
        '<div class="grand"><span>الإجمالي</span><span>' + money(total()) + ' ' + STORE.currency + '</span></div>';
    }

    var btn = document.getElementById('co-submit');
    btn.textContent = 'تأكيد الطلب — ' + money(total()) + ' ' + STORE.currency;
  }
  function drawReviewSafe() {
    if (step === 2) {
      var v = { name: form.name.value.trim(), phone: form.phone.value.replace(/[^\d]/g, ''), area: areaName, address: form.address.value.trim() };
      drawReview(v);
    }
  }

  document.getElementById('co-next').addEventListener('click', function () {
    var v = validate();
    if (!v) {
      var firstBad = form.querySelector('.co-field.bad input, .co-field.bad textarea, .co-field.bad select');
      if (firstBad) firstBad.focus();
      return;
    }
    WAHA.saveCustomer({ name: v.name, phone: v.phone, area: v.area, address: v.address });
    drawReview(v);
    show(2);
  });

  document.querySelectorAll('[data-goto]').forEach(function (b) {
    b.addEventListener('click', function () {
      var to = b.getAttribute('data-goto');
      if (to === 'cart') { location.href = 'cart.html'; return; }
      show(parseInt(to, 10));
    });
  });

  /* ---------- تأكيد الطلب ---------- */
  document.getElementById('co-submit').addEventListener('click', function () {
    var v = validate();
    if (!v) { show(1); return; }

    var s = SLOTS.filter(function (x) { return x.id === slot; })[0] || SLOTS[0];
    var ls = WAHA.lines();
    if (!ls.length) { location.href = 'cart.html'; return; }

    var order = {
      no: NOUR_ORDERS.nextNo(),
      at: new Date().toISOString(),
      customer: { name: v.name, phone: v.phone, area: v.area, address: v.address, notes: form.notes.value.trim() },
      slot: { id: s.id, label: s.label + ' · ' + s.time },
      payment: 'cod',
      items: ls.map(function (l) {
        return { id: l.product.id, name: l.product.name, unit: l.product.unit, qty: l.qty, price: l.product.price, img: l.product.img };
      }),
      subtotal: Math.round(sub() * 100) / 100,
      fee: fee(),
      discount: disc(),
      promoCode: promo ? promo.code : null,
      total: Math.round(total() * 100) / 100,
      currency: STORE.currency,
      demo: true
    };

    var btn = document.getElementById('co-submit');
    btn.disabled = true;
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      try { localStorage.setItem('nour_cart_v1', '{}'); } catch (e) {}
      location.replace('order.html?no=' + encodeURIComponent(order.no));
    }
    var fallback = setTimeout(finish, 8000);

    var day = dayKey();
    var cap = Number(s.capacity) || 0;

    /* الطلب والعدّاد بيتكتبوا في نفس الـ transaction:
       لو الميعاد مليان، الطلب ما بيتسجلش خالص. */
    import('./fb.js?v=7').then(function (fb) {
      var orderRef = fb.doc(fb.collection(fb.db, 'orders'));
      var counterRef = fb.doc(fb.db, 'slotload', s.id + '__' + day);
      return fb.runTransaction(fb.db, function (tx) {
        return tx.get(counterRef).then(function (cs) {
          var used = cs.exists() ? (Number(cs.data().n) || 0) : 0;
          if (cap > 0 && used >= cap) {
            var err = new Error('slot-full');
            err.code = 'slot/full';
            throw err;
          }
          tx.set(orderRef, {
            no: order.no,
            createdAt: fb.serverTimestamp(),
            customer: order.customer,
            slot: order.slot,
            slotDay: day,
            payment: 'cod',
            items: order.items,
            subtotal: order.subtotal,
            fee: order.fee,
            discount: order.discount,
            promoCode: order.promoCode,
            total: order.total,
            status: 'new'
          });
          tx.set(counterRef, { slot: s.id, day: day, n: used + 1 }, { merge: true });
          return used + 1;
        });
      }).then(function (n) {
        order.sync = 'cloud';
        order.cloudId = orderRef.id;
        order.slotLoad = n;
        NOUR_ORDERS.save(order);
        clearTimeout(fallback);
        finish();
      });
    }).catch(function (err) {
      var code = err && (err.code || err.message);
      if (code === 'slot/full' || code === 'slot/full"') {
        clearTimeout(fallback);
        btn.disabled = false;
        SLOTS.forEach(function (x) { if (x.id === s.id) x.used = Math.max(Number(x.used) || 0, cap); });
        drawSlots();
        showSlotMsg('الميعاد «' + s.label + ' · ' + s.time + '» امتلأ قبل ما الطلب يتسجل — مفيش طلب اتسجل ومفيش فلوس اتخصمت. اختار ميعاد تاني.');
        return;
      }
      /* مشكلة شبكة: بنسجل الطلب محليًا زي الأول */
      order.sync = 'local';
      order.syncError = code || 'error';
      NOUR_ORDERS.save(order);
      clearTimeout(fallback);
      finish();
    });
  });

  /* ---------- بدء ---------- */
  function start() {
    /* الإعدادات ممكن تكون وصلت من Firestore بعد ما الصفحة اتحمّلت */
    if (typeof STORE !== 'undefined') {
      if (Array.isArray(STORE.slots) && STORE.slots.length) SLOTS = STORE.slots;
      if (Array.isArray(STORE.areas) && STORE.areas.length) {
        AREAS = STORE.areas;
        var known = AREAS.filter(function (a) { return a.name === areaName; })[0];
        if (known) {
          areaFee = Number(known.fee) || areaFee;
          areaTxt.hidden = true;
          areaTxt.value = '';
        } else if (!areaName) {
          areaName = AREAS[0].name;
          areaFee = Number(AREAS[0].fee) || areaFee;
          areaTxt.hidden = true;
        }
      }
      FREE_OVER = STORE.freeOver || FREE_OVER;
    }
    drawSlots();
    drawAreas();
    loadCapacity();
    slotsEl.addEventListener('click', function (e) {
      var lab = e.target.closest('.slot');
      if (!lab) return;
      if (lab.classList.contains('full')) {
        showSlotMsg('الميعاد ده امتلأ — اختار ميعاد تاني.');
        return;
      }
      slot = lab.getAttribute('data-slot');
      showSlotMsg('');
      slotsEl.querySelectorAll('.slot').forEach(function (el) {
        el.classList.toggle('on', el.getAttribute('data-slot') === slot);
      });
    });

    if (!WAHA.lines().length) {
      document.getElementById('panel-1').hidden = true;
      document.getElementById('panel-empty').hidden = false;
      document.getElementById('co-side').style.display = 'none';
      document.querySelectorAll('[data-stepdot]').forEach(function (li) { li.classList.remove('on'); });
      return;
    }
    drawSummary();
    show(1);
  }

  if (window.NOUR_CATALOG && window.NOUR_CATALOG.ready) window.NOUR_CATALOG.ready.then(start);
  else start();
})();
