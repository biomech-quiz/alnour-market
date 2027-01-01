/* ==========================================================================
   admin.js — لوحة التحكم: دخول Firebase Auth، منتجات، طلبات
   ========================================================================== */
import {
  auth, db, collection, doc, getDocs, setDoc, addDoc, deleteDoc, query, orderBy, limit,
  signInWithEmailAndPassword, signOut, onAuthStateChanged
} from './fb.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const ADMIN_UID = 'MwsDPqW5HjhGjPPvwtBn4GTrTB43';
let ordersRows = [];
let prodRows = [];

const money = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: (Number(n) % 1 === 0 ? 0 : 2), maximumFractionDigits: 2 });
const CATS = { fresh: 'طازج', dairy: 'ألبان وأجبان', grocery: 'بقالة', drinks: 'مشروبات', snacks: 'سناكس' };

function toast(msg) {
  const t = $('#admin-toast');
  t.textContent = msg;
  t.classList.add('on');
  setTimeout(() => t.classList.remove('on'), 2400);
}

/* ---------------- الدخول ---------------- */
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#login-btn');
  const err = $('#login-err');
  err.hidden = true;
  btn.disabled = true;
  btn.textContent = 'بيدخل…';
  try {
    await signInWithEmailAndPassword(auth, $('#lg-email').value.trim(), $('#lg-pass').value);
  } catch (ex) {
    const code = ex && ex.code ? ex.code : '';
    err.textContent = code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found'
      ? 'الإيميل أو الباسورد غلط.'
      : (code === 'auth/too-many-requests' ? 'محاولات كتير. استنى شوية وجرب تاني.' : 'الدخول مش ناجح: ' + (code || 'خطأ غير معروف'));
    err.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'دخول';
  }
});

$('#logout').addEventListener('click', () => signOut(auth));

onAuthStateChanged(auth, async (user) => {
  const ok = !!user && user.uid === ADMIN_UID;
  $('#admin-login').hidden = ok;
  $('#admin-shell').hidden = !ok;
  if (ok) {
    $('#admin-email').textContent = user.email;
    await Promise.all([loadOrders(), loadProducts()]);
    renderStats();
  }
});

/* ---------------- تبويبات ---------------- */
$$('#admin-tabs button').forEach((b) => {
  b.addEventListener('click', () => {
    $$('#admin-tabs button').forEach((x) => x.classList.toggle('on', x === b));
    const tab = b.dataset.tab;
    $('#panel-orders').hidden = tab !== 'orders';
    $('#panel-products').hidden = tab !== 'products';
  });
});

/* ---------------- الطلبات ---------------- */
async function loadOrders() {
  const box = $('#orders-list');
  box.innerHTML = '<p class="empty">بيحمّل…</p>';
  try {
    const snap = await getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(60)));
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    ordersRows = rows;
    $('#orders-count').textContent = rows.length;
    renderStats();
    if (!rows.length) {
      box.innerHTML = '<p class="empty">مفيش طلبات لسه. جرّب تعمل طلب من الموقع.</p>';
      return;
    }
    box.innerHTML = rows.map((o) => {
      const when = o.createdAt && o.createdAt.toDate ? o.createdAt.toDate() : null;
      const whenTxt = when ? when.toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
      const items = (o.items || []).map((i) => `<li>${i.name} <span>× ${i.qty}</span></li>`).join('');
      return `<article class="order-card" data-id="${o.id}">
        <header>
          <div><b class="ono">${o.no}</b><span class="otime">${whenTxt}</span></div>
          <div class="ototal">${money(o.total)} <span>ج.م</span></div>
        </header>
        <div class="oc-body">
          <div class="oc-cust">
            <div><span>الاسم</span><b>${o.customer?.name || '—'}</b></div>
            <div><span>الموبايل</span><b dir="ltr">${o.customer?.phone || '—'}</b></div>
            <div><span>العنوان</span><b>${o.customer?.area || ''} — ${o.customer?.address || ''}</b></div>
            <div><span>التوصيل</span><b>${o.slot?.label || '—'}</b></div>
            ${o.customer?.notes ? `<div><span>ملاحظات</span><b>${o.customer.notes}</b></div>` : ''}
          </div>
          <ul class="oc-items">${items}</ul>
        </div>
        <footer>
          <select class="ostatus" data-id="${o.id}">
            ${['new', 'confirmed', 'delivered', 'canceled'].map((s) => `<option value="${s}"${(o.status || 'new') === s ? ' selected' : ''}>${({ new: 'جديد', confirmed: 'متأكد', delivered: 'اتسلم', canceled: 'ملغي' })[s]}</option>`).join('')}
          </select>
        </footer>
      </article>`;
    }).join('');

    box.querySelectorAll('.ostatus').forEach((sel) => {
      sel.addEventListener('change', async () => {
        await setDoc(doc(db, 'orders', sel.dataset.id), { status: sel.value }, { merge: true });
        toast('اتحدّثت حالة الطلب');
      });
    });
  } catch (e) {
    box.innerHTML = '<p class="empty">مش قادر أقرا الطلبات: ' + (e.code || e.message) + '</p>';
  }
}
$('#orders-refresh').addEventListener('click', loadOrders);

/* ---------------- المنتجات ---------------- */
let products = [];

async function loadProducts() {
  const box = $('#products-list');
  box.innerHTML = '<p class="empty">بيحمّل…</p>';
  try {
    const snap = await getDocs(collection(db, 'products'));
    products = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    prodRows = products;
    renderStats();
    $('#products-note').textContent = products.length
      ? products.length + ' منتج في Firestore. أي تعديل هنا بيظهر على الموقع فورًا.'
      : 'مفيش منتجات في Firestore لسه.';
    if (!products.length) {
      box.innerHTML = '<div class="empty"><p>القاعدة فاضية. تقدر تحمّل منتجات الديمو (13 منتج) بأسعارها الحالية وتعدّلها بعد كده.</p><button class="btn btn-primary" id="seed">حمّل منتجات الديمو</button></div>';
      $('#seed').addEventListener('click', seedProducts);
      return;
    }
    box.innerHTML = products.map((p) => `
      <article class="prod-row" data-id="${p.id}">
        <img src="${p.img}" alt="">
        <div class="pr-main">
          <b>${p.name}</b>
          <span>${CATS[p.cat] || p.cat} · ${p.unit || ''}</span>
        </div>
        <div class="pr-price">
          <b>${money(p.price)} ج.م</b>
          ${p.was ? `<s>${money(p.was)}</s>` : ''}
        </div>
        ${p.badge ? `<span class="pr-badge">${p.badge}</span>` : ''}
        <div class="pr-actions">
          <button class="btn btn-outline btn-sm" data-edit="${p.id}">تعديل</button>
          <button class="btn btn-ghost btn-sm" data-del="${p.id}">حذف</button>
        </div>
      </article>`).join('');

    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => openModal(products.find((x) => x.id === b.dataset.edit))));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const p = products.find((x) => x.id === b.dataset.del);
      if (!confirm('تحذف «' + p.name + '» من الموقع؟')) return;
      await deleteDoc(doc(db, 'products', p.id));
      toast('اتحذف');
      loadProducts();
    }));
  } catch (e) {
    box.innerHTML = '<p class="empty">مش قادر أقرا المنتجات: ' + (e.code || e.message) + '</p>';
  }
}

async function seedProducts() {
  const btn = $('#seed');
  btn.disabled = true;
  btn.textContent = 'بيحمّل…';
  try {
    const src = (window.PRODUCTS_SEED || []).slice();
    if (!src.length) throw new Error('مفيش بيانات محلية');
    let i = 0;
    for (const p of src) {
      await setDoc(doc(db, 'products', p.id), {
        id: p.id, name: p.name, cat: p.cat, price: p.price, was: p.was || null,
        unit: p.unit || '', img: p.img, badge: p.badge || null, desc: p.desc || '', order: i++
      });
    }
    toast('اتحمّل ' + src.length + ' منتج');
    loadProducts();
  } catch (e) {
    toast('فشل التحميل: ' + (e.code || e.message));
    btn.disabled = false;
    btn.textContent = 'حمّل منتجات الديمو';
  }
}

/* ---------------- محرر المنتج ---------------- */
let editingId = null;

function openModal(p) {
  editingId = p ? p.id : null;
  $('#pm-title').textContent = p ? 'تعديل منتج' : 'منتج جديد';
  $('#pm-name').value = p ? p.name : '';
  $('#pm-cat').value = p ? p.cat : 'fresh';
  $('#pm-price').value = p ? p.price : '';
  $('#pm-was').value = p && p.was ? p.was : '';
  $('#pm-unit').value = p ? p.unit || '' : '';
  $('#pm-badge').value = p && p.badge ? p.badge : '';
  $('#pm-img').value = p ? p.img : '';
  $('#pm-desc').value = p ? p.desc || '' : '';
  $('#pm-err').hidden = true;
  $('#product-modal').hidden = false;
  $('#pm-name').focus();
}

function closeModal() { $('#product-modal').hidden = true; }
$('#pm-close').addEventListener('click', closeModal);
$('#pm-cancel').addEventListener('click', closeModal);
$('#new-product').addEventListener('click', () => openModal(null));

$('#product-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#pm-err');
  const name = $('#pm-name').value.trim();
  const price = parseFloat($('#pm-price').value);
  const was = $('#pm-was').value ? parseFloat($('#pm-was').value) : null;
  const img = $('#pm-img').value.trim() || 'img/tomatoes.jpg';
  if (name.length < 2) { err.textContent = 'اكتب اسم المنتج.'; err.hidden = false; return; }
  if (!(price > 0)) { err.textContent = 'السعر لازم يكون رقم أكبر من صفر.'; err.hidden = false; return; }
  if (was !== null && was <= price) { err.textContent = 'سعر قبل العرض لازم يكون أعلى من السعر الحالي.'; err.hidden = false; return; }

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  const id = editingId || ('p-' + (slug || 'item') + '-' + Date.now().toString(36).slice(-4));
  const data = {
    id, name, cat: $('#pm-cat').value, price,
    was: was, unit: $('#pm-unit').value.trim(),
    img, badge: $('#pm-badge').value.trim() || null,
    desc: $('#pm-desc').value.trim(),
    order: editingId ? (products.find((x) => x.id === editingId)?.order || 0) : products.length
  };
  const btn = $('#pm-save');
  btn.disabled = true;
  try {
    await setDoc(doc(db, 'products', id), data, { merge: true });
    toast(editingId ? 'اتحفظ التعديل' : 'اتضاف المنتج');
    closeModal();
    loadProducts();
  } catch (ex) {
    err.textContent = 'مش قادر أحفظ: ' + (ex.code || ex.message);
    err.hidden = false;
  } finally {
    btn.disabled = false;
  }
});


/* ==========================================================================
   إحصاءات حقيقية من الطلبات والمنتجات — مفيش أرقام مزوّقة
   ========================================================================== */
const $money = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
let statsDrawn = false;

function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
function orderDay(o) {
  const w = o.createdAt && o.createdAt.toDate ? o.createdAt.toDate() : null;
  return w ? startOfDay(w) : null;
}

function sparkSVG(series, key, id) {
  const vals = series.map((s) => s[key]);
  const max = Math.max.apply(null, vals);
  const has = vals.some((v) => v > 0);
  if (!has) return '<span class="spark-empty">لسه مفيش بيانات</span>';
  const W = 76, H = 26, n = vals.length;
  const px = (i) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const py = (v) => H - 3 - (max ? (v / max) * (H - 6) : 0);
  const pts = vals.map((v, i) => px(i).toFixed(1) + ',' + py(v).toFixed(1)).join(' ');
  const area = '0,' + H + ' ' + pts + ' ' + W + ',' + H;
  return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' +
    '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#136D49" stop-opacity=".28"/>' +
    '<stop offset="100%" stop-color="#136D49" stop-opacity="0"/></linearGradient></defs>' +
    '<line class="grid" x1="0" y1="' + (H - 3) + '" x2="' + W + '" y2="' + (H - 3) + '"/>' +
    '<polygon class="fill" points="' + area + '" fill="url(#' + id + ')"/>' +
    '<polyline class="line" points="' + pts + '"/></svg>';
}

function countUp(el, to, suffix) {
  if (!el) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = to; return; }
  const start = performance.now(), dur = 620, from = 0;
  const step = (t) => {
    const k = Math.min(1, (t - start) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderStats() {
  const box = document.querySelector('#stats');
  if (!box) return;

  const today = startOfDay(new Date());
  const yest = today - 86400000;
  const live = ordersRows.filter((o) => (o.status || 'new') !== 'canceled');
  const todays = live.filter((o) => orderDay(o) === today);
  const yesterdays = live.filter((o) => orderDay(o) === yest);
  const rev = todays.reduce((s, o) => s + Number(o.total || 0), 0);
  const revY = yesterdays.reduce((s, o) => s + Number(o.total || 0), 0);
  const pending = ordersRows.filter((o) => (o.status || 'new') === 'new').length;

  const series = [];
  for (let i = 6; i >= 0; i--) series.push({ t: today - i * 86400000, n: 0, rev: 0 });
  live.forEach((o) => {
    const k = orderDay(o);
    const s = series.find((x) => x.t === k);
    if (s) { s.n += 1; s.rev += Number(o.total || 0); }
  });

  const delta = (now, before) => {
    if (!before && !now) return '<span class="delta flat">—</span>';
    if (!before) return '<span class="delta">جديد</span>';
    const d = Math.round(((now - before) / before) * 100);
    return '<span class="delta' + (d < 0 ? ' down' : '') + '">' + (d > 0 ? '+' : '') + d + '%</span>';
  };

  const ico = {
    orders: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5h16l-1.2 13H5.2z"/><path d="M8.6 9V6.6a3.4 3.4 0 0 1 6.8 0V9"/></svg>',
    money: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M2.5 10h19"/></svg>',
    clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    box: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.2 12 4l8.5 4.2v7.6L12 20l-8.5-4.2z"/><path d="M3.5 8.2 12 12.4l8.5-4.2M12 12.4V20"/></svg>'
  };

  box.innerHTML =
    '<article class="stat"><div class="stat-top"><span class="stat-ico">' + ico.orders + '</span>' +
      '<span class="stat-label">طلبات النهاردة</span></div>' +
      '<div class="stat-num" data-count="' + todays.length + '">' + (statsDrawn ? todays.length : 0) + '</div>' +
      '<div class="stat-foot">' + delta(todays.length, yesterdays.length) + sparkSVG(series, 'n', 'sg1') + '</div></article>' +
    '<article class="stat"><div class="stat-top"><span class="stat-ico">' + ico.money + '</span>' +
      '<span class="stat-label">إيراد النهاردة</span></div>' +
      '<div class="stat-num" data-count="' + rev + '">' + (statsDrawn ? $money(rev) : 0) + '<small>ج.م</small></div>' +
      '<div class="stat-foot">' + delta(rev, revY) + sparkSVG(series, 'rev', 'sg2') + '</div></article>' +
    '<article class="stat"><div class="stat-top"><span class="stat-ico">' + ico.clock + '</span>' +
      '<span class="stat-label">مستنية تأكيد</span></div>' +
      '<div class="stat-num" data-count="' + pending + '">' + (statsDrawn ? pending : 0) + '</div>' +
      '<div class="stat-foot"><span class="delta flat">' + (pending ? 'محتاجة متابعة' : 'كله اتأكد') + '</span></div></article>' +
    '<article class="stat"><div class="stat-top"><span class="stat-ico">' + ico.box + '</span>' +
      '<span class="stat-label">منتجات على الرف</span></div>' +
      '<div class="stat-num" data-count="' + prodRows.length + '">' + (statsDrawn ? prodRows.length : 0) + '</div>' +
      '<div class="stat-foot"><span class="delta flat">' + new Set(prodRows.map((p) => p.cat)).size + ' أقسام</span></div></article>';

  if (!statsDrawn) {
    statsDrawn = true;
    box.querySelectorAll('[data-count]').forEach((el) => {
      const to = Number(el.getAttribute('data-count')) || 0;
      const suffix = el.querySelector('small') ? el.querySelector('small').outerHTML : '';
      el.innerHTML = '0' + suffix;
      const target = el.firstChild;
      if (target && target.nodeType === 3) {
        const start = performance.now(), dur = 620;
        const step = (t) => {
          const k = Math.min(1, (t - start) / dur);
          el.firstChild.nodeValue = String(Math.round(to * (1 - Math.pow(1 - k, 3))));
          if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }
    });
  }

  const bell = document.querySelector('#bell-dot');
  if (bell) bell.classList.toggle('on', pending > 0);
}

/* ---------------- التبويبات + الرail ---------------- */
function syncRail(tab) {
  document.querySelectorAll('.rail-item[data-rail]').forEach((b) => {
    b.classList.toggle('on', b.getAttribute('data-rail') === tab);
  });
}
document.querySelectorAll('.rail-item[data-rail]').forEach((b) => {
  b.addEventListener('click', () => {
    const tab = b.getAttribute('data-rail');
    const target = document.querySelector('#admin-tabs button[data-tab="' + tab + '"]');
    if (target) target.click();
  });
});
document.querySelectorAll('#admin-tabs button').forEach((b) => {
  b.addEventListener('click', () => syncRail(b.dataset.tab));
});

/* ---------------- الوضع الليلي بمسحة دائرية ---------------- */
const root = document.documentElement;
try { if (localStorage.getItem('adm_theme') === 'dark') root.dataset.theme = 'dark'; } catch (e) {}

document.querySelector('#theme-toggle')?.addEventListener('click', (ev) => {
  const btn = ev.currentTarget;
  const r = btn.getBoundingClientRect();
  const dark = root.dataset.theme === 'dark';
  const veil = document.createElement('div');
  veil.className = 'theme-veil';
  veil.style.setProperty('--wx', (r.left + r.width / 2) + 'px');
  veil.style.setProperty('--wy', (r.top + r.height / 2) + 'px');
  veil.style.background = dark ? '#E9EFE9' : '#0B0D0C';
  document.body.appendChild(veil);
  requestAnimationFrame(() => {
    veil.classList.add('go');
    veil.style.clipPath = 'circle(150vmax at ' + (r.left + r.width / 2) + 'px ' + (r.top + r.height / 2) + 'px)';
  });
  setTimeout(() => {
    if (dark) delete root.dataset.theme; else root.dataset.theme = 'dark';
    try { localStorage.setItem('adm_theme', dark ? 'light' : 'dark'); } catch (e) {}
  }, 200);
  setTimeout(() => {
    veil.style.transition = 'opacity .2s ease';
    veil.style.opacity = '0';
    setTimeout(() => veil.remove(), 220);
  }, 340);
});

/* ---------------- ⌘K ---------------- */
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    document.querySelector('#adm-search')?.focus();
  }
});
