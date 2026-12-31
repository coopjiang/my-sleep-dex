// All primary pages share one #tools, one row stack and one search interaction.
// A widget-only toolbar can also supply its own grid in place of the row stack.
window.PageToolbar=(()=>{
 'use strict';
 const t=(en,zh)=>lang==='zh'?zh:en;
 let searchObserver;
 function stopWatchingSearch(){
   searchObserver?.disconnect();
   searchObserver=null;
 }
 function mount(rows,extra=''){
   stopWatchingSearch();
   if(typeof rows==='string'){
     tools.innerHTML=rows?`<div class="cx-top">${rows}</div>${extra}`:extra;
   }else{
     rows.classList.add('cx-top');
     tools.replaceChildren(rows);
   }
 }
 // Some controls depend on computed results. Move their actual nodes, preserving
 // select values and keeping the search input mounted during ranking updates.
 function collect(result){
   const rows=result.querySelector?.('[data-toolbar-rows]');
   if(rows)return mount(rows);
   if(tools.querySelector?.('[data-toolbar-rows]'))mount('');
   const extra=result.querySelector?.('[data-toolbar-extra]');
   if(!extra)return;
   const stack=tools.querySelector('.cx-top');
   stack.querySelector('[data-toolbar-extra]')?.remove();
   stack.append(extra);
 }
 // Both single and multiple specialty selection use the same five buttons.
 function specialties(button){
   const items={any:['Any','不限'],Berries:['Berries','树果','berry'],Skills:['Skills','技能','mainSkill'],
     Ingredients:['Ingredients','食材','ingredient'],All:['All','全部','all3']};
   const buttons=Object.entries(items).map(([key,[en,zh,src]])=>{
     const label=t(en,zh);
     const art=src?`<img src="img/specialty/${src}.webp" width="23" height="23" alt="">`:'';
     return button(key,art+`<span>${label}</span>`,label);
   });
   return `<div class="cx-tabs" role="group" aria-label="${t('Specialty','专长')}">${buttons.join('')}</div>`;
 }
 function favorite(action,pressed,label){
   return `<button type="button" class="cx-icon cx-favorite" data-action="${action}" aria-pressed="${pressed}" aria-label="${label}" title="${label}">${icon('star',20)}</button>`;
 }
 function searchInput(placeholder,label){
   const short=label!==placeholder?`<span aria-hidden="true">${t('Search','搜索')}</span>`:'';
   return `<label class="cx-search">${icon('search',18)}<input id="query" type="search" placeholder="${placeholder}" aria-label="${label}" autocomplete="off" spellcheck="false">${short}</label>`;
 }
 function searchField(placeholder,label=placeholder){
   return `<div class="cx-box-search">${searchInput(placeholder,label)}<button type="button" class="cx-search-cancel">${t('Cancel','取消')}</button></div>`;
 }
 function lookup(placeholder,actions='',label=placeholder){
   const field=actions?searchField(placeholder,label):searchInput(placeholder,label);
   return `<div class="cx-lookup">${field}${actions}</div>`;
 }
 // Keep the grid cell in place while its input expands to both edges of
 // the row. The grid's extra padding is reserved for the edit handles.
 function watchSearchGrid(group){
   stopWatchingSearch();
   const grid=group.closest?.('.bq-controls');
   if(!grid)return;
   const tile=group.closest('.bq-widget');
   function measure(){
     const style=getComputedStyle(grid),start=parseFloat(style.paddingLeft);
     const width=grid.clientWidth-start-parseFloat(style.paddingRight);
     group.style.setProperty('--bq-search-left',Math.max(0,tile.offsetLeft-start)+'px');
     group.style.setProperty('--bq-search-width',width+'px');
   }
   measure();
   searchObserver=new ResizeObserver(measure);
   searchObserver.observe(grid);
   searchObserver.observe(tile);
 }
 // Keep the same input mounted during width transitions and IME composition.
 document.addEventListener('focusin',e=>{
   if(e.target.id!=='query')return;
   const group=e.target.closest('.cx-box-search');
   if(!group)return;
   watchSearchGrid(group);
   group.classList.add('is-searching');
 });
 function endSearch(group){
   stopWatchingSearch();
   const compact=group.querySelector('.cx-search-cancel').offsetWidth;
   group.classList.remove('is-searching');
   // Only the compact layout shows Cancel. A desktop search stays filtered.
   if(!compact)return;
   const input=group.querySelector('input');
   input.blur();
   if(input.value||state.q){
     input.value=state.q='';
     render();
   }
 }
 // Handle a tap, not a swipe. Let the tapped result receive its original event.
 document.addEventListener('click',e=>{
   const group=tools.querySelector?.('.cx-box-search.is-searching');
   if(group&&!group.querySelector('.cx-search').contains(e.target))endSearch(group);
 },true);
 document.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||e.isComposing)return;
   const group=e.target.closest('.cx-box-search.is-searching');
   if(!group||!group.querySelector('.cx-search-cancel').offsetWidth)return;
   e.preventDefault();
   endSearch(group);
 });
 return Object.freeze({mount,collect,lookup,searchField,favorite,specialties});
})();
