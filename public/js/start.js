// Startseite: spielt die Filme der Szenen (data-film) ab, solange sie zu sehen sind. Davor steht das Bild.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce), (max-width: 859px)').matches || !('IntersectionObserver' in window)) return;
  // Als Blob, weil der Server keine Teilabrufe liefert, die Safari für Videos verlangt.
  function load(film) {
    return film.bereit || (film.bereit = fetch(film.dataset.film).then(function (r) { return r.blob(); }).then(function (b) {
      film.src = URL.createObjectURL(new Blob([b], { type: 'video/mp4' }));
    }));
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var film = e.target;
      if (!e.isIntersecting) return film.pause();
      load(film).then(function () { return film.ended || film.play(); }).then(function () { film.classList.add('is-on'); }, function () {});
    });
  }, { threshold: .45 });
  document.querySelectorAll('[data-film]').forEach(function (film) { io.observe(film); });
})();
