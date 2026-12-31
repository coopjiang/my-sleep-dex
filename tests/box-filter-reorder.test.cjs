const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../box-filter-reorder.js'),'utf8');

function fixture({editing=false,reduced=false,levels=false,grid=false,viewport=0,beginResize}={}){
 const listeners={},events=[],animations=[];
 let current,timer,frame,captured,dialog,items;
 const window={
   addEventListener:(type,fn)=>listeners[type]=fn,
   innerWidth:300,innerHeight:300,scrollY:0,scrollBy(x,y){this.scrollY+=y}
 };
 const root={
   addEventListener:(type,fn)=>listeners[type]=fn,
   querySelector:s=>s==='dialog[open]'&&dialog,
   querySelectorAll:()=>items
 };
 const c=vm.createContext({window,matchMedia:()=>({matches:reduced}),
   requestAnimationFrame(fn){frame=fn;return 1},cancelAnimationFrame(){frame=null},
   setTimeout(fn,ms){timer={fn,ms};return 1},clearTimeout(){timer=null}});
 vm.runInContext(source,c);
 // Emulate a wrapping flex strip. The PR rail must fill spare row width,
 // and the fixed ghost must never participate in that calculation.
 const widths={pr:185,bfs:65,berry:78,ingredient:97,skills:98,shiny:102,swap:120,status:128,'ingredient:7':120};
 let ghost;
 const visual=()=>items.slice().sort((a,b)=>(+a.style.order||0)-(+b.style.order||0));
 const rect=(left,top,width,height=44)=>({left,top,width,height,right:left+width,bottom:top+height});
 // CSS Grid's normal (non-dense) auto placement. Four 60px cells per row,
 // 8px gutters, and 9px around the grid for the controls' edit handles.
 const spans={pr:'2x1',berry:'2x2',skills:'2x1',status:'2x1',ingredient:'4x1',target:'2x1'};
 function gridLayout(){
   const boxes=new Map(),used=new Set();
   let cell=0;
   for(const item of visual()){
     const [w,h]=item.dataset.size.split('x').map(Number);
     while(cell%4+w>4||Array.from({length:w},(_,i)=>used.has(cell+i)).some(Boolean))cell++;
     const top=109+68*Math.floor(cell/4)-list.scrollTop;
     boxes.set(item,rect(19+68*(cell%4),top,68*w-8,68*h-8));
     for(let row=0;row<h;row++)for(let col=0;col<w;col++)used.add(cell+4*row+col);
     cell+=w;
   }
   return boxes;
 }
 function layout(){
   if(grid)return gridLayout();
   const boxes=new Map(),rows=[[]];
   let remaining=275;
   for(const item of visual()){
     const w=widths[item.dataset.widget];
     if(remaining<w){rows.push([]);remaining=275}
     rows.at(-1).push(item);remaining-=w+10;
   }
   rows.forEach((row,i)=>{
     let left=10;
     const extra=275-row.reduce((n,el)=>n+widths[el.dataset.widget],(row.length-1)*10);
     for(const el of row){
       const id=el.dataset.widget,width=widths[id]+(id==='pr'?extra:0);
       boxes.set(el,rect(left,100+55*i-window.scrollY,width));
       left+=width+10;
     }
   });
   return boxes;
 }
 const list={
   isConnected:true,scrollTop:0,querySelectorAll:()=>items,
   get scrollHeight(){return Math.max(...[...layout().values()].map(r=>r.bottom))-100+this.scrollTop+(grid?9:0)},
   get clientHeight(){return viewport||this.scrollHeight},
   getBoundingClientRect(){return rect(10,100-window.scrollY,grid?282:275,this.clientHeight)}
 };
 function paint(order){
   if(current)current.isConnected=false;
   for(const el of items||[])el.isConnected=false;
   const strip=current={isConnected:true,classList:{contains:()=>editing},querySelectorAll:()=>items,append(el){ghost=el}};
   items=order.map((widget,i)=>{
     const classes=new Set();
     return {
       dataset:{widget,size:spans[widget]||'1x1'},isConnected:true,parentElement:list,
       closest(s){return s==='.bq-bar'?strip:s.includes('[data-widget]')?this:null},
       classList:{add:name=>classes.add(name),remove:(...names)=>names.forEach(name=>classes.delete(name)),contains:name=>classes.has(name)},
       style:{removeProperty(k){delete this[k]}},
       getBoundingClientRect(){return layout().get(this)},
       cloneNode(){
         const classes=new Set();
         return {style:{},classList:{add:name=>classes.add(name),remove:name=>classes.delete(name),contains:name=>classes.has(name)},
           setAttribute(k,v){this[k]=v},remove(){ghost=null},
           getBoundingClientRect(){
             const [x,y]=(this.style.translate||'0 0').split(' ').map(parseFloat);
             return rect(x,y,parseFloat(this.style.width),parseFloat(this.style.height));
           }};
       },
       setPointerCapture:id=>captured=id,hasPointerCapture:id=>captured===id,releasePointerCapture:()=>captured=null,
       animate(frames,opts){animations.push({widget,frames,opts});return {cancel(){}}}
     };
   });
 }
 const order=()=>items.map(el=>el.dataset.widget);
 paint(grid?['pr','shiny','bfs','berry','skills','status','ingredient','swap','target']:
   ['pr','bfs','berry','ingredient','skills','shiny','swap','status','ingredient:7']);
 window.BoxFilterReorder.bind(root,{
   beginResize,
   start(id){events.push(['start',id]);editing=true;paint(order())},
   startLevels:levels?()=>{events.push(['levels']);editing=true}:undefined,
   move(from,to){events.push(['move',from,to]);const next=order();next.splice(to,0,next.splice(from,1)[0]);paint(next)},
   finish(save){events.push(['finish',save]);editing=false;paint(order())},
   active:()=>editing
 });
 function emit(type,i=0,x=40,y=125,patch){
   const event={type,target:items[i]||{closest:()=>null},pointerType:'touch',isPrimary:true,button:0,
     pointerId:3,detail:1,clientX:x,clientY:y,preventDefault(){this.blocked=true},stopImmediatePropagation(){this.stopped=true},...patch};
   listeners[type](event);
   return event;
 }
 return {emit,events,animations,order,window,list,get items(){return items},modal:()=>dialog=true,
   get ghost(){return ghost},visual:()=>visual().map(el=>el.dataset.widget),
   get wait(){return timer?.ms},tick(){const t=timer;timer=null;t?.fn()},
   frame(){const f=frame;frame=null;f?.()},released:()=>!timer&&!captured&&!frame&&!ghost};
}

test('a short tap clicks normally, a hold edits the original shortcut and consumes the release after redraw',()=>{
 for(const pointerType of ['mouse','touch','pen']){
   const f=fixture();
   const send=type=>f.emit(type,1,240,110,{pointerType});
   assert.ok(!send('pointerdown').blocked);
   assert.equal(f.wait,450);
   send('pointerup');f.tick();
   assert.ok(!send('click').stopped);
   assert.deepEqual(f.events,[]);
   send('pointerdown');
   assert.ok(send('contextmenu').blocked);
   f.tick();
   assert.deepEqual(f.events,[['start','bfs']]);
   send('pointerup');
   const click=f.emit('click',-1);
   assert.ok(click.blocked&&click.stopped);
   assert.ok(!send('click').stopped);
   assert.ok(f.released());
 }
});

function levelRail(f){
 const rail={isConnected:true};
 const button={closest:s=>s==='[data-bq-levels]'?rail:null};
 return (type,props)=>f.emit(type,-1,40,125,{target:button,...props});
}

test('an opted-in level rail recognizes a hold, consumes release and leaves subsequent editor taps alone',()=>{
 const f=fixture({levels:true}),send=levelRail(f);
 send('pointerdown');send('pointerup');f.tick();
 assert.ok(!send('click').stopped);
 assert.deepEqual(f.events,[]);
 send('pointerdown');
 assert.equal(f.wait,450);
 assert.ok(send('contextmenu').blocked);
 f.tick();send('pointerup');
 assert.ok(f.emit('click',-1).stopped);
 assert.deepEqual(f.events,[['levels']]);
 assert.ok(!send('pointerdown').blocked);
 assert.equal(f.wait,undefined);
 send('pointermove',{clientX:200});send('pointerup');
 assert.ok(!send('click').stopped);
 assert.ok(!send('keydown',{key:'ArrowLeft'}).blocked);
 assert.ok(!send('keydown',{key:'F2'}).blocked);
 assert.ok(send('keydown',{key:'Escape'}).stopped);
 assert.deepEqual(f.events,[['levels'],['finish',false]]);
 assert.ok(f.released());
});

test('level editing honors opt-in and keyboard shortcuts without changing other level or shortcut controls',()=>{
 for(const levels of [false,true])for(const key of ['F2','F10']){
   const f=fixture({levels}),send=levelRail(f);
   assert.ok(!send('keydown',{key:'F10'}).blocked);
   assert.equal(!!send('keydown',{key,shiftKey:key==='F10'}).blocked,levels);
   assert.deepEqual(f.events,levels?[['levels']]:[]);
   send('pointerdown');f.tick();
   assert.deepEqual(f.events,levels?[['levels']]:[]);
 }
 const f=fixture({levels:true});
 f.emit('pointerdown');f.tick();
 assert.deepEqual(f.events,[['start','pr']]);
});

test('movement, scroll, interruption and modal opening also cancel a level hold',()=>{
 for(const cancel of ['scroll','pointermove','pointercancel','pointerdown','blur','modal']){
   const f=fixture({levels:true}),send=levelRail(f);
   send('pointerdown');
   if(cancel==='modal')f.modal();
   else send(cancel,cancel==='pointerdown'?{pointerId:7,isPrimary:false}:{clientX:65});
   f.tick();
   assert.deepEqual(f.events,[],cancel);
   assert.ok(f.released());
 }
});

test('scrolling, movement, multitouch, interruption or a modal prevent long press',()=>{
 for(const cancel of ['scroll','pointermove','pointercancel','pointerdown','blur','modal']){
   const f=fixture();
   f.emit('pointerdown');
   if(cancel==='modal')f.modal();
   else f.emit(cancel,0,40,145,cancel==='pointerdown'?{pointerId:7,isPrimary:false}:{});
   f.tick();
   assert.deepEqual(f.events,[],cancel);
   assert.ok(f.released());
 }
 const f=fixture();
 f.emit('pointerdown');f.tick();f.emit('pointerup');
 assert.ok(!f.emit('click',0,0,0,{pointerType:'',detail:0}).stopped);
 f.emit('pointerdown',-1);
 assert.ok(!f.emit('click',-1).stopped);
});

test('ordinary controls, a gallery preview and secondary clicks cannot start or reorder',()=>{
 for(const editing of [false,true]){
   const f=fixture({editing});
   for(const excluded of ['[inert]','dialog','.bq-remove','.bq-actions','.bq-size','[data-bq]']){
     const target={closest:s=>s.split(',').includes(excluded)?target:f.items[1].closest(s)};
     assert.ok(!f.emit('pointerdown',1,240,110,{target}).blocked);
     assert.ok(f.released());
   }
   for(const patch of [{button:2},{isPrimary:false},{ctrlKey:true}]){
     f.emit('pointerdown',1,240,110,patch);
     assert.ok(f.released());
   }
   f.modal();
   f.emit('pointerdown');
   f.emit('keydown',0,0,0,{key:'Escape'});
   assert.deepEqual(f.events,[]);
   assert.ok(f.released());
 }
});

// Pointerdown can start on a child of the resize button, e.g. the SVG path.
// Further events are delivered to the button while it holds pointer capture.
function resizeFixture({editing=true,fixed=false,pointerType='touch'}={}){
 const calls=[];
 const f=fixture({editing,grid:true,beginResize(tile){
   calls.push(['begin',tile.dataset.widget]);
   if(fixed)return;
   return {preview:(dx,dy)=>calls.push(['preview',dx,dy]),finish:ok=>calls.push(['finish',ok])};
 }});
 let captured;
 const tile=f.items[3];
 const button={
   isConnected:true,dataset:{bq:'size'},parentElement:tile,
   closest(s){
     if(s.includes('.bq-size')||s.includes('[data-bq=size]')||s.includes('[data-bq]'))return this;
     if(s==='.bq-widget')return tile;
     return tile.closest(s);
   },
   setPointerCapture:id=>captured=id,hasPointerCapture:id=>id===captured,releasePointerCapture:()=>captured=null
 };
 const glyph={closest:s=>button.closest(s)};
 const send=(type,dx=0,dy=0,patch={})=>{
   if(type==='lostpointercapture')captured=null;
   return f.emit(type,3,143+dx,302+dy,{target:type==='pointerdown'?glyph:button,pointerType,...patch});
 };
 return {f,send,calls,held:()=>button.hasPointerCapture(3)};
}

test('tapping a handle or moving a few pixels still opens the size or settings picker',()=>{
 for(const fixed of [true,false]){
   const {f,send,calls,held}=resizeFixture({fixed});
   send('pointerdown');send('pointermove',5,-3);f.frame();send('pointerup',5,-3);
   assert.ok(!send('click').stopped);
   assert.ok(!held()&&f.released());
   assert.ok(calls.every(([type,ok])=>type==='begin'||type==='finish'&&!ok));
   assert.deepEqual(f.events,[]);
 }
});

test('only primary handle presses in the active grid can start a resize',()=>{
 const cases={inactive:{},dialog:{},secondary:{button:2},multi:{isPrimary:false},control:{ctrlKey:true}};
 for(const [blocked,patch] of Object.entries(cases)){
   const {f,send,calls,held}=resizeFixture({editing:blocked!=='inactive'});
   if(blocked==='dialog')f.modal();
   send('pointerdown',0,0,patch);
   assert.ok(!held()&&f.released(),blocked);
   assert.deepEqual(calls,[],blocked);
 }
 const {f,calls}=resizeFixture();
 f.emit('pointerdown',3);f.emit('pointermove',3,80,146);f.frame();
 assert.ok(f.ghost);
 f.emit('pointercancel',3);
 assert.deepEqual(calls,[]);
});

test('a handle drag previews from its origin and commits the release position without a reorder or click-through',()=>{
 for(const pointerType of ['mouse','pen','touch']){
   const {f,send,calls,held}=resizeFixture({pointerType});
   const initial=f.order();
   send('pointerdown');
   assert.ok(held());
   assert.deepEqual(calls,[['begin','berry']]);
   send('pointermove',42,-37);f.frame();
   assert.deepEqual(calls.at(-1),['preview',42,-37]);
   send('pointerup',12,45,{pointerId:7});
   assert.ok(held());
   send('pointermove',73,-54);
   send('pointerup',100,-65);f.frame();
   assert.deepEqual(calls.slice(-2),[['preview',100,-65],['finish',true]]);
   assert.ok(!held()&&f.released());
   assert.deepEqual(f.events,[]);
   assert.deepEqual(f.visual(),initial);
   assert.ok(send('click').stopped);
   assert.ok(!send('click',0,0,{detail:0,pointerType:''}).stopped);
 }
});

test('a fast resize without a move frame still respects the seven pixel threshold',()=>{
 const {send,calls}=resizeFixture();
 send('pointerdown');send('pointerup',-7);
 assert.deepEqual(calls,[['begin','berry'],['preview',-7,0],['finish',true]]);
 assert.ok(send('click').stopped);
 send('pointerdown');send('pointerup',-6);
 assert.ok(!send('click').stopped);
});

test('interrupted resizing rolls back once, keeps editing open and drops pending frames',()=>{
 for(const cancel of ['pointercancel','lostpointercapture','blur','resize','keydown','pointerdown']){
   const {f,send,calls,held}=resizeFixture();
   send('pointerdown');send('pointermove',62,14);f.frame();
   f.window.innerHeight+=12;send('resize');
   assert.ok(held());
   send('pointermove',88,28);
   if(cancel==='resize')f.window.innerWidth+=100;
   send(cancel,88,28,cancel==='pointerdown'?{pointerId:7,isPrimary:false}:{key:'Escape'});
   send('pointerup',88,28);f.frame();
   assert.deepEqual(calls.filter(([k])=>k==='finish'),[['finish',false]],cancel);
   assert.deepEqual(calls.at(-1),['finish',false],cancel);
   assert.deepEqual(f.events,[],cancel);
   assert.ok(!held()&&f.released(),cancel);
 }
});

test('dragging reflows the actual strip around the placeholder and the lifted PR rail keeps its grab point and original size',()=>{
 const f=fixture({editing:true}),old=f.items;
 assert.ok(f.emit('pointerdown').blocked);
 f.emit('pointermove',0,145,173);f.frame();
 assert.ok(old[0].classList.contains('bq-placeholder'));
 assert.ok(f.ghost.classList.contains('bq-dragging'));
 assert.equal(f.ghost['aria-hidden'],'true');
 assert.equal(f.ghost.inert,'');
 assert.deepEqual(f.visual().slice(0,4),['bfs','berry','ingredient','pr']);
 assert.deepEqual(f.order().slice(0,4),['pr','bfs','berry','ingredient']);
 assert.equal(f.ghost.getBoundingClientRect().width,200);
 assert.equal(f.ghost.getBoundingClientRect().left,115);
 assert.equal(f.ghost.getBoundingClientRect().top,148);
 const slot=old[0].getBoundingClientRect();
 assert.equal(slot.width,275);
 assert.equal(slot.top,155);
 assert.ok(f.animations.some(a=>a.widget==='berry'));
 assert.ok(!f.animations.some(a=>a.widget==='pr'));
 f.emit('pointerup',0,145,173,{pointerId:4});
 assert.deepEqual(f.events,[]);
 f.emit('pointerup',0,145,173);
 assert.deepEqual(f.events,[['move',0,3]]);
 assert.deepEqual(f.order().slice(0,4),['bfs','berry','ingredient','pr']);
 assert.deepEqual(f.items[3].getBoundingClientRect(),slot);
 assert.ok(f.animations.some(a=>a.widget==='pr'&&a.frames[0].scale!==a.frames[1].scale));
 assert.ok(!old[0].classList.contains('bq-placeholder'));
 assert.ok(old.every(el=>!el.style.order));
 assert.ok(f.released());
 assert.ok(f.emit('click',-1).stopped);
 f.emit('pointerdown',3,145,173);
 f.emit('pointermove',3,110,121);f.frame();
 assert.equal(f.visual()[1],'pr');
 f.emit('pointerup',3,110,121);
 assert.deepEqual(f.events.at(-1),['move',3,1]);
});

test('a tiny pointer wobble over a displaced wide rail does not reverse the preview, but dragging back does',()=>{
 const f=fixture({editing:true,reduced:true});
 f.emit('pointerdown',1,245,120);
 f.emit('pointermove',1,160,120);f.frame();
 assert.equal(f.visual()[0],'bfs');
 for(const x of [160,158,162,159,163]){
   f.emit('pointermove',1,x,120);f.frame();
   assert.equal(f.visual()[0],'bfs');
 }
 f.emit('pointermove',1,233,120);f.frame();
 assert.equal(f.visual()[1],'bfs');
 f.emit('pointerup',1,233,120);
 assert.deepEqual(f.events,[]);
 assert.deepEqual(f.animations,[]);
 assert.ok(f.released());
});

test('edge drags leave the page locked and cancellation restores the whole strip',()=>{
 for(const cancel of ['pointercancel','lostpointercapture','blur','resize','keydown']){
   const f=fixture({editing:true});
   f.emit('pointerdown');
   f.emit('pointermove',0,40,295);
   for(let n=0;n<6;n++)f.frame();
   assert.equal(f.window.scrollY,0);
   f.window.innerHeight+=20;f.emit('resize');
   assert.equal(f.ghost.getBoundingClientRect().top,270);
   assert.notEqual(f.visual()[0],'pr');
   if(cancel==='resize')f.window.innerWidth=480;
   f.emit(cancel,0,40,295,{key:'Escape'});
   f.emit('pointerup',0,40,295);
   assert.ok(f.released());
   assert.deepEqual(f.events,[]);
   assert.ok(f.items.every(el=>!el.style.order&&!el.classList.contains('bq-placeholder')));
   assert.deepEqual(f.order(),f.visual());
 }
});

test('keyboard editing, moving and escape respect boundaries and reduced motion',()=>{
 for(const key of ['F2','F10']){
   const f=fixture({reduced:true});
   const press=(i,key,shiftKey=false)=>f.emit('keydown',i,0,0,{key,shiftKey});
   press(1,key,key==='F10');
   press(0,'ArrowLeft');press(8,'ArrowDown');press(1,'ArrowUp');press(0,'ArrowRight');
   assert.ok(press(0,'Escape').stopped);
   assert.deepEqual(f.events,[['start','bfs'],['move',1,0],['move',0,1],['finish',false]]);
   assert.deepEqual(f.animations,[]);
 }
});

test('both halves of a square accept a horizontal drop, with no second jump after reflow',()=>{
 for(const [index,y] of [[4,198],[5,284]]){
   const f=fixture({editing:true,grid:true});
   const item=f.items[index],name=item.dataset.widget,start=f.order();
   f.emit('pointerdown',index,210,y);
   f.emit('pointermove',index,58,y);f.frame();
   assert.equal(f.visual()[3],name);
   assert.deepEqual(f.order(),start);
   assert.equal(item.classList.contains('bq-placeholder'),true);
   assert.ok(f.animations.some(a=>a.widget==='berry'));
   const target=item.getBoundingClientRect();
   for(const x of [56,58,61,58]){
     f.emit('pointermove',index,x,y);f.frame();
     assert.equal(f.visual()[3],name);
   }
   f.emit('pointerup',index,58,y);
   assert.deepEqual(f.events,[['move',index,3]]);
   assert.deepEqual(f.items[3].getBoundingClientRect(),target);
   assert.ok(f.released());
 }
});

test('a square dragged over a full row keeps its footprint, releases into its preview and can be cancelled',()=>{
 for(const action of ['pointerup','pointercancel']){
   const f=fixture({editing:true,grid:true});
   const initial=f.order(),square=f.items[3];
   f.emit('pointerdown',3,82,260);
   f.emit('pointermove',3,242,330);f.frame();
   assert.equal(f.visual()[6],'berry');
   const {width,height,left,top}=f.ghost.getBoundingClientRect();
   assert.deepEqual([width,height,left,top],[128,128,179,247]);
   const target=square.getBoundingClientRect();
   assert.equal(target.width,width);
   assert.equal(target.height,height);
   assert.notEqual(target.top,177);
   const preview=f.visual();
   f.emit(action,3,242,330);
   assert.ok(f.released());
   assert.deepEqual(f.order(),action==='pointerup'?preview:initial);
   if(action==='pointerup')assert.deepEqual(f.items[6].getBoundingClientRect(),target);
   assert.ok(f.animations.some(a=>a.widget==='berry'));
 }
});

test('dropping on empty space to the right of the last cell places a full-width control last',()=>{
 const f=fixture({editing:true,grid:true});
 f.emit('pointerdown',6,80,345);
 f.emit('pointermove',6,270,403);f.frame();
 assert.equal(f.visual().at(-1),'ingredient');
 assert.equal(f.ghost.getBoundingClientRect().width,264);
 f.emit('pointerup',6,270,403);
 assert.deepEqual(f.events,[['move',6,8]]);
 assert.ok(f.released());
});

test('edge dragging scrolls only the editor and keeps the ghost at the grab point across multiple rows',()=>{
 const f=fixture({editing:true,grid:true,viewport:170});
 f.emit('pointerdown',0,52,133);
 f.emit('pointermove',0,125,269);
 for(let i=0;i<70;i++)f.frame();
 assert.ok(f.list.scrollTop>130);
 assert.equal(f.window.scrollY,0);
 assert.equal(f.ghost.getBoundingClientRect().top,245);
 assert.ok(f.visual().indexOf('pr')>=6);
 f.emit('pointermove',0,51,101);
 for(let i=0;i<70;i++)f.frame();
 assert.equal(f.list.scrollTop,0);
 assert.equal(f.ghost.getBoundingClientRect().top,77);
 assert.equal(f.visual()[0],'pr');
 f.emit('pointercancel');
 assert.ok(f.released());
 assert.deepEqual(f.events,[]);
});

test('the resize transition scales both axes and makes room for large widgets unless motion is reduced',()=>{
 for(const reduced of [false,true]){
   const f=fixture({editing:true,grid:true,reduced});
   const result=f.window.BoxFilterReorder.animate(f.list,()=>{
     f.items[3].dataset.size='4x1';
     return 123;
   });
   assert.equal(result,123);
   if(reduced)assert.deepEqual(f.animations,[]);
   else{
     const berry=f.animations.find(a=>a.widget==='berry');
     assert.deepEqual(berry.frames[0].scale.split(' ').map(Number),[128/264,128/60]);
     assert.equal(berry.frames.at(-1).scale,'1 1');
     assert.ok(f.animations.some(a=>a.widget==='skills'));
   }
 }
});

test('a tile returning from a preview moves independently while its neighbours make room',()=>{
 const f=fixture({editing:true,grid:true});
 const tile=f.items[3];
 const landing=f.window.BoxFilterReorder.animate(f.list,()=>{
   tile.dataset.size='4x1';
   return tile;
 });
 assert.equal(landing,tile);
 assert.ok(f.animations.some(a=>a.widget==='skills'));
 assert.ok(!f.animations.some(a=>a.widget===tile.dataset.widget));
});
