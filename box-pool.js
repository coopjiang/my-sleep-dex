// Exact finite population, Intra-Species, zero locked gold skills. No Box,
// browser APIs, persistent cache, or network access. Suitable for a worker.
window.BoxPool=(()=>{
  'use strict';
  const metrics=['regular','favorite','berry','skill','ingA','ingB','food','berryCount'];
  const names='Adamant Bashful Bold Brave Calm Careful Docile Gentle Hardy Hasty Impish Jolly Lax Lonely Mild Modest Naive Naughty Quiet Quirky Rash Relaxed Sassy Serious Timid'.split(' ');
  const subIds=[2,8,7,6,15,14,13,12,19,10,9,18,11,1,3,4,5];
  const sets=new Map();

  // For k unlocked slots, every unordered subset represents k! equally
  // weighted orderings. Inactive slots never enter this population.
  function groups(model){
    const k=model.count;
    if(sets.has(k))return sets.get(k);
    let ways=1;
    for(let j=2;j<=k;j++)ways*=j;
    const stack=[],map=new Map();
    function add(i){
      if(stack.length===k){
        const mods=model.traits(new Set(stack)),key=JSON.stringify(mods);
        const found=map.get(key);
        if(found)found.weight+=ways;
        else map.set(key,{mods,subs:stack.slice(),weight:ways});
        return;
      }
      for(let j=i;j<=subIds.length-(k-stack.length);j++){
        stack.push(subIds[j]);add(j+1);stack.pop();
      }
    }
    add(0);
    const result=[...map.values()];
    sets.set(k,result);
    return result;
  }

  function natures(model){
    const map=new Map();
    for(const nature of names){
      const mods=model.nature(nature);
      if(!mods)continue;
      const key=JSON.stringify(mods),found=map.get(key);
      if(found)found.weight++;
      else map.set(key,{nature,mods,weight:1});
    }
    return [...map.values()];
  }

  function lines(model){
    const paths=model.options.reduce((prev,slot)=>prev.flatMap(p=>slot.map(f=>p.concat(f))),[[]]);
    return paths.map(foods=>({foods,slots:model.line(foods),targets:[]}))
      .sort((a,b)=>a.slots.average-b.slots.average);
  }

  // A different evolution history can put a target below every reference
  // helper. Its competition rank then falls immediately after the pool.
  function result(stat,pool){
    const {peak,value,higher,best}=stat;
    if(!Number.isFinite(value)||value<0||!Number.isFinite(peak)||peak<=0||!best)return null;
    const pr=pool===1?(higher?0:100):Math.max(0,Math.floor((pool-higher-1)*100/(pool-1)));
    return {pr,rank:higher+1,pool,peak,value,
      best:{...best,subs:best.subs.slice(),foods:best.foods.slice()}};
  }

  function record(stat,score,weight,nature,subs,foods,skillLevel,index){
    if(index>=0)stat.samples[index]=score;
    else if(score>stat.value&&score-stat.value>stat.epsilon)stat.higher+=weight;
    if(score>stat.peak){
      stat.peak=score;
      stat.best={nature,subs:subs.slice(),foods:foods.slice(),skillLevel};
    }
  }

  function target(value){
    // A persisted run can come from a JS engine whose Math.pow differs
    // by a few ulps. Never round to display precision when counting ties.
    return {value,epsilon:Math.abs(value)*Number.EPSILON*8,higher:0,peak:-Infinity,best:null,samples:null};
  }

  // A stat is either a target counter (bulk mode) or a distribution
  // column. Skill-only drops with identical output share a single column.
  function prepare(model,choices,run,{foodA,foodB}=run){
    const stats=Object.fromEntries(metrics.map(k=>[k,target(run?.[k])]));
    const direct=new Set(model.options.flat());
    const drops=choices[0].slots.items.filter(item=>item.extra).map(item=>item.id);
    const targets=[],shared=new Map();
    for(const id of new Set([...direct,...drops])){
      const value=run?.ingredients?.[id];
      if(id===foodA||id===foodB||run&&(!Number.isFinite(value)||value<0))continue;
      let stat=direct.has(id)?null:shared.get(value);
      if(!stat){
        stat=target(value);
        targets.push({id,stat});
        if(!direct.has(id))shared.set(value,stat);
      }
      stats['food-'+id]=stat;
    }
    for(const choice of choices){
      // Absent food contributes zero and never beats a nonnegative target.
      for(const t of targets)if(choice.slots.items.some(item=>item.id===t.id))choice.targets.push(t);
    }
    return stats;
  }

  // Only comparison dimensions belong here. Different levels, ribbons,
  // copied skills or numbers of known All slots have distinct populations.
  function populationKey(run,model){
    return model?[run.id,run.level,run.effectSkill,run.ribbon??0,model.count,model.options.length].join('/'):null;
  }

  const key=run=>populationKey(run,window.BoxOutput.comparison(run));

  // Batch one traversal across every target using the same public population.
  // Unlike interactive lookups this does not retain a score distribution.
  function batch(runs){
    const answers=new Array(runs.length).fill(null), buckets=new Map();
    for(const [index,run] of runs.entries()){
      const model=window.BoxOutput.comparison(run);
      if(!model)continue;
      const id=populationKey(run,model);
      if(!buckets.has(id))buckets.set(id,{model,items:[]});
      buckets.get(id).items.push({run,index});
    }
    for(const {model,items} of buckets.values()){
      const choices=lines(model);
      const targets=items.map(({run})=>prepare(model,choices,run));
      const pool=traverse(model,choices,targets);
      for(const [i,{index}] of items.entries()){
        const stats=targets[i];
        answers[index]=Object.fromEntries(Object.keys(stats).map(k=>[k,result(stats[k],pool)]));
      }
    }
    return answers;
  }

  function traverse(model,choices,bundles,bins){
    const amounts=choices.some(c=>c.targets.length)?new Float64Array(window.BOX_OUTPUT_DATA.food.length):null;
    const properties=groups(model);
    const max=model.skillLevel,values={};
    let pool=0;
    for(const n of natures(model)){
      for(const t of properties){
        const weight=n.weight*t.weight, a=model.frame(n.mods,t.mods);
        const natural=a.naturalSkillLevel;
        const bin=bins?.get(weight);
        pool+=weight*choices.length;
        for(const {foods,slots,targets} of choices){
          model.score(a,slots,values,amounts);
          const ix=bin?bin.end++:-1;
          for(let i=0;i<bundles.length;i++){
            const {regular,favorite,berry,skill,ingA,ingB,food,berryCount}=bundles[i];
            record(regular,values.regular,weight,n.nature,t.subs,foods,max,ix);
            record(favorite,values.favorite,weight,n.nature,t.subs,foods,max,ix);
            record(berry,values.berry,weight,n.nature,t.subs,foods,max,ix);
            record(berryCount,values.berryCount,weight,n.nature,t.subs,foods,max,ix);
            record(skill,values.skill,weight,n.nature,t.subs,foods,max,ix);
            record(ingA,values.ingA,weight,n.nature,t.subs,foods,natural,ix);
            record(ingB,values.ingB,weight,n.nature,t.subs,foods,natural,ix);
            record(food,values.food,weight,n.nature,t.subs,foods,natural,ix);
          }
          if(amounts)for(let i=0;i<targets.length;i++){
            const {id,stat}=targets[i];
            record(stat,amounts[id],weight,n.nature,t.subs,foods,natural,ix);
          }
        }
      }
    }
    return pool;
  }
  // Every reference is independent of the player's outputs. We keep at
  // most eight regions of equal multiplicity, sorted as native doubles.
  // This avoids one JS object per sample and never rounds scores for PR.
  function binsFor(model,choices){
    const bins=new Map();
    let size=0;
    for(const n of natures(model))for(const t of groups(model)){
      const w=n.weight*t.weight;
      if(!bins.has(w))bins.set(w,{weight:w,size:0});
      bins.get(w).size+=choices.length;
    }
    for(const bin of bins.values()){
      bin.start=bin.end=size;
      size+=bin.size;
    }
    return {bins,size};
  }

  function pack(samples,{start,end,weight}){
    const sorted=samples.subarray(start,end).sort();
    // Zero outputs don't need storage. They still count in the denominator.
    let first=0;
    while(first<sorted.length&&!sorted[first])first++;
    const count=sorted.length-first;
    if(!count)return null;
    let unique=1;
    for(let i=first+1;i<sorted.length;i++)if(sorted[i]!==sorted[i-1])unique++;
    if(unique*12>=count*8)return {weight,scores:sorted.slice(first),count};
    const scores=new Float64Array(unique),prefix=new Uint32Array(unique);
    let j=0;
    for(let i=first;i<sorted.length;i++)if(sorted[i]!==sorted[i+1]){
      scores[j]=sorted[i];
      prefix[j++]=i-first+1;
    }
    return {weight,scores,prefix,count};
  }

  function higherThan(parts,value){
    const epsilon=Math.abs(value)*Number.EPSILON*8;
    let higher=0;
    for(const {scores,prefix,weight,count} of parts){
      let lo=0,hi=scores.length;
      while(lo<hi){
        const mid=(lo+hi)>>>1;
        if(scores[mid]-value>epsilon)hi=mid;
        else lo=mid+1;
      }
      higher+=weight*(count-(prefix&&lo?prefix[lo-1]:lo));
    }
    return higher;
  }

  // The distribution is plain structured-clone data. No player-provided
  // fields, target values, names or IDs are stored in this bounded LRU.
  const cache=new Map(),limit=32*1024*1024;
  let used=0;
  function remember(ref){
    if(ref.bytes>limit)return ref;
    while(used+ref.bytes>limit||cache.size>=96){
      const first=cache.keys().next().value;
      used-=cache.get(first).bytes;
      cache.delete(first);
    }
    cache.set(ref.key,ref);
    used+=ref.bytes;
    return ref;
  }

  function peek(id){
    const ref=cache.get(id);
    if(ref){
      cache.delete(id);
      cache.set(id,ref);
    }
    return ref;
  }

  function reference(run,saved){
    const model=window.BoxOutput.comparison(run);
    if(!model)return null;
    const id=populationKey(run,model),cached=peek(id);
    if(cached)return cached;
    if(saved?.key===id&&Number.isSafeInteger(saved.bytes)&&saved.bytes>0&&
       Number.isSafeInteger(saved.pool)&&saved.pool>0&&metrics.every(k=>Array.isArray(saved.columns?.[k]?.parts)))
      return remember(saved);

    // A and B are already counted; only additional food IDs need columns.
    const [first,second]=Production.options(run.id);
    const [foodA,foodB]=Production.specialty(run.id)==='All'
      ?Production.defaults(run.id).ingredients:[first[0],second.find(k=>k!==first[0])];
    const choices=lines(model),stats=prepare(model,choices,null,{foodA,foodB});
    const {bins,size}=binsFor(model,choices);
    const series=new Set(Object.values(stats));
    // Full mythical populations can have 35 million *distinct iterations*.
    // Stream these rarities rather than allocating gigabytes of scratch data.
    if(size*series.size*8>48*1024*1024)return null;
    for(const stat of series)stat.samples=new Float64Array(size);
    const pool=traverse(model,choices,[stats],bins);
    const columns={},packed=new Map();
    let bytes=2048;
    for(const [name,stat] of Object.entries(stats)){
      if(!packed.has(stat)){
        const parts=[];
        for(const bin of bins.values()){
          const part=pack(stat.samples,bin);
          if(!part)continue;
          parts.push(part);
          bytes+=part.scores.byteLength+(part.prefix?.byteLength??0)+160;
        }
        stat.samples=null;
        packed.set(stat,{parts,peak:stat.peak,best:stat.best});
      }
      columns[name]=packed.get(stat);
    }
    return remember({key:id,pool,columns,bytes});
  }

  function lookup(ref,run){
    if(!ref||ref.key!==key(run))return null;
    const scores={};
    function read(name,value){
      const col=ref.columns[name];
      if(!col)return;
      const higher=higherThan(col.parts,value);
      scores[name]=result({value,higher,peak:col.peak,best:col.best},ref.pool);
    }
    for(const k of metrics)read(k,run[k]);
    for(const [k,value] of Object.entries(run.ingredients||{})){
      if(+k!==run.foodA&&+k!==run.foodB&&Number.isFinite(value)&&value>=0)read('food-'+k,value);
    }
    return scores;
  }

  function rate(run){
    const ref=reference(run);
    return ref?lookup(ref,run):batch([run])[0];
  }
  return Object.freeze({key,batch,rate,reference,lookup,peek});
})();
