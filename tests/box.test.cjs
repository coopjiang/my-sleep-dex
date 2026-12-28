// node --test tests/box.test.cjs — no network, browser profile or game files required.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
global.window = global;
let saved = null;
global.localStorage = {getItem(){return saved},setItem(_,s){saved=s}};
for(const file of ['dex','yields','production','img/box-art','live-teams','box-store'])require('../'+file+'.js');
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
test('subskill slots preserve explicit gaps, all-cleared slots and legacy short lists',()=>{
 const lists=[[null,7,null,null,3],Array(5).fill(null),[6,7],[]];
 const snapshot=parse({pokemon:lists.map(subSkills=>({...one,subSkills}))});
 assert.deepEqual(parse(snapshot).pokemon.map(p=>p.subSkills),lists);
 for(const subSkills of [[6,null,6],[null,0],[null,'7'],[null,undefined],Array(2),Array(6).fill(null)]){
   assert.throws(()=>BoxStore.helper({...one,subSkills}),/invalid/);
 }
});
test('individual rating preferences are optional and only known metrics survive validation',()=>{
 const keys=['favorite','regular','berryCount','skill','ingA','ingB','fx-strength','fx-shards',
   ...YIELDS.map(f=>'food-'+f.id)];
 const data=parse({pokemon:[one,...keys.map(ratingKey=>({...one,ratingKey}))]});
 const [legacy,...helpers]=parse(data).pokemon;
 assert.equal(Object.hasOwn(legacy,'ratingKey'),false);
 assert.deepEqual(helpers.map(p=>p.ratingKey),keys);
 for(const ratingKey of [null,false,1,'','__proto__','food-0','food-01','food-999','fx-unknown','Favorite']){
   assert.throws(()=>BoxStore.helper({...one,ratingKey}),/invalid/);
 }
});
test('sleep minutes derive the ribbon at each boundary and never replace missing legacy time',()=>{
 const [legacy]=parse({pokemon:[{...one,ribbon:3}]}).pokemon;
 assert.equal(legacy.ribbon,3);
 assert.equal(Object.hasOwn(legacy,'sleepMinutes'),false);
 const edges=[[0,0],[1e8,4]];
 for(const [i,hours] of [200,500,1000,2000].entries())edges.push([hours*60-1,i],[hours*60,i+1]);
 for(const [sleepMinutes,ribbon] of edges){
   assert.equal(BoxStore.ribbonAt(sleepMinutes),ribbon);
   const p={...one,sleepMinutes};
   const [derived,explicit]=parse({pokemon:[p,{...p,ribbon}]}).pokemon;
   assert.equal(derived.ribbon,ribbon);
   assert.equal(derived.sleepMinutes,sleepMinutes);
   assert.deepEqual(explicit,derived);
   assert.throws(()=>BoxStore.helper({...p,ribbon:(ribbon+1)%5}),/invalid/);
 }
 for(const sleepMinutes of [null,-1,0.1,1e8+1,'12000',false]){
   assert.throws(()=>BoxStore.helper({...one,sleepMinutes}),/invalid/);
 }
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
test('registration dates retain the original calendar day across storage, backup and partial updates',async()=>{
 const pokemon=[one,{...one,registeredOn:'2024-02-29'},{...one,registeredOn:'2026-12-31',caughtAt:'2024-02-29T04:15+08:00'}];
 const {data}=await BoxStore.fromFile(file({pokemon}));
 BoxStore.replace(data);
 assert.deepEqual(JSON.parse(saved).live.pokemon.map(p=>p.registeredOn),[undefined,'2024-02-29','2026-12-31']);
 assert.deepEqual((await BoxStore.fromFile(file(BoxStore.live))).data.pokemon,data.pokemon);
 assert.deepEqual(parse({friendship:{2:5}}).pokemon,data.pokemon);
});
test('registration dates never fall back to catch, export or import dates',()=>{
 const invalid=[undefined,null,0,{},'','0000-01-01','2025-02-29','2026-04-31','2024-2-29','02/29/2024','2024-02-29T02:00Z'];
 const {pokemon}=parse({pokemon:invalid.map(registeredOn=>({...one,registeredOn,caughtAt:'2024-03-30T20:00:00Z'}))});
 assert.equal(pokemon.length,invalid.length);
 assert.ok(pokemon.every(p=>!Object.hasOwn(p,'registeredOn')&&p.caughtAt==='2024-03-30T20:00:00.000Z'));
});
test('catch times survive storage, backup and partial updates as UTC instants',async()=>{
 const pokemon=[one,{...one,caughtAt:'2024-02-29T04:15+08:00'},{...one,caughtAt:'2024-02-29T23:59:43.456Z'}];
 const expected=[undefined,'2024-02-28T20:15:00.000Z','2024-02-29T23:59:43.456Z'];
 const {data}=await BoxStore.fromFile(file({pokemon}));
 BoxStore.replace(data);
 assert.deepEqual(JSON.parse(saved).live.pokemon.map(p=>p.caughtAt),expected);
 const backup=await BoxStore.fromFile(file(BoxStore.live));
 assert.deepEqual(backup.data.pokemon,data.pokemon);
 assert.deepEqual(parse({friendship:{2:5}}).pokemon,data.pokemon);
});
test('missing or malformed catch times stay absent even when the backup has a date',()=>{
 const invalid=[undefined,null,0,{},'2000-01-01','2026-01-01T10:00','2026-02-29T12:34:56Z',
  '2026-04-31T12:00+08:00','2026-06-01T24:00Z','2026-01-01T09:60Z','2026-01-01T00:00+25:00'];
 const {pokemon}=parse({pokemon:invalid.map(caughtAt=>({...one,caughtAt}))});
 assert.equal(pokemon.length,invalid.length);
 assert.ok(pokemon.every(p=>!Object.hasOwn(p,'caughtAt')));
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
test('cooking edits validate known IDs, share the roster and survive old and partial imports',async()=>{
 const before=BoxStore.live,old=JSON.stringify(before);
 const defaults={levels:{simplechowder:1},bonuses:{1:0},pot:87};
 const settings={levels:{simplechowder:50,fancyapplecurry:70},bonuses:{1:0,10002:20},pot:74};
 const canonical={levels:{fancyapplecurry:70,simplechowder:50},bonuses:{10002:20},pot:74};
 let events=0;
 const unsubscribe=BoxStore.subscribe(()=>events++);
 assert.equal(BoxStore.saveCooking(defaults),false);
 assert.equal(BoxStore.saveCooking(settings),true);
 assert.equal(BoxStore.live.pokemon,before.pokemon);
 assert.equal(JSON.stringify(before),old);
 assert.equal(JSON.stringify(BoxStore.live.cooking),JSON.stringify(canonical));
 assert.deepEqual(JSON.parse(saved).live.cooking,canonical);
 assert.equal(BoxStore.saveCooking(canonical),false);
 for(const bad of [null,[],{pot:0},{pot:1.5},{pot:Number.MAX_SAFE_INTEGER+1},{bonuses:{1:96}},{bonuses:{8:10}},
   {levels:{unknown:10}},{levels:{simplechowder:0}},{levels:{simplechowder:71}},{levels:{simplechowder:'30'}},
   {favorites:[1,2,3]},JSON.parse('{"levels":{"__proto__":33}}')]){
   assert.throws(()=>BoxStore.saveCooking(bad));
 }
 assert.equal(events,1);
 const recovered=BoxStore.parse(old);
 assert.ok(recovered.preserved.includes('cooking'));
 assert.deepEqual(recovered.data.cooking,canonical);
 assert.deepEqual(parse({inventory:{2:4}}).cooking,canonical);
 const bundle=await BoxStore.fromFiles([file({pokemon:[one]}),file({inventory:{3:7}}),file({cooking:settings})]);
 assert.deepEqual(bundle.data.cooking,canonical);
 assert.deepEqual(bundle.data.inventory,{3:7});
 assert.equal(BoxStore.saveCooking(defaults),true);
 assert.ok(!('cooking' in BoxStore.live));
 assert.deepEqual(BoxStore.history[0].cooking,canonical);
 assert.equal(events,2);
 unsubscribe();
});
test('three restore points and concurrent-tab protection',()=>{
 for(let i=1;i<=5;i++)BoxStore.replace(parse({inventory:{1:i}}));
 assert.deepEqual(BoxStore.history.map(x=>x.inventory[1]),[4,3,2]);
 BoxStore.replace(BoxStore.history[0]);
 assert.equal(BoxStore.live.inventory[1],4);
 saved='other tab';
 assert.throws(()=>BoxStore.saveCooking({pot:70}),/Another tab/);
 assert.equal(BoxStore.live.cooking,undefined);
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

test('only supported per-Mew choices round trip through private Box serialization',()=>{
 require('../dex-mew.js');
 const mew={...one,id:'151',mainSkill:13,ingredients:[3,6,19],stats:undefined};
 const choices=['best',...Object.keys(DexMew.bySkill).map(Number)];
 const data=parse({pokemon:[mew,...choices.map(mewChoice=>({...mew,mewChoice}))]});
 const again=BoxStore.parse(JSON.stringify(data)).data;
 assert.deepEqual(again.pokemon.map(p=>p.mewChoice),[undefined,...choices]);
 assert.ok(again.pokemon.every(p=>p.mainSkill===13));
 assert.equal(parse({pokemon:[{...one,mewChoice:2}]}).pokemon[0].mewChoice,undefined);
 for(const mewChoice of [0,9999,'auto','2',13.5,{},null]){
  assert.throws(()=>parse({pokemon:[{...mew,mewChoice}]}));
 }
});
