// Fertige Designs für die Profilseite im Baukasten (Reiter „Vorlagen“ in profile-builder.js).
// Ein Design = Theme + Aufbau aus Abschnitten, manche mit einer freien Fläche voller Grafiken und Animationen.
// Nur Werte, die profile-kit.js, page-canvas.js, page_check und der App-Baukasten schon kennen: kein neues Datenformat.
// build(th, info, tr) bekommt das vollständige Theme (Farben inkl. soft/onAccent), { name, first, handle, headline, links }
// und tr: Übersetzung der Beispieltexte in die Sprache der Seite (Angaben der Person bleiben, wie sie sind).
// pair: Schriftpaar (FONT_PAIRS in profile-kit.js), setzt theme.font (Text) und theme.fontHead (Überschrift).
// pack: true = Premium-Design aus dem Gestaltungspaket (Premium-Theme und Hintergrund-Effekt; veröffentlichen nur mit
// Kauf, Gutschein oder als Admin). for: Richtungen (PERSONAS), für die das Design gedacht ist.
(() => {
  const sec = (type, o = {}) => ({ type, ...o, props: o.props || {} });
  const W = 1080;
  // Text mittig auf der breiten Fläche
  const mid = (w, y, h, extra) => ({ x: Math.round((W - w) / 2), y, w, h, ...extra });
  // Zeitpunkt in einigen Tagen (volle Stunde, UTC) für Countdowns in Vorlagen
  const soon = (days) => { const d = new Date(Date.now() + days * 864e5); d.setUTCMinutes(0, 0, 0); return d.toISOString(); };

  const DESIGNS = [
    {
      key: "klassisch", for: ["general", "business", "student"], pair: "klar", name: "Klassisch", desc: "Karte neben dem Namen, darunter alles Wichtige. Seriös und klar.",
      theme: { preset: "xyntal" },
      build: () => [
        sec("hero", { variant: "split", props: { facts: true, cta: true } }),
        sec("about", { variant: "prose" }),
        sec("duo", { variant: "tiles" }),
        sec("skills", { variant: "chips" }),
        sec("links", { variant: "list" }),
        sec("cta", { variant: "banner", bg: "soft", align: "center" }),
      ],
    },
    {
      key: "creator", for: ["creator", "designer"], pair: "kraeftig", name: "Creator", desc: "Großer animierter Einstieg mit Leucht-Flecken, Social Links und Kontakt-Knopf.",
      theme: { preset: "creative", motion: "lively" },
      build: (th, info, tr) => [
        sec("canvas", { pad: "s", props: { page: { w: W, h: 560, bg: { color: th.bg }, ov: ["grain"], items: [
          { type: "shape", kind: "circle", x: -90, y: -70, w: 440, h: 440, bg: th.accent, bg2: th.accent2, o: 0.55, anim: { p: "float", trig: "load", d: 8, loop: true } },
          { type: "shape", kind: "circle", x: 820, y: 300, w: 300, h: 300, bg: th.accent2, bg2: th.accent, o: 0.5, anim: { p: "float", trig: "load", d: 6, dl: 1, loop: true } },
          { type: "text", text: "✨", x: 880, y: 70, w: 110, h: 110, size: 72, align: "center", anim: { p: "float", trig: "load", d: 3.5, loop: true } },
          { type: "text", text: info.first ? `${tr("Hi, ich bin")} ${info.first}` : tr("Hi, schön dass du da bist"), ...mid(920, 120, 96), size: 76, weight: 700, align: "center", color: th.text, tfx: "letters" },
          { type: "text", text: info.headline || tr("Ich baue Dinge, die Menschen gern benutzen."), ...mid(680, 232, 70), size: 22, weight: 400, align: "center", color: th.text, o: 0.85 },
          ...(info.links.length ? [{ type: "icons", ...mid(420, 330, 60), size: 22, color: th.text, bg: th.surface, radius: 999, align: "center", hover: "pop" }] : []),
          { type: "contact", text: tr("Nachricht schreiben"), ...mid(260, 420, 58), size: 17, color: th.onAccent, bg: th.accent, radius: 999, hover: "glow", anim: { p: "up", trig: "load", d: 0.8, dl: 0.6, loop: false } },
        ] } } }),
        sec("about", { variant: "lead", align: "center" }),
        sec("showcase", { variant: "grid", props: { title: tr("Projekte"), items: [{ title: tr("Mein Projekt"), text: tr("Worum es geht, was du gebaut hast und was dabei herauskam."), url: "", src: "" }] } }),
        sec("skills", { variant: "chips", align: "center" }),
        sec("links", { variant: "pills", align: "center" }),
        sec("cta", { variant: "card", bg: "soft", align: "center" }),
      ],
    },
    {
      key: "portfolio", for: ["designer", "creator", "video"], pair: "magazin", name: "Portfolio", desc: "Wie ein Magazin: Serifenschrift, große Projekte, Werdegang und Zahlen.",
      theme: { preset: "paper", width: "wide", density: "airy" },
      build: (th, info, tr) => [
        sec("hero", { variant: "intro", align: "center", props: { facts: false, cta: true } }),
        sec("showcase", { variant: "feature", props: { title: tr("Ausgewählte Arbeiten"), items: [{ title: tr("Mein Projekt"), text: tr("Worum es geht, was du gebaut hast und was dabei herauskam."), url: "", src: "" }] } }),
        sec("about", { variant: "prose" }),
        sec("timeline", { variant: "line", props: { title: tr("Werdegang"), items: [{ when: "2026", title: tr("Start von meinem Projekt"), text: "" }] } }),
        sec("links", { variant: "grid" }),
        sec("cta", { variant: "card", align: "center" }),
      ],
    },
    {
      key: "gruender", for: ["business", "shop"], pair: "startup", name: "Gründer", desc: "Für Startups: Kennzahlen, Biete & Suche, Meilensteine und häufige Fragen.",
      theme: { preset: "business" },
      build: (th, info, tr) => [
        sec("hero", { variant: "split", props: { facts: true, cta: true } }),
        sec("stats", { variant: "cards", bg: "surface", props: { items: [{ value: "5+", label: tr("Jahre Erfahrung") }, { value: "12", label: tr("Projekte") }, { value: "3", label: tr("Gründungen") }] } }),
        sec("duo", { variant: "columns" }),
        sec("timeline", { variant: "cards", props: { title: tr("Meilensteine"), items: [{ when: "2026", title: tr("Start von meinem Projekt"), text: "" }] } }),
        sec("faq", { props: { title: tr("Fragen & Antworten"), items: [{ q: tr("Wofür kann man dich anfragen?"), a: "" }] } }),
        sec("cta", { variant: "banner", bg: "accent", align: "center" }),
      ],
    },
    {
      key: "neon", for: ["creator", "dev"], pair: "kraeftig", name: "Neon", desc: "Nachthimmel mit Aurora, schimmerndem Namen, Leuchtringen und Neon-Links.",
      theme: { preset: "space", motion: "lively" },
      build: (th, info, tr) => [
        sec("canvas", { pad: "s", props: { page: { w: W, h: 600, bg: { color: th.bg }, ov: ["aurora", "stars"], items: [
          { type: "shape", kind: "circle", x: 640, y: 70, w: 420, h: 420, bg: th.accent, bg2: th.accent2, o: 0.22, anim: { p: "pulse", trig: "load", d: 4, loop: true } },
          { type: "shape", kind: "circle", x: 560, y: 470, w: 80, h: 80, bg: th.accent2, o: 0.25, bw: 2, bc: th.accent2, anim: { p: "float", trig: "load", d: 5, loop: true } },
          { type: "text", text: tr("● Offen für Projekte"), x: 80, y: 140, w: 240, h: 42, size: 15, weight: 700, align: "center", color: th.accent, bg: th.soft, radius: 999, anim: { p: "glow", trig: "load", d: 2.4, loop: true } },
          { type: "text", text: info.name || tr("Dein Name"), x: 80, y: 200, w: 600, h: 100, size: 76, weight: 700, color: th.text, c2: th.accent2, tfx: "shimmer" },
          { type: "text", text: info.headline || tr("Builder, Träumer, Macher."), x: 80, y: 314, w: 540, h: 60, size: 21, weight: 400, color: th.text, o: 0.8 },
          ...(info.links.length ? [{ type: "icons", x: 80, y: 400, w: 380, h: 64, size: 22, color: th.text, bg: th.surface, radius: 999, align: "left", hover: "neon" }] : []),
          { type: "block", kind: "card", x: 690, y: 40, w: 330, h: 300, hover: "tilt" },
        ] } } }),
        sec("about", { variant: "lead" }),
        sec("duo", { variant: "tiles" }),
        sec("skills", { variant: "chips" }),
        sec("links", { variant: "grid" }),
        sec("cta", { variant: "banner", bg: "soft", align: "center" }),
      ],
    },
    {
      key: "minimal", for: ["general", "dev", "student"], pair: "modern", name: "Minimal", desc: "Schwarz-weiß, schmal und ohne Ablenkung. Nur Text, Links und ein Knopf.",
      theme: { preset: "minimal", width: "narrow", density: "airy" },
      build: () => [
        sec("hero", { variant: "intro", props: { facts: false, cta: false } }),
        sec("about", { variant: "prose" }),
        sec("links", { variant: "list" }),
        sec("spacer", { variant: "line" }),
        sec("cta", { variant: "card" }),
      ],
    },
    {
      key: "linkinbio", for: ["creator", "general", "shop"], pair: "startup", name: "Link in Bio", desc: "Eine schmale Spalte für Instagram & Co.: Karte, Links, Skills, fertig.",
      theme: { preset: "midnight", width: "narrow", radius: "round", density: "compact" },
      build: () => [
        sec("hero", { variant: "center", align: "center", props: { facts: false, cta: false } }),
        sec("links", { variant: "list" }),
        sec("skills", { variant: "chips", align: "center" }),
        sec("cta", { variant: "banner", bg: "soft", align: "center" }),
      ],
    },
    {
      key: "natur", for: ["general", "student"], pair: "plakat", name: "Natur", desc: "Grüne, weiche Töne, großer Text und viel Luft. Warm und persönlich.",
      theme: { preset: "nature", density: "airy" },
      build: (th, info, tr) => [
        sec("hero", { variant: "center", align: "center", props: { facts: true, cta: true } }),
        sec("about", { variant: "lead" }),
        sec("duo", { variant: "columns", bg: "surface" }),
        sec("skills", { variant: "columns" }),
        sec("faq", { props: { title: tr("Fragen & Antworten"), items: [{ q: tr("Wofür kann man dich anfragen?"), a: "" }] } }),
        sec("cta", { variant: "banner", bg: "soft", align: "center" }),
      ],
    },
    {
      key: "tech", for: ["dev"], pair: "code", name: "Tech", desc: "Raster, Netz und Terminal-Schrift. Für Entwickler und Krypto-Leute.",
      theme: { preset: "crypto" },
      build: (th, info, tr) => [
        sec("canvas", { pad: "s", props: { page: { w: W, h: 420, bg: { color: th.bg }, ov: ["grid", "network"], items: [
          { type: "text", text: `> ${info.handle || "builder"}_`, x: 80, y: 90, w: 700, h: 80, size: 60, weight: 700, font: "mono", color: th.accent, tfx: "letters" },
          { type: "text", text: info.headline || tr("Code, Produkte und gute Ideen."), x: 80, y: 190, w: 640, h: 60, size: 22, weight: 400, font: "mono", color: th.text, o: 0.85 },
          { type: "shape", kind: "rect", x: 820, y: 80, w: 180, h: 180, radius: 24, bg: th.accent, bg2: th.accent2, o: 0.5, rot: 12, anim: { p: "float", trig: "load", d: 5, loop: true } },
          { type: "shape", kind: "line", x: 80, y: 290, w: 280, h: 16, bg: th.accent2 },
          ...(info.links.length ? [{ type: "icons", x: 80, y: 320, w: 380, h: 56, size: 20, color: th.text, bg: th.surface, radius: 12, align: "left", hover: "glitch" }] : []),
        ] } } }),
        sec("hero", { variant: "split", props: { facts: true, cta: true } }),
        sec("stats", { variant: "row", props: { items: [{ value: "5+", label: tr("Jahre Erfahrung") }, { value: "12", label: tr("Projekte") }, { value: "3", label: tr("Gründungen") }] } }),
        sec("skills", { variant: "chips" }),
        sec("links", { variant: "grid" }),
        sec("cta", { variant: "banner", bg: "soft", align: "center" }),
      ],
    },
    // ---- Für jede Richtung ----
    {
      key: "agentur", for: ["business"], pair: "startup", name: "Agentur", desc: "Für Unternehmer: Kunden-Laufband, Team, Stimmen, Pakete und Termin buchen.",
      theme: { preset: "business", width: "wide" },
      build: () => [
        sec("hero", { variant: "split", props: { facts: false, cta: true } }),
        sec("logos", { variant: "marquee", align: "center", pad: "s" }),
        sec("stats", { variant: "cards", props: { items: [{ value: "120+", label: "Projekte" }, { value: "4,9★", label: "Bewertung" }, { value: "8", label: "Leute im Team" }] } }),
        sec("pricing", { variant: "cards", align: "center" }),
        sec("team", { variant: "grid", bg: "surface" }),
        sec("voices", { variant: "cards" }),
        sec("booking", { variant: "split" }),
        sec("faq", { props: { title: "Fragen & Antworten", items: [{ q: "Wofür kann man dich anfragen?", a: "" }] } }),
      ],
    },
    {
      key: "shop", for: ["shop"], pair: "plakat", name: "Shop", desc: "E-Commerce: Produkte mit Preisen, Sale-Countdown, Bewertungen.",
      theme: { preset: "creative", radius: "round" },
      build: (th) => [
        sec("hero", { variant: "center", align: "center", props: { facts: false, cta: false } }),
        sec("timer", { variant: "bar", align: "center", bg: "soft", pad: "s", props: { title: "Sale endet in", until: soon(5), done: "Der Sale ist vorbei – danke!" } }),
        sec("products", { variant: "spotlight" }),
        sec("voices", { variant: "cards", align: "center" }),
        sec("links", { variant: "pills", align: "center" }),
        sec("faq", { props: { title: "Versand & Rückgabe", items: [{ q: "Wie schnell wird geliefert?", a: "" }] } }),
      ],
    },
    {
      key: "devfolio", for: ["dev"], pair: "code", name: "Developer", desc: "Terminal, Tech-Stack, GitHub-Projekte und Werdegang.",
      theme: { preset: "crypto", width: "normal" },
      build: () => [
        sec("terminal", { variant: "mac", pad: "l" }),
        sec("hero", { variant: "split", props: { facts: true, cta: true } }),
        sec("stack", { variant: "chips" }),
        sec("repos", { variant: "grid" }),
        sec("timeline", { variant: "line", props: { title: "Werdegang", items: [{ when: "2026", title: "Start von meinem Projekt", text: "" }] } }),
        sec("links", { variant: "grid" }),
        sec("cta", { variant: "banner", bg: "soft", align: "center" }),
      ],
    },
    {
      key: "studio", for: ["designer"], pair: "magazin", name: "Studio", desc: "Für Designer: Mosaik-Galerie, ausgewählte Arbeiten, Kunden, Stimmen.",
      theme: { preset: "paper", width: "wide", density: "airy" },
      build: () => [
        sec("hero", { variant: "intro", props: { facts: false, cta: true } }),
        sec("gallery", { variant: "mosaic" }),
        sec("showcase", { variant: "feature", props: { title: "Ausgewählte Arbeiten", items: [{ title: "Mein Projekt", text: "Worum es geht, was du gebaut hast und was dabei herauskam.", url: "", src: "" }] } }),
        sec("logos", { variant: "grid", align: "center" }),
        sec("voices", { variant: "big", align: "center" }),
        sec("cta", { variant: "card", align: "center" }),
      ],
    },
    {
      key: "showreel", for: ["video"], pair: "kraeftig", name: "Showreel", desc: "Video-Editor: Showreel im Kino-Look, Filmstreifen, Kunden, Termin.",
      theme: { preset: "space", width: "wide" },
      build: () => [
        sec("hero", { variant: "intro", align: "center", props: { facts: false, cta: true } }),
        sec("embed", { variant: "cinema", props: { title: "Showreel" } }),
        sec("gallery", { variant: "row" }),
        sec("logos", { variant: "marquee", align: "center" }),
        sec("stack", { variant: "chips", align: "center", props: { title: "Tools", items: [{ name: "Premiere Pro", note: "" }, { name: "After Effects", note: "" }, { name: "DaVinci Resolve", note: "" }] } }),
        sec("booking", { variant: "card" }),
      ],
    },
    {
      key: "lebenslauf", for: ["student"], pair: "klar", name: "Lebenslauf", desc: "Für Studierende: Ausbildung, Können, Projekte und Kontakt.",
      theme: { preset: "midnight", width: "narrow" },
      build: () => [
        sec("hero", { variant: "split", props: { facts: true, cta: true } }),
        sec("about", { variant: "prose" }),
        sec("timeline", { variant: "cards", props: { title: "Ausbildung", items: [{ when: "2024 – heute", title: "Studium", text: "Fach, Hochschule, Schwerpunkt" }] } }),
        sec("bars", { variant: "bars" }),
        sec("showcase", { variant: "list", props: { title: "Projekte", items: [{ title: "Mein Projekt", text: "Worum es geht, was du gebaut hast und was dabei herauskam.", url: "", src: "" }] } }),
        sec("stack", { variant: "chips", props: { title: "Tools", items: [{ name: "Python", note: "" }, { name: "Figma", note: "" }, { name: "Notion", note: "" }] } }),
        sec("cta", { variant: "card", align: "center" }),
      ],
    },
    {
      key: "launch", for: ["creator", "business", "dev", "shop"], pair: "startup", name: "Launch", desc: "Großer Countdown bis zum Start, darunter was kommt und Warteliste.",
      theme: { preset: "midnight", motion: "lively" },
      build: () => [
        sec("hero", { variant: "intro", align: "center", props: { facts: false, cta: false } }),
        sec("timer", { variant: "big", align: "center", pad: "l", props: { title: "Launch in", until: soon(14), done: "Wir sind live!" } }),
        sec("text", { variant: "lead", align: "center", props: { title: "Was kommt", text: "Ein Satz, der neugierig macht." } }),
        sec("links", { variant: "pills", align: "center" }),
        sec("cta", { variant: "card", align: "center" }),
      ],
    },
    // ---- Premium (Gestaltungspaket) ----
    {
      key: "gold", pack: true, for: ["business", "shop", "general"], pair: "buch", name: "Gold", desc: "Schwarz und Gold, Serifen, Lichtstrahlen. Für Marken mit Anspruch.",
      theme: { preset: "luxe", fx: "beams", width: "wide", density: "airy" },
      build: () => [
        sec("hero", { variant: "intro", align: "center", pad: "l", props: { kicker: "— Est. 2026 —", facts: false, cta: true } }),
        sec("logos", { variant: "marquee", align: "center", pad: "s" }),
        sec("products", { variant: "spotlight" }),
        sec("pricing", { variant: "cards", align: "center" }),
        sec("voices", { variant: "big", align: "center" }),
        sec("booking", { variant: "split" }),
      ],
    },
    {
      key: "aurora", pack: true, for: ["creator", "dev", "general"], pair: "kraeftig", name: "Aurora", desc: "Wandernde Nordlichter, Glas-Flächen, Countdown und Tech-Stack.",
      theme: { preset: "aurora", fx: "aurora", motion: "lively" },
      build: (th, info) => [
        sec("hero", { variant: "center", align: "center", pad: "l", props: { facts: false, cta: true } }),
        sec("stats", { variant: "cards", props: { items: [{ value: "10k", label: "Follower" }, { value: "50+", label: "Projekte" }, { value: "24/7", label: "Ideen" }] } }),
        sec("timer", { variant: "cards", align: "center", props: { title: "Nächster Drop in", until: soon(9), done: "Jetzt verfügbar!" } }),
        sec("stack", { variant: "grid" }),
        sec("showcase", { variant: "grid", props: { title: "Projekte", items: [{ title: "Mein Projekt", text: "Worum es geht, was du gebaut hast und was dabei herauskam.", url: "", src: "" }] } }),
        sec("voices", { variant: "cards", align: "center" }),
        sec("links", { variant: "grid" }),
      ],
    },
    {
      key: "holo", pack: true, for: ["designer", "creator", "shop"], pair: "plakat", name: "Holo", desc: "Hell, schillernde Ränder und weicher Farbverlauf. Für Kreative.",
      theme: { preset: "holo", fx: "mesh", width: "wide" },
      build: () => [
        sec("hero", { variant: "intro", align: "center", pad: "l", props: { facts: false, cta: true } }),
        sec("gallery", { variant: "mosaic" }),
        sec("showcase", { variant: "feature", props: { title: "Ausgewählte Arbeiten", items: [{ title: "Mein Projekt", text: "Worum es geht, was du gebaut hast und was dabei herauskam.", url: "", src: "" }] } }),
        sec("pricing", { variant: "cards", align: "center" }),
        sec("voices", { variant: "cards" }),
        sec("cta", { variant: "card", align: "center" }),
      ],
    },
    {
      key: "noir", pack: true, for: ["video", "creator"], pair: "kraeftig", name: "Noir", desc: "Plakat-Typo, Lichtkegel unter der Maus, Showreel im Kino-Format.",
      theme: { preset: "noir", fx: "spotlight", width: "wide" },
      build: () => [
        sec("hero", { variant: "intro", pad: "l", props: { facts: false, cta: true } }),
        sec("embed", { variant: "cinema", props: { title: "Showreel" } }),
        sec("gallery", { variant: "row" }),
        sec("logos", { variant: "marquee", pad: "s" }),
        sec("voices", { variant: "big" }),
        sec("booking", { variant: "card" }),
      ],
    },
    {
      key: "synth", pack: true, for: ["dev", "creator"], pair: "code", name: "Synthwave", desc: "Leuchtendes 3D-Raster, Terminal und Neon-Repos.",
      theme: { preset: "space", fx: "grid", motion: "lively" },
      build: () => [
        sec("terminal", { variant: "mac", align: "center", pad: "l" }),
        sec("hero", { variant: "center", align: "center", props: { facts: false, cta: true } }),
        sec("repos", { variant: "grid" }),
        sec("bars", { variant: "rings", align: "center" }),
        sec("links", { variant: "grid" }),
        sec("cta", { variant: "banner", bg: "soft", align: "center" }),
      ],
    },
  ];

  // Richtungen: passende Vorlagen und Widgets zuerst
  const PERSONAS = [
    { key: "general", label: "Allgemein", icon: "✦", types: ["about", "links", "skills", "text", "buttons", "faq", "cta"] },
    { key: "creator", label: "Creator", icon: "✨", types: ["canvas", "gallery", "embed", "timer", "stats", "links", "buttons", "voices"] },
    { key: "business", label: "Unternehmer", icon: "◆", types: ["stats", "team", "logos", "pricing", "booking", "voices", "faq"] },
    { key: "shop", label: "E-Commerce", icon: "🛍", types: ["products", "timer", "voices", "pricing", "buttons", "faq", "logos"] },
    { key: "dev", label: "Developer", icon: "⌘", types: ["terminal", "stack", "repos", "timeline", "bars", "buttons", "code"] },
    { key: "designer", label: "Designer", icon: "◐", types: ["gallery", "showcase", "logos", "voices", "pricing", "canvas"] },
    { key: "video", label: "Video-Editor", icon: "▶", types: ["embed", "gallery", "logos", "stack", "booking", "voices"] },
    { key: "student", label: "Student", icon: "🎓", types: ["timeline", "bars", "showcase", "stack", "skills", "cta"] },
  ];

  // Abschnitte mit eigenem Inhalt der Person: beim Wechsel des Designs bleiben sie erhalten
  const CARRY = ["text", "buttons", "showcase", "timeline", "stats", "faq", "embed", "code", "gallery", "voices", "logos", "now", "motto", "club",
    "products", "pricing", "booking", "team", "stack", "repos", "terminal", "bars", "timer"];
  const newId = () => `e${Math.random().toString(36).slice(2, 9)}`;
  const blank = { bg: "", surface: "", text: "", accent: "", accent2: "", soft: "", onAccent: "" }, nobody = { name: "", first: "", handle: "", headline: "", links: [] };
  let sigSet = null;
  const sig = (K, x) => { const n = K.normalize({ v: 2, sections: [{ ...x, id: "x0000000" }] }).sections[0]; if (!n) return ""; const pr = { ...n.props }; delete pr.until; return `${n.type}:${JSON.stringify(pr)}`; };
  const sampleSigs = (K) => sigSet || (sigSet = new Set([
    ...DESIGNS.flatMap((d) => d.build(blank, nobody, (x) => x)).filter((x) => CARRY.includes(x.type)).map((x) => sig(K, { ...x, props: { ...K.section(x.type).props, ...x.props } })),
    ...CARRY.map((type) => sig(K, K.section(type))),
  ]));

  // Beispieltexte übersetzen (Links, Bilder, Code und Zeitpunkte bleiben)
  const loc = (o, tr) => (Array.isArray(o) ? o.map((x) => loc(x, tr)) : o && typeof o === "object"
    ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" && !["url", "src", "html", "action", "until", "eid", "provider"].includes(k) ? tr(v) : loc(v, tr)])) : o);

  // Steckt in einem Abschnitt nur der Beispielinhalt (Vorgabe aus Vorlage oder Bibliothek)? tr: optional die Übersetzung,
  // dann zählen auch übersetzte Vorgaben (Bibliothek fügt sie in der Sprache der Seite ein) als Beispiel
  function isSample(s, K, tr) {
    const def = K.section(s.type), p = s.props || {};
    if (s.type === "text") return !String(p.text || "").trim();
    if (s.type === "embed") return !p.provider;
    if (s.type === "code") return !p.html || p.html === def.props.html;
    // Neue Abschnitte ohne Beispielinhalt: leer = Beispiel; der Xyntal-Club hat keinen eigenen Text und bleibt immer
    if (s.type === "now") return !String(p.title || "").trim() && !String(p.text || "").trim();
    if (s.type === "motto") return !String(p.text || "").trim();
    if (s.type === "club") return false;
    if (s.type === "timer" && !p.until) return true;
    const items = JSON.stringify(K.normalize({ v: 2, sections: [{ ...s, id: "x0000000" }] }).sections[0]?.props.items || []);
    if (items === "[]" || items === JSON.stringify(def.props.items || [])) return true;
    // Gleiche Inhalte wie eine Vorlage oder die Vorgabe der Bibliothek (Datum des Countdowns zählt nicht)
    const known = sampleSigs(K);
    if (known.has(sig(K, s)) || known.has(sig(K, { ...s, props: { ...p, title: def.props.title } }))) return true;
    if (!tr) return false;
    return items === JSON.stringify(loc(def.props.items || [], tr));
  }

  // Seite aus einem Design bauen. current: bisherige Seite (für eigene Inhalte), th: vollständiges Theme des Designs,
  // tr: optional die Übersetzung der Beispieltexte (Sprache der Seite)
  function build(key, current, th, info, K, tr) {
    const d = DESIGNS.find((x) => x.key === key);
    if (!d) return null;
    const tpl = d.build(th, info, typeof tr === "function" ? tr : (x) => x).map((s) => {
      if (s.type === "canvas") s.props.page.items.forEach((it) => { it.id = newId(); });
      // Felder, die das Design nicht setzt, mit den Beispielwerten der Bibliothek füllen
      // (Beispieltexte in der Sprache der Seite)
      else s.props = typeof tr === "function" ? loc({ ...K.section(s.type).props, ...s.props }, tr) : { ...K.section(s.type).props, ...s.props };
      return s;
    });
    // Nur echte eigene Inhalte mitnehmen, keine Beispiel-Einträge aus Vorlagen oder der Bibliothek
    const sample = (s) => isSample(s, K);
    const mine = ((current && current.sections) || []).filter((s) => CARRY.includes(s.type) && !sample(s));
    const theirCanvas = ((current && current.sections) || []).find((s) => s.type === "canvas" && s.props.page && s.props.page.items && s.props.page.items.length);
    const out = tpl.map((s) => {
      const i = mine.findIndex((m) => m.type === s.type);
      if (i < 0) return s;
      // Eigener Inhalt, Aussehen aus dem Design
      const m = mine.splice(i, 1)[0];
      return { ...m, variant: s.variant || m.variant, bg: s.bg || "none", pad: s.pad || "m", align: s.align || "left" };
    });
    // Restliche eigene Abschnitte vor den Aufruf am Ende
    const ctaAt = out.map((s) => s.type).lastIndexOf("cta");
    out.splice(ctaAt >= 0 ? ctaAt : out.length, 0, ...mine);
    // Eigene freie Fläche bleibt, wenn das Design keine hat (sonst ersetzt das Design sie; Rückgängig geht)
    if (theirCanvas && !out.some((s) => s.type === "canvas")) {
      const hero = out.findIndex((s) => s.type === "hero");
      out.splice(hero + 1, 0, theirCanvas);
    }
    // Schriftpaar des Designs (profile-kit.js FONT_PAIRS): Überschrift und Text
    const pair = K.FONT_PAIRS && K.FONT_PAIRS[d.pair];
    const fonts = pair ? { font: pair.text, fontHead: pair.head } : {};
    return K.normalize({ v: 2, theme: { ...d.theme, ...fonts }, sections: out, css: (current && current.css) || "" });
  }

  window.XyntalProfileDesigns = { DESIGNS, PERSONAS, build, isSample, hasOwnCanvas: (key) => { const d = DESIGNS.find((x) => x.key === key); return !!(d && d.build({ bg: "", surface: "", text: "", accent: "", accent2: "", soft: "", onAccent: "" }, { name: "", first: "", handle: "", headline: "", links: [] }, (x) => x).some((s) => s.type === "canvas")); } };
})();
