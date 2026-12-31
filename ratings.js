// Read-only projections of saved RaenonX results. No online rating requests.
window.Ratings=(()=>{
 'use strict';
 // A single set of controls and listeners survives pairing and disconnects.
 // The decrypted fieldbook stays in memory. New measurements travel with the Box.
 let baseData,maxData,finalData,sources,settings,defaults,opts,metrics,levels,swaps;
 let archives,latestDate,csvRowCount,releaseExport;
 let fieldbook,liveHelpers,liveProfiles;
 const berryModes={max:'Berries · Main Skill MAX',evolved:'Final Evolution · MAX',box:'Berries · Box Main Skill'};
 const finalModes={final:'Skills + Ingredients · Final',box:'Skills + Ingredients · Box'};
 const finalGroup=rule=>!!finalData&&['Skills','Ingredients'].includes(rule.specialty);
 const maxLevel=level=>level===50||level===70;
 const showModes=(scenario=opts)=>!!maxData&&maxLevel(+scenario.level)&&['auto','total'].includes(scenario.metric);
 const unlocks=[10,25,50,70,80];
 const layoutKey='my-sleep-dex.box.layout';
 let more=false,layout='cards';
 try{if(localStorage.getItem(layoutKey)==='compact')layout='compact'}catch{}
 const isCompact=()=>layout==='compact';
 const preview=()=>csvRowCount>0&&opts.level!=='now';
 const metricName={total:'Total Strength',berry:'Berry Strength',skill:'Expected skill count',ingA:'Ingredient Count A',ingB:'Ingredient Count B',ingC:'Ingredient Count C'};
 const symbols={total:'strength',berry:'berry',skill:'skillproc',ingA:'ingredient',ingB:'ingredient',ingC:'ingredient',auto:'rank-master'};
 const sortNames={pr:'PR ↓',prasc:'PR ↑',value:'Output ↓',peak:'Species peak ↓',ratio:'% of peak ↓',prgain:'Δ PR · Favorite ↓',gain:'Δ Strength · Favorite ↓',alt:'Berry Finding S advantage ↓'};
 const hasSwap=()=>swaps.some(p=>entry(p).row?.alt);
 const lvName=n=>n==='now'?'Current level':'Lv. '+n;
 const buildFields=['id','nature','mainSkill','type','berry','ribbon','mint','shiny','timesEvolved'];
 const sameSlots=(a,b)=>Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
 const sameBuild=(x,p)=>buildFields.every(k=>x[k]===p[k])&&
   sameSlots(x.ingredients,p.ingredients)&&sameSlots(x.subSkills,p.subSkills);
 function maxAfterSkillChange(p,mode){
   // Only a MAX measurement overrides the imported Main Skill level. Verify
   // the original form and every other input, with one candidate on each side.
   if(mode==='final'){
     if(finalData?.settings?.mainSkillMode?.Skills!=='max'||Production.specialty(p.id)!=='Skills')return;
   }else if(!['max','evolved'].includes(mode)||maxData?.settings?.mainSkillMode!=='max'||
            Production.specialty(p.id)!=='Berries')return;
   const agrees=x=>x.level===p.level&&sameBuild(x,p);
   const archived=sources[mode].filter(agrees);
   if(archived.length!==1)return;
   const [r]=archived,cap=r.maxSkillLevel;
   if(!cap||!Number.isInteger(p.skillLevel)||p.skillLevel<1||p.skillLevel>cap||r.skillLevel>cap)return;
   if(!r.runs.length||r.runs.some(row=>row.skillLevel!==cap||!Number.isFinite(row.value))||
      RatingView.rows(r).length!==r.runs.length)return;
   const live=window.BoxStore?.live?.pokemon?.filter(agrees);
   if(live?.length===1&&live[0].skillLevel===p.skillLevel)return r;
 }
 function match(p,mode='box'){
   // Match the actual helper first. Never infer a rating from an evolved species alone.
   const saved=sources[mode]?.find(x=>x.skillLevel===p.skillLevel&&sameBuild(x,p))??maxAfterSkillChange(p,mode);
   // Keep live results bound to this exact helper. Identical-looking siblings and
   // removed helpers must never inherit observations from a previous Box.
   const live=liveProfiles.get(p)?.[mode];
   let r=live||saved;
   if(!r)return;
   if(mode==='box')return {...r,ratingSettings:baseData.settings,level:p.level,boxNow:r.level===p.level?r.boxNow:undefined};
   if(live&&saved&&live.evolvedId===saved.evolvedId&&live.maxSkillLevel===saved.maxSkillLevel){
     const missing=RatingView.rows(saved).filter(row=>!RatingView.run(live,row));
     r={...live,runs:[...live.runs,...missing]};
   }
   const projected=mode==='evolved'||mode==='final'?{
     id:r.evolvedId,name:r.evolvedName,berry:r.evolvedBerry,mainSkill:r.evolvedMainSkill,type:r.evolvedType,
     // Already fully evolved helpers have just one form, with no evolution arrow.
     evolvedId:r.evolvedId!==r.id?r.evolvedId:undefined
   }:{};
   return {...r,...projected,ratingSettings:live?baseline:(mode==='final'?finalData:maxData).settings,level:p.level,boxNow:undefined,final:mode==='final'};
 }

 // Use the species specialty and actual food IDs, never the Main Skill or elemental type.
 // In incomplete imports the positions of omitted ingredient slots are unknown.
 function plan(p){
   const specialty=Production.specialty(p.id);
   const [a,b,c]=p.ingredients;
   if(specialty==='Berries')return {specialty,primary:'total',strength:true};
   if(specialty==='Skills')return {specialty,primary:'skill',strength:true};
   if(specialty==='Ingredients'&&p.ingredients.length===3&&a&&b){
     return {specialty,primary:a===b?'ingA':'ingB',food:a===b?a:b,aba:a!==b&&a===c};
   }
   return {specialty,primary:'manual'};
 }
 function entry(p,scenario=opts){
   const rule=plan(p),previewing=csvRowCount>0&&scenario.level!=='now',level=previewing?+scenario.level:p.level;
   if(!previewing)return {rule,level};
   const metric=scenario.metric==='auto'?rule.primary:scenario.metric;
   const fav=metric==='total'&&scenario.fav;
   const berry=(showModes(scenario)||scenario.berryMode==='evolved')&&rule.specialty==='Berries';
   const berryMode=berry?(scenario.berryMode==='evolved'&&Production.profile(p.id).evolutionsLeft===0?'max':scenario.berryMode):'box';
   // Each archive has its own skill investment and level coverage. Never fill a
   // missing final-form result with a measurement from the legacy Box.
   const finalMode=finalGroup(rule)?scenario.finalMode:null;
   const record=match(p,finalMode||berryMode);
   const row=record&&RatingView.run(record,{metric,level,fav});
   return {level,rule,metric,fav,record,row,berry,berryMode,finalMode};
 }
 function includes(p,item){
   if(!preview())return true;
   const {row,rule,level}=item;
   if(opts.target!=='any'&&rule.primary!==opts.target)return false;
   if(+opts.min&&(!row||row.pr<+opts.min))return false;
   if(opts.condition==='active'){
     const slot=p.subSkills.indexOf(8);
     return slot>=0&&p.subSkills.length===5&&unlocks[slot]<=level;
   }
   if(opts.condition==='alt')return !!row?.alt;
   if(opts.condition==='exact')return !!row;
   if(opts.condition==='missing')return !row;
   return true;
 }
 function sorts(){
   if(!preview())return {};
   const mixed=opts.metric==='auto',total=opts.metric==='total';
   return Object.fromEntries(Object.entries(sortNames).filter(([key])=>{
     if(key==='alt')return hasSwap();
     if(key==='gain'||key==='prgain')return total;
     if(key==='value'||key==='peak')return !mixed;
     return true;
   }));
 }
 function score(item,sort){
   const {record,row,level}=item;
   if(!row)return -Infinity;
   switch(sort){
     case 'prasc':return -row.pr;
     case 'ratio':return row.peak>0?row.value/row.peak:-Infinity;
     case 'prgain':case 'gain':{
       const regular=RatingView.run(record,{level,metric:'total',fav:false});
       const favorite=RatingView.run(record,{level,metric:'total',fav:true});
       const k=sort==='prgain'?'pr':'value';
       return regular&&favorite?favorite[k]-regular[k]:-Infinity;
     }
     case 'alt':return row.alt?row.value-row.alt.value:-Infinity;
     default:return row[sort]??-Infinity;
   }
 }
 function choices(id,label,map,art=''){
   const entries=Array.isArray(map)?map:Object.entries(map);
   return `<label class="pr-field pr-${id}">${art}<select data-pr-key="${id}" aria-label="${label}" title="${label}">${entries.map(([k,v])=>`<option value="${k}" ${String(opts[id])===k?'selected':''}>${v}</option>`).join('')}</select>${icon('down',15)}</label>`;
 }
 function quickLevels(){
   const pills=['now','50','60','70'];
   if(!pills.includes(opts.level))pills.splice(1,0,opts.level);
   return `<div class="pr-levels seg" role="group" aria-label="Rating level">${pills.map(l=>`<button type="button" data-pr-level="${l}" aria-label="${lvName(l)}" aria-pressed="${opts.level===l}">${l==='now'?'Current':lvName(l)}</button>`).join('')}</div>`;
 }
 function layouts(){
   const button=(key,label,path)=>`<button type="button" data-pr-layout="${key}" aria-label="${label}" title="${label}" aria-pressed="${key===layout}"><svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg></button>`;
   return `<div class="pr-layout seg" role="group" aria-label="Box layout">
     ${button('cards','Card view','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z')}
     ${button('compact','Compact view','M3 4h18v6H3zM3 14h18v6H3zM9 4v6m0 4v6')}
   </div>`;
 }
 const targets={any:'All targets',total:'Berries · Total Strength',skill:'Skills · Main Skill Triggers',ingA:'Ingredients · A',ingB:'Ingredients · B',manual:'Choose manually'};
 function controls(){
   const top=`<div class="pr-controls">${csvRowCount?quickLevels():''}${layouts()}`;
   if(!preview())return top+'</div>';
   const favLabel=opts.fav?'Favorite Berry':'Regular Berry';
   const build={all:'All builds',active:'Berry Finding S active',...(hasSwap()?{alt:'Skill swap tested'}:{}),exact:'Measured only',missing:'Unrated only'};
   const filtered=opts.min!=='0'||opts.condition!=='all'||opts.target!=='any'||(showModes()&&opts.berryMode!==defaults.berryMode)||opts.finalMode!==defaults.finalMode;
   const berryControl=showModes()?choices('berryMode','Berries · Main Skill',berryModes):'';
   const modes=finalData?`<div class="pr-modes">${berryControl}${choices('finalMode','Skills + Ingredients',finalModes)}</div>`:berryControl;
   return top+`<div class="pr-selectors">
     ${choices('metric','Metric',metrics,Visual.item(symbols[opts.metric],18))}
     ${opts.metric==='total'?`<button type="button" class="pr-fav" data-pr-fav aria-label="Favorite Berry" title="${favLabel}" aria-pressed="${opts.fav}">${icon('star',18)}<span>${favLabel}</span></button>`:''}
     <button class="pr-more" data-pr-more aria-controls="pr-advanced" aria-expanded="${more}" aria-label="More filters" title="More filters" data-filtered="${filtered}">
       <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/></svg>
     </button>
   </div>
   <div id="pr-advanced" ${more?'':'hidden'}>
     ${modes}
     ${choices('target','Primary target',targets)}
     ${choices('condition','Build',build)}
     ${choices('min','Minimum PR',{0:'Any PR',80:'PR ≥ 80',90:'PR ≥ 90',95:'PR ≥ 95',98:'PR ≥ 98'})}
     ${choices('level','Level',levels.map(l=>[l,lvName(l)]))}
     <button data-pr-reset>Reset filters</button>
   </div></div>`;
 }
 function metricIcon(p,key){
   const id=key==='ingA'?p.ingredients[0]:key==='ingB'?p.ingredients[1]:null;
   return id?`<img src="img/food/${id}.webp" alt="${YIELDS[id-1].name}" title="${YIELDS[id-1].name}" width="21" height="21">`:Visual.item(symbols[key]||'pokebox',17);
 }
 function hint(p,item){
   const {metric}=item;
   const short={total:'Total Strength',skill:'Main Skill Triggers',ingA:'Ingredient A',ingB:'Ingredient B',manual:'Choose manually'};
   return `<span class="pr-target" title="Not rated">${metricIcon(p,metric)}<span>${short[metric]||metricName[metric]}</span>${metric==='manual'?'':' · —'}</span>`;
 }
 function ratingCard(p,item){
   if(!preview())return '';
   if(item.row)return RatingView.card(item.record,item);
   return opts.metric==='auto'||item.record||item.berry||item.finalMode?hint(p,item):'';
 }
 function ratingInfo(p){
   if(!preview())return '';
   const item=entry(p);
   if(item.berry||item.finalMode){
     const modes=item.berry?berryModes:finalModes;
     item.profiles=Object.fromEntries(Object.keys(modes).map(mode=>[mode,match(p,mode)]).filter(([,r])=>r));
     if(!item.record&&(item.finalMode||Object.keys(item.profiles).length))item.missingMode=modes[item.finalMode||item.berryMode];
   }
   if(item.finalMode)item.renderAdvice=options=>guidance(p,options);
   return item.metric==='manual'?'':RatingView.detail(item.record,item);
 }
 function guidance(p,options=opts){
   if(!preview())return '';
   const rule=plan(p),{primary,food,aba,specialty,strength}=rule;
   const final=finalGroup(rule),historical=final&&options.finalMode==='box';
   return `<div class="pr-advice">
     <span>${specialty?`<b>${specialty} ·</b> `:''}<span>Primary target</span></span>
     <strong>${metricIcon(p,primary)}<span>${metricName[primary]||'Choose manually'}</span>${food?` · ${YIELDS[food-1].name}`:''}</strong>
     ${final?`<small>${historical?'Box ratings use the saved Main Skill level.':specialty==='Skills'?'Final form · Lv. 50 and 70 · Main Skill MAX':'Final form · Lv. 50 and 60 · No extra seeds'}</small>`:''}
     ${strength&&!historical?`<small>${final?'Total Strength and Favorite Berry are available for selected builds and levels.':primary==='skill'?'Also compare Total Strength with and without Favorite Berry.':'Compare with and without Favorite Berry.'}</small>`:''}
     ${aba&&!historical&&+options.level>=60?`<small>${metricIcon(p,final?'ingB':'ingA')}<span>${final?'ABA uses Ingredient Count B only.':'At Lv. 60, A returns in slot 3. Check A too if you need this ingredient.'}</span></small>`:''}
   </div>`;
 }
 const showNum=(v,metric,precision=6)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:precision,minimumFractionDigits:metric==='skill'&&precision>=3?3:0}):'—';
 function focusStat(p,item,sort){
   const {row,metric}=item;
   if(!row)return hint(p,item);
   const label={peak:'Species peak',ratio:'% of peak',alt:'Berry Finding S advantage',gain:'Favorite effect',prgain:'Favorite Δ PR'}[sort];
   const n=label?score(item,sort):row.value;
   const value=sort==='ratio'&&Number.isFinite(n)?showNum(n*100,metric,1)+'%':(['alt','gain','prgain'].includes(sort)&&n>0?'+':'')+showNum(n,metric);
   return `<span class="pr-stat" title="${metricName[metric]}">${label?`<span>${label}</span>`:metricIcon(p,metric)}<b>${value}</b></span>`;
 }
 function tile({p,i,item},sort){
   const {row,level}=item;
   const nature=p.mint?'Neutralizing Mint':p.nature;
   const badge=item.record?.maxSkillLevel?`<span class="pr-max" title="Main Skill MAX">MAX ${item.record.maxSkillLevel}</span>`
     :item.record?.final&&row?`<span class="pr-natural" title="Main Skill">${Visual.item('skillproc',13)}${row.skillLevel}</span>`:'';
   return `<button type="button" class="pr-card" data-box="detail" data-i="${i}">
     <span class="pr-photo">${Visual.full(p.id,p.shiny,'pr-full')}
       <img alt="${BOX_ART.berry[p.berry]}" title="${BOX_ART.berry[p.berry]}" src="img/berry/${p.berry}.webp" width="22" height="22">
     </span>
     <span class="pr-card-body">
       <small>Lv. ${level} ${badge}</small>
       <strong>${item.record?.evolvedId?'→ ':''}${monName(p.id)}${p.shiny?' ✦':''}</strong>
       ${preview()&&p.mint?'<small>Neutralizing Mint</small>':''}
       ${preview()?focusStat(p,item,sort):`<span class="pr-stat">${nature}</span>`}
     </span>
     ${row?RatingView.donut(row.pr,64):`<span class="pr-foods">${p.ingredients.map((id,j)=>`<img width="21" height="21" class="${p.ingredients.length===3&&[1,30,60][j]>level?'off':''}" src="img/food/${id}.webp" title="${YIELDS[id-1].name}" alt="">`).join('')}</span>`}
   </button>`;
 }
 function guide(){
   if(!csvRowCount)return;
   const plans=BoxStore.live.pokemon.map(plan);
   const line=(key,title,subtitle)=>`<button type="button" data-pr-target="${key}">
    ${Visual.item(symbols[key]||'pokebox',23)}<span><strong>${title}</strong><small>${subtitle}</small></span>
    <b>${plans.filter(x=>x.primary===key).length}</b>${icon('down',16)}</button>`;
   show('Rating guide',`<div class="pr-guide">
     <p>Pick a group to filter the full Box by its primary target.</p>
     <div class="pr-rules">
       ${line('total','Berries · Total Strength','Compare with and without Favorite Berry.')}
       ${line('skill','Skills · Expected skill count',finalData?'Final form · Lv. 50 and 70 · Main Skill MAX':'Also compare Total Strength with and without Favorite Berry.')}
       ${line('ingA','Ingredients · Ingredient Count A','Same ingredient in slots 1 and 2 · AAA / AAB')}
       ${line('ingB','Ingredients · Ingredient Count B','Different ingredients in slots 1 and 2 · ABB / ABA / ABC')}
       ${line('manual','Choose manually','All specialty, unknown specialty or missing slots')}
     </div>
     ${maxData?'<p>At Lv. 50 and 70, use More filters to switch Berries between Main Skill MAX, Final Evolution · MAX and the original Box skill level. The arrow marks an evolved preview. Lv. 60 keeps the original ratings.</p>':''}
     ${finalData?`<p>Skills and Ingredients use final forms. In More filters, choose Skills + Ingredients · Box for the original ratings.</p>
     <p>Total Strength and Favorite Berry are available for selected builds and levels.</p>
     <p>Ingredients use the natural Main Skill level at Lv. 50 and 60. ABA uses Ingredient Count B only.</p>`:'<p>For ABA, consider A again at Lv. 60. Skip Ingredient Count C by default.</p>'}
     <p>Only Total Strength uses Favorite Berry. By specialty shows the primary target under regular conditions. A dash means no saved PR for that target.</p>
     <details class="box-fold"><summary><span>Saved rating settings</span> · ${latestDate}</summary>
       ${RatingView.settingsText(settings)}
       <p>PR is a percentile within the species. A PR of 95 does not mean 95% of peak output.</p>
       <p>Past results for other metrics stay available in the metric menu and the full CSV.</p>
     </details>
     <div class="pr-data"><a data-rating-export download="My-Sleep-Dex-PR-${latestDate}.csv">${icon('download',16)}<span>Export all ratings (.csv)</span><span>· ${csvRowCount} <span>rows</span></span></a></div>
   </div>`,Visual.item('rank-master',32));
   // Keep a real link available for the browser's own tap and long-press actions.
   releaseExport?.();
   const link=dialog.querySelector('[data-rating-export]');
   const url=URL.createObjectURL(new Blob(['\uFEFF'+csv()],{type:'text/csv;charset=utf-8'}));
   link.href=url;
   function release(){
     if(releaseExport!==release)return;
     URL.revokeObjectURL(url);
     link.removeAttribute?.('href');
     releaseExport=undefined;
   }
   releaseExport=release;
   dialog.addEventListener('close',release,{once:true});
 }
 // Count and export the same entries, independently of the active filters.
 function* exportRows(r,mode){
   for(const row of RatingView.rows(r)){
     yield [row.level,row.metric,row.fav,row,row];
     if(row.alt)yield [row.level,row.metric,row.fav,row.alt,row,true];
   }
   if(mode==='box'&&r.boxNow)for(const metric of ['total','berry'])for(const fav of [false,true]){
     const value=RatingView.boxValue(r,{level:'now',metric,fav});
     if(Number.isFinite(value))yield [r.level,metric,fav,{value},{},false,r.boxNow.source];
   }
 }
 // Data is supplied after decryption. Check fields that also cross into Box HTML
 // and CSV before installing any of it. Empty or omitted groups are allowed.
 function validate(group){
   if(group==null)return;
   const check=ok=>{if(!ok)throw Error('invalid')};
   const positive=n=>Number.isSafeInteger(n)&&n>0;
   const species=id=>typeof id==='string'&&/^\d+(?:-A\d+)?$/.test(id)&&
     (!window.DEX||window.DEX.some(([key])=>key===id));
   const text=v=>typeof v==='string'&&!/[<>\r\n]/.test(v)&&!/^\s*[=+@-]/.test(v);
   check(Array.isArray(group.records)&&(group.evolved==null||Array.isArray(group.evolved)));
   check(group.date==null||typeof group.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(group.date));
   check(group.source==null||text(group.source));
   const options=group.settings;
   if(options!=null){
     check(typeof options==='object'&&!Array.isArray(options));
     for(const key of ['pool','map','area','event','cooking','inventory','energy','lockedGold','additionalHelpingBonus','collectionSeconds']){
       const value=options[key];
       check(value==null||Number.isFinite(value)||text(value));
     }
     check(options.sleep==null||Array.isArray(options.sleep)&&options.sleep.every(text));
   }
   for(const r of [...group.records,...(group.evolved||[])]){
     check(positive(r?.no)&&species(r.id)&&text(r.name)&&text(r.nature)&&positive(r.level));
     check([r.skillLevel,r.mainSkill,r.type,r.berry].every(positive));
     check(r.maxSkillLevel==null||positive(r.maxSkillLevel));
     check(Array.isArray(r.ingredients)&&r.ingredients.every(positive)&&Array.isArray(r.subSkills)&&r.subSkills.every(positive));
     check(Array.isArray(r.foods)&&r.foods.every(text)&&Array.isArray(r.runs));
     if(r.evolvedId!=null)check(species(r.evolvedId)&&text(r.evolvedName)&&[r.evolvedMainSkill,r.evolvedBerry,r.evolvedType].every(positive));
     for(const row of r.runs){
       check(row&&typeof row.metric==='string'&&Object.hasOwn(metricName,row.metric)&&positive(row.level));
       check(typeof row.fav==='boolean'&&(row.pr==null||Number.isFinite(row.pr)));
       if(row.alt!=null)check(Number.isInteger(row.alt.slot)&&row.alt.slot>=0&&row.alt.slot<r.subSkills.length&&text(row.alt.to)&&text(row.alt.from));
       check(row.verifiedNature==null||/^[A-Za-z]+$/.test(row.verifiedNature)&&typeof row.verifiedNature==='string');
       check(row.skillLevel==null||positive(row.skillLevel));
       check(row.measuredAt==null||text(row.measuredAt));
       for(const k of ['bestSkills','bestFoods'])check(row[k]==null||Array.isArray(row[k])&&row[k].every(text));
     }
   }
 }
 // Only the neutral, verified RaenonX profile is accepted by the collector.
 const baseline=Object.freeze({pool:'Intra-Species',result:'Percentile',lockedGold:0,
   map:'Normal',area:null,event:'Base',camp:false,cooking:'As Filler',inventory:'Normal',
   additionalHelpingBonus:0,collectionSeconds:0,energy:'Optimistic',pityProc:true,
   fullySeeded:false,upgradeSelf:false,subSkillSeeds:0});
 const measured={source:'https://pks.raenonx.cc/en/rating',settings:{...baseline,mainSkillMode:'max'}};
 const speciesNames=Object.fromEntries(window.DEX||[]);
 function liveRecord(p,no,job){
   const {id,nature,level,skillLevel,mainSkill,berry,type,mint,shiny,ribbon,ingredients,subSkills}=p;
   const r={no,id,nature,level,skillLevel,mainSkill,berry,type,mint,shiny,ribbon,ingredients,subSkills,
     name:speciesNames[id],foods:ingredients.map(k=>YIELDS[k-1].name),runs:[],
     originalTimesEvolved:job.timesEvolved-job.additionalEvolutions,timesEvolved:job.timesEvolved};
   if(job.phase!=='P0'||job.id!==id){
     const form=Production.defaults(job.id);
     // Ingredient Draw S retains its recorded variant. Other Main Skills can
     // share a display name while having different effects (fixed or random).
     const draw=id=>[33,36,38].includes(id);
     Object.assign(r,{evolvedId:job.id,evolvedName:speciesNames[job.id],evolvedType:form.type,
       evolvedBerry:form.berry,evolvedMainSkill:draw(mainSkill)&&draw(form.mainSkill)?mainSkill:form.mainSkill});
   }
   return r;
 }
 function projectLive(){
   const records={max:[],evolved:[],final:[]};
   liveProfiles=new WeakMap();
   liveHelpers=window.BoxStore?.live?.pokemon;
   liveHelpers?.forEach((p,index)=>{
     if(!p.ratings||p.ratings.build!==RatingResults.identity(p))return;
     const profiles={};
     for(const {job,rows} of p.ratings.groups){
       const mode=job.phase!=='P0'?'final':job.id===p.id?'max':'evolved';
       const r=profiles[mode]??=liveRecord(p,index+1,job);
       if(job.mainSkillMode==='max')r.maxSkillLevel=rows[0].skillLevel;
       const {metric,fav}=job;
       const unit=metric==='total'?'strength/day':metric==='skill'?'times/day':'ingredients/day';
       for(const row of rows)r.runs.push({...row,metric,fav,unit,verifiedNature:p.mint?'Neutral':p.nature,
         verifiedMint:p.mint,targetFood:job.targetFood?YIELDS[job.targetFood-1].name:undefined});
     }
     liveProfiles.set(p,profiles);
     for(const [mode,r] of Object.entries(profiles))records[mode].push(r);
   });
   return records;
 }
 function install(data){
   const base=data?.RATING_DATA,max=data?.BERRY_MAX_DATA,final=data?.FINAL_RATINGS;
   if(data!=null&&!base&&!max&&!final)throw Error('invalid');
   for(const group of [base,max,final])validate(group);
   if(final?.records.some(r=>!r.evolvedId)||max?.evolved?.some(r=>!r.evolvedId))throw Error('invalid');

   fieldbook=data;
   rebuild(true);
   return window.Ratings;
 }
 function refreshLive(){
   if(liveHelpers!==window.BoxStore?.live?.pokemon)rebuild(false);
 }
 function rebuild(replaceArchive){
   const base=fieldbook?.RATING_DATA,max=fieldbook?.BERRY_MAX_DATA,final=fieldbook?.FINAL_RATINGS;
   const live=projectLive();
   const wasEmpty=!csvRowCount,hadMax=!!maxData,hadFinal=!!finalData;
   // A background measurement can finish while another helper's detail
   // dialog is open. Keep that dialog's independent controls alive.
   if(replaceArchive){
     releaseExport?.();
     RatingView.clear();
   }
   baseData=base;
   maxData=max||((live.max.length||live.evolved.length)?measured:undefined);
   finalData=final||(live.final.length?measured:undefined);
   // Only the original archives participate in the legacy build-matching heuristic.
   sources={box:base?.records||[],max:max?.records||[],evolved:max?.evolved||[],final:final?.records||[]};
   settings=base?.settings||max?.settings||final?.settings||baseline;
   archives=[['box',sources.box,base],['max',sources.max,max],['evolved',sources.evolved,max],['final',sources.final,final]];
   latestDate=[base?.date,max?.date,final?.date].filter(Boolean).sort().at(-1)||'';
   for(const [mode,group] of Object.entries(live)){
     if(!group.length)continue;
     archives.push([mode,group,measured]);
     for(const r of group)for(const row of r.runs){
       const date=row.measuredAt.slice(0,10);
       if(date>latestDate)latestDate=date;
     }
   }
   csvRowCount=archives.reduce((n,[mode,group])=>n+group.reduce((count,r)=>count+Array.from(exportRows(r,mode)).length,0),0);
   if(replaceArchive||wasEmpty&&csvRowCount)window.BoxUI?.invalidate();
   const allRecords=archives.flatMap(([,group])=>group),runs=allRecords.flatMap(RatingView.rows);
   metrics={auto:'By specialty',...Object.fromEntries(Object.entries(metricName).filter(([k])=>runs.some(v=>v.metric===k)||(finalData&&['skill','ingA','ingB','total'].includes(k))))};
   levels=[...new Set([...runs.map(r=>r.level),50,60,70])].sort((a,b)=>a-b).map(String);
   swaps=allRecords.filter(r=>RatingView.rows(r).some(row=>row.alt));
   defaults={level:csvRowCount?'50':'now',metric:'auto',fav:false,min:'0',condition:'all',target:'any',berryMode:maxData?'max':'box',finalMode:finalData?'final':'box'};
   if(replaceArchive)return reset();
   if(wasEmpty&&opts.level==='now')opts.level=defaults.level;
   if(!hadMax&&opts.berryMode==='box')opts.berryMode=defaults.berryMode;
   if(!hadFinal&&opts.finalMode==='box')opts.finalMode=defaults.finalMode;
 }
 function csv(){
   const table=[['Sample','Pokémon','Shiny','Box level','Rating date','Level','Metric','Favorite Berry','Build','Nature','Active Sub Skills','Unlocked Ingredients','Main Skill Lv.','PR','Rank','Pool','Per day','Species peak','Peak nature','Peak Sub Skills','Peak Ingredients','Peak Main Skill Lv.','Source','Box Pokémon','Box Main Skill Lv.','Settings']];
   const hasLive=archives.some(([, ,archive])=>archive===measured);
   if(finalData||hasLive)table[0].push('Unit','Target ingredient','Mint','Good-Night Ribbon','Box Nature');
   if(hasLive)table[0].push('Box Times Evolved','Times Evolved','Rating Target Equivalent');
   for(const [mode,group,archive] of archives)for(const r of group){
      const build={box:'Box',max:'Main Skill MAX',evolved:'Final Evolution · MAX',final:r.maxSkillLevel?'Final Evolution · MAX':'Final Evolution · Natural'}[mode];
      const config=mode==='final'?{...archive.settings,mainSkillMode:r.maxSkillLevel?'max':'natural_after_evolution'}:archive.settings;
      const name=r.evolvedName??r.name,berry=r.evolvedBerry??r.berry;
      for(const [level,metric,fav,obs,peak,swap=false,source=archive.source] of exportRows(r,mode)){
         const subs=r.subSkills.map(id=>BOX_ART.subSkill[id]).filter((_,i)=>unlocks[i]<=level);
         if(swap)subs[obs.slot]=obs.to;
         const food=r.foods.filter((_,i)=>[1,30,60][i]<=level);
         const line=[r.no,name,r.shiny,r.level,obs.measuredAt?.slice(0,10)||archive.date,level,metricName[metric],fav?BOX_ART.berry[berry]:'None',
           swap?'Sub Skill preview':build,obs.verifiedNature??r.nature,subs.join(' / '),food.join(' / '),mode==='box'?r.skillLevel:obs.skillLevel,
           obs.pr,obs.rank,obs.pool,obs.value,peak.peak,peak.bestNature,peak.bestSkills?.join(' / '),peak.bestFoods?.join(' / '),peak.bestSkillLevel,
           source,r.name,r.skillLevel,JSON.stringify(config)];
         if(finalData||hasLive)line.push(obs.unit,obs.targetFood??r.foods[{ingA:0,ingB:1,ingC:2}[metric]],obs.verifiedMint??r.mint,r.ribbon,r.nature);
         if(hasLive)line.push(r.originalTimesEvolved,r.timesEvolved,obs.equivalent);
         table.push(line);
      }
   }
   const cell=field=>{
     let value=String(field??'');
     if(typeof field==='string'&&/^\s*[=+@-]/.test(value))value="'"+value;
     return '"'+value.replaceAll('"','""')+'"';
   };
   return table.map(row=>row.map(cell).join(',')).join('\r\n');
 }
 function reset(){opts={...defaults};more=false}
 function set(key,val){
   if(key==='layout'){
     layout=val;
     try{localStorage.setItem(layoutKey,layout)}catch{}
     return;
   }
   opts[key]=val;
   if(key==='metric'&&val!=='total')opts.fav=false;
   if(opts.condition==='alt'&&!hasSwap())opts.condition='all';
 }
 function refresh(selector){
   toolbar();render();
   document.querySelector(selector)?.focus({preventScroll:true});
 }
 document.addEventListener('change',e=>{
   const key=e.target.dataset.prKey;
   if(!key)return;
   set(key,e.target.value);refresh(`[data-pr-key="${key}"]`);
 });
 document.addEventListener('click',e=>{
   const el=e.target.closest('[data-pr-fav],[data-pr-reset],[data-pr-level],[data-pr-more],[data-pr-layout],[data-pr-guide],[data-pr-target]');
   if(!el)return;
   if(el.hasAttribute('data-pr-guide'))return guide();
   if(el.hasAttribute('data-pr-target')){
     const {level,berryMode,finalMode}=opts;
     dialog.close();Box.reset();state.q='';
     opts.level=level;opts.berryMode=berryMode;opts.finalMode=finalMode;opts.target=el.dataset.prTarget;more=true;
     return refresh('[data-pr-key="target"]');
   }
   if(el.hasAttribute('data-pr-more')){
      more=!more;
      el.setAttribute('aria-expanded',String(more));
      document.getElementById('pr-advanced').hidden=!more;
      return;
   }
   if(el.hasAttribute('data-pr-reset')){
      opts={...defaults,level:opts.level};
      refresh('[data-pr-reset]');
   }else if(el.hasAttribute('data-pr-layout')){
      set('layout',el.dataset.prLayout);refresh(`[data-pr-layout="${layout}"]`);
   }else if(el.hasAttribute('data-pr-level')){
      set('level',el.dataset.prLevel);refresh(`[data-pr-level="${opts.level}"]`);
   }else{
      set('fav',!opts.fav);refresh('[data-pr-fav]');
   }
 });
 Object.assign(uiText,{
 'By specialty':'按专长','Rating guide':'评分规则','Primary target':'主指标','Card view':'卡片视图','Compact view':'紧凑视图','Box layout':'宝可梦盒视图',
 'All builds':'全部配置','All targets':'全部主指标','Choose manually':'手动选择','Unrated only':'仅看未评分','Saved rating settings':'评分设置',
 'Pick a group to filter the full Box by its primary target.':'点选一组，按主指标筛选整个宝可梦盒。',
 'Compare with and without Favorite Berry.':'比较卡比兽是否喜欢该树果时的表现。',
 'Also compare Total Strength with and without Favorite Berry.':'也可比较卡比兽是否喜欢该树果时的总能量。',
 'Same ingredient in slots 1 and 2 · AAA / AAB':'前两槽食材相同 · AAA / AAB',
 'Different ingredients in slots 1 and 2 · ABB / ABA / ABC':'前两槽食材不同 · ABB / ABA / ABC',
 'All specialty, unknown specialty or missing slots':'专长为「全部」、专长未知或食材槽位不完整',
 'Berries · Main Skill':'树果 · 主技能','Berries · Box Main Skill':'树果 · Box 主技能等级',
 'Skills + Ingredients':'技能与食材专长','Skills + Ingredients · Final':'技能与食材专长 · 最终进化','Skills + Ingredients · Box':'技能与食材专长 · Box 原评分',
 'Skills and Ingredients use final forms. In More filters, choose Skills + Ingredients · Box for the original ratings.':'技能与食材专长默认显示最终进化形态。在「更多筛选」选择「技能与食材专长 · Box 原评分」可查看历史实测。',
 'Total Strength and Favorite Berry are available for selected builds and levels.':'部分个体和等级另有总能量与喜欢的树果评分。',
 'Ingredients use the natural Main Skill level at Lv. 50 and 60. ABA uses Ingredient Count B only.':'食材专长测 Lv. 50 和 60，主技能使用自然等级。ABA 只测食材 B 的数量。',
 'ABA uses Ingredient Count B only.':'ABA 只测食材 B 的数量。',
 'Box ratings use the saved Main Skill level.':'宝可梦盒历史评分沿用存档时的主技能等级。',
 'Final form · Lv. 50 and 70 · Main Skill MAX':'最终形态 · Lv. 50 和 70 · 主技能满级',
 'Final form · Lv. 50 and 60 · No extra seeds':'最终形态 · Lv. 50 和 60 · 不额外投入种子',
 'Expected skill count':'预计主技能发动次数','Ingredient Count A':'食材 A 数量','Ingredient Count B':'食材 B 数量','Ingredient Count C':'食材 C 数量',
 'Total Strength':'总能量','Total strength':'总能量','Main Skill Triggers':'主技能发动次数','Ingredient A':'食材 A','Ingredient B':'食材 B','Ingredient C':'食材 C',
 'Skills · Main Skill Triggers':'技能专长 · 主技能发动次数','Ingredients · A':'食材专长 · A','Ingredients · B':'食材专长 · B',
 'Skills · Expected skill count':'技能专长 · 预计主技能发动次数','Berries · Total Strength':'树果专长 · 总能量',
 'Ingredients · Ingredient Count A':'食材专长 · 食材 A 数量','Ingredients · Ingredient Count B':'食材专长 · 食材 B 数量',
 'Final Evolution · MAX':'最终进化 · MAX',
 'At Lv. 50 and 70, use More filters to switch Berries between Main Skill MAX, Final Evolution · MAX and the original Box skill level. The arrow marks an evolved preview. Lv. 60 keeps the original ratings.':'Lv. 50 和 70 可在「更多筛选」为 Berries 选择 Main Skill MAX、最终进化 · MAX 或宝可梦盒原技能等级。箭头表示进化预览。Lv. 60 沿用原评分。',
 'For ABA, consider A again at Lv. 60. Skip Ingredient Count C by default.':'ABA 在 Lv. 60 后可补看食材 A。默认不评食材 C 的数量。',
 'At Lv. 60, A returns in slot 3. Check A too if you need this ingredient.':'Lv. 60 第三槽又会产出 A。若需要这种食材，可以补看 A。',
 'Only Total Strength uses Favorite Berry. By specialty shows the primary target under regular conditions. A dash means no saved PR for that target.':'仅总能量比较是否有卡比兽喜欢的树果加成。按专长显示常规条件下的主指标。横线表示该指标暂无实测 PR。',
 'Past results for other metrics stay available in the metric menu and the full CSV.':'其他指标的历史评分保留在指标菜单和完整 CSV 里。',
 'Export all ratings (.csv)':'导出全部评分 (.csv)','Reset filters':'重置筛选','More filters':'更多筛选','Build':'配置','Minimum PR':'最低 PR','Any PR':'不限 PR','Berry Finding S active':'已解锁树果数量 S','Skill swap tested':'已测替换技能','Measured only':'仅看有评分','Output ↓':'产出 ↓','Species peak ↓':'同种最高产出 ↓','% of peak ↓':'达成率 ↓','Δ PR · Favorite ↓':'Δ PR · 偏好 ↓','Δ Strength · Favorite ↓':'Δ 能量 · 偏好 ↓','Berry Finding S advantage ↓':'BFS 优势 ↓','Favorite effect':'偏好增益','Favorite Δ PR':'偏好 Δ PR','Berry Finding S advantage':'BFS 优势','Metric':'指标','rated':'已有 PR','rows':'行','No island':'无营地奖励','Per day':'每日','Level':'等级','Box build':'宝可梦盒配置','Candy & Seeds':'糖果与技能种子',
 'PR is a percentile within the species. A PR of 95 does not mean 95% of peak output.':'PR 是同种宝可梦中的百分位。PR 95 和达到巅峰产出的 95% 是两个不同的概念。'
 });
 window.applyPrivateRatings=install;
 install(null);
 return Object.freeze({
   scenario(input){Object.assign(opts,input)},
   setLayout:value=>set('layout',value),
   match,plan,entry,includes,sorts,score,isCompact,preview,controls,tile,ratingCard,ratingInfo,guidance,csv,get csvRowCount(){return csvRowCount},reset,refreshLive});
})();
