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
    assert.equal(await frameEl.getAttribute('sandbox'), 'allow-scripts');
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

  // Erster Start ohne Baukasten: Standard-Abschnitte mit den Angaben aus Karte und Profil
  saved = null; draft = null; paid = true;
  await pg.goto(`${base}/nico`);
  await pg.waitForSelector('.pf--links [data-edit-kit]');
  await pg.click('[data-edit-kit]');
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  assert.deepEqual(await pg.locator('.xb-row-main b').allInnerTexts(), ['Kopfbereich', 'Über mich', 'Biete & Suche', 'Skills', 'Links', 'Aufruf']);
  assert.equal(await pg.locator('[data-publish]').isDisabled(), false, 'neue Seite ist sofort veröffentlichbar');
  assert.match(await pg.locator('.xb-frame .xp-s-about').innerText(), /Ich baue Xyntal am Wochenende/);
  await pg.waitForSelector('.xb-frame .lp-link');

  // „Seite gestalten“ aus /profil und /meine-seite (#gestalten) öffnet ohne freie Seite den Baukasten
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico#gestalten`);
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  assert.equal(await pg.locator('.pe-edit:not([hidden])').count(), 0, 'kein freier Editor');

  assert.deepEqual(errors, [], 'keine Skriptfehler');
  await browser.close();
  console.log('profil-baukasten: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
