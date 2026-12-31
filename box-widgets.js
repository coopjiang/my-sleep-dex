// Only logical sizes and ordered pins are saved. Grid coordinates depend on the viewport.
window.BoxWidgets=(()=>{
 'use strict';
 const t=(zh,en)=>lang==='zh'?zh:en;
 const groups=['berry','ingredient','skills'];
 // The toolbar and its detached dialog use the same pitch. Measure the inner
 // strip, not the window or a bounding rect scaled by the collapsing dock.
 function geometry(width){
   // Keep touch targets square. Give separate groups a little more breathing
   // room once they share a row, without losing a column at either step.
   const gap=width>=880?8:width>=612?6:4,minimum=44;
   const columns=Math.max(4,Math.floor((width+gap)/(minimum+gap)));
   return {columns,gap,side:(width+gap)/columns-gap};
 }
 // A pane has the same eight squares as a 430px phone, including on desktop.
 // The URL override is a view preference only and never changes the layout.
 const pane=384,gutter=12,insets=20,minPane=8*44+7*4;
 const single=window.location?.search&&new URLSearchParams(window.location.search).get('boxColumns')==='1';
 function toolbarSpans(columns){
   columns=Math.min(columns,8);
   return {specialty:columns,levels:Math.ceil((columns-1)/2)};
 }
 // Match the phone's sparse CSS grid. Never backfill a hole before the cursor:
 // source order is also the tab order and the order saved after a drag.
 function splitRows(tiles){
   const columns=8,spans=toolbarSpans(columns),occupied=Array(columns).fill(0);
   const joined=new Set();
   let x=0,y=0;
   const cells=[];
   for(const {widget,size} of tiles){
     const [w,h]=size==='auto'?[spans[widget],1]:size.split('x').map(Number);
     if(!(w>=1&&w<=columns&&h>=1&&h<=2))return null;
     for(;;){
       if(x+w>columns){x=0;y++}
       if(occupied.slice(x,x+w).every(end=>end<=y))break;
       x++;
     }
     cells.push({x,y,w,h});
     occupied.fill(y+h,x,x+w);
     if(h===2)joined.add(y+1);
     x+=w;
   }
   const rows=Math.max(...occupied);
   let cut=0;
   // A tie gives the left pane the extra row. No legal seam means one pane.
   for(let i=1;i<rows;i++){
     if(!joined.has(i)&&Math.abs(rows-2*i)<=Math.abs(rows-2*cut))cut=i;
   }
   return cut?{cut,cells}:null;
 }
 function place(list,order){
   const shell=list?.closest?.('#tools')?.parentElement;
   if(!shell)return;
   // Measure the shell, not the already capped toolbar. This lets a centered
   // single pane become a pair again when the window grows.
   const width=Math.min(pane,(shell.clientWidth-gutter-insets)/2);
   if(single||width<minPane){list.removeAttribute('data-split');return}
   const tiles=order||[...list.children].filter(el=>el.dataset.widget)
     .sort((a,b)=>Number(a.style.order)-Number(b.style.order));
   const layout=splitRows(tiles.map(el=>el.dataset));
   if(!layout){list.removeAttribute('data-split');return}
   list.setAttribute('data-split',String(width));
   layout.cells.forEach(({x,y,w,h},i)=>{
     const right=y>=layout.cut;
     // One extra track between the two groups of eight makes the gutter.
     const area=[y+1-(right?layout.cut:0),x+1+(right?9:0),'span '+h,'span '+w].join(' / ');
     tiles[i].style.setProperty('--bq-area',area);
   });
 }
 function applyGrid(root,grid){
   for(const [key,value] of Object.entries({...grid,...toolbarSpans(grid.columns)})){
     const name='--bq-'+key,css=key==='gap'||key==='side'?value+'px':String(value);
     if(root.style.getPropertyValue(name)!==css)root.style.setProperty(name,css);
   }
 }
 function fit(panel){
   const viewport=panel.querySelector('.bq-viewport');
   // Fixed rows carry their inset as padding. Measure their content box so
   // they land on the same square grid without mounting any editable tiles.
   const row=viewport||panel.querySelector('.cx-top');
   if(!row)return;
   const list=viewport?.querySelector?.('.bq-controls');
   if(list)place(list);
   const css=getComputedStyle(row);
   const width=parseFloat(css.width)-(parseFloat(css.paddingLeft)||0)-(parseFloat(css.paddingRight)||0);
   if(!(width>0))return;
   const grid=geometry(viewport?Number(list?.dataset.split)||Math.min(width,pane):width);
   applyGrid(panel,grid);
   if(!viewport)return;
   const preview=document.querySelector('dialog.bw-dialog[open]');
   if(preview){
     applyGrid(preview,grid);
     updateAutoLabel(preview);
   }
 }

 const shapes={
   specialty:['auto','5x1'],levels:['auto'],forms:['2x1','3x1'],
   search:['1x1','2x1','4x1'],sort:['2x1','3x1','4x1'],layout:['1x1','2x1'],
   pr:['1x1','2x1','4x1'],status:['1x1','2x1'],target:['1x1','4x1'],
   berry:['1x1','2x1','4x1','2x2'],ingredient:['1x1','2x1','4x1','2x2'],
   skills:['1x1','2x1','4x2']
 };
 const sizes=id=>Object.hasOwn(shapes,id)?shapes[id]:['1x1'];
 // Earlier versions called these defaults Auto. Read old preferences as the
 // corresponding phone preset, keeping explicit choices on every device.
 const defaults={pr:'2x1',search:'2x1',sort:'3x1',forms:'3x1'};
 const initial=id=>defaults[id]||sizes(id)[0];
 const size=(layout,id)=>sizes(id).includes(layout?.sizes?.[id])?layout.sizes[id]:initial(id);
 const label=shape=>shape==='auto'?t('自动','Auto'):shape.replace('x',' × ');
 function gridFor(list){
   const css=getComputedStyle(list);
   return {side:parseFloat(css.gridAutoRows),gap:parseFloat(css.columnGap),
     columns:Number(css.getPropertyValue?.('--bq-columns'))||css.gridTemplateColumns.split(' ').length};
 }
 // Resolve Auto against this grid only. The gesture remains relative to the
 // initial handle even when a wider tile wraps onto a completely new row.
 function resizePlan(id,start,grid){
   const pitch=grid.side+grid.gap,auto=toolbarSpans(grid.columns)[id];
   const presets=sizes(id).map(shape=>{
     const [w,h]=shape==='auto'?[auto,1]:shape.split('x').map(Number);
     return {shape,w:Math.min(w,grid.columns),h};
   });
   const origin=presets.find(p=>p.shape===start);
   if(!origin||presets.length<2||!(pitch>0))return;
   // Coincident fixed and Auto footprints are one stop. Keep the user's
   // original choice on the way back. Both remain available by tapping.
   const stops=[origin,...presets].filter((p,i,all)=>i===all.findIndex(o=>o.w===p.w&&o.h===p.h));
   // Nearby sizes track grid cells. Limit the travel between very different
   // presets (a full-width desktop toolbar and its compact alternative).
   const widths=[...new Set(stops.map(p=>p.w))].sort((a,b)=>a-b);
   const positions=[0];
   for(let i=1;i<widths.length;i++)positions.push(positions[i-1]+Math.min(1.75,widths[i]-widths[i-1]));
   for(const p of stops)p.x=positions[widths.indexOf(p.w)];
   const tall=stops.some(p=>p.h===2);
   let current=origin;
   return (dx,dy)=>{
     // Allow a vertical drag for strips at the right edge of the screen.
     const horizontal=!tall&&Math.abs(dy)>Math.abs(dx)?dy:dx;
     const x=horizontal/pitch,y=dy/pitch;
     const vertical=tall&&Math.abs(y)>(current.h===origin.h ? .58 : .42);
     const row=vertical?Math.min(2,Math.max(1,origin.h+Math.sign(y))):0;
     const cost=p=>Math.abs(origin.x+x-p.x)+(p.h===origin.h?0:.18)+(p===current?0:.14);
     const options=row?stops.filter(p=>p.h===row):stops;
     current=options.reduce((best,p)=>cost(p)<cost(best)?p:best);
     return {shape:current.shape,caption:(current.shape==='auto'?label('auto')+' · ':'')+current.w+' × '+current.h};
   };
 }
 function updateAutoLabel(root){
   const auto=root.querySelector?.('[data-bw-auto]');
   if(!auto?.dataset)return;
   const span=root.style.getPropertyValue('--bq-'+auto.dataset.bwAuto);
   const text=label('auto')+' · '+span+' × 1';
   if(auto.textContent!==text)auto.textContent=text;
 }
 const allowed=id=>id==='berry'?Object.keys(BOX_ART.berry):
   id==='ingredient'?food.map(x=>String(x.id)):id==='skills'?DexPickers.findSkills():[];
 function read(layout,items){
   const sizes={},pins={};
   for(const id of items){
     const shape=size(layout,id);
     if(shape!==initial(id))sizes[id]=shape;
     if(groups.includes(id)&&Array.isArray(layout?.pins?.[id])){
       const valid=allowed(id);
       const choices=[...new Set(layout.pins[id].filter(k=>valid.includes(k)))].slice(0,4);
       if(choices.length)pins[id]=choices;
     }
   }
   return {sizes,pins};
 }
 function save(layout,items){
   const {sizes,pins}=read(layout,items);
   return {...(Object.keys(sizes).length?{sizes}:{}),...(Object.keys(pins).length?{pins}:{})};
 }
 // Pick initial pins once when configuring. Rating updates must never
 // move an option out from under the user's finger.
 function suggested(id,ui,filterRows){
   if(!groups.includes(id))return [];
   const values=allowed(id),totals=new Map();
   for(const row of filterRows({...ui,[id]:new Set()})){
     const keys=id==='berry'?[row.berry]:id==='ingredient'?row.p.ingredients:
       [DexPickers.skillKey(row.id,row.skill),DexPickers.skillKey(row.id)];
     for(const k of new Set(keys.map(String)))totals.set(k,(totals.get(k)||0)+1);
   }
   values.sort((a,b)=>(totals.get(b)||0)-(totals.get(a)||0));
   return [...new Set([...ui[id],...values])].filter(k=>values.includes(k)).slice(0,4);
 }
 // Share the same staged pins between the drag handle and the dialog.
 // Resolve suggestions lazily and only once, even across multiple snaps.
 function pinDraft(id,layout,ui,filterRows){
   let pins=layout.pins[id],pairOnly=size(layout,id)==='2x1',defaults;
   const fallback=()=>defaults??=suggested(id,ui,filterRows);
   return {
     choose(shape){
       if(!groups.includes(id))return [];
       const values=pins||fallback();
       if(!pairOnly||shape==='1x1'||shape==='2x1'||values.length>2)return values;
       return [...new Set([...values,...fallback()])].slice(0,4);
     },
     update(values,limit){pins=values;pairOnly=limit===2}
   };
 }
 const code=r=>r.min+'-'+r.max;
 function presets(saved,active){
   const ranges=[80,90,95,98].map(min=>({min,max:100}));
   const custom=[saved,active].filter(Boolean);
   for(const r of custom){
     if(ranges.some(c=>code(c)===code(r)))continue;
     const free=ranges.filter(c=>!custom.some(x=>code(x)===code(c)));
     const closest=free.sort((a,b)=>Math.abs(a.min-r.min)-Math.abs(b.min-r.min))[0];
     ranges[ranges.indexOf(closest)]=r;
   }
   return ranges.sort((a,b)=>a.min-b.min||a.max-b.max);
 }
 function patch(id,key,f){
   if(groups.includes(id)){
     const chosen=new Set(f[id]);
     if(!chosen.delete(key))chosen.add(key);
     return {[id]:chosen};
   }
   if(id==='pr'){
     const [min,max]=key.split('-').map(Number);
     return {min,maxPR:max,...(f.status==='missing'?{status:'rated'}:{})};
   }
   if(id==='status'&&key==='missing')return {status:key,min:0,maxPR:null,swap:false};
   return {[id]:key};
 }
 function toggle(id,key,f){
   if(id==='pr'&&(f.min||f.maxPR!=null)&&code({min:f.min,max:f.maxPR??100})===key)return {min:0,maxPR:null};
   if((id==='target'||id==='status')&&f[id]===key)return {[id]:'any'};
   return patch(id,key,f);
 }
 function expanded({id,shape,ui,pins,range,active,control,item,optionName,optionImage,prLabel}){
   const choice=(key,title,body,checked)=>`<button type="button" data-cx="widget-choice" data-v="${id}" data-option="${key}" aria-pressed="${checked}" title="${bookText(title)}" aria-label="${bookText(title)}">${body}</button>`;
   if(id==='pr'&&shape==='2x1'){
     const r=active||range,name=prLabel(r);
     const ring=`<span class="bq-pr" style="--score:${r.min}%" aria-hidden="true"></span>`;
     return control('shortcut',id,ring+`<b>${name}</b>`,name,!!active,'bq-chip bq-threshold');
   }
   let choices='',cls='';
   if(id==='pr'){
     choices=presets(range,active).map(r=>choice(code(r),prLabel(r),
       `<b>${r.min===r.max?r.min:r.max===100?r.min+'+':r.min+'–'+r.max}</b>`,active?code(r)===code(active):false)).join('');
     choices='<span class="bq-metric">PR</span>'+choices;
   }else if(id==='status'||id==='target'){
     const names=id==='status'?{rated:t('有评分','Rated'),missing:t('无评分','Unrated')}:
       {total:t('能量','Total'),skill:t('技能','Skill'),ingA:t('食材 A','Ing. A'),ingB:t('食材 B','Ing. B'),manual:t('手动','Manual')};
     choices=Object.entries(names).map(([key,text])=>choice(key,optionName(id,key),
       `<b>${text}</b>`,ui[id]===key)).join('');
   }else{
     cls=' bq-pins';
     const values=pins.slice(0,shape==='2x1'?2:4);
     const hidden=[...ui[id]].some(k=>!values.includes(k));
     const title=[item.label,...[...ui[id]].map(v=>optionName(id,v))].join(' · ');
     const more=control('pick-filter',id,icon('down',16),title,null,'bq-more'+(hidden?' is-set':''));
     choices=values.map(key=>{
       const title=optionName(id,key);
       let body=optionImage(id,key);
       if(id==='skills'&&shape==='4x2'){
         body+='<b>'+bookText(title)+'</b>';
       }
       return choice(key,title,body,ui[id].has(key));
     }).join('');
     choices+=more;
   }
   return `<div class="bq-options${cls}" role="group" aria-label="${bookText(item.label)}">${choices}</div>`;
 }
 function describe(id,shape){
   if(shape==='auto')return t('根据屏幕宽度自动调整格数','Adjusts to the screen width');
   if(id==='specialty')return t('仅显示专长图标，保留全部五项。','All five specialty choices with compact icons');
   if(id==='forms')return shape==='2x1'?t('使用简写切换进化和强化。','Short labels for evolution and upgrades'):t('显示完整选项名。','Full evolution and upgrade labels');
   if(id==='layout')return shape==='1x1'?t('轻点切换视图。','Tap to switch views'):t('同时显示卡片与列表。','Show Cards and List side by side');
   if(id==='search')return shape==='1x1'?t('轻点图标展开搜索。','Tap the icon to expand search'):shape==='2x1'?t('紧凑搜索框','Compact search field'):t('显示搜索框和更长的搜索内容。','More space for the search text');
   if(id==='sort')return shape==='2x1'?t('显示排序简称和方向。','Short sort label and direction'):t('显示排序详情和方向。','Detailed sort label and direction');

   if(shape==='1x1')return id==='pr'?t('轻点切换已保存的 PR 区间','Tap to toggle your saved PR range'):
     t('轻点打开完整选项','Tap to open all options');
   if(id==='pr')return shape==='2x1'?t('切换已保存的 PR 区间','Toggle your saved PR range'):
     t('切换四个 PR 区间','Choose from four PR ranges');
   if(id==='status')return t('筛选有评分或无评分','Choose Rated or Unrated');
   if(id==='target')return t('切换五种培养目标','Choose a training target');
   if(shape.endsWith('x2'))return t('分两行直选四项，点箭头查看更多','Use four pins in two rows or open the full list');
   return shape==='2x1'?t('直选前两项，点箭头查看更多','Tap the first two pins or open the full list'):
     t('一行直选四项，点箭头查看更多','Use four pins in one row or open the full list');
 }
 // Keep the swipe surface separate from grid reordering. Only the preview
 // moves until the user confirms the selected size.
 function bindPager(root,track,select){
   const stage=track.parentElement;
   let drag=null;
   const reset=()=>{
     drag=null;
     stage.classList.remove('is-swiping');
     stage.style.removeProperty('--offset');
   };
   stage.addEventListener('pointerdown',e=>{
     if(!e.isPrimary||e.button!==0||drag||e.target.closest('button'))return;
     drag={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp};
     stage.setPointerCapture(e.pointerId);
   });
   stage.addEventListener('pointermove',e=>{
     if(e.pointerId!==drag?.id)return;
     const dy=e.clientY-drag.y,dx=e.clientX-drag.x;
     if(!drag.vertical){
       if(Math.max(Math.abs(dx),Math.abs(dy))<5)return;
       if(Math.abs(dx)>Math.abs(dy))return reset();
       drag.vertical=true;
       stage.classList.add('is-swiping');
     }
     const edge=dy>0?track.firstElementChild:track.lastElementChild;
     const limit=stage.clientHeight*.53;
     const shift=edge.hasAttribute('data-current')?dy*.18:dy;
     stage.style.setProperty('--offset',Math.max(-limit,Math.min(limit,shift))+'px');
   });
   stage.addEventListener('pointerup',e=>{
     if(e.pointerId!==drag?.id)return;
     const dy=drag.y-e.clientY,dx=drag.x-e.clientX;
     const fast=Math.abs(dy)>=24&&Math.abs(dy)>.62*(e.timeStamp-drag.time);
     reset();
     if(Math.abs(dy)>Math.abs(dx)&&(Math.abs(dy)>=36||fast))select(Math.sign(dy));
   });
   for(const type of ['pointercancel','lostpointercapture']){
     stage.addEventListener(type,e=>{if(e.pointerId===drag?.id)reset()});
   }
   // Trackpad momentum can last much longer than the animation. Once the
   // signal fades, require a fresh push rather than counting the tail again.
   const threshold=46,repeatDistance=210,repeatDelay=320;
   let last=-Infinity,stepAt=null,direction=0,distance=0,previous=0,peak=0,low=Infinity;
   stage.addEventListener('wheel',e=>{
     if(e.ctrlKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
     e.preventDefault();
     if(drag)return;
     const sign=Math.sign(e.deltaY);
     const amount=Math.abs(e.deltaY)*(e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1);
     const elapsed=e.timeStamp-last;
     const notch=elapsed>=52&&(e.deltaMode>0||amount>=threshold&&amount===previous);
     const renewed=low<Infinity&&e.timeStamp-stepAt>=60&&amount>=Math.max(8,low*2);
     if(sign!==direction||elapsed>=110||notch||renewed){
       distance=peak=0;
       stepAt=null;
       low=Infinity;
     }
     last=e.timeStamp;
     direction=sign;
     previous=amount;
     peak=Math.max(peak,amount);
     if(stepAt!=null&&amount<peak*.55)low=Math.min(low,amount);
     if(low<Infinity)return;
     distance+=amount;
     const advance=stepAt==null?distance>=threshold:distance>=repeatDistance&&last-stepAt>=repeatDelay;
     if(advance){
       select(direction);
       distance=0;
       stepAt=last;
     }
   },{passive:false});
   root.addEventListener('keydown',e=>{
     if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
     const delta={ArrowUp:-1,ArrowDown:1,Home:-Infinity,End:Infinity}[e.key];
     if(delta==null)return;
     e.preventDefault();
     select(delta);
     if(e.target.closest('[data-shape]'))root.querySelector('[data-shape][aria-pressed=true]').focus({preventScroll:true});
   });
 }
 // The live tile is hidden until the preview lands. Keep the modal in the
 // top layer so taps cannot pass through while the rest of the panel fades.
 function returnTile(root,target){
   const page=root.querySelector('.bw-preview[data-current]');
   if(!page||!target?.isConnected)return;
   const from=page.querySelector('.bq-widget').getBoundingClientRect();
   const to=target.getBoundingClientRect();
   if(!from.width||!from.height||!to.width||!to.height)return;
   const flight=page.cloneNode(true);
   flight.inert=true;
   flight.setAttribute('aria-hidden','true');
   flight.classList.add('bw-return');
   Object.assign(flight.style,{left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px'});
   page.style.visibility='hidden';
   root.append(flight);
   const dx=to.left-from.left+(to.width-from.width)/2;
   const dy=to.top-from.top+(to.height-from.height)/2;
   return flight.animate([
     {transform:'none'},
     {transform:`translate(${dx}px,${dy}px) scale(${to.width/from.width},${to.height/from.height})`}
   ],{duration:230,easing:'cubic-bezier(.22,.72,.22,1)',fill:'forwards'});
 }
 function open({anchor,id,item,layout,ui,filterRows,render,apply,setting}){
   let value=setting?.value;
   const options=sizes(id),custom=groups.includes(id);
   let index=options.indexOf(size(layout,id));
   const draft=pinDraft(id,layout,ui,filterRows),choices=draft.choose;
   const dots=options.map(key=>`<button type="button" data-shape="${key}" aria-label="${label(key)}" aria-description="${bookText(describe(id,key))}" title="${label(key)}"></button>`).join('');
   const labels=options.map(key=>`<span ${key==='auto'?'data-bw-auto="'+id+'"':''}>${label(key)}</span>`).join('');
   const title=setting?.title||t('选择常用项','Choose pins');
   const path=setting?'M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4':'M15 3l6 6-2 1-4 4v4l-9-9h4l4-4zM10 14l-7 7';
   const config=setting||custom?`<button type="button" class="bw-config" data-bw="${setting?'edit':'pins'}" aria-haspopup="dialog" aria-label="${title}" title="${title}">
     <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>
   </button>`:'';
   const html=`<div class="bw-panel"><div class="bw-head"><button type="button" data-bw="cancel">${t('取消','Cancel')}</button>
      <h2 tabindex="-1" autofocus>${bookText(item.label)}</h2><button type="button" data-bw="done">${t('完成','Done')}</button></div>
     <div class="bw-body">
       <div class="bw-stage${options.some(x=>x.endsWith('x2'))?' is-tall':''}">
         <div class="bw-track" aria-hidden="true" inert></div>
         <div class="bw-caption" aria-hidden="true"><div>${labels}</div></div>
         <div class="bw-pages" ${options.length===1?'hidden':''} role="group" aria-label="${t('组件大小','Widget size')}">${dots}</div>
         ${config}
       </div>
       <span class="bw-announce" role="status"></span>
     </div></div>`;
   const modal=BoxFocus.open({anchor,label:item.label,html,className:'bw-dialog',onReturn(ok,animate){
     const target=ok?apply(options[index],choices(options[index]),value):anchor;
     return {target,motion:animate?returnTile(root,target):null};
   }});
   const root=modal.dialog,track=root.querySelector('.bw-track');
   applyGrid(root,gridFor(anchor.parentElement));
   updateAutoLabel(root);
   const buttons=root.querySelectorAll('[data-shape]');
   function show(delta){
     index=Math.max(0,Math.min(options.length-1,index+delta));
     const shape=options[index];
     // A two-row preview adds a full pitch to following pages and half a pitch to its own center.
     const extra=options.slice(0,index).filter(s=>s.endsWith('x2')).length;
     track.parentElement.style.setProperty('--page',index);
     track.style.setProperty('--extra',extra+(shape.endsWith('x2') ? .5:0));
     buttons.forEach((b,i)=>{
       b.setAttribute('aria-pressed',i===index);
       track.children[i].toggleAttribute('data-current',i===index);
     });
     root.querySelector('.bw-announce').textContent=label(shape);
     if(custom)root.querySelector('[data-bw=pins]').hidden=shape==='1x1';
   }
   function paint(){
     track.innerHTML=options.map(shape=>`<div class="bq-bar bw-preview"><div class="bq-widget" data-widget="${id}" data-size="${shape}"><div class="bq-face">${render(shape,choices(shape),value)}</div></div></div>`).join('');
     show(0);
   }
   root.addEventListener('click',e=>{
     const button=e.target.closest('button');
     if(!button)return;
     if(button.dataset.shape)return show(options.indexOf(button.dataset.shape)-index);
     if(button.dataset.bw==='edit'){
       setting.open({anchor:button,value,apply:next=>{value=next;paint()}});
     }else if(button.dataset.bw==='pins'){
       const shape=options[index],limit=shape==='2x1'?2:4;
       BoxChoicePicker.open({anchor:button,tab:id,ui,filterRows,pins:choices(shape).slice(0,limit),limit,
         apply:values=>{draft.update(values,limit);paint()}});
     }else modal.close(button.dataset.bw==='done');
   });
   paint();
   if(options.length>1)bindPager(root,track,show);
 }
 return Object.freeze({geometry,toolbarSpans,splitRows,place,fit,size,sizes,label,gridFor,resizePlan,pinDraft,read,save,suggested,toggle,expanded,open});
})();
