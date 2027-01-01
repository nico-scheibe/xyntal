// Startseite: Blasen zeigen die Passung, Aufgaben bekommen ein X, das Fenster zeigt die App.
(function () {
  'use strict';
  var root = document.documentElement;
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var L = function (de, en) { return root.lang === 'en' ? en : de; };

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
