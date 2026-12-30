// A saved PR shortcut is an inclusive interval. Editing it never changes the
// live filter until the enclosing shortcut editor accepts the new settings.
window.BoxPrRange=(()=>{
 'use strict';
 const t=(zh,en)=>lang==='zh'?zh:en;
 const within=(n,min,max)=>Math.max(min,Math.min(max,n));
 const valid=n=>Number.isInteger(n)&&n>=0&&n<=100;
 const keys=['min','max'];
 function summary({min,max}){
   if(min===max)return 'PR '+min;
   if(min===0&&max===100)return t('全部有评分','All rated');
   if(max===100)return 'PR ≥ '+min;
   return min?'PR '+min+' – '+max:'PR ≤ '+max;
 }
 function open({anchor,range,apply}){
   let draft=valid(range?.min)&&valid(range?.max)&&range.min<=range.max?{...range}:{min:90,max:100};
   const title=t('PR 区间','PR range');
   const names={min:t('最低','Min'),max:t('最高','Max')};
   const field=k=>`<label>${names[k]}<input type="number" min="0" max="100" step="1" inputmode="numeric"
     required data-number="${k}" aria-label="${names[k]} PR" value="${draft[k]}"></label>`;
   const thumb=k=>`<input type="range" min="0" max="100" step="1" aria-label="${names[k]} PR"
     data-limit="${k}" value="${draft[k]}"><i aria-hidden="true" data-thumb="${k}"></i>`;
   const html=`<div class="bpr-body">
     <div class="bpr-heading"><h2 tabindex="-1" autofocus>${title}</h2><output aria-live="polite">${summary(draft)}</output></div>
     <div class="bpr-fields">${field('min')}<span aria-hidden="true">–</span>${field('max')}</div>
     <div class="bpr-slider"><div class="bpr-track">${keys.map(thumb).join('')}</div></div>
     <div class="bpr-presets">${[80,90,95,98].map(n=>`<button type="button" data-preset="${n}" aria-label="PR ≥ ${n}">${n}+</button>`).join('')}</div>
     <div class="bpr-actions"><button type="button" data-action="cancel">${t('取消','Cancel')}</button>
     <button type="button" data-action="done">${t('完成','Done')}</button></div></div>`;
   const modal=window.BoxFocus.open({anchor,html,label:title,className:'bpr-dialog',
     onClose(accepted){if(accepted)apply({min:draft.min,max:draft.max})}});
   const root=modal.dialog;
   const find=s=>root.querySelector(s);
   const output=find('output'),done=find('[data-action=done]'),slider=find('.bpr-slider'),track=find('.bpr-track');
   const bounds=Object.fromEntries(keys.map(k=>[k,{
     field:find(`[data-number=${k}]`),limit:find(`[data-limit=${k}]`),thumb:find(`[data-thumb=${k}]`)
   }]));
   function draw(typing=false){
     const {min,max}=draft;
     done.disabled=false;
     output.textContent=summary(draft);
     for(const key of keys){
       const {field,limit}=bounds[key];
       if(!typing)field.value=draft[key];
       field.removeAttribute('aria-invalid');
       limit.value=draft[key];
       track.style.setProperty('--'+key,draft[key]+'%');
     }
     for(const button of root.querySelectorAll('[data-preset]')){
       button.setAttribute('aria-pressed',String(+button.dataset.preset===min&&max===100));
     }
   }
   function setLimit(key,value){
     draft[key]=key==='min'?within(value,0,draft.max):within(value,draft.min,100);
     draw();
   }
   function readFields(){
     const min=bounds.min.field.valueAsNumber,max=bounds.max.field.valueAsNumber;
     if(valid(min)&&valid(max)&&min<=max){
       draft={min,max};
       draw(true);
       return;
     }
     done.disabled=true;
     output.textContent=valid(min)&&valid(max)?t('最低 ≤ 最高','Min ≤ Max'):t('整数 0–100','0–100 only');
     for(const k of keys){
       const {field}=bounds[k];
       field.setAttribute('aria-invalid',String(!valid(field.valueAsNumber)||min>max));
     }
   }
   for(const key of keys){
     const {field,limit}=bounds[key];
     field.addEventListener('input',readFields);
     field.addEventListener('focus',()=>field.select());
     limit.addEventListener('input',()=>setLimit(key,limit.valueAsNumber));
   }
   // Each native range handles keyboard and assistive input. Pointer dragging
   // uses the common track, with one thumb's clearance between the two limits
   // so both handles remain reachable even at exactly the same percentile.
   let drag;
   function slide(e){
     if(!drag||e.pointerId!==drag.id)return;
     const value=Math.round(100*(e.clientX-drag.origin)/drag.width);
     setLimit(drag.key,value);
   }
   slider.addEventListener('pointerdown',e=>{
     if(!e.isPrimary||e.button!==0||drag)return;
     e.preventDefault();
     const center=k=>{
       const r=bounds[k].thumb.getBoundingClientRect();
       return r.left+r.width/2;
     };
     const key=e.clientX<(center('min')+center('max'))/2?'min':'max';
     const width=track.getBoundingClientRect().width;
     if(!width)return;
     const offset=e.clientX-center(key);
     const origin=center(key)-draft[key]*width/100+(Math.abs(offset)<15?offset:0);
     drag={id:e.pointerId,key,width,origin};
     bounds[key].limit.focus({preventScroll:true});
     slider.setPointerCapture(e.pointerId);
     slider.dataset.active=key;
     slide(e);
   });
   slider.addEventListener('pointermove',slide);
   slider.addEventListener('lostpointercapture',e=>{
     if(drag?.id!==e.pointerId)return;
     drag=null;
     delete slider.dataset.active;
   });
   root.addEventListener('click',e=>{
     const b=e.target.closest('button');
     if(!b)return;
     if(b.dataset.preset){draft={min:+b.dataset.preset,max:100};draw()}
     if(b.dataset.action==='cancel')modal.close(false);
     if(b.dataset.action==='done'&&!done.disabled)modal.close(true);
   });
   root.addEventListener('keydown',e=>{
     if(e.key==='Enter'&&!e.isComposing&&e.target.dataset.number&&!done.disabled){
       e.preventDefault();
       modal.close(true);
     }
   });
   draw();
   return modal;
 }
 return Object.freeze({open});
})();
