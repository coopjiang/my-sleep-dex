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
 strip.hidden=closeButton.hidden=true;
 header.append(strip);
 header.querySelector('.extras').prepend(closeButton);
 const gap=10;
 header.style.setProperty('--pd-gap',gap+'px');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const text=(en,zh)=>lang==='zh'?zh:en;
 const safe=s=>String(s||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const panel=tools;
 let page,pinHeight=0,travel=0,progress=0,manual=false,atY=0,scrollIntent=false,editing=false;
 let frame,measuring=true,rebuild=true,settleTimer,motion;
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
   const query=get('#query')?.value.trim();
   const search=()=>group(icon('search',16)+(query?' <b>'+safe(query)+'</b>':''),query?'pd-flex pd-on':'');
   const star=()=>group(icon('star',16),'pd-star '+status('[data-action=favorites],[data-action=dex-favorites]'));
   const level=get('.cx-level button'+selected);
   const form=get('.cx-form button'+selected);
   const preview=()=>{
     const current=level?'Lv. '+safe(level.textContent):text('Current','当前');
     const mode=form?.dataset.v||form?.dataset.id;
     const upgrade=mode==='upgraded'?text('Max','强化'):text('Evo','进化');
     return group(current+(form?' · '+upgrade:''),'pd-flex');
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
       (get('.cx-level,.cx-form')?preview():'')+group(symbol('.cx-filter'),get('.has-filters')?'pd-on pd-filter-active':'')+
       (get('#query')?search():'')+group((get('.cx-add')?icon('plus',16):'')+symbol('.cx-reverse')+
        (symbol('.cx-layout button'+selected)||symbol('.cx-layout button'))+symbol('.cx-icon'),'pd-actions')+group(result,'pd-results');
     break;
   }
   case 'ingredients':
     row=group(icon('ingredients',17)+label('#bx-min option:checked'),'pd-flex')+search()+star();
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
   strip.innerHTML=`<span class="shell pd-line" aria-hidden="true">${row}<span class="pd-caret">${icon('down',21)}</span></span>`;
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
     manual=false;
     rebuild=true;
   }
   editing=!!panel.querySelector('.bq-bar.is-editing');
   if(page==='box')window.BoxFilters?.measure?.(panel);
   pinHeight=header.getBoundingClientRect().height+gap;
   const height=panel.offsetHeight;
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
 function clearPanel(){
   motion?.cancel();
   panel.classList.remove('pd-panel','pd-stuck','pd-folding','pd-folded');
   panel.style.removeProperty('--pd-fold');
   panel.inert=false;
 }
 function paint(p,animate=false){
   const before=progress;
   progress=p;
   const part=p>0&&p<1,folded=p===1;
   // Leave no transforms or clipping on open controls. Nested sheets, drag
   // handles and the quick-level editor use viewport-relative positioning.
   motion?.cancel();
   panel.classList.toggle('pd-folding',part);
   panel.classList.toggle('pd-folded',folded);
   panel.inert=folded;
   panel.style.setProperty('--pd-fold',p);
   strip.hidden=p===0;
   strip.inert=p<.5;
   if(!strip.hidden)strip.style.setProperty('--pd-fold',p);
   closeButton.hidden=!manual||editing;
   if(animate&&p!==before&&!reduced.matches){
     // Reveal an opaque panel rather than fading two sets of text over
     // one another. Animation styles expire before any long-press edit.
     const clip=fold=>({
       clipPath:'inset(0 0 '+fold*travel+'px round 12px)',
       transform:'scale('+(1-fold*.05)+')',visibility:'visible'
     });
     motion=panel.animate([clip(before),clip(p)],{
       duration:folded?150:210,easing:'cubic-bezier(.22,.8,.25,1)'
     });
     const showing=p===0?closeButton:strip;
     if(!showing.hidden)showing.animate([{opacity:0,translate:'0 -5px'},{opacity:1,translate:'none'}],{duration:160});
   }
 }
 function update(){
   frame=0;
   const changed=measuring;
   if(changed)measure();
   const delta=pinHeight-origin.getBoundingClientRect().top;
   const docked=travel>0&&delta>0;
   if(!docked)manual=false;
   if(changed){atY=scrollY;scrollIntent=false}
   panel.classList.toggle('pd-stuck',docked);
   header.classList.toggle('pd-pinned',docked);
   if(editing){
     motion?.cancel();
     closeButton.hidden=true;
     return;
   }
   const input=panel.contains(document.activeElement)&&document.activeElement.matches('input,textarea');
   // Some scrolling surfaces send only a scroll event (including the
   // scrollbar). Allow small automatic focus adjustments on those paths.
   const distance=Math.abs(scrollY-atY);
   const resume=manual&&distance>(scrollIntent?16:stripHeight)&&!input&&!document.querySelector('dialog[open]');
   if(resume)manual=false;
   const ratio=docked&&!manual&&!input?Math.min(1,delta/travel):0;
   const p=reduced.matches?Number(ratio>=.75):ratio;
   if(changed||p!==progress||(!closeButton.hidden)!==manual)paint(p,resume&&p===1);
   clearTimeout(settleTimer);
   if(p>0&&p<1){
     // A short swipe should not strand the user on half a toolbar.
     settleTimer=setTimeout(()=>{
       if(progress!==p||manual||editing)return;
       paint(p>.82?1:0,true);
     },125);
   }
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
   if(!panel||editing)return;
   manual=true;
   atY=scrollY;
   scrollIntent=false;
   clearTimeout(settleTimer);
   paint(0,true);
   if(event.detail===0)panel.querySelector('button:not(:disabled),a,input')?.focus({preventScroll:true});
 }
 function close(focus){
   if(!manual||editing)return;
   manual=false;
   panel.querySelector('input:focus')?.blur();
   paint(1,true);
   if(focus)strip.focus({preventScroll:true});
 }
 strip.addEventListener('click',open);
 document.addEventListener('click',e=>{
   if(e.target===panel&&progress>0&&progress<1)open(e);
 });
 closeButton.addEventListener('click',e=>close(e.detail===0));
 function startScroll(){
   if(manual&&!editing&&!scrollIntent&&!document.querySelector('dialog[open]'))scrollIntent=true;
 }
 window.addEventListener('wheel',startScroll,{passive:true});
 window.addEventListener('touchmove',startScroll,{passive:true});
 window.addEventListener('pointerdown',e=>{
   scrollIntent=false;
   atY=scrollY;
   if(e.target===document.documentElement)startScroll();
 },true);
 document.addEventListener('keydown',e=>{
   if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))startScroll();
   if(e.key!=='Escape'||!manual||editing||e.defaultPrevented||e.target.closest('dialog'))return;
   close(true);
 });
 document.addEventListener('click',e=>{
   if(!manual||editing||e.target.closest('dialog')||header.contains(e.target)||panel.contains(e.target))return;
   close(false);
 },true);
 document.addEventListener('focusout',e=>{
   if(e.target.matches('input')&&panel?.contains(e.target))schedule();
 });
 const sizes=new ResizeObserver(resize);
 for(const el of [header,panel,document.querySelector('#scene')])sizes.observe(el);
 // Shortcut editing and the Candy subpage can replace a row without render().
 new MutationObserver(refresh).observe(tools,{childList:true});
 window.addEventListener('resize',resize);
 window.addEventListener('scroll',schedule,{passive:true});
 window.addEventListener('hashchange',()=>{manual=false;refresh()});
 refresh();
 return {refresh};
})();
