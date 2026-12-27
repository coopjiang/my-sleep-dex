// Synthetic helpers plus public Dex peaks only. No Box, storage, DOM or network.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context=vm.createContext({});
context.window=context;
for(const file of ['production','box-output-data','box-output','dex-peak-data']){
  vm.runInContext(fs.readFileSync(require.resolve('../'+file+'.js'),'utf8'),context);
}
const {calculate}=context.BoxOutput;
const {levels,byId}=context.DEX_PEAKS;
const build=(id,fields={})=>({
  ...context.Production.defaults(id),id:String(id),nature:'Adamant',level:18,
  subSkills:[2,8,7,15,12],skillLevel:1,ribbon:0,mint:false,...fields
});
function near(actual,expected,label=''){
  // Math.pow can vary by a few ulps across JS engines.
  assert.ok(Math.abs(actual-expected)<1e-9,label+' '+actual+' vs '+expected);
}

test('replay all 3,900 species peaks with exact selected slots and target skills',()=>{
  let count=0;
  assert.equal(Object.keys(byId).length,260);
  for(const [id,{builds,results}] of Object.entries(byId)){
    for(const [key,entries] of Object.entries(results)){
      entries.forEach((row,i)=>{
        const b=builds[row.build], p={id,nature:b.nature,ingredients:b.foods,subSkills:b.subs};
        const result=calculate(p,id,levels[i]);
        const label=[id,levels[i],key].join('/');
        assert.ok(result,label);
        near(result[key],row.value,label);
        if(key==='ingA'||key==='ingB'){
          assert.equal(result.naturalSkillLevel,row.skillLevel,label);
          assert.equal(result[key==='ingA'?'foodA':'foodB'],row.food,label);
          assert.equal(result.ingredients[row.food],result[key]);
        }else assert.equal(result.skillLevel,row.skillLevel,label);
        assert.equal(result.food,Object.values(result.ingredients).reduce((n,v)=>n+v,0));
        assert.equal('pr' in result,false);
        assert.equal('rank' in result,false);
        count++;
      });
    }
  }
  assert.equal(count,3900);
});

test('level gates on development and current levels preserve slot order',()=>{
  const p=build(25,{ingredients:[5,11,3]});
  for(const level of [1,9,10,18,24,25,29,30,49,50,59,60,69,70,79,80,100]){
    const r=calculate(p,'25',level);
    assert.equal(r.activeFoodSlots,level<30?1:level<60?2:3);
    assert.equal(r.activeSubSkills,[10,25,50,70,80].filter(lv=>lv<=level).length);
    assert.equal(r.ingA,r.ingredients[5]);
    assert.equal(r.ingB,r.ingredients[11]||0);
    assert.equal(r.ingB===0,level<30);
    assert.equal(3 in r.ingredients,level>=60);
    assert.ok(r.favorite>r.regular);
    near(r.favorite-r.regular,r.berry);
  }
  const q={...p,subSkills:[8,2,7,15,12]};
  assert.equal(calculate(p,'25',9).regular,calculate(q,'25',9).regular);
  assert.notEqual(calculate(p,'25',10).regular,calculate(q,'25',10).regular);
  assert.equal(calculate(p,'25',25).regular,calculate(q,'25',25).regular);
  assert.ok(calculate({...p,ingredients:[5],subSkills:[]},'25',9));
  assert.equal(calculate({...p,subSkills:[]},'25',10),null);
});

test('empty subskill slots do not advance later unlocks or retain cleared bonuses',()=>{
  const empty=build(25,{subSkills:Array(5).fill(null)});
  const p={...empty,subSkills:[null,null,8,null,7]};
  const output=(p,level)=>calculate(p,'25',level);
  for(const level of [10,25,49])assert.deepEqual(output(p,level),output(empty,level));
  for(const level of [50,70,79,80]){
    const withSkills=output(p,level), cleared=output(empty,level);
    assert.equal(withSkills.activeSubSkills,cleared.activeSubSkills);
    assert.ok(withSkills.berryCount>cleared.berryCount);
    assert.equal(withSkills.frequency<cleared.frequency,level>=80);
    const estimate=q=>context.Production.estimate(q,level);
    assert.equal(estimate(p).helps>estimate(empty).helps,level>=80);
  }
  const bonuses={...empty,subSkills:[11,null,18,19,null]};
  for(const [level,bonus,carry] of [[9,0,0],[10,1,0],[49,1,0],[50,3,0],[70,3,18]]){
    const before=output(bonuses,level),after=output(empty,level);
    assert.equal(before.naturalSkillLevel-after.naturalSkillLevel,bonus);
    assert.equal(before.carry-after.carry,carry);
    assert.equal(context.Production.skillLevelBonus(bonuses,level),bonus);
    assert.equal(context.Production.skillLevelBonus(empty,level),0);
  }
  for(const subSkills of [[null,8,8],[null,0,null],[null,undefined,8],[null,null]]){
    assert.equal(output({...empty,subSkills},50),null);
  }
});

test('actual evolution history changes carry limit and natural skill growth',()=>{
  const p=build(25,{timesEvolved:0,ingredients:[5,11,3]});
  const before=structuredClone(p);
  const one=calculate(p,'26',70),two=calculate(p,'26',70,{timesEvolved:2});
  assert.deepEqual(p,before);
  assert.deepEqual([one.timesEvolved,one.carry,one.naturalSkillLevel],[1,26,2]);
  assert.deepEqual([two.timesEvolved,two.carry,two.naturalSkillLevel],[2,31,3]);
  assert.equal(one.skillLevel,7);
  assert.equal(two.skillLevel,7);
  near(one.regular,79511.5136890985);
  assert.notEqual(one.regular,two.regular);
  assert.equal(calculate(build(25),'26',70).timesEvolved,2);
  assert.equal(calculate(build(25),'26',70,{timesEvolved:0}).timesEvolved,0);
  assert.equal(calculate(build(25),'26',70,{timesEvolved:3}),null);
});

test('ribbon carry and frequency, Mint and verified nature overrides',()=>{
  const p=build(25,{ribbon:4});
  const r=calculate(p,'25',50);
  assert.equal(r.carry,17+5+8);
  assert.ok(r.frequency<calculate({...p,ribbon:0},'25',50).frequency);
  assert.equal(calculate(p,'26',50).frequency,calculate({...p,ribbon:0},'26',50).frequency);
  const unselected={...p,nature:'Unknown'};
  assert.equal(calculate(unselected,'25',50),null);
  assert.equal(calculate(unselected,'25',50,{nature:p.nature}).regular,r.regular);
  const neutral=calculate(p,'25',50,{nature:'Hardy'}).regular;
  assert.equal(calculate({...p,mint:true},'25',50).regular,neutral);
  assert.equal(calculate({...unselected,mint:true},'25',50).regular,neutral);
  assert.notEqual(neutral,r.regular);
});

test('do not mix forms, affinities, costumes or evolution branches',()=>{
  assert.ok(calculate(build('710-A2'),'711-A2',50));
  assert.equal(calculate(build('710-A2'),'711-A4',50),null);
  assert.equal(calculate(build(9001),'26',50),null);
  assert.equal(calculate(build(26),'25',50),null);
  assert.equal(calculate(build(25),'3',50),null);
  for(const [nature,id] of [['Hardy','849'],['Gentle','8001']]){
    const p=build(848,{nature,mint:true});
    assert.ok(calculate(p,id,60));
    assert.equal(calculate(p,id==='849'?'8001':'849',60),null);
  }
});

test('ingredient yields use natural level and sum all occurrences of a food',()=>{
  const p=build(9,{ingredients:[8,8,8],subSkills:[11,18,1,14,15],timesEvolved:1});
  const base=calculate(p,'9',60),up=calculate({...p,skillLevel:7,mainSeeds:5},'9',60);
  assert.equal(base.naturalSkillLevel,5);
  assert.equal(base.skillLevel,7);
  assert.deepEqual(base,up);
  assert.equal(Object.keys(base.ingredients).length,19);
  near(base.ingB,17*base.skill/19);
  near(base.food,base.ingA+18*base.ingB);
  const pikachu=calculate(build(25,{ingredients:[5,5,11]}),'25',60);
  // Apple gives 1 + 2, ginger gives 3.
  near(pikachu.ingA,pikachu.ingB);
  near(pikachu.food,pikachu.ingA+pikachu.ingB);
});

test('Versatile retains its own cap while each selected effect has its own chance and cap',()=>{
  const p=build(151);
  const plain=calculate(p,'151',70);
  assert.equal(plain.effectSkill,2);
  near(plain.regular-plain.berry-plain.foodStrength,6858*plain.skill);
  for(const [id,cap] of [[5,7],[2,7],[6,8],[10,7],[7,6],[4,6],[8,6],[13,6],[11,7],[9,7],[1001,7],[20,6]]){
    const r=calculate(p,'151',70,{mewSkill:id});
    assert.deepEqual([r.mainSkill,r.effectSkill,r.skillLevel,r.effectSkillLevel],[1004,id,8,cap]);
    assert.ok(r.regular>0&&r.favorite>r.regular&&r.skill>0&&r.food>0);
    if(id===10)assert.equal(Object.keys(r.ingredients).length,19);
    if(id===5)assert.ok(r.skill>plain.skill);
    if(id===20)assert.ok(r.skill<plain.skill);
  }
  assert.equal(calculate(p,'151',70,{mewSkill:21}),null);
});

test('explicit known-slots scenario limited to All forms, no padding or fabricated yields',()=>{
  const options={knownSlotsOnly:true};
  for(const [id,k] of [['151',3],['491',7]]){
    const p=build(id,{ingredients:[k,k],subSkills:[]});
    assert.equal(calculate(p,id,70),null);
    const r=calculate(p,id,70,options);
    assert.equal(r.knownSlotsOnly,true);
    assert.equal(r.activeSubSkills,0);
    assert.equal(r.activeFoodSlots,2);
    assert.equal(r.ingA,r.food);
    assert.equal(r.ingB,0);
    assert.deepEqual(Object.keys(r.ingredients),[String(k)]);
    assert.equal(calculate({...p,ingredients:[]},id,70,options),null);
    const short=calculate({...p,subSkills:[8,7]},id,10,options);
    assert.equal(short.activeSubSkills,1);
    assert.equal(short.activeFoodSlots,1);
  }
  assert.equal(calculate(build(25,{ingredients:[5],subSkills:[]}),'25',70,options),null);
});

test('unverified or invalid inputs return no output',()=>{
  const p=build(25);
  for(const k of [-1,0,10.5,101,Infinity,NaN])assert.equal(calculate(p,'25',k),null);
  for(const x of [null,{}, {nature:'Unselected'}, {ribbon:5},{subSkills:[1,1,2,4]},
    {subSkills:[1,2,3,16]}, {ingredients:[5,11,999]}, {ingredients:[5,5]}]){
    assert.equal(calculate(x===null||!Object.keys(x).length?x:{...p,...x},'25',70),null);
  }
  assert.equal(calculate(p,'__proto__',70),null);
});
