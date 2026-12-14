// Xyntal – eine Anmeldung für xyntal.com und www.xyntal.com; admin.xyntal.de hat ein eigenes Cookie (.xyntal.de).
// Der Browser trennt den Speicher (localStorage) je Adresse; deshalb liegen die Sitzungs-Tokens
// zusätzlich in einem Cookie für alle xyntal.com-Adressen. Beim Laden jeder Seite und bei jedem
// Zugriff des Supabase-Clients wird abgeglichen: Das Cookie gilt, localStorage ist die Kopie,
// aus der die übrigen Skripte lesen. Muss vor allen anderen Skripten laden.
// Weihnachtszeit (1.12.–6.1., ?xmas=1 erzwingt, ?xmas=0 schaltet ab): Winterblau auf allen Seiten (winter.css).
// Läuft hier, weil diese Datei auf jeder Seite als erstes Skript im <head> steht: so ist die Farbe schon beim
// ersten Zeichnen da. Dieselbe Regel wie js/neu-boot.js und der Lader am Ende von account-menu.js.
// Hell/Dunkel: <html data-theme="light|dark"> vor dem ersten Zeichnen. Erst die eigene Wahl (localStorage
// "xyntal-theme"), sonst das System. Seiten mit eigenem festen Aussehen (Karte, Baukasten, Admin) tragen
// data-theme-lock="dark" und bleiben dunkel. Knopf: [data-theme-toggle] in der Kopfzeile (tools/site-header.html).
// Die Winterfarbe (html.xmas-night) gibt es nur im Dunkeln.
(() => {
  const root = document.documentElement, KEY = "xyntal-theme";
  const media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;
  let xmas = false;
  try {
    const q = new URLSearchParams(location.search), x = q.get("xmas"), d = new Date();
    xmas = !(x === "0" || q.has("embed") || /^admin\./.test(location.hostname) || /^\/admin/.test(location.pathname))
      && x === "1"; // nico 14.12.2026: Weihnachts-Look komplett aus (Deko, Baum, Winterblau, Weihnachts-Logo, Geschenk-Hinweis). Nur ?xmas=1 zeigt ihn noch zum Testen.
  } catch { /* ohne Saison-Farbe */ }
  const stored = () => { try { const v = localStorage.getItem(KEY); return v === "light" || v === "dark" ? v : null; } catch { return null; } };
  const wanted = () => root.dataset.themeLock || stored() || (media && media.matches ? "light" : "dark");
  function meta(name, content) {
    let m = document.querySelector(`meta[name="${name}"]`);
    if (!m) { m = document.createElement("meta"); m.name = name; document.head.appendChild(m); }
    m.content = content;
  }
  function apply(theme) {
    root.dataset.theme = theme;
    root.classList.toggle("xmas-night", xmas && theme === "dark");
    if (root.dataset.xmasHero) root.classList.toggle("xmas-hero", theme === "dark");
    meta("color-scheme", theme === "light" ? "light dark" : "dark light");
    meta("theme-color", theme === "light" ? "#F7F5F0" : "#000000");
    document.querySelectorAll("[data-theme-toggle]").forEach((b) => {
      b.setAttribute("aria-pressed", String(theme === "light"));   // feste Beschriftung „Helles Design“ (i18n übersetzt sie)
    });
  }
  apply(wanted());
  if (root.dataset.themeLock) return;
  function set(theme) {
    try { localStorage.setItem(KEY, theme); } catch { /* nur für diese Seite */ }
    // Überblendung nur beim Wechsel, 150 ms, nur Farben (flow.css: html.theme-anim)
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.add("theme-anim");
      clearTimeout(set.t); set.t = setTimeout(() => root.classList.remove("theme-anim"), 220);
    }
    apply(theme);
    window.dispatchEvent(new CustomEvent("xyntal:theme", { detail: theme }));
  }
  window.XyntalTheme = { get: () => root.dataset.theme, set };
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-theme-toggle]");
    if (b) set(root.dataset.theme === "light" ? "dark" : "light");
  });
  document.addEventListener("DOMContentLoaded", () => apply(root.dataset.theme));
  if (media) media.addEventListener("change", () => { if (!stored()) apply(wanted()); });
  window.addEventListener("storage", (e) => { if (e.key === KEY) apply(wanted()); });   // andere Tabs
})();
(() => {
  const KEY = "sb-db-auth-token";        // Sitzung von supabase-js im localStorage
  const COOKIE = "xy-sess";              // Teile: xy-sess.0, xy-sess.1 …
  const MARK = "xy-sess-on";             // „hier wird abgeglichen“: fehlt das Sitzungs-Cookie, ist man abgemeldet
  const CACHE = "xyntal-acct";           // Name und Foto fürs Kontomenü (account-menu.js)
  const CHUNK = 3000, MAX_AGE = 60 * 60 * 24 * 400;
  const host = location.hostname;
  const domain = host === "xyntal.com" || host.endsWith(".xyntal.com") ? ".xyntal.com"
    : host === "xyntal.de" || host.endsWith(".xyntal.de") ? ".xyntal.de" : "";   // lokal: nur diese Adresse
  const attrs = `; Path=/; SameSite=Lax${domain ? `; Domain=${domain}` : ""}${location.protocol === "https:" ? "; Secure" : ""}`;

  const jar = () => {
    const out = {};
    for (const part of document.cookie.split("; ")) {
      const i = part.indexOf("=");
      if (i > 0) out[part.slice(0, i)] = part.slice(i + 1);
    }
    return out;
  };
  const put = (name, value) => { document.cookie = `${name}=${value}; Max-Age=${MAX_AGE}${attrs}`; };
  const drop = (name) => { document.cookie = `${name}=; Max-Age=0${attrs}`; };
  const claims = (jwt) => {
    const body = String(jwt).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(decodeURIComponent(Array.from(atob(body), (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join("")));
  };

  // null = kein Cookie, undefined = unvollständig oder unlesbar
  function readCookie() {
    const all = jar();
    let value = "";
    for (let i = 0; all[`${COOKIE}.${i}`] !== undefined; i++) value += all[`${COOKIE}.${i}`];
    if (!value) return null;
    try {
      const [access_token, refresh_token, exp] = value.split("~").map(decodeURIComponent);
      const c = claims(access_token);
      if (!refresh_token || !c.sub) return undefined;
      return { access_token, refresh_token, expires_at: Number(exp) || c.exp || 0, claims: c };
    } catch { return undefined; }
  }
  function writeCookie(session) {
    const value = [session.access_token, session.refresh_token, session.expires_at || ""].map(encodeURIComponent).join("~");
    const all = jar();
    const parts = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < parts; i++) put(`${COOKIE}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    for (let i = parts; all[`${COOKIE}.${i}`] !== undefined; i++) drop(`${COOKIE}.${i}`);
    put(MARK, "1");
  }
  function clearCookie() {
    const all = jar();
    for (let i = 0; all[`${COOKIE}.${i}`] !== undefined; i++) drop(`${COOKIE}.${i}`);
    put(MARK, "1");
  }

  const readLocal = () => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "null");
      return s && s.access_token && s.refresh_token ? s : null;
    } catch { return null; }
  };
  // Sitzung aus dem Cookie: Die Nutzerdaten stehen im Token; die vollständigen holt supabase-js beim nächsten Erneuern.
  function fromCookie(c, local) {
    const k = c.claims;
    const user = local && local.user && local.user.id === k.sub ? local.user : {
      id: k.sub, aud: k.aud || "authenticated", role: k.role || "authenticated", email: k.email || "", phone: k.phone || "",
      app_metadata: k.app_metadata || {}, user_metadata: k.user_metadata || {}, is_anonymous: !!k.is_anonymous,
    };
    return {
      access_token: c.access_token, refresh_token: c.refresh_token, token_type: "bearer",
      expires_at: c.expires_at, expires_in: Math.max(0, c.expires_at - Math.floor(Date.now() / 1000)), user,
    };
  }

  // Cookie und localStorage angleichen
  function sync() {
    try {
      const local = readLocal();
      const c = readCookie();
      if (c) {
        const same = local && local.access_token === c.access_token && local.refresh_token === c.refresh_token;
        // Neuer ist, was später abläuft: Skripte ohne diesen Abgleich können nur localStorage erneuert haben.
        if (local && !same && (local.expires_at || 0) > c.expires_at) writeCookie(local);
        else if (!same) {
          if (!local || !local.user || local.user.id !== c.claims.sub) localStorage.removeItem(CACHE);
          localStorage.setItem(KEY, JSON.stringify(fromCookie(c, local)));
        }
      } else if (c === null && jar()[MARK] !== undefined) {
        // Auf einer anderen xyntal.com-Adresse abgemeldet
        if (localStorage.getItem(KEY) !== null) { localStorage.removeItem(KEY); localStorage.removeItem(CACHE); }
      } else if (local) writeCookie(local);   // erste Seite nach der Umstellung oder Cookie beschädigt
      else if (c === undefined) clearCookie();
      // Wer nie angemeldet war, bekommt kein Cookie.
    } catch { /* ohne Speicher oder Cookies: jede Adresse für sich wie bisher */ }
  }

  // Speicher für supabase-js (createClient(…, { auth: { storage } })): schreibt beides, liest abgeglichen
  const storage = {
    getItem(key) {
      if (key === KEY) sync();
      return localStorage.getItem(key);
    },
    setItem(key, value) {
      localStorage.setItem(key, value);
      if (key !== KEY) return;
      try {
        const s = JSON.parse(value);
        if (s && s.access_token && s.refresh_token) writeCookie(s); else clearCookie();
      } catch { /* Cookie bleibt, der nächste Abgleich richtet es */ }
    },
    removeItem(key) {
      localStorage.removeItem(key);
      if (key === KEY) { try { clearCookie(); } catch { /* egal */ } }
    },
  };

  window.XyntalSession = {
    storage,
    sync,
    // Abmelden ohne Supabase-Client (account-menu.js)
    clear() { try { localStorage.removeItem(KEY); } catch { /* egal */ } try { clearCookie(); } catch { /* egal */ } },
    // Optionen für window.supabase.createClient
    clientOptions: { auth: { storage } },
  };
  sync();
})();
