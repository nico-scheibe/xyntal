/* Läuft vor dem ersten Zeichnen (im <head>, ohne defer): setzt die JS-Klasse. Eigene Datei, weil die Website Inline-Skripte
   per Content-Security-Policy verbietet (script-src 'self'). */
(function () {
  var d = document.documentElement;
  d.classList.remove('no-js'); d.classList.add('js');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm) d.classList.add('calm');
  // Weihnachtszeitraum (1.12.–6.1., ?xmas=1 erzwingt, ?xmas=0 schaltet ab – dieselbe Regel wie der Lader am
  // Ende von account-menu.js): Dann verwandelt js/hero-gl.js das X in einen Lichtbaum (js/xmas-tree-gl.js),
  // auch am Handy und als Standbild – deshalb dann kein „no-gl“ (das würde den Canvas ausblenden).
  // Nicht eingebettet (?embed, iframe) – dort lädt der Lader xmas.js nicht.
  var xmas = false;
  try {
    var xp = new URLSearchParams(location.search), xq = xp.get('xmas'), xd = new Date();
    xmas = xq !== '0' && !xp.has('embed') && window.top === window && xq === '1'; // nico 14.12.2026: Weihnachts-Look komplett aus (Deko, Baum, Winterblau, Weihnachts-Logo, Geschenk-Hinweis). Nur ?xmas=1 zeigt ihn noch zum Testen.
    // Im hellen Design (session-share.js, läuft vorher) kein Nachthimmel und kein Lichtbaum; die Merke erlaubt
    // session-share.js, die Klasse beim Wechsel zurück ins Dunkle wieder zu setzen.
    if (xmas) d.dataset.xmasHero = '1';
    if (xmas && d.getAttribute('data-theme') === 'light') xmas = false;
    if (xmas) d.classList.add('xmas-hero');
    // Weihnachtsgeschenke (Geschenke stellt xmas.js nur auf der Startseite auf; Ende 24.12., 23:59 Uhr Berlin wie
    // public/xmas-gifts.js): Hinweis-Karte in p.hero__tag (css/neu.css). Abgemeldet steht sie so ab dem ersten Zeichnen
    // da, angemeldet setzt sie xmas-gifts.js; die Zeile hat bis Aktionsende eine feste Mindesthöhe.
    if (xmas && /^\/(en\/?)?(index\.html)?$/.test(location.pathname) && Date.now() <= Date.UTC(2026, 11, 24, 22, 59, 59)) d.classList.add('xmas-gift-on');
  } catch (e) {}
  // Englische Startseite (/en): „Konto anlegen“ in der Geschenk-Karte führt nach der Registrierung zurück auf /en
  // (pages/login.js löst next=en auf). Der Server schreibt das inzwischen selbst um; hier für den Fall, dass er
  // noch den alten Stand hat.
  try {
    if (/^\/en\/?$/.test(location.pathname)) document.addEventListener('DOMContentLoaded', function () {
      document.querySelectorAll('a.xg-hint--out[href^="/login?next=index"]').forEach(function (a) {
        a.setAttribute('href', a.getAttribute('href').replace(/^\/login\?next=index(?=#|$)/, '/login?next=en'));
      });
    });
  } catch (e) {}
  // Logo-Animation (WebGL) nur ab 860 px und ohne reduzierte Bewegung. Sonst steht das SVG (js/hero-gl.js).
  if (!xmas && (calm || !window.matchMedia('(min-width: 860px)').matches)) d.classList.add('no-gl');
  // Angemeldet? Dann verschwinden „Konto anlegen“-Knöpfe sofort ([data-apply]) und der Ersatz für Mitglieder
  // erscheint ([data-if~="in"], s. css/neu.css) – ohne Aufblitzen, weil das hier vor dem ersten Zeichnen läuft.
  try {
    var ses = JSON.parse(localStorage.getItem('sb-db-auth-token') || 'null');
    if (ses && (ses.user || (ses.currentSession && ses.currentSession.user))) d.classList.add('beta-in');
  } catch (e) {}
})();
