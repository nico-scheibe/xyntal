/* Startseite, vor dem ersten Zeichnen (im <head>, ohne defer; eigene Datei, weil die CSP Inline-Skripte verbietet):
   - html.js statt html.no-js (Animationen und gepinnte Story gibt es nur mit JS)
   - html.os-win, wenn das Gerät Windows meldet: Dann steht „Für Windows laden“ vorn (css/home.css .hp-cta--win).
     Alles andere (macOS, Linux, Handy, unbekannt) behält „Für macOS laden“ vorn. Gesetzt vor dem Zeichnen,
     damit nichts springt. */
(function () {
  var d = document.documentElement;
  d.classList.remove('no-js');
  d.classList.add('js');
  try {
    var uad = navigator.userAgentData;
    var platform = (uad && uad.platform) || navigator.platform || '';
    var ua = navigator.userAgent || '';
    if (/win/i.test(platform) || /Windows NT/.test(ua)) d.classList.add('os-win');
  } catch (e) { /* bleibt macOS zuerst */ }
})();
