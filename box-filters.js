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
 const titles=()=>({quick:t('常用','Quick'),skills:t('主技能','Main Skills'),berry:t('树果','Berries'),ingredient:t('食材','Ingredients'),more:t('更多','More')});
 const status=()=>({any:t('不限','Any'),rated:t('有评分','Rated'),missing:t('无评分','Unrated')});
 const targets=()=>({any:t('不限','Any'),total:t('树果 · 总能量','Total Strength'),skill:t('主技能发动次数','Main Skill Triggers'),ingA:t('食材 A','Ingredient A'),ingB:t('食材 B','Ingredient B'),manual:t('手动选择','Manual')});
 const bfs=()=>t('已解锁树果数量 S','Berry Finding S active');
 const shiny=()=>t('仅看异色','Shiny only');
 const swap=()=>t('有换技对照','Main Skill swap tested');
 const levels=[0,80,90,95,98];
 const multi=['skills','berry','ingredient'];
 let session,draft,tab,group,query;
 const active=()=>!!session&&sheet.open&&sheet.classList.contains('bf-sheet');
 const rows=patch=>session.filterRows({...session.ui,...draft,...patch});
 const scenario=()=>[session.label,session.ui.level==='now'?t('当前等级','Current level'):'Lv. '+session.ui.level].filter(Boolean).map(bookText).join(' · ');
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
   if(f.min)chip('quick','min','PR ≥ '+f.min);
   if(f.bfs)chip('quick','bfs',bfs());
   if(f.shiny)chip('quick','shiny',shiny());
   if(f.status!=='any')chip('more','status',status()[f.status]);
   if(f.target!=='any')chip('more','target',targets()[f.target]);
   if(f.swap)chip('more','swap',swap());
   return `<div class="bf-title"><h2 id="cx-title" tabindex="-1" autofocus>${t('筛选','Filters')}</h2>${button('clear','',t('清空筛选','Clear filters'))}</div>
    <div class="bf-chips">${chips.join('')||hint(t('同类匹配任一项，跨类同时满足。','Match any within a group, all across groups.'))}</div>
    <div class="bf-tabs" role="group" aria-labelledby="cx-title">${Object.entries(titles()).map(([k,name])=>button('tab',k,name,tab===k,'',dots.has(k)?'bf-dot':'')).join('')}</div>`;
 }
 function common(){
   const star='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="#db941e" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 3Q11 11 18 12Q11 13 9.5 21Q8 13 1 12Q8 11 9.5 3Z M19 1v7m-3.5-3.5h7M20 15v6m-3-3h6"/></svg>';
   return section(t('最低 PR','Minimum PR'),scenario())+
     `<div class="bf-grid bf-pr">${levels.map(n=>button('min',n,(n?n+'+':t('不限','Any'))+counter(n),draft.min===n)).join('')}</div>
     <p class="bf-note">${t('数量已计入其他筛选条件。','Counts include your other filters.')}</p>
     <div class="bf-switches">${toggle('bfs',bfs(),img('subSkill',8,23))}${toggle('shiny',shiny(),star)}</div>
     <div class="bf-matches">${section(t('符合条件的宝可梦','Matching Pokémon'),'<span data-count="matches"></span>')}<div class="bf-preview"></div></div>`;
 }
 function more(){
   return section(t('评分记录','Rating status'))+choices('status',status())+
     '<div class="bf-switches">'+toggle('swap',swap(),Visual.item('skillproc',22))+'</div>'+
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
 function adjustment(key,value){
   // Unrated helpers cannot have a minimum PR or a measured swap.
   const result={[key]:value};
   if(key==='status'&&value==='missing')Object.assign(result,{min:0,swap:false});
   if((key==='min'||key==='swap')&&value&&draft.status==='missing')result.status='rated';
   return result;
 }
 // Count each ingredient only once per helper, even with identical slots.
 // A Mew can match Versatile or its effect.
 function counts(matches){
   const result=new Map([['matches',matches.length]]);
   const add=k=>result.set(String(k),(result.get(String(k))||0)+1);
   if(tab==='quick'){
     for(const n of levels)result.set(String(n),rows(adjustment('min',n)).length);
     for(const k of ['bfs','shiny'])result.set(k,rows({[k]:true}).length);
   }else if(tab==='more'){
     for(const k of Object.keys(status()))result.set('status-'+k,rows(adjustment('status',k)).length);
     result.set('swap',rows(adjustment('swap',true)).length);
     for(const k of Object.keys(targets()))result.set('target-'+k,rows({target:k}).length);
   }else{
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
   const matches=rows(),values=counts(matches);
   for(const el of sheet.querySelectorAll('[data-count]')){
     const n=values.get(el.dataset.count)||0;
     const b=el.closest('button');
     el.textContent=tab==='berry'||tab==='ingredient'?String(n):unit(n);
     b?.classList.toggle('bf-zero',!n);
     if(b?.title)b.setAttribute('aria-label',b.title+' · '+unit(n));
   }
   if(tab==='quick'){
     const limit=matches.length>7?6:7;
     find('.bf-preview').innerHTML=!matches.length?'<small>'+t('试着移除一项条件。','Try removing a filter.')+'</small>':matches.slice(0,limit).map(r=>img('dex',r.id,36)).join('')+
       (matches.length>limit?'<b>+'+(matches.length-limit)+'</b>':'');
   }
   const apply=find('[data-bf=apply]'),label=t('查看 '+matches.length+' 只','Show '+matches.length+' Pokémon');
   if(apply.textContent!==label)apply.textContent=label;
 }
 function render(top=false){
   const body=find('.bf-body'),scroll=body?.scrollTop||0,x=find('.bf-chips')?.scrollLeft||0;
   const focused=document.activeElement?.closest('[data-bf]')?.dataset;
   find('.bf-head').innerHTML=header();
   body.innerHTML=({quick:common,skills,berry:grid,ingredient:grid,more})[tab]();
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
   tab='quick';group=query='';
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
   if(!active())return;
   const b=e.target.closest('button[data-bf]');
   if(!b)return;
   const {bf:k,value:v}=b.dataset;
   const clear=()=>({...session.resetFilters(),shiny:false});
   switch(k){
     case 'apply':{const save=session.apply,patch=draft;sheet.close();save(patch);return}
     case 'cancel':sheet.close();return;
     case 'clear':draft=clear();group=query='';break;
     case 'remove':
       if(v.startsWith('skill-'))draft.skills.delete(v.slice(6));
       else if(v.startsWith('berry-'))draft.berry.delete(v.slice(6));
       else if(v.startsWith('ingredient-'))draft.ingredient.delete(v.slice(11));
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
   if(sheet.open||!session)return;
   session=draft=undefined;query='';
   if(sheet.classList.contains('bf-sheet')){
     sheet.classList.remove('bf-sheet');
     sheet.replaceChildren();
   }
 });
 return Object.freeze({open,update});
})();
