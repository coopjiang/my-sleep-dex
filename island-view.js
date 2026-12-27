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
    'Basic':'普通','Great':'超级','Ultra':'高级','Master':'大师','Done':'完成'
  });

  for(const row of window.LiveTeams?.recipes.flat()||[])uiText[row.name]=row.zh;

  // Session-only choices leave the saved Box and sync payload unchanged.
  let current=0,mode=0,pot=87,revision=0;
  const displayed=new WeakMap();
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
  function settings(){
    const pick=(key,label,opts,value)=>`<label><span>${label}</span><select data-iv-set="${key}">${opts.map(v=>
      `<option value="${v}" ${v===value?'selected':''}>${key==='bonus'?'+'+v+'%':v}</option>`).join('')}</select></label>`;
    show(area().name,`<div class="iv-config">
      ${area().random?`<div class="iv-choose"><b>Favorite Berries</b><strong>${selected().length} / 3</strong></div>
        <div class="iv-fruit-list">${Object.entries(BOX_ART.berry).map(([k,name])=>action('berry',fruit(k,28)+img('img/type/'+k+'.webp',16),
         `aria-label="${name}" data-id="${k}" aria-pressed="${selected().includes(+k)}" ${selected().length===3&&!selected().includes(+k)?'disabled':''}`)).join('')}</div>`:''}
      ${pick('bonus','Area bonus',Array.from({length:96},(_,i)=>i),bonus())}
      ${pick('pot','Pot Capacity',LiveTeams.pots,pot)}
      <small>Box levels · Main Skill MAX · Lv. 1 recipes</small>
      ${area().ex?'<small>EX effects excluded</small>':''}
      <button type="button" class="btn primary" data-action="close">Done</button>
    </div>`);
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
  function live(){
    if(!isLive())return blank('No eligible Pokémon');
    const a=area(),plan=LiveTeams.plan(current,mode,pot,selected());
    revision++;
    for(const {i} of plan.team)displayed.set(BoxStore.live.pokemon[i],revision+':'+i);
    const factor=1+bonus()/100,total=plan.strength*factor;
    const part=(name,iconName,value)=>`<div>${Visual.item(iconName,19)}<small>${name}</small><b>${amount(value*factor)}</b></div>`;
    const shown=plan.berries.map(n=>fruit(n,23)).join('')||'<span>Favorite Berries</span>';
    return `<section class="iv-live">
      <div class="iv-options">
        ${action('area',maps(a.name)+'<b>'+a.name+'</b>'+icon('down',15),'aria-haspopup="dialog"')}
        ${action('settings',shown+'<b>+'+bonus()+'%</b>'+icon('down',15),'aria-label="Island settings" aria-haspopup="dialog"')}
      </div>
      <div class="iv-choices seg">${modes.map((label,j)=>action('mode',img(modeArt[j],27)+'<span>'+label+'</span>',`data-id="${j}" aria-pressed="${mode===j}"`)).join('')}</div>
      ${!plan.team.length?blank('No eligible Pokémon'):`<article class="panel iv-card iv-summary">
        <div class="iv-top">
          <div><small>Est. Weekly Strength</small><strong>${amount(total)}</strong></div>
          <div>${ranking(Math.round(total))}<small>Main Skill MAX</small>${a.ex?'<small>EX effects excluded</small>':''}</div>
        </div>
        ${lineup(plan.team,a.name)}
        <div class="iv-totals">${part('Berries','berry',plan.berry)}${part('Main Skills','skillproc',plan.skill)}${mode?part('Cooking','ingredient',plan.cooking):''}</div>
        ${mode?cooking(plan.meals):''}
        ${helperRows(plan.team,factor*7)}
      </article>`}
      ${mode?action('settings','<span>Recipes</span> Lv. 1 · <span>Pot Capacity</span> '+pot+icon('down',14),'class="iv-adjust"'):''}
    </section>`;
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-iv]');
    if(!button||state.page!=='teams')return;
    const {iv,id}=button.dataset;
    switch(iv){
      case 'helper':{
        // An incoming Box sync can replace or reorder two identical species.
        if(displayed.get(BoxStore.live.pokemon[+id])!==button.dataset.revision+':'+id)return render();
        return BoxDetail.open(+id,{originalView:true});
      }
      case 'area':
        return show('Island',`<div class="iv-picker iv-areas">${LiveTeams.areas.map((a,j)=>
          action('choose',maps(a.name)+'<span>'+a.name+'</span>',`data-id="${j}" aria-pressed="${j===current}"`)).join('')}</div>`);
      case 'choose':current=+id;dialog.close();break;
      case 'mode':mode=+id;break;
      case 'settings':return settings();
      case 'berry':{
        const set=selected();
        if(!area().random||!Object.hasOwn(BOX_ART.berry,id)||(!set.includes(+id)&&set.length>=3))return;
        favorites[area().key]=set.includes(+id)?set.filter(n=>n!==+id):[...set,+id];
        settings();
        break;
      }
      default:return;
    }
    render();
    if(event.detail===0){
      const target=iv==='choose'?'[data-iv="area"]':`[data-iv="${iv}"][data-id="${id}"]`;
      (iv==='berry'?dialog:result).querySelector(target)?.focus({preventScroll:true});
    }
  });
  document.addEventListener('change',event=>{
    const key=event.target.dataset?.ivSet;
    if(!key||state.page!=='teams')return;
    const n=Number(event.target.value);
    if(key==='pot'&&LiveTeams.pots.includes(n))pot=n;
    else if(key==='bonus'&&Number.isInteger(n)&&n>=0&&n<=95)bonuses[area().key]=n;
    else return;
    render();
  });
  return Object.freeze({isLive,live,suggestions});
})();
