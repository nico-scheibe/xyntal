// Öffentliche Xyntal-Karte unter xyntal.com/name – zeigt nur, was die Person freigegeben hat
(() => {
  const root = document.querySelector("[data-profile]");
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const HANDLE = /^[a-z0-9äöü][a-z0-9äöü_-]{2,19}$/;
  // Gesperrte Namen wie in supabase/016_account_cards.sql – nie als „noch frei“ anbieten
  const BLOCKED = new Set(["admin", "api", "app", "about", "beta", "bestaetigt", "blog", "datenschutz", "demo", "help", "hilfe", "impressum",
    "karte", "login", "logout", "mail", "meine-karte", "mitglieder", "mitglied-werden", "nachrichten", "news", "partner", "kooperationen", "passwort-neu",
    "preise", "pricing", "profil", "projekte", "register", "settings", "signup", "support", "team", "warteliste", "www",
    "xyntal", "invite", "boerse", "community", "events"]);
  const SUPA = "https://db.xyntal.de";
  const KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk0MTc3MzEwLCJleHAiOjE5NTE4NTczMTB9.1H1nAG_eqZLMIsCvkNDqdCGDluTM0p3zhdx5aWLvToQ";

  // Name aus /name, /u#name oder /u?name=…
  // Umlaute kommen kodiert an (/m%C3%BCller) und manchmal zerlegt (u + Trema): dekodieren, NFC, klein
  const plain = (s) => { try { return decodeURIComponent(s).normalize("NFC").toLowerCase(); } catch { return ""; } };
  // Eigene Domain (server.cjs setzt <meta name="xyntal-handle">): die Seite liegt unter /, der Name kommt vom Server
  const domainHandle = (document.querySelector('meta[name="xyntal-handle"]') || {}).content || "";
  let handle = domainHandle ? plain(domainHandle) : plain(location.pathname.replace(/^\/+|\/+$/g, ""));
  if (!HANDLE.test(handle) || handle === "u") handle = plain(location.hash.slice(1) || new URLSearchParams(location.search).get("name") || "");
  if (!domainHandle && HANDLE.test(handle) && location.pathname !== `/${encodeURIComponent(handle)}`) history.replaceState(null, "", `/${encodeURIComponent(handle)}`);

  // Vor jedem Neurendern die Profil-Designs lösen (Beobachter, laufender Effekt), card-cosmetics.js
  const clearCosmetics = () => window.XyntalCardCosmetics?.clear(root);
  const page = (html) => { clearCosmetics(); document.body.classList.remove("admin-profile"); root.innerHTML = html; };
  root.addEventListener("click", (e) => { if (e.target.closest("[data-reload]")) location.reload(); });
  // Angemeldete sind schon dabei: statt Warteliste zu den Projekten
  let member = false, me = null, staleSession = false;
  let currentCard = null; // für die Klick-Statistik (trackEvent)
  // Gültiges Token mitschicken, damit die Datenbank weiß, wer fragt („Nachricht schreiben“, eigene Seite erkennen)
  const readMe = () => {
    try {
      const ses = JSON.parse(localStorage.getItem("sb-db-auth-token") || "null");
      if (ses?.access_token && (!ses.expires_at || ses.expires_at * 1000 > Date.now() + 30000)) return { id: ses.user?.id, token: ses.access_token };
      return ses && ses.refresh_token ? "stale" : null;
    } catch { return null; }
  };
  try { member = !!localStorage.getItem("sb-db-auth-token"); } catch { /* privat */ }
  { const r = readMe(); if (r === "stale") staleSession = true; else me = r; }
  const UUID = /^[0-9a-f-]{36}$/;
  const ctas = (primary) => `<div class="profile-actions">${primary}${member
    ? `<a class="btn btn-glass" href="/mitglieder">${esc(t("Mitglieder entdecken"))}</a>`
    : `<a class="btn btn-glass" href="/login#registrieren">${esc(t("Konto anlegen"))}</a>`}</div>`;
  const freeLink = (h) => `/?handle=${encodeURIComponent(h)}#karte`;

  let shown = null;
  function renderCard(c) {
    currentCard = c;
    shown = c;
    // Live übersetzt in die Sprache des Besuchers (KI, zwischengespeichert); Original per Knopf
    const K0 = window.XyntalProfileKit;
    trNow = trOriginal ? null : trMapFor(c.handle);
    if (trNow && K0 && K0.translateCard) c = K0.translateCard(c, trNow);
    const name = c.name || "?";
    const own = !!(me && c.user_id && c.user_id === me.id);
    const admin = c.is_admin === true;
    document.title = `${name} · xyntal.com/${c.handle}`;
    // Einladungsprogramm: Wer über diesen Link kommt und ein Konto anlegt, löst die Einladung ein (account-menu.js)
    if (!own && HANDLE.test(c.handle || "")) {
      try { localStorage.setItem("xyntal-ref-handle", JSON.stringify({ handle: c.handle, at: Date.now() })); } catch { /* geht auch ohne */ }
    }
    const primary = !member
      ? `<a class="btn btn-primary" href="/#karte">${esc(t("Bau deine eigene Karte"))}</a>`
      : own
        ? `<a class="btn btn-primary" href="/meine-karte">${esc(t("Meine Karte bearbeiten"))}</a>`
        : UUID.test(c.user_id || "")
          ? `<a class="btn btn-primary" href="/nachrichten?an=${encodeURIComponent(c.user_id)}">${esc(t("Nachricht schreiben"))}</a>`
          : "";
    if (kitPage(c)) return renderKit(c, primary);
    if (customPage(c)) return renderCustom(c, primary);
    page(`
      <div class="pf pf--links">
        <aside class="pf-side">
          <div class="bp-stage${admin ? " pf-admin-stage" : ""}">${window.XyntalCardHtml(c, { t, heading: "h1", avatarAttrs: "data-pub-avatar" })}</div>
          <div class="pf-actions">
            ${primary}
            ${own ? `<a class="btn btn-glass" href="#baukasten" data-edit-kit>${esc(t("Seite gestalten"))}</a><a class="text-link pf-free" href="#frei" data-edit-page>${esc(t("oder frei gestalten, ohne Raster"))}</a>` : ""}
            ${!member && !own ? `<p class="pf-invited">${esc(t("Du wurdest eingeladen: Mit einem Konto bekommst du 7 Tage Plus gratis – und die Person, die dich eingeladen hat, auch."))} <a class="text-link" href="/login#registrieren">${esc(t("Konto anlegen"))}</a></p>` : ""}
            ${own ? `<div class="pf-share"><button class="btn btn-glass" type="button" data-copy-link>${esc(t(navigator.share ? "Teilen" : "Link kopieren"))}</button>${storyButton()}</div>`
              : `<button class="btn btn-glass" type="button" data-copy-link>${esc(t(navigator.share ? "Profil teilen" : "Link kopieren"))}</button>`}
            ${own ? "" : reportLink(c)}
            ${own ? viewsHtml(c) : ""}
            <p class="pf-copied" role="status" data-copy-status></p>
          </div>
          ${linksHtml(c)}
        </aside>
        <div class="pf-main">
          ${eggHtml(c)}
          ${profileHtml(c)}
          ${me && UUID.test(c.user_id || "") && !own && window.XyntalApp ? `<section class="xm xm-public" aria-label="${esc(t("Eure Passung"))}" data-match hidden></section>` : ""}
          ${member ? "" : `<div class="pf-join"><p>${esc(t("Auf Xyntal finden Entwickler, Designer und Gründer die richtigen Leute für ihre Idee."))}</p><a class="btn btn-glass btn-sm" href="/login#registrieren">${esc(t("Konto anlegen"))}</a></div>`}
        </div>
      </div>`);
    // Admins bekommen eine eigene, exklusive Profilseite (Aussehen: u.html, Abschnitt „Admin-Profil“)
    document.body.classList.toggle("admin-profile", admin);
    if (admin) adminTilt();
    else linkGlow();
    if (own) setupStory(c);
  }
  // Freier Editor: öffnet sich direkt auf der eigenen Seite (xyntal.com/name#frei) und ersetzt sie, bis „Fertig“ gedrückt wird
  const loadAsset = (tag, attr, url) => new Promise((ok, fail) => { const el = document.createElement(tag); if (tag === "link") el.rel = "stylesheet"; el[attr] = url; el.onload = ok; el.onerror = fail; document.head.append(el); });
  let editing = false;
  // Aussehen der Seite und Warteliste anwenden (nicht im Editor)
  function applyLook(c) {
    const own = !!(me && c.user_id && c.user_id === me.id);
    // card: Profilseiten-Designs (Aurum, Atelier, Horizon) bauen die Seite aus den echten Angaben (card-look-pages.js)
    if (window.XyntalLook) window.XyntalLook.apply(root, c.look || {}, { visitor: !own, card: c });
    if (window.XyntalCardWaitlist) window.XyntalCardWaitlist.render(root, c, c.look || {}, { own });
    applyCosmetics(c);
    if (!own) fxToggle(c);
  }
  // Besucher fremder Seiten mit Overlay: kleiner Schalter „Effekte aus/an“ in der Aktionsleiste.
  // Die Wahl gilt für alle Profile (localStorage, card-look.js).
  function fxToggle(c) {
    const L = window.XyntalLook, bar = root.querySelector(".pf-actions");
    if (!L || !L.hasOverlay || !bar || !L.hasOverlay((c.look || {}).overlay)) return;
    const off = L.effectsOff();
    bar.querySelector("[data-lk-fx]")?.remove();
    bar.insertAdjacentHTML("beforeend", `<button class="pf-fx-toggle" type="button" data-lk-fx aria-pressed="${off}">${esc(t(off ? "Effekte an" : "Effekte aus"))}</button>`);
  }
  root.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-lk-fx]"), L = window.XyntalLook;
    if (!btn || !L || !shown || editing) return;
    L.setEffectsOff(!L.effectsOff());
    L.setOverlay(root, shown.look || {}, { visitor: true });
    fxToggle(shown);
    root.querySelector("[data-lk-fx]")?.focus();
  });
  // Profil-Designs (Rahmen, Avatar-Deko, Namensschild, Banner, Farbthema, Effekt): Seite = publicPage,
  // Profil-Kopf = profile, Karte über ihre eigenen Haken (xcard.js). Ohne Designs lädt nichts nach.
  function applyCosmetics(c) {
    const C = window.XyntalCardCosmetics;
    if (!C || !C.has(c.look)) return;
    root.querySelector(".pf")?.setAttribute("data-cx", "publicPage");
    root.querySelector(".pf-head")?.setAttribute("data-cx", "profile");
    C.apply(root, c.look, { key: c.handle });
  }
  // Verlassen: Ebenen lösen; aus dem Zurück-Cache wieder anzeigen (Effekt dann ruhig)
  // Overlay der Seite (card-look.js) ebenso
  const clearOverlay = () => window.XyntalLook?.clearOverlay?.(root);
  window.addEventListener("pagehide", () => { clearCosmetics(); clearOverlay(); });
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted || !shown || editing) return;
    applyCosmetics(shown);
    window.XyntalLook?.setOverlay?.(root, shown.look || {}, { visitor: !(me && shown.user_id === me.id) });
  });
  async function startEditor() {
    if (window.XyntalLook) window.XyntalLook.stopCursor();
    if (editing) return;
    clearCosmetics();
    clearOverlay();
    delete root.dataset.lookLayout;
    window.XyntalLookPages?.unmount(root);
    editing = true;
    try {
      const css = loadAsset("link", "href", "/page-canvas.css?v=26"), css2 = loadAsset("link", "href", "/page-editor.css?v=18-fx1");
      if (!window.supabase) await loadAsset("script", "src", "/vendor/supabase.js?v=31");
      await Promise.all([css, css2]);
      await loadAsset("script", "src", "/page-editor.js?v=29");
      document.body.classList.remove("admin-profile");
      window.XyntalPageEditor.open(root, { card: shown, blocks: blockMap(shown), after: (host) => afterBlocks(host, shown), cardInfo: shown });
    } catch { editing = false; location.assign(location.pathname); }
  }
  // Editoren nur für die eigene Seite
  const ownShown = () => !!(me && shown && shown.user_id && shown.user_id === me.id);
  root.addEventListener("click", (e) => { if (e.target.closest("[data-edit-page]") && ownShown()) { e.preventDefault(); history.replaceState(null, "", "#frei"); startEditor(); } });
  // Baukasten (Seite Version 2, profile-kit.js): Abschnitte untereinander, Theme, eigenes CSS, Widgets.
  // Die Plattform-Leiste (Teilen, Melden, Aufrufe, Gestalten) liegt immer außerhalb der gestalteten Fläche.
  const kitPage = (c) => !!(window.XyntalProfileKit && window.XyntalProfileKit.isKit(c.page));
  const PEN = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
  function kitCtx(c, primary) {
    const own = !!(me && c.user_id && c.user_id === me.id);
    const contact = !me ? "/login" : !own && UUID.test(c.user_id || "") ? `/nachrichten?an=${c.user_id}` : "/nachrichten";
    return {
      card: c, t, base: SUPA, editing: false, primary, contact,
      live: () => pageData(c), onApply: (id, message) => applyTo(c, id, message), onGoal: (goal) => trackGoal(c, goal),
      cardHtml: () => `<div class="bp-stage">${window.XyntalCardHtml(c, { t, heading: "h2", avatarAttrs: "data-pub-avatar" })}</div>`,
      factsHtml: () => factsHtml(c),
      linksHtml: () => linksHtml(c),
      media: (p) => (window.XyntalPageCanvas ? window.XyntalPageCanvas.mediaUrl(SUPA, p) : ""),
      canvasOpts: { links: Array.isArray(c.links) ? c.links : [], base: SUPA, t, views: c.views, contact, block: (kind) => blockMap(c)[kind] || "" },
    };
  }
  function renderKit(c, primary) {
    const K = window.XyntalProfileKit, own = !!(me && c.user_id && c.user_id === me.id);
    // Zweisprachige Seite: Besucher mit Englisch sehen die englische Fassung (Abschnitte, Profiltexte, Link-Namen)
    const lang = window.XyntalI18n ? window.XyntalI18n.get() : "de", raw = K.normalize(c.page);
    if (K.localizeCard) c = K.localizeCard(c, raw, lang);
    const loc = K.localize ? K.localize(raw, lang) : raw;
    const pg = trNow && K.translatePage ? K.translatePage(loc, trNow) : loc, ctx = kitCtx(c, primary);
    // Zeigt der Kopfbereich schon den Kontakt-Knopf, steht er nicht noch einmal in der Leiste
    const heroCta = pg.sections.some((s) => s.type === "hero" && !s.hidden && s.props.cta);
    page(`
      <div class="pf pf--kit">
        ${K.html(pg, ctx)}
        <div class="pf-actions pf-actions--kit">
          ${heroCta ? "" : primary}
          ${own ? `<a class="btn btn-glass" href="#baukasten" data-edit-kit>${PEN}${esc(t("Gestalten"))}</a>` : ""}
          <button class="btn btn-glass" type="button" data-copy-link>${esc(t(navigator.share ? "Teilen" : "Link kopieren"))}</button>
          ${own ? storyButton() : ""}
          ${own ? viewsHtml(c) : reportLink(c, true)}
          <p class="pf-copied" role="status" data-copy-status></p>
        </div>
        ${me && UUID.test(c.user_id || "") && !own && window.XyntalApp ? `<section class="xm xm-public" aria-label="${esc(t("Eure Passung"))}" data-match hidden></section>` : ""}
        ${!member && !own ? `<p class="pf-invited">${esc(t("Du wurdest eingeladen: Mit einem Konto bekommst du 7 Tage Plus gratis – und die Person, die dich eingeladen hat, auch."))} <a class="text-link" href="/login#registrieren">${esc(t("Konto anlegen"))}</a></p>` : ""}
      </div>`);
    K.mount(root, pg, ctx);
    afterBlocks(root, c);
    if (own) setupStory(c);
  }
  async function startKit() {
    if (window.XyntalLook) window.XyntalLook.stopCursor();
    if (editing) return;
    clearCosmetics();
    clearOverlay();
    delete root.dataset.lookLayout;
    window.XyntalLookPages?.unmount(root);
    editing = true;
    try {
      const css = loadAsset("link", "href", "/profile-builder.css?v=8");
      if (!window.supabase) await loadAsset("script", "src", "/vendor/supabase.js?v=31");
      await css;
      // Elemente der freien Fläche und fertige Designs; ohne sie läuft der Baukasten wie bisher
      await Promise.all([loadAsset("script", "src", "/profile-free.js?v=2"), loadAsset("script", "src", "/profile-designs.js?v=4"), loadAsset("script", "src", "/profile-ai.js?v=4")]).catch(() => {});
      await loadAsset("script", "src", "/profile-builder.js?v=14");
      document.body.classList.remove("admin-profile");
      // refreshCard: nach Profiltexten der KI (save_my_profile_texts) die Karte neu holen, Aussehen und Extras bleiben
      const refreshCard = async () => {
        const res = await fetch(`${SUPA}/rest/v1/rpc/get_public_card`, { method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${me ? me.token : KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_handle: handle }) });
        const fresh = res.ok ? await res.json() : null;
        if (fresh && fresh.name) Object.assign(shown, fresh, { extras: shown.extras, look: shown.look, badges: shown.badges });
      };
      window.XyntalProfileBuilder.open(root, { card: shown, ctx: (primary, o) => kitCtx(o && o.lang === "en" && window.XyntalProfileKit.localizeCard ? window.XyntalProfileKit.localizeCard(shown, o.page, "en") : shown, primary), after: (host) => afterBlocks(host, shown), refreshCard });
    } catch { editing = false; location.assign(location.pathname); }
  }
  root.addEventListener("click", (e) => { if (e.target.closest("[data-edit-kit]") && ownShown()) { e.preventDefault(); history.replaceState(null, "", "#baukasten"); startKit(); } });
  // Freie Seite (Editor): nur wenn die Person Elemente platziert hat, sonst bleibt die Standardseite
  const customPage = (c) => !!(window.XyntalPageCanvas && c.page && Array.isArray(c.page.items) && window.XyntalPageCanvas.normalize(c.page).items.length);
  function renderCustom(c, primary) {
    const own = !!(me && c.user_id && c.user_id === me.id);
    const blocks = blockMap(c);
    // In der freien Ansicht kurze Beschriftung („Karte bearbeiten“ statt „Meine Karte bearbeiten“)
    primary = primary.replace(esc(t("Meine Karte bearbeiten")), esc(t("Karte bearbeiten")));
    // Kontakt-Element: angemeldet direkt in die Nachrichten, sonst zur Anmeldung
    const contact = !me ? "/login" : !own && UUID.test(c.user_id || "") ? `/nachrichten?an=${c.user_id}` : "/nachrichten";
    page(`
      <div class="pf pf--custom">
        ${window.XyntalPageCanvas.html(c.page, { links: Array.isArray(c.links) ? c.links : [], base: SUPA, t, views: c.views, contact, block: (kind) => blocks[kind] || "" })}
        <div class="pf-actions">
          ${primary}
          ${own ? `<a class="btn btn-glass" href="#baukasten" data-edit-kit>${PEN}${esc(t("Gestalten"))}</a>` : ""}
          <button class="btn btn-glass" type="button" data-copy-link><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>${esc(t(navigator.share ? "Teilen" : "Link kopieren"))}</button>
          ${own ? storyButton() : ""}
          ${own ? viewsHtml(c) : reportLink(c, true)}
          <p class="pf-copied" role="status" data-copy-status></p>
        </div>
        ${!member && !own ? `<p class="pf-invited">${esc(t("Du wurdest eingeladen: Mit einem Konto bekommst du 7 Tage Plus gratis – und die Person, die dich eingeladen hat, auch."))} <a class="text-link" href="/login#registrieren">${esc(t("Konto anlegen"))}</a></p>` : ""}
      </div>`);
    document.body.classList.remove("admin-profile");
    window.XyntalPageCanvas.mount(root);
    afterBlocks(root, c);
    if (own) setupStory(c);
  }
  // Story-Bild für Instagram (card-story.js): nur auf der eigenen Seite, neben „Teilen“.
  // Das Bild wird gleich nach dem Laden vorbereitet, damit das Teilen-Menü beim Tippen sofort aufgeht.
  const STORY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M10.5 18h3"/></svg>';
  const storyButton = () => (window.XyntalCardStory ? `<button class="btn btn-glass" type="button" data-story-share>${STORY_ICON}<span data-story-label>${esc(t("Für Instagram-Story"))}</span></button>` : "");
  const AVATAR_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|gif|webp|mp4|webm)$/;
  // Profilbild für den Canvas: Bild über die Speicher-API, Video über eine signierte URL
  async function storyAvatar(path) {
    if (!AVATAR_PATH.test(path || "")) return null;
    const auth = { apikey: KEY, Authorization: `Bearer ${KEY}` };
    if (!/\.(mp4|webm)$/.test(path)) return { url: `${SUPA}/storage/v1/object/authenticated/avatars/${path}`, headers: auth };
    const res = await fetch(`${SUPA}/storage/v1/object/sign/avatars/${path}`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 600 }) });
    const body = res.ok ? await res.json() : null;
    return body && typeof body.signedURL === "string" ? { url: `${SUPA}/storage/v1${body.signedURL}`, video: true } : null;
  }
  async function storyBanner(path) {
    const B = window.XyntalBanners;
    if (!B || !B.validPath(path)) return null;
    const url = await B.fileUrl(path, null, { supabaseUrl: SUPA, supabaseKey: KEY }, 600);
    return url ? { url, video: B.isVideo(path) } : null;
  }
  function setupStory(c) {
    const button = root.querySelector("[data-story-share]");
    if (!button || !window.XyntalCardStory) return;
    const story = window.XyntalCardStory.attach(button, {
      status: root.querySelector("[data-copy-status]"),
      input: async () => {
        const [avatar, banner] = await Promise.all([
          storyAvatar(c.profile && c.profile.avatar_path).catch(() => null),
          storyBanner(c.banner_path).catch(() => null),
        ]);
        return { card: c, avatar, banner };
      },
    });
    (window.requestIdleCallback || ((fn) => setTimeout(fn, 600)))(() => story.prepare(), { timeout: 2000 });
  }
  // Seite melden (nur fremde Seiten): öffnet das Meldeformular der Community-Richtlinien mit dieser Adresse
  function reportLink(c, icon) {
    const href = `/community-richtlinien?melden=${encodeURIComponent(c.handle)}#melden`;
    if (!icon) return `<a class="pf-report-link" href="${href}" rel="nofollow">${esc(t("Profil melden"))}</a>`;
    return `<a class="btn btn-glass pf-report" href="${href}" rel="nofollow" title="${esc(t("Seite melden"))}">${icon ? '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22V4"/><path d="M4 4h13l-2 4 2 4H4"/></svg>' : ""}${esc(t("Melden"))}</a>`;
  }
  // Aufrufe der eigenen Seite: sieht nur, wem die Seite gehört (gezählt wird für alle öffentlichen Karten, track_page_view)
  const viewsHtml = (c) => `<p class="pf-views" title="${esc(t("Nur du siehst diese Zahl. Deine eigenen Aufrufe zählen nicht."))}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg><b data-no-i18n>${esc((Number(c.views) || 0).toLocaleString("de-DE"))}</b> ${esc(t("Aufrufe"))}</p>`;
  // Statistik ohne Cookies (RPC track_card_event): nur die Domain der Herkunft, die Geräteklasse und das
  // Land, geschätzt aus der Zeitzone des Browsers. Keine IP, keine Kennung, nichts wird gespeichert.
  const TZ_COUNTRY = {
    "Europe/Berlin": "DE", "Europe/Busingen": "DE", "Europe/Vienna": "AT", "Europe/Zurich": "CH", "Europe/Vaduz": "LI", "Europe/Luxembourg": "LU",
    "Europe/Amsterdam": "NL", "Europe/Brussels": "BE", "Europe/Paris": "FR", "Europe/Madrid": "ES", "Atlantic/Canary": "ES", "Europe/Lisbon": "PT",
    "Europe/Rome": "IT", "Europe/London": "GB", "Europe/Dublin": "IE", "Europe/Copenhagen": "DK", "Europe/Oslo": "NO", "Europe/Stockholm": "SE",
    "Europe/Helsinki": "FI", "Europe/Warsaw": "PL", "Europe/Prague": "CZ", "Europe/Bratislava": "SK", "Europe/Budapest": "HU", "Europe/Ljubljana": "SI",
    "Europe/Zagreb": "HR", "Europe/Belgrade": "RS", "Europe/Bucharest": "RO", "Europe/Sofia": "BG", "Europe/Athens": "GR", "Europe/Istanbul": "TR",
    "Europe/Kiev": "UA", "Europe/Kyiv": "UA", "Europe/Vilnius": "LT", "Europe/Riga": "LV", "Europe/Tallinn": "EE", "Europe/Moscow": "RU",
    "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Phoenix": "US", "America/Los_Angeles": "US",
    "America/Anchorage": "US", "Pacific/Honolulu": "US", "America/Toronto": "CA", "America/Vancouver": "CA", "America/Mexico_City": "MX",
    "America/Sao_Paulo": "BR", "America/Argentina/Buenos_Aires": "AR", "America/Bogota": "CO", "America/Santiago": "CL", "America/Lima": "PE",
    "Asia/Tokyo": "JP", "Asia/Seoul": "KR", "Asia/Shanghai": "CN", "Asia/Hong_Kong": "HK", "Asia/Singapore": "SG", "Asia/Kolkata": "IN",
    "Asia/Calcutta": "IN", "Asia/Dubai": "AE", "Asia/Jerusalem": "IL", "Asia/Bangkok": "TH", "Asia/Jakarta": "ID", "Asia/Manila": "PH",
    "Australia/Sydney": "AU", "Australia/Melbourne": "AU", "Australia/Perth": "AU", "Pacific/Auckland": "NZ", "Africa/Johannesburg": "ZA",
    "Africa/Lagos": "NG", "Africa/Cairo": "EG", "Africa/Nairobi": "KE",
  };
  function visitInfo() {
    let ref = "", country = "", device = "desktop";
    try { if (document.referrer) ref = new URL(document.referrer).hostname; } catch { /* keine Herkunft */ }
    try { country = TZ_COUNTRY[Intl.DateTimeFormat().resolvedOptions().timeZone] || ""; } catch { /* kein Land */ }
    const ua = navigator.userAgent || "";
    if (/iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) device = "tablet";
    else if (/Mobi|iPhone|Android/i.test(ua)) device = "mobil";
    return { p_ref: ref, p_device: device, p_country: country };
  }
  function trackEvent(c, kind, linkId) {
    try {
      fetch(`${SUPA}/rest/v1/rpc/track_card_event`, { method: "POST", keepalive: true,
        headers: { apikey: KEY, Authorization: `Bearer ${me ? me.token : KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_handle: c.handle, p_kind: kind, p_link: linkId || null, ...visitInfo() }) }).catch(() => {});
    } catch { /* Zählen ist optional */ }
  }
  // Ziele im Funnel der Statistik (track_card_goal): Anfrage gestartet, Bewerbung abgeschickt. Nie die eigene Seite.
  function trackGoal(c, goal) {
    try {
      if (me && c.user_id === me.id) return;
      fetch(`${SUPA}/rest/v1/rpc/track_card_goal`, { method: "POST", keepalive: true,
        headers: { apikey: KEY, Authorization: `Bearer ${me ? me.token : KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_handle: c.handle, p_goal: goal }) }).catch(() => {});
    } catch { /* Zählen ist optional */ }
  }
  // Echte Arbeit aus der Xyntal-App für die Abschnitte venture, proof und updates (GET /public/page/:handle, ohne Konto)
  const APP_API = (window.XYNTAL_CONFIG || {}).appApiUrl || "https://api.xyntal.de";
  const liveData = new Map();
  // Live-Übersetzung der Seite (App-Server, server/src/site/pageTranslate.ts): { Originaltext: Übersetzung }
  const trMaps = new Map();
  let trNow = null, trOriginal = false;
  const trLang = () => (window.XyntalI18n ? window.XyntalI18n.get() : "de");
  function translationFor(handle) {
    const key = `${handle}:${trLang()}`;
    let e = trMaps.get(key);
    if (!e) {
      e = { map: null };
      e.p = fetch(`${APP_API}/public/page/${encodeURIComponent(handle)}/translation?lang=${trLang()}`, { headers: { accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { const m = j && j.data && j.data.texts; e.map = m && typeof m === "object" && !Array.isArray(m) ? m : {}; })
        .catch(() => { e.map = {}; });
      trMaps.set(key, e);
    }
    return e;
  }
  function trMapFor(handle) {
    const e = trMaps.get(`${handle}:${trLang()}`);
    return e && e.map && Object.keys(e.map).length ? e.map : null;
  }
  function trNote() {
    const host = root.querySelector(".pf");
    if (!host || (!trNow && !trOriginal) || host.querySelector("[data-tr-toggle]")) return;
    host.insertAdjacentHTML("beforeend", `<p class="pf-tr">${esc(t("Automatisch übersetzt"))} · <button type="button" class="text-link" data-tr-toggle>${esc(t(trOriginal ? "Übersetzung anzeigen" : "Original anzeigen"))}</button></p>`);
    host.querySelector("[data-tr-toggle]").addEventListener("click", () => { trOriginal = !trOriginal; load(); });
  }
  function pageData(c) {
    if (!liveData.has(c.handle)) {
      liveData.set(c.handle, fetch(`${APP_API}/public/page/${encodeURIComponent(c.handle)}`, { headers: { accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : null)).then((j) => (j && j.data) || null).catch(() => null));
    }
    return liveData.get(c.handle);
  }
  // Bewerbung auf eine Rolle: landet als Beitrittsanfrage im Workspace (POST /openings/:id/apply, App-Sitzung nötig)
  async function applyTo(c, openingId, message) {
    if (!me) {
      location.href = /^[a-z-]{2,30}$/.test(c.handle) ? `/login?next=${c.handle}` : "/login";
      throw new Error(t("Bitte melde dich zuerst an."));
    }
    if (c.user_id === me.id) throw new Error(t("Das ist deine eigene Rolle."));
    await window.XyntalApp.api("POST", `/openings/${encodeURIComponent(openingId)}/apply`, { message });
    trackGoal(c, "apply");
  }
  // Aufruf zählen: einmal je Sitzung und Seite, nie die eigene (prüft auch die Datenbank)
  function countView(c) {
    try {
      const key = `xyntal-view-${c.handle}`;
      if ((me && c.user_id === me.id) || sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
      trackEvent(c, "view");
    } catch { /* Zählen ist optional */ }
  }
  // Bausteine der Profilseite als HTML (leer, wenn es nichts anzuzeigen gibt) – im freien Layout einzeln platzierbar
  function blockMap(c) {
    const p = c.profile || {}, text = (s) => (s && String(s).trim() ? String(s).trim() : "");
    const about = text(p.about), offer = text(p.offer), seek = text(p.seek), headline = p.headline || c.pitch || "";
    const skills = Array.isArray(c.skills) ? c.skills.filter((s) => text(s)) : [];
    const tile = (cls, title, body) => `<section class="pf-tile ${cls}"><h2>${esc(t(title))}</h2><p data-no-i18n>${esc(body)}</p></section>`;
    return {
      card: `<div class="bp-stage">${window.XyntalCardHtml(c, { t, heading: "h1", avatarAttrs: "data-pub-avatar" })}</div>`,
      head: `<header class="pf-head"><p class="pf-address"><span data-no-i18n>xyntal.com/${esc(c.handle)}</span></p>${headline ? `<p class="pf-headline" data-no-i18n>${esc(headline)}</p>` : ""}${factsHtml(c)}</header>`,
      about: about ? `<section class="pf-section"><h2>${esc(t("Über mich"))}</h2><p class="pf-prose" data-no-i18n>${esc(about)}</p></section>` : "",
      offer: offer ? tile("pf-tile-offer", "Ich biete", offer) : "",
      seek: seek ? tile("pf-tile-seek", "Ich suche", seek) : "",
      skills: skills.length ? `<section class="pf-section"><h2>${esc(t("Skills"))}</h2><ul class="pf-chips" data-no-i18n>${skills.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : "",
    };
  }
  // Karte und Profilbild brauchen nach dem Einfügen ihre Effekte bzw. das Bild
  function afterBlocks(host, c) {
    window.XyntalCardHtml.hydrate?.(host);
    if (c.profile) loadAvatar(c.profile.avatar_path);
  }
  // Normale Profile: Links leuchten beim Überfahren in der Kartenfarbe der Person, das Licht folgt dem Mauszeiger
  function linkGlow() {
    const side = root.querySelector(".pf-side"), card = side && side.querySelector(".my-card");
    if (!side || !card) return;
    const accent = card.style.getPropertyValue("--t1").trim();
    if (accent) side.style.setProperty("--lp-accent", accent);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    side.addEventListener("pointermove", (e) => {
      const a = e.target.closest && e.target.closest(".lp-link");
      if (!a) return;
      const r = a.getBoundingClientRect();
      a.style.setProperty("--mx", `${Math.round(e.clientX - r.left)}px`);
      a.style.setProperty("--my", `${Math.round(e.clientY - r.top)}px`);
    });
  }
  root.addEventListener("click", async (e) => {
    if (!e.target.closest("[data-copy-link]")) return;
    const status = root.querySelector("[data-copy-status]");
    const url = location.origin + location.pathname;
    if (navigator.share) {
      try { await navigator.share({ title: document.title, url }); return; }
      catch (err) { if (err && err.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); status.textContent = t("Link kopiert."); }
    catch { status.textContent = location.host + location.pathname; }
  });

  // Nur beim ersten User: das Ei (Last Egg Standing) mit seiner Bio in einer Sprechblase
  function eggHtml(c) {
    if (!window.XyntalCardHtml.isFirstUser || !window.XyntalCardHtml.isFirstUser(c)) return "";
    const p = c.profile || {};
    const bio = String(p.about || p.headline || c.pitch || "").trim();
    return `<figure class="pf-egg">
        <span class="pf-egg-figure"><img src="/badges/egg-stand.png" alt="" width="115" height="180" decoding="async"></span>
        <figcaption class="pf-egg-bubble">${bio ? `<span data-no-i18n>${esc(bio)}</span>` : `<span>…</span>`}</figcaption>
      </figure>
      <section class="pf-award" aria-label="Auszeichnung" data-no-i18n>
        <span class="pf-award-trophy"><span class="pf-award-float"><img src="/badges/golden-egg-award.webp" alt="Goldenes Ei als Pokal: Golden Goose Egg Award" width="85" height="180" decoding="async"><i class="pf-award-shine" aria-hidden="true"></i></span></span>
        <div>
          <p class="pf-award-kicker">Auszeichnung</p>
          <h2>Golden Goose Egg Award</h2>
          <p>Verliehen an Maxim, den ersten User von Xyntal und einzigen Träger von Last Egg Standing.</p>
        </div>
      </section>`;
  }

  // Admin-Profil: Siegel (Xyntal-Zeichen mit langsam drehendem Schriftring) und Kennzeichen des Teams
  const ADMIN_LOGO = `<svg class="pf-admin-logo" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="pfa-a" x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5FB3A9"/><stop offset="1" stop-color="#8CCFC6"/></linearGradient><linearGradient id="pfa-b" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#EDE8DD"/><stop offset="1" stop-color="#D9D2C2"/></linearGradient><mask id="pfa-g" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#fff"/><path d="M3 21Q8.59 8.59 21 3" fill="none" stroke="#000" stroke-width="7.4" stroke-linecap="round"/></mask></defs><path d="M3 3Q15.41 8.59 21 21" fill="none" stroke="url(#pfa-b)" stroke-width="4.6" stroke-linecap="round" mask="url(#pfa-g)"/><path d="M3 21Q8.59 8.59 21 3" fill="none" stroke="url(#pfa-a)" stroke-width="4.6" stroke-linecap="round"/></svg>`;
  function adminHtml(c) {
    const first = String(c.name || "").trim().split(/\s+/)[0] || "";
    const ring = `${t("Team Xyntal")} · ${t("Offizielles Konto")} · ${t("Verifiziert")} · `.toUpperCase();
    const spec = (k, v) => `<div><dt>${esc(t(k))}</dt><dd>${esc(t(v))}</dd></div>`;
    return `<section class="pf-admin" aria-label="${esc(t("Team Xyntal"))}">
        <div class="pf-admin-top">
          <span class="pf-admin-seal" aria-hidden="true">
            <svg class="pf-admin-ring" viewBox="0 0 120 120"><defs><path id="pfa-circle" d="M60 60m-47 0a47 47 0 1 1 94 0a47 47 0 1 1 -94 0"/></defs><text><textPath href="#pfa-circle" textLength="292" lengthAdjust="spacing">${esc(ring)}</textPath></text></svg>
            ${ADMIN_LOGO}
          </span>
          <div class="pf-admin-body">
            <p class="pf-admin-kicker"><i aria-hidden="true"></i>${esc(t("Team Xyntal"))}</p>
            <h2>${esc(t("Admin von Xyntal"))}</h2>
            <p><span data-no-i18n>${esc(first)}</span> ${esc(t("gehört zum Team hinter Xyntal und kümmert sich um Community, Mitglieder und Sicherheit. Nachrichten von diesem Konto sind offiziell."))}</p>
          </div>
        </div>
        <dl class="pf-admin-specs">
          ${spec("Rolle", "Admin")}
          ${spec("Status", "Verifiziert")}
          ${spec("Zuständig", "Community & Sicherheit")}
        </dl>
      </section>`;
  }
  // Admin-Karte neigt sich zum Mauszeiger, ein Lichtreflex folgt ihm (nicht bei Touch oder reduzierter Bewegung)
  function adminTilt() {
    const stage = root.querySelector(".pf-admin-stage");
    const card = stage && stage.querySelector(".my-card");
    if (!card || !matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    stage.addEventListener("pointermove", (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = card.getBoundingClientRect();
        const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
        card.style.setProperty("--pfa-rx", `${((0.5 - y) * 10).toFixed(2)}deg`);
        card.style.setProperty("--pfa-ry", `${((x - 0.5) * 12).toFixed(2)}deg`);
        card.style.setProperty("--pfa-mx", `${(x * 100).toFixed(1)}%`);
        card.style.setProperty("--pfa-my", `${(y * 100).toFixed(1)}%`);
        card.classList.add("is-tilting");
      });
    });
    stage.addEventListener("pointerleave", () => { cancelAnimationFrame(frame); card.classList.remove("is-tilting"); ["--pfa-rx", "--pfa-ry"].forEach((v) => card.style.removeProperty(v)); });
  }

  // Profilinfos aus dem Konto (nur wenn die Person ihr Profil öffentlich gemacht hat)
  const safeUrl = (u) => (/^https?:\/\/[^\s]+$/i.test(u || "") ? u : "");
  // Link-Seite: frei gewählte Links der Person; ohne eigene Links die festen Angaben aus Karte und Profil
  // Gleiche Adresse trotz www, Schrägstrich am Ende oder Groß-/Kleinschreibung
  const sameUrl = (a, b) => { const k = (u) => { try { const x = new URL(u); return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}${x.search}`.toLowerCase(); } catch { return u; } }; return k(a) === k(b); };
  const isOwnSite = (u) => { try { return /^(www\.)?xyntal\.(de|com)$/i.test(new URL(u).hostname); } catch { return false; } };
  function linkItems(c) {
    // Eigene Einträge: Links (http/https) und reiner Text, z. B. „Username: xyntal“
    const own = Array.isArray(c.links) ? c.links.filter((l) => l && String(l.url || "").trim() && String(l.title || "").trim()) : [];
    if (own.length) return own;
    const p = c.profile || {};
    return [["LinkedIn", p.linkedin, "linkedin"], ["Instagram", p.instagram, "instagram"], ["Website", p.website, "globe"], ["Website", c.link, "globe"]]
      .map(([title, url, icon]) => ({ title, url: safeUrl(url), icon }))
      // Ein automatischer Link auf xyntal.com selbst führt nur hierher zurück: weglassen
      .filter((l) => !isOwnSite(l.url))
      .filter((l, i, a) => l.url && a.findIndex((x) => sameUrl(x.url, l.url)) === i);
  }
  function linksHtml(c) {
    const items = linkItems(c), I = window.XyntalLinkIcons;
    if (!items.length || !I) return "";
    const idAttr = (l) => (l.id && UUID.test(l.id) ? ` data-link-id="${esc(l.id)}"` : "");
    const COPY = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
    return `<ul class="lp-list" aria-label="${esc(t("Links"))}">${items.map((l) => safeUrl(l.url)
      ? `<li><a class="lp-link" href="${esc(l.url)}"${idAttr(l)} target="_blank" rel="noopener noreferrer nofollow">
        <span class="lp-ico">${I.svg(l.icon)}</span><span class="lp-txt"><b data-no-i18n>${esc(l.title)}</b><small data-no-i18n>${esc(I.hostOf(l.url))}</small></span><i class="lp-arrow" aria-hidden="true">↗</i></a></li>`
      : `<li><button type="button" class="lp-link lp-text"${idAttr(l)} data-copy-text="${esc(l.url)}" aria-label="${esc(l.title)}: ${esc(l.url)} – ${esc(t("kopieren"))}">
        <span class="lp-ico">${I.svg(l.icon)}</span><span class="lp-txt"><b data-no-i18n>${esc(l.title)}</b><small data-no-i18n>${esc(l.url)}</small></span><i class="lp-arrow lp-copy" aria-hidden="true">${COPY}</i><span class="lp-copied" aria-live="polite"></span></button></li>`).join("")}</ul>`;
  }
  // Text-Einträge: Klick kopiert den Text und zeigt kurz „Kopiert“
  root.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copy-text]");
    if (!b) return;
    const note = b.querySelector(".lp-copied, .pc-copied");
    try { await navigator.clipboard.writeText(b.dataset.copyText); note.textContent = t("Kopiert"); }
    catch { note.textContent = t("Zum Kopieren markieren"); }
    b.classList.add("is-copied");
    clearTimeout(b._copyTimer);
    b._copyTimer = setTimeout(() => { b.classList.remove("is-copied"); note.textContent = ""; }, 1600);
  });
  // Klick zählen (Statistik im Profil); darf die Navigation nie aufhalten
  root.addEventListener("click", (e) => {
    const a = e.target.closest("[data-link-id]");
    if (!a || !currentCard) return;
    trackEvent(currentCard, "click", a.dataset.linkId);
  });
  // Steckbrief: die wichtigsten Angaben der Karte auf einen Blick (nur was ausgefüllt ist)
  function factsHtml(c) {
    const hours = Number(c.hours) || 0;
    const facts = [
      ["Rolle", c.role ? t(c.role) : "", true],
      ["Sucht", c.looking ? t(c.looking) : "", true],
      ["Zeit", hours > 0 ? t(`${hours} Std./Woche`) : "", false],
      ["Ort", [c.city, c.mode ? t(c.mode) : ""].filter(Boolean).join(" · "), false],
    ].filter(([, v]) => v);
    if (!facts.length) return "";
    return `<dl class="pf-facts">${facts.map(([k, v, tr]) => `<div><dt>${esc(t(k))}</dt><dd${tr ? "" : " data-no-i18n"}>${esc(v)}</dd></div>`).join("")}</dl>`;
  }
  function profileHtml(c) {
    const p = c.profile || {};
    const text = (s) => (s && String(s).trim() ? String(s).trim() : "");
    const about = text(p.about), offer = text(p.offer), seek = text(p.seek);
    const skills = Array.isArray(c.skills) ? c.skills.filter((s) => text(s)) : [];
    const headline = p.headline || c.pitch || "";
    // Beim ersten User spricht das Ei (Sprechblase) – Adresse, Überschrift und „Über mich“ entfallen dort
    const egg = !!(window.XyntalCardHtml.isFirstUser && window.XyntalCardHtml.isFirstUser(c));
    const tile = (cls, title, body) => `<section class="pf-tile ${cls}"><h2>${esc(t(title))}</h2><p data-no-i18n>${esc(body)}</p></section>`;
    const sections = [
      about && !egg ? `<section class="pf-section"><h2>${esc(t("Über mich"))}</h2><p class="pf-prose" data-no-i18n>${esc(about)}</p></section>` : "",
      offer || seek ? `<div class="pf-duo">${offer ? tile("pf-tile-offer", "Ich biete", offer) : ""}${seek ? tile("pf-tile-seek", "Ich suche", seek) : ""}</div>` : "",
      skills.length ? `<section class="pf-section"><h2>${esc(t("Skills"))}</h2><ul class="pf-chips" data-no-i18n>${skills.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></section>` : "",
    ].join("");
    return `<header class="pf-head">${egg ? "" : `<p class="pf-address"><span data-no-i18n>xyntal.com/${esc(c.handle)}</span>${c.is_admin === true ? `<span class="pf-admin-chip"><i aria-hidden="true"></i>${esc(t("Offizielles Konto"))}</span>` : ""}</p>${headline ? `<p class="pf-headline" data-no-i18n>${esc(headline)}</p>` : ""}`}
        ${factsHtml(c)}</header>
      ${c.is_admin === true ? adminHtml(c) : ""}
      ${sections || `<p class="pf-muted">${esc(t("Lerne die Person hinter der Idee kennen."))}</p>`}`;
  }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } }
  // Eure Passung – vom Matching des App-Servers (wie „Für dich“), nur für Angemeldete.
  // Ist die Person dort nicht sichtbar (privat, blockiert), bleibt der Bereich einfach weg.
  async function loadMatch(websiteId) {
    const box = root.querySelector("[data-match]");
    if (!box) return;
    const X = window.XyntalApp;
    try {
      const { profile } = await X.api("GET", `/users/by-website/${encodeURIComponent(websiteId)}`, undefined, { silent: true });
      const { match } = await X.api("GET", `/matches/people/${encodeURIComponent(profile.id)}`, undefined, { silent: true });
      if (!box.isConnected) return;
      const btn = (attrs, label) => `<button class="btn btn-glass btn-sm" type="button" ${attrs}>${esc(t(label))}</button>`;
      box.innerHTML = `
        <div class="xm-detail">
          <div class="xm-detail-head">
            ${X.scoreRing(match.overall, "xm-lg")}
            <div><p class="xm-kicker">${esc(t("Eure Passung"))}</p><h2><span>${esc(t("Du und"))}</span> <span data-no-i18n>${esc(profile.displayName)}</span></h2></div>
          </div>
          ${match.explanation && match.explanation.summary ? `<p class="xm-summary" data-no-i18n>${esc(match.explanation.summary)}</p>` : ""}
          <details><summary>${esc(t("Wie sich die Passung zusammensetzt"))}</summary><div class="xm-explain">${X.explanationHtml({ ...match, explanation: null })}</div></details>
          ${X.proofsHtml ? X.proofsHtml(profile.skillEvidence) : ""}
          <div class="profile-actions" style="justify-content:flex-start">
            ${btn(`data-match-save aria-pressed="${match.saved}"`, match.saved ? "Gespeichert ✓" : "Speichern")}
            ${match.dismissed ? "" : btn("data-match-dismiss", "Passt nicht")}
            <a class="btn btn-glass btn-sm" href="/fuer-dich?person=${encodeURIComponent(profile.id)}">${esc(t("Alle Vorschläge"))}</a>
          </div>
          <p class="xm-status" role="status" data-match-status></p>
        </div>`;
      box.hidden = false;
      const status = box.querySelector("[data-match-status]");
      box.querySelector("[data-match-save]").addEventListener("click", async (e) => {
        const b = e.currentTarget, on = b.getAttribute("aria-pressed") !== "true";
        try {
          await X.record(profile.id, on ? "saved" : "unsaved");
          b.setAttribute("aria-pressed", String(on));
          b.textContent = t(on ? "Gespeichert ✓" : "Speichern");
        } catch (err) { status.textContent = err.message; }
      });
      box.querySelector("[data-match-dismiss]")?.addEventListener("click", async (e) => {
        const choice = await X.askDismissReason();
        if (!choice) return;
        try {
          await X.record(profile.id, "dismissed", { reason: choice.reason, note: choice.note || null });
          e.target.remove();
          status.textContent = t("Ausgeblendet – diese Person erscheint nicht mehr in deinen Vorschlägen.");
        } catch (err) { status.textContent = err.message; }
      });
    } catch { /* ohne App-Sitzung oder nicht sichtbar: keine Passung */ }
  }
  // Ein Video als Profilbild kommt über eine signierte URL und streamt stumm in Schleife.
  async function loadAvatar(path) {
    if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|gif|webp|mp4|webm)$/.test(path || "")) return;
    try {
      const slot = document.querySelector("[data-pub-avatar]");
      if (!slot) return;
      if (/\.(mp4|webm)$/.test(path)) {
        const res = await fetch(`${SUPA}/storage/v1/object/sign/avatars/${path}`, {
          method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 3600 }),
        });
        if (!res.ok) return;
        const body = await res.json();
        if (!body || typeof body.signedURL !== "string") return;
        slot.innerHTML = `<video src="${esc(`${SUPA}/storage/v1${body.signedURL}`)}" muted loop autoplay playsinline aria-hidden="true"></video>`;
        slot.querySelector("video")?.play().catch(() => {});
        return;
      }
      const res = await fetch(`${SUPA}/storage/v1/object/authenticated/avatars/${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
      if (!res.ok) return;
      const url = URL.createObjectURL(await res.blob());
      slot.innerHTML = `<img src="${url}" alt="">`;
    } catch { /* Initiale bleibt */ }
  }

  async function load() {
    if (!HANDLE.test(handle)) {
      page(`<div class="profile-msg"><h1>${esc(t("Diese Karte gibt es nicht."))}</h1><p>${esc(t("Prüf den Link oder bau dir deine eigene Xyntal-Karte."))}</p>${ctas(`<a class="btn btn-primary" href="/#karte">${esc(t("Bau deine eigene Karte"))}</a>`)}</div>`);
      return;
    }
    try {
      const rpc = (fn) => fetch(`${SUPA}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { apikey: KEY, Authorization: `Bearer ${me ? me.token : KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_handle: handle }),
      });
      // Eigene Angaben (Felder, Socials, eigene Texte; card-extras.js) kommen getrennt – fehlt die Funktion, ohne sie
      const extras = rpc("get_card_extras").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      // Aussehen und Warteliste (card-look.js, card-waitlist.js) – fehlt die Funktion, ohne sie
      const look = rpc("get_card_look").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      // Abzeichen ab Gold als Medaillen auf der Karte (xcard.js) – fehlt die Funktion, ohne sie
      const medals = rpc("get_card_badges").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const tr = HANDLE.test(handle) ? translationFor(handle) : null;
      const res = await rpc("get_public_card");
      if (!res.ok) throw new Error(String(res.status));
      const card = await res.json();
      if (card && card.name) { card.extras = await extras; card.look = await look; card.badges = await medals; }
      // Übersetzung kurz abwarten (zwischengespeichert ist sie sofort da); kommt sie später, wird neu gezeichnet
      if (tr && card && card.name && tr.map === null) {
        await Promise.race([tr.p, new Promise((r) => setTimeout(r, 1500))]);
        if (tr.map === null) tr.p.then(() => { if (!editing && !trOriginal && shown && shown.handle === card.handle && trMapFor(card.handle)) load(); });
      }
      if (card && card.name && !editing) { renderCard(card); trNote(); applyLook(card); countView(card); window.XyntalCardHtml.hydrate?.(root); loadMatch(card.user_id); if (me && window.XyntalBadgeGrant) window.XyntalBadgeGrant.mount(root, card); if (card.profile) loadAvatar(card.profile.avatar_path);
        if (me && card.user_id === me.id) {
          // „Seite gestalten“ (#gestalten, von /profil und /meine-seite) und #baukasten öffnen immer den Baukasten –
          // eine bisherige freie Seite übernimmt er als „Freie Fläche“. Nur #frei öffnet den freien Editor.
          if (location.hash === "#baukasten" || location.hash === "#gestalten") startKit();
          else if (location.hash === "#frei") startEditor();
        }
        return; }
      if (card && card.name && editing) return;
      if (card && card.reserved) {
        document.title = `xyntal.com/${handle} – ${t("reserviert")}`;
        return page(`<div class="profile-msg"><h1><b>xyntal.com/${esc(handle)}</b><br>${esc(t("ist reserviert."))}</h1><p>${esc(t("Dieses Profil ist noch nicht öffentlich freigegeben. Es kann schon jetzt im eigenen Konto veröffentlicht werden."))}</p>${ctas(`<a class="btn btn-primary" href="/#karte">${esc(t("Eigenen Link sichern"))}</a>`)}</div>`);
      }
      if ([handle, handle.replace(/[äöü]/g, (c) => ({ ä: "a", ö: "o", ü: "u" })[c]), handle.replace(/[äöü]/g, (c) => ({ ä: "ae", ö: "oe", ü: "ue" })[c])].some((h) => BLOCKED.has(h))) {
        document.title = `xyntal.com/${handle} – ${t("nicht verfügbar")}`;
        return page(`<div class="profile-msg"><h1>${esc(t("Diese Seite gibt es nicht."))}</h1><p>${esc(t("Prüf den Link oder schau dich auf der Startseite um."))}</p>${ctas(`<a class="btn btn-primary" href="/">${esc(t("Zur Startseite"))}</a>`)}</div>`);
      }
      document.title = `xyntal.com/${handle} – ${t("noch frei")}`;
      page(`<div class="profile-msg"><h1><b>xyntal.com/${esc(handle)}</b><br>${esc(t("ist noch frei."))}</h1><p>${esc(t("Bau deine Xyntal-Karte und sichere dir diesen Link, bevor ihn jemand anders bekommt."))}</p>${ctas(`<a class="btn btn-primary" href="${freeLink(handle)}">${esc(t("Diesen Link sichern"))}</a>`)}</div>`);
    } catch {
      page(`<div class="profile-msg"><h1>${esc(t("Die Karte konnte gerade nicht geladen werden."))}</h1><p>${esc(t("Bitte versuch es gleich noch einmal."))}</p>${ctas(`<button class="btn btn-primary" type="button" data-reload>${esc(t("Neu laden"))}</button>`)}</div>`);
    }
  }
  load();
  document.addEventListener("xyntal:lang", load);
  // Abgelaufenes Token (nach ~1 Stunde): das Konto-Menü (account-menu.js) erneuert es gleich. Dann neu laden,
  // damit die eigene Seite wieder als eigene erkannt wird („Karte bearbeiten“, „Gestalten“, Editor über #gestalten).
  if (staleSession) {
    let tries = 0;
    const iv = setInterval(() => {
      const r = readMe();
      if (r && r !== "stale") { clearInterval(iv); me = r; if (!editing) load(); }
      else if (++tries > 30) clearInterval(iv);
    }, 400);
  }
})();
