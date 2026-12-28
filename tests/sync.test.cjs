// Each VM has independent storage, Web Crypto, timers and connectivity. Only
// synthetic, allowlisted Box snapshots are sent, to a loopback server or a GitHub mock.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const vm=require('node:vm');
const {createSyncServer}=require('../tools/box-sync/server.cjs');

async function relay(t){
  const dir=mkdtempSync(join(tmpdir(),'dex-pair-'));
  const server=createSyncServer({SITE_DIR:join(__dirname,'..'),SYNC_DIR:dir,SYNC_PREVIEW:'1'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    rmSync(dir,{recursive:true});
  });
  return 'http://127.0.0.1:'+server.address().port+'/';
}

function database(records){
  return {open(){
    const op={result:{close(){},transaction(){
      const tx={objectStore(){
        return {get:k=>({result:structuredClone(records.get(k))}),
          put:(r,k)=>{records.set(k,structuredClone(r));return {}},
          delete:k=>{records.delete(k);return {}}};
      }};
      queueMicrotask(()=>tx.oncomplete());
      return tx;
    }}};
    queueMicrotask(()=>op.onsuccess());
    return op;
  }};
}
const scripts=['dex','yields','production','img/box-art','rating-plan','rating-results','live-teams','box-store','sync-storage','sync-github','sync']
  .map(file=>new vm.Script(readFileSync(join(__dirname,'..',file+'.js'),'utf8'),{filename:file+'.js'}));
async function device(url, previous={}, transport){
  const {values=new Map(),records=new Map()}=previous;
  let nextId=0;
  const events={},timers=new Map(),wire=[];
  const d={values,records,timers,wire,online:true,editing:false,refreshes:0};
  const addEventListener=(name,f)=>{events[name]=f};
  const w=vm.createContext({crypto,Blob,TextEncoder,TextDecoder,btoa,atob,AbortSignal,isSecureContext:true,
    localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},
    indexedDB:database(records),navigator:{locks:{request:(_,fn)=>fn()}},
    fetch:async(path,init)=>{
      wire.push({path,init});
      if(!d.online)throw Error('simulated network failure');
      if(transport)return transport(path,init);
      if(d.beforeRequest)await d.beforeRequest(path,init);
      return fetch(new URL(path,url),init);
    },
    Box:{isEditing:()=>d.editing,applied:()=>d.refreshes++},
    addEventListener,document:{addEventListener,hidden:false},
    clearTimeout:id=>timers.delete(id),setTimeout:(fn,delay)=>{timers.set(++nextId,{fn,delay});return nextId}
  });
  w.window=w;
  for(const script of scripts)script.runInContext(w);
  const store=w.BoxStore, sync=w.BoxSync;
  async function trigger(fn){
    const done=new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('sync timed out')),3000);
      const cancel=sync.subscribe(s=>{
        if(s.phase==='syncing')return;
        clearTimeout(timeout);cancel();setImmediate(resolve);
      });
    });
    fn();await done;
  }
  function tick(){
    assert.equal(timers.size,1);
    const [id,entry]=timers.entries().next().value;
    timers.delete(id);
    return trigger(entry.fn);
  }
  await trigger(events.DOMContentLoaded);
  return Object.assign(d,{store,sync,state:sync.getState,events,tick,
    level:()=>store.live.pokemon[0]?.level,
    edit:level=>store.replace({...store.live,
      pokemon:[{id:'1',level,nature:'Serious',skillLevel:1,subSkills:[6,7,13,2,3],ingredients:[9,12,9]}],
      candy:[{family:['1','2','3'],count:37}],inventory:{1:51},friendship:{1:8},unknown:'never stored'}),
    io:w.BoxSyncStorage,ratings:w.RatingResults});
}

test('opt in, ciphertext only, two-way automatic saves, reconnect and local backups',async t=>{
  const url=await relay(t), a=await device(url), b=await device(url);
  assert.equal(a.state().phase,'off');
  a.edit(7);
  assert.equal(a.wire.length,1);
  assert.equal(a.wire[0].path,'box-sync-config.json');
  assert.equal(a.timers.size,0);
  await a.sync.create();
  assert.equal(a.state().phase,'synced');
  const code=await a.sync.pairingCode();
  const {key,secret}=a.io.unpack(code,'relay');
  const record=a.records.get('link');
  assert.equal(record.device.extractable,false);
  assert.equal(JSON.stringify(record).includes(secret),false);
  assert.equal([...a.values.values()].join('').includes(key),false);
  assert.equal(JSON.stringify(a.state()).includes(secret),false);
  for(const {path,init} of a.wire){
    assert.equal(path.includes(key),false);
    assert.equal(JSON.stringify(init).includes(secret),false);
    assert.doesNotMatch(init.body||'',/Serious|pokemon|inventory|friendship|never stored/);
  }
  await b.sync.join({code});
  assert.equal(b.level(),7);
  assert.equal(b.store.live.candy[0].count,37);
  assert.equal(b.store.live.inventory[1],51);
  assert.equal(b.store.live.friendship[1],8);
  assert.equal(b.store.live.unknown,undefined);
  b.edit(8);b.edit(9);
  assert.equal(b.state().phase,'pending');
  await b.tick();await a.tick();
  assert.equal(a.level(),9);
  assert.equal(a.store.history[0].pokemon[0].level,7);
  assert.equal(b.wire.filter(r=>r.init.method==='PUT').length,1);
  a.edit(10);await a.tick();
  const restarted=await device(url,b);
  assert.equal(restarted.level(),10);
  await restarted.sync.disconnect();
  assert.equal(restarted.records.size,0);
  assert.equal(restarted.level(),10);
  restarted.edit(14);
  assert.equal(restarted.timers.size,0);
  await a.sync.sync();
  assert.equal(a.level(),10);
});

test('manual mode restores a paired Box without requests and syncs edits only on demand',async t=>{
  const url=await relay(t),a=await device(url),b=await device(url);
  a.edit(7);await a.sync.create();
  const code=await a.sync.pairingCode();
  await b.sync.join({code});
  assert.equal(a.state().autoSync,true);
  a.sync.setAutoSync(false);
  assert.equal(a.timers.size,0);
  assert.equal(b.state().autoSync,true);
  const resumed=await device(url,a);
  assert.equal(resumed.state().autoSync,false);
  assert.equal(resumed.state().phase,'manual');
  assert.equal(resumed.state().connected,true);
  assert.equal(await resumed.sync.pairingCode(),code);
  assert.equal(resumed.level(),7);
  resumed.edit(8);
  assert.equal(resumed.state().phase,'pending');
  for(const event of ['focus','online','visibilitychange','pageshow','close'])resumed.events[event]();
  assert.equal(resumed.timers.size,0);
  assert.equal(resumed.wire.length,0);
  await b.sync.sync();assert.equal(b.level(),7);
  await resumed.sync.sync();
  assert.equal(resumed.timers.size,0);
  assert.equal(resumed.state().autoSync,false);
  await b.sync.sync();assert.equal(b.level(),8);
});

test('changing auto-sync in another tab cancels retries and resumes pending changes',async t=>{
  const url=await relay(t),a=await device(url),key='my-sleep-dex.sync.auto';
  a.edit(10);await a.sync.create();
  const tab=await device(url,a);
  tab.online=false;tab.edit(11);await tab.tick();
  assert.equal(tab.state().error,'offline');
  assert.equal(tab.timers.size,1);
  a.sync.setAutoSync(false);
  assert.equal(a.values.get(key),'0');
  tab.events.storage({key,newValue:'0'});
  assert.equal(tab.state().autoSync,false);
  assert.equal(tab.timers.size,0);
  await assert.rejects(tab.sync.sync(),/offline/);
  tab.online=true;tab.events.online();
  assert.equal(tab.timers.size,0);
  a.sync.setAutoSync(true);
  assert.equal(a.values.get(key),'1');
  tab.events.storage({key,newValue:'1'});
  assert.equal(tab.state().autoSync,true);
  await tab.tick();
  assert.equal(tab.state().phase,'synced');
  assert.equal(tab.wire.filter(r=>r.init.method==='PUT').length,1);
  assert.equal(tab.timers.size,1);
});

test('disabling auto-sync during a write retains later edits without scheduling another upload',async t=>{
  const url=await relay(t),a=await device(url),b=await device(url);
  a.edit(12);await a.sync.create();
  await b.sync.join({code:await a.sync.pairingCode()});
  a.edit(13);
  a.beforeRequest=(_,init)=>{
    if(init.method!=='PUT')return;
    a.beforeRequest=null;
    a.edit(14);
    a.sync.setAutoSync(false);
  };
  await a.sync.sync();
  assert.equal(a.level(),14);
  assert.equal(a.timers.size,0);
  assert.equal(a.state().phase,'pending');
  await b.sync.sync();assert.equal(b.level(),13);
  a.sync.setAutoSync(true);await a.tick();
  await b.sync.sync();assert.equal(b.level(),14);
});

test('switching auto-sync preserves conflicts and allows manual resolution',async t=>{
  const url=await relay(t),a=await device(url),b=await device(url);
  a.edit(20);await a.sync.create();
  b.edit(21);await b.sync.join({code:await a.sync.pairingCode()});
  for(const enabled of [false,true,false]){
    b.sync.setAutoSync(enabled);
    assert.equal(b.state().phase,'conflict');
    assert.equal(b.timers.size,0);
    assert.equal(b.level(),21);
  }
  await b.sync.resolve('remote');
  assert.equal(b.level(),20);
  assert.equal(b.timers.size,0);
  assert.equal(b.state().autoSync,false);
});

test('first join protects an existing Box, concurrent edits require a fresh choice',async t=>{
  const url=await relay(t),a=await device(url),b=await device(url);
  a.edit(5);b.edit(20);
  await a.sync.create();
  await b.sync.join({code:await a.sync.pairingCode()});
  assert.equal(b.state().phase,'conflict');
  assert.equal(b.level(),20);
  assert.equal(b.state().remote.count,1);
  assert.match(b.state().remote.details[0],/Lv. 5/);
  assert.match(b.state().local.details[0],/Lv. 20/);
  assert.equal(JSON.parse(await b.sync.remoteBackup().text()).pokemon[0].level,5);
  await b.sync.resolve('remote');
  assert.equal(b.level(),5);
  assert.equal(b.sync.remoteBackup(),null);
  assert.equal(b.store.history[0].pokemon[0].level,20);
  a.edit(11);b.edit(12);
  await Promise.all([a.sync.sync(),b.sync.sync()]);
  const [winner,other]=a.state().phase==='synced'?[a,b]:[b,a];
  assert.equal(other.state().phase,'conflict');
  const keep=other.level();
  winner.edit(23);await winner.sync.sync();
  await other.sync.resolve('local');
  assert.equal(other.state().phase,'conflict');
  await winner.sync.sync();assert.equal(winner.level(),23);
  await other.sync.resolve('local');await winner.sync.sync();
  assert.equal(winner.level(),keep);
  assert.equal(winner.store.history[0].pokemon[0].level,23);
});

test('offline editing survives restart, delayed pulls leave open editors untouched',async t=>{
  const url=await relay(t),a=await device(url),b=await device(url);
  a.edit(12);await a.sync.create();await b.sync.join({code:await a.sync.pairingCode()});
  b.online=false;b.edit(15);await b.tick();
  assert.equal(b.state().error,'offline');
  assert.equal(b.level(),15);
  const resumed=await device(url,b);
  assert.equal(resumed.state().phase,'synced');
  a.editing=true;
  await a.tick();assert.equal(a.state().phase,'pending');
  assert.equal(a.level(),12);
  a.editing=false;a.events.focus();await a.tick();
  assert.equal(a.level(),15);
  a.online=false;a.edit(16);await a.tick();
  resumed.edit(17);await resumed.tick();
  a.online=true;a.events.online();await a.tick();
  assert.equal(a.state().phase,'conflict');
  assert.equal(a.level(),16);
  await a.sync.resolve('remote');assert.equal(a.level(),17);
});

test('incorrect key, changed ciphertext or a missing browser store cannot erase a Box',async t=>{
  const url=await relay(t),a=await device(url),b=await device(url);
  a.edit(18);await a.sync.create();
  const code=await a.sync.pairingCode(),c=a.io.unpack(code,'relay');
  b.edit(30);
  await assert.rejects(b.sync.join({code:a.io.pairing({...c,secret:b.io.random()})}),/key/);
  assert.equal(b.state().connected,false);
  assert.equal(b.level(),30);
  a.values.clear();
  await a.sync.sync();
  assert.equal(a.level(),18);
  const body=JSON.parse(a.wire.find(r=>r.init.method==='PUT').init.body);
  const data=body.data.slice(0,23)+(body.data[23]==='B'?'A':'B')+body.data.slice(24);
  const tampered=await fetch(url+'api/box',{method:'PUT',headers:{'X-Dex-Key':c.key,'Content-Type':'application/json'},
    body:JSON.stringify({version:1,data})});
  assert.equal(tampered.status,200);
  await assert.rejects(a.sync.sync(),/key/);
  assert.equal(a.level(),18);
  assert.equal(a.wire.filter(r=>r.init.method==='PUT').length,1);
});

test('a save during a slow upload is retried, stale tabs reload and respect disconnect',async t=>{
  const url=await relay(t),a=await device(url),other=await device(url);
  a.edit(31);await a.sync.create();
  const tab=await device(url,a);
  a.edit(32);
  a.beforeRequest=(_,init)=>{if(init.method==='PUT')a.edit(33)};
  await a.tick();
  assert.equal(a.state().phase,'pending');
  await a.tick();await tab.sync.sync();
  assert.equal(tab.level(),33);
  await other.sync.join({code:await a.sync.pairingCode()});
  assert.equal(other.level(),33);
  await tab.sync.disconnect();
  a.edit(34);await a.tick();
  assert.equal(a.state().connected,false);
  await other.sync.sync();
  assert.equal(other.level(),33);
});

function githubMock(){
  const repo='example-owner/vault';
  const token=()=> 'github_pat_'+crypto.randomUUID().replaceAll('-','');
  const alice=token(), bob=token();
  const mock={repo,alice,bob,file:null,writes:0,privateRepo:true,blobs:new Map()};
  const github=async(path,init)=>{
    if(path==='box-sync-config.json')return Response.json({provider:'github'});
    const api='https://api.github.com/repos/'+repo;
    assert.ok(init.headers.Authorization==='Bearer '+alice||init.headers.Authorization==='Bearer '+bob);
    assert.equal(init.credentials,'omit');
    if(mock.before)await mock.before(path,init);
    if(path===api)return Response.json({id:15,full_name:repo,private:mock.privateRepo,permissions:{push:true}});
    if(path.startsWith(api+'/git/blobs/')){
      const key=path.split('/').pop();
      assert.match(key,/^[0-9a-f]{40}$/);
      assert.equal(init.method,'GET');
      return mock.blobs.has(key)?new Response(mock.blobs.get(key)):new Response(null,{status:404});
    }
    assert.equal(path,api+'/contents/box-v1.enc');
    const {file}=mock;
    if(init.method==='PUT'){
      const change=JSON.parse(init.body);
      if(file?.sha!==change.sha)return new Response(null,{status:409});
      const data=atob(change.content);
      assert.doesNotMatch(data,/Serious|pokemon|inventory|github_pat_/);
      const sha=String(++mock.writes).padStart(40,'0');
      mock.blobs.set(sha,data);
      mock.file={type:'file',path:'box-v1.enc',sha,encoding:'base64',size:data.length,content:change.content};
      return Response.json({content:{sha}});
    }
    return file?Response.json(file):new Response(null,{status:404});
  };
  return Object.assign(mock,{github});
}

test('GitHub transport pairs two independently authorized devices and stops on privacy changes',async()=>{
  const mock=githubMock(),{repo,alice,bob,github}=mock;
  const a=await device(null,{},github),b=await device(null,{},github);
  a.edit(41);await a.sync.create({repo,token:alice});
  const code=await a.sync.pairingCode();
  assert.equal(atob(code.slice(5).replace(/-/g,'+').replace(/_/g,'/')).includes(alice),false);
  assert.equal(JSON.stringify([...a.records.values()]).includes(alice),false);
  assert.equal(JSON.stringify(a.state()).includes(alice),false);
  await assert.rejects(b.sync.join({code}),/auth/);
  await b.sync.join({code,token:bob});
  assert.equal(b.level(),41);
  b.edit(42);await b.tick();await a.tick();
  assert.equal(a.level(),42);
  mock.privateRepo=false;
  a.edit(43);
  await assert.rejects(a.sync.sync(),/private/);
  assert.equal(mock.writes,2);
  assert.equal(a.level(),43);
  mock.privateRepo=true;mock.file=null;
  await assert.rejects(a.sync.sync(),/missing/);
  assert.equal(mock.writes,2);
});

test('private GitHub sync preserves empty levels, per-helper metrics and sleep time in both directions',async()=>{
  const mock=githubMock(),{repo,alice,bob,github}=mock;
  const a=await device(null,{},github),b=await device(null,{},github);
  a.edit(70);
  const [p]=a.store.live.pokemon;
  const first={...p,subSkills:[null,2,null,8,null],ratingKey:'fx-strength',sleepMinutes:29999,ribbon:1};
  const second={...p,subSkills:[6,7],ratingKey:'food-9'};
  a.store.replace({...a.store.live,pokemon:[first,second]});
  const snapshot=d=>structuredClone(d.store.live.pokemon);
  const plaintext=/subSkills|ratingKey|sleepMinutes|fx-strength|food-9|favorite/;
  await a.sync.create({repo,token:alice});
  assert.doesNotMatch(atob(mock.file.content),plaintext);
  await b.sync.join({code:await a.sync.pairingCode(),token:bob});
  assert.deepEqual(snapshot(b),structuredClone([first,second]));
  const [cleared,other]=snapshot(b);
  cleared.subSkills=Array(5).fill(null);
  delete cleared.ratingKey;
  cleared.sleepMinutes=30000;
  cleared.ribbon=2;
  other.ratingKey='favorite';
  b.store.replace({...b.store.live,pokemon:[cleared,other]});
  await b.tick();
  assert.equal(mock.writes,2);
  assert.doesNotMatch(atob(mock.file.content),plaintext);
  await a.tick();
  assert.deepEqual(snapshot(a),[cleared,other]);
  assert.deepEqual(snapshot(await device(null,a,github)),[cleared,other]);
});

test('completed ratings survive reload and reach a paired GitHub device only in an encrypted manual sync',async()=>{
  const mock=githubMock(),{repo,alice,bob,github}=mock;
  const a=await device(null,{},github),b=await device(null,{},github);
  a.edit(41);
  await a.sync.create({repo,token:alice});
  await b.sync.join({code:await a.sync.pairingCode(),token:bob});
  a.sync.setAutoSync(false);
  const requests=a.wire.length;
  const [p]=a.store.live.pokemon,[job]=a.ratings.missing(p);
  const rows=[50,60].map(level=>({
    level,pr:75,value:18.5,rank:'25 K',pool:'100 K',peak:25,bestNature:'Quiet',
    bestSkills:['Helping Bonus','Ingredient Finder M','Helping Speed M'],
    bestFoods:['Honey','Snoozy Tomato','Snoozy Tomato'].slice(0,level===50?2:3),
    bestSkillLevel:3,skillLevel:3,equivalent:18.5,measuredAt:'2026-01-02T03:04:05.000Z'
  }));
  const ratings=a.ratings.accept(p,job,rows);
  a.store.replace({...a.store.live,pokemon:[{...p,ratings}]});
  assert.equal(a.state().phase,'pending');
  assert.equal(a.timers.size,0);
  assert.equal(a.wire.length,requests);
  const resumed=await device(null,a,github);
  const expected=structuredClone(ratings);
  assert.deepEqual(structuredClone(resumed.store.live.pokemon[0].ratings),expected);
  assert.equal(resumed.wire.length,0);
  await b.sync.sync();
  assert.equal(b.store.live.pokemon[0].ratings,undefined);
  assert.equal(mock.writes,1);
  await resumed.sync.sync();
  assert.equal(mock.writes,2);
  const upload=resumed.wire.find(({init})=>init.method==='PUT');
  const plaintext=/P0-P4|"Serious"|"Quiet"|"ratings"|"bestSkills"|Snoozy Tomato|Ingredient Finder M/;
  assert.doesNotMatch(upload.init.body,plaintext);
  assert.doesNotMatch(atob(mock.file.content),plaintext);
  await b.sync.sync();
  const [received]=b.store.live.pokemon;
  assert.deepEqual(structuredClone(received.ratings),expected);
  assert.equal(b.ratings.missing(received).length,0);

  // A registration-only edit from the other device must preserve completed ratings.
  const registeredOn='2024-02-29';
  b.store.replace({...b.store.live,pokemon:[{...received,registeredOn}]});
  assert.deepEqual(structuredClone(b.store.live.pokemon[0].ratings),expected);
  await b.sync.sync();
  assert.equal(mock.writes,3);
  const dateUpload=b.wire.find(({init})=>init.method==='PUT');
  for(const body of [dateUpload.init.body,atob(mock.file.content)]){
    assert.doesNotMatch(body,plaintext);
    assert.doesNotMatch(body,/registeredOn|2024-02-29/);
  }
  await resumed.sync.sync();
  assert.equal(mock.writes,3);
  const [updated]=resumed.store.live.pokemon;
  assert.equal(updated.registeredOn,registeredOn);
  assert.deepEqual(structuredClone(updated.ratings),expected);
  assert.equal(resumed.ratings.missing(updated).length,0);
});

test('clearing local data during a conditional read must re-fetch before any write',async t=>{
  const url=await relay(t),a=await device(url);
  a.edit(13);await a.sync.create();
  a.beforeRequest=path=>{if(path.includes('?version='))a.values.clear()};
  await a.tick();
  assert.equal(a.state().phase,'pending');
  await a.tick();
  assert.equal(a.level(),13);
  assert.equal(a.wire.filter(r=>r.init.method==='PUT').length,1);
});

test('a newly populated browser store never inherits the previous sync baseline',async t=>{
  const url=await relay(t),a=await device(url),phone=await device(url);
  a.edit(19);await a.sync.create();
  await phone.sync.join({code:await a.sync.pairingCode()});
  // The device lost its localStorage, kept IndexedDB and saved an edit offline.
  const fresh=await device(url);
  fresh.edit(34);
  const restored=await device(url,{values:fresh.values,records:a.records});
  assert.equal(restored.state().phase,'conflict');
  assert.equal(restored.level(),34);
  assert.equal(restored.wire.some(r=>r.init.method==='PUT'),false);
  await phone.sync.sync();assert.equal(phone.level(),19);
});

test('pairing an empty Box still allows the first edit to flow to both devices',async t=>{
  const url=await relay(t),a=await device(url),b=await device(url);
  await a.sync.create();
  await b.sync.join({code:await a.sync.pairingCode()});
  a.edit(12);await a.tick();await b.tick();
  assert.equal(b.level(),12);
  await b.sync.disconnect();await b.sync.join({code:await a.sync.pairingCode()});
  assert.equal(b.state().phase,'synced');
});

async function pairedGitHub(){
  const git=githubMock();
  const a=await device(null,{},git.github),b=await device(null,{},git.github);
  a.edit(30);
  await a.sync.create({repo:git.repo,token:git.alice});
  await b.sync.join({code:await a.sync.pairingCode(),token:git.bob});
  return {git,a,b,base:git.file.sha};
}
const patchBox=(d,patch)=>d.store.replace({...d.store.live,...patch});
const clearBag=d=>patchBox(d,{inventory:{}});
const snapshotOf=d=>structuredClone(d.store.live);

test('cooking settings share the encrypted Box, survive restart and reset to an old-format snapshot',async()=>{
  const {git,a,b}=await pairedGitHub();
  const old=snapshotOf(a);
  assert.ok(!('cooking' in old));
  a.sync.setAutoSync(false);
  const count=a.wire.length;
  const settings={levels:{fancyapplecurry:25},bonuses:{2:85},pot:74};
  a.store.saveCooking(settings);
  assert.equal(a.state().phase,'pending');
  assert.equal(a.timers.size,0);
  assert.equal(a.wire.length,count);
  const phone=await device(null,a,git.github);
  assert.equal(phone.wire.length,0);
  assert.deepEqual(snapshotOf(phone).cooking,settings);
  await phone.sync.sync();
  assert.equal(git.writes,2);
  const plaintext=/"cooking"|"levels"|fancyapplecurry|"bonuses"|"pot"/;
  assert.doesNotMatch(atob(git.file.content),plaintext);
  assert.doesNotMatch(phone.wire.find(r=>r.init.method==='PUT').init.body,plaintext);
  await b.tick();
  assert.deepEqual(snapshotOf(b).cooking,settings);
  b.store.saveCooking({levels:{fancyapplecurry:1},bonuses:{2:0},pot:87});
  assert.equal(b.state().phase,'pending');
  await b.tick();
  await phone.sync.sync();
  assert.deepEqual(snapshotOf(phone),{...old,date:b.store.live.date});
  assert.equal(git.writes,3);
});

test('independent dish levels, per-island bonuses, pot and Pokémon edits merge, including resets',async()=>{
  const {git,a,b}=await pairedGitHub();
  a.store.saveCooking({levels:{fancyapplecurry:30},bonuses:{1:50},pot:74});
  b.edit(35);
  b.store.saveCooking({levels:{simplechowder:12},bonuses:{2:40},pot:74});
  await a.tick();await b.tick();await a.tick();
  assert.equal(b.state().phase,'synced');
  assert.deepEqual(snapshotOf(a),snapshotOf(b));
  assert.equal(a.level(),35);
  assert.deepEqual(snapshotOf(a).cooking,{
    levels:{fancyapplecurry:30,simplechowder:12},bonuses:{1:50,2:40},pot:74
  });
  // Each device restores a different subset. No empty cooking section remains.
  a.store.saveCooking({levels:{simplechowder:12},bonuses:{1:50}});
  b.store.saveCooking({levels:{fancyapplecurry:30},bonuses:{2:40},pot:74});
  await a.tick();await b.tick();await a.tick();
  assert.deepEqual(snapshotOf(a),snapshotOf(b));
  assert.ok(!('cooking' in snapshotOf(a)));
  assert.equal(git.writes,5);
});

test('competing edits to the same cooking field require an explicit choice, even against a reset',async()=>{
  for(const [initial,edit,here,there] of [
    [{levels:{fancyapplecurry:30}},{levels:{fancyapplecurry:45}},'Fancy Apple Curry · Lv. 45','Fancy Apple Curry · Lv. 1'],
    [{bonuses:{2:30}},{bonuses:{2:47}},'Cyan Beach · +47%','Cyan Beach · +0%'],
    [{pot:69},{pot:108},'Pot Capacity · 108','Pot Capacity · 87']
  ]){
    const {git,a,b}=await pairedGitHub();
    a.store.saveCooking(initial);await a.tick();await b.tick();
    a.store.saveCooking({});
    clearBag(a);
    b.store.saveCooking(edit);
    await a.tick();await b.tick();
    assert.equal(b.state().phase,'conflict');
    assert.equal(git.writes,3);
    assert.equal(b.state().local.details[0],here);
    assert.equal(b.state().remote.details[0],there);
    assert.deepEqual(snapshotOf(b).cooking,edit);
    assert.deepEqual(JSON.parse(await b.sync.remoteBackup().text()),snapshotOf(a));
    await b.sync.resolve('remote');
    assert.deepEqual(snapshotOf(b),snapshotOf(a));
  }
});

test('a recipe edit saved while merging a pot and area bonus is rebased and uploaded on the next sync',async()=>{
  const {git,a,b}=await pairedGitHub();
  a.store.saveCooking({pot:69});await a.tick();
  b.store.saveCooking({bonuses:{2:85}});
  git.before=(_,init)=>{
    if(init.method!=='PUT')return;
    git.before=null;
    b.store.saveCooking({bonuses:{2:85},levels:{simplechowder:12}});
  };
  await b.tick();
  assert.equal(b.state().phase,'pending');
  assert.deepEqual(snapshotOf(b).cooking,{pot:69,bonuses:{2:85},levels:{simplechowder:12}});
  await a.tick();
  assert.deepEqual(snapshotOf(a).cooking,{pot:69,bonuses:{2:85}});
  await b.tick();await a.tick();
  assert.deepEqual(snapshotOf(a),snapshotOf(b));
});

test('GitHub merges a phone edit with an empty cloud Bag by authenticating the last common blob',async()=>{
  const {git,a,b,base}=await pairedGitHub();
  b.sync.setAutoSync(false);
  b.edit(34);
  const pending=snapshotOf(b);
  clearBag(a);await a.sync.sync();
  const previous=git.file.sha;
  const phone=await device(null,b,git.github);
  assert.equal(phone.wire.length,0);
  await phone.sync.sync();
  assert.equal(phone.state().phase,'synced');
  assert.equal(phone.level(),34);
  assert.deepEqual(snapshotOf(phone).inventory,{});
  assert.deepEqual(structuredClone(phone.store.history[0]),pending);
  assert.equal(git.writes,3);
  const history=phone.wire.filter(req=>req.path.includes('/git/blobs/'));
  assert.equal(history.length,1);
  assert.ok(history[0].path.endsWith('/git/blobs/'+base));
  const writes=phone.wire.filter(req=>req.init.method==='PUT');
  assert.equal(writes.length,1);
  assert.equal(JSON.parse(writes[0].init.body).sha,previous);
  assert.doesNotMatch(git.blobs.get(git.file.sha),/inventory|pokemon|Serious/);
  await a.sync.sync();
  assert.deepEqual(snapshotOf(a),snapshotOf(phone));
  await phone.sync.sync();
  assert.equal(git.writes,3);
});

test('GitHub merges candy and friendship independently and recognizes equal concurrent changes',async()=>{
  const {git,a,b}=await pairedGitHub();
  patchBox(a,{friendship:{1:14},inventory:{1:4},date:'2025-01-02'});
  patchBox(b,{candy:[{family:['1'],count:6}],inventory:{1:4},date:'2025-01-03'});
  await a.sync.sync();await b.sync.sync();await a.sync.sync();
  assert.equal(a.state().phase,'synced');
  assert.equal(b.state().phase,'synced');
  assert.deepEqual(snapshotOf(a),snapshotOf(b));
  assert.equal(a.store.live.candy[0].count,6);
  assert.equal(a.store.live.friendship[1],14);
  assert.equal(a.store.live.inventory[1],4);
  const written=git.writes;
  patchBox(a,{friendship:{1:7},inventory:{}});
  patchBox(b,{friendship:{1:7}});
  await a.sync.sync();await b.sync.sync();
  assert.deepEqual(snapshotOf(a),snapshotOf(b));
  assert.equal(git.writes,written+1);
});

test('GitHub never guesses between overlapping categories, including different members of the same list',async()=>{
  for(const section of ['pokemon','candy','inventory','friendship']){
    const {git,a,b}=await pairedGitHub();
    const changes={
      pokemon:[[{...a.store.live.pokemon[0],shiny:true}],[{...a.store.live.pokemon[0],level:33}]],
      candy:[[],[{family:['1'],count:8}]],
      inventory:[{1:20},{1:51,2:12}],
      friendship:[{}, {1:2}]
    };
    patchBox(a,{[section]:changes[section][0]});
    patchBox(b,{[section]:changes[section][1]});
    const saved=snapshotOf(b);
    await a.sync.sync();await b.sync.sync();
    assert.equal(b.state().phase,'conflict',section);
    assert.equal(git.writes,2);
    assert.deepEqual(snapshotOf(b),saved);
    assert.deepEqual(JSON.parse(await b.sync.remoteBackup().text()),snapshotOf(a));
    await b.sync.resolve('remote');
    assert.deepEqual(snapshotOf(a),snapshotOf(b));
  }
});

test('GitHub needs a shared generation and authenticated previous snapshot before combining records',async()=>{
  for(const scenario of ['missing','invalid','other','new store','first pair']){
    const {git,a,b,base}=await pairedGitHub();
    b.sync.setAutoSync(false);
    clearBag(a);await a.sync.sync();
    let phone=b;
    if(scenario==='missing')git.blobs.delete(base);
    if(scenario==='invalid')git.blobs.set(base,'AQ_A-_bG');
    if(scenario==='other')git.blobs.set(base,git.blobs.get(git.file.sha));
    if(scenario==='new store'){
      b.values.delete(b.store.key);
      phone=await device(null,b,git.github);
    }
    if(scenario==='first pair')phone=await device(null,{},git.github);
    phone.edit(35);
    if(scenario==='first pair')await phone.sync.join({code:await a.sync.pairingCode(),token:git.bob});
    else await phone.sync.sync();
    assert.equal(phone.state().phase,'conflict',scenario);
    assert.equal(phone.level(),35);
    assert.equal(phone.store.live.inventory[1],51);
    assert.equal(git.writes,2);
    if(['new store','first pair'].includes(scenario)){
      assert.ok(phone.wire.every(r=>!r.path.includes('/git/blobs/')));
    }
  }
});

test('A save, open editor or lost pairing while reading history stops the merge before upload',async()=>{
  for(const action of ['save','edit','disconnect','other tab']){
    const {git,a,b}=await pairedGitHub();
    b.edit(34);clearBag(a);await a.sync.sync();
    git.before=path=>{
      if(!path.includes('/git/blobs/'))return;
      git.before=null;
      if(action==='save')b.edit(35);
      if(action==='edit')b.editing=true;
      if(action==='disconnect')b.records.clear();
      if(action==='other tab')b.values.delete(b.store.key);
    };
    await assert.rejects(b.sync.sync(),action==='disconnect'?/stale/:/busy/);
    assert.equal(git.writes,2);
    assert.equal(b.level(),action==='save'?35:34);
    assert.equal(b.store.live.inventory[1],51);
    if(action==='disconnect'){
      await b.sync.sync();
      assert.equal(b.state().connected,false);
    }
  }
});

test('A new GitHub revision invalidates a merge PUT and a competing Pokémon edit prompts again',async()=>{
  const {git,a,b}=await pairedGitHub();
  b.edit(34);clearBag(a);await a.sync.sync();
  git.before=async(path,init)=>{
    if(init.method!=='PUT')return;
    git.before=null;
    patchBox(a,{pokemon:[{...a.store.live.pokemon[0],level:55}]});
    await a.sync.sync();
  };
  await b.sync.sync();
  assert.equal(b.state().phase,'conflict');
  assert.equal(git.writes,3);
  assert.equal(b.level(),34);
  assert.equal(a.level(),55);
  const backup=JSON.parse(await b.sync.remoteBackup().text());
  assert.equal(backup.pokemon[0].level,55);
  assert.deepEqual(backup.inventory,{});
});

test('Edits during GitHub merge PUT remain pending, including an immediate undo',async()=>{
  for(const level of [30,36]){
    const {git,a,b}=await pairedGitHub();
    b.edit(34);clearBag(a);await a.sync.sync();
    git.before=(_,init)=>{
      if(init.method!=='PUT')return;
      git.before=null;
      b.edit(level);
    };
    await b.sync.sync();
    assert.equal(b.state().phase,'pending');
    assert.equal(b.level(),level);
    assert.deepEqual(snapshotOf(b).inventory,{});
    await a.sync.sync();
    assert.equal(a.level(),34);
    await b.sync.sync();
    await a.sync.sync();
    assert.equal(a.level(),level);
    assert.equal(b.state().phase,'synced');
    assert.deepEqual(snapshotOf(a).inventory,{});
  }
});

test('A second conflicting Bag edit during the merge upload stays local until explicitly resolved',async()=>{
  const {git,a,b}=await pairedGitHub();
  b.edit(34);clearBag(a);await a.sync.sync();
  git.before=(_,init)=>{
    if(init.method!=='PUT')return;
    git.before=null;
    patchBox(b,{inventory:{1:9}});
  };
  await b.sync.sync();
  assert.equal(b.state().phase,'conflict');
  assert.equal(b.store.live.inventory[1],9);
  const stored=JSON.parse(await b.sync.remoteBackup().text());
  assert.deepEqual(stored.inventory,{});
  assert.equal(stored.pokemon[0].level,34);
  await b.sync.resolve('local');await a.sync.sync();
  assert.equal(a.store.live.inventory[1],9);
  assert.equal(a.level(),34);
});
