// Startseite: die zwei Bänder im Einstieg, die Bühne (Bänder werden beim Scrollen zum Zopf), Matching und Aufgaben.
// Gezeichnet wird nur, wenn sich beim Scrollen oder an der Größe etwas ändert.
(function () {
  'use strict';
  var root = document.documentElement, calm = root.classList.contains('calm');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var englisch = function () { return root.lang === 'en'; };
  var L = function (p) { return p[englisch() ? 1 : 0]; };

  // ---------- Einstieg ----------
  var svg = $('.xs-kreuz'), zug = { a: 0, b: 0 };
  var BAND = {
    a: [['Ich hab da eine Idee', 'I’ve got an idea'], ['Ich hab einen Prototyp', 'I’ve got a prototype'], ['Ich hab abends Zeit', 'I’ve got free evenings'], ['Ich hab schon Kunden', 'I’ve already got customers']],
    b: [['Ich kann das bauen', 'I can build that'], ['Ich kann das gestalten', 'I can design that'], ['Ich kann das verkaufen', 'I can sell that'], ['Ich kann das erklären', 'I can explain that']]
  };
  // Unterseiten mit festem Text auf den Bändern (unterstuetzen.html)
  if (svg && svg.dataset.a) BAND = { a: [[svg.dataset.a, svg.dataset.aEn]], b: [[svg.dataset.b, svg.dataset.bEn]] };
  function beschriften() {
    ['a', 'b'].forEach(function (k) { $('.xk-t' + k + ' textPath', svg).textContent = L(BAND[k][zug[k]]); });
  }
  function kreuz() {
    var w = svg.clientWidth, h = svg.clientHeight, hoch = w < 700;
    if (!w || !h) return;
    var b = hoch ? 58 : Math.max(76, Math.min(150, w * .082));
    var o = b * .5 + (hoch ? 24 : 20), u = h - b * .5 - (hoch ? 84 : h * .1);
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.style.setProperty('--xk-b', b);
    svg.style.setProperty('--xk-s', (hoch ? Math.min(24, w * .046) : b * .4) + 'px');
    var weg = function (von, bis) { return 'M' + -b + ' ' + von + 'C' + w * (hoch ? .96 : .42) + ' ' + von + ' ' + w * (hoch ? .7 : .58) + ' ' + bis + ' ' + (w + b) + ' ' + bis; };
    $('.xk-a', svg).setAttribute('d', weg(o, u));
    $('.xk-b', svg).setAttribute('d', weg(u, o));
    $('.xk-l', svg).setAttribute('d', weg(u, o));
    // Handy: Die Bänder kreuzen sich weiter rechts, beide Texte beginnen am linken Rand
    $('.xk-ta textPath', svg).setAttribute('startOffset', hoch ? (b + 20) / (w + 2 * b + 60) : '25%');
    $('.xk-tb textPath', svg).setAttribute('startOffset', hoch ? (b + 20) / (w + 2 * b + 60) : '75%');
    $$('textPath', svg).forEach(function (t) { t.setAttribute('text-anchor', hoch ? 'start' : 'middle'); });
    $$('path', svg).forEach(function (p) { p.setAttribute('pathLength', '1'); });
  }
  function wechsel(k) {
    var t = $('.xk-t' + k, svg);
    zug[k] = (zug[k] + 1) % BAND[k].length;
    t.classList.add('is-weg');
    setTimeout(function () { beschriften(); t.classList.remove('is-weg'); }, calm ? 0 : 320);
  }
  if (svg) {
    kreuz(); beschriften();
    requestAnimationFrame(function () { requestAnimationFrame(function () { svg.classList.add('is-da'); }); });
    $$('[data-band]').forEach(function (b) { b.addEventListener('click', function () { wechsel(b.dataset.band); }); });
  }

  // ---------- Bühne ----------
  var weg = $('.xs-weg'), cv = weg && $('canvas', weg), ctx = cv && cv.getContext('2d');
  var texte = weg ? $$('.xs-weg__texte > div', weg) : [];
  var NAMEN = [['Mira, Design', 'Mira, design'], ['Jonas, Code', 'Jonas, code']];
  var N = 5, B = 0, H = 0, dpr = 1, farben = [], grund = '#000', schrift = [], stufe = -1, letzte = -1;
  var glatt = function (a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  // Länge des Weges in Bildschirmbreiten (am Handy in größeren Schritten, damit die Kreuzungen nicht drängeln)
  var FREI = [-.62, .62, 2.3, 2.3, 3.2], EIN = [1.0, 1.0, 2.75, 3.0, 4.15];
  var TEMPO = 3.3;
  function lage(i, u) {       // Höhe des Bandes i an der Stelle u (Einheit: Schrittweite), -1..1 = Zopf
    var th = u * TEMPO + 1.83 + [0, Math.PI + .63 * glatt(2, 3.2, u), 1.26, 2.51, 5.03][i];
    var zopf = Math.sin(th) * (1 - .12 * glatt(3.8, 4.8, u));
    var s = glatt(EIN[i] - .75, EIN[i] + .25, u);
    return FREI[i] * (1 - s) + zopf * s;
  }
  var dicke = function (u) { return 1 - .42 * glatt(2.3, 3.4, u); };

  function farbenLesen() {
    var s = getComputedStyle(root), f = function (n) { return s.getPropertyValue(n).trim(); };
    farben = [f('--xy-band-1'), f('--xy-band-2'), f('--xy-band-3'), f('--xy-band-4'), f('--xy-band-5')];
    schrift = [f('--xy-band-1-t'), f('--xy-band-2-t'), f('--xy-band-2-t'), f('--xy-band-2-t'), f('--xy-band-2-t')];
    grund = getComputedStyle(document.body).backgroundColor;
    letzte = -1;
  }
  function groesse() {
    B = cv.clientWidth; H = cv.clientHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = B * dpr; cv.height = H * dpr; letzte = -1;
  }
  function zeichnen(p) {
    var E = Math.max(B * .82, 560), eng = B < 700;
    var mitte = calm ? H * .5 : H * (eng ? .72 : .68), hub = Math.min(calm ? H * .32 : H * .2, 190), dick = Math.min(eng ? 54 : 104, H * .13);
    var u0 = calm ? 2.6 : -.25 + p * 4.55 * 1;            // linker Rand des Ausschnitts
    var U = B / E, px = function (u) { return (u - u0) * E; }, py = function (i, u) { return mitte + lage(i, u) * hub; };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, B, H);
    ctx.lineJoin = 'round';
    var schritt = 9 / E, von = u0 - .12, bis = u0 + U + .12;
    function form(i, a, b, extra) {   // Band als Fläche, die Dicke ändert sich unterwegs
      var oben = [], unten = [];
      for (var u = a; ; u += schritt) {
        if (u > b) u = b;
        var x = px(u), y = py(i, u), n = Math.atan2(py(i, u + .003) - py(i, u - .003), .006 * E), h = (dick * dicke(u) + extra) / 2;
        oben.push(x + Math.sin(n) * h, y - Math.cos(n) * h); unten.push(x - Math.sin(n) * h, y + Math.cos(n) * h);
        if (u >= b) break;
      }
      ctx.beginPath(); ctx.moveTo(oben[0], oben[1]);
      for (var k = 2; k < oben.length; k += 2) ctx.lineTo(oben[k], oben[k + 1]);
      for (k = unten.length - 2; k >= 0; k -= 2) ctx.lineTo(unten[k], unten[k + 1]);
      ctx.closePath();
    }
    function zug(i, a, b, extra, farbe) { form(i, a, b, extra); ctx.fillStyle = farbe; ctx.fill(); }
    // Namen auf den Bändern, solange jeder noch für sich läuft
    var gr = dick * .4;
    ctx.font = '620 ' + gr + 'px Archivo, Manrope, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    function name(i) {
      if (i > 1) return;
      var wort = L(NAMEN[i]), x = eng ? .1 : .12;
      if (x < von - 1) return;
      for (var c = 0; c < wort.length; c++) {
        var br = ctx.measureText(wort[c]).width * 1.02, uu = x + br / 2 / E;
        x += br / E;
        if (uu < von || uu > bis) continue;
        ctx.save(); ctx.translate(px(uu), py(i, uu) + gr * .04);
        ctx.rotate(Math.atan2(py(i, uu + .004) - py(i, uu - .004), .008 * E));
        ctx.fillStyle = schrift[i]; ctx.fillText(wort[c], 0, 0); ctx.restore();
      }
    }
    for (var i = N - 1; i >= 0; i--) { zug(i, von, bis, 0, farben[i]); name(i); }
    // Kreuzungen: das obere Band noch einmal darüber, mit schmaler Lücke, so weit sich die beiden überlappen.
    // Abwechselnd oben und unten wie im geflochtenen Zopf.
    var luecke = eng ? 12 : 18, kreuze = [];
    for (var a = 0; a < N; a++) for (var b = a + 1; b < N; b++) {
      var d0 = null, start = Math.floor((von - .4) / .02) * .02;
      for (var u = start; u < bis + .4; u += .02) {
        var d = lage(a, u) - lage(b, u);
        if (d0 !== null && d0 * d < 0) kreuze.push([u - .02 * Math.abs(d) / Math.abs(d - d0), a, b, d > d0]);
        d0 = d;
      }
    }
    kreuze.sort(function (x, y) { return x[0] - y[0]; });
    kreuze.forEach(function (k) {
      var u = k[0], rang = Math.round((lage(k[1], u) + 1) * 2);
      var steigt = k[3] ? k[2] : k[1], faellt = k[3] ? k[1] : k[2], o = rang % 2 ? steigt : faellt, w = o === k[1] ? k[2] : k[1];
      function rand(dir) {
        var v = u;
        for (var s = 0; s < 40; s++) {
          v += dir * .012;
          var m = (py(o, v + .004) - py(o, v - .004)) / (.008 * E), m2 = (py(w, v + .004) - py(w, v - .004)) / (.008 * E);
          if (Math.abs(py(o, v) - py(w, v)) > (dick * dicke(v) / 2 + luecke) * Math.sqrt(1 + m * m) + dick * dicke(v) / 2 * Math.sqrt(1 + m2 * m2)) break;
        }
        return v;
      }
      var l = rand(-1), re = rand(1);
      ctx.save(); form(w, l - .05, re + .05, 1.5); ctx.clip();   // nur dort, wo das untere Band liegt
      zug(o, l - .05, re + .05, luecke * 2, grund);
      ctx.restore(); ctx.save(); form(w, l - .06, re + .06, 8); ctx.clip();   // etwas weiter, sonst bleibt eine Haarlinie
      zug(o, l - .06, re + .06, 0, farben[o]);
      name(o);
      ctx.restore();
    });
  }
  function tick() {
    if (!ctx) return;
    var r = weg.getBoundingClientRect(), vh = window.innerHeight;
    if (r.bottom < -50 || r.top > vh + 50) return;
    var p = calm ? 0 : Math.max(0, Math.min(1, -r.top / Math.max(1, r.height - vh)));
    if (Math.abs(p - letzte) > .00005) { letzte = p; zeichnen(p); }
    var s = Math.min(4, Math.floor(p * 5.001));
    if (s !== stufe && !calm) { stufe = s; texte.forEach(function (t, i) { t.classList.toggle('is-da', i === s); t.classList.toggle('is-vorbei', i < s); }); }
  }
  var wartet = 0;
  function bald() { if (!wartet) wartet = requestAnimationFrame(function () { wartet = 0; tick(); }); }
  if (ctx) {
    farbenLesen(); groesse(); tick();
    window.addEventListener('scroll', bald, { passive: true });
    new MutationObserver(function () { farbenLesen(); bald(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  }
  window.addEventListener('resize', function () { if (svg) kreuz(); if (ctx) { groesse(); bald(); } });
  if (document.fonts) {
    document.fonts.load('620 40px Archivo').then(function () { letzte = -1; bald(); });
  }

  // ---------- Matching: Strichstärke zeigt die Passung ----------
  var leute = $$('.xs-leute button'), worte = $$('.xs-worte li');
  function person(b) {
    leute.forEach(function (p) { p.setAttribute('aria-pressed', String(p === b)); });
    b.dataset.werte.split(' ').forEach(function (wert, i) {
      var k = Math.max(0, Math.min(1, (wert - 55) / 39)), st = worte[i].style;
      st.setProperty('--w', Math.round(130 + k * 720)); st.setProperty('--b', Math.round(84 + k * 41)); st.setProperty('--o', (.62 + k * .38).toFixed(2));
      worte[i].querySelector('span').textContent = wert;
    });
    $('.xs-summe output').textContent = b.dataset.gesamt;
  }
  leute.forEach(function (b) { b.addEventListener('click', function () { person(b); }); });
  if (leute.length) person(leute[0]);

  // ---------- Aufgaben ----------
  var auf = $$('.xs-auf button'), stand = $('.xs-stand');
  function zaehlen() {
    var n = auf.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; }).length;
    stand.textContent = n === auf.length ? L(['Alles fertig. Was baut ihr als Nächstes?', 'All done. What are you building next?']) : L([n + ' von ' + auf.length + ' erledigt', n + ' of ' + auf.length + ' done']);
  }
  auf.forEach(function (b) { b.addEventListener('click', function () { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); zaehlen(); }); });
  if (stand) zaehlen();

  document.addEventListener('xyntal:lang', function () { if (svg) beschriften(); if (stand) zaehlen(); letzte = -1; bald(); });
})();
