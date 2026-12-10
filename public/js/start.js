// Startseite: Kopieren-Knöpfe im Abschnitt „Claude Code direkt verbinden“ (index.html, css/start.css).
(function () {
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-copy]');
    if (!btn) return;
    var src = document.querySelector(btn.getAttribute('data-copy'));
    if (!src || !navigator.clipboard) return;
    var label = btn.textContent;
    navigator.clipboard.writeText(src.textContent.trim()).then(function () {
      var done = btn.getAttribute('data-done') || label;
      if (document.documentElement.lang === 'en') done = 'Copied';
      btn.textContent = done; btn.classList.add('is-done');
      setTimeout(function () { btn.textContent = label; btn.classList.remove('is-done'); }, 1800);
    });
  });
})();

// Startseite: Bereiche der App (Abschnitt „Alles an einem Ort“). Auf dem Desktop bleibt der Abschnitt stehen und
// Scrollen schaltet die Bereiche weiter; ein Klick auf einen Bereich scrollt dorthin. Auf dem Handy stehen alle untereinander (CSS).
(function () {
  var sec = document.querySelector('[data-app-scroll]'), list = document.querySelector('[data-tabs]'); if (!sec || !list) return;
  var pin = sec.querySelector('.st-app__pin');
  var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
  var small = window.matchMedia('(max-width: 960px)'), cur = 0;
  function select(i, focus) {
    if (i === cur && !focus) return; cur = i;
    tabs.forEach(function (x, k) {
      var on = k === i, pane = document.getElementById(x.getAttribute('aria-controls'));
      x.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) x.removeAttribute('tabindex'); else x.setAttribute('tabindex', '-1');
      if (pane) pane.hidden = !on;
    });
    if (focus) tabs[i].focus({ preventScroll: true });
  }
  function range() {
    var top = parseFloat(getComputedStyle(pin).top) || 0;
    return { top: top, len: Math.max(1, sec.offsetHeight - (window.innerHeight - top)) };
  }
  function goTo(i) {
    if (small.matches) { select(i, true); return; }
    var r = range(), y = sec.getBoundingClientRect().top + window.scrollY - r.top + r.len * (i + 0.5) / tabs.length;
    if (window.__lenis && window.__lenis.scrollTo) window.__lenis.scrollTo(y); else window.scrollTo({ top: y, behavior: 'smooth' });
  }
  var ticking = false;
  function frame() {
    ticking = false; if (small.matches) return;
    var r = range(), p = Math.min(0.9999, Math.max(0, (r.top - sec.getBoundingClientRect().top) / r.len));
    var f = p * tabs.length, i = Math.floor(f);
    select(i);
    tabs[i].style.setProperty('--fill', (f - i).toFixed(3));
  }
  function ask() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', ask);
  list.addEventListener('click', function (e) { var t = e.target.closest('[role="tab"]'); if (t) goTo(tabs.indexOf(t)); });
  list.addEventListener('keydown', function (e) {
    var i = tabs.indexOf(document.activeElement); if (i < 0) return;
    var n = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (e.key === 'Home') n = -i; else if (e.key === 'End') n = tabs.length - 1 - i;
    if (n === undefined) return;
    e.preventDefault(); var k = (i + n + tabs.length) % tabs.length; select(k, true); goTo(k);
  });
  frame();
})();

// Startseite: „Alles, was Xyntal kann“. Beim Durchscrollen zählt die Zahl hoch, die drei Spalten laufen
// unterschiedlich schnell durch. Auf dem Handy laufen die Reihen als Laufband (CSS); dafür wird jede Reihe verdoppelt.
(function () {
  var sec = document.querySelector('[data-many]'); if (!sec) return;
  var num = sec.querySelector('[data-many-num]'), total = parseInt(num.textContent, 10) || 0;
  var cols = Array.prototype.slice.call(sec.querySelectorAll('.st-many__col')), pin = sec.querySelector('.st-many__pin');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var small = window.matchMedia('(max-width: 859px)');
  cols.forEach(function (c) { Array.prototype.slice.call(c.children).forEach(function (li) { c.appendChild(li.cloneNode(true)); }); });
  if (calm) { sec.classList.add('is-still'); return; }
  // Mitte läuft nach oben, links und rechts nach unten (jede Spalte ist verdoppelt, daher immer gefüllt)
  var dir = [1, -1, 1], speed = [0.9, 1, 0.75];
  var ticking = false, shown = -1, last = [], halves = null, top = 0;
  // Höhen und Abstand nur bei Größenänderung messen, nicht in jedem Bild: Lesen nach Schreiben im selben Bild
  // zwingt den Browser jedes Mal zu einer neuen Layout-Rechnung (Ruckeln beim Scrollen).
  function measure() {
    halves = cols.map(function (c) { return c.scrollHeight / 2; }); // eine Hälfte = die echte Liste
    top = parseFloat(getComputedStyle(pin).top) || 0; // Platz für die Kopfzeile (css/start.css --st-top)
  }
  function frame() {
    ticking = false;
    if (small.matches) { num.textContent = total; shown = -1; halves = null; last = []; cols.forEach(function (c) { c.style.removeProperty('--y'); }); return; }
    if (!halves) measure();
    var r = sec.getBoundingClientRect(), vh = window.innerHeight;
    var p = Math.min(1, Math.max(0, (top - r.top) / Math.max(1, r.height - (vh - top))));
    // Zahl nur setzen, wenn sie sich ändert: Jedes Setzen baut den Text neu und lässt den ganzen Abschnitt neu zeichnen
    var n = Math.round(total * Math.min(1, p * 1.35));
    if (n !== shown) { shown = n; num.textContent = n; }
    cols.forEach(function (c, i) {
      var h = halves[i];
      var travel = p * speed[i] * h;
      // nach unten: startet bei der zweiten Hälfte und rückt nach; nach oben: startet bei 0. So bleibt jede Spalte gefüllt.
      var y = (dir[i] > 0 ? -h + travel : -travel).toFixed(1);
      if (y !== last[i]) { last[i] = y; c.style.setProperty('--y', y + 'px'); }
    });
  }
  function ask() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', function () { halves = null; ask(); });
  // Schrift kommt später als das Skript: danach neu messen
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { halves = null; ask(); });
  window.addEventListener('load', function () { halves = null; ask(); });
  if (small.addEventListener) small.addEventListener('change', ask);
  frame();
})();
