// Open just one group from the Box toolbar. Keep its draft independent from
// the full Filters sheet and the saved layout until the user confirms.
window.BoxChoicePicker=(()=>{
 'use strict';
 const t=(zh,en)=>lang==='zh'?zh:en;
 const image=(dir,id,size)=>`<img src="img/${dir}/${id}.webp" width="${size}" height="${size}" alt="">`;
 const primary=()=>({any:t('不限','Any'),total:t('树果 · 总能量','Total Strength'),skill:t('主技能发动次数','Main Skill Triggers'),
   ingA:t('食材 A','Ingredient A'),ingB:t('食材 B','Ingredient B'),manual:t('手动选择','Manual')});
 const rating=()=>({any:t('不限','Any'),rated:t('有评分','Rated'),missing:t('无评分','Unrated')});
 const skillName=key=>DexPickers.skillOption(key,lang);
 function open({anchor,tab,ui,filterRows,apply,pins,limit=4}){
   const pinning=Array.isArray(pins);
   const label=pinning?{berry:t('固定树果','Pin Berries'),ingredient:t('固定食材','Pin Ingredients'),
     skills:t('固定主技能','Pin Main Skills')}[tab]:
     {berry:t('树果与属性','Berry & Type'),ingredient:t('食材栏位','Ingredient slots'),
     skills:t('主技能','Main Skills'),target:t('主要培养目标','Primary target'),status:t('评分记录','Rating status')}[tab];
   if(!label)return;
   const single=tab==='status'||tab==='target';
   // Pin order belongs to the widget draft, independent of the live Box filters.
   const allowed=pinning?new Set(tab==='berry'?Object.keys(BOX_ART.berry):
     tab==='ingredient'?food.map(({id})=>String(id)):DexPickers.findSkills()):null;
   const initial=pinning?[...new Set(pins.map(String))].filter(id=>allowed.has(id)).slice(0,limit):ui[tab];
   let value=single?initial:new Set(initial),group='',query='';
   const selected=()=>pinning?value.size+' / '+limit:value.size;
   const order=id=>[...value].indexOf(id)+1;
   const pinLabel=(name,n)=>n?t('第 '+n+' 项','Pin '+n)+' · '+name:name;
   const patch=v=>tab==='status'&&v==='missing'?{status:v,min:0,maxPR:null,swap:false}:{[tab]:v};
   const matching=v=>filterRows({...ui,...patch(v)});
   const chosen=id=>single?value===id:value.has(id);
   const result=()=>{
     if(pinning)return t('完成','Done');
     const count=matching(value).length;
     return t('查看 '+count+' 只','Show '+count+' Pokémon');
   };

   // Counts describe the other active filters. A helper may match several
   // choices, but duplicate slots or Mew's current/base skill only count once.
   const totals=new Map();
   const options=single?Object.entries(tab==='status'?rating():primary()):[];
   if(single){
     for(const [id] of options)totals.set(id,matching(id).length);
   }else if(!pinning){
     for(const r of matching(new Set())){
       const ids=tab==='berry'?[r.berry]:tab==='ingredient'?r.p.ingredients:
         [DexPickers.skillKey(r.id,r.skill),DexPickers.skillKey(r.id)];
       for(const id of new Set(ids.map(String)))totals.set(id,(totals.get(id)||0)+1);
     }
   }
   function option(id,name,content){
     if(pinning){
       const n=order(id);
       return `<button type="button" data-pick="option" data-value="${id}" title="${bookText(name)}"
         aria-pressed="${chosen(id)}" aria-label="${bookText(pinLabel(name,n))}" data-order="${n}"
         ${!n&&value.size>=limit?'disabled':''}>${content}</button>`;
     }
     const count=totals.get(id)||0;
     return `<button type="button" data-pick="option" data-value="${id}" title="${bookText(name)}"
       aria-pressed="${chosen(id)}" aria-label="${bookText(name)} · ${count}" class="${count?'':'bf-zero'}">
       ${content}<small>${count}</small>${tab==='skills'?'<i aria-hidden="true">'+icon('check',15)+'</i>':''}</button>`;
   }
   function list(){
     if(single)return options.map(([id,name])=>option(id,name,bookText(name))).join('');
     if(tab==='berry')return Object.keys(BOX_ART.berry).map(id=>
       option(id,tr(BOX_ART.berry[id])+' · '+tr(BOX_ART.type[id]),
         `<span class="bf-pair">${image('berry',id,26)}${image('type',id,22)}</span>`)).join('');
     if(tab==='ingredient')return food.map(({id})=>option(String(id),DexPickers.foodLabel(id,lang),
       image('food',id,27))).join('');
     const keys=group==='selected'?[...value]:DexPickers.findSkills(group,query);
     return keys.map(id=>option(id,skillName(id),
       Visual.skill(+id.split('-')[0],24)+'<span>'+bookText(skillName(id))+'</span>')).join('')||
       `<p class="bcp-empty">${group==='selected'?t('尚未选择主技能','No Main Skills selected'):t('没有符合的主技能','No matching Main Skills')}</p>`;
   }
   function skillControls(){
     const hint=t('搜索主技能、效果或宝可梦','Find a Main Skill, effect or Pokémon');
     const groups=[['',t('全部','All')],['selected',t('已选','Selected')],
       ...Object.entries(DexPickers.groups).map(([key,[en,zh]])=>[key,t(zh,en)])];
     return `<div class="bcp-search">
       <label class="bf-search">${icon('search',18)}<input type="search" autocomplete="off" spellcheck="false"
         placeholder="${hint}" aria-label="${hint}"></label>
       <div class="bf-groups" role="group" aria-label="${t('主技能分类','Main Skill groups')}">${groups.map(([key,name])=>
         `<button type="button" data-pick="group" data-value="${key}" aria-pressed="${!key}">${name}</button>`).join('')}</div></div>`;
   }
   const html=`<div class="bf-title"><h2 autofocus tabindex="-1">${label}</h2>
       ${single?'':'<small class="bcp-selected" aria-live="polite">'+selected()+'</small><button type="button" data-pick="clear">'+t('清空','Clear')+'</button>'}</div>
     ${tab==='skills'?skillControls():''}
     <div class="bcp-scroll"><div class="${tab==='skills'?'bf-skills':'bf-grid bf-'+tab}" role="group" aria-label="${label}">${list()}</div></div>
     <div class="bf-foot"><button type="button" data-pick="cancel">${t('取消','Cancel')}</button>
       <button type="button" data-pick="apply" aria-live="polite"${pinning&&!value.size?' disabled':''}>${result()}</button></div>`;
   const popup=BoxFocus.open({anchor,html,label,className:pinning?'bcp bcp-pins':'bcp',onClose(accepted){
     if(accepted&&(!pinning||value.size))apply(pinning?[...value]:patch(value));
   }});
   if(!popup)return;
   const {dialog}=popup,find=s=>dialog.querySelector(s);
   function update(){
     for(const el of dialog.querySelectorAll('[data-pick=option]')){
       const id=el.dataset.value;
       el.setAttribute('aria-pressed',chosen(id));
       if(pinning){
         const n=order(id);
         el.dataset.order=n;
         el.setAttribute('aria-label',pinLabel(el.title,n));
         el.disabled=!n&&value.size>=limit;
       }
     }
     if(!single)find('.bcp-selected').textContent=selected();
     if(pinning)find('[data-pick=apply]').disabled=!value.size;
     find('[data-pick=apply]').textContent=result();
   }
   function showSkills(reset=true){
     for(const el of dialog.querySelectorAll('[data-pick=group]'))el.setAttribute('aria-pressed',el.dataset.value===group);
     find('.bf-skills').innerHTML=list();
     if(reset)find('.bcp-scroll').scrollTop=0;
   }
   dialog.addEventListener('input',e=>{
     if(tab!=='skills')return;
     query=e.target.value;group='';
     find('.bf-groups').scrollLeft=0;
     showSkills();
   });
   dialog.addEventListener('click',e=>{
     const button=e.target.closest('[data-pick]');
     if(!button)return;
     const {pick,value:id}=button.dataset;
     switch(pick){
       case 'apply':if(!pinning||value.size)return popup.close(true);return;
       case 'cancel':return popup.close(false);
       case 'group':
         group=id;find('input').value=query='';
         button.scrollIntoView({block:'nearest',inline:'nearest'});
         return showSkills();
       case 'clear':value.clear();break;
       case 'option':
         if(single)value=id;
         else if(!value.delete(id)&&(!pinning||(value.size<limit&&allowed.has(id))))value.add(id);
         break;
       default:return;
     }
     if(group==='selected')showSkills(false);
     update();
   });
   return popup;
 }
 return Object.freeze({open});
})();
