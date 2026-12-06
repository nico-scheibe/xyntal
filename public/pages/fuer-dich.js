// /fuer-dich – Vorschläge aus dem Matching des App-Servers (dieselben wie unter „Entdecken“ in
// der App): Passung, Erklärung, Speichern, „Passt nicht“ und „Nachricht schreiben“.
// Sichtbarkeit, Blockierungen und ausgeblendete Personen regelt allein der Server.
// Aussehen: fuer-dich.css (.fd-…). Texte vom Server kommen schon in der gewählten Sprache (data-no-i18n).
(() => {
  const X = window.XyntalApp;
  const { esc, t } = X;
  const list = document.getElementById("list");
  const detail = document.getElementById("detail");
  const toolbar = document.getElementById("toolbar");
  const sortNote = document.getElementById("sort-note");
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const HANDLE = /^[a-z0-9äöü][a-z0-9äöü_-]{2,19}$/;
  const FIT = 60; // ab diesem Wert zählt ein Faktor als „passt“, darunter als „offen“
  list.tabIndex = -1; // Fokusziel nach „Zurück“, wenn die Karte nicht mehr da ist
  let view = "people", people = [], me = null, canMessage = false, openId = "", scrollBack = 0;
  const counts = { people: null, saved: null };

  const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
  const ICON = {
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.6v.1"/>'),
    bookmark: svg('<path d="M6.5 4h11v16.5L12 16.5l-5.5 4z"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  };

  const initials = (name) => (String(name || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("") || "?").toUpperCase();
  const handleOf = (p) => (p.websiteCard && HANDLE.test(p.websiteCard.handle || "") ? p.websiteCard.handle : "");
  const fail = (err) => esc((err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal."));
  // IDs kommen vom Server, gehen aber in API-Pfade und Selektoren – wie ?person= nur als UUID.
  const valid = (rows) => (Array.isArray(rows) ? rows.filter((p) => p && UUID.test(p.id || "")) : []);
  const pct = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
  const fitLabel = (v) => t("{n} % Passung").replace("{n}", v);
  const messageHref = (p) => (canMessage && UUID.test(p.websiteId || "") ? `nachrichten?an=${encodeURIComponent(p.websiteId)}` : "");
  // Art der Zusammenarbeit, die die Person sucht – nur wenn der Server sie mitliefert und wir sie kennen
  function intentOf(p) {
    const hit = p.collaborationIntent ? X.INTENT.find(([key]) => key === p.collaborationIntent) : null;
    return hit && hit[0] ? X.label(hit[1]) : "";
  }

  function avatar(p, { large = false, link = "" } = {}) {
    const inner = /^data:image\/(jpeg|png);base64,/.test(p.avatar || "") ? `<img src="${esc(p.avatar)}" alt="">` : esc(initials(p.displayName));
    const cls = `fd-avatar${large ? " fd-avatar-lg" : ""}`;
    // Der Name daneben ist derselbe Link; das Bild bleibt für Tastatur und Vorleser stumm.
    return link
      ? `<a class="${cls}" href="${link}" tabindex="-1" aria-hidden="true" data-no-i18n>${inner}</a>`
      : `<span class="${cls}" aria-hidden="true" data-no-i18n>${inner}</span>`;
  }
  function ring(n, large = false) {
    const v = pct(n);
    return `<span class="fd-ring${large ? " fd-ring-lg" : ""}" role="img" aria-label="${esc(fitLabel(v))}" data-no-i18n>
      <svg viewBox="0 0 36 36" aria-hidden="true" focusable="false"><circle class="fd-ring-track" cx="18" cy="18" r="15.9155"/><circle class="fd-ring-value" cx="18" cy="18" r="15.9155" stroke-dasharray="${v} 100" transform="rotate(-90 18 18)"/></svg>
      <span class="fd-ring-num" aria-hidden="true">${v}<small>%</small></span></span>`;
  }
  const saveIconButton = (p, saved) =>
    `<button class="fd-icon-btn" type="button" data-save="${esc(p.id)}" aria-pressed="${saved}" aria-label="${esc(t("Speichern"))}" title="${esc(t("Speichern"))}">${ICON.bookmark}</button>`;

  function card(p) {
    const saved = view === "saved" || p.saved === true;
    const handle = handleOf(p);
    const profile = handle ? `/${esc(handle)}` : "";
    const intent = intentOf(p);
    const reasons = (p.topFactors || []).map((f) => f.detail || f.label).filter(Boolean).slice(0, 3);
    const message = messageHref(p);
    return `
      <article class="fd-card" data-person="${esc(p.id)}">
        <div class="fd-card-head">
          ${avatar(p, { link: profile })}
          <div class="fd-who">
            <h3 class="fd-name" data-no-i18n>${profile ? `<a href="${profile}">${esc(p.displayName)}</a>` : esc(p.displayName)}</h3>
            ${p.headline ? `<p class="fd-role" data-no-i18n>${esc(p.headline)}</p>` : ""}
          </div>
          ${ring(p.overall)}
        </div>
        ${intent ? `<div class="fd-seek"><p class="fd-label">${esc(t("Sucht"))}</p><p class="fd-seek-text" data-no-i18n>${esc(intent)}</p></div>` : ""}
        ${reasons.length
          ? `<ul class="fd-reasons">${reasons.map((r) => `<li>${ICON.check}<span data-no-i18n>${esc(r)}</span></li>`).join("")}</ul>`
          : view === "people" && p.reason ? `<p class="fd-note" data-no-i18n>${esc(p.reason)}</p>` : ""}
        ${p.lowData ? `<p class="fd-note">${esc(t("Wenige Angaben"))}</p>` : ""}
        <button class="fd-why" type="button" data-open="${esc(p.id)}">${esc(t("Warum es passt"))} <span aria-hidden="true">→</span></button>
        <div class="fd-card-foot">
          ${message ? `<a class="fd-btn fd-btn-primary" href="${message}">${esc(t("Nachricht schreiben"))}</a>` : ""}
          ${saveIconButton(p, saved)}
          ${view === "people" ? `<button class="fd-icon-btn" type="button" data-dismiss="${esc(p.id)}" aria-label="${esc(t("Passt nicht – ausblenden"))}" title="${esc(t("Passt nicht – ausblenden"))}">${ICON.close}</button>` : ""}
        </div>
      </article>`;
  }

  function empty() {
    return view === "saved"
      ? `<div class="fd-empty"><p class="fd-empty-title">${esc(t("Noch nichts gespeichert"))}</p><p class="fd-empty-text">${esc(t("Tipp auf das Lesezeichen an einem Vorschlag, um dir die Person für später zu merken."))}</p></div>`
      : `<div class="fd-empty"><p class="fd-empty-title">${esc(t("Gerade keine Vorschläge"))}</p><p class="fd-empty-text">${esc(t("Je mehr du im Profil unter „Matching“ angibst, desto mehr passende Leute findet Xyntal für dich."))}</p><a class="fd-btn" href="profil#matching">${esc(t("Matching-Angaben ergänzen"))}</a></div>`;
  }

  function setCount(key, n) {
    counts[key] = n === null ? null : Math.max(0, n);
    const el = document.querySelector(`[data-count="${key}"]`);
    if (el) el.textContent = counts[key] === null ? "" : String(counts[key]);
  }
  // „Sortiert nach Passung“ stimmt nur für die Vorschläge; Gespeichertes kommt nach Speicherdatum.
  const syncSortNote = () => { sortNote.hidden = view !== "people"; };

  async function loadList() {
    const wanted = view;
    list.innerHTML = `<p class="fd-status" role="status">${esc(t("Wird geladen …"))}</p>`;
    syncSortNote();
    try {
      const data = wanted === "saved"
        ? await X.api("GET", "/matches/interactions?action=saved")
        : await X.api("GET", "/matches/people?limit=30");
      if (wanted !== view) return;
      people = valid(data.people);
      setCount(wanted, people.length);
      list.innerHTML = people.length ? people.map(card).join("") : empty();
    } catch (err) {
      if (wanted !== view) return;
      list.innerHTML = `<p class="fd-status error" role="status">${fail(err)}</p>`;
      if (err && err.code === "SIGNED_OUT") location.replace("login?next=fuer-dich");
    }
  }
  // Anzahl hinter dem Reiter, der gerade nicht offen ist (beim Start und nach „Passt nicht“)
  async function refreshCount(key) {
    try {
      const data = await X.api("GET", key === "saved" ? "/matches/interactions?action=saved" : "/matches/people?limit=30");
      if (view !== key) setCount(key, valid(data.people).length);
    } catch { /* die bisherige Zahl bleibt */ }
  }

  // Hinweiskarte im Seitenkopf: was den eigenen Vorschlägen noch fehlt. Die Texte stehen deutsch
  // im Dokument, i18n.js übersetzt sie beim Einfügen und beim Sprachwechsel.
  async function loadTip(userId) {
    const text = document.getElementById("tip-text"), link = document.getElementById("tip-link"), linkText = document.getElementById("tip-link-text");
    if (!text || !link || !linkText) return;
    try {
      const { profile } = await X.api("GET", `/users/${encodeURIComponent(userId)}`);
      const missing = [];
      if (!(profile.goals || []).length) missing.push("Ziele");
      if (!(profile.interests || []).length) missing.push("Interessen");
      if (!(profile.skills || []).length && !(profile.techStack || []).length) missing.push("Skills");
      if (!(profile.languages || []).length) missing.push("Sprachen");
      if (missing.length) {
        const span = (s) => Object.assign(document.createElement("span"), { textContent: s });
        text.replaceChildren(span("Für genauere Vorschläge fehlen noch:"), " ");
        missing.forEach((m, i) => text.append(span(m), i < missing.length - 1 ? ", " : "."));
      } else if (!profile.workStyle) {
        text.textContent = "Mit dem Arbeitsstil-Test passt Xyntal auch eure Arbeitsweise zusammen.";
        linkText.textContent = "Test starten";
        link.setAttribute("href", "arbeitsstil");
      }
    } catch { /* der allgemeine Hinweis bleibt stehen */ }
  }

  // Zusammenfassung: erster Absatz sichtbar, der Rest hinter „Mehr lesen“
  function summaryHtml(m) {
    const paragraphs = String((m.explanation && m.explanation.summary) || "").split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    if (!paragraphs.length && !m.lowData) return "";
    const para = (s) => `<p data-no-i18n>${esc(s)}</p>`;
    return `
      <section class="fd-panel fd-summary">
        ${paragraphs.length ? para(paragraphs[0]) : ""}
        ${paragraphs.length > 1 ? `<div class="fd-summary-more" id="summary-more" hidden>${paragraphs.slice(1).map(para).join("")}</div>
          <button class="fd-more" type="button" data-more aria-expanded="false" aria-controls="summary-more">${esc(t("Mehr lesen"))}</button>` : ""}
        ${m.lowData ? `<p class="fd-note">${esc(t("Noch wenige Angaben – je mehr ihr beide ausfüllt, desto genauer wird die Passung."))}</p>` : ""}
      </section>`;
  }
  function factorList(dims, kind) {
    return `<ul class="fd-reasons">${dims.map((d) => `<li${kind === "open" ? ' class="fd-open-item"' : ""}>${kind === "open" ? ICON.info : ICON.check}<span data-no-i18n><b>${esc(d.label)}</b>${d.detail ? ` ${esc(d.detail)}` : ""}</span></li>`).join("")}</ul>`;
  }
  function factorRow(d) {
    const open = d.value < FIT;
    return `
      <div class="fd-factor">
        <div class="fd-factor-head"><span data-no-i18n>${esc(d.label)}</span><b data-no-i18n>${d.value}</b></div>
        <span class="fd-bar-track${open ? " fd-is-open" : ""}" role="img" aria-label="${esc(t("{name}: {n} von 100").replace("{name}", () => d.label).replace("{n}", () => d.value))}" data-no-i18n><i style="width:${Math.max(3, d.value)}%"></i></span>
        ${d.detail ? `<p data-no-i18n>${esc(d.detail)}</p>` : ""}
        ${d.about ? `<p class="fd-about" data-no-i18n>${esc(d.about)}</p>` : ""}
      </div>`;
  }

  function detailHtml(match, id) {
    const p = { ...match.target, id, overall: match.overall };
    const v = pct(match.overall);
    const handle = handleOf(p);
    const profile = handle ? `/${esc(handle)}` : "";
    const message = messageHref(p);
    const sub = [p.headline, intentOf(p)].filter(Boolean).join(" · ");
    const dims = (match.dimensions || []).filter((d) => d.applicable).map((d) => ({ ...d, value: pct(d.score) })).sort((a, b) => b.value - a.value);
    const fits = dims.filter((d) => d.value >= FIT), open = dims.filter((d) => d.value < FIT);
    const risks = (match.riskFactors || []).filter(Boolean);
    return `
      <article data-person="${esc(p.id)}" aria-labelledby="detail-name">
        <header class="fd-hero">
          ${avatar(p, { large: true, link: profile })}
          <div class="fd-who">
            <h2 class="fd-hero-name" id="detail-name" tabindex="-1" data-no-i18n>${esc(p.displayName)}</h2>
            ${sub ? `<p class="fd-role" data-no-i18n>${esc(sub)}</p>` : ""}
          </div>
          <div class="fd-total">${ring(v, true)}<p class="fd-label">${esc(t("Gesamt-Passung"))}</p></div>
        </header>
        ${summaryHtml(match)}
        <div class="fd-cols">
          <div class="fd-col">
            ${fits.length ? `<section class="fd-panel"><h3 class="fd-label fd-label-fit">${esc(t("Passt"))}</h3>${factorList(fits, "fit")}</section>` : ""}
            ${open.length || risks.length ? `<section class="fd-panel"><h3 class="fd-label fd-label-open">${esc(t("Offen – gut zum Fragen"))}</h3>
              ${open.length ? factorList(open, "open") : ""}
              ${risks.length ? `<p class="fd-note">${esc(t("Achte auf:"))} <span data-no-i18n>${esc(risks.join(" · "))}</span></p>` : ""}
            </section>` : ""}
          </div>
          ${dims.length ? `<section class="fd-panel">
            <h3 class="fd-panel-title">${esc(dims.length === 1 ? t("Der Faktor") : t("Die {n} Faktoren").replace("{n}", () => dims.length))}</h3>
            <div class="fd-factors">${dims.map(factorRow).join("")}</div>
            <a class="fd-link" href="/matching">${esc(t("So berechnen wir die Passung"))}</a>
          </section>` : ""}
        </div>
        ${(p.skillEvidence || []).length ? `<div class="fd-panel">${X.proofsHtml(p.skillEvidence)}</div>` : ""}
        <div class="fd-bar">
          <p class="fd-bar-who" data-no-i18n>${esc(p.displayName)} <span>· ${esc(fitLabel(v))}</span></p>
          <div class="fd-bar-actions">
            <button class="fd-btn" type="button" data-dismiss="${esc(p.id)}" aria-label="${esc(t("Passt nicht – ausblenden"))}" title="${esc(t("Passt nicht – ausblenden"))}">${ICON.close}<span class="fd-btn-text">${esc(t("Passt nicht"))}</span></button>
            <button class="fd-btn" type="button" data-save="${esc(p.id)}" aria-pressed="${match.saved === true}" aria-label="${esc(t(match.saved === true ? "Gespeichert" : "Speichern"))}">${ICON.bookmark}<span class="fd-btn-text" data-save-label>${esc(t(match.saved === true ? "Gespeichert" : "Speichern"))}</span></button>
            ${profile ? `<a class="fd-btn" href="${profile}">${esc(t("Profil ansehen"))}</a>` : ""}
            ${message ? `<a class="fd-btn fd-btn-primary" href="${message}">${esc(t("Nachricht schreiben"))}</a>` : ""}
          </div>
        </div>
      </article>`;
  }
  const backButton = () => `<button class="fd-back" type="button" data-close><span aria-hidden="true">←</span> ${esc(t(view === "saved" ? "Zurück" : "Alle Vorschläge"))}</button>`;

  async function openDetail(id, { push = true } = {}) {
    if (!UUID.test(id || "")) return;
    if (detail.hidden) scrollBack = window.scrollY;
    openId = id;
    detail.hidden = false;
    list.hidden = true;
    toolbar.hidden = true;
    detail.innerHTML = `<div class="fd-detail">${backButton()}<p class="fd-status" role="status">${esc(t("Passung wird berechnet …"))}</p></div>`;
    if (push) history.replaceState(null, "", `fuer-dich?person=${encodeURIComponent(id)}`);
    detail.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    try {
      const { match } = await X.api("GET", `/matches/people/${encodeURIComponent(id)}`);
      if (openId !== id) return;
      detail.innerHTML = `<div class="fd-detail">${backButton()}${detailHtml(match, id)}</div>`;
      detail.querySelector("h2").focus({ preventScroll: true });
    } catch (err) {
      if (openId !== id) return;
      detail.innerHTML = `<div class="fd-detail">${backButton()}<p class="fd-status error" role="status">${err && err.status === 404 ? esc(t("Dieses Profil ist nicht (mehr) sichtbar.")) : fail(err)}</p></div>`;
    }
  }
  // `restore`: zurück an die Stelle der Liste, von der man kam – Scrollposition und Fokus auf
  // „Warum es passt“ der Karte; ist die Karte weg (ausgeblendet, Deeplink), auf die Liste.
  function closeDetail({ restore = false } = {}) {
    const wasOpen = !detail.hidden, id = openId;
    openId = "";
    detail.hidden = true;
    detail.innerHTML = "";
    list.hidden = false;
    toolbar.hidden = false;
    history.replaceState(null, "", "fuer-dich");
    if (!wasOpen || !restore) return;
    window.scrollTo({ top: scrollBack, behavior: "instant" });
    (list.querySelector(`[data-open="${CSS.escape(id)}"]`) || list).focus({ preventScroll: true });
  }
  // Escape schließt die Detailansicht – außer ein Dialog (z. B. „Passt nicht“) oder der Assistent ist offen
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || detail.hidden) return;
    if (document.querySelector("dialog[open]") || (e.target.closest && e.target.closest(".sc"))) return;
    closeDetail({ restore: true });
  });

  document.addEventListener("click", async (e) => {
    const tab = e.target.closest("[data-view]");
    if (tab) {
      view = tab.dataset.view;
      document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b === tab)));
      closeDetail();
      loadList();
      return;
    }
    const open = e.target.closest("[data-open]");
    if (open) return openDetail(open.dataset.open);
    if (e.target.closest("[data-close]")) return closeDetail({ restore: true });

    const more = e.target.closest("[data-more]");
    if (more) {
      const rest = document.getElementById(more.getAttribute("aria-controls"));
      const show = more.getAttribute("aria-expanded") !== "true";
      if (rest) rest.hidden = !show;
      more.setAttribute("aria-expanded", String(show));
      more.textContent = t(show ? "Weniger anzeigen" : "Mehr lesen");
      return;
    }

    const save = e.target.closest("[data-save]");
    if (save) {
      if (!UUID.test(save.dataset.save)) return;
      const on = save.getAttribute("aria-pressed") !== "true";
      save.disabled = true;
      try {
        await X.record(save.dataset.save, on ? "saved" : "unsaved");
        document.querySelectorAll(`[data-save="${CSS.escape(save.dataset.save)}"]`).forEach((b) => {
          b.setAttribute("aria-pressed", String(on));
          const label = b.querySelector("[data-save-label]");
          if (label) { label.textContent = t(on ? "Gespeichert" : "Speichern"); b.setAttribute("aria-label", label.textContent); }
        });
        const known = people.find((p) => p.id === save.dataset.save);
        if (known) known.saved = on;
        if (counts.saved !== null) setCount("saved", counts.saved + (on ? 1 : -1));
        if (!on && view === "saved") loadList();
      } catch (err) { alertIn(save, err); } finally { save.disabled = false; }
      return;
    }
    const dismiss = e.target.closest("[data-dismiss]");
    if (dismiss) {
      const id = dismiss.dataset.dismiss;
      if (!UUID.test(id)) return;
      const choice = await X.askDismissReason();
      if (!choice) return;
      try {
        await X.record(id, "dismissed", { reason: choice.reason, note: choice.note || null });
        const shown = list.querySelector(`[data-person="${CSS.escape(id)}"]`);
        if (shown) {
          shown.remove();
          people = people.filter((p) => p.id !== id);
          setCount(view, people.length);
        }
        if (!list.querySelector("[data-person]")) list.innerHTML = empty();
        if (openId === id) closeDetail({ restore: true });
        // der andere Reiter kann die Person auch enthalten haben
        refreshCount(view === "people" ? "saved" : "people");
      } catch (err) { alertIn(dismiss, err); }
    }
  });
  function alertIn(button, err) {
    const host = button.closest(".fd-card-foot, .fd-bar");
    if (!host) return;
    let el = host.querySelector(".fd-status");
    if (!el) { el = document.createElement("p"); el.className = "fd-status error"; el.setAttribute("role", "status"); host.append(el); }
    el.textContent = (err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal.");
  }

  async function start() {
    me = await currentMember();
    if (!me) { location.replace("login?next=fuer-dich"); return; }
    canMessage = me.status !== "rejected";
    let s;
    try { s = await X.session(); } catch (err) { list.innerHTML = `<p class="fd-status error" role="status">${fail(err)}</p>`; return; }
    loadTip(s.userId);
    loadList();
    refreshCount("saved");
    const person = new URLSearchParams(location.search).get("person");
    if (person && UUID.test(person)) openDetail(person, { push: false });
  }
  document.addEventListener("xyntal:lang", () => {
    if (!me) return;
    loadList();
    if (openId) openDetail(openId, { push: false });
  });
  setTimeout(start, 300);
})();
