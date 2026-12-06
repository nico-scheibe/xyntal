// Startseite: Kopieren-Knöpfe im Abschnitt „Claude Code direkt verbinden“ (index.html, css/start.css).
(function () {
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-copy]');
    if (!btn) return;
    var src = document.querySelector(btn.getAttribute('data-copy'));
    if (!src || !navigator.clipboard) return;
    var label = btn.textContent;
    navigator.clipboard.writeText(src.textContent.trim()).then(function () {
      var done = btn.getAttribute('data-done') || label;
      if (document.documentElement.lang === 'en') done = 'Copied';
      btn.textContent = done; btn.classList.add('is-done');
      setTimeout(function () { btn.textContent = label; btn.classList.remove('is-done'); }, 1800);
    });
  });
})();

// Startseite: Bereiche der App als Reiter (Abschnitt „Alles an einem Ort“). Pfeiltasten wechseln den Reiter.
(function () {
  var list = document.querySelector('[data-tabs]'); if (!list) return;
  var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
  function select(t, focus) {
    tabs.forEach(function (x) {
      var on = x === t, pane = document.getElementById(x.getAttribute('aria-controls'));
      x.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) x.removeAttribute('tabindex'); else x.setAttribute('tabindex', '-1');
      if (pane) pane.hidden = !on;
    });
    if (focus) t.focus();
  }
  list.addEventListener('click', function (e) { var t = e.target.closest('[role="tab"]'); if (t) select(t); });
  list.addEventListener('keydown', function (e) {
    var i = tabs.indexOf(document.activeElement); if (i < 0) return;
    var n = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (e.key === 'Home') n = -i; else if (e.key === 'End') n = tabs.length - 1 - i;
    if (n === undefined) return;
    e.preventDefault(); select(tabs[(i + n + tabs.length) % tabs.length], true);
  });
})();
