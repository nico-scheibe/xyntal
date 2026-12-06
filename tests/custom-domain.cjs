// Eigene Domain (deinname.de → Seite xyntal.com/name): Zuordnung über resolve_card_domain, Caddy-Abfrage /api/domain-check.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');
const root = path.resolve(__dirname, '../public');
(async () => {
  let server, calls = 0;
  const source = fs.readFileSync(path.resolve(__dirname, '../hosting/daki/server.cjs'), 'utf8');
  const original = source.slice(source.indexOf('const types ='));
  const serving = original.replace(/\.listen\(Number\([^\n]*?'0\.0\.0\.0'[^\n]*?\);/, ".listen(0, '127.0.0.1');");
  const fetch = async (url, init) => {
    assert.match(url, /\/rest\/v1\/rpc\/resolve_card_domain$/);
    calls++;
    const domain = JSON.parse(init.body).p_domain;
    return { ok: true, json: async () => (domain === 'anna.de' ? 'anna' : null) };
  };
  const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  vm.runInNewContext(serving, { require, Buffer, AbortSignal, console, process, URL, fetch, escapeHtml, http: { createServer: fn => (server = http.createServer(fn)) }, fs, path, root,
    supabaseConfig: () => ({ url: 'https://db.example', key: 'anon' }),
    commit: 'test', updating: false, update() {}, setInterval() {}, mediaHandler: () => false,
    profileMeta: async (h) => ({ name: 'Anna', title: 'Anna · xyntal.com/' + h, description: 'Hallo' }), withProfileMeta: (h) => h, cardSitemapXml: async () => null });
  if (!server.listening) await new Promise(resolve => server.once('listening', resolve));
  const port = server.address().port;
  const get = (host, url) => new Promise((resolve, reject) => {
    http.request({ host: '127.0.0.1', port, path: url, headers: { host } }, (res) => {
      let body = ''; res.on('data', c => body += c); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject).end();
  });
  try {
    let r = await get('anna.de', '/');
    assert.equal(r.status, 200);
    assert.match(r.body, /<meta name="xyntal-handle" content="anna">/);
    assert.match(r.body, /u\.js\?v=/);
    r = await get('anna.de', '/profil');
    assert.equal(r.status, 302);
    assert.equal(r.headers.location, 'https://xyntal.com/profil');
    r = await get('anna.de', '/u.js');
    assert.equal(r.status, 200, 'Skripte kommen auch über die eigene Domain');
    r = await get('www.anna.de', '/?x=1');
    assert.equal(r.status, 301);
    assert.equal(r.headers.location, 'https://anna.de/?x=1');
    r = await get('fremd.de', '/');
    assert.equal(r.status, 404);
    const before = calls;
    await get('fremd.de', '/');
    assert.equal(calls, before, 'Fehlanzeige kommt aus dem Speicher');
    assert.equal((await get('xyntal.com', '/api/domain-check?domain=anna.de')).status, 200);
    assert.equal((await get('xyntal.com', '/api/domain-check?domain=www.anna.de')).status, 200);
    assert.equal((await get('xyntal.com', '/api/domain-check?domain=fremd.de')).status, 404);
    assert.equal((await get('xyntal.com', '/api/domain-check?domain=xyntal.com')).status, 404);
    assert.equal((await get('xyntal.com', '/api/domain-check?domain=1.2.3.4')).status, 404);
    // Die eigenen Adressen bleiben, wie sie sind
    r = await get('xyntal.com', '/');
    assert.equal(r.status, 200);
    assert.doesNotMatch(r.body, /xyntal-handle/);
    console.log('custom-domain: ok');
  } finally { server.close(); }
})().catch((error) => { console.error(error); process.exit(1); });
