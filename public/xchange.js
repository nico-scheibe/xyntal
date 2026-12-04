// Xchange (/xchange): Einladungslink setzen und Abschnitte beim Scrollen einblenden.
(function () {
  "use strict";
  var invite = (window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.xchangeInvite) || "";
  document.querySelectorAll("[data-xchange-invite]").forEach(function (a) {
    if (!invite) return;
    a.href = invite;
    a.target = "_blank";
    a.rel = "noopener";
  });
  var pending = document.querySelector("[data-xchange-pending]");
  if (pending) pending.hidden = !!invite;

  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("js-reveal");
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add("is-in");
      io.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  document.querySelectorAll("[data-reveal]").forEach(function (el, i) {
    el.style.transitionDelay = (i % 4) * 60 + "ms";
    io.observe(el);
  });
})();

// Bewerbung fürs Xchange-Team (#bewerbung): Anmeldung und Discord-Verknüpfung prüfen, Rollenwahl, Prüfung, Bot-Schutz
// (Cloudflare Turnstile), Absenden an die Edge Function xchange-team-apply (supabase/functions/xchange-team-apply).
// Sie prüft das Access-Token der Sitzung und das Turnstile-Token und ruft dann apply_for_xchange_team auf
// (supabase/migrations/20261206130000_xchange_team_discord.sql); E-Mail und Discord kommen dort aus dem Konto.
// Dieselben Regeln prüft die Datenbank noch einmal. Bewerben geht nur angemeldet mit verknüpftem Discord.
// Texte stehen hier auf Deutsch; i18n.js übersetzt eingefügten Text selbst, Platzhalter laufen über t().
(function () {
  "use strict";
  var MIN_MOTIVATION = 80;
  var MOD_QUESTION = {
    label: "Was tust du, wenn zwei Mitglieder sich im Chat streiten und es persönlich wird?",
    placeholder: "Beschreib Schritt für Schritt, wie du vorgehen würdest.",
    link: "Link (z. B. Profil oder Server)", linkHelp: "", linkRequired: false, experience: true, adult: true,
  };
  var ROLES = {
    creator: {
      label: "Welches Video über Xchange oder Xyntal würdest du als Erstes machen?",
      placeholder: "Idee, Aufbau und warum es funktionieren würde.",
      link: "Link zu deinen Videos oder deinem Kanal",
      linkHelp: "Noch keine eigenen Videos? Dann beschreib deine Idee oben etwas genauer.",
      linkRequired: false, experience: false,
    },
    mod_de: MOD_QUESTION,
    mod_en: Object.assign({}, MOD_QUESTION, { help: "Antworte gern auf Englisch." }),
    design: {
      label: "Was würdest du bei Xchange als Erstes gestalten, und wie?",
      placeholder: "Zum Beispiel ein Banner, eine Ankündigung oder ein Social-Post.",
      link: "Link zu Portfolio oder Arbeiten",
      linkHelp: "Behance, Instagram, ein geteilter Ordner, alles geht. Schul- und Eigenprojekte zählen auch.",
      linkRequired: true, experience: false,
    },
  };
  var AGES = ["16-17", "18-24", "25-34", "35+"], HOURS = ["1-2", "3-5", "6+"];
  var MSG = {
    role: "Bitte wähl eine Rolle aus.",
    name: "Bitte sag uns, wie wir dich nennen dürfen.",
    age_group: "Bitte wähl deine Altersgruppe aus.",
    ageMod: "Für die Moderation musst du mindestens 18 sein. Als Content Creator oder im Design kannst du dich schon ab 16 bewerben.",
    hours: "Bitte wähl aus, wie viel Zeit du hast.",
    motivation: "Schreib bitte noch etwas mehr, mindestens 80 Zeichen.",
    role_answer: "Bitte beantworte die Frage.",
    linkEmpty: "Bitte füg einen Link zu deinen Arbeiten ein.",
    linkInvalid: "Dieser Link funktioniert so nicht. Bitte füg ihn vollständig ein, mit https://.",
    consent: "Bitte bestätige den Datenschutzhinweis, sonst können wir deine Bewerbung nicht bearbeiten.",
    summary: "Bitte prüf die markierten Felder.",
    server: "Das hat nicht geklappt. Bitte versuch es gleich noch mal. Wenn es weiter hakt, schreib uns an admin@xyntal.com.",
    offline: "Keine Verbindung. Prüf dein Internet und versuch es noch mal.",
    rate: "Du hast gerade schon eine Bewerbung geschickt. Warte bitte kurz, bevor du es noch mal versuchst.",
    busy: "Gerade kommen sehr viele Bewerbungen an. Bitte versuch es in ein paar Minuten noch einmal.",
    captcha: "Die Sicherheitsprüfung hat nicht geklappt. Bitte klick noch einmal auf „Bewerbung abschicken“.",
    captchaBlocked: "Die Sicherheitsprüfung konnte nicht geladen werden. Prüf, ob ein Werbeblocker sie blockiert, oder schreib uns an admin@xyntal.com.",
    captchaConfirm: "Bitte bestätige kurz, dass du kein Bot bist.",
    setup: "Das Bewerbungsformular wird gerade eingerichtet. Bitte versuch es später noch einmal oder schreib uns an admin@xyntal.com.",
    login: "Bitte melde dich an, um dich zu bewerben.",
    no_discord: "Bitte verknüpfe zuerst dein Discord-Konto mit Xyntal.",
    email_unconfirmed: "Bitte bestätige zuerst deine E-Mail-Adresse.",
    account: "Mit diesem Konto ist gerade keine Bewerbung möglich. Bei Fragen schreib uns an admin@xyntal.com.",
    doneTitle: "Danke, deine Bewerbung ist da.",
    doneText: "Wir melden uns per Discord-Nachricht, sobald entschieden ist. In der Regel dauert das bis zu zwei Wochen.",
    // Zugang zur Bewerbung (über dem Formular)
    gateCheck: "Einen Moment, wir prüfen deine Anmeldung …",
    gateLogin: "Zum Bewerben brauchst du ein Xyntal-Konto, das mit Discord verknüpft ist. Ein Free-Konto reicht. Über Discord schicken wir dir auch unsere Antwort.",
    gateDiscord: "Fast geschafft: Verknüpfe dein Discord-Konto mit Xyntal. Darüber schicken wir dir unsere Antwort und bei einer Zusage deine Team-Rolle. Komm danach auf diese Seite zurück, deine Eingaben bleiben gespeichert.",
    gateEmail: "Bitte bestätige zuerst deine E-Mail-Adresse. Den Link findest du in der Mail von Xyntal, schau auch im Spam-Ordner nach. Danach lädst du diese Seite neu.",
    gateError: "Wir konnten deine Anmeldung gerade nicht prüfen. Bitte lade die Seite neu.",
    reLogin: "Neu anmelden",
    gateLoginBtn: "Anmelden", gateSignupBtn: "Konto anlegen", gateDiscordBtn: "Discord verknüpfen", gateReload: "Seite neu laden",
  };
  // Reihenfolge wie im Formular: das erste fehlerhafte Feld bekommt den Fokus
  var ORDER = ["role", "name", "age_group", "hours", "motivation", "role_answer", "experience", "link", "consent"];
  var LINK_RE = /^https?:\/\/[^\s<>"']+\.[^\s<>"']+$/i;
  // Zeichen zählen wie die Datenbank (ein Emoji = ein Zeichen)
  var count = function (s) { return Array.from(s).length; };
  // Leerraum wie in der Datenbank: auch geschützte, schmale und unsichtbare Leerzeichen (U+00A0, U+200B, U+FEFF …)
  var WS = "\\s\\u00a0\\u1680\\u2000-\\u200d\\u2028\\u2029\\u202f\\u205f\\u2060\\u3000\\ufeff";
  var WS_EDGES = new RegExp("^[" + WS + "]+|[" + WS + "]+$", "g"), WS_RUN = new RegExp("[" + WS + "]+", "g");
  var clean = function (s) { return String(s == null ? "" : s).replace(WS_EDGES, ""); };
  // Länge der Motivation: Leerraum-Folgen zählen als ein Zeichen (80 Leerzeichen sind keine Begründung)
  var countText = function (s) { return count(clean(s).replace(WS_RUN, " ")); };

  // Link wie in der Datenbank: nur http(s); ohne Schema wird https:// ergänzt. null = so nicht brauchbar.
  function normalizeLink(raw) {
    var link = clean(raw);
    if (!link) return "";
    if (!/^https?:\/\//i.test(link)) {
      if (/:\/\//.test(link) || /^(javascript|data|vbscript|file|blob|mailto|tel):/i.test(link)) return null;
      link = "https://" + link;
    }
    // Kein „name@“ vor dem Host (https://xyntal.com@evil.example führt nach evil.example)
    // Nach dem Schema genau zwei Schrägstriche: Browser überspringen weitere / und \ (https:///a@b, https://\/a@b).
    // Auch \ beendet den Host.
    if (!/^https?:\/\/[^\/\\]/i.test(link) || /^https?:\/\/[^\/\\?#]*@/i.test(link)) return null;
    return link.length <= 300 && LINK_RE.test(link) ? link : null;
  }

  // Prüft die Angaben. Rückgabe: { errors: { feld: deutscher Fehlertext }, values: bereinigte Werte }.
  function validate(d) {
    var errors = {}, str = function (k) { return clean(d[k]); };
    var v = {
      role: str("role"), name: str("name"),
      age_group: str("age_group"), hours: str("hours"), motivation: str("motivation"), role_answer: str("role_answer"),
      experience: str("experience"), link: "", consent: d.consent === true,
    };
    var role = Object.prototype.hasOwnProperty.call(ROLES, v.role) ? ROLES[v.role] : null;
    if (!role) errors.role = MSG.role;
    if (!v.name || count(v.name) > 80 || /[\u0000-\u001f\u007f]/.test(v.name)) errors.name = MSG.name;
    if (AGES.indexOf(v.age_group) < 0) errors.age_group = MSG.age_group;
    else if (role && role.adult && v.age_group === "16-17") errors.age_group = MSG.ageMod; // Moderation erst ab 18
    if (HOURS.indexOf(v.hours) < 0) errors.hours = MSG.hours;
    if (countText(v.motivation) < MIN_MOTIVATION || count(v.motivation) > 1500) errors.motivation = MSG.motivation;
    if (role) {
      if (!v.role_answer || count(v.role_answer) > 1500) errors.role_answer = MSG.role_answer;
      if (!role.experience) v.experience = "";
      v.experience = Array.from(v.experience).slice(0, 1000).join("");
      var link = normalizeLink(d.link);
      if (link === null) errors.link = MSG.linkInvalid;
      else if (!link && role.linkRequired) errors.link = MSG.linkEmpty;
      else v.link = link;
    }
    if (!v.consent) errors.consent = MSG.consent;
    return { errors: errors, values: v };
  }

  // Antwort der Edge Function einordnen: "ok", "invalid" (mit Feld), "login" (nicht angemeldet), "no_discord",
  // "email_unconfirmed", "account" (Konto gesperrt), "captcha" (Token abgelehnt), "busy" (Mengenbremse),
  // "setup" (Funktion fehlt oder ist nicht eingerichtet) oder "server"
  function classify(status, body) {
    if (status >= 200 && status < 300) return { kind: "ok" };
    var text = (body && (body.message || body.code || body.hint)) ? [body.code, body.message, body.details, body.hint].join(" ") : String(body || "");
    if (/XCHANGE_TEAM_LOGIN/.test(text)) return { kind: "login" };
    if (/XCHANGE_TEAM_NO_DISCORD/.test(text)) return { kind: "no_discord" };
    if (/XCHANGE_TEAM_EMAIL_UNCONFIRMED/.test(text)) return { kind: "email_unconfirmed" };
    if (/XCHANGE_TEAM_INVALID:account\b/.test(text)) return { kind: "account" };
    var invalid = /XCHANGE_TEAM_INVALID:([a-z_]+)/.exec(text);
    if (invalid && ORDER.indexOf(invalid[1]) >= 0) return { kind: "invalid", field: invalid[1] };
    if (/XCHANGE_TEAM_CAPTCHA/.test(text)) return { kind: "captcha" };
    if (status === 429 || /XCHANGE_TEAM_RATE/.test(text)) return { kind: "busy" };
    if (status === 404 || /not_configured|PGRST202|could not find the function|schema cache/i.test(text)) return { kind: "setup" };
    return { kind: "server" };
  }

  // Adresse der Edge Function und Inhalt der Anfrage: geprüfte Werte plus das Turnstile-Token.
  // E-Mail und Discord schickt das Formular nicht mit: Die Datenbank nimmt sie aus dem Konto.
  function endpoint(cfg) { return String((cfg && cfg.supabaseUrl) || "").replace(/\/+$/, "") + "/functions/v1/xchange-team-apply"; }
  function headers(cfg, accessToken) {
    return { apikey: cfg.supabaseKey, Authorization: "Bearer " + accessToken, "Content-Type": "application/json" };
  }
  function payload(v, lang, token) {
    return {
      p_role: v.role, p_name: v.name, p_age_group: v.age_group, p_hours: v.hours,
      p_motivation: v.motivation, p_role_answer: v.role_answer, p_experience: v.experience, p_link: v.link,
      p_consent: v.consent, p_lang: lang === "en" ? "en" : "de", p_website: "", turnstile_token: token,
    };
  }

  // Zugang aus dem Konto: "login", "discord", "email" oder "ok" mit Name und Adresse.
  // user = Antwort von auth.getUser(); link = Zeile aus my_xchange_discord() ({ linked, discord_name }), die auch die
  // Verknüpfung aus der Desktop-App kennt. Ohne link (Funktion fehlt noch) zählen nur die Identitäten der Website.
  // Discord-Name wie in der Datenbank: global_name, sonst Benutzername; bei App-Verknüpfung ohne Namen „Discord“.
  function access(user, link) {
    if (!user || !user.id || user.is_anonymous) return { state: "login" };
    var ids = Array.isArray(user.identities) ? user.identities : [];
    var discord = null;
    for (var i = 0; i < ids.length; i++) if (ids[i] && ids[i].provider === "discord") { discord = ids[i]; break; }
    var linked = link ? link.linked === true : !!discord;
    if (!linked) return { state: "discord" };
    if (!user.email || !user.email_confirmed_at) return { state: "email" };
    var d = (discord && discord.identity_data) || {}, claims = d.custom_claims || {};
    var pick = [link && link.discord_name, d.global_name, claims.global_name, d.full_name, d.user_name, d.name].map(clean).filter(Boolean);
    var name = Array.from((pick[0] || "").replace(/[\u0000-\u001f\u007f]/g, "")).slice(0, 64).join("");
    return { state: "ok", discordName: name || "Discord", email: String(user.email).toLowerCase() };
  }
  // Antwort von rpc("my_xchange_discord") → link für access(); null = Funktion fehlt oder Fehler (dann Identitäten)
  function linkFrom(res) {
    if (!res || res.error) return null;
    var row = Array.isArray(res.data) ? res.data[0] : res.data;
    return row && typeof row.linked === "boolean" ? { linked: row.linked, discord_name: typeof row.discord_name === "string" ? row.discord_name : "" } : null;
  }

  // Anmelden mit Rücksprung zur Seite: auf /en/xchange zurück auf die englische Adresse (pages/login.js löst „en/xchange“ auf)
  function loginHref(pathname, hash) {
    return "/login?next=" + (/^\/en(\/|$)/.test(pathname || "") ? "en/xchange" : "xchange") + (hash || "");
  }

  // Für tests/xchange-team.cjs
  window.XyntalXchangeTeam = { loginHref: loginHref, validate: validate, normalizeLink: normalizeLink, classify: classify, countText: countText, endpoint: endpoint, headers: headers, payload: payload, access: access, linkFrom: linkFrom, ROLES: ROLES, MSG: MSG };

  var form = document.getElementById("xc-team-form");
  if (!form || !form.elements) return;
  var t = function (de) { return window.XyntalI18n ? window.XyntalI18n.t(de) : de; };
  var $ = function (id) { return document.getElementById(id); };
  var el = form.elements;
  var roleFields = form.querySelector("[data-role-fields]");
  var summary = $("xt-summary"), status = $("xt-status"), done = $("xt-done");
  var button = form.querySelector("[data-team-submit]");
  var counter = $("xt-motivation-help");
  var fieldBox = function (name) { return form.querySelector('[data-field="' + name + '"]'); };
  var control = function (name) { var c = el[name]; return c && c.length && !c.tagName ? c[0] : c; };
  var show = function (node, text) { node.textContent = text || ""; node.hidden = !text; };
  // Meldung unter dem Formular. admin@xyntal.com wird ein mailto-Link; aufgebaut aus Knoten, nicht per innerHTML.
  // Der Text wird hier selbst übersetzt (data-no-i18n am Element), weil er um den Link herum geteilt wird.
  var MAIL = "admin@xyntal.com";
  // action: { label, href, onClick } – optionaler Knopf unter der Meldung (z. B. „Neu anmelden“)
  function showStatus(text, info, action) {
    status.replaceChildren();
    status.hidden = !text;
    status.classList.toggle("is-error", !info);
    if (!text) return;
    t(text).split(MAIL).forEach(function (part, i) {
      if (i) { var a = document.createElement("a"); a.href = "mailto:" + MAIL; a.textContent = MAIL; status.append(a); }
      if (part) status.append(document.createTextNode(part));
    });
    if (action) {
      var btn = document.createElement("a");
      btn.className = "xc-btn xc-btn--sm xc-btn--ghost xc-msg-action";
      btn.href = action.href; btn.textContent = t(action.label);
      if (action.onClick) btn.addEventListener("click", action.onClick);
      status.append(document.createElement("br"), btn);
    }
  }

  /* ---------- Entwurf: Eingaben über Anmeldung oder Discord-Verknüpfung retten ----------
     Vor dem Weg zum Login oder Profil werden die Feldwerte (ohne Honeypot) in sessionStorage gesichert und beim
     nächsten Laden der Seite wieder eingesetzt. Höchstens 30 Minuten alt; nach erfolgreichem Absenden gelöscht. */
  var DRAFT_KEY = "xyntal-xchange-draft", DRAFT_FIELDS = ["role", "name", "age_group", "hours", "motivation", "role_answer", "experience", "link"];
  function saveDraft() {
    var v = {}, any = false;
    DRAFT_FIELDS.forEach(function (k) { var x = el[k] ? String(el[k].value || "") : ""; v[k] = x.slice(0, 2000); if (x) any = true; });
    v.consent = !!el.consent.checked;
    if (!any) return; // leeres Formular überschreibt keinen gesicherten Entwurf
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), v: v })); } catch (e) { /* ohne Speicher kein Entwurf */ }
  }
  function dropDraft() { try { sessionStorage.removeItem(DRAFT_KEY); } catch (e) { /* egal */ } }
  function readDraft() {
    var d = null;
    try { d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null"); } catch (e) { d = null; }
    if (!d || !d.v || typeof d.v !== "object" || !(Date.now() - Number(d.at) < RETURN_MAX_MS)) { dropDraft(); return null; }
    return d.v;
  }
  // Vor dem Verlassen der Seite (Gate-Knöpfe, „Neu anmelden“)
  function leaving() { saveDraft(); remember(); }

  /* ---------- Zugang: angemeldet, Discord verknüpft, E-Mail bestätigt? ----------
     Supabase-Client wie account-menu.js: Bibliothek nur bei Bedarf laden, Sitzung über session-share.js.
     Ohne gespeicherte Sitzung wird nichts geladen. Die echte Prüfung macht der Server (Edge Function + Datenbank). */
  var gate = $("xt-gate"), whoLine = form.querySelector("[data-team-who-line]"), whoEl = form.querySelector("[data-team-who]");
  var SESSION_KEY = "sb-db-auth-token", RETURN_KEY = "xyntal-xchange-apply", RETURN_MAX_MS = 30 * 60 * 1000;
  var hasStoredSession = function () {
    try { var s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); return !!(s && s.access_token); } catch (e) { return false; }
  };
  var clientPromise = null;
  function getClient() {
    if (typeof sb !== "undefined" && sb) return Promise.resolve(sb); // eslint-disable-line no-undef
    if (!clientPromise) {
      var lib = window.supabase ? Promise.resolve() : (window.__xyntalSb = window.__xyntalSb || new Promise(function (res, rej) {
        var sc = document.createElement("script"); sc.src = "/vendor/supabase.js?v=31"; sc.onload = res; sc.onerror = rej; document.head.append(sc);
      }));
      clientPromise = lib.then(function () {
        if (typeof sb !== "undefined" && sb) return sb; // eslint-disable-line no-undef
        var cfg = window.XYNTAL_CONFIG || {};
        // Als globales sb ablegen: account-menu.js nimmt dann denselben Client statt eines zweiten
        window.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, window.XyntalSession ? window.XyntalSession.clientOptions : undefined);
        return window.sb;
      });
      clientPromise.catch(function () { clientPromise = null; });
    }
    return clientPromise;
  }
  // Nach Anmeldung, Registrierung oder Verknüpfung zurück zur Bewerbung (login kennt nur ?next=xchange, keinen Anker)
  var remember = function () { try { sessionStorage.setItem(RETURN_KEY, String(Date.now())); } catch (e) { /* egal */ } };
  var returning = (function () {
    try {
      var at = Number(sessionStorage.getItem(RETURN_KEY)) || 0;
      sessionStorage.removeItem(RETURN_KEY);
      return at > 0 && Date.now() - at < RETURN_MAX_MS;
    } catch (e) { return false; }
  })();
  var accessState = "";
  function showGate(state, info) {
    accessState = state;
    var ok = state === "ok";
    form.hidden = !ok;
    gate.hidden = ok;
    whoLine.hidden = !ok;
    if (ok) { whoEl.textContent = info.discordName + " (" + info.email + ")"; return; }
    var text = { check: MSG.gateCheck, login: MSG.gateLogin, discord: MSG.gateDiscord, email: MSG.gateEmail, error: MSG.gateError }[state] || MSG.gateError;
    var p = document.createElement("p");
    p.textContent = text;
    var kids = [p];
    var btn = function (label, href, primary) {
      var a = document.createElement("a");
      a.className = "xc-btn xc-btn--sm " + (primary ? "xc-btn--discord" : "xc-btn--ghost");
      a.href = href; a.textContent = label;
      a.addEventListener("click", leaving);
      return a;
    };
    var row = document.createElement("div");
    row.className = "xc-cta";
    if (state === "login") row.append(btn(MSG.gateLoginBtn, loginHref(location.pathname), true), btn(MSG.gateSignupBtn, loginHref(location.pathname, "#registrieren"), false));
    else if (state === "discord") row.append(btn(MSG.gateDiscordBtn, "/profil#sicherheit", true));
    else if (state === "error") {
      var again = document.createElement("button");
      again.type = "button"; again.className = "xc-btn xc-btn--sm xc-btn--ghost"; again.textContent = MSG.gateReload;
      again.addEventListener("click", function () { location.reload(); });
      row.append(again);
    }
    if (row.childNodes.length) kids.push(row);
    gate.replaceChildren.apply(gate, kids);
  }
  // Zugang prüfen. getUser() fragt den Server (Bestätigung der E-Mail), my_xchange_discord() die Discord-Verknüpfung
  // aus Website oder Desktop-App (supabase/migrations/20261206130000) – nicht nur den Speicher.
  function checkAccess() {
    if (!hasStoredSession()) { showGate("login"); return Promise.resolve("login"); }
    var client;
    return getClient()
      .then(function (c) { client = c; return c.auth.getUser(); })
      .then(function (res) {
        var user = res && res.data && res.data.user;
        // Abgelaufene oder widerrufene Sitzung: wie nicht angemeldet
        if (!user) return { state: "login" };
        var rpc = typeof client.rpc === "function" ? Promise.resolve(client.rpc("my_xchange_discord")).catch(function () { return null; }) : Promise.resolve(null);
        return rpc.then(function (r) { return access(user, linkFrom(r)); });
      })
      .then(function (a) {
        showGate(a.state, a);
        return a.state;
      })
      .catch(function () { showGate("error"); return "error"; });
  }
  checkAccess().then(function (state) {
    if (!returning || location.hash === "#bewerbung") return;
    var box = $("bewerbung");
    if (box) box.scrollIntoView({ block: "start" });
    if (state === "ok") setTimeout(function () { try { el.role.focus({ preventScroll: true }); } catch (e) { /* egal */ } }, 0);
  });
  // Zurück aus einem anderen Tab (z. B. Discord im Profil verknüpft): noch einmal prüfen
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && accessState && accessState !== "ok" && accessState !== "check") checkAccess();
  });

  // Rolle: Frage, Platzhalter, Link-Beschriftung und Zusatzfeld wechseln
  function applyRole() {
    var role = Object.prototype.hasOwnProperty.call(ROLES, el.role.value) ? ROLES[el.role.value] : null;
    roleFields.hidden = !role;
    if (!role) return;
    form.querySelector("[data-roleq-label]").textContent = role.label;
    el.role_answer.placeholder = t(role.placeholder);
    show($("xt-role_answer-help"), role.help || "");
    fieldBox("experience").hidden = !role.experience;
    form.querySelector("[data-link-label]").textContent = role.link;
    form.querySelector("[data-link-opt]").hidden = role.linkRequired;
    el.link.required = role.linkRequired;
    show($("xt-link-help"), role.linkHelp);
  }
  // Rollenwechsel: alte Fehler weg; die Antwort gehörte zur Frage der alten Rolle und geht nicht mit
  var lastQuestion = "";
  function switchRole() {
    var role = Object.prototype.hasOwnProperty.call(ROLES, el.role.value) ? ROLES[el.role.value] : null;
    ORDER.forEach(clearError); show(summary, ""); showStatus("");
    if ((role ? role.label : "") !== lastQuestion) el.role_answer.value = "";
    if (!role || !role.experience) el.experience.value = "";
    lastQuestion = role ? role.label : "";
    applyRole(); checkAge();
  }
  el.role.addEventListener("change", switchRole);
  document.addEventListener("xyntal:lang", applyRole);
  applyRole();

  // Rollenkarten: Rolle vorauswählen, dann springt der Link selbst zum Formular
  document.querySelectorAll("[data-team-role]").forEach(function (a) {
    a.addEventListener("click", function () {
      if (form.hidden) return;
      el.role.value = a.getAttribute("data-team-role");
      switchRole();
      setTimeout(function () { try { el.role.focus({ preventScroll: true }); } catch (e) { /* ohne Fokus geht es auch */ } }, 0);
    });
  });

  function updateCount() {
    counter.textContent = countText(el.motivation.value) + " von mindestens " + MIN_MOTIVATION + " Zeichen";
  }
  el.motivation.addEventListener("input", updateCount);
  // Gesicherten Entwurf einsetzen: erst die Rolle (sie bestimmt Frage und Felder), dann die übrigen Felder
  (function restoreDraft() {
    var d = readDraft();
    if (!d) return;
    var str = function (k) { return typeof d[k] === "string" ? d[k] : ""; };
    if (Object.prototype.hasOwnProperty.call(ROLES, str("role"))) {
      el.role.value = str("role");
      lastQuestion = ROLES[str("role")].label;
      applyRole();
    }
    ["name", "motivation", "role_answer", "experience", "link"].forEach(function (k) { if (el[k]) el[k].value = str(k); });
    ["age_group", "hours"].forEach(function (k) {
      var want = str(k);
      Array.prototype.forEach.call(form.querySelectorAll('input[name="' + k + '"]'), function (r) { r.checked = r.value === want; });
    });
    el.consent.checked = d.consent === true;
  })();
  updateCount();

  function setError(name, text) {
    var box = fieldBox(name), c = control(name);
    if (!box || !c) return;
    show($("xt-" + name + "-err"), text);
    if (box.tagName === "FIELDSET") box.classList.toggle("is-invalid", !!text);
    else if (text) c.setAttribute("aria-invalid", "true"); else c.removeAttribute("aria-invalid");
  }
  function clearError(name) { setError(name, ""); }
  // Moderation erst ab 18: sofort sagen, nicht erst beim Absenden
  function checkAge() {
    var role = Object.prototype.hasOwnProperty.call(ROLES, el.role.value) ? ROLES[el.role.value] : null;
    setError("age_group", role && role.adult && el.age_group.value === "16-17" ? MSG.ageMod : "");
  }
  ORDER.forEach(function (name) {
    var box = fieldBox(name);
    if (box) box.addEventListener(name === "consent" || box.tagName === "FIELDSET" ? "change" : "input", function () { if (name === "age_group") checkAge(); else clearError(name); });
  });
  function showErrors(errors) {
    var first = null;
    ORDER.forEach(function (name) { setError(name, errors[name] || ""); if (errors[name] && !first) first = name; });
    show(summary, first ? MSG.summary : "");
    if (first) { var c = control(first); if (c) c.focus(); }
    return !first;
  }

  /* ---------- Bot-Schutz (Cloudflare Turnstile), Muster wie pages/login.js ----------
     Geladen wird das Skript von Cloudflare erst, wenn das Formular in Sicht kommt oder ein Feld den Fokus bekommt.
     Geprüft wird das Token in der Edge Function; ohne gültiges Token wird keine Bewerbung gespeichert. */
  var TURNSTILE_KEY = String((window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.turnstileSiteKey) || "").trim();
  var TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  var CAPTCHA_TIMEOUT_MS = 15000;
  // interactive: Cloudflare zeigt gerade eine Rückfrage (Checkbox). blocked: Skript ließ sich nicht laden.
  var captcha = { box: $("xt-captcha"), loading: null, widget: null, token: "", waiter: null, interactive: false, onInteractive: null, blocked: false };
  // Wartet das Absenden auf das Token? Dann jetzt Bescheid geben: Token oder "" bei Fehler
  function captchaSettle(token) {
    captcha.token = token;
    var waiter = captcha.waiter;
    captcha.waiter = null;
    if (waiter) waiter(token);
  }
  // Skript einmal laden; nach einem Fehler versucht es der nächste Aufruf erneut
  function captchaScript() {
    if (!captcha.loading) {
      captcha.loading = new Promise(function (resolve, reject) {
        var s = document.createElement("script");
        s.src = TURNSTILE_SRC;
        s.async = true;
        s.onload = function () { if (window.turnstile) resolve(); else reject(new Error("turnstile")); };
        s.onerror = function () { s.remove(); reject(new Error("turnstile")); };
        document.head.append(s);
      }).then(function () { captcha.blocked = false; }, function (err) { captcha.loading = null; captcha.blocked = true; throw err; });
    }
    return captcha.loading;
  }
  function captchaRender() {
    if (captcha.widget !== null || !captcha.box) return;
    captcha.box.hidden = false;
    captcha.widget = window.turnstile.render(captcha.box, {
      sitekey: TURNSTILE_KEY,
      action: "xchange_team",
      // Menschen sehen in der Regel nichts; nur bei einer Rückfrage erscheint das Feld
      appearance: "interaction-only",
      theme: "dark",
      language: document.documentElement.lang === "en" ? "en" : "de",
      size: window.matchMedia("(max-width: 359px)").matches ? "compact" : "flexible",
      callback: function (token) { captchaSettle(token); },
      "before-interactive-callback": function () {
        captcha.interactive = true;
        captcha.box.classList.add("is-open");
        if (captcha.onInteractive) captcha.onInteractive(true);
      },
      "after-interactive-callback": function () {
        captcha.interactive = false;
        if (captcha.onInteractive) captcha.onInteractive(false);
      },
      "expired-callback": function () { captchaSettle(""); },
      "timeout-callback": function () { captchaSettle(""); },
      "error-callback": function () { captchaSettle(""); return true; },
    });
  }
  // Skript laden und Widget einsetzen (mehrfach aufrufbar)
  function captchaStart() {
    if (!TURNSTILE_KEY || !captcha.box) return Promise.resolve();
    return captchaScript().then(captchaRender);
  }
  // Token fürs Absenden. Ist noch keins da, kurz warten. Die Frist gilt nur, solange Cloudflare nichts zeigt;
  // bei einer Rückfrage wartet das Absenden, bis ein Token kommt, ein Fehler auftritt oder die Rückfrage abläuft.
  // "" = kein Token (Skript blockiert, Widget-Fehler, Frist abgelaufen): Dann wird nichts gesendet.
  function captchaToken() {
    if (captcha.token) return Promise.resolve(captcha.token);
    return new Promise(function (resolve) {
      var timer = null;
      var arm = function (interactive) {
        clearTimeout(timer);
        showStatus(interactive ? MSG.captchaConfirm : "", true);
        timer = interactive ? null : setTimeout(function () { captchaSettle(""); }, CAPTCHA_TIMEOUT_MS);
      };
      captcha.waiter = function (token) { clearTimeout(timer); captcha.onInteractive = null; showStatus(""); resolve(token); };
      captcha.onInteractive = arm;
      arm(captcha.interactive);
      captchaStart().catch(function () { captchaSettle(""); });
    });
  }
  // Ein Token gilt nur einmal: nach jedem Versuch ein neues holen
  function captchaReset() {
    captcha.token = "";
    captcha.interactive = false;
    if (captcha.widget === null || !window.turnstile) {
      captchaStart().catch(function () { /* beim nächsten Absenden erscheint der Hinweis */ });
      return;
    }
    captcha.box.classList.remove("is-open");
    try { window.turnstile.reset(captcha.widget); } catch (e) { /* beim nächsten Absenden zeigt sich der Fehler */ }
  }
  // Sprache gewechselt: Widget in der neuen Sprache neu einsetzen
  document.addEventListener("xyntal:lang", function () {
    if (captcha.widget === null || !window.turnstile) return;
    try { window.turnstile.remove(captcha.widget); } catch (e) { /* egal */ }
    captcha.widget = null;
    captcha.token = "";
    captcha.interactive = false;
    captcha.box.classList.remove("is-open");
    try { captchaRender(); } catch (e) { /* beim nächsten Absenden erscheint der Hinweis */ }
  });
  // Erst laden, wenn das Formular gebraucht wird
  if (TURNSTILE_KEY && captcha.box) {
    var captchaWarm = function () { captchaStart().catch(function () { /* beim Absenden erscheint der Hinweis */ }); };
    form.addEventListener("focusin", captchaWarm, { once: true });
    if ("IntersectionObserver" in window) {
      var captchaSeen = new IntersectionObserver(function (entries) {
        if (!entries.some(function (e) { return e.isIntersecting; })) return;
        captchaSeen.disconnect();
        captchaWarm();
      }, { rootMargin: "200px 0px" });
      captchaSeen.observe(form);
    }
  }

  function read() {
    return {
      role: el.role.value, name: el.name.value,
      age_group: el.age_group.value, hours: el.hours.value, motivation: el.motivation.value,
      role_answer: el.role_answer.value, experience: el.experience.value, link: el.link.value, consent: el.consent.checked,
    };
  }
  var SENT_KEY = "xyntal-xchange-team-sent", COOLDOWN = 60000;
  var lastSent = function () { try { return Number(sessionStorage.getItem(SENT_KEY)) || 0; } catch (e) { return 0; } };
  function finish() {
    try { sessionStorage.setItem(SENT_KEY, String(Date.now())); } catch (e) { /* ohne Speicher keine Pause */ }
    dropDraft();
    form.hidden = true;
    var h = document.createElement("h4"), p = document.createElement("p");
    h.textContent = MSG.doneTitle; p.textContent = MSG.doneText;
    done.replaceChildren(h, p);
    done.focus();
  }
  var reLoginAction = { label: MSG.reLogin, href: loginHref(location.pathname), onClick: leaving };
  var busy = false;
  function setBusy(on) {
    busy = on; button.disabled = on;
    button.querySelector("[data-team-label]").hidden = on;
    button.querySelector("[data-team-sending]").hidden = !on;
  }
  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (busy) return;
    showStatus("");
    var checked = validate(read());
    if (!showErrors(checked.errors)) return;
    if (el.website.value) { finish(); return; } // Bots: so tun, als wäre alles angekommen
    if (Date.now() - lastSent() < COOLDOWN) { showStatus(MSG.rate); return; }
    if (navigator.onLine === false) { showStatus(MSG.offline); return; }
    var cfg = window.XYNTAL_CONFIG || {}, v = checked.values;
    // Ohne Site Key gibt es kein Token, und ohne Token nimmt der Server nichts an
    if (!TURNSTILE_KEY || !captcha.box) { showStatus(MSG.setup); return; }
    setBusy(true);
    // Access-Token der Sitzung (supabase-js erneuert es bei Bedarf). Ohne Sitzung: zurück zum Anmelde-Hinweis.
    var accessToken = "";
    try {
      var client = await getClient();
      var got = await client.auth.getSession();
      accessToken = (got && got.data && got.data.session && got.data.session.access_token) || "";
    } catch (e) { accessToken = ""; }
    // Sitzung abgelaufen: Formular bleibt stehen, Eingaben werden vor dem Login gesichert
    if (!accessToken) { setBusy(false); showStatus(MSG.login, false, reLoginAction); return; }
    var token = await captchaToken();
    if (!token) {
      setBusy(false);
      showStatus(captcha.blocked ? MSG.captchaBlocked : MSG.captcha);
      captchaReset();
      return;
    }
    var result;
    try {
      var res = await fetch(endpoint(cfg), {
        method: "POST",
        headers: headers(cfg, accessToken),
        body: JSON.stringify(payload(v, document.documentElement.lang, token)),
        signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
      });
      var body = res.ok ? null : await res.text().then(function (text) { try { return JSON.parse(text); } catch (e) { return text; } }).catch(function () { return ""; });
      result = classify(res.status, body);
    } catch (err) {
      // Zeitüberschreitung = Server antwortet nicht; alles andere beim fetch = keine Verbindung
      result = { kind: err && (err.name === "TimeoutError" || err.name === "AbortError") ? "server" : "offline" };
    }
    setBusy(false);
    if (result.kind === "ok") { finish(); return; }
    captchaReset(); // das Token ist verbraucht
    // Konto passt nicht (mehr): Meldung zeigen und den Zugang neu prüfen (blendet ggf. den Hinweis über dem Formular ein)
    if (result.kind === "login") { showStatus(MSG.login, false, reLoginAction); return; }
    if (result.kind === "no_discord" || result.kind === "email_unconfirmed") {
      showStatus(MSG[result.kind]);
      checkAccess();
      return;
    }
    if (result.kind === "invalid") {
      // Die Datenbank hat ein Feld abgelehnt, das hier durchging: dieses Feld markieren
      var again = validate(read()).errors, fallback = { link: MSG.linkInvalid, age_group: MSG.ageMod };
      var one = {}; one[result.field] = again[result.field] || fallback[result.field] || MSG[result.field] || MSG.summary;
      showErrors(one);
      return;
    }
    showStatus(MSG[result.kind] || MSG.server);
  });
})();
