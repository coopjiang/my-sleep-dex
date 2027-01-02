// Box list and controls. Read live entries without changing their saved builds.
window.BoxUI=(()=>{
'use strict';
const sheet=document.getElementById('cx-sheet');
const t=(cn,en)=>lang==='zh'?cn:en;
const enc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const speciesName=id=>lang==='zh'&&window.BoxNames?.mon(id)||monName(id);
const natureName=key=>lang==='zh'&&window.BoxNames?.nature(key)||tr(key);
const foodLabel=id=>window.DexPickers?.foodLabel?.(id,lang)||tr(food[id-1].name);
const data=()=>BoxStore.live.pokemon;
const art=BOX_ART;
// No pressed button means each helper uses its own form or level. Saved
// shortcuts are independent of the temporary comparison on the toolbar.
const quickChoices=['10','25','30','50','60','70','80'];
const defaultQuick=['30','50','60','70'],quickLimit=4;
const quickKey='my-sleep-dex.box.quick-levels';
function validQuickLevels(value){
 return Array.isArray(value)&&value.length<=quickLimit&&quickChoices.filter(lv=>value.includes(lv)).length===value.length;
}
function readQuickLevels(){
 try{
   const saved=JSON.parse(localStorage.getItem(quickKey));
   if(validQuickLevels(saved))return quickChoices.filter(lv=>saved.includes(lv));
 }catch{}
 return defaultQuick;
}
const resetFilters=()=>({berry:new Set(),ingredient:new Set(),target:'any',status:'any',min:0,maxPR:null,bfs:false,swap:false,favorites:false,skills:new Set()});
const defaultCompare=()=>({level:'now',fruit:'max',others:'box',upgraded:false,keepRibbon:false});
const defaultView=()=>({...defaultCompare(),...resetFilters(),tab:'all',shiny:false,spec:new Set(),metric:'auto',fav:false,sort:'registered',output:'regular',reverse:false});
const ui={...defaultView(),quickLevels:readQuickLevels(),layout:Ratings.isCompact()?'list':'grid'};
if(window.location?.hash==='#box/outputs')ui.sort='projection';

// Box rank compares helpers in the current list. PR compares the same metric within one species.
const projecting=()=>ui.sort==='projection'&&!!window.BoxRanks;
// One Box-wide scenario for Total Strength. Personal rating choices and the
// original-detail preview keep their own explicit regular/favorite keys.
const isTotal=key=>key==='regular'||key==='favorite';
const totalKey=()=>ui.fav?'favorite':'regular';
function setFavorite(on){
 ui.fav=on;
 if(isTotal(ui.output))ui.output=totalKey();
}
const isFood=k=>['food','ingA','ingB'].includes(k)||k.startsWith('food-');
function outputLabel(key,short=false){
 const labels={
   skill:short?t('发动次数','Main Skill Triggers'):t('主技能发动次数','Main Skill Triggers'),'fx-food':t('技能食材','Main Skill Ingredients'),'fx-berries':t('技能树果','Main Skill Berries'),
   regular:short?t('总能量','Strength'):t('总能量（一般树果）','Total Strength (Regular)'),
   favorite:short?t('喜欢的树果','Fav. Strength'):t('总能量（喜欢的树果）','Total Strength (Favorite)'),
   berry:t('树果能量','Berry Strength'),berryCount:t('树果数量','Berry Count'),
   food:t('食材总数','Ingredient Count'),ingA:t('食材 A','Ingredient A'),ingB:t('食材 B','Ingredient B')
 };
 if(key.startsWith('food-'))return foodLabel(+key.slice(5));
 if(labels[key])return labels[key];
 const output=DexPickers.outputs[key.replace(/^fx-/,'')];
 return t(output[1],output[0]);
}
function outputIcon(key,n=19,run){
 const id=key.startsWith('food-')?+key.slice(5):run?.[key==='ingA'?'foodA':key==='ingB'?'foodB':''];
 if(id)return image('food',id,food[id-1]?.name);
 const other={skill:'skillproc',regular:'strength',favorite:'berry',food:'ingredient',ingA:'ingredient',ingB:'ingredient',berry:'strength',berryCount:'berry'};
 return other[key]?Visual.item(other[key],n):DexPickers.iconFor(key.replace(/^fx-/,''),n);
}
function outputValue(key,value){
 if(!Number.isFinite(value))return '—';
 return numVal(value,key==='skill'?3:2)+(['fx-tasty','fx-zone'].includes(key)?t(' 点',' pp'):'');
}
const mewMode=p=>p.id==='151'?String(p.mewChoice??'saved'):'saved';
// Sub Skill Seeds only upgrade an unlocked slot. A higher tier already
// present anywhere, even behind a level lock, cannot be duplicated.
// A second pass lets Inventory Up S follow M after M has advanced to L.
const nextTier={6:7,9:10,10:19,11:18,12:13,14:15};
const upgrades=new WeakMap();
function upgradeHelper(p,level){
 const lv=level==='now'?p.level:Number(level);
 const count=subLevels.filter(n=>n<=lv).length;
 // Teams can refresh after editing the same helper object. The rating
 // signature covers nested slots, but not the recorded level or Mew choice.
 const stamp=[BoxRanks.signature(p),p.level,p.mainSkill,p.mewChoice,p.skillLevel,
   p.skillLevelAt,p.observedSkillBonus,p.mainSeeds,p.shiny,p.registeredOn,p.levelUnknown,p.skillLevelUnknown].join('|');
 if(upgrades.get(p)?.stamp!==stamp)upgrades.set(p,{stamp,cache:new Map()});
 const {cache}=upgrades.get(p);
 if(cache.has(count))return cache.get(count);
 const subs=p.subSkills.slice();
 let changed;
 do{
   changed=false;
   for(let i=0;i<Math.min(count,subs.length);i++){
     const next=nextTier[subs[i]];
     if(next&&!subs.includes(next)){subs[i]=next;changed=true}
   }
 }while(changed);
 // Keep the original skill observation, so a simulated Skill Level Up
 // never changes the number of evolutions inferred from that observation.
 const observedSkillBonus=p.observedSkillBonus??Production.skillLevelBonus(p,p.skillLevelAt??p.level);
 const helper={...p,ingredients:p.ingredients.slice(),subSkills:subs,observedSkillBonus};
 cache.set(count,helper);
 return helper;
}
function buildFor(p,level){
 return ui.upgraded?upgradeHelper(p,level):p;
}
function skillPreview(p,run,upgraded=ui.upgraded){
 if(!upgraded||!run)return {};
 const projected={id:run.id,level:run.level,skillLevel:run.skillLevel,mainSkill:run.mainSkill,
   subSkills:upgradeHelper(p,run.level).subSkills};
 return {upgraded:true,projected};
}
function modelRow(p,spec){
 const final=desiredFinal(spec),helper=buildFor(p,ui.level);
 const key=selectedKey(p,Ratings.plan(p),ui.level==='now'?p.level:+ui.level);
 const run=BoxRanks.select(helper,ui.level,final,key,mewMode(p),ui.keepRibbon);
 return {run,deferred:final&&!RatingPlan.finalId(p)};
}
function selectedRun(p){
 // The save transaction only ever rates the player's own build.
 const key=selectedKey(p,Ratings.plan(p),ui.level==='now'?p.level:+ui.level);
 return BoxRanks.select(p,ui.level,desiredFinal(Production.specialty(p.id)),key,mewMode(p),ui.keepRibbon);
}
function shownSkill(p,model,level){
 if(!model)return p.skillLevel;
 // A chosen effect can cap before the helper's own Main Skill (Versatile).
 if(ui.upgraded||projecting())return model.skillLevel;
 if(model.id===p.id&&level===p.level)return p.skillLevel;
 const growth=RatingPlan.maxPast(model.id)-RatingPlan.maxPast(p.id);
 const bonus=Production.skillLevelBonus(p,level)-Production.skillLevelBonus(p,p.level);
 return Math.max(1,Math.min(model.skillLevel,p.skillLevel+growth+bonus));
}
// A team supplies its own evaluated helper. Do not look up a Box row,
// selected metric, archived PR or list rank for this separate projection.
function teamContext(p,i,{run,metric:key,upgraded=false,evolved=upgraded}){
 const {id,level:lv,mainSkill,skillLevel:max}=run;
 const {type,berry}=Production.defaults(id);
 const skillLevel=isFood(key)&&!upgraded?Math.min(run.naturalSkillLevel,max):max;
 const display={...(upgraded?upgradeHelper(p,lv):p),id,level:lv,type,berry,mainSkill,skillLevel,
   levelUnknown:lv===p.level&&p.levelUnknown,skillLevelUnknown:false,ribbon:run.ribbon};
 const stats=BoxPercentiles.get(run);
 return {p,i,id,lv,run,key,display,comparison:true,visible:true,...skillPreview(p,run,upgraded),
   label:outputLabel(key),value:outputValue(key,BoxRanks.value(run,key)),deferred:evolved&&!RatingPlan.finalId(p),
   pr:BoxRanks.percentile(run,key,stats)?.pr,pending:stats===undefined};
}
// The card and the comparison header share the exact same build.
// Leaving this preview must never change the global sort or filters.
function detailContext(i,original=false,teamPreview){
 listenForRatings();
 if(teamPreview?.run&&data()[i])return teamContext(data()[i],i,teamPreview);
 if(original&&data()[i]&&localEnabled())return ratingPreview(data()[i],i,true);
 const row=baseRows()[i];
 if(!row)return;
 const {p,id,lv,item}=row,run=row.run||item.model;
 const key=selectedKey(p,item.rule,lv),mode=mewMode(p);
 const rows=sorted(filterRows()),visible=rows.find(r=>r.i===i);
 const value=run?BoxRanks.value(run,key):item.row?.value;
 const comparison=!!(run&&(ui.upgraded||projecting()||ui.level!=='now'||desiredFinal(item.rule.specialty)||uniformSort()));
 const display=comparison?{...buildFor(p,lv),id,level:lv,
   type:Production.defaults(id).type,berry:row.berry,mainSkill:run.mainSkill,
   skillLevel:shownSkill(p,run,lv),ribbon:run.omitRibbon?0:p.ribbon,
   levelUnknown:ui.level==='now'&&p.levelUnknown,skillLevelUnknown:!ui.upgraded&&!projecting()&&p.skillLevelUnknown}:undefined;
 return {p,i,id,lv,run,item,key,comparison,display,...skillPreview(p,run),label:outputLabel(key),value:outputValue(key,value),
   pr:item.row?.pr,pending:!!item.pending,rank:projecting()?visible?.rank:undefined,
   count:rows.length,mode,automatic:mode==='best',visible:!!visible};
}
function setMew(i,mode){
 const prev=data(),p=prev[i];
 if(p?.id!=='151'||!(mode==='saved'||mode==='best'||BoxRanks.variants.includes(Number(mode))))return false;
 if(mewMode(p)===String(mode))return true;
 const pokemon=prev.slice(),updated={...p};
 if(mode==='saved')delete updated.mewChoice;
 else updated.mewChoice=mode==='best'?mode:Number(mode);
 pokemon[i]=updated;
 try{
   BoxStore.replace({...BoxStore.live,pokemon,date:BoxStore.today()});
 }catch{return false}
 data().forEach((next,j)=>BoxRanks.reuse(prev[j],next));
 Ratings.refreshLive?.();
 cache=undefined;
 refresh();
 return true;
}
function modelNote(rows){
 const n=rows.filter(r=>r.deferred).length,partial=rows.filter(r=>(r.run||r.item.model)?.knownSlotsOnly).length,blank=rows.filter(r=>(r.run||r.item.model)?.neutral).length;
 const note=[t('每日预期','Daily estimate')];
 const metric=projecting()?ui.output:uniformSort()?ui.metric:'auto';
 if(metric!=='auto')note.push(isFood(metric)?t('自然主技能等级','Natural Main Skill level'):t('满级主技能','Max Main Skill'));
 note.push(t('同种 PR','Species PR')+' · '+metricText());
 if(rows.some(r=>(r.run||r.item.model)?.omitRibbon))note.push(t('进化不计睡饱饱奖章','Evolved without the Good-Night Ribbon'));
 if(n)note.push(t(`${n} 只未选进化分支，保留原形态`,`${n} kept in Box form pending branch choice`));
 if(partial)note.push(t(`${partial} 只仅计已录槽位`,`${partial} use recorded slots only`));
 if(blank)note.push(t(`${blank} 只性格按中性`,`${blank} use neutral nature`));
 return note.join(' · ');
}
function assumptions(){
 return t('完全强化按最终进化形态和满级主技能预览。只升级当前对比等级已解锁的副技能，保留空槽和未解锁的技能，不重复同名同级技能。没有指定进化分支时保留原形态。预览不消耗种子，也不会修改盒中记录。','Fully Upgraded previews the final evolution with its Main Skill at MAX. Only unlocked Sub Skills are upgraded. Empty and locked slots stay in place, and the same tier cannot appear twice. Unresolved branches keep their Box form. This preview uses no seeds and never changes the saved Pokémon.')+
   ' '+t('能量和技能产出按满级主技能评分，食材按自然主技能等级。进化后默认不计睡饱饱奖章。未记录进化次数时，持有上限按最大进化次数计算，自然成长按已记录的主技能等级扣除种子和副技能加成后推定。缺失性格按中性处理。','Strength and skill rankings use the maximum Main Skill level. Ingredient Count uses the natural Main Skill level. Evolution omits the Good-Night Ribbon by default. If evolution history is missing, Carry Limit assumes full evolution depth, and natural growth is inferred from the recorded level minus seeds and Sub Skill bonuses. Unknown Natures are treated as neutral.');
}
function projectionDetail(i,context){
 const p=data()[i],r=context?context.run:modelRow(p,Production.specialty(p.id)).run;
 const deferred=context?.deferred??((!context||context.comparison)&&desiredFinal(Production.specialty(p.id))&&!RatingPlan.finalId(p));
 const active=context?.key??selectedKey(p,Ratings.plan(p),r?.level);
 if(!r)return '';
 const stat=(key,v)=>`<div class="${key===active?'cx-best':''}">${outputIcon(key,18,r)}<span>${enc(outputLabel(key))}</span><b>${outputValue(key,v)}</b></div>`;
 const flags=[r.omitRibbon?t('模拟进化未计睡饱饱奖章','Simulated evolution omits the Good-Night Ribbon'):'',deferred?t('未选分支，保留原形态','Pending branch · Box form'):'',r.knownSlotsOnly?t('仅用已记录槽位','Recorded slots only'):'',r.neutral?t('未填性格，按中性','Unknown nature · neutral'):'',r.assumedEvolution?t('进化次数按技能等级推定上限','Estimated evolution upper bound'):''].filter(Boolean);
 const ribbon=p.ribbon?`<p>${image('ribbon',p.ribbon)}${t('睡饱饱奖章','Good-Night Ribbon')} ${p.ribbon} · ${r.omitRibbon?t('本次模拟未计入','Excluded for this evolution'):t('持有上限 +','Carry Limit +')+[0,1,3,6,8][p.ribbon]}</p>`:'';
 const choice=r.id==='151'?` → ${enc(t(DexPickers.skillAlias(String(r.effectSkill)),Production.skills[r.effectSkill]))} Lv. ${r.effectSkillLevel}`:'';
 const foods=Object.entries(r.ingredients).filter(([,n])=>n>0).map(([id,n])=>stat('food-'+id,n)).join('');
 const effects=Object.entries(r.effects).map(([k,v])=>stat('fx-'+k,v)).join('');
 return `<section class="cx-report">
  <h3>${image('dex',r.id)}${enc(speciesName(r.id))} · Lv. ${r.level}<small>${t('每日预期','Per day')}</small></h3>
  <p>${Visual.skill(r.mainSkill,19)} ${enc(t(DexPickers.skillAlias(String(r.mainSkill)),Production.skills[r.mainSkill]))} · MAX Lv. ${r.skillLevel}${choice}</p>${ribbon}
  <div class="cx-stat-grid">${['regular','favorite','berry','berryCount','skill'].map(k=>stat(k,r[k])).join('')}${effects}</div>
  <p>${t('食材 · 自然主技能等级','Ingredients · Natural Main Skill')} Lv. ${r.naturalSkillLevel}</p>
  <div class="cx-stat-grid">${['food','ingA','ingB'].map(k=>stat(k,r[k])).join('')}${foods}</div>
  ${flags.length?`<p>${flags.join(' · ')}</p>`:''}
  <details><summary>${t('排名条件','Ranking settings')}</summary><p>${assumptions()}</p></details></section>`;
}


const localEnabled=()=>!!(window.BoxPercentiles&&window.BoxRanks);
const canRate=()=>!!Ratings.csvRowCount||localEnabled();
const desiredFinal=spec=>(localEnabled()||ui.level!=='now')&&(spec==='Berries'?ui.fruit==='evolved':ui.others==='final');
// Common list sorts do not prescribe a rating. Explicit output or PR
// comparisons take precedence for all helpers without overwriting a choice.
const uniformSort=()=>['pr','value','peak','ratio','gain','prgain','alt'].includes(ui.sort);
function specialtyKey(rule,level,favorite=ui.fav){
 const k=rule.primary;
 if(k==='manual'||k==='total')return favorite?'favorite':'regular';
 return k==='ingB'&&level<30?'ingA':k;
}
function forcedKey(rule,level){
 if(projecting())return ui.output;
 if(localEnabled()&&!uniformSort())return '';
 if(ui.metric==='auto')return specialtyKey(rule,level);
 return sortMetric();
}
function available(run,key){
 const value=BoxRanks.value(run,key);
 return Number.isFinite(value)&&value>0;
}
function selectedKey(p,rule,level){
 const global=forcedKey(rule,level);
 if(global)return global;
 if(p.ratingKey){
   const r=BoxRanks.select(buildFor(p,level),level,desiredFinal(rule.specialty),p.ratingKey,mewMode(p),ui.keepRibbon);
   if(available(r,p.ratingKey))return p.ratingKey;
 }
 return specialtyKey(rule,level);
}
const archiveMetric=key=>isTotal(key)?'total':key;
function ratingDetail(i,original=false,teamPreview){
 const p=data()[i];
 if(!p||!window.BoxRatingPanel||!localEnabled())return '';
 if(teamPreview?.run){
   const {run,metric,upgraded}=teamPreview;
   return BoxRatingPanel.html(i,{
     level:run.level===p.level?'now':String(run.level),final:run.id!==p.id,metric,
     mew:String(run.effectSkill),keepRibbon:!!run.ribbon,modelOnly:true,
     projected:upgraded?upgradeHelper:undefined
   });
 }
 const rule=Ratings.plan(p);
 const key=original?detailContext(i,true).key:selectedKey(p,rule,ui.level==='now'?p.level:+ui.level);
 return BoxRatingPanel.html(i,{
   level:original?'now':ui.level,final:!original&&desiredFinal(rule.specialty),
   projected:!original&&ui.upgraded?upgradeHelper:undefined,mew:mewMode(p),metric:key,
   keepRibbon:!original&&ui.keepRibbon,output:key
 });
}
// Keep model rows in this view only. Neither the saved archive nor its CSV,
// sync fields or the list of RaenonX measurements receives generated scores.
function ratingScore(p,run,key,final,level,entry,needPair=false){
 if(!run)return {};
 const pool=BoxRanks.poolKey(run,key);
 if(!pool)return {};
 const saved=key.startsWith('fx-')?undefined:savedScore(p,run,pool,final,level,entry);
 const complete=saved&&saved.rank&&saved.pool&&saved.peak>0&&saved.bestNature&&
   saved.bestSkills?.length>=run.activeSubSkills&&saved.bestFoods?.length>=run.activeFoodSlots&&saved.bestSkillLevel;
 if(complete&&!needPair)return {saved};
 const stats=BoxPercentiles.get(run);
 const score=BoxRanks.percentile(run,key,stats);
 return {saved,stats,score,pending:stats===undefined,failed:stats===null};
}
function supplement(p,item,model){
 if(!model)return projecting()||ui.upgraded?{...item,row:undefined}:item;
 const {level}=model;
 const key=selectedKey(p,item.rule,level),metric=archiveMetric(key),fav=key==='favorite';
 const needPair=['gain','prgain'].includes(ui.sort)&&metric==='total';
 const {saved,stats,score,pending}=ratingScore(p,model,key,desiredFinal(item.rule.specialty),ui.level,item,needPair);
 const row=saved||(score?{...score,level,metric,fav}:undefined);
 return {...item,level,key,metric,fav,row,model,stats,
   pending:!row&&pending,locked:!row&&score===null};
}
function cardRows(p,i){
 const entry=Ratings.entry(p);
 const {run:model,deferred}=projecting()||localEnabled()?modelRow(p,entry.rule.specialty):{};
 const item=localEnabled()?supplement(p,entry,model):entry;
 const run=projecting()?model:undefined;
 const id=model?.id||(projecting()?p.id:item.record?.id||p.id);
 const r=model?{...Production.defaults(id),id}:item.record,berry=r?.berry||p.berry;
 const dex=Visual.dexNumber(id),origDex=Visual.dexNumber(p.id);
 const spec=model?Production.specialty(id):item.rule.specialty,skill=model?.effectSkill||r?.mainSkill||p.mainSkill;
 const displayed=buildFor(p,ui.level);
 return {p,displayed,i,item,record:r,id,dex,origDex,berry,spec,skill,run,deferred,lv:model?.level??item.level,sub:p.subSkills.indexOf(8)};
}
// The translated index is only needed while a text search is active.
function searchText({p,displayed,id,item,dex,origDex,berry,skill,record:r}){
 const text=[names[id],names[p.id],window.BoxNames?.mon(id),window.BoxNames?.mon(p.id),window.BoxNames?.searchAlias?.(id),window.BoxNames?.searchAlias?.(p.id),window.BoxNames?.nature(p.nature),window.DexPickers?.skillAlias(String(skill)),p.nature,item.row?.verifiedNature,p.mint?'Neutralizing Mint 薄荷':'',art.berry[berry],art.type[r?.type||p.type],Production.skills[skill],Production.skills[r?.mainSkill],Production.skills[p.mainSkill],...p.ingredients.flatMap(k=>[food[k-1]?.name,window.DexPickers?.foodLabel?.(k,'zh')]),...displayed.subSkills.flatMap(k=>[art.subSkill[k],window.BoxNames?.sub?.(k)]).filter(Boolean)];
 return block([...text,...text.map(x=>tr(x)),dex,origDex,Number(dex),Number(origDex)].join(' '));
}
let subscribed=false;
function listenForRatings(){
 if(subscribed||!localEnabled())return;
 subscribed=true;
 BoxPercentiles.subscribe(()=>{
   if(state.page==='box'&&roster()){
     render();
     window.BoxFilters?.update();
   }
   window.BoxDetail?.update();
 });
}


const actual=()=>ui.level==='now'||(!projecting()&&!canRate()),roster=()=>ui.tab==='all';
const activeMode=()=>activeForm(ui);
let edit,kind,cache,sourceStamp,autoLevelSort=false;
const paths={
  calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm2-3v6m10-6v6M3 11h18',
  up:'M12 4v16M5 11l7-7 7 7',down:'M12 4v16M5 13l7 7 7-7',arrow:'M4 12h16m-6-6 6 6-6 6',
  sparkle:'M9 3Q8 11 1 12q7 1 8 9 1-8 8-9-7-1-8-9m10-2v6m-3-3h6m-3 13v4m-2-2h4',
  evol:'M4 19 19 4M7 4h12v12M4 4h.1M4 9h.1M15 20h.1M20 20h.1',
  filter:'M3 6h7m4 0h7M3 18h3m4 0h11M14 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0M10 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  sort:'M7 4v16m-4-4 4 4 4-4M17 20V4m-4 4 4-4 4 4',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list:'M3 4h4v4H3zM3 16h4v4H3zM11 6h10M11 18h10',dots:'M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0m7 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0m7 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  next:'M9 6l6 6-6 6',lock:'M6 10h12v10H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v2',
  reset:'M3 10a9 9 0 1 1 1 7M3 4v6h6',bond:'M5 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6m13-12a4 4 0 1 0 0 8 4 4 0 1 0 0-8M7 15l8-7'
};
const glyph=(id,n=17)=>paths[id]?`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]}"/></svg>`:icon(id,n);
const btn=(k,v,text,chosen,css='',desc='')=>`<button type="button" data-cx="${k}" data-v="${v}" class="${css}" ${chosen==null?'':'aria-pressed="'+chosen+'"'} ${desc?'aria-label="'+enc(desc)+'" title="'+enc(desc)+'"':''}>${text}</button>`;
const specialty=()=>({any:t('全部专长','All specialties'),Berries:t('树果','Berries'),Skills:t('技能','Skills'),Ingredients:t('食材','Ingredients'),All:t('全部','All')});
const targets=()=>({any:t('不限','Any'),total:t('树果 · 总能量','Berries · Total Strength'),skill:t('技能 · 发动次数','Skills · Main Skill Triggers'),ingA:t('食材 A','Ingredient A'),ingB:t('食材 B','Ingredient B'),manual:t('手动选择','Manual')});
const measures=()=>({auto:t('按专长','By specialty'),total:t('总能量','Total Strength'),berry:t('树果能量','Berry Strength'),
 ...(localEnabled()?{berryCount:t('树果数量','Berry Count')}:{}),skill:t('主技能发动次数','Main Skill Triggers'),
 ...(localEnabled()?{food:t('食材总数','Ingredient Count')}:{}),ingA:t('食材 A 数量','Ingredient A'),ingB:t('食材 B 数量','Ingredient B')});
const sym={auto:'rank-master',total:'strength',berry:'berry',berryCount:'berry',skill:'skillproc',food:'ingredient',ingA:'ingredient',ingB:'ingredient'};
const getSorts=()=>({
 projection:[outputLabel(ui.output),t('按每日产出排名','Rank by daily output'),-1],
 pr:[t('PR','PR'),t('同种宝可梦中的百分位','Percentile within the species'),-1],
 value:[t('每日产出','Output'),t('按所选指标的每日产出','Daily result for the selected metric'),-1],
 ratio:[t('巅峰达成率','% of peak'),t('每日产出 ÷ 同种最高产出','Daily output divided by the species peak'),-1],
 peak:[t('同种最高产出','Species peak'),t('同等条件下该种宝可梦的最高产出','Best result for that species and scenario'),-1],
 gain:[t('喜欢的树果能量增益','Favorite Berry Strength Gain'),t('喜欢的树果与一般树果的总能量差','Favorite minus regular total strength'),-1],
 prgain:[t('树果加成 Δ PR','Favorite Δ PR'),t('喜欢的树果 PR 减去一般树果 PR','Favorite PR minus regular PR'),-1],
 alt:[t('树果数量 S 增益','Berry Finding S Gain'),t('保留树果数量 S 与替换后的产出差','With Berry Finding S minus tested alternative'),-1],
 dex:[t('全国图鉴编号','National Pokédex'),t('按显示形态，地区与活动形态共用编号','Displayed species, including form variants'),1],
 name:[t('英文名称','Name'),t('按显示名称的英文字母顺序','Alphabetical by displayed name'),1],
 registered:[t('相遇的日子','Date Met'),t('未记录登记日期的宝可梦排在最后，保留原顺序。同一天按添加顺序排列。','Undated Pokémon stay in their original order at the end. Ties use the order added.'),-1],
 order:[t('原始顺序','Original order'),t('按导入时的顺序排列','Order in the original collection'),1],
 level:[t('当前等级','Current Level'),t('当前个体的真实等级','Level saved in the Box'),-1],
 strength:[t('导入时能量','Imported Strength'),t('导入时的实际总能量','Total strength from the imported Box'),-1],
 yield:[t('导入时食材数','Imported Ingredient Count'),t('导入时的每日食材总数','Combined daily ingredient count at import'),-1]
});
function configure(){
 Ratings.scenario({level:ui.level,metric:ui.metric,fav:ui.fav,berryMode:ui.fruit,finalMode:ui.others});
 if(!localEnabled()&&(actual()||!canRate())&&!['registered','level','dex','order','name','strength','yield','projection'].includes(ui.sort)){autoLevelSort=!Ratings.csvRowCount;ui.sort=actual()?'level':'pr';ui.reverse=false}
}
const block=s=>normalize(String(s||'')).replace(/\s+/g,' ');
function baseRows(){
 listenForRatings();
 const stamp=[window.BoxPercentiles?.revision,ui.upgraded,ui.sort,ui.level,ui.metric,ui.fav,ui.fruit,ui.others,projecting(),ui.output,ui.keepRibbon,Ratings.csvRowCount,lang].join('|');
 if(cache&&sourceStamp===data()&&cache.stamp===stamp)return cache.rows;
 const rows=data().map(cardRows);
 sourceStamp=data();cache={stamp,rows};return rows;
}
function filterRows(f=ui){
 const q=block(state.q.trim()),dex=q.match(/^#(\d+)$/),terms=q.split(' ');
 return baseRows().filter(r=>{
   const {p,item,sub}=r;
   if(projecting()&&!valid(BoxRanks.value(r.run,ui.output)))return false;
   if(f.skills.size&&!f.skills.has(DexPickers.skillKey(r.id,r.skill))&&!f.skills.has(DexPickers.skillKey(r.id)))return false;
   if(f.shiny&&!p.shiny)return false;
   if(f.favorites&&!p.favorite)return false;
   if(f.spec.size&&!f.spec.has(r.spec))return false;
   if(f.berry.size&&!f.berry.has(String(r.berry)))return false;
   if(f.ingredient.size&&!p.ingredients.some(id=>f.ingredient.has(String(id))))return false;
   if(f.bfs&&(sub<0||(!(r.run||item.model)?.knownSlotsOnly&&p.subSkills.length!==5)||[10,25,50,70,80][sub]>r.lv))return false;
   if(f.target!=='any'&&item.rule.primary!==f.target)return false;
   if(f.status==='rated'&&!item.row||f.status==='missing'&&item.row||f.swap&&!item.row?.alt)return false;
   if((f.min||f.maxPR!=null)&&(!Number.isFinite(item.row?.pr)||item.row.pr<f.min||item.row.pr>(f.maxPR??100)))return false;
   if(!q)return true;
   if(dex)return +dex[1]===+r.dex||+dex[1]===+r.origDex;
   r.search??=searchText(r);
   return terms.every(term=>r.search.includes(term));
 });
}
function score(r,k){
 const st=r.p.stats;
 switch(k){
  case 'projection':return BoxRanks.value(r.run,ui.output);
  case 'dex':return +r.dex;
  case 'name':return names[r.id];
  case 'registered':return r.p.registeredOn||null;
  case 'order':return r.i+1;
  case 'level':return r.p.level;
  case 'strength':return st?.strength;
  case 'yield':return st?.yields&&Object.keys(st.yields).length?Object.values(st.yields).reduce((n,v)=>n+v,0):null;
  case 'gain':case 'prgain':{
    const {stats,model}=r.item;
    if(!stats)return Ratings.score(r.item,k);
    const match=fav=>savedScore(r.p,model,fav?'favorite':'regular',desiredFinal(r.item.rule.specialty),ui.level);
    const a=match(false)||stats.regular,b=match(true)||stats.favorite;
    const key=k==='prgain'?'pr':'value';
    return a&&b?b[key]-a[key]:null;
  }
  default:return Ratings.score(r.item,k);
 }
}
const valid=x=>typeof x==='string'||Number.isFinite(x);
function sorted(rows){
 const dir=getSorts()[ui.sort][2]*(ui.reverse?-1:1),k=ui.sort;
 for(const r of rows)r.score=score(r,k);
 if(projecting())return BoxRanks.rank(rows,ui.reverse);
 return rows.sort((a,b)=>{
   const x=a.score,y=b.score;
   if(!valid(x)||!valid(y))return Number(valid(y))-Number(valid(x))||a.i-b.i;
   // For registrations on the same day, show later additions first.
   if(k==='registered'&&x===y)return dir*(a.i-b.i);
   return dir*(typeof x==='string'?x.localeCompare(y,'en'):x-y)||a.i-b.i;
 });
}
function tokens(f=ui){
 const z=[];
 const summary=(set,label,one)=>{
   if(set.size===1)z.push(one(set.values().next().value));
   else if(set.size)z.push(label+' × '+set.size);
 };
 summary(f.berry,t('树果','Berries'),id=>tr(art.berry[id]));
 summary(f.ingredient,t('食材','Ingredients'),id=>foodLabel(+id));
 if(f.target!=='any')z.push(targets()[f.target]);
 if(f.bfs)z.push(t('树果数量 S','Berry Finding S'));
 if(f.skills.size)z.push(t('主技能','Skills')+' × '+f.skills.size);
 if(f.min||f.maxPR!=null)z.push(BoxFilters.prLabel(f));
 if(f.status!=='any')z.push(f.status==='rated'?t('有评分','Rated'):t('无评分','Unrated'));
 if(f.swap)z.push(t('有换技对照','Swap tested'));
 if(f.shiny)z.push(t('异色','Shiny'));
 if(f.favorites)z.push(t('已收藏','Favorites'));
 return z;
}
const detailMode=()=>t('自定形态','Custom');
// The displayed National Dex number groups alternate sizes and costumes,
// including in evolution previews. Raw helpers have no precomputed number.
// The collapsed dock reuses this localized line rather than filtering again.
function head(rows){
 const n=rows.length,species=new Set(rows.map(r=>r.dex??Visual.dexNumber(r.id))).size;
 const result=t(`${n} 只 · ${species} 种`,`${n} Pokémon · ${species} species`);
 const shiny=rows.filter(r=>(r.p||r).shiny).length;
 const filters=roster()?tokens():[];
 const detail=filters.length?filters:[glyph('sparkle',14)+' '+shiny+' '+t('只异色','Shiny')];
 $('h1').textContent=t('宝可梦盒','Pokémon Box');
 $('#lead').innerHTML=`<span data-box-results>${result}</span>`+detail.map(s=>`<i>·</i><span class="cx-lead-extra">${s}</span>`).join('');
}

const candyTitle=()=>enc(t('糖果与友情等级','Candy & Friendship Level'));
function tabsHTML(){
 if(!roster())return `<div class="cx-candy-nav"><button type="button" data-box="tab" data-i="all">${glyph('next',17)} Box</button>${Visual.item('candy',23)}<span>${candyTitle()}</span></div>`;
 return PageToolbar.specialties((key,html,label)=>{
   if(key==='any')return btn('all','',html,!ui.spec.size,'cx-spec',specialty().any);
   const active=ui.spec.has(key);
   return btn('spec',key,html,active,'cx-spec',(key==='All'?t('「全部」专长','All specialty'):label+t('专长',' specialty'))+(active?t('，再次点击取消',' · tap again to clear'):''));
 });
}
const downMark=()=>glyph('next',14).replace('<svg ','<svg class="cx-down" ');
const formText=mode=>mode==='base'?t('原形态','Box Form'):mode==='full'?t('最终进化','Fully Evolved'):
 mode==='upgraded'?t('完全强化','Fully Upgraded'):detailMode();
const toggleLabel=(label,active)=>label+(active?t('，再次点击取消',' · tap again to clear'):'');
const direction=()=>getSorts()[ui.sort][2]*(ui.reverse?-1:1);
const sortMetric=()=>ui.metric==='total'?totalKey():ui.metric;
function metricText(){
 if(projecting())return outputLabel(ui.output);
 if(localEnabled()&&!uniformSort())return data().some(p=>p.ratingKey)?t('个体评分','Card ratings'):measures().auto;
 return ui.metric==='auto'?measures().auto:outputLabel(sortMetric());
}
function sortTitle(){
 if(projecting())return outputLabel(ui.output);
 if(ui.sort==='pr')return 'PR · '+metricText();
 return getSorts()[ui.sort][0];
}
function formRail(mode,{ingredients=false}={}){
 const options=['full','upgraded'].map(value=>{
   const label=formText(value),selected=mode===value,desc=toggleLabel(label,selected);
   const content=`<span data-short="${value==='full'?t('进化','Evo'):t('强化','Max')}">${label}</span>`;
   if(ingredients)return `<button type="button" data-box="ingredient-form" data-i="${value}" aria-pressed="${selected}" aria-label="${desc}" title="${desc}">${content}</button>`;
   return btn('form',value,content,selected,'',desc);
 });
 return `<div class="cx-rail cx-form" role="group" aria-label="${t('进化与强化','Evolution and upgrades')}">${options.join('')}</div>`;
}
// Share the shortcuts and temporary selection between Box and Teams.
// The form, sorting and dish settings still belong to their own pages.
const comparisonLevel=()=>ui.level==='now'?'now':Number(ui.level);
function levelRail(draft){
 const minimum=draft?.minimum!=null;
 const level=minimum?String(draft.minimum):state.page!=='teams'&&actual()?'now':ui.level;
 const choices=minimum?defaultQuick:draft?.quickLevels??ui.quickLevels;
 const levels=choices.map(x=>{
   const label=toggleLabel((minimum?t('最低等级 ','Min Lv. '):'Lv. ')+x,level===x);
   if(minimum)return `<button type="button" data-box="minimum" data-i="${x}" aria-pressed="${level===x}" aria-label="${label}" title="${label}">${x}</button>`;
   return btn('level',x,x,level===x,'',label);
 }).join('');
 const title=t('快捷等级','Quick levels'),customize=t('自定义快捷等级','Customize quick levels');
 const rail=`class="cx-rail cx-level" role="group" aria-label="${minimum?t('最低等级','Minimum level'):t('对比等级','Compare level')}"`;
 const hint=t('长按修改显示的等级','Touch and hold to customize quick levels');
 const caption=levels?`<span class="cx-level-unit" aria-hidden="true">${t('等级','Level')}</span>`:'';
 const content=levels||btn('custom-levels','',title,null,'cx-empty-levels',customize);
 if(minimum)return `<div ${rail}>${caption}${content}</div>`;
 return `<div ${rail} data-bq-levels aria-keyshortcuts="F2 Shift+F10" title="${hint}">${caption}${content}</div>`;
}
function compactSortTitle(title){
 if(projecting())return ({
   'fx-food':t('主技能食材','Ingredients'),'fx-berries':t('主技能树果','Berries'),
   'fx-heal':t('活力回复量','Energy Recovery'),'fx-team':t('队友活力','Team Energy'),
   'fx-self':t('自身活力','Self Energy'),'fx-tasty':t('漂亮成功几率','Extra Tasty Rate'),
   'fx-checks':t('技能判定','Skill Checks')
 })[ui.output]||outputLabel(ui.output,true);
 return ({
   pr:'PR',gain:t('树果加成','Fav. gain'),prgain:t('树果加成 Δ PR','Fav. Δ PR'),alt:t('树果数量 S','Berry Finding S'),
   level:t('当前等级','Level'),order:t('原始顺序','Original'),dex:t('图鉴编号','Dex #'),
   yield:t('导入食材','Ingredients'),strength:t('导入能量','Imported Strength')
 })[ui.sort]||title;
}
function sortControl(){
 const title=sortTitle(),desc=t('排序','Sort by')+' · '+title,dir=direction(),icon=projecting()?outputIcon(ui.output):'';
 const compact=compactSortTitle(title);
 const choice=btn('sort','',`<small>${t('排序','Sort')}</small>${icon}<strong>${enc(title)}</strong>${compact===title?'':'<b>'+enc(compact)+'</b>'}`+downMark(),null,'cx-sort-choice',desc);
 const reverse=btn('reverse','',glyph(dir>0?'up':'down',19),null,'cx-reverse',dir>0?t('当前升序，切换到降序','Ascending, switch to descending'):t('当前降序，切换到升序','Descending, switch to ascending'));
 return `<div class="cx-sort-control">${choice}${reverse}</div>`;
}
function layoutControl(){
 return `<div class="cx-layout">${btn('layout','grid',glyph('grid',17),ui.layout==='grid','',t('卡片','Cards'))}${btn('layout','list',glyph('list',17),ui.layout==='list','',t('列表','List'))}</div>`;
}
function controls(tab){
 ui.tab=tab;
 configure();
 if(!roster()||!data().length)head(data());
 const tags=tokens();
 const placeholder=roster()?t('搜索名称或编号','Name or Dex #'):t('搜索宝可梦','Search Pokémon');
 const label=roster()?t('搜索名称、图鉴号、性格、技能或食材','Search by name, Dex number, nature, skill or ingredient'):placeholder;
 const addLabel=t('添加宝可梦','Add Pokémon');
 const add=`<button type="button" data-box="add" class="cx-add" aria-haspopup="dialog" aria-label="${addLabel}" title="${addLabel}">${icon('plus',21)}<span>${addLabel}</span></button>`;
 const filters=btn('filter','',glyph('filter',18)+'<b>'+t('筛选','Filter')+'</b>',null,'cx-filter'+(tags.length?' has-filters':''),[t('筛选','Filter'),...tags].join(' · '));
 const menu=btn('menu','',glyph('dots',21),null,'cx-icon',t('更多操作','More actions'));
 if(roster()&&window.BoxFilters){
   const widget=(label,art,html)=>({label,art,html});
   const controls={
     specialty:widget(t('专长','Specialty'),icon('star',19),tabsHTML()),
     levels:widget(t('快捷等级','Quick levels'),icon('up',20),levelRail()),
     forms:widget(t('进化与强化','Evolution and upgrades'),glyph('next',18),formRail(activeMode())),
     filter:widget(t('筛选','Filter'),glyph('filter',18),filters),
     search:widget(t('搜索','Search'),icon('search',18),PageToolbar.searchField(placeholder,label)),
     add:widget(addLabel,icon('plus',19),add),
     sort:widget(t('排序','Sort'),icon('sort',18),sortControl()),
     // View switches in place. A later widget editor must see the new choice.
     layout:{label:t('显示方式','View'),art:glyph('grid',17),get html(){return layoutControl()}},
     more:widget(t('更多操作','More actions'),glyph('dots',19),menu)
   };
   PageToolbar.mount('',BoxFilters.bar(ui,filterRows,controls));
   window.BoxWidgets?.place(tools.querySelector?.('.bq-controls'));
 }else PageToolbar.mount(tabsHTML()+PageToolbar.lookup(placeholder,'',label));
 const query=$('#query');
 if(query)query.value=state.q;
}

const colors=['#d3c9b5','#ffb58a','#83c1fc','#ffcb54','#92d281','#89ddd5','#faad95','#c89eda','#e5bb86','#b0bcff','#ffa2c7','#bdd662','#d1bb9a','#aaa5e3','#96c0f9','#afb1c5','#a7c5ca','#f5b3d4'];
const image=(folder,index,title='')=>`<img src="img/${folder}/${index}.webp" width="22" height="22" alt="" loading="lazy" title="${enc(title)}">`;
const formats=[0,1,2,3].map(maximumFractionDigits=>new Intl.NumberFormat('en-US',{maximumFractionDigits}));
const numVal=(x,places=2)=>Number.isFinite(x)?formats[places].format(x):'—';
function reading(r,rating){
 if(ui.sort==='registered'&&valid(r.score)){
  return `<span class="cx-output cx-registered"><span>${glyph('calendar',15)}${t('相遇','Date Met')}</span><time datetime="${r.score}">${r.score}</time>${rating}</span>`;
 }
 if(r.run)return `<span class="cx-output cx-out-rank"><span>${outputIcon(ui.output,16,r.run)}${enc(outputLabel(ui.output,true))}</span><b>${outputValue(ui.output,r.score)}</b>${rating}</span>`;
 const {row,metric}=r.item;
 let title='',value='',artwork='';
 if(['peak','ratio','gain','prgain','alt','strength','level','yield'].includes(ui.sort)){
  title=getSorts()[ui.sort][0];value=numVal(r.score,ui.sort==='prgain'?3:2);
  if(ui.sort==='ratio')value=Number.isFinite(r.score)?numVal(100*r.score,1)+'%':'—';
  if(['gain','prgain','alt'].includes(ui.sort)&&r.score>0)value='+'+value;
  if(ui.sort==='level')value='Lv. '+(r.p.levelUnknown?'—':r.p.level);
 }else if(actual()&&!localEnabled()){
  title=t('导入时能量','Imported Strength');value=numVal(r.p.stats?.strength);
 }else if(row&&r.item.key&&r.p.ratingKey){
  const key=r.item.key;
  title=enc(outputLabel(key,true));value=outputValue(key,row.value);artwork=outputIcon(key,16,r.item.model);
 }else if(row){
  title=metric==='total'&&row.fav?outputLabel('favorite'):measures()[metric];value=numVal(row.value,metric==='skill'?3:2);
  const foodId=r.item.model?.[metric==='ingA'?'foodA':'foodB']??r.p.ingredients[metric==='ingA'?0:1];
  artwork=metric==='ingA'||metric==='ingB'?image('food',foodId):Visual.item(sym[metric],16);
 }else{
  title=r.item.pending?t('评分中','Rating…'):r.item.locked?t('未解锁','Locked'):t('暂无评分','No result');value='—';
 }
 return `<span class="cx-output"><span>${artwork}${title}</span><b>${value}</b>${rating}</span>`;
}
const subLevels=[10,25,50,70,80];
const knownIngredients=r=>!!r.run||r.p.ingredients.length===3;
const ingredientLocked=(r,i)=>knownIngredients(r)&&r.lv<[1,30,60][i];
const knownSlots=r=>r.displayed.subSkills.length===5||!!r.item.model;
function subName(id){
 return id===null?t('空槽','Empty'):lang==='zh'&&window.BoxNames?.sub?.(id)||art.subSkill[id];
}
const subColor=id=>id<=5||id===8||id===18?'gold':[6,9,12,14].includes(id)?'silver':'blue';
function subIcon(id,i,level,known=true){
 const name=enc((known||id===null?'Lv. '+subLevels[i]+' · ':'')+subName(id));
 if(id===null)return `<span class="cx-empty-sub" role="img" aria-label="${name}" title="${name}"></span>`;
 return `<img class="${subColor(id)}${known&&subLevels[i]>level?' cx-off':''}" width="23" height="23" src="img/subSkill/${id}.webp" alt="${name}" title="${name}" loading="lazy">`;
}
function subIcons(ids,level,known=ids.length===5){
 return ids.map((id,i)=>subIcon(id,i,level,known)).join('')||'—';
}
function talents(r){
 return `<span class="cx-talents" role="group" aria-label="${t('副技能','Sub Skills')}">${subIcons(r.displayed.subSkills,r.lv,knownSlots(r))}</span>`;
}
function candyInfo(p){
 const rows=BoxStore.candyRows?.()??BoxStore.live.candy,idx=rows.findIndex(c=>c.family.includes(p.id));
 const quantity=rows[idx]?.count,amount=quantity==null?'—':numVal(Number(quantity),0);
 const icon=Visual.candy?.(p.id,16)??Visual.item('candy',16);
 const label=candyTitle()+' · '+amount;
 return idx<0?`<span class="cx-candy" aria-label="${label}">${icon} —</span>`:
   `<button type="button" class="cx-candy" data-box="family" data-i="${idx}" data-id="${p.id}" aria-label="${label}" title="${label}">${icon}${amount}${glyph('next',11)}</button>`;
}
function effectsFor(p){
 const effects=Production.natureEffects(p);
 if(p.mint)return [{kind:'mint',stat:'mint',mark:'=',label:t('已使用净白薄荷，没有性格带来的特色','Neutralizing Mint · No stat changes')}];
 if(!effects)return [{kind:'unknown',mark:'?',label:t('未记录性格，效果未知','Unknown effects · No nature recorded')}];
 if(!effects.up)return [{kind:'even',mark:'=',label:t('没有性格带来的特色','No stat changes')}];
 const labels={
  speed:t('帮忙速度','Speed of Help'),mood:t('活力回复量','Energy Recovery'),
  ingredient:t('食材发现率','Ingredient Finding'),mainSkill:t('主技能发动几率','Main Skill Chance'),
  exp:t('EXP获得量','EXP Gains')
 };
 return ['up','down'].map(kind=>{
  const stat=effects[kind],name=labels[stat];
  const label=kind==='up'?t(name+'提升','Increased '+name):t(name+'降低','Decreased '+name);
  return {kind,stat,mark:glyph(kind,14),label};
 });
}
function effectIcon({kind,stat,mark}){
 const img=stat?`<img src="img/specialty/${stat}.webp" alt="" width="17" height="17">`:'';
 return `<span class="cx-effect cx-effect-${kind}" aria-hidden="true">${img}${mark}</span>`;
}
// Use the team's resolved build, independent of Box sorting or form filters.
function teamTraits(p,run,upgraded){
 const helper=upgraded?upgradeHelper(p,run.level):p;
 const subs=helper.subSkills.slice(0,run.activeSubSkills),effects=effectsFor(p);
 const nature=[natureName(p.nature),...effects.map(e=>e.label)].join(' · ');
 const skill=lang==='zh'&&window.DexPickers?.skillAlias(String(run.effectSkill))||Production.skills[run.effectSkill];
 const main=run.id==='151'
   ? t('十项全能','Versatile')+' · MAX Lv. '+run.skillLevel+' → '+skill+' Lv. '+run.effectSkillLevel
   : skill+' · MAX Lv. '+run.skillLevel;
 return {
   label:enc([main,...subs.map(subName),nature].join(' · ')),
   main:enc(main),nature:enc(nature),
   subs:subs.map((id,i)=>({id,color:id&&subColor(id),title:enc('Lv. '+subLevels[i]+' · '+subName(id))})),
   effects
 };
}
function natureSummary(p){
 const effects=effectsFor(p),name=natureName(p.nature);
 const label=enc([name,...effects.map(e=>e.label)].join(' · '));
 return {label,html:`<b>${enc(name)}</b>${effects.map(effectIcon).join('')}`};
}
function natureRow(p,i){
 const {label,html}=natureSummary(p);
 return `<span class="cx-nature"><button type="button" class="cx-effects" data-cx="effects" data-v="${i}" aria-haspopup="dialog" aria-label="${label}" title="${label}">${html}</button></span>`;
}
function effectPanel(p){
 const rows=effectsFor(p).map(e=>`<p>${effectIcon(e)}${enc(e.label)}</p>`);
 return headSheet(enc(natureName(p.nature)))+`<div class="cx-sheet-body cx-effect-info">${rows.join('')}</div>`;
}
// Both the card and the level picker resolve the exact same observation.
// The detail controls never change the roster's selected scenario.
function savedScore(p,run,key,final,level,entry){
 if(ui.upgraded||!run||run.id==='151'&&run.effectSkill!==p.mainSkill)return;
 if(run.id!==p.id&&p.ribbon&&!run.omitRibbon)return;
 const metric=archiveMetric(key),fav=key==='favorite';
 if(!['total','berry','skill','ingA','ingB'].includes(metric))return;
 let record;
 if(level==='now'&&run.id===p.id)record=Ratings.match(p,'box');
 else{
   const berryMode=final?'evolved':ui.fruit==='box'?'box':'max';
   const opts={level:String(run.level),metric,fav,berryMode,finalMode:final?'final':'box'};
   record=(entry?.metric===metric&&entry.fav===fav?entry:Ratings.entry(p,opts)).record;
 }
 if(record?.id!==run.id)return;
 const row=RatingView.run(record,{level:run.level,metric,fav});
 if(!row)return;
 const target=metric==='ingA'?run.foodA:metric==='ingB'?run.foodB:null;
 if(row.targetFood&&row.targetFood!==food[target-1]?.name)return;
 // Old original-skill observations and a few superseded configurations
 // belong in history. Never put their PR on a different daily output.
 const original=!projecting()&&ui.fruit==='box'&&!final&&Production.specialty(p.id)==='Berries';
 if(!original){
   const skillLevel=isFood(metric)?run.naturalSkillLevel:run.skillLevel;
   // A legacy row without an evaluated skill level can use a different
   // reference pool even when the displayed target value happens to match.
   if(row.skillLevel!==skillLevel)return;
   const expected=BoxRanks.value(run,key);
   const tolerance=metric==='skill'?0.0005:0.005;
   if(!Number.isFinite(expected)||!Number.isFinite(row.value)||Math.abs(row.value-expected)>tolerance+1e-8)return;
 }
 return {...row,source:'measured'};
}
// Archive-only fallback for hosts without the percentile module.
function measuredRow({p,item,id,lv,run}){
 if(run)return savedScore(p,run,ui.output,desiredFinal(item.rule.specialty),ui.level);
 if(ui.level==='now'){
  const metric=ui.metric==='auto'?item.rule.primary:ui.metric;
  return RatingView.run(Ratings.match(p,'box'),{level:lv,metric,fav:metric==='total'&&ui.fav});
 }
 if(item.record?.id===id&&item.row?.level===lv)return item.row;
}
function cardName(label){
 const {name,form}=BoxNames.parts(label);
 return form?`<span>${enc(name)}<span class="cx-variant">${enc(form)}</span></span>`:enc(name);
}
function cardState(r){
 const {p,id,item,dex,berry,run,record}=r;
 const model=run||item.model;
 const row=localEnabled()?item.row:measuredRow(r);
 const badge=row?RatingView.donut(row.pr,32):`<span class="cx-unrated">PR ${item.pending?'…':'—'}</span>`;
 // Output rankings use the modeled MAX level. In the ordinary Box
 // show the saved level plus projected evolutions and unlocked bonuses.
 const level=model?shownSkill(p,model,r.lv):record?.maxSkillLevel||p.skillLevel;
 const lv=actual()&&p.levelUnknown?'—':r.lv;
 const unknownSkill=p.skillLevelUnknown&&!ui.upgraded&&!projecting();
 const skillLv='Lv. '+(unknownSkill?'—':level);
 const maxed=!unknownSkill&&(model?level===model.skillLevel:!!record?.maxSkillLevel);
 const label=run?t('产出排名第 '+r.rank+' 名','Output rank '+r.rank):t('全国图鉴编号','National Pokédex')+' #'+dex;
 const number=run?`<span class="cx-rank" data-rank="${r.rank}">#${r.rank}</span>`:'#'+dex;
 const num=`<span class="cx-number" role="img" aria-label="${label}${p.shiny?t(' · 异色',' · Shiny'):''}" title="${label}">${number}${p.shiny?glyph('sparkle',15):''}</span>`;
 const prTitle=row?[t('同种 PR','Species PR'),item.key?outputLabel(item.key):run?outputLabel(ui.output):measures()[row.metric],!item.key&&!run&&row.fav?t('喜欢的树果','Favorite Berry'):'','Lv. '+(lv==='—'?lv:row.level)].filter(Boolean).join(' · '):
   item.pending?t('评分中','Rating…'):item.locked?t('此等级尚未解锁','Locked at this level'):t('暂无对应的 PR','No matching PR');
 const rating=`<span class="cx-ring" title="${enc(prTitle)}">${badge}</span>`;
 const name=speciesName(id),detail=name+' · Lv. '+lv+' · '+natureName(p.nature);
 const type=record?.type||p.type,evolved=!!record&&record.id!==p.id;
 // A different saved build, form or language requires a full diff.
 const fixed=[lang,id,dex,berry,type,evolved,r.deferred,r.spec,r.skill,knownSlots(r),knownIngredients(r)].join('|');
 return {fixed,p,skills:r.displayed.subSkills,upgraded:ui.upgraded,candy:BoxStore.live.candy,
   lv,detail,num,rated:!!row,
   skillLv,maxed,output:reading(r,rating),type,evolved,helper:name};
}
function card(r,state){
 const {p,id,i,dex,berry}=r;
 const {detail,num,rated,skillLv,maxed,output,type,evolved,helper}=state;
 const save=`<button type="button" class="star cx-save" data-box="favorite" data-i="${i}" aria-pressed="${!!p.favorite}" aria-label="${t('收藏','Favorite')} · ${enc(detail)}">${icon('star',21)}</button>`;
 const splash=Visual.full(id,p.shiny,'cx-sprite',false);
 const changed=r.deferred?`<span class="cx-from cx-pending">${t('原形态','Base')}</span>`:evolved?`<span class="cx-from" title="${enc(names[p.id])}">${image('dex',p.id,names[p.id])}${glyph('arrow',13)}</span>`:'';
 const items=p.ingredients.map((f,i)=>`<span class="${ingredientLocked(r,i)?'locked':''}">${image('food',f,food[f-1]?.name)}</span>`).join('');
 const fruit=`<span class="cx-card-fruit">${image('berry',berry,art.berry[berry])}</span>`;
 const identity=`<div class="cx-title"><button class="cx-detail" data-box="detail" data-i="${i}" type="button" aria-label="${enc(detail)}"></button><strong>${image('type',type,art.type[type])}${cardName(helper)}</strong><div class="cx-family"><small>Lv. ${state.lv}</small>${candyInfo(p)}</div></div>`;
 const mainSkill=id==='151'?Production.defaults(id).mainSkill:r.skill;
 const mini=`<span class="cx-mini">${items}<i></i>${Visual.skill(mainSkill,17)}<em class="${maxed?'cx-gold':''}">${skillLv}</em></span>`;
 return `<article class="cx-card" data-i="${i}" data-dex="${dex}"${ui.upgraded?' data-upgraded':''} data-spec="${r.spec}" data-rated="${rated?'yes':'no'}" style="--shade:${colors[type-1]};--type-art:url(img/type/${type}.webp)">
  <div class="cx-art">${num}${splash}${fruit}${changed}</div>${identity}${mini}${talents(r)}${natureRow(p,i)}${output}${save}</article>`;
}
function visibleRows(){
 configure();
 const rows=sorted(filterRows());
 head(rows);
 return rows;
}
function content(){
 const rows=visibleRows();
 return rows.length?`<div class="cx-grid${ui.layout==='list'?' cx-list':''}">${rows.map(r=>card(r,cardState(r))).join('')}</div>`:`<section class="cx-empty">${Visual.full('54',false,'cx-sprite')}<h2>${t('没有符合条件的宝可梦','No matches')}</h2>${btn('clear','',t('清空筛选','Clear filters'),null,'cx-primary')+btn('sort','',t('更改排序','Change sort'),null,'cx-neutral')}</section>`;
}
// Keep decoded portraits and controls mounted while levels, ranks and PR change.
// A template is inert, so comparing the new markup never fetches a second image.
const renderedCards=new WeakMap();
function patchCard(node,next){
 if(node.isEqualNode(next))return;
 if(node.nodeType!==1||node.nodeName!==next.nodeName){node.replaceWith(next);return}
 for(const name of node.getAttributeNames())if(!next.hasAttribute(name))node.removeAttribute(name);
 for(const attr of next.attributes){
   // The translator remembers each text/attribute node's original value.
   if(node.getAttribute(attr.name)!==attr.value)node.setAttributeNode(attr.cloneNode());
 }
 const before=[...node.childNodes],after=[...next.childNodes];
 for(let i=0;i<Math.max(before.length,after.length);i++){
   if(!before[i])node.append(after[i]);
   else if(!after[i])before[i].remove();
   else patchCard(before[i],after[i]);
 }
}
// Keep every card current, including offscreen cards. A level change usually
// affects only locks, numbers and the PR ring. Never reparse the portrait.
function patchValues(el,r,old,next,template){
 function fragment(selector,html){
   template.innerHTML=html;
   patchCard(el.querySelector(selector),template.content.firstElementChild);
 }
 if(old.num!==next.num)fragment('.cx-number',next.num);
 if(old.rated!==next.rated)el.dataset.rated=next.rated?'yes':'no';
 if(old.output!==next.output)fragment('.cx-output',next.output);
 if(old.skillLv!==next.skillLv||old.maxed!==next.maxed){
   const skill=el.querySelector('.cx-mini em');
   skill.textContent=next.skillLv;
   skill.classList.toggle('cx-gold',next.maxed);
 }
 if(old.upgraded!==next.upgraded)el.toggleAttribute('data-upgraded',next.upgraded);
 const changedSkills=old.skills!==next.skills&&next.skills.some((id,i)=>id!==old.skills[i]);
 if(changedSkills)fragment('.cx-talents',talents(r));
 if(old.lv===next.lv)return;
 el.querySelector('.cx-family small').textContent='Lv. '+next.lv;
 const label=document.createAttribute('aria-label');
 label.value=next.detail;
 el.querySelector('.cx-detail').setAttributeNode(label);
 el.querySelector('.cx-save').setAttribute('aria-label',t('收藏','Favorite')+' · '+next.detail);
 el.querySelectorAll('.cx-mini > span').forEach((slot,i)=>slot.classList.toggle('locked',ingredientLocked(r,i)));
 if(!changedSkills&&knownSlots(r)){
   const slots=el.querySelector('.cx-talents').children;
   r.displayed.subSkills.forEach((id,i)=>{
     if(id!==null)slots[i].classList.toggle('cx-off',subLevels[i]>r.lv);
   });
 }
}
function updateGrid(host){
 const grid=host.firstElementChild;
 if(!grid?.classList.contains('cx-grid')||!roster()||!data().length)return false;
 const rows=visibleRows();
 if(!rows.length)return false;
 const active=document.activeElement;
 const cards=new Map([...grid.children].map(el=>[Number(el.dataset.i),el]));
 const visible=new Set(rows.map(r=>r.i));
 for(const [i,el] of cards)if(!visible.has(i))el.remove();
 grid.classList.toggle('cx-list',ui.layout==='list');
 const template=document.createElement('template');
 let cursor=grid.firstElementChild;
 for(const row of rows){
   let el=cards.get(row.i);
   const old=renderedCards.get(el),next=cardState(row);
   if(old&&old.p===next.p&&old.candy===next.candy&&old.fixed===next.fixed){
     patchValues(el,row,old,next,template);
   }else{
     template.innerHTML=card(row,next);
     const fresh=template.content.firstElementChild;
     if(el)patchCard(el,fresh);
     else el=fresh;
   }
   renderedCards.set(el,next);
   if(el===cursor)cursor=cursor.nextElementSibling;
   else if(grid.moveBefore&&el.isConnected)grid.moveBefore(el,cursor);
   else grid.insertBefore(el,cursor);
 }
 // Older WebKit can blur a button when its card changes position.
 if(active!==document.activeElement&&grid.contains(active))active.focus({preventScroll:true});
 return true;
}
const refresh=()=>{
 if(state.page!=='box')return;
 const scroll=tools?.querySelector?.('.bq-controls')?.scrollTop;
 toolbar();render();
 if(scroll){
   const grid=tools.querySelector('.bq-controls');
   if(grid)grid.scrollTop=scroll;
 }
};
// Anchor the first visible row under the open toolbar. Both layouts stretch
// cells to their row height, so their bottom edges are in document order.
function visibleCard(grid,top){
 if(top>=window.innerHeight||grid.getBoundingClientRect().top>=top)return;
 const cards=grid.children;
 let lo=0,hi=cards.length;
 while(lo<hi){
   const mid=(lo+hi)>>1;
   if(cards[mid].getBoundingClientRect().bottom<=top)lo=mid+1;
   else hi=mid;
 }
 const card=cards[lo];
 if(!card)return;
 const before=card.getBoundingClientRect();
 const fraction=Math.max(0,(top-before.top)/before.height);
 const edge=Math.max(top,before.top);
 return ()=>{
   const after=card.getBoundingClientRect();
   const delta=after.top+fraction*after.height-edge;
   if(Math.abs(delta)>=1)window.scrollBy({top:delta,behavior:'instant'});
 };
}
function switchLayout(layout,keyboard){
 if(ui.layout===layout)return;
 ui.layout=layout;
 Ratings.setLayout(layout==='list'?'compact':'cards');
 const grid=document.querySelector('#result > .cx-grid');
 if(!grid)return refresh();
 // No model, order, or cell contents change. Keep all mounted buttons,
 // including the toolbar and its scroll position, through the reflow.
 const restore=visibleCard(grid,tools.getBoundingClientRect().bottom);
 const buttons=tools.querySelectorAll('.cx-layout [data-cx="layout"]');
 for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.v===layout));
 grid.classList.toggle('cx-list',layout==='list');
 restore?.();
 if(keyboard){
   const active=Array.from(buttons).find(b=>b.dataset.v===layout);
   (active?.offsetWidth?active:Array.from(buttons).find(b=>b.offsetWidth))?.focus({preventScroll:true});
 }
 window.PageDock?.refresh();
}
function heading(s,lead=''){return `<h3>${lead}${s}</h3>`}
const rowsOf=(key,choices,current)=>`<div class="cx-choice">${Object.entries(choices).map(([v,l])=>btn(key,v,l,String(current)===v)).join('')}</div>`;
const headSheet=label=>`<div class="cx-sheet-head"><h2 id="cx-title">${label}</h2>${btn('close','',glyph('close',20),null,'cx-icon',t('关闭','Close'))}</div>`;
const switcher=(id,title,status,detail='')=>btn(id,'',`<span><b>${title}</b>${detail?`<small>${detail}</small>`:''}</span><i></i>`,status,'cx-switch');
const boxes={
 common:['registered','pr','regular','favorite','skill','food','level','dex'],
 power:['regular','favorite','berry','berryCount'],
 ability:['skill','fx-strength','fx-shards','fx-helps','fx-heal','fx-team','fx-self','fx-food','fx-berries','fx-pot','fx-tasty','fx-zone','fx-candy','fx-juice','fx-checks'],
 food:['food','ingA','ingB',...YIELDS.map(f=>"food-"+f.id)],
 other:['ratio','peak','gain','prgain','alt','name','order','strength','yield']
};
const ratingKeys=['auto','regular','favorite','berry','berryCount','skill','food','ingA','ingB'];
const ratingLabel=key=>!key||key==='auto'?measures().auto:outputLabel(key);
function previewContext(draft,i,original){
 const p=draft===data()[i]?draft:window.Box?.previewHelper?.(i,draft)??draft;
 const level=original?'now':ui.level,rule=Ratings.plan(p),lv=level==='now'?p.level:+level;
 const final=!original&&desiredFinal(rule.specialty),mode=mewMode(p),base=specialtyKey(rule,lv,!original&&ui.fav);
 const select=key=>BoxRanks.select(original?p:buildFor(p,lv),lv,final,key,mode,!original&&ui.keepRibbon);
 function read(key){
   const run=select(key),ok=available(run,key);
   const rating=ok?ratingScore(p,run,key,final,level):{};
   const row=rating.saved??rating.score;
   return {run,key,label:ratingLabel(key),value:ok?outputValue(key,BoxRanks.value(run,key)):'—',
     pending:!!rating.pending,pr:row?.pr,disabled:!ok};
 }
 return {p,rule,lv,mode,base,read,select};
}
function ratingPreview(draft,i,original=false){
 const {p,lv,mode,base,read}=previewContext(draft,i,original);
 let result=read(draft.ratingKey??base);
 if(result.disabled&&result.key!==base)result=read(base);
 return {...result,...(original?{}:skillPreview(p,result.run)),p,i,id:result.run?.id??p.id,lv,mode,automatic:mode==='best',visible:true};
}
function ratingOptions(draft,i,original=false){
 const {rule,lv,base,read,select}=previewContext(draft,i,original);
 const fixed=!original&&forcedKey(rule,lv);
 const make=key=>{
   const metric=key==='auto'?base:key;
   const {run,label,value,pr,pending,disabled}=read(metric);
   return {key,label:key==='auto'?ratingLabel(key)+' · '+label:label,
     icon:outputIcon(metric,21,run),value,pr,pending,disabled:key!=='auto'&&disabled};
 };
 const auto=make('auto'),run=select(base);
 const applicable=r=>!r.disabled||r.key===draft.ratingKey;
 // A and B already identify their ingredient. Only add other produced
 // foods, including a third slot and applicable skill drops, once.
 const foods=boxes.food.filter(k=>!k.startsWith('food-')||
   ![run?.foodA,run?.foodB].includes(+k.slice(5))||k===draft.ratingKey).map(make)
   .filter(r=>!r.key.startsWith('food-')||applicable(r));
 return {id:run?.id??draft.id,level:lv,override:fixed?'Box · '+ratingLabel(fixed):'',
   groups:[{title:'',rows:[auto]},
     {title:t('能量与树果','Strength & berries'),rows:boxes.power.map(make)},
     {title:t('技能','Skills'),rows:boxes.ability.map(make).filter(applicable)},
     {title:t('食材','Ingredients'),rows:foods}]};
}
function sortLabel(k){
 if(isTotal(k))return measures().total;
 const labels={pr:t('同种 PR','Species PR'),auto:measures().auto,skill:t('主技能发动次数','Main Skill Triggers'),
 'fx-food':t('技能食材','Main Skill Ingredients'),'fx-berries':t('技能树果','Main Skill Berries'),alt:t('树果数量 S 增益','Berry Finding S Gain')};
 return labels[k]||getSorts()[k]?.[0]||outputLabel(k);
}
function sortIcon(k){
 if(k==='registered')return glyph('calendar',21);
 const symbol={pr:'PR',level:'▥',dex:'#',name:'A',order:'☷',peak:'★',ratio:'%',gain:'+',prgain:'Δ',alt:'S',auto:'PR'};
 if(symbol[k])return `<b class="cx-symbol">${symbol[k]}</b>`;
 return outputIcon(k==='strength'?'regular':k==='yield'?'food':k,21);
}
function sortResults(){
 const {tab,query,mode}=edit,all=getSorts();
 const parts=block(query).split(' ').filter(Boolean);
 const group=(label,keys,style='')=>{
   // Keep the complete catalog for individual Pokémon but offer a single
   // Total Strength option in every Sort tab, search and PR submenu.
   keys=keys.filter(k=>!isTotal(k)||k===totalKey());
   if(!keys.length)return '';
   return (label?heading(label):'')+`<div class="cx-picks ${style}">${keys.map(k=>{
     const active=mode?(mode==='rating'?edit.rating:sortMetric())===k:projecting()?ui.output===k:ui.sort===k;
     const key=mode?'rate-by':k==='pr'?'sort-sub':all[k]?'order':'project';
     const name=sortLabel(k);
     const art=style==='cx-pick-basic'?'':style==='cx-pick-list'?
       `<span class="cx-pick-icon" aria-hidden="true">${sortIcon(k)}</span>`:sortIcon(k);
     const tail=k==='pr'?`<small>${enc(sortMetric()==='auto'?measures().auto:outputLabel(sortMetric()))}${glyph('next',14)}</small>`:active&&style==='cx-pick-list'?icon('check',18):'';
     return btn(key,k,art+`<span>${enc(name)}</span>`+tail,active,'',name);
   }).join('')}</div>`;
 };
 const tip=txt=>`<div class="cx-advice">${glyph('info',16)}<span>${txt}</span></div>`;
 const catalog=Object.values(boxes).flat();
 const metrics=mode==='rating'?ratingKeys.slice(1):ratingKeys;
 const skill=boxes.ability,other=boxes.other;
 if(parts.length){
   const aliases={
     registered:'相遇 登记 注册 添加 日期 最新 最近 registered registration added date met newest oldest',
     [totalKey()]:'strength normal regular favorite berries 普通 一般 喜欢 偏好 能量 树果',
     skill:'proc trigger 发动 技能 触发',berry:'树果 berry',berryCount:'树果 berry',
     'fx-heal':'活力 治疗 恢复 heal','fx-team':'活力 治疗 恢复 heal teammates','fx-self':'活力 治疗 恢复 heal',
     'fx-tasty':'漂亮成功 美味 几率 料理 chance','fx-pot':'锅 料理 cooking','fx-shards':'dream shards 碎片 碎夢',dex:'图鉴 number 编号',alt:'bfs'
   };
   const matches=[...new Set(mode?metrics:catalog)].filter(k=>{
     const id=k.startsWith('food-')?+k.slice(5):null;
     const fx=k.startsWith('fx-')?DexPickers.outputs[k.slice(3)]:null;
     const key=block([sortLabel(k),k,aliases[k],all[k]?.[1],...(fx?['技能 skill',...fx.slice(0,2)]:[]),id?food[id-1].name+' 食材 ingredient '+DexPickers.foodLabel(id,'zh')+' '+DexPickers.foodLabel(id,'en'):''].join(' '));
     return parts.every(q=>key.includes(q));
   });
   return group('',matches,'cx-pick-list')||tip(t('没有匹配的排序项','No matching sort options'));
 }
 if(mode==='rating')return group('',metrics,'cx-pick-list');
 if(mode)return group('',metrics,'cx-pick-list')+tip(t('PR 按同种宝可梦的相同形态和等级比较。按专长时，每只宝可梦使用自己的主要指标。','PR compares the same species, form and level. By specialty uses each helper’s primary metric.'));
 if(tab==='common')return group('',boxes.common,'cx-pick-list')+tip(ui.sort==='registered'?all.registered[1]:t('总能量包含树果、料理和主技能提供的能量。','Total Strength includes Berries, cooking and applicable Main Skills.'));
 if(tab==='power')return group('',[totalKey()],'cx-pick-list')+group(t('仅树果','Berries only'),boxes.power.slice(2))+tip(t('开启喜欢的树果时，总能量按卡比兽喜欢该树果计算。','Favorite Berries calculates Total Strength as if Snorlax prefers each helper’s berry.'));
 if(tab==='ability')return group(t('发动与能量','Triggers & Strength'),skill.slice(0,4))+group(t('活力回复','Energy Recovery'),skill.slice(4,7))+group(t('收集与料理','Collecting & cooking'),skill.slice(7,11))+
   `<details class="cx-fold" ${skill.slice(11).includes(ui.output)?'open':''}><summary>${t('其他技能产出','Other effects')}<span>4 ${glyph('next',17)}</span></summary>${group('',skill.slice(11))}</details>`;
 if(tab==='food')return group(t('每日数量','Per day'),boxes.food.slice(0,3),'cx-pick-totals')+group(t('按单种食材','One ingredient'),boxes.food.slice(3),'cx-pick-food')+
   tip(t('只比较能直接采集该食材的宝可梦。','Only helpers gathering this ingredient directly are compared.'));
 const current=edit.rating;
 return btn('sort-sub','rating',sortIcon(current)+t('当前指标','Metric')+`<strong>${enc(sortLabel(current))}</strong>`+glyph('next',15),null,'cx-metric-link')+
   group(t('评分表现','Performance'),other.slice(0,5),'cx-pick-basic')+
   group(t('整理宝可梦盒','Organize Box'),other.slice(5,7),'cx-pick-basic')+
   group(t('导入时记录','Imported stats'),other.slice(7),'cx-pick-basic')+
   tip(t('增益按总能量对照。无对应记录的排在最后。','Gains compare total strength. Missing values go last.'));
}
function sortPanel(){
 const byTime=ui.sort==='registered'&&!edit.mode&&edit.tab==='common';
 const directions=byTime?[t('最新优先','Newest first'),t('最早优先','Oldest first')]:[t('从高到低','Descending'),t('从低到高','Ascending')];
 const labels={common:t('常用','Top'),power:t('能量','Strength'),ability:t('技能','Skills'),food:t('食材','Ingredients'),other:t('其他','More')};
 const title=edit.mode?btn('sort-back','',glyph('next',18),null,'cx-sort-back',t('返回','Back'))+(edit.mode==='pr'?t('同种 PR','Species PR'):t('评分指标','Metric')):t('排序','Sort by');
 // Preserve access for players with an older or intentionally minimal layout.
 const fallback=window.BoxFilters?.hasControl('favBerry')?'':btn('fav-berry','',t('喜欢的树果','Favorite Berries'),ui.fav,'cx-fav-berry');
 const top=headSheet(title)+`<div class="cx-sort-head">
   <div class="cx-sort-lookup"><label class="cx-search">${icon('search',17)}<input type="search" id="cx-find" aria-label="${t('搜索排序项','Find sort option')}" placeholder="${t('搜索排序项，如梦之碎片','Search, e.g. Dream Shards')}" autocomplete="off" value="${enc(edit.query)}"></label>${fallback}</div>
   ${edit.mode?'':`<div class="cx-sort-tabs">${Object.entries(labels).map(([k,v])=>btn('sort-tab',k,v,k===edit.tab)).join('')}</div>`}
   <div class="cx-rail cx-sort-dir">${[-1,1].map((d,i)=>btn('dir',d,glyph(d>0?'up':'down',15)+directions[i],edit.dir===d)).join('')}</div>
  </div>`;
 return top+`<div class="cx-sheet-body cx-sort-scroll">${sortResults()}</div>`;
}
const activeForm=f=>f.upgraded?'upgraded':f.fruit==='evolved'&&f.others==='final'?'full':f.fruit!=='evolved'&&f.others==='box'?'base':'mixed';
function changeQuickLevel(draft,value){
 if(value==='default'){draft.quickLevels=defaultQuick;return}
 if(!quickChoices.includes(value))return;
 const selected=new Set(draft.quickLevels);
 if(!selected.delete(value))selected.add(value);
 if(selected.size<=quickLimit)draft.quickLevels=quickChoices.filter(lv=>selected.has(lv));
}
function saveQuickLevels(draft){
 if(draft.quickLevels.join()===ui.quickLevels.join())return false;
 if(!draft.quickLevels.includes(draft.level))draft.level='now';
 try{localStorage.setItem(quickKey,JSON.stringify(draft.quickLevels))}catch{}
 return true;
}
function quickLevelEditor(selected=edit.quickLevels,compact=false){
 const count=selected.length;
 const choices=quickChoices.map(lv=>{
   const picked=selected.includes(lv);
   return `<button type="button" data-cx="level" data-v="${lv}" aria-pressed="${picked}" ${!picked&&count===quickLimit?'disabled':''}>${lv}</button>`;
 });
 const title=t('快捷等级','Quick levels'),status=`<span role="status">${count} / ${quickLimit}</span>`;
 const resetLabel=t('默认','Default');
 const restore=btn('quick-default','',glyph('reset',compact?17:14)+(compact?'':'<span>'+resetLabel+'</span>'),null,state.page==='teams'?'cx-neutral':'',resetLabel);
 const group=`<div class="cx-quick-choices" role="group" aria-label="${title}">${choices.join('')}</div>`;
 if(state.page==='teams')return headSheet(`<span class="cx-quick-title">${title}${status}</span>`)+
   `<div class="cx-sheet-body cx-comparison">${group}</div>
    <div class="cx-sheet-foot">${restore}${btn('apply','',t('应用','Apply'),null,'cx-primary')}</div>`;
 const actions=compact?`<button type="button" data-level-action="cancel" aria-label="${t('取消','Cancel')}">${icon('close',17)}</button>
   <button type="button" data-level-action="done" aria-label="${t('完成','Done')}">${icon('check',18)}</button>`:'';
 return `<div class="cx-quick-title"><h3>${title}</h3>${status}${restore}${actions}</div>
  ${group}`;
}
// Keep the level choices local to this popup until Done. The toolbar editor
// still owns the final save, together with the PR preset and widget order.
function editQuickLevels(){
 const draft={quickLevels:ui.quickLevels,level:ui.level};
 const rail=()=>tools.querySelector('[data-bq-levels]');
 function choose({anchor,value,apply}){
   const pending={quickLevels:value};
   const title=t('快捷等级','Quick levels');
   const html=`<div class="bq-level-body">${quickLevelEditor(pending.quickLevels,true)}</div>`;
   const popup=BoxFocus.open({anchor,html,label:title,className:'bq-level-picker',onClose(accepted){
     if(accepted&&anchor.isConnected)apply(pending.quickLevels);
   }});
   popup.dialog.addEventListener('click',e=>{
     const b=e.target.closest('button');
     if(!b)return;
     const {levelAction,cx,v}=b.dataset;
     if(levelAction)return popup.close(levelAction==='done');
     if(cx!=='quick-default'&&cx!=='level')return;
     changeQuickLevel(pending,cx==='level'?v:'default');
     const root=popup.dialog.querySelector('.bq-level-body');
     root.innerHTML=quickLevelEditor(pending.quickLevels,true);
     root.querySelector(`[data-v="${v}"]`)?.focus({preventScroll:true});
   });
 }
 return {
   choose,
   get value(){return draft.quickLevels},
   set value(levels){draft.quickLevels=levels},
   finish(save,focus,patch,removed=[]){
     const changed=save&&saveQuickLevels(draft);
     if(changed){
       ui.quickLevels=draft.quickLevels;
       ui.level=draft.level;
     }
     if(patch)Object.assign(ui,patch);
     // End a temporary preview when its only control is removed. Keep the
     // configured presets, and leave filters reachable through Filter intact.
     if(save&&removed.length){
       if(removed.includes('specialty'))ui.spec.clear();
       if(removed.includes('search'))state.q='';
       if(removed.includes('levels'))ui.level='now';
       if(removed.includes('forms'))setForm(ui,'base');
     }
     if(changed||patch||save&&removed.length)refresh();
     else if(rail())rail().outerHTML=levelRail();
     if(focus)(rail()?.querySelector('[aria-pressed=true]')||rail()?.querySelector('button'))?.focus({preventScroll:true});
   }
 };
}
function comparePanel(){
 if(state.page==='teams')return quickLevelEditor();
 const fold=(label,inside,isOpen=false)=>`<details class="cx-fold" ${isOpen?'open':''}><summary>${label}<span>${glyph('next',16)}</span></summary>${inside}</details>`;
 return headSheet(t('对比条件','Comparison'))+`<div class="cx-sheet-body cx-comparison">
  ${quickLevelEditor()}
  ${fold(t('按专长分别设置','Forms by specialty'),heading(t('树果专长','Berries'))+rowsOf('fruit',{evolved:t('最终 · MAX','Final · MAX'),max:t('原形态 · MAX','Base · MAX'),box:t('原技能等级','Box skill')},edit.fruit)+
    heading(t('技能、食材和「全部」专长','Skills, Ingredients and All'))+rowsOf('others',{final:formText('full'),box:formText('base')},edit.others),activeForm(edit)==='mixed'||edit.fruit==='box')}
  <div class="cx-compare-more">
   ${switcher('keep-ribbon',image('ribbon',4)+t('进化后保留睡饱饱奖章','Keep Good-Night Ribbon after evolution'),edit.keepRibbon)}
   ${fold(t('对比规则与例外','Rules & exceptions'),`<p>${assumptions()}</p><p>${modelNote(baseRows())}</p>`)}
  </div>
 </div><div class="cx-sheet-foot">${btn('compare-reset','',t('重置','Reset'),null,'cx-neutral')}${btn('apply','',t('应用对比','Apply comparison'),null,'cx-primary')}</div>`;
}
function explain(){
 const pairs=lang==='zh'?[
 ['专长和异色','可同时选择多个专长，再次点按取消。「全部」（All）是一个独立专长。未选择时显示所有专长。在「筛选」中开启「仅看异色」，可与任一专长叠加。'],
 ['形态和等级','顶部按全国图鉴编号统计种数，同种宝可梦的不同形态只计一种。预览不会修改你的宝可梦盒。未选进化路线的个体保留原形态。'],
 ['按专长','树果和「全部」看总能量，技能看预计主技能发动次数。食材的前两槽相同看 A，不同看 B。Lv. 30 前默认看 A。'],
 ['等级','长按等级栏可选择最多四个快捷等级。再次点击选中的等级或形态，即可分别还原。'],
 ['PR 与产出','左上角在产出排名时显示筛选后的名次，平时显示全国图鉴编号。点右上角的星标收藏这只宝可梦。底栏的 PR 表示该形态和等级下的同种百分位。产出排名时，PR 和卡片下方的日产出使用同一指标。无可比产出时显示 PR —。'],
 ['搜索与排序','输入后按搜索键。用 #0025 查全国图鉴号，也可搜进化前后名称。缺失值置底，同分保留原序。']]:
 [['Specialty and Shiny','Choose one or more specialties. Tap a selected specialty again to clear it. All is a specialty. Select Any to include every specialty. Choose Shiny only in Filter to combine it with any specialty.'],
 ['Form and level','The species count groups forms by National Pokédex number. Previews leave your Pokémon Box unchanged. Unresolved routes keep the saved form.'],
 ['By specialty','Berries and All use Total Strength. Skills use Main Skill Triggers. Ingredients use A before Lv. 30 or when the first two slots match, and B otherwise.'],
 ['Levels','Touch and hold Level to choose up to four shortcuts. Tap the selected level or form again to use each Pokémon’s own level or form.'],
 ['PR and output','The top left shows the rank within filtered results when sorting by daily output, and the National Pokédex number otherwise. Tap the star at the top right to favorite this Pokémon. PR in the bottom row shows the percentile for this species, form and level. In output rankings, PR uses the same metric as the daily output. PR — means no comparable output.'],
 ['Search and sort','Enter either form’s name or a National Pokédex number such as #0025, then press Search or Enter. Missing values go last and ties keep the original order.']];
 pairs.unshift([t('每日产出排名','Daily output rankings'),assumptions()],
  [t('睡饱饱奖章','Good-Night Ribbon'),t('和同一只宝可梦累计睡眠 200、500、1,000、2,000 小时，持有上限分别增加 1、3、6、8。部分还可进化的宝可梦在 500 和 2,000 小时时还会加快帮忙速度。','After 200, 500, 1,000 or 2,000 hours of sleep together, Carry Limit rises by 1, 3, 6 or 8. Some unevolved helpers also help faster at 500 and 2,000 hours.')],
  [t('并列与排名','Ties and ranks'),t('按筛选后的个体重排名次，相同产出并列。特定食材或技能效果仅列出可计算该项的个体。梦幻默认使用已装备技能，可分别切换或按所选指标取最优。','Ranks update after filtering. Equal output shares a rank. Specific Main Skill effects and ingredients include only applicable helpers. Mew uses its saved skill, a chosen effect or the best choice for this sort.')]);
 return headSheet(t('评分与排序','Ratings and sorting'))+`<div class="cx-sheet-body cx-rules">${pairs.map(([title,body])=>heading(title)+`<p>${body}</p>`).join('')}</div>`;
}
function open(which,p){
 kind=which;
 sheet.className=kind==='sort'?'cx-sort-sheet':kind==='compare'?'cx-compare-sheet':'';
 if(kind==='compare')edit=state.page==='teams'?{level:ui.level,quickLevels:ui.quickLevels}:
   Object.fromEntries([...Object.keys(defaultCompare()),'quickLevels'].map(k=>[k,ui[k]]));
 if(kind==='sort'){
   const current=projecting()?ui.output:sortMetric();
   const rating=ratingKeys.includes(current)&&current!=='auto'?current:totalKey();
   edit={tab:'common',mode:'',dir:direction(),query:'',dirPicked:false,rating};
 }
 const viewAction=ui.layout==='list'?btn('layout','grid',glyph('grid',20)+t('切换到卡片','Show as cards')):
   btn('layout','list',glyph('list',20)+t('切换到列表','Show as list'));
 const first=kind==='effects'?effectPanel(p):kind==='compare'?comparePanel():kind==='sort'?sortPanel():kind==='rules'?explain():
 headSheet(t('宝可梦盒操作','Box actions'))+`<div class="cx-sheet-body cx-menu"><button type="button" data-box="tab" data-i="candy">${Visual.item('candy',22)}${candyTitle()}</button>${btn('compare','',glyph('filter',20)+t('对比条件','Comparison'))}${viewAction}<button type="button" data-box="io">${icon('upload',20)}${t('导入或导出','Import or export')}</button>${Ratings.csvRowCount?btn('csv','',icon('download',20)+t('导出评分档案 CSV','Export rating archive as CSV')):''}${btn('rules','',icon('info',20)+t('评分与排序说明','Ratings and sorting'))}${btn('reset','',glyph('reset',20)+t('还原默认视图','Reset view'))}</div>`;
 sheet.innerHTML=first;
 if(!sheet.open)sheet.showModal();
 sheet.scrollTop=0;
}


const setForm=(f,v)=>{
 f.upgraded=v==='upgraded';
 f.fruit=v==='base'?'max':'evolved';
 f.others=v==='base'?'box':'final';
};
function paintSheet(k,v){
 const body=sheet.querySelector('.cx-sheet-body'),y=body?.scrollTop||0;
 const flags=Array.from(sheet.querySelectorAll('details'),d=>d.open);
 sheet.innerHTML=kind==='sort'?sortPanel():comparePanel();
 if(kind==='compare'&&k!=='compare-reset'){
   sheet.querySelectorAll('details').forEach((d,i)=>{if(flags[i])d.open=true});
 }
 if(kind==='compare'||k==='dir'||k==='fav-berry')sheet.querySelector('.cx-sheet-body').scrollTop=y;
 sheet.querySelector(`[data-cx="${k}"][data-v="${v}"]`)?.focus({preventScroll:true});
}
sheet.addEventListener('input',e=>{
 if(e.target.id!=='cx-find'||kind!=='sort')return;
 edit.query=e.target.value;
 const list=sheet.querySelector('.cx-sort-scroll');
 list.innerHTML=sortResults();
 list.scrollTop=0;
});
sheet.addEventListener('click',e=>{
 if(e.target===sheet){
  const b=sheet.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)sheet.close();
 }
});
document.addEventListener('click',e=>{
 if(sheet.open&&e.target.closest('#cx-sheet [data-box]'))sheet.close();
},true);
function setMetric(key){
 if(isTotal(key))setFavorite(key==='favorite');
 ui.metric=archiveMetric(key);
}
function setOrder(v){
 const chosen=sheet.open&&kind==='sort'&&edit.dirPicked;
 ui.reverse=chosen?edit.dir!==getSorts()[v][2]:ui.sort===v?ui.reverse:false;
 ui.sort=v;autoLevelSort=false;
 if(sheet.open)sheet.close();
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-cx]');if(!b)return;
 const k=b.dataset.cx,v=b.dataset.v;
 if(sheet.open&&kind==='compare'&&k!=='close'&&k!=='apply'){
   if(k==='level'||k==='quick-default')changeQuickLevel(edit,k==='level'?v:'default');
   if(k==='form')setForm(edit,v);
   if(k==='fruit'||k==='others'){edit.upgraded=false;edit[k]=v}
   if(k==='keep-ribbon')edit.keepRibbon=!edit.keepRibbon;
   if(k==='compare-reset')Object.assign(edit,defaultCompare(),{quickLevels:defaultQuick});
   return paintSheet(k,v);
 }
 switch(k){
  case 'fav-berry':
   setFavorite(!ui.fav);
   if(sheet.open&&kind==='sort'){
     if(isTotal(edit.rating))edit.rating=totalKey();
     refresh();
     return paintSheet(k,v);
   }
   break;
  case 'widget-choice':{
   const key=b.dataset.option;
   Object.assign(ui,BoxWidgets.toggle(v,key,ui));refresh();
   if(e.detail===0)tools.querySelector(`.bq-bar [data-v="${v}"][data-option="${key}"]`)?.focus({preventScroll:true});
   return;
  }
  case 'shortcut':{
   Object.assign(ui,BoxFilters.change(ui,v));refresh();
   if(e.detail===0)tools.querySelector(`.bq-bar [data-v="${v}"]`)?.focus({preventScroll:true});
   return;
  }
  case 'pick-filter':
   return BoxChoicePicker.open({anchor:b.closest('[data-widget]'),tab:v,ui,filterRows,apply:patch=>{
     Object.assign(ui,patch);refresh();
     tools.querySelector(`[data-cx=pick-filter][data-v="${v}"]`)?.focus({preventScroll:true});
   }});
  case 'filter':
   kind='filter';
   return BoxFilters.open({ui,filterRows,resetFilters,tab:v,apply:patch=>{
    Object.assign(ui,patch);refresh();
    tools.querySelector(`[data-cx=filter][data-v="${v}"]`)?.focus({preventScroll:true});
   }});
  case 'sort-tab':edit.tab=v;edit.query='';return paintSheet(k,v);
  case 'sort-sub':edit.mode=v;edit.query='';return paintSheet(k,v);
  case 'sort-back':edit.mode='';edit.query='';return paintSheet('sort-tab',edit.tab);
  case 'dir':
   edit.dir=+v;edit.dirPicked=true;
   ui.reverse=edit.dir!==getSorts()[ui.sort][2];
   refresh();return paintSheet(k,v);
  case 'reverse':ui.reverse=!ui.reverse;break;
  case 'rate-by':
   if(edit.mode==='rating'){
     edit.mode='';edit.query='';edit.rating=v;
     return paintSheet('sort-tab','other');
   }
   setMetric(v);setOrder('pr');break;
  case 'order':
   if(['gain','prgain','alt'].includes(v))setMetric(totalKey());
   if(['peak','ratio'].includes(v))setMetric(edit?.rating||totalKey());
   setOrder(v);break;
  case 'project':
   if(!projecting()&&!canRate())ui.level='now';
   if(ui.output!==v&&!(sheet.open&&kind==='sort'&&edit.dirPicked))ui.reverse=false;
   if(isTotal(v))setFavorite(v==='favorite');
   ui.output=v;setOrder('projection');break;
  case 'effects':return open(k,data()[Number(v)]);
  case 'rules':case 'menu':case 'compare':case 'sort':return open(k);
  case 'csv':{
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob(['\uFEFF'+Ratings.csv()],{type:'text/csv;charset=utf-8'}));a.download='My-Sleep-Dex-PR.csv';a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),4000);return;
  }
  case 'close':sheet.close();return;
  case 'all':ui.spec.clear();break;
  case 'spec':if(!ui.spec.delete(v))ui.spec.add(v);break;
  case 'form':setForm(ui,activeMode()===v?'base':v);break;
  case 'custom-levels':return window.BoxFilters.startLevels();
  case 'level':ui.level=ui.level===v?'now':v;break;
  case 'layout':
   if(sheet.open&&kind==='menu'){sheet.close();return switchLayout(v,false)}
   return switchLayout(v,e.isTrusted&&e.detail===0);
  case 'apply':
   saveQuickLevels(edit);
   Object.assign(ui,edit);sheet.close();break;
  case 'clear':Object.assign(ui,resetFilters(),{shiny:false,spec:new Set()});state.q='';break;
  case 'reset':
   if(sheet.open)sheet.close();
   state.q='';Box.reset();break;
  default:return;
 }
 if(state.page==='teams'&&(k==='level'||k==='apply')){
   render();
   if(k==='apply'||e.detail===0)tools.querySelector(k==='apply'?'[data-bq-levels] button':`[data-cx="level"][data-v="${v}"]`)?.focus({preventScroll:true});
   return;
 }
 refresh();
 if(k==='apply')tools.querySelector('[data-bq-levels] button')?.focus({preventScroll:true});
 if(e.isTrusted&&e.detail===0&&['spec','all','level','form','reverse','fav-berry'].includes(k))tools.querySelector(`[data-cx="${k}"][data-v="${v}"]`)?.focus({preventScroll:true});
});
function reset(){
 Object.assign(ui,defaultView());
 autoLevelSort=false;
}
// Do not retain projections when a new archive is loaded or the user disconnects.
function invalidate(){
 cache=sourceStamp=undefined;
 window.BoxPercentiles?.clear();
 if(sheet.open)sheet.close();
 sheet.replaceChildren();
 if(ui.level!=='now'&&ui.sort==='level'&&autoLevelSort){ui.sort='pr';ui.reverse=false}
 autoLevelSort=false;
}
window.addEventListener('hashchange',()=>{
 if(sheet.open)sheet.close();
 if(window.location?.hash==='#box/outputs'&&!projecting())ui.sort='projection';
});
return Object.freeze({get favoritesOnly(){return ui.favorites},comparisonLevel,levelRail,formRail,formText,showTeamLevels:()=>open('compare'),editQuickLevels,validQuickLevels,teamTraits,subIcons,natureSummary,upgradeHelper,ratingLabel,ratingOptions,ratingPreview,selectedRun,toolbar:controls,view:content,updateGrid,reset,invalidate,projectionDetail,ratingDetail,savedScore,ratingScore,detailContext,setMew});
})();
