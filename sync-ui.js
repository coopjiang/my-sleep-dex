// Box sync controls. Only the sync engine handles transport and credential storage.
(()=>{
 'use strict';
 const api=window.BoxSync;
 if(!api)return;
 const labels={loading:'Checking…',off:'Off',manual:'Manual',syncing:'Syncing…',synced:'Synced',pending:'Changes pending',conflict:'Needs review',error:'Sync paused'};
 // Keep the silhouette still. The mark inside the cloud also distinguishes
 // states when color or animation isn't available.
 const marks={
   off:'<path d="M4 3.5 22 22.5" stroke-width="2.3"/>',
   loading:'<g fill="currentColor" stroke="none"><circle cx="8.5" cy="13" r="1.35"/><circle cx="13" cy="13" r="1.35"/><circle cx="17.5" cy="13" r="1.35"/></g>',
   manual:'<path d="M13 17V9m-3.6 3.6L13 9l3.6 3.6"/>',
   pending:'<circle cx="13" cy="13" r="5" stroke-width="1.65"/><path d="M13 10.4V13l1.9 1.2" stroke-width="1.55"/>',
   syncing:'<path d="M8.4 11.6a4.9 4.9 0 0 1 9-1L18 12m0-3.5V12h-3.5M17.6 14.4a4.9 4.9 0 0 1-9 1L8 14m0 3.5V14h3.5" stroke-width="1.7"/>',
   synced:'<path d="m8.5 13 3.1 3.2 6.2-6.5" stroke-width="2.35"/>',
   conflict:'<path d="M13 18v-3L8.5 10m0 3.4V10H12m1 5 4.5-5m-3.5 0h3.5v3.4" stroke-width="1.8"/>',
   error:'<path d="M13 8.8v5.1m0 3.2v.05" stroke-width="2.5"/>'
 };
 const cloud=key=>`<svg viewBox="0 0 26 26" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
   <path d="M7 21a5.75 5.75 0 0 1-1-11.4 7.5 7.5 0 0 1 14.7.4A5.6 5.6 0 0 1 19.5 21Z" fill="currentColor" fill-opacity=".09"/>
   <g class="sync-mark">${marks[key]}</g>
 </svg>`;
 const errors={
   offline:'Cannot reach sync storage. Check your connection and try again.',
   auth:'Access denied. Check the access code or token and its permissions.',
   private:'Use a separate private repository. Public repositories cannot be used for sync.',
   key:'Check the pairing code. This device could not unlock the cloud copy.',
   storage:'Browser storage is unavailable. Allow site data and check the available space.',
   invalid:'Could not verify the sync data. Check your details and try again.',
   ratings:'Box synced. Could not verify the encrypted ratings. Refresh the page and try again.',
   ratingsModel:'Box synced. This app cannot read the cloud rating version. Cloud ratings were left unchanged.',
   missing:'Cloud copy not found. Check the pairing code and storage access.',
   exists:'A cloud copy already exists. Connect with its pairing code.',
   stale:'The Box changed during sync. Sync again before choosing a version.',
   tooLarge:'This Box exceeds the sync size limit. Download a backup before reducing it.',
   unsupported:'Sync needs a secure connection and a browser with encryption support.',
   rate:'Too many requests. Wait a few minutes before trying again.',
   busy:'Finish editing or save your Ingredients Pocket before syncing.'
 };
 const message=code=>Object.hasOwn(errors,code)?errors[code]:errors.invalid;
 const phase=s=>Object.hasOwn(labels,s.phase)?s.phase:'error';
 const stamp=value=>{
   if(!Number.isFinite(value)||value<=0)return 'Never';
   const d=new Date(value);
   if(!Number.isFinite(d.getTime()))return 'Never';
   const two=n=>String(n).padStart(2,'0');
   return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())+' '+two(d.getHours())+':'+two(d.getMinutes());
 };
 const source=new WeakMap();
 // Translate only changed labels. Retain the English source for translate.js when
 // the page language changes, without rescanning the entire Box on every poll.
 function text(node,value){
   if(source.get(node)===value)return;
   source.set(node,value);
   node.textContent=typeof tr==='function'?tr(value):value;
   if(node.firstChild&&typeof originals!=='undefined')originals.set(node.firstChild,value);
 }
 function el(parent,tag,cls='',label){
   const node=document.createElement(tag);
   if(cls)node.className=cls;
   if(label!=null)text(node,label);
   if(parent)parent.append(node);
   return node;
 }
 function button(parent,action,label,cls='btn'){
   const b=el(parent,'button',cls,label);
   b.type='button';b.dataset.sync=action;
   return b;
 }
 function field(parent,id,label,secret=true){
   const wrap=el(parent,'label','sync-field');
   el(wrap,'span','',label);
   const input=el(wrap,'input');
   input.id='sync-'+id;input.type=secret?'password':'text';
   input.autocomplete='off';input.spellcheck=false;
   input.setAttribute('autocorrect','off');input.setAttribute('autocapitalize','none');
   // No name attribute: secrets never become URL parameters, even without JS.
   return {wrap,input,show(active){
     wrap.hidden=!active;input.disabled=!active;input.required=active;
   }};
 }
 function badge(parent){
   const node=el(parent,'span','sync-status');
   node.setAttribute('role','status');
   const art=el(node,'span','sync-cloud');
   art.setAttribute('aria-hidden','true');
   const caption=el(node,'span','sync-caption');
   return s=>{
     const key=phase(s);
     if(node.dataset.phase===key)return;
     node.dataset.phase=key;
     art.innerHTML=cloud(key);
     text(caption,labels[key]);
     if(parent===home){
       const title='Box sync · '+labels[key];
       parent.setAttribute('title',tr(title));
       // Preserve the new English source across subsequent language changes.
       const attr=parent.getAttributeNode?.('title');
       if(attr)originals.set(attr,title);
     }
   };
 }

 function autoSwitch(parent){
   const toggle=button(parent,'auto',null,'sync-auto');
   toggle.setAttribute('role','switch');
   el(toggle,'span','','Auto-sync');
   el(toggle,'i').setAttribute('aria-hidden','true');
   toggle.addEventListener('click',()=>{
     if(toggle.getAttribute('aria-disabled')==='true')return;
     try{api.setAutoSync(!api.getState().autoSync)}
     catch{open('storage')}
   });
   return s=>{
     toggle.hidden=!s.connected;
     toggle.setAttribute('aria-checked',String(s.autoSync!==false));
   };
 }
 let home,panel;
 function mount(switcher){
   if(home?.isConnected)return;
   home=button(null,'open',null,'sync-home');
   home.setAttribute('aria-haspopup','dialog');
   el(home,'strong','','Box sync');
   home.update=badge(home);
   home.update(api.getState());
   home.addEventListener('click',()=>open());
   switcher.before(home);
 }
 function summary(parent,title,choice){
   const card=el(parent,'div','sync-summary');
   el(card,'strong','',title);
   const data=el(card,'dl');
   const fields={date:'Box date',count:'Pokémon',candy:'Kinds of Candy',friendship:'Friendship Level',inventory:'Ingredients Pocket total'};
   const nodes={};
   for(const [key,label] of Object.entries(fields)){
     el(data,'dt','',label);nodes[key]=el(data,'dd');
   }
   const samples=el(card,'ul','sync-samples');
   const rows=Array.from({length:3},()=>{
     const row=el(samples,'li');
     return {row,name:el(row,'span'),detail:el(row,'span')};
   });
   const select=button(card,choice);
   return (info,merge)=>{
     text(select,merge?(choice==='local'?'Use device':'Use cloud'):(choice==='local'?'Upload this Box':'Use cloud Box'));
     for(const [key,node] of Object.entries(nodes)){
       const n=info?.[key];
       const valid=key==='date'?typeof n==='string'&&/^\d{4}-\d\d-\d\d$/.test(n):Number.isSafeInteger(n)&&n>=0;
       text(node,valid?String(n):'—');
     }
     const details=Array.isArray(info?.details)?info.details:[];
     rows.forEach(({row,name,detail},i)=>{
       const value=typeof details[i]==='string'?details[i]:'';
       // Keep recipe and area names translatable independently of the number.
       const sep=value.indexOf(' · ');
       row.hidden=!value;
       text(name,sep<0?value:value.slice(0,sep));
       text(detail,sep<0?'':value.slice(sep));
     });
     samples.hidden=rows.every(({row})=>row.hidden);
   };
 }
 function downloadRemote(){
   const blob=api.remoteBackup();
   if(!blob)throw Error('stale');
   const link=el(null,'a');
   link.download='my-sleep-dex-cloud.json';
   const url=URL.createObjectURL(blob);
   try{link.href=url;document.body.append(link);link.click()}
   finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),5000)}
 }
 function open(initialError=''){
   panel?.dispose();
   // The existing modal shell receives fixed markup only. All data goes into DOM properties.
   show('Box sync','<section id="sync-panel" data-sync-panel></section>');
   const root=document.querySelector('[data-sync-panel]'),modal=root.closest('dialog');
   const alive=()=>panel?.root===root&&root.isConnected&&modal.open;
   let mode='create',working=false,failure=initialError,choice='',reviewed='',visible=false;
   const statusLine=el(root,'div','sync-line');
   statusLine.tabIndex=-1;
   const provider=el(statusLine,'strong');
   const status=badge(statusLine);
   const error=el(root,'p','sync-error');error.setAttribute('role','alert');
   const intro=el(root,'p');
   const retry=button(root,'retry','Try again','btn primary');
   const form=el(root,'form','sync-stack');
   form.autocomplete='off';
   const tabs=el(form,'div','seg sync-tabs');
   const create=button(tabs,'create','Create new',''),join=button(tabs,'join','Pair device','');
   const githubInfo=el(form,'p','','Use a separate private GitHub repository. On each device, enter a fine-grained token (github_pat_) limited to that repository with Contents read and write.');
   const repo=field(form,'repo','Private repository',false);
   repo.input.placeholder='owner/repo';
   const key=field(form,'key','Service access code');
   const code=field(form,'code','Pairing code');
   const codeHint=el(form,'small','','On your paired device, open Box sync and choose Show pairing code.');
   const token=field(form,'token','Fine-grained token');
   const tokenHint=el(form,'small','','Enter the token only on this device. Never share it in chat. The pairing code does not contain it.');
   const createHint=el(form,'small','','Create an encrypted cloud copy, then use the pairing code to connect another device.');
   const submit=button(form,'connect','Create and sync','btn primary');
   submit.type='submit';
   const connected=el(root,'div','sync-stack');
   const repoName=el(connected,'b','sync-repo');
   const last=el(connected,'div','sync-line');
   el(last,'span','','Last synced');
   const when=el(last,'b');
   const ratings=el(connected,'small','sync-line sync-ratings');
   el(ratings,'span','','Rating groups synced');
   const ratingCount=el(ratings,'b');
   const updateAuto=autoSwitch(connected);
   const autoHint=el(connected,'small');
   const conflict=el(connected,'div','sync-stack sync-conflict');
   const conflictTitle=el(conflict,'strong'),conflictHint=el(conflict,'p');
   const summaries=el(conflict,'div','sync-summaries');
   const local=summary(summaries,'This device','local'),remote=summary(summaries,'Cloud copy','remote');
   const backups=el(conflict,'div','sync-actions sync-backups');
   const backup=button(backups,'backup','Download device backup','textBtn');
   backup.dataset.box='export';
   const download=button(backups,'remote-backup','Download cloud backup','textBtn');
   download.hidden=typeof api.remoteBackup!=='function';
   const actions=el(connected,'div','sync-actions');
   const sync=button(actions,'sync','Sync now','btn primary');
   const reveal=button(actions,'reveal','Show pairing code');
   const pairing=el(connected,'div','sync-stack sync-pairing');
   pairing.id='sync-pairing-details';
   reveal.setAttribute('aria-controls',pairing.id);
   const secret=field(pairing,'pairing','Pairing code',false);
   secret.input.readOnly=true;secret.input.dir='ltr';
   el(pairing,'small','','Keep this code private. It unlocks your Box. Store it securely to reconnect.');
   const copy=button(pairing,'copy','Copy pairing code');
   const copied=el(pairing,'small');copied.setAttribute('role','status');
   const disconnect=button(connected,'disconnect','Disconnect this device','textBtn danger');
   const confirm=el(connected,'div','sync-stack sync-confirm');
   const warning=el(confirm,'p');
   const decision=el(confirm,'div','sync-actions');
   const cancel=button(decision,'cancel','Cancel');
   const approve=button(decision,'approve','','btn primary');
   warning.id='sync-confirm-note';
   approve.setAttribute('aria-describedby',warning.id);
   const previewHint=el(root,'small','sync-tip','This preview is temporary. Download a backup before it expires.');
   const scope=el(root,'details','sync-scope');
   el(scope,'summary','','What syncs');
   const scopeBody=el(scope,'div','sync-stack');
   const boxInfo=el(scopeBody,'small');
   const cookingInfo=el(scopeBody,'small');
   const ratingsInfo=el(scopeBody,'small');
   const progressInfo=el(scopeBody,'small');
   el(scopeBody,'small','','Language, filters and undo history stay on this device.');
   const fields=[repo,key,code,token];
   const clear=()=>fields.forEach(f=>{f.input.value=''});
   function hide(){
     visible=false;secret.input.value='';pairing.hidden=true;
     text(reveal,'Show pairing code');reveal.setAttribute('aria-expanded','false');text(copied,'');
   }
   function dispose(){
     clear();hide();
     modal.removeEventListener('close',onClose);
     if(panel?.root===root)panel=null;
   }
   function onClose(){if(!modal.open||!root.isConnected)dispose()}
   const revision=s=>JSON.stringify([s.local,s.remote,s.lastSync,s.mergeConflict]);
   function update(s=api.getState()){
     if(!alive())return;
     const active=document.activeElement;
     const hadFocus=root.contains(active);
     const github=s.provider==='github',creating=mode==='create';
     const ready=github||s.provider==='relay';
     const busy=working||s.phase==='syncing'||s.phase==='loading';
     const disputed=s.phase==='conflict';
     status(s);updateAuto(s);
     text(autoHint,s.autoSync!==false?'This browser syncs on open, on return and after edits.':
       s.phase==='syncing'?'This sync will finish. Future changes stay on this device until you sync again.':
       'Changes stay on this device until you select Sync now or turn auto-sync back on.');
     text(provider,!ready?'Sync storage':github?'Private GitHub repository':s.preview?'Private preview':'Private sync service');
     const issue=failure||(s.phase==='error'?s.error||'invalid':'');
     error.hidden=!issue;text(error,issue?message(issue):'');
     form.hidden=!ready||s.connected||s.phase==='loading';
     retry.hidden=ready||s.connected||s.phase==='loading';
     intro.hidden=!ready||s.connected;
     text(intro,github?'Sync your Box, cooking settings, ratings and favorites.':
       'Sync your Box and cooking settings across paired devices.');
     scope.hidden=!ready;
     text(boxInfo,github?'Only changed categories sync. Pokémon and Date Met, Candy, Friendship Levels, Ingredients Pocket and cooking settings are stored separately.':
       'This service syncs Pokémon, Candy, Friendship Levels, Ingredients Pocket, dish levels, area bonuses and pot capacity.');
     text(cookingInfo,github?'Cooking settings include dish levels, Area Bonuses and pot capacity.':'');
     text(ratingsInfo,github?'Box ratings and favorites sync both ways. Historical ratings are read-only.':'');
     cookingInfo.hidden=ratingsInfo.hidden=!github;
     progressInfo.hidden=github;
     text(progressInfo,github?'':'Favorites stay on this device.');
     connected.hidden=!s.connected;
     create.setAttribute('aria-pressed',String(creating));join.setAttribute('aria-pressed',String(!creating));
     repo.show(github&&creating);
     key.show(ready&&!github&&creating&&!s.preview);
     token.show(github);
     code.show(!creating);
     codeHint.hidden=creating;
     githubInfo.hidden=tokenHint.hidden=!github;
     createHint.hidden=!creating;
     previewHint.hidden=!ready||!s.preview;
     text(submit,working?'Connecting…':creating?'Create and sync':'Pair and sync');
     if(s.connected)clear();
     if(!s.connected||disputed)hide();
     for(const f of fields)f.input.readOnly=working;
     const safeRepo=github&&typeof s.repo==='string'&&/^[\w.-]+\/[\w.-]+$/.test(s.repo)&&!s.repo.includes('github_pat_');
     repoName.hidden=!safeRepo;text(repoName,safeRepo?s.repo:'');
     text(when,stamp(s.lastSync));
     ratings.hidden=!s.connected||!github||s.error==='ratings'||s.error==='ratingsModel'||!Number.isSafeInteger(s.ratingCount)||s.ratingCount<1;
     text(ratingCount,ratings.hidden?'':s.ratingCount.toLocaleString('en-US'));
     conflict.hidden=!disputed;sync.hidden=disputed;reveal.hidden=disputed;
     if(disputed){
       text(conflictTitle,s.mergeConflict?'Resolve conflicting changes':'Choose which Box to keep');
       text(conflictHint,s.mergeConflict?'Choose which copy to keep for conflicting categories and settings. Other changes will be merged. Backups are unencrypted.':
         'Sync paused. Back up both copies before replacing either one. Your backups are unencrypted.');
       local(s.local,s.mergeConflict);remote(s.remote,s.mergeConflict);
     }
     text(sync,s.phase==='error'?'Try again':'Sync now');
     if(!s.connected||choice&&choice!=='disconnect'&&(!disputed||revision(s)!==reviewed))choice='';
     confirm.hidden=!choice;
     disconnect.hidden=!!choice;
     if(choice){
       text(warning,{
         local:s.mergeConflict?'Use this device’s version for all conflicts?':'Replace the cloud copy with this device’s Box? Other paired devices will also receive this version.',
         remote:s.mergeConflict?'Use the cloud version for all conflicts?':'Replace this device’s Box with the cloud copy? Unsynced local changes will be lost.',
         disconnect:github?'Disconnect and remove sync credentials and encrypted rating caches? Your local Box, favorites and all cloud files will be kept. Save your pairing code first.':
           'Disconnect and remove sync credentials from this browser? Your local Box and the cloud copy will both be kept. Save your pairing code first.'
       }[choice]);
       text(approve,choice!=='disconnect'&&s.mergeConflict?'Merge changes':{local:'Replace cloud copy',remote:'Replace device Box',disconnect:'Disconnect'}[choice]);
     }
     for(const b of root.querySelectorAll('button[data-sync]')){
       const blocked=(busy&&b.dataset.sync!=='auto'&&b!==backup&&b!==cancel&&b!==copy)||(!!choice&&b!==approve&&b!==cancel&&b!==backup&&b!==download);
       b.setAttribute('aria-disabled',String(blocked));
     }
     if(hadFocus&&active.closest('[hidden]'))statusLine.focus({preventScroll:true});
   }
   const paint=()=>update();
   async function perform(task){
     if(working)return;
     working=true;failure='';paint();
     try{await task()}
     catch(err){failure=Object.hasOwn(errors,err?.message)?err.message:'invalid'}
     finally{working=false;paint()}
   }
   form.addEventListener('submit',e=>{
     e.preventDefault();
     if(!alive()||form.hidden||submit.getAttribute('aria-disabled')==='true'||!form.reportValidity())return;
     const s=api.getState();
     if(mode==='join'){
       const args={code:code.input.value.trim()};
       if(s.provider==='github')args.token=token.input.value.trim();
       perform(()=>api.join(args));
     }else{
       const args=s.provider==='github'?{repo:repo.input.value.trim(),token:token.input.value.trim()}:s.preview?{}:{key:key.input.value.trim()};
       perform(()=>api.create(args));
     }
   });
   async function action(e){
     const b=e.target.closest('button[data-sync]');
     if(!b||!alive()||b.getAttribute('aria-disabled')==='true')return;
     const k=b.dataset.sync;
     if(k==='create'||k==='join'){
       mode=k;failure='';paint();
     }else if(k==='sync'||k==='retry'){
       await perform(()=>api.sync());
     }else if(k==='reveal'){
       if(visible){hide();paint();return}
       await perform(async()=>{
         const value=await api.pairingCode();
         if(!alive()||document.hidden||!api.getState().connected)return;
         if(!value||typeof value!=='string'||value.includes('github_pat_'))throw Error('invalid');
         secret.input.value=value;visible=true;pairing.hidden=false;
         text(reveal,'Hide pairing code');reveal.setAttribute('aria-expanded','true');
       });
     }else if(k==='copy'&&visible){
       try{
         await navigator.clipboard.writeText(secret.input.value);
         if(alive()&&visible)text(copied,'Copied');
       }catch{
         if(alive()&&visible){
           secret.input.focus();secret.input.select();text(copied,'Copy the selected code manually.');
         }
       }
       paint();
     }else if(k==='remote-backup'&&api.getState().phase==='conflict'){
       try{downloadRemote()}catch{failure='stale';paint()}
     }else if(['disconnect','local','remote'].includes(k)){
       hide();choice=k;reviewed=revision(api.getState());paint();
       cancel.focus();
     }else if(k==='cancel'){
       const previous=choice;
       choice='';paint();
       root.querySelector('[data-sync="'+previous+'"]')?.focus();
     }else if(k==='approve'&&choice){
       const target=choice,s=api.getState();
       choice='';
       if(target==='disconnect')await perform(()=>api.disconnect());
       else if(s.phase==='conflict'&&reviewed===revision(s))await perform(()=>api.resolve(target));
       else{failure='stale';paint()}
     }
   }
   root.addEventListener('click',action);
   modal.addEventListener('close',onClose);
   panel={root,update:s=>{
     if(!working)failure='';
     update(s);
   },hide,dispose};
   hide();paint();
 }
 api.subscribe(s=>{
   home?.update(s);
   panel?.update(s);
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)panel?.hide()});
 window.addEventListener('pagehide',()=>{
   if(panel?.root.isConnected)panel.root.closest('dialog')?.close();
   panel?.dispose();
 });
 window.BoxSyncUI=Object.freeze({mount,open,enabled:()=>{
   const s=api.getState();
   return s.connected&&s.autoSync!==false;
 }});
})();
