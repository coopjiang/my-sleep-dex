const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../box-filter-reorder.js'),'utf8');

function fixture({editing=false,reduced=false,levels=false}={}){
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
 function layout(){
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
 const list={getBoundingClientRect:()=>rect(10,100-window.scrollY,275,layout().get(visual().at(-1)).bottom-100+window.scrollY),
   append(el){ghost=el}};
 function paint(order){
   if(current)current.isConnected=false;
   for(const el of items||[])el.isConnected=false;
   const strip=current={isConnected:true,classList:{contains:()=>editing},querySelectorAll:()=>items};
   items=order.map((widget,i)=>{
     const classes=new Set();
     return {
       dataset:{widget},isConnected:true,parentElement:list,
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
 paint(['pr','bfs','berry','ingredient','skills','shiny','swap','status','ingredient:7']);
 window.BoxFilterReorder.bind(root,{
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
 return {emit,events,animations,order,window,get items(){return items},modal:()=>dialog=true,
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
   for(const excluded of ['[inert]','dialog','.bq-remove','.bq-actions','.bq-edit']){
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
