// The Box redraws the strip on edit and drop. Listen on its stable ancestor
// so releasing a long press cannot click through to the new controls.
window.BoxFilterReorder=(()=>{
 'use strict';
 const selector='.bq-controls > .bq-widget[data-widget]';
 const bar=e=>e.target.closest?.('.bq-bar');
 const exclude='[inert],dialog,.bq-actions,.bq-remove,.bq-edit';
 // Wrapped controls have different widths. Find the nearest row first,
 // then use each cell's edges rather than assuming a uniform grid.
 function destination(boxes,x,y){
   const heights=boxes.map(r=>Math.abs((r.top+r.bottom)/2-y));
   const row=Math.min(...heights);
   let best=Infinity,index;
   boxes.forEach((r,i)=>{
     if(heights[i]>row+5)return;
     const distance=Math.max(0,r.left-x,x-r.right);
     if(distance<best){index=i;best=distance}
   });
   return index;
 }
 function bind(root,{start,startLevels,move,finish,active}){
   let hold,drag,suppress=false;
   // Only Box opts in to editing the fixed level rail. It never participates
   // in the shortcut drag layout, even while the editor is open.
   const levels=e=>startLevels&&e.target.closest?.('[data-bq-levels]');
   function clearHold(){
     if(!hold)return;
     clearTimeout(hold.timer);
     hold=null;
   }
   // Capture the visible positions before interrupting a previous move.
   // Hit testing uses the new flex layout, never the in-flight animation.
   const effects=new WeakMap();
   function snapshot(items,lifted){
     const enabled=items[0].animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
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
       if(!prior||!rect.width)continue;
       const dx=prior.left-rect.left+(prior.width-rect.width)/2,dy=prior.top-rect.top;
       const dw=prior.width-rect.width;
       if(Math.hypot(dx,dy,dw)<3)continue;
       effects.set(el,el.animate([
         {translate:dx+'px '+dy+'px',scale:prior.width/rect.width+' 1'},
         {translate:'0 0',scale:'1 1'}
       ],{duration:170,easing:'cubic-bezier(.2,.8,.3,1)'}));
     }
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
     if(!d.ghost)return;
     const before=d.el.isConnected&&snapshot(d.items,d);
     d.ghost.remove();
     d.el.classList.remove('bq-placeholder');
     for(const item of d.items)item.style.removeProperty('order');
     if(commit&&d.to!==d.from)reorder(d.items,d.from,d.to,before);
     else settle(d.items,before);
   }
   function lift(d){
     const {el,list}=d;
     for(const item of d.items)effects.get(item)?.cancel();
     const ghost=d.ghost=el.cloneNode(true);
     el.classList.add('bq-placeholder');
     const rect=el.getBoundingClientRect(),bounds=list.getBoundingClientRect();
     d.grabX=d.startX-rect.left;d.grabY=d.startY-rect.top;
     d.anchorX=d.startX-bounds.left;d.anchorY=d.startY-bounds.top;
     d.dx=d.dy=0;
     ghost.classList.remove('bq-added');
     ghost.classList.add('bq-dragging');
     ghost.setAttribute('inert','');
     ghost.setAttribute('aria-hidden','true');
     Object.assign(ghost.style,{position:'fixed',left:'0',top:'0',margin:'0',maxWidth:'none',
       width:rect.width+'px',height:rect.height+'px',pointerEvents:'none'});
     list.append(ghost);
     measure(d,d.items);
     follow(d);
   }
   function measure(d,ordered){
     const bounds=d.list.getBoundingClientRect();
     d.boxes=ordered.map(el=>{
       const r=el.getBoundingClientRect();
       return {top:r.top-bounds.top,bottom:r.bottom-bounds.top,
               left:r.left-bounds.left,right:r.right-bounds.left};
     });
   }
   function position(d){
     const bounds=d.list.getBoundingClientRect();
     const x=d.x-bounds.left,y=d.y-bounds.top;
     const to=destination(d.boxes,x,y);
     if(to===d.to){
       d.anchorX=x;d.anchorY=y;
     }else{
       // A narrow chip can trade places with a wide rail, putting the
       // pointer back over the displaced chip. Require actual travel in
       // the new direction before reversing the move.
       const vertical=Math.abs(d.boxes[to].top-d.boxes[d.to].top)>8;
       const delta=vertical?y-d.anchorY:x-d.anchorX;
       if(Math.sign(to-d.to)*delta>5){
         const before=snapshot(d.items);
         const order=d.items.slice();
         order.splice(to,0,order.splice(d.from,1)[0]);
         order.forEach((el,i)=>el.style.order=String(i));
         d.to=to;d.anchorX=x;d.anchorY=y;
         measure(d,order);
         settle(d.items,before,d.el);
       }
     }
     follow(d);
   }
   function follow(d){
     // Keep the original width and grab point even when controls wrap.
     const g=d.ghost.getBoundingClientRect();
     d.dx+=d.x-d.grabX-g.left;d.dy+=d.y-d.grabY-g.top;
     d.ghost.style.translate=d.dx+'px '+d.dy+'px';
   }
   function frame(){
     const d=drag;
     if(!d||!d.el.isConnected||!active())return release();
     d.frame=0;
     position(d);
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
     if(!strip||e.target.closest(exclude)||root.querySelector('dialog[open]'))return;
     const el=e.target.closest(selector);
     const {clientX:x,clientY:y,pointerId:id}=e;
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
     drag={el,list:el.parentElement,items,id,from,to:from,startX:x,startY:y,x,y,width:window.innerWidth};
   },true);
   root.addEventListener('pointermove',e=>{
     if(hold?.id===e.pointerId&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>9){
       clearHold();suppress=true;
     }
     if(!drag||drag.id!==e.pointerId)return;
     drag.x=e.clientX;drag.y=e.clientY;
     if(!drag.ghost){
       if(Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<5)return;
       suppress=true;
       lift(drag);
     }
     if(!drag.frame)drag.frame=requestAnimationFrame(frame);
   },true);
   root.addEventListener('pointerup',e=>{
     if(hold?.id===e.pointerId)clearHold();
     if(!drag||drag.id!==e.pointerId)return;
     if(drag.ghost){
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
 return Object.freeze({bind});
})();
