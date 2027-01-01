/* ==========================================================================
   checkout.js — إتمام الطلب: البيانات، المراجعة، التأكيد
   ========================================================================== */
(function () {
  'use strict';

  var root = document.getElementById('co-form');
  if (!root) return;

  var SLOTS = [
    { id: 'today-pm', label: 'النهاردة', time: '6 – 9 م', note: 'الأسرع' },
    { id: 'tomorrow-am', label: 'بكرة الصبح', time: '9 ص – 12 م', note: 'تختار انت' }
  ];

  var step = 1;
  var slot = SLOTS[0].id;
  var form = document.getElementById('co-form');

  /* ---------- مواعيد التوصيل ---------- */
  var slotsEl = document.getElementById('co-slots');
  slotsEl.innerHTML = SLOTS.map(function (s, i) {
    return '' +
      '<label class="slot' + (i === 0 ? ' on' : '') + '" data-slot="' + s.id + '">' +
        '<input type="radio" name="slot" value="' + s.id + '"' + (i === 0 ? ' checked' : '') + '>' +
        '<span class="dot"></span>' +
        '<span><b>' + s.label + ' · ' + s.time + '</b><small>' + s.note + '</small></span>' +
      '</label>';
  }).join('');

  slotsEl.addEventListener('click', function (e) {
    var lab = e.target.closest('.slot');
    if (!lab) return;
    slot = lab.getAttribute('data-slot');
    slotsEl.querySelectorAll('.slot').forEach(function (el) {
      el.classList.toggle('on', el.getAttribute('data-slot') === slot);
    });
  });

  /* ---------- تعبئة من البيانات المحفوظة ---------- */
  var saved = WAHA.customer();
  if (saved.name) form.name.value = saved.name;
  if (saved.phone) form.phone.value = saved.phone;
  if (saved.area) form.area.value = saved.area;
  if (saved.address) form.address.value = saved.address;

  /* ---------- الملخص الجانبي ---------- */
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
    var remain = STORE.freeOver - WAHA.subtotal();
    totals.innerHTML = '' +
      '<div><span>الإجمالي الفرعي</span><b>' + money(WAHA.subtotal()) + ' ' + STORE.currency + '</b></div>' +
      '<div><span>التوصيل</span><b>' + (WAHA.fee() === 0 ? 'مجاني' : money(WAHA.fee()) + ' ' + STORE.currency) + '</b></div>' +
      '<div class="grand"><span>الإجمالي</span><span>' + money(WAHA.total()) + ' ' + STORE.currency + '</span></div>' +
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
      area: form.area.value.trim(),
      address: form.address.value.trim()
    };
    ok = bad('name', v.name.length < 2) && ok;
    ok = bad('phone', !/^01[0125]\d{8}$/.test(v.phone)) && ok;
    ok = bad('area', v.area.length < 2) && ok;
    ok = bad('address', v.address.length < 6) && ok;
    return ok ? v : null;
  }

  form.addEventListener('input', function (e) {
    var f = e.target.closest('.co-field');
    if (f && f.classList.contains('bad')) f.classList.remove('bad');
  });

  /* ---------- خطوات ---------- */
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

    var btn = document.getElementById('co-submit');
    btn.textContent = 'تأكيد الطلب — ' + money(WAHA.total()) + ' ' + STORE.currency;
  }

  document.getElementById('co-next').addEventListener('click', function () {
    var v = validate();
    if (!v) {
      var firstBad = form.querySelector('.co-field.bad input, .co-field.bad textarea');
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
      subtotal: WAHA.subtotal(),
      fee: WAHA.fee(),
      total: WAHA.total(),
      currency: STORE.currency,
      demo: true
    };

    NOUR_ORDERS.save(order);

    /* السلة بتفضى بعد ما الطلب يتسجل */
    try { localStorage.setItem('nour_cart_v1', '{}'); } catch (e) {}

    var done = false;
    function finish() {
      if (done) return;
      done = true;
      location.replace('order.html?no=' + encodeURIComponent(order.no));
    }
    setTimeout(finish, 4000);

    /* الطلب بيتبعت لـ Firestore؛ لو الشبكة قصرت، النسخة المحلية هي اللي بتفضل */
    import('./fb.js').then(function (fb) {
      return fb.addDoc(fb.collection(fb.db, 'orders'), {
        no: order.no,
        createdAt: fb.serverTimestamp(),
        customer: order.customer,
        slot: order.slot,
        payment: 'cod',
        items: order.items,
        subtotal: order.subtotal,
        fee: order.fee,
        total: order.total,
        status: 'new'
      });
    }).then(function (ref) {
      order.sync = 'cloud';
      order.cloudId = ref.id;
      NOUR_ORDERS.update(order);
      finish();
    }).catch(function () {
      order.sync = 'local';
      NOUR_ORDERS.update(order);
      finish();
    });
  });

  /* ---------- بدء ---------- */
  if (!WAHA.lines().length) {
    document.getElementById('panel-1').hidden = true;
    document.getElementById('panel-empty').hidden = false;
    document.getElementById('co-side').style.display = 'none';
    document.querySelectorAll('[data-stepdot]').forEach(function (li) { li.classList.remove('on'); });
    return;
  }
  drawSummary();
  show(1);
})();
