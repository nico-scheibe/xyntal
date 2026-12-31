// Adressen ohne .html und ohne index (nico, 31.12.2026): Jede Seite steht unter /name, alte Schreibweisen
// leiten mit 301 dorthin, und keine Seite verlinkt intern auf eine .html-Adresse.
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
  const get = (url) => new Promise((resolve, reject) => {
    http.request({ host: '127.0.0.1', port, path: url, headers: { host: 'xyntal.com' } }, (res) => {
      let body = ''; res.on('data', c => body += c); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject).end();
  });
  try {
    const moves = {
      '/index.html': '/', '/index': '/', '/preise.html': '/preise', '/preise/': '/preise', '/preise/index.html': '/preise', '/preise/index': '/preise',
      '/app/index.html': '/app', '/app/': '/app', '/preise/index.html?a=1': '/preise?a=1', '/en/pricing.html': '/en/pricing', '/en/index.html': '/en',
    };
    for (const [from, to] of Object.entries(moves)) {
      const r = await get(from);
      assert.deepEqual([r.status, r.headers.location], [301, to], from);
    }
    for (const url of ['/', '/preise', '/app', '/blog', '/termin/abcdefghij']) assert.equal((await get(url)).status, 200, url);
    assert.match((await get('/app')).body, /id="root"/);
    // Ordner ohne eigene Seite bleiben zu
    for (const url of ['/pages/', '/css/index.html', '/gibtsnicht/index.html']) assert.equal((await get(url)).status, 404, url);
    for (const file of fs.readdirSync(root).filter((f) => f.endsWith('.html'))) {
      const html = fs.readFileSync(path.join(root, file), 'utf8');
      for (const m of html.matchAll(/(?:href|action)="([^"]*)"/g)) {
        if (/^https?:/.test(m[1]) && !/^https:\/\/(www\.)?xyntal\.com/.test(m[1])) continue;
        assert.doesNotMatch(m[1], /\.html(?:[?#]|$)|\/index$/, file + ': ' + m[1]);
      }
    }
    assert.doesNotMatch(fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8'), /\.html/);
    console.log('kurze-adressen: ok');
  } finally { server.close(); }
})().catch((error) => { console.error(error); process.exit(1); });
