// Startseite, „Wer darf was“: zeigt je Rolle, welche Zugänge sie ändern, ansehen oder gar nicht sehen darf.
(function () {
  var box = document.querySelector('[data-who]');
  var roles = Array.from(box.querySelectorAll('input')), says = box.querySelectorAll('.st-who__say p');
  var keys = Array.from(box.querySelectorAll('[data-access]'));
  var labels = { edit: 'ansehen und ändern', view: 'nur ansehen', none: 'taucht nicht auf' };
  keys.forEach(function (key) {
    Object.keys(labels).forEach(function (right) {
      var s = document.createElement('span');
      s.className = 'st-keys__s'; s.dataset.right = right; s.textContent = labels[right];
      key.appendChild(s);
    });
  });
  function show() {
    var role = roles.findIndex(function (r) { return r.checked; });
    says.forEach(function (p, i) { p.hidden = i !== role; });
    keys.forEach(function (key) {
      var right = key.dataset.access.split(' ')[role];
      key.className = 'is-' + right;
      key.querySelectorAll('[data-right]').forEach(function (s) { s.hidden = s.dataset.right !== right; });
    });
  }
  box.addEventListener('change', show);
  show();
})();
