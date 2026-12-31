const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const code = require('node:fs').readFileSync(require.resolve('../page-dock.js'), 'utf8');

// Give the dock a 46px brand row, a 45px navigation row, and a panel
// starting at 265px. With the 10px gap, a 144px scroll still leaves 20px above the panel.
function setup(reduced = false) {
  let nextFrame, settle, origin, strip, closeButton;
  const window = new EventTarget();
  const document = new EventTarget();
  function element() {
    const classes = new Set();
    const node = new EventTarget();
    return Object.assign(node, {
      offsetHeight: 224, style: {setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}},
      classList: {toggle(k,v){if(v)classes.add(k);else classes.delete(k)},remove(...ks){ks.forEach(k=>classes.delete(k))}},
      classes, querySelector(){return null},querySelectorAll(){return []},contains(){return false},
      setAttribute(k,v){this[k]=v},animate(){return {cancel(){}}},focus(){document.activeElement=node}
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
  header.querySelector=s=>s==='.extras'?{prepend:b=>{closeButton=b}}:null;
  header.append=s=>{strip=s};
  document.documentElement=element();
  document.createElement=element;
  document.querySelector=s=>s==='body > header'?header:null;
  const ctx = {
    window,document,tools,state:{page:'box'},lang:'en',scrollY:0,
    icon:k=>'<svg>'+k+'</svg>',matchMedia:()=>({matches:reduced}),
    requestAnimationFrame:f=>{nextFrame=f;return 1},setTimeout:f=>{settle=f;return 1},clearTimeout:()=>{settle=null},
    ResizeObserver:class {observe(){} unobserve(){}},MutationObserver:class {observe(){}}
  };
  vm.runInNewContext(code,ctx);
  nextFrame();
  return {
    header,strip,closeButton,tools,ctx,input,
    scroll(y,gesture='wheel'){
      if(gesture)window.dispatchEvent(new Event(gesture));
      ctx.scrollY=y;window.dispatchEvent(new Event('scroll'));nextFrame()
    },
    settle(){settle?.()},
    open(detail=1){strip.dispatchEvent(Object.assign(new Event('click'),{detail}))},
    switchTo(page){
      ctx.state.page=page;
      window.dispatchEvent(new Event('hashchange'));
      nextFrame();
    }
  };
}

test('wait for the banner, follow scrolling, and settle short swipes',()=>{
  const d=setup();
  assert.equal(d.header.style.top,undefined);
  assert.equal(d.ctx.document.documentElement.style['--pd-nav'],'101px');
  d.scroll(144);
  assert.equal(d.strip.hidden,true);
  assert.equal(d.tools.classes.has('pd-stuck'),false);
  d.scroll(254);
  assert.equal(d.tools.style['--pd-fold'],.5);
  d.settle();
  assert.equal(d.strip.hidden,true);
  d.scroll(600);
  assert.equal(d.tools.inert,true);
  assert.equal(d.strip.inert,false);
  assert.equal(d.strip['aria-controls'],'tools');
  assert.doesNotMatch(d.strip.innerHTML,/<button|<input|data-action=|data-cx=/);
  d.scroll(0);
  assert.equal(d.tools.inert,false);
  assert.equal(d.strip.hidden,true);
});

test('the compact Box strip mirrors filtered banner totals and clears them on other pages',()=>{
  const d=setup();
  const banner={textContent:'43 Pokémon · 18 species'};
  const query=d.ctx.document.querySelector;
  d.ctx.document.querySelector=s=>s==='#lead [data-box-results]'?banner:query(s);
  d.ctx.window.PageDock.refresh();
  d.scroll(650);
  assert.equal(d.strip.hidden,false);
  assert.match(d.strip.innerHTML,/pd-results">43 Pokémon · 18 species<\/span>/);
  banner.textContent='0 Pokémon · 0 species';
  d.ctx.window.PageDock.refresh();
  d.scroll(650);
  assert.match(d.strip.innerHTML,/pd-results">0 Pokémon · 0 species<\/span>/);
  assert.doesNotMatch(d.strip.innerHTML,/43 Pokémon/);
  d.switchTo('teams');
  assert.doesNotMatch(d.strip.innerHTML,/pd-results|0 Pokémon/);
});

test('a tap stays in place, tolerates touch jitter, and folds again on a new swipe',()=>{
  const d=setup();
  d.scroll(640);
  d.open();
  assert.equal(d.ctx.scrollY,640);
  assert.equal(d.closeButton.hidden,false);
  assert.equal(d.closeButton['aria-controls'],'tools');
  assert.equal(d.header.classes.has('pd-pinned'),true);
  assert.doesNotMatch(d.closeButton.innerHTML,/data-action=|Box sync|language/);
  assert.equal(d.tools.inert,false);
  assert.equal(d.strip.hidden,true);
  d.scroll(648);
  assert.equal(d.tools.inert,false);
  d.scroll(704);
  assert.equal(d.tools.inert,true);
  assert.equal(d.closeButton.hidden,true);
});

test('the header arrow collapses the panel without changing page position',()=>{
  const d=setup();
  assert.equal(d.closeButton.hidden,true);
  d.scroll(600);
  d.open();
  assert.equal(d.closeButton.hidden,false);
  d.closeButton.dispatchEvent(Object.assign(new Event('click'),{detail:1}));
  assert.equal(d.ctx.scrollY,600);
  assert.equal(d.closeButton.hidden,true);
  assert.equal(d.strip.hidden,false);
  assert.equal(d.tools.inert,true);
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

test('automatic focus scrolling keeps the panel open until a new touch gesture',()=>{
  const d=setup();
  d.scroll(840);
  d.open();
  d.scroll(817,null);
  assert.equal(d.closeButton.hidden,false);
  assert.equal(d.tools.inert,false);
  d.scroll(792,'touchmove');
  assert.equal(d.closeButton.hidden,true);
  assert.equal(d.tools.inert,true);
});

test('scrollbars can hide the controls without a wheel or touch event',()=>{
  const d=setup();
  d.scroll(840);
  d.open();
  d.scroll(990,null);
  assert.equal(d.closeButton.hidden,true);
  assert.equal(d.tools.inert,true);
});

test('all five pages keep the same disclosure target and reset expanded state on navigation',()=>{
  const d=setup(true);
  d.scroll(600);
  for(const page of ['teams','training','ingredients','dex','box']){
    d.open();
    assert.equal(d.closeButton.hidden,false);
    d.switchTo(page);
    assert.equal(d.closeButton.hidden,true);
    assert.equal(d.strip['aria-controls'],'tools');
    assert.equal(d.tools.inert,true);
  }
  d.scroll(0);
  assert.equal(d.tools.inert,false);
  assert.equal(d.strip.hidden,true);
});
