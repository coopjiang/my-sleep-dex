// Daily main-skill output, using the trigger-optimal build for the selected level.
// Effect tables and probabilities adapted from nitoyon/pokesleep-tool (MIT),
// b5ef00fdb1a04dfc30dc9a810b9673d915e0008b, src/util/MainSkill.ts and
// src/util/PokemonStrength.ts. See pokesleep-tool-LICENSE.md.
window.DexSkillOutput = (() => {
  'use strict';

  // Local Production skill IDs. One value per main-skill level, starting at 1.
  // Random strength and shard ranges use their means. No island or event bonus.
  const chargeM = [880, 1251, 1726, 2383, 3290, 4546, 6858];
  const shardMagnet = [240, 340, 480, 670, 920, 1260, 1800, 2500];
  const magnet = [6, 8, 11, 14, 17, 21, 24];
  const draw = [5, 6, 8, 11, 13, 16, 18];
  const pot = [7, 10, 12, 17, 22, 27, 31];
  const cookingChance = [1, 2, 2, 3, 3, 4, 5];
  const burstOthers = [1, 2, 2, 3, 4, 5];
  const chargeEnergy = [12, 16, 21, 27, 34, 43];
  const everyone = [5, 7, 9, 11, 15, 18];
  // Versatile's higher roll is a total, not extra Candy. The 30% used
  // for daily averages is a community estimate, not a guaranteed rate.
  // https://wiki.pokesleep.com/en/main-skills/versatile
  const candyTotals = [1, 1, 1, 1, 1, 2, 3, 4];
  const versatileCandy = level => candyTotals[level - 1];

  // Gross increments for a five-member team, one same-type species including
  // the user and no partner bonuses. Units stay separate. Pot capacity, energy,
  // Tasty Chance and Berry Zone can expire, reset or hit caps in actual play.
  // The latter two are percentage points added over a day.
  const effects = {
    1: {strength: [400, 569, 785, 1083, 1496, 2066, 3212]},
    2: {strength: chargeM},
    3: {shards: shardMagnet},
    4: {randomHeal: [12, 15, 20, 25, 33, 44]},
    5: {strength: [500, 711.5, 981.5, 1354, 1870, 2582.5, 4015]},
    6: {shards: [300, 425, 600, 837.5, 1150, 1575, 2250, 2875]},
    7: {self: chargeEnergy},
    8: {allHeal: everyone},
    9: {helps: [6, 7, 8, 9, 10, 11, 12]},
    10: {food: magnet},
    11: {pot},
    13: {tasty: [4, 5, 6, 7, 8, 10]},
    14: {helps: [2, 3, 3, 4, 4, 5].map(n => n * 5)},
    16: {berries: burst([8, 10, 15, 17, 19, 21], burstOthers)},
    20: {berries: burst([11, 14, 21, 24, 27, 30], burstOthers)},
    // Lunar Blessing and Draco Meteor use the one-species tables.
    21: {allHeal: [3, 4, 5, 7, 9, 11], berries: burst([5, 9, 13, 17, 21, 25], [1, 1, 1, 1, 1, 1])},
    // Bad Dreams deals direct strength. Its energy penalty is outside recovery.
    22: {strength: [2640, 3753, 5178, 7149, 9870, 13638, 18515]},
    // Super Luck rolls one of three mutually exclusive outcomes at each proc.
    23: {food: draw.map(n => n * 0.86),
         shards: [500, 720, 1030, 1440, 2000, 2800, 4000].map(n => n * (0.112 + 5 * 0.028))},
    31: {food: magnet, tasty: cookingChance},
    32: {allHeal: everyone, juice: everyone.map(() => 0.185)},
    33: {food: draw},
    // Heal Pulse picks two targets, each receiving the stated helps and energy.
    35: {randomHeal: [6, 8, 10, 13, 17, 22].map(n => n * 2),
         helps: [1, 2, 2, 3, 4, 4].map(n => n * 2)},
    36: {food: draw},
    37: {berries: burst([12, 21, 29, 38, 43, 48], [1, 1, 1, 1, 2, 3])},
    38: {food: draw},
    39: {shards: shardMagnet, strength: [200, 285, 393, 542, 748, 1033, 1501, 2042]},
    40: {strength: [1408, 2002, 2762, 3813, 5264, 7274], zone: [0.6, 0.8, 1, 1.2, 1.6, 2]},
    // Checks count extra skill opportunities. The trigger model already credits
    // the expected self follow-up. Never turn these checks into extra triggers.
    1002: {helps: [3, 3, 4, 4, 5, 6, 7], checks: [1, 2, 2, 3, 4, 5, 6]},
    // Mew uses Charge Strength M, which caps at 7 even at Versatile level 8.
    1004: {strength: [...chargeM, chargeM[6]], candy: candyTotals.map(n => 1 + 0.3 * (n - 1))},
    // Moonlight includes guaranteed self recovery only. The model has no
    // supported distribution for the additional conditional teammate effect.
    1005: {self: chargeEnergy},
    1006: {food: [4, 6, 8, 10, 12, 15, 17], candy: magnet.map(() => 4 * 0.344)},
    1007: {food: draw.map(n => n * (1 + 0.1668))},
    1008: {food: [5, 7, 9, 11, 13, 16, 18]},
    1009: {pot: [5, 7, 9, 12, 16, 20, 24]},
    // getStockpileStrength(level, 0) matches the rating model's zero stacks.
    1010: {strength: [600, 853, 1177, 1625, 2243, 3099, 4502]},
    1011: {pot, tasty: cookingChance},
    1012: {randomHeal: [9, 12, 16, 20, 27, 35], checks: [2, 3, 4, 5, 6, 7]},
  };

  function burst(own, other) {
    return own.map((n, i) => n + 4 * other[i]);
  }

  function calculate(id, triggers, skillLevel, mewSkill) {
    if (!Number.isFinite(triggers) || triggers < 0 || !Number.isInteger(skillLevel) || skillLevel < 1) return {};
    let skill = window.Production.defaults(id)?.mainSkill;
    const result = {};
    if (skill === 1004 && mewSkill != null) {
      const option = window.DexMew?.bySkill[mewSkill];
      if (!option?.cap || skillLevel > effects[1004].candy.length) return {};
      // Candy depends on Versatile's own level. The selected effect has its own cap.
      result.candy = effects[1004].candy[skillLevel - 1] * triggers;
      skill = Number(mewSkill);
      skillLevel = Math.min(skillLevel, option.cap);
    }
    // No specific skill to price for Metronome, Transform or Mimic.
    const outputs = effects[skill];
    if (!outputs) return result;
    for (const [key, values] of Object.entries(outputs)) {
      if (skillLevel > values.length) return {};
      const amount = values[skillLevel - 1] * triggers;
      if (!Number.isFinite(amount)) return {};
      if (key === 'allHeal' || key === 'randomHeal') {
        // Full-team recovery affects all five. For a random target, symmetry
        // gives the user one fifth of the nominal total across chosen targets.
        result.self = key === 'allHeal' ? amount : amount / 5;
        result.team = result.self * 4;
        result.heal = result.self + result.team;
      } else if (key === 'self') {
        result.heal = result.self = amount;
      } else if (skill === 16) {
        // Disguise triples berries on the first great success per day.
        // Apply the same fractional-trigger approximation as the peak model.
        const success = 1 - (1 - 0.185) ** triggers;
        result.berries = values[skillLevel - 1] * (triggers + 2 * success);
      } else {
        result[key] = amount;
      }
    }
    return result;
  }

  return Object.freeze({calculate, versatileCandy});
})();
