# 从页面到数据库

[返回首页](../README.md) · [需求编号](PRD.md) · [验证步骤](TESTING.md)

## 启动与请求

同一个 NestJS 进程通过 Express 提供静态资源、页面入口和 `/api` 接口。默认监听 `127.0.0.1:3000`。刷新 `/quiz` 时，服务端返回 HTML，Angular Router 再创建 GuessPage。页面读取 `GET /api/ethnic-groups?size=56`，在浏览器中过滤题库、抽题和计分。

| 修改目标 | 代码入口 | 需要一起检查的地方 |
| --- | --- | --- |
| 页面、菜单、游戏 | [客户端](../src/client/main.ts) 中的 App、Api、GuessPage | 登录和退出后的菜单、直接访问页面、答题焦点 |
| 校验、权限、日志、查询 | [服务端](../src/server/main.ts) 中的 DTO、Guard、Controller 和 Store | 前端请求字段与 [集成测试](../tests/api.test.mjs) |
| 内置专题和素材 | [种子数据](../src/server/seed.ts)、[图片](../src/client/photos.json)、[视频](../src/client/videos.json) | 民族名称用于匹配素材，变更时复查图库和题库 |
| 构建与样式 | [构建脚本](../scripts/build.mjs)、[样式入口](../src/client/tailwind.css)、[主题](../public/styles.css) | tsc 编译服务端，esbuild 打包客户端，随后 Tailwind CLI 生成布局样式 |

## 跟踪一次保存笔记

1. 登录用户向 `PUT /api/me/notes/:id` 提交 `{"content":"下次再看扎染工艺"}`。路径中的 id 指向专题。
2. HTTP 中间件分配请求 ID。MemberGuard 根据会话确定用户。ParseIntPipe 转换 id，NoteDto 限制内容非空白且最多 320 个字符。全局 ValidationPipe 拒绝未声明的字段。
3. CollectionController.saveNote 检查专题是否存在，按用户与专题的组合键插入或更新笔记。成功响应为 204，无响应体。
4. HTTP 日志记录路径、状态码和耗时。可用响应头 `X-Request-Id` 对照终端。RequestLog 拦截器记录处理函数信息。业务审计另存于 audit 表。

## 生命周期和存储

Store.onModuleInit 打开 SQLite、创建表并载入内置数据。应用启动完成后 AppModule.onApplicationBootstrap 记录初始化信息。正常关闭时 Store.onModuleDestroy 释放连接。前端 GuessPage.ngOnInit 加载题库，Home.ngOnDestroy 断开视频可见性观察器。

默认数据库为 `data/museum.sqlite`，可通过 `MUSEUM_DB` 更换。users 关联 sessions、favorites 和 notes。favorites 与 notes 分别用复合主键和唯一约束关联用户与 entries。AdminController 在同一事务内修改 entries 并写入 audit，异常时回滚。管理接口展示最近 50 条审计记录。
