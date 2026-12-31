const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const code=require('node:fs').readFileSync(require.resolve('../page-toolbar.js'),'utf8');

function fixture(){
 const handlers={},tools={querySelector:()=>null,replaceChildren(node){this.child=node}};
 const c={document:{addEventListener(k,fn){handlers[k]=fn}},tools,lang:'en',icon:String,
   state:{q:'Pika'},renders:0,render(){c.renders++}};
 c.window=c;
 vm.runInNewContext(code,c);
 return {c,bar:c.PageToolbar,handlers,tools};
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
test('a moved search field spans the whole grid on focus and after reflow until canceled or replaced',()=>{
 const {bar,tools,c,handlers}=fixture();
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
 handlers.focusin({target:input});
 assert.ok(classes.has('is-searching'));
 assert.deepEqual(observed,new Set([grid,tile]));
 assert.deepEqual(css,{'--bq-search-left':'195px','--bq-search-width':'384px'});
 tile.offsetLeft=9;grid.clientWidth=362;
 measure();
 assert.deepEqual(css,{'--bq-search-left':'0px','--bq-search-width':'344px'});
 assert.equal(input.value,'Pika');
 handlers.click({target:{}});
 assert.ok(!classes.size&&input.blurred);
 assert.equal(observed.size,0);
 assert.equal(c.state.q,'');
 handlers.focusin({target:input});
 assert.equal(observed.size,2);
 bar.mount('');
 assert.equal(observed.size,0);
});
test('the same compact search cancels on outside tap or Escape and respects IME and wide layouts',()=>{
 for(const page of ['box','ingredients','dex']){
   const {c,handlers,tools}=fixture();
   c.state.page=page;
   const classes=new Set(),cancel={offsetWidth:56};
   const group={classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},
     querySelector:s=>s==='input'?input:s==='.cx-search'?{contains:el=>el===input}:cancel};
   const input={id:'query',value:'Pika',blur(){this.blurred=true},closest:()=>group};
   tools.querySelector=()=>group;
   handlers.focusin({target:input});
   handlers.click({target:input});
   handlers.keydown({key:'Escape',isComposing:true,target:input});
   assert.ok(classes.has('is-searching'));
   if(page==='dex')handlers.keydown({key:'Escape',target:input,preventDefault(){}});
   else handlers.click({target:cancel});
   assert.ok(!classes.size&&input.blurred);
   assert.equal(c.state.q,'');
   assert.equal(c.renders,1);
   cancel.offsetWidth=0;
   c.state.q=input.value='Eevee';
   handlers.focusin({target:input});
   handlers.click({target:{}});
   assert.equal(c.state.q,'Eevee');
   assert.equal(c.renders,1);
 }
});
