// Synthetic Box values only. Exercise the live list, detail and level picker.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
function kitchen(){
 const events={},saved=new Map();
 const c=vm.createContext({
  document:{addEventListener(k,f){events[k]=f}},localStorage:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)},
  lang:'en',state:{page:'ingredients'},uiText:{},memory:{stars:[]},
  qty:n=>n.toFixed(2),icon:()=>'',monName:String,ing:String,star:()=>assert.fail('No favorite control on ingredients'),matches:()=>true,
  Visual:{meter:()=>''},toolbar(){},render(){},show(name,body){c.detail=body}
 });
 c.window=c;
 for(const file of ['dex','yields','img/box-art','production','rating-plan','rating-results',
    'dex-mew','dex-skill-output','box-output-data','box-output','box-ranks','box-store','box']){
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
