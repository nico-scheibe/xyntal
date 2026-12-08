// Xyntal-Karte: Hintergrund der ganzen Karte (design.bg). Gilt für jede .my-card mit data-bg auf der Seite –
// Builder-Vorschau, öffentliche Karte, Mitglieder-Kacheln, Vorlagen-Galerie. Aussehen: card-bg.css.
//   data-bg = none|grain|dusk|lines|stardust|gridlight|veil|ripple|aurora|holo|smoke|horizon|constellation|prism|eclipse|mythos
// Die Liste und die Stufen stehen in der Datenbank (card_backgrounds() in 20261218120000_karten_vorlagen.sql);
// hier nur, was gezeichnet wird. Freischaltung prüft der Server beim Speichern – gezeigt wird, was gespeichert ist.
// Bewegung aus (data-still="true") oder prefers-reduced-motion: Standbild. Außerhalb des Bildschirms pausiert (.cbg-run).
// window.XyntalCardBg.paint(...) zeichnet das Standbild für Bild-/Story-Export.
(() => {
  const LIST = [
    { id: "none", label: "Keiner", tier: "free" },
    { id: "grain", label: "Körnung", tier: "free" },
    { id: "dusk", label: "Dämmerung", tier: "free", animated: true },
    { id: "lines", label: "Schraffur", tier: "free", animated: true },
    { id: "stardust", label: "Sternenstaub", tier: "paid", animated: true },
    { id: "gridlight", label: "Gitterlicht", tier: "paid", animated: true },
    { id: "veil", label: "Schleier", tier: "paid", animated: true },
    { id: "ripple", label: "Wellenlinien", tier: "paid", animated: true },
    { id: "aurora", label: "Polarlicht", tier: "paid", animated: true },
    { id: "holo", label: "Holofolie", tier: "paid", animated: true },
    { id: "smoke", label: "Rauch", tier: "paid", animated: true },
    { id: "horizon", label: "Horizont", tier: "paid", animated: true },
    { id: "constellation", label: "Sternbild", tier: "paid", animated: true },
    { id: "prism", label: "Prisma", tier: "trust4", animated: true },
    { id: "eclipse", label: "Finsternis", tier: "trust4", animated: true },
    { id: "mythos", label: "Mythos", tier: "mythic", animated: true },
  ];
  // Bild-Motive (KI-Bilder von Xyntal), liegen auf dem App-Server: api.xyntal.de/card-motifs/<name>.webp
  const MOTIFS = [
    { id: "m-nebelwald", label: "Nebelwald", tier: "free", motif: true },
    { id: "m-lichtwald", label: "Lichtwald", tier: "free", motif: true },
    { id: "m-sakura", label: "Sakura", tier: "paid", motif: true },
    { id: "m-bluetenfeld", label: "Blütenfeld", tier: "free", motif: true },
    { id: "m-skizze", label: "Bleistiftwald", tier: "paid", motif: true },
    { id: "m-nachtstadt", label: "Nachtstadt", tier: "paid", motif: true },
    { id: "m-dachterrasse", label: "Dachterrasse", tier: "free", motif: true },
    { id: "m-wueste", label: "Dünen", tier: "free", motif: true },
    { id: "m-ozean", label: "Ozean", tier: "free", motif: true },
    { id: "m-gletscher", label: "Eishöhle", tier: "paid", motif: true },
    { id: "m-nordlicht", label: "Nordlicht", tier: "paid", motif: true },
    { id: "m-berggipfel", label: "Wolkenmeer", tier: "free", motif: true },
    { id: "m-regenfenster", label: "Regenfenster", tier: "free", motif: true },
    { id: "m-kosmos", label: "Kosmos", tier: "paid", motif: true },
    { id: "m-mond", label: "Mondaufgang", tier: "free", motif: true },
    { id: "m-synthwave", label: "Retro-Sonne", tier: "paid", motif: true },
    { id: "m-cyber", label: "Datenflur", tier: "paid", motif: true },
    { id: "m-chrom", label: "Flüssigchrom", tier: "trust4", motif: true },
    { id: "m-marmor", label: "Marmor", tier: "free", motif: true },
    { id: "m-seide", label: "Rote Seide", tier: "paid", motif: true },
    { id: "m-rauchfarben", label: "Farbrauch", tier: "paid", motif: true },
    { id: "m-tinte", label: "Tintenwolke", tier: "paid", motif: true },
    { id: "m-herbst", label: "Herbstweg", tier: "free", motif: true },
    { id: "m-schnee", label: "Schneenacht", tier: "free", motif: true },
    { id: "m-kerzen", label: "Kerzenlicht", tier: "free", motif: true },
    { id: "m-vinyl", label: "Vinyl", tier: "paid", motif: true },
    { id: "m-studio", label: "Mischpult", tier: "paid", motif: true },
    { id: "m-code", label: "Codezeilen", tier: "paid", motif: true },
    { id: "m-schach", label: "Schach", tier: "free", motif: true },
    { id: "m-koi", label: "Koiteich", tier: "paid", motif: true },
    { id: "m-bambus", label: "Bambus", tier: "free", motif: true },
    { id: "m-lavendel", label: "Lavendelfeld", tier: "free", motif: true },
    { id: "m-vulkan", label: "Lavastrom", tier: "trust4", motif: true },
    { id: "m-gewitter", label: "Blitznacht", tier: "paid", motif: true },
    { id: "m-unterwasser", label: "Unterwasser", tier: "paid", motif: true },
    { id: "m-papier", label: "Papierfalten", tier: "free", motif: true },
    { id: "m-beton", label: "Beton", tier: "free", motif: true },
    { id: "m-glas", label: "Prismaglas", tier: "trust4", motif: true },
    { id: "m-karten", label: "Spielkarten", tier: "paid", motif: true },
    { id: "m-sterne", label: "Sternenzelt", tier: "paid", motif: true },
    { id: "m-x-bauplan", label: "Bauplan", tier: "free", motif: true },
    { id: "m-x-netz", label: "Xyntal-Netz", tier: "free", motif: true },
    { id: "m-x-werkbank", label: "Werkbank", tier: "free", motif: true },
    { id: "m-x-gruendernacht", label: "Gründernacht", tier: "free", motif: true },
    { id: "m-x-whiteboard", label: "Whiteboard", tier: "free", motif: true },
    { id: "m-x-petrolwelle", label: "Petrolwelle", tier: "free", motif: true },
    { id: "m-x-cremepapier", label: "Cremepapier", tier: "free", motif: true },
    { id: "m-x-sternbild", label: "Team-Sternbild", tier: "paid", motif: true },
    { id: "m-x-bruecke", label: "Brückenbau", tier: "paid", motif: true },
    { id: "m-x-isometrie", label: "Isometrie", tier: "paid", motif: true },
    { id: "m-x-prototyp", label: "Prototyp", tier: "paid", motif: true },
    { id: "m-x-polar", label: "Polarstern", tier: "paid", motif: true },
    { id: "m-x-leuchtturm", label: "Leuchtturm", tier: "paid", motif: true },
    { id: "m-x-origami", label: "Origami", tier: "paid", motif: true },
    { id: "m-x-glasgarten", label: "Glasgarten", tier: "trust4", motif: true },
    { id: "m-x-monolith", label: "Monolith", tier: "trust4", motif: true },
    { id: "m-x-ursprung", label: "Ursprung", tier: "mythic", motif: true },
    { id: "m-x-kompass", label: "Kompass", tier: "free", motif: true },
    { id: "m-x-aufstieg", label: "Aufstieg", tier: "free", motif: true },
    { id: "m-x-mosaik", label: "Mosaik", tier: "paid", motif: true },
    { id: "m-b-skyline", label: "Skyline", tier: "free", motif: true },
    { id: "m-b-glasturm", label: "Glasturm", tier: "free", motif: true },
    { id: "m-b-konferenz", label: "Konferenzraum", tier: "free", motif: true },
    { id: "m-b-marmorbuero", label: "Marmorbüro", tier: "paid", motif: true },
    { id: "m-b-chart", label: "Aufwärtstrend", tier: "free", motif: true },
    { id: "m-b-handschlag", label: "Abschluss", tier: "paid", motif: true },
    { id: "m-b-fueller", label: "Füllfederhalter", tier: "paid", motif: true },
    { id: "m-b-anzug", label: "Maßanzug", tier: "paid", motif: true },
    { id: "m-b-lobby", label: "Lobby", tier: "free", motif: true },
    { id: "m-b-hafen", label: "Containerhafen", tier: "paid", motif: true },
    { id: "m-b-schreibtisch", label: "Chefschreibtisch", tier: "paid", motif: true },
    { id: "m-b-weltkarte", label: "Weltmarkt", tier: "paid", motif: true },
    { id: "m-b-gold", label: "Goldbarren", tier: "trust4", motif: true },
    { id: "m-b-penthouse", label: "Penthouse", tier: "trust4", motif: true },
    { id: "m-k-blockkette", label: "Blockkette", tier: "free", motif: true },
    { id: "m-k-muenze", label: "Goldmünze", tier: "free", motif: true },
    { id: "m-k-mining", label: "Mining-Farm", tier: "paid", motif: true },
    { id: "m-k-hologramm", label: "Hologramm", tier: "paid", motif: true },
    { id: "m-k-kerzen", label: "Kerzenchart", tier: "free", motif: true },
    { id: "m-k-ledger", label: "Ledger", tier: "paid", motif: true },
    { id: "m-k-defi", label: "DeFi-Fluss", tier: "paid", motif: true },
    { id: "m-k-mond", label: "To the Moon", tier: "paid", motif: true },
    { id: "m-k-pixel", label: "Pixelkunst", tier: "free", motif: true },
    { id: "m-k-tresor", label: "Tresor", tier: "trust4", motif: true },
    { id: "m-k-matrix", label: "Datenregen", tier: "paid", motif: true },
    { id: "m-k-kristall", label: "Kristallnetz", tier: "paid", motif: true },
    { id: "m-k-wal", label: "Wal", tier: "trust4", motif: true },
    { id: "m-k-bulle", label: "Bullenmarkt", tier: "paid", motif: true },
    { id: "m-k-quanten", label: "Quantenkern", tier: "mythic", motif: true },
    { id: "m-e-pakete", label: "Pakete", tier: "free", motif: true },
    { id: "m-e-schaufenster", label: "Schaufenster", tier: "free", motif: true },
    { id: "m-e-studio", label: "Produktstudio", tier: "free", motif: true },
    { id: "m-e-pastell", label: "Pastellbühne", tier: "free", motif: true },
    { id: "m-e-warenkorb", label: "Warenkorb", tier: "paid", motif: true },
    { id: "m-e-lager", label: "Lagerhalle", tier: "free", motif: true },
    { id: "m-e-unboxing", label: "Unboxing", tier: "paid", motif: true },
    { id: "m-e-mode", label: "Kleiderstange", tier: "paid", motif: true },
    { id: "m-e-sneaker", label: "Sneaker", tier: "paid", motif: true },
    { id: "m-e-parfum", label: "Parfum", tier: "trust4", motif: true },
    { id: "m-e-markt", label: "Markthalle", tier: "free", motif: true },
    { id: "m-e-versand", label: "Versandroute", tier: "paid", motif: true },
    { id: "m-e-kaffee", label: "Röstung", tier: "free", motif: true },
    { id: "m-e-juwel", label: "Juwelier", tier: "mythic", motif: true },
    { id: "m-t-terminal", label: "Terminal", tier: "free", motif: true },
    { id: "m-t-rechenzentrum", label: "Rechenzentrum", tier: "free", motif: true },
    { id: "m-t-platine", label: "Platine", tier: "free", motif: true },
    { id: "m-t-ki", label: "KI-Kern", tier: "paid", motif: true },
    { id: "m-t-roboter", label: "Roboterarm", tier: "paid", motif: true },
    { id: "m-t-satellit", label: "Satellit", tier: "paid", motif: true },
    { id: "m-t-glasfaser", label: "Glasfaser", tier: "free", motif: true },
    { id: "m-t-chip", label: "Prozessor", tier: "paid", motif: true },
    { id: "m-t-vr", label: "Virtuell", tier: "paid", motif: true },
    { id: "m-t-weltraum", label: "Raumstation", tier: "trust4", motif: true },
    { id: "m-t-drohne", label: "Drohnenflug", tier: "free", motif: true },
    { id: "m-t-labor", label: "Labor", tier: "paid", motif: true },
    { id: "m-c-farbspritzer", label: "Farbspritzer", tier: "free", motif: true },
    { id: "m-c-atelier", label: "Atelier", tier: "free", motif: true },
    { id: "m-c-typo", label: "Bleisatz", tier: "paid", motif: true },
    { id: "m-c-kamera", label: "Filmkamera", tier: "paid", motif: true },
    { id: "m-c-tinte", label: "Tintenwolke", tier: "free", motif: true },
    { id: "m-c-neonschild", label: "Neonröhre", tier: "paid", motif: true },
    { id: "m-c-ton", label: "Töpferei", tier: "free", motif: true },
    { id: "m-c-holo", label: "Holografie", tier: "paid", motif: true },
    { id: "m-c-bauhaus", label: "Bauhaus", tier: "paid", motif: true },
    { id: "m-c-musik", label: "Mischpult", tier: "trust4", motif: true },
    { id: "m-l-kaffeepause", label: "Kaffeepause", tier: "free", motif: true },
    { id: "m-l-coworking", label: "Coworking", tier: "free", motif: true },
    { id: "m-l-homeoffice", label: "Homeoffice", tier: "free", motif: true },
    { id: "m-l-zugfenster", label: "Zugfenster", tier: "free", motif: true },
    { id: "m-l-strand", label: "Remote am Meer", tier: "paid", motif: true },
    { id: "m-l-joggen", label: "Morgenlauf", tier: "free", motif: true },
    { id: "m-l-pitch", label: "Pitch-Bühne", tier: "paid", motif: true },
    { id: "m-l-notizbuch", label: "Notizbuch", tier: "free", motif: true },
    { id: "m-l-dachgarten", label: "Dachgarten", tier: "paid", motif: true },
    { id: "m-l-nachtschicht", label: "Nachtschicht", tier: "paid", motif: true },
    { id: "m-l-bergsee", label: "Bergsee", tier: "free", motif: true },
    { id: "m-l-wuestenstrasse", label: "Wüstenstraße", tier: "free", motif: true },
    { id: "m-l-bibliothek", label: "Bibliothek", tier: "trust4", motif: true },
    { id: "m-l-polarnacht", label: "Polarnacht", tier: "paid", motif: true },
    { id: "m-l-zen", label: "Zen-Garten", tier: "free", motif: true },
    // Kirschblüten-Set (Sakura): Bilder sakura-yoru/-washi/-mizu.webp auf dem App-Server
    { id: "m-sakura-yoru", label: "Yoru · Nacht", tier: "paid", motif: true },
    { id: "m-sakura-washi", label: "Washi · Papier", tier: "free", motif: true },
    { id: "m-sakura-mizu", label: "Mizu · Wasser", tier: "paid", motif: true },
  ];
  LIST.push(...MOTIFS);
  // Eigenes Bild (Plus): kommt aus einer Vorlage eines Mitglieds, Pfad in data-bgimg (Bucket vorlagen-bilder).
  // Nicht in der Auswahl des Editors (hidden), nur übernehmbar.
  LIST.push({ id: "bild", label: "Eigenes Bild", tier: "paid", motif: true, hidden: true });
  const isMotif = (id) => typeof id === "string" && (id.startsWith("m-") || id === "bild");
  const IMG_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/;
  const validImg = (p) => (typeof p === "string" && IMG_RE.test(p) ? p : "");
  // Schlüssel des Bildes: Motiv-Id oder „bild:<pfad>“ (ohne gültigen Pfad: kein Bild)
  const photoKey = (id, img) => (id === "bild" ? (validImg(img) ? `bild:${img}` : "") : id);
  const IDS = LIST.map((b) => b.id);
  const valid = (id) => (IDS.includes(id) ? id : "none");
  // Aufbau je Hintergrund: Anzahl der Ebenen (<i>), Rest macht CSS
  const LAYERS = { grain: 1, dusk: 2, stardust: 2, gridlight: 2, veil: 3, ripple: 2, prism: 2, mythos: 3,
    lines: 2, aurora: 3, holo: 3, smoke: 2, horizon: 3, constellation: 2, eclipse: 3 };

  const lastHex = (s) => { const m = String(s || "").match(/#[0-9a-f]{6}/gi); return m ? m[m.length - 1] : ""; };

  const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    for (const e of entries) e.target.classList.toggle("cbg-run", e.isIntersecting);
  }, { rootMargin: "80px" }) : null;

  function refresh(card) {
    if (!card || !card.classList || !card.classList.contains("my-card")) return;
    const id = valid(card.dataset.bg);
    let el = card.querySelector(":scope > .cbg");
    if (id === "none") {
      if (el) el.remove();
      if (io) io.unobserve(card);
      card.classList.remove("cbg-run");
      return;
    }
    // Ruhende Karte (data-still="true", z. B. Galerie-Kachel, Karussell): ein einmal gemaltes Standbild statt
    // der bewegten, weichgezeichneten Ebenen. Viele Karten auf einer Seite bleiben so flüssig; wird die Karte
    // lebendig (Hover, vordere Karte), kommen die echten Ebenen zurück.
    if (isMotif(id)) {
      const key = photoKey(id, card.dataset.bgimg);
      if (key) motifLayer(card, el, key); else if (el) el.remove();
      return;
    }
    // Nicht in den kleinen Auswahl-Kacheln des Karten-Editors (.bf-bsw): dort bleiben die angehaltenen Ebenen,
    // ein Standbild im Kartenformat würde in die flache Kachel gestaucht.
    const still = card.dataset.still === "true" && !card.classList.contains("bf-bsw");
    const mode = still ? "still" : "live";
    // Zweite Farbe der Karte (Ende des Verlaufs); --t1 setzt die Karte selbst
    const cs = getComputedStyle(card);
    const c2 = lastHex(card.style.getPropertyValue("--tg")) || lastHex(cs.getPropertyValue("--tg"));
    if (c2 && card.style.getPropertyValue("--cbg-c2") !== c2) card.style.setProperty("--cbg-c2", c2);
    if (!el || el.dataset.kind !== id || el.dataset.mode !== mode) {
      if (el) el.remove();
      el = document.createElement("span");
      el.className = "cbg";
      el.dataset.kind = id;
      el.dataset.mode = mode;
      el.setAttribute("aria-hidden", "true");
      if (still) stillLayer(el, [id, cs.getPropertyValue("--t1").trim(), c2, card.dataset.surface]);
      else el.innerHTML = "<i></i>".repeat(LAYERS[id] || 1);
      card.prepend(el);
    }
    if (still) { if (io) io.unobserve(card); card.classList.remove("cbg-run"); return; }
    if (io) io.observe(card); else card.classList.add("cbg-run");
  }

  // ---------- Bild-Motive ----------
  // Das Bild kommt per fetch vom App-Server (connect-src api.xyntal.de) und wird als blob:-Adresse gezeigt;
  // jedes Motiv nur einmal pro Seite. Geladen wird erst, wenn die Karte in die Nähe des Bildschirms kommt.
  const API = (window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.appApiUrl) || "https://api.xyntal.de";
  const DB = (window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.supabaseUrl) || "https://db.xyntal.de";
  const imageUrl = (key) => (key.startsWith("bild:")
    ? `${DB}/storage/v1/object/public/vorlagen-bilder/${key.slice(5)}`
    : `${API}/card-motifs/${key.slice(2)}.webp`);
  const motifCache = new Map(); // id → Promise<{ url, img }|null>
  function motif(id) {
    if (!motifCache.has(id)) {
      const entry = fetch(imageUrl(id), { credentials: "omit" })
        .then((r) => (r.ok ? r.blob() : null))
        .then((b) => {
          if (!b) return null;
          const url = URL.createObjectURL(b), img = new Image();
          img.src = url;
          return { url, img };
        })
        .catch(() => null);
      entry.then((m) => { entry.done = m; });
      motifCache.set(id, entry);
    }
    return motifCache.get(id);
  }
  const lazy = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { lazy.unobserve(e.target); if (e.target._still) queueStill(e.target); else showMotif(e.target); }
  }, { rootMargin: "400px" }) : null;
  function showMotif(el) {
    const id = el.dataset.kind;
    motif(id).then((m) => { if (m && el.dataset.kind === id) { el.style.backgroundImage = `url("${m.url}")`; el.classList.add("is-in"); } });
  }
  function motifLayer(card, el, id) {
    if (io) io.unobserve(card);
    card.classList.remove("cbg-run");
    if (el && el.dataset.kind === id) return;
    if (el) el.remove();
    el = document.createElement("span");
    el.className = "cbg cbg-photo";
    el.dataset.kind = id;
    el.setAttribute("aria-hidden", "true");
    card.prepend(el);
    if (lazy) lazy.observe(el); else showMotif(el);
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.classList && root.classList.contains("my-card")) refresh(root);
    root.querySelectorAll(".my-card").forEach(refresh);
  }
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "attributes") refresh(m.target);
      else m.addedNodes.forEach((n) => { if (n.nodeType === 1) scan(n); });
    }
  });
  function start() {
    scan(document.body);
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-bg", "data-bgimg", "data-still", "style"] });
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);

  // ---------- Standbild für den Export ----------
  const probe = document.createElement("canvas").getContext("2d");
  function rgb(color) {
    if (!probe) return [237, 232, 221];
    probe.fillStyle = "#EDE8DD"; probe.fillStyle = color || "#EDE8DD";
    const v = probe.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/\d+(\.\d+)?/g);
    return m ? m.slice(0, 3).map(Number) : [237, 232, 221];
  }
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  // Feste Pseudo-Zufallsfolge, damit das Bild jedes Mal gleich aussieht
  function rand(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  // ctx: Zielfläche (schon auf die Karte beschnitten oder nicht), W/H: Größe der Karte, colors: Farben der Karte,
  // opts.surface: "light"|"dark". Zeichnet nur den Hintergrund, Inhalt kommt danach.
  function paint(ctx, id, W, H, colors, opts = {}) {
    id = valid(id);
    if (!ctx || id === "none") return;
    if (isMotif(id)) {
      // Bild-Motiv: wie auf der Karte (cover, abgedunkelt); noch nicht geladen ⇒ nur dunkle Fläche
      const m = motifCache.get(photoKey(id, opts.bgimg)), img = m && m.done && m.done.img;
      if (img && img.complete && img.naturalWidth) {
        const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
        ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      }
      const g = ctx.createLinearGradient(0, 0, 0, H);
      const light = opts.surface === "light";
      g.addColorStop(0, light ? "rgba(255,255,255,.35)" : "rgba(8,9,12,.30)"); g.addColorStop(1, light ? "rgba(255,255,255,.55)" : "rgba(8,9,12,.62)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      return;
    }
    const C = Array.isArray(colors) && colors.length ? colors : ["#B95CFF"];
    const t1 = rgb(C[0]), c2 = rgb(C[C.length - 1]), cream = [237, 232, 221], gold = [232, 196, 106];
    const light = opts.surface === "light", m = light ? 0.55 : 1;
    const sc = W / 380, r = rand(7);
    ctx.save();
    const blob = (x, y, rad, col, a) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    };
    const dots = (n, col, maxR, a, yFrom = 0) => {
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = rgba(col, a * (0.4 + r() * 0.6));
        ctx.beginPath(); ctx.arc(r() * W, yFrom + r() * (H - yFrom), (0.6 + r() * maxR) * sc, 0, Math.PI * 2); ctx.fill();
      }
    };
    if (id === "grain") {
      const step = Math.max(2, Math.round(2 * sc));
      for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
        const v = r();
        if (v > 0.55) { ctx.fillStyle = light ? `rgba(0,0,0,${(v - 0.55) * 0.12})` : `rgba(255,255,255,${(v - 0.55) * 0.1})`; ctx.fillRect(x, y, step, step); }
      }
    } else if (id === "dusk") {
      blob(W * 0.15, H * 0.85, W * 0.9, t1, 0.22 * m);
      blob(W * 0.95, H * 0.35, W * 0.8, c2, 0.18 * m);
    } else if (id === "stardust") {
      blob(W * 0.5, H, W, t1, 0.12 * m);
      dots(Math.round(140 * sc), light ? t1 : cream, 1.1, 0.55 * m);
    } else if (id === "gridlight") {
      const g = 22 * sc;
      ctx.strokeStyle = rgba(light ? [0, 0, 0] : cream, light ? 0.06 : 0.05); ctx.lineWidth = Math.max(1, sc);
      for (let x = 0; x <= W; x += g) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y <= H; y += g) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      blob(W * 0.3, H * 0.6, W * 0.55, t1, 0.16 * m);
    } else if (id === "veil") {
      blob(W * 0.1, H * 0.3, W * 0.8, t1, 0.2 * m);
      blob(W * 0.9, H * 0.6, W * 0.8, c2, 0.18 * m);
      blob(W * 0.5, H * 1.0, W * 0.7, cream, 0.06 * m);
    } else if (id === "ripple") {
      ctx.lineWidth = Math.max(1, sc);
      for (let k = 1; k < 22; k++) {
        ctx.strokeStyle = rgba(k % 2 ? t1 : c2, (0.16 - k * 0.006) * m);
        ctx.beginPath(); ctx.arc(0, H, k * 26 * sc, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (id === "prism") {
      if (ctx.createConicGradient) {
        const g = ctx.createConicGradient(0, W * 0.5, H * 0.45);
        [t1, cream, c2, t1].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), rgba(c, 0.16 * m)));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      } else blob(W * 0.5, H * 0.45, W, t1, 0.16 * m);
      const band = ctx.createLinearGradient(0, 0, W, H);
      band.addColorStop(0.3, rgba(cream, 0)); band.addColorStop(0.42, rgba(cream, 0.1 * m)); band.addColorStop(0.54, rgba(cream, 0));
      ctx.fillStyle = band; ctx.fillRect(0, 0, W, H);
    } else if (id === "lines") {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      ctx.lineWidth = Math.max(1, sc);
      for (let k = -H; k < W + H; k += 15.5 * sc) {
        const d = Math.hypot(k - W, 0) / (W * 1.2);
        ctx.strokeStyle = rgba(t1, Math.max(0, 0.22 - d * 0.2) * m);
        ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k - H, H); ctx.stroke();
      }
      ctx.restore();
      blob(W, 0, W * 0.8, c2, 0.14 * m);
    } else if (id === "aurora") {
      blob(W * 0.5, 0, W * 0.9, t1, 0.14 * m);
      for (let i = 0; i < 9; i++) {
        const x = (i + 0.5) / 9 * W + (r() - 0.5) * 30 * sc, w = (14 + r() * 26) * sc, col = i % 3 === 1 ? c2 : t1;
        const g = ctx.createLinearGradient(0, H * 0.02, 0, H * 0.62);
        g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.45, rgba(col, (0.12 + r() * 0.1) * m)); g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g; ctx.fillRect(x - w / 2, 0, w, H * 0.65);
      }
    } else if (id === "holo") {
      const g = ctx.createLinearGradient(0, 0, W, H);
      ["#FF8ACB", "#8AFFD6", "#8AB6FF", "#FFE58A", "#C58AFF"].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), rgba(rgb(c), (light ? 0.2 : 0.13))));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const band = ctx.createLinearGradient(0, 0, W, H);
      band.addColorStop(0.36, rgba(cream, 0)); band.addColorStop(0.46, rgba(cream, 0.14 * m)); band.addColorStop(0.56, rgba(cream, 0));
      ctx.fillStyle = band; ctx.fillRect(0, 0, W, H);
    } else if (id === "smoke") {
      for (let i = 0; i < 7; i++) blob(r() * W, r() * H, (0.3 + r() * 0.35) * W, i % 2 ? c2 : t1, (0.1 + r() * 0.08) * m);
    } else if (id === "horizon") {
      const cx = W / 2, cy = H * 0.6 - W * 0.24, rad = W * 0.24;
      const sun = ctx.createLinearGradient(0, cy - rad, 0, cy + rad);
      sun.addColorStop(0, rgba(t1, 0.28 * m)); sun.addColorStop(1, rgba(c2, 0.24 * m));
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = sun; ctx.fillRect(0, cy - rad, W, rad * 2);
      ctx.globalCompositeOperation = "destination-out";
      [[0.52, 0.04], [0.64, 0.05], [0.76, 0.06], [0.87, 0.13]].forEach(([p, h]) => ctx.fillRect(0, cy - rad + p * 2 * rad, W, h * 2 * rad));
      ctx.restore();
      blob(cx, H * 0.6, W * 0.6, t1, 0.18 * m);
      ctx.strokeStyle = rgba(t1, 0.3 * m); ctx.lineWidth = Math.max(1, 1.2 * sc);
      const hy = H * 0.6;
      for (let k = -10; k <= 10; k++) { ctx.beginPath(); ctx.moveTo(cx + k * 8 * sc, hy); ctx.lineTo(cx + k * 70 * sc, H); ctx.stroke(); }
      for (let j = 1; j < 9; j++) { const y = hy + (H - hy) * Math.pow(j / 8, 2); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    } else if (id === "constellation") {
      blob(W * 0.7, H * 0.2, W * 0.7, t1, 0.12 * m);
      const pts = Array.from({ length: 16 }, () => [r() * W, r() * H]);
      ctx.strokeStyle = rgba(light ? [0, 0, 0] : cream, 0.12); ctx.lineWidth = Math.max(1, 0.8 * sc);
      for (let i = 1; i < pts.length; i++) if (i % 5) { ctx.beginPath(); ctx.moveTo(...pts[i - 1]); ctx.lineTo(...pts[i]); ctx.stroke(); }
      pts.forEach(([x, y], i) => { ctx.fillStyle = rgba(i % 6 === 0 ? t1 : (light ? [40, 40, 50] : cream), 0.7 * m); ctx.beginPath(); ctx.arc(x, y, (1 + r() * 1.2) * sc, 0, Math.PI * 2); ctx.fill(); });
    } else if (id === "eclipse") {
      const cx = W * 1.02, cy = H * 0.22 + W * 0.6, rad = W * 0.6;
      blob(cx, cy, rad * 1.25, t1, 0.16 * m);
      ctx.lineWidth = rad * 0.06;
      if (ctx.createConicGradient) {
        const g = ctx.createConicGradient(0, cx, cy);
        [[0, t1, 0], [0.3, t1, 0.6], [0.38, cream, 0.8], [0.52, c2, 0.6], [0.72, c2, 0]].forEach(([p, c, a]) => g.addColorStop(p, rgba(c, a * m)));
        ctx.strokeStyle = g;
      } else ctx.strokeStyle = rgba(t1, 0.5 * m);
      ctx.beginPath(); ctx.arc(cx, cy, rad * 0.8, 0, Math.PI * 2); ctx.stroke();
    } else if (id === "mythos") {
      blob(W * 0.5, H * 1.05, W * 0.9, gold, 0.2 * m);
      blob(W * 0.5, H * 0.2, W * 0.7, t1, 0.12 * m);
      dots(Math.round(60 * sc), gold, 1.6, 0.7 * m, H * 0.35);
    }
    ctx.restore();
  }

  // Standbild einer ruhenden Karte: schon gemalt ⇒ sofort; sonst erst, wenn die Karte in die Nähe des Bildschirms kommt,
  // und dann eins nach dem anderen in Leerlaufzeit. Vorher wurden beim Nachladen einer Galerie-Seite 30 Bilder auf einmal
  // gemalt und kodiert, das hielt die Seite bis zu drei Sekunden an.
  function stillLayer(el, args) {
    const key = args.join("|");
    if (stills.has(key)) { el.style.backgroundImage = `url("${stills.get(key)}")`; return; }
    el._still = args;
    if (lazy) lazy.observe(el); else queueStill(el);
  }
  const stillQueue = [];
  let stillPumping = false;
  const idle = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 300 }) : (fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 16);
  function queueStill(el) { stillQueue.push(el); if (!stillPumping) { stillPumping = true; idle(pumpStill); } }
  function pumpStill(deadline) {
    let n = 0;
    while (stillQueue.length && (n === 0 || deadline.timeRemaining() > 6)) {
      const el = stillQueue.shift(), args = el._still;
      el._still = null;
      if (!args || !el.isConnected) continue;
      el.style.backgroundImage = `url("${stillImage(...args)}")`;
      n++;
    }
    if (stillQueue.length) idle(pumpStill); else stillPumping = false;
  }

  // Standbild als Daten-URL, je Hintergrund und Farben nur einmal gemalt (Hochformat wie die Karte)
  const stills = new Map();
  function stillImage(id, t1, c2, surface) {
    const key = [id, t1, c2, surface].join("|");
    if (stills.has(key)) return stills.get(key);
    const W = 340, H = 620, cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    let url = "";
    try { paint(cv.getContext("2d"), id, W, H, [t1 || "#B95CFF", c2 || t1 || "#B95CFF"], { surface }); url = cv.toDataURL("image/webp", 0.82); } catch { url = ""; }
    stills.set(key, url);
    return url;
  }

  // preload(id): Motiv vorab laden (für paint beim Bild-/Story-Export)
  window.XyntalCardBg = { LIST: LIST.map((b) => ({ ...b })), IDS: IDS.slice(), valid, refresh, paint, isMotif, validImg,
    preload: (id, img) => { const key = isMotif(id) ? photoKey(id, img) : ""; return key ? motif(key) : Promise.resolve(null); } };
})();
