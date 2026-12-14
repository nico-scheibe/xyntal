// Öffentliche Preisseite (/preise): Tarife und Grenzen aus dem App-Server (GET /billing/plans),
// dieselbe Quelle wie Profil → Tarif und der Xyntal-Assistent. Ohne Konto und ohne Supabase.
// Darstellung: ein Funktionsvergleich (#tarife) als echte Tabelle – Einzelpersonen (Free bis Ultra)
// oder Firmen (Business, Enterprise, Enterprise+), umschaltbar; darunter KI-Guthaben.
// Preise und Grenzen kommen aus dieser einen Antwort. Was der Katalog nur als Leistungstext kennt
// (Ordner, Verlauf, Claude-Modelle …), steht unten in FEATS – jeder Wert belegt durch die
// Leistungstexte von PLANS im App-Server (server/src/billing/routes.ts).
(() => {
  const X = window.XyTarife;
  if (!X) return;
  const { en, T, esc, euro, count, bytes, clamp } = X;
  const K = X.tiers;
  const company = K.company;

  // ---- Leistungen, die /billing/plans nur als Text liefert -----------------------------
  // Werte je Tarif-Id; fehlt ein Tarif hier, zeigt die Zeile „–“. „Alles aus …“ ist aufgelöst.
  const DAYS = (n) => T(`${n} Tage`, `${n} days`);
  const YEARS = (n) => (n === 1 ? T("1 Jahr", "1 year") : T(`${n} Jahre`, `${n} years`));
  const UNLIMITED = () => T("Unbegrenzt", "Unlimited");
  const FEATS = {
    Free: { folders: 25, model: null, screen: 3, schedule: false, versions: 5, auditLog: () => DAYS(7), pageHistory: () => DAYS(7), xchange: null },
    Plus: { folders: 200, model: () => "Haiku", screen: 30, schedule: true, versions: 50, auditLog: () => DAYS(30), pageHistory: () => DAYS(30), xchange: () => "Builder" },
    Pro: { folders: 1000, model: () => "Haiku + Sonnet", screen: 100, schedule: true, versions: Infinity, auditLog: () => YEARS(1), pageHistory: () => YEARS(1), xchange: () => "Founder Lounge" },
    Ultra: { folders: Infinity, model: () => "Haiku + Sonnet", screen: 300, schedule: true, versions: Infinity, auditLog: () => YEARS(3), pageHistory: UNLIMITED, xchange: () => "Founder Lounge" },
    Business: { billing: () => T("Quartal oder Jahr", "Quarterly or yearly"), invoice: () => T("Jährlich, auf Anfrage", "Yearly, on request"), onboarding: () => T("Persönliche Einführung", "Personal onboarding"), contact: false, instance: null },
    Enterprise: { billing: () => T("Jahresvertrag", "Annual contract"), invoice: () => T("Mit Bestellnummer", "With PO number"), onboarding: () => T("Einrichtung und Datenumzug", "Setup and data import"), contact: true, instance: null },
    "Enterprise+": { billing: () => T("Eigene Bedingungen", "Custom terms"), invoice: () => T("Mit Bestellnummer", "With PO number"), onboarding: () => T("Dazu Quartalsgespräch und Schulung", "Adds quarterly review and training"), contact: true, instance: () => T("Auf Anfrage", "On request") },
  };

  // ---- Community-Abos -----------------------------------------------------------------------
  // Bezahlt wird pro Community: der Besitzer bucht, Mitglieder zahlen nichts. Gestaffelt nach
  // Mitgliederzahl. Gebucht wird auf /tarif; 7 Tage Test ab Scale (nur monatlich, einmal je Konto). Arbeitsbereiche der Community bekommen die Grenzen des gleichnamigen
  // Tarifs (Speicher, KI, Rollen aus /billing/plans).
  const COMMUNITY = [
    { id: "Free", name: "Starter", verifies: 0, members: 25, priceCents: 0, yearlyPriceCents: 0, onboarding: false,
      blurb: () => T("Für eine Gruppe bis 25 Leute, die erst mal ausprobieren will.", "For a group of up to 25 that wants to try things out first.") },
    { id: "Plus", name: "Growth", verifies: 100, members: 100, priceCents: 3000, yearlyPriceCents: 30000, trialDays: 0, onboarding: false,
      blurb: () => T("Bis 100 Mitglieder, davon bis zu 100 per Telefon verifiziert.", "Up to 100 members, with up to 100 phone-verified.") },
    { id: "Pro", name: "Scale", verifies: 500, members: 500, priceCents: 5000, yearlyPriceCents: 50000, trialDays: 7, onboarding: false,
      blurb: () => T("500 Mitglieder mit Rollen und Automationen, 7 Tage zum Testen.", "500 members with roles and automations, and 7 days to try it.") },
    { id: "Ultra", name: "Max", verifies: 2000, members: 2000, priceCents: 13000, yearlyPriceCents: 130000, trialDays: 7, onboarding: true,
      blurb: () => T("2.000 Mitglieder, und wir richten die Community mit dir ein.", "2,000 members, and we set the community up with you.") },
  ];
  // Abo-Pakete: Community-Abo und Tarif für den Arbeitsbereich zusammen, günstiger als einzeln.
  // com/team: Ids aus COMMUNITY bzw. /billing/plans. Wie die Community-Abos erst auf Anfrage buchbar.
  const PAKETE = [
    { id: "growth", name: () => T("Growth-Paket", "Growth bundle"), com: "Plus", team: "Plus", priceCents: 3500, yearlyPriceCents: 35000 },
    { id: "scale", name: () => T("Scale-Paket", "Scale bundle"), com: "Pro", team: "Pro", priceCents: 6500, yearlyPriceCents: 65000 },
    { id: "max", name: () => T("Max-Paket", "Max bundle"), com: "Ultra", team: "Ultra", priceCents: 16900, yearlyPriceCents: 169000 },
  ];
  // Karten unter der Community-Tabelle. real(id) → Tarif aus /billing/plans (für den Einzelpreis).
  function paketeHtml(real, cycle) {
    const year = cycle === "year";
    const cards = PAKETE.map((k) => {
      const c = COMMUNITY.find((q) => q.id === k.com), t = real(k.team);
      if (!c || !t) return "";
      const single = year ? c.yearlyPriceCents + t.yearlyPriceCents : c.priceCents + t.priceCents;
      const price = year ? k.yearlyPriceCents : k.priceCents;
      const off = Math.round((1 - price / single) * 100);
      const unit = year ? T("/ Jahr", "/ year") : T("/ Monat", "/ month");
      return `<li class="xp-pk__card" data-plan="${esc(k.com)}"><p class="xp-pk__name">${esc(k.name())}<span>−${off} %</span></p>`
        + `<p class="xp-pk__what">${esc(T(`Community ${c.name} + Tarif ${t.name}`, `Community ${c.name} + ${t.name} plan`))}</p>`
        + `<p class="xp-pk__price"><b class="xs-num">${esc(euro(price))}</b> <em>${esc(unit)}</em> <s>${esc(euro(single))}</s></p>`
        + `<a class="xp-pk__cta" href="mailto:admin@xyntal.com?subject=${encodeURIComponent(`Xyntal ${k.name()}`)}">${esc(T("Angebot anfragen", "Request an offer"))}</a></li>`;
    }).join("");
    if (!cards) return "";
    return `<p class="xp-pk__h"><b>${esc(T("Abo-Pakete", "Bundles"))}</b> ${esc(T("Community-Abo und Tarif für euren Arbeitsbereich zusammen, günstiger als einzeln.", "A community plan and a workspace plan together, for less than buying them separately."))}</p><ul class="xp-pk__list">${cards}</ul>`;
  }
  // verifies: Telefon-Verifizierungen pro Monat (SMS-Code). Standardmäßig aus, der Besitzer schaltet sie ein;
  // wer schon bestätigt ist (kontoweit), zählt nicht noch einmal.
  // Anzeige-Objekte: Preisfelder wie in /billing/plans, Texte in der aktuellen Sprache
  const communityPlans = () => COMMUNITY.map((c) => ({ ...c, blurb: c.blurb(), contactSales: false, businessOnly: false, yearlyOnly: false, community: true }));

  // Ein Satz pro Tarif: was er konkret bringt (ersetzt den Kurztext aus dem Katalog).
  const PLAN_LINES = {
    Free: ["Drei Arbeitsbereiche mit je fünf Leuten, 250 MB Speicher und eine Automation, ohne Zeitlimit.", "Three workspaces with five people each, 250 MB of storage and one automation, no time limit."],
    Plus: ["Claude ist eingebaut, und Arbeitsbereiche gibt es so viele, wie du brauchst.", "Claude is built in, and you get as many workspaces as you need."],
    Pro: ["Bis 25 Leute pro Arbeitsbereich, eigene Rollen mit Freigaben und Claude Sonnet für die Planung.", "Up to 25 people per workspace, custom roles with approvals, and Claude Sonnet for planning."],
    Ultra: ["100 Leute pro Arbeitsbereich, 100 GB Speicher und so viele KI-Agenten, wie ihr wollt.", "100 people per workspace, 100 GB of storage and as many AI agents as you want."],
    Business: ["300 Leute, 5 Jahre Audit-Log und eine persönliche Einführung, die ersten 60 Tage kostenlos.", "300 people, a 5-year audit log and a personal onboarding, with the first 60 days free."],
    Enterprise: ["Ein Jahresvertrag auf Rechnung mit Bestellnummer, und wir ziehen eure Daten mit euch um.", "An annual contract invoiced with your PO number, and we move your data over with you."],
    "Enterprise+": ["Eigene Vertragsbedingungen, auf Wunsch eine eigene Instanz, dazu Schulung jedes Quartal.", "Custom contract terms, a dedicated instance on request, and training every quarter."],
  };
  const planLine = (p) => (!p.community && PLAN_LINES[p.id] ? T(PLAN_LINES[p.id][0], PLAN_LINES[p.id][1]) : (p.blurb || ""));

  // ---- Zellen -----------------------------------------------------------------------------
  const yes = () => `<span class="xs-y" role="img" aria-label="${esc(T("Enthalten", "Included"))}" data-no-i18n></span>`;
  const no = () => `<span class="xs-n" role="img" aria-label="${esc(T("Nicht enthalten", "Not included"))}" data-no-i18n></span>`;
  const NA = "–";
  const lim = (v) => (v === null ? UNLIMITED() : count(v));
  const num = (v) => (v === Infinity ? UNLIMITED() : count(v));
  // Wert aus FEATS: Zahl, Text-Funktion, true/false, null = nicht enthalten, undefined = unbekannt
  const feat = (key, fmt = (v) => esc(typeof v === "function" ? v() : v)) => (p) => {
    const f = FEATS[p.id];
    if (!f || !(key in f)) return NA;
    const v = f[key];
    if (v === true) return yes();
    if (v === false || v === null) return no();
    return fmt(v);
  };
  const limit = (fn) => (p) => (p.limits ? fn(p.limits, p) : NA);
  const requests = (cents, callCents) => X.requests(cents, callCents);
  const aiCell = (callCents) => limit((l, p) => {
    if (!l.ai) {
      if (!K.isFree(p)) return no();
      // Free: kein Kontingent, aber Starthilfe – wie in der FAQ „Was heißt KI-Anfragen inklusive?“
      const n = count((FEATS[p.id] || {}).screen || 0);
      return esc(T(`Starthilfe: Profil 1×, Bildschirm ${n}× im Monat`, `Starter help: profile once, screen ${n}× a month`));
    }
    if (p.aiIncludedCents > 0 && callCents > 0) {
      const n = count(requests(p.aiIncludedCents, callCents));
      return esc(T(`etwa ${n} Anfragen`, `about ${n} requests`));
    }
    return yes();
  });
  const support = (v) => ({ Normal: T("Standard", "Standard"), High: T("Bevorzugt", "Priority"), Urgent: T("Höchste Priorität", "Highest priority") }[v] || v);

  // Zeilengruppen: [Überschrift, [[Bezeichnung, Zelle(p)], …]]
  function selfGroups(callCents) {
    return [
      [T("Basis", "Basics"), [
        [T("Arbeitsbereiche", "Workspaces"), limit((l) => esc(lim(l.workspaces)))],
        [T("Mitglieder pro Arbeitsbereich", "Members per workspace"), limit((l) => esc(lim(l.membersPerWorkspace)))],
        [T("Speicher", "Storage"), limit((l) => esc(bytes(l.storageBytes)))],
        [T("Größte Datei", "Largest file"), limit((l) => esc(bytes(l.maxUploadBytes)))],
        [T("Ordner", "Folders"), feat("folders", (v) => esc(num(v)))],
      ]],
      [T("Xyntal KI", "Xyntal AI"), [
        [T("Claude-Modelle", "Claude models"), feat("model")],
        [T("KI inklusive im Monat", "AI included per month"), aiCell(callCents)],
        [T("Eigene KI-Agenten", "Custom AI agents"), limit((l) => (l.agents === 0 ? no() : esc(lim(l.agents))))],
        [T("KI erklärt geteilten Bildschirm", "AI explains a shared screen"), feat("screen", (n) => esc(T(`${count(n)}× im Monat`, `${count(n)}× a month`)))],
      ]],
      [T("Automationen", "Automations"), [
        [T("Aktive Automationen", "Active automations"), limit((l) => esc(count(l.activeAutomations)))],
        [T("Automations-Läufe pro Monat", "Automation runs per month"), limit((l) => esc(l.automationRunsPerMonth === null ? T("Unbegrenzt (Fair Use)", "Unlimited (fair use)") : count(l.automationRunsPerMonth)))],
        [T("Automationen mit Zeitplan", "Scheduled automations"), feat("schedule")],
        [T("Eigene Rollen und Rechte", "Custom roles and permissions"), limit((l) => (l.customRoles ? yes() : no()))],
      ]],
      [T("Verlauf", "History"), [
        [T("Versionen pro Datei", "Versions per file"), feat("versions", (v) => esc(num(v)))],
        [T("Automations-Verlauf und Audit-Log", "Automation history and audit log"), feat("auditLog")],
        [T("Seitenverlauf", "Page history"), feat("pageHistory")],
      ]],
      [T("Community & Support", "Community & support"), [
        [T("Rolle auf Xchange (Discord)", "Role on Xchange (Discord)"), feat("xchange")],
        [T("Support", "Support"), limit((l) => esc(support(l.supportPriority)))],
      ]],
    ];
  }
  function coGroups(callCents) {
    return [
      [T("Umfang", "Scope"), [
        [T("Mitglieder pro Arbeitsbereich", "Members per workspace"), limit((l) => esc(lim(l.membersPerWorkspace)))],
        [T("Speicher", "Storage"), limit((l) => esc(bytes(l.storageBytes)))],
        [T("Größte Datei", "Largest file"), limit((l) => esc(bytes(l.maxUploadBytes)))],
        [T("Automations-Läufe pro Monat", "Automation runs per month"), limit((l) => esc(l.automationRunsPerMonth === null ? T("Unbegrenzt (Fair Use)", "Unlimited (fair use)") : count(l.automationRunsPerMonth)))],
        [T("KI inklusive im Monat", "AI included per month"), aiCell(callCents)],
      ]],
      [T("Vertrag & Betreuung", "Contract & care"), [
        [T("Abrechnung", "Billing"), feat("billing")],
        [T("Zahlung auf Rechnung", "Pay by invoice"), feat("invoice")],
        [T("Einführung", "Onboarding"), feat("onboarding")],
        [T("Feste Ansprechperson", "Named contact"), feat("contact")],
        [T("Eigene Instanz", "Dedicated instance"), feat("instance")],
      ]],
    ];
  }

  // Zeilen der Community-Tabelle. real(p) = Tarif gleichen Namens aus /billing/plans (Grenzen der Arbeitsbereiche).
  function comGroups(callCents, real) {
    const via = (fn) => (p) => { const r = real(p); return r ? fn(r) : NA; };
    const tier = (vals) => (p) => { const v = vals[COMMUNITY.findIndex((c) => c.id === p.id)]; return v === true ? yes() : v === false || v === undefined ? no() : esc(v); };
    return [
      [T("Community", "Community"), [
        [T("Mitglieder", "Members"), (p) => esc(T(`bis ${count(p.members)}`, `up to ${count(p.members)}`))],
        [T("Kanäle, Beiträge und Umfragen", "Channels, posts and polls"), () => yes()],
        [T("Einladungslinks", "Invite links"), () => yes()],
        [T("Mitglieder zahlen", "Members pay"), () => esc(T("Nichts", "Nothing"))],
      ]],
      // Sichtbarkeit und Wachstum: Werte je Stufe (Index wie COMMUNITY). Noch nicht gebaut, daher „bald“.
      [T("Sichtbarkeit & Wachstum (bald)", "Visibility & growth (soon)"), [
        [T("Platz in „Entdecken“", "Placement in Discover"), tier([T("Gelistet", "Listed"), T("Hervorgehoben", "Highlighted"), T("In „Empfohlen“", "In “Recommended”"), T("Ganz oben", "At the very top")])],
        [T("Öffentliche Community-Seite mit eigenem Link", "Public community page with its own link"), tier([false, true, true, true])],
        [T("Eigenes Banner und Farben", "Custom banner and colours"), tier([false, true, true, true])],
        [T("Verifiziert-Haken für die Community", "Verified badge for the community"), tier([false, false, true, true])],
        [T("Wachstums-Statistiken", "Growth statistics"), tier([false, T("Mitglieder und Beitritte", "Members and joins"), T("Dazu Aktivität und Herkunft", "Adds activity and sources"), T("Dazu Export", "Adds export")])],
        [T("Vorstellung in der offiziellen Xyntal-Community", "Feature in the official Xyntal community"), tier([false, false, T("Einmalig", "Once"), T("Jeden Monat", "Every month")])],
      ]],
      [T("Telefon-Verifizierung (bald)", "Phone verification (soon)"), [
        [T("Verifizierungen im Monat", "Verifications per month"), (p) => (p.verifies > 0 ? esc(count(p.verifies)) : no())],
        [T("Standard", "Default"), (p) => (p.verifies > 0 ? esc(T("Aus, zuschaltbar", "Off, can be turned on")) : no())],
      ]],
      [T("Arbeitsbereiche der Community", "Community workspaces"), [
        [T("Speicher", "Storage"), via(limit((l) => esc(bytes(l.storageBytes))))],
        [T("KI inklusive im Monat", "AI included per month"), via(aiCell(callCents))],
        [T("Automationen mit Zeitplan", "Scheduled automations"), via(feat("schedule"))],
        [T("Eigene Rollen und Rechte", "Custom roles and permissions"), via(limit((l) => (l.customRoles ? yes() : no())))],
      ]],
      [T("Support", "Support"), [
        [T("Support", "Support"), via(limit((l) => esc(support(l.supportPriority))))],
        [T("Persönliche Einführung", "Personal onboarding"), (p) => (p.onboarding ? yes() : no())],
      ]],
    ];
  }

  // ---- Preise und Hinweiszeile -------------------------------------------------------------
  const cents = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
  // { pre, amount, unit, say, hint } – Hinweis immer genau eine kurze Zeile
  function priceOf(p, cycle) {
    const m = cents(p.priceCents), y = cents(p.yearlyPriceCents), q = cents(p.quarterlyPriceCents);
    if (K.isFree(p) && !p.contactSales) return { pre: "", amount: euro(0), unit: T("für immer", "forever"), say: `${euro(0)} ${T("für immer", "forever")}`, hint: T("Keine Karte nötig", "No card needed") };
    // Business: Monatspreis, abgerechnet pro Quartal, mit Testzeit
    if (p.businessOnly && m > 0 && q > 0) {
      const trial = p.trialDays > 0 ? ` · ${T(`${p.trialDays} Tage gratis`, `${p.trialDays} days free`)}` : "";
      return { pre: "", amount: euro(m), unit: T("/ Monat", "/ month"), say: `${euro(m)} ${T("pro Monat", "per month")}`, hint: T(`${euro(q)} pro Quartal`, `${euro(q)} per quarter`) + trial };
    }
    if (p.contactSales) {
      if (!(y > 0)) return { pre: "", amount: T("Auf Anfrage", "On request"), unit: "", say: T("Preis auf Anfrage", "Price on request"), hint: "" };
      return { pre: T("ab", "from"), amount: euro(y), unit: T("/ Jahr", "/ year"), say: `${T("ab", "from")} ${euro(y)} ${T("pro Jahr", "per year")}`, hint: T("Preis auf Anfrage", "Price on request") };
    }
    const pr = K.planPrice(p, cycle);
    if (pr.na) return { pre: "", amount: pr.amount, unit: "", say: pr.per, hint: "" };
    const yearly = pr.unit === T("/ Jahr", "/ year");
    let hint = T("Monatlich kündbar", "Cancel any month");
    if (yearly) {
      const full = m > 0 ? 12 * m : 0;
      const save = full - (y || 0);
      hint = full > 0 && save > 0 ? T(`statt ${euro(full)} · spare ${euro(save)}`, `was ${euro(full)} · save ${euro(save)}`) : T("Jährlich abgerechnet", "Billed yearly");
    }
    return { pre: pr.pre, amount: pr.amount, unit: pr.unit, say: `${pr.pre ? `${pr.pre} ` : ""}${pr.amount} ${yearly ? T("pro Jahr", "per year") : T("pro Monat", "per month")}`, hint };
  }

  // Hinweis am Schalter: aus den Preisen der Einzeltarife gerechnet. null = kein Tarif mit zwei Zeiträumen.
  function savingNote(plans) {
    const both = plans.filter((p) => !company(p) && K.twoCycles(p));
    if (!both.length) return null;
    const months = both.map((p) => 12 - p.yearlyPriceCents / p.priceCents);
    const whole = months.every((n) => Math.abs(n - Math.round(n)) < 0.01 && Math.round(n) === Math.round(months[0]));
    if (whole) {
      const n = Math.round(months[0]);
      if (n <= 0) return "";
      return n === 1 ? T("1 Monat gratis", "1 month free") : T(`${n} Monate gratis`, `${n} months free`);
    }
    const pct = Math.floor(Math.max(...both.map((p) => (1 - p.yearlyPriceCents / (12 * p.priceCents)) * 100)));
    return pct > 0 ? T(`Bis zu ${pct} % sparen`, `Save up to ${pct}%`) : "";
  }

  // Hervorgehoben: bei Einzelpersonen Pro, bei Firmen Business (sonst der erste der Liste mit KI bzw. Business-Bindung)
  const hotSelf = (list) => list.find((p) => p.id === "Pro") || K.hotOf(list);
  const hotCom = (list) => list.find((p) => p.id === "Pro") || null;
  const hotCo = (list) => list.find((p) => p.id === "Business") || list.find((p) => p.businessOnly) || null;
  const split = (plans) => ({ self: plans.filter((p) => !company(p)), co: plans.filter(company) });

  // ---- Tabelle ------------------------------------------------------------------------------
  // Kopf in drei Zeilen (Name · Beschreibung · Preis/Hinweis/Knopf), damit Preise, Hinweise und Knöpfe
  // aller Spalten von selbst auf einer Linie stehen. Jede Tarifzelle trägt data-c (Spaltennummer) –
  // schmal blendet CSS alle Spalten außer der gewählten aus (data-col am Kasten).
  // opts: { kind: "self"|"co", plans, cycle, callCents, ctaOf(p) → { cta } }
  function tableHtml(opts) {
    const { kind, plans: list, cycle, callCents, ctaOf } = opts;
    const hot = kind === "com" ? hotCom(list) : kind === "self" ? hotSelf(list) : hotCo(list);
    const groups = opts.groups || (kind === "self" ? selfGroups(callCents) : coGroups(callCents));
    const n = list.length;
    // data-plan: Tariffarbe aus preise.css · is-tint: Kopfkarte vollflächig in der Tariffarbe
    // (bekannte bezahlte Tarife; Free und unbekannte Ids bleiben dunkel)
    const cls = (p, i, card) => {
      const c = [p === hot && "is-hot", card && FEATS[p.id] && !(K.isFree(p) && !p.contactSales) && "is-tint"].filter(Boolean).join(" ");
      return ` data-c="${i}" data-plan="${esc(p.id)}"${c ? ` class="${c}"` : ""}`;
    };
    const baseOf = () => {
      const f = (list[0] && Array.isArray(list[0].features) ? list[0].features : []).map(String).find((s) => /^(?:Alles aus|Everything in)\s+/.test(s));
      const from = f && f.replace(/^(?:Alles aus|Everything in)\s+/, "");
      return from ? T(`Alles aus ${from} ist enthalten`, `Everything in ${from} included`) : T("Alle Leistungen, Zeile für Zeile", "Every feature, line by line");
    };
    const corner = kind === "com"
      ? [T("Community-Abos vergleichen", "Compare community plans"), T("Der Besitzer zahlt, Mitglieder nicht", "The owner pays, members don't")]
      : kind === "self"
        ? [T("Funktionen vergleichen", "Compare features"), T("Alle Leistungen, Zeile für Zeile", "Every feature, line by line")]
        : [T("Firmen-Tarife vergleichen", "Compare company plans"), baseOf()];
    const head = list.map((p, i) => `<th scope="col"${cls(p, i, true)}><span class="xp-vs__top"><span class="xp-vs__name">${esc(p.name)}</span>${p === hot && kind !== "co" ? `<span class="xp-vs__tag">${esc(T("Empfohlen", "Recommended"))}</span>` : ""}</span></th>`).join("");
    const blurbs = list.map((p, i) => `<td${cls(p, i, true)}><p class="xp-vs__blurb">${esc(planLine(p))}</p></td>`).join("");
    const costs = list.map((p, i) => {
      const pr = priceOf(p, cycle);
      return `<td${cls(p, i, true)} data-plan-id="${esc(p.id)}"><div class="xp-vs__cost">
        <p class="xp-vs__price"><span class="sr-only" data-say>${esc(pr.say)}</span><span class="xp-vs__amt" aria-hidden="true"><small data-pre>${esc(pr.pre)}</small><b data-amt>${esc(pr.amount)}</b><span class="xp-vs__unit" data-unit>${esc(pr.unit)}</span></span></p>
        <p class="xp-vs__hint" data-hint>${esc(pr.hint)}</p>
        <div class="xp-vs__act">${ctaOf(p).cta}</div>
      </div></td>`;
    }).join("");
    const body = groups.map(([title, rows]) => `<tbody>
      <tr class="xp-vs__grp"><th scope="rowgroup" colspan="${n + 1}">${esc(title)}</th></tr>
      ${rows.map(([label, cell]) => `<tr><th scope="row">${esc(label)}</th>${list.map((p, i) => `<td${cls(p, i)}>${cell(p)}</td>`).join("")}</tr>`).join("")}
    </tbody>`).join("");
    const foot = `<tfoot><tr><th scope="row">${esc(T("Bereit?", "Ready?"))}</th>${list.map((p, i) => `<td${cls(p, i)}>${ctaOf(p).cta}</td>`).join("")}</tr></tfoot>`;
    return `<table class="xp-vs__t" data-n="${n}">
      <caption class="sr-only">${esc(kind === "com" ? T("Community-Abos im Vergleich", "Community plans compared") : kind === "self" ? T("Tarife für Einzelpersonen im Vergleich", "Plans for individuals compared") : T("Tarife für Firmen im Vergleich", "Plans for companies compared"))}</caption>
      <colgroup><col class="xp-vs__c0">${list.map(() => "<col>").join("")}</colgroup>
      <thead>
        <tr class="xp-vs__r1"><th scope="col" rowspan="3" class="xp-vs__corner"><span class="xp-vs__ch">${esc(corner[0])}</span><span class="xp-vs__cs">${esc(corner[1])}</span></th>${head}</tr>
        <tr class="xp-vs__r2">${blurbs}</tr>
        <tr class="xp-vs__r3">${costs}</tr>
      </thead>
      ${body}
      ${foot}
    </table>`;
  }
  // Auswahl „ein Tarif zur Zeit“ für schmale Bildschirme; data-plan am Umschalter = gewählter Tarif (Farbe der Pille)
  function pickHtml(list, hotIndex) {
    const on = list[hotIndex] ? ` data-plan="${esc(list[hotIndex].id)}"` : "";
    return `<div class="xs-seg xp-vs__pick" role="group" aria-label="${esc(T("Tarif zeigen", "Show plan"))}"${on} data-no-i18n>${list.map((p, i) => `<button type="button" data-value="${i}" data-plan="${esc(p.id)}" aria-pressed="${i === hotIndex}">${esc(p.name)}</button>`).join("")}</div>`;
  }

  // Ziel des Kaufknopfs. Eingeloggt geht der gewählte Zeitraum mit nach /tarif (pages/tarif.js liest
  // ?zeitraum=jahr) – nur bei Einzeltarifen; Firmentarife kennen den Schalter nicht und führen immer auf /tarif.
  const buyHref = (p, signedIn, cycle) => (!signedIn ? "/login?next=tarif#registrieren" : !company(p) && cycle === "year" ? "/tarif?zeitraum=jahr" : "/tarif");

  // Für tests/preise-vergleich.cjs: reine Funktionen ohne DOM
  window.XyPreise = { FEATS, COMMUNITY, PAKETE, paketeHtml, trialHtml: (l, si) => trialHtml(l, si), communityPlans, buyHref, priceOf, savingNote, selfGroups, coGroups, comGroups, tableHtml, pickHtml, hotSelf, hotCo, hotCom, split };

  // ---- Seite ----------------------------------------------------------------------------------
  const tiersBox = document.querySelector("[data-tiers]");
  if (!tiersBox) return;
  const $ = (s, root = document) => root.querySelector(s);
  const section = $("#tarife");

  let plans = null;
  let callCents = 0;
  let packs = [];
  let packCredits = [];
  let cycle = "month";
  // Startansicht: Community-Abos; #einzelpersonen (und das ältere #tarife, Link der Tarifkarten) und
  // #firmen springen auf die anderen Tabellen
  const audOfHash = (h) => (h === "#firmen" ? "co" : h === "#communities" ? "com" : "self");
  const HASH = { com: "#communities", self: "#einzelpersonen", co: "#firmen" };
  let aud = audOfHash(location.hash);
  let aiPlan = null;      // Tarif in der Guthaben-Anzeige; null = der erste mit KI
  let pack = 0;
  let month = 1;
  let signedIn = false;
  try { signedIn = !!localStorage.getItem("sb-db-auth-token"); } catch { /* privat */ }

  function ctaOf(p) {
    if (p.community) {
      if (K.isFree(p)) return { cta: K.cta.link("/login#registrieren", T("Kostenlos starten", "Start for free")) };
      const c = comCta(p);
      return { cta: K.cta.link(c.href, c.label).replace("<a ", `<a data-com-plan="${esc(p.id)}" `) };
    }
    if (p.contactSales) return { cta: K.cta.contact(p) };
    if (K.isFree(p)) {
      return signedIn
        ? { cta: K.cta.link("/tarif", T("Zu deinem Tarif", "To your plan")) }
        : { cta: K.cta.link("/login#registrieren", T("Kostenlos starten", "Start for free")) };
    }
    // Business: die Testzeit (Tage aus dem Katalog) steht schon auf dem Knopf
    if (p.businessOnly && p.trialDays > 0) return { cta: K.cta.link(buyHref(p, signedIn, cycle), T(`${p.trialDays} Tage kostenlos testen`, `Try free for ${p.trialDays} days`)) };
    return { cta: K.cta.link(buyHref(p, signedIn, cycle), T(`${p.name} wählen`, `Choose ${p.name}`)) };
  }
  // Firmen: Testzeit groß über der Tabelle. Die Tage kommen aus dem Katalog (Business.trialDays);
  // ohne Testzeit im Katalog bleibt der Kasten weg, damit die Seite nichts verspricht, was die Kasse nicht hält.
  function trialHtml(list, signedInNow) {
    const p = (list || []).find((q) => q.businessOnly && q.trialDays > 0);
    if (!p) return "";
    const d = p.trialDays;
    const li = (h, t) => `<li><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3.5 9.6l3.6 3.6 7.4-8"/></svg><span><b>${esc(h)}</b> ${esc(t)}</span></li>`;
    return `<div class="xp-trial__say"><p class="xp-trial__tag">${esc(T("Für Firmen", "For companies"))}</p>`
      + `<h3 class="xp-trial__h">${esc(T(`${d} Tage kostenlos testen`, `Try it free for ${d} days`))}</h3>`
      + `<p class="xp-trial__p">${esc(T(`Testet ${p.name} ${d} Tage lang mit dem ganzen Team und allen Funktionen. Bezahlt wird erst danach. Wer in der Testzeit kündigt, zahlt nichts.`, `Try ${p.name} for ${d} days with your whole team and every feature. You only pay after that. Cancel during the trial and you pay nothing.`))}</p>`
      + `<p class="xp-trial__go">${K.cta.link(buyHref(p, signedInNow, "month"), T(`Jetzt ${d} Tage testen`, `Start your ${d}-day trial`))}<a class="xs-tlink" href="/unternehmen">${esc(T("Enterprise als Pilot anfragen", "Request an Enterprise pilot"))} <i aria-hidden="true">→</i></a></p></div>`
      + `<ul class="xp-trial__list">${li(T("Alles drin.", "Everything included."), T("Keine abgespeckte Testversion.", "No cut-down trial version."))}${li(T("Erst danach zahlen.", "Pay afterwards."), T(`Die erste Abbuchung kommt nach ${d} Tagen, bei Abrechnung pro Quartal.`, `The first charge comes after ${d} days, with quarterly billing.`))}${li(T("Jederzeit kündbar.", "Cancel anytime."), T("In der Testzeit mit einem Klick, ohne Kosten.", "One click during the trial, at no cost."))}</ul>`;
  }
  const tarifHref = () => (cycle === "year" ? "/tarif?zeitraum=jahr" : "/tarif");
  // Community-Stufe buchen: auf /tarif (pages/tarif-community.js) für eine eigene Community. Der Test
  // (7 Tage ab Scale) gilt nur monatlich; /login nimmt als next nur Seitennamen an.
  function comCta(p) {
    const to = `/tarif?community=${encodeURIComponent(p.name)}${cycle === "year" ? "&zeitraum=jahr" : ""}#tf-community`;
    const label = p.trialDays > 0 && cycle === "month" ? T(`${p.trialDays} Tage kostenlos testen`, `Try free for ${p.trialDays} days`) : T(`${p.name} buchen`, `Book ${p.name}`);
    return { href: signedIn ? to : "/login?next=tarif#registrieren", label };
  }

  // ---- Umschalter -----------------------------------------------------------------------------
  const audSeg = X.seg($("[data-aud-seg]"), (v) => setAud(v, true, true));
  const cycleBox = $("[data-cycle-seg]");
  const cycleSeg = X.seg(cycleBox, (v) => setCycle(v));
  audSeg.set(aud);
  // fromClick: Anker in der Adresse nachziehen · say: Wechsel für Screenreader ansagen
  function setAud(next, fromClick, say) {
    aud = next === "co" || next === "com" ? next : "self";
    section.dataset.aud = aud;
    tiersBox.querySelectorAll("[data-vs]").forEach((b) => { b.hidden = !plans || b.dataset.vs !== aud; });
    if (fromClick) {
      const want = HASH[aud];
      if (location.hash !== want) history.replaceState(null, "", location.pathname + location.search + want);
    }
    tiersBox.querySelectorAll("[data-vs] .xp-vs__pick").forEach((p) => p._seg?.place());
    if (say) $("[data-cycle-live]").textContent = aud === "co" ? T("Jetzt Tarife für Firmen", "Now showing plans for companies") : aud === "self" ? T("Jetzt Tarife für Einzelpersonen", "Now showing plans for individuals") : T("Jetzt Community-Abos", "Now showing community plans");
  }
  section.dataset.aud = aud;
  window.addEventListener("hashchange", () => {
    if (["#firmen", "#einzelpersonen", "#tarife", "#communities"].includes(location.hash)) {
      audSeg.set(audOfHash(location.hash));
      setAud(audOfHash(location.hash), false, true);
      section.scrollIntoView({ block: "start", behavior: X.calm() ? "auto" : "smooth" });
    }
  });

  // ---- Tabellen -----------------------------------------------------------------------------
  function renderTables() {
    const { self, co } = split(plans);
    const com = communityPlans();
    const real = (p) => plans.find((q) => q.id === p.id && !company(q)) || null;
    for (const [kind, list] of [["com", com], ["self", self], ["co", co]]) {
      const box = $(`[data-vs="${kind}"]`, tiersBox);
      if (!list.length) { box.innerHTML = ""; box.dataset.empty = ""; continue; }
      delete box.dataset.empty;
      const hot = kind === "com" ? hotCom(list) : kind === "self" ? hotSelf(list) : hotCo(list);
      const prev = Number(box.dataset.col);
      const col = Number.isInteger(prev) && prev >= 0 && prev < list.length && box.dataset.ids === list.map((p) => p.id).join("|") ? prev : Math.max(0, list.indexOf(hot));
      box.dataset.ids = list.map((p) => p.id).join("|");
      box.dataset.col = String(col);
      const groups = kind === "com" ? comGroups(callCents, real) : undefined;
      box.innerHTML = pickHtml(list, col) + tableHtml({ kind, plans: list, cycle, callCents, ctaOf, groups });
      const pick = $(".xp-vs__pick", box);
      pick._seg = X.seg(pick, (v) => { box.dataset.col = v; if (list[v]) pick.dataset.plan = list[v].id; });
      box.querySelectorAll(".xs-y:empty").forEach((y) => { y.innerHTML = '<svg viewBox="0 0 18 18" aria-hidden="true"><path pathLength="1" d="M3.5 9.6l3.6 3.6 7.4-8"/></svg>'; });
      box.removeAttribute("aria-busy");
    }
    $("[data-vs-ghost]").hidden = true;
    paintPakete();
    const tr = $("[data-trial]");
    if (tr) { tr.innerHTML = trialHtml(plans, signedIn); tr.hidden = !tr.innerHTML; }
    const save = savingNote(plans);
    cycleBox.hidden = save === null;
    $("[data-save]").textContent = save || "";
    setAud(aud);
    paintPrices(false);
  }
  function paintPakete() {
    const pk = $("[data-pakete]");
    if (pk && plans) { pk.innerHTML = paketeHtml((id) => plans.find((q) => q.id === id && !company(q)) || null, cycle); pk.hidden = !pk.innerHTML; }
  }
  // Preise, Hinweise und Ziele der Knöpfe auf den Zeitraum setzen (Zählwerk rollt beim Umschalten)
  function paintPrices(roll) {
    tiersBox.querySelectorAll("td[data-plan-id]").forEach((td) => {
      const src = td.closest('[data-vs="com"]') ? communityPlans() : plans;
      const p = src.find((q) => String(q.id) === td.dataset.planId);
      if (!p) return;
      const pr = priceOf(p, cycle);
      X.odometer(td.querySelector("[data-amt]"), pr.amount, { instant: !roll });
      td.querySelector("[data-pre]").textContent = pr.pre;
      td.querySelector("[data-unit]").textContent = pr.unit;
      td.querySelector("[data-say]").textContent = pr.say;
      td.querySelector("[data-hint]").textContent = pr.hint;
    });
    if (signedIn) tiersBox.querySelectorAll('[data-vs="self"] a.xt-cta[href^="/tarif"]').forEach((a) => { a.href = tarifHref(); });
    tiersBox.querySelectorAll("a[data-com-plan]").forEach((a) => {
      const p = communityPlans().find((q) => q.id === a.dataset.comPlan);
      if (!p) return;
      const c = comCta(p);
      a.href = c.href;
      a.firstChild.textContent = `${c.label} `;
    });
    $("[data-cycle-live]").textContent = roll ? (cycle === "year" ? T("Preise jetzt jährlich", "Prices now yearly") : T("Preise jetzt monatlich", "Prices now monthly")) : "";
  }
  function setCycle(next) {
    cycle = next === "year" ? "year" : "month";
    if (plans) { paintPrices(true); paintPakete(); }
  }

  // ---- KI-Guthaben -------------------------------------------------------------------
  // Zwei Anzeigen auf derselben Skala: was im Tarif steckt (füllt sich jeden Monat neu) und
  // was man selbst auflädt (bleibt). Pakete kommen aus demselben Katalog wie die Tarife.
  const tank = $(".xp-tank");
  const unitOf = (c) => (callCents > 0 ? requests(c, callCents) : c / 100); // requests(): oben bei den Zellen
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

  // ---- Zusammenspiel --------------------------------------------------------------------
  function render() {
    if (!plans) return;
    $("[data-plans-status]").textContent = "";
    section.classList.remove("is-failed");
    renderTables();
    paintCredit();
    X.watch();
  }

  // Nur die zuletzt gestartete Anfrage zählt: schneller Sprachwechsel DE → EN → DE darf keine
  // ältere (englische) Antwort über die neuere legen. Die ältere wird abgebrochen und verworfen.
  let loadSeq = 0;
  let loadCtl = null;
  async function load() {
    const seq = ++loadSeq;
    loadCtl?.abort();
    const ctl = (loadCtl = typeof AbortController === "function" ? new AbortController() : null);
    try {
      const res = await fetch(`${X.api()}/billing/plans`, { headers: { "accept-language": en() ? "en" : "de" }, signal: ctl?.signal });
      const json = await res.json();
      if (seq !== loadSeq) return;
      if (!res.ok || !Array.isArray(json.data?.plans) || !json.data.plans.length) throw new Error("plans");
      // Creator (Xchange-Creator-Team) ist nicht käuflich und erscheint nie in der Übersicht.
      plans = json.data.plans.filter((p) => p && p.id !== "Creator");
      window.XyPreise.plans = plans; // Spar-Rechner (spar-rechner.js) rechnet mit denselben Tarifen
      document.dispatchEvent(new CustomEvent("xyntal:plans", { detail: plans }));
      callCents = Number(json.data.ai?.callCents) || 0;
      // Pakete ohne gültigen Preis fallen weg (samt ihrem Guthaben, damit die Paare zusammenbleiben)
      const rawPacks = Array.isArray(json.data.ai?.packs) ? json.data.ai.packs : [];
      const rawCredits = Array.isArray(json.data.ai?.packCredits) ? json.data.ai.packCredits : [];
      const keep = rawPacks.map((c, i) => [Number(c), rawCredits[i]]).filter(([c]) => Number.isFinite(c) && c > 0);
      packs = keep.map(([c]) => c);
      packCredits = keep.map(([, k]) => k);
      render();
    } catch {
      if (seq !== loadSeq) return; // abgelöst von einer neueren Anfrage
      // Server nicht erreichbar: das Gerüst bleibt blass stehen, dazu Neu laden und E-Mail.
      plans = null;
      section.classList.add("is-failed");
      tiersBox.querySelectorAll("[data-vs]").forEach((b) => { b.hidden = true; b.removeAttribute("aria-busy"); });
      $("[data-vs-ghost]").hidden = false;
      cycleBox.hidden = true;
      $("[data-plans-status]").innerHTML = `${T("Die Tarife konnten gerade nicht geladen werden.", "The plans couldn't be loaded right now.")} <a href="/preise">${T("Neu laden", "Reload")}</a> · <a href="mailto:admin@xyntal.com" data-no-i18n>admin@xyntal.com</a>`;
      const credit = $("[data-credit]");
      if (credit) credit.hidden = true;
    }
  }

  X.faq($("[data-faq]"));
  X.watch();
  // Sprache gewechselt: Texte des Servers kommen in der anderen Sprache neu
  document.addEventListener("xyntal:lang", () => { const credit = $("[data-credit]"); if (credit) credit.hidden = false; load(); });
  load();
})();
