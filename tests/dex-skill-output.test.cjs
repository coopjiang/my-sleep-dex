// Run with only public Pokédex data. No DOM, Box or network access.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const c = vm.createContext({});
c.window = c;
for (const filename of ['dex', 'production', 'dex-peak-data', 'dex-skill-output']) {
  vm.runInContext(fs.readFileSync(require.resolve('../' + filename + '.js'), 'utf8'), c);
}
const {calculate} = c.DexSkillOutput;
const {byId} = c.DEX_PEAKS;
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' differs from ' + expected);
}
function expect(id, triggers, level, expected) {
  const result = calculate(String(id), triggers, level);
  assert.deepEqual(Object.keys(result).sort(), Object.keys(expected).sort());
  for (const [key, value] of Object.entries(expected)) near(result[key], value);
}

test('All 260 forms have supported output or an explicit copy/random exception at each level', () => {
  const keys = new Set();
  assert.equal(c.DEX.length, 260);
  for (const [id] of c.DEX) {
    const skill = c.Production.defaults(id).mainSkill;
    const rows = byId[id].results.skill;
    assert.equal(rows.length, 3);
    for (const {value, skillLevel} of rows) {
      const out = calculate(id, value, skillLevel);
      assert.equal(Object.keys(out).length === 0, [18, 1001, 1003].includes(skill), id);
      for (const [key, result] of Object.entries(out)) {
        keys.add(key);
        assert.ok(Number.isFinite(result) && result > 0, id + ': ' + key);
        if (skill !== 16) near(result, value * calculate(id, 1, skillLevel)[key]);
      }
      if ('heal' in out) near(out.heal, out.self + (out.team || 0));
      expect(id, 1, skillLevel + 1, {});
    }
  }
  assert.deepEqual(keys, new Set(['strength','shards','heal','self','team','food','berries',
    'helps','pot','tasty','candy','juice','zone','checks']));
});

test('Field forms, zero stockpiles and Versatile respect each level and effect cap', () => {
  expect(25, 1, 7, {strength:3212});
  expect('9001-A2', 1.5, 7, {strength:4015 * 1.5});
  expect(9002, 1, 8, {shards:2500});
  expect(9007, 1, 7, {food:24});
  expect(426, 1, 7, {strength:4502});
  expect(426, 1, 1, {strength:600});
  expect(151, 1, 7, {strength:6858,candy:1.6});
  expect(151, 1, 8, {strength:6858,candy:1.9});
  expect(491, 1, 7, {strength:18515});
  expect(150, 14, 6, {strength:14*7274,zone:28});
});

test('Every shard source retains its own effect distribution and secondary output', () => {
  expect(53, 3.25, 8, {shards:8125});
  expect(302, 2, 8, {shards:5750});
  expect(430, 1, 7, {shards:1008,food:15.48});
  expect(198, 1, 1, {shards:126,food:4.3});
  expect(448, 2, 8, {shards:5000,strength:4084});
});

test('Nominal healing separates the user from four other team members', () => {
  expect(19, 1, 6, {self:43,heal:43});
  expect(197, 1, 6, {self:43,heal:43});
  expect(282, 3, 6, {heal:270,self:54,team:216});
  expect(37, 1, 6, {heal:44,self:8.8,team:35.2});
  expect(380, 1, 6, {heal:44,self:8.8,team:35.2,helps:8});
  expect(213, 2, 6, {heal:180,self:36,team:144,juice:0.37});
  expect(777, 2, 6, {heal:70,self:14,team:56,checks:14});
});

test('One species of matching type and no paired helper, including secondary chances', () => {
  expect(243, 1, 6, {helps:25});
  expect(135, 1, 7, {helps:12});
  expect(7046, 2, 7, {helps:14,checks:12});
  expect(849, 1, 7, {food:18});
  expect(8001, 1, 7, {pot:24});
  expect(381, 1, 6, {berries:48 + 4 * 3});
  expect(488, 1, 6, {heal:55,self:11,team:44,berries:25 + 4});
  expect(254, 1, 6, {berries:30 + 4 * 5});
});

test('Disguise credits at most one triple per day', () => {
  expect(778, 1, 6, {berries:41 * (1 + 2 * 0.185)});
  expect(778, 2.5, 6, {berries:41 * (2.5 + 2 * (1 - 0.815 ** 2.5))});
  assert.ok(calculate('778', 10, 6).berries < 41 * 12);
});

test('Ingredients, extra items and nominal cooking gains use distinct units', () => {
  expect(9, 1, 7, {food:24});
  expect(743, 1, 7, {food:18});
  expect(303, 1, 7, {food:21.0024});
  expect(225, 1, 7, {food:17,candy:1.376});
  expect(214, 2, 7, {food:48,tasty:10});
  expect(429, 2, 7, {pot:62,tasty:10});
  expect(462, 5, 7, {pot:155});
  expect(702, 10, 6, {tasty:100});
});

test('No made-up value for copy, unknown species or invalid data, while zero counts stay zero', () => {
  for (const id of [132, 35, 122, 'unknown', 'constructor']) expect(id, 1, 7, {});
  for (const count of [-1, Infinity, NaN, '3', null]) expect(25, count, 7, {});
  for (const level of [0, 7.5, 8, 99, '7', undefined]) expect(25, 1, level, {});
  expect(448, 0, 8, {strength:0,shards:0});
  expect(778, 0, 6, {berries:0});
});
