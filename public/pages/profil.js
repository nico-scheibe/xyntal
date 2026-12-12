const form = document.getElementById("profile");
const status = document.getElementById("status");
const birthdateForm = document.getElementById("birthdate-form");
let me = null;

// Geburtsdatum: Pflicht, ab 16 und taggenau (wie login.js; die Prüfung im Server gilt trotzdem)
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
  if (v > birthdateLimit()) return BIRTHDATE_TOO_YOUNG;
  return "";
}

// Begrüßung nach der Tageszeit des Nutzers (lokale Uhrzeit), bei jedem Besuch eine andere
const GREETINGS = {
  night: ["Noch wach,", "Späte Schicht,", "Gute Nacht,", "Nachteule,"],
  morning: ["Guten Morgen,", "Moin,", "Schön, dass du da bist,", "Frisch in den Tag,"],
  day: ["Hallo,", "Schönen Tag,", "Hey,", "Willkommen zurück,"],
  evening: ["Guten Abend,", "Schönen Abend,", "Feierabend,", "Hey,"],
};
// Die Begrüßung wechselt nie, während sie schon zu sehen ist: Die KI-Begrüßung wird im Hintergrund
// für den nächsten Aufruf geholt und erst dann gezeigt (passend zu Sprache, Wochentag und Tageszeit).
const dayPart = (h) => (h < 5 ? "night" : h < 11 ? "morning" : h < 18 ? "day" : h < 23 ? "evening" : "night");
const greetLang = () => (window.XyntalI18n ? window.XyntalI18n.get() : document.documentElement.lang === "en" ? "en" : "de");
const greetSlot = () => { const d = new Date(); return `${greetLang()}|${d.getDay()}|${dayPart(d.getHours())}`; };
const greetStore = (key, val) => {
  try { return val === undefined ? localStorage.getItem(key) : localStorage.setItem(key, val); } catch { return null; }
};
let greetText = "";   // gezeigte KI-Begrüßung (schon in der richtigen Sprache)
let greetAsked = false;
let greetFixed = "";
function greeting() {
  if (greetText) return greetText;
  if (greetFixed) return greetFixed;
  // Vorgeholte KI-Begrüßung für genau diesen Moment? Dann die nehmen, einmalig.
  try {
    const saved = JSON.parse(greetStore("xy-greet-ai") || "null");
    if (saved && saved.slot === greetSlot() && saved.text) {
      greetStore("xy-greet-ai", "");
      return (greetText = saved.text);
    }
  } catch {}
  const list = GREETINGS[dayPart(new Date().getHours())];
  let i = Math.floor(Math.random() * list.length);
  const last = sessionStorage.getItem("xy-greet");
  if (list.length > 1 && list[i] === last) i = (i + 1) % list.length;
  sessionStorage.setItem("xy-greet", list[i]);
  return (greetFixed = list[i]);
}
// Einmal pro Seitenaufruf eine KI-Begrüßung für den NÄCHSTEN Aufruf vorholen (nur Uhrzeit und
// Wochentag gehen mit, kein Name). Die sichtbare Begrüßung bleibt unverändert.
function askAiGreeting() {
  if (greetAsked || !window.XyntalApp) return;
  greetAsked = true;
  const now = new Date();
  const slot = greetSlot();
  window.XyntalApp.api("POST", "/ai/greeting", { hour: now.getHours(), weekday: now.getDay() }, { silent: true })
    .then((d) => {
      const g = d && typeof d.greeting === "string" ? d.greeting.trim() : "";
      if (!g || g.length > 40 || g === greetText) return;
      greetStore("xy-greet-ai", JSON.stringify({ slot, text: g }));
    })
    .catch(() => {});
}
// Sprache gewechselt: feste Begrüßung übersetzt zeigen, KI-Begrüßung in der neuen Sprache vorholen
document.addEventListener("xyntal:lang", () => {
  const text = document.querySelector("#hello [data-greet]");
  if (!text) return;
  greetText = "";
  greetAsked = false;
  text.removeAttribute("data-no-i18n");
  text.textContent = window.XyntalApp ? window.XyntalApp.t(greeting()) : greeting();
  askAiGreeting();
});

function render(m) {
  birthdateForm.hidden = true; // wird in explainAccess wieder eingeblendet, wenn das Datum fehlt
  const g = greeting();
  document.getElementById("hello").innerHTML = `<span data-greet${greetText ? " data-no-i18n" : ""}>${esc(g)}</span> <em>${esc((m.name || "").trim().split(/\s+/)[0] || "du")}</em>`;
  askAiGreeting();
  const fresh = new URLSearchParams(location.search).has("neu");
  let notice = "";
  // Gesperrt (Bann aus dem App-Admin): Profil und Karte sind eingefroren und für andere unsichtbar
  const banned = m.banned === true && (!m.banned_until || new Date(m.banned_until) > new Date());
  for (const el of form.elements) el.disabled = banned;
  if (banned) {
    const until = m.banned_until ? new Date(m.banned_until).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
    notice = `<div class="notice"><strong>Dein Konto ist gesperrt${until ? ` bis ${until}` : ""}.</strong> Solange die Sperre läuft, kannst du Profil und Karte nicht ändern, und andere sehen sie nicht. Bei Fragen melde dich per E-Mail.</div>`;
  } else if (m.status === "rejected") {
    notice = `<div class="notice">Dein Konto kann die Community gerade nicht nutzen. Bei Fragen schreib uns gern eine E-Mail.</div>`;
  } else {
    // Füllt explainAccess: was dem Konto noch fehlt, sonst (nur direkt nach der Anmeldung) die Begrüßung
    notice = `<div class="notice" data-access-notice hidden></div>`;
  }
  if (!m.headline && !banned) {
    notice = `<div class="notice"><strong>Tipp:</strong> Schreib in einem Satz, woran du arbeitest – so finden dich die richtigen Leute. <a class="text-link" href="#profile">Zu Profil &amp; Links</a></div>` + notice;
  }
  document.getElementById("notice").innerHTML = notice;
  if (m.status !== "rejected" && !banned) explainAccess(fresh);
  document.getElementById("preview").innerHTML = `<div class="members-grid" style="grid-template-columns: 1fr; margin-top: 0">${memberCard(m)}</div>`;
  renderOverview();
}

// Was dem Konto zum vollen Zugang noch fehlt (my_profile_review(), supabase/migrations/20261208120000_ohne_freischaltung.sql).
// Eine Freischaltung gibt es nicht: Bestätigtes Konto + Geburtsdatum ab 16 = alles nutzbar.
const ACCESS_HINTS = {
  birthdate: "<strong>Noch ein Schritt:</strong> Trag unten dein Geburtsdatum ein, dann kannst du Xyntal voll nutzen. <a class=\"text-link\" href=\"#birthdate-form\">Zum Geburtsdatum</a>",
  underage: "Xyntal ist ab 16 Jahren. Sobald du 16 bist, kannst du alles nutzen. Bis dahin sehen andere dein Profil nicht.",
  email: "Bestätige noch deine E-Mail-Adresse über den Link in unserer Mail. Danach kannst du Xyntal voll nutzen.",
};
const ACCESS_WELCOME = "<strong>Willkommen bei Xyntal!</strong> Du kannst sofort loslegen: <a class=\"text-link\" href=\"mitglieder\">Mitglieder entdecken und anschreiben</a>. Projekte legst du in der Xyntal-App an.";
// undefined = noch unbekannt, null = nichts fehlt, sonst der Grund aus my_profile_review()
let access;
async function explainAccess(fresh) {
  const box = document.querySelector("[data-access-notice]");
  if (!box) return;
  try {
    const { data, error } = await sb.rpc("my_profile_review");
    if (error) throw error;
    const r = Array.isArray(data) ? data[0] : data;
    if (!r) return;
    access = r.problem || null;
    renderOverview();
    // Fehlendes Geburtsdatum: Formular zeigen, unabhängig vom Profilstatus
    if (access === "birthdate") {
      birthdateForm.elements.birthdate.max = birthdateLimit();
      birthdateForm.hidden = false;
      if (location.hash === "#birthdate-form") fromHash();
    }
    const html = ACCESS_HINTS[access] || (fresh && !access ? ACCESS_WELCOME : "");
    box.innerHTML = html;
    box.hidden = !html;
  } catch {
    // ohne die Migration oder offline: kein Hinweis
  }
}

// ---------- Registerkarten: Übersicht · Profil & Links · Xyntal-Karte · Matching · Tarif & Rechnungen · Sicherheit ----------
// Die Gruppentitel in der Seitenleiste sind keine Tabs (kein data-tab, aria-hidden).
const tabs = [...document.querySelectorAll("[data-tab]")];
const TABS = tabs.map((b) => b.dataset.tab);
// Überschrift über den Reitern: in der Übersicht die Begrüßung (#hello), sonst der Name des Reiters.
// So gibt es in jeder Ansicht genau eine sichtbare h1.
const TAB_TITLES = { profil: "Profil & Links", karte: "Xyntal-Karte", designs: "Profil-Designs", matching: "Matching", persoenlich: "Persönliche Angaben", rechnungen: "Tarif & Rechnungen", sicherheit: "Sicherheit" };
function selectTab(name, { focus = false, push = true } = {}) {
  if (!TABS.includes(name)) name = "uebersicht";
  for (const b of tabs) {
    const on = b.dataset.tab === name;
    b.setAttribute("aria-selected", on ? "true" : "false");
    b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
  }
  for (const p of document.querySelectorAll("[data-panel]")) p.hidden = p.dataset.panel !== name;
  const title = document.getElementById("panel-title");
  document.querySelector("[data-head-overview]").hidden = name !== "uebersicht";
  title.hidden = name === "uebersicht";
  if (!title.hidden && title.textContent !== TAB_TITLES[name]) title.textContent = TAB_TITLES[name];
  if (push && location.hash !== `#${name}`) history.replaceState(null, "", `#${name}`);
  if (name === "karte") openCardEditor();
  if (name === "matching" && window.openMatchingTab) window.openMatchingTab();
  if (name === "sicherheit") renderSecurity();
  if (name === "rechnungen" && window.openBillingTab) window.openBillingTab();
  if (name === "persoenlich" && window.openPersonalTab) window.openPersonalTab();
  if (name === "designs" && window.openDesignsTab) window.openDesignsTab();
}
// weiter unten gewechselt: zum Anfang der neuen Registerkarte springen
function toTabsTop() {
  const bar = document.querySelector(".ptabs");
  const top = bar.parentElement.getBoundingClientRect().top + scrollY - 84;
  if (scrollY > top) scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
tabs.forEach((b) => b.addEventListener("click", () => { selectTab(b.dataset.tab); toTabsTop(); }));
document.querySelector(".ptabs").addEventListener("keydown", (e) => {
  const i = tabs.findIndex((b) => b.getAttribute("aria-selected") === "true");
  const j = e.key === "ArrowRight" || e.key === "ArrowDown" ? i + 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
  if (j === null) return;
  e.preventDefault();
  selectTab(TABS[(j + tabs.length) % tabs.length], { focus: true });
  toTabsTop();
});
// #karte, #sicherheit … oder ein Element darin (z. B. #avatar-form). Ohne Hash: Übersicht.
// #links (früher ein eigener Reiter) ist der Abschnitt „Deine Links“ in Profil & Links.
function fromHash() {
  let id = "";
  try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* kaputter Hash: Übersicht */ }
  if (TABS.includes(id)) { selectTab(id, { push: false }); return true; }
  const el = id && document.getElementById(id);
  const panel = el && el.closest("[data-panel]");
  selectTab(panel ? panel.dataset.panel : "uebersicht", { push: false });
  if (!el) return false;
  // eingeklapptes Formular (E-Mail, Passwort) gleich aufklappen
  const toggle = document.querySelector(`[data-sec-toggle][aria-controls="${CSS.escape(id)}"]`);
  if (toggle) setFold(toggle, true, { focus: false });
  const target = toggle ? toggle.closest(".sec-item") : el.hidden ? panel || el : el;
  requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
  return false;
}
// Kacheln und Checkliste der Übersicht sind gewöhnliche Links (#matching …): Reiter wechseln und nach oben
window.addEventListener("hashchange", () => { if (fromHash()) toTabsTop(); });

// Aus Discord („Connect Xyntal“ des Bots): profil?verbinden=discord. Der Wunsch übersteht die
// Anmeldung (login führt zurück auf profil) und startet dort die Verknüpfung (connectFromDiscord),
// höchstens 30 Minuten lang.
const CONNECT_KEY = "xyntal-verbinden";
const CONNECT_MAX_MS = 30 * 60 * 1000;
if (new URLSearchParams(location.search).get("verbinden") === "discord") {
  try { sessionStorage.setItem(CONNECT_KEY, String(Date.now())); } catch {}
  history.replaceState(null, "", "profil#sicherheit");
}

// Nicht angemeldet: zur Anmeldung und danach zurück auf den Reiter (profil#designs …). login.js kennt in ?next=
// nur Seitennamen, darum merkt sich der Reiter hier (nur Namen aus TABS, höchstens 30 Minuten).
const RETURN_KEY = "xyntal-profil-reiter";
function toLogin() {
  let id = "";
  try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* kaputter Hash */ }
  try {
    if (TABS.includes(id) && id !== "uebersicht") sessionStorage.setItem(RETURN_KEY, JSON.stringify({ tab: id, at: Date.now() }));
  } catch { /* ohne Rücksprung */ }
  location.href = "login?next=profil";
}
(() => {
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(RETURN_KEY) || "null"); sessionStorage.removeItem(RETURN_KEY); } catch { /* egal */ }
  if (!location.hash && saved && TABS.includes(saved.tab) && Date.now() - Number(saved.at) < CONNECT_MAX_MS) {
    history.replaceState(null, "", `${location.pathname}${location.search}#${saved.tab}`);
  }
})();

// Nach dem Bestätigungslink kann die Sitzung einen Moment brauchen
setTimeout(async () => {
  me = await currentMember();
  if (!me) { toLogin(); return; }
  fillForm(form, me);
  render(me);
  setupAvatarEditor(me, updated => { me = updated; render(me); });
  renderXcard();
  loadOverview();
  fromHash();
  focusField();
  discordReturn();
  connectFromDiscord();
  // Vom Bestätigungslink der E-Mail-Änderung: Sicherheit zeigt, ob noch ein Link fehlt (renderSecurity)
  if (emailBack) { history.replaceState(null, "", "profil#sicherheit"); selectTab("sicherheit", { push: false }); }
}, 300);

// ---------- Xyntal-Karte ----------
let cardLink = "";
const VALID_HANDLE = /^[a-z0-9äöü][a-z0-9äöü_-]{2,19}$/;
async function renderXcard() {
  const text = document.querySelector("[data-xcard-text]"), view = document.querySelector("[data-xcard-view]"), copy = document.querySelector("[data-xcard-copy]");
  view.hidden = copy.hidden = true;
  try {
    const card = unwrap(await sb.rpc("get_my_card"));
    // Der Handle landet in Links: nur, was dem Muster der Wunsch-Links entspricht (wie u.js, card-builder.js)
    const handle = VALID_HANDLE.test(card && card.handle || "") ? card.handle : "";
    pov.card = card ? { handle, isPublic: !!(handle && card.is_public) } : null;
    renderOverview();
    if (!card) { text.textContent = "Du hast noch keine Karte. Gestalte sie unten – dann kannst du dir auch deinen Link xyntal.com/deinname sichern."; return; }
    if (handle && card.is_public) {
      text.innerHTML = `Dein öffentliches Profil: <b data-no-i18n>xyntal.com/${esc(card.handle)}</b> – mit deiner Karte, deinen Profilangaben sowie deinen öffentlichen Projekten und Anzeigen.`;
      cardLink = `https://xyntal.com/${card.handle}`;
      view.href = `/${card.handle}`; view.hidden = copy.hidden = false;
    } else if (card.handle) {
      // Seit Karten immer öffentlich sind: nur noch, bis die Karte einmal neu gespeichert ist (oder ein Admin sie ausgeblendet hat).
      text.innerHTML = `Dein Link <b data-no-i18n>xyntal.com/${esc(card.handle)}</b> führt zu deinem Profil, sobald du deine Karte unten einmal speicherst.`;
    } else {
      text.textContent = "Deine Karte ist gespeichert. Sichere dir unten noch deinen Link xyntal.com/deinname.";
    }
  } catch { text.textContent = "Gestalte deine Karte und sichere dir deinen Link xyntal.com/deinname."; }
}
document.querySelector("[data-xcard-copy]").addEventListener("click", async (e) => {
  try { await navigator.clipboard.writeText(cardLink); e.target.textContent = "Kopiert ✓"; }
  catch { e.target.textContent = cardLink; }
  setTimeout(() => { e.target.textContent = "Link kopieren"; }, 2000);
});
// Der Karten-Editor (/meine-karte) läuft eingebettet und passt seine Höhe an
const frame = document.querySelector("[data-xcard-frame]");
function openCardEditor() {
  if (frame.src) return;
  frame.addEventListener("load", () => {
    const doc = frame.contentDocument;
    if (!doc) return;
    const fit = () => { frame.style.height = `${Math.ceil(doc.documentElement.scrollHeight)}px`; };
    fit();
    new ResizeObserver(fit).observe(doc.body);
  });
  frame.src = "meine-karte?embed=1";
}
window.addEventListener("message", (e) => {
  if (e.origin === location.origin && e.data && e.data.type === "xyntal-card-saved") renderXcard();
});

// Aus dem Karten-Editor („Profil ergänzen“): profil?feld=headline#profile springt zum ersten fehlenden Feld
// (Schlüssel wie my_card_effects().profile.missing, 20261210120000_karten_effekte.sql)
function focusField() {
  const params = new URLSearchParams(location.search);
  const name = { headline: "headline", about: "about", offer_seek: "offer", link: "linkedin" }[params.get("feld")];
  if (!params.has("feld")) return;
  params.delete("feld");
  history.replaceState(null, "", location.pathname + (params.toString() ? `?${params}` : "") + location.hash);
  const input = name && form.elements[name];
  if (!input) return;
  selectTab("profil", { push: false });
  requestAnimationFrame(() => { input.scrollIntoView({ block: "center" }); input.focus({ preventScroll: true }); });
}

// Profil gerade vollständig und der Freischalt-Moment im Karten-Editor noch nicht gezeigt: Hinweis in der Statuszeile.
// Gemerkt wird der Moment erst im Editor (mark_card_effects_seen), nicht hier.
async function cardEffectsHint() {
  try {
    const fx = unwrap(await sb.rpc("my_card_effects"));
    if (!fx || fx.premium === true || fx.blocked === true || !fx.profile || fx.profile.reached !== true) return;
    if (Array.isArray(fx.seen) && fx.seen.includes("profile")) return;
    const link = document.createElement("a");
    link.className = "text-link"; link.href = "#karte"; link.textContent = "Zur Karte →";
    status.append(" ", document.createTextNode("Profil vollständig – auf deiner Karte warten 2 neue Effekte."), " ", link);
  } catch { /* ohne Hinweis geht es auch */ }
}

// ---------- Profil speichern ----------
form.addEventListener("submit", (e) => {
  e.preventDefault();
  submitWith(form, status, async (data) => {
    requireFields(data, ["name", "headline"], "Name und „Woran arbeitest du?“ dürfen nicht leer sein.");
    // Ausdrückliche Spaltenliste: ein leeres select() verlangt alle Spalten und scheitert, seit ein Konto die
    // internen nicht mehr direkt liest (20261203120000_profiles_spalten_authenticated.sql). Zurück kommen die
    // gespeicherten Felder und der Status (die Automatik in der Datenbank kann ihn beim Speichern ändern).
    const updated = unwrap(await sb.from("profiles").update(profileFrom(data)).eq("id", me.id)
      .select("id, name, headline, about, phase, category, offer, seek, linkedin, instagram, website, is_public, status").single());
    me = { ...me, ...updated };
    fillForm(form, me);
    render(me);
    setStatus(status, "Gespeichert.", "ok");
    cardEffectsHint();
  });
});

// ---------- Geburtsdatum nachtragen (einmal; danach prüft die Datenbank das Profil neu) ----------
birthdateForm.addEventListener("submit", (e) => {
  e.preventDefault();
  submitWith(birthdateForm, birthdateForm.querySelector(".form-status"), async (data) => {
    const problem = birthdateProblem(data.birthdate);
    if (problem) { birthdateForm.elements.birthdate.focus(); throw new Error(problem); }
    unwrap(await sb.rpc("set_my_birthdate", { p_birthdate: data.birthdate }));
    await birthdateSaved(data.birthdate);
    setStatus(status, "Geburtsdatum gespeichert.", "ok");
  });
});
// Nach set_my_birthdate (hier oder im Reiter „Persönliche Angaben“): App-Konto, Anzeige und Zugang nachziehen
async function birthdateSaved(day) {
  // Dasselbe Datum gilt fürs App-Konto (Matching) – sonst fragt der Matching-Reiter noch einmal
  if (window.XyntalApp) window.XyntalApp.session({ birthdate: day }).then(() => {}, () => {});
  if (typeof window.showPersonalBirth === "function") window.showPersonalBirth(day);
  const fresh = unwrap(await myProfile(me.id));
  if (!fresh) throw new Error("Dein Profil ließ sich nicht neu laden. Bitte lade die Seite neu.");
  me = { ...me, ...fresh };
  render(me);
}

document.getElementById("logout").addEventListener("click", async () => {
  await sb.auth.signOut();
  location.href = "./";
});

// ---------- Übersicht: Profilstärke und Kacheln ----------
// Nur aus Daten, die die Seite ohnehin hat: das eigene Profil (me), die Karte (get_my_card),
// die 2FA-Stufe der Sitzung und die Matching-Angaben des App-Kontos (still im Hintergrund,
// wie die Sperrliste – ohne 2FA-Abfrage; scheitert das, bleibt der Matching-Schritt offen).
// Zeichengrenzen wie bei den Profil-Symbolen (Hinweis #avatar-items-hint).
// matching: undefined = (noch) unbekannt, null = nicht eingerichtet, sonst das App-Profil.
const pov = { card: undefined, matching: undefined, mfa: undefined };
const longEnough = (v, n) => String(v || "").trim().length >= n;
const POV_STEPS = [
  ["#avatar-form", "Profilbild hochladen", (m) => !!m.avatar_path],
  ["#profile", "In einem Satz sagen, woran du arbeitest", (m) => longEnough(m.headline, 10)],
  ["#profile", "Mehr über dich und dein Vorhaben erzählen", (m) => longEnough(m.about, 40)],
  ["#profile", "Eintragen, wobei du helfen kannst oder was du suchst", (m) => longEnough(m.offer, 10) || longEnough(m.seek, 10)],
  ["#profile", "LinkedIn oder Website eintragen", (m) => longEnough(m.linkedin, 8) || longEnough(m.website, 8)],
];
const matchingDone = (p) => !!p && ["skills", "goals"].every((k) => Array.isArray(p[k]) && p[k].length > 0) && !!p.collaborationIntent && !!p.availability;
const PLAN_NAMES = { Start: "Free" };
const ACCESS_STATES = { birthdate: ["Geburtsdatum fehlt", "open"], underage: ["Ab 16 Jahren", "open"], email: ["E-Mail bestätigen", "open"] };

function setTile(name, html, kind = "") {
  const el = document.querySelector(`[data-pov-status="${name}"]`);
  if (!el) return;
  el.className = "pov-tile-status" + (kind ? ` is-${kind}` : "");
  el.innerHTML = html;
}
function renderOverview() {
  if (!me) return;
  // Kacheln
  const banned = me.banned === true && (!me.banned_until || new Date(me.banned_until) > new Date());
  const state = banned ? ["Gesperrt", "open"] : me.status === "rejected" ? ["Eingeschränkt", "open"]
    : access === undefined ? null : access ? ACCESS_STATES[access] || null : ["Voll aktiv", "ok"];
  setTile("profil", state ? esc(state[0]) : "", state ? state[1] : "");
  if (pov.card !== undefined) {
    if (!pov.card) setTile("karte", "Noch keine Karte", "open");
    else if (pov.card.isPublic) setTile("karte", `<span>Öffentlich unter</span> <b data-no-i18n>xyntal.com/${esc(pov.card.handle)}</b>`, "ok");
    else setTile("karte", pov.card.handle ? "Noch nicht öffentlich" : "Noch kein eigener Link", "open");
  }
  const view = document.querySelector("[data-pov-view]");
  view.hidden = !(pov.card && pov.card.isPublic);
  if (!view.hidden) view.href = `/${pov.card.handle}`;
  if (pov.matching !== undefined) {
    if (matchingDone(pov.matching)) setTile("matching", "Angaben vollständig", "ok");
    else setTile("matching", pov.matching ? "Angaben unvollständig" : "Noch nicht eingerichtet", "open");
  }
  setTile("rechnungen", me.plan ? `<span>Tarif:</span> <b data-no-i18n>${esc(PLAN_NAMES[me.plan] || me.plan)}</b>` : "");
  if (pov.mfa !== undefined) setTile("sicherheit", pov.mfa ? "2FA ist eingeschaltet" : "2FA ist ausgeschaltet", pov.mfa ? "ok" : "open");

  // Profilstärke: Matching zählt immer mit, die Zahl der Schritte ist fest. Solange die Angaben
  // unbekannt sind (lädt noch oder der App-Server antwortet nicht), gilt der Schritt als offen –
  // die Zahl kann nur steigen, und „vollständig“ steht da erst, wenn es sicher ist.
  const steps = POV_STEPS.map(([href, text, test]) => ({ href, text, done: test(me) }));
  steps.push({ href: "#matching", text: pov.matching === undefined ? "Matching-Angaben prüfen" : "Matching-Angaben ausfüllen", done: matchingDone(pov.matching) });
  const open = steps.filter((s) => !s.done);
  const pct = Math.round(((steps.length - open.length) / steps.length) * 100);
  const box = document.querySelector("[data-pov-strength]");
  box.querySelector("[data-pov-pct]").textContent = `${pct} %`;
  const bar = box.querySelector("[data-pov-bar]");
  bar.setAttribute("aria-valuenow", String(pct));
  bar.firstElementChild.style.width = `${pct}%`;
  box.querySelector("[data-pov-text]").textContent = open.length
    ? "Je vollständiger dein Profil, desto leichter finden dich die richtigen Leute. Das fehlt noch:"
    : "Dein Profil ist vollständig. So finden dich die richtigen Leute am leichtesten.";
  const list = box.querySelector("[data-pov-steps]");
  list.hidden = !open.length;
  list.innerHTML = open.map((s) => `<li><a href="${s.href}"><span>${esc(s.text)}</span><span class="pov-arrow" aria-hidden="true">→</span></a></li>`).join("");
  box.hidden = false;
}
async function loadOverview() {
  // 2FA: steht in der Sitzung, kein eigener Aufruf nötig
  sb.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
    if (data && pov.mfa === undefined) { pov.mfa = data.nextLevel === "aal2"; renderOverview(); }
  }, () => {});
  // Matching kommt vom App-Server; bis dahin (und wenn er nicht antwortet) bleibt der Schritt offen
  const X = window.XyntalApp;
  try {
    if (!X) throw new Error("ohne App-Anbindung");
    const s = await X.session({ silent: true });
    const { profile } = await X.api("GET", `/users/${encodeURIComponent(s.userId)}`, undefined, { silent: true });
    if (pov.matching === undefined) pov.matching = profile || null;
  } catch (err) {
    // Noch kein App-Konto: Matching ist schlicht nicht eingerichtet. Alles andere bleibt unbekannt.
    if (err && err.code === "BIRTHDATE_REQUIRED" && pov.matching === undefined) pov.matching = null;
  }
  renderOverview();
}
// Der Matching-Reiter hat geladen oder gespeichert (profil-matching.js)
document.addEventListener("xyntal:matching-profile", (e) => {
  pov.matching = (e.detail && e.detail.profile) || null;
  renderOverview();
});

// ---------- Sicherheit ----------
// E-Mail und Passwort: eine Zeile mit dem aktuellen Stand, das Formular klappt erst auf Klick auf.
function setFold(button, open, { focus = true } = {}) {
  const fold = document.getElementById(button.getAttribute("aria-controls"));
  fold.hidden = !open;
  button.setAttribute("aria-expanded", open ? "true" : "false");
  button.textContent = open ? "Schließen" : button.dataset.label;
  if (!open || !focus) return;
  const first = [...fold.querySelectorAll("input")].find((i) => !i.closest("[hidden]"));
  if (first) first.focus();
}
for (const b of document.querySelectorAll("[data-sec-toggle]")) {
  b.addEventListener("click", () => setFold(b, b.getAttribute("aria-expanded") !== "true"));
}
const statusOf = (root) => root.querySelector(".form-status");
const PROVIDERS = { email: "E-Mail und Passwort", google: "Google", apple: "Apple", linkedin_oidc: "LinkedIn", linkedin: "LinkedIn", discord: "Discord", phone: "Handynummer (SMS)" };
let secUser = null;
// Zurück vom Bestätigungslink einer E-Mail-Änderung (profil?email=1). Supabase will zwei Klicks (bisherige und
// neue Adresse); nach dem ersten hängt es nur „message=…“ an, bei einem kaputten Link „error_description=…“.
// Gleich beim Laden lesen, bevor supabase-js den Hash leert.
let emailBack = new URLSearchParams(location.search).has("email")
  ? { failed: !!(new URLSearchParams(location.search).get("error_description") || new URLSearchParams(location.hash.slice(1)).get("error_description")) }
  : null;

async function renderSecurity() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return;
  secUser = user;
  document.querySelector("[data-sec-email]").textContent = user.email || "keine";
  const pending = document.querySelector("[data-sec-email-pending]");
  const to = user.new_email ? `<b data-no-i18n>${esc(user.new_email)}</b>` : "";
  const note = emailBack && emailBack.failed ? "Dieser Bestätigungslink ist abgelaufen oder wurde schon benutzt. Gib die neue Adresse bitte noch einmal ein, dann schicken wir dir neue Links."
    : emailBack && to ? `Ein Link ist bestätigt. Klick jetzt noch den Link in deinem anderen Postfach, dann wechselt deine Adresse zu ${to}.`
    : emailBack ? `Geschafft: Deine E-Mail-Adresse ist jetzt <b data-no-i18n>${esc(user.email || "")}</b>.`
    : to ? `Änderung zu ${to} wartet auf Bestätigung. Klick dazu die Links in beiden Postfächern, an deiner bisherigen und an der neuen Adresse.` : "";
  pending.hidden = !note;
  pending.innerHTML = note;
  // Passwort: ändern oder (bei Google/SMS) neu festlegen
  const providers = [...new Set((user.identities || []).map((i) => i.provider))];
  const hasPw = providers.includes("email");
  document.querySelector("[data-pw-state]").textContent = hasPw ? "Festgelegt" : "Noch kein Passwort festgelegt";
  const pwToggle = document.querySelector('[data-sec-toggle][aria-controls="sec-password"]');
  pwToggle.dataset.label = hasPw ? "Ändern" : "Festlegen";
  if (pwToggle.getAttribute("aria-expanded") !== "true") pwToggle.textContent = pwToggle.dataset.label;
  document.querySelector("[data-pw-none]").hidden = hasPw;
  document.querySelector("[data-pw-current]").hidden = !hasPw;
  document.querySelector("[data-sec-methods]").innerHTML = (providers.length ? providers : ["email"]).map((p) =>
    `<li><span class="sec-dot" aria-hidden="true"></span>${esc(PROVIDERS[p] || p)}${p === "email" && user.email ? ` <span class="hint" data-no-i18n>· ${esc(user.email)}</span>` : ""}${p === "phone" && user.phone ? ` <span class="hint" data-no-i18n>· +${esc(user.phone)}</span>` : ""}</li>`).join("");
  renderDiscordLink(user);
  renderMfa();
}

// Discord verknüpfen: Daran erkennt der Xchange-Discord den Tarif (Abfrage xchange_plans,
// Migration 20261121120000) und vergibt die Rollen. Braucht im Konto-Server
// GOTRUE_SECURITY_MANUAL_LINKING_ENABLED.
const discordStatus = document.querySelector("[data-discord-status]");
const discordLinkBtn = document.querySelector("[data-discord-link]");
const discordUnlinkBtn = document.querySelector("[data-discord-unlink]");
async function renderDiscordLink(user) {
  const identities = user.identities || [];
  const linked = identities.some((i) => i.provider === "discord");
  const offered = linked || !!(await authSettings()).discord;
  document.querySelector("[data-discord-row]").hidden = !offered || (linked && identities.length < 2);
  document.querySelector("[data-discord-hint]").hidden = !offered || linked;
  discordLinkBtn.hidden = linked;
  // Die letzte Anmeldemethode lässt sich nicht trennen.
  discordUnlinkBtn.hidden = !linked || identities.length < 2;
}
discordLinkBtn.addEventListener("click", async () => {
  try {
    setStatus(discordStatus, "Du wirst zu Discord weitergeleitet …");
    unwrap(await sb.auth.linkIdentity({ provider: "discord", options: { redirectTo: new URL("profil?discord=1#sicherheit", location.href).href } }));
  } catch (err) { setStatus(discordStatus, friendlyError(err), "error"); }
});
discordUnlinkBtn.addEventListener("click", async () => {
  try {
    const identity = ((secUser && secUser.identities) || []).find((i) => i.provider === "discord");
    if (!identity) return;
    unwrap(await sb.auth.unlinkIdentity(identity));
    await renderSecurity();
    setStatus(discordStatus, "Discord ist getrennt. Deine Rollen auf dem Xchange-Server fallen beim nächsten Abgleich weg.", "ok");
  } catch (err) { setStatus(discordStatus, friendlyError(err), "error"); }
});
// Aus Discord gekommen: Sicherheit öffnen und die Verknüpfung von selbst starten. Ist Discord
// schon verknüpft, sagt der Status das; bietet der Konto-Server Discord nicht an, bleibt der Hinweis.
async function connectFromDiscord() {
  let wanted = false;
  try {
    const since = Number(sessionStorage.getItem(CONNECT_KEY));
    wanted = since > 0 && Date.now() - since < CONNECT_MAX_MS;
    sessionStorage.removeItem(CONNECT_KEY);
  } catch {}
  if (!wanted) return;
  selectTab("sicherheit", { push: false });
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return;
  if ((user.identities || []).some((i) => i.provider === "discord")) {
    setStatus(discordStatus, "Discord ist schon verknüpft. Drück auf dem Xchange-Server auf „Check again“, dann bekommst du deine Rollen.", "ok");
  } else if ((await authSettings()).discord) {
    discordLinkBtn.click();
  }
}

// Zurück von Discord: Sicherheit öffnen und sagen, ob es geklappt hat.
function discordReturn() {
  const query = new URLSearchParams(location.search);
  if (!query.has("discord")) return;
  const failed = query.get("error_description") || new URLSearchParams(location.hash.slice(1)).get("error_description");
  selectTab("sicherheit", { push: false });
  if (failed) {
    history.replaceState(null, "", "profil#sicherheit");
    setStatus(discordStatus, friendlyError({ message: failed }), "error");
  } else {
    setStatus(discordStatus, "Discord ist verknüpft. Tippe auf dem Xchange-Server /lounge, dann bekommst du deine Rollen sofort.", "ok");
  }
}

// Passwort, E-Mail und „2FA ausschalten“ brauchen den echten Code aus der App (aal2), auch auf einem Gerät, das
// sich die Anmeldung 7 Tage merkt. true: Der Code ist bestätigt (oder das Konto hat keine 2FA), es kann weitergehen.
// false: Das Codefeld ist jetzt zu sehen; das Mitglied gibt den Code ein und schickt noch einmal ab.
async function freshCode(row, statusEl) {
  if (!await mfaCodeMissing()) { row.hidden = true; return true; }
  const input = row.querySelector("input");
  const code = (input.value || "").replace(/\s/g, "");
  if (row.hidden || !/^\d{6}$/.test(code)) {
    row.hidden = false;
    input.focus();
    setStatus(statusEl, "Zur Sicherheit: Gib den 6-stelligen Code aus deiner Authenticator-App ein und bestätige noch einmal.");
    return false;
  }
  const factor = (unwrap(await sb.auth.mfa.listFactors()).totp || []).find((f) => f.status === "verified");
  if (!factor) throw new Error("Für dein Konto ist keine Authenticator-App eingerichtet.");
  unwrap(await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code }));
  input.value = "";
  row.hidden = true;
  return true;
}

// E-Mail ändern (Bestätigungslink an die neue Adresse)
const emailForm = document.getElementById("sec-email");
emailForm.addEventListener("submit", (e) => {
  e.preventDefault();
  submitWith(emailForm, statusOf(emailForm), async (data) => {
    const email = (data.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Bitte gib eine gültige E-Mail-Adresse an.");
    if (secUser && email === (secUser.email || "").toLowerCase()) throw new Error("Das ist schon deine aktuelle E-Mail-Adresse.");
    if (!await freshCode(emailForm.querySelector("[data-fresh-code]"), statusOf(emailForm))) return;
    unwrap(await sb.auth.updateUser({ email }, { emailRedirectTo: new URL("profil?email=1#sicherheit", location.href).href }));
    emailForm.reset();
    emailBack = null;
    await renderSecurity();
    setStatus(statusOf(emailForm), "Fast geschafft: Wir haben dir zwei Links geschickt, einen an deine bisherige und einen an die neue Adresse. Erst wenn du beide bestätigt hast, gilt die neue Adresse.", "ok");
  });
});

// Passwort ändern: aktuelles Passwort prüfen, dann neues setzen
const pwForm = document.getElementById("sec-password");
const nonceRow = pwForm.querySelector("[data-pw-nonce]");
// Passwort-Stärke und Anforderungen (password-rules.js); Supabase setzt dieselben Mindestregeln durch
let pwAccountEmail = "", pwAccountName = "";
const pwRules = window.XyntalPassword
  ? window.XyntalPassword.attach(pwForm.elements.password, document.getElementById("sec-pw-strength"),
      { email: () => pwAccountEmail, name: () => pwAccountName })
  : { shout() {}, update() {} };
sb.auth.getUser().then(({ data }) => {
  const u = data?.user;
  pwAccountEmail = u?.email || "";
  pwAccountName = u?.user_metadata?.full_name || u?.user_metadata?.name || "";
  pwRules.update();
}).catch(() => {});
pwForm.addEventListener("submit", (e) => {
  e.preventDefault();
  submitWith(pwForm, statusOf(pwForm), async (data) => {
    if (window.XyntalPassword && !window.XyntalPassword.allMet(data.password, pwAccountEmail, pwAccountName)) {
      pwRules.shout();
      throw new Error("Dein Passwort erfüllt noch nicht alle Anforderungen.");
    }
    if ((data.password || "").length < 10) throw new Error("Das neue Passwort braucht mindestens 10 Zeichen.");
    if (data.password !== data.password2) throw new Error("Die beiden neuen Passwörter stimmen nicht überein.");
    const check = unwrap(await sb.rpc("verify_my_password", { p_password: data.current || "" }));
    if (check === "wrong") throw new Error("Dein aktuelles Passwort stimmt nicht.");
    if (check === "limit") throw new Error("Zu viele Versuche. Bitte warte 15 Minuten.");
    if (!await freshCode(pwForm.querySelector("[data-fresh-code]"), statusOf(pwForm))) return;
    const attrs = { password: data.password };
    if (!nonceRow.hidden && data.nonce) attrs.nonce = data.nonce.trim();
    const { error } = await sb.auth.updateUser(attrs);
    if (error && /reauthenticat/i.test(error.message || "") && nonceRow.hidden) {
      unwrap(await sb.auth.reauthenticate());
      nonceRow.hidden = false;
      pwForm.elements.nonce.focus();
      setStatus(statusOf(pwForm), "Zur Sicherheit haben wir dir einen Code per E-Mail geschickt. Gib ihn ein und klick noch einmal auf „Passwort speichern“.");
      return;
    }
    if (error) throw new Error(friendlyError(error));
    pwForm.reset(); nonceRow.hidden = true;
    await renderSecurity();
    setStatus(statusOf(pwForm), "Dein Passwort ist geändert.", "ok");
  });
});

// Zwei-Faktor-Anmeldung mit Authenticator-App (TOTP)
const mfaBox = document.getElementById("sec-2fa");
const mfaState = mfaBox.querySelector("[data-mfa-state]"), mfaStatus = mfaBox.querySelector("[data-mfa-status]");
const mfaStart = mfaBox.querySelector("[data-mfa-start]"), mfaOff = mfaBox.querySelector("[data-mfa-off]");
const mfaSetup = mfaBox.querySelector("[data-mfa-setup]");
const mfaForget = mfaBox.querySelector("[data-mfa-forget]"), mfaOffCode = mfaBox.querySelector("[data-mfa-off-code]");
let mfaFactor = null, enrolling = null;

async function renderMfa() {
  try {
    const data = unwrap(await sb.auth.mfa.listFactors());
    mfaFactor = (data.totp || []).find((f) => f.status === "verified") || null;
  } catch (err) { mfaState.textContent = friendlyError(err); return; }
  mfaState.innerHTML = mfaFactor
    ? `<span class="sec-badge on">Aktiv</span> Beim Login fragen wir nach dem Code aus deiner App.`
    : `<span class="sec-badge">Aus</span> Dein Konto ist nur mit Passwort bzw. Login-Anbieter geschützt.`;
  mfaStart.hidden = !!mfaFactor || !mfaSetup.hidden;
  mfaOff.hidden = !mfaFactor;
  // Gemerkte Geräte (7 Tage ohne Code): Anzahl und „vergessen“. Fehlt die Funktion noch, bleibt es weg.
  const trusted = mfaFactor ? await sb.rpc("my_trusted_devices") : { data: 0 };
  const count = !trusted.error && typeof trusted.data === "number" ? trusted.data : 0;
  mfaForget.hidden = count === 0;
  if (count > 0) mfaState.append(" ", count === 1 ? "Ein Gerät ist für 7 Tage gemerkt." : "Mehrere Geräte sind für 7 Tage gemerkt.");
  pov.mfa = !!mfaFactor;
  renderOverview();
}
mfaStart.addEventListener("click", async () => {
  mfaStart.disabled = true;
  setStatus(mfaStatus, "Einen Moment …");
  try {
    // alte, nie bestätigte Versuche aufräumen
    const all = unwrap(await sb.auth.mfa.listFactors()).all || [];
    for (const f of all) if (f.factor_type === "totp" && f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id });
    enrolling = unwrap(await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `Xyntal ${new Date().toISOString().slice(0, 10)}` }));
    // Supabase liefert das SVG roh (teils mit „data:…,“ davor) – sauber kodieren, sonst bricht z. B. ein „#“ das Bild
    let qr = (enrolling.totp.qr_code || "").trim();
    const raw = qr.startsWith("<svg") ? qr : /^data:image\/svg\+xml;(utf-?8|charset=utf-?8),\s*</i.test(qr) ? qr.slice(qr.indexOf(",") + 1) : "";
    if (raw) qr = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw)}`;
    mfaSetup.querySelector("[data-mfa-qr]").src = qr;
    mfaSetup.querySelector("[data-mfa-secret]").textContent = (enrolling.totp.secret || "").replace(/(.{4})/g, "$1 ").trim();
    mfaSetup.hidden = false; mfaStart.hidden = true;
    setStatus(mfaStatus, "");
    mfaSetup.elements.code.focus();
  } catch (err) {
    setStatus(mfaStatus, friendlyError(err), "error");
  } finally { mfaStart.disabled = false; }
});
mfaSetup.addEventListener("submit", (e) => {
  e.preventDefault();
  submitWith(mfaSetup, mfaStatus, async (data) => {
    const code = (data.code || "").replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) throw new Error("Bitte gib den 6-stelligen Code aus deiner App ein.");
    unwrap(await sb.auth.mfa.challengeAndVerify({ factorId: enrolling.id, code }));
    enrolling = null; mfaSetup.reset(); mfaSetup.hidden = true;
    await renderMfa();
    setStatus(mfaStatus, "2FA ist eingeschaltet. Ab jetzt fragen wir beim Login nach dem Code aus deiner App.", "ok");
  });
});
mfaSetup.querySelector("[data-mfa-cancel]").addEventListener("click", async () => {
  if (enrolling) { try { await sb.auth.mfa.unenroll({ factorId: enrolling.id }); } catch { /* bleibt unbestätigt und wird beim nächsten Mal aufgeräumt */ } }
  enrolling = null; mfaSetup.reset(); mfaSetup.hidden = true;
  setStatus(mfaStatus, "");
  renderMfa();
});
mfaForget.addEventListener("click", async () => {
  mfaForget.disabled = true;
  try {
    unwrap(await sb.rpc("forget_trusted_devices"));
    const { data: { session } } = await sb.auth.getSession();
    if (session) storeDeviceToken(session.user.id, null);
    setStatus(mfaStatus, "Gemerkte Geräte sind vergessen. Beim nächsten Login fragen wir wieder nach dem Code.", "ok");
  } catch (err) {
    setStatus(mfaStatus, friendlyError(err), "error");
  } finally {
    mfaForget.disabled = false;
    renderMfa();
  }
});
mfaOff.addEventListener("click", async () => {
  // Wartet das Codefeld schon, geht es ohne zweite Rückfrage weiter.
  if (!mfaOff.dataset.armed && mfaOffCode.hidden) {
    mfaOff.dataset.armed = "1";
    mfaOff.textContent = "Wirklich ausschalten?";
    setTimeout(() => { delete mfaOff.dataset.armed; mfaOff.textContent = "2FA ausschalten"; }, 5000);
    return;
  }
  mfaOff.disabled = true;
  try {
    if (!await freshCode(mfaOffCode, mfaStatus)) return;
    unwrap(await sb.auth.mfa.unenroll({ factorId: mfaFactor.id }));
    await sb.auth.refreshSession();
    setStatus(mfaStatus, "2FA ist ausgeschaltet.", "ok");
  } catch (err) {
    setStatus(mfaStatus, friendlyError(err), "error");
  } finally {
    delete mfaOff.dataset.armed; mfaOff.textContent = "2FA ausschalten"; mfaOff.disabled = false;
    renderMfa();
  }
});

// Überall abmelden
document.querySelector("[data-signout-all]").addEventListener("click", async () => {
  await sb.auth.signOut({ scope: "global" });
  location.href = "login";
});

// Konto löschen: zweistufig statt Browser-Dialog – erster Klick fragt nach, zweiter löscht
const del = document.getElementById("delete");
const delStatus = document.querySelector("[data-delete-status]");
const delCode = document.querySelector("[data-delete-code]");
del.addEventListener("click", async () => {
  // Wartet das Codefeld schon, geht es ohne zweite Rückfrage weiter.
  if (!del.dataset.armed && delCode.hidden) {
    del.dataset.armed = "1";
    del.textContent = "Wirklich endgültig löschen?";
    setTimeout(() => { delete del.dataset.armed; del.textContent = "Konto löschen"; }, 5000);
    return;
  }
  try {
    // Löschen braucht den echten Code, auch auf einem gemerkten Gerät (delete_my_account prüft mfa_code_ok).
    if (!await freshCode(delCode, delStatus)) return;
    // Erst ALLE Uploads (vier Eimer plus eigenes Server-Lager), dann das Konto. Wirft einer der
    // Schritte, bleibt das Konto bestehen und die Meldung unten sagt, was schiefging — besser als
    // ein gelöschtes Konto, dessen Dateien weiterliegen. Gesperrte Konten: siehe avatars.js.
    await deleteMemberUploads(me.id);
    unwrap(await sb.rpc("delete_my_account"));
    await sb.auth.signOut();
    location.href = "./";
  } catch (err) {
    setStatus(delStatus, friendlyError(err), "error");
  }
});
