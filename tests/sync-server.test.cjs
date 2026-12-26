'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {once} = require('node:events');
const {createSyncServer} = require('../tools/box-sync/server.cjs');

// All fixtures, keys and databases are disposable. Bind only ephemeral loopback ports.
const randomKey = () => randomBytes(32).toString('base64url');
const bearer = key => ({Authorization:'Bearer ' + key});
const put = (key, version, data) => ({
  method:'PUT', headers:{...bearer(key), 'Content-Type':'application/json'},
  body:JSON.stringify({version,data})
});
const provision = {method:'POST',headers:{'X-Dex-Preview':'1'}};
function fixture(t, preview = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'dex-test-'));
  const site = path.join(root,'site'), sync = path.join(root,'sync'), file = path.join(root,'pairing');
  const servers = new Set(), key = randomKey();
  t.after(async () => {
    for (const server of servers) await close(server);
    fs.rmSync(root, {recursive:true, force:true});
  });
  fs.mkdirSync(site);
  fs.writeFileSync(path.join(site,'index.html'), '<script src="app.js"></script><link href="box-sync.css" rel="stylesheet">');
  fs.writeFileSync(path.join(site,'app.js'), '/* test client */');
  fs.writeFileSync(path.join(site,'box-sync.css'), 'body{}');
  fs.writeFileSync(file,key+'\n',{mode:0o600});
  const env = {SITE_DIR:site,SYNC_DIR:sync,...(preview ? {SYNC_PREVIEW:'1'} : {SYNC_KEY_FILE:file})};
  async function close(server) {
    const closed = once(server,'close');
    server.close();
    server.closeAllConnections();
    await closed;
    servers.delete(server);
  }
  async function start() {
    const server = createSyncServer(env);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    servers.add(server);
    const base = 'http://127.0.0.1:' + server.address().port;
    const request = (url, options) => fetch(base+url, options);
    return {base,request,box:(options,query='')=>request('/api/box'+query,options),close:()=>close(server)};
  }
  return {root,site,sync,file,key,env,start};
}
function raw(base, route, headers, method='GET', chunks=[]) {
  return new Promise((resolve,reject) => {
    const u = new URL(base);
    const req = http.request({host:u.hostname,port:u.port,path:route,method,headers}, res => {
      res.resume();
      res.on('end',()=>resolve(res.statusCode));
    });
    req.on('error', reject);
    for (const chunk of chunks) req.write(chunk);
    req.end();
  });
}

test('setup rejects missing key, weak key format and storage inside the site, including aliases', t => {
  const {env,site,root,file} = fixture(t);
  assert.throws(()=>createSyncServer({...env,SYNC_KEY_FILE:undefined}),/SYNC_KEY_FILE/);
  assert.throws(()=>createSyncServer({...env,SYNC_DIR:undefined}),/SYNC_DIR/);
  assert.throws(()=>createSyncServer({...env,SYNC_DIR:path.join(site,'private')}),/SYNC_DIR/);
  const alias = path.join(root,'alias');
  fs.symlinkSync(site,alias);
  assert.throws(()=>createSyncServer({...env,SYNC_DIR:alias}),/separate/);
  assert.throws(()=>createSyncServer({...env,SYNC_DIR:path.join(alias,'private')}),/separate/);
  assert.ok(!fs.existsSync(path.join(site,'private')));
  const exposed = path.join(site,'private.key');
  fs.copyFileSync(file,exposed);
  assert.throws(()=>createSyncServer({...env,SYNC_KEY_FILE:exposed}),/outside/);
  fs.writeFileSync(file,'short');
  assert.throws(()=>createSyncServer(env),/32-byte/);
});

test('static responses expose client assets only, never hidden files, source directories, aliases or secrets', async t => {
  const {site,file,start} = fixture(t);
  for(const name of ['tests/example.js','tools/box-sync/server.cjs','.git/config','server.js',
    'backup.json','img/15.webp','img/.hidden.png','img/extra.js','box-sync-config.json']) {
    const target=path.join(site,name);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,'fixture');
  }
  fs.symlinkSync(file,path.join(site,'img','secret.png'));
  fs.linkSync(file,path.join(site,'img','copy.png'));
  const {request,base} = await start();
  for (const route of ['/','/index.html','/app.js?v=4','/box-sync.css','/img/15.webp']) {
    const response=await request(route);
    assert.equal(response.status,200,route);
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.equal(response.headers.get('access-control-allow-origin'),null);
    assert.ok(await response.text());
  }
  assert.deepEqual(await (await request('/box-sync-config.json')).json(),{provider:'relay'});
  for (const route of ['/tests/example.js','/tools/box-sync/server.cjs','/.git/config','/server.js',
    '/backup.json','/img/.hidden.png','/img/secret.png','/img/copy.png','/img/extra.js',
    '/..%2Fpairing','/img/../app.js','/%2e%2e/pairing','/img/%00.png','//app.js','/sync/box-sync/store.sqlite'])
    assert.equal(await raw(base,route,{}),404,route);
  const head = await request('/app.js',{method:'HEAD'});
  assert.equal(head.status,200);
  assert.equal(await head.text(),'');
});

test('both credential transports require a single valid key, without CORS, cookies or query authentication', async t => {
  const {key,start} = fixture(t);
  const {request,base,box} = await start();
  for (const headers of [{},bearer(randomKey()),bearer(key.slice(1)),{'X-Dex-Key':randomKey()},
    {...bearer(key),'X-Dex-Key':key},{Cookie:'token='+key}]) {
    const res=await box({headers});
    assert.equal(res.status,401);
    assert.match(res.headers.get('cache-control'),/no-store/);
    assert.equal(res.headers.get('access-control-allow-origin'),null);
    assert.equal(await res.text(),'');
  }
  assert.equal(await raw(base,'/api/box',{Authorization:['Bearer '+key,'Bearer '+key]}),401);
  assert.equal((await box({},'?key='+key)).status,401);
  assert.equal((await box({headers:bearer(key)})).status,404);
  assert.equal((await box({headers:{'X-Dex-Key':key}})).status,404);
  assert.equal((await request('/api/box/create',provision)).status,404);
  assert.equal((await box({headers:{...bearer(key),Origin:'https://unrelated.invalid'}})).status,403);
  const preflight = await box({method:'OPTIONS',headers:{Origin:'https://unrelated.invalid'}});
  assert.equal(preflight.status,403);
  assert.equal(preflight.headers.get('access-control-allow-origin'),null);
});

test('GET, version probe, conditional replacement and persistence preserve opaque ciphertext', async t => {
  const {key,start} = fixture(t);
  const {box,close} = await start(), get={headers:{'X-Dex-Key':key}};
  assert.equal((await box(get,'?version=0')).status,404);
  assert.equal((await box(put(key,3,'abc'))).status,409);
  const data='opaque_test-value';
  assert.deepEqual(await (await box(put(key,0,data))).json(),{version:1});
  assert.equal((await box(put(key,0,'other'))).status,409);
  assert.deepEqual(await (await box(get)).json(),{version:1,data});
  const same=await box(get,'?version=1');
  assert.equal(same.status,204);
  assert.equal(await same.text(),'');
  for (const query of ['?version=-1','?version=x','?version=1&version=2','?version=9007199254740992','?other=1'])
    assert.equal((await box(get,query)).status,400);
  assert.deepEqual(await (await box(put(key,1,'next'))).json(),{version:2});
  await close();
  const fresh=await start();
  assert.deepEqual(await (await fresh.box(get,'?version=1')).json(),{version:2,data:'next'});
});

test('competing writes on independent connections to the same database have exactly one winner', async t => {
  const {key,start} = fixture(t);
  const servers = [await start(),await start()];
  const results = await Promise.all(Array.from({length:10},(_,i)=>servers[i%2].box(put(key,0,'data_'+i))));
  const statuses=results.map(r=>r.status);
  assert.equal(statuses.filter(n=>n===200).length,1);
  assert.equal(statuses.filter(n=>n===409).length,9);
  const res=await servers[0].box({headers:bearer(key)});
  assert.deepEqual(await res.json(),{version:1,data:'data_'+statuses.indexOf(200)});
});

test('limits apply before storage, including malformed and streamed requests', async t => {
  const {key,start} = fixture(t);
  const {box,base} = await start();
  const opts=put(key,0,'valid');
  for (const input of [null,[],{}, {version:0,data:'ok',extra:1},{version:0,data:''},{version:0,data:'abc='},
    {version:0,data:'a+b'},{version:0,data:'a/b'},{version:0,data:4},{version:-1,data:'x'},
    {version:0.5,data:'x'},{version:'0',data:'x'},{version:Number.MAX_SAFE_INTEGER,data:'x'}])
    assert.equal((await box({...opts,body:JSON.stringify(input)})).status,400);
  assert.equal((await box({...opts,body:'{'})).status,400);
  assert.equal((await box({...opts,headers:bearer(key)})).status,415);
  assert.equal((await box(put(key,0,'a'.repeat(4_100_001)))).status,413);
  assert.equal(await raw(base,'/api/box',opts.headers,'PUT',[' '.repeat(2_100_000),' '.repeat(2_100_000)]),413);
  assert.equal((await box({headers:bearer(key)})).status,404);
  const maximum='z'.repeat(4_100_000);
  assert.equal((await box(put(key,0,maximum))).status,200);
  const retrieved=await (await box({headers:bearer(key)})).json();
  assert.equal(retrieved.data.length,maximum.length);
  assert.ok(retrieved.data===maximum);
});

test('explicit private preview issues isolated random namespaces only through a guarded empty POST', async t => {
  const {start} = fixture(t,true);
  const {request,box,base,close} = await start();
  assert.deepEqual(await (await request('/box-sync-config.json')).json(),{provider:'relay',preview:true});
  const url='/api/box/create';
  assert.equal((await request(url)).status,405);
  assert.equal((await request(url,{method:'POST'})).status,403);
  for (const extra of [{Origin:'null'},{Origin:'https://other.invalid'},{'Sec-Fetch-Site':'same-site'},{'Sec-Fetch-Site':'cross-site'}])
    assert.equal((await request(url,{method:'POST',headers:{...provision.headers,...extra}})).status,403);
  assert.equal((await request(url,{...provision,body:'x'})).status,400);
  const issue=async()=>{
    const res=await request(url,{method:'POST',headers:{...provision.headers,Origin:base}});
    assert.equal(res.status,200);
    assert.match(res.headers.get('cache-control'),/no-store/);
    const result=await res.json();
    assert.deepEqual(Object.keys(result),['key']);
    assert.ok(/^[\w-]{43}$/.test(result.key));
    return result.key;
  };
  const a=await issue(), b=await issue();
  assert.ok(a!==b);
  assert.equal((await box(put(randomKey(),0,'no'))).status,401);
  const upload=put(a,0,'fromA');
  upload.headers={'X-Dex-Key':a,'Content-Type':'application/json; charset=utf-8'};
  assert.equal((await box(upload)).status,200);
  assert.equal((await box({headers:bearer(b)})).status,404);
  assert.equal((await box(put(b,0,'fromB'))).status,200);
  await close();
  const fresh=await start();
  for (const [key,data] of [[a,'fromA'],[b,'fromB']]) {
    const res=await fresh.box({headers:bearer(key)});
    assert.deepEqual(await res.json(),{version:1,data});
  }
});
