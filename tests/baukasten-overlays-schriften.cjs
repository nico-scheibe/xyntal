// Baukasten Release 1 – Overlays je Abschnitt und Schriftpaare (profile-kit.js, profile-builder.js, profile-designs.js,
// page-canvas.js, fonts/kit-fonts.css): Darstellung für Besucher, Grenzen (2 bewegte pro Seite, Handy, reduzierte
// Bewegung, nur im Bild), nur genutzte Schriften laden, ältere Seiten unverändert, Editor mit Rückfragen ohne Plus.
// Start: PORT=4173 node tests/baukasten-overlays-schriften.cjs   (Server: python3 server.py)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const links = [{ id: '11111111-1111-1111-1111-111111111111', title: 'Portfolio', url: 'https://example.com', icon: 'globe', active: true, clicks: null }];
const card = { handle: 'nico', name: 'Nico', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt'], pitch: 'Ich baue Dinge', user_id: UID, links,
  design: {}, profile: { headline: 'Gründer', about: 'Ich baue Xyntal.', offer: 'Erfahrung', seek: 'Ein Team' } };
const filler = (id) => ({ id, type: 'text', props: { title: 'Abstand', text: 'Lorem ipsum '.repeat(120) } });
// Seite mit Overlays: Freie Fläche mit Netz (1 bewegtes), danach drei Abschnitte mit bewegten Overlays → nur der erste bewegt sich
const ovPage = { v: 2, theme: { preset: 'midnight', font: 'manrope', fontHead: 'grotesk' }, sections: [
  { id: 'hero0001', type: 'hero', variant: 'intro', props: { facts: false, cta: false }, ov: [{ k: 'glow', c: 'accent', o: 40, d: 4, m: true }, { k: 'grain', c: 'accent', o: 100, d: 3, m: true }] },
  { id: 'canv0001', type: 'canvas', props: { page: { w: 1080, h: 300, bg: { color: '#0b0f1a' }, ov: ['network', 'grid'], items: [{ id: 't1', type: 'text', text: 'Fläche', x: 20, y: 20, w: 300, h: 60 }] } } },
  { id: 'about001', type: 'about', ov: [{ k: 'particles', c: '#ff0000', o: 60, d: 5, m: true }] },
  { id: 'hide0001', type: 'text', hidden: true, props: { title: 'Geheim', text: 'x' }, ov: [{ k: 'aurora', m: true }] },
  { id: 'stat0001', type: 'stats', props: { items: [{ value: '7', label: 'Projekte' }] }, ov: [{ k: 'waves', c: 'text', o: 35, d: 2, m: true }] },
  filler('fill0001'), filler('fill0002'),
  { id: 'far00001', type: 'text', props: { title: 'Unten', text: 'Ganz unten' }, ov: [{ k: 'stars', m: true }] },
] };
// Ältere Baukasten-Seite ohne ov und ohne fontHead
const oldPage = { v: 2, theme: { preset: 'creative' }, sections: [
  { id: 'hero0001', type: 'hero', variant: 'intro', props: { facts: false, cta: false } },
  { id: 'stat0001', type: 'stats', props: { items: [{ value: '7', label: 'Projekte' }] } },
] };

const stub = `window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: { user: { id: '${UID}' } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_premium: false } }) }) }) }),
  rpc: async (name, args) => {
    const r = await fetch('/__rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) });
    const j = await r.json();
    return r.ok ? { data: j, error: null } : { data: null, error: j, status: r.status };
  },
  storage: { from: () => ({ upload: async () => ({ error: null }) }) },
}) };`;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const german = (c) => c.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* */ } });
  const visitor = async (page, opts = {}) => {
    const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 900 }, locale: 'de-DE', reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
    await german(ctx);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    const fonts = [];
    pg.on('request', (r) => { if (/\.woff2/.test(r.url())) fonts.push(r.url().split('/').pop().split('?')[0]); });
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page }) }));
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector('.xp-page .xp-s-hero');
    return { ctx, pg, fonts };
  };

  // ---- 1. Besucher: Overlays und Schriftpaar ----
  {
    const { ctx, pg, fonts } = await visitor(ovPage);
    // Grenze: Netz der Freien Fläche zählt zuerst, dann bewegt sich nur das erste Overlay der Abschnitte (Leuchten im Kopf)
    const moving = await pg.$$eval('.xp-ov[data-m]', (l) => l.map((e) => e.closest('.xp-sec').dataset.sec + ':' + [...e.classList].find((c) => /^xp-ov-/.test(c))));
    assert.deepEqual(moving, ['hero0001:xp-ov-glow'], 'höchstens 2 bewegte auf der Seite: ' + moving);
    assert.equal(await pg.locator('.xp-sec[data-sec="hide0001"]').count(), 0, 'ausgeblendeter Abschnitt fehlt samt Overlay');
    // Lage: hinten unter dem Inhalt, oben darüber ohne Klicks, oben höchstens 60 % Deckkraft
    const hero = await pg.evaluate(() => {
      const sec = document.querySelector('.xp-sec[data-sec="hero0001"]');
      const back = sec.querySelector('.xp-ov-glow'), top = sec.querySelector('.xp-ov-grain'), inn = sec.querySelector('.xp-in');
      const cs = (e) => getComputedStyle(e);
      return { order: [...sec.children].map((c) => c.className.split(' ')[0]), zb: cs(back).zIndex, zi: cs(inn).zIndex, zt: cs(top).zIndex, pe: cs(top).pointerEvents,
        op: cs(top).opacity, kids: back.querySelectorAll('i').length, has: sec.classList.contains('has-ov') };
    });
    assert.deepEqual(hero.order, ['xp-ov', 'xp-in', 'xp-ov']);
    assert.ok(Number(hero.zb) < Number(hero.zi) && Number(hero.zt) > Number(hero.zi), JSON.stringify(hero));
    assert.equal(hero.pe, 'none'); assert.equal(hero.op, '0.6', 'top-Overlay auf 60 % gekappt');
    assert.equal(hero.kids, 4, 'Leuchten: Dichte = Fleckenanzahl'); assert.ok(hero.has);
    // Leuchten läuft (im Bild), Sterne ganz unten nicht bewegt (Grenze) und eigene Farbe der Partikel
    await pg.waitForFunction(() => document.querySelector('.xp-ov-glow').classList.contains('is-run'));
    assert.notEqual(await pg.locator('.xp-ov-glow i').first().evaluate((e) => getComputedStyle(e).animationName), 'none');
    assert.equal(await pg.locator('.xp-ov-particles').getAttribute('data-rgb'), '255,0,0');
    await pg.waitForFunction(() => { const c = document.querySelector('.xp-ov-particles canvas'); return c && c.width > 0; });
    // Partikel still (keine Bewegung erlaubt): Bild bleibt gleich
    const snap = () => pg.evaluate(() => document.querySelector('.xp-ov-particles canvas').toDataURL());
    const a = await snap(); await pg.waitForTimeout(250); assert.equal(await snap(), a, 'stilles Partikel-Feld bewegt sich nicht');
    // Schrift: Überschrift Space Grotesk, Text Manrope; geladen werden nur die genutzten Familien
    const ff = await pg.evaluate(() => ({ h: getComputedStyle(document.querySelector('.xp-h1')).fontFamily, p: getComputedStyle(document.querySelector('.xp-page')).fontFamily, dd: getComputedStyle(document.querySelector('.xp-stats dd')).fontFamily }));
    assert.match(ff.h, /^"Xp Space Grotesk"/); assert.match(ff.dd, /^"Xp Space Grotesk"/); assert.match(ff.p, /^"Xp Manrope"/);
    await pg.evaluate(() => document.fonts.ready);
    await pg.waitForTimeout(300);
    assert.ok(fonts.some((f) => /^spacegrotesk-latin\.woff2$/.test(f)), 'Space Grotesk geladen: ' + fonts);
    assert.ok(!fonts.some((f) => /^(inter|bricolage|sourceserif4)-/.test(f)), 'ungenutzte Schriften nicht geladen: ' + fonts);
    // Freie Fläche: Leuchten und Wellen stehen zur Wahl und werden gezeichnet
    const fa = await pg.evaluate(() => { const C = window.XyntalPageCanvas; return { keys: Object.keys(C.OVERLAYS), html: C.html({ w: 480, h: 300, ov: ['glow', 'waves'], items: [] }, {}) }; });
    assert.ok(fa.keys.includes('glow') && fa.keys.includes('waves'));
    assert.match(fa.html, /pc-ov-glow/); assert.match(fa.html, /pc-ov-waves/);
    // Nur im Bild: die bewegten Sterne ganz unten (ohne Grenze) laufen erst nach dem Scrollen
    const solo = JSON.parse(JSON.stringify(ovPage));
    solo.sections = solo.sections.filter((s) => !s.ov || s.id === 'far00001');
    await pg.evaluate((p) => { const host = document.querySelector('.xp-page').parentElement; const K = window.XyntalProfileKit; host.innerHTML = K.html(p, { t: (s) => s }); K.mount(host, p, {}); window.scrollTo(0, 0); }, solo);
    await pg.waitForTimeout(200);
    assert.equal(await pg.locator('.xp-ov-stars[data-m]').count(), 1);
    assert.equal(await pg.locator('.xp-ov-stars.is-run').count(), 0, 'außerhalb des Bildes keine Bewegung');
    await pg.locator('.xp-sec[data-sec="far00001"]').scrollIntoViewIfNeeded();
    await pg.waitForSelector('.xp-ov-stars.is-run');
    await ctx.close();
  }

  // ---- 1b. Freie Fläche mit 3 bewegten Overlays: sie zählt zuerst, nur 2 bewegen sich, alles darüber steht still ----
  {
    const busy = JSON.parse(JSON.stringify(ovPage));
    busy.sections.find((s) => s.id === 'canv0001').props.page.ov = ['network', 'aurora', 'particles', 'grid'];
    const { ctx, pg } = await visitor(busy);
    await pg.waitForSelector('.xp-canvas .pc-ov-particles canvas');
    const ov = await pg.$$eval('.xp-canvas .pc-ov', (l) => l.map((e) => [...e.classList].find((c) => /^pc-ov-/.test(c)) + (e.classList.contains('is-still') ? ':still' : '')));
    assert.deepEqual(ov, ['pc-ov-network', 'pc-ov-aurora', 'pc-ov-particles:still', 'pc-ov-grid'], 'Fläche: die ersten 2 bewegten laufen: ' + ov);
    assert.equal(await pg.locator('.xp-ov[data-m]').count(), 0, 'Abschnitte: kein Platz mehr für Bewegung');
    const anim = (sel) => pg.locator(sel).evaluate((e) => getComputedStyle(e, '::before').animationName);
    assert.notEqual(await anim('.xp-canvas .pc-ov-aurora'), 'none', 'Aurora der Fläche bewegt sich');
    // Stilles Partikel-Feld der Fläche: gezeichnet, aber das Bild bleibt gleich
    await pg.waitForFunction(() => { const c = document.querySelector('.xp-canvas .pc-ov-particles canvas'); return c && c.width > 0; });
    const snap = () => pg.evaluate(() => document.querySelector('.xp-canvas .pc-ov-particles canvas').toDataURL());
    const a = await snap(); await pg.waitForTimeout(250); assert.equal(await snap(), a, 'stilles Partikel-Feld der Fläche bewegt sich nicht');
    // Stilles CSS-Overlay der Fläche: keine Animation
    const quiet = JSON.parse(JSON.stringify(busy));
    quiet.sections.find((s) => s.id === 'canv0001').props.page.ov = ['particles', 'network', 'glow', 'waves'];
    await pg.evaluate((p) => { const host = document.querySelector('.xp-page').parentElement; const K = window.XyntalProfileKit; host.innerHTML = K.html(p, { t: (s) => s }); K.mount(host, p, {}); }, quiet);
    assert.equal(await pg.locator('.xp-canvas .pc-ov.is-still').count(), 2);
    assert.equal(await anim('.xp-canvas .pc-ov-glow'), 'none', 'Leuchten über der Grenze steht still');
    assert.equal(await pg.locator('.xp-canvas .pc-ov-waves').evaluate((e) => getComputedStyle(e, '::after').animationName), 'none');
    // Fläche mit 2 bewegten: Abschnitte bewegen sich nicht mehr, Fläche ganz
    const two = JSON.parse(JSON.stringify(busy));
    two.sections.find((s) => s.id === 'canv0001').props.page.ov = ['network', 'stars', 'dots'];
    await pg.evaluate((p) => { const host = document.querySelector('.xp-page').parentElement; const K = window.XyntalProfileKit; host.innerHTML = K.html(p, { t: (s) => s }); K.mount(host, p, {}); }, two);
    assert.equal(await pg.locator('.xp-canvas .pc-ov.is-still').count(), 0);
    assert.equal(await pg.locator('.xp-ov[data-m]').count(), 0);
    // Ausgeblendete Fläche zählt für Besucher nicht: dann laufen die ersten 2 Overlays der Abschnitte
    const hid = JSON.parse(JSON.stringify(busy));
    hid.sections.find((s) => s.id === 'canv0001').hidden = true;
    await pg.evaluate((p) => { const host = document.querySelector('.xp-page').parentElement; const K = window.XyntalProfileKit; host.innerHTML = K.html(p, { t: (s) => s }); K.mount(host, p, {}); }, hid);
    assert.equal(await pg.locator('.xp-ov[data-m]').count(), 2);
    // Freie Seite ohne Baukasten: keine Grenze (unverändert)
    const free = await pg.evaluate(() => window.XyntalPageCanvas.html({ w: 480, h: 300, ov: ['network', 'aurora', 'particles', 'glow'], items: [] }, {}));
    assert.doesNotMatch(free, /is-still/);
    await ctx.close();
  }

  // ---- 2. Handy: halbe Dichte; reduzierte Bewegung: Standbild; Bewegung „Aus“: nichts bewegt ----
  {
    const { ctx, pg } = await visitor(ovPage, { viewport: { width: 390, height: 800 } });
    assert.equal(await pg.$$eval('.xp-ov-glow i', (l) => l.filter((e) => getComputedStyle(e).display !== 'none').length), 2, 'Handy: halb so viele Flecken');
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= 390), 'nichts ragt heraus');
    await ctx.close();
  }
  {
    const { ctx, pg } = await visitor(ovPage, { reduced: true });
    assert.equal(await pg.locator('.xp-ov-glow i').first().evaluate((e) => getComputedStyle(e).animationName), 'none', 'reduzierte Bewegung: Standbild');
    await ctx.close();
  }
  {
    const still = JSON.parse(JSON.stringify(ovPage)); still.theme.motion = 'none';
    const { ctx, pg } = await visitor(still);
    assert.equal(await pg.locator('.xp-ov[data-m]').count(), 0, 'Bewegung „Aus“: alles still');
    assert.ok(await pg.locator('.xp-ov-glow').count());
    await ctx.close();
  }

  // ---- 3. Ältere Seite: unverändert (kein ov, Überschrift = Textschrift, Serif mit Source Serif vorne) ----
  {
    const { ctx, pg, fonts } = await visitor(oldPage);
    const r = await pg.evaluate(() => {
      const el = document.querySelector('.xp-page'), cs = getComputedStyle(el);
      return { font: cs.getPropertyValue('--xp-font'), head: cs.getPropertyValue('--xp-font-head'), h1: getComputedStyle(document.querySelector('.xp-h1')).fontFamily,
        ov: document.querySelectorAll('.xp-ov, .has-ov').length, attr: el.hasAttribute('data-font-head'), first: document.querySelector('.xp-sec').firstElementChild.className };
    });
    assert.equal(r.font, r.head); assert.match(r.h1, /^"?Archivo/); assert.equal(r.ov, 0); assert.equal(r.attr, false); assert.equal(r.first, 'xp-in');
    const K = await pg.evaluate(() => {
      const K = window.XyntalProfileKit;
      const n = K.normalize({ v: 2, theme: { preset: 'paper' }, sections: [{ id: 'abcd1234', type: 'about', props: {} }] });
      const ov = K.cleanOv([{ k: 'grain', o: 100 }, { k: 'grain' }, { k: 'snow' }, { k: 'nope' }, { k: 'glow', o: 7, d: 9, c: '#ABCDEF', m: 'ja' }, { k: 'dots', m: true }, { k: 'stars', m: true }]);
      return { keys: Object.keys(n.sections[0]), theme: n.theme, serif: K.FONTS.serif[1], ov,
        pairs: Object.entries(K.FONT_PAIRS).map(([k, p]) => `${k}:${p.head}/${p.text}`).join(' '),
        plus: [K.fontNeedsPlus({ font: 'plex', fontHead: 'bricolage' }), K.fontNeedsPlus({ font: 'manrope', fontHead: 'grotesk' }), K.fontNeedsPlus({ font: 'inter', fontHead: 'inter' }), K.fontNeedsPlus({ preset: 'paper' })] };
    });
    assert.ok(!K.keys.includes('ov'), 'kein leeres ov in älteren Abschnitten');
    assert.deepEqual(K.theme, { preset: 'paper' });
    assert.match(K.serif, /^"Xp Source Serif", "Iowan Old Style", "Source Serif 4", Georgia/);
    assert.deepEqual(K.ov, [{ k: 'grain', c: 'accent', o: 60, d: 3, m: false }, { k: 'glow', c: '#abcdef', o: 10, d: 5, m: false }, { k: 'dots', c: 'accent', o: 30, d: 3, m: false }], 'höchstens 3, bereinigt');
    assert.equal(K.pairs, 'klar:plex/plex startup:grotesk/manrope kraeftig:archivo/plex magazin:serif/manrope buch:serif/serif plakat:bricolage/inter code:mono/plex modern:manrope/inter');
    assert.deepEqual(K.plus, [true, false, false, false]);
    assert.ok(!fonts.some((f) => /^(inter|bricolage|sourceserif4|spacegrotesk)-/.test(f)), 'alte Seite lädt keine neuen Schriften: ' + fonts);
    await ctx.close();
  }

  // ---- 4. Editor ohne Plus ----
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: 'de-DE' });
  await german(ctx);
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => errors.push(e.message));
  const dialogs = [];
  pg.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
  let saved = { v: 2, theme: { preset: 'midnight' }, sections: [
    { id: 'hero0001', type: 'hero', variant: 'intro', props: { facts: false, cta: false } },
    { id: 'about001', type: 'about', props: {} },
    { id: 'text0001', type: 'text', props: { title: 'Hallo', text: 'Welt' } },
    { id: 'cta00001', type: 'cta', props: { title: 'Los', action: 'message' } },
  ] }, draft = null, paid = false;
  await pg.addInitScript(([uid]) => { try { localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: 9999999999, user: { id: uid } })); } catch { /* */ } }, [UID]);
  await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
  await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: saved }) }));
  await pg.route('**/__rpc/*', async (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop(), args = JSON.parse(r.request().postData() || '{}');
    let body = null;
    if (name === 'get_my_page_state') body = { page: saved, draft, views: 1, versions: 1 };
    else if (name === 'get_my_profile') body = [{ is_premium: paid, is_admin: false }];
    else if (name === 'save_my_page') { saved = args.p_page; draft = null; body = saved; }
    else if (name === 'save_my_page_draft') { draft = args.p_page; body = true; }
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  const open = async () => {
    await pg.goto('about:blank');
    await pg.goto(`${base}/nico#baukasten`);
    await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  };
  const openSec = async (id) => { await pg.click('[data-tab="sections"]'); if (await pg.locator('[data-back]').count()) await pg.click('[data-back]'); await pg.click(`[data-open="${id}"]`); await pg.waitForSelector('.xb-ovts'); };
  await open();

  // Overlay wählen: Kacheln mit „Keins“, bewegte mit ●; Feineinstellung hinter „Mehr einstellen“
  await openSec('hero0001');
  assert.equal(await pg.locator('[data-ov-pick=""][aria-pressed="true"]').count(), 1, '„Keins“ gewählt');
  assert.equal(await pg.locator('[data-ov-pick="glow"] .xb-ov-dot').count(), 1);
  assert.equal(await pg.locator('[data-ov-pick="grid"] .xb-ov-dot').count(), 0);
  assert.equal(await pg.locator('[data-ov-pick="snow"]').count(), 0, 'Schnee bleibt exklusiv der freien Fläche');
  await pg.click('[data-ov-pick="glow"]');
  await pg.waitForSelector('.xb-frame .xp-sec[data-sec="hero0001"] .xp-ov-glow[data-m]');
  assert.equal(await pg.locator('details[data-ov-more]').getAttribute('open'), null, 'Mehr einstellen ist zu');
  await pg.click('details[data-ov-more] summary');
  await pg.locator('[data-ov-d]').evaluate((e) => { e.value = '5'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await pg.waitForFunction(() => document.querySelectorAll('.xb-frame .xp-ov-glow i').length === 5);
  await pg.click('[data-ov-c="custom"]');
  assert.equal(await pg.locator('details[data-ov-more]').getAttribute('open'), '', 'bleibt nach dem Neuzeichnen offen');
  await pg.locator('[data-ov-hex]').evaluate((e) => { e.value = '#00ff00'; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await pg.waitForFunction(() => document.querySelector('.xb-frame .xp-ov-glow').dataset.rgb === '0,255,0');
  // Grain: keine Farbe/Dichte/Bewegt, Deckkraft höchstens 60
  // Weiteres Overlay ohne Plus: Hinweis statt zweitem Eintrag
  await pg.click('[data-ov-add]');
  assert.equal(await pg.locator('[data-ov-plus]').isVisible(), true);
  assert.match(await pg.locator('[data-ov-plus]').innerText(), /Mehrere Overlays übereinander gehören zu Plus\./);
  assert.equal(await pg.locator('[data-ov-plus] a[href="/preise"]').count(), 1);
  assert.equal(await pg.locator('[data-ov-row]').count(), 1);

  // Zweites bewegtes Overlay (Wellen) im Text, drittes (Partikel) bleibt still mit Hinweis und gesperrtem Schalter
  await openSec('text0001');
  await pg.click('[data-ov-pick="waves"]');
  await pg.waitForSelector('.xb-frame .xp-sec[data-sec="text0001"] .xp-ov-waves[data-m]');
  await openSec('cta00001');
  await pg.click('[data-ov-pick="particles"]');
  await pg.waitForSelector('[data-ov-still]');
  assert.match(await pg.locator('[data-ov-still]').innerText(), /bewegen sich schon 2 Overlays/);
  await pg.click('details[data-ov-more] summary');
  assert.equal(await pg.locator('[data-ov-m]').isDisabled(), true);
  assert.equal(await pg.locator('[data-ov-m]').isChecked(), false);
  // Statisches Overlay: kein Bewegt-Schalter; top: Deckkraft höchstens 60, ohne Farbe/Dichte bei Körnung
  await pg.click('[data-ov-pick="grain"]');
  assert.equal(await pg.locator('[data-ov-m]').count(), 0);
  await pg.click('details[data-ov-more] summary');
  assert.equal(await pg.locator('[data-ov-o]').getAttribute('max'), '60');
  assert.equal(await pg.locator('[data-ov-d]').count(), 0); assert.equal(await pg.locator('[data-ov-c]').count(), 0);
  // Wellen ausschalten → im Aufruf wieder Partikel, der Schalter ist frei
  await openSec('text0001');
  await pg.click('[data-ov-pick=""]');
  await openSec('cta00001');
  await pg.click('[data-ov-pick="particles"]');
  assert.equal(await pg.locator('[data-ov-still]').count(), 0);
  await pg.waitForSelector('.xb-frame .xp-sec[data-sec="cta00001"] .xp-ov-particles[data-m]');

  // Schrift: 8 Paare, Wahl setzt Überschrift + Text; Selbst mischen mit Plus-Hinweis
  await pg.click('[data-tab="design"]');
  assert.equal(await pg.locator('.xb-fp').count(), 8);
  assert.equal(await pg.locator('[data-pair="klar"]').getAttribute('aria-pressed'), 'true', 'Std: Klar');
  await pg.click('[data-pair="plakat"]');
  await pg.waitForFunction(() => /Xp Bricolage/.test(getComputedStyle(document.querySelector('.xb-frame .xp-h1')).fontFamily));
  assert.match(await pg.locator('.xb-frame .xp-page').evaluate((e) => getComputedStyle(e).fontFamily), /Xp Inter/);
  assert.equal(await pg.locator('[data-pair="plakat"]').getAttribute('aria-pressed'), 'true');
  assert.match(await pg.locator('.xb-mix summary').innerText(), /Plus/);
  await pg.click('.xb-mix summary');
  await pg.selectOption('[data-font-text]', 'serif');
  await pg.waitForSelector('[data-font-mix]');
  assert.equal(await pg.locator('.xb-fp[aria-pressed="true"]').count(), 0);
  assert.equal(await pg.locator('[data-font-mix]').innerText(), 'Eigene Mischung');
  assert.match(await pg.locator('.xb-mix .xb-note').innerText(), /Selbst gemischte Schriften gehören zu Plus/);
  // Passende Kombination markiert das Paar
  await pg.selectOption('[data-font-head]', 'serif');
  await pg.waitForFunction(() => document.querySelector('[data-pair="buch"]').getAttribute('aria-pressed') === 'true');
  await pg.selectOption('[data-font-head]', 'bricolage');

  // Veröffentlichen ohne Plus: zwei Rückfragen, Mischung → Textschrift; ein Overlay pro Abschnitt
  // (Zweites Overlay aus einer Plus-Zeit: direkt in den Entwurf gelegt)
  await pg.waitForFunction(() => /Entwurf gespeichert/.test(document.querySelector('[data-status]').textContent), null, { timeout: 5000 });
  assert.equal(draft.theme.fontHead, undefined, 'Entwurf ohne Plus ohne Mischung');
  draft = { ...draft, theme: { ...draft.theme, fontHead: 'bricolage' } };
  draft.sections.find((s) => s.id === 'hero0001').ov.push({ k: 'grain', c: 'accent', o: 20, d: 3, m: false });
  await open();
  await pg.waitForFunction(() => document.querySelectorAll('.xb-frame .xp-sec[data-sec="hero0001"] .xp-ov').length === 2);
  dialogs.length = 0;
  await pg.click('[data-publish]');
  await pg.waitForFunction(() => /Veröffentlicht/.test(document.querySelector('[data-status]').textContent));
  assert.equal(dialogs.length, 2, dialogs.join(' | '));
  assert.match(dialogs[0], /Mehrere Overlays übereinander gehören zu Plus\. Veröffentlicht wird pro Abschnitt nur das erste\. Trotzdem veröffentlichen\?/);
  assert.match(dialogs[1], /Deine Schrift-Mischung gehört zu Plus\. Veröffentlicht wird deine Textschrift für alles\. Trotzdem veröffentlichen\?/);
  assert.equal(saved.theme.font, 'serif'); assert.equal(saved.theme.fontHead, undefined);
  const hs = saved.sections.find((s) => s.id === 'hero0001');
  assert.deepEqual(hs.ov, [{ k: 'glow', c: '#00ff00', o: 40, d: 5, m: true }]);
  assert.ok(!saved.sections.find((s) => s.id === 'text0001').ov, 'entferntes Overlay: kein leeres ov');
  assert.equal(saved.sections.find((s) => s.id === 'cta00001').ov[0].m, true);

  // Paar ohne Plus geht ohne Rückfrage durch
  await open();
  await pg.click('[data-tab="design"]');
  await pg.click('[data-pair="startup"]');
  await pg.waitForFunction(() => /Xp Space Grotesk/.test(getComputedStyle(document.querySelector('.xb-frame .xp-h1')).fontFamily));
  dialogs.length = 0;
  await pg.click('[data-publish]');
  await pg.waitForFunction(() => /Veröffentlicht/.test(document.querySelector('[data-status]').textContent));
  assert.equal(dialogs.length, 0, dialogs.join(' | '));
  assert.equal(saved.theme.font, 'manrope'); assert.equal(saved.theme.fontHead, 'grotesk');

  // Theme-Wahl setzt das Paar (mono → Code, serif → Buch)
  await pg.click('[data-preset="crypto"]');
  await pg.waitForFunction(() => document.querySelector('[data-pair="code"]').getAttribute('aria-pressed') === 'true');
  await pg.click('[data-preset="paper"]');
  await pg.waitForFunction(() => document.querySelector('[data-pair="buch"]').getAttribute('aria-pressed') === 'true');

  // Designs setzen Paare
  const designs = await pg.evaluate(() => {
    const D = window.XyntalProfileDesigns, K = window.XyntalProfileKit, out = {};
    const info = { name: 'Nico', first: 'Nico', handle: 'nico', headline: '', links: [] };
    D.DESIGNS.forEach((d) => { const th = K.resolveTheme(d.theme); const p = D.build(d.key, null, { ...th, soft: '#000000', onAccent: '#ffffff' }, info, K); out[d.key] = K.pairOf(p.theme); });
    return out;
  });
  assert.deepEqual(designs, { klassisch: 'klar', creator: 'kraeftig', portfolio: 'magazin', gruender: 'startup', neon: 'kraeftig', minimal: 'modern', linkinbio: 'startup', natur: 'plakat', tech: 'code',
    agentur: 'startup', shop: 'plakat', devfolio: 'code', studio: 'magazin', showreel: 'kraeftig', lebenslauf: 'klar', launch: 'startup',
    gold: 'buch', aurora: 'kraeftig', holo: 'plakat', noir: 'kraeftig', synth: 'code' });

  // ---- 5. Mit Plus: drei Overlays übereinander, Mischung bleibt ----
  paid = true;
  await open();
  await openSec('about001');
  await pg.click('[data-ov-pick="dots"]');
  await pg.click('[data-ov-add]');
  await pg.click('[data-ov-row="1"] [data-ov-pick="vignette"]');
  assert.equal(await pg.locator('[data-ov-row="1"] [data-ov-pick="dots"]').isDisabled(), true, 'gleiches Overlay nicht doppelt');
  await pg.click('[data-ov-add]');
  await pg.click('[data-ov-row="2"] [data-ov-pick="stars"]');
  assert.equal(await pg.locator('[data-ov-add]').count(), 0, 'höchstens 3');
  await pg.waitForFunction(() => document.querySelectorAll('.xb-frame .xp-sec[data-sec="about001"] .xp-ov').length === 3);
  // Stern bleibt still: Seite hat schon 2 bewegte (Leuchten, Partikel)
  assert.equal(await pg.locator('.xb-frame .xp-sec[data-sec="about001"] .xp-ov-stars[data-m]').count(), 0);
  // Duplizieren: Kopien bewegter Overlays bleiben still
  await openSec('hero0001');
  await pg.click('[data-dup="hero0001"]');
  await pg.waitForFunction(() => document.querySelectorAll('.xb-frame .xp-s-hero').length === 2);
  await pg.click('[data-tab="design"]');
  await pg.click('.xb-mix summary');
  await pg.selectOption('[data-font-head]', 'inter');
  dialogs.length = 0;
  await pg.click('[data-publish]');
  await pg.waitForFunction(() => /Veröffentlicht/.test(document.querySelector('[data-status]').textContent));
  assert.equal(dialogs.length, 0, dialogs.join(' | '));
  assert.equal(saved.theme.fontHead, 'inter');
  assert.equal(saved.sections.find((s) => s.id === 'about001').ov.length, 3);
  assert.equal(saved.sections.reduce((n, s) => n + (s.ov || []).filter((e) => e.m).length, 0), 2, 'gespeichert höchstens 2 bewegte');

  assert.deepEqual(errors, [], 'keine Skriptfehler');
  await browser.close();
  console.log('baukasten-overlays-schriften: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
