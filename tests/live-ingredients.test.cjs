// Synthetic Box values only. Exercise the live list, detail and level picker.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
function kitchen(){
 const events={},saved=new Map();
 const c=vm.createContext({
  document:{addEventListener(k,f){events[k]=f},getElementById:()=>({addEventListener(){}})},addEventListener(){},
  localStorage:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)},
  lang:'en',state:{page:'ingredients'},uiText:{},memory:{stars:[]},Ratings:{isCompact:()=>false},
  qty:n=>n.toFixed(2),icon:()=>'',monName:String,ing:String,tr:String,star:()=>assert.fail('No favorite control on ingredients'),matches:()=>true,
  Visual:{meter:()=>''},tools:{},$:()=>({}),toolbar(){},render(){},show(name,body){c.detail=body}
 });
 c.window=c;
 for(const file of ['dex','yields','img/box-art','production','rating-plan','rating-results',
    'dex-mew','dex-skill-output','box-output-data','box-output','box-ranks','box-store','page-toolbar','box-ui','box']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+file+'.js'),'utf8'),c,{filename:file+'.js'});
 }
 c.names=Object.fromEntries(c.DEX);c.food=c.YIELDS;
 const store=c.BoxStore;
 const make=(id,extra={})=>({id,...c.Production.defaults(id),level:25,nature:'Hardy',skillLevel:1,subSkills:[6,13,8,7,9],...extra});
 const click=(box,i,ingredient)=>events.click({target:{closest:()=>({dataset:{box,i:String(i),ingredient}})}});
 return {c,store,make,replace:(...pokemon)=>store.replace({...store.live,pokemon}),click,
   select:n=>click('minimum',n),form:mode=>click('ingredient-form',mode),
   open(i){click('rank',i);return c.detail}
 };
}
test('ingredient preview controls are independent, reversible and bilingual, and absent for an empty Box',()=>{
 const {c,make,replace,form,select}=kitchen();
 function controls(){c.PageToolbar.mount('');c.Box.toolbar();return c.tools.innerHTML}
 assert.equal(controls(),'');
 replace(make('8'));
 assert.match(controls(),/cx-lookup[\s\S]*cx-compare-bar.*cx-level.*cx-form.*Evolution and upgrades.*Fully Evolved.*Fully Upgraded/);
 form('full');select(60);
 assert.match(controls(),/data-i="60" aria-pressed="true".*data-i="full" aria-pressed="true".*data-i="upgraded" aria-pressed="false"/);
 assert.equal(c.BoxUI.comparisonLevel(),'now');
 c.lang='zh';form('upgraded');
 assert.match(controls(),/进化与强化.*data-i="full" aria-pressed="false".*最终进化.*data-i="upgraded" aria-pressed="true".*完全强化/);
 form('upgraded');
 assert.doesNotMatch(controls().split('cx-form')[1],/aria-pressed="true"/);
 replace();
 assert.equal(controls(),'');
});
test('evolved and upgraded ingredient rankings, helper details and CSV share the projected run without editing the Box',async()=>{
 const {c,make,store,replace,select,form,open,click}=kitchen();
 replace(make('8',{level:23,subSkills:[6,12,14,11,9],ribbon:2}));
 const saved=store.live.pokemon[0],before=JSON.stringify(saved),id=saved.ingredients[0];
 const base=c.Box.ranking();
 c.BoxPercentiles={subscribe(){},get(){}};
 c.BoxDetail={open(i,options){c.preview=c.BoxUI.detailContext(i,true,options.teamPreview)}};
 select(50);
 const check=(mode,level,subs)=>{
   const upgraded=mode==='upgraded';
   const run=c.BoxRanks.select(upgraded?c.BoxUI.upgradeHelper(saved,level):saved,level,true,'food-'+id);
   const value=run.ingredients[id].toFixed(2);
   const html=c.Box.ranking(),rows=open(id);
   assert.match(rows,upgraded?/Fully Upgraded/:/Fully Evolved/);
   assert.match(rows,/data-box="detail" data-i="0" data-ingredient="/);
   for(const body of [html,rows]){
     assert.match(body,/img\/dex\/9\.webp/);
     assert.ok(body.includes('<strong>'+value+'</strong>'));
     assert.ok(body.includes('Lv. '+level));
     assert.match(body,upgraded?/Ingredient Finder M/:/Ingredient Finder S/);
   }
   click('detail','0',String(id));
   assert.equal(c.preview.run,run);
   assert.equal(c.preview.key,'food-'+id);
   assert.equal(c.preview.display.id,'9');
   assert.equal(c.preview.display.level,level);
   assert.equal(c.preview.display.skillLevel,upgraded?run.skillLevel:run.naturalSkillLevel);
   assert.equal(c.preview.display.ribbon,0);
   assert.deepEqual([...c.preview.display.subSkills],subs);
   return value;
 };
 form('full');
 const evolved=check('full',50,[6,12,14,11,9]);
 form('upgraded');
 const upgraded=check('upgraded',50,[7,13,15,11,9]);
 assert.notEqual(evolved,upgraded);
 select(70);
 const raised=check('upgraded',70,[7,13,15,18,9]);
 let blob;
 c.Blob=Blob;c.URL={createObjectURL:b=>{blob=b;return 'blob:preview'}};c.setTimeout=()=>{};
 c.document.createElement=()=>({click(){},remove(){}});c.document.body={append(){}};
 click('csv');
 assert.ok((await blob.text()).includes(',Blastoise,70,Hardy,'+raised+','));
 select(70);form('upgraded');
 assert.equal(c.Box.ranking(),base);
 assert.equal(JSON.stringify(saved),before);
});
test('switching previews reorders helpers while retaining the original indices of identical projected species',()=>{
 const {c,make,replace,form,select,open}=kitchen();
 const wartortle=make('8',{subSkills:[6,12,14,11,9]});
 replace(wartortle,make('9',{nature:'Modest',subSkills:[1,2,3,4,5]}));
 const id=wartortle.ingredients[0];
 const order=()=>[...open(id).matchAll(/data-box="detail" data-i="(\d+)"/g)].map(m=>+m[1]);
 const leader=()=>c.Box.ranking().split('data-box="rank" data-i="'+id+'"')[1].split('</button>')[0];
 select(50);form('full');
 assert.deepEqual(order(),[1,0]);
 assert.match(leader(),/Modest/);
 form('upgraded');
 assert.deepEqual(order(),[0,1]);
 assert.match(leader(),/Hardy/);
 form('full');
 assert.deepEqual(order(),[1,0]);
});
test('ingredient previews keep unresolved branches, respect the level floor, and search both names',()=>{
 const {c,make,replace,form,select,open}=kitchen();
 const eevee=make('133',{level:63}),wartortle=make('8',{level:52});
 replace(eevee,wartortle);
 select(50);form('full');
 assert.match(c.Box.ranking(),/1 kept in Box form pending branch choice/);
 assert.match(open(eevee.ingredients[0]),/img\/dex\/133\.webp[^]*?Lv\. 63/);
 const found=new Set();
 c.matches=(...terms)=>{terms.forEach(t=>found.add(t));return true};
 c.Box.ranking();
 assert.ok(found.has('Wartortle')&&found.has('Blastoise')&&found.has('Eevee'));
 c.lang='zh';
 assert.match(c.Box.ranking(),/1 只未选进化分支，保留原形态/);
});
test('the live ingredient list ignores stale import values, caches once per level, and follows edits or sync',async()=>{
 const {c,make,store,replace,select,open}=kitchen();
 const p=make('8');const id=p.ingredients[0];
 p.stats={yields:{[id]:9999}};
 replace(p);
 const value=(level)=>c.BoxRanks.select(store.live.pokemon[0],level,false,'food').ingredients[id].toFixed(2);
 const current=value(25),raised=value(70);
 assert.notEqual(current,raised);
 const raw=c.BoxRanks;
 let reads=0;
 c.BoxRanks={...raw,select(...args){reads++;return raw.select(...args)}};
 const first=c.Box.ranking();
 assert.ok(first.includes('<strong>'+current+'</strong>'));
 assert.doesNotMatch(first,/9999|RaenonX|Local estimate|Saved stages/);
 assert.equal(first,c.Box.ranking());
 assert.ok(open(id).includes('<strong>'+current+'</strong>'));
 assert.equal(reads,1);
 await select(70);
 assert.ok(c.Box.ranking().includes('<strong>'+raised+'</strong>'));
 assert.equal(reads,2);
 select(70);
 assert.ok(c.Box.ranking().includes('<strong>'+current+'</strong>'));
 assert.equal(reads,2);
 select(70);
 replace({...p,nature:'Modest',level:75});
 const edited=value(75);
 assert.notEqual(edited,raised);
 assert.ok(c.Box.ranking().includes('<strong>'+edited+'</strong>'));
 assert.match(open(id),/Lv\. 75/);
 replace();
 assert.equal(c.Box.isRanking(),false);
});
test('automatic Mew ranks independently for each ingredient and keeps its stored build',()=>{
 const {c,make,store,replace,open}=kitchen();
 replace(make('151',{mewChoice:'best'}));
 const p=store.live.pokemon[0],before=JSON.stringify(p);
 let counted=0;
 for(const {id} of c.food){
   const n=c.BoxRanks.select(p,p.level,false,'food-'+id).ingredients[id];
   if(!(n>0))continue;
   assert.ok(open(id).includes('<strong>'+n.toFixed(2)+'</strong>'));
   counted++;
 }
 assert.ok(counted>1);
 assert.equal(JSON.stringify(p),before);
});
test('the ingredient card and ranked list identify the exact helper, including Mint and empty slots',()=>{
 const {c,make,replace,open,select}=kitchen();
 const a=make('8',{level:6}),b=make('8',{level:55,mint:true,nature:'Quiet',subSkills:[8,18,null,11,6]});
 replace(a,b);
 const id=b.ingredients[1];
 const leader=()=>c.Box.ranking().split('data-box="rank" data-i="'+id+'"')[1].split('</button>')[0];
 const card=leader();
 assert.doesNotMatch(card,/Hardy/);
 assert.match(card,/Lv\. 55/);
 assert.match(card,/Quiet · Neutralizing Mint · No stat changes/);
 assert.match(card,/cx-effect-mint[^>]*><img [^>]*mint\.webp/);
 assert.doesNotMatch(card,/cx-effect-(up|down)/);
 assert.match(card,/class="bx-dim"[^>]*Lv\. 60 · Bean Sausage/);
 assert.match(card,/class="cx-empty-sub"[^>]*Lv\. 50/);
 assert.match(card,/class="gold"[^>]*src="img\/subSkill\/18\.webp"/);
 assert.match(card,/class="blue cx-off"[^>]*src="img\/subSkill\/11\.webp"/);
 assert.match(card,/bx-skills[\s\S]*<strong>\d+\.\d{2}<\/strong>/);
 assert.match(open(id),/data-box="detail" data-i="1"[\s\S]*Quiet/);
 select(70);
 const rows=open(id).split('data-box="detail" data-i="1"')[1].split('</button>')[0];
 assert.doesNotMatch(rows,/class="(?:bx-dim|blue cx-off)"[^>]*Lv\. (60|70)/);
 assert.match(rows,/class="silver cx-off"[^>]*Lv\. 80/);
});
test('unknown positions on legacy helpers stay unknown on ingredient cards',()=>{
 const {c,make,replace}=kitchen();
 replace(make('8',{level:28,nature:'Unknown',ingredients:[8],subSkills:[6,8]}));
 const html=c.Box.ranking();
 assert.match(html,/Unknown effects · No nature recorded/);
 assert.match(html,/cx-effect-unknown/);
 assert.match(html,/bx-skills[\s\S]*Helping Speed S/);
 assert.doesNotMatch(html,/class="bx-dim"|cx-off|cx-empty-sub|aria-label="Lv\./);
});
test('ingredient leaders show both Nature modifiers, matching the ranked helper and the Box',()=>{
 const {c,make,replace,open}=kitchen();
 const helper=make('914',{nature:'Modest'});
 replace(helper);
 for(const html of [c.Box.ranking(),open(helper.ingredients[0])]){
   assert.match(html,/Modest · Increased Ingredient Finding · Decreased Speed of Help/);
   assert.match(html,/cx-effect-up[^>]*><img src="img\/specialty\/ingredient.webp"/);
   assert.match(html,/cx-effect-down[^>]*><img src="img\/specialty\/speed.webp"/);
   assert.doesNotMatch(html,/data-cx="effects"/);
 }
 replace({...helper,nature:'Hardy'});
 assert.match(c.Box.ranking(),/cx-effect-even/);
 assert.doesNotMatch(c.Box.ranking(),/cx-effect-(up|down)/);
});
test('the ingredient grid and individual ranking put Sub Skills and Nature below the name, foods beside production',()=>{
 const {c,make,replace,open}=kitchen();
 const helper=make('132',{nature:'Hardy'});
 replace(helper);
 for(const html of [c.Box.ranking(),open(helper.ingredients[0])]){
   const row=html.split('class="winner"')[1].split('</button>')[0];
   assert.deepEqual([...row.matchAll(/class="(bx-yield|bx-skills|bx-temper|bx-production|bx-gather)"/g)].map(m=>m[1]),
     ['bx-yield','bx-skills','bx-temper','bx-production','bx-gather']);
   assert.match(row,/bx-gather[\s\S]*<strong>\d+\.\d{2}<\/strong>/);
 }
});
