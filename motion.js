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
 return Object.freeze({page,beforePage,enter});
})();
