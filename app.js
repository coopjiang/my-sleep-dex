'use strict';
const {members,islands,plan}=window.BOOK, dex=window.DEX, food=window.YIELDS;
const $=s=>document.querySelector(s), result=$('#result'),tools=$('#tools'),dialog=$('dialog');
const names=Object.fromEntries(dex), byName=Object.fromEntries(dex.map(([k,n])=>[n,k]));
const fmt=n=>n.toLocaleString('en-US'), qty=n=>n.toFixed(2), num=i=>String(i).padStart(2,'0');
const stages=['Current','Final Evolution','Lv. 30','Lv. 50','Lv. 60'];
const modes=['Fixed','Curries/Stews','Salads','Desserts/Drinks'];
const ranks=[20,19,18,17,19,8,10,9,1];
const icons={
box:'M3 7h18l-2-4H5L3 7zm1 0v12a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V7M9 11h6',
plus:'M12 5v14M5 12h14',upload:'M3 16v4h18v-4M12 16V3m-5 5 5-5 5 5',
ingredients:'M12 21v-7m0 1Q2 15 3 5q9-1 9 10Zm0-4Q12 2 21 3q1 9-9 10',
teams:'M3 19l6-2 6 2 6-2V5l-6 2-6-2-6 2zM9 5v12m6-10v12',
training:'M5 4h14v17l-7-5-7 5zM9 8h6m-6 4h3',
dex:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m0 0h6m6 0h6m-12 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
info:'M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0M12 11v5m0-9v.4',
search:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0m12 5 6 6',
close:'m6 6 12 12M6 18 18 6',star:'m12 3 2.85 5.76 6.37.93-4.61 4.49 1.09 6.34L12 17.53l-5.7 2.99 1.09-6.34-4.61-4.49 6.37-.93z',
clock:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m9-5v5l4 2',
sort:'m8 10 4-4 4 4m-8 4 4 4 4-4',up:'m7 14 5-5 5 5',down:'m7 10 5 5 5-5',cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18',
check:'M4 12l5 5L20 6',download:'M3 16v4h18v-4M12 3v12m-5-5 5 5 5-5'
};
const icon=(key,size=19)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`;
const pic=(id,cl='',label='')=>`<img class="mon ${cl}" width="52" height="52" src="img/dex/${id}.webp" alt="${label}" decoding="async">`;
const ing=(id,cl='')=>`<img width="40" height="40" class="item ${cl}" src="img/food/${id}.webp" alt="" title="${food[id-1].name}">`;
const tabs={box:['Box','Pokémon Box','Browse your Pokémon, their skills and daily production.'],ingredients:['Ingredients','Ingredient Leaders','Compare the top Pokémon for each ingredient by daily yield.'],teams:['Teams','Island Teams','Nine islands, with fixed teams and three cooking options.'],training:['Training','Training Plan','Keep track of your next evolutions and level targets.'],dex:['Pokédex','Pokédex','Browse all 260 entries and preview Shiny forms.']};
const key='sleep.fieldbook.v1';let memory={stars:[],checks:[]},local=true;
try{const m=JSON.parse(localStorage.getItem(key));if(Array.isArray(m?.stars)&&Array.isArray(m?.checks))memory=m}catch{local=false}
const save=()=>{try{localStorage.setItem(key,JSON.stringify(memory))}catch{local=false}};
const state={page:'ingredients',q:'',stage:3,fav:false,sort:'id',order:1,island:0,mode:0,shift:0,track:0,dexFavorites:false};
const search=(placeholder)=>`<label class="search">${icon('search',20)}<input id="query" type="search" autocomplete="off" spellcheck="false" placeholder="${placeholder}" aria-label="${placeholder}"></label>`;
const seg=(arr,active,action,offset=0)=>`<div class="seg" role="group" aria-label="${action}">${arr.map((label,j)=>`<button data-action="${action}" data-id="${j+offset}" aria-pressed="${j+offset===active}">${label}</button>`).join('')}</div>`;
const blank=label=>`<section class="empty">${pic(54)}<h2>${label}</h2><button class="btn" data-action="reset">Show all</button></section>`;
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’.]/g,'');
const matches=s=>normalize(s).includes(normalize(state.q.trim()));
function page(){
 let name=location.hash.slice(1).split('/')[0];if(!Object.hasOwn(tabs,name))name='box';
 state.page=name;state.q='';if(dialog.open)dialog.close();
 const [label,title,sub]=tabs[name];
 $('nav').innerHTML=Object.entries(tabs).map(([k,v])=>`<a href="#${k}" ${name===k?'aria-current="page"':''}>${icon(k)}${v[0]}</a>`).join('');
 $('#switcher').innerHTML=langButton();$('.about').innerHTML=icon('cal',18)+'<span>Dec 21, 2026</span>'+icon('info',17);
 document.title='My Sleep Dex · '+label;$('h1').textContent=title;$('#lead').textContent=sub;
 document.body.dataset.page=name;toolbar();render();window.scrollTo(0,0)
}
function toolbar(){
 if(state.page==='ingredients')tools.innerHTML=`<div class="preview"><span>Compare with</span>${seg(stages.slice(1),state.stage,'stage',1)}</div>${search('Search ingredient or Pokémon')}<button class="btn starred" data-action="favorites" aria-pressed="${state.fav}">${icon('star')} Saved</button><label class="msort"><select id="msort" aria-label="Sort">${[['id1','By ingredient'],['now-1','Current yield'],['preview-1','Preview yield'],['diff-1','Largest gain'],['diff1','Largest drop']].map(([v,t])=>`<option value="${v}" ${state.sort+state.order===v?'selected':''}>${t}</option>`).join('')}</select>${icon('down',16)}</label>`;
 if(state.page==='teams')tools.innerHTML=`<label class="island"><span>Island</span><select id="island" aria-label="Island">${islands.map((i,k)=>`<option value="${k}" ${state.island===k?'selected':''}>${i.name}</option>`).join('')}</select>${icon('down')}</label>${seg(modes,state.mode,'mode')}`;
 if(state.page==='dex')tools.innerHTML=Visual.dexToggle()+search('Search Pokémon')+
   `<button type="button" class="star dex-favorites" data-action="dex-favorites" aria-pressed="${state.dexFavorites}" aria-label="Show only favorite Pokémon" title="Show only favorite Pokémon">${icon('star',20)}</button>`;
 if(state.page==='training')tools.innerHTML=seg(['Ingredients','Fixed teams','Cooking teams'],state.track,'track')+`<span class="quiet">${local?'Progress saved on this device':'Progress kept for this session'}</span>`;
 Box.toolbar();
 if($('#query'))$('#query').value=state.q;
}
const monName=id=>names[id].replace(' Variety','');
const star=(token,label)=>`<button class="star" data-action="star" data-id="${token}" aria-pressed="${memory.stars.includes(token)}" aria-label="Save ${label}" title="Save ${label}">${icon('star',20)}</button>`;
const delta=n=>Number(n.toFixed(2)),diff=(f)=>delta(f.rows[state.stage][2]-f.rows[0][2]);
const signed=n=>n?(n>0?'+':'−')+qty(Math.abs(n)):'—';
const tint=n=>n>0?'positive':n<0?'negative':'same';
const producer=([id,lv,val],peak)=>`<div class="producer">${pic(id)}<div><b>${monName(id)}</b><small>Lv. ${lv}</small></div><strong>${qty(val)}</strong>${Visual.meter(val,peak)}</div>`;
const header=(k,t)=>`<button data-action="sort" data-id="${k}" title="Sort by ${t}" class="th">${t}${icon(state.sort===k?(state.order===1?'up':'down'):'sort',17)}</button>`;
function foodTable(){
 if(Box.isRanking())return Box.ranking();
 const st=state.stage,peak=Math.max(...food.flatMap(f=>[f.rows[0][2],f.rows[st][2]]));
 let rows=food.filter(f=>(!state.fav||memory.stars.includes('f'+f.id))&&matches(f.name+' '+f.rows.map(r=>names[r[0]]).join(' ')));
 const val=f=>({id:f.id,now:f.rows[0][2],preview:f.rows[st][2],diff:diff(f)})[state.sort];
 rows.sort((a,b)=>(val(a)-val(b))*state.order||a.id-b.id);
 if(!rows.length)return blank(state.fav&&!state.q?'Star ingredients to save them here.':'No matching ingredients');
 return `<article class="panel list"><div class="columns listhead">${header('id','Ingredient')}${header('now','Current')}${header('preview',st===1?'Final Evolution':stages[st]+' preview')}${header('diff','Change')}<span></span></div>${rows.map(f=>{
 const d=diff(f);
 return `<div class="listrow"><button class="columns row" data-action="food" data-id="${f.id}" aria-label="${f.name}, current ${f.rows[0][2]}, preview ${f.rows[st][2]}, see all stages"><div class="iname">${ing(f.id)}<b>${f.name}</b></div><div class="leftval"><small class="mobile">Current</small>${producer(f.rows[0],peak)}</div><div class="rightval"><small class="mobile">${stages[st]}</small>${producer(f.rows[st],peak)}</div><div class="diff ${tint(d)}">${signed(d)}</div></button>${star('f'+f.id,f.name)}</div>`}).join('')}</article>
 <div class="after"><span>${rows.length} of 20 ingredients. Select a row to see all five stages.</span><button class="textBtn" data-action="csv">${icon('download',17)} Export CSV</button></div>`
}
const tips={
1:'Look for the Farfetch’d with Large Leek in both of its first slots. The Lv. 60 leader changes to Quaquaval.',
5:'Your Lv. 19 Crocalor has Fancy Apple in both early slots. Evolving and reaching Lv. 30 accounts for most of the gain. Lv. 50 adds only 2.99 more per day.',
6:'The projected Dragonite has Fiery Herb in both early slots and Greengrass Corn in the third. Check the evolution requirement before budgeting Candy.',
7:'The same Charizard unlocks Ingredient Finder S at Lv. 50. Fiery Herb enters the pool at Lv. 60, reducing Bean Sausage output.',
8:'Your Lv. 56 Blastoise has Moomoo Milk in both early slots. At Lv. 60 it also finds 52.95 Soothing Cacao per day, while Moomoo Milk drops by 38.86.',
10:'The Holiday Spheal estimate includes a temporary Ice-type ingredient bonus.',
13:'The Lv. 60 Blastoise has two Moomoo Milk slots. Your existing Lv. 30 Clodsire already produces more Soothing Cacao than this preview.',
16:'The Lv. 30 preview uses a different Bewear than the current Lv. 31 leader. Look for two Greengrass Corn slots followed by Fancy Egg.',
17:'Grubbin has Rousing Coffee, Tasty Mushroom and Honey. The projected Clodsire has Soothing Cacao followed by two Rousing Coffee slots.',
20:'Your Lv. 33 Cottonee has three Snackable Nuts slots and both Ingredient Finder M and S. Evolution alone adds 39.02 per day.'};
function show(title,body,art=''){
 $('#modal').innerHTML=`<div class="modalhead">${art}<h2 id="dialogTitle">${title}</h2>${langButton()}<button class="close" aria-label="Close" data-action="close">${icon('close',22)}</button></div>${body}`;
 localize();if(!dialog.open)dialog.showModal();dialog.scrollTop=0;$('.close').focus({preventScroll:true});
}
function foodDetail(id){
 let f=food[id-1],max=Math.max(...f.rows.map(r=>r[2]));
 show(f.name,`<p>Top daily yield at each preview stage</p>${f.rows.map(([key,lv,n],i)=>`<div class="step"><span>${stages[i]}</span>${pic(key)}<div><b>${monName(key)}</b><small>Lv. ${lv}</small><i style="--w:${100*n/max}%"></i></div><strong>${qty(n)}</strong></div>`).join('')}
 ${tips[id]?`<p class="note">${tips[id]}</p>`:''}
 <p class="muted">Final Evolution keeps the recorded level. Level previews apply Final Evolution and a minimum level. The winner can change at each stage.</p>
 <a class="textBtn" href="https://pks.raenonx.cc/en/ingredient/info/${id}" target="_blank" rel="noopener noreferrer">Ingredient Info on RaenonX</a>`,ing(id))
}

const memberPic=id=>pic(byName[members[id].name]);
const label=id=>'#'+num(id);
const uses=id=>islands.flatMap((is,j)=>is.modes.flatMap((m,k)=>m.shifts.some(s=>s.ids.includes(Number(id)))?[[j,k]]:[]));
function team(){return IslandView.team()}
function memberDetail(id){
 let p=members[id],records=uses(id);
 show(p.name+' '+label(id),`${Visual.stage(byName[p.name],false,false)}<p>Recorded Lv. ${p.level} · ${p.nature} · Preview Lv. ${Math.max(p.level,50)}</p>
 <div class="slots">${p.ingredients.map(k=>`<span>${ing(k)}${food[k-1].name}</span>`).join('')}</div>
 ${p.note?'<p class="note">'+p.note+'</p>':''}<p class="muted">Names show the projected evolution. The reference number identifies a saved build.</p>
 <h3>Island teams</h3>${usageLinks(records)}`)
}
const usageLinks=records=>IslandView.usageLinks(records);
const related=(id)=>({refs:Object.keys(members).filter(k=>members[k].name===names[id]),wins:food.filter(f=>f.rows.some(r=>r[0]===id))});
function gallery(){
 const shown=dex.filter(([id,n])=>(!state.dexFavorites||memory.stars.includes('p'+id))&&
   matches(n+' '+id+' '+Visual.dexNumber(id)+' '+BOX_ART.type[Production.defaults(id).type]));
 if(!shown.length)return blank(state.dexFavorites&&!state.q?'Star Pokémon to save them here.':'No matching Pokémon');
 return `<div class="gallery">${shown.map(([id,n])=>Visual.tile(id,n)).join('')}</div>`;
}
function pokeDetail(id,shiny=state.page==='dex'&&Visual.shiny){
 let {refs,wins}=related(id);
 show(names[id],`${Visual.stage(id,shiny)}${Visual.profile(id)}${Box.related(id)}${refs.length?'<h3>Team builds</h3>':''}${refs.map(k=>`<button class="jump" data-action="member" data-id="${k}">${memberPic(k)}${label(k)} · Lv. ${members[k].level} · ${members[k].nature}<span>${uses(k).length} teams</span></button>`).join('')}
 ${wins.length?'<h3>Ingredient leads</h3>':''}${wins.map(f=>`<button class="jump" data-action="food" data-id="${f.id}">${ing(f.id)}<span>${f.name}<small>${f.rows.map((r,i)=>r[0]===id?stages[i]:'').filter(Boolean).join(', ')}</small></span></button>`).join('')}
 <div class="saveLine">${star('p'+id,names[id])} Save to Pokédex favorites</div>`)
}
const grow=[
 {title:'Cottonee · Evolve at Lv. 33',pics:['546','547'],text:'Check the triple Snackable Nuts build. Whimsicott brings 78.97 a day at the same level, up from 39.95. Recheck demand before spending more Candy.',food:20},
 {title:'Crocalor · Aim for Lv. 30',pics:['910','911'],text:'Choose the Fancy Apple, Fancy Apple, Bean Sausage build. At Lv. 30 with Final Evolution, the estimate rises from 33.38 to 83.47 a day.',food:5},
 {title:'Charizard · Lv. 47 to 50',pics:['6'],text:'Ingredient Finder S takes Bean Sausage from 81.51 to 95.75 per day. Pause before Lv. 60 if this is your main supplier.',food:7},
 {title:'Blastoise · Review before Lv. 60',pics:['9'],text:'The third slot adds Soothing Cacao. Keep the Lv. 56 build for Moomoo Milk if you need more than 74 per day.',food:8},
 {title:'Rousing Coffee · Compare two builds',pics:['736','980'],text:'Check whether you can evolve Grubbin. For a longer investment, look for Clodsire with Soothing Cacao followed by two Rousing Coffee slots.',food:17}];
const fixedPlan=[
 {ids:[19,18],title:'Latios and Latias',text:'Keep both Noivern. Add the Sassy Latios and the Careful Latias for Greengrass Isle, Amber Canyon and Greengrass Isle EX. Both are recorded at Lv. 28.'},
 {ids:[9],title:'Torterra',text:'Train the Lv. 30 Adamant build with Helping Bonus for Taupe Hollow and Snowdrop Tundra.'},
 {ids:[26,29,27],title:'Lapis Lakeside',text:'Build around Mewtwo, the second Sceptile and the Gardevoir with Skill Level Up first. Keep your Lv. 62 Sceptile and Lv. 54 Espeon.'},
 {ids:[14,15,10],title:'Cyan Beach',text:'For a stay at Cyan Beach, prioritize both Feraligatr builds and Golduck. All three appear on the regular and EX teams.'}];
function training(){
 if(state.track===3)return Box.growth();
 const records=[grow,fixedPlan,plan][state.track];
 const tok=i=>state.track+'-'+i,checked=i=>memory.checks.includes(tok(i));
 return Box.archive()+`<section class="panel training"><div class="planHeader"><h2>${['Ingredient priorities','Fixed team priorities','13-week cooking plan'][state.track]}</h2><span>${records.filter((r,i)=>checked(i)).length} / ${records.length} done</span></div>
 ${Visual.progress(records,checked)}${records.map((r,i)=>`<div class="task ${checked(i)?'done':''}"><button role="checkbox" aria-label="Complete ${r.title}" aria-checked="${checked(i)}" class="check" data-action="check" data-id="${tok(i)}">${icon('check')}</button>
 <div class="taskBody"><h3>${r.title}</h3><p>${r.text}</p>${r.food?`<button data-action="food" data-id="${r.food}" class="textBtn">${ing(r.food)} View yields</button>`:''}</div><div class="taskPics">${r.ids?r.ids.map(k=>`<button data-action="member" data-id="${k}" aria-label="${members[k].name} ${label(k)}">${Visual.full(byName[members[k].name],false,'task-mon')}<small>${label(k)}</small></button>`).join(''):r.pics.map(k=>`<button data-action="pokemon" data-id="${k}" aria-label="${names[k]}">${Visual.full(k,false,'task-mon')}</button>`).join('')}</div></div>`).join('')}</section>`;
}
function about(){
 show('About this snapshot',`${Box.credits()}<p>Saved on December 21, 2026. All data and artwork live in this fieldbook. Your live Pokébox is not connected.</p>
 <h3>Ingredient Leaders</h3><p>Daily estimates use the recorded Greengrass Isle EX setup with Good Camp Ticket and Event Bonus. Ice types had a temporary advantage. Each preview selects a winner independently. An evolution may require a higher level in game.</p>
 <h3>Teams</h3><p>36 saved builds across 9 islands. Fully Upgraded results assume investment in skills. They are search results, not guaranteed weekly scores. No Good Camp Ticket or Event Bonus was active.</p>
 <h3>Storage</h3><p>Stars and training progress stay in this browser. Saving another copy or switching devices starts a separate list.</p>
 <h3>Full-body illustrations</h3><p><a href="https://github.com/nerolis-lab/nerolis-lab" target="_blank" rel="noreferrer">Neroli’s Lab</a> · <a href="https://www.serebii.net/pokemonsleep/" target="_blank" rel="noreferrer">Serebii</a> · <a href="https://github.com/PokeAPI/sprites" target="_blank" rel="noreferrer">PokéAPI</a> · <a href="img/nerolis-NOTICE.md">Artwork credits</a></p><p>Selected Shiny previews use Pokémon HOME or Pokémon GO art. These images do not indicate availability in Pokémon Sleep.</p>
 <h3>Sources</h3><p>Personal simulations from <a href="https://pks.raenonx.cc/en/team/box/stats" target="_blank" rel="noreferrer">RaenonX Pokébox Stats</a> and <a href="https://pks.raenonx.cc/en/team/maker" target="_blank" rel="noreferrer">Team Maker</a>. Pokémon and ingredient icons from the <a href="https://pks.raenonx.cc/en/pokedex" target="_blank" rel="noreferrer">RaenonX Pokédex</a> and <a href="https://pks.raenonx.cc/en/ingredient/info" target="_blank" rel="noreferrer">Ingredient Info</a>.</p><p class="muted">Unofficial personal archive. Pokémon © Nintendo, Creatures, GAME FREAK and The Pokémon Company. Nunito is distributed under the SIL Open Font License.</p>`)
}
function csv(){
 const rows=[['Ingredient','Preview','Pokémon','Level','Per day'],...food.flatMap(f=>f.rows.map(([id,l,v],i)=>[f.name,stages[i],names[id],l,qty(v)]))];
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='Ingredient-leaders-2026-12-21.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
function render(){result.innerHTML=({box:Box.view,ingredients:foodTable,teams:team,dex:gallery,training})[state.page]();localize()}
function toggle(arr,x){let i=arr.indexOf(x);if(i<0)arr.push(x);else arr.splice(i,1);save()}
function pressStar(button,active){
 button.setAttribute('aria-pressed',String(active));
 if(window.matchMedia('(prefers-reduced-motion: no-preference)').matches){
   button.querySelector('svg').animate(
     [{transform:'scale(.8)'},{transform:active?'scale(1.23) rotate(10deg)':'scale(1.07)'},{transform:'none'}],
     {duration:235,easing:'ease-out'});
 }
}
document.addEventListener('click',e=>{
 if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)dialog.close();return}
 let b=e.target.closest('button[data-action]');if(!b)return;let {action:a,id}=b.dataset;
 switch(a){
 case 'lang':return switchLang();case 'food':return foodDetail(+id);case 'member':return memberDetail(+id);case 'pokemon':return pokeDetail(id,b.hasAttribute('data-shiny')?b.dataset.shiny==='true':undefined);
 case 'team':dialog.close();[state.island,state.mode]=id.split('-').map(Number);state.shift=0;if(state.page==='teams')page();else location.hash='teams';return;
 case 'close':return dialog.close();case 'about':return about();case 'csv':return csv();
 case 'dex-favorites':state.dexFavorites=!state.dexFavorites;pressStar(b,state.dexFavorites);render();return;
 case 'star':
   toggle(memory.stars,id);pressStar(b,memory.stars.includes(id));
   if(dialog.open||(state.page==='dex'?state.dexFavorites:state.fav))render();
   return;
 case 'sort':state.order=state.sort===id?-state.order:id==='id'?1:-1;state.sort=id;break;
 case 'favorites':state.fav=!state.fav;break;
 case 'reset':
   state.q='';
   if(state.page==='dex')state.dexFavorites=false;
   else{Box.reset();state.fav=false}
   break;
 case 'check':toggle(memory.checks,id);break;
 case 'mode':state.shift=0;state.mode=+id;break;
 case 'shift':case 'stage':case 'track':state[a]=+id;break;
 default:return}
 toolbar();render();if(e.detail===0)document.querySelector(`button[data-action="${a}"]${id?'[data-id="'+id+'"]':''}`)?.focus({preventScroll:true})
});
tools.addEventListener('input',e=>{if(e.target.id==='query'){state.q=e.target.value;
 const bag=$('#bag-form');
 if(bag){for(const field of bag.querySelectorAll('label'))field.hidden=!matches(field.querySelector('b').textContent)}
 else render()}});
tools.addEventListener('change',e=>{if(e.target.id==='msort'){let parts=e.target.value.match(/^([a-z]+)(-?1)$/);state.sort=parts[1];state.order=+parts[2];render()}if(e.target.id==='island'){state.island=+e.target.value;state.shift=0;render()}});
window.addEventListener('hashchange',page);page();

