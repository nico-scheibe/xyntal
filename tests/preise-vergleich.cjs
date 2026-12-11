// Preisseite (/preise, #tarife): Funktionsvergleich aus public/pages/preise.js mit einer festen Antwort
// von GET /billing/plans (Stand des App-Servers, server/src/billing/routes.ts → PLANS).
// Prüft Preise und Hinweiszeile (Monat/Jahr/Free/Firmen), Ersparnis, Zeilenwerte, Spalten, esc() und das Markup.
// Läuft ohne Browser: node tests/preise-vergleich.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.resolve(__dirname, '../public');
const KIT = fs.readFileSync(path.join(root, 'pages/tarife-kit.js'), 'utf8');
const PAGE = fs.readFileSync(path.join(root, 'pages/preise.js'), 'utf8');
const HTML = fs.readFileSync(path.join(root, 'preise.html'), 'utf8');

const L = (o) => ({ workspaces: null, membersPerWorkspace: 5, storageBytes: 262144000, maxUploadBytes: 10485760, activeAutomations: 1, automationRunsPerMonth: 50, agents: 0, ai: true, customRoles: true, supportPriority: 'Urgent', ...o });
const PLANS = [
  { id: 'Free', name: 'Free', priceCents: 0, yearlyPriceCents: 0, blurb: 'Bau dein erstes Ding.', features: ['3 Arbeitsbereiche'], aiIncludedCents: 0, contactSales: false, businessOnly: false, trialDays: 0, intervals: ['month', 'year'], quarterlyPriceCents: 0,
    limits: L({ workspaces: 3, ai: false, customRoles: false, supportPriority: 'Normal' }) },
  { id: 'Plus', name: 'Plus', priceCents: 1200, yearlyPriceCents: 12000, blurb: 'Für alle, die jede Woche etwas ausliefern.', features: [], aiIncludedCents: 200, contactSales: false, businessOnly: false, trialDays: 0, intervals: ['month', 'year'], quarterlyPriceCents: 0,
    limits: L({ membersPerWorkspace: 15, storageBytes: 5368709120, maxUploadBytes: 52428800, activeAutomations: 10, automationRunsPerMonth: 1000, agents: 2, customRoles: false, supportPriority: 'High' }) },
  { id: 'Pro', name: 'Pro', priceCents: 2900, yearlyPriceCents: 29000, blurb: 'Für Teams, die gemeinsam bauen.', features: ['Alles aus Plus'], aiIncludedCents: 1000, contactSales: false, businessOnly: false, trialDays: 0, intervals: ['month', 'year'], quarterlyPriceCents: 0,
    limits: L({ membersPerWorkspace: 25, storageBytes: 26843545600, maxUploadBytes: 104857600, activeAutomations: 50, automationRunsPerMonth: 10000, agents: 10, supportPriority: 'High' }) },
  { id: 'Ultra', name: 'Ultra', priceCents: 7900, yearlyPriceCents: 79000, blurb: 'Für kleine Firmen.', features: ['Alles aus Pro'], aiIncludedCents: 4000, contactSales: false, businessOnly: false, trialDays: 0, intervals: ['month', 'year'], quarterlyPriceCents: 0,
    limits: L({ membersPerWorkspace: 100, storageBytes: 107374182400, maxUploadBytes: 524288000, activeAutomations: 100, automationRunsPerMonth: 50000, agents: null }) },
  { id: 'Business', name: 'Business', priceCents: 29900, yearlyPriceCents: 299000, quarterlyPriceCents: 89700, intervals: ['quarter', 'year'], businessOnly: true, trialDays: 30, blurb: 'Für mittlere Firmen.', features: ['Vierteljährlich oder jährlich, nur für Unternehmen', 'Alles aus Ultra'], aiIncludedCents: 8000, contactSales: false,
    limits: L({ membersPerWorkspace: 300, storageBytes: 536870912000, maxUploadBytes: 1073741824, activeAutomations: 100, automationRunsPerMonth: 100000, agents: null }) },
  { id: 'Enterprise', name: 'Enterprise', priceCents: 0, yearlyPriceCents: 990000, yearlyOnly: true, contactSales: true, businessOnly: false, trialDays: 0, intervals: ['year'], quarterlyPriceCents: 0, blurb: 'Für große Organisationen.', features: ['Alles aus Business'], aiIncludedCents: 15000,
    limits: L({ membersPerWorkspace: null, storageBytes: 1099511627776, maxUploadBytes: 2147483648, activeAutomations: 100, automationRunsPerMonth: 200000, agents: null }) },
  { id: 'Enterprise+', name: 'Enterprise+', priceCents: 0, yearlyPriceCents: 2400000, yearlyOnly: true, contactSales: true, businessOnly: false, trialDays: 0, intervals: ['year'], quarterlyPriceCents: 0, blurb: 'Für Firmengruppen.', features: ['Alles aus Enterprise'], aiIncludedCents: 30000,
    limits: L({ membersPerWorkspace: null, storageBytes: 10995116277760, maxUploadBytes: 8589934592, activeAutomations: 100, automationRunsPerMonth: null, agents: null }) },
];
const CALL = 0.121;

function load(lang) {
  const win = { XyntalI18n: { get: () => lang }, matchMedia: () => ({ matches: false }), XYNTAL_CONFIG: {} };
  const ctx = vm.createContext({ window: win, document: { querySelector: () => null }, console });
  vm.runInContext(KIT, ctx);
  vm.runInContext(PAGE, ctx);
  assert.ok(win.XyPreise, 'preise.js gibt seine reinen Funktionen frei');
  return { X: win.XyTarife, P: win.XyPreise };
}
const json = (v) => JSON.parse(JSON.stringify(v)); // Objekte aus dem vm-Kontext vergleichbar machen
const ctaOf = (X) => (p) => ({ cta: p.contactSales ? X.tiers.cta.contact(p) : X.tiers.cta.link('/login', `${p.name} wählen`) });
// Zellen einer Zeile (nach Bezeichnung) als Text
function row(html, label) {
  const m = html.match(new RegExp(`<tr><th scope="row">${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</th>(.*?)</tr>`, 's'));
  assert.ok(m, 'Zeile fehlt: ' + label);
  return [...m[1].matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map(([, c]) => (/class="xs-y"/.test(c) ? '✓' : /class="xs-n"/.test(c) ? '✗' : c.trim()));
}

// ---- Deutsch ----
{
  const { X, P } = load('de');
  // Ersparnis am Schalter aus den Daten: 12 − 12000/1200 = 2 Monate
  assert.equal(P.savingNote(PLANS), '2 Monate gratis');
  assert.equal(P.savingNote(PLANS.filter((p) => p.id === 'Free')), null, 'ohne zwei Zeiträume kein Hinweis');
  assert.equal(P.savingNote([{ ...PLANS[1], yearlyPriceCents: 13000 }]), 'Bis zu 9 % sparen');

  const by = (id) => PLANS.find((p) => p.id === id);
  // Monat
  assert.deepEqual(json(P.priceOf(by('Plus'), 'month')), { pre: '', amount: '12 €', unit: '/ Monat', say: '12 € pro Monat', hint: 'Monatlich kündbar' });
  // Jahr: statt 12 × Monatspreis, spare die Differenz
  assert.equal(P.priceOf(by('Plus'), 'year').hint, 'statt 144 € · spare 24 €');
  assert.equal(P.priceOf(by('Pro'), 'year').hint, 'statt 348 € · spare 58 €');
  const ultra = P.priceOf(by('Ultra'), 'year');
  assert.deepEqual([ultra.amount, ultra.unit, ultra.hint], ['790 €', '/ Jahr', 'statt 948 € · spare 158 €']);
  // Free in beiden Zeiträumen gleich
  for (const c of ['month', 'year']) assert.deepEqual(json(P.priceOf(by('Free'), c)), { pre: '', amount: '0 €', unit: 'für immer', say: '0 € für immer', hint: 'Keine Karte nötig' });
  // Firmen
  const biz = P.priceOf(by('Business'), 'year');
  assert.deepEqual([biz.amount, biz.unit, biz.hint], ['299 €', '/ Monat', '897 € pro Quartal · 30 Tage gratis'], 'Business unabhängig vom Zeitraum');
  assert.equal(P.priceOf({ ...by('Business'), trialDays: 0 }, 'month').hint, '897 € pro Quartal');
  const ent = P.priceOf(by('Enterprise'), 'month');
  assert.deepEqual([ent.pre, ent.amount, ent.unit, ent.hint], ['ab', '9.900 €', '/ Jahr', 'Preis auf Anfrage']);
  assert.equal(P.priceOf(by('Enterprise+'), 'month').amount, '24.000 €');
  assert.equal(P.priceOf({ ...by('Enterprise'), yearlyPriceCents: 0 }, 'month').amount, 'Auf Anfrage');

  // Hervorhebung: das Kit nimmt den ersten Tarif mit KI (Plus) – der Vergleich hebt ausdrücklich Pro hervor
  assert.equal(X.tiers.hotOf(PLANS).id, 'Plus');
  const { self, co } = P.split(PLANS);
  assert.deepEqual(json(self.map((p) => p.id)), ['Free', 'Plus', 'Pro', 'Ultra']);
  assert.deepEqual(json(co.map((p) => p.id)), ['Business', 'Enterprise', 'Enterprise+']);
  assert.equal(P.hotSelf(self).id, 'Pro');
  assert.equal(P.hotCo(co).id, 'Business');
  // Jede Tarif-Id des Katalogs hat ihre Textwerte
  for (const p of PLANS) assert.ok(P.FEATS[p.id], 'FEATS fehlt für ' + p.id);

  // Einzelpersonen-Tabelle
  const t = P.tableHtml({ kind: 'self', plans: self, cycle: 'month', callCents: CALL, ctaOf: ctaOf(X) });
  assert.match(t, /^<table class="xp-vs__t" data-n="4" data-kind="self">/);
  assert.match(t, /<caption class="sr-only">Tarife für Einzelpersonen im Vergleich<\/caption>/);
  assert.equal((t.match(/<th scope="col"/g) || []).length, 5, 'Ecke + vier Kopfkarten');
  assert.match(t, /Funktionen vergleichen<\/span><span class="xp-vs__cs">Alle Leistungen, Zeile für Zeile/);
  assert.match(t, /<th scope="col" data-c="2" data-plan="Pro" class="is-hot is-tint"><span class="xp-vs__top"><span class="xp-vs__name">Pro<\/span><span class="xp-vs__tag">Empfohlen<\/span>/);
  // Tariffarben: jede Kopfkarte trägt ihre Tarif-Id; alle außer Free sind vollflächig gefärbt
  assert.match(t, /<th scope="col" data-c="0" data-plan="Free"><span/, 'Free bleibt dunkel');
  assert.match(t, /<th scope="col" data-c="1" data-plan="Plus" class="is-tint">/);
  assert.match(t, /<th scope="col" data-c="3" data-plan="Ultra" class="is-tint">/);
  assert.equal((t.match(/<td data-c="1" data-plan="Plus" class="is-tint"/g) || []).length, 2, 'Beschreibung und Preis der Plus-Karte gefärbt');
  assert.doesNotMatch(t.split('</thead>')[1], /is-tint/, 'Tabellenkörper ohne Vollfläche');
  assert.equal((t.match(/class="xp-vs__tag"/g) || []).length, 1, 'nur eine Karte mit Badge');
  assert.equal((t.match(/<tbody>/g) || []).length, 5, 'fünf Gruppen');
  for (const g of ['Basis', 'Xyntal KI', 'Automationen', 'Verlauf', 'Community &amp; Support']) assert.match(t, new RegExp(`<th scope="rowgroup" colspan="5">${g}</th>`));
  // die hervorgehobene Spalte ist in jeder Körperzeile markiert
  const bodyRows = t.split('<tbody>').slice(1).join('').match(/<tr><th scope="row">.*?<\/tr>/gs);
  assert.ok(bodyRows.length >= 17);
  for (const r of bodyRows) assert.match(r, /<td data-c="2" data-plan="Pro" class="is-hot">/);
  for (const r of bodyRows) assert.match(r, /<td data-c="3" data-plan="Ultra">/);
  assert.match(t, /<tfoot><tr><th scope="row">Bereit\?<\/th>/);
  assert.match(t, /role="img" aria-label="Enthalten"/);
  assert.match(t, /role="img" aria-label="Nicht enthalten"/);
  // Zeilenwerte: Grenzen aus limits, Rest aus FEATS
  assert.deepEqual(row(t, 'Arbeitsbereiche'), ['3', 'Unbegrenzt', 'Unbegrenzt', 'Unbegrenzt']);
  assert.deepEqual(row(t, 'Mitglieder pro Arbeitsbereich'), ['5', '15', '25', '100']);
  assert.deepEqual(row(t, 'Speicher'), ['250 MB', '5 GB', '25 GB', '100 GB']);
  assert.deepEqual(row(t, 'Größte Datei'), ['10 MB', '50 MB', '100 MB', '500 MB']);
  assert.deepEqual(row(t, 'Ordner'), ['25', '200', '1.000', 'Unbegrenzt']);
  assert.deepEqual(row(t, 'Claude-Modelle'), ['✗', 'Haiku', 'Haiku + Sonnet', 'Haiku + Sonnet']);
  // KI wie in #guthaben und der FAQ: Anfragen statt Euro (200 / 0,121 = 1652 → abgerundet 1.650)
  assert.deepEqual(row(t, 'KI inklusive im Monat'), ['Starthilfe: Profil 1×, Bildschirm 3× im Monat', 'etwa 1.650 Anfragen', 'etwa 8.250 Anfragen', 'etwa 33.050 Anfragen']);
  assert.deepEqual(row(t, 'Eigene KI-Agenten'), ['✗', '2', '10', 'Unbegrenzt']);
  assert.deepEqual(row(t, 'KI erklärt geteilten Bildschirm'), ['3× im Monat', '30× im Monat', '100× im Monat', '300× im Monat']);
  assert.deepEqual(row(t, 'Aktive Automationen'), ['1', '10', '50', '100']);
  assert.deepEqual(row(t, 'Automations-Läufe pro Monat'), ['50', '1.000', '10.000', '50.000']);
  assert.deepEqual(row(t, 'Automationen mit Zeitplan'), ['✗', '✓', '✓', '✓']);
  assert.deepEqual(row(t, 'Eigene Rollen und Rechte'), ['✗', '✗', '✓', '✓']);
  assert.deepEqual(row(t, 'Versionen pro Datei'), ['5', '50', 'Unbegrenzt', 'Unbegrenzt']);
  assert.deepEqual(row(t, 'Automations-Verlauf und Audit-Log'), ['7 Tage', '30 Tage', '1 Jahr', '3 Jahre']);
  assert.deepEqual(row(t, 'Seitenverlauf'), ['7 Tage', '30 Tage', '1 Jahr', 'Unbegrenzt']);
  assert.deepEqual(row(t, 'Rolle auf Xchange (Discord)'), ['✗', 'Builder', 'Founder Lounge', 'Founder Lounge']);
  assert.deepEqual(row(t, 'Support'), ['Standard', 'Bevorzugt', 'Bevorzugt', 'Höchste Priorität']);
  // Preise und Hinweise stehen schon im Markup (Jahr)
  const ty = P.tableHtml({ kind: 'self', plans: self, cycle: 'year', callCents: CALL, ctaOf: ctaOf(X) });
  assert.match(ty, /<b data-amt>120 €<\/b><span class="xp-vs__unit" data-unit>\/ Jahr<\/span>/);
  assert.match(ty, /<p class="xp-vs__hint" data-hint>statt 144 € · spare 24 €<\/p>/);

  // Firmen-Tabelle
  const c = P.tableHtml({ kind: 'co', plans: co, cycle: 'month', callCents: CALL, ctaOf: ctaOf(X) });
  assert.equal((c.match(/<th scope="col"/g) || []).length, 4);
  assert.match(c, /<th scope="col" data-c="0" data-plan="Business" class="is-hot is-tint"><span class="xp-vs__top"><span class="xp-vs__name">Business<\/span><\/span>/);
  assert.match(c, /<th scope="col" data-c="1" data-plan="Enterprise" class="is-tint">/);
  assert.match(c, /<th scope="col" data-c="2" data-plan="Enterprise\+" class="is-tint">/);
  assert.match(c, /Firmen-Tarife vergleichen<\/span><span class="xp-vs__cs">Alles aus Ultra ist enthalten/);
  for (const g of ['Umfang', 'Vertrag &amp; Betreuung']) assert.match(c, new RegExp(`<th scope="rowgroup" colspan="4">${g}</th>`));
  assert.deepEqual(row(c, 'Mitglieder pro Arbeitsbereich'), ['300', 'Unbegrenzt', 'Unbegrenzt']);
  assert.deepEqual(row(c, 'Speicher'), ['500 GB', '1 TB', '10 TB']);
  assert.deepEqual(row(c, 'Größte Datei'), ['1 GB', '2 GB', '8 GB']);
  assert.deepEqual(row(c, 'Automations-Läufe pro Monat'), ['100.000', '200.000', 'Unbegrenzt (Fair Use)']);
  assert.deepEqual(row(c, 'Abrechnung'), ['Quartal oder Jahr', 'Jahresvertrag', 'Eigene Bedingungen']);
  assert.deepEqual(row(c, 'Zahlung auf Rechnung'), ['Jährlich, auf Anfrage', 'Mit Bestellnummer', 'Mit Bestellnummer']);
  assert.deepEqual(row(c, 'Einführung'), ['Persönliche Einführung', 'Einrichtung und Datenumzug', 'Dazu Quartalsgespräch und Schulung']);
  assert.deepEqual(row(c, 'Feste Ansprechperson'), ['✗', '✓', '✓']);
  assert.deepEqual(row(c, 'Eigene Instanz'), ['✗', '✗', 'Auf Anfrage']);
  assert.match(c, /href="mailto:admin@xyntal\.com\?subject=Xyntal%20Enterprise"/, 'Enterprise: Kontakt wie bisher');
  // ohne Enterprise-Tarife (ENTERPRISE_PLANS=0) nur die vorhandene Spalte
  const only = P.tableHtml({ kind: 'co', plans: co.slice(0, 1), cycle: 'month', callCents: CALL, ctaOf: ctaOf(X) });
  assert.equal((only.match(/<th scope="col"/g) || []).length, 2);
  assert.match(only, /colspan="2"/);
  // unbekannter Tarif: Textzeilen zeigen „–“ statt etwas zu erfinden
  const odd = P.tableHtml({ kind: 'self', plans: [{ ...PLANS[1], id: 'Neu', name: 'Neu' }], cycle: 'month', callCents: CALL, ctaOf: ctaOf(X) });
  assert.deepEqual(row(odd, 'Ordner'), ['–']);
  // … und keine Vollfläche: die Karte bleibt neutral dunkel wie Free, statt wie Plus auszusehen
  assert.match(odd, /<th scope="col" data-c="0" data-plan="Neu" class="is-hot"><span/);
  assert.doesNotMatch(odd, /is-tint/);

  // esc(): Texte aus der API landen nie als Markup
  const evil = [{ ...PLANS[1], id: 'x"><script>', name: '<img src=x onerror=alert(1)>', blurb: '<b>fett</b>' }];
  const e = P.tableHtml({ kind: 'self', plans: evil, cycle: 'month', callCents: CALL, ctaOf: ctaOf(X) }) + P.pickHtml(evil, 0);
  assert.doesNotMatch(e, /<img|<script|<b>fett/);
  assert.doesNotMatch(e, /data-plan="x"/, 'Tarif-Id im data-plan maskiert');
  assert.match(e, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(e, /data-plan-id="x&quot;&gt;&lt;script&gt;"/);
  // Kaufknopf: eingeloggt + Jährlich führt Einzeltarife nach /tarif?zeitraum=jahr, Firmen (Business) immer nach /tarif
  assert.equal(P.buyHref(by('Pro'), true, 'year'), '/tarif?zeitraum=jahr');
  assert.equal(P.buyHref(by('Pro'), true, 'month'), '/tarif');
  assert.equal(P.buyHref(by('Business'), true, 'year'), '/tarif', 'Business zeigt Monatspreis/Quartal – kein Jahres-Link');
  assert.equal(P.buyHref(by('Business'), true, 'month'), '/tarif');
  assert.equal(P.buyHref(by('Business'), false, 'year'), '/login?next=tarif#registrieren');
  // nach dem Umschalten (paintPrices) werden nur Links der Einzelpersonen- und Community-Tabelle umgeschrieben
  assert.match(PAGE, /querySelectorAll\('\[data-vs="self"\] a\.xt-cta\[href\^="\/tarif"\], \[data-vs="community"\] a\.xt-cta\[href\^="\/tarif"\]'\)/);
  // Kartenlink „Alle Grenzen im Vergleich“: Firmenkarten nach #firmen, Einzelkarten nach #tarife
  assert.match(X.tiers.card(by('Business')), /href="\/preise#firmen"/);
  assert.match(X.tiers.card(by('Pro')), /href="\/preise#tarife"/);
  // Auswahl für schmale Bildschirme
  assert.match(P.pickHtml(self, 2), /<button type="button" data-value="2" data-plan="Pro" aria-pressed="true">Pro<\/button>/);
  assert.match(P.pickHtml(self, 2), /^<div class="xs-seg xp-vs__pick" role="group" aria-label="Tarif zeigen" data-plan="Pro" data-no-i18n>/, 'Pille in der Farbe des gewählten Tarifs');
  // jede Tarif-Id hat genau eine Farbe in preise.css, alle verschieden
  const CSS = fs.readFileSync(path.join(root, 'preise.css'), 'utf8');
  const colors = PLANS.map((p) => { const m = CSS.match(new RegExp(`\\.xp-vs \\[data-plan="${p.id.replace('+', '\\+')}"\\] \\{ --plan-color: ([^;]+); \\}`)); assert.ok(m, 'Farbe fehlt für ' + p.id); return m[1]; });
  assert.equal(new Set(colors).size, PLANS.length, 'Tariffarben unterscheiden sich');
  // unbekannte Ids fallen auf dieselbe neutrale Farbe zurück wie Free
  assert.match(CSS, /\.xp-vs \{ --plan-color: var\(--t-3\); \}/);
  assert.equal(colors[0], 'var(--t-3)');
  // Firmen edel: Champagner, Platin, Gold
  assert.deepEqual(colors.slice(4), ['#D6C29B', '#C6CAD0', '#C6A55A']);
}

// ---- Englisch ----
{
  const { X, P } = load('en');
  assert.equal(P.savingNote(PLANS), '2 months free');
  const by = (id) => PLANS.find((p) => p.id === id);
  assert.equal(P.priceOf(by('Plus'), 'year').hint, 'was 144 € · save 24 €');
  assert.equal(P.priceOf(by('Plus'), 'month').hint, 'Cancel any month');
  assert.equal(P.priceOf(by('Free'), 'month').hint, 'No card needed');
  assert.equal(P.priceOf(by('Business'), 'month').hint, '897 € per quarter · 30 days free');
  const t = P.tableHtml({ kind: 'self', plans: P.split(PLANS).self, cycle: 'month', callCents: CALL, ctaOf: ctaOf(X) });
  assert.match(t, /<span class="xp-vs__tag">Recommended<\/span>/);
  assert.deepEqual(row(t, 'Folders'), ['25', '200', '1,000', 'Unlimited']);
  assert.deepEqual(row(t, 'Automation history and audit log'), ['7 days', '30 days', '1 year', '3 years']);
  const c = P.tableHtml({ kind: 'co', plans: P.split(PLANS).co, cycle: 'month', callCents: CALL, ctaOf: ctaOf(X) });
  assert.deepEqual(row(c, 'Pay by invoice'), ['Yearly, on request', 'With PO number', 'With PO number']);
  assert.deepEqual(row(c, 'Onboarding'), ['Personal onboarding', 'Setup and data import', 'Adds quarterly review and training']);
  // Kurztexte kommen vom Server (accept-language), Knöpfe hier aus dem Test – der Rest stammt aus preise.js
  const own = t.replace(/<p class="xp-vs__blurb">.*?<\/p>/g, '').replace(/<a [^>]*>.*?<\/a>/g, '');
  assert.doesNotMatch(own, /[äöüß]|Enthalten|Bereit|Unbegrenzt|im Monat|Tage|Jahr/, 'keine deutschen Reste');
}

// ---- Markup der Seite ----
{
  assert.doesNotMatch(HTML, /id="vergleich"|data-compare/, '#vergleich ist im Funktionsvergleich aufgegangen');
  assert.match(HTML, /<section class="xs-scene xp-all" id="tarife"[^>]*>\s*<header class="xs-head">/, 'Anker für xmas-gift-banner.js (#tarife .xs-head)');
  assert.match(HTML, /<div class="xs-seg" role="group" aria-label="Tarife zeigen für" data-aud-seg>\s*<button type="button" data-value="self" aria-pressed="true">Einzelpersonen<\/button>\s*<button type="button" data-value="community" aria-pressed="false">Communities<\/button>\s*<button type="button" data-value="co" aria-pressed="false">Firmen<\/button>/);
  assert.match(HTML, /<div class="xs-seg" role="group" aria-label="Abrechnung" data-cycle-seg>\s*<button type="button" data-value="month" aria-pressed="true">Monatlich<\/button>\s*<button type="button" data-value="year" aria-pressed="false">Jährlich<\/button>/);
  assert.match(HTML, /data-plans-status role="status">Tarife werden geladen …</);
  assert.match(HTML, /01 \/ Tarife[\s\S]*02 \/ KI-Guthaben[\s\S]*03 \/ Fragen/);
  assert.doesNotMatch(HTML, /\son[a-z]+="/i, 'keine Inline-Handler');
  // kein Link mehr auf den alten Abschnitt
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? (['vendor', 'app', 'assets', 'fonts'].includes(f.name) ? [] : walk(path.join(d, f.name))) : [path.join(d, f.name)]));
  for (const f of walk(root).filter((f) => /\.(html|js)$/.test(f))) assert.ok(!fs.readFileSync(f, 'utf8').includes('preise#vergleich'), 'Link auf #vergleich in ' + f);
  // englische Fassung der neuen festen Texte
  const win = {};
  vm.runInContext(fs.readFileSync(path.join(root, 'i18n-en.js'), 'utf8'), vm.createContext({ window: win }));
  for (const de of ['Tarife zeigen für', 'Einzelpersonen', 'Communities', 'Firmen', 'Monatlich', 'Jährlich', 'Abrechnung', '03 / Fragen', 'Monatsabo jederzeit zum Monatsende kündbar. Jahresabo: 12 Monate zum Jahrespreis, danach monatlich kündbar.']) {
    assert.ok(win.XYNTAL_EN[de], 'Übersetzung fehlt: ' + de);
  }
  // Creator (Xchange-Creator-Team) ist nicht käuflich: /preise und /tarif nehmen ihn aus dem Katalog,
  // und /tarif zeigt ihn als eigenen Tarif mit Hinweis statt mit Abo-Knöpfen.
  assert.match(PAGE, /plans = json\.data\.plans\.filter\(\(p\) => p && p\.id !== "Creator"\)/, '/preise filtert Creator');
  const TARIF = fs.readFileSync(path.join(root, 'pages/tarif.js'), 'utf8');
  assert.match(TARIF, /const forSale = \(plans\) => \(plans \|\| \[\]\)\.filter\(\(p\) => p && p\.id !== "Creator"\)/);
  assert.match(TARIF, /const plans = forSale\(d\.plans\);\n    if \(!K \|\| !plans\.length\) return "";/, 'die Karten unter „Alle Tarife“ kommen aus forSale');
  assert.equal(win.XYNTAL_EN['Für das Xchange-Creator-Team · nicht käuflich'], 'For the Xchange creator team · not for sale');
}

// ---- Community-Tarife (Community S/M/L, eigener Reiter #communities) ----
{
  const CL = (o) => L({ workspaces: 3, membersPerWorkspace: 5, ai: false, customRoles: false, agents: 0, ...o });
  const COMM = [
    { id: 'Community S', name: 'Community S', group: 'community', priceCents: 1900, yearlyPriceCents: 19000, blurb: 'Eine Community.', features: [], aiIncludedCents: 0, contactSales: false, businessOnly: false, trialDays: 0, intervals: ['month', 'year'], quarterlyPriceCents: 0,
      limits: CL({ storageBytes: 10737418240, maxUploadBytes: 104857600, supportPriority: 'Normal', privateCommunityMembers: 100, privateCommunities: 1, communityModerators: 2, smsCodesPerMonth: 50, smsExtraCents: 20 }) },
    { id: 'Community M', name: 'Community M', group: 'community', priceCents: 4900, yearlyPriceCents: 49000, blurb: 'Bis zu drei.', features: [], aiIncludedCents: 0, contactSales: false, businessOnly: false, trialDays: 0, intervals: ['month', 'year'], quarterlyPriceCents: 0,
      limits: CL({ storageBytes: 53687091200, maxUploadBytes: 524288000, supportPriority: 'High', privateCommunityMembers: 500, privateCommunities: 3, communityModerators: null, smsCodesPerMonth: 150, smsExtraCents: 20 }) },
    { id: 'Community L', name: 'Community L', group: 'community', priceCents: 12900, yearlyPriceCents: 129000, blurb: 'Bis zu zehn.', features: [], aiIncludedCents: 0, contactSales: false, businessOnly: false, trialDays: 0, intervals: ['month', 'year'], quarterlyPriceCents: 0,
      limits: CL({ storageBytes: 214748364800, maxUploadBytes: 1073741824, supportPriority: 'Urgent', privateCommunityMembers: 2000, privateCommunities: 10, communityModerators: null, smsCodesPerMonth: 500, smsExtraCents: 20 }) },
  ];
  const ALL = [...PLANS.slice(0, 4), ...COMM, ...PLANS.slice(4)];
  const { X, P } = load('de');
  const sp = P.split(ALL);
  assert.deepEqual(json(sp.self.map((p) => p.id)), ['Free', 'Plus', 'Pro', 'Ultra'], 'Community-Tarife nicht bei den Einzelpersonen');
  assert.deepEqual(json(sp.community.map((p) => p.id)), ['Community S', 'Community M', 'Community L']);
  assert.deepEqual(json(sp.co.map((p) => p.id)), ['Business', 'Enterprise', 'Enterprise+']);
  assert.equal(P.hotCommunity(sp.community).id, 'Community M');
  assert.equal(P.savingNote(ALL), '2 Monate gratis', 'Ersparnis wie bisher (Community-Tarife zählen nicht mit)');
  const t = P.tableHtml({ kind: 'community', plans: sp.community, cycle: 'month', callCents: CALL, ctaOf: ctaOf(X) });
  assert.match(t, /Community-Tarife vergleichen/);
  assert.match(t, /<caption class="sr-only">Community-Tarife im Vergleich<\/caption>/);
  assert.match(t, /<span class="xp-vs__tag">Empfohlen<\/span>/, 'Community M ist hervorgehoben');
  assert.deepEqual(row(t, 'Private Communities'), ['1', '3', '10']);
  assert.deepEqual(row(t, 'Mitglieder je Community'), ['100', '500', '2.000']);
  assert.deepEqual(row(t, 'Moderatoren'), ['2', 'Unbegrenzt', 'Unbegrenzt']);
  assert.deepEqual(row(t, 'Push pro Kanal'), ['✓', '✓', '✓']);
  assert.deepEqual(row(t, 'Speicher'), ['10 GB', '50 GB', '200 GB']);
  const soon = '<span class="soon">Bald</span>';
  assert.deepEqual(row(t, 'Eigene Rollen und VIP-Kanäle'), ['✗', '✓', '✓']);
  assert.deepEqual(row(t, 'Beitrittsanfragen mit eigenen Fragen'), ['✗', '✓', '✓']);
  assert.deepEqual(row(t, 'Antworten, geplante Beiträge, Statistiken'), ['✗', soon, soon]);
  assert.deepEqual(row(t, 'Mitglieder-Export'), ['✗', '✗', soon]);
  assert.deepEqual(row(t, 'Anmeldung per Telefonnummer: SMS-Codes im Monat'), [soon + ' 50', soon + ' 150', soon + ' 500']);
  assert.deepEqual(row(t, 'Jede weitere SMS'), ['0,20 €', '0,20 €', '0,20 €']);
  assert.doesNotMatch(t, /KI-Guthaben|Arbeitsbereiche<\/th>/, 'keine KI- oder Arbeitsbereich-Zeilen');
  const tablesSelf = P.tableHtml({ kind: 'self', plans: sp.self, cycle: 'month', callCents: CALL, ctaOf: ctaOf(X) });
  assert.doesNotMatch(tablesSelf, /Community S/);
  // Karten auf /tarif: eigene Reihe, Link auf #communities
  assert.match(KIT, /row\("community", T\("Nur für deine Community", "Just for your community"\), comm\)/);
  assert.match(KIT, /community\(p\) \? "communities"/);
  // Katalog mit ?groups=community
  assert.match(PAGE, /\/billing\/plans\?groups=community/);
  const TARIF = fs.readFileSync(path.join(root, 'pages/tarif.js'), 'utf8');
  assert.equal((TARIF.match(/"\/billing\?groups=community"/g) || []).length, 2, '/tarif lädt und aktualisiert mit Community-Tarifen');
  assert.doesNotMatch(TARIF, /"\/billing"[,)]/, 'kein /billing ohne Community-Gruppe mehr');
  assert.match(HTML, /<div class="xp-vs__box" data-vs="community" aria-busy="true" hidden><\/div>/);
  // ohne Community-Tarife im Live-Katalog bleibt der Reiter verborgen
  assert.match(PAGE, /if \(commBtn\) commBtn\.hidden = !comm\.length;/);
  // Englisch
  const en = load('en');
  const te = en.P.tableHtml({ kind: 'community', plans: en.P.split(ALL).community, cycle: 'month', callCents: CALL, ctaOf: ctaOf(en.X) });
  assert.deepEqual(row(te, 'Members per community'), ['100', '500', '2,000']);
  assert.deepEqual(row(te, 'Custom roles and VIP channels'), ['✗', '✓', '✓']);
  const own = te.replace(/<p class="xp-vs__blurb">.*?<\/p>/g, '').replace(/<a [^>]*>.*?<\/a>/g, '');
  assert.doesNotMatch(own, /[äöüß]|Enthalten|Unbegrenzt|Bald/, 'keine deutschen Reste');
}

console.log('preise-vergleich ok');
