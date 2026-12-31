// Single activations for the detail card. The ranking uses daily expectations.
// Ranges and conditional effects adapted from nitoyon/pokesleep-tool (MIT),
// b5ef00fdb1a04dfc30dc9a810b9673d915e0008b, src/util/MainSkill.ts and
// src/i18n/en/skills.json. See pokesleep-tool-LICENSE.md.
window.BoxSkillText = (() => {
  'use strict';
  const number = new Intl.NumberFormat('en-US').format;
  const draw = [5, 6, 8, 11, 13, 16, 18];
  const burstOther = [1, 2, 2, 3, 4, 5];
  // A random roll, a successful Spit Up and a normal Disguise activation
  // cannot be described by the mean yield used for ranking.
  const ranges = {
    5: [[200,800],[285,1138],[393,1570],[542,2166],[748,2992],[1033,4132],[1606,6424]],
    6: [[120,480],[170,680],[240,960],[335,1340],[460,1840],[630,2520],[900,3600],[1150,4600]],
    1010: [[600,12120],[853,17231],[1177,23776],[1625,32827],[2243,45309],[3099,62600],[4502,90940]]
  };

  function describe(run, lang) {
    if (!run) return '';
    // A saved Mew has two levels. Never derive its Candy from the selected
    // effect's lower ceiling. Older effect-only rows lack the Versatile level.
    if (String(run.id) !== '151' || run.skillLevel == null) return describeEffect(run, lang);
    const level = run.skillLevel;
    const high = window.DexSkillOutput.versatileCandy(level);
    if (!Number.isInteger(level) || !high) return '';
    const skill = Number(run.effectSkill ?? 1004);
    const cap = window.DexMew?.bySkill[skill]?.cap;
    if (skill !== 1004 && !cap) return '';
    const effect = cap ? describeEffect({...run, effectSkillLevel: Math.min(level, cap)}, lang) : '';
    const candy = lang === 'zh'
      ? `另获得队伍中一只宝可梦的糖果 1 颗${high > 1 ? '，偶尔为 ' + high + ' 颗' : ''}。`
      : `Also gives 1 Candy${high > 1 ? ' (sometimes ' + high + ')' : ''} for one team member.`;
    return [effect, candy].filter(Boolean).join(' ');
  }

  function describeEffect(run, lang) {
    const {id, effectSkillLevel: level} = run;
    const base = window.Production.defaults(id)?.mainSkill;
    const skill = Number(run.effectSkill ?? base);
    if (!base || !Number.isInteger(level) || level < 1 || level > 8) return '';
    if (base !== 1004 && base !== skill) return '';
    if (base === 1004 && base !== skill && !(level <= window.DexMew?.bySkill[skill]?.cap)) return '';
    const t = (zh, en) => lang === 'zh' ? zh : en;
    if (skill === 1001) return t('随机发动一个主技能。', 'Uses a random main skill.');
    if (skill === 18 || skill === 1003) return t('随机复制并发动一位队友的主技能。', 'Copies a random teammate’s main skill.');
    if (skill === 1004) return t('发动所选技能，并获得糖果。', 'Uses the chosen skill and gives Candy.');

    // Resolve Mew's selected skill at its own level, not the Versatile cap.
    const effect = window.DexSkillOutput.calculate(id, 1, base === 1004 ? run.skillLevel ?? level : level, skill);
    if (!Object.keys(effect).length) return '';
    const {strength, shards, self, heal, helps, food, pot, tasty, berries, zone} = effect;
    const i = level - 1;
    const range = ranges[skill]?.[i]?.map(number).join('–');
    const other = burstOther[i];
    switch (skill) {
      case 1: case 2: case 5: {
        const amount = range ?? number(strength);
        return t(`卡比兽的能量增加 ${amount}。`, `Snorlax gains ${amount} Strength.`);
      }
      case 3: case 6: {
        const amount = range ?? number(shards);
        return t(`获得 ${amount} 个梦之碎片。`, `Gives ${amount} Dream Shards.`);
      }
      case 4: return t(`随机让一只宝可梦回复 ${heal} 点活力。`, `Restores ${heal} Energy to one random helper.`);
      case 7: return t(`自身回复 ${self} 点活力。`, `Restores ${self} Energy to the user.`);
      case 8: return t(`让帮手队伍的宝可梦各回复 ${self} 点活力。`, `Restores ${self} Energy to each team member.`);
      case 9: return t(`随机让一只宝可梦立刻帮忙 ${helps} 次。`, `One random helper helps ${helps} times right away.`);
      case 10: return t(`随机获得 ${food} 个食材。`, `Gathers ${food} random ingredients.`);
      case 11: return t(`下次料理时，锅里可多放 ${pot} 个食材。`, `The next meal can fit ${pot} more ingredients.`);
      case 13: return t(`料理漂亮成功几率提高 ${tasty} 个百分点。`, `Extra Tasty rate rises by ${tasty} percentage points.`);
      case 14: return t(`全队各帮忙至少 ${helps / 5} 次，同属性宝可梦种类越多，次数越多。`,
                         `Each helps ${helps / 5}+ times. More same-type species increase this.`);
      case 16: {
        const own = [8,10,15,17,19,21][i];
        return t(`自身采集 ${own} 颗树果，队友各 ${other} 颗。漂亮成功时数量变为 3 倍。`,
                 `Gathers ${own} Berries plus ${other} per ally. Triples on a Great Success.`);
      }
      case 20: return t(`自身采集 ${berries - 4 * other} 颗树果，队友各采集 ${other} 颗。`,
                         `Gathers ${berries - 4 * other} Berries plus ${other} per ally.`);
      case 21: return t(`全队各回复 ${self} 点活力。满队采集至少 ${berries} 颗树果，超能力属性种类越多，树果越多。`,
                         `Restores ${self} Energy each. A full team gets ${berries}+ Berries, more with varied Psychic types.`);
      case 22: return t(`卡比兽能量增加 ${number(strength)}，非恶属性队友各失去 12 点活力。`,
                         `Snorlax gains ${number(strength)} Strength. Non-Dark allies lose 12 Energy.`);
      case 23: {
        const baseShards = [500,720,1030,1440,2000,2800,4000][i];
        return t(`抽取 ${draw[i]} 个同种食材，偶尔改为获得 ${number(baseShards)} 或 ${number(baseShards * 5)} 个梦之碎片。`,
                 `Gives ${draw[i]} of one ingredient or, rarely, ${number(baseShards)} or ${number(baseShards * 5)} Dream Shards.`);
      }
      case 31: return t(`随机获得 ${food} 个食材，料理漂亮成功几率提高 ${tasty} 个百分点。`,
                         `Gathers ${food} ingredients. Extra Tasty rate +${tasty} percentage points.`);
      case 32: return t(`全队各回复 ${self} 点活力，有时还能获得树果汁。`,
                         `Restores ${self} Energy each and may give Berry Juice.`);
      case 33: case 36: case 38:
        return t(`随机抽取一种食材，获得 ${food} 个。`, `Gathers ${food} of one randomly chosen ingredient.`);
      case 35: return t(`随机两只各回复 ${heal / 2} 点活力并帮忙 ${helps / 2} 次。拉帝欧斯在队时帮忙更多。`,
                         `Two helpers each gain ${heal / 2} Energy and help ${helps / 2} times. Latios adds helps.`);
      case 37: return t(`满队采集至少 ${berries} 颗树果。龙属性种类越多或拉帝亚斯在队时，树果越多。`,
                         `A full team gets ${berries}+ Berries, more with varied Dragon types or Latias.`);
      case 39: return t(`获得 ${number(shards)} 个梦之碎片，卡比兽能量增加 ${number(strength)}。`,
                         `Gives ${number(shards)} Dream Shards and ${number(strength)} Strength.`);
      case 40: return t(`卡比兽能量增加 ${number(strength)}。树果领域使芒芒果的能量提高 ${zone}%。`,
                         `Snorlax gains ${number(strength)} Strength. Berry Zone boosts Mago Berries by ${zone}%.`);
      case 1002: return t(`随机让一只宝可梦帮忙 ${helps} 次，还有机会发动主技能。`,
                           `One helper helps ${helps} times and may use its main skill.`);
      case 1005: return t(`自身回复 ${self} 点活力，有时还能随机为一只宝可梦回复活力。`,
                           `Restores ${self} Energy to the user and may heal a random helper.`);
      case 1006: return t(`随机获得 ${food} 个食材，有时还能获得 4 颗糖果。`,
                           `Gathers ${food} ingredients and may give 4 Candies.`);
      case 1007: return t(`抽取 ${draw[i]} 个同种食材，有时数量翻倍。`,
                           `Gathers ${draw[i]} of one ingredient. Sometimes doubles the amount.`);
      case 1008: return t(`随机获得 ${food} 个食材。若队友有正电或负电，额外获得第一格食材。`,
                           `Gathers ${food} ingredients. A Plus or Minus ally adds first-slot ingredients.`);
      case 1009: return t(`下次料理锅容量增加 ${pot} 格。若队友有正电或负电，随机为一只回复活力。`,
                           `Next pot +${pot} slots. With a Plus or Minus ally, also heals one helper.`);
      case 1010: return t(`蓄力或喷出。喷出时依蓄力次数增加 ${range} 能量。`,
                           `Stockpiles or spits up ${range} Strength based on stacks.`);
      case 1011: return t(`下次料理锅容量增加 ${pot} 格，料理漂亮成功几率提高 ${tasty} 个百分点。`,
                           `Next pot +${pot} slots. Extra Tasty rate +${tasty} percentage points.`);
      case 1012: return t(`随机让一只宝可梦回复 ${heal} 点活力，还有机会发动主技能。`,
                           `One helper gains ${heal} Energy and may use its main skill.`);
      default: return '';
    }
  }
  return Object.freeze({describe});
})();
