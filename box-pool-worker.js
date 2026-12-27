// Same-origin worker. Its optional cache contains only public species
// distributions. Neither a player's build nor personal scores go to this DB.
'use strict';
self.window=self;
importScripts(...['production','box-output-data','box-output','box-pool'].map(name=>name+'.js'+self.location.search));
const params=new URLSearchParams(self.location.search);
const version='1/'+(params.get('v')||'');
const limit=48*1024*1024;
const chartLevels=new Set([10,25,30,50,60,70,80]);
let database;
function openCache(){
  if(params.get('memory')==='1'||!self.indexedDB||!self.crypto?.subtle)return null;
  if(!database)database=new Promise(resolve=>{
    const request=indexedDB.open('sleep-dex-species-reference',1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      db.createObjectStore('distributions',{keyPath:'key'});
      db.createObjectStore('sizes',{keyPath:'key'});
    };
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close();database=undefined};
      resolve(db);
    };
    request.onerror=request.onblocked=()=>resolve(null);
  });
  return database;
}

async function address(key){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}

function read(db,address,key){
  return new Promise(resolve=>{
    const request=db.transaction('distributions').objectStore('distributions').get(address);
    request.onsuccess=()=>resolve(request.result?.version===version?{...request.result,key}:null);
    request.onerror=()=>resolve(null);
  });
}

function write(db,key,ref){
  if(ref.bytes>limit)return;
  // Serialize size calculation and insertion across concurrent workers.
  // A failed transaction leaves the previous cache intact.
  const tx=db.transaction(['distributions','sizes'],'readwrite');
  const refs=tx.objectStore('distributions'),sizes=tx.objectStore('sizes');
  const request=sizes.getAll();
  request.onsuccess=()=>{
    const rows=request.result.filter(row=>row.key!==key).sort((a,b)=>a.added-b.added);
    let bytes=ref.bytes+rows.reduce((sum,row)=>sum+row.bytes,0);
    for(const row of rows){
      if(bytes<=limit)break;
      refs.delete(row.key);
      sizes.delete(row.key);
      bytes-=row.bytes;
    }
    refs.put({...ref,key,version});
    sizes.put({key,bytes:ref.bytes,added:Date.now()});
  };
}

async function rate(run){
  const key=BoxPool.key(run);
  if(!key)return null;
  const cached=BoxPool.peek(key);
  if(cached)return BoxPool.lookup(cached,run);
  // Only standard Pokédex comparisons can go to disk. Personal levels,
  // partial mythical slots and ribbon variants use memory exclusively.
  let db,saved,id;
  if(chartLevels.has(run.level)&&!run.knownSlotsOnly&&!run.ribbon)try{
    db=await openCache();
    if(db){
      id=await address(key);
      saved=await read(db,id,key);
    }
  }catch{db=null}
  const ref=BoxPool.reference(run,saved);
  if(!ref)return BoxPool.batch([run])[0];
  if(db&&ref!==saved){
    try{write(db,id,ref)}catch{/* Memory-only lookup still works. */}
  }
  return BoxPool.lookup(ref,run);
}

self.onmessage=async event=>{
  try{self.postMessage(await rate(event.data))}
  catch{self.postMessage(null)}
};
