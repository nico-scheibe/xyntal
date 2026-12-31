// Startseite: Xyno und Lutz bewegen sich, Blasen zeigen die Passung, Aufgaben bekommen ein X, das Fenster zeigt die App.
(function () {
  'use strict';
  var root = document.documentElement, calm = root.classList.contains('calm');
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var L = function (de, en) { return root.lang === 'en' ? en : de; };

  // ---------- Figuren: Bögen mit Einzelbildern (tools/maskottchen), je 600 px ----------
  // Geladen und gezeichnet wird nur, was gleich oder gerade zu sehen ist.
  var figuren = $$('canvas[data-bogen]').map(function (c) {
    return { c: c, x: c.getContext('2d'), name: c.dataset.bogen, n: /jonglage/.test(c.dataset.bogen) ? 24 : 16, s: /jonglage/.test(c.dataset.bogen) ? 6 : 4, i: -1, da: false, bild: null };
  });
  function zeichne(f, i) {
    if (i === f.i) return;
    var g = f.bild.naturalWidth / f.s;
    f.i = i;
    f.x.clearRect(0, 0, f.c.width, f.c.height);
    f.x.drawImage(f.bild, i % f.s * g, Math.floor(i / f.s) * g, g, g, 0, 0, f.c.width, f.c.height);
  }
  var laeuft = 0;
  function schritt(t) {
    laeuft = 0;
    var weiter = false;
    figuren.forEach(function (f) { if (f.da && f.bild) { weiter = true; zeichne(f, Math.floor(t * 14 / 1000) % f.n); } });
    if (weiter) los();
  }
  function los() { if (!calm && !laeuft) laeuft = requestAnimationFrame(schritt); }
  function lade(f) {
    if (f.laedt) return;
    f.laedt = true;
    var b = new Image();
    b.onload = function () { f.bild = b; zeichne(f, 0); los(); };
    b.src = '/assets/img/maskottchen/' + f.name + '.webp?v=1';
  }
  var wacht = new IntersectionObserver(function (liste) {
    liste.forEach(function (e) {
      var f = figuren.filter(function (g) { return g.c === e.target; })[0];
      f.da = e.isIntersecting;
      if (f.da) { lade(f); los(); }
    });
  }, { rootMargin: '300px' });
  figuren.forEach(function (f) { wacht.observe(f.c); });

  // ---------- Eine Auswahl aus mehreren Knöpfen ----------
  function wahl(knoepfe, tun) {
    knoepfe.forEach(function (b) {
      b.addEventListener('click', function () {
        knoepfe.forEach(function (k) { k.setAttribute('aria-pressed', String(k === b)); });
        tun(b);
      });
    });
  }
  var werte = $$('.mw-werte li');
  wahl($$('.mw-blase'), function (b) {
    b.dataset.werte.split(' ').forEach(function (w, i) { werte[i].style.setProperty('--v', w); werte[i].querySelector('b').textContent = w; });
  });
  var bilder = $$('.mw-fenster img');
  wahl($$('.mw-tabs button'), function (b) {
    bilder.forEach(function (m) { m.classList.toggle('is-da', m.dataset.bild === b.dataset.schirm); });
  });

  // ---------- Aufgaben ----------
  var auf = $$('.mw-auf button'), stand = document.querySelector('.mw-stand');
  function zaehlen() {
    var n = auf.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; }).length;
    stand.textContent = n === auf.length ? L('Alles fertig. Was baut ihr als Nächstes?', 'All done. What are you building next?') : L(n + ' von ' + auf.length + ' erledigt', n + ' of ' + auf.length + ' done');
  }
  auf.forEach(function (b) { b.addEventListener('click', function () { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); zaehlen(); }); });
  zaehlen();
  document.addEventListener('xyntal:lang', zaehlen);
})();
