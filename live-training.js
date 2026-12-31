// Training compares two daily outputs for the same helper. BoxRanks already
// caches the model per build and level, so a change only reruns affected rows.
window.LiveTraining=(()=>{
 'use strict';
 const tabs={strength:['Strength','strength'],ingredients:['Ingredients','ingredient'],skills:['Skills','skillproc']};
 const targets={next:'Next unlock',...Object.fromEntries([30,50,60,70,80].map(n=>['lv-'+n,'Lv. '+n])),final:'Fully Evolved'};
 const subLevels=[10,25,50,70,80];
 const ingredientLevels=[1,30,60];
 const keys={strength:'regular',ingredients:'food',skills:'skill'};
 const shown=new WeakMap();
 let tab='strength',target='next',teams=false,limit=20,serial=0;
 Object.assign(uiText,{
   'Next unlock':'下一次解锁','Training goal':'培养目标','Target level or form':'目标等级或形态',
   'Area teams only':'仅营地队伍','Daily gain':'每日增量','Show more':'显示更多',
   'No gains at this target':'此目标下暂无可提升的个体','Compare output':'比较产出'
 });

 // Explicitly empty Sub Skills unlock no new effect. Missing ingredients are
 // unknown, never inferred from species defaults.
 function nextUnlock(p){
   return BoxRanks.levels.find(lv=>lv>p.level&&
     (subLevels.includes(lv)?p.subSkills[subLevels.indexOf(lv)]:p.ingredients[ingredientLevels.indexOf(lv)]));
 }
 function unlockIcon(p,lv){
   if(ingredientLevels.includes(lv))return ing(p.ingredients[ingredientLevels.indexOf(lv)]);
   const id=p.subSkills[subLevels.indexOf(lv)];
   const color=id<=5||id===8||id===18?'gold':[6,9,12,14].includes(id)?'silver':'blue';
   return `<img class="${color}" width="19" height="19" src="img/subSkill/${id}.webp" alt="" title="${BOX_ART.subSkill[id]}">`;
 }
 function amount(run,metric){
   if(!run||run.neutral)return;
   if(run.knownSlotsOnly&&run.activeFoodSlots<(run.level>=60?3:run.level>=30?2:1))return;
   // A newly unlocked ingredient can have no production at the current level.
   if(metric.startsWith('food-'))return run.ingredients[metric.slice(5)]??0;
   return BoxRanks.value(run,metric);
 }
 function gains(list,metric,goal,team){
   const final=goal==='final',rows=[];
   list.forEach((p,i)=>{
     if(team&&!team.has(i))return;
     const lv=final?p.level:goal==='next'?nextUnlock(p):Number(goal);
     if(final){
       const id=RatingPlan.finalId(p);
       if(!id||id===String(p.id))return;
     }else if(!(lv>p.level))return;
     const before=BoxRanks.select(p,'now',false,metric);
     const after=BoxRanks.select(p,lv,final,metric);
     const from=amount(before,metric),to=amount(after,metric);
     if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)return;
     rows.push({p,i,from,to,score:to-from,id:after.id,lv});
   });
   return BoxRanks.rank(rows,false);
 }
 function choices(){
   if(tab==='strength')return {regular:'Total Strength (Regular)',favorite:'Total Strength (Favorite)'};
   if(tab==='skills')return {skill:'Main Skill Triggers'};
   return {food:'Ingredient Count',...Object.fromEntries(YIELDS.map(f=>['food-'+f.id,f.name]))};
 }
 function picker(key,label,options,value){
   return `<label class="cx-picker"><select data-lt="${key}" aria-label="${label}">
     ${Object.entries(options).map(([id,name])=>`<option value="${id}"${id===value?' selected':''}>${name}</option>`).join('')}
   </select>${icon('down',16)}</label>`;
 }
 function controls(){
   return `<div class="lt-controls">
    <div class="lt-tabs cx-rail" role="group" aria-label="Training goal">
      ${Object.entries(tabs).map(([id,[name,art]])=>`<button type="button" data-lt="tab" data-key="${id}" aria-pressed="${tab===id}">${Visual.item(art,19)}<span>${name}</span></button>`).join('')}
    </div>
    <div class="lt-options">
      ${picker('target','Target level or form',targets,Number(target)?'lv-'+target:target)}
      ${window.IslandView?.suggestions?`<button type="button" class="lt-team" data-lt="team" aria-pressed="${teams}"><span>Area teams only</span><i></i></button>`:''}
    </div>
   </div>`;
 }
 const precision=()=>tab==='strength'?0:tab==='skills'?3:2;
 const formatters=[0,1,2,3].map(n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:n}));
 const number=n=>formatters[precision()].format(n);
 function row({p,i,id,lv,score,rank,from,to}){
   const evolving=id!==String(p.id);
   const label=evolving?`<span>${monName(id)}</span>`:`Lv. ${lv}`;
   const gain=number(score)==='0'?'&lt;'+number(10**-precision()):'+'+number(score);
   const unlock=target==='next'?unlockIcon(p,lv):'';
   const token=++serial;
   shown.set(p,token);
   return `<button type="button" class="lt-row" data-lt="helper" data-i="${i}" data-token="${token}" aria-haspopup="dialog">
    <span class="lt-rank" data-rank="${rank}">${rank}</span>
    ${Visual.full(p.id,!!p.shiny,'lt-art')}
    <span class="lt-info"><strong>${monName(p.id)}</strong>
      <small>Lv. ${p.level} <span>→</span> ${label}${unlock}</small></span>
    <span class="lt-change"><strong>${gain}</strong><small>${number(from)} → ${number(to)}</small></span>
    ${icon('down',14)}
   </button>`;
 }
 function view(){
   const key=keys[tab],opts=choices();
   const team=teams&&window.IslandView?.suggestions?
     new Set(IslandView.suggestions().map(entry=>entry.i)):null;
   const rows=gains(BoxStore.live.pokemon,key,target,team);
   return `<section class="lt-view">
    <div class="lt-toolbar" data-toolbar-rows>
    ${controls()}
    <div class="lt-title">
      ${tab==='skills'?'<b>Main Skill Triggers</b>':picker('metric','Compare output',opts,key)}
      <span>Daily gain</span>
    </div>
    </div>
    <div class="panel lt-list">${rows.slice(0,limit).map(row).join('')||'<p>No gains at this target</p>'}</div>
    ${rows.length>limit?`<button type="button" class="lt-more" data-lt="more"><span>Show more</span> ${icon('down',15)}</button>`:''}
   </section>`;
 }
 function update(control){
   const key=control.dataset.lt;
   if(key==='helper'){
     const i=Number(control.dataset.i),p=BoxStore.live.pokemon[i];
     // A sync can replace or reorder duplicate species. Never open a stale index.
     if(!p||shown.get(p)!==Number(control.dataset.token))return render();
     return BoxDetail.open(i,{originalView:true});
   }
   if(key==='tab')tab=control.dataset.key;
   else if(key==='target')target=control.value.replace(/^lv-/,'');
   else if(key==='team')teams=!teams;
   else if(key==='metric')keys[tab]=control.value;
   else if(key!=='more')return;
   const previous=limit;
   limit=key==='more'?limit+20:20;
   render();
   const focus=key==='more'?document.querySelectorAll('.lt-row')[previous]:
     document.querySelector(key==='tab'?'.lt-tabs [aria-pressed=true]':'[data-lt="'+key+'"]');
   focus?.focus({preventScroll:true});
 }
 document.addEventListener('click',event=>{
   const button=event.target.closest('button[data-lt]');
   if(button)update(button);
 });
 document.addEventListener('change',event=>{
   if(event.target.matches('select[data-lt]'))update(event.target);
 });
 return Object.freeze({view,gains});
})();
