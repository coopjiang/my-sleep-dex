'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const scripts=['dex','production','img/box-art','yields','rating-plan','rating-results','box-store','ratings-view','ratings','auto-rate'].map(name=>
  new vm.Script(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),{filename:name+'.js'}));
function setup(storage=new Map()){
  const w=vm.createContext({uiText:{},Box:{isEditing:()=>false,applied(){}},
    document:{addEventListener(){},querySelector(){return null}},monName:id=>'species '+id,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}});
  w.window=w;
  for(const s of scripts)s.runInContext(w);
  const {AutoRate:api,BoxStore:store,Production,YIELDS}=w;
  function set(...pokemon){
    store.replace({...store.live,pokemon});
    w.Ratings.refreshLive();
  }
  function build(id,fields={}){
    return {id,...Production.defaults(id),level:10,skillLevel:1,nature:'Gentle',subSkills:[8,12,6,14,1],
      timesEvolved:0,stats:{yields:{}},exp:2,...fields};
  }
  function respond({jobs:[job],build}){
    const rows=job.levels.map(level=>({
      level,pr:0,value:1,rank:'90',pool:'90',peak:2,bestNature:'Gentle',bestSkillLevel:6,
      bestSkills:['Helping Speed M','Berry Finding S','Skill Trigger M','Ingredient Finder M'].slice(0,level===70?4:3),
      bestFoods:Production.defaults(job.id).ingredients.slice(0,level===50?2:3).map(k=>YIELDS[k-1].name),
      skillLevel:6,equivalent:1,measuredAt:'2031-04-03T00:00:00.000Z'
    }));
    return {format:'my-sleep-dex/rating-results/1',build,groups:[{job,rows}]};
  }
  return {w,api,store,set,build,respond,storage};
}
test('without a private service tasks are local and incomplete routes stay on hold',async()=>{
  const {api,w,set,build,store}=setup();
  set(build('25',{timesEvolved:undefined}),build('258'),build('133'),build('151'));
  assert.match(api.panel(0),/actual number of evolutions/);
  assert.match(api.panel(1),/0 \/ 8/);
  assert.match(api.panel(1),/No connected calculator/);
  assert.match(api.panel(2),/route on hold/);
  assert.match(api.panel(3),/All specialty/);
  await api.start(1);
  w.DexRatingService={measure(){assert.fail('unexpected job')}};
  for(const i of [0,2,3])assert.equal(api.start(i),undefined);
  assert.ok(store.live.pokemon.every(p=>!p.ratings));
});
test('new measurements are serialized, saved after each group, and resumable after a login failure',async()=>{
  const {w,storage,api,store,set,build,respond}=setup();
  set(build('25'),build('1'));
  let changes=0,calls=0;
  store.subscribe(()=>changes++);
  w.DexRatingService={async measure(req){
    assert.equal(req.format,'my-sleep-dex/rating-jobs/1');
    assert.deepEqual(Object.keys(req).sort(),['build','format','helper','jobs']);
    assert.equal(req.jobs.length,1);
    assert(!('stats' in req.helper||'ratings' in req.helper||'exp' in req.helper));
    calls++;
    if(calls===2)throw Object.assign(Error(),{code:'RAENONX_LOGIN_REQUIRED'});
    return respond(req);
  }};
  await Promise.all([api.start(0),api.start(0)]);
  assert.equal(calls,2);
  assert.equal(changes,1);
  assert.equal(store.live.pokemon[0].ratings.groups.length,1);
  assert.match(api.panel(0),/signed-in/);
  assert.match(api.panel(0),/2 \/ 8/);
  assert(!store.live.pokemon[1].ratings);
  const next=setup(storage);
  let active=0;
  next.w.DexRatingService={async measure(req){
    calls++;assert.equal(++active,1);
    await new Promise(resolve=>setImmediate(resolve));
    active--;return respond(req);
  }};
  await Promise.all([next.api.start(0),next.api.start(1)]);
  assert.equal(calls,6);
  assert.match(next.api.panel(0),/8 \/ 8/);
  assert.match(next.api.panel(1),/2 \/ 2/);
  assert.equal(next.w.Ratings.csvRowCount,10);
  assert.equal(next.api.start(0),undefined);
});
test('a response cannot attach to an edited or deleted helper, or replace another tab',async()=>{
  for(const action of ['edit','delete','other tab','wrong job','bad row','wrong build']){
    const {api,w,storage,store,set,build,respond}=setup();
    set(build('25'));
    w.DexRatingService={async measure(req){
      const reply=respond(req);
      if(action==='edit')set(build('25',{nature:'Brave'}));
      if(action==='delete')set();
      if(action==='other tab')storage.set(store.key,'external');
      if(action==='wrong job')reply.groups[0].job={...req.jobs[0],fav:true};
      if(action==='bad row')reply.groups[0].rows[0].equivalent=999;
      if(action==='wrong build')reply.build='different';
      return reply;
    }};
    await api.start(0);
    assert(!store.live.pokemon.some(p=>p.ratings),action);
    assert.equal(w.Ratings.csvRowCount,0);
    if(action==='other tab')assert.equal(storage.get(store.key),'external');
  }
});
