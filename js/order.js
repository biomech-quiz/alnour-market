/* ==========================================================================
   order.js — صفحة تأكيد الطلب
   ========================================================================== */
(function () {
  'use strict';

  var no = new URLSearchParams(location.search).get('no') || '';
  var order = no ? NOUR_ORDERS.get(no) : null;

  if (!order) {
    document.getElementById('ok-empty').hidden = false;
    return;
  }

  document.getElementById('ok-card').hidden = false;
  document.getElementById('ok-no').textContent = order.no;

  var when = new Date(order.at);
  var dateTxt = when.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
  document.getElementById('ok-eta').textContent =
    'التوصيل ' + order.slot.label + ' · الدفع عند الاستلام';

  document.getElementById('ok-details').innerHTML = '' +
    '<div><span>الاسم</span><b>' + order.customer.name + '</b></div>' +
    '<div><span>الموبايل</span><b dir="ltr" style="display:block;text-align:right">' + order.customer.phone + '</b></div>' +
    '<div><span>العنوان</span><b>' + order.customer.area + ' — ' + order.customer.address + '</b></div>' +
    '<div><span>وقت الطلب</span><b>' + dateTxt + ' · ' + when.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) + '</b></div>' +
    (order.customer.notes ? '<div style="grid-column:1/-1"><span>ملاحظات</span><b>' + order.customer.notes + '</b></div>' : '');

  if (order.sync === 'local') {
    var d = document.querySelector('.co-demo');
    if (d) d.querySelector('span').textContent = 'الطلب ده تجريبي ومحفوظ على الجهاز ده بس (الشبكة قصرت وقت الإرسال).';
  }

  var count = order.items.reduce(function (s, i) { return s + i.qty; }, 0);
  document.getElementById('ok-count').textContent = count + ' منتج';

  document.getElementById('ok-items').innerHTML = order.items.map(function (i) {
    return '<div class="co-item">' +
      '<img src="' + i.img + '" alt="" loading="lazy">' +
      '<div><div class="ci-name">' + i.name + '</div>' +
      '<div class="ci-meta">' + i.qty + ' × ' + money(i.price) + ' ' + order.currency + '</div></div>' +
      '<div class="ci-sum">' + money(i.qty * i.price) + ' ' + order.currency + '</div></div>';
  }).join('');

  document.getElementById('ok-totals').innerHTML = '' +
    '<div><span>الإجمالي الفرعي</span><b>' + money(order.subtotal) + ' ' + order.currency + '</b></div>' +
    '<div><span>التوصيل</span><b>' + (order.fee === 0 ? 'مجاني' : money(order.fee) + ' ' + order.currency) + '</b></div>' +
    '<div class="grand"><span>الإجمالي</span><span>' + money(order.total) + ' ' + order.currency + '</span></div>';
})();
