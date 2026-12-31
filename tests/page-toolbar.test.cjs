const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const code=require('node:fs').readFileSync(require.resolve('../page-toolbar.js'),'utf8');

function fixture(){
 const handlers={},events={},tools={querySelector:()=>null,replaceChildren(node){this.child=node},
   addEventListener(k,fn){events[k]=fn}};
 const c={document:{addEventListener(k,fn){handlers[k]=fn}},tools,lang:'en',icon:String,
   state:{q:'Pika'},renders:0,render(){c.renders++}};
 c.window=c;
 vm.runInNewContext(code,c);
 c.PageToolbar.bindSearch(tools,()=>c.render());
 return {c,bar:c.PageToolbar,handlers,tools,events};
}
test('computed controls attach to the same shell and disappear on an empty result',()=>{
 const {bar,tools}=fixture();
 for(const type of ['iv-controls','lt-toolbar']){
   const classes=new Set([type]),node={classList:classes};
   bar.collect({querySelector:s=>s==='[data-toolbar-rows]'?node:null});
   assert.equal(tools.child,node);
   assert.ok(classes.has('cx-top'));
   tools.querySelector=s=>s==='[data-toolbar-rows]'?node:null;
   tools.innerHTML='previous';
   bar.collect({querySelector:()=>null});
   assert.equal(tools.innerHTML,'');
 }
});
test('ranking updates preserve the search row, replacing only the previous filters',()=>{
 const {bar,tools}=fixture();
 bar.mount(bar.lookup('Search Pokémon',bar.favorite('dex-favorites',false,'Saved')));
 const original=tools.innerHTML;
 assert.match(original,/cx-top.*cx-lookup.*id="query".*cx-search-cancel.*cx-favorite/);
 let removed=0;
 const previous={remove(){removed++}},stack={querySelector:()=>previous,append(item){this.extra=item}};
 tools.querySelector=s=>s==='.cx-top'?stack:null;
 const updated={};
 bar.collect({querySelector:s=>s==='[data-toolbar-extra]'?updated:null});
 assert.equal(stack.extra,updated);
 assert.equal(removed,1);
 assert.equal(tools.innerHTML,original);
});
test('the Box can mount a standalone search field without a second toolbar row',()=>{
 const {bar,tools,c}=fixture();
 for(const lang of ['en','zh']){
   c.lang=lang;
   const field=bar.searchField('Name or Dex #','Search by name or number');
   assert.match(field,/^<div class="cx-box-search"><label class="cx-search">/);
   assert.equal((field.match(/id="query"/g)||[]).length,1);
   assert.match(field,/enterkeyhint="search"/);
   assert.match(field,/placeholder="Name or Dex #" aria-label="Search by name or number"/);
   assert.ok(field.includes(lang==='zh'?'>取消</button>':'>Cancel</button>'));
   assert.doesNotMatch(field,/cx-lookup/);
   bar.mount('',field);
   assert.equal(tools.innerHTML,field);
   assert.ok(bar.lookup('Name or Dex #','<button>Sort</button>','Search by name or number').includes(field));
 }
 bar.mount('');
 assert.equal(tools.innerHTML,'');
 assert.doesNotMatch(bar.lookup('Search families'),/cx-box-search|cx-search-cancel/);
});
test('an active search follows its own phone row in either pane after reflow',()=>{
 const {bar,tools,c,handlers,events}=fixture();
 const grid={clientWidth:402,paddingLeft:'9px',paddingRight:'9px'},tile={offsetLeft:204};
 const css={},classes=new Set(),observed=new Set();
 let measure;
 c.getComputedStyle=node=>node;
 c.ResizeObserver=class {
   constructor(fn){measure=fn}
   observe(node){observed.add(node)}
   disconnect(){observed.clear()}
 };
 const input={id:'query',value:'Pika',closest:()=>group,blur(){this.blurred=true}};
 const group={
   closest:s=>s==='.bq-controls'?grid:tile,
   classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},
   style:{setProperty(k,v){css[k]=v}},
   querySelector:s=>s==='input'?input:s==='.cx-search'?{contains:el=>el===input}:{offsetWidth:56}
 };
 tools.querySelector=()=>group;
 events.focusin({target:input});
 assert.ok(classes.has('is-searching'));
 assert.deepEqual(observed,new Set([grid,tile]));
 assert.deepEqual(css,{'--bq-search-left':'195px','--bq-search-width':'384px'});
 tile.offsetLeft=9;grid.clientWidth=362;
 measure();
 assert.deepEqual(css,{'--bq-search-left':'0px','--bq-search-width':'344px'});
 grid.clientWidth=798;grid.dataset={split:'384'};tile.offsetLeft=405;
 measure();
 assert.deepEqual(css,{'--bq-search-left':'0px','--bq-search-width':'384px'});
 // A customized Search at the far right expands only to the start of its pane.
 tile.offsetLeft=744;measure();
 assert.deepEqual(css,{'--bq-search-left':'339px','--bq-search-width':'384px'});
 tile.offsetLeft=204;measure();
 assert.deepEqual(css,{'--bq-search-left':'195px','--bq-search-width':'384px'});
 delete grid.dataset.split;
 grid.clientWidth=402;measure();
 assert.deepEqual(css,{'--bq-search-left':'195px','--bq-search-width':'384px'});
 assert.equal(input.value,'Pika');
 handlers.click({target:{}});
 assert.ok(!classes.size&&input.blurred);
 assert.equal(observed.size,0);
 assert.equal(c.state.q,'Pika');
 assert.equal(c.renders,0);
 events.focusin({target:input});
 assert.equal(observed.size,2);
 bar.mount('');
 assert.equal(observed.size,0);
});
test('outside taps preserve the last submission, explicit Cancel and Escape clear it',()=>{
 for(const page of ['box','ingredients','dex']){
   const {c,handlers,events,tools}=fixture();
   c.state.page=page;
   const classes=new Set(),cancel={offsetWidth:56};
   const group={classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},
     querySelector:s=>s==='input'?input:s==='.cx-search'?{contains:el=>el===input}:cancel};
   const input={id:'query',value:'Pika',blur(){this.blurred=true},closest:()=>group};
   tools.querySelector=()=>group;
   events.focusin({target:input});
   handlers.click({target:input});
   events.keydown({key:'Escape',isComposing:true,target:input});
   assert.ok(classes.has('is-searching'));
   input.value='unsubmitted';
   handlers.click({target:{}});
   assert.equal(input.value,'Pika');
   assert.equal(c.state.q,'Pika');
   assert.equal(c.renders,0);
   events.focusin({target:input});
   if(page==='dex')events.keydown({key:'Escape',target:input,preventDefault(){}});
   else handlers.click({target:cancel});
   assert.ok(!classes.size&&input.blurred);
   assert.equal(c.state.q,'');
   assert.equal(c.renders,1);
   cancel.offsetWidth=0;
   c.state.q=input.value='Eevee';
   events.focusin({target:input});
   handlers.click({target:{}});
   assert.equal(c.state.q,'Eevee');
   assert.equal(c.renders,1);
 }
});
test('an opening click retargeted to the Search wrapper keeps focus until an explicit Cancel',()=>{
 const {events,handlers,c}=fixture();
 const label={contains:()=>false},cancel={};
 const group={classList:{add(){},remove(){}},closest:()=>null,
   querySelector:s=>s==='.cx-search'?label:cancel};
 let blurs=0;
 const input={id:'query',closest:()=>group,value:'Pika',blur(){blurs++}};
 events.focusin({target:input});
 handlers.click({target:group});
 assert.equal(blurs,0);
 assert.equal(c.state.q,'Pika');
 handlers.click({target:cancel});
 assert.equal(blurs,1);
 assert.equal(c.state.q,'');
});

test('a tap on the search label focuses the real field synchronously, except during widget edits',()=>{
 const {c,events}=fixture();
 let taps=0,locked=false;
 const input={id:'query',focus(){taps++;c.document.activeElement=this},closest:()=>null};
 const label={querySelector:()=>input,closest:()=>locked?{}:null};
 const target={closest:()=>label};
 const tap=()=>events.click({target,preventDefault(){}});
 locked=true;tap();
 assert.equal(taps,0);
 locked=false;tap();tap();
 assert.equal(taps,1);
 assert.equal(c.document.activeElement,input);
});
test('typing, IME and repeated Enter do not rebuild results; native clear resets once',()=>{
 const {c,events,handlers}=fixture();
 const input={id:'query',value:'',closest:()=>null,blur(){this.blurred=true}};
 const press=extra=>events.keydown({key:'Enter',target:input,preventDefault(){},...extra});
 events.focusin({target:input});
 for(const char of 'Mew'){
   input.value+=char;
   events.input?.({target:input,inputType:'insertText'});
 }
 press({isComposing:true});press({keyCode:229});press({defaultPrevented:true});
 assert.equal(c.renders,0);
 assert.equal(input.blurred,undefined);
 press();
 assert.equal(c.state.q,'Mew');
 assert.equal(input.blurred,true);
 handlers.click({target:{}});
 press();
 events.search({target:input});
 assert.equal(c.renders,1);
 assert.equal(c.state.q,'Mew');
 input.value='';
 events.search({target:input});
 assert.equal(c.renders,2);
 assert.equal(c.state.q,'');
});
