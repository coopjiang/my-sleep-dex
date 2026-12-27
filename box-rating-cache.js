// Device-local index of calculated or synced scores. No build, account
// identifiers, sync credentials or species labels are written to this cache.
// Private reviews use memory only. A full/unavailable store is a cache miss.
window.BoxRatingCache=(()=>{
  'use strict';
  let opening;
  const limit=12000;
  const version=document.currentScript?.src?.split('?')[1]||'model-2';
  const disabled=()=>!!window.dexPreviewIsolated||!window.indexedDB||!window.crypto?.subtle;
  function db(){
    if(disabled())return Promise.resolve(null);
    if(!opening)opening=new Promise(resolve=>{
      const request=indexedDB.open('my-sleep-dex.rating-cache',1);
      request.onupgradeneeded=()=>{
        const conn=request.result;
        for(const name of ['scores','peaks'])
          conn.createObjectStore(name).createIndex('time','time');
      };
      request.onsuccess=()=>{
        request.result.onversionchange=()=>{request.result.close();opening=undefined};
        resolve(request.result);
      };
      request.onerror=request.onblocked=()=>resolve(null);
    });
    return opening;
  }
  async function hash(id){
    const data=new TextEncoder().encode(version+'/'+id);
    const bytes=await crypto.subtle.digest('SHA-256',data);
    return new Uint8Array(bytes);
  }
  function read(req){
    return new Promise((resolve,reject)=>{
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
  }
  async function keys(run,id){
    return Promise.all([hash(id),hash([run.id,run.level,run.effectSkill,run.ribbon,run.activeFoodSlots,run.activeSubSkills].join('/'))]);
  }
  async function load(run,id){
    try{
      const conn=await db();
      if(!conn)return;
      const [input,pool]=await keys(run,id);
      const tx=conn.transaction(['scores','peaks']);
      const [s,p]=await Promise.all([read(tx.objectStore('scores').get(input)),read(tx.objectStore('peaks').get(pool))]);
      if(!s||!p)return;
      return Object.fromEntries(Object.entries(s.data).map(([k,entry])=>[k,entry&&{
        ...p.data[k],value:entry[0],rank:entry[1],pr:entry[2]
      }]));
    }catch{}
  }
  // A PR and rank belong to one output. The best builds and reference
  // sizes belong to the species scenario and are stored only once.
  let writes=0;
  async function put(run,id,result){
    try{
      const conn=await db();
      if(!conn)return;
      const [input,pool]=await keys(run,id);
      const tx=conn.transaction(['scores','peaks'],'readwrite'),scores=tx.objectStore('scores'),peaks=tx.objectStore('peaks');
      const now=Date.now(),data={},refs={};
      for(const [k,v] of Object.entries(result)){
        data[k]=v?[v.value,v.rank,v.pr]:null;
        if(v)refs[k]={peak:v.peak,pool:v.pool,best:v.best};
      }
      scores.put({time:now,data},input);
      const prev=peaks.get(pool);
      prev.onsuccess=()=>peaks.put({time:now,data:{...prev.result?.data,...refs}},pool);
      if(++writes%128===1)for(const store of [scores,peaks]){
        const req=store.count();
        req.onsuccess=()=>{
          let excess=req.result-limit;
          if(excess<1)return;
          const cursor=store.index('time').openCursor();
          cursor.onsuccess=()=>{
            const row=cursor.result;
            if(!row||excess--<=0)return;
            row.delete();row.continue();
          };
        };
      }
      await new Promise(resolve=>{tx.oncomplete=tx.onabort=()=>resolve()});
    }catch{}
  }
  return Object.freeze({load,put,version});
})();
