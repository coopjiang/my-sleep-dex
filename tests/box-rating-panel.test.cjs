// Generated public-species helpers and a synthetic callback queue only.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function fixture(){
  const events={},calls=[],queue=new Map();
  let notify,visible,translations=0;
  const box={live:{pokemon:[]}};
  const c=vm.createContext({
    BoxStore:box,BoxPercentiles:{get(run){calls.push(run);return queue.get(run)},subscribe(fn){notify=fn}},
    document:{addEventListener(k,f){events[k]=f},querySelector:selector=>selector.includes('dialog[open]')?visible:null},
    localize(){translations++},uiText:{},icon:()=>'',Visual:{skill:()=>'',item:()=>''},
    monName:id=>c.DEX.find(([key])=>key===id)[1]
  });
  c.window=c;
  for(const name of ['dex','yields','img/box-art','production','rating-plan','ratings-view','dex-mew','dex-skill-output',
    'box-output-data','box-output','box-ranks','box-pool','box-rating-panel']){
    vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
  }
  const add=(id,extras={})=>{
    const p={...c.Production.defaults(id),id:String(id),nature:'Brave',level:35,subSkills:[2,8,7,15,12],
      ribbon:2,skillLevel:2,mint:false,...extras};
    box.live.pokemon.push(p);
    return p;
  };
  function mount(html,level='50'){
    const badge={},target={setAttribute(k,v){this[k]=v}},host={scrollTop:107};
    const button={dataset:{brpLevel:level},removeAttribute(){this.ready=true},querySelector:()=>badge};
    visible={
      dataset:{boxRating:html.match(/data-box-rating="(\d+)"/)[1]},innerHTML:html,
      closest:()=>host,contains:()=>true,querySelector:s=>s==='.brp-result'?target:null,
      querySelectorAll:()=>button.ready?[]:[button]
    };
    return {panel:visible,button,badge,target,host};
  }
  function control(kind,value){
    const input={dataset:{brpLevel:value},value,matches:()=>kind==='metric',hasAttribute:k=>k==='data-brp-'+kind};
    if(kind==='metric')events.change({target:input});
    else events.click({target:{closest:()=>input}});
  }
  return {c,add,calls,queue,mount,control,notify,hide:()=>{visible=null},translations:()=>translations,html:c.BoxRatingPanel.html};
}

test('The selected form and level are queued first and ratings never change the helper',()=>{
  const f=fixture(),p=f.add(25,{ingredients:[5,11,3]});
  const options={metric:'favorite',final:true,level:'50',keepRibbon:false,output:'regular'};
  const before=JSON.stringify(p);
  const markup=f.html(0,options);
  assert.equal(f.calls[0].id,'26');
  assert.equal(f.calls[0].level,50);
  assert.equal(f.calls[0].omitRibbon,true);
  assert.equal(f.calls[0].ribbon,0);
  assert.equal(f.calls.length,8);
  assert.deepEqual(f.calls.map(r=>r.level).sort((a,b)=>a-b),[10,25,30,35,50,60,70,80]);
  assert.equal((markup.match(/data-brp-level=/g)||[]).length,8);
  assert.equal((markup.match(/<option value=/g)||[]).length,8);
  assert.match(markup,/Raichu · Lv\. 50/);
  assert.match(markup,/value="favorite" selected/);
  assert.match(markup,/<h3>Rating<\/h3>/);
  assert.match(markup,/Rating…/);
  assert.doesNotMatch(markup,/brp-source|Local rating|RaenonX|calculat|measure/i);
  assert.doesNotMatch(markup,/rv-donut|Daily peak|undefined|NaN/);
  assert.equal(JSON.stringify(p),before);
  assert.equal(f.c.uiText.Rating,'个体评分');
  assert.equal(f.c.uiText['Rating…'],'评分中…');
  assert.equal(f.c.uiText['Using recorded slots only.'],'仅使用已记录的槽位。');
  assert.doesNotMatch(f.c.uiText['Missing nature treated as neutral.'],/计算/);
  assert.equal(f.html(1,options),'');
});

test('growth controls stay live after saving family inventory replaces the helper object',()=>{
  const f=fixture(),before=f.add(25),after=structuredClone(before);
  const {panel}=f.mount(f.html(0,{level:'50'}));
  f.c.BoxStore.live.pokemon[0]=after;
  f.c.BoxRatingPanel.rebind(before,after);
  f.control('level','70');
  assert.match(panel.innerHTML,/Pikachu · Lv\. 70/);
});

test('A real low-level model result displays exact rank, pool, peak and active build',()=>{
  const f=fixture(),p=f.add(3,{level:10,skillLevel:1});
  const run=f.c.BoxRanks.select(p,'now',false,'regular');
  const scores=f.c.BoxPool.rate(run);
  f.queue.set(run,scores);
  const markup=f.html(0,{level:'now',metric:'skill'});
  assert.ok(markup.includes('PR '+scores.skill.pr+'"'));
  assert.ok(markup.includes('#'+scores.skill.rank.toLocaleString('en-US')+' / '+scores.skill.pool.toLocaleString('en-US')));
  assert.ok(markup.includes(scores.skill.value.toFixed(3)));
  assert.ok(markup.includes(scores.skill.peak.toFixed(3)));
  assert.ok(markup.includes(scores.skill.best.nature));
  for(const id of scores.skill.best.subs)assert.ok(markup.includes(f.c.BOX_ART.subSkill[id]));
  for(const id of scores.skill.best.foods)assert.ok(markup.includes(f.c.YIELDS[id-1].name));
  assert.match(markup,/class="brp-best" open/);
  assert.doesNotMatch(markup,/data-brp-form/);
});

test('Zero percentiles, zero output, unavailable metrics, failed and invalid runs stay distinct',()=>{
  const f=fixture(),p=f.add(25);
  const run=f.c.BoxRanks.select(p,50,false,'regular');
  f.queue.set(run,{regular:{pr:0,rank:101,pool:100,peak:1000,value:0,best:{nature:'Quiet',subs:[],foods:[5],skillLevel:7}},ingB:null});
  const markup=f.html(0,{level:50});
  assert.match(markup,/aria-label="PR 0"/);
  assert.match(markup,/#101 \/ 100/);
  assert.match(markup,/>0\.00</);
  assert.match(markup,/Below all reference builds/);
  assert.match(f.html(0,{level:50,metric:'ingB'}),/No comparable output/);
  f.queue.set(run,null);
  assert.match(f.html(0,{level:50}),/Rating unavailable/);
  f.add(151,{ingredients:[],subSkills:[]});
  const missing=f.html(1,{level:50});
  assert.match(missing,/Missing build data/);
  assert.doesNotMatch(missing,/rv-donut|undefined|NaN/);
});

test('Level, form and metric changes are scoped to the active panel and preserve scroll',()=>{
  const f=fixture(),p=f.add(25);
  const {panel,host}=f.mount(f.html(0,{level:'50',final:false,metric:'regular',keepRibbon:true}));
  f.control('form');
  assert.match(panel.innerHTML,/Raichu · Lv\. 50/);
  assert.equal(f.calls.at(-1).ribbon,2);
  f.control('level','now');
  assert.match(panel.innerHTML,/Raichu · Lv\. 35/);
  f.control('metric','ingA');
  assert.match(panel.innerHTML,/value="ingA" selected/);
  assert.match(panel.innerHTML,/Natural Main Skill/);
  f.control('level','70');
  assert.match(panel.innerHTML,/Raichu · Lv\. 70/);
  assert.equal(host.scrollTop,107);
  assert.equal(p.id,'25');
  assert.equal(p.level,35);
});

test('Before level 30 only an empty B score gets the unlock hint, never a valid skill drop',()=>{
  const f=fixture();
  for(const id of [25,1]){
    const p=f.add(id,{level:10});
    const run=f.c.BoxRanks.select(p,'now',false,'ingB');
    f.queue.set(run,f.c.BoxPool.rate(run));
    const panel=f.html(id===25?0:1,{level:'now',metric:'ingB'});
    if(id===25){
      assert.match(panel,/Ingredient B unlocks at Lv\. 30/);
      assert.match(f.c.uiText['Ingredient B unlocks at Lv. 30.'],/食材 B 尚未解锁/);
    }else{
      assert.match(panel,/rv-donut/);
      assert.doesNotMatch(panel,/Ingredient B unlocks/);
    }
  }
});

test('Eevee and Slowpoke keep the Box form, All retains slots and Mew respects the chosen Box output',()=>{
  for(const id of [133,79]){
    const f=fixture();
    f.add(id);
    const markup=f.html(0,{level:50,final:true});
    assert.match(markup,/No branch selected/);
    assert.doesNotMatch(markup,/data-brp-form/);
    assert.ok(f.calls.every(run=>run.id===String(id)));
  }
  const f=fixture();
  f.add(151,{mainSkill:13,subSkills:[2],ingredients:[3],nature:'Unknown'});
  const best=f.html(0,{level:70,final:true,mew:'best',metric:'skill',output:'fx-shards'});
  assert.ok(f.calls.every(run=>run.effectSkill===6&&run.activeFoodSlots===1&&run.activeSubSkills===1));
  assert.match(best,/Using recorded slots only/);
  assert.match(best,/Missing nature treated as neutral/);
  assert.match(best,/Dream Shard Magnet S/);
  assert.match(f.html(0,{level:'now',mew:'saved'}),/Tasty Chance S/);
  assert.match(f.html(0,{level:'now',mew:'8'}),/Energy for Everyone S/);
});

test('Batch callbacks affect the currently open matching helper only',()=>{
  const f=fixture();
  f.add(25);
  const panel=f.mount(f.html(0,{level:50}));
  const run=f.calls[0];
  f.notify();
  assert.equal(panel.target.innerHTML,undefined);
  f.queue.set(run,{regular:{pr:42,rank:59,pool:100,value:10,peak:12,best:{nature:'Brave',subs:[7],foods:[5],skillLevel:7}}});
  f.notify();
  assert.equal(panel.badge.textContent,42);
  assert.equal(panel.target['aria-busy'],'false');
  assert.match(panel.target.innerHTML,/PR 42/);
  assert.equal(panel.host.scrollTop,107);
  f.notify();
  assert.equal(f.translations(),1);
  f.mount(f.html(0,{level:50}));
  f.html(0,{level:60}); // An older dialog is still in the DOM.
  const n=f.calls.length;
  f.notify();
  assert.equal(f.calls.length,n);
  f.mount(f.html(0,{level:50}));
  f.c.BoxStore.live.pokemon[0]={...f.c.BoxStore.live.pokemon[0]};
  const afterReplace=f.calls.length;
  f.notify();
  assert.equal(f.calls.length,afterReplace);
  f.hide();
  f.notify();
  assert.equal(f.calls.length,afterReplace);
});

test('A complete matched row takes precedence including its formatted counts and named peak slots',()=>{
  const f=fixture(),p=f.add(26);
  const saved={
    pr:64,rank:'105.8 K',pool:'1.3 M',value:62123.5,peak:85999.54,skillLevel:4,
    bestNature:'Jolly',bestSkills:['Berry Finding S','Helping Bonus','Helping Speed M'],
    bestFoods:['Fancy Apple','Warming Ginger'],bestSkillLevel:6,source:'measured'
  };
  const seen=[];
  f.c.BoxUI={savedScore(helper,run,metric,final,level){
    assert.equal(helper,p);
    assert.equal(run.id,'26');
    assert.equal(typeof level,'string');
    seen.push([metric,final,level]);
    if(level==='50')return saved;
  }};
  const markup=f.html(0,{level:'50',metric:'favorite',final:true});
  assert.deepEqual(seen[0],['favorite',true,'50']);
  assert.ok(seen.some(([,final,level])=>level==='now'&&final));
  assert.equal(f.calls.some(run=>run.level===50),false);
  assert.match(markup,/aria-label="PR 64"/);
  assert.match(markup,/#105\.8 K \/ 1\.3 M/);
  assert.match(markup,/>62,123\.50</);
  assert.match(markup,/>85,999\.54</);
  assert.match(markup,/Lv\. 4 \/ 7/);
  assert.match(markup,/Jolly<\/b><span> Lv\. 6/);
  for(const id of [8,2,7])assert.ok(markup.includes('img/subSkill/'+id+'.webp'));
  for(const id of [5,11])assert.ok(markup.includes('img/food/'+id+'.webp'));
  assert.doesNotMatch(markup,/data-brp-form|Below all reference|measured|RaenonX|calculat|brp-source/i);
  seen.length=0;
  f.html(0,{level:'now',metric:'skill',final:false});
  assert.deepEqual(seen[0],['skill',false,'now']);
});

test('Partial matches keep a saved zero while pending and fill only missing fields on completion',()=>{
  const f=fixture(),p=f.add(25);
  const row=Object.freeze({pr:0,value:0,rank:'8.1 K',bestNature:'Timid',bestFoods:['Fancy Apple','Fancy Apple']});
  f.c.BoxUI={savedScore:(_p,_r,_m,_f,level)=>level==='50'?row:undefined};
  const markup=f.html(0,{level:'50',metric:'regular'});
  assert.match(markup,/aria-busy="true"/);
  assert.match(markup,/aria-label="PR 0"/);
  assert.match(markup,/#8\.1 K \/ —/);
  assert.match(markup,/>0\.00</);
  assert.doesNotMatch(markup,/Rating…|undefined|NaN/);
  const view=f.mount(markup),run=f.c.BoxRanks.select(p,50,false,'regular');
  f.queue.set(run,{regular:{pr:99,rank:250,pool:204000,value:30000,peak:70100,
    best:{nature:'Brave',subs:[2,8,7],foods:[5,11],skillLevel:7}}});
  f.notify();
  assert.equal(view.badge.textContent,0);
  assert.equal(view.target['aria-busy'],'false');
  assert.match(view.target.innerHTML,/aria-label="PR 0"/);
  assert.match(view.target.innerHTML,/#8\.1 K \/ 204,000/);
  assert.match(view.target.innerHTML,/>70,100\.00</);
  assert.match(view.target.innerHTML,/Timid/);
  assert.match(view.target.innerHTML,/Helping Bonus/);
  assert.equal((view.target.innerHTML.match(/Fancy Apple/g)||[]).length,2);
  assert.doesNotMatch(view.target.innerHTML,/Warming Ginger|Brave|30,000/);
});

test('Invalid runs are skipped and unavailable names fall back to eligible icons',()=>{
  const f=fixture();
  f.add(151,{ingredients:[],subSkills:[]});
  let attempts=0;
  f.c.BoxUI={savedScore(p,run){
    attempts++;
    assert.ok(run);
    return {pr:32,rank:'<bad>',bestSkills:['Unavailable'],bestFoods:['Unknown slot']};
  }};
  f.html(0,{level:'now'});
  assert.equal(attempts,0);
  const p=f.add(25);
  const run=f.c.BoxRanks.select(p,10,false,'skill');
  f.queue.set(run,f.c.BoxPool.rate(run));
  const markup=f.html(1,{level:'10',metric:'skill'});
  assert.match(markup,/PR 32/);
  assert.match(markup,/img\/subSkill\/\d+\.webp/);
  assert.match(markup,/img\/food\/\d+\.webp/);
  assert.doesNotMatch(markup,/undefined|Unknown slot|<bad>/);
});

test('Standard output selections use the same metric, level and rating as the Box card',()=>{
  const f=fixture(),p=f.add(715);
  const sample={pr:86,value:12345.67,rank:42,pool:300,peak:18000};
  const seen=[];
  f.c.BoxUI={
    savedScore(){throw Error('The shared rating already resolved the saved row')},
    ratingScore(helper,run,key,final,level){
      assert.equal(helper,p);
      assert.equal(run.id,'715');
      assert.equal(final,true);
      assert.equal(typeof level,'string');
      seen.push([key,level]);
      return {score:sample,saved:key==='skill'?{pr:39,value:3.751}:undefined};
    }
  };
  for(const metric of ['regular','favorite','berry','berryCount','skill','ingA','ingB','food']){
    seen.length=0;
    const html=f.html(0,{level:'70',final:true,metric,output:metric});
    assert.equal(seen.length,8);
    assert.deepEqual(seen[0],[metric,'70']);
    assert.ok(seen.every(([key])=>key===metric));
    assert.ok(html.includes('value="'+metric+'" selected'));
    if(metric==='skill'){
      assert.match(html,/aria-label="PR 39"/);
      assert.match(html,/>3\.751</);
    }else{
      assert.match(html,/aria-label="PR 86"/);
      assert.match(html,/>12,345\.67</);
      assert.doesNotMatch(html,/PR 39/);
    }
  }
  assert.equal(f.calls.length,0);
});

test('A single ingredient remains selectable when switching levels, forms and metrics',()=>{
  const f=fixture(),p=f.add(25,{ingredients:[5,11,3]});
  const seen=[];
  f.c.BoxUI={ratingScore(helper,run,key,final,level){
    assert.equal(helper,p);
    seen.push([run.id,key,final,level]);
    return {score:key==='food-3'&&run.level>=60?{pr:0,rank:81,pool:81,value:1.23,peak:35.7}:null};
  }};
  const {panel}=f.mount(f.html(0,{level:70,metric:'food-3',output:'food-3'}));
  assert.match(panel.innerHTML,/value="food-3" selected>Fancy Egg/);
  assert.match(panel.innerHTML,/img\/food\/3\.webp/);
  assert.match(panel.innerHTML,/Natural Main Skill/);
  assert.match(panel.innerHTML,/aria-label="PR 0"/);
  f.control('level','50');
  assert.match(panel.innerHTML,/PR —/);
  assert.doesNotMatch(panel.innerHTML,/rv-donut/);
  f.control('metric','regular');
  assert.match(panel.innerHTML,/value="regular" selected/);
  f.control('form');
  f.control('metric','food-3');
  f.control('level','70');
  assert.match(panel.innerHTML,/aria-label="PR 0"/);
  assert.ok(seen.some(([id,key,final,level])=>id==='26'&&key==='food-3'&&final&&level==='70'));
  assert.equal(f.calls.length,0);
});

test('A skill effect starts at its own PR, shows unsupported levels as a dash, and survives asynchronous updates',()=>{
  const f=fixture();
  f.add(151,{mainSkill:6,ingredients:[3],subSkills:[2]});
  f.c.DexPickers={outputs:{shards:['Dream Shards','梦之碎片']}};
  let ready=false;
  f.c.BoxUI={ratingScore(p,run,key,final,level){
    if(key==='regular')return {score:{pr:89,value:140,peak:170,rank:1,pool:40}};
    assert.equal(key,'fx-shards');
    assert.equal(run.effectSkill,6);
    if(level!=='50')return {score:null};
    if(!ready)return {pending:true};
    return {score:{pr:34,value:27000,peak:39000,rank:20,pool:30}};
  }};
  const view=f.mount(f.html(0,{metric:'fx-shards',output:'fx-shards',mew:'6',level:'50'}));
  assert.match(view.panel.innerHTML,/value="fx-shards" selected>Main Skill · Dream Shards/);
  assert.equal(f.c.uiText['Main Skill · Dream Shards'],'主技能 · 梦之碎片');
  assert.match(view.panel.innerHTML,/Rating…/);
  ready=true;f.notify();
  assert.match(view.target.innerHTML,/aria-label="PR 34"/);
  assert.match(view.target.innerHTML,/>27,000\.00</);
  f.control('metric','regular');assert.match(view.panel.innerHTML,/PR 89/);
  f.control('metric','fx-shards');assert.match(view.panel.innerHTML,/PR 34/);
  f.control('level','now');
  assert.match(view.panel.innerHTML,/PR —/);
  assert.doesNotMatch(view.panel.innerHTML,/PR 89|rv-donut/);
  assert.equal(f.calls.length,0);
});

test('Unavailable special ratings never borrow another metric, including in standalone mode',()=>{
  const f=fixture();
  f.add(25);
  f.c.BoxUI={savedScore(){throw Error('Missing special ratings cannot inherit the ordinary result')}};
  for(const key of ['food-8','fx-berries']){
    const html=f.html(0,{level:50,metric:key,output:key});
    assert.match(html,/PR —/);
    assert.doesNotMatch(html,/rv-donut|Rating…/);
  }
  assert.equal(f.calls.length,0);
  f.c.DexPickers={outputs:{tasty:['Tasty chance','美味概率']}};
  f.c.BoxUI.ratingScore=()=>({score:{pr:21,value:1.5,peak:16,rank:70,pool:100}});
  const html=f.html(0,{level:50,metric:'fx-tasty',output:'fx-tasty'});
  assert.match(html,/1\.50 <span>pp<\/span>/);
  assert.match(html,/16\.00 <span>pp<\/span>/);
});


test('Fully Upgraded growth uses each projected level and never borrows the saved PR',()=>{
  const f=fixture(),p=f.add(25,{subSkills:[6,12,14,2,8]});
  const original=structuredClone(p);
  const model={...p,subSkills:[7,13,15,2,8]};
  const seen=[];
  const projected=(helper,level)=>{
    assert.equal(helper,p);
    seen.push(level);
    return level==='now'||Number(level)<50?p:model;
  };
  f.c.BoxUI={ratingScore(){assert.fail('saved ratings do not apply to an upgraded build')}};
  const upgraded=f.c.BoxRanks.select(model,'50',true,'regular');
  const base=f.c.BoxRanks.select(p,'50',true,'regular');
  f.queue.set(upgraded,{regular:{pr:98,value:90,peak:100,rank:3,pool:101}});
  f.queue.set(base,{regular:{pr:6,value:50,peak:100,rank:95,pool:101}});
  const {panel}=f.mount(f.html(0,{level:50,metric:'regular',final:true,projected}));
  assert.match(panel.innerHTML,/Fully Upgraded/);
  assert.match(panel.innerHTML,/Total Strength \(Regular\)/);
  assert.match(panel.innerHTML,/value="food">Ingredient Count/);
  assert.match(panel.innerHTML,/aria-label="PR 98"/);
  assert.ok(seen.includes('now')&&seen.includes('80'));
  assert.ok(f.calls.includes(upgraded));
  assert.ok(!f.calls.includes(base));
  f.control('level','now');
  assert.match(panel.innerHTML,/Raichu · Lv\. 35/);
  f.control('level','50');
  assert.match(panel.innerHTML,/aria-label="PR 98"/);
  assert.deepEqual(structuredClone(p),original);
});
