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

test('only known encrypted paths are supported and the fieldbook is read-only',async()=>{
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

const branch = extra=>metadata({default_branch:'main',...extra});
const root = '1'.repeat(40), head = '2'.repeat(40), updatedRoot = '3'.repeat(40), commit = '4'.repeat(40);
const item = (path,hash=sha,extra)=>({path,sha:hash,type:'blob',mode:'100644',size:payload.length,...extra});
const tree = (entries,extra)=>Response.json({sha:root,truncated:false,tree:entries,...extra});
const ref = hash=>Response.json({object:{type:'commit',sha:hash}});
const parent = (hash=root)=>Response.json({sha:head,tree:{sha:hash}});
async function round(...queue){
  const {create,calls}=mock(...queue);
  return {client:await create.session({repo,token}),calls};
}

test('one metadata and one tree request cover all unchanged resources and misses',async()=>{
  const {client,calls}=await round(branch(),tree([
    item('box-v1.enc'),item('cooking-v2.enc',next),item('ratings-v1.enc'),item('fieldbook-v1.enc'),
    {path:'unrelated',type:'tree'}
  ]),new Response(payload),new Response(payload));
  assert.equal(client.empty,false);
  assert.deepEqual(structuredClone(client.versions),{
    box:sha,inventory:0,candy:0,friendship:0,cooking:next,fieldbook:sha,progress:0,ratings:sha
  });
  for(const key of ['box','fieldbook','ratings']) assert.equal(await client.read(key,sha),null);
  assert.deepEqual(structuredClone(await client.read('progress',0)),{version:0});
  assert.deepEqual(calls.map(c=>c.url),[api,api+'/git/trees/main']);
  assert.deepEqual(structuredClone(await client.read('cooking',sha)),{version:next,data:payload});
  assert.equal(await client.readBase(sha),payload);
  assert.deepEqual(calls.slice(2).map(c=>c.url),[api+'/git/blobs/'+next,api+'/git/blobs/'+sha]);
  assert.ok(calls.slice(2).every(c=>c.headers.Accept==='application/vnd.github.raw+json'));
  await assert.rejects(client.readBase('../unknown'),error('invalid'));
  await assert.rejects(client.read('constructor'),error('invalid'));
  await assert.rejects(client.read('box','bad'),error('invalid'));
  assert.equal(calls.length,4);
});

test('a partial tree or unsafe entry cannot masquerade as an empty vault',async()=>{
  const file=item('box-v1.enc');
  for(const invalid of [
    tree([],{truncated:true}),tree([],{sha:'../unsafe'}),tree([file,file]),
    tree([{...file,mode:'120000'}]),tree([{...file,type:'tree'}]),
    tree([{...file,sha:'not sha'}]),tree([{...file,size:0}])
  ]) await assert.rejects(round(branch(),invalid),error('invalid'));
  await assert.rejects(round(branch(),tree([{...file,size:4100001}])),error('tooLarge'));
  await assert.rejects(round(branch({private:false})),error('private'));
  await assert.rejects(round(branch({default_branch:'../other'})),error('invalid'));
  await assert.rejects(round(branch({size:1}),failure(409)),error('missing'));
  await assert.rejects(round(branch({size:0}),failure(404)),error('missing'));
  const {client}=await round(branch(),tree([file]),new Response(payload+'A_'));
  await assert.rejects(client.read('box'),error('invalid'));
});

test('an empty repository can be bootstrapped with one encrypted file',async()=>{
  const {client,calls}=await round(branch({size:0}),failure(409),branch(),written());
  assert.equal(client.empty,true);
  assert.deepEqual(structuredClone(await client.read('box')),{version:0});
  await assert.rejects(client.writeMany({box:payload,candy:payload}),error('missing'));
  assert.equal(await client.write('box',0,payload),next);
  assert.equal(client.versions.box,next);
  assert.equal(calls[3].url,contents);
  assert.equal(JSON.parse(calls[3].body).sha,undefined);
});

test('a tree may omit blob sizes but the actual encrypted bytes remain bounded',async()=>{
  const {client}=await round(branch(),tree([item('box-v1.enc',sha,{size:undefined})]),
    new Response(payload),new Response(payload,{headers:{'Content-Length':'4100001'}}));
  assert.equal((await client.read('box')).data,payload);
  await assert.rejects(client.read('box'),error('tooLarge'));
});

test('a one-file change uses Contents CAS only for that resource',async()=>{
  const {client,calls}=await round(branch(),tree([item('cooking-v2.enc')]),branch(),written(),branch(),failure(409));
  for(const invalid of [null,{},[],{fieldbook:payload},{box:payload,'../x':payload},{unknown:payload},{cooking:'!'}])
    await assert.rejects(client.writeMany(invalid),error('invalid'));
  await assert.rejects(client.write('cooking',0,payload),error('conflict'));
  assert.equal(calls.length,2);
  const versions=await client.writeMany({cooking:payload});
  assert.equal(versions.cooking,next);
  assert.equal(await client.read('cooking',next),null);
  assert.deepEqual(calls.map(c=>c.method),['GET','GET','GET','PUT']);
  assert.equal(calls[3].url,api+'/contents/cooking-v2.enc');
  assert.deepEqual(JSON.parse(calls[3].body),{sha,message:'Sync encrypted cooking',content:btoa(payload),branch:'main'});
  await assert.rejects(client.write('cooking',next,payload),error('conflict'));
  assert.equal(client.versions.cooking,next);
});

const changed={box:payload,candy:payload};
const prepared=()=>[branch(),tree([item('box-v1.enc')]),branch(),ref(head),parent(),
  tree([item('box-v1.enc',next),item('candy-v2.enc',next)],{sha:updatedRoot}),Response.json({sha:commit})];
test('a branch listing can identify the commit while base_tree must identify its root tree',async()=>{
  const listing=tree([item('box-v1.enc')],{sha:head});
  const {client,calls}=await round(branch(),listing,...prepared().slice(2),ref(commit));
  await client.writeMany(changed);
  assert.equal(JSON.parse(calls[5].body).base_tree,root);
  assert.deepEqual(JSON.parse(calls[6].body).parents,[head]);
  assert.deepEqual(JSON.parse(calls[7].body),{sha:commit,force:false});
  assert.equal(client.versions.box,next);
});

test('a branch listing from an earlier commit blocks publication before creating Git objects',async()=>{
  const listing=tree([item('box-v1.enc')],{sha:head});
  const {client,calls}=await round(branch(),listing,branch(),ref(commit),
    Response.json({sha:commit,tree:{sha:updatedRoot}}));
  await assert.rejects(client.writeMany(changed),error('conflict'));
  assert.ok(calls.every(c=>c.method==='GET'));
  assert.equal(client.versions.box,sha);
});

test('a truncated create response requires a full tree pinned to the candidate SHA',async()=>{
  const partial=()=>[...prepared().slice(0,5),tree([],{sha:updatedRoot,truncated:true})];
  const entries=['box-v1.enc','candy-v2.enc'].map(path=>item(path,next,{size:undefined}));
  const {client,calls}=await round(...partial(),tree(entries,{sha:updatedRoot}),Response.json({sha:commit}),ref(commit));
  await client.writeMany(changed);
  assert.equal(calls[6].url,api+'/git/trees/'+updatedRoot);
  assert.equal(client.versions.box,next);
  for(const bad of [tree(entries),tree(entries,{sha:updatedRoot,truncated:true}),tree([],{sha:updatedRoot})]){
    const failed=await round(...partial(),bad);
    await assert.rejects(failed.client.writeMany(changed),error('invalid'));
    assert.equal(failed.client.versions.box,sha);
    assert.equal(failed.calls.length,7);
  }
});

test('multi-file updates reuse the original tree and advance the branch in one fast-forward',async()=>{
  const {client,calls}=await round(...prepared(),ref(commit));
  let checks=0;
  const versions=await client.writeMany(changed,async()=>{checks++});
  assert.equal(checks,2);
  assert.equal(versions.box,next);
  assert.equal(versions.candy,next);
  assert.equal(await client.read('candy',next),null);
  assert.deepEqual(calls.map(c=>[c.method,c.url.slice(api.length)]),[
    ['GET',''],['GET','/git/trees/main'],['GET',''],['GET','/git/ref/heads/main'],
    ['GET','/git/commits/'+head],['POST','/git/trees'],['POST','/git/commits'],['PATCH','/git/refs/heads/main']
  ]);
  assert.deepEqual(JSON.parse(calls[5].body),{base_tree:root,tree:['box-v1.enc','candy-v2.enc']
    .map(path=>({path,mode:'100644',type:'blob',content:payload}))});
  assert.deepEqual(JSON.parse(calls[6].body),{message:'Sync encrypted data',tree:updatedRoot,parents:[head]});
  assert.deepEqual(JSON.parse(calls[7].body),{sha:commit,force:false});
  assert.ok(calls.every(c=>!c.body?.includes(token)&&!c.url.includes(token)));
});

test('concurrent writes, revoked access, local edits or a lost reply never advance a session baseline',async()=>{
  for(const [responses,code] of [
    [[branch({private:false})],'private'],[[branch({default_branch:'other'})],'private'],
    [[branch(),ref(head),parent(updatedRoot)],'conflict'],
    [[...prepared().slice(2),failure(422)],'conflict'],
    [[...prepared().slice(2),new Error(token)],'offline'],
    [[...prepared().slice(2),ref(head)],'invalid']
  ]){
    const {client,calls}=await round(branch(),tree([item('box-v1.enc')]),...responses);
    await assert.rejects(client.writeMany(changed),error(code));
    assert.equal(calls.length,responses.length+2);
    assert.equal(client.versions.box,sha);
    assert.equal(client.versions.candy,0);
  }
  const {client,calls}=await round(...prepared());
  let checks=0;
  await assert.rejects(client.writeMany(changed,()=>{if(++checks===2)throw Error('busy')}),error('busy'));
  assert.ok(calls.every(c=>c.method!=='PATCH'));
  assert.equal(client.versions.box,sha);
});
