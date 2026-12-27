'use strict';
// Synthetic comparison data and an in-memory repository. No external access.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {gzipSync}=require('node:zlib');
const repo='test-owner/fixture';
const model='v=example';
const script=name=>new vm.Script(readFileSync(require.resolve('../'+name+'.js'),'utf8'),{filename:name+'.js'});
const scripts=['sync-storage','sync-github','sync-ratings'].map(script);
function device(fetch){
  const w=vm.createContext({crypto,TextEncoder,TextDecoder,atob,btoa,Blob,
    CompressionStream,DecompressionStream,fetch,AbortSignal});
  w.window=w;
  for(const s of scripts)s.runInContext(w);
  return w;
}
function scores(i){
  const best={subs:[2,7,12],foods:[5,11],skillLevel:6,nature:'Brave'};
  const regular={peak:12345.67,pr:95,pool:204000,rank:9092,value:1234.56789012345+i,best,source:'model'};
  return {regular,ingB:null,'food-13':{...regular,rank:204001,pr:0,value:0}};
}
const entries=()=>new Map([['sample',scores(0)],['示例',scores(1)]]);
const packed=value=>gzipSync(JSON.stringify(value)).toString('base64');

test('rating snapshots round-trip outputs, peaks, zeroes, missing metrics and identities losslessly',async()=>{
  const {SyncRatings:wire}=device();
  const map=entries();
  const text=await wire.encode(map,model);
  assert.match(text,/^[a-z0-9+/]+=*$/i);
  assert.deepEqual(structuredClone(await wire.decode(text,model)),map);
  assert.equal(await wire.decode(text,'v=new'),null);
  assert.equal((await wire.decode(await wire.encode([],model),model)).size,0);
});

test('ratings reject invalid framing, malformed entries, duplicate keys and oversized expansion',async()=>{
  const {SyncRatings:wire}=device();
  const malicious=rows=>packed({format:'my-sleep-dex/ratings/1',model,rows});
  const row=['x',scores(1)];
  for(const rows of [[row,row],[['x',null]],[['x',[]]],[['x']],[row,'x'],[[0,{}]]]){
    await assert.rejects(wire.encode(rows,model),/^Error: invalid$/);
    await assert.rejects(wire.decode(malicious(rows),model),/^Error: invalid$/);
  }
  const text=await wire.encode(entries(),model);
  for(const data of [null,'','__secret__',btoa('not gzip'),text.slice(0,-4),text+'\n',
    gzipSync('invalid JSON').toString('base64'),packed({format:'box',model,rows:[]})])
    await assert.rejects(wire.decode(data,model),/^Error: invalid$/);
  await assert.rejects(wire.decode('A'.repeat(3100000),model),/^Error: tooLarge$/);
  const bomb=gzipSync(Buffer.alloc(24*1024*1024+1)).toString('base64');
  await assert.rejects(wire.decode(bomb,model),/^Error: tooLarge$/);
});

test('a full synthetic comparison set stays inside the encrypted transport budget',async()=>{
  const {SyncRatings:wire,BoxSyncStorage:io}=device();
  const rows=new Map();
  for(let i=0;i<2600;i++){
    const s=scores(i);
    for(const name of ['favorite','berry','berryCount','skill','food','ingA'])
      s[name]={...s.regular,value:s.regular.value/(name.length+i+1)};
    rows.set('comparison/'+i,s);
  }
  const text=await wire.encode(rows,model);
  const envelope=await io.seal(await io.importKey(io.random()),'size',text);
  assert.ok(envelope.length<1_000_000);
  const copy=await wire.decode(text,model);
  assert.equal(copy.size,rows.size);
  assert.deepEqual(structuredClone(copy.get('comparison/2599')),rows.get('comparison/2599'));
});

test('GitHub stores only authenticated ratings ciphertext, isolated by resource and repository',async()=>{
  let content,sha,attempts=0;
  const fetch=async(url,{method,body})=>{
    const api='https://api.github.com/repos/'+repo;
    if(url===api)return Response.json({full_name:repo,id:10,private:true,permissions:{push:true}});
    const path='ratings-v1.enc';
    assert.equal(url,api+'/contents/'+path);
    if(method==='GET')return sha?Response.json({type:'file',path,size:atob(content).length,
      sha,encoding:'base64',content}):new Response(null,{status:404});
    assert.equal(method,'PUT');
    attempts++;
    const request=JSON.parse(body);
    if(request.sha!==sha)return new Response(null,{status:409});
    content=request.content;
    sha=attempts.toString(16).padStart(40,'0');
    return Response.json({content:{sha}});
  };
  const {SyncRatings:a,BoxSyncStorage:io}=device(fetch),{SyncRatings:b}=device(fetch);
  const link={provider:'github',repo,token:'github_pat_TEST',secret:io.random()};
  await assert.rejects(a.read({...link,provider:'relay'}),/^Error: invalid$/);
  assert.deepEqual(structuredClone(await a.read(link)),{version:0});
  const first=await a.write(link,0,entries(),model);
  assert.equal(first,sha);
  const ciphertext=atob(content),key=await io.importKey(link.secret);
  assert.notEqual(ciphertext,await a.encode(entries(),model));
  for(const context of ['my-sleep-dex/box/1/github/'+repo,'my-sleep-dex/ratings/1/github/another/vault'])
    await assert.rejects(io.open(key,context,ciphertext),/^Error: key$/);
  const peer=await b.read(link);
  assert.equal(peer.version,first);
  assert.deepEqual(structuredClone(await b.decode(peer.data,model)),entries());
  assert.equal(await b.read(link,first),null);
  await assert.rejects(b.read({...link,secret:io.random()}),/^Error: key$/);
  const next=await b.write(link,first,entries(),model);
  assert.notEqual(next,first);
  assert.notEqual(atob(content),ciphertext);
  await assert.rejects(a.write(link,first,entries(),model),/^Error: conflict$/);
  assert.equal(attempts,3);
});
