// Offline sample checks. Run with node --test tests/ratings.test.cjs.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
global.window=global;
global.uiText={};
global.document={addEventListener(){}};
for(const name of ['img/box-art','yields','ratings-data','ratings-view','ratings'])require('../'+name+'.js');

const {records,settings}=RATING_DATA;
const original={Feraligatr:27,Pikachu:79,Sceptile:22};
const sample=name=>records.find(record=>record.no===original[name]&&record.name===name);
const pick=(record,level,metric='total',fav=false)=>RatingView.run(record,{level,metric,fav});
const levels=[10,25,30,50,60];
const skillUnlocks=[10,25,50,70,80];

test('the original cohort retains its five-level baseline, including both Berry settings and skill swaps',()=>{
  assert.deepEqual(
    [settings.pool,settings.map,settings.area,settings.event,settings.camp,settings.fullySeeded,settings.upgradeSelf,settings.lockedGold,settings.additionalHelpingBonus],
    ['Intra-Species','Normal',null,'Base',false,false,false,0,0]
  );
  const runs=[];
  for(const name of Object.keys(original)){
    const record=sample(name);
    assert.ok(record,name);
    for(const level of levels){
      for(const favorite of [false,true]){
        runs.push(pick(record,level,'total',favorite));
        if(name==='Feraligatr')runs.push(pick(record,level,'berry',favorite));
      }
      if(name==='Sceptile')runs.push(pick(record,level,'skill'));
    }
  }
  assert.ok(runs.every(Boolean));
  assert.equal(runs.length,45);
  assert.equal(runs.filter(r=>r.alt).length,10);
});

test('saved ratings may be sparse but each observation is unique, complete and level-specific',()=>{
  assert.equal(new Set(records.map(r=>r.no)).size,records.length);
  for(const record of records){
    const key=r=>[r.metric,r.fav,r.level].join('/');
    assert.ok(record.runs.length,record.name);
    assert.equal(new Set(record.runs.map(key)).size,record.runs.length,record.name);
    assert.deepEqual(record.ingredients.map(i=>YIELDS[i-1].name),record.foods);
    assert.ok(record.subSkills.every(id=>BOX_ART.subSkill[id]));
    for(const row of record.runs){
      const label=record.name+' '+key(row);
      assert.ok(Number.isInteger(row.level)&&row.level>0,label);
      assert.equal(typeof row.fav,'boolean',label);
      assert.ok(['total','berry','skill','ingA','ingB','ingC'].includes(row.metric),label);
      assert.equal(pick(record,String(row.level),row.metric,row.fav),row,label);
      assert.ok(Number.isFinite(row.peak)&&row.peak>0,label);
      for(const entry of [row,row.alt].filter(Boolean)){
        assert.ok(Number.isFinite(entry.pr)&&entry.pr>=0&&entry.pr<=100,label);
        assert.ok(Number.isFinite(entry.value)&&entry.value>=0&&entry.value<=row.peak,label);
        assert.ok(entry.rank&&entry.pool,label);
      }
      assert.ok(row.bestNature&&Number.isInteger(row.bestSkillLevel)&&row.bestSkillLevel>0,label);
      assert.equal(row.bestSkills.length,skillUnlocks.filter(l=>l<=row.level).length,label);
      assert.ok(row.bestSkills.every(s=>Object.values(BOX_ART.subSkill).includes(s)),label);
      assert.equal(row.bestFoods.length,[1,30,60].filter(l=>l<=row.level).length,label);
      assert.ok(row.bestFoods.every(s=>YIELDS.some(food=>food.name===s)),label);
    }
  }
});

test('Feraligatr keeps its Berry Strength PR when Favorite Berry doubles production strength',()=>{
  const feraligatr=sample('Feraligatr');
  for(const level of levels){
    const regular=pick(feraligatr,level,'berry'),favorite=pick(feraligatr,level,'berry',true);
    assert.ok(regular&&favorite,'Lv. '+level);
    assert.equal(regular.pr,favorite.pr);
    // The source rounds each displayed value independently to two places.
    for(const key of ['value','peak'])assert.ok(Math.abs(favorite[key]-2*regular[key])<.02,'Lv. '+level+' '+key);
  }
  assert.equal(feraligatr.level,25);
  assert.equal(pick(feraligatr,'now').pr,94);
  assert.equal(pick(feraligatr,'now','total',true).pr,97);
});

test('Pikachu compares both Lv. 50 builds under each Berry setting without applying the swap',()=>{
  const pikachu=sample('Pikachu');
  const values=[];
  for(const fav of [false,true]){
    for(const level of levels){
      const {alt}=pick(pikachu,level,'total',fav);
      assert.deepEqual([alt.from,alt.to,alt.slot],['Berry Finding S','Helping Speed M',0]);
      assert.equal(BOX_ART.subSkill[pikachu.subSkills[alt.slot]],alt.from);
    }
    const row=pick(pikachu,50,'total',fav);
    values.push([row.pr,row.value,row.alt.pr,row.alt.value]);
  }
  assert.deepEqual(values,[[95,20555.62,79,17174.95],[96,38480.46,81,31179.31]]);
  assert.equal(pikachu.level,15);
  const {level,off,on,berryOff,berryOn}=pikachu.boxNow;
  assert.deepEqual([level,off,on,berryOff,berryOn],[15,8743,15932,7189,14378]);
  assert.equal(on-off,berryOn-berryOff);
  for(const level of ['now',15,'15'])for(const fav of [false,true])assert.equal(pick(pikachu,level,'total',fav),undefined);
});

test('Sceptile skill count is independent of Total Strength and one-sided samples stay one-sided',()=>{
  const sceptile=sample('Sceptile');
  const skills=pick(sceptile,50,'skill');
  assert.deepEqual([skills.pr,skills.value,skills.peak],[2,2.538,5.186]);
  assert.equal(pick(sceptile,50,'total').pr,78);
  assert.equal(pick(sceptile,'now','skill').pr,2);
  const single={...sceptile,runs:[skills]};
  assert.equal(pick(single,50,'skill',true),undefined);
  assert.equal(pick(single,51,'skill'),undefined);
  assert.equal(pick(single,50,'total'),undefined);
  assert.equal(pick(single,'now','skill'),undefined);
});

test('Box matching depends on the build, not its position, and never borrows a neighboring level',()=>{
  const {runs,no,...helper}=sample('Feraligatr');
  assert.equal(Ratings.match({...helper,no:999}).no,no);
  for(const [field,value] of Object.entries({
    id:'25',nature:'Serious',mint:true,shiny:true,ribbon:1,mainSkill:1,skillLevel:4,
    type:1,berry:1,ingredients:[7,10,7],subSkills:[8,13,6,10,7]
  })){
    assert.equal(Ratings.match({...helper,[field]:value}),undefined,field);
  }
  const changed=Ratings.match({...helper,level:26});
  assert.equal(pick(changed,'now'),undefined);
  assert.equal(pick(changed,50).pr,97);
  assert.equal(Ratings.match(helper).runs.length,runs.length);
});

test('daily Box observations remain separate from PR and do not follow a new level',()=>{
  const p=sample('Pikachu');
  const now=Ratings.match(p);
  assert.equal(RatingView.boxValue(now,{level:'now',metric:'total',fav:true}),15932);
  assert.equal(RatingView.boxValue(now,{level:'now',metric:'berry',fav:false}),7189);
  assert.equal(RatingView.boxValue(now,{level:25,metric:'total',fav:true}),undefined);
  assert.equal(RatingView.boxValue(Ratings.match({...p,level:16}),{level:'now',metric:'total',fav:true}),undefined);
  assert.equal(RatingView.boxValue(now,{level:'now',metric:'skill'}),undefined);
});

test('CSV keeps every measured row, preview and separately sourced Box observation',()=>{
  const runs=records.flatMap(r=>r.runs);
  const swaps=runs.filter(row=>row.alt).length;
  const box=records.reduce((n,r)=>n+['off','on','berryOff','berryOn'].filter(k=>Number.isFinite(r.boxNow?.[k])).length,0);
  const [header,...lines]=Ratings.csv().split('\r\n');
  assert.equal(lines.length,runs.length+swaps+box);
  assert.equal(Ratings.csvRowCount,lines.length);
  assert.equal(lines.filter(line=>line.includes('/en/rating')).length,runs.length+swaps);
  assert.equal(lines.filter(line=>line.includes('/en/team/box')).length,box);
  assert.equal(lines.filter(line=>line.includes('Sub Skill preview')).length,swaps);
  // The final, quoted settings cell contains commas. Only split at the cell boundaries.
  const columns=header.slice(1,-1).split('","');
  for(const line of lines){
    const values=line.slice(1,-1).split('","');
    const field=name=>values[columns.indexOf(name)];
    if(field('Source').includes('/en/team/box'))assert.equal(field('PR'),'');
    if(field('Level')!=='70'||field('Build')!=='Box')continue;
    const r=records.find(p=>p.no===Number(field('Sample')));
    assert.equal(field('Active Sub Skills'),r.subSkills.slice(0,4).map(id=>BOX_ART.subSkill[id]).join(' / '));
    assert.equal(field('Peak Sub Skills').split(' / ').length,4);
  }
});

test('donuts distinguish PR 0, PR 100 and unmeasured values',()=>{
  for(const [pr,label] of [[0,'0'],[100,'100'],[97,'97'],[null,'—'],[undefined,'—'],[NaN,'—']]){
    const html=RatingView.donut(pr);
    assert.ok(html.includes('aria-label="PR '+label+'"'),html);
    assert.ok(html.includes('--rv-arc:'+(label==='—'?0:pr)+'%'),html);
    assert.equal(html.includes('rv-na'),label==='—');
    assert.doesNotMatch(html,/undefined|NaN/);
  }
});

test('level-specific cards and expandable peak builds use the selected level and slot count',()=>{
  for(const record of records){
    for(const row of record.runs.filter(r=>[50,60,70].includes(r.level))){
      const {level,metric,fav}=row;
      const card=RatingView.card(record,{level,metric,fav});
      assert.ok(card.includes('aria-label="PR '+row.pr+'"'));
      assert.ok(card.includes('Lv. '+level));
      const detail=RatingView.detail(record,{level,metric,fav});
      assert.ok(detail.includes('value="'+level+'" selected'));
      for(const [section,skills] of [['own',record.subSkills.map(id=>BOX_ART.subSkill[id])],['best',row.bestSkills]]){
        const summary=detail.split('data-section="'+section+'"')[1].split('</summary>')[0];
        const icons=Array.from(summary.matchAll(/src="img\/subSkill\/(\d+)\.webp"/g),m=>BOX_ART.subSkill[m[1]]);
        assert.deepEqual(icons,skills.slice(0,level>=70?4:3),record.name+' '+section+' Lv. '+level);
      }
    }
  }
  const p=sample('Pikachu');
  const none={...p,runs:[pick(p,50)]};
  assert.match(RatingView.card(none,{level:70}),/aria-label="PR —"/);
  assert.doesNotMatch(RatingView.detail(none,{level:70}),/data-section="best"/);
  assert.match(RatingView.card(none,{level:'now'}),/8,743/);
  assert.match(RatingView.card(none,{level:'now'}),/aria-label="PR —"/);
});

// Drive the same controls as the browser. The fixture never invokes online services.
function boxFixture(pokemon,archive=records,maxData){
  const events={change:[],click:[]},storage=new Map();
  const context=vm.createContext({
    RATING_DATA:{...RATING_DATA,records:archive},BERRY_MAX_DATA:maxData,BOX_ART,YIELDS,
    BoxStore:{live:{pokemon}},food:YIELDS,
    names:Object.fromEntries([...pokemon.map(r=>[r.id,r.name]),...(maxData?.evolved||[]).map(r=>[r.evolvedId,r.evolvedName])]),monName:id=>id,
    Visual:{item:()=>'',full:()=>'',skill:()=>''},ing:()=>'',icon:()=>'',matches:()=>true,
    blank:()=>'',toolbar(){},render(){},localize(){},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    uiText:{},location:{hash:'#box'},document:{addEventListener(k,fn){events[k]?.push(fn)},querySelector(){return null}}
  });
  context.window=context;
  for(const name of ['production','ratings-view','ratings','box']){
    vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),context);
  }
  function press(key,value=''){
    const el={dataset:{['pr'+key[0].toUpperCase()+key.slice(1)]:value},hasAttribute:s=>s==='data-pr-'+key};
    for(const fn of events.click)fn({target:{closest:s=>s.includes('[data-pr-'+key+']')?el:null}});
  }
  function change(key,value){
    const id={sort:'bx-order',berry:'bx-berry'}[key]||'';
    for(const fn of events.change)fn({target:{id,dataset:id?{}:{prKey:key},value,matches:()=>false}});
  }
  function detailChange(key,value){
    const root={querySelectorAll:()=>[],querySelector:()=>null};
    const target={dataset:{rv:key},value,tagName:'SELECT',matches:s=>s==='select[data-rv]',closest:s=>s==='.rv-detail'?root:null};
    for(const fn of events.change)fn({target});
    return root.innerHTML;
  }
  return {ratings:context.Ratings,view:context.Box.view,press,change,detailChange,storage};
}

test('both Box layouts sort PR in both directions with zero before missing measurements',()=>{
  const cohort=['Pikachu','Feraligatr','Sceptile'].map((name,i)=>{
    const p=sample(name),row=pick(p,i===0?60:50);
    return {...p,runs:[{...row,pr:[50,0,100][i]}]};
  });
  const other={...cohort[1],mint:true};
  const {view,press,change}=boxFixture([other,...cohort],cohort);
  change('metric','total');
  for(const layout of ['cards','compact']){
    press('layout',layout);
    for(const level of ['now','50','60','70'])assert.ok(view().includes('data-pr-level="'+level+'"'));
    for(const [sort,order] of [['pr',[2,1,0]],['prasc',[1,2,0]]]){
      change('sort',sort);
      const ids=Array.from(view().matchAll(/data-box="detail" data-i="(\d+)"/g),m=>+m[1]);
      assert.deepEqual(ids,[...order.map(i=>i+1),0]);
    }
  }
});

test('preview changes the badge and locked slots without editing the Box, Current removes PR and PR filters',()=>{
  const p=sample('Pikachu'),original=JSON.stringify(p);
  const {press,change,view,ratings,storage}=boxFixture([p]);
  for(const [level,locked] of [['50',3],['60',2],['70',1]]){
    press('level',level);
    const html=view();
    assert.match(html,new RegExp('class="level">Lv. '+level+'<'));
    assert.equal((html.match(/class="off"/g)||[]).length,locked);
    assert.ok(html.includes('aria-label="PR '+pick(p,+level).pr+'"'));
    assert.doesNotMatch(html,/PR comparison|#box\/ratings/);
  }
  change('min','98');
  press('level','now');
  assert.match(view(),/class="level">Lv. 15</);
  assert.equal((view().match(/class="off"/g)||[]).length,6);
  for(const key of ['cards','compact']){
    press('layout',key);
    assert.doesNotMatch(view(),/rv-mini|rv-donut|data-pr-key|data-pr-guide|data-pr-fav|PR \d+/);
    assert.equal(Object.keys(ratings.sorts()).length,0);
    assert.equal(ratings.ratingInfo(p),'');
    assert.equal(ratings.guidance(p),'');
  }
  assert.match(view(),/Nº 001 · Lv. 15/);
  assert.equal(storage.get('my-sleep-dex.box.layout'),'compact');
  press('level','50');
  assert.doesNotMatch(view(),/data-box="detail"/);
  change('min','0');
  assert.match(view(),/Nº 001 · Lv. 50/);
  assert.equal(JSON.stringify(p),original);
});

test('specialty uses actual food identities and no unrelated PR as a substitute',()=>{
  const {ratings,change,press,view}=boxFixture(records);
  for(const [ingredients,primary,aba] of [
    [[8,8,8],'ingA',false],[[8,8,13],'ingA',false],[[8,13,13],'ingB',false],
    [[8,13,8],'ingB',true],[[8,13,1],'ingB',false],[[8,13],'manual',false]
  ]){
    const plan=ratings.plan({id:'9',ingredients});
    assert.equal(plan.primary,primary);
    assert.equal(!!plan.aba,aba);
  }
  for(const id of ['151','491','unknown'])assert.equal(ratings.plan({id,ingredients:[8,8,8]}).primary,'manual');
  const v=records.find(r=>r.name==='Vaporeon'),fly=records.find(r=>r.name==='Flygon');
  assert.equal(ratings.entry(v).metric,'skill');
  assert.equal(ratings.entry(v).row.pr,99);
  assert.equal(ratings.entry(fly).metric,'ingA');
  assert.equal(ratings.entry(fly).row,undefined);
  assert.equal(ratings.entry(sample('Feraligatr')).metric,'total');
  assert.ok(!('value' in ratings.sorts())&&!('peak' in ratings.sorts()));
  change('condition','exact');
  assert.equal((view().match(/data-box="detail"/g)||[]).length,8);
  change('metric','total');
  assert.equal(ratings.entry(v).row.pr,72);
  assert.equal((view().match(/data-box="detail"/g)||[]).length,13);
  assert.match(view(),/data-pr-fav/);
  press('fav');
  assert.equal(ratings.entry(v).row,undefined);
  assert.equal(ratings.entry(sample('Pikachu')).row.fav,true);
  change('metric','skill');
  assert.doesNotMatch(view(),/data-pr-fav/);
  assert.equal(ratings.entry(v).fav,false);
  assert.doesNotMatch(ratings.ratingInfo(v),/data-rv="fav"|Favorite Berry/);
  change('metric','auto');
  change('condition','all');
  change('target','ingA');
  press('layout','compact');
  assert.equal((view().match(/data-box="detail"/g)||[]).length,4);
  const aba={id:'9',ingredients:[8,13,8]};
  assert.doesNotMatch(ratings.guidance(aba),/A returns/);
  press('level','60');
  assert.match(ratings.guidance(aba),/A returns/);
  assert.equal(ratings.entry(aba).metric,'ingB');
});

test('an unmeasured Favorite Berry selection never reuses the regular peak',()=>{
  const regular=pick(sample('Pikachu'),50);
  const sparse={...sample('Pikachu'),runs:[regular]};
  const details=RatingView.detail(sparse,{level:'50',fav:true,metric:'total'});
  assert.doesNotMatch(details,/data-section="best"/);
  assert.match(details,/Select the rated Berry/);
});

test('the 10 new Box builds and the 3 original builds have three complete Total Strength levels',()=>{
  const cohort=[6,10,13,16,22,27,29,37,43,45,79,80,109];
  for(const no of cohort){
    const record=records.find(r=>r.no===no);
    assert.ok(record,'Box '+no);
    for(const level of [50,60,70]){
      const row=pick(record,level);
      assert.equal(row.level,level);
      assert.equal(row.bestSkills.length,level===70?4:3);
      assert.ok(row.value>0&&row.peak>=row.value);
      const paired=pick(record,level,'total',true);
      if(paired){
        assert.equal(paired.pool,row.pool);
        assert.ok(paired.value>row.value);
      }
    }
  }
  const t=records.find(r=>r.no===80);
  assert.deepEqual([50,60,70].map(l=>pick(t,l).pr),[67,66,96]);
  assert.deepEqual([50,60,70].map(l=>pick(records.find(r=>r.no===6),l).pr),[99,99,99]);
});

// Tiny in-memory fixtures intentionally leave gaps. They never write to a saved archive.
function maxFixture(){
  const pikachu=sample('Pikachu'),feraligatr=sample('Feraligatr');
  const row=(pr,level=50,fav=false)=>({level,metric:'total',fav,skillLevel:7,pr,value:pr*100,rank:100-pr,pool:100});
  const current={...pikachu,maxSkillLevel:7,runs:[row(61),row(62,70)]};
  const evolved={...current,evolvedId:'26',evolvedName:'Raichu',evolvedBerry:4,evolvedMainSkill:1,evolvedType:4,
    runs:[row(75),row(80,50,true),{...row(76,70),peak:8800}]};
  const final={...feraligatr,maxSkillLevel:7,runs:[row(51)]};
  return {date:'2026-12-31',source:RATING_DATA.source,settings:{...settings,mainSkillMode:'max'},records:[current,final],evolved:[evolved]};
}

test('MAX previews match the original helper, keep favorite and level gaps, and leave historical rows intact',()=>{
  const p=sample('Pikachu'),v=records.find(r=>r.name==='Vaporeon'),before=JSON.stringify(p);
  const data=maxFixture(),{ratings,press,change,view}=boxFixture([p,v],records,data);
  assert.equal(ratings.entry(p).row.pr,61);
  assert.equal(ratings.entry(v).row.pr,99);
  assert.equal(ratings.entry(p).record.boxNow,undefined);
  assert.match(view(),/class="pr-max" title="Main Skill MAX">MAX 7/);
  assert.match(view(),/data-pr-key="berryMode"/);
  assert.doesNotMatch(view(),/Skill swap tested/);
  for(const patch of [{mint:!p.mint},{skillLevel:7},{ribbon:4},{type:1},{berry:1},{shiny:true},
      {nature:'Serious'},{mainSkill:4},{ingredients:[5,11,3]},{subSkills:[6,8,9,10,18]}]){
    assert.equal(ratings.entry({...p,...patch}).record,undefined);
    assert.equal(ratings.match({...p,...patch},'evolved'),undefined);
  }
  change('metric','total');
  assert.equal(ratings.entry(p).row.pr,61);
  assert.equal(ratings.entry(v).row.pr,72);
  assert.equal(ratings.score(ratings.entry(p),'gain'),-Infinity);
  press('fav');
  assert.equal(ratings.entry(p).row,undefined);
  assert.doesNotMatch(ratings.ratingInfo(p),/data-section="best"|data-section="own"|data-section="swap"/);
  change('berryMode','box');
  assert.equal(ratings.entry(p).row.pr,96);
  assert.match(view(),/Skill swap tested/);
  change('condition','alt');
  change('berryMode','max');
  assert.match(view(),/value="all" selected>All builds/);
  press('fav');
  press('level','70');
  assert.equal(ratings.entry(p).row.pr,62);
  press('level','60');
  assert.equal(ratings.entry(p).row,pick(p,60));
  assert.doesNotMatch(view(),/pr-max|data-pr-key="berryMode"/);
  press('level','now');
  assert.doesNotMatch(view(),/pr-max|rv-donut|data-pr-key/);
  assert.equal(JSON.stringify(p),before);
});

test('final evolution uses projected art, type and Berry in both layouts and keeps the Box index',()=>{
  const data=maxFixture(),p={...data.records[0],id:'258',name:'Mudkip',type:3,berry:3,mainSkill:13};
  data.records=[p];
  data.evolved=[{...p,evolvedId:'260',evolvedName:'Swampert',evolvedBerry:9,evolvedMainSkill:13,evolvedType:9}];
  const {view,change,press,ratings}=boxFixture([p],[],data);
  change('berry','9');
  assert.doesNotMatch(view(),/data-box="detail"/);
  change('berryMode','evolved');
  assert.equal(ratings.entry(p).record.id,'260');
  assert.match(view(),/Swampert Lv. 50/);
  assert.match(view(),/img\/dex\/260\.webp/);
  assert.match(view(),/img\/type\/9\.webp/);
  for(const layout of ['cards','compact']){
    press('layout',layout);
    assert.match(view(),/data-box="detail" data-i="0"/);
    assert.match(view(),/img\/berry\/9\.webp/);
    assert.match(view(),/MAX 7/);
  }
  change('berry','3');
  assert.doesNotMatch(view(),/data-box="detail"/);
  change('berryMode','max');
  assert.match(view(),/img\/berry\/3\.webp/);
  assert.equal(p.id,'258');
  assert.equal(p.berry,3);
});

test('final form fallback is limited to species with no evolution left',()=>{
  const data=maxFixture(),p=sample('Pikachu'),f=sample('Feraligatr');
  data.evolved=[];
  const {ratings,change,detailChange}=boxFixture([p,f],records,data);
  change('berryMode','evolved');
  assert.equal(ratings.entry(f).row.pr,51);
  assert.equal(ratings.entry(p).record,undefined);
  assert.match(ratings.ratingInfo(p),/No saved result for this build/);
  assert.doesNotMatch(ratings.ratingInfo(p),/rv-donut/);
  assert.match(detailChange('berryMode','max'),/aria-label="PR 61"/);
  assert.equal(ratings.entry(p).row,undefined);
});

test('individual form switching compares the same helper with separate MAX and Box builds and optional peaks',()=>{
  const p=sample('Pikachu'),{ratings,detailChange,change}=boxFixture([p],records,maxFixture());
  const detail=ratings.ratingInfo(p);
  assert.match(detail,/Pikachu · Main Skill MAX 7/);
  assert.doesNotMatch(detail,/value="60"|data-section="best"|of peak|undefined|NaN/);
  assert.equal(ratings.score(ratings.entry(p),'ratio'),-Infinity);
  let html=detailChange('berryMode','evolved');
  assert.match(html,/value="evolved" selected>Raichu · Main Skill MAX 7/);
  assert.match(html,/aria-label="PR 75"/);
  html=detailChange('level','70');
  assert.match(html,/rv-peak-only/);
  assert.match(html,/8,800/);
  assert.doesNotMatch(html,/data-section="best"|undefined|NaN/);
  html=detailChange('berryMode','box');
  assert.match(html,/value="box" selected>Pikachu · Main Skill Lv. 1/);
  assert.match(html,/data-section="best"/);
  assert.equal(ratings.entry(p).row.pr,61);
  change('berryMode','evolved');
  assert.equal(ratings.score(ratings.entry(p),'prgain'),5);
  assert.equal(ratings.score(ratings.entry(p),'gain'),500);
});

test('MAX CSV retains every legacy observation and exports each measured form once with the evaluated skill level',()=>{
  const data=maxFixture(),{ratings}=boxFixture(records,records,data);
  const [header,...lines]=ratings.csv().split('\r\n');
  const split=s=>Array.from(s.matchAll(/(?:^|,)"((?:""|[^"])*)"/g),m=>m[1].replaceAll('""','"'));
  const keys=split(header);
  const rows=lines.map(line=>Object.fromEntries(split(line).map((cell,i)=>[keys[i],cell])));
  assert.equal(ratings.csvRowCount,lines.length);
  assert.equal(lines.length,Ratings.csvRowCount+6);
  assert.deepEqual(lines.slice(0,Ratings.csvRowCount),Ratings.csv().split('\r\n').slice(1));
  const max=rows.slice(Ratings.csvRowCount);
  assert.ok(max.every(r=>r['Main Skill Lv.']==='7'&&r['Rating date']===data.date&&JSON.parse(r.Settings).mainSkillMode==='max'));
  assert.equal(max.filter(r=>r.Build==='Main Skill MAX').length,3);
  const evolved=max.filter(r=>r.Build==='Final Evolution · MAX');
  assert.equal(evolved.length,3);
  assert.ok(evolved.every(r=>r.Pokémon==='Raichu'&&r['Box Pokémon']==='Pikachu'&&r['Box Main Skill Lv.']==='1'));
  assert.equal(evolved[0]['Species peak'],'');
});

test('local MAX archive connects each saved observation to the correct Box build and exports it once',()=>{
  const local={};
  vm.runInNewContext(fs.readFileSync(require.resolve('../berry-max-data.js'),'utf8'),{window:local});
  const data=local.BERRY_MAX_DATA;
  const helpers=[...new Map([...data.records,...data.evolved].map(r=>[r.no,r])).values()];
  const {ratings,change,press,view}=boxFixture(helpers,records,data);
  assert.equal(data.settings.mainSkillMode,'max');
  change('metric','total');
  let measured=0;
  for(const [mode,group] of [['max',data.records],['evolved',data.evolved]]){
    change('berryMode',mode);
    for(const r of group){
      const helper=helpers.find(p=>p.no===r.no);
      assert.equal(ratings.match(helper,mode).id,r.evolvedId??r.id);
      for(const row of r.runs){
        assert.ok([50,70].includes(row.level));
        assert.equal(row.skillLevel,r.maxSkillLevel);
        press('level',String(row.level));
        if(row.fav)press('fav');
        assert.equal(ratings.entry(helper).row,row);
        assert.match(ratings.ratingInfo(helper),/Main Skill MAX/);
        if(row.fav)press('fav');
        measured++;
      }
    }
    if(helpers.length)assert.doesNotMatch(view(),/undefined|NaN/);
  }
  assert.equal(ratings.csvRowCount,Ratings.csvRowCount+measured);
});
