'use strict';
let lang='en';
try{if(localStorage.getItem('fieldbook.language')==='zh')lang='zh'}catch{}
const uiText={
'Fieldbook':'图鉴导航','Ingredients':'食材','Teams':'配队','Training':'培养','Pokédex':'图鉴',
'Ingredient Leaders':'食材产量榜','Compare the top Pokémon for each ingredient by daily yield.':'对比各食材在不同培养阶段的最高日产量。',
'Island Teams':'岛屿配队','Nine islands, with fixed teams and three cooking options.':'九张地图的固定队和三类料理队。',
'Training Plan':'培养计划','Keep track of your next evolutions and level targets.':'记录下一步进化和升级目标。',
'Explore all 260 entries and find their saved results.':'浏览 260 个条目，查看关联的配队和食材记录。',
'Snapshot settings and data sources':'记录设置和来源','Dec 21, 2026':'2026 年 12 月 21 日',
'Controls':'操作','Compare with':'对比阶段','Final Evolution':'最终进化','Current':'当前','Preview':'预览','Ingredient':'食材','Change':'变化','Saved':'收藏',
'Search ingredient or Pokémon':'搜索食材或 Pokémon','Search Pokémon':'搜索 Pokémon',
'Star ingredients to save them here.':'点击星标即可收藏食材。','No matching ingredients':'没有找到匹配的食材','Show all':'显示全部',
'Export CSV':'导出 CSV','Close':'关闭','Top daily yield at each preview stage':'每个预览阶段的最高日产量',
'Final Evolution keeps the recorded level. Level previews apply Final Evolution and a minimum level. The winner can change at each stage.':'「最终进化」保留记录中的等级。等级预览会同时模拟最终进化和最低等级。不同阶段的榜首可能是不同个体。',
'Ingredient Info on RaenonX':'在 RaenonX 查看食材详情','Island':'岛屿','Fixed':'固定队',
'Weekly Strength':'每周 Strength','All day · No swaps':'全天固定 · 无轮换','Berry Strength':'Berry Strength','Direct Main Skill':'Main Skill 直接贡献','Featured recipes':'主要食谱',
'Replacing Mewtwo with Vaporeon lowered Strength to 3,594,393 for the same four teammates. With Cooking ignored, Mewtwo gained 921,866 per week.':'保留其余四名队员，只把 Mewtwo 换成 Vaporeon 后，每周 Strength 降至 3,594,393。不计料理时，Mewtwo 队每周多 921,866。',
'Island teams':'入选队伍','Names show the projected evolution. The reference number identifies a saved build.':'名称显示预览中的进化形态，编号对应配队记录里的具体个体。',
'All 260':'全部 260','In my records':'个人记录','Star Pokémon to save them here.':'点击星标即可收藏 Pokémon。','No matching Pokémon':'没有匹配的 Pokémon',
'Team':'配队','Team + Ingredients':'配队及食材','Team builds':'配队个体','Ingredient leads':'食材榜首',
'No saved teams or ingredient leads for this entry. The archive only contains the recorded winners.':'该条目没有关联的配队或食材榜首记录。这里只保存了模拟中的优胜者。',
'Save to Pokédex favorites':'收藏到图鉴','Fixed teams':'固定队','Cooking teams':'料理队',
'Progress saved on this device':'进度保存在当前浏览器','Progress kept for this session':'进度仅在本次访问期间有效',
'Ingredient priorities':'食材培养顺序','Fixed team priorities':'固定队培养顺序','13-week cooking plan':'料理队 13 周培养计划','View yields':'查看产量',
'About this snapshot':'关于本次记录','Saved on December 21, 2026. All data and artwork live in this fieldbook. Your live Pokébox is not connected.':'保存于 2026 年 12 月 21 日。数据和插图均已收录在本图鉴中，不与线上 Pokébox 同步。',
'Daily estimates use the recorded Greengrass Isle EX setup with Good Camp Ticket and Event Bonus. Ice types had a temporary advantage. Each preview selects a winner independently. An evolution may require a higher level in game.':'日产量预估沿用 Greengrass Isle EX 的 Good Camp Ticket 和 Event Bonus，Ice 属性有临时加成。每一档预览都独立排名。实际进化可能需要更高等级。',
'36 saved builds across 9 islands. Fully Upgraded results assume investment in skills. They are search results, not guaranteed weekly scores. No Good Camp Ticket or Event Bonus was active.':'9 张地图共记录 36 个配队个体。Fully Upgraded 假设已经投入技能资源。分数是模拟估算，实际每周成绩会有波动。配队未使用 Good Camp Ticket 和 Event Bonus。',
'Storage':'存储','Stars and training progress stay in this browser. Saving another copy or switching devices starts a separate list.':'收藏和培养进度保存在当前浏览器。打开其他副本或更换设备后，列表将独立保存。',
'Sources':'资料来源','Personal simulations from':'个人模拟数据来自','and':'和','. Pokémon and ingredient icons from the':'。Pokémon 和食材图标来自','.':'。',
'Unofficial personal archive. Pokémon © Nintendo, Creatures, GAME FREAK and The Pokémon Company. Nunito is distributed under the SIL Open Font License.':'非官方个人存档。Pokémon © Nintendo、Creatures、GAME FREAK 和 The Pokémon Company。Nunito 字体采用 SIL Open Font License。',
'RaenonX snapshot & credits':'RaenonX 记录与来源','Sort':'排序','By ingredient':'按食材','Current yield':'当前产量','Preview yield':'预览产量','Largest gain':'增幅最大','Largest drop':'降幅最大'
};
function tr(s){
 if(lang==='en'||!s)return s;
 if(Object.hasOwn(uiText,s))return uiText[s];
 if(Object.hasOwn(window.ZH||{},s))return window.ZH[s];
 if(s.startsWith('Fully Upgraded ·'))return 'Fully Upgraded · 最低 Lv. 50 · 无 Good Camp Ticket 或 Event Bonus · 起始食材为 0。'+(s.includes('Standard search')?'使用 Standard 搜索，不计料理。树果总量包含技能产生的额外树果，分项取整可能导致 1 点误差。':'使用 Light 搜索。Pot 容量 69，Meal Coverage 达到 100%。这里列出的是当周部分食谱。')+(s.includes('Random berry')?'随机树果沿用记录时的设置。':'');
 return s.replace(/^(Lv\. \d+) preview$/,'$1 预览').replace(/^Sort by (.*)$/,(_,t)=>'按'+tr(t)+'排序')
 .replace(/^(\d+) of 20 ingredients.*$/,'共 20 种食材，显示 $1 种。点开任意一行查看五档产量。')
 .replace(/^(\d+) entries\. The Pokédex.*$/,'显示 $1 个条目。图鉴也包含未出现在个人记录中的形态。')
 .replace(/^Area bonus /,'岛屿加成 ').replace(/^Same species without swaps · (.*) weekly Strength$/,'同阵容不轮换 · 每周 Strength $1')
 .replace(/^Recorded Lv\. (\d+) · (.*) · Preview Lv\. (\d+)$/,'记录 Lv. $1 · $2 · 预览 Lv. $3')
 .replace(/^(\d+) teams$/,'$1 支队伍').replace(/^(\d+ \/ \d+) done$/,'已完成 $1')
 .replace(/^Save /,'收藏 ').replace(/^Complete (.*)$/,(_,s)=>'标记完成 '+tr(s))
 .replace(/^(.*), current (.*), preview (.*), see all stages$/,'$1，当前 $2，预览 $3，查看所有阶段')
 .replace(/Final Evolution/g,'最终进化').replace(/Current, /g,'当前，');
}
const originals=new WeakMap();
function langButton(){return '<button type="button" class="language" data-action="lang" aria-label="'+(lang==='en'?'切换到中文':'Switch to English')+'"><span lang="en">EN</span><span lang="zh-CN">中</span></button>'}
function localize(){
 document.documentElement.lang=lang==='zh'?'zh-CN':'en';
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
 document.title='Sleep Fieldbook · '+tr(tabs[state.page][0]);
}
function switchLang(){
 const active=document.querySelector('dialog[open]');
 const anchor=active||[...document.querySelectorAll('.listrow,.task,.tile')].find(el=>el.getBoundingClientRect().bottom>0);
 const top=anchor?.getBoundingClientRect().top;
 lang=lang==='en'?'zh':'en';try{localStorage.setItem('fieldbook.language',lang)}catch{}
 localize();if(anchor&&!active&&top<20)window.scrollBy(0,anchor.getBoundingClientRect().top-top);
}

