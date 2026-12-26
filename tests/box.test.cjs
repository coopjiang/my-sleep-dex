// node --test tests/box.test.cjs — no network, browser profile or game files required.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
global.window = global;
let saved = null;
global.localStorage = {getItem(){return saved},setItem(_,s){saved=s}};
for(const file of ['dex','yields','production','img/box-art','box-store'])require('../'+file+'.js');
const base={format:'my-sleep-dex/1',date:'2000-01-01'};
const one={id:'1',level:1,nature:'Serious',skillLevel:1,subSkills:[6,7,13,2,3],ingredients:[9,12,9],stats:{yields:{9:7.4}}};
const file=fields=>new File([JSON.stringify({...base,...fields})],'test.json');
const parse=fields=>BoxStore.parse(JSON.stringify({...base,...fields})).data;

test('every supported nature has the correct stat changes, cancelled by a Mint',()=>{
 const groups={
  speed:['Adamant Brave Lonely Naughty','Bold Calm Modest Timid'],
  mood:['Bold Impish Lax Relaxed','Gentle Hasty Lonely Mild'],
  ingredient:['Mild Modest Quiet Rash','Adamant Careful Impish Jolly'],
  mainSkill:['Calm Careful Gentle Sassy','Lax Naive Naughty Rash'],
  exp:['Hasty Jolly Naive Timid','Brave Quiet Relaxed Sassy']
 };
 const changes=BoxStore.natures.map(nature=>[nature,Production.natureEffects({nature})]);
 for(const [stat,[up,down]] of Object.entries(groups)){
  const names=key=>changes.filter(([,effect])=>effect[key]===stat).map(([name])=>name).sort();
  assert.deepEqual(names('up'),up.split(' '));
  assert.deepEqual(names('down'),down.split(' '));
 }
 for(const nature of ['Bashful','Docile','Hardy','Quirky','Serious']){
  assert.deepEqual(Production.natureEffects({nature}),{});
 }
 assert.equal(Production.natureEffects({nature:'Unknown'}),undefined);
 for(const nature of [...BoxStore.natures,'Unknown']){
  assert.deepEqual(Production.natureEffects({nature,mint:true}),{});
 }
});

test('only the first sixteen bytes of an unsupported DB are checked',async()=>{
 const db={name:'system.db',slice(a,b){assert.equal(a,0);assert.equal(b,16);return new Blob(['not sqlite'])}};
 await assert.rejects(BoxStore.fromFile(db),/standard SQLite/);
 await assert.rejects(BoxStore.fromFile(new File(['SQLite format 3\0whatever'],'system.db')),/schema/);
 assert.equal(saved,null);
});
test('allowlisted fields only, with validation before persistence',()=>{
 const data=parse({pokemon:[{...one,custom:'<img>',stats:{yields:{9:2.1},extra:true}}],other:42});
 assert.equal(data.pokemon[0].custom,undefined);
 assert.deepEqual(data.pokemon[0].stats,{yields:{9:2.1}});
 assert.equal(data.other,undefined);
 for(const variant of [{level:0},{id:'__proto__'},{nature:'<svg>'},{skillLevel:300},{subSkills:[17]},{stats:{yields:{5:4}}},{mainSeeds:-1}]){
   assert.throws(()=>parse({pokemon:[{...one,...variant}]}));
 }
 assert.throws(()=>parse({pokemon:[],candy:[{family:[1],count:1},{family:[1],count:2}]}));
 assert.equal(saved,null);
});
test('importing multiple sections is atomic, preserves identical helpers and optional fields',async()=>{
 const batch=[file({pokemon:[one,one]}),file({inventory:{1:0,20:19}}),file({friendship:{1:15}}),file({candy:[{family:['1','2','3'],count:null}]})];
 const {data}=await BoxStore.fromFiles(batch);
 assert.equal(saved,null);
 assert.equal(BoxStore.rank(data.pokemon).groups[8].rows.length,2);
 await assert.rejects(BoxStore.fromFiles([batch[0],batch[0]]),/one update/);
 BoxStore.replace(data);
 assert.deepEqual(parse({friendship:{2:1}}).pokemon,data.pokemon);
 assert.deepEqual(parse({pokemon:[one]}).inventory,data.inventory);
 assert.deepEqual(parse(data),data);
 assert.equal(BoxStore.replace(data),false);
 assert.equal(BoxStore.history.length,0);
});
test('unknown Nature and missing slots retain recorded yields but are excluded from estimates',()=>{
 const people=parse({pokemon:[one,{...one,nature:'Unknown'},{...one,subSkills:[2]}]}).pokemon;
 assert.equal(BoxStore.rank(people,'stats').count,3);
 assert.equal(BoxStore.rank(people,'local').count,1);
 assert.equal(BoxStore.rank(people,'local',30).groups[11].rows[0].level,30);
 assert.equal(Production.estimate(one).yields[9].toFixed(2),'22.43');
 assert.deepEqual(Object.keys(Production.estimate(one).yields),['9']);
 assert.deepEqual(Object.keys(Production.estimate(one,30).yields),['9','12']);
});
test('three restore points and concurrent-tab protection',()=>{
 for(let i=1;i<=5;i++)BoxStore.replace(parse({inventory:{1:i}}));
 assert.deepEqual(BoxStore.history.map(x=>x.inventory[1]),[4,3,2]);
 BoxStore.replace(BoxStore.history[0]);
 assert.equal(BoxStore.live.inventory[1],4);
 saved='other tab';
 assert.throws(()=>BoxStore.replace(parse({inventory:{1:12}})),/Another tab/);
 assert.equal(BoxStore.live.inventory[1],4);
});
test('all mapped artwork files exist and species have editor options',()=>{
 assert.equal(Object.hasOwn(BOX_ART,'shiny'),false);
 assert.equal(fs.existsSync(__dirname+'/../img/shiny'),false);
 for(const [kind,d] of Object.entries(BOX_ART))for(const k of Object.keys(d))
   assert.ok(fs.existsSync(__dirname+'/../img/'+kind+'/'+k+'.webp'));
 for(const [id] of DEX)assert.equal(Production.options(id).filter(a=>a.length).length,3);
});
test('Recipe Preparer reader only accepts complete matching fields',()=>{
 const source=fs.readFileSync(__dirname+'/../tools/box-export/ingredients.js','utf8');
 const row={querySelectorAll(q){return q==='img'?cells.filter(e=>e.tagName==='IMG'):cells}};
 const fields={type:'text',getBoundingClientRect:()=>({width:20}),parentElement:{parentElement:row}};
 const cells=YIELDS.flatMap(f=>[{...fields,tagName:'IMG',src:'/images/ingredient/'+f.id+'.png'},{...fields,tagName:'INPUT',value:String(f.id)},{...fields,tagName:'INPUT',value:String(f.id)}]);
 const run=()=>vm.runInNewContext(source,{location:{origin:'https://pks.raenonx.cc',pathname:'/en/cooking/prepare'},document:{visibilityState:'visible',querySelectorAll:()=>[fields]},getComputedStyle:()=>({visibility:'visible'})});
 assert.equal(Object.keys(run().data.inventory).length,20);
 cells[2].value='12';
 assert.ok(run().error);
});

test('local production unlocks slot four at the same level as the Lv. 70 rating',()=>{
 const fourth={...one,subSkills:[9,10,15,7,8]};
 const other={...fourth,subSkills:[9,10,15,8,7]};
 const helps=(p,level)=>Production.estimate(p,level).helps;
 assert.equal(helps(fourth,69),helps(other,69));
 assert.ok(helps(fourth,70)>helps(other,70));
});
