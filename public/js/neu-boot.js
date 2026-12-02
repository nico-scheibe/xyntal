/* Läuft vor dem ersten Zeichnen (im <head>, ohne defer): setzt die JS-Klasse. Eigene Datei, weil die Website Inline-Skripte
   per Content-Security-Policy verbietet (script-src 'self'). */
(function () {
  var d = document.documentElement;
  d.classList.remove('no-js'); d.classList.add('js');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm) d.classList.add('calm');
  // Logo-Animation (WebGL) nur ab 860 px und ohne reduzierte Bewegung. Sonst steht das SVG (js/hero-gl.js).
  if (calm || !window.matchMedia('(min-width: 860px)').matches) d.classList.add('no-gl');
  // Weihnachtszeitraum (1.12.–6.1., ?xmas=1 erzwingt, ?xmas=0 schaltet ab – dieselbe Regel wie der Lader am
  // Ende von account-menu.js): Dann steht im Hero ein Weihnachtsbaum (xmas.js) und js/hero-gl.js startet nicht.
  try {
    var xq = new URLSearchParams(location.search).get('xmas'), xd = new Date();
    if (xq !== '0' && (xq === '1' || xd.getMonth() === 11 || (xd.getMonth() === 0 && xd.getDate() <= 6)) && window.top === window) d.classList.add('xmas-hero');
  } catch (e) {}
  // Angemeldet? Dann verschwinden „Konto anlegen“-Knöpfe sofort ([data-apply]) und der Ersatz für Mitglieder
  // erscheint ([data-if~="in"], s. css/neu.css) – ohne Aufblitzen, weil das hier vor dem ersten Zeichnen läuft.
  try {
    var ses = JSON.parse(localStorage.getItem('sb-db-auth-token') || 'null');
    if (ses && (ses.user || (ses.currentSession && ses.currentSession.user))) d.classList.add('beta-in');
  } catch (e) {}
})();
