// Xyntal – Anleitungen: „Auf dieser Seite“ markiert den Abschnitt, der gerade gelesen wird.
(() => {
  const links = [...document.querySelectorAll('.bl-toc a[href^="#"]')];
  if (!links.length || !('IntersectionObserver' in window)) return;
  const byId = new Map(links.map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
  const secs = [...byId.keys()].map((id) => document.getElementById(id)?.closest('section')).filter(Boolean);
  const mark = (id) => links.forEach((a) => a.setAttribute('aria-current', a === byId.get(id) ? 'true' : 'false'));
  const seen = new Set();
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
    const first = secs.find((s) => seen.has(s));
    if (first) mark(first.querySelector('h2').id);
  }, { rootMargin: '-90px 0px -55% 0px' });
  secs.forEach((s) => io.observe(s));
  mark(secs[0].querySelector('h2').id);
})();
// Lesefortschritt oben
(() => {
  const bar = document.querySelector('.bl-progress');
  if (!bar) return;
  let raf = 0;
  const set = () => { raf = 0; const h = document.documentElement.scrollHeight - innerHeight; bar.style.setProperty('--p', h > 0 ? Math.min(1, scrollY / h).toFixed(4) : 0); };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(set); }, { passive: true });
  set();
})();
