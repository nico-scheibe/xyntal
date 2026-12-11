// Spar-Rechner auf /preise (#sparen): Welche Apps nutzt ihr heute, für wie viele Leute – und was
// kostet stattdessen ein Community-Abo von Xyntal (ein fester Preis für alle Mitglieder).
// Fremdpreise: Listenpreise der Anbieter bei monatlicher Abrechnung, Stand STAND. Dollarpreise sind
// zum EZB-Referenzkurs USD_PER_EUR umgerechnet. Xyntal-Preise kommen aus COMMUNITY in preise.js.
// Reine Rechnung: window.XySparen (tests/spar-rechner.cjs).
(() => {
  const X = window.XyTarife;
  const P = window.XyPreise;
  if (!X || !P) return;
  const { T, esc, euro, count } = X;

  const STAND = "2026-12-11";
  const USD_PER_EUR = 1.0846; // EZB-Referenzkurs vom 08.12.2026
  const usd = (dollars) => Math.round((dollars / USD_PER_EUR) * 100);
  // cents: Preis in Cent pro Monat · flat: pro Konto statt pro Person
  const APPS = [
    { id: "slack", name: "Slack", plan: "Pro", cents: usd(8.75), kind: () => T("Chat", "Chat") },
    { id: "notion", name: "Notion", plan: "Plus", cents: usd(10), kind: () => T("Notizen", "Notes") },
    { id: "chatgpt", name: "ChatGPT", plan: "Plus", cents: 2300, kind: () => T("KI", "AI") },
    { id: "trello", name: "Trello", plan: "Standard", cents: usd(6), kind: () => T("Aufgaben", "Tasks") },
    { id: "asana", name: "Asana", plan: "Starter", cents: usd(13.49), kind: () => T("Projekte", "Projects") },
    { id: "dropbox", name: "Dropbox", plan: "Plus", cents: usd(11.99), kind: () => T("Dateien", "Files") },
    { id: "zoom", name: "Zoom", plan: "Pro", cents: 1599, kind: () => T("Anrufe", "Calls") },
    { id: "calendly", name: "Calendly", plan: "Standard", cents: usd(12), kind: () => T("Termine", "Scheduling") },
    { id: "zapier", name: "Zapier", plan: "Professional", cents: usd(29.99), flat: true, kind: () => T("Automationen", "Automations") },
    { id: "linktree", name: "Linktree", plan: "Pro", cents: usd(17), flat: true, kind: () => T("Profilseite", "Profile page") },
  ];
  const DEFAULT_ON = ["slack", "notion", "chatgpt", "trello"];
  const MAX_PEOPLE = 500;

  // Kleinstes bezahltes Community-Abo, in das alle passen (Starter hat keine KI und zählt hier nicht).
  function planFor(people) {
    const paid = P.COMMUNITY.filter((c) => c.priceCents > 0).sort((a, b) => a.members - b.members);
    return paid.find((c) => people <= c.members) || paid[paid.length - 1];
  }
  // Alles in Cent pro Jahr. Fremd-Apps: 12 × Monatspreis; Xyntal: Jahrespreis des Abos.
  function calc(ids, people) {
    const n = Math.min(Math.max(Math.round(Number(people) || 1), 1), MAX_PEOPLE);
    const rows = APPS.filter((a) => ids.includes(a.id)).map((a) => ({ app: a, yearCents: a.cents * 12 * (a.flat ? 1 : n) }));
    const todayCents = rows.reduce((sum, r) => sum + r.yearCents, 0);
    const plan = planFor(n);
    const xyntalCents = plan.yearlyPriceCents;
    return { people: n, rows, todayCents, plan, xyntalCents, saveCents: todayCents - xyntalCents };
  }
  window.XySparen = { APPS, STAND, USD_PER_EUR, MAX_PEOPLE, planFor, calc };

  const box = document.querySelector("[data-sparen]");
  if (!box) return;
  const $ = (s) => box.querySelector(s);
  let on = new Set(DEFAULT_ON);
  let people = 10;

  const whole = (cents) => euro(Math.round(cents / 100) * 100);
  function paint() {
    const s = calc([...on], people);
    $("[data-sp-apps]").innerHTML = APPS.map((a) => `<button type="button" class="xp-sv__app" data-app="${a.id}" aria-pressed="${on.has(a.id)}" data-no-i18n><b>${esc(a.name)}</b><span>${esc(a.kind())}</span><i aria-hidden="true"></i></button>`).join("");
    $("[data-sp-n]").textContent = s.people === 1 ? T("1 Person", "1 person") : T(`${count(s.people)} Personen`, `${count(s.people)} people`);
    const range = $("[data-sp-range]");
    range.style.setProperty("--p", String(((s.people - 1) / (MAX_PEOPLE - 1)) * 100));
    $("[data-sp-rows]").innerHTML = s.rows.length
      ? s.rows.map((r) => `<li><span><b>${esc(r.app.name)}</b> <em>${esc(r.app.plan)}</em></span><span>${esc(euro(r.app.cents, 2))} <em>${esc(r.app.flat ? T("/ Konto", "/ account") : T("/ Person", "/ person"))}</em></span></li>`).join("")
      : `<li class="is-empty">${esc(T("Wähle links die Apps, die ihr heute nutzt.", "Pick the apps you use today on the left."))}</li>`;
    $("[data-sp-today]").textContent = `${whole(s.todayCents)} ${T("/ Jahr", "/ year")}`;
    $("[data-sp-xy-name]").textContent = `Xyntal ${s.plan.name}`;
    $("[data-sp-xy-sub]").textContent = T(`fester Preis für bis zu ${count(s.plan.members)} Mitglieder`, `fixed price for up to ${count(s.plan.members)} members`);
    $("[data-sp-xy]").textContent = `${whole(s.xyntalCents)} ${T("/ Jahr", "/ year")}`;
    const win = s.saveCents > 0;
    $("[data-sp-save-box]").classList.toggle("is-none", !win);
    $("[data-sp-save]").textContent = win ? whole(s.saveCents) : "–";
    $("[data-sp-save-p]").textContent = win
      ? T(`So viel spart ihr im Jahr, wenn ${s.people === 1 ? "du" : `${count(s.people)} Leute`} statt ${s.rows.length === 1 ? "dieser App" : `dieser ${s.rows.length} Apps`} Xyntal ${s.plan.name} ${s.people === 1 ? "nutzt" : "nutzen"}.`,
          `That's what you save per year when ${s.people === 1 ? "you use" : `${count(s.people)} people use`} Xyntal ${s.plan.name} instead of ${s.rows.length === 1 ? "this app" : `these ${s.rows.length} apps`}.`)
      : s.rows.length
        ? T("Mit dieser Auswahl ist Xyntal nicht günstiger. Der feste Preis lohnt sich, sobald mehr Leute oder mehr Apps dazukommen.", "With this selection Xyntal isn't cheaper. The fixed price pays off as soon as more people or more apps come in.")
        : T("Ohne Auswahl gibt es nichts zu vergleichen.", "Nothing to compare without a selection.");
    $("[data-sp-stand]").textContent = T(
      `Listenpreise der Anbieter bei monatlicher Abrechnung, Stand ${new Date(STAND).toLocaleDateString("de-DE")}. Dollarpreise umgerechnet zum EZB-Referenzkurs (1 € = ${String(USD_PER_EUR).replace(".", ",")} $). Xyntal ersetzt nicht jede Funktion dieser Apps, und KI ist als Monatskontingent für die Community enthalten.`,
      `Vendors' list prices with monthly billing, as of ${new Date(STAND).toLocaleDateString("en-GB")}. Dollar prices converted at the ECB reference rate (€1 = $${USD_PER_EUR}). Xyntal doesn't replace every feature of these apps, and AI is included as a monthly allowance for the community.`);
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
  document.addEventListener("xyntal:lang", paint);
  paint();
})();
