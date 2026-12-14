# 部署与运维

## 环境与路由

| 环境 | 应用配置 | 依赖 |
| --- | --- | --- |
| 本地 | `VITE_APP_ENV=local` | 测试服务，按需开启本地模拟 |
| 测试站 | `VITE_APP_ENV=staging` | 测试 Supabase 和 Stripe 测试模式 |
| 正式站 | `VITE_APP_ENV=production` | 正式 Supabase 和 Stripe 正式模式 |

正式工作台使用客户 Vercel 团队的 **nextgenavatar-portal** 项目。测试站也可以使用 Vercel Production 部署，发布前核对项目名称和应用环境两项。不要直接沿用其他开发目录的项目关联。

正式构建设置 `VITE_PORTAL_BASE_PATH=/app`、`VITE_MARKETING_SITE_URL_PROD=https://www.nextgenavatar.com` 和 `APP_PUBLIC_URL_PROD=https://www.nextgenavatar.com/app`。官网将工作台页面、静态资源和所需 API 代理到工作台项目。Stripe 回调直接使用[支付指南](stripe.md)中的地址。

## 配置服务

按 [.env.example](../.env.example) 在对应项目中录入变量。只有可公开的浏览器配置可使用 `VITE_` 前缀。服务端密钥通过部署平台或受控的密码管理工具交接。

- **Supabase** 使用对应环境的项目 URL、公开密钥和服务端密钥。先核对[迁移历史](database.md)。正式 Auth Site URL 为 `https://www.nextgenavatar.com/app/`，核对登录回跳白名单及 Google 登录配置。
- **邮件** 注册验证和密码重置由 Supabase Auth 通过 SMTP 投递，使用[验证模板](../supabase/templates/confirmation.html)和[重置模板](../supabase/templates/recovery.html)。业务通知使用 Resend API。核对发件域名和发件人，关闭认证邮件的链接追踪。
- **素材存储** 配置 R2 账户、桶和访问密钥，核对上传和下载权限。交接记录显示正式与测试环境共用存储桶，需确认对象路径隔离和凭据范围，清理测试文件前先核对归属。
- **内容策划与语音** 按后台所选模型配置对应供应商密钥。策划、换题、改稿及创建视频时生成脚本失败会提示重试，保留原稿。授权视频语音检查使用 Deepgram 或 Azure Speech。
- **定时任务** 按 [vercel.json](../vercel.json) 配置保活任务，服务端设置 `CRON_SECRET`。检查执行日志和响应状态。

## 发布与回滚

1. 记录当前正式部署版本和本次提交，执行 [README 中的验证命令](../README.md)。如涉及数据库，先确认备份和迁移兼容性。
2. 在正式项目中核对环境变量和源码版本，以仓库根目录为构建目录，执行 `npm run build`，静态输出目录为 `dist`。部署时包含 `api/` 和 `vercel.json`。
3. 部署就绪后检查 [工作台](https://www.nextgenavatar.com/app/)、[结算页](https://www.nextgenavatar.com/app/zh/checkout)及静态资源。核对中英文切换、登录回跳、套餐金额和后台访问权限。
4. 如出现回归，在 Vercel 恢复上一可用部署并重新验证正式域名。应用回滚不会撤销数据库变更、Stripe 交易或已发放的额度，需分别核对。

## 交接复核

以下项目在现有记录中缺少完整验收凭据。由接手团队核实实际状态并记录结果。

- 用授权邮箱核验注册、重置密码和业务通知的真实投递，确认认证链接返回正式工作台。
- 按[支付指南](stripe.md)核对正式签名事件、订单、额度和退款记录。
- 确认客户管理员可访问 Vercel、Supabase、Stripe、R2 和邮件服务。检查旧测试回跳地址、临时令牌及团队权限，交接完成后移除不再需要的访问权限。
