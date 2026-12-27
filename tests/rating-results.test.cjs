// Synthetic inputs and observations only. Never connect to a rating or sync service.
const {test} = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
for (const file of ['production','img/box-art','yields','rating-plan','rating-results']) require('../'+file+'.js');
const {accept,identity,missing,sanitize} = RatingResults;
const build = (id='25',fields={}) => ({
  id,...Production.defaults(id),level:20,nature:'Quiet',ribbon:0,shiny:false,mint:false,
  skillLevel:2,subSkills:[2,5,12,8,14],timesEvolved:0,...fields
});
const observations = (job,skillLevel=6) => job.levels.map(level=>({
  level,pr:60,value:4.5,rank:'20.1 K',pool:'1.2 M',peak:7.5,bestNature:'Careful',
  bestSkills:['Helping Bonus','Berry Finding S','Helping Speed M','Skill Trigger S'].slice(0,level===70?4:3),
  bestFoods:Production.options(job.id).slice(0,level===50?2:3).map(slot=>YIELDS[slot[0]-1].name),
  bestSkillLevel:6,skillLevel,equivalent:4.5,measuredAt:'2026-01-02T03:04:05.000Z'
}));
const reverseKeys = o => Object.fromEntries(Object.entries(o).reverse());

test('whole groups persist in canonical plan and level order without mutating the helper',()=>{
  const p=build(), jobs=missing(p);
  const rows=observations(jobs[3]).reverse();
  const original=structuredClone({p,jobs,rows});
  const saved=accept(p,reverseKeys(jobs[3]),rows.map(reverseKeys));
  assert.deepEqual({p,jobs,rows},original);
  assert.deepEqual(saved,{build:identity(p),groups:[{job:jobs[3],rows:observations(jobs[3])}]});
  p.ratings=saved;
  assert.deepEqual(missing(p),jobs.slice(0,3));
  for (const job of jobs.slice(0,3).reverse()) p.ratings=accept(p,job,observations(job));
  assert.equal(saved.groups.length,1);
  assert.deepEqual(missing(p),[]);
  assert.deepEqual(p.ratings.groups.map(g=>g.job),jobs);
  const json=JSON.stringify(p.ratings);
  assert.equal(JSON.stringify(sanitize(p,JSON.parse(json))),json);
  const clean=sanitize(p,p.ratings);
  clean.groups[0].rows[0].bestFoods.length=0;
  clean.groups[0].job.levels.length=0;
  assert.equal(JSON.stringify(p.ratings),json);
});

test('identity binds the original build, never a score, statistic or EXP counter',()=>{
  const p=build(), jobs=missing(p), before=identity(p);
  p.ratings=accept(p,jobs[0],observations(jobs[0]));
  assert.equal(identity({...p,stats:{strength:15},exp:12}),before);
  assert.equal(identity(reverseKeys(p)),before);
  assert.equal(identity(build('1',{timesEvolved:undefined})),identity(build('1')));
  for (const patch of [{id:'26'},{nature:'Bold'},{level:21},{mint:true},{shiny:true},{ribbon:1},
    {type:5},{berry:5},{mainSkill:2},{skillLevel:3},{timesEvolved:1},{mainSeeds:1},{subSeeds:2},
    {ingredients:[5,5,5]},{subSkills:[5,2,12,8,14]}]) {
    const other={...p,...patch};
    assert.notEqual(identity(other),before);
    assert.throws(()=>sanitize(other,p.ratings),/invalid/);
    assert.throws(()=>accept(other,jobs[1],observations(jobs[1])),/invalid/);
    assert.deepEqual(missing(other),RatingPlan.plan(other).jobs);
  }
});

test('only planned jobs and their exact levels can be recorded once',()=>{
  const p=build('280'), [skill,regular,favorite]=missing(p);
  assert.deepEqual(favorite.levels,[70]);
  const rows=observations(skill), saved=accept(p,skill,rows);
  for (const job of [null,{}, {...skill,phase:'P0'},{...skill,id:'475'},{...skill,levels:[70]},
    {...skill,metric:'total'},{...skill,fav:true},{...skill,mainSkillMode:'natural'},
    {...skill,targetFood:2},{...skill,timesEvolved:0},{...skill,additionalEvolutions:1},
    {...skill,extra:true}]) assert.throws(()=>accept(p,job,rows),/invalid/);
  for (const malformed of [null,[],rows.slice(1),[rows[0],rows[0]],new Array(2),[rows[0],null],
    [rows[0],{...rows[1],level:60}],[...rows,rows[1]]]) {
    assert.throws(()=>accept(p,skill,malformed),/invalid/);
  }
  assert.throws(()=>accept(p,favorite,rows),/invalid/);
  p.ratings=saved;
  assert.throws(()=>accept(p,skill,rows),/invalid/);
  p.ratings=accept(p,favorite,observations(favorite));
  assert.deepEqual(missing(p),[regular]);
});

test('rejects incomplete, deferred, excluded and malformed records',()=>{
  const p=build(), [job]=missing(p), rows=observations(job), saved=accept(p,job,rows);
  for (const helper of [build('133'),build('151'),build('25',{timesEvolved:undefined}),
      build('25',{nature:'Unknown'}),build('25',{subSkills:[1]})]) {
    assert.throws(()=>accept(helper,job,rows),/invalid/);
  }
  const [entry]=saved.groups;
  for (const record of [undefined,null,{}, {...saved,extra:1},{...saved,build:'stale'},
    {...saved,groups:[]},{...saved,groups:[entry,entry]},{...saved,groups:[{...entry,extra:'field'}]},
    {...saved,groups:[{...entry,rows:[]}]}]) {
    assert.throws(()=>sanitize(p,record),/invalid/);
    assert.deepEqual(missing({...p,ratings:record}),missing(p));
  }
});

test('validates observed values, unit-bearing rank and pool, UTC timestamp and peak build',()=>{
  const p=build(), [job]=missing(p);
  const record=patch=>{
    const rows=observations(job);
    rows[0]={...rows[0],...patch};
    return accept(p,job,rows).groups[0].rows[0];
  };
  assert.equal(record({pr:0,rank:'1,234',pool:'1.3 K'}).pr,0);
  assert.equal(record({pr:100,measuredAt:'2026-03-04T01:02:03Z'}).measuredAt,'2026-03-04T01:02:03.000Z');
  for (const patch of [
    {extra:'unexpected'},{pr:null},{pr:-1},{pr:101},{pr:42.2},{value:Infinity},{value:-1,equivalent:-1},
    {equivalent:4.4},{peak:4.4},{peak:NaN},{rank:'0'},{rank:'1.3 M'},{rank:'3,21'},{pool:'-1'},
    {rank:'<img>'},{pool:'500/day'},{skillLevel:0},{bestSkillLevel:1.5},{bestNature:'Unknown'},
    {bestSkills:['Helping Bonus','Helping Bonus','Helping Speed M']},{bestSkills:['a','b','c']},
    {bestFoods:['Honey','Honey']},{bestFoods:['Fancy Apple']},{bestFoods:['Fancy Apple','bad']},
    {measuredAt:'2026-02-30T01:02:03Z'},{measuredAt:'yesterday'},{measuredAt:undefined}
  ]) assert.throws(()=>record(patch),/invalid/);
});

test('MAX is consistent per form across groups, natural levels and peak levels remain distinct',()=>{
  const p=build(), [base,fav,final]=missing(p);
  const mixed=observations(base);
  mixed[1].skillLevel++;
  assert.throws(()=>accept(p,base,mixed),/invalid/);
  p.ratings=accept(p,base,observations(base));
  assert.throws(()=>accept(p,fav,observations(fav,7)),/invalid/);
  assert.doesNotThrow(()=>accept(p,final,observations(final,7)));
  const q=build('1'), [food]=missing(q), rows=observations(food,3);
  assert.equal(food.metric,'ingB');
  assert.throws(()=>accept(q,{...food,targetFood:q.ingredients[0]},rows),/invalid/);
  q.ratings=accept(q,food,rows);
  assert.deepEqual(q.ratings.groups[0].rows,rows);
  assert.deepEqual(missing(q),[]);
});
