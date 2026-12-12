# 2026-12-10 价目表与 Stripe 接入

## 客户确认的价格与周期

来源：`NextGenAvatar-legal-final-1210/1-public-documents/markdown/01-customer-agreement.md` 第 5.1–5.4、7.2 节。美元，未含税；季付和年付列为每次实际扣款总额。

| 风格 | 每月条数 | 月付 | 季付 | 年付 |
| --- | ---: | ---: | ---: | ---: |
| 标准 | 4 | $179 | $507 | $1,908 |
| 标准 | 8 | $279 | $807 | $2,988 |
| 标准 | 12 | $379 | $1,077 | $4,068 |
| 电影 | 4 | $199 | $567 | $2,148 |
| 电影 | 8 | $299 | $867 | $3,228 |
| 电影 | 12 | $399 | $1,137 | $4,308 |

体验单为一次性 $39、电影风格、每账户限一次，不自动续订；超过 60 秒每增加 30 秒或不足 30 秒 $10。客户确认季付和年付的该周期额度在付款后一次发放；升级补发新旧档位的额度差。未使用额度在原计费期结束后三个月到期，但订阅取消生效时未使用额度失效。计费周期结束前取消不影响当前已付周期的使用。

旧目录中的单条按次、混合套餐、脚本附加服务及“年付送一个月”未出现在这张新表中；不能据此认定客户已经取消这些服务，切换前需确认如何处理。当前项目仍按旧目录收款，不能将本目录的预览误认为新订阅功能已上线。

## 价格初始化和更新

Stripe 的测试模式和生产模式是各自独立的数据。价格权威来源是 Stripe；`config/stripe-pricing-20261210.json` 是本次初始化依据，不会被网站当成运行时价格。

```powershell
# 先将对应 Stripe 服务端密钥放入当前进程环境变量；请勿提交或粘贴密钥。
# 默认只预览，不调用 Stripe 写接口。
node scripts/sync-stripe-pricing.mjs --test
node scripts/sync-stripe-pricing.mjs --live

# 完成联调与上线核对后，分别执行：
node scripts/sync-stripe-pricing.mjs --test --apply
node scripts/sync-stripe-pricing.mjs --live --apply --allow-live
```

分别读取 `STRIPE_SECRET_KEY_TEST` 和 `STRIPE_SECRET_KEY_PROD`，并检查密钥的 test/live 类型。同步创建 6 个订阅商品、18 个周期价格和一个一次性体验价格；按 lookup key 重复执行不会重复创建相同价格。价格变化时建立新价格并转移 lookup key，不会自动改变现有订阅的价格；已有客户提价和通知必须另行处理。新旧模式共用同一个 Stripe 账户时，脚本只操作带 `nextgen_catalog=1` 标记的商品。

日常在 Stripe 后台修改金额时，必须为新价格保留原 lookup key、产品标识及价格元数据（`nextgen_catalog`、`nextgen_product_key`、`style`、`videos_per_month`、`billing_months`）。平台拒绝展示元数据或计费周期不一致的价格，避免展示与扣款不一致。后台价格预览显示的是 Stripe 的实时数据，而不是初始化文件。额外时长价格当前尚未接入 Stripe 价目表。

数据库基础脚本为 `supabase/migrations/202612110002_stripe_subscription_foundation.sql`：建立客户／订阅映射、发放台账、签约记录，并撤销客户端直接发放额度与创建付款订单的测试权限；不会写入价格，也不会启动自动扣款。执行前必须为对应环境配置 Supabase service-role 密钥，否则原 Stripe 订单无法安全入账。**目前不要将这份迁移或 Stripe 初始化脚本当作可以独立上线的完整支付方案。**

## 当前开发与测试状态

新结算页、Checkout、客户账单门户、订阅付款事件、额度台账、服务端加项核验、已提交项目防篡改锁定及退款 Webhook/后台复核均已实现，使用 `STRIPE_SUBSCRIPTIONS_ENABLED_TEST` 控制测试站开关，生产开关为 `STRIPE_SUBSCRIPTIONS_ENABLED_PROD`。订阅和升级分别勾选协议、自动续费、内容责任，体验单只需协议与内容责任。服务端校验后在 `stripe_checkout_acceptances` 留存勾选状态和对应文案。升级与降级入口限制在同风格、同计费周期，升级按差额发放，降级安排在下个周期。取消续费通过 Stripe 客户门户执行，旧的本地取消标记不会用于新订阅。

已完成与待验收进展：
- **接口与安全护栏**：`api/stripe/subscription.ts` 与 `vercel.json` 将 `subscription-addons`、`subscription-checkout`、`subscription-portal`、`subscription-status` 聚合到同一无服务器路由内（满足 Vercel Hobby 函数数限制）；`api/_lib/subscription-addons.ts`、`api/_lib/subscription-addon-events.ts` 与迁移 `202612110003_stripe_billing_safeguards.sql` 在服务端按数据库草稿重算加项差额并绑定支付记录；`202612110004_stripe_project_lock.sql` 锁定已提交项目的规格与额度预留；`api/_lib/stripe-refunds.ts` 与后台 `v6-refund-review.tsx` 接入退款事件与人工审核。
- **测试站验证进度**：测试 Stripe 账户的 19 个价格及 `scripts/test-stripe-testmode.mjs` 季度首购/升级/续费/降级/取消额度计算已通过，单元测试 `npm run test:stripe-subscriptions` 22/22 通过；测试站 `nextgen-avatar.vercel.app` 已配置 `STRIPE_SUBSCRIPTIONS_ENABLED_TEST=true` 部署进入完整端到端验收（需确认测试库已应用 `202612110004_stripe_project_lock.sql`）。

定制报价使用单独的一次性 Stripe Checkout，服务端按报价编号读取金额、条数和收件人。付款链接不包含可用于定价的金额参数，不占用订阅的结算名额。

**生产库已迁移，官网与 Stripe 价格已同步，后台仅展示 Stripe 价目表。** 真实支付仍需验收。

1. 测试站在 `STRIPE_SUBSCRIPTIONS_ENABLED_TEST=true` 下完成端到端验收：页面下单到 Stripe Checkout、Webhook 回调（首购/加项/续费/升级/降级/取消/退款）、数据库发放与扣减、账单门户管理及后台退款审核。
2. 生产环境切换到 live 前，单独核对并验证生产 `SUPABASE_SERVICE_ROLE_KEY_PROD`、`STRIPE_SECRET_KEY_PROD`、`VITE_STRIPE_PUBLISHABLE_KEY_PROD`、`STRIPE_WEBHOOK_SECRET_PROD` 与生产 Webhook 事件订阅，严禁混用测试密钥。
3. 核对税费、续费确认邮件及提醒，以及客户协议要求的确认内容和留存期限。
4. 用正式订单核对支付、额度、取消及退款记录，保留真实签名回调验收结果。

测试站使用 Vercel 的 Production 环境部署，但应用环境为 staging，读取 `_TEST` 变量及测试 Stripe/Supabase。示例环境变量不包含任何密钥。

参考：[Stripe 订阅事件](https://docs.stripe.com/billing/subscriptions/webhooks)、[Stripe 价格管理](https://docs.stripe.com/products-prices/manage-prices)、[Stripe 客户自助管理](https://docs.stripe.com/customer-management)。
