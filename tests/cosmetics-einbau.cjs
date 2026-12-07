// Profil-Designs auf xyntal.com/name und /meine-karte (public/card-cosmetics.js, xcard.js, u.js, meine-karte.js).
// Start: node tests/cosmetics-einbau.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
// SHOTS=/pfad legt Bildschirmfotos ab (Desktop 1440 und Handy 390 breit).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const shots = process.env.SHOTS;
const UID = '00000000-0000-0000-0000-000000000001';
const card = { handle: 'mia', name: 'Mia Berger', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt', 'TypeScript'], pitch: 'Ich baue ein Lern-Startup.',
  city: 'Berlin', mode: 'Hybrid', hours: 8, looking: 'Mitgründer:in', link: 'https://example.com', design: {},
  profile: { headline: 'Gründerin', about: 'Ich baue ein Lern-Startup für Azubis.', offer: 'Erfahrung mit Vertrieb', seek: 'Ein Team' } };
const LOOK = { font: 'serif', frame: 'noir.dornenrose.rahmen', deco: 'code.deko.orbit', theme: 'theme.aurora', frames: { nameplate: 'code.rahmen.gold-filigran' } };
const ENGINE = /\/(cosmetics|cosmetics-code)\.(js|css|json)(\?|$)|\/card-cosmetics\.css/;

async function open(browser, width, look) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, locale: 'de-DE' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* egal */ } });
  const pg = await ctx.newPage();
  const errors = [], engine = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  pg.on('request', (r) => { if (ENGINE.test(r.url())) engine.push(r.url()); });
  await ctx.route('https://db.xyntal.de/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route('https://api.xyntal.de/**', (r) => r.abort());
  await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(card), headers: { 'access-control-allow-origin': '*' } }));
  await pg.route('**/rest/v1/rpc/get_card_look', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(look), headers: { 'access-control-allow-origin': '*' } }));
  return { ctx, pg, errors, engine };
}
// Abgebrochene Anfragen an die App-API sind kein Fehler der Seite
const real = (errors) => errors.filter((e) => !/ERR_FAILED|ERR_ABORTED|Failed to load resource/.test(e));

(async () => {
  const browser = await chromium.launch();

  // ---------- 1. xyntal.com/name mit Designs ----------
  for (const width of [1440, 390]) {
    const { ctx, pg, errors, engine } = await open(browser, width, LOOK);
    await pg.goto(`${base}/mia`);
    await pg.waitForSelector('.pf .my-card .cx-frame[data-cx-id="noir.dornenrose.rahmen"]');
    await pg.waitForSelector('.cx-deco[data-cx-id="code.deko.orbit"] svg');
    const s = await pg.evaluate(() => {
      const c = document.querySelector('.pf .my-card');
      const av = c.querySelector('.mc-avatar'), deco = c.querySelector('.cx-deco');
      return {
        page: document.querySelector('.pf').dataset.cx, head: document.querySelector('.pf-head').dataset.cx,
        theme: c.dataset.cxTheme, accent: c.style.getPropertyValue('--cx-accent').trim(),
        decoSibling: deco.parentElement === av.parentElement, decoW: deco.getBoundingClientRect().width, avW: av.getBoundingClientRect().width,
        plateFrame: !!c.querySelector('.mc-id > .cx-frame[data-cx-id="code.rahmen.gold-filigran"]'),
        hidden: [...document.querySelectorAll('.cx-frame, .cx-deco')].every((n) => n.getAttribute('aria-hidden') === 'true' && getComputedStyle(n).pointerEvents === 'none'),
        frames: document.querySelectorAll('.cx-frame').length, effects: document.querySelectorAll('.cx-effect').length,
        font: document.querySelector('[data-profile]').dataset.lookFont,
      };
    });
    assert.equal(s.page, 'publicPage', 'Seite = publicPage');
    assert.equal(s.head, 'profile', 'Profil-Kopf = profile');
    assert.equal(s.theme, 'theme.aurora', 'Farbthema auf der Karte');
    assert.equal(s.accent, '#B44CFF');
    assert.ok(s.decoSibling, 'Deko liegt neben dem Avatar (überlebt das Profilbild)');
    assert.ok(Math.abs(s.decoW - s.avW * 1.57) < 2, `Deko 1,57 × Avatar (${s.decoW} / ${s.avW})`);
    assert.ok(s.plateFrame, 'Rahmen um die Namensleiste');
    assert.ok(s.hidden, 'Ebenen aria-hidden und ohne Zeiger');
    assert.equal(s.frames, 2, 'nur Karte und Namensleiste gerahmt (Seite und Profil-Kopf ohne eigenen Rahmen)');
    assert.equal(s.effects, 0, 'ohne Effekt im look kein Effekt');
    assert.equal(s.font, 'serif', 'bisheriges Aussehen (card-look.js) bleibt');
    // Inhalt bleibt bedienbar: an den Knöpfen und Links liegt keine Ebene darüber
    for (const sel of ['.pf .my-card .mc-link', '.pf .my-card .mc-name', '[data-copy-link]']) {
      const hit = await pg.evaluate((q) => { const el = document.querySelector(q); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!at && (at === el || el.contains(at)); }, sel);
      assert.ok(hit, `${sel} liegt oben`);
    }
    await pg.click('[data-copy-link]');
    await pg.waitForFunction(() => document.querySelector('[data-copy-status]').textContent.trim() !== '');
    await pg.click('.pf .my-card .mc-link', { trial: true });
    if (shots) {
      await pg.evaluate(() => window.scrollTo(0, 0));
      await pg.waitForTimeout(1600);
      await pg.screenshot({ path: `${shots}/u-${width}.png`, fullPage: width === 390 });
      await pg.locator('.pf .my-card').screenshot({ path: `${shots}/karte-${width}.png` });
    }
    // Neurendern (Sprachwechsel): alte Ebenen weg, neue da, nichts doppelt
    await pg.evaluate(() => document.dispatchEvent(new Event('xyntal:lang')));
    await pg.waitForFunction(() => document.querySelectorAll('.cx-frame').length === 2 && document.querySelectorAll('.cx-deco').length === 1);
    assert.deepEqual(real(errors), [], 'keine Konsolenfehler');
    assert.ok(engine.some((u) => /\/cosmetics\.js/.test(u)), 'Engine geladen');
    await ctx.close();
  }

  // ---------- 2. Effekt: einmal beim Öffnen, nur auf der Karte ----------
  {
    const { ctx, pg, errors } = await open(browser, 1440, { effect: 'noir.dornenrose.effekt', banner: 'code.banner.aurora', plate: 'noir.dornenrose.schild' });
    await pg.goto(`${base}/mia`);
    await pg.waitForSelector('.pf .my-card > .cx-effect.is-live');
    assert.equal(await pg.locator('.cx-effect').count(), 1, 'Effekt nur einmal (Karte)');
    assert.equal(await pg.locator('.pf .my-card .mc-cover > .cx-banner').count(), 1, 'Banner in der Banner-Fläche');
    assert.equal(await pg.locator('.pf .my-card .mc-id > .cx-plate').count(), 1, 'Namensschild hinter dem Namen');
    await pg.evaluate(() => document.dispatchEvent(new Event('xyntal:lang')));
    await pg.waitForFunction(() => document.querySelectorAll('.cx-effect').length === 1 && document.querySelector('.cx-effect').classList.contains('is-static'));
    if (shots) await pg.locator('.pf .my-card').screenshot({ path: `${shots}/karte-effekt-banner-schild.png` });
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }

  // ---------- 3. Ohne Designs: Engine wird gar nicht geladen ----------
  for (const look of [{ font: 'serif' }, null, { deco: 'none', frames: {} }]) {
    const { ctx, pg, errors, engine } = await open(browser, 1440, look);
    await pg.goto(`${base}/mia`);
    await pg.waitForSelector('.pf .my-card[data-cx="card"]');
    await pg.waitForTimeout(500);
    assert.deepEqual(engine, [], `keine Engine-Dateien bei ${JSON.stringify(look)}`);
    assert.equal(await pg.evaluate(() => typeof window.XyntalCosmetics), 'undefined');
    assert.equal(await pg.locator('[class*="cx-"]').count(), 0, 'keine cx-Ebenen oder -Klassen');
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }

  // ---------- 4. /meine-karte: eigene Karte, nur mit Gestaltungspaket ----------
  for (const allowed of [true, false]) {
    const stub = `window.supabase = { createClient: () => ({
      auth: { getSession: async () => ({ data: { session: { user: { id: '${UID}', email: 'mia@example.com', email_confirmed_at: '2026-01-01' } } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' } }) } },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
      rpc: async (name) => { const r = await fetch('/__rpc/' + name, { method: 'POST' }); return { data: await r.json(), error: null }; },
      storage: { from: () => ({}) },
    }) };`;
    const { ctx, pg, errors, engine } = await open(browser, 1440, null);
    await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
    await pg.route('**/__rpc/*', (r) => {
      const name = new URL(r.request().url()).pathname.split('/').pop();
      const body = name === 'get_my_card' ? { ...card, is_public: true } : name === 'get_my_profile' ? [{ id: UID, name: 'Mia' }]
        : name === 'get_my_card_look' ? { look: LOOK, allowed, pack: allowed } : null;
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    });
    await pg.goto(`${base}/meine-karte`);
    await pg.waitForSelector('[data-mk-app]:not([hidden])');
    if (allowed) {
      await pg.waitForSelector('[data-my-card] .cx-frame[data-cx-id="noir.dornenrose.rahmen"]');
      await pg.waitForSelector('[data-my-card] .cx-deco[data-cx-id="code.deko.orbit"]');
      // Der Editor schreibt das Avatar-Innere neu (Name tippen): die Deko bleibt
      await pg.fill('#bf-name', 'Nora');
      await pg.waitForTimeout(300);
      assert.equal(await pg.locator('[data-my-card] .cx-deco').count(), 1, 'Deko überlebt das Neuzeichnen');
      if (shots) await pg.locator('[data-my-card]').screenshot({ path: `${shots}/meine-karte.png` });
    } else {
      await pg.waitForTimeout(600);
      assert.deepEqual(engine, [], 'ohne Paket keine Engine');
    }
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }

  await browser.close();
  console.log('cosmetics-einbau: ok');
})().catch((e) => { console.error(e); process.exit(1); });
