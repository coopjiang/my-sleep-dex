// Live Box teams. Saved team records remain private and are never inputs.
window.IslandView = (() => {
  'use strict';
  const art = window.COOKING_ART;
  const img = (src,size,alt='') => `<img src="${src}" width="${size}" height="${size}" alt="${alt}" decoding="async">`;
  const maps = name => img(art.islands[name],60);
  const modeArt = ['img/decor/berry.png',art.meals['Fancy Apple Curry'],art.meals['Fancy Apple Salad'],art.meals['“Leaf Tornado” Smoothie']];
  Object.assign(uiText, {
    'Greengrass Isle':'萌绿之岛','Cyan Beach':'天青沙滩','Taupe Hollow':'灰褐洞窟',
    'Snowdrop Tundra':'白花雪原','Lapis Lakeside':'宝蓝湖畔','Old Gold Power Plant':'黄金旧发电厂',
    'Amber Canyon':'琥褐溪谷','Greengrass Isle EX':'萌绿之岛 EX','Cyan Beach EX':'天青沙滩 EX',
    'Curries/Stews':'咖喱／浓汤','Salads':'沙拉','Desserts/Drinks':'甜点／饮料',
    'Est. Weekly Strength':'预计每周能量','Current lineup':'当前阵容','Fixed':'固定队伍',
    'Island settings':'岛屿设置','Favorite Berries':'偏好树果','Area bonus':'岛屿加成','Pot Capacity':'锅子容量',
    'Berries + Main Skills':'树果与主技能','Recipes':'食谱','Cooking':'料理','No complete recipes':'尚无法凑齐食谱',
    'No eligible Pokémon':'没有符合条件的宝可梦','Main Skill MAX':'主技能满级',
    'Box levels · Main Skill MAX · Lv. 1 recipes':'当前等级 · 主技能满级 · Lv. 1 食谱','EX effects excluded':'未计 EX 效果',
    'Basic':'普通','Great':'超级','Ultra':'高级','Master':'大师','Done':'完成',
    'Level':'等级','Now':'当前','Box Form':'原形态','Fully Evolved':'最终进化','Fully Upgraded':'完全强化',
    'Total Strength':'总能量','Dish Strength':'料理能量','Est. Weekly Dish Strength':'预计每周料理能量',
    'Optimize for':'优先目标','Form':'形态','Recipe teams':'按料理配队','Dish type':'料理类型',
    'Meals per week':'每周份数','Different recipes':'不同料理','Most variety':'多种料理配队',
    'Dish or ingredient':'料理或食材','Sunday only':'仅限周日','Larger pot required':'需扩大锅容量',
    'Weekly ingredients':'每周食材','Produced / needed':'产出 / 需求','Shortfall':'缺口',
    'No matching recipes':'没有匹配的食谱','All islands':'所有岛屿','Apply':'应用','Cancel':'取消','Fixed Berries':'固定树果'
  });

  for(const row of window.LiveTeams?.recipes.flat()||[])uiText[row.name]=row.zh;

  // Session-only choices leave the saved Box and sync payload unchanged.
  let current=0,mode=0,pot=87,revision=0;
  let form='box',level='now',goal='total',category=1;
  const levels=['now',10,25,30,50,60,70,80];
  const forms={box:'Box Form',full:'Fully Evolved',upgraded:'Fully Upgraded'};
  const displayed=new Map();
  function remember(team,key){
    for(const row of team)displayed.set(key+'/'+row.i,{helper:BoxStore.live.pokemon[row.i],row});
  }
  function picker(key,label,entries,active){
    return `<label class="iv-dropdown"><select aria-label="${label}" data-iv-pick="${key}">${entries.map(([v,name])=>
      `<option value="${v}" ${active===v?'selected':''}>${name}</option>`).join('')}</select>${icon('down',15)}</label>`;
  }
  function toggle(key,label,entries,value){
    return `<div class="iv-rail seg" role="group" aria-label="${label}">${Object.entries(entries).map(([id,name])=>
      action(key,name,`data-id="${id}" aria-pressed="${value===id}"`)).join('')}</div>`;
  }
  const favorites={},bonuses={};
  const isLive=()=>!!(window.LiveTeams&&window.BoxRanks&&window.BoxStore?.live?.pokemon?.length);
  const suggestions=()=>isLive()?LiveTeams.suggestions(pot,favorites):[];
  const action=(key,body,attr='')=>`<button type="button" data-iv="${key}" ${attr}>${body}</button>`;
  const fruit=(k,n=21)=>img('img/berry/'+k+'.webp',n,BOX_ART.berry[k]);
  const amount=n=>fmt(Math.round(n));
  const area=()=>LiveTeams.areas[current];
  const bonus=()=>bonuses[area().key]||0;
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
      <span class="iv-tick">${icon('check',14)}</span>${maps(a.name)}
      <b>${a.name}</b>${trio(berries(a))}`,`data-id="${j}" aria-pressed="${j===draft.current}"`);
  }
  function controls(){
    const a=chosenArea(),set=berries(a);
    const pick=(key,label,opts,value)=>`<label><span>${label}</span><select data-iv-set="${key}">${opts.map(v=>
      `<option value="${v}" ${v===value?'selected':''}>${key==='bonus'?'+'+v+'%':v}</option>`).join('')}</select></label>`;
    const fixed=`<div class="iv-choose"><b>Favorite Berries</b><strong>Fixed Berries</strong></div>
      <div class="iv-fixed">${a.berries.map(k=>`<div>${fruit(k,42)}<b>${BOX_ART.berry[k]}</b>
        <span>${img('img/type/'+k+'.webp',16)}${BOX_ART.type[k]}</span></div>`).join('')}</div>`;
    return `<div class="iv-adjustments">
      ${pick('bonus','Area bonus',Array.from({length:96},(_,i)=>i),draft.bonuses[a.key]||0)}
      ${pick('pot','Pot Capacity',LiveTeams.pots,draft.pot)}
    </div>${a.random?`<div class="iv-choose"><b>Favorite Berries</b><strong aria-live="polite">${set.length} / 3</strong></div>
      <div class="iv-fruit-list" role="group" aria-label="Favorite Berries">${Object.entries(BOX_ART.berry).map(([k,name])=>
        action('berry',fruit(k,28)+img('img/type/'+k+'.webp',16),
          `aria-label="${name}" data-id="${k}" aria-pressed="${set.includes(+k)}" ${set.length===3&&!set.includes(+k)?'disabled':''}`)).join('')}</div>`:fixed}`;
  }
  function openPicker(){
    draft={current,pot,bonuses:{...bonuses},favorites:{...favorites}};
    show('Island',`<div class="iv-config">
      <div class="iv-picker iv-areas" role="group" aria-label="Island">${LiveTeams.areas.map(islandTile).join('')}</div>
      <div class="iv-edit">${controls()}</div>
      <div class="iv-actions">${action('cancel','Cancel')}${action('apply','Apply')}</div>
    </div>`);
  }
  function choose(index){
    if(!draft||index===draft.current||!LiveTeams.areas[index])return;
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
    return `<div class="iv-crew" style="--island-scene:url('${art.backgrounds[scene]}')" aria-label="Current lineup">${team.map(({i,id,level})=>
      `<button type="button" data-iv="helper" data-id="${i}" data-revision="${revision}" aria-haspopup="dialog" aria-label="${bookText(monName(id))} · Lv. ${level}">${Visual.full(id,BoxStore.live.pokemon[i].shiny,'lineup-sprite',true)}
        <b>Lv. ${level}</b></button>`).join('')}</div>`;
  }
  function helperRows(team,factor){
    return `<div class="iv-list"><div class="iv-listhead"><span>Pokémon</span><span>Berries + Main Skills</span></div>
      ${team.map(({i,id,run,direct,berry,favorite})=>`<button type="button" data-iv="helper" data-id="${i}" data-revision="${revision}" aria-haspopup="dialog">
        <span class="iv-talent${favorite?' iv-fav':''}">${fruit(berry)}${Visual.skill(run.effectSkill,21)}</span>
        <b>${bookText(monName(id))}</b><strong>${amount(direct*factor)}</strong>${icon('down',15)}</button>`).join('')}</div>`;
  }
  function cooking(meals){
    if(!meals.length)return '<p class="iv-none">No complete recipes</p>';
    return `<details class="iv-recipes"><summary><span>Recipes</span><b>${meals.reduce((n,m)=>n+m.count,0)} / 21</b>${icon('down',16)}</summary>
     ${meals.map(({dish,count})=>`<div>
       ${art.meals[dish.name]?img(art.meals[dish.name],42):''}
       <div><b>${bookText(dish.name)}</b><span>${dish.required.map(([id,n])=>`<span>${img('img/food/'+id+'.webp',18,YIELDS[id-1].name)}×${n}</span>`).join('')}</span></div><strong>×${count}</strong></div>`).join('')}</details>`;
  }
  function recipeRow(plan,key){
    const {dish,team,count,needed}=plan;
    const variety=!dish;
    const title=variety?'Most variety':dish.name;
    const badge=variety?plan.meals.length:count+' / '+needed;
    const label=variety?'Different recipes':needed===3?'Sunday only':'Meals per week';
    const picture=variety?modeArt[category]:art.meals[dish.name];
    remember(team,key);
    const portraits=team.map(m=>img('img/dex/'+m.id+'.webp',29,monName(m.id))).join('');
    const identity=`<span class="iv-dish-title"><b>${bookText(title)}</b><span>${portraits}</span></span>`;
    const artIcon=picture?img(picture,44):Visual.item('ingredient',33);
    if(!variety&&!needed)return `<div class="iv-dish iv-too-big" data-dish="${key}">${artIcon}${identity}<small>Larger pot required</small></div>`;
    return `<details class="iv-recipe" data-dish="${key}">
      <summary class="iv-dish">${artIcon}${identity}<span class="iv-count"><b>${badge}</b><small>${label}</small></span>${icon('down',16)}</summary>
      <div class="iv-breakdown"></div></details>`;
  }
  // Keep the all-island recommendations independent of the active island's
  // favorites and bonus. Build the detailed ingredient table only on demand.
  let plans;
  function recipeTeams(options){
    const dishes=[...LiveTeams.dishPlans(category,pot,options)].sort((a,b)=>
      Number(!!b.needed)-Number(!!a.needed)||b.count-a.count||b.dish.strength-a.dish.strength);
    plans=[LiveTeams.variety(category,pot,options),...dishes];
    return `<section class="panel iv-targets">
      <div class="iv-rec-head"><h2>Recipe teams</h2>${picker('category','Dish type',modes.slice(1).map((v,j)=>[j+1,v]),category)}</div>
      <div class="iv-info"><span>All islands</span> · <span>Recipes</span> Lv. 1 · <span>Pot Capacity</span> ${pot}</div>
      <label class="iv-search">${icon('search',18)}<input type="search" autocomplete="off" data-iv-search placeholder="Dish or ingredient" aria-label="Dish or ingredient"></label>
      <div class="iv-dishes">${plans.map(recipeRow).join('')}</div>
      <p class="iv-none" hidden>No matching recipes</p>
    </section>`;
  }
  function expand(plan,key){
    const {team,dish,stock,needed}=plan;
    const members=team.map(({i,id,level})=>action('helper',img('img/dex/'+id+'.webp',52,monName(id))+'<b>Lv. '+level+'</b>',
      `data-id="${i}" data-line="${key}" data-revision="${revision}" aria-haspopup="dialog"`)).join('');
    const heading=`<div class="iv-team-links">${members}</div>`;
    if(!dish)return heading+`<div class="iv-menu">${plan.meals.map(({dish:d})=>`<div>${art.meals[d.name]?img(art.meals[d.name],28):''}<span>${bookText(d.name)}</span></div>`).join('')||'<span>No complete recipes</span>'}</div>`;
    const supplies=dish.required.map(([id,quantity])=>{
      const target=quantity*needed,produced=Math.floor(stock[id]);
      return `<div>${img('img/food/'+id+'.webp',25,YIELDS[id-1].name)}<b>×${quantity}</b><span>${produced} / ${target}</span>
       ${produced<target?`<strong>−${target-produced}</strong>`:icon('check',18)}</div>`;
    }).join('');
    return heading+`<div class="iv-supply">
      <div><span>Weekly ingredients</span><span>Produced / needed</span><span>Shortfall</span></div>
      ${supplies}</div>`;
  }
  document.addEventListener('toggle',event=>{
    const row=event.target;
    if(!row.open||!row.matches?.('.iv-recipe')||!row.isConnected)return;
    const slot=row.querySelector('.iv-breakdown');
    if(slot.childElementCount)return;
    slot.innerHTML=expand(plans[row.dataset.dish],row.dataset.dish);
    localize();
  },true);
  document.addEventListener('input',e=>{
    if(!e.target.hasAttribute?.('data-iv-search'))return;
    const area=e.target.closest('.iv-targets'),query=normalize(e.target.value.trim());
    let shown=0;
    for(const row of area.querySelectorAll('[data-dish]')){
      const {dish}=plans[row.dataset.dish];
      const text=dish?[dish.name,dish.zh,...dish.required.flatMap(([id])=>[YIELDS[id-1].name,DexPickers.foodLabel(id,'zh')])].join(' '):'';
      row.hidden=!normalize(text).includes(query);
      if(!row.hidden)shown++;
    }
    area.querySelector('.iv-none').hidden=!!shown;
  });
  function live(){
    if(!isLive())return blank('No eligible Pokémon');
    const options={level,form,goal},a=area(),plan=LiveTeams.plan(current,mode,pot,selected(),options);
    const dishFirst=mode&&goal==='dish';
    revision++;
    displayed.clear();remember(plan.team,'island');
    const factor=1+bonus()/100,total=plan.strength*factor;
    const part=(name,iconName,value)=>`<div>${Visual.item(iconName,19)}<small>${name}</small><b>${amount(value*factor)}</b></div>`;
    return `<section class="iv-live">
      <div class="iv-options">
        ${action('area',maps(a.name)+'<b>'+a.name+'</b>'+trio(plan.berries)+'<span class="iv-bonus">+'+bonus()+'%</span>'+icon('down',17),'aria-haspopup="dialog"')}
      </div>
      <div class="iv-projection">
        ${picker('level','Level',levels.map(n=>[n,n==='now'?'Now':'Lv. '+n]),level)}
        ${toggle('form','Form',forms,form)}
      </div>
      <div class="iv-choices seg">${modes.map((label,j)=>action('mode',img(modeArt[j],27)+'<span>'+label+'</span>',`data-id="${j}" aria-pressed="${mode===j}"`)).join('')}</div>
      ${!plan.team.length?blank('No eligible Pokémon'):`<article class="panel iv-card iv-summary">
        ${mode?toggle('goal','Optimize for',{total:'Total Strength',dish:'Dish Strength'},goal):''}
        <div class="iv-top">
          <div><small>${dishFirst?'Est. Weekly Dish Strength':'Est. Weekly Strength'}</small><strong>${amount(dishFirst?plan.cooking*factor:total)}</strong></div>
          <div>${dishFirst?`<span class="iv-total"><span>Total Strength</span> ${amount(total)}</span>`:ranking(Math.round(total))}<small>Main Skill MAX</small>${a.ex?'<small>EX effects excluded</small>':''}</div>
        </div>
        ${lineup(plan.team,a.name)}
        <div class="iv-totals">${part('Berries','berry',plan.berry)}${part('Main Skills','skillproc',plan.skill)}${mode?part('Cooking','ingredient',plan.cooking):''}</div>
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
        const teamPreview=form==='box'&&level==='now'?undefined:
          {run,upgraded:form==='upgraded',metric:line==='island'?(favorite?'favorite':'regular'):'food'};
        return BoxDetail.open(+id,{originalView:true,teamPreview});
      }
      case 'area':return openPicker();
      case 'choose':return choose(+id);
      case 'berry':return toggleBerry(+id);
      case 'cancel':draft=undefined;dialog.close();return;
      case 'apply':
        if(!draft)return;
        current=draft.current;pot=draft.pot;
        Object.assign(bonuses,draft.bonuses);
        Object.assign(favorites,draft.favorites);
        draft=undefined;
        dialog.close();
        break;
      case 'mode':mode=+id;if(mode)category=mode;break;
      case 'goal':goal=id;break;
      case 'form':form=id;break;
      default:return;
    }
    render();
    if(iv==='apply'||event.detail===0){
      const target=iv==='apply'?'[data-iv="area"]':`[data-iv="${iv}"][data-id="${id}"]`;
      result.querySelector(target)?.focus({preventScroll:true});
    }
  });
  document.addEventListener('change',event=>{
    const pick=event.target.dataset?.ivPick;
    if(pick&&state.page==='teams'){
      const value=event.target.value;
      if(pick==='level')level=value==='now'?'now':Number(value);
      else if(pick==='category')category=+value;
      return render();
    }
    const key=event.target.dataset?.ivSet;
    if(!key||!draft||state.page!=='teams')return;
    const n=Number(event.target.value);
    if(key==='pot'&&LiveTeams.pots.includes(n))draft.pot=n;
    else if(key==='bonus'&&Number.isInteger(n)&&n>=0&&n<=95){
      draft.bonuses[chosenArea().key]=n;
      dialog.querySelector('.iv-areas [aria-pressed=true] .iv-bonus').textContent='+'+n+'%';
    }
  });
  return Object.freeze({isLive,live,suggestions});
})();
