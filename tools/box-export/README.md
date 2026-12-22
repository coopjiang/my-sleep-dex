# 把 RaenonX 记录导入 My Sleep Dex

适用于电脑上的 Chrome 或 Brave。扩展按页面分别导出 Pokémon Box、Pokémon Candy、Friendship Level 和 Ingredient Inventory。它只读取你在 RaenonX 英文页面已经能看到的记录，不会连接游戏账号，也不处理 `system.db`。如果 RaenonX 里的进度没有更新，导出的内容也会保留旧进度。

## 首次安装

1. 在电脑上打开 `chrome://extensions` 或 `brave://extensions`，开启「开发者模式」。
2. 点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的 `box-export` 文件夹。

## 每次更新

1. 登录 RaenonX，按下表选一个页面，清除搜索和筛选，等记录加载完整。
2. 点击浏览器工具栏中的 **My Sleep Dex · Pokébox Export**，再点 **导出当前页面**。扩展会核对条数。读取 Pokémon Box 时会滚动列表，期间请保持弹窗打开，避免切换标签页或手动滚动。
3. 在 My Sleep Dex 的 **Pokémon Box** 页面打开「导入 / 导出」，选择下载的 JSON，核对数量和日期后再确认。每个文件只更新对应的一类记录，会覆盖该类中的手动修改。建议先导出本地备份。
4. 如果还要更新其他类别，切到对应页面，重复以上步骤，也可以同时选择 4 个互不重叠的 JSON 文件导入。iPhone 可用 AirDrop 或「文件」接收 JSON，再在手机上的 My Sleep Dex 导入。不同设备的本地数据各自保存。

| 英文页面 | 导出前的操作 | 文件内容 |
| --- | --- | --- |
| [Pokémon Box](https://pks.raenonx.cc/en/team/box) | 确认 **100%**，保留完整卡片视图，等 Ingredient Rate、Strength 和各项产量出现 | 可见的个体属性和产量 |
| [Pokémon Candy](https://pks.raenonx.cc/en/tracker/pokemon-candy) | 手动点 **Load All**，等全部图标和 Owned 数值出现 | 每个家族的所有形态及 Candy 数量，空白保留为未知 |
| [Friendship Level](https://pks.raenonx.cc/en/tracker/friendship-level) | 手动点 **Load All**，等全部图标和数值出现 | 已填写的 Friendship Level，空白不记为零 |
| [Recipe Preparer](https://pks.raenonx.cc/en/cooking/prepare) | 等 20 项食材数量加载完成 | 保存的 Ingredient Inventory，只在 Bag 中使用，不会改变配队模拟的起始食材 |

文件名以 `my-sleep-dex-` 开头。两张追踪表的文件名还会标注 `candy` 或 `friendship`。日期是导出当天，产量沿用当时页面的设置。不会补算未显示的 EXP、Seed 或库存，也不会重新模拟配队。JSON 包含个人游戏记录，请自行保管。

## 导出失败

如果条数不一致、筛选未清除或卡片字段缺失，扩展会停止且不下载部分数据。请尝试刷新页面，关闭遮挡弹窗，恢复 View Config 的完整视图，或再次手动点 **Load All**。当前版本按 260 个图鉴条目、110 个 Candy 家族核对两张追踪表。若 RaenonX 新增形态或更改页面布局，可能需要更新扩展。

扩展只申请 `activeTab` 和 `scripting`，点击时只在上表中的英文页面运行。它不读账号凭据、网页存储或接口，不上传数据。滚动可能触发 RaenonX 自身加载图片。
