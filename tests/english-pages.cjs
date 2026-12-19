// Englische Seiten unter /en/…: vom Server aus den deutschen Seiten und dem Wörterbuch (i18n-en.js) erzeugt.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');
const root = path.resolve(__dirname, '../public');
(async () => {
  let server;
  const source = fs.readFileSync(path.resolve(__dirname, '../hosting/daki/server.cjs'), 'utf8');
  const original = source.slice(source.indexOf('const types ='));
  const serving = original.replace(/\.listen\(Number\([^\n]*?'0\.0\.0\.0'[^\n]*?\);/, ".listen(0, '127.0.0.1');");
  assert.notEqual(serving, original, 'listen-Zeile nicht ersetzt');
  vm.runInNewContext(serving, { require, Buffer, AbortSignal, console, process, URL, fetch: async () => { throw new Error('kein fetch erwartet'); }, http: { createServer: fn => (server = http.createServer(fn)) }, fs, path, root,
    commit: 'test', updating: false, update() {}, setInterval() {}, mediaHandler: () => false, profileMeta: async () => null, withProfileMeta: (h) => h, cardSitemapXml: async () => null });
  if (!server.listening) await new Promise(resolve => server.once('listening', resolve));
  const port = server.address().port;
  const get = (host, url) => new Promise((resolve, reject) => {
    http.request({ host: '127.0.0.1', port, path: url, headers: { host } }, (res) => {
      let body = ''; res.on('data', c => body += c); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject).end();
  });
  try {
    // beta fehlt bewusst: seit „Beta-Bewerbung von der Website entfernen“ ist beta.html nur noch eine Weiterleitung (noindex, unten geprüft)
    const pages = ['index', 'matching', 'demo', 'preise', 'unternehmen', 'ueber-uns', 'community', 'mitglieder', 'community-richtlinien', 'kuendigen', 'xchange', 'kooperationen', 'abzeichen', 'entwickler', 'designer', 'gruender', 'blog', 'mitgruender-finden-leitfaden', 'technischen-mitgruender-finden', 'mitgruender-vereinbarung-klaeren', 'xyntal-karte-erstellen-anleitung', 'xyntal-karte-design-anleitung', 'karten-vorlagen-nutzen-anleitung', 'profilseite-gestalten-baukasten', 'profilseite-elemente-frei-platzieren', 'warteliste-domain-statistik-seite', 'profilseite-mit-wirkung', 'so-funktioniert-das-matching', 'abzeichen-und-vertrauensstufe', 'xchange-discord-community-anleitung', 'claude-mit-xyntal-verbinden-mcp', 'xyntal-app-installieren-mac-windows', 'leute-einladen-und-praemien-bekommen', 'sites', 'automate', 'build', 'studio', 'dienstleistungen'];
    const slugs = { preise: 'pricing', mitglieder: 'members', abzeichen: 'badges', 'ueber-uns': 'about', unternehmen: 'companies', gruender: 'founders', entwickler: 'developers', designer: 'designers', kooperationen: 'partnerships', dienstleistungen: 'services' };
    const en = (p) => (p === 'index' ? '/en' : '/en/' + (slugs[p] || p)), de = (p) => (p === 'index' ? '/' : '/' + p);
    const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
    for (const p of pages) {
      const r = await get('xyntal.com', en(p));
      assert.equal(r.status, 200, en(p));
      assert.equal(r.headers['content-language'], 'en');
      assert.match(r.body, /<html lang="en"/, p);
      assert.ok(r.body.includes(`<link rel="canonical" href="https://xyntal.com${en(p)}">`), 'canonical ' + p);
      // dieselben drei Sprachverweise auf der deutschen und der englischen Fassung
      const german = fs.readFileSync(path.join(root, p + '.html'), 'utf8');
      for (const html of [german, r.body]) {
        assert.ok(html.includes(`<link rel="alternate" hreflang="de" href="https://xyntal.com${de(p)}">`), 'hreflang de ' + p);
        assert.ok(html.includes(`<link rel="alternate" hreflang="en" href="https://xyntal.com${en(p)}">`), 'hreflang en ' + p);
        assert.ok(html.includes(`<link rel="alternate" hreflang="x-default" href="https://xyntal.com${de(p)}">`), 'x-default ' + p);
      }
      // Titel und Beschreibung sind übersetzt (nicht mehr der deutsche Text)
      const head = (html, re) => (re.exec(html) || [])[1];
      for (const re of [/<title>([^<]*)<\/title>/, /<meta name="description" content="([^"]*)"/]) {
        assert.ok(head(r.body, re), p + ' ' + re);
        assert.notEqual(head(r.body, re), head(german, re), p + ' nicht übersetzt: ' + head(german, re));
      }
      // keine Pfade relativ zu /en/ (sie würden ins Leere zeigen), Dateien liegen nur einmal
      assert.doesNotMatch(r.body, /\s(?:href|src)="(?![a-z][a-z0-9+.-]*:|\/|#|\?)[^"]/i, 'relativer Pfad auf ' + en(p));
      // Hauptnavigation bleibt im Englischen
      assert.match(r.body, /<a[^>]*\shref="\/en\/pricing"/, 'Navigation ' + p);
      // strukturierte Daten bleiben gültig, ohne die deutsche Fragen-Liste
      for (const m of r.body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
        const graph = JSON.parse(m[1])['@graph'];
        assert.ok(graph.every((node) => node['@type'] !== 'FAQPage'), 'FAQ ' + p);
      }
      if (p !== 'mitglieder') assert.ok(sitemap.includes(`<loc>https://xyntal.com${en(p)}</loc>`), 'Sitemap ' + en(p));
    }
    // Anmelden mit Rücksprung: auf /en zurück auf die englische Adresse, deutsch unverändert (Geschenk-Karte im Hero)
    assert.match((await get('xyntal.com', '/en')).body, /<a class="xg-hint xg-hint--out" href="\/login\?next=en#registrieren">/);
    assert.doesNotMatch((await get('xyntal.com', '/en')).body, /login\?next=index/);
    assert.match((await get('xyntal.com', '/')).body, /<a class="xg-hint xg-hint--out" href="\/login\?next=index#registrieren">/);
    // Stichproben für den Text
    assert.match((await get('xyntal.com', '/en')).body, /You already have the idea\./);
    assert.match((await get('xyntal.com', '/en/pricing')).body, /Free costs nothing\./);
    // Kooperationen: fetter Satzanfang und Rest des Absatzes sind eigene Textknoten, „Ablauf“ hat einen eigenen Schlüssel
    const enKoop = (await get('xyntal.com', '/en/partnerships')).body;
    assert.match(enKoop, /<strong>A link on our website\.<\/strong> We link to you on our website, with a short description and your member deal\./);
    assert.match(enKoop, /<h2 id="koop-ablauf"[^>]*>How we get started<\/h2>/);
    assert.match(enKoop, /<a href="\/en\/partnerships">Partnerships<\/a>/);
    assert.doesNotMatch(enKoop.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ''), /Kooperation anfragen|Was ihr bekommt|Sonderkondition|Ablauf</);
    assert.match((await get('xyntal.com', '/en/members')).body, /<meta name="robots" content="noindex, follow">/);
    // App-Screenshots: jedes Bild der deutschen Startseite kommt auf /en in der englischen Fassung aus assets/img/en/,
    // sofern es die gibt (die App-Galerie zeigt seit „Bilder immer englisch“ auch auf Deutsch die englischen Bilder)
    const enHome = (await get('xyntal.com', '/en')).body;
    const shots = [...new Set([...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/assets\/img\/(?:en\/)?([a-z0-9-]+\.webp)/g)].map((m) => m[1]))];
    assert.ok(shots.length >= 5, 'Screenshots auf der Startseite: ' + shots.length);
    for (const shot of shots) {
      assert.ok(fs.existsSync(path.join(root, 'assets/img/en', shot)), 'Datei en/' + shot);
      assert.ok(enHome.includes('/assets/img/en/' + shot), 'englisches Bild ' + shot);
    }
    assert.doesNotMatch(enHome, /\/assets\/img\/(?!en\/)[a-z0-9-]+\.webp/, 'kein deutsches Bild auf /en');
    // /en/beta: nur die Weiterleitung (noindex, zum Konto anlegen), keine eigene englische Seite in der Sitemap
    const enBeta = await get('xyntal.com', '/en/beta');
    assert.ok(enBeta.status === 200 || enBeta.status === 302, '/en/beta ' + enBeta.status);
    if (enBeta.status === 200) {
      assert.match(enBeta.body, /<meta name="robots" content="noindex">/, '/en/beta noindex');
      assert.match(enBeta.body, /location\.replace\('\/login#registrieren'\)/, '/en/beta Weiterleitung');
    } else assert.equal(enBeta.headers.location, '/beta');
    assert.ok(!sitemap.includes('/beta</loc>'), 'beta nicht in der Sitemap');
    // was unter data-no-i18n steht, bleibt unverändert
    assert.match((await get('xyntal.com', '/en/about')).body, /<a href="mailto:admin@xyntal.com" data-no-i18n>admin@xyntal.com<\/a>/);

    // Adressen: eine pro Seite, Rest leitet weiter
    for (const [host, url, status, to] of [
      ['xyntal.com', '/en/', 301, '/en'], ['xyntal.com', '/en/index.html', 301, '/en'], ['xyntal.com', '/en/preise.html?jahr=1', 301, '/en/pricing?jahr=1'], ['xyntal.com', '/en/preise', 301, '/en/pricing'], ['xyntal.com', '/en/designer', 301, '/en/designers'], ['xyntal.com', '/en/kooperationen?x=1', 301, '/en/partnerships?x=1'],
      ['xyntal.com', '/en/pricing/', 301, '/en/pricing'], ['www.xyntal.com', '/en/pricing', 301, 'https://xyntal.com/en/pricing'],
      // deutsche Seiten ohne englische Fassung (AGB, Login …): weiter zur deutschen Adresse
      // umgezogene Seite: der frühere Brief ist heute „Über uns“
      ['xyntal.com', '/brief', 301, 'https://xyntal.com/ueber-uns'], ['xyntal.com', '/en/brief', 301, 'https://xyntal.com/en/about'], ['xyntal.com', '/brief.html?x=1', 301, 'https://xyntal.com/ueber-uns?x=1'],
      // frühere Partnerseite: heute „Kooperationen“
      ['xyntal.com', '/partner', 301, 'https://xyntal.com/kooperationen'], ['xyntal.com', '/partner.html', 301, 'https://xyntal.com/kooperationen'], ['xyntal.com', '/en/partner', 301, 'https://xyntal.com/en/partnerships'],
      ['xyntal.com', '/en/agb', 302, '/agb'], ['xyntal.com', '/en/login?next=beta', 302, '/login?next=beta'],
    ]) {
      const r = await get(host, url);
      assert.equal(r.status, status, host + url);
      assert.equal(r.headers.location, to, host + url);
    }
    // Dateien unter /en/ sind dieselben wie ohne; Unbekanntes gibt es nicht; kein Admin über /en
    assert.equal((await get('xyntal.com', '/en/css/neu.css')).body, fs.readFileSync(path.join(root, 'css/neu.css'), 'utf8'));
    assert.equal((await get('xyntal.com', '/en/gibt-es-nicht')).status, 404);
    assert.equal((await get('xyntal.com', '/en/niemand')).status, 404);
    for (const url of ['/en/admin', '/en/admin.html']) { // weiter zu /admin, das es auf xyntal.com nicht gibt
      const r = await get('xyntal.com', url);
      assert.equal(r.status, 302, url);
      assert.equal(r.headers.location, '/admin');
      assert.doesNotMatch(r.body, /pages\/admin/);
    }
    for (const url of ['/en/pages/admin.js', '/en/admin.css', '/en/world-geo.js']) assert.equal((await get('xyntal.com', url)).status, 404, url);
    // deutsche Seiten bleiben deutsch
    assert.match((await get('xyntal.com', '/preise')).body, /<html lang="de"/);
    console.log('PASS: englische Seiten unter /en (Text, Kopfzeilen, hreflang, Pfade, Weiterleitungen)');
  } finally { server.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
