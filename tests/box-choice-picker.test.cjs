const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');

function fixture(tab,initial={},lang='en'){
 const handlers={},nodes={},dialog={
   addEventListener:(key,fn)=>handlers[key]=fn,
   querySelector:s=>nodes[s]??={},
   querySelectorAll:()=>[]
 };
 let config,patch;
 const c=vm.createContext({
   BoxFocus:{open(opts){config=opts;return {dialog,close:ok=>opts.onClose(ok)}}},
   document:{addEventListener(){}},lang,uiText:{},tr:String,bookText:String,icon:()=>'',Visual:{skill:()=>''}
 });
 c.window=c;
 for(const name of ['dex','yields','production','img/box-art','dex-mew','dex-pickers','box-choice-picker'])
   vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
 c.food=c.YIELDS;c.monName=id=>Object.fromEntries(c.DEX)[id];
 const ui={berry:new Set(),ingredient:new Set(),skills:new Set(),target:'any',status:'any',min:0,maxPR:null,swap:false,...initial};
 const rows=[
   {id:'151',skill:8,berry:18,pr:98,swap:true,target:'skill',p:{ingredients:[1,1,1]}},
   {id:'151',skill:2,berry:18,pr:91,target:'total',p:{ingredients:[2,1,2]}},
   {id:'715',berry:15,pr:null,target:'ingA',p:{ingredients:[1,5,1]}}
 ];
 const key=c.DexPickers.skillKey;
 const filterRows=f=>rows.filter(r=>(!f.berry.size||f.berry.has(String(r.berry)))&&
   (!f.ingredient.size||r.p.ingredients.some(i=>f.ingredient.has(String(i))))&&
   (!f.skills.size||f.skills.has(key(r.id,r.skill))||f.skills.has(key(r.id)))&&
   (f.target==='any'||f.target===r.target)&&(!f.swap||r.swap)&&(!f.min||r.pr>=f.min)&&
   (f.maxPR==null||r.pr!==null&&r.pr<=f.maxPR)&&(f.status==='any'||(f.status==='rated')===(r.pr!==null)));
 c.BoxChoicePicker.open({anchor:{},tab,ui,filterRows,apply:p=>patch=p});
 const click=(pick,value='')=>handlers.click({target:{closest:()=>({dataset:{pick,value},scrollIntoView(){}})}});
 const count=id=>Number(config.html.split('data-pick="option" data-value="'+id+'"')[1].split('<small>')[1].split('</small>')[0]);
 return {html:config.html,click,count,ui,patch:()=>patch,search:value=>handlers.input({target:{value}}),
   shown:()=>nodes['.bf-skills'].innerHTML,total:()=>nodes['[data-pick=apply]'].textContent};
}

test('Berry & Type counts and applies one draft group without mutating the toolbar state',()=>{
 const f=fixture('berry',{berry:new Set(['15']),ingredient:new Set(['1'])});
 assert.equal((f.html.match(/data-pick="option"/g)||[]).length,18);
 assert.match(f.html,/img\/berry\/18.webp.*img\/type\/18.webp/);
 assert.equal(f.count('18'),2);
 f.click('option','18');
 assert.equal(f.total(),'Show 3 Pokémon');
 assert.deepEqual([...f.ui.berry],['15']);
 assert.equal(f.patch(),undefined);
 f.click('apply');
 assert.deepEqual(Object.keys(f.patch()),['berry']);
 assert.deepEqual([...f.patch().berry],['15','18']);
});
test('ingredient counts deduplicate slots, respect other filters and discard on Cancel',()=>{
 const f=fixture('ingredient',{berry:new Set(['18']),ingredient:new Set(['2'])},'zh');
 assert.equal(f.count('1'),2);
 assert.equal(f.count('2'),1);
 f.click('clear');
 assert.equal(f.total(),'查看 2 只');
 f.click('cancel');
 assert.equal(f.patch(),undefined);
 assert.deepEqual([...f.ui.ingredient],['2']);
});
test('Main Skills searches and groups preserve the staged picks; a helper matches once',()=>{
 const f=fixture('skills');
 f.click('option','8');f.click('group','strength');
 assert.match(f.shown(),/data-value="2"/);
 f.search('e4e');
 assert.match(f.shown(),/data-value="8"[^>]*aria-pressed="true"/);
 f.click('group','selected');
 assert.equal((f.shown().match(/data-pick="option"/g)||[]).length,1);
 f.click('option','8');
 assert.match(f.shown(),/No Main Skills selected/);
 f.click('group','');f.click('option','1004');f.click('option','8');
 assert.equal(f.total(),'Show 2 Pokémon');
 f.click('apply');
 assert.deepEqual([...f.patch().skills],['1004','8']);
});
test('Unrated preview and Apply both remove conflicting PR bounds and swap',()=>{
 const f=fixture('status',{min:95,maxPR:99,swap:true});
 assert.equal(f.count('missing'),1);
 f.click('option','missing');
 assert.equal(f.total(),'Show 1 Pokémon');
 f.click('apply');
 assert.deepEqual({...f.patch()},{status:'missing',min:0,maxPR:null,swap:false});
});
test('Primary target only submits one choice, including Any to clear',()=>{
 const f=fixture('target',{target:'skill'});
 f.click('option','total');f.click('option','any');
 assert.equal(f.total(),'Show 3 Pokémon');
 f.click('apply');
 assert.deepEqual({...f.patch()},{target:'any'});
});
