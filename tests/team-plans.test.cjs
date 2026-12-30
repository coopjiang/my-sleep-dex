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
      'box-output-data','box-output','box-ranks','box-ui','team-energy'])load(name);
  }else{
    c.Production={defaults:()=>({berry:1})};
    c.BoxRanks={signature:JSON.stringify,select:p=>p};
    c.BoxOutput={teamProfile:p=>p};
    c.TeamEnergy={evaluate:profiles=>profiles};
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
  for(const r of team)for(const [id,n] of Object.entries(r.production.ingredients))stock[id]+=7*n;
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
test('coverage caps each ingredient independently and follows Sunday and daily pot thresholds',()=>{
  const {box,teams}=setup();
  box.pokemon=[supplier({8:100,7:12})];
  const plan=pot=>teams.dishPlans(1,pot).find(p=>p.dish.id==='heartycheeseburgercurry');
  assert.equal(plan(7).needed,0);
  assert.equal(teams.recipeCoverage(plan(7)),null);
  for(const pot of [8,15]){
    const sunday=plan(pot);
    assert.equal(sunday.needed,3);
    assert.equal(sunday.count,3);
    assert.equal(teams.recipeCoverage(sunday).percent,100);
    assert.equal(teams.recipeCoverage(sunday).required,48);
  }
  const daily=plan(16),result=teams.recipeCoverage(daily);
  assert.equal(daily.needed,21);
  assert.equal(daily.count,10);
  assert.equal(result.required,336);
  assert.equal(result.covered,252);
  assert.equal(result.percent,75);
  assert.deepEqual(Array.from(result.items,i=>[i.produced,i.target,i.missing,i.percent]),
    [[700,168,0,100],[84,168,84,50]]);
  const partial=stock=>teams.recipeCoverage({...daily,stock});
  assert.equal(partial({8:5000}).percent,50);
  assert.equal(partial({8:168,7:167.999}).percent,99);
  assert.equal(partial({8:168,7:168-1e-11}).percent,100);
  assert.equal(partial({}).percent,0);
});

test('all recipe percentages agree with complete portions and actual weekly team inventory',()=>{
  const {box,teams}=setup();
  box.pokemon=[supplier({1:19,7:18,8:8,11:7.3}),supplier({2:20,8:17,5:22,6:6.9})];
  for(const mode of [1,2,3])for(const pot of [27,87,121]){
    for(const plan of teams.dishPlans(mode,pot)){
      const coverage=teams.recipeCoverage(plan);
      if(!plan.needed){assert.equal(coverage,null);continue}
      const stock=checkTeam(plan.team);
      assert.equal(coverage.percent===100,plan.count===plan.needed);
      assert.equal(coverage.required,plan.dish.size*plan.needed);
      for(const item of coverage.items){
        assert.equal(item.produced,Math.floor(stock[item.id]+1e-9));
        assert.ok(item.percent>=0&&item.percent<=100);
      }
    }
  }
});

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
  assert.equal(sukiyaki(100),sunday);
  assert.equal(sukiyaki(115),full);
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

test('Lv. 1 recipe Strength and pot requirements match the RaenonX Recipes tables',()=>{
  const {teams}=setup();
  // https://pks.raenonx.cc/en/meal — default recipes without extra ingredients.
  // Strength:ingredients, in descending Strength order within each category.
  const tables=[
    '25539:112 24802:115 20655:101 19061:92 15621:69 13690:77 10945:63 9445:50 9010:55 7950:39 7483:33 5900:32 5702:33 4670:30 4523:35 4162:23 3372:26 3181:22 2150:16 2078:15 1942:15 1910:16 856:7 839:7 814:7 748:7',
    '26350:121 25356:95 25162:105 20218:100 19293:104 11881:69 11659:57 11393:62 8755:56 8169:35 7675:49 7125:42 5859:33 5225:35 5040:36 3665:23 3113:24 3046:23 2942:23 2845:15 2785:17 2655:23 2114:16 1898:16 1045:8 978:8 855:8',
    '25484:115 24354:103 20885:102 19846:91 17494:87 13834:77 10925:67 8165:48 7594:55 7125:40 6793:42 6048:36 5547:35 5065:35 4921:35 4734:35 3378:24 3314:22 3263:23 3015:23 1924:15 1924:16 1913:16 1907:14 1748:16 1079:9 855:8 814:7'
  ];
  tables.forEach((table,i)=>{
    const actual=teams.recipes[i+1].map(d=>d.strength+':'+d.size).join(' ');
    assert.equal(actual,table);
  });
});

test('Dish Strength matches the RaenonX recipe catalog across all 70 levels',()=>{
  const {teams,box}=setup();
  // Sum of the 81 non-Mixed servings shown in /en/meal under Anything!
  // at each level. This catches multiplier and per-serving rounding errors.
  const totals=[
    648097,661059,674024,686989,699944,706423,719390,732346,751789,764760,
    771237,784199,797164,803639,816602,829567,842535,849006,861970,874938,
    887898,907338,920299,939741,952710,972166,985107,1004557,1023997,1043442,
    1062882,1082324,1101776,1127694,1147130,1173057,1192502,1218419,1244347,1270267,
    1296194,1322121,1348041,1380443,1406371,1438775,1471185,1503584,1535995,1568396,
    1607281,1639681,1678572,1717457,1756345,1795227,1834117,1879496,1924852,1963733,
    2002617,2041508,2080393,2119282,2164648,2197046,2222979,2255378,2281301,2320191
  ];
  assert.equal(new Set(teams.dishIds).size,81);
  assert.equal(teams.maxDishLevel,totals.length);
  for(const [i,total] of totals.entries()){
    box.cooking={levels:Object.fromEntries(teams.dishIds.map(id=>[id,i+1]))};
    const lists=teams.recipes;
    assert.ok(lists.every(list=>list.every((d,j)=>d.level===i+1&&(!j||d.strength<=list[j-1].strength))));
    assert.equal(lists.flat().reduce((sum,dish)=>sum+dish.strength,0),total);
  }
  const gratin=teams.recipes[1].find(d=>d.name.includes('Gratin'));
  assert.equal(gratin.strength,88791);
  assert.equal(teams.dishStrength(gratin,50),60021);
  assert.equal(teams.dishStrength(gratin,1),24802);
  for(const invalid of [0,1.5,71,NaN])assert.equal(teams.dishStrength(gratin,invalid),null);
});

test('changing one recipe reranks teams, menus and training suggestions while reusing unaffected supplies',()=>{
  // Exercise both exhaustive lineup search and the larger-Box search.
  for(const size of [6,13]){
    const {teams,box}=setup();
    box.pokemon=Array.from({length:4},()=>supplier({},50000));
    box.pokemon.push(supplier({5:21}),supplier({8:21}));
    while(box.pokemon.length<size)box.pokemon.push(supplier({},1));
    const apple=()=>teams.dishPlans(1).find(p=>p.dish.id==='fancyapplecurry');
    const uses=()=>teams.suggestions().find(r=>r.i===4).uses;
    const dish=()=>teams.plan(0,1,87,[],{goal:'dish'});
    const early=apple(),oldUses=uses(),salad=teams.plan(0,2),fixed=teams.plan(0,0);
    assert.equal(teams.plan(0,1).cooking,814*21);
    assert.equal(dish().meals[0].dish.id,'simplechowder');
    assert.equal(teams.variety(1).cooking,748+814);
    box.cooking={levels:{fancyapplecurry:70}};
    const boosted=apple();
    assert.equal(boosted.team,early.team);
    assert.equal(early.dish.strength,748);
    assert.equal(boosted.dish.strength,2678);
    assert.equal(boosted.count,21);
    assert.equal(teams.plan(0,2),salad);
    assert.equal(teams.plan(0,0),fixed);
    for(const result of [teams.plan(0,1),dish()]){
      assert.equal(result.cooking,2678*21);
      assert.ok(result.team.some(m=>m.i===4));
      assert.equal(result.meals[0].dish,boosted.dish);
    }
    assert.equal(teams.variety(1).cooking,2678+814);
    assert.ok(uses()>oldUses);
    // A synchronized snapshot can restore defaults without replacing the roster.
    delete box.cooking;
    assert.equal(dish().cooking,814*21);
    assert.equal(apple().dish.level,1);
  }
});

test('Shared ingredients and all 21 distinct meal slots match integer optimization',()=>{
  const {box,teams}=setup();
  box.pokemon=[supplier({3:3,4:2,5:3,8:5,9:7,10:6,11:3,13:6,15:8})];
  const plan=teams.plan(0,3,39,[],{goal:'dish'});
  assert.equal(plan.cooking,39204);
  checkMeals(plan,39);
  box.pokemon=[supplier(Object.fromEntries(Array.from({length:20},(_,i)=>[i+1,200])))];
  const variety=teams.variety(3,87);
  assert.equal(variety.meals.length,21);
  assert.equal(variety.cooking,185786);
  checkMeals(variety,87,true);
});

test('Large pools find complementary pairs and account for Bad Dreams when picking fixed teams',()=>{
  const {box,teams,c}=setup(true);
  const sets=[[2,6,3,8,14],[6,12,14,8,2],[8,7,6,1,3],[2,15,7,8,6],
    [14,15,1,3,6],[12,13,2,6,7],[null,null,null,null,null]];
  function helpers(mixed){
    return c.DEX.map(([id],i)=>({...c.Production.defaults(id),id:String(id),level:25+i%40,
      nature:id==='8001'?'Modest':'Hardy',skillLevel:1,subSkills:sets[mixed?i%sets.length:0],
      ribbon:0,mint:false,ingredients:c.Production.profile(id).slots.map(s=>s[0][0])}));
  }
  // Independent branch and bound, with integer menu optimization for
  // surviving lineups. A single swap cannot reach the best curry team.
  box.pokemon=helpers(true);
  const curry=teams.plan(4,1);
  assert.equal(Math.round(curry.strength),2140501);
  assert.equal(curry.cooking,84708);
  checkMeals(curry,87);
  box.pokemon=helpers(false);
  const fixed=teams.plan(6,0);
  assert.equal(Math.round(fixed.strength),1598429);
  checkMeals(fixed,87);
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
