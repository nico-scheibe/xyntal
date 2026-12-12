// Spar-Rechner auf /preise (#sparen): Welche Apps nutzt ihr heute, für wie viele Leute – und was
// kostet stattdessen Xyntal. Ein Community-Abo ersetzt nur den Chat; Notizen, Aufgaben, Dateien, KI
// und Automationen brauchen dazu einen Tarif (Free bis Enterprise), Anrufe und Profilseite stecken
// in jedem Konto. Der Rechner zeigt deshalb alle Pläne, die für die Auswahl nötig sind.
// Fremdpreise: Listenpreise der Anbieter bei monatlicher Abrechnung (Circle, Microsoft Teams, ClickUp und Linear bei jährlicher), Stand STAND. Dollarpreise sind
// zum EZB-Referenzkurs USD_PER_EUR umgerechnet. Xyntal-Preise: COMMUNITY in preise.js und die Tarife aus
// /billing/plans (preise.js meldet sie mit „xyntal:plans“; bis dahin gilt TEAM als Rückfall).
// Reine Rechnung: window.XySparen (tests/spar-rechner.cjs).
(() => {
  const X = window.XyTarife;
  const P = window.XyPreise;
  if (!X || !P) return;
  const { T, esc, euro, count } = X;

  const STAND = "2026-12-12";
  const USD_PER_EUR = 1.0846; // EZB-Referenzkurs vom 08.12.2026
  const usd = (dollars) => Math.round((dollars / USD_PER_EUR) * 100);
  // cents: Preis in Cent pro Monat · flat: pro Konto statt pro Person
  // need: was bei Xyntal dafür nötig ist – com = Community-Abo, team = Tarif für den Arbeitsbereich
  // (min: kleinster Tarif, der die Funktion hat), base = in jedem Konto enthalten
  const APPS = [
    { id: "slack", name: "Slack", need: "com", plan: "Pro", cents: usd(8.75), kind: () => T("Chat", "Chat") },
    { id: "notion", name: "Notion", need: "team", plan: "Plus", cents: usd(10), kind: () => T("Notizen", "Notes") },
    { id: "chatgpt", name: "ChatGPT", need: "team", min: "Plus", plan: "Plus", cents: 2300, kind: () => T("KI", "AI") },
    { id: "trello", name: "Trello", need: "team", plan: "Standard", cents: usd(6), kind: () => T("Aufgaben", "Tasks") },
    { id: "asana", name: "Asana", need: "team", plan: "Starter", cents: usd(13.49), kind: () => T("Projekte", "Projects") },
    { id: "dropbox", name: "Dropbox", need: "team", min: "Plus", plan: "Plus", cents: usd(11.99), kind: () => T("Dateien", "Files") },
    { id: "zoom", name: "Zoom", need: "base", plan: "Pro", cents: 1599, kind: () => T("Anrufe", "Calls") },
    { id: "calendly", name: "Calendly", need: "team", plan: "Standard", cents: usd(12), kind: () => T("Termine", "Scheduling") },
    { id: "zapier", name: "Zapier", need: "team", min: "Plus", plan: "Professional", cents: usd(29.99), flat: true, kind: () => T("Automationen", "Automations") },
    { id: "linktree", name: "Linktree", need: "base", plan: "Pro", cents: usd(17), flat: true, kind: () => T("Profilseite", "Profile page") },
    // Stand 12.12.2026. Circle, Teams, ClickUp und Linear: Preis bei jährlicher Zahlung (ein Monatspreis steht nicht auf der Preisseite).
    { id: "circle", name: "Circle", need: "com", plan: "Professional", cents: usd(89), flat: true, kind: () => T("Community", "Community") },
    { id: "teams", name: "Microsoft Teams", short: "Teams", need: "com", plan: "Essentials", cents: 350, kind: () => T("Chat", "Chat") },
    { id: "clickup", name: "ClickUp", need: "team", plan: "Core", cents: usd(9), kind: () => T("Projekte", "Projects") },
    { id: "jira", name: "Jira", need: "team", plan: "Standard", cents: usd(9.05), kind: () => T("Aufgaben", "Tasks") },
    { id: "linear", name: "Linear", need: "team", plan: "Basic", cents: usd(10), kind: () => T("Aufgaben", "Tasks") },
    { id: "todoist", name: "Todoist", need: "team", plan: "Pro", cents: 700, kind: () => T("Aufgaben", "Tasks") },
    { id: "evernote", name: "Evernote", need: "team", plan: "Starter", cents: 1299, kind: () => T("Notizen", "Notes") },
    { id: "gworkspace", name: "Google Workspace", need: "team", min: "Plus", plan: "Business Starter", cents: 810, kind: () => T("Dateien", "Files") },
    { id: "make", name: "Make", need: "team", min: "Plus", plan: "Core", cents: usd(12), flat: true, kind: () => T("Automationen", "Automations") },
  ];
  // Logos: /assets/img/apps/<id>.svg in den Originalfarben der Marken, auf weißer Kachel.
  // wm: die Datei ist der offizielle Schriftzug (Wordmark). Ohne wm gibt es keinen frei nutzbaren
  // Schriftzug: dann steht das Original-Symbol mit dem Namen in unserer Schrift daneben.
  // Quellen: gilbarbara/logos (CC0), pheralb/svgl (MIT), Simple Icons (CC0). Marken gehören ihren Inhabern.
  const WORDMARKS = ["slack", "notion", "trello", "asana", "dropbox", "zoom", "zapier", "clickup", "linear", "todoist", "gworkspace"];
  const logo = (a) => `<img src="/assets/img/apps/${a.id}.svg" alt="" loading="lazy" decoding="async">${WORDMARKS.includes(a.id) ? "" : `<span>${esc(a.short || a.name)}</span>`}`;
  const DEFAULT_ON = ["slack", "notion", "chatgpt", "trello"];
  const MAX_PEOPLE = 500;
  const MAX_MEMBERS = 2000;
  // Auf /unternehmen (data-sparen="firmen") geht der Regler bis 1.000 Personen; die Mitglieder der Community sind dort das Team.
  const FIRM_PEOPLE = 1000;
  let cap = MAX_PEOPLE;

  // Tarife für Arbeitsbereiche, kleinster zuerst: Mitglieder je Arbeitsbereich (null = unbegrenzt) und
  // Jahrespreis. Rückfall, solange /billing/plans nicht geladen ist; setPlans() ersetzt ihn.
  let TEAM = [
    { id: "Free", name: "Free", members: 5, yearCents: 0 },
    { id: "Plus", name: "Plus", members: 15, yearCents: 12000 },
    { id: "Pro", name: "Pro", members: 25, yearCents: 29000 },
    { id: "Ultra", name: "Ultra", members: 100, yearCents: 79000 },
    { id: "Business", name: "Business", members: 300, yearCents: 299000 },
    { id: "Enterprise", name: "Enterprise", members: null, yearCents: 990000, from: true },
  ];
  function setPlans(plans) {
    const list = (Array.isArray(plans) ? plans : [])
      .filter((p) => p && p.limits && Number.isFinite(p.yearlyPriceCents))
      .map((p) => ({ id: String(p.id), name: String(p.name || p.id), members: p.limits.membersPerWorkspace ?? null, yearCents: p.yearlyPriceCents, from: !!p.contactSales }))
      .sort((x, y) => x.yearCents - y.yearCents);
    if (list.length) TEAM = list;
  }
  // Kleinstes Community-Abo, in das alle passen (Starter ist kostenlos bis 25 Mitglieder).
  function planFor(people) {
    const all = [...P.COMMUNITY].sort((a, b) => a.members - b.members);
    return all.find((c) => people <= c.members) || all[all.length - 1];
  }
  // Kleinster Tarif, in dessen Arbeitsbereich alle passen und der mindestens `min` ist.
  function teamFor(people, min) {
    const from = Math.max(0, TEAM.findIndex((t) => t.id === min));
    return TEAM.slice(from).find((t) => t.members === null || people <= t.members) || TEAM[TEAM.length - 1];
  }
  // Alles in Cent pro Jahr. Fremd-Apps: 12 × Monatspreis. Xyntal: Jahrespreise der nötigen Pläne.
  // people: Leute im Team (Arbeitsbereich) · members: Mitglieder der Community (ohne Angabe = people).
  // Chat-Apps (need "com") zählen pro Community-Mitglied, alle anderen pro Person im Team.
  // needs: [{ kind: "com"|"team"|"pack"|"base", name, yearCents, from, apps: [App] }] – nur was die Auswahl braucht.
  // Deckt ein Abo-Paket (P.PAKETE) Community-Abo und Tarif günstiger ab als beide einzeln, steht es an ihrer Stelle.
  function calc(ids, people, members) {
    const clamp = (v, max) => Math.min(Math.max(Math.round(Number(v) || 1), 1), max);
    const n = clamp(people, cap);
    const m = members === undefined ? n : clamp(members, MAX_MEMBERS);
    const picked = APPS.filter((a) => ids.includes(a.id));
    const rows = picked.map((a) => ({ app: a, yearCents: a.cents * 12 * (a.flat ? 1 : a.need === "com" ? m : n) }));
    const todayCents = rows.reduce((sum, r) => sum + r.yearCents, 0);
    const of = (kind) => picked.filter((a) => a.need === kind);
    let needs = [];
    let c = null, t = null;
    if (of("com").length) { c = planFor(m); needs.push({ kind: "com", id: c.id, name: c.name, yearCents: c.yearlyPriceCents, from: false, apps: of("com") }); }
    if (of("team").length) {
      const min = of("team").reduce((x, a) => Math.max(x, TEAM.findIndex((q) => q.id === a.min)), 0);
      t = teamFor(n, TEAM[min].id);
      needs.push({ kind: "team", id: t.id, name: t.name, yearCents: t.yearCents, from: !!t.from, apps: of("team") });
    }
    let pack = null;
    if (c && t && !t.from) {
      const rank = (id) => TEAM.findIndex((q) => q.id === id);
      pack = (P.PAKETE || [])
        .filter((k) => { const kc = P.COMMUNITY.find((q) => q.id === k.com); return kc && kc.members >= m && rank(k.team) >= rank(t.id) && rank(k.team) >= 0; })
        .sort((x, y) => x.yearlyPriceCents - y.yearlyPriceCents)[0] || null;
      if (pack && pack.yearlyPriceCents < c.yearlyPriceCents + t.yearCents) {
        const kc = P.COMMUNITY.find((q) => q.id === pack.com), kt = TEAM.find((q) => q.id === pack.team);
        needs = [{ kind: "pack", id: pack.id, name: pack.name(), parts: [kc.name, kt.name], yearCents: pack.yearlyPriceCents, singleCents: kc.yearlyPriceCents + kt.yearCents, from: false, apps: [...of("com"), ...of("team")] }];
      } else pack = null;
    }
    if (of("base").length) needs.push({ kind: "base", id: null, name: null, yearCents: 0, from: false, apps: of("base") });
    const xyntalCents = needs.reduce((sum, x) => sum + x.yearCents, 0);
    return { people: n, members: m, hasCom: !!c, rows, todayCents, needs, pack, xyntalCents, from: needs.some((x) => x.from), saveCents: todayCents - xyntalCents };
  }
  // Mitglieder-Regler: jede Community-Stufe bekommt gleich viel Platz (0–1000 in gleichen Abschnitten),
  // an den Stufengrenzen (25, 100, 500, 2.000) rastet er ein. STOPS: [1, 25, 100, 500, 2000].
  const STOPS = () => [1, ...[...P.COMMUNITY].sort((a, b) => a.members - b.members).map((c) => c.members)];
  const SNAP = 14;
  function posToMembers(pos) {
    const st = STOPS(), seg = 1000 / (st.length - 1);
    const near = Math.round(pos / seg);
    if (Math.abs(pos - near * seg) <= SNAP) return st[near];
    const i = Math.min(Math.floor(pos / seg), st.length - 2);
    return Math.round(st[i] + ((pos - i * seg) / seg) * (st[i + 1] - st[i]));
  }
  function membersToPos(m) {
    const st = STOPS(), seg = 1000 / (st.length - 1);
    const v = Math.min(Math.max(m, st[0]), st[st.length - 1]);
    let i = st.findIndex((x, k) => k < st.length - 1 && v <= st[k + 1]);
    if (i < 0) i = st.length - 2;
    return Math.round((i + (v - st[i]) / (st[i + 1] - st[i])) * seg);
  }
  window.XySparen = { APPS, WORDMARKS, STAND, USD_PER_EUR, MAX_PEOPLE, MAX_MEMBERS, posToMembers, membersToPos, planFor, teamFor, setPlans, calc };

  const box = document.querySelector("[data-sparen]");
  if (!box) return;
  const $ = (s) => box.querySelector(s);
  let on = new Set(DEFAULT_ON);
  const firm = box.dataset.sparen === "firmen";
  if (firm) cap = FIRM_PEOPLE;
  let people = firm ? 120 : 10;
  let members = 100;

  const whole = (cents) => euro(Math.round(cents / 100) * 100);
  function paint() {
    const s = calc([...on], people, firm ? Math.min(people, MAX_MEMBERS) : members);
    $("[data-sp-apps]").innerHTML = APPS.map((a) => `<button type="button" class="xp-sv__app" data-app="${a.id}" aria-pressed="${on.has(a.id)}" aria-label="${esc(`${a.name} (${a.kind()})`)}" title="${esc(`${a.name} · ${a.kind()}`)}" data-wm="${WORDMARKS.includes(a.id)}" data-no-i18n>${logo(a)}<i aria-hidden="true"></i></button>`).join("");
    // Zahl rechts ist ein Eingabefeld; solange jemand darin tippt, wird es nicht überschrieben
    const setNum = (el, v) => { if (document.activeElement !== el) el.value = String(v); el.style.width = `${Math.max(String(el.value).length, 1) + 0.6}ch`; };
    setNum($("[data-sp-n-in]"), s.people);
    $("[data-sp-n-in]").setAttribute("aria-label", T("Personen im Team", "People in the team"));
    $("[data-sp-m-in]").setAttribute("aria-label", T("Mitglieder der Community", "Members of the community"));
    $("[data-sp-n]").textContent = s.people === 1 ? T("Person", "person") : T("Personen", "people");
    $("[data-sp-range]").style.setProperty("--p", String(((s.people - 1) / (cap - 1)) * 100));
    $("[data-sp-mem-box]").hidden = firm || !s.hasCom;
    setNum($("[data-sp-m-in]"), s.members);
    $("[data-sp-m]").textContent = s.members === 1 ? T("Mitglied", "member") : T("Mitglieder", "members");
    const pos = membersToPos(s.members);
    if (document.activeElement !== $("[data-sp-mem]")) $("[data-sp-mem]").value = String(pos);
    $("[data-sp-mem]").style.setProperty("--p", String(pos / 10));
    if (document.activeElement !== $("[data-sp-range]")) $("[data-sp-range]").value = String(s.people);
    const tier = planFor(s.members);
    $("[data-sp-ticks]").innerHTML = [...P.COMMUNITY].sort((a, b) => a.members - b.members).map((c) => `<span${c.id === tier.id ? ' class="is-on"' : ""}>${esc(c.name)} <i>${esc(count(c.members))}</i></span>`).join("");
    $("[data-sp-count]").textContent = s.rows.length === 1 ? T("1 App", "1 app") : T(`${s.rows.length} Apps`, `${s.rows.length} apps`);
    $("[data-sp-rows]").innerHTML = s.rows.length
      ? s.rows.map((r) => `<li><span>${esc(r.app.name)}</span><span>${esc(euro(r.app.cents, 2))} <em>${esc(r.app.flat ? T("/ Konto", "/ account") : r.app.need === "com" ? T("/ Mitglied", "/ member") : T("/ Person", "/ person"))}</em></span></li>`).join("")
      : `<li class="is-empty">${esc(T("Wähle links die Apps, die ihr heute nutzt.", "Pick the apps you use today on the left."))}</li>`;
    $("[data-sp-today]").textContent = `${whole(s.todayCents)} ${T("/ Jahr", "/ year")}`;
    // Was ihr bei Xyntal braucht: je nötigem Plan eine Zeile mit den Apps, die er ersetzt
    const names = (x) => x.apps.map((a) => a.name).join(", ");
    const label = (x) => x.kind === "pack" ? T(`${x.name}: ${x.parts[0]} + ${x.parts[1]}`, `${x.name}: ${x.parts[0]} + ${x.parts[1]}`) : x.kind === "com" ? T(`Community-Abo ${x.name}`, `Community plan ${x.name}`) : x.kind === "team" ? T(`Tarif ${x.name}`, `${x.name} plan`) : T("In jedem Konto enthalten", "Included in every account");
    const price = (x) => `${x.from ? `${T("ab", "from")} ` : ""}${whole(x.yearCents)}`;
    const was = (x) => (x.kind === "pack" ? `<s>${esc(whole(x.singleCents))}</s> ` : "");
    $("[data-sp-needs]").innerHTML = s.needs.length
      ? s.needs.map((x) => `<li${x.kind === "pack" ? ' class="is-pack"' : ""}><span><b>${esc(label(x))}</b><small>${esc(T(`ersetzt ${names(x)}`, `replaces ${names(x)}`))}</small></span><span>${was(x)}${esc(price(x))} <em>${esc(T("/ Jahr", "/ year"))}</em></span></li>`).join("")
      : `<li class="is-empty">${esc(T("Hier stehen die Xyntal-Pläne, die eure Auswahl ersetzen.", "The Xyntal plans that replace your selection show up here."))}</li>`;
    $("[data-sp-xy]").textContent = `${s.from ? `${T("ab", "from")} ` : ""}${whole(s.xyntalCents)} ${T("/ Jahr", "/ year")}`;
    const win = s.saveCents > 0;
    $("[data-sp-save-box]").classList.toggle("is-none", !win);
    $("[data-sp-save]").textContent = win ? whole(s.saveCents) : "–";
    $("[data-sp-save-p]").textContent = win
      ? T(`Mit Xyntal ${s.people === 1 && !s.hasCom ? "sparst du" : "spart ihr"} ${s.from ? "bis zu " : ""}${whole(s.saveCents)} im Jahr gegenüber den Listenpreisen ${s.rows.length === 1 ? "dieser App" : "eurer Apps"}.`,
          `Xyntal saves you ${s.from ? "up to " : ""}${whole(s.saveCents)} per year compared to the list price of ${s.rows.length === 1 ? "this app" : "your apps"}.`)
      : s.rows.length
        ? T("Mit dieser Auswahl ist Xyntal nicht günstiger. Die festen Preise lohnen sich, sobald mehr Leute oder mehr Apps dazukommen.", "With this selection Xyntal isn't cheaper. The fixed prices pay off as soon as more people or more apps come in.")
        : T("Ohne Auswahl gibt es nichts zu vergleichen.", "Nothing to compare without a selection.");
    // Community-Stufe: buchen auf /tarif (pages/tarif-community.js). Pakete gibt es weiter als Angebot.
    const com = s.needs.find((x) => x.kind === "com");
    const pk = s.needs.find((x) => x.kind === "pack");
    const offer = $("[data-sp-offer]");
    if (firm) {
      offer.href = "#anfrage";
      offer.textContent = T("Angebot anfragen", "Request an offer");
    } else if (com && !pk && com.yearCents > 0) {
      offer.href = `/tarif?community=${encodeURIComponent(com.name)}#tf-community`;
      offer.textContent = T(`${com.name} buchen`, `Book ${com.name}`);
    } else {
      offer.href = `mailto:admin@xyntal.com?subject=${encodeURIComponent(pk ? `Xyntal ${pk.name}` : com ? `Xyntal Community ${com.name}` : "Xyntal Angebot")}`;
      offer.textContent = T("Angebot anfragen", "Request an offer");
    }
    $("[data-sp-stand]").textContent = T(
      `Listenpreise der Anbieter bei monatlicher Abrechnung (Circle, Microsoft Teams, ClickUp und Linear bei jährlicher), Stand ${new Date(STAND).toLocaleDateString("de-DE")}. Dollarpreise umgerechnet zum EZB-Referenzkurs (1 € = ${String(USD_PER_EUR).replace(".", ",")} $). Xyntal-Preise bei jährlicher Zahlung: Das Community-Abo zahlt der Besitzer für alle Mitglieder, der Tarif gilt für den Arbeitsbereich des Besitzers. Xyntal ersetzt nicht jede Funktion dieser Apps, und KI ist als Monatskontingent im Tarif enthalten. Alle Marken gehören ihren Inhabern.`,
      `Vendors' list prices with monthly billing (Circle, Microsoft Teams, ClickUp and Linear with yearly billing), as of ${new Date(STAND).toLocaleDateString("en-GB")}. Dollar prices converted at the ECB reference rate (€1 = $${USD_PER_EUR}). Xyntal prices with yearly billing: the owner pays the community plan for all members, the plan covers the owner's workspace. Xyntal doesn't replace every feature of these apps, and AI is included in the plan as a monthly allowance. All trademarks belong to their owners.`);
  }
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-app]");
    if (!b) return;
    const id = b.dataset.app;
    if (on.has(id)) on.delete(id); else on.add(id);
    paint();
    box.querySelector(`[data-app="${id}"]`)?.focus();
  });
  $("[data-sp-range]").addEventListener("input", (e) => { people = Number(e.target.value); paint(); });
  $("[data-sp-mem]").addEventListener("input", (e) => { members = posToMembers(Number(e.target.value)); paint(); });
  // Zahl direkt eintippen: beim Tippen rechnen, beim Verlassen auf den erlaubten Bereich setzen
  for (const [sel, set, max] of [["[data-sp-n-in]", (v) => { people = v; }, cap], ["[data-sp-m-in]", (v) => { members = v; }, MAX_MEMBERS]]) {
    const el = $(sel);
    el.addEventListener("input", () => { const v = Math.round(Number(el.value)); if (v >= 1) { set(Math.min(v, max)); paint(); } });
    el.addEventListener("blur", () => paint());
    el.addEventListener("keydown", (e) => { if (e.key === "Enter") el.blur(); });
    el.addEventListener("focus", () => el.select());
  }
  document.addEventListener("xyntal:lang", paint);
  document.addEventListener("xyntal:plans", (e) => { setPlans(e.detail); paint(); });
  if (P.plans) setPlans(P.plans);
  paint();
})();
