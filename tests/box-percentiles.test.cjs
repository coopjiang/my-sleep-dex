// Only synthetic profiles, real pools and an in-memory stand-in for IndexedDB.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const {setImmediate:tick,setTimeout:wait}=require('node:timers/promises');
function fixture(){
  const work=[],disk=new Map(),writes=[];
  const ctx=vm.createContext({document:{},setTimeout,clearTimeout,queueMicrotask});
  ctx.window=ctx;
  for(const name of ['production','rating-plan','dex-mew','dex-skill-output','box-output-data',
    'box-output','box-ranks','box-pool','box-percentiles']){
    vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),ctx);
  }
  ctx.BoxRatingCache={
    async put(run,id,scores){writes.push(id);disk.set(id,structuredClone(scores))},
    async load(run,id){return disk.get(id)}
  };
  ctx.Worker=class {
    postMessage(run){work.push({worker:this,run})}
    terminate(){this.stopped=true}
  };
  const p={...ctx.Production.defaults('25'),id:'25',level:12,nature:'Adamant',
    subSkills:[7,8,9,12,2],skillLevel:1,ribbon:2};
  const pr=ctx.BoxPercentiles,active=pr.runs([p]);
  const sample=[...active.values()].filter(r=>r.level===10||r.level===12);
  const rows=new Map(ctx.BoxPool.batch(sample).map((scores,i)=>[pr.identity(sample[i]),scores]));
  return {ctx,pr,p,active,sample,rows,disk,writes,work};
}

test('only deduplicated current scenarios enter sync, including Mew and retained ribbons',async()=>{
  const {ctx,pr,p,active,rows,work}=fixture();
  assert.equal(active.size,8*3);
  const twin={...p,registeredOn:'2025-04-05',shiny:true,ratingKey:'skill'};
  assert.deepEqual([...active.keys()],[...pr.runs([p,twin]).keys()]);
  const mew={...p,...ctx.Production.defaults('151'),id:'151',subSkills:[]};
  assert.equal(pr.runs([mew]).size,8*ctx.BoxRanks.variants.length);
  const current=new Map([...active].filter(([,run])=>run.id==='25'));
  assert.equal(pr.restore(current,rows).size,2);
  assert.equal((await pr.collect(current)).size,2);
  assert.equal((await pr.collect(pr.runs([]))).size,0);
  assert.equal(work.length,0);
});

test('restore resolves held reads, renders once, persists once and never triggers an upload',async()=>{
  const {pr,active,sample,rows,work,writes}=fixture();
  let renders=0;
  const computed=[];
  pr.subscribe(()=>renders++);
  pr.onComputed(id=>computed.push(id));
  const release=pr.hold();
  for(const run of sample)assert.equal(pr.get(run),undefined);
  const read=pr.ensure({...sample[0]});
  await tick();
  assert.equal(work.length,0);
  const matched=pr.restore(active,rows);
  assert.equal(matched.size,rows.size);
  assert.equal(pr.pending,0);
  assert.equal((await read).skill.source,'model');
  release();
  assert.equal(pr.restore(active,rows).size,rows.size);
  await wait(10);
  assert.equal(renders,1);
  assert.equal(writes.length,rows.size);
  assert.deepEqual(computed,[]);
  assert.equal(work.length,0);
  pr.clear();
  assert.deepEqual([...(await pr.collect(active)).keys()].sort(),[...rows.keys()].sort());
});

test('scores from another engine must match all dimensions and every full precision output',()=>{
  const {pr,active,sample,rows}=fixture(),run=sample[0],id=pr.identity(run);
  const scores=structuredClone(rows.get(id));
  const cross={...run,skill:run.skill*(1+Number.EPSILON)};
  scores.skill.value=cross.skill;
  assert.notEqual(pr.identity(cross),id);
  const remote=new Map([[pr.identity(cross),scores],['not-a-key',scores]]);
  assert.ok(pr.restore(active,remote).has(id));
  assert.equal(pr.peek(run).skill.value,run.skill);
  for(const bad of [{...cross,ribbon:1},{...cross,skill:run.skill*(1+1e-13)},
      {...cross,ingredients:{...run.ingredients,19:0}}]){
    assert.equal(pr.restore(active,new Map([[pr.identity(bad),scores]])).size,0);
  }
  remote.set(pr.identity({...run,skill:run.skill*(1-Number.EPSILON)}),scores);
  assert.equal(pr.restore(active,remote).size,0);
});

test('invalid ranks, mismatched yields and malformed builds never hydrate or leave the cache',async()=>{
  const {pr,active,sample,rows,disk,writes}=fixture(),id=pr.identity(sample[0]);
  for(const patch of [{rank:0},{pr:101},{pool:1.5},{peak:Infinity},{value:1},
    ...[{nature:'<img>'},{subs:[16]},{foods:[99]},{skillLevel:999}].map(change=>({
      best:{...rows.get(id).regular.best,...change}
    }))]){
    const bad=structuredClone(rows.get(id));
    Object.assign(bad.regular,patch);
    disk.set(id,bad);
    assert.equal(pr.restore(active,disk).size,0);
    assert.equal((await pr.collect(active)).size,0);
  }
  assert.equal(writes.length,0);
  assert.equal(pr.peek(sample[0]),undefined);
});

test('holds allow disk reads, survive clear, and emit only successful worker completions',async()=>{
  const {pr,active,sample,rows,disk,work}=fixture(),computed=[];
  const first=pr.hold(),second=pr.hold(),off=pr.onComputed(id=>computed.push(id));
  const [a,b,c,d]=sample;
  const cancelled=pr.ensure(a);
  pr.clear();
  assert.equal(await cancelled,null);
  disk.set(pr.identity(a),rows.get(pr.identity(a)));
  assert.ok(await pr.ensure(a));
  const pending=pr.ensure(b);
  await tick();
  first();first();
  assert.equal(work.length,0);
  second();
  assert.equal(work.length,1);
  work[0].worker.onmessage({data:rows.get(pr.identity(b))});
  assert.ok(await pending);
  const missed=pr.ensure(c);
  await tick();
  work[1].worker.onmessage({data:null});
  assert.equal(await missed,null);
  const hydrated=pr.ensure(d);
  await tick();
  const {worker}=work[2];
  pr.restore(active,rows);
  assert.equal(worker.stopped,true);
  assert.ok(await hydrated);
  worker.onmessage({data:rows.get(pr.identity(d))});
  assert.deepEqual(computed,[pr.identity(b)]);
  off();
});

test('bulk cache reads have bounded concurrency, ignore storage failures and stop on clear',async()=>{
  const {pr,ctx,active,rows,work}=fixture();
  let count=0,peak=0,calls=0;
  ctx.BoxRatingCache.load=async(run,id)=>{
    calls++;
    peak=Math.max(peak,++count);
    await tick();
    count--;
    if(!rows.has(id))throw Error('unavailable');
    return rows.get(id);
  };
  assert.equal((await pr.collect(active)).size,rows.size);
  assert.ok(peak<=8);
  calls=0;
  const aborted=pr.collect(active);
  pr.clear();
  assert.equal((await aborted).size,0);
  assert.ok(calls<active.size);
  assert.equal(work.length,0);
});
