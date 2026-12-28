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
