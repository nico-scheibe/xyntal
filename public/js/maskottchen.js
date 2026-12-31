// Seite /maskottchen: Xyno und Lutz bewegen sich, wechseln Outfits und beantworten Fragen.
// Jede Bewegung ist ein Bogen mit Einzelbildern unter /assets/img/maskottchen/ (Quelle: tools/maskottchen).
(function () {
  'use strict';
  var calm = document.documentElement.classList.contains('calm');
  // n = Bilder, s = Spalten, b = Breite des Bildes in Metern, z = Höhe der Bildmitte über dem Boden
  var TUN = {
    x: { jonglage: { n: 24, s: 6, b: 5.7, z: 2.05 }, welle: { n: 16, s: 4, b: 5.7, z: 2.05 }, twist: { n: 16, s: 4, b: 5.7, z: 2.05 } },
    l: { surf: { n: 16, s: 4, b: 6.2, z: 1.9 }, floss: { n: 16, s: 4, b: 5.5, z: 2.08 }, huepfen: { n: 16, s: 4, b: 5.5, z: 2.08 } }
  };
  var BREIT = 6.2, HOCH = 5.8, UNTEN = -.95, TAKT = 1000 / 14;
  var bilder = {};
  function bogen(wer, tun, kleid, fertig) {
    var name = wer + '-' + tun + '-' + kleid, b = bilder[name];
    if (!b) { b = bilder[name] = new Image(); b.decoding = 'async'; b.src = '/assets/img/maskottchen/' + name + '.webp?v=1'; }
    if (b.complete && b.naturalWidth) fertig(b); else b.addEventListener('load', function () { fertig(b); }, { once: true });
  }
  // Je nach Datum schon passend angezogen: um Neujahr mit Zylinder, im Winter mit Mütze
  function heute() {
    var d = new Date(), m = d.getMonth(), t = d.getDate();
    if ((m === 11 && t >= 30) || (m === 0 && t === 1)) return 'silvester';
    return m === 11 || m < 2 ? 'nord' : 'pur';
  }
  var figuren = [].map.call(document.querySelectorAll('[data-figur]'), function (el) {
    var c = el.querySelector('canvas'), wer = el.dataset.figur, f = { el: el, c: c, x: c.getContext('2d'), wer: wer, tun: el.dataset.start || Object.keys(TUN[wer])[0], kleid: heute(), da: false, bild: null, i: -1 };
    f.zeichne = function (i) {
      if (!f.bild) return;
      var a = f.art, g = f.bild.naturalWidth / a.s, m = c.width / BREIT, k = a.b * m;
      f.i = i; f.x.clearRect(0, 0, c.width, c.height);
      f.x.drawImage(f.bild, i % a.s * g, Math.floor(i / a.s) * g, g, g, (c.width - k) / 2, (HOCH + UNTEN - a.z) * m - k / 2, k, k);
    };
    f.lade = function () {
      var tun = f.tun, kleid = f.kleid;
      [].forEach.call(el.querySelectorAll('[data-tun]'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.tun === tun)); });
      [].forEach.call(el.querySelectorAll('[data-kleid]'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.kleid === kleid)); });
      bogen(wer, tun, kleid, function (b) { if (tun === f.tun && kleid === f.kleid) { f.bild = b; f.art = TUN[wer][tun]; f.zeichne(0); los(); } });
    };
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button'), liste = Object.keys(TUN[wer]);
      if (b && b.dataset.tun) f.tun = b.dataset.tun;
      else if (b && b.dataset.kleid) { f.kleid = b.dataset.kleid; if (wer === 'x') document.dispatchEvent(new CustomEvent('xyno:kleid', { detail: f.kleid })); }
      else if (b && b.hasAttribute('aria-controls')) return antwort(el, b);
      else if (e.target.closest('.mk-buehne')) f.tun = liste[(liste.indexOf(f.tun) + 1) % liste.length];
      else return;
      f.lade();
    });
    return f;
  });
  function antwort(el, knopf) {
    [].forEach.call(el.querySelectorAll('[aria-controls]'), function (b) {
      var an = b === knopf; b.setAttribute('aria-expanded', String(an)); document.getElementById(b.getAttribute('aria-controls')).hidden = !an;
    });
  }
  // Nur zeichnen, was gerade zu sehen ist. Bei „Bewegung reduzieren“ bleibt es beim ersten Bild.
  var laeuft = 0;
  function schritt(t) {
    laeuft = 0; var weiter = false;
    figuren.forEach(function (f) { if (!f.da || !f.bild) return; weiter = true; var i = Math.floor(t / TAKT) % f.art.n; if (i !== f.i) f.zeichne(i); });
    if (weiter) los();
  }
  function los() { if (!calm && !laeuft) laeuft = requestAnimationFrame(schritt); }
  var wacht = new IntersectionObserver(function (e) {
    e.forEach(function (x) { var f = figuren.filter(function (g) { return g.c === x.target; })[0]; f.da = x.isIntersecting; if (f.da) { if (!f.bild) f.lade(); los(); } });
  }, { rootMargin: '200px' });
  figuren.forEach(function (f) { wacht.observe(f.c); });
  [].forEach.call(document.querySelectorAll('.mk-frage'), function (g) { antwort(g.closest('[data-figur]'), g.querySelector('button')); });
})();
