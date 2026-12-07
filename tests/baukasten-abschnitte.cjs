// Baukasten Release 1: die Abschnitte Galerie, Stimmen, Kunden & Partner, Gerade dran, Leitsatz und Xyntal-Club
// (profile-kit.js, profile-builder.js) – öffentliche Ansicht (Desktop, Handy, ohne Bewegung), Lightbox, Bestätigungen,
// Xyntal-Club höchstens einmal, Stand von „Gerade dran“ und der Editor – mit nachgebautem Supabase.
// Start: node tests/baukasten-abschnitte.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const img = (n) => `${UID}/${String(n).repeat(8)}-1111-1111-1111-111111111111.webp`;
// Kleines PNG (1×1) aus dem Browser; hier als Bytes für setInputFiles
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const NOW = ym(new Date());

const kitPage = { v: 2, theme: { preset: 'xyntal', motion: 'subtle' }, css: '', sections: [
  { id: 'gall0001', type: 'gallery', variant: 'grid', props: { title: 'Momente', ratio: 'landscape', items: [
    { src: img(1), alt: 'Team beim Hackathon', caption: 'Hackathon 2026' }, { src: '', alt: 'ohne Bild', caption: 'UNSICHTBAR-1' }, { src: img(2), alt: 'Bühne', caption: '' }] } },
  { id: 'voic0001', type: 'voices', variant: 'cards', props: { title: 'Das sagen andere', ok: true, items: [
    { text: 'Arbeitet schnell und sauber.', name: 'Anna Berg', role: 'Gründerin, Studio Nord', src: '', url: 'https://example.com/anna' },
    { text: 'Ohne Namen', name: '', role: '', src: '', url: '' }] } },
  { id: 'voic0002', type: 'voices', props: { ok: false, items: [{ text: 'GEHEIM-STIMME', name: 'Bob', role: '', src: '', url: '' }] } },
  { id: 'logo0001', type: 'logos', variant: 'marquee', props: { title: 'Kunden', mono: true, ok: true, items: [
    { src: img(3), name: 'Acme', url: 'https://acme.example' }, { src: '', name: 'Nordwerk', url: '' }, { src: img(4), name: '', url: '' }] } },
  { id: 'logo0002', type: 'logos', props: { mono: true, ok: false, items: [{ src: '', name: 'GEHEIM-LOGO', url: '' }] } },
  { id: 'now00001', type: 'now', variant: 'card', props: { status: 'hiring', title: 'Lernplattform für Azubis', text: 'Wir bauen gerade die erste Version.', url: '', stamp: '2026-12' } },
  { id: 'now00002', type: 'now', variant: 'line', props: { status: 'none', title: '', text: '', url: '', stamp: '' } },
  { id: 'mott0001', type: 'motto', variant: 'quote', props: { text: 'Erst machen, dann reden.', author: 'Oma' } },
  { id: 'club0001', type: 'club', variant: 'card', props: { title: '', since: true, join: true } },
  { id: 'club0002', type: 'club', variant: 'badge', props: { since: false, join: false } },
] };
const card = { handle: 'nico', name: 'Nico Beispiel', role: 'Entwicklung', level: 'Profi', skills: ['Qt'], pitch: 'Ich baue Dinge', user_id: UID, links: [], design: {},
  is_verified: true, is_admin: false, is_creator: true, is_beta_tester: true, is_premium: true, member_since: '2026-12',
  profile: { headline: 'Gründer', about: 'Über mich', offer: '', seek: '' } };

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
  const german = (c) => c.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* ohne Speicher */ } });
  // Bilder der Seite: ein winziges PNG statt des Speichers
  const images = (pg) => pg.route(/page-media\//, (r) => r.fulfill({ contentType: 'image/png', body: PNG }));

  // ---- 1. Besucher: Desktop ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
    await german(ctx);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    await images(pg);
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: kitPage }) }));
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector('.xp-page .xp-s-gallery');
    const text = await pg.locator('.xp-page').innerText();
    // Leere Einträge und unbestätigte Abschnitte sind nie öffentlich
    assert.ok(!/UNSICHTBAR|GEHEIM|Ohne Namen/.test(text), 'Leeres oder Unbestätigtes sichtbar: ' + text);
    assert.equal(await pg.locator('.xp-s-voices').count(), 1, 'Stimmen ohne Bestätigung fehlen für Besucher');
    assert.equal(await pg.locator('.xp-s-logos').count(), 1, 'Logos ohne Bestätigung fehlen für Besucher');
    assert.equal(await pg.locator('.xp-s-now').count(), 1, 'leeres „Gerade dran“ ohne Status fehlt');
    assert.equal(await pg.locator('.xp-pending').count(), 0);

    // Galerie: zwei Bilder (ohne Bild unsichtbar), Desktop drei Spalten, Bildformat quer
    assert.equal(await pg.locator('.xp-gal-open').count(), 2);
    assert.equal(await pg.locator('.xp-gal').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length), 3);
    const box = await pg.locator('.xp-gal-open').first().boundingBox();
    assert.ok(Math.abs(box.width / box.height - 4 / 3) < 0.05, 'Bildformat 4:3');
    assert.equal(await pg.locator('.xp-gal img').first().getAttribute('alt'), 'Team beim Hackathon');
    assert.equal(await pg.locator('.xp-gal figcaption').first().innerText(), 'Hackathon 2026');

    // Lightbox: öffnen, blättern (Taste und Knopf), Fokus bleibt drin, Esc schließt, Fokus zurück
    const opener = pg.locator('.xp-gal-open').first();
    await opener.focus();
    await pg.keyboard.press('Enter');
    const lb = pg.locator('.xp-lb[role="dialog"][aria-modal="true"]');
    await lb.waitFor();
    assert.equal(await pg.evaluate(() => document.activeElement.classList.contains('xp-lb-close')), true, 'Fokus auf Schließen');
    assert.equal(await pg.locator('.xp-lb-count').innerText(), 'Bild 1 von 2');
    assert.equal(await pg.locator('.xp-lb img').getAttribute('alt'), 'Team beim Hackathon');
    assert.equal(await pg.locator('.xp-lb figcaption').innerText(), 'Hackathon 2026');
    await pg.keyboard.press('ArrowRight');
    assert.equal(await pg.locator('.xp-lb-count').innerText(), 'Bild 2 von 2');
    assert.equal(await pg.locator('.xp-lb figcaption').isHidden(), true, 'ohne Bildunterschrift keine leere Zeile');
    await pg.click('.xp-lb-next');
    assert.equal(await pg.locator('.xp-lb-count').innerText(), 'Bild 1 von 2', 'blättert rundum');
    for (let i = 0; i < 6; i++) {
      await pg.keyboard.press(i % 2 ? 'Shift+Tab' : 'Tab');
      assert.equal(await pg.evaluate(() => !!document.activeElement.closest('.xp-lb')), true, 'Fokus bleibt in der Lightbox');
    }
    assert.equal(await pg.evaluate(() => document.documentElement.style.overflow), 'hidden', 'Seite scrollt nicht dahinter');
    await pg.keyboard.press('Escape');
    assert.equal(await lb.count(), 0);
    assert.equal(await pg.evaluate(() => document.activeElement.matches('.xp-gal-open[data-xp-lb="0"]')), true, 'Fokus zurück auf das Bild');
    assert.equal(await pg.evaluate(() => document.documentElement.style.overflow), '');
    // Maus: Klick öffnet, × schließt
    await pg.locator('.xp-gal-open').nth(1).click();
    assert.equal(await pg.locator('.xp-lb-count').innerText(), 'Bild 2 von 2');
    await pg.click('.xp-lb-close');
    assert.equal(await lb.count(), 0);

    // Stimmen: nur vollständige, Initialen ohne Foto, Name verlinkt (neuer Tab, nofollow), wer es eingetragen hat
    assert.equal(await pg.locator('.xp-voice').count(), 1);
    assert.equal(await pg.locator('.xp-voice-ini').innerText(), 'AB');
    const vlink = pg.locator('.xp-voice-who a');
    assert.equal(await vlink.getAttribute('href'), 'https://example.com/anna');
    assert.equal(await vlink.getAttribute('target'), '_blank');
    assert.match(await vlink.getAttribute('rel'), /nofollow/); assert.match(await vlink.getAttribute('rel'), /noopener/);
    assert.equal(await pg.locator('.xp-voice-by').innerText(), 'eingetragen von Nico');

    // Logos: Name ist Alt-Text, ohne Bild Schriftzug, ohne Namen unsichtbar, Laufband-Kopie für Screenreader verborgen
    assert.equal(await pg.locator('.xp-logos-list:not(.xp-logos-twin) > li').count(), 2);
    assert.equal(await pg.locator('.xp-logos-list:not(.xp-logos-twin) img').getAttribute('alt'), 'Acme');
    assert.equal(await pg.locator('.xp-logos-list:not(.xp-logos-twin) .xp-logo-name').innerText(), 'Nordwerk');
    assert.equal(await pg.locator('.xp-logos-twin').getAttribute('aria-hidden'), 'true');
    assert.equal(await pg.locator('.xp-logos.is-mono').count(), 1);
    assert.notEqual(await pg.locator('.xp-logos-track').evaluate((e) => getComputedStyle(e).animationName), 'none', 'Laufband bewegt sich');
    assert.match(await pg.locator('.xp-logos-list:not(.xp-logos-twin) img').evaluate((e) => getComputedStyle(e).filter), /grayscale/, 'einfarbig');

    // Gerade dran: Status, Stand
    assert.match(await pg.locator('.xp-now-status').innerText(), /Suche Leute fürs Team/);
    assert.equal(await pg.locator('.xp-now-status').getAttribute('data-tone'), 'accent');
    assert.equal(await pg.locator('.xp-now-stamp').innerText(), 'Stand: Dez. 2026');

    // Leitsatz
    assert.equal(await pg.locator('.xp-motto p').innerText(), 'Erst machen, dann reden.');
    assert.match(await pg.locator('.xp-motto figcaption').innerText(), /Oma/);

    // Xyntal-Club: einmal, Abzeichen von Xyntal, nie Plus oder Level
    assert.equal(await pg.locator('.xp-s-club').count(), 1, 'Xyntal-Club höchstens einmal');
    const club = await pg.locator('.xp-s-club').innerText();
    assert.match(club, /Mitglied im Xyntal-Club/);
    assert.match(club, /Mitglied seit Dez\. 2026/);
    assert.deepEqual(await pg.locator('.xp-club-chips li').allInnerTexts(), ['Verifiziert', 'Creator', 'Beta-Tester']);
    assert.ok(!/Plus|Profi|Premium/.test(club), 'kein Plus, kein Level: ' + club);
    assert.equal(await pg.locator('.xp-club-join').getAttribute('href'), 'https://xyntal.com/');
    assert.match(await pg.locator('.xp-s-club h2').innerText(), /Xyntal-Club/, 'Karte zeigt Überschrift');

    // ---- Handy ----
    await pg.setViewportSize({ width: 390, height: 800 });
    assert.equal(await pg.locator('.xp-gal').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length), 2, 'Handy: zwei Spalten');
    assert.equal(await pg.locator('.xp-voices').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length), 1, 'Handy: Stimmen untereinander');
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= 390), 'keine waagerechte Scrollleiste am Handy');
    await pg.locator('.xp-gal-open').first().click();
    const lbBox = await pg.locator('.xp-lb-next').boundingBox();
    assert.ok(lbBox.width >= 44 && lbBox.height >= 44 && lbBox.y + lbBox.height <= 800, 'Pfeile am Handy erreichbar');
    // Wischen
    await pg.mouse.move(300, 400); await pg.mouse.down(); await pg.mouse.move(120, 400, { steps: 4 }); await pg.mouse.up();
    assert.equal(await pg.locator('.xp-lb-count').innerText(), 'Bild 2 von 2', 'Wischen blättert');
    await pg.keyboard.press('Escape');
    await ctx.close();
  }

  // ---- 2. Besucher ohne Bewegung: Laufband wird zur Leiste ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE', reducedMotion: 'reduce' });
    await german(ctx);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    await images(pg);
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: kitPage }) }));
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector('.xp-s-logos');
    assert.equal(await pg.locator('.xp-logos-track').evaluate((e) => getComputedStyle(e).animationName), 'none');
    assert.equal(await pg.locator('.xp-logos-twin').isHidden(), true);
    // Design-Bewegung „Aus“ ebenso
    const still = { ...kitPage, theme: { preset: 'xyntal', motion: 'none' } };
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: still }) }));
    await pg.emulateMedia({ reducedMotion: 'no-preference' });
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector('.xp-s-logos');
    assert.equal(await pg.locator('.xp-logos-track').evaluate((e) => getComputedStyle(e).animationName), 'none', 'Bewegung aus: kein Laufband');
    assert.equal(await pg.locator('.xp-logos-twin').isHidden(), true);
    // Ohne Abzeichen und ohne Mitglied-seit: Kopf bleibt, keine leeren Chips
    const plain = { ...card, is_verified: false, is_creator: false, is_beta_tester: false, member_since: null };
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...plain, page: kitPage }) }));
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector('.xp-s-club');
    assert.match(await pg.locator('.xp-s-club').innerText(), /Mitglied im Xyntal-Club/);
    assert.equal(await pg.locator('.xp-club-chips, .xp-club-since, .xp-club-none').count(), 0);
    // Admin: „Offizielles Konto“, Beta-Tester nicht zusammen mit Admin
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, is_admin: true, page: kitPage }) }));
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector('.xp-s-club');
    assert.deepEqual(await pg.locator('.xp-club-chips li').allInnerTexts(), ['Offizielles Konto', 'Verifiziert', 'Creator']);
    await ctx.close();
  }

  // ---- 3. Editor ----
  const stalePage = JSON.parse(JSON.stringify(kitPage));
  stalePage.sections.find((s) => s.id === 'now00001').props.stamp = '2025-01';
  let saved = stalePage, draft = null, publishes = 0;
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: 'de-DE' });
  await german(ctx);
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => errors.push(e.message));
  const dialogs = [];
  pg.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
  await images(pg);
  await pg.addInitScript(([uid]) => { try { localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: 9999999999, user: { id: uid } })); } catch { /* ohne Speicher */ } }, [UID]);
  await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
  await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, is_verified: false, is_creator: false, is_beta_tester: false, page: saved }) }));
  await pg.route('**/__rpc/*', async (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop(), args = JSON.parse(r.request().postData() || '{}');
    let body = null;
    if (name === 'get_my_page_state') body = { page: saved, draft, views: 12, versions: 1 };
    else if (name === 'get_my_profile') body = [{ is_premium: false, is_admin: false }];
    else if (name === 'save_my_page') { saved = args.p_page; draft = null; publishes++; body = saved; }
    else if (name === 'save_my_page_draft') { draft = args.p_page; body = true; }
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  await pg.goto(`${base}/nico#baukasten`);
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  await pg.waitForSelector('.xb-frame .xp-sec');
  // Editor zeigt (normalisiert) nur einen Club; unbestätigte Abschnitte mit Hinweis
  assert.equal(await pg.locator('.xb-row[data-id^="club"]').count(), 1);
  assert.equal(await pg.locator('.xb-frame .xp-s-voices .xp-pending').innerText(), 'Ausgeblendet, bis du bestätigst, dass die Personen einverstanden sind.');
  assert.equal(await pg.locator('.xb-frame .xp-s-logos .xp-pending').innerText(), 'Ausgeblendet, bis du bestätigst, dass du die Logos zeigen darfst.');
  assert.match(await pg.locator('.xb-frame .xp-s-now').nth(1).innerText(), /Schreib, woran du gerade arbeitest/);
  assert.match(await pg.locator('.xb-frame .xp-s-club').innerText(), /Sobald du Abzeichen bekommst, erscheinen sie hier automatisch/);
  // Klick auf ein Galerie-Bild im Editor wählt den Abschnitt (keine Lightbox)
  await pg.locator('.xb-frame .xp-gal-open').first().click();
  assert.equal(await pg.locator('.xp-lb').count(), 0);
  assert.equal(await pg.locator('.xb-panel .xb-h2').innerText(), 'Galerie');
  assert.match(await pg.locator('.xb-panel').innerText(), /Nur eigene Bilder oder solche, die du zeigen darfst/);
  await pg.click('[data-back]');

  // Gerade dran: alter Stand
  const nowRow = pg.locator('.xb-row[data-id="now00001"]');
  assert.match(await nowRow.innerText(), /seit 3 Monaten nicht aktualisiert/);
  await nowRow.locator('[data-open]').click();
  await pg.click('[data-now-fresh]');
  await pg.waitForFunction(() => !document.querySelector('[data-now-fresh]'));
  await pg.click('[data-back]');
  assert.doesNotMatch(await pg.locator('.xb-row[data-id="now00001"]').innerText(), /nicht aktualisiert/);
  // Jede Änderung setzt den Stand; Statusliste
  await pg.locator('.xb-row[data-id="now00002"] [data-open]').click();
  assert.deepEqual(await pg.locator('#xb-f-status option').allInnerTexts(), ['Offen für Projekte', 'Baue gerade', 'Suche Leute fürs Team', 'Lerne gerade', 'Gerade ausgelastet', 'Kein Status']);
  await pg.fill('#xb-f-title', 'Neues Spiel');
  await pg.selectOption('#xb-f-status', 'busy');
  await pg.waitForSelector('.xb-frame .xp-s-now [data-tone="muted"]');

  // Stimmen bestätigen
  await pg.locator('.xb-frame .xp-s-voices').nth(1).click();
  await pg.locator('.xb-panel .xb-check', { hasText: 'Die genannten Personen sind einverstanden' }).locator('input').check();
  await pg.waitForFunction(() => document.querySelectorAll('.xb-frame .xp-s-voices .xp-pending').length === 0);
  assert.match(await pg.locator('.xb-panel').innerText(), /Erfundene Empfehlungen verstoßen gegen die Community-Richtlinien/);
  await pg.click('[data-back]');

  // Logos: Hinweis immer sichtbar, Bild-Tipp
  await pg.locator('.xb-row[data-id="logo0002"] [data-open]').click();
  assert.match(await pg.locator('.xb-panel .xb-note').first().innerText(), /Logos sind meist als Marke geschützt/);
  assert.match(await pg.locator('.xb-panel').innerText(), /Am besten PNG mit transparentem Hintergrund/);
  await pg.click('[data-back]');

  // Bibliothek: sechs neue Abschnitte; Xyntal-Club schon da → ausgegraut
  await pg.click('[data-library]');
  for (const k of ['gallery', 'voices', 'logos', 'now', 'motto', 'club']) assert.equal(await pg.locator(`[data-insert="${k}"]`).count(), 1, k);
  assert.equal(await pg.locator('[data-insert="club"]').isDisabled(), true);
  assert.match(await pg.locator('[data-insert="club"]').innerText(), /Schon auf deiner Seite/);
  // Leitsatz einfügen: leerer Hinweis, Text erscheint
  await pg.click('[data-insert="motto"]');
  await pg.waitForSelector('.xb-frame .xp-s-motto .xp-empty');
  await pg.fill('#xb-f-text', 'Mut vor Perfektion.');
  await pg.waitForFunction(() => [...document.querySelectorAll('.xb-frame .xp-motto p')].some((p) => p.textContent === 'Mut vor Perfektion.'));
  await pg.click('[data-back]');

  // Galerie einfügen und mehrere Bilder auf einmal hochladen (höchstens 12)
  await pg.click('[data-library]');
  await pg.click('[data-insert="gallery"]');
  await pg.waitForSelector('.xb-frame .xp-s-gallery .xp-empty');
  assert.match(await pg.locator('.xb-frame .xp-s-gallery.xb-sel').innerText(), /Füge dein erstes Bild hinzu/);
  const files = Array.from({ length: 13 }, (_, i) => ({ name: `b${i}.png`, mimeType: 'image/png', buffer: PNG }));
  await pg.setInputFiles('[data-upload-many]', files);
  await pg.waitForFunction(() => document.querySelectorAll('.xb-panel .xb-item').length === 12, null, { timeout: 15000 });
  await pg.waitForFunction(() => /Höchstens 12 Bilder pro Galerie – die übrigen wurden nicht hinzugefügt/.test(document.querySelector('[data-status]').textContent));
  assert.equal(await pg.locator('[data-upload-many]').count(), 0, 'voll: kein Hinzufügen mehr');
  assert.equal(await pg.locator('.xb-frame .xp-s-gallery.xb-sel .xp-gal-open').count(), 12);

  // Handy-Vorschau: zwei Spalten
  await pg.click('[data-device="phone"]');
  await pg.waitForFunction(() => document.querySelector('[data-frame]').getBoundingClientRect().width <= 390);
  await pg.waitForFunction(() => getComputedStyle(document.querySelector('.xb-frame .xp-s-gallery.xb-sel .xp-gal')).gridTemplateColumns.split(' ').length === 2);

  // Veröffentlichen: Club einmal, Stand gesetzt, alles im Format von page_check
  dialogs.length = 0;
  await pg.click('[data-publish]');
  await pg.waitForFunction(() => /Veröffentlicht/.test(document.querySelector('[data-status]').textContent));
  assert.equal(publishes, 1);
  assert.equal(saved.sections.filter((s) => s.type === 'club').length, 1);
  const n1 = saved.sections.find((s) => s.id === 'now00001'), n2 = saved.sections.find((s) => s.id === 'now00002');
  assert.equal(n1.props.stamp, NOW, '„Ist noch aktuell“ setzt den Stand');
  assert.equal(n2.props.stamp, NOW, 'Änderung setzt den Stand');
  assert.deepEqual(Object.keys(n2.props).sort(), ['stamp', 'status', 'text', 'title', 'url']);
  assert.equal(n2.props.status, 'busy');
  const gal = saved.sections.filter((s) => s.type === 'gallery').pop();
  assert.equal(gal.props.items.length, 12);
  assert.match(gal.props.items[0].src, new RegExp(`^${UID}/[0-9a-f-]{36}\\.(webp|png)$`));
  assert.deepEqual(Object.keys(gal.props.items[0]).sort(), ['alt', 'caption', 'src']);
  assert.equal(gal.props.ratio, 'square');
  const voices = saved.sections.find((s) => s.id === 'voic0002');
  assert.equal(voices.props.ok, true);
  assert.deepEqual(Object.keys(voices.props.items[0]).sort(), ['name', 'role', 'src', 'text', 'url']);
  assert.deepEqual(saved.sections.find((s) => s.type === 'logos').props.mono, true);
  assert.equal(saved.sections.find((s) => s.type === 'motto' && s.props.text === 'Mut vor Perfektion.').props.author, '');
  assert.deepEqual(saved.sections.find((s) => s.type === 'club').props, { title: '', since: true, join: true });

  // Neuer Xyntal-Club über die Bibliothek: Grundwerte, danach ausgegraut; Duplizieren gesperrt
  saved = { v: 2, theme: {}, sections: [] }; draft = null;
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico#baukasten`);
  await pg.waitForSelector('.xb-app:not([hidden]) [data-library]');
  await pg.click('[data-library]');
  await pg.click('[data-insert="club"]');
  await pg.waitForSelector('.xb-frame .xp-s-club');
  assert.equal(await pg.locator('[data-dup]').isDisabled(), true, 'Xyntal-Club nicht duplizierbar');
  assert.match(await pg.locator('.xb-panel').innerText(), /Mitgliedschaft und Abzeichen kommen direkt von Xyntal/);
  assert.match(await pg.locator('.xb-frame .xp-s-club').innerText(), /Mitglied seit Dez\. 2026/);
  assert.equal(await pg.locator('.xb-frame .xp-s-club h2').count(), 0, 'Plakette ohne Überschrift');
  await pg.click('[data-back]');
  await pg.click('[data-library]');
  assert.equal(await pg.locator('[data-insert="club"]').isDisabled(), true);
  // Neues „Gerade dran“ bekommt gleich den Stand
  await pg.click('[data-insert="now"]');
  await pg.waitForSelector('.xb-frame .xp-s-now');
  await pg.click('[data-publish]');
  await pg.waitForFunction(() => /Veröffentlicht/.test(document.querySelector('[data-status]').textContent));
  assert.deepEqual(saved.sections.map((s) => s.type), ['club', 'now']);
  assert.deepEqual(saved.sections[0].props, { title: '', since: true, join: true });
  assert.equal(saved.sections[0].variant, 'badge');
  assert.equal(saved.sections[1].props.status, 'open');
  assert.equal(saved.sections[1].props.stamp, NOW);

  // Vorlagen: eigene neue Abschnitte bleiben beim Designwechsel erhalten, leere nicht
  saved = JSON.parse(JSON.stringify(kitPage)); draft = null;
  await pg.goto('about:blank');
  await pg.goto(`${base}/nico#baukasten`);
  await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
  await pg.click('[data-tab="designs"]');
  await pg.click('[data-design="minimal"]');
  await pg.waitForFunction(() => /übernommen/.test(document.querySelector('[data-status]').textContent));
  const kept = await pg.locator('.xb-row').evaluateAll((rows) => rows.map((r) => r.dataset.id));
  for (const id of ['gall0001', 'voic0001', 'voic0002', 'logo0001', 'logo0002', 'now00001', 'mott0001', 'club0001']) assert.ok(kept.includes(id), 'Designwechsel behält ' + id);
  assert.ok(!kept.includes('now00002'), 'leeres „Gerade dran“ fällt weg');

  assert.deepEqual(errors, [], 'keine Skriptfehler');
  await browser.close();
  console.log('baukasten-abschnitte: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
