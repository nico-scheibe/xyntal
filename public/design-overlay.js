// Design-Overlay: Profil-Designs anpassen wie in Discord. Links die Ebenen, in der Mitte die Teile, rechts die große
// Live-Vorschau mit Karte oder Profil. „Anwenden“ speichert, „Zurücksetzen“ verwirft, je Ebene „Keins“.
// Ersetzt die alte Galerie im Profil (designs-shop.js). Geöffnet aus dem Profil (/profil#designs) und aus dem Store.
//
//   XyntalDesignOverlay.open({ id, layer, trigger })   id: Artikel zum Anprobieren (Store „Jetzt anwenden“)
//   XyntalDesignOverlay.state()                        Promise { allowed, admin, look } (für Zusammenfassungen)
//
// Ebenen (unten nach oben): Hintergrund → Banner → Karte → Schrift → Avatar-Rahmen → Effekte → Dekoration
// (XyntalKatalog.LAYERS, gleiche Stufen wie cosmetics.css). Gespeichert wird über save_my_card_look; alle übrigen
// Schlüssel des look (Musik, Warteliste, Mauszeiger, Aufbau …) gehen unverändert mit. Gesperrte Teile (Entwurf,
// nur Admins) bleiben gespeichert, bis man die Ebene selbst ändert (Migration 20270108120000).
// Kauf und Gutschein: window.XyntalDesignPack (look-editor.js) – ein Kaufweg für die ganze Website.
(() => {
  "use strict";
  if (window.XyntalDesignOverlay) return;
  const V = "1";
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const fmt = (de, vars) => t(de).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : ""));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ID = /^[a-z0-9][a-z0-9.-]{0,47}$/;
  const validId = (v) => typeof v === "string" && v !== "none" && ID.test(v);
  const ENGINE_SLOTS = ["theme", "banner", "frame", "deco", "effect", "plate", "bubble"];
  const LOOK_SLOTS = ["font", "fx", "overlay"];
  const AREAS = [["profile", "Profil"], ["page", "Öffentliche Seite"], ["nameplate", "Namensschild"], ["banner", "Banner"]];
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  let K = null, X = null, arts = [], byId = new Map();
  let server = null, acc = { admin: false }, card = null, me = { name: "", headline: "", avatar_path: "", avatar_item: "" };
  let saved = null, draft = null, layer = "hintergrund", sub = "theme", area = "card", view = "card";
  let root = null, trigger = null, loading = null, busy = false, confirmClose = false, voucherOpen = false, statusMsg = { text: "", kind: "" };

  // ---------- Laden ----------
  const add = (tag, props) => new Promise((ok, fail) => {
    if (tag === "link" && document.querySelector(`link[href="${props.href}"]`)) return ok();
    if (tag === "script" && document.querySelector(`script[src="${props.src}"]`)) return ok();
    const n = document.createElement(tag);
    Object.assign(n, props);
    n.onload = ok;
    n.onerror = () => fail(new Error(props.src || props.href));
    document.head.append(n);
  });
  function deps() {
    return Promise.all([
      add("link", { rel: "stylesheet", href: `/design-overlay.css?v=${V}` }),
      add("link", { rel: "stylesheet", href: "/design-katalog.css?v=1" }),
      add("link", { rel: "stylesheet", href: "/card-look.css?v=4" }),
      add("link", { rel: "stylesheet", href: "/xcard.css?v=109" }),
      window.XyntalLook ? null : add("script", { src: "/card-look.js?v=4", async: false }),
      window.XyntalKatalog ? null : add("script", { src: "/design-katalog.js?v=1", async: false }),
    ]);
  }
  const rpc = (name, args) => sb.rpc(name, args).then((r) => { if (r.error) throw r.error; return r.data; });
  function load() {
    if (loading) return loading;
    loading = (async () => {
      if (typeof sb === "undefined" || !sb) throw new Error("ohne Verbindung");
      await deps();
      K = window.XyntalKatalog;
      const [engine, look, myCard, member, access] = await Promise.all([
        window.XyntalCardCosmetics.load(),
        rpc("get_my_card_look"),
        rpc("get_my_card").catch(() => undefined),
        typeof currentMember === "function" ? currentMember().catch(() => null) : null,
        K.access(),
      ]);
      X = engine;
      acc = access || { admin: false };
      X.setAccess(acc.source === "server" ? acc : { admin: acc.admin });
      server = { look: {}, allowed: false, ...look };
      card = myCard && typeof myCard === "object" ? myCard : null;
      if (member) me = { name: member.name || "", headline: member.headline || "", avatar_path: member.avatar_path || "", avatar_item: member.avatar_item || "" };
      else if (card) me.name = card.name || "";
      arts = K.build(X).filter((a) => a.ebene && a.ebene !== "seite" || a.typ === "bundle");
      byId = new Map(arts.map((a) => [a.id, a]));
      saved = norm(server.look);
      draft = clone(saved);
    })().catch((e) => { loading = null; throw e; });
    return loading;
  }

  // ---------- Zustand ----------
  function norm(look) {
    const lk = look && typeof look === "object" ? look : {};
    const d = { frames: {}, still: lk.still === true };
    for (const k of ENGINE_SLOTS) d[k] = validId(lk[k]) ? lk[k] : null;
    for (const k of LOOK_SLOTS) d[k] = typeof lk[k] === "string" && lk[k] !== K.SLOTS[k].none ? lk[k] : null;
    const fr = lk.frames && typeof lk.frames === "object" ? lk.frames : {};
    if (validId(fr.card)) d.frame = fr.card;
    for (const [a] of AREAS) d.frames[a] = validId(fr[a]) ? fr[a] : null;
    return d;
  }
  const clone = (d) => ({ ...d, frames: { ...d.frames } });
  const SLOT_KEYS = [...ENGINE_SLOTS, ...LOOK_SLOTS];
  function changes() {
    let n = 0;
    for (const k of SLOT_KEYS) if (draft[k] !== saved[k]) n++;
    for (const [a] of AREAS) if (draft.frames[a] !== saved.frames[a]) n++;
    if (draft.still !== saved.still) n++;
    return n;
  }
  // Artikel zu einem Wert im Platz k (Engine-Teil oder Aussehen)
  const artOf = (k, v) => (!v ? null : K.SLOTS[k].look ? byId.get(`look.${K.SLOTS[k].look}.${v}`) : byId.get(v));
  const isVisible = (a) => !!a && (a.status === "live" || acc.admin);
  const owned = (a) => !!a && (a.preis === "frei" || server.allowed === true);
  // Neue, nicht freigeschaltete Teile in der Anprobe
  function locked() {
    const out = [];
    for (const k of SLOT_KEYS) if (draft[k] && draft[k] !== saved[k]) { const a = artOf(k, draft[k]); if (a && !owned(a)) out.push(a); }
    for (const [x] of AREAS) if (draft.frames[x] && draft.frames[x] !== saved.frames[x]) { const a = byId.get(draft.frames[x]); if (a && !owned(a)) out.push(a); }
    return out;
  }

  // An den Server: gespeicherter look + Änderungen. Geänderte Ebene ohne Teil → ausdrücklich „Keins“ ('none' bzw. Standard),
  // damit ein gesperrtes, gespeichertes Teil nicht stehen bleibt. Unveränderte Ebenen gehen so zurück, wie sie kamen.
  function payload() {
    const raw = server.look && typeof server.look === "object" ? server.look : {};
    const look = JSON.parse(JSON.stringify(raw));
    const frames = look.frames && typeof look.frames === "object" ? look.frames : {};
    for (const k of SLOT_KEYS) {
      if (draft[k] === saved[k]) continue;
      if (draft[k]) look[k] = draft[k];
      else look[k] = K.SLOTS[k].look ? K.SLOTS[k].none : "none";
      if (k === "frame") delete frames.card;
    }
    for (const [x] of AREAS) {
      if (draft.frames[x] === saved.frames[x]) continue;
      if (draft.frames[x]) frames[x] = draft.frames[x]; else delete frames[x];
    }
    if (Object.keys(frames).length) look.frames = frames; else delete look.frames;
    if (draft.still) look.still = true; else delete look.still;
    return look;
  }
  // Für die Vorschau: nur sichtbare Teile
  function viewLook(d) {
    const look = { frames: {} };
    for (const k of ENGINE_SLOTS) if (validId(d[k]) && X.get(d[k]) && X.visible(d[k])) look[k] = d[k];
    for (const [x] of AREAS) if (validId(d.frames[x]) && X.get(d.frames[x]) && X.visible(d.frames[x])) look.frames[x === "page" ? "page" : x] = d.frames[x];
    if (d.still) look.still = true;
    return look;
  }

  // ---------- Markup ----------
  const firstName = () => (String(me.name || "").trim().split(/\s+/)[0] || t("Du"));
  function shell() {
    const el = document.createElement("div");
    el.className = "dov";
    el.hidden = true;
    el.setAttribute("data-no-i18n", "");
    el.innerHTML = `<div class="dov-backdrop" data-dov-close></div>
      <div class="dov-win" role="dialog" aria-modal="true" aria-labelledby="dov-title" data-lenis-prevent>
        <header class="dov-head">
          <h2 id="dov-title">${esc(t("Profil-Designs"))}</h2>
          <span class="dov-dirty" data-dov-dirty hidden></span>
          <button class="dov-x" type="button" data-dov-close aria-label="${esc(t("Schließen"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
        </header>
        <div class="dov-body" data-dov-body><p class="dov-wait" role="status">${esc(t("Designs werden geladen …"))}</p></div>
        <footer class="dov-foot" data-dov-foot hidden></footer>
      </div>`;
    document.body.append(el);
    return el;
  }
  function catsHtml() {
    const rows = K.LAYERS.map((L) => {
      const cur = L.slots.map((k) => draft[k] && (artOf(k, draft[k]) || { name: t("Nicht verfügbar") })).filter(Boolean)[0];
      const has = L.slots.some((k) => arts.some((a) => a.slot === k && isVisible(a)));
      if (!has) return "";
      const dirty = L.slots.some((k) => draft[k] !== saved[k]) || (L.key === "karte" && AREAS.some(([x]) => draft.frames[x] !== saved.frames[x]));
      return `<button type="button" role="tab" class="dov-cat${layer === L.key ? " is-on" : ""}" data-dov-layer="${L.key}" aria-selected="${layer === L.key}"
          tabindex="${layer === L.key ? 0 : -1}" aria-controls="dov-panel"><b>${esc(t(L.label))}${dirty ? '<i class="dov-cat-dot" aria-hidden="true"></i>' : ""}</b>
          <small>${esc(cur ? cur.name : t("Keins"))}</small></button>`;
    }).join("");
    const kol = arts.some((a) => a.typ === "bundle" && isVisible(a));
    return `<nav class="dov-cats" role="tablist" aria-orientation="vertical" aria-label="${esc(t("Ebenen"))}">
      ${kol ? `<button type="button" role="tab" class="dov-cat${layer === "kollektionen" ? " is-on" : ""}" data-dov-layer="kollektionen" aria-selected="${layer === "kollektionen"}" tabindex="${layer === "kollektionen" ? 0 : -1}" aria-controls="dov-panel"><b>${esc(t("Kollektionen"))}</b><small>${esc(t("Alles aufeinander abgestimmt"))}</small></button>` : ""}
      ${rows}
      <p class="dov-cats-note">${esc(t("Von unten nach oben: so liegen die Ebenen übereinander."))}</p>
    </nav>`;
  }
  function tile(a, on, opts = {}) {
    const lock = !owned(a), dr = a.status !== "live";
    const bad = opts.disabled ? ` aria-disabled="true" title="${esc(opts.disabled)}"` : "";
    const state = [on ? t("ausgewählt") : "", lock ? t("im Gestaltungspaket") : "", dr ? t("Entwurf, nur für Admins sichtbar") : "", opts.disabled || ""].filter(Boolean).join(", ");
    return `<button type="button" class="dov-tile${on ? " is-on" : ""}${opts.disabled ? " is-off" : ""}" data-dov-pick="${esc(a.id)}" aria-pressed="${on}"${bad}
        aria-label="${esc(a.name)}${state ? `, ${esc(state)}` : ""}">
      <span class="dov-art">${K.thumb(a, { name: firstName() })}</span>
      <span class="dov-tile-name">${esc(a.name)}</span>
      <span class="dov-tile-meta">${dr ? `<em class="dov-badge is-draft">${esc(t("Entwurf"))}</em>` : ""}${lock ? `<em class="dov-badge is-lock">${esc(t("Paket"))}</em>` : ""}${a.animated ? `<em class="dov-badge">${esc(t("Bewegt"))}</em>` : ""}</span>
    </button>`;
  }
  function noneTile(on, label) {
    return `<button type="button" class="dov-tile is-none${on ? " is-on" : ""}" data-dov-pick="" aria-pressed="${on}" aria-label="${esc(label)}${on ? `, ${esc(t("ausgewählt"))}` : ""}">
      <span class="dov-art"><span class="kv kv--none" aria-hidden="true"></span></span><span class="dov-tile-name">${esc(label)}</span><span class="dov-tile-meta"></span></button>`;
  }
  function panelHtml() {
    if (layer === "kollektionen") {
      const packs = arts.filter((a) => a.typ === "bundle" && isVisible(a));
      return `<div class="dov-panel-head"><h3>${esc(t("Kollektionen"))}</h3><p>${esc(t("Ein Klick probiert alle Teile einer Kollektion an. Danach kannst du jede Ebene einzeln ändern."))}</p></div>
        <div class="dov-grid is-packs">${packs.map((p) => tile(p, packOn(p))).join("")}</div>`;
    }
    const L = K.LAYERS.find((x) => x.key === layer);
    if (!L) return "";
    const slots = L.slots.filter((k) => arts.some((a) => a.slot === k && isVisible(a)));
    if (!slots.includes(sub)) sub = slots[0];
    const S = K.SLOTS[sub];
    const tabs = slots.length > 1 ? `<div class="dov-subs" role="group" aria-label="${esc(t(L.label))}">${slots.map((k) => `<button type="button" class="dov-chip${k === sub ? " is-on" : ""}" data-dov-sub="${k}" aria-pressed="${k === sub}">${esc(t(K.SLOTS[k].label))}</button>`).join("")}</div>` : "";
    const areaChips = sub === "frame" ? `<div class="dov-subs" role="group" aria-label="${esc(t("Bereich des Rahmens"))}">
        ${[["card", "Karte"], ...AREAS].map(([x, label]) => `<button type="button" class="dov-chip${x === area ? " is-on" : ""}" data-dov-area="${x}" aria-pressed="${x === area}">${esc(t(label))}</button>`).join("")}</div>` : "";
    const cur = sub === "frame" && area !== "card" ? draft.frames[area] : draft[sub];
    const curArt = cur ? artOf(sub, cur) : null;
    const hiddenNote = cur && (!curArt || !isVisible(curArt))
      ? `<p class="dov-note">${esc(t("Dein bisheriges Teil auf dieser Ebene gibt es gerade nicht im Store. Es wird nicht angezeigt, bleibt aber gespeichert, bis du hier etwas anderes wählst."))}</p>` : "";
    const engArea = area === "page" ? "publicPage" : area;
    const list = arts.filter((a) => a.slot === sub && isVisible(a));
    const noneLabel = sub === "font" ? t("Standard (Klar)") : t("Keins");
    const tiles = list.map((a) => {
      let disabled = "";
      if (sub === "frame" && a.areas.length && !a.areas.includes(engArea)) disabled = fmt("Passt nur auf: {bereiche}", { bereiche: a.areas.map(areaName).join(", ") });
      return tile(a, cur === a.value, { disabled });
    }).join("");
    const stillNote = draft.still && (sub === "effect" || sub === "overlay" || sub === "fx")
      ? `<p class="dov-note">${esc(t("„Ohne Bewegung“ ist an: Bewegte Teile zeigen dann ein ruhiges Standbild."))}</p>` : "";
    return `<div class="dov-panel-head"><h3>${esc(t(L.label))}</h3><p>${esc(t((K.TYPE[S.typ] || {}).blurb || ""))}</p></div>
      ${tabs}${areaChips}${hiddenNote}${stillNote}
      <div class="dov-grid">${noneTile(!cur, noneLabel)}${tiles}</div>`;
  }
  const areaName = (a) => t({ card: "Karte", profile: "Profil", publicPage: "Öffentliche Seite", nameplate: "Namensschild", message: "Nachrichten", banner: "Banner" }[a] || a);
  function packOn(p) {
    return p.items.length > 0 && p.items.every((id) => { const a = byId.get(id); return !a || draft[a.slot] === id || (a.slot === "frame" && draft.frame === id); });
  }
  function previewHtml() {
    return `<aside class="dov-pv" aria-label="${esc(t("Live-Vorschau"))}">
      <div class="dov-pv-top">
        <div class="dov-seg" role="group" aria-label="${esc(t("Ansicht"))}">
          <button type="button" class="dov-chip${view === "card" ? " is-on" : ""}" data-dov-view="card" aria-pressed="${view === "card"}">${esc(t("Karte"))}</button>
          <button type="button" class="dov-chip${view === "profile" ? " is-on" : ""}" data-dov-view="profile" aria-pressed="${view === "profile"}">${esc(t("Profil"))}</button>
        </div>
        <label class="dov-still"><input type="checkbox" data-dov-still${draft.still ? " checked" : ""}> ${esc(t("Ohne Bewegung"))}</label>
      </div>
      <div class="dov-stage" data-dov-stage></div>
      <p class="dov-pv-note">${esc(t("So sehen andere deine Karte. Effekte spielen einmal und verschwinden dann."))}</p>
    </aside>`;
  }
  function stageMarkup() {
    const name = String(me.name || "").trim() || t("Dein Name");
    const head = String(me.headline || "").trim();
    const av = (cls) => (typeof avatar === "function" ? avatar(name, cls, me.avatar_path || "", me.avatar_item || "") : `<div class="avatar ${cls}" aria-hidden="true"><span>${esc(name[0])}</span></div>`)
      .replace('<div class="avatar', '<div data-cx="avatar" class="avatar');
    const lookAttrs = `data-look-font="${esc(draft.font || "sans")}"${draft.fx ? ` data-look-fx="${esc(draft.fx)}"` : ""}`;
    if (view === "card") {
      const cardData = { ...(card || { role: t("Dein Bereich"), skills: ["Design", "Code"], pitch: t("Das ist deine Xyntal-Karte.") }), name: (card && card.name) || name, design: (card && card.design) || {} };
      return `<div class="dov-look" ${lookAttrs}><div class="pf dov-pf">${draft.overlay ? `<span class="lk-ov lk-ov--${esc(draft.overlay)} lk-ov--in${draft.still || reduced() ? " is-still" : ""}" aria-hidden="true"></span>` : ""}
        <div class="xcard-host dov-cardhost">${window.XyntalCardHtml ? window.XyntalCardHtml(cardData, { t }) : ""}</div></div></div>`;
    }
    return `<div class="dov-look" ${lookAttrs}><div class="pf dov-pf dov-prof" data-cx="profile">
        ${draft.overlay ? `<span class="lk-ov lk-ov--${esc(draft.overlay)} lk-ov--in${draft.still || reduced() ? " is-still" : ""}" aria-hidden="true"></span>` : ""}
        <div class="dov-banner" data-cx="banner"></div>
        <div class="dov-prof-row">${av("dov-av")}<div class="dov-prof-text"><h3 class="mc-name" style="--lk-len:${name.length}">${esc(name)}</h3>${head ? `<p>${esc(head)}</p>` : ""}</div></div>
        <div class="dov-member" data-cx="nameplate">${av("dov-av-s")}<b>${esc(name)}</b></div>
        <div class="dov-chat"><p class="dov-msg">${esc(t("Hast du diese Woche Zeit?"))}</p><div class="dov-msg is-mine" data-cx="message" data-cx-mine="1"><span>${esc(t("Klar, Donnerstag um 10?"))}</span></div></div>
      </div></div>`;
  }
  function footHtml() {
    const n = changes(), lock = locked();
    if (confirmClose) {
      return `<p class="dov-status" role="status">${esc(fmt(n === 1 ? "Du hast 1 Änderung nicht angewendet." : "Du hast {n} Änderungen nicht angewendet.", { n }))}</p>
        <div class="dov-actions"><button type="button" class="btn btn-ghost" data-dov-keep>${esc(t("Weiter bearbeiten"))}</button>
        <button type="button" class="btn" data-dov-discard>${esc(t("Verwerfen und schließen"))}</button></div>`;
    }
    const pack = lock.length && window.XyntalDesignPack
      ? `<div class="dov-pack"><p>${esc(fmt(lock.length === 1 ? "„{name}“ ist im Gestaltungspaket." : "{n} Teile sind im Gestaltungspaket.", { name: lock[0].name, n: lock.length }))}</p>
          <button type="button" class="btn btn-small" data-dov-buy>${esc(t("Gestaltungspaket kaufen"))}<span data-pack-price></span></button>
          <details class="dov-vdet"${voucherOpen ? " open" : ""}><summary>${esc(t("Gutschein"))}</summary><form class="dov-voucher" data-dov-voucher><input type="text" name="code" maxlength="20" autocomplete="off" spellcheck="false" placeholder="XY-XXXX-XXXX" aria-label="${esc(t("Gutschein-Code"))}"><button class="btn btn-small btn-ghost" type="submit">${esc(t("Einlösen"))}</button></form></details></div>` : "";
    return `${pack}<p class="dov-status${statusMsg.kind ? ` is-${statusMsg.kind}` : ""}${statusMsg.text ? "" : " is-plain"}" role="status" aria-live="polite">${esc(statusMsg.text || (n ? fmt(n === 1 ? "1 Änderung nicht angewendet" : "{n} Änderungen nicht angewendet", { n }) : t("Alles angewendet")))}</p>
      <div class="dov-actions">
        <button type="button" class="btn btn-ghost" data-dov-reset${n ? "" : " disabled"}>${esc(t("Zurücksetzen"))}</button>
        <button type="button" class="btn btn-primary" data-dov-apply${n && !lock.length && !busy ? "" : " disabled"} aria-describedby="dov-apply-why">${busy ? esc(t("Wird angewendet …")) : esc(t("Anwenden"))}</button>
        <span id="dov-apply-why" class="sr-only">${lock.length ? esc(t("Erst freischalten, dann anwenden.")) : ""}</span>
      </div>`;
  }
  function render(keepFocus) {
    const body = root.querySelector("[data-dov-body]");
    const k = keepFocus ? focusKey(document.activeElement) : null;
    body.innerHTML = `${catsHtml()}<section class="dov-main" id="dov-panel" role="tabpanel" aria-labelledby="dov-title">${panelHtml()}</section>${previewHtml()}`;
    K.paint(body, X);
    stage();
    foot();
    if (k) { const el = root.querySelector(k); if (el) el.focus(); }
  }
  function foot() {
    const f = root.querySelector("[data-dov-foot]");
    f.hidden = false;
    f.innerHTML = footHtml();
    if (window.XyntalDesignPack) window.XyntalDesignPack.loadPrice(f);
    const n = changes(), d = root.querySelector("[data-dov-dirty]");
    d.hidden = !n;
    d.textContent = n ? t("Nicht angewendet") : "";
  }
  const focusKey = (el) => {
    if (!el || !root.contains(el)) return null;
    for (const a of ["data-dov-pick", "data-dov-layer", "data-dov-sub", "data-dov-area", "data-dov-view"]) if (el.hasAttribute(a)) return `[${a}="${CSS.escape(el.getAttribute(a))}"]`;
    if (el.hasAttribute("data-dov-still")) return "[data-dov-still]";
    return null;
  };
  let stageTok = 0;
  function stage() {
    const s = root.querySelector("[data-dov-stage]");
    if (!s) return;
    const tok = ++stageTok;
    window.XyntalCardCosmetics.clear(s);
    s.innerHTML = stageMarkup();
    const lk = viewLook(draft);
    const name = s.querySelector(".mc-name");
    if (name) name.style.setProperty("--lk-len", String(Math.max(1, (name.textContent || "").trim().length)));
    window.XyntalCardCosmetics.apply(s, lk, { key: `dov-${view}-${lk.effect || ""}-${tok}`, static: !!draft.still }).catch(() => {});
  }

  // ---------- Auswählen ----------
  function pick(id) {
    statusMsg = { text: "", kind: "" };
    if (layer === "kollektionen") {
      const p = byId.get(id);
      if (!p) return;
      if (packOn(p)) { for (const iid of p.items) { const a = byId.get(iid); if (a && draft[a.slot] === iid) draft[a.slot] = saved[a.slot] === iid ? null : saved[a.slot]; } }
      else {
        const done = new Set();
        for (const iid of p.items) {
          const a = byId.get(iid);
          if (!a || done.has(a.slot)) continue;
          done.add(a.slot);
          draft[a.slot] = iid;
        }
      }
      render(true);
      return;
    }
    const v = id ? byId.get(id) : null;
    const value = v ? v.value : null;
    if (sub === "frame" && area !== "card") draft.frames[area] = value;
    else draft[sub] = value;
    render(true);
  }
  function reset() {
    draft = clone(saved);
    statusMsg = { text: t("Zurückgesetzt auf dein angewendetes Design."), kind: "" };
    render(true);
  }
  async function apply() {
    if (busy || !changes() || locked().length) return;
    busy = true;
    foot();
    try {
      const data = await rpc("save_my_card_look", { p_look: payload() });
      server = { ...server, ...data };
      saved = norm(server.look);
      // Was der Server nicht übernommen hat (z. B. ohne Freischaltung), steht danach nicht im Entwurf
      draft = clone(saved);
      statusMsg = { text: t("Angewendet. So sehen andere jetzt deine Karte."), kind: "ok" };
      document.dispatchEvent(new CustomEvent("xyntal:look-saved", { detail: { source: "overlay", state: server } }));
    } catch (e) {
      const m = String((e && e.message) || "");
      statusMsg = { text: /no_card/.test(m) ? t("Lege zuerst deine Xyntal-Karte an, dann kannst du Designs anwenden.")
        : /banned/.test(m) ? t("Dein Konto ist gesperrt.") : t("Das hat nicht geklappt. Bitte versuch es noch einmal."), kind: "error" };
    } finally {
      busy = false;
      render(true);
    }
  }

  // ---------- Öffnen, Schließen, Tastatur ----------
  let lastScroll = null;
  function lockScroll(on) {
    const html = document.documentElement;
    if (on) {
      lastScroll = { overflow: html.style.overflow, pad: html.style.paddingRight };
      const bar = window.innerWidth - html.clientWidth;
      html.style.overflow = "hidden";
      if (bar > 0) html.style.paddingRight = `${bar}px`;
      if (window.__xyLenis && window.__xyLenis.stop) window.__xyLenis.stop();
    } else if (lastScroll) {
      html.style.overflow = lastScroll.overflow;
      html.style.paddingRight = lastScroll.pad;
      lastScroll = null;
      if (window.__xyLenis && window.__xyLenis.start) window.__xyLenis.start();
    }
  }
  async function open(o = {}) {
    trigger = o.trigger || document.activeElement;
    if (!root) root = shell();
    root.hidden = false;
    confirmClose = false;
    lockScroll(true);
    root.querySelector(".dov-x").focus();
    try {
      await load();
    } catch {
      root.querySelector("[data-dov-body]").innerHTML = `<div class="dov-fail" role="alert"><p>${esc(t("Die Designs konnten nicht geladen werden."))}</p>
        <button type="button" class="btn" data-dov-retry>${esc(t("Noch einmal versuchen"))}</button></div>`;
      return;
    }
    if (o.id && byId.get(o.id)) tryOn(byId.get(o.id));
    else if (o.layer) layer = o.layer;
    render();
    const first = root.querySelector(".dov-cat.is-on") || root.querySelector(".dov-cat");
    if (first) first.focus();
  }
  function tryOn(a) {
    if (!isVisible(a)) return;
    if (a.typ === "bundle") { layer = "kollektionen"; if (!packOn(a)) pick(a.id); return; }
    layer = a.ebene; sub = a.slot; area = "card";
    if (a.slot === "frame" && a.areas.length && !a.areas.includes("card")) area = a.areas.includes("profile") ? "profile" : "page";
    if (sub === "frame" && area !== "card") draft.frames[area] = a.value; else draft[a.slot] = a.value;
  }
  function close(force) {
    if (!root || root.hidden) return;
    if (!force && saved && changes() && !confirmClose) { confirmClose = true; foot(); const b = root.querySelector("[data-dov-keep]"); if (b) b.focus(); return; }
    if (force && saved) draft = clone(saved);
    confirmClose = false;
    root.hidden = true;
    const s = root.querySelector("[data-dov-stage]");
    if (s) window.XyntalCardCosmetics.clear(s);
    lockScroll(false);
    if (trigger && document.contains(trigger)) trigger.focus();
    document.dispatchEvent(new CustomEvent("xyntal:design-overlay-closed"));
  }
  const focusables = () => [...root.querySelectorAll('.dov-win button:not([disabled]), .dov-win input, .dov-win [href], .dov-win [tabindex="0"]')]
    .filter((el) => el.offsetParent !== null && !el.closest("[hidden]"));
  document.addEventListener("keydown", (e) => {
    if (!root || root.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); if (confirmClose) { confirmClose = false; foot(); } else close(); return; }
    if (e.key === "Tab") {
      const f = focusables();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!root.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      return;
    }
    const cat = e.target.closest && e.target.closest("[data-dov-layer]");
    if (cat && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const all = [...root.querySelectorAll("[data-dov-layer]")], i = all.indexOf(cat);
      const to = all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length];
      layer = to.dataset.dovLayer; area = "card";
      render();
      root.querySelector(`[data-dov-layer="${layer}"]`).focus();
    }
  });
  document.addEventListener("click", async (e) => {
    if (!root || root.hidden || !root.contains(e.target)) return;
    const el = (s) => e.target.closest(s);
    if (el("[data-dov-close]")) { close(); return; }
    if (el("[data-dov-retry]")) { const o = { trigger }; root.hidden = true; lockScroll(false); open(o); return; }
    if (el("[data-dov-keep]")) { confirmClose = false; foot(); return; }
    if (el("[data-dov-discard]")) { close(true); return; }
    const L = el("[data-dov-layer]");
    if (L) { layer = L.dataset.dovLayer; area = "card"; render(); root.querySelector(`[data-dov-layer="${layer}"]`).focus(); return; }
    const S = el("[data-dov-sub]");
    if (S) { sub = S.dataset.dovSub; render(true); return; }
    const A = el("[data-dov-area]");
    if (A) { area = A.dataset.dovArea; if (area !== "card") view = "profile"; render(true); return; }
    const W = el("[data-dov-view]");
    if (W) { view = W.dataset.dovView; render(true); return; }
    const P = el("[data-dov-pick]");
    if (P) { if (P.getAttribute("aria-disabled") === "true") return; pick(P.dataset.dovPick); return; }
    if (el("[data-dov-reset]")) { reset(); return; }
    if (el("[data-dov-apply]")) { apply(); return; }
    if (el("[data-dov-buy]")) {
      const b = el("[data-dov-buy]");
      if (b.disabled || !window.XyntalDesignPack) return;
      b.disabled = true;
      try { sessionStorage.setItem("xy-designs-try", JSON.stringify({ draft: payload() })); } catch { /* ohne Rettung */ }
      const err = await window.XyntalDesignPack.buy(`${location.origin}${location.pathname}${location.search}#designs`, "designs");
      if (err) { b.disabled = false; statusMsg = { text: err, kind: "error" }; foot(); }
    }
  });
  document.addEventListener("toggle", (e) => { if (e.target.classList && e.target.classList.contains("dov-vdet")) voucherOpen = e.target.open; }, true);
  document.addEventListener("change", (e) => {
    if (!root || root.hidden || !e.target.matches("[data-dov-still]")) return;
    draft.still = e.target.checked;
    render(true);
  });
  document.addEventListener("submit", async (e) => {
    if (!root || root.hidden || !e.target.matches("[data-dov-voucher]")) return;
    e.preventDefault();
    const code = e.target.code.value.trim();
    if (!code || !window.XyntalDesignPack) return;
    const res = await window.XyntalDesignPack.redeem(code);
    if (res && res.ok) {
      const look = await rpc("get_my_card_look").catch(() => null);
      if (look) server = { ...server, ...look };
      statusMsg = { text: t("Gutschein eingelöst. Du kannst jetzt anwenden."), kind: "ok" };
      document.dispatchEvent(new CustomEvent("xyntal:look-saved", { detail: { source: "overlay", state: server } }));
    } else statusMsg = { text: (res && res.message) || t("Das hat nicht geklappt."), kind: "error" };
    render(true);
  });
  // Das Aussehen (look-editor.js) hat gespeichert: Stand übernehmen, Anprobe bleibt
  document.addEventListener("xyntal:look-saved", (e) => {
    const next = e.detail && e.detail.state;
    if (!next || e.detail.source === "overlay" || !saved) return;
    server = { ...server, ...next };
    const before = saved;
    saved = norm(server.look);
    for (const k of SLOT_KEYS) if (draft[k] === before[k]) draft[k] = saved[k];
    if (root && !root.hidden) render(true);
  });

  // Nach Stripe: Anprobe wiederherstellen (Kauf aus dem Overlay)
  function restoreTry() {
    let stored = null;
    try {
      if (sessionStorage.getItem("xy-pack-buy") !== "designs") return null;
      sessionStorage.removeItem("xy-pack-buy");
      stored = JSON.parse(sessionStorage.getItem("xy-designs-try") || "null");
      sessionStorage.removeItem("xy-designs-try");
    } catch { return null; }
    // ?checkout=… von Stripe: tarif.js nimmt den Parameter gleich beim Laden aus der Adresse, darum auch im Seitenaufruf nachsehen
    let v = new URLSearchParams(location.search).get("checkout");
    if (!v) {
      try { const nav = performance.getEntriesByType("navigation")[0]; if (nav && nav.name) v = new URL(nav.name).searchParams.get("checkout"); } catch { /* egal */ }
    }
    return v ? { outcome: v, stored } : null;
  }
  async function resume() {
    const r = restoreTry();
    if (!r) return;
    await open({});
    if (!saved) return;
    if (r.stored && r.stored.draft) {
      const d = norm(r.stored.draft);
      for (const k of SLOT_KEYS) if (d[k] && artOf(k, d[k]) && isVisible(artOf(k, d[k]))) draft[k] = d[k];
    }
    statusMsg = r.outcome === "success"
      ? { text: t("Danke! Das Gestaltungspaket wird gleich freigeschaltet. Deine Anprobe ist noch da, tippe in einer Minute auf „Anwenden“."), kind: "ok" }
      : { text: t("Bezahlung abgebrochen, es wurde nichts berechnet. Deine Anprobe ist noch da."), kind: "" };
    render();
  }

  window.XyntalDesignOverlay = Object.freeze({
    open,
    close: () => close(),
    async state() { await load(); return { allowed: !!server.allowed, admin: !!acc.admin, look: viewLook(saved), arts, byId, saved }; },
    resume,
  });
})();
