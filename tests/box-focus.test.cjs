const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../box-focus.js'),'utf8');

function events(){
 const listeners=new Map();
 return {
   addEventListener:(key,fn)=>listeners.set(key,fn),
   removeEventListener:(key,fn)=>{if(listeners.get(key)===fn)listeners.delete(key)},
   emit(key,options={}){
     const event={target:this,isPrimary:true,button:0,preventDefault(){this.prevented=true},
       stopPropagation(){},stopImmediatePropagation(){},...options};
     listeners.get(key)?.(event);
     return event;
   },
   listeners
 };
}
function fixture(reduced=false,onReturn){
 const calls=[],moves=[],classes=new Set(),style={};
 const viewport=Object.assign(events(),{offsetTop:0,height:700,scale:1});
 const window=Object.assign(events(),{visualViewport:viewport,innerWidth:400,innerHeight:700});
 const anchor={isConnected:true,tabIndex:0,focus(){this.focused=true},contains:()=>false,
   classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},
   getBoundingClientRect:()=>({left:20,top:180,width:160,height:44})};
 const card={left:40,top:295,width:320,height:110,right:360,bottom:405};
 const dialog=Object.assign(events(),{
   showModal(){this.open=true},close(){this.open=false;this.emit('close')},remove(){this.removed=true},
   setAttribute(k,v){this[k]=v},querySelector:()=>null,getBoundingClientRect:()=>card,
   style:{setProperty(k,v){style[k]=v}},
   animate(frames,options){
     const move={frames,options,cancel(){this.canceled=true;this.oncancel?.()}};
     moves.push(move);return move;
   }
 });
 const document={createElement:()=>dialog,documentElement:{clientWidth:400},body:{append(){}}};
 const current={transform:'none',opacity:'1'};
 vm.runInNewContext(source,{window,document,matchMedia:()=>({matches:reduced}),getComputedStyle:()=>current});
 const {close}=window.BoxFocus.open({anchor,html:'<h2>Levels</h2>',className:'levels',label:'Levels',onReturn,
   onClose:save=>calls.push(save)});
 return {anchor,dialog,close,classes,calls,moves,viewport,style,current,card,window};
}

test('focus editor expands from the exact control and can reverse from mid-animation once',()=>{
 const {anchor,dialog,close,classes,moves,calls,current,card}=fixture();
 assert.equal(dialog.className,'box-focus levels');
 assert.equal(dialog['aria-label'],'Levels');
 assert.ok(dialog.open&&classes.has('box-focus-origin'));
 assert.equal(moves[0].frames[0].transform,'translate(-100px,-148px) scale(0.5,0.4)');
 current.transform='matrix(0.9, 0, 0, 0.8, -14, -23)';
 card.height=220;card.top=240;
 close(true);
 close(false);
 assert.equal(moves.length,2);
 assert.ok(moves[0].canceled);
 assert.equal(moves[1].frames[0].transform,current.transform);
 assert.equal(moves[1].frames[1].transform,'translate(-100px,-148px) scale(0.5,0.2)');
 assert.deepEqual(calls,[]);
 moves[1].onfinish();
 assert.deepEqual(calls,[true]);
 assert.ok(anchor.focused&&dialog.removed&&!dialog.open);
 assert.equal(classes.size,0);
});

test('backdrop dismissal requires a full outside tap, not a long-press release or slider drag',()=>{
 const {dialog,calls,moves}=fixture(true);
 const outside={clientX:10,clientY:10},inside={clientX:180,clientY:325};
 dialog.emit('click',outside);
 dialog.emit('pointerdown',inside);
 dialog.emit('click',outside);
 dialog.emit('pointerdown',outside);
 dialog.emit('pointercancel');
 dialog.emit('click',outside);
 assert.ok(dialog.open);
 dialog.emit('pointerdown',outside);
 dialog.emit('click',outside);
 assert.deepEqual(moves,[]);
 assert.deepEqual(calls,[false]);
});

test('keyboard resize keeps the card in view and cancel paths release listeners',()=>{
 for(const path of ['keydown','cancel','hashchange']){
   const {dialog,style,viewport,window,calls}=fixture(true);
   Object.assign(viewport,{offsetTop:35,height:355});
   viewport.emit('resize');
   assert.deepEqual(style,{'--focus-top':'35px','--focus-height':'355px','--focus-bottom':'310px'});
   dialog.emit('keydown',{key:'Escape',isComposing:true});
   assert.ok(dialog.open);
   if(path==='hashchange')window.emit(path);
   else assert.ok(dialog.emit(path,{key:'Escape'}).prevented);
   assert.deepEqual(calls,[false]);
   assert.equal(viewport.listeners.size+window.listeners.size,0);
 }
});

test('custom return skips dialog shrink, follows the replacement control and restores focus once',()=>{
 for(const reduced of [false,true]){
   const presented=[],motion={},classes=new Set();
   const target={isConnected:true,contains:()=>false,tabIndex:0,
     classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},
     focus(){this.focused=true}};
   const f=fixture(reduced,(save,animate)=>{
     presented.push([save,animate]);
     return {target,motion:animate?motion:null};
   });
   f.close(true);
   f.close(false);
   assert.deepEqual(presented,[[true,!reduced]]);
   assert.equal(f.moves.length,reduced?0:1);
   assert.equal(f.classes.size,0);
   if(!reduced){
     assert.ok(f.moves[0].canceled&&f.dialog.open&&classes.has('box-focus-origin'));
     motion.onfinish();
     motion.oncancel();
   }
   assert.equal(classes.size,0);
   assert.ok(target.focused&&!f.anchor.focused&&!f.dialog.open);
   assert.deepEqual(f.calls,[true]);
 }
});
