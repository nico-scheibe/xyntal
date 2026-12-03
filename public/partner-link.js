// Partnerprogramm: xyntal.com/?partner=<code> (z. B. closinghub).
// 1) Der Code wird beim App-Server geprüft, der Besuch gezählt (nur ein Zähler pro Tag,
//    nichts über die Person) und im Browser gemerkt (localStorage „xyntal-partner“, 30 Tage).
// 2) Ein Hinweis zeigt das Angebot (1 Monat Plus gratis), bis das Konto da ist.
// 3) Sobald jemand angemeldet ist, löst die Seite den Code einmal ein (POST /me/partner).
//    Der Server entscheidet: nur neue Konten (14 Tage), nur einmal, bezahlte Konten bekommen nichts dazu.
//    Ein brandneues Website-Konto hat noch kein App-Konto; der Server legt es nur mit Geburtsdatum an.
//    Deshalb merkt sich die Registrierung (pages/login.js) das Datum im Partner-Eintrag, bis eingelöst ist.
// Geladen von account-menu.js, nur wenn ein Partner-Link im Spiel ist.
(() => {
  const CFG = window.XYNTAL_CONFIG || {};
  const API = CFG.appApiUrl || "https://api.xyntal.de";
  const KEY = "xyntal-partner";
  // Wie in app-api.js: Speicherschlüssel der Supabase-Sitzung aus der Projekt-Adresse
  const SB_TOKEN = (() => {
    try { return `sb-${new URL(CFG.supabaseUrl || "https://db.xyntal.de").hostname.split(".")[0]}-auth-token`; }
    catch { return "sb-db-auth-token"; }
  })();
  const KEEP_MS = 30 * 86400000;
  const en = () => document.documentElement.lang === "en";
  const T = (de, eng) => (en() ? eng : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } };
  const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* privat: nur diese Seite */ } };
  const sbSession = () => { try { return JSON.parse(localStorage.getItem(SB_TOKEN) || "null"); } catch { return null; } };
  const signedIn = () => !!sbSession()?.access_token;
  const sessionUser = () => String(sbSession()?.user?.id || "");
  const withoutDate = (p) => { const { birthdate, birthdateFor, ...rest } = p; return rest; };
  // Fehler, die an Sitzung, Netz oder einer Eingabe hängen: später erneut. Alle anderen 4xx sind endgültig.
  const RETRY_CODES = ["SIGNED_OUT", "NETWORK", "RATE_LIMITED", "BIRTHDATE_REQUIRED", "TWOFA_REQUIRED", "TWOFA_INVALID", "TWOFA_CANCELLED", "SUPABASE_MFA_REQUIRED"];
  const isFinal = (e) => !!e && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429 && !RETRY_CODES.includes(e.code);

  const offer = (p) => p.days === 30 ? T(`1 Monat ${p.plan} gratis`, `1 month of ${p.plan} free`) : T(`${p.days} Tage ${p.plan} gratis`, `${p.days} days of ${p.plan} free`);

  function style() {
    if (document.getElementById("xp-style")) return;
    const st = document.createElement("style");
    st.id = "xp-style";
    st.textContent = `.xp-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:12px;max-width:calc(100% - 32px);width:max-content;padding:10px 10px 10px 16px;border-radius:999px;background:#171615;border:1px solid rgba(237,232,221,.12);box-shadow:0 14px 40px rgba(0,0,0,.5);color:#f5f5f7;font:500 14px/1.35 Inter,system-ui,sans-serif}
.xp-bar b{background:linear-gradient(100deg,#A6DDD5,#8CCFC6 45%,#8CCFC6);-webkit-background-clip:text;background-clip:text;color:transparent}
.xp-bar a{flex:none;padding:7px 14px;border-radius:999px;background:#8CCFC6;color:#121211;text-decoration:none;font-weight:700}
.xp-bar button{flex:none;width:28px;height:28px;border:0;border-radius:50%;background:transparent;color:#a1a1aa;font-size:18px;line-height:1;cursor:pointer}
.xp-bar button:hover{color:#EDE8DD;background:rgba(237,232,221,.08)}
@media (max-width:560px){.xp-bar{left:16px;right:16px;transform:none;width:auto;border-radius:16px;flex-wrap:wrap}.xp-bar span{flex:1 1 100%}}`;
    document.head.append(st);
  }

  function bar(html, cta) {
    style();
    document.querySelector(".xp-bar")?.remove();
    const el = document.createElement("div");
    el.className = "xp-bar";
    el.setAttribute("role", "status");
    el.setAttribute("data-no-i18n", "");
    el.innerHTML = `<span>${html}</span>${cta ? `<a href="${cta.href}">${esc(cta.label)}</a>` : ""}<button type="button" aria-label="${T("Schließen", "Close")}">×</button>`;
    el.querySelector("button").addEventListener("click", () => {
      el.remove();
      const p = load();
      if (p && !p.done) save({ ...p, hidden: true });
    });
    document.body.append(el);
    return el;
  }

  async function fromUrl() {
    const params = new URLSearchParams(location.search);
    const code = (params.get("partner") || "").trim().toLowerCase();
    if (!code) return;
    params.delete("partner");
    const rest = params.toString();
    history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
    if (!/^[a-z0-9]{3,32}$/.test(code)) return;
    const prev = load();
    if (prev && prev.done) return; // schon eingelöst: nichts mehr ändern
    try {
      const res = await fetch(`${API}/partners/${code}`, { headers: { accept: "application/json" } });
      if (!res.ok) return;
      const { data } = await res.json();
      // Ein Besuch zählt pro Browser einmal, auch wenn der Link mehrmals geöffnet wird.
      if (!prev || prev.code !== data.code) fetch(`${API}/partners/${data.code}/visit`, { method: "POST", keepalive: true }).catch(() => {});
      // Ein schon gemerktes Geburtsdatum (Registrierung) bleibt beim erneuten Öffnen des Links erhalten
      const keep = prev && prev.code === data.code ? { birthdate: prev.birthdate, birthdateFor: prev.birthdateFor } : {};
      save({ ...keep, code: data.code, name: data.name, plan: data.plan, days: data.days, at: Date.now() });
    } catch { /* Server nicht erreichbar: Link einfach ignorieren */ }
  }

  function loadAppApi() {
    if (window.XyntalApp) return Promise.resolve(window.XyntalApp);
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "/app-api.js?v=8";
      s.onload = () => (window.XyntalApp ? resolve(window.XyntalApp) : reject(new Error("app-api")));
      s.onerror = reject;
      document.head.append(s);
    });
  }

  let claiming = false;
  async function claim(start) {
    if (claiming) return;
    claiming = true;
    let p = load() || start;
    try {
      // Das Geburtsdatum gehört zu genau dem Konto, das es bei der Registrierung angegeben hat
      if (p.birthdate && (!p.birthdateFor || p.birthdateFor !== sessionUser())) { p = withoutDate(p); save(p); }
      const app = await loadAppApi();
      // Erstes App-Konto: Geburtsdatum aus der Registrierung mitgeben (geht nur an den eigenen App-Server).
      // Es wird genau einmal versucht; nur bei Netzfehlern bleibt es für den nächsten Seitenaufruf.
      if (p.birthdate) {
        try { await app.session({ birthdate: p.birthdate, silent: true }); }
        catch (e) { if (!e || e.code !== "NETWORK") { p = withoutDate(p); save(p); } throw e; }
        p = withoutDate(p);
        save(p);
      }
      const r = await app.api("POST", "/me/partner", { code: p.code });
      const { hidden, ...rest } = withoutDate(p);
      save({ ...rest, done: true, status: r.status });
      if (r.status === "granted") {
        const until = new Date(r.until).toLocaleDateString(en() ? "en-GB" : "de-DE", { day: "numeric", month: "long", year: "numeric" });
        const el = bar(T(`Danke, dass du über ${esc(p.name)} gekommen bist: <b>${esc(r.plan)} ist aktiv</b> bis ${esc(until)}.`,
          `Thanks for coming via ${esc(p.name)}: <b>${esc(r.plan)} is active</b> until ${esc(until)}.`));
        setTimeout(() => el.remove(), 12000);
      }
    } catch (e) {
      // Unbekannter Code: vergessen. Sonst (Netz, Sitzung) beim nächsten Seitenaufruf erneut.
      if (e && e.status === 404) { try { localStorage.removeItem(KEY); } catch { /* egal */ } }
      // Endgültig abgelehnt (z. B. Alter, ungültige Angaben): nicht 30 Tage lang weiter versuchen
      else if (isFinal(e)) save({ ...withoutDate(p), done: true, status: "failed" });
      // Kein App-Konto und kein gemerktes Geburtsdatum: sagen, was fehlt, statt still zu scheitern
      // (außer der Hinweis wurde schon einmal geschlossen)
      else if (e && e.code === "BIRTHDATE_REQUIRED" && !p.hidden) {
        bar(T("Fast geschafft: Trag einmal dein Geburtsdatum im Profil unter Matching ein, dann ist dein Gratis-Monat Plus aktiv.",
          "Almost there: add your date of birth once in your profile under Matching, then your free month of Plus is active."),
          location.pathname.startsWith("/profil") ? null : { href: "/profil#matching", label: T("Zum Profil", "Go to profile") });
      }
    } finally { claiming = false; }
  }

  async function run() {
    await fromUrl();
    const p = load();
    if (!p || p.done) return;
    if (Date.now() - p.at > KEEP_MS) { try { localStorage.removeItem(KEY); } catch { /* egal */ } return; }
    if (signedIn()) { claim(p); return; }
    if (!p.hidden) {
      const onSignup = /^\/(mitglied-werden|login)/.test(location.pathname);
      bar(T(`Über ${esc(p.name)}: <b>${esc(offer(p))}</b> für dein neues Konto.`, `Via ${esc(p.name)}: <b>${esc(offer(p))}</b> for your new account.`),
        onSignup ? null : { href: "/mitglied-werden", label: T("Konto anlegen", "Create account") });
    }
    watchSignIn();
  }

  // Angemeldet: Angebotshinweis weg, Code einlösen
  const retry = () => {
    if (!signedIn()) return;
    const p = load();
    if (!p || p.done) return;
    document.querySelector(".xp-bar")?.remove();
    claim(p);
  };
  // Nach der E-Mail-Bestätigung landet die Sitzung im selben Tab erst kurz nach dem Laden im Speicher
  // (das storage-Ereignis kommt nur in anderen Tabs): auf die Anmeldung hören und ein paar Sekunden nachsehen.
  function watchSignIn() {
    let left = 5, found = false;
    const check = () => { if (found || !signedIn()) return false; found = true; retry(); return true; };
    const tick = () => { if (!check() && --left > 0) setTimeout(tick, 1000); };
    setTimeout(tick, 1000);
    const client = typeof sb !== "undefined" && sb && sb.auth ? sb : null;
    if (client) client.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN") setTimeout(check, 0); });
  }
  window.addEventListener("storage", (e) => { if (e.key === SB_TOKEN) retry(); });
  // Geburtsdatum im Matching-Reiter eingetragen (profil-matching.js): App-Konto da, jetzt einlösen
  document.addEventListener("xyntal:matching-profile", retry);
  // Registrierung (pages/login.js): Geburtsdatum für das erste App-Konto merken, gebunden an die
  // Supabase-ID des neuen Kontos und nur solange etwas offen ist. Wartet kurz auf fromUrl(), falls
  // das Formular abgeschickt wird, während der Partner-Link noch geprüft wird.
  let ready = Promise.resolve();
  const rememberBirthdate = async (date, userId) => {
    await Promise.race([ready, new Promise((r) => setTimeout(r, 3000))]);
    const p = load();
    if (p && !p.done && userId && /^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) save({ ...p, birthdate: String(date), birthdateFor: String(userId) });
  };
  window.XyntalPartner = { pending: () => { const p = load(); return p && !p.done ? p : null; }, offer, rememberBirthdate };
  ready = run().catch(() => {});
})();
