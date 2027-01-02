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
   dialog:{open:true,close(){this.open=false},querySelector(q){
     if(q==='.bd-discard[open]'&&!this.sheet?.className?.includes('bd-discard'))return null;
     return this.sheet;
   },getBoundingClientRect:()=>({top:0,bottom:800})},uiText:{},state:{page:'box'},lang:'zh',
   localize(){},
   $:q=>q.endsWith('.bd-summary')?summary:q.endsWith('.bd-controls')?controls:modal,
   tr:String,bookText:String,icon:()=>'',monName:n=>c.DEX.find(([key])=>key===n)[1],
   Visual:{skill:()=>'',item:()=>'',full:(id,shiny,cl)=>`<span class="${cl}" data-art="${id}" data-shiny="${shiny}"></span>`,candy:()=>''},
   setTimeout(fn,ms){if(ms<=100)queueMicrotask(fn)},
 });
 if(phone){
   const handlers={},history={state:null,pushes:0,backs:0,
     pushState(data){this.state=data;this.pushes++},
     back(event){this.backs++;this.state=null;handlers.popstate(event)}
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
 for(const name of ['dex','yields','img/box-art','img/candy-art','img/friend-badges','production','rating-plan','ratings-view','dex-mew',
   'dex-skill-output','dex-pickers','box-output-data','box-output','box-ranks','box-skill-text','box-names','img/cooking-art','box-encounters','box-store','box-pickers','box-detail']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
 }
 const {validDay,ribbonAt,skillCap,candyRows}=c.BoxStore;
 c.BoxStore={validDay,ribbonAt,skillCap,candyRows:()=>candyRows(c.BoxStore.live.candy),live:{candy:[],pokemon:[],friendship:{}}};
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
 c.BoxPickers={toggleFood:c.BoxPickers.toggleFood,active:()=>false,open(opts){c.sheet=opts}};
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
   const button={dataset:{bd:action,...attrs},getAttribute:()=>null,closest:q=>q==='[data-bd-index]'?modal:q==='.bd-review'?c.dialog.sheet:null,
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
 return {modal,c,p,writes,click,patch,stages,classes,events};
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
 assert.match(modal.innerHTML,/bd-skill-name">\s*<span>十项全能<\/span>.*?<b>Lv\. 8<\/b>/s);
 assert.ok(modal.innerHTML.includes('料理成功 S · Lv. '+c.DexMew.bySkill[13].cap));
 assert.equal((modal.innerHTML.match(/bd-empty/g)||[]).length,3);
 patch('mainSkill',undefined,{mewChoice:'best'});
 assert.match(modal.innerHTML,/自动/);
 patch('mainSkill',undefined,{mewChoice:8});
 assert.ok(modal.innerHTML.includes('活力全体疗愈 S · Lv. '+c.DexMew.bySkill[8].cap));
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
 assert.equal(writes[0].skillLevel,8);
 assert.equal(writes[0].mewChoice,8);
 assert.ok(stages.some(s=>s.includes('2 / 5 · 40%')));
 assert.equal(c.BoxDetail.busy(),false);
 assert.doesNotMatch(modal.innerHTML,/更新前|data-bd="save"/);
 assert.deepEqual(classes,['bd-refreshed']);
});

test('all Versatile effects respect their own caps without replacing the level on Mew',()=>{
 const {modal,c,p,patch}=fixture('151',{mainSkill:13,skillLevel:8});
 c.lang='en';
 for(const [key,{cap}] of Object.entries(c.DexMew.bySkill)){
   for(const skillLevel of [3,8]){
     patch('mainSkill',undefined,{mewChoice:+key,skillLevel});
     const html=modal.innerHTML.match(/class="bd-skill-text">([^]*?)<\/button>/)[1];
     assert.ok(html.includes('<span>Versatile</span>'));
     assert.ok(html.includes('<b>Lv. '+skillLevel+'</b>'));
     assert.ok(html.includes(c.Production.skills[key]+' · Lv. '+Math.min(skillLevel,cap)));
   }
 }
 patch('mainSkill',undefined,{skillLevelUnknown:true});
 assert.match(modal.innerHTML,/bd-skill-name">\s*<span>Versatile<\/span>.*?<b>Lv\. —<\/b>/s);
 assert.match(modal.innerHTML,/Metronome · Lv\. —/);
 assert.doesNotMatch(modal.innerHTML,/Uses a random main skill/);
 assert.equal(p.skillLevel,8);
 assert.equal(p.mainSkill,13);
});

test('a projected Mew uses the preview effect and restores its original skill on return',()=>{
 const {modal,c,p,click}=fixture('151',{mainSkill:13,skillLevel:4});
 const saved=c.BoxUI.detailContext(0);
 const run=c.BoxRanks.select(p,70,false,'regular',8);
 const display={...p,level:70,mainSkill:run.mainSkill,skillLevel:run.skillLevel};
 c.BoxUI.detailContext=(_,original)=>original?saved:
   {...saved,comparison:true,upgraded:true,display,run};
 c.lang='en';
 c.BoxDetail.open(0);
 assert.match(modal.innerHTML,/bd-skill-name">\s*<span>Versatile<\/span>\s*<b>Lv\. 8<\/b>/);
 assert.ok(modal.innerHTML.includes('Energy for Everyone S · Lv. '+run.effectSkillLevel));
 click('original');
 assert.match(modal.innerHTML,/bd-skill-name">\s*<span>Versatile<\/span>.*?<b>Lv\. 4<\/b>/s);
 assert.match(modal.innerHTML,/Tasty Chance S · Lv\. 4/);
 assert.equal(p.skillLevel,4);
});

test('the Box title keeps the native Main Skill and level for every catalog entry',()=>{
 const {modal,c}=fixture('25');
 c.lang='en';
 for(const file of ['dex-peak-data','dex-pickers']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+file+'.js'),'utf8'),c);
 }
 for(const [id,name] of c.DEX){
   const {mainSkill}=c.Production.defaults(id),level=c.BoxStore.skillCap(id);
   const build=c.DEX_PEAKS.byId[id].builds[0];
   const p={id,...c.Production.defaults(id),level:10,skillLevel:level,nature:build.nature,
     ribbon:0,ingredients:build.foods,subSkills:build.subs};
   if(id==='151')p.mainSkill=13;
   c.BoxStore.live.pokemon[0]=p;
   c.BoxDetail.open(0);
   const title=modal.innerHTML.match(/class="bd-skill-name">([^]*?)<\/b>/)[1];
   assert.ok(title.includes('<span>'+c.Production.skills[mainSkill]+'</span>'),name);
   assert.ok(title.endsWith('<b>Lv. '+level),name);
   const run=c.BoxOutput.calculate(p,id,p.level);
   assert.equal(run.skillLevel,level,name);
   if(id!=='151')assert.equal(run.effectSkillLevel,level,name);
 }
});

test('food amounts use the exact slot, and uncommitted changes can be discarded together',()=>{
 const {c,modal,p,patch,writes,click}=fixture('196',{ingredients:[8,13,13]});
 assert.match(modal.innerHTML,/bd-slot" data-bd="expand" data-field="ingredients" data-slot="0" aria-expanded="false" aria-controls="bd-ingredients-panel" aria-label="Lv\. 1 哞哞鲜奶 ×1"/);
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
 assert.match(modal.innerHTML,/data-bd-input="registeredOn" value="2026-01-03"/);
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
 assert.match(modal.innerHTML,/主技能／副技能[^]*主技能种子[^]*data-bd-input="mainSeeds"[^]*副技能种子[^]*data-bd-input="subSeeds"[^>]*value="0"[^]*data-field="mainSkill"/);
 assert.match(modal.innerHTML,/相遇的日子[^]*data-bd="calendar"[^]*一起睡觉的时间[^]*data-bd-input="hours"[^>]+value=""[^]*data-bd-input="minutes"[^>]+value=""[^]*<img src="img\/ribbon\/2\.webp"/);
 assert.doesNotMatch(modal.innerHTML,/type="date"|data-field="ribbon"/);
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
   assert.match(modal.innerHTML,/data-bd-input="hours"[^>]+value="500"[^]*data-bd-input="minutes"[^>]+value="1"[^]*<img src="img\/ribbon\/2.webp"/);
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
 assert.match(modal.innerHTML,/萌绿之岛EX · 普通 1/);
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
 assert.match(icons(),/alt="萌绿之岛EX"><i aria-hidden="true">EX<\/i>/);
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
 live.candy=[{family:['316','317'],count:41}];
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
 assert.match(icons,/Cyan Beach \(Expert\)/);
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
 assert.match(modal.innerHTML,/class="bd-food" role="group" aria-label="Ingredients"/);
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
   id:k,...c.Production.defaults(k),level:1,skillLevel:1,timesEvolved:0,mainSeeds:0,subSeeds:0,registeredOn:'2026-12-30',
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
 c.BoxUI.detailContext=()=>assert.fail('Add must not open a saved detail card');
 c.BoxDetail.add(id);
 return f;
}

test('phone Add and saved cards dock a single, read-only identity and restore editing on pull-down',()=>{
 for(const adding of [true,false]){
   const {c,modal,writes}=adding?startAddition('151',true):fixture('26',{},true);
   c.lang='en';
   c.fmt=String;
   c.BoxStore.live.candy=[{family:['26'],count:123}];
   const layer=()=>({style:{setProperty(){}},classList:{toggle(key,value){this[key]=value}}});
   const info={...layer(),offsetTop:264,offsetHeight:84};
   const bar={...layer(),offsetHeight:60,clientWidth:390,getBoundingClientRect:()=>({bottom:60}),
     querySelector:q=>q==='.bd-back'?{offsetWidth:52}:layer()};
   const parts={'.bd-actions':bar,'.bd-info':info,'.bd-art>img':layer()};
   if(!adding)parts['[data-bd-result]']={querySelector:q=>q==='.bd-value'?
     {getBoundingClientRect:()=>({bottom:441-c.dialog.scrollTop})}:null};
   modal.querySelector=q=>parts[q]??null;
   c.requestAnimationFrame=fn=>fn();
   if(adding)c.BoxDetail.add('151');
   else c.BoxDetail.open(0);
   const hero=modal.innerHTML.split('<div class="bd-editors">')[0];
   assert.equal(hero.split(adding?'>Mew<':'>Raichu<').length-1,1);
   assert.equal(hero.split(adding?'>Lv. 1<':'>Lv. 28<').length-1,1);
   const fields=hero.match(/<fieldset class="bd-info">([^]*?)<\/fieldset>/)[1];
   assert.match(fields,/data-bd="shiny"/);
   assert.match(fields,/data-field="level"/);
   if(adding)assert.match(fields,/data-field="candy"[^>]*aria-controls="bd-candy-panel"[^>]*aria-label="Mew Candy/);
   else assert.match(fields,/data-field="candy"[^>]*aria-controls="bd-candy-panel"[^>]*aria-label="Raichu Candy 123"/);
   assert.equal(info.disabled,false);
   c.dialog.scrollTop=250;
   c.handlers.scroll();
   assert.equal(info.disabled,true);
   c.handlers.resize();
   assert.equal(info.disabled,true);
   c.dialog.scrollTop=380;
   c.handlers.scroll();
   assert.equal(info.classList['bd-show-value'],false);
   c.dialog.scrollTop=381;
   c.handlers.scroll();
   assert.equal(info.classList['bd-show-value'],!adding);
   c.dialog.scrollTop=0;
   c.handlers.scroll();
   assert.equal(info.disabled,false);
   assert.equal(info.classList['bd-show-value'],false);
   assert.deepEqual(writes,[]);
 }
});

function inlineCard(id){
 const f=startAddition(id),{modal,c,events}=f;
 const button=()=>({classList:{toggle(k,v){this[k]=v}},setAttribute(k,v){this[k]=v},
   getAttribute(k){return this[k]},querySelector:()=>null});
 const level={...button(),querySelector:()=>({dataset:{}})};
 const slots=[button(),button(),button()],foods={},reset={hidden:true},footer={};
 const levelPanel={inert:true},foodPanel={inert:true,querySelector:q=>q==='.bd-inline-foods'?foods:null};
 const parts={'#bd-level-panel':levelPanel,'#bd-ingredients-panel':foodPanel,'.bd-level':level,
   '[data-bd="reset-foods"]':reset,'.bd-subs':{},'.bd-main':{},':scope > .bd-controls':footer};
 modal.querySelector=q=>parts[q]??null;
 modal.querySelectorAll=q=>q==='[data-field="level"]'?[level]:
   q==='[data-field="ingredients"]'||q==='.bd-slot'?slots:[];
 c.BoxPickers.inlineFoods=(_,list)=>list.join(',');
 c.BoxPickers.updateInlineFoods=(_,list)=>{foods.selected=[...list]};
 // Even writing identical markup destroys the native inputs and restarts the animation.
 let replacements=0;
 for(const node of [modal,levelPanel]){
   for(const key of ['innerHTML','outerHTML']){
     let html=node[key];
     Object.defineProperty(node,key,{get:()=>html,set(v){html=v;replacements++}});
   }
 }
 function input(key,value,valid=true){
   const target={dataset:{bdInput:key},value:String(value),valueAsNumber:+value,
     validity:{valid},setAttribute(){},setCustomValidity(msg){this.validity.valid=!msg},
     closest:q=>q==='[data-bd-index]'?modal:null};
   events.input({target});
   return target;
 }
 return {...f,parts,level,slots,foodPanel,levelPanel,foods,reset,footer,input,replacements:()=>replacements};
}

test('opening Level or Candy on Add focuses and selects the corresponding keypad synchronously',()=>{
 const {modal,click,events,parts,levelPanel}=inlineCard('25');
 const selected=[],candyPanel=parts['#bd-candy-panel']={inert:true};
 for(const [key,panel] of [['level',levelPanel],['candy',candyPanel]]){
   assert.match(modal.innerHTML,new RegExp('inputmode="numeric" data-bd-input="'+key+'"'));
   parts['[data-bd-input="'+key+'"]']={dataset:{bdInput:key},select(){selected.push(key)},
     focus(){assert.equal(panel.inert,false);events.focusin({target:this})}};
 }
 click('expand',{field:'level'});
 assert.deepEqual(selected,['level']);
 click('expand',{field:'candy'});
 assert.equal(levelPanel.inert,true);
 assert.deepEqual(selected,['level','candy']);
 click('expand',{field:'candy'});
 assert.equal(candyPanel.inert,true);
 assert.deepEqual(selected,['level','candy']);
});

test('inline level, EXP to go, seeds and date edit one draft and preserve the linked Main Skill',async()=>{
 const {modal,c,click,writes,parts,input,levelPanel,level,replacements}=inlineCard('282');
 assert.match(modal.innerHTML,/id="bd-level-panel" inert/);
 click('expand',{field:'level'});
 assert.equal(levelPanel.inert,false);
 assert.equal(level['aria-expanded'],'true');
 assert.match(modal.innerHTML,/EXP to go<input[^>]*data-bd-input="exp"/);
 assert.match(modal.innerHTML,/data-bd-input="registeredOn" value="2026-12-30"/);
 assert.deepEqual([...modal.innerHTML.matchAll(/data-bd="quick" data-value="(\d+)"/g)].map(m=>+m[1]),[10,25,30,50,60,70,80]);
 input('level',50);
 input('level',101,false);
 input('timesEvolved',2);
 input('timesEvolved',3,false);
 input('mainSeeds',2);
 input('subSeeds',1);
 input('exp',1350);
 input('registeredOn','2026-12-29');
 assert.match(parts['.bd-main'].outerHTML,/Lv\. 5/);
 assert.equal(replacements(),0);
 assert.equal(c.sheet,undefined);
 assert.equal(writes.length,0);
 await click('save');
 const p=writes[0];
 assert.deepEqual([p.level,p.skillLevel,p.timesEvolved,p.mainSeeds,p.subSeeds,p.exp,p.registeredOn],
   [50,5,2,2,1,1350,'2026-12-29']);
});

test('opening and choosing ingredients keeps Level mounted and temporary gaps out of local records',async()=>{
 const {c,click,writes,levelPanel,foodPanel,slots,foods,reset,footer,input,replacements}=inlineCard('151');
 click('expand',{field:'level'});
 input('exp',1250);
 click('expand',{field:'ingredients',slot:'2'});
 assert.equal(foodPanel.inert,false);
 assert.ok(slots.every(s=>s['aria-expanded']==='true'));
 click('pick-food',{slot:'2',value:'14'});
 assert.equal(reset.hidden,false);
 assert.match(footer.outerHTML,/data-bd="save" disabled/);
 await click('save');
 assert.equal(writes.length,0);
 click('reset-foods');
 assert.equal(reset.hidden,true);
 assert.deepEqual(foods.selected,[]);
 click('pick-food',{slot:'2',value:'14'});
 click('pick-food',{slot:'0',value:'7'});
 click('pick-food',{slot:'1',value:'7'});
 assert.equal(reset.hidden,true);
 assert.doesNotMatch(footer.outerHTML,/data-bd="save" disabled/);
 assert.deepEqual(foods.selected,[7,7,14]);
 assert.ok(slots.every(s=>s.classList['bd-dirty']));
 assert.match(slots[2].innerHTML,/img\/food\/14\.webp/);
 click('expand',{field:'ingredients',slot:'0'});
 assert.equal(foodPanel.inert,true);
 assert.ok(slots.every(s=>s['aria-expanded']==='false'));
 assert.equal(levelPanel.inert,false);
 assert.equal(replacements(),0);
 assert.equal(c.sheet,undefined);
 await click('save');
 assert.deepEqual([...writes[0].ingredients],[7,7,14]);
 assert.equal(writes[0].exp,1250);
});

test('tapping a selected ingredient again clears just its slot, without shifting later picks',async()=>{
 const {click,foods,reset,writes,replacements}=inlineCard('151');
 click('expand',{field:'ingredients'});
 const pick=(slot,value)=>click('pick-food',{slot,value});
 pick(0,7);pick(1,7);pick(2,14);
 pick(1,7);
 assert.deepEqual(foods.selected,[7,null,14]);
 assert.equal(reset.hidden,false);
 await click('save');
 assert.equal(writes.length,0);
 pick(2,14);
 assert.deepEqual(foods.selected,[7]);
 assert.equal(reset.hidden,true);
 pick(0,7);
 assert.deepEqual(foods.selected,[]);
 assert.equal(replacements(),0);
 await click('save');
 assert.deepEqual([...writes[0].ingredients],[]);
 const fixed=inlineCard('196');
 fixed.click('expand',{field:'ingredients'});
 fixed.click('pick-food',{slot:0,value:8});
 await fixed.click('save');
 assert.deepEqual([...fixed.writes[0].ingredients],[8]);
});

function metEditor(){
 const f=inlineCard('25'),{modal,parts,events,c}=f;
 modal.classList={toggle(){}};
 const make=(value,metPart)=>({value,validity:{valid:true},dataset:{bdInput:'registeredOn',metPart},
   closest:()=>modal,setAttribute(){},maxLength:metPart==='year'?4:2,
   select(){this.selected=true;this.selectionStart=0;this.selectionEnd=this.value.length},
   focus(){
     const previous=c.document.activeElement;
     if(previous===this)return;
     if(previous)events.focusout({target:previous});
     c.document.activeElement=this;
     events.focusin({target:this});
   },
   setCustomValidity(message){this.validity.valid=!message},reportValidity(){this.reported=true;return this.validity.valid}});
 const iso=parts['#bd-met-date']=make('2026-12-30');
 const fields=Array.from(modal.innerHTML.matchAll(/data-met-part="(\w+)"\s+value="(\d*)"/g),m=>make(m[2],m[1]));
 assert.deepEqual(fields.map(x=>x.dataset.metPart),['year','month','day']);
 for(const field of fields)parts['#bd-met-'+field.dataset.metPart]=field;
 const query=modal.querySelector;
 modal.querySelector=q=>q==='[data-bd-input]:invalid'?fields.find(x=>!x.validity.valid):query(q);
 modal.querySelectorAll=q=>q==='[data-met-part]'?fields:[];
 function edit(target,value,options={}){
   target.value=value;
   target.selectionStart=target.selectionEnd=value.length;
   events.input({target,inputType:'insertText',...options});
 }
 function type(text){
   for(const key of text){
     const target=c.document.activeElement;
     let prevented=false;
     events.keydown({target,key,preventDefault(){prevented=true}});
     if(!prevented){
       const next=target.value.slice(0,target.selectionStart)+key+target.value.slice(target.selectionEnd);
       if(next.length<=target.maxLength)edit(target,next);
     }
   }
 }
 return {...f,fields,iso,edit,type};
}

test('Date Met selects the next existing segment synchronously, even when retyping the default year and month',async()=>{
 const {fields:[year,month,day],c,type,events,click,writes,replacements}=metEditor();
 const tap={target:year,button:0,preventDefault(){this.prevented=true}};
 events.mousedown(tap);
 assert.ok(tap.prevented);
 assert.deepEqual([year.selectionStart,year.selectionEnd],[0,4]);
 events.mousedown({target:month,button:2,preventDefault(){assert.fail('context click')}});
 events.mousedown({target:{dataset:{bdInput:'level'}},button:0,preventDefault(){assert.fail('another field')}});
 type('202');
 assert.equal(c.document.activeElement,year);
 type('6');
 assert.equal(c.document.activeElement,month);
 assert.deepEqual([month.selectionStart,month.selectionEnd],[0,2]);
 type('1');
 assert.equal(c.document.activeElement,month);
 type('2');
 assert.equal(c.document.activeElement,day);
 assert.deepEqual([day.selectionStart,day.selectionEnd],[0,2]);
 type('22');
 assert.equal(c.document.activeElement,day);
 assert.equal(replacements(),0);
 await click('save');
 assert.equal(writes[0].registeredOn,'2026-12-22');
});

test('Date Met accepts continuous or separated dates while the old day is invalid for the new month',()=>{
 for(const text of ['20240229','2024-02-29','2024/02/29']){
   const {fields:[year,month,day],c,type,iso}=metEditor();
   year.focus();
   type(text);
   assert.equal(c.document.activeElement,day);
   assert.equal(iso.value,'2024-02-29');
   assert.equal(day.validity.valid,true);
   month.focus();
   type('3');
   assert.equal(c.document.activeElement,month);
   type(['Enter']);
   assert.equal(c.document.activeElement,day);
   assert.equal(iso.value,'2024-03-29');
 }
});

test('Date Met stays put on invalid values, composition, undo, change and arrow navigation',()=>{
 const {fields:[year,month],events,c,edit}=metEditor();
 year.focus();
 edit(year,'0000');
 assert.equal(c.document.activeElement,year);
 edit(year,'2026',{isComposing:true});
 edit(year,'2026',{inputType:'historyUndo'});
 events.change({target:year});
 for(const key of ['ArrowLeft','ArrowRight'])events.keydown({target:year,key,preventDefault(){assert.fail(key)}});
 assert.equal(c.document.activeElement,year);
 month.focus();
 for(const value of ['00','13','a1']){
   edit(month,value);
   assert.equal(c.document.activeElement,month);
 }
});

test('a tap selects only the day and saves one-digit input without changing the month or year',async()=>{
 const {fields,events,edit,iso,click,writes}=metEditor(),day=fields[2];
 events.click({target:day});
 assert.equal(day.selected,true);
 assert.ok(!fields[0].selected&&!fields[1].selected);
 edit(day,'6');
 assert.equal(day.value,'6');
 assert.equal(iso.value,'2026-12-06');
 events.focusout({target:day});
 assert.deepEqual(fields.map(x=>x.value),['2026','12','06']);
 await click('save');
 assert.equal(writes[0].registeredOn,'2026-12-06');
});

test('leaving an Add with a partially erased date still asks before dropping the draft',()=>{
 const {fields,edit,c,writes}=metEditor();
 c.SpeciesPicker={open(){assert.fail('must not leave before confirming')}};
 edit(fields[2],'');
 assert.equal(c.BoxDetail.busy(),true);
 assert.equal(c.BoxDetail.back(),true);
 assert.equal(c.dialog.sheet.role,'alertdialog');
 c.dialog.sheet.close();
 edit(fields[2],'30');
 assert.equal(c.BoxDetail.busy(),false);
 assert.deepEqual(writes,[]);
});

test('invalid date segments block Add, calendar and full date pastes resync all fields',async()=>{
 const {fields,events,edit,iso,click,writes}=metEditor();
 const [year,month,day]=fields;
 edit(month,'2');
 assert.equal(day.validity.valid,false);
 await click('save');
 assert.ok(day.reported);
 assert.equal(writes.length,0);
 edit(day,'29');
 assert.equal(day.validity.valid,false);
 edit(year,'2024');
 assert.equal(iso.value,'2024-02-29');
 edit(year,'');
 assert.equal(year.validity.valid,false);
 edit(iso,'2025-11-10');
 assert.deepEqual(fields.map(x=>x.value),['2025','11','10']);
 assert.ok(fields.every(x=>x.validity.valid));
 edit(iso,'');
 assert.deepEqual(fields.map(x=>x.value),['','','']);
 let prevented=false;
 events.paste({target:day,clipboardData:{getData:()=>'20261219'},preventDefault(){prevented=true}});
 assert.ok(prevented);
 assert.deepEqual(fields.map(x=>x.value),['2026','12','19']);
 await click('save');
 assert.equal(writes[0].registeredOn,'2026-12-19');
});

test('Date Met supports the phone keypad and rejects calendar rollover',async()=>{
 const {input,click,writes}=inlineCard('151');
 assert.equal(input('registeredOn','20240229').value,'2024-02-29');
 assert.equal(input('registeredOn','20260229').validity.valid,false);
 assert.equal(input('registeredOn','0000-03-01').validity.valid,false);
 assert.equal(input('registeredOn','2024-02-29').validity.valid,true);
 await click('save');
 assert.equal(writes[0].registeredOn,'2024-02-29');
});

test('inline Hours Slept updates both ways at each ribbon boundary and never records temporary invalid minutes',async()=>{
 const {parts,modal,click,events,writes}=inlineCard('282');
 const earned=parts['.bd-earned']={innerHTML:''};
 parts['.bd-sleep']={classList:{toggle(){}}};
 for(const key of ['hours','minutes']){
   parts['[data-bd-input="'+key+'"]']={dataset:{bdInput:key},value:'',validity:{valid:true},
     setCustomValidity(msg){this.validity.valid=!msg},setAttribute(){},closest:()=>modal};
 }
 function edit(key,n){
   const target=parts['[data-bd-input="'+key+'"]'];
   target.value=String(n);
   target.validity.valid=key==='hours'||n<60;
   events.input({target});
 }
 for(const [i,h] of [200,500,1000,2000].entries()){
   edit('hours',h-1);edit('minutes',59);
   if(!i)assert.equal(earned.innerHTML,'');
   else assert.ok(earned.innerHTML.includes('ribbon/'+i+'.webp'));
   edit('minutes',0);edit('hours',h);
   assert.ok(earned.innerHTML.includes('ribbon/'+(i+1)+'.webp'));
   edit('hours',h-1);
   assert.ok(!earned.innerHTML.includes('ribbon/'+(i+1)+'.webp'));
 }
 edit('hours',500);edit('minutes',60);edit('hours',199);
 assert.ok(earned.innerHTML.includes('ribbon/2.webp'));
 edit('minutes',59);
 assert.equal(earned.innerHTML,'');
 edit('hours',1000);
 assert.equal(writes.length,0);
 await click('save');
 assert.equal(writes[0].sleepMinutes,60059);
 assert.equal(writes[0].ribbon,3);
});

test('the Friendship tiers and local profile images cover every eligible form',()=>{
 const {c}=fixture('151');
 const {thresholds,rank}=c.FriendBadges;
 const eligible=Array.from(c.DEX,([id])=>id).filter(id=>!['151','491'].includes(id));
 assert.deepEqual(Object.keys(thresholds).sort(),eligible.sort());
 const counts={};
 for(const id of eligible){
   const [b,s,g]=thresholds[id];
   counts[thresholds[id]]=(counts[thresholds[id]]||0)+1;
   assert.deepEqual([null,0,b-1,b,s-1,s,g-1,g,1e6].map(v=>rank(id,v)),
     [null,null,null,'bronze','bronze','silver','silver','gold','gold'],id);
 }
 assert.deepEqual(counts,{'10,40,100':98,'10,30,60':61,'10,25,50':26,'10,20,40':73});
 assert.equal(rank('133',40),'silver');
 assert.equal(rank('196',40),'gold');
 assert.equal(rank('710-A4',20),'bronze');
 assert.equal(rank('711-A4',20),'silver');
 for(const id of [...eligible,'bronze','silver','gold','friendship']){
   const art=fs.readFileSync(require.resolve('../img/friendship/'+id+'.webp'));
   assert.equal(art.toString('ascii',8,12),'WEBP',id);
   assert.equal(art.readUInt32LE(4)+8,art.length,id);
 }
});

test('mythical Pokémon retain their recorded Friendship Level without a medal or empty badge drawer',()=>{
 for(const id of ['151','491']){
   const {c,modal}=fixture(id);
   c.fmt=String;
   c.BoxStore.live.candy=[{family:[id],count:601}];
   c.BoxStore.live.friendship[id]=2;
   c.BoxDetail.open(0);
   const panel=modal.innerHTML.split('id="bd-candy-panel"')[1].split('<section')[0];
   assert.match(panel,/bd-family-row[^]*value="601"[^]*friendship\/friendship.webp[^]*data-bd-input="friendship"[^>]*value="2"/);
   assert.doesNotMatch(panel,/bd-friend-art|bd-badges|bd-friendships|data-rank="(bronze|silver|gold)"/);
   assert.equal(c.FriendBadges.rank(id,100),null);
 }
});

function checkFriendshipRow({c,modal,click,events,writes},id,initial,steps){
 const panel=modal.innerHTML.split('id="bd-candy-panel"')[1].split('<section')[0];
 assert.match(panel,initial);
 assert.match(panel,/bd-family-row[^]*data-bd-input="candy"[^]*data-bd-input="friendship"/);
 assert.equal(panel.match(/data-bd-input="friendship"/g).length,1);
 assert.equal(panel.match(/class="bd-medal/g).length,1);
 assert.doesNotMatch(panel,/data-bd="badges"|bd-badges|bd-badge-steps|bd-friendships|bd-profile|friendship\/\d+/);
 const levels=structuredClone(c.BoxStore.live.friendship);
 const medal={dataset:{rank:panel.match(/data-rank="(\w+)"/)[1]}};
 const field={classList:{toggle(){}},querySelector:()=>medal};
 const parts={'#bd-candy-panel':{},'button.bd-candy':{classList:{toggle(){}}},':scope > .bd-controls':{}};
 modal.querySelector=q=>parts[q]??null;
 click('expand',{field:'candy'});
 const target={dataset:{bdInput:'friendship',id},validity:{valid:true},setAttribute(){},closest:q=>q==='.bd-friend'?field:modal};
 // Only the medal should be replaced while the user is typing.
 Object.defineProperty(modal,'innerHTML',{writable:false});
 for(const [level,rank] of steps){
   events.input({target:Object.assign(target,{value:String(level),valueAsNumber:level})});
   assert.ok(medal.outerHTML.includes('data-rank="'+rank+'"'));
   assert.ok(medal.outerHTML.includes('friendship/'+(rank==='none'?'friendship':rank)+'.webp'));
   assert.equal(medal.outerHTML.match(/<img /g).length,1);
   assert.doesNotMatch(medal.outerHTML,/bd-profile|friendship\/\d+/);
   assert.equal(field.outerHTML,undefined);
   assert.equal(target.outerHTML,undefined);
   medal.dataset.rank=rank;
   assert.deepEqual(c.BoxStore.live.friendship,levels);
 }
 assert.equal(writes.length,0);
}

test('Add shows only the current Friendship input and swaps its heart for a single earned medal',()=>{
 const f=startAddition('40'),{c}=f;
 c.fmt=String;
 c.BoxStore.live.candy=[{family:['39','40','174'],count:598}];
 c.BoxStore.live.friendship={39:8,40:1,174:8};
 c.BoxDetail.add('40');
 checkFriendshipRow(f,'40',/value="598"[^]*friendship\/friendship\.webp[^]*Wigglytuff · Friendship Level" value="1"/,
   [[10,'bronze'],[25,'silver'],[50,'gold'],[1,'none']]);
});

test('saved details show one current Friendship medal and never remount the input during edits',()=>{
 const f=fixture('196'),{c}=f;
 c.lang='en';
 c.fmt=String;
 c.BoxStore.live.candy=[{family:['133','196','134'],count:726}];
 c.BoxStore.live.friendship={133:34,196:20};
 c.BoxDetail.open(0);
 checkFriendshipRow(f,'196',/value="726"[^]*friendship\/silver\.webp[^]*Espeon · Friendship Level" value="20"/,
   [[40,'gold'],[1,'none'],[10,'bronze'],[20,'silver']]);
});

test('Candy and Level share one editor area, preserve edits and submit the inventory separately',async()=>{
 const {c,events,click,modal,writes}=fixture('25');
 const row={family:Array.from(c.CandyFamilies.find(ids=>ids.includes('25'))),count:601};
 c.fmt=String;
 c.BoxStore.live.candy=[row];
 c.BoxStore.live.friendship={25:5,26:2};
 c.BoxDetail.open(0);
 assert.match(modal.innerHTML,/id="bd-candy-panel" data-current="25" inert[^]*data-bd-input="candy"[^>]*value="601"/);
 assert.doesNotMatch(modal.innerHTML,/data-box="family"/);
 const button={setAttribute(k,v){this[k]=v},classList:{toggle(){}},dataset:{i:0},querySelector:()=>count};
 const count={},level={...button},levelPanel={inert:true},candyPanel={inert:true},footer={};
 const parts={'button.bd-candy':button,'#bd-level-panel':levelPanel,'#bd-candy-panel':candyPanel,':scope > .bd-controls':footer,'.bd-main':{}};
 modal.querySelector=q=>parts[q]??null;
 modal.querySelectorAll=q=>q==='[data-field="level"]'?[level]:q==='[data-field="candy"]'?[button]:[];
 c.document.querySelector=()=>null;
 const toggle=field=>click('expand',{field});
 const friend={...button,querySelector:()=>({dataset:{rank:'none'}})};
 const edit=(key,value,id)=>events.input({target:{dataset:{bdInput:key,id},value:String(value),valueAsNumber:+value,
   validity:{valid:true},setAttribute(){},closest:q=>q==='label'?button:q==='.bd-friend'?friend:modal}});
 toggle('level');
 edit('mainSeeds',3);
 toggle('candy');
 assert.equal(levelPanel.inert,true);
 assert.equal(level['aria-expanded'],'false');
 assert.equal(candyPanel.inert,false);
 edit('candy',0);
 edit('friendship','','25');
 assert.equal(count.textContent,'0');
 assert.equal(row.count,601);
 assert.deepEqual(c.BoxStore.live.friendship,{25:5,26:2});
 toggle('level');toggle('candy');toggle('level');
 assert.equal(button['aria-expanded'],'false');
 assert.equal(levelPanel.inert,false);
 assert.equal(candyPanel.inert,true);
 assert.match(footer.outerHTML,/3 处未保存/);
 assert.equal(writes.length,0);
 click('review');
 assert.match(modal.review,/601[^]*友情等级/);
 click('undo',{index:1});
 assert.match(modal.innerHTML,/data-bd-input="candy"[^>]*value="601"/);
 assert.match(modal.innerHTML,/2 处未保存/);
 toggle('candy');
 edit('candy',0);
 let inventory;
 const save=c.Box.saveDetail;
 c.Box.saveDetail=(...args)=>{inventory=args[4];return save(...args)};
 await click('save');
 assert.equal(inventory.row,row);
 assert.deepEqual(structuredClone(inventory),{row,count:0,friendship:{25:null}});
 assert.equal(writes[0].mainSeeds,3);
 assert.ok(!('candy' in writes[0]||'friendship' in writes[0]));
});

test('a species alone is enough to add, including uncertain first ingredient slots',async()=>{
 for(const id of ['25','151','491']){
   const {c,modal,writes,click,p}=startAddition(id);
   assert.match(modal.innerHTML,/bd-adding.*data-bd-index="-1"/);
   assert.match(modal.innerHTML,/data-bd="save"[^>]*>.*Add/);
   assert.doesNotMatch(modal.innerHTML,/data-bd-result|bd-delete|bd-areas|data-bd="review"/);
   assert.match(modal.innerHTML,/data-field="candy"[^>]*aria-controls="bd-candy-panel"/);
   assert.equal(modal.innerHTML.includes('bd-form-link'),id==='25');
   assert.match(modal.innerHTML,/bd-level"><b>Lv\. 1/);
   assert.match(modal.innerHTML,/bd-skill-name">[^]*<b>Lv\. 1/);
   if(id==='151')assert.match(modal.innerHTML,/Versatile/);
   assert.deepEqual(Array.from(modal.innerHTML.matchAll(/data-field="ingredients" data-slot="(\d)" aria-expanded="false"/g),m=>+m[1]),[0,1,2]);
   assert.equal(c.BoxStore.live.pokemon.length,1);
   await Promise.all([click('save'),click('save')]);
   assert.equal(writes.length,1);
   assert.equal(c.BoxStore.live.pokemon[0],p);
   assert.equal(c.BoxStore.live.pokemon[1].id,id);
   assert.equal(writes[0].levelUnknown,undefined);
   assert.equal(writes[0].skillLevelUnknown,undefined);
   assert.equal(writes[0].nature,'Unknown');
   assert.equal(writes[0].registeredOn,'2026-12-30');
   assert.equal(c.dialog.open,false);
   assert.equal(modal.toast,undefined);
 }
});

test('Add restores level one and preserves manually adjusted skills across a failed save',async()=>{
 const {c,modal,click,patch,writes}=startAddition('151');
 patch('level',undefined,{level:24});
 patch('mainSkill',undefined,{skillLevel:4});
 assert.match(modal.innerHTML,/2 unsaved/);
 assert.match(modal.innerHTML,/bd-level bd-dirty"><b>Lv\. 24/);
 assert.match(modal.innerHTML,/bd-skill-name">[^]*<b>Lv\. 4/);
 click('undo',{index:0});
 assert.match(modal.innerHTML,/bd-level"><b>Lv\. 1/);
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
 assert.equal(writes[0].levelUnknown,undefined);
 assert.equal(writes[0].skillLevelUnknown,undefined);
 assert.equal(writes[0].skillLevel,4);
 assert.equal(writes[0].registeredOn,'2026-05-01');
 assert.deepEqual(writes[0].ingredients,[3]);
 assert.deepEqual(writes[0].subSkills,[null,null,8,null,null]);
});

test('Add links unlocked Skill Level Up, Seed counts, evolution history, caps and undo',async()=>{
 const {modal,patch,click,writes}=startAddition('282');
 const expectLevel=n=>assert.equal(+modal.innerHTML.match(/bd-skill-name">[^]*?<b>Lv\. (\d+)<\/b>/)[1],n);
 expectLevel(1);
 patch('subSkills',0,{subSkills:[11,18,null,null,null]});
 expectLevel(1);
 patch('level',undefined,{level:10});
 expectLevel(2);
 patch('level',undefined,{level:25});
 expectLevel(4);
 patch('level',undefined,{timesEvolved:1});
 expectLevel(5);
 patch('seeds',1,{subSeeds:5});
 expectLevel(5);
 patch('seeds',0,{mainSeeds:2});
 expectLevel(6);
 patch('level',undefined,{level:9});
 expectLevel(4);
 click('undo',{index:0});
 expectLevel(4);
 patch('subSkills',0,{subSkills:[null,null,18,null,11]});
 patch('level',undefined,{level:50});
 expectLevel(6);
 patch('level',undefined,{level:49});
 expectLevel(4);
 await click('save');
 assert.equal(writes[0].skillLevel,4);
 assert.equal(writes[0].mainSeeds,2);
 assert.equal(writes[0].subSeeds,5);
});
test('manual levels remain independent of incomplete history until the calculated value is chosen',async()=>{
 const {patch,click,writes,modal}=startAddition('280');
 patch('mainSkill',undefined,{skillLevel:5});
 patch('seeds',0,{mainSeeds:1});
 patch('subSkills',1,{subSkills:[null,11,null,null,null]});
 patch('level',undefined,{level:25});
 assert.match(modal.innerHTML,/Manual Lv\.<\/i>\s*<b>Lv\. 5/);
 patch('mainSkill',undefined,{skillLevel:3});
 patch('seeds',0,{mainSeeds:0});
 assert.doesNotMatch(modal.innerHTML,/Manual Lv\./);
 await click('save');
 assert.equal(writes[0].skillLevel,2);
 assert.equal(writes[0].mainSeeds,0);
});
test('evolution caps preserve the original Seed count and reverse cleanly',async()=>{
 const {patch,click,writes,modal}=startAddition('133');
 patch('seeds',0,{mainSeeds:6});
 click('form',{id:'700'});
 assert.match(modal.innerHTML,/bd-skill-name">[^]*?<b>Lv\. 6/);
 click('form',{id:'133'});
 assert.match(modal.innerHTML,/bd-skill-name">[^]*?<b>Lv\. 7/);
 await click('save');
 assert.equal(writes[0].timesEvolved,0);
 assert.equal(writes[0].mainSeeds,6);
});
test('Add chooses both stages and an explicit branch, keeping the individual intact until Add',async()=>{
 const {c,modal,writes,click,patch}=startAddition('280',true);
 assert.match(modal.innerHTML,/aria-label="Evolve to Kirlia"/);
 patch('ingredients',1,{ingredients:[5,16,1]});
 patch('nature',undefined,{nature:'Mild'});
 click('shiny');
 click('form',{id:'282'});
 assert.match(modal.innerHTML,/>Ralts<\/h2>/);
 click('form',{id:'281'});
 assert.match(modal.innerHTML,/Evolved ×1/);
 assert.match(modal.innerHTML,/aria-label="Choose evolution"/);
 click('branches');
 assert.match(modal.review,/Gardevoir/);
 assert.match(modal.review,/Gallade ♂/);
 click('form',{id:'475'});
 assert.match(modal.innerHTML,/Evolved ×2/);
 assert.match(modal.innerHTML,/aria-label="Change back to Kirlia"/);
 click('form',{id:'281'});
 assert.match(modal.innerHTML,/Evolved ×1/);
 click('form',{id:'282'});
 assert.equal(writes.length,0);
 await click('save');
 assert.equal(writes.length,1);
 const [result]=writes;
 assert.equal(result.id,'282');
 assert.equal(result.timesEvolved,2);
 assert.equal(result.skillLevel,3);
 assert.equal(result.mainSkill,c.Production.defaults('282').mainSkill);
 assert.deepEqual(result.ingredients,[5,16,1]);
 assert.equal(result.nature,'Mild');
 assert.equal(result.shiny,true);
});

test('Add offers every Eevee branch, no costume path, and only the original Nature route for Toxel',()=>{
 const eevee=startAddition('133');
 eevee.click('branches');
 assert.equal((eevee.modal.review.match(/data-bd="form"/g)||[]).length,8);
 assert.doesNotMatch(startAddition('9001-A2').modal.innerHTML,/bd-form-link/);
 for(const [nature,valid,invalid] of [['Adamant','849','8001'],['Quiet','8001','849']]){
   const {modal,click,patch}=startAddition('848');
   assert.match(modal.innerHTML,/Choose Nature to determine evolution/);
   patch('nature',undefined,{nature,mint:true});
   assert.ok(modal.innerHTML.includes('data-bd="form" data-id="'+valid+'"'));
   click('form',{id:invalid});
   assert.doesNotMatch(modal.innerHTML,/bd-prior/);
   click('form',{id:valid});
   assert.match(modal.innerHTML,/Evolved ×1/);
 }
});

test('Back returns to the same picker without a write, only after confirming a dirty Add',()=>{
 const blank=startAddition('25',true);
 const returns=[],selection={query:'char',filters:['Ingredients'],top:100,id:'6',index:2};
 const picker={open:(pick,state)=>returns.push({pick,state})};
 blank.c.SpeciesPicker=picker;
 blank.c.BoxDetail.add('6',selection);
 assert.match(blank.modal.innerHTML,/aria-label="Back to Pokémon selection"/);
 blank.c.history.back();
 assert.equal(blank.c.dialog.open,false);
 assert.equal(blank.writes.length,0);
 assert.deepEqual(returns,[{pick:blank.c.BoxDetail.add,state:selection}]);
 const {c,writes,click}=startAddition('25',true);
 c.SpeciesPicker=picker;
 c.BoxDetail.add('6',selection);
 click('shiny');
 c.history.back();
 assert.match(c.dialog.sheet.innerHTML,/Discard 1 unsaved change/);
 c.dialog.sheet.close();
 assert.equal(c.dialog.open,true);
 assert.equal(returns.length,1);
 click('discard');
 c.dialog.sheet.chooseDiscard();
 assert.equal(c.dialog.open,false);
 assert.equal(writes.length,0);
 assert.deepEqual(returns[1],{pick:c.BoxDetail.add,state:selection});
 assert.equal(returns.length,2);
});

function swipeAdd(){
 const f=startAddition('25',true),{c,click}=f,returns=[];
 const selection={query:'Pika',filters:['Berries'],top:146,id:'25'};
 c.SpeciesPicker={open(pick,state){returns.push(state)}};
 c.BoxDetail.add('25',selection);
 click('shiny');
 const begin=(x=280,layer=c.dialog)=>{
   const target={closest:q=>q==='dialog'?layer:null};
   c.handlers.touchstart({target,touches:[{clientX:x,clientY:240}],timeStamp:100});
 };
 const end=(x=90)=>c.handlers.touchend({touches:[],changedTouches:[{clientX:x,clientY:245}],timeStamp:330,
   cancelable:true,preventDefault(){}});
 return {...f,selection,returns,begin,end};
}

test('an interior Add swipe and native Back from the same gesture produce only one discard prompt in either order',()=>{
 for(const nativeFirst of [true,false]){
   const {c,selection,returns,begin,end,writes}=swipeAdd();
   begin();
   if(nativeFirst)c.history.back({timeStamp:310});
   end();
   if(!nativeFirst)c.history.back({timeStamp:400});
   assert.equal(c.dialog.sheet?.role,'alertdialog');
   assert.equal(c.history.state.dexCard,true);
   assert.equal(returns.length,0);
   c.dialog.sheet.chooseDiscard();
   assert.equal(c.dialog.open,false);
   assert.equal(c.history.backs,1);
   assert.deepEqual(returns,[selection]);
   assert.equal(writes.length,0);
 }
});

test('keeping a dirty Add after a swipe permits another gesture and then a single Add',async()=>{
 const {c,click,selection,returns,begin,end,writes,modal}=swipeAdd();
 begin();end();
 const prompt=c.dialog.sheet;
 assert.equal(prompt.role,'alertdialog');
 modal.querySelector=q=>q==='[data-bd-input]:invalid'?{reportValidity(){assert.fail('Keep editing must not validate the parent')}}:null;
 click('return');
 assert.equal(c.dialog.sheet,null);
 modal.querySelector=()=>null;
 prompt.chooseDiscard();
 assert.equal(c.dialog.open,true);
 begin(8);end(190);
 assert.equal(c.dialog.sheet,null);
 c.history.back({timeStamp:410});
 assert.equal(c.dialog.sheet?.role,'alertdialog');
 click('return');
 await click('save');
 assert.equal(writes.length,1);
 assert.equal(writes[0].shiny,true);
 assert.deepEqual(returns,[selection]);
 assert.equal(c.history.backs,1);
});

test('swiping inside an Add child never discards the parent and edge Back closes only the top layer',()=>{
 const {c,click,returns,begin,end}=swipeAdd();
 click('review');
 const review=c.dialog.sheet;
 begin(260,review);end();
 assert.equal(c.dialog.sheet,review);
 c.history.back();
 assert.equal(c.dialog.sheet,null);
 assert.equal(c.dialog.open,true);
 assert.ok(c.BoxDetail.busy());
 begin();end();
 assert.equal(c.dialog.sheet?.role,'alertdialog');
 begin(5,c.dialog.sheet);end(200);
 c.history.back({timeStamp:450});
 assert.equal(c.dialog.sheet,null);
 assert.equal(c.dialog.open,true);
 assert.equal(returns.length,0);
});

test('Add uses one Candy count and each form’s own Friendship, then returns to the original picker',async()=>{
 const {c,modal,click,writes}=startAddition('6',true);
 c.fmt=String;
 c.BoxStore.live.candy=[{family:['4','5','6'],count:409}];
 c.BoxStore.live.friendship={4:24,5:7,6:20};
 const selection={query:'Char',filters:['Ingredients'],top:125,index:2,id:'6'};
 const returns=[];
 c.SpeciesPicker={open(pick,state){returns.push({pick,state,history:c.history.state})}};
 c.BoxDetail.add('6',selection);
 assert.match(modal.innerHTML,/Charmander Candy 409[^]*data-current="6"[^]*data-rank="silver"[^]*Charizard · Friendship Level" value="20"/);
 click('form',{id:'5'});
 assert.match(modal.innerHTML,/Charmander Candy 409[^]*data-current="5"[^]*Charmeleon · Friendship Level" value="7"/);
 await click('save');
 assert.equal(writes.length,1);
 assert.equal(writes[0].id,'5');
 assert.equal(c.dialog.open,false);
 assert.equal(c.history.backs,0);
 assert.deepEqual(returns,[{pick:c.BoxDetail.add,state:selection,history:c.history.state}]);
 assert.equal(c.history.state.dexCard,true);
});

test('Add returns once after successful retry, keeping the draft and history while saving fails',async()=>{
 const {c,click,writes,modal}=startAddition('25',true);
 const selection={query:'Pika',filters:[],top:0,index:0,id:'25'},returns=[];
 c.SpeciesPicker={open(pick,state){returns.push(state)}};
 c.BoxDetail.add('25',selection);
 click('shiny');
 c.fail=true;
 await click('save');
 assert.equal(c.dialog.open,true);
 assert.equal(c.history.backs,0);
 assert.equal(modal.error,'Storage unavailable');
 assert.equal(returns.length,0);
 c.fail=false;
 await Promise.all([click('save'),click('save')]);
 assert.equal(writes.length,1);
 assert.equal(writes[0].shiny,true);
 assert.equal(c.dialog.open,false);
 assert.equal(c.history.backs,0);
 assert.deepEqual(returns,[selection]);
});
