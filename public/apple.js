/* apple.js: Inhalte gleiten beim Scrollen einmal sanft ein (Stile in apple.css).
   Nur Elemente, die beim Laden noch unterhalb des Bildschirms liegen – oben sichtbares bleibt stehen, nichts flackert.
   Ausgenommen: Kopfzeile, Fußzeile, Chat, Dialoge, schon animierte Bereiche (data-rv der Startseite),
   3D-Bücher im Blog, Canvas. Aus bei „Bewegung reduzieren“ und ohne IntersectionObserver. */
(function () {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var SEL = 'main h2, main h3, section h2, section h3, main h1 + p, section h1 + p,' +
    '.st-card, .card:not(.card-form), .plan, .xs-card, .bl-card, .xc-card, .who__card, .pair-card, .dl__tile,' +
    'main figure, section figure, main picture, section picture, main > img, section img:not([width="16"]):not([width="20"]), main video, section video';
  var SKIP = '.nav, footer, .foot, .sc, dialog, [data-rv], [data-rv-group], [data-in], .bl-books, .xmas-band, .xy-ann, [data-no-reveal], canvas, .hero';

  function start() {
    var vh = innerHeight, picked = [];
    document.querySelectorAll(SEL).forEach(function (el) {
      if (el.closest(SKIP)) return;
      if (getComputedStyle(el).position === 'fixed') return;
      var r = el.getBoundingClientRect();
      if (r.height === 0 || r.top < vh * 0.92) return;          // schon sichtbar oder versteckt
      for (var i = 0; i < picked.length; i++) if (picked[i].contains(el)) return;  // nur äußerstes Element
      picked.push(el);
    });
    if (!picked.length) return;
    picked.forEach(function (el) { el.classList.add('ap-pre'); });
    var io = new IntersectionObserver(function (entries) {
      var n = 0;
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target;
        el.style.setProperty('--ap-d', Math.min(n++, 5) * 70 + 'ms');   // gleichzeitig sichtbare gestaffelt
        el.classList.add('ap-in');
        el.classList.remove('ap-pre');
        io.unobserve(el);
        // Nach dem Einblenden aufräumen, damit Hover-Übergänge nicht die lange Kurve erben
        setTimeout(function () { el.classList.remove('ap-in'); el.style.removeProperty('--ap-d'); }, 1700);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    picked.forEach(function (el) { io.observe(el); });
    // Sicherheitsnetz: was der Observer nicht meldet (z. B. abgeschnitten), spätestens beim Vorbeiscrollen zeigen
    var safety = function () {
      var left = document.querySelectorAll('.ap-pre');
      if (!left.length) { removeEventListener('scroll', safety); return; }
      left.forEach(function (el) { if (el.getBoundingClientRect().top < innerHeight * 0.9) { el.classList.remove('ap-pre'); io.unobserve(el); } });
    };
    addEventListener('scroll', safety, { passive: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
