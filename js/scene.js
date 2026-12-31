/* ==========================================================================
   scene.js — عنصر واحد ثلاثي الأبعاد بيعيش مع الصفحة كلها (three.js)
   ========================================================================== */

(function () {
  'use strict';

  var host = document.getElementById('stage');
  if (!host) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || window.innerWidth < 640) { document.body.classList.add('no-3d'); return; }

  var THREE_URL = new URL('js/vendor/three.module.js', document.baseURI).href;

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }

  function coverDraw(g, img, x, y, w, h) {
    var ir = img.width / img.height, tr = w / h, sw, sh, sx, sy;
    if (ir > tr) { sh = img.height; sw = sh * tr; sx = (img.width - sw) / 2; sy = 0; }
    else { sw = img.width; sh = sw / tr; sx = 0; sy = (img.height - sh) / 2; }
    g.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }

  function tileTexture(THREE, src, size) {
    return new Promise(function (resolve) {
      var c = document.createElement('canvas');
      c.width = c.height = size;
      var g = c.getContext('2d');
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        g.clearRect(0, 0, size, size);
        g.save();
        roundRect(g, 0, 0, size, size, size * 0.12);
        g.clip();
        g.fillStyle = '#0B2A21';
        g.fillRect(0, 0, size, size);
        coverDraw(g, img, 0, 0, size, size);
        g.restore();
        g.save();
        g.strokeStyle = 'rgba(233,196,106,0.5)';
        g.lineWidth = size * 0.012;
        roundRect(g, g.lineWidth / 2, g.lineWidth / 2, size - g.lineWidth, size - g.lineWidth, size * 0.115);
        g.stroke();
        g.restore();
        var tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 2;
        resolve(tex);
      };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  (async function () {
    var THREE;
    try { THREE = await import(THREE_URL); } catch (e) { document.body.classList.add('no-3d'); return; }

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: host, antialias: false, alpha: true, powerPreference: 'low-power' });
    } catch (e) { document.body.classList.add('no-3d'); return; }
    if (!renderer || !renderer.getContext()) { document.body.classList.add('no-3d'); return; }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    camera.position.set(0, 0, 10);

    var group = new THREE.Group();
    scene.add(group);

    /* حلقة ذهبية بتمثل رفّ السوق */
    var ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.0, 0.016, 8, 96, Math.PI * 1.25),
      new THREE.MeshBasicMaterial({ color: 0xE9C46A, transparent: true, opacity: 0.55 })
    );
    ring.rotation.x = Math.PI / 2.35;
    ring.rotation.z = -0.12;
    group.add(ring);

    var ids = ['milk', 'tomatoes', 'dates', 'rice-5', 'oil-1', 'cheese', 'water', 'chips', 'eggs', 'tea'];
    var items = ids.map(function (id) { return productById(id); }).filter(Boolean);
    var geo = new THREE.PlaneGeometry(1.34, 1.34);
    var textures = await Promise.all(items.map(function (p) { return tileTexture(THREE, p.img, 320); }));

    var tiles = [];
    items.forEach(function (p, i) {
      if (!textures[i]) return;
      var mat = new THREE.MeshBasicMaterial({ map: textures[i], transparent: true, depthWrite: false, side: THREE.DoubleSide });
      var m = new THREE.Mesh(geo, mat);
      m.userData = { i: i, n: items.length, phase: i * 0.7 };
      group.add(m);
      tiles.push(m);
    });

    /* تشكيلات المشهد لكل قسم */
    var FORMS = {
      0: { radius: 2.75, ySpan: 0.85, tilt: 0.0, spin: 0.10, scale: 1.0, ring: 0.55, side: -2.35 },
      1: { radius: 3.25, ySpan: 1.45, tilt: 0.22, spin: 0.18, scale: 1.05, ring: 0.30, side: -3.1 },
      2: { radius: 3.6, ySpan: 0.2, tilt: 0.55, spin: 0.05, scale: 1.15, ring: 0.18, side: 0 },
      3: { radius: 1.55, ySpan: 1.6, tilt: 0.9, spin: 0.22, scale: 0.72, ring: 0.10, side: 2.9 },
      4: { radius: 2.2, ySpan: 0.4, tilt: 0.2, spin: 0.06, scale: 0.6, ring: 0.0, side: 2.6 },
      5: { radius: 2.2, ySpan: 0.4, tilt: 0.2, spin: 0.04, scale: 0.5, ring: 0.0, side: 0 }
    };

    var state = { act: 0, radius: 2.75, ySpan: 0.85, tilt: 0, spin: 0.1, scale: 1, ring: 0.55, side: -2.35 };
    var spin = 0;
    var pointer = { x: 0, y: 0 };
    var visible = true;
    var isMobile = function () { return window.innerWidth < 861; };

    function layout() {
      var w = window.innerWidth, h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.z = isMobile() ? 14.5 : 10;
      camera.updateProjectionMatrix();
      group.position.x = isMobile() ? 0 : state.side;
      group.position.y = isMobile() ? -4.3 : 0.15;
    }

    window.addEventListener('nour:scroll', function (e) {
      var a = e.detail.act;
      state.act = a;
      var f = FORMS[a] || FORMS[0];
      state.radius = f.radius; state.ySpan = f.ySpan; state.tilt = f.tilt;
      state.spin = f.spin; state.scale = f.scale; state.ring = f.ring; state.side = f.side;
    }, { passive: true });

    window.addEventListener('pointermove', function (e) {
      pointer.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.y = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });

    document.addEventListener('visibilitychange', function () {
      visible = !document.hidden;
      if (visible) requestAnimationFrame(loop);
    });

    var last = performance.now();
    function loop(now) {
      if (!visible) return;
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      spin += dt * (0.16 + state.spin);
      var ease = 1 - Math.pow(0.001, dt * 1.6);

      var cur = group.userData;
      cur.radius = (cur.radius === undefined ? state.radius : cur.radius + (state.radius - cur.radius) * ease);
      cur.ySpan = (cur.ySpan === undefined ? state.ySpan : cur.ySpan + (state.ySpan - cur.ySpan) * ease);
      cur.tilt = (cur.tilt === undefined ? state.tilt : cur.tilt + (state.tilt - cur.tilt) * ease);
      cur.scale = (cur.scale === undefined ? state.scale : cur.scale + (state.scale - cur.scale) * ease);
      cur.ring = (cur.ring === undefined ? state.ring : cur.ring + (state.ring - cur.ring) * ease);
      cur.side = (cur.side === undefined ? state.side : cur.side + (state.side - cur.side) * ease);

      /* ترتيب مقصود: قطعة وسطى كبيرة في المقدمة، وجناحين بيرجعوا لورا وبيصغروا */
      var n = tiles.length;
      tiles.forEach(function (m) {
        var i = m.userData.i;
        var t = (n > 1 ? (i / (n - 1)) - 0.5 : 0);            /* -0.5 .. 0.5 */
        var at = Math.abs(t);
        var a = t * 2.35 + spin * 0.05;
        var R = 2.0 + at * 3.0;
        m.position.x = Math.sin(a) * R;
        m.position.z = -at * 1.5 - Math.cos(a) * 0.4;
        m.position.y = -at * cur.ySpan * 1.15 + (0.5 - at) * cur.ySpan * 0.4;
        m.rotation.y = -a * 0.42;
        m.rotation.x = cur.tilt * 0.6;
        var depth = 1.16 - at * 0.5;                          /* الوسط أكبر */
        m.scale.setScalar(cur.scale * depth);
        m.renderOrder = Math.round((1 - at) * 100);
        m.material.opacity = state.act >= 4 ? Math.max(0, 1 - (state.act - 3) * 0.6) : 1;
      });

      ring.rotation.z = -0.12 + spin * 0.06;
      ring.scale.setScalar(Math.max(0.001, cur.scale));
      ring.material.opacity = cur.ring;

      group.position.x = (isMobile() ? 0 : cur.side) + pointer.x * 0.25;
      group.position.y = (isMobile() ? -1.1 : 0.15) - pointer.y * 0.18;
      group.rotation.z = cur.tilt * 0.18;

      renderer.render(scene, camera);
      requestAnimationFrame(loop);
    }

    layout();
    window.addEventListener('resize', layout);
    requestAnimationFrame(loop);
  })();
})();
