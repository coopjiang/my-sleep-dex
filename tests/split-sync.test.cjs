'use strict';
// Two independent browser stores, real Web Crypto, and an in-memory GitHub
// repository. No requests leave the VM and no credentials or game data are used.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const script=name=>new vm.Script(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),{filename:name+'.js'});
const scripts=['dex','yields','production','img/box-art','rating-plan','rating-results','live-teams',
  'box-store','sync-storage','sync-github','sync-split'].map(script);
const app=script('sync');
const repo='example-owner/split-vault';
const paths={pokemon:'box-v1.enc',candy:'candy-v2.enc',inventory:'inventory-v2.enc',
  friendship:'friendship-v2.enc',cooking:'cooking-v2.enc'};
const fixture={
  date:'2025-01-01',
  pokemon:[{id:'1',level:30,nature:'Serious',skillLevel:1,subSkills:[6,null,13,2,3],ingredients:[9,12,9]}],
  candy:[{family:['1','2','3'],count:37}],inventory:{1:51},friendship:{1:8}
};

// Git trees and commits remain invisible until a successful branch update.
// Blob reads by SHA still work for the old encrypted merge base.
function repository({empty=false}={}){
  const api='https://api.github.com/repos/'+repo;
  let seq=0,head;
  const id=()=>String(++seq).padStart(40,'0');
  const blobs=new Map(),trees=new Map(),commits=new Map(),requests=[];
  const current=()=>commits.get(head).tree.sha;
  const files=()=>head?trees.get(current()):{};
  function tree(base,changes){
    const files={...trees.get(base)};
    for(const {path,content} of changes){
      if(content===null)delete files[path];
      else {files[path]=id();blobs.set(files[path],content)}
    }
    const sha=id();
    trees.set(sha,files);
    return sha;
  }
  function commit(tree,parents){
    const sha=id();
    commits.set(sha,{sha,tree:{sha:tree},parents});
    return sha;
  }
  function install(changes){
    const entries=Object.entries(changes).map(([path,content])=>({path,content}));
    head=commit(tree(head&&current(),entries),head?[head]:[]);
  }
  if(!empty)install({'README.md':'Unrelated file'});
  // A branch lookup can label its tree listing with the HEAD commit SHA.
  // A write still needs the actual tree object referenced by that commit.
  const list=(treeSha,sha=treeSha)=>Response.json({sha,truncated:false,tree:Object.entries(trees.get(treeSha))
    .map(([path,sha])=>({path,sha,type:'blob',mode:'100644',size:blobs.get(sha).length}))});
  const ref=()=>Response.json({ref:'refs/heads/main',object:{type:'commit',sha:head}});
  const fail=status=>new Response(null,{status});
  const git={files,install,requests,blobs,
    get headSha(){return head},
    get treeSha(){return current()},
    reset(){requests.length=0},
    uploads:()=>requests.filter(r=>r.method==='PUT'||r.method==='POST'&&r.path==='/git/trees')
      .flatMap(r=>r.method==='PUT'?[r.path.slice('/contents/'.length)]:r.data.tree.map(t=>t.path)),
    downloads:()=>requests.filter(r=>r.path.startsWith('/git/blobs/')).map(r=>r.path.split('/').at(-1)),
    async fetch(url,init){
      if(url==='box-sync-config.json')return Response.json({provider:'github'});
      if(!url.startsWith(api))throw Error('unexpected URL');
      const path=url.slice(api.length),method=init.method,data=init.body&&JSON.parse(init.body);
      requests.push({method,path,data});
      if(git.before)await git.before(method,path);
      let result;
      if(path==='')return Response.json({id:42,full_name:repo,private:true,permissions:{push:true},
        default_branch:'main',size:head?16:0});
      if(path==='/git/trees/main')return head?list(current(),head):fail(409);
      if(path.startsWith('/git/blobs/')){
        const sha=path.split('/').at(-1);
        return blobs.has(sha)?new Response(blobs.get(sha)):fail(404);
      }
      if(path==='/git/ref/heads/main')return ref();
      if(path.startsWith('/git/commits/'))return Response.json(commits.get(path.split('/').at(-1)));
      if(path==='/git/trees'&&method==='POST'){
        if(!trees.has(data.base_tree))return fail(422);
        return list(tree(data.base_tree,data.tree));
      }
      if(path==='/git/commits'&&method==='POST')return Response.json(commits.get(commit(data.tree,data.parents)));
      if(path==='/git/refs/heads/main'&&method==='PATCH'){
        if(data.force!==false||commits.get(data.sha)?.parents[0]!==head)return fail(422);
        head=data.sha;
        result=ref();
      }else if(path.startsWith('/contents/')&&method==='PUT'){
        const name=path.slice('/contents/'.length);
        if(data.sha!==files()[name])return fail(409);
        install({[name]:atob(data.content)});
        result=Response.json({content:{sha:files()[name]}});
      }else return fail(404);
      if(git.after)await git.after(method,path);
      return result;
    }
  };
  return git;
}

function device(git,disk={values:new Map()}){
  const values=disk.values;
  values.set('my-sleep-dex.sync.auto','0');
  const w=vm.createContext({crypto,Blob,TextEncoder,TextDecoder,btoa,atob,AbortSignal,isSecureContext:true,
    localStorage:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)},
    indexedDB:{},navigator:{locks:{request:(_,fn)=>fn()}},fetch:git.fetch,
    Box:{isEditing:()=>false,applied(){}},document:{addEventListener(){},hidden:false},
    clearTimeout(){},setTimeout(){throw Error('manual mode must not schedule uploads')}});
  w.window=w;
  for(const script of scripts)script.runInContext(w);
  w.BoxSyncStorage.vault=()=>({
    load:async()=>structuredClone(disk.link),
    save:async link=>{disk.link=structuredClone(link)},
    clearArchive:async()=>{}
  });
  app.runInContext(w);
  const store=w.BoxStore,sync=w.BoxSync;
  return {disk,store,sync,io:w.BoxSyncStorage,token:'github_pat_'+crypto.randomUUID().replaceAll('-',''),
    patch:changes=>store.replace({...store.live,...changes}),snapshot:()=>structuredClone(store.live),
    state:sync.getState,run:()=>sync.sync()};
}

async function pair(){
  const git=repository(),a=device(git),b=device(git);
  a.patch(fixture);
  await a.sync.create({repo,token:a.token});
  await b.sync.join({code:await a.sync.pairingCode(),token:b.token});
  assert.deepEqual(b.snapshot(),a.snapshot());
  git.reset();
  return {git,a,b};
}

async function legacy(){
  const git=repository(),a=device(git),b=device(git);
  a.patch(fixture);b.patch(fixture);
  const secret=a.io.random(),json=JSON.stringify(a.snapshot());
  const context='my-sleep-dex/box/1/github/'+repo;
  git.install({[paths.pokemon]:await a.io.seal(await a.io.importKey(secret),context,json)});
  const version=git.files()[paths.pokemon],base=await a.io.digest(json);
  for(const d of [a,b])d.disk.link={provider:'github',repo,token:d.token,secret,version,base,generation:d.store.generation};
  return {git,a,b,version,context,secret};
}

test('atomic upgrade preserves the original pairing and pending changes on both devices',async()=>{
  const {git,a,b,version,context,secret}=await legacy();
  const code=a.io.pairing(a.disk.link),old=git.files();
  a.store.saveCooking({levels:{fancyapplecurry:15},pot:72});
  b.patch({inventory:{}});
  await a.run();
  assert.equal(a.state().phase,'synced');
  assert.equal(await a.sync.pairingCode(),code);
  assert.deepEqual(git.uploads().sort(),Object.values(paths).sort());
  assert.equal(git.files()['README.md'],old['README.md']);
  const key=await a.io.importKey(secret);
  const readOld=async sha=>a.store.sanitize(JSON.parse(await a.io.open(key,context,git.blobs.get(sha))));
  assert.equal((await readOld(version)).inventory[1],51);
  // Pre-upgrade readers must refuse the new roster rather than treating it as
  // a complete legacy backup and replacing the other sections with defaults.
  await assert.rejects(readOld(git.files()[paths.pokemon]));
  git.reset();
  await b.run();
  assert.equal(b.state().phase,'synced');
  assert.deepEqual(git.uploads(),[paths.inventory]);
  await a.run();
  assert.deepEqual(a.snapshot(),b.snapshot());
  assert.deepEqual(a.snapshot().inventory,{});
  assert.deepEqual(b.snapshot().cooking,{levels:{fancyapplecurry:15},pot:72});
  const c=device(git);
  await c.sync.join({code,token:c.token});
  assert.deepEqual(c.snapshot(),a.snapshot());
});

test('an unchanged legacy snapshot is upgraded once without any explicit edits',async()=>{
  const {git,a,b}=await legacy();
  const saved=a.snapshot(),{headSha,treeSha}=git;
  assert.notEqual(headSha,treeSha);
  await a.run();
  assert.equal(git.requests.find(r=>r.path==='/git/trees').data.base_tree,treeSha);
  assert.deepEqual(git.requests.find(r=>r.path==='/git/commits').data.parents,[headSha]);
  assert.deepEqual(git.uploads().sort(),Object.values(paths).sort());
  assert.deepEqual(a.snapshot(),saved);
  git.reset();
  await b.run();await a.run();
  assert.deepEqual(git.uploads(),[]);
  assert.deepEqual(b.snapshot(),saved);
  assert.equal(b.state().phase,'synced');
});

test('a repository without a commit bootstraps through Contents and then adopts split storage',async()=>{
  const git=repository({empty:true}),a=device(git),b=device(git);
  a.patch(fixture);
  await a.sync.create({repo,token:a.token});
  await a.run();
  assert.deepEqual(Object.keys(git.files()).sort(),Object.values(paths).sort());
  await b.sync.join({code:await a.sync.pairingCode(),token:b.token});
  assert.deepEqual(a.snapshot(),b.snapshot());
});

test('a phone save while the migration is being committed survives the next sync',async()=>{
  const {git,a,b}=await legacy();
  git.after=method=>{
    if(method==='PATCH')a.store.saveCooking({pot:95});
  };
  // An already accepted write cannot be cancelled. The local change must
  // remain pending even if the server response was for the unedited backup.
  await a.run().catch(error=>assert.equal(error.message,'busy'));
  assert.equal(a.state().phase,'pending');
  assert.equal(a.snapshot().cooking.pot,95);
  delete git.after;
  git.reset();
  await a.run();await b.run();
  assert.deepEqual(git.uploads(),[paths.cooking]);
  assert.equal(a.state().phase,'synced');
  assert.equal(b.snapshot().cooking.pot,95);
  assert.deepEqual(b.snapshot(),a.snapshot());
});

test('warm checks use just repository metadata and a single tree, including after restart',async()=>{
  const {git,a,b}=await pair();
  for(const client of [a,b,device(git,a.disk)]){
    git.reset();
    await client.run();
    assert.equal(client.state().phase,'synced');
    assert.deepEqual(git.requests.map(r=>[r.method,r.path]),[['GET',''],['GET','/git/trees/main']]);
  }
});

test('each edit sends one ciphertext and the receiving device downloads just that blob',async()=>{
  const {git,a,b}=await pair();
  const edits=[
    ['cooking',{levels:{simplechowder:27},bonuses:{1:30},pot:75}],
    ['friendship',{1:15}],['inventory',{}],['candy',[{family:['1'],count:41}]],
    ['pokemon',[{...a.snapshot().pokemon[0],level:34}]],['cooking',{}]
  ];
  for(const [i,[part,value]] of edits.entries()){
    const before=git.files(),file=paths[part];
    a.patch({date:'2025-01-0'+(i+2),[part]:value});
    git.reset();
    await a.run();
    assert.deepEqual(git.uploads(),[file]);
    assert.deepEqual(git.downloads(),[]);
    const sha=git.files()[file];
    assert.notEqual(sha,before[file]);
    assert.deepEqual(git.files(),{...before,[file]:sha});
    const data=git.blobs.get(sha);
    assert.match(data,/^[A-Za-z0-9_-]+$/);
    assert.doesNotMatch(data,/simplechowder|Serious|subSkills|github_pat_/);
    git.reset();
    await b.run();
    assert.deepEqual(git.downloads(),[sha]);
    assert.deepEqual(git.uploads(),[]);
    assert.deepEqual(b.snapshot(),a.snapshot());
  }
});

test('different devices merge distinct categories and independent recipe settings',async()=>{
  const {git,a,b}=await pair();
  a.patch({cooking:{levels:{simplechowder:21},pot:75},inventory:{}});
  b.patch({cooking:{levels:{fancyapplecurry:12},bonuses:{2:58}},friendship:{1:11}});
  const unchanged=git.files()[paths.pokemon];
  await a.run();
  git.reset();
  await b.run();
  assert.equal(b.state().phase,'synced');
  assert.deepEqual(git.uploads().sort(),[paths.cooking,paths.friendship].sort());
  assert.ok(!git.downloads().includes(unchanged));
  await a.run();
  assert.deepEqual(a.snapshot(),b.snapshot());
  assert.deepEqual(a.snapshot().cooking,{levels:{simplechowder:21,fancyapplecurry:12},pot:75,bonuses:{2:58}});
  assert.deepEqual(a.snapshot().inventory,{});
  assert.equal(a.snapshot().friendship[1],11);
});

test('a pending roster edit only downloads the competing device’s cooking changes',async()=>{
  const {git,a,b}=await pair();
  a.patch({pokemon:[{...a.snapshot().pokemon[0],level:59}]});
  b.store.saveCooking({levels:{simplechowder:20}});
  await b.run();
  git.reset();
  await a.run();
  assert.deepEqual(git.downloads(),[git.files()[paths.cooking]]);
  assert.deepEqual(git.uploads(),[paths.pokemon]);
  await b.run();
  assert.deepEqual(a.snapshot(),b.snapshot());
  assert.equal(b.snapshot().pokemon[0].level,59);
  assert.equal(a.snapshot().cooking.levels.simplechowder,20);
});

test('conflicting recipe levels require a fresh choice if the cloud changes again',async()=>{
  const {git,a,b}=await pair();
  const edit=(d,n)=>d.store.saveCooking({levels:{fancyapplecurry:n}});
  edit(a,19);edit(b,33);
  await a.run();
  git.reset();
  await b.run();
  assert.equal(b.state().phase,'conflict');
  assert.match(b.state().local.details[0],/Lv\. 33/);
  assert.match(b.state().remote.details[0],/Lv\. 19/);
  assert.deepEqual(git.uploads(),[]);
  edit(a,20);await a.run();
  git.reset();
  await b.sync.resolve('local');
  assert.equal(b.state().phase,'conflict');
  assert.deepEqual(git.uploads(),[]);
  assert.equal(b.snapshot().cooking.levels.fancyapplecurry,33);
  await b.sync.resolve('local');await a.run();
  assert.deepEqual(a.snapshot(),b.snapshot());
  assert.equal(a.snapshot().cooking.levels.fancyapplecurry,33);
});

test('lost migration or upload response can be retried without erasing or re-uploading data',async()=>{
  const {git,a}=await legacy();
  const original=git.files();
  a.patch({inventory:{}});
  git.before=method=>{if(method==='PATCH')throw Error('disconnected')};
  await assert.rejects(a.run(),/offline/);
  assert.deepEqual(git.files(),original);
  delete git.before;
  for(const expected of ['PATCH','PUT']){
    if(expected==='PUT')a.patch({friendship:{1:42}});
    const saved=a.snapshot();
    git.after=method=>{if(method===expected)throw Error('lost response')};
    await assert.rejects(a.run(),/offline/);
    delete git.after;
    git.reset();
    const resumed=device(git,a.disk);
    await resumed.run();
    assert.equal(resumed.state().phase,'synced');
    assert.deepEqual(git.uploads(),[]);
    assert.deepEqual(resumed.snapshot(),saved);
  }
});

test('missing or misplaced encrypted parts cannot silently replace local or cloud data',async()=>{
  for(const discard of [true,false]){
    const {git,a}=await pair();
    a.patch({friendship:{1:63}});
    const local=a.snapshot();
    git.install({[paths.inventory]:discard?null:git.blobs.get(git.files()[paths.candy])});
    await assert.rejects(a.run(),discard?/missing/:/key/);
    assert.deepEqual(git.uploads(),[]);
    assert.deepEqual(a.snapshot(),local);
  }
});

test('a new HEAD between reading the branch tree and preparing a commit cannot replace competing edits',async()=>{
  const {git,a,b}=await pair();
  a.patch({inventory:{},friendship:{1:29}});
  b.patch({inventory:{1:78}});
  git.before=async (_,path)=>{
    if(path!=='/git/ref/heads/main')return;
    delete git.before;
    await b.run();
  };
  await a.run();
  assert.equal(a.state().phase,'conflict');
  assert.deepEqual(git.uploads(),[paths.inventory]);
  assert.deepEqual(JSON.parse(await a.sync.remoteBackup().text()),b.snapshot());
  assert.deepEqual(a.snapshot().inventory,{});
  assert.equal(a.snapshot().friendship[1],29);
});

test('a competing commit during a multi-file save is retained on retry',async()=>{
  const {git,a,b}=await pair();
  a.patch({inventory:{},friendship:{1:29}});
  b.patch({candy:[]});
  git.before=async method=>{
    if(method!=='PATCH')return;
    delete git.before;
    await b.run();
  };
  await a.run();await b.run();
  assert.equal(a.state().phase,'synced');
  assert.deepEqual(a.snapshot(),b.snapshot());
  assert.deepEqual(b.snapshot().inventory,{});
  assert.equal(b.snapshot().friendship[1],29);
  assert.deepEqual(a.snapshot().candy,[]);
});

test('an older roster cannot replace a concurrent edit that won the upload race',async()=>{
  const {git,a,b}=await pair();
  const edit=(d,level)=>d.patch({pokemon:[{...d.snapshot().pokemon[0],level}]});
  edit(a,53);edit(b,62);
  git.before=async method=>{
    if(method!=='PUT')return;
    delete git.before;
    await b.run();
  };
  await a.run();
  assert.equal(a.state().phase,'conflict');
  assert.equal(a.snapshot().pokemon[0].level,53);
  assert.deepEqual(JSON.parse(await a.sync.remoteBackup().text()),b.snapshot());
  await a.sync.resolve('remote');
  assert.deepEqual(a.snapshot(),b.snapshot());
});

test('a cleared browser can recover but a new local Box needs explicit confirmation',async()=>{
  const {git,a,b}=await pair();
  a.disk.values.delete(a.store.key);
  const restored=device(git,a.disk);
  await restored.run();
  assert.deepEqual(restored.snapshot(),b.snapshot());
  a.disk.values.delete(a.store.key);
  const replaced=device(git,a.disk);
  replaced.patch({...fixture,inventory:{}});
  await replaced.run();
  assert.equal(replaced.state().phase,'conflict');
  assert.deepEqual(replaced.snapshot().inventory,{});
  assert.deepEqual(JSON.parse(await replaced.sync.remoteBackup().text()),b.snapshot());
  assert.deepEqual(git.uploads(),[]);
});

test('a conflict choice covers only conflicting categories and settings, keeping both devices’ independent edits',async()=>{
  for(const choice of ['local','remote']){
    const {git,a,b}=await pair();
    a.patch({cooking:{pot:90,bonuses:{2:25}},inventory:{}});
    b.patch({cooking:{pot:70,levels:{simplechowder:12}},candy:[]});
    await a.run();
    await b.run();
    assert.equal(b.state().mergeConflict,true);
    assert.deepEqual([...b.state().local.details],['Pot Capacity · 70']);
    assert.deepEqual([...b.state().remote.details],['Pot Capacity · 90']);
    assert.deepEqual(JSON.parse(await b.sync.remoteBackup().text()),a.snapshot());
    git.reset();
    await b.sync.resolve(choice);
    assert.deepEqual(git.uploads().sort(),[paths.candy,paths.cooking].sort());
    await a.run();
    assert.deepEqual(a.snapshot(),b.snapshot());
    assert.deepEqual(a.snapshot().inventory,{});
    assert.deepEqual(a.snapshot().candy,[]);
    assert.deepEqual(a.snapshot().cooking,{pot:choice==='local'?70:90,levels:{simplechowder:12},bonuses:{2:25}});
  }
});
