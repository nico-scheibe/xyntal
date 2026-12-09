// Xyntal Store unter xyntal.com/store (store.html). Eine Seite, Adressen per History-API:
//   /store                         Start: Kollektion, Neu, Bundles, Kategorien, beliebte Karten-Vorlagen
//   /store/kategorie/<typ>         Kategorie (Typ aus XyntalKatalog.TYPES)
//   /store/kollektion/<name>       Kollektion
//   /store/artikel/<kennung>       Detail mit Live-Vorschau (Karte, Profil, Handy), Kaufen, Anwenden, Admin-Status
//   /store/suche?q=&typ=&kat=&preis=&sort=   Suche mit Filtern in der Adresse (kat = Kollektion)
//   /store/meine                   Meine Artikel (angewendet, gehört dir)
//   /store/vorlagen                Karten-Vorlagen (list_card_templates, Seite je Vorlage bleibt /vorlagen/<kurzname>)
//
// Noch nicht öffentlich (nico 08.12.): Inhalt nur für Admins, alle anderen sehen „kommt bald“. Der Server hält
// zusätzlich alle gesperrten Teile zurück (card_look_clean, get_cosmetics_access). Kaufen = Gestaltungspaket
// (XyntalDesignPack, ein Kaufweg für die ganze Website), Zahlungen nur über den App-Server (Stripe).
// Ausnahme: Profilseiten (Aurum, Atelier, Horizon; preis 'einzeln') kauft man einzeln: Preis GET /billing/design-item/price,
// Kauf POST /billing/design-item/checkout { item, returnTo }, Besitz get_my_design_items (Migration 20270111120000).
// Das Gestaltungspaket schaltet sie nicht frei. Vorschau: die ganze Seite mit der eigenen Karte (card-look-pages.js).
(() => {
  "use strict";
  const main = document.querySelector("[data-shop]");
  const bar = document.querySelector("[data-shop-bar]");
  if (!main || !bar) return;
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const fmt = (de, vars) => t(de).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : ""));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const BASE = "/store";
  const RECENT = "xy-store-recent";
  const ID = /^[a-z0-9][a-z0-9.-]{0,47}$/;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  let K = null, X = null, arts = [], byId = new Map(), idx = [], cols = [];
  let acc = { admin: false }, asUser = false, session = null, server = { look: {}, allowed: false }, card = null;
  let me = { name: "", headline: "", avatar_path: "", avatar_item: "" };
  let prof = {}, items = [], itemCheckout = null;
  let tpls = null, tplLoading = null, tplError = false;
  let adminNote = "";
  let fxPlay = false;
  let viewMode = "card", combine = true, checkout = null, busy = false, lastApply = null, note = { text: "", kind: "" };

  // ---------- Hilfen ----------
  const slug = (s) => (K ? K.fold(s).replace(/ /g, "-") : String(s).toLowerCase());
  const isAdmin = () => acc.admin && !asUser;
  const visible = (a) => !!a && (a.status === "live" || isAdmin());
  // Listen im Store zeigen nur Pakete (und Karten-Vorlagen); Einzelteile sieht man im Paket (nico 09.12.:
  // „alles außer die Pakete entfernen“). Teile bleiben über ihr Paket und im Editor erreichbar.
  // nico 09.12.: im Store nur die Pakete, nichts anderes; diese Pakete nicht im Store (nur ausgeblendet, Besitz und Editor bleiben)
  const STORE_HIDDEN = new Set(["kol.mitternacht", "kol.daemmerung", "kol.jade", "kol.frost", "banner.bilder", "pack.kirschbluete"]);
  const listed = (a) => visible(a) && a.typ === "bundle" && !STORE_HIDDEN.has(a.id);
  const allowed = () => !asUser && server.allowed === true;
  const ownsItem = (v) => !asUser && items.includes(v);
  const owned = (a) => !!a && (a.preis === "frei" || (a.preis === "einzeln" ? ownsItem(a.value) : allowed()));
  const typeLabel = (k) => t((K.TYPE[k] || {}).label || k);
  const typeOne = (k) => t((K.TYPE[k] || {}).one || k);
  const RAR = { basis: "Basis", premium: "Premium", kollektion: "Kollektion" };
  function appliedValue(a) {
    const lk = server.look || {};
    if (!a || !a.slot) return false;
    if (a.slot === "frame") return lk.frame === a.value || (lk.frames && lk.frames.card === a.value);
    return lk[a.slot] === a.value;
  }
  const applied = (a) => (a.typ === "bundle" ? a.items.every((id) => appliedValue(byId.get(id) || {})) : appliedValue(a));
  const link = (href, inner, cls = "", attrs = "") => `<a href="${esc(href)}" data-link${cls ? ` class="${cls}"` : ""}${attrs}>${inner}</a>`;
  const artHref = (a) => (a.typ === "vorlage" ? `/vorlagen/${a.slug}` : `${BASE}/artikel/${a.id}`);
  const priceText = (a) => (a.preis === "frei" ? t("Kostenlos") : owned(a) ? t("Gehört dir") : a.preis === "einzeln" ? itemPrice() : t("Im Gestaltungspaket"));
  let packPrice = "";
  // Preis eines Profilseiten-Designs vom App-Server (still; bis dahin der bekannte Preis 8,99 €)
  let itemCents = 899, itemCurrency = "EUR", itemAsking = null;
  const itemPrice = () => (itemCents / 100).toLocaleString(document.documentElement.lang === "en" ? "en-GB" : "de-DE", { style: "currency", currency: itemCurrency });
  function loadItemPrice() {
    if (itemAsking) return itemAsking;
    const api = (window.XyntalApp && window.XyntalApp.API) || (window.XYNTAL_CONFIG || {}).appApiUrl || "https://api.xyntal.de";
    itemAsking = fetch(`${api}/billing/design-item/price`).then((res) => res.json()).then((json) => {
      const d = json && typeof json === "object" ? (json.data && typeof json.data === "object" ? json.data : json) : null;
      if (!d || !Number.isInteger(d.cents) || d.cents <= 0) return;
      const was = itemPrice();
      itemCents = d.cents;
      if (typeof d.currency === "string" && /^[A-Z]{3}$/.test(d.currency)) itemCurrency = d.currency;
      if (was !== itemPrice()) document.querySelectorAll(".sh-price").forEach((el) => { if (el.textContent === was) el.textContent = itemPrice(); });
      document.querySelectorAll("[data-item-price]").forEach((el) => { el.textContent = el.dataset.itemPrice === "buy" ? fmt("Für {p} kaufen", { p: itemPrice() }) : itemPrice(); });
    }).catch(() => { itemAsking = null; });
    return itemAsking;
  }
  // nur abfragen, wenn gerade ein Profilseiten-Preis zu sehen ist
  const needItemPrice = () => { if (main.querySelector("[data-item-price]") || [...main.querySelectorAll(".sh-price")].some((el) => el.textContent === itemPrice())) loadItemPrice(); };
  const refreshItems = () => rpc("get_my_design_items").then((r) => { items = Array.isArray(r) ? r.filter((x) => typeof x === "string") : []; }).catch(() => {});

  // ---------- Daten ----------
  const rpc = (name, args) => sb.rpc(name, args).then((r) => { if (r.error) throw r.error; return r.data; });
  async function boot() {
    if (typeof sb === "undefined" || !sb) return gate("offline");
    try {
      const { data } = await sb.auth.getSession();
      session = data && data.session;
    } catch { session = null; }
    K = window.XyntalKatalog;
    acc = await K.access();
    if (!acc.admin) return gate(session ? "user" : "guest");
    try {
      const [engine, look, myCard, member] = await Promise.all([
        window.XyntalCardCosmetics.load(),
        rpc("get_my_card_look").catch(() => null),
        rpc("get_my_card").catch(() => null),
        typeof currentMember === "function" ? currentMember().catch(() => null) : null,
        session ? refreshItems() : null,
      ]);
      X = engine;
      X.setAccess(acc.source === "server" ? acc : { admin: acc.admin });
      if (look && typeof look === "object") server = { look: {}, allowed: false, ...look };
      card = myCard && typeof myCard === "object" ? myCard : null;
      if (member) {
        me = { name: member.name || "", headline: member.headline || "", avatar_path: member.avatar_path || "", avatar_item: member.avatar_item || "" };
        prof = { headline: member.headline || "", about: member.about || "", offer: member.offer || "", seek: member.seek || "",
          linkedin: member.linkedin || "", instagram: member.instagram || "", website: member.website || "", avatar_path: member.avatar_path || "" };
      }
      else if (card) me.name = card.name || "";
    } catch {
      return failed();
    }
    arts = buildArts();
    byId = new Map(arts.map((a) => [a.id, a]));
    cols = [...new Set(arts.filter((a) => a.kollektion).map((a) => a.kollektion))].map((name) => ({ name, slug: slug(name) }));
    idx = K.index(arts);
    checkout = readCheckout();
    renderBar();
    route();
    loadTemplates();
    if (window.XyntalDesignPack) window.XyntalDesignPack.loadPrice(document.body);
  }
  // Karten-Vorlagen (offiziell und Community), einmal, im Hintergrund
  function loadTemplates() {
    if (tplLoading) return tplLoading;
    tplLoading = rpc("list_card_templates", { p_query: null, p_source: "all", p_access: "all", p_tag: null, p_sort: "popular", p_limit: 48, p_offset: 0 })
      .then((r) => {
        tpls = (Array.isArray(r && r.items) ? r.items : []).filter((x) => x && x.slug).map((x) => ({
          id: `vorlage.${x.slug}`, typ: "vorlage", name: x.name || x.slug, slug: x.slug, design: x.design || {}, official: !!x.official,
          creator: x.creator || null, likes: Number(x.likes) || 0, blurb: x.official ? t("Von Xyntal") : t("Aus der Community"),
          kategorie: typeLabel("vorlage"), kollektion: "", preis: "frei", status: "live", seltenheit: "basis", tags: x.tags || [],
        }));
        idx = K.index(arts.concat(tpls));
        if (/^\/store\/?$|^\/store\/vorlagen|^\/store\/suche/.test(location.pathname)) route(true);
      })
      .catch(() => { tplError = true; tpls = []; if (/^\/store\/vorlagen/.test(location.pathname)) route(true); });
    return tplLoading;
  }

  // ---------- Noch nicht öffentlich ----------
  function gate(who) {
    main.innerHTML = `<section class="sh-wrap sh-soon">
      <h1>${esc(t("Der Xyntal Store kommt bald."))}</h1>
      <p>${esc(t("Hier findest du bald Rahmen, Avatar-Dekos, Effekte, Schriften und Karten-Vorlagen für deine Xyntal-Karte."))}</p>
      <div class="sh-row">
        <a class="btn btn-primary" href="https://xyntal.store">${esc(t("Zu xyntal.store"))}</a>
        <a class="btn btn-ghost" href="/vorlagen">${esc(t("Karten-Vorlagen ansehen"))}</a>
        ${who === "guest" ? `<a class="btn btn-ghost" href="/login?next=store">${esc(t("Anmelden"))}</a>` : ""}
      </div>
    </section>`;
    main.removeAttribute("aria-busy");
  }
  function failed() {
    main.innerHTML = `<section class="sh-wrap sh-soon" role="alert"><h1>${esc(t("Der Store konnte nicht geladen werden."))}</h1>
      <p>${esc(t("Prüfe deine Verbindung und versuch es noch einmal."))}</p>
      <div class="sh-row"><button class="btn btn-primary" type="button" data-sh-retry-boot>${esc(t("Noch einmal versuchen"))}</button></div></section>`;
  }

  // ---------- Leiste: Bereiche, Mega-Menü, Suche, Konto ----------
  function megaHtml() {
    const types = K.TYPES.filter((ty) => arts.some((a) => a.typ === ty.key && listed(a)));
    const visCols = cols.filter((c) => arts.some((a) => a.kollektion === c.name && listed(a)));
    return `<div class="sh-mega-cols">
        <div><p class="sh-mega-h">${esc(t("Kategorien"))}</p><ul class="sh-mega-list">${types.map((ty) => `<li>${link(ty.key === "vorlage" ? `${BASE}/vorlagen` : `${BASE}/kategorie/${ty.key}`, `<b>${esc(t(ty.label))}</b><small>${esc(t(ty.blurb))}</small>`)}</li>`).join("")}</ul></div>
        ${visCols.length ? `<div><p class="sh-mega-h">${esc(t("Kollektionen"))}</p><ul class="sh-mega-list is-cols">${visCols.map((c) => `<li>${link(`${BASE}/kollektion/${c.slug}`, `<b>${esc(c.name)}</b>${colDraft(c) ? `<small>${esc(t("Entwurf, nur Admins"))}</small>` : ""}`)}</li>`).join("")}</ul></div>` : ""}
      </div>`;
  }
  const colDraft = (c) => !arts.some((a) => a.kollektion === c.name && a.status === "live");
  function renderBar() {
    bar.classList.remove("is-wait");
    main.classList.toggle("has-note", !!acc.admin);
    bar.innerHTML = `<div class="sh-bar-in">
        ${link(BASE, `<span>${esc(t("Store"))}</span>`, "sh-brand", ' aria-label="Store, Start"')}
        <nav class="sh-areas" aria-label="${esc(t("Store-Bereiche"))}">
          <button type="button" class="sh-area sh-mega-btn" aria-expanded="false" aria-controls="sh-mega" data-sh-mega>${esc(t("Kategorien"))}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
          ${link(`${BASE}/kategorie/bundle`, esc(t("Bundles")), "sh-area")}
          ${link(`${BASE}/meine`, esc(t("Meine Artikel")), "sh-area")}
        </nav>
        <form class="sh-search" role="search" data-sh-search action="${BASE}/suche">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
          <input type="search" name="q" autocomplete="off" spellcheck="false" placeholder="${esc(t("Store durchsuchen"))}" aria-label="${esc(t("Store durchsuchen"))}"
            role="combobox" aria-expanded="false" aria-controls="sh-sugg" aria-autocomplete="list" data-sh-q>
          <kbd aria-hidden="true">/</kbd>
          <div class="sh-sugg" id="sh-sugg" role="listbox" aria-label="${esc(t("Vorschläge"))}" hidden></div>
        </form>
        <div class="sh-acct">
          ${allowed() ? `<span class="sh-pill is-ok">${esc(t("Gestaltungspaket aktiv"))}</span>` : `<a class="sh-pill" href="${BASE}/meine" data-link>${esc(t("Gestaltungspaket"))}<span data-pack-price></span></a>`}
          ${acc.admin ? `<button type="button" class="sh-pill is-admin" data-sh-as-user aria-pressed="${asUser}">${esc(asUser ? t("Ansicht: Nutzer") : t("Ansicht: Admin"))}</button>` : ""}
        </div>
        <button type="button" class="sh-menu-btn" data-sh-sheet-open aria-expanded="false" aria-controls="sh-sheet">${esc(t("Kategorien"))}</button>
      </div>
      <div class="sh-mega" id="sh-mega" hidden>${megaHtml()}</div>
      <div class="sh-sheet" id="sh-sheet" role="dialog" aria-modal="true" aria-label="${esc(t("Store-Menü"))}" hidden>
        <div class="sh-sheet-head"><b>${esc(t("Store"))}</b><button type="button" class="sh-x" data-sh-sheet-close aria-label="${esc(t("Schließen"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
        <div class="sh-sheet-body">${link(`${BASE}/meine`, `<b>${esc(t("Meine Artikel"))}</b>`, "sh-sheet-top")}${megaHtml()}</div>
      </div>
      ${acc.admin ? `<p class="sh-adminnote">${esc(t("Nur für Admins sichtbar, noch nicht öffentlich. Entwürfe sind markiert."))}</p>` : ""}`;
  }

  // ---------- Kacheln ----------
  function tile(a, o = {}) {
    if (a.typ === "vorlage") return tplTile(a);
    const badges = [a.status !== "live" ? `<em class="sh-badge is-draft">${esc(a.status === "entwurf" ? t("Entwurf · nur Admin") : t("Nur Admin"))}</em>` : "",
      applied(a) ? `<em class="sh-badge is-on">${esc(t("Angewendet"))}</em>` : "", o.isNew ? `<em class="sh-badge">${esc(t("Neu"))}</em>` : ""].join("");
    return `<article class="sh-tile${a.typ === "bundle" ? " is-bundle" : ""}">
      ${link(artHref(a), `<span class="sh-art" data-art="${esc(a.id)}">${K.thumb(a, { name: firstName() })}</span>
        <span class="sh-tile-body"><b class="sh-tile-name">${esc(a.name)}</b>
        <small>${esc(typeOne(a.typ))}${a.kollektion ? ` · ${esc(a.kollektion)}` : ""}</small>
        <span class="sh-price${owned(a) ? " is-owned" : ""}">${esc(priceText(a))}</span></span>`, "sh-tile-link")}
      ${badges ? `<span class="sh-badges">${badges}</span>` : ""}
    </article>`;
  }
  const firstName = () => (String(me.name || "").trim().split(/\s+/)[0] || "Alex");
  function tplTile(a) {
    return `<article class="sh-tile is-tpl">
      <a href="/vorlagen/${esc(a.slug)}" class="sh-tile-link"><span class="sh-art is-tpl" data-tpl="${esc(a.slug)}"></span>
        <span class="sh-tile-body"><b class="sh-tile-name">${esc(a.name)}</b><small>${esc(a.official ? t("Von Xyntal") : a.creator && a.creator.handle ? `@${a.creator.handle}` : t("Aus der Community"))}</small>
        <span class="sh-price">${esc(fmt("{n} Gefällt mir", { n: a.likes }))}</span></span></a>
    </article>`;
  }
  const grid = (list, o = {}) => (list.length ? `<div class="sh-grid${o.cls ? ` ${o.cls}` : ""}">${list.map((a) => tile(a, o)).join("")}</div>` : "");
  // nico 09.12.: Bundles = Überkategorien je Farbschema; die dunklen Pakete (noir.*) bilden „Noir“
  const GROUP_BLURB = { Noir: "Gotische Rahmen in Silber und Schwarz: Rabe, Rose, Mond und Siegel." };
  function buildArts() {
    const list = K.build(X);
    for (const a of list) if (!a.kollektion && (/^noir\./.test(a.id) || /^noir\./.test(a.packId || ""))) a.kollektion = "Noir";
    return list;
  }
  // Kachel einer Überkategorie: bis zu vier Pakete als Mosaik, Klick öffnet die Kategorie
  function groupTile(c, packs) {
    return `<article class="sh-tile is-group">
      ${link(`${BASE}/kollektion/${c.slug}`, `<span class="sh-art is-mosaic">${packs.slice(0, 4).map((p) => `<span class="sh-art" data-art="${esc(p.id)}">${K.thumb(p, { name: firstName() })}</span>`).join("")}</span>
        <span class="sh-tile-body"><b class="sh-tile-name">${esc(c.name)}</b>
        <small>${esc(GROUP_BLURB[c.name] ? t(GROUP_BLURB[c.name]) : t("Teile, die zusammenpassen."))}</small>
        <span class="sh-price">${esc(fmt(packs.length === 1 ? "1 Design" : "{n} Designs", { n: packs.length }))}</span></span>`, "sh-tile-link")}
    </article>`;
  }
  function groupsGrid(bundles) {
    const groups = cols.map((c) => [c, bundles.filter((b) => b.kollektion === c.name)]).filter(([, l]) => l.length);
    const loose = bundles.filter((b) => !b.kollektion);
    return groups.length || loose.length ? `<div class="sh-grid is-wide is-groups">${groups.map(([c, l]) => groupTile(c, l)).join("")}${loose.map((a) => tile(a)).join("")}</div>` : "";
  }
  function section(title, body, more) {
    if (!body) return "";
    return `<section class="sh-sec"><div class="sh-sec-head"><h2>${esc(title)}</h2>${more || ""}</div>${body}</section>`;
  }

  // Vorschaubilder füllen, sobald sie in Sicht kommen (Engine-Arbeit nur für sichtbare Kacheln)
  let io = null;
  function hydrate(scope) {
    const els = [...scope.querySelectorAll("[data-art]:not([data-done]), [data-tpl]:not([data-done])")];
    const fill = (el) => {
      el.dataset.done = "1";
      if (el.dataset.tpl) {
        const a = (tpls || []).find((x) => x.slug === el.dataset.tpl);
        if (a && window.XyntalCardHtml) el.innerHTML = `<span class="sh-tpl-card member-xcard xcard-host">${window.XyntalCardHtml({ ...K.SAMPLE, design: { ...(a.design || {}), still: true }, is_premium: true }, { heading: "h3" })}</span>`;
      } else K.paint(el, X);
    };
    // In kleinen Portionen (je ~8 ms), damit Klicks und Tippen dazwischen drankommen (keine langen Aufgaben)
    const run = () => {
      const end = performance.now() + 8;
      while (queue.length && performance.now() < end) { const el = queue.shift(); if (el.isConnected && !el.dataset.done) fill(el); }
      if (queue.length) setTimeout(run, 0); else running = false;
    };
    const push = (el) => { queue.push(el); if (!running) { running = true; setTimeout(run, 0); } };
    if (!("IntersectionObserver" in window)) { els.forEach(push); return; }
    if (!io) io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); push(e.target); } }), { rootMargin: "200px 0px" });
    els.forEach((el) => io.observe(el));
  }
  const queue = [];
  let running = false;

  // ---------- Seiten ----------
  // Neu zuerst: freigegebene vor Entwürfen, Kollektionen (kol.*) vor älteren Teilen; sonst Reihenfolge des Katalogs
  const rank = (a) => (a.status === "live" ? 0 : 2) + (/^kol\./.test(a.id) ? 0 : 1);
  const sortNew = (list) => list.map((a, i) => [a, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map((x) => x[0]);
  function viewHome() {
    const vis = arts.filter(listed);
    const bundles = sortNew(vis.filter((a) => a.typ === "bundle"));
    const heroCol = cols.find((c) => vis.some((a) => a.kollektion === c.name && a.status === "live")) ;
    const heroPacks = heroCol ? bundles.filter((b) => b.kollektion === heroCol.name) : [];
    const hero = heroCol && heroPacks.length ? `<section class="sh-hero">
        <div class="sh-hero-text">
          <h1>${esc(heroCol.name)}</h1>
          <p>${esc(heroPacks.map((p) => p.blurb).filter(Boolean)[0] || t("Eine Kollektion, aufeinander abgestimmt."))}</p>
          <div class="sh-row">${link(`${BASE}/kollektion/${heroCol.slug}`, esc(t("Kollektion ansehen")), "btn btn-primary")}
            ${link(`${BASE}/artikel/${heroPacks[0].id}`, esc(fmt("{name} ansehen", { name: heroPacks[0].name })), "btn btn-ghost")}</div>
          <ul class="sh-hero-packs">${heroPacks.map((p) => `<li>${link(`${BASE}/artikel/${p.id}`, `<span class="sh-hero-dot" data-hero-pick="${esc(p.id)}"></span>${esc(p.name)}`)}</li>`).join("")}</ul>
        </div>
        <div class="sh-hero-stage" data-sh-stage data-sh-stage-look="${esc(heroPacks[0].id)}" aria-label="${esc(fmt("Vorschau: {name}", { name: heroPacks[0].name }))}" role="img"></div>
      </section>` : "";
    main.innerHTML = `<div class="sh-wrap">${hero}
      ${section(t("Bundles"), groupsGrid(bundles))}
    </div>`;
    setTitle(t("Store"));
    const st = main.querySelector("[data-sh-stage]");
    if (st) previewPack(st, byId.get(st.dataset.shStageLook), "card");
  }
  const skeletonGrid = (n, cls) => `<div class="sh-grid ${cls || ""}" aria-busy="true">${Array.from({ length: n }, () => '<div class="sh-tile is-skel"><span class="sh-art"></span><span class="sh-tile-body"><i></i><i></i></span></div>').join("")}</div>`;
  function crumbs(items) {
    return `<nav class="sh-crumbs" aria-label="${esc(t("Brotkrumen"))}"><ol>${items.map(([label, href], i) => `<li>${href && i < items.length - 1 ? link(href, esc(label)) : `<span aria-current="page">${esc(label)}</span>`}</li>`).join("")}</ol></nav>`;
  }
  function viewCategory(typ) {
    const ty = K.TYPE[typ];
    if (!ty || typ === "vorlage") return viewMissing();
    const list = sortNew(arts.filter((a) => a.typ === typ && listed(a)));
    const subs = [...new Set(list.map((a) => a.kollektion || t("Einzelteile")))];
    main.innerHTML = `<div class="sh-wrap">${crumbs([[t("Store"), BASE], [t(ty.label)]])}
      <header class="sh-head"><h1>${esc(t(ty.label))}</h1><p>${esc(t(ty.blurb))}</p></header>
      ${typ === "bundle" && list.length ? groupsGrid(list) : list.length ? subs.map((s) => section(s, grid(list.filter((a) => (a.kollektion || t("Einzelteile")) === s), typ === "bundle" ? { cls: "is-wide" } : {}))).join("") : emptyBox(t("In dieser Kategorie ist gerade nichts."), `${BASE}`, t("Zum Store"))}
    </div>`;
    setTitle(t(ty.label));
  }
  function viewCollection(s) {
    const c = cols.find((x) => x.slug === s);
    const list = c ? arts.filter((a) => a.kollektion === c.name && listed(a)) : [];
    if (!c || !list.length) return viewMissing();
    const bundles = list.filter((a) => a.typ === "bundle");
    main.innerHTML = `<div class="sh-wrap">${crumbs([[t("Store"), BASE], [t("Bundles"), `${BASE}/kategorie/bundle`], [c.name]])}
      <header class="sh-head"><h1>${esc(c.name)}</h1><p>${esc(GROUP_BLURB[c.name] ? t(GROUP_BLURB[c.name]) : bundles.map((b) => b.blurb).filter(Boolean).join(" ") || t("Teile, die zusammenpassen."))}</p></header>
      ${grid(bundles, { cls: "is-wide" })}
      ${K.TYPES.filter((ty) => ty.key !== "bundle").map((ty) => section(t(ty.label), grid(list.filter((a) => a.typ === ty.key)))).join("")}
    </div>`;
    setTitle(c.name);
  }
  function emptyBox(text, href, label) {
    return `<div class="sh-emptybox"><p>${esc(text)}</p>${href ? link(href, esc(label), "btn btn-ghost") : ""}</div>`;
  }
  function viewMissing() {
    main.innerHTML = `<div class="sh-wrap">${emptyBox(t("Diesen Artikel gibt es nicht, oder er ist noch nicht im Store."), BASE, t("Zum Store"))}</div>`;
    setTitle(t("Nicht gefunden"));
  }
  function viewTemplates() {
    main.innerHTML = `<div class="sh-wrap">${crumbs([[t("Store"), BASE], [t("Karten-Vorlagen")]])}
      <header class="sh-head"><h1>${esc(t("Karten-Vorlagen"))}</h1><p>${esc(t("Fertige Looks von Xyntal und der Community. Auf deiner eigenen Karte ausprobieren und ganz oder in Teilen übernehmen."))}</p>
        <div class="sh-row"><a class="btn btn-ghost" href="/vorlagen#galerie">${esc(t("Alle Vorlagen mit Filtern"))}</a><a class="btn btn-ghost" href="/vorlagen">${esc(t("Eigenen Look teilen"))}</a></div></header>
      ${tpls ? (tpls.length ? grid(tpls, { cls: "is-tpls" }) : tplError ? `<div class="sh-emptybox" role="alert"><p>${esc(t("Vorlagen konnten nicht geladen werden."))}</p><button class="btn btn-ghost" type="button" data-sh-retry-tpl>${esc(t("Noch einmal versuchen"))}</button></div>` : emptyBox(t("Noch keine Vorlagen."), "/vorlagen", t("Zu den Vorlagen"))) : skeletonGrid(8, "is-tpls")}
    </div>`;
    setTitle(t("Karten-Vorlagen"));
  }

  // ---------- Detail ----------
  function viewArticle(id) {
    const a = byId.get(id);
    if (!a || !visible(a)) return viewMissing();
    const ty = K.TYPE[a.typ];
    const col = a.kollektion ? cols.find((c) => c.name === a.kollektion) : null;
    const bundle = a.typ !== "bundle" && a.packId ? byId.get(a.packId) : null;
    const related = arts.filter((x) => x.id !== a.id && visible(x) && x.typ !== "bundle" && (a.typ === "bundle" ? a.items.includes(x.id) : (a.kollektion ? x.kollektion === a.kollektion : x.typ === a.typ))).slice(0, a.typ === "bundle" ? 12 : 8);
    const parts = a.typ === "bundle" ? a.items.map((iid) => byId.get(iid)).filter(Boolean) : [];
    const layer = a.ebene ? (K.LAYERS.find((L) => L.key === a.ebene) || { label: a.ebene === "seite" ? "Seite" : a.ebene }).label : "";
    const areas = a.areas && a.areas.length ? a.areas.map((x) => t({ card: "Karte", profile: "Profil", publicPage: "Öffentliche Seite", nameplate: "Namensschild", message: "Nachrichten", banner: "Banner" }[x] || x)).join(", ") : "";
    main.innerHTML = `<div class="sh-wrap">${crumbs([[t("Store"), BASE], [t(ty.label), `${BASE}/kategorie/${a.typ}`], [a.name]])}
      <div class="sh-detail">
        <div class="sh-detail-pv">
          <div class="sh-seg" role="group" aria-label="${esc(t("Vorschau"))}">
            ${(a.typ === "profilseite" ? [["card", "Seite"], ["mobile", "Handy"]] : [["card", "Karte"], ["profile", "Profil"], ["mobile", "Handy"]]).map(([v, l]) => `<button type="button" class="sh-chip${viewMode === v ? " is-on" : ""}" data-sh-view="${v}" aria-pressed="${viewMode === v}" data-no-i18n>${esc(t(l))}</button>`).join("")}
          </div>
          <div class="sh-stage${viewMode === "mobile" ? " is-mobile" : ""}${a.typ === "profilseite" ? " is-page" : ""}" data-sh-stage role="${a.typ === "profilseite" ? "group" : "img"}" aria-label="${esc(a.typ === "profilseite" ? fmt("Live-Vorschau: {name} mit {wo}", { name: t(a.name), wo: session && card ? t("deiner Seite") : t("einer Beispielseite") }) : fmt("Live-Vorschau: {name} auf {wo}", { name: t(a.name), wo: session && card ? t("deiner Karte") : t("einer Beispielkarte") }))}"></div>
          <button type="button" class="sh-chip sh-fxplay" data-sh-fxplay hidden>${esc(t("Effekt abspielen"))}</button>
          ${a.typ === "profilseite" ? "" : `<label class="sh-check"><input type="checkbox" data-sh-combine${combine ? " checked" : ""}${session ? "" : " disabled"}> ${esc(t("Mit meinem aktuellen Look kombinieren"))}</label>`}
        </div>
        <div class="sh-detail-info">
          <p class="sh-kicker">${esc(typeOne(a.typ))}${col ? ` · ${link(`${BASE}/kollektion/${col.slug}`, esc(col.name))}` : ""}</p>
          <h1>${esc(a.name)}</h1>
          ${a.status !== "live" ? `<p class="sh-badge is-draft">${esc(a.status === "entwurf" ? t("Entwurf · nur für Admins sichtbar") : t("Nur für Admins sichtbar"))}</p>` : ""}
          <p class="sh-lead">${esc(a.blurb)}</p>
          <dl class="sh-facts">
            <div><dt>${esc(t("Preis"))}</dt><dd>${a.preis === "frei" ? esc(t("Kostenlos")) : a.preis === "einzeln" ? `<span data-item-price>${esc(itemPrice())}</span><span class="sh-dim"> · ${esc(t("einmalig, nicht im Gestaltungspaket"))}</span>` : `${esc(t("Im Gestaltungspaket"))}<span class="sh-dim" data-pack-price></span>`}</dd></div>
            <div><dt>${esc(t("Seltenheit"))}</dt><dd>${esc(t(RAR[a.seltenheit] || a.seltenheit))}</dd></div>
            ${layer ? `<div><dt>${esc(t("Ebene"))}</dt><dd>${esc(t(layer))}</dd></div>` : ""}
            ${areas ? `<div><dt>${esc(t("Passt auf"))}</dt><dd>${esc(areas)}</dd></div>` : ""}
            ${a.animated ? `<div><dt>${esc(t("Bewegung"))}</dt><dd>${esc(t("Ruhig, mit „Ohne Bewegung“ abschaltbar"))}</dd></div>` : ""}
            ${a.ebene === "seite" || a.slot === "font" || a.slot === "fx" || a.slot === "overlay" ? `<div><dt>${esc(t("Wirkt auf"))}</dt><dd>${esc(t("Deine Seite xyntal.com/name"))}</dd></div>` : ""}
          </dl>
          <div class="sh-buy" data-sh-buy-box>${buyHtml(a)}</div>
          ${bundle && visible(bundle) ? `<p class="sh-hint">${esc(fmt("Teil von {name}.", { name: bundle.name }))} ${link(`${BASE}/artikel/${bundle.id}`, esc(t("Ganzes Bundle ansehen")))}</p>` : ""}
          ${isAdmin() ? adminHtml(a) : ""}
        </div>
      </div>
      ${parts.length ? section(fmt("{n} Teile im Bundle", { n: parts.length }), grid(parts)) : ""}
      ${!parts.length && related.length ? section(a.kollektion ? fmt("Mehr aus {name}", { name: a.kollektion }) : t("Passt dazu"), grid(related)) : ""}
    </div>`;
    setTitle(a.name);
    if (window.XyntalDesignPack) window.XyntalDesignPack.loadPrice(main);
    renderStage(a);
  }
  function buyHtml(a) {
    if (!session) return `<a class="btn btn-primary" href="/login?next=store">${esc(t("Anmelden, um zu kaufen"))}</a>`;
    if (note.text) return `<p class="sh-note${note.kind ? ` is-${note.kind}` : ""}" role="status">${esc(note.text)}</p>${buyButtons(a)}`;
    return buyButtons(a);
  }
  function buyButtons(a) {
    if (a.preis === "einzeln") return itemButtons(a);
    const can = a.ebene !== "seite";
    if (owned(a)) {
      const on = applied(a);
      return `<div class="sh-row">
          ${on ? `<span class="sh-pill is-ok">${esc(t("Angewendet"))}</span>` : `<button type="button" class="btn btn-primary" data-sh-apply${busy ? " disabled" : ""}>${esc(busy ? t("Wird angewendet …") : t("Jetzt anwenden"))}</button>`}
          ${can ? `<button type="button" class="btn btn-ghost" data-sh-open-editor>${esc(t("Mit anderen Teilen kombinieren"))}</button>` : ""}
          ${lastApply && lastApply.id === a.id ? `<button type="button" class="btn btn-ghost" data-sh-undo>${esc(t("Rückgängig"))}</button>` : ""}
        </div>`;
    }
    if (checkout === "success") {
      return `<p class="sh-note is-ok" role="status">${esc(t("Danke! Dein Gestaltungspaket wird freigeschaltet. Das dauert meist nur einige Sekunden."))}</p>
        <div class="sh-row"><button type="button" class="btn btn-ghost" data-sh-recheck>${esc(t("Freischaltung prüfen"))}</button></div>`;
    }
    return `<div class="sh-row">
        <button type="button" class="btn btn-primary" data-sh-buy>${esc(t("Gestaltungspaket kaufen"))}<span data-pack-price></span></button>
        <button type="button" class="btn btn-ghost" data-sh-try>${esc(t("Anprobieren"))}</button>
      </div>
      <p class="sh-fine">${esc(t("Einmal zahlen, für immer behalten: alle Designs, Schriften, Effekte und Rahmen im Store."))}</p>
      <details class="sh-voucher"><summary>${esc(t("Gutschein einlösen"))}</summary>
        <form data-sh-voucher><input type="text" name="code" maxlength="20" autocomplete="off" spellcheck="false" placeholder="XY-XXXX-XXXX" aria-label="${esc(t("Gutschein-Code"))}"><button class="btn btn-ghost" type="submit">${esc(t("Einlösen"))}</button></form></details>`;
  }
  // Profilseiten-Design: einzeln kaufen; im Besitz anwenden (setzt look.layout über save_my_card_look)
  function itemButtons(a) {
    if (owned(a)) {
      const on = applied(a);
      return `<div class="sh-row">
          ${on ? `<span class="sh-pill is-ok">${esc(t("Angewendet"))}</span>` : `<button type="button" class="btn btn-primary" data-sh-apply${busy ? " disabled" : ""}>${esc(busy ? t("Wird angewendet …") : t("Anwenden"))}</button>`}
          ${lastApply && lastApply.id === a.id ? `<button type="button" class="btn btn-ghost" data-sh-undo>${esc(t("Rückgängig"))}</button>` : ""}
          ${on && session && card && card.handle ? `<a class="btn btn-ghost" href="/${esc(encodeURIComponent(card.handle))}">${esc(t("Meine Seite ansehen"))}</a>` : ""}
        </div>`;
    }
    if (itemCheckout && itemCheckout.item === a.value && itemCheckout.state === "success") {
      return `<p class="sh-note is-ok" role="status">${esc(fmt("Danke! {name} wird freigeschaltet. Das dauert meist nur einige Sekunden.", { name: a.name }))}</p>
        <div class="sh-row"><button type="button" class="btn btn-ghost" data-sh-recheck-item>${esc(t("Freischaltung prüfen"))}</button></div>`;
    }
    return `<div class="sh-row"><button type="button" class="btn btn-primary" data-sh-buy-item><span data-item-price="buy">${esc(fmt("Für {p} kaufen", { p: itemPrice() }))}</span></button></div>
      <p class="sh-fine">${esc(t("Einmal zahlen, für immer behalten. Einzeln gekauft, nicht im Gestaltungspaket enthalten."))}</p>`;
  }
  async function buyItem(a, btn) {
    if (!window.XyntalApp || !session) return;
    btn.disabled = true; // Doppelklick: nur ein Checkout
    // Merker mit Zeitstempel; ein älterer Paket-Merker fliegt raus (bei der Rückkehr gilt nur der zuletzt gesetzte)
    try { sessionStorage.setItem("xy-item-buy", JSON.stringify({ item: a.value, at: Date.now() })); sessionStorage.removeItem("xy-pack-buy"); sessionStorage.removeItem("xy-pack-buy-at"); } catch { /* egal */ }
    try {
      const r = await window.XyntalApp.api("POST", "/billing/design-item/checkout", { item: a.value, returnTo: `${location.origin}${BASE}/artikel/${a.id}` }, { websiteToken: true });
      if (r && typeof r.url === "string" && /^https:\/\//.test(r.url)) { location.href = r.url; return; }
      note = { text: t("Stripe hat keinen Link geliefert. Versuch es gleich noch einmal."), kind: "error" };
    } catch (err) {
      if (err && err.status === 409) {
        // Schon gekauft (oder ein anderer Kauf läuft gerade): Besitz neu lesen
        await refreshItems();
        note = ownsItem(a.value) ? { text: t("Gehört dir schon."), kind: "ok" } : { text: (err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal."), kind: "error" };
      } else note = { text: (err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal."), kind: "error" };
    }
    try { sessionStorage.removeItem("xy-item-buy"); } catch { /* egal */ }
    btn.disabled = false;
    renderBar();
    refreshBuy(a);
  }
  // Nach dem Kauf: Freischaltung abwarten (Stripe-Webhook → service_grant_design_item), bis zu 10 Versuche
  async function waitItem(n) {
    await refreshItems();
    if (itemCheckout && items.includes(itemCheckout.item)) {
      const a = byId.get(`look.layout.${itemCheckout.item}`);
      note = { text: fmt("Freigeschaltet. {name} gehört jetzt dir.", { name: a ? a.name : itemCheckout.item }), kind: "ok" };
      itemCheckout = null;
      route(true);
      return;
    }
    if (n < 9) setTimeout(() => waitItem(n + 1), 3000);
  }

  function adminHtml(a) {
    const ids = a.typ === "bundle" ? a.items : a.id.startsWith("look.") ? [] : [a.id];
    if (!ids.length) return `<div class="sh-admin"><p><b>${esc(t("Admin"))}</b> · ${esc(t("Teil des Aussehens der Seite, immer im Store."))}</p></div>`;
    return `<form class="sh-admin" data-sh-admin-status>
      <p><b>${esc(t("Admin"))}</b> · ${esc(t("Status im Store"))}${a.typ === "bundle" ? ` (${esc(fmt("alle {n} Teile", { n: ids.length }))})` : ""}</p>
      <div class="sh-row">
        <select name="status" aria-label="${esc(t("Status"))}">
          ${[["entwurf", "Entwurf"], ["admin_only", "Nur Admin"], ["live", "Live, für alle"]].map(([v, l]) => `<option value="${v}"${(a.status === "live" ? "live" : "admin_only") === v ? " selected" : ""}>${esc(t(l))}</option>`).join("")}
        </select>
        <button class="btn btn-ghost" type="submit">${esc(t("Status speichern"))}</button>
      </div>
      <p class="sh-fine" data-sh-admin-msg role="status">${esc(adminNote)}</p>
    </form>`;
  }
  // Vorschau-look: Artikel allein oder mit dem gespeicherten Look kombiniert
  function lookFor(a) {
    const base = combine && session ? { ...(server.look || {}) } : {};
    const lk = {};
    for (const k of ["theme", "banner", "frame", "deco", "effect", "plate", "bubble"]) if (base[k] && X.get(base[k]) && X.visible(base[k])) lk[k] = base[k];
    const o = { look: lk, font: base.font, fx: base.fx, overlay: base.overlay };
    const put = (x) => {
      if (!x || !x.slot) return;
      if (["font", "fx", "overlay"].includes(x.slot)) o[x.slot] = x.value;
      else if (x.value) lk[x.slot] = x.value;
    };
    if (a.typ === "bundle") a.items.forEach((iid) => put(byId.get(iid))); else put(a);
    return o;
  }
  // Profilseite als Vorschau: eigene Karte und Profil (echte Angaben), ohne Karte die Beispielkarte
  function pageCard() {
    const base = card && typeof card === "object" && card.name ? { ...card } : { ...K.SAMPLE, name: me.name || K.SAMPLE.name };
    return { ...base, profile: { ...(base.profile || {}), ...prof } };
  }
  function renderPage(el, a) {
    const L = window.XyntalLook;
    const btn = main.querySelector("[data-sh-fxplay]");
    if (btn) btn.hidden = true;
    el.innerHTML = `<p class="sh-fine">${esc(t("Vorschau wird geladen …"))}</p>`;
    const c = pageCard();
    const pic = me.avatar_path && typeof avatar === "function" ? avatar(c.name || "", "lkp-av", me.avatar_path, me.avatar_item || "") : "";
    Promise.resolve(L && L.loadPages ? L.loadPages() : null).then((P) => {
      if (!el.isConnected || current() !== a) return;
      if (!P) { el.innerHTML = `<p class="sh-fine">${esc(t("Die Vorschau konnte nicht geladen werden."))}</p>`; return; }
      P.preview(el, a.value, c, { mobile: viewMode === "mobile", portraitHtml: pic, still: reduced(), maxHeight: 760 });
    });
  }
  function renderStage(a) {
    const el = main.querySelector("[data-sh-stage]");
    if (!el) return;
    if (a.typ === "profilseite") return renderPage(el, a);
    const o = lookFor(a);
    // Der Profil-Effekt spielt nicht von selbst: er liegt sonst beim Öffnen über Name und Kacheln (nico 09.12.).
    // „Effekt abspielen“ zeigt ihn einmal, danach verschwindet er wie auf der echten Karte.
    const btn = main.querySelector("[data-sh-fxplay]");
    if (btn) btn.hidden = !o.look.effect;
    const play = fxPlay;
    fxPlay = false;
    if (!play) delete o.look.effect;
    const view = viewMode === "mobile" ? "mobile" : (a.slot === "plate" || a.slot === "bubble" || a.slot === "banner") && viewMode === "card" && !main.querySelector("[data-sh-view].is-touched") ? "profile" : viewMode;
    K.stage(el, { ...o, view, me, card: session ? card : null, t, still: reduced(), key: play ? `${a.id}-${Date.now()}` : a.id });
  }
  function previewPack(el, a, view) {
    if (!el || !a) return;
    const o = lookFor({ ...a, typ: a.typ });
    K.stage(el, { ...o, look: o.look, view, me: {}, card: null, t, still: reduced(), key: `hero-${a.id}` });
  }

  // Anwenden direkt aus dem Store: nur die Ebene(n) dieses Artikels, alles andere bleibt (Rückgängig stellt sie wieder her)
  async function applyArticle(a) {
    if (busy) return;
    busy = true; note = { text: "", kind: "" };
    refreshBuy(a);
    const parts = a.typ === "bundle" ? a.items.map((iid) => byId.get(iid)).filter(Boolean) : [a];
    try {
      const fresh = await rpc("get_my_card_look");
      const raw = JSON.parse(JSON.stringify((fresh && fresh.look) || {}));
      const before = JSON.parse(JSON.stringify(raw));
      for (const x of parts) {
        if (!x.slot) continue;
        raw[x.slot] = x.value;
        if (x.slot === "frame" && raw.frames) delete raw.frames.card;
      }
      const res = await rpc("save_my_card_look", { p_look: raw });
      server = { ...server, ...res };
      const ok = parts.every((x) => appliedValue(x));
      lastApply = ok ? { id: a.id, before } : null;
      note = ok ? { text: a.preis === "einzeln" ? t("Angewendet. So sehen andere jetzt deine Seite.") : t("Angewendet. So sehen andere jetzt deine Karte."), kind: "ok" }
        : { text: a.preis === "einzeln" ? t("Das wurde nicht übernommen. Gehört dir das Design?") : t("Das wurde nicht übernommen. Ist dein Gestaltungspaket aktiv?"), kind: "error" };
      document.dispatchEvent(new CustomEvent("xyntal:look-saved", { detail: { source: "store", state: server } }));
    } catch (e) {
      const m = String((e && e.message) || "");
      note = { text: /no_card/.test(m) ? t("Lege zuerst deine Xyntal-Karte an, dann kannst du Designs anwenden.") : t("Das hat nicht geklappt. Bitte versuch es noch einmal."), kind: "error" };
    } finally {
      busy = false;
      refreshBuy(a);
    }
  }
  async function undo(a) {
    if (!lastApply || busy) return;
    busy = true;
    try {
      const res = await rpc("save_my_card_look", { p_look: lastApply.before });
      server = { ...server, ...res };
      lastApply = null;
      note = { text: t("Rückgängig gemacht."), kind: "" };
      document.dispatchEvent(new CustomEvent("xyntal:look-saved", { detail: { source: "store", state: server } }));
    } catch { note = { text: t("Rückgängig hat nicht geklappt. Bitte versuch es noch einmal."), kind: "error" }; }
    busy = false;
    refreshBuy(a);
  }
  function refreshBuy(a) {
    const box = main.querySelector("[data-sh-buy-box]");
    if (box) { box.innerHTML = buyHtml(a); if (window.XyntalDesignPack) window.XyntalDesignPack.loadPrice(box); needItemPrice(); }
  }
  // Zurück von Stripe: ?checkout=success|cancelled (Kauf aus dem Store, Merker „store“)
  // Beide Kauf-Merker lesen: Profilseite („xy-item-buy“ = { item, at }) und Gestaltungspaket („xy-pack-buy“, Zeit in
  // „xy-pack-buy-at“). Bei der Rückkehr gilt nur der zuletzt gesetzte; danach sind beide weg.
  function readFlags() {
    let item = "", itemAt = 0, flag = "", packAt = 0;
    try {
      const raw = JSON.parse(sessionStorage.getItem("xy-item-buy") || "null");
      if (raw && typeof raw.item === "string" && /^(aurum|atelier|horizon)$/.test(raw.item)) { item = raw.item; itemAt = Number(raw.at) || 0; }
    } catch { /* kaputt: ignorieren */ }
    try { flag = sessionStorage.getItem("xy-pack-buy") || ""; packAt = Number(sessionStorage.getItem("xy-pack-buy-at")) || 0; } catch { /* egal */ }
    if (item && flag) { if (itemAt >= packAt) flag = ""; else item = ""; }
    return { item, flag };
  }
  function clearFlags() {
    try { for (const k of ["xy-item-buy", "xy-pack-buy", "xy-pack-buy-at"]) sessionStorage.removeItem(k); } catch { /* egal */ }
  }
  function readCheckout() {
    const outcome = new URLSearchParams(location.search).get("checkout");
    if (!outcome) return null;
    const { item, flag } = readFlags();
    if (item) {
      clearFlags();
      const u = new URL(location.href);
      u.searchParams.delete("checkout");
      history.replaceState(null, "", u.pathname + u.search);
      if (outcome === "success") { itemCheckout = { item, state: "success" }; waitItem(0); }
      else note = { text: t("Bezahlung abgebrochen, es wurde nichts berechnet."), kind: "" };
      return null;
    }
    const v = outcome;
    if (flag !== "store") return null;
    clearFlags();
    const u = new URL(location.href);
    u.searchParams.delete("checkout");
    history.replaceState(null, "", u.pathname + u.search);
    if (v === "success") { waitUnlock(0); return "success"; }
    note = { text: t("Bezahlung abgebrochen, es wurde nichts berechnet."), kind: "" };
    return "cancelled";
  }
  // Nach dem Kauf: Freischaltung abwarten (Stripe-Webhook), bis zu 10 Versuche, danach Knopf zum Prüfen
  async function waitUnlock(n) {
    const look = await rpc("get_my_card_look").catch(() => null);
    if (look && look.allowed) {
      server = { ...server, ...look };
      checkout = null;
      note = { text: t("Freigeschaltet. Alle Designs gehören jetzt dir."), kind: "ok" };
      renderBar(); route(true);
      return;
    }
    if (n < 9) setTimeout(() => waitUnlock(n + 1), 3000);
  }

  // ---------- Meine Artikel ----------
  function viewMine() {
    if (!session) {
      main.innerHTML = `<div class="sh-wrap">${crumbs([[t("Store"), BASE], [t("Meine Artikel")]])}${emptyBox(t("Melde dich an, um deine Artikel zu sehen."), "/login?next=store", t("Anmelden"))}</div>`;
      return setTitle(t("Meine Artikel"));
    }
    const vis = arts.filter((a) => visible(a) && a.typ !== "bundle");
    const on = vis.filter(applied);
    const mine = vis.filter((a) => owned(a) && !applied(a));
    main.innerHTML = `<div class="sh-wrap">${crumbs([[t("Store"), BASE], [t("Meine Artikel")]])}
      <header class="sh-head"><h1>${esc(t("Meine Artikel"))}</h1>
        <p>${esc(allowed() ? t("Dein Gestaltungspaket ist aktiv: Alles im Store gehört dir.") : t("Kostenlose Artikel gehören allen. Mit dem Gestaltungspaket gehört dir alles im Store, einmal gezahlt."))}</p>
        <div class="sh-row"><button type="button" class="btn btn-primary" data-sh-open-editor>${esc(t("Designs anpassen"))}</button>
          ${allowed() ? "" : `<button type="button" class="btn btn-ghost" data-sh-buy>${esc(t("Gestaltungspaket kaufen"))}<span data-pack-price></span></button>`}</div>
        ${note.text ? `<p class="sh-note${note.kind ? ` is-${note.kind}` : ""}" role="status">${esc(note.text)}</p>` : ""}</header>
      ${section(t("Angewendet"), on.length ? grid(on) : `<p class="sh-empty">${esc(t("Noch nichts angewendet."))}</p>`)}
      ${section(t("Gehört dir"), grid(sortNew(mine)) || `<p class="sh-empty">${esc(t("Noch nichts."))}</p>`)}
    </div>`;
    setTitle(t("Meine Artikel"));
    if (window.XyntalDesignPack) window.XyntalDesignPack.loadPrice(main);
  }

  // ---------- Suche ----------
  function params() {
    const p = new URLSearchParams(location.search);
    return { q: (p.get("q") || "").slice(0, 80), typ: p.get("typ") || "", kat: p.get("kat") || "", preis: p.get("preis") || "", sort: p.get("sort") || "" };
  }
  function results(f) {
    const all = arts.concat(tpls || []).filter(listed);
    let list = f.q ? K.search(K.index(all), f.q) : all.slice();
    if (f.typ) list = list.filter((a) => a.typ === f.typ);
    if (f.kat) list = list.filter((a) => a.kollektion && slug(a.kollektion) === f.kat);
    if (f.preis === "frei") list = list.filter((a) => a.preis === "frei");
    if (f.preis === "paket") list = list.filter((a) => a.preis === "paket");
    if (f.preis === "einzeln") list = list.filter((a) => a.preis === "einzeln");
    if (f.sort === "name") list.sort((x, y) => x.name.localeCompare(y.name, "de"));
    if (f.sort === "neu") list = sortNew(list);
    return list;
  }
  function viewSearch() {
    const f = params();
    const list = results(f);
    const url = (patch) => { const p = new URLSearchParams({ ...f, ...patch }); for (const [k, v] of [...p]) if (!v) p.delete(k); const s = p.toString(); return `${BASE}/suche${s ? `?${s}` : ""}`; };
    const chip = (key, val, label) => link(url({ [key]: f[key] === val ? "" : val }), esc(label), `sh-chip${f[key] === val ? " is-on" : ""}`, ` aria-pressed="${f[key] === val}"`);
    const types = K.TYPES.filter((ty) => arts.concat(tpls || []).some((a) => a.typ === ty.key && listed(a)));
    const visCols = cols.filter((c) => arts.some((a) => a.kollektion === c.name && listed(a)));
    main.innerHTML = `<div class="sh-wrap">${crumbs([[t("Store"), BASE], [t("Suche")]])}
      <header class="sh-head"><h1>${f.q ? esc(fmt("Ergebnisse für „{q}“", { q: f.q })) : esc(t("Alle Artikel"))}</h1>
        <p role="status">${esc(fmt(list.length === 1 ? "1 Treffer" : "{n} Treffer", { n: list.length }))}</p></header>
      <div class="sh-filters" role="group" aria-label="${esc(t("Filter"))}">
        <div class="sh-fgroup"><span>${esc(t("Typ"))}</span>${types.map((ty) => chip("typ", ty.key, t(ty.label))).join("")}</div>
        <div class="sh-fgroup"><span>${esc(t("Preis"))}</span>${chip("preis", "frei", t("Kostenlos"))}${chip("preis", "paket", t("Im Gestaltungspaket"))}${chip("preis", "einzeln", t("Einzeln kaufen"))}</div>
        ${visCols.length ? `<div class="sh-fgroup"><span>${esc(t("Kollektion"))}</span>${visCols.map((c) => chip("kat", c.slug, c.name)).join("")}</div>` : ""}
        <div class="sh-fgroup"><span>${esc(t("Sortierung"))}</span>${chip("sort", "", t("Passend")).replace(`aria-pressed="false"`, f.sort ? `aria-pressed="false"` : `aria-pressed="true"`)}${chip("sort", "neu", t("Neu zuerst"))}${chip("sort", "name", t("Name"))}</div>
      </div>
      ${list.length ? grid(list) : `<div class="sh-emptybox"><p>${esc(f.q ? fmt("Nichts gefunden für „{q}“.", { q: f.q }) : t("Mit diesen Filtern gibt es nichts."))}</p>
        <p class="sh-fine">${esc(t("Versuch ein anderes Wort, zum Beispiel Rahmen, Schrift, Nacht oder Winter."))}</p>${link(`${BASE}/suche`, esc(t("Filter zurücksetzen")), "btn btn-ghost")}</div>`}
    </div>`;
    setTitle(f.q ? fmt("Suche: {q}", { q: f.q }) : t("Alle Artikel"));
    const input = bar.querySelector("[data-sh-q]");
    if (input && document.activeElement !== input) input.value = f.q;
  }
  // Vorschläge (gruppiert nach Typ, mit Bild), Tastatur, zuletzt gesucht
  let suggTimer = 0, suggIndex = -1, suggItems = [];
  function recent() { try { return JSON.parse(localStorage.getItem(RECENT) || "[]").filter((x) => typeof x === "string").slice(0, 5); } catch { return []; } }
  function remember(q) {
    q = q.trim();
    if (!q) return;
    try { localStorage.setItem(RECENT, JSON.stringify([q, ...recent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 5))); } catch { /* privat */ }
  }
  function suggest(q) {
    const box = bar.querySelector("#sh-sugg"), input = bar.querySelector("[data-sh-q]");
    if (!box) return;
    const groups = [];
    if (!q.trim()) {
      const r = recent();
      if (r.length) groups.push({ label: t("Zuletzt gesucht"), items: r.map((x) => ({ kind: "q", q: x, label: x })) });
    } else {
      const hits = K.search(idx, q).filter(listed);
      const fq = K.fold(q);
      const catHits = K.TYPES.filter((ty) => arts.some((a) => a.typ === ty.key && listed(a))).filter((ty) => K.fold(t(ty.label)).includes(fq) || K.fold(ty.label).startsWith(fq)).map((ty) => ({ kind: "href", href: ty.key === "vorlage" ? `${BASE}/vorlagen` : `${BASE}/kategorie/${ty.key}`, label: t(ty.label), sub: t("Kategorie") }));
      const colHits = cols.filter((c) => K.fold(c.name).includes(fq) && arts.some((a) => a.kollektion === c.name && listed(a))).map((c) => ({ kind: "href", href: `${BASE}/kollektion/${c.slug}`, label: c.name, sub: t("Kollektion") }));
      if (catHits.length || colHits.length) groups.push({ label: t("Bereiche"), items: catHits.concat(colHits).slice(0, 4) });
      const byType = new Map();
      for (const a of hits) { if (!byType.has(a.typ)) byType.set(a.typ, []); if (byType.get(a.typ).length < 3) byType.get(a.typ).push(a); }
      for (const [typ, list] of byType) groups.push({ label: typeLabel(typ), items: list.map((a) => ({ kind: "art", a, href: artHref(a), label: a.name, sub: a.kollektion || typeOne(a.typ) })) });
      groups.push({ label: "", items: [{ kind: "q", q, label: fmt(hits.length ? "Alle {n} Treffer für „{q}“" : "Nichts gefunden für „{q}“, alle Artikel ansehen", { n: hits.length, q }) }] });
    }
    suggItems = groups.flatMap((g) => g.items);
    suggIndex = -1;
    if (!suggItems.length) { box.hidden = true; input.setAttribute("aria-expanded", "false"); return; }
    let i = 0;
    box.innerHTML = groups.map((g) => `${g.label ? `<p class="sh-sugg-h" role="presentation">${esc(g.label)}</p>` : ""}${g.items.map((it) => {
      const n = i++;
      return `<a class="sh-sugg-item" role="option" id="sh-sugg-${n}" aria-selected="false" href="${esc(it.kind === "q" ? `${BASE}/suche?q=${encodeURIComponent(it.q)}` : it.href)}" data-link data-sugg="${n}" tabindex="-1">
        ${it.kind === "art" && it.a.typ !== "vorlage" ? `<span class="sh-sugg-art" data-art="${esc(it.a.id)}">${K.thumb(it.a, { name: firstName() })}</span>` : `<span class="sh-sugg-art is-icon" aria-hidden="true">${it.kind === "q" ? "⌕" : "→"}</span>`}
        <span class="sh-sugg-text"><b>${esc(it.label)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ""}</span></a>`;
    }).join("")}`).join("");
    box.hidden = false;
    input.setAttribute("aria-expanded", "true");
    box.querySelectorAll("[data-art]").forEach((el) => { el.dataset.done = "1"; K.paint(el, X); });
  }
  function closeSugg() {
    const box = bar.querySelector("#sh-sugg"), input = bar.querySelector("[data-sh-q]");
    if (box) box.hidden = true;
    if (input) { input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); }
    suggIndex = -1;
  }
  function moveSugg(d) {
    const box = bar.querySelector("#sh-sugg"), input = bar.querySelector("[data-sh-q]");
    if (!box || box.hidden || !suggItems.length) return;
    suggIndex = (suggIndex + d + suggItems.length) % suggItems.length;
    box.querySelectorAll("[data-sugg]").forEach((el) => el.setAttribute("aria-selected", String(Number(el.dataset.sugg) === suggIndex)));
    const cur = box.querySelector(`#sh-sugg-${suggIndex}`);
    input.setAttribute("aria-activedescendant", cur.id);
    cur.scrollIntoView({ block: "nearest" });
  }

  // ---------- Router ----------
  function setTitle(s) { document.title = `${s} · Xyntal Store`; }
  function route(keepScroll) {
    if (!K || !arts.length) return;
    closeMega(); closeSheet(false); closeSugg();
    const p = location.pathname.replace(/\/+$/, "") || BASE;
    const m = (re) => re.exec(p);
    let r;
    if (p === BASE) viewHome();
    else if ((r = m(/^\/store\/kategorie\/([a-z]+)$/))) viewCategory(r[1]);
    else if ((r = m(/^\/store\/kollektion\/([a-z0-9-]+)$/))) viewCollection(r[1]);
    else if ((r = m(/^\/store\/artikel\/([a-z0-9][a-z0-9.-]{0,47})$/))) viewArticle(r[1]);
    else if (p === `${BASE}/suche`) viewSearch();
    else if (p === `${BASE}/meine`) viewMine();
    else if (p === `${BASE}/vorlagen`) { history.replaceState(null, "", BASE); viewHome(); }
    else viewMissing();
    bar.querySelectorAll(".sh-area[href]").forEach((a) => { if (a.getAttribute("href") === p) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    hydrate(main);
    needItemPrice();
    if (!keepScroll) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
  }
  function go(href) {
    const u = new URL(href, location.href);
    if (u.origin !== location.origin || !u.pathname.startsWith(BASE)) { location.href = href; return; }
    if (u.pathname !== location.pathname || u.search !== location.search) history.pushState(null, "", u.pathname + u.search);
    note = note.kind === "ok" && /artikel/.test(u.pathname) ? note : { text: "", kind: "" };
    lastApply = null;
    route(u.pathname.startsWith(`${BASE}/suche`) && location.pathname === u.pathname);
  }
  window.addEventListener("popstate", () => route());

  // ---------- Mega-Menü und Handy-Menü ----------
  function openMega(on) {
    const m = bar.querySelector("#sh-mega"), b = bar.querySelector("[data-sh-mega]");
    if (!m) return;
    m.hidden = !on;
    b.setAttribute("aria-expanded", String(on));
    if (on) { hydrate(m); }
  }
  const closeMega = () => openMega(false);
  let sheetTrigger = null;
  function openSheet() {
    const s = bar.querySelector("#sh-sheet");
    sheetTrigger = document.activeElement;
    s.hidden = false;
    bar.querySelector("[data-sh-sheet-open]").setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("sh-locked");
    s.querySelector("[data-sh-sheet-close]").focus();
  }
  function closeSheet(refocus = true) {
    const s = bar.querySelector("#sh-sheet");
    if (!s || s.hidden) return;
    s.hidden = true;
    bar.querySelector("[data-sh-sheet-open]").setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("sh-locked");
    if (refocus && sheetTrigger && document.contains(sheetTrigger)) sheetTrigger.focus();
  }

  // ---------- Ereignisse ----------
  document.addEventListener("click", async (e) => {
    const el = (s) => e.target.closest(s);
    const a = el("a[data-link]");
    if (a && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && a.target !== "_blank") {
      e.preventDefault();
      if (a.dataset.sugg != null) { const it = suggItems[Number(a.dataset.sugg)]; if (it && it.kind === "q") remember(it.q); }
      go(a.href);
      return;
    }
    if (el("[data-sh-retry-boot]")) { main.innerHTML = '<div class="sh-wrap sh-boot" role="status"><p>…</p></div>'; boot(); return; }
    if (el("[data-sh-retry-tpl]")) { tplLoading = null; tpls = null; tplError = false; route(true); loadTemplates(); return; }
    if (el("[data-sh-mega]")) { const m = bar.querySelector("#sh-mega"); openMega(m.hidden); return; }
    if (!el("#sh-mega") && !el("[data-sh-mega]")) closeMega();
    if (!el("[data-sh-search]")) closeSugg();
    if (el("[data-sh-sheet-open]")) { openSheet(); return; }
    if (el("[data-sh-sheet-close]")) { closeSheet(); return; }
    if (el("[data-sh-as-user]")) { asUser = !asUser; renderBar(); route(true); return; }
    const v = el("[data-sh-view]");
    if (v) { viewMode = v.dataset.shView; v.classList.add("is-touched"); main.querySelectorAll("[data-sh-view]").forEach((b) => { b.classList.toggle("is-on", b === v); b.setAttribute("aria-pressed", String(b === v)); }); main.querySelector("[data-sh-stage]").classList.toggle("is-mobile", viewMode === "mobile"); renderStage(current()); return; }
    if (el("[data-sh-fxplay]")) { const art = current(); if (art) { fxPlay = true; renderStage(art); } return; }
    if (el("[data-sh-apply]")) { const art = current(); if (art) applyArticle(art); return; }
    if (el("[data-sh-undo]")) { const art = current(); if (art) undo(art); return; }
    if (el("[data-sh-open-editor]") || el("[data-sh-try]")) {
      const art = current();
      if (window.XyntalDesignOverlay) window.XyntalDesignOverlay.open({ id: art && art.ebene !== "seite" ? art.id : undefined, trigger: e.target.closest("button") });
      return;
    }
    if (el("[data-sh-recheck]")) { waitUnlock(9); return; }
    if (el("[data-sh-recheck-item]")) { waitItem(9); return; }
    const itemBtn = el("[data-sh-buy-item]");
    if (itemBtn) { const art = current(); if (art && art.preis === "einzeln" && !itemBtn.disabled) buyItem(art, itemBtn); return; }
    const buyBtn = el("[data-sh-buy]");
    if (buyBtn) {
      if (buyBtn.disabled || !window.XyntalDesignPack) return;
      buyBtn.disabled = true; // Doppelklick: nur ein Checkout
      const art = current();
      const err = await window.XyntalDesignPack.buy(`${location.origin}${art ? `${BASE}/artikel/${art.id}` : `${BASE}/meine`}`, "store");
      if (err) { buyBtn.disabled = false; note = { text: err, kind: "error" }; if (art) refreshBuy(art); else viewMine(); }
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.matches("[data-sh-combine]")) { combine = e.target.checked; const art = current(); if (art) renderStage(art); }
  });
  document.addEventListener("submit", async (e) => {
    const f = e.target;
    if (f.matches("[data-sh-search]")) {
      e.preventDefault();
      const q = f.q.value.trim();
      if (suggIndex >= 0 && suggItems[suggIndex]) { const it = suggItems[suggIndex]; if (it.kind === "q") remember(it.q); go(it.kind === "q" ? `${BASE}/suche?q=${encodeURIComponent(it.q)}` : it.href); return; }
      remember(q);
      go(`${BASE}/suche${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      f.q.blur();
      return;
    }
    if (f.matches("[data-sh-voucher]")) {
      e.preventDefault();
      const btn = f.querySelector("button");
      const code = f.code.value.trim();
      if (!code || btn.disabled || !window.XyntalDesignPack) return;
      btn.disabled = true;
      const res = await window.XyntalDesignPack.redeem(code);
      btn.disabled = false;
      if (res.ok) {
        const look = await rpc("get_my_card_look").catch(() => null);
        if (look) server = { ...server, ...look };
        note = { text: t("Gutschein eingelöst. Alle Designs gehören jetzt dir."), kind: "ok" };
        renderBar(); route(true);
      } else { note = { text: res.message, kind: "error" }; const art = current(); if (art) refreshBuy(art); }
      return;
    }
    if (f.matches("[data-sh-admin-status]")) {
      e.preventDefault();
      const art = current(), msg = f.querySelector("[data-sh-admin-msg]"), btn = f.querySelector("button");
      if (!art || btn.disabled) return;
      const ids = art.typ === "bundle" ? art.items : [art.id];
      btn.disabled = true;
      msg.textContent = t("Wird gespeichert …");
      try {
        const n = await rpc("admin_set_cosmetic_status", { p_ids: ids, p_status: f.status.value });
        // Freigabe neu laden, Katalog neu bauen
        acc = await refreshAccess();
        adminNote = fmt(n === 1 ? "1 Teil geändert." : "{n} Teile geändert.", { n: Number(n) || 0 });
        route(true);
        adminNote = "";
      } catch (err) {
        msg.textContent = /Could not find|PGRST202|does not exist/.test(String(err && err.message)) ? t("Die Migration 20270108120000 ist noch nicht eingespielt.") : t("Das hat nicht geklappt.");
      } finally { btn.disabled = false; }
    }
  });
  async function refreshAccess() {
    const { data } = await sb.rpc("get_cosmetics_access");
    const next = data ? { admin: data.admin === true, live: data.live || [], draft: (data.draft || []).map((d) => d.id || d), source: "server" } : acc;
    X.setAccess(next);
    arts = buildArts();
    byId = new Map(arts.map((a) => [a.id, a]));
    idx = K.index(arts.concat(tpls || []));
    return next;
  }
  function current() {
    const r = /^\/store\/artikel\/([a-z0-9][a-z0-9.-]{0,47})\/?$/.exec(location.pathname);
    return r ? byId.get(r[1]) : null;
  }
  document.addEventListener("input", (e) => {
    if (!e.target.matches("[data-sh-q]")) return;
    clearTimeout(suggTimer);
    const q = e.target.value;
    suggTimer = setTimeout(() => suggest(q), 90);
  });
  document.addEventListener("focusin", (e) => { if (e.target.matches && e.target.matches("[data-sh-q]") && !e.target.value) suggest(""); });
  // „/“ und Strg/⌘+K gehen im Store an die Store-Suche, nicht an die Website-Suche der Kopfzeile (site-search.js)
  window.addEventListener("keydown", (e) => {
    const typing = e.target.matches && e.target.matches("input, textarea, select, [contenteditable]");
    if ((e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k")) {
      const input = bar.querySelector("[data-sh-q]");
      if (!input || bar.hidden || (root() && !root().hidden)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      input.focus(); input.select();
    }
  }, true);
  const root = () => document.querySelector(".dov");
  document.addEventListener("keydown", (e) => {
    if (e.target.matches && e.target.matches("[data-sh-q]")) {
      if (e.key === "ArrowDown") { e.preventDefault(); moveSugg(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); moveSugg(-1); }
      else if (e.key === "Escape") { if (!bar.querySelector("#sh-sugg").hidden) { e.preventDefault(); closeSugg(); } else e.target.blur(); }
      return;
    }
    if (e.key === "Escape") {
      const s = bar.querySelector("#sh-sheet");
      if (s && !s.hidden) { closeSheet(); return; }
      const m = bar.querySelector("#sh-mega");
      if (m && !m.hidden) { closeMega(); bar.querySelector("[data-sh-mega]").focus(); }
    }
    if (e.key === "Tab") {
      const s = bar.querySelector("#sh-sheet");
      if (!s || s.hidden) return;
      const f = [...s.querySelectorAll("a, button")].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      else if (!s.contains(document.activeElement)) { e.preventDefault(); f[0].focus(); }
    }
  });
  document.addEventListener("xyntal:look-saved", (e) => {
    if (!e.detail || e.detail.source === "store") return;
    server = { ...server, ...e.detail.state };
    route(true);
  });

  boot();
})();
