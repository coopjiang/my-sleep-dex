// Box list and controls. Read live entries without changing their saved builds.
window.BoxUI=(()=>{
'use strict';
const sheet=document.getElementById('cx-sheet');
const t=(cn,en)=>lang==='zh'?cn:en;
const enc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const data=()=>BoxStore.live.pokemon;
const art=BOX_ART;
const resetFilters=()=>({berry:'any',ingredient:'any',target:'any',status:'any',min:0,bfs:false,swap:false});
const ui={tab:'all',shiny:false,spec:'any',level:'50',fruit:'evolved',others:'final',metric:'auto',fav:false,sort:'pr',reverse:false,layout:Ratings.isCompact()?'list':'grid',...resetFilters()};
const actual=()=>!Ratings.csvRowCount||ui.level==='now',roster=()=>ui.tab==='all';
const activeMode=()=>ui.fruit==='evolved'&&ui.others==='final'?'full':ui.fruit!=='evolved'&&ui.others==='box'?'base':'mixed';
let edit,kind,cache,sourceStamp,autoLevelSort=false;
const paths={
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
const select=(id,entries,value,title,pre='')=>`<label class="cx-select">${pre}<select id="cx-${id}" aria-label="${enc(title)}">${Object.entries(entries).map(([k,l])=>`<option value="${k}" ${String(value)===k?'selected':''}>${enc(l)}</option>`).join('')}</select>${glyph('down',14).replace(paths.down, 'M6 9l6 6 6-6')}</label>`;
const specialty=()=>({any:t('全部专长','All specialties'),Berries:t('树果','Berries'),Skills:t('技能','Skills'),Ingredients:t('食材','Ingredients'),All:t('全能','All')});
const targets=()=>({any:t('不限','Any'),total:t('树果 · 总能量','Berries · strength'),skill:t('技能 · 触发次数','Skills · triggers'),ingA:t('食材 A','Ingredient A'),ingB:t('食材 B','Ingredient B'),manual:t('手动选择','Manual')});
const measures=()=>({auto:t('按专长','By specialty'),total:t('总能量','Total strength'),berry:t('树果能量','Berry strength'),skill:t('技能次数','Skill count'),ingA:t('食材 A 数量','Ingredient A'),ingB:t('食材 B 数量','Ingredient B')});
const sym={auto:'rank-master',total:'strength',berry:'berry',skill:'skillproc',ingA:'ingredient',ingB:'ingredient'};
const getSorts=()=>({
 pr:[t('PR','PR'),t('同种族中的百分位','Percentile within the species'),-1],
 value:[t('实测产出','Output'),t('按所选指标的每日实测值','Measured daily result for the selected metric'),-1],
 ratio:[t('巅峰达成率','% of peak'),t('实测产出 ÷ 同种族最高产出','Measured output divided by the species peak'),-1],
 peak:[t('种族巅峰','Species peak'),t('同条件下同种族的最高产出','Best result for that species and scenario'),-1],
 gain:[t('偏好能量增益','Favorite gain'),t('偏好树果与普通树果的总能量差','Favorite minus regular total strength'),-1],
 prgain:[t('偏好 PR 增益','Favorite Δ PR'),t('偏好树果 PR 减去普通树果 PR','Favorite PR minus regular PR'),-1],
 alt:[t('BFS 增益','BFS gain'),t('保留树果数量 S 与替换后的产出差','With Berry Finding S minus tested alternative'),-1],
 dex:[t('全国图鉴编号','National Dex'),t('按显示形态，地区与活动形态共用编号','Displayed species, including form variants'),1],
 name:[t('英文名称','Name'),t('按显示名称的英文字母顺序','Alphabetical by displayed name'),1],
 order:[t('原始顺序','Original order'),t('按导入时的顺序排列','Order in the original collection'),1],
 level:[t('实际等级','Box level'),t('当前个体的真实等级','Level saved in the Box'),-1],
 strength:[t('Box 强度','Box strength'),t('导入时的实际总能量','Total strength from the imported Box'),-1],
 yield:[t('Box 食材量','Box yield'),t('导入时的每日食材总数','Combined daily ingredient count at import'),-1]
});
function sortKeys(){
 return [...(actual()?[]:['pr',...(ui.metric!=='auto'?['value']:[]),'ratio',...(ui.metric!=='auto'?['peak']:[]),...(ui.metric==='total'?['gain','prgain',...(baseRows().some(r=>r.item.row?.alt)?['alt']:[])]:[])]),'dex','name','order','level','strength','yield'];
}
function configure(){
 Ratings.scenario({level:ui.level,metric:ui.metric,fav:ui.fav,berryMode:ui.fruit,finalMode:ui.others});
 if(!sortKeys().includes(ui.sort)){autoLevelSort=!Ratings.csvRowCount;ui.sort=actual()?'level':'pr';ui.reverse=false}
}
const block=s=>normalize(String(s||'')).replace(/\s+/g,' ');
function baseRows(){
 const stamp=[ui.level,ui.metric,ui.fav,ui.fruit,ui.others,Ratings.csvRowCount,lang].join('|');
 if(cache&&sourceStamp===data()&&cache.stamp===stamp)return cache.rows;
 const rows=data().map((p,i)=>{
   const item=Ratings.entry(p),r=item.record, id=r?.id||p.id, berry=r?.berry||p.berry;
   const dex=Visual.dexNumber(id),origDex=Visual.dexNumber(p.id);
   const spec=item.rule.specialty,skill=r?.mainSkill||p.mainSkill;
   const text=[names[id],names[p.id],p.nature,item.row?.verifiedNature,p.mint?'Neutralizing Mint 薄荷':'',art.berry[berry],art.type[r?.type||p.type],Production.skills[skill],Production.skills[p.mainSkill],...p.ingredients.map(k=>food[k-1]?.name),...p.subSkills.map(k=>art.subSkill[k])];
   const search=block([...text,...text.map(x=>tr(x)),dex,origDex,Number(dex),Number(origDex)].join(' '));
   return {p,i,item,id,dex,origDex,berry,spec,skill,search,lv:item.level,sub:p.subSkills.indexOf(8)};
 });
 sourceStamp=data();cache={stamp,rows};return rows;
}
function filterRows(f=ui){
 const q=block(state.q.trim()),dex=q.match(/^#(\d+)$/);
 return baseRows().filter(r=>{
   const {p,item,sub}=r;
   if(f.shiny&&!p.shiny)return false;
   if(f.spec!=='any'&&r.spec!==f.spec||f.berry!=='any'&&r.berry!==+f.berry||f.ingredient!=='any'&&!p.ingredients.includes(+f.ingredient))return false;
   if(f.bfs&&(sub<0||p.subSkills.length!==5||[10,25,50,70,80][sub]>r.lv))return false;
   if(f.target!=='any'&&item.rule.primary!==f.target)return false;
   if(!actual()&&(f.status==='rated'&&!item.row||f.status==='missing'&&item.row||f.min&&(!item.row||item.row.pr<f.min)||f.swap&&!item.row?.alt))return false;
   return !q||(dex?+dex[1]===+r.dex||+dex[1]===+r.origDex:q.split(' ').every(term=>r.search.includes(term)));
 });
}
function score(r,k){
 const st=r.p.stats;
 switch(k){
  case 'dex':return +r.dex;
  case 'name':return names[r.id];
  case 'order':return r.i+1;
  case 'level':return r.p.level;
  case 'strength':return st?.strength;
  case 'yield':return st?.yields&&Object.keys(st.yields).length?Object.values(st.yields).reduce((n,v)=>n+v,0):null;
  default:return Ratings.score(r.item,k);
 }
}
const valid=x=>typeof x==='string'||Number.isFinite(x);
function sorted(rows){
 const dir=getSorts()[ui.sort][2]*(ui.reverse?-1:1),k=ui.sort;
 for(const r of rows)r.score=score(r,k);
 return rows.sort((a,b)=>{
   const x=a.score,y=b.score;
   if(!valid(x)||!valid(y))return Number(valid(y))-Number(valid(x))||a.i-b.i;
   return dir*(typeof x==='string'?x.localeCompare(y,'en'):x-y)||a.i-b.i;
 });
}
function tokens(f=ui){
 const z=[];
 if(f.berry!=='any')z.push(['berry',berryLabel(f.berry)]);
 if(f.ingredient!=='any')z.push(['ingredient',food[f.ingredient-1].name]);
 if(f.target!=='any')z.push(['target',targets()[f.target]]);
 if(f.bfs)z.push(['bfs',t('BFS 已解锁','BFS active')]);
 if(!actual()){
  if(f.min)z.push(['min','PR ≥ '+f.min]);
  if(f.status!=='any')z.push(['status',f.status==='rated'?t('有评分','Rated'):t('无评分','Unrated')]);
  if(f.swap)z.push(['swap',t('有换技对照','Swap tested')]);
 }
 return z;
}
const detailMode=()=>ui.fruit==='max'&&ui.others==='final'?t('按专长形态','Mixed forms'):t('自定形态','Custom forms');
function head(){
 const n=data().length,s=data().filter(p=>p.shiny).length;
 $('h1').textContent=t('宝可梦盒子','Pokémon Box');
 $('#lead').innerHTML=`<span>${n} ${t('只','Pokémon')}</span><i>·</i><span>${new Set(data().map(p=>p.id)).size} ${t('种形态','forms')}</span><i>·</i><span>${glyph('sparkle',14)} ${s} ${t('异色','Shiny')}</span>`;
}

const specIcons={Berries:'berry',Skills:'mainSkill',Ingredients:'ingredient',All:'all3'};
const berryLabel=id=>art.berry[id]+' · '+art.type[id];
const berryPair=id=>`<span class="cx-berry-pair" aria-hidden="true"><img src="img/berry/${id}.webp" alt="" width="27" height="27"><img src="img/type/${id}.webp" alt="" width="23" height="23"></span>`;
function tabsHTML(){
 if(!roster())return `<div class="cx-candy-nav"><button type="button" data-box="tab" data-i="all">${glyph('next',17)} Box</button>${Visual.item('candy',23)}${t('家族糖果','Family Candy')}</div>`;
 const labels=specialty();
 return `<div class="cx-tabs" role="group" aria-label="${t('专长','Specialty')}">${Object.entries(specIcons).map(([key,src])=>{
    const label=labels[key],active=ui.spec===key;
    return btn('spec',key,`<img src="img/specialty/${src}.webp" width="27" height="27" alt=""><span>${label}</span>`,active,'cx-spec',(key==='All'?t('全能专长','All-round specialty'):label+t('专长',' specialty'))+(active?t('，再次点击取消',' · tap again to clear'):''));
 }).join('')}</div>`;
}
function quick(){
 const now=actual(),mode=activeMode(),q=t('对比等级','Compare level');
 const activeLevel=now?'now':ui.level;
 const lv=`<div class="cx-rail cx-level" role="group" aria-label="${q}">${['now','50','60','70'].map(x=>btn('level',x,x==='now'?t('当前','Now'):'Lv. '+x,activeLevel===x)).join('')}${btn('other-level','', ['10','25','30'].includes(activeLevel)?'Lv. '+activeLevel:glyph('dots',16),['10','25','30'].includes(activeLevel),'cx-extra',t('更多等级','Other levels'))}</div>`;
 const form=`<div class="cx-rail cx-form" role="group" aria-label="${t('进化形态','Evolution stage')}">${btn('form','base',t('原形态','Box form'),now||mode==='base') }${btn('form','full',glyph('evol',14)+t('最终进化','Fully Evolved'),!now&&mode==='full')}</div>`;
 const metric=now?`<div class="cx-imported">${t('Box 实际数据','Box stats')}</div>`:select('metric',measures(),ui.metric,t('评分指标','Rating metric'),Visual.item(sym[ui.metric],18));
 const cond=!now&&ui.metric==='total'?`<div class="cx-rail cx-fav">${btn('fav','off',t('普通树果','Regular Berry'),!ui.fav)}${btn('fav','on',glyph('star',16)+t('偏好树果','Favorite Berry'),ui.fav)}</div>`:'';
 const controls=`<div class="cx-comp">${lv}${form}${metric}${cond}</div>`;
 if(Ratings.csvRowCount)return controls;
 return `<fieldset class="cx-await-ratings" disabled aria-describedby="cx-rating-hint">${controls}
   <p id="cx-rating-hint">${t('本机还没有评分。同步私有评分后即可按等级、进化形态和 PR 筛选。','No ratings on this device yet. Sync your private ratings to filter by level, evolution and PR.')}</p></fieldset>`;
}
function controls(tab){
 ui.tab=tab;
 configure();head();
 const tags=tokens();
 const placeholder=roster()?t('搜索','Search'):t('搜索宝可梦家族','Search families');
 const query=`<label class="cx-search">${icon('search',18)}<input id="query" type="search" placeholder="${placeholder}" aria-label="${roster()?t('搜索名称、图鉴号、性格、技能或食材','Search by name, Dex number, nature, skill or ingredient'):placeholder}" autocomplete="off"></label>`;

 const pills=roster()&&tags.length?`<div class="cx-chips">${tags.map(([k,l])=>btn('remove',k,(k==='berry'?berryPair(ui.berry):enc(l))+glyph('close',13),null,'',t('移除','Remove ')+l)).join('')}${btn('clear','',t('清空筛选','Clear filters'))}</div>`:'';
 const shiny=btn('shiny','',glyph('sparkle',17)+`<span>${t('异色','Shiny')}</span><i aria-hidden="true"></i>`,ui.shiny,'cx-shiny',t('仅显示异色宝可梦','Show only Shiny Pokémon'));
 const filters=btn('filter','',glyph('filter',18)+t('筛选','Filter')+(tags.length?'<span>'+tags.length+'</span>':''),null,'cx-filter'+(tags.length?' has-filters':''));
 const menu=btn('menu','',glyph('dots',21),null,'cx-icon',t('更多操作','More actions'));
 tools.innerHTML=`<div class="cx-top">${tabsHTML()}<div class="cx-lookup">${query}${roster()?shiny+filters+menu:''}</div></div>${roster()?quick():''}${pills}`;
 $('#query').value=state.q;
}


const colors=['#d3c9b5','#ffb58a','#83c1fc','#ffcb54','#92d281','#89ddd5','#faad95','#c89eda','#e5bb86','#b0bcff','#ffa2c7','#bdd662','#d1bb9a','#aaa5e3','#96c0f9','#afb1c5','#a7c5ca','#f5b3d4'];
const image=(folder,index,title='')=>`<img src="img/${folder}/${index}.webp" width="22" height="22" alt="" loading="lazy" title="${enc(title)}">`;
const numVal=(x,places=2)=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:places}):'—';
function reading(r){
 const {row,metric}=r.item;
 let title='',value='',artwork='';
 if(['peak','ratio','gain','prgain','alt','strength','level','yield'].includes(ui.sort)){
  title=getSorts()[ui.sort][0];value=numVal(r.score,ui.sort==='prgain'?3:2);
  if(ui.sort==='ratio')value=Number.isFinite(r.score)?numVal(100*r.score,1)+'%':'—';
  if(['gain','prgain','alt'].includes(ui.sort)&&r.score>0)value='+'+value;
  if(ui.sort==='level')value='Lv. '+r.p.level;
 }else if(actual()){
  title=t('Box 强度','Box strength');value=numVal(r.p.stats?.strength);
 }else if(row){
  title=measures()[metric];value=numVal(row.value,metric==='skill'?3:2);
  artwork=metric==='ingA'||metric==='ingB'?image('food',r.p.ingredients[metric==='ingA'?0:1]):Visual.item(sym[metric],16);
 }else{
  title=t('暂无实测','No result');value='—';
 }
 return `<span class="cx-output"><span>${artwork}${title}</span><b>${value}</b></span>`;
}
const subLevels=[10,25,50,70,80];
function talents(r){
 const skills=r.p.subSkills, known=skills.length===5;
 const markup=skills.map((id,i)=>{
  const color=id<=5||id===8?'gold':[6,9,11,12,14].includes(id)?'silver':'blue';
  const name=(known?'Lv. '+subLevels[i]+' · ':'')+art.subSkill[id];
  return `<img class="${color}${known&&subLevels[i]>r.lv?' cx-off':''}" width="23" height="23" src="img/subSkill/${id}.webp" alt="${enc(name)}" title="${enc(name)}" loading="lazy">`;
 }).join('');
 return `<span class="cx-talents" role="group" aria-label="${t('副技能','Sub Skills')}">${markup||'—'}</span>`;
}
function candyInfo(p){
 const rows=BoxStore.live.candy,idx=rows.findIndex(c=>c.family.includes(p.id));
 const quantity=rows[idx]?.count,amount=quantity==null?'—':Number(quantity).toLocaleString('en-US');
 const icon=Visual.item('candy',18);
 const label=t('家族糖果','Family Candy')+' · '+amount;
 return idx<0?`<span class="cx-candy" aria-label="${label}">${icon} —</span>`:
   `<button type="button" class="cx-candy" data-box="family" data-i="${idx}" aria-label="${label}">${icon}${amount}${glyph('next',12)}</button>`;
}
function effectsFor(p){
 const effects=Production.natureEffects(p);
 if(p.mint)return [{kind:'mint',stat:'mint',mark:'=',label:t('已使用薄荷，能力没有加减','Neutralizing Mint · No stat changes')}];
 if(!effects)return [{kind:'unknown',mark:'?',label:t('未记录性格，效果未知','Unknown effects · No nature recorded')}];
 if(!effects.up)return [{kind:'even',mark:'=',label:t('能力没有加减','No stat changes')}];
 const labels={
  speed:t('帮忙速度','speed of help'),mood:t('活力回复量','energy recovery'),
  ingredient:t('食材发现率','ingredient finding'),mainSkill:t('主技能触发率','main skill chance'),
  exp:t('经验获得量','EXP gains')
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
function natureRow(p,i){
 const effects=effectsFor(p),name=tr(p.nature);
 const label=enc([name,...effects.map(e=>e.label)].join(' · '));
 return `<span class="cx-nature"><button type="button" class="cx-effects" data-cx="effects" data-v="${i}" aria-haspopup="dialog" aria-label="${label}" title="${label}"><b>${enc(name)}</b>${effects.map(effectIcon).join('')}</button></span>`;
}
function effectPanel(p){
 const rows=effectsFor(p).map(e=>`<p>${effectIcon(e)}${enc(e.label)}</p>`);
 return headSheet(enc(tr(p.nature)))+`<div class="cx-sheet-body cx-effect-info">${rows.join('')}</div>`;
}
function card(r){
 const {p,id,i,item,dex,berry}=r,{record,row}=item;
 const badge=actual()?`<span class="cx-lv">Lv. ${p.level}</span>`:row?RatingView.donut(row.pr,48):`<span class="cx-unrated">PR —</span>`;
 const skillLv=record?.maxSkillLevel?'MAX':record?.final?row?.skillLevel?('Lv. '+row.skillLevel):'—':('Lv. '+p.skillLevel);
 const helper=enc(monName(id));
 const splash=Visual.full(id,p.shiny,'cx-sprite',false);
 const changed=record&&record.id!==p.id?`<span class="cx-from" title="${enc(names[p.id])}">${image('dex',p.id,names[p.id])}${glyph('arrow',13)}</span>`:'';
 const items=p.ingredients.map((f,i)=>`<span class="${p.ingredients.length===3&&r.lv<[1,30,60][i]?'locked':''}">${image('food',f,food[f-1]?.name)}</span>`).join('');
 const num=`<span class="cx-number">#${dex}${p.shiny?glyph('sparkle',15):''}</span>`;
 const rating=`<span class="cx-ring">${badge}</span>`;
 const fruit=`<span class="cx-card-fruit">${image('berry',berry,art.berry[berry])}</span>`;
 const identity=`<div class="cx-title"><button class="cx-detail" data-box="detail" data-i="${i}" type="button" aria-label="${helper} · Lv. ${r.lv} · ${enc(p.nature)}"><strong>${helper}</strong></button><div class="cx-family">${candyInfo(p)}${actual()?'':`<small>Lv. ${r.lv}</small>`}</div></div>`;
 const mini=`<span class="cx-mini">${image('type',record?.type||p.type,art.type[record?.type||p.type])}${items}<i></i>${Visual.skill(r.skill,17)}<em class="${skillLv==='MAX'?'cx-gold':''}">${skillLv}</em></span>`;
 return `<article class="cx-card" data-i="${i}" data-dex="${dex}" data-spec="${r.spec}" data-rated="${row?'yes':'no'}" style="--shade:${colors[(record?.type||p.type)-1]}">
  <div class="cx-art">${num}${changed}${splash}${rating}${fruit}</div>${identity}${mini}${talents(r)}${natureRow(p,i)}${reading(r)}</article>`;
}
function content(){
 configure();
 const rows=sorted(filterRows()),rated=rows.filter(r=>r.item.row).length;
 const meta=getSorts()[ui.sort],now=actual();
 const short=({dex:t('图鉴号','Dex no.'),name:t('名称','Name'),order:t('原序','Original'),level:t('实际等级','Level'),value:t('产出','Output'),ratio:t('达成率','% peak'),peak:t('巅峰','Peak'),gain:t('偏好增益','Fav. gain'),prgain:t('偏好 ΔPR','Fav. ΔPR'),alt:t('BFS 增益','BFS gain'),strength:t('Box 强度','Strength'),yield:t('食材量','Yield')})[ui.sort]||meta[0];
 let note='';
 if(!now&&activeMode()==='mixed')note=detailMode()+' · '+t('在筛选中调整','Adjust in Filters');
 else if(!now&&ui.level==='60'&&activeMode()==='full')note=t('Lv. 60 的最终进化仅有食材实测。','Only ingredient results are available for fully evolved Lv. 60.');
 else if(!now&&ui.level==='70'&&ui.metric==='auto'&&activeMode()==='full')note=t('食材专长的最终进化实测为 Lv. 50 和 60。','Ingredient specialists were rated at Lv. 50 and 60.');
 else if(!now&&['10','25','30'].includes(ui.level))note=t('此等级仅有原形态的历史记录。','Historical Box form only at this level.');
 else if(!now&&activeMode()==='base')note=t('原形态仅显示匹配的实测。部分个体只测过最终进化。','Some Pokémon were only measured in their final form.');
 else if(!now&&ui.metric==='berry'&&activeMode()==='full')note=t('树果能量只有历史记录，请切到原形态。','Switch to Box form for historical berry strength.');
 else if(now&&Ratings.csvRowCount)note=t('按 Box 实际等级显示。选最终进化将预览 Lv. 50。','Showing actual levels. Fully Evolved opens Lv. 50.');
 const header=`<div class="cx-results"><div class="cx-count" role="status"><b>${rows.length}</b>${t(' 只',' found')}${now?'':`<span> · ${rated} ${t('有评分','rated')}</span>`}${btn('rules','',icon('info',16),null,'cx-info',t('评分与排序说明','How ratings and sorting work'))}</div>
  <div class="cx-opts">${btn('sort','',glyph('sort',16)+`<span>${short} ${(ui.reverse?-1:1)*meta[2]===1?'↑':'↓'}</span>`,null,'cx-sort',t('排序','Sort by')+' · '+meta[0])}
  <div class="cx-layout">${btn('layout','grid',glyph('grid',17),ui.layout==='grid','',t('卡片','Cards'))}${btn('layout','list',glyph('list',17),ui.layout==='list','',t('列表','List'))}</div></div></div>`;
 const section=rows.length?`<div class="cx-grid cx-${ui.layout}">${rows.map(card).join('')}</div>`:`<section class="cx-empty">${Visual.full('54',false,'cx-sprite')}<h2>${t('没有符合条件的宝可梦','No matches')}</h2>${btn('reset','',t('还原全部条件','Reset all'),null,'cx-primary')}</section>`;
 return header+(note?`<p class="cx-note">${note}</p>`:'')+section;
}
const refresh=()=>{if(state.page==='box'){toolbar();render()}};
function heading(s,lead=''){return `<h3>${lead}${s}</h3>`}
const rowsOf=(key,choices,current)=>`<div class="cx-choice">${Object.entries(choices).map(([v,l])=>btn(key,v,l,String(current)===v)).join('')}</div>`;
const headSheet=label=>`<div class="cx-sheet-head"><h2 id="cx-title">${label}</h2>${btn('close','',glyph('close',20),null,'cx-icon',t('关闭','Close'))}</div>`;
const switcher=(id,title,status,detail='')=>btn(id,'',`<span><b>${title}</b>${detail?`<small>${detail}</small>`:''}</span><i></i>`,status,'cx-switch');
const getRows=()=>filterRows(edit).length;
const submitText=()=>{
 const before={fruit:ui.fruit,others:ui.others,sort:ui.sort,reverse:ui.reverse};
 Object.assign(ui,{fruit:edit.fruit,others:edit.others});
 configure();
 const n=getRows();
 Object.assign(ui,before);configure();
 return t('查看 '+n+' 只','Show '+n+' Pokémon');
};
function filterPanel(){

 const berries=`<details class="cx-fold cx-fruit-fold"><summary>${t('树果与属性','Berry & type')}<span>${edit.berry==='any'?'':berryPair(edit.berry)}${glyph('next',17)}</span></summary>
 <div class="cx-fruit-grid">${Object.keys(art.berry).map(id=>btn('berry',id,berryPair(id),id===edit.berry,'cx-fruit',berryLabel(id))).join('')}</div></details>`;
 const allFoods=Object.fromEntries(food.map(f=>[f.id,image('food',f.id,f.name)+'<span>'+enc(f.name)+'</span>']));
 const statusChoices={any:t('不限','All'),rated:t('仅有评分','Rated'),missing:t('仅未评分','Unrated')};
 const group=(name,title,options)=>`<details class="cx-fold"><summary>${title}<span>${edit[name]==='any'?t('不限','Any'):options[edit[name]]}${glyph('next',17)}</span></summary><div class="cx-choices-art">${rowsOf(name,{any:t('不限','Any'),...options},edit[name])}</div></details>`;
 const more=!actual()?`<details class="cx-fold" id="cx-fine"><summary>${t('按专长设置形态','Forms by specialty')}<span>${glyph('next',17)}</span></summary>
  ${heading(t('树果专长','Berries'))}${rowsOf('fruit',{evolved:t('最终 · MAX','Final · MAX'),max:t('原形态 · MAX','Base · MAX'),box:t('原技能等级','Box skill')},edit.fruit)}
  <p>${t('树果 MAX 实测为 Lv. 50 和 70 的总能量。','Berry MAX covers total strength at Lv. 50 and 70.')}</p>
  ${heading(t('技能和食材专长','Skills and Ingredients'))}${rowsOf('others',{final:t('最终进化','Fully Evolved'),box:t('原形态历史评分','Box history')},edit.others)}
  <p>${t('技能专长使用满级主技能，食材专长保留自然等级。','Skills use MAX. Ingredients use natural skill levels.')}</p></details>`:'';
 return headSheet(t('筛选','Filters'))+`<div class="cx-sheet-body">
  ${berries}
  ${actual()?'':`${heading(t('最低 PR','Minimum PR'))}${rowsOf('min',{0:t('不限','Any'),80:'80+',90:'90+',95:'95+',98:'98+'},edit.min)}
  ${heading(t('评分记录','Rating status'))}${rowsOf('status',statusChoices,edit.status)}`}
  <div class="cx-switches">${switcher('bfs',t('已解锁树果数量 S','Berry Finding S active'),edit.bfs,t('按所选等级判断','At the selected level'))}
  ${actual()?'':switcher('swap',t('有换技对照','Skill swap tested'),edit.swap,t('需有相同条件下的两份实测','Requires two matching measurements'))}</div>
  ${group('ingredient',t('携带食材','Ingredient slots'),allFoods)}
  <details class="cx-fold"><summary>${t('主要培养目标','Primary target')}<span>${targets()[edit.target]}${glyph('next',17)}</span></summary>${rowsOf('target',targets(),edit.target)}<p>${t('按个体的推荐主指标筛选，保留上方选定的对比指标。','Filter by a helper’s recommended target without switching metrics.')}</p></details>
  ${more}</div><div class="cx-sheet-foot">${btn('filter-reset','',t('重置','Reset'),null,'cx-neutral') }${btn('apply','',submitText(),null,'cx-primary')}</div>`;
}
function sortPanel(){
 const all=getSorts(),keys=sortKeys(),current=all[ui.sort];
 const group=(title,list)=>list.some(k=>keys.includes(k))?heading(title)+list.filter(k=>keys.includes(k)).map(k=>{
  const [name,hint,dir]=all[k];
  return btn('order',k,`<span><b>${name} ${dir*(ui.sort===k&&ui.reverse?-1:1)>0?'↑':'↓'}</b><small>${hint}</small></span>${ui.sort===k?icon('check',19):''}`,ui.sort===k,'cx-order')
 }).join(''):'';
 const tip=ui.metric==='auto'&&!actual()?t('按专长时，能量、次数和食材数量单位不同。选单一指标后可按产出排序。','By specialty mixes units. Select one metric to sort by output.'):'';
 return headSheet(t('排序','Sort by'))+`<div class="cx-sheet-body"><div class="cx-direction"><b>${current[0]}</b><div class="cx-rail">${[1,-1].map(dir=>btn('dir',dir,glyph(dir===1?'up':'down',15)+(dir===1?t('升序','Asc'):t('降序','Desc')),current[2]*(ui.reverse?-1:1)===dir)).join('')}</div></div>
 ${group(t('常用','Quick picks'),['pr','dex','level','order','name'])}
 ${group(t('评分表现','Rating results'),['value','ratio','peak','gain','prgain','alt'])}
 ${tip?`<p>${tip}</p>`:''}
 ${group(t('Box 实际产出','Imported Box output'),['strength','yield'])}
 <p>${t('缺失值始终放最后。相同结果保持 Box 原序。','Missing values go last. Ties keep the original Box order.')}</p></div>`;
}
function explain(){
 const pairs=lang==='zh'?[
 ['专长和异色','每次选择一个专长，再次点按取消。全能（All）是一个独立专长。未选择时显示所有专长。异色开关可与任一专长叠加。'],
 ['形态和等级','最终进化只使用对应的实测。未选进化路线的个体保留原形态，未测项目显示 —。切换形态不会修改你的 Box。'],
 ['按专长','树果看总能量，技能看预计触发次数。食材的前两槽相同看 A，不同看 B。全能或槽位不完整的个体需要手选指标。'],
 ['有实测的等级','树果和技能专长看 Lv. 50、70，主技能 MAX。食材专长看 Lv. 50、60，保留自然主技能等级。其他等级可查旧记录。'],
 ['PR 与产出','PR 看同种族百分位。PR 95 不等于巅峰产出的 95%。切到总能量可看偏好树果和普通树果的差值。'],
 ['搜索与排序','输入 #0025 查全国图鉴号，也可搜进化前后名称。缺失值置底，同分保留原序。']]:
 [['Specialty and Shiny','Select one specialty or tap it again to clear. All is the all-round specialty. With no selection, every specialty is included. Shiny works with every specialty.'],
 ['Form and level','Only saved measurements are shown. Unresolved routes keep their Box form. A dash means unmeasured. Previewing an evolution never edits your Box.'],
 ['By specialty','Berries use strength. Skills use triggers. Identical first two ingredient slots use A, different slots use B. Choose a metric manually for all-rounders or incomplete slots.'],
 ['Measured levels','Berries and Skills use MAX at Lv. 50 and 70. Ingredients use natural skill levels at Lv. 50 and 60. Other levels can have historical data.'],
 ['PR and output','PR measures percentile within a species. PR 95 is different from 95% of peak. Total strength supports the comparison of favorite and regular berries.'],
 ['Search and sort','Search either form by name or use #0025 for the National Dex. Missing values go last and ties keep the original order.']];
 return headSheet(t('评分与排序','Ratings and sorting'))+`<div class="cx-sheet-body cx-rules">${pairs.map(([title,body])=>heading(title)+`<p>${body}</p>`).join('')}</div>`;
}
function open(which,p){
 kind=which;edit={...ui};
 const first=kind==='effects'?effectPanel(p):kind==='filter'?filterPanel():kind==='sort'?sortPanel():kind==='rules'?explain():
 kind==='other-level'?headSheet(t('历史实测等级','Historical levels'))+`<div class="cx-sheet-body">${rowsOf('oldlevel',{10:'Lv. 10',25:'Lv. 25',30:'Lv. 30'},ui.level)}<p>${t('这些等级仅有原形态历史记录。','These levels only have results for the Box form.')}</p></div>`:
 headSheet(t('Box 操作','Box actions'))+`<div class="cx-sheet-body cx-menu"><button type="button" data-box="tab" data-i="candy">${Visual.item("candy",22)}${t("家族糖果","Family Candy")}</button><button type="button" data-box="add">${icon('plus',20)}${t('添加宝可梦','Add Pokémon')}</button><button type="button" data-box="io">${icon('upload',20)}${t('导入或导出','Import or export')}</button>${Ratings.csvRowCount?btn('csv','',icon('download',20)+t('导出全部实测评分 CSV','Export all ratings as CSV')):''}${btn('rules','',icon('info',20)+t('评分与排序说明','Ratings and sorting'))}${btn('reset','',glyph('reset',20)+t('还原默认视图','Reset view'))}</div>`;
 sheet.innerHTML=first;
 if(!sheet.open)sheet.showModal();
 sheet.scrollTop=0;
}


const setForm=v=>{
 if(actual()){ui.sort='pr';ui.reverse=false}
 if(actual()||['10','25','30'].includes(ui.level))ui.level='50';
 ui.fruit=v==='base'?'max':'evolved';ui.others=v==='base'?'box':'final';
};
function patchFilter(k,v){
 if(['swap','bfs'].includes(k))edit[k]=!edit[k];
 else edit[k]=k==='min'?Number(v):v;
 if(k==='status'&&v==='missing'){edit.min=0;edit.swap=false}
 if((k==='min'&&edit.min||k==='swap'&&edit.swap)&&edit.status==='missing')edit.status='rated';
 if(k==='filter-reset')Object.assign(edit,resetFilters());
 const body=sheet.querySelector('.cx-sheet-body'),scroll=body.scrollTop;
 const flags=[...sheet.querySelectorAll('details')].map(x=>x.open);
 sheet.innerHTML=filterPanel();
 sheet.querySelectorAll('details').forEach((d,i)=>{d.open=flags[i]});
 sheet.querySelector('.cx-sheet-body').scrollTop=scroll;
 sheet.querySelector(`[data-cx="${k}"][data-v="${v}"]`)?.focus({preventScroll:true});
}
sheet.addEventListener('click',e=>{
 if(e.target===sheet){
  const b=sheet.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)sheet.close();
 }
});
document.addEventListener('click',e=>{
 if(sheet.open&&e.target.closest('#cx-sheet [data-box]'))sheet.close();
},true);
document.addEventListener('change',e=>{
 if(e.target.id!=='cx-metric')return;
 ui.metric=e.target.value;
 if(ui.metric!=='total')ui.fav=false;
 if(ui.metric!=='total'&&ui.metric!=='auto')ui.swap=false;

 refresh();
});
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-cx]');if(!b)return;
 const k=b.dataset.cx,v=b.dataset.v;
 switch(k){
  case 'effects':return open(k,data()[Number(v)]);
  case 'rules':case 'menu':case 'other-level':case 'sort':case 'filter':return open(k);
  case 'csv':{
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob(['\uFEFF'+Ratings.csv()],{type:'text/csv;charset=utf-8'}));a.download='My-Sleep-Dex-PR.csv';a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),4000);return;
  }
  case 'close':sheet.close();return;
  case 'spec':ui.spec=ui.spec===v?'any':v; break;
  case 'shiny':ui.shiny=!ui.shiny;break;
  case 'berry':return patchFilter('berry',edit.berry===v?'any':v);
  case 'form':if(actual()&&v==='base')return;setForm(v);break;
  case 'level':
    if(v==='now'){ui.sort='level';ui.reverse=false}
    else if(actual()){ui.sort='pr';ui.reverse=false}
    ui.level=v;break;
  case 'oldlevel':sheet.close();ui.level=v;ui.fruit='box';ui.others='box';break;
  case 'fav':ui.fav=v==='on';break;
  case 'order':
   if(ui.sort!==v)ui.reverse=false;
   ui.sort=v;autoLevelSort=false;sheet.close();break;
  case 'dir':ui.reverse=getSorts()[ui.sort][2]!==Number(v);sheet.close();break;
  case 'layout':ui.layout=v;Ratings.setLayout(v==='list'?'compact':'cards');break;
  case 'apply':Object.assign(ui,edit);sheet.close();break;
  case 'clear':Object.assign(ui,resetFilters());break;
  case 'remove':ui[v]=resetFilters()[v];break;
  case 'reset':
   if(sheet.open)sheet.close();
   Object.assign(ui,resetFilters(),{tab:'all',spec:'any',shiny:false,level:'50',fruit:'evolved',others:'final',metric:'auto',fav:false,sort:'pr',reverse:false});
   state.q='';Box.reset();break;
  default:if(sheet.open&&kind==='filter')patchFilter(k,v);return;
 }
 refresh();
 if(k==='shiny'||k==='spec')tools.querySelector(`[data-cx="${k}"][data-v="${v}"]`)?.focus({preventScroll:true});
});
function reset(){
 Object.assign(ui,resetFilters(),{tab:'all',spec:'any',shiny:false});
}
// Do not retain projections when a new archive is loaded or the user disconnects.
function invalidate(){
 cache=sourceStamp=undefined;
 if(sheet.open)sheet.close();
 sheet.replaceChildren();
 if(ui.level!=='now'&&ui.sort==='level'&&autoLevelSort){ui.sort='pr';ui.reverse=false}
 autoLevelSort=false;
}
window.addEventListener('hashchange',()=>{if(sheet.open)sheet.close()});
return Object.freeze({toolbar:controls,view:content,reset,invalidate});
})();
