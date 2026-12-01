import { resolveRuntimeEnv } from "./env.js"

export type EmailTemplateKind =
  | "order_created"
  | "draft_ready"
  | "revision_requested"
  | "final_delivered"

export type TransactionalEmailInput = {
  to: string
  locale?: "en" | "zh"
  kind: EmailTemplateKind
  orderId: string
  projectTitle: string
  actionUrl: string
  note?: string
  amountDollars?: number
  assetOrigin?: string
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

function resolveLogoOrigin(actionUrl: string, assetOrigin?: string): string {
  const candidates = [assetOrigin, actionUrl]
  for (const candidate of candidates) {
    if (!candidate) continue
    try {
      const parsed = new URL(candidate)
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        !/^(?:localhost|127\.0\.0\.1)$/i.test(parsed.hostname)
      ) {
        return parsed.origin
      }
    } catch {
      // ignore invalid URL and fall back
    }
  }
  return "https://nextgen-avatar.vercel.app"
}

export function renderTransactionalEmail(input: TransactionalEmailInput): {
  subject: string
  html: string
} {
  const zh = input.locale === "zh"
  const isStudioRecipient = input.kind === "revision_requested"
  const orderId = escapeHtml(input.orderId)
  const title = escapeHtml(input.projectTitle)
  const actionUrl = escapeHtml(input.actionUrl)
  const note = input.note ? escapeHtml(input.note) : ""
  const amount =
    typeof input.amountDollars === "number" && input.amountDollars > 0
      ? `$${input.amountDollars.toFixed(2)} USD`
      : ""
  const logoOrigin = resolveLogoOrigin(input.actionUrl, input.assetOrigin)
  const logoUrl = escapeHtml(
    `${logoOrigin}/portal-media/nextgen-avatar-mark-small.png`
  )
  const brandTitle = isStudioRecipient ? "NextGen Studio" : "NextGen Avatar"

  const templates: Record<
    EmailTemplateKind,
    {
      subject: string
      badge: string
      preheader: string
      heading: string
      lead: string
      cta: string
    }
  > = {
    order_created: {
      subject: zh
        ? `[NextGen Avatar] 订单 #${input.orderId} 已确认，请上传制作素材`
        : `[NextGen Avatar] Order #${input.orderId} confirmed — upload your materials`,
      badge: zh ? "订单已确认" : "ORDER CONFIRMED",
      preheader: zh
        ? `项目「${input.projectTitle}」已付款成功，请前往上传出镜素材与台词。`
        : `Your project "${input.projectTitle}" is paid and active. Upload your materials to begin production.`,
      heading: zh
        ? "您的数字人视频订单已创建"
        : "Your avatar video order is confirmed",
      lead: zh
        ? "订单已付款并生效。请前往订单工作台上传人物正面照、干声样本与口播台词，我们的制作团队将立即为您排期开工。"
        : "Your payment is confirmed and your workspace is ready. Upload your reference photo, voice sample, and script so our studio can begin production.",
      cta: zh ? "前往上传素材" : "Upload materials",
    },
    draft_ready: {
      subject: zh
        ? `[NextGen Avatar] 初稿已上传，请审片确认 (#${input.orderId})`
        : `[NextGen Avatar] Your preview draft is ready for review (#${input.orderId})`,
      badge: zh ? "初稿待审片" : "PREVIEW READY",
      preheader: zh
        ? `项目「${input.projectTitle}」最新预览版已上传，请在线播放确认。`
        : `A new preview for "${input.projectTitle}" is ready for online review.`,
      heading: zh ? "新的预览视频等待您审片" : "Your preview cut is ready",
      lead: zh
        ? "最新预览版已上传至您的订单工作台。您可以直接在线播放确认定稿，或提交具体的修改意见。"
        : "A new preview version has been published to your workspace. Watch online to approve for final delivery or share revision notes.",
      cta: zh ? "立即在线审片" : "Review preview now",
    },
    revision_requested: {
      subject: zh
        ? `[NextGen Studio] 客户提交了修改意见 (#${input.orderId})`
        : `[NextGen Studio] Client requested revisions (#${input.orderId})`,
      badge: zh ? "收到修订反馈" : "REVISION REQUESTED",
      preheader: zh
        ? `客户对项目「${input.projectTitle}」提交了修改意见，请制作团队查看。`
        : `New client revision notes on "${input.projectTitle}" (#${input.orderId}).`,
      heading: zh ? "收到新的客户修改意见" : "Client requested revisions",
      lead: zh
        ? "客户已在订单工作台提交了修订反馈，请制作团队及时查看并安排更新预览版本。"
        : "The client submitted revision feedback in the order workspace. Open the studio inbox to review notes and publish an updated cut.",
      cta: zh ? "进入制作协同处理" : "Open studio inbox",
    },
    final_delivered: {
      subject: zh
        ? `[NextGen Avatar] 正式无水印成片已交付 (#${input.orderId})`
        : `[NextGen Avatar] Your watermark-free final video is ready (#${input.orderId})`,
      badge: zh ? "成片已交付" : "FINAL DELIVERED",
      preheader: zh
        ? `项目「${input.projectTitle}」的 1080P 无水印正式成片已上传至工作台。`
        : `Your 1080P watermark-free final delivery for "${input.projectTitle}" is ready to download.`,
      heading: zh ? "正式成片已完成交付" : "Final video delivered",
      lead: zh
        ? "1080P 无水印正式成片已上传至您的订单工作台，您可随时在线播放或一键下载保存。"
        : "Your 1080P watermark-free final video is now live in your order workspace for playback and download.",
      cta: zh ? "查看并下载成片" : "Download final video",
    },
  }

  const copy = templates[input.kind]
  const preheader = escapeHtml(copy.preheader)

  const summaryRows = [
    `<tr>
      <td style="padding:7px 0;font-size:12px;color:#64748b;width:112px;vertical-align:top;">${zh ? "订单编号" : "Order ID"}</td>
      <td style="padding:7px 0;font-size:13px;color:#0f2142;font-weight:600;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;">#${orderId}</td>
    </tr>`,
    `<tr>
      <td style="padding:7px 0;border-top:1px solid #e6ecf5;font-size:12px;color:#64748b;width:112px;vertical-align:top;">${zh ? "项目名称" : "Project"}</td>
      <td style="padding:7px 0;border-top:1px solid #e6ecf5;font-size:13px;color:#111c30;font-weight:600;line-height:1.45;">${title}</td>
    </tr>`,
    ...(amount
      ? [
          `<tr>
            <td style="padding:7px 0;border-top:1px solid #e6ecf5;font-size:12px;color:#64748b;width:112px;vertical-align:top;">${zh ? "实付金额" : "Amount paid"}</td>
            <td style="padding:7px 0;border-top:1px solid #e6ecf5;font-size:13px;color:#0f2142;font-weight:700;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;">${amount}</td>
          </tr>`,
        ]
      : []),
  ].join("")

  const noteBlock = note
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0 0;">
        <tr>
          <td style="padding:12px 14px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;border-left:3px solid #1f4bc4;color:#334155;font-size:13px;line-height:1.65;">
            <div style="margin:0 0 4px;font-size:11px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#64748b;">${zh ? "备注信息" : "Note"}</div>
            <div>${note}</div>
          </td>
        </tr>
      </table>`
    : ""

  const html = `<!doctype html>
<html lang="${zh ? "zh-CN" : "en"}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(copy.subject)}</title>
  </head>
  <body style="margin:0;padding:28px 16px;background:#f2f5fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#111c30;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preheader}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #dce3ee;overflow:hidden;box-shadow:0 4px 20px rgba(15,33,66,0.06);">
      <!-- Brand Header matching NextGen Avatar Lockup -->
      <tr>
        <td style="background-color:#0f2142;background-image:linear-gradient(135deg,#0f2142 0%,#162c56 68%,#1a3568 100%);padding:22px 28px;border-bottom:2px solid #d9b99b;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td style="vertical-align:middle;">
                <table role="presentation" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="vertical-align:middle;padding-right:12px;">
                      <img src="${logoUrl}" alt="${brandTitle}" width="38" height="35" style="display:block;width:38px;height:35px;border:0;outline:none;text-decoration:none;" />
                    </td>
                    <td style="vertical-align:middle;">
                      <div style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:20px;line-height:1.1;font-weight:700;letter-spacing:-0.02em;color:#ffe8d1;">
                        ${brandTitle}
                      </div>
                      <div style="margin:4px 0 0;font-size:11px;line-height:1.2;font-weight:500;letter-spacing:0.01em;color:#b8c5da;">
                        by 2301 Pictures
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
              <td align="right" style="vertical-align:middle;">
                <span style="display:inline-block;padding:5px 10px;border-radius:999px;border:1px solid rgba(255,232,209,0.28);background:rgba(255,255,255,0.08);font-size:10px;line-height:1;font-weight:600;letter-spacing:0.06em;color:#ffe8d1;white-space:nowrap;">
                  ${copy.badge}
                </span>
              </td>
            </tr>
          </table>
        </td>
      </tr>

      <!-- Main Body -->
      <tr>
        <td style="padding:30px 28px 26px;">
          <h1 style="margin:0 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.01em;color:#0f2142;">
            ${copy.heading}
          </h1>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.68;color:#475569;">
            ${copy.lead}
          </p>

          <!-- Structured Order Summary Card -->
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f7f9fc;border:1px solid #e2e8f0;border-radius:10px;">
            <tr>
              <td style="padding:12px 16px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  ${summaryRows}
                </table>
              </td>
            </tr>
          </table>

          ${noteBlock}

          <!-- Primary CTA -->
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 12px;">
            <tr>
              <td style="border-radius:8px;background:#1f4bc4;">
                <a href="${actionUrl}" style="display:inline-block;padding:12px 24px;border-radius:8px;background:#1f4bc4;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;letter-spacing:0.01em;">
                  ${copy.cta} &rarr;
                </a>
              </td>
            </tr>
          </table>

          <p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#94a3b8;">
            ${zh ? "如果按钮无法点击，请复制以下链接到浏览器打开：" : "If the button doesn't work, copy and paste this link:"}<br />
            <a href="${actionUrl}" style="color:#1f4bc4;text-decoration:underline;word-break:break-all;">${actionUrl}</a>
          </p>
        </td>
      </tr>

      <!-- Brand Footer -->
      <tr>
        <td style="padding:18px 28px;background:#f6f8fc;border-top:1px solid #e2e8f0;">
          <div style="margin:0 0 4px;font-size:12px;font-weight:600;color:#334155;">
            NextGen Avatar <span style="font-weight:400;color:#64748b;">by 2301 Pictures</span>
          </div>
          <div style="margin:0 0 6px;font-size:11px;color:#64748b;">
            ${zh ? "人工精制 AI 数字人短视频、品牌广告与影视制作" : "Human-directed AI films, ads and digital humans."}
          </div>
          <div style="margin:0;font-size:11px;color:#94a3b8;">
            &copy; 2301 Pictures &middot; <a href="https://nextgenavatar.com" style="color:#64748b;text-decoration:none;">nextgenavatar.com</a> &middot;
            ${zh ? "客服联系 " : "Questions? "}<a href="mailto:support@nextgenavatar.com" style="color:#1f4bc4;text-decoration:none;">support@nextgenavatar.com</a>
          </div>
        </td>
      </tr>
    </table>
  </body>
</html>`

  return { subject: copy.subject, html }
}

export async function sendTransactionalEmail(
  input: TransactionalEmailInput,
  env: Record<string, string | undefined> = process.env
): Promise<{ sent: boolean; skipped?: boolean; id?: string; error?: string }> {
  const runtimeEnv = resolveRuntimeEnv(env)
  const apiKey = runtimeEnv.resendApiKey
  const from = runtimeEnv.mailFrom
  if (!apiKey || !from || !input.to.includes("@")) {
    return { sent: false, skipped: true }
  }

  const { subject, html } = renderTransactionalEmail(input)
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject,
      html,
    }),
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    console.warn(
      "[email] Resend rejected request:",
      response.status,
      detail.slice(0, 240)
    )
    return { sent: false, error: `resend_${response.status}` }
  }
  const payload = (await response.json().catch(() => ({}))) as { id?: string }
  return { sent: true, id: payload.id }
}
