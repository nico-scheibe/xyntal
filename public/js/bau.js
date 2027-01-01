// Startseite: Film und App-Fenster folgen dem Scrollen, Personen zeigen ihre Passung, Aufgaben bekommen ein X.
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var L = function (de, en) { return root.lang === 'en' ? en : de; };
  var ruhig = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Film: Einzelbilder aus tools/kreuz.py. Erst jedes vierte laden, dann den Rest, damit er sofort folgt ----------
  var klemme = function (x) { return Math.max(0, Math.min(1, x)); };
  (function () {
    var held = $('.bx-hero'), c = $('.bx-film'), cx = c.getContext('2d'), fenster = $('.bx-fenster');
    var hoch = window.innerWidth <= 700 || window.innerWidth / window.innerHeight < .85, N = hoch ? 40 : 56, bilder = [], ist = 0, soll = 0, raf = 0, gemalt = -1;
    if (hoch) { c.width = 720; c.height = 1200; }
    function lade(i) {
      return new Promise(function (ok) { var b = new Image(); b.onload = function () { (b.decode ? b.decode().catch(function () {}) : Promise.resolve()).then(function () { bilder[i] = b; los(); ok(); }); }; b.onerror = ok; b.src = '/assets/img/kreuz/' + (hoch ? 'hoch/' : 'quer/') + (i < 10 ? '0' : '') + i + '.webp?v=1'; });
    }
    function naechstes(i) { for (var d = 0; d < N; d++) { if (bilder[i - d]) return i - d; if (bilder[i + d]) return i + d; } return -1; }
    function male() {
      raf = 0; ist += (soll - ist) * .16; if (Math.abs(soll - ist) < .001) ist = soll;
      var i = naechstes(Math.round(ist * (N - 1)));
      if (i >= 0 && i !== gemalt) { cx.drawImage(bilder[i], 0, 0, c.width, c.height); gemalt = i; }
      if (!ruhig) { var w = klemme((ist - .12) / .26); held.style.setProperty('--weg', w.toFixed(3)); held.classList.toggle('is-weg', w === 1); held.style.setProperty('--da', klemme((ist - .82) / .16).toFixed(3)); }
      if (ist !== soll) los();
    }
    function los() { if (!raf) raf = requestAnimationFrame(male); }
    function lies() {
      var h = held.offsetHeight - window.innerHeight, y = window.scrollY;
      if (ruhig) return;
      soll = h > 0 ? klemme(y / (h * .88)) : 0; los();
      // Das App-Fenster richtet sich auf, während es hereinkommt
      fenster.style.setProperty('--auf', klemme((window.innerHeight - fenster.parentNode.getBoundingClientRect().top - window.innerHeight * .25) / (window.innerHeight * .75)).toFixed(3));
    }
    window.addEventListener('scroll', lies, { passive: true }); window.addEventListener('resize', lies);
    lies(); ist = soll;
    if (ruhig) { lade(0); return; }
    var folge = []; [4, 2, 1].forEach(function (s) { for (var i = 0; i < N; i += s) if (folge.indexOf(i) < 0) folge.push(i); });
    lade(folge.shift()).then(function () { for (var k = 0; k < 6; k++) (function weiter() { var i = folge.shift(); if (i !== undefined) lade(i).then(weiter); })(); });
  })();

  // ---------- Eine Auswahl aus mehreren Knöpfen ----------
  function wahl(knoepfe, tun) {
    knoepfe.forEach(function (b) {
      b.addEventListener('click', function () {
        knoepfe.forEach(function (k) { k.setAttribute('aria-pressed', String(k === b)); });
        tun(b);
      });
    });
  }
  var werte = $$('.bx-werte li');
  wahl($$('.bx-person'), function (b) {
    b.dataset.werte.split(' ').forEach(function (w, i) { werte[i].style.setProperty('--v', w); werte[i].querySelector('b').textContent = w; });
  });
  var bilder = $$('.bx-fenster img');
  wahl($$('.bx-tabs button'), function (b) {
    bilder.forEach(function (m) { m.classList.toggle('is-da', m.dataset.bild === b.dataset.schirm); });
  });

  // ---------- Aufgaben ----------
  var auf = $$('.bx-auf button'), stand = $('.bx-stand');
  function zaehlen() {
    var n = auf.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; }).length;
    stand.textContent = n === auf.length ? L('Alles fertig. Was baut ihr als Nächstes?', 'All done. What are you building next?') : L(n + ' von ' + auf.length + ' erledigt', n + ' of ' + auf.length + ' done');
  }
  auf.forEach(function (b) { b.addEventListener('click', function () { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); zaehlen(); }); });
  zaehlen();
  document.addEventListener('xyntal:lang', zaehlen);
})();
