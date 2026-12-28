'use strict';
// Mock fetch only. The browser module has no access to real accounts or files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../sync-github.js'),'utf8');
const repo = 'example-owner/Vault';
const token = 'github_pat_' + 'X'.repeat(22) + '_' + 'Y'.repeat(59);
const api = 'https://api.github.com/repos/' + repo;
const contents = api + '/contents/box-v1.enc';
const sha = 'a'.repeat(40), next = 'b'.repeat(40);
const payload = 'AQ_A-_bG';
const metadata = extra => Response.json({
  id:72,full_name:repo.toLowerCase(),private:true,visibility:'private',permissions:{push:true},...extra
});
const stored = extra => Response.json({
  type:'file',path:'box-v1.enc',size:payload.length,sha,
  encoding:'base64',content:btoa(payload).slice(0,4)+'\n'+btoa(payload).slice(4)+'\n',
  download_url:'https://untrusted.invalid/files',...extra
});
const written = () => Response.json({content:{sha:next},commit:{sha:'c'.repeat(40)}},{status:201});
const failure = (status,headers) => new Response('server details '+token,{status,headers});
function mock(...queue) {
  const calls = [];
  const context = {window:{},atob,btoa,AbortSignal,async fetch(url,options) {
    calls.push({url,...options});
    const result = queue.shift();
    if (!result || result instanceof Error) throw result;
    return result;
  }};
  vm.runInNewContext(source,context,{filename:'sync-github.js'});
  const create = context.window.BoxGithub;
  return {create,client:create({repo,token}),calls};
}
function error(message) {
  return e => e.name === 'Error' && e.message === message && !e.cause && !e.stack.includes(token);
}

test('GitHub accepts only an owner/repo identifier and a fine-grained credential',()=>{
  const {create,calls} = mock();
  for (const bad of [null,'','a','owner/repo/sub','owner/..','owner/.','owner/repo.git',
    'owner/aa?b','owner/x#b','owner/%2f','owner/x\\y',' x/y','a@b/c','-bad/x','a--b/c',
    'https://github.com/example-owner/Vault','x/'.padEnd(103,'v'),'x'.repeat(40)+'/v']) {
    assert.throws(()=>create({repo:bad,token}),error('invalid'));
  }
  assert.throws(()=>create({repo:'CoopJiang/My-Sleep-Dex',token}),error('private'));
  for (const bad of [null,{},'','ghp_fake','github_pat_','Bearer '+token,token+' ',token+'\r\nX: 1']) {
    assert.throws(()=>create({repo,token:bad}),error('auth'));
  }
  assert.equal(calls.length,0);
});

test('GitHub reads the pinned path, decodes once, and distinguishes absent and unchanged',async()=>{
  const {client,calls} = mock(metadata(),failure(404),metadata(),stored(),metadata(),stored());
  assert.deepEqual(structuredClone(await client.read()),{version:0});
  assert.deepEqual(structuredClone(await client.read(0)),{version:sha,data:payload});
  assert.equal(await client.read(sha),null);
  assert.deepEqual(calls.map(q=>q.url),[api,contents,api,contents,api,contents]);
  assert.equal(calls[1].headers.Accept,'application/vnd.github.object+json');
  assert.equal(JSON.stringify(client),'{}');
});

test('GitHub rechecks private write access before create and update, using file SHA for CAS',async()=>{
  const {client,calls} = mock(metadata(),failure(404),metadata(),written(),metadata(),written());
  await client.read(null);
  assert.equal(await client.write(0,payload),next);
  assert.equal(await client.write(sha,payload),next);
  assert.deepEqual(calls.map(q=>q.url),[api,contents,api,contents,api,contents]);
  assert.deepEqual(calls.map(q=>q.method),['GET','GET','GET','PUT','GET','PUT']);
  for (const q of calls) {
    assert.equal(q.mode,'cors');
    assert.equal(q.credentials,'omit');
    assert.equal(q.referrer,'');
    assert.equal(q.referrerPolicy,'no-referrer');
    assert.equal(q.cache,'no-store');
    assert.equal(q.redirect,'error');
    assert.equal(q.headers.Authorization,'Bearer '+token);
    assert(!Object.keys(q.headers).some(k=>k.toLowerCase()==='cookie'));
    assert(!q.url.includes(token) && !q.body?.includes(token));
  }
  const first = JSON.parse(calls[3].body);
  assert.deepEqual(Object.keys(first).sort(),['content','message']);
  assert.equal(first.content,btoa(payload));
  assert(!first.message.includes(payload));
  assert.deepEqual(JSON.parse(calls[5].body),{...first,sha});
});

test('GitHub rejects unsafe metadata or repository replacement before sending ciphertext',async()=>{
  for (const change of [{private:false},{visibility:'public'},{visibility:'internal'},
    {permissions:{pull:true}},{permissions:null},{disabled:true},{archived:true},
    {full_name:'example-owner/renamed'},{id:73}]) {
    const {client,calls} = mock(metadata(),stored(),metadata(change));
    await client.read();
    await assert.rejects(client.write(sha,payload),error('private'));
    assert.equal(calls.length,3);
    assert(calls.every(q=>q.method==='GET'));
  }
  for(const res of [failure(301),{status:200,redirected:true},{status:200,url:'https://other.invalid'}]){
    const {client,calls}=mock(res);
    await assert.rejects(client.read(),error('private'));
    assert.equal(calls.length,1);
  }
});

test('GitHub reports stale writes and concurrent creation without retrying or overwriting',async()=>{
  for (const [version,status] of [[0,422],[sha,409],[sha,412],[sha,422]]) {
    const {client,calls} = mock(metadata(),failure(status));
    await assert.rejects(client.write(version,payload),error('conflict'));
    assert.deepEqual(calls.map(q=>q.method),['GET','PUT']);
  }
});

test('GitHub reads large envelopes by immutable blob, ignoring download URLs and branch changes',async()=>{
  const data = 'A'.repeat(4100000);
  const file = () => stored({encoding:'none',content:'',size:data.length});
  const {client,calls} = mock(metadata(),file(),metadata(),file(),new Response(data),metadata(),written());
  assert.equal(await client.read(sha),null);
  const result = await client.read(next);
  assert.equal(result.version,sha);
  assert.equal(result.data,data);
  assert.equal(calls[4].url,api+'/git/blobs/'+sha);
  assert.equal(calls[4].headers.Accept,'application/vnd.github.raw+json');
  assert.equal(calls[4].redirect,'error');
  assert.equal(calls[4].credentials,'omit');
  assert.equal(await client.write(sha,data),next);
  assert.equal(JSON.parse(calls[6].body).content,btoa(data));
});

test('GitHub refuses invalid versions, non-envelope inputs, unexpected files and excessive sizes',async()=>{
  const {client,calls} = mock();
  for (const bad of ['raw plaintext','<xml>','====','a','abc+/','a\nb',null,{},''])
    await assert.rejects(client.write(0,bad),error('invalid'));
  for (const bad of ['0','',1,-1,'../bad',{},'z'.repeat(40)]) {
    await assert.rejects(client.read(bad),error('invalid'));
    await assert.rejects(client.write(bad,payload),error('invalid'));
  }
  await assert.rejects(client.write(0,'a'.repeat(4100001)),error('tooLarge'));
  assert.equal(calls.length,0);
  for (const change of [{type:'symlink'},{type:'dir'},{path:'other'},{sha:'../x'},
    {size:-1},{size:1},{content:'%%%'},{content:btoa('not-json!')},{submodule_git_url:'other'}]) {
    const x=mock(metadata(),stored(change));
    await assert.rejects(x.client.read(),error('invalid'));
    assert.equal(x.calls.length,2);
  }
  const large = mock(metadata(),stored({size:4100001}));
  await assert.rejects(large.client.read(),error('tooLarge'));
  assert.equal(large.calls.length,2);
  const raw = mock(metadata(),stored({encoding:'none',content:''}),new Response(payload,{headers:{'Content-Length':'4100001'}}));
  await assert.rejects(raw.client.read(),error('tooLarge'));
});

test('GitHub errors never expose response bodies, fetch exceptions or credentials',async()=>{
  for (const [response,code] of [
    [failure(401),'auth'],[failure(403),'auth'],[failure(404),'auth'],[failure(429),'rate'],
    [failure(403,{'X-RateLimit-Remaining':'0'}),'rate'],[failure(403,{'Retry-After':'10'}),'rate'],
    [failure(503),'offline'],[failure(413),'tooLarge'],[new Error(token),'offline'],[new Response(token),'invalid']
  ]) {
    await assert.rejects(mock(response).client.read(),error(code));
  }
  await assert.rejects(mock(metadata(),failure(404)).client.write(sha,payload),error('missing'));
  await assert.rejects(mock(metadata(),new Error(token)).client.write(0,payload),error('offline'));
  await assert.rejects(mock(metadata(),Response.json({content:{sha:token}})).client.write(sha,payload),error('invalid'));
  const x=mock(metadata(),stored({encoding:'none',content:''}),failure(404));
  await assert.rejects(x.client.read(),error('missing'));
});

test('only the encrypted Box, progress and read-only fieldbook paths are supported',async()=>{
  const filename='fieldbook-v1.enc';
  const {calls,create}=mock(metadata(),stored({path:filename}),metadata(),stored({path:'box-v1.enc'}));
  for(const resource of ['','../progress','book','other.enc','__proto__','constructor',{}])
    assert.throws(()=>create({repo,token,resource}),error('invalid'));
  const book=create({repo,token,resource:'fieldbook'});
  await assert.rejects(book.write(0,payload),error('invalid'));
  await assert.rejects(book.write(sha,payload),error('invalid'));
  assert.equal(calls.length,0);
  assert.equal((await book.read(0)).data,payload);
  await assert.rejects(book.read(sha),error('invalid'));
  assert.equal(calls[1].url,api+'/contents/'+filename);
  assert.ok(calls.every(q=>q.method==='GET'));
});

test('progress writes use their own file SHA and never address the legacy Box path',async()=>{
  const path='progress-v1.enc';
  const {calls,create}=mock(metadata(),stored({path}),metadata(),failure(409),metadata(),written());
  const client=create({repo,token,resource:'progress'});
  const first=await client.read();
  await assert.rejects(client.write(first.version,payload),error('conflict'));
  assert.equal(await client.write(0,payload),next);
  assert.ok(calls.every(q=>q.url===api||q.url===api+'/contents/'+path));
  const [update,fresh]=calls.filter(q=>q.method==='PUT').map(q=>JSON.parse(q.body));
  assert.deepEqual(update,{...fresh,sha});
  assert.equal(atob(fresh.content),payload);
  assert.doesNotMatch(fresh.message,/Box|github_pat_/);
});

test('merge bases can only read a pinned Box blob after checking private write access',async()=>{
  const {client,calls,create}=mock(metadata(),new Response(payload),metadata({private:false}));
  for(const bad of [0,null,undefined,'',1,'../bad','g'.repeat(40)]){
    await assert.rejects(client.readBase(bad),error('invalid'));
  }
  for(const resource of ['progress','ratings','fieldbook']){
    await assert.rejects(create({repo,token,resource}).readBase(sha),error('invalid'));
  }
  assert.equal(calls.length,0);
  assert.equal(await client.readBase(sha),payload);
  assert.equal(calls[1].url,api+'/git/blobs/'+sha);
  assert.equal(calls[1].headers.Accept,'application/vnd.github.raw+json');
  await assert.rejects(client.readBase(next),error('private'));
  assert.equal(calls.length,3);
  for(const [body,code] of [[new Response('bad file'),'invalid'],[failure(404),'missing'],
    [new Response(payload,{headers:{'Content-Length':'4100001'}}),'tooLarge']]){
    await assert.rejects(mock(metadata(),body).client.readBase(sha),error(code));
  }
});

test('a failed pre-write check after GitHub permission verification cancels the PUT',async()=>{
  const {client,calls}=mock(metadata());
  await assert.rejects(client.write(sha,payload,async()=>{throw Error('busy')}),error('busy'));
  assert.equal(calls.length,1);
  assert.equal(calls[0].method,'GET');
});
