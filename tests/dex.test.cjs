// Exercise the real Pokédex toolbar and click handlers with an isolated storage map.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function fixture(motion=true){
 const key='sleep.fieldbook.v1';
 const storage=new Map([[key,JSON.stringify({stars:['p25','p1','f4'],checks:['t1']})]]);
 const controls={},result={},animations=[],clicks=[];
 const tools={addEventListener(k,fn){controls[k]=fn}};
 const elements={'#tools':tools,'#result':result};
 const c=vm.createContext({
   uiText:{},location:{hash:'#dex'},langButton:()=>'',localize(){},Box:{toolbar(){}},
   localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
   document:{body:{dataset:{}},querySelector:s=>s==='#bag-form'?null:elements[s]??={},
     addEventListener(k,fn){if(k==='click')clicks.push(fn)}},
   matchMedia:()=>({matches:motion}),addEventListener(){},scrollTo(){}
 });
 c.window=c;
 for(const name of ['dex','yields','teams','production','img/box-art','img/full-art','visuals','app']){
   vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
 }
 function press(action,id){
   const button={dataset:{action,id},setAttribute(k,v){this[k]=v},
     querySelector:()=>({animate(...args){animations.push(JSON.stringify(args))}})};
   for(const fn of clicks)fn({target:{closest:s=>s==='button[data-action]'?button:null}});
   return button['aria-pressed'];
 }
 return {tools,result,animations,press,saved:()=>JSON.parse(storage.get(key)),
   ids:()=>Array.from(result.innerHTML.matchAll(/data-action="pokemon" data-id="([^"]+)"/g),m=>m[1]),
   search:value=>controls.input({target:{id:'query',value}})};
}

test('Pokédex filters existing favorites within search, independently of Box and ingredients',()=>{
 const {tools,result,press,saved,ids,search,animations}=fixture();
 assert.match(tools.innerHTML,/data-form="dex".*Search Pokémon.*data-action="dex-favorites"/);
 assert.doesNotMatch(tools.innerHTML,/In my records|Saved|data-action="dex"/);
 assert.doesNotMatch(result.innerHTML,/class="owned"|>Team<|>Ingredients</);
 assert.equal(ids().length,260);
 const before=saved();
 assert.equal(press('dex-favorites'),'true');
 assert.deepEqual(ids().sort(),['1','25']);
 assert.deepEqual(saved(),before);
 search('Pikachu');
 assert.deepEqual(ids(),['25']);
 press('star','p25');
 assert.deepEqual(ids(),[]);
 assert.deepEqual(saved(),{stars:['p1','f4'],checks:['t1']});
 assert.equal(press('dex-favorites'),'false');
 assert.ok(ids().includes('25'));
 assert.ok(!ids().includes('1'));
 assert.equal(press('star','p25'),'true');
 assert.equal(animations.length,4);
 assert.equal(animations[0],animations[3]);
 assert.equal(animations[1],animations[2]);
});

test('Pokédex handles empty favorites and reduced motion',()=>{
 const {press,result,ids,animations}=fixture(false);
 press('dex-favorites');
 press('star','p1');
 press('star','p25');
 assert.match(result.innerHTML,/Star Pokémon to save them here/);
 press('reset');
 assert.equal(ids().length,260);
 assert.equal(animations.length,0);
});
