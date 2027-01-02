// Synthetic Box values only. Exercise the live list, detail and level picker.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
function kitchen(){
 const events={},saved=new Map();
 const c=vm.createContext({
  document:{addEventListener(k,f){events[k]=f},getElementById:()=>({addEventListener(){}})},addEventListener(){},
  localStorage:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)},
  lang:'en',state:{page:'ingredients'},uiText:{},memory:{stars:[]},Ratings:{isCompact:()=>false},
  qty:n=>n.toFixed(2),icon:()=>'',monName:String,ing:String,tr:String,star:()=>assert.fail('No favorite control on ingredients'),matches:()=>true,
  Visual:{meter:()=>''},toolbar(){},render(){},show(name,body){c.detail=body}
 });
 c.window=c;
 for(const file of ['dex','yields','img/box-art','production','rating-plan','rating-results',
    'dex-mew','dex-skill-output','box-output-data','box-output','box-ranks','box-store','box-ui','box']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+file+'.js'),'utf8'),c,{filename:file+'.js'});
 }
 c.names=Object.fromEntries(c.DEX);c.food=c.YIELDS;
 const store=c.BoxStore;
 const make=(id,extra={})=>({id,...c.Production.defaults(id),level:25,nature:'Hardy',skillLevel:1,subSkills:[6,13,8,7,9],...extra});
 return {c,store,make,replace:(...pokemon)=>store.replace({...store.live,pokemon}),
   select(n){events.click({target:{closest:()=>({dataset:{box:'minimum',i:String(n)}})}})},
   open(i){events.click({target:{closest:()=>({dataset:{box:'rank',i:String(i)}})}});return c.detail}
 };
}
test('the live ingredient list ignores stale import values, caches once per level, and follows edits or sync',async()=>{
 const {c,make,store,replace,select,open}=kitchen();
 const p=make('8');const id=p.ingredients[0];
 p.stats={yields:{[id]:9999}};
 replace(p);
 const value=(level)=>c.BoxRanks.select(store.live.pokemon[0],level,false,'food').ingredients[id].toFixed(2);
 const current=value(25),raised=value(70);
 assert.notEqual(current,raised);
 const raw=c.BoxRanks;
 let reads=0;
 c.BoxRanks={...raw,select(...args){reads++;return raw.select(...args)}};
 const first=c.Box.ranking();
 assert.ok(first.includes('<strong>'+current+'</strong>'));
 assert.doesNotMatch(first,/9999|RaenonX|Local estimate|Saved stages/);
 assert.equal(first,c.Box.ranking());
 assert.ok(open(id).includes('<strong>'+current+'</strong>'));
 assert.equal(reads,1);
 await select(70);
 assert.ok(c.Box.ranking().includes('<strong>'+raised+'</strong>'));
 assert.equal(reads,2);
 select(70);
 assert.ok(c.Box.ranking().includes('<strong>'+current+'</strong>'));
 assert.equal(reads,2);
 select(70);
 replace({...p,nature:'Modest',level:75});
 const edited=value(75);
 assert.notEqual(edited,raised);
 assert.ok(c.Box.ranking().includes('<strong>'+edited+'</strong>'));
 assert.match(open(id),/Lv\. 75/);
 replace();
 assert.equal(c.Box.isRanking(),false);
});
test('automatic Mew ranks independently for each ingredient and keeps its stored build',()=>{
 const {c,make,store,replace,open}=kitchen();
 replace(make('151',{mewChoice:'best'}));
 const p=store.live.pokemon[0],before=JSON.stringify(p);
 let counted=0;
 for(const {id} of c.food){
   const n=c.BoxRanks.select(p,p.level,false,'food-'+id).ingredients[id];
   if(!(n>0))continue;
   assert.ok(open(id).includes('<strong>'+n.toFixed(2)+'</strong>'));
   counted++;
 }
 assert.ok(counted>1);
 assert.equal(JSON.stringify(p),before);
});
test('the ingredient card and ranked list identify the exact helper, including Mint and empty slots',()=>{
 const {c,make,replace,open,select}=kitchen();
 const a=make('8',{level:6}),b=make('8',{level:55,mint:true,nature:'Quiet',subSkills:[8,18,null,11,6]});
 replace(a,b);
 const id=b.ingredients[1];
 const leader=()=>c.Box.ranking().split('data-box="rank" data-i="'+id+'"')[1].split('</button>')[0];
 const card=leader();
 assert.doesNotMatch(card,/Hardy/);
 assert.match(card,/Lv\. 55/);
 assert.match(card,/Quiet · Neutralizing Mint · No stat changes/);
 assert.match(card,/cx-effect-mint[^>]*><img [^>]*mint\.webp/);
 assert.doesNotMatch(card,/cx-effect-(up|down)/);
 assert.match(card,/class="bx-dim"[^>]*Lv\. 60 · Bean Sausage/);
 assert.match(card,/class="cx-empty-sub"[^>]*Lv\. 50/);
 assert.match(card,/class="gold"[^>]*src="img\/subSkill\/18\.webp"/);
 assert.match(card,/class="blue cx-off"[^>]*src="img\/subSkill\/11\.webp"/);
 assert.match(card,/bx-skills[\s\S]*<strong>\d+\.\d{2}<\/strong>/);
 assert.match(open(id),/data-box="detail" data-i="1"[\s\S]*Quiet/);
 select(70);
 const rows=open(id).split('data-box="detail" data-i="1"')[1].split('</button>')[0];
 assert.doesNotMatch(rows,/class="(?:bx-dim|blue cx-off)"[^>]*Lv\. (60|70)/);
 assert.match(rows,/class="silver cx-off"[^>]*Lv\. 80/);
});
test('unknown positions on legacy helpers stay unknown on ingredient cards',()=>{
 const {c,make,replace}=kitchen();
 replace(make('8',{level:28,nature:'Unknown',ingredients:[8],subSkills:[6,8]}));
 const html=c.Box.ranking();
 assert.match(html,/Unknown effects · No nature recorded/);
 assert.match(html,/cx-effect-unknown/);
 assert.match(html,/bx-skills[\s\S]*Helping Speed S/);
 assert.doesNotMatch(html,/class="bx-dim"|cx-off|cx-empty-sub|aria-label="Lv\./);
});
test('ingredient leaders show both Nature modifiers, matching the ranked helper and the Box',()=>{
 const {c,make,replace,open}=kitchen();
 const helper=make('914',{nature:'Modest'});
 replace(helper);
 for(const html of [c.Box.ranking(),open(helper.ingredients[0])]){
   assert.match(html,/Modest · Increased Ingredient Finding · Decreased Speed of Help/);
   assert.match(html,/cx-effect-up[^>]*><img src="img\/specialty\/ingredient.webp"/);
   assert.match(html,/cx-effect-down[^>]*><img src="img\/specialty\/speed.webp"/);
   assert.doesNotMatch(html,/data-cx="effects"/);
 }
 replace({...helper,nature:'Hardy'});
 assert.match(c.Box.ranking(),/cx-effect-even/);
 assert.doesNotMatch(c.Box.ranking(),/cx-effect-(up|down)/);
});
test('the ingredient grid and individual ranking put Sub Skills and Nature below the name, foods beside production',()=>{
 const {c,make,replace,open}=kitchen();
 const helper=make('132',{nature:'Hardy'});
 replace(helper);
 for(const html of [c.Box.ranking(),open(helper.ingredients[0])]){
   const row=html.split('class="winner"')[1].split('</button>')[0];
   assert.deepEqual([...row.matchAll(/class="(bx-yield|bx-skills|bx-temper|bx-production|bx-gather)"/g)].map(m=>m[1]),
     ['bx-yield','bx-skills','bx-temper','bx-production','bx-gather']);
   assert.match(row,/bx-gather[\s\S]*<strong>\d+\.\d{2}<\/strong>/);
 }
});
