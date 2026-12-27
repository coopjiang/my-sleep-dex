window.Box=(()=>{
'use strict';
const store=BoxStore, art=BOX_ART, skills=Production.skills;
const get=()=>store.live, list=()=>get().pokemon;
const defaults=()=>list().some(p=>!p.stats)?'local':'stats';
let tab='all', order=null, filter=0, source=defaults(), sourceSelected=false, minimum=0, pending=null;
const boxSorts={level:'Level ↓',dex:'National Dex ↑',name:'A–Z',order:'Box order',strength:'Strength ↓',yield:'Daily yield ↓'};
function boxOrder(){
  if(order&&(Object.hasOwn(boxSorts,order)||Object.hasOwn(Ratings.sorts(),order)))return order;
  return Ratings.preview()&&list().some(p=>Ratings.entry(p).record)?'pr':'level';
}
const tabsBox={all:'All',shiny:'Shiny',candy:'Candy',bag:'Bag'};
const palette=['#b6b8a8','#f49b6d','#70b3e4','#f1c549','#82be70','#6dcfd3','#e38a74','#be89cc','#ddb36c','#a5a1ee','#f589ad','#aec55b','#c4ab71','#9684c8','#8091e0','#a39b99','#9bbac1','#e59ac8'];
const unlocks=[10,25,50,70,80], steps=[1,30,60];
const special='Only the supplied slots are shown. Missing slot positions are unknown.';
const notes='Direct gathering only. Energy stays above 80 with immediate collection. Includes personal bonuses. Excludes teammates, events, inventory limits and Main Skill drops.';
const localInfo='Your Box stays in this browser unless you enable Box sync. Download a backup before clearing site data.';
const syncing=()=>window.BoxSyncUI?.enabled()===true;
const manualSync=()=>window.BoxSync?.getState().connected&&!syncing();
const warning='Game Data Sync can access your game account. My Sleep Dex only checks the DB header and never uploads your file.';
const invalid='Check the level, slots and skill selections.';

const skillsName=id=>skills[id]||art.mainSkill[id];
const action=(key,i='')=>`data-box="${key}" data-i="${i}"`;
const colorFor=(kind,id)=>kind==='subSkill'?(id<=5||id===8?'gold':([6,9,11,12,14].includes(id)?'silver':'blue')):kind==='mainSkill'?'main':'';
const artPic=(kind,id,size=24)=>kind==='mainSkill'&&!art[kind]?.[id]?Visual.skill(id,size):art[kind]?.[id]?`<img class="${colorFor(kind,id)}" src="img/${kind}/${id}.webp" width="${size}" height="${size}" title="${art[kind][id]}" alt="${art[kind][id]}" loading="lazy">`:'';
const portrait=(p,size=74)=>p.shiny?Visual.full(p.id,true,'mon alt-mon',false,size):`<img class="mon" alt="" src="img/dex/${p.id}.webp" width="${size}" height="${size}" decoding="async" loading="lazy">`;
const opt=(id,label,sel)=>`<option value="${id}" ${String(id)===String(sel)?'selected':''}>${label}</option>`;
const select=(id,title,values,sel)=>`<select aria-label="${title}" id="${id}">${Object.entries(values).map(([k,v])=>opt(k,v,sel)).join('')}</select>`;
const button=(k,label,glyph='',style='btn',i='')=>`<button type="button" class="${style}" ${action(k,i)}${k==='io'||k==='add'?` title="${label}" aria-label="${label}"`:''}>${glyph?icon(glyph,17):''}<span>${label}</span></button>`;
const group=(values,key,k)=>`<div class="seg">${Object.entries(values).map(([v,n])=>`<button ${action(k,v)} aria-pressed="${key===v}">${n}</button>`).join('')}</div>`;
const family=id=>get().candy.find(c=>c.family.includes(id));
const count=id=>family(id)?.count;
const familyValue=(id,key)=>(key==='candy'?count(id):get().friendship[id])??'—';
const familyStat=(id,key)=>`<span data-family-stat="${key}" data-id="${id}">${familyValue(id,key)}</span>`;
function refreshFamilyStats(host){
 for(const node of host.querySelectorAll('[data-family-stat]')){
   node.textContent=familyValue(node.dataset.id,node.dataset.familyStat);
 }
}
const boxNumber=i=>String(i+1).padStart(3,'0');
const identity=i=>`Nº ${boxNumber(i)}`;
const meta=(label,value,artwork=Visual.statSymbol(label))=>`<div><small>${artwork}<span>${label}</span></small><b>${value??'—'}</b></div>`;
const note=s=>`<p class="box-note">${s}</p>`;
function reset(){filter=0;order=null;tab='all';Ratings.reset();window.BoxUI?.reset()}
function boxToolbar(){
  const have=list().length>0;
  if(state.page==='box'){
    if(location.hash==='#box/ratings')history.replaceState(null,'','#box');
    window.BoxSyncUI?.mount(tools);
    if(window.BoxUI)return BoxUI.toolbar(tab);
    const inBox=tab==='all'||tab==='shiny';
    tools.innerHTML=group(tabsBox,tab,'tab')+search(inBox?'Pokémon, skill, nature or ingredient':tab==='bag'?'Search ingredients':'Search Pokémon')+
      (inBox?select('bx-berry','Berry',{0:'All Berries',...art.berry},filter)+select('bx-order','Sort',{...Ratings.sorts(),...boxSorts},boxOrder()):'')+
      (inBox?button('add','Add','plus'):'')+button('io','Import / Export','upload','btn primary');
    $('#lead').innerHTML=have?`${list().length} Pokémon · ${new Set(list().map(p=>p.id)).size} <span>forms</span> · ${list().filter(p=>p.shiny).length} Shiny`:'Browse your Pokémon, their skills and daily production.';
  }
  if(state.page==='ingredients'&&have){
    const options={stats:'RaenonX · Box',local:'Local estimate',archive:'Saved stages'};
    if(source==='archive')tools.insertAdjacentHTML('afterbegin',group(options,source,'source'));
    else {
      tools.innerHTML=group(options,source,'source')+
        (source==='local'?select('bx-min','Minimum level',{0:'Current',30:'Min Lv. 30',50:'Min Lv. 50',60:'Min Lv. 60'},minimum):'')+
        search('Search ingredient or Pokémon')+`<button class="btn starred" data-action="favorites" aria-pressed="${state.fav}">${icon('star')} Saved</button>`;
    }
  }
  if(state.page==='training'&&have)tools.querySelector('.seg').insertAdjacentHTML('afterbegin',`<button data-action="track" data-id="3" aria-pressed="${state.track===3}">Box · Lv. 50</button>`);
  if(state.page==='box'||isRanking()&&state.page==='ingredients')$('.about').innerHTML=icon('cal',18)+`<span>${have?get().date:'Local'}</span>`+icon('info',17);
}
function searchable(p,original){
  // A Mint changes the effective nature for a rating, not the nature in the Box.
  const mint=p.mint?'Neutralizing Mint '+uiText['Neutralizing Mint']:'';
  return [names[p.id],p.id,p.nature,original.nature,mint,art.berry[p.berry],art.type[p.type],skillsName(p.mainSkill),
    ...p.ingredients.map(f=>food[f-1].name),...p.subSkills.map(s=>art.subSkill[s])].join(' ');
}
function card({p,i,item}){
  const sub=p.subSkills.length===5,lv=item.level;
  const max=item.record?.maxSkillLevel,evolved=item.record?.evolvedId;
  const skillLevel=item.record?.final?item.row?.skillLevel:p.skillLevel;
  const label=(max?` · Main Skill MAX ${max}`:'')+(item.row?` · ${item.row.metric} PR ${item.row.pr}`:'');
  return `<button class="box-card" style="--tone:${palette[p.type-1]}" ${action('detail',i)} aria-label="${names[p.id]} Lv. ${lv} ${p.nature}${p.mint?' · Neutralizing Mint':''}${label}${p.shiny?' Shiny':''}">
    <span class="portrait">${artPic('type',p.type,21)}<span class="level">Lv. ${lv}</span>${p.shiny?'<span class="spark" title="Shiny">✦</span>':''}${portrait(p,90)}<span class="fruit">${artPic('berry',p.berry,29)}</span></span>
    <b>${evolved?'→ ':''}${monName(p.id)}</b><small><span>${p.mint?'Neutralizing Mint':p.nature}</span></small>
    <span class="eats">${p.ingredients.map((f,j)=>`<span class="${p.ingredients.length===3&&steps[j]>lv?'off':''}">${ing(f)}</span>`).join('')}<em></em>${artPic('mainSkill',p.mainSkill,24)}${max?`<small class="pr-max" title="Main Skill MAX">MAX ${max}</small>`:`<small>Lv. ${skillLevel??'—'}</small>`}</span>
    <span class="talents">${p.subSkills.map((s,j)=>`<span class="${sub&&unlocks[j]>lv?'off':''}">${s===null?'—':artPic('subSkill',s,21)}</span>`).join('')}</span>${Ratings.ratingCard(p,item)}</button>`;
}
function view(){
  if(tab==='candy')return candyList();
  if(tab==='bag')return inventory();
  if(!list().length)return `<section class="panel empty">${Visual.full(25,false,"empty-art")}<h2>Your Box is ready</h2>${note('Import a My Sleep Dex backup or add your first Pokémon.')}${button('io','Import / Export','upload','btn primary')}${button('add','Add Pokémon','plus')}</section>`;
  if(window.BoxUI)return BoxUI.view();
  const total=p=>Object.values(p.stats?.yields||{}).reduce((a,b)=>a+b,0);
  const rows=list().map((helper,i)=>{
    const item=Ratings.entry(helper),form=item.record;
    // Keep the actual Box index and stats, even when displaying a projected species.
    const p=form?.evolvedId||form?.final?{...helper,id:form.id,type:form.type,berry:form.berry,mainSkill:form.mainSkill,
      nature:item.row?.verifiedNature??helper.nature}:helper;
    return {p,i,item};
  }).filter(({p,i,item})=>(tab!=='shiny'||p.shiny)&&(!filter||filter===p.berry)&&
    matches(searchable(p,list()[i])+(item.record?.evolvedId?' '+names[list()[i].id]:'')+' '+identity(i)+' #'+boxNumber(i))&&Ratings.includes(p,item));
  const sort=boxOrder();
  if(sort==='dex'){
    // Regional and event forms share the displayed species' National Dex number.
    for(const r of rows)r.dexNumber=Number(Visual.dexNumber(r.p.id));
    rows.sort((a,b)=>a.dexNumber-b.dexNumber||a.i-b.i);
  }else if(Object.hasOwn(Ratings.sorts(),sort)){
    for(const r of rows)r.score=Ratings.score(r.item,sort);
    // Ties keep Box order. Saved builds missing this measurement follow the measured ones.
    rows.sort((a,b)=>b.score-a.score||Number(!!b.item.record)-Number(!!a.item.record)||a.i-b.i);
  }else{
    rows.sort((a,b)=>({order:0,name:names[a.p.id].localeCompare(names[b.p.id]),level:b.p.level-a.p.level,
      strength:(b.p.stats?.strength??-1)-(a.p.stats?.strength??-1),yield:total(b.p)-total(a.p)})[sort]||a.i-b.i);
  }
  const compact=Ratings.isCompact(),preview=Ratings.preview();
  const caption=`<div class="box-caption"><span>${rows.length}${rows.length<list().length?` / ${list().length}`:''} Pokémon${preview?` · ${rows.filter(r=>r.item.row).length} <span>rated</span>`:''}</span>
    ${preview?`<button data-pr-guide>${icon('info',16)}<span>Rating guide</span></button>`:'<a href="#ingredients"><span>Ingredient Leaders</span> →</a>'}</div>`;
  return Ratings.controls()+caption+(rows.length?
    `<div class="${compact?'pr-grid':'box-grid'}">${rows.map(r=>compact?Ratings.tile(r,sort):card(r)).join('')}</div>`:blank('No matching Pokémon'));
}
function candyList(){
 const rows=get().candy.map((c,i)=>({c,i})).filter(({c})=>matches(c.family.map(id=>names[id]).join(' '))).sort((a,b)=>(b.c.count??-1)-(a.c.count??-1));
 if(!get().candy.length)return note('No Candy inventory in this backup.');
 return `<div class="box-caption"><span>${rows.length} <span>Candy families</span></span><span>Friendship Level</span></div><div class="bag-grid candy-grid">${rows.map(({c,i})=>`<button ${action('family',i)}>${pic(c.family[0])}<span><b>${monName(c.family[0])} Candy</b><small>${c.family.map(id=>`<span title="${names[id]}">${pic(id)}${get().friendship[id]??'–'}</span>`).join('')}</small></span><strong>${Visual.candy(c.family[0],22)}${c.count==null?'—':fmt(c.count)}</strong>${c.count==null?'':Visual.meter(c.count,rows[0].c.count,'candy-measure')}</button>`).join('')}</div>`;
}
function inventory(){
 const quantities=Object.values(get().inventory);
 return `<div class="box-caption"><span><span>Ingredient Inventory</span> · <span id="stock-count">${quantities.length}</span> / ${food.length}</span><strong>Σ ${quantities.length?fmt(quantities.reduce((s,x)=>s+x,0)):'—'}</strong></div>`+note('Stock is optional. An empty field means unknown. Team simulations keep zero starting ingredients.')+
 `<form id="bag-form"><div class="bag-grid">${food.map(f=>`<label ${!matches(f.name)?'hidden':''}>${ing(f.id)}<b>${f.name}</b>${Visual.meter(get().inventory[f.id]||0,Math.max(1,...quantities),'mint-measure')}<input type="number" min="0" max="1000000" inputmode="numeric" placeholder="—" name="${f.id}" value="${get().inventory[f.id]??''}"></label>`).join('')}</div><div class="form-actions">${button('save-bag','Save changes','check','btn primary')}</div></form>`;
}
const helperName=id=>lang==='zh'&&window.BoxNames?.mon(id)||monName(id);
function familyDetail(i){
 const c=get().candy[i];
 show(helperName(c.family[0])+(lang==='zh'?'的糖果':' Candy'),`<form id="family-form" class="bxform"><label><span class="owned-label">${Visual.candy(c.family[0],22)}<span>Owned</span></span><input type="number" name="candies" inputmode="numeric" min="0" max="10000000" value="${c.count??''}" placeholder="—"></label><h3>Friendship Level</h3>${c.family.map(id=>`<label class="friend-row">${Visual.full(id,false,'family-art')}<span>${helperName(id)}</span><input type="number" name="friend-${id}" inputmode="numeric" min="0" max="1000000" value="${get().friendship[id]??''}" placeholder="—"></label>`).join('')}<div class="form-actions">${button('save-family','Save changes','check','btn primary',i)}</div></form>`,pic(c.family[0]));
}
function yieldRows(s,local=false){
 if(!s)return '';
 const peak=Math.max(1,...Object.values(s.yields));
 return `<div class="bx-yields">${Object.entries(s.yields).map(([id,n])=>`<button ${action(local?'local-ranking':'stat-ranking',id)}>${ing(id)}<span>${food[id-1].name}${Visual.meter(n,peak)}</span><b>${qty(n)}</b></button>`).join('')}</div>`;
}
function ratingHistory(i){
 const p=list()[i],rating=Ratings.ratingInfo(p);
 if(!window.BoxRatingPanel)return rating+Ratings.guidance(p);
 // Keep saved comparisons and skill swap details available on demand.
 if(!rating||!['box','max','evolved','final'].some(mode=>Ratings.match(p,mode)))return '';
 return `<details class="box-fold"><summary>${Visual.item('rank-master',21)}<span>Rating history</span></summary>${rating}${Ratings.guidance(p)}</details>`;
}
function detail(i){
 if(window.BoxDetail&&window.BoxUI?.detailContext)return BoxDetail.open(i);
 records(i);
}
function records(i,secondary=false){
 const p=list()[i], e=Production.estimate(p), st=p.stats;
 const panel=!secondary&&window.BoxUI?.ratingDetail?.(i);
 const history=ratingHistory(i);
 const vals=[['Ingredient Rate',st&&st.ingredientRate!=null?st.ingredientRate+'%':null],['Skill Rate',st&&st.skillRate!=null?st.skillRate+'%':null],['Strength',st?.strength?.toLocaleString('en-US')],['Berries',st?.berries],['Berry Strength',st?.berryStrength],['Ingredient Strength',st?.ingredientStrength],['Skill triggers',st?.triggers],['Frequency',st?.frequency],['Helps',st?.helps],['Carry Limit',st?.carry]];
 const top=secondary?`<div class="bd-return">${button('back','Back','','textBtn',i)}</div>`:
 `${Visual.stage(p.id,p.shiny,false)}<div class="profileline"><strong>Lv. ${p.level}</strong>${button('edit','Edit','','textBtn',i)}</div>
 <div data-rating-summary="${i}">${panel||''}</div>${window.BoxUI?.projectionDetail?.(i)||''}`;
 show(helperName(p.id),`${top}
 ${window.AutoRate?.panel(i)||''}
 <div data-ar-report="${i}">${history}</div>
 <details class="box-fold" ${secondary||panel||history?'':'open'}><summary>${Visual.item('pokebox',21)}<span>Box build</span> · Lv. ${p.level}</summary>
 <div class="bxfacts"><span>${artPic('type',p.type)}${art.type[p.type]}</span><span>${artPic('berry',p.berry)}${art.berry[p.berry]}</span><span>${p.nature}${p.mint?' · <span>Neutralizing Mint</span>':''}</span>${p.ribbon?`<span>${artPic('ribbon',p.ribbon)}${p.ribbon}</span>`:''}</div>
 <div class="skill-line">${Visual.skill(p.mainSkill,34)}<b>${skillsName(p.mainSkill)}</b><strong>Lv. ${p.skillLevel}</strong></div>
 <div class="bx-slots">${p.ingredients.map((id,j)=>`<div class="${p.ingredients.length===3&&steps[j]>p.level?'locked':''}"><small>${p.ingredients.length===3?'Lv. '+steps[j]:'—'}</small>${ing(id)}<b>${food[id-1].name}${e?' ×'+e.counts[j]:''}</b></div>`).join('')}</div>
 <div class="bx-sub">${p.subSkills.map((s,j)=>`<div class="${p.subSkills.length===5&&unlocks[j]>p.level?'locked':''}">${artPic('subSkill',s,23)}<span>${art.subSkill[s]??'—'}</span><small>${p.subSkills.length===5?'Lv. '+unlocks[j]:'—'}</small></div>`).join('')}</div>
 ${p.ingredients.length!==3||p.subSkills.length!==5?note(special):''}
 </details>
 ${st?`<details class="box-fold"><summary>${Visual.item('strength',21)}<span>Imported Box stats</span> · <span>Per day</span></summary>${panel||history?note('These values retain the original Box settings. Compare builds using the ratings above.'):''}${yieldRows(st)}<div class="bx-metrics">${vals.filter(v=>v[1]!=null).map(v=>meta(...v)).join('')}</div></details>`:''}
 ${e?`<details class="box-fold"><summary>${Visual.item('ingredient',21)}<span>Ingredient gathering</span></summary>${yieldRows(e,true)}${Visual.levelChart(p)}${note(notes)}</details>`:''}
 <details class="box-fold"><summary>${Visual.candy(p.id,21)}<span>Candy &amp; Seeds</span></summary>
 <div class="bx-metrics bg">${meta('Candy',familyStat(p.id,'candy'),Visual.candy(p.id,16))}${meta('Friendship Level',familyStat(p.id,'friendship'))}${meta('EXP',p.exp)}${meta('Main Skill Seed',p.mainSeeds)}${meta('Sub Skill Seed',p.subSeeds)}</div>
 ${note('A dash means no value was supplied. Skill Level does not reveal how many Seeds were used.')}</details>
 <div class="form-actions">${family(p.id)?button('family','Candy','','btn',get().candy.indexOf(family(p.id))):''}<button class="btn" data-action="pokemon" data-id="${p.id}" data-shiny="${p.shiny}">Pokédex</button>${button('edit','Edit','','btn primary',i)}</div>`);
}
function related(id){
 const helpers=list().map((p,i)=>({p,i})).filter(v=>v.p.id===id);
 return (helpers.length?'<h3>Pokémon Box</h3>':'')+helpers.map(({p,i})=>`<button class="jump" ${action('detail',i)}>${portrait(p,40)}<b>Lv. ${p.level} · ${p.nature}</b></button>`).join('')+
  (family(id)?`<button class="jump" ${action('family',get().candy.indexOf(family(id)))}>${Visual.candy(id,22)}<span>Candy · ${familyStat(id,'candy')}</span><span>Friendship Level · ${familyStat(id,'friendship')}</span></button>`:'');
}

const isRanking=()=>list().length>0&&source!=='archive';
function archive(){return list().length&&archiveData?note(bookText(archiveData.labels.savedOnly)):''}
function credits(){
 return `<h3>Pokémon Box</h3>${note(localInfo)}${note(warning)}${note(notes)}
 <a href="https://pks.raenonx.cc/en/team/box" rel="noreferrer" target="_blank">RaenonX Pokébox</a> ·
 <a href="https://github.com/nitoyon/pokesleep-tool" rel="noreferrer" target="_blank">nitoyon/pokesleep-tool</a> ·
 <a href="pokesleep-tool-LICENSE.md">MIT License</a>`;
}
function score(r){
 return `${portrait(r.p,49)}<span><b>${monName(r.p.id)}</b><small>Lv. ${r.level} · ${r.p.nature}</small></span><strong>${qty(r.value)}</strong>`;
}
function ranking(){
 const {groups,count}=store.rank(list(),source,minimum);
 const peak=Math.max(1,...groups.map(g=>g.rows[0]?.value||0));
 const visible=groups.filter(f=>(!state.fav||memory.stars.includes('f'+f.id))&&matches(f.name+' '+f.rows.map(r=>names[r.p.id]).join(' ')));
 const info=source==='stats'?'RaenonX values from the imported Box. Only direct ingredient drops are ranked.':notes;
 return `<div class="box-caption"><span>${count} / ${list().length} Pokémon · <span>Per day</span></span>${button('csv','Export CSV','download','textBtn')}</div>${note(info)}
 ${count<list().length?note('Records missing these values are excluded.'):''}
 ${source==='local'&&minimum?note('Minimum level only. Higher levels and current evolutions are preserved.'):''}
 ${!visible.length?blank('No matching ingredients'):`<div class="panel bx-ranks">${visible.map(f=>`<div><button class="bx-leader" ${action('rank',f.id)}>
 <span class="f-name">${ing(f.id)}<b>${f.name}</b></span>
 ${f.rows.length?`<span class="winner">${score(f.rows[0])}${Visual.meter(f.rows[0].value,peak)}</span><span class="runner">${f.rows.slice(1,4).map(r=>portrait(r.p,36)).join('')}<small>×${f.rows.length}</small></span>`:'<span class="muted">No reported yield</span>'}
 </button>${star('f'+f.id,f.name)}</div>`).join('')}</div>`}`;
}
function openRank(id,mode=source,min=minimum){
 if(mode==='archive')mode='stats';
 const g=store.rank(list(),mode,min).groups[id-1];
 show(g.name,`<p><span>${mode==='stats'?'RaenonX · Box':'Local estimate'}</span> · ${mode==='local'&&min?'Min Lv. '+min+' · ':''}<span>Per day</span></p>
 ${g.rows.map((r,j)=>`<button class="winner placed" ${action('detail',r.index)} style="--part:${100*r.value/g.rows[0].value}%"><small>${j+1}</small>${score(r)}</button>`).join('')||note('No reported yield')}`,ing(id));
}
function growth(){
 const rows=list().map((p,i)=>{
   if(p.level>=50)return null;
   const now=Production.estimate(p),target=Production.estimate(p,50);
   if(!now||!target)return null;
   const diff=Object.entries(target.yields).map(([k,y])=>({k,d:y-(now.yields[k]||0),y})).sort((a,b)=>b.d-a.d)[0];
   return {p,i,...diff};
 }).filter(r=>r&&r.d>0).sort((a,b)=>b.d-a.d);
 return note('Largest gain in one ingredient at Lv. 50. Each Pokémon keeps its current form. Candy cost and losses in other ingredients are not scored.')+note(notes)+
 `<div class="panel bx-ranks">${rows.map(({p,i,k,d,y})=>`<div><button class="bx-leader growing" ${action('detail',i)}>${Visual.meter(d,rows[0].d,'mint-measure')}
 <span class="winner">${portrait(p,50)}<span><b>${monName(p.id)}</b><small>Lv. ${p.level}</small></span></span>
 <span class="f-name">${ing(k)}<span>${food[k-1].name}<small>${qty(y-d)} → ${qty(y)}</small></span></span><strong>+${qty(d)}</strong></button></div>`).join('')||note('No reported yield')}</div>`;
}
function download(name,content,type){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function exportCsv(){
 const cells=[['Ingredient','Rank','Box','Pokémon','Level','Nature','Per day','Source','Date']];
 for(const g of store.rank(list(),source,minimum).groups)
   g.rows.forEach((r,i)=>cells.push([g.name,i+1,r.index+1,names[r.p.id],r.level,r.p.nature,qty(r.value),source==='stats'?'RaenonX':'Local',get().date]));
 download('my-sleep-dex-yields-'+get().date+'.csv','\uFEFF'+cells.map(row=>row.join(',')).join('\r\n'),'text/csv;charset=utf-8');
}
function refresh(){toolbar();render()}
// Remote changes must not replace an unsaved Bag or invalidate a dialog's Box index.
function isEditing(){
 if(savingDetail||window.BoxDetail?.busy?.())return true;
 if(window.IngredientBag?.isEditing())return true;
 const modal=document.querySelector('dialog[open]');
 if(modal&&!modal.querySelector('[data-sync-panel]'))return true;
 const active=document.activeElement;
 if(active?.matches('input,textarea,select,[contenteditable=true]')&&!active.closest('[data-sync-panel]'))return true;
 const bag=document.querySelector('#bag-form');
 return !!bag&&Array.from(bag.querySelectorAll('input')).some(f=>f.value!==f.defaultValue||f.validity?.badInput);
}
function applied(){
 Ratings.refreshLive?.();
 if(!sourceSelected)source=defaults();
 if(state.track===3&&!list().length)state.track=0;
 if(!['box','ingredients','training'].includes(document.body?.dataset.page))return;
 const active=document.activeElement;
 const focused=active?.closest('#tools button,#result button');
 const area=focused?.closest('#tools,#result');
 refresh();
 if(area&&focused){
   const key=JSON.stringify(focused.dataset);
   const replacement=Array.from(area.querySelectorAll('button')).find(b=>JSON.stringify(b.dataset)===key);
   (replacement||document.querySelector('.sync-home'))?.focus({preventScroll:true});
 }
}
function report(message){
 const msg=document.createElement('p');msg.className='box-error';msg.setAttribute('role','alert');
 msg.textContent=Object.hasOwn(uiText,message)?message:invalid;
 if(dialog.open){
   const host=$('#modal > .bd-child[open]:last-child')||$('#modal');
   host.querySelector('.box-error')?.remove();host.append(msg);msg.scrollIntoView({block:'nearest'});
 }else{result.prepend(msg);msg.scrollIntoView({block:'nearest'})}
 localize();
}
function saveBox(data,{imported=false,afterSave}={}){
 const previous=list();
 try{
   store.replace(imported?data:{...data,date:store.today()});
 }catch(err){report(err.message);return false}
 if(!imported&&window.BoxRanks)list().forEach((next,i)=>BoxRanks.reuse(previous[i],next));
 Ratings.refreshLive?.();
 if(dialog.open&&!afterSave?.(previous))dialog.close();
 if(imported){state.q='';reset();pending=null}
 source=defaults();sourceSelected=false;minimum=0;
 if(state.track===3&&!list().length)state.track=0;
 refresh();
 return true;
}
// Stage one helper outside live storage. Only a fully validated build and
// completed ratings can move the Box checkpoint and notify optional sync.
let savingDetail=false,removing;
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function saveMessage(zh,en){return new Error(lang==='zh'?zh:en)}
function stageHelper(old,draft){
 const p={...draft};
 const changedForm=old&&old.id!==p.id;
 if(changedForm){
   const native=Production.defaults(p.id);
   if(!RatingPlan.sameFamily(old.id,p.id)||!native||
      ['mainSkill','type','berry'].some(k=>p[k]!==native[k]))throw Error('invalid');
 }
 const diff=k=>!old||JSON.stringify(old[k])!==JSON.stringify(p[k]);
 // Preserve older imports until the user edits the skill itself.
 if((changedForm||diff('skillLevel'))&&p.skillLevel>store.skillCap(p.id))throw Error('invalid');
 if(!Array.isArray(p.subSkills)||
    !(p.ingredients?.length>=1)||p.registeredOn!=null&&(!/^\d{4}-\d\d-\d\d$/.test(p.registeredOn)||isNaN(Date.parse(p.registeredOn))))throw Error('invalid');
 // A new or explicitly edited ordinary build has five defined positions.
 // Short imports of the All specialty keep their known comparison range.
 if(diff('subSkills')&&p.subSkills.length<5&&Production.specialty(p.id)!=='All'){
   p.subSkills=p.subSkills.concat(Array(5-p.subSkills.length).fill(null));
 }
 if(['id','level','ingredients','subSkills','nature','mint','skillLevel','timesEvolved','ribbon'].some(diff))delete p.stats;
 // A level-only edit gives no new evidence about past evolutions. Anchor
 // the last known skill observation so crossing an unlock threshold cannot
 // retrospectively subtract Skill Level Up from the old skill level.
 delete p.skillLevelAt;
 delete p.observedSkillBonus;
 if(old&&!changedForm&&p.timesEvolved==null&&!diff('skillLevel')&&RatingPlan.maxPast(p.id)>0){
   const observed=old.skillLevelAt??old.level;
   if(observed!==p.level)p.skillLevelAt=observed;
   // Removing Skill Level Up must not turn the old bonus into an extra
   // evolution. Only use it to interpret the original skill observation.
   const bonus=old.observedSkillBonus??Production.skillLevelBonus(old,observed);
   if(bonus!==Production.skillLevelBonus(p,observed))p.observedSkillBonus=bonus;
 }
 // Historical measurements are for fixed levels. A date change, cosmetic
 // change or a level-up alone leaves their tested configurations intact.
 delete p.ratings;
 if(old?.ratings&&!changedForm&&['ingredients','subSkills','nature','mint','skillLevel','timesEvolved','ribbon','mainSeeds','subSeeds','mainSkill'].every(k=>!diff(k))){
   p.ratings={...old.ratings,build:RatingResults.identity(p)};
 }
 const clean=store.helper(p);
 if((p.registeredOn??undefined)!==clean.registeredOn)throw Error('invalid');
 if(!old||changedForm||diff('nature')){
   if(['849','8001'].includes(p.id)&&RatingPlan.finalId({id:'848',nature:p.nature})!==p.id)throw Error('invalid');
 }
 return clean;
}
function previewHelper(index,draft){
 const original=list()[index];
 if(!original||original===draft)return draft;
 // Preserve archive identity on display-only changes. The preference is
 // read separately from the draft and never affects the calculation.
 const staged=stageHelper(original,draft);
 if(staged.level===original.level&&staged.mewChoice===original.mewChoice&&
    staged.shiny===original.shiny&&BoxRanks.signature(staged)===BoxRanks.signature(original)&&
    staged.skillLevel===original.skillLevel)return original;
 return staged;
}
async function saveDetail(index,original,draft,onProgress=()=>{}){
 if(savingDetail)throw saveMessage('正在保存，请稍候。','An update is already in progress.');
 savingDetail=true;
 try{
   const previous=list(),adding=index===-1;
   const stale=()=>previous!==list()||(!adding&&list()[index]!==original)||!store.current;
   const conflict=()=>saveMessage('Box 已在别处更新，请重新打开后再试。','Box changed elsewhere. Reopen it before updating.');
   if(stale())throw conflict();
   let next;
   try{next=stageHelper(original,draft)}
   catch{throw saveMessage('配置不符合该形态的规则，请核对食材、技能及日期。','Check the ingredient slots, skills and date for this form.')}
   // A current-level change only selects the new live projection. No fixed
   // rating sweep or animation is started for cosmetic or metadata edits.
   const inputs=['id','nature','mint','ingredients','subSkills','timesEvolved','ribbon','skillLevel','mainSeeds'];
   const physical=adding||inputs.some(k=>JSON.stringify(next[k])!==JSON.stringify(original[k]));
   const rate=adding||physical&&BoxRanks.signature(original)!==BoxRanks.signature(next);
   const mewChanged=next.id==='151'&&original?.mewChoice!==next.mewChoice;
   const jobs=[];
   if(rate){
     const known=new Set();
     // A projected final form might never have been rated on this device.
     // For form changes check real cache hits, including disk via ensure().
     if(original&&original.id===next.id)for(const {run} of BoxRanks.scenarios(original))known.add(BoxPercentiles.identity(run));
     for(const {run} of BoxRanks.scenarios(next)){
       const id=BoxPercentiles.identity(run);
       if(!known.has(id)&&!BoxPercentiles.peek(run)){jobs.push(run);known.add(id)}
     }
   }
   // A skill pick for Mew usually hits an already rated variant. On a
   // fresh device wait only for the selected row, including Auto's winner.
   if(mewChanged&&!adding){
     const selected=window.BoxUI?.selectedRun(next);
     if(selected&&!BoxPercentiles.peek(selected)&&!jobs.some(r=>BoxPercentiles.identity(r)===BoxPercentiles.identity(selected)))jobs.unshift(selected);
   }
   const total=jobs.length+3;
   let done=1;
   onProgress({stage:'check',done,total});
   if(jobs.length){
     await tick();
     for(const run of jobs){
       if(stale())throw conflict();
       onProgress({stage:'rating',done,total,level:run.level});
       const score=await BoxPercentiles.ensure(run);
       if(!score)throw saveMessage('本次评分未完成，原配置已保留。请重试。','Rating did not finish. Your saved build is unchanged. Please retry.');
       done++;
     }
   }
   if(stale())throw conflict();
   onProgress({stage:'save',done,total});
   const pokemon=previous.slice(),i=adding?pokemon.length:index;
   pokemon[i]=next;
   try{store.replace({...get(),date:store.today(),pokemon})}
   catch{throw saveMessage('保存失败。请检查浏览器存储空间，或查看其他页面是否已修改 Box。','Could not save. Check browser storage or changes made in another tab.')}
   list().forEach((current,j)=>BoxRanks.reuse(j===i&&rate?next:previous[j],current));
   onProgress({stage:'refresh',done:++done,total});
   applied();
   onProgress({stage:'refresh',done:++done,total});
   return {rated:rate||mewChanged,index:i};
 }finally{savingDetail=false}
}
function editor(idx,id,draftDate){
 const old=list()[idx], p=old||{id:id||'1',...Production.defaults(id||'1'),level:1,nature:'Serious',skillLevel:1,ribbon:0,subSkills:[]};
 const registeredOn=old?(old.registeredOn??''):(draftDate??store.today());
 const slot=(label,control)=>`<label><span>${label}</span>${control}</label>`;
 const number=(key,min,max,value,req='')=>`<input id="bx-${key}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${value??''}" placeholder="—" ${req}>`;
 const slots=Production.profile(p.id).slots;
 const foods=j=>Object.fromEntries(slots[j].map(([k,n])=>[k,(window.DexPickers?.foodLabel?.(k,lang)||food[k-1].name)+' ×'+n]));
 const selected=unlocks.map((_,j)=>p.subSkills[j]??0);
 const past=window.RatingPlan?.maxPast(p.id);
 show(old?names[p.id]:'Add Pokémon',`<form class="bxform" id="mon-form">
 ${!old?slot('Pokémon',`<select id="bx-id">${[...dex].sort((a,b)=>a[1].localeCompare(b[1])).map(([k,n])=>opt(k,n,p.id)).join('')}</select>`):''}
 <div class="pair">${slot('Level',number('level',1,100,p.level,'required'))}${slot('Nature',select('bx-nature','Nature',Object.fromEntries((p.nature==='Unknown'?['Unknown',...store.natures]:store.natures).map(n=>[n,n])),p.nature))}</div>
 <label class="bx-registered-day"><span>Date registered</span><input type="date" id="bx-registered" value="${registeredOn}" min="0001-01-01" max="9999-12-31"></label>
 <div class="pair">${slot('Skill Level',number('skill',1,Math.max(store.skillCap(p.id),old?.skillLevel??1),p.skillLevel,'required'))}${slot('Good-Night Ribbon',number('ribbon',0,4,p.ribbon,'required'))}</div>
 ${past?slot('Times evolved',`<select id="bx-evolutions">${opt('','Unknown',p.timesEvolved??'')}${Array.from({length:past+1},(_,i)=>opt(i,i,p.timesEvolved)).join('')}</select>`):''}
 <div class="pair">${['shiny','mint'].map(k=>`<label class="tick"><input type="checkbox" id="bx-${k}" ${p[k]?'checked':''}>${k==='shiny'?'Shiny':'Neutralizing Mint'}</label>`).join('')}</div>
 <h3>Ingredients</h3>${p.ingredients.map((id,j)=>slot(p.ingredients.length===3?'Lv. '+steps[j]:'#'+(j+1),select('bx-ing'+j,'Ingredient '+(j+1),foods(j,id),id))).join('')}
 <h3>Sub Skills</h3>${selected.map((id,j)=>slot('Lv. '+unlocks[j],select('bx-sub'+j,'Sub Skill '+(j+1),{0:'—',...art.subSkill},id))).join('')}
 <details><summary>EXP & Seeds</summary>${['exp','mainSeeds','subSeeds'].map((k,j)=>slot(['EXP','Main Skill Seed','Sub Skill Seed'][j],number(k,0,1e8,p[k]))).join('')}</details>
 ${window.AutoRate?.editorNote(p)||''}
 <div class="form-actions">${old?button('remove','Remove','','textBtn danger',idx):''}${button('save-helper','Save changes','check','btn primary',idx)}</div></form>`,portrait(p,50));
}
async function saveHelper(idx){
 if(!$('#mon-form').reportValidity())return;
 const el=k=>$('#bx-'+k), val=k=>el(k).value;
 const old=list()[idx],id=old?.id??val('id');
 const p={...old||Production.defaults(id),id,level:+val('level'),nature:val('nature'),skillLevel:+val('skill'),ribbon:+val('ribbon'),
   mint:el('mint').checked,shiny:el('shiny').checked,
   ingredients:[...document.querySelectorAll('#mon-form select[id^=bx-ing]')].map(s=>+s.value),
   subSkills:[...document.querySelectorAll('#mon-form select[id^=bx-sub]')].map(s=>s.value==='0'?null:+s.value)};
 if(old&&old.ribbon!==p.ribbon)delete p.sleepMinutes;
 if(old)while(p.subSkills.length>old.subSkills.length&&p.subSkills.at(-1)===null)p.subSkills.pop();
 const chosen=p.subSkills.filter(k=>k!==null);
 if(new Set(chosen).size!==chosen.length)return report('Choose a different Sub Skill for each slot.');
 if(val('registered'))p.registeredOn=val('registered');
 else delete p.registeredOn;
 for(const k of ['exp','mainSeeds','subSeeds'])if(val(k)!=='')p[k]=+val(k);else delete p[k];
 if(el('evolutions')){
   if(val('evolutions')==='')delete p.timesEvolved;
   else p.timesEvolved=+val('evolutions');
 }
 if(!window.BoxPercentiles||!window.BoxRanks){
   const pokemon=list().slice(),i=idx<0?pokemon.length:idx;
   try{pokemon[i]=stageHelper(old,p)}catch{return report(invalid)}
   if(saveBox({...get(),pokemon})){detail(i);window.AutoRate?.start(i)}
   return;
 }
 const form=$('#mon-form');
 const controls=[...form.querySelectorAll('button,select,input')];
 controls.forEach(b=>b.disabled=true);
 const pr=document.createElement('progress');
 pr.setAttribute('aria-label',lang==='zh'?'正在更新':'Updating');
 pr.style.width='100%';form.append(pr);
 try{
   const {index}=await saveDetail(idx,old,p,({done,total})=>{pr.max=total;pr.value=done});
   if(form.isConnected&&dialog.open)detail(index);
 }catch(e){
   if(form.isConnected){
     controls.forEach(b=>b.disabled=false);pr.remove();
     form.querySelector('.box-error')?.remove();
     const err=document.createElement('p');
     err.textContent=e.message;err.className='box-error';err.setAttribute('role','alert');form.append(err);
   }
 }
}
function transfer(){
 pending=null;
 show('Import / Export',`<p>${localInfo}</p>
 ${window.BoxSyncUI?button('sync','Box sync','','btn sync-entry'):''}
 <label class="file-pick">${icon('upload',26)}<b>Choose a local file</b><small>1–4 × My Sleep Dex JSON · system.db <span>format check only</span></small><input id="bx-file" type="file" multiple accept=".db,.json,application/json" aria-label="Choose a local file"></label>
 ${note(warning)}
 <details><summary>Paste JSON</summary><textarea id="bx-json" rows="4" spellcheck="false" autocorrect="off" autocomplete="off" aria-label="Paste JSON"></textarea>${button('preview','Review import','check','btn')}</details>
 <div class="form-actions">${button('export','Download backup','download','btn primary')}</div>
 ${store.history.length?`<h3>Restore a previous version</h3>${store.history.map((old,i)=>`<button class="jump" ${action('restore',i)}>${old.date} · ${old.pokemon.length} Pokémon <b>${i===0?'Undo last change':'Restore'}</b></button>`).join('')}`:''}
 <details><summary>How to update</summary>${note('Edit levels, Candy and skills here, or import a new Box JSON. You can also use the optional desktop exporter on the English RaenonX Pokémon Box, Pokémon Candy, Friendship Level and Recipe Preparer pages.') }
 <a href="tools/box-export/README.md" target="_blank">RaenonX · JSON</a> · <a href="tools/box-export.zip" download>Box Export (.zip)</a></details>`,icon('box',32));
}
function review(entry){
 const labels={pokemon:'Pokémon Box',candy:'Candy',friendship:'Friendship Level',inventory:'Bag'};
 const sections=entry.fields?.map(k=>labels[k]).join(' · ');
 pending=entry.data;
 const rec=pending.pokemon.filter(p=>p.stats).length, estimate=store.rank(pending.pokemon,'local').count;
 show('Review import',`<p>${pending.date} · ${list().length} → ${pending.pokemon.length} Pokémon</p>
 ${sections?note(sections):''}<div class="bx-preview">${pending.pokemon.slice(0,6).map(p=>portrait(p,56)).join('')}</div>
 <div class="bx-metrics bg">${meta('RaenonX · Box',rec)}${meta('Local estimate',estimate)}${meta('Shiny',pending.pokemon.filter(p=>p.shiny).length)}
 ${meta('Candy families',pending.candy.length)}${meta('Friendship Level',Object.keys(pending.friendship).length)}${meta('Bag',Object.keys(pending.inventory).length)}</div>
 ${entry.preserved?.length?note('Missing inventory and Friendship Level sections keep their previous values.'):''}
 ${note(entry.partial?'Only the supplied tracker data will change. Your Pokémon Box is preserved.':'This will replace your current Box. Up to three previous versions are kept in this browser.')}
 ${syncing()?note('Saving this version also updates your other paired devices.'):manualSync()?note('This version will be shared with your other paired devices on the next sync.'):''}
 <div class="form-actions">${button('io','Back')}${button('confirm',syncing()?'Save and sync':'Save to this browser','check','btn primary')}</div>`);
}
document.addEventListener('change',async e=>{
 const field=e.target;
 switch(field.id){
 case 'bx-file':{
  const file=field.files[0];if(!file)return;
  try{const entry=await store.fromFiles(field.files);if(field.isConnected&&dialog.open)review(entry)}
  catch(err){field.value='';report(err.message)}
  return;
 }
 case 'bx-berry':filter=+field.value;break;
 case 'bx-order':order=field.value;break;
 case 'bx-min':minimum=+field.value;break;
 case 'bx-id':editor(-1,field.value,$('#bx-registered').value);return;
 default:return}
 render();
});
document.addEventListener('input',e=>{
 if(!e.target.matches('#bag-form input'))return;
 const entries=Array.from(e.target.form.querySelectorAll('input'));
 const values=entries.map(input=>input.validity.valid&&input.value?Number(input.value):0);
 const peak=Math.max(1,...values);
 entries.forEach((input,i)=>input.previousElementSibling.style.setProperty('--value',100*values[i]/peak+'%'));
 $('#stock-count').textContent=entries.filter(input=>input.value).length;
 document.querySelector('.box-caption strong').textContent='Σ '+(entries.some(input=>input.value)?fmt(values.reduce((a,b)=>a+b,0)):'—');
});
document.addEventListener('submit',e=>{if(e.target.matches('#mon-form,#bag-form,#family-form'))e.preventDefault()});
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-box]');if(!b)return;
 const {box:k,i}=b.dataset,j=Number(i);
 // Guard actions that can replace the helper being edited. Inventory and
 // report views keep the draft and return to it on dismissal.
 if(['detail','save-helper','remove-sure'].includes(k)&&window.BoxDetail?.canLeave?.()===false)return;
 switch(k){
 case 'io':return transfer();
 case 'sync':return window.BoxSyncUI?.open();
 case 'export':return download('my-sleep-dex-'+get().date+'.json',JSON.stringify(get(),null,2),'application/json');
 case 'preview':try{review(store.parse($('#bx-json').value))}catch(err){report(err.message)}return;
 case 'restore':return review({data:store.history[j]});
 case 'confirm':if(pending)saveBox(pending,{imported:true});return;
 case 'tab':tab=i;state.q='';break;
 case 'source':source=i;sourceSelected=true;state.q='';break;
 case 'back':if(window.BoxDetail?.back?.())return;return detail(j);
 case 'detail':return detail(j);
 case 'records':return records(j,true);
 case 'add':return editor(-1);
 case 'edit':return editor(j);
 case 'save-helper':return saveHelper(j);
 case 'remove':{
   if(savingDetail||!list()[j])return;
   removing=list()[j];
   const prompt=syncing()?'Remove this Pokémon from your Box and all paired devices?':
     manualSync()?'Remove this Pokémon? The next sync will also remove it from other paired devices.':'Remove this individual from the local Box?';
   return show(names[list()[j].id],`${note(prompt)}<div class="form-actions">${button('back','Back','','btn',j)}${button('remove-sure','Remove','','btn danger',j)}</div>`);
 }
 case 'remove-sure':
   if(!removing||removing!==list()[j]||!store.current)return report('Another tab saved changes. Reload before editing.');
   if(saveBox({...get(),pokemon:list().filter((_,idx)=>j!==idx)}))removing=undefined;
   return;
 case 'family':return familyDetail(j);
 case 'save-family':{
  const form=$('#family-form');if(!form.reportValidity())return;
  const next=structuredClone(get()),c=next.candy[j],fields=new FormData(form);
  c.count=fields.get('candies')===''?null:+fields.get('candies');
  for(const id of c.family){
    const v=fields.get('friend-'+id);if(v==='')delete next.friendship[id];else next.friendship[id]=+v;
  }
  return saveBox(next,{afterSave:window.BoxDetail?.familySaved});
 }
 case 'save-bag':{
   const form=$('#bag-form');if(!form.reportValidity())return;
   const inventory=Object.fromEntries([...new FormData(form)].filter(([,v])=>v!=='').map(([k,v])=>[k,+v]));
   if(saveBox({...get(),inventory}))show('Changes saved',note(localInfo),icon('check',25));
   return;
 }
 case 'stat-ranking':return openRank(j,'stats',0);
 case 'local-ranking':return openRank(j,'local',0);
 case 'rank':return openRank(j);
 case 'csv':return exportCsv();
 default:return}
 refresh();
});
return {saveDetail,previewHelper,get saving(){return savingDetail},ratingHistory,view,hasHelpers:()=>list().length>0,toolbar:boxToolbar,reset,archive,related,refreshFamilyStats,isRanking,ranking,credits,growth,isEditing,applied};
})();
