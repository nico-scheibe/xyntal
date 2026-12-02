// Öffentliche Preisseite (/preise): Tarife und Grenzen aus dem App-Server (GET /billing/plans),
// dieselbe Quelle wie Profil → Tarif und der Xyntal-Assistent. Ohne Konto und ohne Supabase.
// Darstellung: alle Tarife als Karten in zwei Reihen (pages/tarife-kit.js → tiers, tarife.css 10),
// darunter KI-Guthaben und Vergleich. Jede Zahl kommt aus dieser einen Antwort – nichts ist fest eingetragen.
(() => {
  const X = window.XyTarife;
  const tiersBox = document.querySelector("[data-tiers]");
  if (!X || !tiersBox) return;
  const { en, T, esc, euro, count, bytes, clamp } = X;
  const K = X.tiers;
  const $ = (s, root = document) => root.querySelector(s);

  let plans = null;
  let callCents = 0;
  let packs = [];
  let packCredits = [];
  let cycle = "month";
  let colSel = -1;        // im Vergleich hervorgehobene Spalte (-1 = keine)
  let aiPlan = null;      // Tarif in der Guthaben-Anzeige; null = der erste mit KI
  let pack = 0;
  let month = 1;
  let signedIn = false;
  try { signedIn = !!localStorage.getItem("sb-db-auth-token"); } catch { /* privat */ }

  const requests = (cents) => X.requests(cents, callCents);
  const lim = (v) => (v === null ? T("Unbegrenzt", "Unlimited") : String(v));
  const company = K.company;
  const price = (p) => K.planPrice(p, cycle);

  // ---- Karten ---------------------------------------------------------------------
  function ctaOf(p) {
    if (p.contactSales) return { cta: K.cta.contact(p) };
    if (K.isFree(p)) {
      return signedIn
        ? { cta: K.cta.link("/tarif", T("Zu deinem Tarif", "To your plan")) }
        : { cta: K.cta.link("/login#registrieren", T("Kostenlos starten", "Start for free")), note: T("Keine Zahlungsdaten nötig", "No payment details needed") };
    }
    return { cta: K.cta.link(signedIn ? tarifHref() : "/login?next=tarif#registrieren", T(`${p.name} wählen`, `Choose ${p.name}`)) };
  }
  // Eingeloggt: der gewählte Zeitraum geht mit nach /tarif (pages/tarif.js liest ?zeitraum=jahr).
  const tarifHref = () => (cycle === "year" ? "/tarif?zeitraum=jahr" : "/tarif");
  function renderTiers() {
    const hot = K.hotOf(plans);
    const rowsEl = $("[data-tier-rows]");
    rowsEl.innerHTML = K.rows(plans, (p) => ({
      ...ctaOf(p),
      cycle, callCents,
      hot: p === hot,
      tag: p === hot ? T("Einstieg mit KI", "Start with AI") : p.businessOnly ? T("Nur für Firmen", "Companies only") : "",
    }));
    rowsEl.removeAttribute("aria-busy");
    $("[data-cycle-slot]").innerHTML = K.cycleSwitch(plans, cycle);
    K.paintCards(document, plans, cycle);
  }
  function setCycle(next) {
    cycle = next;
    K.paintCards(document, plans, cycle, true);
    if (signedIn) document.querySelectorAll('#tarife a.xt-cta[href^="/tarif"]').forEach((a) => { a.href = tarifHref(); });
    paintCompare();
  }
  $("#tarife").addEventListener("click", (e) => {
    if (!plans) return;
    if (K.moreFromClick(e)) return;
    const next = K.cycleFromClick(e, cycle);
    if (next) setCycle(next);
  });

  // ---- KI-Guthaben -------------------------------------------------------------------
  // Zwei Anzeigen auf derselben Skala: was im Tarif steckt (füllt sich jeden Monat neu) und
  // was man selbst auflädt (bleibt). Pakete kommen aus demselben Katalog wie die Tarife.
  const tank = $(".xp-tank");
  const unitOf = (cents) => (callCents > 0 ? requests(cents) : cents / 100);
  function paintCredit() {
    const box = $("[data-credit]");
    const withAi = plans.filter((p) => p.aiIncludedCents > 0);
    if (!box || !withAi.length) { if (box) box.hidden = true; return; }
    box.hidden = false;
    const shown = plans.find((p) => p.id === aiPlan) || withAi[0];
    const chips = withAi.filter((p) => !company(p) || p === shown);
    $("[data-ai-plans]").innerHTML = chips.map((p) => `<button type="button" data-ai-plan="${esc(p.id)}" aria-pressed="${p === shown}" data-no-i18n>${esc(p.name)}</button>`).join("");
    const credit = (i) => (Number(packCredits[i]) > 0 ? Number(packCredits[i]) : packs[i]);
    const scale = Math.max(...chips.map((p) => unitOf(p.aiIncludedCents)), ...packs.map((_, i) => unitOf(credit(i))), 1);
    const show = (key, value) => {
      $(`[data-bar="${key}"]`).style.setProperty("--v", clamp(value / scale, 0.012, 1).toFixed(4));
      const n = $(`[data-n="${key}"]`);
      X.tween(n, value, (v) => { n.textContent = callCents > 0 ? count(Math.round(v)) : euro(Math.round(v * 100)); });
    };
    show("inc", unitOf(shown.aiIncludedCents));
    $('[data-unit="inc"]').textContent = callCents > 0 ? T("KI-Anfragen im Monat", "AI requests a month") : T("KI-Budget im Monat", "AI budget a month");
    box.querySelectorAll("[data-about]").forEach((a) => { a.hidden = !(callCents > 0); a.textContent = T("etwa", "about"); });
    const topRow = $('[data-tank="top"]');
    topRow.hidden = packs.length === 0;
    if (packs.length) {
      pack = clamp(pack, 0, packs.length - 1);
      $("[data-packs]").innerHTML = packs.map((c, i) => `<button type="button" data-pack="${i}" aria-pressed="${i === pack}" data-no-i18n>${esc(euro(c))}</button>`).join("");
      const got = credit(pack);
      show("top", unitOf(got));
      $('[data-unit="top"]').textContent = callCents > 0 ? T(`KI-Anfragen für ${euro(packs[pack])}`, `AI requests for ${euro(packs[pack])}`) : T(`Guthaben für ${euro(packs[pack])}`, `credit for ${euro(packs[pack])}`);
      const bonus = got > packs[pack] ? Math.round(((got - packs[pack]) / packs[pack]) * 100) : 0;
      const b = $("[data-bonus]");
      b.hidden = bonus <= 0;
      b.textContent = T(`+${bonus} % Bonus`, `+${bonus}% bonus`);
    }
    $("[data-month-n]").textContent = T(`Monat ${month}`, `Month ${month}`);
    $("[data-credit-cta]").innerHTML = signedIn
      ? `<a class="xs-tlink" href="/tarif">${T("Verbrauch ansehen und aufladen", "See usage and top up")}</a>`
      : `<a class="xs-tlink" href="/login#registrieren">${T("Konto anlegen", "Create an account")}</a>`;
  }
  $("[data-credit]")?.addEventListener("click", (e) => {
    const a = e.target.closest("[data-ai-plan]");
    const k = e.target.closest("[data-pack]");
    if (a) { aiPlan = a.dataset.aiPlan; paintCredit(); }
    if (k) { pack = Number(k.dataset.pack); paintCredit(); }
    if (e.target.closest("[data-month]")) {
      // Ein Monat vergeht: das Enthaltene läuft leer und füllt sich neu, das Aufgeladene bleibt stehen.
      month += 1;
      $("[data-month-n]").textContent = T(`Monat ${month}`, `Month ${month}`);
      const bar = $('[data-tank="inc"] .xp-tank__bar');
      tank.classList.remove("is-turn");
      bar.classList.add("is-drain");
      setTimeout(() => { bar.classList.remove("is-drain"); tank.classList.add("is-turn"); }, 380);
      setTimeout(() => tank.classList.remove("is-turn"), 1700);
    }
  });

  // ---- Vergleich ----------------------------------------------------------------------
  const cmpWrap = $("[data-cmp]");
  const cmp = X.table(cmpWrap, { onPick: (col) => { colSel = col; paintCompare(); } });
  const yes = () => `<span class="xs-y" role="img" aria-label="${T("Enthalten", "Included")}" data-no-i18n></span>`;
  const no = () => `<span class="xs-n" role="img" aria-label="${T("Nicht enthalten", "Not included")}" data-no-i18n></span>`;
  function renderCompare() {
    const rows = [
      [T("Arbeitsbereiche", "Workspaces"), (l) => esc(lim(l.workspaces))],
      [T("Mitglieder pro Arbeitsbereich", "Members per workspace"), (l) => esc(lim(l.membersPerWorkspace))],
      [T("Speicher", "Storage"), (l) => esc(bytes(l.storageBytes))],
      [T("Größte Datei", "Largest file"), (l) => esc(bytes(l.maxUploadBytes))],
      [T("KI inklusive", "AI included"), (l, p) => esc(!l.ai ? T("Nur Profil, 1×", "Profile only, once") : p.aiIncludedCents > 0 && callCents > 0 ? T(`etwa ${count(requests(p.aiIncludedCents))} Anfragen`, `about ${count(requests(p.aiIncludedCents))} requests`) : T("Ja", "Yes"))],
      [T("Eigene KI-Agenten", "Custom AI agents"), (l) => esc(lim(l.agents))],
      [T("Aktive Automationen", "Active automations"), (l) => esc(String(l.activeAutomations))],
      [T("Automations-Läufe pro Monat", "Automation runs per month"), (l) => esc(l.automationRunsPerMonth === null ? T("Fair Use", "Fair use") : count(l.automationRunsPerMonth))],
      [T("Eigene Rollen und Rechte", "Custom roles and permissions"), (l) => (l.customRoles ? yes() : no())],
      [T("Support", "Support"), (l) => esc({ Normal: T("Standard", "Standard"), High: T("Bevorzugt", "Priority"), Urgent: T("Höchste Priorität", "Highest priority") }[l.supportPriority] || l.supportPriority)],
    ];
    $("[data-compare-table]").innerHTML = `<caption class="sr-only">${T("Grenzen der Tarife im Vergleich", "Plan limits compared")}</caption>
      <colgroup><col class="is-first">${plans.map(() => "<col>").join("")}</colgroup>
      <thead><tr><th scope="col"><span class="xs-mono">${T("Tarif", "Plan")}</span></th>${plans.map((p) => `<th scope="col" data-name="${esc(p.name)}" data-id="${esc(p.id)}"${company(p) ? ' class="is-co"' : ""}><button type="button" class="xp-th" data-pick="${esc(p.id)}"><b data-no-i18n>${esc(p.name)}</b><small data-th-price data-no-i18n></small></button></th>`).join("")}</tr></thead>
      <tbody>${rows.map(([label, fn]) => `<tr><th scope="row">${label}</th>${plans.map((p) => `<td>${p.limits ? fn(p.limits, p) : "–"}</td>`).join("")}</tr>`).join("")}</tbody>`;
    cmpWrap.classList.remove("is-loading");
    cmp.dress();
  }
  function paintCompare() {
    cmp.select(colSel);
    document.querySelectorAll("[data-compare-table] thead th[data-id]").forEach((th) => {
      const p = plans.find((q) => q.id === th.dataset.id);
      const pr = price(p);
      th.querySelector("[data-th-price]").textContent = pr.na ? "–" : `${pr.amount}${pr.unit ? ` ${pr.unit}` : ""}`;
      th.querySelector("button").setAttribute("aria-pressed", String(plans.indexOf(p) === colSel));
    });
  }

  // ---- Zusammenspiel --------------------------------------------------------------------
  function render() {
    if (!plans) return;
    $("[data-plans-status]").textContent = "";
    $("#tarife").classList.remove("is-failed");
    renderTiers();
    renderCompare();
    paintCredit();
    paintCompare();
    X.watch();
  }
  function pick(col) {
    colSel = colSel === col ? -1 : col;
    paintCompare();
  }
  $("[data-compare-table]").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pick]");
    if (b && plans) pick(plans.findIndex((p) => String(p.id) === b.dataset.pick));
  });

  async function load() {
    try {
      const res = await fetch(`${X.api()}/billing/plans`, { headers: { "accept-language": en() ? "en" : "de" } });
      const json = await res.json();
      if (!res.ok || !Array.isArray(json.data?.plans) || !json.data.plans.length) throw new Error("plans");
      plans = json.data.plans;
      callCents = Number(json.data.ai?.callCents) || 0;
      // Pakete ohne gültigen Preis fallen weg (samt ihrem Guthaben, damit die Paare zusammenbleiben)
      const rawPacks = Array.isArray(json.data.ai?.packs) ? json.data.ai.packs : [];
      const rawCredits = Array.isArray(json.data.ai?.packCredits) ? json.data.ai.packCredits : [];
      const keep = rawPacks.map((c, i) => [Number(c), rawCredits[i]]).filter(([c]) => Number.isFinite(c) && c > 0);
      packs = keep.map(([c]) => c);
      packCredits = keep.map(([, k]) => k);
      render();
    } catch {
      // Server nicht erreichbar: Kartenumrisse bleiben blass stehen, dazu Neu laden und E-Mail.
      plans = null;
      $("#tarife").classList.add("is-failed");
      $("[data-tier-rows]").removeAttribute("aria-busy");
      $("[data-cycle-slot]").innerHTML = "";
      $("[data-plans-status]").innerHTML = `${T("Die Tarife konnten gerade nicht geladen werden.", "The plans couldn't be loaded right now.")} <a href="/preise">${T("Neu laden", "Reload")}</a> · <a href="mailto:admin@xyntal.com" data-no-i18n>admin@xyntal.com</a>`;
      for (const s of ["[data-credit]", "[data-compare]"]) { const el = $(s); if (el) el.hidden = true; }
    }
  }

  X.faq($("[data-faq]"));
  X.watch();
  // Sprache gewechselt: Texte des Servers kommen in der anderen Sprache neu
  document.addEventListener("xyntal:lang", () => { for (const s of ["[data-credit]", "[data-compare]"]) { const el = $(s); if (el) el.hidden = false; } load(); });
  load();
})();
