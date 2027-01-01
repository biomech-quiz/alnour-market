/* ==========================================================================
   admin.js — لوحة تحكم كاملة: طلبات مباشرة، مخزون، مبيعات، فلوس، عملاء،
   عروض، وتوصيل. كل رقم على الشاشة محسوب من بيانات Firestore نفسها.
   ========================================================================== */
import {
  auth, db, collection, doc, getDocs, getDoc, setDoc, addDoc, deleteDoc,
  query, orderBy, where, limit, onSnapshot, runTransaction,
  signInWithEmailAndPassword, signOut, onAuthStateChanged, serverTimestamp
} from './fb.js?v=7';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ADMIN_UID = 'MwsDPqW5HjhGjPPvwtBn4GTrTB43';
const CATS = { fresh: 'طازج', dairy: 'ألبان وأجبان', grocery: 'بقالة', drinks: 'مشروبات', snacks: 'سناكس' };
const STATUS = {
  new:        { label: 'جديد',      next: ['preparing', 'canceled'] },
  preparing:  { label: 'بيتجهز',    next: ['delivering', 'canceled'] },
  delivering: { label: 'في الطريق', next: ['delivered', 'canceled'] },
  delivered:  { label: 'اتسلم',     next: [] },
  canceled:   { label: 'ملغي',      next: [] }
};
const NEXT_LABEL = { preparing: 'ابدأ التجهيز', delivering: 'خرج للتوصيل', delivered: 'اتسلم', canceled: 'الغي الطلب' };

const S = {
  orders: [], products: [], promos: [], settings: {},
  tab: 'orders', orderFilter: 'active', salesPeriod: 'today',
  rangeFrom: '', rangeTo: '', search: '',
  live: false, sound: true, ready: false, unread: 0
};

const num = (n) => Number(n) || 0;
const money = (n) => num(n).toLocaleString('en-US', { minimumFractionDigits: num(n) % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
const money0 = (n) => Math.round(num(n)).toLocaleString('en-US');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg) {
  const t = $('#admin-toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('on'), 2400);
}

/* ---------------- أصوات الطلب الجديد ---------------- */
let audioCtx = null;
function chime() {
  if (!S.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t0 = audioCtx.currentTime;
    [[880, 0], [1320, 0.16]].forEach(([f, d]) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.16, t0 + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.26);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0 + d);
      o.stop(t0 + d + 0.3);
    });
  } catch (e) { /* المتصفح منع الصوت */ }
}

/* ---------------- الدخول ---------------- */
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#login-btn'), err = $('#login-err');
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
  if (!ok) { S.live = false; return; }
  $('#admin-email').textContent = user.email;
  try { S.sound = localStorage.getItem('adm_sound') !== 'off'; } catch (e) {}
  chime(); // فتح قناة الصوت بعد أول ضغطة من المسؤول
  subscribeAll();
});

/* ---------------- اشتراكات مباشرة ---------------- */
let unsubs = [];
function subscribeAll() {
  unsubs.forEach((u) => { try { u(); } catch (e) {} });
  unsubs = [];

  unsubs.push(onSnapshot(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(300)),
    (snap) => {
      const first = !S.ready;
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (!first) {
        const fresh = snap.docChanges().filter((c) => c.type === 'added' && !c.doc.metadata.hasPendingWrites);
        if (fresh.length) {
          chime();
          const o = fresh[0].doc.data();
          toast('طلب جديد ' + (o.no || '') + ' — ' + money(o.total) + ' ج.م');
          const bell = $('#bell-btn');
          bell.classList.remove('pop'); void bell.offsetWidth; bell.classList.add('pop');
        }
      }
      S.orders = rows;
      S.live = !snap.metadata.fromCache;
      S.ready = true;
      renderAll();
    },
    (e) => { S.live = false; paintLive(); toast('القراءة المباشرة وقفت: ' + (e.code || e.message)); }));

  unsubs.push(onSnapshot(collection(db, 'products'), (snap) => {
    S.products = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    renderAll();
  }, () => {}));

  unsubs.push(onSnapshot(collection(db, 'promos'), (snap) => {
    S.promos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderAll();
  }, () => {}));

  unsubs.push(onSnapshot(doc(db, 'settings', 'site'), (snap) => {
    S.settings = snap.exists() ? snap.data() : {};
    renderDelivery();
    renderAll();
  }, () => {}));
}

function paintLive() {
  const el = $('#live-state');
  if (!el) return;
  el.classList.toggle('off', !S.live);
  el.innerHTML = '<i></i> ' + (S.live ? 'متصل مباشر' : 'القراءة المباشرة واقفة');
}

/* ---------------- تنقّل ---------------- */
function setTab(tab) {
  S.tab = tab;
  $$('#admin-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $$('.panel').forEach((p) => { p.hidden = p.id !== 'panel-' + tab; });
  $$('.rail-item[data-rail]').forEach((b) => b.classList.toggle('on', b.getAttribute('data-rail') === tab));
  renderAll();
}
$$('#admin-tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
$$('.rail-item[data-rail]').forEach((b) => b.addEventListener('click', () => setTab(b.getAttribute('data-rail'))));

$('#adm-search').addEventListener('input', (e) => {
  S.search = e.target.value.trim().toLowerCase();
  renderAll();
});

$('#bell-btn').addEventListener('click', () => {
  S.sound = !S.sound;
  try { localStorage.setItem('adm_sound', S.sound ? 'on' : 'off'); } catch (e) {}
  toast(S.sound ? 'صوت الطلبات الجديدة شغّال' : 'صوت الطلبات الجديدة مقفول');
  if (S.sound) chime();
});

$$('#order-filters button').forEach((b) => b.addEventListener('click', () => {
  S.orderFilter = b.dataset.filter;
  $$('#order-filters button').forEach((x) => x.classList.toggle('on', x === b));
  renderOrders();
}));

/* ---------------- رسم عام ---------------- */
function renderAll() {
  if ($('#admin-shell').hidden) return;
  paintLive();
  renderStats();
  renderOrders();
  renderProducts();
  renderSales();
  renderMoney();
  renderCustomers();
  renderOffers();
  const pending = S.orders.filter((o) => (o.status || 'new') === 'new').length;
  $('#orders-count').textContent = pending;
  const low = lowList();
  const badge = $('#low-count');
  badge.textContent = low.length;
  badge.hidden = !low.length;
}

/* ---------------- الطلبات ---------------- */
const when = (o) => (o && o.createdAt && o.createdAt.toDate ? o.createdAt.toDate() : (o && o.at ? new Date(o.at) : null));
const fmtWhen = (d) => d ? d.toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const dayKey = (d) => { const x = new Date(d); return x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate(); };
const todayKey = () => dayKey(new Date());

function orderMatches(o) {
  const st = o.status || 'new';
  const f = S.orderFilter;
  if (f === 'active' && (st === 'delivered' || st === 'canceled')) return false;
  if (f !== 'active' && f !== 'all' && st !== f) return false;
  if (!S.search) return true;
  const hay = [o.no, o.customer && o.customer.name, o.customer && o.customer.phone, o.customer && o.customer.area].join(' ').toLowerCase();
  return hay.includes(S.search);
}

function renderOrders() {
  const box = $('#orders-list');
  if (!box) return;
  const rows = S.orders.filter(orderMatches);
  if (!S.orders.length) {
    box.innerHTML = '<p class="empty">مفيش طلبات لسه. أول طلب من الموقع بيظهر هنا لوحده من غير تحديث.</p>';
    return;
  }
  if (!rows.length) {
    box.innerHTML = '<p class="empty">مفيش طلبات في الفلتر ده.</p>';
    return;
  }
  box.innerHTML = rows.map((o) => {
    const st = o.status || 'new';
    const meta = STATUS[st] || STATUS.new;
    const d = when(o);
    const items = (o.items || []).map((i) => `<li><span>${esc(i.name)}</span><span>× ${num(i.qty)}</span></li>`).join('');
    const acts = (meta.next || []).map((n) => n === 'canceled'
      ? `<button class="btn-cancel" data-cancel="${o.id}">الغي</button>`
      : `<button class="btn-next" data-next="${n}" data-id="${o.id}">${NEXT_LABEL[n]}</button>`).join('');
    const hist = (o.statusHistory || []).slice(-3).map((h) => `<span>${(STATUS[h.status] || {}).label || h.status} · ${h.at ? fmtWhen(new Date(h.at)) : ''}</span>`).join('');
    const phone = (o.customer && o.customer.phone) || '';
    return `<article class="order-card" data-id="${o.id}">
      <header>
        <div class="oc-top">
          <b class="ono">${esc(o.no || '—')}</b>
          <span class="status-pill st-${st}">${meta.label}</span>
          <span class="otime">${fmtWhen(d)}</span>
        </div>
        <div class="ototal">${money(o.total)} <span>ج.م</span></div>
      </header>
      <div class="oc-body">
        <div class="oc-cust">
          <div><span>الاسم</span><b>${esc(o.customer && o.customer.name)}</b></div>
          <div><span>الموبايل</span><b class="oc-line"><a class="oc-phone" href="tel:${esc(phone)}" dir="ltr">${esc(phone)}</a><button class="oc-tel-copy" data-copy="${esc(phone)}" title="انسخ الرقم">⧉</button></b></div>
          <div><span>العنوان</span><b>${esc(o.customer && o.customer.area)} — ${esc(o.customer && o.customer.address)}</b></div>
          <div><span>الميعاد</span><b>${esc((o.slot && o.slot.label) || '—')}</b></div>
          ${o.customer && o.customer.notes ? `<div><span>ملاحظات</span><b>${esc(o.customer.notes)}</b></div>` : ''}
        </div>
        <ul class="oc-items">${items}</ul>
        <div class="oc-line" style="font-size:12px;color:var(--ink-3)">
          <span>التوصيل ${o.fee ? money(o.fee) + ' ج.م' : 'مجاني'}</span>
          ${o.discount ? `<span>· خصم ${money(o.discount)} ج.م ${o.promoCode ? '(' + esc(o.promoCode) + ')' : ''}</span>` : ''}
          ${o.stockApplied ? '<span>· اتحسب من المخزن</span>' : ''}
        </div>
        ${o.cancelReason ? `<div class="oc-note">سبب الإلغاء: ${esc(o.cancelReason)}</div>` : ''}
        ${hist ? `<div class="oc-hist">${hist}</div>` : ''}
      </div>
      <footer><div class="oc-actions">${acts || '<span style="font-size:11.5px;color:var(--ink-3)">الطلب خلص — مفيش خطوة جاية</span>'}</div></footer>
    </article>`;
  }).join('');

  box.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copy, 'اتنسخ الرقم')));
  box.querySelectorAll('[data-next]').forEach((b) => b.addEventListener('click', () => {
    const o = S.orders.find((x) => x.id === b.dataset.id);
    setStatus(o, b.dataset.next);
  }));
  box.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', () => openCancel(S.orders.find((x) => x.id === b.dataset.cancel))));
}

async function copyText(txt, okMsg) {
  try {
    await navigator.clipboard.writeText(txt);
    toast(okMsg || 'اتنسخ');
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = txt; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(okMsg || 'اتنسخ'); } catch (x) { toast('النسخ مش شغال في المتصفح ده'); }
    ta.remove();
  }
}

/* حركة المخزون: بتتخصم عند التأكيد (بيتجهز) مش عند الطلب */
async function applyStock(order, dir) {
  return runTransaction(db, async (tx) => {
    const oRef = doc(db, 'orders', order.id);
    const oSnap = await tx.get(oRef);
    if (!oSnap.exists()) throw new Error('الطلب مش موجود');
    const o = oSnap.data();
    if (dir < 0 && o.stockApplied) return 'already';
    if (dir > 0 && !o.stockApplied) return 'not-applied';
    const items = o.items || [];
    const refs = items.map((i) => doc(db, 'products', i.id));
    const snaps = await Promise.all(refs.map((r) => tx.get(r)));
    snaps.forEach((s, i) => {
      if (!s.exists()) return;
      const cur = s.data().stock;
      if (typeof cur !== 'number') return;
      const q = num(items[i].qty);
      tx.update(refs[i], { stock: Math.max(0, dir < 0 ? cur - q : cur + q) });
    });
    tx.update(oRef, dir < 0
      ? { stockApplied: true, stockAppliedAt: serverTimestamp() }
      : { stockApplied: false, stockRestored: true, stockRestoredAt: serverTimestamp() });
    return dir < 0 ? 'done' : 'restored';
  });
}

async function setStatus(o, next, reason) {
  if (!o) return;
  const hist = (o.statusHistory || []).slice();
  hist.push({ status: next, at: new Date().toISOString(), reason: reason || null });
  const patch = { status: next, statusHistory: hist };
  if (next === 'canceled') patch.cancelReason = reason || '';
  try {
    if (next === 'preparing') {
      await applyStock(o, -1);
    }
    if (next === 'canceled' && o.stockApplied) {
      await applyStock(o, +1);
    }
    if (next === 'canceled' && o.slotDay && o.slot && o.slot.id && !o.slotReleased) {
      /* بنفك حجز الميعاد: العدّاد بيرجع واحد */
      const ref = doc(db, 'slotload', o.slot.id + '__' + o.slotDay);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const n = num(snap.data().n);
        tx.set(ref, { n: Math.max(0, n - 1) }, { merge: true });
      });
      patch.slotReleased = true;
    }
    await setDoc(doc(db, 'orders', o.id), patch, { merge: true });
    toast('الطلب بقى ' + (STATUS[next] || {}).label);
  } catch (e) {
    toast('مش قادر أغير الحالة: ' + (e.code || e.message));
  }
}

/* ---------------- سبب الإلغاء ---------------- */
let cancelId = null;
function openCancel(o) {
  if (!o) return;
  cancelId = o.id;
  $('#cx-no').textContent = o.no || '';
  $('#cx-reason').value = '';
  $('#cx-err').hidden = true;
  $$('#cx-chips button').forEach((b) => b.classList.remove('on'));
  $('#cancel-modal').hidden = false;
  $('#cx-reason').focus();
}
$('#cx-close').addEventListener('click', () => { $('#cancel-modal').hidden = true; });
$('#cx-cancel').addEventListener('click', () => { $('#cancel-modal').hidden = true; });
$$('#cx-chips button').forEach((b) => b.addEventListener('click', () => {
  $$('#cx-chips button').forEach((x) => x.classList.toggle('on', x === b));
  $('#cx-reason').value = b.dataset.reason;
}));
$('#cx-confirm').addEventListener('click', async () => {
  const reason = $('#cx-reason').value.trim();
  if (reason.length < 3) { $('#cx-err').textContent = 'اكتب سبب الإلغاء — بيتسجل مع الطلب.'; $('#cx-err').hidden = false; return; }
  const o = S.orders.find((x) => x.id === cancelId);
  $('#cancel-modal').hidden = true;
  await setStatus(o, 'canceled', reason);
});

/* ---------------- قائمة التجهيز ---------------- */
function prepOrders() {
  return S.orders.filter((o) => ['new', 'preparing'].includes(o.status || 'new'));
}
function renderPrep() {
  const list = prepOrders();
  const box = $('#prep-body');
  if (!list.length) { box.innerHTML = '<p class="empty">مفيش طلبات مستنية تجهيز.</p>'; return; }
  const agg = {};
  list.forEach((o) => (o.items || []).forEach((i) => {
    agg[i.id] = agg[i.id] || { name: i.name, unit: i.unit || '', qty: 0 };
    agg[i.id].qty += num(i.qty);
  }));
  const totals = Object.values(agg).sort((a, b) => b.qty - a.qty);
  box.innerHTML =
    '<div class="prep-order"><h4>إجمالي المطلوب تجهيزه <span>' + list.length + ' طلب</span></h4><ul>' +
      totals.map((t) => `<li><span>${esc(t.name)}${t.unit ? ' — ' + esc(t.unit) : ''}</span><span>× ${t.qty}</span></li>`).join('') +
    '</ul></div>' +
    list.map((o) => `<div class="prep-order"><h4>${esc(o.no)} <span>${esc((o.customer && o.customer.name) || '')} · ${esc((o.slot && o.slot.label) || '')}</span></h4><ul>` +
      (o.items || []).map((i) => `<li><span>${esc(i.name)}</span><span>× ${num(i.qty)}</span></li>`).join('') +
      `</ul><div class="prep-total"><span>${esc((o.customer && o.customer.area) || '')} — ${esc((o.customer && o.customer.address) || '')}</span><span>${money(o.total)} ج.م</span></div></div>`).join('');
}
function prepText() {
  const list = prepOrders();
  if (!list.length) return 'مفيش طلبات مستنية تجهيز.';
  const agg = {};
  list.forEach((o) => (o.items || []).forEach((i) => { agg[i.id] = agg[i.id] || { name: i.name, unit: i.unit || '', qty: 0 }; agg[i.id].qty += num(i.qty); }));
  const lines = ['قائمة التجهيز — النور ماركت', new Date().toLocaleString('ar-EG-u-nu-latn'), '', 'الإجمالي:'];
  Object.values(agg).sort((a, b) => b.qty - a.qty).forEach((t) => lines.push('• ' + t.name + (t.unit ? ' (' + t.unit + ')' : '') + ' × ' + t.qty));
  lines.push('', 'الطلبات:');
  list.forEach((o) => {
    lines.push(o.no + ' — ' + ((o.customer && o.customer.name) || '') + ' — ' + ((o.customer && o.customer.phone) || ''));
    (o.items || []).forEach((i) => lines.push('   ' + i.name + ' × ' + num(i.qty)));
    lines.push('   ' + ((o.customer && o.customer.area) || '') + ' — ' + ((o.customer && o.customer.address) || '') + ' — ' + money(o.total) + ' ج.م');
  });
  return lines.join('\n');
}
$('#prep-open').addEventListener('click', () => { renderPrep(); $('#prep-modal').hidden = false; });
$('#prep-close').addEventListener('click', () => { $('#prep-modal').hidden = true; });
$('#prep-copy').addEventListener('click', () => copyText(prepText(), 'اتنسخت قائمة التجهيز'));
$('#prep-print').addEventListener('click', () => window.print());

/* ---------------- إحصاءات عامة ---------------- */
function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); }
function orderTime(o) { const d = when(o); return d ? d.getTime() : null; }
function liveOrders() { return S.orders.filter((o) => (o.status || 'new') !== 'canceled'); }
function inRange(o, from, to) { const t = orderTime(o); return t != null && t >= from && t <= to; }
function revenue(list) { return list.reduce((s, o) => s + num(o.total), 0); }

function sparkSVG(vals, id) {
  const max = Math.max.apply(null, vals);
  if (!vals.some((v) => v > 0)) return '<span class="spark-empty">لسه مفيش بيانات</span>';
  const W = 76, H = 26, n = vals.length;
  const px = (i) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const py = (v) => H - 3 - (max ? (v / max) * (H - 6) : 0);
  const pts = vals.map((v, i) => px(i).toFixed(1) + ',' + py(v).toFixed(1)).join(' ');
  return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' +
    '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#136D49" stop-opacity=".28"/><stop offset="100%" stop-color="#136D49" stop-opacity="0"/></linearGradient></defs>' +
    '<line class="grid" x1="0" y1="' + (H - 3) + '" x2="' + W + '" y2="' + (H - 3) + '"/>' +
    '<polygon class="fill" points="0,' + H + ' ' + pts + ' ' + W + ',' + H + '" fill="url(#' + id + ')"/>' +
    '<polyline class="line" points="' + pts + '"/></svg>';
}

function renderStats() {
  const box = $('#stats');
  if (!box) return;
  const t0 = startOfDay(new Date());
  const y0 = t0 - 86400000;
  const today = liveOrders().filter((o) => inRange(o, t0, Date.now()));
  const yest = liveOrders().filter((o) => inRange(o, y0, t0 - 1));
  const pending = S.orders.filter((o) => (o.status || 'new') === 'new').length;
  const low = lowList();

  const series = [];
  for (let i = 6; i >= 0; i--) series.push({ t: t0 - i * 86400000, n: 0, rev: 0 });
  liveOrders().forEach((o) => {
    const k = orderTime(o);
    if (k == null) return;
    const s = series.find((x) => x.t === startOfDay(k));
    if (s) { s.n += 1; s.rev += num(o.total); }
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
    '<article class="stat"><div class="stat-top"><span class="stat-ico">' + ico.orders + '</span><span class="stat-label">طلبات النهاردة</span></div>' +
      '<div class="stat-num">' + today.length + '</div><div class="stat-foot">' + delta(today.length, yest.length) + sparkSVG(series.map((s) => s.n), 'sg1') + '</div></article>' +
    '<article class="stat"><div class="stat-top"><span class="stat-ico">' + ico.money + '</span><span class="stat-label">إيراد النهاردة</span></div>' +
      '<div class="stat-num">' + money0(revenue(today)) + '<small>ج.م</small></div><div class="stat-foot">' + delta(revenue(today), revenue(yest)) + sparkSVG(series.map((s) => s.rev), 'sg2') + '</div></article>' +
    '<article class="stat"><div class="stat-top"><span class="stat-ico">' + ico.clock + '</span><span class="stat-label">مستنية تأكيد</span></div>' +
      '<div class="stat-num">' + pending + '</div><div class="stat-foot"><span class="delta ' + (pending ? '' : 'flat') + '">' + (pending ? 'محتاجة متابعة' : 'كله اتأكد') + '</span></div></article>' +
    '<article class="stat"><div class="stat-top"><span class="stat-ico">' + ico.box + '</span><span class="stat-label">نواقص في المخزن</span></div>' +
      '<div class="stat-num">' + low.length + '</div><div class="stat-foot"><span class="delta ' + (low.length ? 'down' : 'flat') + '">' + (low.length ? 'محتاج طلب توريد' : 'كله متوفر') + '</span></div></article>';
}

/* ---------------- المنتجات والمخزون ---------------- */
function lowOf(p) { return typeof p.lowStock === 'number' ? p.lowStock : 5; }
function isOut(p) { return typeof p.stock === 'number' && p.stock <= 0; }
function isLow(p) { return typeof p.stock === 'number' && p.stock > 0 && p.stock <= lowOf(p); }
function lowList() { return S.products.filter((p) => isLow(p) || isOut(p)).sort((a, b) => num(a.stock) - num(b.stock)); }

function effectivePrice(p) {
  const o = p.offer;
  if (!o || !num(o.value)) return { now: num(p.price), was: null };
  if (o.type === 'percent') {
    const v = Math.round(num(p.price) * (1 - num(o.value) / 100) * 100) / 100;
    return v < num(p.price) ? { now: v, was: num(p.price) } : { now: num(p.price), was: null };
  }
  const v = Math.round((num(p.price) - num(o.value)) * 100) / 100;
  return v > 0 ? { now: v, was: num(p.price) } : { now: num(p.price), was: null };
}

function renderProducts() {
  const box = $('#products-list');
  if (!box) return;
  const note = $('#products-note');
  if (note) note.textContent = S.products.length ? S.products.length + ' منتج · ' + new Set(S.products.map((p) => p.cat)).size + ' أقسام · المخزون بيتخصم لوحده لما تأكد طلب' : '';

  const strip = $('#stock-strip');
  const low = lowList();
  if (strip) {
    strip.hidden = !low.length;
    strip.innerHTML = low.length
      ? '<span class="ss-item">تحت المراقبة:</span>' + low.map((p) => '<span class="ss-item"><b>' + esc(p.name) + '</b> ' + (isOut(p) ? 'خلص' : 'باقي ' + num(p.stock)) + '</span>').join('')
      : '';
  }

  let list = S.products;
  if (S.search) list = list.filter((p) => (p.name + ' ' + (CATS[p.cat] || '')).toLowerCase().includes(S.search));
  if (!S.products.length) {
    box.innerHTML = '<div class="empty"><p>القاعدة فاضية. تقدر تحمّل منتجات الديمو (13 منتج) بأسعارها الحالية وتعدّلها بعد كده.</p><button class="btn btn-primary" id="seed">حمّل منتجات الديمو</button></div>';
    const seed = $('#seed');
    if (seed) seed.addEventListener('click', seedProducts);
    return;
  }
  box.innerHTML = list.map((p) => {
    const st = typeof p.stock === 'number' ? p.stock : null;
    const cls = st === null ? '' : (st <= 0 ? ' zero' : (st <= lowOf(p) ? ' low' : ''));
    const eff = effectivePrice(p);
    return `<article class="prod-row" data-id="${p.id}">
      <img src="${esc(p.img)}" alt="">
      <div class="pr-main">
        <b>${esc(p.name)}</b>
        <span>${esc(CATS[p.cat] || p.cat)} · ${esc(p.unit || '')} ${p.badge ? '· ' + esc(p.badge) : ''}</span>
      </div>
      <div class="pr-stock">
        <div class="stock-cell${cls}">
          <button data-stock-minus="${p.id}" aria-label="أنقص">−</button>
          <input data-stock="${p.id}" type="number" min="0" step="1" value="${st === null ? '' : st}" placeholder="—" inputmode="numeric">
          <button data-stock-plus="${p.id}" aria-label="زوّد">+</button>
        </div>
        <div class="stock-label">${st === null ? 'مخزون مش متحدد' : (st <= 0 ? 'خلص' : (st <= lowOf(p) ? 'قرب يخلص' : 'متوفر'))}</div>
      </div>
      <div class="pr-price">
        <b>${money(eff.now)} ج.م</b>
        ${eff.was ? `<s>${money(eff.was)}</s>` : ''}
        ${p.offer && num(p.offer.value) ? `<span class="pr-offer">${p.offer.type === 'percent' ? '−' + money(p.offer.value) + '%' : '−' + money(p.offer.value) + ' ج.م'}</span>` : ''}
      </div>
      <div class="pr-actions">
        <button class="btn btn-outline btn-sm" data-edit="${p.id}">تعديل</button>
        <button class="btn btn-ghost btn-sm" data-del="${p.id}">حذف</button>
      </div>
    </article>`;
  }).join('');

  box.querySelectorAll('[data-stock]').forEach((inp) => {
    inp.addEventListener('change', () => saveStock(inp.dataset.stock, inp.value));
  });
  box.querySelectorAll('[data-stock-plus]').forEach((b) => b.addEventListener('click', () => {
    const p = S.products.find((x) => x.id === b.dataset.stockPlus);
    saveStock(p.id, num(p.stock) + 1);
  }));
  box.querySelectorAll('[data-stock-minus]').forEach((b) => b.addEventListener('click', () => {
    const p = S.products.find((x) => x.id === b.dataset.stockMinus);
    saveStock(p.id, Math.max(0, num(p.stock) - 1));
  }));
  box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => openModal(S.products.find((x) => x.id === b.dataset.edit))));
  box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    const p = S.products.find((x) => x.id === b.dataset.del);
    if (!confirm('تحذف «' + p.name + '» من الموقع؟')) return;
    await deleteDoc(doc(db, 'products', p.id));
    toast('اتحذف');
  }));
}

async function saveStock(id, val) {
  const n = Math.max(0, Math.round(num(val)));
  try {
    await setDoc(doc(db, 'products', id), { stock: n }, { merge: true });
    toast('المخزون بقى ' + n);
  } catch (e) { toast('مش قادر أحفظ المخزون: ' + (e.code || e.message)); }
}

async function seedProducts() {
  const src = (window.PRODUCTS_SEED || []).slice();
  if (!src.length) return toast('مفيش بيانات محلية');
  try {
    let i = 0;
    for (const p of src) {
      await setDoc(doc(db, 'products', p.id), {
        id: p.id, name: p.name, cat: p.cat, price: p.price, unit: p.unit || '',
        img: p.img, badge: p.badge || null, desc: p.desc || '', order: i++,
        stock: 24, lowStock: 5
      });
    }
    toast('اتحمّل ' + src.length + ' منتج');
  } catch (e) { toast('فشل التحميل: ' + (e.code || e.message)); }
}

/* ---------------- المبيعات ---------------- */
function periodBounds() {
  const now = Date.now();
  const t0 = startOfDay(new Date());
  if (S.salesPeriod === 'today') return { from: t0, to: now, label: 'النهاردة' };
  if (S.salesPeriod === 'week') return { from: t0 - 6 * 86400000, to: now, label: 'آخر 7 أيام' };
  if (S.salesPeriod === 'month') { const d = new Date(); return { from: new Date(d.getFullYear(), d.getMonth(), 1).getTime(), to: now, label: 'الشهر' }; }
  const f = S.rangeFrom ? new Date(S.rangeFrom + 'T00:00:00').getTime() : t0 - 29 * 86400000;
  const t = S.rangeTo ? new Date(S.rangeTo + 'T23:59:59').getTime() : now;
  return { from: f, to: t, label: 'من ' + (S.rangeFrom || '—') + ' إلى ' + (S.rangeTo || '—') };
}

function salesStats() {
  const b = periodBounds();
  const rows = liveOrders().filter((o) => inRange(o, b.from, b.to));
  const byProduct = {};
  rows.forEach((o) => (o.items || []).forEach((i) => {
    const k = i.id || i.name;
    byProduct[k] = byProduct[k] || { id: k, name: i.name, unit: i.unit || '', units: 0, revenue: 0, orders: 0 };
    byProduct[k].units += num(i.qty);
    byProduct[k].revenue += num(i.qty) * num(i.price);
    byProduct[k].orders += 1;
  }));
  const products = Object.values(byProduct).sort((a, b2) => b2.units - a.units);
  const byCat = {};
  products.forEach((p) => {
    const prod = S.products.find((x) => x.id === p.id);
    const c = prod ? prod.cat : 'other';
    byCat[c] = byCat[c] || { cat: c, units: 0, revenue: 0 };
    byCat[c].units += p.units;
    byCat[c].revenue += p.revenue;
  });
  const zero = S.products.filter((p) => !byProduct[p.id]);
  return { bounds: b, orders: rows, products, cats: Object.values(byCat).sort((a, b2) => b2.revenue - a.revenue), zero };
}

function renderSales() {
  const box = $('#sales-products');
  if (!box) return;
  const st = salesStats();
  const note = $('#sales-note');
  if (note) note.textContent = st.orders.length ? st.bounds.label + ' · ' + st.orders.length + ' طلب (بدون الملغي)' : st.bounds.label + ' · مفيش طلبات';
  if (!st.products.length) {
    box.innerHTML = '<p class="empty">مفيش مبيعات في المدة دي.</p>';
  } else {
    const max = Math.max.apply(null, st.products.map((p) => p.units));
    box.innerHTML = '<div class="tbl-wrap"><table class="table"><thead><tr><th>المنتج</th><th class="num">اتبيع</th><th class="num">الإيراد</th><th class="bar-cell"></th></tr></thead><tbody>' +
      st.products.map((p) => {
        const prod = S.products.find((x) => x.id === p.id);
        return `<tr><td><div class="pname">${prod ? `<img src="${esc(prod.img)}" alt="">` : ''}<span>${esc(p.name)}</span></div></td>
          <td class="num">${p.units}</td><td class="num">${money(p.revenue)} ج.م</td>
          <td class="bar-cell"><div class="mini-bar"><i style="width:${max ? Math.round((p.units / max) * 100) : 0}%"></i></div></td></tr>`;
      }).join('') + '</tbody></table></div>';
  }

  const cats = $('#sales-cats');
  if (cats) {
    cats.innerHTML = st.cats.length
      ? '<div class="tbl-wrap"><table class="table"><thead><tr><th>القسم</th><th class="num">وحدات</th><th class="num">إيراد</th></tr></thead><tbody>' +
        st.cats.map((c) => `<tr><td>${esc(CATS[c.cat] || 'غير محدد')}</td><td class="num">${c.units}</td><td class="num">${money(c.revenue)} ج.م</td></tr>`).join('') +
        '</tbody></table></div>'
      : '<p class="muted" style="font-size:12px;color:var(--ink-3)">مفيش بيانات في المدة.</p>';
  }

  const zero = $('#sales-zero');
  if (zero) {
    zero.innerHTML = st.zero.length
      ? '<div class="tbl-wrap"><table class="table"><tbody>' + st.zero.map((p) => `<tr><td>${esc(p.name)}</td><td class="num muted">0</td></tr>`).join('') + '</tbody></table></div>'
      : '<p style="font-size:12px;color:var(--ink-3)">كل المنتجات اتباعت في المدة دي.</p>';
  }
}

$$('#sales-period button').forEach((b) => b.addEventListener('click', () => {
  S.salesPeriod = b.dataset.period;
  $$('#sales-period button').forEach((x) => x.classList.toggle('on', x === b));
  $('#sales-range').hidden = S.salesPeriod !== 'range';
  renderSales();
}));
$('#range-apply').addEventListener('click', () => {
  S.rangeFrom = $('#range-from').value;
  S.rangeTo = $('#range-to').value;
  renderSales();
});

/* ---------------- الفلوس ---------------- */
function renderMoney() {
  const box = $('#money-cards');
  if (!box) return;
  const t0 = startOfDay(new Date());
  const now = Date.now();
  const today = liveOrders().filter((o) => inRange(o, t0, now));
  const week = liveOrders().filter((o) => inRange(o, t0 - 6 * 86400000, now));
  const d = new Date();
  const month = liveOrders().filter((o) => inRange(o, new Date(d.getFullYear(), d.getMonth(), 1).getTime(), now));
  const aov = month.length ? revenue(month) / month.length : 0;
  box.innerHTML =
    '<div class="money-card"><span>إيراد النهاردة</span><b>' + money(revenue(today)) + '<small>ج.م</small></b><i>' + today.length + ' طلب</i></div>' +
    '<div class="money-card"><span>آخر 7 أيام</span><b>' + money(revenue(week)) + '<small>ج.م</small></b><i>' + week.length + ' طلب</i></div>' +
    '<div class="money-card"><span>الشهر</span><b>' + money(revenue(month)) + '<small>ج.م</small></b><i>' + month.length + ' طلب</i></div>' +
    '<div class="money-card"><span>متوسط الطلب (الشهر)</span><b>' + money(aov) + '<small>ج.م</small></b><i>' + (month.length ? 'محسوب من ' + month.length + ' طلب' : 'مفيش طلبات') + '</i></div>';

  const canceledToday = S.orders.filter((o) => (o.status || '') === 'canceled' && inRange(o, t0, now));
  const st = salesStats();
  const items = {};
  today.forEach((o) => (o.items || []).forEach((i) => { items[i.id] = items[i.id] || { name: i.name, qty: 0 }; items[i.id].qty += num(i.qty); }));
  const top = Object.values(items).sort((a, b2) => b2.qty - a.qty).slice(0, 5);
  const out = S.products.filter(isOut);
  const closing = $('#closing-body');
  if (closing) {
    closing.innerHTML = '<div class="closing">' +
      '<div class="cl-row"><span>عدد الطلبات <span class="cl-tag">بدون الملغي</span></span><b>' + today.length + '</b></div>' +
      '<div class="cl-row"><span>الإجمالي</span><b>' + money(revenue(today)) + ' ج.م</b></div>' +
      '<div class="cl-row"><span>متوسط الطلب</span><b>' + (today.length ? money(revenue(today) / today.length) : '0') + ' ج.م</b></div>' +
      '<div class="cl-row"><span>طلبات ملغية</span><b>' + canceledToday.length + '</b></div>' +
      '<div class="cl-row"><span>الأكثر طلبًا</span><b>' + (top.length ? top.map((t) => esc(t.name) + ' ×' + t.qty).join(' · ') : 'مفيش') + '</b></div>' +
      '<div class="cl-row"><span>خلص من المخزن</span><b>' + (out.length ? out.map((p) => esc(p.name)).join(' · ') : 'مفيش') + '</b></div>' +
      '</div>';
  }

  const days = $('#money-days');
  if (days) {
    const arr = [];
    for (let i = 13; i >= 0; i--) {
      const s = t0 - i * 86400000, e = s + 86399999;
      arr.push({ s, n: liveOrders().filter((o) => inRange(o, s, e)), t: s });
    }
    const max = Math.max.apply(null, arr.map((x) => revenue(x.n)).concat([1]));
    days.innerHTML = '<div class="day-bars">' + arr.map((x) => {
      const dt = new Date(x.t);
      const label = dt.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'numeric' });
      const rv = revenue(x.n);
      return '<div class="day-bar"><span>' + label + '</span><div class="track"><i style="width:' + Math.round((rv / max) * 100) + '%"></i></div><b>' + money0(rv) + ' ج.م</b></div>';
    }).join('') + '</div>';
  }
  void st;
}

$('#closing-copy').addEventListener('click', () => {
  const t0 = startOfDay(new Date());
  const today = liveOrders().filter((o) => inRange(o, t0, Date.now()));
  const items = {};
  today.forEach((o) => (o.items || []).forEach((i) => { items[i.id] = items[i.id] || { name: i.name, qty: 0 }; items[i.id].qty += num(i.qty); }));
  const top = Object.values(items).sort((a, b2) => b2.qty - a.qty);
  const out = S.products.filter(isOut);
  const lines = ['تقفيل النهاردة — النور ماركت',
    new Date().toLocaleDateString('ar-EG-u-nu-latn'),
    'الطلبات: ' + today.length,
    'الإجمالي: ' + money(revenue(today)) + ' ج.م',
    'متوسط الطلب: ' + (today.length ? money(revenue(today) / today.length) : '0') + ' ج.م',
    '',
    'اللي اتباع:'];
  top.forEach((t) => lines.push('• ' + t.name + ' × ' + t.qty));
  lines.push('', 'خلص من المخزن: ' + (out.length ? out.map((p) => p.name).join('، ') : 'مفيش'));
  copyText(lines.join('\n'), 'اتنسخ تقفيل اليوم');
});

/* ---------------- العملاء ---------------- */
function renderCustomers() {
  const box = $('#customers-list');
  if (!box) return;
  const map = {};
  S.orders.forEach((o) => {
    const ph = (o.customer && o.customer.phone) || '—';
    const e = map[ph] = map[ph] || { phone: ph, name: (o.customer && o.customer.name) || '', orders: 0, total: 0, last: null };
    e.orders += 1;
    if ((o.status || 'new') !== 'canceled') e.total += num(o.total);
    const t = orderTime(o);
    if (t && (!e.last || t > e.last)) { e.last = t; e.name = (o.customer && o.customer.name) || e.name; }
  });
  let rows = Object.values(map).sort((a, b) => b.total - a.total);
  if (S.search) rows = rows.filter((c) => (c.name + ' ' + c.phone).toLowerCase().includes(S.search));
  const note = $('#customers-note');
  if (note) note.textContent = rows.length ? rows.length + ' عميل · مرتّبين بالمصروف' : '';
  if (!rows.length) { box.innerHTML = '<p class="empty">مفيش عملاء لسه — أول طلب بيفتح ملف برقم الموبايل.</p>'; return; }
  box.innerHTML = rows.map((c) => `<div class="cust-row">
    <div class="cust-main"><b>${esc(c.name || 'بدون اسم')}</b>
      <span class="cust-phone" dir="ltr">${esc(c.phone)} <button data-copy="${esc(c.phone)}">انسخ</button></span></div>
    <div class="cust-num"><b>${c.orders}</b><span>طلب</span></div>
    <div class="cust-num"><b>${money(c.total)} ج.م</b><span>إجمالي</span></div>
    <div class="cust-num"><b>${c.last ? new Date(c.last).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' }) : '—'}</b><span>آخر طلب</span></div>
  </div>`).join('');
  box.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copy, 'اتنسخ الرقم')));
}

/* ---------------- العروض ---------------- */
function renderOffers() {
  const box = $('#offer-products');
  if (box) {
    let list = S.products;
    if (S.search) list = list.filter((p) => p.name.toLowerCase().includes(S.search));
    box.innerHTML = list.length ? list.map((p) => {
      const o = p.offer || {};
      return `<div class="offer-row" data-id="${p.id}">
        <div class="offer-main"><img src="${esc(p.img)}" alt=""><div><b>${esc(p.name)}</b><span>${money(p.price)} ج.م · ${esc(CATS[p.cat] || '')}</span></div></div>
        <div class="offer-ctl">
          <select data-offer-type="${p.id}">
            <option value=""${!o.type ? ' selected' : ''}>مفيش</option>
            <option value="percent"${o.type === 'percent' ? ' selected' : ''}>نسبة %</option>
            <option value="fixed"${o.type === 'fixed' ? ' selected' : ''}>مبلغ ج.م</option>
          </select>
          <input data-offer-val="${p.id}" type="number" min="0" step="0.5" dir="ltr" value="${o.value ? num(o.value) : ''}" placeholder="0">
        </div>
        <button class="btn-outline btn-sm" data-offer-save="${p.id}">حفظ</button>
      </div>`;
    }).join('') : '<p class="empty">مفيش منتجات.</p>';

    box.querySelectorAll('[data-offer-save]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.offerSave;
      const type = box.querySelector('[data-offer-type="' + id + '"]').value;
      const value = num(box.querySelector('[data-offer-val="' + id + '"]').value);
      try {
        await setDoc(doc(db, 'products', id), { offer: type && value > 0 ? { type, value } : null }, { merge: true });
        toast(type && value > 0 ? 'اتحفظ الخصم' : 'اتشال الخصم');
      } catch (e) { toast('مش قادر أحفظ: ' + (e.code || e.message)); }
    }));
  }

  const pl = $('#promo-list');
  if (!pl) return;
  const now = Date.now();
  if (!S.promos.length) { pl.innerHTML = '<p class="empty">مفيش أكواد خصم. اعمل كود وحدد له بداية ونهاية.</p>'; return; }
  pl.innerHTML = S.promos.map((p) => {
    const from = p.startsAt && p.startsAt.toDate ? p.startsAt.toDate() : null;
    const to = p.endsAt && p.endsAt.toDate ? p.endsAt.toDate() : null;
    const on = p.active !== false && from && to && now >= from.getTime() && now <= to.getTime();
    const dstr = (d) => d ? d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' }) : '—';
    return `<div class="promo-row" data-code="${esc(p.id)}">
      <div><div class="promo-code" dir="ltr">${esc(p.id)} <span class="${on ? 'on-pill' : 'off-pill'}">${on ? 'شغّال' : (p.active === false ? 'مقفول' : 'بره المدة')}</span></div>
        <div class="promo-meta">${p.type === 'percent' ? money(p.value) + '%' : money(p.value) + ' ج.م'} · من ${dstr(from)} إلى ${dstr(to)}${p.minSubtotal ? ' · أقل طلب ' + money(p.minSubtotal) + ' ج.م' : ''}</div></div>
      <button class="btn-quiet" data-promo-toggle="${esc(p.id)}">${p.active === false ? 'شغّله' : 'اقفله'}</button>
      <button class="btn-outline btn-sm" data-promo-edit="${esc(p.id)}">تعديل</button>
      <button class="btn-ghost btn-sm" data-promo-del="${esc(p.id)}">حذف</button>
    </div>`;
  }).join('');

  pl.querySelectorAll('[data-promo-toggle]').forEach((b) => b.addEventListener('click', async () => {
    const p = S.promos.find((x) => x.id === b.dataset.promoToggle);
    await setDoc(doc(db, 'promos', p.id), { active: p.active === false }, { merge: true });
    toast(p.active === false ? 'الكود شغّال' : 'الكود مقفول');
  }));
  pl.querySelectorAll('[data-promo-edit]').forEach((b) => b.addEventListener('click', () => openPromo(S.promos.find((x) => x.id === b.dataset.promoEdit))));
  pl.querySelectorAll('[data-promo-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('تحذف الكود ' + b.dataset.promoDel + '؟')) return;
    await deleteDoc(doc(db, 'promos', b.dataset.promoDel));
    toast('اتحذف');
  }));
}

let promoEditing = null;
function isoDate(d) { return d ? new Date(d).toISOString().slice(0, 10) : ''; }
function openPromo(p) {
  promoEditing = p ? p.id : null;
  $('#pr-title').textContent = p ? 'تعديل كود ' + p.id : 'كود خصم جديد';
  $('#pr-code').value = p ? p.id : '';
  $('#pr-code').disabled = !!p;
  $('#pr-type').value = p ? (p.type || 'percent') : 'percent';
  $('#pr-val').value = p ? num(p.value) : '';
  $('#pr-min').value = p && p.minSubtotal ? num(p.minSubtotal) : '';
  $('#pr-from').value = p && p.startsAt && p.startsAt.toDate ? isoDate(p.startsAt.toDate()) : isoDate(new Date());
  $('#pr-to').value = p && p.endsAt && p.endsAt.toDate ? isoDate(p.endsAt.toDate()) : isoDate(Date.now() + 14 * 86400000);
  $('#pr-active').checked = !p || p.active !== false;
  $('#pr-err').hidden = true;
  $('#promo-modal').hidden = false;
}
$('#new-promo').addEventListener('click', () => openPromo(null));
$('#pr-close').addEventListener('click', () => { $('#promo-modal').hidden = true; });
$('#pr-cancel').addEventListener('click', () => { $('#promo-modal').hidden = true; });

$('#promo-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = ($('#pr-code').value || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const val = num($('#pr-val').value);
  const from = $('#pr-from').value, to = $('#pr-to').value;
  const err = $('#pr-err');
  if (code.length < 3) { err.textContent = 'الكود لازم 3 حروف أو أرقام على الأقل.'; err.hidden = false; return; }
  if (!(val > 0)) { err.textContent = 'اكتب قيمة الخصم.'; err.hidden = false; return; }
  if (!from || !to) { err.textContent = 'حدد تاريخ البداية والنهاية.'; err.hidden = false; return; }
  const data = {
    code, type: $('#pr-type').value, value: val,
    minSubtotal: num($('#pr-min').value) || 0,
    startsAt: new Date(from + 'T00:00:00'),
    endsAt: new Date(to + 'T23:59:59'),
    active: $('#pr-active').checked
  };
  try {
    await setDoc(doc(db, 'promos', code), data);
    toast('اتحفظ الكود ' + code);
    $('#promo-modal').hidden = true;
  } catch (ex) { err.textContent = 'مش قادر أحفظ: ' + (ex.code || ex.message); err.hidden = false; }
});

/* ---------------- التوصيل ---------------- */
let deliverySig = '';
function renderDelivery() {
  const f = $('#delivery-form');
  if (!f) return;
  const st = S.settings || {};
  const slots = (Array.isArray(st.slots) && st.slots.length) ? st.slots : [
    { id: 'today-pm', label: 'النهاردة', time: '6 – 9 م', capacity: 12 },
    { id: 'tomorrow-am', label: 'بكرة الصبح', time: '9 ص – 12 م', capacity: 12 }
  ];
  const areas = (Array.isArray(st.areas) && st.areas.length) ? st.areas : [{ name: 'العريش', fee: 15 }];
  const sig = JSON.stringify({ s: slots, a: areas, fee: st.deliveryFee, free: st.freeOver });

  /* متكتبش فوق اللي المسؤول بيكتبه دلوقتي */
  const editing = document.activeElement && f.contains(document.activeElement);
  if (sig === deliverySig || editing) return;
  deliverySig = sig;

  $('#st-fee').value = st.deliveryFee != null ? st.deliveryFee : 15;
  $('#st-free').value = st.freeOver != null ? st.freeOver : 300;
  $('#slot-rows').innerHTML = slots.map((s) => slotRow(s)).join('');
  $('#area-rows').innerHTML = areas.map((a) => areaRow(a)).join('');
  bindDel('#slot-rows'); bindDel('#area-rows');
}
function slotRow(s) {
  return `<div class="edit-row" data-id="${esc(s.id || '')}">
    <input class="slot-label" value="${esc(s.label || '')}" placeholder="النهاردة" aria-label="اسم الميعاد">
    <input class="slot-time" value="${esc(s.time || '')}" placeholder="6 – 9 م" aria-label="وقت الميعاد">
    <input class="slot-cap" type="number" min="0" step="1" value="${s.capacity != null ? s.capacity : ''}" placeholder="سعة" aria-label="السعة" dir="ltr">
    <button type="button" class="del" aria-label="حذف">✕</button>
  </div>`;
}
function areaRow(a) {
  return `<div class="edit-row area-row">
    <input class="area-name" value="${esc(a.name || '')}" placeholder="اسم المنطقة" aria-label="المنطقة">
    <input class="area-fee" type="number" min="0" step="0.5" value="${a.fee != null ? a.fee : ''}" placeholder="سعر" aria-label="سعر التوصيل" dir="ltr">
    <button type="button" class="del" aria-label="حذف">✕</button>
  </div>`;
}
$('#slot-add').addEventListener('click', () => {
  $('#slot-rows').insertAdjacentHTML('beforeend', slotRow({}));
  bindDel('#slot-rows');
});
$('#area-add').addEventListener('click', () => {
  $('#area-rows').insertAdjacentHTML('beforeend', areaRow({}));
  bindDel('#area-rows');
});
function bindDel(sel) {
  $$(sel + ' .del').forEach((b) => { b.onclick = () => b.closest('.edit-row').remove(); });
}
bindDel('#slot-rows'); bindDel('#area-rows');

$('#delivery-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const slots = $$('#slot-rows .edit-row').map((r, i) => ({
    id: r.dataset.id || ('slot-' + (i + 1)),
    label: r.querySelector('.slot-label').value.trim(),
    time: r.querySelector('.slot-time').value.trim(),
    capacity: Math.max(0, Math.round(num(r.querySelector('.slot-cap').value)))
  })).filter((s) => s.label);
  const areas = $$('#area-rows .edit-row').map((r) => ({
    name: r.querySelector('.area-name').value.trim(),
    fee: num(r.querySelector('.area-fee').value)
  })).filter((a) => a.name);
  const err = $('#delivery-err');
  if (!slots.length) { err.textContent = 'لازم ميعاد توصيل واحد على الأقل.'; err.hidden = false; return; }
  if (!areas.length) { err.textContent = 'لازم منطقة توصيل واحدة على الأقل.'; err.hidden = false; return; }
  try {
    await setDoc(doc(db, 'settings', 'site'), {
      deliveryFee: num($('#st-fee').value),
      freeOver: num($('#st-free').value),
      slots, areas
    }, { merge: true });
    /* سعة كل ميعاد بتتكتب في مستند لوحده عشان قواعد Firestore تقراها */
    for (const s of slots) {
      await setDoc(doc(db, 'slots', s.id), { id: s.id, label: s.label, time: s.time, capacity: s.capacity }, { merge: true });
    }
    toast('اتحفظت إعدادات التوصيل');
    $('#delivery-saved').textContent = 'آخر حفظ: ' + new Date().toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
  } catch (ex) { err.textContent = 'مش قادر أحفظ: ' + (ex.code || ex.message); err.hidden = false; }
});

/* ---------------- محرر المنتج ---------------- */
let editingId = null;
function openModal(p) {
  editingId = p ? p.id : null;
  $('#pm-title').textContent = p ? 'تعديل منتج' : 'منتج جديد';
  $('#pm-name').value = p ? p.name : '';
  $('#pm-cat').value = p ? p.cat : 'fresh';
  $('#pm-price').value = p ? p.price : '';
  $('#pm-unit').value = p ? p.unit || '' : '';
  $('#pm-stock').value = p && typeof p.stock === 'number' ? p.stock : '';
  $('#pm-low').value = p && typeof p.lowStock === 'number' ? p.lowStock : '';
  $('#pm-offer-type').value = p && p.offer ? p.offer.type : '';
  $('#pm-offer-val').value = p && p.offer ? num(p.offer.value) : '';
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
$('#new-product').addEventListener('click', () => { setTab('products'); openModal(null); });

$('#product-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#pm-err');
  const name = $('#pm-name').value.trim();
  const price = parseFloat($('#pm-price').value);
  const offerType = $('#pm-offer-type').value;
  const offerVal = num($('#pm-offer-val').value);
  const img = $('#pm-img').value.trim() || 'img/tomatoes.jpg';
  if (name.length < 2) { err.textContent = 'اكتب اسم المنتج.'; err.hidden = false; return; }
  if (!(price > 0)) { err.textContent = 'السعر لازم يكون رقم أكبر من صفر.'; err.hidden = false; return; }
  if (offerType === 'percent' && offerVal >= 100) { err.textContent = 'نسبة الخصم لازم تكون أقل من 100%.'; err.hidden = false; return; }
  if (offerType === 'fixed' && offerVal >= price) { err.textContent = 'الخصم لازم يكون أقل من السعر.'; err.hidden = false; return; }

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  const id = editingId || ('p-' + (slug || 'item') + '-' + Date.now().toString(36).slice(-4));
  const prev = S.products.find((x) => x.id === id) || {};
  const data = {
    id, name, cat: $('#pm-cat').value, price,
    unit: $('#pm-unit').value.trim(),
    img, badge: $('#pm-badge').value.trim() || null,
    desc: $('#pm-desc').value.trim(),
    order: prev.order || S.products.length,
    stock: Math.max(0, Math.round(num($('#pm-stock').value))),
    lowStock: Math.max(0, Math.round(num($('#pm-low').value) || 5)),
    offer: offerType && offerVal > 0 ? { type: offerType, value: offerVal } : null
  };
  const btn = $('#pm-save');
  btn.disabled = true;
  try {
    await setDoc(doc(db, 'products', id), data, { merge: true });
    toast(editingId ? 'اتحفظ التعديل' : 'اتضاف المنتج');
    closeModal();
  } catch (ex) {
    err.textContent = 'مش قادر أحفظ: ' + (ex.code || ex.message);
    err.hidden = false;
  } finally {
    btn.disabled = false;
  }
});

/* ---------------- الوضع الليلي بمسحة دائرية ---------------- */
const root = document.documentElement;
try { if (localStorage.getItem('adm_theme') === 'dark') root.dataset.theme = 'dark'; } catch (e) {}

$('#theme-toggle')?.addEventListener('click', (ev) => {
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
    $('#adm-search')?.focus();
  }
});
