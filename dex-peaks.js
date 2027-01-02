// Offline Pokédex projections. The data, rank cache and filters never read Box builds.
window.DexPeaks=(()=>{
 'use strict';
 const data=window.DEX_PEAKS;
 if(data?.version!==1||!data.byId)return;
 const {levels,byId}=data;
 const mewData=window.DexMew?.bySkill;
 const mewSkills=[5,2,6,10,7,4,8,13,11,9,1001,20].filter(k=>mewData?.[k]);
 // Expand Mew only in rankings. Its National Dex number, star and gallery
 // entry stay shared; each copied skill has distinct builds and outputs.
 const catalog=window.DEX.flatMap(([id])=>id==='151'&&mewSkills.length
   ?mewSkills.map(mewSkill=>({id,mewSkill})):[{id}]);
 const source=(id,mewSkill)=>mewSkill?mewData[mewSkill]:byId[id];

 const picker=window.DexPickers;
 const active=()=>location.hash.split('/')[0]==='#dex-rankings';
 const resetFilters=()=>({metric:'regular',ingredient:'ingA',output:'skill',berry:null,skills:new Set(),level:70,specialty:'any',final:false});
 let filters=resetFilters();
 function enter(){
   // The preview can link straight to the skill or ingredient tab.
   const [,metric,output]=location.hash.split('/');
   if(!active()||!Object.hasOwn(symbols,metric))return;
   filters.metric=metric;
   if(metric==='skill'&&Object.hasOwn(picker.outputs,output))filters.output=output;
 }
 function updateLink(){
   if(typeof history==='undefined'||!active())return;
   const {metric,output}=filters;
   const fragment=metric==='regular'?'':`/${metric}`+(metric==='skill'&&output!=='skill'?'/'+output:'');
   history.replaceState(history.state,'','#dex-rankings'+fragment);
 }
 const choices={regular:'Regular',favorite:'Favorite',skill:'Main Skill Triggers',ingA:'Ingredient A',ingB:'Ingredient B'};
 const special={any:'All specialties',Berries:'Berries',Skills:'Skills',Ingredients:'Ingredients',All:'All'};
 const symbols={regular:'strength',favorite:'berry',skill:'skillproc',ingredient:'ingredient'};
 const noteText={
   versatile:'Mew uses Versatile with Charge Strength M, whose effect caps at Lv. 7. The ingredient targets are Fancy Egg and Fiery Herb.',
   'bad-dreams':'Darkrai targets Bean Sausage and Rousing Coffee. The model excludes the Energy lost by teammates.',
   copy:'Activations count toward triggers. Output excludes random or copied skill effects.',
   stockpile:'Stockpile uses the zero-stack value for each activation.',
   followup:'Each activation has a one-in-five chance to target this Pokémon. Only its own extra triggers count.',
   helper:'Extra Helpful has a one-in-five chance to target Jolteon. For Moomoo Milk at Lv. 60, the RaenonX rating and production pages show different baseline values. This model follows the rating page.',
   team:'Team effects use a fixed lineup. Actual results depend on teammates.',
   partner:'Plus and Minus use their base effect without a partner bonus.',
   conditional:'The model estimates conditional effects using fixed averages.'
 };
 const strengthFormat=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const display=(value,key)=>key==='skill'?value.toFixed(3):strengthFormat.format(value);
 const foodMetric=k=>k==='ingA'||k==='ingB';
 const target=()=>filters.metric==='ingredient'?filters.ingredient:filters.metric==='skill'?filters.output:filters.metric;
 const unit=k=>k==='skill'?'Main Skill Triggers / day':foodMetric(k)||k==='ingredient'?'Ingredients / day':'Strength / day';
 const svg=path=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
 const medal=svg('M7 4h10v5a5 5 0 0 1-10 0zM7 6H3c0 4 1 6 5 6m9-6h4c0 4-1 6-5 6m-4 2v5m-4 1h8');
 const grid=svg('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z');
 const sprite=(folder,id,size=20)=>`<img src="img/${folder}/${id}.webp" alt="" width="${size}" height="${size}" loading="lazy">`;
 function tabs(){
   return `<div class="dp-pages cx-rail" role="group" aria-label="Pokédex views">
     <a href="#dex" ${active()?'':'aria-current="page"'}>${grid}Gallery</a>
     <a href="#dex-rankings" ${active()?'aria-current="page"':''}>${medal}Rankings</a></div>`;
 }


 const isEffect=k=>k!=='skill'&&Object.hasOwn(picker.outputs,k);
 const effectNames=key=>picker.outputs[key][0];
 const effectUnits=key=>isEffect(key)?`<span>${effectNames(key)}</span> <span>${key==='tasty'||key==='zone'?'pp / day':'/ day'}</span>`:unit(key);
 // Rank before display rounding. The underlying result keeps the index of
 // the trigger-optimal build even when the sorted value is a secondary effect.
 const rankCache=new Map();
 const effectCache=new Map();
 function outputs(id,i,mewSkill){
   const key=id+'/'+i+'/'+(mewSkill||'');
   if(!effectCache.has(key)){
     const {value,skillLevel}=source(id,mewSkill).results.skill[i];
     effectCache.set(key,DexSkillOutput.calculate(id,value,skillLevel,mewSkill));
   }
   return effectCache.get(key);
 }
 function ranking(key,level){
   const code=key+'/'+level;
   if(rankCache.has(code))return rankCache.get(code);
   const i=levels.indexOf(level),rows=[];
   const derived=isEffect(key);
   for(const item of catalog){
     const {id,mewSkill}=item;
     const results=source(id,mewSkill)?.results;
     if(!results)continue;
     let metric=derived?'skill':key;
     if(!Object.hasOwn(choices,metric)){
       metric=['ingA','ingB'].find(k=>results[k]?.[i]?.food===Number(key));
       if(!metric)continue;
     }
     const base=results[metric]?.[i];
     if(!Number.isFinite(base?.value))continue;
     const result=derived?{...base,value:outputs(id,i,mewSkill)[key]}:base;
     if(!Number.isFinite(result.value))continue;
     rows.push({...item,metric,result});
   }
   rows.sort((a,b)=>b.result.value-a.result.value);
   rows.forEach((r,j)=>r.rank=j&&r.result.value===rows[j-1].result.value?rows[j-1].rank:j+1);
   rankCache.set(code,rows);
   return rows;
 }
 const button=(key,value,html,selected)=>`<button type="button" data-dp="${key}" data-value="${value}" aria-pressed="${selected}">${html}</button>`;
 function controls(){
   return `<section class="dp-controls" data-toolbar-extra aria-label="Ranking filters">
     <div class="dp-goals" role="group" aria-label="Daily output">${Object.entries(symbols).map(([key,symbol])=>
       button('goal',key,Visual.item(symbol,24)+(key==='skill'?'Main Skill':key==='ingredient'?'Ingredient Count':
        `<span class="dp-total"><span>${choices[key]}</span><small>Total Strength</small></span>`),key===filters.metric)).join('')}</div>
     <div class="dp-options"><div class="dp-levels cx-rail" role="group" aria-label="Level">${levels.map(l=>button('level',l,'Lv. '+l,l===filters.level)).join('')}</div>
       ${button('final','on',icon('check',16)+'Fully Evolved',filters.final)}</div>
     ${picker.specialties(filters.specialty)}
     ${picker.pickers(filters)}
   </section>`;
 }
 function skillRules(){
   return `<p>Outputs use the highest expected trigger count at each level and a max Main Skill. Strength from Main Skills excludes Berries, dishes and indirect team gains. Random effects use their expected values.</p>
    <p>Energy Recovery is shown before Nature modifiers and Energy caps. Total Energy Recovery includes the user and four teammates. The model assumes one species of the relevant type and no partner bonus. Moonlight counts self recovery only.</p>
    <p>Berry Count includes Berries gathered by all five helpers. Lunar Blessing and Draco Meteor use one species here and five on the Total Strength rankings.</p>
    <p>Pot capacity and percentage points (pp) are gross additions before caps or resets. Skill checks are opportunities. Unknown copied effects are excluded. Mew with Metronome retains its triggers and Versatile candy.</p>`;
 }
 function explanation(showSkills=filters.metric==='skill'){
   return `<details class="dp-about"><summary>${icon('info',17)}How it works</summary>
     <div><p>Each rank compares the best daily output of each form in the local model. Box PR compares individuals within one species.</p>
     ${mewSkills.length?'<p>Each of Mew’s twelve skill choices ranks separately. Select Versatile for all twelve or choose a specific skill. A star saves Mew across all choices.</p>':''}
     <p>Total Strength includes Berry Strength, cooking and applicable Main Skills. Favorite applies the Favorite Berry bonus. Main Skill Triggers is the expected number of activations.</p>
     <p>Ingredient A is the first ingredient. Ingredient B is the alternative at Lv. 30. Counts include matching unlocked slots and applicable Main Skills. Choose an ingredient to compare both sources.</p>
     <p>Total Strength and skill rankings use the maximum Main Skill level. Ingredient A and B use the natural Main Skill level, including active Skill Level Up bonuses.</p>
     <p>Excludes Area Bonuses, event bonuses, the Good Camp Ticket, the Good-Night Ribbon and Sub Skill Seeds. A diamond marks a special skill assumption. Open a build to see the details.</p>
     ${showSkills?skillRules():''}
     <p>Ranking uses unrounded values. Ties share a rank. Search and filters keep the overall ranks.</p></div>
   </details>`;
 }

 function skillSummary(id,i,key,mewSkill){
   const entries={skill:source(id,mewSkill).results.skill[i].value,...outputs(id,i,mewSkill)};
   const keys=Object.keys(entries).filter(k=>k!==key&&k!=='self'&&k!=='team'&&!(k==='heal'&&(key==='self'||key==='team')));
   if(!keys.length)return '<span class="dp-unknown">Variable effect</span>';
   return keys.map(k=>`<span class="dp-token">${picker.iconFor(k,16)}<span>${effectNames(k)}</span><b>${display(entries[k],k)}${k==='tasty'||k==='zone'?' pp':''}</b></span>`).join('');
 }
 function rankRow({id,mewSkill,metric,result:r,rank},max){
   const {type,berry,mainSkill}=Production.defaults(id),specialty=Production.specialty(id);
   const kind=foodMetric(metric),warn=source(id,mewSkill).notes?.length>0,skill=metric==='skill';
   const sk=mewSkill||mainSkill;
   const output=kind?food[r.food-1].name:skill?Production.skills[sk]:BOX_ART.berry[berry];
   const title=bookText(output)+(skill?' · MAX Lv. '+picker.ceiling(sk):'');
   const item=kind?sprite('food',r.food,23):skill?Visual.skill(sk,23):sprite('berry',berry,23);
   const key=skill?filters.output:metric;
   return `<div class="dp-row" data-rank="${rank}">
     <button type="button" class="dp-open${skill?' dp-skillrow':''}" data-action="pokemon" data-id="${id}"${mewSkill?` data-mew-skill="${mewSkill}"`:''}>
       <span class="dp-place">${rank}</span>
       <span class="dp-id">${Visual.full(id,Visual.shiny,'dp-art',rank<=4)}
         <span><b>${bookText(monName(id))}</b><small>#${Visual.dexNumber(id)} ${sprite('type',type,17)}
         <span class="dp-class">${special[specialty]}</span>${warn?'<span class="dp-diamond" title="Special skill assumption" role="img" aria-label="Special skill assumption">◆</span>':''}</small></span>
       </span>
       <span class="dp-item" title="${title}" aria-label="${title}">${item}<span>${bookText(output)}${skill?' '+picker.levelTag(sk):''}</span></span>
       <span class="dp-number"><strong>${display(r.value,key)}</strong>${Visual.meter(r.value,max)}</span>
       ${mewSkill&&!skill?`<span class="dp-mew-row">${Visual.skill(sk,18)}<span>${bookText(Production.skills[sk])}</span>${picker.levelTag(sk)}</span>`:''}
       ${skill?`<span class="dp-yields">${skillSummary(id,levels.indexOf(filters.level),key,mewSkill)}</span>`:''}
     </button>
     ${star('p'+id,names[id])}
   </div>`;
 }
 function board(shown){
   const ids=new Set(shown.map(([id])=>id));
   const rows=ranking(target(),filters.level);
   const berryMode=filters.metric==='regular'||filters.metric==='favorite';
   const filtered=rows.filter(({id,mewSkill})=>ids.has(id)&&
     (!filters.skills.size||filters.skills.has(picker.skillKey(id,mewSkill))||(mewSkill&&filters.skills.has('1004')))&&
     (!berryMode||!filters.berry||String(Production.defaults(id).berry)===filters.berry)&&
     (filters.specialty==='any'||Production.specialty(id)===filters.specialty)&&
     (!filters.final||!Production.profile(id).evolutionsLeft));
   const middle=filters.metric==='ingredient'?'Ingredient':filters.metric==='skill'?'Main Skill':'Berry';
   const heading=filters.metric==='skill'?effectUnits(filters.output):unit(filters.metric);
   const empty=()=>filters.skills.size?'<div class="dp-empty"><b>No matching Pokémon</b><button type="button" data-dp="remove-skills">Clear skill selection</button><button data-action="reset">Show all</button></div>':blank(state.dexFavorites&&!state.q?'Star Pokémon to save them here.':'No matching Pokémon');
   return controls()+`<section class="dp-board" aria-label="Theoretical rankings">
     <div class="dp-title"><h2>Theoretical rankings</h2><small aria-live="polite">${filtered.length} / ${rows.length}</small>${explanation()}</div>
     ${filtered.length?`<div class="panel">
       <div class="dp-listhead"><span>#</span><span>Pokémon</span><span>${middle}</span><span>${heading}</span></div>
       ${filtered.map(row=>rankRow(row,rows[0].result.value)).join('')}
     </div>`:empty()}
   </section>`;
 }
 const stats={speed:'Speed of Help',ingredient:'Ingredient Finding',mood:'Energy Recovery',exp:'EXP Gains',mainSkill:'Main Skill Chance'};
 function nature(build){
   const effect=Production.natureEffects(build);
   return `<span class="dp-nature"><b>${bookText(build.nature)}</b>${!effect?.up?'':['up','down'].map(direction=>{
     const key=effect[direction];
     const label=(direction==='up'?'↑ ':'↓ ')+stats[key];
     return `<span class="cx-effect cx-effect-${direction}" role="img" aria-label="${label}" title="${label}">${sprite('specialty',key,16)}${direction==='up'?'↑':'↓'}</span>`;
   }).join('')}</span>`;
 }
 function buildPanel(id,key,i,mewSkill){
   const {results,builds,notes}=source(id,mewSkill),list=results[key],entry=list[i];
   if(!entry)return '<small>Build unavailable</small>';
   const build=builds[entry.build],level=levels[i],skill=mewSkill||Production.defaults(id).mainSkill;
   // A shared build may include a locked Lv. 60 ingredient or Lv. 70 Sub Skill.
   const shared=levels.filter((_,j)=>list[j]?.build===entry.build),last=shared.at(-1);
   const choicesBySlot=Production.profile(id).slots;
   const slots=build.foods.slice(0,last<60?2:3).map((ingredient,j)=>{
     const name=bookText(food[ingredient-1].name),unlock=[1,30,60][j];
     const count=new Map(choicesBySlot[j]).get(ingredient);
     return `<span class="dp-food ${unlock>level?'dp-later':''}" title="${name}">
       <small>Lv. ${unlock}</small><span>${sprite('food',ingredient,24)}<b>×${count}</b></span><span>${name}</span>
     </span>`;
   }).join('');
   const subs=build.subs.slice(0,last<70?3:4).map((id,j)=>{
     const color=id<=5||id===8?'gold':[6,9,11,12,14].includes(id)?'gray':'blue';
     return `<span class="dp-sub ${j===3&&level<70?'dp-later':''}"><span class="dp-${color}">${sprite('subSkill',id,21)}</span>
       ${bookText(BOX_ART.subSkill[id])}${j===3?'<small>Lv. 70</small>':''}</span>`;
   }).join('');
   const other=foodMetric(key)?results[key==='ingA'?'ingB':'ingA']?.[i]:null;
   const sibling=other&&builds[other.build];
   const sameCore=sibling&&sibling.nature===build.nature&&
     build.subs.slice(0,level<70?3:4).every(k=>sibling.subs.slice(0,level<70?3:4).includes(k));
   const bothBerries=(key==='regular'||key==='favorite')&&results.regular[i].build===results.favorite[i].build;
   const assumptions=(notes||[]).map(n=>{
     if(n!=='team')return n;
     if([1008,1009].includes(skill))return 'partner';
     if([1002,1012].includes(skill))return 'followup';
     if(id==='135'&&key==='ingA')return 'helper';
     return n;
   });
   return `<div class="dp-build">
      <div class="dp-shared">${medal}<b>${shared.length===1?'Best at':'Shared best'}</b><span>Lv. ${shared.join(' · ')}</span></div>
      <div class="dp-identity">${nature(build)}<span>${Visual.skill(skill,22)}<span>${mewSkill?'Effective':'Main Skill'}</span> Lv. ${mewSkill?Math.min(entry.skillLevel,mewData[mewSkill].cap):entry.skillLevel}${foodMetric(key)?'':' <b class="dp-max">MAX</b>'}</span></div>
      <div class="dp-subs">${subs}</div>
      <div class="dp-foods">${slots}</div>
      ${mewSkill?'<small>Ingredient A targets Fancy Egg. Ingredient B targets Fiery Herb.</small>':''}
      ${bothBerries?'<small>This build also tops the other berry setting at this level.</small>':''}
      ${sameCore?'<small>A and B share the same nature and active Sub Skills at this level.</small>':''}
      ${last>level?'<small>Faded slots unlock at a higher level.</small>':''}
    </div>
    ${assumptions.map(n=>`<small class="dp-note"><span class="dp-diamond">◆</span><span>${noteText[n]||'Special skill assumption'}</span></small>`).join('')}`;
 }

 function skillOutputs(id,i,selected,mewSkill){
   const quantities={skill:source(id,mewSkill).results.skill[i].value,...outputs(id,i,mewSkill)};
   const main=mewSkill||Production.defaults(id).mainSkill;
   const note=({1005:'Moonlight counts self recovery only.',16:'Disguise allows one Great Success per day.',21:'Berry Count assumes one same-type species.',37:'Berry Count assumes one same-type species.'})[main];
   const title=mewSkill?'':`<div class="dp-skill-head">${Visual.skill(main,21)}<span>${bookText(Production.skills[main])}</span>${picker.levelTag(main)}</div>`;
   return `<div class="dp-effects">${title}
    <div class="dp-effect-list">${Object.entries(quantities).map(([k,value])=>button('effect',k,
     `${picker.iconFor(k,17)}<span>${effectNames(k)}</span><b>${display(value,k)}${k==='tasty'||k==='zone'?' pp':''}</b>`,selected===k)).join('')}</div>
    ${note?`<small>${note}</small>`:''}
    ${quantities.heal?'<small>Energy Recovery before Nature modifiers and Energy caps. Total includes self and teammates.</small>':''}
    </div>`;
 }
 function mewPicker(skill,versatile){
   const {cap,rate}=mewData[skill];
   const options=mewSkills.map(k=>`<option value="${k}"${k===skill?' selected':''}>${bookText(Production.skills[k])} · MAX Lv. ${mewData[k].cap}</option>`);
   return `<div class="dp-mew">
     <label class="dp-mew-pick">
       ${Visual.skill(skill,22)}<b>${bookText(Production.skills[skill])}</b>${picker.levelTag(skill)}${icon('down',17)}
       <select data-dp="mew-skill" aria-label="Choose Mew’s Main Skill">${options.join('')}</select>
     </label>
     <div class="dp-mew-level"><span><span>Versatile</span> Lv. ${versatile}${versatile<8?' / 8':''}</span>
       <span>→ <span>Effective</span> Lv. ${Math.min(versatile,cap)}</span>
       <span><span>Base rate</span> ${+(rate*100).toFixed(2)}%</span></div>
   </div>`;
 }
 function detail(id,key,index,chosen,mewSkill){
   id=String(id);
   mewSkill=id==='151'&&mewSkills.length?(mewSkills.includes(+mewSkill)?+mewSkill:mewData[2]?2:mewSkills[0]):undefined;
   const species=source(id,mewSkill);
   if(!species)return '';
   const {results}=species;
   const fromBoard=state.page==='dex'&&active();
   const match=row=>row.id===id&&row.mewSkill===mewSkill;
   const boardKey=fromBoard?ranking(target(),filters.level).find(match)?.metric:null;
   const specialty=Production.specialty(id);
   key=key||boardKey||({Ingredients:'ingA',Skills:'skill'}[specialty]||'regular');
   const i=index??levels.indexOf(fromBoard?filters.level:key==='ingA'?60:70);
   const r=results[key]?.[i];
   // A newly selected variant may not produce the previously selected effect.
   // Return to its trigger count instead of retaining an unrelated rank.
   let rankKey=key==='skill'&&chosen?chosen:boardKey===key?target():key;
   if(isEffect(rankKey)&&!Number.isFinite(outputs(id,i,mewSkill)[rankKey]))rankKey='skill';
   const heading=foodMetric(key)&&r
     ?'<span>'+bookText(food[r.food-1].name)+'</span> · <span>'+(rankKey===key?choices[key]:'All sources')+'</span>'
     :isEffect(rankKey)?effectNames(rankKey):({regular:'Total Strength (Regular)',favorite:'Total Strength (Favorite)',skill:'Main Skill Triggers'}[key]||choices[key]);
   return `<section class="dp-detail" aria-label="Strongest builds" data-species="${id}" data-metric="${key}" data-level="${i}" data-output="${rankKey}"${mewSkill?` data-mew-skill="${mewSkill}"`:''}>
    <div class="dp-title"><h3>Daily output</h3><small>Theoretical</small></div>
    ${mewSkill?mewPicker(mewSkill,r.skillLevel):''}
    <div class="dp-goals" role="group" aria-label="Daily output">${Object.entries(choices).map(([k,label])=>{
      const ingredient=foodMetric(k)&&results[k]?.[i]?.food;
      const art=ingredient?sprite('food',ingredient,24):Visual.item(symbols[k]||'ingredient',24);
      const text=ingredient?bookText(food[ingredient-1].name):k==='skill'?'Skills':label;
      return button('metric',k,art+'<span>'+text+'</span>',k===key);
    }).join('')}</div>
    <div class="dp-caption"><b>${heading}</b><span>${isEffect(rankKey)?rankKey==='tasty'||rankKey==='zone'?'pp / day':'Per day':unit(key)}</span></div>
    <div class="dp-values" role="group" aria-label="Level">${levels.map((level,j)=>{
      const hit=ranking(rankKey,level).find(match),row=hit?.result,rank=hit?.rank;
      return button('result',j,`<span>Lv. ${level}</span><strong>${row?display(row.value,rankKey):'—'}</strong>${rank?`<small><span>Rank</span> #${rank}</small>`:''}`,i===j);
    }).join('')}</div>
    ${key==='skill'?skillOutputs(id,i,rankKey,mewSkill):''}
    ${buildPanel(id,key,i,mewSkill)}
    ${explanation(key==='skill')}
   </section>`;
 }
 function refresh(ref){
   render();
   document.querySelector(ref)?.focus?.({preventScroll:true});
 }
 function changeDetail(control,dp,value){
   const panel=control.closest('.dp-detail');
   const {species,metric,level,output,mewSkill}=panel.dataset;
   const host=control.closest('dialog')||dialog,top=host.scrollTop;
   panel.outerHTML=detail(species,dp==='metric'?value:metric,dp==='result'?+value:+level,
     dp==='effect'?value:dp==='metric'?undefined:output,dp==='mew-skill'?value:mewSkill);
   localize();
   host.scrollTop=top;
   const focus=dp==='mew-skill'?'select[data-dp="mew-skill"]':`[data-dp="${dp}"][aria-pressed="true"]`;
   host.querySelector(focus)?.focus({preventScroll:true});
 }
 document.addEventListener('change',e=>{
   if(e.target.dataset?.dp==='mew-skill')changeDetail(e.target,'mew-skill',e.target.value);
 });
 document.addEventListener('click',e=>{
   const b=e.target.closest('button[data-dp]');
   if(!b)return;
   const {dp,value}=b.dataset;
   if(picker.handle(dp,value,filters))return;
   if(dp==='metric'||dp==='result'||dp==='effect'){
     changeDetail(b,dp,value);
     return;
   }

   let focus=`[data-dp="${dp}"][data-value="${value}"]`;
   if(dp==='goal')filters.metric=value;
   else if(dp==='level')filters.level=+value;
   else if(dp==='final')filters.final=!filters.final;
   else if(dp==='specialty')filters.specialty=filters.specialty===value?'any':value;
   else if(dp==='remove-skills'){filters.skills.clear();focus='[data-dp=picker][data-value=skills]'}
   else if(['output','ingredient','berry','apply-skills'].includes(dp)){
     if(dp!=='apply-skills')filters[dp]=dp==='berry'&&value==='any'?null:value;
     if(dialog.open)dialog.close();
     focus=`[data-dp=picker][data-value=${dp==='apply-skills'?'skills':dp}]`;
   }else return;
   if(dp==='goal'||dp==='output')updateLink();
   refresh(focus);
 });
 Object.assign(uiText,{
   'Variable effect':'效果不固定',
   'Total Strength':'总能量','Choose Mew’s Main Skill':'选择梦幻的主技能','Effective level':'生效等级','Effective':'生效','Base rate':'基础触发率',
   'Ingredient A targets Fancy Egg. Ingredient B targets Fiery Herb.':'食材 A 的目标是特选蛋，食材 B 的目标是火辣香草。',
   'Each of Mew’s twelve skill choices ranks separately. Select Versatile for all twelve or choose a specific skill. A star saves Mew across all choices.':'梦幻的 12 种技能分别排名。选择十项全能可查看全部，也可按具体技能筛选。收藏对所有梦幻共用。',
   'Per day':'每日产出',
   '/ day':'/ 日',
   'pp / day':'百分点 / 日',
   'No matching Pokémon':'没有符合的宝可梦',
   'Clear skill selection':'清除技能筛选',
   'Moonlight counts self recovery only.':'月光只计入确定的自身回复。',
   'Disguise allows one Great Success per day.':'画皮每天至多漂亮成功一次。',
   'Berry Count assumes one same-type species.':'树果数量按队中只有一种对应属性的宝可梦计算。',
   'Energy Recovery before Nature modifiers and Energy caps. Total includes self and teammates.':'总回复为自身与队友之和，未计入性格修正和活力上限。',
   'Outputs use the highest expected trigger count at each level and a max Main Skill. Strength from Main Skills excludes Berries, dishes and indirect team gains. Random effects use their expected values.':'各等级用满级主技能和发动次数最高的配置计算。直出能量仅统计技能直接增加的能量。随机效果取期望值。',
   'Energy Recovery is shown before Nature modifiers and Energy caps. Total Energy Recovery includes the user and four teammates. The model assumes one species of the relevant type and no partner bonus. Moonlight counts self recovery only.':'总回复为自身和四名队友的标称回复之和，未计性格和活力上限。按一种同属性宝可梦、无搭档加成计算。月光只计自身回复。',
   'Berry Count includes Berries gathered by all five helpers. Lunar Blessing and Draco Meteor use one species here and five on the Total Strength rankings.':'技能树果统计五名成员合计获得的颗数。新月祈祷和流星群在此按一种同属性宝可梦计算，总能量榜沿用五种的配置。',
   'Pot capacity and percentage points (pp) are gross additions before caps or resets. Skill checks are opportunities. Unknown copied effects are excluded. Mew with Metronome retains its triggers and Versatile candy.':'扩锅格数和概率增加的百分点（pp）按每日累计，未扣除上限或重置。技能判定表示额外发动机会。无法确定的复制效果不计入产出。梦幻选择挥指时仍计入发动次数和十项全能带来的糖果。',
   'Compare the strongest builds for each Pokémon and its forms.':'比较每种宝可梦及其不同形态的最强配置。',
   'Gallery':'图鉴总览','Rankings':'排行榜','Pokédex views':'图鉴视图','Ranking filters':'排名筛选',
   'Theoretical rankings':'理论排行榜','Daily output':'每日产出','Regular':'一般树果','Favorite':'喜欢的树果','Main Skill Triggers':'主技能发动次数','Main Skill':'主技能','Ingredient Count':'食材数量',
   'Total Strength (Regular)':'总能量（一般树果）','Total Strength (Favorite)':'总能量（喜欢的树果）','Build unavailable':'暂无可用配置',
   'Ingredient A':'食材 A','Ingredient B':'食材 B','Ingredients / day':'每日食材数量','Strength / day':'每日能量','Main Skill Triggers / day':'每日主技能发动次数',
   'All sources':'A/B 合榜',
   'All specialties':'全部专长','Skills':'技能','Berries':'树果','Specialty':'专长',
   'Fully Evolved':'最终进化','Strongest builds':'最强配置','Theoretical':'理论值','How it works':'计算说明',
   'Best at':'最强等级','Shared best':'共用最强配置','Special skill assumption':'特殊技能假设',
   'A and B share the same nature and active Sub Skills at this level.':'当前等级的 A 和 B 共用性格和已解锁的副技能。',
   'This build also tops the other berry setting at this level.':'在此等级，这套配置同时适用于一般树果和喜欢的树果。',
   'Faded slots unlock at a higher level.':'浅色槽位在更高等级解锁。',
   'Each rank compares the best daily output of each form in the local model. Box PR compares individuals within one species.':'排名按本地模型中各形态的最高日产出比较。宝可梦盒中的 PR 比较同种宝可梦。',
   'Total Strength includes Berry Strength, cooking and applicable Main Skills. Favorite applies the Favorite Berry bonus. Main Skill Triggers is the expected number of activations.':'总能量包含树果、料理和适用的主技能。选择「喜欢的树果」时计入卡比兽喜欢的树果加成。主技能发动次数为预计值。',
   'Ingredient A is the first ingredient. Ingredient B is the alternative at Lv. 30. Counts include matching unlocked slots and applicable Main Skills. Choose an ingredient to compare both sources.':'A 是第一种食材，B 是第二槽可选的另一种食材。产量包含已解锁槽位和技能掉落中的目标食材。指定一种食材可合并 A、B 两类来源进行比较。',
   'Total Strength and skill rankings use the maximum Main Skill level. Ingredient A and B use the natural Main Skill level, including active Skill Level Up bonuses.':'总能量、技能次数和技能产出按满级主技能计算。食材 A/B 榜使用自然成长的技能等级，计入已解锁的技能等级提升副技能。',
   'Excludes Area Bonuses, event bonuses, the Good Camp Ticket, the Good-Night Ribbon and Sub Skill Seeds. A diamond marks a special skill assumption. Open a build to see the details.':'不计营地奖励、活动加成、好露营券、睡饱饱奖章或副技能种子的效果。菱形标记表示有特殊技能假设，点开配置可查看。',
   'Ranking uses unrounded values. Ties share a rank. Search and filters keep the overall ranks.':'用未取整的数值排名，同分并列。搜索和筛选保留原排名。',
   [noteText.versatile]:'梦幻的十项全能选择能量填充 M，效果上限为 Lv. 7，食材目标为特选蛋和火辣香草。',
   [noteText['bad-dreams']]:'达克莱伊以豆制肉和醒脑咖啡豆为目标，未扣除队友损失的活力。',
   [noteText.copy]:'计入主技能发动次数，产出未计入随机或复制的技能效果。',
   [noteText.stockpile]:'蓄力按每次触发时的零层数值计算。',
   [noteText.followup]:'每次发动有五分之一的概率选中自己。额外发动次数只计自身收益。',
   [noteText.helper]:'帮手支援按五分之一的概率选中自己计算。RaenonX 的单只评分与产出榜对 Lv.60 哞哞鲜奶基础产量的计算有差异，这里采用单只评分的口径。',
   [noteText.team]:'团队效果按固定阵容计算，实际效果随队友变化。',
   [noteText.partner]:'正电和负电使用基础效果，未计入搭档加成。',
   [noteText.conditional]:'此技能的条件效果按固定平均值估算。'
 });
 for(const [en,zh] of Object.entries({'Speed of Help':'帮忙速度','Ingredient Finding':'食材发现率','Energy Recovery':'活力回复量','EXP Gains':'EXP获得量','Main Skill Chance':'主技能发动几率'})){
   for(const sign of ['↑ ','↓ '])uiText[sign+en]=sign+zh;
 }
 return Object.freeze({active,enter,tabs,ranking,board,detail,reset(){filters=resetFilters();updateLink()}});
})();
