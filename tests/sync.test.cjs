// Each VM has independent storage, Web Crypto, timers and connectivity. Only
// synthetic, allowlisted Box snapshots are sent, to the loopback test server.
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
const scripts=['dex','yields','production','img/box-art','box-store','sync-storage','sync-github','sync']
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
    io:w.BoxSyncStorage});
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

test('GitHub transport pairs two independently authorized devices and stops on privacy changes',async()=>{
  const repo='example-owner/vault';
  const token=()=> 'github_pat_'+crypto.randomUUID().replaceAll('-','');
  const alice=token(), bob=token();
  let file=null,writes=0,privateRepo=true;
  const github=async(path,init)=>{
    if(path==='box-sync-config.json')return Response.json({provider:'github'});
    const api='https://api.github.com/repos/'+repo;
    assert.ok(init.headers.Authorization==='Bearer '+alice||init.headers.Authorization==='Bearer '+bob);
    assert.equal(init.credentials,'omit');
    if(path===api)return Response.json({id:15,full_name:repo,private:privateRepo,permissions:{push:true}});
    assert.equal(path,api+'/contents/box-v1.enc');
    if(init.method==='PUT'){
      const change=JSON.parse(init.body);
      if(file?.sha!==change.sha)return new Response(null,{status:409});
      const data=atob(change.content);
      assert.doesNotMatch(data,/Serious|pokemon|inventory|github_pat_/);
      const sha=String(++writes).padStart(40,'0');
      file={type:'file',path:'box-v1.enc',sha,encoding:'base64',size:data.length,content:change.content};
      return Response.json({content:{sha}});
    }
    return file?Response.json(file):new Response(null,{status:404});
  };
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
  privateRepo=false;
  a.edit(43);
  await assert.rejects(a.sync.sync(),/private/);
  assert.equal(writes,2);
  assert.equal(a.level(),43);
  privateRepo=true;file=null;
  await assert.rejects(a.sync.sync(),/missing/);
  assert.equal(writes,2);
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
