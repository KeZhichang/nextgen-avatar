# 数据库迁移

## 接手现有 Supabase 项目

**不要对正式库直接重放整个迁移目录。** 正式库保留旧版本 `20261107154000 stage2_identity_orders`，部分表、策略及字段早于本仓库的同类迁移。先比对目标库的迁移历史、实际结构和[迁移文件](../supabase/migrations/)，确认差异后再决定是否应用增量。

- `202611250001`、`202612020001`、`202612030001` 包含旧价格更新，不能直接整份重放。当前套餐价格由 [Stripe](stripe.md) 提供。
- [seed.sql](../supabase/seed.sql) 含旧价格和示例管理员。[seed_test_environment.sql](../supabase/seed_test_environment.sql) 会初始化测试账号及示例业务数据。两者仅用于隔离测试环境。
- 变更前核对目标项目和可恢复备份，在隔离库按依赖顺序演练。变更后核对版本记录、订单与额度、行级安全和服务端授权。若恢复旧版应用，先确认旧版与当前表结构兼容。

## 已应用的基础迁移

下表记录 2026 年 12 月 11 日在原正式库上应用的顺序，供比对历史使用。已有记录的文件无需再次执行。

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

## 后续迁移

以下文件在基础迁移之后引入。逐项比对目标库记录，不能只根据文件存在判断执行状态。

| 迁移 | 作用 |
| --- | --- |
| [202612120001](../supabase/migrations/202612120001_team_invitations.sql) | 团队邀请与成员绑定 |
| [202612120002](../supabase/migrations/202612120002_stripe_server_grants.sql) | 支付服务端访问授权 |
| [202612120003](../supabase/migrations/202612120003_stripe_quote_checkout.sql) | 定制报价结算 |
| [202612120004](../supabase/migrations/202612120004_planner_server_grants.sql) | AI 配置、提示词和调用记录授权 |
| [202612130001](../supabase/migrations/202612130001_portal_permissions.sql) | 订单、额度函数与业务档案权限 |

## 回归检查

在隔离库运行[团队邀请](../tests/team-invitations.sql)、[权限](../tests/portal-permissions.sql)和[定制报价](../tests/quote-checkout.sql)回归脚本。再分别以客户和制作人员账号检查资料保存、订单访问与交付，核对付款事件只能发放一次额度。详见[权限指南](permissions.md)。
