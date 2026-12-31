// The picker consumes real catalog data, with synthetic registration dates.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');

function fixture(pokemon=[],mobile=false,lang='en'){
 const listeners={},picked=[];
 let sheet,parts,focused,selection;
 const button=(dataset={})=>({dataset,hidden:false,focus(){focused=this},scrollIntoView(){},
   setAttribute(k,v){this[k]=v},closest(){return this}});
 const tiles=html=>Array.from(html.matchAll(/data-species="([^"]+)"/g),m=>button({species:m[1]}));
 function createElement(){
   const controls=Array.from(['Berries','Skills','Ingredients','All'],v=>button({v}));
   parts={'input':{...button(),value:'',addEventListener(k,fn){this[k]=fn}},
     '.sp-specialties button':controls,'.sp-heading button':button(),'.ds-close':button(),
     '.sp-scroll':{},'.sp-heading h3':{},'.sp-recent':{get offsetHeight(){return this.hidden?0:150}},'.sp-results':{}};
   return sheet={set innerHTML(html){
     this.html=html;
     parts['.sp-recent'].querySelectorAll=()=>tiles(html.split('</section>')[0]);
     parts['.sp-results'].children=tiles(html.split('class="sp-grid sp-results"')[1]);
   },showModal(){this.open=true},close(){this.open=false},remove(){this.removed=true},
   setAttribute(k,v){this[k]=v},addEventListener(k,fn){this[k+'Event']=fn},
   querySelector:s=>parts[s],querySelectorAll:s=>parts[s]};
 }
 const c=vm.createContext({lang,uiText:{},BoxStore:{live:{pokemon}},bookText:String,icon:()=>'',location:{href:'#box'},
   document:{body:{append(){}},addEventListener(){},createElement},
   normalize:s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’.]/g,''),
   matchMedia:()=>({matches:mobile}),getComputedStyle:()=>({gridTemplateColumns:'1fr 1fr 1fr 1fr'}),
   addEventListener(k,fn){listeners[k]=fn},removeEventListener(k){delete listeners[k]},
   history:{pushes:0,backs:0,pushState(data){this.pushes++;this.state=data},back(){this.backs++;this.state=null;listeners.popstate?.()}}
 });
 c.window=c;
 for(const file of ['dex','yields','img/full-art','img/box-art','production','box-zh','box-names','visuals','dex-pickers','species-picker']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+file+'.js'),'utf8'),c);
 }
 c.names=Object.fromEntries(c.DEX);
 function open(restore){
   c.SpeciesPicker.open((id,state)=>{assert.equal(sheet.removed,true);assert.equal(sheet.open,false);picked.push(id);selection=state},restore);
 }
 open();
 const tilesShown=()=>parts['.sp-results'].children.filter(b=>!b.hidden);
 const ids=()=>tilesShown().map(b=>b.dataset.species);
 const click=target=>sheet.clickEvent({target});
 const query=value=>{parts.input.value=value;parts.input.input();return ids()};
 const key=(key,target=parts.input)=>sheet.keydownEvent({key,target,preventDefault(){}});
 return {c,get sheet(){return sheet},get focused(){return focused},get parts(){return parts},open,resume:()=>open(selection),picked,click,
   ids,query,key,toggle:v=>click(parts['.sp-specialties button'].find(b=>b.dataset.v===v))};
}

test('Add Pokémon shows every form with full artwork and indexes bilingual names, Dex numbers and resources',()=>{
 const {c,ids,sheet,query}=fixture();
 assert.equal(ids().length,c.DEX.length);
 assert.equal(new Set(ids()).size,c.DEX.length);
 assert.equal((sheet.html.match(/class="whole sp-art"/g)||[]).length,c.DEX.length);
 assert.doesNotMatch(sheet.html,/<select\b/);
 for(const form of ['Halloween · Purple','Alolan Form','Medium Variety']){
   assert.ok(sheet.html.includes('<small>'+form+'</small>'),form);
 }
 const pikachu=['25','9001','9001-A2','9002','9007'];
 for(const term of ['25','#0025','025','Ｐｉｋａｃｈｕ','皮卡丘'])assert.deepEqual(query(term),pikachu);
 assert.deepEqual(query('#025 purple'),['9001-A2']);
 assert.deepEqual(query('泼水不存在'),[]);
 assert.deepEqual(query('710'),['710','710-A2','710-A3','710-A4']);
 assert.deepEqual(query('25 Grepa Apple Electric'),pikachu);
 assert.deepEqual(query('电系 苹果 萄葡果 25'),pikachu);
 assert.deepEqual(query('帕底亚'),['7054']);
 assert.ok(query('water Milk').includes('9'));
});

test('specialties combine as a union, narrow with a term and clear without changing Box data',()=>{
 const f=fixture([],false,'zh');
 assert.match(f.sheet.html,/添加宝可梦/);
 for(const name of ['阿罗拉的样子','高调的样子','巨颗种','万圣节 · 紫色']){
   assert.ok(f.sheet.html.includes('<small>'+name+'</small>'),name);
 }
 f.toggle('Berries');f.toggle('Skills');
 const bySpecialty=f.c.DEX.filter(([id])=>['Berries','Skills'].includes(f.c.Production.specialty(id))).map(([id])=>id);
 assert.deepEqual(f.ids(),Array.from(bySpecialty));
 assert.deepEqual(f.query('25'),['25','9001','9001-A2','9002','9007'].filter(id=>bySpecialty.includes(id)));
 f.toggle('Berries');
 assert.ok(f.ids().every(id=>f.c.Production.specialty(id)==='Skills'));
 f.click(f.parts['.sp-heading button']);
 assert.equal(f.ids().length,f.c.DEX.length);
 assert.deepEqual(f.c.BoxStore.live.pokemon,[]);
});

test('recent row uses registration date, breaks ties by addition order and refreshes on each opening',()=>{
 const records=['1','2','3','4','25','3'].map((id,i)=>({id,registeredOn:i===1?'2030-01-02':'2030-01-01'}));
 const f=fixture(records,true);
 const recent=()=>f.parts['.sp-recent'].querySelectorAll().map(b=>b.dataset.species);
 assert.deepEqual(recent(),['2','3','25','4']);
 f.query('Pi');
 assert.equal(f.parts['.sp-recent'].hidden,true);
 f.c.history.back();
 assert.ok(f.sheet.removed);
 assert.deepEqual(f.picked,[]);
 records.push({id:'8',registeredOn:'2030-02-01'});
 f.open();
 assert.deepEqual(recent(),['8','2','3','25']);
 f.click(f.parts['.sp-recent'].querySelectorAll()[0]);
 assert.deepEqual(f.picked,['8']);
 assert.equal(f.c.history.state.dexCard,true);
});

test('the picker and Add share one history entry across repeated selections until the picker closes',()=>{
 const f=fixture([],true);
 for(let i=0;i<3;i++){
   f.query('Charmander');f.key('Enter');f.resume();
   assert.equal(f.c.history.backs,0);
   assert.equal(f.c.history.pushes,1);
   assert.equal(f.c.history.state.dexCard,true);
 }
 f.key('Escape');
 assert.equal(f.c.history.backs,1);
 assert.equal(f.c.history.state,null);
});

test('keyboard selection closes the chooser before opening the matching form, Escape cancels',()=>{
 const f=fixture();
 f.key('ArrowDown');
 assert.equal(f.focused.dataset.species,'1');
 f.key('ArrowDown',f.focused);
 assert.equal(f.focused.dataset.species,'5');
 f.key('End',f.focused);
 assert.equal(f.focused.dataset.species,'980');
 f.key('Escape',f.focused);
 assert.deepEqual(f.picked,[]);
 f.open();
 f.query('紫帽 25');
 f.key('Enter');
 assert.deepEqual(f.picked,['9001-A2']);
});

test('return restores query, filters, focused form and scroll, but a new Add starts fresh',()=>{
 for(const mobile of [false,true]){
   const f=fixture([],mobile);
   f.toggle('Ingredients');
   const matches=f.query('char');
   f.parts['.sp-scroll'].scrollTop=146;
   f.click(f.parts['.sp-results'].children.find(tile=>tile.dataset.species==='6'));
   f.resume();
   assert.deepEqual(f.ids(),matches);
   assert.equal(f.parts.input.value,'char');
   assert.equal(f.parts['.sp-specialties button'][2]['aria-pressed'],'true');
   assert.equal(f.parts['.sp-scroll'].scrollTop,146);
   assert.equal(f.focused.dataset.species,'6');
   f.key('Escape');f.open();
   assert.equal(f.parts.input.value,'');
   assert.equal(f.ids().length,f.c.DEX.length);
 }
});

test('adding a new recent form restores focus to the original National Dex tile, not its recent duplicate',()=>{
 const records=[{id:'25',registeredOn:'2026-12-01'}];
 const f=fixture(records,true);
 const tile=()=>f.parts['.sp-results'].children.find(b=>b.dataset.species==='282');
 f.parts['.sp-scroll'].scrollTop=1800;
 f.click(tile());
 records.push({id:'282',registeredOn:'2026-12-02'});
 f.resume();
 assert.equal(f.focused,tile());
 assert.equal(f.parts['.sp-scroll'].scrollTop,1800);
});

test('the first successful Add keeps the scrolled Dex anchored when Recently added appears',()=>{
 const records=[],f=fixture(records,true);
 f.parts['.sp-scroll'].scrollTop=1800;
 f.click(f.parts['.sp-results'].children.find(b=>b.dataset.species==='282'));
 records.push({id:'282',registeredOn:'2026-12-02'});
 f.resume();
 assert.equal(f.parts['.sp-scroll'].scrollTop,1800+f.parts['.sp-recent'].offsetHeight);
});
