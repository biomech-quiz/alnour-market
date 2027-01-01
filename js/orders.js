/* ==========================================================================
   orders.js — تخزين الطلبات على الجهاز (نسخة الديمو)
   كل الطلبات في مكان واحد، وده اللي بيتبدل بـ Firestore لما يبقى فيه باك إند.
   ========================================================================== */
(function () {
  'use strict';

  var KEY = 'nour_orders_v1';
  var SEQ = 'nour_order_seq_v1';

  function readAll() {
    try {
      var a = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }

  function writeAll(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(-30))); } catch (e) {}
  }

  /* رقم الطلب لازم يبقى فريد لكل العملاء، مش لكل متصفح:
     العدّاد المحلي كان بيخلي أول طلب عند كل زبون 001.
     بقى الوقت (ساعة/دقيقة/ثانية) + خانة من المللي ثانية. */
  function nextNo() {
    var seq = parseInt(localStorage.getItem(SEQ) || '0', 10) + 1;
    try { localStorage.setItem(SEQ, String(seq)); } catch (e) {}
    var d = new Date();
    var y = String(d.getFullYear()).slice(2);
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    var hh = ('0' + d.getHours()).slice(-2);
    var mi = ('0' + d.getMinutes()).slice(-2);
    var ss = ('0' + d.getSeconds()).slice(-2);
    var ms = String(d.getMilliseconds()).slice(0, 1);
    return 'NM-' + y + m + day + '-' + hh + mi + ss + ms;
  }

  function save(order) {
    var list = readAll();
    list.push(order);
    writeAll(list);
    return order;
  }

  function update(order) {
    var list = readAll();
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i] && list[i].no === order.no) { list[i] = order; writeAll(list); return order; }
    }
    return save(order);
  }

  function get(no) {
    var list = readAll();
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i] && list[i].no === no) return list[i];
    }
    return null;
  }

  window.NOUR_ORDERS = { readAll: readAll, save: save, update: update, get: get, nextNo: nextNo };
})();
