// Baukasten der Profilseite xyntal.com/name (Seite Version 2): Design-Grundwerte, Themes, Abschnitte, eigenes CSS und Widgets.
// Eine Seite ist { v: 2, theme, sections, css }. Gezeichnet wird sie von u.js (öffentlich) und profile-builder.js (Editor);
// geprüft wird sie hier (normalize) und in der Datenbank (page_check, Migration 20261226120000_profil_baukasten.sql).
// Abschnitte liegen untereinander und passen sich über Container-Abfragen an jede Breite an (profile-kit.css).
(() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const str = (v, max) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").slice(0, max) : "");
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v || "")) ? String(v).toLowerCase() : d);
  const safeUrl = (u) => { try { const x = new URL(String(u || "").trim()); return /^https?:$/.test(x.protocol) && String(u).length <= 500 ? x.href : ""; } catch { return ""; } };
  const ID = /^[a-z0-9]{4,24}$/;
  const NAME = /^[a-z][a-z0-9-]{0,23}$/;
  // Eigene Bilder: Bucket page-media (konto/datei) oder eigener Server (s/konto/datei) – wie page-canvas.js
  const MEDIA = /^(s\/)?[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|gif)$/;
  const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  // ---- Grenzen: dieselben Zahlen prüft page_check in der Datenbank ----
  const LIMITS = { sections: 40, items: 12, stats: 6, css: 12000, code: 16000, codeSections: 3, text: 2000 };

  // ---- Design-Grundwerte ----
  // Schriften: [Name, CSS-Schriftkette]. IBM Plex, Archivo und JetBrains Mono kommen aus fonts/fonts.css, die übrigen aus
  // fonts/kit-fonts.css (eigene Familiennamen „Xp …“, damit fremde Fallback-Ketten sie nie anfordern). Der Browser lädt
  // nur Dateien von Familien, die auf der Seite wirklich vorkommen. Neue Schrift: Datei + @font-face + Eintrag hier
  // (und in page_check); Paare in FONT_PAIRS.
  const FONTS = {
    plex: ["IBM Plex", '"IBM Plex Sans", system-ui, sans-serif'],
    archivo: ["Archivo", '"Archivo", "IBM Plex Sans", system-ui, sans-serif'],
    serif: ["Source Serif", '"Xp Source Serif", "Iowan Old Style", "Source Serif 4", Georgia, "Times New Roman", serif'],
    mono: ["JetBrains Mono", '"JetBrains Mono", ui-monospace, monospace'],
    manrope: ["Manrope", '"Xp Manrope", "Manrope", system-ui, sans-serif'],
    inter: ["Inter", '"Xp Inter", system-ui, sans-serif'],
    grotesk: ["Space Grotesk", '"Xp Space Grotesk", system-ui, sans-serif'],
    bricolage: ["Bricolage", '"Xp Bricolage", system-ui, sans-serif'],
  };
  // Schriftpaare (Überschrift / Text): gratis, ebenso jede Einzelschrift für beides. Andere Mischungen gehören zu Plus
  // (page_check kennt dieselben Paare).
  const FONT_PAIRS = {
    klar: { label: "Klar", head: "plex", text: "plex" },
    startup: { label: "Startup", head: "grotesk", text: "manrope" },
    kraeftig: { label: "Kräftig", head: "archivo", text: "plex" },
    magazin: { label: "Magazin", head: "serif", text: "manrope" },
    buch: { label: "Buch", head: "serif", text: "serif" },
    plakat: { label: "Plakat", head: "bricolage", text: "inter" },
    code: { label: "Code", head: "mono", text: "plex" },
    modern: { label: "Modern", head: "manrope", text: "inter" },
  };
  // Theme-Wahl im Editor: Schrift des Themes → Paar
  const PRESET_PAIR = { plex: "klar", serif: "buch", mono: "code", archivo: "kraeftig" };
  const RADII = { sharp: ["Eckig", 4], soft: ["Weich", 16], round: ["Rund", 28] };
  const DENSITY = { compact: ["Kompakt", 40], normal: ["Normal", 64], airy: ["Luftig", 96] };
  const WIDTHS = { narrow: ["Schmal", 760], normal: ["Normal", 1040], wide: ["Breit", 1240] };
  const MOTION = { none: "Aus", subtle: "Dezent", lively: "Lebhaft" };
  // Fertige Themes; die Namen folgen den Karten-Themen (Vorlagen)
  const THEMES = {
    xyntal: { label: "Xyntal", bg: "#121211", surface: "#1b1b19", text: "#ede8dd", accent: "#8ccfc6", accent2: "#e6be78", font: "plex", radius: "soft" },
    paper: { label: "Papier", bg: "#f4f1ea", surface: "#ffffff", text: "#1c1c1c", accent: "#2f6f68", accent2: "#b5713a", font: "serif", radius: "soft" },
    midnight: { label: "Mitternacht", bg: "#0b0f1a", surface: "#141b2c", text: "#e6ecf5", accent: "#7aa2ff", accent2: "#b48cff", font: "plex", radius: "soft" },
    business: { label: "Business", bg: "#f6f7f9", surface: "#ffffff", text: "#111827", accent: "#2563eb", accent2: "#0e7490", font: "plex", radius: "sharp" },
    crypto: { label: "Krypto", bg: "#0a0a10", surface: "#15151f", text: "#edebff", accent: "#a78bfa", accent2: "#22d3ee", font: "mono", radius: "soft" },
    creative: { label: "Kreativ", bg: "#1a0f14", surface: "#28171f", text: "#fbede8", accent: "#ff8a6b", accent2: "#ffc46b", font: "archivo", radius: "round" },
    nature: { label: "Natur", bg: "#0f1612", surface: "#18231c", text: "#e8efe6", accent: "#7fd49b", accent2: "#e3c26b", font: "plex", radius: "round" },
    space: { label: "Weltraum", bg: "#05060f", surface: "#101228", text: "#e9e8ff", accent: "#8b7cff", accent2: "#ff7ce0", font: "archivo", radius: "soft" },
    minimal: { label: "Minimal", bg: "#0e0e0e", surface: "#181818", text: "#f5f5f5", accent: "#f5f5f5", accent2: "#9a9a9a", font: "plex", radius: "sharp" },
    // Gestaltungspaket (pack): nur mit Paket, Plus oder als Admin veröffentlichbar (page_check)
    luxe: { label: "Gold", pack: true, bg: "#0c0a07", surface: "#17130d", text: "#f3ead8", accent: "#d9b26a", accent2: "#f6dea6", font: "serif", radius: "sharp" },
    aurora: { label: "Aurora", pack: true, bg: "#060a13", surface: "#0e1524", text: "#eaf2ff", accent: "#5eead4", accent2: "#a78bfa", font: "archivo", radius: "round" },
    holo: { label: "Holo", pack: true, bg: "#f6f4fb", surface: "#ffffff", text: "#17142a", accent: "#6d4aff", accent2: "#ff4f9a", font: "archivo", radius: "round" },
    noir: { label: "Noir", pack: true, bg: "#050505", surface: "#111111", text: "#f7f7f7", accent: "#ff3b30", accent2: "#ffd60a", font: "archivo", radius: "sharp" },
  };
  // Hintergrund-Effekte der ganzen Seite: gehören zum Gestaltungspaket
  const FX = { none: "Ohne", aurora: "Aurora", mesh: "Farbverlauf", spotlight: "Lichtkegel", grid: "Raster 3D", beams: "Lichtstrahlen" };
  const isPackTheme = (theme) => !!(theme && ((THEMES[theme.preset] && THEMES[theme.preset].pack) || (theme.fx && theme.fx !== "none")));
  const COLOR_KEYS = ["bg", "surface", "text", "accent", "accent2"];

  // Farben rechnen: Mischung, Helligkeit, Kontrast nach WCAG 2.1
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const toHex = (a) => `#${a.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;
  const mix = (a, b, w) => { const x = rgb(a), y = rgb(b); return toHex(x.map((n, i) => n * w + y[i] * (1 - w))); };
  const lum = (h) => { const [r, g, b] = rgb(h).map((n) => { const c = n / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  // Vollständiges Theme: Voreinstellung plus eigene Werte
  function resolveTheme(theme) {
    const th = theme || {};
    const base = THEMES[th.preset] || THEMES.xyntal;
    const out = { preset: THEMES[th.preset] ? th.preset : "xyntal" };
    COLOR_KEYS.forEach((k) => { out[k] = hex(th[k], base[k]); });
    out.font = pick(th.font, Object.keys(FONTS), base.font);
    // Überschrift: fehlt sie, gilt die Textschrift (ältere Seiten bleiben unverändert)
    out.fontHead = pick(th.fontHead, Object.keys(FONTS), out.font);
    out.radius = pick(th.radius, Object.keys(RADII), base.radius);
    out.density = pick(th.density, Object.keys(DENSITY), "normal");
    out.width = pick(th.width, Object.keys(WIDTHS), "normal");
    out.motion = pick(th.motion, Object.keys(MOTION), "subtle");
    out.fx = pick(th.fx, Object.keys(FX), "none");
    return out;
  }
  function themeVars(theme) {
    const r = resolveTheme(theme);
    const muted = mix(r.text, r.bg, 0.66);
    const onAccent = contrast("#111111", r.accent) >= contrast("#ffffff", r.accent) ? "#111111" : "#ffffff";
    return {
      "--xp-bg": r.bg, "--xp-surface": r.surface, "--xp-text": r.text, "--xp-muted": muted,
      "--xp-line": mix(r.text, r.bg, 0.16), "--xp-line-2": mix(r.text, r.bg, 0.3),
      "--xp-accent": r.accent, "--xp-accent-2": r.accent2, "--xp-on-accent": onAccent,
      "--xp-soft": mix(r.accent, r.bg, 0.12),
      "--xp-font": FONTS[r.font][1], "--xp-font-head": FONTS[r.fontHead][1], "--xp-radius": `${RADII[r.radius][1]}px`,
      "--xp-space": `${DENSITY[r.density][1]}px`, "--xp-width": `${WIDTHS[r.width][1]}px`,
    };
  }
  // Lesbarkeit prüfen: Text braucht 4.5:1, Akzent (Knöpfe, Linien) 3:1
  function themeIssues(theme) {
    const r = resolveTheme(theme), out = [];
    if (contrast(r.text, r.bg) < 4.5) out.push("Text und Hintergrund haben zu wenig Kontrast.");
    if (contrast(r.text, r.surface) < 4.5) out.push("Text auf Flächen ist schwer lesbar.");
    if (contrast(r.accent, r.bg) < 3) out.push("Die Akzentfarbe hebt sich kaum vom Hintergrund ab.");
    if (contrast(mix(r.text, r.bg, 0.66), r.bg) < 3) out.push("Gedämpfter Text wird schwer lesbar.");
    return out;
  }

  // Paar zu Überschrift/Text (Schlüssel oder ""); Mischung ohne Paar und mit zwei Schriften gehört zu Plus
  function pairOf(theme) {
    const r = resolveTheme(theme);
    return Object.keys(FONT_PAIRS).find((k) => FONT_PAIRS[k].head === r.fontHead && FONT_PAIRS[k].text === r.font) || "";
  }
  function fontNeedsPlus(theme) {
    const r = resolveTheme(theme);
    return r.fontHead !== r.font && !pairOf(theme);
  }

  // ---- Overlays je Abschnitt ----
  // Ein Abschnitt hat ov = [{ k, c, o, d, m }]: k Schlüssel, c Farbe ("accent", "accent2", "text" oder #rrggbb),
  // o Deckkraft 10–100 in 5er-Schritten (Lage „top“ höchstens 60), d Dichte 1–5, m bewegt. Gratis 1, Plus bis 3
  // (page_check prüft dieselben Werte). pos: hinter dem Inhalt (back) oder darüber (top, klickt nicht mit);
  // move: kann sich bewegen; c/d: Farbe bzw. Dichte einstellbar; o: Grund-Deckkraft; c0: Grundfarbe.
  const OVERLAYS = {
    particles: { label: "Partikel", pos: "back", move: true, c: true, d: true, o: 60 },
    network: { label: "Netz", pos: "back", move: true, c: true, d: true, o: 50 },
    aurora: { label: "Aurora", pos: "back", move: true, c: true, d: false, o: 50 },
    stars: { label: "Sterne", pos: "back", move: true, c: true, d: true, o: 70 },
    glow: { label: "Leuchten", pos: "back", move: true, c: true, d: true, o: 40 },
    waves: { label: "Wellen", pos: "back", move: true, c: true, d: true, o: 35 },
    grid: { label: "Raster", pos: "back", move: false, c: true, d: true, o: 20 },
    dots: { label: "Punkte", pos: "back", move: false, c: true, d: true, o: 30 },
    grain: { label: "Körnung", pos: "top", move: false, c: false, d: false, o: 20 },
    vignette: { label: "Vignette", pos: "top", move: false, c: true, d: false, o: 50, c0: "#000000" },
    scan: { label: "Scanlines", pos: "top", move: false, c: true, d: true, o: 25, c0: "#000000" },
  };
  const OV_COLORS = { accent: "Akzent", accent2: "Akzent 2", text: "Text" };
  // Höchstens 3 Overlays je Abschnitt, höchstens 2 bewegte auf der ganzen Seite (auch die der Freien Fläche)
  const OV_LIMITS = { perSection: 3, free: 1, moving: 2 };
  // Bewegte Overlays der Freien Fläche (page-canvas.js OVERLAYS)
  const CANVAS_MOVING = ["particles", "network", "aurora", "stars", "glow", "waves", "snow"];
  function cleanOv(list) {
    const out = [], seen = new Set();
    (Array.isArray(list) ? list : []).forEach((x) => {
      if (out.length >= OV_LIMITS.perSection || !x || typeof x !== "object" || !OVERLAYS[x.k] || seen.has(x.k)) return;
      seen.add(x.k);
      const def = OVERLAYS[x.k];
      const c = Object.prototype.hasOwnProperty.call(OV_COLORS, x.c) ? x.c : hex(x.c, "accent");
      const on = Number(x.o), dn = Number(x.d);
      const o = Math.max(10, Math.min(def.pos === "top" ? 60 : 100, Number.isFinite(on) && x.o !== null && x.o !== "" ? Math.round(on / 5) * 5 : def.o));
      const d = Math.max(1, Math.min(5, Number.isFinite(dn) && x.d !== null && x.d !== "" ? Math.round(dn) : 3));
      out.push({ k: x.k, c, o, d, m: def.move && x.m === true });
    });
    return out;
  }
  // Bewegte Overlays einer Seite (Editor: alle Abschnitte, auch ausgeblendete); skip = { id, i } zählt nicht mit
  function movingOverlays(page, skip) {
    let n = 0;
    ((page && page.sections) || []).forEach((s) => {
      if (!s) return;
      if (s.type === "canvas" && s.props && s.props.page) n += (Array.isArray(s.props.page.ov) ? s.props.page.ov : []).filter((k) => CANVAS_MOVING.includes(k)).length;
      (Array.isArray(s.ov) ? s.ov : []).forEach((e, i) => { if (e && e.m && !(skip && skip.id === s.id && skip.i === i)) n++; });
    });
    return n;
  }
  // Farbe eines Overlays als #rrggbb
  const ovColor = (e, th) => (e.c === "accent" ? th.accent : e.c === "accent2" ? th.accent2 : e.c === "text" ? th.text : e.c);
  // HTML der Overlays eines Abschnitts; run(e) sagt, ob sich dieses bewegen darf (Grenze der Seite, Bewegung „Aus“)
  function ovHtml(s, th, run) {
    const out = { back: "", top: "" };
    (s.ov || []).forEach((e) => {
      const def = OVERLAYS[e.k], col = ovColor(e, th), m = def.move && e.m && run();
      const col2 = e.c === "accent2" ? th.accent : th.accent2;
      // Leuchten/Wellen: so viele Flecken bzw. Wellen wie die Dichte; am Handy (< 600 px) nur die Hälfte (xp-ov-x)
      const half = Math.ceil(e.d / 2);
      const kids = e.k === "glow" || e.k === "waves" ? Array.from({ length: e.d }, (_, i) => `<i style="--i:${i}"${i >= half ? ' class="xp-ov-x"' : ""}></i>`).join("") : "";
      out[def.pos] += `<div class="xp-ov xp-ov-${e.k}" data-pos="${def.pos}" data-d="${e.d}"${m ? " data-m" : ""} data-rgb="${rgb(col).join(",")}" style="--ov-c:${col};--ov-c2:${col2};opacity:${e.o / 100}" aria-hidden="true">${kids}</div>`;
    });
    return out;
  }

  // ---- Stil eines Abschnitts ----
  const STYLE = {
    bg: { none: "Keiner", surface: "Fläche", soft: "Akzent hell", accent: "Akzent" },
    pad: { s: "Klein", m: "Mittel", l: "Groß" },
    align: { left: "Links", center: "Mitte" },
    anim: { none: "Keine", fade: "Einblenden", up: "Von unten", zoom: "Zoom" },
  };

  // ---- Abschnitte ----
  // fields: was der Editor anbietet und normalize übernimmt. items: Liste von Einträgen mit eigenen Feldern.
  // render(s, ctx) liefert HTML; Texte der Person immer mit esc() und data-no-i18n.
  const T = (ctx, s) => esc(ctx.t(s));
  const title = (s, ctx, fallback) => {
    const v = s.props.title !== undefined && s.props.title !== "" ? s.props.title : fallback ? ctx.t(fallback) : "";
    return v ? `<h2 class="xp-h2"${s.props.title ? " data-no-i18n" : ""}>${esc(v)}</h2>` : "";
  };
  const prose = (v, cls = "xp-prose") => `<p class="${cls}" data-no-i18n>${esc(v)}</p>`;
  // ---- Abschnitte mit Daten aus der App (venture, proof, updates): Platzhalter beim Rendern, fillLive füllt sie
  const ASK = [
    ["join", "Mitmachen", "Ich will bei deinem Vorhaben mitbauen"],
    ["hire", "Auftrag", "Ich habe ein Projekt für dich"],
    ["invest", "Investieren", "Ich möchte unterstützen oder investieren"],
    ["feedback", "Feedback", "Ich habe Feedback oder eine Idee"],
    ["coffee", "Kennenlernen", "Lass uns einfach mal sprechen"],
  ];
  const live = (s, ctx, attrs, hint) => `<div class="xp-live" data-xp-live="${esc(s.type)}" data-variant="${esc(s.variant || "")}"${
    Object.entries(attrs).map(([k, v]) => ` data-${k}="${esc(v)}"`).join("")}>${ctx.editing
    ? `<p class="xp-live-hint">${T(ctx, hint)}</p>` : `<p class="xp-live-hint" aria-busy="true">${T(ctx, "Wird geladen …")}</p>`}</div>`;
  const dateLabel = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(document.documentElement.lang === "en" ? "en-GB" : "de-DE", { day: "numeric", month: "short", year: "numeric" }); };
  const COMMIT = { fulltime: "Vollzeit", parttime: "Teilzeit", sidegig: "Nebenbei", flexible: "Flexibel" };
  const MODE = { remote: "Remote", hybrid: "Hybrid", onsite: "Vor Ort" };

  function ventureHtml(box, data, ctx) {
    const list = data.openings || [];
    if (!list.length) return `<p class="xp-live-hint">${T(ctx, "Gerade sind keine Rollen offen.")}</p>`;
    return `<ul class="xp-roles${box.dataset.variant === "list" ? " is-list" : ""}">${list.map((o) => {
      const hours = o.hoursMin || o.hoursMax ? `${o.hoursMin || "?"}–${o.hoursMax || "?"} h/${ctx.t("Woche")}` : "";
      const meta = [o.project || o.workspace, COMMIT[o.commitment] ? ctx.t(COMMIT[o.commitment]) : "", MODE[o.workMode] ? ctx.t(MODE[o.workMode]) : "", hours].filter(Boolean);
      return `<li class="xp-role" data-xp-role="${esc(o.id)}">
        <h3 data-no-i18n>${esc(o.title)}</h3>
        ${meta.length ? `<p class="xp-role-meta" data-no-i18n>${meta.map(esc).join(" · ")}</p>` : ""}
        ${o.summary ? `<p class="xp-role-text" data-no-i18n>${esc(o.summary)}</p>` : ""}
        ${o.skills && o.skills.length ? `<ul class="xp-chips" data-no-i18n>${o.skills.map((k) => `<li>${esc(k)}</li>`).join("")}</ul>` : ""}
        ${box.dataset.apply ? `<div class="xp-role-apply"><button class="xp-btn" type="button" data-xp-apply="${esc(o.id)}">${T(ctx, "Bewerben")}</button></div>` : ""}
      </li>`;
    }).join("")}</ul>`;
  }
  function proofHtml(box, data, ctx) {
    const p = data.proof || {}, r = p.reviews || {};
    const nums = [[p.teams, "Teams"], [p.people, "Mitstreiter"], [p.milestones, "Meilensteine erreicht"], [p.tasks, "Aufgaben erledigt"]]
      .filter(([n]) => Number(n) > 0);
    const stats = nums.length ? `<ul class="xp-proof${box.dataset.variant === "line" ? " is-line" : ""}">${nums.map(([n, l]) =>
      `<li><b data-no-i18n>${esc(n)}</b><span>${T(ctx, l)}</span></li>`).join("")}</ul>` : "";
    const reviews = box.dataset.reviews && r.count > 0 ? `<p class="xp-proof-reviews"><b data-no-i18n>★ ${esc(String(r.average).replace(".", document.documentElement.lang === "en" ? "." : ","))}</b>
      ${T(ctx, "aus")} <span data-no-i18n>${esc(r.count)}</span> ${T(ctx, r.count === 1 ? "Bewertung von Teamkollegen" : "Bewertungen von Teamkollegen")}${r.workAgainOf > 0
        ? ` · <span data-no-i18n>${esc(r.workAgain)}/${esc(r.workAgainOf)}</span> ${T(ctx, "würden wieder zusammenarbeiten")}` : ""}</p>` : "";
    const projects = box.dataset.projects && (data.projects || []).length ? `<ul class="xp-proj">${data.projects.map((x) => `<li>
        <h3 data-no-i18n>${esc(x.name)}</h3>${x.stage ? `<span class="xp-proj-stage" data-no-i18n>${esc(x.stage)}</span>` : ""}
        ${x.description ? `<p data-no-i18n>${esc(x.description)}</p>` : ""}
        ${x.milestones ? `<p class="xp-proj-ms"><span data-no-i18n>${esc(x.milestones)}</span> ${T(ctx, x.milestones === 1 ? "Meilenstein erreicht" : "Meilensteine erreicht")}</p>` : ""}</li>`).join("")}</ul>` : "";
    if (!stats && !reviews && !projects) return `<p class="xp-live-hint">${T(ctx, "Noch keine belegte Arbeit – das füllt sich mit jedem Projekt in Xyntal.")}</p>`;
    return `<p class="xp-proof-seal">${MARK}${T(ctx, "Von Xyntal belegt")}</p>${stats}${reviews}${projects}`;
  }
  function updatesHtml(box, data, ctx) {
    const list = data.updates || [];
    if (!list.length) return `<p class="xp-live-hint">${T(ctx, "Noch keine Meilensteine veröffentlicht.")}</p>`;
    return `<ol class="xp-updates${box.dataset.variant === "card" ? " is-card" : ""}">${list.map((u) => `<li>
      <time datetime="${esc(u.at)}" data-no-i18n>${esc(dateLabel(u.at))}</time>
      <p><b data-no-i18n>${esc(u.title)}</b>${u.project ? ` <span data-no-i18n>· ${esc(u.project)}</span>` : ""}</p></li>`).join("")}</ol>`;
  }
  // Bewerben: kurze Nachricht direkt an der Rolle, Absenden über ctx.onApply (u.js → POST /openings/:id/apply)
  function openApply(btn, ctx) {
    const wrap = btn.closest(".xp-role-apply");
    if (!wrap || wrap.querySelector("form")) return;
    wrap.innerHTML = `<form class="xp-apply-form" novalidate>
      <label class="sr-only" for="xp-apply-${esc(btn.dataset.xpApply)}">${T(ctx, "Kurze Nachricht")}</label>
      <textarea id="xp-apply-${esc(btn.dataset.xpApply)}" name="message" maxlength="1000" rows="3" placeholder="${T(ctx, "Warum passt du? Ein, zwei Sätze reichen.")}"></textarea>
      <button class="xp-btn" type="submit">${T(ctx, "Bewerbung senden")}</button>
      <p class="xp-apply-status" role="status" aria-live="polite"></p></form>`;
    const form = wrap.querySelector("form"), out = form.querySelector(".xp-apply-status");
    form.message.focus();
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const send = form.querySelector("button");
      send.disabled = true; out.textContent = ctx.t("Wird gesendet …");
      try {
        await ctx.onApply(btn.dataset.xpApply, form.message.value.trim());
        wrap.innerHTML = `<p class="xp-apply-status is-ok" role="status">${T(ctx, "Bewerbung gesendet – das Team meldet sich bei dir.")}</p>`;
      } catch (err) {
        out.textContent = err && err.message ? err.message : ctx.t("Das hat nicht geklappt. Versuch es bitte noch einmal.");
        send.disabled = false;
      }
    });
  }
  // Füllt die Platzhalter mit den Daten vom App-Server (ctx.live() → Promise). Ohne Daten verschwinden die Abschnitte.
  async function fillLive(el, ctx) {
    const boxes = [...el.querySelectorAll("[data-xp-live]")];
    if (!boxes.length || ctx.editing || typeof ctx.live !== "function") return;
    let data = null;
    try { data = await ctx.live(); } catch { data = null; }
    for (const box of boxes) {
      if (!box.isConnected) continue;
      if (!data) { box.closest(".xp-sec")?.setAttribute("hidden", ""); continue; }
      const kind = box.dataset.xpLive;
      box.innerHTML = kind === "venture" ? ventureHtml(box, data, ctx) : kind === "proof" ? proofHtml(box, data, ctx) : updatesHtml(box, data, ctx);
    }
    if (typeof ctx.onApply === "function" && !el.dataset.xpApplyBound) {
      el.dataset.xpApplyBound = "1";
      el.addEventListener("click", (e) => { const b = e.target.closest("[data-xp-apply]"); if (b) openApply(b, ctx); });
    }
  }
  const clean = (v) => (v && String(v).trim() ? String(v).trim() : "");
  const prof = (ctx) => (ctx.card && ctx.card.profile) || {};
  const initials = (name, n = 2) => String(name || "").trim().split(/[\s.\-_/]+/).filter(Boolean).slice(0, n).map((w) => w.charAt(0).toUpperCase()).join("") || "?";
  // Farben bekannter Technologien (sonst eine feste Farbe aus dem Namen)
  const TECH = { javascript: "#f7df1e", js: "#f7df1e", typescript: "#3178c6", ts: "#3178c6", react: "#61dafb", "react native": "#61dafb", vue: "#42b883", svelte: "#ff3e00", angular: "#dd0031",
    "node.js": "#5fa04e", node: "#5fa04e", deno: "#70ffaf", bun: "#fbf0df", python: "#3776ab", rust: "#dea584", go: "#00add8", java: "#e76f00", kotlin: "#7f52ff", swift: "#f05138",
    "c++": "#00599c", c: "#a8b9cc", "c#": "#9b4f96", php: "#777bb4", ruby: "#cc342d", html: "#e34f26", css: "#1572b6", tailwind: "#38bdf8", sass: "#cc6699",
    docker: "#2496ed", kubernetes: "#326ce5", aws: "#ff9900", azure: "#0078d4", gcp: "#4285f4", postgresql: "#336791", postgres: "#336791", mysql: "#4479a1", mongodb: "#47a248",
    redis: "#dc382d", supabase: "#3ecf8e", firebase: "#ffca28", "next.js": "#a3a3a3", nuxt: "#00dc82", qt: "#41cd52", qml: "#41cd52", linux: "#fcc624", git: "#f05032",
    graphql: "#e10098", solidity: "#8a92b2", flutter: "#02569b", dart: "#0175c2", unity: "#a3a3a3", unreal: "#a3a3a3", blender: "#f5792a", figma: "#f24e1e",
    photoshop: "#31a8ff", illustrator: "#ff9a00", "after effects": "#9999ff", "premiere pro": "#9999ff", premiere: "#9999ff", "davinci resolve": "#ffb800", "final cut": "#c0c0c0",
    notion: "#a3a3a3", openai: "#10a37f", "machine learning": "#ff6f00", pytorch: "#ee4c2c", tensorflow: "#ff6f00" };
  const techColor = (name) => {
    const k = String(name || "").trim().toLowerCase();
    if (TECH[k]) return TECH[k];
    let h = 0; for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return `hsl(${h} 70% 62%)`;
  };
  const timerParts = (ms) => { const s = Math.floor(ms / 1000); return { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 }; };

  // ---- Hilfen der Abschnitte Galerie, Stimmen, Kunden & Partner, Gerade dran, Leitsatz, Xyntal-Club ----
  const STAMP = /^\d{4}-(0[1-9]|1[0-2])$/;
  // „YYYY-MM“ → „Dez. 2026“ (Sprache der Seite)
  const monthLabel = (ym) => {
    if (!STAMP.test(ym || "")) return "";
    const [y, m] = ym.split("-").map(Number);
    try { return new Intl.DateTimeFormat(document.documentElement.lang === "en" ? "en-GB" : "de-DE", { month: "short", year: "numeric", timeZone: "UTC" }).format(Date.UTC(y, m - 1, 15)); } catch { return ym; }
  };
  const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  // Stand älter als drei Monate (für den Editor)
  const stale = (ym) => {
    if (!STAMP.test(ym || "")) return false;
    const [y, m] = ym.split("-").map(Number), d = new Date();
    return (d.getFullYear() - y) * 12 + (d.getMonth() + 1 - m) >= 3;
  };
  const extLink = (url, inner, cls = "") => `<a${cls ? ` class="${cls}"` : ""} href="${esc(url)}" target="_blank" rel="nofollow noopener noreferrer">${inner}</a>`;
  const empty = (ctx, s) => (ctx.editing ? `<p class="xp-empty">${T(ctx, s)}</p>` : "");
  // Bestätigung fehlt: Besucher sehen nichts, im Editor Hinweis über dem (blassen) Inhalt
  const pending = (ctx, ok, note, inner) => (ok ? inner : ctx.editing ? `<p class="xp-pending" role="note">${T(ctx, note)}</p><div class="xp-pending-body">${inner}</div>` : "");
  const MARK = '<svg class="xp-club-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 3Q15.41 8.59 21 21" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" opacity=".55"/><path d="M3 21Q8.59 8.59 21 3" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round"/></svg>';
  const NOW_STATUS = { open: "Offen für Projekte", building: "Baue gerade", hiring: "Suche Leute fürs Team", learning: "Lerne gerade", busy: "Gerade ausgelastet", none: "Kein Status" };

  // Knöpfe-Abschnitt (buttons): Aussehen und Effekte, gleiche Listen in page_check und im App-Leitfaden (server/src/supabase/pageGuide.ts)
  const BUTTON_LOOKS = { fill: "Gefüllt", outline: "Umriss", glass: "Glas", glow: "Leuchten", gradient: "Verlauf", soft: "Sanft" };
  const BUTTON_FX = { lift: "Anheben", none: "Ohne", glow: "Glühen", shine: "Glanz", pulse: "Pulsieren" };

  // Karte (map): Ort { label, lat, lng, city, country } – gesetzt nur in der Xyntal-App (Ortssuche braucht den App-Login).
  // Gleiche Grenzen prüft page_check (Migration 20270110120000_baukasten_karte.sql). Ohne gültigen Ort: null.
  const inRange = (v, lim) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= lim;
  function cleanPlace(v) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    const label = str(v.label, 200);
    if (!label.trim() || !inRange(v.lat, 90) || !inRange(v.lng, 180)) return null;
    return { label, lat: v.lat, lng: v.lng, city: str(v.city, 120), country: str(v.country, 120) };
  }
  const MAP_PIN = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const MAP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/></svg>';

  const SECTIONS = {
    hero: {
      label: "Kopfbereich", group: "Person", desc: "Name, Überschrift, Steckbrief und deine Karte",
      variants: { split: "Karte daneben", center: "Zentriert", intro: "Nur Text" },
      fields: [
        { k: "kicker", label: "Zeile darüber", type: "text", max: 80, ph: "xyntal.com/name" },
        { k: "title", label: "Titel", type: "text", max: 80, ph: "Dein Name" },
        { k: "text", label: "Untertitel", type: "textarea", max: 300, ph: "Deine Überschrift aus dem Profil" },
        { k: "facts", label: "Steckbrief zeigen", type: "toggle" },
        { k: "cta", label: "Kontakt-Knopf zeigen", type: "toggle" },
      ],
      defaults: { facts: true, cta: true },
      render(s, ctx) {
        const c = ctx.card || {}, p = s.props;
        const kicker = p.kicker || `xyntal.com/${c.handle || ""}`;
        const name = p.title || c.name || "";
        const sub = p.text || prof(ctx).headline || c.pitch || "";
        const intro = `<div class="xp-hero-intro">
            <p class="xp-kicker" data-no-i18n>${esc(kicker)}</p>
            <h1 class="xp-h1" data-no-i18n>${esc(name)}</h1>
            ${sub ? prose(sub, "xp-lead") : ""}
            ${p.facts && ctx.factsHtml ? ctx.factsHtml() : ""}
            ${p.cta && ctx.primary ? `<div class="xp-cta-row">${ctx.primary}</div>` : ""}
          </div>`;
        const card = s.variant !== "intro" && ctx.cardHtml ? `<div class="xp-hero-card">${ctx.cardHtml()}</div>` : "";
        return `<div class="xp-hero">${card}${intro}</div>`;
      },
    },
    about: {
      label: "Über mich", group: "Person", desc: "Dein Text aus dem Profil oder ein eigener",
      variants: { prose: "Fließtext", lead: "Groß" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Über mich" },
        { k: "text", label: "Eigener Text", type: "textarea", max: 2000, ph: "Leer lassen: Text aus deinem Profil" },
      ],
      render(s, ctx) {
        const v = clean(s.props.text) || clean(prof(ctx).about);
        if (!v) return ctx.editing ? `<p class="xp-empty">${T(ctx, "Noch kein Text – schreib ihn hier oder in deinem Profil.")}</p>` : "";
        return `${title(s, ctx, "Über mich")}${prose(v, s.variant === "lead" ? "xp-lead" : "xp-prose")}`;
      },
    },
    duo: {
      label: "Biete & Suche", group: "Person", desc: "Was du mitbringst und wen du suchst",
      variants: { tiles: "Kacheln", columns: "Spalten" },
      fields: [
        { k: "offer", label: "Ich biete (eigener Text)", type: "textarea", max: 1000, ph: "Leer lassen: Text aus deinem Profil" },
        { k: "seek", label: "Ich suche (eigener Text)", type: "textarea", max: 1000, ph: "Leer lassen: Text aus deinem Profil" },
      ],
      render(s, ctx) {
        const offer = clean(s.props.offer) || clean(prof(ctx).offer), seek = clean(s.props.seek) || clean(prof(ctx).seek);
        if (!offer && !seek) return ctx.editing ? `<p class="xp-empty">${T(ctx, "Trag in deinem Profil ein, was du bietest und suchst.")}</p>` : "";
        const tile = (cls, h, v) => (v ? `<div class="xp-tile ${cls}"><h3 class="xp-h3">${T(ctx, h)}</h3>${prose(v, "xp-small")}</div>` : "");
        return `<div class="xp-duo">${tile("xp-offer", "Ich biete", offer)}${tile("xp-seek", "Ich suche", seek)}</div>`;
      },
    },
    skills: {
      label: "Skills", group: "Person", desc: "Deine Skills von der Karte",
      variants: { chips: "Chips", columns: "Liste" },
      fields: [{ k: "title", label: "Überschrift", type: "text", max: 80, ph: "Skills" }],
      render(s, ctx) {
        const list = (Array.isArray(ctx.card && ctx.card.skills) ? ctx.card.skills : []).map(clean).filter(Boolean);
        if (!list.length) return ctx.editing ? `<p class="xp-empty">${T(ctx, "Auf deiner Karte stehen noch keine Skills.")}</p>` : "";
        return `${title(s, ctx, "Skills")}<ul class="xp-chips" data-no-i18n>${list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
      },
    },
    links: {
      label: "Links", group: "Kontakt", desc: "Deine Links aus „Meine Karte“",
      variants: { list: "Liste", grid: "Raster", pills: "Kompakt" },
      fields: [{ k: "title", label: "Überschrift", type: "text", max: 80, ph: "Links" }],
      render(s, ctx) {
        const h = ctx.linksHtml ? ctx.linksHtml() : "";
        if (!h) return ctx.editing ? `<p class="xp-empty">${T(ctx, "Lege deine Links unter „Meine Karte“ an.")}</p>` : "";
        return `${title(s, ctx, "")}${h}`;
      },
    },
    text: {
      label: "Text", group: "Inhalt", desc: "Überschrift und freier Text",
      variants: { plain: "Normal", lead: "Groß", quote: "Zitat" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 120 },
        { k: "text", label: "Text", type: "textarea", max: 2000 },
      ],
      defaults: { title: "Woran ich gerade arbeite", text: "" },
      render(s, ctx) {
        const v = clean(s.props.text);
        if (s.variant === "quote") return v ? `<blockquote class="xp-quote"><p data-no-i18n>${esc(v)}</p>${s.props.title ? `<cite data-no-i18n>${esc(s.props.title)}</cite>` : ""}</blockquote>` : "";
        return `${title(s, ctx, "")}${v ? prose(v, s.variant === "lead" ? "xp-lead" : "xp-prose") : ""}`;
      },
    },
    showcase: {
      label: "Showcase", group: "Arbeit", desc: "Projekte und Arbeiten mit Bild und Link",
      variants: { grid: "Raster", list: "Liste", feature: "Hervorgehoben" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Projekte" },
        { k: "items", label: "Einträge", type: "items", max: LIMITS.items, add: "Eintrag", fields: [
          { k: "src", label: "Bild", type: "image" },
          { k: "title", label: "Titel", type: "text", max: 120 },
          { k: "text", label: "Beschreibung", type: "textarea", max: 600 },
          { k: "url", label: "Link", type: "url" },
        ] },
      ],
      defaults: { items: [{ title: "Mein Projekt", text: "Worum es geht, was du gebaut hast und was dabei herauskam.", url: "", src: "" }] },
      render(s, ctx) {
        const items = s.props.items || [];
        if (!items.length) return ctx.editing ? `<p class="xp-empty">${T(ctx, "Füge dein erstes Projekt hinzu.")}</p>` : "";
        const card = (it) => {
          const img = it.src && ctx.media ? `<span class="xp-work-img"><img src="${esc(ctx.media(it.src))}" alt="" loading="lazy" decoding="async"></span>` : "";
          const body = `${img}<span class="xp-work-body">${it.title ? `<h3 class="xp-h3" data-no-i18n>${esc(it.title)}</h3>` : ""}${it.text ? prose(it.text, "xp-small") : ""}</span>${it.url ? '<i class="xp-arrow" aria-hidden="true">↗</i>' : ""}`;
          return it.url ? `<a class="xp-work" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer nofollow">${body}</a>` : `<div class="xp-work">${body}</div>`;
        };
        return `${title(s, ctx, "Projekte")}<div class="xp-works">${items.map(card).join("")}</div>`;
      },
    },
    timeline: {
      label: "Werdegang", group: "Arbeit", desc: "Stationen, Erfolge, Meilensteine",
      variants: { line: "Zeitleiste", cards: "Karten" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Werdegang" },
        { k: "items", label: "Stationen", type: "items", max: LIMITS.items, add: "Station", fields: [
          { k: "when", label: "Wann", type: "text", max: 40 },
          { k: "title", label: "Was", type: "text", max: 120 },
          { k: "text", label: "Details", type: "textarea", max: 600 },
        ] },
      ],
      defaults: { items: [{ when: "2026", title: "Start von meinem Projekt", text: "" }] },
      render(s, ctx) {
        const items = s.props.items || [];
        if (!items.length) return "";
        return `${title(s, ctx, "Werdegang")}<ol class="xp-steps">${items.map((it) => `<li class="xp-step">
            ${it.when ? `<span class="xp-when" data-no-i18n>${esc(it.when)}</span>` : ""}
            <div>${it.title ? `<h3 class="xp-h3" data-no-i18n>${esc(it.title)}</h3>` : ""}${it.text ? prose(it.text, "xp-small") : ""}</div></li>`).join("")}</ol>`;
      },
    },
    stats: {
      label: "Zahlen", group: "Arbeit", desc: "Kennzahlen auf einen Blick",
      variants: { row: "Leiste", cards: "Kacheln" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80 },
        { k: "items", label: "Zahlen", type: "items", max: LIMITS.stats, add: "Zahl", fields: [
          { k: "value", label: "Wert", type: "text", max: 24 },
          { k: "label", label: "Beschriftung", type: "text", max: 60 },
        ] },
      ],
      defaults: { items: [{ value: "5+", label: "Jahre Erfahrung" }, { value: "12", label: "Projekte" }, { value: "3", label: "Gründungen" }] },
      render(s, ctx) {
        const items = s.props.items || [];
        if (!items.length) return "";
        return `${title(s, ctx, "")}<dl class="xp-stats">${items.map((it) => `<div><dd data-no-i18n>${esc(it.value)}</dd><dt data-no-i18n>${esc(it.label)}</dt></div>`).join("")}</dl>`;
      },
    },
    faq: {
      label: "Fragen & Antworten", group: "Kontakt", desc: "Was Leute dich oft fragen",
      variants: { list: "Aufklappbar" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Fragen & Antworten" },
        { k: "items", label: "Fragen", type: "items", max: LIMITS.items, add: "Frage", fields: [
          { k: "q", label: "Frage", type: "text", max: 200 },
          { k: "a", label: "Antwort", type: "textarea", max: 1000 },
        ] },
      ],
      defaults: { items: [{ q: "Wofür kann man dich anfragen?", a: "" }] },
      render(s, ctx) {
        const items = (s.props.items || []).filter((it) => it.q);
        if (!items.length) return "";
        return `${title(s, ctx, "Fragen & Antworten")}<div class="xp-faq">${items.map((it) => `<details><summary data-no-i18n>${esc(it.q)}</summary>${it.a ? prose(it.a, "xp-small") : ""}</details>`).join("")}</div>`;
      },
    },
    cta: {
      label: "Aufruf", group: "Kontakt", desc: "Ein klarer Knopf: Nachricht oder Link",
      variants: { banner: "Band", card: "Karte" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 120 },
        { k: "text", label: "Text", type: "textarea", max: 400 },
        { k: "label", label: "Knopf", type: "text", max: 40, ph: "Nachricht schreiben" },
        { k: "action", label: "Knopf führt zu", type: "select", options: { message: "Nachricht an mich", url: "Eigener Link" } },
        { k: "url", label: "Link", type: "url", when: (p) => p.action === "url" },
      ],
      defaults: { title: "Lass uns zusammen bauen", text: "Du hast eine Idee oder suchst jemanden für dein Team? Schreib mir.", action: "message" },
      render(s, ctx) {
        const p = s.props;
        const href = p.action === "url" ? p.url : ctx.contact || "";
        const label = p.label || ctx.t("Nachricht schreiben");
        return `<div class="xp-callout">
            <div>${p.title ? `<h2 class="xp-h2" data-no-i18n>${esc(p.title)}</h2>` : ""}${p.text ? prose(p.text) : ""}</div>
            ${href ? `<a class="xp-btn" href="${esc(href)}"${p.action === "url" ? ' target="_blank" rel="noopener noreferrer nofollow"' : ""}${p.label ? " data-no-i18n" : ""}>${esc(label)}</a>` : ""}
          </div>`;
      },
    },
    embed: {
      label: "Video & Musik", group: "Inhalt", desc: "YouTube, Vimeo oder Spotify – nur eigene Inhalte",
      variants: { wide: "Breit", cinema: "Kino" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80 },
        { k: "embed", label: "Adresse", type: "embed" },
      ],
      render(s, ctx) {
        const E = window.XyntalPageCanvas && window.XyntalPageCanvas.EMBEDS, e = s.props;
        const def = E && E[e.provider];
        if (!def || !def.re.test(e.eid || "")) return ctx.editing ? `<p class="xp-empty">${T(ctx, "Füge eine Adresse von YouTube, Vimeo oder Spotify ein.")}</p>` : "";
        const [w, h] = def.ratio;
        return `${title(s, ctx, "")}<div class="xp-embed" style="aspect-ratio:${w}/${h}"><iframe src="${esc(def.src(e.eid))}" title="${esc(s.props.title || e.provider)}" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
      },
    },
    spacer: {
      label: "Abstand", group: "Inhalt", desc: "Luft oder eine Trennlinie",
      variants: { space: "Abstand", line: "Linie" },
      fields: [],
      render(s) { return s.variant === "line" ? '<hr class="xp-rule">' : '<div class="xp-gap"></div>'; },
    },
    // ---- Widgets für jede Richtung (Shop, Business, Tech, Medien) ----
    timer: {
      label: "Countdown", group: "Inhalt", desc: "Timer bis zu deinem Launch, Drop, Event oder Sale",
      variants: { big: "Groß", cards: "Kacheln", bar: "Leiste" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 120, ph: "Launch in" },
        { k: "text", label: "Text", type: "textarea", max: 400 },
        { k: "until", label: "Endet am", type: "datetime" },
        { k: "done", label: "Text danach", type: "text", max: 120, ph: "Es ist so weit!" },
        { k: "label", label: "Knopf", type: "text", max: 40 },
        { k: "url", label: "Link des Knopfs", type: "url" },
      ],
      defaults: { title: "Launch in", text: "", until: "", done: "Es ist so weit!", label: "", url: "" },
      render(s, ctx) {
        const p = s.props, until = Date.parse(p.until || "");
        if (!Number.isFinite(until)) return ctx.editing ? `${title(s, ctx, "")}<p class="xp-empty">${T(ctx, "Wähle links, wann der Countdown endet.")}</p>` : "";
        const left = Math.max(0, until - Date.now());
        const parts = timerParts(left);
        const cell = (k, l) => `<div class="xp-tm-cell"><b data-tm="${k}">${String(parts[k]).padStart(2, "0")}</b><small>${T(ctx, l)}</small></div>`;
        const btn = p.label && p.url ? `<a class="xp-btn" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer nofollow" data-no-i18n>${esc(p.label)}</a>` : "";
        return `${title(s, ctx, "")}${p.text ? prose(p.text) : ""}
          <div class="xp-timer${left ? "" : " is-done"}" data-xp-until="${until}">
            <div class="xp-tm-row">${cell("d", "Tage")}${cell("h", "Stunden")}${cell("m", "Minuten")}${cell("s", "Sekunden")}</div>
            <p class="xp-tm-done" data-no-i18n>${esc(p.done || ctx.t("Es ist so weit!"))}</p>
          </div>${btn ? `<div class="xp-cta-row">${btn}</div>` : ""}`;
      },
    },
    products: {
      label: "Produkte", group: "Business", desc: "Shop-Kacheln mit Bild, Preis, Badge und Kaufen-Link",
      variants: { grid: "Raster", spotlight: "Highlight", list: "Liste" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Shop" },
        { k: "label", label: "Knopf", type: "text", max: 30, ph: "Ansehen" },
        { k: "items", label: "Produkte", type: "items", max: LIMITS.items, add: "Produkt", fields: [
          { k: "src", label: "Bild", type: "image" },
          { k: "title", label: "Name", type: "text", max: 120 },
          { k: "text", label: "Beschreibung", type: "textarea", max: 400 },
          { k: "price", label: "Preis", type: "text", max: 24 },
          { k: "old", label: "Alter Preis", type: "text", max: 24 },
          { k: "badge", label: "Badge", type: "text", max: 24 },
          { k: "url", label: "Link zum Shop", type: "url" },
        ] },
      ],
      defaults: { title: "Shop", label: "Ansehen", items: [
        { src: "", title: "Mein Produkt", text: "Kurz und klar: was es ist und warum man es will.", price: "29 €", old: "", badge: "Neu", url: "" },
        { src: "", title: "Bestseller", text: "Das, was alle zuerst kaufen.", price: "49 €", old: "59 €", badge: "-17 %", url: "" },
        { src: "", title: "Bundle", text: "Alles zusammen, günstiger.", price: "89 €", old: "", badge: "", url: "" },
      ] },
      render(s, ctx) {
        const list = s.props.items || [];
        if (!list.length) return ctx.editing ? `<p class="xp-empty">${T(ctx, "Füge dein erstes Produkt hinzu.")}</p>` : "";
        const label = s.props.label || ctx.t("Ansehen");
        const card = (it, i) => {
          const img = it.src && ctx.media ? `<img src="${esc(ctx.media(it.src))}" alt="" loading="lazy" decoding="async">` : `<span class="xp-pd-ph" aria-hidden="true">${esc((it.title || "?").trim().charAt(0).toUpperCase())}</span>`;
          const body = `<span class="xp-pd-img">${img}${it.badge ? `<em class="xp-pd-badge" data-no-i18n>${esc(it.badge)}</em>` : ""}</span>
            <span class="xp-pd-body">${it.title ? `<h3 class="xp-h3" data-no-i18n>${esc(it.title)}</h3>` : ""}${it.text ? prose(it.text, "xp-small") : ""}
              <span class="xp-pd-foot"><span class="xp-pd-price" data-no-i18n>${it.old ? `<s>${esc(it.old)}</s> ` : ""}${esc(it.price || "")}</span>${it.url ? `<span class="xp-pd-btn"${s.props.label ? " data-no-i18n" : ""}>${esc(label)}</span>` : ""}</span></span>`;
          return it.url ? `<a class="xp-pd${i === 0 ? " is-first" : ""}" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer nofollow">${body}</a>` : `<div class="xp-pd${i === 0 ? " is-first" : ""}">${body}</div>`;
        };
        return `${title(s, ctx, "")}<div class="xp-pds">${list.map(card).join("")}</div>`;
      },
    },
    pricing: {
      label: "Preise & Pakete", group: "Business", desc: "Angebote nebeneinander, eins hervorgehoben",
      variants: { cards: "Karten", rows: "Zeilen" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Pakete" },
        { k: "items", label: "Pakete", type: "items", max: 6, add: "Paket", fields: [
          { k: "title", label: "Name", type: "text", max: 60 },
          { k: "price", label: "Preis", type: "text", max: 24 },
          { k: "period", label: "Zusatz", type: "text", max: 30, ph: "/ Monat" },
          { k: "text", label: "Leistungen (eine pro Zeile)", type: "textarea", max: 800 },
          { k: "label", label: "Knopf", type: "text", max: 30 },
          { k: "url", label: "Link", type: "url" },
          { k: "hot", label: "Hervorheben", type: "toggle" },
        ] },
      ],
      defaults: { title: "Pakete", items: [
        { title: "Start", price: "490 €", period: "einmalig", text: "Erstgespräch\nKonzept\n1 Korrekturrunde", label: "Anfragen", url: "", hot: false },
        { title: "Pro", price: "1.290 €", period: "einmalig", text: "Alles aus Start\nUmsetzung\n3 Korrekturrunden\nSupport 30 Tage", label: "Anfragen", url: "", hot: true },
        { title: "Partner", price: "Auf Anfrage", period: "", text: "Laufende Zusammenarbeit\nFester Ansprechpartner", label: "Anfragen", url: "", hot: false },
      ] },
      render(s, ctx) {
        const list = s.props.items || [];
        if (!list.length) return "";
        const card = (it) => {
          const feats = String(it.text || "").split("\n").map(clean).filter(Boolean);
          const href = it.url || ctx.contact || "";
          return `<div class="xp-pr${it.hot ? " is-hot" : ""}">
              ${it.hot ? `<em class="xp-pr-hot">${T(ctx, "Beliebt")}</em>` : ""}
              <h3 class="xp-h3" data-no-i18n>${esc(it.title)}</h3>
              <p class="xp-pr-price" data-no-i18n>${esc(it.price)}${it.period ? ` <small>${esc(it.period)}</small>` : ""}</p>
              ${feats.length ? `<ul class="xp-pr-list" data-no-i18n>${feats.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
              ${it.label && href ? `<a class="xp-btn" href="${esc(href)}"${it.url ? ' target="_blank" rel="noopener noreferrer nofollow"' : ""} data-no-i18n>${esc(it.label)}</a>` : ""}
            </div>`;
        };
        return `${title(s, ctx, "")}<div class="xp-prs">${list.map(card).join("")}</div>`;
      },
    },
    booking: {
      label: "Termin buchen", group: "Business", desc: "Freie Zeiten zeigen, ein Klick führt zur Anfrage",
      variants: { card: "Karte", split: "Geteilt" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 120 },
        { k: "text", label: "Text", type: "textarea", max: 600 },
        { k: "length", label: "Dauer", type: "text", max: 30, ph: "30 Minuten" },
        { k: "price", label: "Preis", type: "text", max: 30, ph: "Kostenlos" },
        { k: "items", label: "Zeiten", type: "items", max: LIMITS.items, add: "Zeit", fields: [
          { k: "when", label: "Wann", type: "text", max: 40 },
          { k: "note", label: "Hinweis", type: "text", max: 60 },
        ] },
        { k: "action", label: "Ein Klick führt zu", type: "select", options: { message: "Nachricht an mich", url: "Eigener Link (z. B. Calendly)" } },
        { k: "url", label: "Link", type: "url", when: (p) => p.action === "url" },
      ],
      defaults: { title: "Lass uns sprechen", text: "Kostenloses Erstgespräch: wir schauen gemeinsam, ob und wie ich helfen kann.", length: "30 Minuten", price: "Kostenlos",
        items: [{ when: "Mo 10:00", note: "" }, { when: "Di 14:30", note: "" }, { when: "Do 09:00", note: "" }, { when: "Fr 16:00", note: "" }], action: "message", url: "" },
      render(s, ctx) {
        const p = s.props, href = p.action === "url" ? p.url : ctx.contact || "";
        const ext = p.action === "url" ? ' target="_blank" rel="noopener noreferrer nofollow"' : "";
        const slots = (p.items || []).filter((x) => x.when).map((x) => href
          ? `<a class="xp-slot" href="${esc(href)}"${ext}><b data-no-i18n>${esc(x.when)}</b>${x.note ? `<small data-no-i18n>${esc(x.note)}</small>` : ""}</a>`
          : `<span class="xp-slot"><b data-no-i18n>${esc(x.when)}</b>${x.note ? `<small data-no-i18n>${esc(x.note)}</small>` : ""}</span>`).join("");
        const meta = [p.length, p.price].filter(Boolean).map((x) => `<span data-no-i18n>${esc(x)}</span>`).join("");
        return `<div class="xp-book">
            <div class="xp-book-info">${p.title ? `<h2 class="xp-h2" data-no-i18n>${esc(p.title)}</h2>` : ""}${p.text ? prose(p.text, "xp-small") : ""}${meta ? `<p class="xp-book-meta">${meta}</p>` : ""}</div>
            <div class="xp-book-slots">${slots || (ctx.editing ? `<p class="xp-empty">${T(ctx, "Trag links freie Zeiten ein.")}</p>` : "")}
              ${href ? `<a class="xp-btn" href="${esc(href)}"${ext}>${T(ctx, "Termin anfragen")}</a>` : ""}</div>
          </div>`;
      },
    },
    team: {
      label: "Team", group: "Business", desc: "Die Menschen hinter deinem Projekt",
      variants: { grid: "Raster", row: "Reihe" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Team" },
        { k: "items", label: "Personen", type: "items", max: LIMITS.items, add: "Person", fields: [
          { k: "src", label: "Foto", type: "image" },
          { k: "name", label: "Name", type: "text", max: 60 },
          { k: "role", label: "Rolle", type: "text", max: 80 },
          { k: "url", label: "Link", type: "url" },
        ] },
      ],
      defaults: { title: "Team", items: [{ src: "", name: "Alex", role: "Gründer & CEO", url: "" }, { src: "", name: "Sam", role: "Technik", url: "" }, { src: "", name: "Kim", role: "Design", url: "" }] },
      render(s, ctx) {
        const list = (s.props.items || []).filter((x) => x.name);
        if (!list.length) return "";
        const one = (it) => {
          const face = it.src && ctx.media ? `<img src="${esc(ctx.media(it.src))}" alt="" loading="lazy" decoding="async">` : `<span aria-hidden="true">${esc(initials(it.name))}</span>`;
          const body = `<span class="xp-tm-face">${face}</span><b data-no-i18n>${esc(it.name)}</b>${it.role ? `<small data-no-i18n>${esc(it.role)}</small>` : ""}`;
          return it.url ? `<a class="xp-mate" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer nofollow">${body}</a>` : `<div class="xp-mate">${body}</div>`;
        };
        return `${title(s, ctx, "Team")}<div class="xp-team">${list.map(one).join("")}</div>`;
      },
    },
    stack: {
      label: "Tech-Stack", group: "Tech", desc: "Sprachen, Frameworks und Tools mit Farben",
      variants: { chips: "Chips", grid: "Kacheln" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Tech-Stack" },
        { k: "items", label: "Technologien", type: "items", max: 24, add: "Technologie", fields: [
          { k: "name", label: "Name", type: "text", max: 30 },
          { k: "note", label: "Zusatz", type: "text", max: 40, ph: "z. B. 5 Jahre" },
        ] },
      ],
      defaults: { title: "Tech-Stack", items: [{ name: "TypeScript", note: "" }, { name: "React", note: "" }, { name: "Node.js", note: "" }, { name: "PostgreSQL", note: "" }, { name: "Docker", note: "" }, { name: "Figma", note: "" }] },
      render(s, ctx) {
        const list = (s.props.items || []).filter((x) => x.name);
        if (!list.length) return "";
        return `${title(s, ctx, "Tech-Stack")}<ul class="xp-stack" data-no-i18n>${list.map((x) => `<li style="--c:${techColor(x.name)}"><i aria-hidden="true">${esc(initials(x.name, 2))}</i><b>${esc(x.name)}</b>${x.note ? `<small>${esc(x.note)}</small>` : ""}</li>`).join("")}</ul>`;
      },
    },
    repos: {
      label: "GitHub-Projekte", group: "Tech", desc: "Repositories mit Sprache, Sternen und Link",
      variants: { grid: "Raster", list: "Liste" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Open Source" },
        { k: "items", label: "Repositories", type: "items", max: LIMITS.items, add: "Repository", fields: [
          { k: "title", label: "Name", type: "text", max: 80, ph: "name/repo" },
          { k: "text", label: "Beschreibung", type: "textarea", max: 300 },
          { k: "lang", label: "Sprache", type: "text", max: 30 },
          { k: "stars", label: "Sterne", type: "text", max: 10 },
          { k: "url", label: "Link", type: "url" },
        ] },
      ],
      defaults: { title: "Open Source", items: [{ title: "mein-projekt", text: "Was das Projekt macht, in einem Satz.", lang: "TypeScript", stars: "128", url: "" }, { title: "tools", text: "Kleine Helfer für den Alltag.", lang: "Python", stars: "42", url: "" }] },
      render(s, ctx) {
        const list = (s.props.items || []).filter((x) => x.title);
        if (!list.length) return "";
        const one = (it) => {
          const body = `<span class="xp-repo-top"><svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.71 1.71.75.75 0 0 1-1.06 1.06A2.5 2.5 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.71A2.5 2.5 0 0 1 4.5 9h8Z"/></svg><b data-no-i18n>${esc(it.title)}</b></span>
            ${it.text ? prose(it.text, "xp-small") : ""}
            <span class="xp-repo-meta">${it.lang ? `<span data-no-i18n><i style="background:${techColor(it.lang)}"></i>${esc(it.lang)}</span>` : ""}${it.stars ? `<span data-no-i18n>★ ${esc(it.stars)}</span>` : ""}</span>`;
          return it.url ? `<a class="xp-repo" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer nofollow">${body}</a>` : `<div class="xp-repo">${body}</div>`;
        };
        return `${title(s, ctx, "")}<div class="xp-repos">${list.map(one).join("")}</div>`;
      },
    },
    terminal: {
      label: "Terminal", group: "Tech", desc: "Ein Konsolenfenster, das sich selbst tippt",
      variants: { mac: "Fenster", bare: "Schlicht" },
      fields: [
        { k: "title", label: "Fenstertitel", type: "text", max: 60, ph: "~/about" },
        { k: "text", label: "Zeilen (Befehle mit $ am Anfang)", type: "textarea", max: 1200 },
      ],
      defaults: { title: "~/about", text: "$ whoami\nBuilder, Entwickler, immer am Basteln\n$ cat skills.txt\nTypeScript · Rust · Cloud\n$ ./kontakt --jetzt\nSchreib mir einfach eine Nachricht ✨" },
      render(s, ctx) {
        const lines = String(s.props.text || "").split("\n").slice(0, 30);
        if (!lines.join("").trim()) return "";
        return `<div class="xp-term"><div class="xp-term-bar"><i></i><i></i><i></i><span data-no-i18n>${esc(s.props.title || "")}</span></div>
          <pre class="xp-term-body" data-no-i18n>${lines.map((l, i) => {
            const cmd = /^\$\s?/.test(l);
            return `<span class="xp-term-l${cmd ? " is-cmd" : ""}" style="--i:${i}">${cmd ? `<em>$</em> ${esc(l.replace(/^\$\s?/, ""))}` : esc(l) || " "}</span>`;
          }).join("")}<span class="xp-term-cur" style="--i:${lines.length}"></span></pre></div>`;
      },
    },
    bars: {
      label: "Können", group: "Person", desc: "Fähigkeiten als Balken oder Ringe mit Prozent",
      variants: { bars: "Balken", rings: "Ringe" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Was ich kann" },
        { k: "items", label: "Fähigkeiten", type: "items", max: LIMITS.items, add: "Fähigkeit", fields: [
          { k: "label", label: "Fähigkeit", type: "text", max: 40 },
          { k: "value", label: "Stand", type: "range", min: 0, max: 100, step: 5, def: 80 },
        ] },
      ],
      defaults: { title: "Was ich kann", items: [{ label: "Konzept", value: 90 }, { label: "Umsetzung", value: 85 }, { label: "Kommunikation", value: 95 }] },
      render(s, ctx) {
        const list = (s.props.items || []).filter((x) => x.label);
        if (!list.length) return "";
        if (s.variant === "rings") return `${title(s, ctx, "")}<div class="xp-rings">${list.map((x) => `<div class="xp-ring" style="--v:${x.value}"><span><b>${x.value}%</b></span><small data-no-i18n>${esc(x.label)}</small></div>`).join("")}</div>`;
        return `${title(s, ctx, "")}<div class="xp-bars">${list.map((x) => `<div class="xp-bar"><span class="xp-bar-l"><b data-no-i18n>${esc(x.label)}</b><small>${x.value}%</small></span><span class="xp-bar-t"><i style="--v:${x.value}%"></i></span></div>`).join("")}</div>`;
      },
    },
    canvas: {
      label: "Freie Fläche", group: "Frei", desc: "Bilder, Texte, Grafiken und Animationen frei platzieren",
      variants: { free: "Frei" },
      fields: [],
      render(s, ctx) {
        const C = window.XyntalPageCanvas, pg = s.props.page;
        if (!C || !pg) return "";
        // Leere Fläche sehen nur Bearbeitende
        if (!ctx.editing && !(Array.isArray(pg.items) && pg.items.length)) return "";
        // Hintergrund wie die Seite: ohne Rahmen, die Elemente liegen direkt auf der Seite
        const bg = pg.bg || {}, seamless = ctx.themeBg && !bg.color2 && bg.color === ctx.themeBg && !pg.bgv;
        // still: bewegte Overlays der Fläche über der Grenze der Seite (html() unten) stehen still
        const still = ctx.canvasStill && ctx.canvasStill[s.id];
        return `<div class="xp-canvas${seamless ? " is-seamless" : ""}">${C.html(pg, { ...(ctx.canvasOpts || { links: [], base: ctx.base, t: ctx.t }), still })}</div>`;
      },
    },
    code: {
      label: "Eigener Code", group: "Frei", desc: "HTML, CSS und JavaScript als abgeschottetes Widget", premium: true,
      variants: { frame: "Widget" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80 },
        { k: "html", label: "HTML mit <style> und <script>", type: "code", max: LIMITS.code },
      ],
      defaults: { html: '<div class="hello">Hallo von meinem Widget 👋</div>\n<style>\n  .hello { padding: 24px; border-radius: var(--xp-radius); background: var(--xp-surface); color: var(--xp-text); font: 600 20px var(--xp-font); }\n</style>\n<script>\n  document.querySelector(".hello").addEventListener("click", (e) => { e.target.textContent = "Klick! ✨"; });\n</script>' },
      render(s, ctx) {
        if (!s.props.html) return ctx.editing ? `<p class="xp-empty">${T(ctx, "Schreib dein Widget im Feld links.")}</p>` : "";
        return `${title(s, ctx, "")}<iframe class="xp-widget" src="/xp-widget" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" title="${esc(s.props.title || ctx.t("Widget"))}" data-xp-widget="${esc(s.id)}" referrerpolicy="no-referrer"></iframe>`;
      },
    },
    // ---- Release 1: sechs weitere Abschnitte (Felder und Grenzen wie page_check, Migration 20261231150000_baukasten_ausbau.sql) ----
    gallery: {
      label: "Galerie", group: "Inhalt", desc: "Bilder im Raster – Fotos, Screenshots, Momente",
      variants: { grid: "Raster", mosaic: "Mosaik", row: "Leiste" },
      hint: "Nur eigene Bilder oder solche, die du zeigen darfst.",
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Galerie" },
        { k: "ratio", label: "Bildformat", type: "select", options: { square: "Quadratisch", landscape: "Quer (4:3)", portrait: "Hoch (4:5)" } },
        { k: "items", label: "Bilder", type: "items", max: LIMITS.items, add: "Bild", fields: [
          { k: "src", label: "Bild", type: "image" },
          { k: "alt", label: "Bildbeschreibung", type: "text", max: 120, ph: "Was ist zu sehen? (für Screenreader)" },
          { k: "caption", label: "Bildunterschrift (optional)", type: "text", max: 120 },
        ] },
      ],
      defaults: { items: [] },
      render(s, ctx) {
        const items = (s.props.items || []).filter((it) => it.src && ctx.media);
        if (!items.length) return empty(ctx, "Füge dein erstes Bild hinzu.");
        const fig = (it, i) => `<li><figure class="xp-gal-fig">
            <button type="button" class="xp-gal-open" data-xp-lb="${i}" aria-label="${esc(ctx.t("Bild vergrößern"))}${it.alt ? `: ${esc(it.alt)}` : ""}" aria-haspopup="dialog">
              <img src="${esc(ctx.media(it.src))}" alt="${esc(it.alt)}" loading="lazy" decoding="async" data-no-i18n></button>
            ${it.caption ? `<figcaption data-no-i18n>${esc(it.caption)}</figcaption>` : ""}</figure></li>`;
        return `${title(s, ctx, "")}<ul class="xp-gal" data-ratio="${s.props.ratio}">${items.map(fig).join("")}</ul>`;
      },
    },
    voices: {
      label: "Stimmen", group: "Arbeit", desc: "Was andere über die Zusammenarbeit mit dir sagen",
      variants: { cards: "Karten", big: "Groß" },
      hint: "Nur echte Stimmen, mit Erlaubnis der Person. Erfundene Empfehlungen verstoßen gegen die Community-Richtlinien.",
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Das sagen andere" },
        { k: "ok", label: "Die genannten Personen sind einverstanden, hier zu stehen", type: "toggle" },
        { k: "items", label: "Stimmen", type: "items", max: 6, add: "Stimme", fields: [
          { k: "text", label: "Was die Person sagt", type: "textarea", max: 400 },
          { k: "name", label: "Name", type: "text", max: 60 },
          { k: "role", label: "Rolle", type: "text", max: 80, ph: "z. B. Gründerin, Studio Nord" },
          { k: "src", label: "Foto (optional)", type: "image" },
          { k: "url", label: "Link zur Person (optional)", type: "url" },
        ] },
      ],
      defaults: { ok: false, items: [] },
      render(s, ctx) {
        const items = (s.props.items || []).filter((it) => clean(it.text) && clean(it.name));
        if (!items.length) return empty(ctx, "Füge die erste Stimme hinzu.");
        const first = clean(ctx.card && ctx.card.name).split(/\s+/)[0] || "";
        const by = first ? `<small class="xp-voice-by">${esc(ctx.t("eingetragen von {n}")).replace("{n}", `<span data-no-i18n>${esc(first)}</span>`)}</small>` : "";
        const voice = (it) => {
          const face = it.src && ctx.media ? `<img class="xp-voice-face" src="${esc(ctx.media(it.src))}" alt="" loading="lazy" decoding="async">`
            : `<span class="xp-voice-face xp-voice-ini" aria-hidden="true" data-no-i18n>${esc(initials(it.name))}</span>`;
          const name = it.url ? extLink(it.url, esc(it.name)) : esc(it.name);
          return `<figure class="xp-voice">
              <blockquote data-no-i18n><p>${esc(it.text)}</p></blockquote>
              <figcaption>${face}<span class="xp-voice-who"><b data-no-i18n>${name}</b>${it.role ? `<small data-no-i18n>${esc(it.role)}</small>` : ""}</span></figcaption>
              ${by}</figure>`;
        };
        return pending(ctx, s.props.ok, "Ausgeblendet, bis du bestätigst, dass die Personen einverstanden sind.",
          `${title(s, ctx, "")}<div class="xp-voices">${items.map(voice).join("")}</div>`);
      },
    },
    logos: {
      label: "Kunden & Partner", group: "Arbeit", desc: "Logos von Firmen, mit denen du gearbeitet hast",
      variants: { row: "Leiste", grid: "Raster", marquee: "Laufband" },
      note: "Logos sind meist als Marke geschützt. Zeig nur Firmen, für die du wirklich gearbeitet hast, und frag im Zweifel vorher – verantwortlich bist du.",
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Kunden & Partner" },
        { k: "mono", label: "Einfarbig (passt sich dem Design an)", type: "toggle" },
        { k: "ok", label: "Ich habe mit diesen Firmen gearbeitet und darf ihre Logos zeigen", type: "toggle" },
        { k: "items", label: "Logos", type: "items", max: LIMITS.items, add: "Logo", fields: [
          { k: "src", label: "Logo", type: "image", hint: "Am besten PNG mit transparentem Hintergrund." },
          { k: "name", label: "Firmenname", type: "text", max: 60 },
          { k: "url", label: "Link (optional)", type: "url" },
        ] },
      ],
      defaults: { mono: true, ok: false, items: [] },
      render(s, ctx) {
        const items = (s.props.items || []).filter((it) => clean(it.name));
        if (!items.length) return empty(ctx, "Füge das erste Logo hinzu.");
        const logo = (it) => {
          const inner = it.src && ctx.media ? `<img src="${esc(ctx.media(it.src))}" alt="${esc(it.name)}" loading="lazy" decoding="async" data-no-i18n>`
            : `<span class="xp-logo-name" data-no-i18n>${esc(it.name)}</span>`;
          return `<li>${it.url ? extLink(it.url, inner, "xp-logo") : `<span class="xp-logo" tabindex="0">${inner}</span>`}</li>`;
        };
        const list = items.map(logo).join("");
        // Laufband: zweiter Durchgang nur für die Bewegung, für Screenreader und Tastatur unsichtbar
        const twin = s.variant === "marquee" ? `<ul class="xp-logos-list xp-logos-twin" aria-hidden="true" inert>${list}</ul>` : "";
        return pending(ctx, s.props.ok, "Ausgeblendet, bis du bestätigst, dass du die Logos zeigen darfst.",
          `${title(s, ctx, "")}<div class="xp-logos${s.props.mono ? " is-mono" : ""}"><div class="xp-logos-track"><ul class="xp-logos-list">${list}</ul>${twin}</div></div>`);
      },
    },
    now: {
      label: "Gerade dran", group: "Person", desc: "Woran du gerade arbeitest und wofür du offen bist",
      variants: { card: "Karte", line: "Zeile" },
      fields: [
        { k: "status", label: "Status", type: "select", options: NOW_STATUS },
        { k: "title", label: "Projekt", type: "text", max: 80, ph: "z. B. Lernplattform für Azubis" },
        { k: "text", label: "Worum es geht", type: "textarea", max: 400 },
        { k: "url", label: "Link (optional)", type: "url" },
        // Stand („YYYY-MM“): kein Eingabefeld, der Editor setzt ihn bei jeder Änderung
        { k: "stamp", type: "stamp" },
      ],
      render(s, ctx) {
        const p = s.props, st = p.status !== "none" ? p.status : "";
        if (!st && !clean(p.title) && !clean(p.text)) return empty(ctx, "Schreib, woran du gerade arbeitest – ein Satz reicht.");
        const head = p.title ? (p.url ? extLink(p.url, esc(p.title)) : esc(p.title)) : p.url ? extLink(p.url, `${T(ctx, "Link ansehen")} ↗`) : "";
        const when = monthLabel(p.stamp);
        const tone = st === "open" || st === "hiring" ? "accent" : st === "busy" ? "muted" : "accent2";
        const badge = st ? `<p class="xp-now-status" data-tone="${tone}"><i aria-hidden="true"></i>${T(ctx, NOW_STATUS[st])}</p>` : "";
        return `<div class="xp-now">${badge}
            ${head ? `<h3 class="xp-h3 xp-now-title" data-no-i18n>${head}</h3>` : ""}
            ${p.text ? prose(p.text, "xp-small xp-now-text") : ""}
            ${when ? `<p class="xp-now-stamp">${T(ctx, "Stand:")} <span data-no-i18n>${esc(when)}</span></p>` : ""}</div>`;
      },
    },
    motto: {
      label: "Leitsatz", group: "Person", desc: "Ein Satz, der zeigt, wofür du stehst",
      variants: { big: "Groß", quote: "Zitat" },
      fields: [
        { k: "text", label: "Leitsatz", type: "textarea", max: 200, ph: "z. B. Erst machen, dann reden." },
        { k: "author", label: "Von wem? (leer lassen, wenn er von dir ist)", type: "text", max: 80 },
      ],
      render(s, ctx) {
        const v = clean(s.props.text);
        if (!v) return empty(ctx, "Schreib deinen Leitsatz – ein Satz reicht.");
        return `<figure class="xp-motto"><blockquote data-no-i18n><p>${esc(v)}</p></blockquote>${clean(s.props.author) ? `<figcaption data-no-i18n>${esc(s.props.author)}</figcaption>` : ""}</figure>`;
      },
    },
    club: {
      label: "Xyntal-Club", group: "Person", desc: "Deine Mitgliedschaft und Abzeichen – von Xyntal bestätigt", max: 1,
      variants: { badge: "Plakette", card: "Karte" },
      hint: "Mitgliedschaft und Abzeichen kommen direkt von Xyntal – du kannst sie nicht selbst eintragen. Genau deshalb vertrauen Besucher ihnen.",
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Xyntal-Club" },
        { k: "since", label: "„Mitglied seit“ zeigen", type: "toggle" },
        { k: "join", label: "Link „Was ist Xyntal?“ zeigen", type: "toggle" },
      ],
      defaults: { since: true, join: true },
      render(s, ctx) {
        const c = ctx.card || {}, p = s.props;
        // Nur, was get_public_card liefert; nie Plus oder Level
        const chips = [];
        if (c.is_admin === true) chips.push(["is-admin", "Offizielles Konto"]);
        if (c.is_verified === true) chips.push(["is-verified", "Verifiziert"]);
        if (c.is_creator === true) chips.push(["is-creator", "Creator"]);
        if (c.is_beta_tester === true && c.is_admin !== true) chips.push(["is-beta", "Beta-Tester"]);
        const check = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        const since = p.since ? monthLabel(c.member_since) : "";
        const list = chips.length ? `<ul class="xp-club-chips">${chips.map(([cls, l]) => `<li class="${cls}">${cls === "is-verified" ? check : ""}${cls === "is-creator" ? "Creator" : T(ctx, l)}</li>`).join("")}</ul>`
          : ctx.editing ? `<p class="xp-club-none">${T(ctx, "Sobald du Abzeichen bekommst, erscheinen sie hier automatisch.")}</p>` : "";
        const body = `<div class="xp-club">
            <p class="xp-club-head">${MARK}<b>${T(ctx, "Mitglied im Xyntal-Club")}</b></p>
            ${since ? `<p class="xp-club-since">${T(ctx, "Mitglied seit")} <span data-no-i18n>${esc(since)}</span></p>` : ""}
            ${list}
            ${p.join ? `<a class="xp-club-join" href="https://xyntal.com/">${T(ctx, "Was ist Xyntal?")}</a>` : ""}</div>`;
        return `${s.variant === "card" ? title(s, ctx, "Xyntal-Club") : ""}${body}`;
      },
    },
    // ---- Echte Arbeit aus der Xyntal-App (GET /public/page/:handle, server/src/site/publicPage.ts). Die Seite speichert
    // nur Überschrift und Schalter; Rollen, Zahlen und Meilensteine kommen beim Anzeigen frisch vom App-Server (fillLive).
    venture: {
      label: "Mein Vorhaben", group: "Business", desc: "Offene Rollen aus deinen Ausschreibungen – Bewerbung mit einem Klick", max: 1,
      variants: { cards: "Karten", list: "Liste" },
      hint: "Die Rollen kommen aus deinen Ausschreibungen in der Xyntal-App (Workspaces, die dir gehören). Bewerbungen landen als Beitrittsanfrage in deinem Workspace.",
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Mach mit" },
        { k: "text", label: "Worum geht es?", type: "textarea", max: 400 },
        { k: "apply", label: "Knopf „Bewerben“ zeigen", type: "toggle" },
      ],
      defaults: { title: "Mach mit", apply: true },
      render(s, ctx) {
        const p = s.props;
        return `${title(s, ctx, "Mach mit")}${p.text ? prose(p.text) : ""}${live(s, ctx, { apply: p.apply ? "1" : "" },
          "Hier erscheinen deine offenen Rollen aus der Xyntal-App. Lege sie im Workspace unter „Ausschreibungen“ an.")}`;
      },
    },
    proof: {
      label: "Belegt in Xyntal", group: "Arbeit", desc: "Zahlen aus echter Arbeit und Bewertungen von Teamkollegen", max: 1,
      variants: { cards: "Karten", line: "Zeile" },
      hint: "Alles hier zählt Xyntal selbst – du kannst es nicht eintragen. Private Projekte erscheinen nur als Zahl, nie mit Namen.",
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Belegt in Xyntal" },
        { k: "reviews", label: "Bewertungen zeigen", type: "toggle" },
        { k: "projects", label: "Veröffentlichte Projekte zeigen", type: "toggle" },
      ],
      defaults: { reviews: true, projects: true },
      render(s, ctx) {
        const p = s.props;
        return `${title(s, ctx, "Belegt in Xyntal")}${live(s, ctx, { reviews: p.reviews ? "1" : "", projects: p.projects ? "1" : "" },
          "Hier erscheinen deine Zahlen aus Xyntal: Teams, Mitstreiter, erreichte Meilensteine, erledigte Aufgaben und Bewertungen.")}`;
      },
    },
    updates: {
      label: "Fortschritt", group: "Arbeit", desc: "Erreichte Meilensteine deiner veröffentlichten Projekte – automatisch", max: 1,
      variants: { list: "Liste", card: "Karte" },
      hint: "Sobald in einem veröffentlichten Projekt ein Meilenstein erreicht ist, steht er hier. Mit Mail bekommt deine bestätigte Warteliste höchstens einmal am Tag Bescheid.",
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Fortschritt" },
        { k: "mail", label: "Warteliste per Mail informieren", type: "toggle" },
      ],
      defaults: { mail: false },
      render(s, ctx) {
        return `${title(s, ctx, "Fortschritt")}${live(s, ctx, {},
          "Hier erscheinen erreichte Meilensteine deiner veröffentlichten Projekte.")}`;
      },
    },
    ask: {
      label: "Anfrage mit Absicht", group: "Kontakt", desc: "Besucher sagen gleich, worum es geht", max: 1,
      variants: { cards: "Karten", row: "Zeile" },
      hint: "Die Nachricht beginnt schon mit dem Anliegen – du siehst sofort, ob es um Mitmachen, einen Auftrag oder ein Investment geht.",
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 120, ph: "Worum geht es?" },
        { k: "text", label: "Text", type: "textarea", max: 400 },
        { k: "join", label: "Mitmachen", type: "toggle" },
        { k: "hire", label: "Auftrag", type: "toggle" },
        { k: "invest", label: "Investieren", type: "toggle" },
        { k: "feedback", label: "Feedback", type: "toggle" },
        { k: "coffee", label: "Kennenlernen", type: "toggle" },
      ],
      defaults: { title: "Worum geht es?", join: true, hire: true, feedback: true },
      render(s, ctx) {
        const p = s.props;
        const opts = ASK.filter(([k]) => p[k]);
        const href = (k) => (ctx.contact && ctx.contact.includes("?an=") ? `${ctx.contact}&absicht=${k}` : ctx.contact || "");
        return `${title(s, ctx, "Worum geht es?")}${p.text ? prose(p.text) : ""}
          ${opts.length ? `<div class="xp-ask">${opts.map(([k, l, d]) => `<a class="xp-ask-opt" href="${esc(href(k))}" data-xp-ask="${k}">
            <b>${T(ctx, l)}</b><span>${T(ctx, d)}</span></a>`).join("")}</div>`
          : ctx.editing ? `<p class="xp-live-hint">${T(ctx, "Schalte mindestens ein Anliegen ein.")}</p>` : ""}`;
      },
    },
    // ---- Eigene Knöpfe ohne Code (für alle, auch per Xyntal-KI und Claude). Felder und Werte wie page_check
    // (Migration 20270104120000_baukasten_knoepfe.sql); Aussehen und Effekte nur aus festen Listen, Links nur http(s).
    buttons: {
      label: "Knöpfe", group: "Kontakt", desc: "Eigene Knöpfe mit Link – Farbe, Form und Effekt wählbar",
      variants: { row: "Reihe", stack: "Untereinander", grid: "Raster" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80 },
        { k: "text", label: "Text darüber", type: "textarea", max: 300 },
        { k: "size", label: "Größe", type: "select", options: { m: "Mittel", s: "Klein", l: "Groß" } },
        { k: "shape", label: "Form", type: "select", options: { pill: "Rund", soft: "Weich", sharp: "Eckig" } },
        { k: "items", label: "Knöpfe", type: "items", max: 6, add: "Knopf", fields: [
          { k: "label", label: "Beschriftung", type: "text", max: 40, ph: "z. B. Jetzt laden" },
          { k: "url", label: "Link", type: "url" },
          { k: "icon", label: "Zeichen davor (Emoji, optional)", type: "text", max: 4 },
          { k: "look", label: "Aussehen", type: "select", options: BUTTON_LOOKS },
          { k: "fx", label: "Effekt", type: "select", options: BUTTON_FX },
          { k: "c", label: "Farbe", type: "select", options: { accent: "Akzent", accent2: "Zweite Farbe", text: "Textfarbe" } },
        ] },
      ],
      defaults: { title: "", text: "", size: "m", shape: "pill", items: [
        { label: "Mein Projekt", url: "", icon: "", look: "fill", fx: "lift", c: "accent" },
        { label: "Kontakt", url: "", icon: "", look: "outline", fx: "lift", c: "text" },
      ] },
      render(s, ctx) {
        const p = s.props, list = (p.items || []).filter((x) => clean(x.label));
        if (!list.length) return empty(ctx, "Füge links einen Knopf mit Beschriftung und Link hinzu.");
        const btn = (x) => {
          const cls = `xp-kb is-${x.look || "fill"} fx-${x.fx || "none"} c-${x.c || "accent"}`;
          const inner = `${clean(x.icon) ? `<i aria-hidden="true">${esc(x.icon)}</i>` : ""}<span>${esc(x.label)}</span>`;
          // Ohne Link nur im Editor sichtbar als Knopf; Besucher sehen keinen toten Knopf
          if (!x.url) return ctx.editing ? `<span class="${cls} is-nolink" data-no-i18n>${inner}</span>` : "";
          return `<a class="${cls}" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer nofollow" data-no-i18n>${inner}</a>`;
        };
        return `${title(s, ctx, "")}${clean(p.text) ? prose(p.text, "xp-kb-text") : ""}<div class="xp-kbs is-${s.variant} sz-${p.size || "m"} sh-${p.shape || "pill"}">${list.map(btn).join("")}</div>`;
      },
    },
    // Karte: nur in der App bearbeitbar (appOnly: im Website-Editor nur lesbar, internal: nicht in der Auswahl).
    // Besucher sehen erst einen Platzhalter; MapKit JS und der Token kommen erst nach Klick auf „Karte anzeigen“ (mount).
    map: {
      label: "Karte", group: "Kontakt", desc: "Wo man dich findet – als Stadt oder genaue Adresse", appOnly: true, internal: true,
      variants: { wide: "Breit" },
      fields: [
        { k: "title", label: "Überschrift", type: "text", max: 80, ph: "Wo du mich findest" },
        { k: "place", label: "Ort oder Adresse", type: "place" },
        { k: "precision", label: "Genauigkeit", type: "select", options: { city: "Nur Stadt", exact: "Genaue Adresse" } },
      ],
      defaults: { title: "", place: null, precision: "city" },
      render(s, ctx) {
        const pl = s.props.place;
        if (!pl) return ctx.editing ? `<p class="xp-empty">${T(ctx, "Diesen Baustein bearbeitest du in der Xyntal-App.")}</p>` : "";
        const lat = Number(pl.lat), lng = Number(pl.lng);
        const href = `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(pl.label)}`;
        const dark = ctx.themeBg ? contrast("#ffffff", ctx.themeBg) > contrast("#000000", ctx.themeBg) : false;
        return `${title(s, ctx, "")}<div class="xp-map" data-xp-map data-lat="${esc(lat)}" data-lng="${esc(lng)}" data-zoom="${s.props.precision === "exact" ? "exact" : "city"}"${dark ? " data-dark" : ""}>
            <div class="xp-map-box">
              <div class="xp-map-ph">
                <span class="xp-map-icon">${MAP_ICON}</span>
                <b class="xp-map-name" data-no-i18n>${esc(pl.label)}</b>
                <button type="button" class="xp-btn xp-map-show"${ctx.editing ? " disabled" : ""}>${T(ctx, "Karte anzeigen")}</button>
                <small class="xp-map-note">${T(ctx, "Dabei wird die Karte von Apple geladen.")}</small>
              </div>
            </div>
            <p class="xp-map-foot">${MAP_PIN}<span class="xp-map-label" data-no-i18n>${esc(pl.label)}</span>${extLink(href, `${T(ctx, "In Apple Karten öffnen")} ↗`, "xp-map-link")}</p>
          </div>`;
      },
    },
  };
  const TYPES = Object.keys(SECTIONS);
  const GROUPS = ["Person", "Arbeit", "Business", "Tech", "Medien", "Inhalt", "Kontakt", "Frei"];

  // ---- Prüfen und bereinigen (wie page_check in der Datenbank) ----
  function cleanField(f, v) {
    switch (f.type) {
      case "toggle": return v === true;
      case "select": return Object.prototype.hasOwnProperty.call(f.options, v) ? v : Object.keys(f.options)[0];
      case "url": return safeUrl(v);
      case "image": return typeof v === "string" && MEDIA.test(v) ? v : "";
      case "embed": return null;
      case "place": return cleanPlace(v);
      // Zeitpunkt als ISO in UTC (der Editor rechnet aus der Ortszeit um)
      case "datetime": return typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/.test(v) && Number.isFinite(Date.parse(v)) ? v : "";
      case "range": { const n = Math.round(Number(v)); return Number.isFinite(n) && v !== "" && v !== null ? Math.max(f.min, Math.min(f.max, n)) : f.def; }
      case "stamp": return typeof v === "string" && STAMP.test(v) ? v : "";
      case "items": return (Array.isArray(v) ? v : []).filter((x) => x && typeof x === "object").slice(0, f.max).map((x) => {
        const o = {}; f.fields.forEach((g) => { o[g.k] = cleanField(g, x[g.k]); }); return o;
      });
      default: return str(v, f.max || LIMITS.text);
    }
  }
  function cleanProps(type, raw) {
    const def = SECTIONS[type], src = raw && typeof raw === "object" ? raw : {}, out = {};
    def.fields.forEach((f) => {
      if (f.type === "embed") {
        const E = window.XyntalPageCanvas && window.XyntalPageCanvas.EMBEDS;
        const ok = E && E[src.provider] && E[src.provider].re.test(src.eid || "");
        out.provider = ok ? src.provider : ""; out.eid = ok ? src.eid : ""; out.own = ok && src.own === true;
        return;
      }
      out[f.k] = cleanField(f, src[f.k]);
    });
    if (type === "canvas") out.page = src.page && typeof src.page === "object" && window.XyntalPageCanvas ? window.XyntalPageCanvas.normalize(src.page) : null;
    return out;
  }
  function cleanSection(raw, seen) {
    if (!raw || typeof raw !== "object" || !SECTIONS[raw.type]) return null;
    const def = SECTIONS[raw.type];
    let id = ID.test(raw.id || "") && !seen.has(raw.id) ? raw.id : newId();
    seen.add(id);
    return {
      id, type: raw.type,
      variant: pick(raw.variant, Object.keys(def.variants), Object.keys(def.variants)[0]),
      hidden: raw.hidden === true,
      bg: pick(raw.bg, Object.keys(STYLE.bg), "none"),
      pad: pick(raw.pad, Object.keys(STYLE.pad), "m"),
      align: pick(raw.align, Object.keys(STYLE.align), "left"),
      anim: pick(raw.anim, Object.keys(STYLE.anim), "none"),
      name: NAME.test(raw.name || "") ? raw.name : "",
      props: cleanProps(raw.type, raw.props),
      // Overlays nur, wenn es welche gibt (ältere Seiten behalten ihre Form)
      ...((ov) => (ov.length ? { ov } : {}))(cleanOv(raw.ov)),
      ...((en) => (en ? { en } : {}))(cleanEn(raw.type, raw.en)),
    };
  }
  // ---- Zweisprachig (nico 10.12.2026) ----
  // en am Abschnitt: englische Fassung einzelner props (nur die übersetzten Felder), en an der Seite: englische
  // Profiltexte der Karte und Link-Namen. Besucher mit Englisch sehen sie (localize/localizeCard), sonst Deutsch.
  // page_check prüft beide Fassungen (Migration 20270115120000_seite_zweisprachig.sql).
  const CARD_EN = { headline: 120, about: 1500, offer: 600, seek: 600, pitch: 120 };
  function cleanEn(type, raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const keys = Object.keys(raw);
    if (!keys.length) return null;
    const full = cleanProps(type, raw), out = {};
    keys.forEach((k) => { if (Object.prototype.hasOwnProperty.call(full, k)) out[k] = full[k]; });
    return Object.keys(out).length ? out : null;
  }
  function cleanCardEn(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const out = {};
    Object.keys(CARD_EN).forEach((k) => { if (typeof raw[k] === "string" && raw[k].trim()) out[k] = str(raw[k], CARD_EN[k]); });
    if (raw.links && typeof raw.links === "object" && !Array.isArray(raw.links)) {
      const links = {};
      Object.keys(raw.links).slice(0, 100).forEach((id) => { if (/^[0-9a-zA-Z-]{1,40}$/.test(id) && typeof raw.links[id] === "string" && raw.links[id].trim()) links[id] = str(raw.links[id], 60); });
      if (Object.keys(links).length) out.links = links;
    }
    return Object.keys(out).length ? out : null;
  }
  const hasEnglish = (page) => !!(page && (page.en || (page.sections || []).some((s) => s.en)));
  // Die Seite in der Sprache des Besuchers: bei Englisch props mit en überschrieben; en fällt in jedem Fall weg
  function localize(page, lang) {
    if (!page || !Array.isArray(page.sections)) return page;
    const sections = page.sections.map((s) => {
      if (!s.en) return s;
      const { en, ...rest } = s;
      return lang === "en" ? { ...rest, props: { ...rest.props, ...en } } : rest;
    });
    const { en, ...rest } = page;
    return { ...rest, sections };
  }
  // Die Karte (Profiltexte, Link-Namen) in der Sprache des Besuchers
  function localizeCard(card, page, lang) {
    const en = page && page.en;
    if (lang !== "en" || !en || !card) return card;
    const c = { ...card };
    if (en.pitch) c.pitch = en.pitch;
    const pr = { ...(card.profile || {}) };
    ["headline", "about", "offer", "seek"].forEach((k) => { if (en[k]) pr[k] = en[k]; });
    c.profile = pr;
    if (en.links && Array.isArray(card.links)) c.links = card.links.map((l) => (l && en.links[l.id] ? { ...l, title: en.links[l.id] } : l));
    return c;
  }
  // Live-Übersetzung (App-Server GET /public/page/:handle/translation, server/src/site/pageTranslate.ts):
  // map = { Originaltext: Übersetzung }. Ersetzt genau diese Texte; Links, Bilder, Code bleiben unberührt.
  const TR_SKIP = /^(id|url|urls|src|href|link|html|css|js|code|script|until|image|images|img|avatar|logo|photo|video|embed|email|mail|phone|tel)$/i;
  function trValue(v, map, key, depth) {
    if (typeof v === "string") return !TR_SKIP.test(key) && Object.prototype.hasOwnProperty.call(map, v) ? map[v] : v;
    if (depth > 4 || !v || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map((x) => trValue(x, map, key, depth + 1));
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = trValue(x, map, k, depth + 1);
    return out;
  }
  function translatePage(page, map) {
    if (!map || !page || !Array.isArray(page.sections)) return page;
    return { ...page, sections: page.sections.map((s) => (s && s.props ? { ...s, props: trValue(s.props, map, "", 0) } : s)) };
  }
  function translateCard(card, map) {
    if (!map || !card) return card;
    const tr = (v) => (typeof v === "string" && Object.prototype.hasOwnProperty.call(map, v) ? map[v] : v);
    const c = { ...card, pitch: tr(card.pitch), looking: tr(card.looking) };
    if (card.profile) c.profile = { ...card.profile, headline: tr(card.profile.headline), about: tr(card.profile.about), offer: tr(card.profile.offer), seek: tr(card.profile.seek) };
    if (Array.isArray(card.links)) c.links = card.links.map((l) => (l && typeof l.title === "string" ? { ...l, title: tr(l.title) } : l));
    return c;
  }
  function normalize(page) {
    const p = page && typeof page === "object" && page.v === 2 ? page : {};
    const seen = new Set();
    let canvas = 0, code = 0;
    const per = {};
    const sections = (Array.isArray(p.sections) ? p.sections : []).map((s) => cleanSection(s, seen)).filter((s) => {
      if (!s) return false;
      if (s.type === "canvas" && (++canvas > 1 || !s.props.page)) return false;
      if (s.type === "code" && ++code > LIMITS.codeSections) return false;
      // Abschnitte mit Höchstzahl pro Seite (Xyntal-Club: einmal)
      if (SECTIONS[s.type].max && (per[s.type] = (per[s.type] || 0) + 1) > SECTIONS[s.type].max) return false;
      return true;
    }).slice(0, LIMITS.sections);
    const th = p.theme && typeof p.theme === "object" ? p.theme : {};
    const theme = { preset: THEMES[th.preset] ? th.preset : "xyntal" };
    COLOR_KEYS.forEach((k) => { if (/^#[0-9a-f]{6}$/i.test(th[k] || "")) theme[k] = th[k].toLowerCase(); });
    [["font", FONTS], ["fontHead", FONTS], ["radius", RADII], ["density", DENSITY], ["width", WIDTHS], ["motion", MOTION]].forEach(([k, m]) => { if (Object.prototype.hasOwnProperty.call(m, th[k])) theme[k] = th[k]; });
    if (Object.prototype.hasOwnProperty.call(FX, th.fx) && th.fx !== "none") theme.fx = th.fx;
    const cardEn = cleanCardEn(p.en);
    return { v: 2, theme, sections, css: str(p.css, LIMITS.css), ...(cardEn ? { en: cardEn } : {}) };
  }
  function section(type, extra) {
    const def = SECTIONS[type];
    return cleanSection({ type, id: newId(), props: JSON.parse(JSON.stringify(def.defaults || {})), ...(extra || {}) }, new Set());
  }
  // Startseite: die Standard-Abschnitte mit den Angaben aus Karte und Profil
  function starter() {
    return normalize({ v: 2, theme: { preset: "xyntal" }, sections: [
      section("hero"), section("about"), section("duo"), section("skills"), section("proof"), section("links"),
      section("cta", { bg: "soft", align: "center" }),
    ] });
  }
  // Bisherige freie Seite (Version 1) wird zu einem Abschnitt „Freie Fläche“
  function fromLegacy(old) {
    if (!old || !Array.isArray(old.items) || !old.items.length) return starter();
    return normalize({ v: 2, theme: { preset: "xyntal" }, sections: [{ type: "canvas", id: newId(), props: { page: old } }] });
  }

  // Welche Freie Fläche bearbeitet der freie Editor (#frei)? Gibt es einen Entwurf, zählt nur er – sonst die veröffentlichte
  // Seite. Ein Entwurf ohne Freie Fläche (oder einer der freien Seite) fällt nie auf die veröffentlichte Seite zurück, sonst
  // ginge er verloren. Gleiche Regel im Baukasten (Rückfrage) und im freien Editor (Laden). Ergebnis: { kit, sec } oder null.
  function freeCanvas(saved, draft, id) {
    const src = draft && typeof draft === "object" ? draft : saved;
    if (!(src && typeof src === "object" && src.v === 2 && Array.isArray(src.sections))) return null;
    const list = src.sections.filter((s) => s && s.type === "canvas" && s.props && s.props.page && typeof s.props.page === "object");
    const sec = list.find((s) => s.id === id) || list[0];
    return sec ? { kit: src, sec } : null;
  }

  // ---- Eigenes CSS: nur innerhalb der Seite ----
  // Der Browser zerlegt das CSS (CSSOM); zurückgeschrieben wird nur, was hier erlaubt ist. Jeder Selektor bekommt
  // den Bereich der Seite davor, :root/html/body zeigen auf die Seitenfläche. Verboten: @import, @font-face, url()
  // und ähnliche Ladewege (kein Nachladen, keine Datenabfluss-Tricks über Attribut-Selektoren).
  const BAD_VALUE = /url\(|image-set\(|image\(|element\(|cross-fade\(|expression\(|javascript:|-moz-binding|behavior/i;
  // Was die Datenbank im gespeicherten CSS ablehnt (page_check); der Editor warnt schon beim Tippen
  const CSS_FORBIDDEN = /(@import|@font-face|@namespace|url\s*\(|image-set|expression\s*\(|javascript:|-moz-binding|behavior\s*:|<\/)/i;
  function splitSelectors(sel) {
    const out = []; let depth = 0, cur = "", quote = "";
    for (const ch of sel) {
      if (quote) { cur += ch; if (ch === quote) quote = ""; continue; }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "(" || ch === "[") depth++;
      else if (ch === ")" || ch === "]") depth--;
      else if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; continue; }
      cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function scopeCss(src, scope) {
    const res = { css: "", dropped: 0 };
    if (!src || typeof CSSStyleSheet !== "function") return res;
    const sheet = new CSSStyleSheet();
    try { sheet.replaceSync(String(src).slice(0, LIMITS.css)); } catch { res.dropped++; return res; }
    const frames = new Map();
    const decls = (style) => {
      const out = [];
      for (let i = 0; i < style.length; i++) {
        const name = style[i];
        let value = style.getPropertyValue(name);
        if (BAD_VALUE.test(value) || BAD_VALUE.test(name)) { res.dropped++; continue; }
        if (/^animation(-name)?$/.test(name)) value = value.replace(/[A-Za-z_][\w-]*/g, (w) => frames.get(w) || w);
        out.push(`${name}: ${value}${style.getPropertyPriority(name) ? " !important" : ""};`);
      }
      return out.join(" ");
    };
    const scoped = (sel) => splitSelectors(sel).map((part) => {
      const rest = part.replace(/^(?:(?::root|html|body)(?![\w-])\s*>?\s*)+/i, "");
      return rest === part ? `${scope} .xp-flow ${part}` : `${scope} .xp-flow${rest ? (/^[>+~]/.test(rest) || /^[:.[#]/.test(rest) ? rest : ` ${rest}`) : ""}`;
    }).join(", ");
    // Erst Keyframes umbenennen, damit animation-Angaben die neuen Namen bekommen
    const collect = (rules) => { for (const r of rules) { if (r.type === CSSRule.KEYFRAMES_RULE) frames.set(r.name, `xpk-${r.name.replace(/[^\w-]/g, "")}`); else if (r.cssRules) collect(r.cssRules); } };
    collect(sheet.cssRules);
    const walk = (rules, top) => {
      const out = [];
      for (const r of rules) {
        if (r.type === CSSRule.STYLE_RULE) {
          const sel = top ? scoped(r.selectorText) : r.selectorText;
          const inner = r.cssRules && r.cssRules.length ? walk(r.cssRules, false) : "";
          out.push(`${sel} { ${decls(r.style)} ${inner} }`);
        } else if (r.type === CSSRule.MEDIA_RULE || r.type === CSSRule.SUPPORTS_RULE || (typeof CSSContainerRule === "function" && r instanceof CSSContainerRule)) {
          const head = r.cssText.slice(0, r.cssText.indexOf("{")).trim();
          out.push(`${head} { ${walk(r.cssRules, top)} }`);
        } else if (r.type === CSSRule.KEYFRAMES_RULE) {
          out.push(`@keyframes ${frames.get(r.name)} { ${[...r.cssRules].map((k) => `${k.keyText} { ${decls(k.style)} }`).join(" ")} }`);
        } else res.dropped++;
      }
      return out.join("\n");
    };
    res.css = walk(sheet.cssRules, true);
    return res;
  }

  // ---- Zeichnen ----
  // ctx: { card, t, base, editing, primary, contact, cardHtml(), factsHtml(), linksHtml(), canvasOpts, media(path) }
  function html(page, ctx) {
    const pg = normalize(page);
    const vars = themeVars(pg.theme), th = resolveTheme(pg.theme);
    const style = Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";");
    // Bewegte Overlays: höchstens 2 auf der ganzen Seite. Die der Freien Fläche zählen zuerst (in ihrer Reihenfolge),
    // danach die Overlays der Abschnitte in Seitenreihenfolge; alles darüber steht still (Fläche: canvasStill).
    let moving = 0;
    const canvasStill = {};
    pg.sections.forEach((s) => {
      if (s.type !== "canvas" || (s.hidden && !ctx.editing) || !s.props.page) return;
      [...new Set(Array.isArray(s.props.page.ov) ? s.props.page.ov : [])].forEach((k) => {
        if (!CANVAS_MOVING.includes(k)) return;
        if (moving < OV_LIMITS.moving) moving++;
        else (canvasStill[s.id] = canvasStill[s.id] || []).push(k);
      });
    });
    ctx = { ...ctx, themeBg: th.bg, canvasStill };
    const run = () => { if (th.motion === "none" || moving >= OV_LIMITS.moving) return false; moving++; return true; };
    const body = pg.sections.map((s) => {
      if (s.hidden && !ctx.editing) return "";
      const inner = SECTIONS[s.type].render(s, ctx);
      if (!inner && !ctx.editing) return "";
      const ov = s.ov ? ovHtml(s, th, run) : { back: "", top: "" };
      const cls = `xp-sec xp-s-${s.type} xp-v-${s.variant}${s.name ? ` xp-u-${s.name}` : ""}${s.hidden ? " is-hidden" : ""}${s.ov ? " has-ov" : ""}`;
      return `<section class="${cls}" id="xp-${esc(s.id)}" data-sec="${esc(s.id)}" data-bg="${s.bg}" data-pad="${s.pad}" data-align="${s.align}" data-anim="${s.anim}">${ov.back}<div class="xp-in">${inner}</div>${ov.top}</section>`;
    }).join("");
    const fx = th.fx !== "none" ? `<div class="xp-fx" aria-hidden="true"><i></i><i></i><i></i></div>` : "";
    return `<div class="xp-page" data-xp data-motion="${th.motion}" data-font="${th.font}"${th.fontHead !== th.font ? ` data-font-head="${th.fontHead}"` : ""} data-fx="${th.fx}" data-preset="${th.preset}" style="${esc(style)}">${fx}<div class="xp-flow">${body}</div></div>`;
  }

  // Nach dem Einfügen: eigenes CSS, Widgets, freie Fläche, Einblenden beim Scrollen
  const widgetCode = new WeakMap();
  let widgetListener = false;
  function onWidgetMessage(e) {
    const d = e.data;
    if (!d || typeof d !== "object") return;
    const frame = [...document.querySelectorAll("iframe[data-xp-widget]")].find((f) => f.contentWindow === e.source);
    if (!frame) return;
    if (d.type === "xp-ready") sendWidget(frame);
    else if (d.type === "xp-h" && Number.isFinite(d.h)) frame.style.height = `${Math.max(40, Math.min(2400, Math.ceil(d.h)))}px`;
  }
  function sendWidget(frame) {
    const w = widgetCode.get(frame);
    if (w && frame.contentWindow) frame.contentWindow.postMessage({ type: "xp-widget", html: w.html, vars: w.vars }, "*");
  }
  let timerTick = 0;
  function tickTimers() {
    const all = document.querySelectorAll("[data-xp-until]");
    if (!all.length) { clearInterval(timerTick); timerTick = 0; return; }
    all.forEach((box) => {
      const left = Math.max(0, Number(box.dataset.xpUntil) - Date.now()), p = timerParts(left);
      box.querySelectorAll("[data-tm]").forEach((b) => { const v = String(p[b.dataset.tm]).padStart(2, "0"); if (b.textContent !== v) b.textContent = v; });
      box.classList.toggle("is-done", !left);
    });
  }
  function startTimers() { if (!timerTick) timerTick = setInterval(tickTimers, 1000); tickTimers(); }
  // ---- Galerie: Lightbox (Vollbild dunkel, Pfeile/Wischen, × und Esc, Fokus bleibt im Dialog und kehrt zurück) ----
  function lightbox(list, start, opener, t) {
    const tr = (s) => esc(t ? t(s) : s);
    const box = document.createElement("div");
    box.className = "xp-lb";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", t ? t("Galerie") : "Galerie");
    box.innerHTML = `<figure class="xp-lb-fig"><img alt="" data-no-i18n><figcaption data-no-i18n></figcaption></figure>
      <p class="xp-lb-count" aria-live="polite"></p>
      <button type="button" class="xp-lb-btn xp-lb-close" aria-label="${tr("Schließen")}">×</button>
      <button type="button" class="xp-lb-btn xp-lb-prev" aria-label="${tr("Vorheriges Bild")}">‹</button>
      <button type="button" class="xp-lb-btn xp-lb-next" aria-label="${tr("Nächstes Bild")}">›</button>`;
    const img = box.querySelector("img"), cap = box.querySelector("figcaption"), count = box.querySelector(".xp-lb-count");
    const prev = box.querySelector(".xp-lb-prev"), next = box.querySelector(".xp-lb-next"), close = box.querySelector(".xp-lb-close");
    let i = start;
    const show = () => {
      const it = list[i];
      img.src = it.src; img.alt = it.alt; cap.textContent = it.caption; cap.hidden = !it.caption;
      count.textContent = (t ? t("Bild {i} von {n}") : "Bild {i} von {n}").replace("{i}", i + 1).replace("{n}", list.length);
      prev.hidden = next.hidden = list.length < 2;
    };
    const go = (d) => { if (list.length > 1) { i = (i + d + list.length) % list.length; show(); } };
    const doc = document.documentElement, overflow = doc.style.overflow;
    const end = () => {
      box.remove(); doc.style.overflow = overflow;
      document.removeEventListener("keydown", key, true);
      if (opener && opener.isConnected) opener.focus();
    };
    const key = (e) => {
      if (e.key === "Escape") { e.preventDefault(); end(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      else if (e.key === "Tab") {
        // Fokus bleibt in der Lightbox
        const f = [...box.querySelectorAll("button")].filter((b) => !b.hidden);
        const at = f.indexOf(document.activeElement);
        e.preventDefault();
        f[(at + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    };
    prev.addEventListener("click", () => go(-1));
    next.addEventListener("click", () => go(1));
    close.addEventListener("click", end);
    // Wischen; danach zählt das Loslassen nicht als Klick
    let x0 = null, swiped = false;
    box.addEventListener("pointerdown", (e) => { x0 = e.clientX; swiped = false; });
    box.addEventListener("pointerup", (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 40) { swiped = true; go(e.clientX < x0 ? 1 : -1); } x0 = null; });
    // Klick neben das Bild schließt
    box.addEventListener("click", (e) => { if (swiped) { swiped = false; return; } if (e.target === box || e.target.classList.contains("xp-lb-fig")) end(); });
    document.addEventListener("keydown", key, true);
    doc.style.overflow = "hidden";
    show();
    document.body.append(box);
    close.focus();
  }
  function galleries(el, t) {
    el.querySelectorAll(".xp-s-gallery .xp-gal").forEach((ul) => ul.addEventListener("click", (e) => {
      const b = e.target.closest("[data-xp-lb]");
      if (!b) return;
      const list = [...ul.querySelectorAll("[data-xp-lb]")].map((x) => {
        const im = x.querySelector("img"), fc = x.parentElement.querySelector("figcaption");
        return { src: im.currentSrc || im.src, alt: im.alt, caption: fc ? fc.textContent : "" };
      });
      lightbox(list, Number(b.dataset.xpLb) || 0, b, t);
    }));
  }

  // ---- Karte (map): Apple MapKit JS erst nach Klick ----
  // Ablauf: Token vom App-Server holen (GET {API}/maps/web-token → { data: { token }, error: null }), dann MapKit JS von Apple laden.
  // Scheitert etwas (Karten aus, kein Netz, Token abgelehnt), entfällt der Kasten; der Link „In Apple Karten öffnen“ bleibt.
  // CSP dafür in hosting/daki/server.cjs (script-src cdn.apple-mapkit.com, connect-src/img-src Apple-Hosts, worker-src blob:).
  const MAPKIT_SRC = "https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js";
  const mapApi = () => String((window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.appApiUrl) || "https://api.xyntal.de").replace(/\/+$/, "");
  let mapkitReady = null;
  async function mapToken() {
    const r = await fetch(`${mapApi()}/maps/web-token`, { credentials: "omit", cache: "no-store" });
    if (!r.ok) throw new Error("map token");
    // Antwort des App-Servers in der Hülle { data: { token }, error: null }
    const j = await r.json(), d = j && typeof j === "object" ? j.data : null;
    if (!d || typeof d !== "object" || typeof d.token !== "string" || !d.token) throw new Error("map token");
    return d.token;
  }
  function mapFail(wrap) {
    wrap.classList.add("is-failed");
    const box = wrap.querySelector(".xp-map-box");
    if (box) box.remove();
  }
  function loadMapkit() {
    if (mapkitReady) return mapkitReady;
    mapkitReady = (async () => {
      let first = await mapToken();
      if (!window.mapkit) {
        await new Promise((ok, fail) => {
          const sc = document.createElement("script");
          sc.src = MAPKIT_SRC; sc.async = true; sc.crossOrigin = "anonymous";
          sc.onload = ok; sc.onerror = () => { sc.remove(); fail(new Error("mapkit")); };
          document.head.append(sc);
        });
      }
      const mk = window.mapkit;
      if (!mk || typeof mk.init !== "function" || typeof mk.Map !== "function") throw new Error("mapkit");
      // Erster Aufruf nimmt den schon geholten Token, spätere (Ablauf nach 30 Minuten) holen einen neuen
      mk.init({
        authorizationCallback: (done) => {
          if (first) { const tk = first; first = ""; done(tk); return; }
          mapToken().then(done, () => document.querySelectorAll(".xp-map.is-live").forEach(mapFail));
        },
        language: document.documentElement.lang === "en" ? "en" : "de",
      });
      // Token abgelehnt o. Ä.: alle offenen Karten fallen auf den Link zurück
      if (typeof mk.addEventListener === "function") mk.addEventListener("error", () => document.querySelectorAll(".xp-map.is-live, .xp-map.is-loading").forEach(mapFail));
      return mk;
    })();
    // Nach einem Fehler darf ein späterer Klick (andere Seite im selben Tab) neu anfangen
    mapkitReady.catch(() => { mapkitReady = null; });
    return mapkitReady;
  }
  const HEX = /^#[0-9a-f]{6}$/i;
  function showMap(wrap, t) {
    const lat = Number(wrap.dataset.lat), lng = Number(wrap.dataset.lng);
    const box = wrap.querySelector(".xp-map-box"), btn = wrap.querySelector(".xp-map-show");
    if (!box || !inRange(lat, 90) || !inRange(lng, 180)) { mapFail(wrap); return; }
    const label = (wrap.querySelector(".xp-map-label") || {}).textContent || "";
    wrap.classList.add("is-loading");
    if (btn) { btn.disabled = true; btn.textContent = t ? t("Apple-Karte wird geladen …") : "Apple-Karte wird geladen …"; }
    loadMapkit().then((mk) => {
      if (!wrap.isConnected) return;
      const center = new mk.Coordinate(lat, lng);
      // Stadt: Umgebung der Stadt; genaue Adresse: Straßenebene
      const d = wrap.dataset.zoom === "exact" ? 0.006 : 0.18;
      const view = document.createElement("div");
      view.className = "xp-map-view";
      box.replaceChildren(view);
      // Mausrad scrollt die Seite statt zu zoomen: das Ereignis erreicht die Karte nicht (Zoom per Knopf und Fingern bleibt)
      box.addEventListener("wheel", (e) => e.stopPropagation(), { capture: true, passive: true });
      const map = new mk.Map(view, {
        region: new mk.CoordinateRegion(center, new mk.CoordinateSpan(d, d * 1.6)),
        isRotationEnabled: false, isScrollEnabled: true, isZoomEnabled: true,
        showsMapTypeControl: false, showsCompass: mk.FeatureVisibility ? mk.FeatureVisibility.Hidden : undefined,
        colorScheme: mk.Map.ColorSchemes ? (wrap.hasAttribute("data-dark") ? mk.Map.ColorSchemes.Dark : mk.Map.ColorSchemes.Light) : undefined,
      });
      const accent = getComputedStyle(wrap).getPropertyValue("--xp-accent").trim();
      map.addAnnotation(new mk.MarkerAnnotation(center, { title: label, ...(HEX.test(accent) ? { color: accent } : {}) }));
      wrap.classList.remove("is-loading");
      wrap.classList.add("is-live");
    }).catch(() => { if (wrap.isConnected) mapFail(wrap); });
  }
  function maps(el, t) {
    el.querySelectorAll("[data-xp-map]").forEach((wrap) => {
      const btn = wrap.querySelector(".xp-map-show");
      if (btn && !btn.dataset.bound) { btn.dataset.bound = "1"; btn.addEventListener("click", () => { try { showMap(wrap, t); } catch { mapFail(wrap); } }, { once: true }); }
    });
  }

  // Overlays der Abschnitte: CSS-Bewegung läuft nur im Bild (.is-run), Partikel/Netz zeichnet page-canvas.js
  // (eigene Farbe, Dichte, still oder bewegt). prefers-reduced-motion hält alles an (profile-kit.css, page-canvas.js).
  function startOverlays(host, el) {
    if (host._xpOvIo) { host._xpOvIo.disconnect(); host._xpOvIo = null; }
    const moving = el.querySelectorAll(".xp-ov[data-m]");
    if (moving.length && typeof IntersectionObserver === "function") {
      const io = new IntersectionObserver((list) => list.forEach((en) => en.target.classList.toggle("is-run", en.isIntersecting)));
      moving.forEach((o) => io.observe(o));
      host._xpOvIo = io;
    } else moving.forEach((o) => o.classList.add("is-run"));
    const C = window.XyntalPageCanvas;
    if (C && C.startParticles && el.querySelector(".xp-ov-particles, .xp-ov-network")) C.startParticles(el);
  }
  function mount(host, page, ctx = {}) {
    const pg = normalize(page);
    const el = host.querySelector(".xp-page");
    if (!el) return { dropped: 0 };
    // Eigenes CSS: eigener Bereich pro Seite, als Text eingefügt (nie als HTML)
    let dropped = 0;
    el.querySelectorAll("style[data-xp-css]").forEach((s) => s.remove());
    if (pg.css && ctx.allowCss !== false) {
      const key = Math.random().toString(36).slice(2, 10);
      el.setAttribute("data-xp-scope", key);
      const scope = `.xp-page[data-xp-scope="${key}"]`;
      const r = scopeCss(pg.css, scope);
      dropped = r.dropped;
      if (r.css) { const st = document.createElement("style"); st.dataset.xpCss = ""; st.textContent = r.css; el.prepend(st); }
    }
    // Widgets: Code geht per postMessage in das abgeschottete xp-widget.html (eigene Herkunft, kein Netzzugriff)
    const vars = themeVars(pg.theme);
    el.querySelectorAll("iframe[data-xp-widget]").forEach((f) => {
      const s = pg.sections.find((x) => x.id === f.dataset.xpWidget);
      if (!s) return;
      widgetCode.set(f, { html: s.props.html, vars });
      f.addEventListener("load", () => sendWidget(f));
    });
    if (!widgetListener) { window.addEventListener("message", onWidgetMessage); widgetListener = true; }
    if (window.XyntalPageCanvas && el.querySelector(".pc")) window.XyntalPageCanvas.mount(el);
    // Countdown: ein gemeinsamer Takt für alle Timer der Seite
    if (el.querySelector("[data-xp-until]")) startTimers();
    // Abschnitte mit Daten aus der App füllen; Anliegen (ask) zählen als Ziel im Funnel der Statistik
    fillLive(el, ctx);
    if (typeof ctx.onGoal === "function" && !el.dataset.xpAskBound) {
      el.dataset.xpAskBound = "1";
      el.addEventListener("click", (e) => { if (e.target.closest("[data-xp-ask]")) ctx.onGoal("request"); });
    }
    // Lichtkegel folgt der Maus
    if (el.dataset.fx === "spotlight" && !el.dataset.spot) {
      el.dataset.spot = "1";
      el.addEventListener("pointermove", (e) => { const r = el.getBoundingClientRect(); el.style.setProperty("--xp-mx", `${e.clientX - r.left}px`); el.style.setProperty("--xp-my", `${e.clientY - r.top}px`); });
    }
    startOverlays(host, el);
    // Einblenden: nur mit Bewegung; ohne IntersectionObserver gleich sichtbar
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || el.dataset.motion === "none";
    const anim = el.querySelectorAll('.xp-sec:not([data-anim="none"])');
    if (calm || ctx.editing || typeof IntersectionObserver !== "function") anim.forEach((s) => s.classList.add("is-in"));
    else {
      const io = new IntersectionObserver((list) => list.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" });
      anim.forEach((s) => io.observe(s));
    }
    // Galerie: im Editor wählt ein Klick den Abschnitt, für Besucher öffnet er die Lightbox
    if (!ctx.editing) galleries(el, ctx.t);
    // Karte: im Editor nur Platzhalter, für Besucher lädt „Karte anzeigen“ die Karte von Apple
    if (!ctx.editing) maps(el, ctx.t);
    return { dropped };
  }

  window.XyntalProfileKit = {
    localize, localizeCard, hasEnglish, translatePage, translateCard,
    VERSION: 2, LIMITS, CSS_FORBIDDEN, THEMES, FONTS, FONT_PAIRS, PRESET_PAIR, pairOf, fontNeedsPlus,
    OVERLAYS, OV_COLORS, OV_LIMITS, CANVAS_MOVING, cleanOv, movingOverlays, RADII, DENSITY, WIDTHS, MOTION, FX, isPackTheme, techColor, STYLE, SECTIONS, TYPES, GROUPS, MEDIA,
    normalize, starter, fromLegacy, freeCanvas, section, newId, resolveTheme, themeVars, themeIssues, contrast, scopeCss, html, mount, safeUrl, esc,
    thisMonth, stale,
    isKit: (page) => !!(page && typeof page === "object" && page.v === 2 && Array.isArray(page.sections)),
  };
})();
