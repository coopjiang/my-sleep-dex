const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const code = require('node:fs').readFileSync(require.resolve('../page-dock.js'), 'utf8');

// Give the dock a 46px brand row, a 45px navigation row, and a panel
// starting at 265px. With the 10px gap, a 144px scroll still leaves 20px above the panel.
function setup(reduced = false) {
  let nextFrame, origin, strip;
  const measured=[];
  const window = new EventTarget();
  window.BoxFilters={measure:panel=>measured.push(panel)};
  const document = new EventTarget();
  function element() {
    const classes = new Set();
    const node = new EventTarget();
    return Object.assign(node, {
      offsetHeight: 224,offsetWidth: 800, style: {setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}},
      classList: {toggle(k,v){if(v)classes.add(k);else classes.delete(k)},remove(...ks){ks.forEach(k=>classes.delete(k))}},
      classes, querySelector(){return null},querySelectorAll(){return []},contains(){return false},
      append(child){this.child=child;child.parentNode=this},
      setAttribute(k,v){this[k]=v},animate(frames){this.frames=frames;return this.motion={cancel(){},turns:0,reverse(){this.turns++}}},
      focus(){document.activeElement=node}
    });
  }
  const tools=element(), header=element(), input=element();
  tools.id='tools';
  tools.before=el=>{
    origin=el;
    origin.nextElementSibling=tools;
    origin.getBoundingClientRect=()=>({top:265-ctx.scrollY});
  };
  tools.querySelector=s=>s.startsWith('button:not')?input:null;
  header.getBoundingClientRect=()=>({height:91,top:0});
  header.append=s=>{strip=s;strip.offsetWidth=486};
  document.documentElement=element();
  document.createElement=element;
  document.querySelector=s=>s==='body > header'?header:null;
  const ctx = {
    window,document,tools,state:{page:'box'},lang:'en',scrollY:0,
    icon:k=>'<svg>'+k+'</svg>',matchMedia:()=>({matches:reduced}),
    requestAnimationFrame:f=>{nextFrame=f;return 1},setTimeout(){},clearTimeout(){},
    ResizeObserver:class {observe(){} unobserve(){}},MutationObserver:class {observe(){}}
  };
  vm.runInNewContext(code,ctx);
  nextFrame();
  return {
    header,origin,strip,get closeButton(){return tools.child},tools,ctx,input,measured,
    scroll(y,gesture='wheel'){
      if(gesture)window.dispatchEvent(new Event(gesture));
      ctx.scrollY=y;window.dispatchEvent(new Event('scroll'));nextFrame()
    },
    open(detail=1){strip.dispatchEvent(Object.assign(new Event('click'),{detail}))},
    switchTo(page){
      ctx.state.page=page;
      window.dispatchEvent(new Event('hashchange'));
      nextFrame();
    }
  };
}

test('the fixed header reserves both rows during overscroll and after a layout change',()=>{
  const d=setup(),root=d.ctx.document.documentElement;
  d.scroll(450);
  d.scroll(-65);
  assert.equal(d.header.classes.has('pd-fixed'),true);
  assert.equal(d.header.classes.has('pd-pinned'),false);
  assert.equal(root.style['--pd-header'],'91px');
  assert.equal(d.strip.inert,true);
  assert.equal(d.tools.inert,false);
  d.header.getBoundingClientRect=()=>({height:79.5,top:0});
  d.ctx.window.PageDock.refresh();
  d.scroll(0);
  assert.equal(root.style['--pd-header'],'79.5px');
  assert.equal(root.style['--pd-nav'],'89.5px');
});

test('the sticky panel stays usable at every scroll offset, including a stopped partial swipe',()=>{
  const d=setup();
  assert.equal(d.header.style.top,undefined);
  assert.equal(d.ctx.document.documentElement.style['--pd-nav'],'101px');
  d.scroll(144);
  assert.equal(d.strip.inert,true);
  assert.equal(d.tools.classes.has('pd-stuck'),false);
  for(const y of [214.5,254,296,325]){
    d.scroll(y);
    assert.equal(d.tools.classes.has('pd-folding'),false);
    assert.equal(d.tools.inert,false);
    assert.equal(d.strip.inert,true);
  }
  d.scroll(345);
  assert.equal(d.tools.inert,true);
  assert.equal(d.strip.inert,false);
  assert.doesNotMatch(d.strip.innerHTML,/shell/);
  d.scroll(343);
  assert.equal(d.tools.inert,true,'fractional jitter near the threshold does not reopen controls');
  assert.equal(d.strip['aria-controls'],'tools');
  assert.doesNotMatch(d.strip.innerHTML,/<button|<input|data-action=|data-cx=/);
  d.scroll(0);
  assert.equal(d.tools.inert,false);
  assert.equal(d.strip.inert,true);
});

test('the compact Box strip mirrors filtered banner totals and clears them on other pages',()=>{
  const d=setup();
  const banner={textContent:'43 Pokémon · 18 species'};
  const query=d.ctx.document.querySelector;
  d.ctx.document.querySelector=s=>s==='#lead [data-box-results]'?banner:query(s);
  d.ctx.window.PageDock.refresh();
  d.scroll(650);
  assert.equal(d.strip.inert,false);
  assert.match(d.strip.innerHTML,/pd-results">43 Pokémon · 18 species<\/span>/);
  banner.textContent='0 Pokémon · 0 species';
  d.ctx.window.PageDock.refresh();
  d.scroll(650);
  assert.match(d.strip.innerHTML,/pd-results">0 Pokémon · 0 species<\/span>/);
  assert.doesNotMatch(d.strip.innerHTML,/43 Pokémon/);
  d.switchTo('teams');
  assert.doesNotMatch(d.strip.innerHTML,/pd-results|0 Pokémon/);
});

test('a manual expansion stays in place while scrolling in both directions',()=>{
  const d=setup();
  d.scroll(640);
  d.open();
  assert.equal(d.ctx.scrollY,640);
  assert.equal(d.closeButton.hidden,false);
  assert.equal(d.closeButton['aria-controls'],'tools');
  assert.equal(d.header.classes.has('pd-pinned'),true);
  assert.doesNotMatch(d.closeButton.innerHTML,/data-action=|Box sync|language/);
  assert.equal(d.tools.inert,false);
  assert.equal(d.strip.inert,true);
  d.scroll(648);
  assert.equal(d.tools.inert,false);
  for(const y of [704,410,294,400,1025,165]){
    d.scroll(y);
    assert.equal(d.tools.inert,false);
    assert.equal(d.closeButton.hidden,false);
  }
  d.scroll(164);
  assert.equal(d.tools.inert,false);
  assert.equal(d.closeButton.hidden,true);
  assert.equal(d.tools.classes.has('pd-stuck'),false);
  d.scroll(610);
  assert.equal(d.tools.inert,true,'a fresh visit to the list can compact again');
});

test('the panel-owned disclosure collapses without changing page position or scaling its background',()=>{
  const d=setup();
  assert.equal(d.closeButton.parentNode,d.tools);
  assert.equal(d.closeButton.hidden,true);
  d.scroll(600);
  d.tools.motion.onfinish();
  d.open();
  assert.equal(d.closeButton.hidden,false);
  const reveal=d.tools.frames;
  d.tools.motion.onfinish();
  assert.match(reveal[0].clipPath,/157px 180px round 22px/);
  assert.equal(reveal.length,2);
  for(const frame of reveal){
    assert.equal(frame.visibility,'visible');
    assert.match(frame.clipPath,/^inset/);
    assert.equal(frame.transform,undefined);
    assert.equal(frame.opacity,undefined);
  }
  d.closeButton.dispatchEvent(Object.assign(new Event('click'),{detail:1}));
  assert.equal(d.ctx.scrollY,600);
  assert.equal(d.closeButton.hidden,true);
  assert.equal(d.strip.inert,false);
  assert.equal(d.tools.inert,true);
  assert.deepEqual([...d.tools.frames],[...reveal].reverse());
});

test('toolbar replacement restores the collapse tab, hidden during widget editing',()=>{
  const d=setup();
  d.scroll(600);
  d.open();
  const handle=d.closeButton;
  handle.parentNode=null;
  d.tools.child=null;
  d.tools.querySelector=s=>s==='.bq-bar.is-editing'?{}:null;
  d.ctx.window.PageDock.refresh();
  d.scroll(600);
  assert.equal(handle.hidden,true);
  d.tools.querySelector=()=>null;
  d.ctx.window.PageDock.refresh();
  d.scroll(600);
  assert.equal(d.closeButton,handle);
  assert.equal(handle.hidden,false);
});

test('the collapsed row describes submitted search only',()=>{
  const d=setup();
  d.ctx.state.q='Mew';
  d.tools.querySelector=s=>s==='#query'?{value:'unfinished'}:null;
  d.ctx.window.PageDock.refresh();
  d.scroll(600);
  assert.match(d.strip.innerHTML,/>Mew</);
  assert.doesNotMatch(d.strip.innerHTML,/unfinished/);
});

test('keyboard disclosure and Escape restore focus without moving the list',()=>{
  const d=setup(true);
  d.scroll(600);
  d.open(0);
  assert.equal(d.ctx.document.activeElement,d.input);
  d.ctx.document.closest=()=>null;
  d.ctx.document.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}));
  assert.equal(d.ctx.document.activeElement,d.strip);
  assert.equal(d.ctx.scrollY,600);
  assert.equal(d.tools.inert,true);
});

test('focus scrolling and subsequent touch gestures keep the panel open',()=>{
  const d=setup();
  d.scroll(840);
  d.open();
  d.scroll(817,null);
  assert.equal(d.closeButton.hidden,false);
  assert.equal(d.tools.inert,false);
  d.scroll(792,'touchmove');
  assert.equal(d.closeButton.hidden,false);
  assert.equal(d.tools.inert,false);
});

test('automatic scrolling to a toolbar control cannot fold the panel over a pending tap',()=>{
  const d=setup();
  d.scroll(818);
  d.open();
  for(const y of [400,214.5]){
    d.scroll(y,null);
    assert.equal(d.closeButton.hidden,false);
    assert.equal(d.strip.inert,true);
    assert.equal(d.tools.inert,false);
    assert.equal(d.tools.classes.has('pd-folding'),false);
  }
  d.scroll(390,'touchmove');
  assert.equal(d.strip.inert,true);
});

test('the moving clip shields cards until its own transition finishes',()=>{
  const d=setup();
  d.scroll(840);
  const fold=d.tools.motion;
  d.open();
  assert.equal(d.tools.motion,fold,'reverse the current animation in place');
  assert.equal(fold.turns,1);
  assert.equal(d.origin.style['--pd-guard'],'224px');
  assert.equal(d.origin.style['--pd-width'],'800px');
  d.tools.motion.onfinish();
  assert.equal(d.origin.style['--pd-guard'],undefined);
  const reduced=setup(true);
  reduced.scroll(840);
  reduced.open();
  assert.equal(reduced.origin.style['--pd-guard'],undefined);
});

test('scrollbar dragging also preserves manual expansion',()=>{
  const d=setup();
  d.scroll(840);
  d.open();
  const down=new Event('pointerdown');
  Object.defineProperty(down,'target',{value:d.ctx.document.documentElement});
  d.ctx.window.dispatchEvent(down);
  d.scroll(990,null);
  assert.equal(d.closeButton.hidden,false);
  assert.equal(d.tools.inert,false);
});

test('closing part way back stays closed until a meaningful return toward the banner',()=>{
  const d=setup();
  d.scroll(630);
  d.open();
  d.scroll(232);
  d.closeButton.dispatchEvent(Object.assign(new Event('click'),{detail:1}));
  for(const y of [232,230,240,231,226]){
    d.scroll(y);
    assert.equal(d.tools.inert,true);
    assert.equal(d.strip.inert,false);
  }
  d.scroll(210);
  assert.equal(d.tools.inert,false);
  d.scroll(0);
  assert.equal(d.origin.style['--pd-guard'],undefined);
  assert.equal(d.origin.style['--pd-width'],undefined);
});

test('rapid reversal over the fold threshold does not restart the reveal',()=>{
  const d=setup();
  d.scroll(380);
  const motion=d.tools.motion;
  for(const y of [310,375,300,371])d.scroll(y);
  assert.equal(d.tools.motion,motion);
  assert.equal(motion.turns,4);
  assert.equal(d.tools.inert,true);
  d.scroll(0);
  assert.equal(d.tools.inert,false);
  assert.equal(d.strip.inert,true);
});

test('all five pages keep the same disclosure target and reset expanded state on navigation',()=>{
  const d=setup(true);
  d.scroll(600);
  for(const page of ['teams','training','ingredients','dex','box']){
    d.open();
    assert.equal(d.closeButton.hidden,false);
    const before=d.measured.length;
    d.switchTo(page);
    assert.equal(d.measured.length,before+1);
    assert.equal(d.measured.at(-1),d.tools);
    assert.equal(d.closeButton.hidden,true);
    assert.equal(d.strip['aria-controls'],'tools');
    assert.equal(d.tools.inert,true);
  }
  d.scroll(0);
  assert.equal(d.tools.inert,false);
  assert.equal(d.strip.inert,true);
});
