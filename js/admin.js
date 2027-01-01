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
    $('#orders-count').textContent = rows.length;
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

  const id = editingId || (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'p') + '-' + Date.now().toString(36).slice(-4);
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
