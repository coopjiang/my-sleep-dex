const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const local = name => path.join(__dirname, '..', name);
const window = {};
for (const file of ['dex.js', 'box-output-data.js', 'img/candy-art.js']) {
  vm.runInNewContext(fs.readFileSync(local(file), 'utf8'), {window}, {filename:file});
}
const {CandyArt, DEX, BOX_OUTPUT_DATA} = window;

test('all 260 forms use their Pokémon Sleep family candy, including special forms', () => {
  assert.deepEqual(Object.keys(CandyArt).sort(), Array.from(DEX, ([id]) => id).sort());
  assert.equal(Object.keys(CandyArt).length, 260);
  // Cross-check the independent evolution table. Some candies use the adult's
  // name, and regional and size variants share candy across evolution lines.
  const aliases = {
    172:25, 173:35, 174:39, 360:202, 438:185, 439:122, 440:113, 447:448,
    7006:37, 7045:58, 7054:194, '710-A2':710, '710-A3':710, '710-A4':710
  };
  for (const [id, name] of DEX) {
    const root = BOX_OUTPUT_DATA.species[id][4];
    assert.equal(CandyArt[id], 'img/candy/' + (aliases[root] ?? root) + '.webp', name);
  }
  assert.equal(CandyArt['9001-A2'], CandyArt[25]);
  assert.equal(CandyArt['9005-A2'], CandyArt[133]);
  assert.equal(CandyArt[9009], CandyArt[448]);
  assert.equal(CandyArt[980], CandyArt[194]);
  assert.equal(CandyArt['711-A4'], CandyArt[710]);
  assert.equal(CandyArt[8001], CandyArt[848]);
  assert.equal(CandyArt['710-A5'], undefined);
  assert.equal(CandyArt.constructor, undefined);
});

test('110 distinct local candy images are transparent 256px WebP files', () => {
  const files = [...new Set(Object.values(CandyArt))].sort();
  assert.equal(files.length, 110);
  assert.deepEqual(files, fs.readdirSync(local('img/candy')).map(f => 'img/candy/' + f).sort());
  const seen = new Set();
  for (const src of files) {
    assert.match(src, /^img\/candy\/[1-9]\d*\.webp$/);
    const bytes = fs.readFileSync(local(src));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', src);
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, src);
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X', src);
    assert.ok(bytes[20] & 0x10, src);
    assert.equal(bytes.readUIntLE(24, 3) + 1, 256, src);
    assert.equal(bytes.readUIntLE(27, 3) + 1, 256, src);
    const hash = createHash('sha256').update(bytes).digest('hex');
    assert.ok(!seen.has(hash), src);
    seen.add(hash);
  }
});
