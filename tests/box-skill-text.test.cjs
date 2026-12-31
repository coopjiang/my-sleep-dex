// Public species only. Descriptions must report one trigger, even on a daily ranking.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const c = vm.createContext({});
c.window = c;
for (const file of ['production', 'img/box-art', 'dex-mew', 'dex-skill-output', 'box-output-data', 'box-skill-text']) {
  vm.runInContext(fs.readFileSync(require.resolve('../' + file + '.js'), 'utf8'), c);
}
const {describe} = c.BoxSkillText;
const text = (id, effectSkillLevel, lang = 'en', effectSkill) =>
  describe({id: String(id), effectSkillLevel, effectSkill, skill: 3.2}, lang);

test('Main Skill names agree between the artwork, ratings and Pokédex', () => {
  assert.deepEqual(c.BOX_ART.mainSkill, c.Production.skills);
  assert.equal(c.BOX_ART.mainSkill[1], 'Charge Strength S');
  assert.equal(c.BOX_ART.mainSkill[3], 'Dream Shard Magnet S');
  assert.equal(c.BOX_ART.mainSkill[40], 'Psystrike (Berry Zone)');
  assert.match(text(150, 1, 'zh'), /芒芒果/);
});

test('every form and Versatile selection has a plain-text effect in both languages at every valid level', () => {
  function check(id, skill, cap) {
    for (let level = 1; level <= cap; ++level) {
      const zh = text(id, level, 'zh', skill);
      const en = text(id, level, 'en', skill);
      assert.match(zh, /[\u4e00-\u9fff]/, id);
      assert.match(en, /[a-z]/, id);
      assert.doesNotMatch(zh + en, /NaN|undefined|null|[<>]/, id);
    }
  }
  for (const [id, data] of Object.entries(c.BOX_OUTPUT_DATA.species)) {
    check(id, c.Production.defaults(id).mainSkill, data[2]);
  }
  for (const [skill, {cap}] of Object.entries(c.DexMew.bySkill)) check(151, Number(skill), cap);
});

test('the selected skill sets both the effect and level on the Mew card', () => {
  assert.equal(text(151, 7, 'zh', 2), '卡比兽的能量增加 6,858。');
  assert.equal(text(151, 6, 'zh', 13), '料理漂亮成功几率提高 10 个百分点。');
  assert.equal(text(151, 6, 'zh', 8), '让帮手队伍的宝可梦各回复 18 点活力。');
  assert.equal(text(151, 6, 'en', 8), text(923, 6));
  assert.match(text(151, 7, 'en', 1001), /random main skill/);
  assert.equal(text(151, 8, 'zh', 5), '');
  assert.equal(text(151, 8, 'en', 39), '');
  assert.equal(text('unknown', 1), '');
  assert.equal(describe(null, 'en'), '');
});

test('ranges, conditional bonuses, and team skills show actual outcomes instead of daily averages', () => {
  assert.match(text(54, 2), /285–1,138/);
  assert.match(text(302, 8), /1,150–4,600/);
  assert.match(text(778, 6), /21 Berries plus 5 per ally.*Great Success/);
  assert.match(text(778, 6, 'zh'), /漂亮成功/);
  assert.match(text(303, 7), /18 of one ingredient/);
  assert.match(text(430, 7), /18 .*4,000 or 20,000 Dream Shards/);
  assert.match(text(380, 6), /22 Energy and help 4 times/);
  assert.match(text(491, 7), /18,515 Strength.*12 Energy/);
});
