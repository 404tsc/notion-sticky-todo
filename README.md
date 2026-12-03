# Notion Sticky To-do · Notion 便利贴待办

A small always-on-top sticky note for your desktop that shows **today's to-dos** and **follow-ups** from a Notion database, and writes back to it. Built as a [Claude](https://claude.ai) artifact.

一个桌面置顶的小便利贴，显示 Notion 数据库里的**今日待办**和**待跟进**，并且可以直接写回 Notion。基于 [Claude](https://claude.ai) 的 artifact 运行。

---

## 中文

### 功能
- **🔥 今日**：截止日期是今天的事；过期未完成的也会显示并标红。打勾 → Notion 状态改为「完成」。
- **🔔 待跟进**：所有填了跟进日期、未完成的事，按日期排序；到期的标红「今天该问」。
- **添加**：一句话加任务，可选「今日 / 明天跟进 / 下周跟进」，自动填好对应日期。
- **折叠**：整个便利贴可以收成一条，两个板块也能各自折叠。
- **桌面悬浮**：在 Claude 桌面 App 里可安装成独立小窗，一直置顶，可自由调整大小并记住。
- **自动同步**：每分钟从 Notion 刷新一次，也可以手动刷新。

### 运行条件（重要）
这个页面**只能在 Claude 里运行**：读写 Notion 依靠的是 Claude 的 Notion 连接器（artifact 的 `mcp` 能力），桌面悬浮依靠 Claude 桌面 App 的 `desktop` 能力。直接在浏览器里打开 `index.html` 无法连接 Notion。

你需要：
1. 一个 Claude 账号，并在 claude.ai **设置 → 连接器** 里连上 Notion。
2. 一个 Notion 待办数据库（字段见下）。

### Notion 数据库需要的字段
| 字段（默认名） | 类型 | 说明 |
| --- | --- | --- |
| 任务名称 | 标题 | |
| 状态 | 状态 | 需要有「未开始」「完成」两个选项 |
| 截止日期 | 日期 | 决定是否出现在「今日」 |
| 跟进日期 | 日期 | 决定是否出现在「待跟进」 |
| 优先级 | 单选 | 可选：高 / 中 / 低 |
| 分类 | 单选 | 可选 |

字段名不同也没关系，改 `index.html` 里 `CONFIG.FIELDS` 即可。

### 需要建的两个视图
便利贴读取的是**保存好的视图**（view 模式不占 Notion 免费版的查询额度）。在数据库里建两个视图：

- **便利贴·今日**：筛选 =（截止日期 是 今天 且 状态 不是 已归档）或（截止日期 早于 今天 且 状态 不是 完成）；按优先级排序。
- **便利贴·跟进**：筛选 = 跟进日期 不为空 且 状态 不是 完成；按跟进日期升序。

> 小技巧：可以直接让 Claude 帮你建，比如「在我的待办数据库里按 README 建这两个视图」。

### 安装步骤
1. 打开 `index.html`，在顶部 `CONFIG` 里填入：
   - `DATABASE_ID`：数据库链接里那串 32 位 ID
   - `DATA_SOURCE_ID`：数据源 ID（让 Claude 「fetch 我的待办数据库」，在 `collection://…` 里找到）
   - `VIEW_TODAY` / `VIEW_FOLLOW`：两个视图链接里 `?v=` 后面的 ID
2. 在 Claude 对话里把这个文件发给 Claude，请它「把这个 HTML 发布成 artifact，并声明 Notion 连接器的 `notion-query-data-sources`、`notion-update-page`、`notion-create-pages` 三个工具和 `desktop` 能力」。
3. 打开 artifact，允许它访问 Notion。
4. 在 Claude 桌面 App 里打开，点底部「装成桌面便利贴」，再点「悬浮置顶」并允许，就会一直浮在最前面。

### 隐私
页面不收集任何数据；所有读写都通过你自己的 Claude 账号和 Notion 连接器完成，只有你自己能看到你的待办。

---

## English

### Features
- **🔥 Today** – tasks due today, plus overdue unfinished ones (flagged red). Ticking sets the Notion status to done.
- **🔔 Follow-ups** – everything with a follow-up date that isn't done, sorted by date; due ones are highlighted.
- **Quick add** – add a task for today, or a follow-up for tomorrow / next week.
- **Fold** – collapse the whole note into a one-line strip, or fold each section separately.
- **Desktop overlay** – install it from the Claude desktop app as a small always-on-top window; resizable, remembers its size.
- **Live sync** – refreshes from Notion every minute, or on demand.

### Requirements (important)
This page **only runs inside Claude**. It reads and writes Notion through Claude's Notion connector (the artifact `mcp` capability) and floats on the desktop through the Claude desktop app (`desktop` capability). Opening `index.html` in a normal browser won't connect to Notion.

You need a Claude account with the **Notion connector** added (claude.ai → Settings → Connectors), and a Notion to-do database.

### Database properties
Title `任务名称`, status `状态` (with "未开始" = to do and "完成" = done), dates `截止日期` (due) and `跟进日期` (follow-up), optional selects `优先级` (高/中/低) and `分类`. Rename them in `CONFIG.FIELDS` / `CONFIG.STATUS` to match your database (English names work fine).

### Two saved views
The note reads **saved views** (view-mode queries don't use the Notion free plan's query allowance):
- **Today**: (due is today AND status is not archived) OR (due is before today AND status is not done); sort by priority.
- **Follow-up**: follow-up date is not empty AND status is not done; sort by follow-up date ascending.

### Setup
1. Fill in `CONFIG` at the top of `index.html`: database ID, data source ID, and the two view IDs (the `?v=` part of each view URL).
2. Give the file to Claude and ask it to publish it as an artifact, declaring the Notion connector tools `notion-query-data-sources`, `notion-update-page`, `notion-create-pages` and the `desktop` capability.
3. Open the artifact and allow Notion access.
4. In the Claude desktop app, click **装成桌面便利贴** (install as desktop app), then **悬浮置顶** (float on top).

### License
[MIT](LICENSE)
