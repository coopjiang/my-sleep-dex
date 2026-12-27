// Public species data and synthetic builds only. No browser storage or network.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const c=vm.createContext({Math});
c.window=c;
for(const name of ['production','box-output-data','box-output','box-pool','dex-peak-data']){
  vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
}
const {BoxOutput,BoxPool,Production,DEX_PEAKS}=c;
const metrics=['regular','favorite','berry','skill','ingA','ingB','food','berryCount'];
const names='Adamant Bashful Bold Brave Calm Careful Docile Gentle Hardy Hasty Impish Jolly Lax Lonely Mild Modest Naive Naughty Quiet Quirky Rash Relaxed Sassy Serious Timid'.split(' ');
const subIds=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,18,19];

function run(id,level,helper={},options={}){
  id=String(id);
  const p={...Production.defaults(id),id,nature:'Brave',ribbon:0,subSkills:[7,12,9,19,8],...helper};
  const r=BoxOutput.calculate(p,id,level,options);
  assert.ok(r);
  return {...r,ribbon:p.ribbon};
}

function targets(r){
  return metrics.concat(Object.keys(r.ingredients)
    .filter(id=>Number(id)!==r.foodA&&Number(id)!==r.foodB).map(id=>'food-'+id));
}
function output(r,key){
  return key.startsWith('food-')?(r.ingredients[key.slice(5)]??0):r[key];
}
function replay(r,stats){
  assert.deepEqual(Object.keys(stats).sort(),targets(r).sort());
  for(const metric of targets(r)){
    if(stats[metric]===null){
      assert.equal(output(r,metric),0);
      continue;
    }
    const {value,peak,pr,rank,pool,best}=stats[metric];
    assert.equal(value,output(r,metric));
    assert.equal(best.subs.length,r.activeSubSkills);
    assert.equal(best.foods.length,r.activeFoodSlots);
    const p={id:r.id,nature:best.nature,ribbon:r.ribbon,ingredients:best.foods,subSkills:best.subs};
    const z=BoxOutput.calculate(p,r.id,r.level,{knownSlotsOnly:r.knownSlotsOnly,mewSkill:r.effectSkill});
    assert.ok(z);
    assert.equal(output(z,metric),peak);
    const natural=['food','ingA','ingB'].includes(metric)||metric.startsWith('food-');
    assert.equal(best.skillLevel,natural?z.naturalSkillLevel:z.skillLevel);
    assert.ok(Number.isSafeInteger(pool)&&pool>0);
    assert.ok(Number.isInteger(rank)&&rank>=1&&rank<=pool+1);
    assert.equal(pr,Math.max(0,Math.floor((pool-rank)*100/(pool-1))));
  }
}

// Deliberately count each ordered permutation through the single-helper API.
// This does not share grouping, multiplicities or the batch traversal.
function exhaustive(r){
  const lines=Production.options(r.id).slice(0,r.activeFoodSlots)
    .reduce((prev,slot)=>prev.flatMap(p=>slot.map(f=>p.concat(f))),[[]]);
  const keys=targets(r);
  const facts=Object.fromEntries(keys.map(k=>[k,{higher:0,peak:0}]));
  let count=0;
  function visit(subSkills){
    if(subSkills.length<r.activeSubSkills){
      for(const k of subIds)if(!subSkills.includes(k))visit(subSkills.concat(k));
      return;
    }
    for(const ingredients of lines)for(const nature of names){
      const p={id:r.id,nature,subSkills,ingredients,ribbon:r.ribbon};
      const candidate=BoxOutput.calculate(p,r.id,r.level,{mewSkill:r.effectSkill,knownSlotsOnly:r.knownSlotsOnly});
      if(!candidate)continue;
      count++;
      for(const k of keys){
        const value=output(candidate,k),reference=output(r,k);
        // Count all ordered candidates, allowing the documented relative
        // tolerance for sums of identical amounts in different slot orders.
        if(value-reference>reference*Number.EPSILON*8)facts[k].higher++;
        facts[k].peak=Math.max(facts[k].peak,value);
      }
    }
  }
  visit([]);
  const stats=BoxPool.rate(r);
  for(const k of keys){
    if(!facts[k].peak)assert.equal(stats[k],null);
    else {
      assert.equal(stats[k].pool,count);
      assert.equal(stats[k].rank,1+facts[k].higher);
      assert.equal(stats[k].peak,facts[k].peak);
    }
  }
  replay(r,stats);
}

test('grouped counts agree with direct enumeration, including permutations and neutral ties',()=>{
  exhaustive(run(25,1));
  exhaustive(run(777,10,{nature:'Gentle'}));
  exhaustive(run(9,25,{ribbon:3,timesEvolved:0}));
  exhaustive(run(25,30,{ribbon:1,subSkills:[11,15],ingredients:[5,11]}));
});

test('explicit empty levels change the helper, never the full PR population',()=>{
  exhaustive(run(25,25,{subSkills:[null,8,null,null,null]}));
  const at50=subSkills=>run(25,50,{subSkills,ingredients:[5,11,3]});
  const gapped=at50([null,null,8,null,null]),cleared=at50(Array(5).fill(null));
  const full=at50([1,4,8,7,9]);
  const ref=BoxPool.reference(full);
  assert.ok(ref);
  const before=BoxPool.lookup(ref,full);
  for(const row of [gapped,cleared]){
    assert.equal(row.activeSubSkills,3);
    assert.strictEqual(BoxPool.reference(row),ref);
    const stats=BoxPool.lookup(ref,row);
    replay(row,stats);
    for(const metric of targets(row)){
      assert.equal(stats[metric].pool,204000);
      assert.equal(stats[metric].peak,before[metric].peak);
      assert.deepEqual(stats[metric].best,before[metric].best);
    }
    // The first two traits in the complete build are neutral for production.
    if(row===gapped)assert.deepEqual(stats,before);
    else assert.ok(stats.berryCount.rank>before.berryCount.rank);
  }
});

test('individual food pools include all competing lines, including absent foods and indirect skill drops',()=>{
  const direct=run(715,70,{nature:'Jolly',ingredients:[5,1,7]});
  const scores=BoxPool.rate(direct);
  replay(direct,scores);
  assert.equal(scores['food-7'].pool,8568000);
  assert.ok(scores['food-7'].rank<=scores['food-7'].pool/3);
  assert.equal(scores['food-7'].best.foods[2],7);
  assert.equal('food-5' in scores||'food-1' in scores||'ingC' in scores,false);
  assert.equal('food-7' in BoxPool.rate(run(715,50)),false);
  // The helper's food 7 comes only from Magnet here. Rival lines can also
  // gather it directly at level 60, so its peak differs from drop-only foods.
  const magnet=run(9,60,{ingredients:[8,8,8],timesEvolved:1});
  const stats=BoxPool.rate(magnet);
  replay(magnet,stats);
  assert.equal(stats['food-7'].value,stats['food-1'].value);
  assert.ok(stats['food-7'].peak>stats['food-1'].peak);
  assert.deepEqual(stats['food-1'],stats['food-2']);
  assert.ok(stats['food-7'].rank>stats['food-1'].rank);
  assert.notEqual(stats['food-7'].rank,stats.food.rank);
});

test('single-food ranks match direct counts for random skill drops and restricted All slot prefixes',()=>{
  exhaustive(run(198,10));
  exhaustive(run(491,60,{subSkills:[],ingredients:[5,6,5]},{knownSlotsOnly:true}));
  exhaustive(run(151,70,{subSkills:[],ingredients:[1,3,19]},{knownSlotsOnly:true,mewSkill:10}));
});

test('reference population uses full species depth, original ribbon and separate natural skill growth',()=>{
  // Synthetic regression cases from the original 50/60/70 enumerator.
  const cases=[
    [run(26,50,{nature:'Quiet',subSkills:[8,2,7],ingredients:[5,11]}),
      204000,{regular:223,favorite:289,skill:29545,ingA:108457,ingB:6457}],
    [run(25,70,{nature:'Gentle',ribbon:4,ingredients:[5,5,11]},{naturalTimesEvolved:0}),
      8568000,{regular:4834393,favorite:5120881,skill:1785313}],
    [run(9,60,{nature:'Mild',ribbon:2,subSkills:[7,9,12],ingredients:[8,8,13]},{naturalTimesEvolved:1}),
      612000,{ingA:153025,ingB:95713}],
    [run(282,50,{nature:'Sassy',subSkills:[7,15,14]},{naturalTimesEvolved:1}),
      204000,{regular:94855,favorite:87967,skill:295,ingA:158569,ingB:56569}]
  ];
  for(const [r,pool,ranks] of cases){
    const stats=BoxPool.rate(r);
    replay(r,stats);
    for(const [key,rank] of Object.entries(ranks)){
      assert.equal(stats[key].pool,pool);
      assert.equal(stats[key].rank,rank);
    }
  }
});

test('absent outputs, individual zeros and a target below the entire population stay distinct',()=>{
  assert.equal(BoxPool.rate(run(25,10)).ingB,null);
  const r=run(25,30,{ingredients:[5,5]});
  const {ingB}=BoxPool.rate(r);
  assert.equal(ingB.value,0);
  assert.ok(ingB.peak>0);
  assert.equal(ingB.rank,6801);
  const low=run(9,1,{nature:'Calm',timesEvolved:0});
  const stats=BoxPool.rate(low);
  for(const k of ['ingB','food']){
    assert.equal(stats[k].pr,0);
    assert.equal(stats[k].rank,stats[k].pool+1);
  }
  const full=BoxPool.rate(run(9,1,{nature:'Calm'}));
  assert.equal(stats.food.peak,full.food.peak);
  assert.notEqual(stats.food.value,full.food.value);
});

test('form-specific nature counts, no extra scenarios for Mint, and optional known slots for All',()=>{
  for(const [id,nature,total] of [[849,'Hardy',13],[8001,'Gentle',12]]){
    const r=run(id,10,{nature,mint:true});
    assert.equal(BoxPool.rate(r).skill.pool,total*17);
    exhaustive(r);
  }
  for(const mewSkill of [5,2,6,10,7,4,8,13,11,9,1001,20]){
    const r=run(151,70,{subSkills:[],ingredients:[3]},{knownSlotsOnly:true,mewSkill});
    const stats=BoxPool.rate(r);
    assert.equal(stats.skill.pool,25*7);
    assert.equal(stats.skill.best.skillLevel,8);
    assert.equal(stats.food.best.skillLevel,1);
    exhaustive(r);
  }
  const dark=run(491,100,{subSkills:[8],ingredients:[7,7]},{knownSlotsOnly:true});
  const size=Production.options('491').slice(0,2).reduce((n,k)=>n*k.length,25*17);
  assert.equal(BoxPool.rate(dark).regular.pool,size);
  replay(dark,BoxPool.rate(dark));
});

test('level boundaries, measured precision and ranking the winning builds',()=>{
  for(const [lv,count,foods] of [[9,0,1],[10,1,1],[24,1,1],[25,2,1],[29,2,1],[30,2,2],[50,3,2],[60,3,6],[70,4,6],[80,5,6]]){
    const r=run(25,lv),stats=BoxPool.rate(r);
    let pool=25*foods;
    for(let i=0;i<count;i++)pool*=17-i;
    assert.equal(stats.skill.pool,pool);
    replay(r,stats);
  }
  const id='26',item=DEX_PEAKS.byId[id],row=item.results.regular[0],b=item.builds[row.build];
  const r=run(id,50,{nature:b.nature,subSkills:b.subs,ingredients:b.foods});
  const peak=BoxPool.rate(r).regular;
  assert.equal(peak.rank,1);
  assert.equal(peak.pr,100);
  assert.ok(Math.abs(peak.peak-row.value)<1e-9);
  assert.equal(BoxPool.rate({...r,regular:r.regular*(1-Number.EPSILON)}).regular.rank,1);
  assert.ok(BoxPool.rate({...r,regular:r.regular-0.000001}).regular.rank>1);
});

test('invalid scenarios, unavailable metrics and subsequent calls cannot corrupt a pool',()=>{
  const r=run(25,10);
  assert.equal(BoxPool.rate(null),null);
  for(const invalid of [{id:'__proto__'},{level:0},{level:101},{ribbon:5},{effectSkill:8},{knownSlotsOnly:true}]){
    assert.equal(BoxPool.rate({...r,...invalid}),null);
  }
  const bad=BoxPool.rate({...r,regular:NaN});
  assert.equal(bad.regular,null);
  assert.ok(bad.skill);
  const first=BoxPool.rate(r);
  first.skill.best.subs[0]=999;
  first.regular.best.foods[0]=999;
  replay(r,BoxPool.rate(r));
});

test('one generic distribution serves different builds, foods and skill-only drops without sharing player fields',()=>{
  const p=run(9,60,{ingredients:[8,8,8],subSkills:[7,8,19],nature:'Hasty'});
  const q=run(9,60,{ingredients:[8,13,7],subSkills:[2,12,13],nature:'Relaxed',timesEvolved:0});
  const unrelated=run(25,30);
  const inputs=[null,p,q,unrelated];
  const original=JSON.stringify(inputs);
  const ref=BoxPool.reference(p);
  assert.strictEqual(BoxPool.reference(q),ref);
  assert.equal(BoxPool.lookup(ref,unrelated),null);
  assert.equal(BoxPool.lookup(ref,{...p,ribbon:1}),null);
  assert.equal(BoxPool.lookup(ref,{...p,level:80}),null);
  assert.deepEqual(Object.keys(ref).sort(),['bytes','columns','key','pool']);
  for(const col of Object.values(ref.columns))assert.deepEqual(Object.keys(col).sort(),['best','parts','peak']);
  const batch=BoxPool.batch(inputs);
  assert.equal(batch[0],null);
  for(const [index,r] of inputs.entries())if(r){
    assert.deepEqual(BoxPool.rate(r),batch[index]);
    replay(r,batch[index]);
  }
  // A transfer through structured clone preserves every PR, peak and tie.
  const cloned=BoxPool.lookup(structuredClone(ref),q);
  assert.deepEqual(structuredClone(cloned),structuredClone(batch[2]));
  assert.equal(JSON.stringify(inputs),original);
});

test('only public population dimensions affect reference identity',()=>{
  const first=run(151,70,{subSkills:[8],ingredients:[3]},{knownSlotsOnly:true,mewSkill:2});
  const also=run(151,70,{subSkills:[2],ingredients:[6]},{knownSlotsOnly:true,mewSkill:2});
  assert.equal(BoxPool.key(first),BoxPool.key(also));
  const ref=BoxPool.reference(first);
  assert.deepEqual(BoxPool.lookup(ref,also),BoxPool.batch([also])[0]);
  for(const change of [{effectSkill:5},{activeSubSkills:2},{activeFoodSlots:2},{ribbon:3}]){
    assert.notEqual(BoxPool.key({...first,...change}),ref.key);
    assert.equal(BoxPool.lookup(ref,{...first,...change}),null);
  }
  // Larger mythicals must not allocate a gigabyte of score arrays.
  const full=run(491,80);
  assert.equal(BoxPool.reference(full),null);
});

test('the private preview worker never opens a database, even with an available IndexedDB',async()=>{
  let dbReads=0;
  const messages=[];
  const scope={URLSearchParams,location:{search:'?v=unit&memory=1'},postMessage:r=>messages.push(r)};
  Object.defineProperty(scope,'indexedDB',{get(){dbReads++;throw Error('unexpected database access')}});
  scope.self=scope;
  const context=vm.createContext(scope);
  scope.importScripts=(...files)=>{
    for(const file of files)vm.runInContext(fs.readFileSync(require.resolve('../'+file.split('?')[0]),'utf8'),context);
  };
  vm.runInContext(fs.readFileSync(require.resolve('../box-pool-worker.js'),'utf8'),context);
  const p=run(25,30),q=run(25,30,{ingredients:[5,5]});
  await scope.onmessage({data:p});
  await scope.onmessage({data:q});
  assert.equal(dbReads,0);
  assert.equal(JSON.stringify(messages),JSON.stringify(BoxPool.batch([p,q])));
});

test('seeded edits match full bulk counts across direct foods, skill-only drops, and mythical slot mixes',()=>{
  let seed=9123;
  const pick=list=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return list[Math.floor(seed/4294967296*list.length)];
  };
  const tests=[];
  for(const [id,lv] of [[9,10],[198,10],[25,60],[9,60],[198,60],[151,60],[491,70]]){
    const myth=id===151||id===491;
    const options=Production.options(id);
    for(let i=0;i<5;i++){
      const free=subIds.slice(),subSkills=[];
      while(subSkills.length<(myth?1:5)){
        const skill=pick(free);
        free.splice(free.indexOf(skill),1);
        subSkills.push(skill);
      }
      const r=run(id,lv,{nature:pick(names),subSkills,ingredients:options.map(pick),mint:i===0},
        {knownSlotsOnly:myth,mewSkill:id===151?10:undefined});
      if(lv===10&&i===0)exhaustive(r);
      tests.push(r);
    }
  }
  const bulk=BoxPool.batch(tests);
  for(const [i,r] of tests.entries()){
    const indexed=BoxPool.lookup(BoxPool.reference(r),r);
    assert.deepEqual(indexed,bulk[i]);
    replay(r,indexed);
  }
});
