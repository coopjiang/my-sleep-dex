// The island picker drives the same select/change handler as the native toolbar.
window.IslandView = (() => {
  'use strict';
  const art = window.COOKING_ART;
  const berryIds = new Map(Object.entries(window.BOX_ART.berry).map(([id,name]) => [name,id]));
  const img = (src,size,alt='') => `<img src="${src}" width="${size}" height="${size}" alt="${alt}" decoding="async">`;
  const maps = name => img(art.islands[name],60);
  const modeArt = ['img/decor/berry.png',art.meals['Fancy Apple Curry'],art.meals['Fancy Apple Salad'],art.meals['“Leaf Tornado” Smoothie']];
  Object.assign(uiText, {
    'Compared with the strongest option on this island':'与该岛最高周 Strength 对比',
    'Team rotation':'轮换时段',
    'Switched in':'轮换上场',
    'Weekly Strength by mode':'各模式每周 Strength',
    'Current lineup':'当前阵容',
    'Strength breakdown':'Strength 构成'
  });

  function drawControls(island) {
    const select = tools.querySelector('#island');
    const group = tools.querySelector('.seg');
    if (!select || !group) return;

    // Preserve native selection as a fallback and avoid changing the page scroll position.
    let picker = tools.querySelector('.iv-picker');
    if (!picker) {
      picker = document.createElement('div');
      picker.className = 'iv-picker';
      picker.setAttribute('role','group');
      picker.setAttribute('aria-label','Island');
      picker.innerHTML = islands.map(({name},i) => {
        const ex = name.endsWith(' EX');
        return `<button type="button" data-iv-island="${i}" aria-label="${name}" title="${name}">
          <span>${maps(name)}${ex?'<b>EX</b>':''}</span><span>${name.replace(/ EX$/,'')}</span>
        </button>`;
      }).join('');
      picker.addEventListener('click',event => {
        const tile=event.target.closest('[data-iv-island]');
        if (!tile || tile.dataset.ivIsland===select.value) return;
        select.value=tile.dataset.ivIsland;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      });
      tools.prepend(picker);
      select.closest('label').hidden = true;
    }
    for(const button of picker.children) {
      button.setAttribute('aria-pressed',String(Number(button.dataset.ivIsland)===state.island));
    }
    const peak = Math.max(...island.modes.map(m=>m.strength));
    group.classList.add('iv-modes');
    group.setAttribute('aria-label','Weekly Strength by mode');
    for(const button of group.querySelectorAll('button[data-action="mode"]')) {
      const i=Number(button.dataset.id);
      const strength=island.modes[i].strength;
      button.innerHTML=`${img(modeArt[i],34)}<span><span>${modes[i]}</span><strong>${fmt(strength)}</strong></span>
        <span class="iv-scale" aria-hidden="true"><i style="width:${100*strength/peak}%"></i></span>`;
      button.title='Compared with the strongest option on this island';
    }
  }

  function berryRow(island) {
    return island.berries.map(n => {
      const name=n+' Berry';
      return `<span>${img('img/berry/'+berryIds.get(name)+'.webp',26)}${name}</span>`;
    }).join('');
  }

  function slots(mode,island) {
    const shift=mode.shifts[state.shift], regular=mode.shifts[0].ids;
    const times=mode.shifts.map(s=>s.start+' – '+s.end);
    const rotation=times.length>1
      ? seg(times,state.shift,'shift').replace('aria-label="shift"','aria-label="Team rotation"')
      : '<span>All day · No swaps</span>';
    return `<div class="iv-time">${icon('clock',18)}${rotation}</div>
      <div class="iv-field" role="group" aria-label="Current lineup" style="--island-scene:url('${art.backgrounds[island.name]}')">
      ${shift.ids.map(id=>{
        const p=members[id], fresh=!regular.includes(id);
        return `<button type="button" data-action="member" data-id="${id}">
          <span class="iv-build">${label(id)}</span>${fresh?'<span class="iv-new">Switched in</span>':''}
          ${Visual.full(byName[p.name],false,'lineup-sprite')}
          <span class="iv-member"><b>${p.name}</b><small>Lv. ${Math.max(50,p.level)} · ${p.nature}</small></span>
        </button>`;
      }).join('')}</div>`;
  }

  function breakdown(m) {
    // Recorded category totals can differ from the rounded total by a single point.
    const fruit=Math.round(1000*m.berry/(m.berry+m.skill))/10;
    const portion=(name,path,value,share)=>`<div>${img('img/decor/'+path+'.png',28)}
      <span><small>${name}</small><strong>${fmt(value)}</strong> <span>${share.toFixed(1)}%</span></span></div>`;
    return `<section class="iv-parts" aria-label="Strength breakdown">
      ${portion('Berry Strength','berry',m.berry,fruit)}
      ${portion('Direct Main Skill','skillproc',m.skill,100-fruit)}
      <div class="iv-bar" aria-hidden="true"><i style="width:${fruit}%"></i></div></section>`;
  }

  function recipes(m) {
    return `<section class="iv-food"><h3>Featured recipes</h3>
      <div>${m.recipes.map(({name,level})=>`<div>${img(art.meals[name],62)}<b>${name}</b><span>Lv. ${level}</span></div>`).join('')}</div>
      ${m.noSwapStrength?`<p class="note">Same species without swaps · ${fmt(m.noSwapStrength)} weekly Strength</p>`:''}
    </section>`;
  }

  function team() {
    const i=state.island, island=islands[i], m=island.modes[state.mode], fixed=!state.mode;
    drawControls(island);
    return `<article class="panel iv-panel">
      <div class="iv-heading">
        <div class="iv-name"><h2>${island.name}</h2><span>Area bonus +${island.bonus}%</span></div>
        <div class="iv-berries">${berryRow(island)}${i>6?'<small>Berry Strength</small>':''}</div>
        <div class="iv-total"><div><small>Weekly Strength</small><strong>${fmt(m.strength)}</strong></div>
          <span>${img('img/decor/rank-master.png',32)}Master ${m.rank||ranks[i]}</span>
        </div>
      </div>
      ${slots(m,island)}
      ${fixed?breakdown(m):recipes(m)}
      ${i===4&&fixed?'<p class="note">Replacing Mewtwo with Vaporeon lowered Strength to 3,594,393 for the same four teammates. With Cooking ignored, Mewtwo gained 921,866 per week.</p>':''}
      <p class="muted">Fully Upgraded · Minimum Lv. 50 · No Good Camp Ticket or Event Bonus · Zero starting ingredients. ${fixed?'Standard search. Cooking ignored. Berry totals include extra berries from skills. Rounding may account for one point.':'Light search. Pot capacity 69. Meal Coverage 100%. The listed recipes are examples from the weekly plan.'}${[0,7,8].includes(i)?' Random berry selections reflect this snapshot.':''}</p>
    </article>${Box.archive()}`;
  }

  function usageLinks(records) {
    return records.map(([i,k])=>`<button type="button" class="jump iv-jump" data-action="team" data-id="${i}-${k}">
      ${maps(islands[i].name)}<span>${islands[i].name}</span><b>${modes[k]}</b>${img(modeArt[k],29)}</button>`).join('');
  }
  return Object.freeze({team,usageLinks});
})();
