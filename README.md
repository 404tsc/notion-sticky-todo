# Notion Sticky To-do · Notion 便利贴待办

An always-on-top desktop sticky note that shows **today's to-dos** and **follow-ups** from your own Notion database, and writes changes back. Just connect your Notion — no other account or service needed.

一个一直浮在桌面最前面的小便利贴，显示你自己 Notion 数据库里的**今日待办**、**接下来一周的安排**和**待跟进**，打勾、添加都会直接写回 Notion。只需要连接你自己的 Notion，不依赖任何其他账号或服务。

---

## 中文

### 功能
- **🔥 今日**：截止日期是今天的事，加上过期还没完成的（标红）。打勾 → Notion 里状态改为「完成」。
- **📅 接下来**：截止日期在明天到 7 天内、还没完成的事，按日期排序，标出「明天」或「周三 12/9」。
- **🔔 待跟进**：填了跟进日期、还没完成的事，按日期排序；到期的标红「今天该问」。
- **添加**：一句话加任务，可选「今日 / 明天做 / 下周做」（填截止日期）或「明天跟进 / 下周跟进」（填跟进日期），自动填好日期。
- **折叠**：整个便利贴可以收成一条（点 ^ 或双击标题栏），三个板块也能各自折叠，折叠后空间让给其他板块。
- **置顶 / 大小 / 位置**：默认一直置顶（底部可关），拖动边缘调大小，下次打开记得位置和大小。
- **自动同步**：每分钟从 Notion 刷新一次，也可以点 ⟳ 手动刷新。

### 第一步：准备 Notion 数据库
需要一个包含下面字段的数据库（字段名不同也行，在便利贴的设置里改）：

| 字段（默认名） | 类型 | 说明 |
| --- | --- | --- |
| 任务名称 | 标题 | |
| 状态 | 状态 或 单选 | 需要有「未开始」「完成」两个选项（名字可在设置里改） |
| 截止日期 | 日期 | 决定出现在「今日」还是「接下来」 |
| 跟进日期 | 日期 | 决定是否出现在「待跟进」 |
| 优先级 | 单选 | 可选：高 / 中 / 低 |
| 分类 | 单选 | 可选 |

### 第二步：创建 Notion 集成（拿到密钥）
1. 打开 <https://www.notion.so/profile/integrations>，点「新建集成」，类型选**内部（Internal）**，选好你的工作区。
2. 在集成的「功能 / Capabilities」里勾上**读取内容、更新内容、插入内容**。
3. 复制 **Internal Integration Secret**（以 `ntn_` 开头）。
4. 打开你的待办数据库，点右上角 **···** → **连接（Connections）** → 添加刚才的集成。**这一步漏了会提示找不到数据库。**

### 第三步：安装便利贴

**方式 A：下载安装包（推荐，Windows）**
1. 到 [Releases 页面](https://github.com/404tsc/notion-sticky-todo/releases/latest) 下载 `Notion-Sticky-Todo-Setup-x.x.x.exe`。
2. 双击安装。因为安装包没有购买代码签名证书，Windows 可能提示「Windows 已保护你的电脑」：点**更多信息 → 仍要运行**即可。
3. 安装后桌面和开始菜单会有「Notion 便利贴」。

**方式 B：从源码运行（Windows / macOS / Linux）**
需要先安装 [Node.js](https://nodejs.org)（18 或更新版本）。然后：

```bash
git clone https://github.com/404tsc/notion-sticky-todo.git
cd notion-sticky-todo
npm install
npm start
```

两种方式共用同一份本机设置，切换时不用重新填写。

第一次打开会显示设置页：粘贴**密钥**和**数据库链接**（在浏览器里打开数据库，复制地址栏的链接），点「保存并连接」即可。以后随时可以点底部的「设置」修改。

### 隐私
- 便利贴只和 `api.notion.com` 通信，没有任何其他服务器。
- 密钥用系统自带的加密（Windows DPAPI / macOS 钥匙串）保存在你自己电脑的应用数据文件夹里，不在代码目录里，也不会被提交到 Git。
- 页面本身拿不到密钥：所有 Notion 请求都由 Electron 主进程发出。

### 常见问题
- **提示「密钥无效」**：重新复制一次集成密钥，注意不要多复制空格。
- **提示「找不到这个数据库」**：确认已经在数据库的 ··· → 连接 里添加了集成；确认链接是数据库本身，而不是数据库里某一页。
- **提示缺少字段**：在设置 → 字段名 里改成你数据库里的实际名字。

### 开发
```bash
npm test       # 用模拟的 Notion 接口测试 notion.js，不需要真实账号
npm run dist   # 打包 Windows 安装包，输出到 dist/
```
发布新版本：改 `package.json` 里的 `version` → `npm run dist` → 在 GitHub 新建 Release，上传 `dist/` 里的 `Notion-Sticky-Todo-Setup-<版本>.exe`。
文件结构：`main.js`（窗口、设置、密钥存储）· `notion.js`（Notion API）· `preload.js`（页面和主进程之间的桥）· `renderer/`（便利贴界面）。

---

## English

### Features
- **🔥 Today** – tasks due today, plus overdue unfinished ones (in red). Ticking sets the Notion status to done.
- **📅 Upcoming** – unfinished tasks due in the next 7 days (after today), soonest first, labelled "明天" (tomorrow) or with weekday and date.
- **🔔 Follow-ups** – everything with a follow-up date that isn't done, soonest first; due ones are highlighted.
- **Quick add** – due today / tomorrow / next week (sets the due date), or follow up tomorrow / next week (sets the follow-up date).
- **Fold** – collapse the note to a one-line strip (^ or double-click the title bar), or fold any of the three sections; the others take the space.
- **Always on top** (toggle in the footer), resizable, remembers its size and position.
- **Sync** every minute, or on demand with ⟳.

### 1. Your Notion database
Properties (rename them in the app's settings if yours differ): title `任务名称`, status `状态` (status or select, with "未开始" = to do and "完成" = done), dates `截止日期` (due) and `跟进日期` (follow-up), optional selects `优先级` (高/中/低 or High/Medium/Low) and `分类`. English names work fine.

### 2. A Notion integration
1. Go to <https://www.notion.so/profile/integrations> and create an **internal** integration.
2. Give it **Read, Update and Insert content** capabilities, and copy its secret (`ntn_…`).
3. In your database, open **··· → Connections** and add the integration.

### 3. Install it
**Windows installer:** download `Notion-Sticky-Todo-Setup-x.x.x.exe` from [Releases](https://github.com/404tsc/notion-sticky-todo/releases/latest). It isn't code-signed, so Windows SmartScreen may warn: click **More info → Run anyway**.

**From source** (any OS), with [Node.js](https://nodejs.org) 18+:
```bash
git clone https://github.com/404tsc/notion-sticky-todo.git
cd notion-sticky-todo
npm install
npm start
```
On first launch, paste the secret and your database link, then click **保存并连接** (save & connect).

### Privacy
The app talks only to `api.notion.com`. Your secret is encrypted with the OS keystore and stored in the app's user-data folder on your machine — never in the repo. The page itself can't read it; all Notion calls go through Electron's main process.

### License
[MIT](LICENSE)
