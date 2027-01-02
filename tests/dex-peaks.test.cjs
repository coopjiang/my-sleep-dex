// Exercise the public Dex alone, with an empty local profile and no pairing.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function fixture(mew=false){
 const handlers={click:[],change:[]},controls={},tools={addEventListener(k,f){controls[k]=f}};
 const sheet={'.dp-skills-sheet':{},'.dp-skill-list':{},'[data-dp=batch]':{},'[data-dp=apply-skills] b':{}};
 const result={querySelector:()=>null},modal={},dialog={showModal(){this.open=true},close(){this.open=false},
   querySelector:s=>sheet[s]??null,querySelectorAll:()=>[]};
 const nodes={dialog,'#result':result,'#tools':tools,'#modal':modal,'.close':{focus(){}}};
 const c=vm.createContext({
   location:{hash:'#dex-rankings'},Box:{toolbar(){},related:()=>''},
   localStorage:{getItem:()=>null},scrollTo(){},addEventListener(){},
   document:{body:{dataset:{}},addEventListener(k,f){handlers[k]?.push(f)},
     querySelector:s=>s==='#bag-form'?null:nodes[s]??={}}
 });
 c.window=c;
 for(const name of ['dex','yields','teams','zh','translate','box-zh','production','img/box-art','img/full-art','img/cooking-art',
                       'visuals','island-view','dex-peak-data',...(mew?['dex-mew']:[]),'dex-skill-output','box-skill-text','dex-pickers','dex-peaks','page-toolbar','app']){
   if(name==='app')c.localize=()=>{};
   vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
 }
 return {c,tools,result,modal,sheet,
   changeMew(panel,skill){
     const target={value:String(skill),dataset:{dp:'mew-skill'},closest:s=>s==='.dp-detail'?panel:null};
     for(const fn of handlers.change)fn({target});
   },
   search(value){controls.keydown({key:'Enter',target:{id:'query',value,closest:()=>null,blur(){}},preventDefault(){}})},
   click(dp,value){for(const fn of handlers.click)fn({target:{closest:s=>s==='button[data-dp]'?{dataset:{dp,value}}:null}})},
   ids:()=>Array.from(result.innerHTML.matchAll(/data-action="pokemon" data-id="([^"]+)"/g),m=>m[1])};
}

test('Every public form has a usable build at each target and level',()=>{
 const {c}=fixture();
 const {levels,byId}=c.DEX_PEAKS;
 assert.deepEqual([...levels],[50,60,70]);
 assert.equal(c.DEX.length,260);
 assert.equal(Object.keys(byId).length,c.DEX.length);
 for(const metric of ['regular','favorite','skill','ingA','ingB']){
   for(const [i,level] of levels.entries()){
     const rows=c.DexPeaks.ranking(metric,level);
     assert.equal(rows.length,c.DEX.length);
     for(const [j,{id,rank,result}] of rows.entries()){
       const prev=rows[j-1];
       assert.ok(!prev||prev.result.value>=result.value);
       assert.equal(rank,prev?.result.value===result.value?prev.rank:j+1);
       const {value,skillLevel,build,food}=byId[id].results[metric][i];
       const b=byId[id].builds[build];
       assert.ok(value>=0&&Number.isFinite(value)&&skillLevel>0);
       assert.ok(c.Production.natureEffects(b));
       assert.ok(b.subs.length>=(level===70?4:3)&&b.subs.every(k=>c.BOX_ART.subSkill[k]));
       assert.ok(b.foods.length>=(level>=60?3:2)&&b.foods.every(k=>c.YIELDS[k-1]?.id===k));
       if(metric.startsWith('ing'))assert.ok(b.foods.slice(0,i===0?2:3).includes(food));
     }
   }
 }
 for(const [id] of c.DEX){
   const html=c.DexPeaks.detail(id);
   assert.match(html,/Strongest builds/);
   assert.doesNotMatch(html,/undefined|NaN|Build unavailable/);
   assert.equal(html.match(/data-dp="result"/g).length,3);
   assert.equal(html.match(/data-dp="metric"/g).length,5);
 }
});

test('Gallery opens Overview with real slot amounts, while Rankings opens the matching build',()=>{
 const {c,modal,click}=fixture(true);
 c.location.hash='#dex';c.page();
 c.pokeDetail('1');
 const html=modal.innerHTML;
 assert.match(html,/aria-selected="true" tabindex="0">Overview/);
 assert.match(html,/id="dx-1-builds" role="tabpanel" aria-labelledby="dx-1-tab-builds" hidden/);
 assert.match(html,/Honey<\/span>.*\s*<td>×2<\/td><td>×5<\/td><td>×7<\/td>/);
 assert.match(html,/Gathers 24 random ingredients/);
 assert.match(html,/data-value="ingB"[^>]*>.*<span>Snoozy Tomato<\/span>/);
 assert.match(html,/data-metric="ingA" data-level="1"/);
 assert.equal(html.match(/data-action="star"/g).length,1);
 c.pokeDetail('151',true);
 assert.match(modal.innerHTML,/sprite-stage night/);
 assert.match(modal.innerHTML,/MAX Lv\. 8<\/b><span>Uses the selected Main Skill/);
 c.location.hash='#dex-rankings';c.page();
 click('goal','favorite');click('level','50');c.pokeDetail('1');
 assert.match(modal.innerHTML,/aria-selected="true" tabindex="0">Strongest builds/);
 assert.match(modal.innerHTML,/data-metric="favorite" data-level="0"/);
 assert.match(modal.innerHTML,/id="dx-1-overview" role="tabpanel" aria-labelledby="dx-1-tab-overview" hidden/);
});

test('Overview covers each ingredient once and every unlocked count across the Pokédex',()=>{
 const {c,modal}=fixture(true);
 c.location.hash='#dex';c.page();
 for(const [id] of c.DEX){
   c.pokeDetail(id);
   const html=modal.innerHTML,slots=c.Production.profile(id).slots;
   assert.doesNotMatch(html,/undefined|NaN|Build unavailable/);
   assert.equal((html.match(/scope="row"/g)||[]).length,new Set(slots.flatMap(col=>col.map(([f])=>f))).size,id);
   assert.equal((html.match(/<td>×/g)||[]).length,slots.flat().length,id);
   assert.ok(html.includes('MAX Lv. '+c.DEX_PEAKS.byId[id].results.skill[0].skillLevel+'</b><span>'),id);
 }
});

test('Use exact ties and unrounded values, then retain global ranks across filters',()=>{
 const {c,search,click,ids,tools,result}=fixture();
 assert.match(tools.innerHTML,/href="#dex-rankings" aria-current="page"/);
 assert.equal(ids().length,260);
 const base=c.DexPeaks.ranking('regular',70);
 search('#0025');
 assert.equal(ids().length,5);
 for(const id of ids()){
   const {rank}=base.find(r=>r.id===id);
   assert.ok(result.innerHTML.includes('data-rank="'+rank+'"'));
 }
 c.location.hash='#dex';c.page();
 assert.match(result.innerHTML,/class="gallery"/);
 assert.equal(ids().length,5);
 c.location.hash='#dex-rankings';c.page();search('');
 click('specialty','All');
 assert.deepEqual(ids().sort(),['151','491']);
 click('specialty','any');click('final','on');
 assert.ok(ids().length>0&&ids().length<260&&ids().every(id=>!c.Production.profile(id).evolutionsLeft));
 // Synthetic close scores exercise ties and display rounding, in this VM only.
 for(const [index,[id]] of c.DEX.entries())c.DEX_PEAKS.byId[id].results.skill[0].value=[1,1.000001,1.000001][index]??0;
 const rows=c.DexPeaks.ranking('skill',50);
 assert.deepEqual(Array.from(rows.slice(0,4),r=>r.rank),[1,1,3,4]);
 assert.equal(rows[2].id,c.DEX[0][0]);
});

test('Pokédex uses complete ingredient names and game terms without pairing',()=>{
 const {c,result,click}=fixture();
 const p=c.DexPickers;
 for(const {id,name} of c.YIELDS)assert.equal(p.foodLabel(id,'en'),name);
 assert.equal(p.foodLabel(8,'zh'),'哞哞鲜奶');
 assert.equal(p.foodLabel(15,'zh'),'萌绿大豆');
 assert.equal(p.outputs.skill[0],'Main Skill Triggers');
 click('goal','ingredient');
 assert.match(result.innerHTML,/Ingredient Count/);
 assert.doesNotMatch(result.innerHTML.replace(/<[^>]*>/g,' '),/\bfoods?\b/i);
 vm.runInContext("lang='zh'",c);
 assert.equal(c.tr('Moomoo Milk'),'哞哞鲜奶');
 assert.equal(c.tr('Energy for Everyone S'),'活力全体疗愈 S');
 assert.equal(c.tr('Versatile'),'十项全能');
});

test('Box, rankings and team settings share the same game vocabulary',()=>{
 const {c}=fixture();
 vm.runInContext("lang='zh'",c);
 for(const [label,expected] of Object.entries({
   'Pokémon Box':'宝可梦盒','Box':'宝可梦盒','Friendship Level':'友情等级',
   'Ingredients Pocket':'食材包包','Good-Night Ribbon':'睡饱饱奖章',
   'Specialty':'专长','Area':'营地','Favorite Berries':'喜欢的树果',
   'Main Skill Chance':'主技能发动几率','↑ Speed of Help':'↑ 帮忙速度',
   'Berry Burst':'树果遽增','Psystrike (Berry Zone)':'精神击破（树果领域）'
 }))assert.equal(c.tr(label),expected,label);
 for(const {name} of c.YIELDS)assert.notEqual(c.tr(name),name,name);
 for(const [id,name] of Object.entries(c.Production.skills)){
   assert.equal(c.tr(name),c.DexPickers.skillAlias(id),name);
 }
});

test('fixed and variable skills share a game name but keep separate filter IDs',()=>{
 const {c}=fixture(),p=c.DexPickers;
 for(const [fixed,random,label] of [['1','5','Charge Strength S'],['3','6','Dream Shard Magnet S']]){
   assert.equal(c.Production.skills[fixed],label);
   assert.equal(c.Production.skills[random],label);
   assert.equal(p.skillAlias(fixed),p.skillAlias(random));
   for(const language of ['en','zh'])assert.notEqual(p.skillOption(fixed,language),p.skillOption(random,language));
   assert.ok(p.findSkills('','Random').includes(random));
   assert.ok(!p.findSkills('','Random').includes(fixed));
 }
});

test('Ingredient-specific rankings span both slots, deep links open matching builds, and notes are localized',()=>{
 const {c,click,ids,modal}=fixture();
 click('goal','ingredient');click('ingredient','9');click('level','50');
 const rows=c.DexPeaks.ranking('9',50);
 assert.deepEqual(ids(),Array.from(rows,r=>r.id));
 assert.equal(new Set(ids()).size,rows.length);
 for(const key of ['ingA','ingB']){
   const row=rows.find(r=>r.metric===key);
   assert.equal(row.result.food,9);
   c.pokeDetail(row.id);
   assert.ok(modal.innerHTML.includes('data-metric="'+key+'" data-level="0"'));
   assert.ok(modal.innerHTML.includes('Rank</span> #'+row.rank));
 }
 c.DexPeaks.reset();
 const example=c.DEX.find(([id])=>new Set(c.DEX_PEAKS.byId[id].results.regular.map(r=>r.build)).size===1);
 assert.match(c.DexPeaks.detail(example[0]),/Lv\. 50 · 60 · 70/);
 assert.match(c.DexPeaks.detail('151'),/Charge Strength M/);
 assert.match(c.DexPeaks.detail('491'),/Darkrai/);
 vm.runInContext("lang='zh'",c);
 assert.equal(c.tr('Strongest builds'),'最强配置');
 assert.equal(c.tr('Theoretical rankings'),'理论排行榜');
});

test('Special effects disclose the rating assumptions on the relevant builds',()=>{
 const {c}=fixture();
 assert.match(c.DexPeaks.detail('426','regular',0),/zero-stack/);
 assert.match(c.DexPeaks.detail('777','skill',1),/extra triggers/);
 assert.match(c.DexPeaks.detail('7046','skill',2),/extra triggers/);
 assert.match(c.DexPeaks.detail('135','ingA',1),/rating and production pages/);
 assert.doesNotMatch(c.DexPeaks.detail('135','regular',1),/rating and production pages/);
 for(const [id] of c.DEX){
   const detail=c.DexPeaks.detail(id);
   assert.doesNotMatch(detail,/class="dp-note"[^<]*.*<span>Special skill assumption<\/span>/);
 }
});

test('Skill groups index every form, including variants, aliases and overlapping effects',()=>{
 const {c}=fixture(),p=c.DexPickers;
 const all=p.findSkills();
 assert.equal(Object.keys(p.groups).length,8);
 assert.equal(new Set(all).size,all.length);
 for(const [id] of c.DEX)assert.ok(all.includes(p.skillKey(id)),id);
 for(const key of ['strength','shards'])assert.ok(p.findSkills(key).includes('39'));
 for(const key of ['shards','drops'])assert.ok(p.findSkills(key).includes('23'));
 assert.ok(p.findSkills('','dream shard').includes('6'));
 assert.ok(p.findSkills('','碎片').includes('39'));
 assert.ok(p.findSkills('','heal').includes('8'));
 assert.ok(p.findSkills('','治愈波动').includes('35'));
 assert.ok(p.findSkills('','Lucario').includes('39'));
 assert.notEqual(p.skillKey('311'),p.skillKey('849'));
 assert.notEqual(p.skillKey('27'),p.skillKey('742'));
 assert.equal(p.skillKey('557'),p.skillKey('558'));
});

test('Derived rankings only include supported producers, sorted at full precision for all levels',()=>{
 const {c,click,ids}=fixture();
 const counts={skill:260,strength:75,shards:13,heal:68,self:68,team:31,food:43,berries:11,helps:17,pot:20,tasty:11,zone:1,juice:1,candy:2,checks:4};
 click('goal','skill');
 for(const [key,n] of Object.entries(counts)){
   click('output',key);
   const rankings=c.DexPeaks.ranking(key,70);
   assert.deepEqual(ids(),Array.from(rankings,r=>r.id));
   for(const [i,level] of [50,60,70].entries()){
     const rows=c.DexPeaks.ranking(key,level);
     assert.equal(rows.length,n,key);
     for(const [j,row] of rows.entries()){
       const base=c.DEX_PEAKS.byId[row.id].results.skill[i];
       const amount=c.DexSkillOutput.calculate(row.id,base.value,base.skillLevel);
       assert.equal(row.result.value,key==='skill'?base.value:amount[key]);
       assert.equal(row.result.build,base.build);
       if(j)assert.ok(rows[j-1].result.value>=row.result.value);
     }
   }
 }
 assert.equal(c.DexPeaks.ranking('shards',70)[0].id,'317');
 assert.equal(c.DexPeaks.ranking('shards',70)[2].id,'448');
 assert.ok(c.DexPeaks.ranking('strength',70).some(r=>r.id==='448'));
 assert.ok(!c.DexPeaks.ranking('team',70).some(r=>r.id==='197'));
});

test('A direct skill link uses the same output for all detail ranks and keeps the trigger build',()=>{
 const {c,modal,result,click,ids}=fixture();
 c.location.hash='#dex-rankings/skill/shards';c.page();
 assert.equal(ids().length,13);
 assert.ok(result.innerHTML.includes('Dream Shards'));
 c.pokeDetail('448');
 assert.match(modal.innerHTML,/data-output="shards"/);
 assert.match(modal.innerHTML,/22,996.13/);
 assert.match(modal.innerHTML,/18,783.24/);
 assert.match(modal.innerHTML,/9.198/);
 for(const lv of [50,60,70])assert.ok(modal.innerHTML.includes('Rank</span> #'+c.DexPeaks.ranking('shards',lv).find(r=>r.id==='448').rank));
 click('goal','regular');click('berry','4');
 assert.ok(ids().length>0&&ids().every(id=>c.Production.defaults(id).berry===4));
 click('goal','skill');assert.equal(ids().length,13);
 c.DexPeaks.reset();c.page();
 assert.equal(ids().length,13);
});

test('Mew has one gallery tile and twelve separately addressable entries on all peak boards',()=>{
 const {c,ids,result,search}=fixture(true);
 const variants=c.DexMew.bySkill;
 assert.equal(ids().length,271);
 search('#0151');
 assert.deepEqual(ids(),Array(12).fill('151'));
 const buttons=Array.from(result.innerHTML.matchAll(/data-id="151" data-mew-skill="(\d+)"/g),m=>m[1]);
 assert.deepEqual(buttons.sort(),Object.keys(variants).sort());
 c.location.hash='#dex';c.page();
 assert.deepEqual(ids(),['151']);
 c.location.hash='#dex-rankings';c.page();
 for(const metric of ['regular','favorite','skill','ingA','ingB','3','6']){
   for(const [i,level] of [50,60,70].entries()){
     const board=c.DexPeaks.ranking(metric,level);
     if(!['3','6'].includes(metric))assert.equal(board.length,271);
     const rows=board.filter(r=>r.id==='151');
     assert.equal(rows.length,12);
     assert.equal(new Set(rows.map(row=>row.mewSkill)).size,12);
     for(const row of rows){
       const {mewSkill,rank}=row,variant=variants[mewSkill];
       const base=variant.results[row.metric][i];
       assert.equal(row.result,base);
       assert.equal(rank,board.findIndex(other=>other.result.value===base.value)+1);
       const panel=c.DexPeaks.detail('151',row.metric,i,undefined,String(mewSkill));
       assert.ok(panel.includes('data-mew-skill="'+mewSkill+'"'));
       assert.ok(panel.includes('value="'+mewSkill+'" selected'));
       assert.ok(panel.replace(/<[^>]*>/g,'').includes('Versatile Lv. '+base.skillLevel));
       assert.ok(panel.includes('Effective</span> Lv. '+Math.min(base.skillLevel,variant.cap)));
       assert.ok(panel.includes('MAX Lv. '+variant.cap));
       assert.ok(panel.includes(variant.builds[base.build].nature));
       if(metric===row.metric)assert.ok(panel.includes('Rank</span> #'+rank));
       assert.doesNotMatch(panel,/undefined|NaN|Build unavailable/);
     }
   }
 }
});

test('Versatile skill filtering includes Mew once per selected variant and preserves global ranks',()=>{
 const {c,click,result,ids,sheet}=fixture(true);
 const picker=c.DexPickers;
 assert.equal(picker.skillKey('151'),'1004');
 assert.equal(picker.skillKey('151',20),'20');
 assert.ok(picker.findSkills('','梦幻').includes('1004'));
 for(const skill of Object.keys(c.DexMew.bySkill))assert.ok(picker.findSkills('','Mew').includes(skill));
 click('picker','skills');
 const options=sheet['.dp-skill-list'].innerHTML;
 assert.equal((options.match(/MAX Lv\. /g)||[]).length,picker.findSkills().length);
 for(const [id] of c.DEX){
   const skill=c.Production.defaults(id).mainSkill;
   assert.equal(picker.ceiling(skill),c.DEX_PEAKS.byId[id].results.skill[2].skillLevel);
 }
 click('toggle-skill','1004');click('apply-skills');
 assert.deepEqual(ids(),Array(12).fill('151'));
 click('picker','skills');click('toggle-skill','10');click('apply-skills');
 assert.equal(ids().filter(id=>id==='151').length,12);
 click('picker','skills');click('toggle-skill','1004');click('apply-skills');
 for(const goal of ['regular','favorite','skill','ingredient']){
   click('goal',goal);
   assert.ok(ids().some(id=>id!=='151'));
   assert.ok(ids().every(id=>id==='151'||picker.skillKey(id)==='10'));
   assert.equal(ids().filter(id=>id==='151').length,1);
   assert.ok(result.innerHTML.includes('data-mew-skill="10"'));
   const board=c.DexPeaks.ranking(goal==='ingredient'?'ingA':goal,70);
   assert.ok(result.innerHTML.includes('data-rank="'+board.find(row=>row.mewSkill===10).rank+'"'));
 }
});

test('Skill effects and per-level ranks use the selected copy, including Versatile candy',()=>{
 const {c,click,changeMew,modal}=fixture(true);
 const supported={strength:[2,5],shards:[6],heal:[4,7,8],team:[4,8],self:[4,7,8],food:[10],
   berries:[20],helps:[9],pot:[11],tasty:[13],zone:[],juice:[],checks:[],candy:Object.keys(c.DexMew.bySkill).map(Number)};
 click('goal','skill');
 for(const [key,skills] of Object.entries(supported)){
   click('output',key);
   for(const [i,level] of [50,60,70].entries()){
     const rows=c.DexPeaks.ranking(key,level).filter(r=>r.id==='151');
     assert.deepEqual(Array.from(rows,r=>r.mewSkill).sort(),[...skills].sort(),key);
     for(const row of rows){
       const {mewSkill,rank}=row;
       const base=c.DexMew.bySkill[mewSkill].results.skill[i];
       const effect=c.DexSkillOutput.calculate('151',base.value,base.skillLevel,mewSkill);
       assert.equal(row.result.value,effect[key]);
       assert.equal(row.result.build,base.build);
       const detail=c.DexPeaks.detail('151',undefined,i,undefined,mewSkill);
       assert.ok(detail.includes('data-output="'+key+'"'));
       assert.ok(detail.includes('Rank</span> #'+rank));
     }
   }
 }
 click('output','shards');
 c.pokeDetail('151',false,'6');
 assert.match(modal.innerHTML,/data-output="shards" data-mew-skill="6"/);
 const panel={dataset:{species:'151',metric:'skill',level:'2',output:'strength',mewSkill:'2'}};
 changeMew(panel,5);
 assert.match(panel.outerHTML,/data-output="strength" data-mew-skill="5"/);
 changeMew(panel,1001);
 assert.match(panel.outerHTML,/data-output="skill" data-mew-skill="1001"/);
 assert.deepEqual(Array.from(panel.outerHTML.matchAll(/data-dp="effect" data-value="(\w+)"/g),m=>m[1]),['skill','candy']);
 assert.equal(c.DexPickers.outputs.berries[0],'Berry Count');
 vm.runInContext("lang='zh'",c);
 assert.equal(c.tr('Berry Count'),'树果数量');
 assert.equal(c.tr('Total Strength'),'总能量');
});
