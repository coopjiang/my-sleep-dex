// Synthetic builds only. Exercise the planner without pairing, storage or network.
const {test} = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
for (const file of ['dex','production','img/box-art','rating-plan']) require('../'+file+'.js');
const {plan,maxPast} = RatingPlan;
const build = (id,fields={}) => ({
  ...Production.defaults(id),id,nature:'Modest',level:12,skillLevel:1,
  subSkills:[1,6,12,14,2],timesEvolved:0,...fields
});

test('every eligible form leads to a final of the same specialty at the correct depth',()=>{
  for (const [id,name] of DEX) {
    const p=build(id), before=structuredClone(p);
    const {status,reason,jobs}=plan(p);
    assert.deepEqual(p,before);
    if (['151','491'].includes(id)) {
      assert.deepEqual([status,reason,jobs],['excluded','all',[]]);
      continue;
    }
    if (['133','79'].includes(id)) {
      assert.deepEqual([status,reason,jobs],['deferred','branch',[]]);
      continue;
    }
    assert.equal(status,'ready',name);
    const last=jobs.at(-1);
    assert.equal(Production.specialty(last.id),Production.specialty(id),name);
    assert.equal(Production.profile(last.id).evolutionsLeft,0,name);
    assert.equal(last.additionalEvolutions,Production.profile(id).evolutionsLeft,name);
    assert.equal(last.timesEvolved,last.additionalEvolutions,name);
    assert.equal(maxPast(last.id),maxPast(id)+last.additionalEvolutions,name);
    assert.equal(new Set(jobs.map(j=>[j.id,j.metric,j.fav].join('/'))).size,jobs.length,name);
    for (const job of jobs) {
      assert.equal(job.mainSkillMode,job.phase==='P2' ? 'natural' : 'max');
      if (job.phase!=='P2') assert.equal(job.targetFood,null);
    }
  }
});

test('P0 targets both Berry conditions for the current and final forms only once',()=>{
  const {jobs}=plan(build('258'));
  assert.deepEqual(jobs.map(j=>[j.phase,j.id,j.fav,j.timesEvolved]),[
    ['P0','258',false,0],['P0','258',true,0],['P0','260',false,2],['P0','260',true,2]
  ]);
  assert.ok(jobs.every(j=>j.metric==='total' && j.levels.join()==='50,70'));
  assert.notEqual(Production.defaults('258').berry,Production.defaults('260').berry);
  assert.equal(plan(build('260')).jobs.length,2);
  assert.equal(plan(build('9001-A2')).jobs.length,2);
  assert.equal(maxPast('9001-A2'),0);
  assert.equal(maxPast('25'),1);
  assert.equal(maxPast('26'),2);
});

test('branches use exact form IDs, including regional, event and size variants',()=>{
  for (const [id,final] of [
    ['280','282'],['281','282'],['475','475'],['196','196'],['199','199'],
    ['9005','9005'],['9005-A2','9005-A2'],['9004','9004'],['9009','9009'],
    ['7006','7007'],['7045','7046'],['7054','980'],['710-A2','711-A2'],
    ['710-A3','711-A3'],['710-A4','711-A4'],['81','462'],['440','242']
  ]) assert.equal(plan(build(id)).jobs.at(-1).id,final,id);
  for (const id of ['196','199','8001','849']) assert.equal(maxPast(id),1);
  assert.equal(maxPast('475'),2);
});

test('Toxel follows its original Nature even with a Mint',()=>{
  for (const [nature,final] of [['Hardy','849'],['Naughty','849'],['Serious','8001'],['Bold','8001']]) {
    for (const mint of [true,false]) assert.equal(plan(build('848',{nature,mint})).jobs[0].id,final);
  }
  assert.deepEqual(plan(build('848',{nature:'Unknown'})),{status:'incomplete',reason:'nature',jobs:[]});
});

test('P1 and Total Strength eligibility use the final skill without adding extra levels',()=>{
  const phases=id=>plan(build(id)).jobs.map(j=>j.phase);
  for (const id of ['254','381','778','488','150','196','55','447']) {
    assert.deepEqual(phases(id),['P1','P3','P4'],id);
  }
  for (const id of ['243','59','380']) assert.deepEqual(phases(id),['P1','P3'],id);
  for (const id of ['282','134','702']) assert.deepEqual(phases(id),['P1'],id);
  assert.deepEqual(plan(build('447')).jobs.map(j=>[j.id,j.metric,j.levels,j.fav]),[
    ['448','skill',[50,70],false],['448','total',[50,70],false],['448','total',[50,70],true]
  ]);
});

test('P3 and P4 include Berry Finding S only at unlocked levels and deduplicate overlaps',()=>{
  const targets=(id,slot)=>{
    const p=build(id);
    p.subSkills[slot]=8;
    return plan(p).jobs.slice(1).map(j=>[j.phase,j.levels]);
  };
  assert.deepEqual(targets('280',2),[['P3',[50,70]],['P4',[50,70]]]);
  assert.deepEqual(targets('280',3),[['P3',[70]],['P4',[70]]]);
  assert.deepEqual(targets('280',4),[]);
  assert.deepEqual(targets('59',3),[['P3',[50,70]],['P4',[70]]]);
  assert.deepEqual(targets('55',0),[['P3',[50,70]],['P4',[50,70]]]);
});

test('P2 uses the first two slots only, including ABA, with natural skill level',()=>{
  for (const [ingredients,metric,targetFood] of [
    [[9,9,9],'ingA',9],[[9,9,4],'ingA',9],[[9,12,9],'ingB',12],[[9,12,4],'ingB',12]
  ]) {
    assert.deepEqual(plan(build('1',{ingredients})).jobs,[
      {phase:'P2',id:'3',metric,targetFood,levels:[50,60],fav:false,
        mainSkillMode:'natural',additionalEvolutions:2,timesEvolved:2}
    ]);
  }
});

test('missing evolution history stays unknown for every target and never follows skill level',()=>{
  for (const timesEvolved of [undefined,null,2,-1,0.5,'1']) {
    const result=plan(build('25',{timesEvolved,skillLevel:7}));
    assert.equal(result.status,'incomplete');
    assert.equal(result.reason,'evolutions');
    assert.deepEqual(result.jobs.map(j=>j.timesEvolved),[null,null,null,null]);
  }
  assert.deepEqual(plan(build('25',{timesEvolved:1})).jobs.map(j=>j.timesEvolved),[1,1,2,2]);
  assert.equal(plan(build('172',{timesEvolved:undefined})).status,'ready');
  assert.equal(plan(build('26',{timesEvolved:undefined})).status,'incomplete');
});

test('incomplete inputs are flagged without filling in data or inventing measurements',()=>{
  assert.equal(maxPast('unknown'),null);
  assert.equal(plan({id:'unknown'}).reason,'species');
  for (const [fields,reason] of [
    [{nature:'Unknown',mint:true},'nature'],[{subSkills:[1,2]},'skills'],
    [{subSkills:[1,2,3,4,4]},'skills'],[{subSkills:[1,2,3,4,17]},'skills'],
    [{ingredients:[9,9]},'ingredients'],[{ingredients:[9,12,20]},'ingredients']
  ]) {
    const result=plan(build('1',fields));
    assert.equal(result.status,'incomplete');
    assert.equal(result.reason,reason);
    assert.ok(result.jobs.every(j=>!('pr' in j) && !('value' in j)));
  }
});

test('direct evolution follows each family one step at a time, independently of the comparison route',()=>{
 const {adjacent,sameFamily}=RatingPlan;
 for(const [id] of DEX){
   for(const child of adjacent(build(id)).next){
     assert.equal(adjacent(build(child)).previous,id);
     assert.equal(maxPast(child),maxPast(id)+1);
     assert.ok(sameFamily(id,child));
     assert.deepEqual(Production.profile(child).slots,Production.profile(id).slots);
   }
 }
 assert.deepEqual(adjacent(build('246')).next,['247']);
 assert.deepEqual(adjacent(build('247')),{previous:'246',next:['248']});
 assert.deepEqual(adjacent(build('281')).next,['282','475']);
 assert.deepEqual(adjacent(build('79')).next,['80','199']);
 assert.equal(adjacent(build('133')).next.length,8);
 assert.equal(RatingPlan.finalId(build('133')),null);
 assert.deepEqual(adjacent(build('848',{nature:'Unknown'})).next,[]);
 assert.deepEqual(adjacent(build('848',{nature:'Hardy',mint:true})).next,['849']);
 assert.deepEqual(adjacent(build('848',{nature:'Modest'})).next,['8001']);
 assert.equal(sameFamily('711-A2','710-A4'),false);
 assert.equal(sameFamily('37','7007'),false);
});
