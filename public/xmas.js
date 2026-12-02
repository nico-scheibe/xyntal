// Xyntal – Weihnachts-Look (1. Dezember bis 6. Januar), Aussehen in xmas.css.
// Wird nur vom Lader am Ende von account-menu.js eingebunden; der prüft Datum, ?xmas=1 / ?xmas=0,
// Admin-Seiten, Profilseiten (xyntal.com/name) und eingebettete Ansichten. Läuft ohne Bibliotheken.
// Leitidee (Vorgabe ux-designer): Warmes Gold ist die einzige Lichtquelle. Die Lichterkette schaltet sich
// ein, ihr Schein fällt auf die Seite, dann beginnt der Schnee. Schnee bleibt am Seitenende liegen.
// Teile:
//   - Lichterkette an der Unterkante der Kopfzeile, Lichtschein darunter
//   - Weihnachts-Logo als animiertes WebP im Logo-Link (Platz reserviert, Navigation rückt mit)
//   - Schnee in drei Tiefen (hinten klein/blass, Mitte, vorn groß und unscharf), vorn über der Textspalte blasser
//   - Schneedecke mit Weihnachtsdorf (Menschen, Netzwerk-Linien) und Tanne oben in footer.foot (nicht auf /nachrichten)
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
  css.href = "/xmas.css?v=11";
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
    if (header) {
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
    if (logo) {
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
    }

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
      // Größen Desktop / Handy (Breite × Höhe), Körper hell oben links → dunkel unten rechts, Band
      const GIFTS = [
        { d: [64, 54], m: [44, 38], c: ["#E0574A", "#A8352B"], band: "#F2C879" },
        { d: [52, 44], m: [40, 34], c: ["#8CCFC6", "#4E9A90"], band: "#F2C879" },
        { d: [72, 60], m: [48, 40], c: ["#ECEAE4", "#B9B7B0"], band: "#E0574A" },
        { d: [56, 48], m: [42, 36], c: ["#1F3A31", "#12241E"], band: "#F2C879" },
      ];
      const opened = new Set();
      const btns = GIFTS.map((g, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `xmas-gift xmas-gift--${i}`;
        b.dataset.giftIndex = String(i);
        b.style.setProperty("--gw", `${g.d[0]}px`); b.style.setProperty("--gh", `${g.d[1]}px`);
        b.style.setProperty("--gwm", `${g.m[0]}px`); b.style.setProperty("--ghm", `${g.m[1]}px`);
        // Geschenk-Zeichnung: nur feste Werte aus GIFTS, keine Daten von außen
        b.innerHTML = `<span class="xmas-gift__box"><svg viewBox="0 0 100 84" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs>` +
          `<linearGradient id="xgb${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${g.c[0]}"/><stop offset="1" stop-color="${g.c[1]}"/></linearGradient>` +
          `<linearGradient id="xgs${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
          `<linearGradient id="xgr${i}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${g.band}"/><stop offset=".5" stop-color="#FFF6E6" stop-opacity=".9"/><stop offset="1" stop-color="${g.band}"/></linearGradient>` +
          `<radialGradient id="xgg${i}"><stop offset="0" stop-color="#F2C879" stop-opacity=".32"/><stop offset="1" stop-color="#F2C879" stop-opacity="0"/></radialGradient></defs>` +
          `<ellipse cx="50" cy="82" rx="50" ry="5" fill="url(#xgg${i})"/>` +
          `<rect x="9" y="32" width="82" height="50" rx="3" fill="url(#xgb${i})"/><rect x="9" y="32" width="82" height="50" rx="3" fill="url(#xgs${i})"/>` +
          `<rect x="9" y="32" width="82" height="4" fill="#000" opacity=".22"/>` +
          `<rect x="46" y="32" width="8" height="50" fill="url(#xgr${i})" opacity=".92"/>` +
          `<g class="xmas-gift__lid"><rect x="5" y="21" width="90" height="13" rx="2.5" fill="url(#xgb${i})"/><rect x="5" y="21" width="90" height="13" rx="2.5" fill="url(#xgs${i})"/>` +
          `<rect x="7" y="21.3" width="86" height=".9" rx=".45" fill="#fff" opacity=".6"/>` +
          `<rect x="46" y="21" width="8" height="13" fill="url(#xgr${i})"/>` +
          `<path d="M50 21c-5-10-17-11-16-4c1 4 9 5 16 4zM50 21c5-10 17-11 16-4c-1 4-9 5-16 4z" fill="${g.band}"/>` +
          `<path d="M47.5 17.5c-3-5-9-6.5-10.5-3.5M52.5 17.5c3-5 9-6.5 10.5-3.5" fill="none" stroke="#fff" stroke-width=".9" stroke-linecap="round" opacity=".55"/>` +
          `<ellipse cx="50" cy="20.5" rx="3.4" ry="2.8" fill="${g.band}"/><ellipse cx="49" cy="19.6" rx="1.2" ry=".8" fill="#fff" opacity=".6"/></g></svg>` +
          `<span class="xmas-gift__shine"></span></span>`;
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
        gs.src = "/xmas-gifts.js?v=2";
        gs.defer = true;
        gs.dataset.xmasGifts = "";
        document.head.append(gs);
      }

      // Lage: zwei Geschenke links, zwei rechts vom Fuß (bx, by), Unterkante 8 px unter dem Fuß; darunter bleiben
      // 18 px frei (Hinweis von xmas-gifts.js), die Trennlinie liegt 40 px unter dem Fuß
      let lay = null;
      const position = (d) => {
        lay = d;
        const ph = !!d.phone, f = ph ? [-1.25, -0.5, 0.5, 1.25] : [-0.95, -0.45, 0.45, 0.95];
        const span = d.r0 * (ph ? 1.25 : 0.95) + (ph ? 34 : 50);
        const ch = ph ? 48 : 60;
        gifts.style.left = `${Math.round(d.bx - span)}px`;
        gifts.style.top = `${Math.round(d.by + 8 - ch)}px`;
        gifts.style.width = `${Math.round(span * 2)}px`;
        gifts.style.height = `${ch}px`;
        gifts.classList.toggle("is-row", ph);   // Handy-Reihe (xmas-gifts.css setzt den Hinweis dann enger darunter)
        btns.forEach((b, i) => {
          const g = GIFTS[i], w = Math.max(48, ph ? g.m[0] : g.d[0]);
          b.style.left = `${Math.round(span + f[i] * d.r0 - w / 2)}px`;
          b.style.width = `${w}px`;
        });
      };
      let entered = false, shineT = 0;
      const enter = (now) => {
        if (entered) return;
        entered = true;
        btns.forEach((b, i) => setTimeout(() => b.classList.add("is-in"), now || still ? 0 : i * 90));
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
    // Erscheint 1,8 s nach dem Laden, blendet nach 8 s (Handy 6 s) aus; Zeiger oder Fokus auf der Karte hält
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
      setTimeout(() => {
        card.classList.add("is-in");
        left = mobile() ? 6000 : 8000;
        if (held) since = Date.now(); else run();
      }, 1800);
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
    const plan = () => {
      const p = mobile() ? [22, 14, 2] : [60, 36, 6];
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
      else Object.assign(f, { s: mobile() ? rnd(12, 16) : rnd(18, 28), v: rnd(55, 80), a: rnd(0.18, 0.28), z: 1, sw: rnd(14, 26) });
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
      w = cv.clientWidth; h = cv.clientHeight; dpr = Math.min(2, devicePixelRatio || 1);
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
      const m = mobile();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      for (const f of flakes) {
        const x = f.x + f.sw * Math.sin((6.283 * t) / f.P + f.ph);
        g.globalAlpha = f.a * readable(f, x, m);
        g.drawImage(f.L === 2 ? BLUR : DOT, x - f.s / 2, f.y - f.s / 2, f.s, f.s);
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
        if (fps < 40) {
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

  // ---------- Szene für die Fußzeile (handgebautes SVG, Boden = Schneekante in xmas.css) ----------
  // Tanne in drei Grüntönen mit Stern, Lichtern (Gold, glimmen) und Kugeln (Rot, Gold, Salbei), Geschenke,
  // zwei blasse Tannen dahinter, kleiner Schneemann. Feste Farben, keine externen Dateien.
  const tier = (cx, y, hw, hh) => `M${cx} ${y}L${cx + hw} ${y + hh}Q${cx} ${y + hh + 7} ${cx - hw} ${y + hh}Z`;
  const half = (cx, y, hw, hh) => `M${cx} ${y}L${cx} ${y + hh + 3.5}Q${cx - hw * 0.5} ${y + hh + 5} ${cx - hw} ${y + hh}Z`;
  // Schnee auf den Zweigen: Linie entlang der unteren Kante einer Ebene
  const cap = (cx, y, hw, hh) => `M${cx - hw} ${y + hh}Q${cx} ${y + hh + 7} ${cx + hw} ${y + hh}`;
  const TIERS = [[150, 22, 26, 34], [150, 44, 38, 40], [150, 70, 52, 46]];
  const LIGHTS = [[142, 50], [156, 56], [166, 62], [133, 66], [146, 74], [160, 82], [176, 90], [124, 92], [138, 100], [152, 106], [168, 112], [186, 116], [112, 114]];
  const BALLS = [[150, 62, "#E0574A"], [130, 86, "#8CCFC6"], [170, 78, "#F2C879"], [182, 104, "#E0574A"], [118, 106, "#F2C879"], [148, 92, "#E0574A"], [160, 120, "#8CCFC6"], [134, 120, "#E0574A"]];
  const star = (cx, cy, R, r) => {
    let d = "";
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2, rr = i % 2 ? r : R;
      d += `${i ? "L" : "M"}${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
    }
    return d + "Z";
  };
  const gift = (x, y, w, h, fill, shade, bow) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${fill}"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h * 0.22}" fill="${shade}" opacity=".35"/>` +
    `<rect x="${x + w / 2 - 1.6}" y="${y}" width="3.2" height="${h}" fill="#F2C879"/>` +
    `<rect x="${x}" y="${y + h * 0.42}" width="${w}" height="3" fill="#F2C879"/>` +
    (bow ? `<path d="M${x + w / 2} ${y}c-4-6-10-5-8 0c1 2 5 1 8 0zM${x + w / 2} ${y}c4-6 10-5 8 0c-1 2-5 1-8 0z" fill="#D9A94F"/>` : "");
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
  const SCENE = VILLAGE + `<svg class="xmas-foot__scene" viewBox="0 0 300 160" preserveAspectRatio="xMidYMax meet">` +
    `<defs><radialGradient id="xfs-star"><stop offset="0" stop-color="#F2C879" stop-opacity=".55"/><stop offset="1" stop-color="#F2C879" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="xfs-l"><stop offset="0" stop-color="#F2C879" stop-opacity=".8"/><stop offset="1" stop-color="#F2C879" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="xfs-snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F5F3EE"/><stop offset="1" stop-color="#DCDDD8"/></linearGradient></defs>` +
    // Hintergrund: zwei blasse Tannen
    `<g fill="#10291F">${[[236, 70, 22, 26], [236, 88, 30, 30], [236, 108, 38, 32], [272, 92, 16, 20], [272, 106, 22, 22], [272, 122, 28, 22]].map(([c, y, a, b]) => `<path d="${tier(c, y, a, b)}"/>`).join("")}</g>` +
    `<g fill="none" stroke="#F5F3EE" stroke-linecap="round" stroke-width="2" opacity=".45">${[[236, 70, 22, 26], [236, 88, 30, 30], [236, 108, 38, 32], [272, 92, 16, 20], [272, 106, 22, 22]].map(([c, y, a, b]) => `<path d="${cap(c, y, a, b)}"/>`).join("")}</g>` +
    // Stamm, Tanne (Schatten, Fläche, Licht von links), Schneekappen
    `<rect x="144" y="128" width="12" height="16" rx="1.5" fill="#3B2C21"/>` +
    TIERS.map(([c, y, a, b]) => `<path d="${tier(c, y, a + 2, b + 1)}" fill="#123328"/><path d="${tier(c, y, a, b)}" fill="#18402F"/><path d="${half(c, y, a, b)}" fill="#1F5A41"/>`).join("") +
    `<g fill="none" stroke="#F5F3EE" stroke-linecap="round" stroke-width="3" opacity=".85">${TIERS.map(([c, y, a, b]) => `<path d="${cap(c, y, a + 1, b)}"/>`).join("")}</g>` +
    // Lichterkette am Baum: feine Linien, glimmende Lichter
    `<path d="M136 50Q152 60 168 56M120 72Q150 86 182 74M110 98Q150 116 192 100M104 120Q150 132 198 118" fill="none" stroke="#5C5A52" stroke-width=".8" opacity=".8"/>` +
    LIGHTS.map(([x, y]) => `<circle class="xfs-glow" cx="${x}" cy="${y}" r="5" fill="url(#xfs-l)"/><circle class="xfs-light" cx="${x}" cy="${y}" r="1.6" fill="#F2C879"/>`).join("") +
    BALLS.map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="3.6" fill="${c}"/><circle cx="${x - 1.2}" cy="${y - 1.3}" r="1" fill="#fff" opacity=".55"/>`).join("") +
    // Stern mit Schein
    `<circle class="xfs-star-glow" cx="150" cy="18" r="18" fill="url(#xfs-star)"/><path d="${star(150, 18, 9, 3.8)}" fill="#F2C879"/>` +
    // Geschenke
    gift(96, 122, 24, 20, "#E0574A", "#000", true) + gift(118, 130, 16, 12, "#8CCFC6", "#000", false) +
    gift(162, 118, 24, 24, "#EDE6D6", "#000", true) + gift(184, 128, 18, 14, "#E0574A", "#000", false) +
    // Schneemann links
    `<circle cx="42" cy="130" r="13" fill="url(#xfs-snow)"/><circle cx="42" cy="110" r="9" fill="url(#xfs-snow)"/>` +
    `<circle cx="39" cy="108" r="1.1" fill="#2A2A26"/><circle cx="45" cy="108" r="1.1" fill="#2A2A26"/><path d="M42 111l6 1.5-6 1z" fill="#D9A94F"/>` +
    `<path d="M33 116q9 5 18 0v3q-9 5-18 0z" fill="#E0574A"/><circle cx="42" cy="125" r="1" fill="#2A2A26"/><circle cx="42" cy="131" r="1" fill="#2A2A26"/>` +
    // Schneehaufen am Fuß
    `<path d="M20 144Q60 130 96 140Q150 130 210 140Q250 132 290 144Z" fill="url(#xfs-snow)"/>` +
    `</svg><span class="xmas-foot__ground"></span>`;
})();
