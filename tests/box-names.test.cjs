const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const c = vm.createContext({localStorage: {getItem: () => null}});
c.window = c;
for (const file of ['dex', 'box-store', 'box-names']) {
  vm.runInContext(fs.readFileSync(require.resolve('../' + file + '.js'), 'utf8'), c);
}
const {mon, nature} = c.BoxNames;

test('each public form has a distinct Chinese name and form without changing the English data', () => {
  const labels = new Set();
  for (const [id, english] of c.DEX) {
    assert.match(english, /[a-z]/i);
    const label = mon(id);
    assert.match(label, /^\p{Script=Han}+(?:（\p{Script=Han}+）)*$/u, id);
    assert.equal(label.includes('（'), english.includes('('), english);
    assert.ok(!labels.has(label), label);
    labels.add(label);
  }
  assert.equal(labels.size, 260);
  assert.equal(mon(715), '音波龙');
  assert.equal(mon('923'), '巴布土拨');
  assert.equal(mon(151), '梦幻');
  assert.equal(mon(7006), '六尾（阿罗拉的样子）');
  assert.equal(mon(8001), '颤弦蝾螈（低调的样子）');
  assert.equal(mon('711-A4'), '南瓜怪人（巨颗种）');
  assert.equal(mon('9001-A2'), '皮卡丘（万圣节）（紫色）');
  assert.equal(mon(9005), '伊布（万圣节）（橘色）');
  assert.equal(mon('constructor'), undefined);
  assert.equal(mon('0'), undefined);
});

test('nature labels cover every Box choice and the unknown state', () => {
  const labels = c.BoxStore.natures.map(nature);
  for (const label of labels) assert.match(label, /^\p{Script=Han}+$/u);
  assert.equal(new Set(labels).size, 25);
  assert.equal(nature('Jolly'), '爽朗');
  assert.equal(nature('Unknown'), '未知');
  assert.equal(nature('__proto__'), undefined);
});
