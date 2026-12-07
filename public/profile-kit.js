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
  const FONTS = {
    plex: ["IBM Plex", '"IBM Plex Sans", system-ui, sans-serif'],
    archivo: ["Archivo", '"Archivo", "IBM Plex Sans", system-ui, sans-serif'],
    serif: ["Serif", '"Iowan Old Style", "Source Serif 4", Georgia, "Times New Roman", serif'],
    mono: ["Mono", '"JetBrains Mono", ui-monospace, monospace'],
  };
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
  };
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
    out.radius = pick(th.radius, Object.keys(RADII), base.radius);
    out.density = pick(th.density, Object.keys(DENSITY), "normal");
    out.width = pick(th.width, Object.keys(WIDTHS), "normal");
    out.motion = pick(th.motion, Object.keys(MOTION), "subtle");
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
      "--xp-font": FONTS[r.font][1], "--xp-radius": `${RADII[r.radius][1]}px`,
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
  const clean = (v) => (v && String(v).trim() ? String(v).trim() : "");
  const prof = (ctx) => (ctx.card && ctx.card.profile) || {};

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
      variants: { wide: "Breit" },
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
        return `<div class="xp-canvas${seamless ? " is-seamless" : ""}">${C.html(pg, ctx.canvasOpts || { links: [], base: ctx.base, t: ctx.t })}</div>`;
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
        return `${title(s, ctx, "")}<iframe class="xp-widget" src="/xp-widget" sandbox="allow-scripts" title="${esc(s.props.title || ctx.t("Widget"))}" data-xp-widget="${esc(s.id)}" referrerpolicy="no-referrer"></iframe>`;
      },
    },
  };
  const TYPES = Object.keys(SECTIONS);
  const GROUPS = ["Person", "Arbeit", "Inhalt", "Kontakt", "Frei"];

  // ---- Prüfen und bereinigen (wie page_check in der Datenbank) ----
  function cleanField(f, v) {
    switch (f.type) {
      case "toggle": return v === true;
      case "select": return Object.prototype.hasOwnProperty.call(f.options, v) ? v : Object.keys(f.options)[0];
      case "url": return safeUrl(v);
      case "image": return typeof v === "string" && MEDIA.test(v) ? v : "";
      case "embed": return null;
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
    };
  }
  function normalize(page) {
    const p = page && typeof page === "object" && page.v === 2 ? page : {};
    const seen = new Set();
    let canvas = 0, code = 0;
    const sections = (Array.isArray(p.sections) ? p.sections : []).map((s) => cleanSection(s, seen)).filter((s) => {
      if (!s) return false;
      if (s.type === "canvas" && (++canvas > 1 || !s.props.page)) return false;
      if (s.type === "code" && ++code > LIMITS.codeSections) return false;
      return true;
    }).slice(0, LIMITS.sections);
    const th = p.theme && typeof p.theme === "object" ? p.theme : {};
    const theme = { preset: THEMES[th.preset] ? th.preset : "xyntal" };
    COLOR_KEYS.forEach((k) => { if (/^#[0-9a-f]{6}$/i.test(th[k] || "")) theme[k] = th[k].toLowerCase(); });
    [["font", FONTS], ["radius", RADII], ["density", DENSITY], ["width", WIDTHS], ["motion", MOTION]].forEach(([k, m]) => { if (Object.prototype.hasOwnProperty.call(m, th[k])) theme[k] = th[k]; });
    return { v: 2, theme, sections, css: str(p.css, LIMITS.css) };
  }
  function section(type, extra) {
    const def = SECTIONS[type];
    return cleanSection({ type, id: newId(), props: JSON.parse(JSON.stringify(def.defaults || {})), ...(extra || {}) }, new Set());
  }
  // Startseite: die Standard-Abschnitte mit den Angaben aus Karte und Profil
  function starter() {
    return normalize({ v: 2, theme: { preset: "xyntal" }, sections: [
      section("hero"), section("about"), section("duo"), section("skills"), section("links"),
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
    ctx = { ...ctx, themeBg: th.bg };
    const body = pg.sections.map((s) => {
      if (s.hidden && !ctx.editing) return "";
      const inner = SECTIONS[s.type].render(s, ctx);
      if (!inner && !ctx.editing) return "";
      const cls = `xp-sec xp-s-${s.type} xp-v-${s.variant}${s.name ? ` xp-u-${s.name}` : ""}${s.hidden ? " is-hidden" : ""}`;
      return `<section class="${cls}" id="xp-${esc(s.id)}" data-sec="${esc(s.id)}" data-bg="${s.bg}" data-pad="${s.pad}" data-align="${s.align}" data-anim="${s.anim}"><div class="xp-in">${inner}</div></section>`;
    }).join("");
    return `<div class="xp-page" data-xp data-motion="${th.motion}" data-font="${th.font}" style="${esc(style)}"><div class="xp-flow">${body}</div></div>`;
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
    // Einblenden: nur mit Bewegung; ohne IntersectionObserver gleich sichtbar
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || el.dataset.motion === "none";
    const anim = el.querySelectorAll('.xp-sec:not([data-anim="none"])');
    if (calm || ctx.editing || typeof IntersectionObserver !== "function") anim.forEach((s) => s.classList.add("is-in"));
    else {
      const io = new IntersectionObserver((list) => list.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" });
      anim.forEach((s) => io.observe(s));
    }
    return { dropped };
  }

  window.XyntalProfileKit = {
    VERSION: 2, LIMITS, CSS_FORBIDDEN, THEMES, FONTS, RADII, DENSITY, WIDTHS, MOTION, STYLE, SECTIONS, TYPES, GROUPS, MEDIA,
    normalize, starter, fromLegacy, freeCanvas, section, newId, resolveTheme, themeVars, themeIssues, contrast, scopeCss, html, mount, safeUrl, esc,
    isKit: (page) => !!(page && typeof page === "object" && page.v === 2 && Array.isArray(page.sections)),
  };
})();
