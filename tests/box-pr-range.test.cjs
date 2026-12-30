const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../box-pr-range.js'),'utf8');

function fixture(range,lang='en'){
 const applied=[],nodes=new Map();
 let settings;
 function element(dataset={}){
   const handlers={};
   return {dataset,style:{setProperty(){}},focus(){},select(){},setPointerCapture(){},
     addEventListener(type,fn){handlers[type]=fn},
     emit(type,event){handlers[type]({preventDefault(){},...event})},
     get valueAsNumber(){return this.value===''?NaN:Number(this.value)},
     removeAttribute(k){delete this[k]},setAttribute(k,v){this[k]=v}};
 }
 const presets=[80,90,95,98].map(n=>element({preset:String(n)}));
 const query=s=>{
   if(!nodes.has(s))nodes.set(s,element());
   return nodes.get(s);
 };
 const dialog={...element(),querySelector:query,querySelectorAll:()=>presets};
 const BoxFocus={open(options){
   settings=options;
   return {dialog,close:ok=>options.onClose(ok)};
 }};
 const c=vm.createContext({window:{BoxFocus},lang});
 vm.runInContext(source,c);
 const anchor={};
 c.window.BoxPrRange.open({anchor,range,apply:value=>applied.push({...value})});
 assert.equal(settings.anchor,anchor);
 const click=dataset=>dialog.emit('click',{target:{closest:()=>({dataset})}});
 const enter=(k,value,kind='number')=>{
   const el=query('[data-'+kind+'='+k+']');
   el.value=value;
   el.emit('input');
 };
 const slider=query('.bpr-slider');
 query('.bpr-track').getBoundingClientRect=()=>({width:200});
 for(const k of ['min','max']){
   query('[data-thumb='+k+']').getBoundingClientRect=()=>({
     left:2*query('[data-limit='+k+']').value+(k==='min'?0:30)-13,width:26
   });
 }
 return {applied,html:settings.html,click,enter,slider,output:query('output'),done:query('[data-action=done]'),presets};
}

test('PR editing stages presets and exact numbers, saving only on Done',()=>{
 const range={min:42,max:66};
 const s=fixture(range);
 assert.equal(s.output.textContent,'PR 42 – 66');
 s.click({preset:'98'});
 assert.equal(s.output.textContent,'PR ≥ 98');
 assert.equal(s.presets.at(-1)['aria-pressed'],'true');
 s.enter('max',99);
 assert.equal(s.presets.at(-1)['aria-pressed'],'false');
 assert.deepEqual(range,{min:42,max:66});
 s.click({action:'cancel'});
 assert.deepEqual(s.applied,[]);
 const next=fixture();
 assert.equal(next.output.textContent,'PR ≥ 90');
 next.enter('min',85);
 next.enter('max',97);
 next.click({action:'done'});
 assert.deepEqual(next.applied,[{min:85,max:97}]);
});

test('PR fields block inverted, missing, fractional and out-of-range inputs',()=>{
 const s=fixture({min:0,max:100},'zh');
 assert.match(s.html,/PR 区间/);
 assert.equal(s.output.textContent,'全部有评分');
 s.enter('min',80);
 for(const n of [79,'',90.25,101,-1]){
   s.enter('max',n);
   assert.ok(s.done.disabled);
   s.click({action:'done'});
 }
 assert.deepEqual(s.applied,[]);
 s.enter('max',80);
 assert.equal(s.done.disabled,false);
 assert.equal(s.output.textContent,'PR 80');
 s.click({action:'done'});
 assert.deepEqual(s.applied,[{min:80,max:80}]);
});

test('native slider input clamps to its sibling and equal thumbs remain individually draggable',()=>{
 const s=fixture({min:90,max:94});
 s.enter('min',96,'limit');
 assert.equal(s.output.textContent,'PR 94');
 s.enter('max',88,'limit');
 assert.equal(s.output.textContent,'PR 94');
 const drag=(from,to)=>{
   s.slider.emit('pointerdown',{pointerId:1,isPrimary:true,button:0,clientX:from});
   s.slider.emit('pointermove',{pointerId:1,clientX:to});
   s.slider.emit('lostpointercapture',{pointerId:1});
 };
 drag(218,230);
 assert.equal(s.output.textContent,'PR ≥ 94');
 drag(188,200);
 assert.equal(s.output.textContent,'PR 100');
 drag(200,190);
 assert.equal(s.output.textContent,'PR ≥ 95');
 s.click({action:'done'});
 assert.deepEqual(s.applied,[{min:95,max:100}]);
});
