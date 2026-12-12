# 正式 Supabase 迁移记录

2026-12-11 经用户授权，已对正式项目按下列顺序应用 13 个迁移，每项与迁移记录在同一事务提交。保留原有账号与旧表，未执行旧价格迁移或测试种子数据。上线前仍须完成环境、价格与支付联调。

## 已核对现状

- 迁移前通过只读端点核对结构及汇总数量，没有读取客户明细；迁移后再次只读核验。
- 迁移前历史只登记 `20261107154000 stage2_identity_orders`，与本仓库迁移编号不同；迁移后保留旧记录，并登记本次实际执行的 13 项。旧版本历史和本地文件仍需进一步对齐，不能直接使用 `supabase db push` 重放全部历史文件。
- 正式库已有旧业务表、权限策略和 `order-media` 私有存储桶；`order_messages.metadata`、`video_versions.item_index` / `item_title` 及部分旧价目字段已存在。
- 迁移前未发现 V6、授权审核、内容策划和 Stripe 订阅相关表；迁移后本地迁移声明的 40 张业务表均存在并启用 RLS。
- 迁移前存在允许已登录用户直接插入本人订单的 `orders_insert_client_test` 策略；订阅基础迁移已将其移除。旧支付流程因此需要重新验收。
- 正式库核验为 1 个 Auth 用户、1 个用户资料、1 个团队成员、0 个订单、0 个对象存储文件；迁移未改变这些计数。
- `grant_order_entitlements` 和 `record_stripe_refund` 的执行权限已核对：`service_role` 有权限，`anon`、`authenticated` 无权限。

## 已按依赖顺序应用的 SQL

迁移前使用隔离的本地 PostgreSQL 兼容环境模拟旧库：156 个公开字段的名称和类型与正式库一致，13 个文件依次执行通过，并验证账号保留和旧策略移除。迁移后已核验 13 条版本记录和关键结构；尚未进行正式支付、登录或业务链路测试。不要重复执行这些文件。

| 顺序 | 文件 | 作用 |
| --- | --- | --- |
| 1 | [202612030002_v6_studio_platform.sql](../supabase/migrations/202612030002_v6_studio_platform.sql) | V6 额度、数字人、项目、授权记录及权限函数基础。 |
| 2 | [202612040001_video_creation_workflow.sql](../supabase/migrations/202612040001_video_creation_workflow.sql) | 视频草稿、媒体策略、提交项目及风格预览结构。 |
| 3 | [202612040002_video_style_preview_uploads.sql](../supabase/migrations/202612040002_video_style_preview_uploads.sql) | 风格预览素材字段与上传策略。 |
| 4 | [202612040003_avatar_draft_media.sql](../supabase/migrations/202612040003_avatar_draft_media.sql) | 数字人草稿素材存储策略。 |
| 5 | [202612040004_admin_credit_adjustments.sql](../supabase/migrations/202612040004_admin_credit_adjustments.sql) | 后台额度查询和调整函数。 |
| 6 | [202612060001_content_planner_mvp.sql](../supabase/migrations/202612060001_content_planner_mvp.sql) | AI 内容策划设置、计划及用量表。 |
| 7 | [202612070001_planner_skill_constraints.sql](../supabase/migrations/202612070001_planner_skill_constraints.sql) | 内容策划 Skill 和语速参数。 |
| 8 | [202612090001_delivery_approval_workflow.sql](../supabase/migrations/202612090001_delivery_approval_workflow.sql) | 增加内部交付审核状态。 |
| 9 | [202612100001_authorization_review.sql](../supabase/migrations/202612100001_authorization_review.sql) | 授权视频人工审核与撤回。 |
| 10 | [202612110001_draft_authorization_signature.sql](../supabase/migrations/202612110001_draft_authorization_signature.sql) | 草稿阶段授权签名记录。 |
| 11 | [202612110002_stripe_subscription_foundation.sql](../supabase/migrations/202612110002_stripe_subscription_foundation.sql) | Stripe 订阅和额度台账；收紧旧客户端直接写入权限。 |
| 12 | [202612110003_stripe_billing_safeguards.sql](../supabase/migrations/202612110003_stripe_billing_safeguards.sql) | 附加费用、支付校验、退款记录与人工复核。 |
| 13 | [202612110004_stripe_project_lock.sql](../supabase/migrations/202612110004_stripe_project_lock.sql) | 锁定已提交项目的付费规格。 |

## 上线前仍需处理

1. 旧初始化和价格迁移中的若干结构在正式库已有对应对象；`202611250001`、`202612020001`、`202612030001` 包含过时价格更新，不得直接整份重放。[seed.sql](../supabase/seed.sql) 也包含旧价目和示例管理员，不得直接用于正式库。
2. 2026-12-12 已将上述 13 份 SQL 与正式库历史逐字核对并同步至官网仓库，Supabase Preview 检查通过。该项目共 14 条迁移历史，旧版套餐保留。工作台和官网的生产价目接口均使用 Stripe，旧版结算已停用。
3. 订阅基础迁移已收紧旧订单路径和额度发放权限；上线前须确认正式服务端密钥、Webhook、旧支付路径和回滚方案。
4. 核验正式管理员、数据库备份和恢复、RLS、对象存储、生产 Stripe/Webhook 和完整支付流程；不要使用测试环境初始化数据。

结构查询见 [production-supabase-readonly-audit.sql](production-supabase-readonly-audit.sql)。
