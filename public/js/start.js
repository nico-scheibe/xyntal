// Startseite: zeigt die zehn Bereiche der angetippten Person.
(function () {
  var leute = document.querySelectorAll('.st-leute button');
  var werte = document.querySelectorAll('.st-werte dd');
  leute.forEach(function (person) {
    person.addEventListener('click', function () {
      leute.forEach(function (p) { p.setAttribute('aria-pressed', p === person); });
      person.dataset.werte.split(' ').forEach(function (wert, i) { werte[i].textContent = wert; });
    });
  });
})();
