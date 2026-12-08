// Profil-Designs im Profil (/profil#designs): Galerie (Pakete und Einzelteile), Anprobe mit Live-Vorschau, Anlegen.
// Vorgabe: docs/cosmetics-ux.md. Engine: XyntalCosmetics (cosmetics.js, Katalog cosmetics.json, Code-Teile
// cosmetics-code.js), geladen über XyntalCardCosmetics.load() (card-cosmetics.js); Bühne über XyntalCardCosmetics.apply.
// Speichern: RPC save_my_card_look – die übrigen Schlüssel des look (font, fx, avatar, cursor, music*, wl*) gehen
// unverändert mit. Kauf und Gutschein: window.XyntalDesignPack (look-editor.js).
// Anprobe = gespeichertes Design + Änderungen (draft); sie bleibt beim Reiterwechsel, nicht beim Neuladen
// (außer nach der Rückkehr von Stripe: sessionStorage „xy-designs-try“).
(() => {
  "use strict";
  const root = document.querySelector("[data-ds-root]");
  if (!root || typeof sb === "undefined" || !sb) return;
  // Eigene Schlüssel „Profil-Designs: …“ gehen vor, wo das allgemeine Wörterbuch anders übersetzt („Rahmen“ = Terms)
  const t = (de) => {
    const I = window.XyntalI18n;
    if (!I) return de;
    const own = I.get() === "en" && window.XYNTAL_EN ? window.XYNTAL_EN[`Profil-Designs: ${de}`] : undefined;
    return own !== undefined ? own : I.t(de);
  };
  // Namen der Teile: nur eigene Schlüssel „Profil-Designs: …“ (Eigennamen wie „X-Siegel“ bleiben, wie sie sind)
  const nameT = (de) => {
    const I = window.XyntalI18n;
    const own = I && I.get() === "en" && window.XYNTAL_EN ? window.XYNTAL_EN[`Profil-Designs: ${de}`] : undefined;
    return typeof own === "string" ? own : de;
  };
  const fmt = (de, vars) => t(de).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : ""));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ID = /^[a-z0-9][a-z0-9.-]{0,47}$/;
  const TRY_KEY = "xy-designs-try";

  // Plätze im look und ihre Teil-Typen im Katalog
  const SLOTS = [
    { key: "deco", type: "avatarDecoration", label: "Avatar-Deko", filter: "Avatar-Dekos" },
    { key: "frame", type: "frame", label: "Rahmen der Karte", filter: "Rahmen" },
    { key: "plate", type: "nameplate", label: "Namensschild", filter: "Namensschilder" },
    { key: "effect", type: "profileEffect", label: "Effekt", filter: "Effekte" },
    { key: "bubble", type: "messageStyle", label: "Nachrichten-Design", filter: "Nachrichten" },
    { key: "banner", type: "banner", label: "Banner", filter: "Banner" },
    { key: "theme", type: "theme", label: "Theme", filter: "Themes" },
  ];
  const SLOT_OF = Object.fromEntries(SLOTS.map((s) => [s.type, s]));
  // Rahmen je Bereich (Schlüssel wie in der Datenbank: page, nicht publicPage). Die Karte steuert der Platz
  // „Rahmen der Karte“ (look.frame); alle anderen Bereiche haben nur einen Rahmen, wenn er hier gewählt ist –
  // genau wie die echte Anzeige (card-cosmetics.js). draft.frames.card bleibt darum immer leer.
  const AREAS = [["card", "Karte"], ["profile", "Profil"], ["nameplate", "Namensschild"], ["message", "Nachrichten"], ["banner", "Banner"], ["page", "Öffentliche Seite"]];
  const DESIGN_KEYS = [...SLOTS.map((s) => s.key), "frames", "still"];
  const COLOR_PACKS = ["pack.aurora", "pack.nordlicht", "pack.neon-city", "pack.glut", "pack.schiefer", "pack.papier", "pack.kirschbluete", "pack.goldader", "pack.tiefsee"];
  const NOIR_PACKS = ["noir.x-siegel", "noir.mondsichel", "noir.rabenschwinge", "noir.dornenrose"];

  let X = null, phase = "idle";
  let me = { name: "", headline: "", avatar_path: "", avatar_item: "" }, card = null, hasCard = true;
  let server = { look: {}, allowed: false, pack: false };
  let saved = empty(), draft = empty(), tryPack = null;
  let filter = "all", busy = false, lastStatus = { text: "", kind: "" };
  let sheetOpen = false, sheetTrigger = null, dlgTrigger = null;
  const mq = matchMedia("(max-width: 959.98px)");

  // ---------- Zustand ----------
  function empty() {
    const d = { frames: {}, still: false };
    for (const s of SLOTS) d[s.key] = null;
    for (const [a] of AREAS) d.frames[a] = "";
    return d;
  }
  const clone = (d) => ({ ...d, frames: { ...d.frames } });
  const validId = (v) => typeof v === "string" && v !== "none" && ID.test(v);
  // look vom Server → Design-Zustand. Unbekannte Kennungen bleiben stehen (Zeile „gibt es nicht mehr“).
  function norm(look) {
    const lk = look && typeof look === "object" ? look : {};
    const d = empty();
    for (const s of SLOTS) if (validId(lk[s.key])) d[s.key] = lk[s.key];
    const fr = lk.frames && typeof lk.frames === "object" ? lk.frames : {};
    for (const [a] of AREAS) if (a !== "card") d.frames[a] = validId(fr[a]) ? fr[a] : "";
    // Eigener Rahmen auf der Karte ersetzt den Standard-Rahmen, 'none' nimmt ihn weg: angezeigt wird dasselbe
    if (fr.card === "none") d.frame = null;
    else if (validId(fr.card)) d.frame = fr.card;
    d.still = lk.still === true;
    return d;
  }
  // Nur Kennungen aus dem Katalog anprobieren (gespeicherte unbekannte bleiben, bis man sie entfernt)
  const item = (id) => (X && validId(id) ? X.get(id) : null);
  const packOf = (id) => (X ? X.packs().find((p) => p.id === id) || null : null);
  const packItems = (p) => (p ? p.items.map(item).filter(Boolean) : []);
  // Ein Paket kann mehrere Teile für denselben Platz haben (Varianten, z. B. 7 Kartenrahmen bei Kirschblüte).
  // Anprobiert und angelegt wird je Platz genau ein Teil: der Grundteil = das erste Teil des Platzes im Paket.
  const slotKey = (it) => SLOT_OF[it.type].key;
  function packBase(p) {
    const seen = new Set(), out = [];
    for (const it of packItems(p)) if (!seen.has(slotKey(it))) { seen.add(slotKey(it)); out.push(it); }
    return out;
  }
  // Angelegt: auf jedem Platz des Pakets ist irgendein Teil des Pakets gespeichert
  function packWorn(p) {
    const items = packItems(p), ids = new Set(items.map((it) => it.id));
    return items.length > 0 && packBase(p).every((it) => ids.has(saved[slotKey(it)]));
  }
  // Komplett in Anprobe: auf jedem Platz ist ein Teil des Pakets angehakt
  function packWhole(p) {
    if (!p || !tryPack) return false;
    const on = new Set(packItems(p).filter((it) => tryPack.on.has(it.id)).map(slotKey));
    return packBase(p).every((it) => on.has(slotKey(it)));
  }
  // Platz key wurde geändert: Haken im Paket in Anprobe nachziehen (je Platz höchstens ein Teil)
  function syncPackSlot(key) {
    if (!tryPack) return;
    for (const pi of packItems(packOf(tryPack.id))) {
      if (slotKey(pi) !== key) continue;
      if (pi.id === draft[key]) tryPack.on.add(pi.id); else tryPack.on.delete(pi.id);
    }
    if (!tryPack.on.size) tryPack = null;
  }

  function changes() {
    let n = 0;
    for (const s of SLOTS) if (draft[s.key] !== saved[s.key]) n++;
    for (const [a] of AREAS) if (draft.frames[a] !== saved.frames[a]) n++;
    if (draft.still !== saved.still) n++;
    return n;
  }
  // Neue Designs (nicht nur Entfernen oder „Ohne Bewegung“) brauchen das Paket
  function tried() {
    const ids = new Set();
    for (const s of SLOTS) if (draft[s.key] && draft[s.key] !== saved[s.key]) ids.add(draft[s.key]);
    for (const [a] of AREAS) { const v = draft.frames[a]; if (validId(v) && v !== saved.frames[a]) ids.add(v); }
    return ids;
  }
  const needsPack = () => !server.allowed && tried().size > 0;
  function sameDesign(a, b) {
    return SLOTS.every((s) => a[s.key] === b[s.key]) && AREAS.every(([x]) => a.frames[x] === b.frames[x]) && a.still === b.still;
  }
  const hasAny = (d) => SLOTS.some((s) => d[s.key]) || AREAS.some(([a]) => d.frames[a]);

  // Gespeicherter look + Design-Zustand: alle übrigen Schlüssel bleiben unverändert
  function payload(d) {
    const look = { ...(server.look && typeof server.look === "object" ? server.look : {}) };
    for (const k of DESIGN_KEYS) delete look[k];
    for (const s of SLOTS) if (d[s.key]) look[s.key] = d[s.key];
    const frames = {};
    for (const [a] of AREAS) if (d.frames[a]) frames[a] = d.frames[a];
    // Ohne Paket und Karte unverändert: gespeichertes frame + frames.card genau so zurückschicken (der Server
    // übernimmt ohne Paket nur das Entfernen; zusammengefasst sähe es wie eine Änderung aus)
    const sl = server.look && typeof server.look === "object" ? server.look : {};
    const sCard = sl.frames && typeof sl.frames === "object" ? sl.frames.card : undefined;
    if (!server.allowed && d.frame === saved.frame && (validId(sCard) || sCard === "none")) {
      if (validId(sl.frame)) look.frame = sl.frame; else delete look.frame;
      frames.card = sCard;
    }
    if (Object.keys(frames).length) look.frames = frames;
    if (d.still) look.still = true;
    return look;
  }
  // Für die Bühne: wie die echte Anzeige (card-cosmetics.js); „Ohne Rahmen“ auf der Karte nimmt den Standard-Rahmen weg
  function viewLook(d) {
    const look = { frames: {} };
    for (const s of SLOTS) if (item(d[s.key])) look[s.key] = d[s.key];
    for (const [a] of AREAS) if (a !== "card" && item(d.frames[a])) look.frames[a] = d.frames[a];
    if (d.still) look.still = true;
    return look;
  }

  // ---------- Namen ----------
  const firstName = () => (String(me.name || "").trim().split(/\s+/)[0] || t("Du"));
  // Teilname ohne Paket-Präfix, deutsch (für Vergleiche) …
  function rawPart(it) {
    const p = it.packId ? packOf(it.packId) : null;
    const prefix = p ? `${p.name} – ` : "";
    return prefix && it.name.startsWith(prefix) ? it.name.slice(prefix.length) : it.name;
  }
  // … und angezeigt: Typnamen über t(), übrige Namen über nameT(); „Nordlicht – Rahmen“ in beiden Teilen
  const showPart = (part) => (GENERIC.includes(part) ? t(part) : nameT(part));
  function fullName(it) {
    const m = it.name.match(/^(.+) – (.+)$/);
    return m ? `${nameT(m[1])} – ${showPart(m[2])}` : showPart(it.name);
  }
  const partName = (it) => { const part = rawPart(it); return part === it.name ? fullName(it) : showPart(part); };
  // Checkbox im Paket: „Theme“ statt „Nordlicht“, „Effekt: Sternenfunkeln“
  function partLabel(it) {
    const p = it.packId ? packOf(it.packId) : null, part = rawPart(it), slot = t(SLOT_OF[it.type].label);
    if (GENERIC.includes(part)) return t(part);
    if (p && part === p.name) return slot;
    return `${slot}: ${nameT(part)}`;
  }
  // In „Dein Design“ steht der Platz schon davor: „Avatar-Deko · Rabenschwinge“ wird zu „Rabenschwinge“
  const GENERIC = ["Avatar-Deko", "Rahmen", "Namensschild", "Profil-Effekt", "Nachrichten-Design", "Banner"];
  function rowName(it) {
    const p = it.packId ? packOf(it.packId) : null, part = rawPart(it);
    if (!p || part === p.name) return p ? nameT(p.name) : partName(it);
    return GENERIC.includes(part) ? nameT(p.name) : `${nameT(part)} · ${nameT(p.name)}`;
  }
  function packLabel(p) {
    const items = packItems(p);
    const on = packWorn(p);
    return fmt("{name}, Paket mit {n} Teilen", { name: nameT(p.name), n: items.length })
      + (server.allowed ? "" : `, ${t("im Gestaltungspaket")}`) + (on ? `, ${t("angelegt")}` : "") + ` – ${t("anprobieren")}`;
  }
  function itemLabel(it) {
    const p = it.packId ? packOf(it.packId) : null;
    return (p ? `${nameT(p.name)} – ${partName(it)}` : partName(it))
      + (server.allowed ? "" : `, ${t("im Gestaltungspaket")}`) + (saved[SLOT_OF[it.type].key] === it.id ? `, ${t("angelegt")}` : "") + ` – ${t("anprobieren")}`;
  }

  // ---------- Vorschaugrafiken (statisch, aria-hidden) ----------
  // Die Markierung data-pv / data-pv-id wird nach dem Einfügen von decorate() mit der Engine gefüllt.
  function preview(it, size) {
    const id = esc(it.id), xs = size === "xs" ? " is-xs" : "";
    const first = esc(firstName());
    switch (it.type) {
      case "avatarDecoration": return `<span class="ds-pv ds-pv-deco${xs}" aria-hidden="true"><span class="ds-pv-av" data-pv="deco" data-pv-id="${id}">${esc(first[0] || "")}</span></span>`;
      case "frame": return `<span class="ds-pv ds-pv-frame${xs}" aria-hidden="true"><span class="ds-pv-mini" data-pv="frame" data-pv-id="${id}"><i></i><i></i><i></i></span></span>`;
      case "nameplate": return `<span class="ds-pv ds-pv-plate${xs}" aria-hidden="true"><span class="ds-pv-bar" data-pv="plate" data-pv-id="${id}"><span class="ds-pv-dot"></span><b>${first}</b></span></span>`;
      case "profileEffect": return `<span class="ds-pv ds-pv-effect${xs}" aria-hidden="true"><span class="ds-pv-mini is-sil" data-pv="effect" data-pv-id="${id}"><i></i><i></i><i></i></span></span>`;
      case "messageStyle": return `<span class="ds-pv ds-pv-bubble${xs}" aria-hidden="true"><span class="ds-pv-msg" data-pv="bubble" data-pv-id="${id}"><span>${esc(t("Hey!"))}</span></span></span>`;
      case "banner": return `<span class="ds-pv ds-pv-banner${xs}" aria-hidden="true"><span class="ds-pv-strip" data-pv="banner" data-pv-id="${id}"></span></span>`;
      case "theme": return `<span class="ds-pv ds-pv-theme${xs}" aria-hidden="true"><span class="ds-pv-mini is-theme" data-pv="theme" data-pv-id="${id}"><b></b><i></i><i></i></span></span>`;
      default: return "";
    }
  }
  function packPreview(p) {
    const items = packItems(p);
    const by = (type) => items.find((it) => it.type === type);
    const fr = by("frame"), th = by("theme"), dc = by("avatarDecoration"), pl = by("nameplate"), bn = by("banner");
    const first = esc(firstName());
    return `<span class="ds-pv ds-pv-pack" aria-hidden="true">
        <span class="ds-pp-card ds-pv-mini${th ? " is-theme" : ""}" data-pv="card" data-pv-frame="${fr ? esc(fr.id) : ""}" data-pv-theme="${th ? esc(th.id) : ""}"><b></b><i></i><i></i><i></i></span>
        <span class="ds-pp-av"><span class="ds-pv-av" data-pv="deco" data-pv-id="${dc ? esc(dc.id) : ""}">${esc(first[0] || "")}</span></span>
        ${pl ? `<span class="ds-pp-plate"><span class="ds-pv-bar" data-pv="plate" data-pv-id="${esc(pl.id)}"><b>${first}</b></span></span>`
    : bn ? `<span class="ds-pp-banner"><span class="ds-pv-strip" data-pv="banner" data-pv-id="${esc(bn.id)}"></span></span>` : ""}
      </span>`;
  }
  const broken = new Set();
  function decorate(scope) {
    if (!X) return;
    scope.querySelectorAll("[data-pv]").forEach((el) => {
      if (el.dataset.pvDone) return;
      el.dataset.pvDone = "1";
      const kind = el.dataset.pv, it = item(el.dataset.pvId);
      const still = { still: true };
      if (kind === "card") {
        const th = item(el.dataset.pvTheme), fr = item(el.dataset.pvFrame);
        if (th) X.theme(el, th.id);
        if (fr) X.frame(el, fr.id, "card");
        el.classList.add("cx-still");
        return;
      }
      if (!it) return;
      // Code-Effekte laufen nur einmal durch und stehen danach leer: für die Kachel ein angehaltenes Bild aus der Mitte
      if (kind === "effect" && it.source === "code" && typeof it.render === "function") {
        let html = "";
        try { html = it.render({ area: "card", static: false, width: el.offsetWidth, height: el.offsetHeight }); } catch { html = ""; }
        if (typeof html === "string" && html) el.insertAdjacentHTML("beforeend", `<div class="cx-effect ds-fx-frozen" aria-hidden="true">${html}</div>`);
        return;
      }
      el.classList.add("cx-still");
      if (kind === "deco") X.deco(el, it.id, still);
      else if (kind === "frame") X.frame(el, it.id, "card");
      else if (kind === "plate") X.plate(el, it.id, still);
      else if (kind === "effect") X.effect(el, it.id, { static: true });
      else if (kind === "bubble") X.bubble(el, it.id, { mine: true });
      else if (kind === "banner") X.banner(el, it.id, still);
      else if (kind === "theme") X.theme(el, it.id);
      // Bild fehlt: Hinweis statt Vorschau, anprobieren geht trotzdem
      if (it.source === "image" && it.asset) {
        const tile = el.closest("[data-ds-item], [data-ds-pack], .ds-row-pv");
        if (broken.has(it.asset)) { markBroken(tile); return; }
        const img = new Image();
        img.onerror = () => { broken.add(it.asset); markBroken(tile); };
        img.src = it.asset;
      }
    });
  }
  function markBroken(tile) {
    if (!tile || tile.querySelector(".ds-broken")) return;
    const n = document.createElement("span");
    n.className = "ds-broken";
    n.textContent = t("Vorschau nicht verfügbar");
    (tile.querySelector(".ds-tile-art") || tile).append(n);
  }

  // ---------- Galerie ----------
  // Nachrichten-Designs sind im Chat noch nicht eingebaut: ehrlicher Hinweis (anprobieren und anlegen geht)
  const CHAT_SOON = "Im Chat bald verfügbar";
  function packTile(p) {
    const chat = packItems(p).some((it) => it.type === "messageStyle");
    return `<button type="button" class="ds-pack" data-ds-pack="${esc(p.id)}" aria-label="${esc(packLabel(p))}">
        <span class="ds-tile-art">${packPreview(p)}</span>
        <span class="ds-tile-text"><b>${esc(p.name)}</b><small>${esc(fmt("{n} Teile", { n: packItems(p).length }))}</small>${chat ? `<small class="ds-soon" data-ds-soon>${esc(`${t("Nachrichten-Design")}: ${t(CHAT_SOON)}`)}</small>` : ""}</span>
        <span class="ds-tile-state" data-ds-state></span>
      </button>`;
  }
  function itemTile(it) {
    const p = it.packId ? packOf(it.packId) : null;
    return `<button type="button" class="ds-item" data-ds-item="${esc(it.id)}" data-type="${esc(it.type)}" aria-pressed="false" aria-label="${esc(itemLabel(it))}">
        <span class="ds-tile-art">${preview(it)}</span>
        <span class="ds-tile-text"><b>${esc(partName(it))}</b><small>${esc(p ? fmt("aus {pack}", { pack: p.name }) : t("Einzelteil"))}</small></span>
        <span class="ds-tile-state" data-ds-state></span>
      </button>`;
  }
  function allItems() {
    const order = [...COLOR_PACKS, ...NOIR_PACKS];
    const rank = (it) => { const i = order.indexOf(it.packId); return i < 0 ? order.length : i; };
    return SLOTS.flatMap((s) => X.list(s.type).slice().sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "de")));
  }
  function gridHtml() {
    const list = allItems().filter((it) => filter === "all" || it.type === filter);
    return list.map(itemTile).join("");
  }
  function chipsHtml() {
    const chips = [["all", "Alle"], ...SLOTS.map((s) => [s.type, s.filter])];
    return chips.map(([v, label]) => `<button type="button" data-ds-filter="${esc(v)}" aria-pressed="${filter === v}">${esc(t(label))}</button>`).join("");
  }
  function packsHtml(ids) {
    return ids.map(packOf).filter(Boolean).map(packTile).join("");
  }

  // ---------- „Dein Design“ ----------
  // Wert eines Bereichs: Karte = Platz „Rahmen der Karte“, sonst frames[Bereich]; "" = ohne Rahmen
  const areaValue = (d, a) => (a === "card" ? d.frame || "" : d.frames[a] || "");
  function frameOptions(area, value) {
    // Nur Rahmen für diesen Bereich (Kirschblüte kb-* gibt es nur für die Karte); ohne Angabe: überall
    const eng = area === "page" ? "publicPage" : area;
    const list = X.list("frame").filter((it) => !it.areas.length || it.areas.includes(eng))
      .sort((a, b) => fullName(a).localeCompare(fullName(b), "de"));
    const opt = (v, label) => `<option value="${esc(v)}"${v === value ? " selected" : ""}>${esc(label)}</option>`;
    const known = !value || list.some((it) => it.id === value);
    return opt("", t("Ohne Rahmen"))
      + list.map((it) => opt(it.id, fullName(it))).join("")
      + (known ? "" : opt(value, t("Dieses Design gibt es nicht mehr.")));
  }
  function mineHtml() {
    const rows = SLOTS.map((s) => {
      const v = draft[s.key], it = item(v), changed = v !== saved[s.key];
      const gone = v && !it;
      const inactive = v && !changed && !server.allowed;
      return `<li class="ds-row${changed ? " is-try" : ""}">
          <span class="ds-row-pv">${it ? preview(it, "xs") : '<span class="ds-pv ds-pv-none is-xs" aria-hidden="true"></span>'}</span>
          <span class="ds-row-text">
            <span class="ds-row-slot">${esc(t(s.label))}</span>
            <b class="ds-row-val">${it ? esc(rowName(it)) : gone ? esc(t("Dieses Design gibt es nicht mehr.")) : esc(t("Keins"))}</b>
            ${inactive && it ? `<small class="ds-row-note">${esc(t("Nicht freigeschaltet – andere sehen es nicht"))}</small>` : ""}
            ${s.key === "bubble" ? `<small class="ds-soon" data-ds-soon>${esc(t(CHAT_SOON))}</small>` : ""}
          </span>
          ${changed ? `<span class="ds-badge">${esc(t("Anprobe"))}</span>` : ""}
          <span class="ds-row-acts">
            <button type="button" class="ds-link" data-ds-change="${esc(s.type)}" aria-label="${esc(t(s.label))}: ${esc(t("Ändern"))}">${esc(t("Ändern"))}</button>
            ${v ? `<button type="button" class="ds-link" data-ds-remove="${esc(s.key)}" aria-label="${esc(t(s.label))}: ${esc(t("Entfernen"))}">${esc(t("Entfernen"))}</button>` : ""}
          </span>
        </li>`;
    }).join("");
    const none = !hasAny(draft) && !hasAny(saved);
    return `<h2 id="ds-mine-head">${esc(t("Dein Design"))}</h2>
      ${none ? `<p class="hint">${esc(t("Noch nichts angelegt. Tippe unten auf ein Paket oder Teil, um es an deinem Profil anzuprobieren."))}</p>` : ""}
      ${none ? "" : `<ul class="ds-rows">${rows}</ul>`}
      <details class="ds-areas"${AREAS.some(([a]) => a !== "card" && draft.frames[a]) ? " open" : ""}>
        <summary>${esc(t("Rahmen je Bereich"))}</summary>
        <div class="ds-area-grid">${AREAS.map(([a, label]) => `<label class="lk-field"><span>${esc(t(label))}</span>
          <select data-ds-area="${a}"${a === "message" && item(draft.bubble) ? " disabled" : ""}>${frameOptions(a, areaValue(draft, a))}</select></label>`).join("")}</div>
        ${item(draft.bubble) ? `<p class="hint">${esc(t("Dein Nachrichten-Design bringt schon einen Rahmen mit."))}</p>` : ""}
      </details>
      <label class="lk-own ds-still"><input type="checkbox" data-ds-still${draft.still ? " checked" : ""}> <span><b>${esc(t("Ohne Bewegung"))}</b><br>${esc(t("Deine Designs bleiben überall stehen – keine Animationen, Effekte nur als ruhiges Bild. Wirkt zurückhaltender."))}</span></label>
      ${hasAny(draft) ? `<p class="ds-clear"><button type="button" class="ds-link" data-ds-clear>${esc(t("Alle Designs entfernen"))}</button></p>` : ""}`;
  }

  // ---------- Bühne ----------
  function stageHtml() {
    const name = String(me.name || "").trim() || t("Dein Name");
    const head = String(me.headline || "").trim();
    const av = (cls) => (typeof avatar === "function" ? avatar(name, cls, me.avatar_path || "", me.avatar_item || "") : `<div class="avatar ${cls}" aria-hidden="true"><span>${esc(name[0])}</span></div>`)
      .replace('<div class="avatar', '<div data-cx="avatar" class="avatar');
    const cardData = { ...(card || {}), name: (card && card.name) || name, design: (card && card.design) || {} };
    const cardHtml = window.XyntalCardHtml ? window.XyntalCardHtml(cardData, { t }) : "";
    const surf = (area, label, body) => `<div class="ds-surf ds-surf-${area}">
        <div class="ds-surf-head"><span>${esc(t(label))}</span>
          <label class="ds-here"><span aria-hidden="true">${esc(t("Rahmen hier"))}</span><select data-ds-area="${area}" aria-label="${esc(fmt("Rahmen für {area}", { area: t(label) }))}"></select></label></div>
        ${area === "message" ? `<p class="ds-soon" data-ds-soon>${esc(t(CHAT_SOON))}</p><p class="ds-here-note" data-ds-msgnote hidden>${esc(t("Dein Nachrichten-Design bringt schon einen Rahmen mit."))}</p>` : ""}
        <div class="ds-surf-body">${body}</div>
      </div>`;
    return `<div class="ds-stage" role="region" aria-label="${esc(t("Vorschau mit deinem Profil"))}" data-ds-stage>
      ${surf("card", "Karte", `<div class="xcard-host ds-cardhost">${cardHtml}</div>`)}
      ${surf("nameplate", "Namensschild", `<div class="ds-member" data-cx="nameplate">${av("ds-av32")}<span class="ds-member-text"><b data-ds-name title="${esc(name)}">${esc(name)}</b>${head ? `<small title="${esc(head)}">${esc(head)}</small>` : ""}</span></div>`)}
      ${surf("message", "Chat", `<div class="ds-chat"><p class="ds-msg">${esc(t("Hast du diese Woche Zeit für einen Call?"))}</p><div class="ds-msg is-mine" data-cx="message" data-cx-mine="1"><span>${esc(t("Klar – Donnerstag um 10?"))}</span></div></div>`)}
      ${surf("profile", "Profil-Kopf", `<div class="ds-phead" data-cx="profile"><div class="ds-phead-banner" data-cx="banner"></div><div class="ds-phead-row">${av("ds-av56")}<span class="ds-member-text"><b title="${esc(name)}">${esc(name)}</b>${head ? `<small title="${esc(head)}">${esc(head)}</small>` : ""}</span></div></div>`)}
    </div>`;
  }

  function sideHtml() {
    return `<div class="ds-sheet-head">
        <h2 id="ds-sheet-title" tabindex="-1">${esc(t("Anprobe"))}</h2>
        <button type="button" class="ds-x" data-ds-close aria-label="${esc(t("Anprobe schließen"))}">×</button>
      </div>
      <div class="ds-side-body">
        <div class="ds-trypack" data-ds-trypack hidden></div>
        ${stageHtml()}
      </div>
      <div class="ds-bar" data-ds-bar hidden>
        <span class="ds-bar-count" data-ds-count></span>
        <span class="ds-bar-acts">
          <button type="button" class="btn btn-ghost btn-small" data-ds-discard>${esc(t("Verwerfen"))}</button>
          <button type="button" class="btn btn-small" data-ds-save></button>
          <span class="ds-nocard" data-ds-nocard hidden>${esc(t("Leg zuerst deine Xyntal-Karte an."))} <a class="text-link" href="#karte">${esc(t("Zur Xyntal-Karte"))}</a></span>
        </span>
      </div>`;
  }

  function dialogHtml() {
    return `<dialog class="ds-dlg" data-ds-dlg aria-labelledby="ds-dlg-title">
        <h2 id="ds-dlg-title" tabindex="-1">${esc(t("Gestaltungspaket freischalten"))}</h2>
        <p data-ds-dlg-text></p>
        ${window.XyntalDesignPack ? window.XyntalDesignPack.boxHtml() : ""}
        <p class="mk-status" data-ds-dlg-status role="status" aria-live="polite"></p>
        <div class="ds-dlg-acts"><button type="button" class="btn btn-ghost" data-ds-dlg-close>${esc(t("Weiter anprobieren"))}</button></div>
      </dialog>`;
  }

  function packBoxHtml() {
    if (server.allowed) return `<p class="ds-active">${esc(t("✓ Gestaltungspaket aktiv – alle Designs sind freigeschaltet."))}</p>`;
    return window.XyntalDesignPack ? window.XyntalDesignPack.boxHtml() : "";
  }

  // ---------- Zeichnen ----------
  const $ = (sel) => root.querySelector(sel);
  function skeleton() {
    root.innerHTML = `<div class="ds">
        <p class="hint ds-intro">${esc(t("Rahmen, Avatar-Dekos, Namensschilder und Effekte für dein Profilbild, deine Karte, deine Seite und die Mitgliederliste. Reichweite und Funktionen bleiben für alle gleich."))}</p>
        <p class="mk-status" role="status" aria-live="polite">${esc(t("Designs werden geladen …"))}</p>
        <div class="ds-packs" aria-hidden="true">${'<span class="ds-skel ds-skel-pack"></span>'.repeat(4)}</div>
        <div class="ds-grid" aria-hidden="true">${'<span class="ds-skel ds-skel-item"></span>'.repeat(8)}</div>
      </div>`;
  }
  function failed() {
    root.innerHTML = `<div class="ds">
        <p class="hint ds-intro">${esc(t("Rahmen, Avatar-Dekos, Namensschilder und Effekte für dein Profilbild, deine Karte, deine Seite und die Mitgliederliste. Reichweite und Funktionen bleiben für alle gleich."))}</p>
        <div class="card-form ds-error"><p role="status" aria-live="polite">${esc(t("Die Designs konnten nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal."))}</p>
        <div><button type="button" class="btn btn-small" data-ds-retry>${esc(t("Erneut laden"))}</button></div></div>
      </div>`;
  }

  function render() {
    if (phase !== "ready") return;
    if (sheetOpen) closeSheet(false);
    root.innerHTML = `<div class="ds">
        <p class="hint ds-intro">${esc(t("Rahmen, Avatar-Dekos, Namensschilder und Effekte für dein Profilbild, deine Karte, deine Seite und die Mitgliederliste. Reichweite und Funktionen bleiben für alle gleich."))}</p>
        <div class="ds-packbox" data-ds-packbox>${packBoxHtml()}</div>
        <div class="ds-cols">
          <div class="ds-main">
            <section class="card-form ds-mine" aria-labelledby="ds-mine-head" data-ds-mine>${mineHtml()}</section>
            <section class="ds-sec" aria-labelledby="ds-packs-head">
              <h2 id="ds-packs-head">${esc(t("Pakete"))}</h2>
              ${server.allowed ? "" : `<p class="hint">${esc(t("Alle Designs sind im Gestaltungspaket. Anprobieren ist frei."))}</p>`}
              <h3>${esc(t("Farbe"))}</h3>
              <div class="ds-packs">${packsHtml(COLOR_PACKS)}</div>
              <h3>${esc(t("Noir · Schwarz-weiße Tusche"))}</h3>
              <p class="hint">${esc(t("Handgezeichnet in Schwarz-Weiß. Wirkt ruhig und edel – mit „Ohne Bewegung“ auch ganz zurückhaltend."))}</p>
              <div class="ds-packs">${packsHtml(NOIR_PACKS)}</div>
            </section>
            <section class="ds-sec" aria-labelledby="ds-items-head">
              <h2 id="ds-items-head">${esc(t("Einzelteile"))}</h2>
              <div class="ds-chips" role="group" aria-label="${esc(t("Einzelteile filtern"))}" data-ds-chips>${chipsHtml()}</div>
              <div class="ds-grid" data-ds-grid>${gridHtml()}</div>
            </section>
          </div>
          <aside class="ds-side" data-ds-side aria-labelledby="ds-sheet-title">${sideHtml()}</aside>
        </div>
        <div class="ds-mini" data-ds-mini hidden>
          <p class="mk-status" data-ds-status role="status" aria-live="polite"></p>
          <div class="ds-mini-bar" data-ds-minibar hidden><span data-ds-mini-count></span><button type="button" class="btn btn-small" data-ds-open>${esc(t("Ansehen"))}</button></div>
        </div>
        ${dialogHtml()}
      </div>`;
    if (window.XyntalDesignPack) window.XyntalDesignPack.loadPrice(root);
    if (typeof hydrateAvatars === "function") hydrateAvatars();
    placeStatus();
    say(lastStatus.text, lastStatus.kind);
    decorate(root);
    sync();
  }

  // Leichtes Nachziehen nach jeder Änderung: Zustände der Kacheln, „Dein Design“, Bühne, Aktionsleiste
  function sync() {
    if (phase !== "ready" || !$(".ds-cols")) return;
    const n = changes();
    root.querySelectorAll("[data-ds-item]").forEach((b) => {
      const it = item(b.dataset.dsItem);
      if (!it) return;
      const key = SLOT_OF[it.type].key;
      const on = draft[key] === it.id && saved[key] !== it.id;
      const worn = saved[key] === it.id && draft[key] === it.id;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.classList.toggle("is-try", on);
      b.setAttribute("aria-label", itemLabel(it));
      const st = b.querySelector("[data-ds-state]");
      st.textContent = on ? t("Anprobe") : worn ? `✓ ${t("Angelegt")}` : server.allowed ? "" : t("Im Gestaltungspaket");
      st.className = `ds-tile-state${on ? " is-try" : worn ? " is-on" : server.allowed ? "" : " is-lock"}`;
    });
    root.querySelectorAll("[data-ds-pack]").forEach((b) => {
      const p = packOf(b.dataset.dsPack);
      const worn = packWorn(p);
      const trying = tryPack && tryPack.id === p.id;
      b.classList.toggle("is-try", !!trying);
      b.setAttribute("aria-label", packLabel(p));
      const st = b.querySelector("[data-ds-state]");
      st.textContent = trying ? t("Anprobe") : worn ? `✓ ${t("Angelegt")}` : server.allowed ? "" : t("Im Gestaltungspaket");
      st.className = `ds-tile-state${trying ? " is-try" : worn ? " is-on" : server.allowed ? "" : " is-lock"}`;
    });
    // „Dein Design“ neu (Fokus bleibt auf einem gleichwertigen Element)
    const mine = $("[data-ds-mine]");
    const focusSel = focusKey(document.activeElement, mine);
    const open = mine.querySelector("details") && mine.querySelector("details").open;
    mine.innerHTML = mineHtml();
    if (open) mine.querySelector("details").open = true;
    decorate(mine);
    restoreFocus(mine, focusSel);
    // Rahmen-Auswahl auf der Bühne
    root.querySelectorAll(".ds-stage select[data-ds-area]").forEach((s) => {
      const a = s.dataset.dsArea;
      s.innerHTML = frameOptions(a, areaValue(draft, a));
      s.disabled = a === "message" && !!item(draft.bubble);
    });
    const note = $("[data-ds-msgnote]");
    if (note) note.hidden = !item(draft.bubble);
    // Paket in Anprobe
    const tp = $("[data-ds-trypack]");
    const p = tryPack && packOf(tryPack.id);
    if (p) {
      const items = packItems(p);
      tp.hidden = false;
      tp.innerHTML = `<p class="ds-trypack-head">${esc(fmt("Paket {name} · {n} Teile", { name: p.name, n: items.length }))}</p>
        <div class="ds-trypack-list">${items.map((it) => `<label class="ds-check"><input type="checkbox" data-ds-part="${esc(it.id)}"${tryPack.on.has(it.id) ? " checked" : ""}> <span>${esc(partLabel(it))}</span></label>`).join("")}</div>`;
    } else { tp.hidden = true; tp.textContent = ""; }
    // Aktionsleiste
    const bar = $("[data-ds-bar]");
    bar.hidden = n === 0;
    const count = n === 1 ? t("Anprobe · 1 Änderung") : fmt("Anprobe · {n} Änderungen", { n });
    $("[data-ds-count]").textContent = count;
    $("[data-ds-mini-count]").textContent = count;
    const btn = $("[data-ds-save]");
    const noCard = hasCard === false;
    btn.hidden = noCard;
    $("[data-ds-nocard]").hidden = !noCard;
    btn.textContent = saveLabel();
    btn.disabled = busy;
    miniState();
    applyStage();
  }
  function saveLabel() {
    if (needsPack()) return t("Freischalten und anlegen");
    const p = tryPack && packOf(tryPack.id);
    if (p) return packWhole(p) ? t("Paket komplett anlegen") : t("Auswahl anlegen");
    return t("Anlegen");
  }
  function focusKey(el, scope) {
    if (!el || !scope.contains(el)) return null;
    for (const a of ["data-ds-change", "data-ds-remove", "data-ds-area", "data-ds-still", "data-ds-clear"]) {
      if (el.hasAttribute(a)) return { a, v: el.getAttribute(a) };
    }
    if (el.tagName === "SUMMARY") return { a: "summary" };
    return null;
  }
  function restoreFocus(scope, k) {
    if (!k) return;
    const el = k.a === "summary" ? scope.querySelector("summary")
      : scope.querySelector(`[${k.a}${k.v ? `="${CSS.escape(k.v)}"` : ""}]`) || scope.querySelector("[data-ds-change]");
    if (el) el.focus({ preventScroll: true });
  }

  const stageApply = { token: 0 };
  function applyStage() {
    const stage = $("[data-ds-stage]");
    if (!stage || !window.XyntalCardCosmetics) return;
    const look = viewLook(draft);
    window.XyntalCardCosmetics.apply(stage, look, { key: `ds-stage-${look.effect || ""}` });
  }

  // ---------- Meldungen ----------
  function say(text, kind) {
    lastStatus = { text: text || "", kind: kind || "" };
    const out = root.querySelector("[data-ds-status]");
    if (!out) return;
    out.textContent = lastStatus.text;
    out.className = "mk-status" + (lastStatus.kind ? ` is-${lastStatus.kind}` : "");
    miniState();
  }
  // Die Meldungszeile sitzt am Bildschirm über der Aktionsleiste (breit) bzw. unten in der schmalen Leiste
  function placeStatus() {
    const out = root.querySelector("[data-ds-status]"), side = $("[data-ds-side]"), mini = $("[data-ds-mini]");
    if (!out || !side || !mini) return;
    const target = mq.matches && !sheetOpen ? mini : side;
    if (out.parentElement !== target) {
      if (target === side) side.querySelector("[data-ds-bar]").before(out);
      else mini.prepend(out);
    }
    side.classList.toggle("is-sheet", mq.matches);
    if (mq.matches) {
      side.hidden = !sheetOpen;
      side.setAttribute("role", "dialog");
      side.setAttribute("aria-modal", "true");
    } else {
      side.hidden = false;
      side.removeAttribute("role");
      side.removeAttribute("aria-modal");
    }
    miniState();
  }
  function miniState() {
    const mini = $("[data-ds-mini]");
    if (!mini) return;
    const small = mq.matches && !sheetOpen;
    const n = changes();
    $("[data-ds-minibar]").hidden = !(small && n > 0);
    mini.hidden = !small || (n === 0 && !lastStatus.text);
  }

  // ---------- Anprobieren ----------
  function trySlot(it, announce) {
    const key = SLOT_OF[it.type].key;
    if (draft[key] === it.id && saved[key] !== it.id) {
      draft[key] = saved[key];
      if (announce) say(fmt("{part} abgelegt", { part: partName(it) }));
    } else {
      draft[key] = it.id;
      if (announce) say(fmt("{part} anprobiert", { part: partName(it) }));
    }
    // Teil ersetzt ein Teil des Pakets in Anprobe: dort abhaken (eine Variante desselben Pakets dafür anhaken)
    syncPackSlot(key);
  }
  function tryWholePack(p) {
    if (tryPack) for (const [k, v] of Object.entries(tryPack.prev)) draft[k] = v;
    const prev = {};
    const base = packBase(p);
    for (const it of base) { const k = slotKey(it); if (!(k in prev)) prev[k] = draft[k]; draft[k] = it.id; }
    tryPack = { id: p.id, on: new Set(base.map((it) => it.id)), prev };
    say(fmt("Paket {name} anprobiert", { name: p.name }));
  }
  function togglePart(id, on) {
    const it = item(id);
    if (!it || !tryPack) return;
    const k = SLOT_OF[it.type].key;
    if (on) { draft[k] = it.id; syncPackSlot(k); }
    else { draft[k] = tryPack.prev[k] ?? saved[k]; tryPack.on.delete(it.id); }
  }
  function discard() {
    draft = clone(saved);
    tryPack = null;
    say(t("Anprobe verworfen."));
  }

  // ---------- Sheet (< 960 px) ----------
  function openSheet(trigger) {
    if (!mq.matches) return;
    sheetOpen = true;
    sheetTrigger = trigger || null;
    document.documentElement.classList.add("ds-locked");
    placeStatus();
    applyStage();
    $("#ds-sheet-title").focus();
  }
  function closeSheet(refocus = true) {
    if (!sheetOpen) return;
    sheetOpen = false;
    document.documentElement.classList.remove("ds-locked");
    placeStatus();
    const back = sheetTrigger;
    sheetTrigger = null;
    if (refocus && back && back.isConnected) back.focus();
  }
  mq.addEventListener("change", () => { if (!mq.matches) closeSheet(false); placeStatus(); });

  // ---------- Dialog ohne Paket ----------
  function openDialog(trigger) {
    const dlg = $("[data-ds-dlg]");
    if (!dlg) return;
    dlgTrigger = trigger;
    $("[data-ds-dlg-text]").textContent = fmt("Du hast {n} Designs anprobiert. Mit dem Gestaltungspaket legst du sie an – und alle anderen Designs sind auch dabei.", { n: tried().size });
    const st = $("[data-ds-dlg-status]");
    st.textContent = ""; st.className = "mk-status";
    if (window.XyntalDesignPack) window.XyntalDesignPack.loadPrice(dlg);
    dlg.showModal();
    $("#ds-dlg-title").focus();
  }
  function closeDialog() {
    const dlg = $("[data-ds-dlg]");
    if (dlg && dlg.open) dlg.close();
  }
  function dlgSay(text, kind) {
    const st = $("[data-ds-dlg-status]");
    if (!st) return;
    st.textContent = text;
    st.className = "mk-status" + (kind ? ` is-${kind}` : "");
  }

  // ---------- Anlegen ----------
  async function save(opts) {
    const o = opts || {};
    if (busy || hasCard === false) return;
    if (needsPack()) { openDialog($("[data-ds-save]")); return; }
    busy = true;
    sync();
    say(t("Wird angelegt …"));
    const p = tryPack && packOf(tryPack.id);
    const whole = packWhole(p);
    const sent = tried().size > 0;
    try {
      const { data, error } = await sb.rpc("save_my_card_look", { p_look: payload(draft) });
      if (error) throw error;
      if (!data || typeof data !== "object") throw new Error("leer");
      server = data;
      saved = norm(data.look);
      document.dispatchEvent(new CustomEvent("xyntal:look-saved", { detail: { source: "designs", state: data } }));
      // Erfolg nur, wenn genau das Gewünschte gespeichert ist (ohne Paket übernimmt der Server nur das Entfernen)
      if (!sameDesign(saved, draft)) {
        busy = false;
        say(data.allowed ? t("Dein Design konnte nicht angelegt werden. Deine Anprobe bleibt erhalten – versuch es gleich noch einmal.")
          : sent && o.voucher ? t("Das Gestaltungspaket ist noch nicht freigeschaltet. Versuch es in einer Minute noch einmal.")
          : t("Designs gehören zum Gestaltungspaket. Kauf es oder löse einen Gutschein ein."), "error");
        render();
        if (!data.allowed && !o.voucher) openDialog($("[data-ds-save]"));
        return;
      }
      draft = clone(saved);
      tryPack = null;
      busy = false;
      lastStatus = { text: o.voucher ? t("Gutschein eingelöst – dein Design ist angelegt ✓") : whole ? fmt("{pack} ist angelegt ✓", { pack: p.name }) : t("Dein Design ist angelegt ✓"), kind: "ok" };
      render();
    } catch (err) {
      busy = false;
      const msg = String((err && (err.message || err.code)) || "");
      if (msg.includes("XYNTAL_LOOK:no_card")) { hasCard = false; say(t("Leg zuerst deine Xyntal-Karte an."), "error"); }
      else if (!navigator.onLine || (err instanceof TypeError)) say(t("Keine Verbindung. Deine Anprobe bleibt erhalten – versuch es noch einmal, sobald du online bist."), "error");
      else if (/design.?pack|XYNTAL_LOOK:pack/i.test(msg)) say(t("Designs gehören zum Gestaltungspaket. Kauf es oder löse einen Gutschein ein."), "error");
      else say(t("Dein Design konnte nicht angelegt werden. Deine Anprobe bleibt erhalten – versuch es gleich noch einmal."), "error");
      sync();
    }
  }

  // ---------- Ereignisse ----------
  function focusFirst(type) {
    const first = root.querySelector(`[data-ds-grid] [data-ds-item]${type === "all" ? "" : `[data-type="${CSS.escape(type)}"]`}`);
    if (first) { first.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); first.focus({ preventScroll: true }); }
  }
  function setFilter(v) {
    filter = v === "all" || SLOTS.some((s) => s.type === v) ? v : "all";
    $("[data-ds-chips]").innerHTML = chipsHtml();
    const grid = $("[data-ds-grid]");
    grid.innerHTML = gridHtml();
    decorate(grid);
    sync();
  }

  root.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b || !root.contains(b) || b.disabled) return;
    if (b.hasAttribute("data-ds-retry")) { start(); return; }
    if (phase !== "ready") return;
    if (b.dataset.dsPack) {
      const p = packOf(b.dataset.dsPack);
      if (!p) return;
      tryWholePack(p); sync(); openSheet(b); return;
    }
    if (b.dataset.dsItem) {
      const it = item(b.dataset.dsItem);
      if (!it) return;
      trySlot(it, true); sync(); openSheet(b); return;
    }
    if (b.dataset.dsFilter) { setFilter(b.dataset.dsFilter); return; }
    if (b.dataset.dsChange) { setFilter(b.dataset.dsChange); focusFirst(b.dataset.dsChange); return; }
    if (b.dataset.dsRemove) {
      const s = SLOTS.find((x) => x.key === b.dataset.dsRemove);
      if (!s) return;
      draft[s.key] = null;
      syncPackSlot(s.key);
      sync(); return;
    }
    if (b.hasAttribute("data-ds-clear")) {
      for (const s of SLOTS) draft[s.key] = null;
      for (const [a] of AREAS) draft.frames[a] = "";
      tryPack = null;
      say(t("Alle Designs aus der Anprobe genommen. Mit „Anlegen“ entfernst du sie."));
      sync(); return;
    }
    if (b.hasAttribute("data-ds-discard")) { discard(); sync(); return; }
    if (b.hasAttribute("data-ds-save")) { save(); return; }
    if (b.hasAttribute("data-ds-close")) { closeSheet(); return; }
    if (b.hasAttribute("data-ds-open")) { openSheet(b); return; }
    if (b.hasAttribute("data-ds-dlg-close")) { closeDialog(); return; }
    if (b.hasAttribute("data-buy-pack")) {
      if (!window.XyntalDesignPack) return;
      // Anprobe über den Kauf retten; Stripe führt zurück nach /profil#designs
      try { sessionStorage.setItem(TRY_KEY, JSON.stringify({ draft: payload(draft), pack: tryPack ? { id: tryPack.id, on: [...tryPack.on], prev: tryPack.prev } : null })); } catch { /* ohne Rettung */ }
      b.disabled = true;
      const inDlg = !!b.closest("[data-ds-dlg]");
      (inDlg ? dlgSay : say)(t("Weiter zu Stripe …"));
      const err = await window.XyntalDesignPack.buy(`${location.origin}${location.pathname}#designs`, "designs");
      if (!err) return;
      try { sessionStorage.removeItem(TRY_KEY); sessionStorage.removeItem("xy-pack-buy"); } catch { /* egal */ }
      b.disabled = false;
      (inDlg ? dlgSay : say)(err, "error");
    }
  });

  root.addEventListener("change", (e) => {
    const el = e.target;
    if (phase !== "ready") return;
    if (el.matches("select[data-ds-area]")) {
      const a = el.dataset.dsArea, v = item(el.value) ? el.value : "";
      if (a === "card") {
        draft.frame = v || null;
        syncPackSlot("frame");
      }
      else if (AREAS.some(([x]) => x === a)) draft.frames[a] = v;
      sync();
    } else if (el.matches("[data-ds-still]")) {
      draft.still = el.checked; sync();
    } else if (el.matches("[data-ds-part]")) {
      togglePart(el.dataset.dsPart, el.checked); sync();
      const again = root.querySelector(`[data-ds-part="${CSS.escape(el.dataset.dsPart)}"]`);
      if (again) again.focus();
    }
  });

  // Gutschein (Paket-Box oben oder im Dialog)
  root.addEventListener("submit", async (e) => {
    const f = e.target.closest("[data-voucher]");
    if (!f || !window.XyntalDesignPack) return;
    e.preventDefault();
    const code = f.code.value.trim();
    if (!code) { f.code.focus(); return; }
    const inDlg = !!f.closest("[data-ds-dlg]");
    const tell = inDlg ? dlgSay : say;
    f.querySelector("button").disabled = true;
    tell(t("Gutschein wird geprüft …"));
    const res = await window.XyntalDesignPack.redeem(code);
    f.querySelector("button").disabled = false;
    if (!res.ok) { tell(res.message, "error"); return; }
    const r = await sb.rpc("get_my_card_look");
    if (!r.error && r.data) {
      server = r.data;
      saved = norm(server.look);
      document.dispatchEvent(new CustomEvent("xyntal:look-saved", { detail: { source: "designs", state: server } }));
    }
    if (inDlg) {
      closeDialog();
      await save({ voucher: true });
      return;
    }
    lastStatus = { text: t("Gutschein eingelöst – das Gestaltungspaket ist freigeschaltet ✓"), kind: "ok" };
    render();
  });

  // Sheet: Esc schließt, Tab bleibt im Sheet
  root.addEventListener("keydown", (e) => {
    if (!sheetOpen) return;
    const side = $("[data-ds-side]");
    if (!side.contains(e.target)) return;
    if (e.key === "Escape") { e.preventDefault(); closeSheet(); return; }
    if (e.key !== "Tab") return;
    const list = [...side.querySelectorAll('button, [href], select, input, [tabindex]:not([tabindex="-1"])')].filter((n) => !n.disabled && n.offsetParent !== null);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === $("#ds-sheet-title"))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  // Dialog zu (Esc, „Weiter anprobieren“): zurück auf den Auslöser
  root.addEventListener("close", (e) => {
    if (!e.target.matches || !e.target.matches("[data-ds-dlg]")) return;
    const back = dlgTrigger;
    dlgTrigger = null;
    if (back && back.isConnected) back.focus();
  }, true);
  // Link „Zur Xyntal-Karte“ im Sheet: Sheet schließen
  root.addEventListener("click", (e) => { if (e.target.closest('a[href="#karte"]')) closeSheet(false); });

  document.addEventListener("xyntal:lang", () => { if (phase === "ready") render(); else if (phase === "error") failed(); });
  // Andere Stellen (Aussehen, Gutschein dort) haben gespeichert: Stand übernehmen, Anprobe bleibt
  document.addEventListener("xyntal:look-saved", (e) => {
    const d = e.detail;
    if (!d || d.source === "designs" || !d.state || phase !== "ready") return;
    const before = changes() ? null : true;
    server = d.state;
    saved = norm(server.look);
    if (before) draft = clone(saved);
    render();
  });

  // ---------- Laden ----------
  function loadCss(href) {
    if (document.querySelector(`link[href="${href}"]`)) return Promise.resolve();
    return new Promise((ok) => {
      const l = document.createElement("link");
      l.rel = "stylesheet"; l.href = href;
      l.onload = ok; l.onerror = ok;
      document.head.append(l);
    });
  }
  async function start() {
    phase = "loading";
    skeleton();
    try {
      if (!window.XyntalCardCosmetics) throw new Error("engine");
      const rpc = (name) => sb.rpc(name).then((r) => { if (r.error) throw r.error; return r.data; });
      const [engine, look, myCard, member] = await Promise.all([
        window.XyntalCardCosmetics.load(),
        rpc("get_my_card_look"),
        rpc("get_my_card").catch(() => undefined),
        typeof currentMember === "function" ? currentMember().catch(() => null) : null,
        loadCss("/xcard.css?v=108"),
      ]);
      X = engine;
      if (!X || !X.list().length || !look || typeof look !== "object") throw new Error("leer");
      server = { look: {}, allowed: false, pack: false, ...look };
      card = myCard && typeof myCard === "object" ? myCard : null;
      hasCard = myCard === undefined ? true : !!card;
      if (member) me = { name: member.name || "", headline: member.headline || "", avatar_path: member.avatar_path || "", avatar_item: member.avatar_item || "" };
      else if (card) me.name = card.name || "";
      saved = norm(server.look);
      draft = clone(saved);
      tryPack = null;
      phase = "ready";
      stripeReturn();
      render();
    } catch {
      phase = "error";
      failed();
    }
  }
  // Zurück von Stripe (Kauf aus den Profil-Designs): Anprobe wiederherstellen
  function stripeReturn() {
    const outcome = checkoutOutcome();
    let mine = false, stored = null;
    try {
      mine = sessionStorage.getItem("xy-pack-buy") === "designs";
      if (mine) sessionStorage.removeItem("xy-pack-buy");
      stored = JSON.parse(sessionStorage.getItem(TRY_KEY) || "null");
      sessionStorage.removeItem(TRY_KEY);
    } catch { /* egal */ }
    if (!outcome || !mine) return;
    if (stored && stored.draft) {
      const d = norm(stored.draft);
      // Nur Kennungen aus dem Katalog übernehmen
      for (const s of SLOTS) if (d[s.key] && !item(d[s.key]) && d[s.key] !== saved[s.key]) d[s.key] = saved[s.key];
      for (const [a] of AREAS) if (validId(d.frames[a]) && !item(d.frames[a])) d.frames[a] = saved.frames[a];
      draft = d;
      const p = stored.pack && packOf(stored.pack.id);
      if (p) {
        const ids = new Set(packItems(p).map((it) => it.id));
        const prev = {};
        for (const s of SLOTS) if (stored.pack.prev && stored.pack.prev[s.key] !== undefined) prev[s.key] = validId(stored.pack.prev[s.key]) ? stored.pack.prev[s.key] : null;
        tryPack = { id: p.id, on: new Set((Array.isArray(stored.pack.on) ? stored.pack.on : []).filter((id) => ids.has(id))), prev };
        if (!tryPack.on.size) tryPack = null;
      }
    }
    lastStatus = outcome === "success"
      ? { text: t("Danke! Das Gestaltungspaket wird gleich freigeschaltet. Deine Anprobe ist noch da – tippe in einer Minute auf „Anlegen“."), kind: "ok" }
      : { text: t("Bezahlung abgebrochen – es wurde nichts berechnet. Deine Anprobe ist noch da."), kind: "" };
  }
  // ?checkout=… von Stripe: tarif.js nimmt den Parameter gleich beim Laden aus der Adresse,
  // darum zusätzlich in der Adresse des Seitenaufrufs nachsehen
  function checkoutOutcome() {
    let v = new URLSearchParams(location.search).get("checkout");
    if (!v) {
      try {
        const nav = performance.getEntriesByType("navigation")[0];
        if (nav && nav.name) v = new URL(nav.name).searchParams.get("checkout");
      } catch { /* egal */ }
    }
    return v === "success" || v === "cancelled" || v === "cancel" ? v : null;
  }
  // Nach Stripe gleich in den Reiter springen
  try {
    if (checkoutOutcome() && sessionStorage.getItem("xy-pack-buy") === "designs" && location.hash !== "#designs") {
      history.replaceState(null, "", `${location.pathname}${location.search}#designs`);
    }
  } catch { /* egal */ }

  // profil.js ruft das beim Öffnen des Reiters auf
  window.openDesignsTab = () => {
    if (phase === "idle" || phase === "error") start();
    else if (phase === "ready") { placeStatus(); applyStage(); }
  };
})();
