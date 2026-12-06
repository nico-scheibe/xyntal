/* flow.js: weiches Scrollen (Lenis) auf allen Seiten, die es nicht schon selbst haben.
   Die Startseite startet Lenis in js/neu.js; hier wird nur ergänzt, wo es fehlt.
   Aus bei: Touch-Geräten (dort scrollt das System ohnehin weich), „Bewegung reduzieren“,
   kurzen Seiten und Seiten mit <html data-no-smooth>. Elemente, die selbst scrollen
   (Chat, Menüs, Listen), behalten ihr eigenes Scrollen. */
(function () {
  'use strict';
  var html = document.documentElement;
  if (html.hasAttribute('data-no-smooth')) return;
  if (window.matchMedia && (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(pointer: coarse)').matches)) return;

  function scrollsItself(node) {
    for (var el = node; el && el !== document.body && el !== html; el = el.parentElement) {
      if (el.hasAttribute && el.hasAttribute('data-lenis-prevent')) return true;
      var s = getComputedStyle(el);
      if (s.position === 'fixed') return true;               // Menüs, Dialoge, Chat-Fenster
      if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) return true;
      if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && s.overflowY !== 'visible') return true;
    }
    return false;
  }

  function start() {
    if (html.classList.contains('lenis') || window.__xyLenis) return;
    if (html.scrollHeight < innerHeight * 1.4) return;
    var init = function () {
      if (!window.Lenis || html.classList.contains('lenis')) return;
      var lenis = new window.Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true, autoRaf: true, prevent: scrollsItself });
      window.__xyLenis = lenis;
      // Sprungmarken (#abschnitt) weich anfahren, Kopfzeile freilassen
      document.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[href^="#"]');
        if (!a || a.getAttribute('href').length < 2) return;
        var t = document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)));
        if (!t) return;
        e.preventDefault();
        lenis.scrollTo(t, { offset: -96 });
        history.replaceState(null, '', a.getAttribute('href'));
      });
    };
    if (window.Lenis) return init();
    var s = document.createElement('script');
    s.src = '/js/vendor/lenis.min.js'; s.async = true; s.onload = init;
    document.head.appendChild(s);
  }
  if (document.readyState === 'complete') setTimeout(start, 0);
  else addEventListener('load', function () { setTimeout(start, 0); });
})();
