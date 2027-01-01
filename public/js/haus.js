// Einstieg der Startseite: Lichter gehen einmal an, die helle Ansicht zeigt den Tag, jedes Zimmer lässt sich von nah ansehen. Gestaltung: css/haus.css
(function () {
  'use strict';
  var root = document.documentElement, hs = document.querySelector('.hs'); if (!hs) return;
  var $ = function (s) { return hs.querySelector(s); }, $$ = function (s) { return Array.prototype.slice.call(hs.querySelectorAll(s)); };
  var ruhig = window.matchMedia('(prefers-reduced-motion: reduce)').matches, hoch = window.matchMedia('(max-width: 700px), (max-aspect-ratio: 85/100)');
  var ORT = '/assets/img/haus/', tag = function () { return root.getAttribute('data-theme') === 'light'; };
  function lade(u) { return new Promise(function (ok) { var b = new Image(); b.onload = function () { (b.decode ? b.decode().catch(function () {}) : Promise.resolve()).then(function () { ok(b); }); }; b.onerror = function () { ok(null); }; b.src = u; }); }

  // ---------- Tag und Abend: das zweite Bild lädt erst, wenn es gebraucht wird ----------
  var abendDa = false;
  function licht() {
    var art = hoch.matches ? 'hoch' : 'quer';
    if (tag()) lade(ORT + 'tag-' + art + '.webp?v=1').then(function () { hs.classList.add('hat-tag'); if (tag()) requestAnimationFrame(function () { hs.classList.add('zeigt-tag'); }); });
    else {
      hs.classList.remove('zeigt-tag');
      if (!abendDa) { abendDa = true; lade(ORT + 'an-' + art + '.webp?v=1').then(function () { hs.classList.add('hat-an', ruhig || window.scrollY > 200 ? 'ist-an' : 'geht-an'); if (!ruhig) setTimeout(function () { hs.classList.add('ist-an'); }, 3200); }); }
    }
    if (offen) zeige(offen, true);
  }

  // ---------- Zimmer ----------
  var raeume = $$('.hs-zimmer'), namen = raeume.map(function (b) { return b.dataset.raum; }), nah = $('.hs-nah'), tafel = $('.hs-tafel'), welt = $('.hs-welt'), offen = null, vorher = null;
  function bild(n) { var breit = window.innerWidth * (window.devicePixelRatio || 1) > 1000 || hoch.matches; return ORT + n + (tag() ? '-tag-' + (breit ? 1280 : 960) : '-' + (breit ? 1600 : 960)) + '.webp?v=1'; }
  function zeige(n, bleib) {
    var b = raeume[namen.indexOf(n)], war = offen; offen = n;
    if (!bleib && !war) {
      var r = b.getBoundingClientRect(), w = welt.getBoundingClientRect();
      // Drehpunkt so, dass das Zimmer beim Vergrößern in die Mitte wandert
      var zx = (r.left + r.width / 2 - window.innerWidth / 2 / 3) * 1.5 - w.left, zy = (r.top + r.height / 2 - hs.offsetHeight / 2 / 3) * 1.5 - w.top;
      welt.style.setProperty('--ox', zx + 'px'); welt.style.setProperty('--oy', zy + 'px');
    }
    lade(bild(n)).then(function (i) {
      if (offen !== n) return;
      if (i) { i.alt = ''; nah.appendChild(i); void i.offsetWidth; i.className = 'is-da'; setTimeout(function () { while (nah.firstChild && nah.firstChild !== i && nah.lastChild === i) nah.removeChild(nah.firstChild); }, 600); }
      hs.classList.add('im-zimmer'); tafel.hidden = false;
      $$('.hs-raum').forEach(function (t) { t.hidden = t.dataset.raum !== n; });
      if (!war && !bleib) $('.hs-pfeil[data-zu="1"]').focus({ preventScroll: true });
      // Nachbarn schon holen, damit Weiterblättern sofort geht
      var k = namen.indexOf(n); lade(bild(namen[(k + 1) % namen.length]));
    });
  }
  function zu() {
    if (!offen) return; offen = null; hs.classList.remove('im-zimmer'); tafel.hidden = true;
    setTimeout(function () { if (!offen) nah.textContent = ''; }, 700);
    if (vorher) vorher.focus({ preventScroll: true });
  }
  function weiter(d) { zeige(namen[(namen.indexOf(offen) + d + namen.length) % namen.length]); }
  raeume.forEach(function (b) { b.addEventListener('click', function () { vorher = b; zeige(b.dataset.raum); }); });
  $('.hs-rein').addEventListener('click', function () { vorher = this; window.scrollTo({ top: 0, behavior: ruhig ? 'auto' : 'smooth' }); zeige('musik'); });
  $('.hs-zurueck').addEventListener('click', zu);
  $$('.hs-pfeil').forEach(function (p) { p.addEventListener('click', function () { weiter(+p.dataset.zu); }); });
  document.addEventListener('keydown', function (e) {
    if (!offen || window.scrollY > hs.offsetHeight) return;
    if (e.key === 'Escape') zu(); else if (e.key === 'ArrowRight') weiter(1); else if (e.key === 'ArrowLeft') weiter(-1);
  });

  licht();
  new MutationObserver(licht).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  hoch.addEventListener('change', function () { abendDa = false; licht(); });
})();
