// Keep inventory edits separate from the ranking filters and results. The form
// survives toolbar refreshes, language switches and internal navigation.
window.IngredientBag=(()=>{
 'use strict';
 const panel=document.createElement('details');
 panel.id='cx-bag';
 const t=(cn,en)=>lang==='zh'?cn:en;
 const find=selector=>panel.querySelector(selector);
 const keywords=['大葱','蘑菇','鸡蛋 特选蛋','马铃薯 土豆','苹果','香草','豆制肉 豆香肠','牛奶 鲜奶','蜂蜜 甜甜蜜','油','生姜','番茄 西红柿','可可','呆呆兽尾巴','大豆','玉米','咖啡豆','南瓜','牛油果 鳄梨 酪梨','坚果'];
 let fields=[],query,save,undo;
 function build(){
  panel.innerHTML=`<summary>
    <span class="cx-bag-symbol"><img src="img/specialty/bag.webp" width="21" height="21" alt=""></span>
    <b></b><span class="cx-bag-count"></span><strong class="cx-bag-total"></strong>${icon('down',21)}
   </summary>
   <div class="cx-bag-body">
    <div class="cx-bag-head">
     <label class="search">${icon('search',18)}<input type="search" id="cx-bag-query" placeholder="Search ingredients" aria-label="Search ingredients" autocomplete="off"></label>
     <p></p>
    </div>
    <form id="cx-bag-form" novalidate autocomplete="off">
     <div class="cx-bag-grid">${food.map(f=>`<label data-food="${f.id}">${ing(f.id)}<b>${bookText(f.name)}</b><input type="number" name="${f.id}" min="0" max="1000000" step="1" inputmode="numeric" placeholder="—"></label>`).join('')}</div>
     <p class="cx-bag-empty" hidden>No matching ingredients</p>
     <div class="cx-bag-actions">
      <span class="cx-bag-status" role="status"></span>
      <button type="reset" class="btn"></button>
      <button type="submit" class="btn primary">${icon('check',16)}<span></span></button>
     </div>
    </form>
   </div>`;
  fields=Array.from(panel.querySelectorAll('input[type=number]'));
  query=find('#cx-bag-query');
  save=find('button[type=submit]');
  undo=find('button[type=reset]');
 }
 let baseline='',lastRoute='',outcome='';
 const snapshot=()=>JSON.stringify(BoxStore.live.inventory);
 const isEditing=()=>fields.some(el=>el.value!==el.defaultValue||!el.validity.valid);
 function filter(){
   const q=normalize(query.value.trim());
   let count=0;
   for(const f of food){
     const row=find('[data-food="'+f.id+'"]');
     row.hidden=!normalize(f.name+' '+tr(f.name)+' '+keywords[f.id-1]).includes(q);
     if(!row.hidden)count++;
   }
   find('.cx-bag-empty').hidden=!!count;
 }
 function feedback(sync=window.BoxSync?.getState()){
   const dirty=isEditing();
   const stale=baseline!==snapshot()||outcome==='conflict';
   const bad=fields.some(el=>!el.validity.valid);
   undo.disabled=!dirty&&!stale;
   save.disabled=!dirty||stale;
   undo.textContent=stale?t('舍弃并重新加载','Discard and reload'):t('撤销更改','Undo edits');
   save.querySelector('span').textContent=tr(sync?.connected&&sync.autoSync!==false?'Save and sync':'Save changes');
   let text='';
   if(stale)text=t('食材包包已在别处更改。请核对草稿，再重新加载。','Ingredients Pocket changed elsewhere. Review your draft before reloading.');
   else if(outcome==='error')text=t('未能保存。请检查浏览器存储权限和可用空间。','Could not save. Check browser storage and available space.');
   else if(bad)text=t('请输入 0 到 1,000,000 的整数。','Enter a whole number from 0 to 1,000,000.');
   else if(dirty)text=t('更改尚未保存','Unsaved changes');
   else if(outcome==='saved'){
     if(!sync?.connected)text=t('已保存到此设备','Saved on this device');
     else if(sync.phase==='synced')text=t('已保存并同步','Saved and synced');
     else if(sync.phase==='error'||sync.phase==='conflict')text=t('已在本机保存，请检查 Box 同步。','Saved locally. Check Box sync.');
     else if(sync.autoSync===false&&sync.phase!=='syncing')text=t('已存本机，可在 Box 同步中上传','Saved locally. Upload via Box sync.');
     else text=t('已在本机保存，等待同步','Saved locally. Sync pending.');
   }
   find('.cx-bag-status').textContent=text;
 }
 function totals(){
   const values=fields.filter(el=>el.value!==''&&el.validity.valid).map(el=>el.valueAsNumber);
   const peak=Math.max(1,...values),bad=fields.some(el=>!el.validity.valid);
   const sum=values.reduce((a,b)=>a+b,0);
   find('.cx-bag-total').textContent=bad?t('请检查数量','Check counts'):values.length?t('共 '+fmt(sum)+' 个',fmt(sum)+' total'):t('尚未记录','No counts');
   find('.cx-bag-count').textContent=values.length+' / '+food.length+t(' 种',' types');
   for(const el of fields)el.closest('label').style.setProperty('--fill',((el.validity.valid&&el.value?el.valueAsNumber:0)*100/peak)+'%');
   feedback();
 }
 function load(){
   baseline=snapshot();
   outcome='';
   for(const el of fields)el.defaultValue=el.value=String(BoxStore.live.inventory[el.name]??'');
 }
 function mount(){
   if(state.page!=='ingredients'){panel.remove();return}
   if(!query)build();
   const entering=lastRoute!==location.hash||!panel.isConnected;
   lastRoute=location.hash;
   if(baseline!==snapshot()&&!isEditing())load();
   if(!panel.isConnected)tools.after(panel);
   if(entering)panel.open=lastRoute==='#ingredients/bag'||isEditing();
   find('summary b').textContent=t('食材包包','Ingredients Pocket');
   find('.cx-bag-head p').textContent=t('未知库存留空','Leave unknown counts blank');
   filter();totals();
 }
 panel.addEventListener('input',e=>{
   if(e.target===query){filter();return}
   if(outcome!=='conflict')outcome='';
   totals();
 });
 panel.addEventListener('reset',e=>{
   e.preventDefault();
   // Never replace a draft when a different tab writes. Reload only when
   // the user explicitly discards their edits, including filtered-out rows.
   let refreshed=false;
   try{
     if(!BoxStore.current)refreshed=BoxStore.reload();
   }catch{outcome='error';feedback();return}
   load();totals();
   if(refreshed)Box.applied();
 });
 panel.addEventListener('submit',e=>{
   e.preventDefault();
   const invalid=fields.find(el=>!el.validity.valid);
   if(invalid){
     query.value='';filter();invalid.focus();invalid.reportValidity();return;
   }
   if(!isEditing())return;
   if(baseline!==snapshot()||outcome==='conflict'){feedback();return}
   try{
     const inventory=Object.fromEntries(fields.filter(el=>el.value!=='').map(el=>[el.name,el.valueAsNumber]));
     // BoxStore validates, backs up, checks for other tabs and schedules the
     // same encrypted sync as other Box edits when this device is paired.
     BoxStore.replace({...BoxStore.live,inventory,date:BoxStore.today()});
   }catch(err){
     outcome=err.message.startsWith('Another tab')?'conflict':'error';
     feedback();return;
   }
   load();outcome='saved';totals();
   Box.applied();
 });
 window.addEventListener('storage',e=>{
   if((e.key===BoxStore.key||e.key===null)&&isEditing()){
     outcome='conflict';feedback();
   }
 });
 window.BoxSync?.subscribe(sync=>{if(panel.isConnected)feedback(sync)});
 // The language switch is handled by app.js on document.
 window.addEventListener('click',e=>{if(e.target.closest('[data-action=lang]'))mount()});
 // app.js may have already localized a direct Ingredients visit.
 mount();
 if(panel.isConnected)localize();
 return Object.freeze({isEditing,mount});
})();
