// Xyntal – Weihnachts-Look (1. Dezember bis 6. Januar), Aussehen in xmas.css.
// Wird nur vom Lader am Ende von account-menu.js eingebunden; der prüft Datum, ?xmas=1 / ?xmas=0,
// Admin-Seiten, Profilseiten (xyntal.com/name) und eingebettete Ansichten. Läuft ohne Bibliotheken.
// Leitidee (Vorgabe ux-designer): Warmes Gold ist die einzige Lichtquelle. Die Lichterkette schaltet sich
// ein, ihr Schein fällt auf die Seite, dann beginnt der Schnee. Schnee bleibt am Seitenende liegen.
// Teile:
//   - Lichterkette an der Unterkante der Kopfzeile, Lichtschein darunter
//   - Weihnachts-Logo als animiertes WebP im Logo-Link (Platz reserviert, Navigation rückt mit)
//   - Schnee in drei Tiefen (hinten klein/blass, Mitte, vorn groß und unscharf), vorn über der Textspalte blasser
//   - Schneedecke mit Weihnachtsdorf (Menschen, Netzwerk-Linien) und kleinem Wald um eine geschmückte Tanne
//     oben in footer.foot (nicht auf /nachrichten)
//   - Grußkarte unten links, blendet sich nach 8 s (Handy 6 s) aus (nicht auf /nachrichten)
// Deko fängt keine Klicks ab (außer dem Schließen-Knopf; das Logo-Bild gehört zum Logo-Link).
// Bewegung reduzieren: kein Schnee, kein Einschalten, kein Funkeln; Logo als Standbild; der Rest steht still da.
// Bildrate: unter 40 fps über 2 s halbiert die Flocken, ein zweiter Einbruch beendet den Schnee.
(() => {
  // ---- Geschenke der Startseite ----
  // Rabattcodes stehen nicht in dieser Datei: Sie kommen vom Server über public/xmas-gifts.js (Haken unten,
  // window.XyntalXmasGifts.open). Ohne dieses Skript zeigt ein Geschenk nur einen Gruß („Schau bald wieder rein“),
  // ab 25.12. (Ende 24.12., 23:59 Uhr Berlin) „Die Aktion ist vorbei“. Zum Testen der Karte: /?xmas=1&gift=1
  // zeigt einen offensichtlichen Platzhalter („DEMO-CODE“), keinen echten Code.
  // Auf true, sobald public/xmas-gifts.js existiert (sonst gäbe es live einen 404).
  const LOAD_GIFTS_SCRIPT = true;

  if (window.__xyntalXmas) return;
  window.__xyntalXmas = true;
  const root = document.documentElement;
  root.classList.add("xmas");

  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "/xmas.css?v=18-logo";
  // Alles Sichtbare erst, wenn das Aussehen da ist (sonst kurz ungestaltet am Seitenende)
  css.addEventListener("load", start, { once: true });
  document.head.append(css);

  const SVG = "http://www.w3.org/2000/svg";
  const svgEl = (name, attrs) => {
    const el = document.createElementNS(SVG, name);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  // Endlos-Animationen außerhalb des Bildes anhalten (xmas.css: .xm-off) – SVG-Animationen zeichnen sonst jedes Bild neu
  const pauseOffscreen = (el) => {
    if (typeof IntersectionObserver !== "function") return;
    new IntersectionObserver((es) => { for (const e of es) e.target.classList.toggle("xm-off", !e.isIntersecting); }).observe(el);
  };
  // Funkeln: je Licht eigene Dauer 3,6–6,4 s und zufälliger (negativer) Start
  const twinkle = (el) => {
    const d = rnd(3.6, 6.4);
    el.style.setProperty("--tw", `${d.toFixed(2)}s`);
    el.style.setProperty("--ts", `${(-Math.random() * d).toFixed(2)}s`);
  };

  function start() {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = () => innerWidth < 768;
    const en = () => (root.lang || "").toLowerCase().startsWith("en");
    // Auf /nachrichten liegt unten das Eingabefeld (.xc-composer): dort keine Szene und kein Gruß
    const chatPage = /^(\/en)?\/nachrichten(\.html)?\/?$/.test(location.pathname);
    const home = location.pathname === "/" || location.pathname === "/en" || location.pathname === "/index.html";
    const header = document.querySelector("header.nav, .nav") || document.querySelector(".top[data-top], header.top");
    const logo = document.querySelector(".nav .logo") || document.querySelector(".top > .top__logo");

    // ---------- Lichterkette ----------
    // Desktop / Handy (< 768): Höhe 30/24, Abstand 56/40, Durchhang 12/9, Glas 9×13 / 7×10,
    // Fassung 4×4 / 3×3, Schein-Radius 14/11. Einschalten 400 ms nach dem Laden von links nach rechts.
    // nico 13.12.2026: keine Lichterkette mehr (auch nicht auf der Startseite)
    if (header && false) {
      const box = document.createElement("div");
      box.className = "xmas-lights";
      box.setAttribute("aria-hidden", "true");
      header.append(box);
      const ORDER = ["gold", "red", "gold", "sage"];
      const ON_AT = 400, STEP = 35, ON_DUR = 260;
      let lit = still, lastW = 0, lastM = null;
      const build = () => {
        const W = Math.round(box.clientWidth), m = mobile();
        if (!W || (W === lastW && m === lastM)) return;
        lastW = W; lastM = m;
        const P = m ? { h: 24, gap: 40, sag: 9, gw: 7, gh: 10, cap: 3, r: 11, hw: 2, hh: 3 } : { h: 30, gap: 56, sag: 12, gw: 9, gh: 13, cap: 4, r: 14, hw: 2.4, hh: 4 };
        const n = Math.max(2, Math.round(W / P.gap));
        const gap = W / n;
        const svg = svgEl("svg", { width: W, height: P.h, viewBox: `0 0 ${W} ${P.h}` });
        const defs = svgEl("defs", {});
        for (const c of ["gold", "red", "sage"]) {
          const rg = svgEl("radialGradient", { id: `xml-${c}` });
          rg.append(svgEl("stop", { offset: "0", class: `xml-stop xml-${c}` }), svgEl("stop", { offset: "1", class: `xml-stop xml-${c}`, "stop-opacity": "0" }));
          defs.append(rg);
        }
        svg.append(defs);
        // Quadratische Bögen: Kontrollpunkt bei 2 × Durchhang, tiefster Punkt in der Mitte = Durchhang
        const top = 0.75, low = top + P.sag;
        let d = `M0 ${top}`;
        for (let i = 0; i < n; i++) d += ` Q${(i + 0.5) * gap} ${top + 2 * P.sag} ${(i + 1) * gap} ${top}`;
        const halos = svgEl("g", { class: "xml-halos" });
        svg.append(halos, svgEl("path", { d, class: "xml-cable" }));
        const cy = low + P.cap + P.gh / 2;
        for (let i = 0; i < n; i++) {
          const x = (i + 0.5) * gap, c = ORDER[i % 4];
          const halo = svgEl("circle", { cx: x, cy, r: P.r, fill: `url(#xml-${c})`, class: "xml-halo" });
          const lamp = svgEl("g", { class: "xml-lamp" });
          lamp.append(
            svgEl("ellipse", { cx: x, cy, rx: P.gw / 2, ry: P.gh / 2, class: `xml-glass xml-${c}` }),
            svgEl("ellipse", { cx: x - 1.5, cy: cy - 2, rx: P.hw / 2, ry: P.hh / 2, class: "xml-shine" }),
          );
          for (const el of [halo, lamp]) { el.style.setProperty("--d", `${ON_AT + i * STEP}ms`); twinkle(el); }
          halos.append(halo);
          svg.append(svgEl("rect", { x: x - P.cap / 2, y: low, width: P.cap, height: P.cap, rx: 0.6, class: "xml-cap" }), lamp);
        }
        if (lit) svg.classList.add("is-lit");
        box.replaceChildren(svg);
        // Nach dem Einschalten (letzte Birne fertig) ins Funkeln wechseln
        if (!lit) setTimeout(() => { lit = true; box.querySelector("svg")?.classList.add("is-lit"); }, ON_AT + n * STEP + ON_DUR + 20);
      };
      build();
      pauseOffscreen(box);
      let rt = 0;
      addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(build, 150); }, { passive: true });

      // Lichtschein unter der Kopfzeile: fest, volle Breite, unter dem Schnee
      const wash = document.createElement("div");
      wash.className = "xmas-wash";
      wash.setAttribute("aria-hidden", "true");
      const place = () => { wash.style.top = `${Math.round(header.getBoundingClientRect().height)}px`; };
      place();
      document.body.append(wash);
      addEventListener("resize", place, { passive: true });
      // Startseite: Kopfzeile fährt beim Scrollen weg (.top.is-away) – der Schein mit
      if (typeof MutationObserver === "function") {
        const sync = () => wash.classList.toggle("is-away", header.classList.contains("is-away"));
        new MutationObserver(sync).observe(header, { attributes: true, attributeFilter: ["class"] });
        sync();
      }
      if (still) wash.classList.add("is-on");
      else setTimeout(() => wash.classList.add("is-on"), ON_AT);
    }

    // ---------- Weihnachts-Logo (animiertes WebP) ----------
    // Das Bild steht im Logo-Link an Stelle von Symbol und Wortmarke; der Link ist so breit wie das Bild,
    // die Navigation rückt mit (Größen in xmas.css). Klick führt zur Startseite, der Name kommt aus aria-label.
    // Hintergrund im Bild ist #111, fast der Seitengrund; lighten lässt ihn über hellerem Grund verschwinden.
    // Bewegung reduzieren: nur das Standbild (JPG), das animierte Bild wird nicht geladen.
    // nico 14.12.2026: neues Logo „XYNTAL“ überall, auch auf der Startseite – kein Weihnachts-Logo mehr
    if (logo && false) {
      const img = document.createElement("img");
      img.className = "xmas-logo";
      img.src = still ? "/assets/xmas/logo-poster.jpg?v=1" : "/assets/xmas/logo.webp?v=1";
      img.alt = "";
      img.width = 264; img.height = 100;
      img.setAttribute("aria-hidden", "true");
      img.decoding = "async";
      img.draggable = false;
      logo.append(img);
      logo.classList.add("xmas-logo-on");
      // Filter, der den dunklen Bildgrund (#111) durchsichtig macht (xmas.css) – auf allen Seiten, damit das Logo
      // auf jedem Kopfzeilen-Grund (durchsichtig, Glas, Blau, Grau) gleich aussieht und kein Kasten bleibt
      if (!document.getElementById("xmas-logo-key")) {
        const fs = svgEl("svg", { width: "0", height: "0", "aria-hidden": "true", focusable: "false" });
        fs.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
        const f = svgEl("filter", { id: "xmas-logo-key", "color-interpolation-filters": "sRGB" });
        f.append(svgEl("feColorMatrix", { type: "matrix", values: "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  2 2 2 0 -0.42" }));
        fs.append(f);
        document.body.append(fs);
      }
    }

    // Profilseiten (xyntal.com/name): nur die Kopfzeile wie auf allen Seiten (Lichterkette, Logo);
    // kein Schnee, keine Szene, kein Gruß – Schnee ist dort ein exklusives Kartendesign.
    if (window.__xyntalXmasHeaderOnly) return;

    // ---------- Karte (Dialog) – auch für public/xmas-gifts.js: window.XyntalXmas.openCard(opts) ----------
    // opts: title, text, code?, fine?, ctaHref? (nur Adressen dieser Website, z. B. „/preise“; geprüft per URL-Parser), ctaLabel?,
    // returnFocus? (Element, das nach dem Schließen den Fokus bekommt). Alle Texte nur über textContent.
    // Schließen: ×, Esc, Klick daneben. Fokus bleibt in der Karte (Tab läuft im Kreis).
    let dlg = null, ret = null;
    const cardOpen = () => !!dlg;
    const closeCard = () => {
      if (!dlg) return;
      document.removeEventListener("keydown", onCardKey, true);
      dlg.remove(); dlg = null;
      const r = ret; ret = null;
      if (r && r.isConnected) {
        if (r.classList && r.classList.contains("xmas-gift")) r.classList.remove("is-open");
        if (typeof r.focus === "function") r.focus();
      }
    };
    const onCardKey = (e) => {
      if (!dlg) return;
      if (e.key === "Escape") { e.preventDefault(); closeCard(); return; }
      if (e.key !== "Tab") return;
      const f = [...dlg.querySelectorAll("button, a[href]")];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!dlg.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    };
    const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = String(text); return n; };
    const openCard = (opts = {}) => {
      if (dlg) closeCard();
      const E = en();
      ret = opts.returnFocus || document.activeElement;
      dlg = mk("div", "xmas-gift-dlg");
      const back = mk("div", "xmas-gift-dlg__back");
      back.addEventListener("click", closeCard);
      const card = mk("div", "xmas-gift-card");
      card.setAttribute("role", "dialog");
      card.setAttribute("aria-modal", "true");
      card.setAttribute("aria-labelledby", "xmas-gift-title");
      const x = mk("button", "xmas-gift-card__close", "×");
      x.type = "button";
      x.setAttribute("aria-label", E ? "Close" : "Schließen");
      x.addEventListener("click", closeCard);
      const title = mk("h2", "xmas-gift-card__title", opts.title || "");
      title.id = "xmas-gift-title";
      card.append(x, title);
      if (opts.text) card.append(mk("p", "xmas-gift-card__text", opts.text));
      let focusFirst = x;
      if (opts.code) {
        const codeText = String(opts.code);
        const row = mk("div", "xmas-gift-card__row");
        const code = mk("span", "xmas-gift-card__code", codeText);
        const copy = mk("button", "xmas-gift-card__copy", E ? "Copy" : "Kopieren");
        copy.type = "button";
        const done = (ok) => {
          copy.textContent = ok ? (E ? "Copied" : "Kopiert") : (E ? "Selected – press Ctrl/⌘+C" : "Markiert – Strg/⌘+C");
          setTimeout(() => { if (copy.isConnected) copy.textContent = E ? "Copy" : "Kopieren"; }, 2400);
        };
        const select = () => { const r = document.createRange(); r.selectNodeContents(code); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
        copy.addEventListener("click", () => {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(codeText).then(() => done(true), () => { select(); done(false); });
          else { select(); done(false); }
        });
        row.append(code, copy);
        card.append(row);
        focusFirst = copy;
      }
      if (opts.fine) card.append(mk("p", "xmas-gift-card__fine", opts.fine));
      // Prüfung per URL-Parser (Regex ließ sich mit „/\\host“ oder „/\t/host“ umgehen): nur gleiche Herkunft, nur http(s)
      let href = null;
      // Protokoll-relativ („//host“, auch als Pfad „//host“ nach dem Parsen) wird verworfen.
      if (typeof opts.ctaHref === "string" && !/^\s*[\/\\]{2}/.test(opts.ctaHref)) {
        try {
          const u = new URL(opts.ctaHref, location.origin);
          if (u.origin === location.origin && /^https?:$/.test(u.protocol) && !u.pathname.startsWith("//")) href = u.pathname + u.search + u.hash;
        } catch { /* ungültige Adresse: kein Link */ }
      }
      if (href) {
        const a = mk("a", "xmas-gift-card__cta", opts.ctaLabel || (E ? "View plans" : "Tarife ansehen"));
        a.href = href;
        card.append(a);
      }
      dlg.append(back, card);
      document.body.append(dlg);
      // Vom Geschenk aus aufgehen (.9 → 1, 320 ms), wenn die Karte zu einem Geschenk gehört
      if (ret && ret.classList && ret.classList.contains("xmas-gift")) {
        const gr = ret.getBoundingClientRect(), cr = card.getBoundingClientRect();
        card.style.transformOrigin = `${Math.round(gr.left + gr.width / 2 - cr.left)}px ${Math.round(gr.top + gr.height / 2 - cr.top)}px`;
        card.classList.add("is-grow");
      }
      document.addEventListener("keydown", onCardKey, true);
      focusFirst.focus();
      return { close: closeCard };
    };
    window.XyntalXmas = { openCard };

    // ---------- Startseite: Lichtbaum mit Geschenken ----------
    // Den Baum zeichnet js/hero-gl.js mit js/xmas-tree-gl.js (Canvas hinter dem Text). Hier stehen die Geschenke als
    // echte Knöpfe: Lage aus dem Ereignis „xmas:tree“ (phase „layout“: Fuß des Baums), Einblenden bei phase „gifts“.
    // Geht kein Canvas (phase „none“ oder nach 4 s nichts gehört): SVG-Baum als Ersatz, Geschenke sofort da.
    const heroEl = document.querySelector(".hero[data-hero]");
    const homePath = /^\/(en\/?)?(index\.html)?$/.test(location.pathname);
    if (heroEl && homePath && root.classList.contains("xmas-hero")) {
      const gifts = document.createElement("div");
      gifts.className = "xmas-gifts";
      // Größen Desktop / Handy (Breite × Höhe des SVG), Lage relativ zum Baumfuß (bx, by): Mitte x, Unterkante y;
      // z: vordere Reihe (1, 3) liegt über der hinteren (0, 2). Zeichnung: giftSvg (3/4-Ansicht, unten in dieser Datei).
      // Unterkante = Unterkante des SVG; das Geschenk selbst steht 6 viewBox-Einheiten darüber (Platz für den Schatten),
      // die hintere Reihe deshalb etwas tiefer als in der Vorgabe, damit sie im Schnee steht statt darüber zu schweben.
      // Trefferflächen (mind. 48 px): Ist der Knopf breiter als das Geschenk, wächst er bei der vorderen Reihe („al“)
      // nach rechts statt zu beiden Seiten – so überlappen sie sich am Handy nicht und hinten bleibt genug frei.
      const GIFTS = [
        { d: [84, 56], dp: [-104, -2], m: [55, 36], mp: [-71, 2], z: 1 },
        { d: [60, 72], dp: [-44, 9], m: [39, 47], mp: [-24, 6], z: 2, al: "start" },
        { d: [50, 72], dp: [44, -6], m: [33, 47], mp: [28.5, -2], z: 1 },
        { d: [50, 62], dp: [96, 7], m: [33, 40], mp: [78, 5], z: 2, al: "start" },
      ];
      const opened = new Set();
      const btns = GIFTS.map((g, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `xmas-gift xmas-gift--${i}`;
        b.dataset.giftIndex = String(i);
        b.style.setProperty("--gw", `${g.d[0]}px`); b.style.setProperty("--gh", `${g.d[1]}px`);
        b.style.setProperty("--gwm", `${g.m[0]}px`); b.style.setProperty("--ghm", `${g.m[1]}px`);
        b.style.zIndex = String(g.z);
        // Geschenk-Zeichnung: nur feste Werte aus GIFT_SPEC, keine Daten von außen
        b.innerHTML = `<span class="xmas-gift__box">${giftSvg(i)}</span>`;
        gifts.append(b);
        return b;
      });
      const label = () => btns.forEach((b, i) => {
        const o = opened.has(i), n = i + 1;
        b.setAttribute("aria-label", en() ? (o ? `View gift ${n}` : `Open gift ${n}`) : (o ? `Geschenk ${n} ansehen` : `Geschenk ${n} öffnen`));
      });
      label();
      if (typeof MutationObserver === "function") new MutationObserver(label).observe(root, { attributes: true, attributeFilter: ["lang"] });
      heroEl.append(gifts);
      // Rabatte je Konto (andere Sitzung): xmas-gifts.js einmal nachladen, fester Pfad
      if (LOAD_GIFTS_SCRIPT && !document.querySelector('script[data-xmas-gifts]')) {
        const gs = document.createElement("script");
        gs.src = "/xmas-gifts.js?v=4";
        gs.defer = true;
        gs.dataset.xmasGifts = "";
        document.head.append(gs);
      }

      // Lage: hintere Reihe (0, 2) etwas höher, vordere (1, 3) tiefer, alle auf dem Schneehügel (.xmas-gifts::before).
      // Der Hinweis von xmas-gifts.js steht unter dem Hügel. Den Fußpunkt bekommt auch der Hero-Hintergrund
      // (--xm-fx/--xm-fy, css/neu.css: Baumschein, Boden). Ragt ein Geschenk in die Überschrift (.hero__l--c/--d),
      // wird die ganze Gruppe um den Fußpunkt verkleinert (.9, .8, .75); reicht das nicht, rückt sie waagerecht vom Text weg
      // (und am Rand zuletzt bis 8 px tiefer).
      // Glyphen-Rahmen: je Zeichen Breite aus Range, Höhe aus der Tinte (canvas measureText), ohne die Aufsteige-
      // Verschiebung der Spans (.hero__l > span, translate3d bis .go). Ohne measureText-Werte: ganze Zeichenbox.
      let inkCtx = null;
      const glyphBoxes = (hr) => {
        const out = [];
        if (!inkCtx) inkCtx = document.createElement("canvas").getContext("2d");
        heroEl.querySelectorAll(".hero__l--c, .hero__l--d").forEach((line) => {
          const span = line.firstElementChild;
          if (!span) return;
          const lr = line.getBoundingClientRect(), cs = getComputedStyle(span);
          const lift = span.getBoundingClientRect().top - (lr.top + (parseFloat(getComputedStyle(line).paddingTop) || 0));
          if (inkCtx) inkCtx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          const walk = document.createTreeWalker(span, NodeFilter.SHOW_TEXT), rg = document.createRange();
          for (let n = walk.nextNode(); n; n = walk.nextNode()) {
            for (let c = 0; c < n.length; c++) {
              const ch = n.data[c];
              if (/\s/.test(ch)) continue;
              rg.setStart(n, c); rg.setEnd(n, c + 1);
              const r = rg.getBoundingClientRect();
              if (!r.width) continue;
              let t = r.top - lift, b = r.bottom - lift;
              const m = inkCtx && inkCtx.measureText(ch);
              if (m && m.fontBoundingBoxAscent && Number.isFinite(m.actualBoundingBoxAscent)) {
                const base = t + m.fontBoundingBoxAscent;
                t = base - m.actualBoundingBoxAscent; b = base + m.actualBoundingBoxDescent;
              }
              out.push([r.left - hr.left - 1, t - hr.top - 2, r.right - hr.left + 1, b - hr.top + 2]);
            }
          }
        });
        return out;
      };
      let lay = null;
      const position = (d) => {
        lay = d;
        const ph = !!d.phone;
        heroEl.style.setProperty("--xm-fx", `${Math.round(d.bx)}px`);
        heroEl.style.setProperty("--xm-fy", `${Math.round(d.by)}px`);
        const C = ph ? { l: -112, w: 224, t: -66, h: 76 } : { l: -170, w: 310, t: -100, h: 114 };
        const left = Math.round(d.bx + C.l), top = Math.round(d.by + C.t), bottom = d.by + C.t + C.h;
        Object.assign(gifts.style, { left: `${left}px`, top: `${top}px`, width: `${C.w}px`, height: `${C.h}px` });
        gifts.classList.toggle("is-row", ph);   // Handy (xmas-gifts.css setzt den Hinweis dann enger darunter)
        const at = (i) => { const g = GIFTS[i], sz = ph ? g.m : g.d, p = ph ? g.mp : g.dp; return { g, sz, cx: d.bx + p[0], gb: d.by + p[1] }; };
        const boxes = btns.map((b, i) => { const q = at(i); return [q.cx - q.sz[0] / 2, q.gb - q.sz[1], q.cx + q.sz[0] / 2, q.gb]; });
        // Zusammenstoß mit der Überschrift: gegen die Glyphen von .hero__l--c/--d, nicht gegen die Zeilenbox
        const hr = heroEl.getBoundingClientRect();
        const ink = glyphBoxes(hr);
        const place = (k, sx, sy = 0) => boxes.map((q) => [d.bx + (q[0] - d.bx) * k + sx, d.by + (q[1] - d.by) * k + sy, d.bx + (q[2] - d.bx) * k + sx, d.by + (q[3] - d.by) * k + sy]);
        const hitsAt = (k, sx, sy = 0) => place(k, sx, sy).filter((q) => ink.some((r) => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]));
        // Knöpfe: auch verkleinert mind. 48 × 48 auf dem Bildschirm, SVG unten bündig. Die vordere Reihe (1, 3) liegt
        // über der hinteren (0, 2); ragt sie in den Knopf eines hinteren Geschenks, rückt dieser nach links, solange
        // das Geschenk ganz im Knopf bleibt – jedes behält so mind. 48 × 48 frei (etwas Reserve für Rundung).
        const buttons = (k) => {
          const min = 48.5 / k, R = btns.map((b, i) => {
            const q = at(i), w = Math.max(min, q.sz[0]), start = !!q.g.al && w > q.sz[0];
            return { q, w, h: Math.max(min, q.sz[1]), start, l: start ? q.cx - q.sz[0] / 2 : q.cx - w / 2 };
          });
          [[0, 1], [2, 3]].forEach(([i, j]) => {
            const back = R[i], front = R[j], over = back.l + back.w - front.l;
            const need = over - (back.w - 49 / k);   // so viel fehlt an freier Breite
            if (need > 0) back.l -= Math.min(need, back.l + back.w - (back.q.cx + back.q.sz[0] / 2));
          });
          return R;
        };
        let k = 1, sx = 0, sy = 0;
        for (const f of [1, 0.9, 0.8, 0.75]) { k = f; if (!hitsAt(f, 0).length) break; }
        const R = buttons(k);
        // Bei .75 noch Zusammenstoß: Gruppe waagerecht vom Text weg schieben, Knöpfe bleiben 8 px vor dem Rand
        if (hitsAt(k, 0).length) {
          // Richtung: weg von der Mitte der Überschrift (sie steht links, der Baum rechts)
          const mid = (Math.min(...ink.map((r) => r[0])) + Math.max(...ink.map((r) => r[2]))) / 2;
          const dir = mid <= d.bx ? 1 : -1;
          const xs = R.flatMap((r) => [d.bx + (r.l - d.bx) * k, d.bx + (r.l + r.w - d.bx) * k]);
          const room = dir > 0 ? hr.width - 8 - Math.max(...xs) : Math.min(...xs) - 8;
          for (let m = 2; m <= Math.max(0, room); m += 2) { sx = dir * m; if (!hitsAt(k, sx).length) break; }
          // Rand erreicht und noch immer Zusammenstoß (schmale Fenster): bis 8 px tiefer – der Hinweis darunter
          // bleibt über der Trennlinie von .hero__foot (40 px unter dem Fuß)
          for (let m = 1; m <= 8 && hitsAt(k, sx, sy).length; m++) sy = m;
        }
        btns.forEach((b, i) => {
          const r = R[i];
          b.style.left = `${(r.l - d.bx - C.l).toFixed(1)}px`;
          b.style.width = `${(Math.ceil(r.w * 10) / 10).toFixed(1)}px`;
          b.style.height = `${(Math.ceil(r.h * 10) / 10).toFixed(1)}px`;
          b.style.bottom = `${(bottom - r.q.gb).toFixed(1)}px`;
          // nach links gerückt: Geschenk bleibt an seiner Stelle (rechts im Knopf)
          b.style.justifyContent = r.start ? "flex-start" : r.l < r.q.cx - r.w / 2 - 0.5 ? "flex-end" : "";
          b.style.paddingRight = r.l < r.q.cx - r.w / 2 - 0.5 ? `${(r.l + r.w - (r.q.cx + r.q.sz[0] / 2)).toFixed(1)}px` : "";
        });
        gifts.style.transformOrigin = `${Math.round(d.bx - left)}px ${Math.round(d.by - top)}px`;
        gifts.style.transform = sx || sy ? `translate(${sx}px, ${sy}px) scale(${k})` : k < 1 ? `scale(${k})` : "";
      };
      // Einblenden: von links nach rechts in der Reihenfolge 0, 2, 1, 3 (hinten vor vorn), je 90 ms
      let entered = false, shineT = 0;
      const enter = (now) => {
        if (entered) return;
        entered = true;
        gifts.classList.add("is-in");   // Schneehügel blendet ein
        [0, 2, 1, 3].forEach((i, n) => setTimeout(() => btns[i].classList.add("is-in"), now || still ? 0 : n * 90));
        if (!still) {
          let k = 0;
          shineT = setInterval(() => {
            const b = btns[k++ % btns.length];
            b.classList.remove("is-shine"); void b.offsetWidth; b.classList.add("is-shine");
            setTimeout(() => b.classList.remove("is-shine"), 950);
          }, 6000);
        }
      };
      // Ersatz ohne Canvas: SVG-Baum (TREE) an derselben Stelle wie der Lichtbaum
      let fallbackOn = false;
      const fallback = () => {
        if (fallbackOn) return;
        fallbackOn = true;
        const tree = document.createElementNS(SVG, "svg");
        tree.setAttribute("class", "xmas-tree");
        tree.setAttribute("viewBox", "0 0 400 560");
        tree.setAttribute("preserveAspectRatio", "xMidYMax meet");
        tree.setAttribute("aria-hidden", "true");
        tree.setAttribute("focusable", "false");
        // TREE enthält nur feste Werte aus dieser Datei (keine Daten von außen) – innerHTML ist daher unbedenklich.
        tree.innerHTML = TREE;
        heroEl.insertBefore(tree, gifts);
        if (!still) tree.querySelectorAll(".xfs-light, .xfs-glow").forEach(twinkle);
        const calc = () => {
          const hr = heroEl.getBoundingClientRect(), ph = innerWidth < 860;
          let ht, bx, by;
          if (!ph) {
            const foot = heroEl.querySelector(".hero__foot");
            ht = Math.min(0.72 * hr.height, 560); bx = 0.8 * hr.width;
            by = (foot ? foot.getBoundingClientRect().top - hr.top : hr.height * 0.85) - 40;
          } else {
            const first = [...heroEl.children].find((el) => !/^(canvas|svg)$/i.test(el.tagName) && !el.classList.contains("xmas-gifts"));
            const stageTop = (first ? first.getBoundingClientRect().top - hr.top : 324) - 250;
            ht = 190; bx = hr.width / 2; by = stageTop + 30 + ht;
          }
          const w = ht * 400 / 560;
          Object.assign(tree.style, { left: `${Math.round(bx - w / 2)}px`, top: `${Math.round(by - ht)}px`, width: `${Math.round(w)}px`, height: `${Math.round(ht)}px` });
          position({ bx, by, r0: 0.36 * ht, ht, phone: ph });
        };
        calc();
        addEventListener("resize", () => setTimeout(calc, 120), { passive: true });
        enter(true);
      };
      const st = (window.XyHero && window.XyHero.tree) || {};
      if (st.layout) position(st.layout);
      if (st.gifts) enter(true);
      if (st.none || (window.XyHero && window.XyHero.xmas === "none")) fallback();
      document.addEventListener("xmas:tree", (e) => {
        const d = e.detail || {};
        if (d.phase === "layout") position(d);
        else if (d.phase === "gifts") enter(false);
        else if (d.phase === "none") fallback();
      });
      setTimeout(() => { if (!lay) fallback(); else if (!entered) enter(true); }, 4500);

      // Funken: 6 beim Zeigen/Fokus aus dem Deckel, 40 beim Öffnen strahlenförmig (nicht bei reduzierter Bewegung)
      const sparks = (b, n, dist, cls) => {
        if (still) return;
        const r = b.getBoundingClientRect(), box = b.querySelector(".xmas-gift__box").getBoundingClientRect();
        const layer = document.createElement("span");
        layer.className = `xmas-sparks ${cls}`;
        layer.setAttribute("aria-hidden", "true");
        layer.style.left = `${Math.round(box.left + box.width / 2)}px`;
        layer.style.top = `${Math.round(cls === "is-burst" ? box.top + box.height / 2 : box.top + box.height * 0.3)}px`;
        for (let k = 0; k < n; k++) {
          const s = document.createElement("i");
          const a = cls === "is-burst" ? (k / n) * Math.PI * 2 + Math.random() * 0.2 : -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
          const d = dist * (0.6 + Math.random() * 0.4);
          s.style.setProperty("--dx", `${(Math.cos(a) * d).toFixed(1)}px`);
          s.style.setProperty("--dy", `${(Math.sin(a) * d).toFixed(1)}px`);
          layer.append(s);
        }
        document.body.append(layer);
        setTimeout(() => layer.remove(), 800);
        return r;
      };
      let lastSpark = 0;
      btns.forEach((b) => {
        const hover = () => { const n = Date.now(); if (n - lastSpark < 500) return; lastSpark = n; sparks(b, 6, 26, "is-hover"); };
        b.addEventListener("mouseenter", hover);
        b.addEventListener("focus", () => { if (b.matches(":focus-visible")) hover(); });
      });

      // ---------- Geschenk öffnen ----------
      // Haken für public/xmas-gifts.js (Rabatte je Konto, andere Sitzung): Erst das Ereignis „xmas:gift“
      // (abbrechbar), dann – falls vorhanden – window.XyntalXmasGifts.open(index, button). Wurde das Ereignis
      // abgebrochen oder gibt es XyntalXmasGifts.open, öffnet sich hier keine eigene Karte (Deckel geht trotzdem auf).
      const q = new URLSearchParams(location.search);
      const now = new Date();
      const promoYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
      const over = Date.now() > Date.UTC(promoYear, 11, 24, 22, 59, 59);   // 24.12., 23:59 Uhr Berlin
      const demo = !over && q.get("xmas") === "1" && q.get("gift") === "1";   // nur Test: Platzhalter-Code
      const ownCard = (b) => {
        const E = en();
        const plans = { ctaHref: E && /^\/en/.test(location.pathname) ? "/en/preise" : "/preise", ctaLabel: E ? "View plans" : "Tarife ansehen", returnFocus: b };
        if (over) return openCard({ ...plans, title: E ? "Happy holidays" : "Frohe Feiertage", text: E ? "The promotion has ended – thanks for stopping by and happy holidays!" : "Die Aktion ist vorbei – danke fürs Vorbeischauen und frohe Feiertage!" });
        if (!demo) return openCard({ ...plans, title: E ? "Merry Christmas" : "Frohe Weihnachten", text: E ? "Merry Christmas from the Xyntal team! Check back soon – there's a surprise waiting here." : "Frohe Weihnachten vom Xyntal-Team! Schau bald wieder rein – hier wartet noch eine Überraschung." });
        openCard({
          ...plans,
          title: E ? "Your holiday gift (demo)" : "Dein Weihnachtsgeschenk (Demo)",
          text: E ? "Test view of the card – the real code comes from the server." : "Testansicht der Karte – der echte Code kommt vom Server.",
          code: "DEMO-CODE",
          fine: E ? "Placeholder, not a valid code." : "Platzhalter, kein gültiger Code.",
        });
      };
      btns.forEach((b, i) => {
        b.addEventListener("click", () => {
          if (cardOpen()) return;
          b.classList.add("is-open", "is-opened");
          sparks(b, 40, 140, "is-burst");
          if (!opened.has(i)) { opened.add(i); label(); }
          const evt = new CustomEvent("xmas:gift", { detail: { index: i, button: b }, cancelable: true });
          const go = document.dispatchEvent(evt);
          const ext = !!(window.XyntalXmasGifts && typeof window.XyntalXmasGifts.open === "function");
          if (ext) { try { window.XyntalXmasGifts.open(i, b); } catch { /* fremdes Skript: Fehler nicht weiterreichen */ } }
          if (!go || ext) {
            // Öffnet das fremde Skript keine Karte, geht der Deckel nach kurzer Zeit wieder zu
            setTimeout(() => { if (!cardOpen()) b.classList.remove("is-open"); }, 1500);
            return;
          }
          setTimeout(() => ownCard(b), still ? 0 : 380);
        });
      });
    }

    // ---------- Schneedecke mit Weihnachtsszene in der Fußzeile ----------
    const foot = document.querySelector("footer.foot");
    if (foot && !chatPage) {
      const band = document.createElement("div");
      band.className = "xmas-foot";
      band.setAttribute("aria-hidden", "true");
      foot.prepend(band);   // Höhe ist sofort reserviert (xmas.css), die Szene (~22 KB) kommt erst in der Nähe
      const fillScene = () => {
        // SCENE wird nur aus festen Werten in dieser Datei gebaut. Nie Daten von außen (Adresse, Speicher,
        // Server, Nutzereingaben) in SCENE/VILLAGE einsetzen – sonst wird innerHTML zur Lücke (Sicherheitsprüfung).
        band.innerHTML = SCENE;
        pauseOffscreen(band);
        if (!still) {
          band.querySelectorAll(".xfs-light, .xfs-glow, .xv-node").forEach(twinkle);
          // Fenster: flackern selten und sanft, jedes mit eigener Dauer (9–17 s)
          band.querySelectorAll(".xv-win").forEach((el) => {
            const d = rnd(9, 17);
            el.style.setProperty("--fw", `${d.toFixed(1)}s`);
            el.style.setProperty("--fs", `${(-Math.random() * d).toFixed(1)}s`);
          });
        }
      };
      if (typeof IntersectionObserver === "function") {
        const io = new IntersectionObserver((entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          io.disconnect();
          fillScene();
        }, { rootMargin: "600px 0px" });
        io.observe(band);
      } else fillScene();
    }

    // ---------- Grußkarte ----------
    // Erscheint 1,8 s nach dem Laden (Startseite: wenn der Hero zu 60 % weggescrollt ist), blendet nach 8 s (Handy 6 s) aus; Zeiger oder Fokus auf der Karte hält
    // den Zähler an. Ausgeblendet: für diese Browser-Sitzung weg (sessionStorage). × : für die ganze Saison
    // (localStorage; Saison = Jahr des Dezembers, Januar zählt zum Vorjahr).
    const now = new Date();
    const season = String(now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());
    const BAND_KEY = "xyntal-xmas-band";
    let skip = false;
    try { skip = localStorage.getItem(BAND_KEY) === season; } catch { /* ohne Speicher: Gruß zeigen */ }
    try { skip = skip || sessionStorage.getItem(BAND_KEY) === season; } catch { /* ohne Speicher: Gruß zeigen */ }
    if (!skip && !chatPage) {
      const card = document.createElement("aside");
      card.className = "xmas-band";
      const flake = svgEl("svg", { viewBox: "-12 -12 24 24", class: "xmas-band__flake", "aria-hidden": "true" });
      for (let a = 0; a < 6; a++) {
        const g = svgEl("g", { transform: `rotate(${a * 60})` });
        g.append(svgEl("path", { d: "M0 0V-10M0 -6L-3 -9M0 -6L3 -9" }));
        flake.append(g);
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
        card.setAttribute("aria-label", en() ? "Holiday greeting" : "Feiertagsgruß");
      };
      label();
      // Sprachwechsel (i18n.js setzt html[lang]): Text mitziehen
      if (typeof MutationObserver === "function") new MutationObserver(label).observe(root, { attributes: true, attributeFilter: ["lang"] });
      card.append(flake, body, close);
      document.body.append(card);

      let timer = 0, left = 0, since = 0, held = false, gone = false;
      const out = () => {
        if (gone) return;
        gone = true; clearTimeout(timer);
        try { sessionStorage.setItem(BAND_KEY, season); } catch { /* ohne Speicher: nur für diese Seite weg */ }
        card.classList.add("is-out");
        setTimeout(() => card.remove(), still ? 0 : 420);
      };
      const run = () => { since = Date.now(); timer = setTimeout(out, left); };
      const hold = () => { if (held || gone || !since) return; held = true; clearTimeout(timer); left = Math.max(800, left - (Date.now() - since)); };
      const go = () => { if (!held || gone) return; if (card.matches(":hover") || card.contains(document.activeElement)) return; held = false; run(); };
      card.addEventListener("mouseenter", hold);
      card.addEventListener("focusin", hold);
      card.addEventListener("mouseleave", go);
      card.addEventListener("focusout", () => setTimeout(go, 0));
      close.addEventListener("click", () => {
        try { localStorage.setItem(BAND_KEY, season); } catch { /* ohne Speicher: nur für diese Seite zu */ }
        gone = true; clearTimeout(timer);
        card.remove();
      });
      const show = () => {
        card.classList.add("is-in");
        left = mobile() ? 6000 : 8000;
        if (held) since = Date.now(); else run();
      };
      // Startseite: erst, wenn der Hero zu mindestens 60 % aus dem Bild gescrollt ist (Baum und Geschenke haben Vorrang)
      const homeHero = home && root.classList.contains("xmas-hero") ? document.querySelector(".hero[data-hero]") : null;
      if (homeHero) {
        const check = () => {
          const r = homeHero.getBoundingClientRect();
          if (-r.top < 0.6 * r.height) return;
          removeEventListener("scroll", check);
          show();
        };
        addEventListener("scroll", check, { passive: true });
        check();
      } else setTimeout(show, 1800);
    }

    // ---------- Schnee ----------
    if (still) return;
    const cv = document.createElement("canvas");
    cv.className = "xmas-snow";
    cv.setAttribute("aria-hidden", "true");
    document.body.append(cv);
    const g = cv.getContext("2d");
    if (!g) { cv.remove(); return; }
    // Erst nach dem Einschalten der Kette: ab 1,0 s einblenden (1600 ms, xmas.css)
    setTimeout(() => cv.classList.add("is-on"), 1000);

    const sprite = (size, rgb, stops) => {
      const c = document.createElement("canvas"); c.width = c.height = size;
      const x = c.getContext("2d"), m = size / 2, gr = x.createRadialGradient(m, m, 0, m, m, m);
      for (const [o, a] of stops) gr.addColorStop(o, `rgba(${rgb},${a})`);
      x.fillStyle = gr; x.fillRect(0, 0, size, size);
      return c;
    };
    const DOT = sprite(32, "245,243,238", [[0, 1], [0.55, 0.9], [1, 0]]);                 // hinten, Mitte: #F5F3EE
    const BLUR = sprite(64, "255,246,230", [[0, 1], [0.35, 0.8], [0.7, 0.3], [1, 0]]);    // vorn, unscharf: #FFF6E6

    // Anzahl je Ebene (hinten, Mitte, vorn), Desktop / Handy; auf der Startseite ohne hintere Ebene
    // Handy oder nicht: nur bei fit() (Größenänderung) lesen – innerWidth je Bild erzwingt sonst ein Layout
    let mob = mobile();
    const plan = () => {
      const p = mob ? [22, 14, 2] : [60, 36, 6];
      if (home) p[0] = 0;
      return p;
    };
    let w = 0, h = 0, dpr = 1, flakes = [], raf = 0, last = 0, t = 0, win = null, level = 0;
    if ((navigator.hardwareConcurrency || 8) <= 4) level = 1;

    // L: 0 hinten, 1 Mitte, 2 vorn. s: Größe px, v: Fallen px/s, a: Deckkraft, z: Windanteil, sw: Taumeln px
    const make = (L, y) => {
      const f = { L, x: Math.random() * w, y: y == null ? Math.random() * h : y, P: rnd(5, 10), ph: Math.random() * 6.283 };
      if (L === 0) Object.assign(f, { s: rnd(1.5, 2.5), v: rnd(14, 26), a: rnd(0.3, 0.5), z: 0.35, sw: rnd(4, 9) });
      else if (L === 1) Object.assign(f, { s: rnd(3, 4.5), v: rnd(30, 48), a: rnd(0.6, 0.8), z: 0.7, sw: rnd(8, 16) });
      else Object.assign(f, { s: mob ? rnd(12, 16) : rnd(18, 28), v: rnd(55, 80), a: rnd(0.18, 0.28), z: 1, sw: rnd(14, 26) });
      return f;
    };
    const fill = () => {
      const p = plan().map((n) => (level ? Math.ceil(n / 2) : n));
      const keep = [], have = [0, 0, 0];
      for (const f of flakes) { if (have[f.L] < p[f.L]) { keep.push(f); have[f.L]++; } }
      for (let L = 0; L < 3; L++) while (have[L]++ < p[L]) keep.push(make(L));
      flakes = keep;
    };
    const fit = () => {
      // Schärfe: Die Flocken sind weiche Lichtpunkte, an ihnen sieht man keinen Unterschied zwischen 1- und 2-facher
      // Auflösung. Am Desktop (Retina, z. B. MacBook) hieße 2-fach aber 4-mal so viele Bildpunkte, die 30-mal pro
      // Sekunde über die ganze Seite neu an die Grafikkarte gehen – das ließ das Scrollen ruckeln. Daher Desktop 1-fach.
      mob = mobile(); w = cv.clientWidth; h = cv.clientHeight; dpr = Math.min(mob ? 1.5 : 1, devicePixelRatio || 1);
      const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      fill();
      return w > 0 && h > 0;
    };
    // Lesbarkeit: vordere Flocken über der mittleren Textspalte (Desktop) bzw. überall (Handy) blasser
    const readable = (f, x, m) => {
      if (f.L < 2) return 1;
      if (m) return 0.6;
      const k = Math.max(0, 1 - Math.abs(x - w / 2) / (w * 0.38));
      return 1 - 0.55 * k * k * (3 - 2 * k);
    };
    const draw = () => {
      const m = mob;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      for (const f of flakes) {
        const x = f.x + f.sw * Math.sin((6.283 * t) / f.P + f.ph);
        g.globalAlpha = f.a * readable(f, x, m);
        g.drawImage(f.L === 2 ? BLUR : DOT, x - f.s / 2, f.y - f.s / 2, f.s, f.s);
      }
      g.globalAlpha = 1;
    };
    // 30 Bilder/s reichen für langsam fallende Flocken und halbieren die Arbeit im Leerlauf
    const STEP = 1000 / 30;
    const frame = (ms) => {
      raf = 0;
      if (document.hidden) return;
      if (last && ms - last < STEP - 4) { raf = requestAnimationFrame(frame); return; }
      const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0.016;
      last = ms; t += dt;
      // Wind: langsam wechselnde Böen, meist leicht nach rechts
      const wind = 10 + 14 * Math.sin(t / 9) + 6 * Math.sin(t / 3.3);
      for (const f of flakes) {
        f.x += wind * f.z * dt; f.y += f.v * dt;
        if (f.x > w + 30) f.x = -30; else if (f.x < -30) f.x = w + 30;
        if (f.y > h + 20) Object.assign(f, make(f.L, -20));
      }
      draw();
      if (!win) win = { t0: ms, n: 0 };
      win.n++;
      if (ms - win.t0 >= 2000) {
        const fps = (win.n * 1000) / (ms - win.t0);
        win = null;
        if (fps < 22) {   // Ziel 30/s – darunter erst weniger Flocken, dann aus
          if (!level) { level = 1; fill(); }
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

  // ---------- Geschenke der Startseite: 3/4-Ansicht (Front, rechte Seite, Deckel), Muster, Satinband, Schleife ----------
  // Vorgabe ux-designer: schräge Tiefe dx = .40·D nach rechts, dy = .28·D nach oben; Deckel steht 3 Einheiten über.
  // Nur feste Werte aus dieser Datei (keine Daten von außen) – das Ergebnis geht per innerHTML in den Knopf.
  // W, H, L (Deckelhöhe), D (Tiefe), Höhe der viewBox, Schleifen-Skala, Muster, Randlicht rechts (Baum rechts davon)
  const GIFT_SPEC = [
    { W: 76, H: 26, L: 9, D: 40, vh: 68, bow: 1, rimR: true,
      front: ["#2A5E4A", "#183D30"], side: ["#123026", "#0E261E"], top: ["#357259", "#2A5E4A"], lid: ["#2C624D", "#1F4A3A"],
      band: ["#A8352B", "#E0574A", "#FF9E8F"], inner: "#7A241D", pat: "dots", po: [0.55, 0.3, 0.5] },
    { W: 54, H: 46, L: 11, D: 30, vh: 92, bow: 1, rimR: true,
      front: ["#E4604F", "#B0382D"], side: ["#8C2B23", "#73221C"], top: ["#EF7D6E", "#E25C4E"], lid: ["#DD5546", "#BE4136"],
      band: ["#B8862F", "#F2C879", "#FFF3D6"], inner: "#8A6420", pat: "diag", po: [0.35, 0.2, 0.3] },
    { W: 44, H: 52, L: 10, D: 26, vh: 93, bow: 0.8, rimR: false,
      front: ["#97D5CC", "#5EA39A"], side: ["#4C8C83", "#3F786F"], top: ["#B4E3DC", "#97D5CC"], lid: ["#8FCFC6", "#6DB2A8"],
      band: ["#B8862F", "#F2C879", "#FFF3D6"], inner: "#8A6420", pat: "pin", po: [0.3, 0.18, 0.25] },
    { W: 38, H: 34, L: 9, D: 34, vh: 77, bow: 0.7, rimR: false,
      front: ["#F4EEE2", "#D6CCBA"], side: ["#BCB19E", "#A89D8A"], top: ["#FCF9F2", "#F0E9DC"], lid: ["#EFE8DA", "#DCD3C2"],
      band: ["#163D30", "#2A6A52"], inner: "#0E261E", pat: "stars", po: [0.7, 0.45, 0.65] },
  ];
  GIFT_SPEC[3].band.push("#7FB59D");
  const n2 = (v) => +v.toFixed(2);
  const pts = (a) => a.map((p) => `${n2(p[0])},${n2(p[1])}`).join(" ");
  // Farbe um 20 % abdunkeln (Band auf Seitenflächen)
  const dark = (hex) => "#" + [1, 3, 5].map((k) => Math.round(parseInt(hex.slice(k, k + 2), 16) * 0.8).toString(16).padStart(2, "0")).join("");
  const starPath = (cx, cy, R) => {
    let d = "";
    for (let k = 0; k < 10; k++) {
      const a = (Math.PI / 5) * k - Math.PI / 2, rr = k % 2 ? R * 0.42 : R;
      d += `${k ? "L" : "M"}${n2(cx + rr * Math.cos(a))} ${n2(cy + rr * Math.sin(a))}`;
    }
    return d + "Z";
  };
  // Musterkachel (patternUnits userSpaceOnUse); tf = Verzerrung der Fläche (Seite skewY(-35), oben skewX(-55))
  const pattern = (id, kind, tf) => {
    const t = (extra) => { const s = [tf, extra].filter(Boolean).join(" "); return s ? ` patternTransform="${s}"` : ""; };
    if (kind === "dots") return `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"${t()}><circle cx="2" cy="2" r="1" fill="#F2C879"/><circle cx="6" cy="6" r="1" fill="#F2C879"/></pattern>`;
    if (kind === "diag") return `<pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse"${t("rotate(45)")}><rect width="1.3" height="7" fill="#F2C879"/></pattern>`;
    if (kind === "pin") return `<pattern id="${id}" width="4.5" height="10" patternUnits="userSpaceOnUse"${t()}><rect x="1.85" width=".8" height="10" fill="#FFF6E6"/></pattern>`;
    return `<pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse"${t()}><path d="${starPath(3, 3, 2.2)}" fill="#C8463B"/><path d="${starPath(9, 9, 1.6)}" fill="#D9A94F"/></pattern>`;
  };
  // Satinband: Verlauf quer zur Bandrichtung Kante → Mitte → Glanz → Mitte → Kante
  const satin = (id, c, attrs) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" ${attrs}>` +
    [[0, c[0]], [0.35, c[1]], [0.5, c[2]], [0.65, c[1]], [1, c[0]]].map(([o, col]) => `<stop offset="${o}" stop-color="${col}"/>`).join("") + `</linearGradient>`;
  const vgrad = (id, a, b, up) => `<linearGradient id="${id}" x1="0" y1="${up ? 1 : 0}" x2="0" y2="${up ? 0 : 1}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const giftSvg = (i) => {
    const g = GIFT_SPEC[i], { W, H, L, D } = g, p = `xg${i}`;
    const dx = 0.4 * D, dy = 0.28 * D, O = 3, x0 = 5, VW = [102, 76, 64, 62][i];
    const Yb = g.vh - 6, Yt = Yb - H, Ylt = Yt - L + 2, b = Math.max(6, 0.16 * W), xc = x0 + W / 2;
    const t1 = 0.5 - b / (2 * D), t2 = 0.5 + b / (2 * D);
    const bandS = g.band.map(dark);
    const edge = g.band[0];
    const ln = (x1, y1, x2, y2, col, w, o) => `<path d="M${n2(x1)} ${n2(y1)}L${n2(x2)} ${n2(y2)}" stroke="${col}" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round" fill="none"/>`;
    // Flächen
    const sideP = [[x0 + W, Yt], [x0 + W + dx, Yt - dy], [x0 + W + dx, Yb - dy], [x0 + W, Yb]];
    const openP = [[x0, Yt], [x0 + W, Yt], [x0 + W + dx, Yt - dy], [x0 + dx, Yt - dy]];
    const lx0 = x0 - O, lx1 = x0 + W + O;
    const lidTopP = [[lx0, Ylt], [lx1, Ylt], [lx1 + dx, Ylt - dy], [lx0 + dx, Ylt - dy]];
    const lidSideP = [[lx1, Ylt], [lx1 + dx, Ylt - dy], [lx1 + dx, Ylt - dy + L], [lx1, Ylt + L]];
    // Bänder: A von vorn nach hinten (Front, Deckelfront, Deckel oben), B quer (Seite, Deckelseite, Deckel oben)
    const aL = xc - b / 2, aR = xc + b / 2;
    const bandAtop = [[aL, Ylt], [aR, Ylt], [aR + dx, Ylt - dy], [aL + dx, Ylt - dy]];
    const bandBside = [[x0 + W + dx * t1, Yt - dy * t1], [x0 + W + dx * t2, Yt - dy * t2], [x0 + W + dx * t2, Yb - dy * t2], [x0 + W + dx * t1, Yb - dy * t1]];
    const bandBlid = [[lx1 + dx * t1, Ylt - dy * t1], [lx1 + dx * t2, Ylt - dy * t2], [lx1 + dx * t2, Ylt - dy * t2 + L], [lx1 + dx * t1, Ylt - dy * t1 + L]];
    const bandBtop = [[lx0 + dx * t1, Ylt - dy * t1], [lx1 + dx * t1, Ylt - dy * t1], [lx1 + dx * t2, Ylt - dy * t2], [lx0 + dx * t2, Ylt - dy * t2]];
    const tanA = dx / dy;   // Band A oben läuft schräg nach hinten rechts: Verlauf mit skewX
    const bandStroke = `stroke="${edge}" stroke-opacity=".5" stroke-width=".6" stroke-linejoin="round"`;
    // Schleife am Kreuzungspunkt
    const cx = xc + dx / 2, cy = Ylt - dy / 2, s = g.bow;
    const loop = "M0 0C-6 -14 -19 -17 -17 -8C-16 -3 -8 -1 0 0Z";
    const loopIn = "M-3 -2C-7 -10 -14 -12 -13 -7C-12 -4 -7 -3 -3 -2Z";
    const gloss = "M-4 -5C-8 -12 -14 -14 -15 -10";
    const bow = `<g transform="translate(${n2(cx)} ${n2(cy)}) scale(${s})">` +
      `<path d="M-2 1L-9 14L-6 12.5L-4.5 15.5L.5 2Z" fill="url(#${p}bt)" ${bandStroke}/>` +
      `<path d="M2 1L9 16L6 14.5L4.5 17.5L-.5 2Z" fill="url(#${p}bt)" ${bandStroke}/>` +
      `<path d="${loop}" fill="url(#${p}bl)" ${bandStroke}/><path d="${loopIn}" fill="${g.inner}" fill-opacity=".55"/>` +
      `<g transform="scale(-1 1)"><path d="${loop}" fill="url(#${p}bl)" ${bandStroke}/><path d="${loopIn}" fill="${g.inner}" fill-opacity=".55"/></g>` +
      `<path d="${gloss}" stroke="#FFF6E6" stroke-width=".55" stroke-opacity=".8" fill="none" stroke-linecap="round"/>` +
      `<path d="${gloss}" transform="scale(-1 1)" stroke="#FFF6E6" stroke-width=".55" stroke-opacity=".8" fill="none" stroke-linecap="round"/>` +
      `<ellipse rx="4" ry="3.2" fill="url(#${p}bk)" ${bandStroke}/><ellipse cx="-1.2" cy="-1" rx="1.4" ry=".8" fill="#FFF6E6" opacity=".55"/></g>`;
    const defs = `<defs>` +
      vgrad(`${p}f`, g.front[0], g.front[1]) + vgrad(`${p}s`, g.side[0], g.side[1]) +
      vgrad(`${p}t`, g.top[0], g.top[1], true) + vgrad(`${p}l`, g.lid[0], g.lid[1]) +
      pattern(`${p}pf`, g.pat, "") + pattern(`${p}ps`, g.pat, "skewY(-35)") + pattern(`${p}pt`, g.pat, "skewX(-55)") +
      satin(`${p}ba`, g.band, `x1="${n2(aL)}" y1="0" x2="${n2(aR)}" y2="0"`) +
      satin(`${p}bat`, g.band, `x1="${n2(aL - tanA * -Ylt)}" y1="0" x2="${n2(aR - tanA * -Ylt)}" y2="0" gradientTransform="skewX(${n2(-Math.atan(tanA) * 180 / Math.PI)})"`) +
      satin(`${p}bs`, bandS, `x1="${n2(x0 + W + dx * t1)}" y1="0" x2="${n2(x0 + W + dx * t2)}" y2="0"`) +
      satin(`${p}bsl`, bandS, `x1="${n2(lx1 + dx * t1)}" y1="0" x2="${n2(lx1 + dx * t2)}" y2="0"`) +
      satin(`${p}bbt`, g.band, `x1="0" y1="${n2(Ylt - dy * t1)}" x2="0" y2="${n2(Ylt - dy * t2)}"`) +
      `<linearGradient id="${p}bl" x1=".1" y1="1" x2=".7" y2="0"><stop offset="0" stop-color="${g.band[0]}"/><stop offset=".45" stop-color="${g.band[1]}"/><stop offset=".7" stop-color="${g.band[2]}"/><stop offset="1" stop-color="${g.band[1]}"/></linearGradient>` +
      `<linearGradient id="${p}bt" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${g.band[0]}"/><stop offset=".5" stop-color="${g.band[1]}"/><stop offset="1" stop-color="${g.band[0]}"/></linearGradient>` +
      `<radialGradient id="${p}bk" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="${g.band[2]}"/><stop offset=".5" stop-color="${g.band[1]}"/><stop offset="1" stop-color="${g.band[0]}"/></radialGradient>` +
      `<radialGradient id="${p}cs"><stop offset="0" stop-color="#1A2638" stop-opacity=".65"/><stop offset="1" stop-color="#1A2638" stop-opacity="0"/></radialGradient>` +
      `<radialGradient id="${p}gl" cx=".5" cy=".6" r=".8"><stop offset="0" stop-color="#F2C879" stop-opacity=".9"/><stop offset="1" stop-color="#F2C879" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="${p}ul" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="${p}sh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
      `<clipPath id="${p}c"><rect x="${x0}" y="${Yt}" width="${W}" height="${H}"/><polygon points="${pts(sideP)}"/><rect x="${lx0}" y="${n2(Ylt)}" width="${W + 2 * O}" height="${L}"/></clipPath>` +
      `</defs>`;
    // Kontaktschatten am Boden (außerhalb des Körpers: bleibt beim Anheben liegen)
    const shadow = `<g class="xmas-gift__shadow"><ellipse cx="${n2(x0 + (W + dx) / 2)}" cy="${n2(Yb - dy / 2 + 1)}" rx="${n2((W + dx) / 2 + 5)}" ry="${n2(dy / 2 + 3)}" fill="url(#${p}cs)"/>` +
      `<path d="M${x0} ${Yb}L${x0 + W} ${Yb}L${n2(x0 + W + dx)} ${n2(Yb - dy)}" stroke="#0A111C" stroke-opacity=".55" stroke-width="1" fill="none"/></g>`;
    const rimBody = g.rimR ? ln(x0 + W + dx, Yt - dy + 0.5, x0 + W + dx, Yb - dy, "#F2C879", 1, 0.55) : ln(x0, Yt + 2, x0, Yb - 0.5, "#F2C879", 1, 0.55);
    const rimLid = g.rimR ? ln(lx1 + dx, Ylt - dy + 0.5, lx1 + dx, Ylt - dy + L - 0.5, "#F2C879", 1, 0.55) : ln(lx0, Ylt + 0.5, lx0, Ylt + L - 0.5, "#F2C879", 1, 0.55);
    const body = `<g class="xmas-gift__body">` +
      `<polygon points="${pts(sideP)}" fill="url(#${p}s)"/>` +
      `<rect x="${x0}" y="${Yt}" width="${W}" height="${H}" rx="1.5" fill="url(#${p}f)"/>` +
      `<rect x="${x0}" y="${Yt}" width="${W}" height="${H}" rx="1.5" fill="url(#${p}pf)" opacity="${g.po[0]}"/>` +
      `<polygon points="${pts(sideP)}" fill="url(#${p}ps)" opacity="${g.po[1]}"/>` +
      `<polygon points="${pts(bandBside)}" fill="url(#${p}bs)" ${bandStroke}/>` +
      `<rect x="${n2(aL)}" y="${Yt}" width="${n2(b)}" height="${H}" fill="url(#${p}ba)" ${bandStroke}/>` +
      `<rect x="${x0}" y="${Yt + 2}" width="${W}" height="3" fill="url(#${p}ul)"/>` +
      `<polygon points="${pts([[x0 + W, Yt + 2], [x0 + W + dx, Yt - dy + 2], [x0 + W + dx, Yt - dy + 5], [x0 + W, Yt + 5]])}" fill="url(#${p}ul)"/>` +
      `<rect x="${x0}" y="${Yb - 2}" width="${W}" height="2" fill="#000" opacity=".2"/>` +
      `<polygon points="${pts([[x0 + W, Yb - 2], [x0 + W + dx, Yb - dy - 2], [x0 + W + dx, Yb - dy], [x0 + W, Yb]])}" fill="#000" opacity=".2"/>` +
      ln(x0 + W, Yt + 2, x0 + W, Yb, "#FFF", 0.6, 0.18) + rimBody +
      `<g class="xmas-gift__glow"><polygon points="${pts(openP)}" fill="#1B120C"/><polygon points="${pts(openP)}" fill="url(#${p}gl)"/></g>` +
      `<g class="xmas-gift__lid">` +
      `<polygon points="${pts(lidSideP)}" fill="url(#${p}s)"/><polygon points="${pts(lidSideP)}" fill="url(#${p}ps)" opacity="${g.po[1]}"/>` +
      `<polygon points="${pts(bandBlid)}" fill="url(#${p}bsl)" ${bandStroke}/>` +
      `<polygon points="${pts(lidTopP)}" fill="url(#${p}t)"/><polygon points="${pts(lidTopP)}" fill="url(#${p}pt)" opacity="${g.po[2]}"/>` +
      `<polygon points="${pts(lidTopP)}" fill="#F2C879" fill-opacity=".16"/>` +
      `<rect x="${lx0}" y="${n2(Ylt)}" width="${W + 2 * O}" height="${L}" rx="1" fill="url(#${p}l)"/>` +
      `<rect x="${lx0}" y="${n2(Ylt)}" width="${W + 2 * O}" height="${L}" rx="1" fill="url(#${p}pf)" opacity="${g.po[0]}"/>` +
      `<rect x="${lx0}" y="${n2(Ylt + L - 1.2)}" width="${W + 2 * O}" height="1.2" fill="#000" opacity=".18"/>` +
      `<polygon points="${pts(bandBtop)}" fill="url(#${p}bbt)" ${bandStroke}/>` +
      `<polygon points="${pts(bandAtop)}" fill="url(#${p}bat)" ${bandStroke}/>` +
      `<rect x="${n2(aL)}" y="${n2(Ylt)}" width="${n2(b)}" height="${L}" fill="url(#${p}ba)" ${bandStroke}/>` +
      ln(lx0 + 0.6, Ylt + 0.4, lx1 - 0.6, Ylt + 0.4, "#FFF", 0.8, 0.45) + ln(lx1, Ylt, lx1, Ylt + L, "#FFF", 0.6, 0.18) + rimLid +
      bow + `</g></g>`;
    const shine = `<g class="xmas-gift__shine" clip-path="url(#${p}c)"><rect x="${x0}" y="${n2(Ylt - dy - 4)}" width="${n2(0.3 * W)}" height="${n2(Yb - Ylt + dy + 8)}" fill="url(#${p}sh)"/></g>`;
    return `<svg viewBox="0 0 ${VW} ${g.vh}" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">${defs}${shadow}${body}${shine}</svg>`;
  };

  // ---------- Tannen-Bausteine (Wald in der Fußzeile, großer Baum im Hero) ----------
  // Ebene einer Tanne: Spitze (cx, y), halbe Breite hw, Höhe hh, Unterkante leicht nach unten gebogen
  const tier = (cx, y, hw, hh) => `M${cx} ${y}L${cx + hw} ${y + hh}Q${cx} ${y + hh + 7} ${cx - hw} ${y + hh}Z`;
  const half = (cx, y, hw, hh) => `M${cx} ${y}L${cx} ${y + hh + 3.5}Q${cx - hw * 0.5} ${y + hh + 5} ${cx - hw} ${y + hh}Z`;
  // Schnee auf den Zweigen: Linie entlang der unteren Kante einer Ebene
  const cap = (cx, y, hw, hh) => `M${cx - hw} ${y + hh}Q${cx} ${y + hh + 7} ${cx + hw} ${y + hh}`;
  const star = (cx, cy, R, r) => {
    let d = "";
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2, rr = i % 2 ? r : R;
      d += `${i ? "L" : "M"}${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
    }
    return d + "Z";
  };
  // ---------- Weihnachtsdorf mit Menschen (links und Mitte der Schneekante, eigenes SVG) ----------
  // viewBox 760 × 180, Boden bei y = 166. Hinten kleinere, blassere Häuser mit Kirchturm, vorn vier Häuser
  // (Kränze, Lichter am Dach, Schornsteine mit Rauch), Marktstand mit Goldlichtern, Laterne, kleine Tannen.
  // Sieben Figuren in drei Gruppen (Handschlag; Winken und Dazukommen; mit Tassen am Stand), verbunden durch
  // gepunktete Goldlinien mit Knoten (Networking). Am Handy zeigt der Ausschnitt nur den linken Teil
  // (x < ~330): zwei Häuser vorn, Kirche, zwei Gruppen mit vier Figuren.
  const GY = 166;
  const fx = (n) => +n.toFixed(1);
  const win = (x, y, w, h, on) => on
    ? `<rect class="xv-win" x="${x}" y="${y}" width="${w}" height="${h}" rx=".8" fill="#F2C879"/>`
    : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx=".8" fill="#1B1F1D"/>`;
  // Haus mit Satteldach und Schnee: x links, w Breite, h Wandhöhe, r Dachhöhe, b Boden
  const house = (x, w, h, r, wall, b = GY) => {
    const t = b - h, o = 4;
    return `<rect x="${x}" y="${t}" width="${w}" height="${h}" fill="${wall}"/>` +
      `<path d="M${x - o} ${t + 1}L${x + w / 2} ${t - r}L${x + w + o} ${t + 1}Z" fill="#2B2724"/>` +
      `<path d="M${x - o - 1} ${t + 1.5}L${x + w / 2} ${t - r - 1.5}L${x + w + o + 1} ${t + 1.5}L${x + w + o - 3} ${t + 3.5}Q${x + w * 0.75} ${t - r * 0.4} ${x + w / 2} ${t - r + 3}Q${x + w * 0.25} ${t - r * 0.4} ${x - o + 3} ${t + 3.5}Z" fill="#F5F3EE"/>`;
  };
  const chimney = (x, y, smoke) => `<rect x="${x}" y="${y}" width="7" height="14" fill="#3A3530"/><rect x="${x - 1}" y="${y - 2}" width="9" height="3" rx="1.5" fill="#F5F3EE"/>` +
    (smoke ? [0, 1, 2].map((i) => `<circle class="xv-smoke xv-s${i}" cx="${x + 3.5}" cy="${y - 6}" r="${3 + i}" fill="#C9CFD2"/>`).join("") : "");
  const door = (x, b, wreath) => `<rect x="${x}" y="${b - 15}" width="9" height="15" rx="4.5" fill="#22201D"/>` +
    (wreath ? `<circle cx="${x + 4.5}" cy="${b - 10}" r="3" fill="none" stroke="#1F5A41" stroke-width="1.8"/><circle cx="${x + 4.5}" cy="${b - 7.5}" r=".9" fill="#E0574A"/>` : "");
  const roofLights = (x, w, h, r, b = GY) => {
    const t = b - h, out = [];
    for (let i = 1; i < 8; i++) { const k = i / 8; out.push([x - 4 + (w + 8) * k, k < 0.5 ? t + 1 - (r + 1) * (k / 0.5) : t + 1 - (r + 1) * ((1 - k) / 0.5)]); }
    return `<path d="M${x - 4} ${t + 2.5}L${x + w / 2} ${t - r + 1.5}L${x + w + 4} ${t + 2.5}" fill="none" stroke="#5C5A52" stroke-width=".6"/>` +
      out.map(([a, c]) => `<circle class="xfs-light" cx="${fx(a)}" cy="${fx(c + 2)}" r="1.3" fill="#F2C879"/>`).join("");
  };
  const pine = (x, h, c = "#18402F", b = GY) => `<path d="M${x} ${b - h}L${x + h * 0.32} ${b - 2}L${x - h * 0.32} ${b - 2}Z" fill="${c}"/>` +
    `<path d="M${x - h * 0.2} ${b - h * 0.4}Q${x} ${b - h * 0.32} ${x + h * 0.2} ${b - h * 0.4}" fill="none" stroke="#F5F3EE" stroke-width="1.5" stroke-linecap="round" opacity=".8"/>`;
  // Figur: x Mitte, h Größe, coat Mantel, scarf Schal, hat "beanie" | "cap" | "", pose, dir 1 = schaut nach rechts
  const person = (x, h, coat, scarf, hat, pose, dir = 1) => {
    const hr = h * 0.13, top = GY - h, hy = top + hr, sy = hy + hr + 1, bw = h * 0.2, ly = GY - h * 0.3;
    const walk = pose === "walk";
    let s = `<path d="M${x - bw * 0.45} ${ly}L${x - bw * 0.45 - (walk ? 3 : 0)} ${GY}M${x + bw * 0.45} ${ly}L${x + bw * 0.45 + (walk ? 3 : 0)} ${GY}" stroke="#1E2220" stroke-width="${fx(h * 0.09)}" stroke-linecap="round"/>`;
    s += `<path d="M${x - bw * 0.55} ${sy}Q${x} ${sy - 3} ${x + bw * 0.55} ${sy}L${x + bw * 0.75} ${GY - h * 0.25}L${x - bw * 0.75} ${GY - h * 0.25}Z" fill="${coat}"/>`;
    // Arme (Schulter → Hand), je nach Haltung
    const sh = sy + 2, aw = fx(h * 0.075);
    const arm = (side, hx, hy2) => `<path d="M${x + side * bw * 0.5} ${sh}L${hx} ${hy2}" stroke="${coat}" stroke-width="${aw}" stroke-linecap="round"/><circle cx="${hx}" cy="${hy2}" r="${fx(aw * 0.55)}" fill="#E8E2D6"/>`;
    const back = -dir, front = dir;
    s += arm(back, x + back * bw * 0.65, sh + h * 0.3);
    if (pose === "shake") s += arm(front, x + front * h * 0.32, sh + h * 0.2);
    else if (pose === "wave") s += arm(front, x + front * h * 0.22, top - h * 0.02);
    else if (pose === "cup") s += arm(front, x + front * h * 0.2, sh + h * 0.12) + `<rect x="${x + front * h * 0.2 - 2}" y="${sh + h * 0.12 - 5}" width="4" height="4.5" rx=".8" fill="#EDE6D6"/>`;
    else s += arm(front, x + front * bw * 0.65, sh + h * 0.3);
    s += `<path d="M${x - bw * 0.5} ${sy + 1}Q${x} ${sy + 4} ${x + bw * 0.5} ${sy + 1}" stroke="${scarf}" stroke-width="${fx(h * 0.07)}" fill="none" stroke-linecap="round"/>`;
    s += `<circle cx="${x}" cy="${fx(hy)}" r="${fx(hr)}" fill="#E8E2D6"/>`;
    if (hat === "beanie") s += `<path d="M${fx(x - hr * 1.05)} ${fx(hy - hr * 0.1)}A${fx(hr * 1.05)} ${fx(hr * 1.05)} 0 0 1 ${fx(x + hr * 1.05)} ${fx(hy - hr * 0.1)}Z" fill="${scarf}"/><circle cx="${x}" cy="${fx(hy - hr * 1.15)}" r="${fx(hr * 0.35)}" fill="#F5F3EE"/>`;
    else if (hat === "cap") s += `<path d="M${fx(x - hr * 1.05)} ${fx(hy - hr * 0.2)}A${fx(hr * 1.05)} ${fx(hr * 0.9)} 0 0 1 ${fx(x + hr * 1.05)} ${fx(hy - hr * 0.2)}L${fx(x + dir * hr * 1.7)} ${fx(hy - hr * 0.15)}Z" fill="#2B2724"/>`;
    return s;
  };
  // Knoten über den Köpfen: [x, y]
  const NODES = [[98, 112], [126, 116], [238, 112], [282, 120], [404, 116], [430, 120], [458, 112]];
  const net = (pts) => {
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, e] = pts[i]; d += `Q${(a + c) / 2} ${Math.min(b, e) - 10 - Math.abs(c - a) * 0.12} ${c} ${e}`; }
    return d;
  };
  const VILLAGE = `<svg class="xmas-foot__village" viewBox="0 0 760 180" preserveAspectRatio="xMinYMax slice">` +
    `<defs><radialGradient id="xv-lamp"><stop offset="0" stop-color="#F2C879" stop-opacity=".7"/><stop offset="1" stop-color="#F2C879" stop-opacity="0"/></radialGradient></defs>` +
    // Hintere Ebene: kleiner, blasser, Kirche mit Turm
    `<g opacity=".55">` +
    house(30, 40, 30, 16, "#2A2F2C", 150) + win(40, 130, 6, 7, true) + win(56, 130, 6, 7, false) +
    `<rect x="300" y="112" width="40" height="38" fill="#2A2F2C"/><path d="M296 113L320 96L344 113Z" fill="#2B2724"/><path d="M295 113.5L320 94.5L345 113.5L341 115Q320 101 299 115Z" fill="#F5F3EE"/>` +
    `<rect x="312" y="78" width="16" height="36" fill="#33403A"/><path d="M310 79L320 50L330 79Z" fill="#2B2724"/><path d="M314 70L320 52L326 70Q320 64 314 70Z" fill="#F5F3EE"/><circle cx="320" cy="88" r="3.2" fill="#F2C879" class="xv-win"/>` +
    win(306, 128, 5, 10, true) + win(329, 128, 5, 10, true) +
    house(490, 46, 32, 18, "#3A3530", 150) + win(500, 128, 6, 7, true) + win(522, 128, 6, 7, true) +
    house(690, 50, 36, 18, "#2A2F2C", 150) + win(702, 124, 6, 7, false) + win(724, 124, 6, 7, true) +
    `</g>` +
    pine(232, 34, "#123328") + pine(352, 40) + pine(372, 28, "#123328") + pine(592, 38) +
    // Vordere Häuser
    chimney(52, 92, true) + house(8, 66, 48, 26, "#33403A") + win(18, 128, 9, 10, true) + win(48, 128, 9, 10, false) + door(32, GY, true) +
    chimney(184, 86, false) + house(145, 72, 56, 30, "#3A3530") + win(154, 118, 9, 11, true) + win(170, 118, 9, 11, false) + win(194, 118, 9, 11, true) + door(176, GY, true) + roofLights(145, 72, 56, 30) +
    // Marktstand
    `<rect x="384" y="112" width="3" height="54" fill="#3A3530"/><rect x="473" y="112" width="3" height="54" fill="#3A3530"/>` +
    `<path d="M378 112L392 96H468L482 112Z" fill="#E0574A"/><path d="M392 96L398 112H410L404 96ZM416 96L422 112H434L428 96ZM440 96L446 112H458L452 96ZM464 96L470 112H482L468 96Z" fill="#EDE6D6"/>` +
    `<path d="M380 112h100" stroke="#F5F3EE" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M382 114Q400 122 418 114Q436 122 454 114Q470 122 478 114" fill="none" stroke="#5C5A52" stroke-width=".6"/>` +
    [[390, 117], [404, 119], [418, 115], [432, 119], [446, 117], [460, 119], [474, 116]].map(([a, b]) => `<circle class="xfs-light" cx="${a}" cy="${b}" r="1.4" fill="#F2C879"/>`).join("") +
    `<rect x="388" y="138" width="84" height="28" fill="#3A3530"/><rect x="386" y="136" width="88" height="4" rx="1" fill="#2B2724"/>` +
    chimney(556, 96, true) + house(520, 62, 46, 24, "#2A2F2C") + win(530, 130, 8, 10, false) + win(556, 130, 8, 10, true) + door(543, GY, false) + roofLights(520, 62, 46, 24) +
    // Laterne
    `<circle class="xfs-glow" cx="620" cy="118" r="16" fill="url(#xv-lamp)"/><rect x="618.5" y="122" width="3" height="44" fill="#2B2724"/><rect x="614" y="111" width="12" height="12" rx="1.5" fill="#2B2724"/><rect x="616.5" y="113.5" width="7" height="7" fill="#F2C879" class="xv-win"/><path d="M613 111L620 105L627 111Z" fill="#F5F3EE"/>` +
    house(650, 70, 52, 28, "#33403A") + win(660, 124, 9, 11, true) + win(678, 124, 9, 11, true) + win(698, 124, 9, 11, false) + door(680, GY, true) +
    // Netzwerk: gepunktete Goldlinie zwischen den Gruppen, Knoten über den Köpfen
    `<path class="xv-net" d="${net(NODES)}" fill="none" stroke="#F2C879" stroke-width="1.3" stroke-linecap="round" stroke-dasharray=".1 5" opacity=".35"/>` +
    // Gruppe 1: Handschlag
    person(98, 44, "#E0574A", "#F2C879", "beanie", "shake", 1) + person(126, 40, "#8CCFC6", "#F2C879", "", "shake", -1) +
    // Gruppe 2: winkt jemandem zu, der dazukommt
    person(238, 46, "#EDE6D6", "#E0574A", "cap", "wave", 1) + person(282, 36, "#1F5A41", "#F2C879", "beanie", "walk", -1) +
    // Gruppe 3: am Stand mit Tassen
    person(404, 42, "#8CCFC6", "#E0574A", "beanie", "cup", 1) + person(430, 37, "#E0574A", "#EDE6D6", "", "cup", -1) + person(458, 46, "#2A2F2C", "#F2C879", "cap", "cup", -1) +
    NODES.map(([a, b]) => `<circle class="xv-node" cx="${a}" cy="${b}" r="4.5" fill="url(#xv-lamp)"/><circle cx="${a}" cy="${b}" r="1.6" fill="#F2C879"/>`).join("") +
    // Schneehaufen am Boden
    `<path d="M0 170Q40 160 90 166Q150 158 230 166Q300 160 380 167Q460 160 540 166Q620 159 700 166Q740 162 760 168V180H0Z" fill="#F5F3EE" opacity=".9"/>` +
    `</svg>`;
  // ---------- Großer Baum für den Hero der Startseite (viewBox 400 × 560, feste Werte) ----------
  const BIG = [[200, 52, 70, 88], [200, 118, 105, 108], [200, 200, 140, 122], [200, 292, 176, 138]];
  const bigLights = [], bigBalls = [];
  BIG.forEach(([c, y, a, b], i) => {
    const y0 = y + b * 0.55, x0 = c - a * 0.52, x1 = c + a * 0.52, cy = y0 + 22;
    for (let k = 1; k < 8; k++) {
      const t = k / 8, u = 1 - t;
      bigLights.push([fx(u * u * x0 + 2 * u * t * c + t * t * x1), fx(u * u * (y0 - 10) + 2 * u * t * cy + t * t * (y0 + 8))]);
    }
    bigBalls.push([c - a * 0.35, y + b * 0.88, ["#E0574A", "#8CCFC6", "#F2C879"][i % 3]], [c + a * 0.4, y + b * 0.8, ["#F2C879", "#E0574A", "#8CCFC6"][i % 3]], [c + a * 0.05, y + b * 0.97, ["#8CCFC6", "#F2C879", "#E0574A"][i % 3]]);
  });
  const TREE = `<defs><radialGradient id="xt-star"><stop offset="0" stop-color="#F2C879" stop-opacity=".5"/><stop offset="1" stop-color="#F2C879" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="xt-l"><stop offset="0" stop-color="#F2C879" stop-opacity=".85"/><stop offset="1" stop-color="#F2C879" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="xt-snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F5F3EE"/><stop offset="1" stop-color="#DCDDD8"/></linearGradient></defs>` +
    `<ellipse cx="200" cy="300" rx="190" ry="240" fill="url(#xt-star)" opacity=".18"/>` +
    `<rect x="184" y="420" width="32" height="90" rx="3" fill="#3B2C21"/>` +
    BIG.map(([c, y, a, b]) => `<path d="${tier(c, y, a + 4, b + 2)}" fill="#123328"/><path d="${tier(c, y, a, b)}" fill="#18402F"/><path d="${half(c, y, a, b)}" fill="#1F5A41"/>`).join("") +
    `<g fill="none" stroke="#F5F3EE" stroke-linecap="round" stroke-width="6" opacity=".88">${BIG.map(([c, y, a, b]) => `<path d="${cap(c, y, a + 2, b)}"/>`).join("")}</g>` +
    BIG.map(([c, y, a, b]) => { const y0 = y + b * 0.55; return `<path d="M${fx(c - a * 0.52)} ${fx(y0 - 10)}Q${c} ${fx(y0 + 22)} ${fx(c + a * 0.52)} ${fx(y0 + 8)}" fill="none" stroke="#5C5A52" stroke-width="1.4" opacity=".85"/>`; }).join("") +
    bigLights.map(([x, y]) => `<circle class="xfs-glow" cx="${x}" cy="${y}" r="11" fill="url(#xt-l)"/><circle class="xfs-light" cx="${x}" cy="${y}" r="3.4" fill="#F2C879"/>`).join("") +
    bigBalls.map(([x, y, c]) => `<circle cx="${fx(x)}" cy="${fx(y)}" r="9" fill="${c}"/><circle cx="${fx(x - 3)}" cy="${fx(y - 3.2)}" r="2.4" fill="#fff" opacity=".55"/>`).join("") +
    `<circle class="xfs-glow" cx="200" cy="40" r="44" fill="url(#xt-star)"/><path d="${star(200, 40, 24, 10)}" fill="#F2C879"/>` +
    `<path d="M40 560Q80 500 160 512Q200 500 240 512Q320 500 360 560Z" fill="url(#xt-snow)"/>`;
  // ---------- Wald für die Fußzeile (rechts, eigenes SVG, viewBox 360 × 150, feste Werte) ----------
  // Geschmückte Tanne in der Mitte (Stern, Lichter in Gold, Kugeln in Rot, Gold, Salbei), dazu neun Tannen in
  // drei Tiefen: hinten klein, dunkel und blass, Mitte halb kräftig, vorn mit vollen Grüntönen; Schneekappen
  // auf jeder Ebene. Geschenke am Fuß der Tanne, Schneemann links davor.
  // Boden: alle Stämme, Geschenke und der Schneemann stehen auf y = FG (12 Einheiten über der SVG-Unterkante)
  // und reichen 2–4 Einheiten darunter. Das SVG sitzt mit bottom: 0 HINTER der Schneekante (.xmas-foot__ground,
  // xmas.css); die Kante liegt überall höher als FG und deckt die Füße ab – kein eigener Schneehaufen, keine Lücke.
  const FG = 138;
  const TIERS = [[180, 26, 23, 28], [180, 46, 34, 34], [180, 70, 46, 42]];
  const LIGHTS = [], BALLS = [], GARLAND = [];
  TIERS.forEach(([c, y, a, b], i) => {
    // Lichterkette als Bogen über jede Ebene, vier Lichter darauf; drei Kugeln je Ebene
    const y0 = y + b * 0.62, x0 = c - a * 0.5, x1 = c + a * 0.5, p0 = y0 - 4, p1 = y0 + 9, p2 = y0 + 3;
    GARLAND.push(`M${fx(x0)} ${fx(p0)}Q${c} ${fx(p1)} ${fx(x1)} ${fx(p2)}`);
    for (let k = 1; k < 5; k++) {
      const t = k / 5, u = 1 - t;
      LIGHTS.push([fx(u * u * x0 + 2 * u * t * c + t * t * x1), fx(u * u * p0 + 2 * u * t * p1 + t * t * p2)]);
    }
    BALLS.push([fx(c - a * 0.4), fx(y + b * 0.86), ["#E0574A", "#8CCFC6", "#F2C879"][i]], [fx(c + a * 0.42), fx(y + b * 0.8), ["#F2C879", "#E0574A", "#8CCFC6"][i]], [fx(c + a * 0.08), fx(y + b * 0.98), ["#8CCFC6", "#F2C879", "#E0574A"][i]]);
  });
  // Kleine Tanne: x Mitte, h Höhe von der Spitze bis zum Boden, d Tiefe (0 hinten, 1 Mitte, 2 vorn)
  const FIR = [[0, 0.19, 0.28], [0.18, 0.27, 0.3], [0.38, 0.35, 0.36]];
  const fir = (x, h, d) => {
    const top = FG - h, tw = fx(Math.max(3, h * 0.08));
    const ts = FIR.map(([o, w, k]) => [x, fx(top + o * h), fx(w * h), fx(k * h)]);
    let s = `<rect x="${fx(x - tw / 2)}" y="${fx(top + 0.7 * h)}" width="${tw}" height="${fx(0.3 * h + 4)}" fill="#3B2C21"/>`;
    s += ts.map(([c, y, a, b]) => d
      ? `<path d="${tier(c, y, a + 1.5, b + 1)}" fill="${d > 1 ? "#123328" : "#10291F"}"/><path d="${tier(c, y, a, b)}" fill="${d > 1 ? "#18402F" : "#123328"}"/><path d="${half(c, y, a, b)}" fill="${d > 1 ? "#1F5A41" : "#18402F"}"/>`
      : `<path d="${tier(c, y, a, b)}" fill="#10291F"/>`).join("");
    s += `<g fill="none" stroke="#F5F3EE" stroke-linecap="round" stroke-width="${[1.6, 2, 2.4][d]}" opacity="${[0.45, 0.7, 0.85][d]}">${ts.map(([c, y, a, b]) => `<path d="${cap(c, y, a, b)}"/>`).join("")}</g>`;
    return d < 2 ? `<g opacity="${d ? 0.85 : 0.5}">${s}</g>` : s;
  };
  // Geschenk: Unterkante y + h (eine Einheit unter FG, also leicht im Schnee)
  const gift = (x, y, w, h, fill, shade, bow) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${fill}"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h * 0.22}" fill="${shade}" opacity=".35"/>` +
    `<rect x="${x + w / 2 - 1.6}" y="${y}" width="3.2" height="${h}" fill="#F2C879"/>` +
    `<rect x="${x}" y="${y + h * 0.42}" width="${w}" height="3" fill="#F2C879"/>` +
    (bow ? `<path d="M${x + w / 2} ${y}c-4-6-10-5-8 0c1 2 5 1 8 0zM${x + w / 2} ${y}c4-6 10-5 8 0c-1 2-5 1-8 0z" fill="#D9A94F"/>` : "");
  const SCENE = VILLAGE + `<svg class="xmas-foot__scene" viewBox="0 0 360 150" preserveAspectRatio="xMidYMax slice">` +
    `<defs><radialGradient id="xfs-star"><stop offset="0" stop-color="#F2C879" stop-opacity=".55"/><stop offset="1" stop-color="#F2C879" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="xfs-l"><stop offset="0" stop-color="#F2C879" stop-opacity=".8"/><stop offset="1" stop-color="#F2C879" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="xfs-snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F5F3EE"/><stop offset="1" stop-color="#DCDDD8"/></linearGradient></defs>` +
    // Hinten: vier kleine, blasse Tannen; Mitte: zwei halb kräftige
    fir(40, 58, 0) + fir(112, 64, 0) + fir(248, 60, 0) + fir(322, 54, 0) +
    fir(78, 76, 1) + fir(268, 80, 1) +
    // Große Tanne: Stamm, Ebenen (Schatten, Fläche, Licht von links), Schneekappen
    `<rect x="174" y="108" width="12" height="34" rx="1.5" fill="#3B2C21"/>` +
    TIERS.map(([c, y, a, b]) => `<path d="${tier(c, y, a + 2, b + 1)}" fill="#123328"/><path d="${tier(c, y, a, b)}" fill="#18402F"/><path d="${half(c, y, a, b)}" fill="#1F5A41"/>`).join("") +
    `<g fill="none" stroke="#F5F3EE" stroke-linecap="round" stroke-width="3" opacity=".85">${TIERS.map(([c, y, a, b]) => `<path d="${cap(c, y, a + 1, b)}"/>`).join("")}</g>` +
    // Lichterkette: feine Linien, glimmende Lichter, Kugeln
    `<path d="${GARLAND.join("")}" fill="none" stroke="#5C5A52" stroke-width=".8" opacity=".8"/>` +
    LIGHTS.map(([x, y]) => `<circle class="xfs-glow" cx="${x}" cy="${y}" r="5" fill="url(#xfs-l)"/><circle class="xfs-light" cx="${x}" cy="${y}" r="1.6" fill="#F2C879"/>`).join("") +
    BALLS.map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="${c}"/><circle cx="${fx(x - 1.1)}" cy="${fx(y - 1.2)}" r="1" fill="#fff" opacity=".55"/>`).join("") +
    // Stern mit Schein
    `<circle class="xfs-star-glow" cx="180" cy="24" r="16" fill="url(#xfs-star)"/><path d="${star(180, 24, 9, 3.8)}" fill="#F2C879"/>` +
    // Vorn: drei kräftige Tannen
    fir(20, 52, 2) + fir(300, 58, 2) + fir(340, 48, 2) +
    // Geschenke am Fuß der großen Tanne
    gift(134, 114, 24, 25, "#E0574A", "#000", true) + gift(156, 120, 16, 19, "#8CCFC6", "#000", false) +
    gift(190, 112, 24, 27, "#EDE6D6", "#000", true) + gift(212, 120, 16, 19, "#E0574A", "#000", false) +
    // Schneemann links vor dem Wald (Unterkante y = 140)
    `<g transform="translate(70 -3)">` +
    `<circle cx="42" cy="130" r="13" fill="url(#xfs-snow)"/><circle cx="42" cy="110" r="9" fill="url(#xfs-snow)"/>` +
    `<circle cx="39" cy="108" r="1.1" fill="#2A2A26"/><circle cx="45" cy="108" r="1.1" fill="#2A2A26"/><path d="M42 111l6 1.5-6 1z" fill="#D9A94F"/>` +
    `<path d="M33 116q9 5 18 0v3q-9 5-18 0z" fill="#E0574A"/><circle cx="42" cy="125" r="1" fill="#2A2A26"/><circle cx="42" cy="131" r="1" fill="#2A2A26"/>` +
    `</g>` +
    `</svg><span class="xmas-foot__ground"></span>`;
})();
