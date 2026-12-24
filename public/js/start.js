// Startseite: Netz der Vorschläge (data-net) und der Durchlauf durch die Woche (data-week).
(function () {
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var radios = function (box) { return Array.from(box.querySelectorAll('input')); };
  var picked = function (list) { return list.findIndex(function (r) { return r.checked; }); };

  // Jeder Punkt behält seinen Winkel und rückt je nach Auswahl nach innen (passt) oder außen.
  var net = document.querySelector('[data-net]'), roles = radios(net), names = net.querySelectorAll('.st-net__name');
  var COUNT = 56, GOLDEN = 137.508, START = -28;
  var dots = Array.from({ length: COUNT }, function (_, i) {
    var g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('transform', 'rotate(' + (START + i * GOLDEN) + ')');
    g.innerHTML = '<line x2="1"/><circle r="' + (i < 4 ? 13 : 5 + i % 3) + '"/>';
    net.querySelector('[data-net-dots]').appendChild(g);
    return g;
  });
  function arrange() {
    var role = picked(roles);
    dots.forEach(function (g, i) {
      var fits = i % 4 === role, rank = Math.floor(i / 4);
      var r = fits ? 120 + rank * 6.9 : 218 + (i * 37) % 86;
      g.setAttribute('class', fits ? (rank ? 'is-fit' : 'is-fit is-best') : '');
      g.style.setProperty('--r', r);
    });
    names.forEach(function (n, i) {
      var a = (START + i * GOLDEN) * Math.PI / 180;
      n.setAttribute('x', 120 * Math.cos(a) + 24); n.setAttribute('y', 120 * Math.sin(a) + 9);
      n.classList.toggle('is-on', i === role);
    });
  }
  net.addEventListener('change', arrange);
  arrange();

  // Läuft einmal von Montag bis Freitag, sobald die Woche zu sehen ist. Eine eigene Auswahl beendet das.
  var week = document.querySelector('[data-week]'), days = radios(week), timer;
  if (calm || !('IntersectionObserver' in window)) return;
  week.addEventListener('pointerdown', stop);
  week.addEventListener('keydown', stop);
  function stop() { clearInterval(timer); io.disconnect(); }
  var io = new IntersectionObserver(function (entries) {
    if (!entries[0].isIntersecting) return;
    io.disconnect();
    timer = setInterval(function () {
      var next = days[picked(days) + 1];
      if (next) next.checked = true; else clearInterval(timer);
    }, 1800);
  }, { threshold: .6 });
  io.observe(week);
})();
