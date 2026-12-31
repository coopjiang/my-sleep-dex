// Live Box teams. Saved team records remain private and are never inputs.
window.IslandView = (() => {
  'use strict';
  const art = window.COOKING_ART;
  const img = (src,size,alt='') => `<img src="${src}" width="${size}" height="${size}" alt="${alt}" decoding="async">`;
  const maps = name => img(art.islands[name],60);
  const modeArt = ['img/decor/berry.png',art.meals['Fancy Apple Curry'],art.meals['Bean Ham Salad'],art.meals['“Lucky Chant” Apple Pie']];
  Object.assign(uiText, {
    'Greengrass Isle':'萌绿之岛','Cyan Beach':'天青沙滩','Taupe Hollow':'灰褐洞窟',
    'Snowdrop Tundra':'白花雪原','Lapis Lakeside':'宝蓝湖畔','Old Gold Power Plant':'黄金旧发电厂',
    'Amber Canyon':'琥褐溪谷','Greengrass Isle (Expert)':'萌绿之岛EX','Cyan Beach (Expert)':'天青沙滩EX',
    'Curries/Stews':'咖哩、浓汤','Salads':'沙拉','Desserts/Drinks':'点心、饮料',
    'Est. Weekly Strength':'预计每周能量','Current lineup':'当前阵容','Fixed':'固定队伍',
    'Area':'营地','Favorite Berries':'喜欢的树果','Area bonus':'营地奖励','Expert bonus':'EX营地奖励','Pot Capacity':'锅子容量',
    'Positive integer':'正整数',
    'Berries + Main Skills':'树果与主技能','Recipes':'食谱','Cooking':'料理','No complete recipes':'尚无法凑齐食谱',
    'No eligible Pokémon':'没有符合条件的宝可梦','Main Skill MAX':'主技能满级',
    'Daily Energy':'每日活力','Avg. help speed':'平均帮忙速度','Help speed':'帮忙速度',
    'Skills ±':'技能增减','Bedtime':'睡前','8 h 30 min sleep':'睡眠 8 小时 30 分',
    'Net Energy from Main Skills':'主技能带来的活力净变化','Energy at bedtime':'睡前活力',
    'Expert mode effects excluded':'未计EX模式效果',
    'Basic':'普通','Great':'超级','Ultra':'高级','Master':'大师','Done':'完成',
    'Fully Evolved':'最终进化','Fully Upgraded':'完全强化',
    'Total Strength':'总能量','Dish Strength':'料理能量','Est. Weekly Dish Strength':'预计每周料理能量',
    'Optimize for':'优先目标','Form':'形态','Recipe teams':'按料理配队','Dish type':'料理类型',
    'Weekly Dish Strength':'每周料理能量','meals':'份','Sun.':'周日','Different recipes':'不同料理','Most variety':'多种料理配队',
    'Dish level':'料理等级','Base Strength per meal':'每份基础能量','Increase level':'升一级','Decrease level':'降一级',
    'Dish or ingredient':'料理或食材','Sunday only':'仅限周日','Larger pot required':'需扩大锅子容量',
    'Coverage':'覆盖率','Produced / needed':'产出 / 需求','Shortfall':'缺口',
    'Ingredient coverage':'食材覆盖率','Pot required':'每餐锅子容量','Sunday pot':'周日锅子容量',
    'Decrease capacity':'减小锅子容量','Increase capacity':'增大锅子容量','Default':'默认',
    'Recipe preview':'料理试算','Fits on weekdays':'平日可容纳','Sunday only · 3 meals':'仅限周日 · 3 餐',
    'Full week · 21 meals':'全周 · 21 餐','No starting ingredients':'起始食材为 0',
    'Surplus ingredients cannot fill a shortage of another ingredient.':'一种食材的余量不能填补其他食材的缺口。',
    'Sort recipes':'料理排序','Most meals':'可做餐数','Lowest coverage':'覆盖率从低到高',
    'Largest pot first':'所需锅子容量从大到小',
    'No matching recipes':'没有匹配的食谱','Apply':'应用','Cancel':'取消','Fixed Berries':'固定树果'
  });

  for(const row of window.LiveTeams?.recipes.flat()||[])uiText[row.name]=row.zh;
  const defaultPot=87;

  // Projections and weekly berry selections stay local to this view. Read
  // saved cooking inputs on every render, including after a remote update.
  let current=0,mode=0,revision=0;
  let form='box',goal='total',category=1;
  const forms={full:'Fully Evolved',upgraded:'Fully Upgraded'};
  const displayed=new Map();
  function remember(team,key){
    for(const row of team)displayed.set(key+'/'+row.i,{helper:BoxStore.live.pokemon[row.i],row});
  }
  function dishTabs(key,active){
    const recipeOnly=key==='category';
    const caption=label=>!recipeOnly&&lang==='en'?label.replace('/','/<wbr>'):label;
    return `<div class="iv-choices ${recipeOnly?'seg iv-categories':'cx-rail'}" role="group" aria-label="Dish type">${modes.map((label,j)=>
      recipeOnly&&!j?'':action(key,img(modeArt[j],j?36:27)+'<span>'+caption(label)+'</span>',`data-id="${j}" aria-pressed="${active===j}"`)).join('')}</div>`;
  }
  function toggle(key,label,entries,value,rail='iv-rail seg'){
    return `<div class="${rail}" role="group" aria-label="${label}">${Object.entries(entries).map(([id,name])=>
      action(key,key==='form'?'<span>'+name+'</span>':name,`data-id="${id}" aria-pressed="${value===id}"`)).join('')}</div>`;
  }
  const favorites={};
  const settings=()=>BoxStore.live.cooking||{};
  const capacity=()=>settings().pot??defaultPot;
  const projection=()=>({level:BoxUI.comparisonLevel(),form,goal});
  const isLive=()=>!!(window.LiveTeams&&window.BoxRanks&&window.BoxStore?.live?.pokemon?.length);
  const suggestions=()=>isLive()?LiveTeams.suggestions(capacity(),favorites):[];
  const action=(key,body,attr='')=>`<button type="button" data-iv="${key}" ${attr}>${body}</button>`;
  const fruit=(k,n=21)=>img('img/berry/'+k+'.webp',n,BOX_ART.berry[k]);
  const amount=n=>fmt(Math.round(n));
  const area=()=>LiveTeams.areas[current];
  const bonus=()=>settings().bonuses?.[area().key]??0;
  const selected=()=>favorites[area().key]||[];
  function ranking(weekly){
    const thresholds=window.BOX_ENCOUNTERS?.strength[area().key];
    if(!thresholds)return '';
    const i=thresholds.filter(n=>weekly>=n).length-1;
    const tier=Math.min(3,Math.floor(i/5)),name=['Basic','Great','Ultra','Master'][tier];
    return `<span class="iv-live-rank">${img('img/islands/rank-'+name.toLowerCase()+'.png',21)}<span>${name}</span> ${i-tier*5+1}</span>`;
  }
  // The whole sheet is one transaction, including edits made on other islands.
  // Berry arrays are replaced on each toggle and never mutated in place.
  let draft;
  const chosenArea=()=>LiveTeams.areas[draft.current];
  const berries=a=>a.random?draft.favorites[a.key]||[]:a.berries;
  const trio=ids=>`<span class="iv-trio">${Array.from({length:3},(_,i)=>ids[i]?fruit(ids[i],22):
    '<span class="iv-unknown" aria-hidden="true">?</span>').join('')}</span>`;
  function islandTile(a,j){
    return action('choose',`<span class="iv-bonus">+${draft.bonuses[a.key]||0}%</span>
      <span class="iv-tick">${icon('check',14)}</span>${maps(a.artKey)}
      <b>${a.name}</b>${trio(berries(a))}`,`data-id="${j}" aria-pressed="${j===draft.current}"`);
  }
  function numberField(key,label,value){
    const percent=key==='bonus';
    return `<label>
      <span>${label}</span>
      <span class="iv-number">
        ${percent?'<span aria-hidden="true">+</span>':''}
        <input data-iv-set="${key}" type="text" inputmode="numeric" pattern="[0-9]*" required autocomplete="off"
          enterkeyhint="${percent?'next':'done'}" value="${value}" aria-invalid="false" aria-describedby="iv-${key}-error">
        ${percent?'<span>%</span>':''}
      </span>
      <small id="iv-${key}-error" role="alert">${percent?'0–95%':'Positive integer'}</small>
    </label>`;
  }
  function controls(){
    const a=chosenArea(),set=berries(a);
    const fixed=`<div class="iv-choose"><b>Favorite Berries</b><strong>Fixed Berries</strong></div>
      <div class="iv-fixed">${a.berries.map(k=>`<div>${fruit(k,42)}<b>${BOX_ART.berry[k]}</b>
        <span>${img('img/type/'+k+'.webp',16)}${BOX_ART.type[k]}</span></div>`).join('')}</div>`;
    return `<div class="iv-adjustments">
      ${numberField('bonus',a.ex?'Expert bonus':'Area bonus',draft.bonuses[a.key]||0)}
      ${numberField('pot','Pot Capacity',draft.pot)}
    </div>${a.random?`<div class="iv-choose"><b>Favorite Berries</b><strong aria-live="polite">${set.length} / 3</strong></div>
      <div class="iv-fruit-list" role="group" aria-label="Favorite Berries">${Object.entries(BOX_ART.berry).map(([k,name])=>
        action('berry',fruit(k,28)+img('img/type/'+k+'.webp',16),
          `aria-label="${name}" data-id="${k}" aria-pressed="${set.includes(+k)}" ${set.length===3&&!set.includes(+k)?'disabled':''}`)).join('')}</div>`:fixed}`;
  }
  function openPicker(){
    draft={current,pot:capacity(),bonuses:{...settings().bonuses},favorites:{...favorites}};
    show('Area',`<div class="iv-config">
      <div class="iv-picker iv-areas" role="group" aria-label="Area">${LiveTeams.areas.map(islandTile).join('')}</div>
      <div class="iv-edit">${controls()}</div>
      <div class="iv-error" role="alert"></div>
      <div class="iv-actions">${action('cancel','Cancel')}${action('apply','Apply')}</div>
    </div>`);
  }
  const invalidField=()=>dialog.querySelector('.iv-adjustments [aria-invalid="true"]');
  function validSettings(){
    const invalid=invalidField();
    invalid?.focus();
    return !invalid;
  }
  function saveSettings(changes){
    try{
      const saved=BoxStore.saveCooking({...settings(),...changes});
      if(saved&&typeof bookDate==='function')bookDate();
      return true;
    }catch(error){
      const message=dialog.querySelector('.iv-error');
      message.textContent=tr(error.message);
      message.scrollIntoView({block:'nearest'});
      return false;
    }
  }
  const validPot=n=>Number.isSafeInteger(n)&&n>0;
  function editNumber(input){
    if(!draft||state.page!=='teams')return;
    const percent=input.dataset.ivSet==='bonus';
    const raw=input.value.trim(),n=Number(raw);
    const valid=/^[0-9]+$/.test(raw)&&(percent?n<=95:validPot(n));
    input.setAttribute('aria-invalid',String(!valid));
    dialog.querySelector('[data-iv="apply"]').disabled=!!invalidField();
    if(percent){
      dialog.querySelector('.iv-areas [aria-pressed=true] .iv-bonus').textContent=valid?'+'+n+'%':'—';
      if(valid)draft.bonuses[chosenArea().key]=n;
    }else if(valid)draft.pot=n;
  }
  function choose(index){
    if(!draft||index===draft.current||!LiveTeams.areas[index]||!validSettings())return;
    draft.current=index;
    for(const tile of dialog.querySelectorAll('[data-iv="choose"]')){
      tile.setAttribute('aria-pressed',String(+tile.dataset.id===index));
    }
    dialog.querySelector('.iv-edit').innerHTML=controls();
    localize();
  }
  function toggleBerry(id){
    if(!draft||!chosenArea().random||!Object.hasOwn(BOX_ART.berry,id))return;
    const a=chosenArea(),set=berries(a);
    if(set.length>=3&&!set.includes(id))return;
    const next=set.includes(id)?set.filter(n=>n!==id):[...set,id];
    draft.favorites[a.key]=next;
    dialog.querySelector('.iv-choose strong').textContent=next.length+' / 3';
    dialog.querySelector('.iv-areas [aria-pressed=true] .iv-trio').outerHTML=trio(next);
    for(const button of dialog.querySelectorAll('[data-iv="berry"]')){
      const on=next.includes(+button.dataset.id);
      button.setAttribute('aria-pressed',String(on));
      button.disabled=next.length===3&&!on;
    }
  }
  function lineup(team,scene){
    const glyph=(file,color='')=>`<i class="iv-symbol ${color}" style="--symbol:url(img/${file}.webp)"></i>`;
    const members=team.map(({i,id,level,run})=>{
      const p=BoxStore.live.pokemon[i],traits=BoxUI.teamTraits(p,run,form==='upgraded');
      const subs=traits.subs.map(s=>`<span title="${s.title}">${s.id?glyph('subSkill/'+s.id,s.color):'–'}</span>`).join('');
      const nature=traits.effects.map(({stat,kind,mark})=>
        `<span class="iv-effect-${kind}">${stat?glyph('specialty/'+stat):''}${mark}</span>`).join('');
      return `<button type="button" data-iv="helper" data-id="${i}" data-revision="${revision}" aria-haspopup="dialog"
        aria-label="${bookText(monName(id))} · Lv. ${level} · ${traits.label}">
        ${Visual.full(id,p.shiny,'lineup-sprite',true)}<b>Lv. ${level}</b>
        <span class="iv-build" aria-hidden="true">
          <span class="iv-stats">
            <span class="iv-main" title="${traits.main}">${glyph('mainSkill/'+run.effectSkill)}${run.effectSkillLevel}</span>
            <span class="iv-nature" title="${traits.nature}">${nature}</span>
          </span>
          <span class="iv-subs">${subs||'—'}</span>
        </span>
      </button>`;
    });
    return `<div class="iv-crew" role="group" style="--island-scene:url('${art.backgrounds[scene]}')" aria-label="Current lineup">${members.join('')}</div>`;
  }
  function helperRows(team,factor){
    return `<div class="iv-list"><div class="iv-listhead"><span>Pokémon</span><span>Berries + Main Skills</span></div>
      ${team.map(({i,id,run,direct,berry,favorite})=>`<button type="button" data-iv="helper" data-id="${i}" data-revision="${revision}" aria-haspopup="dialog">
        <span class="iv-talent${favorite?' iv-fav':''}">${fruit(berry)}${Visual.skill(run.effectSkill,21)}</span>
        <b>${bookText(monName(id))}</b><strong>${amount(direct*factor)}</strong>${icon('down',15)}</button>`).join('')}</div>`;
  }
  let energyOpen=false;
  function energyPanel(team){
    const values=team.map(row=>row.production?.energy);
    if(!values.length||values.some(e=>!e))return '';
    const average=values.reduce((n,e)=>n+e.multiplier,0)/values.length;
    const speed=value=>value.toFixed(2)+'×';
    return `<details class="iv-fold iv-energy"${energyOpen?' open':''}>
      <summary>${Visual.item('skill-energy',20)}<span>Daily Energy</span><span>Avg. help speed</span><b>${speed(average)}</b>${icon('down',16)}</summary>
      <table>
        <caption><span>8 h 30 min sleep</span> · <span>Main Skill MAX</span></caption>
        <thead><tr><th scope="col">Pokémon</th><th scope="col" aria-label="Net Energy from Main Skills">Skills ±</th>
          <th scope="col" aria-label="Energy at bedtime">Bedtime</th><th scope="col">Help speed</th></tr></thead>
        <tbody>${team.map(({id},i)=>{
          const {net,bedtime,multiplier}=values[i],delta=Math.round(net*10)/10;
          return `<tr><th scope="row">${bookText(monName(id))}</th>
            <td class="${delta>0?'iv-gain':delta<0?'iv-loss':''}">${delta>0?'+':''}${delta}</td>
            <td>${Math.round(bedtime)}</td><td>${speed(multiplier)}</td></tr>`;
        }).join('')}</tbody>
      </table>
    </details>`;
  }
  function levelButton(dish){
    const label=bookText(tr(dish.name)+' · '+tr('Dish level')+' '+dish.level);
    return action('dish-level',img(art.meals[dish.name],44)+'<span>Lv. '+dish.level+'</span>',
      `data-id="${dish.id}" aria-label="${label}" aria-haspopup="dialog" class="iv-plate"`);
  }
  let levelEdit;
  function openLevel(button){
    const dish=LiveTeams.recipes.flat().find(d=>d.id===button.dataset.id);
    if(!dish)return;
    const source=button.closest('.iv-menu')?'.iv-menu':button.closest('.iv-recipes')?'.iv-recipes':'.iv-dishes';
    levelEdit={dish,source,top:button.getBoundingClientRect().top};
    show('Dish level',`<div class="iv-config iv-level-editor">
      <div class="iv-level-body">
        <div class="iv-level-title">${img(art.meals[dish.name],58)}<b>${bookText(dish.name)}</b></div>
        <div class="iv-stepper">
          ${action('decrease','−','aria-label="Decrease level"')}
          <label class="iv-number"><span>Lv.</span>
            <input type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" pattern="[0-9]*"
              aria-label="Dish level" required data-iv-level value="${dish.level}">
            <span>/ ${LiveTeams.maxDishLevel}</span></label>
          ${action('increase',icon('plus',20),'aria-label="Increase level"')}
        </div>
        <div class="iv-meal-strength">${Visual.item('strength',20)}<span>Base Strength per meal</span>
          <output aria-live="polite">${amount(dish.strength)}</output></div>
        <div class="iv-error" role="alert"></div>
      </div>
      <div class="iv-actions">${action('cancel','Cancel')}${action('save-level','Apply')}</div>
    </div>`);
    const input=dialog.querySelector('[data-iv-level]');
    updateLevel(input);
    input.focus();
    input.select();
  }
  function updateLevel(input){
    const raw=input.value.trim(),n=Number(raw),max=LiveTeams.maxDishLevel;
    const valid=/^[0-9]+$/.test(raw)&&n>=1&&n<=max;
    input.setAttribute('aria-invalid',String(!valid));
    dialog.querySelector('[data-iv="decrease"]').disabled=!valid||n===1;
    dialog.querySelector('[data-iv="increase"]').disabled=!valid||n===max;
    dialog.querySelector('[data-iv="save-level"]').disabled=!valid;
    dialog.querySelector('.iv-meal-strength output').textContent=valid?amount(LiveTeams.dishStrength(levelEdit.dish,n)):'—';
    dialog.querySelector('.iv-error').textContent=valid?'':'Lv. 1–'+max;
    return valid?n:null;
  }
  function applyLevel(){
    const level=updateLevel(dialog.querySelector('[data-iv-level]'));
    if(!level)return;
    const {dish,source,top}=levelEdit;
    const changed=level!==dish.level;
    if(changed&&!saveSettings({levels:{...settings().levels,[dish.id]:level}}))return;
    levelEdit=undefined;
    dialog.close();
    if(!changed)return;

    refreshRecipes(`${source} [data-iv="dish-level"][data-id="${dish.id}"]`,top,
      source==='.iv-recipes'?'.iv-top strong':'[data-dish="0"] summary');
  }
  // Levels, capacity and sorting can move a recipe. Restore it by dish ID.
  function refreshRecipes(selector,top,fallback='[data-iv="pot"]'){
    const search=result.querySelector('[data-iv-search]').value;
    const expanded=new Set(Array.from(result.querySelectorAll('.iv-recipe[open]'),
      row=>plans[row.dataset.dish].dish?.id||'variety'));
    const recipesOpen=result.querySelector('.iv-recipes')?.open;
    render();
    const recipes=result.querySelector('.iv-recipes');
    if(recipes&&recipesOpen)recipes.open=true;
    if(search){
      const field=result.querySelector('[data-iv-search]');
      field.value=search;
      filterRecipes(field);
    }
    for(const row of result.querySelectorAll('.iv-recipe')){
      if(!expanded.has(plans[row.dataset.dish].dish?.id||'variety'))continue;
      row.open=true;
      expandRow(row);
    }
    if(expanded.size)localize();
    const target=result.querySelector(selector)||result.querySelector(fallback);
    if(target){
      target.focus({preventScroll:true});
      window.scrollBy(0,target.getBoundingClientRect().top-top);
      target.classList.add('iv-updated');
    }
  }
  let potEdit;
  function openPot(button){
    const dish=button.dataset.id;
    const selected=dish&&plans.find(p=>p.dish?.id===dish)?.dish;
    potEdit={top:button.getBoundingClientRect().top,
      selector:selected?`[data-iv="pot"][data-id="${dish}"]`:'[data-iv="pot"]'};
    const recipes=LiveTeams.recipes[category].filter(d=>d.size>defaultPot||d===selected).sort((a,b)=>a.size-b.size);
    const preset=(n,body)=>action('pot-preset',body+'<strong>'+n+'</strong>'+icon('check',16),
      `data-id="${n}" aria-pressed="false"`);
    show('Pot Capacity',`<div class="iv-config iv-pot-editor">
      <div class="iv-level-body">
        <div class="iv-stepper">
          ${action('pot-down','−','aria-label="Decrease capacity"')}
          <label class="iv-number">${Visual.item('pot',25)}
            <input type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" pattern="[0-9]*"
              aria-label="Pot Capacity" aria-describedby="iv-pot-error" required data-iv-pot value="${selected?.size??capacity()}"></label>
          ${action('pot-up',icon('plus',20),'aria-label="Increase capacity"')}
        </div>
        <div class="iv-pot-preview" aria-live="polite">
          <span><span>Fits on weekdays</span><b data-pot-daily></b></span>
          <span><span>Sunday pot</span><b data-pot-sun></b></span>
        </div>
        <div class="iv-error" id="iv-pot-error" role="alert"></div>
        <div class="iv-presets">
          ${preset(defaultPot,Visual.item('pot',32)+'<span>Default</span>')}
          <h3><span>Recipe preview</span><span>${modes[category]}</span></h3>
          ${recipes.map(d=>preset(d.size,`${img(art.meals[d.name],34)}<span>${bookText(d.name)}
            <span class="iv-estimate" data-pot-result="${d.id}"></span></span>`)).join('')}
        </div>
      </div>
      <div class="iv-actions">${action('cancel','Cancel')}${action('save-pot','Apply')}</div>
    </div>`);
    updatePot(dialog.querySelector('[data-iv-pot]'));
  }
  function updatePot(input){
    const raw=input.value.trim(),n=Number(raw);
    const valid=/^[0-9]+$/.test(raw)&&validPot(n);
    input.setAttribute('aria-invalid',String(!valid));
    dialog.querySelector('[data-iv="save-pot"]').disabled=!valid;
    dialog.querySelector('[data-iv="pot-down"]').disabled=!valid||n===1;
    dialog.querySelector('[data-iv="pot-up"]').disabled=!valid||!validPot(n+1);
    dialog.querySelector('.iv-error').textContent=valid?'':tr('Positive integer');
    for(const option of dialog.querySelectorAll('[data-iv="pot-preset"]')){
      option.setAttribute('aria-pressed',String(valid&&+option.dataset.id===n));
    }
    // Preview only the single-dish lineups. Applying also updates mixed menus.
    const dishes=LiveTeams.recipes[category];
    const daily=dishes.filter(d=>LiveTeams.mealLimit(d,n)===21).length;
    dialog.querySelector('[data-pot-daily]').textContent=valid?daily+' / '+dishes.length:'—';
    dialog.querySelector('[data-pot-sun]').textContent=valid?fmt(n*2):'—';
    const previews=dialog.querySelectorAll('[data-pot-result]');
    if(previews.length){
      const rows=valid?LiveTeams.dishPlans(category,n,projection()):[];
      for(const slot of previews){
        const row=rows.find(r=>r.dish.id===slot.dataset.potResult);
        if(!row?.needed){
          slot.textContent=valid?tr('Larger pot required'):'—';
          continue;
        }
        const {count,needed}=row,{percent}=LiveTeams.recipeCoverage(row);
        slot.classList.toggle('iv-short',percent<100);
        slot.innerHTML=`<span>${count} / ${needed} ${tr(needed===3?'Sun.':'meals')}</span>${meter(percent)}<b>${percent}%</b>`;
      }
    }
    return valid?n:null;
  }
  function applyPot(){
    const pot=updatePot(dialog.querySelector('[data-iv-pot]'));
    if(!pot||!potEdit)return;
    const changed=pot!==capacity();
    if(changed&&!saveSettings({pot}))return;
    const {selector,top}=potEdit;
    potEdit=undefined;
    dialog.close();
    if(changed)refreshRecipes(selector,top);
  }
  function cooking(meals){
    if(!meals.length)return '<p class="iv-none">No complete recipes</p>';
    return `<details class="iv-fold iv-recipes"><summary><span>Recipes</span><b>${meals.reduce((n,m)=>n+m.count,0)} / 21</b>${icon('down',16)}</summary>
     ${meals.map(({dish,count})=>`<div>
       ${levelButton(dish)}
       <div><b>${bookText(dish.name)}</b><span>${dish.required.map(([id,n])=>`<span>${img('img/food/'+id+'.webp',18,YIELDS[id-1].name)}×${n}</span>`).join('')}</span></div><strong>×${count}</strong></div>`).join('')}</details>`;
  }
  // Weekly output uses feasible meals, never the nominal pot limit.
  const dishTotal=plan=>plan.dish?plan.dish.strength*plan.count:plan.cooking;
  const meter=p=>`<span class="iv-meter" aria-hidden="true"><span style="width:${p}%"></span></span>`;
  function potBadge(dish){
    return action('pot',Visual.item('pot',16)+dish.size,
      `data-id="${dish.id}" class="iv-need" title="Pot required" aria-label="${tr('Pot required')} ${dish.size}" aria-haspopup="dialog"`);
  }
  function coverageStrip({coverage,dish}){
    if(!coverage)return '';
    const {items,percent}=coverage;
    const foods=items.map(({id,missing,percent:p})=>
      `<span class="iv-unit${missing?' iv-short':''}" title="${tr(YIELDS[id-1].name)} · ${p}%">${img('img/food/'+id+'.webp',20,YIELDS[id-1].name)}</span>`).join('');
    return `<span class="iv-strip">${potBadge(dish)}
      <span class="iv-cover${percent<100?' iv-short':''}"><span class="iv-units">${foods}</span>
        <span class="iv-cover-label">Coverage</span>${meter(percent)}<b>${percent}%</b>
      </span></span>`;
  }
  function recipeRow(plan,key){
    const {dish,team,count,needed}=plan;
    const title=dish?dish.name:'Most variety';
    const servings=dish?count+' / '+needed:plan.meals.length;
    const label=!dish?'Different recipes':needed===3?'Sun.':'meals';
    remember(team,key);
    const portraits=team.map(m=>img('img/dex/'+m.id+'.webp',29,monName(m.id))).join('');
    const identity=`<span class="iv-dish-title"><b>${bookText(title)}</b><span>${portraits}</span></span>`;
    const artIcon=dish?levelButton(dish):`<span class="iv-plate">${img(modeArt[category],44)}</span>`;
    if(dish&&!needed)return `<div class="iv-dish iv-too-big" data-dish="${key}">${artIcon}${identity}<small>Larger pot required</small>${potBadge(dish)}</div>`;
    return `<details class="iv-recipe" data-dish="${key}">
      <summary class="iv-dish">${artIcon}${identity}
        <span class="iv-count"><b>${amount(dishTotal(plan))}</b><small${needed===3?' class="iv-sunday"':''}>${servings} <span>${label}</span></small></span>
        ${coverageStrip(plan)}${icon('down',16)}</summary>
      <div class="iv-breakdown"></div></details>`;
  }
  // The variety summary is separate from single-recipe rankings. These
  // suggestions are independent of the island's favorites and area bonus.
  let plans,order='strength',orderTop;
  const sorts={strength:'Weekly Dish Strength',size:'Largest pot first',count:'Most meals',coverage:'Lowest coverage'};
  function compareRecipes(a,b){
    const first=order==='size'?b.dish.size-a.dish.size:order==='count'?b.count-a.count:
      order==='coverage'?(a.coverage?.percent??101)-(b.coverage?.percent??101):0;
    return first||dishTotal(b)-dishTotal(a)||Number(!!b.needed)-Number(!!a.needed)||b.count-a.count||b.dish.strength-a.dish.strength;
  }
  function sortOptions(button){
    orderTop=button.getBoundingClientRect().top;
    show('Sort recipes',`<div class="iv-config iv-sort"><div class="iv-presets">${Object.entries(sorts).map(([id,label])=>
      action('order',`<span>${label}</span>${icon('check',16)}`,`data-id="${id}" aria-pressed="${id===order}"`)).join('')}</div></div>`);
  }
  function recipeTeams(options){
    const pot=capacity();
    const dishes=LiveTeams.dishPlans(category,pot,options)
      .map(plan=>({...plan,coverage:LiveTeams.recipeCoverage(plan)})).sort(compareRecipes);
    plans=[LiveTeams.variety(category,pot,options),...dishes];
    return `<section class="panel iv-targets">
      <div class="iv-rec-head"><h2>Recipe teams</h2>${action('pot',Visual.item('pot',19)+'<span>Pot Capacity</span> '+pot+icon('down',15),'class="iv-info" aria-haspopup="dialog"')}</div>
      ${dishTabs('category',category)}
      ${recipeRow(plans[0],0)}
      <div class="iv-rec-tools">
        <label class="iv-search">${icon('search',18)}<input type="search" autocomplete="off" data-iv-search placeholder="Dish or ingredient" aria-label="Dish or ingredient"></label>
        ${action('sort',`${order==='strength'?Visual.item('strength',17):''}<span>${sorts[order]}</span>${icon('down',15)}`,
          'class="iv-weekly" aria-haspopup="dialog" title="Sort recipes"')}
      </div>
      <div class="iv-dishes">${dishes.map((plan,i)=>recipeRow(plan,i+1)).join('')}</div>
      <p class="iv-none" hidden>No matching recipes</p>
    </section>`;
  }
  function expand(plan,key){
    const {team,dish,coverage,needed}=plan;
    const members=team.map(({i,id,level})=>action('helper',img('img/dex/'+id+'.webp',52,monName(id))+'<b>Lv. '+level+'</b>',
      `data-id="${i}" data-line="${key}" data-revision="${revision}" aria-haspopup="dialog"`)).join('');
    const heading=`<div class="iv-team-links">${members}</div>`;
    if(!dish)return heading+`<div class="iv-menu">${plan.meals.map(({dish:d})=>`<div>${levelButton(d)}<span>${bookText(d.name)}</span></div>`).join('')||'<span>No complete recipes</span>'}</div>`;
    if(!coverage)return heading;
    const supplies=coverage.items.map(({id,quantity,produced,target,missing,percent})=>
      `<div class="iv-food${missing?' iv-short':''}">${img('img/food/'+id+'.webp',28)}
        <span class="iv-food-name"><span>${YIELDS[id-1].name}</span> ×${quantity}</span>
        <span class="iv-ratio" title="Produced / needed">${produced} / ${target}</span>
        <b>${percent}%</b>${meter(percent)}
        ${missing?`<strong title="Shortfall">−${missing}</strong>`:icon('check',15)}</div>`).join('');
    return heading+`<div class="iv-supply">
      <div class="iv-supply-head" title="Surplus ingredients cannot fill a shortage of another ingredient.">
        <span>Ingredient coverage</span><b>${fmt(coverage.covered)} / ${fmt(coverage.required)}</b>
        <strong${coverage.percent<100?' class="iv-short"':''}>${coverage.percent}%</strong></div>
      ${supplies}
      <div class="iv-supply-note"><span>${needed===3?'Sunday only · 3 meals':'Full week · 21 meals'}</span><span>No starting ingredients</span></div></div>`;
  }
  function expandRow(row){
    const slot=row.querySelector('.iv-breakdown');
    if(slot.childElementCount)return false;
    slot.innerHTML=expand(plans[row.dataset.dish],row.dataset.dish);
    return true;
  }
  document.addEventListener('toggle',event=>{
    const row=event.target;
    if(row.isConnected&&row.matches?.('.iv-energy'))energyOpen=row.open;
    if(row.open&&row.matches?.('.iv-recipe')&&row.isConnected&&expandRow(row))localize();
  },true);
  function filterRecipes(field){
    const area=field.closest('.iv-targets'),query=normalize(field.value.trim());
    let shown=0;
    for(const row of area.querySelectorAll('[data-dish]')){
      const {dish}=plans[row.dataset.dish];
      const text=dish?[dish.name,dish.zh,...dish.required.flatMap(([id])=>[YIELDS[id-1].name,DexPickers.foodLabel(id,'zh')])].join(' '):'';
      row.hidden=!normalize(text).includes(query);
      if(!row.hidden)shown++;
    }
    area.querySelector('.iv-none').hidden=!!shown;
  }
  document.addEventListener('input',e=>{
    if(e.target.dataset?.ivSet)return editNumber(e.target);
    if(e.target.hasAttribute?.('data-iv-pot'))return updatePot(e.target);
    if(e.target.hasAttribute?.('data-iv-level'))return updateLevel(e.target);
    if(e.target.hasAttribute?.('data-iv-search'))filterRecipes(e.target);
  });
  function live(){
    if(!isLive())return blank('No eligible Pokémon');
    const options=projection(),a=area(),plan=LiveTeams.plan(current,mode,capacity(),selected(),options);
    const dishFirst=mode&&goal==='dish';
    revision++;
    displayed.clear();remember(plan.team,'island');
    const factor=1+bonus()/100,total=plan.strength*factor;
    const part=(name,iconName,value)=>`<div>${Visual.item(iconName,19)}<small>${name}</small><b>${amount(value*factor)}</b></div>`;
    return `<section class="iv-live">
      <div class="iv-controls" data-toolbar-rows>
      <div class="iv-options">
        ${action('area',maps(a.artKey)+'<b>'+a.name+'</b>'+trio(plan.berries)+'<span class="iv-bonus">+'+bonus()+'%</span>'+icon('down',17),'aria-haspopup="dialog"')}
      </div>
      <div class="cx-compare-bar">
        ${BoxUI.levelRail()}
        ${toggle('form','Form',forms,form,'cx-rail cx-form')}
      </div>
      ${dishTabs('mode',mode)}
      </div>
      ${!plan.team.length?blank('No eligible Pokémon'):`<article class="panel iv-card iv-summary">
        ${mode?toggle('goal','Optimize for',{total:'Total Strength',dish:'Dish Strength'},goal):''}
        <div class="iv-top">
          <div><small>${dishFirst?'Est. Weekly Dish Strength':'Est. Weekly Strength'}</small><strong>${amount(dishFirst?plan.cooking*factor:total)}</strong></div>
          <div>${dishFirst?`<span class="iv-total"><span>Total Strength</span> ${amount(total)}</span>`:ranking(Math.round(total))}<small>Main Skill MAX</small>${a.ex?'<small>Expert mode effects excluded</small>':''}</div>
        </div>
        ${lineup(plan.team,a.artKey)}
        <div class="iv-totals">${part('Berries','berry',plan.berry)}${part('Main Skills','skillproc',plan.skill)}${mode?part('Cooking','ingredient',plan.cooking):''}</div>
        ${energyPanel(plan.team)}
        ${mode?cooking(plan.meals):''}
        ${helperRows(plan.team,factor*7)}
      </article>`}
      ${recipeTeams(options)}
    </section>`;
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-iv]');
    if(!button||state.page!=='teams')return;
    const {iv,id}=button.dataset;
    switch(iv){
      case 'helper':{
        // An incoming Box sync can replace or reorder two identical species.
        const {line='island'}=button.dataset;
        const entry=displayed.get(line+'/'+id);
        if(!entry||entry.helper!==BoxStore.live.pokemon[+id]||revision!==Number(button.dataset.revision))return render();
        const {run,favorite}=entry.row;
        const teamPreview=form==='box'&&BoxUI.comparisonLevel()==='now'?undefined:
          {run,upgraded:form==='upgraded',metric:line==='island'?(favorite?'favorite':'regular'):'food'};
        return BoxDetail.open(+id,{originalView:true,teamPreview});
      }
      case 'dish-level':
        event.preventDefault();
        return openLevel(button);
      case 'increase':case 'decrease':{
        const input=dialog.querySelector('[data-iv-level]');
        input.value=String(Math.min(LiveTeams.maxDishLevel,Math.max(1,+input.value+(iv==='increase'?1:-1))));
        return updateLevel(input);
      }
      case 'save-level':return applyLevel();
      case 'pot':
        event.preventDefault();
        return openPot(button);
      case 'pot-up':case 'pot-down':case 'pot-preset':{
        const input=dialog.querySelector('[data-iv-pot]');
        input.value=String(iv==='pot-preset'?+id:+input.value+(iv==='pot-up'?1:-1));
        return updatePot(input);
      }
      case 'save-pot':return applyPot();
      case 'sort':return sortOptions(button);
      case 'order':
        dialog.close();
        if(order===id)return;
        order=id;
        return refreshRecipes('[data-iv="sort"]',orderTop);
      case 'area':return openPicker();
      case 'choose':return choose(+id);
      case 'berry':return toggleBerry(+id);
      case 'cancel':draft=levelEdit=potEdit=undefined;dialog.close();return;
      case 'apply':
        if(!draft||!validSettings())return;
        if(!saveSettings({bonuses:draft.bonuses,pot:draft.pot}))return;
        current=draft.current;
        Object.assign(favorites,draft.favorites);
        draft=undefined;
        dialog.close();
        break;
      case 'mode':mode=+id;if(mode)category=mode;break;
      case 'category':
        if(category===+id)return;
        category=+id;
        break;
      case 'goal':goal=id;break;
      case 'form':form=form===id?'box':id;break;
      default:return;
    }
    render();
    if(iv==='apply'||event.detail===0){
      const target=iv==='apply'?'[data-iv="area"]':`[data-iv="${iv}"][data-id="${id}"]`;
      (tools.querySelector(target)||result.querySelector(target))?.focus({preventScroll:true});
    }
  });
  document.addEventListener('focusin',event=>{
    if(event.target.dataset?.ivSet||event.target.hasAttribute?.('data-iv-pot'))event.target.select();
  });
  document.addEventListener('keydown',event=>{
    const key=event.target.dataset?.ivSet;
    if(event.key!=='Enter'||event.isComposing)return;
    if(event.target.hasAttribute?.('data-iv-pot')){
      event.preventDefault();
      if(!event.repeat)applyPot();
      return;
    }
    if(event.target.hasAttribute?.('data-iv-level')){
      event.preventDefault();
      if(!event.repeat)applyLevel();
      return;
    }
    if(!key)return;
    event.preventDefault();
    if(event.target.getAttribute('aria-invalid')==='true')return;
    if(key==='bonus')dialog.querySelector('[data-iv-set="pot"]').focus();
    else event.target.blur();
  });
  return Object.freeze({isLive,live,suggestions});
})();
