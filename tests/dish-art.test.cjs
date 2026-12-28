const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const vm=require('node:vm');
const read=file=>readFileSync(join(__dirname,'..',file));

test('each live Teams recipe has its own matching local dish image',()=>{
 const context=vm.createContext({window:{}});
 for(const file of ['img/cooking-art.js','live-teams.js']){
  vm.runInContext(read(file).toString(),context,{filename:file});
 }
 const {COOKING_ART:{meals},LiveTeams:{recipes}}=context.window;
 const names=Array.from(recipes.flat(),dish=>dish.name);
 assert.equal(names.length,81);
 assert.deepEqual(Object.keys(meals).sort(),names.sort());
 const seen=new Set();
 for(const name of names){
  const slug=name.normalize('NFD').toLowerCase().replace(/[^a-z]/g,'');
  const file=slug==='seedbombnaanandcurry'?'seedbombnaancurry':slug;
  const src=meals[name];
  assert.equal(src,`img/meals/${file}.webp`,name);
  const bytes=read(src);
  assert.equal(bytes.toString('ascii',0,4),'RIFF',src);
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length,src);
  assert.equal(bytes.toString('ascii',8,16),'WEBPVP8X',src);
  assert.equal(bytes.readUIntLE(24,3)+1,256,src);
  assert.equal(bytes.readUIntLE(27,3)+1,256,src);
  const hash=createHash('sha256').update(bytes).digest('hex');
  assert.ok(!seen.has(hash),`Repeated dish image: ${src}`);
  seen.add(hash);
 }
});
