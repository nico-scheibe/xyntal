// Startseite: Filme der Szenen (data-film). Liegen mit dem ersten Bild bereit und laufen, sobald die Szene halb zu sehen ist.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce), (max-width: 859px)').matches || !('IntersectionObserver' in window)) return;
  // Als Blob, weil der Server keine Teilabrufe liefert, die Safari für Videos verlangt.
  function load(film) {
    return film.bereit || (film.bereit = fetch(film.dataset.film).then(function (r) { return r.blob(); }).then(function (b) {
      return new Promise(function (ready) {
        film.addEventListener('loadeddata', ready, { once: true });
        film.src = URL.createObjectURL(new Blob([b], { type: 'video/mp4' }));
      });
    }));
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var film = e.target;
      if (!e.isIntersecting) return film.pause();
      load(film).then(function () {
        film.classList.add('is-on');
        if (e.intersectionRatio >= .45 && !film.ended) return film.play();
      }).catch(function () {});   // ohne Film bleibt das Bild stehen
    });
  }, { threshold: [0, .45] });
  document.querySelectorAll('[data-film]').forEach(function (film) { io.observe(film); });
})();
