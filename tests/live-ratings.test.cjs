'use strict';
// Synthetic measurements only. Exercise the real planner, Box validator and views.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const scripts=['dex','production','img/box-art','yields','rating-plan','rating-results',
  'box-store','ratings-view','ratings'].map(name=>
    new vm.Script(readFileSync(require.resolve('../'+name+'.js'),'utf8'),{filename:name+'.js'}));

function device(storage=new Map()){
  const w=vm.createContext({uiText:{},document:{addEventListener(){}},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}});
  w.window=w;
  for(const script of scripts)script.runInContext(w);
  const {Ratings:view,BoxStore:store,RatingPlan,RatingResults,Production,YIELDS}=w;
  const helper=(id,fields={})=>store.helper({id,...Production.defaults(id),level:15,skillLevel:1,
    nature:'Modest',subSkills:[2,9,14,8,6],timesEvolved:0,...fields});
  function observe(p,indices){
    const {jobs}=RatingPlan.plan(p);
    for(const i of indices??jobs.keys()){
      const job=jobs[i];
      const rows=job.levels.map(level=>{
        const value=level+i+.125;
        return {level,pr:10*i,rank:'26.0 K',pool:'27.0 K',value,equivalent:value,peak:value+10,
          skillLevel:job.phase==='P2'?3:6,bestNature:'Sassy',bestSkillLevel:6,
          bestFoods:Production.defaults(job.id).ingredients.slice(0,level===50?2:3).map(k=>YIELDS[k-1].name),
          bestSkills:['Helping Bonus','Helping Speed M','Helping Speed S','Berry Finding S'].slice(0,level===70?4:3),
          measuredAt:'2030-01-02T15:04:05.000Z'};
      });
      p={...p,ratings:RatingResults.accept(p,job,rows)};
    }
    return p;
  }
  function replace(pokemon,remote=false){
    store.replace({...store.live,pokemon},{remote});
    view.refreshLive();
    return store.live.pokemon;
  }
  return {w,storage,store,view,helper,observe,replace};
}
function csv(view){
  const [head,...lines]=view.csv().split('\r\n').map(line=>
    Array.from(line.matchAll(/(?:^|,)"((?:""|[^"])*)"/g),m=>m[1].replaceAll('""','"')));
  assert.equal(lines.length,view.csvRowCount);
  return lines.map(line=>Object.fromEntries(head.map((label,i)=>[label,line[i]])));
}

test('new Berry measurements keep exact levels, forms and favorites on refresh and restart',()=>{
  const {view,helper,observe,replace,storage}=device();
  const original=helper('258');
  const [p]=replace([observe(original,[0,2])]);
  assert.equal(view.entry(p).row.pr,0);
  assert.equal(view.entry(p).record.name,'Mudkip');
  view.scenario({level:'70',metric:'total',fav:true,berryMode:'evolved',min:'80'});
  assert.equal(view.entry(p).row,undefined);
  assert.equal(view.entry(p).record.name,'Swampert');
  assert.equal(view.csvRowCount,4);
  const [next]=replace([observe(p,[1,3])],true);
  const item=view.entry(next);
  assert.equal(item.record.id,'260');
  assert.equal(item.row.level,70);
  assert.equal(item.row.pr,30);
  assert.equal(view.score(item,'gain'),1);
  assert.equal(view.includes(next,item),false);
  assert.match(view.ratingInfo(next),/Swampert · Main Skill MAX 6/);
  assert.match(view.ratingInfo(next),/data-section="best"/);
  assert.match(view.ratingInfo(next),/26\.0 K \/ 27\.0 K/);
  const rows=csv(view);
  assert.equal(rows.length,8);
  assert.equal(rows.filter(r=>r.Pokémon==='Swampert'&&r['Times Evolved']==='2').length,4);
  assert.ok(rows.every(r=>r['Box Pokémon']==='Mudkip'&&r['Box Times Evolved']==='0'&&
    r['Rating Target Equivalent']===r['Per day']&&r['Main Skill Lv.']==='6'&&r['Rating date']==='2030-01-02'));
  const reboot=device(storage);
  assert.equal(reboot.view.csv(),view.csv());
  assert.equal(reboot.view.entry(reboot.store.live.pokemon[0]).row.pr,0);
});

test('final Skills and natural Ingredients preserve sparse jobs and ordered target foods',()=>{
  const {view,helper,observe,replace}=device();
  const [ralts,squirtle]=replace([observe(helper('280',{mint:true})),observe(helper('7',{ingredients:[8,13,8]}))]);
  assert.equal(view.entry(ralts).metric,'skill');
  assert.match(view.ratingInfo(ralts),/Gardevoir · Final · Main Skill MAX 6/);
  assert.match(view.ratingInfo(ralts),/Neutralizing Mint/);
  assert.match(view.ratingInfo(squirtle),/Blastoise · Final · Natural skill level/);
  assert.equal(view.entry(squirtle).row.targetFood,'Soothing Cacao');
  view.scenario({metric:'total',fav:true});
  assert.equal(view.entry(ralts).row,undefined);
  view.scenario({level:'70'});
  assert.equal(view.entry(ralts).row.pr,20);
  view.scenario({level:'60',metric:'ingB'});
  assert.equal(view.entry(squirtle).row.skillLevel,3);
  view.scenario({metric:'ingA'});
  assert.equal(view.entry(squirtle).row,undefined);
  const rows=csv(view);
  assert.equal(rows.length,6);
  assert.equal(rows.filter(r=>r.Pokémon==='Gardevoir'&&r.Unit==='times/day'&&r.Mint==='true').length,2);
  assert.equal(rows.filter(r=>r.Unit==='ingredients/day'&&r['Target ingredient']==='Soothing Cacao'&&
    JSON.parse(r.Settings).mainSkillMode==='natural_after_evolution').length,2);
});

test('live observations stay isolated from lookalikes, stale builds and removed helpers',()=>{
  const {view,helper,observe,replace}=device();
  const p=helper('25');
  const [rated,twin,other]=replace([observe(p),p,{...p,timesEvolved:1}]);
  assert.equal(view.match(rated,'evolved').name,'Raichu');
  assert.equal(view.match(twin,'evolved'),undefined);
  assert.equal(view.match(other,'max'),undefined);
  assert.equal(view.match({...rated,timesEvolved:1},'max'),undefined);
  assert.throws(()=>replace([{...rated,timesEvolved:1}]),/invalid/);
  const [remaining]=replace([twin],true);
  assert.equal(view.match(rated,'max'),undefined);
  assert.equal(view.match(remaining,'max'),undefined);
  assert.equal(view.preview(),false);
  assert.equal(view.csvRowCount,0);
});

test('reinstalling the read-only archive never duplicates live rows or assumes unknown evolution counts',()=>{
  const {w,view,helper,observe,replace}=device();
  const p=helper('25'),legacy={...p};
  delete legacy.timesEvolved;
  const archive={BERRY_MAX_DATA:{date:'2030-01-01',settings:{mainSkillMode:'max'},source:'fixture',
    records:[{...legacy,no:1,name:'Pikachu',maxSkillLevel:6,foods:p.ingredients.map(i=>w.YIELDS[i-1].name),
      runs:[{metric:'total',level:50,fav:false,pr:99,value:11,skillLevel:6}]}]}};
  const original=JSON.stringify(archive);
  w.applyPrivateRatings(archive);
  const [old,explicit,measured]=replace([legacy,p,observe(p,[0])]);
  assert.equal(view.entry(old).row.pr,99);
  assert.equal(view.entry(explicit).row,undefined);
  assert.equal(view.entry(measured).row.pr,0);
  const expected=view.csv();
  for(let i=0;i<2;i++){
    w.applyPrivateRatings(archive);
    view.refreshLive();
    assert.equal(view.csvRowCount,3);
    assert.equal(view.csv(),expected);
  }
  assert.equal(JSON.stringify(archive),original);
  w.applyPrivateRatings(null);
  assert.equal(view.csvRowCount,2);
  assert.equal(view.entry(old).row,undefined);
  assert.equal(view.entry(measured).row.pr,0);
  replace([legacy]);
  assert.equal(view.csvRowCount,0);
});

test('a new group can complement a matched archived group without copying it into the Box',()=>{
  const {w,view,helper,observe,replace}=device();
  const seed=helper('258',{timesEvolved:undefined});
  const runs=[50,70].map(level=>({metric:'total',level,pr:95,value:12,fav:false,skillLevel:6}));
  const [p]=replace([observe(seed,[1])]);
  w.applyPrivateRatings({BERRY_MAX_DATA:{source:'fixture',records:[
    {...seed,no:1,name:'Mudkip',foods:seed.ingredients.map(i=>w.YIELDS[i-1].name),maxSkillLevel:6,runs}
  ]}});
  assert.equal(view.entry(p).row.pr,95);
  assert.equal(view.score(view.entry(p),'prgain'),10-95);
  assert.equal(view.entry(p).record.runs.length,4);
  assert.equal(p.ratings.groups.length,1);
  assert.equal(view.csvRowCount,4);
  w.applyPrivateRatings(null);
  assert.equal(view.entry(p).row,undefined);
  view.scenario({metric:'total',fav:true});
  assert.equal(view.entry(p).row.pr,10);
  assert.equal(view.csvRowCount,2);
});
