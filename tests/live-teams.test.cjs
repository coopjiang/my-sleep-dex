// Public catalog and synthetic helpers only. No paired fieldbook needed.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function fixture(){
 const actions={},opened=[],nodes={},listeners=[],fields={};
 const sheet={addEventListener(){},open:false,showModal(){this.open=true},close(){this.open=false},
   querySelectorAll:()=>[],querySelector:sel=>sel==='.cx-sheet-body'?{scrollTop:0}:null};
 const c=vm.createContext({
   tools:{querySelector:()=>null},state:{page:'teams'},uiText:{},lang:'en',Ratings:{isCompact:()=>false},addEventListener(){},
   document:{getElementById:()=>sheet,addEventListener(k,f){if(k==='click')listeners.push(f);else actions[k]=f}},
   dialog:{close(){},querySelectorAll:()=>[],querySelector:key=>key==='.iv-adjustments [aria-invalid="true"]'?
     Object.values(fields).find(input=>input['aria-invalid']==='true'):nodes[key]??={}},
   result:{querySelector:key=>key==='[data-iv-search]'?{value:''}:null,querySelectorAll:()=>[]},
   localize(){},show:(name,body)=>{c.panel=body},render:()=>{c.html=c.IslandView.live()},
   BoxStore:{live:{pokemon:[]},saveCooking(settings){this.live.cooking=settings;return true}},
   BoxDetail:{open:(i,opts)=>opened.push([i,opts.originalView])},
   Visual:{item:String,skill:String,full:String},blank:String,icon:String,tr:String,bookText:String,fmt:String,
   modes:['Fixed','Curries/Stews','Salads','Desserts/Drinks'],
   islands:[{name:'Archived island',modes:[{strength:999999}]}]
 });
 c.window=c;
 for(const f of ['dex','yields','img/box-art','img/cooking-art','box-encounters','production','rating-plan',
   'dex-mew','dex-skill-output','box-output-data','box-output','box-ranks','box-ui','team-energy','live-teams','island-view']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+f+'.js'),'utf8'),c,{filename:f+'.js'});
 }
 c.monName=id=>Object.fromEntries(c.DEX)[id];
 const build=(id,other={})=>({...c.Production.defaults(id),id:String(id),level:38,nature:'Adamant',skillLevel:1,
   ribbon:0,mint:false,subSkills:[2,null,7,15,12],...other});
 const dispatch=(selector,dataset)=>listeners.forEach(fn=>fn({detail:1,preventDefault(){},
   target:{closest:key=>key===selector?{dataset,getBoundingClientRect:()=>({top:0})}:null}}));
 const click=(iv,id,revision)=>dispatch('button[data-iv]',{iv,id,revision});
 const press=(cx,v)=>dispatch('button[data-cx]',{cx,v});
 const change=(key,value)=>{
   const input=fields[key]??={dataset:{ivSet:key},setAttribute(k,v){this[k]=v},focus(){}};
   input.value=value;
   actions.input({target:input});
 };
 return {c,click,change,press,sheet,opened,build,nodes,box:c.BoxStore.live,plan:c.LiveTeams.plan};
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
     assert.notEqual(m.production,r);
     assert.equal(m.direct,m.production[key]-m.production.foodStrength);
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
   for(const row of team)for(const [id,n] of Object.entries(row.production.ingredients))stock[id]+=n*7;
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
 assert.equal(c.uiText['Favorite Berries'],'喜欢的树果');
 assert.equal(c.uiText['Cyan Beach'],'天青沙滩');
 const rows=c.IslandView.suggestions();
 assert.equal(rows.length,2);
 assert.deepEqual(Array.from(rows,r=>r.uses),[36,36]);
 assert.ok(rows.every(r=>box.pokemon[r.i].level===r.level));
});

test('recipe names use localized dish titles even where names differ between languages',()=>{
 const {c}=fixture();
 assert.equal(c.uiText['Curries/Stews'],'咖哩、浓汤');
 assert.equal(c.uiText['Desserts/Drinks'],'点心、饮料');
 assert.equal(c.uiText['“Dream Eater” Butter Curry'],'绝对睡眠奶油咖哩');
 assert.equal(c.uiText['“Snow Cloak” Caesar Salad'],'拨雪凯撒沙拉');
 assert.equal(c.uiText['“Lucky Chant” Apple Pie'],'祈愿苹果派');
});

test('expert areas use their game labels and bonus while retaining the matching artwork',()=>{
 const {c,box,build,click,nodes}=fixture();
 box.pokemon=[build(25)];
 c.render();
 click('area');
 assert.match(c.panel,/>Area bonus</);
 for(const [j,name,zh] of [[7,'Greengrass Isle (Expert)','萌绿之岛EX'],[8,'Cyan Beach (Expert)','天青沙滩EX']]){
   assert.ok(c.panel.includes('>'+name+'<'));
   assert.equal(c.uiText[name],zh);
   click('choose',j);
   assert.match(nodes['.iv-edit'].innerHTML,/>Expert bonus</);
 }
 click('apply');
 assert.match(c.html,/Cyan Beach \(Expert\)/);
 assert.ok(c.html.includes(c.COOKING_ART.backgrounds['Cyan Beach EX']));
 assert.ok(c.html.includes(c.COOKING_ART.islands['Cyan Beach EX']));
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
 assert.match(nodes['.iv-edit'].innerHTML,/value="15"/);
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
 assert.match(nodes['.iv-edit'].innerHTML,/value="35"/);
 click('choose',7);
 assert.match(nodes['.iv-edit'].innerHTML,/value="55"/);
 assert.match(nodes['.iv-edit'].innerHTML,/1 \/ 3/);
});

test('numeric settings accept custom pot sizes and reject empty, fractional and invalid drafts',()=>{
 const {c,box,build,click,change,nodes}=fixture();
 box.pokemon=[build(25)];
 click('mode',1);
 const before=c.html;
 click('area');
 assert.doesNotMatch(c.panel,/<select|<option/);
 assert.equal((c.panel.match(/inputmode="numeric"/g)||[]).length,2);
 const blocked=()=>nodes['[data-iv="apply"]'].disabled;
 for(const n of ['','-1','15.1','1e1','96','NaN']){
   change('bonus',n);
   assert.equal(blocked(),true);
 }
 click('choose',1);
 assert.equal(nodes['.iv-edit'],undefined);
 change('pot','0');
 change('bonus','95');
 assert.equal(blocked(),true);
 assert.equal(nodes['.iv-areas [aria-pressed=true] .iv-bonus'].textContent,'+95%');
 for(const n of ['','-3','56.7','0','00','1e2','not a number','9007199254740992']){
   change('pot',n);
   assert.equal(blocked(),true);
 }
 click('apply');
 assert.equal(c.html,before);
 change('pot','74');
 assert.equal(blocked(),false);
 click('choose',1);
 assert.match(nodes['.iv-edit'].innerHTML,/value="74"/);
 change('bonus','0');
 click('choose',0);
 click('apply');
 assert.match(c.html,/Pot Capacity<\/span> 74/);
 assert.match(c.html,/\+95%/);
 assert.ok(c.html.includes('<strong>'+Math.round(c.LiveTeams.plan(0,1,74).strength*1.95)+'</strong>'));
 click('area');
 change('pot','108');
 click('apply');
 assert.match(c.html,/Pot Capacity<\/span> 108/);
});

test('Teams reads synced dish levels, capacity and area bonuses without overwriting the other settings',()=>{
 const {c,box,build,click,change}=fixture();
 box.pokemon=[build(25)];
 c.render();
 const dishButtons=()=>c.html.split('class="iv-dishes"')[1].match(/data-iv="dish-level"/g);
 assert.equal(dishButtons().length,26);
 box.cooking={levels:{fancyapplecurry:50},pot:25,bonuses:{1:60,2:40}};
 c.render();
 assert.match(c.html,/Pot Capacity<\/span> 25/);
 assert.match(c.html,/\+60%/);
 assert.match(c.html,/data-id="fancyapplecurry"[^>]*><img[^>]*><span>Lv\. 50<\/span>/);
 assert.equal(dishButtons().length,26);
 click('area');
 click('choose',1);
 change('pot','74');change('bonus','42');
 click('apply');
 assert.equal(box.cooking.levels.fancyapplecurry,50);
 assert.equal(box.cooking.bonuses[1],60);
 assert.equal(box.cooking.bonuses[2],42);
 assert.equal(box.cooking.pot,74);
 delete box.cooking;
 c.render();
 assert.match(c.html,/Pot Capacity<\/span> 87/);
 assert.match(c.html,/\+0%/);
 assert.match(c.html,/data-id="fancyapplecurry"[^>]*><img[^>]*><span>Lv\. 1<\/span>/);
});

test('Recipe teams previews capacity, validates drafts, sorts and applies only the pot setting',()=>{
 const {c,box,build,click,nodes}=fixture();
 box.pokemon=[build(25),build(7)];
 box.cooking={levels:{fancyapplecurry:50},pot:87,bonuses:{1:60}};
 c.render();
 assert.match(c.html,/data-iv="pot" class="iv-info"/);
 assert.match(c.html,/class="iv-cover-label">Coverage/);
 const input=nodes['[data-iv-pot]']={value:'87',setAttribute(k,v){this[k]=v}};
 const top=c.LiveTeams.recipes[1].find(d=>d.size===115);
 const preview={dataset:{potResult:top.id},classList:{toggle(){}}};
 c.dialog.querySelectorAll=key=>key==='[data-pot-result]'?[preview]:[];
 click('pot');
 assert.match(preview.innerHTML,/\/ 3 Sun\./);
 assert.equal(nodes['[data-pot-daily]'].textContent,'22 / 26');
 assert.equal(nodes['[data-pot-sun]'].textContent,'174');
 assert.match(c.panel,/data-iv="pot-preset" data-id="115"/);
 click('pot-preset','115');
 assert.equal(nodes['[data-pot-daily]'].textContent,'26 / 26');
 assert.match(preview.innerHTML,/\/ 21 meals/);
 assert.match(preview.innerHTML,/\d+%<\/b>/);
 assert.equal(box.cooking.pot,87);
 click('pot-down');
 assert.equal(input.value,'114');
 assert.match(preview.innerHTML,/\/ 3 Sun\./);
 click('pot-up');
 assert.equal(input.value,'115');
 click('cancel');
 assert.equal(box.cooking.pot,87);
 click('sort');
 assert.match(c.panel,/Largest pot first/);
 click('order','size');
 const first=()=>c.html.split('class="iv-dishes"')[1].split('data-dish="2"')[0];
 assert.ok(first().includes(top.name));
 assert.match(first(),/\/ 3 <span>Sun./);
 click('pot',top.id);
 assert.match(c.panel,/data-iv-pot value="115"/);
 click('pot-preset','57');
 assert.equal(preview.textContent,'Larger pot required');
 for(const bad of ['','0','3.5','-3','1e2']){
   input.value=bad;
   click('save-pot');
   assert.equal(nodes['[data-iv="save-pot"]'].disabled,true);
   assert.equal(box.cooking.pot,87);
 }
 click('pot-preset','115');
 click('save-pot');
 assert.match(first(),/\/ 21 <span>meals/);
 assert.equal(box.cooking.pot,115);
 assert.equal(box.cooking.bonuses[1],60);
 assert.equal(box.cooking.levels.fancyapplecurry,50);
 click('area');
 assert.match(c.panel,/data-iv-set="pot"[^>]*value="115"/);
});

test('projected goals and recipes follow the Box shortcut without changing recorded levels',()=>{
 const {c,box,build,click,press}=fixture();
 box.pokemon=[1,2,3,4,5,6,7,8,9,25].map(id=>build(id));
 const before=JSON.stringify(box);
 c.render();
 assert.match(c.html,/Recipe teams/);
 assert.doesNotMatch(c.html,/data-iv="goal"/);
 click('mode','2');
 click('goal','dish');
 press('level','70');
 click('form','full');
 assert.match(c.html,/Est. Weekly Dish Strength/);
 assert.match(c.html,/Most variety/);
 assert.match(c.html,/Lv\. 70/);
 assert.equal((c.html.match(/class="iv-recipe"/g)||[]).length,c.LiveTeams.recipes[2].length+1);
 click('category','1');
 assert.match(c.html,/Fancy Apple Curry/);
 assert.match(c.html,/Est. Weekly Dish Strength/);
 click('goal','total');
 assert.match(c.html,/Est. Weekly Strength/);
 assert.equal(JSON.stringify(box),before);
});

test('Teams and Box share shortcut edits and selection while form toggles remain local',()=>{
 const {c,box,build,press,click,sheet}=fixture();
 box.pokemon=[build(25)];
 const saved=JSON.stringify(box);
 c.render();
 const buttons=()=>Array.from(c.html.matchAll(/data-cx="level" data-v="(\d+)"[^>]*>(\d+)<\/button>/g),m=>m[2]);
 assert.deepEqual(buttons(),['30','50','60','70']);
 assert.doesNotMatch(c.html,/data-iv-pick="level"|Box Form/);
 assert.equal((c.html.match(/data-iv="form"/g)||[]).length,2);
 assert.deepEqual(Array.from(c.html.matchAll(/data-iv="mode"[^>]*><img src="([^"]+)"/g),m=>m[1]),
   ['img/decor/berry.png','img/meals/fancyapplecurry.webp','img/meals/beanhamsalad.webp','img/meals/luckychantapplepie.webp']);
 press('level','60');
 assert.equal(c.BoxUI.comparisonLevel(),60);
 assert.match(c.html,/Pikachu · Lv\. 60/);
 click('form','full');
 assert.match(c.html,/Raichu · Lv\. 60/);
 click('form','upgraded');
 assert.match(c.html,/data-id="upgraded" aria-pressed="true"/);
 assert.match(c.html,/data-id="full" aria-pressed="false"/);
 click('form','upgraded');
 assert.match(c.html,/Pikachu · Lv\. 60/);
 press('compare');
 assert.doesNotMatch(sheet.innerHTML,/Forms by specialty/);
 press('level','60');press('level','10');press('close');
 assert.equal(c.BoxUI.comparisonLevel(),60);
 press('compare');press('level','60');press('level','10');press('apply');
 assert.deepEqual(buttons(),['10','30','50','70']);
 assert.equal(c.BoxUI.comparisonLevel(),'now');
 assert.match(c.html,/Pikachu · Lv\. 38/);
 press('level','10');
 c.state.page='box';
 c.Ratings.csvRowCount=1;
 assert.match(c.BoxUI.levelRail(),/data-v="10"[^>]+aria-pressed="true"/);
 c.state.page='teams';
 press('level','10');
 assert.equal(c.BoxUI.comparisonLevel(),'now');
 assert.equal(JSON.stringify(box),saved);
});

test('each map portrait shows the resolved Main Skill, unlocked slots and Nature of its projected build',()=>{
 const {c,box,build,press,click,plan}=fixture();
 box.pokemon=[build(25,{level:49,subSkills:[6,null,14,8,2]})];
 const saved=JSON.stringify(box);
 const crew=()=>c.html.split('class="iv-crew"')[1].split('class="iv-totals"')[0];
 const subs=()=>Array.from(crew().matchAll(/img\/subSkill\/(\d+)\.webp/g),m=>+m[1]);
 c.render();
 assert.match(crew(),/Pikachu · Lv\. 49 · Charge Strength S · MAX Lv\. 7/);
 assert.match(crew(),/img\/mainSkill\/1\.webp.*<\/i>7<\/span>/);
 assert.match(crew(),/Lv\. 25 · Empty/);
 assert.deepEqual(subs(),[6]);
 assert.match(crew(),/iv-effect-up.*specialty\/speed.*iv-effect-down.*specialty\/ingredient/);
 press('level','50');
 assert.deepEqual(subs(),[6,14]);
 click('form','upgraded');
 assert.match(crew(),/Raichu · Lv\. 50/);
 assert.deepEqual(subs(),[7,15]);
 click('form','upgraded');
 assert.deepEqual(subs(),[6,14]);
 assert.equal(JSON.stringify(box),saved);
 press('level','50');
 box.pokemon=[build(151,{mewChoice:'best',mint:true})];
 c.render();
 const {run}=plan(0,0).team[0];
 assert.ok(crew().includes('img/mainSkill/1004.webp'));
 assert.ok(crew().includes('Versatile · MAX Lv. 8 → '+c.Production.skills[run.effectSkill]+' Lv. '+run.effectSkillLevel));
 assert.match(crew(),/iv-effect-mint/);
 assert.doesNotMatch(crew(),/iv-effect-up|iv-effect-down/);
});

test('single recipes rank by feasible weekly Dish Strength and expose individual levels and three category buttons',()=>{
 const {c,box,build,click}=fixture();
 box.pokemon=[build(25)];
 const live=c.LiveTeams;
 const row=(strength,count,needed,level=1)=>({
   dish:{...live.recipes[1].find(d=>d.strength===strength),level},count,needed,team:[]
 });
 const rows=[row(13690,1,21),row(748,21,21,4),row(24802,3,3),row(814,0,0)];
 c.LiveTeams={...live,dishPlans:(mode,...args)=>mode===1?rows:live.dishPlans(mode,...args)};
 c.render();
 const targets=()=>c.html.split('class="panel iv-targets"')[1];
 const list=targets().split('class="iv-dishes"')[1];
 assert.doesNotMatch(targets(),/All islands|data-iv-pick|<select/);
 assert.match(targets(),/Weekly Dish Strength/);
 assert.deepEqual(Array.from(targets().matchAll(/data-iv="category" data-id="(\d)"/g),m=>+m[1]),[1,2,3]);
 assert.doesNotMatch(list,/Most variety/);
 assert.deepEqual(Array.from(list.matchAll(/class="iv-count"><b>(\d+)<\/b>/g),m=>+m[1]),[74406,15708,13690]);
 assert.deepEqual(Array.from(list.matchAll(/class="iv-plate">.*?<span>Lv\. (\d+)<\/span>/g),m=>+m[1]),[1,4,1,1]);
 assert.match(list,/3 \/ 3 <span>Sun\./);
 assert.match(list,/Larger pot required/);
 assert.deepEqual(rows.map(r=>r.count),[1,21,3,0]);
 click('category','2');
 assert.match(targets(),/Bean Ham Salad/);
 assert.doesNotMatch(targets(),/Fancy Apple Curry/);
 assert.match(c.html,/data-iv="mode" data-id="0" aria-pressed="true"/);
});
