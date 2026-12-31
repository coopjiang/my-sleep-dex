// Offline controls: exercise the real UI and translation scripts with in-memory events.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=file=>fs.readFileSync(__dirname+'/../'+file+'.js','utf8');

function page(initial={},lang='en'){
 const calls=[],downloads=[],urls=[];
 let listener,scans=0;
 const state={provider:'relay',preview:true,phase:'off',connected:false,lastSync:0,autoSync:true,...initial};
 function publish(changes){Object.assign(state,changes);listener(state)}
 const BoxSync={
   getState:()=>state,subscribe:f=>{listener=f},
   create:async input=>calls.push(['create',{...input}]),
   join:async input=>calls.push(['join',{...input}]),
   pairingCode:async()=>{calls.push(['pair']);return 'sample-pairing-code'},
   sync:async()=>calls.push(['sync']),
   setAutoSync:autoSync=>{calls.push(['auto',autoSync]);publish({autoSync})},
   resolve:async side=>calls.push(['resolve',side]),
   disconnect:async()=>calls.push(['disconnect']),
   remoteBackup:()=>new Blob(['{}'])
 };
 class Element {
   constructor(tag){
     this.tag=tag;this.children=[];this.dataset={};this.attr={};this.listeners={};
     this.hidden=false;this.value=this.defaultValue='';
   }
   addEventListener(type,f){(this.listeners[type]??=new Set()).add(f)}
   removeEventListener(type,f){this.listeners[type]?.delete(f)}
   async emit(type,target=this){
     for(const f of this.listeners[type]||[])await f({target,preventDefault(){}});
   }
   setAttribute(name,value){(this.attr[name]??={}).value=value}
   getAttribute(name){return this.attr[name]?.value}
   hasAttribute(name){return Object.hasOwn(this.attr,name)}
   getAttributeNode(name){return this.attr[name]}
   append(child){this.children.push(child);child.parent=this}
   before(child){this.parent.children.splice(this.parent.children.indexOf(this),0,child);child.parent=this.parent}
   remove(){this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null}
   get isConnected(){return this===document||!!this.parent?.isConnected}
   set textContent(value){this.firstChild=value?{nodeValue:value,parentElement:this}:null}
   get textContent(){return (this.firstChild?.nodeValue||'')+this.children.map(c=>c.textContent).join('')}
   get all(){return this.children.flatMap(c=>[c,...c.all])}
   matches(sel){
     return sel.split(',').some(q=>q===this.tag||q==='#'+this.id||
       (q.startsWith('.')&&this.className?.split(' ').includes(q.slice(1)))||
       (q==='[title]'&&this.hasAttribute('title'))||
       (q==='[hidden]'&&this.hidden)||(q==='dialog[open]'&&this.tag==='dialog'&&this.open)||
       (q==='[data-sync-panel]'&&this.id==='sync-panel')||
       (q==='button[data-sync]'&&!!this.dataset.sync)||(q==='[data-sync="'+this.dataset.sync+'"]')||
       (q==='button[data-box]'&&!!this.dataset.box));
   }
   closest(sel){return this.matches(sel)?this:this.parent?.closest(sel)}
   contains(node){return node===this||this.all.includes(node)}
   querySelectorAll(sel){return this.all.filter(c=>c.matches(sel))}
   querySelector(sel){return this.querySelectorAll(sel)[0]}
   focus(){document.activeElement=this}
   select(){this.selected=true}
   reportValidity(){return this.querySelectorAll('input').every(i=>i.disabled||!i.required||i.value)}
   close(){this.open=false;return this.emit('close')}
   click(){downloads.push([this.href,this.download])}
 }
 const document=new Element('document');
 const append=(parent,tag,id)=>{const node=new Element(tag);node.id=id;parent.append(node);return node};
 const body=document.body=append(document,'body');
 document.documentElement={};body.dataset.page='box';
 document.createElement=tag=>new Element(tag);
 document.createTreeWalker=()=>{
   scans++;
   const textNodes=body.all.map(n=>n.firstChild).filter(Boolean);
   return {nextNode:()=>textNodes.shift()};
 };
 const header=append(body,'header');
 const about=append(header,'button','about'),switcher=append(header,'span','switcher');
 const tools=append(body,'section','tools'),modal=append(body,'dialog');
 const ctx=vm.createContext({
   BoxSync,document,tools,NodeFilter:{SHOW_TEXT:4},state:{page:'box'},tabs:{box:['Box']},
   localStorage:{getItem:()=>lang},addEventListener:(...args)=>document.addEventListener(...args),
   navigator:{clipboard:{writeText:async value=>calls.push(['copy',value])}},
   URL:{createObjectURL(blob){assert.ok(blob instanceof Blob);return 'blob:fixture'},revokeObjectURL:url=>urls.push(url)},
   setTimeout:f=>f(),show(title,html){
     assert.equal(title,'Box sync');
     assert.equal(html,'<section id="sync-panel" data-sync-panel></section>');
     for(const child of [...modal.children])child.remove();
     modal.open=true;
     append(modal,'section','sync-panel');
   }
 });
 ctx.window=ctx;
 const load=file=>vm.runInContext(source(file),ctx);
 for(const file of ['translate','box-zh','sync-ui'])load(file);
 const ui=ctx.BoxSyncUI;
 ui.mount(switcher);
 const find=sel=>document.querySelector(sel);
 const button=name=>find('[data-sync="'+name+'"]');
 const field=name=>find('#sync-'+name);
 const click=name=>find('[data-sync-panel]').emit('click',button(name));
 const submit=async()=>{await find('form').emit('submit');await new Promise(r=>setImmediate(r))};
 return {ui,ctx,document,modal,body,header,about,switcher,tools,load,append,BoxSync,publish,calls,downloads,urls,
   click,button,find,field,submit,scans:()=>scans};
}

test('all eight phases have distinct cloud marks in the header and dialog, with localized status',()=>{
 const t=page();
 const button=t.button('open');
 t.ui.open();
 const drawings=new Set();
 for(const [phase,label] of Object.entries({loading:'Checking…',off:'Off',manual:'Manual',
   pending:'Changes pending',syncing:'Syncing…',synced:'Synced',conflict:'Needs review',error:'Sync paused'})){
   t.publish({phase});
   const art=button.querySelector('.sync-cloud');
   assert.equal(art.getAttribute('aria-hidden'),'true');
   assert.equal(art.innerHTML,t.modal.querySelector('.sync-cloud').innerHTML);
   assert.equal(button.querySelector('.sync-caption').textContent,label);
   assert.equal(button.getAttribute('title'),'Box sync · '+label);
   drawings.add(art.innerHTML);
 }
 assert.equal(drawings.size,8);
 vm.runInContext("lang='zh';localize()",t.ctx);
 assert.equal(button.getAttribute('title'),'宝可梦盒同步 · 同步已暂停');
 t.publish({phase:'synced'});
 assert.equal(button.getAttribute('title'),'宝可梦盒同步 · 已同步');
 assert.equal(t.modal.querySelector('.sync-caption').textContent,'已同步');
 vm.runInContext("lang='en';localize()",t.ctx);
 assert.equal(button.getAttribute('title'),'Box sync · Synced');
 t.publish({phase:'unexpected'});
 assert.equal(button.getAttribute('title'),'Box sync · Sync paused');
 assert.deepEqual(t.calls,[]);
});

test('no provider or network hides permission fields, retries, and leaves an offline-first Box usable',async()=>{
 const t=page({provider:null,phase:'loading'});
 t.ui.mount(t.switcher);
 assert.equal(t.body.querySelectorAll('.sync-home').length,1);
 assert.deepEqual(t.header.children,[t.about,t.button('open'),t.switcher]);
 assert.equal(t.button('open').getAttribute('aria-haspopup'),'dialog');
 assert.equal(t.ui.enabled(),false);
 await t.button('open').emit('click');
 assert.ok(t.find('form').hidden&&t.button('retry').hidden);
 t.publish({phase:'error',error:'offline'});
 assert.ok(t.find('form').hidden&&!t.button('retry').hidden);
 await t.submit();
 assert.deepEqual(t.calls,[]);
 await t.click('retry');
 t.publish({phase:'off',provider:'relay'});
 assert.ok(!t.find('form').hidden&&t.button('retry').hidden);
 assert.ok(t.field('key').disabled);
 await t.submit();
 assert.deepEqual(t.calls,[['sync'],['create',{}]]);
 t.publish({preview:false});
 await t.submit();
 assert.equal(t.calls.length,2);
 t.field('key').value=' demo ';
 await t.submit();
 assert.deepEqual(t.calls.at(-1),['create',{key:'demo'}]);
 await t.click('join');
 t.field('code').value=' demo-code ';
 await t.submit();
 assert.deepEqual(t.calls.at(-1),['join',{code:'demo-code'}]);
 await t.modal.close();
 assert.equal(t.field('key').value+t.field('code').value,'');
});

test('GitHub credentials are masked, supplied per device and never copied with the pairing code',async()=>{
 const t=page({provider:'github',preview:false});
 t.ui.open();
 const token=t.field('token'),code=t.field('code'),repo=t.field('repo');
 for(const input of [token,code,t.field('key')]){
   assert.equal(input.type,'password');
   assert.ok(!input.value&&!input.name);
 }
 assert.match(t.modal.textContent,/Contents read and write/);
 token.value='fixture-token';repo.value='owner/fixture';token.focus();
 t.publish({phase:'off'});
 assert.equal(t.document.activeElement,token);
 await t.submit();
 assert.deepEqual(t.calls,[['create',{repo:'owner/fixture',token:'fixture-token'}]]);
 await t.click('join');
 assert.ok(repo.disabled);
 code.value='fixture-code';
 await t.submit();
 assert.deepEqual(t.calls.at(-1),['join',{code:'fixture-code',token:'fixture-token'}]);
 t.publish({phase:'synced',connected:true,lastSync:1800000000000,repo:repo.value});
 assert.ok(t.ui.enabled());
 assert.equal(token.value+code.value+repo.value,'');
 assert.doesNotMatch(t.modal.textContent,/fixture-token|fixture-code/);
 assert.equal(t.calls.length,2);
 const revealed=t.field('pairing');
 assert.equal(revealed.value,'');
 await t.click('reveal');
 assert.equal(revealed.value,'sample-pairing-code');
 await t.click('copy');
 assert.deepEqual(t.calls.at(-1),['copy','sample-pairing-code']);
 t.ctx.navigator.clipboard=null;
 await t.click('copy');
 assert.ok(revealed.selected);
 t.document.hidden=true;
 await t.document.emit('visibilitychange');
 assert.equal(revealed.value,'');
 t.document.hidden=false;
 t.BoxSync.pairingCode=async()=>'github_pat_invalid-fixture';
 await t.click('reveal');
 assert.equal(revealed.value,'');
 assert.doesNotMatch(t.modal.textContent,/invalid-fixture/);
 let finish;
 t.BoxSync.pairingCode=()=>new Promise(done=>{finish=done});
 const pending=t.click('reveal');
 await t.modal.close();
 finish('late-code');
 await pending;
 assert.equal(revealed.value,'');
});

test('the fixed header shows sync status and the dialog controls auto-sync without blocking manual sync',async()=>{
 const t=page({},'zh');
 assert.equal(t.button('auto'),undefined);
 await t.button('open').emit('click');
 const toggle=t.button('auto');
 assert.equal(toggle.hidden,true);
 t.publish({connected:true,phase:'syncing'});
 assert.equal(toggle.hidden,false);
 assert.equal(toggle.getAttribute('role'),'switch');
 assert.equal(toggle.getAttribute('aria-checked'),'true');
 assert.equal(toggle.textContent,'自动同步');
 await toggle.emit('click');
 assert.equal(t.modal.open,true);
 assert.equal(t.ui.enabled(),false);
 await t.modal.close();
 t.ui.open();
 const control=t.modal.querySelector('.sync-auto');
 assert.equal(control.getAttribute('aria-checked'),'false');
 t.publish({phase:'manual'});
 assert.equal(t.button('open').querySelector('.sync-status').dataset.phase,'manual');
 assert.match(t.modal.textContent,/修改只保存在本机/);
 await t.click('sync');
 assert.equal(control.getAttribute('aria-checked'),'false');
 vm.runInContext("lang='en';localize()",t.ctx);
 assert.equal(control.textContent,'Auto-sync');
 assert.match(t.button('open').textContent,/Box sync/);
 await control.emit('click');
 assert.equal(t.ui.enabled(),true);
 assert.equal(control.getAttribute('aria-checked'),'true');
 assert.deepEqual(t.calls,[['auto',false],['sync'],['auto',true]]);
});

test('background sync preserves focus and clears stale errors without re-translating the page',async()=>{
 const t=page({connected:true,phase:'synced'},'zh');
 t.ui.open();
 const b=t.button('sync');
 b.focus();
 assert.equal(b.textContent,'立即同步');
 t.BoxSync.sync=async()=>{t.publish({phase:'error',error:'offline'});throw Error('offline')};
 await t.click('sync');
 assert.equal(b.textContent,'重试');
 assert.match(t.find('.sync-error').textContent,/网络/);
 t.publish({phase:'syncing'});
 assert.equal(t.document.activeElement,b);
 t.publish({phase:'synced'});
 assert.ok(t.find('.sync-error').hidden);
 assert.equal(t.document.activeElement,b);
 assert.equal(t.scans(),0);
 vm.runInContext("lang='en';localize()",t.ctx);
 assert.equal(b.textContent,'Sync now');
 assert.equal(t.button('reveal').textContent,'Show pairing code');
 t.BoxSync.sync=async()=>{throw Error('secret-should-not-appear')};
 await t.click('sync');
 assert.doesNotMatch(t.modal.textContent,/secret-should-not-appear/);
 await t.modal.close();
 t.body.dataset.page='dex';
 t.publish({phase:'synced'});
 assert.equal(t.scans(),1);
});

test('sync scope distinguishes GitHub data from relay-only Box sync in both languages',async()=>{
 const t=page({provider:'github',preview:false,connected:true,phase:'synced'});
 t.ui.open();
 const scope=t.find('.sync-scope');
 assert.match(scope.textContent,/Only changed categories sync/);
 assert.match(scope.textContent,/Pokémon and Date Met, Candy, Friendship Levels, Ingredients Pocket and cooking settings are stored separately/);
 assert.match(scope.textContent,/dish levels, Area Bonuses and pot capacity/);
 assert.match(scope.textContent,/Box ratings and favorites sync both ways. Historical ratings are read-only/);
 assert.doesNotMatch(scope.textContent,/\.enc/);
 assert.doesNotMatch(scope.textContent,/training tasks|teams|ingredient yields|plans|notes/i);
 assert.match(scope.textContent,/Language, filters and undo history stay on this device/);
 await t.click('disconnect');
 assert.match(t.find('.sync-confirm').textContent,/remove sync credentials and encrypted rating caches/);
 assert.match(t.find('.sync-confirm').textContent,/local Box, favorites and all cloud files will be kept/);
 vm.runInContext("lang='zh';localize()",t.ctx);
 assert.match(scope.textContent,/相遇的日子/);
 assert.match(scope.textContent,/料理等级、营地奖励和锅子容量/);
 assert.match(scope.textContent,/只同步有变化的类别/);
 assert.match(scope.textContent,/宝可梦盒评分和收藏双向同步。历史评分只读/);
 assert.doesNotMatch(scope.textContent,/配队|食材产量|培养计划|任务|笔记/);
 assert.match(t.find('.sync-confirm').textContent,/移除同步凭证及加密评分缓存/);
 await t.click('cancel');
 t.publish({provider:'relay'});
 assert.doesNotMatch(scope.textContent,/\.enc/);
 assert.match(scope.textContent,/同步宝可梦、糖果、友情等级、食材包包、料理等级、营地奖励和锅子容量/);
 assert.match(scope.textContent,/收藏保留在本机/);
 assert.deepEqual(t.calls,[]);
});

test('synced rating count is shown only for paired GitHub devices with a valid count',()=>{
 const t=page({provider:'github',connected:true,phase:'synced',preview:false});
 t.ui.open();
 const row=t.find('.sync-ratings');
 assert.equal(row.hidden,true);
 t.publish({ratingCount:1234});
 assert.equal(row.hidden,false);
 assert.match(row.textContent,/Rating groups synced/);
 assert.equal(row.querySelector('b').textContent,'1,234');
 t.publish({phase:'error',error:'ratings'});
 assert.equal(row.hidden,true);
 assert.match(t.find('.sync-error').textContent,/Box synced\. Could not verify the encrypted ratings/);
 vm.runInContext("lang='zh';localize()",t.ctx);
 assert.match(t.find('.sync-error').textContent,/宝可梦盒已同步。加密评分未通过验证/);
 t.publish({phase:'error',error:'ratingsModel'});
 assert.ok(row.hidden);
 assert.match(t.find('.sync-error').textContent,/不支持云端的评分版本/);
 t.publish({phase:'synced',error:''});
 assert.match(row.textContent,/已同步评分组数/);
 t.publish({ratingCount:45});
 assert.equal(row.querySelector('b').textContent,'45');
 for(const ratingCount of [0,-1,1.5,'unsafe',null,undefined]){
   t.publish({ratingCount});
   assert.ok(row.hidden);
   assert.equal(row.querySelector('b').textContent,'');
 }
 t.publish({ratingCount:52,connected:false});
 assert.ok(row.hidden);
 t.publish({connected:true,provider:'relay'});
 assert.ok(row.hidden);
});

test('cooking conflicts translate names independently of each device’s levels, bonuses and pot sizes',()=>{
 const local={details:['Fancy Apple Curry · Lv. 25','Cyan Beach · +70%','Pot Capacity · 74']};
 const remote={details:['Fancy Apple Curry · Lv. 1','Cyan Beach · +0%','Pot Capacity · 87']};
 const t=page({connected:true,phase:'conflict',local,remote});
 t.ui.open();
 assert.match(t.modal.textContent,/Fancy Apple Curry · Lv\. 25/);
 vm.runInContext("Object.assign(uiText,{'Fancy Apple Curry':'特选苹果咖喱','Cyan Beach':'天青沙滩','Pot Capacity':'锅子容量'});lang='zh';localize()",t.ctx);
 assert.deepEqual(t.modal.querySelectorAll('li').filter(el=>!el.hidden).map(el=>el.textContent),[
   '特选苹果咖喱 · Lv. 25','天青沙滩 · +70%','锅子容量 · 74',
   '特选苹果咖喱 · Lv. 1','天青沙滩 · +0%','锅子容量 · 87'
 ]);
});

test('conflicts show differing details, offer both backups and require a fresh explicit choice',async()=>{
 const local={date:'2026-01-01',count:1,candy:0,inventory:2,friendship:4,details:['#001 Bulbasaur · Lv. 10']};
 const remote={...local,details:['#001 Bulbasaur · Lv. 12','<img>','third','extra']};
 const t=page({connected:true,phase:'conflict',local,remote});
 t.ui.open();
 assert.deepEqual(t.modal.querySelectorAll('dd').map(e=>e.textContent),['2026-01-01','1','0','4','2','2026-01-01','1','0','4','2']);
 assert.match(t.modal.textContent,/Lv. 10/);
 assert.match(t.modal.textContent,/backups are unencrypted/);
 assert.equal(t.button('local').textContent,'Upload this Box');
 assert.equal(t.button('remote').textContent,'Use cloud Box');
 assert.match(t.modal.textContent,/Lv. 12<img>third/);
 assert.doesNotMatch(t.modal.textContent,/extra/);
 assert.equal(t.button('backup').dataset.box,'export');
 await t.click('remote-backup');
 assert.deepEqual(t.downloads,[['blob:fixture','my-sleep-dex-cloud.json']]);
 assert.deepEqual(t.urls,['blob:fixture']);
 await t.click('local');
 assert.equal(t.button('approve').textContent,'Replace cloud copy');
 await t.click('cancel');
 assert.equal(t.document.activeElement,t.button('local'));
 await t.click('remote');
 t.publish({remote:{...remote,details:['#001 Bulbasaur · Lv. 13']}});
 assert.ok(t.find('.sync-confirm').hidden);
 await t.click('approve');
 assert.deepEqual(t.calls,[]);
 await t.click('remote');
 assert.equal(t.button('approve').textContent,'Replace device Box');
 await t.click('approve');
 assert.deepEqual(t.calls,[['resolve','remote']]);
 await t.click('local');
 await t.click('approve');
 assert.deepEqual(t.calls.at(-1),['resolve','local']);
 t.publish({phase:'synced'});
 await t.click('disconnect');
 assert.match(t.find('.sync-confirm').textContent,/both be kept/);
 await t.click('cancel');
 assert.equal(t.calls.length,2);
 await t.click('disconnect');
 await t.click('approve');
 assert.deepEqual(t.calls.at(-1),['disconnect']);
});

test('Box allows remote refresh in sync controls but defers for open editors and a dirty Bag',async()=>{
 const t=page(),{ctx,body,modal}=t;
 let refreshes=0;
 Object.assign(ctx,{BoxStore:{live:{pokemon:[]},history:[]},BOX_ART:{},Production:{skills:[]},
   toolbar(){refreshes++},render(){},location:{hash:'#box'},icon:()=>'',search:()=>'',
   Ratings:{sorts:()=>({}),preview:()=>false},$:()=>({})});
 t.load('box');
 ctx.Box.toolbar();
 assert.equal(body.querySelectorAll('.sync-home').length,1);
 const bag=t.append(body,'form','bag-form'),input=t.append(bag,'input');
 input.focus();
 assert.ok(ctx.Box.isEditing());
 input.value='0';body.focus();
 assert.ok(ctx.Box.isEditing());
 input.value='';
 assert.ok(!ctx.Box.isEditing());
 modal.open=true;
 assert.ok(ctx.Box.isEditing());
 t.ui.open();
 const active=t.field('code');
 active.focus();
 assert.ok(!ctx.Box.isEditing());
 ctx.Box.applied();
 assert.equal(refreshes,1);
 assert.equal(t.document.activeElement,active);
 body.dataset.page='teams';
 ctx.Box.applied();
 assert.equal(refreshes,2);
 assert.equal(t.document.activeElement,active);
 await t.modal.close();
 let markup='';
 ctx.show=(title,html)=>{markup=html};
 const transfer=t.append(body,'button');
 transfer.dataset.box='io';
 await t.document.emit('click',transfer);
 assert.match(markup,/data-box="sync"/);
 ctx.BoxSyncUI=undefined;
 ctx.Box.toolbar();
 await t.document.emit('click',transfer);
 assert.doesNotMatch(markup,/data-box="sync"/);
});

test('an unsaved Ingredients draft protects the Box even when the user has navigated away',()=>{
 const {ctx}=page();
 Object.assign(ctx,{BoxStore:{live:{pokemon:[]}},BOX_ART:{},Production:{skills:[]},IngredientBag:{isEditing:()=>true}});
 vm.runInContext(fs.readFileSync(require.resolve('../box.js'),'utf8'),ctx);
 assert.equal(ctx.Box.isEditing(),true);
 ctx.IngredientBag.isEditing=()=>false;
 assert.equal(ctx.Box.isEditing(),false);
});

test('a confirmed category conflict keeps independent changes and labels the scope in both languages',async()=>{
 const t=page({provider:'github',connected:true,phase:'conflict',mergeConflict:true,
   local:{details:['Pot Capacity · 68']},remote:{details:['Pot Capacity · 72']}});
 t.ui.open();
 assert.equal(t.button('local').textContent,'Use device');
 assert.equal(t.button('remote').textContent,'Use cloud');
 assert.match(t.modal.textContent,/Other changes will be merged/);
 await t.click('remote');
 assert.equal(t.button('approve').textContent,'Merge changes');
 vm.runInContext("lang='zh';localize()",t.ctx);
 assert.match(t.find('.sync-confirm').textContent,/所有冲突都采用云端版本吗/);
 assert.equal(t.button('approve').textContent,'合并更改');
 await t.click('approve');
 assert.deepEqual(t.calls,[['resolve','remote']]);
});
