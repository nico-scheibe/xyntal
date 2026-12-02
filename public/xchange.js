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

// Bewerbung fürs Xchange-Team (#bewerbung): Rollenwahl, Prüfung, Bot-Schutz (Cloudflare Turnstile), Absenden an die
// Edge Function xchange-team-apply (supabase/functions/xchange-team-apply). Sie prüft das Token und ruft dann
// apply_for_xchange_team auf (supabase/migrations/20261202130000_xchange_team_bewerbungen.sql); dieselben Regeln
// prüft die Datenbank noch einmal. Direkt über die Schnittstelle lässt sich die Funktion nicht mehr aufrufen (20261202150000).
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
    emailEmpty: "Bitte gib deine E-Mail-Adresse an.",
    emailInvalid: "Diese Adresse sieht nicht vollständig aus. Bitte prüf sie noch mal.",
    discord: "Bitte gib deinen Discord-Namen an.",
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
    doneTitle: "Danke, deine Bewerbung ist da.",
    doneText: "Wir melden uns per E-Mail, in der Regel innerhalb von zwei Wochen. Schau auch im Spam-Ordner nach. Falls dein Discord noch nicht mit Xyntal verknüpft ist, kannst du das jetzt erledigen.",
  };
  // Reihenfolge wie im Formular: das erste fehlerhafte Feld bekommt den Fokus
  var ORDER = ["role", "name", "email", "discord", "age_group", "hours", "motivation", "role_answer", "experience", "link", "consent"];
  var LINK_RE = /^https?:\/\/[^\s<>"']+\.[^\s<>"']+$/i;
  // Zeichen zählen wie die Datenbank (ein Emoji = ein Zeichen)
  var count = function (s) { return Array.from(s).length; };
  // Leerraum wie in der Datenbank: auch geschützte, schmale und unsichtbare Leerzeichen (U+00A0, U+200B, U+FEFF …)
  var WS = "\\s\\u00a0\\u1680\\u2000-\\u200d\\u2028\\u2029\\u202f\\u205f\\u2060\\u3000\\ufeff";
  var WS_EDGES = new RegExp("^[" + WS + "]+|[" + WS + "]+$", "g"), WS_RUN = new RegExp("[" + WS + "]+", "g"), WS_ANY = new RegExp("[" + WS + "]");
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
      role: str("role"), name: str("name"), email: str("email").toLowerCase(), discord: str("discord").replace(/^@+/, ""),
      age_group: str("age_group"), hours: str("hours"), motivation: str("motivation"), role_answer: str("role_answer"),
      experience: str("experience"), link: "", consent: d.consent === true,
    };
    var role = Object.prototype.hasOwnProperty.call(ROLES, v.role) ? ROLES[v.role] : null;
    if (!role) errors.role = MSG.role;
    if (!v.name || count(v.name) > 80 || /[\u0000-\u001f\u007f]/.test(v.name)) errors.name = MSG.name;
    if (!v.email) errors.email = MSG.emailEmpty;
    else if (v.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) errors.email = MSG.emailInvalid;
    if (count(v.discord) < 2 || count(v.discord) > 40 || WS_ANY.test(v.discord)) errors.discord = MSG.discord;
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

  // Antwort der Edge Function einordnen: "ok", "invalid" (mit Feld), "captcha" (Token abgelehnt), "busy" (Mengenbremse),
  // "setup" (Funktion fehlt oder ist nicht eingerichtet) oder "server"
  function classify(status, body) {
    if (status >= 200 && status < 300) return { kind: "ok" };
    var text = (body && (body.message || body.code || body.hint)) ? [body.code, body.message, body.details, body.hint].join(" ") : String(body || "");
    var invalid = /XCHANGE_TEAM_INVALID:([a-z_]+)/.exec(text);
    if (invalid && ORDER.indexOf(invalid[1]) >= 0) return { kind: "invalid", field: invalid[1] };
    if (/XCHANGE_TEAM_CAPTCHA/.test(text)) return { kind: "captcha" };
    if (status === 429 || /XCHANGE_TEAM_RATE/.test(text)) return { kind: "busy" };
    if (status === 404 || /not_configured|PGRST202|could not find the function|schema cache/i.test(text)) return { kind: "setup" };
    return { kind: "server" };
  }

  // Adresse der Edge Function und Inhalt der Anfrage: geprüfte Werte plus das Turnstile-Token
  function endpoint(cfg) { return String((cfg && cfg.supabaseUrl) || "").replace(/\/+$/, "") + "/functions/v1/xchange-team-apply"; }
  function payload(v, lang, token) {
    return {
      p_role: v.role, p_name: v.name, p_email: v.email, p_discord: v.discord, p_age_group: v.age_group, p_hours: v.hours,
      p_motivation: v.motivation, p_role_answer: v.role_answer, p_experience: v.experience, p_link: v.link,
      p_consent: v.consent, p_lang: lang === "en" ? "en" : "de", p_website: "", turnstile_token: token,
    };
  }

  // Für tests/xchange-team.cjs
  window.XyntalXchangeTeam = { validate: validate, normalizeLink: normalizeLink, classify: classify, countText: countText, endpoint: endpoint, payload: payload, ROLES: ROLES, MSG: MSG };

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
  function showStatus(text, info) {
    status.replaceChildren();
    status.hidden = !text;
    status.classList.toggle("is-error", !info);
    if (!text) return;
    t(text).split(MAIL).forEach(function (part, i) {
      if (i) { var a = document.createElement("a"); a.href = "mailto:" + MAIL; a.textContent = MAIL; status.append(a); }
      if (part) status.append(document.createTextNode(part));
    });
  }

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
      role: el.role.value, name: el.name.value, email: el.email.value, discord: el.discord.value,
      age_group: el.age_group.value, hours: el.hours.value, motivation: el.motivation.value,
      role_answer: el.role_answer.value, experience: el.experience.value, link: el.link.value, consent: el.consent.checked,
    };
  }
  var SENT_KEY = "xyntal-xchange-team-sent", COOLDOWN = 60000;
  var lastSent = function () { try { return Number(sessionStorage.getItem(SENT_KEY)) || 0; } catch (e) { return 0; } };
  function finish() {
    try { sessionStorage.setItem(SENT_KEY, String(Date.now())); } catch (e) { /* ohne Speicher keine Pause */ }
    form.hidden = true;
    var h = document.createElement("h4"), p = document.createElement("p"), a = document.createElement("a");
    h.textContent = MSG.doneTitle; p.textContent = MSG.doneText;
    a.className = "xc-btn xc-btn--ghost xc-btn--sm"; a.href = "/profil#sicherheit"; a.textContent = "Zum Profil";
    done.replaceChildren(h, p, a);
    done.focus();
  }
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
        headers: { apikey: cfg.supabaseKey, Authorization: "Bearer " + cfg.supabaseKey, "Content-Type": "application/json" },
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
    if (result.kind === "invalid") {
      // Die Datenbank hat ein Feld abgelehnt, das hier durchging: dieses Feld markieren
      var again = validate(read()).errors, fallback = { email: MSG.emailInvalid, link: MSG.linkInvalid, age_group: MSG.ageMod };
      var one = {}; one[result.field] = again[result.field] || fallback[result.field] || MSG[result.field] || MSG.summary;
      showErrors(one);
      return;
    }
    showStatus(MSG[result.kind] || MSG.server);
  });
})();
