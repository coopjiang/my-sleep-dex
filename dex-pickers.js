// Pokédex controls. All identifiers and icons come from the public species catalog.
window.DexPickers=(()=>{
 'use strict';
 const outputs={
   skill:['Triggers','发动次数','skillproc'],
   strength:['Strength','直出能量','strength'],
   shards:['Dream shards','梦之碎片',3],
   heal:['Total recovery','总回复',8],
   self:['Self recovery','自身回复',7],
   team:['Allies only','队友回复',4],
   food:['Ingredients','食材','ingredient'],
   berries:['Berry count','树果颗数','berry'],
   helps:['Extra helps','额外帮忙','help'],
   pot:['Pot slots','扩锅格数','pot'],
   tasty:['Tasty chance','美味概率','chance'],
   zone:['Berry zone','树果领域',40],
   candy:['Candy','糖果','candy'],
   juice:['Berry juice','树果汁',32],
   checks:['Skill checks','技能判定',1012]
 };
 // A skill can appear in several RaenonX groups. A category indexes skills,
 // including conditional effects. Only quantified effects enter the output ranks.
 const groups={
   strength:['Strength','能量','strength',[1,2,5,1010,22,1004,39,40]],
   shards:['Dream shards','梦之碎片',3,[3,6,1004,39,23]],
   heal:['Energy','活力',8,[4,7,8,1005,21,22,1009,1012,32,1004,35]],
   helps:['Extra helps','额外帮忙','help',[9,14,1004,35,1002]],
   drops:['Extra drops','额外掉落','ingredient',[10,16,20,21,23,1007,1008,33,1006,31,37]],
   skills:['Extra skills','额外技能','skillproc',[1001,18,1003,1012,1002]],
   items:['Extra items','额外道具','candy',[1006,32,1004]],
   cooking:['Cooking','料理','pot',[11,13,1009,31,1004,1011]]
 };
 // Keep the original English game names searchable in either language.
 const aliases={
  1:'能量填充 S',2:'能量填充 M',3:'梦之碎片获取 S',4:'活力声援 S',5:'能量填充 S（随机）',6:'梦之碎片获取 S（随机）',
  7:'活力填充 S',8:'活力全体疗愈 S',9:'帮手支援 S',10:'食材获取 S',11:'料理强化 S',13:'美味几率提升 S',14:'帮手助阵',
  16:'画皮',18:'变身',20:'树果爆发',21:'月之祈祷',22:'恶梦',23:'超幸运',31:'健美',32:'树果汁',33:'食材抽选 S',35:'治愈波动',
  37:'流星群',39:'波导弹',40:'精神击破',1001:'挥指',1002:'熟练帮忙 S',1003:'模仿',1004:'多才多艺',1005:'月光',1006:'礼物',
  1007:'怪力钳',1008:'正电',1009:'负电',1010:'蓄力',1011:'魔法火焰',1012:'蹭蹭脸颊'
 };
 const extraTerms={
  strength:'直接能量 充能 力量 power',shards:'梦碎 夢之碎片 dreamshard 碎片',heal:'疗愈 治疗 回血 治愈 回复 恢复 奶妈 heal healing recovery e4e',
  drops:'食材 树果 采集 ingredients berry berries',helps:'帮忙 帮手 支援 helpers',skills:'判定 复制 随机 trigger',items:'道具 糖果 juice candy',cooking:'煮饭 扩锅 锅 美味 chance pot'
 };
 const foodNames=['大葱','蘑菇','鸡蛋','土豆','苹果','香草','豆制肉','牛奶','蜂蜜','油','生姜','番茄','可可','呆呆兽尾巴','大豆','玉米','咖啡','南瓜','牛油果','坚果'];
 const foodShort=['Leek','Mushroom','Egg','Potato','Apple','Herb','Sausage','Milk','Honey','Oil','Ginger','Tomato','Cacao','Tail','Soybeans','Corn','Coffee','Pumpkin','Avocado','Nuts'];
 const special={any:['All','全部'],Berries:['Berries','树果型','berry'],Ingredients:['Ingredients','食材型','ingredient'],Skills:['Skills','技能型','mainSkill'],All:['All-round','全能型','all3']};
 const iconFor=(key,size=21)=>{
   const image=(outputs[key]||groups[key])[2];
   return typeof image==='number'?Visual.skill(image,size):Visual.item(image,size);
 };
 const image=(dir,id,size=24)=>`<img src="img/${dir}/${id}.webp" width="${size}" height="${size}" alt="" loading="lazy">`;
 const short=(en,zh)=>`<span class="dp-en">${bookText(en)}</span><span class="dp-zh">${bookText(zh)}</span>`;
 const foodLabel=(id,locale)=>locale==='zh'?foodNames[id-1]:foodShort[id-1];
 const shortFood=id=>short(foodShort[id-1],foodNames[id-1]);
 const foodArt=id=>image('food',id,31);
 const berryArt=id=>`<span class="dp-pair">${image('berry',id,27)}${image('type',id,19)}</span>`;
 const option=(key,value,inside,on,attrs='')=>`<button type="button" data-dp="${key}" data-value="${value}" aria-pressed="${on}" ${attrs}>${inside}</button>`;
 function specialties(current){
  return `<div class="dp-specialties" role="group" aria-label="Specialty">${Object.entries(special).map(([key,[label,zh,src]])=>
    option('specialty',key,`${src?image('specialty',src,23):'<span class="dp-gridmark">'+icon('dex',21)+'</span>'}${short(label,zh)}`,current===key)
  ).join('')}</div>`;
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
 const skillLabel=k=>Production.skills[skillId(k)];
 // Picker entries describe the skill's ceiling even when a food build uses
 // its natural level. Several skills are shared by more than one family.
 const caps=new Map();
 for(const [id] of DEX){
   const cap=window.DEX_PEAKS?.byId[id]?.results.skill[0]?.skillLevel;
   if(cap)caps.set(Production.defaults(id).mainSkill,cap);
 }
 const ceiling=skill=>window.DexMew?.bySkill[skill]?.cap??caps.get(+skill);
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
       terms.set(k,clean([skillLabel(k),aliases[skillId(k)],...cats,...species].join(' ')));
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
    k?short(skillLabel(k)+(k.includes('-')?' · '+names[k.split('-')[1]]:''),aliases[skillId(k)]+(k.includes('-')?' · '+names[k.split('-')[1]]:'')):n?`<span>Selected skills</span> · ${n}`:'All main skills',n>0,k?levelTag(skillId(k)):'');
   let right;
   if(f.metric==='skill'){
     right=pickerButton('output',iconFor(f.output),`<span>Rank by</span> <b>${outputs[f.output][0]}</b>`,true);
   }else if(f.metric==='ingredient'){
     const id=Number(f.ingredient);
     right=pickerButton('ingredient',id?foodArt(id):Visual.item('ingredient'),id?shortFood(id):f.ingredient==='ingA'?'Ingredient A':'Ingredient B',true);
   }else{
     right=pickerButton('berry',f.berry?berryArt(f.berry):Visual.item('berry'),f.berry?BOX_ART.berry[f.berry]:'All berries',!!f.berry);
   }
   return `<div class="dp-pickers">${skillBtn}${right}</div>`;
 }
 function outputSheet(f){
  const sections=[
   ['Daily production',['skill','strength','shards']],
   ['Energy recovery',['heal','self','team']],
   ['Extra drops & help',['food','berries','helps','candy','juice','checks']],
   ['Cooking & field effects',['pot','tasty','zone']]
  ];
  return sections.map(([label,keys])=>`<section><h3>${label}</h3><div class="dp-out-grid">${keys.map(key=>
   option('output',key,`${iconFor(key,26)}<span>${outputs[key][0]}</span>`,key===f.output)).join('')}</div></section>`).join('')+
   '<p class="dp-hint">Only skills with a calculated value enter each ranking. Recovery totals include the user and four allies.</p>';
 }
 function ingredientSheet(f){
  return `<div class="dp-food-slots">${['ingA','ingB'].map((key,j)=>option('ingredient',key,`${Visual.item('ingredient',22)}<span>Ingredient ${j?'B':'A'}</span>`,key===f.ingredient)).join('')}</div>
   <h3>By ingredient · A + B</h3><div class="dp-food-grid">${food.map(item=>
    option('ingredient',item.id,`${foodArt(item.id)}<span>${shortFood(item.id)}</span>`,String(item.id)===f.ingredient,`aria-label="${bookText(item.name)}" title="${bookText(item.name)}"`)).join('')}</div>`;
 }
 function berrySheet(f){
   return option('berry','any',`${Visual.item('berry')}<span>All berries</span>`,!f.berry,'class="dp-allberries"')+
    `<div class="dp-berry-grid">${Object.keys(BOX_ART.berry).map(id=>option('berry',id,berryArt(id),f.berry===id,
    `aria-label="${BOX_ART.berry[id]} · ${BOX_ART.type[id]}" title="${BOX_ART.berry[id]} · ${BOX_ART.type[id]}"`)).join('')}</div>`;
 }
 let draft;
 function skillSheet(){
   return `<label class="dp-find">${icon('search',19)}<input id="dp-find" type="search" autocomplete="off" placeholder="Find a skill, effect or Pokémon" aria-label="Find a skill, effect or Pokémon"></label>
    <div class="dp-categories" role="group" aria-label="Skill groups">${Object.entries(groups).map(([key,[en,zh]])=>
     option('category',key,`${iconFor(key,20)}${short(en,zh)}`,false)).join('')}</div>
    <div class="dp-list-actions">${option('subset','all','All skills',true)}${option('subset','chosen','Selected',false)}<button type="button" data-dp="batch"></button></div>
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
     return option('toggle-skill',k,`${Visual.skill(id,26)}<span><b>${bookText(skillLabel(k))}</b> ${levelTag(id)}<small class="dp-zh">${aliases[id]}</small></span>
      ${form?`<span class="dp-variant">${image('dex',form,26)}<small>${bookText(names[form].split(' (')[0])}</small></span>`:''}${icon('check',17)}`,selected.has(k));
   }).join('')||`<p>${chosen?short('No skills selected','尚未选择技能'):short('No matching skills','没有符合的技能')}</p>`;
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
 const titles={output:'Rank by output',ingredient:'Choose ingredient',skills:'Main skills',berry:'Berry & type'};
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
   'Energy recovery':'活力回复','Main skills':'主技能','All main skills':'全部主技能','Selected skills':'已选技能','Rank by':'排行 ·','Rank by output':'按产出排名',
   'Choose ingredient':'选择食材','Ingredient A':'食材 A','Ingredient B':'食材 B','By ingredient · A + B':'指定食材 · A/B 合榜',
   'All berries':'全部树果','Berry & type':'树果与属性','All skills':'全部技能','Select shown':'全选当前','Deselect shown':'取消当前',
   'Selected':'已选','Skill groups':'技能分类','No matching skills':'没有符合的技能','No skills selected':'尚未选择技能',
   'Find a skill, effect or Pokémon':'搜索技能、效果或 Pokémon','Clear':'清空','Apply':'应用',
   'Daily production':'每日产出','Extra drops & help':'额外掉落与帮忙','Cooking & field effects':'料理与场地',
   'Only skills with a calculated value enter each ranking. Recovery totals include the user and four allies.':'各榜仅列出可计算该项产出的技能。总回复包含自身和其余四名队友。'
 });
 return Object.freeze({outputs,groups,skillKey,skillAlias:k=>aliases[skillId(k)],findSkills,iconFor,specialties,pickers,handle,shortFood,foodLabel,ceiling,levelTag});
})();
