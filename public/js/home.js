/* Startseite: Live-Story (gepinnt, vier Schritte), einmalige Reveals, Download-Knöpfe.
   Ohne Bibliothek: Die Story pinnt per CSS (position: sticky), dieses Skript koppelt nur den Scrollweg an den Schritt.
   Bewegt werden nur transform und opacity; was sich bewegt, steht in css/home.css. */
(function () {
  'use strict';
  var root = document.documentElement;

  /* ---------- Live-Story ---------- */
  var story = document.querySelector('[data-story]');
  if (story) {
    var steps = story.querySelectorAll('.hp-step');
    var imgs = story.querySelectorAll('.hp-story__img');
    var fill = story.querySelector('.hp-story__fill');
    var pinned = window.matchMedia('(min-width: 960px) and (min-height: 620px)');
    var current = -1, ticking = false, warmed = false;

    var show = function (i) {
      if (i === current) return;
      current = i;
      for (var k = 0; k < steps.length; k++) {
        var on = k === i;
        steps[k].classList.toggle('is-on', on);
        if (on) steps[k].setAttribute('aria-current', 'step'); else steps[k].removeAttribute('aria-current');
        if (imgs[k]) imgs[k].classList.toggle('is-on', on);
      }
      if (fill) fill.style.setProperty('--story-p', String((i + 1) / steps.length));
    };

    // Bilder der späteren Schritte rechtzeitig laden, damit beim Überblenden nichts nachlädt
    var warm = function () {
      if (warmed) return;
      warmed = true;
      for (var k = 0; k < imgs.length; k++) if (imgs[k].tagName === 'IMG') imgs[k].loading = 'eager';
    };

    var update = function () {
      ticking = false;
      if (!pinned.matches) { show(0); return; }
      var r = story.getBoundingClientRect();
      var run = story.offsetHeight - window.innerHeight;
      if (r.top < window.innerHeight * 1.5) warm();
      var p = run > 0 ? Math.min(Math.max(-r.top / run, 0), 0.9999) : 0;
      show(Math.floor(p * steps.length));
    };
    var onScroll = function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    if (pinned.addEventListener) pinned.addEventListener('change', onScroll);
    update();
  }

  /* ---------- Reveal beim Einscrollen, einmal ---------- */
  var reveals = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.01 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- Download-Knöpfe ---------- */
  var BASE = 'https://api.xyntal.de/app/download?platform=';
  var os = root.classList.contains('os-win') ? 'windows' : (/Mac|iPhone|iPad/.test(navigator.platform || '') && !('ontouchend' in document) ? 'macos' : '');

  // „Laden“ in der Navigation: direkt die Datei für dieses System, sonst die Download-Seite (Linux, Handy)
  document.querySelectorAll('[data-dl="auto"]').forEach(function (a) {
    if (os) { a.href = BASE + os; a.dataset.dl = os; }
  });

  // Ladezustand: Der Download startet im selben Tab, die Seite bleibt stehen. Für 4 s liegt „Download startet …“
  // (.hp-busy, im HTML und damit übersetzt) über der Beschriftung; die Breite bleibt gleich.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-dl]');
    if (!a || a.dataset.dl === 'auto' || a.getAttribute('aria-busy') === 'true') return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    a.setAttribute('aria-busy', 'true');
    setTimeout(function () { a.removeAttribute('aria-busy'); }, 4000);
  });
})();
