// Kontomenü oben rechts: Personen-Icon, klappt beim Klick auf.
// Läuft auf allen Seiten – auch auf denen ohne Supabase-Bibliothek. Ob jemand angemeldet ist,
// steht in der Supabase-Sitzung im localStorage; Name und Foto kommen, wenn möglich, aus dem Profil.
(() => {
  const URL_ = "https://db.xyntal.de";
  const KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk0MTc3MzEwLCJleHAiOjE5NTE4NTczMTB9.1H1nAG_eqZLMIsCvkNDqdCGDluTM0p3zhdx5aWLvToQ";
  const TOKEN = "sb-db-auth-token";
  // Admin-Bereich liegt auf eigener Adresse (Cloudflare Access davor); lokal weiter unter /admin.
  const ADMIN_URL = /^(xyntal\.com|www\.xyntal\.com|xyntal\.de|www\.xyntal\.de|admin\.xyntal\.de)$/.test(location.hostname) ? "https://admin.xyntal.de/" : "/admin";

  // Rückkehr von Google & Co. auf einer Seite ohne Supabase (z. B. Startseite):
  // weiter zum Login, der die Sitzung aus der Adresse übernimmt bzw. den Fehler zeigt.
  const back = location.search + location.hash;
  if (!window.supabase && location.pathname !== "/login" && /(^|[?#&])(access_token|code|error_description)=/.test(back)) {
    location.replace("/login" + back);
    return;
  }

  // Englische Seiten (/en, /en/preise): Rücksprungziel „en“ bzw. „en/<seite>“ für /login?next= (pages/login.js
  // nextTarget). Nur Seiten mit englischer Fassung (wie EN_PAGES in hosting/daki/server.cjs), sonst null.
  // Das Ziel kommt allein aus dem geprüften Pfad der Seite, nie aus Eingaben.
  const EN_NEXT_PAGES = new Set(["index", "matching", "demo", "preise", "unternehmen", "beta", "ueber-uns", "community", "mitglieder", "community-richtlinien", "kuendigen", "xchange", "maskottchen", "kooperationen", "unterstuetzen", "abzeichen", "entwickler", "designer", "gruender", "blog", "mitgruender-finden-leitfaden", "technischen-mitgruender-finden", "mitgruender-vereinbarung-klaeren", "xyntal-karte-erstellen-anleitung", "xyntal-karte-design-anleitung", "karten-vorlagen-nutzen-anleitung", "profilseite-gestalten-baukasten", "profilseite-elemente-frei-platzieren", "warteliste-domain-statistik-seite", "profilseite-mit-wirkung", "so-funktioniert-das-matching", "abzeichen-und-vertrauensstufe", "xchange-discord-community-anleitung", "claude-mit-xyntal-verbinden-mcp", "xyntal-app-installieren-mac-windows", "leute-einladen-und-praemien-bekommen"]);
  function enNext(pathname) {
    const m = /^en(?:\/([a-z-]{2,30}))?$/.exec(String(pathname || "").replace(/^\/|\.html$|\/$/g, ""));
    // Englische Namen wie /en/pricing (EN_SLUGS in hosting/daki/server.cjs) gelten auch
    const slugs = new Set(["pricing", "members", "badges", "about", "companies", "founders", "developers", "designers", "partnerships", "support-us", "mascots"]);
    if (!m || !(EN_NEXT_PAGES.has(m[1] || "index") || slugs.has(m[1]))) return null;
    return !m[1] || m[1] === "index" ? "en" : "en/" + m[1];
  }
  // Einfache Anmelde-Links ohne Ziel (/login, /login#registrieren) auf englischen Seiten: ?next= ergänzen, Anker
  // bleibt. Links mit eigenem ?… (schon ein next) bleiben, deutsche Seiten bleiben unverändert.
  function addEnNext(scope, next) {
    const list = scope.matches && scope.matches("a[href]") ? [scope] : [];
    if (scope.querySelectorAll) list.push(...scope.querySelectorAll("a[href]"));
    for (const a of list) {
      const m = /^\/login(#[A-Za-z0-9_-]*)?$/.exec(a.getAttribute("href"));
      if (m) a.setAttribute("href", "/login?next=" + next + (m[1] || ""));
    }
  }
  function initEnLogin() {
    const next = enNext(location.pathname);
    if (!next || !document.body) return;
    addEnNext(document.body, next);
    // auch Links, die später entstehen (Konto-Menü, nachgeladene Karten)
    new MutationObserver((list) => {
      for (const r of list) {
        if (r.type === "attributes") addEnNext(r.target, next);
        else r.addedNodes.forEach((n) => { if (n.nodeType === 1) addEnNext(n, next); });
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
  }

  const EN = {
    "Konto": "Account", "Einloggen": "Log in", "Konto anlegen": "Create account",
    "Noch kein Konto?": "No account yet?", "Mein Profil": "My profile", "Meine Karte": "My card", "Für dich": "For you",
    "Nachrichten": "Messages", "Empfehlen": "Refer", "Projekte": "Projects", "Abmelden": "Log out", "Kontomenü": "Account menu",
    "Angemeldet als": "Signed in as", "Admin-Bereich": "Admin area", "Menü": "Menu", "Schließen": "Close",
  };
  const t = (de) => (document.documentElement.lang === "en" && EN[de]) || de;

  // Gemeinsame Kopfzeile (site-header.css): Handy-Menü und aktuelle Seite markieren
  function initHeader() {
    const toggle = document.querySelector(".nav .nav-toggle");
    const nav = document.getElementById("main-nav");
    if (toggle && nav && !toggle.dataset.bound) {
      toggle.dataset.bound = "1";
      const setOpen = (open) => {
        nav.classList.toggle("open", open);
        toggle.setAttribute("aria-expanded", String(open));
        toggle.textContent = t(open ? "Schließen" : "Menü");
      };
      toggle.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
      nav.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { setOpen(false); toggle.focus(); } });
    }
    // Aufklapp-Menüs „Produkte“ und „Für Firmen“ (<details class="nav-dd">): immer nur eins offen,
    // zu bei Klick daneben, bei Escape (Fokus zurück auf den Menüpunkt) und nach Klick auf einen Eintrag
    const dds = [...document.querySelectorAll("#main-nav .nav-dd")];
    if (dds.length && !document.documentElement.dataset.navDd) {
      document.documentElement.dataset.navDd = "1";
      dds.forEach((dd) => dd.addEventListener("toggle", () => { if (dd.open) dds.forEach((o) => { if (o !== dd) o.open = false; }); }));
      document.addEventListener("click", (e) => dds.forEach((dd) => { if (dd.open && (!dd.contains(e.target) || e.target.closest(".nav-dd__item"))) dd.open = false; }));
      document.addEventListener("keydown", (e) => {
        const dd = e.key === "Escape" && dds.find((d) => d.open);
        if (dd) { dd.open = false; dd.querySelector("summary").focus(); }
      });
    }
    // Oben liegt die Kopfzeile frei auf der Seite, beim Scrollen bekommt sie ihre Glasfläche (site-header.css)
    const bar = document.querySelector("header.nav");
    if (bar && !bar.dataset.scroll) {
      bar.dataset.scroll = "1";
      const onScroll = () => bar.classList.toggle("is-top", window.scrollY <= 8);
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }
    const page = location.pathname.replace(/\.html$/, "").split("/").filter(Boolean).pop() || "";
    document.querySelectorAll("#main-nav a").forEach((a) => {
      const href = (a.getAttribute("href") || "").split(/[?#]/)[0].replace(/^\//, "");
      if (href && href === page) a.setAttribute("aria-current", "page");
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initHeader);
  else initHeader();

  // Links aus Mitglieder-Inhalten (rel="nofollow") vor dem Öffnen kurz bestätigen lassen
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[rel~="nofollow"][href^="http"]');
    if (!a || e.defaultPrevented) return;
    let host = "";
    try { host = new URL(a.href).hostname.replace(/^www\./, ""); } catch { return; }
    if (/^xyntal\.(de|com)$/.test(host)) return;
    const msg = document.documentElement.lang === "en"
      ? `You are leaving Xyntal and opening:\n${host}\n\nThis link was posted by a member. Never enter passwords or payment details there.`
      : `Du verlässt Xyntal und öffnest:\n${host}\n\nDiesen Link hat ein Mitglied geteilt. Gib dort nie Passwörter oder Zahlungsdaten ein.`;
    if (!confirm(msg)) e.preventDefault();
  }, true);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function readSession() {
    try {
      const raw = localStorage.getItem(TOKEN);
      if (!raw) return null;
      const s = JSON.parse(raw);
      const user = s?.user || s?.currentSession?.user;
      return user ? { user } : null;
    } catch { return null; }
  }
  const client = () => (typeof sb !== "undefined" && sb ? sb : null); // eslint-disable-line no-undef
  let ownClient = null;
  async function getClient() {
    const c = client();
    if (c) return c;
    if (ownClient) return ownClient;
    if (!window.supabase) await (window.__xyntalSb = window.__xyntalSb || new Promise((res, rej) => {
      const sc = document.createElement("script"); sc.src = "/vendor/supabase.js?v=31"; sc.onload = res; sc.onerror = rej; document.head.append(sc);
    }));
    if (client()) return client(); // app.js war schneller
    ownClient = window.supabase.createClient(URL_, KEY, window.XyntalSession ? window.XyntalSession.clientOptions : undefined);
    return ownClient;
  }
  // Name und Foto merken, damit sie beim nächsten Seitenaufruf sofort da sind
  const CACHE = "xyntal-acct";
  const readCache = (id) => { try { const c = JSON.parse(localStorage.getItem(CACHE) || "null"); return c && c.id === id ? c : null; } catch { return null; } };
  const writeCache = (v) => { try { localStorage.setItem(CACHE, JSON.stringify(v)); } catch { /* egal */ } };
  let photoUrl = "", photoPath = "";

  const ICON_USER = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.2" r="3.8"/><path d="M4.6 20.2c.9-3.9 3.9-6 7.4-6s6.5 2.1 7.4 6"/></svg>';
  const ICONS = {
    match: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="12" r="5.2"/><circle cx="15" cy="12" r="5.2"/></svg>',
    profil: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.2" r="3.6"/><path d="M5 20c.9-3.6 3.7-5.6 7-5.6s6.1 2 7 5.6"/></svg>',
    karte: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><circle cx="9" cy="11" r="2"/><path d="M6.5 15.5c.5-1.3 1.4-2 2.5-2s2 .7 2.5 2M14 10h4M14 13.5h3"/></svg>',
    nachrichten: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.5h15v9.5h-9l-4 3.5V16h-2z"/></svg>',
    admin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l7 3v5c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9v-5z"/></svg>',
    login: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 4.5H18a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-4.5M4.5 12h10M11 8.5 14.5 12 11 15.5"/></svg>',
    neu: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="8.2" r="3.6"/><path d="M3.5 20c.9-3.6 3.5-5.6 6.5-5.6 1.4 0 2.7.4 3.8 1.2M18 14v6M15 17h6"/></svg>',
    empfehlen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 11h15v8.5h-15zM3.5 7.5h17V11h-17zM12 7.5v12M12 7.5c-1-2.6-4.5-3.4-4.5-1.2 0 1.2 2.3 1.2 4.5 1.2zM12 7.5c1-2.6 4.5-3.4 4.5-1.2 0 1.2-2.3 1.2-4.5 1.2z"/></svg>',
    logout: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4.5H6A1.5 1.5 0 0 0 4.5 6v12A1.5 1.5 0 0 0 6 19.5h4.5M19.5 12h-10M16 8.5l3.5 3.5-3.5 3.5"/></svg>',
  };

  const CSS = `
  .acct{position:relative;flex:none;display:flex;align-items:center;margin-left:10px;order:5;font-family:var(--f-text,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif)}
  .acct-btn{position:relative;width:38px;height:38px;padding:0;border-radius:999px;border:1px solid var(--line-2,var(--border-2,rgba(0, 0, 0, .16)));background:var(--surface-2,var(--panel-2,rgba(0, 0, 0, .07)));color:var(--text,#F5F5F7);display:grid;place-items:center;cursor:pointer;transition:border-color .15s ease,background-color .15s ease,transform .15s ease}
  .acct-btn:hover{border-color:rgba(0, 0, 0, .32);background:rgba(0, 0, 0, .1)}
  .acct-btn:active{transform:scale(.96)}
  .acct-btn:focus-visible{outline:2px solid #8CCFC6;outline-offset:3px}
  .acct-btn svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .acct-face{position:absolute;inset:2px;border-radius:999px;display:grid;place-items:center;overflow:hidden;font:700 13px/1 inherit;letter-spacing:.02em;color:#EDE8DD;background:#8CCFC6;color:#121211}
  .acct-btn .acct-face{position:absolute;inset:2px;width:auto;height:auto;min-width:0;padding:0;border:0;box-shadow:none}
  .acct-face img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit}
  .acct-btn[aria-expanded="true"]{border-color:#8CCFC6}
  .acct-dot{position:absolute;top:-1px;right:-1px;width:11px;height:11px;border-radius:999px;background:#34D399;border:2px solid var(--bg,#07070B)}
  .acct-menu{position:absolute;top:calc(100% + 10px);right:0;z-index:200;width:min(260px,calc(100vw - 24px));padding:6px;border-radius:2px;background:#0F100F;border:1px solid #3C3B38;box-shadow:0 18px 50px rgba(0,0,0,.55);color:#F5F5F7;transform-origin:top right;animation:acct-in .16s cubic-bezier(.22,.8,.2,1)}
  .acct-menu[hidden]{display:none}
  @keyframes acct-in{from{opacity:0;transform:translateY(-4px) scale(.97)}to{opacity:1;transform:none}}
  @media (prefers-reduced-motion:reduce){.acct-menu{animation:none}}
  .acct-head{padding:10px 12px 10px;border-bottom:1px solid rgba(0, 0, 0, .08);margin-bottom:4px}
  .acct-head small{display:block;font-size:11.5px;color:#A1A1AA;margin-bottom:3px}
  .acct-head b{display:block;font-size:14.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .acct-head span{display:block;font-size:12.5px;color:#A1A1AA;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
  .acct-menu a,.acct-menu button.acct-item{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;border:0;border-radius:10px;background:none;color:#E4E4E7 !important;font:500 14px/1.2 inherit;text-align:left;text-decoration:none;cursor:pointer;margin:0 !important}
  .acct-menu a:hover,.acct-menu button.acct-item:hover,.acct-menu a:focus-visible,.acct-menu button.acct-item:focus-visible{background:rgba(0, 0, 0, .07);color:#EDE8DD !important;outline:none}
  .acct-menu svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;opacity:.85}
  .acct-menu a.acct-primary{justify-content:center;margin:6px 0 2px !important;padding:11px 12px;background:#8CCFC6;color:#121211 !important;font-weight:600}
  .acct-menu a.acct-primary:hover{filter:brightness(1.08)}
  .acct-hint{padding:8px 12px 2px;font-size:12px;color:#A1A1AA}
  .acct-sep{height:1px;margin:4px 6px;background:rgba(0, 0, 0, .08)}
  .acct-out{color:#FF8A9B !important}
  [data-account]{display:none !important}
  .nav .wrap>.acct{margin-left:8px}
  .confirm-header{display:flex;align-items:center;justify-content:space-between}
  @media (max-width:700px){.acct-menu{position:fixed;top:70px;right:12px}}
  @media (max-width:480px){.topbar-inner{gap:8px}.topbar-inner .mainnav .btn{margin-left:0;padding-left:12px;padding-right:12px;font-size:13px}.topbar-inner>.acct{margin-left:2px}}
  `;

  function mountPoint() {
    return document.querySelector(".topbar-inner, .nav .wrap, .confirm-header");
  }

  function initials(name) {
    const parts = String(name || "").trim().split(/[\s@._-]+/).filter(Boolean);
    return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "?";
  }

  // Einladungsprogramm: Link xyntal.com/name besucht (u.js merkt sich den Namen 30 Tage) und jetzt mit Konto da →
  // Einladung einlösen. 7 Tage Plus für beide bucht danach der App-Server. Bei „unconfirmed“ (E-Mail noch nicht
  // bestätigt) bleibt der Name gemerkt und wird beim nächsten Seitenaufruf erneut versucht.
  const REF_KEY = "xyntal-ref-handle";
  async function claimInvite() {
    let ref = null;
    try { ref = JSON.parse(localStorage.getItem(REF_KEY) || "null"); } catch { /* egal */ }
    if (!ref || !/^[a-z0-9äöü][a-z0-9äöü_-]{2,19}$/.test(ref.handle || "")) return;
    if (!ref.at || Date.now() - ref.at > 30 * 864e5) { try { localStorage.removeItem(REF_KEY); } catch { /* egal */ } return; }
    if (!readSession()) return;
    try {
      const c = await getClient();
      const { data, error } = await c.rpc("claim_referral", { p_handle: ref.handle });
      if (error || data === "unconfirmed") return;
      localStorage.removeItem(REF_KEY);
      if (data === "ok") localStorage.setItem("xyntal-ref-welcome", ref.handle);
    } catch { /* nächster Seitenaufruf */ }
  }

  function init() {
    const host = mountPoint();
    if (!host || host.querySelector(".acct")) return;
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.append(style);

    const root = document.createElement("div");
    root.className = "acct";
    root.setAttribute("data-no-i18n", "");
    root.innerHTML = `<button class="acct-btn" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="acct-menu"></button><div class="acct-menu" id="acct-menu" hidden></div>`;
    // ganz rechts, aber auf kleinen Bildschirmen vor dem „Menü“-Knopf der alten Seiten
    const toggle = host.querySelector(":scope > .nav-toggle");
    host.insertBefore(root, toggle ? toggle : null);
    if (toggle) root.style.marginLeft = "8px";

    const btn = root.querySelector(".acct-btn");
    const menu = root.querySelector(".acct-menu");
    const state = { session: readSession(), name: "", avatar: "", admin: false };
    const cached = state.session && readCache(state.session.user.id);
    if (cached) { state.name = cached.name || ""; state.avatar = cached.avatar || ""; state.admin = !!cached.admin; }

    function render() {
      const s = state.session;
      btn.setAttribute("aria-label", t("Kontomenü"));
      if (s) {
        const label = state.name || s.user.user_metadata?.full_name || s.user.user_metadata?.name || s.user.email || "";
        const safeAvatar = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|gif|webp)$/.test(state.avatar) ? state.avatar : "";
        const hadImg = btn.querySelector(".acct-face img");
        btn.innerHTML = `<span class="acct-face avatar" ${safeAvatar ? `data-avatar-path="${esc(safeAvatar)}"` : ""}>${esc(initials(label))}</span><span class="acct-dot" aria-hidden="true"></span>`;
        if (hadImg && safeAvatar) btn.querySelector(".acct-face").append(hadImg);
        else if (safeAvatar) showPhoto(safeAvatar);
        menu.innerHTML = `
          <div class="acct-head"><small>${t("Angemeldet als")}</small><b>${esc(label)}</b>${state.name && s.user.email ? `<span>${esc(s.user.email)}</span>` : ""}</div>
          <a href="/profil" role="menuitem">${ICONS.profil}${t("Mein Profil")}</a>
          <a href="/fuer-dich" role="menuitem">${ICONS.match}${t("Für dich")}</a>
          <a href="/meine-karte" role="menuitem">${ICONS.karte}${t("Meine Karte")}</a>
          <a href="/nachrichten" role="menuitem">${ICONS.nachrichten}${t("Nachrichten")}</a>
          <a href="/empfehlen" role="menuitem">${ICONS.empfehlen}${t("Empfehlen")}</a>
          ${state.admin ? `<a href="${ADMIN_URL}" role="menuitem">${ICONS.admin}${t("Admin-Bereich")}</a>` : ""}
          <div class="acct-sep"></div>
          <button class="acct-item acct-out" type="button" role="menuitem" data-acct-logout>${ICONS.logout}${t("Abmelden")}</button>`;
      } else {
        btn.innerHTML = ICON_USER;
        // Auf englischen Seiten (/en, /en/preise) mit „en/“: Die Anmeldung führt dann zurück auf die englische Adresse (pages/login.js)
        const next = location.pathname.replace(/^\/|\.html$|\/$/g, "");
        const loginHref = /^(en\/)?[a-z-]{2,30}$/.test(next) && next !== "login" ? `/login?next=${next}` : "/login";
        menu.innerHTML = `
          <a href="${loginHref}" role="menuitem">${ICONS.login}${t("Einloggen")}</a>
          <div class="acct-hint">${t("Noch kein Konto?")}</div>
          <a class="acct-primary" href="/login#registrieren" role="menuitem">${ICONS.neu}${t("Konto anlegen")}</a>`;
      }
      menu.setAttribute("role", "menu");
    }

    async function showPhoto(path) {
      if (typeof hydrateAvatar === "function") return; // avatars.js übernimmt das
      try {
        if (photoPath !== path) {
          const c = await getClient();
          const { data, error } = await c.storage.from("avatars").download(path);
          if (error || !data) return;
          if (photoUrl) URL.revokeObjectURL(photoUrl);
          photoUrl = URL.createObjectURL(data); photoPath = path;
        }
        const face = btn.querySelector(".acct-face");
        if (!face || face.querySelector("img")) return;
        const img = new Image(); img.alt = ""; img.src = photoUrl; face.append(img);
      } catch { /* Initialen bleiben */ }
    }

    const items = () => [...menu.querySelectorAll('[role="menuitem"]')];
    // Glas: In der Kopfzeile kann das Menü nicht weichzeichnen (Chromium nimmt dort nur die Kopfzeile als Hintergrund).
    // Deshalb hängt es beim Öffnen direkt in <body> und wird fest unter dem Konto-Knopf platziert (nico 13.12.).
    const place = () => {
      if (menu.hidden) return;
      const r = btn.getBoundingClientRect();
      menu.style.position = "fixed";
      menu.style.top = `${Math.round(r.bottom + 10)}px`;
      menu.style.right = `${Math.max(12, Math.round(document.documentElement.clientWidth - r.right))}px`;
      menu.style.left = "auto";
    };
    addEventListener("resize", place, { passive: true });
    addEventListener("scroll", () => requestAnimationFrame(place), { passive: true });
    function open(focusFirst) {
      if (menu.parentElement !== document.body) document.body.append(menu);
      menu.hidden = false;
      place();
      // Die Kopfzeile fährt beim Scrollen/Öffnen weich an ihren Platz: kurz mitführen
      const t0 = performance.now();
      const follow = () => { place(); if (!menu.hidden && performance.now() - t0 < 600) requestAnimationFrame(follow); };
      requestAnimationFrame(follow);
      btn.setAttribute("aria-expanded", "true");
      if (focusFirst) items()[0]?.focus();
    }
    function close(refocus) {
      if (menu.hidden) return;
      menu.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      if (refocus) btn.focus();
    }
    btn.addEventListener("click", () => (menu.hidden ? open(false) : close(false)));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); open(true); }
    });
    menu.addEventListener("keydown", (e) => {
      const list = items(); const i = list.indexOf(document.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
      else if (e.key === "Escape") { e.preventDefault(); close(true); }
      else if (e.key === "Tab") close(false);
    });
    document.addEventListener("click", (e) => { if (!root.contains(e.target) && !menu.contains(e.target)) close(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(true); });

    menu.addEventListener("click", async (e) => {
      const out = e.target.closest("[data-acct-logout]");
      if (!out) return;
      out.disabled = true;
      try {
        const c = await getClient();
        await c.auth.signOut();
      } catch { /* notfalls lokal abmelden */ }
      // Auch die App-Sitzung fürs Matching (app-api.js) beenden
      try {
        const app = JSON.parse(localStorage.getItem("xyntal-app-session") || "null");
        if (app && app.token) fetch(`${(window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.appApiUrl) || "https://api.xyntal.de"}/auth/logout`, { method: "POST", keepalive: true, headers: { authorization: `Bearer ${app.token}` } }).catch(() => {});
        localStorage.removeItem("xyntal-app-session");
      } catch { /* egal */ }
      try { localStorage.removeItem(TOKEN); localStorage.removeItem(CACHE); } catch { /* egal */ }
      // Ein für die Partner-Einlösung gemerktes Geburtsdatum (partner-link.js) nicht für die nächste Person liegen lassen
      try {
        const partner = JSON.parse(localStorage.getItem("xyntal-partner") || "null");
        if (partner && (partner.birthdate || partner.birthdateFor)) {
          delete partner.birthdate; delete partner.birthdateFor;
          localStorage.setItem("xyntal-partner", JSON.stringify(partner));
        }
      } catch { /* egal */ }
      if (window.XyntalSession) window.XyntalSession.clear(); // auch auf den anderen xyntal.com-Adressen abmelden
      location.href = "/";
    });

    async function loadProfile() {
      if (!state.session) return;
      try {
        const c = await getClient();
        const { data: { session } } = await c.auth.getSession();
        if (!session) { state.session = null; render(); return; }
        state.session = { user: session.user };
        // is_admin der eigenen Zeile liefert nur get_my_profile() (20261203120000_profiles_spalten_authenticated.sql).
        // Fehlt die Funktion noch (404 / PGRST202), wie bisher aus der Tabelle lesen.
        const own = await c.rpc("get_my_profile");
        const { data } = own.error && (own.error.code === "PGRST202" || own.status === 404)
          ? await c.from("profiles").select("name, avatar_path, is_admin").eq("id", session.user.id).maybeSingle()
          : { data: own.error ? null : (Array.isArray(own.data) ? own.data[0] : own.data) || null };
        if (data) {
          state.name = data.name || ""; state.avatar = data.avatar_path || ""; state.admin = data.is_admin === true;
          writeCache({ id: session.user.id, name: state.name, avatar: state.avatar, admin: state.admin });
        }
        render();
        if (!state.admin) loadStaffRole(session.user.id);
      } catch { /* Initialen reichen */ }
    }

    // Staff auf dem App-Server (Inhaber, Admin, Moderation, Support, Analyse) sehen den Admin-Bereich
    // auch ohne Website-Admin-Flag – dieselbe Prüfung wie /admin (XyntalApp.me). Läuft still:
    // ohne App-Konto, bei 2FA-Pflicht oder offline bleibt der Eintrag einfach weg.
    function ensureApi() {
      if (window.XyntalApp) return Promise.resolve();
      return (window.__xyntalAppApi = window.__xyntalAppApi || new Promise((res, rej) => {
        const sc = document.createElement("script"); sc.src = "/app-api.js?v=8"; sc.onload = res; sc.onerror = rej; document.head.append(sc);
      }));
    }
    async function loadStaffRole(userId) {
      try {
        await ensureApi();
        const me = await window.XyntalApp.me({ silent: true });
        if (!me || !me.staffRole || !state.session || state.session.user.id !== userId) return;
        state.admin = true;
        writeCache({ id: userId, name: state.name, avatar: state.avatar, admin: true });
        render();
      } catch { /* kein Staff oder nicht erreichbar */ }
    }

    // Eingeloggt: kein „Bewerben“-Knopf mehr in der Kopfzeile; an seiner Stelle steht die Glocke
    // (notifications.js). „Für dich“ bleibt im Konto-Menü.
    function swapCta() {
      if (!state.session) return;
      const header = host.closest("header") || host;
      header.querySelectorAll('a.btn[href$="#warteliste"], a[href="/login#registrieren"]').forEach((a) => a.remove());
    }

    render();
    swapCta();
    loadProfile();
    claimInvite();
    // Glocke auf Seiten, die notifications.js nicht selbst einbinden (Startseite, Demo, Brief …)
    window.XyntalAccountClient = getClient;
    if (state.session && !window.__xyntalBell && !document.querySelector('script[src*="notifications.js"]')) {
      const sc = document.createElement("script"); sc.src = "/notifications.js?v=49"; sc.defer = true; document.head.append(sc);
    }
    // Ankündigungen aus der App (Banner unter der Kopfzeile) – nur für angemeldete Mitglieder
    if (state.session && !document.querySelector('script[src^="/announcements.js"]')) {
      const sc = document.createElement("script"); sc.src = "/announcements.js?v=107"; sc.defer = true; document.head.append(sc);
    }
    document.addEventListener("xyntal:lang", render);
    window.addEventListener("storage", (e) => { if (e.key === TOKEN) { state.session = readSession(); render(); loadProfile(); } });
    const c = client();
    if (c) c.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT" || ev === "SIGNED_IN") { state.session = readSession(); render(); loadProfile(); } });
  }

  // Partnerprogramm (partner-link.js): nur laden, wenn ein Partner-Link im Spiel ist
  function initPartner() {
    let pending = /[?&]partner=/.test(location.search);
    try { pending = pending || /"code"/.test(localStorage.getItem("xyntal-partner") || "") && !/"done":true/.test(localStorage.getItem("xyntal-partner")); } catch { /* privat */ }
    if (!pending || document.querySelector('script[src^="/partner-link.js"]')) return;
    const s = document.createElement("script");
    s.src = "/partner-link.js?v=10";
    s.defer = true;
    document.head.append(s);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { init(); initPartner(); initEnLogin(); });
  else { init(); initPartner(); initEnLogin(); }
})();

// Weihnachts-Look (xmas.js, xmas.css): nur vom 1. bis 24. Dezember (Datum im Browser), danach
// wird nichts geladen. Testen: ?xmas=1 erzwingt ihn, ?xmas=0 schaltet ihn ab. Nicht im Admin-Bereich,
// nicht in eingebetteten Ansichten (iframe, ?embed=1). Auf Profilseiten xyntal.com/name (u.html, erkannt an
// main[data-profile]) nur die Kopfzeile (Logo, Lichterkette) – Schnee ist dort ein exklusives Design.
(() => {
  const q = new URLSearchParams(location.search).get("xmas");
  const d = new Date();
  if (q === "0") return;
  // nico 14.12.2026: Weihnachts-Look komplett aus (Deko, Baum, Winterblau, Weihnachts-Logo, Geschenk-Hinweis). Nur ?xmas=1 zeigt ihn noch zum Testen.
  if (q !== "1") return;
  if (/^admin\./.test(location.hostname) || /^\/admin/.test(location.pathname)) return;
  if (new URLSearchParams(location.search).has("embed")) return;
  // nico 13.12.2026: keine Weihnachtsdeko auf Unterseiten (wirkte unseriös) – nur noch die Startseite (?xmas=1 erzwingt).
  if (q !== "1" && !/^\/(en\/?)?(index\.html)?$/.test(location.pathname)) return;
  if (document.querySelector('main[data-profile], script[src^="/u.js"]')) window.__xyntalXmasHeaderOnly = true;
  try { if (window.top !== window) return; } catch { return; }
  const s = document.createElement("script");
  s.src = "/xmas.js?v=24";
  s.defer = true;
  document.head.append(s);
})();
