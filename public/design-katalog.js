// Ein Artikel-Modell für Store (/store) und Design-Overlay im Profil (design-overlay.js).
// Quellen: Profil-Designs der Engine (XyntalCosmetics: cosmetics.json, cosmetics-code.js, cosmetics-kollektionen.js),
// das Aussehen der Seite (XyntalLook.OPTIONS: Schrift, Text-Effekt, Overlay, Mauszeiger, Aufbau) und Pakete als Bundles.
// Karten-Vorlagen kommen im Store dazu (list_card_templates), sie sind eigene Artikel mit eigener Seite (/vorlagen/<kurzname>).
//
// Artikel: { id, typ, name, blurb, kategorie, kollektion, packId, preis ('frei' | 'paket' | 'einzeln'), status ('live' | 'entwurf'),
//            seltenheit ('basis' | 'premium' | 'kollektion'), ebene, slot, value, areas, animated, items (Bundle) }
// Sichtbar ist für Nicht-Admins nur status 'live'; maßgeblich ist der Server (get_cosmetics_access, card_look_clean).
// preis 'einzeln': Profilseiten-Designs (look.layout mit Stufe 'item' in XyntalLook.OPTIONS), einzeln gekauft
// (POST /billing/design-item/checkout), nicht im Gestaltungspaket; Besitz: get_my_design_items.
//
//   XyntalKatalog.TYPES / LAYERS / SLOTS     feste Listen (Reihenfolge = Ebenen-Modell, unten nach oben)
//   XyntalKatalog.build(X)                    alle Artikel aus Engine + Aussehen (einmal je Seite)
//   XyntalKatalog.access()                    Promise {admin, live[], draft[]} vom Server (mit Rückfall)
//   XyntalKatalog.index(list) / search(idx, q)  Suchindex einmal bauen, Suche mit Tippfehlern und Synonymen
//   XyntalKatalog.thumb(a, opts) / paint(scope, X)  Vorschau-Markup und Füllen mit der Engine
(() => {
  "use strict";
  if (window.XyntalKatalog) return;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Artikel-Typen (Kategorien im Store)
  const TYPES = [
    { key: "design", label: "Designs", one: "Design", blurb: "Farbwelten und Banner für Karte und Profil." },
    { key: "rahmen", label: "Rahmen", one: "Rahmen", blurb: "Ein Rand um deine Karte, außen herum, nie über dem Inhalt." },
    { key: "dekoration", label: "Avatar-Dekos", one: "Avatar-Deko", blurb: "Ein ruhiger Schmuck um dein Profilbild." },
    { key: "effekt", label: "Effekte", one: "Effekt", blurb: "Spielt einmal beim Öffnen deiner Karte und verschwindet dann." },
    { key: "plakette", label: "Namensschilder", one: "Namensschild", blurb: "Ein Motiv hinter deinem Namen in Listen und Chats." },
    { key: "schriftart", label: "Schriften", one: "Schrift", blurb: "Die Schrift deiner Seite xyntal.com/name." },
    { key: "animation", label: "Animationen", one: "Animation", blurb: "Bewegung für Namen und Seite, ruhig und abschaltbar." },
    { key: "profilseite", label: "Profilseiten", one: "Profilseite", blurb: "Ganze Designs für deine Seite xyntal.com/name, einzeln zu kaufen." },
    { key: "vorlage", label: "Karten-Vorlagen", one: "Karten-Vorlage", blurb: "Fertige Looks von Xyntal und der Community." },
    { key: "bundle", label: "Bundles", one: "Bundle", blurb: "Alle Teile einer Kollektion, aufeinander abgestimmt." },
  ];
  const TYPE = Object.fromEntries(TYPES.map((t) => [t.key, t]));

  // Ebenen-Modell (unten nach oben). Gleiche Reihenfolge wie die z-Stufen in cosmetics.css.
  const LAYERS = [
    { key: "hintergrund", label: "Hintergrund", slots: ["theme"] },
    { key: "banner", label: "Banner", slots: ["banner"] },
    { key: "karte", label: "Karte", slots: ["frame"] },
    { key: "schrift", label: "Schrift", slots: ["font", "fx"] },
    { key: "avatar", label: "Avatar-Rahmen", slots: ["deco"] },
    { key: "effekte", label: "Effekte", slots: ["effect", "overlay"] },
    { key: "dekoration", label: "Dekoration", slots: ["plate", "bubble"] },
  ];
  // Plätze im look. engine: Teil-Typ der Engine; look: Schlüssel aus XyntalLook.OPTIONS; none: Wert für „Keins“
  const SLOTS = {
    theme: { label: "Farbwelt", engine: "theme", typ: "design", layer: "hintergrund" },
    banner: { label: "Banner", engine: "banner", typ: "design", layer: "banner" },
    frame: { label: "Rahmen", engine: "frame", typ: "rahmen", layer: "karte" },
    font: { label: "Schrift", look: "font", typ: "schriftart", layer: "schrift", none: "sans" },
    fx: { label: "Text-Effekt", look: "fx", typ: "animation", layer: "schrift", none: "none" },
    deco: { label: "Avatar-Deko", engine: "avatarDecoration", typ: "dekoration", layer: "avatar" },
    effect: { label: "Profil-Effekt", engine: "profileEffect", typ: "effekt", layer: "effekte" },
    overlay: { label: "Seiten-Ebene", look: "overlay", typ: "animation", layer: "effekte", none: "none" },
    plate: { label: "Namensschild", engine: "nameplate", typ: "plakette", layer: "dekoration" },
    bubble: { label: "Nachrichten", engine: "messageStyle", typ: "design", layer: "dekoration" },
    // nur im Store (angewendet im Aussehen der Seite, /profil#aussehen)
    cursor: { label: "Mauszeiger", look: "cursor", typ: "design", layer: "seite", none: "default" },
    layout: { label: "Aufbau der Seite", look: "layout", typ: "design", layer: "seite", none: "standard" },
  };
  const SLOT_BY_ENGINE = Object.fromEntries(Object.entries(SLOTS).filter(([, s]) => s.engine).map(([k, s]) => [s.engine, k]));
  const LOOK_BLURB = {
    font: { serif: "Klassische Serifen, ruhig und lesbar.", display: "Breit und plakativ für Namen und Überschriften.", mono: "Monospace wie im Code-Editor.",
      rounded: "Weiche, runde Formen.", mincho: "Japanische Mincho-Schrift, fein und elegant.", sans: "Die klare Standardschrift." },
    fx: { gradient: "Dein Name in einem ruhigen Farbverlauf.", shimmer: "Ein langsamer Lichtschimmer über dem Namen.", glow: "Ein dezentes Leuchten um den Namen.",
      type: "Der Name tippt sich einmal wie auf der Schreibmaschine." },
    overlay: { snow: "Leiser Schneefall über deiner Seite.", stardust: "Feiner Sternenstaub, der langsam treibt.", grain: "Analoges Filmkorn.",
      rain: "Feiner Regen hinter dem Inhalt.", fireflies: "Ein paar Glühwürmchen im Dunkeln.", scanlines: "Zeilen wie auf einem alten Monitor." },
    cursor: { dot: "Ein kleiner Punkt folgt deinem Zeiger.", ring: "Ein feiner Ring folgt deinem Zeiger.", glow: "Ein weicher Lichtschein unter dem Zeiger." },
    layout: { karte: "Deine Seite als große Visitenkarte.", portfolio: "Projekte und Links im Raster.", magazin: "Lange Texte in Magazin-Optik.",
      buehne: "Großer Auftritt, Name und Bild im Mittelpunkt.",
      aurum: "Dunkel und golden: ein Lichtkegel folgt der Maus, eine gezeichnete Goldlinie unter deinem Namen, deine Skills als Laufband, Links als schimmernde Projektkarten.",
      atelier: "Hell wie ein Atelier: große Serifenschrift, eine schwebende Polaroid-Collage und ein Projekt-Index, dessen Vorschaukarte der Maus folgt.",
      horizon: "Kino für deine Seite: Der Vorhang öffnet sich beim Laden, feines Filmkorn, deine Links als Filmstreifen zum seitlichen Blättern." },
  };
  const ITEM_BLURB = {
    theme: "Färbt Karte und Profil in einer abgestimmten Farbwelt.",
    banner: "Ein Bild oder Motiv oben auf Karte und Profil.",
    frame: "Ein Rahmen außen um die Karte.",
    avatarDecoration: "Schmückt dein Profilbild, ohne es zu verdecken.",
    profileEffect: "Spielt einmal, wenn jemand deine Karte öffnet.",
    nameplate: "Motiv hinter deinem Namen in Mitgliederliste und Chat.",
    messageStyle: "Form und Farbe deiner Nachrichten.",
  };

  // ---------- Artikel bauen ----------
  // Aus Store und Editor genommen (nico 09.12.: „alles außer unten links entfernen“, nur Kirschblüte bleibt). Nichts gelöscht:
  // Teile, die schon jemand trägt, zeigt die Engine weiter; wieder aufnehmen = Kennung hier streichen.
  const HIDDEN_PACKS = new Set(["pack.aurora", "pack.nordlicht", "pack.neon-city", "pack.glut", "pack.schiefer", "pack.papier", "pack.goldader", "pack.tiefsee"]);
  function build(X) {
    const out = [];
    const packs = (X ? X.packs() : []).filter((p) => !HIDDEN_PACKS.has(p.id));
    const hiddenItems = new Set((X ? X.packs() : []).filter((p) => HIDDEN_PACKS.has(p.id)).flatMap((p) => p.items));
    const packOf = new Map();
    for (const p of packs) for (const id of p.items) packOf.set(id, p);
    for (const it of X ? X.list() : []) {
      const slot = SLOT_BY_ENGINE[it.type];
      if (!slot || (hiddenItems.has(it.id) && !packOf.has(it.id))) continue;
      const p = (it.packId && packs.find((x) => x.id === it.packId)) || packOf.get(it.id) || null;
      const kol = p && p.collection ? p.collection : "";
      const isKol = /^kol\./.test(it.id);
      out.push({
        id: it.id, typ: SLOTS[slot].typ, name: it.name, blurb: ITEM_BLURB[it.type] || "",
        kategorie: TYPE[SLOTS[slot].typ].label, kollektion: kol, packId: p ? p.id : null, packName: p ? p.name : "",
        preis: "paket", status: X.isDraft(it.id) ? "entwurf" : "live", seltenheit: isKol ? "kollektion" : "premium",
        ebene: SLOTS[slot].layer, slot, value: it.id, areas: it.areas || [], animated: !!it.animated, engineType: it.type,
      });
    }
    for (const p of packs) {
      const items = p.items.filter((id) => X.get(id));
      if (items.length < 2) continue;
      out.push({
        id: p.id, typ: "bundle", name: p.name, blurb: p.blurb || `${items.length} Teile, aufeinander abgestimmt.`,
        kategorie: TYPE.bundle.label, kollektion: p.collection || "", packId: p.id, packName: p.name, preis: "paket",
        status: X.packDraft(p) ? "entwurf" : "live", seltenheit: /^kol\./.test(p.id) ? "kollektion" : "premium",
        ebene: "", slot: "", value: "", items, areas: [], animated: items.some((id) => (X.get(id) || {}).animated),
      });
    }
    const O = (window.XyntalLook && window.XyntalLook.OPTIONS) || {};
    for (const [slot, s] of Object.entries(SLOTS)) {
      if (!s.look || !O[s.look]) continue;
      for (const [value, label, tier] of O[s.look]) {
        if (value === s.none) continue;
        const item = tier === "item", typ = item ? "profilseite" : s.typ;
        out.push({
          id: `look.${s.look}.${value}`, typ, name: slot === "fx" ? `${label} (Name)` : slot === "overlay" ? label : label,
          blurb: (LOOK_BLURB[s.look] || {})[value] || "", kategorie: TYPE[typ].label, kollektion: "", packId: null, packName: "",
          preis: tier === "free" ? "frei" : item ? "einzeln" : "paket", status: "live", seltenheit: tier === "free" ? "basis" : "premium",
          ebene: s.layer, slot, value, areas: [], animated: item || (slot === "fx" ? value !== "glow" && value !== "gradient" : slot === "overlay" || slot === "cursor"),
          tags: item ? ["profilseite", "seite", "design", "einzeln"] : undefined,
        });
      }
    }
    return out;
  }

  // ---------- Freigabe vom Server ----------
  // get_cosmetics_access (Migration 20270108120000). Fehlt die Funktion noch (Migration nicht eingespielt), gilt der Katalog
  // (status im Code) und Admin laut eigener Profilzeile: so bleibt alles Alte für Nicht-Admins verborgen.
  let accessP = null;
  function access() {
    if (accessP) return accessP;
    const c = typeof sb !== "undefined" ? sb : null;
    if (!c) return (accessP = Promise.resolve({ admin: false, live: null, draft: null, source: "none" }));
    accessP = c.rpc("get_cosmetics_access").then(({ data, error }) => {
      if (error || !data || typeof data !== "object") throw error || new Error("leer");
      return { admin: data.admin === true, live: Array.isArray(data.live) ? data.live : null,
        draft: Array.isArray(data.draft) ? data.draft.map((d) => (d && d.id) || d).filter(Boolean) : null, status: data.draft, source: "server" };
    }).catch(async () => {
      let admin = false;
      try {
        const { data: s } = await c.auth.getSession();
        const uid = s && s.session && s.session.user && s.session.user.id;
        if (uid) {
          const { data } = await c.rpc("get_my_profile");
          const row = Array.isArray(data) ? data[0] : data;
          admin = !!(row && row.is_admin === true);
        }
      } catch { /* ohne Admin */ }
      return { admin, live: null, draft: null, source: "katalog" };
    });
    return accessP;
  }

  // ---------- Suche ----------
  const fold = (s) => String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  // Synonyme: Suchwort → Wörter, die im Index stehen
  const SYN = {
    border: "rahmen", frame: "rahmen", rand: "rahmen", umrandung: "rahmen",
    font: "schrift", fonts: "schrift", schriftart: "schrift", typo: "schrift", typografie: "schrift",
    deko: "avatar deko", dekoration: "avatar deko", avatar: "avatar deko", profilbild: "avatar deko", krone: "avatar deko",
    namensschild: "namensschild", nameplate: "namensschild", plakette: "namensschild", schild: "namensschild", name: "namensschild",
    theme: "farbwelt design", farbe: "farbwelt design", farben: "farbwelt design", hintergrund: "farbwelt design", design: "design",
    animation: "animation", animiert: "animation", bewegung: "animation", bewegt: "animation",
    effect: "effekt", effekte: "effekt", partikel: "effekt", funken: "effekt",
    bundle: "bundle", paket: "bundle", set: "bundle", kollektion: "bundle", collection: "bundle",
    vorlage: "vorlage", vorlagen: "vorlage", template: "vorlage", templates: "vorlage", look: "vorlage",
    winter: "frost schnee", kalt: "frost", eis: "frost", schnee: "schneefall frost", snow: "schneefall",
    nacht: "mitternacht nacht", night: "mitternacht", mond: "mitternacht mond", sterne: "mitternacht sternenstaub",
    abend: "daemmerung", sonnenuntergang: "daemmerung", sunset: "daemmerung", gruen: "jade", green: "jade", natur: "jade",
    rosa: "kirschbluete", sakura: "kirschbluete", pink: "kirschbluete", blau: "tiefsee frost", rot: "glut",
    kostenlos: "kostenlos", gratis: "kostenlos", free: "kostenlos",
    profil: "profilseite", profilseite: "profilseite", seite: "profilseite", page: "profilseite", portfolio: "profilseite aurum atelier horizon",
    kino: "horizon", film: "horizon", gold: "gold goldader aurum", hell: "atelier",
  };
  function index(list) {
    return list.map((a) => {
      const words = [a.name, TYPE[a.typ] ? TYPE[a.typ].label : "", TYPE[a.typ] ? TYPE[a.typ].one : "", a.kollektion, a.packName,
        SLOTS[a.slot] ? SLOTS[a.slot].label : "", a.preis === "frei" ? "kostenlos" : a.preis === "einzeln" ? "einzeln kaufen" : "", a.animated ? "animiert animation" : "", a.blurb,
        ...(a.tags || [])].join(" ");
      const name = fold(a.name);
      return { a, name, toks: [...new Set(fold(words).split(" ").filter(Boolean))] };
    });
  }
  // Abstand mit Vertauschung (Damerau), abgebrochen über max
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      let row = max + 1;
      for (let j = 1; j <= b.length; j++) {
        const c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        row = Math.min(row, d[i][j]);
      }
      if (row > max) return max + 1;
    }
    return d[a.length][b.length];
  }
  // Punkte eines Suchworts gegen einen Eintrag: Anfang > enthalten > Tippfehler
  function score1(q, e) {
    let best = 0;
    for (const t of e.toks) {
      if (t === q) best = Math.max(best, 10);
      else if (t.startsWith(q)) best = Math.max(best, 7);
      else if (q.length >= 4 && t.includes(q)) best = Math.max(best, 4);
      else if (q.length >= 4) {
        const max = q.length >= 7 ? 2 : 1;
        const dd = dist(q, t.slice(0, q.length + max), max);
        if (dd <= max) best = Math.max(best, 3 - dd);
      }
    }
    return best;
  }
  function search(idx, query) {
    const words = fold(query).split(" ").filter(Boolean);
    if (!words.length) return [];
    const res = [];
    for (const e of idx) {
      let total = 0, ok = true;
      for (const w of words) {
        let s = score1(w, e);
        if (SYN[w]) for (const alt of SYN[w].split(" ")) s = Math.max(s, score1(alt, e) - 1);
        if (!s) { ok = false; break; }
        total += s;
      }
      if (!ok) continue;
      if (e.name.startsWith(fold(query))) total += 6;
      res.push({ a: e.a, s: total });
    }
    return res.sort((x, y) => y.s - x.s || x.a.name.localeCompare(y.a.name, "de")).map((r) => r.a);
  }

  // ---------- Vorschau ----------
  // Markup ohne Engine; paint(scope, X) füllt [data-kv] danach mit den echten Teilen (statisch, ohne Bewegung,
  // außer data-kv-live, dann laufen Animationen, solange die Kachel sichtbar ist).
  const FONT_STACK = { sans: "Manrope, system-ui, sans-serif", serif: "Georgia, 'Iowan Old Style', serif", display: "Archivo, Manrope, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace", rounded: "ui-rounded, 'SF Pro Rounded', Nunito, Manrope, sans-serif", mincho: "'Shippori Mincho', Georgia, serif" };
  function thumb(a, o = {}) {
    const name = esc(o.name || "Mia");
    const cls = `kv kv--${esc(a.slot || a.typ)}${o.big ? " kv--big" : ""}`;
    const id = esc(a.value || a.id);
    switch (a.slot || a.typ) {
      case "theme": return `<span class="${cls}" aria-hidden="true"><span class="kv-card" data-kv="theme" data-kv-id="${id}"><b></b><i></i><i></i></span></span>`;
      case "frame": return `<span class="${cls}" aria-hidden="true"><span class="kv-card" data-kv="frame" data-kv-id="${id}"><b></b><i></i><i></i></span></span>`;
      case "banner": return `<span class="${cls}" aria-hidden="true"><span class="kv-strip" data-kv="banner" data-kv-id="${id}"></span></span>`;
      case "deco": return `<span class="${cls}" aria-hidden="true"><span class="kv-av" data-kv="deco" data-kv-id="${id}">${name[0]}</span></span>`;
      case "effect": return `<span class="${cls}" aria-hidden="true"><span class="kv-card is-sil" data-kv="effect" data-kv-id="${id}"><b></b><i></i><i></i></span></span>`;
      case "plate": return `<span class="${cls}" aria-hidden="true"><span class="kv-bar" data-kv="plate" data-kv-id="${id}"><span class="kv-dot"></span><b>${name}</b></span></span>`;
      case "bubble": return `<span class="${cls}" aria-hidden="true"><span class="kv-msg" data-kv="bubble" data-kv-id="${id}"><span>Hey!</span></span></span>`;
      case "font": return `<span class="${cls}" aria-hidden="true"><span class="kv-font" style="font-family:${esc(FONT_STACK[a.value] || "inherit")}">Aa<small>${name}</small></span></span>`;
      case "fx": return `<span class="${cls}" aria-hidden="true" data-look-fx="${id}"><span class="kv-fx"><span class="mc-name" style="--lk-len:${name.length}">${name}</span></span></span>`;
      case "overlay": return `<span class="${cls}" aria-hidden="true"><span class="kv-ov"><span class="lk-ov lk-ov--${id} lk-ov--in${o.live ? "" : " is-still"}" data-kv-ov></span></span></span>`;
      case "cursor": return `<span class="${cls}" aria-hidden="true"><span class="kv-cur kv-cur--${id}"><svg viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.6L10 19z"/></svg></span></span>`;
      case "layout": return `<span class="${cls}" aria-hidden="true"><span class="kv-lay kv-lay--${id}"><i></i><i></i><i></i><i></i></span></span>`;
      case "bundle": {
        const parts = (a.items || []).slice(0, 6).join(" ");
        return `<span class="${cls}" aria-hidden="true"><span class="kv-pack" data-kv="pack" data-kv-items="${esc(parts)}">
          <span class="kv-card" data-kv-part="card"><b></b><i></i><i></i></span>
          <span class="kv-av" data-kv-part="deco">${name[0]}</span>
          <span class="kv-bar" data-kv-part="plate"><b>${name}</b></span></span></span>`;
      }
      case "vorlage": return `<span class="${cls}" aria-hidden="true"><span class="kv-tpl" data-kv="tpl" data-kv-id="${id}"></span></span>`;
      default: return `<span class="${cls}" aria-hidden="true"></span>`;
    }
  }
  function paint(scope, X) {
    if (!X || !scope) return;
    scope.querySelectorAll("[data-kv]").forEach((el) => {
      if (el.dataset.kvDone) return;
      el.dataset.kvDone = "1";
      const kind = el.dataset.kv, id = el.dataset.kvId, still = { still: true, static: true };
      try {
        if (kind === "theme") X.theme(el, id);
        else if (kind === "frame") X.frame(el, id, "card");
        else if (kind === "banner") X.banner(el, id, still);
        else if (kind === "deco") X.deco(el, id, still);
        else if (kind === "effect") X.effect(el, id, { static: true });
        else if (kind === "plate") X.plate(el, id, still);
        else if (kind === "bubble") X.bubble(el, id, {});
        else if (kind === "pack") {
          const ids = (el.dataset.kvItems || "").split(" ").map((x) => X.get(x)).filter(Boolean);
          const by = (t) => ids.find((it) => it.type === t);
          const card = el.querySelector('[data-kv-part="card"]'), av = el.querySelector('[data-kv-part="deco"]'), bar = el.querySelector('[data-kv-part="plate"]');
          if (by("theme")) X.theme(card, by("theme").id);
          if (by("frame")) X.frame(card, by("frame").id, "card");
          if (by("avatarDecoration")) X.deco(av, by("avatarDecoration").id, still); else av.remove();
          if (by("nameplate")) X.plate(bar, by("nameplate").id, still); else bar.remove();
        }
      } catch { el.classList.add("is-broken"); }
    });
  }

  // ---------- Bühne: große Live-Vorschau (Overlay und Store-Detail) ----------
  // o: { view: 'card' | 'profile' | 'mobile', look: Design-look (Engine-Schlüssel + frames), font, fx, overlay, still,
  //      me: {name, headline, avatar_path, avatar_item}, card: Karte (get_my_card) oder null → Beispielkarte, t }
  const SAMPLE = { name: "Alex Beispiel", role: "Design", level: "Fortgeschritten", city: "Hamburg", mode: "Hybrid", hours: 12,
    pitch: "Ich gestalte Apps, die man gern benutzt.", looking: "Mitgründer:in", skills: ["Figma", "UX", "Branding"], handle: "alex", design: {} };
  function stageHtml(o) {
    const t = o.t || ((x) => x);
    const me = o.me || {};
    const name = String(me.name || (o.card && o.card.name) || "").trim() || SAMPLE.name;
    const head = String(me.headline || "").trim();
    const av = (cls) => (typeof avatar === "function" ? avatar(name, cls, me.avatar_path || "", me.avatar_item || "") : `<div class="avatar ${cls}" aria-hidden="true"><span>${esc(name[0])}</span></div>`)
      .replace('<div class="avatar', '<div data-cx="avatar" class="avatar');
    const still = o.still || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const ov = o.overlay ? `<span class="lk-ov lk-ov--${esc(o.overlay)} lk-ov--in${still ? " is-still" : ""}" aria-hidden="true"></span>` : "";
    const attrs = `data-look-font="${esc(o.font || "sans")}"${o.fx ? ` data-look-fx="${esc(o.fx)}"` : ""}`;
    if (o.view === "profile") {
      return `<div class="kst-look" ${attrs}><div class="pf kst-pf kst-prof" data-cx="profile">${ov}
          <div class="kst-banner" data-cx="banner"></div>
          <div class="kst-prof-row">${av("kst-av")}<div class="kst-prof-text"><h3 class="mc-name" style="--lk-len:${name.length}">${esc(name)}</h3>${head ? `<p>${esc(head)}</p>` : ""}</div></div>
          <div class="kst-member" data-cx="nameplate">${av("kst-av-s")}<b>${esc(name)}</b></div>
          <div class="kst-chat"><p class="kst-msg">${esc(t("Hast du diese Woche Zeit?"))}</p><div class="kst-msg is-mine" data-cx="message" data-cx-mine="1"><span>${esc(t("Klar, Donnerstag um 10?"))}</span></div></div>
        </div></div>`;
    }
    const data = o.card && o.card.name ? { ...o.card, design: o.card.design || {} } : { ...SAMPLE, name };
    return `<div class="kst-look${o.view === "mobile" ? " is-mobile" : ""}" ${attrs}><div class="pf kst-pf">${ov}
        <div class="xcard-host kst-cardhost">${window.XyntalCardHtml ? window.XyntalCardHtml(data, { t }) : ""}</div></div></div>`;
  }
  let stageTok = 0;
  function stage(el, o) {
    if (!el) return Promise.resolve();
    const tok = ++stageTok;
    if (window.XyntalCardCosmetics) window.XyntalCardCosmetics.clear(el);
    el.innerHTML = stageHtml(o);
    const name = el.querySelector(".mc-name");
    if (name) name.style.setProperty("--lk-len", String(Math.max(1, (name.textContent || "").trim().length)));
    if (!window.XyntalCardCosmetics) return Promise.resolve();
    const lk = { ...(o.look || {}) };
    if (o.still) lk.still = true;
    return window.XyntalCardCosmetics.apply(el, lk, { key: `kst-${o.key || ""}-${tok}`, static: !!o.still }).catch(() => {});
  }

  window.XyntalKatalog = Object.freeze({ TYPES, TYPE, LAYERS, SLOTS, SLOT_BY_ENGINE, FONT_STACK, build, access, index, search, fold, thumb, paint, esc, stage, stageHtml, SAMPLE });
})();
