# NextGen Avatar 项目交接

面向美国客户的数字人视频制作服务平台，默认英文，支持简体中文和美元付款。客户购买视频额度、上传素材、审核并下载成片，制作团队在后台派单、沟通和交付。首版由团队人工制作，后续 AI 能力可通过 API 接入。[功能需求 V3](../NextGen_Avatar_客户平台功能需求_v3.md)

当前为可实操的演示版本。门户使用 React、TypeScript、Vite、React Router、shadcn/ui、Tailwind CSS 和 react-i18next。代码在 `src/portal/`，通用组件在 `src/components/ui/`，官网资源在 `public/marketing/`。

## 已完成

- 官网复用客户授权的参考站实现。套餐入口会带着套餐和语言进入登录，登录后继续结算。语言切换保留当前页面与查询参数。[官网验收参考](../官网复刻验证/index.html)
- 客户侧付款确认后返回工作台查看可用视频额度，从视频草稿发起的购买会返回原创建步骤。订单聊天支持附件及图片、视频预览，客户可审核初稿、提修改、确认并领取成片。演示状态存在 `sessionStorage`，文件存在 IndexedDB。
- 视频草稿按账号保存，支持继续填写和并行上传三视角照片。目标发布日期可选今天及以后，正式提交时同时写入额度预留与授权记录。
- 客户工作台提供 AI 内容策划和短视频学院。学院内置 898 个中英西三语选题，口播稿可复制或带入视频草稿。
- 测试站使用预填的演示账号登录后，可从「订单与审片」体验 8 个 V6 示例项目，包含补资料、选形象、确认台词、制作与修改、成片播放和下载。演示结算、素材和操作进度保存在当前浏览器。
- 后台具备独立登录入口（`/zh/admin/login`）、统一深色侧边栏（移除返回官网与冗余入口）、基于 RBAC 的角色权限矩阵与成员管理（`/zh/admin-permissions`）、3 栏多订单制作协同收件箱、右侧 `Sheet` 订单详情抽屉，以及按原型重构的套餐定价、双栏定制报价与 Master-Detail 客户档案。
- 结算保留套餐选择、加项和金额摘要。配置测试密钥后，默认套餐和示例报价可在本地用 Stripe Elements 测试付款，付款确认后创建演示订单。未配置密钥、自定义报价或演示价格被调整时使用模拟支付。

## 本地运行与验收

在 `nextgen-avatar/` 运行以下命令，打开终端显示的地址。

```sh
npm ci
npm run dev
npm run lint
npm run build
```

- 客户端和后台共用相对字号。1280 CSS px 起，桌面字号按各断点的原基准放大 25%；更窄的窗口按原比例显示。后台任务队列和额度台账的标签按文字分配宽度，窄屏可换行。
- 常用入口为 `/en`、`/zh/auth`、`/zh/checkout?plan=ent`、`/zh/workspace` 和 `/zh/admin-orders`。客户工作台和后台可进入同一笔订单的聊天、审核和制作页面。
- 本地演示可从 `/zh/content-planner` 和 `/zh/academy` 查看内容计划和学院题库。联调真实 AI 时需运行 `/api/content-planner`，配置对应模型密钥，并应用 `202612060001_content_planner_mvp.sql`。
- 管理员可在「系统管理 → 演示视频」上传并预览 MP4 或 WebM（每个最多 50 MB），也可填写 HTTPS 视频直链。保存后客户创建视频时会看到新片源。上线前需依次应用 `202612040001_video_creation_workflow.sql` 和 `202612040002_video_style_preview_uploads.sql`。
- 本地 Stripe 预览使用 `localhost` 或 `127.0.0.1`，测试密钥按 [环境变量示例](.env.example) 写入 `.env.local`。已用测试卡验证加项计价、付款与建单。测试时可取消 Link 的保存付款资料选项。Apple Pay 与独立 ACH 待在客户沙箱及兼容设备上验收。
- UI 已沿用原型布局与入口完成 shadcn/ui 规范化重构，配色体系与官网同步（深海藏青 `#0f2142`、电光蓝 `#0066e6`、暖金点缀与冷灰蓝表面），补齐 `sonner`、`popover`、`breadcrumb`、`empty`、`alert-dialog`、`scroll-area`、`spinner` 组件。[原型源码](../原型/)

## 待联调

- **Supabase（美国区）**已完成 M1 数据库 Schema、RBAC 权限表、RLS 行级安全策略、分包脱敏视图与 `seed.sql`（`supabase/migrations/`）；待配置项目凭证后推送迁移并接入邮箱/Google 登录、实时聊天和通知。[本地配置](supabase/config.toml)
- **Stripe**使用客户沙箱验证美元支付、可用支付方式和 Webhook，再将已付款订单和额度写入数据库。
- **Cloudflare R2**联调大文件直传、受控下载和文件保留策略。上线前补齐品牌素材、双语文案、首位管理员及部署配置。
