'use strict';
// Synthetic helpers only. Public RaenonX observations are assertions, never
// inputs to the lineup picker or Box comparison population.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const c=vm.createContext({BoxStore:{live:{pokemon:[]}}});
c.window=c;
for(const name of ['dex','yields','production','rating-plan','dex-mew','dex-skill-output',
  'box-output-data','box-output','box-ranks','team-energy','live-teams']){
  vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c,{filename:name+'.js'});
}
const {BoxStore:{live:box},BoxOutput,BoxRanks,Production,TeamEnergy,LiveTeams}=c;
const make=(id,fields={})=>({...Production.defaults(id),id:String(id),level:50,nature:'Hardy',
  subSkills:[null,null,null,null,null],ribbon:0,skillLevel:1,
  ingredients:Production.profile(id).slots.map(slot=>slot[0][0]),...fields});
const profile=(p,opts)=>BoxOutput.teamProfile(p,BoxRanks.select(p,'now',false,'regular'),opts);
const simulate=(...members)=>TeamEnergy.evaluate(members.map(p=>profile(typeof p==='number'?make(p):p)));
// Expected recovery counts help starts on the recipient's forecast bands.
// Credited production is fractional and uses stepped overnight timing.
function starts(giver,{energy}){
  const g=profile(typeof giver==='number'?make(giver):giver),f=g.frequency(0);
  return g.harvest(Math.ceil(55800*energy.day/f),Math.ceil(30600*energy.night/f)).procs;
}
const near=(actual,expected,tolerance=.003)=>assert.ok(Math.abs(actual-expected)<tolerance,actual+' vs '+expected);

test('RaenonX Energy Curve: Optimistic, 00:00–08:30, meals 08:00 / 12:30 / 19:00, Max off',()=>{
  // https://pks.raenonx.cc/en/energy, daily activations of an 18-Energy skill
  const readings=[
    [0,'1.8199','1.1414','1.5796'],[1,'1.9533','1.2929','1.7194'],
    [2,'2.0765','1.4791','1.8649'],[3,'2.1675','1.6211','1.9740'],
    [3.53,'2.1982','1.6974','2.0209'],[4,'2.2222','1.7709','2.0624'],
    [5,'2.2222','1.9779','2.1357'],[6,'2.2222','2.1342','2.1911']
  ];
  for(const [count,...expected] of readings){
    const e=TeamEnergy.curve(1,false,0,18*count);
    assert.deepEqual([e.day,e.night,e.multiplier].map(n=>n.toFixed(4)),expected);
  }
  assert.equal(TeamEnergy.curve(.88,false,0,0).multiplier.toFixed(4),'1.4805');
  assert.equal(TeamEnergy.curve(.88,true,1,0).multiplier.toFixed(4),'1.5895');
  assert.equal(TeamEnergy.curve(1,true,1,0).multiplier.toFixed(4),'1.6141');
});

test('RaenonX Team Analysis: reproduce the two Lv. 50 guest rows at constant max Energy',()=>{
  // https://pks.raenonx.cc/en/team/analysis, daily Details, no Nature or
  // Sub Skills, all Apples, Main Skill MAX, Times Evolved 1 and 2. Match
  // guest Raw Only and unconstrained inventory here, never in live Teams.
  const profiles=[25,282].map(id=>profile(make(id),{raw:true,infinite:true}));
  const rows=TeamEnergy.evaluate(profiles,{alwaysMax:true});
  assert.deepEqual(rows.map(r=>[r.berryCount.toFixed(2),r.food.toFixed(2),r.skill.toFixed(2),
    Math.round(r.berry),Math.round(r.regular)]),[
    ['125.06','24.48','1.52',10505,17957],['75.95','19.16','3.53',6607,8628]
  ]);
  const total=rows.reduce((n,r)=>n+r.regular,0);
  assert.equal(Math.round(total),26585);
  assert.equal(Math.round(7*total),186096);
});

test('Team Analysis: stepped sleep reproduces normal inventory and overnight overflow at Lv. 50',()=>{
  // MAX Main Skill, first ingredient in every slot, no camp or favorite.
  const rows=simulate(25,26,359,196);
  assert.deepEqual(rows.map(r=>[
    r.berryCount.toFixed(2),r.food.toFixed(2),r.skill.toFixed(2),
    Math.round(r.berry),Math.round(r.regular-r.berry-r.foodStrength)
  ]),[
    ['90.39','16.68','1.35',7593,4326],
    ['107.43','22.91','2.22',9024,7146],
    ['42.23','32.01','1.94',4392,13288],
    ['52.76','15.52','2.92',4590,20045]
  ]);
});

test('Team Analysis: daily berry + direct Main Skill Strength across eleven synthetic lineups',()=>{
  // Signed-in Optimistic mode, 8.5 hours of sleep, usual carry & pity,
  // no camp or favorites. Exclude cooking, including random ingredient drops.
  const readings=[
    [50,9,196,74504],
    [25,282,196,72955],[50,196,282,92956],[70,282,196,123112],
    [50,40,196,90459],[70,40,196,119075],
    [50,491,196,106066],[70,491,196,131124],
    [50,491,282,108790],[70,491,282,142201],
    [70,248,196,101464]
  ];
  for(const [level,a,b,observed] of readings){
    const rows=simulate(...[25,26,359,a,b].map(id=>make(id,{level})));
    const predicted=rows.reduce((n,r)=>n+r.regular-r.foodStrength,0);
    near(predicted/observed,1,.004);
  }
});

test('Recovery and Bad Dreams use recipient-specific forecasts across cached lineup swaps',()=>{
  const [pikachu,raichu,absol,darkrai,gardevoir]=[25,26,359,491,282].map(id=>profile(make(id)));
  const healed=TeamEnergy.evaluate([pikachu,absol,gardevoir]);
  const team=[pikachu,raichu,absol,darkrai,gardevoir];
  const [normal,,dark,drain,healer]=TeamEnergy.evaluate(team);
  assert.equal(dark.energy.net,healed[1].energy.net);
  assert.equal(dark.energy.net,drain.energy.net);
  assert.equal(normal.energy.net,healer.energy.net);
  assert.ok(normal.energy.net>0&&normal.energy.net<healed[0].energy.net);
  near(dark.energy.multiplier,2.0286,.004);
  near(normal.energy.multiplier,1.8910,.017);
  const reversed=TeamEnergy.evaluate([...team].reverse());
  near(reversed.at(-1).regular,normal.regular);
  assert.equal(TeamEnergy.evaluate([pikachu,absol,gardevoir])[0],healed[0]);
  assert.equal(TeamEnergy.evaluate([pikachu])[0].energy.net,0);
});

test('A healer accelerates all four teammates and itself without changing the Box run or its PR inputs',()=>{
  const pikachu=make(25),run=BoxRanks.select(pikachu,'now',false,'regular');
  const before=JSON.stringify(run);
  const alone=simulate(pikachu)[0];
  const members=simulate(pikachu,282,1,4,7);
  for(const row of members){
    near(row.energy.net,starts(282,row)*18);
    assert.ok(row.energy.multiplier>alone.energy.multiplier);
  }
  assert.ok(members[0].berry>alone.berry&&members[0].food>alone.food&&members[0].skill>alone.skill);
  assert.equal(alone.energy.net,0);
  assert.equal(alone.energy.wake,100);
  assert.equal(alone.energy.bedtime,15);
  assert.equal(JSON.stringify(run),before);
  assert.equal(BoxRanks.select(pikachu,'now',false,'regular'),run);
  const full=simulate(282,282,282,282,282);
  for(const row of full)assert.ok(row.energy.bedtime===150&&row.energy.multiplier<=1/.45+1e-9);
});

test('Apply individual, party, single-target and two-target heals only to eligible recipients',()=>{
  const [self,ally]=simulate(19,25);
  assert.ok(self.energy.net>0);
  assert.equal(ally.energy.net,0);
  for(const [id,perCast] of [[37,44/5],[380,44/5],[488,11],[213,18],[777,35/5]]){
    const group=simulate(id,25,1,4,7);
    for(const row of group)near(row.energy.net,starts(id,row)*perCast);
  }
  const [moonlight,...others]=simulate(197,25,26,359,196);
  assert.equal(moonlight.energy.bedtime,150);
  assert.equal(moonlight.energy.net,simulate(197)[0].energy.net);
  for(const row of others)near(row.energy.net,starts(197,row)*43*.5/4);
  assert.equal(simulate(312,25)[1].energy.net,0);
  const pair=simulate(312,311,25,1,4);
  near(pair[2].energy.net,starts(312,pair[2])*7);
  const dark=simulate(491,25,make(25,{nature:'Bold'}),359);
  assert.equal(dark[0].energy.net,0);
  assert.equal(dark[3].energy.net,0);
  near(dark[1].energy.net,-12*starts(491,dark[1]));
  assert.equal(dark[1].energy.net,dark[2].energy.net);
  assert.ok(dark[1].energy.multiplier<simulate(25)[0].energy.multiplier);
});

test('Mew choice, recipient nature, Mint, Helping Bonus stacks and recovery ceiling are contextual',()=>{
  const mew=make(151,{mewChoice:8}),down=make(25,{nature:'Lonely'}),up=make(25,{nature:'Bold'});
  const group=simulate(mew,down,up,{...up,mint:true},25);
  for(const [i,amount] of [18,16,22,18,18].entries())near(group[i].energy.net,amount*starts(mew,group[i]));
  assert.equal(simulate({...mew,mewChoice:2},25)[1].energy.net,0);
  const normal=simulate(25)[0];
  const bonus=make(25,{subSkills:[3,2,7,6,null]});
  const [a,b,d]=simulate(bonus,down,25);
  assert.equal(a.energy.wake,105);
  assert.equal(b.energy.wake,100);
  assert.equal(d.energy.wake,100);
  assert.ok(d.frequency<normal.frequency);
  assert.equal(simulate({...bonus,level:10},25)[1].frequency,normal.frequency);
  const fast=make(25,{level:70,subSkills:[6,7,2,3,null]});
  const capped=simulate(fast,bonus,bonus)[0];
  assert.equal(capped.frequency,simulate(fast,bonus,bonus,bonus,bonus)[0].frequency);
});

test('Healer swaps can improve a fixed lineup and change a dish supply, including after cache invalidation',()=>{
  const raichu=()=>make(26,{subSkills:[8,7,6,null,null]});
  box.pokemon=Array.from({length:5},raichu);
  const before=LiveTeams.plan(0,0);
  box.pokemon.push(make(282,{subSkills:[15,14,7,null,null],nature:'Sassy'}));
  const after=LiveTeams.plan(0,0);
  assert.ok(after.strength>before.strength);
  const healer=after.team.find(m=>m.id==='282');
  assert.ok(healer&&healer.direct<before.team[0].direct);
  const raichuRow=after.team.find(m=>m.id==='26');
  assert.ok(raichuRow.stock[5]>before.team[0].stock[5]);
  assert.equal(raichuRow.stock[5],raichuRow.production.ingredients[5]*7);
  const saved=JSON.stringify(box);
  for(const plan of [LiveTeams.plan(0,1),LiveTeams.plan(0,1,87,[],{goal:'dish'}),
    LiveTeams.variety(1),...LiveTeams.dishPlans(1)]){
    const evaluated=simulate(...plan.team.map(m=>box.pokemon[m.i]));
    for(const [i,m] of plan.team.entries()){
      near(m.production.energy.multiplier,evaluated[i].energy.multiplier);
      near(m.stock[5],evaluated[i].ingredients[5]*7);
    }
  }
  assert.equal(JSON.stringify(box),saved);
  box.pokemon.pop();
  assert.equal(LiveTeams.plan(0,0).strength,before.strength);
});

test('Recipe teams can drop Bad Dreams when it costs meals even without a healer in the Box',()=>{
  box.pokemon=[25,7,4,8,9,6].map(id=>make(id));
  const apples=()=>LiveTeams.dishPlans(1).find(p=>p.dish.name==='Fancy Apple Curry');
  const before=apples();
  assert.equal(before.count,21);
  box.pokemon.push(make(491,{ingredients:[6,6,6]}));
  const after=apples();
  assert.equal(after.count,21);
  assert.ok(!after.team.some(m=>m.id==='491'));
});
