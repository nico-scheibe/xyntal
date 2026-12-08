// Profil-Designs in der Mitgliederliste (public/pages/mitglieder.js, card-cosmetics.js): get_member_cards liefert look
// nur mit Gestaltungspaket und nur deco, plate, still (Migration 20270102120000_cosmetics_aussehen.sql). Die Liste zeigt
// sie statisch: keine Effekte, keine laufenden Animationen; ohne Designs lädt die Engine gar nicht.
// Start: node tests/cosmetics-mitglieder.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
// SHOTS=/pfad legt ein Bildschirmfoto der Liste ab.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const shots = process.env.SHOTS;
const ENGINE = /\/(cosmetics|cosmetics-code)\.(js|css|json)(\?|$)|\/card-cosmetics\.css/;
const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const card = (n, extra) => ({ user_id: id(n), handle: `mitglied${n}`, name: `Mitglied ${n}`, role: 'Entwicklung', level: 'Profi', skills: ['Qt'], hours: 8,
  mode: 'Remote', city: 'Berlin', looking: '', pitch: 'Baut etwas.', link: '', design: {}, is_verified: false, is_admin: false, is_beta_tester: false,
  is_creator: false, is_premium: false, banner_path: null, avatar_path: null, ...extra });

// Supabase-Stub: keine Sitzung, Profile leer, RPCs aus /__rpc/<name>
const stub = `window.supabase = { createClient: () => {
  const chain = { select: () => chain, neq: () => chain, order: () => chain, eq: () => chain, in: () => chain,
    maybeSingle: async () => ({ data: null, error: null }), then: (ok, no) => Promise.resolve({ data: [], error: null }).then(ok, no) };
  return {
    auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' } }) } },
    from: () => chain,
    rpc: (name) => fetch('/__rpc/' + name, { method: 'POST' }).then((r) => r.json()).then((data) => ({ data, error: null })),
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
  };
} };`;

async function open(browser, list, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1440, height: 1000 }, locale: 'de-DE', reducedMotion: opts.reducedMotion || 'no-preference' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* egal */ } });
  await ctx.route('https://db.xyntal.de/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route('https://api.xyntal.de/**', (r) => r.abort());
  const pg = await ctx.newPage();
  const errors = [], engine = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  pg.on('request', (r) => { if (ENGINE.test(r.url())) engine.push(r.url()); });
  await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await pg.route('**/__rpc/*', (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop();
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(name === 'get_member_cards' ? list : name === 'get_member_cards_extras' ? {} : null) });
  });
  await pg.goto(`${base}/mitglieder`);
  await pg.waitForSelector('#grid .member-xcard');
  return { ctx, pg, errors, engine };
}
const real = (errors) => errors.filter((e) => !/ERR_FAILED|ERR_ABORTED|Failed to load resource/.test(e));
const runningCx = (pg) => pg.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.target?.closest?.('[class*="cx-"]')).map((a) => a.animationName || 'x'));

(async () => {
  const browser = await chromium.launch();

  // ---------- 1. Karten mit Designs: Deko und Namensschild, statisch ----------
  // Karte 2 liefert (wie von einer alten Fassung) auch Effekt, Rahmen und Thema: die Liste zeigt sie trotzdem nicht.
  const list = [
    card(1, { look: { deco: 'noir.dornenrose.deko', plate: 'noir.dornenrose.schild' } }),
    card(2, { look: { deco: 'code.deko.orbit', effect: 'noir.mondsichel.effekt', frame: 'noir.x-siegel.rahmen', theme: 'theme.aurora', banner: 'code.banner.glut', frames: { card: 'code.rahmen.glut' } } }),
    card(3),
    card(4, { look: { still: true, plate: 'noir.mondsichel.schild' } }),
  ];
  for (const width of [1440, 390]) {
    const { ctx, pg, errors, engine } = await open(browser, list, { width });
    await pg.waitForSelector('.cx-deco[data-cx-id="noir.dornenrose.deko"]');
    await pg.waitForSelector('.cx-deco[data-cx-id="code.deko.orbit"]');
    await pg.waitForSelector('.mc-id > .cx-plate[data-cx-id="noir.mondsichel.schild"]');
    await pg.hover('.member-xcard:nth-child(1) .mc-id');
    await pg.waitForTimeout(400);
    const s = await pg.evaluate(() => {
      const hosts = [...document.querySelectorAll('#grid .member-xcard')];
      const one = (h) => ({
        name: h.querySelector('.mc-name').textContent.trim(),
        deco: h.querySelector('.cx-deco')?.dataset.cxId || null, plate: h.querySelector('.cx-plate')?.dataset.cxId || null,
        still: h.querySelector('[data-cx="card"]').classList.contains('cx-still'),
      });
      return {
        cards: hosts.map(one),
        other: document.querySelectorAll('.cx-effect, .cx-banner, [data-cx-theme]').length,
        frames: [...document.querySelectorAll('#grid .my-card > .cx-frame')].map((n) => n.dataset.cxId),
        breathe: document.querySelectorAll('.cx-breathe').length,
        hidden: [...document.querySelectorAll('.cx-deco, .cx-plate')].every((n) => n.getAttribute('aria-hidden') === 'true' && getComputedStyle(n).pointerEvents === 'none'),
        plateMoved: getComputedStyle(document.querySelector('.cx-plate-art')).transform,
      };
    });
    assert.deepEqual(s.cards, [
      { name: 'Mitglied 1', deco: 'noir.dornenrose.deko', plate: 'noir.dornenrose.schild', still: true },
      { name: 'Mitglied 2', deco: 'code.deko.orbit', plate: null, still: true },
      { name: 'Mitglied 3', deco: null, plate: null, still: false },
      { name: 'Mitglied 4', deco: null, plate: 'noir.mondsichel.schild', still: true },
    ]);
    assert.equal(s.other, 0, 'keine Effekte, Banner oder Themen in der Liste');
    // nico 08.12.: Rahmen (außen um die Karte) gehört zum Paket und zeigt sich auch in der Liste
    assert.deepEqual(s.frames, ['code.rahmen.glut'], 'Kartenrahmen in der Liste');
    assert.equal(s.breathe, 0, 'Deko atmet nicht');
    assert.ok(s.hidden, 'Ebenen aria-hidden und ohne Zeiger');
    assert.ok(s.plateMoved === 'none', `Namensschild bewegt sich beim Hover nicht (${s.plateMoved})`);
    assert.deepEqual(await runningCx(pg), [], 'keine laufenden Animationen');
    // Karte bleibt bedienbar: Klick auf den Namen öffnet das Profil (keine Ebene darüber)
    const hit = await pg.evaluate(() => { const el = document.querySelector('.member-xcard .mc-name'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!at && (at === el || el.contains(at)); });
    assert.ok(hit, 'Name liegt oben');
    assert.ok(engine.some((u) => /\/cosmetics\.js/.test(u)), 'Engine geladen');
    if (shots) {
      await pg.evaluate(() => window.scrollTo(0, 0));
      await pg.locator('#grid').screenshot({ path: `${shots}/mitglieder-${width}.png` });
    }

    // Suche baut neu auf: Designs bleiben an der richtigen Karte, nichts doppelt
    await pg.fill('#members-q', 'Mitglied 4');
    await pg.waitForFunction(() => document.querySelectorAll('#grid .member-xcard').length === 1);
    await pg.waitForSelector('#grid .cx-plate[data-cx-id="noir.mondsichel.schild"]');
    assert.equal(await pg.locator('#grid .cx-deco, #grid .cx-plate').count(), 1);
    await pg.fill('#members-q', '');
    await pg.waitForFunction(() => document.querySelectorAll('#grid .cx-deco').length === 2 && document.querySelectorAll('#grid .cx-plate').length === 2);
    assert.deepEqual(real(errors), [], 'keine Konsolenfehler');
    await ctx.close();
  }

  // ---------- 2. Ohne Designs (oder nur still / Unbekanntes): Engine lädt nicht ----------
  const plain = [card(1), card(2, { look: { still: true } }), card(3, { look: { effect: 'noir.mondsichel.effekt', theme: 'theme.aurora' } }), card(4, { look: null })];
  {
    const { ctx, pg, errors, engine } = await open(browser, plain);
    await pg.waitForTimeout(600);
    assert.equal(await pg.locator('#grid .member-xcard').count(), 4);
    assert.deepEqual(engine, [], 'keine Engine-Dateien');
    assert.equal(await pg.evaluate(() => typeof window.XyntalCosmetics), 'undefined');
    assert.equal(await pg.locator('[class*="cx-"]').count(), 0, 'keine cx-Ebenen oder -Klassen');
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }

  await browser.close();
  console.log('cosmetics-mitglieder: ok');
})().catch((e) => { console.error(e); process.exit(1); });
