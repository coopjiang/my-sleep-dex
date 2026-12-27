// Public species and synthetic builds only. No storage, account or website access.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const c=vm.createContext({});
c.window=c;
for(const file of ['production','rating-plan','dex-mew','dex-skill-output','box-output-data','box-output','box-ranks']){
 vm.runInContext(fs.readFileSync(require.resolve('../'+file+'.js'),'utf8'),c);
}
const {BoxRanks:ranks,DexSkillOutput,RatingPlan}=c;
const build=(id,extra={})=>({...c.Production.defaults(id),id:String(id),nature:'Adamant',level:35,
 subSkills:[2,8,7,15,12],skillLevel:1,ribbon:0,mint:false,...extra});

test('Versatile gives candy alongside each chosen effect at its own ceiling',()=>{
 const values={2:{strength:6858},4:{heal:44},5:{strength:4015},6:{shards:2875},7:{self:43},
  8:{self:18,team:72,heal:90},9:{helps:12},10:{food:24},11:{pot:31},13:{tasty:10},20:{berries:50},1001:{}};
 assert.equal(ranks.variants.length,12);
 for(const k of ranks.variants){
  const x=DexSkillOutput.calculate('151',2,8,k);
  assert.equal(x.candy,3.8);
  for(const [name,n] of Object.entries(values[k]))assert.equal(x[name],n*2);
  if(k===1001)assert.deepEqual(Object.keys(x),['candy']);
 }
 assert.deepEqual(Object.keys(DexSkillOutput.calculate('151',1,9,4)),[]);
 assert.deepEqual(Object.keys(DexSkillOutput.calculate('151',1,8,99)),[]);
 assert.equal(DexSkillOutput.calculate('151',1,2,6).shards,425);
});

test('Mew uses saved, specific or best effect without duplicating a helper',()=>{
 const p=build(151,{mainSkill:13});
 const before=JSON.stringify(p);
 ranks.prepare([p]);
 for(const lv of ['now',...ranks.levels]){
   const variants=ranks.choices(p,lv,true);
   assert.equal(variants.length,12);
   const saved=ranks.select(p,lv,false,'skill');
   assert.equal(saved.effectSkill,13);
   assert.equal(ranks.value(saved,'fx-shards'),null);
   const best=ranks.select(p,lv,false,'fx-shards','best');
   assert.equal(best.effectSkill,6);
   assert.equal(ranks.value(best,'fx-shards'),best.skill*2875);
   assert.equal(ranks.select(p,lv,true,'skill','8').effectSkill,8);
   assert.equal(ranks.select(p,lv,false,'favorite','best').favorite,Math.max(...variants.map(r=>r.favorite)));
 }
 assert.equal(JSON.stringify(p),before);
});
test('rank by daily totals, individual ingredients and effects with no cross-unit fallback',()=>{
 const p=build(25,{ingredients:[5,11,3]});
 const current=ranks.select(p,'now',false,'regular');
 assert.equal(current.level,35);
 assert.equal(ranks.value(current,'food-3'),null);
 assert.equal(ranks.value(current,'food-5'),current.ingA);
 assert.equal(ranks.value(current,'fx-shards'),null);
 assert.ok(current.regular>current.berry);
 assert.equal(ranks.value(current,'berryCount'),current.berryCount);
 assert.equal(ranks.select(p,50,true,'regular').id,'26');
 assert.ok(ranks.value(ranks.select(p,70,true,'food-3'),'food-3')>0);
 assert.equal(ranks.select(p,35,false,'regular'),current);
 p.subSkills[0]=6;
 assert.notEqual(ranks.select(p,'now',false,'regular').regular,current.regular);
});
test('ordinary Eevee and Slowpoke remain themselves. Other routes follow the rating plan',()=>{
 for(const id of [79,133]){
   const p=build(id);
   assert.equal(RatingPlan.finalId(p),null);
   assert.equal(ranks.select(p,'70',true,'regular').id,String(id));
 }
 for(const id of [280,281])assert.equal(RatingPlan.finalId(build(id)),'282');
 assert.equal(RatingPlan.finalId(build(848,{nature:'Hardy'})),'849');
 assert.equal(RatingPlan.finalId(build(848,{nature:'Timid'})),'8001');
});
test('only simulated changes of form omit ribbons, with a switch to retain them',()=>{
 const p=build(25,{ribbon:4,ingredients:[5,11,3]});
 const base=ranks.select(p,50,false,'regular');
 const after=ranks.select(p,50,true,'regular');
 const keep=ranks.select(p,50,true,'regular','saved',true);
 assert.equal(base.omitRibbon,false);
 assert.equal(after.omitRibbon,true);
 assert.equal(keep.omitRibbon,false);
 assert.equal(keep.carry-after.carry,8);
 assert.equal(p.ribbon,4);
 assert.equal(base,ranks.select(p,50,false,'regular','saved',true));
});
test('inferred history limits natural skill only, explicit history also controls carry',()=>{
 const p=build(25,{skillLevel:3,subSkills:[11,8,7,15,12],ingredients:[5,11,3]});
 const measure=()=>ranks.select(p,50,true,'food');
 const upper=measure();
 assert.equal(upper.naturalSkillLevel,4);
 assert.equal(upper.assumedEvolution,true);
 p.mainSeeds=1;
 const lower=measure();
 assert.equal(lower.naturalSkillLevel,3);
 assert.equal(lower.carry,upper.carry);
 p.timesEvolved=0;
 assert.equal(measure().assumedEvolution,false);
 assert.equal(measure().naturalSkillLevel,3);
 assert.equal(measure().carry,upper.carry-5);
});
test('known slots and neutral modifiers are labeled without rewriting input',()=>{
 const p=build(151,{subSkills:[8],ingredients:[3],nature:'Unknown'});
 const r=ranks.select(p,70,true,'ingA');
 assert.ok(r.knownSlotsOnly&&r.neutral);
 assert.equal(r.activeFoodSlots,1);
 assert.equal(r.activeSubSkills,1);
 assert.equal(p.nature,'Unknown');
 assert.equal(p.ingredients.length,1);
 assert.equal(ranks.select({...p,ingredients:[]},70,true,'ingA'),null);
});
test('ties share a place inside the current filter and reverse order keeps rank one highest',()=>{
 const rows=[{i:3,score:6},{i:1,score:4},{i:2,score:6}];
 ranks.rank(rows,false);
 assert.deepEqual(rows.map(r=>[r.i,r.rank]),[[2,1],[3,1],[1,3]]);
 ranks.rank(rows,true);
 assert.deepEqual(rows.map(r=>[r.i,r.rank]),[[1,3],[2,1],[3,1]]);
 assert.equal(ranks.rank(rows.slice(0,1),false)[0].rank,1);
});

test('Effect percentiles preserve the trigger rank and transform the peak, including nonlinear effects',()=>{
 const run=ranks.select(build(778),70,false,'fx-berries');
 const skill={pr:0,rank:99,pool:100,peak:run.skill*2,value:run.skill};
 const score=ranks.percentile(run,'fx-berries',{skill});
 assert.equal(score.pr,0);
 assert.equal(score.rank,99);
 assert.equal(score.value,run.effects.berries);
 assert.equal(score.peak,DexSkillOutput.calculate(run.id,skill.peak,run.skillLevel,run.effectSkill).berries);
 assert.notEqual(score.peak,score.value*2);
 assert.equal(ranks.percentile(run,'fx-shards',{skill}),null);
 assert.equal(ranks.percentile(run,'fx-berries',undefined),undefined);
});

test('Food selectors resolve the species food, including drops outside A and B',()=>{
 const run={foodA:1,foodB:2,ingredients:{1:15,2:8,6:3}};
 const stats={ingA:{pr:96},ingB:{pr:42},'food-6':{pr:3},food:{pr:22}};
 for(const [id,pr] of [[1,96],[2,42],[6,3]])assert.equal(ranks.percentile(run,'food-'+id,stats).pr,pr);
 assert.equal(ranks.percentile(run,'food-13',stats),null);
});
test('Mew preferences are per individual, support metric changes and preserve valid comparison caches',()=>{
 const p=build(151,{mainSkill:13}),twin={...p};
 const chosen={...p,mewChoice:6},auto={...p,mewChoice:'best'};
 const original=ranks.choices(p,70,true);
 ranks.reuse(p,chosen);
 assert.equal(ranks.choices(chosen,70,true),original);
 assert.equal(ranks.select(chosen,70,true,'regular').effectSkill,6);
 assert.equal(ranks.select(twin,70,true,'regular').effectSkill,13);
 assert.equal(ranks.select(auto,70,true,'fx-shards').effectSkill,6);
 assert.equal(ranks.select(auto,70,true,'fx-heal').effectSkill,8);
 assert.equal(ranks.select(auto,70,true,'fx-shards','saved').effectSkill,13);
 const changed={...p,nature:'Quiet'};
 ranks.reuse(p,changed);
 assert.notEqual(ranks.choices(changed,70,true),original);
 assert.equal(ranks.choices(changed,70,true)[0].nature,'Quiet');
});
