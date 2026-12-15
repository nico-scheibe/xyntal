// Einladungslinks einer Community (xyntal.com/j/<code>) und die Datei für die Universal Links der iPhone-App.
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
  vm.runInNewContext(serving, { require, Buffer, AbortSignal, fetch: async () => { throw new Error('kein fetch erwartet'); }, http: { createServer: fn => (server = http.createServer(fn)) }, fs, path, root, URL, process: { env: {} }, console,
    commit: 'test', updating: false, update() {}, setInterval() {}, mediaHandler: () => false, profileMeta: async (handle) => handle === 'nico' ? { title: 'Nico · xyntal.com/nico', description: 'Baut Xyntal.' } : handle === 'stoerung' ? undefined : null, withProfileMeta: (h) => h });
  if (!server.listening) await new Promise(resolve => server.once('listening', resolve));
  const port = server.address().port;
  const get = (host, url, method = 'GET') => new Promise((resolve, reject) => {
    http.request({ host: '127.0.0.1', port, path: url, method, headers: { host } }, (res) => {
      let body = ''; res.on('data', c => body += c); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject).end();
  });
  try {
    const page = await get('xyntal.com', '/j/abcdefgh23');
    assert.equal(page.status, 200, 'Einladungsseite');
    assert.match(page.body, /j\.js/, 'Einladungsseite lädt ihr Skript');
    assert.equal((await get('xyntal.com', '/j/abcdefgh23/')).status, 200, 'mit Schrägstrich');
    assert.equal((await get('xyntal.com', '/j/ABC!')).status, 404, 'kein Code');
    const aasa = await get('xyntal.com', '/.well-known/apple-app-site-association');
    assert.equal(aasa.status, 200, 'AASA');
    assert.equal(aasa.headers['content-type'], 'application/json');
    const parsed = JSON.parse(aasa.body);
    assert.deepEqual(parsed.applinks.details[0].appIDs, ['7VTJ2GKK2A.de.xyntal.app']);
    assert.equal(parsed.applinks.details[0].components[0]['/'], '/j/*');
    console.log('join-links: ok');
  } finally {
    server.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });
