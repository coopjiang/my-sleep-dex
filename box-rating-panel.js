// Same-species comparisons for a single open Box detail. The panel is
// read-only, and replacing a helper invalidates the previous view.
window.BoxRatingPanel=(()=>{
  'use strict';
  const metrics={
    regular:'Total Strength (Regular)',favorite:'Total Strength (Favorite)',berry:'Berry Strength',berryCount:'Berry Count',
    skill:'Main Skill Triggers',food:'Ingredient Count',ingA:'Ingredient A',ingB:'Ingredient B'
  };
  const words={
    'Rating':'个体评分','pp':'百分点',
    'Compare by':'评分指标','PR by level':'各等级 PR','Now':'当前','Fully Evolved':'最终形态',
    'Total Strength (Regular)':'总能量（一般树果）','Total Strength (Favorite)':'总能量（喜欢的树果）','Berry Strength':'树果能量',
    'Berry Count':'树果数量','Main Skill Triggers':'主技能发动次数','Ingredient Count':'食材总数',
    'Ingredient A':'食材 A','Ingredient B':'食材 B','Daily output':'每日产出','Daily peak':'每日巅峰',
    'Rank / pool':'同种排名 / 配置数','Peak build':'最强配置','No active Sub Skills':'暂无生效副技能',
    'Rating…':'评分中…','Rating unavailable.':'暂时无法评分。',
    'Missing build data for this level. Check the ingredient and Sub Skill slots.':'此等级的配置资料不足，请检查食材和副技能槽。',
    'Ingredient B unlocks at Lv. 30.':'食材 B 尚未解锁，需达到 Lv. 30。',
    'No comparable output for this metric at this level.':'此等级下，该指标暂无可比较的产出。',
    'No branch selected. Keeping the Box form.':'未指定进化分支，保留原形态。',
    'Using recorded slots only.':'仅使用已记录的槽位。','Missing nature treated as neutral.':'未填性格，按中性处理。',
    'Evolution history inferred.':'进化次数按现有资料推定。','Evolution excludes the Good-Night Ribbon.':'进化后未计睡饱饱奖章。',
    'Below all reference builds.':'低于全部参考配置。','Natural Main Skill':'自然主技能等级','Fully Upgraded':'完全强化',
    'Best for the Box sort':'按 Box 排序指标选出的技能'
  };
  for(const [en,zh] of Object.entries(words))if(!Object.hasOwn(uiText,en))uiText[en]=zh;
  const owners=new WeakMap();
  let current,serial=0;
  const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const fmt=(n,digits=0)=>n.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
  const sprite=(kind,id,size=20)=>`<img src="img/${kind}/${id}.webp" width="${size}" height="${size}" alt="">`;
  const zh=()=>typeof lang!=='undefined'&&lang==='zh';
  const foodName=id=>esc(zh()&&window.DexPickers?.foodLabel?.(id,'zh')||YIELDS[id-1]?.name);
  const isFood=k=>['food','ingA','ingB'].includes(k)||k.startsWith('food-');
  const targetFood=(key,run)=>key.startsWith('food-')?Number(key.slice(5)):
    key==='ingA'?run?.foodA:key==='ingB'?run?.foodB:null;
  function choicesFor(key){
    // Keep the selected food or skill effect available after a round trip
    // through the eight standard ratings in this detail.
    if(typeof key!=='string')return metrics;
    const foodId=targetFood(key);
    if(foodId&&key==='food-'+foodId&&YIELDS[foodId-1]?.id===foodId)
      return {...metrics,[key]:YIELDS[foodId-1].name};
    if(!/^fx-[a-z]+$/.test(key))return metrics;
    const effect=window.DexPickers?.outputs?.[key.slice(3)];
    const name='Main Skill · '+(effect?.[0]??key.slice(3));
    uiText[name]='主技能 · '+(effect?.[1]??key.slice(3));
    return {...metrics,[key]:name};
  }
  const levels=()=>['now',...BoxRanks.levels.map(String)];
  const helper=i=>window.BoxStore?.live?.pokemon?.[i];
  const panelSelector='dialog[open] #modal [data-box-rating]';

  const subIds=new Map(Object.entries(BOX_ART.subSkill).map(([id,name])=>[name,Number(id)]));
  const foodIds=new Map(YIELDS.map(item=>[item.name,item.id]));
  function slots(names,ids,count){
    if(!Array.isArray(names)||names.length<count)return;
    const mapped=names.slice(0,count).map(name=>ids.get(name));
    if(mapped.every(Boolean))return mapped;
  }
  const validCount=n=>Number.isFinite(n)?n>0:typeof n==='string'&&/^\d[\d,\.\s]*[KMB]?$/i.test(n.trim());
  const countText=n=>Number.isFinite(n)?fmt(n):n?esc(n):'—';
  function lookup(p,state,level){
    // Project each level separately so locked Sub Skills never contribute.
    // Keep ownership on the live helper and bypass its recorded scores.
    const build=state.projected?state.projected(p,level):p;
    const run=BoxRanks.select(build,level,state.final,state.output,state.mew,state.keepRibbon);
    if(!run)return {run,pending:false};
    const {metric,final}=state;
    if(state.projected||state.modelOnly){
      if(!BoxRanks.poolKey(run,metric))return {run,pending:false};
      const stats=BoxPercentiles.get(run);
      return {run,pending:stats===undefined,failed:stats===null,score:BoxRanks.percentile(run,metric,stats)};
    }
    const shared=typeof window.BoxUI?.ratingScore==='function';
    // Unsupported effects and individual foods must never inherit a different PR.
    if(!shared&&!Object.hasOwn(metrics,metric))return {run,pending:false};
    const rating=shared?BoxUI.ratingScore(p,run,metric,final,level):null;
    const saved=shared?rating?.saved:window.BoxUI?.savedScore?.(p,run,metric,final,level);
    const subs=slots(saved?.bestSkills,subIds,run.activeSubSkills);
    const foods=slots(saved?.bestFoods,foodIds,run.activeFoodSlots);
    const complete=saved&&Number.isFinite(saved.pr)&&Number.isFinite(saved.value)&&Number.isFinite(saved.peak)&&
      validCount(saved.rank)&&validCount(saved.pool)&&saved.bestNature&&subs&&foods&&saved.bestSkillLevel;
    const result=shared||complete?null:BoxPercentiles.get(run);
    const fallback=shared?rating?.score:result?.[metric];
    const pending=shared?!!rating?.pending:result===undefined;
    const failed=shared?!!rating?.failed:!complete&&result===null;
    if(!saved)return {run,pending,failed,score:fallback};
    // Preserve the matched row's formatted counts and supplement only missing fields.
    const best={
      nature:saved.bestNature||fallback?.best?.nature,
      subs:subs??fallback?.best?.subs,
      foods:foods??fallback?.best?.foods,
      skillLevel:saved.bestSkillLevel||fallback?.best?.skillLevel
    };
    const pr=Number.isFinite(saved.pr)?saved.pr:fallback?.pr;
    const score=Number.isFinite(pr)?{
      pr,value:Number.isFinite(saved.value)?saved.value:fallback?.value??run[state.metric],
      peak:Number.isFinite(saved.peak)?saved.peak:fallback?.peak,
      rank:validCount(saved.rank)?saved.rank:fallback?.rank,
      pool:validCount(saved.pool)?saved.pool:fallback?.pool,
      best:best.nature&&best.subs&&best.foods&&best.skillLevel?best:null
    }:null;
    return {run,pending,failed,score,skillLevel:saved.skillLevel};
  }

  function metricControl(state,run){
    const foodId=targetFood(state.metric,run);
    const key=state.metric.startsWith('fx-')?state.metric.slice(3):'';
    const effect=window.DexPickers?.outputs?.[key]?DexPickers.iconFor?.(key,19):null;
    const art=foodId?sprite('food',foodId):effect||Visual.item(isFood(state.metric)?'ingredient':
      state.metric==='skill'?'skillproc':state.metric==='regular'?'strength':'berry',19);
    const form=state.canEvolve?`<button type="button" data-brp-form aria-pressed="${state.final}">${icon('check',15)}<span>Fully Evolved</span></button>`:'';
    return `<div class="brp-controls"><label>${art}<select data-brp-metric aria-label="Compare by">
      ${Object.entries(state.choices).map(([k,label])=>`<option value="${k}"${state.metric===k?' selected':''}>${k.startsWith('food-')?foodName(targetFood(k)):esc(label)}</option>`).join('')}
      </select>${icon('down',15)}</label>${form}</div>`;
  }

  function flags(p,state,run){
    const notes=[];
    if(!state.route)notes.push('No branch selected. Keeping the Box form.');
    if(Production.specialty(p.id)==='All')notes.push('Using recorded slots only.');
    if(run?.neutral)notes.push('Missing nature treated as neutral.');
    if(run?.omitRibbon)notes.push('Evolution excludes the Good-Night Ribbon.');
    if(run?.assumedEvolution)notes.push('Evolution history inferred.');
    return notes.length?`<div class="brp-notes">${notes.map(n=>`<span>${n}</span>`).join(' ')}</div>`:'';
  }

  function conditions(state,{run,skillLevel}){
    if(!run)return '';
    const meal=isFood(state.metric),effect=run.effectSkill;
    const skill=Number.isInteger(skillLevel)&&skillLevel>0?skillLevel:meal?run.naturalSkillLevel:run.skillLevel;
    const natural=meal&&skill===run.naturalSkillLevel,max=!meal&&skill===run.skillLevel;
    const actual=Math.min(skill,run.effectSkillLevel);
    const variant=run.id==='151';
    const target=targetFood(state.metric,run);
    return `<div class="brp-condition">
      ${target?`<b>${sprite('food',target,17)}${foodName(target)}</b>`:''}
      ${variant?`<span>${zh()?'十项全能':'Versatile'} Lv. ${skill} →</span>`:''}
      ${Visual.skill(effect,17)}<span>${esc(zh()&&window.DexPickers?.skillAlias?.(String(effect))||Production.skills[effect])}</span>
      <span>${natural?'<span>Natural Main Skill</span>':max?'MAX':''} Lv. ${actual}${max?'':' / '+run.effectSkillLevel}</span>
      ${variant&&state.mew==='best'?'<small>Best for the Box sort</small>':''}
    </div>`;
  }

  function bestBuild(best,open){
    if(!Array.isArray(best?.subs)||!Array.isArray(best?.foods))return '';
    const subs=best.subs.map(id=>{
      const tone=id<=5||id===8?'gold':[6,9,11,12,14].includes(id)?'silver':'blue';
      return `<span class="brp-${tone}">${sprite('subSkill',id,18)}${esc(zh()&&window.BoxNames?.sub(id)||BOX_ART.subSkill[id])}</span>`;
    }).join('');
    const foods=best.foods.map(id=>`<span>${sprite('food',id)}${foodName(id)}</span>`).join('');
    return `<details class="brp-best"${open?' open':''}><summary>
      <span>Peak build</span><b>${esc(zh()&&window.BoxNames?.nature(best.nature)||best.nature)}</b><span>${Visual.item('skillproc',15)} Lv. ${esc(best.skillLevel)}</span>${icon('down',15)}
      </summary><div class="brp-subs">${subs||'<small>No active Sub Skills</small>'}</div>
      <div class="brp-foods">${foods}</div></details>`;
  }

  function resultHTML(state,item,open){
    const {run,pending,failed,score}=item;
    if(!Number.isFinite(score?.pr)){
      const note=pending?'Rating…':!run?'Missing build data for this level. Check the ingredient and Sub Skill slots.':
        failed?'Rating unavailable.':
        state.metric==='ingB'&&run.level<30?'Ingredient B unlocks at Lv. 30.':
        'No comparable output for this metric at this level.';
      const unknown=!pending&&!Object.hasOwn(metrics,state.metric);
      return `<div class="brp-status">${unknown?'<b>PR —</b> ':''}<span>${note}</span></div>`;
    }
    const digits=state.metric==='skill'?3:2;
    const pp=state.metric==='fx-tasty'||state.metric==='fx-zone';
    const amount=n=>Number.isFinite(n)?fmt(n,digits)+(pp?' <span>pp</span>':''):'—';
    return `<div class="brp-summary">
      ${RatingView.donut(score.pr,55)}
      <div><span>Daily output</span><strong>${amount(score.value)}</strong></div>
      <div><span>Daily peak</span><strong>${amount(score.peak)}</strong></div>
      <div class="brp-rank"><span>Rank / pool</span><b>${score.rank?'#':''}${countText(score.rank)} / ${countText(score.pool)}</b></div>
      ${Number.isFinite(score.rank)&&Number.isFinite(score.pool)&&score.rank>score.pool?'<small>Below all reference builds.</small>':''}
    </div>${bestBuild(score.best,open)}`;
  }

  const badge=item=>item.score?.pr??(item.pending?'…':'—');
  function body(p,state){
    // Queue the selected level first. Identical runs share BoxPercentiles' cache.
    const item=lookup(p,state,state.level),{run}=item;
    const id=run?.id||(state.final&&state.route?state.route:p.id);
    const recorded=p.levelUnknown?'—':p.level;
    const lv=state.level==='now'?recorded:state.level;
    const tabs=levels().map(level=>{
      const entry=level===state.level?item:lookup(p,state,level);
      return `<button type="button" data-brp-level="${level}" aria-pressed="${level===state.level}"${entry.pending?' data-brp-pending':''}>
        <span>${level==='now'?'Now':'Lv. '+level}</span>${level==='now'?'<small>Lv. '+recorded+'</small>':''}<b>${badge(entry)}</b></button>`;
    });
    return `<div class="brp-heading"><h3>Rating</h3>${sprite('dex',id,28)}<b>${esc(zh()&&window.BoxNames?.mon(id)||monName(id))} · Lv. ${lv}</b></div>
      ${state.projected?'<div class="brp-mode">Fully Upgraded</div>':''}
      ${metricControl(state,run)}
      <div class="brp-levels" role="group" aria-label="PR by level">${tabs.join('')}</div>
      ${conditions(state,item)}
      <div class="brp-result" aria-live="polite" aria-busy="${item.pending}">${resultHTML(state,item,state.expanded)}</div>
      ${flags(p,state,run)}`;
  }

  function html(index,options={}){
    const p=helper(index);
    if(!p||!window.BoxRanks||(!window.BoxPercentiles&&!window.BoxUI?.ratingScore))return '';
    const route=RatingPlan.finalId(p);
    const canEvolve=!!route&&route!==String(p.id);
    const choices=choicesFor(options.metric??options.output);
    const metric=Object.hasOwn(choices,options.metric)?options.metric:
      Object.hasOwn(choices,options.output)?options.output:'regular';
    current={token:String(++serial),index,route,canEvolve,metric,choices,output:options.output||metric,expanded:true,
      projected:typeof options.projected==='function'?options.projected:null,modelOnly:!!options.modelOnly,
      level:levels().includes(String(options.level))?String(options.level):'now',
      final:!!options.final,mew:options.mew||'saved',keepRibbon:!!options.keepRibbon};
    owners.set(p,current.token);
    return `<section class="brp" data-box-rating="${current.token}">${body(p,current)}</section>`;
  }

  function livePanel(){
    if(!current)return;
    const panel=document.querySelector(panelSelector);
    if(!panel||panel.dataset.boxRating!==current.token)return;
    const p=helper(current.index);
    if(!p||owners.get(p)!==current.token)return;
    return {panel,p,state:current};
  }

  function interact(control){
    const view=livePanel();
    if(!view||!view.panel.contains(control))return;
    const {panel,p,state}=view;
    let focus;
    if(control.hasAttribute('data-brp-form')){
      state.final=state.canEvolve&&!state.final;
      focus='[data-brp-form]';
    }else if(control.hasAttribute('data-brp-level')){
      const level=control.dataset.brpLevel;
      if(!levels().includes(level))return;
      state.level=level;
      focus=`[data-brp-level="${level}"]`;
    }else{
      if(!Object.hasOwn(state.choices,control.value))return;
      state.metric=control.value;
      focus='[data-brp-metric]';
    }
    const host=panel.closest('dialog'),top=host.scrollTop;
    state.expanded=panel.querySelector('.brp-best')?.open??state.expanded;
    panel.innerHTML=body(p,state);
    localize();
    host.scrollTop=top;
    panel.querySelector(focus)?.focus({preventScroll:true});
  }

  document.addEventListener('click',e=>{
    const control=e.target.closest('button[data-brp-level],button[data-brp-form]');
    if(control)interact(control);
  });
  document.addEventListener('change',e=>{
    if(e.target.matches('select[data-brp-metric]'))interact(e.target);
  });

  // An unrelated worker batch must not replace an open select, move focus,
  // expand a collapsed build, or write back to a previously viewed helper.
  window.BoxPercentiles?.subscribe(()=>{
    const view=livePanel();
    if(!view)return;
    const {panel,p,state}=view;
    for(const button of panel.querySelectorAll('[data-brp-pending]')){
      const level=button.dataset.brpLevel;
      const item=lookup(p,state,level);
      if(item.pending)continue;
      button.removeAttribute('data-brp-pending');
      button.querySelector('b').textContent=badge(item);
      if(level===state.level){
        const target=panel.querySelector('.brp-result');
        const host=panel.closest('dialog'),top=host.scrollTop;
        state.expanded=panel.querySelector('.brp-best')?.open??state.expanded;
        target.innerHTML=resultHTML(state,item,state.expanded);
        target.setAttribute('aria-busy','false');
        localize();
        host.scrollTop=top;
      }
    }
  });
  function rebind(previous,next){
    if(current&&owners.get(previous)===current.token)owners.set(next,current.token);
  }
  return Object.freeze({html,rebind});
})();
