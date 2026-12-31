// Run with node --test tests/*.test.cjs. All art is checked locally.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const vm=require('node:vm');
const file=name=>path.join(__dirname,'..',name);
const read=name=>fs.readFileSync(file(name));
const load=(name,c)=>vm.runInContext(read(name).toString(),c,{filename:name});

function fixture(storage=new Map()){
 const c=vm.createContext({
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  document:{addEventListener:(type,fn)=>{if(type==='click')c.click=fn}},
  uiText:{},Box:{badge:()=>''},icon:()=>'',star:()=>'',num:n=>String(n).padStart(2,'0'),
  tools:{getBoundingClientRect:()=>({bottom:0})},result:{querySelectorAll:()=>[]},
  dialog:{scrollTop:0,querySelector:()=>({focus(){}})},localize(){},render(){}
 });
 c.window=c;
 for(const name of ['dex','yields','production','img/box-art','img/full-art','img/cooking-art','teams','visuals'])load(name+'.js',c);
 c.names=Object.fromEntries(c.DEX);
 c.monName=id=>c.names[id];
 c.food=c.YIELDS;
 c.ing=id=>`<img src="img/food/${id}.webp">`;
 c.v=vm.runInContext('Visual',c);
 return c;
}
function checkSrc(html){
 assert.doesNotMatch(html,/undefined|NaN/);
 for(const [,src] of html.matchAll(/src="([^"]+)"/g)){
  assert.match(src,/^img\//);assert.ok(fs.existsSync(file(src.split('?')[0])),src);
 }
}

test('every Dex entry has two distinct full-body images, centered with measured bounds',()=>{
 const {v,DEX,FULL_ART}=fixture(), unique=new Set();
 assert.equal(DEX.length,260);
 for(const [id] of DEX){
   assert.ok(v.canShine(id),id);
   for(const shiny of [false,true]){
     const src=`img/full/${shiny?'shiny/':''}${id}.png`;
     const raw=read(src);
     assert.equal(raw.toString('ascii',1,4),'PNG');
     assert.ok(raw.readUInt32BE(16)>0&&raw.readUInt32BE(20)>0);
     const hash=createHash('sha256').update(raw).digest('hex');
     assert.ok(!unique.has(hash),src);unique.add(hash);
     const [scale,x,y,version]=FULL_ART[id][+shiny];
     assert.ok(scale>0&&x>0&&x<100&&y>0&&y<100);
     if(version||/^71[01](?:-A[234])?$/.test(id))assert.equal(version,hash.slice(0,12),src);
     assert.ok(v.full(id,shiny).includes(`src="${src}${version?'?v='+version:''}"`));
   }
 }
 assert.equal(unique.size,520);
});

test('Dex profiles reference local type, berry, skill and ingredient images',()=>{
 const {v,DEX,Production}=fixture();
 for(const [id,name] of DEX){
  checkSrc(v.tile(id,name,[],[]));checkSrc(v.profile(id));
  const {slots}=Production.profile(id);
  assert.equal(slots.length,3);
  assert.ok(slots.every(row=>row.length&&row.every(([ingredient,count])=>ingredient>0&&count>0)));
 }
});

test('Box and Pokédex use the matching local icon for every Main Skill variant',()=>{
 const {v,Production,BOX_ART}=fixture();
 for(const [id,name] of Object.entries(Production.skills)){
   const src=`img/mainSkill/${id}.webp`;
   assert.ok(BOX_ART.mainSkill[id],name);
   assert.ok(v.skill(id).includes(`src="${src}"`),name);
   const raw=read(src);
   assert.equal(raw.toString('ascii',0,4),'RIFF',src);
   assert.equal(raw.toString('ascii',8,12),'WEBP',src);
   assert.equal(raw.readUInt32LE(4)+8,raw.length,src);
 }
});

test('gallery preference survives reload, individual previews never write Box or favorites',()=>{
 const storage=new Map([['my-sleep-dex.box.v1','unchanged'],['sleep.fieldbook.v1','unchanged']]);
 const {v,click}=fixture(storage);
 const press=button=>click({target:{closest:()=>button}});
 const all={dataset:{form:'dex'},setAttribute:(k,v)=>{all[k]=v}};
 assert.equal(v.shiny,false);
 press(all);assert.equal(all['aria-pressed'],'true');
 assert.equal(fixture(storage).v.shiny,true);
 assert.match(v.tile('25','Pikachu',[],[]),/img\/full\/shiny\/25\.png/);
 const prev={dataset:{species:'25'}}, snapshot=[...storage];
 const one={dataset:{form:'one'},closest:()=>prev,getAttribute:()=>String(prev.lit)};
 prev.lit=true;press(one);assert.match(prev.outerHTML,/img\/full\/25\.png/);
 prev.lit=false;press(one);assert.match(prev.outerHTML,/img\/full\/shiny\/25\.png/);
 assert.equal(v.shiny,true);
 assert.deepEqual([...storage],snapshot);
 assert.doesNotMatch(v.stage('25',false,false),/data-form|shiny\/25\.png/);
 assert.match(v.stage('25',true,false),/true-shiny/);
 press(all);assert.equal(fixture(storage).v.shiny,false);
 assert.equal(storage.get('my-sleep-dex.box.v1'),'unchanged');
 assert.equal(storage.get('sleep.fieldbook.v1'),'unchanged');
});

test('cross-game previews are identified only on their Shiny image',()=>{
 const {v}=fixture();
 for(const [id,source] of [['151','Pokémon HOME'],['491','Pokémon HOME'],['9007','Pokémon GO']]){
  assert.ok(v.stage(id,true).includes(source));
  assert.ok(!v.stage(id,false).includes(source));
 }
 assert.doesNotMatch(v.stage('25',true),/other-game/);
});

test('all catalog islands and recipes have images with no saved teams in the public build',()=>{
 const {BOOK,YIELDS,COOKING_ART}=fixture();
 assert.equal(Object.keys(BOOK.members).length+BOOK.islands.length+BOOK.plan.length,0);
 assert.ok(YIELDS.length&&YIELDS.every(item=>item.rows.length===0));
 const {islands,backgrounds,meals}=COOKING_ART;
 assert.deepEqual(Object.keys(islands).sort(),Object.keys(backgrounds).sort());
 for(const group of [islands,backgrounds,meals]){
   const images=Object.values(group);
   assert.ok(images.length);
   for(const src of images)assert.ok(src&&fs.existsSync(file(src)),src);
 }
});
