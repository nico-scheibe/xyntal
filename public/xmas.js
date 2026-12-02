// Xyntal – Weihnachts-Look (1. Dezember bis 6. Januar), Aussehen in xmas.css.
// Wird nur vom Lader am Ende von account-menu.js eingebunden; der prüft Datum, ?xmas=1 / ?xmas=0,
// Admin-Seiten, Profilseiten (xyntal.com/name) und eingebettete Ansichten. Läuft ohne Bibliotheken.
// Drei Teile: leiser Schnee im oberen Bildschirmteil (Canvas, fängt keine Klicks), ein kleiner
// goldener Stern am Logo (nur CSS über html.xmas) und ein schließbarer Gruß unten links (nicht auf /nachrichten).
// Schnee nach dem Vorbild des Schnee-Designs der freien Seite (page-canvas.js, startSnow), aber deutlich
// weniger und leiser: Desktop 34, Handy (Breite < 768) 14 Flocken. Bei „Bewegung reduzieren“ kein Schnee.
(() => {
  if (window.__xyntalXmas) return;
  window.__xyntalXmas = true;
  const root = document.documentElement;
  root.classList.add("xmas");

  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "/xmas.css?v=1";
  // Gruß und Schnee erst, wenn das Aussehen da ist (sonst kurz ungestaltet am Seitenende)
  css.addEventListener("load", start, { once: true });
  document.head.append(css);

  function start() {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const en = () => (root.lang || "").toLowerCase().startsWith("en");

    // ---- Gruß: schmale Leiste unten links, geschlossen bleibt sie für diese Saison zu ----
    // Saison = Jahr des Dezembers (Januar zählt zum Vorjahr), damit der Gruß im nächsten Winter wiederkommt.
    const now = new Date();
    const season = String(now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());
    const BAND_KEY = "xyntal-xmas-band";
    let closed = false;
    try { closed = localStorage.getItem(BAND_KEY) === season; } catch { /* ohne Speicher: Gruß zeigen */ }
    // Nicht auf /nachrichten: dort läge der Gruß am Handy über dem Eingabefeld (.xc-composer)
    const chatPage = /^(\/en)?\/nachrichten(\.html)?\/?$/.test(location.pathname);
    if (!closed && !chatPage) {
      const band = document.createElement("aside");
      band.className = "xmas-band";
      band.setAttribute("role", "note");
      const star = document.createElement("span");
      star.className = "xmas-band__star";
      star.setAttribute("aria-hidden", "true");
      const text = document.createElement("span");
      text.className = "xmas-band__text";
      const close = document.createElement("button");
      close.type = "button";
      close.className = "xmas-band__close";
      close.textContent = "×";
      const label = () => {
        text.textContent = en() ? "Happy holidays from the Xyntal team" : "Frohe Feiertage vom Xyntal-Team";
        close.setAttribute("aria-label", en() ? "Close greeting" : "Gruß schließen");
        band.setAttribute("aria-label", en() ? "Holiday greeting" : "Feiertagsgruß");
      };
      label();
      // Sprachwechsel (i18n.js setzt html[lang]): Text mitziehen
      if (typeof MutationObserver === "function") new MutationObserver(label).observe(root, { attributes: true, attributeFilter: ["lang"] });
      close.addEventListener("click", () => {
        try { localStorage.setItem(BAND_KEY, season); } catch { /* ohne Speicher: nur für diese Seite zu */ }
        band.remove();
      });
      band.append(star, text, close);
      document.body.append(band);
      // Einblenden erst nach dem ersten Zeichnen (ohne Bewegung: sofort sichtbar, siehe xmas.css)
      requestAnimationFrame(() => requestAnimationFrame(() => band.classList.add("is-in")));
    }

    // ---- Schnee ----
    if (still) return;
    const cv = document.createElement("canvas");
    cv.className = "xmas-snow";
    cv.setAttribute("aria-hidden", "true");
    document.body.append(cv);
    const g = cv.getContext("2d");
    if (!g) { cv.remove(); return; }

    const count = () => (innerWidth < 768 ? 14 : 34);
    let w = 0, h = 0, dpr = 1, flakes = [], raf = 0, last = 0, t = 0, win = null, level = 0;
    if ((navigator.hardwareConcurrency || 8) <= 4) level = 1;

    // Flocke: Durchmesser 1,5–3,5 px, Fallen 14–34 px/s, Deckkraft 0,25–0,6 (cremefarben wie der Text, #EDE8DD)
    const flake = (y) => {
      const k = Math.random();
      const r = 0.75 + k;
      return { x: Math.random() * w, y: y == null ? Math.random() * h : y, r, v: 14 + 20 * k, a: 0.25 + 0.35 * k, P: 7 + Math.random() * 5, ph: Math.random() * 6.283 };
    };
    const fit = () => {
      w = cv.clientWidth; h = cv.clientHeight; dpr = Math.min(2, devicePixelRatio || 1);
      const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      const n = level ? Math.ceil(count() / 2) : count();
      if (flakes.length > n) flakes.length = n;
      while (flakes.length < n) flakes.push(flake());
      return w > 0 && h > 0;
    };
    const draw = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      for (const f of flakes) {
        const x = f.x + 14 * Math.sin((6.283 * t) / f.P + f.ph);
        g.beginPath(); g.arc(x, f.y, f.r, 0, 6.283);
        g.fillStyle = `rgba(237,232,221,${f.a.toFixed(2)})`; g.fill();
      }
    };
    const frame = (ms) => {
      raf = 0;
      if (document.hidden) return;
      const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0.016;
      last = ms; t += dt;
      for (const f of flakes) {
        f.x += 4 * dt; f.y += f.v * dt;
        if (f.x > w + 20) f.x = -20;
        // Unten blendet xmas.css den Schnee aus; dort oben neu starten
        if (f.y > h * 0.8) Object.assign(f, flake(-6));
      }
      draw();
      // Bildrate je 2 s messen: erster Einbruch halbiert die Flocken, zweiter beendet den Schnee
      if (!win) win = { t0: ms, n: 0 };
      win.n++;
      if (ms - win.t0 >= 2000) {
        const fps = (win.n * 1000) / (ms - win.t0);
        win = null;
        if (fps < 40) {
          if (!level) { level = 1; flakes.length = Math.ceil(flakes.length / 2); }
          else { stop(); return; }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    const kick = () => { if (!raf && !document.hidden && cv.isConnected) { last = 0; win = null; raf = requestAnimationFrame(frame); } };
    const onVis = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); };
    const onResize = () => { fit(); kick(); };
    function stop() {
      cancelAnimationFrame(raf); raf = 0;
      document.removeEventListener("visibilitychange", onVis);
      removeEventListener("resize", onResize);
      cv.remove();
    }
    document.addEventListener("visibilitychange", onVis);
    addEventListener("resize", onResize, { passive: true });
    if (fit()) kick();
  }
})();
