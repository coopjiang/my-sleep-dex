// Node >= 22.13. Terminate HTTPS at a trusted reverse proxy.
// SYNC_PREVIEW=1 requires a private, authenticated gateway protecting every route.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {randomBytes, createHash, timingSafeEqual} = require('node:crypto');
const {DatabaseSync} = require('node:sqlite');

const MAX_DATA = 4_100_000;
const MAX_BODY = MAX_DATA + 1024;
const validKey = key => /^[\w-]{43}$/.test(key) && Buffer.from(key, 'base64url').toString('base64url') === key;
const previewId = key => createHash('sha256').update(key).digest('hex');
const inside = (root, file) => file === root || file.startsWith(root + path.sep);
const mime = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.png':'image/png', '.svg':'image/svg+xml', '.webp':'image/webp', '.woff2':'font/woff2',
  '.md':'text/plain; charset=utf-8', '.txt':'text/plain; charset=utf-8', '.zip':'application/zip'
};

function openStorage(env, site) {
  const preview = env.SYNC_PREVIEW === '1';
  let secret, keyStat;
  if (!preview) {
    if (!env.SYNC_KEY_FILE) throw Error('Set SYNC_KEY_FILE outside SITE_DIR');
    const file = fs.realpathSync(env.SYNC_KEY_FILE);
    if (inside(site, file)) throw Error('SYNC_KEY_FILE must be outside SITE_DIR');
    keyStat = fs.statSync(file);
    if (!keyStat.isFile() || keyStat.size > 45) throw Error('Invalid SYNC_KEY_FILE');
    const key = fs.readFileSync(file, 'utf8').replace(/\r?\n$/, '');
    if (!validKey(key)) throw Error('Expected a 32-byte base64url key');
    secret = Buffer.from(key);
  }
  if (!env.SYNC_DIR) throw Error('Set SYNC_DIR outside SITE_DIR');
  // Resolve an existing ancestor before creating anything under an aliased path.
  const requested = path.resolve(env.SYNC_DIR);
  let parent = requested;
  while (!fs.existsSync(parent)) parent = path.dirname(parent);
  const root = path.resolve(fs.realpathSync(parent), path.relative(parent, requested));
  if (inside(site, root) || inside(root, site)) throw Error('Keep SYNC_DIR and SITE_DIR separate');
  fs.mkdirSync(root, {recursive:true, mode:0o700});
  // Make the database and its journal private even if the parent is shared.
  const dir = path.join(root, 'box-sync');
  fs.mkdirSync(dir, {recursive:true, mode:0o700});
  if (fs.realpathSync(dir) !== dir || (fs.statSync(dir).mode & 0o077)) throw Error('Unsafe database directory');
  const file = path.join(dir, 'store.sqlite');
  if (fs.existsSync(file) && (fs.realpathSync(file) !== file || !fs.statSync(file).isFile()))
    throw Error('Unsafe database path');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF; CREATE TABLE IF NOT EXISTS boxes (' +
    'id TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0, data TEXT) STRICT');
  if (!preview) db.exec("INSERT OR IGNORE INTO boxes(id) VALUES('single')");
  const register = db.prepare('INSERT INTO boxes(id) VALUES(?)');
  const known = db.prepare('SELECT 1 FROM boxes WHERE id=?');
  const read = db.prepare('SELECT version, CASE WHEN version<>? THEN data END AS data FROM boxes WHERE id=?');
  // One SQLite statement serializes comparison and replacement, including across processes.
  const swap = db.prepare('UPDATE boxes SET data=?, version=version+1 WHERE id=? AND version=? RETURNING version');
  return {
    preview, keyStat,
    close: () => db.close(),
    create() {
      const key = randomBytes(32).toString('base64url');
      register.run(previewId(key));
      return {key};
    },
    authenticate(req) {
      const auth = req.headersDistinct.authorization || [], custom = req.headersDistinct['x-dex-key'] || [];
      if (auth.length + custom.length !== 1) return null;
      const key = custom[0] || /^Bearer ([\w-]{43})$/.exec(auth[0])?.[1];
      if (!key || !validKey(key)) return null;
      if (!preview) return timingSafeEqual(secret, Buffer.from(key)) ? 'single' : null;
      const id = previewId(key);
      return known.get(id) ? id : null;
    },
    get: (id, version) => read.get(version, id),
    put: (id, version, data) => swap.get(data, id, version)
  };
}

function publicSite(site) {
  const index = path.join(site, 'index.html');
  if (fs.realpathSync(index) !== index) throw Error('Unsafe index.html');
  const files = new Set(['index.html', 'apple-touch-icon.png', 'fonts/nunito.woff2', 'fonts/OFL.txt',
    'img/nerolis-LICENSE.md', 'img/nerolis-NOTICE.md', 'pokesleep-tool-LICENSE.md',
    'tools/box-export/README.md', 'tools/box-export.zip']);
  // Only local client scripts and styles linked directly from the site's entry point.
  const tags = /<(?:link|script)\b[^>]*?\s(?:href|src)\s*=\s*["'](?:\.?\/)?((?:img\/)?[\w-]+\.(?:css|js))(?:[?#][^"']*)?["']/gi;
  for (const [, name] of fs.readFileSync(index, 'utf8').matchAll(tags)) files.add(name);
  return function serve(req, res, route, keyStat) {
    const name = route === '/' ? 'index.html' : route.slice(1);
    if (!route.startsWith('/') || (!files.has(name) && !/^img\/(?:[\w-]+\/)*[\w-]+\.(?:svg|webp|png)$/.test(name)))
      return send(res, 404);
    const file = path.join(site, name);
    try {
      if (fs.realpathSync(file) !== file) return send(res, 404);
      const stat = fs.statSync(file);
      if (!stat.isFile() || (keyStat && stat.dev === keyStat.dev && stat.ino === keyStat.ino)) return send(res, 404);
    } catch { return send(res, 404); }
    res.setHeader('Content-Type', mime[path.extname(file)]);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  };
}

function send(res, status, body) {
  res.statusCode = status;
  if (body !== undefined) res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

function sameOrigin(req) {
  const site = req.headers['sec-fetch-site'], origin = req.headers.origin;
  if (site && site !== 'same-origin') return false;
  if (!origin) return true;
  try {
    const url = new URL(origin);
    // A private HTTPS gateway can rewrite Host when it forwards same-origin requests.
    return /^https?:$/.test(url.protocol) && url.origin === origin &&
      (site === 'same-origin' || url.host === req.headers.host);
  } catch { return false; }
}

class BadRequest extends Error {
  constructor(status) { super(); this.status = status; }
}

function body(req, limit) {
  return new Promise((resolve, reject) => {
    if (Number(req.headers['content-length']) > limit) return reject(new BadRequest(limit ? 413 : 400));
    let length = 0;
    const chunks = [];
    req.on('data', chunk => {
      if (length > limit) return;
      length += chunk.length;
      if (length <= limit) chunks.push(chunk);
      else reject(new BadRequest(limit ? 413 : 400));
    });
    req.once('error', reject);
    req.once('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

async function api(req, res, store, route, query) {
  if (!sameOrigin(req)) return send(res, 403);
  if (route === '/api/box/create') {
    if (!store.preview) return send(res, 404);
    if (req.method !== 'POST') return send(res, 405);
    if (req.headers['x-dex-preview'] !== '1') return send(res, 403);
    if (query) return send(res, 400);
    await body(req, 0);
    return send(res, 200, store.create());
  }
  const id = store.authenticate(req);
  if (!id) return send(res, 401);
  if (req.method === 'GET') {
    if (query && !/^version=(0|[1-9]\d*)$/.test(query)) return send(res, 400);
    const version = query ? Number(query.slice(8)) : -1;
    if (!Number.isSafeInteger(version)) return send(res, 400);
    const row = store.get(id, version);
    if (!row.version) return send(res, 404);
    return row.version === version ? send(res, 204) : send(res, 200, row);
  }
  if (req.method !== 'PUT') return send(res, 405);
  if (query) return send(res, 400);
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '') ||
      req.headers['content-encoding']) return send(res, 415);
  const text = await body(req, MAX_BODY);
  let input;
  try { input = JSON.parse(text); } catch { return send(res, 400); }
  if (!input || Object.keys(input).length !== 2 || !Number.isSafeInteger(input.version) ||
      input.version < 0 || input.version >= Number.MAX_SAFE_INTEGER || typeof input.data !== 'string') return send(res, 400);
  if (input.data.length > MAX_DATA) return send(res, 413);
  if (!/^[\w-]+$/.test(input.data)) return send(res, 400);
  const row = store.put(id, input.version, input.data);
  return row ? send(res, 200, row) : send(res, 409);
}

function createSyncServer(env = process.env) {
  if (!env.SITE_DIR) throw Error('Set SITE_DIR');
  const site = fs.realpathSync(env.SITE_DIR);
  if (site === path.parse(site).root) throw Error('Refusing filesystem root');
  const serve = publicSite(site), store = openStorage(env, site);
  const server = http.createServer({requestTimeout:30000}, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const q = req.url.indexOf('?'), route = q < 0 ? req.url : req.url.slice(0, q);
    try {
      if (route === '/api/box' || route === '/api/box/create')
        return await api(req, res, store, route, q < 0 ? '' : req.url.slice(q+1));
      if (!['GET','HEAD'].includes(req.method)) return send(res, 405);
      if (route === '/box-sync-config.json')
        return send(res, 200, store.preview ? {provider:'relay', preview:true} : {provider:'relay'});
      return serve(req, res, route, store.keyStat);
    } catch (error) {
      if (!res.headersSent) {
        res.setHeader('Connection', 'close');
        send(res, error instanceof BadRequest ? error.status : 500);
      } else res.destroy();
    }
  });
  server.once('close', store.close);
  return server;
}

module.exports = {createSyncServer};
if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid PORT');
  const server = createSyncServer();
  server.listen(port, process.env.HOST || '127.0.0.1', () => {
    console.log('Box sync listening on port ' + server.address().port);
  });
}
