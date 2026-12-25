// In-memory projections only. These synthetic fixtures never write a score file.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
global.window=global;
for(const file of ['dex','production','img/box-art','yields'])require('../'+file+'.js');
const names=Object.fromEntries(DEX),read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const archive=records=>({date:'2030-02-02',source:'fixture',settings:{pool:'Intra-Species'},records});
function helper(no,id,extras={}){
  const p={no,id,...Production.defaults(id),name:names[id],nature:'Bold',level:18,skillLevel:1,
    mint:false,shiny:false,ribbon:0,subSkills:[2,15,6,8,9],...extras};
  return {...p,foods:p.ingredients.map(k=>YIELDS[k-1].name)};
}
function row(metric,level,pr,value,fav=false,skillLevel=6){
  const unit=metric==='total'?'strength/day':metric==='skill'?'times/day':'ingredients/day';
  return {metric,level,pr,value,fav,skillLevel,unit,rank:'10.4 K',pool:'204.0 K',peak:value+1,
    bestNature:'Brave',bestSkills:['Helping Bonus','Helping Speed M','Ingredient Finder M','Helping Speed S'].slice(0,level>=70?4:3),
    bestFoods:['Fancy Apple','Greengrass Corn','Large Leek'].slice(0,level>=60?3:2),bestSkillLevel:4,measuredAt:'2030-02-01'};
}
function final(p,id,runs){
  const form=Production.defaults(id);
  return {...p,evolvedId:id,evolvedName:names[id],evolvedType:form.type,evolvedBerry:form.berry,evolvedMainSkill:form.mainSkill,
    ...(Production.specialty(id)==='Skills'?{maxSkillLevel:runs[0].skillLevel}:{}),runs};
}
const psychic=helper(1,'281',{mint:true,shiny:true});
const water=helper(2,'7',{ingredients:[8,13,8],nature:'Unknown'});
const grass=helper(3,'389');
const electric=helper(4,'25');
const forms=[
  final(psychic,'282',[{...row('skill',50,100,4.321),verifiedMint:true,verifiedNature:'Neutral'},row('skill',70,83,3.875)]),
  final(water,'9',[{...row('ingB',50,0,12.34,false,3),verifiedNature:'Brave'},row('ingB',60,76,23.45,false,3)]),
  final(grass,'389',[row('skill',50,21,2.345),row('skill',70,27,3.456),row('total',70,72,10000),row('total',70,88,15000,true)])
];
function fixture(pokemon=[psychic,water,grass,electric],data=archive(forms),berries){
  const events={click:[],change:[]};
  const ctx=vm.createContext({
    names,monName:id=>names[id],Production,BOX_ART,YIELDS,food:YIELDS,BoxStore:{live:{pokemon}},
    Visual:{item:()=>'',full:id=>'[art:'+id+']',skill:()=>''},ing:()=>'',icon:()=>'',blank:()=>'',q:'',
    matches(text){return text.includes(ctx.q)},toolbar(){},render(){},
    document:{addEventListener:(k,fn)=>events[k]?.push(fn),querySelector:()=>null},
    RATING_DATA:archive([{...grass,runs:[row('total',50,67,10234),row('total',60,66,13000)]}]),
    BERRY_MAX_DATA:berries||{...archive([{...electric,maxSkillLevel:7,runs:[row('total',50,12,10123,false,7)]}]),
      evolved:[{...final(electric,'26',[row('total',50,43,16789,false,7)]),maxSkillLevel:7}]},
    FINAL_RATINGS:data
  });
  ctx.window=ctx;
  for(const file of ['translate','ratings-view','ratings','box'])vm.runInContext(read(file+'.js'),ctx);
  ctx.localize=()=>{}; // tr() runs against the actual dictionary without a document tree.
  const change=(key,value)=>{
    const id=key==='sort'?'bx-order':'';
    for(const fn of events.change)fn({target:{id,dataset:id?{}:{prKey:key},value,matches:()=>false}});
  };
  const press=(key,value='')=>{
    const el={dataset:{['pr'+key[0].toUpperCase()+key.slice(1)]:value},hasAttribute:s=>s==='data-pr-'+key};
    for(const fn of events.click)fn({target:{closest:s=>s.includes('[data-pr-'+key+']')?el:null}});
  };
  const detail=(key,value,advice)=>{
    const root={querySelectorAll:()=>[],querySelector:()=>null};
    const modal={querySelector:s=>s==='.pr-advice'?advice:null};
    const target={dataset:{rv:key},value,tagName:'SELECT',matches:s=>s==='select[data-rv]',closest:s=>s==='.rv-detail'?root:s==='dialog'?modal:null};
    for(const fn of events.change)fn({target});
    return root.innerHTML;
  };
  return {ctx,change,press,detail,ratings:ctx.Ratings,view:ctx.Box.view};
}

test('final projections bind to the original ordered build and keep both Box layouts searchable',()=>{
  const {ctx,view,press,ratings,change}=fixture(),before=JSON.stringify(ctx.BoxStore.live);
  assert.equal(ratings.entry(psychic).record.id,'282');
  assert.equal(ratings.entry(grass).record.evolvedId,undefined);
  assert.equal(ratings.entry(electric).row.pr,12);
  change('berryMode','evolved');
  assert.equal(ratings.entry(electric).row.pr,43);
  assert.equal(ratings.entry(psychic).row.pr,100);
  for(const patch of [{id:'282'},{shiny:false},{ribbon:1},{mint:false},{nature:'Modest'},{mainSkill:2},
      {skillLevel:3},{berry:8},{type:8},{ingredients:[5,16,5]},{subSkills:[15,2,6,8,9]}]){
    assert.equal(ratings.entry({...psychic,...patch}).record,undefined);
  }
  for(const layout of ['cards','compact']){
    press('layout',layout);
    for(const q of ['#001','Kirlia','Gardevoir']){
      ctx.q=q;
      const html=view();
      assert.match(html,/Nº 001/);
      assert.match(html,/→ Gardevoir/);
      assert.match(html,/MAX 6/);
      assert.match(html,/aria-label="PR 100"/);
      assert.doesNotMatch(html,/undefined|NaN|Torterra/);
    }
    ctx.q='#003';
    assert.doesNotMatch(view(),/→ Torterra/);
  }
  ctx.q='';
  press('level','now');
  assert.match(view(),/Kirlia/);
  assert.doesNotMatch(view(),/Gardevoir|data-pr-key|rv-donut/);
  assert.equal(JSON.stringify(ctx.BoxStore.live),before);
});

test('sparse final observations, PR zero, legacy Box ratings and the Favorite filter stay independent',()=>{
  const {ratings,view,press,change,detail}=fixture();
  const ids=()=>Array.from(view().matchAll(/data-box="detail" data-i="(\d+)"/g),m=>+m[1]);
  for(const layout of ['cards','compact']){
    press('layout',layout);
    change('sort','pr');assert.deepEqual(ids(),[0,2,3,1]);
    change('sort','prasc');assert.deepEqual(ids(),[1,3,2,0]);
  }
  change('metric','total');
  assert.equal(ratings.entry(grass).row,undefined);
  assert.doesNotMatch(ratings.ratingInfo(grass),/data-section="(own|best)"/);
  assert.match(detail('finalMode','box'),/aria-label="PR 67"/);
  assert.doesNotMatch(detail('finalMode','final'),/aria-label="PR 67"/);
  change('condition','exact');assert.deepEqual(ids(),[3]);
  change('condition','missing');assert.deepEqual(ids(),[0,1,2]);
  change('finalMode','box');
  assert.equal(ratings.entry(grass).row.pr,67);
  assert.equal(ratings.entry(electric).row.pr,12);
  change('finalMode','final');change('condition','exact');
  press('level','70');press('fav');
  assert.equal(ratings.entry(grass).row.pr,88);
  assert.equal(ratings.score(ratings.entry(grass),'prgain'),16);
  assert.equal(ratings.score(ratings.entry(grass),'gain'),5000);
  change('metric','skill');
  assert.equal(ratings.entry(grass).fav,false);
  assert.equal(ratings.entry(grass).row.pr,27);
  assert.doesNotMatch(view(),/data-pr-fav/);
  press('level','60');
  assert.equal(ratings.entry(grass).row,undefined);
  assert.match(ratings.ratingInfo(grass),/value="60" selected/);
  assert.doesNotMatch(ratings.ratingInfo(grass),/data-section="best"/);
});

test('skill guidance follows the selected profile inside a dialog without changing the Box filter',()=>{
  const {ratings,detail,change,ctx}=fixture([grass]);
  change('metric','total');change('finalMode','box');
  const first=ratings.ratingInfo(grass),advice={outerHTML:ratings.guidance(grass)};
  assert.match(first,/value="box" selected>Torterra · Main Skill Lv\. 1/);
  assert.match(advice.outerHTML,/Box ratings use the saved Main Skill level\./);
  assert.doesNotMatch(advice.outerHTML,/MAX/);
  assert.match(detail('finalMode','final',advice),/value="final" selected>Torterra · Final · Main Skill MAX 6/);
  assert.match(advice.outerHTML,/Main Skill MAX/);
  assert.doesNotMatch(ratings.guidance(grass),/MAX/);
  detail('finalMode','box',advice);
  assert.doesNotMatch(advice.outerHTML,/MAX/);
  vm.runInContext("lang='zh'",ctx);
  assert.equal(ctx.tr('Box ratings use the saved Main Skill level.'),'Box 历史评分沿用存档时的主技能等级。');
});

test('RaenonX Total strength units translate in details and retain their exact CSV spelling',()=>{
  const observed={...row('total',50,31,500),unit:'Total strength'};
  const {ratings,change,ctx}=fixture([grass],archive([final(grass,'389',[observed])]));
  change('metric','total');
  assert.match(ratings.ratingInfo(grass),/<b>Total strength<\/b>/);
  assert.equal(ctx.tr(observed.unit),'Total strength');
  const csv=ratings.csv();
  vm.runInContext("lang='zh'",ctx);
  assert.equal(ctx.tr(observed.unit),'总能量');
  assert.equal(ctx.tr(observed.unit),ctx.tr('Total Strength'));
  assert.equal(ratings.csv(),csv);
  assert.match(csv,/"Total strength"/);
});

test('narrow Box sort labels distinguish the two Favorite changes from their first few characters',()=>{
  const {ratings,change,ctx}=fixture();
  change('metric','total');
  const {prgain,gain}=ratings.sorts();
  assert.match(prgain,/^Δ PR/);
  assert.match(gain,/^Δ Strength/);
  vm.runInContext("lang='zh'",ctx);
  assert.match(ctx.tr(prgain),/^Δ PR/);
  assert.match(ctx.tr(gain),/^Δ 能量/);
});

test('zero percentiles stay measured across specialties, while null and absent PR stay missing',()=>{
  const incomplete=helper(5,'281',{shiny:true});
  const records=[
    final(incomplete,'282',[row('skill',50,null,1)]),
    final(grass,'389',[row('skill',50,undefined,1)]),
    final(psychic,'282',[row('skill',50,0,1)]),
    final(water,'9',[row('ingB',50,0,1,false,3)])
  ];
  const zero=row('total',50,0,1234,false,7);
  const berries={...archive([{...electric,maxSkillLevel:7,runs:[zero,row('total',50,null,2020,true,7)]}]),
    evolved:[final(electric,'26',[zero])]};
  const {ratings,ctx,view,change,press}=fixture([incomplete,grass,psychic,water,electric],archive(records),berries);
  const ids=()=>Array.from(view().matchAll(/data-box="detail" data-i="(\d+)"/g),m=>+m[1]);
  for(const lang of ['en','zh']){
    vm.runInContext("lang='"+lang+"'",ctx);
    assert.equal(ctx.tr('PR 0'),'PR 0');
    assert.equal(ctx.tr('Unrated only'),lang==='en'?'Unrated only':'仅看未评分');
    for(const layout of ['cards','compact']){
      press('layout',layout);
      change('condition','all');
      for(const sort of ['pr','prasc']){
        change('sort',sort);
        assert.deepEqual(ids(),[2,3,4,0,1]);
      }
      change('condition','exact');
      assert.deepEqual(ids(),[2,3,4]);
      assert.equal((view().match(/aria-label="PR 0"/g)||[]).length,3);
      change('min','80');assert.deepEqual(ids(),[]);
      change('min','0');change('condition','missing');assert.deepEqual(ids(),[0,1]);
    }
    for(const p of [psychic,water,electric]){
      const panel=ratings.ratingInfo(p);
      assert.match(panel,/aria-label="PR 0"/);
      assert.match(panel,/data-section="best"/);
      assert.match(panel,/10\.4 K \/ 204\.0 K/);
    }
    assert.doesNotMatch(ratings.ratingInfo(incomplete),/aria-label="PR 0"|data-section="best"/);
    change('berryMode','evolved');
    assert.equal(ratings.entry(electric).row.pr,0);
    change('berryMode','max');change('metric','total');press('fav');
    assert.equal(ratings.entry(electric).row,undefined);
    assert.doesNotMatch(ratings.ratingInfo(electric),/data-section="best"/);
    change('metric','auto');
    const [head,...lines]=ratings.csv().split('\r\n').map(s=>s.slice(1,-1).split('","'));
    assert.equal(lines.length,ratings.csvRowCount);
    assert.equal(lines.length,6); // two legacy, two Berries and two final-form rows
    assert.equal(lines.filter(r=>r[head.indexOf('PR')]==='0').length,4);
  }
});

test('Ingredient Count B for ABA uses natural skill level and preserves separate peak, target, units and food slots',()=>{
  const {ratings,press,change,detail,view}=fixture([water]);
  assert.equal(ratings.entry(water).metric,'ingB');
  assert.match(view(),/→ Blastoise/);
  assert.match(view(),/Lv\. 3<\/small>/);
  assert.doesNotMatch(view(),/MAX \d/);
  const panel=ratings.ratingInfo(water);
  assert.match(panel,/Blastoise · Final · Natural skill level/);
  assert.match(panel,/Soothing Cacao/);
  assert.match(panel,/ingredients\/day/);
  assert.match(panel,/10.4 K \/ 204.0 K/);
  assert.match(panel,/data-section="own"[\s\S]+?Brave[\s\S]+?Lv\. 3/);
  assert.match(panel,/data-section="best"[\s\S]+?Lv\. 4/);
  const best=detail('level','60').split('data-section="best"')[1].split('</summary>')[0];
  assert.equal((best.match(/img\/food\//g)||[]).length,3);
  assert.equal((best.match(/img\/subSkill\//g)||[]).length,3);
  press('level','60');
  assert.equal(ratings.entry(water).row.pr,76);
  assert.match(ratings.guidance(water),/ABA uses Ingredient Count B only/);
  change('metric','ingA');
  assert.equal(ratings.entry(water).row,undefined);
  assert.doesNotMatch(ratings.ratingInfo(water),/data-section="best"/);
  press('level','70');
  assert.doesNotMatch(view(),/Lv\. [13]<\/small>/);
});

test('Skills show the measured MAX, verified Mint, bilingual guidance and no implicit Total Strength',()=>{
  const {ctx,ratings,change,press}=fixture();
  const panel=ratings.ratingInfo(psychic);
  assert.match(panel,/Gardevoir · Final · Main Skill MAX 6/);
  assert.match(panel,/Neutralizing Mint/);
  assert.match(panel,/4\.321/);
  assert.match(panel,/times\/day/);
  assert.doesNotMatch(panel,/data-rv="fav"/);
  vm.runInContext("lang='zh'",ctx);
  const tr=s=>vm.runInContext('tr('+JSON.stringify(s)+')',ctx);
  for(const text of ['Skills + Ingredients · Final','Gardevoir · Final · Main Skill MAX 6','Ingredient Count B','Expected skill count','Output unit','Favorite Berry']){
    assert.match(tr(text),/[\u4e00-\u9fff]/u);
  }
  vm.runInContext("lang='en'",ctx);
  assert.equal(tr('Expected skill count'),'Expected skill count');
  change('metric','total');press('fav');
  assert.equal(ratings.entry(psychic).row,undefined);
  assert.doesNotMatch(ratings.ratingInfo(psychic),/data-section="best"/);
});

test('Halloween forms and distinct builds stay separate, including Mint search in both languages',()=>{
  const purple=helper(1,'9005-A2'),orange=helper(2,'9005');
  const other=helper(3,'9005',{subSkills:[15,2,6,8,9]});
  const minted=helper(4,'715',{nature:'Naive',mint:true});
  const list=[purple,orange,other,minted];
  const runs=list.map((p,i)=>final(p,p.id,[{...row('skill',50,20+i,1),verifiedNature:p.mint?'Neutral':p.nature,verifiedMint:p.mint}]));
  const {ctx,view,press,ratings}=fixture(list,archive(runs));
  assert.equal(ratings.entry({...purple,id:'133'}).row,undefined);
  assert.equal(ratings.entry({...minted,mint:false}).row,undefined);
  for(const lang of ['en','zh']){
    vm.runInContext("lang='"+lang+"'",ctx);
    assert.equal(ctx.tr('Neutralizing Mint'),lang==='zh'?'性格薄荷':'Neutralizing Mint');
    for(const layout of ['cards','compact']){
      press('layout',layout);
      list.forEach((p,i)=>{
        ctx.q='#00'+(i+1);
        const page=view();
        assert.ok(page.includes(p.name));
        assert.ok(page.includes(layout==='cards'?'img/dex/'+p.id+'.webp':'[art:'+p.id+']'));
        assert.ok(page.includes('aria-label="PR '+(20+i)+'"'));
      });
      for(const q of ['Naive','Neutral','Mint','薄荷']){
        ctx.q=q;
        const page=view();
        assert.match(page,/Nº 004/);
        assert.match(page,/Neutralizing Mint/);
        assert.doesNotMatch(page,/Eevee/);
      }
    }
  }
  const csv=ratings.csv();
  assert.ok(csv.includes('"1","Eevee (Halloween) (Purple)"'));
  for(const no of [2,3])assert.ok(csv.includes('"'+no+'","Eevee (Halloween) (Orange)"'));
  const line=csv.split('\r\n').find(s=>s.startsWith('"4","Noivern"'));
  assert.ok(line.includes('"Neutral"')&&line.endsWith('"true","0","Naive"'));
});

test('single-level strength settings never borrow a missing level, condition or legacy PR',()=>{
  const latias=helper(6,'380');
  const sample=final(latias,'380',[row('total',50,10,123),row('total',70,20,222),row('total',70,30,234,true)]);
  const {ratings,view,press,change}=fixture([latias,grass],archive([sample,forms[2]]));
  const ids=()=>Array.from(view().matchAll(/data-box="detail" data-i="(\d+)"/g),m=>+m[1]);
  change('metric','total');change('sort','order');
  for(const [level,fav,expected] of [['50',false,[0]],['50',true,[]],['70',false,[0,1]],['70',true,[0,1]]]){
    press('level',level);
    if(fav)press('fav');
    change('condition','exact');assert.deepEqual(ids(),expected);
    change('condition','missing');assert.deepEqual(ids(),[0,1].filter(n=>!expected.includes(n)));
    for(const [i,p] of [latias,grass].entries()){
      const item=ratings.entry(p);
      assert.equal(!!item.row,expected.includes(i));
      assert.equal(ratings.ratingInfo(p).includes('data-section="best"'),expected.includes(i));
      if(level==='50')assert.equal(ratings.score(item,'prgain'),-Infinity);
    }
    if(fav)press('fav');
  }
  const measured=ratings.csv().split('\r\n').filter(line=>/^"\d+","(?:Torterra|Latias)"/.test(line)&&line.includes('Final Evolution · MAX')&&line.includes('"Total Strength"'));
  assert.equal(measured.length,5);
  const at50=measured.filter(line=>line.includes('"50","Total Strength"'));
  assert.equal(at50.length,1);
  assert.match(at50[0],/^"6","Latias".*"Total Strength","None"/);
});

test('rating guide exposes the whole CSV as a native link until the dialog closes',async()=>{
  const {ctx,press,ratings}=fixture();
  let html,blob,closed,revoked;
  const link={};
  ctx.Blob=Blob;
  ctx.URL={
    createObjectURL(data){blob=data;return 'blob:ratings'},
    revokeObjectURL(url){revoked=url}
  };
  ctx.show=(_,body)=>{html=body};
  ctx.dialog={
    querySelector(selector){assert.equal(selector,'[data-rating-export]');return link},
    addEventListener(event,fn,options){assert.equal(event,'close');assert.ok(options.once);closed=fn}
  };
  press('guide');
  assert.match(html,/<a data-rating-export download="My-Sleep-Dex-PR-2030-02-02.csv">/);
  assert.equal(link.href,'blob:ratings');
  assert.equal(blob.type,'text/csv;charset=utf-8');
  assert.equal(Buffer.from(await blob.arrayBuffer()).toString(),'\uFEFF'+ratings.csv());
  assert.equal(revoked,undefined);
  closed();
  assert.equal(revoked,link.href);
});

test('CSV distinguishes natural and MAX builds, keeps both forms and never synthesizes a missing row',()=>{
  const {ratings}=fixture();
  const split=line=>Array.from(line.matchAll(/(?:^|,)"((?:""|[^"])*)"/g),m=>m[1].replaceAll('""','"'));
  const [header,...lines]=ratings.csv().split('\r\n').map(split);
  const table=lines.map(cells=>Object.fromEntries(header.map((k,i)=>[k,cells[i]])));
  assert.equal(ratings.csvRowCount,table.length);
  const measured=table.filter(r=>JSON.parse(r.Settings).mainSkillMode);
  assert.equal(measured.length,forms.flatMap(r=>r.runs).length);
  const natural=measured.find(r=>r.Pokémon==='Blastoise'&&r.Level==='50');
  assert.equal(natural['Box Pokémon'],'Squirtle');
  assert.equal(natural['Box Nature'],'Unknown');
  assert.equal(natural.Nature,'Brave');
  assert.equal(natural['Target ingredient'],'Soothing Cacao');
  assert.equal(natural.Unit,'ingredients/day');
  assert.equal(natural['Rating date'],'2030-02-01');
  assert.equal(natural['Main Skill Lv.'],'3');
  assert.equal(natural['Peak Main Skill Lv.'],'4');
  assert.equal(natural.PR,'0');
  assert.equal(natural.Sample,'2');
  assert.equal(measured.filter(r=>r.Pokémon==='Torterra'&&r.Metric==='Total Strength'&&r.Level==='50').length,0);
  const favorite=measured.find(r=>r['Favorite Berry']!=='None');
  assert.equal(favorite['Favorite Berry'],'Figy Berry');
  assert.equal(favorite['Active Sub Skills'].split(' / ').length,4);
  assert.equal(JSON.parse(favorite.Settings).mainSkillMode,'max');
});

const output=path.resolve(__dirname,'../v2-ratings.js');
if(fs.existsSync(output))test('generated final ratings round-trip through the site with exact forms, levels and conditions',()=>{
  const saved={};
  vm.runInNewContext(fs.readFileSync(output,'utf8'),{window:saved});
  const data=saved.FINAL_RATINGS;
  const {ratings,change,press}=fixture(data.records,data);
  const seen=new Set();
  for(const p of data.records){
    const rule=ratings.plan(p),skills=rule.specialty==='Skills';
    assert.ok(skills||rule.specialty==='Ingredients');
    assert.equal(names[p.evolvedId],p.evolvedName);
    assert.equal(Production.specialty(p.evolvedId),rule.specialty);
    for(const run of p.runs){
      const key=[p.no,p.evolvedId,run.level,run.metric,run.fav].join('/');
      assert.ok(!seen.has(key),key);seen.add(key);
      assert.ok([50,skills?70:60].includes(run.level));
      assert.ok(run.metric===rule.primary||(skills&&run.metric==='total'));
      if(run.fav)assert.equal(run.metric,'total');
      if(skills)assert.equal(run.skillLevel,p.maxSkillLevel);
      else assert.equal(YIELDS[rule.food-1].name,run.targetFood);
      press('level',String(run.level));change('metric',run.metric);
      if(run.fav)press('fav');
      const item=ratings.entry(p);
      assert.equal(item.row,run,key);
      assert.equal(item.record.id,p.evolvedId,key);
      assert.match(ratings.ratingInfo(p),/data-section="best"/);
      if(run.fav)press('fav');
    }
  }
  assert.equal(ratings.csvRowCount,seen.size+4); // two Box and two Berries observations from fixture()
});
