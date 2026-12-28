// Exercise the real filter dialog with synthetic helpers and no browser profile.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function fixture(lang='en'){
 const head={},body={},apply={},counts={},handlers={};
 const sheet={
   classList:{contains:k=>sheet.className===k,remove(){sheet.className=''}},
   showModal(){this.open=true},close(){this.open=false;handlers.close()},
   replaceChildren(){body.innerHTML=head.innerHTML=''},
   addEventListener(k,fn){handlers[k]=fn},
   querySelector(s){return ({'.bf-head':head,'.bf-body':body,'[data-bf=apply]':apply})[s]||{}},
   querySelectorAll(s){
     if(s!=='[data-count]')return [];
     return Array.from(body.innerHTML.matchAll(/data-count="([^"]+)"/g),([,k])=>
       counts[k]={dataset:{count:k},closest:()=>null});
   }
 };
 const c=vm.createContext({
   document:{getElementById:()=>sheet,addEventListener(){}},lang,uiText:{},tr:s=>s,
   icon:()=>'',Visual:{skill:()=>'',item:()=>''},bookText:String
 });
 c.window=c;
 for(const name of ['dex','yields','production','img/box-art','dex-mew','dex-pickers','box-filters'])
   vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),c);
 c.food=c.YIELDS;c.monName=id=>Object.fromEntries(c.DEX)[id];
 const helpers=[
   {id:'151',skill:2,berry:18,pr:97,p:{ingredients:[1,1,1]}},
   {id:'151',skill:8,berry:18,pr:82,p:{ingredients:[2,1,2]}},
   {id:'715',skill:2,berry:15,pr:75,p:{ingredients:[5,1,1]}}
 ];
 const resetFilters=()=>({berry:new Set(),ingredient:new Set(),status:'any',target:'any',bfs:false,swap:false,min:0,skills:new Set()});
 const ui={...resetFilters(),shiny:false,level:'70',sort:'dex'};
 const match=c.DexPickers.skillKey;
 const filterRows=f=>helpers.filter(r=>(!f.min||r.pr>=f.min)&&(!f.berry.size||f.berry.has(String(r.berry)))&&
  (!f.ingredient.size||r.p.ingredients.some(id=>f.ingredient.has(String(id))))&&
  (!f.skills.size||f.skills.has(match(r.id,r.skill))||f.skills.has(match(r.id))));
 const open=()=>c.BoxFilters.open({ui,filterRows,resetFilters,label:'PR',apply:patch=>Object.assign(ui,patch)});
 const press=(bf,value='')=>handlers.click({target:{closest:()=>({dataset:{bf,value:String(value)}})}});
 open();
 return {ui,open,press,head,body,helpers,count:k=>parseInt(counts[k].textContent),total:()=>parseInt(apply.textContent.match(/\d+/)[0]),update:c.BoxFilters.update};
}

test('Box combines all 18 berry/type pairs and counts a helper once per ingredient',()=>{
 const {press,body,count,total,ui}=fixture();
 press('tab','berry');
 assert.equal(body.innerHTML.match(/data-bf="berry"/g).length,18);
 assert.doesNotMatch(body.innerHTML,/data-bf="type"/);
 for(let i=1;i<=18;i++){
   const btn=body.innerHTML.split('data-bf="berry" data-value="'+i+'"')[1].split('</button>')[0];
   assert.ok(btn.includes('img/berry/'+i+'.webp')&&btn.includes('img/type/'+i+'.webp'));
 }
 press('berry',15);
 assert.equal(count(15),1);assert.equal(count(18),2);
 press('tab','ingredient');
 assert.equal(count(1),1);
 press('ingredient',1);
 press('tab','berry');press('berry',15);
 press('tab','ingredient');
 assert.equal(count(1),3);assert.equal(count(2),1);
 assert.equal(total(),3);
 press('apply');
 assert.deepEqual([...ui.ingredient],['1']);assert.equal(ui.berry.size,0);
});

test('Box skill OR includes Mew’s effect and Versatile once, intersects PR, and refreshes in place',()=>{
 const {ui,open,press,helpers,head,body,count,total,update}=fixture('zh');
 press('tab','skills');press('group','strength');
 assert.match(body.innerHTML,/能量填充 M/);
 assert.equal(count(2),2);assert.equal(count(1004),2);
 press('skill',2);press('skill',1004);
 assert.equal(total(),3);assert.equal(ui.skills.size,0);
 press('tab','quick');press('min',90);
 assert.equal(total(),1);assert.equal(count(80),2);
 helpers[2].pr=96;update();
 assert.equal(total(),2);assert.equal(count(80),3);
 press('apply');
 assert.deepEqual([...ui.skills],['2','1004']);assert.equal(ui.min,90);
 open();press('tab','skills');press('remove','skill-2');
 assert.doesNotMatch(head.innerHTML,/能量填充 M/);
 assert.equal(total(),1);press('cancel');
 assert.deepEqual([...ui.skills],['2','1004']);
 open();press('clear');press('apply');
 assert.equal(ui.skills.size,0);assert.equal(ui.min,0);assert.equal(ui.sort,'dex');
});

test('Unrated, minimum PR and swap filters stay mutually consistent',()=>{
 const {press,ui,open}=fixture();
 press('min',95);press('tab','more');press('swap');press('status','missing');press('apply');
 assert.equal(ui.status,'missing');assert.equal(ui.swap,false);assert.equal(ui.min,0);
 open();press('min',80);press('apply');
 assert.equal(ui.min,80);assert.equal(ui.status,'rated');
});


test('filter tabs use the Main Skills and Ingredients labels',()=>{
 const {head,press,body}=fixture();
 assert.match(head.innerHTML,/>Main Skills<\/button>/);
 assert.match(head.innerHTML,/>Ingredients<\/button>/);
 assert.doesNotMatch(head.innerHTML,/>Food<\/button>/);
 press('tab','more');
 assert.match(body.innerHTML,/Total Strength/);
 assert.match(body.innerHTML,/Main Skill Triggers/);
});

test('multi-selects match any within each group, intersect groups and never mutate saved sets on cancel',()=>{
 const {ui,open,press,head,body,total,count}=fixture();
 press('tab','berry');press('berry',18);press('berry',15);
 assert.match(body.innerHTML,/2 selected/);
 assert.equal(total(),3);
 press('tab','ingredient');press('ingredient',2);press('ingredient',5);
 assert.equal(count(1),3);
 assert.equal(total(),2);
 press('tab','skills');press('skill',2);
 assert.equal(total(),1);
 press('skill',8);
 assert.equal(total(),2);
 press('apply');
 assert.deepEqual([...ui.berry],['18','15']);
 assert.deepEqual([...ui.ingredient],['2','5']);
 assert.deepEqual([...ui.skills],['2','8']);
 open();press('tab','berry');
 assert.match(head.innerHTML,/data-value="berry-15"/);
 press('remove','berry-15');
 assert.equal(total(),1);
 press('tab','ingredient');press('remove','ingredient-2');
 assert.equal(total(),0);
 press('cancel');
 assert.deepEqual([...ui.berry],['18','15']);
 assert.deepEqual([...ui.ingredient],['2','5']);
 open();press('remove','ingredient');
 assert.equal(total(),3);
 press('clear');press('apply');
 assert.deepEqual([ui.berry.size,ui.ingredient.size,ui.skills.size],[0,0,0]);
});
