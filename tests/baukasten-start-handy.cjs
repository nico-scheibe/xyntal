// Baukasten: Start in 60 Sekunden (Startauswahl eines Designs, Beispielinhalte nie öffentlich, Erfolgsleiste,
// „Neu beginnen mit einem Design“) und der Editor am Handy (≤ 600 px: Bottom-Sheet, untere Leiste, 44-px-Ziele).
// Start: node tests/baukasten-start-handy.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const links = [{ id: '11111111-1111-1111-1111-111111111111', title: 'Portfolio', url: 'https://example.com', icon: 'globe', active: true, clicks: null }];
const card = { handle: 'nico', name: 'Nico Scheibe', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt', 'QML'], pitch: 'Ich baue Dinge', user_id: UID, links,
  design: {}, profile: { headline: 'Gründer von Xyntal', about: 'Ich baue Xyntal am Wochenende.', offer: 'Erfahrung', seek: 'Ein Team' } };
const legacy = { v: 1, w: 1080, h: 600, bg: { color: '#111111', color2: '' }, items: [
  { id: 'head1', type: 'text', text: 'Ich baue Dinge.', x: 80, y: 100, w: 640, h: 100, size: 60, weight: 700, color: '#ececec' },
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
  let saved = null, draft = null, calls = [];

  async function setup(ctx, opt = {}) {
    await ctx.addInitScript(([uid]) => {
      try { localStorage.setItem('xyntal-lang', 'de'); localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: 9999999999, user: { id: uid } })); } catch { /* Widget */ }
    }, [UID]);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    pg.on('dialog', (d) => { pg.lastDialog = d.message(); d.accept(); });
    await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
    if (opt.noDesigns) await pg.route('**/profile-designs.js*', (r) => r.fulfill({ status: 404, body: '' }));
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: saved }) }));
    await pg.route('**/__rpc/*', async (r) => {
      const name = new URL(r.request().url()).pathname.split('/').pop(), args = JSON.parse(r.request().postData() || '{}');
      calls.push(name);
      let body = null;
      if (name === 'get_my_page_state') body = { page: saved, draft, views: 0, versions: 0 };
      else if (name === 'get_my_profile') body = [{ is_premium: false, is_admin: false }];
      else if (name === 'save_my_page') { saved = args.p_page; draft = null; body = saved; }
      else if (name === 'save_my_page_draft') { draft = args.p_page; body = true; }
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    });
    return pg;
  }
  const openKit = async (pg) => { await pg.goto('about:blank'); await pg.goto(`${base}/nico#baukasten`); await pg.waitForSelector('.xb-app:not([hidden])'); };
  const rowNotes = (pg) => pg.locator('.xb-row').evaluateAll((rows) => rows.map((r) => `${r.querySelector('b').textContent}: ${r.querySelector('small').textContent}`));
  const visible = (pg, sel) => pg.locator(sel).evaluate((e) => !!(e.offsetWidth || e.offsetHeight) && getComputedStyle(e).visibility !== 'hidden');

  // ================= Desktop =================
  {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: 'de-DE' });
    const pg = await setup(ctx);

    // ---- Startauswahl nur ohne Seite und ohne Entwurf; füllt die Fläche, Kopfzeile nur Fertig + Titel ----
    await openKit(pg);
    await pg.waitForSelector('.xb-start:not([hidden]) [data-start-design]');
    assert.equal(await pg.locator('.xb-start-h').innerText(), 'Wie soll deine Seite aussehen?');
    assert.match(await pg.locator('.xb-start').innerText(), /wir füllen es mit deinen Angaben aus Karte und Profil/);
    assert.equal(await pg.locator('[data-start-design]').count(), 21);
    assert.equal(await visible(pg, '[data-close]'), true);
    assert.equal(await visible(pg, '.xb-title'), true);
    for (const sel of ['[data-publish]', '[data-undo]', '.xb-top .xb-seg:not(.xb-lang)', '[data-more]', '.xb-body', '.xb-bar']) assert.equal(await visible(pg, sel), false, `in der Startauswahl verborgen: ${sel}`);
    // 3 Spalten mit Name und Beschreibung; Kachel in Designfarbe, dann echte Vorschau mit eigenen Daten
    const cols = await pg.locator('.xb-start .xb-dzs').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
    assert.equal(cols, 3, 'Desktop: 3 Spalten');
    assert.equal(await visible(pg, '[data-start-design="klassisch"] .xb-dz-text small'), true, 'Desktop: Beschreibung sichtbar');
    assert.match(await pg.locator('[data-start-design="klassisch"] .xb-dz-text small').innerText(), /Seriös und klar/);
    await pg.waitForSelector('[data-thumb="tech"] .xp-page');
    assert.match(await pg.locator('[data-thumb="klassisch"]').innerText(), /Nico Scheibe/, 'Vorschau mit eigenem Namen');

    // ---- „Fertig“ ohne Wahl: nichts angelegt, nächstes Mal wieder die Auswahl ----
    calls = [];
    await pg.click('[data-close]');
    await pg.waitForURL(/\/nico$/);
    await pg.waitForTimeout(300);
    assert.ok(!calls.includes('save_my_page_draft') && !calls.includes('save_my_page'), 'nichts gespeichert: ' + calls);
    assert.equal(saved, null); assert.equal(draft, null);
    await openKit(pg);
    await pg.waitForSelector('[data-start-design]');

    // ---- Ein Tipp: fertige Seite mit eigenen Daten, Beispiele ausgeblendet, Erfolgsleiste ----
    await pg.click('[data-start-design="gruender"]');
    await pg.waitForSelector('.xb-start', { state: 'hidden' });
    await pg.waitForSelector('.xb-row');
    assert.equal(await pg.locator('[data-tab="sections"]').getAttribute('aria-selected'), 'true', 'Reiter Abschnitte');
    assert.match(await pg.locator('.xb-frame .xp-s-hero').innerText(), /Nico Scheibe/);
    assert.match(await pg.locator('[data-done]').innerText(), /Deine Seite ist fertig\./);
    assert.match(await pg.locator('[data-done]').innerText(), /Abschnitte mit Beispieltext bleiben ausgeblendet/);
    const notes = await rowNotes(pg);
    for (const n of ['Zahlen', 'Werdegang', 'Fragen & Antworten']) assert.ok(notes.includes(`${n}: Beispiel · ausgeblendet`), `${n} als Beispiel ausgeblendet: ${notes}`);
    assert.ok(notes.some((x) => /^Kopfbereich: (?!.*ausgeblendet)/.test(x)), 'Kopfbereich sichtbar');
    assert.equal(await pg.locator('.xb-frame .xp-s-stats.is-hidden').count(), 1);
    assert.equal(await pg.locator('[data-undo]').isDisabled(), true, 'erster Start ist kein Schritt im Verlauf');
    assert.equal(await pg.locator('[data-publish]').isDisabled(), false);
    // Entwurf wird automatisch gespeichert, Beispiele darin ausgeblendet
    await pg.waitForFunction(() => /Entwurf gespeichert/.test(document.querySelector('[data-status]').textContent), null, { timeout: 5000 });
    assert.equal(draft.sections.find((s) => s.type === 'stats').hidden, true);
    // „Erst anpassen“ schließt die Leiste
    await pg.click('[data-done-close]');
    assert.equal(await pg.locator('[data-done]').isHidden(), true);

    // ---- Erste Inhaltsänderung blendet das Beispiel ein ----
    await pg.locator('.xb-row', { hasText: 'Zahlen' }).locator('[data-open]').click();
    assert.equal(await pg.locator('[data-hidden]').isChecked(), true);
    await pg.fill('[data-f="items.0.value"]', '7');
    await pg.waitForFunction(() => /Abschnitt ist jetzt für Besucher sichtbar/.test(document.querySelector('[data-status]').textContent));
    assert.equal(await pg.locator('[data-hidden]').isChecked(), false);
    await pg.click('[data-back]');
    const notes2 = await rowNotes(pg);
    assert.ok(notes2.includes('Zahlen: Kacheln'), 'Zahlen sichtbar: ' + notes2);
    assert.ok(notes2.includes('Werdegang: Beispiel · ausgeblendet'));
    await pg.click('[data-publish]');
    await pg.waitForFunction(() => /Veröffentlicht/.test(document.querySelector('[data-status]').textContent));
    const byType = (t) => saved.sections.find((s) => s.type === t);
    assert.equal(byType('stats').hidden, false); assert.equal(byType('stats').props.items[0].value, '7');
    assert.equal(byType('timeline').hidden, true, 'Beispiel bleibt unveröffentlicht'); assert.equal(byType('faq').hidden, true);

    // Besucher sehen die Beispiele nicht
    await pg.goto('about:blank');
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector('.xp-page .xp-s-stats');
    assert.equal(await pg.locator('.xp-s-timeline, .xp-s-faq').count(), 0, 'Beispiele nie öffentlich');

    // ---- Mit veröffentlichter Seite keine Startauswahl; Reiter „Vorlagen“ blendet Beispiele ebenso aus ----
    await openKit(pg);
    await pg.waitForSelector('.xb-row');
    assert.equal(await pg.locator('.xb-start').isHidden(), true, 'keine Startauswahl bei bestehender Seite');
    await pg.click('[data-tab="designs"]');
    await pg.click('[data-design="portfolio"]');
    await pg.waitForFunction(() => /--xp-bg:#f4f1ea/.test(document.querySelector('.xb-frame .xp-page').getAttribute('style')));
    const notes3 = await rowNotes(pg);
    assert.ok(notes3.includes('Werdegang: Beispiel · ausgeblendet'), 'Vorlagen: Werdegang ausgeblendet: ' + notes3);
    assert.ok(notes3.includes('Showcase: Beispiel · ausgeblendet'), 'Vorlagen: Showcase ausgeblendet: ' + notes3);
    assert.ok(notes3.some((x) => /^Zahlen: (?!.*ausgeblendet)/.test(x)), 'eigene Zahlen bleiben sichtbar: ' + notes3);
    assert.equal(await pg.locator('[data-done]').isHidden(), true, 'Vorlagen-Reiter ohne Erfolgsleiste');

    // ---- Menü „Neu beginnen mit einem Design“ ----
    await pg.click('[data-more]');
    assert.equal(await pg.locator('[data-starter]').innerText(), 'Neu beginnen mit einem Design');
    assert.equal(await visible(pg, '[data-redo-m]'), false, 'Wiederholen im Menü nur am Handy');
    await pg.click('[data-starter]');
    assert.equal(pg.lastDialog, 'Neu beginnen? Deine eigenen Texte, Projekte und Zahlen bleiben erhalten. Rückgängig ist möglich.');
    await pg.waitForSelector('.xb-start:not([hidden]) [data-start-design]');
    // „Fertig“ führt hier zurück in den Editor, nichts geändert
    await pg.click('[data-close]');
    await pg.waitForSelector('.xb-start', { state: 'hidden' });
    assert.deepEqual(await rowNotes(pg), notes3);
    await pg.click('[data-more]');
    await pg.click('[data-starter]');
    await pg.click('[data-start-design="minimal"]');
    await pg.waitForFunction(() => /--xp-bg:#0e0e0e/.test(document.querySelector('.xb-frame .xp-page').getAttribute('style')));
    assert.ok((await rowNotes(pg)).some((x) => /^Zahlen/.test(x)), 'eigene Zahlen bleiben erhalten');
    assert.match(await pg.locator('[data-done]').innerText(), /Deine Seite ist fertig/);
    await pg.click('[data-undo]');
    await pg.waitForFunction(() => /--xp-bg:#f4f1ea/.test(document.querySelector('.xb-frame .xp-page').getAttribute('style')));
    // „Jetzt veröffentlichen“ in der Erfolgsleiste
    await pg.click('[data-done-publish]');
    await pg.waitForFunction(() => /Veröffentlicht/.test(document.querySelector('[data-status]').textContent));
    assert.equal(await pg.locator('[data-done]').isHidden(), true);
    assert.equal(saved.theme.preset, 'paper');

    // ---- Desktop unverändert: alle Reiter, Gerätewahl, keine Handy-Teile ----
    assert.equal(await visible(pg, '.xb-tabs'), true);
    assert.equal(await pg.locator('.xb-tabs [data-tab]').count(), 6);
    assert.equal(await visible(pg, '.xb-top .xb-seg:not(.xb-lang)'), true);
    assert.equal(await visible(pg, '[data-redo]'), true);
    for (const sel of ['.xb-bar', '[data-grip]', '[data-toast]']) assert.equal(await pg.locator(sel).evaluate((e) => getComputedStyle(e).display), 'none', `Desktop ohne ${sel}`);
    assert.equal(Math.round((await pg.locator('.xb-side').boundingBox()).width), 384, 'Seitenleiste wie bisher');
    assert.equal(await pg.locator('.xb-row').first().getAttribute('draggable'), 'true');

    // ---- Bisherige freie Seite: keine Auswahl, weiter als Freie Fläche ----
    saved = legacy; draft = null;
    await openKit(pg);
    await pg.waitForSelector('.xb-row');
    assert.equal(await pg.locator('.xb-start').isHidden(), true);
    assert.deepEqual(await pg.locator('.xb-row-main b').allInnerTexts(), ['Freie Fläche']);

    // ---- Keine Karte: Hinweis und Weg zur Karte ----
    await pg.evaluate(() => {
      const host = document.createElement('div'); host.id = 'nocard'; document.body.append(host);
      window.XyntalProfileBuilder.open(host, { card: null, ctx: () => ({}) });
    });
    await pg.waitForSelector('#nocard .xb-start:not([hidden]) a[href="/meine-karte"]');
    assert.match(await pg.locator('#nocard .xb-start').innerText(), /Deine Seite baut auf deiner Karte auf\. Leg sie zuerst an – das dauert eine Minute\./);
    assert.equal(await pg.locator('#nocard [data-start-design]').count(), 0);
    await ctx.close();
  }

  // ---- Vorlagen nicht ladbar: Standard-Abschnitte als Ausweg ----
  {
    saved = null; draft = null;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
    const pg = await setup(ctx, { noDesigns: true });
    await openKit(pg);
    await pg.waitForSelector('[data-start-default]');
    assert.match(await pg.locator('.xb-start').innerText(), /Vorlagen konnten nicht geladen werden/);
    await pg.click('[data-start-default]');
    await pg.waitForSelector('.xb-row');
    assert.deepEqual(await pg.locator('.xb-row-main b').allInnerTexts(), ['Kopfbereich', 'Über mich', 'Biete & Suche', 'Skills', 'Belegt in Xyntal', 'Links', 'Aufruf']);
    await ctx.close();
  }

  // ================= Handy 375 × 812 =================
  {
    saved = null; draft = null;
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'de-DE', hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const pg = await setup(ctx);
    await openKit(pg);
    await pg.waitForSelector('[data-start-design]');
    // Startauswahl: 2 Spalten, nur Name, Vorschau in Handy-Darstellung
    assert.equal(await pg.locator('.xb-start .xb-dzs').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length), 2);
    assert.equal(await visible(pg, '[data-start-design="klassisch"] .xb-dz-text small'), false, 'Handy: nur Name');
    await pg.waitForSelector('[data-thumb="gruender"] .xb-dz-scale .xp-page');
    assert.equal(await pg.locator('[data-thumb="gruender"] .xb-dz-scale').evaluate((e) => e.style.width), '390px');
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= 375), 'Startauswahl ohne waagerechtes Scrollen');
    await pg.tap('[data-start-design="gruender"]');
    await pg.waitForSelector('[data-done]:not([hidden])');

    // Kopfzeile: Fertig | Baukasten | Rückgängig | ⋯ | Veröffentlichen; kein Umschalter, Vorschau immer Handy
    for (const sel of ['[data-close]', '.xb-title', '[data-undo]', '[data-more]', '[data-publish]']) assert.equal(await visible(pg, sel), true, `Kopfzeile zeigt ${sel}`);
    for (const sel of ['.xb-top .xb-seg:not(.xb-lang)', '[data-redo]', '[data-status]', '.xb-tabs']) assert.equal(await visible(pg, sel), false, `Kopfzeile ohne ${sel}`);
    assert.equal(await pg.locator('[data-frame]').getAttribute('data-device'), 'phone');
    const top = await pg.locator('.xb-top').boundingBox();
    assert.ok(top.height <= 64, 'Kopfzeile einzeilig: ' + top.height);
    // Untere Leiste: 56 px, Vorlagen · Abschnitte · Design
    const barBox = await pg.locator('.xb-bar').boundingBox();
    assert.equal(Math.round(barBox.height), 56); assert.equal(Math.round(barBox.y + barBox.height), 812);
    assert.deepEqual(await pg.locator('.xb-bar button').allInnerTexts(), ['KI', 'Vorlagen', 'Abschnitte', 'Design']);
    // Vorschau volle Höhe, Sheet zu
    assert.equal(await visible(pg, '.xb-side'), false, 'Sheet zu');
    const stage = await pg.locator('.xb-stage').boundingBox();
    assert.ok(stage.y + stage.height >= 812 - 1 && stage.y <= top.height + 1, 'Vorschau volle Höhe');
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= 375), 'Editor ohne waagerechtes Scrollen');

    // 44-px-Ziele: alles Bedienbare, das gerade zu sehen ist (Vorschaubilder der Designs sind inert)
    const small = (scope) => pg.evaluate((sc) => [...document.querySelectorAll(sc)].flatMap((root) => [...root.querySelectorAll('button, a, select, input:not([type=checkbox]):not([type=file]):not([type=color]), textarea, label.xb-check, label.xb-btn, label.xb-color')])
      .filter((e) => e.offsetWidth && e.offsetHeight && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert]'))
      .map((e) => { const r = e.getBoundingClientRect(); return { el: (e.dataset && Object.keys(e.dataset)[0]) || e.className || e.tagName, w: Math.round(r.width), h: Math.round(r.height) }; })
      .filter((x) => x.w < 44 || x.h < 44), scope);
    assert.deepEqual(await small('.xb-top, .xb-bar, [data-done]'), [], 'Kopfzeile/Leiste: 44 px');

    // Reiter-Tipp öffnet das Sheet bei 60 %, Griff da, Liste mit Pfeil-Hinweis, kein Ziehen
    await pg.tap('[data-bar-tab="sections"]');
    await pg.waitForFunction(() => document.querySelector('.xb-app').dataset.sheet === '60');
    await pg.waitForTimeout(350);
    let side = await pg.locator('.xb-side').boundingBox();
    assert.ok(Math.abs(side.height - 0.6 * 812) < 4, 'Sheet 60 %: ' + side.height);
    assert.equal(Math.round(side.y + side.height), 812 - 56, 'Sheet über der Leiste');
    assert.equal(await pg.locator('[data-bar-tab="sections"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await visible(pg, '[data-grip]'), true);
    assert.match(await pg.locator('.xb-panel .xb-hint').first().innerText(), /Ordne Abschnitte mit den Pfeilen\. Tipp auf einen Abschnitt, um ihn zu bearbeiten\./);
    assert.equal(await pg.locator('.xb-row').first().getAttribute('draggable'), 'false');
    assert.equal(await visible(pg, '.xb-row .xb-grip >> nth=0'), false);
    assert.deepEqual(await small('.xb-side'), [], 'Liste: 44 px');
    // Sortieren mit Pfeilen
    const first = await pg.locator('.xb-row-main b').allInnerTexts();
    await pg.locator('.xb-row').nth(1).locator('[data-move="-1"]').tap();
    const moved = await pg.locator('.xb-row-main b').allInnerTexts();
    assert.equal(moved[0], first[1]);
    await pg.tap('[data-undo]');
    // Erneuter Tipp schließt
    await pg.tap('[data-bar-tab="sections"]');
    await pg.waitForFunction(() => !document.querySelector('.xb-app').dataset.sheet);

    // Tipp auf einen Abschnitt in der Vorschau öffnet das Sheet mit dessen Panel
    await pg.locator('.xb-frame .xp-s-duo').tap();
    await pg.waitForFunction(() => document.querySelector('.xb-app').dataset.sheet === '60');
    assert.equal(await pg.locator('.xb-panel .xb-h2').innerText(), 'Biete & Suche');
    await pg.waitForTimeout(350);
    assert.deepEqual(await small('.xb-side'), [], 'Abschnitt-Panel: 44 px');
    // Fokus in einem Textfeld → 92 %
    await pg.locator('.xb-panel .xb-fields [data-f]:is(input, textarea)').first().focus();
    await pg.waitForFunction(() => document.querySelector('.xb-app').dataset.sheet === '92');
    await pg.waitForTimeout(350);
    side = await pg.locator('.xb-side').boundingBox();
    assert.ok(Math.abs(side.height - (0.92 * 812 - 56)) < 4, 'Sheet 92 %: ' + side.height);
    await pg.locator('.xb-panel .xb-fields [data-f]:is(input, textarea)').first().blur();
    // Griff runterziehen: 92 → 60 → zu; hochziehen: 92
    const drag = async (dy) => {
      const g = await pg.locator('[data-grip]').boundingBox(), x = g.x + g.width / 2, y = g.y + g.height / 2;
      await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x, y + dy / 2); await pg.mouse.move(x, y + dy); await pg.mouse.up();
      await pg.waitForTimeout(300);
    };
    await drag(120);
    assert.equal(await pg.locator('.xb-app').getAttribute('data-sheet'), '60');
    await drag(-120);
    assert.equal(await pg.locator('.xb-app').getAttribute('data-sheet'), '92');
    await drag(120); await drag(120);
    assert.equal(await pg.locator('.xb-app').getAttribute('data-sheet'), null, 'runterziehen schließt');

    // Design-Reiter und Vorlagen-Reiter: 44 px
    await pg.tap('[data-bar-tab="design"]');
    await pg.waitForSelector('.xb-panel [data-preset]');
    await pg.waitForTimeout(350);
    assert.deepEqual(await small('.xb-side'), [], 'Design: 44 px');
    await pg.tap('[data-bar-tab="designs"]');
    await pg.waitForSelector('.xb-panel [data-design]');
    assert.equal(await pg.locator('[data-bar-tab="designs"]').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await small('.xb-side'), [], 'Vorlagen: 44 px');
    await pg.tap('[data-bar-tab="designs"]');

    // Beispiel bearbeiten: Toast über der Leiste, Status und Wiederholen im Menü
    await pg.tap('[data-bar-tab="sections"]');
    await pg.locator('.xb-row', { hasText: 'Werdegang' }).locator('[data-open]').tap();
    await pg.locator('[data-f="items.0.title"]').fill('Erste Firma gegründet');
    await pg.waitForSelector('[data-toast]:not([hidden])');
    assert.match(await pg.locator('[data-toast]').innerText(), /Abschnitt ist jetzt für Besucher sichtbar/);
    const toast = await pg.locator('[data-toast]').boundingBox();
    assert.ok(toast.y + toast.height <= 812 - 56, 'Toast über der Leiste');
    await pg.waitForSelector('[data-toast]', { state: 'hidden', timeout: 5000 });
    await pg.tap('[data-undo]');
    await pg.tap('[data-more]');
    assert.equal(await visible(pg, '[data-redo-m]'), true);
    assert.equal(await pg.locator('[data-redo-m]').isDisabled(), false);
    assert.ok((await pg.locator('[data-status-m]').innerText()).length > 0, 'Status im Menü');
    assert.deepEqual(await small('.xb-menu'), [], 'Menü: 44 px');
    await pg.tap('[data-redo-m]');
    assert.equal(await pg.locator('.xb-menu').isHidden(), true);

    // Freie Fläche am Handy: nur Hinweis-Panel, Listenzeile „am Rechner bearbeiten“
    saved = legacy; draft = null;
    await openKit(pg);
    await pg.waitForSelector('.xb-frame .xp-s-canvas');
    await pg.tap('[data-bar-tab="sections"]');
    assert.match(await pg.locator('.xb-row small').first().innerText(), /am Rechner bearbeiten/);
    await pg.tap('[data-bar-tab="sections"]');
    await pg.locator('.xb-frame .xp-s-canvas').tap();
    await pg.waitForFunction(() => document.querySelector('.xb-app').dataset.sheet === '60');
    assert.match(await pg.locator('.xb-panel').innerText(), /Die freie Fläche bearbeitest du am Rechner – dort platzierst du Elemente frei\. Hier kannst du sie verschieben, ausblenden oder löschen\./);
    for (const sel of ['[data-hidden]', '[data-move="-1"]', '[data-move="1"]', '[data-dup]', '[data-del]']) assert.equal(await pg.locator(`.xb-panel ${sel}`).count(), 1, `Hinweis-Panel hat ${sel}`);
    assert.equal(await pg.locator('.xb-panel [data-goto-elements], .xb-panel [data-free-edit], .xb-panel [data-variant], .xb-panel [data-bg]').count(), 0, 'nur Hinweis');
    await pg.waitForTimeout(350);
    assert.deepEqual(await small('.xb-side'), [], 'Hinweis-Panel: 44 px');
    await pg.locator('.xb-panel label.xb-check').tap();
    await pg.waitForSelector('.xb-frame .xp-s-canvas.is-hidden');
    await ctx.close();
  }

  assert.deepEqual(errors, [], 'keine Skriptfehler');
  await browser.close();
  console.log('baukasten-start-handy: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
