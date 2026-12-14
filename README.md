# NextGen Avatar 工作台

[正式工作台](https://www.nextgenavatar.com/app/) · [官网](https://www.nextgenavatar.com/)

本仓库包含客户工作台、制作后台、服务端 API 和数据库迁移。客户可以购买视频额度、策划内容、提交素材、审核初稿并下载成片。制作团队通过后台管理订单、审核授权、分派任务和交付视频。

官网独立部署，通过 `/app/` 接入工作台。仓库中的 `public/marketing/` 提供工作台使用的静态资源，完整官网源码由官网仓库维护。

## 本地运行

开发环境使用 Node.js 22.14 和 npm。在仓库根目录运行以下命令。已有 `.env.local` 时请保留原文件。

```powershell
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

按[配置模板](.env.example)填写测试环境变量，保持 `VITE_APP_ENV=local`。只查看示例界面时可设置 `VITE_DATA_MODE=mock`。执行 `npm run dev` 后打开终端显示的地址。修改环境变量后重启开发服务。

| 功能 | 本地路径 |
| --- | --- |
| 客户登录及工作台 | `/zh/auth`、`/zh/workspace` |
| AI 内容策划及短视频学院 | `/zh/content-planner`、`/zh/academy` |
| 结算 | `/zh/checkout` |
| 团队登录及订单管理 | `/zh/admin/login`、`/zh/admin-orders` |

英文界面将路径中的 `/zh/` 替换为 `/en/`。正式站在上述路径前加 `/app`。

## 工程结构

| 目录 | 用途 |
| --- | --- |
| [src/portal](src/portal/) | React 与 TypeScript 页面、业务流程及[法律文档](src/portal/legal/documents/) |
| [src/components/ui](src/components/ui/) | shadcn/ui 与 Tailwind CSS 通用组件 |
| [api](api/) 和 [server](server/) | Vercel 服务端接口与本地 Vite 中间件 |
| [supabase](supabase/) | 数据库迁移、认证邮件模板和测试初始化数据 |
| [scripts](scripts/) 和 [tests](tests/) | 运维工具、应用测试及数据库回归脚本 |

## 验证

```sh
npm run lint
npm run build
npm run test:stripe-subscriptions
node --experimental-strip-types --test tests/planner-stream.test.mjs
```

上述命令检查代码、生产构建、订阅逻辑及 AI 流式响应。真实支付、邮件投递和跨角色操作需单独验收。数据库回归脚本仅在隔离测试库运行。

## 维护指南

- [部署与运维](docs/deployment.md)涵盖环境配置、发布、回滚和交接检查。
- [数据库迁移](docs/database.md)列出已应用的迁移及旧库注意事项。接手现有环境时请先核对迁移历史。
- [权限与团队管理](docs/permissions.md)说明成员邀请、数据访问边界及权限复核。
- [支付与订阅](docs/stripe.md)说明 Stripe 价格、签名回调、额度和退款处理。
