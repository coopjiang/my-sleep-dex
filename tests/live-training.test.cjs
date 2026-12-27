// Exercise the same Box model as the live page with synthetic helpers only.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function fixture(){
 const handlers={},opened=[];
 let calls=0;
 const c=vm.createContext({
   document:{addEventListener:(k,fn)=>handlers[k]=fn,querySelector:()=>null,querySelectorAll:()=>[]},
   uiText:{},Visual:{item:()=>'',full:id=>'<span>'+id+'</span>'},icon:()=>'',ing:id=>'item-'+id,
   BoxStore:{live:{pokemon:[]}},BoxDetail:{open:(i,opts)=>opened.push([i,opts.originalView])},
   IslandView:{suggestions:()=>{calls++;return [{i:1,uses:3}]}},
   render(){c.html=c.LiveTraining.view()}
 });
 c.window=c;
 for(const k of ['dex','yields','production','img/box-art','rating-plan','dex-mew','dex-skill-output','box-output-data','box-output','box-ranks','live-training']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+k+'.js'),'utf8'),c,{filename:k+'.js'});
 }
 const names=Object.fromEntries(c.DEX);
 c.monName=id=>names[id];
 const helper=(id,changes={})=>({...c.Production.defaults(id),id:String(id),level:27,nature:'Serious',skillLevel:1,
   ribbon:0,subSkills:[6,12,14,9,null],...changes});
 const click=(lt,data={})=>handlers.click({target:{closest:()=>({dataset:{lt,...data}})}});
 const change=(lt,value)=>handlers.change({target:{matches:()=>true,dataset:{lt},value}});
 return {c,helper,gains:c.LiveTraining.gains,click,change,opened,calls:()=>calls};
}

test('level gains rank individual daily output, omit downgrades and invalidate edited helpers',()=>{
 const {c,helper,gains}=fixture();
 const list=[helper(25),helper(25),helper(25,{level:50}),helper(25,{level:51})];
 const before=JSON.stringify(list);
 const rows=gains(list,'regular','50');
 assert.deepEqual(Array.from(rows,r=>[r.i,r.rank,r.lv]),[[0,1,50],[1,1,50]]);
 assert.equal(rows[0].score,c.BoxRanks.select(list[0],50,false,'regular').regular-
   c.BoxRanks.select(list[0],'now',false,'regular').regular);
 assert.equal(JSON.stringify(list),before);
 list[0].subSkills[2]=8;
 const changed=gains(list,'regular','50');
 assert.ok(changed.find(r=>r.i===0).score>rows[0].score);
 assert.equal(changed.find(r=>r.i===1).score,rows[1].score);
 assert.equal(gains(list,'favorite',50,new Set([1]))[0].i,1);
});

test('next unlock skips cleared skills and identifies new ingredients without inventing missing slots',()=>{
 const {helper,gains}=fixture();
 const p=helper(25,{level:21,subSkills:[6,null,null,null,null],ingredients:[5,11,3]});
 const list=[p,helper(25,{ingredients:[5]}),helper(25,{nature:'Unknown'}),helper(25,{level:80})];
 const rows=gains(list,'food-11','next');
 assert.equal(rows.length,1);
 assert.equal(rows[0].lv,30);
 assert.equal(rows[0].from,0);
 assert.ok(rows[0].score>0);
 assert.equal(gains(list,'regular','next').length,1);
 p.level=60;
 assert.equal(gains([p],'regular','next').length,0);
});

test('evolution preserves level and leaves unspecified branches out of recommendations',()=>{
 const {helper,gains,c}=fixture();
 const list=[25,79,133,26,280,848].map(id=>helper(id));
 const rows=gains(list,'regular','final');
 assert.ok(rows.some(r=>r.id==='26'&&r.i===0));
 assert.ok(rows.some(r=>r.id==='282'&&r.i===4));
 for(const row of rows){
   assert.equal(row.lv,list[row.i].level);
   assert.equal(row.id,c.RatingPlan.finalId(list[row.i]));
   assert.notEqual(row.id,list[row.i].id);
 }
});

test('Mew respects each saved skill and automatic mode without extra ranking rows',()=>{
 const {c,helper,gains}=fixture();
 const list=[helper(151,{mainSkill:13,mewChoice:6}),helper(151,{mainSkill:13,mewChoice:'best'})];
 const rows=gains(list,'regular','70');
 assert.equal(rows.length,2);
 for(const {i,from,to} of rows){
   assert.equal(from,c.BoxRanks.select(list[i],'now',false,'regular').regular);
   assert.equal(to,c.BoxRanks.select(list[i],70,false,'regular').regular);
 }
});

test('live controls request team membership on demand and stale indexes never open a different helper',()=>{
 const {c,helper,click,change,calls,opened}=fixture();
 c.BoxStore.live.pokemon=Array.from({length:24},()=>helper(25,{ingredients:[5,11,3]}));
 c.render();
 assert.match(c.html,/Next unlock/);
 assert.match(c.html,/Show more/);
 assert.equal(calls(),0);
 click('more');
 assert.equal(c.html.match(/data-lt="helper"/g).length,24);
 click('tab',{key:'ingredients'});
 change('metric','food-11');
 change('target','lv-50');
 assert.equal(calls(),0);
 click('team');
 assert.equal(calls(),1);
 assert.equal(c.html.match(/data-lt="helper"/g).length,1);
 const [,i,token]=c.html.match(/data-i="(\d+)" data-token="(\d+)"/);
 click('helper',{i,token});
 assert.deepEqual(opened,[[1,true]]);
 c.BoxStore.live.pokemon.splice(1,1);
 click('helper',{i,token});
 assert.deepEqual(opened,[[1,true]]);
});
