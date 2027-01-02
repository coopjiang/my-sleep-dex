// The strip is one disclosure. Only the real, expanded controls handle edits.
window.PageDock=(()=>{
 'use strict';
 const header=document.querySelector('body > header');
 const origin=document.createElement('div');
 origin.className='pd-origin';
 const strip=document.createElement('button'),closeButton=document.createElement('button');
 strip.className='pd-strip';
 closeButton.className='pd-close';
 closeButton.innerHTML=icon('up',22);
 closeButton.setAttribute('aria-expanded','true');
 strip.type=closeButton.type='button';
 strip.inert=closeButton.hidden=true;
 header.append(strip);
 const gap=10;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const text=(en,zh)=>lang==='zh'?zh:en;
 const safe=s=>String(s||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const panel=tools;
 let page,pinHeight=0,travel=0,folded=false,manual=false,foldFrom=Infinity,editing=false;
 let frame,measuring=true,rebuild=true,motion;
 const stripHeight=44;
 const selected='[aria-pressed=true]';
 function summary(){
   const get=s=>panel.querySelector(s);
   const value=s=>safe(get(s)?.textContent.trim());
   const image=el=>el?.querySelector('img')?.outerHTML||'';
   const symbol=s=>get(s)?.querySelector('svg')?.outerHTML||'';
   const group=(value,cls='')=>value?`<span class="pd-group ${cls}">${value}</span>`:'';
   const status=s=>get(s)?.matches(selected)?'pd-on':'pd-off';
   const label=(s,alt='')=>`<b>${value(s)||alt}</b>`;
   const query=state.q?.trim();
   const search=()=>group(icon('search',16)+(query?' <b>'+safe(query)+'</b>':''),query?'pd-search pd-flex pd-on':'pd-search');
   const star=()=>group(icon('star',16),'pd-star '+status('[data-action=dex-favorites]'));
   const level=get('.cx-level button'+selected);
   const form=get('.cx-form button'+selected);
   const preview=(minimum=false)=>{
     const current=level?(minimum?text('Min Lv. ','最低等级 '):'Lv. ')+safe(level.textContent):text('Current','当前');
     const mode=form?.dataset.v||form?.dataset.id||form?.dataset.i;
     const upgrade=mode==='upgraded'?text('Max','强化'):text('Evo','进化');
     return group('<b>'+current+(form?' · '+upgrade:'')+'</b>','pd-flex pd-preview');
   };
   let row='';
   switch(page){
   case 'box':{
     if(get('.cx-candy-nav')){
       row=group(image(get('.cx-candy-nav'))+label('.cx-candy-nav span'),'pd-flex')+search();
       break;
     }
     const result=safe(document.querySelector('#lead [data-box-results]')?.textContent);
     const specs=[...panel.querySelectorAll('.cx-spec[data-cx=spec]')].map(btn=>
       `<i class="cx-spec ${btn.matches(selected)?'pd-chosen':''}" data-v="${btn.dataset.v}">${image(btn)}</i>`).join('');
     row=group(specs,get('.cx-spec[data-cx=all]'+selected)?'':'pd-filtered')+
       (get('.cx-level,.cx-form')?preview():'')+group(symbol('.cx-filter'),get('.has-filters')?'pd-on pd-filter-active':'pd-filter-idle')+
       (get('#query')?search():'')+group((get('.cx-add')?icon('plus',16):'')+symbol('.cx-reverse')+
        symbol('.bq-favorites')+(symbol('.cx-layout button'+selected)||symbol('.cx-layout button'))+symbol('.cx-icon'),'pd-actions')+group(result,'pd-results');
     break;
   }
   case 'ingredients':
     row=group(icon('ingredients',17))+preview(true)+search();
     break;
   case 'teams':
     row=group(image(get('.iv-options button'))+label('.iv-options b'),'pd-flex pd-area')+
       group(get('.iv-trio')?.innerHTML||'','pd-fruit')+preview()+
       group(image(get('.iv-choices button'+selected)),'pd-mode');
     break;
   case 'training':{
     const active='.lt-tabs button'+selected;
     row=group(image(get(active)))+
       group(label('[data-lt=target] option:checked'),'pd-flex')+
       group(label('[data-lt=metric] option:checked',value('.lt-title b')),'pd-flex')+
       group(icon('teams',17),status('.lt-team'));
     break;
   }
   case 'dex':
     row=group(symbol('.dp-pages [aria-current]')+label('.dp-pages [aria-current]'),'pd-flex')+
       group(image(get('.dp-goals button'+selected))+value('.dp-levels button'+selected))+
       group(symbol('.form-toggle'),status('.form-toggle'))+search()+star();
     break;
   }
   strip.innerHTML=`<span class="pd-line" aria-hidden="true">${row}<span class="pd-caret">${icon('down',21)}</span></span>`;
   const description=[...strip.querySelectorAll('.pd-group')].map(g=>g.textContent.trim()).filter(Boolean).join(' · ');
   strip.setAttribute('aria-label',text('Expand controls','展开操作栏')+(description?' · '+description:''));
   strip.setAttribute('aria-controls',panel.id);
   strip.setAttribute('aria-expanded','false');
 }
 // The original panel reserves its full space. Measuring a zero-height sibling
 // avoids deriving scroll progress from the very element that is shrinking.
 function measure(){
   measuring=false;
   if(origin.nextElementSibling!==tools)tools.before(origin);
   if(page!==state.page){
     clearPanel();
     page=state.page;
     rebuild=true;
   }
   editing=!!panel.querySelector('.bq-bar.is-editing');
   window.BoxFilters?.measure?.(panel);
   const headerHeight=header.getBoundingClientRect().height;
   document.documentElement.style.setProperty('--pd-header',headerHeight+'px');
   header.classList.toggle('pd-fixed',true);
   pinHeight=headerHeight+gap;
   const height=panel.offsetHeight,width=panel.offsetWidth;
   // A saved single-column layout can also be shown in a wide window.
   strip.style.setProperty('--pd-limit',Math.min(width,800)+'px');
   strip.classList.toggle('pd-narrow',width<640);
   strip.classList.toggle('pd-small',width<390);
   // Toolbar mounts replace all children. Reuse the same edge tab on each
   // populated page, without making an empty #tools take up space.
   if(height&&closeButton.parentNode!==panel)panel.append(closeButton);
   travel=height?Math.max(24,height-stripHeight):0;
   document.documentElement.style.setProperty('--pd-nav',pinHeight+'px');
   panel.classList.toggle('pd-panel',!!height);
   if(rebuild&&!editing){
     rebuild=false;
     if(height)summary();
     closeButton.setAttribute('aria-label',text('Collapse controls','收起操作栏'));
     closeButton.setAttribute('aria-controls',panel.id);
   }
 }
 function stopMotion(){
   const current=motion;
   motion=null;
   current?.cancel();
   origin.style.removeProperty('--pd-guard');
   origin.style.removeProperty('--pd-width');
 }
 function clearPanel(){
   stopMotion();
   manual=folded=false;
   foldFrom=Infinity;
   strip.inert=true;
   panel.classList.remove('pd-panel','pd-stuck','pd-folded');
   panel.inert=false;
 }
 function paint(next,animate=false){
   const changed=next!==folded;
   folded=next;
   // Leave no transforms or clipping on open controls. Nested sheets, drag
   // handles and the quick-level editor use viewport-relative positioning.
   panel.classList.toggle('pd-folded',folded);
   panel.inert=folded;
   strip.inert=!folded;
   closeButton.hidden=!manual||editing;
   if(!changed)return;
   if(!animate||reduced.matches)return stopMotion();
   // A direction change during the reveal continues from the visible edge.
   if(motion){
     motion.reverse();
     return;
   }
   const width=panel.offsetWidth;
   const inset=Math.max(0,(width-strip.offsetWidth)/2);
   const clip=fold=>({
     clipPath:fold?`inset(0 ${inset}px ${travel}px round 22px)`:'inset(-24px -36px -52px round 16px)',
     visibility:'visible'
   });
   // Only shield the moving panel's footprint. Cards to either side stay live.
   origin.style.setProperty('--pd-guard',panel.offsetHeight+'px');
   origin.style.setProperty('--pd-width',width+'px');
   const transition=motion=panel.animate([clip(!folded),clip(folded)],{
     duration:folded?170:210,easing:'cubic-bezier(.22,.8,.25,1)'
   });
   transition.onfinish=transition.oncancel=()=>{
     if(motion===transition)stopMotion();
   };
 }
 function update(){
   frame=0;
   const changed=measuring;
   if(changed)measure();
   const delta=pinHeight-origin.getBoundingClientRect().top;
   const docked=travel>0&&delta>0;
   if(!docked){
     manual=false;
     foldFrom=Infinity;
     if(motion)stopMotion();
   }
   panel.classList.toggle('pd-stuck',docked);
   header.classList.toggle('pd-pinned',docked);
   if(editing){
     stopMotion();
     closeButton.hidden=true;
     return;
   }
   const input=panel.contains(document.activeElement)&&document.activeElement.matches('input,textarea');
   // Once opened, stay open for the entire floating session. If the user
   // closes near the origin, don't undo that choice on the next scroll tick.
   const threshold=folded?Math.min(travel,foldFrom)-14:travel;
   const next=docked&&!manual&&!input&&delta>=threshold;
   if(!next)foldFrom=Infinity;
   if(changed||next!==folded||(!closeButton.hidden)!==manual)paint(next,docked&&!changed);
 }
 function schedule(){
   if(!frame)frame=requestAnimationFrame(update);
 }
 function resize(){
   measuring=true;
   schedule();
 }
 function refresh(){
   rebuild=true;
   resize();
 }
 function open(event){
   if(!folded||editing)return;
   manual=true;
   foldFrom=Infinity;
   paint(false,true);
   if(event.detail===0)panel.querySelector('button:not(:disabled),a,input')?.focus({preventScroll:true});
 }
 function close(focus){
   if(!manual||editing)return;
   manual=false;
   foldFrom=pinHeight-origin.getBoundingClientRect().top;
   panel.querySelector('input:focus')?.blur();
   paint(true,true);
   if(focus)strip.focus({preventScroll:true});
 }
 strip.addEventListener('click',open);
 closeButton.addEventListener('click',e=>close(e.detail===0));
 document.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||!manual||editing||e.isComposing||e.defaultPrevented||e.target.closest('dialog'))return;
   close(true);
 });
 document.addEventListener('focusout',e=>{
   if(e.target.matches('input')&&panel?.contains(e.target))schedule();
 });
 const sizes=new ResizeObserver(resize);
 for(const el of [header,panel,document.querySelector('#scene')])sizes.observe(el);
 // Shortcut editing and the Candy subpage can replace a row without render().
 new MutationObserver(changes=>{
   if(changes.some(change=>change.addedNodes[0]!==closeButton))refresh();
 }).observe(tools,{childList:true});
 window.addEventListener('resize',resize);
 window.addEventListener('scroll',schedule,{passive:true});
 window.addEventListener('hashchange',()=>{manual=false;foldFrom=Infinity;refresh()});
 refresh();
 return {refresh};
})();
