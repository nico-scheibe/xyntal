// Xyntal – Weihnachts-Look (1. Dezember bis 6. Januar), Aussehen in xmas.css.
// Wird nur vom Lader am Ende von account-menu.js eingebunden; der prüft Datum, ?xmas=1 / ?xmas=0,
// Admin-Seiten, Profilseiten (xyntal.com/name) und eingebettete Ansichten. Läuft ohne Bibliotheken.
// Teile:
//   - Schnee über die ganze Höhe in drei Tiefen (hinten klein und blass, vorn groß, weich und schnell),
//     ein Teil als sechszackige Kristalle, Wind und Taumeln. Vorn wird er über der Textspalte blasser.
//   - Schneedecke am unteren Rand (nicht auf /nachrichten)
//   - Lichterkette an der Unterkante der Kopfzeile
//   - Mütze am Logo; ein Klick darauf lässt es kurz kräftig schneien (statt zur Startseite zu gehen)
//   - Gruß unten links, schließbar (nicht auf /nachrichten)
// Deko fängt keine Klicks ab (außer Mütze und Schließen-Knopf). Bei „Bewegung reduzieren“: kein Schnee,
// keine Animation; Mütze, Lichterkette (ohne Blinken), Schneedecke und Gruß bleiben.
// Bildrate: unter 40 fps über 2 s halbiert die Flocken, ein zweiter Einbruch beendet den Schnee.
(() => {
  if (window.__xyntalXmas) return;
  window.__xyntalXmas = true;
  const root = document.documentElement;
  root.classList.add("xmas");

  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "/xmas.css?v=2";
  // Alles Sichtbare erst, wenn das Aussehen da ist (sonst kurz ungestaltet am Seitenende)
  css.addEventListener("load", start, { once: true });
  document.head.append(css);

  const SVG = "http://www.w3.org/2000/svg";
  const svgEl = (name, attrs) => {
    const el = document.createElementNS(SVG, name);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  };

  function start() {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const en = () => (root.lang || "").toLowerCase().startsWith("en");
    // Auf /nachrichten läge unten das Eingabefeld (.xc-composer): dort keine Schneedecke und kein Gruß
    const chatPage = /^(\/en)?\/nachrichten(\.html)?\/?$/.test(location.pathname);
    const header = document.querySelector("header.nav, .nav") || document.querySelector(".top[data-top], header.top");
    const logo = document.querySelector(".nav .logo") || document.querySelector(".top > .top__logo");
    let burst = () => {};

    // ---------- Lichterkette ----------
    if (header) {
      const box = document.createElement("div");
      box.className = "xmas-lights";
      box.setAttribute("aria-hidden", "true");
      header.append(box);
      const COLORS = ["gold", "red", "sage"];
      let lastW = 0;
      const build = () => {
        const W = Math.round(box.clientWidth);
        if (!W || W === lastW) return;
        lastW = W;
        const step = W < 768 ? 46 : 62;
        const n = Math.max(2, Math.round(W / step));
        const gap = W / n;
        const svg = svgEl("svg", { width: W, height: 22, viewBox: `0 0 ${W} 22` });
        const defs = svgEl("defs", {});
        for (const c of COLORS) {
          const rg = svgEl("radialGradient", { id: `xml-${c}` });
          rg.append(svgEl("stop", { offset: "0", class: `xml-stop xml-${c}` }), svgEl("stop", { offset: "1", class: `xml-stop xml-${c}`, "stop-opacity": "0" }));
          defs.append(rg);
        }
        svg.append(defs);
        let d = "M0 1";
        for (let i = 0; i < n; i++) d += ` Q${(i + 0.5) * gap} 10 ${(i + 1) * gap} 1`;
        svg.append(svgEl("path", { d, class: "xml-cable" }));
        for (let i = 0; i < n; i++) {
          const x = (i + 0.5) * gap, c = COLORS[i % 3];
          const g = svgEl("g", { class: `xml-bulb xml-d${(i * 2) % 5}` });
          g.append(
            svgEl("circle", { cx: x, cy: 13, r: 9, fill: `url(#xml-${c})`, class: "xml-halo" }),
            svgEl("rect", { x: x - 1.6, y: 4.6, width: 3.2, height: 3, rx: 0.8, class: "xml-cap" }),
            svgEl("ellipse", { cx: x, cy: 12.6, rx: 3.2, ry: 4.7, class: `xml-glass xml-${c}` }),
          );
          svg.append(g);
        }
        box.replaceChildren(svg);
      };
      build();
      let t = 0;
      addEventListener("resize", () => { clearTimeout(t); t = setTimeout(build, 150); }, { passive: true });
    }

    // ---------- Mütze am Logo ----------
    if (logo) {
      const hat = document.createElement("span");
      hat.className = "xmas-hat";
      hat.setAttribute("aria-hidden", "true");
      const svg = svgEl("svg", { viewBox: "0 0 40 34", width: 40, height: 34 });
      const defs = svgEl("defs", {});
      const lg = svgEl("linearGradient", { id: "xmh-red", x1: "0", y1: "0", x2: "1", y2: "1" });
      lg.append(svgEl("stop", { offset: "0", "stop-color": "#D9564A" }), svgEl("stop", { offset: "1", "stop-color": "#8F2B25" }));
      defs.append(lg);
      svg.append(
        defs,
        svgEl("path", { d: "M5 26C9 13 17 4 29 5.5C34 6.2 36.5 11 35.5 16C31 12.5 25 14.5 23 26Z", fill: "url(#xmh-red)" }),
        svgEl("rect", { x: 2, y: 22.5, width: 25, height: 8.5, rx: 4.25, fill: "#F4F0E8" }),
        svgEl("circle", { cx: 35.5, cy: 17, r: 4.4, fill: "#F4F0E8" }),
      );
      hat.append(svg);
      logo.append(hat);
      // Klick auf die Mütze: Schneeschauer statt Startseite (nur wenn Schnee läuft)
      hat.addEventListener("click", (e) => {
        if (!root.classList.contains("xmas-snowing")) return;
        e.preventDefault(); e.stopPropagation();
        hat.classList.remove("is-shake"); void hat.offsetWidth; hat.classList.add("is-shake");
        burst();
      });
    }

    // ---------- Schneedecke ----------
    if (!chatPage) {
      const drift = document.createElement("div");
      drift.className = "xmas-drift";
      drift.setAttribute("aria-hidden", "true");
      document.body.append(drift);
      root.classList.add("xmas-drift-on");
    }

    // ---------- Gruß ----------
    // Saison = Jahr des Dezembers (Januar zählt zum Vorjahr), damit der Gruß im nächsten Winter wiederkommt.
    const now = new Date();
    const season = String(now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());
    const BAND_KEY = "xyntal-xmas-band";
    let closed = false;
    try { closed = localStorage.getItem(BAND_KEY) === season; } catch { /* ohne Speicher: Gruß zeigen */ }
    if (!closed && !chatPage) {
      const band = document.createElement("aside");
      band.className = "xmas-band";
      const deco = document.createElement("span");
      deco.className = "xmas-band__deco";
      deco.setAttribute("aria-hidden", "true");
      // Drei Schneeflocken-Zeichen (sechs Arme mit Seitenästen)
      for (let i = 0; i < 3; i++) {
        const s = svgEl("svg", { viewBox: "-12 -12 24 24", class: `xmas-band__flake xmas-band__flake--${i}` });
        for (let a = 0; a < 6; a++) {
          const g = svgEl("g", { transform: `rotate(${a * 60})` });
          g.append(svgEl("path", { d: "M0 0V-10M0 -6L-3 -9M0 -6L3 -9" }));
          s.append(g);
        }
        deco.append(s);
      }
      const body = document.createElement("span");
      body.className = "xmas-band__body";
      const title = document.createElement("strong");
      title.className = "xmas-band__title";
      const sub = document.createElement("span");
      sub.className = "xmas-band__sub";
      body.append(title, sub);
      const close = document.createElement("button");
      close.type = "button";
      close.className = "xmas-band__close";
      close.textContent = "×";
      const label = () => {
        title.textContent = en() ? "Happy holidays" : "Frohe Feiertage";
        sub.textContent = en() ? "from the whole Xyntal team" : "vom ganzen Xyntal-Team";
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
      band.append(deco, body, close);
      document.body.append(band);
      requestAnimationFrame(() => requestAnimationFrame(() => band.classList.add("is-in")));
    }

    // ---------- Schnee ----------
    if (still) return;
    const cv = document.createElement("canvas");
    cv.className = "xmas-snow";
    cv.setAttribute("aria-hidden", "true");
    document.body.append(cv);
    const g = cv.getContext("2d");
    if (!g) { cv.remove(); return; }

    // Vorgezeichnete Formen: weicher Punkt (vorn), Punkt mit festem Kern (hinten/mitte), Kristall
    const sprite = (size, draw) => { const c = document.createElement("canvas"); c.width = c.height = size; draw(c.getContext("2d"), size / 2); return c; };
    const SNOW = "245, 243, 238";
    const SOFT = sprite(64, (x, m) => {
      const gr = x.createRadialGradient(m, m, 0, m, m, m);
      gr.addColorStop(0, `rgba(${SNOW},1)`); gr.addColorStop(0.3, `rgba(${SNOW},.95)`); gr.addColorStop(0.6, `rgba(${SNOW},.45)`); gr.addColorStop(1, `rgba(${SNOW},0)`);
      x.fillStyle = gr; x.fillRect(0, 0, 2 * m, 2 * m);
    });
    const DOT = sprite(32, (x, m) => {
      const gr = x.createRadialGradient(m, m, 0, m, m, m);
      gr.addColorStop(0, `rgba(${SNOW},1)`); gr.addColorStop(0.55, `rgba(${SNOW},.9)`); gr.addColorStop(1, `rgba(${SNOW},0)`);
      x.fillStyle = gr; x.fillRect(0, 0, 2 * m, 2 * m);
    });
    const CRYSTAL = sprite(64, (x, m) => {
      x.translate(m, m); x.strokeStyle = `rgba(${SNOW},1)`; x.lineCap = "round"; x.lineWidth = 3.2;
      for (let a = 0; a < 6; a++) {
        x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -28);
        x.moveTo(0, -12); x.lineTo(-8, -20); x.moveTo(0, -12); x.lineTo(8, -20);
        x.moveTo(0, -20); x.lineTo(-5, -25); x.moveTo(0, -20); x.lineTo(5, -25);
        x.stroke(); x.rotate(Math.PI / 3);
      }
    });

    const mobile = () => innerWidth < 768;
    // Anzahl je Tiefe: hinten, Mitte, vorn, Kristalle
    const plan = () => (mobile() ? [26, 18, 6, 5] : [70, 48, 16, 14]);
    const rnd = (a, b) => a + Math.random() * (b - a);
    let w = 0, h = 0, dpr = 1, flakes = [], raf = 0, last = 0, t = 0, win = null, level = 0;
    if ((navigator.hardwareConcurrency || 8) <= 4) level = 1;

    // L: 0 hinten, 1 Mitte, 2 vorn, 3 Kristall. s: Größe in px, v: Fallen px/s, a: Deckkraft, z: Windanteil
    const make = (L, y) => {
      const m = mobile();
      const f = { L, x: Math.random() * w, y: y == null ? Math.random() * h : y, P: rnd(5, 10), ph: Math.random() * 6.283, rot: Math.random() * 6.283, vr: rnd(-0.6, 0.6) };
      if (L === 0) Object.assign(f, { s: rnd(2, 3.5), v: rnd(18, 32), a: rnd(0.25, 0.45), z: 0.35, sw: rnd(4, 10) });
      else if (L === 1) Object.assign(f, { s: rnd(4, 6.5), v: rnd(36, 58), a: rnd(0.5, 0.75), z: 0.7, sw: rnd(8, 18) });
      else if (L === 2) Object.assign(f, { s: m ? rnd(7, 10) : rnd(10, 16), v: rnd(70, 105), a: rnd(0.4, 0.6), z: 1, sw: rnd(14, 28) });
      else Object.assign(f, { s: m ? rnd(9, 13) : rnd(12, 20), v: rnd(40, 70), a: rnd(0.45, 0.7), z: 0.8, sw: rnd(10, 22) });
      return f;
    };
    const fill = () => {
      const p = plan().map((n) => (level ? Math.ceil(n / 2) : n));
      const keep = [];
      const have = [0, 0, 0, 0];
      for (const f of flakes) { if (f.burst || have[f.L] < p[f.L]) { keep.push(f); if (!f.burst) have[f.L]++; } }
      for (let L = 0; L < 4; L++) while (have[L]++ < p[L]) keep.push(make(L));
      flakes = keep;
    };
    const fit = () => {
      w = cv.clientWidth; h = cv.clientHeight; dpr = Math.min(2, devicePixelRatio || 1);
      const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      fill();
      return w > 0 && h > 0;
    };
    // Lesbarkeit: große Flocken vorn über der mittleren Textspalte (Desktop) bzw. überall (Handy) blasser
    const readable = (f, x) => {
      if (f.L < 2) return 1;
      if (mobile()) return 0.6;
      const k = Math.max(0, 1 - Math.abs(x - w / 2) / (w * 0.38));
      return 1 - 0.55 * k * k * (3 - 2 * k);
    };
    const draw = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      for (const f of flakes) {
        const x = f.x + f.sw * Math.sin((6.283 * t) / f.P + f.ph);
        g.globalAlpha = f.a * readable(f, x);
        if (f.L === 3) {
          const c = Math.cos(f.rot), s = Math.sin(f.rot);
          g.setTransform(dpr * c, dpr * s, -dpr * s, dpr * c, dpr * x, dpr * f.y);
          g.drawImage(CRYSTAL, -f.s / 2, -f.s / 2, f.s, f.s);
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
        } else {
          g.drawImage(f.L === 2 ? SOFT : DOT, x - f.s / 2, f.y - f.s / 2, f.s, f.s);
        }
      }
      g.globalAlpha = 1;
    };
    const frame = (ms) => {
      raf = 0;
      if (document.hidden) return;
      const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0.016;
      last = ms; t += dt;
      // Wind: langsam wechselnde Böen, meist leicht nach rechts
      const wind = 10 + 14 * Math.sin(t / 9) + 6 * Math.sin(t / 3.3);
      let drop = false;
      for (const f of flakes) {
        f.x += wind * f.z * dt; f.y += f.v * dt; f.rot += f.vr * dt;
        if (f.x > w + 30) f.x = -30; else if (f.x < -30) f.x = w + 30;
        if (f.y > h + 20) {
          if (f.burst) { f.gone = true; drop = true; } else Object.assign(f, make(f.L, -20));
        }
      }
      if (drop) flakes = flakes.filter((f) => !f.gone);
      draw();
      if (!win) win = { t0: ms, n: 0 };
      win.n++;
      if (ms - win.t0 >= 2000) {
        const fps = (win.n * 1000) / (ms - win.t0);
        win = null;
        if (fps < 40) {
          if (!level) { level = 1; flakes = flakes.filter((f) => !f.burst); fill(); }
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
      root.classList.remove("xmas-snowing");
      cv.remove();
    }
    // Schneeschauer: zusätzliche Flocken über dem Bildschirm, die unten verschwinden (höchstens 2 Schauer gleichzeitig)
    burst = () => {
      if (!cv.isConnected || flakes.filter((f) => f.burst).length > 200) return;
      const n = mobile() ? 60 : 130;
      for (let i = 0; i < n; i++) {
        const f = make([1, 1, 2, 3][i % 4], rnd(-h * 0.6, -10));
        f.burst = true; f.v *= 1.6; f.a = Math.min(0.85, f.a + 0.15);
        flakes.push(f);
      }
      win = null;
      kick();
    };
    document.addEventListener("visibilitychange", onVis);
    addEventListener("resize", onResize, { passive: true });
    root.classList.add("xmas-snowing");
    if (fit()) kick();
  }
})();
