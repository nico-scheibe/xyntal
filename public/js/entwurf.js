// Vorschläge: zeigt die zehn Bereiche der angetippten Person
const leute = document.querySelectorAll('.x-leute button');
const werte = document.querySelectorAll('.x-werte div');
leute.forEach(p => p.addEventListener('click', () => {
  leute.forEach(b => b.setAttribute('aria-pressed', b === p));
  p.dataset.werte.split(' ').forEach((w, i) => {
    werte[i].lastElementChild.textContent = w;
    werte[i].classList.toggle('is-stark', w >= 80);
  });
}));
