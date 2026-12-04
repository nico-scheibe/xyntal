// /empfehlen – Empfehlungsprogramm: eigener Einladungslink (invite.js, Supabase), Firma empfehlen und Video
// einreichen (App-Server über app-api.js: GET /me/affiliate, POST /me/affiliate/companies, POST /me/affiliate/videos,
// POST /me/affiliate/videos/:id/recheck). Texte wie in der Desktop-App (docs/UX-AFFILIATE.md im App-Repo).
// Daten vom Server und Eingaben landen nur per textContent auf der Seite, Video-Links nur als https-href.
(() => {
  const X = window.XyntalApp;
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const lang = () => (window.XyntalI18n ? window.XyntalI18n.get() : document.documentElement.lang === "en" ? "en" : "de");
  const locale = () => (lang() === "en" ? "en-GB" : "de-DE");
  // Wörter, die im allgemeinen Wörterbuch (i18n-en.js) anders übersetzt sind
  const EN_LABELS = { "Abgelehnt": "Declined" };
  const L = (de) => (lang() === "en" && EN_LABELS[de]) || t(de);
  const fill = (de, vars) => Object.entries(vars).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), L(de));
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  // Fehlermeldungen des App-Servers kommen englisch; die bekannten auf Deutsch zeigen.
  const SERVER_DE = {
    "The company name can be at most 120 characters.": "Der Firmenname darf höchstens 120 Zeichen lang sein.",
    "The contact's name can be at most 120 characters.": "Der Name der Ansprechperson darf höchstens 120 Zeichen lang sein.",
    "Enter a valid e-mail address for the contact.": "Gib eine gültige E-Mail-Adresse der Ansprechperson an.",
    "The note can be at most 1000 characters.": "Die Notiz darf höchstens 1000 Zeichen lang sein.",
    "Enter the company's name.": "Gib den Namen der Firma an.",
    "Enter the name of your contact person.": "Gib den Namen deiner Ansprechperson an.",
    "Only recommend companies where you know the contact person.": "Empfiehl nur Firmen, deren Ansprechperson du kennst.",
    "Enter the link to your video (https, at most 500 characters).": "Gib den Link zu deinem Video an (https, höchstens 500 Zeichen).",
    "Choose the platform of your video.": "Wähle die Plattform deines Videos.",
    "Your account name can be at most 60 characters.": "Dein Name dort darf höchstens 60 Zeichen lang sein.",
    "Label the video as an ad first.": "Kennzeichne das Video zuerst als Werbung.",
    "This video has already been submitted.": "Dieses Video wurde schon eingereicht.",
    "You have recommended many companies today. Try again tomorrow.": "Du hast heute schon viele Firmen empfohlen. Versuch es morgen wieder.",
    "You already have 5 videos waiting for a check. Wait until they are checked.": "Du hast schon 5 Videos in Prüfung. Warte, bis sie geprüft sind.",
    "You have submitted many videos today. Try again tomorrow.": "Du hast heute schon viele Videos eingereicht. Versuch es morgen wieder.",
    "You can ask for another check once every 7 days.": "Erneut prüfen lassen geht einmal alle 7 Tage.",
    "Only a video that has not reached the views yet can be checked again.": "Erneut prüfen lassen geht nur bei Videos, die die Aufrufe noch nicht erreicht haben.",
    "Video not found.": "Video nicht gefunden.",
  };
  const SEND_FAILED = "Konnte nicht gesendet werden. Versuch es gleich noch mal.";
  function errorText(err) {
    if (!err || !err.status) return t(SEND_FAILED);                       // Netz weg
    if (err.code === "ALREADY_REFERRED") return t("Diese Firma ist bei uns schon im Gespräch. Danke, dass du an uns gedacht hast.");
    if (err.code === "VALIDATION_FAILED" || err.code === "RATE_LIMITED" || err.status === 404) {
      const msg = String(err.message || "");
      return lang() === "de" ? SERVER_DE[msg] || msg || t(SEND_FAILED) : msg || t(SEND_FAILED);
    }
    return t(SEND_FAILED);
  }

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const day = (iso) => {
    const d = new Date(iso || "");
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
  };
  // Nur echte https-Adressen werden zu Links
  const safeHttps = (url) => {
    try { const u = new URL(String(url || "")); return u.protocol === "https:" && !u.username && !u.password ? u.href : ""; }
    catch { return ""; }
  };
  const shortUrl = (url) => {
    try { const u = new URL(url); return (u.hostname.replace(/^www\./, "") + u.pathname).replace(/\/$/, ""); } catch { return String(url || ""); }
  };

  const guest = $("[data-aff-guest]"), member = $("[data-aff-member]"), loading = $("[data-aff-loading]");
  const offline = $("[data-aff-offline]"), summary = $("[data-aff-summary]"), vouchersBox = $("[data-aff-vouchers]");
  const companiesBox = $("[data-aff-companies]"), videosBox = $("[data-aff-videos]"), videoMsg = $("[data-aff-video-msg]");
  let data = null;      // Antwort von GET /me/affiliate
  let gate = null;      // Fehler beim Verbinden mit dem App-Konto (oder null)
  let loadingNow = false;

  // ---------- Darstellung ----------
  const COMPANY_STATUS = { submitted: "Eingereicht", in_talks: "Im Gespräch", won: "Vertrag zustande gekommen", lost: "Nicht zustande gekommen" };
  const PLATFORM = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", other: "Andere" };

  function renderGate() {
    const ready = !!data && !gate;
    $$("[data-aff-ready]").forEach((n) => { n.hidden = !ready; });
    $$("[data-aff-gate]").forEach((box) => {
      box.replaceChildren();
      box.hidden = ready || (!gate && !data);
      box.setAttribute("data-no-i18n", "");
      if (box.hidden) return;
      const net = gate && !gate.status;
      // Ohne Netz steht der Hinweis schon oben (data-aff-offline); hier nur der Knopf
      if (!net) box.append(el("p", "", t("Firmenempfehlungen und Videos laufen über dein Xyntal-Konto in der App. Verbinde es einmal, dann geht es hier weiter.")));
      if (!net && gate.message) box.append(el("p", "xm-error", String(gate.message)));
      const actions = el("div", "xm-actions");
      const retry = el("button", "btn btn-small btn-ghost", net ? t("Noch einmal versuchen") : t("Verbinden"));
      retry.type = "button";
      retry.addEventListener("click", () => load());
      actions.append(retry);
      if (gate.code === "BIRTHDATE_REQUIRED") {
        const a = el("a", "btn btn-small", t("Geburtsdatum eintragen"));
        a.href = "/profil#matching";
        actions.prepend(a);
      }
      box.append(actions);
    });
  }

  function renderSummary() {
    summary.hidden = false;
    if (!data) { summary.textContent = loadingNow ? "…" : ""; summary.hidden = !loadingNow; return; }
    summary.textContent = fill("{days} Plus-Tage verdient · {rewards} Prämien erhalten",
      { days: Number(data.plusDaysEarned) || 0, rewards: Number(data.rewardsReceived) || 0 });
  }

  function renderVouchers() {
    const list = (data && Array.isArray(data.vouchers)) ? data.vouchers : [];
    vouchersBox.replaceChildren();
    vouchersBox.hidden = list.length === 0;
    for (const v of list) {
      const li = el("li");
      const text = el("span");
      text.append(t("Dein Gutschein:") + " ", el("code", "", String(v.code || "")), ` (${String(v.label || "")}) – `);
      const a = el("a", "text-link", t("einlösen unter Tarif"));
      a.href = "/tarif";
      text.append(a);
      const copy = el("button", "btn btn-small btn-ghost", t("Kopieren"));
      copy.type = "button";
      copy.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(String(v.code || "")); copy.textContent = t("Kopiert"); setTimeout(() => { copy.textContent = t("Kopieren"); }, 2000); }
        catch { /* Code steht ja da */ }
      });
      li.append(text, copy);
      vouchersBox.append(li);
    }
  }

  function renderCompanies() {
    const list = (data && Array.isArray(data.companies)) ? data.companies : [];
    companiesBox.replaceChildren();
    companiesBox.hidden = list.length === 0;
    for (const c of list) {
      const li = el("li");
      const row = el("div", "aff-row");
      let state = L(COMPANY_STATUS[c.status] || "Eingereicht");
      if (c.status === "won" && c.rewardGranted) state += " · " + L("Prämie gutgeschrieben");
      row.append(el("span", "aff-name", String(c.company || "")), el("span", "aff-state", state));
      li.append(row, el("span", "aff-sub", day(c.createdAt)));
      companiesBox.append(li);
    }
    const max = Number(data && data.companyRewardsMax) || 4;
    $("[data-aff-company-limit]").hidden = !data || (Number(data.companyRewardsThisYear) || 0) < max;
    $("[data-aff-minor]").hidden = !data || data.adult !== false;
  }

  function renderVideos() {
    const list = (data && Array.isArray(data.videos)) ? data.videos : [];
    videosBox.replaceChildren();
    videosBox.hidden = list.length === 0;
    for (const v of list) {
      const li = el("li");
      const row = el("div", "aff-row");
      const name = el("span", "aff-name");
      const href = safeHttps(v.url);
      if (href) {
        const a = el("a", "", shortUrl(href));
        a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer";
        name.append(a);
      } else name.textContent = String(v.url || "");
      let state;
      if (v.status === "rewarded") state = v.rewardLabel ? fill("Belohnt · {label}", { label: String(v.rewardLabel) }) : L("Belohnt");
      else if (v.status === "not_reached") state = L("Noch nicht erreicht");
      else if (v.status === "declined") state = L("Abgelehnt");
      else state = L("In Prüfung");
      row.append(name, el("span", "aff-state", state));
      li.append(row, el("span", "aff-sub", `${L(PLATFORM[v.platform] || "Andere")} · ${day(v.createdAt)}`));
      if (v.staffNote && (v.status === "rewarded" || v.status === "declined" || v.status === "not_reached")) {
        li.append(el("p", "aff-note", String(v.staffNote)));
      }
      if (v.status === "not_reached" && v.canRecheck) {
        const b = el("button", "btn btn-small btn-ghost", L("Erneut prüfen lassen"));
        b.type = "button";
        b.addEventListener("click", () => recheck(v, b));
        li.append(b);
      }
      videosBox.append(li);
    }
  }

  function render() {
    offline.hidden = !(gate && !gate.status && !data) && navigator.onLine !== false;
    renderSummary();
    renderGate();
    renderVouchers();
    renderCompanies();
    renderVideos();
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

  function showGuest() {
    loading.hidden = true; member.hidden = true; guest.hidden = false;
  }

  async function load() {
    if (loadingNow || !X) return;
    loadingNow = true;
    render();
    try {
      data = await X.api("GET", "/me/affiliate");
      gate = null;
    } catch (err) {
      if (err && err.code === "SIGNED_OUT") { loadingNow = false; showGuest(); return; }
      gate = err || { status: 0 };
    }
    loadingNow = false;
    render();
  }

  // ---------- Dialoge ----------
  const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
  function formReady(form) {
    if (form.dataset.form === "company") {
      return form.company.value.trim().length >= 2 && form.contactName.value.trim().length >= 2
        && EMAIL.test(form.contactEmail.value.trim()) && form.knowsContact.checked;
    }
    return form.url.value.trim() !== "" && !!form.querySelector("input[name=platform]:checked") && form.adLabeled.checked;
  }
  function sync(form) { $("[data-submit]", form).disabled = form.dataset.busy === "1" || !formReady(form); }
  const errorBox = (form) => $("[data-form-error]", form);

  function open(kind) {
    if (!data || gate) return;
    const dlg = $(`[data-dialog="${kind}"]`), form = $("form", dlg);
    errorBox(form).textContent = "";
    sync(form);
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    const first = $("input", form);
    if (first) first.focus();
  }

  async function submit(form) {
    if (form.dataset.busy === "1") return;
    const err = errorBox(form);
    err.textContent = "";
    if (!formReady(form)) { sync(form); return; }
    let path, body;
    if (form.dataset.form === "company") {
      path = "/me/affiliate/companies";
      body = { company: form.company.value.trim(), contactName: form.contactName.value.trim(), contactEmail: form.contactEmail.value.trim(),
        note: form.note.value.trim(), knowsContact: form.knowsContact.checked === true };
    } else {
      const url = form.url.value.trim();
      if (!/^https:\/\//i.test(url) || !safeHttps(url)) { err.textContent = t("Das sieht nicht nach einem Video-Link aus."); return; }
      path = "/me/affiliate/videos";
      body = { url, platform: form.querySelector("input[name=platform]:checked").value, handle: form.handle.value.trim(), adLabeled: form.adLabeled.checked === true };
    }
    form.dataset.busy = "1";
    sync(form);
    try {
      const res = await X.api("POST", path, body);
      if (res && res.company && data) data.companies = [res.company, ...(data.companies || [])];
      if (res && res.video && data) data.videos = [res.video, ...(data.videos || [])];
      form.reset();
      form.closest("dialog").close();
      render();
    } catch (e) {
      err.textContent = errorText(e);     // Dialog bleibt offen, Eingaben bleiben
    } finally {
      form.dataset.busy = "";
      sync(form);
    }
  }

  async function recheck(v, button) {
    button.disabled = true;
    videoMsg.textContent = "";
    videoMsg.className = "xm-status";
    try {
      await X.api("POST", `/me/affiliate/videos/${encodeURIComponent(String(v.id || ""))}/recheck`, {});
      v.status = "review";
      v.canRecheck = false;
      render();
    } catch (e) {
      button.disabled = false;
      videoMsg.className = "xm-status error";
      videoMsg.textContent = errorText(e);
    }
  }

  function wire() {
    $$("[data-open]").forEach((b) => b.addEventListener("click", () => open(b.dataset.open)));
    $$(".aff-dialog form").forEach((form) => {
      form.addEventListener("input", () => sync(form));
      form.addEventListener("change", () => sync(form));
      form.addEventListener("submit", (e) => { e.preventDefault(); submit(form); });
      $("[data-close]", form).addEventListener("click", () => form.closest("dialog").close());
    });
    window.addEventListener("online", () => { if (!member.hidden && (gate || !data)) load(); });
    window.addEventListener("offline", render);
    // Statuswörter neu in der gewählten Sprache; die Server-Texte (Gutschein, Prämie) kommen in der Seitensprache
    document.addEventListener("xyntal:lang", () => { if (!member.hidden) load(); });
  }

  async function start() {
    wire();
    if (!(await signedIn())) { showGuest(); return; }
    loading.hidden = true; guest.hidden = true; member.hidden = false;
    load();
  }
  start();
})();
