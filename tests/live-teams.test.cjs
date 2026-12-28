// Public catalog and synthetic helpers only. No paired fieldbook needed.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function fixture(){
 const actions={},opened=[],nodes={};
 const c=vm.createContext({
   state:{page:'teams'},uiText:{},document:{addEventListener:(k,f)=>actions[k]=f},
   dialog:{close(){},querySelectorAll:()=>[],querySelector:key=>nodes[key]??={}},
   result:{querySelector:()=>null},localize(){},show:(name,body)=>{c.panel=body},render:()=>{c.html=c.IslandView.live()},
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
 const pick=(key,value)=>actions.change({target:{dataset:{ivPick:key},value}});
 return {c,click,change,pick,opened,build,nodes,box:c.BoxStore.live,plan:c.LiveTeams.plan};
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
 click('area');
 click('choose',1);
 change('bonus','35');change('pot','33');
 click('apply');
 assert.match(c.html,/Cyan Beach/);
 assert.match(c.html,/\+35%/);
 click('mode',3);
 assert.match(c.html,/Pot Capacity<\/span> 33/);
 assert.equal(c.uiText['Favorite Berries'],'偏好树果');
 assert.equal(c.uiText['Cyan Beach'],'天青沙滩');
 const rows=c.IslandView.suggestions();
 assert.equal(rows.length,2);
 assert.deepEqual(Array.from(rows,r=>r.uses),[36,36]);
 assert.ok(rows.every(r=>box.pokemon[r.i].level===r.level));
});

test('one island sheet stages bonus, pot and random berries and commits only on Apply',()=>{
 const {c,box,build,click,change,nodes}=fixture();
 box.pokemon=[build(25)];
 c.render();
 const before=c.html;
 assert.equal((before.match(/data-iv="area"/g)||[]).length,1);
 assert.doesNotMatch(before,/data-iv="settings"/);
 click('area');
 assert.equal((c.panel.match(/data-iv="choose"/g)||[]).length,9);
 assert.equal((c.panel.match(/class="iv-trio"/g)||[]).length,9);
 assert.equal((c.panel.match(/class="iv-bonus"/g)||[]).length,9);
 assert.match(c.panel,/0 \/ 3/);
 for(const k of [4,1,10,12])click('berry',String(k));
 assert.equal(nodes['.iv-choose strong'].textContent,'3 / 3');
 click('berry',1);click('berry',12);
 change('bonus','15');change('pot','33');
 click('choose',1);
 assert.match(nodes['.iv-edit'].innerHTML,/Oran Berry/);
 assert.doesNotMatch(nodes['.iv-edit'].innerHTML,/data-iv="berry"/);
 change('bonus','35');
 click('choose',7);click('berry',5);change('bonus','55');
 click('choose',0);
 assert.match(nodes['.iv-edit'].innerHTML,/3 \/ 3/);
 assert.match(nodes['.iv-edit'].innerHTML,/value="15" selected/);
 assert.equal(c.html,before);
 click('apply');
 assert.match(c.html,/Greengrass Isle/);
 assert.match(c.html,/\+15%/);
 const top=c.html.split('iv-choices')[0];
 for(const k of [4,10,12])assert.ok(top.includes('img/berry/'+k+'.webp'));
 assert.ok(!top.includes('img/berry/1.webp'));
 click('area');click('choose',1);change('bonus','0');change('pot','21');
 click('cancel');click('mode',1);
 assert.match(c.html,/Pot Capacity<\/span> 33/);
 assert.match(c.html,/Greengrass Isle/);
 click('area');click('choose',1);
 assert.match(nodes['.iv-edit'].innerHTML,/value="35" selected/);
 click('choose',7);
 assert.match(nodes['.iv-edit'].innerHTML,/value="55" selected/);
 assert.match(nodes['.iv-edit'].innerHTML,/1 \/ 3/);
});

test('projected goals and recipe plans share an independent level, leaving the Box unchanged',()=>{
 const {c,box,build,click,pick}=fixture();
 box.pokemon=[1,2,3,4,5,6,7,8,9,25].map(id=>build(id));
 const before=JSON.stringify(box);
 c.render();
 assert.match(c.html,/Recipe teams/);
 assert.doesNotMatch(c.html,/data-iv="goal"/);
 click('mode','2');
 click('goal','dish');
 pick('level','70');
 click('form','full');
 assert.match(c.html,/Est. Weekly Dish Strength/);
 assert.match(c.html,/Most variety/);
 assert.match(c.html,/Lv\. 70/);
 assert.equal((c.html.match(/class="iv-recipe"/g)||[]).length,c.LiveTeams.recipes[2].length+1);
 pick('category','1');
 assert.match(c.html,/Fancy Apple Curry/);
 assert.match(c.html,/Est. Weekly Dish Strength/);
 click('goal','total');
 assert.match(c.html,/Est. Weekly Strength/);
 assert.equal(JSON.stringify(box),before);
});
