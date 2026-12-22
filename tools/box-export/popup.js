'use strict';

const button = document.querySelector('#export');
const statusText = document.querySelector('#status');
const save = document.querySelector('#save');

const pages = new Map([
  ['/en/cooking/prepare', {file:'ingredients.js',field:'inventory',name:'Ingredient Inventory'}],
  ['/en/team/box', {file: 'collect.js', field: 'pokemon', name: 'Pokémon Box'}],
  ['/en/tracker/pokemon-candy', {file: 'tracker.js', field: 'candy', name: 'Pokémon Candy'}],
  ['/en/tracker/friendship-level', {file: 'tracker.js', field: 'friendship', name: 'Friendship Level'}]
]);

function currentPage(url) {
  if (!url) return;
  const {origin, pathname} = new URL(url);
  if (origin === 'https://pks.raenonx.cc') return pages.get(pathname);
}

function message(text, error = false) {
  statusText.textContent = text;
  statusText.classList.toggle('error', error);
}

button.addEventListener('click', async () => {
  button.disabled = true;
  save.hidden = true;
  if (save.href) URL.revokeObjectURL(save.href);
  try {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    const page = currentPage(tab?.url);
    if (!page) {
      message('请打开 RaenonX 英文 Pokémon Box、Pokémon Candy、Recipe Preparer 或 Friendship Level 页面。', true);
      return;
    }
    message(page.field === 'pokemon' ? '正在滚动读取列表。请保持弹窗打开，暂时不要切换页面或操作列表。' : '正在核对 ' + page.name + ' 记录。');
    const [frame] = await chrome.scripting.executeScript({
      target: {tabId: tab.id}, files: [page.file]
    });
    const result = frame?.result;
    if (!result?.data?.[page.field]) {
      message(result?.error || '未读到完整列表，请刷新页面后重试。', true);
      return;
    }
    const blob = new Blob([JSON.stringify(result.data)], {type: 'application/json'});
    save.href = URL.createObjectURL(blob);
    const suffix = page.field === 'pokemon' ? '' : page.field + '-';
    save.download = 'my-sleep-dex-' + suffix + result.data.date + '.json';
    save.hidden = false;
    save.click();
    message('已导出 ' + Object.keys(result.data[page.field]).length + ' 条 ' + page.name + ' 记录。请把 JSON 导入 My Sleep Dex。');
  } catch {
    message('无法读取这个标签页。请回到对应英文页面，刷新后重试。', true);
  } finally {
    button.disabled = false;
  }
});
