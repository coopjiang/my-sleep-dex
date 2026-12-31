// Pokédex controls. All identifiers and icons come from the public species catalog.
window.DexPickers=(()=>{
 'use strict';
 const outputs={
   skill:['Main Skill Triggers','主技能发动次数','skillproc'],
   strength:['Strength','能量','strength'],
   shards:['Dream Shards','梦之碎片',3],
   heal:['Total Energy Recovery','活力回复总量',8],
   self:['Energy to Self','自身活力回复量',7],
   team:['Energy to Teammates','队友活力回复量',4],
   food:['Ingredients','食材','ingredient'],
   berries:['Berry Count','树果数量','berry'],
   helps:['Extra Helps','额外帮忙','help'],
   pot:['Pot Capacity','锅子容量','pot'],
   tasty:['Extra Tasty Rate','料理漂亮成功几率','chance'],
   zone:['Berry Zone','树果领域',40],
   candy:['Candy','糖果','candy'],
   juice:['Berry Juice','树果汁',32],
   checks:['Main Skill Checks','主技能判定',1012]
 };
 // A skill can appear in several RaenonX groups. A category indexes skills,
 // including conditional effects. Only quantified effects enter the output ranks.
 const groups={
   strength:['Strength','能量','strength',[1,2,5,1010,22,1004,39,40]],
   shards:['Dream Shards','梦之碎片',3,[3,6,1004,39,23]],
   heal:['Energy','活力',8,[4,7,8,1005,21,22,1009,1012,32,1004,35]],
   helps:['Extra Helps','额外帮忙','help',[9,14,1004,35,1002]],
   drops:['Ingredients & Berries','食材与树果','ingredient',[10,16,20,21,23,1007,1008,33,1006,31,37]],
   skills:['Other Main Skills','其他主技能','skillproc',[1001,18,1003,1012,1002]],
   items:['Items','道具','candy',[1006,32,1004]],
   cooking:['Cooking','料理','pot',[11,13,1009,31,1004,1011]]
 };
 // Localized game names from nitoyon/pokesleep-tool, src/i18n/zh-CN
 // (MIT, see pokesleep-tool-LICENSE.md). Keep both languages searchable.
 const aliases={
  1:'能量填充 S',2:'能量填充 M',3:'梦之碎片获取 S',4:'活力疗愈 S',5:'能量填充 S',6:'梦之碎片获取 S',
  7:'活力填充 S',8:'活力全体疗愈 S',9:'帮手支援 S',10:'食材获取 S',11:'料理强化 S',13:'料理成功 S',14:'帮手加速',
  16:'画皮（树果遽增）',18:'变身（技能复制）',20:'树果遽增',21:'新月祈祷（活力全体疗愈 S）',22:'梦魇（能量填充 M）',
  23:'超幸运（食材精选 S）',31:'健美（料理辅助 S）',32:'树果汁（活力全体疗愈 S）',33:'食材精选 S',35:'治愈波动（活力疗愈 S）',
  36:'食材精选 S',37:'流星群（树果遽增）',38:'食材精选 S',39:'波导弹（梦之碎片获取 S）',40:'精神击破（树果领域）',
  1001:'挥指',1002:'帮手照应 S',1003:'模仿（技能复制）',1004:'十项全能',1005:'月光（活力填充 S）',1006:'礼物（食材获取 S）',
  1007:'怪力钳（食材精选 S）',1008:'正电（食材获取 S）',1009:'负电（料理强化 S）',1010:'蓄力（能量填充 S）',
  1011:'魔法火焰（料理跃进 S）',1012:'蹭蹭脸颊（活力疗愈 S）'
 };
 const extraTerms={
  strength:'直接能量 充能 力量 power',shards:'梦碎 夢之碎片 dreamshard 碎片',heal:'疗愈 治疗 回血 治愈 回复 恢复 奶妈 heal healing recovery e4e',
  drops:'食材 树果 采集 ingredients berry berries',helps:'帮忙 帮手 支援 helpers',skills:'判定 复制 随机 trigger',items:'道具 糖果 juice candy',cooking:'煮饭 扩锅 锅 美味 chance pot'
 };
 const foodNames=['粗枝大葱','品鲜蘑菇','特选蛋','窝心洋芋','特选苹果','火辣香草','豆制肉','哞哞鲜奶','甜甜蜜','纯粹油',
   '暖暖姜','好眠番茄','放松可可','美味尾巴','萌绿大豆','萌绿玉米','醒脑咖啡豆','沉甸甸南瓜','嫩亮酪梨','一口坚果'];
 // The public ingredient catalog remains available even before pairing.
 for(const {id,name} of window.YIELDS||[])if(foodNames[id-1])uiText[name]=foodNames[id-1];
 const iconFor=(key,size=21)=>{
   const image=(outputs[key]||groups[key])[2];
   return typeof image==='number'?Visual.skill(image,size):Visual.item(image,size);
 };
 const image=(dir,id,size=24)=>`<img src="img/${dir}/${id}.webp" width="${size}" height="${size}" alt="" loading="lazy">`;
 const short=(en,zh)=>`<span class="dp-en">${bookText(en)}</span><span class="dp-zh">${bookText(zh)}</span>`;
 const foodLabel=(id,locale)=>locale==='zh'?foodNames[id-1]:window.YIELDS?.[id-1]?.name;
 const shortFood=id=>short(foodLabel(id,'en'),foodLabel(id,'zh'));
 const foodArt=id=>image('food',id,31);
 const berryArt=id=>`<span class="dp-pair">${image('berry',id,27)}${image('type',id,19)}</span>`;
 const option=(key,value,inside,on,attrs='')=>`<button type="button" data-dp="${key}" data-value="${value}" aria-pressed="${on}" ${attrs}>${inside}</button>`;
 function specialties(current){
  return PageToolbar.specialties((key,html)=>option('specialty',key,html,current===key,`class="cx-spec" data-v="${key}"`));
 }
 const variants={
  33:[['27','28'],['557','558'],['701'],['742','743']],
  1008:[['311'],['849']]
 };
 function skillKey(id,mewSkill){
   const sk=String(id)==='151'&&mewSkill?Number(mewSkill):Production.defaults(id).mainSkill;
   const branch=variants[sk]?.find(ids=>ids.includes(String(id)));
   return branch?sk+'-'+branch[0]:String(sk);
 }
 const skillId=k=>Number(k.split('-')[0]);
 // Fixed and variable effects use the same in-game name. Only selectors
 // need an extra description to tell the two filter choices apart.
 function skillOption(k,language,includeForm=true){
   const id=skillId(k),zh=language==='zh',form=k.split('-')[1];
   const name=zh?aliases[id]:Production.skills[id];
   const effect=(id===1||id===3)?(zh?'固定值':'Fixed'):(id===5||id===6)?(zh?'随机值':'Random'):'';
   const helper=includeForm&&form&&(zh&&window.BoxNames?.mon(form)||monName(form));
   return [name,effect,helper].filter(Boolean).join(' · ');
 }
 // Picker entries describe the skill's ceiling even when an ingredient build uses
 // its natural level. Several skills are shared by more than one family.
 const caps=new Map();
 for(const [id] of DEX){
   const cap=window.DEX_PEAKS?.byId[id]?.results.skill[0]?.skillLevel;
   if(cap)caps.set(Production.defaults(id).mainSkill,cap);
 }
 const ceiling=skill=>window.DexMew?.bySkill[skill]?.cap??caps.get(+skill);
 for(const [id,label] of Object.entries(aliases)){
   const name=Production.skills[id],cap=ceiling(id);
   if(!name)continue;
   uiText[name]=label;
   if(cap)uiText[name+' · MAX Lv. '+cap]=label+' · MAX Lv. '+cap;
 }
 const levelTag=skill=>ceiling(skill)?`<span class="dp-skill-cap">MAX Lv. ${ceiling(skill)}</span>`:'';
 const skills=[...new Set(Object.values(groups).flatMap(([, , ,ids])=>ids.flatMap(id=>
   variants[id]?.map(family=>id+'-'+family[0])||[String(id)])))];
 const inGroup=(key,group)=>!group||groups[group][3].includes(skillId(key));
 const clean=s=>s.toLowerCase().normalize('NFKD').replace(/[\s\p{P}\p{M}]/gu,'');
 const terms=new Map();
 function findSkills(group='',q=''){
   const tokens=q.trim().split(/\s+/).map(clean);
   return skills.filter(k=>{
     if(!inGroup(k,group))return false;
     if(!terms.has(k)){
       const cats=Object.entries(groups).filter(([g])=>inGroup(k,g)).map(([g,v])=>v[0]+' '+v[1]+' '+extraTerms[g]);
       const species=DEX.filter(([id])=>skillKey(id)===k).flatMap(([id,name])=>[name,window.BoxNames?.mon(id)]);
       if(window.DexMew?.bySkill[k])species.push('Mew','梦幻');
       if(k==='1004')species.push('梦幻');
       terms.set(k,clean([skillOption(k,'en',false),skillOption(k,'zh',false),...cats,...species].join(' ')));
     }
     return tokens.every(token=>terms.get(k).includes(token));
   });
 }
 function pickerButton(which,art,text,selected,suffix=''){
   return `<button type="button" data-dp="picker" data-value="${which}" aria-haspopup="dialog" class="dp-pick${selected?' dp-active':''}">${art}<span class="dp-pick-label">${text}</span>${suffix}${icon('down',15)}</button>`;
 }
 function pickers(f){
   const n=f.skills.size,k=n===1?[...f.skills][0]:null;
   const skillBtn=pickerButton('skills',k?Visual.skill(skillId(k),22):image('specialty','mainSkill',22),
    k?short(skillOption(k,'en'),skillOption(k,'zh')):n?`<span>Selected Main Skills</span> · ${n}`:'All Main Skills',n>0,k?levelTag(skillId(k)):'');
   let right;
   if(f.metric==='skill'){
     right=pickerButton('output',iconFor(f.output),`<span>Rank by</span> <b>${outputs[f.output][0]}</b>`,true);
   }else if(f.metric==='ingredient'){
     const id=Number(f.ingredient);
     right=pickerButton('ingredient',id?foodArt(id):Visual.item('ingredient'),id?shortFood(id):f.ingredient==='ingA'?'Ingredient A':'Ingredient B',true);
   }else{
     right=pickerButton('berry',f.berry?berryArt(f.berry):Visual.item('berry'),f.berry?BOX_ART.berry[f.berry]:'All Berries',!!f.berry);
   }
   return `<div class="dp-pickers">${skillBtn}${right}</div>`;
 }
 function outputSheet(f){
  const sections=[
   ['Daily production',['skill','strength','shards']],
   ['Energy recovery',['heal','self','team']],
   ['Items & extra help',['food','berries','helps','candy','juice','checks']],
   ['Cooking & field effects',['pot','tasty','zone']]
  ];
  return sections.map(([label,keys])=>`<section><h3>${label}</h3><div class="dp-out-grid">${keys.map(key=>
   option('output',key,`${iconFor(key,26)}<span>${outputs[key][0]}</span>`,key===f.output)).join('')}</div></section>`).join('')+
   '<p class="dp-hint">Only Main Skills with a calculated value enter each ranking. Total Energy Recovery includes the user and four teammates.</p>';
 }
 function ingredientSheet(f){
  return `<div class="dp-food-slots">${['ingA','ingB'].map((key,j)=>option('ingredient',key,`${Visual.item('ingredient',22)}<span>Ingredient ${j?'B':'A'}</span>`,key===f.ingredient)).join('')}</div>
   <h3>By ingredient · A + B</h3><div class="dp-food-grid">${food.map(item=>
    option('ingredient',item.id,`${foodArt(item.id)}<span>${shortFood(item.id)}</span>`,String(item.id)===f.ingredient,`aria-label="${bookText(item.name)}" title="${bookText(item.name)}"`)).join('')}</div>`;
 }
 function berrySheet(f){
   return option('berry','any',`${Visual.item('berry')}<span>All Berries</span>`,!f.berry,'class="dp-allberries"')+
    `<div class="dp-berry-grid">${Object.keys(BOX_ART.berry).map(id=>option('berry',id,berryArt(id),f.berry===id,
    `aria-label="${BOX_ART.berry[id]} · ${BOX_ART.type[id]}" title="${BOX_ART.berry[id]} · ${BOX_ART.type[id]}"`)).join('')}</div>`;
 }
 let draft;
 function skillSheet(){
   return `<label class="dp-find">${icon('search',19)}<input id="dp-find" type="search" autocomplete="off" placeholder="Find a Main Skill, effect or Pokémon" aria-label="Find a Main Skill, effect or Pokémon"></label>
    <div class="dp-categories" role="group" aria-label="Main Skill groups">${Object.entries(groups).map(([key,[en,zh]])=>
     option('category',key,`${iconFor(key,20)}${short(en,zh)}`,false)).join('')}</div>
    <div class="dp-list-actions">${option('subset','all','All Main Skills',true)}${option('subset','chosen','Selected',false)}<button type="button" data-dp="batch"></button></div>
    <div class="dp-skill-list"></div>
    <div class="dp-footer"><button type="button" data-dp="clear-skills">Clear</button><button type="button" data-dp="apply-skills"><span>Apply</span> <b aria-live="polite"></b></button></div>`;
 }
 function repopulate(){
   const {group,query,selected,chosen}=draft;
   const keys=findSkills(group,query).filter(key=>!chosen||selected.has(key));
   if(group){
     const ordered=groups[group][3];
     keys.sort((a,b)=>ordered.indexOf(skillId(a))-ordered.indexOf(skillId(b)));
   }
   draft.visible=keys;
   const list=dialog.querySelector('.dp-skill-list');
   list.innerHTML=keys.map(k=>{
     const id=skillId(k),form=k.split('-')[1];
     return option('toggle-skill',k,`${Visual.skill(id,26)}<span><b>${short(skillOption(k,'en',false),skillOption(k,'zh',false))}</b> ${levelTag(id)}</span>
      ${form?`<span class="dp-variant">${image('dex',form,26)}<small>${bookText(names[form].split(' (')[0])}</small></span>`:''}${icon('check',17)}`,selected.has(k));
   }).join('')||`<p>${chosen?short('No Main Skills selected','尚未选择主技能'):short('No matching Main Skills','没有符合的主技能')}</p>`;
   list.scrollTop=0;
   updateSelection();
 }
 function updateSelection(){
   const {group,visible,selected,chosen}=draft;
   for(const b of dialog.querySelectorAll('[data-dp=category]'))b.setAttribute('aria-pressed',b.dataset.value===group);
   for(const b of dialog.querySelectorAll('[data-dp=subset]'))b.setAttribute('aria-pressed',b.dataset.value==='chosen'?chosen:!chosen&&!group);
   for(const b of dialog.querySelectorAll('[data-dp=toggle-skill]'))b.setAttribute('aria-pressed',selected.has(b.dataset.value));
   const batch=dialog.querySelector('[data-dp=batch]');
   batch.disabled=!visible.length;
   batch.innerHTML=visible.length&&visible.every(k=>selected.has(k))?short('Deselect shown','取消当前'):short('Select shown','全选当前');
   dialog.querySelector('[data-dp=apply-skills] b').textContent=String(selected.size);
 }
 const titles={output:'Rank by output',ingredient:'Choose ingredient',skills:'Main Skills',berry:'Berry & type'};
 function open(which,f){
   const multi=which==='skills';
   draft=multi?{selected:new Set(f.skills),query:'',group:'',chosen:false}:null;
   const panel={output:outputSheet,ingredient:ingredientSheet,skills:skillSheet,berry:berrySheet}[which];
   show(titles[which],`<div class="dp-sheet dp-${which}-sheet">${panel(f)}</div>`);
   if(multi)repopulate();
 }
 function handle(key,value,f){
   if(key==='picker'){open(value,f);return true}
   if(!draft||!dialog.open||!dialog.querySelector('.dp-skills-sheet'))return false;
   const {selected,visible}=draft;
   if(key==='apply-skills'){f.skills=new Set(selected);draft=null;return false}
   if(key==='category'||key==='subset'){
     draft.group=key==='category'&&value!==draft.group?value:'';
     draft.chosen=key==='subset'&&value==='chosen';
     draft.query=dialog.querySelector('#dp-find').value='';
     repopulate();return true;
   }
   if(key==='toggle-skill')selected.has(value)?selected.delete(value):selected.add(value);
   else if(key==='clear-skills')selected.clear();
   else if(key==='batch'){
     const deselect=visible.every(k=>selected.has(k));
     for(const k of visible)deselect?selected.delete(k):selected.add(k);
   }else return false;
   if(draft.chosen)repopulate();else updateSelection();
   return true;
 }
 document.addEventListener('input',e=>{
   if(e.target.id!=='dp-find'||!draft)return;
   draft.query=e.target.value;draft.group='';draft.chosen=false;repopulate();
 });
 Object.assign(uiText,{
   ...Object.fromEntries(Object.values(outputs).map(([en,zh])=>[en,zh])),
   'Energy recovery':'活力回复','Main Skills':'主技能','All Main Skills':'全部主技能','Selected Main Skills':'已选主技能','Rank by':'排行 ·','Rank by output':'按产出排名',
   'Choose ingredient':'选择食材','Ingredient A':'食材 A','Ingredient B':'食材 B','By ingredient · A + B':'指定食材 · A/B 合榜',
   'All Berries':'全部树果','Berry & type':'树果与属性','Select shown':'全选当前','Deselect shown':'取消当前',
   'Selected':'已选','Main Skill groups':'主技能分类','No matching Main Skills':'没有符合的主技能','No Main Skills selected':'尚未选择主技能',
   'Find a Main Skill, effect or Pokémon':'搜索主技能、效果或宝可梦','Clear':'清空','Apply':'应用',
   'Daily production':'每日产出','Items & extra help':'道具与额外帮忙','Cooking & field effects':'料理与场地',
   'Only Main Skills with a calculated value enter each ranking. Total Energy Recovery includes the user and four teammates.':'各榜仅列出可计算该项产出的主技能。活力回复总量包含自身和其余四名队友。'
 });
 return Object.freeze({outputs,groups,skillKey,skillOption,skillAlias:k=>aliases[skillId(k)],findSkills,iconFor,specialties,pickers,handle,shortFood,foodLabel,ceiling,levelTag});
})();
