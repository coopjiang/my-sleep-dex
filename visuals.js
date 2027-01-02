/* Fieldbook art, presentation state and small-scale charts. The Shiny preference
   is separate from personal Box records. A dialog preview lives only in its stage. */
const Visual=(()=>{
 'use strict';
 const colors=['#b9aca0','#ee8955','#509bdb','#e4b431','#7cbd69','#64c4cf','#df725c','#b989c8','#ce9964','#9299e6','#ec85ae','#a6bc56','#c5a45a','#9684ce','#7288d0','#90838e','#8caab3','#e699bd'];
 const ids={7006:37,7007:38,7045:58,7046:59,7054:194,8001:849,9001:25,9002:25,9004:133,9005:133,9006:363,9007:25,9009:447};
 const dexNumber=id=>{const base=String(id).split('-')[0];return String(ids[base]||base).padStart(4,'0')};
 const formKey='my-sleep-dex.gallery.shiny';
 let galleryShiny=false;
 try{galleryShiny=localStorage.getItem(formKey)==='1'}catch{}
 const source=id=>({151:'Pokémon HOME',491:'Pokémon HOME',9007:'Pokémon GO'})[id]||'';
 const glints=`<svg class="glints" aria-hidden="true" width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M10 4.5C11 11 12 12 18.5 13.5 12 15 11 16 10 22.5 8.6 16 7 15 1 13.5 7 12 8.6 11 10 4.5ZM18 0c.6 4 1.2 4.6 5 5.5-3.8.9-4.4 1.5-5 5.5-.9-4-1.5-4.6-5.5-5.5 4-.9 4.6-1.5 5.5-5.5ZM20 16q.5 3 3.5 3.5Q20.5 20 20 23q-.5-3-3.5-3.5Q19.5 19 20 16"/></svg>`;
 // Inline the small trigger glyph. A lazy image inside a newly opened
 // dialog can remain blank on mobile while its parent is being refreshed.
 const item=(k,size=22,cl='',title='')=>k==='skillproc'?
   `<svg class="decoration ${cl}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="#f5cf64" stroke="#934e23" stroke-width="1.35" transform="rotate(13)">
     <path d="M8 4Q8 2 10 2H14Q16 2 16 4L14.3 14Q14 15.3 12.5 15.3H11.5Q10 15.3 9.7 14Z"/><circle cx="12" cy="19.6" r="2.6"/>
   </svg>`:`<img class="decoration ${cl}" width="${size}" height="${size}" src="img/decor/${k}.png" alt="" ${title?`title="${title}"`:''} loading="lazy">`;
 function candy(id,size=18){
   const src=window.CandyArt?.[id];
   return src?`<img src="${src}" class="decoration family-candy" width="${size}" height="${size}" alt="" loading="lazy" decoding="async">`:item('candy',size);
 }
 const sign=(k,id,size=24)=>`<img class="dex-sign" width="${size}" height="${size}" src="img/${k}/${id}.webp" title="${BOX_ART[k][id]}" alt="" loading="lazy">`;
 const skill=(id,size=25)=>`<img class="main" width="${size}" height="${size}" src="img/mainSkill/${id}.webp" alt="" title="${Production.skills[id]}" loading="lazy">`;
 const meter=(value,max,cl='')=>`<span aria-hidden="true" class="measure ${cl}" style="--value:${Math.min(100,Math.max(0,100*value/(max||1))).toFixed(2)}%"></span>`;
 const canShine=id=>!!FULL_ART[id]?.[1];
 function full(id,shiny=false,cl='',eager=false,size=0){
   const alternate=shiny&&canShine(id);
   const [scale,x,y,version]=FULL_ART[id][alternate?1:0];
   const src=`img/full/${alternate?'shiny/':''}${id}.png${version?'?v='+version:''}`;
   return `<span class="whole ${cl}"${size?` style="--portrait-size:${size}px"`:''}><img style="width:var(--art-width,${scale}%);transform:translate(-${x}%,-${y}%)" loading="${eager?'eager':'lazy'}" decoding="async" alt="${alternate?'Shiny ':''}${names[id]}" src="${src}"></span>`;
 }
 function toggle(scope,active,enabled=true){
   return `<button type="button" class="form-toggle" data-form="${scope}" aria-pressed="${active}" ${enabled?'':'disabled'} aria-label="${scope==='dex'?'Show Shiny Pokémon in the Pokédex':'Preview Shiny form'}">${glints}<span>Shiny</span><i aria-hidden="true"></i></button>`;
 }
 const dexToggle=()=>toggle('dex',galleryShiny);
 function stage(id,shiny=false,preview=true){
   const lit=shiny&&canShine(id);
   const credit=lit&&source(id);
   return `<div class="sprite-stage${lit?' night':''}" data-species="${id}">
     <span class="stage-no">#${dexNumber(id)}</span>
     ${preview?toggle('one',lit,canShine(id)):(lit?`<span class="true-shiny">${glints} Shiny</span>`:'')}
     ${full(id,lit,'stage-art',true)}
     ${credit?`<small class="other-game">${credit} · <span>Preview</span></small>`:''}
   </div>`;
 }
 function tile(id,n){
   const d=Production.defaults(id),lit=galleryShiny&&canShine(id);
   return `<div class="tile dex-tile ${lit?'gleam':''}" style="--tone:${colors[d.type-1]}">
     ${star('p'+id,n)}
     <button data-action="pokemon" data-id="${id}" aria-label="${lit?'Shiny ':''}${n}">
       <span class="dex-no">#${dexNumber(id)} ${lit?glints:''}</span>
       ${full(id,lit,'tile-art')}
       <b>${monName(id)}</b>
       <span class="dex-icons">${sign('type',d.type,22)}${sign('berry',d.berry,22)}${skill(d.mainSkill,21)}</span>
       ${lit&&source(id)?`<small>${source(id)}</small>`:''}
     </button>
   </div>`;
 }
 function profile(id){
   const p=Production.defaults(id), base=Production.profile(id);
   const freq=`${Math.floor(base.seconds/3600)}:${num(Math.floor(base.seconds%3600/60))}:${num(base.seconds%60)}`;
   const cap=window.DEX_PEAKS?.byId[id]?.results?.skill[0]?.skillLevel;
   const spec=Production.specialty(id),mark={Ingredients:'ingredient',Berries:'berry',Skills:'mainSkill',All:'all3'}[spec];
   const effect=cap&&window.BoxSkillText?.describe({id,skillLevel:cap,effectSkillLevel:cap},lang);
   // One row per ingredient lets the reader compare all three unlocks directly.
   const columns=base.slots.map(choices=>new Map(choices));
   const ingredients=new Set(columns.flatMap(col=>[...col.keys()]));
   return `<dl class="dx-facts">
     <div><dt>Specialty</dt><dd><img class="dx-spec ${mark}" src="img/specialty/${mark}.webp" alt=""><span>${spec}</span></dd></div>
     <div><dt>Type</dt><dd>${sign('type',p.type,20)}<span>${BOX_ART.type[p.type]}</span></dd></div>
     <div><dt>Berry</dt><dd>${sign('berry',p.berry,22)}<span>${BOX_ART.berry[p.berry]}</span></dd></div>
   </dl>
   <div class="dx-skill">
     ${skill(p.mainSkill,38)}<div><small>Main Skill</small><strong>${Production.skills[p.mainSkill]}</strong></div>
     ${cap?`<b>MAX Lv. ${cap}</b>`:''}${effect?`<span>${p.mainSkill===1004?(lang==='zh'?'发动所选的主技能。':'Uses the selected Main Skill. '):''}${effect}</span>`:''}
   </div>
   <div class="dx-rates">
     <div>${icon('clock',17)}<span>Base Frequency</span><b>${freq}</b></div>
     <div>${item('ingredient',18)}<span>Base Ingredient Finding</span><b>${base.rate}%</b></div>
   </div>
   <table class="dx-slots" aria-label="Possible ingredients">
    <thead><tr><th scope="col"><span>Ingredients</span> <small>Per help</small></th>${[1,30,60].map(l=>`<th scope="col">Lv. ${l}</th>`).join('')}</tr></thead>
    <tbody>${[...ingredients].map(k=>`<tr><th scope="row"><span>${ing(k)}<span>${food[k-1].name}</span></span></th>
     ${columns.map(col=>col.has(k)?`<td>×${col.get(k)}</td>`:'<td class="dx-na">—</td>').join('')}</tr>`).join('')}</tbody>
   </table>`;
 }
 function progress(records,checked){
   return `<div class="plan-track" aria-hidden="true">${records.map((r,i)=>`<span class="${checked(i)?'finished':''}"></span>`).join('')}</div>`;
 }
 function levelChart(p){
   const levels=[p.level,...[30,50,60].filter(l=>l>p.level)];
   if(levels.length<2)return '';
   const predictions=levels.map(l=>Production.estimate(p,l)?.yields);
   if(predictions.some(y=>!y))return '';
   const foods=[...new Set(p.ingredients)].filter(k=>predictions.some(v=>v[k]));
   const peak=Math.max(1,...predictions.flatMap(s=>Object.values(s)));
   return `<section class="lvl-curve"><h3>Ingredient yield by level</h3>
     <small><span>Local estimate</span> · <span>Per day</span> · <span>Same form, direct gathering only.</span></small>
     <div class="curve-grid" style="--levels:${levels.length}"><span></span>
       ${levels.map(l=>`<b>Lv. ${l}</b>`).join('')}
       ${foods.map(id=>`<span class="curve-item">${ing(id)}<span>${food[id-1].name}</span></span>
       ${predictions.map((entry,j)=>`<span class="curve-value">${entry[id]?qty(entry[id]):'—'}${meter(entry[id]||0,peak,j===0?'':'mint-measure')}</span>`).join('')}`).join('')}
     </div></section>`;
 }
 function statSymbol(key){
   if(key==='EXP')return '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><rect x="1" y="1" width="18" height="18" rx="5" fill="#df9c32"/><path fill="white" d="M10 2.5l4 4h-2v3H8v-3H6z"/><text x="10" y="16" text-anchor="middle" font-size="7.4" font-weight="900" fill="#fff">EXP</text></svg>';
   const k={'Berries':'berry','Berry Strength':'berry','Ingredient Strength':'ingredient','Ingredient Finding':'ingredient',
    'Strength':'strength','Main Skill Chance':'chance','Main Skill Triggers':'skillproc','Helps':'help','Candy':'candy',
    'Main Skill Seed':'mainskillseed','Sub Skill Seed':'subskillseed','Friendship Level':'pokebox','Carry Limit':'pot'}[key];
   return k?item(k,18):key==='Frequency'?icon('clock',16):'';
 }
 document.addEventListener('click',e=>{
   const b=e.target.closest('button[data-form]');
   if(!b||b.disabled)return;
   if(b.dataset.form==='dex'){
     galleryShiny=!galleryShiny;
     try{localStorage.setItem(formKey,galleryShiny?'1':'0')}catch{}
     b.setAttribute('aria-pressed',String(galleryShiny));
     const edge=tools.getBoundingClientRect().bottom;
     const anchor=[...result.querySelectorAll('.dex-tile')].find(el=>el.getBoundingClientRect().bottom>edge);
     const top=anchor?.getBoundingClientRect().top, id=anchor?.lastElementChild.dataset.id;
     render();
     if(anchor)window.scrollBy(0,result.querySelector(`.dex-tile [data-action="pokemon"][data-id="${id}"]`).parentElement.getBoundingClientRect().top-top);
   }else if(b.dataset.form==='one'){
     const prev=b.closest('.sprite-stage'), id=prev.dataset.species;
     const host=prev.closest?.('dialog')||dialog,top=host.scrollTop;
     prev.outerHTML=stage(id,b.getAttribute('aria-pressed')!=='true');
     localize();host.scrollTop=top;
     host.querySelector('[data-form="one"]').focus({preventScroll:true});
   }
 });
 Object.assign(uiText,{
    'Overview':'概览','Berry':'树果','Type':'属性',
    'Show Shiny Pokémon in the Pokédex':'切换图鉴中的异色宝可梦',
    'Preview Shiny form':'预览这只宝可梦的异色形态',
    'Possible ingredients':'可采集的食材','Per help':'每次帮忙的数量',
    'Base Frequency':'基础帮忙间隔','Base Ingredient Finding':'基础食材发现率',
    'Full-body illustrations':'全身图与场景素材',
    'Selected Shiny previews use Pokémon HOME or Pokémon GO art. These images do not indicate availability in Pokémon Sleep.':'部分异色预览使用 Pokémon HOME 或 Pokémon GO 的图片，游戏内是否可获得请以 Pokémon Sleep 为准。',
    'Artwork credits':'图片来源','Team':'配队','Box progress':'Box 培养进度',
    'Ingredient yield by level':'不同等级的食材日产量','Same form, direct gathering only.':'保持当前形态，只计算直接采集。'
 });
 return {full,levelChart,stage,profile,tile,item,candy,skill,statSymbol,meter,progress,dexToggle,canShine,dexNumber,
   get shiny(){return galleryShiny}};
})();
