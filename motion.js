// Animate explicit interactions only. Background ratings and sync keep the
// live DOM stable. No snapshots of the Box or full-list animation layers.
window.DexMotion=(()=>{
 'use strict';
 const quiet=matchMedia('(prefers-reduced-motion: reduce)');
 const enabled=()=>!quiet.matches&&!!Element.prototype.animate;
 const running=new WeakMap();
 function enter(el,x=0,y=0){
   if(!el||!enabled())return;
   running.get(el)?.cancel();
   running.set(el,el.animate([{opacity:.45,translate:x+'px '+y+'px'},{opacity:1,translate:'0 0'}],
     {duration:180,easing:'cubic-bezier(.2,0,0,1)'}));
 }
 function move(from,to){
   if(!to||!from?.width||!enabled())return;
   const rect=to.getBoundingClientRect();
   if(!rect.width||Math.abs(from.top-rect.top)>12)return;
   const dx=from.left-rect.left+(from.width-rect.width)/2;
   if(Math.abs(dx)<1)return;
   const style=getComputedStyle(to);
   if(to.tagName!=='A'){
     if(style.backgroundColor==='rgba(0, 0, 0, 0)')return;
     to.style.setProperty('--tab-color',style.backgroundColor);
     to.style.setProperty('--tab-shadow',style.boxShadow);
   }
   to.style.setProperty('--from-x',dx+'px');
   to.style.setProperty('--from-width',from.width/rect.width);
   to.classList.add('move-tab');
   const done=()=>{
     to.classList.remove('move-tab');
     for(const key of ['--from-x','--from-width','--tab-color','--tab-shadow'])to.style.removeProperty(key);
   };
   setTimeout(done,260);
 }
 function beforePage(){
   return enabled()?document.querySelector('nav [aria-current]')?.getBoundingClientRect():null;
 }
 function page(from){
   if(!enabled()||!from)return;
   const current=document.querySelector('nav [aria-current]');
   move(from,current);
   enter(document.querySelector('#scene>div'),current.getBoundingClientRect().left<from.left?-10:10);
   enter(document.querySelector('#tools'),0,5);
 }
 // The toolbar may be replaced by the app. Match each rail by its location
 // before rendering, then animate the new indicator without moving its text.
 document.addEventListener('click',event=>{
   if(!enabled())return;
   const button=event.target.closest('button');
   if(!button)return;
   const rail=button.parentElement;
   const kind=['cx-level','cx-form','cx-sort-dir','lt-tabs','dp-levels','seg'].find(k=>rail?.classList.contains(k));
   const pane=button.closest('.bf-tabs,.cx-sort-tabs,.dp-goals,.dp-pages,.iv-picker,.iv-choices,.lt-tabs,.bp-slots');
   if(!kind&&!pane)return;
   const selector=kind?'.'+kind:'';
   const old=kind&&rail.querySelector('[aria-pressed=true]');
   if(button===old)return;
   const from=old?.getBoundingClientRect();
   const index=from?Array.from(document.querySelectorAll(selector)).indexOf(rail):-1;
   requestAnimationFrame(()=>{
     if(from)move(from,document.querySelectorAll(selector)[index]?.querySelector('[aria-pressed=true]'));
     if(pane){
       const content=document.querySelector('dialog[open] :is(.bf-body,.cx-sort-scroll,.bp-content)')||
         document.querySelector('#result :is(.lt-list,.dp-ranks,.iv-summary,.dp-list,.dp-grid)');
       if(content&&content.offsetHeight<innerHeight*3)enter(content,0,4);
     }
   });
 },true);
 // Only a bottom sheet has rounded top corners and square bottom corners.
 // The full-screen Pokémon editor keeps its own Back and unsaved-draft guard.
 const phone=matchMedia('(max-width:799px), (pointer:coarse)');
 const handles='.bf-head,.cx-sheet-head,.bp-grip,.bp-top,.ds-top,.bd-review-head,.bd-discard-info,.modalhead';
 let pull;
 function cancelSheet(sheet){
   if(!sheet.open)return;
   // Follow the same cancel path as Escape so a nested editor can keep its
   // draft and a choice sheet can unwind its own history entry.
   if(sheet.requestClose)sheet.requestClose();
   else if(sheet.dispatchEvent(new Event('cancel',{cancelable:true})))sheet.close();
 }
 function release(close=false){
   if(!pull)return;
   const {sheet,y,height,locked}=pull;
   pull=null;
   sheet.removeEventListener('touchmove',slide);
   if(!locked)return;
   sheet.style.removeProperty('transform');
   if(!sheet.open||!y)return;
   if(!enabled()){if(close)cancelSheet(sheet);return}
   const end=close?height:0;
   const animation=sheet.animate([{transform:`translateY(${y}px)`},{transform:`translateY(${end}px)`}],
     {duration:close?155:205,fill:close?'forwards':'none',easing:close?'cubic-bezier(.3,0,1,1)':'cubic-bezier(.15,.8,.2,1)'});
   running.set(sheet,animation);
   if(close)animation.onfinish=()=>{
     if(running.get(sheet)!==animation)return;
     // This exit already finished. Skip the normal fade so the sheet
     // doesn't reappear for a frame as it leaves the top layer.
     sheet.classList.add('dex-slid');
     cancelSheet(sheet);
     animation.cancel();
     if(sheet.open)sheet.classList.remove('dex-slid');
   };
 }
 function slide(e){
   if(!pull)return;
   const p=pull,finger=e.touches[0];
   if(e.touches.length!==1||!p.sheet.open||!e.cancelable)return release();
   const y=finger.clientY-p.startY,x=Math.abs(finger.clientX-p.startX);
   if(!p.locked){
     if(Math.max(Math.abs(y),x)<7)return;
     if(y<=x*1.25)return release();
     p.locked=true;
   }
   e.preventDefault();
   p.y=Math.min(p.height,Math.max(0,y));
   p.sheet.style.transform=`translate3d(0,${p.y}px,0)`;
 }
 document.addEventListener('touchstart',e=>{
   if(pull)release();
   if(!phone.matches||e.touches.length!==1)return;
   const target=e.target,sheet=target.closest('dialog[open]');
   if(!sheet||target.closest('input,textarea,select,label,a,[contenteditable],[role=slider],.ds-trigger,.bp-finish,.bf-foot,.cx-sheet-foot'))return;
   const style=getComputedStyle(sheet);
   if(style.borderBottomLeftRadius!=='0px'||style.borderTopLeftRadius==='0px')return;
   const {clientX:x,clientY:y}=e.touches[0],rect=sheet.getBoundingClientRect();
   // Leave screen-edge navigation, backdrop taps and mid-scroll gestures to Safari.
   if(x<24||x>innerWidth-24||y<rect.top||y>rect.bottom)return;
   if(!target.closest(handles)&&y>rect.top+18){
     for(let node=target;node;node=node.parentElement){
       if(node.scrollTop>1)return;
       if(node===sheet)break;
     }
   }
   running.get(sheet)?.cancel();
   pull={sheet,startX:x,startY:y,time:e.timeStamp,height:rect.height,y:0};
   // Only a candidate sheet needs a non-passive move listener. The page
   // and any gesture starting partway down a list keep native scrolling.
   sheet.addEventListener('touchmove',slide,{passive:false});
 },{passive:true,capture:true});
 document.addEventListener('touchend',e=>{
   if(!pull)return;
   const {y,time,height,locked}=pull;
   if(locked&&e.cancelable)e.preventDefault();
   const threshold=Math.min(110,Math.max(52,height*.18));
   release(!e.touches.length&&(y>=threshold||y>=42&&y>(e.timeStamp-time)*.65));
 },{capture:true,passive:false});
 document.addEventListener('touchcancel',()=>release(),{capture:true,passive:true});
 document.addEventListener('close',e=>{
   if(pull?.sheet===e.target)release();
   if(!e.target.open)running.get(e.target)?.cancel();
   e.target.classList.remove('dex-slid');
 },true);
 return Object.freeze({page,beforePage,enter});
})();
