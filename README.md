# 万象同源 · 民族文化数字展馆

**项目讲解视频**　[▶ B 站在线观看](https://www.bilibili.com/video/BV1ju2azJE6x/) · [下载 MP4 原片（131.4 MiB）](videos/minzu-culture-museum-demo.mp4) · [视频目录](videos/)

在 GitHub 视频文件页点击 **Download raw file** 可下载原片。若本地克隆后 MP4 只有几行文本，请安装 [Git LFS](https://git-lfs.com/)，在仓库根目录执行 `git lfs install` 和 `git lfs pull`。

Web 课程期末全栈项目。游客可以查找民族索引和文化专题。注册用户可以收藏条目、为每个条目记录一则私人笔记。管理员可以修改专题并查看审计日志。数据库包含 56 个民族条目，每条均有独立的文化专题。索引页默认显示全部 56 个。

游客可以从主菜单进入「猜民族」（`/quiz`）。每轮从带图片的民族条目中抽取 10 道四选一题，作答后可以查看图片来源、对应专题和本轮成绩。

首页「节庆现场」会循环播放本地文化短片，可暂停或手动切换。相关民族详情页可单独播放视频。短片、图片来源及授权见 public/assets/CREDITS.md。

## 开发与协作

首次运行请看下方 Windows 启动说明。以下文档在项目完善阶段补充，供组员和 AI 编程助手共同使用。

| 想了解什么 | 从这里开始 |
| --- | --- |
| 接手任务前需要注意什么 | [AGENTS.md 开发规范](AGENTS.md) |
| 每次提出了什么需求、改了哪些文件 | [AI 开发日志](docs/AI-DEVLOG.md) · [提示词记录](docs/PROMPTS.md) |
| 各角色能做什么，怎样算完成 | [需求与验收条件](docs/PRD.md) |
| 页面、接口和数据库如何配合 | [架构与请求流程](docs/ARCHITECTURE.md) |
| 哪些功能还需要补测 | [任务清单](docs/TASKS.md) |
| 如何运行集成测试和手动验收 | [测试指南](docs/TESTING.md) |

## 前端样式

项目使用 Angular 和 Tailwind CSS 4。首页和民族索引的卡片网格在 591px、901px 两个断点切换为两列、三列。分类筛选、游戏选项、视频控制和管理页也使用 Tailwind 布局。组件模板见 src/client/main.ts，工具类以 tw: 开头。
src/client/tailwind.css 引入主题和工具类，保留 public/styles.css 中的展馆配色、字体和动画。构建时 Tailwind CLI 扫描模板并生成 public/tailwind.css，运行时由本地服务器提供。

## Windows 启动

从 Git 克隆后，先在项目根目录执行 npm.cmd ci 和 npm.cmd run build，再双击“启动展馆.cmd”。修改模板中的工具类后需重新构建。

已构建的项目可双击 `启动展馆.cmd`。脚本默认选择可用端口，服务就绪后会在默认浏览器中打开首页。终端也会显示实际网址。Windows 的 PATH 中没有 Node.js 时，脚本会查找项目内置运行时、常见安装目录以及本机 Codex 缓存的 Node.js。若把项目复制到另一台电脑，建议先安装 [Node.js 24 LTS](https://nodejs.org/)。脚本运行期间请保持终端窗口打开。

推荐 Node.js 24 LTS。最低要求为 Node.js 22.13。启动命令在项目目录运行。

```powershell
npm ci
npm run build
npm start
```

浏览器打开 http://127.0.0.1:3000 。若已安装 pnpm，可使用 `pnpm install`、`pnpm run build`、`pnpm start`。已安装依赖时，直接运行 `node --disable-warning=ExperimentalWarning dist/main.js` 也可以启动。端口如被占用，可在 PowerShell 中先设置 `$env:PORT = '3001'`。

### 注册与登录

账号为 3–24 位英文字母、数字或下划线，忽略大小写和首尾空格。新密码为 8–72 位，区分大小写，首尾不能有空白字符。注册需确认密码，成功后自动登录。已登录时先退出，再注册其他账号。

同名注册不会覆盖原账号。遇到“账号已存在”时点击表单下方的“前往登录”，核对账号和密码。旧版密码仍按原样检查，包括原先输入的空格。账号保存在各自运行环境的 SQLite 数据库中，重新克隆项目或更换电脑不会自动同步账号。请勿删除数据库来解决登录问题。

### 管理员演示

第一次建立管理员时，在运行 `npm start` 的同一 PowerShell 窗口先设置以下环境变量。请将示例密码改为自己的演示密码，并与他处账号密码分开。

```powershell
$env:MUSEUM_ADMIN_NAME = 'museum_admin'
$env:MUSEUM_ADMIN_PASSWORD = '请换成至少八位的演示密码'
npm start
```

已有管理员账号的密码不会在启动时覆盖。数据库保存在 `data/museum.sqlite`。普通用户从网页的“注册”入口创建。退出后可切换到管理员账号，观察菜单变化。

## 路由与 API

页面路径：`/`、`/ethnic-groups`、`/ethnic-groups/:id`、`/quiz`、`/login`、`/register`、`/my/favorites`、`/my/notes`、`/admin/ethnic-groups`。关键词、分类和页码保存在查询参数中，可复制链接。Express 对前端路由提供 HTML 入口，Angular Router 再解析页面。

| 方法 | 资源 | 访问权限 |
| --- | --- | --- |
| GET | /api/health | 所有人 |
| GET | /api/ethnic-groups?q=扎染&page=1 | 所有人 |
| GET | /api/ethnic-groups/:id | 所有人 |
| POST | /api/users | 注册 |
| POST / DELETE | /api/sessions（登录） / /api/sessions/current（登出） | 会话 |
| GET | /api/users/me | 返回当前身份与动态菜单 |
| GET | /api/me/favorites、/api/me/notes | 登录 |
| PUT / DELETE | /api/me/favorites/:id | 登录 |
| PUT / DELETE | /api/me/notes/:id | 登录 |
| PATCH | /api/admin/ethnic-groups/:id | 管理员 |
| GET | /api/admin/audit-logs | 管理员 |

## 课程要求对应位置

- **路由与 handler**　`src/server/main.ts` 中的 Controller 以资源分组，HTTP 方法映射到处理函数。例如 `CatalogController.detail()` 处理详情，`CollectionController.saveNote()` 处理指定民族的个人笔记。
- **生命周期**　Nest 的 `onModuleInit` 打开数据库、建表和导入索引；`onApplicationBootstrap` 记录应用初始化；正常关闭时 `onModuleDestroy` 释放连接。Angular 组件的 `ngOnInit` 拉取数据。
- **Schema validation**　全局 `ValidationPipe` 执行 DTO 校验和类型转换，拒绝未知字段。请求体、查询参数与整型 ID 分别校验。SQLite 的外键、唯一键和角色 CHECK 提供第二层约束。
- **动态菜单**　前端根组件读取 `GET /api/users/me` 的菜单。登录、退出后刷新。服务端使用 Guard 独立检查接口权限，直接访问管理 URL 也需要管理员身份。
- **日志**　HTTP 中间件给请求分配 ID 并记录状态码和耗时，包含校验失败；Interceptors 记录实际进入的处理函数及耗时；管理员修改数据与审计记录同一事务提交。请求日志写到终端，管理审计持久化到 SQLite。
- **会话**　浏览器保存 HttpOnly、SameSite=Strict 的 Cookie，服务器只存会话标识摘要。密码使用随机盐的 scrypt。项目默认绑定本机，部署到 HTTPS 时需配置安全 Cookie、代理和限流。

## 答辩演示

1. 搜索「扎染」并打开白族详情。复制详情地址到新标签页，展示资源 URL 与直接访问。
2. 注册普通用户并登录。收藏一项、保存笔记，再到两个个人菜单分别查看记录。
3. 退出后用管理员账号登录。编辑一个专题，在后台查看对应审计日志。
4. 打开浏览器开发者工具的 Network 面板，访问 `/api/ethnic-groups?page=0`，展示 400 和响应里的 `X-Request-Id`。用 ID 对照终端日志。
5. 运行 `npm test` 查看自动化校验。测试前执行 `npm run build`，测试使用临时数据库。

专题文字为课程导览资料。进一步查阅可使用中国非物质文化遗产网（https://www.ihchina.cn/）以及 UNESCO 非遗名录（https://ich.unesco.org/）。页面上的每张图片均附原始来源、作者与许可说明。图源也逐条汇总在 `public/assets/CREDITS.md`。其中标注“跨境文化参考”的图片用于说明同源或相关族群的文化面貌；媒体报道图片仅用于课程学习引用，未作为开放许可素材再分发。

已有 SQLite 数据库会在下次启动时更新内置条目。用户、收藏、笔记和已有的管理员编辑会保留。
