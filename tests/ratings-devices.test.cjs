// Synthetic helpers only. Each VM has its own Box, credentials, calculation
// results and timers. The only shared state is a mock GitHub Contents API.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const repo='fixture-owner/encrypted',api='https://api.github.com/repos/'+repo;
const box='box-v1.enc',ratings='ratings-v1.enc';
const helper={id:'1',level:10,nature:'Serious',skillLevel:1,ingredients:[9,12,9],
  subSkills:[6,7,13,2,3],registeredOn:'2024-02-29'};

function repository(){
  const files=new Map(),writes=[];
  const git={files,writes,requests:0};
  git.fetch=async(url,{method,body})=>{
    git.requests++;
    if(url==='box-sync-config.json')return Response.json({provider:'github'});
    if(url===api)return Response.json({id:15,full_name:repo,private:true,permissions:{push:true}});
    const path=[box,ratings,'fieldbook-v1.enc','progress-v1.enc'].find(p=>url===api+'/contents/'+p);
    if(!path)return new Response(null,{status:400});
    if(method==='GET'&&path===ratings&&git.beforeRead)await git.beforeRead();
    if(method==='GET')return files.has(path)?Response.json(files.get(path)):new Response(null,{status:404});
    if(method!=='PUT'||![box,ratings].includes(path))return new Response(null,{status:403});
    const {sha:previous,content}=JSON.parse(body);
    if(path===ratings&&git.beforeWrite)await git.beforeWrite();
    if(previous!==files.get(path)?.sha)return new Response(null,{status:409});
    const sha=String(writes.push(path)).padStart(40,'0');
    files.set(path,{type:'file',path,encoding:'base64',sha,content,size:atob(content).length});
    return Response.json({content:{sha}});
  };
  return git;
}

// Run the same sync and model scripts in the order shipped on the site.
const names=new Set(['dex','yields','production','img/box-art','rating-plan','rating-results','dex-mew',
  'box-store','dex-skill-output','box-output-data','box-output','box-ranks','box-rating-cache','box-percentiles',
  'private-book','sync-storage','sync-github','sync-ratings','sync-model','sync']);
const html=readFileSync(require.resolve('../index.html'),'utf8');
const scripts=[...html.matchAll(/<script src="(([^"?]+)\.js[^"]*)"/g)]
  .filter(([,,name])=>names.has(name)).map(([,src,name])=>({src,
    script:new vm.Script(readFileSync(require.resolve('../'+name+'.js'),'utf8'),{filename:name+'.js'})}));
const pool=new vm.Script(readFileSync(require.resolve('../box-pool.js'),'utf8'),{filename:'box-pool.js'});

async function device(git){
  const token='github_pat_'+crypto.randomUUID().replaceAll('-','');
  const values=new Map(),events={},vault={};
  let workerCalls=0;
  const addEventListener=(type,fn)=>{events[type]=fn};
  const w=vm.createContext({crypto,Blob,CompressionStream,DecompressionStream,TextEncoder,TextDecoder,btoa,atob,
    AbortSignal,queueMicrotask,isSecureContext:true,navigator:{locks:{request:(_,fn)=>fn()}},
    // Simulate an unavailable cache. Paired results still have to reach memory.
    indexedDB:{open(){const request={};queueMicrotask(()=>request.onerror());return request}},
    localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},
    document:{addEventListener,hidden:false},addEventListener,fetch:git.fetch,
    clearTimeout,setTimeout,
    Box:{isEditing:()=>false,applied(){
      // Re-rendering the incoming Box requests its first visible score
      // before the separate encrypted comparisons have finished loading.
      if(current())scores.get(run(10,false));
    }},
    Worker:class {
      postMessage(run){
        workerCalls++;
        queueMicrotask(()=>this.onmessage({data:w.BoxPool.rate(run)}));
      }
      terminate(){}
    }
  });
  w.window=w;
  for(const {script,src} of scripts){
    w.document.currentScript={src};
    script.runInContext(w);
    if(src.startsWith('sync-storage.js'))w.BoxSyncStorage.vault=()=>({
      async save(record){vault.link=structuredClone(record)},
      async load(){return structuredClone(vault.link)},
      async readArchive(){},async clearArchive(){},
      async readRatings(){return structuredClone(vault.ratings)},
      async saveRatings(record){
        if(vault.full)throw Error('storage');
        vault.ratings=structuredClone(record);
      },
      async clearRatings(){delete vault.ratings},
      async clear(){delete vault.link;delete vault.ratings}
    });
  }
  pool.runInContext(w);
  const {BoxStore:store,BoxSync:sync,BoxPercentiles:scores}=w;
  const current=()=>store.live.pokemon[0];
  const run=(level,final)=>w.BoxRanks.select(current(),level,final,'regular');
  await new Promise(resolve=>{
    const stop=sync.subscribe(s=>{
      if(s.phase==='off'){stop();setImmediate(resolve)}
    });
    events.DOMContentLoaded();
  });
  sync.setAutoSync(false);
  return {sync,current,w,vault,
    edit:(...pokemon)=>store.replace({...store.live,pokemon}),
    create:()=>sync.create({repo,token}),join:code=>sync.join({code,token}),
    compute:(lv,final=false)=>scores.ensure(run(lv,final)),
    read:(lv,final=false)=>structuredClone(scores.peek(run(lv,final))),
    workerCalls:()=>workerCalls,
    wake:()=>{for(const type of ['focus','online','pageshow','visibilitychange'])events[type]()}
  };
}

async function paired(){
  const git=repository(),a=await device(git),b=await device(git);
  a.edit(helper);
  assert.ok(await a.compute(10));
  await a.create();
  const code=await a.sync.pairingCode();
  await b.join(code);
  return {git,a,b,code};
}

test('a new pairing restores the registration date and model results without recalculation or repeat uploads',async()=>{
  const {git,a,b,code}=await paired();
  assert.deepEqual(git.writes,[box,ratings]);
  assert.equal(b.current().registeredOn,helper.registeredOn);
  assert.equal(b.current().ratings,undefined);
  assert.equal(b.sync.getState().ratingCount,1);
  assert.ok(b.read(10)?.regular);
  assert.deepEqual(b.read(10),a.read(10));
  assert.equal(b.workerCalls(),0);
  const io=a.w.BoxSyncStorage;
  const key=await io.importKey(io.unpack(code,'github').secret);
  const scope=resource=>'my-sleep-dex/'+resource+'/1/github/'+repo;
  const opened=JSON.parse(await io.open(key,scope('box'),atob(git.files.get(box).content)));
  assert.equal(opened.pokemon[0].registeredOn,helper.registeredOn);
  assert.equal(opened.pokemon[0].ratings,undefined);
  const encoded=await io.open(key,scope('ratings'),atob(git.files.get(ratings).content));
  const entries=await a.w.SyncRatings.decode(encoded,a.w.SyncRatings.model);
  assert.equal(entries.size,1);
  await b.sync.sync();await a.sync.sync();
  assert.deepEqual(git.writes,[box,ratings]);

  // The date travels in the Box. Saving just the date keeps the model file intact.
  b.edit({...b.current(),registeredOn:'2025-01-01'});
  await b.sync.sync();await a.sync.sync();
  assert.equal(a.current().registeredOn,'2025-01-01');
  assert.deepEqual(git.writes,[box,ratings,box]);
  assert.deepEqual(b.read(10),a.read(10));
  assert.equal(a.workerCalls(),1);
});

async function uploadModel(a,git,model,modify){
  const {BoxPercentiles:scores,BoxRanks:ranks,SyncRatings:wire}=a.w;
  const run=ranks.select(a.current(),10,false,'regular');
  const row=a.read(10);
  modify?.(row);
  await wire.write(a.vault.link,git.files.get(ratings).sha,new Map([[scores.identity(run),row]]),model);
}

test('released rating archives survive script cache changes without recomputing or uploading unchanged scores',async()=>{
  const {a,git,link,sync,downloads}=await treePair();
  const localCache=a.w.BoxRatingCache;
  a.w.BoxRatingCache={...localCache,version:'v=next-static-build'};
  for(const tag of ['v=11caa423273a','v=ffba247a00ff','v=804586d9236c']){
    const score=a.read(10);
    await uploadModel(a,git,tag);
    const original=git.files.get(ratings);
    a.w.SyncModel.clear();
    a.w.BoxPercentiles.clear();
    await sync(true);
    assert.equal(a.w.SyncModel.count,1);
    assert.deepEqual(a.read(10),score);
    assert.equal(a.workerCalls(),1);
    assert.equal(git.files.get(ratings),original);
    a.w.SyncModel.clear();
    a.w.BoxPercentiles.clear();
    await sync(true);
    assert.deepEqual(a.read(10),score);
  }
  assert.deepEqual(downloads,[ratings,ratings,ratings]);
  await a.compute(25);
  await sync(true);
  const file=await a.w.SyncRatings.read(link);
  const rows=await a.w.SyncRatings.decode(file.data,'v=804586d9236c');
  assert.equal(rows.size,2);
});

test('unrecognized models and incompatible scores retain the encrypted file and the synced roster',async()=>{
  const {git,a,b}=await paired();
  for(const [tag,edit,code] of [
    ['v=unrecognized',null,'ratingsModel'],
    ['v=11caa423273a',row=>{row.regular.pr=-1},'ratings']
  ]){
    await uploadModel(a,git,tag,edit);
    const original=git.files.get(ratings);
    await assert.rejects(b.sync.sync(),e=>e.message===code);
    assert.equal(b.sync.getState().error,code);
    assert.equal(b.current().id,helper.id);
    assert.equal(git.files.get(ratings),original);
  }
});

test('manual mode keeps a new calculation local until Sync now, then merges concurrent scores',async()=>{
  const {git,a,b}=await paired();
  const requests=git.requests;
  assert.ok(await b.compute(25));
  assert.ok(await a.compute(10,true));
  a.wake();b.wake();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(git.requests,requests);
  assert.equal(a.read(25),undefined);
  assert.equal(b.read(10,true),undefined);
  git.beforeWrite=async()=>{
    git.beforeWrite=null;
    await b.sync.sync();
  };
  await a.sync.sync();
  await b.sync.sync();
  assert.deepEqual(git.writes,[box,ratings,ratings,ratings]);
  const c=await device(git);
  await c.join(await a.sync.pairingCode());
  assert.ok(c.read(10)?.regular&&c.read(25)?.regular&&c.read(10,true)?.regular);
  assert.deepEqual(c.read(10),a.read(10));
  assert.deepEqual(c.read(25),b.read(25));
  assert.deepEqual(c.read(10,true),a.read(10,true));
  assert.equal(c.workerCalls(),0);
  assert.equal(c.sync.getState().ratingCount,3);
  assert.equal(git.writes.length,4);
});

test('a failed ratings check preserves a newly synced Box and cannot overwrite the rejected file',async()=>{
  const {git,a,b}=await paired();
  a.edit({...a.current(),registeredOn:'2025-02-10'});
  await a.sync.sync();
  // A valid Box ciphertext is invalid for the separate ratings resource.
  const good=git.files.get(ratings);
  const bad={...git.files.get(box),path:ratings,sha:'f'.repeat(40)};
  git.files.set(ratings,bad);
  await assert.rejects(b.sync.sync(),/ratings/);
  assert.equal(b.sync.getState().error,'ratings');
  assert.equal(b.current().registeredOn,'2025-02-10');
  assert.equal(git.files.get(ratings),bad);
  git.files.set(ratings,good);
  await b.sync.sync();
  assert.equal(b.sync.getState().phase,'synced');
  assert.deepEqual(git.writes,[box,ratings,box]);
});

test('deleting a helper removes only unreferenced ratings and a paired device cannot restore it from cache',async()=>{
  const {git,a,b,code}=await paired();
  // These helpers share a Lv. 10 rating but have distinct Lv. 25 builds.
  const second={...helper,subSkills:[6,8,13,2,3]};
  a.edit(helper,second);
  assert.ok(await a.compute(25));
  await a.sync.sync();await b.sync.sync();
  assert.equal(b.sync.getState().ratingCount,2);
  assert.ok(b.read(25)?.regular);
  b.edit(second);
  await b.sync.sync();await a.sync.sync();
  assert.equal(a.w.BoxStore.live.pokemon.length,1);
  assert.equal(a.current().subSkills[1],8);
  assert.equal(a.sync.getState().ratingCount,1);
  assert.ok(a.read(10)?.regular);
  assert.equal(a.read(25),undefined);

  b.edit();
  await b.sync.sync();await a.sync.sync();
  const c=await device(git);
  await c.join(code);
  for(const device of [a,b,c]){
    assert.equal(device.w.BoxStore.live.pokemon.length,0);
    assert.equal(device.sync.getState().ratingCount,0);
  }
  assert.deepEqual(git.writes,[box,ratings,box,ratings,box,ratings,box,ratings]);
});

test('a stale Box cannot trim newer ratings and a retry restores them without a new upload',async()=>{
  const {git,a,b}=await paired();
  b.edit({...helper,subSkills:[6,8,13,2,3]});
  assert.ok(await b.compute(25));
  // A already read the old Box. B replaces both files before A reads ratings.
  git.beforeRead=async()=>{
    git.beforeRead=null;
    await b.sync.sync();
  };
  await assert.rejects(a.sync.sync(),/stale/);
  assert.equal(a.current().subSkills[1],7);
  assert.equal(a.read(25),undefined);
  assert.equal(a.sync.getState().ratingCount,1);
  assert.deepEqual(git.writes,[box,ratings,box,ratings]);
  const winner=git.files.get(ratings);
  await a.sync.sync();
  assert.equal(a.sync.getState().phase,'synced');
  assert.equal(a.current().subSkills[1],8);
  assert.equal(a.sync.getState().ratingCount,2);
  assert.deepEqual(a.read(25),b.read(25));
  assert.equal(a.workerCalls(),1);
  assert.equal(git.files.get(ratings),winner);
  assert.equal(git.writes.length,4);
});

test('a rating for a comparison outside the saved Box leaves sync idle',async()=>{
  const {git,b}=await paired();
  const state=b.sync.getState().phase,before=git.requests;
  const preview={...b.current(),subSkills:[7,8,13,2,3]};
  const run=b.w.BoxRanks.select(preview,50,true,'regular');
  assert.ok(await b.w.BoxPercentiles.ensure(run));
  assert.equal(b.sync.getState().phase,state);
  assert.equal(git.requests,before);
  assert.deepEqual([...b.current().subSkills],helper.subSkills);
  await b.sync.sync();
  assert.deepEqual(git.writes,[box,ratings]);
});

// Feed A an acknowledged roster and a fresh tree each round. B can continue
// to change the encrypted ratings while A is checking or writing them.
async function treePair(){
  const {git,a,b}=await paired(),downloads=[];
  const link={...a.vault.link,parts:{pokemon:{version:git.files.get(box).sha}},version:'group'};
  a.w.fetch=async(url,init)=>{
    if(url===api)return Response.json({id:15,full_name:repo,private:true,default_branch:'main',permissions:{push:true}});
    if(url===api+'/git/trees/main')return Response.json({sha:'f'.repeat(40),truncated:false,
      tree:[...git.files.values()].map(({path,sha,size})=>({path,sha,size,type:'blob',mode:'100644'}))});
    if(url.startsWith(api+'/git/blobs/')){
      const file=[...git.files.values()].find(f=>url.endsWith('/'+f.sha));
      downloads.push(file.path);
      return new Response(atob(file.content));
    }
    if(init.method==='GET')downloads.push(url);
    return git.fetch(url,init);
  };
  const session=()=>a.w.BoxGithub.session(link);
  const sync=async(force=false,view)=>a.w.SyncModel.sync(link,a.w.BoxStore.live,force,view??await session());
  return {a,b,git,link,session,sync,downloads};
}

test('split Box edits check the tree and reuse all unchanged ratings, even for manual sync',async()=>{
  const {a,git,link,sync,downloads}=await treePair();
  await sync(true);
  link.version='bag-only';
  a.w.BoxStore.replace({...a.w.BoxStore.live,inventory:{1:3}});
  await sync();
  await sync(true);
  link.parts.pokemon.version=git.files.get(box).sha='a'.repeat(40);
  a.edit({...helper,registeredOn:'2026-01-01'});
  await sync();
  assert.deepEqual(downloads,[]);
  assert.deepEqual(git.writes,[box,ratings]);
  assert.equal(a.workerCalls(),1);
  a.edit();
  link.parts.pokemon.version=git.files.get(box).sha='b'.repeat(40);
  await sync();
  assert.deepEqual(downloads,[]);
  assert.deepEqual(git.writes,[box,ratings,ratings]);
  assert.equal(a.sync.getState().ratingCount,0);
});

test('a changed ratings SHA is picked up at once and conflicting uploads read the winner once',async()=>{
  const {a,b,git,sync,downloads}=await treePair();
  assert.ok(await b.compute(25));
  await b.sync.sync();
  await sync();
  assert.deepEqual(a.read(25),b.read(25));
  assert.deepEqual(downloads,[ratings]);
  assert.ok(await a.compute(10,true));
  assert.ok(await b.compute(30));
  git.beforeWrite=async()=>{git.beforeWrite=null;await b.sync.sync()};
  await sync();
  await b.sync.sync();
  assert.deepEqual(downloads,[ratings,ratings]);
  assert.deepEqual(a.read(30),b.read(30));
  assert.deepEqual(a.read(10,true),b.read(10,true));
  assert.equal(a.sync.getState().ratingCount,4);
  assert.equal(b.sync.getState().ratingCount,4);
});

test('a split roster change after the initial tree read blocks a stale rating trim',async()=>{
  const {a,git,link,sync,session,downloads}=await treePair();
  a.edit();
  link.parts.pokemon.version=git.files.get(box).sha='b'.repeat(40);
  const stale=await session();
  git.files.get(box).sha='c'.repeat(40);
  await assert.rejects(sync(true,stale),/stale/);
  assert.equal(a.sync.getState().ratingCount,1);
  assert.deepEqual(downloads,[]);
  assert.deepEqual(git.writes,[box,ratings]);
});

test('a cold ratings cache authenticates the exact Git revision and recovers from damaged local storage',async()=>{
  const {a,b,git,sync,downloads}=await treePair();
  const reload=async()=>{
    a.w.SyncModel.clear();
    a.w.BoxPercentiles.clear();
    await sync(true);
  };
  await reload();
  assert.deepEqual(downloads,[ratings]);
  assert.equal(a.vault.ratings.version,git.files.get(ratings).sha);
  assert.notEqual(a.vault.ratings.data,atob(git.files.get(ratings).content));
  const io=a.w.BoxSyncStorage,key=await io.importKey(a.vault.link.secret);
  await assert.rejects(io.open(key,'my-sleep-dex/ratings/1/github/'+repo,a.vault.ratings.data),/key/);
  await reload();
  assert.ok(a.read(10)?.regular);
  assert.deepEqual(downloads,[ratings]);
  // A newer remote revision must win over an old cache with a copied label.
  await b.compute(25);
  await b.sync.sync();
  a.vault.ratings.version=git.files.get(ratings).sha;
  await reload();
  assert.deepEqual(a.read(25),b.read(25));
  assert.deepEqual(downloads,[ratings,ratings]);
  a.vault.ratings.data='damaged';
  a.vault.full=true;
  await reload();
  assert.equal(a.vault.ratings,undefined);
  assert.deepEqual(a.read(25),b.read(25));
  assert.deepEqual(downloads,[ratings,ratings,ratings]);
  assert.deepEqual(git.writes,[box,ratings,ratings]);
});

test('the writer can use its own sealed ratings after a reload and disconnect clears the cache',async()=>{
  const {a,git,sync,downloads}=await treePair();
  await a.compute(25);
  await sync();
  assert.equal(a.vault.ratings.version,git.files.get(ratings).sha);
  a.w.SyncModel.clear();
  a.w.BoxPercentiles.clear();
  await sync(true);
  assert.ok(a.read(25)?.regular);
  assert.deepEqual(downloads,[]);
  assert.deepEqual(git.writes,[box,ratings,ratings]);
  await a.sync.disconnect();
  assert.equal(a.vault.ratings,undefined);
});
