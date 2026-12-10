const panel = document.getElementById("auth-panel");
const form = document.getElementById("login");
const status = document.getElementById("status");
// Nach dem Login zurück zur gewünschten Seite – nur Pfade der eigenen Seite. ?next= ist ein Seitenname
// („preise“) oder mit „en/“ davor bzw. „en“ allein die englische Fassung (/en/preise, /en). Nur Kleinbuchstaben
// und Bindestrich: kein Punkt, kein zweiter Schrägstrich, kein Schema, kein fremder Host. Englisch nur für Seiten,
// die es unter /en gibt (wie EN_PAGES in hosting/daki/server.cjs), sonst die deutsche Adresse. null = kein Ziel.
const NEXT_EN_PAGES = new Set(["index", "matching", "demo", "preise", "unternehmen", "beta", "ueber-uns", "community", "mitglieder", "community-richtlinien", "kuendigen", "xchange", "kooperationen", "abzeichen", "entwickler", "designer", "gruender", "blog", "mitgruender-finden-leitfaden", "technischen-mitgruender-finden", "mitgruender-vereinbarung-klaeren", "xyntal-karte-erstellen-anleitung", "xyntal-karte-design-anleitung", "karten-vorlagen-nutzen-anleitung", "profilseite-gestalten-baukasten", "profilseite-elemente-frei-platzieren", "warteliste-domain-statistik-seite", "profilseite-mit-wirkung", "so-funktioniert-das-matching", "abzeichen-und-vertrauensstufe", "xchange-discord-community-anleitung", "claude-mit-xyntal-verbinden-mcp", "xyntal-app-installieren-mac-windows", "leute-einladen-und-praemien-bekommen"]);
function nextTarget(raw) {
  const m = /^(en\/)?([a-z-]{2,30})$/.exec(String(raw || ""));
  if (!m) return null;
  const english = !!m[1] || m[2] === "en";
  const page = m[2] === "en" ? "index" : m[2];
  if (page === "login") return null;
  if (english && NEXT_EN_PAGES.has(page)) return page === "index" ? "/en" : "/en/" + page;
  return "/" + page;
}
const NEXT_TARGET = nextTarget(new URLSearchParams(location.search).get("next"));
const HAS_NEXT = NEXT_TARGET !== null;
const NEXT = HAS_NEXT ? NEXT_TARGET : "profil";
// Admin-Bereich gibt es nur auf admin.xyntal.de (auf xyntal.com/.de ist /admin ein 404); lokal weiter unter /admin.
const ADMIN_TARGET = /^(xyntal\.com|www\.xyntal\.com|xyntal\.de|www\.xyntal\.de)$/.test(location.hostname) ? "https://admin.xyntal.de/" : "admin";
// Wohin nach der Anmeldung? Ein ausdrückliches ?next= gewinnt; sonst landen Admins im Adminbereich.
// needProfile: nur mit gelesener Profilzeile ein Ziel, sonst null. Beim bloßen Aufruf von /login nötig, denn
// ohne Profil schicken die Zielseiten (z. B. profil.js) zurück auf login – das wäre eine Endlosschleife.
async function landingPage({ needProfile = false } = {}) {
  if (HAS_NEXT && !needProfile) return NEXT;
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return needProfile ? null : NEXT;
    const { data } = await myProfile(session.user.id);
    if (!data) return needProfile ? null : NEXT;
    return !HAS_NEXT && data.is_admin === true ? ADMIN_TARGET : NEXT;
  } catch { return needProfile ? null : NEXT; }
}
const mfaForm = document.getElementById("mfa"), mfaStatus = document.getElementById("mfa-status");

// Zweiter Schritt: Code aus der Authenticator-App
function showMfa() {
  panel.dataset.mode = "mfa";
  for (const id of ["login", "signup", "signup-done", "auth-divider", "auth-options", "auth-note"]) document.getElementById(id).hidden = true;
  document.querySelector(".auth-switch").hidden = true;
  mfaForm.hidden = false;
  mfaForm.elements.code.focus();
}
(async () => {
  if (!sb) return;
  const back = new URLSearchParams(location.search + "&" + location.hash.slice(1));
  const { data: { session } } = await sb.auth.getSession();
  // Fehlertext aus der URL wird bewusst nicht angezeigt (manipulierbar); fester Text genügt
  if (back.has("error_description")) setStatus(status, "Die Anmeldung hat nicht geklappt. Bitte versuche es noch einmal.", "error");
  // Schon angemeldet (auch nach der Rückkehr vom Anbieter): gleich weiter, statt das Formular zu zeigen
  if (!session) return;
  const [pending, target] = await Promise.all([mfaPending(), landingPage({ needProfile: true })]);
  if (pending) showMfa();
  else if (target) location.replace(target);
})();
mfaForm.addEventListener("submit", (e) => {
  e.preventDefault();
  markFormField(mfaForm, "code");
  submitWith(mfaForm, mfaStatus, async (data) => {
    const code = (data.code || "").replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) {
      // Nur das Feld markieren; die Gesamtmeldung bleibt frei (submitWith hat sie gerade auf „Einen Moment …“ gesetzt)
      markFormField(mfaForm, "code", trLogin("Bitte gib den 6-stelligen Code aus deiner App ein."));
      mfaForm.elements.code.focus();
      setStatus(mfaStatus, "");
      return;
    }
    const factors = unwrap(await sb.auth.mfa.listFactors());
    const factor = (factors.totp || []).find((f) => f.status === "verified");
    if (!factor) throw new Error("Für dein Konto ist keine Authenticator-App eingerichtet.");
    try {
      unwrap(await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code }));
    } catch (err) {
      markFormField(mfaForm, "code", "", "mfa-status");
      mfaForm.elements.code.focus();
      throw err;
    }
    // Gemerkt wird nur nach dem echten Code. Klappt es nicht, ist die Anmeldung trotzdem fertig.
    if (data.remember) await rememberThisDevice().catch(() => {});
    location.href = await landingPage();
  });
});
document.getElementById("mfa-cancel").addEventListener("click", async (e) => {
  e.preventDefault();
  await sb.auth.signOut();
  location.href = "login";
});

renderAuthOptions(document.getElementById("auth-options"), { statusEl: status, redirectPath: NEXT }).then((shown) => {
  if (!mfaForm.hidden) return;
  providersShown = !!shown;
  showProviders(signupDone.hidden);
});
// Login-Fehler: jeweils am Feld (Text, aria-invalid, aria-describedby); die Meldung der Anmeldung steht im einen role="alert"-Container
const loginAlert = document.getElementById("login-alert");
const loginFieldErrors = { email: document.getElementById("login-email-error"), password: document.getElementById("login-password-error") };
const trLogin = (s) => (window.XyntalI18n ? window.XyntalI18n.t(s) : s);
function markLoginField(name, text = "", describedBy = "") {
  const input = form.elements[name], err = loginFieldErrors[name];
  err.textContent = text;
  err.hidden = !text;
  if (text || describedBy) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
  input.setAttribute("aria-describedby", describedBy || err.id);
}
// Gleiche Feldbindung für Registrierung und MFA: das Fehler-<p> heißt "<formid>-<feld>-error"
function markFormField(formEl, name, text = "", describedBy = "") {
  const input = formEl.elements[name], err = document.getElementById(`${formEl.id}-${name}-error`);
  if (!input || !err) return;
  err.textContent = text;
  err.hidden = !text;
  if (text || describedBy) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
  // Vorhandene Beschreibung des Feldes (z. B. Passwortstärke bei pw-strength) bleibt erhalten; jede ID nur einmal
  if (!("descBase" in input.dataset)) input.dataset.descBase = input.getAttribute("aria-describedby") || "";
  const ids = [...new Set([input.dataset.descBase, err.id].join(" ").split(/\s+/).filter(Boolean))];
  input.setAttribute("aria-describedby", describedBy || ids.join(" "));
  // Geburtsdatum: Das Feld ist versteckt, den Fehlerzustand tragen die drei Auswahlfelder
  if (input.type === "hidden") formEl.querySelectorAll("[data-birth]").forEach((el) => { if (text) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid"); });
}
form.addEventListener("submit", (e) => {
  e.preventDefault();
  markLoginField("email");
  markLoginField("password");
  setStatus(loginAlert, "");
  const values = formData(form);
  const texts = { email: trLogin("Bitte gib deine E-Mail-Adresse ein."), password: trLogin("Bitte gib dein Passwort ein.") };
  const missing = ["email", "password"].filter((f) => !values[f]);
  if (missing.length) {
    for (const f of missing) markLoginField(f, texts[f]);
    form.elements[missing[0]].focus();
    return;
  }
  submitWith(form, loginAlert, async (data) => {
    try {
      unwrap(await sb.auth.signInWithPassword({ email: data.email, password: data.password }));
    } catch (err) {
      markLoginField("email", "", "login-alert");
      markLoginField("password", "", "login-alert");
      form.elements.email.focus();
      throw err;
    }
    // 2FA-Prüfung und Ziel (Profilzeile für Admins) gleichzeitig statt nacheinander: spart eine Runde zum Server
    const [pending, target] = await Promise.all([mfaPending(), landingPage()]);
    if (pending) { setStatus(status, ""); showMfa(); return; }
    location.href = target;
  });
});

document.getElementById("forgot").addEventListener("click", async (e) => {
  e.preventDefault();
  const email = form.elements.email.value.trim();
  if (!email) {
    setStatus(status, "Gib oben deine E-Mail ein und klick dann noch einmal auf „Passwort vergessen?“.", "error");
    form.elements.email.focus();
    return;
  }
  setStatus(status, "Einen Moment …");
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: new URL("passwort-neu", location.href).href });
  if (error) setStatus(status, friendlyError(error), "error");
  else setStatus(status, "Falls es ein Konto mit dieser E-Mail gibt, ist ein Link zum Zurücksetzen unterwegs.", "ok");
});

// Passwort anzeigen oder verbergen (Auge im Feld)
document.querySelectorAll("[data-eye]").forEach((eye) => {
  const input = eye.parentElement.querySelector("input");
  eye.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    eye.setAttribute("aria-pressed", String(show));
    const label = show ? "Passwort verbergen" : "Passwort anzeigen";
    eye.setAttribute("aria-label", window.XyntalI18n ? window.XyntalI18n.t(label) : label);
    input.focus({ preventScroll: true });
  });
});

/* ---------- Bot-Schutz bei „Konto anlegen“ (Cloudflare Turnstile) ----------
   Nur mit turnstileSiteKey in config.js. Ohne Schlüssel wird nichts geladen und nichts mitgeschickt.
   Geprüft wird das Token im Server (Auth-Hook, supabase/functions/check-signup-captcha).
   Login, „Passwort vergessen?“ und die Anbieter-Buttons laufen ohne. */
const TURNSTILE_KEY = String((window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.turnstileSiteKey) || "").trim();
const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const CAPTCHA_WAIT = "Einen Moment, wir prüfen kurz, dass du kein Bot bist …";
const CAPTCHA_CONFIRM = "Bitte bestätige kurz, dass du kein Bot bist.";
const CAPTCHA_FAILED = "Die Sicherheitsprüfung hat nicht geklappt. Bitte versuch es noch einmal.";
const CAPTCHA_TIMEOUT_MS = 10000;
// interactive: Cloudflare zeigt gerade eine Rückfrage (Checkbox). onInteractive: meldet das dem wartenden Absenden.
const captcha = { box: document.getElementById("signup-captcha"), loading: null, widget: null, token: "", waiter: null, interactive: false, onInteractive: null };
// Wartet jemand auf das Token (Absenden läuft)? Dann jetzt Bescheid geben: Token oder "" bei Fehler
function captchaSettle(token) {
  captcha.token = token;
  const waiter = captcha.waiter;
  captcha.waiter = null;
  if (waiter) waiter(token);
}
// Skript von Cloudflare einmal laden; nach einem Fehler versucht es der nächste Aufruf erneut
function captchaScript() {
  if (!captcha.loading) {
    captcha.loading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = TURNSTILE_SRC;
      s.async = true;
      s.onload = () => (window.turnstile ? resolve() : reject(new Error("turnstile")));
      s.onerror = () => { s.remove(); reject(new Error("turnstile")); };
      document.head.append(s);
    }).catch((err) => { captcha.loading = null; throw err; });
  }
  return captcha.loading;
}
function captchaRender() {
  if (captcha.widget !== null || !captcha.box) return;
  captcha.box.hidden = false;
  captcha.widget = window.turnstile.render(captcha.box, {
    sitekey: TURNSTILE_KEY,
    action: "signup",
    // Menschen sehen in der Regel nichts; nur bei einer Rückfrage erscheint das Feld
    appearance: "interaction-only",
    theme: "dark",
    language: document.documentElement.lang === "en" ? "en" : "de",
    size: window.matchMedia("(max-width: 359px)").matches ? "compact" : "flexible",
    callback: (token) => captchaSettle(token),
    "before-interactive-callback": () => {
      captcha.interactive = true;
      captcha.box.classList.add("is-open");
      if (captcha.onInteractive) captcha.onInteractive(true);
    },
    "after-interactive-callback": () => {
      captcha.interactive = false;
      if (captcha.onInteractive) captcha.onInteractive(false);
    },
    // Abgelaufen (Token oder Rückfrage): Wer gerade wartet, bekommt die Fehlermeldung
    "expired-callback": () => captchaSettle(""),
    "timeout-callback": () => captchaSettle(""),
    "error-callback": () => { captchaSettle(""); return true; },
  });
}
// Sobald „Konto anlegen“ sichtbar ist: Skript laden und Widget einsetzen (mehrfach aufrufbar)
function captchaStart() {
  if (!TURNSTILE_KEY || !captcha.box) return Promise.resolve();
  // Erst nach i18n.js (defer), damit die Sprache der Seite feststeht
  const ready = document.readyState === "loading"
    ? new Promise((resolve) => document.addEventListener("DOMContentLoaded", resolve, { once: true }))
    : Promise.resolve();
  return ready.then(captchaScript).then(captchaRender);
}
// Token fürs Absenden. Ist noch keins da, kurz warten statt sofort zu scheitern.
// Die Frist gilt nur, solange Cloudflare nichts zeigt. Bei einer Rückfrage (Checkbox) wartet das
// Absenden ohne Frist, bis ein Token kommt, ein Fehler auftritt oder die Rückfrage abläuft.
// Kommt kein Token (Skript blockiert, Widget-Fehler, Frist oder Rückfrage abgelaufen), liefert die
// Funktion "" und die Registrierung läuft ohne Token weiter: Dann entscheidet der Server. Ist der
// Hook dort an, lehnt er ab (captcha_failed); ist er aus, sperrt ein gestörtes Widget niemanden aus.
async function captchaToken(statusEl) {
  if (!TURNSTILE_KEY) return "";
  if (captcha.token) return captcha.token;
  const token = await new Promise((resolve) => {
    let timer = null;
    const arm = (interactive) => {
      clearTimeout(timer);
      setStatus(statusEl, interactive ? CAPTCHA_CONFIRM : CAPTCHA_WAIT);
      timer = interactive ? null : setTimeout(() => captchaSettle(""), CAPTCHA_TIMEOUT_MS);
    };
    captcha.waiter = (t) => { clearTimeout(timer); captcha.onInteractive = null; resolve(t); };
    captcha.onInteractive = arm;
    arm(captcha.interactive);
    // Skript blockiert oder Widget lässt sich nicht einsetzen: nicht die ganze Zeit warten
    captchaStart().catch(() => captchaSettle(""));
  });
  setStatus(statusEl, "Einen Moment …");
  return token;
}
// Ein Token gilt nur einmal: nach jedem Versuch ein neues holen.
// Gibt es noch kein Widget (Skript ließ sich nicht laden), wird das Laden erneut versucht.
function captchaReset() {
  captcha.token = "";
  captcha.interactive = false;
  if (captcha.widget === null || !window.turnstile) {
    captchaStart().catch(() => { /* beim nächsten Absenden entscheidet wieder der Server */ });
    return;
  }
  captcha.box.classList.remove("is-open");
  try { window.turnstile.reset(captcha.widget); } catch { /* beim nächsten Absenden zeigt sich der Fehler */ }
}
// Sprache gewechselt: Widget in der neuen Sprache neu einsetzen
document.addEventListener("xyntal:lang", () => {
  if (captcha.widget === null || !window.turnstile) return;
  try { window.turnstile.remove(captcha.widget); } catch { /* egal */ }
  captcha.widget = null;
  captcha.token = "";
  captcha.interactive = false;
  captcha.box.classList.remove("is-open");
  try { captchaRender(); } catch { /* ohne Widget geht das Absenden ohne Token raus, der Server entscheidet */ }
});

/* ---------- Einloggen | Konto anlegen ---------- */
const signupForm = document.getElementById("signup"), signupStatus = document.getElementById("signup-status");
const signupDone = document.getElementById("signup-done");
const tabs = [...document.querySelectorAll(".auth-switch [data-mode]")];
let mode = "login";
// Anbieter-Buttons, „oder“ und Hinweis: nur zeigen, wenn Supabase welche liefert (providersShown)
let providersShown = false;
function showProviders(on) {
  for (const id of ["auth-options", "auth-divider", "auth-note"]) document.getElementById(id).hidden = !(on && providersShown);
}
// Beim Wechsel die Feldfehler beider Formulare zurücksetzen (Text, aria-invalid, aria-describedby)
function clearFieldErrors() {
  markLoginField("email");
  markLoginField("password");
  for (const f of ["name", "email", "password", "birthdate", "code"]) markFormField(signupForm, f);
}
function setMode(next, focus = false) {
  if (!mfaForm.hidden) return;
  const target = next === "signup" ? "signup" : "login";
  if (target !== mode) clearFieldErrors();
  mode = target;
  panel.dataset.mode = mode;
  // Anbieter-Buttons wandern zur sichtbaren Seite des Panels
  panel.querySelector(`.auth-pane--${mode}`).prepend(document.getElementById("auth-stack"));
  tabs.forEach((t) => {
    const on = t.dataset.mode === mode;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
  });
  form.hidden = mode !== "login";
  signupForm.hidden = mode !== "signup";
  signupDone.hidden = true;
  showProviders(true);
  document.querySelector("[data-legal-login]").hidden = mode !== "login";
  document.querySelector("[data-legal-signup]").hidden = mode !== "signup";
  const hash = mode === "signup" ? "#registrieren" : "";
  if (location.hash !== hash) history.replaceState(null, "", location.pathname + location.search + hash);
  if (focus) (mode === "signup" ? signupForm.elements.name : form.elements.email).focus();
  // Bot-Schutz erst laden, wenn das Registrierungsformular wirklich gezeigt wird
  if (mode === "signup") captchaStart().catch(() => { /* zeigt sich beim Absenden */ });
}
tabs.forEach((t) => t.addEventListener("click", () => setMode(t.dataset.mode, true)));
document.querySelector(".auth-switch").addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const next = mode === "login" ? "signup" : "login";
  setMode(next);
  tabs.find((t) => t.dataset.mode === next).focus();
});
document.querySelectorAll("[data-to]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); setMode(a.dataset.to, true); }));
if (/^#(registrieren|konto|signup)$/.test(location.hash) || new URLSearchParams(location.search).has("neu")) setMode("signup");

// Passwortstärke: Länge, Groß/klein, Zahl, Sonderzeichen
const LEVELS = ["Mindestens 8 Zeichen", "Schwach", "Okay", "Gut", "Stark"];
const pw = signupForm.elements.password, meter = document.getElementById("pw-strength");
pw.addEventListener("input", () => {
  const v = pw.value;
  let level = 0;
  if (v.length >= 8) {
    level = 1 + [/[a-z]/.test(v) && /[A-Z]/.test(v), /\d/.test(v), /[^A-Za-z0-9]/.test(v), v.length >= 12].filter(Boolean).length;
    level = Math.min(4, level);
  }
  meter.dataset.level = String(level);
  const label = LEVELS[level];
  meter.querySelector(".pw-label").textContent = window.XyntalI18n ? window.XyntalI18n.t(label) : label;
});

// Einladungscode (= Link-Name der einladenden Person): aus ?code= oder vom gemerkten Einladungslink vorbelegen
(() => {
  const field = signupForm.elements.code;
  if (!field) return;
  const ok = (v) => /^[a-z0-9äöü][a-z0-9äöü_-]{2,19}$/.test(v);
  let code = (new URLSearchParams(location.search).get("code") || "").trim().toLowerCase();
  if (!ok(code)) {
    try { const r = JSON.parse(localStorage.getItem("xyntal-ref-handle") || "null"); code = r && ok(r.handle || "") ? r.handle : ""; } catch { code = ""; }
  }
  if (ok(code)) field.value = code;
})();

// Geburtsdatum: Pflicht, ab 16 und taggenau. Die Prüfung im Server (handle_new_user, set_my_birthdate) gilt trotzdem.
const BIRTHDATE_TOO_YOUNG = "Xyntal ist ab 16 Jahren. Sobald du 16 wirst, bist du herzlich willkommen.";
function birthdateLimit() {
  const t = new Date();
  return [t.getFullYear() - 16, String(t.getMonth() + 1).padStart(2, "0"), String(t.getDate()).padStart(2, "0")].join("-");
}
function birthdateProblem(value) {
  const v = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return "Bitte gib dein Geburtsdatum an.";
  const [y, m, d] = v.split("-").map(Number);
  const real = new Date(Date.UTC(y, m - 1, d));
  if (real.getUTCFullYear() !== y || real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) return "Bitte gib ein gültiges Geburtsdatum an.";
  if (v > birthdateLimit()) return BIRTHDATE_TOO_YOUNG; // zukünftige Daten sind ebenfalls jünger als 16
  return "";
}
// Mit Prüfung: Fehlt das Feld einmal, soll das Modul hier nicht werfen – sonst wird der
// Submit-Handler darunter nie registriert und die Registrierung ist tot.
// Geburtsdatum aus drei Auswahlfeldern (Tag, Monat, Jahr) – login.html erklärt, warum kein <input type="date">.
// Ins versteckte Feld „birthdate“ kommt JJJJ-MM-TT, sobald alle drei gewählt sind, sonst leer.
// Monatsnamen stehen deutsch in den Optionen; i18n.js übersetzt sie wie jeden anderen Text.
const BIRTH_MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const birthSelects = () => [...signupForm.querySelectorAll("[data-birth]")];
(() => {
  const sel = (k) => signupForm.querySelector(`[data-birth="${k}"]`);
  const day = sel("d"), month = sel("m"), year = sel("y"), hidden = signupForm.elements.birthdate;
  if (!day || !month || !year || !hidden) return;
  const add = (el, value, text) => { const o = document.createElement("option"); o.value = value; o.textContent = text; el.append(o); };
  for (let d = 1; d <= 31; d++) add(day, String(d).padStart(2, "0"), String(d));
  BIRTH_MONTHS.forEach((name, i) => add(month, String(i + 1).padStart(2, "0"), name));
  const newest = Number(birthdateLimit().slice(0, 4));
  for (let y = newest; y >= newest - 100; y--) add(year, String(y), String(y));
  const sync = () => { hidden.value = day.value && month.value && year.value ? `${year.value}-${month.value}-${day.value}` : ""; };
  for (const el of [day, month, year]) el.addEventListener("change", () => { sync(); el.classList.toggle("is-empty", !el.value); });
  for (const el of [day, month, year]) el.classList.add("is-empty");
  sync();
})();

signupForm.addEventListener("submit", (e) => {
  e.preventDefault();
  submitWith(signupForm, signupStatus, async (d) => {
    if (d.company) return; // Bots füllen das versteckte Feld aus
    // Pro Feld eine Meldung; die Gesamtmeldung in #signup-status nennt den ersten Fehler
    const fieldErrors = {
      name: d.name.trim().length < 2 ? "Bitte gib deinen Namen an." : "",
      email: !d.email ? "Bitte gib deine E-Mail-Adresse ein." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim()) ? "Bitte gib eine gültige E-Mail-Adresse an." : "",
      password: !d.password ? "Bitte gib dein Passwort ein." : d.password.length < 8 ? "Dein Passwort braucht mindestens 8 Zeichen." : "",
      birthdate: birthdateProblem(d.birthdate),
    };
    const order = ["name", "email", "password", "birthdate"];
    for (const f of [...order, "code"]) markFormField(signupForm, f, fieldErrors[f] ? trLogin(fieldErrors[f]) : "");
    const first = order.find((f) => fieldErrors[f]);
    if (first) {
      // Gesamtmeldung nur bei mehr als einem leeren Pflichtfeld; bei einem Feld steht der Feldtext in der Meldung
      const empty = ["name", "email", "password"].filter((f) => !d[f]);
      if (empty.length > 1) throw new Error("Bitte gib Name, E-Mail und ein Passwort an.");
      if (first === "birthdate") (birthSelects().find((el) => !el.value) || birthSelects()[0])?.focus();
      else signupForm.elements[first].focus();
      throw new Error(fieldErrors[first]);
    }
    // Bot-Schutz: nur mit turnstileSiteKey; sonst bleibt captchaData leer und nichts wird mitgeschickt.
    // Auch ohne Token (Widget gestört) geht die Registrierung raus, der Auth-Hook entscheidet.
    const turnstileToken = await captchaToken(signupStatus);
    const captchaData = turnstileToken ? { turnstile_token: turnstileToken } : {};
    let response;
    try {
      response = await sb.auth.signUp({
        email: d.email.trim(), password: d.password,
        options: {
          data: { ...profileFrom({ name: d.name.trim() }), birthdate: d.birthdate, ...captchaData },
          emailRedirectTo: new URL(NEXT, location.href).href,
        },
      });
    } finally {
      captchaReset();
    }
    // Ablehnung durch den Auth-Hook: am festen Marker erkennen, nicht am HTTP-Status
    if (response.error && /captcha_failed/i.test(String(response.error.message || ""))) throw new Error(CAPTCHA_FAILED);
    const result = unwrap(response);
    // Supabase meldet bei schon vorhandener E-Mail keinen Fehler, sondern ein Konto ohne Identitäten
    if (result.user && result.user.identities && result.user.identities.length === 0) {
      throw new Error("Mit dieser E-Mail gibt es schon ein Konto. Logg dich ein oder setz dein Passwort zurück.");
    }
    // Einladungscode merken: eingelöst wird er, sobald die E-Mail bestätigt ist (account-menu.js)
    const code = String(d.code || "").trim().toLowerCase();
    if (/^[a-z0-9äöü][a-z0-9äöü_-]{2,19}$/.test(code)) {
      try { localStorage.setItem("xyntal-ref-handle", JSON.stringify({ handle: code, at: Date.now() })); } catch { /* geht auch ohne */ }
    }
    // Partner-Link offen (partner-link.js): Geburtsdatum fürs erste App-Konto merken, sonst kann
    // das Gratis-Plus nach der Anmeldung nicht eingelöst werden. Direkt im Speicher, falls das Skript fehlt.
    // Das Datum gilt nur für dieses neue Konto (Supabase-ID), partner-link.js prüft das vor dem Senden.
    const newUserId = result.user && result.user.id;
    if (window.XyntalPartner && window.XyntalPartner.rememberBirthdate) await window.XyntalPartner.rememberBirthdate(d.birthdate, newUserId);
    else if (newUserId) {
      try {
        const p = JSON.parse(localStorage.getItem("xyntal-partner") || "null");
        if (p && p.code && !p.done && /^\d{4}-\d{2}-\d{2}$/.test(String(d.birthdate || ""))) localStorage.setItem("xyntal-partner", JSON.stringify({ ...p, birthdate: String(d.birthdate), birthdateFor: String(newUserId) }));
      } catch { /* geht auch ohne */ }
    }
    if (result.session) { location.href = NEXT; return; }
    signupForm.hidden = true;
    showProviders(false);
    signupDone.querySelector("[data-signup-email]").textContent = d.email.trim();
    signupDone.hidden = false;
    panel.dataset.mode = "done";
    signupDone.focus();
  });
});

