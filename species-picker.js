// The searchable catalog is public. Recent forms are derived from the current
// Box only when the picker opens, and leave the DOM when it closes.
window.SpeciesPicker=(()=>{
 'use strict';
 const t=(zh,en)=>lang==='zh'?zh:en;
 const specialties=[
   ['Berries','树果','berry'],['Skills','技能','mainSkill'],
   ['Ingredients','食材','ingredient'],['All','全部','all3']
 ];
 const fold=value=>normalize(value.normalize('NFKC')).replace(/[·()]/g,' ').trim();
 let catalog,active;
 function index(){
   if(catalog)return catalog;
   catalog=DEX.map(([id,en])=>{
     const zh=BoxNames.mon(id),number=Visual.dexNumber(id);
     const {type,berry}=Production.defaults(id);
     const typeName=BOX_ART.type[type],cn=uiText[typeName];
     const terms=[zh,en,BoxNames.searchAlias(id),typeName,cn+'系',cn+'属性',BOX_ART.berry[berry]];
     for(const k of new Set(Production.options(id).flat()))terms.push(YIELDS[k-1].name);
     const key=fold(terms.flatMap(term=>[term,uiText[term]]).join(' '));
     return {id,en,zh,number,key,specialty:Production.specialty(id)};
   }).sort((a,b)=>Number(a.number)-Number(b.number));
   return catalog;
 }
 function recent(){
   const list=BoxStore.live.pokemon.map(({id,registeredOn},i)=>({id,day:registeredOn||'',i}));
   list.sort((a,b)=>b.day.localeCompare(a.day)||b.i-a.i);
   const ids=[...new Set(list.map(p=>p.id))].slice(0,4);
   return ids.map(id=>catalog.find(row=>row.id===id)).filter(Boolean);
 }
 function tile({id,en,zh,number}){
   const label=t(zh,en);
   const [name,...qualifiers]=label.split(/（| \(/);
   const form=qualifiers.map(part=>part.replace(/[)）]$/,'')).join(' · ');
   return `<button type="button" data-species="${id}" tabindex="-1" aria-label="${bookText(label)} · #${number}" title="${bookText(label)} · #${number}">
     ${Visual.full(id,false,'sp-art')}
     <span${name.length>=11?' class="sp-long"':''}>${bookText(name)}</span>${form?'<small>'+bookText(form)+'</small>':''}</button>`;
 }
 function open(onPick,selection){
   if(active)return;
   const rows=index(),last=recent(),sheet=document.createElement('dialog');
   const mobile=matchMedia('(max-width: 799px), (pointer: coarse)').matches;
   const search=t('名称、编号、属性、树果或食材','Name, #, type, Berry or ingredient');
   sheet.className='ds-sheet sp-sheet';
   sheet.setAttribute('aria-labelledby','sp-title');
   sheet.innerHTML=`<div class="ds-top"><h2 id="sp-title">${t('添加宝可梦','Add Pokémon')}</h2>
     <button type="button" class="ds-close" aria-label="${t('关闭','Close')}">${icon('close',22)}</button></div>
     <label class="ds-search">${icon('search',19)}<input type="search" autocomplete="off" autocapitalize="off"
       spellcheck="false" enterkeyhint="search" aria-label="${search}" placeholder="${search}"${mobile||selection?'':' autofocus'}></label>
     <div class="sp-specialties" role="group" aria-label="${t('专长','Specialty')}">
       ${specialties.map(([key,zh,art])=>`<button type="button" class="cx-spec" data-v="${key}" aria-pressed="false"
         aria-label="${t(zh+'专长',key+' specialty')}"><img alt="" width="22" height="22" src="img/specialty/${art}.webp">${t(zh,key)}</button>`).join('')}
     </div>
     <div class="sp-scroll">
       <section class="sp-recent" ${last.length?'':'hidden'}><h3>${icon('clock',16)}${t('最近登记','Recently added')}</h3>
         <div class="sp-grid">${last.map(tile).join('')}</div></section>
       <div class="sp-heading"><h3 role="status" aria-live="polite"></h3>
         <button type="button" hidden>${t('重置','Reset')}</button></div>
       <div class="sp-grid sp-results">${rows.map(tile).join('')}</div>
     </div>`;
   const get=s=>sheet.querySelector(s);
   const input=get('input'),scroll=get('.sp-scroll'),recentSection=get('.sp-recent');
   const heading=get('.sp-heading h3'),reset=get('.sp-heading button'),grid=get('.sp-results');
   const special=[...sheet.querySelectorAll('.sp-specialties button')];
   const recentTiles=[...recentSection.querySelectorAll('button')];
   const tiles=[...grid.children],filters=new Set(selection?.filters);
   if(selection)input.value=selection.query;
   let visible=[],tab,url;
   function target(button,focus){
     if(tab)tab.tabIndex=-1;
     tab=button;
     if(!button)return;
     button.tabIndex=0;
     if(focus){
       button.focus({preventScroll:true});
       button.scrollIntoView({block:'nearest'});
     }
   }
   function refresh(){
     const parts=fold(input.value).split(/\s+/).filter(Boolean);
     const filtered=!!(parts.length||filters.size);
     reset.hidden=!filtered;
     recentSection.hidden=filtered||!last.length;
     for(const b of special)b.setAttribute('aria-pressed',String(filters.has(b.dataset.v)));
     visible=tiles.filter((button,i)=>{
       const row=rows[i];
       const match=(!filters.size||filters.has(row.specialty))&&parts.every(term=>
         /^#?\d+$/.test(term)?Number(term.replace('#',''))===Number(row.number):row.key.includes(term));
       if(button.hidden===match)button.hidden=!match;
       return match;
     });
     heading.textContent=visible.length?(filtered?t('匹配结果','Results'):t('全国图鉴','National Pokédex'))+' · '+visible.length:
       t('没有匹配的宝可梦','No matching Pokémon');
     if(!recentSection.hidden)visible=recentTiles.concat(visible);
     target(visible[0],false);
     scroll.scrollTop=0;
   }
   function finish(button){
     if(active!==sheet)return;
     const id=button?.dataset.species;
     // Keep only the position and filters for this Add flow, never the sheet
     // or its private recent entries. A fresh Add starts with an empty search.
     const snapshot=id&&{query:input.value,filters:[...filters],top:scroll.scrollTop,id,
       fromRecent:recentTiles.includes(button),recentHeight:recentSection.offsetHeight};
     active=undefined;
     window.removeEventListener('popstate',onBack);
     sheet.close();
     sheet.remove();
     // Selection and Add share a single history entry. Swap the active
     // dialog synchronously so Back cannot race a pending history traversal.
     if(id)return onPick(id,snapshot);
     if(url&&location.href===url&&history.state?.dexCard)history.back();
   }
   function onBack(){if(!history.state?.dexCard)finish()}
   input.addEventListener('input',refresh);
   sheet.addEventListener('click',event=>{
     const b=event.target.closest('button');
     if(b?.dataset.species)return finish(b);
     if(b?.dataset.v){
       const key=b.dataset.v;
       if(!filters.delete(key))filters.add(key);
       refresh();
     }else if(b===reset){
       input.value='';filters.clear();refresh();input.focus({preventScroll:true});
     }else if(b===get('.ds-close'))finish();
     else if(event.target===sheet){
       const rect=sheet.getBoundingClientRect();
       if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)finish();
     }
   });
   sheet.addEventListener('keydown',event=>{
     if(event.isComposing)return;
     const {key}=event;
     if(key==='Escape'){event.preventDefault();finish();return}
     if(event.target===input){
       if(key==='ArrowDown'||key==='Enter'){
         event.preventDefault();
         if(key==='Enter'&&visible.length===1)finish(visible[0]);
         else target(visible[0],true);
       }
       return;
     }
     const i=visible.indexOf(event.target);
     if(i<0)return;
     const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
     const last=visible.length-1,prev=recentSection.hidden?0:recentTiles.length;
     const to={Home:0,End:last,ArrowRight:i+1,ArrowLeft:i-1,
       ArrowUp:i<prev+cols&&prev?Math.min(i-prev,prev-1):i-cols,ArrowDown:i<prev?i+prev:i+cols};
     if(!Object.hasOwn(to,key))return;
     event.preventDefault();
     if(key==='ArrowUp'&&to[key]<0)input.focus({preventScroll:true});
     else target(visible[Math.max(0,Math.min(last,to[key]))],true);
   });
   sheet.addEventListener('cancel',event=>{event.preventDefault();finish()});
   sheet.addEventListener('close',()=>finish(),{once:true});
   refresh();
   document.body.append(sheet);
   active=sheet;
   sheet.showModal();
   if(selection){
     // Saving may add a Recently added row or reorder its duplicates. Keep
     // focus in the original section and the scrolled Dex at the same row.
     const section=selection.fromRecent?recentTiles:tiles;
     const tile=section.find(b=>!b.hidden&&b.dataset.species===selection.id);
     target(tile??visible.find(b=>b.dataset.species===selection.id)??visible[0],true);
     const delta=!selection.fromRecent&&selection.top>0?recentSection.offsetHeight-selection.recentHeight:0;
     scroll.scrollTop=selection.top+(delta||0);
   }
   if(window.history?.pushState){
     try{
       if(!selection||!history.state?.dexCard)history.pushState({...history.state,dexCard:true},'');
       url=location.href;
       window.addEventListener('popstate',onBack);
     }catch{/* The close button also works without session history. */}
   }
 }
 return Object.freeze({open});
})();
