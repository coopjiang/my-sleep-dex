// Exercise the real filter dialog with synthetic helpers and no browser profile.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function fixture(lang='en',storage=new Map()){
 const head={},body={},apply={},counts={},handlers={},events={},strip={querySelectorAll:()=>[],querySelector:()=>null},gallery={};
 const background=[{inert:false},{inert:true}];
 let gestures;
 const sheet={
   classList:{contains:k=>sheet.className.split(' ').includes(k),remove(){sheet.className=''}},
   showModal(){this.open=true},close(){this.open=false;handlers.close()},
   replaceChildren(){body.innerHTML=head.innerHTML=''},
   addEventListener(k,fn){handlers[k]=fn},
   querySelector(s){return ({'.bq-gallery':gallery,'.bf-head':head,'.bf-body':body,'[data-bf=apply]':apply})[s]||{}},
   querySelectorAll(s){
     if(s!=='[data-count]')return [];
     return Array.from(body.innerHTML.matchAll(/data-count="([^"]+)"/g),([,k])=>
       counts[k]={dataset:{count:k},closest:()=>null});
   }
 };
 const c=vm.createContext({
   document:{getElementById:()=>sheet,querySelector:()=>strip,querySelectorAll:()=>background,
     addEventListener(k,fn,capture){events[k+(capture?'Capture':'')]=fn},
     removeEventListener(k,fn,capture){delete events[k+(capture?'Capture':'')]}},
   scrollY:175,scrollTo({top}){c.scrollY=top},addEventListener(k,fn){events['window-'+k]=fn},
   BoxFilterReorder:{bind(root,opts){gestures=opts}},lang,uiText:{},tr:s=>s,
   localStorage:{
     getItem:key=>storage.get(key)??null,
     setItem:(key,value)=>storage.set(key,String(value)),
     removeItem:key=>storage.delete(key)
   },
   icon:()=>'',Visual:{skill:()=>'',item:()=>''},bookText:String
 });
 c.window=c;
 for(const name of ['dex','yields','production','img/box-art','dex-mew','dex-pickers','box-filters'])
   vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
 c.food=c.YIELDS;c.monName=id=>Object.fromEntries(c.DEX)[id];
 const helpers=[
   {id:'151',skill:2,berry:18,pr:97,p:{ingredients:[1,1,1]}},
   {id:'151',skill:8,berry:18,pr:82,p:{ingredients:[2,1,2]}},
   {id:'715',skill:2,berry:15,pr:75,p:{ingredients:[5,1,1]}}
 ];
 const resetFilters=()=>({maxPR:null,berry:new Set(),ingredient:new Set(),status:'any',target:'any',bfs:false,swap:false,min:0,skills:new Set()});
 const ui={...resetFilters(),shiny:false,level:'70',sort:'dex'};
 const match=c.DexPickers.skillKey;
 const filterRows=f=>helpers.filter(r=>(!f.min||r.pr>=f.min)&&(f.maxPR==null||r.pr<=f.maxPR)&&(!f.berry.size||f.berry.has(String(r.berry)))&&
  (!f.ingredient.size||r.p.ingredients.some(id=>f.ingredient.has(String(id))))&&
  (!f.skills.size||f.skills.has(match(r.id,r.skill))||f.skills.has(match(r.id))));
 const open=(tab='')=>c.BoxFilters.open({ui,filterRows,resetFilters,tab,apply:patch=>Object.assign(ui,patch)});
 const edit=()=>{
   if(sheet.open)sheet.close();
   strip.outerHTML=c.BoxFilters.bar(ui);
   gestures.start('pr');
 };
 const action=(bq,widget)=>events.click({target:{closest:()=>({dataset:{bq},closest:()=>({dataset:{widget}})})}});
 const range=pr=>{c.BoxPrRange={open:({apply})=>apply(pr)};action('pr','pr')};
 const outside=()=>{
   const flags=[];
   events.clickCapture({target:{closest:()=>null},preventDefault(){flags.push('prevent')},stopImmediatePropagation(){flags.push('stop')}});
   return flags;
 };
 const add=id=>{action('add');press('pin',id)};
 const shortcut=id=>Object.assign(ui,c.BoxFilters.change(ui,id));
 const press=(bf,value='')=>handlers.click({target:{closest:()=>({dataset:{bf,value:String(value)}})}});
 open();
 return {ui,open,edit,action,add,range,outside,background,strip,gestures,gallery,handlers,shortcut,press,head,body,sheet,helpers,events,c,filters:c.BoxFilters,count:k=>parseInt(counts[k].textContent),total:()=>parseInt(apply.textContent.match(/\d+/)[0]),update:c.BoxFilters.update};
}

test('Box combines all 18 berry/type pairs and counts a helper once per ingredient',()=>{
 const {press,body,count,total,ui}=fixture();
 press('tab','berry');
 assert.equal(body.innerHTML.match(/data-bf="berry"/g).length,18);
 assert.doesNotMatch(body.innerHTML,/data-bf="type"/);
 for(let i=1;i<=18;i++){
   const btn=body.innerHTML.split('data-bf="berry" data-value="'+i+'"')[1].split('</button>')[0];
   assert.ok(btn.includes('img/berry/'+i+'.webp')&&btn.includes('img/type/'+i+'.webp'));
 }
 press('berry',15);
 assert.equal(count(15),1);assert.equal(count(18),2);
 press('tab','ingredient');
 assert.equal(count(1),1);
 press('ingredient',1);
 press('tab','berry');press('berry',15);
 press('tab','ingredient');
 assert.equal(count(1),3);assert.equal(count(2),1);
 assert.equal(total(),3);
 press('apply');
 assert.deepEqual([...ui.ingredient],['1']);assert.equal(ui.berry.size,0);
});

const quickKey='my-sleep-dex.box.quick-filters';
test('scroll locking is scoped to editing and lets the popup scroll',()=>{
 const {edit,events,c,action}=fixture();
 edit();
 let blocked=0;
 for(const inside of [true,false]){
   events.touchmoveCapture({cancelable:true,touches:[{}],target:{closest:()=>inside},preventDefault(){blocked++}});
   assert.equal(blocked,inside?0:1);
 }
 c.scrollY=305;events['window-scroll']();
 assert.equal(c.scrollY,175);
 action('cancel');
 assert.equal(events.touchmoveCapture,undefined);
 c.scrollY=250;events['window-scroll']();
 assert.equal(c.scrollY,250);
});
test('the Box has editable controls outside the dialog, which contains neither Quick nor the two notes',()=>{
 const {head,body,ui,filters,shortcut,open}=fixture();
 const bar=filters.bar(ui);
 assert.match(bar,/data-v="pr"[^]*PR ≥ 90[^]*data-v="bfs"[^]*data-v="berry"/);
 assert.doesNotMatch(bar,/edit-quick|bq-customize|data-bq="add"|data-bq="remove"/);
 assert.match(bar,/aria-keyshortcuts="F2 Shift\+F10"/);
 assert.doesNotMatch(bar,/data-v="shiny"/);
 assert.match(head.innerHTML,/>General<\/button>/);
 assert.doesNotMatch(head.innerHTML+body.innerHTML,/Quick|Match any within a group|By specialty ·|data-bf="edit-quick"/);
 assert.match(head.innerHTML,/<div class="bf-chips"><\/div>/);
 shortcut('pr');shortcut('bfs');open();
 assert.match(head.innerHTML,/Remove PR ≥ 90/);
 assert.match(body.innerHTML,/data-value="90"[^>]*aria-pressed="true"/);
 assert.match(body.innerHTML,/data-bf="bfs"[^>]*aria-pressed="true"/);
 shortcut('pr');shortcut('bfs');
 assert.deepEqual([ui.min,ui.bfs],[0,false]);
});

test('removing every shortcut keeps an Add entry and all underlying filters',()=>{
 const {body,action,count,edit,open,filters,ui}=fixture();
 edit();
 for(const k of ['pr','bfs','berry'])action('remove',k);
 action('done');
 assert.match(filters.bar(ui),/data-bq="add"/);
 assert.doesNotMatch(filters.bar(ui),/data-cx="shortcut"/);
 open();
 for(const k of ['min','bfs','shiny','target','status','swap'])assert.ok(body.innerHTML.includes('data-bf="'+k+'"'));
 assert.equal(count('80'),2);
});

test('old custom layouts keep their order and invalid or duplicate shortcut IDs never render',()=>{
 const storage=new Map([[quickKey,JSON.stringify({items:['shiny','shiny','ingredient:999','skills:<bad>','berry:15'],showOnBox:true})]]);
 const {ui,filters}=fixture('en',storage);
 const html=filters.bar(ui);
 assert.equal(html.match(/data-v="shiny"/g).length,1);
 assert.match(html,/data-v="shiny"[^]*data-v="berry"/);
 assert.doesNotMatch(html,/bad|999/);
});

test('long press edits the strip in place, adding a control closes only the gallery, cancel discards changes',()=>{
 const storage=new Map();
 const {ui,edit,action,press,strip,sheet,filters,gestures,handlers,gallery}=fixture('en',storage);
 edit();
 assert.equal(sheet.open,false);
 assert.match(strip.outerHTML,/bq-bar is-editing/);
 assert.match(strip.outerHTML,/inert aria-hidden="true"/);
 assert.match(strip.outerHTML,/Move PR range/);
 action('add');
 assert.ok(sheet.open);
 assert.equal(gestures.active(),false);
 assert.match(sheet.innerHTML,/Add a Control/);
 assert.doesNotMatch(sheet.innerHTML,/Restore defaults/);
 assert.match(sheet.innerHTML,/aria-label="Added PR range" disabled/);
 assert.doesNotMatch(sheet.innerHTML,/PR thresholds|bq-search|data-value="(?:ingredient|berry|skills|target|min|status):/);
 assert.equal((sheet.innerHTML.match(/data-bf="pin"/g)||[]).length,9);
 press('pin','ingredient');
 assert.equal(sheet.open,false);
 assert.equal(gestures.active(),true);
 assert.match(strip.outerHTML,/data-widget="ingredient"/);
 action('add');
 assert.match(sheet.innerHTML,/Restore defaults/);
 press('close-gallery');
 assert.equal(gestures.active(),true);
 action('cancel');
 assert.equal(storage.size,0);
 assert.doesNotMatch(filters.bar(ui),/data-widget="ingredient"|is-editing/);
});

test('floating controls are named, background clicks save once and never pass through',()=>{
 const {edit,action,press,strip,background,outside,gestures}=fixture();
 edit();
 assert.ok(background.every(el=>el.inert));
 for(const label of ['Add a Control','Cancel','Done'])assert.ok(strip.outerHTML.includes('aria-label="'+label+'"'));
 action('add');
 assert.deepEqual(outside(),[]);
 press('close-gallery');
 assert.ok(gestures.active());
 assert.deepEqual(outside(),['prevent','stop']);
 assert.deepEqual(background.map(el=>el.inert),[false,true]);
 assert.deepEqual(outside(),[]);
 assert.doesNotMatch(strip.outerHTML,/bq-actions/);
 edit();action('cancel');
 assert.deepEqual(background.map(el=>el.inert),[false,true]);
});
test('a PR range is a staged preference, persisted with the layout but separate from live filters',()=>{
 const storage=new Map();
 const {ui,edit,range,add,action,gestures,shortcut,filters,total,open,press}=fixture('en',storage);
 edit();range({min:80,max:95});add('ingredient');gestures.move(0,1);action('cancel');
 assert.equal(storage.size,0);
 assert.equal(ui.min,0);
 edit();range({min:80,max:95});add('ingredient');gestures.move(0,1);action('done');
 const saved=storage.get(quickKey);
 assert.deepEqual(JSON.parse(saved),{items:['bfs','pr','berry','ingredient'],pr:{min:80,max:95}});
 assert.equal(ui.min,0);
 assert.match(filters.bar(ui),/PR 80–95/);
 shortcut('pr');open();assert.equal(total(),1);press('cancel');
 shortcut('pr');open();assert.equal(total(),3);press('cancel');
 const next=fixture('zh',storage);
 assert.match(next.filters.bar(next.ui),/携带食材/);
 next.shortcut('pr');
 assert.deepEqual([next.ui.min,next.ui.maxPR],[80,95]);
 next.open();next.press('min',90);next.press('apply');
 assert.deepEqual([next.ui.min,next.ui.maxPR],[90,null]);
 next.edit();next.action('add');next.press('reset-quick');next.action('cancel');
 assert.equal(storage.get(quickKey),saved);
 next.edit();next.action('add');next.press('reset-quick');next.outside();
 const defaults=fixture('en',storage);
 assert.doesNotMatch(defaults.filters.bar(defaults.ui),/data-v="ingredient"/);
 assert.match(defaults.filters.bar(defaults.ui),/PR ≥ 90/);
});

test('direct group buttons open the right tab, reflect selections and stage changes on a copy',()=>{
 const {press,ui,open,edit,body,filters,action,add}=fixture();
 edit();
 for(const id of ['ingredient','skills'])add(id);
 action('done');
 for(const [group,action,id] of [['ingredient','ingredient','1'],['berry','berry','15'],['skills','skill','2']]){
   open(group);
   assert.ok(body.innerHTML.includes('data-bf="'+action+'"'));
   press(action,id);press('cancel');
   assert.equal(ui[group].size,0);
   open(group);press(action,id);press('apply');
   assert.deepEqual([...ui[group]],[id]);
   assert.ok(filters.bar(ui).includes('data-v="'+group+'" aria-haspopup="dialog" class="bq-picker is-set"'));
 }
 open('ingredient');press('ingredient',2);press('apply');
 assert.match(filters.bar(ui),/img\/food\/1.webp[^]*img\/food\/2.webp/);
});

test('migration groups old saved values once without turning any filter on',()=>{
 const ids=['ingredient:2','ingredient:5','berry:18','skills:2','berry','min:95','min:80','target:ingA','status:missing'];
 const {ui,filters,shortcut}=fixture('en',new Map([[quickKey,JSON.stringify({items:ids})]]));
 const html=filters.bar(ui);
 assert.deepEqual(Array.from(html.matchAll(/data-widget="([^"]+)"/g),m=>m[1]),['ingredient','berry','skills','pr','target','status']);
 assert.match(html,/PR ≥ 95/);
 assert.equal(ui.min,0);
 assert.equal(ui.ingredient.size+ui.berry.size+ui.skills.size,0);
 shortcut('pr');
 assert.equal(ui.min,95);
});

test('PR, Unrated, and swap comparisons remain consistent with a custom upper bound',()=>{
 const {press,ui,open,shortcut,edit,range,action}=fixture();
 edit();range({min:0,max:80});action('done');
 shortcut('pr');shortcut('swap');open();press('target','skill');press('status','missing');press('apply');
 assert.deepEqual([ui.target,ui.status,ui.min,ui.maxPR,ui.swap],['skill','missing',0,null,false]);
 shortcut('pr');
 assert.deepEqual([ui.status,ui.min,ui.maxPR,ui.swap],['rated',0,80,false]);
 open();press('remove','min');press('apply');assert.equal(ui.maxPR,null);
 open();press('status','missing');press('apply');shortcut('swap');
 assert.deepEqual([ui.status,ui.min,ui.swap],['rated',0,true]);
 open();press('clear');press('apply');
 assert.deepEqual([ui.status,ui.min,ui.maxPR,ui.swap,ui.target,ui.sort],['any',0,null,false,'any','dex']);
});

test('Box skill OR includes Mew’s effect and Versatile once, intersects PR, and refreshes in place',()=>{
 const {ui,open,press,helpers,head,body,count,total,update}=fixture('zh');
 press('tab','skills');press('group','strength');
 assert.match(body.innerHTML,/能量填充 M/);
 assert.equal(count(2),2);assert.equal(count(1004),2);
 press('skill',2);press('skill',1004);
 assert.equal(total(),3);assert.equal(ui.skills.size,0);
 press('tab','more');press('min',90);
 assert.equal(total(),1);assert.equal(count(80),2);
 helpers[2].pr=96;update();
 assert.equal(total(),2);assert.equal(count(80),3);
 press('apply');
 assert.deepEqual([...ui.skills],['2','1004']);assert.equal(ui.min,90);
 open();press('tab','skills');press('remove','skill-2');
 assert.doesNotMatch(head.innerHTML,/能量填充 M/);
 assert.equal(total(),1);press('cancel');
 assert.deepEqual([...ui.skills],['2','1004']);
 open();press('clear');press('apply');
 assert.equal(ui.skills.size,0);assert.equal(ui.min,0);assert.equal(ui.sort,'dex');
});

test('Unrated, minimum PR and swap filters stay mutually consistent',()=>{
 const {press,ui,open}=fixture();
 press('min',95);press('tab','more');press('swap');press('status','missing');press('apply');
 assert.equal(ui.status,'missing');assert.equal(ui.swap,false);assert.equal(ui.min,0);
 open();press('min',80);press('apply');
 assert.equal(ui.min,80);assert.equal(ui.status,'rated');
});


test('filter tabs use the Main Skills and Ingredients labels',()=>{
 const {head,press,body}=fixture();
 assert.match(head.innerHTML,/>Main Skills<\/button>/);
 assert.match(head.innerHTML,/>Ingredients<\/button>/);
 assert.doesNotMatch(head.innerHTML,/>Food<\/button>/);
 press('tab','more');
 assert.match(body.innerHTML,/Total Strength/);
 assert.match(body.innerHTML,/Main Skill Triggers/);
});

test('multi-selects match any within each group, intersect groups and never mutate saved sets on cancel',()=>{
 const {ui,open,press,head,body,total,count}=fixture();
 press('tab','berry');press('berry',18);press('berry',15);
 assert.match(body.innerHTML,/2 selected/);
 assert.equal(total(),3);
 press('tab','ingredient');press('ingredient',2);press('ingredient',5);
 assert.equal(count(1),3);
 assert.equal(total(),2);
 press('tab','skills');press('skill',2);
 assert.equal(total(),1);
 press('skill',8);
 assert.equal(total(),2);
 press('apply');
 assert.deepEqual([...ui.berry],['18','15']);
 assert.deepEqual([...ui.ingredient],['2','5']);
 assert.deepEqual([...ui.skills],['2','8']);
 open();press('tab','berry');
 assert.match(head.innerHTML,/data-value="berry-15"/);
 press('remove','berry-15');
 assert.equal(total(),1);
 press('tab','ingredient');press('remove','ingredient-2');
 assert.equal(total(),0);
 press('cancel');
 assert.deepEqual([...ui.berry],['18','15']);
 assert.deepEqual([...ui.ingredient],['2','5']);
 open();press('remove','ingredient');
 assert.equal(total(),3);
 press('clear');press('apply');
 assert.deepEqual([ui.berry.size,ui.ingredient.size,ui.skills.size],[0,0,0]);
});
