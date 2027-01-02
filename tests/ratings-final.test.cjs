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
const lucario=helper(3,'448');
const electric=helper(4,'25');
const forms=[
  final(psychic,'282',[{...row('skill',50,100,4.321),verifiedMint:true,verifiedNature:'Neutral'},row('skill',70,83,3.875)]),
  final(water,'9',[{...row('ingB',50,0,12.34,false,3),verifiedNature:'Brave'},row('ingB',60,76,23.45,false,3)]),
  final(lucario,'448',[row('skill',50,21,2.345),row('skill',70,27,3.456),row('total',70,72,10000),row('total',70,88,15000,true)])
];
function fixture(pokemon=[psychic,water,lucario,electric],data=archive(forms),berries){
  const events={click:[],change:[]};
  const ctx=vm.createContext({
    names,monName:id=>names[id],Production,BOX_ART,YIELDS,food:YIELDS,BoxStore:{live:{pokemon}},
    Visual:{item:()=>'',full:id=>'[art:'+id+']',skill:()=>''},ing:()=>'',icon:()=>'',blank:()=>'',q:'',
    matches(text){return text.includes(ctx.q)},toolbar(){},render(){},
    document:{addEventListener:(k,fn)=>events[k]?.push(fn),querySelector:()=>null}
  });
  const groups={
    RATING_DATA:archive([{...lucario,runs:[row('total',50,41,10234),row('total',60,42,13000)]}]),
    BERRY_MAX_DATA:berries||{...archive([{...electric,maxSkillLevel:7,runs:[row('total',50,12,10123,false,7)]}]),
      evolved:[{...final(electric,'26',[row('total',50,43,16789,false,7)]),maxSkillLevel:7}]},
    FINAL_RATINGS:data
  };
  ctx.window=ctx;
  for(const file of ['translate','ratings-view','ratings','box'])vm.runInContext(read(file+'.js'),ctx);
  ctx.applyPrivateRatings(groups);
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
  return {ctx,groups,events,change,press,detail,ratings:ctx.Ratings,view:ctx.Box.view};
}

test('final projections bind to the original ordered build and keep both Box layouts searchable',()=>{
  const {ctx,view,press,ratings,change}=fixture(),before=JSON.stringify(ctx.BoxStore.live);
  assert.equal(ratings.entry(psychic).record.id,'282');
  assert.equal(ratings.entry(lucario).record.evolvedId,undefined);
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
      assert.match(html,/data-box="detail" data-i="0"/);
      assert.doesNotMatch(html,/Nº \d+/);
      assert.match(html,/→ Gardevoir/);
      assert.match(html,/MAX 6/);
      assert.match(html,/aria-label="PR 100"/);
      assert.doesNotMatch(html,/undefined|NaN|Lucario/);
    }
    ctx.q='#003';
    assert.doesNotMatch(view(),/→ Lucario/);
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
  assert.equal(ratings.entry(lucario).row,undefined);
  assert.doesNotMatch(ratings.ratingInfo(lucario),/data-section="(own|best)"/);
  assert.match(detail('finalMode','box'),/aria-label="PR 41"/);
  assert.doesNotMatch(detail('finalMode','final'),/aria-label="PR 41"/);
  change('condition','exact');assert.deepEqual(ids(),[3]);
  change('condition','missing');assert.deepEqual(ids(),[0,1,2]);
  change('finalMode','box');
  assert.equal(ratings.entry(lucario).row.pr,41);
  assert.equal(ratings.entry(electric).row.pr,12);
  change('finalMode','final');change('condition','exact');
  press('level','70');press('fav');
  assert.equal(ratings.entry(lucario).row.pr,88);
  assert.equal(ratings.score(ratings.entry(lucario),'prgain'),16);
  assert.equal(ratings.score(ratings.entry(lucario),'gain'),5000);
  change('metric','skill');
  assert.equal(ratings.entry(lucario).fav,false);
  assert.equal(ratings.entry(lucario).row.pr,27);
  assert.doesNotMatch(view(),/data-pr-fav/);
  press('level','60');
  assert.equal(ratings.entry(lucario).row,undefined);
  assert.match(ratings.ratingInfo(lucario),/value="60" selected/);
  assert.doesNotMatch(ratings.ratingInfo(lucario),/data-section="best"/);
});

test('skill guidance follows the selected profile inside a dialog without changing the Box filter',()=>{
  const {ratings,detail,change,ctx}=fixture([lucario]);
  change('metric','total');change('finalMode','box');
  const first=ratings.ratingInfo(lucario),advice={outerHTML:ratings.guidance(lucario)};
  assert.match(first,/value="box" selected>Lucario · Main Skill Lv\. 1/);
  assert.match(advice.outerHTML,/Box ratings use the saved Main Skill level\./);
  assert.doesNotMatch(advice.outerHTML,/MAX/);
  assert.match(detail('finalMode','final',advice),/value="final" selected>Lucario · Final · Main Skill MAX 6/);
  assert.match(advice.outerHTML,/Main Skill MAX/);
  assert.doesNotMatch(ratings.guidance(lucario),/MAX/);
  detail('finalMode','box',advice);
  assert.doesNotMatch(advice.outerHTML,/MAX/);
  vm.runInContext("lang='zh'",ctx);
  assert.equal(ctx.tr('Box ratings use the saved Main Skill level.'),'宝可梦盒历史评分沿用存档时的主技能等级。');
});

test('RaenonX Total strength units translate in details and retain their exact CSV spelling',()=>{
  const observed={...row('total',50,31,500),unit:'Total strength'};
  const {ratings,change,ctx}=fixture([lucario],archive([final(lucario,'448',[observed])]));
  change('metric','total');
  assert.match(ratings.ratingInfo(lucario),/<b>Total strength<\/b>/);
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
    final(lucario,'448',[row('skill',50,undefined,1)]),
    final(psychic,'282',[row('skill',50,0,1)]),
    final(water,'9',[row('ingB',50,0,1,false,3)])
  ];
  const zero=row('total',50,0,1234,false,7);
  const berries={...archive([{...electric,maxSkillLevel:7,runs:[zero,row('total',50,null,2020,true,7)]}]),
    evolved:[final(electric,'26',[zero])]};
  const {ratings,ctx,view,change,press}=fixture([incomplete,lucario,psychic,water,electric],archive(records),berries);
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
  const minted=helper(4,'196',{nature:'Calm',mint:true});
  const list=[purple,orange,other,minted];
  const runs=list.map((p,i)=>final(p,p.id,[{...row('skill',50,20+i,1),verifiedNature:p.mint?'Neutral':p.nature,verifiedMint:p.mint}]));
  const {ctx,view,press,ratings}=fixture(list,archive(runs));
  assert.equal(ratings.entry({...purple,id:'133'}).row,undefined);
  assert.equal(ratings.entry({...minted,mint:false}).row,undefined);
  for(const lang of ['en','zh']){
    vm.runInContext("lang='"+lang+"'",ctx);
    assert.equal(ctx.tr('Neutralizing Mint'),lang==='zh'?'净白薄荷':'Neutralizing Mint');
    for(const layout of ['cards','compact']){
      press('layout',layout);
      list.forEach((p,i)=>{
        ctx.q='#00'+(i+1);
        const page=view();
        assert.ok(page.includes(p.name));
        assert.ok(page.includes(layout==='cards'?'img/dex/'+p.id+'.webp':'[art:'+p.id+']'));
        assert.ok(page.includes('aria-label="PR '+(20+i)+'"'));
      });
      for(const q of ['Calm','Neutral','Mint','薄荷']){
        ctx.q=q;
        const page=view();
        assert.match(page,/data-box="detail" data-i="3"/);
        assert.doesNotMatch(page,/Nº \d+/);
        assert.match(page,/Neutralizing Mint/);
        assert.doesNotMatch(page,/Eevee/);
      }
    }
  }
  const csv=ratings.csv();
  assert.ok(csv.includes('"1","Eevee (Halloween) (Purple)"'));
  for(const no of [2,3])assert.ok(csv.includes('"'+no+'","Eevee (Halloween) (Orange)"'));
  const line=csv.split('\r\n').find(s=>s.startsWith('"4","Espeon"'));
  assert.ok(line.includes('"Neutral"')&&line.endsWith('"true","0","Calm"'));
});

test('single-level strength settings never borrow a missing level, condition or legacy PR',()=>{
  const jolteon=helper(6,'135');
  const sample=final(jolteon,'135',[row('total',50,10,123),row('total',70,20,222),row('total',70,30,234,true)]);
  const {ratings,view,press,change}=fixture([jolteon,lucario],archive([sample,forms[2]]));
  const ids=()=>Array.from(view().matchAll(/data-box="detail" data-i="(\d+)"/g),m=>+m[1]);
  change('metric','total');change('sort','order');
  for(const [level,fav,expected] of [['50',false,[0]],['50',true,[]],['70',false,[0,1]],['70',true,[0,1]]]){
    press('level',level);
    if(fav)press('fav');
    change('condition','exact');assert.deepEqual(ids(),expected);
    change('condition','missing');assert.deepEqual(ids(),[0,1].filter(n=>!expected.includes(n)));
    for(const [i,p] of [jolteon,lucario].entries()){
      const item=ratings.entry(p);
      assert.equal(!!item.row,expected.includes(i));
      assert.equal(ratings.ratingInfo(p).includes('data-section="best"'),expected.includes(i));
      if(level==='50')assert.equal(ratings.score(item,'prgain'),-Infinity);
    }
    if(fav)press('fav');
  }
  const measured=ratings.csv().split('\r\n').filter(line=>/^"\d+","(?:Lucario|Jolteon)"/.test(line)&&line.includes('Final Evolution · MAX')&&line.includes('"Total Strength"'));
  assert.equal(measured.length,5);
  const at50=measured.filter(line=>line.includes('"50","Total Strength"'));
  assert.equal(at50.length,1);
  assert.match(at50[0],/^"6","Jolteon".*"Total Strength","None"/);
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
  assert.equal(measured.filter(r=>r.Pokémon==='Lucario'&&r.Metric==='Total Strength'&&r.Level==='50').length,0);
  const favorite=measured.find(r=>r['Favorite Berry']!=='None');
  assert.equal(favorite['Favorite Berry'],'Cheri Berry');
  assert.equal(favorite['Active Sub Skills'].split(' / ').length,4);
  assert.equal(JSON.parse(favorite.Settings).mainSkillMode,'max');
});

test('synthetic final ratings round-trip with exact forms, levels and conditions',()=>{
  const data=archive(forms.map(r=>({...r,runs:r.runs.map(run=>run.metric==='ingB'?{...run,targetFood:r.foods[1]}:run)})));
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

test('pair, disconnect and pair again replace private data without stale indexes or duplicate controls',()=>{
  const {ctx,events,groups,ratings,view,press,change,detail}=fixture();
  const original=ratings.csv(),listeners=[events.click.length,events.change.length];
  const payload=JSON.stringify(groups),box=JSON.stringify(ctx.BoxStore.live);
  assert.ok(ratings.csvRowCount>0);
  assert.equal(ctx.RATING_DATA,undefined);
  assert.equal(ctx.BERRY_MAX_DATA,undefined);
  assert.equal(ctx.FINAL_RATINGS,undefined);
  press('layout','compact');
  assert.match(ratings.ratingInfo(psychic),/Gardevoir/);
  assert.ok(detail('level','70'));
  assert.equal(ctx.applyPrivateRatings(null),ratings);
  assert.equal(ratings.csvRowCount,0);
  assert.equal(ratings.csv().split('\r\n').length,1);
  assert.equal(ratings.preview(),false);
  assert.equal(ratings.match(psychic,'final'),undefined);
  assert.equal(detail('level','50'),undefined);
  assert.equal(ratings.ratingInfo(psychic),'');
  assert.doesNotMatch(view(),/data-pr-guide|Gardevoir|data-pr-key|MAX |rv-donut|undefined|NaN/);
  assert.match(view(),/Kirlia/);
  assert.equal(ratings.isCompact(),true);
  ctx.applyPrivateRatings({FINAL_RATINGS:archive([forms[1]])});
  assert.equal(ratings.csvRowCount,2);
  assert.equal(ratings.entry(psychic).row,undefined);
  assert.equal(ratings.entry(water).row.pr,0);
  assert.doesNotMatch(ratings.csv(),/Gardevoir|Typhlosion|Lucario/);
  ctx.applyPrivateRatings(groups);
  assert.equal(ratings.csv(),original);
  assert.deepEqual([events.click.length,events.change.length],listeners);
  change('metric','total');
  press('level','70');
  press('fav');
  assert.equal(ratings.entry(lucario).fav,true);
  assert.equal(ratings.entry(lucario).row.pr,88);
  assert.equal(JSON.stringify(groups),payload);
  assert.equal(JSON.stringify(ctx.BoxStore.live),box);
});

test('disconnect immediately revokes an outstanding export and clears translated detail labels',()=>{
  const {ctx,ratings,press}=fixture();
  const revoked=[];
  const link={removeAttribute(k){delete this[k]}};
  let close;
  ctx.Blob=Blob;
  ctx.URL={createObjectURL:()=> 'blob:temporary',revokeObjectURL:url=>revoked.push(url)};
  ctx.show=()=>{};
  ctx.dialog={querySelector:()=>link,addEventListener:(_,fn)=>{close=fn}};
  const privateLabel='Gardevoir · Final · Main Skill MAX 6';
  vm.runInContext("lang='zh'",ctx);
  ratings.ratingInfo(psychic);
  assert.notEqual(ctx.tr(privateLabel),privateLabel);
  press('guide');
  assert.equal(link.href,'blob:temporary');
  ctx.applyPrivateRatings(null);
  assert.equal(ctx.tr(privateLabel),privateLabel);
  assert.equal(ctx.tr('Intra-Species'),'同种');
  assert.equal(link.href,undefined);
  close();
  assert.deepEqual(revoked,['blob:temporary']);
});

test('invalid projections cannot inject markup or partially replace active ratings',()=>{
  const {ctx,ratings,groups}=fixture();
  const before=ratings.csv();
  for(const patch of [
    {evolvedId:'../unexpected'},{maxSkillLevel:'<b>bad</b>'},{no:'123"'},
    {runs:[{...forms[0].runs[0],verifiedNature:'<img>'}]},
    {runs:[{...forms[0].runs[0],skillLevel:'</span>'}]}
  ]){
    const next={...groups,FINAL_RATINGS:archive([{...forms[0],...patch}])};
    assert.throws(()=>ctx.applyPrivateRatings(next),/^Error: invalid$/);
    assert.equal(ratings.csv(),before);
  }
});

test('only unique, verified MAX skill projections survive a change in natural Main Skill level',()=>{
  const withModes=records=>({...archive(records),settings:{mainSkillMode:{Skills:'max',Ingredients:'natural_after_evolution'}}});
  const changed={...lucario,skillLevel:3},farmer={...water,skillLevel:3};
  const data=withModes(forms),original=JSON.stringify(data);
  const {ratings,change,press,view}=fixture([farmer,changed],data);
  const csv=ratings.csv();
  assert.equal(ratings.entry(changed).row,forms[2].runs[0]);
  assert.equal(ratings.match(changed,'box'),undefined);
  assert.equal(ratings.match(farmer,'final'),undefined);
  for(const layout of ['cards','compact']){
    press('layout',layout);
    assert.match(view(),/aria-label="PR 21"/);
  }
  change('metric','total');
  assert.equal(ratings.entry(changed).row,undefined);
  press('level','70');press('fav');
  assert.equal(ratings.entry(changed).row,forms[2].runs[3]);
  change('finalMode','box');
  assert.equal(ratings.entry(changed).record,undefined);
  assert.equal(ratings.csv(),csv);
  assert.equal(JSON.stringify(data),original);
  assert.equal(changed.skillLevel,3);
  // A naturally measured group stays strict even if a cap was supplied by mistake.
  const mislabeled={...forms[1],maxSkillLevel:3};
  assert.equal(fixture([farmer],withModes([mislabeled])).ratings.match(farmer,'final'),undefined);
});

test('a MAX fallback rejects mixed observations, ambiguous profiles and unrelated changes',()=>{
  const original=forms[0],p={...psychic,skillLevel:4};
  const withMax=records=>({...archive(records),settings:{mainSkillMode:{Skills:'max'}}});
  const find=(candidate,records=[original],box=[candidate])=>fixture(box,withMax(records)).ratings.match(candidate,'final');
  assert.equal(find(p).id,original.evolvedId);
  assert.equal(find(p,[original,{...original,no:99,skillLevel:2}]),undefined);
  assert.equal(find(p,[original],[{...p,skillLevel:5},p]),undefined);
  assert.equal(fixture([p],archive([original])).ratings.match(p,'final'),undefined);
  for(const patch of [{skillLevel:5},{skillLevel:undefined},{pr:null},{value:undefined}]){
    const mixed={...original,runs:[original.runs[0],{...original.runs[1],...patch}]};
    assert.equal(find(p,[mixed]),undefined);
  }
  for(const patch of [{level:p.level+1},{id:'282'},{shiny:false},{mint:false},{nature:'Modest'},
      {ribbon:1},{mainSkill:2},{berry:8},{type:8},{skillLevel:99},{ingredients:[...p.ingredients].reverse()},
      {subSkills:[15,2,6,8,9]}]){
    assert.equal(find({...p,...patch}),undefined,Object.keys(patch)[0]);
  }
});

// Exercise the shipped controls against synthetic helpers and the same rating module.
const dexNumber=vm.runInNewContext(read('visuals.js')+';Visual.dexNumber',{uiText:{},document:{addEventListener(){}}});
function roster(localStorage){
 const {ctx,groups,events,view}=fixture([psychic,water,lucario,electric,helper(5,'151')]);
 ctx.localStorage=localStorage;
 const nodes={'h1':{},'#lead':{},'#query':{},'.about':{}};
 const fields={},handlers={};
 const sheet={open:false,addEventListener(k,fn){(handlers[k]??=[]).push(fn)},showModal(){this.open=true},close(){this.open=false},replaceChildren(){this.innerHTML=''},
  classList:{contains:k=>sheet.className===k},querySelectorAll:()=>[],
  querySelector:k=>fields[k]??=(k.startsWith('[data-cx=')?{focus(){}}:{}),
  filter:(bf,value='')=>handlers.click.forEach(fn=>fn({target:{closest:()=>({dataset:{bf,value:String(value)}})}})),
  filterTab:value=>sheet.filter('tab',value),
  filterBody:()=>fields['.bf-body'].innerHTML};
 ctx.document.getElementById=()=>sheet;
 Object.assign(ctx,{tools:{querySelector:()=>null},$:key=>nodes[key],addEventListener(){},state:{page:'box',q:''},
    normalize:s=>s.toLowerCase(),toolbar:()=>ctx.Box.toolbar(),location:{hash:'#box'}});
 ctx.bookText=String;
 ctx.BoxStore.live.candy=[{family:['25','26'],count:42}];
 ctx.Visual.dexNumber=dexNumber;
 vm.runInContext(read('box-widgets.js'),ctx);
 vm.runInContext(read('box-filters.js'),ctx);
 vm.runInContext(read('page-toolbar.js'),ctx);
 vm.runInContext(read('box-names.js'),ctx);
 vm.runInContext(read('box-ui.js'),ctx);
 const onButton=events.click.at(-1),press=(cx,v='')=>onButton({target:{closest:()=>({dataset:{cx,v}})}});
 ctx.toolbar();
 const metric=value=>{press('sort');press('sort-sub','pr');press('rate-by',value)};
 const toggleShiny=()=>{press('filter');sheet.filter('shiny');sheet.filter('apply')};
 return {ctx,groups,sheet,press,metric,view,toggleShiny,ids:()=>Array.from(view().matchAll(/class="cx-card" data-i="(\d+)"/g),m=>+m[1])};
}
test('Ingredient Leaders shares Search and Level controls without widgets or favorite actions',()=>{
 const {ctx}=roster();
 ctx.state.page='ingredients';
 ctx.toolbar();
 const html=ctx.tools.innerHTML;
 assert.match(html,/cx-box-search.*id="query".*cx-search-cancel.*cx-level/s);
 assert.deepEqual([...html.matchAll(/data-box="minimum" data-i="(\d+)"/g)].map(m=>m[1]),['30','50','60','70']);
 assert.doesNotMatch(html,/bx-min|cx-favorite|data-widget|data-bq-levels/);
});
test('Box starts with nine toolbar widgets above the shortcuts in both languages',()=>{
 const actions=row=>Array.from(row.matchAll(/(?:data-cx|data-box|id)="([^"]+)"/g),m=>m[1]);
 for(const [lang,label,cancel] of [['en','Add Pokémon','Cancel'],['zh','添加宝可梦','取消']]){
   const {ctx,press,sheet}=roster();
   vm.runInContext("lang='"+lang+"'",ctx);
   for(const empty of [false,true]){
     if(empty)ctx.BoxStore.live.pokemon=[];
     ctx.toolbar();
     const html=ctx.tools.innerHTML;
     const ids=Array.from(html.matchAll(/data-widget="([^"]+)"/g),m=>m[1]);
     assert.deepEqual(ids,['specialty','levels','forms','filter','search','add','sort','favorites','more','pr','bfs','berry','favBerry']);
     const previewAt=html.indexOf('data-widget="levels"'),lookupAt=html.indexOf('data-widget="search"');
     const shortcutsAt=html.indexOf('data-widget="pr"');
     const preview=html.slice(previewAt,lookupAt),lookup=html.slice(lookupAt,shortcutsAt);
     assert.ok(preview.includes('class="cx-level-unit" aria-hidden="true">'+(lang==='en'?'Level':'等级')+'</span>'));
     assert.match(html.slice(shortcutsAt),/data-cx="shortcut"/);
     assert.doesNotMatch(html,/data-cx="edit-quick"|bq-customize/);
     assert.match(preview,/cx-level.*cx-form.*data-v="full".*data-v="upgraded"/s);
     assert.deepEqual(actions(preview),['level','level','level','level','form','form','filter']);
     assert.match(preview,/data-bq-levels aria-keyshortcuts="F2 Shift\+F10"/);
     assert.doesNotMatch(preview,/cx-extra|cx-down/);
     assert.match(lookup,/cx-sort-control.*data-v="favorites"/s);
     assert.deepEqual(actions(lookup),['query','add','sort','reverse','shortcut','menu']);
     assert.ok(lookup.includes('aria-label="'+label+'"'));
     const cancelButtons=Array.from(lookup.matchAll(/<button\b[^>]*class="cx-search-cancel"[^>]*>([^<]*)<\/button>/g),m=>m[1].trim());
     assert.deepEqual(cancelButtons,[cancel]);
     assert.equal((html.match(/data-box="add"/g)||[]).length,1);
     assert.doesNotMatch(html,/data-cx="shiny"|cx-shiny/);
     press('menu');
     assert.doesNotMatch(sheet.innerHTML,/data-box="add"/);
     assert.match(sheet.innerHTML,/data-cx="compare"/);
     press('close');
     ctx.BoxUI.toolbar('candy');
     assert.match(ctx.tools.innerHTML,/cx-candy-nav.*cx-lookup.*id="query"/s);
     assert.doesNotMatch(ctx.tools.innerHTML,/cx-compare-bar|cx-sort-control|cx-layout|cx-search-cancel|data-box="add"|data-cx=/);
   }
 }
});
test('Box actions and the Candy page name both Candy and Friendship Level in each language',()=>{
 for(const [lang,label] of [['en','Candy &amp; Friendship Level'],['zh','糖果与友情等级']]){
   const {ctx,sheet,press}=roster();
   vm.runInContext("lang='"+lang+"'",ctx);
   press('menu');
   assert.ok(sheet.innerHTML.includes('data-i="candy">'+label+'</button>'));
   ctx.BoxUI.toolbar('candy');
   assert.ok(ctx.tools.innerHTML.includes('<span>'+label+'</span>'));
 }
});
function comparisonRoster(){
 const r=roster();
 r.press('level','50');
 r.press('form','full');
 r.press('order','pr');
 return r;
}
test('the Box uses both inclusive PR bounds and excludes helpers with no rating',()=>{
 for(const [min,max,expected] of [[21,43,[2,3]],[0,0,[1]],[100,100,[0]],[0,100,[0,1,2,3]]]){
   const storage={getItem:k=>k==='my-sleep-dex.box.quick-filters'?JSON.stringify({items:['pr'],pr:{min,max}}):null};
   const {press,ids}=roster(storage);
   press('level','50');press('form','full');
   press('shortcut','pr');
   assert.deepEqual(ids(),expected);
   press('shortcut','pr');
   assert.deepEqual(ids(),[0,1,2,3,4]);
 }
});
test('Box opens and resets to actual forms, saved levels and newest registrations, with or without an archive',()=>{
 const {ctx,press,ids,sheet,toggleShiny}=roster();
 const initial=()=>{
   assert.doesNotMatch(ctx.tools.innerHTML,/data-cx="(?:form|level)"[^>]*(?:data-v="(?:base|now)"|aria-pressed="true")/);
   assert.match(ctx.tools.innerHTML,/Sort by · Date Met/);
   const {id,lv}=ctx.BoxUI.detailContext(3);
   assert.equal(id,electric.id);
   assert.equal(lv,electric.level);
   assert.deepEqual(ids(),[0,1,2,3,4]);
 };
 initial();
 press('sort');
 assert.match(sheet.innerHTML,/Newest first/);
 assert.match(sheet.innerHTML,/data-cx="order" data-v="registered"[^>]*aria-pressed="true"/);
 press('close');
 press('level','70');press('form','full');press('order','dex');toggleShiny();press('reverse');
 press('reset');
 initial();
 ctx.applyPrivateRatings(null);
 ctx.toolbar();
 initial();
});
test('only saving a toolbar removal ends its active temporary comparison',()=>{
 const {ctx,press}=roster();
 press('level','50');press('form','full');press('spec','Skills');
 const removed=['levels','forms','specialty'];
 ctx.BoxUI.editQuickLevels().finish(false,false,null,removed);
 assert.equal(ctx.BoxUI.comparisonLevel(),50);
 assert.match(ctx.tools.innerHTML,/data-cx="spec" data-v="Skills"[^>]*aria-pressed="true"/);
 ctx.BoxUI.editQuickLevels().finish(true,false,null,removed);
 assert.equal(ctx.BoxUI.comparisonLevel(),'now');
 assert.match(ctx.tools.innerHTML,/data-cx="spec" data-v="Skills"[^>]*aria-pressed="false"/);
 assert.match(ctx.tools.innerHTML,/data-cx="form" data-v="full"[^>]*aria-pressed="false"/);
 assert.deepEqual(quickLevels(ctx.tools.innerHTML),['30','50','60','70']);
});
const quickLevels=html=>Array.from(html.matchAll(/data-cx="level" data-v="(\w+)"/g),m=>m[1]);
test('long-press level edits preview the rail only until the Box editor commits',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const {ctx,press}=roster(storage);
 press('level','50');
 const rail={isConnected:true,querySelector:()=>({setAttribute(){},focus(){}})};
 ctx.tools.querySelector=s=>s==='[data-bq-levels]'?rail:null;
 let dispatch;
 const contents={querySelector:()=>null};
 ctx.BoxFocus={open({anchor,html,onClose}){
   assert.equal(anchor,rail);
   assert.match(html,/Quick levels/);
   return {dialog:{addEventListener(k,fn){dispatch=fn},querySelector:()=>contents},close:onClose};
 }};
 const pick=v=>dispatch({target:{closest:()=>({dataset:{cx:'level',v}})}});
 const close=levelAction=>dispatch({target:{closest:()=>({dataset:{levelAction}})}});
 const before=JSON.stringify(ctx.BoxStore.live);
 const choose=d=>d.choose({anchor:rail,value:d.value,apply:next=>{d.value=next}});
 const preview=d=>quickLevels(ctx.BoxUI.levelRail({quickLevels:d.value}));
 const cancelled=ctx.BoxUI.editQuickLevels();
 choose(cancelled);
 pick('10');pick('50');pick('25');
 assert.deepEqual(preview(cancelled),['30','50','60','70']);
 close('done');
 assert.deepEqual(preview(cancelled),['25','30','60','70']);
 assert.equal(ctx.BoxUI.comparisonLevel(),50);
 cancelled.finish(false,false);
 assert.equal(values.size,0);
 assert.deepEqual(quickLevels(rail.outerHTML),['30','50','60','70']);
 const draft=ctx.BoxUI.editQuickLevels();
 choose(draft);pick('60');close('cancel');
 assert.deepEqual(preview(draft),['30','50','60','70']);
 choose(draft);pick('50');pick('80');close('done');
 draft.finish(true,false);
 assert.equal(ctx.BoxUI.comparisonLevel(),'now');
 assert.deepEqual(quickLevels(roster(storage).ctx.tools.innerHTML),['30','60','70','80']);
 assert.equal(JSON.stringify(ctx.BoxStore.live),before);
});
test('Quick levels allow four of seven numbers, persist on Apply and clear a removed active level',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(k,v)=>values.set(k,v)};
 const {ctx,press,sheet}=roster(storage);
 const levels=()=>quickLevels(ctx.tools.innerHTML);
 assert.deepEqual(levels(),['30','50','60','70']);
 press('level','50');press('compare');
 assert.deepEqual(quickLevels(sheet.innerHTML),['10','25','30','50','60','70','80']);
 assert.equal((sheet.innerHTML.match(/data-cx="level"[^>]*>\d+<\/button>/g)||[]).length,7);
 assert.equal((sheet.innerHTML.match(/aria-pressed="false" disabled/g)||[]).length,3);
 press('level','25'); // At the limit, an additional shortcut must not evict another one.
 assert.match(sheet.innerHTML,/data-cx="level" data-v="25" aria-pressed="false"/);
 press('level','70');press('level','25');press('close');
 assert.equal(values.size,0);
 assert.deepEqual(levels(),['30','50','60','70']);
 press('compare');press('level','60');press('level','80');press('apply');
 assert.equal(ctx.BoxUI.detailContext(3).lv,50);
 assert.deepEqual(levels(),['30','50','70','80']);
 press('compare');press('level','50');press('level','10');press('apply');
 assert.deepEqual(levels(),['10','30','70','80']);
 assert.equal(ctx.BoxUI.detailContext(3).lv,electric.level);
 assert.deepEqual(quickLevels(roster(storage).ctx.tools.innerHTML),levels());
 press('level','80');
 assert.equal(ctx.BoxUI.detailContext(3).lv,80);
 press('compare');press('quick-default');press('apply');
 assert.deepEqual(levels(),['30','50','60','70']);
 assert.deepEqual(quickLevels(roster(storage).ctx.tools.innerHTML),levels());
});
test('Box rejects invalid shortcut preferences and remains usable with browser storage disabled',()=>{
 const old=roster({getItem:()=>'["25","50","60"]'});
 assert.deepEqual(quickLevels(old.ctx.tools.innerHTML),['25','50','60']);
 for(const value of ['invalid','["now"]','["50","50"]','["10","25","30","70","80"]','["45"]']){
   const {ctx}=roster({getItem:()=>value});
   assert.deepEqual(quickLevels(ctx.tools.innerHTML),['30','50','60','70']);
 }
 const blocked=()=>{throw Error('unavailable')};
 const {ctx,press}=roster({getItem:blocked,setItem:blocked});
 press('compare');for(const lv of ['30','50','60','70'])press('level',lv);press('apply');
 assert.deepEqual(quickLevels(ctx.tools.innerHTML),[]);
 assert.match(ctx.tools.innerHTML,/Quick levels/);
 press('compare');press('level','70');press('level','30');press('level','25');press('apply');
 assert.deepEqual(quickLevels(ctx.tools.innerHTML),['25','30','70']);
});
test('Registration dates sort newest first with missing days last, breaking ties by addition order',()=>{
 const {ctx,press,view,ids}=roster();
 const days=[null,'2026-01-01','2026-01-02',null,'2026-01-02'];
 ctx.BoxStore.live.pokemon=ctx.BoxStore.live.pokemon.map((p,i)=>({...p,registeredOn:days[i]}));
 assert.deepEqual(ids(),[4,2,1,0,3]);
 assert.match(view(),/<time datetime="2026-01-02">2026-01-02/);
 press('reverse');
 assert.deepEqual(ids(),[1,2,4,0,3]);
 press('order','order');
 assert.deepEqual(ids(),[0,1,2,3,4]);
 press('order','registered');
 press('level','50');press('form','full');
 assert.deepEqual(ids(),[4,2,1,0,3]);
 press('compare');press('compare-reset');press('apply');
 assert.equal(ctx.BoxUI.detailContext(3).id,electric.id);
 assert.equal(ctx.BoxUI.detailContext(3).lv,electric.level);
 press('spec','Skills');
 assert.deepEqual(ids(),[2,0]);
});
test('Specialties and Shiny combine independently and no personal number appears on cards',()=>{
 const {ctx,press,view,ids,sheet,toggleShiny}=roster();
 assert.equal((ctx.tools.innerHTML.match(/data-cx="spec"/g)||[]).length,4);
 assert.equal((ctx.tools.innerHTML.match(/img\/specialty\//g)||[]).length,4);
 assert.doesNotMatch(view(),/Nº|Box \d+/);
 assert.match(view(),/class="cx-candy" data-box="family" data-i="0" data-id="25"[^>]*>42/);
 assert.match(view(),/class="cx-talents".*class="cx-nature"/);
 press('spec','Skills');
 assert.deepEqual(ids(),[0,2]);
 press('filter');
 assert.match(sheet.filterBody(),/data-bf="shiny"[^>]*aria-pressed="false"/);
 sheet.filter('shiny');
 sheet.filter('cancel');
 assert.deepEqual(ids(),[0,2]);
 toggleShiny();
 assert.equal(ctx.tools.innerHTML.includes('Filter · Shiny'),true);
 assert.deepEqual(ids(),[0]);
 press('spec','Ingredients');
 assert.deepEqual(ids(),[0]);
 press('filter');
 assert.match(sheet.filterBody(),/data-bf="shiny"[^>]*aria-pressed="true"/);
 sheet.filter('clear');
 sheet.filter('apply');
 assert.doesNotMatch(ctx.tools.innerHTML,/Filter · Shiny/);
 assert.deepEqual(ids(),[0,1,2]);
 press('spec','All');
 assert.deepEqual(ids(),[0,1,2,4]);
 press('spec','Berries');
 assert.equal(ids().length,5);
 press('spec','Skills');
 assert.deepEqual(ids(),[1,3,4]);
 press('spec','Berries');
 assert.deepEqual(ids(),[1,4]);
 press('all');
 assert.equal(ids().length,5);
 assert.match(ctx.tools.innerHTML,/data-cx="all"[^>]*aria-pressed="true"/);
 assert.doesNotMatch(ctx.tools.innerHTML,/data-cx="spec"[^>]*aria-pressed="true"/);
});
test('Box intersects berry, skill, ingredient and specialty groups while retaining every selection',()=>{
 const {ctx,press,sheet,ids}=roster();
 Object.assign(ctx,{DEX});
 for(const f of ['dex-mew','dex-pickers'])vm.runInContext(read(f+'.js'),ctx);
 const pick=sheet.filter;
 press('filter');
 for(const p of [water,electric]){
   pick('berry',p.berry);
   pick('ingredient',p.ingredients[0]);
   pick('skill',ctx.DexPickers.skillKey(p.id));
 }
 pick('apply');
 assert.deepEqual(ids(),[1,3]);
 assert.match(ctx.tools.innerHTML,/cx-filter has-filters/);
 assert.match(ctx.$('#lead').innerHTML,/data-box-results>2 Pokémon · 2 species</);
 press('spec','Berries');
 assert.deepEqual(ids(),[3]);
 press('spec','Ingredients');
 assert.deepEqual(ids(),[1,3]);
 press('filter');pick('remove','berry-'+water.berry);pick('cancel');
 assert.deepEqual(ids(),[1,3]);
 press('filter');pick('remove','berry-'+water.berry);pick('apply');
 assert.deepEqual(ids(),[3]);
 press('filter');pick('clear');pick('apply');
 assert.deepEqual(ids(),[1,3]);
 press('all');
 assert.equal(ids().length,5);
});

test('Box View keeps the first visible helper, existing controls and the selected layout through repeated switches',()=>{
 const saved=new Map([['my-sleep-dex.box.quick-filters',JSON.stringify({version:3,items:['layout']})]]);
 const {ctx,press,view}=roster({getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)});
 const buttons=['grid','list'].map(v=>({dataset:{v},setAttribute(k,value){this[k]=value}}));
 // The toolbar covers the first quarter of the second row of cards.
 let top=-35,list=false,moves=0;
 const edge=350;
 const grid={
   classList:{toggle(key,on){assert.equal(key,'cx-list');list=on}},
   getBoundingClientRect:()=>({top}),
   children:Array.from({length:5},(_,i)=>({getBoundingClientRect(){
     const height=list?170:300;
     const y=top+(list?i:Math.floor(i/2))*(height+10);
     return {top:y,bottom:y+height,height};
   }}))
 };
 ctx.innerHeight=932;
 ctx.scrollBy=options=>{assert.equal(options.behavior,'instant');top-=options.top;moves++};
 ctx.document.querySelector=s=>s==='#result > .cx-grid'?grid:null;
 ctx.tools.getBoundingClientRect=()=>({bottom:edge});
 ctx.tools.querySelectorAll=()=>buttons;
 ctx.toolbar=ctx.render=()=>assert.fail('View must not remount the toolbar or re-render helpers');
 for(const mode of ['list','grid','list','grid']){
   press('layout',mode);
   assert.equal(list,mode==='list');
   assert.equal(saved.get('my-sleep-dex.box.layout'),list?'compact':'cards');
   assert.deepEqual(buttons.map(b=>b['aria-pressed']),[String(!list),String(list)]);
   assert.match(ctx.BoxFilters.bar({}),new RegExp('data-cx="layout" data-v="'+mode+'"[^>]+aria-pressed="true"'));
   const row=grid.children[2].getBoundingClientRect();
   assert.equal((edge-row.top)/row.height,.25);
   assert.ok(view().startsWith(list?'<div class="cx-grid cx-list">':'<div class="cx-grid">'));
 }
 assert.equal(moves,4);
 top=edge+10;
 press('layout','list');
 assert.equal(moves,4,'a view switch at the start of the Box should not scroll');
});

test('Box cards use a native detail target separate from Candy, Nature and Favorite in either view',()=>{
 const {press,view}=roster();
 for(const mode of ['list','grid']){
   press('layout',mode);
   const cards=[...view().matchAll(/<article class="cx-card" data-i="(\d+)"[\s\S]*?<\/article>/g)];
   assert.equal(cards.length,5);
   for(const [card,id] of cards){
     assert.match(card,new RegExp('<button class="cx-detail" data-box="detail" data-i="'+id+'"[^>]+aria-label="[^"]+"></button><strong>'));
     assert.match(card,/<strong><img src="img\/type\/\d+\.webp"[^>]*>[^<]+<\/strong>/);
     assert.match(card,/<span class="cx-mini"><span [^>]*><img src="img\/food\//);
     assert.equal((card.match(/src="img\/type\//g)||[]).length,1);
     assert.equal((card.match(/src="img\/subSkill\//g)||[]).length,5);
     assert.equal((card.match(/data-box="detail"/g)||[]).length,1);
     assert.ok(card.includes('data-cx="effects" data-v="'+id+'"'));
     assert.ok(card.includes('data-box="favorite" data-i="'+id+'"'));
   }
   assert.ok(cards.some(([card])=>card.includes('data-box="family"')));
 }
});

test('Box nature icons and accessible descriptions follow the saved helper in both layouts',()=>{
 const {ctx,press,view,sheet}=roster();
 ctx.BoxStore.live.pokemon=[helper(1,'25',{nature:'Adamant'}),psychic,water,helper(4,'7',{nature:'Hardy'})];
 const effects=i=>view().match(new RegExp('<button [^>]*data-cx="effects" data-v="'+i+'".*?</button>'))[0];
 assert.doesNotMatch(view(),/>Nature</);
 assert.match(effects(0),/<b>Adamant<\/b>.*cx-effect-up.*speed\.webp.*cx-effect-down.*ingredient\.webp/);
 assert.match(effects(0),/aria-label="Adamant · Increased Speed of Help · Decreased Ingredient Finding"/);
 assert.match(effects(1),/<b>Bold<\/b>.*cx-effect-mint.*mint\.webp/);
 assert.match(effects(2),/cx-effect-unknown/);
 assert.match(effects(3),/cx-effect-even/);
 for(const i of [1,2,3])assert.doesNotMatch(effects(i),/cx-effect-(up|down)/);
 press('effects','1');
 assert.match(sheet.innerHTML,/Neutralizing Mint · No stat changes/);
 press('close');
 vm.runInContext("lang='zh'",ctx);
 press('layout','list');
 assert.doesNotMatch(view(),/>性格</);
 assert.match(effects(0),/帮忙速度提升 · 食材发现率降低/);
 press('effects','0');
 assert.match(sheet.innerHTML,/固执.*帮忙速度提升.*食材发现率降低/);
});
test('Combined berry selector, projected Dex order and archive lock',()=>{
 const {ctx,press,view,sheet,ids,groups}=comparisonRoster();
 press('filter');
 sheet.filterTab('berry');
 assert.equal((sheet.filterBody().match(/data-bf="berry"/g)||[]).length,18);
 for(let n=1;n<=18;n++)assert.match(sheet.filterBody(),new RegExp('img/berry/'+n+'.webp"[^>]+><img src="img/type/'+n+'.webp'));
 assert.doesNotMatch(sheet.filterBody(),/data-bf="type"/);
 sheet.close();
 press('sort');press('order','dex');
 assert.deepEqual(ids(),[1,3,4,0,2]);
 press('order','pr');
 assert.match(view(),/Gardevoir/);
 ctx.applyPrivateRatings(null);
 assert.doesNotMatch(view(),/Gardevoir|rv-donut/);
 ctx.applyPrivateRatings(groups);
 assert.match(view(),/Gardevoir/);
 assert.equal(ids()[0],0);
});

test('Box cards separate filtered output rank from measured PR in both layouts',()=>{
 const {ctx,view,press,groups,toggleShiny}=comparisonRoster();
 ctx.DEX=DEX;
 for(const file of ['rating-plan','dex-mew','dex-skill-output','dex-pickers','box-output-data','box-output','box-ranks']){
  vm.runInContext(read(file+'.js'),ctx);
 }
 const cards=()=>new Map([...view().matchAll(/<article class="cx-card" data-i="(\d+)"[\s\S]*?<\/article>/g)].map(m=>[+m[1],m[0]]));
 const strength=(level,final)=>Number(ctx.BoxRanks.select(electric,level,final,'regular').regular.toFixed(2));
 groups.BERRY_MAX_DATA.evolved[0].runs[0].value=strength(50,true);
 groups.BERRY_MAX_DATA.records[0].runs[0].value=strength(50,false);
 const initial=cards();
 assert.match(initial.get(3),/class="cx-number"[^>]*>#0026</);
 assert.match(initial.get(3),/aria-label="PR 43"/);
 press('project','regular');
 for(const layout of ['grid','list']){
  press('layout',layout);
  const ranked=cards();
  assert.equal(ranked.size,5);
  for(const [i,html] of ranked){
   assert.match(html,/class="cx-number"[^>]*><span class="cx-rank" data-rank="(\d+)">#\1<\/span>/);
   if(i===3)assert.match(html,/Species PR · Total Strength \(Regular\).*aria-label="PR 43"/);
   assert.match(html,/class="cx-family".*<small>Lv\. 50<\/small>/);
   assert.match(html,/class="cx-output cx-out-rank".*?<\/b><span class="cx-ring"/);
  }
  // Without a model, a saved skill or ingredient PR cannot fill the energy ring.
  assert.match(initial.get(0),/aria-label="PR 100"/);
  assert.match(initial.get(1),/aria-label="PR 0"/);
  assert.match(ranked.get(0),/PR —/);
  assert.match(ranked.get(1),/PR —/);
  assert.match(ranked.get(4),/class="cx-unrated">PR —</);
  assert.match(ranked.get(0),/class="cx-rank".*<svg/);
 }
 toggleShiny();
 assert.match(cards().get(0),/data-rank="1">#1<\/span>.*PR —/);
 toggleShiny();
 press('level','70');
 assert.match(cards().get(0),/PR —/);
 assert.match(cards().get(1),/PR —/);
 press('level','50');
 press('form','full');
 assert.match(cards().get(3),/aria-label="PR 12"/);
 assert.match(cards().get(0),/PR —/);
 press('order','dex');
 assert.match(cards().get(3),/class="cx-number"[^>]*>#0025</);
 assert.doesNotMatch(view(),/class="cx-rank"/);
 ctx.applyPrivateRatings(null);
 assert.doesNotMatch(view(),/rv-donut/);
 assert.equal((view().match(/PR —/g)||[]).length,5);
 ctx.applyPrivateRatings(groups);
});
test('current level stays by the candy count and only exact Box measurements fill the PR corner',()=>{
 const {ctx,groups,press,view}=roster();
 const p=helper(10,'25',{level:25});
 ctx.BoxStore.live.pokemon=[p];
 ctx.applyPrivateRatings({...groups,RATING_DATA:archive([{...p,runs:[row('total',25,0,5500)]}])});
 press('level','now');
 assert.match(view(),/class="cx-ring".*aria-label="PR 0"/);
 assert.match(view(),/class="cx-family".*<small>Lv\. 25<\/small>/);
 ctx.BoxStore.live.pokemon=[{...p,level:26}];
 assert.match(view(),/class="cx-ring".*PR —/);
 assert.match(view(),/class="cx-family".*<small>Lv\. 26<\/small>/);
});

test('Box fills missing PR by form and level, keeping family art, observations and CSV intact',()=>{
 const {ctx,press,view,groups,sheet}=comparisonRoster();
 Object.assign(ctx,{DEX,setTimeout,clearTimeout});
 ctx.BoxStore.live.pokemon=[electric];
 for(const f of ['rating-plan','dex-mew','dex-skill-output','dex-pickers','box-output-data','box-output','box-ranks','box-pool','img/candy-art','box-percentiles']){
  vm.runInContext(read(f+'.js'),ctx);
 }
 ctx.Visual.candy=id=>'<img src="'+ctx.CandyArt[id]+'">';
 function seed(level,final){
   const run=ctx.BoxRanks.select(electric,level,final,'regular');
   const result=ctx.BoxPool.rate(run);
   assert.ok(ctx.BoxPercentiles.prime(run,result));
   return result.regular.pr;
 }
 const run=ctx.BoxRanks.select(electric,50,true,'regular');
 assert.equal(ctx.BoxUI.savedScore(electric,run,'regular',true,'50'),undefined,'mismatched output');
 groups.BERRY_MAX_DATA.evolved[0].runs[0].value=Number(run.regular.toFixed(2));
 ctx.applyPrivateRatings(groups);
 const before=ctx.Ratings.csv();
 seed(50,true);
 assert.equal(ctx.BoxPercentiles.get(run).regular.source,'model');
 const saved=ctx.BoxUI.savedScore(electric,run,'regular',true,'50');
 assert.equal(saved.source,'measured');
 assert.equal(saved.pr,43);
 assert.equal(ctx.BoxUI.savedScore(electric,run,'favorite',true,'50'),undefined);
 assert.equal(ctx.BoxUI.savedScore(electric,run,'regular',false,'50'),undefined);
 const visible=()=>assert.doesNotMatch(view(),/data-source=|cx-model-tag|measured|[Cc]alc|[Ll]ocal rating|计算|实测/);
 visible();
 assert.match(view(),/class="cx-ring".*aria-label="PR 43"/);
 assert.match(view(),/--type-art:url\(img\/type\/4\.webp\)/);
 assert.match(view(),/<small>Lv\. 50<\/small><button [^>]+class="cx-candy" data-box="family"[^>]*><img src="img\/candy\/25\.webp">42<svg/);
 press('compare');
 assert.match(sheet.innerHTML,/data-cx="level" data-v="25"/);
 press('close');
 const pr=seed(25,true);
 press('filter');
 assert.doesNotMatch(sheet.filterBody(),/data-v="(model|measured)"|Measured|Calculated|实测|计算/);
 press('close');
 press('level','25');
 assert.match(view(),new RegExp('class="cx-ring".*aria-label="PR '+pr+'"'));
 assert.match(view(),/Raichu/);
 visible();
 press('form','full');
 assert.match(view(),/Lv\. 25/);
 assert.match(view(),/PR —/);
 const base=seed(25,false);
 press('layout','list');
 assert.match(view(),new RegExp('class="cx-ring".*aria-label="PR '+base+'"'));
 assert.match(view(),/Pikachu/);
 assert.match(view(),/img\/candy\/25\.webp/);
 press('project','regular');
 assert.match(view(),/data-rank="1".*class="cx-ring"/);
 press('order','pr');
 assert.equal(ctx.Ratings.csv(),before);
 assert.equal(ctx.Ratings.entry(electric).row,undefined);
 ctx.applyPrivateRatings(null);
 assert.match(view(),/PR —/);
 ctx.applyPrivateRatings(groups);
 press('level','50');
 press('form','full');
 assert.match(view(),/class="cx-ring".*aria-label="PR 43"/);
});

function upgradeRoster(p){
 const r=roster(),{ctx}=r;
 Object.assign(ctx,{DEX,setTimeout,clearTimeout});
 ctx.BoxStore.live.pokemon=[p];
 for(const file of ['rating-plan','dex-mew','dex-skill-output','dex-pickers','box-output-data','box-output','box-ranks','box-pool','box-percentiles','box-rating-panel']){
   vm.runInContext(read(file+'.js'),ctx);
 }
 ctx.toolbar();
 return {...r,detail:()=>ctx.BoxUI.detailContext(0)};
}

test('Mew cards, level previews and teams use the Versatile level independently of the chosen effect',()=>{
 const p=helper(1,'151',{mainSkill:13,skillLevel:8,level:52,ingredients:[3,6],subSkills:[6,2]});
 const before=JSON.stringify(p);
 const {ctx,press,view,detail}=upgradeRoster(p);
 ctx.Visual.skill=id=>'[skill:'+id+']';
 const badge=/\[skill:1004\]<em class="cx-gold">Lv\. 8<\/em>/;
 assert.match(view(),badge);
 assert.equal(detail().run.effectSkill,13);
 press('level','50');
 assert.match(view(),badge);
 assert.equal(detail().display.skillLevel,8);
 press('form','upgraded');
 assert.match(view(),badge);
 assert.equal(detail().projected.skillLevel,8);
 const run=detail().run;
 const team=ctx.BoxUI.detailContext(0,true,{run,metric:'regular',upgraded:true});
 assert.equal(team.display.skillLevel,run.skillLevel);
 assert.equal(team.projected.skillLevel,run.skillLevel);
 assert.equal(JSON.stringify(p),before);
});

test('a capped effect alone does not give Mew the gold maximum main skill badge',()=>{
 const p=helper(1,'151',{mainSkill:13,skillLevel:7,ingredients:[3,6],subSkills:[6,2]});
 const {ctx,view}=upgradeRoster(p);
 ctx.Visual.skill=id=>'[skill:'+id+']';
 assert.match(view(),/\[skill:1004\]<em class="">Lv\. 7<\/em>/);
});

test('form and level shortcuts independently toggle back to the saved helper without editing it',()=>{
 const p=helper(1,'8',{nature:'Adamant',level:23,skillLevel:3,subSkills:[11,6,9,10,14],ribbon:2});
 const {ctx,press,view,detail}=upgradeRoster(p);
 const before=JSON.stringify(ctx.BoxStore.live),csv=ctx.Ratings.csv();
 function active(mode){
   const controls=ctx.tools.innerHTML;
   const options=Array.from(controls.matchAll(/data-cx="form" data-v="(\w+)"[^>]*aria-pressed="(true|false)"/g));
   assert.deepEqual(options.map(m=>m[1]),['full','upgraded']);
   assert.deepEqual(options.filter(m=>m[2]==='true').map(m=>m[1]),mode==='base'?[]:[mode]);
   assert.match(controls,/data-bq-levels/);
 }
 active('base');
 assert.equal(detail().id,'8');
 assert.equal(detail().lv,23);
 press('level','50');press('form','full');
 active('full');
 const evolved=detail().run;
 assert.equal(evolved.id,'9');
 assert.equal(evolved.naturalSkillLevel,4);
 assert.equal(evolved.omitRibbon,true);
 press('form','upgraded');
 active('upgraded');
 const {run,projected}=detail();
 assert.equal(run.level,50);
 assert.equal(projected.id,'9');
 assert.equal(projected.skillLevel,7);
 assert.match(view(),/<em class="cx-gold">Lv\. 7<\/em>/);
 // The locked Lv. 70 Inventory Up M blocks S → M. Skill Level Up S → M
 // must not reduce the evolution history inferred from the saved Lv. 23.
 assert.deepEqual([...projected.subSkills],[18,7,9,10,14]);
 assert.equal(run.naturalSkillLevel,5);
 assert.equal(run.omitRibbon,true);
 assert.equal(detail().display.level,50);
 assert.equal(detail().display.id,'9');
 assert.equal(detail().display.ribbon,0);
 assert.equal(detail().display.skillLevel,7);
 const actual=ctx.BoxUI.detailContext(0,true);
 assert.equal(actual.id,'8');
 assert.equal(actual.lv,23);
 assert.equal(actual.run.ribbon,2);
 assert.equal(actual.projected,undefined);
 assert.equal(actual.rank,undefined);
 assert.equal(detail().run,run);
 assert.ok(run.regular>evolved.regular);
 assert.equal(ctx.BoxUI.selectedRun(p),evolved);
 press('level','70');
 assert.deepEqual([...detail().projected.subSkills],[18,7,10,19,14]);
 press('level','80');
 assert.deepEqual([...detail().projected.subSkills],[18,7,10,19,15]);
 press('level','50');press('form','full');
 assert.equal(detail().run,evolved);
 assert.equal(detail().projected,undefined);
 press('form','full');
 active('base');
 assert.equal(detail().id,'8');
 assert.equal(detail().lv,50);
 press('form','upgraded');
 active('upgraded');
 press('level','50');
 active('upgraded');
 assert.equal(detail().lv,23);
 assert.equal(detail().id,'9');
 press('form','upgraded');
 active('base');
 assert.equal(detail().lv,23);
 assert.equal(detail().id,'8');
 assert.equal(detail().projected,undefined);
 assert.equal(detail().comparison,false);
 assert.doesNotMatch(ctx.tools.innerHTML,/data-cx="(?:level|form)"[^>]*aria-pressed="true"/);
 assert.equal(JSON.stringify(ctx.BoxStore.live),before);
 assert.equal(ctx.Ratings.csv(),csv);
});

test('Fully Upgraded keeps empty slots and shares projected output and PR across the card, picker and growth panel',()=>{
 const p=helper(1,'25',{level:25,subSkills:[null,6,12,null,14],ratingKey:'regular'});
 const {ctx,press,view,detail}=upgradeRoster(p);
 const before=JSON.stringify(ctx.BoxStore.live);
 press('form','full');
 const ordinary=detail().run;
 assert.ok(ctx.BoxPercentiles.prime(ordinary,ctx.BoxPool.rate(ordinary)));
 const ordinaryPR=detail().pr;
 press('form','upgraded');
 const {run,projected}=detail();
 assert.deepEqual([...projected.subSkills],[null,7,12,null,14]);
 assert.equal(run.activeSubSkills,2);
 assert.notEqual(run.regular,ordinary.regular);
 assert.equal(detail().pr,undefined);
 const stats=ctx.BoxPool.rate(run);
 assert.ok(ctx.BoxPercentiles.prime(run,stats));
 const pr=stats.regular.pr;
 const ring=html=>Number(html.match(/aria-label="PR (\d+)"/)?.[1]);
 assert.equal(detail().pr,pr);
 assert.equal(ring(view()),pr);
 assert.match(view(),/img\/subSkill\/7\.webp/);
 assert.equal(ring(ctx.BoxUI.ratingDetail(0)),pr);
 assert.equal(ctx.BoxUI.ratingPreview(p,0).pr,pr);
 const option=ctx.BoxUI.ratingOptions(p,0).groups.flatMap(g=>g.rows).find(row=>row.key==='regular');
 assert.equal(option.pr,pr);
 assert.equal(option.value,detail().value);
 press('project','regular');
 assert.equal(detail().rank,1);
 assert.equal(detail().pr,pr);
 assert.equal(detail().run.regular,stats.regular.value);
 press('form','full');
 assert.equal(detail().pr,ordinaryPR);
 assert.match(view(),/img\/subSkill\/6\.webp/);
 assert.equal(JSON.stringify(ctx.BoxStore.live),before);
});

test('Ranking card, value, and detail select the ranked metric, then restore the ordinary Box filter',()=>{
 const {ctx,press,metric,view}=comparisonRoster();
 Object.assign(ctx,{DEX,setTimeout,clearTimeout});
 ctx.BoxStore.live.pokemon=[psychic];
 for(const file of ['rating-plan','dex-mew','dex-skill-output','dex-pickers','box-output-data','box-output','box-ranks','box-pool','box-percentiles','box-rating-panel']){
   vm.runInContext(read(file+'.js'),ctx);
 }
 const run=ctx.BoxRanks.select(psychic,50,true,'regular');
 const scores=ctx.BoxPool.rate(run);
 assert.ok(ctx.BoxPercentiles.prime(run,scores));
 assert.notEqual(scores.regular.pr,scores.skill.pr);
 const ring=html=>Number(html.match(/aria-label="PR (\d+)"/)?.[1]);
 const csv=ctx.Ratings.csv();
 metric('favorite');
 assert.equal(ring(view()),scores.favorite.pr);
 for(const key of ['regular','favorite','skill','berry','berryCount','food','ingA','ingB','food-'+run.foodA,'fx-heal']){
   press('project',key);
   const card=view(),detail=ctx.BoxUI.ratingDetail(0);
   const stat=key==='fx-heal'?scores.skill:key.startsWith('food-')?scores.ingA:scores[key];
   assert.equal(ring(card),stat.pr,key);
   assert.equal(ring(detail),stat.pr,key);
   assert.ok(detail.includes('value="'+key+'" selected'),key);
   assert.match(card,/data-rank="1"/);
   const output=Number(card.match(/cx-out-rank.*?<b>([0-9.,]+)/)[1].replaceAll(',',''));
   assert.equal(output,+ctx.BoxRanks.value(run,key).toFixed(key==='skill'?3:2),key);
 }
 press('order','pr');assert.equal(ring(view()),scores.favorite.pr);
 metric('skill');assert.equal(ring(view()),scores.skill.pr);
 press('project','regular');assert.equal(ring(view()),scores.regular.pr);
 assert.equal(ctx.Ratings.csv(),csv);
});

test('Favorite Berries switches Total Strength and its PR without changing sort direction, level or builds',()=>{
 const {ctx,press,sheet,view}=comparisonRoster();
 Object.assign(ctx,{DEX,setTimeout,clearTimeout});
 ctx.BoxStore.live.pokemon=[electric,psychic];
 const snapshot=JSON.stringify(ctx.BoxStore.live);
 for(const name of ['rating-plan','dex-mew','dex-skill-output','dex-pickers','box-output-data','box-output','box-ranks','box-pool','box-percentiles']){
   vm.runInContext(read(name+'.js'),ctx);
 }
 const run=ctx.BoxRanks.select(electric,50,true,'regular');
 const scores=ctx.BoxPool.rate(run);
 ctx.BoxPercentiles.prime(run,scores);
 const detail=()=>ctx.BoxUI.detailContext(0);
 assert.match(ctx.tools.innerHTML,/data-widget="favBerry" data-size="1x1"/);
 assert.match(ctx.tools.innerHTML,/data-cx="fav-berry"[^>]*aria-pressed="false"/);
 press('fav-berry');
 assert.equal(detail().key,'favorite');
 assert.equal(ctx.BoxUI.detailContext(0,true).key,'regular');
 assert.equal(ctx.BoxUI.detailContext(1).key,'skill');
 press('sort');
 assert.doesNotMatch(sheet.innerHTML,/data-cx="fav-berry"|data-v="regular"/);
 assert.match(sheet.innerHTML,/data-cx="project" data-v="favorite"/);
 press('sort-sub','pr');
 assert.doesNotMatch(sheet.innerHTML,/data-v="regular"/);
 press('rate-by','favorite');
 assert.equal(detail().pr,scores.favorite.pr);
 press('project','favorite');press('reverse');
 const direction=()=>ctx.tools.innerHTML.match(/data-cx="reverse"[^>]+/)[0];
 const order=direction();
 for(const key of ['regular','favorite']){
   press('fav-berry');
   const row=detail();
   assert.equal(row.key,key);
   assert.equal(row.pr,scores[key].pr);
   assert.equal(row.lv,50);
   assert.equal(row.id,run.id);
   assert.equal(direction(),order);
   const card=view().match(/<article class="cx-card" data-i="0".*?<\/article>/s)[0];
   const value=Number(card.match(/cx-out-rank.*?<b>([0-9.,]+)/)[1].replaceAll(',',''));
   assert.equal(value,+run[key].toFixed(2));
 }
 press('project','skill');
 assert.match(ctx.tools.innerHTML,/data-cx="fav-berry"[^>]*aria-pressed="true"/);
 press('fav-berry');
 assert.equal(detail().key,'skill');
 assert.equal(JSON.stringify(ctx.BoxStore.live),snapshot);
});

test('saved layouts without Favorite Berries keep a single fallback toggle and their existing order',()=>{
 const saved={version:3,items:['sort','berry','favorites']};
 const {ctx,press,sheet}=roster({getItem:k=>k.endsWith('quick-filters')?JSON.stringify(saved):null});
 assert.deepEqual([...ctx.tools.innerHTML.matchAll(/data-widget="([^"]+)"/g)].map(m=>m[1]),saved.items);
 press('sort');
 assert.match(sheet.innerHTML,/data-cx="fav-berry"[^>]*aria-pressed="false"/);
 press('fav-berry');
 assert.equal(sheet.open,true);
 assert.match(sheet.innerHTML,/data-cx="fav-berry"[^>]*aria-pressed="true"/);
 assert.doesNotMatch(sheet.innerHTML,/data-v="regular"/);
 press('sort-tab','power');
 assert.match(sheet.innerHTML,/data-cx="project" data-v="favorite"/);
 assert.equal(ctx.BoxUI.favoritesOnly,false);
});

test('card metrics are personal, respect shared comparisons, and return after temporary conflicts',()=>{
 const {ctx,press,metric}=roster();
 ctx.DEX=DEX;
 for(const name of ['dex-mew','dex-skill-output','dex-pickers','rating-plan','box-output-data','box-output','box-ranks']){
   vm.runInContext(read(name+'.js'),ctx);
 }
 ctx.BoxPercentiles={revision:0,subscribe(){},get(){return null}};
 ctx.BoxStore.helper=p=>p;
 const first=helper(1,'196',{level:50,ratingKey:'favorite',subSkills:[null,null,8,null,null]});
 const second=helper(2,'196',{level:50});
 const third=helper(3,'246',{level:15,ingredients:[11,15,15],ratingKey:'ingB'});
 ctx.BoxStore.live.pokemon=[first,second,third];
 const ui=ctx.BoxUI;
 const keys=()=>[0,1,2].map(i=>ui.detailContext(i).key);
 assert.deepEqual(keys(),['favorite','skill','ingA']);
 assert.equal(ui.ratingOptions(first,0).override,'');
 assert.equal(ui.ratingPreview({...first,ratingKey:'regular'},0).key,'regular');
 assert.equal(first.ratingKey,'favorite');
 press('level','50');
 assert.deepEqual(keys(),['favorite','skill','ingB']);
 press('project','skill');
 assert.deepEqual(keys(),['skill','skill','skill']);
 assert.ok(ui.ratingOptions(first,0).override);
 press('order','registered');
 assert.deepEqual(keys(),['favorite','skill','ingB']);
 metric('regular');
 assert.deepEqual(keys(),['regular','regular','regular']);
 press('order','dex');
 assert.deepEqual(keys(),['favorite','skill','ingB']);
});

test('team projections use the selected run and metric in details, output and growth independent of the Box',()=>{
 const p=helper(1,'8',{level:23,subSkills:[11,6,9,10,14],ribbon:2});
 const {ctx,press,detail}=upgradeRoster(p);
 const saved=JSON.stringify(p);
 press('level','70');press('project','skill');
 for(const [metric,upgraded] of [['favorite',true],['food',false],['regular',false]]){
   const build=upgraded?ctx.BoxUI.upgradeHelper(p,50):p;
   const run=ctx.BoxRanks.select(build,50,true,metric);
   const preview={metric,run,upgraded};
   const stats=ctx.BoxPool.rate(run);
   assert.ok(ctx.BoxPercentiles.prime(run,stats));
   const c=ctx.BoxUI.detailContext(0,true,preview);
   assert.equal(c.rank,undefined);
   assert.equal(c.id,'9');
   assert.equal(c.display.id,run.id);
   assert.equal(c.display.level,50);
   assert.equal(c.display.ribbon,0);
   assert.equal(c.display.skillLevel,metric==='food'?run.naturalSkillLevel:run.effectSkillLevel);
   assert.deepEqual([...c.display.subSkills],upgraded?[18,7,9,10,14]:p.subSkills);
   assert.equal(c.key,metric);
   assert.equal(c.run,run);
   assert.equal(c.pr,stats[metric].pr);
   assert.equal(c.value,run[metric].toLocaleString('en-US',{maximumFractionDigits:2}));
   assert.match(ctx.BoxUI.projectionDetail(0,c),/Blastoise · Lv\. 50/);
   const growth=ctx.BoxUI.ratingDetail(0,true,preview);
   assert.match(growth,/Blastoise · Lv\. 50/);
   assert.ok(growth.includes('value="'+metric+'" selected'));
   assert.ok(growth.includes('aria-label="PR '+c.pr+'"'));
   assert.equal(growth.includes('Fully Upgraded'),upgraded);
 }
 assert.equal(detail().id,'8');
 assert.equal(detail().lv,70);
 assert.equal(detail().key,'skill');
 assert.equal(JSON.stringify(p),saved);
});

test('cached upgrades refresh after in-place build edits and retain the original nested slots',()=>{
 const p=helper(1,'8',{level:23,subSkills:[11,6,9,10,14],ribbon:2});
 const {ctx}=upgradeRoster(p);
 const upgrade=()=>ctx.BoxUI.upgradeHelper(p,50);
 const first=upgrade();
 assert.equal(upgrade(),first);
 p.subSkills[1]=12;
 p.ingredients[1]=8;
 const second=upgrade();
 assert.notEqual(second,first);
 assert.deepEqual([...second.subSkills],[18,13,9,10,14]);
 assert.equal(first.subSkills[1],7);
 assert.notEqual(first.ingredients[1],8);
 p.level=24;
 p.skillLevel=4;
 assert.equal(upgrade().level,24);
 assert.equal(upgrade().skillLevel,4);
 assert.equal(p.subSkills[1],12);
});

test('unknown recorded levels stay blank in both Box layouts until a level or MAX is projected',()=>{
 const p=helper(1,'25',{level:1,levelUnknown:true,skillLevelUnknown:true});
 const {ctx,press,view,detail}=upgradeRoster(p);
 const growth=ctx.BoxUI.ratingDetail(0,true);
 assert.ok(growth.includes('Pikachu · Lv. —'));
 assert.ok(growth.includes('<span>Now</span><small>Lv. —</small>'));
 for(const mode of ['grid','list']){
   press('layout',mode);
   const html=view();
   assert.match(html,/aria-label="Pikachu · Lv\. —/);
   assert.match(html,/<small>Lv\. —<\/small>/);
   assert.match(html,/<em class="">Lv\. —<\/em>/);
 }
 press('order','level');
 assert.match(view(),/<b>Lv\. —<\/b>/);
 press('level','50');
 assert.match(view(),/<small>Lv\. 50<\/small>/);
 assert.equal(detail().display.levelUnknown,false);
 press('form','upgraded');
 assert.match(view(),/<em class="cx-gold">Lv\. 7<\/em>/);
 assert.equal(detail().display.skillLevelUnknown,false);
 press('form','upgraded');press('level','50');
 assert.match(view(),/<small>Lv\. —<\/small>/);
 assert.match(view(),/<em class="">Lv\. —<\/em>/);
});

test('Box banner counts distinct displayed species and resets with the visible list',()=>{
 const {ctx,ids,press}=roster();
 const counts=()=>ctx.$('#lead').innerHTML.match(/data-box-results>([^<]+)</)[1];
 assert.equal(ids().length,5);
 const initial=counts();
 assert.equal(initial,'5 Pokémon · 5 species');
 ctx.state.q='#151';
 assert.deepEqual(ids(),[4]);
 assert.equal(counts(),'1 Pokémon · 1 species');
 ctx.state.q='no such helper in this box';
 assert.deepEqual(ids(),[]);
 assert.equal(counts(),'0 Pokémon · 0 species');
 press('clear');ids();
 assert.equal(counts(),initial);
});

test('Box splits form and costume labels while keeping the full name for details, favorites and search',()=>{
 const {ctx,view,press,ids}=roster();
 ctx.BoxStore.live.pokemon=['710','316','9001-A2','7007','8001','908'].map((id,i)=>helper(i+1,id));
 for(const mode of ['grid','list']){
   press('layout',mode);
   const html=view();
   assert.equal((html.match(/class="cx-variant"/g)||[]).length,4);
   for(const [base,variant] of [['Pumpkaboo','Medium Variety'],['Pikachu','Halloween · Purple'],['Ninetales','Alolan Form'],['Toxtricity','Low Key Form']]){
     assert.ok(html.includes('>'+base+'<span class="cx-variant">'+variant+'</span>'),base);
   }
   assert.match(html,/aria-label="Pumpkaboo \(Medium Variety\) · Lv\. 18/);
   assert.match(html,/aria-label="Favorite · Pikachu \(Halloween\) \(Purple\) · Lv\. 18/);
 }
 ctx.state.q='medium variety';
 assert.deepEqual(ids(),[0]);
 ctx.state.q='';
 vm.runInContext("lang='zh'",ctx);
 assert.match(view(),/>南瓜精<span class="cx-variant">中颗种<\/span>/);
 assert.match(view(),/>皮卡丘<span class="cx-variant">万圣节 · 紫色<\/span>/);
});
test('Box counts Pumpkaboo sizes and event Pikachu by National Pokédex number in both languages',()=>{
 const {ctx,ids}=roster();
 ctx.BoxStore.live.pokemon=['710','710-A2','710-A3','710-A4','25','9001','9001-A2','9002'].map((id,i)=>helper(i+1,id));
 assert.equal(ids().length,8);
 assert.match(ctx.$('#lead').innerHTML,/data-box-results>8 Pokémon · 2 species</);
 ctx.state.q='#0710';
 assert.equal(ids().length,4);
 assert.match(ctx.$('#lead').innerHTML,/data-box-results>4 Pokémon · 1 species</);
 vm.runInContext("lang='zh'",ctx);
 ctx.state.q='';
 assert.equal(ids().length,8);
 assert.match(ctx.$('#lead').innerHTML,/data-box-results>8 只 · 2 种</);
 ctx.state.q='紫帽';
 assert.equal(ids().length,1);
 assert.match(ctx.$('#lead').innerHTML,/data-box-results>1 只 · 1 种</);
});
test('Box counts the displayed species after evolution without losing individual cards',()=>{
 const {ctx,ids,press}=roster();
 ctx.BoxStore.live.pokemon=[electric,helper(2,'26')];
 assert.equal(ids().length,2);
 assert.match(ctx.$('#lead').innerHTML,/data-box-results>2 Pokémon · 2 species</);
 press('level','50');press('form','full');
 assert.equal(ids().length,2);
 assert.match(ctx.$('#lead').innerHTML,/data-box-results>2 Pokémon · 1 species</);
});

test('Favorites targets individuals, works in both filters and leaves PR on the right of the footer value',()=>{
 const {ctx,press,view,sheet,ids}=roster();
 ctx.BoxStore.live.pokemon[1]={...ctx.BoxStore.live.pokemon[1],favorite:true};
 const size=ids().length;
 press('shortcut','favorites');
 assert.deepEqual(ids(),[1]);
 assert.match(view(),/data-box="favorite" data-i="1" aria-pressed="true"/);
 assert.equal(ctx.BoxUI.favoritesOnly,true);
 press('filter');sheet.filter('favorites');sheet.filter('apply');
 assert.equal(ids().length,size);
 assert.equal(ctx.BoxUI.favoritesOnly,false);
 press('level','50');press('order','pr');
 for(const layout of ['list','grid']){
   press('layout',layout);
   const cards=view().split('<article').slice(1);
   assert.ok(cards.length);
   for(const card of cards){
     assert.match(card,/cx-output[^]*?<\/b><span class="cx-ring"/);
     assert.equal(card.match(/class="cx-ring"/g).length,1);
     assert.equal(card.match(/data-box="favorite"/g).length,1);
     assert.equal(card.match(/data-box="detail"/g).length,1);
   }
 }
});
