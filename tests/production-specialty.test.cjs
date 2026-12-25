const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
require('../dex.js');
require('../production.js');

test('the specialty table covers every local DEX form', () => {
  const counts = {};
  for (const [id, name] of DEX) {
    const label = Production.specialty(id);
    assert.ok(label, `Missing specialty for ${name} (${id})`);
    counts[label] = (counts[label] || 0) + 1;
  }
  assert.deepEqual(counts, { Berries: 73, Ingredients: 89, Skills: 96, All: 2 });
});

test('specialty follows the exact form, including holiday costumes and All specialists', () => {
  assert.equal(Production.specialty(25), 'Berries');
  assert.equal(Production.specialty('9001-A2'), 'Berries');
  assert.equal(Production.specialty('9002'), 'Skills'); // Pikachu (Holiday)
  assert.equal(Production.specialty('133'), 'Skills');
  assert.equal(Production.specialty(9004), 'Berries'); // Eevee (Holiday)
  assert.equal(Production.specialty('9005-A2'), 'Skills');
  assert.equal(Production.specialty('710-A3'), 'Ingredients');
  assert.equal(Production.specialty(151), 'All');
  assert.equal(Production.specialty('491'), 'All');
});

test('unknown IDs and invalid forms do not inherit another specialty', () => {
  for (const id of [null, undefined, [1], 0, 99999, '025', '710-A5', '__proto__', 'constructor']) {
    assert.equal(Production.specialty(id), null);
  }
});
