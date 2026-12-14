// Xyntal Marketing-Seite (Entwurf): Reveal, Produkt-Tour, Download-Ladezustand, Handy-Menü, Sprache.
// Nur transform/opacity, keine Dauer-Animation. prefers-reduced-motion: alles sofort sichtbar.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const html = document.documentElement;

  /* ---------- Befristete Hinweise (data-until, ISO-Zeit) nach Ablauf ausblenden ---------- */
  document.querySelectorAll("[data-until]").forEach((el) => { const t = Date.parse(el.dataset.until); if (t && Date.now() > t) el.hidden = true; });

  /* ---------- Reveal: Y 24 → 0, Opacity 0 → 1, 600 ms, Geschwister 80 ms versetzt, einmalig ---------- */
  const items = [...document.querySelectorAll("[data-reveal]")];
  const showAll = () => items.forEach((el) => el.classList.add("is-in"));
  if (reduce.matches || !("IntersectionObserver" in window)) {
    showAll();
  } else {
    const io = new IntersectionObserver((entries) => {
      // Alle, die im selben Moment eintreten, nacheinander starten (Zeilen 80 ms versetzt)
      const now = entries.filter((e) => e.isIntersecting).map((e) => e.target)
        .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      now.forEach((el, i) => {
        el.style.setProperty("--d", `${i * 80}ms`);
        el.classList.add("is-in");
        io.unobserve(el);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    items.forEach((el) => io.observe(el));
    // Sicherheitsnetz: Was beim Laden schon oberhalb liegt (Sprung per Anker), sofort zeigen
    addEventListener("load", () => {
      items.forEach((el) => { if (el.getBoundingClientRect().bottom < 0) el.classList.add("is-in"); });
    }, { once: true });
  }

  /* ---------- Produkt-Tour: Screenshot gepinnt (CSS sticky), Zustände per Crossfade ---------- */
  const tour = document.querySelector("[data-tour]");
  if (tour) {
    const shots = [...tour.querySelectorAll("[data-shot]")];
    const steps = [...tour.querySelectorAll("[data-step]")];
    const setActive = (i) => {
      shots.forEach((s, k) => s.classList.toggle("is-active", k === i));
      steps.forEach((s, k) => s.classList.toggle("is-active", k === i));
    };
    // Höhe des Screenshots für die vertikale Mitte (CSS-Variable --shot-h)
    const measure = () => {
      const h = shots[0] && shots[0].offsetHeight;
      if (h) tour.style.setProperty("--shot-h", `${h}px`);
    };
    measure();
    addEventListener("resize", measure, { passive: true });
    if ("ResizeObserver" in window && shots[0]) new ResizeObserver(measure).observe(shots[0]);

    setActive(0);
    if ("IntersectionObserver" in window) {
      // Aktiv ist der Schritt, der die Bildschirmmitte kreuzt
      const sio = new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) setActive(steps.indexOf(e.target)); });
      }, { rootMargin: "-50% 0px -50% 0px", threshold: 0 });
      steps.forEach((s) => sio.observe(s));
    }
  }

  /* ---------- Download: „wird geladen“ mit Kreisel im Knopf, ohne Layoutsprung ---------- */
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-download]");
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.classList.contains("is-loading")) { e.preventDefault(); return; }
    a.classList.add("is-loading");
    a.setAttribute("aria-busy", "true");
    const label = a.querySelector(".btn__label");
    let live = document.getElementById("v2-live");
    if (!live) {
      live = document.createElement("p");
      live.id = "v2-live"; live.className = "sr-only"; live.setAttribute("role", "status");
      document.body.append(live);
    }
    const say = (de, en) => (window.XyntalI18n && window.XyntalI18n.get() === "en" ? en : de);
    live.textContent = say("Download wird gestartet …", "Starting download …");
    // Der Browser lädt die Datei im Hintergrund; die Seite bleibt. Nach ein paar Sekunden zurücksetzen.
    setTimeout(() => {
      a.classList.remove("is-loading");
      a.removeAttribute("aria-busy");
      live.textContent = say("Download gestartet. Schau in deinen Downloads-Ordner.", "Download started. Check your downloads folder.");
      if (label) label.removeAttribute("aria-hidden");
    }, 4000);
  });
  // Zurück aus dem Verlauf (bfcache): keinen hängenden Ladezustand zeigen
  addEventListener("pageshow", () => document.querySelectorAll("[data-download].is-loading").forEach((a) => { a.classList.remove("is-loading"); a.removeAttribute("aria-busy"); }));

  /* ---------- Handy-Menü ---------- */
  const nav = document.querySelector("[data-nav]");
  const toggle = document.querySelector("[data-nav-toggle]");
  if (nav && toggle) {
    const close = () => { nav.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false"); };
    toggle.addEventListener("click", () => {
      const open = !nav.classList.contains("is-open");
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
    });
    nav.addEventListener("click", (e) => { if (e.target.closest(".v2-nav__links a")) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("is-open")) { close(); toggle.focus(); } });
  }

  /* ---------- Sprache (DE/EN in der Fußzeile, nutzt i18n.js) ---------- */
  const sync = () => {
    const lang = (window.XyntalI18n && window.XyntalI18n.get()) || html.lang || "de";
    document.querySelectorAll(".v2-lang [data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".v2-lang [data-lang]");
    if (b && window.XyntalI18n) { window.XyntalI18n.set(b.dataset.lang); sync(); }
  });
  document.addEventListener("xyntal:lang", sync);
  sync();
})();
