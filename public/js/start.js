// Seite „Unterstützen“: die zwei Bänder im Einstieg. Text steht am SVG (data-a, data-b). Die Startseite nutzt js/meer.js.
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var englisch = function () { return root.lang === 'en'; };
  var L = function (p) { return p[englisch() ? 1 : 0]; };

  // ---------- Einstieg ----------
  var svg = $('.xs-kreuz');
  if (!svg) return;
  var BAND = { a: [svg.dataset.a, svg.dataset.aEn], b: [svg.dataset.b, svg.dataset.bEn] };
  function beschriften() {
    ['a', 'b'].forEach(function (k) { $('.xk-t' + k + ' textPath', svg).textContent = L(BAND[k]); });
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
  kreuz(); beschriften();
  requestAnimationFrame(function () { requestAnimationFrame(function () { svg.classList.add('is-da'); }); });
  window.addEventListener('resize', kreuz);
  document.addEventListener('xyntal:lang', beschriften);
})();
