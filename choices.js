// Selects keep their form values and change handlers. All visible controls,
// including those rendered inside a second dialog, use the same choice sheet.
window.DexChoices=(()=>{
 'use strict';
 const buttons=new WeakMap();
 let active;
 const t=(en,zh)=>lang==='zh'?zh:en;
 function title(s){
   const label=s.closest('label');
   const text=label?.querySelector(':scope > span')?.textContent||
     [...(label?.childNodes||[])].find(n=>n.nodeType===3&&n.textContent.trim())?.textContent;
   return tr((s.getAttribute('aria-label')||text||s.title||t('Choose','选择')).trim());
 }
 function caption(s,opt){
   if(!opt)return '—';
   if(s.dataset.dp==='mew-skill')return opt.label.replace(/^(.+?)( · MAX Lv\. \d+)$/,(_,name,cap)=>tr(name)+cap);
   return tr(opt.label);
 }
 function sync(s){
   const b=buttons.get(s);
   if(!b)return;
   const label=caption(s,s.options[s.selectedIndex]);
   b.textContent=label;
   b.disabled=s.disabled||!s.options.length;
   // localize() remembers the original value of each attribute node.
   b.removeAttribute('aria-label');
   b.setAttribute('aria-label',title(s)+' · '+label);
 }
 function enhance(s){
   if(buttons.has(s))return buttons.get(s);
   const b=document.createElement('button');
   b.type='button';
   b.className='ds-trigger';
   if(s.id)b.id=s.id+'-trigger';
   b.setAttribute('aria-haspopup','dialog');
   b.setAttribute('aria-expanded','false');
   b.addEventListener('click',()=>open(s));
   b.addEventListener('keydown',e=>{
     if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();open(s)}
   });
   buttons.set(s,b);
   s.hidden=true;
   s.inert=true;
   // In an implicit label the button must be the first labelable element.
   s.before(b);
   sync(s);
   s.addEventListener('change',()=>sync(s));
   return b;
 }
 function updated(records){
   for(const record of records){
     for(const node of record.addedNodes){
       if(node.nodeType!==1||!node.isConnected)continue;
       if(node.tagName==='SELECT')enhance(node);
       else if(node.childElementCount)node.querySelectorAll('select').forEach(enhance);
     }
   }
   if(active&&!active.s.isConnected)dismiss();
 }
 const observer=new MutationObserver(updated);
 observer.observe(document.body,{childList:true,subtree:true});
 document.querySelectorAll('select').forEach(enhance);

 function artwork(s,v){
   if(s.id==='bx-id'&&Object.hasOwn(names,v))
     return `<img width="38" height="38" alt="" src="img/dex/${v}.webp" loading="lazy">`;
   if(s.dataset.dp==='mew-skill'&&/^\d+$/.test(v))return Visual.skill(+v,26);
   if(s.id.startsWith('bx-sub')&&BOX_ART.subSkill[v])return `<img width="24" height="24" alt="" src="img/subSkill/${+v}.webp">`;
   const id=+(/^food-(\d+)$/.exec(v)?.[1]||(s.id.startsWith('bx-ing')?v:0));
   if(id&&food[id-1])return ing(id);
   if(v.startsWith('fx-')&&Object.hasOwn(DexPickers.outputs,v.slice(3)))return DexPickers.iconFor(v.slice(3),23);
   const key={regular:'strength',total:'strength',food:'ingredient',skill:'skillproc',favorite:'berry',berry:'berry',berryCount:'berry'}[v];
   return key?Visual.item(key,22):'';
 }
 function searchKey(s,opt,label){
   const v=opt.value;
   const mon=s.id==='bx-id'?names[v]:'';
   const n=mon?Visual.dexNumber(v):'';
   const other=mon||(s.dataset.dp==='mew-skill'?Production.skills[v]:
     s.id.startsWith('bx-sub')?BOX_ART.subSkill[v]:food[+v.replace(/^food-/,'')-1]?.name);
   return normalize([label,mon?'#'+n+' #'+Number(n):'',other,uiText[other],s.id==='bx-nature'?v:''].join(' '));
 }
 // A changed option may replace the whole panel synchronously. Resolve the
 // replacement inside its original dialog (IDs or existing data attributes).
 function currentField(s,scope){
   if(s.isConnected)return s;
   if(s.id)return document.getElementById(s.id);
   const attrs=[...s.attributes].filter(a=>a.name.startsWith('data-'));
   if(attrs.length)return [...scope.querySelectorAll('select')].find(el=>attrs.every(a=>el.getAttribute(a.name)===a.value));
 }
 function dismiss(index){
   if(!active)return false;
   const {s,sheet,host,url}=active;
   active=undefined;
   buttons.get(s).setAttribute('aria-expanded','false');
   sheet.close();
   sheet.remove();
   if(url&&url===location.href&&history.state?.dexChoice)history.back();
   if(!s.isConnected)return true;
   if(Number.isInteger(index)&&s.selectedIndex!==index&&s.options[index]&&!s.options[index].disabled){
     s.selectedIndex=index;
     s.dispatchEvent(new Event('change',{bubbles:true}));
   }
   const target=currentField(s,host||document);
   if(target?.isConnected)enhance(target).focus({preventScroll:true});
   return true;
 }
 function open(s){
   if(active||s.disabled||!s.isConnected)return;
   const area=s.dataset.ivSet,period=s.dataset.bpPeriod;
   const grid=area==='bonus'||area==='pot'?'numbers':period?'calendar':'';
   const search=s.options.length>=14&&!grid;
   const sheet=document.createElement('dialog');
   sheet.className='ds-sheet';
   sheet.setAttribute('aria-labelledby','ds-title');
   sheet.innerHTML=`<div class="ds-top"><h2 id="ds-title"></h2>
     <button type="button" class="ds-close" aria-label="${tr('Close')}">${icon('close',22)}</button></div>
     ${search?`<label class="ds-search">${icon('search',19)}<input type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-label="${tr('Search')}" placeholder="${s.id==='bx-id'?t('Name or Dex number','名称或图鉴编号'):tr('Search')}"></label>`:''}
     <div class="ds-list ${grid}" role="listbox" aria-labelledby="ds-title"></div>
     <div class="ds-empty" hidden role="status">${t('No matches','没有匹配项')}</div>`;
   sheet.querySelector('h2').textContent=title(s);
   const list=sheet.querySelector('.ds-list'),input=sheet.querySelector('input');
   const entries=[...s.options].map((opt,i)=>{
     const item=document.createElement('button');
     const selected=i===s.selectedIndex,label=caption(s,opt);
     item.type='button';
     item.setAttribute('role','option');
     item.setAttribute('aria-selected',String(selected));
     item.disabled=opt.disabled;
     item.tabIndex=-1;
     item.innerHTML=`${artwork(s,opt.value)}<span></span>${s.id==='bx-id'?'<small>#'+Visual.dexNumber(opt.value)+'</small>':''}${grid?'':`<i>${icon('check',16)}</i>`}`;
     item.querySelector('span').textContent=label;
     item.addEventListener('click',()=>dismiss(i));
     list.append(item);
     return {item,key:input?searchKey(s,opt,label):''};
   });
   const items=()=>entries.map(e=>e.item).filter(b=>!b.hidden&&!b.disabled);
   const start=items().find(b=>b.getAttribute('aria-selected')==='true')||items()[0];
   if(start){start.tabIndex=0;start.autofocus=true}
   function focusOption(b){
     if(!b)return;
     for(const e of entries)e.item.tabIndex=e.item===b?0:-1;
     b.focus({preventScroll:true});
     b.scrollIntoView({block:'nearest'});
   }
   input?.addEventListener('input',()=>{
     const query=normalize(input.value.trim());
     for(const {item,key} of entries){item.hidden=!key.includes(query);item.tabIndex=-1}
     const available=items();
     sheet.querySelector('.ds-empty').hidden=!!available.length;
     if(available.length)available[0].tabIndex=0;
     list.scrollTop=0;
   });
   sheet.addEventListener('keydown',e=>{
     if(e.isComposing)return;
     const key=e.key;
     if(key==='Escape'){e.preventDefault();dismiss();return}
     if(e.target===input){
       if(key==='ArrowDown'||key==='Enter'){e.preventDefault();focusOption(items()[0])}
       return;
     }
     if(!list.contains(e.target))return;
     const cols=grid?getComputedStyle(list).gridTemplateColumns.split(' ').length:1;
     const all=items(),at=all.indexOf(e.target);
     const to={Home:0,End:all.length-1,ArrowDown:at+cols,ArrowUp:at-cols,ArrowLeft:at-1,ArrowRight:at+1};
     if(Object.hasOwn(to,key)){e.preventDefault();focusOption(all[Math.min(all.length-1,Math.max(0,to[key]))])}
   });
   sheet.querySelector('.ds-close').addEventListener('click',()=>dismiss());
   sheet.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
   sheet.addEventListener('click',e=>{
     if(e.target!==sheet)return;
     const r=sheet.getBoundingClientRect();
     if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();
   });
   active={s,sheet,host:s.closest('dialog')};
   buttons.get(s).setAttribute('aria-expanded','true');
   document.body.append(sheet);
   sheet.showModal();
   if(start)list.scrollTop=start.offsetTop-(list.clientHeight-start.offsetHeight)/2;
   // Box detail owns its back entry and dismisses the innermost sheet first.
   if(!history.state?.dexCard&&matchMedia('(max-width: 799px), (pointer: coarse)').matches){
     try{history.pushState({...history.state,dexChoice:true},'');active.url=location.href}catch{}
   }
 }
 window.addEventListener('popstate',()=>{if(active?.url&&!history.state?.dexChoice)dismiss()});
 document.addEventListener('close',e=>{if(active?.host===e.target)dismiss()},true);
 return Object.freeze({dismiss:()=>dismiss()});
})();
