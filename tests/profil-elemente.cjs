// Baukasten: freie Fläche mit Elemente-Leiste (profile-free.js) und fertige Designs (profile-designs.js).
// Einfügen, Ziehen, Skalieren, Tastatur, Rückgängig, Video, Bild, Designs und die öffentliche Ansicht – mit nachgebautem Supabase.
// Start: node tests/profil-elemente.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const links = [
  { id: '11111111-1111-1111-1111-111111111111', title: 'Portfolio', url: 'https://example.com', icon: 'globe', active: true },
  { id: '22222222-2222-2222-2222-222222222222', title: 'GitHub', url: 'https://github.com/x', icon: 'github', active: true },
];
const card = { handle: 'nico', name: 'Nico Scheibe', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt'], pitch: 'Ich baue Dinge', user_id: UID, links,
  design: {}, profile: { headline: 'Gründer von Xyntal', about: 'Ich baue Xyntal.', offer: 'Erfahrung', seek: 'Ein Team' } };
const start = { v: 2, theme: { preset: 'xyntal' }, css: '', sections: [
  { id: 'hero0001', type: 'hero', variant: 'split', props: { facts: true, cta: true } },
  { id: 'show0001', type: 'showcase', props: { title: 'Meine Sachen', items: [{ title: 'Eigenes Projekt', text: 'Echt', url: '', src: '' }] } },
  { id: 'cta00001', type: 'cta', props: { title: 'Schreib mir', action: 'message' } },
] };
const stub = `window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: { user: { id: '${UID}' } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_premium: false } }) }) }) }),
  rpc: async (name, args) => { const r = await fetch('/__rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) }); const j = await r.json(); return r.ok ? { data: j, error: null } : { data: null, error: j, status: r.status }; },
  storage: { from: () => ({ upload: async () => ({ error: null }) }) },
}) };`;
// Kleines PNG (4×2) für den Bild-Upload
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAEElEQVR4nGM4EVABRwzIHAClGgyBf+cYuwAAAABJRU5ErkJggg==', 'base64');

// Rahmen und Griffe werden nach jeder Änderung neu gezeichnet: messen, sobald das Element steht
async function box(pg, sel) {
  for (let i = 0; i < 40; i++) {
    const b = await pg.locator(sel).boundingBox().catch(() => null);
    if (b) { await pg.waitForTimeout(50); const c = await pg.locator(sel).boundingBox().catch(() => null); if (c && c.x === b.x && c.y === b.y) return c; }
    await pg.waitForTimeout(50);
  }
  throw new Error('kein stabiler Rahmen: ' + sel);
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1500 }, locale: 'de-DE' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* Widget */ } });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('dialog', (d) => d.accept());
  await pg.addInitScript(([uid]) => { try { localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: 9999999999, user: { id: uid } })); } catch { /* Widget */ } }, [UID]);
  let saved = start, draft = null;
  await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
  await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: saved }) }));
  await pg.route('**/__rpc/*', async (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop(), args = JSON.parse(r.request().postData() || '{}');
    let body = null;
    if (name === 'get_my_page_state') body = { page: saved, draft, views: 12, versions: 1 };
    else if (name === 'get_my_profile') body = [{ is_premium: false, is_admin: false }];
    else if (name === 'save_my_page') { saved = args.p_page; draft = null; body = saved; }
    else if (name === 'save_my_page_draft') { draft = args.p_page; body = true; }
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });

  await pg.goto(`${base}/nico#baukasten`);
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');

  // ---- Leiste: erstes Element legt die freie Fläche an ----
  await pg.click('[data-tab="elements"]');
  assert.ok(await pg.locator('.xb-el').count() >= 20, 'Leiste mit Text, Medien, Knöpfen, Grafiken, Animationen, Profil');
  assert.equal(await pg.locator('.xb-frame .xp-s-canvas').count(), 0);
  await pg.click('[data-el="heading"]');
  await pg.waitForSelector('.xb-frame .xp-s-canvas .pc-item.pc-text');
  assert.equal(await pg.locator('.xb-row-main b').count(), 0, 'Elemente-Reiter bleibt offen');
  assert.equal(await pg.locator('.xb-panel .xb-h2').innerText(), 'Text', 'neues Element ist gewählt');
  await pg.waitForSelector('[data-box]');
  // Fläche steht nach dem Kopfbereich
  assert.deepEqual(await pg.locator('.xb-frame .xp-sec').evaluateAll((l) => l.map((x) => x.dataset.sec ? x.className.match(/xp-s-(\w+)/)[1] : '')), ['hero', 'canvas', 'showcase', 'cta']);

  // Text ändern
  await pg.fill('#xb-e-text', 'Hallo Welt');
  await pg.waitForFunction(() => document.querySelector('.xb-frame .pc-text')?.textContent.includes('Hallo Welt'));

  // ---- Ziehen ----
  const id = await pg.locator('.xb-frame .pc-item.pc-text').getAttribute('data-id');
  const x0 = Number(await pg.inputValue('[data-en="x"]')), y0 = Number(await pg.inputValue('[data-en="y"]'));
  let b = await box(pg, '[data-box]');
  await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await pg.mouse.down();
  await pg.mouse.move(b.x + b.width / 2 + 37, b.y + b.height / 2 + 53, { steps: 6 });
  await pg.keyboard.down('Alt'); await pg.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2 + 55, { steps: 2 }); // ohne Einrasten
  await pg.mouse.up(); await pg.keyboard.up('Alt');
  await pg.waitForFunction(([x]) => Number(document.querySelector('[data-en="x"]').value) !== x, [x0]);
  const x1 = Number(await pg.inputValue('[data-en="x"]')), y1 = Number(await pg.inputValue('[data-en="y"]'));
  assert.ok(x1 > x0 + 20 && y1 > y0 + 20, `verschoben: ${x0},${y0} → ${x1},${y1}`);

  // ---- Ecke ziehen: größer, Schrift wächst mit ----
  const size0 = Number(await pg.inputValue('[data-en="size"]')), w0 = Number(await pg.inputValue('[data-en="w"]'));
  b = await box(pg, ".xb-hd-se");
  await pg.mouse.move(b.x + 5, b.y + 5); await pg.mouse.down();
  await pg.mouse.move(b.x + 90, b.y + 30, { steps: 6 }); await pg.mouse.up();
  await pg.waitForFunction(([w]) => Number(document.querySelector('[data-en="w"]').value) > w, [w0]);
  assert.ok(Number(await pg.inputValue('[data-en="size"]')) > size0, 'Schrift wächst mit der Ecke');
  // Seite (Kante) ziehen: kleiner, Schrift bleibt
  const size1 = Number(await pg.inputValue('[data-en="size"]')), w1 = Number(await pg.inputValue('[data-en="w"]'));
  b = await box(pg, '.xb-hd-e');
  await pg.mouse.move(b.x + 3, b.y + 5); await pg.mouse.down();
  await pg.mouse.move(b.x - 60, b.y + 5, { steps: 6 }); await pg.mouse.up();
  await pg.waitForFunction(([w]) => Number(document.querySelector('[data-en="w"]').value) < w, [w1]);
  assert.equal(Number(await pg.inputValue('[data-en="size"]')), size1);

  // ---- Tastatur ----
  await pg.locator('.xb-frame .xp-s-hero').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await pg.click('[data-tab="elements"]');
  await pg.click(`[data-pick="${id}"]`);
  const x2 = Number(await pg.inputValue('[data-en="x"]'));
  await pg.locator('.xb-panel .xb-h2').click();
  await pg.keyboard.press('Shift+ArrowRight');
  await pg.waitForFunction(([x]) => Number(document.querySelector('[data-en="x"]')?.value) === x + 10, [x2]);
  await pg.keyboard.press('Control+d');
  await pg.waitForFunction(() => document.querySelectorAll('.xb-frame .pc-item.pc-text').length === 2);
  await pg.keyboard.press('Delete');
  await pg.waitForFunction(() => document.querySelectorAll('.xb-frame .pc-item.pc-text').length === 1);
  await pg.click('[data-undo]');
  await pg.waitForFunction(() => document.querySelectorAll('.xb-frame .pc-item.pc-text').length === 2);
  await pg.click('[data-redo]');
  await pg.waitForFunction(() => document.querySelectorAll('.xb-frame .pc-item.pc-text').length === 1);

  // ---- Animation und Hover ----
  await pg.click(`[data-pick="${id}"]`).catch(async () => { await pg.click('[data-el-back]'); await pg.click(`[data-pick="${id}"]`); });
  await pg.selectOption('[data-ea="p"]', 'bounce');
  await pg.waitForSelector(`.xb-frame .pc-item[data-id="${id}"][data-anim="bounce"]`);
  await pg.click('[data-ea-trig="view"]');
  await pg.waitForSelector(`.xb-frame .pc-item[data-id="${id}"][data-trig="view"]`);
  await pg.selectOption('select[data-ex="hover"]', 'glow');
  await pg.waitForSelector(`.xb-frame .pc-item[data-id="${id}"][data-hover="glow"]`);

  // ---- Weitere Elemente: Social Links, Form, Video, Bild, Profil-Karte ----
  await pg.click('[data-el-back]');
  await pg.click('[data-el="icons"]');
  await pg.waitForSelector('.xb-frame .pc-icons .pc-ib');
  assert.equal(await pg.locator('.xb-frame .pc-icons .pc-ib').count(), 2, 'Social Links zeigen alle aktiven Links');
  await pg.click('[data-el-back]');
  await pg.click('[data-el="blob"]');
  await pg.waitForSelector('.xb-frame .pc-item.pc-shape[data-anim="float"]');
  await pg.click('[data-el-back]');
  await pg.click('[data-el="video"]');
  await pg.fill('[data-video-url]', 'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(await pg.locator('[data-video-go]').isDisabled(), true, 'erst bestätigen, dass es ein eigenes Projekt ist');
  await pg.check('[data-video-own]');
  await pg.click('[data-video-go]');
  await pg.waitForSelector('.xb-frame .pc-item.is-youtube iframe');
  await pg.click('[data-el-back]');
  await pg.setInputFiles('[data-el-upload]', { name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await pg.waitForSelector('.xb-frame .pc-item.pc-image img', { state: 'attached' });
  await pg.click('[data-el-back]');
  await pg.click('[data-el="b-card"]');
  await pg.waitForSelector('.xb-frame .pc-item.pc-block[data-kind="card"]');
  await pg.click('[data-el-back]');
  assert.equal(await pg.locator('[data-el="b-card"]').isDisabled(), true, 'Karte nur einmal');

  // ---- Fläche: Hintergrund und Effekte ----
  await pg.click('[data-area-ov="stars"]');
  await pg.waitForSelector('.xb-frame .pc .pc-ov-stars');
  await pg.click('[data-area-bg="grad"]');
  await pg.waitForFunction(() => /linear-gradient/.test(document.querySelector('.xb-frame .xp-s-canvas .pc').style.background));
  await pg.click('[data-area-bg="page"]');

  // ---- Handy: Elemente untereinander, keine Griffe ----
  await pg.click('[data-device="phone"]');
  await pg.waitForFunction(() => !document.querySelector('.xb-frame .xp-s-canvas .pc').classList.contains('is-edit'));
  assert.equal(await pg.locator('[data-box]').count(), 0);
  await pg.click('[data-device="desktop"]');
  await pg.waitForSelector('.xb-frame .xp-s-canvas .pc.is-edit');

  // ---- Höhe der Fläche ganz klein: Karte bleibt im Editor vollständig sichtbar, Regler zeigt die echte Höhe ----
  const hMin = Number(await pg.getAttribute('[data-area-h]', 'min'));
  await pg.locator('[data-area-h]').fill(String(hMin));
  await pg.waitForTimeout(300);
  assert.ok(Number(await pg.inputValue('[data-area-h]')) > hMin, 'Höhe nicht kleiner als die Karte');
  const cut = await pg.evaluate(() => {
    const pc = document.querySelector('.xb-frame .xp-s-canvas .pc'), r = pc.getBoundingClientRect(), q = pc.querySelector('.pc-block[data-kind="card"]').getBoundingClientRect();
    return Math.round(q.bottom - r.bottom);
  });
  assert.ok(cut <= 1, 'Karte im Editor nicht abgeschnitten: ' + cut);

  // ---- Ziehen aus der Leiste in die Vorschau ----
  const n0 = await pg.locator('.xb-frame .xp-s-canvas .pc-item').count();
  await pg.dragAndDrop('[data-el="sticker"]', '.xb-frame .xp-s-canvas .pc', { targetPosition: { x: 60, y: 60 } });
  await pg.waitForFunction((n) => document.querySelectorAll('.xb-frame .xp-s-canvas .pc-item').length === n + 1, n0);

  // ---- Theme wechseln: Elemente in Seitenfarben wechseln mit ----
  await pg.click('[data-tab="design"]');
  await pg.click('[data-preset="paper"]');
  await pg.waitForFunction(() => /background:\s*rgb\(244, 241, 234\)|#f4f1ea/.test(document.querySelector('.xb-frame .xp-s-canvas .pc').getAttribute('style')));

  // ---- Veröffentlichen: gültige Seite, freie Fläche als Abschnitt ----
  await pg.click('[data-publish]');
  await pg.waitForFunction(() => /Veröffentlicht/.test(document.querySelector('[data-status]').textContent));
  const cv = saved.sections.find((s) => s.type === 'canvas');
  assert.ok(cv && cv.props.page.v === 1 && cv.props.page.w === 1080, 'freie Fläche gespeichert');
  const types = cv.props.page.items.map((i) => i.type).sort();
  assert.deepEqual(types, ['block', 'embed', 'icons', 'image', 'shape', 'text', 'text'].sort());
  const head = cv.props.page.items.find((i) => i.id === id);
  assert.equal(head.text, 'Hallo Welt'); assert.equal(head.anim.p, 'bounce'); assert.equal(head.hover, 'glow');
  assert.equal(head.color, '#1c1c1c', 'Textfarbe folgt dem Theme Papier');
  assert.ok(cv.props.page.items.every((i) => /^[a-z0-9]{1,12}$/i.test(i.id)), 'ids wie page_check_v1 sie erwartet');
  assert.ok(cv.props.page.items.find((i) => i.type === 'embed').own === true);

  // ---- Designs: Vorschau, Übernehmen, eigener Inhalt bleibt ----
  await pg.click('[data-tab="designs"]');
  assert.equal(await pg.locator('[data-design]').count(), 21);
  await pg.waitForSelector('[data-thumb="neon"] .xp-page');
  await pg.click('[data-design="portfolio"]');
  await pg.waitForFunction(() => /--xp-bg:#f4f1ea/.test(document.querySelector('.xb-frame .xp-page').getAttribute('style')));
  const order = await pg.locator('.xb-row-main b').allInnerTexts();
  assert.equal(order[0], 'Kopfbereich');
  assert.ok(order.includes('Freie Fläche'), 'eigene freie Fläche bleibt bei Designs ohne eigene');
  assert.match(await pg.locator('.xb-frame .xp-s-showcase').innerText(), /Eigenes Projekt/, 'eigenes Projekt bleibt');
  await pg.click('[data-tab="designs"]');
  await pg.click('[data-design="neon"]'); // ersetzt die Fläche (Rückfrage wird bestätigt)
  await pg.waitForSelector('.xb-frame .xp-s-canvas .pc-ov-aurora');
  assert.match(await pg.locator('.xb-frame .xp-s-canvas').innerText(), /Nico Scheibe/);
  // Beispiel-Einträge wandern nicht von Design zu Design mit
  await pg.click('[data-tab="designs"]');
  await pg.click('[data-design="gruender"]');
  await pg.click('[data-tab="designs"]');
  await pg.click('[data-design="minimal"]');
  await pg.waitForFunction(() => /--xp-bg:#0e0e0e/.test(document.querySelector('.xb-frame .xp-page').getAttribute('style')));
  const kinds = await pg.locator('.xb-row-main b').allInnerTexts();
  assert.ok(!kinds.includes('Zahlen') && !kinds.includes('Werdegang'), 'keine Beispiel-Abschnitte aus früheren Designs: ' + kinds);
  assert.ok(kinds.includes('Showcase'), 'eigener Showcase bleibt: ' + kinds);
  await pg.click('[data-undo]');
  await pg.waitForFunction(() => /--xp-bg:#f6f7f9/.test(document.querySelector('.xb-frame .xp-page').getAttribute('style')));

  // ---- Besucher sehen die Fläche mit Animation, eine leere Fläche gar nicht ----
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico`);
  await pg.waitForSelector('.xp-page .xp-s-canvas .pc:not(.is-edit)');
  assert.equal(await pg.locator(`.xp-s-canvas .pc-item[data-id="${id}"][data-anim="bounce"]`).count(), 1);
  assert.equal(await pg.locator('.xp-s-canvas .pc-item a, .xp-s-canvas .pc-ib[href]').count() > 0, true, 'Links sind echte Links');
  saved = { ...saved, sections: saved.sections.map((s) => (s.type === 'canvas' ? { ...s, props: { page: { ...s.props.page, items: [] } } } : s)) };
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico`);
  await pg.waitForSelector('.xp-page .xp-s-hero');
  assert.equal(await pg.locator('.xp-s-canvas').count(), 0, 'leere Fläche bleibt für Besucher unsichtbar');

  assert.deepEqual(errors, [], 'keine Skriptfehler');
  await browser.close();
  console.log('profil-elemente: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
