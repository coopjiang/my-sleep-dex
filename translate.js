'use strict';
let lang='en';
try{if(localStorage.getItem('fieldbook.language')==='zh')lang='zh'}catch{}
const uiText={
'Box':'宝可梦盒','Fieldbook':'网站导航','Ingredients':'食材','Teams':'配队','Training':'培养','Pokédex':'图鉴',
'Ingredient Leaders':'食材产量榜','Compare the top Pokémon for each ingredient by daily yield.':'对比各食材在不同培养阶段的最高日产量。',
'Area Teams':'营地配队','Compare fixed teams and cooking teams for each area.':'比较各营地的固定队和料理队。',
'Training Plan':'培养计划','Keep track of your next evolutions and level targets.':'记录下一步进化和升级目标。',
'Browse Pokémon and preview Shiny Pokémon.':'浏览宝可梦并预览异色宝可梦。',
'Snapshot settings and data sources':'记录设置和来源',
'Private fieldbook':'私有记录',
'Private notes':'私有笔记',
'Pair with the private GitHub repository that holds your fieldbook to view saved teams, ratings, ingredient yields and training plans.':'与保存私有记录的 GitHub 私有仓库配对，即可查看配队、评分、食材产量与培养计划。',
'You can still add Pokémon, compare local yields and plan training in your Box.':'你也可以直接在宝可梦盒中添加宝可梦、对比本地产量并安排培养。',
'Open Box':'打开宝可梦盒',
'Search':'搜索','Controls':'操作','Compare with':'对比阶段','Final Evolution':'最终进化','Current':'当前','Preview':'预览','Ingredient':'食材','Change':'变化','Saved':'收藏',
'Search ingredient or Pokémon':'搜索食材或宝可梦','Search Pokémon':'搜索宝可梦',
'Star ingredients to save them here.':'点击星标即可收藏食材。','No matching ingredients':'没有找到匹配的食材','Show all':'显示全部',
'Export CSV':'导出 CSV','Close':'关闭','Top daily yield at each preview stage':'每个预览阶段的最高日产量',
'Final Evolution keeps the recorded level. Level previews apply Final Evolution and a minimum level. The winner can change at each stage.':'「最终进化」保留记录中的等级。等级预览会同时模拟最终进化和最低等级。不同阶段的榜首可能是不同个体。',
'Ingredient Info on RaenonX':'在 RaenonX 查看食材详情','Area':'营地','Fixed':'固定队',
'Weekly Strength':'每周能量','All day · No swaps':'全天固定 · 无轮换','Berry Strength':'树果能量','Main Skill Strength':'主技能能量','Featured recipes':'主要食谱',
'Area teams':'营地队伍','Names show the projected evolution. The reference number identifies a saved build.':'名称显示预览中的进化形态，编号对应配队记录里的具体个体。',
'Show only favorite Pokémon':'仅显示收藏的宝可梦','Star Pokémon to save them here.':'点击星标即可收藏宝可梦。','No matching Pokémon':'没有匹配的宝可梦',
'Team':'配队','Team + Ingredients':'配队及食材','Team builds':'配队个体','Ingredient leads':'食材榜首',
'Save to Pokédex favorites':'收藏到图鉴','Fixed teams':'固定队','Cooking teams':'料理队',
'Progress saved on this device':'进度保存在当前浏览器','Progress kept for this session':'进度仅在本次访问期间有效',
'Ingredient priorities':'食材培养顺序','Fixed team priorities':'固定队培养顺序','View yields':'查看产量',
'About this snapshot':'关于本次记录',
'Storage':'存储','Favorites sync when connected to GitHub. Language, filters and undo history stay on this device.':'连接 GitHub 时，收藏也会同步。语言、筛选条件和撤销历史保留在本机。',
'Sources':'资料来源','Personal simulations from':'个人模拟数据来自','and':'和','. Pokémon and ingredient icons from the':'。宝可梦和食材图标来自','.':'。',
'Unofficial personal archive. Pokémon © Nintendo, Creatures, GAME FREAK and The Pokémon Company. Nunito is distributed under the SIL Open Font License.':'非官方个人存档。Pokémon © Nintendo、Creatures、GAME FREAK 和 The Pokémon Company。Nunito 字体采用 SIL Open Font License。',
'RaenonX snapshot & credits':'RaenonX 记录与来源','Sort':'排序','By ingredient':'按食材','Current yield':'当前产量','Preview yield':'预览产量','Largest gain':'增幅最大','Largest drop':'降幅最大'
};
function tr(s){
 if(lang==='en'||!s)return s;
 if(Object.hasOwn(uiText,s))return uiText[s];
 if(Object.hasOwn(window.ZH||{},s))return window.ZH[s];
 if(s.startsWith('Box sync · '))return tr('Box sync')+' · '+tr(s.slice('Box sync · '.length));
 return s.replace(/^(Lv\. \d+) preview$/,'$1 预览').replace(/^Sort by (.*)$/,(_,t)=>'按'+tr(t)+'排序')
 .replace(/^(\d+) of 20 ingredients.*$/,'共 20 种食材，显示 $1 种。点开任意一行查看五档产量。')
 .replace(/^Area bonus /,'营地奖励 ').replace(/^Same species without swaps · (.*) weekly Strength$/,'同阵容不轮换 · 每周能量 $1')
 .replace(/^Master (\d+)$/,'大师 $1')
 .replace(/^Recorded Lv\. (\d+) · (.*) · Preview Lv\. (\d+)$/,(_,lv,n,next)=>'记录 Lv. '+lv+' · '+tr(n)+' · 预览 Lv. '+next)
 .replace(/^(Lv\. \d+ · )(.+)$/,(_,lv,n)=>lv+tr(n))
 .replace(/^(.+) ×(\d+)$/,(_,name,count)=>tr(name)+' ×'+count)
 .replace(/^(.+) Candy$/,(_,name)=>tr(name)+'的糖果')
 .replace(/^Shiny (.+)$/,(_,name)=>'异色'+tr(name))
 .replace(/^Sub Skill (\d+)$/,'副技能 $1')
 .replace(/^(\d+) teams$/,'$1 支队伍').replace(/^(\d+ \/ \d+) done$/,'已完成 $1')
 .replace(/^Save (.+)$/,(_,label)=>'收藏 '+tr(label)).replace(/^Complete (.*)$/,(_,s)=>'标记完成 '+tr(s))
 .replace(/^(.*), current (.*), preview (.*), see all stages$/,(_,name,now,next)=>tr(name)+'，当前 '+now+'，预览 '+next+'，查看所有阶段')
 .replace(/Final Evolution/g,'最终进化').replace(/Current, /g,'当前，');
}
const originals=new WeakMap();
let displayedLanguage;
function langButton(){return '<button type="button" class="language" data-action="lang" aria-label="'+(lang==='en'?'切换到中文':'Switch to English')+'"><span lang="en">EN</span><span lang="zh-CN">中</span></button>'}
function localize(){
 document.documentElement.lang=lang==='zh'?'zh-CN':'en';
 // English markup is already in its source language. A language change
 // still needs the full walk to restore previously translated nodes.
 if(lang==='en'&&displayedLanguage==='en')return;
 displayedLanguage=lang;
 const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
 while(n=walk.nextNode()){
   if(!n.nodeValue.trim()||n.parentElement.closest('script,style,.language,noscript'))continue;
   if(!originals.has(n))originals.set(n,n.nodeValue);
   const src=originals.get(n),dest=src.replace(src.trim(),()=>tr(src.trim()));
   if(n.nodeValue!==dest)n.nodeValue=dest;
 }
 document.querySelectorAll('[placeholder],[aria-label],[title]').forEach(el=>{
   if(el.matches('.language'))return;
   for(const k of ['placeholder','aria-label','title']){
     if(!el.hasAttribute(k))continue;
     const src=el.getAttributeNode(k);
     if(!originals.has(src))originals.set(src,src.value);
     const text=tr(originals.get(src));if(src.value!==text)src.value=text;
   }
 });
 document.querySelectorAll('.language').forEach(b=>b.setAttribute('aria-label',lang==='en'?'切换到中文':'Switch to English'));
 document.title='My Sleep Dex · '+tr(tabs[state.page][0]);
}
function switchLang(){
 const active=document.querySelector('dialog[open]');
 const anchor=active||[...document.querySelectorAll('.listrow,.task,.tile')].find(el=>el.getBoundingClientRect().bottom>0);
 const top=anchor?.getBoundingClientRect().top;
 lang=lang==='en'?'zh':'en';try{localStorage.setItem('fieldbook.language',lang)}catch{}
 localize();if(anchor&&!active&&top<20)window.scrollBy(0,anchor.getBoundingClientRect().top-top);
}

