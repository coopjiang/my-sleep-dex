const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../box-widgets.js'),'utf8');

function fixture(id='berry',shape='1x1',setting){
 const style=()=>({getPropertyValue(k){return this[k]},setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}});
 const dots=[],events={},attrs={},nodes={},saves=[];
 let picker,configuration,html;
 const stage={
   style:style(),classList:{add(){},remove(){}},clientHeight:153,setPointerCapture(){},
   addEventListener:(name,fn)=>events[name]=fn
 };
 const track={style:style(),parentElement:stage,
   set innerHTML(html){
     this.children=Array.from(html.matchAll(/data-size="([^"]+)"/g),([,size])=>({
       size,toggleAttribute(k,v){this[k]=v},hasAttribute(k){return this[k]}
     }));
     this.firstElementChild=this.children[0];this.lastElementChild=this.children.at(-1);
   }
 };
 const root={
   style:style(),querySelector(s){return s==='.bw-track'?track:nodes[s]??={}},
   querySelectorAll(s){assert.equal(s,'[data-shape]');return dots},
   addEventListener:(name,fn)=>events[name]=fn
 };
 const c=vm.createContext({
   lang:'en',bookText:String,icon:()=>'',BOX_ART:{berry:{1:'a',2:'b',3:'c',4:'d'}},
   getComputedStyle:()=>({gridAutoRows:'44.5px',columnGap:'4px',gridTemplateColumns:'45px '.repeat(8).trim()}),
   BoxFocus:{open(options){
     html=options.html;
     const {onReturn}=options;
     for(const [,name] of html.matchAll(/data-shape="([^"]+)"/g))
       dots.push({dataset:{shape:name},setAttribute(k,value){this[k]=value}});
     return {dialog:root,close:ok=>onReturn(ok,false)};
   }},
   BoxChoicePicker:{open(opts){picker=opts}}
 });
 c.window=c;
 vm.runInContext(source,c);
 const pins=['1','2','3','4'],previews={};
 c.BoxWidgets.open({anchor:{},id,setting,item:{label:id},layout:{sizes:{[id]:shape},pins:{berry:pins}},
   ui:{berry:new Set()},filterRows:()=>[],render:(key,values,value)=>{attrs[key]=[...values];previews[key]=value;return key},
   apply:(size,values,value)=>{configuration=value;saves.push([size,[...values]])}});
 const fire=(name,props={})=>events[name]({target:{closest:()=>null},preventDefault(){},pointerId:1,
   button:0,isPrimary:true,clientX:0,clientY:0,timeStamp:0,...props});
 const swipe=(dy,dx=0,ms=140,end='pointerup')=>{
   fire('pointerdown');
   fire('pointermove',{clientY:dy,clientX:dx});
   fire(end,{clientY:dy,clientX:dx,timeStamp:ms});
 };
 const click=dataset=>fire('click',{target:{closest:()=>({dataset})}});
 const current=()=>{
   const selected=dots.filter(b=>b['aria-pressed']).map(b=>b.dataset.shape);
   assert.deepEqual(track.children.filter(b=>b['data-current']).map(b=>b.size),selected);
   assert.equal(selected.length,1);
   assert.equal(dots[stage.style['--page']].dataset.shape,selected[0]);
   return selected[0];
 };
 return {fire,swipe,click,current,saves,track,attrs,picker:()=>picker,html,previews,setting:()=>configuration};
}

test('swipes preview one adjacent size per gesture, with fixed ends and a separate confirmation',()=>{
 const f=fixture();
 for(const [dy,shape] of [[80,'1x1'],[-55,'2x1'],[-160,'4x1'],[-44,'2x2'],[-86,'2x2'],[60,'4x1']]){
   f.swipe(dy);
   assert.equal(f.current(),shape);
   assert.equal(f.track.parentElement.style['--offset'],undefined);
   assert.deepEqual(f.saves,[]);
 }
 f.click({bw:'done'});
 assert.deepEqual(f.saves,[['4x1',['1','2','3','4']]]);
});
test('short, horizontal or interrupted gestures snap back and Cancel discards the draft',()=>{
 const f=fixture('search','auto');
 f.swipe(-9,0,10);
 f.swipe(-35,61);
 f.swipe(-65,0,140,'pointercancel');
 f.swipe(-70,0,140,'lostpointercapture');
 assert.equal(f.current(),'auto');
 assert.equal(f.track.parentElement.style['--offset'],undefined);
 f.swipe(-19,0,30);
 f.swipe(-33,0,140);
 assert.equal(f.current(),'auto');
 f.swipe(-27,0,34);
 assert.equal(f.current(),'1x1');
 f.click({bw:'cancel'});
 assert.deepEqual(f.saves,[]);
});
test('trackpad momentum stays on one page and discrete keyboard and dot controls stay in sync',()=>{
 const f=fixture('pr','1x1');
 for(const timeStamp of [0,14,28,50,88,105])f.fire('wheel',{deltaY:16,timeStamp});
 assert.equal(f.current(),'2x1');
 f.fire('wheel',{deltaY:50,timeStamp:300});
 assert.equal(f.current(),'4x1');
 f.fire('wheel',{deltaY:-50,timeStamp:330});
 assert.equal(f.current(),'2x1');
 f.fire('keydown',{key:'Home'});
 assert.equal(f.current(),'1x1');
 f.fire('keydown',{key:'ArrowDown'});
 assert.equal(f.current(),'2x1');
 f.click({shape:'4x1'});
 assert.equal(f.current(),'4x1');
 f.fire('keydown',{key:'ArrowUp'});
 assert.equal(f.current(),'2x1');
});
test('swiping between detailed views preserves an explicitly shortened pin list',()=>{
 const f=fixture('berry','2x2');
 f.click({bw:'pins'});
 assert.equal(f.picker().limit,4);
 f.picker().apply(['4','2']);
 f.swipe(55);
 assert.deepEqual(f.attrs['4x1'],['4','2']);
 f.swipe(55);
 f.swipe(-55);
 f.click({bw:'done'});
 assert.deepEqual(f.saves,[['4x1',['4','2']]]);
});

test('Sort accepts consecutive wheel notches both ways without a pause or reversal',()=>{
 const f=fixture('sort','auto');
 for(const [timeStamp,deltaY,expected] of [[0,100,'2x1'],[68,100,'4x1'],[120,-100,'2x1'],[195,-100,'auto']]){
   f.fire('wheel',{timeStamp,deltaY});
   assert.equal(f.current(),expected);
 }
 assert.deepEqual(f.saves,[]);
});
test('renewed flicks interrupt momentum and sustained scrolling progresses past a single page',()=>{
 const f=fixture();
 let timeStamp=0;
 function scroll(...deltas){
   for(const deltaY of deltas)f.fire('wheel',{timeStamp:timeStamp+=12,deltaY});
 }
 scroll(6,14,26,34,23,16,10,5,2,1);
 assert.equal(f.current(),'2x1');
 scroll(9,18,26,20,7,3,1);
 assert.equal(f.current(),'4x1');
 scroll(14,21,12,8,5,2);
 assert.equal(f.current(),'2x2');
 scroll(...Array(18).fill(-8));
 assert.equal(f.current(),'4x1');
 scroll(...Array(50).fill(-8));
 assert.equal(f.current(),'1x1');
});
test('an interrupted swipe can immediately be followed by repeated swipes on the Sort preview',()=>{
 const f=fixture('sort','auto');
 f.swipe(-45,0,50,'pointercancel');
 f.swipe(-38,0,49);
 f.swipe(-35,0,44);
 assert.equal(f.current(),'4x1');
 f.swipe(38);f.swipe(38);
 assert.equal(f.current(),'auto');
});

test('Level and PR configure inside the same compact preview. Both confirmation layers are respected',()=>{
 for(const [id,size,before,after] of [
   ['levels','auto',['30','50'],['25','50']],
   ['pr','2x1',{min:90,max:100},{min:80,max:95}]
 ]){
   const open=()=>fixture(id,size,{value:before,title:'Edit',open({value,apply}){
     assert.deepEqual(value,before);
     apply(after);
   }});
   const f=open();
   assert.match(f.html,/bw-stage[^]*bw-caption[^]*data-bw="edit"/);
   assert.doesNotMatch(f.html,/bw-description|bw-footer|bw-swipe/);
   assert.deepEqual(f.previews[size],before);
   f.click({bw:'edit'});
   assert.deepEqual(f.previews[size],after);
   assert.equal(f.setting(),undefined);
   f.click({bw:'cancel'});
   assert.equal(f.setting(),undefined);
   const accepted=open();
   accepted.click({bw:'edit'});
   if(id==='pr')accepted.swipe(-48);
   accepted.click({bw:'done'});
   assert.deepEqual(accepted.setting(),after);
   assert.equal(accepted.saves[0][0],id==='pr'?'4x1':'auto');
 }
});

test('PR ignores a small wheel wobble and does not repeat on a noisy momentum tail',()=>{
 const f=fixture('pr','1x1');
 let timeStamp=0;
 const roll=deltas=>deltas.forEach(deltaY=>f.fire('wheel',{deltaY,timeStamp:timeStamp+=14}));
 roll([7,10,9,11]);
 assert.equal(f.current(),'1x1');
 timeStamp+=140;
 roll([21,33,52,63,54,45,39,30,26,30,21,17,16,12,10,11,9,6,7,5,6,3,4,3,2,1,2,1]);
 assert.equal(f.current(),'2x1');
 roll([12,19,27,12,6,1]);
 assert.equal(f.current(),'4x1');
});
