// /empfehlen – Empfehlungsprogramm. Einstieg und Regeln stehen für alle da; „Dein Bereich“ nur eingeloggt.
// Stand, Firmen und Videos über den App-Server (app-api.js): GET /me/affiliate, POST /me/affiliate/companies,
// POST /me/affiliate/videos, POST /me/affiliate/videos/:id/recheck (server/src/affiliate/routes.ts im App-Repo).
// Der Link kommt aus /me/affiliate (Feld link); ohne ihn wie bisher aus der Website (get_my_invites, Wunsch-Link + /invite).
// Daten vom Server und Eingaben landen nur per textContent auf der Seite, Video-Links nur nach https-Prüfung als href.
(() => {
  const X = window.XyntalApp;
  const K = window.XyTarife;
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const lang = () => (window.XyntalI18n ? window.XyntalI18n.get() : document.documentElement.lang === "en" ? "en" : "de");
  const locale = () => (lang() === "en" ? "en-GB" : "de-DE");
  const fill = (de, vars) => Object.entries(vars).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), t(de));
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const day = (iso) => {
    const d = new Date(iso || "");
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
  };
  // Nur echte https-Adressen werden zu Links
  const safeHttps = (url) => {
    try { const u = new URL(String(url || "")); return u.protocol === "https:" && !u.username && !u.password && u.hostname.includes(".") ? u.href : ""; }
    catch { return ""; }
  };
  const shortUrl = (url) => {
    try { const u = new URL(url); return (u.hostname.replace(/^www\./, "") + u.pathname).replace(/\/$/, ""); } catch { return String(url || ""); }
  };

  // ---------- Texte ----------
  const SEND_FAILED = "Konnte nicht gesendet werden. Versuch es gleich noch mal.";
  const COMPANY_STATUS = { submitted: "Eingereicht", in_talks: "Im Gespräch", won: "Vertrag zustande gekommen", lost: "Nicht zustande gekommen" };
  const PLATFORM = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", other: "Andere" };
  // Der Server antwortet englisch; nur die bekannten Fälle bekommen einen eigenen Text, sonst SEND_FAILED.
  const SERVER_TEXT = [
    [/recommended many companies today/i, "Du hast heute schon viele Firmen empfohlen. Versuch es morgen wieder."],
    [/submitted many videos today/i, "Du hast heute schon viele Videos eingereicht. Versuch es morgen wieder."],
    [/already been submitted/i, "Dieses Video wurde schon eingereicht."],
    [/full video link/i, "Bitte füg den vollständigen Link zum Video ein, nicht den Kurzlink."],
    [/once every 7 days/i, "Erneut prüfen lassen geht einmal alle 7 Tage."],
    [/not reached the views yet/i, "Erneut prüfen lassen geht nur bei Videos, die die Aufrufe noch nicht erreicht haben."],
  ];
  const openLimitText = (n) => fill("Du hast gerade {n} Videos in Prüfung. Sobald eins geprüft ist, kannst du das nächste einreichen.", { n });

  // Fehler eines Aufrufs als Text; Anmeldefälle wie im Bereich oben.
  function errorText(err) {
    if (!err || !err.status || err.code === "NETWORK") return t(SEND_FAILED);
    if (err.code === "BIRTHDATE_REQUIRED") return t(BIRTHDATE);
    if (/^TWOFA_|SUPABASE_MFA/.test(String(err.code || ""))) return t(TWOFA);
    if (err.code === "SIGNED_OUT") return t("Deine Sitzung ist abgelaufen. Bitte logg dich neu ein.");
    const msg = String(err.message || "");
    const open = msg.match(/already have (\d+) videos waiting/i);
    if (open) return openLimitText(open[1]);
    for (const [re, de] of SERVER_TEXT) if (re.test(msg)) return t(de);
    return t(SEND_FAILED);
  }

  const OFFLINE = "Keine Verbindung. Deine Empfehlungen sind sicher – wir zeigen sie, sobald du wieder online bist.";
  const LOAD_FAILED = "Dein Stand lässt sich gerade nicht laden. Versuch es gleich noch einmal.";
  const BIRTHDATE = "Für deinen Bereich brauchen wir einmal dein Geburtsdatum. Trag es im Profil ein.";
  const TWOFA = "Dein Xyntal-Konto ist mit Zwei-Faktor-Anmeldung geschützt. Bestätige einmal mit dem Code, dann geht es hier weiter.";

  // ---------- Zustand ----------
  let data = null;        // Antwort von GET /me/affiliate
  let site = null;        // get_my_invites der Website (Link und Zahlen, falls der App-Server sie nicht liefert)
  let loadErr = null;     // Fehler von GET /me/affiliate
  let loading = false;
  let member = false;
  let platformSeg = null;
  let platformPicked = false;   // selbst gewählt: nicht mehr aus dem Link vorauswählen

  // ---------- Darstellung ----------
  function showMember(on) {
    member = on;
    $$("[data-when=guest]").forEach((n) => { n.hidden = on; });
    $$("[data-when=member]").forEach((n) => { n.hidden = !on; });
    const jump = $("[data-video-jump]");
    if (jump) jump.setAttribute("href", on ? "#video-einreichen" : "#dein-bereich");
  }

  function renderState() {
    const box = $("[data-state]");
    box.replaceChildren();
    const err = loadErr;
    if (!err) { box.hidden = true; return; }
    box.hidden = false;
    if (navigator.onLine === false) { box.append(el("p", "", t(OFFLINE))); return; }
    if (err.code === "BIRTHDATE_REQUIRED") {
      const a = el("a", "xs-tlink", t("Zum Profil"));
      a.href = "/profil#matching";
      box.append(el("p", "", t(BIRTHDATE)), a);
      return;
    }
    const again = el("button", "xs-tlink", t(/^TWOFA_|SUPABASE_MFA/.test(String(err.code || "")) ? "Code eingeben" : "Neu laden"));
    again.type = "button";
    again.addEventListener("click", () => load());
    box.append(el("p", "", t(/^TWOFA_|SUPABASE_MFA/.test(String(err.code || "")) ? TWOFA : LOAD_FAILED)), again);
  }

  // Der Link: vom App-Server, sonst von der Website (Wunsch-Link + /invite, wie bisher).
  function linkUrl() {
    const own = data && typeof data.link === "string" ? safeHttps(data.link) : "";
    if (own) return own;
    if (site && site.handle && /^[a-z0-9][a-z0-9_-]{2,19}$/i.test(site.handle)) return `https://xyntal.com/${site.handle}/invite`;
    return "";
  }

  // Zahlen: von /me/affiliate; ohne Brücke liefert der Server leere Zahlen, dann die der Website.
  function invites() {
    const s = site && {
      invited: num(site.invited), credited: num(site.credited), pending: Math.max(0, num(site.invited) - num(site.credited)),
      monthLimit: num(site.max) || 10, monthUsed: num(site.recent), nextFreeAt: site.next_free || null, days: num(site.days),
    };
    const a = data && data.invites;
    if (a && !(s && num(a.invited) === 0 && s.invited > 0)) {
      return { invited: num(a.invited), credited: num(a.credited), pending: num(a.pending), monthLimit: num(a.monthLimit) || 10,
        monthUsed: num(a.monthUsed), nextFreeAt: a.nextFreeAt || null, days: num(data.plusDaysEarned) };
    }
    return s || null;
  }

  function renderLink() {
    const url = linkUrl();
    const known = !!data || !!site;
    $("[data-link-row]").hidden = !url;
    $("[data-no-link]").hidden = !!url || !known || loading;
    if (url) $("[data-link-input]").value = url;
    $("[data-share-link]").hidden = !url || typeof navigator.share !== "function";

    const inv = invites();
    for (const key of ["invited", "credited", "pending"]) {
      $(`[data-stat=${key}]`).textContent = inv ? String(inv[key]) : loading ? "…" : "–";
    }
    const earned = $("[data-earned]");
    earned.hidden = !inv;
    if (inv) earned.textContent = fill("{days} Plus-Tage verdient · {rewards} Prämien erhalten", { days: inv.days, rewards: num(data && data.rewardsReceived) });
    $("[data-waiting]").hidden = !inv || inv.pending <= 0;
    const limit = $("[data-month-limit]");
    const full = !!inv && inv.monthUsed >= inv.monthLimit;
    limit.hidden = !full;
    if (full) {
      limit.textContent = inv.nextFreeAt
        ? fill("{max} von {max} Einladungen diesen Monat. Ab {date} zählen neue wieder.", { max: inv.monthLimit, date: day(inv.nextFreeAt) })
        : fill("{max} von {max} Einladungen diesen Monat. Ab dem nächsten Monat zählen neue wieder.", { max: inv.monthLimit });
    }

    const vouchers = data && Array.isArray(data.vouchers) ? data.vouchers : [];
    $("[data-vouchers]").hidden = vouchers.length === 0;
    const list = $("[data-voucher-list]");
    list.replaceChildren();
    for (const v of vouchers) {
      const li = el("li", "xe-voucher");
      const text = el("div");
      text.append(el("code", "", String(v.code || "")), el("p", "xe-sub", String(v.label || "")));
      const copy = el("button", "xs-pill xs-pill--line xs-pill--sm", t("Kopieren"));
      copy.type = "button";
      copy.addEventListener("click", () => copyText(String(v.code || ""), copy, "Kopieren"));
      li.append(text, copy);
      list.append(li);
    }
  }

  function placeholders(list) {
    list.replaceChildren(el("li", "xe-ph"), el("li", "xe-ph"));
    list.setAttribute("aria-busy", "true");
  }

  function renderCompanies() {
    const list = $("[data-list=companies]");
    list.removeAttribute("aria-busy");
    if (!data) { if (loading) placeholders(list); else list.replaceChildren(); return; }
    const items = Array.isArray(data.companies) ? data.companies : [];
    list.replaceChildren();
    if (items.length === 0) { list.append(el("li", "xe-empty", t("Noch keine Firma empfohlen."))); }
    for (const c of items) {
      const li = el("li");
      const row = el("div", "xe-row");
      let state = t(COMPANY_STATUS[c.status] || "Eingereicht");
      if (c.status === "won" && c.rewardGranted) state += " · " + t("Prämie gutgeschrieben");
      const name = el("span", "xe-name", String(c.company || ""));
      name.title = String(c.company || "");
      row.append(name, el("span", "xe-status", state));
      li.append(row, el("span", "xe-sub", day(c.createdAt)));
      list.append(li);
    }
    const max = num(data.companyRewardsMax) || 4;
    const hint = $("[data-company-limit]");
    hint.hidden = num(data.companyRewardsThisYear) < max;
    hint.textContent = fill("Du hast dieses Jahr {n} Prämien erhalten. Empfehlungen sind trotzdem willkommen.", { n: max });
  }

  function videoState(v) {
    if (v.status === "rewarded") return v.rewardLabel ? fill("Belohnt · {label}", { label: String(v.rewardLabel) }) : t("Belohnt");
    if (v.status === "not_reached") return t("Noch nicht erreicht");
    if (v.status === "declined") return lang() === "en" ? "Declined" : t("Abgelehnt");   // im Wörterbuch „Rejected“
    return t("In Prüfung");
  }

  function renderVideos() {
    const list = $("[data-list=videos]");
    list.removeAttribute("aria-busy");
    if (!data) { if (loading) placeholders(list); else list.replaceChildren(); return; }
    const items = Array.isArray(data.videos) ? data.videos : [];
    list.replaceChildren();
    if (items.length === 0) { list.append(el("li", "xe-empty", t("Noch kein Video eingereicht."))); }
    for (const v of items) {
      const li = el("li");
      const row = el("div", "xe-row");
      const name = el("span", "xe-name");
      const href = safeHttps(v.url);
      if (href) {
        const a = el("a", "", shortUrl(href));
        a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer nofollow";
        name.append(a);
      } else name.textContent = String(v.url || "");
      name.title = String(v.url || "");
      row.append(name, el("span", "xe-status", videoState(v)));
      li.append(row, el("span", "xe-sub", `${t(PLATFORM[v.platform] || "Andere")} · ${day(v.createdAt)}`));
      if (v.staffNote) li.append(el("p", "xe-note", String(v.staffNote)));
      if (v.status === "not_reached" && v.canRecheck) {
        const b = el("button", "xs-pill xs-pill--line xs-pill--sm", t("Erneut prüfen lassen"));
        b.type = "button";
        b.addEventListener("click", () => recheck(v, b));
        li.append(b);
      }
      list.append(li);
    }
  }

  function renderMinor() {
    $("[data-minor]").hidden = !(data && data.adult === false);
  }

  function render() {
    if (!member) return;
    renderState();
    renderLink();
    renderCompanies();
    renderVideos();
    renderMinor();
  }

  // ---------- Laden ----------
  async function signedIn() {
    if (typeof sb === "undefined" || !sb) return false;
    try {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) return false;
      if (typeof mfaPending === "function" && await mfaPending()) { mfaRedirect(); return false; }
      return true;
    } catch { return false; }
  }

  async function loadSite() {
    try {
      const { data: d, error } = await sb.rpc("get_my_invites");
      if (!error && d && typeof d === "object") site = d;
    } catch { /* dann eben ohne */ }
  }

  async function load() {
    if (loading || !member) return;
    loading = true;
    render();
    const siteDone = loadSite();
    try {
      if (!X) throw { status: 0 };
      data = await X.api("GET", "/me/affiliate");
      loadErr = null;
    } catch (err) {
      if (err && err.code === "SIGNED_OUT") { loading = false; showMember(false); return; }
      loadErr = err || { status: 0 };
    }
    await siteDone;
    loading = false;
    render();
    // Videos aufklappen, wenn schon welche da sind
    const details = $("[data-video-details]");
    if (data && Array.isArray(data.videos) && data.videos.length > 0) details.open = true;
  }

  // ---------- Kopieren und Teilen ----------
  async function copyText(text, button, label) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; }
    catch {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;left:-9999px;top:0";
      document.body.append(ta); ta.select();
      try { ok = document.execCommand("copy"); } catch { /* dann markieren */ }
      ta.remove();
    }
    if (!ok) { const input = $("[data-link-input]"); if (button.hasAttribute("data-copy-link")) { input.focus(); input.select(); } return; }
    button.textContent = t("Kopiert");
    clearTimeout(button._t);
    button._t = setTimeout(() => { button.textContent = t(label); }, 2000);
  }

  // ---------- Formulare ----------
  const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
  const SHORT_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com"]);
  const RULES = {
    company: {
      company: (f) => { const v = f.company.value.trim(); return v.length >= 2 && v.length <= 120 ? "" : "Wie heißt die Firma?"; },
      contactName: (f) => { const v = f.contactName.value.trim(); return v.length >= 2 && v.length <= 120 ? "" : "Wen sollen wir ansprechen?"; },
      contactEmail: (f) => { const v = f.contactEmail.value.trim(); return v.length <= 254 && EMAIL.test(v) ? "" : "Diese E-Mail-Adresse stimmt so nicht."; },
      knowsContact: (f) => (f.knowsContact.checked ? "" : "Bitte bestätige das – wir melden uns nur bei Leuten, die Bescheid wissen."),
    },
    video: {
      url: (f) => {
        const v = f.url.value.trim();
        if (!v || v.length > 500 || !/^https:\/\//i.test(v) || !safeHttps(v)) return "Das sieht nicht nach einem Video-Link aus.";
        try { if (SHORT_HOSTS.has(new URL(v).hostname.toLowerCase())) return "Bitte füg den vollständigen Link zum Video ein, nicht den Kurzlink."; } catch { /* oben geprüft */ }
        return "";
      },
      platform: () => (platform() ? "" : "Wo ist das Video online?"),
      handle: (f) => { const v = f.handle.value.trim().replace(/^@+/, ""); return v.length >= 1 && v.length <= 60 ? "" : "Unter welchem Namen bist du dort?"; },
      adLabeled: (f) => (f.adLabeled.checked ? "" : "Ohne Kennzeichnung können wir das Video nicht annehmen."),
    },
  };

  const platform = () => { const b = $("[data-platform] button[aria-pressed=true]"); return b ? b.dataset.value : ""; };

  function fieldTarget(form, name) {
    if (name === "platform") return $("[data-platform]", form);
    return form.elements[name];
  }

  function check(form, name) {
    const msg = RULES[form.dataset.form][name](form);
    const target = fieldTarget(form, name);
    const out = $(`[data-err="${name}"]`, form);
    if (out) out.textContent = msg ? t(msg) : "";
    if (target) {
      if (msg) target.setAttribute("aria-invalid", "true"); else target.removeAttribute("aria-invalid");
      const wrap = target.closest(".xu-field");
      if (wrap) wrap.classList.toggle("is-bad", !!msg);
      if (name === "platform") target.classList.toggle("is-bad", !!msg);
    }
    return !msg;
  }

  function checkAll(form) {
    let first = null;
    for (const name of Object.keys(RULES[form.dataset.form])) {
      if (!check(form, name) && !first) first = name;
    }
    if (first) {
      const target = fieldTarget(form, first);
      const focus = first === "platform" ? $("button", target) : target;
      if (focus) focus.focus();
    }
    return !first;
  }

  function status(form, text, isError) {
    const box = $("[data-form-status]", form);
    box.textContent = text || "";
    box.classList.toggle("is-error", !!isError);
  }

  function noteCount(form) {
    const out = $("[data-count=note]", form);
    if (!out) return;
    const n = form.note.value.length;
    out.textContent = n >= 900 ? `${n} / 1000` : "";
    out.classList.toggle("is-near", n >= 900);
  }

  function guessPlatform(form) {
    if (platformPicked || !platformSeg) return;
    let host = "";
    try { host = new URL(form.url.value.trim()).hostname.toLowerCase().replace(/^www\./, ""); } catch { return; }
    const guess = /(^|\.)tiktok\.com$/.test(host) ? "tiktok"
      : /(^|\.)instagram\.com$/.test(host) ? "instagram"
        : /(^|\.)(youtube\.com|youtu\.be)$/.test(host) ? "youtube" : "";
    if (guess && guess !== platform()) { platformSeg.set(guess); if ($("[data-err=platform]", form).textContent) check(form, "platform"); }
  }

  async function submit(form) {
    if (form.dataset.busy === "1") return;
    status(form, "");
    if (!checkAll(form)) return;
    const kind = form.dataset.form;
    let path, body;
    if (kind === "company") {
      path = "/me/affiliate/companies";
      body = { company: form.company.value.trim(), contactName: form.contactName.value.trim(), contactEmail: form.contactEmail.value.trim(),
        note: form.note.value.trim(), knowsContact: form.knowsContact.checked === true };
    } else {
      path = "/me/affiliate/videos";
      body = { url: form.url.value.trim(), platform: platform(), handle: form.handle.value.trim().replace(/^@+/, ""), adLabeled: form.adLabeled.checked === true };
    }
    form.dataset.busy = "1";
    form.classList.add("is-sending");
    const button = $("button[type=submit]", form);
    button.setAttribute("aria-busy", "true");
    try {
      if (!X) throw { status: 0 };
      const res = await X.api("POST", path, body);
      if (kind === "company") {
        if (res && res.company && data) data.companies = [res.company, ...(Array.isArray(data.companies) ? data.companies : [])];
        form.reset();
        noteCount(form);
        form.hidden = true;
        const done = $("[data-done=company]");
        done.hidden = false;
        done.focus();
      } else {
        if (res && res.video && data) data.videos = [res.video, ...(Array.isArray(data.videos) ? data.videos : [])];
        form.reset();
        platformPicked = false;
        if (platformSeg) { $$("[data-platform] button").forEach((b) => b.setAttribute("aria-pressed", "false")); platformSeg.place(); $("[data-platform]").classList.remove("is-ready"); }
        status(form, t("Eingereicht. Wir schauen uns das Video an und tragen das Ergebnis hier ein."));
      }
      render();
    } catch (e) {
      // Eingaben bleiben stehen
      if (kind === "company" && e && e.code === "ALREADY_REFERRED") status(form, t("Mit dieser Firma sind wir schon in Kontakt. Danke, dass du an uns gedacht hast."));
      else status(form, errorText(e), true);
    } finally {
      form.dataset.busy = "";
      form.classList.remove("is-sending");
      button.removeAttribute("aria-busy");
    }
  }

  async function recheck(v, button) {
    const msg = $("[data-video-msg]");
    button.disabled = true;
    msg.textContent = "";
    msg.classList.remove("is-error");
    try {
      if (!X) throw { status: 0 };
      await X.api("POST", `/me/affiliate/videos/${encodeURIComponent(String(v.id || ""))}/recheck`, {});
      v.status = "review";
      v.canRecheck = false;
      render();
    } catch (e) {
      button.disabled = false;
      msg.classList.add("is-error");
      msg.textContent = errorText(e);
    }
  }

  function wireForms() {
    for (const form of $$("form[data-form]")) {
      const rules = RULES[form.dataset.form];
      form.addEventListener("submit", (e) => { e.preventDefault(); submit(form); });
      // Prüfen beim Verlassen eines Felds, danach bei jeder Änderung, solange ein Fehler steht
      form.addEventListener("focusout", (e) => {
        const name = e.target && e.target.name;
        if (name && rules[name] && (e.target.value !== "" || e.target.type === "checkbox")) check(form, name);
      });
      form.addEventListener("input", (e) => {
        const name = e.target && e.target.name;
        if (name === "note") noteCount(form);
        if (name === "url") guessPlatform(form);
        if (name && rules[name] && e.target.getAttribute("aria-invalid") === "true") check(form, name);
      });
      form.addEventListener("change", (e) => {
        const name = e.target && e.target.name;
        if (name && rules[name] && e.target.type === "checkbox") check(form, name);
      });
    }
    const seg = $("[data-platform]");
    if (seg && K && typeof K.seg === "function") {
      platformSeg = K.seg(seg, () => { platformPicked = true; check(seg.closest("form"), "platform"); });
    } else if (seg) {
      seg.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-value]");
        if (!b) return;
        $$("button", seg).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        platformPicked = true;
        check(seg.closest("form"), "platform");
      });
      platformSeg = { set(v) { $$("button", seg).forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.value === v))); }, place() {} };
    }
    $("[data-again=company]").addEventListener("click", () => {
      const form = $("form[data-form=company]");
      $("[data-done=company]").hidden = true;
      form.hidden = false;
      status(form, "");
      form.company.focus();
    });
  }

  function wire() {
    wireForms();
    $("[data-copy-link]").addEventListener("click", (e) => copyText($("[data-link-input]").value, e.currentTarget, "Link kopieren"));
    $("[data-share-link]").addEventListener("click", async () => {
      const url = linkUrl();
      if (!url) return;
      try { await navigator.share({ title: "Xyntal", text: t("Ich bin bei Xyntal. Komm dazu, dann bekommen wir beide 7 Tage Plus:"), url }); }
      catch { /* abgebrochen */ }
    });
    $("[data-link-input]").addEventListener("focus", (e) => e.target.select());
    // „So reichst du ein“: eingeloggt den Video-Teil öffnen
    const openVideo = () => {
      if (!member) return;
      const details = $("[data-video-details]");
      details.open = true;
    };
    $("[data-video-jump]").addEventListener("click", openVideo);
    if (location.hash === "#video-einreichen") window.addEventListener("load", openVideo, { once: true });
    window.addEventListener("hashchange", () => { if (location.hash === "#video-einreichen") openVideo(); });
    window.addEventListener("online", () => { if (member && (loadErr || !data)) load(); else render(); });
    window.addEventListener("offline", render);
    // Statuswörter und Zahlentexte in der gewählten Sprache neu setzen
    document.addEventListener("xyntal:lang", render);
  }

  async function start() {
    if (K) { K.watch(); K.faq($("[data-faq]")); }
    wire();
    if (!(await signedIn())) { showMember(false); return; }
    showMember(true);
    if (location.hash === "#video-einreichen") $("[data-video-details]").open = true;
    load();
  }
  start();
})();
