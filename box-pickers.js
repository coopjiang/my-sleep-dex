// A sheet edits a copy of the detail draft. Only Done returns a patch to the
// detail view. Neither a sheet nor its Reset button can write to the Box.
window.BoxPickers=(()=>{
 'use strict';
 const t=(zh,en)=>lang==='zh'?zh:en;
 const levels=[10,25,50,70,80],foodLevels=[1,30,60];
 const titles={
   ratingKey:['卡片评分','Card rating'],
   ingredients:['修改食材','Ingredients'],subSkills:['修改副技能','Sub Skills'],registeredOn:['相遇的日子','Date Met'],
   nature:['修改性格','Nature'],level:['当前等级','Current level'],ribbon:['一起睡觉的时间','Hours Slept'],
   mainSkill:['主技能','Main Skill'],seeds:['技能种子','Skill Seeds']
 };
 const paths={
   previous:'m14 5-7 7 7 7',next:'m9 5 7 7-7 7',arrow:'M3 12h17m-6-6 6 6-6 6',reset:'M3 4v6h6M4 9A9 9 0 1 1 3 15',
   plus:'M5 12h14M12 5v14',minus:'M5 12h14',
   spark:'M10 3Q11 12 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2v5m-2.5-2.5h5m-2 11v5m-2.5-2.5h5'
 };
 const svg=(key,n=16)=>paths[key]?`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2"><path d="${paths[key]}"/></svg>`:icon(key,n);
 const image=(dir,id,n)=>`<img src="img/${dir}/${id}.webp" alt="" width="${n}" height="${n}">`;
 const selected=on=>`aria-pressed="${on}"`;
 const check=on=>`<i class="bp-check">${on?svg('check',14):''}</i>`;
 const subName=id=>id?t(BoxNames.sub(id),BOX_ART.subSkill[id]):t('未记录','Empty');
 const foodName=id=>t(DexPickers.foodLabel(id,'zh'),YIELDS[id-1].name);
 const blank=value=>value??'—';
 function subIcon(id){
   if(!id)return svg('plus',19);
   const tone=[1,2,3,4,5,8,18].includes(id)?'gold':[7,10,11,13,15,19].includes(id)?'blue':'grey';
   return `<i class="bp-symbol bp-${tone}" aria-hidden="true" style="--bp-icon:url(img/subSkill/${id}.webp)"></i>`;
 }
 function railSlot(index,active,changed,locked,label,value,desc,empty=false){
   return `<button type="button" data-bp="slot" data-value="${index}" ${selected(index===active)} ${locked?'disabled':''}
    class="bp-slot${changed?' bp-changed':''}${empty?' bp-empty':''}" aria-label="${label} · ${desc}"><b>${label}</b><span>${value}</span></button>`;
 }
 const live=(label,value)=>`<div class="bp-live" role="status"><b>${label}</b><span>${value}</span></div>`;
 const diff=(a,b)=>a===b?b:`<del>${a}</del>${svg('arrow',15)}${b}`;

 function skills({draft,data,slot}){
   const list=data.subSkills;
   const rail=levels.map((lv,i)=>railSlot(i,slot,(draft.subSkills[i]??null)!==(list[i]??null),false,
     'Lv. '+lv,subIcon(list[i]),subName(list[i]),list[i]==null)).join('');
   function choice(k,short){
     const index=list.indexOf(k),on=index===slot,used=index>=0&&!on;
     const label=subName(k);
     return `<button type="button" data-bp="sub" data-value="${k}" ${selected(on)}
       class="bp-option${used?' bp-used':''}" aria-label="${label} · Lv. ${levels[used?index:slot]}">
       ${subIcon(k)}<span>${short?label.slice(-1):label}</span>${on?check(true):used?'<small>Lv.'+levels[index]+'</small>':''}</button>`;
   }
   const group=(title,ids,short=false)=>`<div class="bp-group"><b>${title}</b><div class="bp-choices${short?' bp-trio':''}">${ids.map(k=>choice(k,short)).join('')}</div></div>`;
   return `<div class="bp-anchor"><div class="bp-rail">${rail}</div></div>
     ${group(t('特殊奖励','Bonuses'),[8,2,1,5,4,3])}
     ${group(t('帮忙与食材','Helping & ingredients'),[6,7,12,13])}
     ${group(t('主技能','Main Skill'),[14,15,11,18])}
     ${group(t('持有上限提升','Inventory Up'),[9,10,19],true)}`;
 }
 function foods({draft,data,slot,slots}){
   const list=data.ingredients;
   const rail=foodLevels.map((v,i)=>{
     const id=list[i],qty=slots[i].find(([k])=>k===id)?.[1];
     const fixed=slots[i].length===1&&!!qty;
     return railSlot(i,slot,id!==draft.ingredients[i],fixed||i>list.length,
       'Lv. '+v,id?image('food',id,25)+' ×'+blank(qty):svg('plus',20),
       id?foodName(id)+' ×'+blank(qty):t('未记录','Empty'));
   }).join('');
   const items=slots[slot].map(([id,n])=>{
     const on=id===list[slot];
     return `<button type="button" class="bp-item" data-bp="food" data-value="${id}" ${selected(on)}>
       ${image('food',id,31)}<b>${foodName(id)}</b><span>×${n}</span>${check(on)}</button>`;
   });
   return `<div class="bp-anchor"><div class="bp-rail bp-foods">${rail}</div></div>
     <div class="bp-items" role="group" aria-label="Lv. ${foodLevels[slot]}">${items.join('')}</div>`;
 }

 const dateId=(year,month,day)=>[String(year).padStart(4,'0'),String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
 function calendar({draft,data,year,month}){
   // Use civil date strings for both storage and selection. Do not convert a
   // UTC midnight to a local date, which can move Date Met back by one day.
   const firstDay=new Date(dateId(year,month,1)).getUTCDay();
   const daysInMonth=[0,31,year%4===0&&(year%100!==0||year%400===0)?29:28,31,30,31,30,31,31,30,31,30,31][month];
   const today=BoxStore.today(),currentYear=Number(today.slice(0,4));
   const firstYear=Math.max(1,Math.min(year,2023)),lastYear=Math.min(9999,Math.max(year,currentYear));
   const options=(start,count,sel,format)=>Array.from({length:count},(_,i)=>
     `<option value="${start+i}" ${sel===start+i?'selected':''}>${format(start+i)}</option>`).join('');
   const names='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
   const header=`<div class="bp-month">
     <button type="button" data-bp="prev" aria-label="${t('上个月','Previous month')}" ${year===1&&month===1?'disabled':''}>${svg('previous',19)}</button>
     <select aria-label="${t('年份','Year')}" data-bp-period="year">${options(firstYear,lastYear-firstYear+1,year,v=>t(v+' 年',v))}</select>
     <select aria-label="${t('月份','Month')}" data-bp-period="month">${options(1,12,month,v=>t(v+' 月',names[v-1]))}</select>
     <button type="button" data-bp="next" aria-label="${t('下个月','Next month')}" ${year===9999&&month===12?'disabled':''}>${svg('next',19)}</button></div>`;
   const weekdays=t([...('日一二三四五六')],'Sun Mon Tue Wed Thu Fri Sat'.split(' ')).map(d=>`<span>${d}</span>`).join('');
   const buttons=Array.from({length:daysInMonth},(_,i)=>{
     const id=dateId(year,month,i+1);
     return `<button type="button" data-bp="day" data-value="${id}" aria-label="${id}" ${selected(id===data.registeredOn)}
       ${id===today?'aria-current="date"':''} class="${id===draft.registeredOn?'bp-old':''}"><b>${i+1}</b></button>`;
   }).join('');
   return live(t('相遇的日子','Date Met'),diff(blank(draft.registeredOn),blank(data.registeredOn)))+header+
     `<div class="bp-days">${weekdays}${'<i></i>'.repeat(firstDay)}${buttons}</div>
      <div class="bp-tools"><button type="button" data-bp="clear">${t('清除日期','Clear date')}</button>
       <button type="button" data-bp="today">${t('今天','Today')}</button></div>`;
 }

 function nature({data}){
   const axes=['speed','mood','ingredient','mainSkill','exp'];
   const full=t(['帮手速度','活力回复量','食材发现率','主技能发动几率','EXP获得量'],
     ['Speed of help','Energy recovery','Ingredient finding','Main skill chance','EXP gains']);
   const name=n=>t(BoxNames.nature(n),n);
   const label=effects=>effects?.up?`<span>${full[axes.indexOf(effects.up)]} <i class="bp-up">▲▲</i></span><span>${full[axes.indexOf(effects.down)]} <i class="bp-down">▼▼</i></span>`:
     effects?t('没有性格带来的特色','This nature has no effect'):t('未知','Unknown');
   const axis=(i,up)=>`<span title="${full[i]}" class="${up?'bp-rise':'bp-fall'}">
     <img src="img/specialty/${axes[i]}.webp" width="20" height="20" alt="${full[i]}">
     <i class="${up?'bp-up':'bp-down'}">${up?'▲':'▼'}</i></span>`;
   const header=axes.map((_,i)=>axis(i,false)).join('');
   const neutral=['Hardy','Docile','Bashful','Quirky','Serious'];
   const restricted=['849','8001'].includes(data.id);
   const cells=axes.map((up,i)=>{
     const row=axes.map((down,j)=>{
       const n=i===j?neutral[i]:BoxStore.natures.find(n=>{
         const e=Production.natureEffects({nature:n});
         return e.up===up&&e.down===down;
       });
       const disabled=restricted&&RatingPlan.finalId({id:'848',nature:n})!==data.id;
       const text=name(n),desc=i===j?t('没有性格带来的特色','This nature has no effect'):`${full[i]} ↑ ${full[j]} ↓`;
       return `<button type="button" data-bp="nature" data-value="${n}" aria-label="${text} · ${desc}" ${selected(data.nature===n)} ${disabled?'disabled':''} class="${i===j?'bp-neutral':''}">${text}</button>`;
     }).join('');
     return axis(i,true)+row;
   }).join('');
   return `${live(name(data.nature),label(Production.natureEffects(data)))}
     <div class="bp-matrix"><span></span>${header}${cells}</div>
     <button type="button" class="bp-mint" data-bp="mint" role="switch" aria-checked="${!!data.mint}">${image('specialty','mint',22)}${t('已使用净白薄荷','Neutralizing Mint used')}<i></i></button>`;
 }

 function ribbons({data}){
   const total=data.sleepMinutes;
   const time=(unit,value,max,label)=>`<label><input type="number" inputmode="numeric" min="0" max="${max}" step="1" data-bp-time="${unit}" value="${value??''}" placeholder="—">${label}</label>`;
   return `<div class="bp-setting bp-sleep">
     ${time('hours',total==null?null:Math.floor(total/60),Math.floor(1e8/60),t('小时','h'))}
     ${time('minutes',total==null?null:total%60,59,t('分钟','min'))}
     <button type="button" data-bp="clear-time">${t('清空','Clear')}</button>
     </div><div class="bp-group"><b>${t('睡眠缎带','Good-Night Ribbon')}</b><div class="bp-ribbons">${[0,1,2,3,4].map(n=>
     `<button type="button" data-bp="ribbon" data-value="${n}" ${selected(data.ribbon===n)}>
       ${n?image('ribbon',n,28)+'Lv. '+n:t('无','None')}</button>`).join('')}</div></div>`;
 }
 function numeric(key,value,min,max,required=false){
   return `<input type="number" inputmode="numeric" min="${min}" max="${max}" step="1" data-bp-key="${key}" value="${value??''}" ${required?'required':''} placeholder="—">`;
 }
 function level({data}){
   const past=RatingPlan.maxPast(data.id),value=data.levelUnknown?undefined:data.level;
   const option=v=>`<option value="${v}" ${data.timesEvolved===v?'selected':''}>${v}</option>`;
   const evolved=past?`<label class="bp-setting">${t('已进化次数','Times evolved')}<select data-bp-key="timesEvolved">
     <option value="">${t('未知','Unknown')}</option>${Array.from({length:past+1},(_,i)=>option(i)).join('')}</select></label>`:'';
   return `<div class="bp-step">
     <button type="button" data-bp="less" aria-label="${t('降低一级','Level down')}" ${data.level<=1?'disabled':''}>${svg('minus',20)}</button>
     <label>Lv. ${numeric('level',value,1,100,!data.levelUnknown)}</label>
     <button type="button" data-bp="more" aria-label="${t('升一级','Level up')}" ${data.level>=100?'disabled':''}>${svg('plus',20)}</button>
     </div><div class="bp-presets">${[1,10,25,30,50,60,70,80].map(n=>
       `<button type="button" data-bp="level" data-value="${n}" ${selected(n===value)}>Lv. ${n}</button>`).join('')}</div>
       <label class="bp-setting">${t('经验值','EXP')}${numeric('exp',data.exp,0,1e8)}</label>${evolved}`;
 }
 function skillLevel(data,inline=false){
   const cap=BoxStore.skillCap(data.id),level=data.skillLevel;
   const label=data.id==='151'?t('十项全能等级','Versatile level'):t('主技能等级','Main Skill level');
   const step=`<div class="bp-step bp-skill-step" role="group" aria-label="${label}">
     <button type="button" data-bp="skill-less" aria-label="${t('降低一级','Level down')}" ${level<=1?'disabled':''}>${svg('minus',22)}</button>
     <output aria-live="polite" aria-atomic="true">Lv. <b>${data.skillLevelUnknown?'—':level}</b><small> / ${cap}</small></output>
     <button type="button" data-bp="skill-more" aria-label="${t('升一级','Level up')}" ${level>=cap?'disabled':''}>${svg('plus',22)}</button>
   </div>`;
   return inline?`<div class="bp-setting">${label}${step}</div>`:step;
 }
 function skillName(k){return t(DexPickers.skillAlias(String(k)),Production.skills[k])||Production.skills[k]}
 function mainSkill({data}){
   if(data.id!=='151'){
     const k=Production.defaults(data.id).mainSkill;
     return `<div class="bp-main">${Visual.skill(k,32)}${skillName(k)}</div>${skillLevel(data)}`;
   }
   const active=data.mewChoice??data.mainSkill;
   const order=[2,5,6,4,7,8,9,10,11,13,20,1001];
   const list=BoxRanks.variants.slice().sort((a,b)=>order.indexOf(a)-order.indexOf(b));
   return `${skillLevel(data,true)}<div class="bp-items bp-effects">${['best',...list].map(k=>{
     const auto=k==='best',on=k===active;
     const cap=auto?'':'<small>MAX Lv. '+DexPickers.ceiling(k)+'</small>';
     return `<button type="button" class="bp-item" data-bp="mew" data-value="${k}" ${selected(on)}>
       <i>${auto?svg('spark',24):Visual.skill(k,25)}</i>
       <b>${auto?t('自动选择','Auto'):skillName(k)}${cap}</b>${check(on)}</button>`;
   }).join('')}</div>`;
 }
 function seeds({data}){
   return ['mainSeeds','subSeeds'].map((key,i)=>
     `<label class="bp-setting bp-seed"><span>${Visual.item(i?'subskillseed':'mainskillseed',24)}
       ${i?t('副技能种子','Sub Skill Seeds'):t('主技能种子','Main Skill Seeds')}</span>
       ${numeric(key,data[key],0,1e8)}</label>`).join('');
 }

 function ratings(s){
   const {id,level,override,groups}=BoxUI.ratingOptions(s.data,s.i,s.original);
   const dataLevel=s.data.levelUnknown&&Number(level)===s.data.level?'—':level;
   const active=s.data.ratingKey??'auto';
   const rows=groups.flatMap(group=>group.rows);
   s.pending=rows.some(row=>row.pending);
   s.enabled=new Set(rows.filter(row=>!row.disabled).map(row=>row.key));
   const auto=rows.find(row=>row.key==='auto');
   const option=({key,label,icon:art,value,pr,pending,disabled})=>{
     const chosen=key===active;
     const known=Number.isFinite(pr);
     const score=known?pr:pending?'…':'—';
     const tone=!known?'na':pr>=98?'gold':pr>=90?'teal':pr>=80?'blue':pr>=50?'plum':'coral';
     return `<button type="button" data-bp="rating" data-value="${bookText(key)}" ${selected(chosen)} ${disabled?'disabled':''}
       class="bp-rating">
       <span class="bp-rating-name">${art||svg('spark',19)}<b>${bookText(label)}</b></span>
       <span class="bp-daily">${bookText(blank(value))}</span>
       <span class="bp-pr bp-pr-${tone}" aria-label="PR ${score}">${score}</span>${check(chosen)}</button>`;
   };
   const grouped=groups.map(group=>{
     const entries=group.rows.filter(row=>row.key!=='auto');
     if(!entries.length)return '';
     const title=group.title?`<b>${bookText(group.title)}</b>`:'';
     return `<div class="bp-group">${title}${entries.map(option).join('')}</div>`;
   }).join('');
   return `<div class="bp-rating-head">
     ${override?`<span class="bp-override">${bookText(override)}</span>`:''}
     <div class="bp-rating-cols"><span>${image('dex',id,26)} Lv. ${dataLevel}</span>
       <span>${t('每日产出','Per day')}</span><span>PR</span></div></div>
     ${auto?option(auto):''}${grouped}`;
 }

 const views={ratingKey:ratings,ingredients:foods,subSkills:skills,registeredOn:calendar,nature,level,mainSkill,ribbon:ribbons,seeds};
 const active=()=>!!document.querySelector('dialog.bp-picker[open]');
 function open({field,slot=0,i,draft,onApply,original=false,host=document.querySelector('#modal .bd-detail')}){
   if(!host||active()||!Object.hasOwn(views,field))return;
   const s={draft,field,i,original};
   if(field==='ingredients')s.slots=Production.profile(draft.id).slots;
   const modal=document.createElement('dialog');
   modal.className='bp-picker';
   modal.dataset.field=field;
   modal.setAttribute('aria-labelledby','bp-title');
   modal.innerHTML=`<div class="bp-grip"></div><div class="bp-top">
     <h2 id="bp-title" tabindex="-1" autofocus>${t(...titles[field])}</h2>
     <button type="button" data-bp="reset">${svg('reset')}${t('还原','Reset')}</button></div>
     <div class="bp-content"></div><div class="bp-finish">
     <button type="button" data-bp="discard">${t('放弃','Discard')}</button>
     <button type="button" data-bp="done">${t('完成','Done')}</button></div>`;
   const body=modal.querySelector('.bp-content');
   function period(day){
     [s.year,s.month]=day.split('-').map(Number);
   }
   function reset(){
     s.data={...draft};
     if(Array.isArray(draft[field]))s.data[field]=draft[field].slice();
     s.manualRibbon=draft.ribbon;
     s.slot=field==='ingredients'?Math.min(slot,draft.ingredients.length):field==='subSkills'?slot:0;
     period(draft.registeredOn||BoxStore.today());
   }
   let stopRatings,previousRatings;
   function unsubscribe(){
     stopRatings?.();
     stopRatings=undefined;
   }
   function refreshRatings(){
     if(!modal.open||modal.isConnected===false)return unsubscribe();
     const focused=document.activeElement;
     const key=focused?.dataset?.bp==='rating'?focused.dataset.value:null;
     draw(key?`[data-bp="rating"][data-value="${key}"]`:null);
   }
   function draw(focus){
     const scroll=body.scrollTop;
     const html=views[field](s);
     if(field==='ratingKey'){
       if(s.pending)stopRatings??=window.BoxPercentiles?.subscribe(refreshRatings);
       else unsubscribe();
       // Background completions for unrelated helpers shouldn't rebuild rows.
       if(html===previousRatings)return;
       previousRatings=html;
     }
     body.innerHTML=html;
     body.scrollTop=scroll;
     if(focus)body.querySelector(focus)?.focus({preventScroll:true});
   }
   function levelButtons(n){
     body.querySelector('[data-bp="less"]').disabled=n<=1;
     body.querySelector('[data-bp="more"]').disabled=n>=100;
     for(const b of body.querySelectorAll('[data-bp="level"]'))b.setAttribute('aria-pressed',String(+b.dataset.value===n));
   }
   function sleepTime({clear=false,validate=false}={}){
     const hours=body.querySelector('[data-bp-time="hours"]'),minutes=body.querySelector('[data-bp-time="minutes"]');
     if(clear)hours.value=minutes.value='';
     minutes.max=+hours.value===Math.floor(1e8/60)?1e8%60:59;
     if(validate&&(!hours.reportValidity()||!minutes.reportValidity()))return false;
     if(!hours.validity.valid||!minutes.validity.valid)return false;
     const total=hours.value===''&&minutes.value===''?undefined:+hours.value*60+Number(minutes.value);
     s.data.sleepMinutes=total;
     // A ribbon alone never implies an exact time. Preserve the manual
     // selection until the user gives us a measured duration.
     s.data.ribbon=total==null?s.manualRibbon:BoxStore.ribbonAt(total);
     for(const b of body.querySelectorAll('[data-bp="ribbon"]'))b.setAttribute('aria-pressed',String(+b.dataset.value===s.data.ribbon));
     return true;
   }
   function apply(){
     if(field==='ribbon'&&!sleepTime({validate:true}))return;
     for(const control of body.querySelectorAll('[data-bp-key]')){
       if(!control.reportValidity())return;
       const key=control.dataset.bpKey;
       // Keep a missing observation distinct from an explicitly entered Lv. 1.
       if(key==='level'&&s.data.levelUnknown){
         if(control.value==='')continue;
         s.data.levelUnknown=undefined;
       }
       s.data[key]=control.value===''?undefined:Number(control.value);
     }
     const patch={};
     for(const key of Object.keys(s.data)){
       const a=s.data[key],b=draft[key];
       if(Array.isArray(a)?a.length!==b.length||a.some((v,i)=>v!==b[i]):a!==b)patch[key]=a;
     }
     modal.close();
     if(Object.keys(patch).length)onApply(patch);
   }

   modal.addEventListener('click',e=>{
     e.stopPropagation();
     if(e.target===modal){
       const r=modal.getBoundingClientRect();
       if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
       return;
     }
     const btn=e.target.closest('button[data-bp]');
     if(!btn||btn.disabled)return;
     const action=btn.dataset.bp,v=btn.dataset.value,n=Number(v);
     const d=s.data,subs=d.subSkills,i=s.slot;
     const focus=`[data-bp="${action}"]${v==null?'':`[data-value="${v}"]`}`;
     switch(action){
       case 'discard':return modal.close();
       case 'done':return apply();
       case 'reset':reset();body.scrollTop=0;break;
       case 'rating':
         if(!s.enabled.has(v))return;
         d.ratingKey=v==='auto'?undefined:v;
         break;
       case 'slot':s.slot=n;break;
       case 'sub':{
         const other=subs.indexOf(n);
         if(other===i){
           // An empty slot stays at its level. Never shift a later skill
           // down, and keep original partial imports at their known length.
           subs[i]=null;
           while(subs.length>draft.subSkills.length&&subs.at(-1)===null)subs.pop();
         }else if(other>=0){
           s.slot=other;
           if(window.matchMedia?.('(max-height:530px)').matches)body.scrollTop=0;
         }else{
           // Partial imports contain a known prefix. Fill only the skipped
           // positions so a jump from Lv. 10 to Lv. 80 has no array holes.
           while(subs.length<i)subs.push(null);
           subs[i]=n;
         }
         break;
       }
       case 'food':
         if(s.slots[i].some(([id,count])=>id===n&&count>0))d.ingredients[i]=n;
         break;
       case 'nature':d.nature=v;break;
       case 'mint':d.mint=!d.mint;break;
       case 'day':d.registeredOn=v;break;
       case 'today':d.registeredOn=BoxStore.today();period(d.registeredOn);break;
       case 'clear':d.registeredOn=undefined;break;
       case 'prev':if(--s.month===0){s.month=12;s.year--}break;
       case 'next':if(++s.month===13){s.month=1;s.year++}break;
       case 'level':case 'less':case 'more':{
         // Keep EXP and evolution count in the form, even mid-edit.
         const input=body.querySelector('[data-bp-key="level"]');
         if(action!=='level'&&!input.reportValidity())return;
         input.value=action==='level'?n:Math.min(100,Math.max(1,Number(input.value)+(action==='more'?1:-1)));
         levelButtons(Number(input.value));
         return;
       }
       case 'skill-less':case 'skill-more':{
         const cap=BoxStore.skillCap(d.id);
         if(d.skillLevelUnknown){
           d.skillLevel=1;
           d.skillLevelUnknown=undefined;
         }else d.skillLevel=Math.min(cap,Math.max(1,d.skillLevel+(action==='skill-more'?1:-1)));
         // Keep focus on the stepper while the current effect stays selected.
         body.querySelector('.bp-skill-step output b').textContent=d.skillLevel;
         body.querySelector('[data-bp="skill-less"]').disabled=d.skillLevel<=1;
         body.querySelector('[data-bp="skill-more"]').disabled=d.skillLevel>=cap;
         return;
       }
       case 'mew':d.mewChoice=v==='best'?v:n;break;
       case 'clear-time':return sleepTime({clear:true});
       case 'ribbon':
         s.manualRibbon=n;
         if(!sleepTime()||d.ribbon!==n)sleepTime({clear:true});
         return;
       default:return;
     }
     draw(focus);
   });
   modal.addEventListener('input',e=>{
     if(e.target.dataset.bpTime)sleepTime();
     if(e.target.dataset.bpKey==='level')levelButtons(e.target.valueAsNumber||0);
   });
   modal.addEventListener('change',e=>{
     const periodKey=e.target.dataset.bpPeriod;
     if(periodKey){s[periodKey]=Number(e.target.value);draw(`[data-bp-period="${periodKey}"]`)}
   });
   modal.addEventListener('close',()=>{unsubscribe();modal.remove()},{once:true});
   reset();draw();
   host.append(modal);
   modal.showModal();
   if(field==='seeds')body.querySelector(slot===1?'[data-bp-key="subSeeds"]':'[data-bp-key="mainSeeds"]')?.select();
 }
 return Object.freeze({open,active});
})();
