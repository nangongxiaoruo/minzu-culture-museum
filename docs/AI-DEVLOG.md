# AI 辅助开发日志

[提示词原文与节选](PROMPTS.md) · [开发约定](../AGENTS.md) · [验收指南](TESTING.md)

## 记录范围

2026-12-30 根据对话和 Git 历史回溯整理 P01–P09。P10 从本次工作开始记录。点击编号可查看当时的需求。日期采用 Git 提交日期，早期各轮修改的具体时间无法从仓库确认。

## 2026-12-28 首次入库

[1317314](https://github.com/nangongxiaoruo/minzu-culture-museum/commit/1317314ee9e3bd0ecefa14665ee6db20c426435c) 一次性收录了此前多轮迭代。下表按需求拆解这个版本，文件列用于定位实现。没有每轮独立的差异记录，无法逐行判定作者。

| 提示词 | 用户提出的需求或反馈 | AI 协助完成的工作 | 相关文件与复核要点 |
| --- | --- | --- | --- |
| [P01](PROMPTS.md#p01) | 提出民族文化选题、全栈技术和课程考核重点 | 搭建 Angular 页面与 NestJS 接口，接入 SQLite，实现角色菜单、DTO 校验、生命周期钩子与请求日志 | `src/client/main.ts`、`src/server/main.ts`。对照不同角色的菜单及接口权限 |
| [P02](PROMPTS.md#p02) | 用户发现只显示 44 个民族，要求补齐并换图 | 整理 56 个专题与图片映射，补充出处记录 | `src/server/seed.ts`、`src/client/photos.json`、`public/assets/CREDITS.md`。数量有自动断言，图文对应需人工复核 |
| [P03](PROMPTS.md#p03) | 要求看图与文字猜民族 | 增加 /quiz 路由、随机选项、文字线索、答题反馈和计分 | `src/client/main.ts` 的 GuessPage、`src/server/main.ts`。测试覆盖页面入口，连续作答需浏览器验收 |
| [P04](PROMPTS.md#p04) | 希望双击直接进入展馆 | 调整启动脚本，默认请求空闲端口，服务就绪后打开浏览器 | `启动展馆.cmd`、`src/server/main.ts`。首次使用前仍需安装依赖并构建 |
| [P05](PROMPTS.md#p05) | 要求页面有流动感 | 加入光影、波纹和滚动入场动画，处理减少动态效果偏好 | `public/styles.css`。在系统动态效果开关两种状态下复查 |
| [P06](PROMPTS.md#p06) | 要求首页视频轮播及专题配图 | 接入本地短片、切换控件和详情页媒体，维护素材清单 | `src/client/main.ts`、`src/client/videos.json`、`src/client/photos.json`、`public/assets/CREDITS.md`。核对播放及授权范围 |
| [P07](PROMPTS.md#p07) | 要求采用现代 CSS 框架 | 引入 Tailwind CSS 4，配置 tw: 前缀与构建步骤，调整响应式布局 | `package.json`、`src/client/tailwind.css`、`src/client/main.ts`。复查断点附近的布局 |
| [P08](PROMPTS.md#p08) | 提供仓库地址并要求提交项目 | 整理代码、素材与启动说明，排除本地数据库和构建产物，提交并核对远端 main | `.gitignore`、`README.md` 及首次提交文件。首次入库时已从本地克隆验证安装、构建和测试 |

## 2026-12-30 工程文档

**[P09](PROMPTS.md#p09) · [ed0327d](https://github.com/nangongxiaoruo/minzu-culture-museum/commit/ed0327dcf6d9ffc355169245bb02247f77975366)**

用户明确希望引入 AI 编程代理规范。AI 根据现有代码整理 `AGENTS.md`、`README.md`、`docs/PRD.md`、`docs/ARCHITECTURE.md`、`docs/TASKS.md` 和 `docs/TESTING.md`。这些约定在首版之后引入。

当次执行 `npm run build`、`npm test`，构建成功，1 项集成测试通过。核对了 32 个仓库内链接。浏览器专项验收见 [待办清单](TASKS.md)。

## 2026-12-30 开发记录

**[P10](PROMPTS.md#p10) · 随本条记录一同提交**

用户要求能逐次查看修改和提示词。AI 回查项目对话及两次提交，新增 `docs/AI-DEVLOG.md` 和 `docs/PROMPTS.md`，在 `README.md` 增加导航，在 `AGENTS.md` 补充维护规则。

本次检查文档相对路径、提示词锚点、历史提交及 Git 差异。仅改文档，未重跑应用测试。可用以下命令定位本条记录的首次提交。

```sh
git log --diff-filter=A --oneline -- docs/AI-DEVLOG.md
```

## 2027-01-01 项目讲解视频

**[P11](PROMPTS.md#p11) · 用户提供原始屏幕录像，要求在仓库内建立专门目录。**

AI 将原片复制到 [videos 目录](../videos/minzu-culture-museum-demo.mp4)，在 README.md 添加下载入口。文件超过普通 Git 单文件限制，.gitattributes 仅对 videos 目录下的 MP4 使用 Git LFS。同步更新本日志和 PROMPTS.md。

用 Get-FileHash 核对了原片和副本，SHA-256 与 Git LFS 指针一致，大小为 137795101 字节。没有剪辑或转码，未逐帧检查画面。本次未改应用代码，未重跑应用测试。可用 `git log --oneline --grep=P11` 查询提交。

## 2027-01-01 注册和登录反馈

**[P12](PROMPTS.md#p12) · 用户报告注册后登录提示账号或密码不正确，再次注册受阻。**

AI 用临时数据库复现了注册密码末尾有空格而登录时省略空格导致的 401，无法据此确定原账号的原因。修改 src/client/main.ts 和 src/server/main.ts，增加密码确认与显示、账号首尾空格处理、重名引导和登录身份复核。旧密码仍按原值验证。保留同名唯一约束，不覆盖用户记录。

更新 tests/api.test.mjs、README.md、docs/TESTING.md 和两份开发记录。npm run build 和 npm test 通过。Edge 使用临时账号验证了错误提示、重新登录、页面刷新和第二个账号注册。在 375 像素宽度验证了注册后返回专题，模拟身份查询仍为游客时检查了提示。未使用原用户账号，也未修改实际数据库。可用 git log --oneline --grep=P12 查找提交。

## 2027-01-01 讲解视频在线播放

**[P13](PROMPTS.md#p13) · 用户要求保留 Git LFS 原片并提供在线入口。**

用户在 B 站完成登录。AI 使用仓库原片投稿，从创作中心核对稿件号，并将 [B 站播放页](https://www.bilibili.com/video/BV1ju2azJE6x/) 与原片入口放在 README.md 顶部。同步维护 docs/PROMPTS.md 和 docs/AI-DEVLOG.md。

投稿页确认投递成功，公开播放取决于平台审核。原片 SHA-256 与 P11 的 Git LFS 对象一致。仅更新文档，未重跑应用测试。可通过 git log --oneline --grep=P13 查询提交。
