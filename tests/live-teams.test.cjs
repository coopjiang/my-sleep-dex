// Public catalog and synthetic helpers only. No paired fieldbook needed.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function fixture(){
 const actions={},opened=[];
 const c=vm.createContext({
   state:{page:'teams'},uiText:{},document:{addEventListener:(k,f)=>actions[k]=f},
   dialog:{close(){}},show:(name,body)=>{c.panel=body},render:()=>{c.html=c.IslandView.live()},
   BoxStore:{live:{pokemon:[]}},BoxDetail:{open:(i,opts)=>opened.push([i,opts.originalView])},
   Visual:{item:String,skill:String,full:String},blank:String,icon:String,bookText:String,fmt:String,
   modes:['Fixed','Curries/Stews','Salads','Desserts/Drinks'],
   islands:[{name:'Archived island',modes:[{strength:999999}]}]
 });
 c.window=c;
 for(const f of ['dex','yields','img/box-art','img/cooking-art','box-encounters','production','rating-plan',
   'dex-mew','dex-skill-output','box-output-data','box-output','box-ranks','live-teams','island-view']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+f+'.js'),'utf8'),c,{filename:f+'.js'});
 }
 c.monName=id=>Object.fromEntries(c.DEX)[id];
 const build=(id,other={})=>({...c.Production.defaults(id),id:String(id),level:38,nature:'Adamant',skillLevel:1,
   ribbon:0,mint:false,subSkills:[2,null,7,15,12],...other});
 const click=(iv,id,revision)=>actions.click({detail:1,target:{closest:()=>({dataset:{iv,id,revision}})}});
 const change=(key,value)=>actions.change({target:{dataset:{ivSet:key},value}});
 return {c,click,change,opened,build,box:c.BoxStore.live,plan:c.LiveTeams.plan};
}

test('fixed teams use current original Box levels, island favorites and a single Special Pokémon',()=>{
 const {c,box,plan,build}=fixture();
 box.pokemon=[25,25,151,491,243,7,60,4,13,154].map((id,i)=>build(id,{level:25+i}));
 const before=JSON.stringify(box);
 assert.equal(c.LiveTeams.areas.length,9);
 for(let j=0;j<9;j++){
   const p=plan(j,0),fav=c.LiveTeams.areas[j].berries;
   assert.equal(p.team.length,5);
   assert.equal(new Set(p.team.map(m=>m.i)).size,5);
   assert.ok(p.team.filter(m=>['151','491','243'].includes(m.id)).length<=1);
   for(const m of p.team){
     const helper=box.pokemon[m.i];
     const key=fav.includes(helper.berry)?'favorite':'regular';
     const r=c.BoxRanks.select(helper,'now',false,key);
     assert.equal(m.run,r);
     assert.equal(m.id,helper.id);
     assert.equal(m.level,helper.level);
     assert.equal(m.direct,r[key]-r.foodStrength);
   }
   assert.equal(p.cooking,0);
   assert.ok(Math.abs(p.berry+p.skill-p.strength)<1e-6);
 }
 assert.equal(JSON.stringify(box),before);
});

test('plans reuse runs, follow edited levels and Mew effects and never leak a removed helper',()=>{
 const {c,box,plan,build}=fixture();
 const mew=build(151,{mewChoice:2});
 box.pokemon=[mew];
 const a=plan(0,0);
 assert.equal(a,plan(0,0));
 assert.equal(a.team[0].run.effectSkill,2);
 mew.mewChoice=6;
 const b=plan(0,0);
 assert.notEqual(a,b);
 assert.equal(b.team[0].run.effectSkill,6);
 mew.level=66;
 assert.equal(plan(0,0).team[0].level,66);
 box.pokemon=[];
 assert.equal(plan(0,0).team.length,0);
 assert.equal(c.IslandView.suggestions().length,0);
 assert.doesNotMatch(c.IslandView.live(),/Archived island|999999|data-iv="helper"/);
});

test('all three cooking modes debit weekly ingredient stock exactly once and respect pot capacity',()=>{
 const {c,box,plan,build}=fixture();
 box.pokemon=[25,26,40,1,7,19,9,282,135,130,33].map(id=>build(id,{level:60}));
 const {recipes}=c.LiveTeams;
 assert.deepEqual(Array.from(recipes,row=>row.length),[0,26,27,28]);
 assert.equal(recipes[1].find(r=>r.name==='Fancy Apple Curry').strength,748);
 for(const mode of [1,2,3])for(const pot of [21,87]){
   const {team,meals,cooking,strength}=plan(0,mode,pot);
   const stock=new Float64Array(21);
   for(const row of team)for(const [id,n] of Object.entries(row.run.ingredients))stock[id]+=n*7;
   let count=0,sunday=0,sum=0;
   for(const meal of meals){
     const {dish}=meal;
     assert.ok(recipes[mode].includes(dish)&&dish.size<=pot*2);
     if(dish.size>pot)sunday+=meal.count;
     count+=meal.count;
     sum+=meal.count*dish.strength;
     for(const [id,n] of dish.required)stock[id]-=n*meal.count;
   }
   assert.ok(stock.every(n=>n>=0));
   assert.ok(count>0&&count<=21&&sunday<=3);
   assert.equal(cooking,sum);
   assert.equal(strength,team.reduce((s,m)=>s+m.direct,0)*7+cooking);
 }
});

test('island and mode controls update estimates, localize labels and link the exact current helper',()=>{
 const {c,box,build,opened,click,change}=fixture();
 box.pokemon=[build(25,{level:18}),build(25,{level:62})];
 c.render();
 assert.doesNotMatch(c.html,/Archived island|999999|Saved teams/);
 const prior=c.html.match(/data-iv="helper" data-id="(\d+)" data-revision="(\d+)"/);
 assert.equal(prior[1],'1');
 click('helper',prior[1],prior[2]);
 assert.deepEqual(opened,[[1,true]]);
 box.pokemon.reverse();
 click('helper',prior[1],prior[2]);
 assert.equal(opened.length,1);
 click('settings');assert.match(c.panel,/0 \/ 3/);
 for(const k of [4,1,10,12])click('berry',String(k));
 assert.match(c.panel,/3 \/ 3/);
 assert.equal((c.panel.match(/aria-pressed="true"/g)||[]).length,3);
 click('choose',1);
 assert.match(c.html,/Cyan Beach/);
 change('bonus','35');
 assert.match(c.html,/\+35%/);
 click('mode',3);change('pot','33');
 assert.match(c.html,/Pot Capacity<\/span> 33/);
 assert.equal(c.uiText['Favorite Berries'],'偏好树果');
 assert.equal(c.uiText['Cyan Beach'],'天青沙滩');
 const rows=c.IslandView.suggestions();
 assert.equal(rows.length,2);
 assert.deepEqual(Array.from(rows,r=>r.uses),[36,36]);
 assert.ok(rows.every(r=>box.pokemon[r.i].level===r.level));
});
