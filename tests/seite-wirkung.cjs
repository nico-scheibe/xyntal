// Profilseite mit Wirkung: Abschnitte Mein Vorhaben (venture), Belegt in Xyntal (proof), Fortschritt (updates) und
// Anfrage mit Absicht (ask) in profile-kit.js / u.js – Daten vom App-Server (GET /public/page/:handle, nachgebaut),
// Bewerben ohne Konto führt zur Anmeldung, Anliegen zählen als Ziel (track_card_goal), ohne App-Daten verschwinden
// die Abschnitte. Migration: 20270113120000_seite_wirkung.sql (SQL-Test: tests/seite_wirkung.sql).
// Start: node tests/seite-wirkung.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;

const kitPage = { v: 2, theme: { preset: 'xyntal' }, css: '', sections: [
  { id: 'vorh0001', type: 'venture', variant: 'cards', props: { title: 'Mach mit', text: 'Wir bauen Kassenbuch.', apply: true } },
  { id: 'bele0001', type: 'proof', variant: 'cards', props: { title: '', reviews: true, projects: true } },
  { id: 'upda0001', type: 'updates', variant: 'list', props: { title: '', mail: true } },
  { id: 'frag0001', type: 'ask', variant: 'cards', props: { title: 'Worum geht es?', join: true, hire: false, invest: true, feedback: false, coffee: false } },
] };
const card = { handle: 'nico', name: 'Nico Beispiel', role: 'Entwicklung', level: 'Profi', skills: ['Qt'], pitch: 'Ich baue Dinge', links: [], design: {},
  is_verified: false, is_premium: false, member_since: '2026-12', profile: { headline: 'Gründer', about: '', offer: '', seek: '' } };
const data = {
  openings: [{ id: 'op-1', title: 'Backend-Entwicklung', summary: 'Du baust die API.', roleCategory: 'engineering', seniority: 'mid', commitment: 'parttime',
    workMode: 'remote', hoursMin: 5, hoursMax: 10, skills: ['Node', 'SQL'], project: 'Kassenbuch App', workspace: 'Kassenbuch' }],
  proof: { teams: 2, people: 5, milestones: 7, tasks: 0, reviews: { count: 3, average: 4.7, workAgain: 2, workAgainOf: 3 } },
  projects: [{ name: 'Kassenbuch App', description: 'Buchhaltung für Vereine', stage: 'Building', milestones: 4 }],
  updates: [{ title: 'Beta live', project: 'Kassenbuch App', at: '2026-12-01T10:00:00.000Z' }],
};

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const setup = async (pageData) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
    await ctx.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* ohne Speicher */ } });
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    const goals = [];
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: kitPage }) }));
    await pg.route('**/rest/v1/rpc/track_card_goal', (r) => { goals.push(JSON.parse(r.request().postData() || '{}')); r.fulfill({ contentType: 'application/json', body: 'null' }); });
    await pg.route('**/public/page/**', (r) => (pageData
      ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: pageData }) })
      : r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":{"code":"NOT_FOUND"}}' })));
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector('.xp-page .xp-s-venture', { state: 'attached' });
    return { ctx, pg, goals };
  };

  // ---- 1. Besucher ohne Konto: Daten aus der App ----
  {
    const { ctx, pg, goals } = await setup(data);
    await pg.waitForSelector('.xp-role');
    const text = await pg.locator('.xp-page').innerText();
    assert.match(text, /Backend-Entwicklung/);
    assert.match(text, /Kassenbuch App · Teilzeit · Remote · 5–10 h\/Woche/);
    assert.equal(await pg.locator('.xp-role .xp-chips li').count(), 2, 'Skills der Rolle');
    // Belegt: nur Zahlen größer null, Bewertungen, Siegel, veröffentlichte Projekte
    assert.equal(await pg.locator('.xp-proof li').count(), 3, 'Aufgaben (0) fehlen');
    assert.match(text, /Von Xyntal belegt/i);
    assert.match(text, /★ 4,7/);
    assert.match(text, /2\/3/);
    assert.match(text, /Buchhaltung für Vereine/);
    // Fortschritt
    assert.equal(await pg.locator('.xp-updates li').count(), 1);
    assert.match(await pg.locator('.xp-updates').innerText(), /Beta live/);
    // Anfrage mit Absicht: nur eingeschaltete Anliegen; Klick zählt als Ziel
    assert.deepEqual(await pg.locator('.xp-ask-opt b').allInnerTexts(), ['Mitmachen', 'Investieren']);
    await pg.locator('.xp-ask-opt').first().evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
    await pg.locator('.xp-ask-opt').first().click();
    await pg.waitForTimeout(200);
    assert.deepEqual(goals, [{ p_handle: 'nico', p_goal: 'request' }], 'Anfrage als Ziel gezählt');
    // Bewerben: Formular an der Rolle, ohne Konto zur Anmeldung mit Rückweg
    await pg.click('[data-xp-apply="op-1"]');
    await pg.waitForSelector('.xp-apply-form textarea');
    await pg.fill('.xp-apply-form textarea', 'Ich kenne Node gut.');
    await Promise.all([pg.waitForURL(/\/login\?next=nico$/), pg.click('.xp-apply-form button')]);
    await ctx.close();
  }

  // ---- 2. Ohne App-Daten (kein App-Konto oder Server nicht erreichbar): Abschnitte verschwinden, Anfrage bleibt ----
  {
    const { ctx, pg } = await setup(null);
    await pg.waitForFunction(() => document.querySelector('.xp-s-venture').hidden);
    assert.equal(await pg.locator('.xp-s-proof').evaluate((e) => e.hidden), true);
    assert.equal(await pg.locator('.xp-s-updates').evaluate((e) => e.hidden), true);
    assert.equal(await pg.locator('.xp-s-ask').isVisible(), true);
    await ctx.close();
  }

  // ---- 3. Handy: nichts läuft seitlich über ----
  {
    const { ctx, pg } = await setup(data);
    await pg.setViewportSize({ width: 375, height: 800 });
    await pg.waitForSelector('.xp-role');
    const over = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(over <= 1, 'Handy: kein seitliches Scrollen, Überstand ' + over);
    await ctx.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'Fehler in der Seite: ' + errors.join(' | '));
  console.log('seite-wirkung: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
