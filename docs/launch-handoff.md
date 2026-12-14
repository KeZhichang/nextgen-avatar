# NextGen Avatar 正式上线交接

## 2026-12-12 部署核验

[上线确认单](customer-launch-checklist.md)仅供内部核对。与客户口头确认邮箱、后台成员和付款验收安排，请客户通过团队邀请授权配置，无需提供密码或密钥。

- [官网提交](https://github.com/ethanlulu123/nextgenavatar/commit/6bff36762cf64aa8e6fad2dcfd9bb79b03e38937) 已在正式域名生效。浏览器确认首页登录和标准版每月 8 条季付的套餐跳转，登录后回跳参数保留。营销页 Vue 模板及样式未修改。
- [工作台提交](https://github.com/KeZhichang/nextgen-avatar/commit/d3942a6) 的 32 项测试通过。官网价格接口和生产 Stripe 的 19 项金额及整期额度一致。Webhook 能拒绝缺失或无效签名，尚未验证真实签名事件。
- Supabase Site URL 已改为 `https://www.nextgenavatar.com/app/`。现有允许列表包含官网，也仍包含旧测试站，最终上线前复核。Google 授权请求可跳到账号选择页，尚未完成真实用户登录。正式库保留 1 个已绑定用户的在用团队账号。
- R2 允许官网来源的 GET 和 PUT 预检。没有上传用户文件、发送邮件或发起扣款。

## 团队邀请

- 先应用 `202612120001_team_invitations.sql`。管理员新增成员后私下转发一次性链接，不发送邀请邮件。链接绑定工作邮箱，持有者可为新邮箱设置密码，发送前请确认收件人。
- 24 小时后过期。待加入成员可从操作菜单重新生成，原链接随之失效。修改邮箱、角色、启停状态或完成绑定也会使旧链接失效。已有账号使用原密码，不能通过邀请重置密码。

## 定制报价

- 应用 `202612120002_stripe_server_grants.sql` 与 `202612120003_stripe_quote_checkout.sql` 后使用「定制报价」。先保存，再复制付款链接。历史预览链接未入库时需重新生成。填写客户邮箱后，仅该邮箱的已验证账号可以支付。不填时请私下转发链接。
- 报价按美元总额一次性支付，使用 Stripe 托管收银台，不续费。到账由签名回调按已保存报价和付款会话核对，发放标准口播额度。全额退款回收未用额度，部分退款及已用额度进入复核。
- 在 Stripe 测试模式完成模拟付款。数据库回归脚本 `tests/quote-checkout.sql` 仅在测试库执行，结束后回滚。

## 开发侧联调

- 2026-12-13 已核对正式 Supabase 的 Resend SMTP 配置和发件人 `NextGen Avatar <support@nextgenavatar.com>`，已安装并回读 [注册验证](../supabase/templates/confirmation.html) 和 [密码重置](../supabase/templates/recovery.html) 模板。Vercel 业务通知接口报告已配置相同发件人。页面检查拦截了认证请求，未实际发信。后续用授权邮箱分别验收注册验证、密码重置和业务通知，确认关闭认证邮件链接追踪并能回到官网 `/app/`。
- 交接时与客户确认简版结算页。12 月 10 日清单第 5 节要求在付款按钮旁直接展示 Schedule 3 原文，当前页面展示短句、续费摘要和加粗的取消后果，点击条款打开全文。订阅和升级需三项授权，体验和定制报价无需续费授权。验收时核对各项记录与实付订单。
- 验证官网登录、Google 回调、套餐选择和工作台的生产环境标识。工作台正式地址为 `https://www.nextgenavatar.com/app/`，订阅 Webhook 固定使用 `https://nextgenavatar-portal.vercel.app/api/stripe/webhook`。
- 在约定窗口检查有效签名投递、付款后整期额度、重复事件、取消和退款处理。正式订阅开关启用后，所有符合条件的用户均可实际付款。旧结算入口始终关闭。
- 当前复用测试 R2 桶，检查访问权限与正式对象路径。确认交付后移除不再需要的临时令牌和团队访问权限。
