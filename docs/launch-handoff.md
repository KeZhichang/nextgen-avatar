# NextGen Avatar 正式上线交接

## 客户集中处理

1. 在客户自己的 [Resend Domains](https://resend.com/domains) 中检查或添加 `nextgenavatar.com`。在 Cloudflare 按 Resend 实际提供的名称、类型和值添加发信记录，保留原有收信 MX 记录。确认发件域名为 Verified，现有 API Key 允许该域名发信。也可邀请开发人员以 Member 身份加入，由双方分工。
2. 指定用于接收注册验证、重置密码和业务通知的验收邮箱，确认发件人 `NextGen Avatar <support@nextgenavatar.com>` 和客户支持邮箱有人维护。请勿通过聊天发送密码或密钥。
3. 确认正式工作台的首批管理员名单、支付验收时间和收款开启时间。核对结算页的订阅同意方式与最终条款是否一致，再安排真实支付验收。

## 开发侧联调

- 使用已验证的客户发件域名。分别验证 Vercel 业务通知和 Supabase Auth 自定义 SMTP、确认邮件与密码重置模板。检查邮件链接回到官网 `/app/`，关闭认证邮件链接追踪。
- 验证官网登录、Google 回调、套餐选择和工作台的生产环境标识。工作台正式地址为 `https://www.nextgenavatar.com/app/`，订阅 Webhook 固定使用 `https://nextgenavatar-portal.vercel.app/api/stripe/webhook`。
- 在约定窗口检查有效签名投递、付款后整期额度、重复事件、取消和退款处理。未完成验收前保持正式订阅收款关闭。旧结算入口始终关闭。
- 当前复用测试 R2 桶，检查访问权限与正式对象路径。确认交付后移除不再需要的临时令牌和团队访问权限。
