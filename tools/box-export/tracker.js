// Reads only the currently displayed tracker. The user must choose Load All.
(() => {
  'use strict';
  const candy = location.pathname === '/en/tracker/pokemon-candy';
  if (location.origin !== 'https://pks.raenonx.cc' ||
      (!candy && location.pathname !== '/en/tracker/friendship-level') ||
      document.visibilityState !== 'visible') {
    return {error: '请保持英文 Pokémon Candy 或 Friendship Level 页面打开。'};
  }

  // Mirrors dex.js so a filtered or partially loaded list cannot overwrite a full tracker.
  const expected = new Set([
    '1 2 3 4 5 6 7 8 9 10 11 12 19 20 23 24 25 9001 9001-A2 9002 9007 26 27 28 35',
    '36 37 7006 38 7007 39 40 50 51 52 53 54 55 56 57 58 7045 59 7046 69 70 71 74 75 76',
    '79 80 81 82 83 84 85 92 93 94 95 104 105 113 115 122 127 132 133 9004 9005 9005-A2 134 135 136',
    '147 148 149 150 151 152 153 154 155 156 157 158 159 160 172 173 174 175 176 177 178 179 180 181 185',
    '194 7054 195 196 197 198 199 200 202 208 213 214 215 225 228 229 242 243 244 245 246 247 248 252 253',
    '254 255 256 257 258 259 260 280 281 282 287 288 289 302 303 304 305 306 311 312 316 317 328 329 330',
    '333 334 353 354 359 360 363 9006 364 365 371 372 373 380 381 387 388 389 390 391 392 393 394 395 403',
    '404 405 425 426 429 430 438 439 440 442 447 9009 448 453 454 459 460 461 462 468 470 471 475 488 491',
    '517 518 546 547 557 558 590 591 627 628 696 697 700 701 702 710 710-A2 710-A3 710-A4 711 711-A2 711-A3 711-A4 714 715',
    '736 737 738 742 743 759 760 764 777 778 780 845 848 849 8001 872 873 906 907 908 909 910 911 912 913',
    '914 921 922 923 957 958 959 974 975 980'
  ].join(' ').split(' '));
  const incomplete = '数据未加载完整。请清除筛选，手动点击 Load All，等全部图标出现后重试。';
  const conflict = '同一 Pokémon 有不同的数值或重复的分组。请确认页面已保存，刷新后再试。';
  const invalid = '无法识别页面中的数值。请输入整数或留空，等页面保存后重试。';

  function visible(el) {
    if (!el) return false;
    const {width, height} = el.getBoundingClientRect();
    if (!width || !height) return false;
    const style = getComputedStyle(el);
    return style.visibility === 'visible' && style.opacity !== '0';
  }
  function species(el) {
    const ids = new Set();
    for (const img of el.querySelectorAll('img')) {
      if (!visible(img)) continue;
      const m = (img.currentSrc || img.src || '').replace(/%2f/ig, '/')
        .match(/\/images\/pokemon\/icons\/(?:shiny\/)?(\d{1,5}(?:-A[2-4])?)\.png(?:[?&#]|$)/);
      if (m) ids.add(m[1]);
    }
    return [...ids];
  }

  const label = candy ? /\bOwned\b/ : /\bFriendship Level\b/;
  const rows = new Map();
  const seen = new Set();
  for (const input of document.querySelectorAll('input')) {
    if (!['text', 'number', 'tel'].includes(input.type) || !visible(input)) continue;
    const row = input.parentElement?.parentElement;
    const text = row?.innerText;
    if (!text || text.length >= 240 || !label.test(text)) continue;
    const family = species(row);
    if (!family.length) continue;
    if ((!candy && family.length !== 1) || family.some(id => !expected.has(id))) {
      return {error: '页面图鉴与当前版本不一致，未导出。请检查图鉴版本。'};
    }

    const raw = input.value.trim();
    if (raw && !/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw)) return {error: invalid};
    const count = raw === '' ? null : Number(raw.replaceAll(',', ''));
    if (count !== null && (!Number.isSafeInteger(count) || count > (candy ? 1e7 : 1e6))) return {error: invalid};
    const key = [...family].sort().join(',');
    if (rows.has(key)) {
      if (rows.get(key).count !== count) return {error: conflict};
      continue;
    }
    if (family.some(id => seen.has(id))) return {error: conflict};
    rows.set(key, {family, count});
    family.forEach(id => seen.add(id));
  }

  if (seen.size !== expected.size || (candy && rows.size !== 110)) return {error: incomplete};
  const now = new Date();
  const date = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const data = {format: 'my-sleep-dex/1', date};
  const present = [...rows.values()].filter(row => row.count !== null);
  if (!present.length) return {error: '所有数值都为空，未导出。请等待页面加载完整后重试。'};
  if (candy) data.candy = [...rows.values()];
  else data.friendship = Object.fromEntries(present.map(row => [row.family[0], row.count]));
  return {data};
})();
