'use strict';
const dex=window.DEX, food=window.YIELDS;
const $=s=>document.querySelector(s), result=$('#result'),tools=$('#tools'),dialog=$('dialog');
const names=Object.fromEntries(dex), byName=Object.fromEntries(dex.map(([k,n])=>[n,k]));
// Public labels are available before pairing. Keep IDs and saved names unchanged.
if(window.BoxNames){
 for(const [id,name] of dex){
   const localized=BoxNames.mon(id);
   if(localized)uiText[name]=uiText[name.replace(' Variety','')]=localized;
 }
 for(const nature of window.BoxStore?.natures||[])uiText[nature]=BoxNames.nature(nature);
 for(const [id,name] of Object.entries(BOX_ART.subSkill))uiText[name]=BoxNames.sub(id);
}
const fmt=n=>n.toLocaleString('en-US'), qty=n=>n.toFixed(2), num=i=>String(i).padStart(2,'0');
const stages=['Current','Final Evolution','Lv. 30','Lv. 50','Lv. 60'];
const modes=['Fixed','Curries/Stews','Salads','Desserts/Drinks'];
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
link:'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.8M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.8-1.8',
sort:'m8 10 4-4 4 4m-8 4 4 4 4-4',up:'m7 14 5-5 5 5',down:'m7 10 5 5 5-5',cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18',
check:'M4 12l5 5L20 6',download:'M3 16v4h18v-4M12 3v12m-5-5 5 5 5-5'
};
const icon=(key,size=19)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`;
const pic=(id,cl='',label='')=>`<img class="mon ${cl}" width="52" height="52" src="img/dex/${id}.webp" alt="${label}" decoding="async">`;
const ing=(id,cl='')=>`<img width="40" height="40" class="item ${cl}" src="img/food/${id}.webp" alt="" title="${food[id-1].name}">`;
const tabs={box:['Box','Pokémon Box','Browse your Pokémon, their skills and daily production.'],ingredients:['Ingredients','Ingredient Leaders','Compare the top Pokémon for each ingredient by daily yield.'],teams:['Teams','Area Teams','Compare fixed teams and cooking teams for each area.'],training:['Training','Training Plan','Keep track of your next evolutions and level targets.'],dex:['Pokédex','Pokédex','Browse Pokémon and preview Shiny Pokémon.']};
const key='sleep.fieldbook.v1';let memory={stars:[],checks:[]},local=true;
const validProgress=p=>[p?.stars,p?.checks].every(list=>Array.isArray(list)&&list.every(v=>typeof v==='string'));
const copyProgress=({stars,checks})=>({stars:[...stars],checks:[...checks]});
try{const m=JSON.parse(localStorage.getItem(key));if(validProgress(m))memory=copyProgress(m)}catch{local=false}
function saveProgress(data){
 try{localStorage.setItem(key,JSON.stringify(data));local=true}catch{local=false}
 return local;
}
window.DexProgress=Object.freeze({
 key,read:()=>copyProgress(memory),
 // Read the shared backing store inside the same Web Lock as the encrypted
 // baseline. Missing storage on a fresh device is never a deletion request.
 snapshot(){
   if(!local)throw Error('storage');
   let value;
   try{value=JSON.parse(localStorage.getItem(key))}catch{throw Error('storage')}
   if(value===null)return null;
   if(!validProgress(value))throw Error('invalid');
   return copyProgress(value);
 },
 apply(data){
   if(!validProgress(data))throw Error('invalid');
   const next=copyProgress(data);
   if(!saveProgress(next))throw Error('storage');
   memory=next;
   if(['ingredients','training','dex'].includes(state.page))render();
   for(const b of dialog.querySelectorAll?.('[data-action="star"]')||[])
     b.setAttribute('aria-pressed',String(memory.stars.includes(b.dataset.id)));
 }
});
const state={page:'ingredients',q:'',dexFavorites:false};
const search=(placeholder)=>`<label class="search">${icon('search',20)}<input id="query" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="${placeholder}" aria-label="${placeholder}"></label>`;
const blank=label=>`<section class="empty">${pic(54)}<h2>${label}</h2><button class="btn" data-action="reset">Show all</button></section>`;
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’.]/g,'');
const matches=(...terms)=>{
 const query=normalize(state.q.trim());
 return !query||normalize(terms.join(' ')).includes(query)||
   normalize(terms.map(label=>uiText[label]).join(' ')).includes(query);
};
// Text in a decrypted fieldbook is still data. Only validated catalog IDs and
// numbers are allowed in action attributes, image paths and numeric styles.
const bookText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function validateBook(data){
 const requireValue=ok=>{if(!ok)throw Error('invalid')};
 const text=s=>typeof s==='string',number=n=>Number.isFinite(n)&&n>=0;
 const list=(a,valid)=>Array.isArray(a)&&a.every(valid);
 const foodId=n=>Number.isInteger(n)&&n>=1&&n<=food.length;
 const species=id=>text(id)&&Object.hasOwn(names,id);
 const {BOOK:b,YIELDS:items,labels,translations}=data;
 requireValue(b&&labels&&/^\d{4}-\d\d-\d\d$/.test(data.date));
 requireValue(['date','teams','savedOnly','ingredients','snapshot','training'].every(k=>text(labels[k])));
 requireValue([translations,data.tips,b.members].every(o=>o&&typeof o==='object'&&!Array.isArray(o)));
 requireValue(Object.values(translations).every(text)&&Object.values(data.tips).every(text));
 requireValue(list(items,(f,i)=>f.id===food[i]?.id&&f.name===food[i].name&&
   list(f.rows,r=>Array.isArray(r)&&species(r[0])&&number(r[1])&&number(r[2]))&&f.rows.length===stages.length)&&items.length===food.length);
 for(const [id,p] of Object.entries(b.members)){
   requireValue(/^[1-9]\d*$/.test(id)&&text(p.name)&&Object.hasOwn(byName,p.name)&&number(p.level)&&
     text(p.nature)&&text(p.note)&&list(p.ingredients,foodId));
 }
 const member=id=>Number.isInteger(id)&&Object.hasOwn(b.members,id);
 for(const tasks of [b.plan,data.grow,data.fixedPlan]){
   requireValue(list(tasks,r=>text(r.title)&&text(r.text)&&(r.food===undefined||foodId(r.food))&&
     (r.ids?list(r.ids,member):list(r.pics,species))));
 }
 requireValue(Array.isArray(b.islands)&&list(data.ranks,number)&&Array.isArray(data.islandNotes));
 const art=window.COOKING_ART,berries=Object.values(BOX_ART.berry);
 b.islands.forEach((island,i)=>{
   requireValue(text(island.name)&&Object.hasOwn(art.islands,island.name)&&Object.hasOwn(art.backgrounds,island.name)&&
     number(island.bonus)&&list(island.berries,n=>text(n)&&berries.includes(n+' Berry'))&&number(data.ranks[i]));
   requireValue(Array.isArray(island.modes)&&island.modes.length===modes.length);
   island.modes.forEach((mode,k)=>{
     const notes=data.islandNotes[i]?.[k];
     requireValue(text(notes?.note)&&text(notes?.settings)&&number(mode.strength)&&mode.strength>0&&
       (mode.rank==null||number(mode.rank))&&(mode.noSwapStrength==null||number(mode.noSwapStrength)));
     if(!k)requireValue(number(mode.berry)&&number(mode.skill)&&mode.berry+mode.skill>0);
     requireValue(list(mode.shifts,s=>text(s.start)&&text(s.end)&&list(s.ids,member))&&mode.shifts.length>0);
     requireValue(list(mode.recipes,r=>text(r.name)&&Object.hasOwn(art.meals,r.name)&&number(r.level)));
   });
 });
}
// A legacy download also carries old teams, notes and yields. Validate
// the envelope but do not install those records in the live catalog.
window.applyPrivateBook=book=>{
 const next=book!==null;
 if(next){
   try{validateBook(book)}catch{throw Error('invalid')}
 }
 // Do not close the sync panel or an active local editor. Discard stale
 // detail markup on lock, including markup left behind by a closed dialog.
 if(!next&&(!dialog.open||!dialog.querySelector('[data-sync-panel],form,#bx-file'))){
   if(dialog.open)dialog.close();
   $('#modal').replaceChildren?.();
 }
 if(state.page==='box'&&$('#bag-form')){bookDate();localize();return}
 const active=document.activeElement;
 const query=active?.id==='query'?[active.value,active.selectionStart,active.selectionEnd]:null;
 toolbar();render();
 if(query&&$('#query')){
   const [draft,start,end]=query;
   $('#query').value=draft;
   $('#query').focus({preventScroll:true});
   $('#query').setSelectionRange(start,end);
 }
};
function bookDate(){
 const date=window.BoxStore?.live?.date||'Local';
 $('#book-date').textContent=date;
 $('.about').innerHTML=icon('cal',18)+'<span>'+bookText(date)+'</span>'+icon('info',17);
}
function privatePage(){
 return `<section class="panel empty">${pic(54)}<h2>Private fieldbook</h2>
 <p class="box-note">${typeof lang!=='undefined'&&lang==='zh'?'添加宝可梦或同步宝可梦盒。':'Add Pokémon or sync your Box.'}</p>
 ${window.BoxSyncUI?'<button class="btn primary" data-action="sync">Box sync</button>':''}
 <a href="#box" class="textBtn">Open Box</a></section>`;
}
function leaveDetail(onDiscard){
 return !dialog.open||(!window.Box?.saving&&(!window.BoxDetail?.canLeave||BoxDetail.canLeave(onDiscard)));
}
// A dismissal inside a Box card returns to the view that opened it. Actual
// page navigation still goes through the unsaved-changes guard above.
function dismissView(){
 return !window.Box?.saving&&!window.BoxDetail?.back?.()&&leaveDetail();
}
// Browsers may send a non-cancelable dialog cancel event on a second
// Escape. Handle the key in the active layer, leaving nested pickers alone.
dialog.addEventListener?.('keydown',event=>{
 if(event.key!=='Escape'||event.defaultPrevented||event.isComposing)return;
 const layer=event.target.closest('dialog');
 if(layer!==dialog&&!layer?.matches('.bd-child'))return;
 if(!window.BoxDetail?.hasChild?.()&&!window.BoxDetail?.busy?.())return;
 event.preventDefault();
 if(!event.repeat&&dismissView())dialog.close();
});
dialog.addEventListener?.('cancel',event=>{
 if((event.target===dialog||event.target.matches('.bd-child'))&&!dismissView())event.preventDefault();
},true);
let lastRoute=location.hash;
function page(){
 const requested=location.hash;
 // Keep the address on the current page while the discard sheet is open.
 if(!leaveDetail(()=>{
   history.replaceState(null,'',location.pathname+location.search+requested);
   drawPage();
 }))return history.replaceState(null,'',location.pathname+location.search+lastRoute);
 drawPage();
}
function drawPage(){
 lastRoute=location.hash;
 const from=window.DexMotion?.beforePage();
 let name=location.hash.slice(1).split('/')[0];
 if(name==='dex-rankings'){name='dex';window.DexPeaks?.enter()}
 if(!Object.hasOwn(tabs,name))name='box';
 if(name!=='dex'||state.page!=='dex')state.q='';
 state.page=name;if(dialog.open)dialog.close();
 const [label,title,sub]=tabs[name];
 $('nav').innerHTML=Object.entries(tabs).map(([k,v])=>`<a href="#${k}" ${name===k?'aria-current="page"':''}>${icon(k)}${v[0]}</a>`).join('');
 const switcher=$('#switcher');
 window.BoxSyncUI?.mount?.(switcher);
 switcher.innerHTML=langButton();
 document.title='My Sleep Dex · '+label;$('h1').textContent=title;
 $('#lead').textContent=name==='dex'&&window.DexPeaks?'Compare the strongest builds for each Pokémon and its forms.':sub;
 document.body.dataset.page=name;toolbar();render();window.scrollTo(0,0);
 if(lastRoute.startsWith('#box/layout/')){
   const layout=lastRoute.slice('#box/layout/'.length);
   lastRoute='#box';
   history.replaceState(history.state,'',lastRoute);
   if(!window.BoxFilters?.previewLayout(layout))show('Pokémon Box',lang==='zh'?'布局链接无效。':'Invalid layout link.');
 }
 window.DexMotion?.page(from);
}
function toolbar(){
 bookDate();
 PageToolbar.mount('');
 if(state.page==='dex'){
   const views=`<div class="cx-views">${window.DexPeaks?.tabs()??''}${Visual.dexToggle()}</div>`;
   const favorite=PageToolbar.favorite('dex-favorites',state.dexFavorites,'Show only favorite Pokémon');
   PageToolbar.mount(views+PageToolbar.lookup('Search Pokémon',favorite));
 }
 Box.toolbar();
 window.IngredientBag?.mount();
 if($('#query'))$('#query').value=state.q;
}
const monName=id=>names[id];
const star=(token,label)=>`<button class="star" data-action="star" data-id="${token}" aria-pressed="${memory.stars.includes(token)}" aria-label="Save ${label}" title="Save ${label}">${icon('star',20)}</button>`;
function foodTable(){
 return Box.isRanking()?Box.ranking():privatePage();
}
function show(title,body,art='',{actions='',navigation=''}={}){
 const layer=dialog.open&&window.BoxDetail?.createChild?.();
 const host=layer||$('#modal'),view=layer||dialog;
 const heading=layer?layer.getAttribute('aria-labelledby'):'dialogTitle';
 host.innerHTML=`<div class="modalhead">${art}<h2 id="${heading}">${title}</h2>${actions}<button class="close" aria-label="Close" data-action="close">${icon('close',22)}</button>${navigation}</div>${body}`;
 localize();
 if(!view.open)view.showModal();
 view.scrollTop=0;
 (layer?layer.querySelector('.close'):$('.close')).focus({preventScroll:true});
}
function team(){
 return Box.hasHelpers?.()?IslandView.live():privatePage();
}
function gallery(){
 const number=state.q.trim().match(/^#(\d+)$/);
 const shown=dex.filter(([id,n])=>(!state.dexFavorites||memory.stars.includes('p'+id))&&
   (number?+number[1]===+Visual.dexNumber(id):matches(n,id,Visual.dexNumber(id),window.BoxNames?.searchAlias?.(id),BOX_ART.type[Production.defaults(id).type])));
 if(window.DexPeaks?.active())return DexPeaks.board(shown);
 if(!shown.length)return blank(state.dexFavorites&&!state.q?'Star Pokémon to save them here.':'No matching Pokémon');
 return `<div class="gallery">${shown.map(([id,n])=>Visual.tile(id,n)).join('')}</div>`;
}
function pokeDetail(id,shiny=state.page==='dex'&&Visual.shiny,mewSkill){
 const builds=window.DexPeaks?.detail(id,undefined,undefined,undefined,mewSkill);
 const current=builds&&state.page==='dex'&&DexPeaks.active()?'builds':'overview';
 const related=Box.related(id);
 const overview=Visual.stage(id,shiny)+Visual.profile(id)+(related?
   `<details class="dx-records"><summary>${icon('box',18)}<span>Pokémon Box</span>${icon('down',18)}</summary>${related}</details>`:'');
 const prefix='dx-'+id;
 const tab=(key,label)=>`<button type="button" role="tab" data-action="dex-tab" data-id="${key}" id="${prefix}-tab-${key}" aria-controls="${prefix}-${key}" aria-selected="${current===key}" tabindex="${current===key?0:-1}">${label}</button>`;
 const panel=(key,html)=>`<section id="${prefix}-${key}" role="tabpanel" aria-labelledby="${prefix}-tab-${key}"${current===key?'':' hidden'}>${html}</section>`;
 const navigation=builds?`<div class="dx-tabs" role="tablist" aria-label="Pokédex">${tab('overview','Overview')}${tab('builds','Strongest builds')}</div>`:'';
 show(names[id],`<div class="dx-pages">${builds?panel('overview',overview)+panel('builds',builds):overview}</div>`,'',{
   actions:star('p'+id,names[id]),navigation
 });
}
// Keep the portrait, selected output and level mounted when changing tabs.
function selectDexTab(button){
 const host=button.closest('#modal, dialog'),tabs=button.closest('.dx-tabs');
 for(const tab of tabs.querySelectorAll('[role="tab"]')){
   const active=tab===button;
   tab.setAttribute('aria-selected',String(active));
   tab.tabIndex=active?0:-1;
   host.querySelector('#'+tab.getAttribute('aria-controls')).hidden=!active;
 }
 button.closest('dialog').scrollTop=0;
 button.focus({preventScroll:true});
}
document.addEventListener('keydown',e=>{
 const tab=e.target.closest?.('.dx-tabs [role="tab"]');
 if(!tab||e.altKey||e.metaKey||e.ctrlKey)return;
 const list=tab.parentElement;
 let next;
 if(e.key==='ArrowLeft')next=tab.previousElementSibling||list.lastElementChild;
 if(e.key==='ArrowRight')next=tab.nextElementSibling||list.firstElementChild;
 if(e.key==='Home')next=list.firstElementChild;
 if(e.key==='End')next=list.lastElementChild;
 if(next){e.preventDefault();selectDexTab(next)}
});
function training(){
 return Box.hasHelpers?.()?LiveTraining.view():privatePage();
}
function about(){
 show('About this snapshot',`${Box.credits()}
 <h3>Storage</h3><p>Favorites sync when connected to GitHub. Language, filters and undo history stay on this device.</p>
 <h3>Full-body illustrations</h3><p><a href="https://github.com/nerolis-lab/nerolis-lab" target="_blank" rel="noreferrer">Neroli’s Lab</a> · <a href="https://www.serebii.net/pokemonsleep/" target="_blank" rel="noreferrer">Serebii</a> · <a href="https://github.com/PokeAPI/sprites" target="_blank" rel="noreferrer">PokéAPI</a> · <a href="img/nerolis-NOTICE.md">Artwork credits</a></p><p>Selected Shiny previews use Pokémon HOME or Pokémon GO art. These images do not indicate availability in Pokémon Sleep.</p>
 <h3>Sources</h3><p>Personal simulations from <a href="https://pks.raenonx.cc/en/team/box/stats" target="_blank" rel="noreferrer">RaenonX Pokébox Stats</a> and <a href="https://pks.raenonx.cc/en/team/maker" target="_blank" rel="noreferrer">Team Maker</a>. Pokémon and ingredient icons from the <a href="https://pks.raenonx.cc/en/pokedex" target="_blank" rel="noreferrer">RaenonX Pokédex</a> and <a href="https://pks.raenonx.cc/en/ingredient/info" target="_blank" rel="noreferrer">Ingredient Info</a>.</p><p class="muted">Unofficial personal archive. Pokémon © Nintendo, Creatures, GAME FREAK and The Pokémon Company. Nunito is distributed under the SIL Open Font License.</p>`)
}
function render(){
 if(state.page!=='box'||!window.BoxUI?.updateGrid?.(result)){
   result.innerHTML=({box:Box.view,ingredients:foodTable,teams:team,dex:gallery,training})[state.page]();
 }
 if(state.page==='teams'||state.page==='training'||state.page==='dex')PageToolbar.collect(result);
 localize();
 window.PageDock?.refresh();
}
function toggle(arr,x){
 // Preserve edits from other tabs even before their storage event arrives.
 const name=arr===memory.stars?'stars':'checks',add=!arr.includes(x);
 try{memory=window.DexProgress.snapshot()??memory}catch{/* session-only storage */}
 const current=memory[name],i=current.indexOf(x);
 if(add&&i<0)current.push(x);
 if(!add&&i>=0)current.splice(i,1);
 saveProgress(memory);window.BoxSync?.progressChanged?.();
}
function pressStar(button,active){
 button.setAttribute('aria-pressed',String(active));
 if(window.matchMedia('(prefers-reduced-motion: no-preference)').matches){
   button.querySelector('svg').animate(
     [{transform:'scale(.8)'},{transform:active?'scale(1.23) rotate(10deg)':'scale(1.07)'},{transform:'none'}],
     {duration:235,easing:'ease-out'});
 }
}
document.addEventListener('click',e=>{
 if(e.target===dialog||e.target.matches?.('dialog.bd-child')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom){if(dismissView())dialog.close()}return}
 let b=e.target.closest('button[data-action]');if(!b)return;let {action:a,id}=b.dataset;
 switch(a){
 case 'sync':return window.BoxSyncUI?.open();
 case 'lang':
   switchLang();
   if(['box','training','ingredients','teams','dex'].includes(state.page)){toolbar();render()}
   return;
 case 'pokemon':return pokeDetail(id,b.hasAttribute('data-shiny')?b.dataset.shiny==='true':undefined,b.dataset.mewSkill);
 case 'dex-tab':return selectDexTab(b);
 case 'close':if(dismissView())dialog.close();return;case 'about':return about();
 case 'dex-favorites':state.dexFavorites=!state.dexFavorites;pressStar(b,state.dexFavorites);render();return;
 case 'star':
   toggle(memory.stars,id);pressStar(b,memory.stars.includes(id));
   if(dialog.open||(id==='p151'&&window.DexPeaks?.active())||(state.page==='dex'&&state.dexFavorites))render();
   return;
 case 'reset':
   state.q='';
   if(state.page==='dex'){state.dexFavorites=false;window.DexPeaks?.reset()}
   else Box.reset();
   break;
 case 'check':toggle(memory.checks,id);break;
 default:return}
 toolbar();render();if(e.detail===0)document.querySelector(`button[data-action="${a}"]${id?'[data-id="'+id+'"]':''}`)?.focus({preventScroll:true})
});
PageToolbar.bindSearch(tools,()=>{
 const bag=$('#bag-form');
 if(bag){for(const field of bag.querySelectorAll('label'))field.hidden=!matches(field.querySelector('b').textContent)}
 else render();
});
window.addEventListener('hashchange',page);page();
