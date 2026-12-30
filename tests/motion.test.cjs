const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const motion = fs.readFileSync(require.resolve('../motion.js'), 'utf8');

// Exercise the same touch path in reduced motion, with no animation timers.
function gesture({scroll = 0, header, input, edge, top = '20px', bottom = '0px'} = {}) {
  const listeners = {};
  const document = { addEventListener(type, fn) { listeners[type] = fn; } };
  const sheet = {
    open: true, requests: 0,
    style: { removeProperty(key) { delete this[key]; } },
    getBoundingClientRect() { return {top: 92, bottom: 800, height: 708}; },
    addEventListener(type, fn) { this[type] = fn; },
    removeEventListener(type) { delete this[type]; },
    requestClose() { this.requests++; } // Simulate a guarded dialog veto.
  };
  const target = {
    parentElement: sheet, scrollTop: scroll,
    closest(selector) {
      if (selector === 'dialog[open]') return sheet;
      if (selector.includes('.bf-head')) return header;
      return input;
    }
  };
  vm.runInNewContext(motion, {
    document, window: {}, innerWidth: 390, matchMedia: () => ({ matches: true }),
    getComputedStyle: () => ({borderTopLeftRadius: top, borderBottomLeftRadius: bottom})
  });
  const start = edge ? 12 : 180;
  listeners.touchstart({target, touches: [{clientX: start, clientY: 180}], timeStamp: 0});
  return {
    sheet,
    move(y, x = 0) {
      let blocked = false;
      sheet.touchmove?.({ touches: [{clientX: start + x, clientY: 180 + y}],
        cancelable: true, preventDefault() { blocked = true; } });
      return blocked;
    },
    finish(time = 400, cancelled = false) {
      listeners[cancelled ? 'touchcancel' : 'touchend']({touches: [], timeStamp: time});
      assert.equal(sheet.touchmove, undefined);
      assert.equal(sheet.style.transform, undefined);
      return sheet.requests;
    }
  };
}

test('a pull at the top or on a header asks the dialog to cancel, respecting its veto', () => {
  for (const options of [{}, {header: true, scroll: 50}]) {
    const drag = gesture(options);
    assert.equal(drag.move(140), true);
    assert.match(drag.sheet.style.transform, /140px/);
    assert.equal(drag.finish(), 1);
    assert.equal(drag.sheet.open, true);
  }
});

test('scrolling, edge navigation, inputs and non-sheet dialogs keep native touch behavior', () => {
  for (const options of [{scroll: 22}, {input: true}, {edge: true}, {top: '0px'}, {bottom: '24px'}]) {
    const drag = gesture(options);
    assert.equal(drag.move(166), false);
    assert.equal(drag.finish(), 0);
  }
  for (const [y, x] of [[-140, 0], [80, 125]]) {
    const drag = gesture();
    assert.equal(drag.move(y, x), false);
    assert.equal(drag.finish(), 0);
  }
});

test('quick flicks dismiss, while short, reversed and interrupted pulls reset', () => {
  const quick = gesture(), short = gesture(), reverse = gesture(), cancelled = gesture();
  quick.move(54);
  assert.equal(quick.finish(60), 1);
  short.move(54);
  assert.equal(short.finish(), 0);
  reverse.move(140);
  reverse.move(-5);
  assert.equal(reverse.finish(), 0);
  cancelled.move(200);
  assert.equal(cancelled.finish(200, true), 0);
});

function pointer({header = '.bf-head', control, y = 137, bottom = '0px', pointerType = 'mouse', button = 0} = {}) {
  const handlers = {}, captured = new Set();
  const document = { addEventListener(type, fn) { handlers[type] = fn; } };
  const handle = {
    setPointerCapture(id) { captured.add(id); },
    hasPointerCapture(id) { return captured.has(id); },
    releasePointerCapture(id) { captured.delete(id); }
  };
  const sheet = {
    ...handle, open: true, requests: 0, scrollTop: 55,
    getBoundingClientRect() { return {left: 0, right: 390, top: 90, bottom: 800, height: 710}; },
    style: { removeProperty(name) { delete this[name]; } },
    requestClose() { this.requests++; } // The nested editor can intercept cancel.
  };
  const target = {
    ...handle, parentElement: sheet,
    closest(selector) {
      if (selector === 'dialog[open]') return sheet;
      if (control && selector.split(',').includes(control)) return this;
      if (header && selector.split(',').includes(header)) return handle;
      return null;
    }
  };
  vm.runInNewContext(motion, {
    document, window: {}, innerWidth: 390, matchMedia: () => ({matches: true}),
    getComputedStyle: () => ({borderTopLeftRadius: '24px', borderBottomLeftRadius: bottom})
  });
  const send = (type, dy = 0, patch) => handlers[type]({
    button, pointerType, isPrimary: true, pointerId: 13,
    target: type === 'lostpointercapture' ? handle : target, clientX: 190, clientY: y + dy,
    cancelable: true, preventDefault() {}, timeStamp: type === 'pointerdown' ? 0 : 450, ...patch
  });
  send('pointerdown');
  return {send, sheet, captured};
}

test('every sheet header and its top padding accept mouse and pen drags even after scrolling', () => {
  for (const header of ['.bf-head', '.cx-sheet-head', '.bp-grip', '.bp-top', '.ds-top',
    '.bd-review-head', '.bd-discard-info', '.modalhead', null]) {
    const {send, sheet, captured} = pointer({header, y: header ? 142 : 101,
      pointerType: header === '.bp-grip' ? 'pen' : 'mouse'});
    assert.ok(captured.has(13), header);
    send('pointermove', 130);
    assert.match(sheet.style.transform, /130px/);
    send('pointerup', 138);
    assert.equal(sheet.requests, 1);
    assert.equal(sheet.style.transform, undefined);
    assert.equal(captured.size, 0);
  }
});

test('touch pointer owns one pull across duplicate touch and pointer events', () => {
  const {send, sheet} = pointer({pointerType:'touch'});
  send('touchstart', 0, {touches:[{clientX:190, clientY:137}]});
  send('lostpointercapture', 0, {target: {tagName: 'H2'}});
  send('pointermove', 150);
  send('pointerup', 10, {pointerId: 14});
  send('touchend', 0, {touches:[]});
  assert.equal(sheet.requests, 0);
  assert.match(sheet.style.transform, /150px/);
  send('pointerup', 150);
  send('lostpointercapture');
  send('touchend', 0, {touches:[]});
  assert.equal(sheet.requests, 1);
});

test('a second finger cancels a pending touch pull without dismissing', () => {
  const {send, sheet, captured} = pointer({pointerType:'touch'});
  send('pointermove', 124);
  send('pointerdown', 0, {isPrimary: false, pointerId: 23});
  send('pointerup', 130);
  assert.equal(sheet.requests, 0);
  assert.equal(sheet.style.transform, undefined);
  assert.equal(captured.size, 0);
});

test('interrupted, short, reversed or sideways drags leave the sheet in place', () => {
  for (const [type, dy, patch] of [
    ['pointercancel',130], ['lostpointercapture',130], ['pointerup',18],
    ['pointerup',-10], ['pointerup',81,{clientX:285}]
  ]) {
    const {send, sheet, captured} = pointer();
    send('pointermove', dy < 0 ? 145 : dy, patch);
    send(type, dy, patch);
    assert.equal(captured.size, 0);
    assert.equal(sheet.style.transform, undefined);
    assert.equal(sheet.requests, 0);
  }
});

test('no pointer capture on controls, filter tabs, list bodies, backdrop, or centered popovers', () => {
  const controls = ['button', 'input', '.bf-tabs', '.bf-chips', '.bq-grip'].map(control => ({control}));
  for (const options of [...controls, {header:null}, {y:72}, {bottom:'24px'}, {button:2}]) {
    const {send, sheet, captured} = pointer(options);
    assert.equal(captured.size, 0);
    send('pointermove', 160);
    send('pointerup', 160);
    assert.equal(sheet.requests, 0);
  }
});
