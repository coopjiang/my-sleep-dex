// Exercise the real Pokédex toolbar and click handlers with an isolated storage map.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function fixture(motion=true){
 const key='sleep.fieldbook.v1';
 const storage=new Map([[key,JSON.stringify({stars:['p25','p1','f4'],checks:['t1']})]]);
 const controls={},result={},animations=[],clicks=[],changes=[];
 const tools={addEventListener(k,fn){controls[k]=fn},querySelector:()=>null};
 const dialog={querySelector:()=>null,showModal(){this.open=true},close(){this.open=false}};
 const modal={replaceChildren(){this.innerHTML=''}};
 const elements={'#tools':tools,'#result':result,dialog,'#modal':modal,'.close':{focus(){}}};
 const notifications=[];
 const c=vm.createContext({
   location:{hash:'#dex'},Box:{toolbar(){},isRanking:()=>false,archive:()=>'',related:()=>''},
   BoxSync:{progressChanged:()=>notifications.push('progress')},
   BoxSyncUI:{open:()=>notifications.push('open')},
   localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
   document:{body:{dataset:{}},querySelector:s=>s==='#bag-form'?null:elements[s]??={},
     addEventListener(k,fn){if(k==='click')clicks.push(fn);if(k==='change')changes.push(fn)}},
   matchMedia:()=>({matches:motion}),addEventListener(){},scrollTo(){}
 });
 c.window=c;
 for(const name of ['dex','yields','teams','zh','translate','box-zh','production','box-store','box-names','img/box-art','img/full-art','img/cooking-art','visuals','island-view','page-toolbar','app']){
   if(name==='app')c.localize=()=>{};
   vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
 }
 function press(action,id){
   const button={dataset:{action,id},setAttribute(k,v){this[k]=v},
     querySelector:()=>({animate(...args){animations.push(JSON.stringify(args))}})};
   for(const fn of clicks)fn({target:{closest:s=>s==='button[data-action]'?button:null}});
   return button['aria-pressed'];
 }
 return {c,tools,result,animations,press,notifications,modal,storage,saved:()=>JSON.parse(storage.get(key)),
   add(button={dataset:{box:'add'}}){for(const fn of clicks)fn({target:{closest:s=>s==='button[data-box]'?button:null}})},
   change:(id,value)=>Promise.all(changes.map(fn=>fn({target:{id,value}}))),
   visit(section){c.location.hash='#'+section;c.page()},
   ids:()=>Array.from(result.innerHTML.matchAll(/data-action="pokemon" data-id="([^"]+)"/g),m=>m[1]),
   search:value=>controls.keydown({key:'Enter',target:{id:'query',value,closest:()=>null,blur(){}},preventDefault(){}})};
}

test('Box and gallery use the same searchable game terms in both languages before pairing',()=>{
 const {c,search,ids,modal,add}=fixture();
 vm.runInContext(fs.readFileSync(require.resolve('../box-output-data.js'),'utf8'),c);
 vm.runInContext(fs.readFileSync(require.resolve('../box.js'),'utf8'),c);
 add();
 assert.doesNotMatch(modal.innerHTML,/type="date"/);
 assert.match(modal.innerHTML,/Date Met<\/span>\s*<button [^>]*id="bx-registered"[^>]*aria-haspopup="dialog"/);
 assert.match(modal.innerHTML,/Main Skill Level/);
 c.document.querySelector('dialog').close();
 vm.runInContext("lang='zh'",c);
 for(const [en,zh] of Object.entries({
   'Date Met':'相遇的日子','Main Skill Level':'主技能等级','Berry Strength':'树果能量',
   'Main Skill Strength':'主技能能量','Energy':'活力','Weekly Strength':'每周能量',
   'Master 5':'大师 5','Old Gold Power Plant':'黄金旧发电厂','Pikachu Candy':'皮卡丘的糖果',
   'Shiny Pikachu':'异色皮卡丘','Lv. 30 · Adamant':'Lv. 30 · 固执'
 }))assert.equal(c.tr(en),zh);
 for(const group of [c.BOX_ART.type,c.BOX_ART.berry,c.BOX_ART.subSkill,c.BoxStore.natures]){
   for(const name of Object.values(group))assert.match(c.tr(name),/\p{Script=Han}/u,name);
 }
 search('皮卡丘');
 assert.ok(ids().includes('25'));
 const matched=ids();
 vm.runInContext("lang='en'",c);
 search('Pikachu');
 assert.deepEqual(ids(),matched);
 assert.equal(c.tr('Old Gold Power Plant'),'Old Gold Power Plant');
 assert.equal(c.tr('Drowsy Power'),'Drowsy Power');
});

test('Add Pokémon uses the in-app Date Met sheet and carries its draft across species changes',async()=>{
 const {c,modal,add,change}=fixture();
 for(const name of ['box-output-data','box'])vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
 add();
 const display={},button=c.document.querySelector('#bx-registered');
 Object.assign(button,{dataset:{box:'date'},value:'2024-02-29',querySelector:()=>display});
 let picker;
 c.BoxPickers={open(opts){picker=opts}};
 add(button);
 assert.equal(picker.host,modal);
 assert.equal(picker.field,'registeredOn');
 assert.equal(picker.draft.registeredOn,'2024-02-29');
 picker.onApply({registeredOn:'2024-01-01'});
 assert.equal(display.textContent,'Jan 1, 2024');
 await change('bx-id','25');
 assert.match(modal.innerHTML,/id="bx-registered"[^>]*value="2024-01-01"/);
 vm.runInContext("lang='zh'",c);
 add(button);
 picker.onApply({registeredOn:undefined});
 assert.equal(button.value,'');
 assert.equal(display.textContent,'未登记');
 await change('bx-id','1');
 assert.match(modal.innerHTML,/id="bx-registered"[^>]*value=""/);
});

test('the main header owns the language switch when opening dialogs and nested reports',()=>{
 const {c,modal}=fixture();
 assert.match(c.document.querySelector('#switcher').innerHTML,/data-action="lang"/);
 c.show('Pokédex','<p>First</p>');
 const original=modal.innerHTML;
 assert.doesNotMatch(original,/data-action="lang"|class="language"/);
 const child={getAttribute:()=>'child-title',querySelector:()=>({focus(){}}),showModal(){this.open=true}};
 c.BoxDetail={createChild:()=>child};
 c.show('Growth','<p>Second</p>');
 assert.equal(child.open,true);
 assert.equal(modal.innerHTML,original);
 assert.match(child.innerHTML,/id="child-title"/);
 assert.doesNotMatch(child.innerHTML,/data-action="lang"|class="language"/);
});

test('Pokédex filters existing favorites within search, independently of Box and ingredients',()=>{
 const {tools,result,press,saved,ids,search,animations}=fixture();
 assert.match(tools.innerHTML,/data-form="dex".*Search Pokémon.*data-action="dex-favorites"/);
 assert.doesNotMatch(tools.innerHTML,/In my records|Saved|data-action="dex"/);
 assert.doesNotMatch(result.innerHTML,/class="owned"|>Team<|>Ingredients</);
 assert.equal(ids().length,260);
 const before=saved();
 assert.equal(press('dex-favorites'),'true');
 assert.deepEqual(ids().sort(),['1','25']);
 assert.deepEqual(saved(),before);
 search('Pikachu');
 assert.deepEqual(ids(),['25']);
 press('star','p25');
 assert.deepEqual(ids(),[]);
 assert.deepEqual(saved(),{stars:['p1','f4'],checks:['t1']});
 assert.equal(press('dex-favorites'),'false');
 assert.ok(ids().includes('25'));
 assert.ok(!ids().includes('1'));
 assert.equal(press('star','p25'),'true');
 assert.equal(animations.length,4);
 assert.equal(animations[0],animations[3]);
 assert.equal(animations[1],animations[2]);
});

test('Pokédex handles empty favorites and reduced motion',()=>{
 const {press,result,ids,animations}=fixture(false);
 press('dex-favorites');
 press('star','p1');
 press('star','p25');
 assert.match(result.innerHTML,/Star Pokémon to save them here/);
 press('reset');
 assert.equal(ids().length,260);
 assert.equal(animations.length,0);
});

test('sync receives local progress only and external updates refresh filtered favorites',()=>{
 const {c,ids,saved,press,notifications}=fixture(false);
 const copy=c.DexProgress.read();
 copy.stars.length=0;
 press('dex-favorites');
 assert.deepEqual(ids().sort(),['1','25']);
 const next={stars:['p2'],checks:[]};
 c.DexProgress.apply(next);
 next.stars.push('p3');
 assert.deepEqual(saved(),{stars:['p2'],checks:[]});
 assert.deepEqual(ids(),['2']);
 assert.deepEqual(notifications,[]);
 press('star','p2');
 assert.deepEqual(saved(),{stars:[],checks:[]});
 assert.deepEqual(notifications,['progress']);
 assert.throws(()=>c.DexProgress.apply({stars:[{}],checks:[]}),/invalid/);
 c.localStorage.setItem=()=>{throw Error('full')};
 assert.throws(()=>c.DexProgress.apply(next),/storage/);
 assert.equal(c.DexProgress.read().stars.length,0);
});

// Generated from public catalog identifiers only. No real fieldbook fixture.
function sampleBook(c){
 const [[id,name]]=c.DEX;
 const member={name,level:1,nature:'Example',ingredients:[1],note:'<sample note>'};
 const shift={start:'01:00',end:'02:00',ids:[1]};
 const mode={strength:3,rank:1,berry:2,skill:1,shifts:[shift],recipes:[]};
 const island={name:Object.keys(c.COOKING_ART.islands)[0],bonus:0,berries:[],modes:Array(4).fill(mode)};
 const task={title:'Sample title',text:'<sample task>',ids:[1]};
 return {
   BOOK:{members:{1:member},islands:[island],plan:[task]},
   YIELDS:c.YIELDS.map(f=>({...f,rows:Array(5).fill([id,1,1])})),
   labels:{date:'Sample day',training:'Sample plan',savedOnly:'Sample notice',
     snapshot:'Sample archive',ingredients:'Sample settings',teams:'Sample teams'},
   date:'2000-01-01',translations:{'Sample title':'示例标题'},tips:{1:'Sample tip'},
   grow:[task],fixedPlan:[task],ranks:[1],
   islandNotes:[Array(4).fill({note:'Sample island',settings:'Sample parameters'})]
 };
}

test('legacy data is validated without exposing old notes, teams or ingredients',()=>{
 const {c,visit,press,notifications,result,modal,storage}=fixture(false);
 const appData=sampleBook(c);
 vm.runInContext("lang='zh'",c);
 assert.equal(c.tr('Private fieldbook'),'私有记录');
 c.applyPrivateBook(appData);
 assert.equal(c.tr('Sample title'),'Sample title');
 for(const page of ['teams','ingredients','training']){
   visit(page);
   assert.match(result.innerHTML,/data-action="sync"/);
   assert.doesNotMatch(result.innerHTML,/sample|data-action="(?:food|check|track|member)"/i);
 }
 press('sync');
 assert.deepEqual(notifications,['open']);
 appData.YIELDS[0].rows[0][0]='invalid';
 assert.throws(()=>c.applyPrivateBook(appData),/invalid/);
 c.applyPrivateBook(null);
 assert.equal(modal.innerHTML,'');
 assert.equal(c.BOOK.islands.length+Object.keys(c.BOOK.members).length+c.BOOK.plan.length,0);
 assert.ok(c.YIELDS.every(f=>!f.rows.length));
 assert.doesNotMatch([...storage.values()].join(''),/Sample|sample/);
});

test('Ingredients, Teams and Training have independent live routes without a fieldbook',()=>{
 const {c,visit,result}=fixture(false);
 Object.assign(c.Box,{hasHelpers:()=>true,isRanking:()=>true,ranking:()=>'local ranking'});
 c.LiveTraining={view:()=>'live gains'};
 c.IslandView={live:()=>'live teams'};
 for(const [page,content] of [['ingredients','local ranking'],['teams','live teams'],['training','live gains']]){
   visit(page);
   assert.equal(result.innerHTML,content);
 }
});

test('National Dex sorting uses the displayed species and keeps Box order for alternate forms',async()=>{
 const {c,visit,result,tools,change,ids}=fixture(false);
 const visual=vm.runInContext('Visual',c);
 const shown=ids().map(id=>Number(visual.dexNumber(id)));
 assert.deepEqual(shown,[...shown].sort((a,b)=>a-b));
 const forms=['9001-A2','1','7006','25','37','9002','710-A4','710','133','4','5','4'];
 const pokemon=forms.map((id,i)=>({id,nature:'Hardy',type:1,berry:i%2+1,level:i+1,
   ingredients:[1],subSkills:[],skillLevel:1,mainSkill:1}));
 let project=false;
 c.BoxStore={live:{pokemon,date:'2000-01-01'}};
 c.BoxSyncUI.mount=()=>{};
 c.Ratings={
   preview:()=>project,sorts:()=>project?{pr:'PR ↓'}:{},includes:()=>true,
   controls:()=>'',ratingCard:()=>'',isCompact:()=>project,
   entry:p=>({level:p.level,record:project&&p.id==='4'?{...p,id:'6',evolvedId:'6'}:null}),
   tile:({i})=>`<button data-box="detail" data-i="${i}"></button>`
 };
 vm.runInContext(fs.readFileSync(require.resolve('../box.js'),'utf8'),c);
 visit('box');
 const order=()=>Array.from(result.innerHTML.matchAll(/data-box="detail" data-i="(\d+)"/g),m=>Number(m[1]));
 assert.match(tools.innerHTML,/value="dex"[^>]*>National Pokédex ↑/);
 assert.equal(vm.runInContext("lang='zh';tr('National Pokédex ↑')",c),'全国图鉴编号 ↑');
 await change('bx-order','dex');
 assert.deepEqual(order(),[1,9,11,10,0,3,5,2,4,8,6,7]);
 project=true;
 visit('box');
 assert.match(tools.innerHTML,/value="dex" selected/);
 assert.deepEqual(order(),[1,10,9,11,0,3,5,2,4,8,6,7]);
 await change('bx-berry','2');
 assert.deepEqual(order(),[1,9,11,3,5,7]);
 await change('bx-order','order');
 assert.deepEqual(order(),[1,3,5,7,9,11]);
 assert.deepEqual(pokemon.map(p=>p.id),forms);
});

test('all Box Shiny portraits use the same complete catalog as the Pokédex',()=>{
 const {c,visit,result}=fixture(false);
 const pokemon=c.DEX.map(([id])=>({id,shiny:true,level:1,nature:'Hardy',berry:1,type:1,
   ingredients:[1],subSkills:[],skillLevel:1,mainSkill:1}));
 c.BoxStore={live:{pokemon,date:'2000-01-01'}};
 c.BoxSyncUI.mount=()=>{};
 c.Ratings={preview:()=>false,sorts:()=>({}),includes:()=>true,entry:()=>({level:1}),
   controls:()=>'',ratingCard:()=>'',isCompact:()=>false};
 vm.runInContext(fs.readFileSync(require.resolve('../box.js'),'utf8'),c);
 visit('box');
 const ids=Array.from(result.innerHTML.matchAll(/src="img\/full\/shiny\/([^"?]+)\.png(?:\?v=[a-f0-9]{12})?"/g),m=>m[1]);
 assert.deepEqual(ids,Array.from(c.DEX,([id])=>id));
});
