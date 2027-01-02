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
 for(const name of ['dex','yields','production','img/box-art','dex-mew','dex-pickers','box-widgets','box-filters'])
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
   strip.outerHTML=c.BoxFilters.bar(ui,filterRows);
   gestures.start('pr');
 };
 const action=(bq,widget)=>events.click({target:{closest:()=>({dataset:{bq},closest:()=>({dataset:{widget}})})}});
 const range=pr=>{
   c.BoxPrRange={open:({apply})=>apply(pr)};
   c.BoxWidgets={...c.BoxWidgets,open:opts=>{
     assert.equal(opts.setting.title,'Edit PR range');
     opts.setting.open({value:opts.setting.value,apply:next=>opts.apply('2x1',[],next)});
   }};
   action('size','pr');
 };
 const resize=(id,shape,pins=[])=>{
   c.BoxWidgets={...c.BoxWidgets,open:opts=>{
     assert.equal(opts.id,id);
     assert.ok(c.BoxWidgets.sizes(id).includes(shape));
     opts.apply(shape,pins);
   }};
   action('size',id);
 };
 const outside=()=>{
   const flags=[];
   events.clickCapture({target:{closest:()=>null},preventDefault(){flags.push('prevent')},stopImmediatePropagation(){flags.push('stop')}});
   return flags;
 };
 const add=id=>{action('add');press('pin',id)};
 const shortcut=id=>Object.assign(ui,c.BoxFilters.change(ui,id));
 const press=(bf,value='')=>handlers.click({target:{closest:()=>({dataset:{bf,value:String(value)}})}});
 open();
 return {ui,open,edit,action,add,range,resize,filterRows,outside,background,strip,gestures,gallery,handlers,shortcut,press,head,body,sheet,helpers,events,c,filters:c.BoxFilters,count:k=>parseInt(counts[k].textContent),total:()=>parseInt(apply.textContent.match(/\d+/)[0]),update:c.BoxFilters.update};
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
const optionsFor=(html,id)=>Array.from(html.matchAll(/data-v="([^"]+)" data-option="([^"]+)"/g))
 .filter(([,key])=>key===id).map(([, ,value])=>value);

test('the phone grid keeps eight columns on iPhone 15 Pro Max and a stable set of widget presets',()=>{
 const {c}=fixture();
 for(const [width,expected] of [[278,5],[284,6],[332,7],[344,7],[379.99,7],[380,8],[384,8]]){
   const {columns,gap,side}=c.BoxWidgets.geometry(width);
   assert.equal(columns,expected);
   assert.equal(gap,4);
   assert.ok(side>=44&&side<54);
   assert.ok(Math.abs(columns*side+(columns-1)*gap-width)<.001);
   const spans=c.BoxWidgets.toolbarSpans(columns);
   assert.equal(spans.specialty,columns);
   assert.equal(spans.levels,Math.floor(columns/2));
   for(const [id,normal,sizes] of [['search','2x1',['1x1','2x1','4x1']],['sort','3x1',['2x1','3x1','4x1']],['forms','3x1',['2x1','3x1']]]){
     const w=c.BoxWidgets;
     assert.deepEqual([...w.sizes(id)],sizes);
     assert.equal(w.size({},id),normal);
     assert.equal(w.size({sizes:{[id]:'auto'}},id),normal);
     for(const size of sizes){
       const saved=w.save({sizes:{[id]:size}},[id]);
       assert.equal(w.size(w.read(saved,[id]),id),size);
     }
   }
   if(width===384){
     assert.equal(side,44.5);
     assert.deepEqual({...spans},{specialty:8,levels:4});
   }
 }
});

test('a dual Box folds the same phone rows without changing Auto sizes or splitting tall tiles',()=>{
 const {c:{BoxWidgets:w}}=fixture();
 const defaults=['specialty','levels','forms','filter','search','add','sort','favorites','more','pr','bfs','berry','favBerry']
   .map(widget=>({widget,size:w.size({},widget)}));
 const {cut,cells}=w.splitRows(defaults);
 assert.equal(cut,2);
 assert.deepEqual(Array.from(cells,c=>[c.x,c.y,c.w,c.h]),[
   [0,0,8,1],[0,1,4,1],[4,1,3,1],[7,1,1,1],[0,2,2,1],[2,2,1,1],
   [3,2,3,1],[6,2,1,1],[7,2,1,1],[0,3,2,1],[2,3,1,1],[3,3,1,1],[4,3,1,1]
 ]);
 const full={widget:'specialty',size:'auto'},tall={widget:'skills',size:'4x2'};
 assert.equal(w.splitRows([]),null);
 assert.equal(w.splitRows([tall]),null);
 assert.equal(w.splitRows([full]),null);
 assert.equal(w.splitRows([full,tall,full]).cut,3);
 assert.equal(w.splitRows([full,{widget:'berry',size:'2x2'},full]).cut,3);
 assert.equal(w.splitRows([full,{widget:'future',size:'auto'}]),null);
 // Later cells can occupy the rest of a second row but must not overlap.
 for(let i=0;i<defaults.length;i++){
   const tiles=defaults.slice();
   tiles.splice(i,0,tall,{widget:'ingredient',size:'2x2'});
   const {cut,cells}=w.splitRows(tiles),used=new Set();
   for(const {x,y,w,h} of cells){
     assert.ok(x+w<=8&&(y>=cut||y+h<=cut));
     for(let a=x;a<x+w;a++)for(let b=y;b<y+h;b++){
       assert.ok(!used.has(b*8+a));used.add(b*8+a);
     }
   }
 }
});

test('two panes use one logical grid for resize and honor transient drag order',()=>{
 const {c}=fixture(),w=c.BoxWidgets;
 const shell={clientWidth:1200};
 const tile=(widget,size)=>({dataset:{widget,size},style:{order:'',setProperty(k,v){this[k]=v}}});
 const first=tile('specialty','auto'),second=tile('levels','auto');
 const list={closest:()=>({parentElement:shell}),children:[first,second],
   setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]}};
 w.place(list);
 assert.equal(list['data-split'],'384');
 assert.equal(first.style['--bq-area'],'1 / 1 / span 1 / span 8');
 assert.equal(second.style['--bq-area'],'1 / 10 / span 1 / span 4');
 second.style.order='0';first.style.order='1';
 w.place(list);
 assert.equal(first.style['--bq-area'],'1 / 10 / span 1 / span 8');
 shell.clientWidth=792;w.place(list);assert.equal(list['data-split'],'380');
 shell.clientWidth=791;w.place(list);assert.equal(list['data-split'],undefined);
 shell.clientWidth=1100;w.place(list);assert.equal(list['data-split'],'384');
 c.getComputedStyle=()=>({gridAutoRows:'44.5px',columnGap:'4px',
   gridTemplateColumns:'44px '.repeat(17).trim(),getPropertyValue:()=> '8'});
 assert.equal(w.gridFor(list).columns,8);
});

test('a fixed toolbar uses the Box unit after subtracting its own horizontal insets',()=>{
 const {c,filters}=fixture();
 const row={width:'402px',paddingLeft:'9px',paddingRight:'9px'};
 const panel={querySelector:s=>s==='.cx-top'?row:null,
   style:{getPropertyValue(k){return this[k]},setProperty(k,v){this[k]=v}}};
 c.getComputedStyle=el=>el;
 filters.measure(panel);
 assert.equal(panel.style['--bq-side'],'44.5px');
 assert.equal(panel.style['--bq-columns'],'8');
 assert.equal(panel.style['--bq-gap'],'4px');
});

test('resizing remeasures the open preview and the same strip without changing the saved controls',()=>{
 const storage=new Map();
 const {c,filters}=fixture('en',storage);
 const style=()=>({getPropertyValue(k){return this[k]},setProperty(k,v){this[k]=v}});
 const popup={style:style()},viewport={width:'384px'};
 const panel={style:style(),querySelector:()=>viewport};
 c.document.querySelector=()=>popup;
 c.getComputedStyle=el=>el;
 for(const width of [384,344,278,784,384]){
   viewport.width=width+'px';
   filters.measure(panel);
   assert.equal(popup.style['--bq-side'],panel.style['--bq-side']);
   assert.equal(popup.style['--bq-gap'],'4px');
   assert.equal(+panel.style['--bq-columns'],c.BoxWidgets.geometry(Math.min(width,384)).columns);
   assert.equal(parseFloat(popup.style['--bq-side']),c.BoxWidgets.geometry(Math.min(width,384)).side);
 }
 assert.equal(storage.size,0);
});

test('a shared shortcut layout is a draft, accepts only known controls, and never imports Box data',()=>{
 const storage=new Map(),{filters,c,action,sheet,ui,strip,filterRows,outside}=fixture('en',storage);
 sheet.close();
 const levels={value:['30'],finish(save){if(save)this.saved=this.value}};
 c.BoxUI={validQuickLevels:ls=>ls?.join()==='30,50',editQuickLevels:()=>levels};
 const data={v:1,items:['search','pr','berry'],pr:{min:85,max:98},levels:['30','50'],
   pins:{berry:['15','18']},sizes:{berry:'2x1',search:'4x1'},pokemon:['ignored']};
 const share=fields=>filters.previewLayout(encodeURIComponent(JSON.stringify({...data,...fields})));
 strip.outerHTML=filters.bar(ui,filterRows,{search:{label:'Search',html:'<input>'}});
 for(const fields of [{items:[]},{items:['bogus']},{items:['pr','pr']},{pr:{min:110,max:120}},{levels:['999']},{v:2}]){
   assert.equal(share(fields),false);
 }
 assert.equal(filters.previewLayout('%broken'),false);
 assert.equal(share(),true);
 assert.match(strip.outerHTML,/Layout preview/);
 assert.match(strip.outerHTML,/data-widget="search" data-size="4x1"/);
 assert.equal(storage.size,0);
 outside();
 assert.equal(storage.size,0);
 assert.equal(levels.saved,undefined);
 assert.equal(share(),true);
 action('done');
 assert.deepEqual(Array.from(levels.saved),data.levels);
 const {items,pr,pins,sizes}=data;
 assert.deepEqual(JSON.parse(storage.get(quickKey)),{items,pr,pins,sizes,version:3});
 assert.equal(storage.size,1);
});

test('the unified toolbar migrates shortcut layouts once and remembers mixed order, sizes, removals and re-added controls',()=>{
 const ids=['specialty','levels','forms','filter','search','add','sort','layout','more'];
 const primary=Object.fromEntries(ids.map(id=>[id,{label:id,art:'',html:'<button>'+id+'</button>'}]));
 const legacy={items:['berry','pr'],pr:{min:81,max:96},sizes:{berry:'2x1'},pins:{berry:['15','18']}};
 const storage=new Map([[quickKey,JSON.stringify(legacy)]]);
 const order=html=>Array.from(html.matchAll(/data-widget="([^"]+)"/g),m=>m[1]);
 const load=lang=>{
   const box=fixture(lang,storage);
   box.strip.outerHTML=box.filters.bar(box.ui,box.filterRows,primary);
   return box;
 };
 const before=load('en');
 assert.deepEqual(order(before.strip.outerHTML),[...ids.map(id=>id==='layout'?'favorites':id),...legacy.items]);
 before.edit();
 before.gestures.move(ids.length,1);
 before.action('remove','filter');
 before.action('remove','favorites');
 before.add('layout');
 before.resize('layout','2x1');
 assert.deepEqual(JSON.parse(storage.get(quickKey)),legacy);
 before.action('done');
 const items=['specialty','berry','levels','forms','search','add','sort','more','pr','layout'];
 assert.deepEqual(JSON.parse(storage.get(quickKey)),{...legacy,version:3,items,sizes:{berry:'2x1',layout:'2x1'}});
 const next=load('zh');
 assert.deepEqual(order(next.strip.outerHTML),items);
 assert.deepEqual(optionsFor(next.strip.outerHTML,'berry'),legacy.pins.berry);
 assert.match(next.strip.outerHTML,/data-widget="layout" data-size="2x1"/);
 next.edit();
 next.add('filter');
 next.action('done');
 assert.deepEqual(order(load('en').strip.outerHTML),[...items,'filter']);
});

test('widget sizes and pin order are staged with the layout, survive reload and reset with defaults',()=>{
 const storage=new Map();
 const {edit,action,resize,strip,gestures,ui}=fixture('en',storage);
 const pins=['15','18','1','2'];
 edit();resize('berry','2x2',pins);resize('pr','4x1');gestures.move(2,0);
 assert.match(strip.outerHTML,/data-widget="berry" data-size="2x2"/);
 assert.deepEqual(optionsFor(strip.outerHTML,'berry'),pins);
 assert.equal(ui.berry.size,0);
 assert.equal(storage.size,0);
 action('cancel');
 assert.match(strip.outerHTML,/data-widget="berry" data-size="1x1"/);
 assert.equal(storage.size,0);
 edit();resize('berry','2x2',pins);resize('pr','4x1');gestures.move(2,0);action('done');
 const saved=storage.get(quickKey);
 assert.deepEqual(JSON.parse(saved),{items:['berry','pr','bfs','favBerry'],pr:{min:90,max:100},
   sizes:{berry:'2x2',pr:'4x1'},pins:{berry:pins}});
 const next=fixture('zh',storage);
 const html=next.filters.bar(next.ui,next.filterRows);
 assert.match(html,/data-widget="berry" data-size="2x2"[^]*data-widget="pr" data-size="4x1"/);
 assert.deepEqual(optionsFor(html,'berry'),pins);
 next.edit();next.resize('berry','2x1',['1','2']);next.action('cancel');
 assert.equal(storage.get(quickKey),saved);
 assert.deepEqual(optionsFor(next.strip.outerHTML,'berry'),pins);
 next.edit();next.action('add');next.press('reset-quick');next.outside();
 assert.deepEqual(JSON.parse(storage.get(quickKey)),{items:['pr','bfs','berry','favBerry'],pr:{min:90,max:100}});
});

test('malformed preferences are sanitized and single-action controls have no resize handle',()=>{
 const storage=new Map([[quickKey,JSON.stringify({
   items:['shiny','swap','bfs','pr','berry'],
   sizes:{shiny:'4x1',swap:'2x1',bfs:'2x2',pr:'bogus',berry:'4x1',ingredient:'2x2'},
   pins:{pr:['18'],berry:['18','18','bad','999','15','1','2','3'],ingredient:['5']}
 })]]);
 const {edit,strip,action,c}=fixture('en',storage);
 edit();
 assert.equal(strip.outerHTML.match(/data-bq="size"/g).length,2);
 for(const id of ['shiny','swap','bfs']){
   assert.ok(strip.outerHTML.includes('data-widget="'+id+'" data-size="1x1"'));
   assert.deepEqual([...c.BoxWidgets.sizes(id)],['1x1']);
 }
 assert.match(strip.outerHTML,/data-widget="pr" data-size="2x1"/);
 assert.doesNotMatch(strip.outerHTML,/>Shiny<|>BFS<|>Swap<|>换技<|>异色</);
 assert.match(strip.outerHTML,/aria-label="Shiny only"/);
 assert.deepEqual(optionsFor(strip.outerHTML,'berry'),['18','15','1','2']);
 action('done');
 const saved=JSON.parse(storage.get(quickKey));
 assert.deepEqual(saved.sizes,{berry:'4x1'});
 assert.deepEqual(saved.pins,{berry:['18','15','1','2']});
});

test('pinned ingredients communicate selection without counts or changing the saved pins',()=>{
 const storage=new Map([[quickKey,JSON.stringify({items:['ingredient'],sizes:{ingredient:'2x1'},
   pins:{ingredient:['1','2','5','4']}})]]);
 const {ui,c,filters,filterRows,open,press,head}=fixture('en',storage);
 const render=()=>filters.bar(ui,filterRows);
 const saved=storage.get(quickKey);
 const before=render();
 assert.deepEqual(optionsFor(before,'ingredient'),['1','2']);
 assert.doesNotMatch(before,/data-bq-count/);
 ui.ingredient.add('1');
 assert.match(render(),/data-option="1" aria-pressed="true"/);
 ui.ingredient.clear();
 ui.berry.add('18');ui.ingredient.add('5');
 const original=ui.ingredient;
 Object.assign(ui,c.BoxWidgets.toggle('ingredient','2',ui));
 assert.deepEqual([...original],['5']);
 assert.deepEqual([...ui.ingredient],['5','2']);
 const after=render();
 assert.match(after,/data-option="2" aria-pressed="true"/);
 assert.doesNotMatch(after,/data-bq-count|<small>/);
 assert.match(after,/data-cx="pick-filter" data-v="ingredient"[^>]*is-set/);
 open('ingredient');assert.match(head.innerHTML,/data-value="ingredient-2"/);
 assert.match(head.innerHTML,/data-value="ingredient-5"/);press('cancel');
 Object.assign(ui,c.BoxWidgets.toggle('ingredient','2',ui));
 assert.deepEqual([...ui.ingredient],['5']);
 assert.equal(storage.get(quickKey),saved);
});

test('expanded PR ranges preserve custom bounds alongside the active threshold and respect Unrated',()=>{
 const storage=new Map([[quickKey,JSON.stringify({items:['pr','status'],pr:{min:80,max:95},
   sizes:{pr:'4x1',status:'2x1'}})]]);
 const {ui,filters,c,filterRows}=fixture('en',storage);
 const toggle=(key,value)=>Object.assign(ui,c.BoxWidgets.toggle(key,value,ui));
 const render=()=>filters.bar(ui,filterRows);
 const html=render();
 assert.deepEqual(optionsFor(html,'status'),['rated','missing']);
 assert.equal(optionsFor(html,'pr').length,4);
 assert.doesNotMatch(html,/data-bq-count/);
 toggle('pr','80-95');assert.deepEqual([ui.min,ui.maxPR],[80,95]);
 assert.match(render(),/data-option="80-95" aria-pressed="true"/);
 assert.doesNotMatch(render(),/data-bq-count|<small>/);
 toggle('pr','80-95');assert.deepEqual([ui.min,ui.maxPR],[0,null]);
 ui.min=84;ui.maxPR=99;ui.swap=true;
 const ranges=optionsFor(render(),'pr');
 assert.equal(new Set(ranges).size,4);
 assert.ok(ranges.includes('84-99')&&ranges.includes('80-95'));
 toggle('status','missing');assert.deepEqual([ui.min,ui.maxPR,ui.swap,ui.status],[0,null,false,'missing']);
 toggle('pr','80-95');assert.deepEqual([ui.min,ui.maxPR,ui.status],[80,95,'rated']);
 toggle('status','rated');assert.equal(ui.status,'any');
});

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
 for(const k of ['pr','bfs','berry','favBerry'])action('remove',k);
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
 assert.equal((sheet.innerHTML.match(/data-bf="pin"/g)||[]).length,11);
 assert.match(sheet.innerHTML,/data-value="favorites"/);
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
 assert.deepEqual(JSON.parse(saved),{items:['bfs','pr','berry','favBerry','ingredient'],pr:{min:80,max:95}});
 assert.equal(ui.min,0);
 assert.match(filters.bar(ui),/PR 80–95/);
 shortcut('pr');open();assert.equal(total(),1);press('cancel');
 shortcut('pr');open();assert.equal(total(),3);press('cancel');
 const next=fixture('zh',storage);
 assert.match(next.filters.bar(next.ui),/食材栏位/);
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

test('expanded controls never show result counts or run extra Box queries',()=>{
 const layout={items:['berry','ingredient','skills','target','status','pr'],
   sizes:{berry:'4x1',ingredient:'2x2',skills:'4x2',target:'4x1',status:'2x1',pr:'2x1'},
   pins:{berry:['18','15','1','2'],ingredient:['1','2','5','4'],skills:['2','8','1','5']}};
 const {ui,c,filters,filterRows}=fixture('en',new Map([[quickKey,JSON.stringify(layout)]]));
 const check=()=>{
   let calls=0;
   const html=filters.bar(ui,f=>{calls++;return filterRows(f)});
   assert.doesNotMatch(html,/data-bq-count|<small>/);
   assert.equal(calls,0);
 };
 check();
 for(const [id,key] of [['berry','18'],['ingredient','2'],['skills','2'],['pr','90-100'],['target','total'],['status','rated']]){
   Object.assign(ui,c.BoxWidgets.toggle(id,key,ui));
   check();
   Object.assign(ui,c.BoxWidgets.toggle(id,key,ui));
   check();
 }
});

test('Berry and Ingredient pins use only pictures, with the name on the button for assistive technology',()=>{
 for(const lang of ['en','zh'])for(const size of ['2x1','4x1','2x2']){
   const layout={items:['berry','ingredient'],sizes:{berry:size,ingredient:size},
     pins:{berry:['18','15','1','2'],ingredient:['1','2','5','4']}};
   const {ui,filters,filterRows}=fixture(lang,new Map([[quickKey,JSON.stringify(layout)]]));
   ui.berry.add('18');
   ui.ingredient.add('2');
   const html=filters.bar(ui,filterRows);
   for(const kind of ['berry','ingredient']){
     const group=html.split('data-widget="'+kind+'"')[1].split('role="group"')[1].split('</div>')[0];
     const buttons=[...group.matchAll(/<button ([^>]+)>(.*?)<\/button>/gs)];
     assert.equal(buttons.length,size==='2x1'?3:5);
     for(const [,attrs,body] of buttons){
       assert.match(attrs,/aria-label="[^"]+"/);
       assert.equal(body.replace(/<[^>]*>/g,'').trim(),'');
       if(attrs.includes('data-option='))assert.match(body,/<img /);
     }
     assert.match(group,/aria-pressed="true"/);
     assert.match(group,/data-cx="pick-filter"/);
   }
 }
});

test('corner dragging snaps to the available footprints and resists jitter at a boundary',()=>{
 const {BoxWidgets:w}=fixture().c,grid=w.geometry(384);
 const berry=w.resizePlan('berry','2x1',grid);
 for(const [dx,dy,shape] of [
   [0,0,'2x1'],[0,24,'2x1'],[0,36,'2x2'],[0,26,'2x2'],[0,0,'2x1'],
   [80,0,'4x1'],[90,6,'4x1'],[0,0,'2x1'],[-48,0,'1x1'],[0,0,'2x1']
 ])assert.equal(berry(dx,dy).shape,shape);
 assert.equal(w.resizePlan('ingredient','1x1',grid)(0,65).shape,'2x2');
 assert.equal(w.resizePlan('skills','2x1',grid)(0,58).shape,'4x2');
 assert.equal(w.resizePlan('skills','4x2',grid)(-114,-56).shape,'1x1');
 assert.equal(w.resizePlan('pr','2x1',grid)(0,86).shape,'4x1');
 assert.equal(w.resizePlan('sort','2x1',grid)(50,0).shape,'3x1');
 assert.equal(w.resizePlan('sort','3x1',grid)(-50,0).shape,'2x1');
 assert.equal(w.resizePlan('specialty','auto',grid)(-110,0).shape,'5x1');
 assert.equal(w.resizePlan('search','2x1',grid)(-49,0).shape,'1x1');
 assert.equal(w.resizePlan('search','2x1',grid)(85,0).shape,'4x1');
 assert.equal(w.resizePlan('layout','1x1',grid)(49,0).shape,'2x1');
 assert.equal(w.resizePlan('forms','3x1',grid)(-100,0).shape,'2x1');
 for(const id of ['levels','bfs','filter','add','more','unknown'])
   assert.equal(w.resizePlan(id,w.size({},id),grid),undefined);
});

test('all draggable sizes are reachable, with stable Auto aliases across phone and desktop grids',()=>{
 const {BoxWidgets:w}=fixture().c;
 for(const width of [264,315,345,380,381.5,384]){
   const grid=w.geometry(width);
   for(const id of ['search','sort','forms','specialty','pr','status','target','berry','ingredient','skills','layout']){
     const sizes=w.sizes(id);
     const footprint=shape=>shape==='auto'?w.toolbarSpans(grid.columns)[id]+'x1':shape;
     for(const start of sizes){
       const fn=w.resizePlan(id,start,grid),seen=new Set();
       for(const dy of [-110,0,110]){
         for(let dx=-260;dx<=260;dx+=10){
           const {shape}=fn(dx,dy);
           assert.ok(sizes.includes(shape));
           seen.add(footprint(shape));
         }
       }
       assert.equal(fn(0,0).shape,start);
       assert.deepEqual(seen,new Set(sizes.map(footprint)),[width,id,start].join(' '));
     }
   }
 }
});

test('resizing a pinned control previews locally, rolls back interruptions and saves only on Done',()=>{
 const original=JSON.stringify({items:['berry','pr'],sizes:{berry:'2x1'},pins:{berry:['18','15']}});
 const storage=new Map([[quickKey,original]]);
 const {c,edit,strip,gestures,action,ui}=fixture('en',storage);
 c.getComputedStyle=()=>({gridAutoRows:'44.5px',columnGap:'4px',gridTemplateColumns:'44px '.repeat(8).trim()});
 c.BoxFilterReorder.animate=(_,change)=>change();
 const list={scrollTop:0,getBoundingClientRect:()=>({top:0,bottom:320})};
 function setup(){
   edit();
   const face={},button={setAttribute(k,v){this[k]=v}};
   const tile={isConnected:true,parentElement:list,dataset:{size:'2x1',widget:'berry'},
     getBoundingClientRect:()=>({top:30,bottom:120}),querySelector:s=>s==='.bq-face'?face:button};
   return {tile,face,button,drag:()=>gestures.beginResize(tile)};
 }
 const a=setup();
 const first=a.drag();
 first.preview(0,59);
 assert.equal(a.tile.dataset.resizing,'2 × 2');
 assert.equal(a.tile.dataset.size,'2x2');
 const pins=optionsFor(a.face.innerHTML,'berry');
 assert.equal(pins.length,4);
 assert.deepEqual(pins.slice(0,2),['18','15']);
 first.finish(false);
 assert.equal(a.tile.dataset.size,'2x1');
 assert.equal(a.tile.dataset.resizing,undefined);
 assert.deepEqual(optionsFor(a.face.innerHTML,'berry'),['18','15']);
 const second=a.drag();
 second.preview(-60,0);
 second.finish(true);
 assert.equal(a.tile.dataset.size,'1x1');
 assert.match(a.button['aria-label'],/1 × 1/);
 action('cancel');
 assert.equal(storage.get(quickKey),original);
 assert.match(strip.outerHTML,/data-widget="berry" data-size="2x1"/);
 const b=setup(),third=b.drag();
 third.preview(122,0);
 third.finish(true);
 assert.equal(storage.get(quickKey),original);
 assert.equal(ui.berry.size,0);
 action('done');
 const saved=JSON.parse(storage.get(quickKey));
 assert.deepEqual(saved.sizes,{berry:'4x1'});
 assert.deepEqual(saved.pins.berry,pins);
 assert.deepEqual(saved.items,['berry','pr']);
 const reopened=fixture('en',storage);
 assert.deepEqual(optionsFor(reopened.filters.bar(reopened.ui,reopened.filterRows),'berry'),pins);
});

test('replacing the v2 single View cell preserves widened or subsequently re-added View controls',()=>{
 const primary={layout:{label:'View',art:'',html:'<button>View</button>'}};
 for(const [version,sizes,expected] of [[2,{},'favorites'],[2,{layout:'2x1'},'layout'],[3,{},'layout']]){
   const saved=JSON.stringify({version,items:['shiny','layout','berry'],sizes});
   const storage=new Map([[quickKey,saved]]);
   const b=fixture('en',storage);
   const html=b.filters.bar(b.ui,b.filterRows,primary);
   assert.deepEqual(Array.from(html.matchAll(/data-widget="([^"]+)"/g),m=>m[1]),['shiny',expected,'berry']);
   assert.equal(storage.get(quickKey),saved);
 }
});
