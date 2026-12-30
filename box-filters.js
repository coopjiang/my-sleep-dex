// Edits stay in this sheet until Apply. Counts always include the surrounding
// Box query, specialty, form, level and sort metric.
window.BoxFilters=(()=>{
 'use strict';
 const sheet=document.getElementById('cx-sheet');
 const find=s=>sheet.querySelector(s);
 const t=(cn,en)=>lang==='zh'?cn:en;
 const unit=n=>t(n+' 只',String(n));
 const img=(dir,id,size)=>`<img src="img/${dir}/${id}.webp" width="${size}" height="${size}" alt="">`;
 const pair=k=>`<span class="bf-pair">${img('berry',k,26)}${img('type',k,21)}</span>`;
 const berryLabel=k=>[BOX_ART.berry[k],BOX_ART.type[k]].map(tr).join(' · ');
 const skillName=k=>{
   const [id,form]=k.split('-');
   const label=t(DexPickers.skillAlias(k),Production.skills[id]);
   return label+(form?' · '+(lang==='zh'&&window.BoxNames?.mon(form)||monName(form)):'');
 };
 const titles=()=>({more:t('常规','General'),skills:t('主技能','Main Skills'),berry:t('树果','Berries'),ingredient:t('食材','Ingredients')});
 const status=()=>({any:t('不限','Any'),rated:t('有评分','Rated'),missing:t('无评分','Unrated')});
 const targets=()=>({any:t('不限','Any'),total:t('树果 · 总能量','Total Strength'),skill:t('主技能发动次数','Main Skill Triggers'),ingA:t('食材 A','Ingredient A'),ingB:t('食材 B','Ingredient B'),manual:t('手动选择','Manual')});
 const bfs=()=>t('已解锁树果数量 S','Berry Finding S active');
 const shiny=()=>t('仅看异色','Shiny only');
 const swap=()=>t('有换技对照','Main Skill swap tested');
 const levels=[0,80,90,95,98];
 const multi=['skills','berry','ingredient'];
 let session,draft,tab,group,query;
 const inGallery=()=>sheet.open&&sheet.classList.contains('bq-sheet');
 const active=()=>!!session&&sheet.open&&sheet.classList.contains('bf-sheet')&&!inGallery();
 const rows=patch=>session.filterRows({...session.ui,...draft,...patch});
 const section=(title,aside='')=>`<div class="bf-section"><h3>${title}</h3><small>${aside}</small></div>`;
 const hint=text=>`<p class="bf-note">${icon('info',15)}${text}</p>`;
 const button=(key,value,content,on=null,label='',cls='')=>`<button type="button" data-bf="${key}" data-value="${value}"
  ${on===null?'':'aria-pressed="'+on+'"'} ${label?'aria-label="'+bookText(label)+'" title="'+bookText(label)+'"':''} class="${cls}">${content}</button>`;
 const counter=key=>`<small data-count="${key}"></small>`;
 const toggle=(key,title,art)=>button(key,'',art+'<span>'+title+'</span>'+counter(key)+'<i aria-hidden="true"></i>',draft[key],'','bf-toggle');
 const choices=(key,labels)=>`<div class="bf-grid bf-${key}">${Object.entries(labels).map(([k,name])=>button(key,k,name+counter(key+'-'+k),draft[key]===k)).join('')}</div>`;

 function header(){
   const f=draft,chips=[],dots=new Set();
   const chip=(area,key,label,html=bookText(label))=>{
     dots.add(area);
     chips.push(button('remove',key,html+icon('close',14),null,t('移除 ','Remove ')+label));
   };
   // Show individual removable chips for the current tab first. Collapse
   // other multi-select groups so the active choices stay within reach.
   const addGroup=key=>{
     const values=f[key];
     if(!values.size)return;
     if(tab!==key&&values.size>1)return chip(key,key,titles()[key]+' ×'+values.size);
     for(const k of values){
       if(key==='skills')chip(key,'skill-'+k,skillName(k),Visual.skill(+k.split('-')[0],17)+bookText(skillName(k)));
       if(key==='berry')chip(key,'berry-'+k,berryLabel(k),pair(k));
       if(key==='ingredient')chip(key,'ingredient-'+k,tr(food[k-1].name),img('food',k,20)+DexPickers.shortFood(+k));
     }
   };
   if(multi.includes(tab))addGroup(tab);
   for(const key of multi)if(key!==tab)addGroup(key);
   if(filtered(f))chip('more','min',prLabel(bounds(f)));
   if(f.bfs)chip('more','bfs',bfs());
   if(f.shiny)chip('more','shiny',shiny());
   if(f.status!=='any')chip('more','status',status()[f.status]);
   if(f.target!=='any')chip('more','target',targets()[f.target]);
   if(f.swap)chip('more','swap',swap());
   return `<div class="bf-title"><h2 id="cx-title" tabindex="-1" autofocus>${t('筛选','Filters')}</h2>${button('clear','',t('清空筛选','Clear filters'))}</div>
    <div class="bf-chips">${chips.join('')}</div>
    <div class="bf-tabs" role="group" aria-labelledby="cx-title">${Object.entries(titles()).map(([k,name])=>button('tab',k,name,tab===k,'',dots.has(k)?'bf-dot':'')).join('')}</div>`;
 }
   const star='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="#db941e" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 3Q11 11 18 12Q11 13 9.5 21Q8 13 1 12Q8 11 9.5 3Z M19 1v7m-3.5-3.5h7M20 15v6m-3-3h6"/></svg>';

 // Layout and preferences belong to the browser, never the game backup.
 const quickKey='my-sleep-dex.box.quick-filters';
 const defaultBox=()=>['pr','bfs','berry'];
 const defaultRange=()=>({min:90,max:100});
 const filtered=f=>f.min>0||f.maxPR!=null;
 const bounds=f=>({min:f.min,max:f.maxPR??100});
 const prLabel=({min,max})=>max===100?'PR ≥ '+min:min===max?'PR '+min:'PR '+min+'–'+max;
 const prPatch=(f,r)=>({min:r.min,maxPR:r.max,...(f.status==='missing'?{status:'rated'}:{})});
 let preset=defaultRange();
 const boxTitle=()=>t('盒子快捷筛选','Box shortcuts');
 const addTitle=()=>t('添加控件','Add a Control');
 let editor,boxLayout,boxState,storageError=false;
 const widgets=()=>new Map([
   ['pr',{label:t('PR 区间','PR range'),art:'<span class="bq-pr" style="--score:90%" aria-hidden="true"></span>'}],
   ['bfs',{label:bfs(),short:'BFS',art:img('subSkill',8,22)}],
   ['berry',{label:t('树果与属性','Berry & Type'),short:t('树果','Berry'),art:Visual.item('berry',22)}],
   ['ingredient',{label:t('携带食材','Ingredient slots'),short:t('食材','Ingredient'),art:Visual.item('ingredient',22)}],
   ['skills',{label:t('主技能','Main Skills'),short:t('主技能','Main Skill'),art:img('specialty','mainSkill',22)}],
   ['shiny',{label:shiny(),short:t('异色','Shiny'),art:star}],
   ['status',{label:t('评分记录','Rating status'),art:icon('star')}],
   ['target',{label:t('主要培养目标','Primary target'),short:t('目标','Target'),art:icon('training')}],
   ['swap',{label:swap(),short:t('换技对照','Skill swap'),art:Visual.item('skillproc',22)}]
 ].map(([key,item])=>[key,{key,...item}]));
 function optionName(key,value){
   if(key==='berry')return berryLabel(value);
   if(key==='ingredient')return DexPickers.foodLabel(+value,lang);
   if(key==='skills')return skillName(value);
   return (key==='status'?status():targets())[value];
 }
 const optionImage=(key,value)=>key==='berry'?pair(value):key==='ingredient'?img('food',value,22):Visual.skill(+value.split('-')[0],22);
 // Collapse old individual IDs into one control per group, preserving order.
 function widgetId(raw,available){
   if(typeof raw!=='string')return;
   if(available.has(raw))return raw;
   const [key,v,extra]=raw.split(':');
   if(!v||extra!=null)return;
   if(key==='min'&&levels.slice(1).map(String).includes(v))return 'pr';
   if(key==='berry'&&Object.hasOwn(BOX_ART.berry,v))return key;
   if(key==='ingredient'&&food.some(x=>String(x.id)===v))return key;
   if(key==='skills'&&DexPickers.findSkills().includes(v))return key;
   if(['status','target'].includes(key)&&v!=='any'&&Object.hasOwn(key==='status'?status():targets(),v))return key;
 }
 // Reuse previously pinned IDs, including layouts saved inside the old Quick tab.
 function boxItems(){
   if(boxLayout)return boxLayout;
   try{
     const saved=JSON.parse(localStorage.getItem(quickKey)),ids=saved?.items;
     if(Array.isArray(ids)){
       if(saved.showOnBox===false&&ids.join(',')==='pr,bfs,shiny')return boxLayout=defaultBox();
       const available=widgets();
       const items=[...new Set(ids.map(raw=>widgetId(raw,available)).filter(Boolean))];
       const range=saved.pr,legacy=ids.find(raw=>typeof raw==='string'&&raw.startsWith('min:')&&widgetId(raw,available));
       if(range&&Number.isInteger(range.min)&&Number.isInteger(range.max)&&range.min>=0&&range.max<=100&&range.min<=range.max)
         preset={min:range.min,max:range.max};
       else if(legacy)preset={min:+legacy.slice(4),max:100};
       if(items.length||!ids.length)return boxLayout=items;
     }
   }catch{}
   return boxLayout=defaultBox();
 }
 function change(f,id){
   if(id==='pr')return filtered(f)?{min:0,maxPR:null}:prPatch(f,preset);
   if(['bfs','shiny','swap'].includes(id))return adjustment(id,!f[id],f);
   return {};
 }

 function bar(f){
   boxState=f;
   const items=editor?.items||boxItems();
   const available=widgets();
   const control=(action,id,body,label,on=null,cls='')=>`<button type="button" data-cx="${action}" data-v="${id}" ${on===null?'aria-haspopup="dialog"':'aria-pressed="'+on+'"'} class="${cls}" aria-label="${bookText(label)}" title="${bookText(label)}">${body}</button>`;
   function widget(id){
     const item=available.get(id);
     if(id==='pr'){
       const active=filtered(f),range=editor?.pr??(active?bounds(f):preset);
       const name=prLabel(range);
       const ring=`<span class="bq-pr" aria-hidden="true" style="--score:${range.min}%"></span>`;
       return control('shortcut',id,ring+'<span>'+name+'</span>',name,active,'bq-chip bq-threshold');
     }
     if(multi.includes(id)||id==='status'||id==='target'){
       const many=multi.includes(id);
       const values=many?[...f[id]]:f[id]==='any'?[]:[f[id]];
       const n=values.length;
       const art=many&&n?values.slice(0,3).map(v=>optionImage(id,v)).join(''):item.art;
       const names=values.map(v=>optionName(id,v));
       const text=!n?(item.short||item.label):n>1?(n>3?'+'+(n-3):''):id==='berry'?tr(BOX_ART.berry[values[0]]):names[0];
       const label=[item.label,...names].join(' · ');
       return control('pick-filter',id,`<span class="bq-icons">${art}</span>${text?'<span>'+bookText(text)+'</span>':''}${icon('down',16)}`,label,null,'bq-picker'+(n?' is-set':''));
     }
     const on=f[id];
     return control('shortcut',id,item.art+'<span>'+bookText(item.short)+'</span>'+(on?icon('check',15):''),item.label,on,'bq-chip');
   }
   const warning=storageError?hint(t('此设备无法保存，修改仅在本次浏览生效。','Storage unavailable. Changes are temporary.')):'';
   const label=editor?t('编辑盒子快捷筛选','Edit Box shortcuts'):boxTitle();
   const add=`<button type="button" class="bq-add" data-bq="add" aria-haspopup="dialog">${icon('plus',17)}${addTitle()}</button>`;
   const controls=items.map(id=>{
     const name=available.get(id).label;
     const editing=editor?`tabindex="0" role="group" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown" aria-label="${bookText(t('移动 ','Move ')+name)}"`:'';
     const remove=editor?`<button class="bq-remove" type="button" data-bq="remove" aria-label="${bookText(t('移除 ','Remove ')+name)}"></button>`:'';
     const edit=editor&&id==='pr'?`<button class="bq-edit" type="button" data-bq="pr" aria-haspopup="dialog" aria-label="${t('编辑 PR 区间','Edit PR range')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/></svg></button>`:'';
     return `<div class="bq-widget" data-widget="${id}" ${editing}>
       <div class="bq-face" ${editor?'inert aria-hidden="true"':''}>${widget(id)}</div>${remove}${edit}</div>`;
   }).join('');
   const action=(key,glyph,name)=>`<button type="button" data-bq="${key}" aria-label="${name}" title="${name}"
     ${key==='add'?'class="bq-add" aria-haspopup="dialog"':''}>${icon(glyph,20)}</button>`;
   const actions=editor?`<div class="bq-actions">
     ${action('add','plus',addTitle())}
     ${action('cancel','close',t('取消','Cancel'))}
     ${action('done','check',t('完成','Done'))}
   </div>`:'';
   const hintText=t('长按编辑快捷筛选','Touch and hold to customize shortcuts');
   return `<div class="bq-bar${editor?' is-editing':''}" role="group" aria-label="${label}" ${editor?'':'aria-keyshortcuts="F2 Shift+F10" title="'+hintText+'"'}>
     <div class="bq-controls">${controls||(!editor?add:'')}</div>${actions}${warning}</div>`;
 }
 const strip=()=>document.querySelector('#tools .bq-bar');
 function placeActions(){
   if(!editor)return;
   const bar=strip(),panel=bar?.parentElement;
   if(!panel)return;
   // If a new row would go offscreen, lift only the editor by the overflow.
   // Do not move the page or recenter an already visible toolbar.
   const rect=panel.getBoundingClientRect(),bottom=rect.bottom-editor.lift;
   editor.lift=Math.min(0,window.innerHeight-10-bottom);
   panel.style.setProperty('--bq-lift',editor.lift+'px');
   const actions=bar.querySelector('.bq-actions');
   const above=bottom+54>window.innerHeight;
   actions.classList.toggle('above',above&&rect.top+editor.lift>=54);
   actions.classList.toggle('pinned',above&&rect.top+editor.lift<54);
 }
 function replaceBar(index=0,focus=true,added=false){
   const prev=strip();
   if(!prev)return;
   prev.outerHTML=bar(boxState);
   const next=strip();
   const target=editor&&next.querySelectorAll('.bq-widget')[index]||next.querySelector('button');
   if(added)target?.classList.add('bq-added');
   if(focus)target?.focus({preventScroll:true});
   placeActions();
 }
 function startLevels(){startEditing(null,true)}
 function stopPan(e){
   if(e.cancelable&&e.touches.length===1&&!e.target.closest('dialog[open]'))e.preventDefault();
 }
 function keepPosition(){
   // Focus changes and programmatic scrolling can bypass overflow:hidden.
   if(editor&&Math.abs(window.scrollY-editor.scrollY)>.5)
     window.scrollTo({top:editor.scrollY,behavior:'instant'});
 }
 function startEditing(id,showLevels=false){
   if(sheet.open||editor||!strip())return;
   const background=[...document.querySelectorAll('body > header,main > :not(#tools),#tools .cx-top > :not(.cx-compare-bar),#tools .cx-compare-bar > :not([data-bq-levels])')].filter(el=>!el.inert);
   editor={items:[...boxItems()],background,showLevels,pr:{...preset},scrollY:window.scrollY,lift:0};
   document.addEventListener('touchmove',stopPan,{passive:false,capture:true});
   for(const el of background)el.inert=true;
   replaceBar(Math.max(0,editor.items.indexOf(id)),!showLevels);
   editor.levels=window.BoxUI?.editQuickLevels(showLevels);
   placeActions();
 }
 function clearEditor(save=false,focus=false,patch){
   if(!editor)return;
   document.removeEventListener?.('touchmove',stopPan,true);
   strip()?.parentElement?.style.removeProperty('--bq-lift');
   const {levels,background,showLevels}=editor;
   for(const el of background)el.inert=false;
   editor=null;
   levels?.finish(save,focus&&showLevels,patch);
 }
 function endEditing(save,focus=true){
   if(!editor)return;
   const retune=save&&filtered(boxState)&&(editor.pr.min!==preset.min||editor.pr.max!==preset.max);
   if(save){
     boxLayout=editor.items;
     preset=editor.pr;
     try{localStorage.setItem(quickKey,JSON.stringify({items:boxLayout,pr:preset}));storageError=false}catch{storageError=true}
   }
   const focusWidget=focus&&!editor.showLevels;
   clearEditor(save,focus,retune?prPatch(boxState,preset):null);
   replaceBar(0,focusWidget);
 }
 function move(from,to){
   if(!editor||from===to||!editor.items[from]||!editor.items[to])return;
   const {items}=editor;
   items.splice(to,0,items.splice(from,1)[0]);
   replaceBar(to);
 }
 window.BoxFilterReorder?.bind(document,{start:startEditing,startLevels,move,finish:endEditing,active:()=>!!editor&&!sheet.open});
 window.addEventListener?.('hashchange',()=>clearEditor());
 window.addEventListener?.('resize',placeActions);
 window.addEventListener?.('scroll',keepPosition,{passive:true});
 // A tap in a gap or on the backdrop saves, without activating the UI beneath.
 document.addEventListener('click',event=>{
   if(!editor||sheet.open||event.target.closest('.bq-widget,[data-bq],dialog'))return;
   event.preventDefault();
   event.stopImmediatePropagation();
   if(event.target.closest('[data-bq-levels]')){
     editor.levels.click(event.target);
     placeActions();
     return;
   }
   endEditing(true,false);
 },true);
 document.addEventListener('click',event=>{
   const b=event.target.closest('.bq-bar [data-bq]');
   if(!b)return;
   switch(b.dataset.bq){
     case 'add':
       if(!editor)startEditing();
       if(editor)openGallery();
       break;
     case 'pr':{
       if(!editor)return;
       const current=editor;
       BoxPrRange.open({anchor:b.closest('[data-widget]'),range:editor.pr,apply:range=>{
         if(!editor||editor!==current)return;
         editor.pr=range;
         replaceBar(editor.items.indexOf('pr'),false);
         strip().querySelector('.bq-edit')?.focus({preventScroll:true});
       }});
       break;
     }
     case 'remove':{
       if(!editor)return;
       const i=editor.items.indexOf(b.closest('[data-widget]').dataset.widget);
       if(i<0)return;
       editor.items.splice(i,1);
       replaceBar(Math.max(0,Math.min(i,editor.items.length-1)));
       break;
     }
     case 'cancel':endEditing(false);break;
     case 'done':endEditing(true);break;
   }
 });
 // The gallery is a child of the inline editor. Dismissing it only closes
 // the gallery. Each tap on an available control inserts one widget.
 function gallery(){
   const available=widgets();
   const groups=[
     [t('一键开关','One tap'),['pr','bfs','shiny','swap']],
     [t('多选','Multiple choice'),['berry','ingredient','skills']],
     [t('单选','Single choice'),['status','target']]
   ];
   const reset=editor.items.join()!==defaultBox().join()||editor.pr.min!==90||editor.pr.max!==100?
     button('reset-quick','',t('恢复默认','Restore defaults')):'';
   function tile(key){
     const {art,label}=available.get(key);
     const on=editor.items.includes(key);
     const title=bookText((on?t('已添加 ','Added '):t('添加 ','Add '))+label);
     return `<button type="button" data-bf="pin" data-value="${key}" aria-label="${title}" ${on?'disabled':''}>
       <span class="bq-art" aria-hidden="true" data-kind="${key}">${art}</span>
       <span class="bq-label">${bookText(label)}${key==='pr'?'<small>'+prLabel(editor.pr)+'</small>':''}</span><i>${icon(on?'check':'plus',15)}</i></button>`;
   }
   return groups.map(([title,ids],i)=>`<section><div class="bq-heading"><h3>${title}</h3>${i?'':reset}</div><div class="bq-group">${ids.map(tile).join('')}</div></section>`).join('');
 }
 function openGallery(){
   if(sheet.open)return;
   sheet.className='bf-sheet bq-sheet';
   sheet.innerHTML=`<div class="bf-head">
     <div class="bq-nav"><h2 id="cx-title" tabindex="-1" autofocus>${addTitle()}</h2>
       ${button('close-gallery','',icon('close',19),null,t('关闭','Close'))}</div>
     </div><div class="bf-body"><div class="bq-gallery">${gallery()}</div></div>`;
   sheet.showModal();
 }
 function galleryAction(k,v){
   if(k==='close-gallery')return sheet.close();
   if(k==='reset-quick'){editor.items=defaultBox();editor.pr=defaultRange()}
   else if(k==='pin'&&widgets().has(v)&&!editor.items.includes(v))editor.items.push(v);
   else return;
   sheet.close();
   replaceBar(editor.items.length-1,true,k==='pin');
 }
 function general(){
   return section(t('最低 PR','Minimum PR'))+
     `<div class="bf-grid bf-pr">${levels.map(n=>button('min',n,(n?n+'+':t('不限','Any'))+counter(n),draft.min===n&&(draft.maxPR==null||draft.maxPR===100&&n!==0))).join('')}</div>`+
     '<div class="bf-switches">'+toggle('bfs',bfs(),img('subSkill',8,22))+toggle('shiny',shiny(),star)+toggle('swap',swap(),Visual.item('skillproc',22))+'</div>'+
     section(t('评分记录','Rating status'))+choices('status',status())+
     section(t('主要培养目标','Primary target'))+choices('target',targets())+
     hint(t('按推荐目标筛选，保留当前对比指标。','Keep the current comparison and filter by each helper’s recommended target.'));
 }
 function grid(){
   const selected=draft[tab].size;
   const title=tab==='berry'?t('树果与属性','Berry & Type'):t('携带食材','Ingredient slots');
   const items=tab==='berry'?Object.keys(BOX_ART.berry).map(id=>button(tab,id,pair(id)+counter(id),draft.berry.has(id),berryLabel(id))):
     food.map(({id,name})=>button(tab,id,img('food',id,27)+'<span>'+DexPickers.shortFood(id)+'</span>'+counter(id),draft.ingredient.has(String(id)),DexPickers.foodLabel(id,lang)));
   return section(title,selected?t('已选 '+selected+' 项',selected+' selected'):t('不限','Any'))+
     `<div class="bf-grid bf-${tab}">${items.join('')}</div>`+
     hint(t('数字是同时满足其他筛选条件的只数。','Counts include your other filters.'));
 }
 const groups=()=>({'':t('全部','All'),...Object.fromEntries(Object.entries(DexPickers.groups).map(([k,[en,zh]])=>[k,t(zh,en)]))});
 function skillList(){
   const keys=DexPickers.findSkills(group,query);
   if(group){
     const ids=DexPickers.groups[group][3];
     const order=k=>ids.indexOf(+k.split('-')[0]);
     keys.sort((a,b)=>order(a)-order(b));
   }
   const items=keys.map(k=>{
     const on=draft.skills.has(k);
     return button('skill',k,Visual.skill(+k.split('-')[0],24)+`<span>${bookText(skillName(k))}</span>`+counter(k)+
       `<i aria-hidden="true">${on?icon('check',15):''}</i>`,on);
   });
   return section(groups()[group],t('匹配任一已选主技能','Match any selected Main Skill'))+
     (items.join('')||`<p class="bf-note">${t('没有匹配的主技能','No matching Main Skills')}</p>`);
 }
 function skills(){
   const prompt=t('搜索主技能名称或效果','Find a Main Skill or effect');
   return `<label class="bf-search">${icon('search',18)}<input id="bf-search" type="search" autocomplete="off" spellcheck="false" value="${bookText(query)}" placeholder="${prompt}" aria-label="${prompt}"></label>
     <div class="bf-groups">${Object.entries(groups()).map(([k,name])=>button('group',k,name,group===k)).join('')}</div>
     <div class="bf-skills">${skillList()}</div>`;
 }
 function adjustment(key,value,f=draft){
   // Unrated helpers cannot have a minimum PR or a measured swap.
   const result={[key]:value};
   if(key==='status'&&value==='missing')Object.assign(result,{min:0,maxPR:null,swap:false});
   if(key==='min')result.maxPR=null;
   if((key==='min'||key==='swap')&&value&&f.status==='missing')result.status='rated';
   return result;
 }
 function counts(){
   const result=new Map();
   if(tab==='more'){
     for(const n of levels)result.set(String(n),rows(adjustment('min',n)).length);
     for(const k of ['bfs','shiny'])result.set(k,rows({[k]:true}).length);
     for(const k of Object.keys(status()))result.set('status-'+k,rows(adjustment('status',k)).length);
     result.set('swap',rows(adjustment('swap',true)).length);
     for(const k of Object.keys(targets()))result.set('target-'+k,rows({target:k}).length);
   }else{
     // One count per helper, even for duplicate ingredients or Mew's matching effect.
     const add=k=>result.set(String(k),(result.get(String(k))||0)+1);
     for(const r of rows({[tab]:new Set()})){
       if(tab==='berry')add(r.berry);
       if(tab==='ingredient')new Set(r.p.ingredients).forEach(add);
       if(tab==='skills')new Set([DexPickers.skillKey(r.id,r.skill),DexPickers.skillKey(r.id)]).forEach(add);
     }
   }
   return result;
 }
 function update(){
   if(!active())return;
   const matches=rows(),values=counts();
   for(const el of sheet.querySelectorAll('[data-count]')){
     const n=values.get(el.dataset.count)||0;
     const b=el.closest('button');
     el.textContent=tab==='berry'||tab==='ingredient'?String(n):unit(n);
     b?.classList.toggle('bf-zero',!n);
     if(b?.title)b.setAttribute('aria-label',b.title+' · '+unit(n));
   }
   const apply=find('[data-bf=apply]'),label=t('查看 '+matches.length+' 只','Show '+matches.length+' Pokémon');
   if(apply.textContent!==label)apply.textContent=label;
 }
 function render(top=false){
   const body=find('.bf-body'),scroll=body?.scrollTop||0,x=find('.bf-chips')?.scrollLeft||0;
   const focused=document.activeElement?.closest('[data-bf]')?.dataset;
   find('.bf-head').innerHTML=header();
   body.innerHTML=({more:general,skills,berry:grid,ingredient:grid})[tab]();
   update();
   body.scrollTop=top?0:scroll;
   find('.bf-chips').scrollLeft=top?0:x;
   if(focused)(find(`[data-bf="${focused.bf}"][data-value="${focused.value}"]`)||find('[data-bf=tab][aria-pressed=true]')).focus({preventScroll:true});
 }
 function open(options){
   session=options;
   draft={...options.resetFilters(),shiny:false};
   for(const k of Object.keys(draft))draft[k]=options.ui[k];
   for(const k of multi)draft[k]=new Set(draft[k]);
   tab=multi.includes(options.tab)?options.tab:'more';group=query='';
   sheet.className='bf-sheet';
   sheet.innerHTML=`<div class="bf-head"></div><div class="bf-body"></div>
     <div class="bf-foot">${button('cancel','',t('取消','Cancel'))}<button type="button" data-bf="apply" aria-live="polite"></button></div>`;
   render(true);
   if(!sheet.open)sheet.showModal();
   update();
   sheet.scrollTop=0;
 }
 sheet.addEventListener('input',e=>{
   if(!active()||e.target.id!=='bf-search')return;
   query=e.target.value;
   group='';
   for(const el of sheet.querySelectorAll('[data-bf=group]'))el.setAttribute('aria-pressed',String(!el.dataset.value));
   find('.bf-skills').innerHTML=skillList();
   find('.bf-body').scrollTop=0;
   update();
 });
 sheet.addEventListener('click',e=>{
   if(!active()&&!inGallery())return;
   const b=e.target.closest('button[data-bf]');
   if(!b)return;
   const {bf:k,value:v}=b.dataset;
   if(inGallery())return galleryAction(k,v);
   const clear=()=>({...session.resetFilters(),shiny:false});
   switch(k){
     case 'apply':{const save=session.apply,patch=draft;sheet.close();save(patch);return}
     case 'cancel':sheet.close();return;
     case 'clear':draft=clear();group=query='';break;
     case 'remove':
       if(v.startsWith('skill-'))draft.skills.delete(v.slice(6));
       else if(v.startsWith('berry-'))draft.berry.delete(v.slice(6));
       else if(v.startsWith('ingredient-'))draft.ingredient.delete(v.slice(11));
       else if(v==='min')Object.assign(draft,adjustment('min',0));
       else draft[v]=clear()[v];
       break;
     case 'tab':tab=v;break;
     case 'group':group=v;query='';break;
     case 'skill':case 'ingredient':case 'berry':{
       const selected=draft[k==='skill'?'skills':k];
       if(!selected.delete(v))selected.add(v);
       break;
     }
     case 'min':Object.assign(draft,adjustment(k,+v));break;
     case 'shiny':case 'bfs':case 'swap':Object.assign(draft,adjustment(k,!draft[k]));break;
     case 'target':case 'status':Object.assign(draft,adjustment(k,v));break;
     default:return;
   }
   render(['tab','group','clear'].includes(k));
 });
 sheet.addEventListener('close',()=>{
   if(sheet.open)return;
   session=draft=undefined;query='';
   if(sheet.classList.contains('bf-sheet')){
     sheet.classList.remove('bf-sheet','bq-sheet');
     sheet.replaceChildren();
   }
 });
 return Object.freeze({open,update,bar,change,startLevels,prLabel:f=>prLabel(bounds(f))});
})();
