// Gemeinsame Helfer für alle Xyntal-Seiten (Daten & Login über Supabase)

const sb = window.supabase
  ? window.supabase.createClient(window.XYNTAL_CONFIG.supabaseUrl, window.XYNTAL_CONFIG.supabaseKey,
      window.XyntalSession ? window.XyntalSession.clientOptions : undefined) // Sitzung gilt auf allen xyntal.com-Adressen (session-share.js)
  : null;

const PHASES = { idee: "Idee", nebenberuflich: "Nebenberuflich", vollzeit: "Vollzeit selbstständig", team: "Mit Team / Firma" };
const PROFILE_FIELDS = ["name", "headline", "about", "phase", "category", "offer", "seek", "linkedin", "instagram", "website", "is_public"];

// Supabase-Fehler in verständliches Deutsch übersetzen
function friendlyError(err) {
  const msg = (err && (err.message || err.error_description)) || String(err || "");
  const map = [
    // Schutzfilter der Datenbank (supabase/migrations/20261028150000_content_safety.sql)
    [/XYNTAL_MODERATION:beleidigung/, "Bitte bleib respektvoll: Dein Text enthält eine Beleidigung und wurde nicht gespeichert."],
    [/XYNTAL_MODERATION:scam/, "Dein Text sieht nach Betrug oder Spam aus (z. B. Geld- oder Gewinnversprechen) und wurde blockiert."],
    [/XYNTAL_MODERATION:link/, "Dieser Link ist aus Sicherheitsgründen nicht erlaubt (Kurzlinks, verschleierte Adressen oder Downloads). Nutze bitte die vollständige, normale Adresse."],
    [/XYNTAL_MODERATION:zu_viele_links/, "Bitte höchstens 5 Links pro Text."],
    [/XYNTAL_MODERATION:zu_schnell/, "Du sendest gerade sehr viele Nachrichten. Bitte warte einen Moment."],
    [/XYNTAL_MODERATION:wiederholung/, "Diese Nachricht hast du gerade schon mehrfach verschickt."],
    // Zusatzregeln (supabase/migrations/20261110100000_content_rules.sql)
    [/XYNTAL_MODERATION:abzocke/, "Dein Text sieht nach Abzocke aus (z. B. MLM, Krypto-Pump oder Werde-reich-Versprechen) und wurde blockiert."],
    [/XYNTAL_MODERATION:daten/, "Bitte keine Bankdaten wie eine IBAN öffentlich posten. Teile sie nur direkt per Nachricht."],
    [/XYNTAL_MODERATION:kontaktdaten/, "Bitte keine Telefonnummern, E-Mail-Adressen oder Messenger-Kontakte in Profil, Projekten oder Börse. Kontakt läuft über Xyntal, deine Website kannst du im Profil verlinken."],
    // Profil-Symbol (supabase/migrations/20261115120000_avatar_items.sql, guard_avatar_item)
    [/XYNTAL_AVATAR:locked/, "Dieses Symbol ist in deinem Profil noch nicht freigeschaltet."],
    [/XYNTAL_TIMEOUT/,"Das hat zu lange gedauert. Prüfe deine Verbindung und versuch es noch einmal."],
    [/bucket not found/i, "Der Bildspeicher ist noch nicht eingerichtet. Bitte versuch es später erneut."],
    [/payload too large|maximum allowed size|exceeded.*size/i, "Das Bild ist zu groß. Bitte wähle eine kleinere Datei."],
    [/mime type.*not supported|invalid.*mime/i, "Dieses Bildformat wird nicht unterstützt. Bitte wähle JPG, PNG oder WebP."],
    [/invalid login credentials/i, "E-Mail oder Passwort stimmt nicht."],
    [/email not confirmed/i, "Bitte bestätige zuerst deine E-Mail-Adresse – schau in dein Postfach."],
    [/user already registered|already been registered/i, "Mit dieser E-Mail gibt es schon ein Konto. Melde dich einfach an."],
    [/should contain at least one character of each/i, "Dein Passwort braucht Groß- und Kleinbuchstaben, eine Zahl und ein Sonderzeichen."],
    [/password should be at least|password.*(short|characters)/i, "Dein Passwort braucht mindestens 10 Zeichen."],
    [/weak.?password|pwned|leaked/i, "Dieses Passwort ist zu unsicher. Bitte wähle ein anderes."],
    [/rate limit|too many|security purposes/i, "Zu viele Versuche. Bitte warte kurz und versuch es dann noch einmal."],
    [/unable to validate email|invalid.*email/i, "Bitte gib eine gültige E-Mail-Adresse an."],
    [/same.?password|different from the old/i, "Das neue Passwort muss sich vom alten unterscheiden."],
    [/failed to fetch|network/i, "Keine Verbindung. Bitte prüfe dein Internet."],
    [/check constraint/i, "Ein Feld ist zu lang oder ungültig."],
    [/invalid totp|totp.*invalid|mfa.*(verification|challenge).*(failed|invalid)/i, "Der Code stimmt nicht. Nimm den aktuellen Code aus deiner Authenticator-App."],
    [/aal2|insufficient.*(aal|assurance)|2FA-Code/i, "Bitte bestätige zuerst deinen 2FA-Code."],
    [/reauthenticat|nonce/i, "Zur Sicherheit brauchen wir einen Bestätigungscode – schau in dein Postfach."],
    [/email.*(exists|taken|registered)|already.*email/i, "Diese E-Mail-Adresse wird schon von einem anderen Konto genutzt."],
    [/token has expired|invalid.*(otp|token)|otp.*(expired|invalid)/i, "Der Code ist falsch oder abgelaufen. Fordere einen neuen an."],
    [/unsupported phone provider|phone.*provider.*(disabled|not enabled)/i, "Die Anmeldung per SMS ist noch nicht eingerichtet."],
    [/provider is not enabled|unsupported provider/i, "Diese Anmeldung ist noch nicht eingerichtet."],
    [/manual linking is disabled/i, "Das Verknüpfen ist noch nicht eingerichtet."],
    [/identity is already linked/i, "Dieses Konto ist schon mit einem anderen Xyntal-Konto verknüpft."],
    [/sms|phone.*(invalid|not)/i, "Die SMS konnte nicht gesendet werden. Prüfe die Nummer."],
  ];
  for (const [re, text] of map) if (re.test(msg)) return text;
  return msg || "Da ist etwas schiefgelaufen. Bitte versuch es noch einmal.";
}

// Supabase-Antwort auspacken: Fehler werfen, sonst Daten zurückgeben
function unwrap({ data, error }) {
  if (error) throw new Error(friendlyError(error));
  return data;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function initials(name) {
  return (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
}

function normalizeUrl(u) {
  u = (u || "").trim();
  if (!u) return "";
  return /^https?:\/\//i.test(u) ? u : "https://" + u;
}

// Formular -> Objekt (Checkboxen als true/false; Passwörter unverändert, nur der Rest wird getrimmt)
function formData(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    out[el.name] = el.type === "checkbox" ? el.checked : el.type === "password" ? el.value : el.value.trim();
  }
  return out;
}

function fillForm(form, data) {
  for (const el of form.elements) {
    if (!el.name || !(el.name in data)) continue;
    if (el.type === "checkbox") el.checked = !!data[el.name];
    else el.value = data[el.name] ?? "";
  }
}

// Nur die Profilfelder, Links normalisiert
function profileFrom(data) {
  const p = {};
  for (const k of PROFILE_FIELDS) p[k] = k === "is_public" ? true : data[k] ?? "";
  for (const k of ["linkedin", "instagram", "website"]) p[k] = normalizeUrl(p[k]);
  if (!p.phase) p.phase = null;
  return p;
}

function setStatus(el, text, kind = "") {
  el.className = "form-status" + (kind ? " " + kind : "");
  el.textContent = text;
}

function requireFields(data, fields, message) {
  if (fields.some((f) => !data[f])) throw new Error(message);
}

// Formular mit Lade-Zustand absenden
async function submitWith(form, statusEl, fn) {
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  setStatus(statusEl, "Einen Moment …");
  try {
    await fn(formData(form));
  } catch (err) {
    setStatus(statusEl, friendlyError(err), "error");
  } finally {
    btn.disabled = false;
  }
}

// 2FA: Ist angemeldet, braucht aber noch den Code aus der Authenticator-App?
// Ein gemerktes Gerät (7 Tage, supabase/migrations/20261205120000_geraet_merken.sql) ersetzt den Code für diese Sitzung.
async function mfaPending() {
  try {
    if (!await mfaCodeMissing()) return false;
    return !await sessionTrusted();
  } catch { return false; }
}
// Hat die Sitzung den echten Code (aal2) noch nicht, obwohl das Konto 2FA hat? Passwort- und E-Mail-Änderungen
// brauchen ihn immer, auch auf einem gemerkten Gerät.
async function mfaCodeMissing() {
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  return !!data && data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

// Der Schlüssel des gemerkten Geräts liegt je Konto im Browser; die Datenbank kennt nur seinen Hash.
const TRUSTED_DEVICE_KEY = (uid) => `xyntal-2fa-geraet:${uid}`;
function storedDeviceToken(uid) {
  try { return localStorage.getItem(TRUSTED_DEVICE_KEY(uid)); } catch { return null; }
}
function storeDeviceToken(uid, token) {
  try {
    if (token) localStorage.setItem(TRUSTED_DEVICE_KEY(uid), token);
    else localStorage.removeItem(TRUSTED_DEVICE_KEY(uid));
  } catch { /* privater Modus: dann eben ohne Merken */ }
}
// Die Antwort gilt je Sitzung; eine neue Anmeldung (neue Sitzung) fragt neu.
let trustedFor = null;
// Gilt die 2FA dieser Sitzung über ein gemerktes Gerät? Löst den gespeicherten Schlüssel einmal für die Sitzung ein.
async function sessionTrusted() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return false;
  const sid = sessionIdOf(session.access_token);
  if (trustedFor && trustedFor.sid === sid) return trustedFor.ok;
  let ok = false;
  const asked = await sb.rpc("my_session_trusted");
  if (!asked.error && asked.data === true) ok = true;
  else if (!rpcMissing(asked)) {
    const token = storedDeviceToken(session.user.id);
    if (token) {
      const used = await sb.rpc("use_trusted_device", { p_token: token });
      ok = !used.error && used.data === true;
      // Abgelaufen, vergessen oder nach einer Passwort-/E-Mail-Änderung ungültig: Schlüssel weg.
      if (!used.error && used.data === false) storeDeviceToken(session.user.id, null);
    }
  }
  trustedFor = { sid, ok };
  return ok;
}
// Sitzungskennung aus dem Token (nur zum Zwischenspeichern der Antwort, nicht zur Prüfung).
function sessionIdOf(accessToken) {
  try {
    const part = String(accessToken || "").split(".")[1] || "";
    return JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/"))).session_id || null;
  } catch { return null; }
}
// Direkt nach dem Code: dieses Gerät 7 Tage merken.
async function rememberThisDevice() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return false;
  const res = await sb.rpc("trust_this_device");
  if (res.error || !res.data || !res.data.token) return false;
  storeDeviceToken(session.user.id, res.data.token);
  trustedFor = null;
  return true;
}
// Name der aktuellen Seite, z. B. "profil"
function pageName() {
  return location.pathname.replace(/^\/+/, "").replace(/\.html$/, "");
}
// Zur Code-Abfrage und danach zurück auf diese Seite
function mfaRedirect() {
  const page = pageName();
  if (page === "login") return Promise.resolve(null);  // dort wird der Code abgefragt
  location.replace(`login?mfa=1&next=${encodeURIComponent(/^[a-z-]{2,30}$/.test(page) ? page : "profil")}`);
  return new Promise(() => {});
}

// Fehlt die aufgerufene Datenbank-Funktion (noch)? PostgREST antwortet dann mit 404 und dem Code PGRST202.
// Nur dann fällt eine Abfrage auf ihren älteren Weg zurück; jeder andere Fehler bleibt ein Fehler.
function rpcMissing(res) {
  return !!(res && res.error) && (res.error.code === "PGRST202" || res.status === 404);
}

// Eigene Profilzeile mit allen Feldern, auch den internen (is_admin, is_premium, plan, is_beta_tester, banned,
// banned_until, review_locked). Die liefert nur get_my_profile(): Direkt aus der Tabelle liest ein Konto nur noch
// die Inhaltsspalten, select("*") scheitert dort mit 42501
// (supabase/migrations/20261203120000_profiles_spalten_authenticated.sql).
// Antwort wie maybeSingle(): { data: Zeile oder null, error }. Solange die Funktion in der Datenbank fehlt
// (Migration noch nicht eingespielt), liest die Seite wie bisher die ganze Zeile aus der Tabelle.
async function myProfile(uid) {
  const res = await sb.rpc("get_my_profile");
  if (rpcMissing(res)) return sb.from("profiles").select("*").eq("id", uid).maybeSingle();
  if (res.error) return { data: null, error: res.error };
  return { data: (Array.isArray(res.data) ? res.data[0] : res.data) || null, error: null };
}

// Eingeloggter Nutzer + Profil (oder null). Konten sind ohne Bewerbung sofort aktiv.
async function currentMember() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return null;
  if (await mfaPending()) return mfaRedirect();
  const { data: profile } = await myProfile(session.user.id);
  return profile ? { ...profile, email: session.user.email } : null;
}

function memberCard(m, opts = {}) {
  const links = [
    m.linkedin && `<a href="${esc(m.linkedin)}" target="_blank" rel="noopener nofollow">LinkedIn</a>`,
    m.instagram && `<a href="${esc(m.instagram)}" target="_blank" rel="noopener nofollow">Instagram</a>`,
    m.website && `<a href="${esc(m.website)}" target="_blank" rel="noopener nofollow">Website</a>`,
  ].filter(Boolean).join("");
  const tags = [PHASES[m.phase], m.category].filter(Boolean).map((t) => `<span class="tag">${esc(t)}</span>`).join("");
  return `
    <article class="member">
      <div class="member-head">
        ${avatar(m.name, "", m.avatar_path, m.avatar_item)}
        <div>
          <h3>${esc(m.name)}${m.is_verified === true ? ' <span class="verified-mark" role="img" aria-label="Verifiziertes Mitglied" title="Verifiziertes Mitglied"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.2 10.3 3.1 3.1 6.7-7"/></svg></span>' : ""}${m.is_admin === true ? ' <span class="member-admin-badge" aria-label="Admin">Admin</span>' : ""}</h3>
          <p class="member-headline">${esc(m.headline)}</p>
        </div>
      </div>
      ${tags ? `<div class="tags">${tags}</div>` : ""}
      ${m.about ? `<p class="member-about">${esc(m.about)}</p>` : ""}
      ${m.offer ? `<p class="member-kv"><span>Kann helfen bei</span>${esc(m.offer)}</p>` : ""}
      ${m.seek ? `<p class="member-kv"><span>Sucht</span>${esc(m.seek)}</p>` : ""}
      ${links ? `<div class="member-links">${links}</div>` : ""}
      ${opts.message ? `<a class="btn btn-small btn-ghost member-message" href="nachrichten?an=${esc(m.id)}">Nachricht schreiben</a>` : ""}
    </article>`;
}

// Navigation: "Login" bzw. "Mein Profil" anzeigen
(async () => {
  const slot = document.querySelector("[data-account]");
  if (!slot || !sb) return;
  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    slot.textContent = "Mein Profil";
    slot.href = "profil";
    slot.classList.remove("hide-sm");
  }
})();

// ---------- Anmeldung mit Google, Apple, Discord, LinkedIn und Telefonnummer ----------

const OAUTH_PROVIDERS = [
  {
    key: "google",
    label: "Mit Google fortfahren",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"/><path fill="#4285F4" d="M21.4 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.2-1 2.2-2.1 2.9l3.2 2.5c1.9-1.8 2.8-4.4 2.8-7.7z"/><path fill="#FBBC05" d="M6.2 14.3c-.2-.7-.4-1.4-.4-2.3s.1-1.6.4-2.3L3 7.3C2.4 8.7 2 10.3 2 12s.4 3.3 1 4.7l3.2-2.4z"/><path fill="#34A853" d="M12 21.8c2.6 0 4.8-.9 6.4-2.4l-3.2-2.5c-.9.6-2 1-3.2 1-2.5 0-4.6-1.7-5.4-3.9L3.4 16.4c1.6 3.2 4.9 5.4 8.6 5.4z"/></svg>',
  },
  {
    key: "apple",
    label: "Mit Apple fortfahren",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.5-1-2.5-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"/></svg>',
  },
  {
    key: "discord",
    label: "Mit Discord fortfahren",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.099.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>',
  },
  {
    key: "linkedin_oidc",
    provider: "linkedin_oidc",
    label: "Mit LinkedIn fortfahren",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#0A66C2" d="M20.4 2H3.6C2.7 2 2 2.7 2 3.6v16.8c0 .9.7 1.6 1.6 1.6h16.8c.9 0 1.6-.7 1.6-1.6V3.6c0-.9-.7-1.6-1.6-1.6zM8 19H5V9.5h3V19zM6.5 8.2c-1 0-1.7-.8-1.7-1.7s.8-1.7 1.7-1.7 1.7.8 1.7 1.7-.7 1.7-1.7 1.7zM19 19h-3v-4.6c0-1.1 0-2.5-1.5-2.5S12.8 13 12.8 14.3V19h-3V9.5h2.8v1.3h.1c.4-.7 1.4-1.5 2.8-1.5 3 0 3.5 2 3.5 4.5V19z"/></svg>',
  },
];

// Welche Anmeldewege sind in Supabase eingeschaltet?
async function authSettings() {
  try {
    const res = await fetch(window.XYNTAL_CONFIG.supabaseUrl + "/auth/v1/settings", {
      headers: { apikey: window.XYNTAL_CONFIG.supabaseKey },
    });
    return (await res.json()).external || {};
  } catch {
    return {};
  }
}

// "0171 1234567" -> "+491711234567"
function normalizePhone(p) {
  let n = (p || "").replace(/[\s\-/()]/g, "");
  if (n.startsWith("00")) n = "+" + n.slice(2);
  else if (n.startsWith("0")) n = "+49" + n.slice(1);
  return n;
}

// Rendert Google/Apple/Discord/LinkedIn-Buttons und den SMS-Code-Ablauf in `container`.
// checkConsent(): wirft einen Fehler, wenn die Einwilligung fehlt.
async function renderAuthOptions(container, { statusEl, redirectPath, checkConsent = () => {} }) {
  const enabled = await authSettings();
  const providers = OAUTH_PROVIDERS.filter((p) => enabled[p.key]);
  const phone = !!enabled.phone;
  if (!providers.length && !phone) return false;

  container.innerHTML = `
    ${providers.map((p) => `<button type="button" class="oauth-btn" data-provider="${p.provider || p.key}">${p.icon}<span>${p.label}</span></button>`).join("")}
    ${phone ? `
      <div class="phone-login">
        <div class="phone-step" data-step="number">
          <label>Mit Handynummer <span class="hint">Du bekommst einen Code per SMS.</span>
            <input type="tel" name="phone" autocomplete="tel" placeholder="0171 1234567">
          </label>
          <button type="button" class="btn btn-ghost" data-action="send-code">Code senden</button>
        </div>
        <div class="phone-step" data-step="code" hidden>
          <label>Code aus der SMS
            <input type="text" name="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="123456">
          </label>
          <button type="button" class="btn" data-action="verify-code">Bestätigen</button>
          <a href="#" class="text-link" data-action="change-number" style="font-size: 0.9rem">Andere Nummer</a>
        </div>
      </div>` : ""}
  `;
  container.hidden = false;

  const fail = (err) => setStatus(statusEl, friendlyError(err), "error");
  const redirectTo = new URL(redirectPath, location.href).href;

  container.querySelectorAll("[data-provider]").forEach((btn) => btn.addEventListener("click", async () => {
    try {
      checkConsent();
      setStatus(statusEl, "Du wirst weitergeleitet …");
      unwrap(await sb.auth.signInWithOAuth({ provider: btn.dataset.provider, options: { redirectTo } }));
    } catch (err) { fail(err); }
  }));

  if (phone) {
    const numberStep = container.querySelector('[data-step="number"]');
    const codeStep = container.querySelector('[data-step="code"]');
    const phoneInput = container.querySelector('input[name="phone"]');
    const otpInput = container.querySelector('input[name="otp"]');
    let number = "";

    container.querySelector('[data-action="send-code"]').addEventListener("click", async (e) => {
      try {
        checkConsent();
        number = normalizePhone(phoneInput.value);
        if (!/^\+\d{8,15}$/.test(number)) throw new Error("Bitte gib eine gültige Handynummer ein, z. B. 0171 1234567.");
        e.target.disabled = true;
        setStatus(statusEl, "Code wird gesendet …");
        unwrap(await sb.auth.signInWithOtp({ phone: number }));
        numberStep.hidden = true;
        codeStep.hidden = false;
        otpInput.focus();
        setStatus(statusEl, `Wir haben dir einen Code an ${number} geschickt.`, "ok");
      } catch (err) { fail(err); } finally { e.target.disabled = false; }
    });

    container.querySelector('[data-action="verify-code"]').addEventListener("click", async (e) => {
      try {
        const token = otpInput.value.replace(/\s/g, "");
        if (!/^\d{4,8}$/.test(token)) throw new Error("Bitte gib den Code aus der SMS ein.");
        e.target.disabled = true;
        setStatus(statusEl, "Einen Moment …");
        unwrap(await sb.auth.verifyOtp({ phone: number, token, type: "sms" }));
        location.href = redirectPath;
      } catch (err) { fail(err); } finally { e.target.disabled = false; }
    });

    container.querySelector('[data-action="change-number"]').addEventListener("click", (e) => {
      e.preventDefault();
      codeStep.hidden = true;
      numberStep.hidden = false;
      setStatus(statusEl, "");
    });
  }
  return true;
}

// ---------- Community: gemeinsame Helfer ----------

function timeAgo(ts) {
  const s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60) return "gerade eben";
  if (s < 3600) return `vor ${Math.floor(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.floor(s / 3600)} Std.`;
  if (s < 7 * 86400) { const d = Math.floor(s / 86400); return d === 1 ? "gestern" : `vor ${d} Tagen`; }
  return new Date(ts).toLocaleDateString(document.documentElement.lang === "en" ? "en-GB" : "de-DE", { day: "numeric", month: "short", year: "numeric" });
}

// Text sicher ausgeben, Zeilenumbrüche und Links erhalten
function richText(s) {
  return esc(s)
    .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, '<a href="$1" target="_blank" rel="noopener noreferrer nofollow">$1</a>')
    .replace(/\n/g, "<br>");
}

// Jede Person bekommt einen festen Farbverlauf (wie in der App)
function avatarTone(name) {
  let h = 0;
  for (const c of String(name || "")) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return "av-" + ((h % 6) + 1);
}

// item: Profil-Symbol (profiles.avatar_item, Katalog in avatar-items.js). Foto hat Vorrang; ohne Foto und mit
// bekanntem Symbol zeigen wir das SVG, sonst die Initialen.
function avatar(name, cls = "", path = "", item = "") {
  const safePath = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|gif|webp|mp4|webm)$/.test(path || "") ? path : "";
  const symbol = !safePath && window.AVATAR_ITEMS && Object.prototype.hasOwnProperty.call(window.AVATAR_ITEMS, item || "") ? window.AVATAR_ITEMS[item] : null;
  return `<div class="avatar ${avatarTone(name)} ${esc(cls)}${symbol ? " avatar-symbol" : ""}" ${safePath ? `data-avatar-path="${esc(safePath)}"` : ""} aria-hidden="true">${symbol ? symbol.svg : `<span>${esc(initials(name))}</span>`}</div>`;
}

// Was dem eigenen Konto zum vollen Zugang fehlt (my_profile_review(), supabase/migrations/20261208120000_ohne_freischaltung.sql):
// null = nichts, "email", "banned", "birthdate" (fehlt), "underage" (unter 16), "unknown" (Abfrage gescheitert oder
// Funktion fehlt). Einmal je Seitenaufruf; nach dem Eintragen des Geburtsdatums lädt die Seite neu.
let accessCheck = null;
function myAccessProblem() {
  if (!sb) return Promise.resolve("unknown");
  if (!accessCheck) {
    accessCheck = sb.rpc("my_profile_review").then((res) => {
      if (res.error) return "unknown";
      const r = Array.isArray(res.data) ? res.data[0] : res.data;
      return r ? r.problem || null : "unknown";
    }, () => "unknown");
  }
  return accessCheck;
}

// Wer schaut gerade? { me, isMember (aktives Mitglied), canAct (Konto, nicht abgelehnt), isAdmin, problem }
// Aktives Mitglied: nicht abgelehnt, nicht gesperrt, bestätigt und ab 16 – dieselbe Regel wie is_active_member()
// in der Datenbank. Der Profilstatus 'pending' sperrt nichts mehr. problem: siehe myAccessProblem(), dazu "rejected".
// canAct reicht für Projekte anlegen und Nachrichten schreiben (siehe supabase/018_open_projects_messages.sql)
async function viewer() {
  const me = await currentMember();
  if (!me) return { me, isMember: false, canAct: false, isAdmin: false, problem: null };
  const banned = me.banned === true && (!me.banned_until || new Date(me.banned_until) > new Date());
  let problem = me.status === "rejected" ? "rejected" : banned ? "banned" : await myAccessProblem();
  // Ohne Antwort der Datenbank: nicht abgelehnt und nicht gesperrt reicht für die Oberfläche (der Server prüft selbst)
  if (problem === "unknown") problem = null;
  const isMember = !problem;
  return { me, isMember, canAct: me.status !== "rejected", isAdmin: !!me.is_admin, problem };
}

// Hinweisbox für Gäste und Konten, denen noch etwas fehlt
// open: true = die Funktion braucht nur ein Konto, kein aktives Mitglied
// Fehlt nur das Geburtsdatum, steht der Hinweis schon oben auf der Seite (birthdateBanner) – hier dann nichts.
function accessNotice(v, what, { open = false } = {}) {
  if (v.isMember || (open && v.canAct)) return "";
  if (v.me) {
    const problem = v.problem || (v.me.status === "rejected" ? "rejected" : "other");
    if (problem === "birthdate") return "";
    if (problem === "rejected") return `<div class="notice">Dein Konto kann die Community gerade nicht nutzen. Bei Fragen schreib uns gern eine E-Mail.</div>`;
    if (problem === "banned") return `<div class="notice">Dein Konto ist gesperrt. Solange die Sperre läuft, kannst du hier nichts schreiben. Bei Fragen schreib uns gern eine E-Mail.</div>`;
    if (problem === "underage") return `<div class="notice">Xyntal ist ab 16 Jahren. Sobald du 16 bist, kannst du hier ${what}.</div>`;
    if (problem === "email") return `<div class="notice">Bestätige noch deine E-Mail-Adresse über den Link in unserer Mail. Danach kannst du ${what}.</div>`;
    return `<div class="notice">Deinem Konto fehlt noch etwas. <a class="text-link" href="profil">In deinem Profil</a> siehst du, was.</div>`;
  }
  return `<div class="notice">Du siehst hier, was Mitglieder öffentlich geteilt haben. <a class="text-link" href="login#registrieren">Lege ein Konto an</a> oder <a class="text-link" href="login">logg dich ein</a>, um ${what}${open ? " zu können" : " und alles zu sehen"}.</div>`;
}

// Geburtsdatum fehlt (z. B. neues Konto über Google oder Apple): auf jeder Seite oben ein Hinweis mit dem Weg
// dorthin. Ohne Datum ist das Konto nicht aktiv; mit Datum ab 16 sofort voll nutzbar. Nicht auf /profil (dort steht
// das Formular selbst), nicht auf /login und nicht eingebettet (z. B. /meine-karte?embed=1 im Profil).
(async () => {
  if (!sb || /^(profil|login|passwort-neu|admin)$/.test(pageName())) return;
  if (window.self !== window.top || new URLSearchParams(location.search).has("embed")
      || document.documentElement.classList.contains("mk-embed")) return;
  const { data: { session } } = await sb.auth.getSession();
  if (!session || (await myAccessProblem()) !== "birthdate") return;
  const main = document.querySelector("main");
  if (!main || document.querySelector("[data-birthdate-banner]")) return;
  const box = document.createElement("div");
  box.className = "wrap narrow";
  box.dataset.birthdateBanner = "";
  box.innerHTML = `<div class="notice" role="status"><strong>Noch ein Schritt:</strong> Trag dein Geburtsdatum ein, dann kannst du Xyntal voll nutzen. <a class="text-link" href="profil#birthdate-form">Jetzt eintragen</a></div>`;
  const head = main.querySelector(":scope > .page-head");
  if (head) head.after(box); else main.prepend(box);
})();

// Navigation: Link zu Nachrichten mit Zähler ungelesener Nachrichten
(async () => {
  const link = document.querySelector("[data-messages]");
  if (!link || !sb) return;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return;
  link.hidden = false;
  // Ungelesen zählt der App-Server (dieselben Gespräche wie in der App, app-api.js);
  // ohne App-Sitzung im Browser bleibt der Link ohne Zahl.
  try {
    const app = JSON.parse(localStorage.getItem("xyntal-app-session") || "null");
    if (!app || app.sb !== session.user.id || !(Date.parse(app.expiresAt) > Date.now())) return;
    const api = (window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.appApiUrl) || "https://api.xyntal.de";
    const res = await fetch(`${api}/conversations`, { headers: { authorization: `Bearer ${app.token}` } });
    if (!res.ok) return;
    const list = ((await res.json()).data || {}).conversations || [];
    const count = list.filter((c) => !c.archived).reduce((n, c) => n + (c.unread || 0), 0);
    if (count) link.innerHTML = `Nachrichten <span class="badge">${count}</span>`;
  } catch { /* ohne Zahl */ }
})();

// Handy-Menü und aktive Seite in der Kopfzeile: account-menu.js (läuft auf allen Seiten)
