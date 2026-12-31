// The Box redraws the strip on edit and drop. Listen on its stable ancestor
// so releasing a long press cannot click through to the new controls.
window.BoxFilterReorder=(()=>{
 'use strict';
 const selector='.bq-controls > .bq-widget[data-widget]';
 const bar=e=>e.target.closest?.('.bq-bar');
 const exclude='[inert],dialog,.bq-actions,.bq-remove,.bq-size,[data-bq]';
 // A square can straddle two rows. Use its entire footprint instead of
 // snapping to the row with the closest center. A vacant end-of-row cell
 // belongs to the last widget in that row.
 const verticalGap=(r,y)=>Math.max(0,r.top-y,y-r.bottom);
 const distance=(r,x,y)=>Math.hypot(Math.max(0,r.left-x,x-r.right),verticalGap(r,y));
 function destination(boxes,x,y,current){
   const inRow=boxes.some(r=>!verticalGap(r,y));
   let best=Infinity,index=current;
   boxes.forEach((r,i)=>{
     if(inRow&&verticalGap(r,y))return;
     const gap=distance(r,x,y);
     if(gap<best||gap===best&&i===current){index=i;best=gap}
   });
   return index;
 }
 // A wide tile can displace its neighbor under a stationary pointer. Reverse
 // only on deliberate movement toward that neighbor, including across rows.
 function approaching(d,to,x,y){
   const from=d.boxes[d.to],target=d.boxes[to];
   if(distance(target,d.anchorX,d.anchorY)-distance(target,x,y)>5)return true;
   const overlap=Math.min(from.bottom,target.bottom)-Math.max(from.top,target.top);
   const delta=overlap>5?x-d.anchorX:y-d.anchorY;
   return Math.sign(to-d.to)*delta>5;
 }
 // Capture the visible positions before interrupting a previous move.
 // Hit testing uses the new grid layout, never the in-flight animation.
 const effects=new WeakMap();
 function snapshot(items,lifted){
   const enabled=items[0]?.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
   const before=enabled&&new Map(items.map(el=>[el.dataset.widget,
     (el===lifted?.el?lifted.ghost:el).getBoundingClientRect()]));
   for(const el of items)effects.get(el)?.cancel();
   return before;
 }
 function settle(items,before,placeholder){
   if(!before)return;
   const positions=new Map([...items].map(el=>[el,el.getBoundingClientRect()]));
   for(const el of items){
     if(el===placeholder)continue;
     const prior=before.get(el.dataset.widget),rect=positions.get(el);
     if(!prior||!rect.width||!rect.height)continue;
     const dw=prior.width-rect.width,dh=prior.height-rect.height;
     const dx=prior.left-rect.left+dw/2,dy=prior.top-rect.top+dh/2;
     if(Math.hypot(dx,dy,dw,dh)<3)continue;
     effects.set(el,el.animate([
       {translate:dx+'px '+dy+'px',scale:prior.width/rect.width+' '+prior.height/rect.height},
       {translate:'0 0',scale:'1 1'}
     ],{duration:190,easing:'cubic-bezier(.2,.8,.3,1)'}));
   }
 }
 function animate(list,change){
   const before=list&&snapshot([...list.querySelectorAll(selector)]);
   const result=change();
   if(before){
     const current=list.isConnected?list:list.ownerDocument.querySelector('#tools .bq-controls');
     // A returned widget has its own animation from the preview.
     if(current)settle(current.querySelectorAll(selector),before,result);
   }
   return result;
 }
 function bind(root,{start,startLevels,move,finish,active,beginResize}){
   let hold,drag,suppress=false;
   // The live rail supports the same long press as Teams. During Box
   // editing the inert rail is dragged via its parent, like any other tile.
   const levels=e=>startLevels&&e.target.closest?.('[data-bq-levels]');
   function clearHold(){
     if(!hold)return;
     clearTimeout(hold.timer);
     hold=null;
   }
   function reorder(items,from,to,before){
     if(from===to||!items[to]||!items[from].isConnected||!active())return;
     before??=snapshot(items);
     move(from,to);
     settle(root.querySelectorAll('.bq-bar.is-editing '+selector),before);
   }
   function release(commit=false){
     const d=drag;
     drag=null;
     if(!d)return;
     cancelAnimationFrame(d.frame);
     if(d.el.hasPointerCapture(d.id))d.el.releasePointerCapture(d.id);
     if(d.resize){
       if(d.moved)d.resize.finish(commit&&d.el.isConnected&&active());
       return;
     }
     if(!d.ghost)return;
     const before=d.el.isConnected&&snapshot(d.items,d);
     d.ghost.remove();
     d.el.classList.remove('bq-placeholder');
     for(const item of d.items)item.style.removeProperty('order');
     if(commit&&d.to!==d.from)reorder(d.items,d.from,d.to,before);
     else {
       window.BoxWidgets?.place(d.list,d.items);
       settle(d.items,before);
     }
   }
   function lift(d){
     const {el}=d;
     for(const item of d.items)effects.get(item)?.cancel();
     const ghost=d.ghost=el.cloneNode(true);
     el.classList.add('bq-placeholder');
     const rect=el.getBoundingClientRect();
     d.grabX=d.startX-rect.left;d.grabY=d.startY-rect.top;
     d.dx=d.dy=0;
     ghost.classList.remove('bq-added');
     ghost.classList.add('bq-dragging');
     ghost.setAttribute('inert','');
     ghost.setAttribute('aria-hidden','true');
     Object.assign(ghost.style,{position:'fixed',left:'0',top:'0',margin:'0',maxWidth:'none',
       width:rect.width+'px',height:rect.height+'px',pointerEvents:'none'});
     // Keep the lifted widget above the scrollable grid's clipping boundary.
     d.strip.append(ghost);
     measure(d,d.items,d.startX,d.startY);
     follow(d);
   }
   function origin(list){
     const rect=list.getBoundingClientRect();
     return {left:rect.left,top:rect.top-(list.scrollTop||0)};
   }
   function measure(d,ordered,x=d.x,y=d.y){
     const bounds=origin(d.list);
     d.boxes=ordered.map(el=>{
       const r=el.getBoundingClientRect();
       return {top:r.top-bounds.top,bottom:r.bottom-bounds.top,
               left:r.left-bounds.left,right:r.right-bounds.left};
     });
     d.anchorX=x-bounds.left;d.anchorY=y-bounds.top;
   }
   function position(d){
     const bounds=origin(d.list);
     const x=d.x-bounds.left,y=d.y-bounds.top;
     const to=destination(d.boxes,x,y,d.to);
     if(to===d.to){
       d.anchorX=x;d.anchorY=y;
     }else if(approaching(d,to,x,y)){
       const before=snapshot(d.items);
       const order=d.items.slice();
       order.splice(to,0,order.splice(d.from,1)[0]);
       order.forEach((el,i)=>el.style.order=String(i));
       window.BoxWidgets?.place(d.list,order);
       d.to=to;
       // Measure the target grid before animating displaced neighbors.
       measure(d,order);
       settle(d.items,before,d.el);
     }
     follow(d);
   }
   function follow(d){
     // Keep the original width and grab point even when controls wrap.
     const g=d.ghost.getBoundingClientRect();
     d.dx+=d.x-d.grabX-g.left;d.dy+=d.y-d.grabY-g.top;
     d.ghost.style.translate=d.dx+'px '+d.dy+'px';
   }
   // Keep the page locked. A held pointer near either edge can reach rows
   // outside the editor's viewport without lifting and grabbing again.
   function autoScroll(d,now){
     const list=d.list,max=list.scrollHeight-list.clientHeight;
     if(!(max>0))return false;
     const bounds=list.getBoundingClientRect();
     const top=Math.max(0,bounds.top),bottom=Math.min(window.innerHeight,bounds.bottom);
     const edge=Math.min(44,(bottom-top)/4);
     if(edge<=0)return false;
     const delta=Math.max(0,d.y-bottom+edge)-Math.max(0,top+edge-d.y);
     const elapsed=Math.min(32,now-d.time||16);
     d.time=now;
     if(!delta)return false;
     const previous=list.scrollTop;
     const speed=Math.max(-1,Math.min(1,delta/edge));
     list.scrollTop=Math.max(0,Math.min(max,previous+speed*.65*elapsed));
     return previous!==list.scrollTop;
   }
   function frame(now){
     const d=drag;
     if(!d||!d.el.isConnected||!active())return release();
     d.frame=0;
     if(d.resize){
       d.resize.preview(d.x-d.startX,d.y-d.startY);
       return;
     }
     const scrolling=autoScroll(d,now);
     position(d);
     if(scrolling)d.frame=requestAnimationFrame(frame);
   }
   root.addEventListener('click',e=>{
     // A new pointerdown always starts a fresh tap. Never eat a keyboard click.
     if(!suppress||(!e.detail&&!e.pointerType))return;
     suppress=false;
     e.preventDefault();
     e.stopImmediatePropagation();
   },true);
   root.addEventListener('pointerdown',e=>{
     if(hold||drag){
       clearHold();release();suppress=true;
       return;
     }
     suppress=false;
     if(e.button!==0||!e.isPrimary||e.ctrlKey)return;
     const rail=levels(e),strip=rail||bar(e);
     if(!strip||root.querySelector('dialog[open]'))return;
     const el=e.target.closest(selector);
     const {clientX:x,clientY:y,pointerId:id}=e;
     const handle=e.target.closest('.bq-size');
     if(handle&&el&&active()&&strip.classList.contains('is-editing')){
       const resize=beginResize?.(el);
       if(resize){
         // Keep the button connected through each resize so a short tap
         // can still click it, even when the pointer started on its SVG.
         handle.setPointerCapture(id);
         drag={el:handle,resize,id,startX:x,startY:y,x,y,width:window.innerWidth};
       }
       return;
     }
     if(e.target.closest(exclude)||e.target.closest('.cx-box-search.is-searching'))return;
     if(!active()){
       // Do not capture, cancel taps or disable scrolling before the hold.
       hold={id,x,y,timer:setTimeout(()=>{
         hold=null;
         if(!strip.isConnected||active()||root.querySelector('dialog[open]'))return;
         suppress=true;
         if(rail)startLevels();
         else start(el?.dataset.widget);
       },450)};
       return;
     }
     if(rail||!el||!strip.classList.contains('is-editing'))return;
     const items=[...strip.querySelectorAll(selector)],from=items.indexOf(el);
     if(items.length<2||from<0)return;
     e.preventDefault();
     el.setPointerCapture(id);
     drag={el,strip,list:el.parentElement,items,id,from,to:from,startX:x,startY:y,x,y,width:window.innerWidth};
   },true);
   root.addEventListener('pointermove',e=>{
     if(hold?.id===e.pointerId&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>9){
       clearHold();suppress=true;
     }
     if(!drag||drag.id!==e.pointerId)return;
     drag.x=e.clientX;drag.y=e.clientY;
     if(!drag.moved){
       if(Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<(drag.resize?7:5))return;
       suppress=drag.moved=true;
       if(!drag.resize)lift(drag);
     }
     if(!drag.frame)drag.frame=requestAnimationFrame(frame);
   },true);
   root.addEventListener('pointerup',e=>{
     if(hold?.id===e.pointerId)clearHold();
     if(!drag||drag.id!==e.pointerId)return;
     if(drag.resize){
       const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;
       if(drag.moved||Math.hypot(dx,dy)>=7){
         suppress=drag.moved=true;
         drag.resize.preview(dx,dy);
       }
     }else if(drag.ghost){
       drag.x=e.clientX;drag.y=e.clientY;
       position(drag);
     }
     release(true);
   },true);
   root.addEventListener('pointercancel',e=>{
     if(hold?.id===e.pointerId)clearHold();
     if(drag?.id===e.pointerId)release();
   },true);
   root.addEventListener('lostpointercapture',e=>{
     if(drag?.id===e.pointerId&&e.target===drag.el)release();
   },true);
   root.addEventListener('scroll',clearHold,{capture:true,passive:true});
   window.addEventListener('blur',()=>{clearHold();release()});
   // Mobile browsers resize vertically when the address bar retracts on scroll.
   window.addEventListener('resize',()=>{
     clearHold();
     if(drag&&drag.width!==window.innerWidth)release();
   });
   root.addEventListener('contextmenu',e=>{
     if((bar(e)||levels(e))&&(hold||drag||suppress||e.pointerType==='touch'))e.preventDefault();
   },true);
   root.addEventListener('dragstart',e=>{if(bar(e)||levels(e))e.preventDefault()},true);
   root.addEventListener('keydown',e=>{
     if(e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
     clearHold();
     if(!active()&&e.key!=='F2'&&!(e.shiftKey&&e.key==='F10'))return;
     if(root.querySelector('dialog[open]'))return;
     const rail=levels(e),strip=rail||bar(e),el=e.target.closest?.(selector);
     if(e.key==='Escape'){
       e.preventDefault();e.stopImmediatePropagation();
       if(drag)release();else finish(false);
       return;
     }
     if(!strip||e.target.closest(exclude))return;
     if(!active()){
       e.preventDefault();
       if(rail)startLevels();
       else start(el?.dataset.widget);
       return;
     }
     if(rail||!el||drag||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
     e.preventDefault();
     const items=[...strip.querySelectorAll(selector)],from=items.indexOf(el);
     const next=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1;
     reorder(items,from,from+next);
   },true);
 }
 return Object.freeze({bind,animate});
})();
