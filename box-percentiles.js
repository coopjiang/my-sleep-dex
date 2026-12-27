// One result per actual output and comparison population. Display preferences
// and personal metadata never enter the key. The preview primes memory only.
window.BoxPercentiles=(()=>{
  'use strict';
  const callbacks=new Set(),queue=new Map(),recent=new Map();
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
  function checked(run,results){
    if(!run||!results||keysFor(run).some(k=>{
      const s=results[k];
      const value=k.startsWith('food-')?run.ingredients[k.slice(5)]:run[k];
      if(s===null)return value!==0;
      return !s||!Number.isInteger(s.pr)||s.pr<0||s.pr>100||!Number.isFinite(s.value)||
        Math.abs(s.value-value)>1e-7||!Number.isSafeInteger(s.rank)||!Number.isSafeInteger(s.pool)||
        s.pool<1||s.rank<1||s.rank>s.pool+1||!(s.peak>0)||!s.best||
        !Array.isArray(s.best.subs)||!Array.isArray(s.best.foods);
    }))return null;
    return Object.fromEntries(keysFor(run).map(k=>[k,results[k]?{...results[k],source:'model'}:null]));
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
  function complete(task,scores){
    if(queue.get(task.id)!==task)return;
    queue.delete(task.id);
    for(const r of task.aliases)remember(r,task.id,scores);
    task.finish(scores);
    if(task.visible)notify();else revision++;
    if(current===task)current=undefined;
    start();
  }
  function start(){
    if(current)return;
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
  function subscribe(fn){
    callbacks.add(fn);
    return ()=>callbacks.delete(fn);
  }
  return Object.freeze({get,peek,ensure,identity,prime,clear,subscribe,
    get revision(){return revision},get pending(){return queue.size}});
})();
