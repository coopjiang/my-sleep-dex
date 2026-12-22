// Recipe Preparer displays its saved stock above the meal targets.
(() => {
  'use strict';
  if (location.origin !== 'https://pks.raenonx.cc' ||
      location.pathname !== '/en/cooking/prepare' || document.visibilityState !== 'visible')
    return {error:'请保持英文 Recipe Preparer 页面打开。'};
  const failed = {error:'没有找到完整的 20 项库存。请等待食材图标和数量加载完毕再试。'};
  const visible = el => el.getBoundingClientRect().width && getComputedStyle(el).visibility === 'visible';
  const ingredient = img => (img.currentSrc || img.src || '').replace(/%2f/ig, '/')
    .match(/\/images\/ingredient\/(\d+)\.png(?:[?&#]|$)/)?.[1];
  const field = el => ['text','number','tel'].includes(el.type);
  const stock = [...document.querySelectorAll('input')].filter(el=>field(el)&&visible(el))
    .map(el=>el.parentElement?.parentElement)
    .find(group=>group && [...group.querySelectorAll('img')].filter(el=>visible(el)&&ingredient(el)).length === 20);
  if (!stock) return failed;
  const inventory = {}, seen = new Set();
  let key = null;
  for (const el of stock.querySelectorAll('img,input')) {
    if (!visible(el)) continue;
    if (el.tagName === 'IMG') {
      key = ingredient(el);
      if (!key) continue;
      if (seen.has(key) || !/^(?:[1-9]|1\d|20)$/.test(key)) return failed;
      seen.add(key);
    } else if (key && field(el)) {
      const text=el.value.trim();
      if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return failed;
      const n=Number(text.replaceAll(',',''));
      if(n>1e6 || (inventory[key] != null && inventory[key]!==n)) return failed;
      inventory[key]=n;
    }
  }
  if (Object.keys(inventory).length!==20) return failed;
  const now=new Date();
  const date=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  return {data:{format:'my-sleep-dex/1',date,inventory}};
})();
