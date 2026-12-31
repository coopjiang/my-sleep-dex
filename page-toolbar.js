// All primary pages share one #tools, one row stack and one search interaction.
// A widget-only toolbar can also supply its own grid in place of the row stack.
window.PageToolbar=(()=>{
 'use strict';
 const t=(en,zh)=>lang==='zh'?zh:en;
 let searchObserver,editing;
 function stopWatchingSearch(){
   searchObserver?.disconnect();
   searchObserver=null;
 }
 function mount(rows,extra=''){
   editing=null;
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
   return `<label class="cx-search">${icon('search',18)}<input id="query" type="search" placeholder="${placeholder}" aria-label="${label}" enterkeyhint="search" autocapitalize="none" autocomplete="off" autocorrect="off" spellcheck="false">${short}</label>`;
 }
 function searchField(placeholder,label=placeholder){
   return `<div class="cx-box-search">${searchInput(placeholder,label)}<button type="button" class="cx-search-cancel">${t('Cancel','取消')}</button></div>`;
 }
 function lookup(placeholder,actions='',label=placeholder){
   const field=actions?searchField(placeholder,label):searchInput(placeholder,label);
   return `<div class="cx-lookup">${field}${actions}</div>`;
 }
 // Search fills its own phone row, leaving the other pane interactive.
 function watchSearchGrid(group){
   stopWatchingSearch();
   const grid=group.closest?.('.bq-controls');
   if(!grid)return;
   const tile=group.closest('.bq-widget');
   function measure(){
     const style=getComputedStyle(grid),start=parseFloat(style.paddingLeft);
     const whole=grid.clientWidth-start-parseFloat(style.paddingRight);
     const width=Number(grid.dataset?.split)||whole;
     const left=tile.offsetLeft-start;
     const origin=left>=width?whole-width:0;
     group.style.setProperty('--bq-search-left',Math.max(0,left-origin)+'px');
     group.style.setProperty('--bq-search-width',width+'px');
   }
   measure();
   searchObserver=new ResizeObserver(measure);
   searchObserver.observe(grid);
   searchObserver.observe(tile);
 }
 // Draft text stays in the native input. Only a submission or an explicit
 // clear can change the result set, even when a card takes focus.
 function bindSearch(root,refresh){
   function begin(input){
     if(input.id!=='query'||editing===input)return;
     editing=input;
     const group=input.closest('.cx-box-search');
     if(group){
       watchSearchGrid(group);
       group.classList.add('is-searching');
     }
   }
   function apply(value){
     if(state.q===value)return;
     state.q=value;
     refresh();
   }
   function finish(input,value){
     editing=null;
     stopWatchingSearch();
     input.closest('.cx-box-search')?.classList.remove('is-searching');
     input.value=value;
     input.blur();
     apply(value);
   }
   root.addEventListener('focusin',e=>begin(e.target));
   // Run in the bubbling tap, after widget gesture handling, while a mobile
   // browser can still open the keyboard. Never take focus on pointerdown.
   root.addEventListener('click',e=>{
     if(e.defaultPrevented)return;
     const label=e.target.closest('label.cx-search');
     if(!label||label.closest('[inert],.is-editing'))return;
     const input=label.querySelector('#query');
     if(!input)return;
     if(e.target!==input)e.preventDefault();
     if(document.activeElement!==input)input.focus({preventScroll:true});
     begin(input);
   });
   document.addEventListener('click',e=>{
     if(!editing)return;
     const group=editing.closest('.cx-box-search');
     // Focus can resize the input between mousedown and click. Both WebKit
     // and Chromium can send that click to the common parent of the input
     // and Cancel. It is still the opening tap, not an outside dismissal.
     if(group?e.target===group||group.querySelector('.cx-search').contains(e.target):e.target===editing)return;
     const cancel=group?.querySelector('.cx-search-cancel');
     finish(editing,e.target===cancel?'':state.q);
   },true);
   root.addEventListener('keydown',e=>{
     const input=e.target;
     if(input.id!=='query'||e.defaultPrevented||e.isComposing||e.keyCode===229)return;
     if(e.key!=='Enter'&&e.key!=='Escape')return;
     e.preventDefault();
     finish(input,e.key==='Escape'?'':input.value.trim());
   });
   // WebKit also emits search for the native clear control and Search key.
   root.addEventListener('search',e=>{
     const input=e.target;
     if(input.id!=='query'||e.isComposing)return;
     if(!input.value)apply('');
     else if(input===editing)finish(input,input.value.trim());
   },true);
 }
 return Object.freeze({mount,collect,lookup,searchField,favorite,specialties,bindSearch});
})();
