/* glass.js: entscheidet, ob die schwebenden Ebenen (glass.css) als Glas oder deckend gezeichnet werden.
   Deckend (html.lg-lite) bei Datensparmodus und schwachen Handys; iPhones/iPads und Desktops bleiben beim Glas.
   Zum Testen: ?glass=0 erzwingt deckend, ?glass=1 erzwingt Glas (bleibt für die Sitzung gemerkt). */
(function () {
  'use strict';
  var html = document.documentElement, n = navigator, force = null;
  try {
    var q = /[?&]glass=([01])/.exec(location.search);
    if (q) sessionStorage.setItem('xy-glass', q[1]);
    force = sessionStorage.getItem('xy-glass');
  } catch (e) { /* ohne Speicher: nur Erkennung */ }
  var lite;
  if (force === '0') lite = true;
  else if (force === '1') lite = false;
  else {
    var coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    var apple = /iPhone|iPad|iPod|Macintosh/.test(n.userAgent || '');
    lite = !!(n.connection && n.connection.saveData) ||
      (typeof n.deviceMemory === 'number' && n.deviceMemory <= 4 && coarse) ||
      (coarse && !apple && typeof n.hardwareConcurrency === 'number' && n.hardwareConcurrency <= 4);
  }
  html.classList.toggle('lg-lite', lite);
  html.classList.toggle('lg-force', force === '1');
})();
