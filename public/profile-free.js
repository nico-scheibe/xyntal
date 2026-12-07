// Freie Fläche im Baukasten (profile-builder.js): Elemente-Leiste, Verschieben und Skalieren direkt in der Vorschau.
// Die Fläche ist der Abschnitt „canvas“ der Seite (Version 2); ihr Inhalt ist eine freie Seite (Version 1) aus
// page-canvas.js und wird in der Datenbank mit page_check_v1 geprüft. Hier kommt nichts Neues ins Datenformat:
// Text, Bild, Knopf, Formen, Link-Symbole, Video, Countdown, Zähler, Profil-Bausteine, Animationen und Hover.
// Eine freie Fläche pro Seite (so verlangen es page_check und der App-Baukasten).
(() => {
  const C = () => window.XyntalPageCanvas;
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    heading: svg('<path d="M6 4v16M18 4v16M6 12h12"/>'),
    text: svg('<path d="M4 6h16M4 10h16M4 14h10M4 18h12"/>'),
    image: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>'),
    button: svg('<rect x="3" y="7" width="18" height="10" rx="5"/><path d="M9 12h6"/>'),
    contact: svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
    icons: svg('<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="m8.6 10.6 6.8-3.4M8.6 13.4l6.8 3.4"/>'),
    link: svg('<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>'),
    rect: svg('<rect x="4" y="6" width="16" height="12" rx="3"/>'),
    circle: svg('<circle cx="12" cy="12" r="8"/>'),
    line: svg('<path d="M4 12h16"/>'),
    blob: svg('<path d="M12 3c4 0 8 3 8 8s-3 10-8 10-8-4-8-9 4-9 8-9z"/>'),
    glass: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 15 15 7M11 17l6-6"/>'),
    sticker: svg('<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>'),
    badge: svg('<rect x="3" y="8" width="18" height="8" rx="4"/><circle cx="7.5" cy="12" r="1.2"/>'),
    quote: svg('<path d="M7 7h4v4H8c0 2 1 3 3 3v2c-3 0-5-2-5-5zM14 7h4v4h-3c0 2 1 3 3 3v2c-3 0-5-2-5-5z"/>'),
    gradient: svg('<path d="M4 18 10 6l4 8 2-4 4 8"/>'),
    shimmer: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
    letters: svg('<path d="M4 18 8 6l4 12M5.5 14h5M14 10h6M17 10v8"/>'),
    float: svg('<circle cx="12" cy="9" r="5"/><path d="M7 20h10"/>'),
    pulse: svg('<path d="M3 12h4l2-5 4 10 2-5h6"/>'),
    countdown: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>'),
    counter: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'),
    video: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>'),
    card: svg('<rect x="5" y="3" width="14" height="18" rx="2.5"/><circle cx="12" cy="9" r="2.5"/><path d="M9 15h6"/>'),
    block: svg('<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 9h8M8 13h8M8 17h5"/>'),
    trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    copy: svg('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    front: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>'),
    back: svg('<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M20 8v10a2 2 0 0 1-2 2H8"/>'),
    play: svg('<path d="m7 5 12 7-12 7z"/>'),
    left: svg('<path d="m15 18-6-6 6-6"/>'),
    lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  };
  const TYPE_LABEL = { text: "Text", image: "Bild", button: "Knopf", contact: "Nachricht-Knopf", icons: "Social Links", link: "Link", shape: "Form",
    embed: "Video & Musik", countdown: "Countdown", counter: "Aufrufe", block: "Profil-Baustein" };
  const WIDTH_NAMES = { 480: "Schmal", 1080: "Breit", 1920: "Ganze Breite" };
  const newId = () => `e${Math.random().toString(36).slice(2, 9)}`;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // ---- Elemente-Leiste ----
  // make(th, pw) liefert das neue Element; Farben kommen aus dem Theme der Seite, damit alles sofort passt.
  // need: "upload" (erst Bild hochladen), "video" (erst Adresse), "links" (Person braucht Links)
  const PALETTE = [
    { group: "Text", items: [
      { key: "heading", label: "Überschrift", make: (th) => ({ type: "text", text: "Große Überschrift", w: 560, h: 80, size: 56, weight: 700, color: th.text, font: th.serif ? "serif" : "sans" }) },
      { key: "text", label: "Text", make: (th) => ({ type: "text", text: "Schreib hier ein paar Sätze über dich, dein Projekt oder deine Idee.", w: 440, h: 96, size: 18, weight: 400, color: th.text }) },
      { key: "quote", label: "Zitat", make: (th) => ({ type: "text", text: "„Ein guter Satz über dich oder deine Idee.“", w: 460, h: 110, size: 28, weight: 400, font: "serif", align: "center", color: th.text }) },
      { key: "badge", label: "Badge", make: (th) => ({ type: "text", text: "● Offen für Projekte", w: 230, h: 44, size: 15, weight: 700, align: "center", bg: th.soft, color: th.accent, radius: 999, anim: { p: "pulse", trig: "load", d: 2, loop: true } }) },
    ] },
    { group: "Medien", items: [
      { key: "image", label: "Bild", need: "upload" },
      { key: "video", label: "Video & Musik", need: "video" },
    ] },
    { group: "Knöpfe & Social Links", items: [
      { key: "icons", label: "Social Links", need: "links", make: (th) => ({ type: "icons", w: 360, h: 60, size: 22, color: th.text, bg: th.surface, radius: 999, align: "center", hover: "lift" }) },
      { key: "button", label: "Knopf", make: (th) => ({ type: "button", text: "Mehr erfahren", w: 240, h: 56, size: 17, color: th.onAccent, bg: th.accent, radius: 999, hover: "pop" }) },
      { key: "contact", label: "Nachricht-Knopf", make: (th) => ({ type: "contact", text: "Nachricht schreiben", w: 260, h: 56, size: 17, color: th.onAccent, bg: th.accent, radius: 999, hover: "glow" }) },
      { key: "link", label: "Einzelner Link", need: "links", make: (th, pw, links) => ({ type: "link", ref: links[0].id, w: 300, h: 56, size: 16, color: th.text, bg: th.surface, radius: 14, icon: true, hover: "lift" }) },
    ] },
    { group: "Grafiken", items: [
      { key: "rect", label: "Rechteck", make: (th) => ({ type: "shape", kind: "rect", w: 260, h: 160, radius: 24, bg: th.accent }) },
      { key: "circle", label: "Kreis", make: (th) => ({ type: "shape", kind: "circle", w: 180, h: 180, bg: th.accent, bg2: th.accent2 }) },
      { key: "line", label: "Linie", make: (th) => ({ type: "shape", kind: "line", w: 360, h: 16, bg: th.text, o: 0.5 }) },
      { key: "blob", label: "Leucht-Fleck", make: (th) => ({ type: "shape", kind: "circle", w: 320, h: 320, bg: th.accent, bg2: th.accent2, o: 0.35, anim: { p: "float", trig: "load", d: 6, loop: true } }) },
      { key: "glass", label: "Glas-Fenster", make: (th) => ({ type: "text", text: "Glas-Fenster\nLiegt halbdurchsichtig über allem dahinter.", w: 340, h: 140, size: 17, weight: 400, color: th.text, bg: "#ffffff", radius: 22, glass: true }) },
      { key: "sticker", label: "Sticker", make: () => ({ type: "text", text: "🚀", w: 120, h: 120, size: 88, align: "center", anim: { p: "float", trig: "load", d: 3, loop: true } }) },
    ] },
    { group: "Animationen", items: [
      { key: "gradient", label: "Verlaufstext", make: (th) => ({ type: "text", text: "Bau was Großes", w: 620, h: 84, size: 60, weight: 700, align: "center", color: th.accent, c2: th.accent2, tfx: "gradient" }) },
      { key: "shimmer", label: "Schimmer-Titel", make: (th) => ({ type: "text", text: "Willkommen", w: 520, h: 84, size: 60, weight: 700, align: "center", color: th.text, c2: th.accent, tfx: "shimmer" }) },
      { key: "letters", label: "Buchstaben-Intro", make: (th) => ({ type: "text", text: "Schön, dass du da bist", w: 600, h: 70, size: 44, weight: 700, align: "center", color: th.text, tfx: "letters" }) },
      { key: "float", label: "Schwebend", make: (th) => ({ type: "shape", kind: "circle", w: 120, h: 120, bg: th.accent2, bg2: th.accent, anim: { p: "float", trig: "load", d: 4, loop: true } }) },
      { key: "pulse", label: "Puls-Punkt", make: (th) => ({ type: "shape", kind: "circle", w: 28, h: 28, bg: th.accent, anim: { p: "glow", trig: "load", d: 1.6, loop: true } }) },
      { key: "countdown", label: "Countdown", make: (th) => ({ type: "countdown", text: "Launch in", w: 420, h: 110, size: 34, color: th.text, bg: th.surface, radius: 20, date: soon() }) },
      { key: "counter", label: "Aufrufe", make: (th) => ({ type: "counter", text: "Aufrufe", w: 240, h: 96, size: 32, color: th.text, bg: th.surface, radius: 20 }) },
    ] },
    { group: "Aus deinem Profil", items: [
      { key: "b-card", label: "Karte", block: "card" }, { key: "b-head", label: "Steckbrief", block: "head" }, { key: "b-about", label: "Über mich", block: "about" },
      { key: "b-offer", label: "Ich biete", block: "offer" }, { key: "b-seek", label: "Ich suche", block: "seek" }, { key: "b-skills", label: "Skills", block: "skills" },
    ] },
  ];
  const PAL = {}; PALETTE.forEach((g) => g.items.forEach((it) => { PAL[it.key] = it; }));
  const iconOf = (it) => ICON[it.key] || (it.block === "card" ? ICON.card : it.block ? ICON.block : ICON.rect);
  function soon() { const d = new Date(Date.now() + 14 * 864e5); d.setMinutes(0); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T18:00`; }

  function create(api) {
    const { t, esc } = api;
    let sel = null, videoOpen = false, moved = null;
    const cv = () => api.canvas();
    const cp = () => (cv() ? cv().props.page : null);
    const item = (id = sel) => (cp() && id ? cp().items.find((x) => x.id === id) : null);
    const limit = () => (api.paid() ? 100 : 40);
    const editable = () => api.device() !== "phone";

    // ---- Seitenleiste: Leiste oder Eigenschaften ----
    function panelHtml() {
      const it = item();
      if (!it && sel) sel = null;
      return it ? itemHtml(it) : paletteHtml();
    }
    function tile(p) {
      const links = api.links();
      const blocks = api.blocks();
      let off = "", why = "";
      if (p.need === "links" && !links.length) { off = "disabled"; why = "Lege zuerst Links unter „Meine Karte“ an."; }
      if (p.block && (!blocks[p.block] || (cp() && cp().items.some((x) => x.type === "block" && x.kind === p.block)))) { off = "disabled"; why = blocks[p.block] ? "Schon auf der Fläche." : "Im Profil noch leer."; }
      if (cp() && cp().items.length >= limit()) off = "disabled";
      const inner = `<span class="xb-el-ico" aria-hidden="true">${iconOf(p)}</span><span>${esc(t(p.label))}</span>`;
      if (p.need === "upload") return `<label class="xb-el" draggable="false" ${off ? 'aria-disabled="true"' : 'tabindex="0"'} title="${esc(t("Bild hochladen und einfügen"))}">${inner}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-el-upload hidden ${off}></label>`;
      return `<button type="button" class="xb-el" data-el="${p.key}" draggable="${off ? "false" : "true"}" ${off}${why ? ` title="${esc(t(why))}"` : ""}>${inner}</button>`;
    }
    function paletteHtml() {
      const page = cp();
      const groups = PALETTE.map((g) => `<h3 class="xb-h">${esc(t(g.group))}</h3><div class="xb-els">${g.items.map(tile).join("")}</div>
        ${g.group === "Medien" && videoOpen ? videoForm() : ""}`).join("");
      return `<div class="xb-pad">
          <p class="xb-hint">${esc(t("Klick ein Element an oder zieh es in die Vorschau. Dort kannst du es frei verschieben und an den Ecken größer oder kleiner ziehen."))}</p>
          ${editable() ? "" : `<p class="xb-note">${esc(t("In der Handy-Ansicht stehen die Elemente untereinander. Verschieben und Skalieren geht in der Desktop-Ansicht."))}</p>`}
          ${page ? `<p class="xb-count">${page.items.length} / ${limit()} ${esc(t("Elemente"))}</p>` : ""}
          ${groups}
          ${page ? areaHtml(page) : `<p class="xb-hint xb-el-first">${esc(t("Mit dem ersten Element entsteht eine freie Fläche auf deiner Seite. Wo sie steht, legst du unter „Abschnitte“ fest."))}</p>`}
        </div>`;
    }
    function videoForm() {
      return `<div class="xb-el-video" data-video-box>
          <input type="url" data-video-url placeholder="${esc(t("Adresse von YouTube, Vimeo oder Spotify"))}">
          <label class="xb-check"><input type="checkbox" data-video-own><span>${esc(t("Das ist mein eigenes Projekt (Community-Richtlinien, Regel 8)"))}</span></label>
          <button type="button" class="xb-btn xb-small xb-primary" data-video-go disabled>${esc(t("Einfügen"))}</button>
        </div>`;
    }
    // Einstellungen der ganzen Fläche und Ebenen
    function areaHtml(p) {
      const th = api.theme();
      const same = !p.bg.color2 && p.bg.color === th.bg;
      const ov = Object.entries(C().OVERLAYS).filter(([k]) => k !== "snow");
      const layers = [...p.items].reverse().map((x) => `<li><button type="button" data-pick="${esc(x.id)}"><span class="xb-el-ico" aria-hidden="true">${layerIcon(x)}</span><span>${esc(layerName(x))}</span></button></li>`).join("");
      return `<h3 class="xb-h">${esc(t("Freie Fläche"))}</h3>
          <div class="xb-field"><span class="xb-label">${esc(t("Breite"))}</span>
            <div class="xb-seg xb-seg-wide" role="group">${C().WIDTHS.map((w) => `<button type="button" data-area-w="${w}" aria-pressed="${p.w === w}">${esc(t(WIDTH_NAMES[w]))}</button>`).join("")}</div></div>
          <div class="xb-field"><label class="xb-label" for="xb-area-h">${esc(t("Höhe"))} <output data-area-h-out>${p.h}</output></label>
            <input id="xb-area-h" type="range" min="${C().MIN_H}" max="2400" step="10" value="${p.h}" data-area-h></div>
          <div class="xb-field"><span class="xb-label">${esc(t("Hintergrund"))}</span>
            <div class="xb-seg xb-seg-wide" role="group">
              <button type="button" data-area-bg="page" aria-pressed="${same}">${esc(t("Wie die Seite"))}</button>
              <button type="button" data-area-bg="color" aria-pressed="${!same && !p.bg.color2}">${esc(t("Farbe"))}</button>
              <button type="button" data-area-bg="grad" aria-pressed="${!!p.bg.color2}">${esc(t("Verlauf"))}</button>
            </div>
            ${same ? "" : `<div class="xb-colors xb-colors-row"><label class="xb-color"><input type="color" value="${p.bg.color}" data-area-c="color"><span>${esc(t("Farbe 1"))}</span></label>
              ${p.bg.color2 ? `<label class="xb-color"><input type="color" value="${p.bg.color2}" data-area-c="color2"><span>${esc(t("Farbe 2"))}</span></label>
              <label class="xb-check"><input type="checkbox" data-area-flow ${p.bga === "flow" ? "checked" : ""}><span>${esc(t("Verlauf bewegt sich"))}</span></label>` : ""}</div>`}
          </div>
          <div class="xb-field"><span class="xb-label">${esc(t("Effekte im Hintergrund"))}</span>
            <div class="xb-chips">${ov.map(([k, v]) => `<button type="button" data-area-ov="${k}" aria-pressed="${p.ov.includes(k)}">${esc(t(v[0]))}</button>`).join("")}</div></div>
          ${p.items.length ? `<h3 class="xb-h">${esc(t("Ebenen"))}</h3><p class="xb-hint">${esc(t("Oben liegt vorne."))}</p><ol class="xb-layers">${layers}</ol>` : ""}`;
    }
    const layerIcon = (x) => (x.type === "shape" ? ICON[x.kind === "rect" ? "rect" : x.kind] : x.type === "text" ? (x.tfx ? ICON[x.tfx] || ICON.text : ICON.text) : x.type === "embed" ? ICON.video : x.type === "block" ? (x.kind === "card" ? ICON.card : ICON.block) : ICON[x.type] || ICON.rect);
    function layerName(x) {
      if (x.type === "text") return String(x.text || "").split("\n")[0].slice(0, 32) || t("Text");
      if (x.type === "button" || x.type === "contact" || x.type === "countdown" || x.type === "counter") return `${t(TYPE_LABEL[x.type])}: ${String(x.text || "").slice(0, 24)}`;
      if (x.type === "block") return `${t("Profil")}: ${t(C().BLOCKS[x.kind][0])}`;
      if (x.type === "link") { const l = api.links().find((y) => y.id === x.ref); return `${t("Link")}: ${l ? l.title : "–"}`; }
      if (x.type === "shape") return t({ rect: "Rechteck", circle: "Kreis", line: "Linie" }[x.kind]);
      return t(TYPE_LABEL[x.type] || x.type);
    }

    // ---- Eigenschaften eines Elements ----
    const fid = (k) => `xb-e-${k}`;
    const num = (k, label, v, min, max, step = 1) => `<label class="xb-num"><span>${esc(t(label))}</span><input type="number" id="${fid(k)}" min="${min}" max="${max}" step="${step}" value="${v}" data-en="${k}"></label>`;
    const range = (k, label, v, min, max, step = 1, unit = "") => `<div class="xb-field"><label class="xb-label" for="${fid(k)}">${esc(t(label))} <output>${v}${unit}</output></label><input type="range" id="${fid(k)}" min="${min}" max="${max}" step="${step}" value="${v}" data-en="${k}" data-unit="${unit}"></div>`;
    const color = (k, label, v) => `<label class="xb-color"><input type="color" value="${v || "#000000"}" data-ec="${k}"><span>${esc(t(label))}</span></label>`;
    const toggle = (k, label, v) => `<label class="xb-check"><input type="checkbox" data-et="${k}" ${v ? "checked" : ""}><span>${esc(t(label))}</span></label>`;
    const seg = (k, map, v) => `<div class="xb-seg xb-seg-wide" role="group">${Object.entries(map).map(([a, b]) => `<button type="button" data-es="${k}" data-v="${a}" aria-pressed="${String(a) === String(v)}">${esc(t(b))}</button>`).join("")}</div>`;
    const text = (k, label, v, max, area) => `<div class="xb-field"><label class="xb-label" for="${fid(k)}">${esc(t(label))}</label>${area
      ? `<textarea id="${fid(k)}" rows="3" maxlength="${max}" data-ex="${k}">${esc(v)}</textarea>`
      : `<input id="${fid(k)}" type="text" maxlength="${max}" value="${esc(v)}" data-ex="${k}">`}</div>`;
    const MAXTEXT = { text: 1000, button: 80, contact: 80, countdown: 60, counter: 40 };

    function contentHtml(it) {
      const out = [];
      if (it.type === "text") {
        out.push(text("text", "Text", it.text, 1000, true));
        out.push(`<div class="xb-field"><span class="xb-label">${esc(t("Schrift"))}</span>${seg("font", { sans: "Sans", serif: "Serif", mono: "Mono" }, it.font)}</div>`);
        out.push(seg("weight", { 400: "Normal", 700: "Fett" }, it.weight));
        out.push(`<div class="xb-field"><span class="xb-label">${esc(t("Ausrichtung"))}</span>${seg("align", { left: "Links", center: "Mitte", right: "Rechts" }, it.align)}</div>`);
        out.push(range("size", "Schriftgröße", it.size, 8, 160));
        out.push(`<div class="xb-colors xb-colors-row">${color("color", it.tfx === "gradient" || it.tfx === "shimmer" ? "Farbe 1" : "Farbe", it.color)}${it.tfx === "gradient" || it.tfx === "shimmer" ? color("c2", "Farbe 2", it.c2) : ""}</div>`);
        out.push(`<div class="xb-field"><span class="xb-label">${esc(t("Text-Effekt"))}</span>${seg("tfx", { "": "Keiner", ...C().TEXT_FX }, it.tfx)}</div>`);
        out.push(bgHtml(it));
      } else if (it.type === "button" || it.type === "contact" || it.type === "countdown" || it.type === "counter") {
        out.push(text("text", it.type === "countdown" ? "Beschriftung" : it.type === "counter" ? "Beschriftung" : "Text auf dem Knopf", it.text, MAXTEXT[it.type]));
        if (it.type === "button") out.push(`<div class="xb-field"><label class="xb-label" for="${fid("url")}">${esc(t("Link"))}</label><input id="${fid("url")}" type="url" placeholder="https://" maxlength="500" value="${esc(it.url)}" data-ex="url"></div>`);
        if (it.type === "countdown") out.push(`<div class="xb-field"><label class="xb-label" for="${fid("date")}">${esc(t("Bis wann"))}</label><input id="${fid("date")}" type="datetime-local" value="${esc(it.date)}" data-ex="date"></div>`);
        out.push(range("size", "Schriftgröße", it.size, 8, 160));
        out.push(`<div class="xb-colors xb-colors-row">${color("color", "Schrift", it.color)}${color("bg", "Fläche", it.bg)}</div>`);
        if (it.type !== "countdown" && it.type !== "counter") out.push(toggle("glass", "Glas-Effekt", it.glass));
      } else if (it.type === "icons" || it.type === "link") {
        if (it.type === "link") out.push(`<div class="xb-field"><label class="xb-label" for="${fid("ref")}">${esc(t("Welcher Link"))}</label><select id="${fid("ref")}" data-ex="ref">${api.links().map((l) => `<option value="${esc(l.id)}"${l.id === it.ref ? " selected" : ""}>${esc(l.title)}</option>`).join("")}</select></div>`);
        else out.push(`<p class="xb-hint">${esc(t("Zeigt alle aktiven Links von deiner Karte als Symbole. Links änderst du unter „Meine Karte“."))}</p>`);
        if (it.type === "icons") out.push(`<div class="xb-field"><span class="xb-label">${esc(t("Ausrichtung"))}</span>${seg("align", { left: "Links", center: "Mitte", right: "Rechts" }, it.align)}</div>`);
        else out.push(toggle("icon", "Symbol zeigen", it.icon));
        out.push(range("size", it.type === "icons" ? "Größe der Symbole" : "Schriftgröße", it.size, 8, 80));
        out.push(`<div class="xb-colors xb-colors-row">${color("color", "Symbol / Schrift", it.color)}${color("bg", "Fläche", it.bg)}</div>`);
      } else if (it.type === "shape") {
        out.push(`<div class="xb-field"><span class="xb-label">${esc(t("Form"))}</span>${seg("kind", { rect: "Rechteck", circle: "Kreis", line: "Linie" }, it.kind)}</div>`);
        out.push(`<div class="xb-colors xb-colors-row">${color("bg", "Farbe", it.bg)}${it.bg2 ? color("bg2", "Farbe 2", it.bg2) : ""}</div>`);
        out.push(toggle("grad", "Verlauf", !!it.bg2));
        out.push(toggle("glass", "Glas-Effekt", it.glass));
      } else if (it.type === "image") {
        out.push(`<div class="xb-image"><img src="${esc(C().mediaUrl(api.base(), it.src))}" alt=""><label class="xb-btn xb-small" tabindex="0">${esc(t("Ersetzen"))}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-el-replace hidden></label></div>`);
        out.push(`<div class="xb-field"><span class="xb-label">${esc(t("Anpassen"))}</span>${seg("fit", { cover: "Füllen", contain: "Ganz zeigen" }, it.fit)}</div>`);
        out.push(text("alt", "Bildbeschreibung (für Screenreader)", it.alt, 120));
      } else if (it.type === "embed") {
        out.push(`<p class="xb-hint">${esc(t("Eingebettet:"))} ${esc({ youtube: "YouTube", vimeo: "Vimeo", spotify: "Spotify" }[it.provider])}</p>`);
        out.push(toggle("own", "Das ist mein eigenes Projekt (Community-Richtlinien, Regel 8)", it.own));
      } else if (it.type === "block") {
        out.push(`<p class="xb-hint">${esc(t("Inhalt kommt aus deinem Profil. Breite ziehen skaliert den Baustein."))}</p>`);
      }
      return out.join("");
    }
    function bgHtml(it) {
      return `<div class="xb-field"><span class="xb-label">${esc(t("Fläche hinter dem Text"))}</span>${seg("hasbg", { "": "Keine", 1: "Farbe" }, it.bg ? 1 : "")}
        ${it.bg ? `<div class="xb-colors xb-colors-row">${color("bg", "Fläche", it.bg)}</div>${toggle("glass", "Glas-Effekt", it.glass)}` : ""}</div>`;
    }
    function itemHtml(it) {
      const P = C(), block = it.type === "block";
      const anim = it.anim || { p: "", trig: "load", d: 1.2, loop: false };
      const hovers = Object.entries(P.HOVERS).filter(([k]) => P.hoverFits(k, it.type, it.kind));
      const hasRadius = !["block", "shape"].includes(it.type) || it.kind === "rect";
      return `<div class="xb-pad">
          <button type="button" class="xb-back" data-el-back>${ICON.left}${esc(t("Alle Elemente"))}</button>
          <div class="xb-sec-head"><h2 class="xb-h2">${esc(t(it.type === "shape" ? { rect: "Rechteck", circle: "Kreis", line: "Linie" }[it.kind] : TYPE_LABEL[it.type]))}</h2>
            <button type="button" class="xb-icon" data-el-dup aria-label="${esc(t("Duplizieren"))}" title="${esc(t("Duplizieren (Strg+D)"))}" ${cp().items.length >= limit() || block ? "disabled" : ""}>${ICON.copy}</button>
            <button type="button" class="xb-icon xb-danger" data-el-del aria-label="${esc(t("Löschen"))}" title="${esc(t("Löschen (Entf)"))}">${ICON.trash}</button></div>
          ${contentHtml(it)}
          <h3 class="xb-h">${esc(t("Größe & Lage"))}</h3>
          <div class="xb-4">${num("x", "X", it.x, -1920, 3840)}${num("y", "Y", it.y, -4000, 4000)}${num("w", "Breite", it.w, 16, 3840)}${block ? "" : num("h", "Höhe", it.h, 16, 4000)}</div>
          <p class="xb-hint">${esc(t("Tipp: Pfeiltasten verschieben, mit Umschalt in größeren Schritten. Ecken mit Umschalt ziehen behält das Seitenverhältnis."))}</p>
          ${range("rot", "Drehung", it.rot, -180, 180, 1, "°")}
          ${range("o", "Deckkraft", Math.round(it.o * 100), 10, 100, 1, "%")}
          ${block ? "" : `<h3 class="xb-h">${esc(t("Rahmen & Schatten"))}</h3>
          ${hasRadius ? range("radius", "Ecken", Math.min(it.radius, 200), 0, 200) : ""}
          ${range("bw", "Rahmen", it.bw, 0, 16)}
          ${it.bw ? `<div class="xb-colors xb-colors-row">${color("bc", "Rahmenfarbe", it.bc)}</div>` : ""}
          ${toggle("sh", "Schatten", it.sh)}`}
          <h3 class="xb-h">${esc(t("Animation"))}</h3>
          <div class="xb-field"><select data-ea="p" aria-label="${esc(t("Animation"))}"><option value="">${esc(t("Keine"))}</option>${Object.entries(P.ANIMS).map(([k, v]) => `<option value="${k}"${anim.p === k ? " selected" : ""}>${esc(t(v[0]))}</option>`).join("")}</select></div>
          ${anim.p ? `<div class="xb-seg xb-seg-wide" role="group">${[["load", "Beim Laden"], ["view", "Beim Scrollen"], ["hover", "Bei Maus"]].map(([k, v]) => `<button type="button" data-ea-trig="${k}" aria-pressed="${anim.trig === k}">${esc(t(v))}</button>`).join("")}</div>
            ${range("ad", "Dauer", anim.d, 0.2, 10, 0.1, " s")}
            ${range("adl", "Verzögerung", anim.dl || 0, 0, 5, 0.1, " s")}
            <label class="xb-check"><input type="checkbox" data-ea-loop ${anim.loop ? "checked" : ""}><span>${esc(t("Endlos wiederholen"))}</span></label>
            <button type="button" class="xb-btn xb-small" data-el-play>${ICON.play}${esc(t("Abspielen"))}</button>` : ""}
          ${hovers.length ? `<h3 class="xb-h">${esc(t("Hover-Effekt"))}</h3>
          <div class="xb-field"><select data-ex="hover" aria-label="${esc(t("Hover-Effekt"))}"><option value="">${esc(t("Keiner"))}</option>${hovers.map(([k, v]) => `<option value="${k}"${it.hover === k ? " selected" : ""}>${esc(v[0])}</option>`).join("")}</select></div>` : ""}
          <h3 class="xb-h">${esc(t("Ebene"))}</h3>
          <div class="xb-2"><button type="button" class="xb-btn xb-small" data-el-z="1">${ICON.front}${esc(t("Nach vorne"))}</button><button type="button" class="xb-btn xb-small" data-el-z="-1">${ICON.back}${esc(t("Nach hinten"))}</button></div>
        </div>`;
    }

    // ---- Einfügen ----
    function place(it, at) {
      const p = cp(), pw = p.w;
      it.w = Math.min(it.w, pw - 16); if (it.type === "shape" && it.kind !== "line" && it.h > it.w && it.kind === "circle") it.h = it.w;
      if (at) { it.x = Math.round(at.x - it.w / 2); it.y = Math.round(at.y - (it.h || 80) / 2); }
      else {
        // In die Mitte des sichtbaren Teils der Fläche, leicht versetzt, wenn dort schon etwas liegt
        const vis = visibleCenter();
        let x = Math.round(pw / 2 - it.w / 2), y = Math.round((vis != null ? vis : p.h / 2) - (it.h || 80) / 2);
        while (p.items.some((o) => Math.abs(o.x - x) < 6 && Math.abs(o.y - y) < 6)) { x += 24; y += 24; }
        it.x = x; it.y = y;
      }
      it.x = Math.max(-it.w / 2, Math.min(pw - it.w / 2, it.x)); it.y = Math.max(0, it.y);
      const bottom = it.y + (it.h || 300) + 24;
      if (bottom > p.h) p.h = Math.min(C().MAX_H, Math.round(bottom));
    }
    function add(key, at, extra) {
      const def = PAL[key];
      if (!def) return;
      if (cp() && cp().items.length >= limit()) { api.say(t("Mehr Elemente gehen in deinem Tarif nicht."), "error"); return; }
      const before = api.snapshot();
      api.ensureCanvas();
      const p = cp();
      const th = api.theme();
      let raw = def.block ? { type: "block", kind: def.block, w: C().natOf(def.block, p.w), h: 300 } : def.make ? def.make(th, p.w, api.links()) : null;
      if (extra) raw = { ...(raw || {}), ...extra };
      if (!raw) return;
      // Beispieltexte in der Sprache der Seite (wie localize im Baukasten)
      if (def.make && typeof raw.text === "string") raw.text = t(raw.text);
      raw.id = newId();
      place(raw, at);
      const clean = C().normalize({ ...p, items: [raw] }).items[0];
      if (!clean) { api.restore(before); api.say(t("Das Element konnte nicht eingefügt werden."), "error"); return; }
      p.items.push(clean);
      sel = clean.id; videoOpen = false;
      api.commitFrom(before, { panel: true });
    }
    // Mitte des sichtbaren Bereichs der Fläche in Einheiten (null, wenn nicht sichtbar)
    function visibleCenter() {
      const el = canvasEl(); if (!el) return null;
      const r = el.getBoundingClientRect(), st = api.stage.getBoundingClientRect();
      const top = Math.max(r.top, st.top), bot = Math.min(r.bottom, st.bottom);
      if (bot <= top) return null;
      return ((top + bot) / 2 - r.top) / (r.width / cp().w);
    }

    // ---- Ereignisse in der Seitenleiste ----
    function setItem(fn, key, redraw) {
      const it = item(); if (!it) return;
      api.change(() => { fn(item()); const c = C().normalize({ ...cp(), items: [item()] }).items[0]; if (c) Object.assign(item(), c); }, key ? `${sel}:${key}` : "", { panel: !!redraw });
    }
    function onClick(e) {
      const b = e.target.closest("button"); if (!b || b.disabled) return false;
      if (b.dataset.el) { if (b.dataset.el === "video") { videoOpen = !videoOpen; api.drawPanel(); const u = api.panel.querySelector("[data-video-url]"); if (u) u.focus(); } else add(b.dataset.el); return true; }
      if (b.hasAttribute("data-video-go")) {
        const r = C().parseEmbed(api.panel.querySelector("[data-video-url]").value);
        if (!r) return true;
        const th = api.theme();
        add("video", null, { type: "embed", provider: r.provider, eid: r.id, own: true, w: r.provider === "spotify" ? 480 : 560, h: r.provider === "spotify" ? 192 : 315, radius: 16, color: th.text });
        return true;
      }
      if (b.dataset.pick) { sel = b.dataset.pick; api.drawPanel(); drawOverlay(); return true; }
      if (b.hasAttribute("data-el-back")) { sel = null; api.drawPanel(); drawOverlay(); return true; }
      if (b.hasAttribute("data-el-del")) { remove(); return true; }
      if (b.hasAttribute("data-el-dup")) { duplicate(); return true; }
      if (b.dataset.elZ) { layer(Number(b.dataset.elZ)); return true; }
      if (b.hasAttribute("data-el-play")) { play(); return true; }
      if (b.dataset.es) {
        const k = b.dataset.es, v = b.dataset.v;
        setItem((it) => {
          if (k === "weight") it.weight = Number(v);
          else if (k === "hasbg") { it.bg = v ? api.theme().surface : ""; if (!v) it.glass = false; }
          else it[k] = v;
          if (k === "kind" && v === "line") { it.h = 16; } else if (k === "kind" && v === "circle") { it.h = it.w; }
        }, "", true);
        return true;
      }
      if (b.dataset.eaTrig) { setItem((it) => { it.anim.trig = b.dataset.eaTrig; }, "", true); return true; }
      // Fläche
      if (b.dataset.areaW) {
        const w = Number(b.dataset.areaW);
        api.change(() => { const p = cp(), k = w / p.w; p.items.forEach((x) => { x.x = Math.round(x.x * k); x.y = Math.round(x.y * k); x.w = Math.round(x.w * k); if (x.type !== "block") x.h = Math.round(x.h * k); }); p.h = Math.max(C().MIN_H, Math.min(C().MAX_H, Math.round(p.h * k))); p.w = w; }, "", { panel: true });
        return true;
      }
      if (b.dataset.areaBg) {
        const th = api.theme(), m = b.dataset.areaBg;
        api.change(() => { const bg = cp().bg; if (m === "page") { bg.color = th.bg; bg.color2 = ""; } else if (m === "color") { bg.color = bg.color === th.bg ? th.surface : bg.color; bg.color2 = ""; } else { if (!bg.color2) { bg.color = bg.color === th.bg ? th.bg : bg.color; bg.color2 = th.surface === bg.color ? th.accent : th.surface; } } }, "", { panel: true });
        return true;
      }
      if (b.dataset.areaOv) { const k = b.dataset.areaOv; api.change(() => { const o = cp().ov, i = o.indexOf(k); if (i >= 0) o.splice(i, 1); else o.push(k); }, "", { panel: true }); return true; }
      return false;
    }
    function onInput(e) {
      const el = e.target;
      if (el.matches("[data-en]")) {
        const k = el.dataset.en; let v = Number(el.value); if (!Number.isFinite(v)) return true;
        const out = el.parentElement.querySelector("output"); if (out) out.textContent = `${el.value}${el.dataset.unit || ""}`;
        setItem((it) => {
          if (k === "o") it.o = v / 100;
          else if (k === "ad") it.anim.d = v;
          else if (k === "adl") it.anim.dl = v;
          else it[k] = v;
        }, k, false);
        if (["x", "y", "w", "h", "rot"].includes(k)) drawOverlaySoon();
        return true;
      }
      if (el.matches("[data-ex]") && el.tagName !== "SELECT") { const k = el.dataset.ex; setItem((it) => { it[k] = el.value; }, k, false); return true; }
      if (el.matches("[data-ec]")) { const k = el.dataset.ec; const it = item(); if (it) { it[k] = el.value.toLowerCase(); api.drawPreview(); } return true; }
      if (el.matches("[data-area-h]")) {
        // Nicht kleiner als der Inhalt (sichtbar wäre es ohnehin nicht): Regler, Zahl und Fläche bleiben gleich
        const v = Math.max(Number(el.value), Math.min(C().MAX_H, Math.ceil(needH() / 10) * 10));
        if (String(v) !== el.value) el.value = v;
        const out = api.panel.querySelector("[data-area-h-out]"); if (out) out.textContent = v;
        api.change(() => { cp().h = v; }, "area-h"); return true;
      }
      if (el.matches("[data-area-c]")) { cp().bg[el.dataset.areaC] = el.value.toLowerCase(); api.drawPreview(); return true; }
      if (el.matches("[data-video-url]")) { updateVideoGo(); return true; }
      return false;
    }
    function onChange(e) {
      const el = e.target;
      if (el.matches("[data-ec]")) { const k = el.dataset.ec, v = el.value.toLowerCase(); setItem((it) => { it[k] = v; }, "", true); return true; }
      if (el.matches("[data-et]")) {
        const k = el.dataset.et, on = el.checked;
        setItem((it) => { if (k === "grad") it.bg2 = on ? api.theme().accent2 : ""; else it[k] = on; }, "", true);
        return true;
      }
      if (el.matches("select[data-ex]")) { const k = el.dataset.ex; setItem((it) => { it[k] = el.value; }, "", true); return true; }
      if (el.matches("[data-ea]")) {
        const v = el.value;
        setItem((it) => { it.anim = v ? { p: v, trig: (it.anim && it.anim.trig) || "load", d: C().ANIMS[v] && /spin|rainbow/.test(v) ? 6 : 1.2, dl: 0, loop: C().ANIMS[v] ? C().ANIMS[v][1] : false, code: "" } : null; }, "", true);
        if (v) setTimeout(play, 80);
        return true;
      }
      if (el.matches("[data-ea-loop]")) { setItem((it) => { it.anim.loop = el.checked; }, "", true); return true; }
      if (el.matches("[data-area-c]")) { const k = el.dataset.areaC, v = el.value.toLowerCase(); api.change(() => { cp().bg[k] = v; }, "", { panel: true }); return true; }
      if (el.matches("[data-area-flow]")) { api.change(() => { cp().bga = el.checked ? "flow" : ""; }, ""); return true; }
      if (el.matches("[data-video-own]")) { updateVideoGo(); return true; }
      if (el.matches("[data-el-upload]")) { uploadNew(el); return true; }
      if (el.matches("[data-el-replace]")) { replaceImage(el); return true; }
      return false;
    }
    function updateVideoGo() {
      const url = api.panel.querySelector("[data-video-url]"), own = api.panel.querySelector("[data-video-own]"), go = api.panel.querySelector("[data-video-go]");
      if (go) go.disabled = !(url && own && own.checked && C().parseEmbed(url.value));
    }
    async function uploadNew(input) {
      const file = input.files && input.files[0]; input.value = "";
      if (!file) return;
      const path = await api.upload(file); if (!path) return;
      const size = await imageSize(file);
      const w = Math.max(160, Math.min(420, size ? size.w : 360)), h = size ? Math.max(40, Math.round(w * size.h / size.w)) : 260;
      add("image", pendingDrop || null, { type: "image", src: path, w, h, radius: 16, fit: "cover", alt: "" });
      pendingDrop = null;
    }
    async function replaceImage(input) {
      const file = input.files && input.files[0]; input.value = "";
      if (!file) return;
      const path = await api.upload(file); if (!path) return;
      setItem((it) => { it.src = path; }, "", true);
    }
    const imageSize = async (file) => { try { const b = await createImageBitmap(file); return { w: b.width, h: b.height }; } catch { return null; } };

    function remove() {
      const id = sel; if (!item(id)) return;
      api.change(() => { const p = cp(); p.items.splice(p.items.findIndex((x) => x.id === id), 1); });
      sel = null; api.drawPanel();
    }
    function duplicate() {
      const it = item(); if (!it || it.type === "block" || cp().items.length >= limit()) return;
      const c = clone(it); c.id = newId(); c.x += 24; c.y += 24;
      api.change(() => { const p = cp(); p.items.splice(p.items.indexOf(item(it.id)) + 1, 0, c); });
      sel = c.id; api.drawPanel();
    }
    function layer(dir) {
      const it = item(); if (!it) return;
      api.change(() => { const p = cp(), i = p.items.indexOf(it); p.items.splice(i, 1); if (dir > 0) p.items.push(it); else p.items.unshift(it); });
    }
    function play() {
      const el = itemEl(sel); if (!el || !el.dataset.anim) return;
      el.classList.remove("is-preview"); void el.offsetWidth; el.classList.add("is-preview", "is-in");
      clearTimeout(el._pt); el._pt = setTimeout(() => el.classList.remove("is-preview"), 4000);
    }

    // ---- Vorschau: Auswahl, Verschieben, Skalieren ----
    const ov = document.createElement("div");
    ov.className = "xb-ov"; ov.setAttribute("aria-hidden", "true");
    api.stage.appendChild(ov);
    const canvasEl = () => api.preview.querySelector(".xp-s-canvas .pc");
    const itemEl = (id) => { const c = canvasEl(); return c && id ? c.querySelector(`.pc-item[data-id="${CSS.escape(id)}"]`) : null; };
    const k = () => { const c = canvasEl(); return c ? c.getBoundingClientRect().width / cp().w : 1; };
    // Höhe (in Flächen-Einheiten), die die Bausteine brauchen – dieselbe Rechnung wie fitHeight in page-canvas.js
    function needH() {
      const c = canvasEl(); if (!c || getComputedStyle(c).display === "flex") return 0;
      let need = 0;
      c.querySelectorAll(":scope > .pc-block").forEach((b) => { need = Math.max(need, b.offsetTop + b.offsetHeight); });
      return need ? Math.ceil(need / k() + 24) : 0;
    }
    function boxOf(it) {
      const c = canvasEl(); if (!c) return null;
      const r = c.getBoundingClientRect(), s = api.stage.getBoundingClientRect(), kk = r.width / cp().w;
      let h = it.h * kk;
      if (it.type === "block") { const el = itemEl(it.id); h = el ? el.getBoundingClientRect().height : 200; }
      return { left: r.left - s.left + api.stage.scrollLeft + it.x * kk, top: r.top - s.top + api.stage.scrollTop + it.y * kk, w: it.w * kk, h };
    }
    let ovFrame = 0;
    const drawOverlaySoon = () => { cancelAnimationFrame(ovFrame); ovFrame = requestAnimationFrame(drawOverlay); };
    function drawOverlay() {
      const c = canvasEl(), p = cp();
      api.preview.classList.toggle("xb-free-on", !!c && editable());
      if (!c || !p || !editable()) { ov.innerHTML = ""; return; }
      const r = c.getBoundingClientRect(), s = api.stage.getBoundingClientRect();
      const top = r.bottom - s.top + api.stage.scrollTop, left = r.left - s.left + api.stage.scrollLeft;
      let html = `<div class="xb-hgrip" data-hgrip style="left:${left + r.width / 2 - 60}px;top:${top - 7}px" title="${esc(t("Höhe der Fläche ziehen"))}"><i></i></div>`;
      const it = api.tab() === "elements" ? item() : null;
      if (it) {
        const b = boxOf(it);
        const hs = it.type === "block" ? ["e", "w"] : ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
        html += `<div class="xb-box" data-box style="left:${b.left}px;top:${b.top}px;width:${b.w}px;height:${b.h}px;${it.rot ? `transform:rotate(${it.rot}deg)` : ""}">
            ${hs.map((h) => `<span class="xb-hd xb-hd-${h}" data-hd="${h}"></span>`).join("")}
            <span class="xb-size">${Math.round(it.w)} × ${it.type === "block" ? "auto" : Math.round(it.h)}</span>
          </div>
          <div class="xb-mini" style="left:${b.left + b.w / 2}px;top:${Math.max(api.stage.scrollTop + 4, b.top - 46)}px">
            <button type="button" data-mini="dup" title="${esc(t("Duplizieren"))}" ${it.type === "block" ? "disabled" : ""}>${ICON.copy}</button>
            <button type="button" data-mini="front" title="${esc(t("Nach vorne"))}">${ICON.front}</button>
            <button type="button" data-mini="back" title="${esc(t("Nach hinten"))}">${ICON.back}</button>
            ${it.anim ? `<button type="button" data-mini="play" title="${esc(t("Animation abspielen"))}">${ICON.play}</button>` : ""}
            <button type="button" data-mini="del" class="is-danger" title="${esc(t("Löschen"))}">${ICON.trash}</button>
          </div>`;
      }
      ov.innerHTML = html;
      api.preview.querySelectorAll(".xp-s-canvas .pc-item.xb-on").forEach((x) => x.classList.remove("xb-on"));
      const el = it && itemEl(sel); if (el) el.classList.add("xb-on");
    }
    // Doppelklick auf Text: gleich das Textfeld in der Seitenleiste
    api.stage.addEventListener("dblclick", (e) => {
      if (!e.target.closest("[data-box], .xp-s-canvas .pc-item")) return;
      const f = api.panel.querySelector("#xb-e-text");
      if (f) { f.focus(); f.select(); }
    });
    ov.addEventListener("click", (e) => {
      const b = e.target.closest("[data-mini]"); if (!b || b.disabled) return;
      ({ dup: duplicate, front: () => layer(1), back: () => layer(-1), del: remove, play }[b.dataset.mini])();
    });

    // Geometrie live setzen (ohne alles neu zu zeichnen); gespeichert wird beim Loslassen
    const unit = (n) => `calc(${Math.round(n * 10) / 10} * 100cqw / ${cp().w})`;
    function applyLive(it, fontScale) {
      const el = itemEl(it.id); if (!el) return;
      el.style.left = unit(it.x); el.style.top = unit(it.y); el.style.width = unit(it.w);
      if (it.type !== "block") el.style.height = unit(it.h);
      else { const inner = el.querySelector(".pc-blk"); if (inner) inner.style.zoom = C().zoomOf(it, cp().w); }
      if (fontScale && it.size) { const box = el.firstElementChild; if (box && box.style.fontSize) { box.style.fontSize = unit(it.size); box.style.setProperty("--fs", it.size); } }
    }
    // Einrasten an Rändern und Mitte der Fläche und an anderen Elementen
    function snap(it, mode, edges) {
      const p = cp(), th = 6 / k(), gx = [0, p.w / 2, p.w], gy = [0, p.h / 2, p.h];
      p.items.forEach((o) => { if (o.id === it.id) return; gx.push(o.x, o.x + o.w / 2, o.x + o.w); if (o.type !== "block") gy.push(o.y, o.y + o.h / 2, o.y + o.h); });
      const lines = [];
      const best = (vals, grid) => { let b = null; vals.forEach((v, i) => grid.forEach((g) => { const d = g - v; if (Math.abs(d) <= th && (!b || Math.abs(d) < Math.abs(b.d))) b = { d, g, i }; })); return b; };
      if (mode === "move") {
        const bx = best([it.x, it.x + it.w / 2, it.x + it.w], gx); if (bx) { it.x += bx.d; lines.push(["v", bx.g]); }
        if (it.type !== "block") { const by = best([it.y, it.y + it.h / 2, it.y + it.h], gy); if (by) { it.y += by.d; lines.push(["h", by.g]); } }
      } else {
        if (edges.includes("e")) { const b = best([it.x + it.w], gx); if (b) { it.w += b.d; lines.push(["v", b.g]); } }
        if (edges.includes("w")) { const b = best([it.x], gx); if (b) { it.x += b.d; it.w -= b.d; lines.push(["v", b.g]); } }
        if (edges.includes("s") && it.type !== "block") { const b = best([it.y + it.h], gy); if (b) { it.h += b.d; lines.push(["h", b.g]); } }
        if (edges.includes("n") && it.type !== "block") { const b = best([it.y], gy); if (b) { it.y += b.d; it.h -= b.d; lines.push(["h", b.g]); } }
      }
      return lines;
    }
    function drawGuides(lines) {
      ov.querySelectorAll(".xb-guide").forEach((g) => g.remove());
      const c = canvasEl(); if (!c) return;
      const r = c.getBoundingClientRect(), s = api.stage.getBoundingClientRect(), kk = r.width / cp().w;
      const l0 = r.left - s.left + api.stage.scrollLeft, t0 = r.top - s.top + api.stage.scrollTop;
      lines.forEach(([d, v]) => ov.insertAdjacentHTML("beforeend", d === "v"
        ? `<i class="xb-guide is-v" style="left:${l0 + v * kk}px;top:${t0}px;height:${r.height}px"></i>`
        : `<i class="xb-guide is-h" style="top:${t0 + v * kk}px;left:${l0}px;width:${r.width}px"></i>`));
    }
    const TEXTY = ["text", "button", "contact", "link", "countdown", "counter", "icons"];
    let drag = null;
    function startDrag(e, mode, h) {
      const it = item(); if (!it) return;
      e.preventDefault();
      drag = { mode, h, x0: e.clientX, y0: e.clientY, start: clone(it), before: api.snapshot(), moved: false, id: it.id };
      document.body.classList.add("xb-dragging");
      try { e.target.setPointerCapture(e.pointerId); } catch { /* egal */ }
    }
    api.stage.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !editable() || !cp()) return;
      const hd = e.target.closest("[data-hd]");
      if (hd) { startDrag(e, "resize", hd.dataset.hd); return; }
      if (e.target.closest("[data-mini]")) return;
      if (e.target.closest("[data-hgrip]")) {
        e.preventDefault();
        // Start an der sichtbaren Unterkante (Mindesthöhe durch Bausteine), nicht an der gespeicherten Höhe
        const need = needH();
        drag = { mode: "height", x0: e.clientX, y0: e.clientY, h0: Math.max(cp().h, need), need, before: api.snapshot(), moved: false };
        document.body.classList.add("xb-dragging");
        return;
      }
      if (e.target.closest("[data-box]")) { startDrag(e, "move"); return; }
      const pc = e.target.closest(".xp-s-canvas .pc");
      if (!pc) return;
      const el = e.target.closest(".pc-item");
      api.selectCanvas();
      if (el && item(el.dataset.id)) {
        if (sel !== el.dataset.id) { sel = el.dataset.id; api.showElements(); }
        drawOverlay();
        startDrag(e, "move");
      } else if (sel) { sel = null; api.showElements(); drawOverlay(); }
      else api.showElements();
    });
    window.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const kk = k(), dx = (e.clientX - drag.x0) / kk, dy = (e.clientY - drag.y0) / kk;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - (drag.y0)) < 3) return;
      drag.moved = true;
      if (drag.mode === "height") {
        const p = cp(); p.h = Math.max(C().MIN_H, Math.min(C().MAX_H, Math.max(drag.need, Math.round(drag.h0 + (e.clientY - drag.y0) / kk))));
        const c = canvasEl(); if (c) c.style.aspectRatio = `${p.w} / ${p.h}`;
        drawOverlay(); return;
      }
      const it = item(drag.id), s = drag.start; if (!it) return;
      let lines = [];
      if (drag.mode === "move") {
        it.x = Math.round(s.x + dx); it.y = Math.round(s.y + dy);
        if (!e.altKey) lines = snap(it, "move");
      } else {
        const h = drag.h, corner = h.length === 2;
        const keep = (corner && (e.shiftKey || TEXTY.includes(it.type) || it.type === "image" || (it.type === "shape" && it.kind === "circle"))) || it.type === "block";
        let w = s.w, hh = s.h, x = s.x, y = s.y;
        if (h.includes("e")) w = s.w + dx;
        if (h.includes("w")) { w = s.w - dx; }
        if (h.includes("s")) hh = s.h + dy;
        if (h.includes("n")) { hh = s.h - dy; }
        if (keep && corner) { const f = Math.max(w / s.w, hh / s.h); w = s.w * f; hh = s.h * f; }
        w = Math.max(16, w); hh = Math.max(16, hh);
        if (h.includes("w")) x = s.x + s.w - w;
        if (h.includes("n")) y = s.y + s.h - hh;
        Object.assign(it, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(hh) });
        // Ecken bei Text, Knöpfen und Symbolen: Schrift wächst mit
        if (corner && TEXTY.includes(it.type) && s.size) it.size = Math.max(8, Math.min(160, Math.round(s.size * (it.w / s.w) * 10) / 10));
        if (!e.altKey && !corner) lines = snap(it, "resize", h);
      }
      applyLive(it, drag.mode === "resize");
      drawOverlay(); drawGuides(lines);
    });
    window.addEventListener("pointerup", () => {
      if (!drag) return;
      const d = drag; drag = null;
      document.body.classList.remove("xb-dragging");
      ov.querySelectorAll(".xb-guide").forEach((g) => g.remove());
      if (!d.moved) return;
      // Fläche wächst mit, wenn ein Element unten herausragt
      const p = cp(), it = d.id ? item(d.id) : null;
      if (it && it.type !== "block" && it.y + it.h > p.h) p.h = Math.min(C().MAX_H, Math.round(it.y + it.h + 16));
      api.commitFrom(d.before, { panel: true });
    });

    // Ziehen aus der Leiste in die Vorschau
    let pendingDrop = null;
    api.panel.addEventListener("dragstart", (e) => {
      const b = e.target.closest && e.target.closest("[data-el]"); if (!b) return;
      e.dataTransfer.setData("application/x-xb-el", b.dataset.el); e.dataTransfer.setData("text/plain", b.dataset.el); e.dataTransfer.effectAllowed = "copy";
      api.preview.classList.add("xb-drop-ready");
    });
    api.panel.addEventListener("dragend", () => api.preview.classList.remove("xb-drop-ready", "xb-drop-over"));
    api.stage.addEventListener("dragover", (e) => {
      if (![...e.dataTransfer.types].includes("application/x-xb-el")) return;
      e.preventDefault(); e.dataTransfer.dropEffect = "copy";
      api.preview.classList.add("xb-drop-over");
    });
    api.stage.addEventListener("drop", (e) => {
      const key = e.dataTransfer.getData("application/x-xb-el"); if (!key) return;
      e.preventDefault();
      api.preview.classList.remove("xb-drop-ready", "xb-drop-over");
      let at = null;
      const c = canvasEl();
      if (c) {
        const r = c.getBoundingClientRect();
        if (e.clientY >= r.top && e.clientY <= r.bottom + 40) at = { x: (e.clientX - r.left) / (r.width / cp().w), y: (e.clientY - r.top) / (r.width / cp().w) };
      }
      if (key === "video") { videoOpen = true; api.showElements(); return; }
      add(key, at);
    });

    // Tastatur: Pfeile, Entf, Strg+D, Escape
    document.addEventListener("keydown", (e) => {
      if (!sel || !item() || !editable() || api.tab() !== "elements") return;
      if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
      const it = item(), step = e.shiftKey ? 10 : 1;
      const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (mv) { e.preventDefault(); api.change(() => { it.x += mv[0]; it.y += mv[1]; }, `${sel}:nudge`, { panel: true }); drawOverlaySoon(); return; }
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); duplicate(); return; }
      if (e.key === "Escape") { sel = null; api.drawPanel(); drawOverlay(); }
    });
    api.stage.addEventListener("scroll", drawOverlaySoon, { passive: true });
    window.addEventListener("resize", drawOverlaySoon);
    if (typeof ResizeObserver === "function") new ResizeObserver(drawOverlaySoon).observe(api.preview);

    return {
      panelHtml, onClick, onInput, onChange,
      afterPreview: drawOverlay,
      selected: () => sel,
      select: (id) => { sel = id; },
      add,
    };
  }

  // Farben der Seite, die Elemente beim Wechsel des Themes mitnehmen (gleiche Farbe → neue Farbe)
  function follow(page, from, to) {
    if (!page || !from || !to) return;
    const map = {};
    ["bg", "surface", "text", "accent", "accent2", "soft", "onAccent"].forEach((k) => { if (from[k] && to[k] && from[k] !== to[k] && !map[from[k]]) map[from[k]] = to[k]; });
    if (!Object.keys(map).length) return;
    const sw = (v) => (v && map[v] ? map[v] : v);
    page.bg.color = sw(page.bg.color); page.bg.color2 = sw(page.bg.color2);
    page.items.forEach((it) => { ["color", "bg", "bg2", "bc", "c2"].forEach((k) => { if (typeof it[k] === "string") it[k] = sw(it[k]); }); });
  }

  window.XyntalFreeArea = { create, follow, PALETTE };
})();
