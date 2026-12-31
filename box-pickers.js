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
 const rarity=id=>[1,2,3,4,5,8,18].includes(id)?'gold':[7,10,11,13,15,19].includes(id)?'blue':'grey';
 function subIcon(id){
   if(!id)return svg('plus',19);
   return `<i class="bp-symbol bp-${rarity(id)}" aria-hidden="true" style="--bp-icon:url(img/subSkill/${id}.webp)"></i>`;
 }
 const live=(label,value)=>`<div class="bp-live" role="status"><b>${label}</b><span>${value}</span></div>`;
 const diff=(a,b)=>a===b?b:`<del>${a}</del>${svg('arrow',15)}${b}`;

 function skills({draft,data,slot}){
   const list=data.subSkills;
   const rail=levels.map((lv,i)=>{
     const id=list[i],changed=(draft.subSkills[i]??null)!==(id??null);
     return `<button type="button" data-bp="slot" data-value="${i}" ${selected(i===slot)}
       class="bp-slot bp-${id?rarity(id):'empty'}${changed?' bp-changed':''}" aria-label="Lv. ${lv} · ${subName(id)}">
       <b>Lv. ${lv}</b><span>${subIcon(id)}</span></button>`;
   }).join('');
   function choice(k,short){
     const index=list.indexOf(k),on=index===slot,used=index>=0&&!on;
     const label=subName(k);
     return `<button type="button" data-bp="sub" data-value="${k}" ${selected(on)}
       class="bp-option bp-${rarity(k)}${used?' bp-used':''}" aria-label="${label} · Lv. ${levels[used?index:slot]}">
       ${subIcon(k)}<span>${short?label.slice(-1):label}</span>${on?check(true):used?'<small>Lv.'+levels[index]+'</small>':''}</button>`;
   }
   const group=(title,ids,short=false)=>`<div class="bp-group"><b>${title}</b><div class="bp-choices${short?' bp-trio':''}">${ids.map(k=>choice(k,short)).join('')}</div></div>`;
   return `<div class="bp-anchor"><div class="bp-rail">${rail}</div></div>
     ${group(t('特殊奖励','Bonuses'),[8,2,1,5,4,3])}
     ${group(t('帮忙与食材','Helping & ingredients'),[6,7,12,13])}
     ${group(t('主技能','Main Skill'),[14,15,11,18])}
     ${group(t('持有上限提升','Inventory Up'),[9,10,19],true)}`;
 }
 // Box records allow an unknown suffix. A gap can exist only in the open picker.
 const foodGap=list=>list.findIndex(id=>id==null);
 // Remove only the requested slot. Keep later picks at their own levels
 // and trim any newly unknown suffix to match the Box record format.
 function toggleFood(slots,ingredients,slot,id){
   const options=slots?.[slot];
   if(!options?.some(([k,n])=>k===id&&n>0))return;
   if(slot===0&&options.length===1&&ingredients[slot]===id)return;
   const list=ingredients.slice();
   while(list.length<slot)list.push(null);
   list[slot]=list[slot]===id?null:id;
   while(list.length&&list.at(-1)==null)list.pop();
   return list;
 }
 const foodHint=gap=>gap<0?'':t('请补选 Lv. '+foodLevels[gap]+' 的食材','Choose an ingredient for Lv. '+foodLevels[gap]);
 function foods({draft,data,slots,inline=false}){
   const list=data.ingredients,gap=foodGap(list);
   const action=inline?'data-bd="pick-food"':'data-bp="food"';
   const groups=slots.map((options,i)=>{
     const lv='Lv. '+foodLevels[i],cols=Math.min(3,options.length);
     const changed=(list[i]??null)!==(draft.ingredients[i]??null);
     const items=options.map(([id,n])=>{
       const on=id===list[i],fixed=i===0&&options.length===1&&on;
       const label=bookText(foodName(id)+' ×'+n);
       return `<button type="button" class="bp-food" ${action} data-slot="${i}" data-value="${id}"
         ${selected(on)} ${fixed?'disabled':''} aria-label="${lv} · ${label}" title="${label}">
         ${image('food',id,32)}<span>×${n}</span>${inline||on?check(true):''}</button>`;
     }).join('');
     const heading=inline?'':`<b class="bp-food-level${changed?' bp-changed':''}${gap===i?' bp-missing':''}">${lv}</b>`;
     return `<div class="bp-food-group" role="group" aria-label="${lv}" style="--cols:${cols}">
       ${heading}
       <div class="bp-food-grid">${items}</div></div>`;
   }).join('');
   return `<div class="bp-foods${slots.some(opts=>opts.length>3)?' bp-many':''}">${groups}</div>
     <div class="bp-food-hint" role="status">${foodHint(gap)}</div>`;
 }
 function inlineFoods(draft,ingredients=draft.ingredients){
   return foods({draft,data:{ingredients},slots:Production.profile(draft.id).slots,inline:true});
 }
 function updateInlineFoods(host,list){
   for(const choice of host.querySelectorAll('[data-bd="pick-food"]')){
     const selected=list[choice.dataset.slot]===+choice.dataset.value;
     if(choice.getAttribute('aria-pressed')!==String(selected)){
       choice.setAttribute('aria-pressed',String(selected));
       choice.disabled=selected&&+choice.dataset.slot===0&&choice.parentElement.childElementCount===1;
     }
   }
   host.querySelector('.bd-inline-foods .bp-food-hint').textContent=foodHint(foodGap(list));
 }

 const dateId=(year,month,day)=>[String(year).padStart(4,'0'),String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
 const monthLength=(year,month)=>[0,31,year%4===0&&(year%100!==0||year%400===0)?29:28,31,30,31,30,31,31,30,31,30,31][month];
 const monthNames='January February March April May June July August September October November December'.split(' ');
 const shortMonth=n=>t(n+' 月',monthNames[n-1].slice(0,3));
 function calendar({draft,data,year,month}){
   // Use civil date strings for both storage and selection. Do not convert a
   // UTC midnight to a local date, which can move Date Met back by one day.
   const firstDay=new Date(dateId(year,month,1)).getUTCDay();
   const daysInMonth=monthLength(year,month);
   const today=BoxStore.today(),currentYear=Number(today.slice(0,4));
   const firstYear=Math.max(1,Math.min(year,2023)),lastYear=Math.min(9999,Math.max(year,currentYear));
   const options=(start,count,sel,format)=>Array.from({length:count},(_,i)=>
     `<option value="${start+i}" ${sel===start+i?'selected':''}>${format(start+i)}</option>`).join('');
   const header=`<div class="bp-month">
     <button type="button" data-bp="prev" aria-label="${t('上个月','Previous month')}" ${year===1&&month===1?'disabled':''}>${svg('previous',19)}</button>
     <select aria-label="${t('年份','Year')}" data-bp-period="year">${options(firstYear,lastYear-firstYear+1,year,v=>t(v+' 年',v))}</select>
     <select aria-label="${t('月份','Month')}" data-bp-period="month">${options(1,12,month,shortMonth)}</select>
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

 // The date button edits the adjacent text input. Navigation only moves the
 // calendar cursor, so a backdrop tap, Escape or Back leaves the draft alone.
 function openCalendar({host,anchor,input}){
   if(!host||!anchor||!input||active())return;
   const modal=document.createElement('dialog'),today=BoxStore.today(),viewport=window.visualViewport;
   modal.className='bp-calendar';
   modal.setAttribute('aria-label',t(...titles.registeredOn));
   const chosen=BoxStore.validDay(input.value)&&input.value>='0001-01-01'?input.value:'';
   let [year,month,day]=(chosen||today).split('-').map(Number),mode='day';
   const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
   function position(){
     if(!modal.open)return;
     const rect=anchor.getBoundingClientRect();
     const left=(viewport?.offsetLeft||0)+10,top=(viewport?.offsetTop||0)+10;
     const w=(viewport?.width||innerWidth)-20,h=(viewport?.height||innerHeight)-20;
     modal.style.maxWidth=w+'px';
     modal.style.maxHeight=h+'px';
     const height=modal.offsetHeight,width=modal.offsetWidth;
     const above=rect.bottom+8+height>top+h&&rect.top-top>top+h-rect.bottom;
     modal.style.left=clamp(rect.right-width,left,left+w-width)+'px';
     modal.style.top=clamp(above?rect.top-height-8:rect.bottom+8,top,top+h-height)+'px';
     modal.dataset.side=above?'above':'below';
   }
   function draw(focus){
     const days=mode==='day',years=mode==='year',firstYear=year-year%12;
     const title=days?t(year+' 年 '+month+' 月',monthNames[month-1]+' '+year):years?
       Math.max(1,firstYear)+' – '+Math.min(9999,firstYear+11):t(year+' 年',year);
     function arrow(prev){
       const edge=prev?year===1&&(!days||month===1):year===9999&&(!days||month===12);
       const disabled=years?(prev?firstYear===0:firstYear+12>9999):edge;
       const label=days?(prev?t('上个月','Previous month'):t('下个月','Next month')):
         years?(prev?t('前 12 年','Previous 12 years'):t('后 12 年','Next 12 years')):(prev?t('上一年','Previous year'):t('下一年','Next year'));
       return `<button type="button" data-cal="${prev?'previous':'next'}" aria-label="${label}" ${disabled?'disabled':''}>${svg(prev?'previous':'next',18)}</button>`;
     }
     const option=(value,label,current,extra='')=>`<button type="button" data-cal="${mode}" data-value="${value}" tabindex="${current?0:-1}"
       ${selected(days?value===chosen:current)} ${extra}>${label}</button>`;
     let grid='';
     if(days){
       const weekdays=t([...'一二三四五六日'],'Mo Tu We Th Fr Sa Su'.split(' '));
       grid=weekdays.map(name=>`<span>${name}</span>`).join('');
       const first=new Date(dateId(year,month,1)),offset=(first.getUTCDay()+6)%7;
       for(let i=0;i<42;i++){
         const date=new Date(first);
         date.setUTCDate(1+i-offset);
         const id=date.toISOString().slice(0,10),outside=date.getUTCMonth()+1!==month;
         grid+=date.getUTCFullYear()<1||date.getUTCFullYear()>9999?'<i></i>':
           option(id,date.getUTCDate(),!outside&&date.getUTCDate()===day,
             `aria-label="${id}" ${outside?'class="bp-adjacent"':''} ${id===today?'aria-current="date"':''}`);
       }
     }else for(let i=0;i<12;i++){
       const n=years?firstYear+i:i+1;
       grid+=n<1||n>9999?'<i></i>':option(n,years?n:shortMonth(n),n===(years?year:month));
     }
     modal.innerHTML=`<div class="bp-cal-head">${arrow(true)}
       <button type="button" data-cal="period" aria-live="polite">${title}${svg('next',14)}</button>${arrow(false)}</div>
       <div class="bp-cal-grid${days?'':' bp-period-grid'}">${grid}</div>
       <div class="bp-cal-actions"><button type="button" data-cal="clear">${t('清除','Clear')}</button>
         <button type="button" data-cal="today">${t('今天','Today')}</button></div>`;
     const cursor=modal.querySelector('[tabindex="0"]');
     if(!modal.open){cursor.autofocus=true;return}
     position();
     const control=focus&&modal.querySelector(`[data-cal="${focus}"]:enabled`);
     (control||cursor).focus({preventScroll:true});
   }
   function step(n){
     const index=clamp((year-1)*12+month-1+n,0,9999*12-1);
     year=Math.floor(index/12)+1;
     month=index%12+1;
     day=Math.min(day,monthLength(year,month));
   }
   modal.addEventListener('click',e=>{
     e.stopPropagation();
     if(e.target===modal){
       const r=modal.getBoundingClientRect();
       if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
       return;
     }
     const button=e.target.closest('[data-cal]');
     if(!button||button.disabled)return;
     const {cal,value}=button.dataset;
     if(['day','today','clear'].includes(cal)){
       modal.close();
       input.value=cal==='today'?BoxStore.today():value||'';
       input.dispatchEvent(new Event('input',{bubbles:true}));
       return;
     }
     if(cal==='period')mode={day:'month',month:'year',year:'day'}[mode];
     else if(cal==='month'||cal==='year'){
       step(cal==='month'?+value-month:(+value-year)*12);
       mode=cal==='month'?'day':'month';
     }else step((cal==='previous'?-1:1)*({day:1,month:12,year:144})[mode]);
     draw(cal==='next'||cal==='previous'?cal:null);
   });
   modal.addEventListener('keydown',e=>{
     if(e.target.dataset.cal!==mode||e.ctrlKey||e.metaKey||e.altKey)return;
     const stride=mode==='day'?7:3;
     const delta={ArrowLeft:-1,ArrowRight:1,ArrowDown:stride,ArrowUp:-stride}[e.key];
     if(e.key==='PageDown'||e.key==='PageUp')step((e.key==='PageDown'?1:-1)*(mode==='year'?144:mode==='month'||e.shiftKey?12:1));
     else if(delta&&mode==='day'){
       const date=new Date(dateId(year,month,day));
       date.setUTCDate(day+delta);
       if(date.getUTCFullYear()>0&&date.getUTCFullYear()<10000){
         year=date.getUTCFullYear();
         month=date.getUTCMonth()+1;
         day=date.getUTCDate();
       }
     }else if(delta)step(mode==='month'?delta:delta*12);
     else return;
     e.preventDefault();
     draw();
   });
   modal.addEventListener('close',()=>{
     window.removeEventListener('resize',position);
     viewport?.removeEventListener('resize',position);
     viewport?.removeEventListener('scroll',position);
     anchor.setAttribute('aria-expanded','false');
     modal.remove();
   },{once:true});
   draw();
   host.append(modal);
   anchor.setAttribute('aria-expanded','true');
   modal.showModal();
   position();
   window.addEventListener('resize',position);
   viewport?.addEventListener('resize',position);
   viewport?.addEventListener('scroll',position);
 }

 function nature({data}){
   const axes=['speed','mood','ingredient','mainSkill','exp'];
   const short=t(['速度','活力','食材','主技能','EXP'],['Speed','Energy','Ingredient','Skill','EXP']);
   const full=t(['帮忙速度','活力回复量','食材发现率','主技能发动几率','EXP获得量'],
     ['Speed of Help','Energy Recovery','Ingredient Finding','Main Skill Chance','EXP Gains']);
   const name=n=>t(BoxNames.nature(n),n);
   const label=effects=>effects?.up?`<span>${full[axes.indexOf(effects.up)]} <i class="bp-up">▲▲</i></span><span>${full[axes.indexOf(effects.down)]} <i class="bp-down">▼▼</i></span>`:
     effects?t('没有性格带来的特色','This nature has no effect'):t('未知','Unknown');
   const axis=(i,up)=>`<span title="${full[i]}" class="${up?'bp-rise':'bp-fall'}">
     <img src="img/specialty/${axes[i]}.webp" width="20" height="20" alt="${full[i]}">
     <i class="${up?'bp-up':'bp-down'}">${up?'▲▲':'▼▼'}</i><b aria-hidden="true">${short[i]}</b></span>`;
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
     </div><div class="bp-group"><b>${t('睡饱饱奖章','Good-Night Ribbon')}</b><div class="bp-ribbons">${[0,1,2,3,4].map(n=>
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
       <label class="bp-setting">${t('距升级还需经验','EXP to go')}${numeric('exp',data.exp,0,1e8)}</label>${evolved}`;
 }
 function skillLevel(data,inline=false){
   const cap=BoxStore.skillCap(data.id),level=data.skillLevel;
   const label=data.id==='151'?t('十项全能等级','Versatile level'):t('主技能等级','Main Skill level');
   const step=`<div class="bp-step bp-skill-step" role="group" aria-label="${label}">
     <button type="button" data-bp="skill-less" aria-label="${t('降低一级','Level down')}" ${level<=1?'disabled':''}>${svg('minus',22)}</button>
     <output aria-live="polite" aria-atomic="true">Lv. <b>${data.skillLevelUnknown?'—':level}</b><small> / ${cap}</small></output>
     <button type="button" data-bp="skill-more" aria-label="${t('升一级','Level up')}" ${level>=cap?'disabled':''}>${svg('plus',22)}</button>
   </div>`;
   return (inline?`<div class="bp-setting">${label}${step}</div>`:step)+
     `<div class="bp-growth">${skillBreakdown(data)}</div>`;
 }
 function skillBreakdown(data){
   const {level,bonus,evolved,seeds,cap,linked}=BoxRanks.skillProgress(data);
   const row=(name,value)=>`<span>${name}<b>${value}</b></span>`;
   const unknown=data.levelUnknown||data.mainSeeds==null||(data.timesEvolved==null&&RatingPlan.maxPast(data.id)>0);
   return `<div class="bp-growth-parts">${row(t('基础','Base'),1)}
     ${row(t('进化','Evolutions'),'+'+evolved)}
     ${row(t('已解锁副技能','Sub Skills'),'+'+bonus)}
     ${row(t('主技能种子','Seeds'),'+'+seeds)}</div>
     <div class="bp-growth-result"><span>${linked?t('自动计算','Auto'):t('手动记录','Manual')}</span>
       <button type="button" data-bp="skill-auto" ${linked?'disabled':''}>${linked?'':t('使用计算值 ','Use calculated ')}Lv. ${level}${level===cap?' MAX':''}</button></div>
     ${unknown?`<small>${t('未记录的加成按 0 试算。','Unrecorded bonuses count as 0 in this estimate.')}</small>`:''}`;
 }
 function seedPreview(data,seeds){
   const {linked}=BoxRanks.skillProgress(data);
   const {level,cap}=BoxRanks.skillProgress({...data,mainSeeds:seeds});
   const label=linked?t('主技能等级','Main Skill level'):t('计算等级 · 保留手动值','Calculated · keeping manual level');
   return `<span>${label}</span><b>Lv. ${level}${level===cap?' MAX':''}</b>`;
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
     const cap=auto?'':'<small>'+t('效果上限','Effect cap')+' Lv. '+DexPickers.ceiling(k)+'</small>';
     return `<button type="button" class="bp-item" data-bp="mew" data-value="${k}" ${selected(on)}>
       <i>${auto?svg('spark',24):Visual.skill(k,25)}</i>
       <b>${auto?t('自动选择','Auto'):skillName(k)}${cap}</b>${check(on)}</button>`;
   }).join('')}</div>`;
 }
 function seeds({data}){
   return ['mainSeeds','subSeeds'].map((key,i)=>
     `<label class="bp-setting bp-seed"><span>${Visual.item(i?'subskillseed':'mainskillseed',24)}
       ${i?t('副技能种子','Sub Skill Seeds'):t('主技能种子','Main Skill Seeds')}</span>
       ${numeric(key,data[key],0,1e8)}</label>`).join('')+
     `<div class="bp-live bp-seed-result" role="status">${seedPreview(data,data.mainSeeds)}</div>`;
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
 const active=()=>!!document.querySelector('dialog.bp-picker[open],dialog.bp-calendar[open]');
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
     s.slot=field==='subSkills'&&!(i===-1&&!draft.subSkills.some(Boolean))?slot:0;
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
     if(field==='ingredients')modal.querySelector('[data-bp="done"]').disabled=foodGap(s.data.ingredients)>=0;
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
     if(field==='ingredients'&&foodGap(s.data.ingredients)>=0)return;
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
           if(i<levels.length-1)s.slot=i+1;
         }
         if(s.slot!==i)return draw(`[data-bp="slot"][data-value="${s.slot}"]`);
         break;
       }
       case 'food':{
         const index=Number(btn.dataset.slot);
         const list=toggleFood(s.slots,d.ingredients,index,n);
         if(!list)return;
         d.ingredients=list;
         return draw(`[data-bp="food"][data-slot="${index}"][data-value="${n}"]`);
       }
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
       case 'skill-auto':
         d.skillLevel=BoxRanks.skillProgress(d).level;
         d.skillLevelUnknown=undefined;
         return draw('.bp-skill-step output');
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
         const details=body.querySelector('.bp-growth');
         if(details)details.innerHTML=skillBreakdown(d);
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
     if(e.target.dataset.bpKey==='mainSeeds'){
       const result=body.querySelector('.bp-seed-result');
       result.hidden=!e.target.validity.valid;
       if(!result.hidden)result.innerHTML=seedPreview(s.data,Number(e.target.value));
     }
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
 return Object.freeze({open,active,openCalendar,inlineFoods,updateInlineFoods,toggleFood});
})();
