// No saved Box or network. The optimizer fixtures supply daily ingredient
// rates directly; the projection test exercises the site's actual Box model.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function setup(real=false){
  const c=vm.createContext({
    BoxStore:{live:{pokemon:[]}},Ratings:{isCompact:()=>false},
    document:{addEventListener(){},getElementById:()=>({addEventListener(){}})},addEventListener(){}
  });
  c.window=c;
  const load=f=>vm.runInContext(fs.readFileSync(require.resolve('../'+f+'.js'),'utf8'),c,{filename:f+'.js'});
  if(real){
    for(const name of ['dex','yields','img/box-art','production','rating-plan','dex-mew','dex-skill-output',
      'box-output-data','box-output','box-ranks','box-ui'])load(name);
  }else{
    c.Production={defaults:()=>({berry:1})};
    c.BoxRanks={signature:JSON.stringify,select:p=>p};
  }
  load('live-teams');
  return {c,box:c.BoxStore.live,teams:c.LiveTeams};
}
function supplier(ingredients,regular=20,id='25'){
  return {id,level:20,foodStrength:0,regular,favorite:regular*2,berry:regular,ingredients};
}
function checkTeam(team){
  assert.ok(team.length<=5);
  assert.equal(new Set(team.map(m=>m.i)).size,team.length);
  assert.ok(team.filter(m=>m.special).length<=1);
  const stock=new Float64Array(21);
  for(const r of team)for(const [id,n] of Object.entries(r.run.ingredients))stock[id]+=7*n;
  return stock;
}
function checkMeals(plan,pot,unique=false){
  const stock=checkTeam(plan.team);
  let sunday=0,count=0,sum=0;
  const seen=new Set();
  for(const {dish,count:n} of plan.meals){
    if(unique)assert.equal(n,1);
    assert.ok(!seen.has(dish)&&n>0&&dish.size<=2*pot);
    seen.add(dish);
    count+=n;
    if(dish.size>pot)sunday+=n;
    sum+=n*dish.strength;
    for(const [id,qty] of dish.required)stock[id]-=n*qty;
  }
  assert.ok(sunday<=3&&count<=21&&stock.every(n=>n>=0));
  assert.equal(plan.cooking,sum);
}
test('Teams use the same level, evolution branch and unlocked upgrades as Box without editing helpers',()=>{
  const {c,box,teams}=setup(true);
  box.pokemon=[25,133,280,151].map(id=>({...c.Production.defaults(id),id:String(id),level:28,
    nature:'Adamant',skillLevel:2,subSkills:[6,12,14,9,8],ribbon:2}));
  const snapshot=JSON.stringify(box),opts={level:70,form:'upgraded'};
  const projected=teams.plan(0,0,87,[],opts);
  assert.deepEqual(Array.from(projected.team,r=>r.id).sort(),['133','151','26','282']);
  for(const member of projected.team){
    const projectedHelper=c.BoxUI.upgradeHelper(box.pokemon[member.i],70);
    assert.deepEqual(Array.from(projectedHelper.subSkills),[7,13,15,19,8]);
    assert.equal(member.run,c.BoxRanks.select(projectedHelper,70,true,'regular'));
    assert.equal(member.level,70);
  }
  const full=teams.plan(0,0,87,[],{form:'full',level:50});
  const first=full.team.find(m=>m.i===0);
  assert.equal(first.id,'26');
  assert.equal(first.run,c.BoxRanks.select(box.pokemon[0],50,true,'regular'));
  assert.ok(teams.plan(0,0).team.every(m=>m.id===box.pokemon[m.i].id&&m.level===28));
  assert.equal(teams.plan(0,0,87,[],opts),projected);
  assert.equal(JSON.stringify(box),snapshot);
  box.pokemon[0].subSkills[0]=null;
  const updated=teams.plan(0,0,87,[],opts);
  assert.notEqual(updated,projected);
  assert.notEqual(updated.team.find(m=>m.i===0).run,projected.team.find(m=>m.i===0).run);
  box.pokemon[0].levelUnknown=true;
  assert.ok(!teams.plan(0,0).team.some(m=>m.i===0));
  assert.ok(teams.plan(0,0,87,[],opts).team.some(m=>m.i===0));
  box.pokemon[0].levelUnknown=false;
  assert.ok(teams.plan(0,0).team.some(m=>m.i===0));
});

test('Dish Strength can replace several high direct producers at once and uses direct Strength to break ties',()=>{
  const {box,teams}=setup();
  box.pokemon=[50000,48000,42000,36000,32000].map(n=>supplier({},n));
  // All four are necessary for Inferno Corn Keema Curry. Two suppliers
  // can cover the corn slot; keep the one with higher direct output.
  box.pokemon.push(supplier({6:81}),supplier({7:72}),supplier({16:42},1),supplier({11:36}),supplier({16:42},5));
  const total=teams.plan(0,1),dish=teams.plan(0,1,87,[],{goal:'dish'});
  assert.equal(total.cooking,0);
  assert.ok(total.strength>dish.strength);
  assert.deepEqual(Array.from(dish.team,m=>m.i).sort(),[0,5,6,8,9]);
  assert.equal(dish.cooking,13690*21);
  assert.equal(dish.meals[0].count,21);
  assert.equal(teams.plan(0,1,87,[],{goal:'dish'}),dish);
  checkMeals(dish,87);
});

test('A recipe projection spends Sunday capacity only when needed and ranks shortages even with no complete meal',()=>{
  const {box,teams}=setup();
  box.pokemon=[200,160,120,90,80].map(n=>supplier({},n));
  box.pokemon.push(supplier({1:9}),supplier({7:13}),supplier({9:13}),supplier({3:11}));
  const sukiyaki=pot=>teams.dishPlans(1,pot).find(p=>p.dish.name.includes('Sukiyaki'));
  const locked=sukiyaki(50),sunday=sukiyaki(51),full=sukiyaki(101);
  assert.deepEqual([locked.needed,locked.count,locked.team.length],[0,0,0]);
  assert.deepEqual([sunday.needed,sunday.count],[3,2]);
  assert.deepEqual([full.needed,full.count],[21,2]);
  assert.deepEqual([...full.stock],[...checkTeam(full.team)]);
  assert.ok(full.team.some(m=>m.i===0));
  box.pokemon.pop();
  const partial=sukiyaki(101);
  assert.equal(partial.count,0);
  for(const id of [1,7,9])assert.ok(partial.stock[id]>0);
  assert.equal(partial.stock[3],0);
  assert.ok(partial.team.every(m=>!m.favorite));
});

test('An exactly sufficient combination of several producers never loses a meal to fractional rounding',()=>{
  const {box,teams}=setup();
  box.pokemon=[{11:8},{7:4},{6:13,7:9,11:11,16:4},{6:7,11:7},{7:15},{6:3,11:5},
    {6:22,11:11,16:3},{6:8},{16:2},{6:23,11:1},{16:6}].map((foods,i)=>supplier(foods,100,i>8?'151':'25'));
  const curry=teams.dishPlans(1).find(p=>p.dish.name.includes('Inferno'));
  assert.equal(curry.stock[7],24*7);
  assert.equal(curry.count,7);
  checkTeam(curry.team);
});

test('Special Pokémon cannot share a team, even if they are the strongest source for each ingredient',()=>{
  const {box,teams}=setup();
  box.pokemon=[supplier({8:24},3,'151'),supplier({7:24},4,'491'),supplier({8:8}),supplier({7:3})];
  const cheese=teams.dishPlans(1).find(p=>p.dish.name.includes('Cheeseburger'));
  assert.equal(cheese.count,7);
  assert.ok(cheese.team.some(m=>m.id==='491'));
  checkTeam(cheese.team);
  checkMeals(teams.plan(0,1,87,[],{goal:'dish'}),87);
  checkMeals(teams.variety(1),87,true);
});

test('Meal allocation can skip a stronger recipe to produce more Strength, or cook each dish only once',()=>{
  const {box,teams}=setup();
  // Two ingredients are each enough for two base meals or a single
  // cheeseburger. Ingredient reuse would incorrectly allow five meals.
  box.pokemon=[supplier({8:2,7:2})];
  const dish=teams.plan(0,1,87,[],{goal:'dish'});
  assert.equal(dish.cooking,2*(814+856));
  checkMeals(dish,87);
  const unique=teams.variety(1);
  assert.equal(unique.meals.length,2);
  assert.equal(unique.cooking,814+856);
  checkMeals(unique,87,true);
});

test('A full synthetic Box can reuse recipe lineups across views and refresh after changes',t=>{
  const {box,teams,c}=setup(true);
  box.pokemon=c.DEX.map(([id],i)=>({...c.Production.defaults(id),id,level:25+i%40,nature:'Modest',subSkills:[6,12,14,8,2],skillLevel:2}));
  assert.ok(box.pokemon.length>=200);
  const opts={level:70,form:'upgraded',goal:'dish'};
  for(const mode of [1,2,3]){
    const start=performance.now();
    const dishes=teams.dishPlans(mode,87,opts);
    const plan=teams.plan(1,mode,87,[],opts),unique=teams.variety(mode,87,opts);
    const cold=performance.now()-start;
    const then=performance.now();
    assert.equal(teams.dishPlans(mode,87,opts),dishes);
    assert.equal(teams.plan(1,mode,87,[],opts),plan);
    assert.equal(teams.variety(mode,87,opts),unique);
    t.diagnostic(box.pokemon.length+' helpers, mode '+mode+': '+Math.round(cold)+' ms cold, '+Math.round(performance.now()-then)+' ms cached');
    checkMeals(plan,87);
    checkMeals(unique,87,true);
    assert.ok(plan.cooking>=teams.plan(1,mode,87,[],{...opts,goal:'total'}).cooking);
    assert.equal(dishes.length,teams.recipes[mode].length);
    for(const result of dishes){
      assert.ok(teams.recipes[mode].includes(result.dish));
      const stock=checkTeam(result.team);
      assert.deepEqual([...result.stock],[...stock]);
      const limit=result.dish.size>87?3:21;
      assert.equal(result.count,result.dish.required.reduce((a,[id,n])=>Math.min(a,Math.floor(stock[id]/n)),limit));
      assert.ok(result.team.every(m=>!m.favorite&&m.level===70));
    }
  }
  box.pokemon=[];
  assert.equal(teams.variety(1).meals.length,0);
  assert.ok(teams.dishPlans(3,87,opts).every(p=>p.count===0&&p.team.length===0));
});
