// A detail session owns its draft until Update. Rating views keep the saved build.
window.BoxDetail=(()=>{
 'use strict';
 const t=(zh,en)=>lang==='zh'?zh:en;
 Object.assign(uiText,{'EXP to go':'距升级还需经验','Growth':'成长对比','Output details':'产出明细','More records':'更多记录'});
 const levels=[10,25,50,70,80];
 const levelText=p=>p.levelUnknown?'—':p.level;
 const unknownFlag={level:'levelUnknown',skillLevel:'skillLevelUnknown'};
 const displayName=id=>lang==='zh'&&BoxNames.mon(id)||monName(id);
 const specialties={
   Berries:['树果','Berries','berry'],Skills:['技能','Skills','mainSkill'],
   Ingredients:['食材','Ingredients','ingredient'],All:['全部','All','all3']
 };
 const colors=['#d3c9b5','#ffb58a','#83c1fc','#ffcb54','#92d281','#89ddd5','#faad95','#c89eda','#e5bb86','#b0bcff','#ffa2c7','#bdd662','#d1bb9a','#aaa5e3','#96c0f9','#afb1c5','#a7c5ca','#f5b3d4'];
 const paths={
   minus:'M5 12h14',
   reset:'M3 4v6h6M3 10a9 9 0 1 1 2 8',
   trash:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6',
   up:'M5 15l7-7 7 7', arrow:'M3 12h17m-6-6 6 6-6 6', plus:'M5 12h14M12 5v14',
   calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 2v6m10-6v6M3 11h18M8 15h2m4 0h2',
   back:'m15 6-6 6 6 6',next:'m9 6 6 6-6 6',fork:'M2 12h4c4 0 4-7 9-7h6m-4-4 4 4-4 4M6 12c4 0 4 7 9 7h6m-4-4 4 4-4 4',
   chart:'M4 20V11m8 9V5m8 15V8',trend:'M2.5 17l7-7 4.5 4.5L21 6m0 6V6h-6',
   lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
   spark:'M10 3Q11 12 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2v5m-2.5-2.5h5m-2 11v5m-2.5-2.5h5'
 };
 const mark=(name,n=17)=>`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
 const image=(k,id,n=22,label='')=>`<img src="img/${k}/${id}.webp" width="${n}" height="${n}" alt="${bookText(label)}" title="${bookText(label)}">`;
 const skillName=id=>bookText(t(DexPickers.skillAlias(String(id)),Production.skills[id])||Production.skills[id]);
 const number=x=>x.toLocaleString('en-US',{maximumFractionDigits:2});
 const foodLevels=[1,30,60];
 let session;
 const subName=k=>t(BoxNames.sub(k),BOX_ART.subSkill[k]);
 const natureName=k=>k==='Unknown'?t('未知','Unknown'):t(BoxNames.nature(k),k);
 const sleepLabel=()=>t('一起睡觉的时间','Hours Slept');
 function sleepText({sleepMinutes}){
   if(sleepMinutes==null)return '—';
   const h=number(Math.floor(sleepMinutes/60)),m=String(sleepMinutes%60).padStart(2,'0');
   return t(`${h}小时${m}分`,`${h} h ${m} min`);
 }
 const ribbonIcon=({ribbon})=>ribbon?image('ribbon',ribbon,24,t('睡饱饱奖章','Good-Night Ribbon')+' Lv. '+ribbon):'';
 function dateText(day){
   if(!day)return t('未登记','Not set');
   const [year,month,d]=day.split('-').map(Number);
   return t(`${year}年${month}月${d}日`,new Date(day+'T00:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'}));
 }
 function foodLabel(k,slot){
   const n=Production.profile(session.draft.id).slots[slot].find(([id])=>id===k)?.[1];
   return `${DexPickers.foodLabel(k,lang)} ×${n??'—'}`;
 }
 const currentMew=p=>p.mewChoice??p.mainSkill;
 const skillInputs=['id','level','levelUnknown','mainSeeds','subSkills','timesEvolved'];
 // Compare each field separately so restoring a selection also clears its badge.
 function changes(){
   const {original,draft}=session;
   const fields={
     id:t('宝可梦','Pokémon'),ratingKey:t('卡片评分','Card rating'),
     level:t('等级','Level'),shiny:t('异色','Shiny'),ribbon:sleepLabel(),
     ingredients:t('食材','Ingredients'),subSkills:t('副技能','Sub Skill'),
     mewChoice:t('主技能','Main Skill'),skillLevel:t('主技能等级','Main Skill level'),
     nature:t('性格','Nature'),mint:t('净白薄荷','Neutralizing Mint'),registeredOn:t('相遇的日子','Date Met'),
     exp:t('距升级还需经验','EXP to go'),timesEvolved:t('进化次数','Times evolved'),mainSeeds:t('主技能种子','Main Skill Seeds'),subSeeds:t('副技能种子','Sub Skill Seeds')
   };
   const list=[];
   for(const [field,label] of Object.entries(fields)){
     // An automatic level is undone with its source edit.
     if(field==='skillLevel'&&BoxRanks.skillProgress(original).linked&&BoxRanks.skillProgress(draft).linked)continue;
     if(draft.id!==original.id){
       if(field==='id'){
         list.push({field,label,before:formFields(original),after:formFields(draft)});
         continue;
       }
       if(field==='skillLevel'||field==='timesEvolved')continue;
     }
     if(field==='mewChoice'&&original.id!=='151')continue;
     if(field==='ribbon'){
       if(original.ribbon!==draft.ribbon||original.sleepMinutes!==draft.sleepMinutes){
         const sleep=({ribbon,sleepMinutes})=>({ribbon,sleepMinutes});
         list.push({field,label,before:sleep(original),after:sleep(draft)});
       }
       continue;
     }
     const get=p=>field==='mewChoice'?currentMew(p):unknownFlag[field]&&p[unknownFlag[field]]?undefined:p[field];
     const before=get(original),after=get(draft);
     if(Array.isArray(before)){
       const lv=field==='ingredients'?foodLevels:levels;
       for(let slot=0;slot<lv.length;slot++){
         if((before[slot]??null)!==(after[slot]??null))list.push({field,slot,before:before[slot],after:after[slot],label:label+' · Lv. '+lv[slot]});
       }
     }else if(before!==after)list.push({field,before,after,label});
   }
   const edit=session.family;
   if(edit){
     if(edit.count!==edit.row.count)list.push({field:'candy',label:candyLabel(edit.row),before:edit.row.count,after:edit.count});
     for(const [id,after] of Object.entries(edit.friendship)){
       list.push({field:'friendship',slot:id,label:bookText(displayName(id))+' · '+friendshipLabel(),
         before:BoxStore.live.friendship[id],after});
     }
   }
   return list;
 }
 function describe({field,slot},value){
   if(field==='id'){
     const count=value.timesEvolved??(RatingPlan.maxPast(value.id)?'—':0);
     return image('dex',value.id,27)+bookText(displayName(value.id))+' · '+skillName(value.mainSkill)+' Lv. '+(value.skillLevelUnknown?'—':value.skillLevel)+
       ' · '+t('进化次数 ','Times evolved ')+count;
   }
   if(field==='ratingKey')return bookText(BoxUI.ratingLabel(value??'auto'));
   if(field==='ribbon')return sleepText(value)+ribbonIcon(value);
   if(value==null)return '—';
   if(field==='registeredOn')return dateText(value);
   if(field==='subSkills')return subName(value);
   if(field==='ingredients')return image('food',value,20)+foodLabel(value,slot);
   if(field==='nature')return natureName(value);
   if(field==='mewChoice')return value==='best'?t('自动选择','Auto'):skillName(value);
   if(typeof value==='boolean')return value?t('开启','On'):t('关闭','Off');
   return bookText(String(value));
 }
 function trimAbsentSkills(){
   const {original,draft}=session;
   // Edits can span multiple sheets. Once an appended skill is undone, keep
   // the original prefix length even if another field is still being edited.
   while(draft.subSkills.length>original.subSkills.length&&draft.subSkills.at(-1)===null)draft.subSkills.pop();
 }
 function revert({field,slot,before}){
   const {original,draft}=session;
   if(field==='candy'||field==='friendship'){
     setFamilyValue(session.family.row,slot,before??null);
     return;
   }
   const linked=BoxRanks.skillProgress(field==='id'||field==='skillLevel'?original:draft).linked;
   if(field==='id'){
     Object.assign(draft,before);
     session.trail=[];
     if(['849','8001'].includes(before.id)&&RatingPlan.finalId({id:'848',nature:draft.nature})!==before.id)draft.nature=original.nature;
   }else if(slot==null){
     if(field==='nature'&&['849','8001'].includes(draft.id)&&RatingPlan.finalId({id:'848',nature:original.nature})!==draft.id){
       Object.assign(draft,formFields(original));
       session.trail=[];
     }
     const keys=field==='ribbon'?['ribbon','sleepMinutes']:unknownFlag[field]?[field,unknownFlag[field]]:[field];
     for(const key of keys){
       if(original[key]===undefined)delete draft[key];
       else draft[key]=original[key];
     }
   }else if(field==='subSkills'){
     const entries=draft.subSkills;
     // An empty slot has its own level. Only undo an actual exchange when
     // restoring a skill that has since been selected in another position.
     const other=before==null?-1:entries.indexOf(before);
     if(other!==-1)entries[other]=entries[slot]??null;
     entries[slot]=before??null;
     trimAbsentSkills();
   }else{
     // Ingredients still require consecutive slots.
     if(before==null)draft.ingredients.splice(slot);
     else draft.ingredients[slot]=before;
   }
   if(linked&&(skillInputs.includes(field)||field==='skillLevel'))draft.skillLevel=BoxRanks.skillProgress(draft).level;
 }
 function badge(field,slot){
   const dirty=session.changes.some(c=>field==='level'?['level','exp','timesEvolved'].includes(c.field):
     field==='candy'?['candy','friendship'].includes(c.field):
     field==='nature'?['nature','mint'].includes(c.field):
     field==='mainSkill'?['skillLevel','mewChoice'].includes(c.field):c.field===field&&c.slot===slot);
   return dirty?' bd-dirty':'';
 }
 const edit=(field,slot)=>session.comparing&&field!=='registeredOn'?'disabled':`data-bd="field" data-field="${field}"${slot==null?'':' data-slot="'+slot+'"'} aria-haspopup="dialog"`;
 // A single target is a direct draft edit. A split route first opens the
 // branch list. Reversing the last step restores any capped skill exactly.
 function formFields({id,type,berry,mainSkill,skillLevel,skillLevelUnknown,timesEvolved}){
   return {id,type,berry,mainSkill,skillLevel,skillLevelUnknown,timesEvolved};
 }
 function formControls(p){
   const {previous,next}=RatingPlan.adjacent(p);
   function link(ids,back){
     const multi=ids.length>1;
     const label=multi?t('选择进化形态','Choose evolution'):
       (back?t('切换回','Change back to '):t('进化为','Evolve to '))+displayName(ids[0]);
     const art=ids.slice(0,2).map(id=>Visual.full(id,p.shiny,'bd-form-art',true)).join('');
     const arrow=multi?mark('fork',19):mark('arrow',17);
     return `<button type="button" class="bd-form-link bd-${back?'prior':'next'}"
       data-bd="${multi?'branches':'form'}" ${multi?'aria-haspopup="dialog"':'data-id="'+ids[0]+'"'}
       title="${bookText(label)}" aria-label="${bookText(label)}">
       ${back?'':arrow}<span class="bd-forms">${art}</span>${back?arrow:''}
       ${multi?`<span class="bd-branch-count" aria-hidden="true">×${ids.length}</span>`:''}</button>`;
   }
   // Toxel's route depends on the original Nature. A Mint doesn't override it.
   if(p.id==='848'&&!next.length){
     return `<button type="button" class="bd-form-link bd-next bd-route-nature" ${edit('nature')}
       aria-label="${t('选择性格以确定进化形态','Choose Nature to determine evolution')}">
       ${mark('arrow',16)}<span>${t('选择性格','Choose Nature')}</span></button>`;
   }
   return (previous?link([previous],true):'')+(next.length?link(next,false):'');
 }
 function branches(p){
   const node=document.createElement('dialog');
   node.className='bd-review bd-branches';
   node.setAttribute('aria-labelledby','bd-branch-title');
   const choices=RatingPlan.adjacent(p).next.map(id=>{
     const {type}=Production.defaults(id);
     return `<button type="button" data-bd="form" data-id="${id}">
       ${Visual.full(id,p.shiny,'bd-branch-art',true)}<b>${bookText(displayName(id))}${id==='475'?' ♂':''}</b>${image('type',type,18)}</button>`;
   });
   node.innerHTML=`<div class="bd-review-head"><button data-bd="return">${t('返回','Back')}</button>
     <b id="bd-branch-title">${t('选择进化形态','Choose evolution')}</b></div>
     <div class="bd-branch-grid">${choices.join('')}</div>`;
   showSheet(node);
 }
 function changeForm(id){
   const {draft,trail}=session;
   const {previous,next}=RatingPlan.adjacent(draft);
   if(!id||previous!==id&&!next.includes(id))return;
   const last=trail.at(-1);
   let patch,before;
   if(last?.before.id===id&&last.after.skillLevel===draft.skillLevel&&last.after.timesEvolved===draft.timesEvolved){
     patch=trail.pop().before;
   }else{
     // A same-session level or Sub Skill edit must not change the inferred
     // number of past evolutions. Use the same observation as Update.
     const base=window.Box?.previewHelper?.(session.i,draft)??draft;
     patch=BoxRanks.formPatch(base,id);
     before=formFields(draft);
   }
   apply(patch,previous===id?'.bd-next':'.bd-prior');
   // Keep the actual result after the linked skill level has been calculated.
   if(before)trail.push({before,after:formFields(draft)});
 }
 const disclosure=(field,slot)=>session.comparing&&field!=='candy'?'disabled':
   `data-bd="expand" data-field="${field}"${slot==null?'':` data-slot="${slot}"`} aria-expanded="${!!session.panels[field]}" aria-controls="bd-${field}-panel"`;
 const numeric=(key,value,label,min=0,max=1e8,attrs='')=>
   `<input type="number" inputmode="numeric" data-bd-input="${key}" aria-label="${label}" value="${value??''}" min="${min}" max="${max}" step="1" placeholder="—" ${attrs}>`;
 function levelPanel(p){
   if(session.comparing)return '';
   const value=p.levelUnknown?undefined:p.level,max=RatingPlan.maxPast(p.id);
   const expLabel=t('距升级还需经验','EXP to go'),evoLabel=t('进化次数','Times evolved');
   const step=(n,label)=>`<button type="button" data-bd="step" data-step="${n}" aria-label="${label}" ${(n<0?p.level<=1:p.level>=100)?'disabled':''}>${mark(n>0?'plus':'minus',16)}</button>`;
   return `<div class="bd-editor" id="bd-level-panel" ${session.panels.level?'':'inert'}>
     <div class="bd-clip"><div class="bd-level-panel">
     <div class="bd-level-step"><label for="bd-level-input">Lv.</label>
       ${step(-1,t('降低一级','Level down'))}
       ${numeric('level',value,t('等级','Level'),1,100,'id="bd-level-input" '+(p.levelUnknown?'':'required'))}
       ${step(1,t('升一级','Level up'))}
     </div>
     <div class="bd-quick-level">${[10,25,30,50,60,70,80].map(n=>`<button type="button" data-bd="quick" data-value="${n}" aria-pressed="${n===value}" aria-label="Lv. ${n}">${n}</button>`).join('')}</div>
     <div class="bd-progress-fields">
       <label>${expLabel}${numeric('exp',p.exp,expLabel)}</label>
       <label>${evoLabel}${numeric('timesEvolved',max?p.timesEvolved:0,evoLabel,0,max,max?'':'disabled')}</label>
     </div>
   </div></div></div>`;
 }
 const candyLabel=row=>bookText(displayName(row.family[0]))+t('的糖果',' Candy');
 const friendshipLabel=()=>t('友情等级','Friendship Level');
 const badgeName=rank=>({bronze:t('铜徽章','Bronze Badge'),silver:t('银徽章','Silver Badge'),gold:t('金徽章','Gold Badge')})[rank];
 function friendship(id){
   const edited=session.family?.friendship;
   return edited&&Object.hasOwn(edited,id)?edited[id]:BoxStore.live.friendship[id];
 }
 // Both Add and saved cards edit only the displayed form. Family members
 // are managed together in the Box's Candy & Friendship Level view.
 function friendIcon(id,rank){
   const medal=rank?image('friendship',rank,32):image('friendship','friendship',22);
   const label=rank?badgeName(rank):FriendBadges.thresholds[id]?t('未获得徽章','No badge yet'):t('不适用友情徽章','No Befriending Badges for this species');
   return `<span class="bd-medal" data-rank="${rank??'none'}" role="img" aria-label="${label}" title="${label}">${medal}</span>`;
 }
 function friendField(id){
   const value=friendship(id),name=bookText(displayName(id));
   return `<div class="bd-friend${badge('friendship',id)}">
     <label for="bd-current-friend">${friendIcon(id,FriendBadges.rank(id,value))}<span>${t('友情等级','Friendship')}</span></label>
     ${numeric('friendship',value,name+' · '+friendshipLabel(),0,1e6,`data-id="${id}" id="bd-current-friend"`)}
   </div>`;
 }
 function candyPanel(row,count,id){
   return `<div class="bd-editor" id="bd-candy-panel" data-current="${id}" ${session.panels.candy?'':'inert'}>
     <div class="bd-clip"><div class="bd-candy-panel">
       <div class="bd-family-row">
         <label class="bd-owned-count" title="${candyLabel(row)}">${Visual.candy(row.family[0],25)}<span>${t('糖果','Candy')}</span>
           ${numeric('candy',count,t('持有数量','Owned'),0,1e7)}</label>
         ${friendField(id)}
       </div>
     </div></div></div>`;
 }
 function hero(p,c){
   const candy=BoxStore.candyRows(),idx=candy.findIndex(c=>c.family.includes(p.id));
   const row=candy[idx],count=session.family?session.family.count:row?.count;
   session.shownCandy=row;
   const amount=Visual.candy(p.id,18)+`<span data-bd-count>${count==null?'—':fmt(count)}</span>`;
   const label=row?candyLabel(row):t('糖果','Candy');
   const owned=idx<0?`<span class="bd-candy" title="${label}">${amount}</span>`:
     `<button type="button" class="bd-candy${badge('candy')}" ${disclosure('candy')} data-i="${idx}" aria-label="${label} ${count??''}">${amount}${mark('next',12)}</button>`;
   const spec=Production.specialty(p.id),[zh,en,img]=specialties[spec];
   const evolved=!session.comparing&&RatingPlan.maxPast(p.id)?
     `<span class="bd-evolved" data-times="${p.timesEvolved??''}">${t('已进化','Evolved')} ×${p.timesEvolved??'—'}</span>`:'';
   return `<div class="bd-hero">
     <div class="bd-art">${image('type',p.type,144)}${Visual.full(p.id,p.shiny,'bd-sprite',true)}${session.comparing?'':formControls(p)}</div>
     <fieldset class="bd-info">
       <div class="bd-name"><h2 id="dialogTitle" class="${badge('id')}">${bookText(displayName(p.id))}</h2>
         <button type="button" class="bd-shiny${badge('shiny')}" data-bd="shiny" aria-pressed="${!!p.shiny}" aria-label="${t('异色','Shiny')}" title="${t('异色','Shiny')}">${mark('spark',20)}</button></div>
       <div class="bd-traits"><span data-bd-spec="${spec}">${image('specialty',img,19)}${t(zh,en)}</span>
       ${image('type',p.type,21,BOX_ART.type[p.type])}${image('berry',p.berry,23,BOX_ART.berry[p.berry])}</div>
       <div class="bd-owned"><button ${disclosure('level')} class="bd-level${badge('level')}"><b>Lv. ${levelText(p)}</b>${evolved}</button>${owned}</div>
       ${session.adding?'':`<div class="bd-mini-value" aria-hidden="true" title="${bookText(c.label)}">${miniValue(c)}</div>`}
     </fieldset><div class="bd-editors">${levelPanel(p)}${row?candyPanel(row,count,p.id):''}</div>
   </div>`;
 }
 function metricIcon({key,run}){
   if(key.startsWith('fx-'))return DexPickers.iconFor(key.slice(3),19);
   const food=key.startsWith('food-')?+key.slice(5):key==='ingA'?run?.foodA:key==='ingB'?run?.foodB:null;
   if(food)return image('food',food,20);
   return Visual.item(({regular:'strength',favorite:'berry',skill:'skillproc',berry:'berry',berryCount:'berry'})[key]||'ingredient',19);
 }
 // Box sorting can require a different metric. Give an edited preference a
 // temporary preview without changing the list or borrowing its rank.
 const previewing=()=>session.changes.some(({field})=>field==='ratingKey'||field==='id');
 function results(c){
   const {p,id,lv,label,value,rank,count,pr,pending}=c;
   const comparison=id!==p.id?bookText(displayName(id)):t('对比','Compare');
   const context=c.comparison||id===p.id&&lv===p.level?'':`<b>${comparison} Lv. ${lv}</b>`;
   const scenario=c.upgraded?t('完全强化','Fully Upgraded'):c.comparison&&id!==p.id?t('最终进化','Fully Evolved'):'';
   const upgraded=scenario?`<b>${scenario}</b>`:'';
   const status=previewing()?`<b class="bd-preview">${t('预览','Preview')}</b>`:
     session.changes.length?`<b>${t('更新前','Before update')}</b>`:'';
   const place=rank?`${t('宝可梦盒排名','Box rank')} <b>#${rank}</b> / ${count}`:
     !c.visible&&state.page==='box'?t('不符合当前条件','Outside current filters'):'';
   return `<span class="bd-metric">${metricIcon(c)}${bookText(label)} ${context}${upgraded}${status}</span>
     <span class="bd-value">${bookText(value??'—')} <small>/ ${t('天','day')}</small></span>
     ${place?`<span class="bd-rank">${place}</span>`:''}
     <span class="bd-pr">${RatingView.donut(pr,62)}<span>${pending&&!Number.isFinite(pr)?t('评分中…','Rating…'):t('同种','Species')}</span></span>
     ${session.comparing?'':`<span class="bd-rating-next">${mark('next',15)}</span>`}`;
 }
 function summary(c){
   session.rendered=results(c);
   return `<section class="bd-summary">
     <button type="button" data-bd-result ${edit('ratingKey')} title="${t('选择卡片评分','Choose card rating')}">${session.rendered}</button>
     <div class="bd-jumps">
       <button data-bd="output" aria-haspopup="dialog">${mark('chart')}${t('产出明细','Output')}${mark('next',14)}</button>
       <button data-bd="growth" aria-haspopup="dialog">${mark('trend')}${t('成长对比','Growth')}${mark('next',14)}</button>
     </div></section>`;
 }
 function slotDisplay(p,list,i){
   const id=list[i],level=foodLevels[i];
   const label=id?foodLabel(id,i):t('添加食材','Add ingredient');
   const count=Production.profile(p.id).slots[i].find(([key])=>key===id)?.[1];
   const lock=!p.levelUnknown&&level>p.level?mark('lock',11):'';
   const html=`<small>${lock}Lv. ${level}</small><span>${id?image('food',id,26)+'×'+(count??'—'):mark('plus',19)}</span>`;
   return {label,aria:`Lv. ${level} ${label}`,locked:!!lock,html};
 }
 function ingredients(p){
   const {slots}=Production.profile(p.id);
   const open=session.panels.ingredients&&!session.comparing;
   const list=session.pendingFoods??p.ingredients;
   const foods=slots.map((options,i)=>{
     const {aria,label,html}=slotDisplay(p,list,i);
     return `<button class="bd-slot${badge('ingredients',i)}" ${disclosure('ingredients',i)} aria-label="${bookText(aria)}" title="${bookText(label)}" style="--bd-cols:${Math.min(options.length,3)}">${html}</button>`;
   });
   return `<div class="bd-food-block"><div class="bd-food" role="group" aria-label="${t('食材','Ingredients')}">${foods.join('')}</div>
     <div class="bd-expander" id="bd-ingredients-panel" ${open?'':'inert'}><div class="bd-clip">
       <div class="bd-inline-foods">${open?BoxPickers.inlineFoods(p,list):''}</div>
       <button type="button" data-bd="reset-foods" ${session.pendingFoods?'':'hidden'}>${mark('reset',14)}${t('撤销未完成的选择','Undo incomplete selection')}</button>
     </div></div></div>`;
 }
 function refreshSlots(host,list){
   host.querySelectorAll('.bd-slot').forEach((slot,i)=>{
     const {aria,label,locked,html}=slotDisplay(session.draft,list,i);
     if(slot.getAttribute('aria-label')!==aria||!!slot.querySelector('small svg')!==locked){
       slot.innerHTML=html;
       slot.title=label;
       slot.setAttribute('aria-label',aria);
     }
     slot.classList.toggle('bd-dirty',!!badge('ingredients',i));
   });
 }
 const areas={
   1:['萌绿之岛','Greengrass Isle'],2:['天青沙滩','Cyan Beach'],3:['灰褐洞窟','Taupe Hollow'],
   4:['白花雪原','Snowdrop Tundra'],5:['宝蓝湖畔','Lapis Lakeside'],
   6:['黄金旧发电厂','Old Gold Power Plant'],7:['琥褐溪谷','Amber Canyon'],
   10001:['萌绿之岛EX','Greengrass Isle (Expert)','Greengrass Isle EX'],
   10002:['天青沙滩EX','Cyan Beach (Expert)','Cyan Beach EX']
 };
 const rankNames=[null,['普通','Basic'],['超级','Great'],['高级','Ultra'],['大师','Master']];
 const rankLabel=([,tier,n])=>t(...rankNames[tier])+' '+n;
 function rankInfo([area,tier,n]){
   const energy=BOX_ENCOUNTERS.strength[area][(tier-1)*5+n-1];
   const label=t('卡比兽能量','Snorlax Strength');
   return `<strong>${rankLabel([area,tier,n])}</strong> ${Visual.item('strength',15,'',label)}<strong aria-label="${label} ${number(energy)}">${number(energy)}</strong>`;
 }
 function encounters(id){
   const data=window.BOX_ENCOUNTERS;
   if(!data?.byId[id])return '';
   const title=t('可遇见的岛屿','Research areas');
   const kind=data.special[id];
   const caption=kind==='mythical'?t('新月日限定','New Moon Day'):
     kind==='incense'?t('特殊熏香','Special incense'):
     kind==='event'?t('活动限定','Event only'):t('最低评价','Minimum rank');
   if(!data.byId[id].length){
     return `<section class="bd-areas" data-areas="${id}"><div class="bd-date"><b>${title}</b><span><small>${caption}</small></span></div></section>`;
   }
   const icons=[];
   const cards=data.byId[id].map(row=>{
     const [area,tier,n]=row;
     const [zh,en,expertArt]=areas[area],name=t(zh,en);
     const art=COOKING_ART.islands[expertArt||en];
     const ex=expertArt?'<i aria-hidden="true">EX</i>':'';
     icons.push(`<span title="${name}"><img width="32" height="32" src="${art}" alt="${name}">${ex}</span>`);
     const badge=tier?`<span class="bd-min-rank"><img alt="" src="img/islands/rank-${rankNames[tier][1].toLowerCase()}.png" width="19" height="19">${n}</span>`:'';
     const contents=`<img width="39" height="39" src="${art}" alt=""><b>${name.replace(/(EX|\(Expert\))$/, '<i>$1</i>')}</b>${badge}`;
     if(!tier)return `<span class="bd-island" data-area="${area}">${contents}</span>`;
     const label=name+' · '+rankLabel(row);
     return `<button type="button" class="bd-island" data-bd="area" data-area="${area}" title="${label}" aria-label="${label}" aria-pressed="false">${contents}</button>`;
   });
   return `<section class="bd-areas" data-areas="${id}">
     <button type="button" class="bd-date" data-bd="areas" aria-controls="bd-area-list" aria-expanded="${!!session.areasOpen}">
       <b>${title}</b>
       <span class="bd-area-icons">${icons.join('')}</span>
       <span class="bd-area-caption" aria-live="polite"><small>${caption}</small><span class="bd-threshold"></span></span>
       ${mark('up',15)}
     </button>
     <div class="bd-area-list" id="bd-area-list">${cards.join('')}</div>
   </section>`;
 }
 function selectArea(button){
   const group=button.closest('.bd-areas');
   const row=BOX_ENCOUNTERS.byId[group.dataset.areas].find(([id])=>id===+button.dataset.area);
   const selected=button.getAttribute('aria-pressed')!=='true';
   for(const b of group.querySelectorAll('[data-bd="area"]'))b.setAttribute('aria-pressed',String(selected&&b===button));
   group.querySelector('small').hidden=selected;
   group.querySelector('.bd-threshold').innerHTML=selected?rankInfo(row):'';
 }
 function metDate(day=''){
   const values=day.split('-');
   const part=(name,index,label,placeholder)=>`<input type="text" id="bd-met-${name}" data-bd-input="registeredOn" data-met-part="${name}"
     value="${values[index]??''}" aria-label="${label}" placeholder="${placeholder}" maxlength="${placeholder.length}"
     inputmode="numeric" enterkeyhint="${name==='day'?'done':'next'}" autocomplete="off" spellcheck="false">`;
   return `<div class="bd-date bd-met${badge('registeredOn')}" role="group" aria-labelledby="bd-met-label">
     <b><label id="bd-met-label" for="bd-met-day">${t('相遇的日子','Date Met')}</label></b>
     <span>
       <input id="bd-met-date" type="hidden" data-bd-input="registeredOn" value="${day}">
       <span class="bd-met-parts">
         ${part('year',0,t('年','Year'),'YYYY')}<i aria-hidden="true">/</i>
         ${part('month',1,t('月','Month'),'MM')}<i aria-hidden="true">/</i>
         ${part('day',2,t('日','Day'),'DD')}
       </span>
       <button type="button" data-bd="calendar" aria-label="${t('打开日历','Open calendar')}" aria-haspopup="dialog" aria-expanded="false">${mark('calendar',19)}</button>
     </span>
   </div>`;
 }
 function nature(p){
   const stats={
     speed:t('帮忙速度','Speed of Help'),mood:t('活力回复量','Energy Recovery'),ingredient:t('食材发现率','Ingredient Finding'),
     mainSkill:t('主技能发动几率','Main Skill Chance'),exp:t('EXP获得量','EXP Gains')
   };
   const effects=Production.natureEffects(p);
   const chips=effects?.up?
     `<span class="bd-up">${stats[effects.up]}<i>▲▲</i></span><span class="bd-down">${stats[effects.down]}<i>▼▼</i></span>`:
     `<span>${p.mint?t('净白薄荷 · 无加减','Neutralizing Mint · Neutral'):effects?t('没有性格带来的特色','This nature has no effect'):mark('next',17)}</span>`;
   return `<div class="bd-heading">${t('能力详情','Additional Stats')}</div>
     <button ${edit('nature')} class="bd-nature${badge('nature')}"><span class="bd-nature-name"><b>${t('性格','Nature')}</b>${p.nature==='Unknown'&&session.adding?t('选择性格','Choose Nature'):natureName(p.nature)}</span><span class="bd-effects">${chips}</span></button>
     ${metDate(p.registeredOn)}
     ${session.adding?'':encounters(p.id)}
     ${sleepFields(p)}`;
 }
 function sleepFields(p){
   const total=p.sleepMinutes,disabled=session.comparing?'disabled':'';
   return `<div role="group" aria-labelledby="bd-sleep-title" class="bd-date bd-sleep${badge('ribbon')}">
     <b id="bd-sleep-title">${sleepLabel()}</b>
     <span><label>${numeric('hours',total==null?null:Math.floor(total/60),t('小时','Hours'),0,Math.floor(1e8/60),disabled)}${t('时','h')}</label>
       <label>${numeric('minutes',total==null?null:total%60,t('分钟','Minutes'),0,59,disabled)}${t('分','m')}</label>
       <span class="bd-earned" role="status">${ribbonIcon(p)}</span></span>
   </div>`;
 }
 function seeds(p){
   const seed=(key,img,label)=>`<label class="bd-seed${badge(key)}">
     ${Visual.item(img,21)}<span>${label}</span>${numeric(key,p[key],label,0,1e8,session.comparing?'disabled':'')}</label>`;
   return `<div class="bd-seeds">
     ${seed('mainSeeds','mainskillseed',t('主技能种子','Main Skill Seed'))}
     ${seed('subSeeds','subskillseed',t('副技能种子','Sub Skill Seed'))}</div>`;
 }
 function subSkills(p,projected){
   return levels.map((lv,j)=>{
     const k=p.subSkills[j],locked=!p.levelUnknown&&lv>p.level;
     const tier=[1,2,3,4,5,8,18].includes(k)?'gold':[7,10,11,13,15,19].includes(k)?'blue':'white';
     const tag=projected?'div':'button';
     const label=k?subName(k):projected?'—':t('添加副技能','Add Sub Skill');
     return `<${tag} ${projected?'':edit('subSkills',j)} class="bd-sub bd-${tier}${locked?' bd-locked':''}${k?'':' bd-empty'}${projected?'':badge('subSkills',j)}">
       <b>${locked?mark('lock',11):''}Lv. ${lv}</b><span>${label}</span></${tag}>`;
   }).join('');
 }
 function skillIcon(id,n){
   const tone=[1,2,5,22].includes(id)?'#ffa525':[4,7,8,21,32,35].includes(id)?'#60cf74':
     [3,6,39].includes(id)?'#a58acb':[9,14].includes(id)?'#56afe1':[16,20,37].includes(id)?'#e97570':'#f28550';
   return `<span class="bd-skill-icon" style="--bd-icon:${tone}">${Visual.skill(id,n)}</span>`;
 }
 function mainSkill(p,c,projected){
   // Imported Mew may store the chosen effect in mainSkill. The level on
   // the helper always belongs to Versatile, including read-only previews.
   const mew=p.id==='151',main=mew?Production.defaults(p.id).mainSkill:p.mainSkill;
   const choice=mew?(projected?c.run?.effectSkill??p.mainSkill:currentMew(p)):main;
   const automatic=choice==='best';
   // Keep the selected effect tied to this build. Choosing Auto uses the current
   // metric, with no write to the Box and no new comparison population.
   const effect=automatic&&!session.adding?BoxRanks.select(p,c.lv,false,c.key,'best')?.effectSkill:null;
   const id=automatic?effect??main:choice;
   const copied=mew&&id!==main;
   const effectLevel=copied?Math.min(p.skillLevel,DexPickers.ceiling(id)??p.skillLevel):p.skillLevel;
   const manual=!projected&&!p.skillLevelUnknown&&!BoxRanks.skillProgress(p).linked;
   const info=p.skillLevelUnknown||automatic&&!effect?'':BoxSkillText.describe({id:p.id,skillLevel:p.skillLevel,effectSkill:id,effectSkillLevel:effectLevel},lang);
   const copy=copied?`<strong>${skillName(id)} · Lv. ${p.skillLevelUnknown?'—':effectLevel}</strong> `:'';
   const tag=projected?'div':'button';
   return `<${tag} class="bd-main${projected?'':badge('mainSkill')}" ${projected?'':edit('mainSkill')}>
     ${skillIcon(main,31)}
     <span class="bd-skill-text"><span class="bd-skill-name">
       <span>${skillName(main)}</span>${automatic?`<i>${t('自动','Auto')}</i>`:''}${manual?`<i>${t('手动等级','Manual Lv.')}</i>`:''}
       <b>Lv. ${p.skillLevelUnknown?'—':p.skillLevel}</b>
     </span>${copy||info?`<span class="bd-desc">${copy}${bookText(info)}</span>`:''}</span>
   </${tag}>`;
 }
 function configuration(p,c){
   return `<section class="bd-config">${ingredients(p)}
     <div class="bd-heading">${t('主技能／副技能','Main Skill / Sub Skills')}</div>
     ${seeds(p)}
     <div class="bd-skill-block">${mainSkill(p,c,session.comparing)}<div class="bd-subs">${subSkills(p,session.comparing)}</div></div>${nature(p)}
     ${session.comparing||session.adding?'':`<button class="bd-delete" type="button" data-box="remove" data-i="${session.i}" aria-haspopup="dialog">
       ${mark('trash',17)}${t('删除这只宝可梦','Delete this Pokémon')}
     </button>`}
   </section>`;
 }
 function miniValue(c){
   const pr=Number.isFinite(c.pr)?c.pr:c.pending?'…':'—';
   return `${metricIcon(c)}<span>${bookText(c.value??'—')}</span><strong>PR ${pr}</strong>`;
 }
 function actions(p){
   const label=t('还原到原来的宝可梦','Restore original');
   const backLabel=session.adding?` aria-label="${t('返回选择宝可梦','Back to Pokémon selection')}"`:'';
   return `<div class="bd-actions">
     <button data-action="close" class="bd-back"${backLabel}>${mark('back',18)}${!session.adding&&state.page==='box'?'Box':t('返回','Back')}</button>
     <b>${session.adding?t('添加宝可梦','Add Pokémon'):t('个体配置','Build')}</b>
     <div class="bd-flight" aria-hidden="true">${Visual.full(p.id,p.shiny,'bd-fly-art',true)}</div>
     ${session.comparing?`<button type="button" class="bd-original" data-bd="original" aria-label="${label}" title="${label}"><span>${t('还原','Restore')}</span>${mark('reset',19)}</button>`:''}
     <button class="bd-close" aria-label="Close" data-action="close">${icon('close',19)}</button>
   </div>`;
 }
 function saveButton(){
   return `<button class="bd-update" data-bd="save" ${session.pendingFoods?'disabled':''}>${session.adding?mark('plus')+t('添加','Add'):icon('check',17)+t('更新','Update')}</button>`;
 }
 const countText=n=>t(`${n} 处未保存`,`${n} unsaved`);
 function controls(){
   const {changes:list}=session;
   if(!list.length)return session.adding?`<div class="bd-controls"><button data-action="close">${t('取消','Cancel')}</button>${saveButton()}</div>`:'';
   return `<div class="bd-controls"><button class="bd-count" data-bd="review" aria-haspopup="dialog">${countText(list.length)}${mark('up',14)}</button>
     <button data-bd="discard">${t('放弃','Discard')}</button>${saveButton()}</div>`;
 }
 function review(){
   const node=document.createElement('dialog');
   node.className='bd-review';
   node.setAttribute('aria-labelledby','bd-review-title');
   const list=session.changes;
   node.innerHTML=`<div class="bd-review-head"><button data-bd="return">${t('返回','Back')}</button><b id="bd-review-title">${countText(list.length)}</b></div>
     <div class="bd-review-body">${list.map((row,j)=>`<div class="bd-diff">
       <b>${row.label}</b><button data-bd="undo" data-index="${j}">${t('撤销','Undo')}</button>
       <div><span>${describe(row,row.before)}</span>${mark('arrow',16)}<b>${describe(row,row.after)}</b></div>
       </div>`).join('')}</div>
     <div class="bd-controls">${saveButton()}</div>`;
   showSheet(node);
 }
 function showSheet(node){
   node.addEventListener('close',()=>node.remove(),{once:true});
   node.addEventListener('click',event=>{
     if(event.target!==node)return;
     const rect=node.getBoundingClientRect();
     if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)node.close();
   });
   $('#modal .bd-detail').append(node);
   node.showModal();
 }
 const savedContext=()=>BoxUI.detailContext(session.i,session.originalView,session.teamPreview);
 const viewOptions=()=>({areasOpen:session.areasOpen,originalView:session.originalView,teamPreview:session.teamPreview});
 function context(){
   const {i,draft,originalView}=session;
   return previewing()?BoxUI.ratingPreview(draft,i,originalView):savedContext();
 }
 // Keep a single identity block in the flow. Disabling its fieldset while
 // docked preserves the individual locks on projected builds and during save.
 let frame;
 const narrow=window.matchMedia?.('(max-width:799px)');
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 function positionHeader(){
   frame=undefined;
   const h=session?.header;
   if(!h||!narrow?.matches)return;
   const offset=Math.max(0,root.scrollTop);
   const progress=reduced?.matches?(offset>=160?1:0):Math.min(1,offset/184);
   const still=reduced?.matches&&!progress;
   const docked=offset>=h.dockAt;
   const rated=offset>=h.ratingAt;
   if(!still&&h.last===progress&&h.docked===docked&&h.rated===rated)return;
   h.last=progress;
   h.docked=docked;
   h.rated=rated;
   h.info.disabled=docked;
   h.info.classList.toggle('bd-show-value',rated);
   h.bar.classList.toggle('bd-docked',docked);
   h.art.style.transform=`translate3d(${h.dx*progress}px,${still?129-offset:129*(1-progress)}px,0) scale(${1-.74*progress})`;
   h.bar.style.setProperty('--bd-cover',Math.min(1,progress*1.8));
   h.bar.classList.toggle('bd-compact',progress>.55);
   h.emblem.style.opacity=.15*(1-progress);
   h.emblem.style.transform=`scale(${1-.62*progress})`;
 }
 function queueHeader(){
   if(!frame&&session?.header&&narrow.matches)frame=requestAnimationFrame(positionHeader);
 }
 function measureRating(h){
   // The Box rank and padding may still be visible after the value scrolls away.
   const value=h.result?.querySelector('.bd-value');
   h.ratingAt=value?root.scrollTop+value.getBoundingClientRect().bottom-h.bar.getBoundingClientRect().bottom:Infinity;
 }
 function sizeHeader(){
   const h=session?.header;
   if(!h)return;
   h.info.disabled=false;
   if(!narrow.matches)return;
   h.info.style.setProperty('--bd-info-height',h.info.offsetHeight+'px');
   h.dockAt=h.info.offsetTop-h.bar.offsetHeight;
   measureRating(h);
   const portraitCenter=h.bar.querySelector('.bd-back').offsetWidth+34;
   h.dx=portraitCenter-h.bar.clientWidth/2;
   h.info.style.setProperty('--bd-inset',portraitCenter+26+'px');
   h.last=null;
   positionHeader();
 }
 function bindHeader(host){
   if(!root||!narrow)return;
   const bar=host.querySelector('.bd-actions');
   if(!bar)return;
   session.header={bar,art:bar.querySelector('.bd-flight'),info:host.querySelector('.bd-info'),
     metric:host.querySelector('.bd-mini-value'),result:host.querySelector('[data-bd-result]'),emblem:host.querySelector('.bd-art>img')};
   sizeHeader();
 }
 function render(focus,scroll=dialog.scrollTop){
   const {i,draft}=session;
   const host=$('#modal');
   session.changes=changes();
   const c=session.adding?{}:context();
   if(!c)return;
   session.comparing=!!(c.comparison&&c.display);
   const shown=session.comparing?{...c.display,shiny:draft.shiny,registeredOn:draft.registeredOn}:draft;
   host.innerHTML=`<div class="bd-detail${session.adding?' bd-adding':''}" data-bd-index="${i}" style="--bd-type:${colors[shown.type-1]}">
     ${actions(shown)}<div class="bd-left">${hero(shown,c)}${session.adding?'':summary(c)}</div>${configuration(shown,c)}${controls()}</div>`;
   localize();
   if(!dialog.open)dialog.showModal();
   dialog.scrollTop=scroll;
   bindHeader(host);
   const target=focus?host.querySelector(focus):[...host.querySelectorAll('[data-action="close"]')].find(b=>b.offsetWidth);
   target?.focus({preventScroll:true});
 }
 function open(i,options){
   start(i,BoxStore.live.pokemon[i],options);
 }
 function add(id,selection){
   start(-1,Box.newHelper(id),{selection});
 }
 function start(i,original,{areasOpen=false,scroll=0,originalView=false,teamPreview,selection}={}){
   if(!original)return;
   clearChildren();
   // A team projection is read-only. Cosmetic edits and saves only ever
   // use the original Box helper, even while the projection is visible.
   session={i,adding:i===-1,selection,original,originalView:originalView||!!teamPreview,teamPreview,areasOpen,trail:[],views:[],
     draft:{...original,ingredients:original.ingredients.slice(),subSkills:original.subSkills.slice()},panels:{},saving:false,changes:[]};
   render(null,scroll);
   rememberCard();
 }
 // The card and each report keep their own DOM, scroll and inputs. Native
 // modal stacking leaves only the frontmost layer interactive.
 function createChild(){
   const host=$('#modal');
   if(!session||!dialog.open||!host.querySelector('.bd-detail'))return;
   const node=document.createElement('dialog');
   node.className='bd-child';
   node.setAttribute('aria-labelledby','bd-child-title-'+session.views.length);
   const parent=session.views.at(-1)?.node||dialog;
   session.views.push({node,parent,scroll:parent.scrollTop,focus:document.activeElement});
   node.addEventListener('close',()=>{
     if(session?.views.at(-1)?.node===node)back();
   },{once:true});
   host.append(node);
   return node;
 }
 const hasChild=()=>!!(session?.views.length&&dialog.open);
 function clearChildren(){
   while(session?.views.length){
     const {node}=session.views.pop();
     node.close();
     node.remove();
   }
 }
 function leaveAdd(){
   // The close handler returns this history entry to the picker.
   session.returnToPicker=!!window.SpeciesPicker;
   dialog.close();
 }
 function back(){
   if(!hasChild()&&session?.adding&&dialog.open&&window.SpeciesPicker){
     if(canLeave(leaveAdd))leaveAdd();
     return true;
   }
   if(!hasChild())return false;
   const {node,parent,scroll,focus}=session.views.pop();
   node.close();
   node.remove();
   if(focus&&parent.contains(focus))focus.focus({preventScroll:true});
   parent.scrollTop=scroll;
   return true;
 }
 function updateCandyButton(button,count){
   button.querySelector('[data-bd-count]').textContent=count==null?'—':fmt(count);
   button.setAttribute('aria-label',candyLabel(session.shownCandy)+' '+(count??''));
 }
 // Family values belong to shared inventory, never to the helper or its PR.
 // Keep just the delta until the card's Update, including explicit clears.
 function setFamilyValue(row,id,value){
   const edit=session.family??={row,count:row.count,friendship:{}};
   if(id==null)edit.count=value;
   else if(value===(BoxStore.live.friendship[id]??null))delete edit.friendship[id];
   else edit.friendship[id]=value;
   if(edit.count===row.count&&!Object.keys(edit.friendship).length)session.family=undefined;
 }
 function editFamily(host,input){
   const button=host.querySelector('button.bd-candy');
   const row=button&&session.shownCandy;
   if(!row||!session.panels.candy)return;
   const id=input.dataset.id;
   setFamilyValue(row,id,input.value===''?null:input.valueAsNumber);
   session.changes=changes();
   if(id){
     const field=input.closest('.bd-friend'),medal=field.querySelector('.bd-medal');
     field.classList.toggle('bd-dirty',!!badge('friendship',id));
     const rank=FriendBadges.rank(id,friendship(id));
     if(medal.dataset.rank!==(rank??'none'))medal.outerHTML=friendIcon(id,rank);
   }else updateCandyButton(button,session.family?session.family.count:row.count);
   button.classList.toggle('bd-dirty',!!badge('candy'));
   refreshControls(host);
 }
 // Saving family inventory recreates the sanitized helpers. Only rebind the
 // draft when we still own the exact helper from before that inventory write.
 function familySaved(previous){
   if(!hasChild())return false;
   if(previous[session.i]===session.original){
     session.original=BoxStore.live.pokemon[session.i];
     const host=$('#modal'),button=host.querySelector('button.bd-candy');
     if(button&&!session.family){
       const row=session.shownCandy=BoxStore.candyRows()[button.dataset.i];
       updateCandyButton(button,row.count);
       const panel=host.querySelector('#bd-candy-panel');
       if(panel)panel.outerHTML=candyPanel(row,row.count,panel.dataset.current);
     }
     window.Box?.refreshFamilyStats?.(host);
     window.BoxRatingPanel?.rebind?.(previous[session.i],session.original);
   }
   return back();
 }
 function changeDraft(patch){
   const {draft}=session;
   const linked=BoxRanks.skillProgress(draft).linked;
   for(const [key,value] of Object.entries(patch)){
     if(value===undefined)delete draft[key];
     else draft[key]=value;
   }
   if(patch.subSkills)trimAbsentSkills();
   // A manually entered or imported level may include unknown history.
   // Keep it until the user requests the calculated level in the picker.
   if(linked&&skillInputs.some(key=>Object.hasOwn(patch,key))&&
      (patch.id||!Object.hasOwn(patch,'skillLevel'))){
     draft.skillLevel=BoxRanks.skillProgress(draft).level;
   }
 }
 function apply(patch,focus){
   changeDraft(patch);
   render(focus);
   if(patch.id||Object.hasOwn(patch,'shiny'))window.DexMotion?.enter($('#modal .bd-left'),0,5);
 }
 // Preserve a legacy ribbon without an exact duration on clearing.
 // An explicit zero is a measured duration.
 function editSleep(host){
   const hours=host.querySelector('[data-bd-input="hours"]'),minutes=host.querySelector('[data-bd-input="minutes"]');
   const total=hours.value===''&&minutes.value===''?undefined:Number(hours.value)*60+Number(minutes.value);
   hours.setCustomValidity(total>1e8?t('睡眠时长超过上限','Sleep duration exceeds the limit'):'');
   for(const input of [hours,minutes])input.setAttribute('aria-invalid',String(!input.validity.valid));
   if(!hours.validity.valid||!minutes.validity.valid||session.draft.sleepMinutes===total)return;
   const ribbon=total==null?(session.original.sleepMinutes==null?session.original.ribbon:0):BoxStore.ribbonAt(total);
   const previous=session.draft.ribbon;
   changeDraft({sleepMinutes:total,ribbon});
   session.changes=changes();
   host.querySelector('.bd-sleep').classList.toggle('bd-dirty',!!badge('ribbon'));
   if(previous!==ribbon)host.querySelector('.bd-earned').innerHTML=ribbonIcon(session.draft);
   refreshControls(host);
   if(!session.adding&&previous!==ribbon)update();
 }
 const validMetYear=y=>/^\d{4}$/.test(y)&&+y>0;
 const validMetMonth=m=>/^\d{1,2}$/.test(m)&&+m>=1&&+m<=12;
 // Keep partial input out of the draft. The calendar and records both use
 // a single ISO day, while the three fields can be edited in any order.
 function editMet(host,input){
   const fields=Array.from(host.querySelectorAll('[data-met-part]'));
   const iso=input.dataset.metPart?host.querySelector('#bd-met-date'):input;
   if(input===iso){
     iso.value=iso.value.replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3');
     const parts=iso.value.split('-');
     fields.forEach((field,i)=>{field.value=parts[i]??''});
   }
   const [y,m,d]=fields.map(field=>field.value);
   let value=iso.value;
   if(input!==iso)value=y||m||d?[y,m.padStart(2,'0'),d.padStart(2,'0')].join('-'):'';
   const valid=!value||value>='0001-01-01'&&BoxStore.validDay(value);
   let invalid=-1;
   if(!valid){
     if(!validMetYear(y))invalid=0;
     else if(!validMetMonth(m))invalid=1;
     else invalid=2;
   }
   const message=t('请输入有效的年月日','Enter a valid year, month and day');
   fields.forEach((field,i)=>{
     field.setCustomValidity(i===invalid?message:'');
     field.setAttribute('aria-invalid',String(i===invalid));
   });
   iso.setCustomValidity(valid?'':message);
   if(!valid)return;
   iso.value=value;
   return iso;
 }
 // Handle whole-date pastes before a two-digit field can truncate them.
 document.addEventListener('paste',e=>{
   if(!e.target.dataset?.metPart)return;
   const raw=e.clipboardData?.getData('text/plain')?.trim();
   if(!raw||/^\d{1,4}$/.test(raw)&&raw.length<=e.target.maxLength)return;
   e.preventDefault();
   const date=raw.match(/^(\d{4})([-/]?)(\d{2})\2(\d{2})$/);
   if(!date)return;
   const fields=e.target.closest('.bd-met').querySelectorAll('[data-met-part]');
   fields.forEach((field,i)=>{field.value=[date[1],date[3],date[4]][i]});
   inlineInput({target:e.target});
   e.target.select();
 });
 document.addEventListener('focusout',({target})=>{
   if(['month','day'].includes(target.dataset?.metPart)&&/^[1-9]$/.test(target.value))target.value='0'+target.value;
 });
 // Keep the focused input in place during multi-digit entry and while
 // a mobile numeric keyboard is open.
 function inlineInput(e){
   let input=e.target;
   const key=input.dataset?.bdInput;
   if(!key||!session||session.saving||!dialog.open||input.disabled)return;
   const host=input.closest('[data-bd-index]');
   if(!host||session.comparing&&!['registeredOn','candy','friendship'].includes(key))return;
   if(key==='hours'||key==='minutes')return editSleep(host);
   if(key==='registeredOn'){
     input=editMet(host,input);
     if(!input)return;
   }
   input.setAttribute('aria-invalid',String(!input.validity.valid));
   if(!input.validity.valid)return;
   if(key==='candy'||key==='friendship')return editFamily(host,input);
   const value=input.value===''?undefined:key==='registeredOn'?input.value:input.valueAsNumber;
   const p=session.draft;
   if(key==='level'&&value==null)return;
   if(p[key]===value&&!(key==='level'&&p.levelUnknown))return;
   const previousCount=session.changes.length;
   changeDraft(key==='level'?{level:value,levelUnknown:undefined}:{[key]:value});
   session.changes=changes();
   input.closest(key==='registeredOn'?'.bd-met':'label')?.classList.toggle('bd-dirty',!!badge(key));
   if(key==='level'||key==='timesEvolved'||key==='exp'){
     const level=host.querySelector('.bd-level');
     level.classList.toggle('bd-dirty',!!badge('level'));
     level.querySelector('b').textContent='Lv. '+levelText(p);
     const times=level.querySelector('.bd-evolved');
     if(times){
       times.dataset.times=p.timesEvolved??'';
       times.textContent=t('已进化','Evolved')+' ×'+(p.timesEvolved??'—');
     }
   }
   if(key==='level'){
     input.required=true;
     for(const b of host.querySelectorAll('[data-bd="quick"]'))b.setAttribute('aria-pressed',String(+b.dataset.value===value));
     for(const b of host.querySelectorAll('[data-bd="step"]'))b.disabled=+b.dataset.step<0?value<=1:value>=100;
     refreshSlots(host,session.pendingFoods??p.ingredients);
     host.querySelector('.bd-subs').innerHTML=subSkills(p,false);
   }
   if(skillInputs.includes(key)){
     host.querySelector('.bd-main').outerHTML=mainSkill(p,session.adding?{}:context(),false);
   }
   if(previousCount!==session.changes.length)refreshControls(host);
   if(!session.adding)update();
 }
 function refreshControls(host){
   const footer=host.querySelector(':scope > .bd-controls');
   const count=host.querySelector(':scope > .bd-controls .bd-count');
   const save=host.querySelector(':scope > .bd-controls .bd-update');
   if(save&&!!count===!!session.changes.length&&(session.adding||count)){
     if(count)count.firstChild.textContent=countText(session.changes.length);
     save.disabled=!!session.pendingFoods;
     return;
   }
   if(footer)footer.outerHTML=controls();
   else host.insertAdjacentHTML('beforeend',controls());
 }
 function nextMetPart(input){
   const next=input.dataset.metPart==='year'?'#bd-met-month':'#bd-met-day';
   input.closest('.bd-met').querySelector(next).focus({preventScroll:true});
 }
 document.addEventListener('input',e=>{
   inlineInput(e);
   const input=e.target,part=input.dataset?.metPart;
   if(!part||part==='day'||input!==document.activeElement||e.isComposing||
      !e.inputType?.startsWith('insert')||input.selectionStart!==input.maxLength)return;
   // Advance on the completed part, even when it equals today's default or
   // the old day doesn't exist in the new month. focusin selects its value.
   if(part==='year'?validMetYear(input.value):validMetMonth(input.value))nextMetPart(input);
 });
 document.addEventListener('change',inlineInput);
 // Mobile WebKit otherwise places the caret under the tap after click,
 // undoing select() on a prefilled date. Leave touch scrolling untouched.
 document.addEventListener('mousedown',e=>{
   if(!e.target.dataset?.metPart||e.button!==0||e.ctrlKey)return;
   e.preventDefault();
   e.target.focus({preventScroll:true});
 });
 document.addEventListener('focusin',e=>{
   if(e.target.dataset?.bdInput)e.target.select();
 });
 document.addEventListener('keydown',e=>{
   const part=e.target.dataset?.metPart;
   if(part&&(e.key==='/'||e.key==='-'||part!=='day'&&e.key==='Enter')){
     e.preventDefault();
     // A separator after auto-advance must not skip or overwrite a segment.
     if(part==='day'||e.key!=='Enter'&&e.target.selectionStart===0&&e.target.selectionEnd===e.target.value.length)return;
     if(e.target.reportValidity())nextMetPart(e.target);
     return;
   }
   if(e.key==='Enter'&&e.target.dataset?.bdInput){
     e.preventDefault();
     if(e.target.reportValidity())e.target.blur();
   }
 });
 // Keep the editors mounted. Candy and Level share one height transition
 // while Ingredients can expand and collapse independently.
 function panelSettled(panel){
   if(!panel.inert){
     const target=panel.id==='bd-candy-panel'?panel.querySelector('.bd-family-row'):panel;
     target?.scrollIntoView({block:'nearest',behavior:reduced?.matches?'instant':'smooth'});
   }
   if(session?.header&&panel.id!=='bd-ingredients-panel'){
     measureRating(session.header);
     queueHeader();
   }
 }
 document.addEventListener('transitionend',e=>{
   if(e.propertyName==='grid-template-rows'&&e.target.matches('.bd-expander'))panelSettled(e.target);
 });
 function showPanel(host,field,open){
   session.panels[field]=open;
   for(const button of host.querySelectorAll(`[data-field="${field}"]`))button.setAttribute('aria-expanded',String(open));
   host.querySelector('#bd-'+field+'-panel').inert=!open;
 }
 function toggleEditor(host,field,panel,open){
   const other=field==='candy'?'level':'candy',wrap=panel.parentElement;
   // Measure the intermediate height before cancelling an interrupted switch.
   const from=wrap?.getBoundingClientRect().height;
   session.editorSlide?.cancel();
   if(session.panels[other])showPanel(host,other,false);
   showPanel(host,field,open);
   const to=wrap?.offsetHeight;
   // iOS needs the focus call inside the tap, before the reveal animation.
   if(open&&session.adding)host.querySelector(`[data-bd-input="${field}"]`)?.focus({preventScroll:true});
   if(!wrap)return;
   if(reduced?.matches||!wrap.animate||from===to)return panelSettled(panel);
   const slide=session.editorSlide=wrap.animate([{height:from+'px'},{height:to+'px'}],
     {duration:260,easing:'cubic-bezier(.22,.68,.18,1)'});
   slide.onfinish=()=>{
     if(session?.editorSlide!==slide||!panel.isConnected)return;
     session.editorSlide=null;
     panelSettled(panel);
   };
 }
 function togglePanel(host,field){
   if(session.comparing&&field!=='candy'||!['ingredients','level','candy'].includes(field))return;
   if(field==='ingredients'&&session.pendingFoods){
     $('#modal').querySelector('.bp-food-hint')?.scrollIntoView({block:'nearest'});
     return;
   }
   const panel=host.querySelector('#bd-'+field+'-panel');
   if(!panel)return;
   const open=!session.panels[field];
   if(field!=='ingredients')return toggleEditor(host,field,panel,open);
   if(open){
     const options=panel.querySelector('.bd-inline-foods');
     if(!options.firstElementChild)options.innerHTML=BoxPickers.inlineFoods(session.draft,session.draft.ingredients);
   }
   showPanel(host,field,open);
   if(reduced?.matches)panelSettled(panel);
 }
 function refreshFoods(host){
   const list=session.pendingFoods??session.draft.ingredients;
   session.changes=changes();
   refreshSlots(host,list);
   BoxPickers.updateInlineFoods(host,list);
   host.querySelector('[data-bd="reset-foods"]').hidden=!session.pendingFoods;
   refreshControls(host);
   if(!session.adding){
     update();
     const p=session.draft;
     if(p.id==='151'&&currentMew(p)==='best')host.querySelector('.bd-main').outerHTML=mainSkill(p,context(),false);
   }
 }
 function chooseFood(host,slot,id){
   const {draft}=session;
   if(!session.panels.ingredients||session.comparing)return;
   const list=BoxPickers.toggleFood(Production.profile(draft.id).slots,session.pendingFoods??draft.ingredients,slot,id);
   if(!list)return;
   // Mew and Darkrai can be filled in any order. Gaps stay out of both
   // production previews and persistent records until the prefix is complete.
   session.pendingFoods=list.includes(null)?list:null;
   if(!session.pendingFoods)changeDraft({ingredients:list});
   refreshFoods(host);
 }
 function update(){
   // Completion of background ratings must not reset the draft or its picker.
   const target=document.querySelector('dialog[open] [data-bd-index] [data-bd-result]');
   if(!target||!session||session.adding||session.saving)return;
   const c=context();
   if(!c)return;
   // Preserve the result animation if an unrelated helper finishes rating.
   const content=results(c);
   if(content===session.rendered)return;
   session.rendered=content;
   target.innerHTML=content;
   const h=session.header;
   if(h?.metric){
     h.metric.innerHTML=miniValue(c);
     measureRating(h);
     queueHeader();
   }
 }
 function pendingChanges(){
   // An incomplete edit (e.g. clearing just the day) isn't in the valid draft yet.
   const count=session.changes.length+(session.pendingFoods?1:0);
   return count||(session.adding&&$('#modal')?.querySelector('[data-bd-input]:invalid')?1:0);
 }
 function busy(){
   return !!(session&&dialog.open&&(session.views.length||$('#modal .bd-detail'))&&(session.saving||pendingChanges()||window.BoxPickers?.active()));
 }
 // Defer just the requested action. Back, Escape and outside taps close
 // this sheet without resolving it or changing the draft underneath.
 function canLeave(onDiscard=()=>dialog.close()){
   if(!busy())return true;
   if(session.saving||window.BoxPickers?.active())return false;
   const {draft}=session,n=pendingChanges();
   if(!n)return true;
   if(dialog.querySelector('.bd-discard[open]'))return false;
   const owner=session,node=document.createElement('dialog');
   node.className='bd-review bd-discard';
   node.setAttribute('role','alertdialog');
   node.setAttribute('aria-labelledby','bd-discard-title');
   node.setAttribute('aria-describedby','bd-discard-name');
   node.innerHTML=`<div class="bd-discard-info">
     ${Visual.full(draft.id,draft.shiny,'bd-discard-art',true)}
     <div><span id="bd-discard-name">${bookText(displayName(draft.id))}</span>
       <h2 id="bd-discard-title">${t(`放弃这 ${n} 处修改？`,`Discard ${n} unsaved change${n===1?'':'s'}?`)}</h2></div></div>
     <div class="bd-discard-actions">
       <button type="button" data-bd="return" autofocus>${t('继续编辑','Keep editing')}</button>
       <button type="button" data-discard-draft>${t('放弃修改','Discard')}</button></div>`;
   node.querySelector('[data-discard-draft]').addEventListener('click',()=>{
     if(!node.open||!dialog.open||session!==owner||owner.saving||window.Box?.saving)return;
     node.close();
     onDiscard();
   });
   showSheet(node);
   return false;
 }
 function progress({stage,done,total,level}){
   const bar=$('#modal .bd-controls');
   if(!bar||!session.saving)return;
   const label=({
     check:t('正在检查配置','Checking build'),
     rating:level?t(`正在评分 · Lv. ${level}`,`Rating Lv. ${level}`):t('正在计算评分','Updating ratings'),
     save:t('正在保存','Saving changes'),
     refresh:t('正在更新宝可梦盒','Refreshing Box')
   })[stage];
   const percent=total?Math.min(100,Math.floor(100*done/total)):0;
   bar.className='bd-controls bd-progress';
   bar.innerHTML=`<span role="status">${label}</span><b>${done} / ${total} · ${percent}%</b>
     <progress aria-label="${label}" value="${done}" max="${total||1}"></progress>`;
 }
 function feedback(before,after,rated,n){
   const updated=before.value!==after.value||before.pr!==after.pr||before.rank!==after.rank||before.key!==after.key;
   const summary=$('#modal .bd-summary');
   if(rated&&updated&&summary){
     summary.classList.add('bd-refreshed');
     setTimeout(()=>summary.classList.remove('bd-refreshed'),1500);
     const rect=summary.getBoundingClientRect(),modalRect=dialog.getBoundingClientRect();
     if(rect.top<modalRect.top||rect.bottom>modalRect.bottom)summary.scrollIntoView({block:'nearest'});
   }
   const label=after.visible===false?t('已不符合当前筛选','Outside current filters'):
     before.rank&&after.rank&&before.rank!==after.rank?`#${before.rank} → #${after.rank}`:
     rated&&Number.isFinite(before.pr)&&Number.isFinite(after.pr)&&before.pr!==after.pr?`PR ${before.pr} → ${after.pr}`:
     rated&&!updated?t('当前评分未变','Current rating unchanged'):
     t(`已保存 ${n} 处修改`,`${n} change${n>1?'s':''} saved`);
   toast(t('已更新','Updated'),label);
 }
 function toast(message,label=''){
   const host=$('#modal .bd-detail');
   host.insertAdjacentHTML('beforeend',`<div class="bd-toast" role="status">${icon('check',17)}${message}<span>${label}</span></div>`);
   const node=host.querySelector('.bd-toast');
   setTimeout(()=>node?.remove(),3000);
 }
 async function save(){
   const active=session;
   const {i,adding,original,draft,changes:list}=active;
   if(active.saving||active.pendingFoods||!adding&&!list.length)return;
   active.saving=true;
   const before=adding?null:savedContext();
   const host=$('#modal .bd-detail'),scroll=dialog.scrollTop;
   host.querySelector('.box-error')?.remove();
   host.setAttribute('aria-busy','true');
   host.querySelectorAll('button,input').forEach(b=>b.disabled=true);
   progress({stage:'check',done:0,total:1});
   try{
     const {rated}=await Box.saveDetail(i,adding?undefined:original,draft,progress,active.family);
     // Only updates repaint an existing card. Add goes straight back to selection.
     if(rated&&!adding)await new Promise(resolve=>setTimeout(resolve,100));
     if(session!==active||!dialog.open||!host.isConnected)return;
     if(adding)return leaveAdd();
     open(i,{...viewOptions(),scroll});
     feedback(before,savedContext(),rated,list.length);
   }catch(err){
     if(session!==active||!dialog.open||!host.isConnected)return;
     active.saving=false;
     render('[data-bd="save"]',scroll);
     const message=document.createElement('div');
     message.className='box-error';
     message.setAttribute('role','alert');
     message.textContent=err.message||t('保存失败，请重试。','Could not save. Try again.');
     $('#modal .bd-controls').prepend(message);
   }finally{active.saving=false}
 }
 // Decompose the modeled total, including only the skill strength not already
 // counted as food/berries. Favorite berries also affect some skill gains.
 function composition(run,fav){
   if(!run)return '';
   const value=fav?run.favorite:run.regular,berry=run.berry*(fav?2:1);
   const skill=value-berry-run.foodStrength;
   const pieces=[[t('树果','Berries'),berry,'#4f80cb'],[t('主技能','Main Skill'),skill,'#9673ce'],
     [t('料理','Cooking'),run.foodStrength,'#35af92']].filter(([,n])=>n>.00001);
   if(!value||!pieces.length)return '';
   const bar=pieces.map(([,n,color])=>`<i style="background:${color};width:${100*n/value}%"></i>`);
   const rows=pieces.map(([label,n,color])=>`<div class="bd-portion"><i style="background:${color}"></i>
     ${label}<span>${(100*n/value).toFixed(1)}%</span><b>${number(n)}</b></div>`);
   return `<div class="bd-chart" data-bd-fav="${fav}">
     <div class="bd-choice">${[t('一般树果','Regular Berries'),t('喜欢的树果','Favorite Berries')].map((v,i)=>
       `<button data-bd="berry" data-mode="${i}" aria-pressed="${!!i===fav}">${v}</button>`).join('')}</div>
     <div class="bd-value">${Visual.item('strength',22)}${number(value)} <small>/ ${t('天','day')} · Lv. ${run.level}</small></div>
     <div class="bd-bar">${bar.join('')}</div>${rows.join('')}</div>`;
 }
 function secondary(which,i){
   const c=savedContext();
   const growth=which==='growth';
   const contents=growth?`<div data-rating-summary="${i}">${BoxUI.ratingDetail(i,session.originalView,session.teamPreview)}</div>`:
     composition(c.run,c.key==='favorite')+BoxUI.projectionDetail(i,c);
   const title=growth?'Growth':'Output details';
   show(title,`<div class="bd-return" data-bd-page="${i}">
     <button data-bd="back">${mark('back',18)}<span>${bookText(displayName(c.id))}</span></button>
     <button data-box="records" data-i="${i}">More records${mark('next',15)}</button>
     </div><div data-bd-report>${contents||`<p>${t('暂无匹配的产出，请检查已录入的配置。','No matching output. Check the saved build.')}</p>`}</div>`,
     pic(c.id));
 }
 // Safari's edge gesture navigates session history. Give the card one
 // same-URL entry, without exposing the Pokémon or draft in the address.
 const root=document.querySelector?.('dialog[aria-labelledby=dialogTitle]');
 let cardURL,touch,swipePrompt;
 root?.addEventListener('scroll',queueHeader,{passive:true});
 window.addEventListener?.('resize',sizeHeader,{passive:true});
 reduced?.addEventListener?.('change',sizeHeader);
 const mobile=()=>window.matchMedia?.('(max-width: 799px), (pointer: coarse)')?.matches;
 function rememberCard(){
   if(!root?.open||cardURL||(!mobile()&&!session?.adding)||!window.history?.pushState)return;
   try{
     // Picking a species transfers the existing entry to this card.
     if(!session.selection||!history.state?.dexCard)history.pushState({...history.state,dexCard:true},'');
     cardURL=location.href;
   }catch{/* The sticky Back button also works without History API access. */}
 }
 function dismissCard(){
   if(!session||!root?.open||session.saving||window.Box?.saving)return;
   if(window.DexChoices?.dismiss())return;
   const sheet=root.querySelector('.bd-detail dialog[open]');
   if(sheet){sheet.close();return}
   if(!back()&&canLeave())root.close();
 }
 window.addEventListener?.('popstate',event=>{
   if(!cardURL||history.state?.dexCard)return;
   const here=cardURL===location.href;
   // Native navigation may arrive before touchend or just after the app
   // handled it. Never dismiss the prompt opened by that same swipe.
   const duplicate=swipePrompt&&event?.timeStamp-swipePrompt.time<500&&
     root.querySelector('.bd-discard[open]')===swipePrompt.node;
   touch=swipePrompt=cardURL=undefined;
   // An actual route change still belongs to the app's hashchange guard.
   if(!here||!session||!root?.open)return;
   if(!duplicate)dismissCard();
   // A nested sheet closed or the user kept their draft.
   if(root.open)rememberCard();
 });
 root?.addEventListener('close',()=>{
   if(root.open)return;
   const reopen=session?.returnToPicker,selection=session?.selection;
   clearChildren();session=touch=swipePrompt=undefined;
   const unwind=cardURL&&location.href===cardURL&&history.state?.dexCard;
   cardURL=undefined;
   if(reopen)SpeciesPicker.open(add,selection);
   else if(unwind)history.back();
 });
 // An interior swipe works in standalone mode too. Leave screen edges,
 // controls, nested sheets, pinch gestures and vertical scrolling to iOS.
 root?.addEventListener('touchstart',e=>{
   touch=swipePrompt=undefined;
   if(!session||!mobile()||e.touches.length!==1||e.target.closest('dialog')!==root||
      e.target.closest('input,textarea,select,[contenteditable=true]'))return;
   const {clientX:x,clientY:y}=e.touches[0];
   if(x>28&&x<innerWidth-28)touch={x,y,top:root.scrollTop,time:e.timeStamp};
 },{passive:true});
 root?.addEventListener('touchcancel',()=>{touch=undefined},{passive:true});
 root?.addEventListener('touchend',e=>{
   const start=touch;
   touch=undefined;
   if(!start||e.defaultPrevented||e.cancelable===false||e.touches.length||e.changedTouches.length!==1||e.timeStamp-start.time>750||
      Math.abs(start.top-root.scrollTop)>8)return;
   const p=e.changedTouches[0],dx=Math.abs(p.clientX-start.x),dy=Math.abs(p.clientY-start.y);
   if(dx<Math.max(76,Math.min(130,innerWidth*.22))||dy>dx*.35)return;
   if(e.cancelable)e.preventDefault();
   dismissCard();
   const node=root.querySelector('.bd-discard[open]');
   if(node)swipePrompt={node,time:e.timeStamp};
 },{passive:false});
 document.addEventListener('click',e=>{
   if(e.target.dataset?.metPart){e.target.select();return}
   const button=e.target.closest('[data-bd]');
   if(!button)return;
   const action=button.dataset.bd,mode=button.dataset.mode;
   if(action==='back')return back();
   if(action==='berry'){
     const i=Number($('#modal [data-bd-page]').dataset.bdPage);
     button.closest('.bd-chart').outerHTML=composition(savedContext().run,mode==='1');
     $('#modal .bd-choice [aria-pressed="true"]').focus({preventScroll:true});
     return;
   }
   const host=button.closest('[data-bd-index]');
   if(!host||!session||!dialog.open||session.saving)return;
   const {i,draft}=session;
   if(action==='calendar'){
     return BoxPickers.openCalendar({host,anchor:button,input:host.querySelector('#bd-met-date')});
   }
   if((action==='quick'||action==='step')&&!session.comparing){
     const input=host.querySelector('#bd-level-input');
     input.value=action==='quick'?+button.dataset.value:Math.min(100,Math.max(1,draft.level+Number(button.dataset.step)));
     inlineInput({target:input});
     return;
   }
   if(action==='return')return button.closest('.bd-review')?.close();
   const invalid=host.querySelector('[data-bd-input]:invalid');
   if(invalid&&action!=='discard'){invalid.reportValidity();return}
   if(action==='expand')return togglePanel(host,button.dataset.field);
   if(action==='pick-food')return chooseFood(host,+button.dataset.slot,+button.dataset.value);
   if(action==='reset-foods'){
     session.pendingFoods=null;
     refreshFoods(host);
     host.querySelector('[data-field="ingredients"]')?.focus({preventScroll:true});
     return;
   }
   if(action==='output'||action==='growth')return secondary(action,i);
   if(action==='original'&&session.comparing){
     session.originalView=true;
     session.teamPreview=undefined;
     render();
     window.DexMotion?.enter($('#modal .bd-left'),0,6);
     return;
   }
   if(action==='areas'){
     session.areasOpen=!session.areasOpen;
     button.setAttribute('aria-expanded',String(session.areasOpen));
     if(session.areasOpen)button.closest('.bd-areas')?.scrollIntoView({block:'nearest'});
     return;
   }
   if(action==='area')return selectArea(button);
   if(session.comparing&&(action==='branches'||action==='form'||action==='field'&&button.dataset.field!=='registeredOn'))return;
   if(action==='branches')return branches(draft);
   if(action==='form'){
     button.closest('.bd-branches')?.close();
     return changeForm(button.dataset.id);
   }
   if(action==='shiny')return apply({shiny:!draft.shiny},'[data-bd="shiny"]');
   if(action==='field'){
     const field=button.dataset.field,slot=button.dataset.slot==null?undefined:+button.dataset.slot;
     const focus=`[data-field="${field}"]`+(slot==null?'':`[data-slot="${slot}"]`);
     const owner=session;
     return BoxPickers.open({field,slot,i,original:session.originalView,draft:{...draft,ingredients:draft.ingredients.slice(),subSkills:draft.subSkills.slice()},
       onApply:patch=>{if(owner===session&&dialog.open&&!owner.saving)apply(patch,focus)}});
   }
   if(action==='discard'){
     if(session.adding){if(!back()&&canLeave())dialog.close();return}
     return canLeave(()=>open(i,{...viewOptions(),scroll:dialog.scrollTop}));
   }
   if(action==='review')return review();
   const sheet=button.closest('.bd-review');
   if(sheet)sheet.close();
   if(action==='undo'){
     const row=session.changes[+button.dataset.index];
     if(!row)return;
     revert(row);
     render('[data-bd="review"]');
     if(session.changes.length)review();
   }
   if(action==='save')return save();
 });
 return Object.freeze({open,add,update,busy,canLeave,createChild,back,hasChild,familySaved});
})();
