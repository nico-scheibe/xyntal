// Seite /maskottchen: Lutz bewegt sich, wechselt Outfits und beantwortet Fragen.
// In Ruhe atmet er nur. Eine Bewegung läuft einmal, wenn die Figur ins Bild kommt oder wenn jemand tippt. Filme spielt js/figur.js.
(function () {
  'use strict';
  // b = Breite des Filmbildes in Metern, z = Höhe der Bildmitte über dem Boden
  var MASS = { l: { b: 5.5, z: 2.08 }, 'l-huepfen': { b: 6, z: 2.35 }, 'l-surf': { b: 6.6, z: 2.05 } };
  var TUN = { l: ['gruss', 'surf', 'floss', 'huepfen'] };
  var BREIT = 6.6, HOCH = 6.2, UNTEN = -.95;
  function passt(name) {
    var a = MASS[name.split('-').slice(0, 2).join('-')] || MASS[name[0]];
    return { b: a.b / BREIT, x: .5, y: (HOCH + UNTEN - a.z) / HOCH };
  }
  // Mehr Outfits: Filme nach /assets/film legen, hier eintragen und in maskottchen.html je einen Knopf mit data-kleid setzen
  function heute() { return 'nord'; }
  var warte = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  var figuren = [].map.call(document.querySelectorAll('[data-figur="l"]'), function (el) {
    var c = el.querySelector('canvas'), wer = el.dataset.figur, f = { el: el, c: c, tun: el.dataset.start || TUN[wer][0], kleid: heute(), war: false, lauf: 0 };
    function groesse() { var b = Math.round(c.clientWidth * Math.min(2, window.devicePixelRatio || 1)); if (b && Math.abs(b - c.width) > 2) { c.width = b; c.height = Math.round(b * HOCH / BREIT); f.spieler && f.spieler.neu(); } }
    function film(tun) { return wer + '-' + tun + '-' + f.kleid; }
    function zeigeWahl() {
      [].forEach.call(el.querySelectorAll('[data-kleid]'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.kleid === f.kleid)); });
    }
    f.start = function () { groesse(); f.spieler = window.XyntalFigur(c, { passt: passt }); f.spieler.bild(film('ruhe')); zeigeWahl(); addEventListener('resize', groesse); };
    // Surfen beginnt nicht in Ruhe, deshalb wird dabei kurz überblendet
    f.spiele = async function (tun) {
      var ich = ++f.lauf, s = f.spieler;
      if (!s.bewegt) return;
      if (tun === 'surf') {
        c.style.opacity = 0; await warte(180); if (ich !== f.lauf) return;
        await s.spiele(film('surf'), { kreis: true }); if (ich !== f.lauf) return;
        c.style.opacity = 1; await warte(7200); if (ich !== f.lauf) return;
        c.style.opacity = 0; await warte(180); if (ich !== f.lauf) return;
        await s.spiele(film('ruhe'), { kreis: true }); c.style.opacity = 1; return;
      }
      if (!await s.spiele(film(tun)) || ich !== f.lauf) return;
      await s.spiele(film('ruhe'), { kreis: true });
    };
    f.ruhe = function () { f.lauf++; f.spieler.spiele(film('ruhe'), { kreis: true }); };
    f.zieh = async function (k) {
      f.kleid = k; zeigeWahl(); var ich = ++f.lauf; c.style.opacity = 0; await warte(180); if (ich !== f.lauf) return;
      if (!f.spieler.bewegt) { await f.spieler.bild(film('ruhe')); c.style.opacity = 1; return; }
      await f.spieler.spiele(film('ruhe'), { kreis: true }); if (ich !== f.lauf) return;
      c.style.opacity = 1; await warte(300); if (ich === f.lauf) f.spiele('gruss');
    };
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button'), liste = TUN[wer];
      if (b && b.dataset.tun) f.tun = b.dataset.tun;
      else if (b && b.dataset.kleid) { f.zieh(b.dataset.kleid); document.dispatchEvent(new CustomEvent('lutz:kleid', { detail: f.kleid })); return; }
      else if (e.target.closest('.mk-buehne')) f.tun = liste[(liste.indexOf(f.tun) + 1) % liste.length];
      else return;
      c.style.opacity = 1; f.spiele(f.tun);
    });
    return f;
  });
  function antwort(el, knopf) {
    [].forEach.call(el.querySelectorAll('[aria-controls]'), function (b) {
      var an = b === knopf; b.setAttribute('aria-expanded', String(an)); document.getElementById(b.getAttribute('aria-controls')).hidden = !an;
    });
  }
  // Geladen und gezeichnet wird nur, was zu sehen ist
  figuren.forEach(function (f) { f.start(); });
  var wacht = new IntersectionObserver(function (e) {
    e.forEach(function (x) {
      var f = figuren.filter(function (g) { return g.c === x.target; })[0], da = x.isIntersecting;
      f.spieler.zeige(da);
      if (!da || f.war) return;
      if (x.intersectionRatio < .5) return;
      f.war = true; f.spiele(f.tun);
    });
  }, { threshold: [0, .5] });
  figuren.forEach(function (f) { wacht.observe(f.c); });
  [].forEach.call(document.querySelectorAll('.mk-frage'), function (g) { var el = g.closest('[data-figur]'); antwort(el, g.querySelector('button')); el.addEventListener('click', function (e) { var b = e.target.closest('[aria-controls]'); if (b) antwort(el, b); }); });
})();
