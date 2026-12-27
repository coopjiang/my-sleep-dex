// Pure public species data only. Neither pairing nor the Box is needed.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const c = vm.createContext({});
c.window = c;
for (const name of ['dex', 'production', 'dex-peak-data', 'dex-mew']) {
  vm.runInContext(fs.readFileSync(require.resolve('../' + name + '.js'), 'utf8'), c);
}
const {bySkill} = c.DexMew;
const {levels, byId} = c.DEX_PEAKS;
const metrics = ['regular', 'favorite', 'skill', 'ingA', 'ingB'];

test('Versatile covers the twelve possible copied effects with their own caps and rates', () => {
  const caps = {5:7, 2:7, 6:8, 10:7, 7:6, 4:6, 8:6, 13:6, 11:7, 9:7, 1001:7, 20:6};
  const rates = {5:.064, 7:.064, 4:.0439, 8:.0337, 20:.0284};
  assert.deepEqual(Object.keys(bySkill), Object.keys(caps));
  for (const [skill, item] of Object.entries(bySkill)) {
    assert.ok(c.Production.skills[skill]);
    assert.equal(item.cap, caps[skill]);
    assert.equal(item.rate, rates[skill] ?? .04);
    assert.ok(Array.isArray(item.notes));
  }
});

test('Charge Strength M reproduces the original Mew results and merged builds exactly', () => {
  assert.deepEqual(bySkill[2].results, byId[151].results);
  assert.deepEqual(bySkill[2].builds, byId[151].builds);
});

test('All 180 results reference valid builds at the correct Versatile level', () => {
  const options = c.Production.options('151');
  const [ingA, ingB] = c.Production.defaults('151').ingredients;
  let count = 0;
  for (const {results, builds} of Object.values(bySkill)) {
    const used = new Set();
    for (const metric of metrics) {
      assert.equal(results[metric].length, 3);
      for (const [i, level] of levels.entries()) {
        const {value, build, skillLevel, food} = results[metric][i];
        assert.ok(Number.isFinite(value) && value > 0);
        const b = builds[build];
        assert.ok(b && c.Production.natureEffects(b));
        used.add(build);
        const subs = b.subs.slice(0, level === 70 ? 4 : 3);
        const foods = b.foods.slice(0, level === 50 ? 2 : 3);
        assert.equal(new Set(subs).size, level === 70 ? 4 : 3);
        assert.equal(foods.length, level === 50 ? 2 : 3);
        assert.ok(foods.every((f, n) => options[n].includes(f)));
        if (metric === 'ingA' || metric === 'ingB') {
          assert.equal(food, metric === 'ingA' ? ingA : ingB);
          assert.ok(foods.includes(food));
          assert.equal(skillLevel, 1 + Number(subs.includes(11)) + 2 * Number(subs.includes(18)));
        } else {
          assert.equal(food, undefined);
          assert.equal(skillLevel, 8);
        }
        count++;
      }
    }
    assert.equal(used.size, builds.length);
  }
  assert.equal(count, 180);
});

test('Only modelled effects contribute to Mew collection and strength', () => {
  assert.deepEqual([...bySkill[1001].notes], ['copy']);
  const baseline = bySkill[6].results;
  for (const metric of metrics) {
    for (const skill of [11, 1001]) {
      assert.deepEqual(bySkill[skill].results[metric].map(r => r.value), baseline[metric].map(r => r.value));
    }
  }
  for (const i of levels.keys()) {
    for (const metric of ['regular', 'favorite']) {
      for (const skill of [2, 5, 10, 13, 20]) {
        assert.ok(bySkill[skill].results[metric][i].value > baseline[metric][i].value);
      }
    }
    for (const metric of ['ingA', 'ingB']) {
      for (const skill of [9, 10]) {
        assert.ok(bySkill[skill].results[metric][i].value > baseline[metric][i].value);
      }
    }
    assert.ok(bySkill[5].results.skill[i].value > baseline.skill[i].value);
    assert.ok(bySkill[20].results.skill[i].value < baseline.skill[i].value);
  }
});
