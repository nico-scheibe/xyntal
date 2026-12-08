// Aussehen im Profil (/profil#aussehen, public/look-editor.js): Fertige Looks, Aufbau der Seite, Ebene über der Seite.
// Look übernehmen und Rückgängig, ohne Gestaltungspaket gesperrt, Tastatur in den radiogroups, Speichern schickt
// layout/overlay und die Design-Plätze des Looks mit (und meldet den Stand an die Profil-Designs).
// Start: node tests/aussehen-looks.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
// SHOTS=/pfad legt Bildschirmfotos ab (Desktop 1440 und Handy 390 breit).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const shots = process.env.SHOTS;
const UID = '00000000-0000-0000-0000-000000000001';
const OLD = { font: 'serif', fx: 'glow', avatar: 'rounded', cursor: 'dot', music: `${UID}/11111111-2222-3333-4444-555555555555.mp3`, music_own: true, music_title: 'Mein Track',
  wl: true, wl_text: 'Sei dabei', theme: 'theme.aurora', frame: 'code.rahmen.aurora-glow', deco: 'code.deko.aurora-ring', plate: 'noir.x-siegel.schild', frames: { nameplate: 'code.rahmen.gold-filigran' } };
const DESIGN = ['deco', 'frame', 'plate', 'effect', 'bubble', 'banner', 'theme', 'frames', 'still'];
const FREE = { layout: ['standard'], overlay: ['none'], font: ['sans', 'serif'], fx: ['none'], avatar: ['circle', 'rounded', 'square'], cursor: ['default'] };
const stub = `(() => {
  const res = (v) => ({ data: v, error: null });
  const chain = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? (ok) => ok(res(null)) : chain(), apply: () => chain() });
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => res({ session: { user: { id: '${UID}', email: 'mia@example.com', email_confirmed_at: '2026-01-01' } } }),
      getUser: async () => res({ user: { id: '${UID}', email: 'mia@example.com' } }),
      onAuthStateChange: () => res({ subscription: { unsubscribe() {} } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => res({ currentLevel: 'aal1', nextLevel: 'aal1' }), listFactors: async () => res({ all: [], totp: [] }) } },
    from: () => chain(), channel: () => chain(), removeChannel: () => {}, storage: { from: () => chain() }, functions: chain(),
    rpc: async (name, args) => { const r = await fetch('/__rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) }); const j = await r.json(); return r.ok ? { data: j, error: null } : { data: null, error: j, status: r.status }; },
  }) };
})();`;

// Datenbank im Kleinen: ohne Paket fallen Paket-Werte (auch layout/overlay) und neue Designs weg
function db(opts) {
  const s = { look: { ...OLD, ...(opts.look || {}) }, allowed: !!opts.allowed, saves: [] };
  s.state = () => ({ look: s.look, allowed: s.allowed, pack: s.allowed, options: {} });
  s.handle = (name, args) => {
    if (name === 'get_my_profile') return [200, [{ id: UID, name: 'Mia Berger', headline: 'Gründerin', is_premium: false, is_admin: false }]];
    if (name === 'get_my_card') return [200, { handle: 'mia', name: 'Mia Berger', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt'], pitch: 'Ich baue ein Lern-Startup.', design: {}, is_public: true }];
    if (name === 'get_my_card_look') return [200, s.state()];
    if (name === 'get_my_card_waitlist') return [200, { entries: [], pending: 0, limit: 1000 }];
    if (name === 'save_my_card_look') {
      s.saves.push(args.p_look);
      const clean = {};
      for (const [k, v] of Object.entries(args.p_look)) {
        if (FREE[k] && !s.allowed && !FREE[k].includes(v)) continue;
        if (DESIGN.includes(k) && k !== 'still' && !s.allowed) { if (s.look[k] !== undefined) clean[k] = s.look[k]; continue; }
        clean[k] = v;
      }
      s.look = clean;
      return [200, s.state()];
    }
    return [200, null];
  };
  return s;
}

async function open(browser, opts) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1440, height: 960 }, deviceScaleFactor: 1, locale: 'de-DE' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* egal */ } });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED/.test(m.text())) errors.push(m.text()); });
  await ctx.route('https://db.xyntal.de/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route('https://api.xyntal.de/**', (r) => r.abort());
  await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  const s = db(opts);
  await pg.route('**/__rpc/*', async (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop();
    const [status, body] = s.handle(name, JSON.parse(r.request().postData() || '{}'));
    await r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await pg.goto(`${base}/profil#aussehen`);
  await pg.waitForSelector('[data-look-pick]', { state: 'visible', timeout: 15000 });
  await pg.evaluate(() => document.getElementById('aussehen').scrollIntoView());
  return { ctx, pg, errors, s };
}
const sel = (pg, key) => pg.locator(`#aussehen select[data-key="${key}"]`).inputValue();
const checked = (pg, group) => pg.locator(`[data-look-group="${group}"] [aria-checked="true"]`).getAttribute('data-look-choice');
const status = (pg) => pg.locator('[data-look-status]').innerText();
const shot = async (pg, name) => { if (shots) await pg.locator('#aussehen').screenshot({ path: `${shots}/${name}.png` }); };

(async () => {
  const browser = await chromium.launch();

  // ---------- 1. Mit Gestaltungspaket: Reihenfolge, Look übernehmen, Rückgängig, Tastatur, Speichern ----------
  {
    const { ctx, pg, errors, s } = await open(browser, { allowed: true });
    assert.equal(await pg.locator('#aussehen > .hint').first().innerText(), 'Fertige Looks, Aufbau, Schrift, Effekte und Ebenen für xyntal.com/name. Dazu eigene Musik und eine Warteliste.');
    const order = await pg.evaluate(() => [...document.querySelector('[data-look-form]').children].map((n) => n.matches('.lk-grid') ? 'Felder' : (n.querySelector('legend') || n).textContent.trim().slice(0, 30)));
    assert.deepEqual(order.slice(-6), ['Fertige Looks', 'Aufbau der Seite', 'Ebene über der Seite', 'Felder', 'Eigene Musik', 'Warteliste'], `Reihenfolge: ${order}`);
    assert.equal(await pg.locator('[data-look-pick]').count(), 3);
    assert.equal(await pg.locator('[data-look-group="layout"] [role=radio]').count(), 5);
    assert.equal(await pg.locator('[data-look-group="overlay"] [role=radio]').count(), 7);
    assert.equal(await pg.locator('#aussehen [aria-disabled="true"]').count(), 0, 'mit Paket nichts gesperrt');
    assert.equal(await pg.locator('[data-look-group="layout"]').getAttribute('aria-labelledby'), 'lk-layout-head');
    assert.equal(await pg.locator('#lk-layout-head').innerText(), 'Aufbau der Seite');
    assert.equal(await pg.locator('.lk-art[aria-hidden="true"]').count(), 15, 'Vorschauen aria-hidden');
    assert.equal(await pg.locator('[data-look-pick="nordlicht"]').getAttribute('aria-label'), 'Look Nordlicht-Abend übernehmen');
    assert.equal(await checked(pg, 'layout'), 'standard');
    assert.equal(await checked(pg, 'overlay'), 'none');
    assert.equal(await pg.locator('.lk-tile-state.is-on').count(), 0, 'kein Look aktiv');
    // Unbewegt: keine Animation in den Vorschauen
    assert.equal(await pg.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.('.lk-art')).length), 0);
    await shot(pg, '1-aussehen-1440');

    // Look übernehmen
    await pg.click('[data-look-pick="nordlicht"]');
    assert.equal(await sel(pg, 'font'), 'sans');
    assert.equal(await sel(pg, 'fx'), 'shimmer');
    assert.equal(await sel(pg, 'avatar'), 'circle');
    assert.equal(await sel(pg, 'cursor'), 'dot', 'Mauszeiger bleibt');
    assert.equal(await checked(pg, 'layout'), 'standard');
    assert.equal(await checked(pg, 'overlay'), 'stardust');
    assert.match(await status(pg), /^Look „Nordlicht-Abend“ übernommen\. Deine Rahmen und Dekos werden dabei ersetzt\. Noch nicht gespeichert\.\s*Rückgängig$/);
    assert.equal(s.saves.length, 0, 'nichts gespeichert');
    await shot(pg, '2-look-uebernommen');

    // Rückgängig
    await pg.click('[data-look-undo]');
    assert.equal(await sel(pg, 'font'), 'serif');
    assert.equal(await sel(pg, 'fx'), 'glow');
    assert.equal(await sel(pg, 'avatar'), 'rounded');
    assert.equal(await checked(pg, 'overlay'), 'none');
    assert.equal(await status(pg), 'Rückgängig gemacht.');

    // Tastatur: ein Tab-Halt je Gruppe, Pfeile wählen, Pos1/Ende, Leertaste
    const layout = pg.locator('[data-look-group="layout"] [role=radio]');
    assert.deepEqual(await layout.evaluateAll((rs) => rs.map((r) => r.tabIndex)), [0, -1, -1, -1, -1]);
    await layout.first().focus();
    await pg.keyboard.press('ArrowRight');
    assert.equal(await checked(pg, 'layout'), 'karte');
    assert.equal(await pg.evaluate(() => document.activeElement.dataset.lookChoice), 'karte');
    assert.deepEqual(await layout.evaluateAll((rs) => rs.map((r) => r.tabIndex)), [-1, 0, -1, -1, -1]);
    await pg.keyboard.press('End');
    assert.equal(await checked(pg, 'layout'), 'buehne');
    await pg.keyboard.press('ArrowDown');
    assert.equal(await checked(pg, 'layout'), 'standard', 'Pfeil am Ende springt an den Anfang');
    await pg.keyboard.press('ArrowLeft');
    assert.equal(await checked(pg, 'layout'), 'buehne');
    await pg.keyboard.press('Home');
    assert.equal(await checked(pg, 'layout'), 'standard');
    await pg.locator('[data-look-group="overlay"] [data-look-choice="rain"]').focus();
    await pg.keyboard.press('Space');
    assert.equal(await checked(pg, 'overlay'), 'rain', 'Leertaste wählt');
    const ring = await pg.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    assert.notEqual(ring, 'none', 'Fokus-Ring sichtbar');

    // Look Neon-Nacht übernehmen und speichern: layout/overlay und Design-Plätze gehen mit, der Rest bleibt
    await pg.evaluate(() => { window.__seen = []; document.addEventListener('xyntal:look-saved', (e) => window.__seen.push({ source: e.detail.source, theme: e.detail.state.look.theme })); });
    await pg.click('[data-look-pick="neon"]');
    await pg.click('[data-look-save]');
    await pg.waitForFunction(() => document.querySelector('[data-look-status]').textContent === 'Aussehen gespeichert.');
    const sent = s.saves.at(-1);
    assert.equal(sent.layout, 'standard');
    assert.equal(sent.overlay, 'scanlines');
    assert.equal(sent.font, 'mono');
    assert.equal(sent.fx, 'glow');
    assert.equal(sent.avatar, 'square');
    assert.equal(sent.cursor, 'dot', 'Mauszeiger bleibt');
    assert.equal(sent.theme, 'theme.neon-city');
    assert.equal(sent.frame, 'code.rahmen.neon-city');
    assert.equal(sent.effect, 'code.effekt.neon-city');
    assert.equal(sent.deco, 'code.deko.cyber-halo');
    assert.equal(sent.banner, 'code.banner.neon-city');
    assert.equal(sent.plate, OLD.plate, 'Namensschild bleibt');
    assert.deepEqual(sent.frames, OLD.frames, 'Rahmen je Bereich bleiben');
    assert.equal(sent.music, OLD.music, 'Musik bleibt');
    assert.equal(sent.wl, true, 'Warteliste bleibt');
    assert.deepEqual(await pg.evaluate(() => window.__seen), [{ source: 'look', theme: 'theme.neon-city' }], 'Profil-Designs bekommen den neuen Stand');
    assert.equal(await pg.locator('[data-look-pick="neon"] .lk-tile-state.is-on').innerText(), '✓ Aktiv');
    assert.equal(await pg.locator('.lk-tile-state.is-on').count(), 1);
    assert.equal(await checked(pg, 'overlay'), 'scanlines', 'nach dem Speichern bleibt die Wahl');

    // Klar & seriös: Visitenkarte, Schiefer-Paket
    await pg.click('[data-look-pick="klar"]');
    assert.equal(await checked(pg, 'layout'), 'karte');
    assert.equal(await checked(pg, 'overlay'), 'none');
    assert.equal(await sel(pg, 'font'), 'rounded');
    assert.equal(await sel(pg, 'fx'), 'none');
    await pg.click('[data-look-save]');
    await pg.waitForFunction(() => document.querySelector('[data-look-status]').textContent === 'Aussehen gespeichert.');
    assert.equal(s.saves.at(-1).theme, 'theme.schiefer');
    assert.equal(s.saves.at(-1).frame, 'code.rahmen.schiefer');
    assert.equal(s.saves.at(-1).layout, 'karte');
    assert.equal(await pg.locator('[data-look-pick="klar"] .lk-tile-state.is-on').count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // ---------- 2. Ohne Gestaltungspaket: sichtbar, gesperrt, Paket-Meldung ----------
  {
    const { ctx, pg, errors, s } = await open(browser, { allowed: false, width: 375, look: { fx: 'none', cursor: 'default', music: undefined, music_own: undefined, music_title: undefined } });
    assert.equal(await pg.locator('[data-look-pick][aria-disabled="true"]').count(), 3);
    assert.equal(await pg.locator('[data-look-group="layout"] [aria-disabled="true"]').count(), 4);
    assert.equal(await pg.locator('[data-look-group="overlay"] [aria-disabled="true"]').count(), 6);
    assert.equal(await pg.locator('[data-look-choice="standard"]').getAttribute('aria-disabled'), null, 'Standard frei');
    assert.equal(await pg.locator('[data-look-choice="none"]').getAttribute('aria-disabled'), null, 'Ohne frei');
    assert.equal(await pg.locator('.lk-tile-state.is-lock').first().innerText(), 'Im Gestaltungspaket');
    // Handy: drei Kacheln je Zeile, Ziele mindestens 44 px
    const tiles = await pg.locator('[data-look-group="layout"] [role=radio]').evaluateAll((rs) => rs.map((r) => r.getBoundingClientRect()).map((b) => ({ top: Math.round(b.top), h: b.height, w: b.width })));
    assert.equal(tiles.filter((b) => b.top === tiles[0].top).length, 3, `drei je Zeile am Handy ${JSON.stringify(tiles)}`);
    assert.ok(tiles.every((b) => b.h >= 44 && b.w >= 44), 'Touch-Ziel ≥ 44 px');
    await shot(pg, '3-ohne-paket-375');

    await pg.click('[data-look-pick="nordlicht"]', { force: true }); // aria-disabled: Playwright klickt sonst nicht
    assert.equal(await status(pg), 'Looks gehören zum Gestaltungspaket. Kauf es oder löse einen Gutschein ein.');
    assert.equal(await pg.evaluate(() => document.activeElement.hasAttribute('data-buy-pack')), true, 'Fokus auf „Gestaltungspaket kaufen“');
    assert.equal(await sel(pg, 'font'), 'serif', 'nichts übernommen');
    assert.equal(await pg.locator('[data-look-undo]').count(), 0);

    await pg.click('[data-look-choice="magazin"]', { force: true }); // aria-disabled: Playwright klickt sonst nicht
    assert.equal(await checked(pg, 'layout'), 'standard', 'gesperrt: Auswahl bleibt');
    assert.match(await status(pg), /gehören zum Gestaltungspaket/);
    // Tastatur: Pfeil auf eine gesperrte Kachel bewegt nur den Fokus
    await pg.locator('[data-look-choice="none"]').focus();
    await pg.keyboard.press('ArrowRight');
    assert.equal(await pg.evaluate(() => document.activeElement.dataset.lookChoice), 'snow');
    assert.equal(await checked(pg, 'overlay'), 'none');

    await pg.click('[data-look-save]');
    await pg.waitForFunction(() => document.querySelector('[data-look-status]').textContent === 'Aussehen gespeichert.');
    assert.equal(s.saves.at(-1).layout, 'standard');
    assert.equal(s.saves.at(-1).overlay, 'none');
    assert.equal(s.saves.at(-1).theme, OLD.theme, 'Designs unverändert mitgeschickt');
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // ---------- 3. Ohne Bewegung: Hinweis bei den Ebenen ----------
  {
    const { ctx, pg, errors } = await open(browser, { allowed: true, look: { still: true, overlay: 'snow', layout: 'buehne' } });
    assert.ok((await pg.locator('[data-look-group="overlay"]').locator('xpath=..').innerText()).includes('Ohne Bewegung ist an – Ebenen erscheinen als ruhiges Standbild.'));
    assert.equal(await checked(pg, 'overlay'), 'snow');
    assert.equal(await checked(pg, 'layout'), 'buehne');
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  await browser.close();
  console.log('aussehen-looks: alles ok');
})().catch((e) => { console.error(e); process.exit(1); });
