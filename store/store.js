// xyntal.store: Sortiment, Suche, Filter, Sortierung, Merkliste und Detailansicht.
// DOM nur über createElement/textContent. Farben je Teil kommen als CSS-Variablen (--a, --b) über
// element.style.setProperty dazu (CSSOM, mit der CSP style-src 'self' erlaubt); alle anderen Vorschau-Stile
// sind Klassen in store.css. Ohne document (tests/store-page.cjs) werden nur die Daten exportiert.
//
// Ehrlich bleiben: Kaufen geht heute nur das Gestaltungspaket, und zwar im Profil auf xyntal.com.
// Teile, Looks und Pakete mit bald: true sind noch nicht gebaut oder nicht einzeln kaufbar und zeigen „Bald verfügbar“,
// nie einen Preis. Profilseiten (look.layout), Overlays (look.overlay), die Designs Schiefer bis Tiefsee und die drei
// Looks gibt es seit Migration 20270105120000 bzw. public/look-editor.js und public/cosmetics-code.js wirklich.
(() => {
  "use strict";

  const PROFIL = "https://xyntal.com/profil#aussehen";
  // Pakete in „Profil-Designs“ (public/designs-shop.js): dort lässt sich ein Paket als Ganzes anprobieren
  const DESIGNS = "https://xyntal.com/profil#designs";
  const MERK_KEY = "xyStoreMerkliste";

  const CATS = { designs: "Profil-Designs", seiten: "Profilseiten", overlay: "Overlays", schrift: "Schriften", effekt: "Effekte", zeiger: "Mauszeiger", musik: "Musik" };
  const SHORT = { designs: "DESIGN", seiten: "PROFILSEITE", overlay: "OVERLAY", schrift: "SCHRIFT", effekt: "EFFEKT", zeiger: "MAUSZEIGER", musik: "MUSIK" };

  // Profil-Designs mit echtem Bild: /img/designs/<file>.webp und <file>@2x.webp.
  // set = Rahmen fürs Profilbild (Tusche, freigestellt), banner = Banner im Format 7:3.
  const IMG = {
    rabe: { file: "rabenschwinge", art: "set", w: 512, h: 512, alt: "Rabenschwinge: Rahmen aus dunklen Federn mit Rabenschädel" },
    rose: { file: "dornenrose", art: "set", w: 512, h: 512, alt: "Dornenrose: Rahmen aus Rosenranken" },
    mond: { file: "mondsichel", art: "set", w: 512, h: 512, alt: "Mondsichel: Rahmen aus Mond, Sternen und Wolken" },
    siegel: { file: "x-siegel", art: "set", w: 512, h: 512, alt: "X-Siegel: Rahmen mit X-Wappen, Krone und Ketten" },
    nord: { file: "nordlicht", art: "banner", w: 672, h: 288, alt: "Nordlicht: Polarlichter über Bergen und einem gefrorenen See" },
    neon: { file: "neon-city", art: "banner", w: 672, h: 288, alt: "Neon City: leuchtende Großstadt bei Nacht" },
    glut: { file: "glut", art: "banner", w: 672, h: 288, alt: "Glut: Vulkan mit glühender Lava" },
    // Code-Designs: Banner als SVG, ohne @2x, weil Vektor; erzeugt aus den echten Bannern in public/cosmetics-code.js (unbewegt),
    // Aurora aus .cx-c-banner-aurora in public/cosmetics-code.css
    aurora: { file: "aurora", svg: true, art: "banner", w: 672, h: 288, alt: "Aurora: Sterne auf einem Verlauf aus Violett, Blau und Türkis" },
    schiefer: { file: "schiefer", svg: true, art: "banner", w: 672, h: 288, alt: "Schiefer: geschichtete dunkle Schieferplatten mit feinen Lichtkanten" },
    papier: { file: "papier", svg: true, art: "banner", w: 672, h: 288, alt: "Papier: geripptes helles Büttenpapier mit Wasserzeichen-Rosette und doppelter Linie" },
    kirsch: { file: "kirschbluete", svg: true, art: "banner", w: 672, h: 288, alt: "Kirschblüte: blühender Zweig und fallende Blütenblätter in der Abenddämmerung" },
    gold: { file: "goldader", svg: true, art: "banner", w: 672, h: 288, alt: "Goldader: leuchtende Goldrisse auf tiefem Schwarz" },
    tiefsee: { file: "tiefsee", svg: true, art: "banner", w: 672, h: 288, alt: "Tiefsee: leuchtende Quallen und Lichtstrahlen in dunkelblauem Wasser" },
  };

  // id, kategorie, name, beschreibung, farbe a, farbe b, zeichen, tag, stil (s schlicht, v ausgefallen), bald (noch nicht gebaut)
  const RAW = [
    ["schiefer", "designs", "Schiefer", "Ruhiges Grau, feine Linie, nichts lenkt ab.", "#4A4D52", "#1E2023", "S", "neu", "s", 0],
    ["papier", "designs", "Papier", "Hell und klar, wie ein gutes Briefpapier.", "#8C877C", "#3A3833", "P", "neu", "s", 0],
    ["rabe", "designs", "Rabenschwinge", "Ein Rahmen aus dunklen Federn für dein Profilbild.", "#3B3B52", "#1C1C26", "R", "", "v", 0],
    ["rose", "designs", "Dornenrose", "Rosenranken als Rahmen um dein Profilbild.", "#6B2F3A", "#2A1519", "D", "", "v", 0],
    ["mond", "designs", "Mondsichel", "Mondsichel mit Sternen und Wolken als Rahmen.", "#2D4A6B", "#151F2B", "M", "", "s", 0],
    ["siegel", "designs", "X-Siegel", "Das Xyntal-Zeichen als Siegel über deinem Profilbild.", "#4A4A45", "#1E1E1C", "X", "", "s", 0],
    ["nord", "designs", "Nordlicht", "Polarlichter über Bergen und Eis als Banner.", "#2F5A55", "#16232A", "N", "", "v", 0],
    ["neon", "designs", "Neon City", "Leuchtende Linien, Großstadt bei Nacht.", "#5A2F6B", "#1E1428", "C", "", "v", 0],
    ["glut", "designs", "Glut", "Warmes Orange, als würde es glühen.", "#7A4422", "#2A1810", "G", "", "v", 0],
    ["aurora", "designs", "Aurora", "Sterne auf einem Verlauf aus Violett, Blau und Türkis.", "#4A3A8A", "#1A1430", "A", "", "v", 0],
    ["kirsch", "designs", "Kirschblüte", "Blüten fallen über dein Banner. Dazu 6 Kartenrahmen und 4 Rahmen fürs Profilbild.", "#6B3F55", "#2A1820", "K", "neu", "v", 0],
    ["gold", "designs", "Goldader", "Feine Goldlinien auf tiefem Schwarz.", "#6B5A2A", "#221D10", "G", "neu", "s", 0],
    ["tiefsee", "designs", "Tiefsee", "Dunkles Blau mit leuchtenden Quallen.", "#1F4A5A", "#0F1E26", "T", "neu", "v", 0],
    ["s-karte", "seiten", "Profilseite Visitenkarte", "Alles Wichtige auf einen Blick, kompakt in einer Spalte.", "#3A3A37", "#1C1C1A", "", "", "s", 0],
    ["s-portfolio", "seiten", "Profilseite Portfolio", "Deine Projekte groß im Raster, Text darunter.", "#3A3A37", "#1C1C1A", "", "", "s", 0],
    ["s-magazin", "seiten", "Profilseite Magazin", "Große Überschrift, lange Texte, wie ein Artikel.", "#3A3A37", "#1C1C1A", "", "", "s", 0],
    ["s-buehne", "seiten", "Profilseite Bühne", "Vollbild-Banner, dein Name mittig darüber.", "#3A3A37", "#1C1C1A", "", "neu", "v", 0],
    ["o-schnee", "overlay", "Overlay Schneefall", "Leise Flocken fallen über deine ganze Seite.", "#2D4A6B", "#151F2B", "", "", "v", 0],
    ["o-sterne", "overlay", "Overlay Sternenstaub", "Funkelnde Punkte blitzen langsam über deiner ganzen Seite auf.", "#2A2A45", "#14141F", "", "", "v", 0],
    ["o-korn", "overlay", "Overlay Filmkorn", "Feines Rauschen wie bei analogem Film, über deiner ganzen Seite.", "#44443F", "#1C1C1A", "", "", "s", 0],
    ["o-regen", "overlay", "Overlay Regen", "Schräge Regenstreifen über deiner ganzen Seite, ruhig und dunkel.", "#2D3A4A", "#151A20", "", "", "v", 0],
    ["o-glueh", "overlay", "Overlay Glühwürmchen", "Warme Lichtpunkte schweben über deine ganze Seite.", "#4A3A1F", "#1F1A10", "", "neu", "v", 0],
    ["o-scan", "overlay", "Overlay Scanlines", "Waagrechte Linien wie auf einem alten Bildschirm, über deiner ganzen Seite.", "#2F5A55", "#16232A", "", "", "v", 0],
    ["plakativ", "schrift", "Schrift Plakativ", "Laut und kantig, für Namen, die auffallen.", "#3A3A37", "#1C1C1A", "Aa", "", "v", 0],
    ["code", "schrift", "Schrift Code", "Monospace-Look für Entwickler und Tüftler.", "#3A3A37", "#1C1C1A", "Aa", "", "s", 0],
    ["rund", "schrift", "Schrift Rund", "Weich und freundlich.", "#3A3A37", "#1C1C1A", "Aa", "", "s", 0],
    ["verlauf", "effekt", "Farbverlauf", "Dein Name in einem sanften Farbverlauf.", "#2F5A55", "#1C1C1A", "Name", "", "v", 0],
    ["schimmer", "effekt", "Schimmer", "Ein Lichtstreif läuft über deinen Namen.", "#2F5A55", "#1C1C1A", "Name", "", "v", 0],
    ["leuchten", "effekt", "Leuchten", "Dein Name leuchtet leicht nach.", "#2F5A55", "#1C1C1A", "Name", "", "v", 0],
    ["tipp", "effekt", "Schreibmaschine", "Dein Name tippt sich Buchstabe für Buchstabe.", "#2F5A55", "#1C1C1A", "Nam_", "", "s", 0],
    ["punkt", "zeiger", "Mauszeiger Punkt", "Ein kleiner Punkt folgt der Maus.", "#3A3A37", "#1C1C1A", "", "", "s", 0],
    ["ring", "zeiger", "Mauszeiger Ring", "Ein Ring umkreist die Maus.", "#3A3A37", "#1C1C1A", "", "", "s", 0],
    ["licht", "zeiger", "Lichtschein", "Ein weicher Lichtkegel um die Maus.", "#3A3A37", "#1C1C1A", "", "", "v", 0],
    ["musik", "musik", "Eigene Musik", "Lade einen Song hoch. Er spielt nur, wenn Besucher auf Abspielen tippen.", "#2D4A6B", "#1C1C1A", "♪", "", "v", 0],
  ];
  const POP = ["nord", "s-karte", "verlauf", "o-schnee", "rabe", "schimmer", "schiefer", "s-portfolio", "neon", "o-sterne", "leuchten", "musik"];
  const ITEMS = RAW.map(([id, k, name, desc, a, b, g, tag, st, bald], i) => ({
    id, k, name, desc, a, b, g, tag, st, bald: Boolean(bald), i, pop: POP.indexOf(id) < 0 ? 100 + i : POP.indexOf(id),
  }));
  const ids = (k) => ITEMS.filter((p) => p.k === k).map((p) => p.id);

  // Pakete. Nur das Gestaltungspaket ist echt (Kauf im Profil) und enthält alle Teile; die anderen Pakete gibt es nicht
  // einzeln zu kaufen und bleiben darum „bald“.
  // set: true – ein Design-Set, das es heute schon gibt, aber nicht einzeln zu kaufen: steckt im Gestaltungspaket,
  // einzelne Teile sind gratis oder gehören zu Plus. Kein Preis, Knopf führt zum Anprobieren ins Profil.
  const PACKS = [
    { id: "p-start", bald: true, kicker: "START-PAKET", name: "Erster Eindruck", desc: "Für den schnellen Unterschied: dein Name fällt auf.",
      items: ["Alle 3 Schriften", "Alle 4 Namenseffekte"], cover: [...ids("schrift"), ...ids("effekt")] },
    { id: "p-gestaltung", featured: true, kicker: "FÜR DEIN PROFIL", name: "Gestaltungspaket", desc: "Alles, was es heute für dein Profil gibt. Einmal zahlen, für immer behalten.",
      items: ["Schriften Plakativ, Code und Rund", "Namenseffekte Farbverlauf, Schimmer, Leuchten, Schreibmaschine", "Mauszeiger Punkt, Ring, Lichtschein", "Eigene Musik",
        "Aufbau der Seite: Visitenkarte, Portfolio, Magazin, Bühne", "Overlays über der ganzen Seite: Schneefall, Sternenstaub, Filmkorn, Regen, Glühwürmchen, Scanlines",
        "Fertige Looks: Nordlicht-Abend, Klar & seriös, Neon-Nacht", "13 Profil-Designs, neu dabei: Schiefer, Papier, Kirschblüte, Goldader, Tiefsee",
        "Premium-Themes im Baukasten: Gold, Aurora, Holo, Noir", "Hintergrund-Effekte im Baukasten: Aurora, Farbverlauf, Lichtkegel, Raster 3D, Lichtstrahlen",
        "Kein Abo, keine laufenden Kosten"],
      cover: [...ids("designs"), ...ids("seiten"), ...ids("overlay"), ...ids("schrift"), ...ids("effekt"), ...ids("zeiger"), ...ids("musik")] },
    // Inhalt wie pack.kirschbluete in public/cosmetics-code.js (Namen von dort), Hintergründe und Schrift wie
    // Migration 20270106120000_karten_motive_sakura.sql: m-sakura-washi und mincho free, m-sakura-yoru/-mizu paid (= Plus)
    { id: "p-kirsch", set: true, kicker: "DESIGN-SET", name: "Kirschblüten-Paket", desc: "Rosa Blüten, Gold und tiefes Nachtblau. Profil, Profilbild und Karte sehen damit aus einem Guss aus.",
      items: ["Profil-Design Kirschblüte: Banner mit fallenden Blüten, Rahmen, Avatar-Deko, Effekt und Farbthema",
        "6 Kartenrahmen: Goldfaden, Girlande, Eckzweige, Kamon-Siegel, Blütenkette, Leuchtrahmen",
        "4 Rahmen fürs Profilbild: Blütenkranz, Zweig, Hanami-Glühen, Blütenblatt-Orbit",
        "3 Karten-Hintergründe: Yoru · Nacht, Washi · Papier (gratis), Mizu · Wasser",
        "Schrift Mincho für deine Karte (gratis)"],
      note: "Einzeln kaufen geht noch nicht. Alles steckt im Gestaltungspaket, Washi und Mincho sind gratis. Yoru und Mizu gehören zu Plus.",
      cover: ["kirsch"] },
    { id: "p-designs", bald: true, kicker: "DESIGN-PAKET", name: "Alle Profil-Designs", desc: "Rahmen, Avatar-Deko und Banner, fertig abgestimmt.",
      items: ["Alle 13 Profil-Designs", "Schlichte und ausgefallene", "Neue Designs inklusive"], cover: ids("designs") },
    { id: "p-seiten", bald: true, kicker: "SEITEN-PAKET", name: "Seiten & Overlays", desc: "Neuer Aufbau für deine ganze Seite und Effekte darüber.",
      items: ["Alle 4 Profilseiten", "Alle 6 Overlays", "Neue Seiten inklusive"], cover: [...ids("seiten"), ...ids("overlay")] },
  ];

  // Looks wie in public/look-editor.js (LOOKS: nordlicht, klar, neon); „bald“, solange ein Teil noch nicht gebaut ist
  const LOOKS = [
    { id: "l-nord", name: "Nordlicht-Abend", mood: "RUHIG · LEUCHTEND", parts: ["nord", "o-sterne", "schimmer"] },
    { id: "l-klar", name: "Klar & seriös", mood: "SCHLICHT", parts: ["schiefer", "s-karte", "rund"] },
    { id: "l-neon", name: "Neon-Nacht", mood: "LAUT · AUFFÄLLIG", parts: ["neon", "o-scan", "leuchten", "code"] },
  ].map((l) => ({ ...l, bald: l.parts.some((id) => { const p = ITEMS.find((x) => x.id === id); return !p || p.bald; }) }));

  // Suche: alle Wörter müssen passen (UND). Umlaute werden auf beiden Seiten vereinheitlicht (ä = ae, ß = ss),
  // damit „buehne“ die Bühne findet. Stilwörter zählen nur als ganzes Wort, sonst fände „ä“ alles „Auffällige“.
  const norm = (s) => String(s).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  const STIL_WORDS = { s: ["schlicht", "serioes", "ruhig"], v: ["verspielt", "ausgefallen", "auffaellig"] };
  const words = (q) => norm(q).split(/\s+/).filter(Boolean);
  const matches = (p, q) => {
    const hay = norm(p.name + " " + p.desc + " " + CATS[p.k]);
    return words(q).every((w) => hay.includes(w) || STIL_WORDS[p.st].includes(w));
  };

  if (typeof document === "undefined") {
    if (typeof module === "object" && module.exports) module.exports = { CATS, IMG, ITEMS, PACKS, LOOKS, MERK_KEY, PROFIL, DESIGNS, matches };
    return;
  }

  const byId = Object.fromEntries(ITEMS.map((p) => [p.id, p]));
  const packById = Object.fromEntries(PACKS.map((k) => [k.id, k]));
  const lookById = Object.fromEntries(LOOKS.map((l) => [l.id, l]));
  const $ = (id) => document.getElementById(id);

  const h = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null && text !== "") el.textContent = text;
    return el;
  };
  const btn = (cls, text) => { const b = h("button", cls, text); b.type = "button"; return b; };
  const hide = (el) => { el.setAttribute("aria-hidden", "true"); return el; };

  const ICONS = {
    heart: ["M12 20.5s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.6c0 5.7-7.5 10.3-7.5 10.3z"],
    eye: ["M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"],
    x: ["M6 6l12 12M18 6L6 18"],
    check: ["M5 12l5 5L20 7"],
    pin: ["M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z", "M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"],
  };
  const icon = (name, cls) => {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "ico" + (cls ? " " + cls : ""));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    ICONS[name].forEach((d) => { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); svg.append(p); });
    return svg;
  };
  const colors = (el, p) => {
    el.style.setProperty("--a", p ? p.a : "#2F3A38");
    el.style.setProperty("--b", p ? p.b : "#1C1C1A");
  };

  // ---------- Merkliste (nur im Browser, localStorage) ----------
  const KNOWN = new Set([...ITEMS.map((p) => p.id), ...PACKS.filter((k) => k.bald || k.set).map((k) => k.id), ...LOOKS.map((l) => l.id)]);
  const loadMerk = () => {
    try {
      const raw = JSON.parse(window.localStorage.getItem(MERK_KEY) || "[]");
      return Array.isArray(raw) ? [...new Set(raw.filter((id) => typeof id === "string" && KNOWN.has(id)))] : [];
    } catch { return []; }
  };
  let merk = loadMerk();
  const saveMerk = () => { try { window.localStorage.setItem(MERK_KEY, JSON.stringify(merk)); } catch { /* privater Modus o. Ä.: Liste gilt nur für diesen Besuch */ } };
  const isMerk = (id) => merk.includes(id);
  const nameOf = (id) => (byId[id] || packById[id] || lookById[id] || {}).name || id;
  const toggleMerk = (id) => {
    if (!KNOWN.has(id)) return;
    merk = isMerk(id) ? merk.filter((x) => x !== id) : [...merk, id];
    saveMerk();
    syncMerk();
  };

  // Merken-Knopf: Herz allein (icon) oder Pille mit Text. Alle Knöpfe tragen data-merk und werden in syncMerk aktualisiert.
  const merkBtn = (id, variant) => {
    const b = btn("merk-btn merk-btn--" + variant);
    b.dataset.merk = id;
    b.append(icon("heart"));
    if (variant !== "icon") b.append(h("span", "merk-btn__t"));
    b.addEventListener("click", () => toggleMerk(id));
    paintMerkBtn(b);
    return b;
  };
  const paintMerkBtn = (b) => {
    const id = b.dataset.merk, on = isMerk(id);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    const t = b.querySelector(".merk-btn__t");
    if (t) t.textContent = on ? "Gemerkt" : "Merken";
    else b.setAttribute("aria-label", nameOf(id) + " merken");
  };

  const merkToggle = $("merk-toggle"), merkPanel = $("merk"), merkCount = $("merk-count"), merkList = $("merk-list"), merkEmpty = $("merk-empty");
  const syncMerk = () => {
    document.querySelectorAll("[data-merk]").forEach(paintMerkBtn);
    merkCount.textContent = String(merk.length);
    merkToggle.setAttribute("aria-label", "Merkliste, " + merk.length + (merk.length === 1 ? " Eintrag" : " Einträge"));
    renderMerkList();
  };
  const catOf = (id) => byId[id] ? CATS[byId[id].k] : packById[id] ? "Paket" : "Look";
  const statusTextOf = (id) => ((byId[id] && !byId[id].bald) || (lookById[id] && !lookById[id].bald) || (packById[id] && packById[id].set)) ? "Im Gestaltungspaket" : "Bald verfügbar";
  const renderMerkList = () => {
    merkEmpty.hidden = merk.length > 0;
    merkList.replaceChildren(...merk.map((id) => {
      const li = h("li", "merk__item");
      const open = btn("merk__name");
      open.append(h("span", "merk__n", nameOf(id)), h("span", "merk__c", catOf(id) + " · " + statusTextOf(id)));
      open.addEventListener("click", () => {
        closeMerk(false);
        if (byId[id]) openDetail(id, merkToggle);
        else goTo(packById[id] ? "pakete" : "looks");
      });
      const rm = btn("icon-btn icon-btn--sm");
      rm.setAttribute("aria-label", "Von der Merkliste entfernen: " + nameOf(id));
      rm.append(icon("x"));
      rm.addEventListener("click", () => {
        const items = [...merkList.querySelectorAll(".merk__item")];
        const idx = items.indexOf(li);
        toggleMerk(id);
        const rest = merkList.querySelectorAll(".merk__item .icon-btn");
        (rest[Math.min(idx, rest.length - 1)] || merkPanel.querySelector(".merk__close")).focus();
      });
      li.append(open, rm);
      return li;
    }));
  };
  const openMerk = () => {
    merkPanel.hidden = false;
    merkToggle.setAttribute("aria-expanded", "true");
    merkPanel.querySelector(".merk__close").focus();
  };
  const closeMerk = (returnFocus) => {
    if (merkPanel.hidden) return;
    merkPanel.hidden = true;
    merkToggle.setAttribute("aria-expanded", "false");
    if (returnFocus) merkToggle.focus();
  };
  merkToggle.addEventListener("click", () => (merkPanel.hidden ? openMerk() : closeMerk(true)));
  merkPanel.querySelector(".merk__close").addEventListener("click", () => closeMerk(true));
  const inMerk = (el) => Boolean(el) && (merkPanel.contains(el) || merkToggle.contains(el));
  // Esc wirkt, solange die Liste offen ist, egal wo der Fokus steht
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || merkPanel.hidden) return;
    e.preventDefault();
    closeMerk(inMerk(document.activeElement) || document.activeElement === document.body);
  });
  // Außen-Klick: Der Pfad steht beim Auslösen fest, daher zählt auch ein Knopf, der beim Entfernen schon neu gebaut wurde
  document.addEventListener("click", (e) => {
    if (merkPanel.hidden) return;
    const path = e.composedPath();
    if (!path.includes(merkPanel) && !path.includes(merkToggle)) closeMerk(false);
  });
  // Mit Tab hinaus: schließen, sobald der Fokus woanders landet (ohne Ziel, z. B. beim Entfernen eines Eintrags, bleibt sie offen)
  const onFocusOut = (e) => { if (!merkPanel.hidden && e.relatedTarget && !inMerk(e.relatedTarget)) closeMerk(false); };
  merkPanel.addEventListener("focusout", onFocusOut);
  merkToggle.addEventListener("focusout", onFocusOut);
  window.addEventListener("storage", (e) => { if (e.key === MERK_KEY) { merk = loadMerk(); syncMerk(); } });

  // Zu einem Abschnitt springen und den Fokus an dessen Überschrift geben
  const goTo = (sectionId) => {
    const sec = $(sectionId);
    if (!sec) return;
    sec.scrollIntoView({ block: "start" });
    const head = sec.querySelector("h2");
    if (head) { head.setAttribute("tabindex", "-1"); head.focus({ preventScroll: true }); }
  };

  // ---------- Vorschau-Bausteine ----------
  const designImg = (p, cls) => {
    const im = IMG[p.id];
    const img = document.createElement("img");
    const base = "/img/designs/" + encodeURIComponent(im.file);
    // ?v: Bilder liegen eine Woche im Cache (Caddyfile); die SVGs wurden von Entwurf auf die echten Banner umgestellt
    if (im.svg) img.src = base + ".svg?v=2";
    else {
      img.src = base + ".webp";
      img.srcset = base + ".webp 1x, " + base + "@2x.webp 2x";
    }
    img.width = im.w;
    img.height = im.h;
    img.alt = im.alt;
    img.loading = "lazy";
    img.decoding = "async";
    if (cls) img.className = cls;
    return img;
  };
  // Zeichen eines Teils: Bild (vorhandene Designs) oder CSS-Zeichnung über Klassen
  const glyph = (p) => {
    if (IMG[p.id]) return designImg(p, "art__img");
    // Schriften: Name groß, darunter eine Schriftprobe; Effekte: der Name mit dem Effekt
    if (p.k === "schrift") {
      const box = hide(h("div", "gl gl--schrift gl--" + p.id));
      box.append(h("span", "gl__big t-" + p.id, "Lena"), h("span", "gl__abc t-" + p.id, "Aa Bb Cc 0123"));
      return box;
    }
    if (p.k === "effekt") {
      const box = hide(h("div", "gl gl--effekt gl--" + p.id));
      box.append(h("span", "gl__fx t-" + p.id, p.id === "tipp" ? "Lena Har" : "Lena"));
      return box;
    }
    // (alt) Formen-Vorschau, nicht mehr im Angebot
    if (p.k === "form") {
      const box = hide(h("div", "gl gl--form-box"));
      box.append(h("span", "gl__shape gl--" + p.id, "L"));
      return box;
    }
    return hide(h("div", "gl gl--" + p.k + " gl--" + p.id, p.g));
  };
  const art = (p, size) => {
    const im = IMG[p.id];
    const box = h("div", "art art--" + size + (im ? " art--img art--" + im.art : "") + (p.k === "overlay" ? " art--ov" : ""));
    colors(box, p);
    box.append(glyph(p));
    if (p.bald && size !== "xs") box.append(hide(h("span", "art__bald mono", "Bald")));
    return box;
  };
  const shortName = (p) => p.name.replace("Profilseite ", "Seite ").replace("Overlay ", "").replace("Schrift ", "");

  // Beispielprofil „Lena Hartmann“ mit den gewählten Teilen (je Kategorie das letzte)
  const preview = (partIds, size, withBlocks) => {
    const L = {};
    partIds.forEach((id) => { const p = byId[id]; if (p) L[p.k] = p; });
    const d = L.designs, o = L.overlay, f = L.form, z = L.zeiger, s = L.seiten;
    const wrap = h("div", "pv pv--" + size + (s ? " pv--seite pv--" + s.id : ""));
    wrap.setAttribute("role", "img");
    wrap.setAttribute("aria-label", "Beispielprofil mit " + partIds.filter((id) => byId[id]).map((id) => byId[id].name).join(", "));
    colors(wrap, d);
    const banner = h("div", "pv__banner" + (d && IMG[d.id] ? " pv__banner--" + IMG[d.id].art : ""));
    if (d && IMG[d.id]) banner.append(designImg(d, "pv__img"));
    wrap.append(banner);
    if (o) wrap.append(hide(h("div", "pv__ov gl--" + o.id)));
    if (z && withBlocks) wrap.append(hide(h("div", "pv__cursor gl--zeiger gl--" + z.id)));
    const body = h("div", "pv__body");
    body.append(hide(h("div", "pv__ava" + (f ? " pv__ava--" + f.id : ""), "L")));
    const who = h("div");
    const nm = h("div", "pv__name" + (L.schrift ? " t-" + L.schrift.id : "") + (L.effekt ? " t-" + L.effekt.id : ""), "Lena Hartmann");
    who.append(nm, h("div", "pv__url", "xyntal.com/lena"));
    body.append(who);
    if (L.musik) {
      const play = h("div", "pv__play");
      play.append(hide(h("span", "pv__play-i", "▶")), document.createTextNode("Abspielen"));
      body.append(play);
    }
    if (withBlocks) body.append(layoutBlocks(s));
    wrap.append(body);
    return wrap;
  };
  // Inhalt unter dem Namen, je nach Profilseite anders aufgebaut
  const layoutBlocks = (s) => {
    const many = (cls, n, child) => { const box = h("div", cls); for (let i = 0; i < n; i++) box.append(h("div", child)); return box; };
    if (s && s.id === "s-karte") return many("pv__links", 3, "pv__link");
    if (s && s.id === "s-portfolio") return many("pv__tiles", 6, "pv__tile");
    if (s && s.id === "s-magazin") return many("pv__lines", 5, "pv__line");
    return many("pv__blocks", 2, "pv__block");
  };
  const partChips = (partIds) => {
    const ul = h("ul", "chips-sm");
    partIds.filter((id) => byId[id]).forEach((id) => {
      const p = byId[id];
      const li = h("li", "chip-sm" + (p.bald ? " chip-sm--bald" : ""), shortName(p));
      if (p.bald) li.append(h("span", "sr", " (bald)"));
      ul.append(li);
    });
    return ul;
  };

  const catLabel = (p) => (CATS[p.k] + (p.bald ? " · bald" : p.tag === "neu" ? " · neu" : "")).toUpperCase();
  const statusEl = (p, big) => {
    if (p.bald) return h("span", "status status--bald" + (big ? " status--big" : ""), "Bald verfügbar");
    const a = h("a", "status status--paket" + (big ? " status--big" : ""), "Im Gestaltungspaket");
    a.href = "#pakete";
    a.addEventListener("click", (e) => { e.preventDefault(); if (detail.open) closeDetail(false); goTo("pakete"); });
    return a;
  };

  // ---------- Hero ----------
  const heroBox = $("hero-pv");
  // Die Karte rechts im Hero: eine voll gestaltete Xyntal-Karte (Aufbau wie die echte Karte: Profilbild, Name,
  // Rolle, Ort, Satz, Zeit/Erfahrung, Abzeichen, „Sucht“, Adresse). Rahmen mit wanderndem Lichtrand, Nordlicht als
  // Hintergrund, Sterne, Edition-Schrift mit Schimmer, rundes Profilbild. Kippt leicht mit der Maus.
  const HERO_PARTS = ["kirsch", "schimmer"];
  const NS = "http://www.w3.org/2000/svg";
  const svgUse = (cls, ref) => {
    const sv = document.createElementNS(NS, "svg");
    sv.setAttribute("class", cls);
    sv.setAttribute("aria-hidden", "true");
    const u = document.createElementNS(NS, "use");
    u.setAttribute("href", ref);
    sv.append(u);
    return sv;
  };
  // Kirschblüten-Zweig, der außen um eine Ecke der Karte wächst (Blüte wie im Kirschblüten-Design des Gestaltungspakets)
  const PETAL = "M0,0 C-7,-6 -6,-15 0,-17 L1,-14 L2,-17 C7,-15 7,-6 0,0Z";
  // Verläufe je Zweig mit eigener ID (xc-pe-1, xc-br-1, …): feste IDs wären im Dokument mehrfach vergeben
  let branchN = 0;
  const sakuraBranch = (cls) => {
    const n = ++branchN, pe = "xc-pe-" + n, br = "xc-br-" + n;
    const sv = document.createElementNS(NS, "svg");
    sv.setAttribute("class", cls);
    sv.setAttribute("viewBox", "0 0 170 170");
    sv.setAttribute("aria-hidden", "true");
    const el = (tag, attrs, parent) => {
      const e = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
      (parent || sv).append(e);
      return e;
    };
    const defs = el("defs", {});
    const rg = el("radialGradient", { id: pe, cx: "0.5", cy: "0.9", r: "0.9" }, defs);
    [["0", "#FFFFFF"], ["0.45", "#FFD3E4"], ["1", "#FF7FAE"]].forEach(([o, c]) => el("stop", { offset: o, "stop-color": c }, rg));
    const lg = el("linearGradient", { id: br, x1: "0", y1: "1", x2: "1", y2: "0" }, defs);
    [["0", "#3B1D16"], ["1", "#8A5442"]].forEach(([o, c]) => el("stop", { offset: o, "stop-color": c }, lg));
    // Ast entlang der Kartenecke, dazu kleine Seitenzweige. Er endet innerhalb der Grafik, sonst wird er am Rand
    // der Grafik gerade abgeschnitten und sieht aus wie ein abgebrochener Kartenrand (nico 08.12.)
    el("path", { d: "M138,16 C116,17 90,20 62,18 C36,17 18,34 18,62 C18,90 20,116 17,138", fill: "none", stroke: "url(#" + br + ")", "stroke-width": "4.2", "stroke-linecap": "round" });
    el("path", { d: "M152,13 C146,14 142,15 138,16 M17,138 C16,144 15,148 14,153", fill: "none", stroke: "url(#" + br + ")", "stroke-width": "2", "stroke-linecap": "round" });
    ["M110,18 C116,8 124,4 132,3", "M52,22 C44,10 36,6 28,6", "M18,72 C8,78 4,88 3,96", "M19,124 C28,132 32,140 33,150"].forEach((d) =>
      el("path", { d, fill: "none", stroke: "url(#" + br + ")", "stroke-width": "2", "stroke-linecap": "round" }));
    [["132 4", 0.75, 0], ["96 15", 1.05, 1], ["58 17", 1.35, 2], ["30 30", 1.55, 3], ["28 7", 0.8, 4], ["17 70", 1.15, 5], ["4 96", 0.7, 6], ["19 112", 0.95, 7], ["33 150", 0.8, 8]].forEach(([pos, sc, i]) => {
      const g = el("g", { transform: "translate(" + pos + ") scale(" + sc + ")" });
      const b = el("g", { class: "xc__bloom" }, g);
      b.style.setProperty("--d", (-i * 0.7).toFixed(1) + "s");
      for (let k = 0; k < 5; k++) el("path", { d: PETAL, fill: "url(#" + pe + ")", transform: "rotate(" + k * 72 + ")" }, b);
      [[0, -6], [4.2, -4.2], [6, 0], [4.2, 4.2], [0, 6], [-4.2, 4.2], [-6, 0], [-4.2, -4.2]].forEach(([x, y]) => {
        el("line", { x1: "0", y1: "0", x2: String(x), y2: String(y), stroke: "#E0457B", "stroke-width": "0.8" }, b);
        el("circle", { cx: String(x), cy: String(y), r: "1.1", fill: "#FFE27A" }, b);
      });
      el("circle", { r: "2.2", fill: "#FFE27A" }, b);
    });
    // Knospen
    [["120 10", 30], ["72 20", -20], ["16 48", 200], ["15 140", 160]].forEach(([pos, r]) =>
      el("ellipse", { cx: "0", cy: "0", rx: "3", ry: "5", fill: "#F7A8C4", transform: "translate(" + pos + ") rotate(" + r + ")" }));
    return sv;
  };
  const heroCard = () => {
    const xc = h("div", "xc xc--sakura");
    xc.setAttribute("role", "img");
    xc.setAttribute("aria-label", "Beispielkarte von Lena Hartmann im Design Kirschblüte: Roségold-Rahmen mit Holo-Folie, Kirschblüten-Banner, fallende Blütenblätter, eigene Edition-Schrift, Schimmer und rundem Profilbild");
    const frame = h("div", "xc__frame");
    const card = h("div", "xc__card");
    const bg = h("div", "xc__bg");
    bg.append(designImg(byId.kirsch, "xc__bgimg"), h("div", "xc__aur"));
    const stars = h("div", "xc__stars");
    // Fallende Blütenblätter über die ganze Karte
    [[4, 11, 0, 1], [12, 14, 5, 0], [21, 12, 2.5, 2], [29, 16, 8, 1], [38, 13, 1, 0], [46, 15, 6.5, 2], [55, 12, 3.5, 1], [63, 17, 9.5, 0], [71, 13, 0.5, 2], [79, 15, 7, 1], [87, 12, 4, 0], [95, 16, 10.5, 2], [17, 18, 12, 0], [59, 19, 13.5, 1]]
      .forEach(([x, t, d, k]) => {
        const m = h("span", "xc__petal xc__petal--" + k);
        m.style.setProperty("--x", x + "%");
        m.style.setProperty("--t", t + "s");
        m.style.setProperty("--d", -d + "s");
        stars.append(m);
      });
    const sheen = h("div", "xc__sheen");
    const avaWrap = h("div", "xc__ava-wrap");
    avaWrap.append(h("div", "xc__ring"));
    const ava = h("div", "xc__ava", "LH");
    avaWrap.append(ava);
    const nameRow = h("div", "xc__name-row");
    const ver = h("span", "xc__ver");
    ver.append(icon("check"));
    nameRow.append(h("span", "xc__name t-schimmer", "Lena Hartmann"), ver);
    const sig = h("div", "xc__sig", "Lena");
    const role = h("div", "xc__role", "Produktdesign · Fortgeschritten");
    const loc = h("div", "xc__loc");
    loc.append(icon("pin"), document.createTextNode("Leipzig · Remote"));
    const quote = h("p", "xc__quote", "Ich baue eine App für Bergtouren, mit Karten, die auch ohne Netz funktionieren.");
    const stats = h("div", "xc__stats");
    const st1 = h("div", "xc__stat");
    const bar = h("div", "xc__bar");
    bar.append(h("span", "xc__bar-fill"));
    st1.append(h("span", "xc__stat-k", "Zeit"), h("span", "xc__stat-v", "20 Std./Woche"), bar);
    const st2 = h("div", "xc__stat");
    const seg = h("div", "xc__seg");
    for (let i = 0; i < 4; i++) seg.append(h("span", i < 3 ? "on" : ""));
    st2.append(h("span", "xc__stat-k", "Erfahrung"), h("span", "xc__stat-v", "5 Jahre"), seg);
    stats.append(st1, st2);
    const medals = h("div", "xc__medals");
    [["hot-pick-5", "Supernova"], ["wegbereiter-4", "Pack Leader"], ["uhrwerk-3", "Chronomaster"]].forEach(([f, n]) => {
      const m = h("span", "xc__medal");
      const im = document.createElement("img");
      im.src = "/img/abzeichen/" + f + ".webp";
      im.width = 64; im.height = 64; im.alt = ""; im.decoding = "async";
      m.append(im, h("span", "xc__medal-n", n));
      medals.append(m);
    });
    const seek = h("div", "xc__seek");
    seek.append(h("span", "", "Sucht"), h("b", "", "Mitgründerin für Technik"));
    const foot = h("div", "xc__foot");
    foot.append(h("span", "xc__url", "xyntal.com/lena"), svgUse("xc__mark", "#mark"));
    card.append(bg, stars, avaWrap, nameRow, role, loc, medals, quote, sig, stats, seek, foot,
      h("div", "xc__holo"), h("div", "xc__glit"), h("div", "xc__sweep"), sheen);
    frame.append(card);
    const float = h("div", "xc__float");
    float.append(h("div", "xc__rim"), frame, sakuraBranch("xc__branch xc__branch--tl"), sakuraBranch("xc__branch xc__branch--br"));
    xc.append(float);
    // Leicht kippen und Glanz der Maus nach, nur mit Maus und ohne „weniger Bewegung“
    if (window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) {
      xc.addEventListener("pointermove", (e) => {
        const r = xc.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        xc.style.setProperty("--ry", ((px - 0.5) * 8).toFixed(2) + "deg");
        xc.style.setProperty("--rx", ((0.5 - py) * 6).toFixed(2) + "deg");
        xc.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
        xc.style.setProperty("--my", (py * 100).toFixed(1) + "%");
        xc.classList.add("is-tilt");
      });
      xc.addEventListener("pointerleave", () => {
        xc.classList.remove("is-tilt");
        ["--rx", "--ry"].forEach((k) => xc.style.setProperty(k, "0deg"));
      });
    }
    return [hide(h("div", "hero__glow")), xc];
  };
  heroBox.append(...heroCard(), partChips(HERO_PARTS));

  // ---------- Neu im Store ----------
  const newRow = $("neu-liste");
  newRow.replaceChildren(...ITEMS.filter((p) => p.tag === "neu").map((p) => {
    const li = h("li", "mini-li");
    const b = btn("mini");
    b.setAttribute("aria-label", "Details zu " + p.name + (p.bald ? ", bald verfügbar" : ""));
    const info = h("span", "mini__info");
    info.append(h("span", "mini__cat mono", SHORT[p.k]), h("span", "mini__name", p.name),
      h("span", "mini__st" + (p.bald ? " mini__st--bald" : ""), p.bald ? "Bald verfügbar" : "Im Gestaltungspaket"));
    b.append(art(p, "s"), info);
    b.addEventListener("click", () => openDetail(p.id, b));
    li.append(b);
    return li;
  }));

  // ---------- Pakete ----------
  // Cover eines Design-Sets: Yoru-Grund, doppelte Goldlinie, Kirschblüten-Zweige an zwei Ecken, Farbpalette (nur Deko)
  const packCover = (k) => {
    const c = hide(h("div", "pack__cover pack__cover--" + k.id));
    const dots = h("div", "pack__swatches");
    ["yoru", "beni", "sakura", "kin"].forEach((n) => dots.append(h("span", "pack__sw pack__sw--" + n)));
    c.append(sakuraBranch("pack__branch pack__branch--tl"), sakuraBranch("pack__branch pack__branch--br"), dots);
    return c;
  };
  $("pakete-liste").replaceChildren(...PACKS.map((k) => {
    const card = h("article", "pack" + (k.featured ? " pack--featured" : "") + (k.bald ? " pack--bald" : "") + (k.set ? " pack--set pack--" + k.id : ""));
    card.setAttribute("aria-labelledby", "pack-" + k.id);
    card.dataset.pack = k.id;
    const top = h("div", "pack__top");
    top.append(h("span", "mono pack__kicker", k.kicker),
      k.set ? h("span", "badge badge--set", "IM GESTALTUNGSPAKET")
        : h("span", "badge" + (k.bald ? " badge--bald" : " badge--now"), k.bald ? "BALD" : "JETZT IM PROFIL"));
    const title = h("h3", "pack__name", k.name);
    title.id = "pack-" + k.id;
    const list = h("ul", "checks");
    k.items.forEach((t) => { const li = h("li"); li.append(icon("check", "checks__i"), document.createTextNode(t)); list.append(li); });
    const price = h("div", "pack__price");
    if (k.bald) {
      price.append(h("span", "pack__p pack__p--bald", "Bald verfügbar"), h("span", "pack__sub", "Noch nicht erhältlich. Merk es dir für später."));
    } else if (k.set) {
      price.append(h("span", "pack__p pack__p--set", "Im Gestaltungspaket"), h("span", "pack__sub", k.note));
    } else {
      price.append(h("span", "pack__p", "Preis siehst du im Profil"), h("span", "pack__sub", "Gekauft wird in deinem Profil auf xyntal.com unter „Aussehen“."));
    }
    let action;
    if (k.bald) {
      action = merkBtn(k.id, "block");
    } else if (k.set) {
      action = h("div", "pack__acts");
      const a = h("a", "btn btn--primary btn--block");
      a.href = DESIGNS;
      a.append(document.createTextNode("Im Profil anprobieren "), hide(h("span", "arr", "→")));
      action.append(a, merkBtn(k.id, "block"));
    } else {
      action = h("a", "btn btn--primary btn--block");
      action.href = PROFIL;
      action.append(document.createTextNode("Im Profil kaufen "), hide(h("span", "arr", "→")));
    }
    card.append(...(k.set ? [packCover(k)] : []), top, title, h("p", "pack__desc", k.desc), list, price, action);
    return card;
  }));

  // ---------- Looks ----------
  $("looks-liste").replaceChildren(...LOOKS.map((l) => {
    const card = h("article", "look");
    card.setAttribute("aria-labelledby", "look-" + l.id);
    const body = h("div", "look__body");
    const head = h("div", "look__head");
    const t = h("h3", "look__name", l.name);
    t.id = "look-" + l.id;
    head.append(t, h("span", "mono look__mood", l.mood));
    const foot = h("div", "look__foot");
    const st = h("div", "look__st");
    st.append(l.bald ? h("span", "status status--bald", "Bald verfügbar") : statusEl(l), h("span", "look__note", l.parts.length + " Teile zusammen"));
    foot.append(st, merkBtn(l.id, "pill"));
    body.append(head, partChips(l.parts), foot);
    card.append(preview(l.parts, "m", false), body);
    return card;
  }));

  // ---------- Einzelteile: Suche, Stil, Kategorie, Sortierung ----------
  const state = { filter: "alle", stil: "alle", sort: "beliebt", query: "" };
  const qTop = $("q-top"), qShop = $("q-shop"), sortSel = $("sort"), grid = $("grid"), result = $("result"), empty = $("leer");
  const SORTERS = {
    beliebt: (a, b) => a.pop - b.pop,
    neu: (a, b) => (b.tag === "neu") - (a.tag === "neu") || a.i - b.i,
    name: (a, b) => a.name.localeCompare(b.name, "de"),
  };

  // Chips einmal bauen, danach nur aria-pressed und Zahlen ändern (Fokus bleibt erhalten)
  const catChips = $("kat");
  const catDefs = [["alle", "Alle"], ...Object.keys(CATS).map((k) => [k, CATS[k]])];
  const catBtns = catDefs.map(([id, label]) => {
    const b = btn("chip");
    const n = h("span", "chip__n");
    b.append(document.createTextNode(label + " "), n);
    b.addEventListener("click", () => { state.filter = id; render(); });
    catChips.append(b);
    return { id, b, n };
  });
  const stilBox = $("stil");
  const stilBtns = [["alle", "Alle Stile"], ["s", "Schlicht"], ["v", "Ausgefallen"]].map(([id, label]) => {
    const b = btn("seg", label);
    b.addEventListener("click", () => { state.stil = id; render(); });
    stilBox.append(b);
    return { id, b };
  });

  const card = (p) => {
    const a = h("article", "card");
    a.dataset.id = p.id;
    // Das Bild öffnet per Maus ebenfalls die Details; für Tastatur und Screenreader genügt der Augen-Knopf
    const open = btn("card__art");
    open.tabIndex = -1;
    open.setAttribute("aria-hidden", "true");
    open.append(art(p, "m"));
    const body = h("div", "card__body");
    const foot = h("div", "card__foot");
    const acts = h("div", "card__acts");
    const eye = btn("icon-btn");
    eye.setAttribute("aria-label", "Details zu " + p.name);
    eye.append(icon("eye"));
    eye.addEventListener("click", () => openDetail(p.id, eye));
    open.addEventListener("click", () => openDetail(p.id, eye));
    acts.append(eye, merkBtn(p.id, "icon"));
    foot.append(statusEl(p), acts);
    body.append(h("p", "card__cat mono", catLabel(p)), h("h3", "card__name", p.name), h("p", "card__desc", p.desc), foot);
    a.append(open, body);
    return a;
  };

  const render = () => {
    const raw = state.query.trim();
    const searched = ITEMS.filter((p) => matches(p, raw) && (state.stil === "alle" || p.st === state.stil));
    catBtns.forEach(({ id, b, n }) => {
      b.setAttribute("aria-pressed", state.filter === id ? "true" : "false");
      n.textContent = String(id === "alle" ? searched.length : searched.filter((p) => p.k === id).length);
    });
    stilBtns.forEach(({ id, b }) => b.setAttribute("aria-pressed", state.stil === id ? "true" : "false"));
    const list = searched.filter((p) => state.filter === "alle" || p.k === state.filter).sort(SORTERS[state.sort] || SORTERS.beliebt);
    grid.replaceChildren(...list.map(card));
    result.textContent = list.length + (list.length === 1 ? " Teil" : " Teile") + (raw ? " für „" + raw + "“" : "");
    empty.hidden = list.length > 0;
    grid.hidden = list.length === 0;
  };

  const setQuery = (v, from) => {
    state.query = v;
    if (from !== qTop) qTop.value = v;
    if (from !== qShop) qShop.value = v;
    render();
  };
  qTop.addEventListener("input", () => setQuery(qTop.value, qTop));
  qShop.addEventListener("input", () => setQuery(qShop.value, qShop));
  $("suche-top").addEventListener("submit", (e) => { e.preventDefault(); $("shop").scrollIntoView({ block: "start" }); });
  sortSel.addEventListener("change", () => { state.sort = sortSel.value; render(); });
  $("leer-reset").addEventListener("click", () => {
    state.filter = "alle"; state.stil = "alle";
    setQuery("", null);
    qShop.focus();
  });

  // ---------- Detailansicht ----------
  const detail = $("detail");
  const dTabs = { bild: $("tab-bild"), profil: $("tab-profil") };
  const dPanels = { bild: $("panel-bild"), profil: $("panel-profil") };
  let opener = null, current = null;

  const setTab = (name, focus) => {
    Object.keys(dTabs).forEach((k) => {
      const on = k === name;
      dTabs[k].setAttribute("aria-selected", on ? "true" : "false");
      dTabs[k].tabIndex = on ? 0 : -1;
      dPanels[k].hidden = !on;
    });
    if (focus) dTabs[name].focus();
  };
  dTabs.bild.addEventListener("click", () => setTab("bild"));
  dTabs.profil.addEventListener("click", () => setTab("profil"));
  $("tabs").addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const now = dTabs.bild.getAttribute("aria-selected") === "true" ? "bild" : "profil";
    const next = e.key === "Home" ? "bild" : e.key === "End" ? "profil" : now === "bild" ? "profil" : "bild";
    setTab(next, true);
  });

  const matchesFor = (dp) => {
    const seen = {}, out = [];
    ITEMS.filter((p) => p.k !== dp.k && p.st === dp.st && p.k !== "musik").sort((a, b) => a.pop - b.pop)
      .forEach((p) => { if (!seen[p.k] && out.length < 3) { seen[p.k] = 1; out.push(p); } });
    return out;
  };

  const fillDetail = (id) => {
    const p = byId[id];
    current = id;
    $("d-cat").textContent = catLabel(p);
    $("d-name").textContent = p.name;
    $("d-desc").textContent = p.desc;

    $("d-art").replaceChildren(art(p, "l"));
    $("d-art-note").textContent = IMG[p.id] ? "Vorschaubild des Designs."
      : p.bald ? "Entwurf. Das fertige Teil kann noch anders aussehen."
      : "Vereinfachte Darstellung. In deinem Profil siehst du es in echt.";
    const base = p.st === "s" ? ["schiefer"] : ["nord"];
    $("d-pv-note").textContent = p.bald ? "Entwurf. Das fertige Teil kann noch anders aussehen." : "";
    $("d-pv-note").hidden = !p.bald;
    $("d-pv").replaceChildren(preview(p.k === "designs" ? [p.id] : base.concat([p.id]), "l", true));

    const buy = $("d-buy");
    const acts = h("div", "detail__acts");
    if (!p.bald) {
      const a = h("a", "btn btn--primary");
      a.href = PROFIL;
      a.append(document.createTextNode("Im Profil kaufen "), hide(h("span", "arr", "→")));
      acts.append(a);
    }
    acts.append(merkBtn(p.id, "pill"));
    buy.replaceChildren(statusEl(p, true), acts);
    $("d-note").textContent = p.bald
      ? "Noch nicht erhältlich. Merk es dir, dann findest du es in deiner Merkliste wieder."
      : "Einzeln kaufen geht nicht. Du bekommst es mit dem Gestaltungspaket, das du in deinem Profil unter „Aussehen“ kaufst.";

    // Echte Teile nennen nur echte Pakete, sonst wirkt das Teil wie „kommt noch“
    const packs = PACKS.filter((k) => k.cover.includes(p.id) && (p.bald || !k.bald)).sort((a, b) => Number(a.bald) - Number(b.bald));
    $("d-packs-sec").hidden = packs.length === 0;
    $("d-packs").replaceChildren(...packs.map((k) => {
      const li = h("li");
      const a = h("a", "pill-link", k.name + (k.bald ? " · bald" : p.bald ? " · sobald fertig" : ""));
      a.href = "#pakete";
      a.addEventListener("click", (e) => { e.preventDefault(); closeDetail(false); goTo("pakete"); });
      li.append(a);
      return li;
    }));

    $("d-matches").replaceChildren(...matchesFor(p).map((m) => {
      const li = h("li", "match");
      const thumb = btn("match__thumb");
      thumb.setAttribute("aria-label", "Details zu " + m.name);
      thumb.append(art(m, "xs"));
      thumb.addEventListener("click", () => { fillDetail(m.id); $("d-name").focus(); });
      const info = h("div", "match__info");
      info.append(h("div", "match__name", m.name), h("div", "match__cat", SHORT[m.k] + " · " + (m.bald ? "bald" : "im Paket")));
      li.append(thumb, info, merkBtn(m.id, "icon"));
      return li;
    }));
    setTab("bild");
    detail.querySelector(".detail__in").scrollTop = 0;
  };

  let returnFocus = true;
  const openDetail = (id, from) => {
    if (!byId[id]) return;
    closeMerk(false);
    opener = from || document.activeElement;
    returnFocus = true;
    fillDetail(id);
    if (!detail.open) detail.showModal();
    $("d-name").focus();
  };
  const closeDetail = (back) => { returnFocus = back !== false; detail.close(); };
  detail.addEventListener("close", () => {
    current = null;
    if (returnFocus && opener && opener.isConnected) opener.focus();
    else if (returnFocus) { const c = grid.querySelector(".card__art"); if (c) c.focus(); }
  });
  $("d-close").addEventListener("click", () => closeDetail(true));
  detail.addEventListener("click", (e) => { if (e.target === detail) closeDetail(true); });

  syncMerk();
  render();
})();
