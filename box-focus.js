// Zoom a toolbar control into a top-layer editor without moving the toolbar.
window.BoxFocus=(()=>{
 'use strict';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function open({anchor,html,label,className='',onReturn,onClose}){
   const dialog=document.createElement('dialog'),previous=document.activeElement;
   const viewport=window.visualViewport;
   let motion,closing=false,finished=false,accepted=false,backdrop=false;
   dialog.className=('box-focus '+className).trim();
   dialog.setAttribute('aria-label',label);
   dialog.innerHTML=html;
   // Do not automatically open the keyboard when the first control is search.
   if(!dialog.querySelector('[autofocus]'))dialog.autofocus=true;
   if(document.documentElement.clientWidth<window.innerWidth)dialog.setAttribute('data-gutter','');

   // iOS leaves the layout viewport intact when showing the software keyboard.
   function fit(){
     if(!viewport)return;
     const zoomed=viewport.scale!==1,top=zoomed?0:viewport.offsetTop;
     const height=zoomed?window.innerHeight:viewport.height;
     dialog.style.setProperty('--focus-height',height+'px');
     dialog.style.setProperty('--focus-top',top+'px');
     dialog.style.setProperty('--focus-bottom',Math.max(0,window.innerHeight-top-height)+'px');
   }
   function finish(){
     if(finished)return;
     finished=true;
     window.removeEventListener('hashchange',leave);
     viewport?.removeEventListener('resize',fit);
     viewport?.removeEventListener('scroll',fit);
     anchor?.classList.remove('box-focus-origin');
     if(dialog.open)dialog.close();
     dialog.remove();
     if(anchor?.isConnected){
       const target=anchor.contains(previous)?previous:
         anchor.tabIndex>=0?anchor:anchor.querySelector('button:enabled,[tabindex="0"]');
       target?.focus({preventScroll:true});
     }
     onClose?.(accepted);
   }
   function leave(){accepted=false;finish()}
   function zoom(out){
     if(reduced.matches||!dialog.animate||!anchor?.isConnected)return;
     const source=anchor.getBoundingClientRect();
     if(!source.width||!source.height)return;
     // Closing can interrupt the opening. Start from the painted frame, then
     // remeasure the untransformed card (choices may have changed its size).
     const style=getComputedStyle(dialog);
     const current={transform:style.transform,opacity:style.opacity};
     motion?.cancel();
     const card=dialog.getBoundingClientRect();
     if(!card.width||!card.height)return;
     const x=source.left-card.left+(source.width-card.width)/2;
     const y=source.top-card.top+(source.height-card.height)/2;
     const small={transform:'translate('+x+'px,'+y+'px) scale('+source.width/card.width+','+source.height/card.height+')',opacity:.75};
     return dialog.animate(out?[current,small]:[small,current],out?
       {duration:170,easing:'cubic-bezier(.4,0,.35,1)',fill:'forwards'}:
       {duration:250,easing:'cubic-bezier(.18,.84,.22,1)'});
   }
   function close(save=false){
     if(closing||finished)return;
     closing=true;
     accepted=save===true;
     dialog.setAttribute('data-closing','');
     if(onReturn){
       // A resizable control can land on a different row. Let its editor
       // lay out the draft before restoring visibility and keyboard focus.
       motion?.cancel();
       const result=onReturn(accepted,!reduced.matches&&!!dialog.animate);
       if(result?.target&&result.target!==anchor){
         anchor?.classList.remove('box-focus-origin');
         anchor=result.target;
         anchor.classList.add('box-focus-origin');
       }
       motion=result?.motion;
     }else motion=zoom(true);
     if(motion)motion.onfinish=motion.oncancel=finish;
     else finish();
   }
   function outside(e){
     if(e.target!==dialog)return false;
     const r=dialog.getBoundingClientRect();
     return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;
   }
   // Releasing a long press or dragging a slider past the edge is not a tap.
   dialog.addEventListener('pointerdown',e=>{backdrop=e.isPrimary&&e.button===0&&outside(e)});
   dialog.addEventListener('pointercancel',()=>{backdrop=false});
   dialog.addEventListener('click',e=>{
     e.stopPropagation();
     if(closing){e.stopImmediatePropagation();return}
     if(backdrop&&outside(e))close();
     backdrop=false;
   });
   dialog.addEventListener('keydown',e=>{
     if(e.key!=='Escape'||e.isComposing||e.defaultPrevented)return;
     e.preventDefault();
     e.stopPropagation();
     close();
   });
   dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
   dialog.addEventListener('close',finish,{once:true});
   window.addEventListener('hashchange',leave);
   viewport?.addEventListener('resize',fit);
   viewport?.addEventListener('scroll',fit);
   fit();
   document.body.append(dialog);
   dialog.showModal();
   anchor?.classList.add('box-focus-origin');
   motion=zoom(false);
   return {dialog,close};
 }
 return Object.freeze({open});
})();
