// Unterstützen-Seite: Der PayPal-Knopf erscheint erst, wenn hier ein Zahlungslink steht.
// Zum Freischalten den Link aus nicos PayPal-Konto eintragen (Betrag frei wählbar), dazu vorher die
// Datenschutzerklärung um PayPal ergänzen.
(function () {
  'use strict';
  var PAYPAL = '';
  if (!/^https:\/\/(www\.)?paypal\.(com|me)\//.test(PAYPAL)) return;
  document.querySelectorAll('[data-spende-link]').forEach(function (a) { a.href = PAYPAL; a.hidden = false; });
  document.querySelectorAll('[data-spende-bald]').forEach(function (p) { p.hidden = true; });
})();
