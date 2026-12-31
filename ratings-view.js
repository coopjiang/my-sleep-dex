// Saved RaenonX observations. Never replace an unrated level with a nearby one.
window.RatingView=(()=>{
 'use strict';
 const metrics={total:'Total Strength',berry:'Berry Strength',skill:'Expected skill count',ingA:'Ingredient Count A',ingB:'Ingredient Count B',ingC:'Ingredient Count C'};
 const shortName={total:'Strength',berry:'Berry Strength',skill:'Main Skill Triggers',ingA:'Ingredient A',ingB:'Ingredient B',ingC:'Ingredient C'};
 const symbols={total:'strength',berry:'berry',skill:'skillproc'};
 const ingredientSlots={ingA:0,ingB:1,ingC:2};
 const outputName=m=>m==='skill'?'Main Skill Triggers':m in ingredientSlots?'Ingredient Count':'Strength';
 const unlocks=[10,25,50,70,80];
 const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:6});
 const triggers=new Intl.NumberFormat('en-US',{minimumFractionDigits:3,maximumFractionDigits:6});
 const pct=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
 const valid=Number.isFinite;
 const fmt=(value,metric)=>valid(value)?(metric==='skill'?triggers:number).format(value):'—';
 const delta=(value,metric)=>Math.abs(value)<.0005?fmt(0,metric):(value>0?'+':'')+fmt(value,metric);
 const share=row=>valid(row?.value)&&row.peak>0?pct.format(100*row.value/row.peak)+'%':'—';
 const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const validPR=pr=>valid(pr)&&pr>=0&&pr<=100;
 // A recorded 0 counts. Empty percentiles must not become zero in comparisons.
 // Standalone Pokébox output is handled separately by boxValue().
 function rows(record){
   const saved=[];
   for(const row of record?.runs||[]){
     if(!Number.isInteger(row?.level)||row.level<=0||!validPR(row.pr))continue;
     saved.push(row.alt&&!validPR(row.alt.pr)?{...row,alt:undefined}:row);
   }
   return saved;
 }
 const levelOf=(record,{level})=>Number(!level||level==='now'?record.level:level);
 const mode=options=>options.metric||'total';
 function run(record,options={}){
   return rows(record).find(row=>row.metric===mode(options)&&row.fav===!!options.fav&&row.level===levelOf(record,options));
 }
 // A Pokébox output can be measured without a corresponding percentile.
 function boxValue(record,options={}){
   const m=record?.boxNow;
   if(!m||levelOf(record,options)!==m.level||record.level!==m.level)return;
   if(mode(options)==='total')return options.fav?m.on:m.off;
   if(mode(options)==='berry')return options.fav?m.berryOn:m.berryOff;
 }

 function donut(pr,size=60){
   const known=validPR(pr);
   const tone=!known?'na':pr>=98?'gold':pr>=90?'teal':pr>=80?'blue':pr>=50?'plum':'coral';
   const label=known?fmt(pr):'—';
   const diameter=valid(size)&&size>0?size:60;
   return `<span class="rv-donut rv-${tone}" style="--rv-size:${diameter}px;--rv-arc:${known?pr:0}%" role="img" aria-label="PR ${label}">
     <span class="rv-center"><span class="rv-score" style="--digits:${label.length}">${label}</span><span class="rv-unit">PR</span></span>
   </span>`;
 }
 const sprite=(kind,id,label='',cl='',size=21)=>`<img class="${cl}" src="img/${kind}/${id}.${kind==='decor'?'png':'webp'}" width="${size}" height="${size}" title="${esc(label)}" alt="${esc(label)}">`;
 const artKey=(kind,label)=>Object.keys(BOX_ART[kind]).find(key=>key===String(label)||BOX_ART[kind][key]===label);
 const food=item=>window.YIELDS?.find(row=>row.name===item||row.id===item);
 function targetFood(record,metric){
   const index=ingredientSlots[metric];
   if(index!=null)return food(record.foods?.[index]??record.ingredients?.[index]);
 }
 function symbol(record,metric){
   const f=targetFood(record,metric);
   return f?sprite('food',f.id,f.name,'',20):sprite('decor',symbols[metric]||'ingredient',metrics[metric],'',17);
 }
 function star(fav){
   return `<svg class="rv-star" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="${fav?'currentColor':'none'}"><path d="m12 2 3 6.5L22 10l-5 5 1 7-6-3.5L6 22l1-7-5-5 7-1.5Z"/></svg>`;
 }
 const favorite=fav=>fav?'Favorite Berry':'Regular Berry';
 // Keep the full archive accessible to run() and boxValue(). Only Total Strength needs a pair in the UI.
 const conditions=metric=>metric==='total'?[false,true]:[false];
 const conditionName=(metric,fav)=>metric==='total'?favorite(fav):shortName[metric];
 const displayOptions=options=>({...options,fav:mode(options)==='total'&&!!options.fav});
 const attrs=(key,value,selected)=>`type="button" data-rv="${key}" data-choice="${value}" aria-pressed="${selected}"`;
 function card(record,options={}){
   if(!record)return '';
   options=displayOptions(options);
   const entry=run(record,options),fav=!!options.fav,metric=mode(options);
   const value=entry?.value??boxValue(record,options);
   const label=metric==='total'?favorite(fav):metrics[metric];
   return `<span class="rv-mini" title="${label} · Lv. ${levelOf(record,options)}">
      ${donut(entry?.pr,43)}
      <span class="rv-mini-data"><span>${metric==='total'?star(fav):''}${shortName[metric]}</span>
      <span>${valid(value)?symbol(record,metric)+`<b>${fmt(value,metric)}</b>`:'<span>Not rated</span>'}</span></span>
   </span>`;
 }
 function singleResult(record,metric,row,measured){
   const value=row?.value??measured;
   const label=targetFood(record,metric)?.name||metrics[metric];
   return `<div class="rv-single">
     ${donut(row?.pr,55)}
     <span class="rv-target">${symbol(record,metric)}<span>${esc(label)}</span></span>
     ${valid(value)?`<strong>${fmt(value,metric)}</strong>`:'<span class="rv-none">Not rated</span>'}
   </div>`;
 }
 function scenario(row,fav,selected,measured){
   const value=row?.value??measured;
   return `<button ${attrs('fav',+fav,fav===selected)} class="rv-scenario" ${!row?'disabled':''} data-measured="${valid(value)}">
     ${donut(row?.pr,60)}
     <span class="rv-scores"><span class="rv-fav">${star(fav)}<span>${favorite(fav)}</span></span>
       ${valid(value)?`<strong>${fmt(value,row?.metric)}</strong>`:'<span class="rv-none">Not rated</span>'}
     </span>
   </button>`;
 }
 function subSkill(name,withLabel=false){
   const id=artKey('subSkill',name);
   if(!id)return `<span>${esc(name)}</span>`;
   const n=Number(id),label=BOX_ART.subSkill[id];
   const color=n<=5||n===8?'gold':[6,9,11,12,14].includes(n)?'silver':'blue';
   return `<span>${sprite('subSkill',id,label,color)}${withLabel?esc(label):''}</span>`;
 }
 function build(record,entry,peak){
   const level=entry.level;
   const active=unlocks.filter(l=>l<=level).length;
   const nature=peak?entry.bestNature:entry.verifiedNature||entry.nature||record.nature;
   const mint=!peak&&(entry.verifiedMint??record.mint);
   const skills=(peak?entry.bestSkills:entry.subSkills||record.subSkills)?.slice(0,active)||[];
   const foods=(peak?entry.bestFoods:entry.foods||record.foods||record.ingredients)||[];
   const skillLevel=peak?entry.bestSkillLevel:entry.skillLevel??record.skillLevel;
   const id=artKey('mainSkill',record.mainSkill);
   const mainName=BOX_ART.mainSkill[id]||window.Production?.skills?.[record.mainSkill]||'Main Skill';
   const main=id?sprite('mainSkill',id,mainName,'main'):sprite('decor','skillproc',mainName);
   const names=foods.map(item=>food(item)?.name||item);
   const foodArt=foods.map((item,i)=>{
     const f=food(item);
     return `<span class="${[1,30,60][i]>level?'rv-locked':''}">${f?sprite('food',f.id,f.name,'',24):esc(item)}</span>`;
   }).join('');
   const value=peak?entry.peak:entry.value;
   if(peak&&!skills.length&&!foods.length&&skillLevel==null&&!nature){
     return value>0?`<div class="rv-peak-only"><span>Species peak</span><b>${fmt(value,entry.metric)}</b></div>`:'';
   }
   return `<details class="rv-build" data-section="${peak?'best':'own'}">
     <summary>
       <span class="rv-build-title">${peak?'<svg class="rv-crown" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="#ffc34e" stroke="#b47a18" stroke-width="1.7" stroke-linejoin="round"><path d="M3 7l5 4 4-7 4 7 5-4-2 10H5zM5 20h14"/></svg>':''}<span>${peak?'Species peak':'Your build'}</span>
         ${nature?`<span class="rv-nature">${esc(nature)}</span>`:''}
         ${mint?'<span class="rv-nature">Neutralizing Mint</span>':''}
         <b>${fmt(value,entry.metric)}</b></span>
       <span class="rv-build-art">
         ${foodArt?`<span class="rv-foods">${foodArt}</span>`:''}
         ${skillLevel!=null?`<span class="rv-main">${main} ${esc(skillLevel)}</span>`:''}
         ${skills.length?`<span class="rv-skills">${skills.map(name=>subSkill(name)).join('')}</span>`:''}
         ${!nature&&!skills.length&&!foods.length&&skillLevel==null?'<small>Build unavailable</small>':''}
       </span>
     </summary>
     <div class="rv-build-text">
       ${skillLevel!=null?`<span>${esc(mainName)} · Lv. ${esc(skillLevel)}</span>`:''}
       ${names.length?`<span>${names.map(esc).join(' · ')}</span>`:''}
       ${skills.map(name=>subSkill(name,true)).join('')}
     </div>
   </details>`;
 }
 function change(before,after,metric){
   const diff=valid(before)&&valid(after)?after-before:null;
   return `<b class="${diff>0?'rv-up':diff<0?'rv-down':''}">${valid(diff)?delta(diff,metric):'—'}</b>`;
 }
 function swapPreview(pair,fav){
   const selected=pair[+fav],alt=selected?.alt;
   if(!alt)return '';
   const slot=unlocks[alt.slot],unit=outputName(selected.metric);
   const sameSwap=pair.filter(row=>row?.alt&&row.alt.from===alt.from&&row.alt.to===alt.to&&row.alt.slot===alt.slot);
   const score=(label,row)=>`<div><span>${label}</span><b>${fmt(row.pr)}</b><b>${fmt(row.value,selected.metric)}</b></div>`;
   return `<details data-section="swap">
    <summary><span>Sub Skill preview</span><span class="rv-glyphs">${subSkill(alt.from)} → ${subSkill(alt.to)}</span></summary>
    <div class="rv-swap">
     <div class="rv-swap-skills">${slot?`Lv. ${slot}`:''} ${subSkill(alt.from,true)} → ${subSkill(alt.to,true)}</div>
     <div class="rv-swap-table">
       <div class="rv-swap-head"><span>${conditionName(selected.metric,fav)}</span><span>PR</span><span>${unit}</span></div>
       ${score('Your build',selected)}${score('With swap',alt)}
       <div class="rv-swap-head"><span>Swap effect</span><span>Δ PR</span><span>Δ ${unit}</span></div>
       ${sameSwap.map(row=>`<div><span>${conditionName(row.metric,row.fav)}</span>${change(row.pr,row.alt.pr)}${change(row.value,row.alt.value,row.metric)}</div>`).join('')}
     </div>
     <small>Preview only. Your Pokémon Box stays unchanged.</small>
    </div>
   </details>`;
 }
 function levelsTable(record,options){
   const runs=rows(record).filter(row=>row.metric===mode(options)&&row.fav===!!options.fav).sort((a,b)=>a.level-b.level);
   if(!runs.length)return '';
   const peaks=runs.some(row=>row.peak>0);
   return `<details data-section="levels">
     <summary><span>Level comparison</span><span>${conditionName(mode(options),options.fav)}</span></summary>
     <div class="rv-columns"><span>Lv.</span><span>PR</span><span>Your build</span>${peaks?'<span>Peak</span><span>% of peak</span>':''}</div>
     ${runs.map(row=>`<button ${attrs('level',row.level,row.level===levelOf(record,options))} class="rv-columns">
       <b>${row.level}${!record.final&&!record.maxSkillLevel&&row.level===record.level?' <span class="rv-now" title="Current level">●</span>':''}</b>
       <b>${fmt(row.pr)}</b><span>${fmt(row.value,row.metric)}</span>
       ${peaks?`<span>${fmt(row.peak,row.metric)}</span><span ${row.peak>0?`class="rv-reach" style="--rv-reach:${share(row)}"`:''}>${share(row)}</span>`:''}
     </button>`).join('')}
   </details>`;
 }
 // Only the loaded archive can describe the original comparison settings.
 const detailLabels=new Set();
 function translated(en,zh){
   if(en&&!Object.hasOwn(uiText,en)){detailLabels.add(en);uiText[en]=zh}
   return esc(en);
 }
 function settingsText(s,compact=false){
   if(!s)return '';
   const on=v=>v?'ON':'OFF';
   const line=(en,zh)=>translated(en.filter(Boolean).join(' · '),zh.filter(Boolean).join(' · '));
   const map=line([s.map,s.area===null?'No Area Bonus':s.area,s.event&&'Event Bonus '+s.event,
     s.camp!=null&&'Good Camp Ticket '+on(s.camp),!compact&&s.cooking&&'Cooking Mode '+s.cooking],
     [s.map,s.area===null?'无营地奖励':s.area,s.event&&'活动加成 '+s.event,s.camp!=null&&'好露营券 '+on(s.camp),
      !compact&&s.cooking&&'料理模式 '+s.cooking]);
   if(compact)return map?'<small>'+map+'</small>':'';
   const pool=line([s.pool,s.lockedGold!=null&&'Locked Gold Sub Skill Count '+s.lockedGold,
     s.fullySeeded!=null&&'Fully Seeded '+on(s.fullySeeded),s.upgradeSelf!=null&&'Fully Upgrade Self '+on(s.upgradeSelf)],
     [s.pool,s.lockedGold!=null&&'锁定金色副技能数 '+s.lockedGold,s.fullySeeded!=null&&'种子全满 '+on(s.fullySeeded),
      s.upgradeSelf!=null&&'自身完全升级 '+on(s.upgradeSelf)]);
   const sleep=Array.isArray(s.sleep)&&s.sleep.join('–');
   const options=line([s.additionalHelpingBonus!=null&&'Helping Bonus Stacks '+s.additionalHelpingBonus,
     s.inventory&&'Inventory '+s.inventory,s.collectionSeconds!=null&&'Collection '+s.collectionSeconds+'s',
     s.energy,s.pityProc&&'Includes Pity Proc',sleep],
     [s.additionalHelpingBonus!=null&&'帮忙奖励层数 '+s.additionalHelpingBonus,s.inventory&&'持有量 '+s.inventory,
      s.collectionSeconds!=null&&'收取间隔 '+s.collectionSeconds+' 秒',s.energy,s.pityProc&&'含技能保底',sleep]);
   return [pool,map,options].filter(Boolean).map(line=>'<p>'+line+'</p>').join('');
 }
 function notes(record,options,pair){
   const [regular,favoriteRun]=pair,selected=pair[+options.fav];
   const metric=mode(options),shown=levelOf(record,options);
   const now=conditions(metric).map(fav=>boxValue(record,{...options,level:'now',fav}));
   const hasBox=now.every(valid);
   return `<details data-section="notes">
      <summary><span>Rating details</span><span>${selected?.peak>0?`${share(selected)} <span>of peak</span>`:''}</span></summary>
      <div class="rv-notes">
       ${selected?.rank!=null?`<div><span>Rank</span><b>${esc(selected.rank)} / ${esc(selected.pool)}</b></div>`:''}
       ${selected?.unit?`<div><span>Output unit</span><b>${esc(selected.unit)}</b></div>`:''}
       ${selected?.measuredAt?`<div><span>Rating date</span><b>${esc(selected.measuredAt.slice(0,10))}</b></div>`:''}
       ${regular&&favoriteRun?`<div><span>Favorite Berry effect</span><b>PR ${delta(favoriteRun.pr-regular.pr)} · ${outputName(metric)} ${delta(favoriteRun.value-regular.value,metric)}</b></div>`:''}
       ${hasBox&&shown!==record.level?`<div><b>Pokébox · Lv. ${record.level}</b><span>PR —</span></div>
         ${now.map((v,i)=>`<div><span>${conditionName(metric,i)}</span><b>${fmt(v,metric)}</b></div>`).join('')}`:''}
       ${settingsText(record.ratingSettings,true)}
       ${selected?.peak>0?`<small>Species peak is one of the strongest builds for this metric and level. Its ingredients and Main Skill level can differ from yours.</small>
       <small>PR ranks this Pokémon within its species. % of peak compares its output with the best at this level.</small>`:''}
      </div>
   </details>`;
 }
 function profilePicker(record,{profiles,berryMode,finalMode,missingMode}){
   if(!profiles)return '';
   const entries=Object.entries(profiles);
   if(!entries.length)return '';
   const field=finalMode?'finalMode':'berryMode',active=finalMode||berryMode;
   const label=r=>{
     if(!r.final)return `${esc(r.name)} · Main Skill ${r.maxSkillLevel?'MAX '+r.maxSkillLevel:'Lv. '+r.skillLevel}`;
     const text=r.name+' · Final · '+(r.maxSkillLevel?'Main Skill MAX '+r.maxSkillLevel:'Natural skill level');
     return translated(text,r.name+' · 最终形态 · '+(r.maxSkillLevel?'主技能满级 '+r.maxSkillLevel:'主技能自然等级'));
   };
   const art=!record||typeof Visual==='undefined'?'':Visual.full(record.id,record.shiny,'rv-form',false,34);
   if(record&&entries.length===1)return record.maxSkillLevel||record.final?`<div class="rv-top rv-profile">${art}<span>${label(record)}</span></div>`:'';
   return `<label class="rv-top rv-profile">${art}
     <select aria-label="${finalMode?'Skills + Ingredients':'Berries · Main Skill'}" data-rv="${field}">
       ${!record?`<option selected disabled>${esc(missingMode)}</option>`:''}
       ${entries.map(([id,r])=>`<option value="${id}" ${id===active?'selected':''}>${label(r)}</option>`).join('')}
     </select></label>`;
 }
 function panel(record,options){
   if(!record)return profilePicker(record,options)+'<small class="rv-notice">No saved result for this build.</small>';
   const level=levelOf(record,options),metric=mode(options),fav=options.fav;
   const all=rows(record),observations=all.filter(r=>r.metric===metric);
   const choices=Object.keys(metrics).filter(id=>id===metric||all.some(r=>r.metric===id)||valid(boxValue(record,{metric:id,level:'now'})));
   // Keep a selected but unmeasured level visible instead of silently changing it.
   const targets=record.final?[level,50,record.maxSkillLevel?70:60]:record.maxSkillLevel?[50,70]:[level,record.level,50,60,70,...observations.map(r=>r.level)];
   const levels=[...new Set(targets)].filter(valid).sort((a,b)=>a-b);
   const pair=conditions(metric).map(fav=>run(record,{...options,fav}));
   const measured=conditions(metric).map(fav=>boxValue(record,{...options,fav}));
   const available=pair.some(Boolean);
   // A missing favorite result must never silently display the regular peak.
   const selected=pair[+fav];
   const currentLabel=`Lv. ${Number(record.level)} · Now`;
   translated(currentLabel,`Lv. ${Number(record.level)} · 当前`);
   const berryId=metric==='total'&&artKey('berry',record.berry);
   return `${profilePicker(record,options)}<div class="rv-top">
      <label class="rv-metrics">${symbol(record,metric)}<select aria-label="Rating metric" data-rv="metric">
        ${choices.map(id=>`<option value="${id}" ${metric===id?'selected':''}>${metrics[id]}</option>`).join('')}
      </select></label>
      <select aria-label="Rating level" data-rv="level">
        ${levels.map(l=>`<option value="${l}" ${l===level?'selected':''}>${!record.final&&!record.maxSkillLevel&&l===record.level?currentLabel:'Lv. '+l}</option>`).join('')}
      </select>
    </div>
    ${metric==='total'?`<div class="rv-pair">${pair.map((entry,i)=>scenario(entry,!!i,fav,measured[i])).join('')}</div>`:singleResult(record,metric,selected,measured[0])}
    ${available&&!selected?'<small class="rv-notice">Select the rated Berry above to view its results.</small>':''}
    ${!available?`<small class="rv-notice">${measured.some(valid)?'Daily output from Pokébox. No PR at this level.':'No PR at this level. Select a recorded level or metric.'}</small>`:''}
    ${selected?`<div class="rv-builds">
      <div class="rv-caption">${berryId?sprite('berry',berryId,BOX_ART.berry[berryId],'',18):''}<span>${conditionName(metric,fav)}</span> · Lv. ${level}<span>Intra-Species</span></div>
      ${build(record,selected,false)}${build(record,selected,true)}
    </div>`:''}
    ${swapPreview(pair,fav)}
    ${levelsTable(record,options)}
    ${notes(record,options,pair)}`;
 }
 // The fieldbook opens a single detail dialog. Local controls never change Box filters or player data.
 let current;
 function detail(record,options={}){
   if(!rows(record).length&&!record?.boxNow&&!options.missingMode)return '';
   current={record,options:displayOptions(options)};
   return `<section class="rv-detail" aria-label="Species comparison">${panel(record,current.options)}</section>`;
 }
 function preview(control){
   const root=control.closest('.rv-detail');
   if(!root||!current||control.disabled)return;
   const field=control.dataset.rv,choice=control.dataset.choice??control.value;
   if(field==='berryMode'||field==='finalMode'){
     const next=current.options.profiles?.[choice];
     if(!next)return;
     current.record=next;
     if(field==='berryMode'){
       current.options.metric='total';
       if(![50,70].includes(+current.options.level))current.options.level=50;
     }
   }
   current.options[field]=field==='fav'?choice==='1':choice;
   if(field==='metric')current.options.fav=false;
   const modal=control.closest('dialog'),top=modal?.scrollTop;
   const open=[...root.querySelectorAll('details[open]')].map(el=>el.dataset.section);
   root.innerHTML=panel(current.record,current.options);
   if(current.options.renderAdvice&&(field==='finalMode'||field==='level')){
     const advice=modal?.querySelector('.pr-advice');
     if(advice)advice.outerHTML=current.options.renderAdvice(current.options);
   }
   for(const fold of root.querySelectorAll('details'))fold.open=open.includes(fold.dataset.section);
   localize();
   if(modal)modal.scrollTop=top;
   const focus=control.tagName==='SELECT'?`select[data-rv="${field}"]`:`button[data-rv="${field}"][data-choice="${choice}"]`;
   root.querySelector(focus)?.focus({preventScroll:true});
 }
 document.addEventListener('click',e=>{
   const control=e.target.closest('button[data-rv]');
   if(control)preview(control);
 });
 document.addEventListener('change',e=>{if(e.target.matches('select[data-rv]'))preview(e.target)});
 Object.assign(uiText,{
   'Select the rated Berry above to view its results.':'此条件下暂无评分，可切换树果条件查看。',
   'No saved result for this build.':'此配置暂无历史记录。',
   'Daily output from Pokébox. No PR at this level.':'Pokébox 每日产出，此等级暂无 PR。',
   'No PR at this level. Select a recorded level or metric.':'此等级暂无 PR，可切换等级或指标。',
   'Species peak is one of the strongest builds for this metric and level. Its ingredients and Main Skill level can differ from yours.':'同种最高产出显示该等级、该指标下的一组最强配置。食材和主技能等级可能与你的不同。',
   'Rank':'排名','Species comparison':'同种对比','Intra-Species':'同种',
   'Rating metric':'评分指标','Rating details':'评分详情',
   'Output unit':'产出单位','Rating date':'评分日期','Neutralizing Mint':'净白薄荷','Neutral':'中性','Original Box number':'原宝可梦盒编号',
   'times/day':'次/天','ingredients/day':'个/天','strength/day':'能量/天',
   'Your build':'当前配置','Species peak':'同种最高产出','Peak':'巅峰',
   'Regular Berry':'一般树果','Favorite Berry':'喜欢的树果','Favorite Berry effect':'喜欢的树果加成',
   'of peak':'巅峰达成率','% of peak':'达成率','Not rated':'未评分',
   'Level comparison':'各等级对比','Imported Box stats':'导入的宝可梦盒数据',
   'These values retain the original Box settings. Compare builds using the ratings above.':'这里保留导入时的设置，可能含营地奖励或活动加成。对比配置时请使用上方相同条件下的数值。',
   'Sub Skill preview':'模拟更换副技能','With swap':'更换后','Swap effect':'相对当前配置',
   'Preview only. Your Pokémon Box stays unchanged.':'仅供模拟，不会修改 Pokémon Box。',
   'Build unavailable':'未记录配置','Rating level':'评估等级','Current level':'当前等级',
   'PR ranks this Pokémon within its species. % of peak compares its output with the best at this level.':'PR 是同种宝可梦中的百分位。达成率是当前配置的产出除以同等级、同条件下的巅峰产出。'
 });
 function clear(){
   current=undefined;
   for(const key of detailLabels)delete uiText[key];
   detailLabels.clear();
 }
 return Object.freeze({card,detail,run,rows,boxValue,donut,settingsText,clear});
})();
