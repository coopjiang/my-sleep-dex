// Runs in the extension's isolated world, in the active tab's top frame only.
(async () => {
  'use strict';
  const selector = 'img[alt="Ingredient Rate"]';
  const pageOK = () => location.origin === 'https://pks.raenonx.cc' &&
    location.pathname === '/en/team/box' && document.visibilityState === 'visible';
  const rendered = el => el?.getClientRects().length && getComputedStyle(el).visibility === 'visible';
  const wait = () => new Promise(resolve => setTimeout(resolve, 85));
  const natures = new Set(('Hardy Lonely Brave Adamant Naughty Bold Docile Relaxed Impish Lax ' +
    'Timid Hasty Serious Jolly Naive Modest Mild Quiet Bashful Rash Calm Gentle Sassy Careful Quirky').split(' '));
  const changed = '页面或列表发生了变化，请保持英文 Pokémon Box 页面打开并重试。';
  const incomplete = '未能核对完整列表，未导出。请关闭遮挡列表的弹窗，等产量加载完成后重试。';
  const badCard = '有卡片缺少可识别的内容。请在 View Config 显示完整的技能、食材和产量，等图片加载后再导出。';
  class Stop extends Error {}
  function check(ok, message = badCard) {
    if (!ok) throw new Stop(message);
  }

  function findList() {
    const marker = Array.from(document.querySelectorAll(selector)).find(rendered);
    const card = marker?.closest('button');
    check(card, '请登录并打开英文 Pokémon Box。等到卡片显示 Ingredient Rate 和各项产量后再试。');
    let fallback;
    for (let p = card.parentElement; p && p !== document.body; p = p.parentElement) {
      if (!/^(auto|scroll|overlay)$/.test(getComputedStyle(p).overflowY)) continue;
      if (p.scrollHeight > p.clientHeight + 1) return p;
      fallback = p;
    }
    check(fallback, incomplete);
    return fallback;
  }

  // Only accept the unfiltered "shown / total (100.00%)" counter above the list.
  function count(list) {
    for (let p = list; p && p !== document.body; p = p.parentElement) {
      for (let prev = p.previousElementSibling; prev; prev = prev.previousElementSibling) {
        if (!rendered(prev)) continue;
        const m = prev.innerText?.match(/(\d[\d,]*)\s*\/\s*(\d[\d,]*)\s*\(\s*(\d+(?:\.\d+)?)%\s*\)/);
        if (!m) continue;
        const shown = Number(m[1].replaceAll(',', ''));
        const total = Number(m[2].replaceAll(',', ''));
        check(Number.isSafeInteger(total) && total > 0 && total === shown && Number(m[3]) === 100,
          '当前列表不完整。请清除 Filter 和搜索条件，确认显示 100% 后再导出。');
        return total;
      }
    }
    throw new Stop('未找到列表上方的总数或百分比，无法验证完整性。');
  }

  // Retain only numeric artwork IDs and game form suffixes. Never copy links or page HTML.
  function icon(img) {
    const match = (img.currentSrc || img.src || '').replace(/%2f/ig, '/').match(
      /\/images\/(pokemon\/icons(?:\/shiny)?|type|berry|ingredient|mainSkill\/icon|subSkill|ribbon)\/(\d{1,5}(?:-A[2-4])?)\.png(?:[?&#]|$)/
    );
    return {alt: img.alt, kind: match?.[1], id: match?.[2]};
  }

  function num(s) {
    const text = s?.replaceAll(',', '');
    check(text && /^\d+(?:\.\d+)?$/.test(text) && Number.isFinite(+text));
    return +text;
  }
  function rate(s) {
    check(s?.endsWith('%'));
    const value = num(s.slice(0, -1));
    check(value <= 100);
    return value;
  }
  function cardData(card) {
    const text = card.innerText.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const images = [...card.parentElement.querySelectorAll('img')].filter(rendered).map(icon);
    const find = kind => images.filter(img => img.kind === kind);
    const one = kind => {
      const item = find(kind)[0];
      check(item);
      return num(item.id);
    };
    const mon = images.find(i => i.kind?.startsWith('pokemon/icons'));
    const split = images.findIndex(i => i.alt === 'Ingredient Rate');
    const ingredientsIn = list => list.filter(x => x.kind === 'ingredient').map(x => num(x.id));
    const ingredients = ingredientsIn(images.slice(0, split));
    const outputs = ingredientsIn(images.slice(split + 1));
    const subSkills = find('subSkill').map(x => num(x.id));
    const lv = text.findIndex(x => /^Lv\.\s*\d+$/.test(x));
    const level = num(text[0]);
    const nature = text[3] === 'Nature' ? 'Unknown' : text[3];
    const frequency = text.at(-7);
    check(mon && split > 0 && (nature === 'Unknown' || natures.has(nature)) && Number.isInteger(level) && level > 0);
    check(ingredients.length >= 1 && ingredients.length <= 3 && subSkills.length >= 4 && subSkills.length <= 5);
    check(outputs.length && new Set(outputs).size === outputs.length && outputs.every(id => ingredients.includes(id)));
    check(lv === 10 + 2 * outputs.length && [12, 14].includes(text.length - lv) && /^\d+:\d{2}:\d{2}$/.test(frequency));
    return {
      id: mon.id, level, nature, ingredients, subSkills, mainSkill: one('mainSkill/icon'),
      skillLevel: num(text[lv].slice(3).trim()), berry: one('berry'), type: one('type'),
      ribbon: find('ribbon').length ? one('ribbon') : 0,
      shiny: mon.kind.endsWith('/shiny'), mint: images.some(i => i.alt === 'Neutralizing Mint'),
      stats: {
        ingredientRate: rate(text[4]), skillRate: rate(text[5]), strength: num(text[6]),
        berries: num(text[7]), berryStrength: num(text[8]),
        yields: Object.fromEntries(outputs.map((id, i) => [id, num(text[9 + 2 * i])])),
        ingredientStrength: num(text[lv - 1]), triggers: num(text[lv + 1]), frequency,
        helps: num(text.at(-6)), carry: num(text.at(-5))
      }
    };
  }

  // Virtual lists may briefly contain placeholders. Wait for two matching samples.
  async function readWindow(list) {
    let previous, lastError;
    for (let attempt = 0; attempt < 28; attempt++) {
      await wait();
      check(pageOK() && list.isConnected, changed);
      const top = list.getBoundingClientRect().top + list.clientTop;
      const rows = [];
      try {
        for (const marker of list.querySelectorAll(selector)) {
          const card = marker.closest('button');
          if (!rendered(card)) continue;
          const rect = card.getBoundingClientRect();
          const y = rect.top + rect.height / 2 - top;
          if (y < 0 || y >= list.clientHeight) continue;
          const data = cardData(card);
          rows.push({center: y + list.scrollTop, key: JSON.stringify(data), data});
        }
        check(rows.length, incomplete);
      } catch (err) {
        if (!(err instanceof Stop)) throw err;
        previous = null;
        lastError = err;
        continue;
      }
      rows.sort((a,b) => a.center - b.center);
      const stamp = JSON.stringify([list.scrollTop, list.scrollHeight, rows.map(r => [r.center, r.key])]);
      if (stamp === previous) return rows;
      previous = stamp;
    }
    throw lastError || new Stop(incomplete);
  }

  // Match a complete suffix to a prefix. Identical builds at different positions stay separate.
  function overlap(before, after) {
    let best = 0, distance = Infinity;
    for (let k = 1; k <= Math.min(before.length, after.length); k++) {
      const start = before.length - k;
      if (!before.slice(start).every((row, i) => row.key === after[i].key)) continue;
      const delta = Math.abs(before[start].center - after[0].center);
      if (delta < distance) {
        best = k;
        distance = delta;
      }
    }
    check(best > 0, incomplete);
    return best;
  }

  try {
    check(pageOK(), changed);
    const list = findList();
    const total = count(list);
    const original = {top: list.scrollTop, behavior: 'instant'};
    const viewport = {left: window.scrollX, top: window.scrollY, behavior: 'instant'};
    const pokemon = [];
    try {
      list.scrollIntoView({block: 'center', behavior: 'instant'});
      list.scrollTo({top: 0, behavior: 'instant'});
      let prior;
      for (let step = 0; ; step++) {
        check(step <= total, incomplete);
        const rows = await readWindow(list);
        if (!prior) check(list.scrollTop <= 1, incomplete);
        const skip = prior ? overlap(prior, rows) : 0;
        pokemon.push(...rows.slice(skip).map(r => r.data));
        check(pokemon.length <= total, incomplete);
        if (list.scrollTop + list.clientHeight >= list.scrollHeight - 1) break;
        check(rows.length >= 2, '列表高度不足。请放大浏览器窗口或降低页面缩放比例后再试。');
        prior = rows;
        list.scrollBy({top: Math.floor(list.clientHeight * 0.53), behavior: 'instant'});
      }
      check(total === count(list) && total === pokemon.length, incomplete);
    } finally {
      if (pageOK() && list.isConnected) {
        list.scrollTo(original);
        window.scrollTo(viewport);
      }
    }
    const now = new Date();
    const date = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    return {data: {format: 'my-sleep-dex/1', date, pokemon}};
  } catch (err) {
    return {error: err instanceof Stop ? err.message : incomplete};
  }
})();
