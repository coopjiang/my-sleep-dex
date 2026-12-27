const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const c=vm.createContext({});
c.window=c;
for(const name of ['dex','img/cooking-art','box-encounters']){
 vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
}
const {byId,special,strength}=JSON.parse(JSON.stringify(c.BOX_ENCOUNTERS));
test('encounters cover each exact form and all nine independent area rank tables',()=>{
 assert.deepEqual(Object.keys(byId).sort(),Array.from(c.DEX,([id])=>id).sort());
 assert.equal(Object.keys(strength).length,9);
 for(const values of Object.values(strength)){
   assert.equal(values.length,35);
   assert.equal(values[0],0);
   assert.ok(values.every((v,i)=>Number.isInteger(v)&&(!i||values[i-1]<v)));
 }
 let total=0;
 for(const [id,areas] of Object.entries(byId)){
   assert.equal(areas.length,new Set(areas.map(r=>r[0])).size);
   assert.equal(areas.length===0,special[id]==='mythical');
   for(const [area,tier,n] of areas){
     assert.ok(strength[area]);
     if(special[id]==='incense'){
       assert.equal(tier,undefined);
       continue;
     }
     assert.ok(tier>=1&&tier<=4&&n>=1&&n<=(tier===4?20:5));
     assert.ok(strength[area][(tier-1)*5+n-1]>=0);
     if(!special[id])total++;
   }
 }
 assert.equal(total,787);
 for(const k of ['basic','great','ultra','master'])assert.ok(fs.existsSync(require.resolve('../img/islands/rank-'+k+'.png')));
 for(const k of Object.values(c.COOKING_ART.islands))assert.ok(fs.existsSync(require.resolve('../'+k)));
});
test('lowest ranks are form-specific, with independent EX areas and restricted encounters',()=>{
 assert.deepEqual(byId[246],[[1,1,4],[3,1,1],[7,1,1],[10001,1,1]]);
 assert.deepEqual(byId[247],[[3,2,1],[10001,1,5]]);
 assert.deepEqual(byId[248],[[3,4,6],[10001,3,2]]);
 assert.deepEqual(byId[289].find(r=>r[0]===10001),[10001,2,5]);
 assert.equal(strength[10001][9],839478);
 assert.equal(special[9007],'event');
 assert.deepEqual(byId['710-A2'],byId['710']);
 assert.notDeepEqual(byId['710-A2'],byId['711-A2']);
 assert.notDeepEqual(byId['7006'],byId['37']);
 assert.equal(special['9005-A2'],'incense');
 assert.equal(special[491],'mythical');
});
