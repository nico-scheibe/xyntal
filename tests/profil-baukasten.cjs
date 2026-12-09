// Baukasten der Profilseite (profile-kit.js, profile-builder.js, xp-widget.html): öffentliche Darstellung,
// eigenes CSS nur innerhalb der Seite, abgeschottete Widgets und der Editor – mit nachgebautem Supabase.
// Start: node tests/profil-baukasten.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const links = [{ id: '11111111-1111-1111-1111-111111111111', title: 'Portfolio', url: 'https://example.com', icon: 'globe', active: true, clicks: null }];
const WIDGET = `<p id="out">start</p><script>
  (async () => {
    const out = [];
    try { localStorage.getItem('sb-db-auth-token'); out.push('ls:open'); } catch { out.push('ls:blocked'); }
    try { void parent.document.cookie; out.push('parent:open'); } catch { out.push('parent:blocked'); }
    try { await fetch('https://example.com/'); out.push('fetch:open'); } catch { out.push('fetch:blocked'); }
    document.getElementById('out').textContent = 'ran ' + out.join(' ');
    document.body.insertAdjacentHTML('beforeend', '<div style="height:300px">groß</div>');
  })();
</script>`;
const CSS = [
  '.xp-s-hero .xp-h1 { color: rgb(255, 0, 0); }',
  '@import url("https://evil.example/x.css");',
  'body { outline: 3px solid rgb(0, 0, 255); }',
  'a { color: rgb(0, 255, 0) !important; }',
  '@keyframes spin { to { transform: rotate(1turn); } }',
  '.xp-u-proj { animation: spin 2s infinite; }',
  '.xp-u-proj { background-image: url(https://evil.example/a.png); }',
].join('\n');
const kitPage = { v: 2, theme: { preset: 'midnight', font: 'archivo' }, css: CSS, sections: [
  { id: 'hero0001', type: 'hero', variant: 'split', props: { facts: true, cta: true } },
  { id: 'about001', type: 'about', props: {} },
  { id: 'show0001', type: 'showcase', variant: 'grid', name: 'proj', props: { title: 'Projekte', items: [{ title: 'Xyntal', text: 'Builder OS', url: 'https://xyntal.com', src: '' }, { title: 'Böse', url: 'javascript:alert(1)' }] } },
  { id: 'hide0001', type: 'text', hidden: true, props: { title: 'Geheim', text: 'nicht für Besucher' } },
  { id: 'faq00001', type: 'faq', props: { items: [{ q: 'Wofür?', a: 'Für alles.' }] } },
  { id: 'code0001', type: 'code', props: { title: 'Mein Widget', html: WIDGET } },
  { id: 'cta00001', type: 'cta', bg: 'soft', align: 'center', props: { title: 'Lass uns bauen', action: 'message' } },
] };
const card = { handle: 'nico', name: 'Nico', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt', 'QML'], pitch: 'Ich baue Dinge', user_id: UID, links,
  design: {}, profile: { headline: 'Gründer von Xyntal', about: 'Ich baue Xyntal am Wochenende.', offer: 'Erfahrung', seek: 'Ein Team' } };

const stub = `window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: { user: { id: '${UID}' } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_premium: true } }) }) }) }),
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
  // Startskripte laufen auch im abgeschotteten Widget-Rahmen, dort gibt es keinen Speicher
  const german = (c) => c.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* Widget */ } });
  let saved = kitPage, draft = null, paid = true, publishes = 0;

  // ---- 1. Besucher ohne Konto ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
    await german(ctx);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    // Später angelegte Routen haben Vorrang: zuerst alle übrigen RPCs, dann die Karte
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: kitPage }) }));
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector('.xp-page .xp-s-hero');
    assert.equal(await pg.locator('.xp-page h1').innerText(), 'Nico');
    assert.equal(await pg.locator('.xp-sec').count(), 6, 'ausgeblendeter Abschnitt fehlt für Besucher');
    assert.equal(await pg.locator('text=nicht für Besucher').count(), 0);
    // Theme als Variablen
    assert.match(await pg.locator('.xp-page').getAttribute('style'), /--xp-bg:#0b0f1a/);
    // Schrift mit Anführungszeichen darf das style-Attribut nicht abschneiden
    assert.match(await pg.locator('.xp-page').evaluate((e) => getComputedStyle(e).getPropertyValue('--xp-font')), /Archivo/);
    assert.notEqual(await pg.locator('.xp-page').evaluate((e) => getComputedStyle(e).getPropertyValue('--xp-space').trim()), '', 'Abstände kommen an');
    assert.ok(parseFloat(await pg.locator('.xp-s-hero').evaluate((e) => getComputedStyle(e).paddingLeft)) >= 18, 'Abschnitte haben Rand');
    // Eigenes CSS wirkt in der Seite …
    assert.equal(await pg.locator('.xp-s-hero .xp-h1').evaluate((e) => getComputedStyle(e).color), 'rgb(255, 0, 0)');
    assert.equal(await pg.locator('.xp-flow').evaluate((e) => getComputedStyle(e).outlineColor), 'rgb(0, 0, 255)', 'body zeigt auf die Seitenfläche');
    // … aber nie außerhalb: Kopfzeile, Leiste von Xyntal, body der Website
    assert.notEqual(await pg.locator('body').evaluate((e) => getComputedStyle(e).outlineColor), 'rgb(0, 0, 255)');
    const navLink = pg.locator('header.nav a').first();
    if (await navLink.count()) assert.notEqual(await navLink.evaluate((e) => getComputedStyle(e).color), 'rgb(0, 255, 0)', 'Kopfzeile unberührt');
    assert.notEqual(await pg.locator('.pf-actions--kit .pf-report, .pf-actions--kit a').first().evaluate((e) => getComputedStyle(e).color), 'rgb(0, 255, 0)', 'Melden-Knopf unberührt');
    const css = await pg.locator('style[data-xp-css]').textContent();
    assert.ok(!/evil|@import|url\(/i.test(css), 'kein Nachladen im eigenen CSS: ' + css);
    assert.match(css, /@keyframes xpk-spin/);
    assert.match(css, /animation-name: xpk-spin/);
    // Gefährliche Adressen erscheinen nicht als Link
    assert.equal(await pg.locator('a[href^="javascript:"]').count(), 0);
    assert.equal(await pg.locator('.xp-work[href="https://xyntal.com/"]').count(), 1);
    // Besucher: Kontakt-Knopf im Kopfbereich, Melden in der Leiste
    assert.equal(await pg.locator('.xp-s-hero .xp-cta-row .btn').count(), 1);
    assert.equal(await pg.locator('.pf-actions--kit .pf-report').count(), 1);
    assert.equal(await pg.locator('[data-edit-kit]').count(), 0, 'Gestalten nur für die eigene Seite');
    // Widget: läuft, aber abgeschottet (kein Speicher, keine Elternseite, kein Netz) und meldet seine Höhe
    const frameEl = pg.locator('iframe.xp-widget');
    // Links öffnen in neuem Tab (allow-popups…); nie eigene Herkunft, Umleiten der Seite oder Formulare
    assert.equal(await frameEl.getAttribute('sandbox'), 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
    let text = '';
    for (let i = 0; i < 50 && !/fetch:/.test(text); i++) {
      const fr = pg.frames().find((f) => /\/xp-widget$/.test(f.url()));
      text = fr ? await fr.locator('#out').textContent().catch(() => '') : '';
      await pg.waitForTimeout(100);
    }
    assert.match(text, /ran ls:blocked parent:blocked fetch:blocked/, 'Widget abgeschottet: ' + text);
    await pg.waitForFunction(() => document.querySelector('iframe.xp-widget').offsetHeight > 300);
    const head = await (await pg.request.get(`${base}/xp-widget`)).headers();
    assert.match(head['content-security-policy'] || '', /sandbox allow-scripts.*connect-src 'none'/);
    // Handy: Abschnitte untereinander, nichts ragt heraus
    await pg.setViewportSize({ width: 390, height: 800 });
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= 390), 'keine waagerechte Scrollleiste am Handy');
    await ctx.close();
  }

  // ---- 2. Eigene Seite: Editor über #baukasten ----
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: 'de-DE' });
  await german(ctx);
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('dialog', (d) => d.accept());
  await pg.addInitScript(([uid]) => { try { localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: 9999999999, user: { id: uid } })); } catch { /* Widget */ } }, [UID]);
  await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
  await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: saved }) }));
  await pg.route('**/__rpc/*', async (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop(), args = JSON.parse(r.request().postData() || '{}');
    let body = null;
    if (name === 'get_my_page_state') body = { page: saved, draft, views: 12, versions: 1 };
    else if (name === 'get_my_profile') body = [{ is_premium: paid, is_admin: false }];
    else if (name === 'save_my_page') { saved = args.p_page; draft = null; publishes++; body = saved; }
    else if (name === 'save_my_page_draft') { draft = args.p_page; body = true; }
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });

  await pg.goto(`${base}/nico`);
  await pg.waitForSelector('[data-edit-kit]');
  await pg.click('[data-edit-kit]');
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  assert.equal(await pg.locator('.xb-row').count(), kitPage.sections.length);
  await pg.waitForSelector('.xb-frame .xp-sec');
  assert.equal(await pg.locator('.xb-frame .xp-sec').count(), kitPage.sections.length, 'im Editor auch ausgeblendete Abschnitte');
  assert.equal(await pg.locator('[data-publish]').isDisabled(), true, 'nichts zu veröffentlichen');

  // Abschnitt hinzufügen und bearbeiten
  await pg.click('[data-library]');
  await pg.click('[data-insert="stats"]');
  await pg.waitForSelector('.xb-frame .xp-s-stats');
  await pg.fill('#xb-f-title', 'Meine Zahlen');
  await pg.waitForFunction(() => document.querySelector('.xb-frame .xp-s-stats h2')?.textContent === 'Meine Zahlen');
  await pg.click('[data-variant="cards"]');
  await pg.waitForSelector('.xb-frame .xp-s-stats.xp-v-cards');
  await pg.click('[data-item-add="items"]');
  assert.equal(await pg.locator('.xb-item').count(), 4);
  await pg.click('[data-bg="accent"]');
  await pg.waitForSelector('.xb-frame .xp-s-stats[data-bg="accent"]');
  // Entwurf wird automatisch gespeichert
  await pg.waitForFunction(() => /Entwurf gespeichert/.test(document.querySelector("[data-status]").textContent), null, { timeout: 5000 }).catch(async (e) => { console.log("STATUS", await pg.locator("[data-status]").textContent(), JSON.stringify(draft)); throw e; });
  assert.ok(draft && draft.sections.some((s) => s.type === 'stats' && s.props.title === 'Meine Zahlen'), 'Entwurf enthält den neuen Abschnitt');

  // Theme wechseln, rückgängig, wiederholen
  await pg.click('[data-tab="design"]');
  await pg.click('[data-preset="paper"]');
  await pg.waitForFunction(() => /--xp-bg:#f4f1ea/.test(document.querySelector('.xb-frame .xp-page').getAttribute('style')));
  assert.ok(await pg.locator('.xb-ok').count(), 'Papier ist gut lesbar');
  await pg.click('[data-undo]');
  await pg.waitForFunction(() => /--xp-bg:#0b0f1a/.test(document.querySelector('.xb-frame .xp-page').getAttribute('style')));
  await pg.click('[data-redo]');
  await pg.waitForFunction(() => /--xp-bg:#f4f1ea/.test(document.querySelector('.xb-frame .xp-page').getAttribute('style')));
  // Schlechter Kontrast wird angezeigt
  await pg.locator('[data-color="text"]').evaluate((e) => { e.value = '#f0f0f0'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
  await pg.waitForSelector('.xb-warn');
  await pg.click('[data-colors-reset]');
  await pg.waitForSelector('.xb-ok');

  // Handy-Vorschau
  await pg.click('[data-device="phone"]');
  await pg.waitForFunction(() => document.querySelector('[data-frame]').getBoundingClientRect().width <= 390);

  // Klick in die Vorschau wählt den Abschnitt
  await pg.click('[data-tab="sections"]');
  await pg.locator('.xb-frame .xp-s-faq').click();
  assert.equal(await pg.locator('.xb-panel .xb-h2').innerText(), 'Fragen & Antworten');
  assert.ok(await pg.locator('.xb-frame .xp-s-faq.xb-sel').count());

  // Reihenfolge: zweiten Abschnitt nach oben
  await pg.click('[data-back]');
  const second = await pg.locator('.xb-row').nth(1).getAttribute('data-id');
  await pg.locator('.xb-row').nth(1).locator('[data-move="-1"]').click();
  assert.equal(await pg.locator('.xb-row').first().getAttribute('data-id'), second);

  // Code-Tab zeigt das CSS; Verbotenes wird angezeigt
  await pg.click('[data-tab="code"]');
  assert.equal(await pg.locator('[data-css]').inputValue(), CSS);
  await pg.waitForFunction(() => /entfernt/.test(document.querySelector('[data-css-dropped]').textContent));
  assert.match(await pg.locator('[data-css-bad]').innerText(), /@import/, 'Warnung vor dem Speichern');

  // Veröffentlichen
  await pg.click('[data-publish]');
  await pg.waitForFunction(() => /Veröffentlicht/.test(document.querySelector('[data-status]').textContent));
  assert.equal(publishes, 1);
  assert.equal(saved.v, 2);
  assert.equal(saved.theme.preset, 'paper');
  assert.equal(saved.sections[0].id, second);
  const stats = saved.sections.find((s) => s.type === 'stats');
  assert.equal(stats.variant, 'cards'); assert.equal(stats.bg, 'accent'); assert.equal(stats.props.items.length, 4);
  assert.equal(saved.sections.find((s) => s.type === 'showcase').props.items[1].url, '', 'ungültige Adresse wird beim Speichern geleert');
  assert.equal(await pg.locator('[data-publish]').isDisabled(), true);

  // Ohne Plus: Widget-Abschnitt gesperrt, CSS nicht bearbeitbar
  paid = false;
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico#baukasten`);
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  await pg.click('[data-library]');
  assert.equal(await pg.locator('[data-insert="code"]').isDisabled(), true);
  await pg.click('[data-tab="code"]');
  assert.equal(await pg.locator('[data-css]').isDisabled(), true);

  // Erster Start ohne Baukasten: Auswahl eines Designs (Startauswahl, siehe baukasten-start-handy.cjs);
  // „Klassisch“ ergibt die Standard-Abschnitte mit den Angaben aus Karte und Profil
  saved = null; draft = null; paid = true;
  await pg.goto(`${base}/nico`);
  await pg.waitForSelector('.pf--links [data-edit-kit]');
  await pg.click('[data-edit-kit]');
  await pg.click('[data-start-design="klassisch"]');
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  assert.deepEqual(await pg.locator('.xb-row-main b').allInnerTexts(), ['Kopfbereich', 'Über mich', 'Biete & Suche', 'Skills', 'Links', 'Aufruf']);
  assert.equal(await pg.locator('[data-publish]').isDisabled(), false, 'neue Seite ist sofort veröffentlichbar');
  assert.match(await pg.locator('.xb-frame .xp-s-about').innerText(), /Ich baue Xyntal am Wochenende/);
  await pg.waitForSelector('.xb-frame .lp-link');

  // „Seite gestalten“ aus /profil und /meine-seite (#gestalten) öffnet ohne freie Seite den Baukasten
  await pg.goto('about:blank');
  draft = null;
  await pg.goto(`${base}/nico#gestalten`);
  await pg.waitForSelector('.xb-app:not([hidden]) [data-start-design]');
  assert.equal(await pg.locator('.pe-edit:not([hidden])').count(), 0, 'kein freier Editor');

  // ---- 3. Bisherige freie Seite (Version 1) ----
  // Abgespeckte Seite wie im echten Leben: breit (1920), Texte und Profil-Bausteine, die Karte rechts so weit unten,
  // dass sie (Höhe ergibt sich aus dem Inhalt) über den unteren Rand der Fläche hinauswächst
  const legacy = { v: 1, w: 1920, h: 1040, bg: { color: '#111111', color2: '' }, ov: ['dots', 'vignette'], items: [
    { id: 'glow1', type: 'shape', kind: 'circle', x: 1030, y: 40, w: 560, h: 560, bg: '#ff00b7', bg2: '#111111', o: 0.2, px: 'back' },
    { id: 'stat1', type: 'text', text: '● Offen für Projekte', x: 410, y: 70, w: 300, h: 40, size: 14, weight: 700, align: 'center', color: '#ff8fe8', bg: '#2a1026', radius: 999 },
    { id: 'head1', type: 'text', text: 'Ich baue Dinge.', x: 410, y: 128, w: 640, h: 100, size: 82, weight: 700, color: '#ececec', tfx: 'gradient', c2: '#ff00b7' },
    { id: 'sub1', type: 'text', text: 'Ein kurzer Untertitel über mich.', x: 410, y: 240, w: 620, h: 96, size: 21, color: '#9a9a9a' },
    { id: 'cont1', type: 'contact', text: 'Schreib mir', x: 410, y: 356, w: 210, h: 54, size: 17, bg: '#ff00b7', color: '#111111', radius: 999 },
    { id: 'btn1', type: 'button', text: 'Website', url: 'https://example.com', x: 636, y: 356, w: 240, h: 54, size: 17, bg: '#1a1a1a', color: '#ececec', radius: 999 },
    { id: 'cd1', type: 'countdown', text: 'Bis zum Start', date: '2030-12-31T23:59', x: 410, y: 450, w: 640, h: 120, size: 40, color: '#ececec', bg: '#1a1a1a', radius: 20 },
    { id: 'about1', type: 'block', kind: 'about', x: 410, y: 610, w: 640, h: 180 },
    { id: 'offer1', type: 'block', kind: 'offer', x: 410, y: 810, w: 310, h: 200 },
    { id: 'seek1', type: 'block', kind: 'seek', x: 740, y: 810, w: 310, h: 200 },
    { id: 'card1', type: 'block', kind: 'card', x: 1110, y: 560, w: 400, h: 630 },
    { id: 'icons1', type: 'icons', x: 1110, y: 300, w: 400, h: 56, size: 22, color: '#ececec', bg: '#1a1a1a', radius: 999 },
    { id: 'cnt1', type: 'counter', text: 'Aufrufe', x: 1110, y: 180, w: 400, h: 110, size: 36, color: '#ececec', bg: '#1a1a1a', radius: 20 },
  ] };
  // Karte (und alle Bausteine) liegen komplett in der Fläche, die Fläche ragt nicht aus ihrem Rahmen
  const inside = (scope) => pg.evaluate((sel) => {
    const pc = document.querySelector(`${sel} .pc`), r = pc.getBoundingClientRect();
    return [...pc.querySelectorAll(':scope > .pc-block')].map((b) => { const q = b.getBoundingClientRect(); return { kind: b.dataset.kind, out: Math.round(q.bottom - r.bottom) }; }).filter((x) => x.out > 1);
  }, scope);
  const fits = (sel) => pg.evaluate((s) => {
    const frame = document.querySelector(s), f = frame.getBoundingClientRect(), w = frame.querySelector('.pc-wrap').getBoundingClientRect();
    return { left: w.left >= f.left - 1, right: w.right <= f.right + 1, scroll: frame.scrollWidth <= frame.clientWidth + 1, width: w.width };
  }, sel);
  saved = legacy; draft = null; paid = true;

  // Öffentliche freie Seite: „Gestalten“ führt in den Baukasten, kein eigener „Baukasten“-Knopf mehr; Karte nicht abgeschnitten
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico`);
  await pg.waitForSelector('.pf--custom .pc-block[data-kind="card"] .my-card');
  assert.equal(await pg.locator('.pf--custom [data-edit-kit]').count(), 1, 'Gestalten öffnet den Baukasten');
  assert.match(await pg.locator('.pf--custom [data-edit-kit]').innerText(), /Gestalten/);
  assert.equal(await pg.locator('.pf--custom [data-edit-page]').count(), 0, 'kein Knopf direkt in den freien Editor');
  await pg.waitForFunction(() => document.querySelector('.pf--custom .pc').style.minHeight !== '', null, { timeout: 3000 });
  assert.deepEqual(await inside('.pf--custom'), [], 'freie Seite: Bausteine ragen nicht unten heraus');

  // #gestalten öffnet auch mit freier Seite den Baukasten, die Seite steckt als Freie Fläche darin
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico#gestalten`);
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  assert.equal(await pg.locator('.pe-edit:not([hidden])').count(), 0, 'kein freier Editor');
  assert.deepEqual(await pg.locator('.xb-row-main b').allInnerTexts(), ['Freie Fläche']);
  await pg.waitForSelector('.xb-legacy [data-rebuild]');
  assert.match(await pg.locator('.xb-legacy').innerText(), /steckt in einer „Freien Fläche“/);
  await pg.waitForSelector('.xb-frame .pc-block[data-kind="card"] .my-card');
  // Desktop-Vorschau: Fläche bleibt im Rahmen, Karte vollständig
  await pg.waitForTimeout(400);
  let fit = await fits('[data-frame]');
  assert.ok(fit.left && fit.right && fit.scroll, 'Desktop-Vorschau: Fläche im Rahmen ' + JSON.stringify(fit));
  // Am Desktop zeigt der Baukasten die Fläche im Bearbeiten-Modus; sie wächst wie für Besucher mit, die Karte ist ganz zu sehen
  assert.equal(await pg.locator('.xb-frame .pc.is-edit').count(), 1, 'Desktop-Vorschau: Fläche bearbeitbar');
  assert.deepEqual(await inside('.xb-frame'), [], 'Desktop-Vorschau: Karte liegt in der Fläche');
  // Höhengriff an der sichtbaren Unterkante der Fläche
  const grip = await pg.evaluate(() => { const g = document.querySelector('[data-hgrip]'), pc = document.querySelector('.xb-frame .pc'); return g && pc ? Math.round(g.getBoundingClientRect().top + 7 - pc.getBoundingClientRect().bottom) : null; });
  assert.ok(grip !== null && Math.abs(grip) <= 2, 'Höhengriff an der Unterkante: ' + grip);
  // Handy-Vorschau: Fläche so breit wie das Handy, Elemente gestapelt statt winzig
  await pg.click('[data-device="phone"]');
  await pg.waitForFunction(() => document.querySelector('[data-frame]').getBoundingClientRect().width <= 390);
  await pg.waitForTimeout(400);
  fit = await fits('[data-frame]');
  assert.ok(fit.left && fit.right && fit.scroll && fit.width > 300, 'Handy-Vorschau: Fläche im Rahmen ' + JSON.stringify(fit));
  assert.equal(await pg.locator('.xb-frame .pc').evaluate((e) => getComputedStyle(e).display), 'flex', 'Handy-Vorschau: gestapelt');
  assert.deepEqual(await inside('.xb-frame'), [], 'Handy-Vorschau: Karte liegt in der Fläche');
  const cardBox = await pg.locator('.xb-frame .pc-block[data-kind="card"]').boundingBox(), frameBox = await pg.locator('[data-frame]').boundingBox();
  assert.ok(cardBox.x >= frameBox.x - 1 && cardBox.x + cardBox.width <= frameBox.x + frameBox.width + 1, 'Handy-Vorschau: Karte nicht seitlich abgeschnitten');
  await pg.click('[data-device="desktop"]');

  // Detail der Freien Fläche: Weg in den freien Editor
  await pg.click('[data-open]');
  await pg.waitForSelector('.xb-panel [data-free-edit]');
  await pg.click('[data-back]');

  // „Mit Abschnitten neu aufbauen“: Standard-Abschnitte, alte Fläche ausgeblendet am Ende, rückgängig machbar
  await pg.click('[data-rebuild]');
  await pg.waitForFunction(() => document.querySelectorAll('.xb-row').length === 8);
  assert.deepEqual(await pg.locator('.xb-row-main b').allInnerTexts(), ['Kopfbereich', 'Über mich', 'Biete & Suche', 'Skills', 'Belegt in Xyntal', 'Links', 'Aufruf', 'Freie Fläche']);
  assert.match(await pg.locator('.xb-row').last().innerText(), /ausgeblendet/);
  assert.equal(await pg.locator('.xb-legacy').count(), 0, 'Hinweis verschwindet');
  await pg.waitForSelector('.xb-frame .xp-s-canvas.is-hidden');
  await pg.click('[data-undo]');
  await pg.waitForFunction(() => document.querySelectorAll('.xb-row').length === 1);
  await pg.click('[data-redo]');
  await pg.waitForFunction(() => document.querySelectorAll('.xb-row').length === 8);
  await pg.click('[data-publish]');
  await pg.waitForFunction(() => /Veröffentlicht/.test(document.querySelector('[data-status]').textContent));
  assert.equal(saved.v, 2);
  assert.deepEqual(saved.sections.map((s) => s.type), ['hero', 'about', 'duo', 'skills', 'proof', 'links', 'cta', 'canvas']);
  assert.equal(saved.sections[7].hidden, true, 'alte Fläche ausgeblendet gespeichert');
  assert.equal(saved.sections[7].props.page.items.length, legacy.items.length, 'alte Fläche vollständig erhalten');

  // Gespeicherte Kit-Seite nur aus Freier Fläche: Hinweis erscheint auch dort; Besucher sehen die Karte vollständig
  saved = { v: 2, theme: { preset: 'xyntal' }, css: '', sections: [{ id: 'canv0001', type: 'canvas', props: { page: legacy } }] }; draft = null;
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico`);
  await pg.waitForSelector('.pf--kit .pc-block[data-kind="card"] .my-card');
  await pg.waitForFunction(() => document.querySelector('.pf--kit .pc').style.minHeight !== '', null, { timeout: 3000 });
  assert.deepEqual(await inside('.pf--kit'), [], 'Kit-Seite: Karte liegt in der Fläche');
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico#baukasten`);
  await pg.waitForSelector('.xb-legacy [data-rebuild]');

  // Freier Editor (#frei) führt über Extras zurück in den Baukasten
  saved = legacy; draft = null;
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico#frei`);
  await pg.waitForSelector('.pc.is-edit .pc-item');
  await pg.click('[data-add="extras"]');
  await pg.click('[data-to-kit]');
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  assert.match(pg.url(), /#baukasten$/);

  // Rundweg: Freie Fläche einer veröffentlichten Baukasten-Seite im freien Editor bearbeiten und veröffentlichen
  saved = { v: 2, theme: { preset: 'midnight' }, css: '', sections: [
    { id: 'hero0001', type: 'hero', props: { facts: true, cta: true } },
    { id: 'canv0001', type: 'canvas', hidden: true, props: { page: legacy } },
  ] };
  draft = null; publishes = 0;
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico#baukasten`);
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  await pg.click('[data-open="canv0001"]');
  await pg.click('[data-free-edit]');
  await pg.waitForSelector('.pc.is-edit .pc-item');
  assert.match(pg.url(), /#frei$/);
  assert.equal(await pg.locator('.pc.is-edit .pc-item').count(), legacy.items.length, 'Editor zeigt die Elemente der Fläche');
  assert.match(await pg.locator('[data-kit-note]').innerText(), /Freie Fläche deiner Baukasten-Seite/);
  assert.match(await pg.locator('[data-kit-note]').innerText(), /für Besucher ausgeblendet/, 'ausgeblendete Fläche wird genannt');
  const hb = await pg.locator('.pc-item[data-id="head1"]').boundingBox();
  await pg.mouse.move(hb.x + 20, hb.y + 20); await pg.mouse.down(); await pg.mouse.move(hb.x + 20, hb.y + 120, { steps: 6 }); await pg.mouse.up();
  await pg.keyboard.press('Escape');
  // Entwurf ist die ganze Baukasten-Seite, nicht die nackte Fläche
  await pg.waitForFunction(() => document.querySelector('[data-status]').textContent.includes('Entwurf gespeichert'), null, { timeout: 8000 });
  assert.equal(draft.v, 2, 'Entwurf bleibt eine Baukasten-Seite');
  assert.deepEqual(draft.sections.map((s) => s.type), ['hero', 'canvas']);
  await pg.click('[data-save]');
  await pg.waitForFunction(() => document.querySelector('[data-status]').textContent.includes('Veröffentlicht'));
  assert.equal(publishes, 1);
  assert.equal(saved.v, 2, 'gespeichert bleibt eine Baukasten-Seite');
  assert.equal(saved.theme.preset, 'midnight', 'Theme unberührt');
  assert.deepEqual(saved.sections.map((s) => s.type), ['hero', 'canvas'], 'Kopfbereich bleibt');
  const head1 = saved.sections[1].props.page.items.find((i) => i.id === 'head1');
  assert.equal(saved.sections[1].props.page.items.length, legacy.items.length);
  assert.equal(saved.sections[1].hidden, true, 'Fläche bleibt ausgeblendet');
  assert.ok(head1.y > legacy.items.find((i) => i.id === 'head1').y + 20, 'Änderung steckt in der Fläche: y=' + head1.y);
  // „Fertig“ führt zurück in den Baukasten
  await pg.click('[data-done]');
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  assert.match(pg.url(), /#baukasten$/);

  // Entwurf ohne Freie Fläche neben veröffentlichter Seite mit Fläche: nie auf die veröffentlichte Seite ausweichen.
  // Rückfrage im Baukasten und Verhalten des freien Editors folgen derselben Regel.
  const dialogs = [];
  pg.on('dialog', (d) => dialogs.push(d.message()));
  const kitWithCanvas = { v: 2, theme: { preset: 'xyntal' }, css: '', sections: [{ id: 'hero0001', type: 'hero', props: {} }, { id: 'canv0001', type: 'canvas', props: { page: legacy } }] };
  saved = kitWithCanvas;
  draft = { v: 2, theme: { preset: 'xyntal' }, css: '', sections: [{ id: 'hero0001', type: 'hero', props: {} }] };
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico#baukasten`);
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  assert.deepEqual(await pg.locator('.xb-row-main b').allInnerTexts(), ['Kopfbereich'], 'Baukasten zeigt den Entwurf');
  await pg.click('[data-more]');
  dialogs.length = 0;
  await pg.click('[data-free]');
  await pg.waitForSelector('.pc.is-edit .pc-item');
  assert.match(dialogs[0] || '', /keine Freie Fläche – sobald du dort etwas änderst, ersetzt das deinen Baukasten-Entwurf/, 'Rückfrage passt zum Verhalten: ' + dialogs[0]);
  assert.equal(await pg.locator('[data-kit-note]').count(), 0, 'kein Baukasten-Modus');
  assert.notEqual(await pg.locator('.pc.is-edit .pc-item').count(), legacy.items.length, 'veröffentlichte Fläche nicht geladen');
  assert.equal(draft.sections.length, 1, 'Entwurf unverändert');
  // Entwurf der freien Seite (Version 1) neben veröffentlichter Baukasten-Seite: der Entwurf wird geladen
  draft = { w: 480, h: 400, items: [{ id: 'd1', type: 'text', text: 'Entwurf', x: 40, y: 40, w: 300, h: 60 }] };
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico#frei`);
  await pg.waitForSelector('.pc.is-edit .pc-item');
  assert.equal(await pg.locator('[data-kit-note]').count(), 0);
  assert.equal(await pg.locator('.pc.is-edit .pc-item').count(), 1, 'Entwurf der freien Seite geladen');
  // Mit Fläche im Entwurf: andere Rückfrage, Baukasten-Modus
  draft = null;
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico#baukasten`);
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  await pg.click('[data-more]');
  dialogs.length = 0;
  await pg.click('[data-free]');
  await pg.waitForSelector('[data-kit-note]');
  assert.match(dialogs[0] || '', /bearbeitest du die Freie Fläche/);

  assert.deepEqual(errors, [], 'keine Skriptfehler');
  await browser.close();
  console.log('profil-baukasten: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
