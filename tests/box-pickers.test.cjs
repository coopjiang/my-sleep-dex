// Picker sessions use synthetic records and a minimal modal facade. Only a
// callback patch may leave the sheet. No storage, account or network access.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const c=vm.createContext({uiText:{},document:{addEventListener(){}},lang:'zh',icon:()=>'',bookText:String,Visual:{item:String,skill:()=>''}});
c.window=c;
for(const file of ['dex','yields','img/box-art','production','rating-plan','dex-mew','dex-pickers',
  'box-output-data','box-ranks','box-store','box-names','box-pickers']){
  vm.runInContext(fs.readFileSync(require.resolve('../'+file+'.js'),'utf8'),c);
}
function sheet(field,{id='196',slot=0,i,lang='zh',...overrides}={}){
  c.lang=lang;
  const events={},changes=[],done={disabled:false};
  const steps={'.bp-skill-step output b':{},'[data-bp="skill-less"]':{},'[data-bp="skill-more"]':{}};
  const body={querySelector:key=>steps[key]??null,querySelectorAll:()=>[]};
  const host={append(){}};
  const dialog={dataset:{},setAttribute(){},addEventListener(k,fn){events[k]=fn},
    querySelector:q=>q==='.bp-content'?body:done,showModal(){this.open=true},
    close(){this.open=false;events.close()},remove(){}};
  c.document={querySelector:q=>q.includes('#modal')?host:dialog.open?dialog:null,createElement:()=>dialog};
  const draft={...c.Production.defaults(id),id,subSkills:[8,15,7,11,9],nature:'Calm',registeredOn:'2024-02-29',
    level:54,skillLevel:1,ribbon:0,ingredients:[...c.Production.defaults(id).ingredients],...overrides};
  const before=JSON.stringify(draft);
  c.BoxPickers.open({field,slot,i,draft,onApply:patch=>changes.push(structuredClone(patch))});
  function click(action,n){
    const target={dataset:{bp:action,value:n==null?undefined:String(n)},disabled:action==='done'&&done.disabled};
    events.click({target:{closest:()=>target},stopPropagation(){}});
    assert.equal(JSON.stringify(draft),before);
  }
  return {get html(){return body.innerHTML},get frame(){return dialog.innerHTML},changes,click,done,steps,body,input:target=>events.input({target})};
}

function ratings(){
  const listeners=new Set();
  const state={listeners,refresh(){for(const listener of [...listeners])listener()}};
  c.BoxPercentiles={subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}};
  c.BoxUI={ratingOptions(p,i){
    state.index=i;
    const skill={key:'skill',icon:'<img alt="Skill">',label:'Main Skill Triggers',value:'4.112',pr:state.pr,pending:state.pr==null};
    return {id:p.id,level:p.level,override:'Box · Total Strength (Regular)',groups:[
      {title:'',rows:[{...skill,key:'auto',label:'Auto'}]},
      {title:'Skills',rows:[skill,{key:'fx-strength',label:'Strength',value:'12,345.67',pr:0}]},
      {title:'Ingredients',rows:[{key:'ingB',label:'Ingredient B',value:'—',disabled:true}]}
    ]};
  }};
  return state;
}
test('per-card rating rows select a draft metric or remove it with Auto, only on Done',()=>{
  const r=ratings();
  const s=sheet('ratingKey',{lang:'en',i:12});
  assert.equal(r.index,12);
  assert.match(s.frame,/Card rating/);
  assert.match(s.html,/Box · Total Strength \(Regular\)[^]*Lv\. 54[^]*Per day/);
  assert.match(s.html,/data-value="auto" aria-pressed="true"[^]*Skills[^]*<img alt="Skill"><b>Main Skill Triggers<\/b>[^]*4\.112[^]*12,345\.67[^]*aria-label="PR 0"/);
  for(const k of ['ingB','fake'])s.click('rating',k);
  assert.match(s.html,/data-value="auto" aria-pressed="true"/);
  s.click('rating','fx-strength');
  assert.match(s.html,/data-value="fx-strength" aria-pressed="true"/);
  s.click('reset');
  assert.match(s.html,/data-value="auto" aria-pressed="true"/);
  s.click('rating','skill');
  assert.deepEqual(s.changes,[]);
  s.click('done');
  assert.deepEqual(s.changes,[{ratingKey:'skill'}]);
  assert.equal(r.listeners.size,0);
  const auto=sheet('ratingKey',{ratingKey:'skill'});
  assert.match(auto.frame,/卡片评分/);
  auto.click('rating','auto');
  auto.click('done');
  assert.deepEqual(auto.changes,[{ratingKey:undefined}]);
  const discard=sheet('ratingKey',{ratingKey:'skill'});
  discard.click('rating','auto');
  discard.click('discard');
  assert.deepEqual(discard.changes,[]);
  assert.equal(r.listeners.size,0);
});
test('late PRs update a scrolled rating picker without dropping selection or focus',()=>{
  const r=ratings();
  const s=sheet('ratingKey');
  s.click('rating','skill');
  assert.match(s.html,/aria-label="PR …"/);
  assert.equal(r.listeners.size,1);
  let focused=0;
  s.body.scrollTop=85;
  c.document.activeElement={dataset:{bp:'rating',value:'skill'}};
  s.steps['[data-bp="rating"][data-value="skill"]']={focus({preventScroll}){if(preventScroll)focused++}};
  r.refresh();
  assert.equal(focused,0);
  r.pr=99;r.refresh();
  assert.equal(focused,1);
  assert.equal(s.body.scrollTop,85);
  assert.match(s.html,/data-value="skill" aria-pressed="true"[^]*aria-label="PR 99"/);
  assert.equal(r.listeners.size,0);
  s.click('done');
  assert.deepEqual(s.changes,[{ratingKey:'skill'}]);
});

test('all 260 forms show only the IDs and quantities from their exact slot',()=>{
  for(const [id] of c.DEX){
    const slots=c.Production.profile(id).slots;
    for(const [slot,options] of slots.entries()){
      const {html}=sheet('ingredients',{id,slot});
      const shown=Array.from(html.matchAll(/data-bp="food" data-value="(\d+)"[^>]*>[^]*?<span>×(\d+)<\/span>/g),
        m=>[+m[1],+m[2]]);
      assert.deepEqual(shown,structuredClone(options),id+' slot '+slot);
    }
  }
  assert.deepEqual(structuredClone(c.Production.profile('196').slots),[[[8,1]],[[8,2],[13,1]],[[8,4],[13,2],[7,3]]]);
  assert.deepEqual(structuredClone(c.Production.profile('181').slots[2]),[[6,4],[3,4]]);
});
test('invalid choices are ignored and incomplete records gain only explicit food choices',()=>{
  const s=sheet('ingredients',{slot:1,ingredients:[8,13,7]});
  s.click('food',7);
  s.click('done');
  assert.equal(s.changes.length,0);
  const mew=sheet('ingredients',{id:'151',slot:1,ingredients:[3]});
  assert.match(mew.html,/data-bp="slot" data-value="2" aria-pressed="false" disabled/);
  mew.click('food',6);mew.click('done');
  assert.deepEqual(mew.changes,[{ingredients:[3,6]}]);
});
test('tapping an occupied skill navigates to its level without changing either slot',()=>{
  const s=sheet('subSkills',{slot:2});
  assert.equal((s.html.match(/data-bp="sub"/g)||[]).length,17);
  s.click('sub',8);
  assert.match(s.html,/data-bp="slot" data-value="0" aria-pressed="true"/);
  assert.match(s.html,/data-bp="sub" data-value="8" aria-pressed="true"/);
  assert.doesNotMatch(s.html,/bp-swap|确认互换|data-bp="swap"/);
  s.click('done');
  assert.equal(s.changes.length,0);
});
test('deselection saves an empty slot without shifting any other skill',()=>{
  const s=sheet('subSkills',{slot:2,lang:'en'});
  assert.doesNotMatch(s.frame,/Cancel|Tap Update|data-bp="cancel"/);
  assert.match(s.frame,/class="bp-finish"[^]*data-bp="discard">Discard[^]*data-bp="done">Done/);
  s.click('sub',7);
  assert.match(s.html,/data-bp="slot" data-value="2" aria-pressed="true"/);
  assert.match(s.html,/Lv. 50 · Empty/);
  assert.doesNotMatch(s.html,/data-bp="sub" data-value="7" aria-pressed="true"/);
  assert.equal(s.done.disabled,false);
  s.click('done');
  assert.equal(c.BoxPickers.active(),false);
  assert.deepEqual(s.changes,[{subSkills:[8,15,null,11,9]}]);
});
test('empty levels do not prevent navigating to an occupied level and selecting new skills',()=>{
  const s=sheet('subSkills',{slot:2,subSkills:[8,15,null,11,9]});
  s.click('sub',11);
  assert.match(s.html,/data-bp="slot" data-value="3" aria-pressed="true"/);
  assert.equal(s.done.disabled,false);
  s.click('sub',7);
  s.click('slot',2);
  s.click('sub',11);
  assert.equal(s.done.disabled,false);
  s.click('done');
  assert.deepEqual(s.changes,[{subSkills:[8,15,11,7,9]}]);
});
test('clear multiple slots and reselect in any order without losing the incoming draft',()=>{
  const s=sheet('subSkills',{slot:0});
  s.click('sub',8);s.click('sub',15);s.click('sub',15);
  assert.equal(s.done.disabled,false);
  s.click('sub',8);
  assert.equal(s.done.disabled,false);
  s.click('slot',0);s.click('sub',15);
  assert.equal(s.done.disabled,false);
  s.click('done');
  assert.deepEqual(s.changes,[{subSkills:[15,8,7,11,9]}]);
  const m=sheet('subSkills',{id:'151',slot:2,subSkills:[8,15]});
  m.click('sub',7);m.click('sub',7);
  assert.equal(m.done.disabled,false);
  m.click('done');
  assert.equal(m.changes.length,0);
});
test('all five levels can be cleared in one sheet, and each remaining level stays in position',()=>{
  const ids=[8,15,7,11,9];
  // All nonempty subsets, including clearing just the first or last slot.
  for(let mask=1;mask<32;mask++){
    const s=sheet('subSkills');
    const expected=ids.map((id,i)=>{
      if(!(mask&1<<i))return id;
      s.click('slot',i);s.click('sub',id);
      return null;
    });
    s.click('done');
    assert.deepEqual(s.changes,[{subSkills:expected}]);
  }
});
test('all levels remain independently editable on short and empty imports',()=>{
  for(const initial of [[],[8],[8,15],[null,15,null]]){
    const s=sheet('subSkills',{slot:4,id:'151',subSkills:initial});
    assert.match(s.html,/data-bp="slot" data-value="4" aria-pressed="true"/);
    assert.doesNotMatch(s.html,/data-bp="slot"[^>]*disabled/);
    s.click('sub',7);
    assert.equal((s.html.match(/bp-changed/g)||[]).length,1);
    s.click('done');
    const expected=[...initial,...Array(4-initial.length).fill(null),7];
    assert.deepEqual(s.changes,[{subSkills:expected}]);
  }
});
test('undoing a late slot leaves no changes or implicit entries on partial imports',()=>{
  for(const action of ['discard','done']){
    const s=sheet('subSkills',{slot:4,id:'491',subSkills:[2,null]});
    s.click('sub',9);
    if(action==='done')s.click('sub',9);
    assert.match(s.html,/data-bp="slot" data-value="4" aria-pressed="true"/);
    s.click(action);
    assert.equal(s.changes.length,0);
  }
});
test('reset restores the incoming draft and Discard never calls the parent',()=>{
  const s=sheet('subSkills',{slot:2});
  s.click('sub',6);s.click('reset');
  assert.match(s.html,/data-bp="sub" data-value="7" aria-pressed="true"/);
  s.click('sub',6);s.click('discard');
  assert.equal(s.changes.length,0);
});
test('calendar preserves civil dates, leap years and January rollover',()=>{
  const s=sheet('registeredOn',{lang:'en'});
  assert.match(s.html,/data-value="2024-02-29"[^>]+aria-pressed="true"/);
  s.click('prev');s.click('prev');
  assert.match(s.html,/data-value="2023-12-31"/);
  s.click('day','2023-12-31');s.click('done');
  assert.deepEqual(s.changes,[{registeredOn:'2023-12-31'}]);
});
test('Mew can select auto or a specific effect without editing its recorded main skill',()=>{
  for(const value of ['best',13]){
    const s=sheet('mainSkill',{id:'151',lang:'en'});
    assert.equal((s.html.match(/data-bp="mew"/g)||[]).length,13);
    s.click('mew',value);s.click('done');
    assert.deepEqual(s.changes,[{mewChoice:value}]);
  }
});
test('nature choices follow the actual form regardless of recorded Mint',()=>{
  for(const [id,count] of [['196',25],['849',13],['8001',12]]){
    const s=sheet('nature',{id,mint:true});
    const buttons=s.html.match(/<button [^>]+data-bp="nature"[^>]*>/g);
    assert.equal(buttons.length,25);
    assert.equal(buttons.filter(b=>!b.includes('disabled')).length,count);
  }
});

test('native skill controls have the correct cap and disabled buttons across the catalog',()=>{
  for(const [id] of c.DEX){
    const cap=c.BOX_OUTPUT_DATA.species[id][2];
    const field='mainSkill';
    const low=sheet(field,{id,skillLevel:1,lang:'en'}),high=sheet(field,{id,skillLevel:cap});
    assert.match(low.html,/data-bp="skill-less"[^>]* disabled/);
    assert.match(high.html,/data-bp="skill-more"[^>]* disabled/);
    assert.ok(low.html.includes('<small> / '+cap+'</small>'));
    assert.doesNotMatch(low.html,/data-bp-key="skillLevel"|MAX ratings|<div class="bp-note">/);
    low.click('skill-less');low.click('done');
    high.click('skill-more');high.click('done');
    assert.equal(low.changes.length+high.changes.length,0);
  }
});
test('skill buttons step by one, respect the draft and still allow Reset or Discard',()=>{
  const s=sheet('mainSkill',{skillLevel:2});
  s.click('skill-less');
  assert.equal(s.steps['.bp-skill-step output b'].textContent,1);
  assert.ok(s.steps['[data-bp="skill-less"]'].disabled);
  s.click('skill-more');s.click('skill-more');
  assert.equal(s.steps['.bp-skill-step output b'].textContent,3);
  assert.equal(s.changes.length,0);
  s.click('reset');s.click('done');
  assert.equal(s.changes.length,0);
  const canceled=sheet('mainSkill',{skillLevel:2});
  canceled.click('skill-more');canceled.click('discard');
  assert.equal(canceled.changes.length,0);
  const mew=sheet('mainSkill',{id:'151',mewChoice:8,skillLevel:7});
  assert.match(mew.html,/bp-skill-step[^]*data-bp="mew"/);
  mew.click('skill-more');
  assert.ok(mew.steps['[data-bp="skill-more"]'].disabled);
  mew.click('mew',13);
  mew.click('done');
  assert.deepEqual(mew.changes,[{skillLevel:8,mewChoice:13}]);
});

function inputFields(s,values){
  const controls=Object.entries(values).map(([bpKey,value])=>({
    dataset:{bpKey},value:String(value),reportValidity(){return true}
  }));
  s.body.querySelectorAll=q=>q==='[data-bp-key]'?controls:[];
  for(const input of controls)s.steps['[data-bp-key="'+input.dataset.bpKey+'"]']=input;
}

test('level steps and presets preserve the EXP input and evolution selection',()=>{
  const s=sheet('level',{lang:'en',exp:18,timesEvolved:0});
  assert.match(s.html,/data-bp-key="exp" value="18"[^]*data-bp-key="timesEvolved"/);
  assert.doesNotMatch(s.html,/mainSeeds|subSeeds|ribbon/);
  assert.doesNotMatch(sheet('level',{id:'151'}).html,/timesEvolved/);
  s.steps['[data-bp="less"]']={};
  s.steps['[data-bp="more"]']={};
  inputFields(s,{level:54,exp:350,timesEvolved:1});
  s.click('level',70);s.click('less');s.click('less');s.click('more');s.click('done');
  assert.deepEqual(s.changes,[{level:69,exp:350,timesEvolved:1}]);
});
test('both seed counts share one sheet, with zero and missing treated separately',()=>{
  const s=sheet('seeds',{slot:1,mainSeeds:4});
  assert.match(s.html,/mainskillseed[^]*data-bp-key="mainSeeds" value="4"[^]*subskillseed[^]*data-bp-key="subSeeds"/);
  inputFields(s,{mainSeeds:'',subSeeds:0});
  s.click('done');
  assert.deepEqual(s.changes,[{mainSeeds:undefined,subSeeds:0}]);
});
function sleepSheet(draft={}){
  const s=sheet('ribbon',draft);
  const time=(bpTime,value,max)=>({
    value,max,dataset:{bpTime},get validity(){return {valid:+this.value<=this.max&&+this.value>=0&&Number.isInteger(+this.value)}},
    reportValidity(){return this.validity.valid}
  });
  const total=draft.sleepMinutes;
  const h=time('hours',total==null?'':String(Math.floor(total/60)),1666666);
  const m=time('minutes',total==null?'':String(total%60),59);
  s.steps['[data-bp-time="hours"]']=h;
  s.steps['[data-bp-time="minutes"]']=m;
  s.body.querySelectorAll=q=>q==='[data-bp="ribbon"]'?[0,1,2,3,4].map(n=>({dataset:{value:n},setAttribute(k,v){if(v==='true')s.active=n}})):[];
  s.time=(hours,minutes)=>{h.value=String(hours);m.value=String(minutes);s.input(m)};
  return s;
}
test('Hours Slept derives ribbons at exact minute boundaries and rejects invalid inputs',()=>{
  for(const [i,hours] of [200,500,1000,2000].entries()){
    const s=sleepSheet();
    s.time(hours-1,59);
    assert.equal(s.active,i);
    s.time(hours,0);
    assert.equal(s.active,i+1);
    s.click('done');
    assert.deepEqual(s.changes,[{ribbon:i+1,sleepMinutes:hours*60}]);
  }
  const s=sleepSheet();
  for(const [h,m] of [[10,60],[-1,0],[0,0.5],[1666666,41]]){
    s.time(h,m);s.click('done');assert.equal(s.changes.length,0);
  }
  s.time(1666666,40);s.click('done');
  assert.deepEqual(s.changes,[{ribbon:4,sleepMinutes:1e8}]);
});
test('manual ribbons never invent hours, and only a conflicting choice removes a measured time',()=>{
  const legacy=sleepSheet({ribbon:3});
  assert.match(legacy.html,/data-bp-time="hours" value=""[^]*data-bp-time="minutes" value=""/);
  legacy.click('done');
  assert.deepEqual(legacy.changes,[]);
  const s=sleepSheet({ribbon:1,sleepMinutes:12001});
  s.click('ribbon',1);s.click('done');
  assert.deepEqual(s.changes,[]);
  const other=sleepSheet({ribbon:1,sleepMinutes:12001});
  other.click('ribbon',2);other.click('done');
  assert.deepEqual(other.changes,[{ribbon:2,sleepMinutes:undefined}]);
  const cleared=sleepSheet({ribbon:1,sleepMinutes:12001});
  cleared.click('clear-time');cleared.click('done');
  assert.deepEqual(cleared.changes,[{sleepMinutes:undefined}]);
  const zero=sleepSheet();
  zero.time(0,0);zero.click('done');
  assert.deepEqual(zero.changes,[{sleepMinutes:0}]);
});

test('ingredient picker uses the active slot and exact portions without instruction bars',()=>{
  for(const lang of ['en','zh']){
    const s=sheet('ingredients',{lang,slot:1,level:15,ingredients:[8,8,7]});
    assert.match(s.html,/data-bp="slot" data-value="0" aria-pressed="false" disabled/);
    assert.match(s.html,/data-bp="slot" data-value="1" aria-pressed="true"/);
    assert.match(s.html,/role="group" aria-label="Lv. 30"/);
    s.click('food',13);
    assert.doesNotMatch(s.frame+s.html,/bp-note|bp-live|Fixed|Editing|Previous|per help|Tap Update|Locked|固定|正在修改|原配置|未解锁|每次帮忙|回到详情/);
    s.click('done');
    assert.deepEqual(s.changes,[{ingredients:[8,13,7]}]);
  }
});


test('nature picker uses the game’s stat names in both languages',()=>{
 const en=sheet('nature',{lang:'en'});
 assert.match(en.html,/alt="Ingredient finding"/);
 assert.match(en.html,/alt="Main skill chance"/);
 assert.doesNotMatch(en.html,/>Food</);
 const zh=sheet('nature',{lang:'zh'});
 assert.match(zh.html,/alt="主技能发动几率"/);
 assert.match(zh.html,/alt="食材发现率"/);
});
