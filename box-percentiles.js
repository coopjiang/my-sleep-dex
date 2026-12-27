// One result per actual output and comparison population. Display preferences
// and personal metadata never enter the key. The preview primes memory only.
window.BoxPercentiles=(()=>{
  'use strict';
  const callbacks=new Set(),computed=new Set(),holds=new Set(),queue=new Map(),recent=new Map();
  let cache=new WeakMap(),failures=new WeakMap(),keys=new WeakMap(),worker,current,timer,revision=0;
  const version=document.currentScript?.src?.split('?')[1]||'';
  const metrics=['regular','favorite','berry','berryCount','skill','food','ingA','ingB'];
  const keysFor=run=>metrics.concat(Object.keys(run.ingredients||{})
    .filter(id=>Number(id)!==run.foodA&&Number(id)!==run.foodB).map(id=>'food-'+id));
  function identity(r){
    if(!keys.has(r))keys.set(r,JSON.stringify([r.id,r.level,r.effectSkill,r.ribbon??0,
      r.activeFoodSlots,r.activeSubSkills,...metrics.map(k=>r[k]),r.ingredients]));
    return keys.get(r);
  }
  const equal=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.abs(a)*Number.EPSILON*8;
  function checked(run,results){
    if(!run||!results)return null;
    const options=Production.options(run.id),out={};
    for(const k of keysFor(run)){
      const s=results[k];
      const value=k.startsWith('food-')?run.ingredients[k.slice(5)]:run[k];
      if(s===null&&value===0){out[k]=null;continue}
      if(!s?.best)return null;
      const {pr,rank,pool,peak}=s,{nature,skillLevel,subs,foods}=s.best;
      if(!equal(value,s.value)||!Number.isSafeInteger(rank)||!Number.isSafeInteger(pool)||
         pool<1||rank<1||rank>pool+1||!Number.isFinite(peak)||peak<=0||
         pr!==(pool===1?(rank===1?100:0):Math.max(0,Math.floor((pool-rank)*100/(pool-1))))||
         !Production.natureEffects({nature})||!Number.isInteger(skillLevel)||skillLevel<1||skillLevel>run.skillLevel||
         !Array.isArray(subs)||subs.length!==run.activeSubSkills||new Set(subs).size!==subs.length||
         subs.some(n=>!Number.isInteger(n)||n<1||n>19||n===16||n===17)||
         !Array.isArray(foods)||foods.length!==run.activeFoodSlots||foods.some((n,i)=>!options[i]?.includes(n)))return null;
      out[k]={pr,rank,pool,peak,value,best:{nature,skillLevel,subs:subs.slice(),foods:foods.slice()},source:'model'};
    }
    return out;
  }
  function notify(){
    revision++;
    if(timer&&queue.size)return;
    if(timer)clearTimeout(timer);
    timer=setTimeout(()=>{
      timer=undefined;
      for(const fn of callbacks)fn();
    },queue.size?350:0);
  }
  function clear(){
    worker?.terminate();
    worker=current=undefined;
    for(const task of queue.values())task.finish(null);
    queue.clear();
    clearTimeout(timer);timer=undefined;
    cache=new WeakMap();failures=new WeakMap();keys=new WeakMap();recent.clear();
    revision++;
  }
  function remember(run,id,scores){
    if(!scores){failures.set(run,Date.now()+4000);return}
    failures.delete(run);
    cache.set(run,scores);
    recent.set(id,scores);
    if(recent.size>5000)recent.delete(recent.keys().next().value);
  }
  function complete(task,scores,quiet=false){
    if(queue.get(task.id)!==task)return;
    queue.delete(task.id);
    for(const r of task.aliases)remember(r,task.id,scores);
    task.finish(scores);
    if(!quiet){if(task.visible)notify();else revision++}
    if(current===task)current=undefined;
    start();
  }
  // Hydration can span an archive refresh (clear). Keep the worker paused
  // until each caller releases its own hold. Disk reads stay available.
  function hold(){
    const token={};
    holds.add(token);
    return ()=>{if(holds.delete(token))start()};
  }
  function start(){
    if(current||holds.size)return;
    let next;
    for(const task of queue.values()){
      if(!task.ready)continue;
      if(task.urgent){next=task;break}
      if(!next)next=task;
    }
    if(!next)return;
    current=next;
    try{
      if(!worker){
        const active=new Worker('box-pool-worker.js?'+version+(window.dexPreviewIsolated?'&memory=1':''));
        worker=active;
        active.onmessage=e=>{
          if(active!==worker||!current)return;
          const task=current,scores=checked(task.run,e.data);
          if(scores)window.BoxRatingCache?.put(task.run,task.id,scores);
          complete(task,scores);
          if(scores)for(const fn of computed)fn(task.id);
        };
        active.onerror=()=>{
          if(worker!==active)return;
          active.terminate();worker=undefined;
          if(current)complete(current,null);
        };
      }
      worker.postMessage(next.run);
    }catch{queueMicrotask(()=>complete(next,null))}
  }
  function request(run,urgent){
    const id=identity(run);
    let task=queue.get(id);
    if(!task){
      task={id,run,aliases:new Set(),ready:false};
      task.promise=new Promise(resolve=>{task.finish=resolve});
      queue.set(id,task);
      // Start all local reads independently so a cold run does not block
      // cached cards. Only one comparison runs at a time on a phone.
      Promise.resolve(window.BoxRatingCache?.load(run,id)).catch(()=>null).then(raw=>{
        if(queue.get(id)!==task)return;
        const saved=checked(run,raw);
        if(saved)complete(task,saved);
        else{task.ready=true;start()}
      });
    }
    task.aliases.add(run);
    if(urgent)task.urgent=true;else task.visible=true;
    return task.promise;
  }
  function peek(run){
    if(!run)return null;
    if(cache.has(run))return cache.get(run);
    const result=recent.get(identity(run));
    if(result)cache.set(run,result);
    // Avoid a render/retry loop on errors, but allow explicit Update retries
    // and any later successful result for an equivalent run immediately.
    else if(failures.get(run)>Date.now())return null;
    return result;
  }
  function get(run){
    const rating=peek(run);
    if(rating!==undefined)return rating;
    if(typeof Worker==='undefined')return null;
    request(run,false);
  }
  async function ensure(run){
    const saved=peek(run);
    if(saved)return saved;
    if(!run||typeof Worker==='undefined')return null;
    return request(run,true);
  }
  function prime(run,results){
    const checkedResult=checked(run,results);
    if(!checkedResult)return false;
    const id=identity(run);
    remember(run,id,checkedResult);
    const task=queue.get(id);
    if(task&&task!==current)complete(task,checkedResult);
    revision++;
    return true;
  }
  // The sync boundary is always the current Box, never the whole cache.
  // This excludes drafts, deleted helpers and unrelated previous pairings.
  function runs(pokemon){
    const active=new Map();
    for(const p of pokemon)for(const {run} of BoxRanks.scenarios(p)){
      if(run)active.set(identity(run),run);
    }
    return active;
  }
  // WebKit and V8 can disagree on the last bits of Math.pow. Index only
  // unmatched rows by a coarse key, then check *every* output against the
  // same tolerance used for ties in BoxPool. Never pick an ambiguous row.
  function bucket(id){
    if(typeof id!=='string'||id.length>2048)return;
    let parts;
    try{parts=JSON.parse(id)}catch{return}
    if(!Array.isArray(parts)||parts.length!==7+metrics.length)return;
    const foods=parts.pop();
    if(!foods||typeof foods!=='object'||Array.isArray(foods))return;
    const values=parts.splice(6).concat(Object.values(foods));
    if(!values.every(Number.isFinite))return;
    return {key:JSON.stringify([parts,Object.keys(foods),values.map(n=>n.toPrecision(11))]),values};
  }
  function unmatched(active,entries){
    const index=new Map();
    for(const [id,scores] of entries){
      if(active.has(id))continue;
      const row=bucket(id);
      if(row)index.set(row.key,index.has(row.key)?null:{values:row.values,scores});
    }
    return id=>{
      if(!index.size)return;
      const local=bucket(id),other=index.get(local?.key);
      if(other&&local.values.every((v,i)=>equal(v,other.values[i])))return other.scores;
    };
  }
  // Limit simultaneous IndexedDB transactions and abandon pending work
  // after a cache clear. Imports are visible before disk writes finish.
  async function batch(rows,visit){
    const startCache=cache,it=rows.entries();
    await Promise.all(Array.from({length:Math.min(8,rows.size)},async()=>{
      while(cache===startCache){
        const item=it.next();
        if(item.done)return;
        try{await visit(...item.value)}catch{/* Storage unavailable. */}
      }
    }));
    return cache===startCache;
  }
  function restore(active,entries){
    const matched=new Map(),fresh=new Map(),release=hold();
    let similar;
    try{
      for(const [id,run] of active){
        if(identity(run)!==id)continue;
        const raw=entries.has(id)?entries.get(id):(similar??=unmatched(active,entries))(id);
        const scores=checked(run,raw);
        if(!scores)continue;
        matched.set(id,scores);
        if(peek(run))continue;
        remember(run,id,scores);
        fresh.set(id,scores);
        const task=queue.get(id);
        if(task){
          if(task===current){worker?.terminate();worker=undefined}
          complete(task,scores,true);
        }
      }
    }finally{release()}
    if(fresh.size){
      if(callbacks.size)notify();else revision++;
      if(window.BoxRatingCache)batch(fresh,(id,scores)=>BoxRatingCache.put(active.get(id),id,scores));
    }
    return matched;
  }
  async function collect(active){
    const found=new Map(),missing=new Map();
    for(const [id,run] of active){
      if(identity(run)!==id)continue;
      const scores=checked(run,peek(run));
      if(scores)found.set(id,scores);
      else missing.set(id,run);
    }
    if(missing.size&&window.BoxRatingCache){
      const valid=await batch(missing,async(id,run)=>{
        const scores=checked(run,await BoxRatingCache.load(run,id));
        if(scores)found.set(id,scores);
      });
      if(!valid)return new Map();
    }
    return found;
  }
  function onComputed(fn){
    computed.add(fn);
    return ()=>computed.delete(fn);
  }
  function subscribe(fn){
    callbacks.add(fn);
    return ()=>callbacks.delete(fn);
  }
  return Object.freeze({get,peek,ensure,identity,prime,clear,subscribe,runs,restore,collect,hold,onComputed,
    get revision(){return revision},get pending(){return queue.size}});
})();
