// Synthetic profiles only. Exercise the transaction boundary without a browser.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
function setup(id='196',overrides={}){
 const disk=new Map(),runs=[];
 const c=vm.createContext({
   document:{body:{dataset:{page:'dex'}},addEventListener(k,handler){this[k]=handler}},
   state:{},lang:'en',Ratings:{refreshLive(){}},uiText:{},
   localStorage:{getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)},
   setTimeout,clearTimeout,queueMicrotask,Math
 });
 c.window=c;
 for(const file of ['dex','yields','production','img/box-art','img/candy-art','rating-plan','rating-results',
   'dex-mew','dex-skill-output','box-output-data','box-output','box-ranks','box-store',
   'box-pool','box-percentiles','img/friend-badges','box-friendship','box']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+file+'.js'),'utf8'),c,{filename:file+'.js'});
 }
 const {Box,BoxStore:store,BoxRanks:ranks,BoxPercentiles:pr}=c;
 c.Worker=class {
   postMessage(run){
     runs.push(run);
     queueMicrotask(()=>{
       const data=c.fail?null:c.BoxPool.batch([run])[0];
       this.onmessage({data});
     });
   }
   terminate(){}
 };
 const initial={...c.Production.defaults(id),id,nature:'Adamant',level:24,subSkills:[6,8,7,15,12],skillLevel:2,...overrides};
 store.replace({...store.live,pokemon:[initial,{...initial,level:25}]});
 const get=()=>store.live.pokemon[0];
 const save=(patch,progress)=>Box.saveDetail(0,get(),{...get(),...patch},progress);
 return {c,disk,Box,store,ranks,pr,get,runs,save};
}

test('level and date updates preserve fixed results even across an implicit skill unlock',async()=>{
 const {c,store,get,save,runs,ranks}=setup('9',{subSkills:[7,11,8,10,12]});
 const previous=ranks.select(get(),60,false,'food');
 assert.equal(previous.naturalSkillLevel,3);
 assert.equal((await save({level:25})).rated,false);
 assert.equal(get().skillLevelAt,24);
 assert.equal(ranks.select(get(),60,false,'food'),previous);
 assert.equal((await save({registeredOn:'2025-01-02'})).rated,false);
 assert.equal(get().registeredOn,'2025-01-02');
 assert.equal(runs.length,0);
 const reloaded=store.sanitize(JSON.parse(c.localStorage.getItem(store.key)).live).pokemon[0];
 assert.equal(ranks.select(reloaded,60,false,'food').food,previous.food);
 assert.equal((await save({level:24})).rated,false);
 assert.equal(get().skillLevelAt,undefined);
});

function withCandy(){
 const ctx=setup(),{Box,get,store}=ctx;
 store.replace({...store.live,candy:[{family:['133','196','197'],count:45},{family:['151'],count:7}],
   friendship:{133:8,196:4,151:2}});
 const update=(fields,patch={},progress)=>Box.saveDetail(0,get(),{...get(),...patch},progress,
   {row:store.live.candy[0],count:store.live.candy[0].count,friendship:{},...fields});
 return {...ctx,update};
}

test('Candy, Friendship and level changes share one snapshot and keep existing ratings',async()=>{
 const {update,store,get,ranks,runs,disk}=withCandy();
 const before=store.live,score=ranks.select(get(),70,false,'regular');
 let commits=0;
 store.subscribe(()=>commits++);
 const result=await update({count:0,friendship:{196:0,197:6}},{level:30});
 assert.equal(commits,1);
 assert.equal(store.history[0],before);
 assert.equal(before.candy[0].count,45);
 assert.equal(before.friendship[196],4);
 assert.equal(result.rated,false);
 assert.equal(ranks.select(get(),70,false,'regular'),score);
 assert.equal(runs.length,0);
 const saved=JSON.parse(disk.get(store.key)).live;
 assert.deepEqual(saved.candy.map(row=>row.count),[0,7]);
 assert.deepEqual(saved.friendship,{133:8,196:0,197:6,151:2});
 assert.equal(saved.pokemon[0].level,30);
 assert.deepEqual(saved.pokemon[1],JSON.parse(JSON.stringify(before.pokemon[1])));
 for(const key of ['count','candy','friendship'])assert.ok(!Object.hasOwn(saved.pokemon[0],key));
 await update({count:null,friendship:{196:null}});
 assert.equal(store.live.candy[0].count,null);
 assert.deepEqual({...store.live.friendship},{133:8,197:6,151:2});
 assert.equal(commits,2);
 assert.equal(runs.length,0);
});

test('Candy page finds and edits other forms when only Friendship Levels were imported',()=>{
 const {c,Box,store}=setup();
 const names=Object.fromEntries(c.DEX);
 const events=(box,i,id)=>c.document.click({target:{closest:()=>({dataset:{box,i,id}})}});
 let contents;
 Object.assign(c,{names,bookText:String,monName:id=>names[id],pic:id=>'['+id+']',fmt:String,icon:()=>'',toolbar(){},render(){},
   Visual:{candy:()=>'',full:()=>'',meter:()=>''},matches:(...terms)=>terms.includes('Wigglytuff'),
   show:(title,html)=>{contents=html},dialog:{open:false},$:()=>({reportValidity:()=>true}),
   FormData:class{get(key){return ({candies:'','friend-39':'8','friend-40':'2','friend-174':'0'})[key]}}});
 store.replace({...store.live,candy:[],friendship:{39:8,40:1,174:0,151:2}});
 const before=store.live;
 events('tab','candy');
 const html=Box.view();
 assert.match(html,/1 kind of Candy</);
 assert.match(html,/Wigglytuff · Friendship Level 1[^]*Jigglypuff · Friendship Level 8[^]*Igglybuff · Friendship Level 0/);
 assert.doesNotMatch(html,/data-id="151"/);
 const index=html.match(/data-box="family" data-i="(\d+)"/)[1];
 events('family',index,'40');
 assert.match(contents,/class="fc-member" data-id="40"[^]*9 levels to Bronze/);
 assert.match(contents,/name="friend-40"[^>]*value="1"/);
 assert.equal(store.live,before);
 events('save-family',index);
 assert.deepEqual({...store.live.friendship},{39:8,40:2,174:0,151:2});
 assert.equal(store.live.candy.length,1);
 assert.equal(store.live.candy[0].count,null);
 assert.equal(before.candy.length,0);
});

test('family edits validate the row, ownership and bounds before launching a rating',async()=>{
 const {update,store,runs}=withCandy(),before=store.live;
 const change={subSkills:[6,8,7,15,2]};
 for(const fields of [{row:before.candy[1]},{count:1.5},{count:-1},{count:1e7+1},
   {friendship:{151:1}},{friendship:{151:null}},{friendship:{133:1e6+1}},{friendship:{196:-1}}]){
   await assert.rejects(update(fields,change),/Candy count/);
 }
 await assert.rejects(update({row:{...before.candy[0]}},change),/Box changed/);
 assert.equal(store.live,before);
 assert.equal(runs.length,0);
});

test('Add stages only the selected Candy family, even for an empty or partial inventory',async()=>{
 for(const partial of [false,true]){
   const {store,Box}=setup();
   const candy=partial?[{family:['151'],count:8},{family:['5','4'],count:17}]:[];
   store.replace({...store.live,candy,pokemon:[],friendship:{4:12}});
   const before=store.live,rows=store.candyRows();
   assert.equal(rows.length,110);
   assert.equal(new Set(rows.flatMap(r=>r.family)).size,260);
   const row=rows.find(r=>r.family.includes('6'));
   assert.equal(row.count,partial?17:null);
   assert.equal(before.candy.length,candy.length);
   const add=()=>Box.saveDetail(-1,undefined,Box.newHelper('6'),undefined,{row,count:0,friendship:{6:20}});
   await add();
   assert.equal(store.history[0],before);
   assert.deepEqual(JSON.parse(JSON.stringify(before.candy)),candy);
   assert.equal(store.live.pokemon.length,1);
   assert.deepEqual({...store.live.friendship},{4:12,6:20});
   const updated={family:partial?['5','4','6']:['4','5','6'],count:0};
   assert.deepEqual(JSON.parse(JSON.stringify(store.live.candy)),partial?[candy[0],updated]:[updated]);
   await assert.rejects(add(),/Box changed/);
   assert.equal(store.live.pokemon.length,1);
 }
});

test('no family edit leaks through an interrupted rating or a concurrent Box write',async()=>{
 const {update,c,store}=withCandy(),before=store.live;
 const change={subSkills:[6,8,7,15,2]},fields={count:99,friendship:{133:9}};
 c.fail=true;
 await assert.rejects(update(fields,change),/Rating did not finish/);
 assert.equal(store.live,before);
 c.fail=false;
 await assert.rejects(update(fields,change,({stage})=>{
   if(stage==='rating')store.replace({...store.live,friendship:{...store.live.friendship,133:10}});
 }),/Box changed/);
 assert.equal(store.live.candy[0].count,45);
 assert.equal(store.live.friendship[133],10);
 assert.deepEqual(store.live.pokemon[0],before.pokemon[0]);
 await assert.rejects(update({...fields,row:before.candy[0]}),/Box changed/);
});

test('Update waits for affected slots only and reuses the sibling and lower levels',async()=>{
 const {get,store,save,runs,ranks,pr}=setup();
 const before=get(),sibling=ranks.select(store.live.pokemon[1],70,false,'food');
 const events=[];
 const {rated}=await save({subSkills:[6,8,7,15,2]},step=>{
   if(['check','rating','save'].includes(step.stage))assert.equal(get(),before);
   events.push(step);
 });
 assert.equal(rated,true);
 assert.deepEqual(runs.map(r=>[r.id,r.level]),[['196',80]]);
 assert.equal(ranks.select(store.live.pokemon[1],70,false,'food'),sibling);
 assert.equal(pr.peek(ranks.select(get(),80,false,'skill')).skill.source,'model');
 assert.deepEqual(events.map(e=>e.stage),['check','rating','save','refresh','refresh']);
 assert.deepEqual(events.map(e=>e.done),[1,1,2,3,4]);
 assert.ok(events.every(e=>e.total===4));
 assert.equal(store.history[0].pokemon[0],before);
 assert.equal(get().subSkills[4],2);
});

test('illegal slots, duplicates and invalid dates never enter storage or a worker',async()=>{
 const {get,save,runs}=setup(),before=get();
 for(const patch of [{ingredients:[1,1,1]},{ingredients:[8,,8]},{subSkills:[8,8,7,15,12]},
    {registeredOn:'2025-02-29'},{id:'1'}]){
   await assert.rejects(save(patch),/Check the ingredient/);
   assert.equal(get(),before);
 }
 assert.equal(runs.length,0);
});

test('failure, retry and interrupted save preserve the original until the final write',async()=>{
 const {c,Box,store,get,save,disk,runs}=setup(),before=get(),change={subSkills:[6,8,7,15,2]};
 c.fail=true;
 await assert.rejects(save(change),/Rating did not finish/);
 assert.equal(get(),before);
 assert.equal(Box.saving,false);
 c.fail=false;
 const storage=disk.get(store.key);
 await assert.rejects(save(change,x=>{if(x.stage==='rating')disk.set(store.key,'other device')}),/Box changed/);
 assert.equal(get(),before);
 disk.set(store.key,storage);
 const write=c.localStorage.setItem;
 c.localStorage.setItem=()=>{throw Error('quota')};
 await assert.rejects(save(change),/Could not save/);
 assert.equal(get(),before);
 assert.equal(disk.get(store.key),storage);
 c.localStorage.setItem=write;
 await save(change);
 assert.equal(get().subSkills[4],2);
 assert.equal(runs.length,2);
});

test('shared requests deduplicate and a later successful result replaces a failed lookup',async()=>{
 const {c,pr,ranks,get,runs}=setup();
 const a=ranks.select(get(),10,false,'regular'),b={...a};
 c.fail=true;
 assert.equal(await pr.ensure(a),null);
 assert.equal(pr.get(a),null);
 c.fail=false;
 const [x,y]=await Promise.all([pr.ensure(b),pr.ensure({...a})]);
 assert.ok(x&&y);
 assert.equal(x,y);
 assert.equal(pr.get(a),x);
 assert.equal(runs.length,2);
 assert.equal(pr.pending,0);
});

test('skill edits and additions are capped without rewriting legacy imports',async()=>{
 const {save,store,Box,get,runs}=setup('196',{skillLevel:12});
 const cap=store.skillCap(get().id);
 await save({registeredOn:'2025-01-02'});
 assert.equal(get().skillLevel,12);
 for(const value of [0,1.5,cap+1]){
   await assert.rejects(save({skillLevel:value}),/Check the ingredient/);
   await assert.rejects(Box.saveDetail(-1,null,{...get(),skillLevel:value}),/Check the ingredient/);
 }
 assert.equal(get().skillLevel,12);
 assert.equal(runs.length,0);
 await save({skillLevel:cap});
 assert.equal(get().skillLevel,cap);
});

test('explicitly clearing all five levels updates production, keeps a sibling and persists the empty positions',async()=>{
 const {c,store,get,save,runs,ranks,pr}=setup();
 const sibling=store.live.pokemon[1],prior=ranks.select(sibling,50,false,'regular');
 assert.equal((await save({subSkills:Array(5).fill(null)})).rated,true);
 const empty=ranks.select(get(),50,false,'regular');
 assert.ok(empty.berryCount<prior.berryCount);
 assert.ok(Number.isInteger(pr.peek(empty).regular.pr));
 assert.deepEqual(Array.from(get().subSkills),[null,null,null,null,null]);
 assert.equal(ranks.select(store.live.pokemon[1],50,false,'regular'),prior);
 const count=runs.length;
 assert.equal((await save({ratingKey:'favorite',exp:10,sleepMinutes:59})).rated,false);
 const saved=store.sanitize(JSON.parse(c.localStorage.getItem(store.key)).live).pokemon;
 assert.equal(saved[0].ratingKey,'favorite');
 assert.deepEqual(Array.from(saved[0].subSkills),Array(5).fill(null));
 assert.equal(saved[1].ratingKey,undefined);
 assert.equal(ranks.select(get(),50,false,'favorite'),empty);
 await save({ratingKey:undefined});
 assert.equal(Object.hasOwn(get(),'ratingKey'),false);
 assert.equal(runs.length,count);
 await save({subSkills:[null,null,8,null,null]});
 assert.ok(runs.slice(count).every(r=>r.level>=50));
 assert.ok(ranks.select(get(),50,false,'regular').berryCount>empty.berryCount);
});

test('removing Skill Level Up cannot turn a missing skill into an extra evolution',async()=>{
 const {get,save,ranks}=setup('9',{level:35,skillLevel:2,subSkills:[7,11,8,10,12]});
 const before=Array.from(get().subSkills);
 const nat=level=>ranks.select(get(),level,false,'food').naturalSkillLevel;
 assert.equal(nat(10),1);
 assert.equal(nat(60),2);
 await save({subSkills:[7,null,8,10,12]});
 assert.equal(get().observedSkillBonus,1);
 assert.equal(nat(10),1);
 assert.equal(nat(60),1);
 await save({subSkills:before});
 assert.equal(get().observedSkillBonus,undefined);
 assert.equal(nat(60),2);
});

test('changing to a projected final reuses real cached scores and fills only cache misses',async()=>{
 const {get,pr,ranks,save,runs}=setup('247',{ribbon:2,timesEvolved:0,ratingKey:'ingA',exp:12,level:25});
 const p=get(),prior=JSON.stringify(p);
 const finals=ranks.scenarios(p).filter(x=>x.final&&x.keep).map(x=>x.run);
 for(const r of finals.slice(1))assert.ok(await pr.ensure(r));
 runs.length=0;
 const patch=ranks.formPatch(p,'248');
 assert.equal(JSON.stringify(p),prior);
 assert.equal(patch.timesEvolved,1);
 assert.equal(patch.skillLevel,3);
 await save(patch);
 assert.equal(get().id,'248');
 for(const k of ['mainSkill','type','berry','skillLevel','timesEvolved'])assert.equal(get()[k],patch[k]);
 for(const k of ['ribbon','exp','ratingKey','nature','level'])assert.equal(get()[k],p[k]);
 assert.deepEqual(get().ingredients,p.ingredients);
 assert.deepEqual(get().subSkills,p.subSkills);
 assert.deepEqual(runs.map(r=>r.level),[finals[0].level]);
 for(const {run} of ranks.scenarios(get()))assert.ok(pr.peek(run));
 assert.equal(ranks.formPatch(get(),'247').timesEvolved,0);
 await assert.rejects(save({...ranks.formPatch(get(),'247'),type:0}),/Check the ingredient/);
});

test('form choices respect actual evolution counts and caps, including incomplete older imports',()=>{
 const {get,ranks,store}=setup('247',{level:15,skillLevel:2});
 const p=get();
 assert.equal(ranks.formPatch(p,'248').timesEvolved,2);
 assert.equal(ranks.formPatch({...p,mainSeeds:1},'248').timesEvolved,1);
 assert.equal(ranks.formPatch({...p,timesEvolved:0},'248').timesEvolved,1);
 assert.equal(ranks.formPatch({...p,timesEvolved:1},'246').timesEvolved,0);
 const eevee={...p,id:'133',skillLevel:7};
 assert.equal(ranks.formPatch(eevee,'700').skillLevel,store.skillCap('700'));
 assert.throws(()=>ranks.formPatch(eevee,'247'));
});

test('crossing a Skill Level Up threshold before evolving gives the same count as saving level first',async()=>{
 const {Box,get,ranks,save}=setup('25',{level:20,skillLevel:2,subSkills:[8,11,7,15,12]});
 const base=get(),draft={...base,level:30};
 const inferred=p=>ranks.formPatch(p,'26').timesEvolved;
 assert.equal(inferred(base),2);
 assert.equal(inferred(Box.previewHelper(0,draft)),2);
 await save(draft);
 assert.equal(inferred(get()),2);
});

test('an Auto Mew edit uses the new level and effect, independently of its previous card metric',async()=>{
 const {c,get,ranks,save,runs}=setup('151',{level:32,ratingKey:'regular'});
 c.BoxUI={selectedRun:p=>ranks.select(p,p.level,false,p.ratingKey)};
 const patch={mewChoice:'best',level:60,ratingKey:'fx-heal'};
 await save(patch);
 const selected=c.BoxUI.selectedRun(get());
 assert.equal(selected.effectSkill,8);
 assert.deepEqual(runs.map(r=>[r.level,r.effectSkill]),[[60,8]]);
});

test('every Pokédex form starts at both level ones, with no inferred evolutions, Seeds or optional slots',async()=>{
 const {c,Box,store,ranks}=setup();
 const drafts=c.DEX.map(([id])=>Box.newHelper(id));
 assert.equal(drafts.length,260);
 const box=store.sanitize(JSON.parse(JSON.stringify({...store.live,pokemon:drafts})));
 for(const p of box.pokemon){
   assert.equal(p.nature,'Unknown',p.id);
   assert.ok(!p.levelUnknown&&!p.skillLevelUnknown,p.id);
   assert.deepEqual([p.level,p.skillLevel,p.timesEvolved,p.mainSeeds,p.subSeeds],[1,1,0,0,0],p.id);
   assert.equal(p.registeredOn,store.today(),p.id);
   assert.deepEqual(Array.from(p.subSkills),[null,null,null,null,null],p.id);
   assert.equal(p.ingredients.length,c.Production.profile(p.id).slots[0].length===1?1:0,p.id);
   assert.equal(!!ranks.select(p,'now',false,'regular'),!!p.ingredients.length,p.id);
 }
 for(const id of ['25','151','491','849','8001']){
   const {index}=await Box.saveDetail(-1,undefined,Box.newHelper(id));
   const added=store.live.pokemon[index];
   assert.equal(added.id,id);
   assert.equal(added.level,1);
   assert.equal(added.skillLevel,1);
   assert.equal(added.levelUnknown,undefined);
 }
});

test('favorites follow individual helpers, including identical builds, across edits, moves and reloads',async()=>{
 const {store,get,save,disk}=setup();
 store.replace({...store.live,pokemon:[get(),get()]});
 const before=store.live,history=store.history,other=store.live.pokemon[1];
 assert.equal(store.toggleFavorite(0),true);
 assert.equal(get().favorite,true);
 assert.equal(before.pokemon[0].favorite,undefined);
 assert.equal(store.live.pokemon[1],other);
 assert.equal(other.favorite,undefined);
 assert.equal(store.history,history);
 assert.equal(JSON.stringify(store.live),JSON.stringify(store.sanitize(store.live)));
 await save({level:25});
 assert.equal(get().favorite,true);
 store.replace({...store.live,pokemon:[other,get()]});
 store.reload();
 assert.equal(get().favorite,undefined);
 assert.equal(store.live.pokemon[1].favorite,true);
 assert.equal(store.toggleFavorite(1),false);
 assert.equal(Object.hasOwn(store.live.pokemon[1],'favorite'),false);
 assert.throws(()=>store.helper({...get(),favorite:'true'}));
 disk.set(store.key,'conflict');
 assert.throws(()=>store.toggleFavorite(0),/Another tab/);
 assert.equal(get().favorite,undefined);
});
