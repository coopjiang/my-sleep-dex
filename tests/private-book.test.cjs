'use strict';
// Integration tests use the browser modules, Web Crypto and two isolated VMs.
// All data, storage, clock ticks and GitHub responses are generated in memory.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const scripts=['dex','teams','zh','yields','production','img/box-art','box-store','ratings-view',
  'private-book','ratings','sync-storage','sync-github','sync','page-toolbar','app'].map(file=>({
    file,script:new vm.Script(readFileSync(require.resolve('../'+file+'.js'),'utf8'),{filename:file+'.js'})
  }));
const repo='test-owner/fixture';
const box='box-v1.enc',archive='fieldbook-v1.enc',progress='progress-v1.enc';
const api='https://api.github.com/repos/'+repo;
const failure=status=>new Response(null,{status});
const format='my-sleep-dex/progress/1';
const data=(stars=[],checks=[])=>({stars,checks});
const timeout=300001;

function repository(){
  let revision=0;
  const files=new Map(),requests=[];
  const git={files,requests,private:true};
  git.put=(path,bytes)=>{
    const sha=(++revision).toString(16).padStart(40,'0');
    files.set(path,{type:'file',path,sha,size:bytes.length,encoding:'base64',content:btoa(bytes)});
    return sha;
  };
  git.fetch=async(url,{method,body})=>{
    if(url==='box-sync-config.json'){
      git.configReads=(git.configReads||0)+1;
      if(git.onConfig)await git.onConfig();
      return Response.json({provider:'github'});
    }
    if(url===api)return Response.json({id:42,full_name:repo,private:git.private,permissions:{push:true}});
    const file=[box,archive,progress].find(name=>url===api+'/contents/'+name);
    if(!file)return failure(400);
    requests.push({file,method});
    if(method==='GET')return files.has(file)?Response.json(files.get(file)):failure(404);
    if(method!=='PUT'||file===archive)return failure(403);
    const update=JSON.parse(body);
    if(file===progress&&git.onWrite){
      const result=await git.onWrite();
      if(result)return result;
    }
    if(update.sha!==files.get(file)?.sha)return failure(409);
    return Response.json({content:{sha:git.put(file,atob(update.content))}});
  };
  git.writes=()=>requests.filter(q=>q.method==='PUT').map(q=>q.file);
  return git;
}

function device(git,{legacy=false,persisted=new Map(),vault={}}={}){
  const token='github_pat_'+crypto.randomUUID().replaceAll('-','');
  const controls={now:Date.UTC(2000,0,1),editing:false,delay:0,persisted,vault};
  const clicks=[],nodes={'#tools':{addEventListener(){}},'#bag-form':null,dialog:{open:false}};
  const w=vm.createContext({
    crypto,TextEncoder,TextDecoder,btoa,atob,Blob,AbortSignal,isSecureContext:true,
    Date:class extends Date{static now(){return controls.now}},
    localStorage:{getItem:k=>persisted.get(k)??null,setItem:(k,v)=>persisted.set(k,v)},
    indexedDB:{},navigator:{locks:{request:(_,fn)=>fn()}},fetch:git.fetch,
    setTimeout:(_,delay)=>{controls.delay=delay;return 1},clearTimeout:()=>{controls.delay=0},
    uiText:{},location:{hash:'#teams'},langButton:()=>'',localize(){},scrollTo(){},addEventListener(){},
    matchMedia:()=>({matches:false}),
    document:{body:{dataset:{}},querySelector:s=>s in nodes?nodes[s]:nodes[s]={},
      addEventListener(type,fn){
        if(type==='click')clicks.push(fn);
        if(type==='DOMContentLoaded')controls.start=fn;
      }},
    Box:{isEditing:()=>controls.editing,applied(){},toolbar(){}}
  });
  w.window=w;
  for(const {script,file}of scripts){
    if(legacy&&file==='private-book')continue;
    script.runInContext(w);
    // Credential persistence is isolated from localStorage, as in the browser.
    if(file==='sync-storage')w.BoxSyncStorage.vault=()=>({
      async save(record){vault.value=structuredClone(record)},
      async load(){return structuredClone(vault.value)},
      async readArchive(){return structuredClone(vault.archive)},
      async saveArchive(record){
        if(vault.full)throw Error('storage');
        vault.archive=structuredClone(record);
      },
      async clearArchive(){delete vault.archive},
      async clear(){delete vault.value;delete vault.archive}
    });
  }
  const sync=w.BoxSync;
  return Object.assign(controls,{
    w,sync,store:w.BoxStore,
    async boot(){
      await new Promise(resolve=>{
        const stop=sync.subscribe(s=>{
          if(s.phase!=='syncing'){stop();setImmediate(resolve)}
        });
        controls.start();
      });
    },
    create:()=>sync.create({repo,token}),join:code=>sync.join({code,token}),
    edit:value=>{w.DexProgress.apply(value);sync.progressChanged()},
    press(action,id){
      const button={dataset:{action,id},setAttribute(){}};
      for(const fn of clicks)fn({target:{closest:s=>s==='button[data-action]'?button:null}});
    },
    read:()=>structuredClone(w.DexProgress.read()),
    async seal(resource,value){
      const io=w.BoxSyncStorage;
      const key=await io.importKey(io.unpack(await sync.pairingCode(),'github').secret);
      return io.seal(key,'my-sleep-dex/'+resource+'/1/github/'+repo,JSON.stringify(value));
    }
  });
}

function sample(d){
  const book={BOOK:{members:{},islands:[],plan:[]},
    YIELDS:d.w.YIELDS.map(({id,name})=>({id,name,rows:Array(5).fill(['1',1,1])})),
    labels:{date:'Example day',savedOnly:'Example notice',teams:'Example teams',
      training:'Example plan',snapshot:'Example data',ingredients:'Example yields'},
    date:'2000-01-01',tips:{},ranks:[],islandNotes:[],grow:[],fixedPlan:[],
    translations:{'Example day':'示例'}};
  const record={id:'1',name:'Bulbasaur',no:1,level:1,nature:'Hardy',type:1,berry:1,
    skillLevel:1,mainSkill:1,ingredients:[1],subSkills:[],foods:[],
    runs:[{level:50,metric:'total',pr:0,fav:false}]};
  return {format:'my-sleep-dex/fieldbook/1',book,ratings:{RATING_DATA:{records:[record]}}};
}

async function pair(initial=data()){
  const git=repository(),a=device(git),b=device(git);
  a.edit(initial);
  a.store.replace({...a.store.live,inventory:{1:2}});
  await a.create();
  await b.join(await a.sync.pairingCode());
  return {git,a,b};
}

async function cachedRatings(d){
  const io=d.w.BoxSyncStorage;
  const key=await io.importKey(d.vault.value.secret);
  const {version,data}=d.vault.archive;
  const prefix='fieldbook-ratings-v1.';
  assert.ok(data.startsWith(prefix));
  const ciphertext=data.slice(prefix.length);
  await assert.rejects(io.open(key,'my-sleep-dex/fieldbook/1/github/'+repo,ciphertext),/key/);
  return JSON.parse(await io.open(key,'my-sleep-dex/local/fieldbook-ratings/1/github/'+repo+'/'+version,ciphertext));
}

function noBook(d){
  assert.equal(Object.keys(d.w.ZH).length,0);
  assert.deepEqual(structuredClone(d.w.BOOK),{members:{},islands:[],plan:[]});
  assert.ok(d.w.YIELDS.every(item=>item.rows.length===0));
  assert.doesNotMatch(JSON.stringify([...d.persisted.values()]),/示例|Example yields|Example day/);
  assert.doesNotMatch(JSON.stringify(d.vault),/示例|Example yields|Example day|Bulbasaur/);
}

test('independent additions and removals of stars and tasks converge without rewriting Box',async()=>{
  const {git,a,b}=await pair(data(['p1','f3'],['0-1','t1']));
  assert.deepEqual(b.read(),data(['f3','p1'],['0-1','t1']));
  a.edit(data(['f3','p9001-A2'],['t1','1-1']));
  b.edit(data(['p1','f20'],['0-1','2-1']));
  assert.equal(a.sync.getState().phase,'pending');
  assert.equal(a.delay,600);
  await a.sync.sync();await b.sync.sync();await a.sync.sync();
  const merged=data(['f20','p9001-A2'],['1-1','2-1']);
  assert.deepEqual(a.read(),merged);assert.deepEqual(b.read(),merged);
  assert.deepEqual(git.writes(),[box,progress,progress,progress]);
  b.edit(data());await b.sync.sync();await a.sync.sync();
  assert.deepEqual(a.read(),data());
  assert.deepEqual(git.writes(),[box,progress,progress,progress,progress]);
});

test('a successful concurrent write is merged after a stale SHA, repeated conflicts stop',async()=>{
  const {git,a,b}=await pair(data(['p1']));
  a.edit(data(['p1','p2']));b.edit(data(['f3'],['1-0']));
  git.onWrite=async()=>{git.onWrite=null;await b.sync.sync()};
  await a.sync.sync();await b.sync.sync();
  assert.deepEqual(a.read(),data(['f3','p2'],['1-0']));
  assert.deepEqual(b.read(),a.read());
  const baseline=git.files.get(progress);
  a.edit(data(['f3'],['1-0']));
  let count=0;
  git.onWrite=()=>{count++;return failure(409)};
  await assert.rejects(a.sync.sync(),/stale/);
  assert.equal(count,2);
  assert.equal(git.files.get(progress),baseline);
  assert.deepEqual(a.read(),data(['f3'],['1-0']));
  git.onWrite=null;
  await a.sync.sync();await b.sync.sync();assert.deepEqual(b.read(),a.read());
});

test('a local undo during an accepted progress write survives the next retry',async()=>{
  const {git,a,b}=await pair();
  a.edit(data(['p1'],['0-1']));
  git.onWrite=()=>{git.onWrite=null;a.edit(data())};
  await a.sync.sync().catch(e=>assert.equal(e.message,'busy'));
  assert.deepEqual(a.read(),data());
  await a.sync.sync();await b.sync.sync();
  assert.deepEqual(a.read(),data());assert.deepEqual(b.read(),data());
});

test('a stale tab cannot restore a remotely removed star after another tab updated the baseline',async()=>{
  const {git,a,b}=await pair();
  const tab=device(git,{persisted:a.persisted,vault:a.vault});
  await tab.sync.sync();
  tab.edit(data(['p1']));await tab.sync.sync();
  await b.sync.sync();assert.deepEqual(b.read(),data(['p1']));
  b.edit(data());await b.sync.sync();
  await a.sync.sync();
  assert.deepEqual(structuredClone(a.w.DexProgress.snapshot()),data());
  await a.sync.sync();await b.sync.sync();
  assert.deepEqual(b.read(),data());
});

test('a fresh first-write conflict re-reads progress, a network error preserves unsent edits',async()=>{
  const {git,a,b}=await pair();
  a.edit(data(['p1']));b.edit(data([],['0-1']));
  git.onWrite=async()=>{git.onWrite=null;await b.sync.sync()};
  await a.sync.sync();await b.sync.sync();
  assert.deepEqual(a.read(),data(['p1'],['0-1']));assert.deepEqual(b.read(),a.read());
  git.onWrite=()=>failure(503);
  a.edit(data(['f4']));
  await assert.rejects(a.sync.sync(),/offline/);
  assert.equal(a.sync.getState().error,'offline');
  assert.deepEqual(a.read(),data(['f4']));
  const resumed=device(git,a);
  git.onWrite=null;
  await resumed.sync.sync();await b.sync.sync();
  assert.deepEqual(b.read(),data(['f4']));
});

test('only ratings from the read-only fieldbook are cached and a changed build cannot reuse them',async()=>{
  const {git,a,b}=await pair(data(['p1'],['1-1']));
  const {book,ratings,format}=sample(a);
  const contents=await a.seal('fieldbook',{book,format,ratings:{...ratings,notes:'Example yields'}});
  git.put(archive,contents);
  b.now+=timeout;b.editing=true;
  await assert.rejects(b.sync.sync(),/busy/);
  assert.equal(b.w.Ratings.csvRowCount,0);
  b.editing=false;await b.sync.sync();
  assert.equal(b.w.Ratings.csvRowCount,1);
  const record=ratings.RATING_DATA.records[0];
  assert.equal(b.w.Ratings.match(record).runs[0].pr,0);
  for(const changed of [{nature:'Adamant'},{ingredients:[2]},{subSkills:[6]},{skillLevel:2}]){
    assert.equal(b.w.Ratings.match({...record,...changed}),undefined);
  }
  noBook(b);
  assert.equal(b.vault.archive.version,git.files.get(archive).sha);
  assert.notEqual(b.vault.archive.data,contents);
  assert.deepEqual(await cachedRatings(b),ratings);
  const installed=b.vault.archive;
  b.now+=timeout;await b.sync.sync();
  assert.equal(b.vault.archive,installed);
  const cloud=structuredClone(git.files);
  await b.sync.disconnect();
  assert.equal(b.sync.getState().connected,false);
  assert.equal(b.vault.value,undefined);
  assert.equal(b.vault.archive,undefined);
  assert.equal(b.w.Ratings.csvRowCount,0);
  assert.equal(Object.keys(b.w.ZH).length,0);
  assert.ok(b.w.YIELDS.every(item=>item.rows.length===0));
  assert.equal(b.store.live.inventory[1],2);
  assert.deepEqual(b.read(),data(['p1'],['1-1']));
  assert.deepEqual(git.files,cloud);
  assert.ok(!git.writes().includes(archive));
  b.edit(data());
  assert.equal(b.sync.getState().phase,'off');
});

test('manual restart restores ratings without requests and retains unsynced edits',async()=>{
  const {git,a,b}=await pair();
  git.put(archive,await a.seal('fieldbook',sample(a)));
  await b.sync.sync();
  b.sync.setAutoSync(false);
  const counts=()=>[git.configReads,git.requests.length],before=counts();
  const reopened=device(git,b);
  let books=0;
  reopened.w.applyPrivateBook=()=>{books++};
  await reopened.boot();
  assert.equal(reopened.sync.getState().phase,'manual');
  assert.equal(reopened.w.Ratings.csvRowCount,1);
  assert.equal(books,0);
  noBook(reopened);
  reopened.edit(data(['p1']));
  const again=device(git,b);
  await again.boot();
  assert.equal(again.sync.getState().phase,'pending');
  assert.deepEqual(again.read(),data(['p1']));
  assert.deepEqual(counts(),before);
  await again.sync.sync();
  assert.equal(again.delay,0);
  await a.sync.sync();
  assert.deepEqual(a.read(),data(['p1']));
  git.files.delete(archive);
  await again.sync.sync();
  assert.equal(again.w.Ratings.csvRowCount,0);
  assert.equal(again.vault.archive,undefined);
});

test('cached ratings render before config, survive offline startup and refresh on reconnect',async()=>{
  const {git,a,b}=await pair();
  const original=sample(a);
  git.put(archive,await a.seal('fieldbook',original));
  await b.sync.sync();
  const reopened=device(git,b);
  let countBeforeFetch;
  git.onConfig=()=>{
    countBeforeFetch=reopened.w.Ratings.csvRowCount;
    throw Error('offline');
  };
  await reopened.boot();
  assert.equal(countBeforeFetch,1);
  assert.equal(reopened.sync.getState().error,'offline');
  assert.equal(reopened.w.Ratings.csvRowCount,1);
  git.onConfig=null;
  original.book.translations['Example day']='更新';
  original.ratings.RATING_DATA.records[0].runs[0].pr=57;
  git.put(archive,await a.seal('fieldbook',original));
  await reopened.sync.sync();
  noBook(reopened);
  assert.deepEqual(await cachedRatings(reopened),original.ratings);
  assert.equal(reopened.w.Ratings.match(original.ratings.RATING_DATA.records[0]).runs[0].pr,57);
  assert.doesNotMatch(JSON.stringify(b.vault.archive),/更新|Example day/);
  git.private=false;
  await assert.rejects(reopened.sync.sync(),/private/);
  assert.equal(reopened.vault.archive,undefined);
  assert.equal(reopened.w.Ratings.csvRowCount,0);
});

test('unreadable cache, wrong pairing or full device never replace a valid cloud archive',async()=>{
  const {git,a,b}=await pair();
  const contents=await a.seal('fieldbook',sample(a));
  git.put(archive,contents);
  await a.sync.sync();
  const other=device(repository());
  await other.create();
  other.sync.setAutoSync(false);
  other.vault.archive=structuredClone(a.vault.archive);
  const unrelated=device(repository(),other);
  await unrelated.boot();
  assert.equal(unrelated.w.Ratings.csvRowCount,0);
  assert.equal(other.vault.archive,undefined);
  b.vault.archive={version:git.files.get(archive).sha,data:'invalid'};
  b.vault.full=true;
  const reopened=device(git,b);
  await reopened.boot();
  assert.equal(reopened.w.Ratings.csvRowCount,1);
  assert.equal(reopened.sync.getState().phase,'synced');
  assert.equal(b.vault.archive,undefined);
  assert.equal(atob(git.files.get(archive).content),contents);
  assert.ok(!git.writes().includes(archive));
});

test('older Box-only clients never touch the fieldbook or progress files',async()=>{
  const git=repository(),old=device(git,{legacy:true});
  old.store.replace({...old.store.live,inventory:{2:4}});
  await old.create();
  const code=await old.sync.pairingCode();
  git.put(archive,await old.seal('fieldbook',sample(old)));
  const current=device(git);
  await current.join(code);
  assert.equal(current.w.Ratings.csvRowCount,1);
  assert.equal(current.store.live.inventory[2],4);
  current.edit(data(['f2']));await current.sync.sync();
  const extraFiles=[git.files.get(archive),git.files.get(progress)];
  const start=git.requests.length;
  old.store.replace({...old.store.live,inventory:{2:7}});
  await old.sync.sync();
  assert.ok(git.requests.slice(start).every(r=>r.file===box));
  assert.deepEqual([git.files.get(archive),git.files.get(progress)],extraFiles);
  await current.sync.sync();
  assert.equal(current.store.live.inventory[2],7);
  assert.deepEqual(current.read(),data(['f2']));
  assert.equal(current.w.Ratings.csvRowCount,1);
});

test('deleted local progress is restored from the cloud, missing cloud data is never silently overwritten',async()=>{
  const {git,a,b}=await pair(data(['p2'],['t1']));
  a.persisted.delete(a.w.DexProgress.key);
  const restored=device(git,a);
  await restored.sync.sync();
  assert.deepEqual(restored.read(),b.read());
  assert.deepEqual(git.writes(),[box,progress]);
  git.files.delete(progress);
  b.edit(data(['p3']));
  await assert.rejects(b.sync.sync(),/missing/);
  assert.deepEqual(b.read(),data(['p3']));
  assert.deepEqual(git.writes(),[box,progress]);
});

test('tampered or swapped ciphertext never replaces a local Box or favorites',async()=>{
  const {git,a,b}=await pair(data(['p1']));
  git.put(archive,await a.seal('fieldbook',sample(a)));
  b.now+=timeout;await b.sync.sync();
  assert.equal(b.w.Ratings.csvRowCount,1);
  const original=atob(git.files.get(progress).content);
  const changed=original.slice(0,16)+(original[16]==='A'?'B':'A')+original.slice(17);
  git.put(progress,changed);
  await assert.rejects(b.sync.sync(),/key/);
  assert.equal(b.w.Ratings.csvRowCount,0);
  git.put(progress,atob(git.files.get(archive).content));
  await assert.rejects(b.sync.sync(),/key/);
  git.put(progress,original);
  git.put(archive,original);
  await assert.rejects(b.sync.sync(),/key/);
  assert.deepEqual(b.read(),data(['p1']));
  assert.equal(b.store.live.inventory[1],2);
  assert.deepEqual(git.writes(),[box,progress]);
});

test('invalid authenticated data is rejected before applying personal records',async()=>{
  const {git,a,b}=await pair(data(['f2']));
  for(const changed of [{stars:['p999999']},{stars:['f21']},{checks:['3-']},
    {checks:Array(4097).fill('0-0')},{format:'unknown'},{unexpected:true}]){
    git.put(progress,await a.seal('progress',{format,...data(),...changed}));
    await assert.rejects(b.sync.sync(),/invalid/);
    assert.deepEqual(b.read(),data(['f2']));
  }
  git.put(progress,await a.seal('progress',{format,...data(['f2'])}));
  b.now+=timeout;
  for(const modify of [
    obj=>{obj.format='unexpected'},
    obj=>{obj.ratings.RATING_DATA.source='<unsafe>'},
    obj=>{obj.book.YIELDS[0].rows=[]},
    obj=>{obj.book.translations.constructor='invalid'}
  ]){
    const invalid=sample(a);modify(invalid);
    git.put(archive,await a.seal('fieldbook',invalid));
    await assert.rejects(b.sync.sync(),/invalid/);
    assert.equal(b.w.Ratings.csvRowCount,0);
    assert.ok(b.w.YIELDS.every(item=>item.rows.length===0));
  }
  assert.deepEqual(git.writes(),[box,progress]);
});

test('a repository privacy change clears the fieldbook before another write',async()=>{
  const {git,a,b}=await pair();
  git.put(archive,await a.seal('fieldbook',sample(a)));
  b.now+=timeout;await b.sync.sync();
  assert.equal(b.w.Ratings.csvRowCount,1);
  b.edit(data(['p25']));git.private=false;
  await assert.rejects(b.sync.sync(),/private/);
  assert.equal(b.w.Ratings.csvRowCount,0);
  assert.deepEqual(git.writes(),[box]);
  assert.deepEqual(b.read(),data(['p25']));
});


test('a quick undo while uploading preserves independent changes from another device',async()=>{
  const {git,a,b}=await pair();
  a.edit(data(['p1'],['0-1']));
  b.edit(data(['f2'],['1-2']));await b.sync.sync();
  git.onWrite=()=>{git.onWrite=null;a.edit(data())};
  await a.sync.sync().catch(e=>assert.equal(e.message,'busy'));
  await a.sync.sync();await b.sync.sync();
  assert.deepEqual(a.read(),data(['f2'],['1-2']));
  assert.deepEqual(b.read(),a.read());
});

test('two tabs changing different favorites before the storage event keep legacy checks intact',async()=>{
  const {git,a,b}=await pair(data([],['0-0']));
  const tab=device(git,a);
  await tab.sync.sync();
  a.press('star','p1');
  tab.press('star','f1');
  await a.sync.sync();await tab.sync.sync();await b.sync.sync();
  assert.deepEqual(b.read(),data(['f1','p1'],['0-0']));
});

test('an old encrypted fieldbook migrates offline after editing finishes, without any network write',async()=>{
  const {git,a,b}=await pair();
  const original=sample(a);
  const data=await a.seal('fieldbook',original);
  const version=git.put(archive,data);
  b.vault.archive={version,data};
  b.sync.setAutoSync(false);
  const network=()=>[git.configReads,git.requests.length];
  const start=network();
  const waiting=device(git,b);
  waiting.editing=true;
  await waiting.boot();
  assert.equal(waiting.sync.getState().phase,'pending');
  assert.equal(waiting.w.Ratings.csvRowCount,0);
  assert.deepEqual(b.vault.archive,{version,data});
  const reopened=device(git,b);
  const install=reopened.w.applyPrivateBook;
  let validations=0;
  reopened.w.applyPrivateBook=book=>{if(book)validations++;install(book)};
  await reopened.boot();
  assert.equal(validations,1);
  assert.equal(reopened.w.Ratings.csvRowCount,1);
  assert.equal(reopened.vault.archive.version,version);
  assert.notEqual(reopened.vault.archive.data,data);
  assert.deepEqual(await cachedRatings(reopened),original.ratings);
  noBook(reopened);
  assert.deepEqual(network(),start);
  assert.equal(atob(git.files.get(archive).content),data);
  const cached=structuredClone(reopened.vault.archive);
  const next=device(git,b);
  await next.boot();
  assert.equal(next.w.Ratings.csvRowCount,1);
  assert.deepEqual(next.vault.archive,cached);
  assert.deepEqual(network(),start);
});

test('local rating cache is bound to its revision and authenticated before use',async()=>{
  const {git,a,b}=await pair();
  const original=sample(a);
  git.put(archive,await a.seal('fieldbook',original));
  await b.sync.sync();
  b.sync.setAutoSync(false);
  const cached=structuredClone(b.vault.archive);
  b.vault.archive.version='f'.repeat(40);
  const manual=device(git,b);
  const count=git.requests.length;
  await manual.boot();
  assert.equal(manual.w.Ratings.csvRowCount,0);
  assert.equal(manual.vault.archive,undefined);
  assert.equal(git.requests.length,count);
  await manual.sync.sync();
  assert.equal(manual.vault.archive.version,cached.version);
  assert.deepEqual(await cachedRatings(manual),original.ratings);
  assert.ok(!git.writes().includes(archive));
});

test('a full device drops the obsolete cache without losing the validated in-memory ratings',async()=>{
  const {git,a,b}=await pair();
  const data=await a.seal('fieldbook',sample(a));
  const version=git.put(archive,data);
  b.vault.archive={version,data};
  b.vault.full=true;
  b.sync.setAutoSync(false);
  const count=git.requests.length;
  const reopened=device(git,b);
  await reopened.boot();
  assert.equal(reopened.w.Ratings.csvRowCount,1);
  assert.equal(reopened.vault.archive,undefined);
  assert.equal(git.requests.length,count);
  assert.equal(atob(git.files.get(archive).content),data);
  noBook(reopened);
});

test('tree sync transfers only changed fieldbook or progress blobs and refreshes after a race',async()=>{
  const {git,a,b}=await pair(data(['p1']));
  const downloads=[],uploads=[];
  const vault=a.w.BoxSyncStorage.vault();
  const session=()=>{
    const versions={fieldbook:git.files.get(archive)?.sha??0,progress:git.files.get(progress)?.sha??0};
    return {versions,async read(resource){
      const file=git.files.get(resource==='fieldbook'?archive:progress);
      if(!file)return {version:0};
      downloads.push(resource);
      return {version:file.sha,data:atob(file.content)};
    },async write(resource,version,bytes){
      assert.equal(resource,'progress');
      if(git.onWrite)await git.onWrite();
      if(git.files.get(progress)?.sha!==version)throw Error('conflict');
      uploads.push(resource);
      return git.put(progress,bytes);
    }};
  };
  a.w.BoxGithub=Object.assign(()=>assert.fail('unexpected Contents request'),{session});
  const sync=force=>a.w.PrivateBook.sync(a.vault.value,vault.save,vault,force,session());
  await sync(true);
  assert.deepEqual(downloads,[]);
  git.put(archive,await b.seal('fieldbook',sample(b)));
  await sync(false);
  assert.equal(a.w.Ratings.csvRowCount,1);
  await sync(true);
  assert.deepEqual(downloads,['fieldbook']);
  a.edit(data(['p1','p2']));
  b.edit(data(['p1','p3']));
  git.onWrite=async()=>{git.onWrite=null;await b.sync.sync()};
  await sync(false);
  await sync(true);
  await b.sync.sync();
  assert.deepEqual(a.read(),data(['p1','p2','p3']));
  assert.deepEqual(a.read(),b.read());
  assert.deepEqual(downloads,['fieldbook','progress']);
  assert.deepEqual(uploads,['progress']);
  git.files.delete(archive);
  await sync(false);
  assert.equal(a.w.Ratings.csvRowCount,0);
  assert.equal(a.vault.archive,undefined);
  git.files.delete(progress);
  await assert.rejects(sync(true),/missing/);
  assert.deepEqual(a.read(),data(['p1','p2','p3']));
});
