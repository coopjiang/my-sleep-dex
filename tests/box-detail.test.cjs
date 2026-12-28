// Synthetic builds exercise the draft lifecycle without running a live Box.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');

function fixture(id,extra={},phone=false){
 const events={},writes=[],stages=[],classes=[];
 const modal={dataset:{bdIndex:'0'},isConnected:true,querySelectorAll:()=>[],querySelector:()=>null,
   append(node){modal.review=node.innerHTML},setAttribute(){},insertAdjacentHTML(_,html){modal.toast=html}};
 const controls={prepend(node){modal.error=node.textContent},
   set innerHTML(html){stages.push(html)}};
 const summary={classList:{add(x){classes.push(x)}},getBoundingClientRect:()=>({top:10,bottom:100})};
 const c=vm.createContext({
   document:{addEventListener(k,f){events[k]=f},createElement:()=>({
     setAttribute(k,v){this[k]=v},addEventListener(){},showModal(){this.open=true;c.dialog.sheet=this},
     close(){this.open=false;this.closed=true;if(c.dialog.sheet===this)c.dialog.sheet=null},
     querySelector(q){if(q==='[data-discard-draft]')return {addEventListener:(_,fn)=>{this.chooseDiscard=fn}}}
   })},
   dialog:{open:true,querySelector(q){
     if(q==='.bd-discard[open]'&&!this.sheet?.className?.includes('bd-discard'))return null;
     return this.sheet;
   },getBoundingClientRect:()=>({top:0,bottom:800})},uiText:{},state:{page:'box'},lang:'zh',
   BoxStore:{live:{candy:[],pokemon:[]}},localize(){},
   $:q=>q.endsWith('.bd-summary')?summary:q.endsWith('.bd-controls')?controls:modal,
   tr:String,bookText:String,icon:()=>'',monName:n=>c.DEX.find(([key])=>key===n)[1],
   Visual:{skill:()=>'',item:()=>'',full:(id,shiny,cl)=>`<span class="${cl}" data-art="${id}" data-shiny="${shiny}"></span>`,candy:()=>''},
   setTimeout(fn,ms){if(ms<=100)queueMicrotask(fn)},
 });
 if(phone){
   const handlers={},history={state:null,pushes:0,backs:0,
     pushState(data){this.state=data;this.pushes++},
     back(){this.backs++;this.state=null;handlers.popstate()}
   };
   c.location={href:'https://example.test/#box'};
   c.history=history;
   c.matchMedia=()=>({matches:true});
   c.addEventListener=(type,fn)=>{handlers[type]=fn};
   c.innerWidth=390;
   c.handlers=handlers;
   c.document.querySelector=()=>c.dialog;
   Object.assign(c.dialog,{
     addEventListener:c.addEventListener,scrollTop:0,
     close(){this.open=false;handlers.close()}
   });
 }
 c.window=c;
 for(const name of ['dex','yields','img/box-art','production','rating-plan','ratings-view','dex-mew',
   'dex-skill-output','dex-pickers','box-output-data','box-output','box-ranks','box-skill-text','box-names','img/cooking-art','box-encounters','box-detail']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
 }
 c.BoxStore.skillCap=k=>c.BOX_OUTPUT_DATA.species[k][2];
 const p={id,...c.Production.defaults(id),nature:'Quiet',level:28,ribbon:0,mint:false,shiny:false,
   subSkills:[6,2,15,18,9],skillLevel:2,...extra};
 c.BoxStore.live.pokemon.push(p);
 c.BoxUI={
   ratingLabel(key){return ({auto:'Auto',skill:'Skill triggers'})[key]},
   ratingPreview(helper,i){
     assert.equal(i,0);
     return {p:helper,i,id,lv:70,key:'skill',label:'Skill triggers',value:'4.112',
       visible:true,pending:c.previewPR==null,pr:c.previewPR};
   },
   detailContext(i){
     const helper=c.BoxStore.live.pokemon[i];
     const run=c.BoxRanks.select(helper,70,false,'regular');
     return {p:helper,i,id,run,lv:70,key:'regular',label:'Regular total',value:run?.regular,
       visible:true,rank:5,count:10,pr:0};
   }
 };
 c.BoxPickers={active:()=>false,open(opts){c.sheet=opts}};
 c.Box={
   async saveDetail(i,original,draft,onProgress){
     assert.equal(original,c.BoxStore.live.pokemon[i]);
     writes.push(draft);
     onProgress({stage:'rating',done:2,total:5});
     if(c.fail)throw Error('Storage unavailable');
     c.BoxStore.live.pokemon[i]=draft;
     return {rated:!!c.rated};
   }
 };
 function click(action,attrs={}){
   const button={dataset:{bd:action,...attrs},getAttribute:()=>null,closest:q=>q==='[data-bd-index]'?modal:null,
     setAttribute(k,v){modal.lastAttribute=[k,v]}};
   return events.click({target:{closest:()=>button}});
 }
 function patch(field,slot,values){
   click('field',{field,slot});
   assert.equal(c.sheet.field,field);
   assert.equal(c.sheet.slot,slot);
   c.sheet.onApply(values);
 }
 c.BoxDetail.open(0);
 return {modal,c,p,writes,click,patch,stages,classes};
}

test('uses the saved form for locks and skill level and the comparison for the score',()=>{
 const {modal,writes}=fixture('26');
 assert.match(modal.innerHTML,/aria-label="PR 0"/);
 assert.match(modal.innerHTML,/对比 Lv. 70/);
 assert.equal((modal.innerHTML.match(/bd-locked/g)||[]).length,3);
 assert.match(modal.innerHTML,/bd-gold bd-locked">\s*<b>.*?Lv\. 70<\/b><span>技能等级提升 M/s);
 assert.match(modal.innerHTML,/bd-blue bd-locked">\s*<b>.*?Lv\. 50<\/b><span>技能几率提升 M/s);
 assert.match(modal.innerHTML,/bd-white bd-locked">\s*<b>.*?Lv\. 80<\/b><span>持有上限提升 S/s);
 assert.match(modal.innerHTML,/bd-skill-name">.*?<b>Lv\. 2<\/b>/s);
 assert.doesNotMatch(modal.innerHTML,/data-bd="save"|data-box="records"|bd-tip/);
 assert.match(modal.innerHTML,/data-bd="output"/);
 assert.match(modal.innerHTML,/data-bd="growth"/);
 assert.deepEqual(writes,[]);
});

test('per-card draft previews its own result, with no borrowed rank, until Update',async()=>{
 const {modal,c,p,writes,click,patch}=fixture('196');
 assert.match(modal.innerHTML,/<button type="button" data-bd-result [^>]*data-field="ratingKey"[^>]*>[^]*bd-value[^]*bd-pr[^]*bd-rating-next[^]*<\/button>\s*<div class="bd-jumps">/);
 patch('ratingKey',undefined,{ratingKey:'skill'});
 assert.equal(c.sheet.i,0);
 assert.equal(p.ratingKey,undefined);
 assert.match(modal.innerHTML,/Skill triggers[^]*bd-preview[^]*4\.112[^]*评分中/);
 assert.doesNotMatch(modal.innerHTML,/bd-rank|更新前/);
 const target={};
 c.document.querySelector=()=>target;
 c.previewPR=99;
 c.BoxDetail.update();
 assert.match(target.innerHTML,/bd-preview[^]*aria-label="PR 99"/);
 click('review');
 assert.match(modal.review,/卡片评分[^]*Auto[^]*Skill triggers/);
 assert.deepEqual(writes,[]);
 await click('save');
 assert.equal(writes[0].ratingKey,'skill');
 // The fixture's global sort forces regular total once Update closes the preview.
 assert.match(modal.innerHTML,/Regular total[^]*bd-rank[^]*aria-label="PR 0"/);
 assert.doesNotMatch(modal.innerHTML,/bd-preview/);
});

test('card rating can be undone or reset to Auto independently of other pending edits',async()=>{
 const {modal,c,p,writes,click,patch}=fixture('196',{ratingKey:'skill'});
 patch('level',undefined,{level:36});
 assert.match(modal.innerHTML,/Regular total[^]*更新前/);
 patch('ratingKey',undefined,{ratingKey:undefined});
 assert.match(modal.innerHTML,/bd-preview/);
 click('undo',{index:0});
 assert.match(modal.innerHTML,/Regular total[^]*更新前/);
 assert.doesNotMatch(modal.innerHTML,/bd-preview/);
 assert.match(modal.innerHTML,/1 处未保存/);
 patch('ratingKey',undefined,{ratingKey:undefined});
 click('discard');
 c.dialog.sheet.chooseDiscard();
 assert.equal(p.ratingKey,'skill');
 assert.equal(c.BoxDetail.busy(),false);
 assert.equal(writes.length,0);
 patch('ratingKey',undefined,{ratingKey:undefined});
 await click('save');
 assert.equal(Object.hasOwn(writes[0],'ratingKey'),false);
 assert.equal(writes[0].level,28);
});

test('editing Mew keeps its imported skill intact and waits for Update',async()=>{
 const {modal,c,p,writes,click,patch,stages,classes}=fixture('151',{ingredients:[3,6],subSkills:[6,2],mainSkill:13,skillLevel:8});
 assert.match(modal.innerHTML,/料理成功 S/);
 assert.equal((modal.innerHTML.match(/bd-empty/g)||[]).length,3);
 patch('mainSkill',undefined,{mewChoice:'best'});
 assert.match(modal.innerHTML,/自动/);
 patch('mainSkill',undefined,{mewChoice:8});
 assert.match(modal.innerHTML,/活力全体疗愈 S/);
 assert.match(modal.innerHTML,/18 点活力/);
 assert.match(modal.innerHTML,/更新前/);
 assert.equal(p.mewChoice,undefined);
 assert.deepEqual(writes,[]);
 assert.equal(c.BoxDetail.busy(),true);
 assert.equal(c.BoxDetail.canLeave(),false);
 c.dialog.sheet.close();
 c.rated=true;
 const saving=click('save');
 await click('save');
 await saving;
 assert.equal(writes.length,1);
 assert.equal(writes[0].mainSkill,13);
 assert.equal(writes[0].mewChoice,8);
 assert.ok(stages.some(s=>s.includes('2 / 5 · 40%')));
 assert.equal(c.BoxDetail.busy(),false);
 assert.doesNotMatch(modal.innerHTML,/更新前|data-bd="save"/);
 assert.deepEqual(classes,['bd-refreshed']);
});

test('food amounts use the exact slot, and uncommitted changes can be discarded together',()=>{
 const {c,modal,p,patch,writes,click}=fixture('196',{ingredients:[8,13,13]});
 assert.match(modal.innerHTML,/bd-slot" disabled.*?×1/);
 patch('ingredients',2,{ingredients:[8,13,8]});
 assert.match(modal.innerHTML,/Lv\. 60 哞哞鲜奶 ×4/);
 patch('subSkills',2,{subSkills:[6,2,7,18,9]});
 assert.match(modal.innerHTML,/2 处未保存/);
 click('discard');
 assert.match(modal.innerHTML,/2 处未保存/);
 assert.equal(c.dialog.sheet.role,'alertdialog');
 assert.match(modal.review,/放弃这 2 处修改？[^]*autofocus>继续编辑/);
 c.dialog.sheet.close();
 assert.ok(c.BoxDetail.busy());
 click('discard');
 c.dialog.sheet.chooseDiscard();
 assert.equal(c.dialog.open,true);
 assert.doesNotMatch(modal.innerHTML,/未保存/);
 assert.deepEqual(p.ingredients,[8,13,13]);
 assert.deepEqual(p.subSkills,[6,2,15,18,9]);
 assert.deepEqual(writes,[]);
});

test('Date Met updates the same calendar field and never flashes scores for metadata',async()=>{
 const {modal,c,patch,click,writes,classes}=fixture('196',{registeredOn:'2025-01-02'});
 patch('registeredOn',undefined,{registeredOn:'2026-01-03'});
 assert.match(modal.innerHTML,/2026年1月3日/);
 patch('registeredOn',undefined,{registeredOn:'2025-01-02'});
 assert.equal(c.BoxDetail.busy(),false);
 patch('registeredOn',undefined,{registeredOn:'2026-01-03'});
 c.fail=true;
 await click('save');
 assert.match(modal.error,/Storage unavailable/);
 assert.equal(c.BoxDetail.busy(),true);
 assert.match(modal.innerHTML,/1 处未保存/);
 c.fail=false;
 await click('save');
 assert.equal(writes.at(-1).registeredOn,'2026-01-03');
 assert.deepEqual(classes,[]);
 assert.equal(c.BoxDetail.busy(),false);
});

test('level, seed and sleep edits have direct entry points without More settings',async()=>{
 const {modal,patch,click,writes}=fixture('196',{ribbon:2,subSeeds:0});
 assert.doesNotMatch(modal.innerHTML,/data-field="extra"|bd-ribbon|更多设置/);
 assert.match(modal.innerHTML,/主技能／副技能[^]*data-field="seeds" data-slot="0"[^]*主技能种子[^]*data-field="seeds" data-slot="1"[^]*副技能种子[^]*<b>0<\/b>[^]*data-field="mainSkill"/);
 assert.match(modal.innerHTML,/相遇的日子[^]*data-field="ribbon"[^]*一起睡觉的时间[^]*Zzz<\/i>—<img src="img\/ribbon\/2\.webp"/);
 patch('level',undefined,{exp:55});
 patch('seeds',1,{mainSeeds:2,subSeeds:5});
 assert.match(modal.innerHTML,/bd-level bd-dirty/);
 assert.equal((modal.innerHTML.match(/bd-seed bd-dirty/g)||[]).length,2);
 await click('save');
 assert.equal(writes[0].exp,55);
 assert.equal(writes[0].subSeeds,5);
 assert.equal(writes[0].mainSeeds,2);
 assert.equal(writes[0].sleepMinutes,undefined);
});
test('sleep duration and matching ribbon form one undo step including when previous time was unknown',async()=>{
 for(const old of [{ribbon:1},{ribbon:1,sleepMinutes:12002}]){
   const {modal,patch,click,writes}=fixture('196',old);
   patch('ribbon',undefined,{sleepMinutes:30001,ribbon:2});
   assert.match(modal.innerHTML,/1 处未保存/);
   assert.match(modal.innerHTML,/500小时01分<img src="img\/ribbon\/2.webp"/);
   click('review');
   assert.match(modal.review,/一起睡觉的时间[^]*img\/ribbon\/1.webp[^]*500小时01分[^]*img\/ribbon\/2.webp/);
   click('undo',{index:0});
   assert.doesNotMatch(modal.innerHTML,/未保存/);
   patch('level',undefined,{exp:30});
   await click('save');
   assert.equal(writes[0].ribbon,1);
   assert.equal(writes[0].sleepMinutes,old.sleepMinutes);
 }
 const {modal,patch,click,writes}=fixture('196',{ribbon:2,sleepMinutes:30001});
 patch('ribbon',undefined,{sleepMinutes:30002});
 assert.match(modal.innerHTML,/1 处未保存/);
 await click('save');
 assert.equal(writes[0].sleepMinutes,30002);
});

test('Update accepts clearing every sub skill and Discard restores the previous build',async()=>{
 const {modal,c,p,click,patch,writes}=fixture('196');
 const empty=[null,null,null,null,null];
 patch('subSkills',0,{subSkills:empty});
 assert.equal((modal.innerHTML.match(/bd-empty/g)||[]).length,5);
 assert.match(modal.innerHTML,/5 处未保存/);
 assert.match(modal.innerHTML,/data-bd="save"/);
 click('discard');
 c.dialog.sheet.chooseDiscard();
 assert.equal(c.BoxDetail.busy(),false);
 assert.deepEqual(p.subSkills,[6,2,15,18,9]);
 assert.equal(writes.length,0);
 patch('subSkills',0,{subSkills:empty});
 await click('save');
 assert.deepEqual(writes[0].subSkills,empty);
 assert.equal(c.BoxDetail.busy(),false);
});

test('undoing one previously empty level preserves later edits and a partial import',async()=>{
 const {modal,c,p,click,patch,writes}=fixture('151',{subSkills:[6],ingredients:[3]});
 assert.doesNotMatch(modal.innerHTML,/data-field="subSkills"[^>]*disabled/);
 patch('subSkills',4,{subSkills:[6,null,null,null,9]});
 assert.match(modal.innerHTML,/1 处未保存/);
 patch('subSkills',1,{subSkills:[6,8,null,null,9]});
 click('review');
 assert.match(modal.review,/Lv\. 25/);
 assert.match(modal.review,/Lv\. 80/);
 assert.doesNotMatch(modal.review,/Lv\. (50|70)/);
 click('undo',{index:0});
 assert.match(modal.innerHTML,/1 处未保存/);
 assert.match(modal.review,/Lv\. 80/);
 assert.doesNotMatch(modal.review,/Lv\. 25/);
 assert.equal(c.BoxDetail.busy(),true);
 await click('save');
 assert.deepEqual(p.subSkills,[6]);
 assert.deepEqual(writes[0].subSkills,[6,null,null,null,9]);
});

test('undo and clearing via a second sheet preserve exact short-array length even with other edits',async()=>{
 for(const undo of [true,false]){
   const {modal,click,patch,writes}=fixture('491',{subSkills:[6,null],ingredients:[7]});
   patch('subSkills',4,{subSkills:[6,null,null,null,9]});
   if(undo)click('undo',{index:0});
   else patch('subSkills',4,{subSkills:[6,null,null,null,null]});
   assert.doesNotMatch(modal.innerHTML,/未保存|data-bd="save"/);
   patch('level',undefined,{level:36});
   await click('save');
   assert.equal(writes[0].level,36);
   assert.deepEqual(writes[0].subSkills,[6,null]);
 }
});

test('restoring a cleared skill already assigned to another position leaves no duplicates',async()=>{
 const {modal,click,patch,writes}=fixture('196',{subSkills:[6,null,15,18,9]});
 patch('subSkills',0,{subSkills:[null,6,15,18,7]});
 click('undo',{index:0});
 assert.match(modal.innerHTML,/1 处未保存/);
 await click('save');
 assert.deepEqual(writes[0].subSkills,[6,null,15,18,7]);
});

test('the encounter row follows the draft form and its lowest tier, even before Update',async()=>{
 const {modal,click,patch,writes,p,c}=fixture('246',{level:15,skillLevel:1});
 const places=()=>Array.from(modal.innerHTML.matchAll(/data-area="(\d+)"/g),m=>Number(m[1]));
 assert.deepEqual(places(),[1,3,7,10001]);
 assert.match(modal.innerHTML,/灰褐洞窟 · 普通 1/);
 assert.match(modal.innerHTML,/萌绿之岛 EX · 普通 1/);
 assert.doesNotMatch(modal.innerHTML,/bd-prior/);
 click('form',{id:'247'});
 assert.deepEqual(places(),[3,10001]);
 assert.match(modal.innerHTML,/灰褐洞窟 · 超级 1/);
 assert.match(modal.innerHTML,/bd-prior/);
 click('form',{id:'248'});
 assert.match(modal.innerHTML,/灰褐洞窟 · 大师 6/);
 assert.match(modal.innerHTML,/rank-master.png/);
 assert.doesNotMatch(modal.innerHTML,/bd-form-link bd-next/);
 assert.equal(p.id,'246');
 click('form',{id:'247'});click('form',{id:'246'});
 assert.doesNotMatch(modal.innerHTML,/bd-update/);
 patch('level',undefined,{exp:867});
 click('form',{id:'247'});click('review');
 assert.match(modal.review,/进化次数 1/);
 click('undo',{index:'0'});
 assert.deepEqual(places(),[1,3,7,10001]);
 click('form',{id:'247'});click('form',{id:'248'});
 await click('save');
 assert.equal(writes[0].timesEvolved,2);
 assert.equal(writes[0].type, c.Production.defaults('248').type);
 assert.equal(writes[0].exp,867);
 assert.equal(writes[0].skillLevel,3);
 assert.deepEqual(writes[0].ingredients,p.ingredients);
});

test('research area disclosure is local to a detail session and follows its evolving form',()=>{
 const {modal,click,c,writes}=fixture('246');
 const icons=()=>modal.innerHTML.split('class="bd-area-icons">')[1].split('class="bd-area-caption"')[0];
 assert.match(modal.innerHTML,/data-bd="areas" aria-controls="bd-area-list" aria-expanded="false"/);
 assert.equal((icons().match(/<img /g)||[]).length,4);
 assert.match(icons(),/alt="萌绿之岛 EX"><i aria-hidden="true">EX<\/i>/);
 assert.doesNotMatch(icons(),/bd-min-rank|最低评价/);
 click('areas');
 assert.deepEqual(modal.lastAttribute,['aria-expanded','true']);
 assert.equal(c.BoxDetail.busy(),false);
 click('form',{id:'247'});
 assert.match(modal.innerHTML,/aria-expanded="true"/);
 assert.equal((icons().match(/<img /g)||[]).length,2);
 click('areas');
 assert.deepEqual(modal.lastAttribute,['aria-expanded','false']);
 click('areas');
 c.BoxDetail.open(0);
 assert.match(modal.innerHTML,/aria-expanded="false"/);
 assert.equal(writes.length,0);
});

test('both arrows point out from the helper toward full, matching Shiny artwork',()=>{
 const {modal,click}=fixture('247',{shiny:true});
 const link=dir=>modal.innerHTML.split('bd-form-link bd-'+dir+'"')[1].split('</button>')[0];
 assert.match(link('prior'),/class="bd-form-art" data-art="246" data-shiny="true".*<svg/);
 assert.match(link('next'),/<svg.*class="bd-form-art" data-art="248" data-shiny="true"/);
 assert.doesNotMatch(link('prior')+link('next'),/img\/dex/);
 click('shiny');
 assert.match(link('next'),/data-shiny="false"/);
 const branch=fixture('133').modal.innerHTML;
 assert.match(branch,/data-bd="branches"/);
 assert.equal((branch.match(/class="bd-form-art"/g)||[]).length,2);
});

test('child dialogs leave the same card and reports mounted, including drafts during family saves',async()=>{
 const {modal,c,click,writes}=fixture('316');
 const {BoxDetail:detail,BoxStore:{live},dialog}=c;
 live.candy.push({family:['316','317'],count:41});
 c.fmt=String;
 click('areas');click('form',{id:'317'});click('shiny');
 const card={name:'card'},value={},button={dataset:{i:0},querySelector:()=>value,setAttribute(){}};
 const children=[card];
 const markup=modal.innerHTML;
 modal.querySelector=s=>s==='.bd-detail'?card:s==='button.bd-candy'?button:null;
 const append=modal.append;
 modal.append=node=>{
   if(node.className!=='bd-child')return append(node);
   children.push(node);
   node.remove=()=>assert.equal(children.pop(),node);
 };
 dialog.scrollTop=62;
 const report=detail.createChild();
 report.scrollTop=94;
 const records=detail.createChild();
 assert.notEqual(report['aria-labelledby'],records['aria-labelledby']);
 assert.deepEqual(children,[card,report,records]);
 assert.equal(detail.hasChild(),true);
 assert.equal(detail.canLeave(),false);
 c.dialog.sheet.close();
 assert.equal(detail.back(),true);
 assert.equal(records.closed,true);
 assert.equal(report.scrollTop,94);
 assert.deepEqual(children,[card,report]);
 const previous=live.pokemon;
 live.pokemon=structuredClone(previous);live.candy[0].count=42;
 assert.equal(detail.familySaved(previous),true);
 assert.equal(detail.hasChild(),false);
 assert.equal(detail.back(),false);
 assert.equal(dialog.scrollTop,62);
 assert.deepEqual(children,[card]);
 assert.equal(modal.innerHTML,markup);
 assert.equal(value.textContent,'42');
 assert.equal(writes.length,0);
 await click('save');
 assert.equal(writes[0].id,'317');
 assert.equal(writes[0].shiny,true);
 assert.equal(modal.error,undefined);
});

test('all nine research area icons are present, while mythical encounters need no expansion',()=>{
 const {modal,c}=fixture('132');
 c.lang='en';
 c.BoxDetail.open(0);
 const icons=modal.innerHTML.split('class="bd-area-icons">')[1].split('class="bd-area-caption"')[0];
 assert.equal((icons.match(/<img /g)||[]).length,9);
 assert.equal((icons.match(/>EX<\/i>/g)||[]).length,2);
 assert.match(icons,/Cyan Beach EX/);
 assert.doesNotMatch(fixture('151').modal.innerHTML,/data-bd="areas"/);
});

test('undoing a branch restores capped levels, and costume, mythical and wild forms stay distinct',()=>{
 const {modal,click}=fixture('133',{skillLevel:7});
 click('branches');
 assert.equal((modal.review.match(/data-bd="form"/g)||[]).length,8);
 click('form',{id:'700'});
 assert.match(modal.innerHTML,/bd-skill-name">.*?<b>Lv\. 6<\/b>/s);
 click('form',{id:'133'});
 assert.doesNotMatch(modal.innerHTML,/bd-update/);
 const costume=fixture('9001-A2').modal.innerHTML;
 assert.match(costume,/特殊熏香/);
 assert.doesNotMatch(costume,/bd-form-link|bd-min-rank/);
 const mythical=fixture('151').modal.innerHTML;
 assert.match(mythical,/新月日限定/);
 assert.doesNotMatch(mythical,/bd-min-rank/);
});


test('phone history and swipe return one layer at a time and keep unsaved drafts',()=>{
 const {c,modal,click}=fixture('25',{},true);
 assert.match(modal.innerHTML,/class="bd-delete"[^>]*data-box="remove" data-i="0"/);
 assert.deepEqual(Object.keys(c.history.state),['dexCard']);
 assert.equal(c.history.pushes,1);
 c.dialog.sheet={close:()=>{c.dialog.sheet=null}};
 c.history.back();
 assert.equal(c.dialog.sheet,null);
 assert.equal(c.dialog.open,true);
 click('shiny');
 const pushes=c.history.pushes;
 c.history.back();
 assert.equal(c.history.pushes,pushes+1);
 assert.equal(c.dialog.open,true);
 assert.ok(c.BoxDetail.busy());
 assert.equal(c.dialog.sheet.role,'alertdialog');
 c.history.back();
 assert.equal(c.dialog.sheet,null);
 assert.equal(c.dialog.open,true);
 assert.ok(c.BoxDetail.busy());
 c.history.back();
 c.dialog.sheet.chooseDiscard();
 assert.equal(c.dialog.open,false);
 assert.equal(c.history.backs,5);
});

test('discard defers only the requested action and ignores canceled, repeated and stale choices',()=>{
 const {c,p,click,writes}=fixture('25');
 c.lang='en';
 click('shiny');
 const actions=[];
 const request=action=>c.BoxDetail.canLeave(()=>actions.push(action));
 assert.equal(request('remove'),false);
 const prompt=c.dialog.sheet;
 assert.match(prompt.innerHTML,/Discard 1 unsaved change\?[^]*Keep editing/);
 assert.equal(request('navigate'),false);
 assert.equal(c.dialog.sheet,prompt);
 assert.deepEqual(actions,[]);
 prompt.close();
 prompt.chooseDiscard();
 assert.deepEqual(actions,[]);
 assert.equal(request('remove'),false);
 const accepted=c.dialog.sheet;
 accepted.chooseDiscard();
 accepted.chooseDiscard();
 assert.deepEqual(actions,['remove']);
 assert.equal(request('navigate'),false);
 const stale=c.dialog.sheet;
 c.BoxDetail.open(0);
 stale.chooseDiscard();
 assert.deepEqual(actions,['remove']);
 assert.equal(p.shiny,false);
 assert.deepEqual(writes,[]);
});

test('mobile back dismisses a custom choice before its parent picker or card',()=>{
 const {c}=fixture('25',{},true);
 let choice=true;
 c.DexChoices={dismiss(){if(!choice)return false;choice=false;return true}};
 c.dialog.sheet={close:()=>{c.dialog.sheet=null}};
 c.history.back();
 assert.equal(choice,false);
 assert.ok(c.dialog.sheet);
 c.history.back();
 assert.equal(c.dialog.sheet,null);
 assert.equal(c.dialog.open,true);
});

test('interior horizontal swipe dismisses once, leaving edge and vertical gestures alone',()=>{
 const {c}=fixture('25',{},true);
 const swipe=(x,dx,dy)=>{
   const target={closest:q=>q==='dialog'?c.dialog:null};
   c.handlers.touchstart({target,touches:[{clientX:x,clientY:240}],timeStamp:0});
   c.handlers.touchend({touches:[],changedTouches:[{clientX:x+dx,clientY:240+dy}],timeStamp:220});
 };
 swipe(10,180,0);
 swipe(280,-20,160);
 assert.equal(c.dialog.open,true);
 swipe(280,-160,12);
 assert.equal(c.dialog.open,false);
 assert.equal(c.history.backs,1);
});


test('team preview survives metadata saves but never saves an evolved or upgraded build',async()=>{
 const {c,p,modal,writes,click}=fixture('25',{subSkills:[6,12,14,9,null]});
 c.lang='en';
 c.state.page='teams';
 const actual=c.BoxUI.detailContext(0);
 const display={...p,id:'26',level:50,subSkills:[7,13,15,9,null],mainSkill:2,skillLevel:7};
 const run=c.BoxRanks.select(display,50,false,'favorite');
 const preview={run,metric:'favorite',upgraded:true};
 c.BoxUI.detailContext=(i,original,team)=>{
   assert.equal(original,true);
   if(!team)return {...actual,lv:p.level};
   assert.equal(team,preview);
   return {...actual,id:run.id,lv:50,key:'favorite',run,display,comparison:true,upgraded:true,value:'12,345',pr:96};
 };
 c.BoxDetail.open(0,{originalView:true,teamPreview:preview});
 assert.match(modal.innerHTML,/Fully Upgraded/);
 assert.match(modal.innerHTML,/12,345/);
 assert.match(modal.innerHTML,/aria-label="PR 96"/);
 assert.doesNotMatch(modal.innerHTML,/data-field="(?:level|mainSkill|subSkills)"/);
 c.pic=String;
 c.show=()=>{};
 c.BoxUI.ratingDetail=(i,original,team)=>{assert.equal(team,preview);return ''};
 c.BoxUI.projectionDetail=(i,context)=>{assert.equal(context.run,run);return ''};
 click('growth');
 click('output');
 click('shiny');
 await click('save');
 assert.equal(writes.length,1);
 assert.deepEqual(structuredClone(writes[0]),{...structuredClone(p),shiny:true});
 assert.match(modal.innerHTML,/Fully Upgraded/);
 click('original');
 assert.match(modal.innerHTML,/data-art="25"/);
 assert.match(modal.innerHTML,/data-field="level"/);
 assert.doesNotMatch(modal.innerHTML,/Fully Upgraded|12,345/);
});

test('Fully Upgraded skills and locks are separate from the editable Box configuration',async()=>{
 const {c,p,modal,writes,click,patch}=fixture('25',{level:21,subSkills:[6,12,14,9,null],skillLevel:1});
 const helper=structuredClone(p);
 const context=c.BoxUI.detailContext(0);
 const projected={...p,id:'26',level:50,subSkills:[7,13,15,9,null],mainSkill:2,skillLevel:7};
 c.BoxUI.detailContext=(_,original)=>original?{...context,rank:undefined,lv:p.level}:
   {...context,comparison:true,display:projected,lv:50,id:'26',upgraded:true,projected};
 c.lang='en';
 c.BoxDetail.open(0);
 assert.match(modal.innerHTML,/>Ingredients<\/span>/);
 assert.match(modal.innerHTML,/>Main Skill Seed</);
 assert.match(modal.innerHTML,/Fully Upgraded/);
 assert.match(modal.innerHTML,/data-art="26"/);
 assert.match(modal.innerHTML,/bd-level[^>]*><b>Lv\. 50/);
 assert.match(modal.innerHTML,/data-bd="original"/);
 assert.match(modal.innerHTML,/Charge Strength M[^]*Lv\. 7/);
 assert.match(modal.innerHTML,/Helping Speed M/);
 assert.equal((modal.innerHTML.match(/bd-locked/g)||[]).length,2);
 assert.doesNotMatch(modal.innerHTML,/data-field="(?:mainSkill|subSkills)"/);
 click('original');
 assert.match(modal.innerHTML,/Helping Speed S/);
 assert.match(modal.innerHTML,/data-field="subSkills"/);
 assert.match(modal.innerHTML,/data-field="mainSkill"/);
 assert.match(modal.innerHTML,/data-art="25"/);
 assert.match(modal.innerHTML,/bd-level[^>]*><b>Lv\. 21/);
 assert.equal((modal.innerHTML.match(/bd-locked/g)||[]).length,4);
 assert.doesNotMatch(modal.innerHTML,/data-bd="original"|bd-rank/);
 assert.deepEqual(writes,[]);
 assert.equal(c.BoxDetail.busy(),false);
 patch('mainSkill',undefined,{skillLevel:2});
 assert.equal(c.sheet.draft.skillLevel,1);
 assert.equal(c.sheet.draft.id,p.id);
 assert.deepEqual([...c.sheet.draft.subSkills],helper.subSkills);
 assert.doesNotMatch(modal.innerHTML,/Fully Upgraded/);
 assert.deepEqual(structuredClone(p),helper);
 await click('save');
 assert.equal(writes.length,1);
 assert.deepEqual(structuredClone(writes[0]),{...helper,skillLevel:2});
});

// The empty Add draft has no Box identity and is not a rating candidate.
function startAddition(id,phone=false){
 const f=fixture('26',{},phone),{c,writes}=f;
 c.lang='en';
 c.Box.newHelper=k=>({
   id:k,...c.Production.defaults(k),level:1,skillLevel:1,levelUnknown:true,skillLevelUnknown:true,
   nature:'Unknown',subSkills:Array(5).fill(null),ingredients:c.Production.profile(k).slots[0].length===1?
     [c.Production.profile(k).slots[0][0][0]]:[],shiny:false,mint:false,ribbon:0
 });
 c.Box.saveDetail=async(i,original,draft,progress)=>{
   assert.equal(i,-1);
   assert.equal(original,undefined);
   progress({stage:'save',done:1,total:2});
   if(c.fail)throw Error('Storage unavailable');
   writes.push(draft);
   return {rated:true,index:c.BoxStore.live.pokemon.push(draft)-1};
 };
 const context=c.BoxUI.detailContext;
 c.BoxUI.detailContext=(i,original)=>{
   assert.equal(i,1);
   assert.equal(original,true);
   return context(i);
 };
 c.BoxDetail.add(id);
 return f;
}

test('a species alone is enough to add, including uncertain first ingredient slots',async()=>{
 for(const id of ['25','151','491']){
   const {c,modal,writes,click,p}=startAddition(id);
   assert.match(modal.innerHTML,/bd-adding.*data-bd-index="-1"/);
   assert.match(modal.innerHTML,/data-bd="save"[^>]*>.*Add/);
   assert.doesNotMatch(modal.innerHTML,/data-bd-result|bd-candy|bd-delete|bd-areas|bd-form-link|bd-lock|bd-desc|data-bd="review"/);
   assert.match(modal.innerHTML,/bd-level"><b>Lv\. —/);
   assert.match(modal.innerHTML,/bd-skill-name">[^]*<b>Lv\. —/);
   if(id==='151')assert.match(modal.innerHTML,/Versatile/);
   if(id!=='25')assert.match(modal.innerHTML,/data-field="ingredients" data-slot="0" aria-haspopup="dialog"/);
   assert.equal(c.BoxStore.live.pokemon.length,1);
   await Promise.all([click('save'),click('save')]);
   assert.equal(writes.length,1);
   assert.equal(c.BoxStore.live.pokemon[0],p);
   assert.equal(c.BoxStore.live.pokemon[1].id,id);
   assert.equal(writes[0].levelUnknown,true);
   assert.equal(writes[0].skillLevelUnknown,true);
   assert.equal(writes[0].nature,'Unknown');
   assert.equal(writes[0].registeredOn,undefined);
   assert.match(modal.innerHTML,/data-bd-index="1"/);
   assert.doesNotMatch(modal.innerHTML,/bd-adding/);
   assert.match(modal.innerHTML,/bd-level"><b>Lv\. —/);
   assert.match(modal.toast,/Added to Box/);
 }
});

test('Add tracks explicit level one separately from the fallback and preserves failed drafts',async()=>{
 const {c,modal,click,patch,writes}=startAddition('151');
 patch('level',undefined,{levelUnknown:undefined,level:1});
 patch('mainSkill',undefined,{skillLevelUnknown:undefined,skillLevel:1});
 assert.match(modal.innerHTML,/2 unsaved/);
 assert.match(modal.innerHTML,/bd-level bd-dirty"><b>Lv\. 1/);
 assert.match(modal.innerHTML,/bd-skill-name">[^]*<b>Lv\. 1/);
 click('undo',{index:0});
 assert.match(modal.innerHTML,/bd-level"><b>Lv\. —/);
 patch('ingredients',0,{ingredients:[3]});
 patch('subSkills',2,{subSkills:[null,null,8,null,null]});
 patch('registeredOn',undefined,{registeredOn:'2026-05-01'});
 c.fail=true;
 await click('save');
 assert.equal(writes.length,0);
 assert.equal(modal.error,'Storage unavailable');
 assert.match(modal.innerHTML,/4 unsaved/);
 c.fail=false;
 await click('save');
 assert.equal(writes.length,1);
 assert.equal(writes[0].levelUnknown,true);
 assert.equal(writes[0].skillLevelUnknown,undefined);
 assert.equal(writes[0].skillLevel,1);
 assert.equal(writes[0].registeredOn,'2026-05-01');
 assert.deepEqual(writes[0].ingredients,[3]);
 assert.deepEqual(writes[0].subSkills,[null,null,8,null,null]);
});

test('mobile Add closes without a write on Back or confirmed Discard',()=>{
 const blank=startAddition('25',true);
 blank.c.history.back();
 assert.equal(blank.c.dialog.open,false);
 assert.equal(blank.writes.length,0);
 const {c,writes,click}=startAddition('25',true);
 click('shiny');
 c.history.back();
 assert.match(c.dialog.sheet.innerHTML,/Discard 1 unsaved change/);
 c.dialog.sheet.close();
 assert.equal(c.dialog.open,true);
 click('discard');
 c.dialog.sheet.chooseDiscard();
 assert.equal(c.dialog.open,false);
 assert.equal(writes.length,0);
});
