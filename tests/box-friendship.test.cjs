// Public form catalog, synthetic local inventory. No browser storage or sync.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');

function fixture(friendship={},full=false){
 const c=vm.createContext({lang:'en',bookText:String,fmt:String,icon:()=>'',Visual:{candy:()=>''},
   show(title,html){c.dialog=html},matches:(...terms)=>!c.query||terms.includes(c.query)});
 c.window=c;
 for(const file of ['dex','img/candy-art','img/friend-badges','box-friendship']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+file+'.js'),'utf8'),c);
 }
 c.names=Object.fromEntries(c.DEX);
 c.monName=id=>c.names[id];
 const rows=Array.from(c.CandyFamilies,family=>({family,count:null}));
 c.BoxStore={live:{friendship,candy:full?rows:[]},candyRows:()=>rows};
 c.open=id=>{c.BoxFriendship.open(rows.findIndex(r=>r.family.includes(id)),id);return c.dialog};
 return c;
}

const cards=html=>Object.fromEntries(Array.from(html.matchAll(/<button [^>]*class="fc-species"[^>]*data-id="([^"]+)"[^]*?<\/button>/g),m=>[m[1],m[0]]));

test('all 260 forms use their own preview, with 258 sleeping profiles and two unranked Mythicals',()=>{
 const c=fixture({151:100,491:100},true);
 const rows=cards(c.BoxFriendship.view());
 assert.equal(Object.keys(rows).length,260);
 const eligible=Array.from(c.DEX,([id])=>id).filter(id=>!['151','491'].includes(id));
 assert.equal(eligible.length,258);
 for(const id of eligible){
   assert.ok(rows[id].includes('img/friendship/'+id+'.webp'),id);
   assert.ok(fs.statSync(require.resolve('../img/friendship/'+id+'.webp')).size>0,id);
 }
 for(const id of ['151','491']){
   assert.ok(rows[id].includes('img/dex/'+id+'.webp'));
   for(const html of [rows[id],c.open(id)]){
     assert.match(html,/No Befriending Badges/);
     assert.doesNotMatch(html,/fc-medal|class="fc-reward|Profile icon preview/);
   }
 }
});

test('families preserve zero and missing levels, with distinct milestones and exclusive badge filters',()=>{
 const c=fixture({1:30,2:30,3:40,39:0,40:25});
 const view=c.BoxFriendship.view,rows=cards(view());
 assert.equal(Object.keys(rows).length,260);
 assert.equal(c.BoxStore.live.candy.length,0);
 const groups={none:['39','174'],bronze:['1'],silver:['2','40'],gold:['3']};
 const goals={1:[10,40,100],2:[10,30,60],3:[10,20,40],40:[10,25,50]};
 for(const [id,levels] of Object.entries(goals)){
   assert.deepEqual(Array.from(rows[id].matchAll(/title="\w+ · Lv\. (\d+)/g),m=>Number(m[1])),levels);
 }
 assert.match(rows[39],/Friendship Level 0/);
 assert.match(rows[174],/Friendship Level —/);
 for(const [rank,ids] of Object.entries(groups)){
   const filtered=view(rank);
   const selected=Object.keys(cards(filtered));
   assert.deepEqual(selected.filter(id=>Object.hasOwn(c.BoxStore.live.friendship,id)||id==='174'),ids);
   assert.equal(selected.length,rank==='none'?256:ids.length);
   assert.match(filtered,new RegExp('data-i="'+rank+'"\\s+aria-pressed="true" aria-label="[^"]+ · '+selected.length+'"'));
   for(const id of ids)assert.ok(rows[id].includes('data-rank="'+rank+'"'),id);
 }
 c.query='Ivysaur';
 assert.deepEqual(Object.keys(cards(view())),['1','2','3']);
 assert.match(view(),/class="fc-heading"[^>]*data-id="2"[^]*Ivysaur · Friendship Level[^]*Bulbasaur · Friendship Level/);
 assert.match(view('none'),/No matching Pokémon/);
});

test('empty inventory can preview Sylveon first within its family without recording a level or Candy',()=>{
 const c=fixture();
 c.query='Sylveon';
 const html=c.BoxFriendship.view();
 assert.match(html,/1 kind of Candy</);
 assert.match(html,/Eevee Candy<\/b><strong>—[^]*Sylveon · Friendship Level —[^]*Eevee · Friendship Level —/);
 assert.match(c.open('700'),/Enter a Friendship Level to see progress/);
 assert.equal(c.BoxStore.live.candy.length,0);
 assert.deepEqual(c.BoxStore.live.friendship,{});
});

test('the chosen form opens first, and a draft updates just its portrait and rewards until saved',()=>{
 const levels=Object.freeze({133:40,196:19}),c=fixture(levels);
 const html=c.open('196');
 assert.match(html,/class="fc-member" data-id="196"[^]*aria-expanded="true"[^]*1 level to Silver[^]*name="friend-133"/);
 assert.deepEqual(Array.from(html.matchAll(/class="fc-goal">Lv\. (\d+)/g),m=>+m[1]),[10,20,40]);
 const panel={hidden:true},avatar={dataset:{rank:'bronze'}};
 const trigger={querySelector:()=>avatar,setAttribute(k,v){this[k]=v}};
 const member={dataset:{id:'196'},querySelector:s=>s==='.fc-preview'?panel:trigger};
 const input={closest:()=>member,validity:{valid:true}};
 for(const [value,rank,message] of [[20,'silver','20 levels to Gold'],[40,'gold','All badges earned'],[0,'none','10 levels to Bronze'],['','none','Enter a Friendship Level']]){
   c.BoxFriendship.update(Object.assign(input,{value:String(value),valueAsNumber:+value}));
   assert.equal(trigger['aria-expanded'],'true');
   assert.ok(avatar.outerHTML.includes('data-rank="'+rank+'"'));
   avatar.dataset.rank=rank;
   assert.ok(panel.innerHTML.includes(message));
   assert.equal((panel.innerHTML.match(/fc-reward fc-earned/g)||[]).length,{none:0,silver:2,gold:3}[rank]);
   assert.equal(input.outerHTML,undefined);
   assert.equal(c.BoxStore.live.friendship,levels);
 }
});
