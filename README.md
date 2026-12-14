# NextGen Avatar 项目交接

面向美国客户的数字人视频制作服务平台，默认英文，支持简体中文和美元付款。客户购买视频额度、上传素材、审核并下载成片，制作团队在后台派单、沟通和交付。首版由团队人工制作，后续 AI 能力可通过 API 接入。[功能需求 V3](../NextGen_Avatar_客户平台功能需求_v3.md)

当前为可实操的演示版本。门户使用 React、TypeScript、Vite、React Router、shadcn/ui、Tailwind CSS 和 react-i18next。代码在 `src/portal/`，通用组件在 `src/components/ui/`，官网资源在 `public/marketing/`。

## 已完成

- 官网复用客户授权的参考站实现。套餐入口会带着套餐和语言进入登录，登录后继续结算。语言切换保留当前页面与查询参数。[官网验收参考](../官网复刻验证/index.html)
- 客户侧付款确认后返回工作台查看可用视频额度，从视频草稿发起的购买会返回原创建步骤。订单聊天支持附件及图片、视频预览，客户可审核初稿、提修改、确认并领取成片。演示状态存在 `sessionStorage`，文件存在 IndexedDB。
- 工作台和账单的标准口播余额包含尝鲜额度。个人资料独立展示横向账号行、数字人和品牌名片，账号和品牌编辑区支持展开与收起。联系支持读取 `VITE_SUPPORT_EMAIL`。更新形象在专用窗口保存照片、声音和造型偏好草稿，制作时可选择草稿素材。审片页按桌面字号拓宽。客户侧 Logo 从对应环境配置读取客户 Nuxt 官网地址，本地和测试使用 `VITE_MARKETING_SITE_URL_TEST`，生产使用 `VITE_MARKETING_SITE_URL_PROD`。
- 视频草稿按账号保存，支持继续填写和并行上传三视角照片；照片区域展示职业照、手机自拍示例，服装选项展示可放大查看的男女参考图。保存草稿或切换步骤时记录客户实际填写的授权签名与勾选状态，正式提交时写入额度预留及其余授权记录。
- 客户工作台提供 AI 内容策划和短视频学院。学院按行业联动筛选职业，内置 898 个中英西三语选题，口播稿可复制或带入视频草稿。
- AI 模型配置依赖 `202612120004_planner_server_grants.sql` 授予服务端配置、Skill 与调用日志的必要权限。管理页须完整读取模型与 Skill 后才能保存，读取失败可手动刷新。
- 管理后台和工作台共用账号，分别登录和退出。管理员在「权限与成员 → 团队成员」生成 24 小时内有效的一次性链接，私下转发给成员。新成员设置密码，已有密码的成员输入原密码，仅用 Google 登录过的成员须先验证受邀 Google 账号再设置平台密码。需应用 `202612140001_team_invite_login.sql`。普通注册不会自动获得后台权限。
- 测试站使用预填的演示账号登录后，可从「订单与审片」体验 8 个 V6 示例项目，包含补资料、选形象、确认台词、制作与修改、成片播放和下载；形象确认统一为 6 张定妆照中选 1 张，历史待办按新流程显示。演示结算、素材和操作进度保存在当前浏览器。
- 后台具备独立登录入口（`/zh/admin/login`）、统一深色侧边栏（移除返回官网与冗余入口）、基于 RBAC 的角色权限矩阵与成员管理（`/zh/admin-permissions`）、3 栏多订单制作协同收件箱、右侧 `Sheet` 订单详情抽屉，以及只读 Stripe 套餐价目表、双栏定制报价与 Master-Detail 客户档案。
- 结算保留套餐选择、加项和金额摘要。配置测试密钥后，默认套餐和示例报价可在本地用 Stripe Elements 测试付款，付款确认后创建演示订单。未配置密钥、自定义报价或演示价格被调整时使用模拟支付。

## 本地运行与验收

在 `nextgen-avatar/` 运行以下命令，打开终端显示的地址。

```sh
npm ci
npm run dev
npm run lint
npm run build
```

- 客户端和后台共用相对字号。1280 CSS px 起，桌面字号按各断点的原基准放大 25%；更窄的窗口按原比例显示。订阅与升级支付表单通过 Stripe Appearance API 按页面字号适配，最小 16px；结算价格读取期间显示品牌过渡页，读取失败可重试。后台任务队列和额度台账的标签按文字分配宽度，窄屏可换行。
- 常用入口为 `/en`、`/zh/auth`、`/zh/checkout?plan=ent`、`/zh/workspace` 和 `/zh/admin-orders`。客户工作台和后台可进入同一笔订单的聊天、审核和制作页面。
- 本地演示可从 `/zh/content-planner` 和 `/zh/academy` 查看内容计划和学院题库。联调真实 AI 时需运行 `/api/content-planner`、配置模型密钥，并在 V6 迁移完成后应用 `202612060001_content_planner_mvp.sql`。
- 正式库已应用 AI 模型的时长、语速与 Skill 设置迁移 `202612070001_planner_skill_constraints.sql`。未保存定制 Skill 时使用内置提示词。
- 本地 `VITE_DATA_MODE=mock` 且未配置服务端密钥时，AI 配置只保存在服务内存中，重启后重置；真实持久保存需要对应环境的服务端密钥和数据库迁移。
- 线上测试环境的演示客户入口使用已初始化的 Supabase 测试客户账号；历史浏览器演示会话刷新后切换至该账号，本地演示草稿不会自动迁移。
- 新建视频的风格选择仅显示标准版和电影版文字说明，后台演示视频配置入口暂时隐藏，配置和素材保留。正式库已应用视频创建、风格预览和形象草稿素材迁移。
- 新建视频的尝鲜按钮和预览结算统一读取 Stripe 的 `nextgen_trial_once`。价格不可用时按钮只显示「尝鲜」，结算不回退到旧价。
- 测试环境可点击新建视频顶部步骤条直接预览各环节；提交时仍须完成全部必填资料、授权和额度校验。正式环境按原有步骤顺序操作。
- 测试站已开启 `STRIPE_SUBSCRIPTIONS_ENABLED_TEST=true` 进入新订阅、加项服务端核验、项目提交锁定与退款审核端到端验收。生产库已完成迁移，正式收款由 `STRIPE_SUBSCRIPTIONS_ENABLED_PROD` 控制，详见 [新版价目与接入进度](docs/stripe-20261210-pricing.md)。
- 人工调账在「客户管理 → 选中客户 → 额度管理」，可赠送标准口播或电影级额度，也可按来源订单增减同类视频额度。余额与流水在同一事务写入，订单调整沿用原有效期。发布时在上述迁移之后执行 `202612040004_admin_credit_adjustments.sql`。
- 视频创建及付款完成后仅保留本人出镜流程；已有授权资料及历史链接不因移除入口而删除。
- 授权视频要求 10–45 秒；浏览器使用 MediaPipe 免费检测录制画面或上传视频抽帧中是否出现人脸，并用英文语音识别宽松检查授权意愿，无需逐字朗读。人脸检测资源从本站加载，不上传抽帧至第三方；这只是基础筛查，不能验证活体、身份或授权真实性，仍需人工审核和手机真机验收。语音服务优先使用 `DEEPGRAM_API_KEY`，也可配置 `AZURE_SPEECH_KEY` 与 `AZURE_SPEECH_REGION`；语音服务不可用时不会通过检查。后台「客户管理 → 授权资料」支持人工审核及撤回；依次应用 `202612100001_authorization_review.sql` 和 `202612110001_draft_authorization_signature.sql`。历史草稿未保存的签署证据不自动补造，需客户重新确认并保存。
- 本地 Stripe 预览使用 `localhost` 或 `127.0.0.1`，测试密钥按 [环境变量示例](.env.example) 写入 `.env.local`。已用测试卡验证加项计价、付款与建单。测试时可取消 Link 的保存付款资料选项。Apple Pay 与独立 ACH 待在客户沙箱及兼容设备上验收。
- UI 已沿用原型布局与入口完成 shadcn/ui 规范化重构，配色体系与官网同步（深海藏青 `#0f2142`、电光蓝 `#0066e6`、暖金点缀与冷灰蓝表面），补齐 `sonner`、`popover`、`breadcrumb`、`empty`、`alert-dialog`、`scroll-area`、`spinner` 组件。[原型源码](../原型/)

## 待联调

- **正式数据库迁移**：已完成 13 项 V6、授权、策划和订阅结构迁移并核验，保留原账号。[迁移记录与待办](docs/production-supabase-migration-review.md)。正式站的 `/api/catalog/pricing` 从 Stripe 读取 19 项价格，按月展示、整期扣款，读取失败返回 503。
- **正式库权限**已应用 [12 月 13 日迁移](supabase/migrations/202612130001_portal_permissions.sql)，收紧额度函数、订单字段与历史授权，保留本人业务档案读写。[排查与验证记录](docs/production-permissions-audit-20261213.md)。AI 内容策划支持每次生成 4、8 或 12 条，默认 4 条。
- **官网路径拼接**：官网已代理 `/app/` 和工作台 API，登录与套餐跳转已验证。工作台通过 `/app/favicon.png` 提供标签页图标。工作台构建使用 `VITE_PORTAL_BASE_PATH=/app`，正式服务使用 `APP_PUBLIC_URL_PROD=https://www.nextgenavatar.com/app`。[上线确认单](docs/customer-launch-checklist.md)供内部准备口头交接使用。
- **正式工作台项目**：客户 Vercel 团队的 `nextgenavatar-portal` 已配置 Supabase、Stripe、R2、AI、语音及定时任务密钥，复用现有 R2 桶。Stripe 回调已启用验签，真实投递与邮件仍待验收。见[上线交接清单](docs/launch-handoff.md)。
- 定制报价保存后才生成专属链接，付款页按后台金额一次性收款。Stripe 确认付款后自动建单并发放约定条数的标准口播额度，不创建订阅。
- 结算页点击简短条款可查看全文。订阅与升级显示扣款摘要，需分别同意协议、自动续费和内容责任，体验和定制报价仅需协议与内容责任。切换套餐后需重新确认，服务端记录短文案和完整条款。
- **收款保护**：正式环境禁止创建旧版结算，订阅未开启时展示暂不可购买；测试/正式订阅均通过现行 Stripe 套餐入口结算。
- **V6 测试站**使用 `nextgen-avatar.vercel.app`。逐项验收真实账号与权限隔离、持久上传、视频提交、候选图确认、台词确认、交付和修改。[V6 验收标准](../NextGen_Avatar_V6版本需求/NextGen_Avatar_客户平台用户流程与开发需求_V6.md#12-开发要求与验收)
- **邮箱认证**本地 Supabase 已开启邮箱确认。托管环境发布新版时，分别在测试及生产 Supabase 项目启用 Confirm email，配置以 NextGen Avatar 为发件人的 [Resend SMTP](https://resend.com/docs/send-with-smtp)，关闭认证邮件链接追踪，并安装 [注册验证](supabase/templates/confirmation.html) 和 [密码重置](supabase/templates/recovery.html) 模板。项目的 Site URL 设为对应门户域名，保留现有 Google 跳转白名单。
- **支付与上线配置**在 Stripe 沙箱验收付款、取消、重复事件、补购和退款，核对按计费周期一次发放的额度、顺延与退款，再配置生产环境和首批团队账号。
