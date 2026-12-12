export const CHECKOUT_TERMS_VERSION = "customer-agreement-1.0-2026-11-19"
export const CHECKOUT_AGREEMENT = "I agree to the NextGenAvatar Customer Agreement, including the binding individual arbitration in Section 23.3 (which I may opt out of within 30 days by emailing info@2301pictures.com) and the separate class-action waiver in Section 23.4, and I acknowledge the Privacy Policy. I understand that I am the person shown in the videos and must personally sign the Likeness, Voice & Biometric Authorization and record a consent video before any photos or voice recordings are collected."
export const CHECKOUT_SCRIPTS = "I write and approve all scripts (including AI-generated script text), and NextGenAvatar does not review them. I am solely responsible for my content and for everything I publish, including compliance with laws, platform rules, and my profession's rules, and for any AI or other disclosure or label required, including inside the video where required."
export const CHECKOUT_RENEWAL_CONSENT = "I agree that my plan will renew automatically as stated above until I cancel, and I authorize the recurring charges."

export type CheckoutConsents = { agreement: boolean; autoRenewal: boolean; scripts: boolean }
export const EMPTY_CONSENTS: CheckoutConsents = { agreement: false, autoRenewal: false, scripts: false }

export function quoteCopy(locale: "zh" | "en", amountCents: number, count: number) {
  const amount = `$${(amountCents / 100).toFixed(2)}`
  return {
    ...checkoutCopy(locale, 0, amountCents),
    purchaseDisclosure: locale === "zh"
      ? `一次性支付 ${amount}，到账 ${count} 条标准口播额度，不自动续费。`
      : `One-time payment of ${amount} for ${count} standard video credits. No automatic renewal.`,
  }
}

// A one-time purchase has no recurring authorization, even if the user previously selected a plan.
export function confirmedConsents(input: unknown, trial: boolean): CheckoutConsents | null {
  if (!input || typeof input !== "object") return null
  const { agreement, scripts, autoRenewal } = input as Partial<CheckoutConsents>
  if (agreement !== true || scripts !== true) return null
  if (trial ? autoRenewal !== false && autoRenewal !== undefined : autoRenewal !== true) return null
  return { agreement, scripts, autoRenewal: autoRenewal === true }
}

export const FORFEITURE = {
  en: "If you cancel, all unused credits are forfeited when the paid term ends, with no refund.",
  zh: "取消后，未用额度在已付周期结束时全部失效，不予退款。",
}

export function checkoutCopy(locale: "en" | "zh", months: number, amountCents: number) {
  const trial = months === 0
  const amount = `$${(amountCents / 100).toFixed(2)}`
  if (locale === "zh") {
    return {
      labels: {
        agreement: "我同意《客户协议》并知悉《隐私政策》",
        autoRenewal: trial ? null : "我同意自动续费并授权定期扣款",
        scripts: "我同意承担脚本与发布责任",
      },
      renewalSummary: trial ? null : `每${months === 1 ? "月" : `${months} 个月`}自动扣款 ${amount}（另加适用税费），直至取消。可在续费前到账单页取消。`,
      agreementText: "我同意 NextGenAvatar《客户协议》，包括第 23.3 条有约束力的个人仲裁（可在 30 天内发邮件至 info@2301pictures.com 选择退出）及第 23.4 条单独的集体诉讼权利放弃，并知悉《隐私政策》。我本人出镜，须在采集照片或录音前亲自签署肖像、声音与生物识别授权并录制授权视频。",
      renewalConsentText: trial ? null : "我同意按上述条款自动续费，授权定期扣款，直至我取消。",
      scriptsText: "我撰写并确认全部脚本（含 AI 生成内容），NextGenAvatar 不审核。我对内容及发布负全责，遵守法律、平台和行业规定，并按要求添加 AI 等披露或标识，包括必要的视频内标注。",
      purchaseDisclosure: trial
        ? `一次性支付 ${amount}，获得一条约一分钟的电影版体验视频。每个账号限购一次，不续费，不抵扣套餐。提交制作前可申请全额退款，提交后不退款，第 10.4 条或法律另有规定的除外。`
        : `每${months === 1 ? "月" : `${months} 个月`}自动续费 ${amount}（另加适用税费），直至取消。可在续费日前随时到账号的账单页面取消，服务和额度可用至已付周期结束。订阅有效期间，未用额度可顺延，在发放周期结束 3 个月后失效。${FORFEITURE.zh}不含修改服务。`,
    }
  }
  return {
    labels: {
      agreement: "I agree to the Customer Agreement and acknowledge the Privacy Policy",
      autoRenewal: trial ? null : "I agree to automatic renewal and recurring charges",
      scripts: "I accept responsibility for scripts and publication",
    },
    renewalSummary: trial ? null : `Renews at ${amount} plus tax every ${months === 1 ? "month" : `${months} months`} until canceled. Cancel in Billing before renewal.`,
    agreementText: CHECKOUT_AGREEMENT,
    renewalConsentText: trial ? null : CHECKOUT_RENEWAL_CONSENT,
    scriptsText: CHECKOUT_SCRIPTS,
    purchaseDisclosure: trial ? trialDisclosure(amountCents) : renewalDisclosure(months, amountCents),
  }
}

export function renewalDisclosure(months: number, amountCents: number): string {
  return `Your plan renews automatically every ${months === 1 ? "month" : `${months} months`} at $${(amountCents / 100).toFixed(2)} plus taxes until you cancel. Cancel any time online in your Account under Billing before the renewal date; you keep access and can use your credits through the end of the paid term. Unused credits carry over to later billing terms but expire 3 months after the end of the billing term in which they were allocated, while your subscription is active. ${FORFEITURE.en} Revisions are not included.`
}

export function trialDisclosure(amountCents: number): string {
  return `One-time $${(amountCents / 100).toFixed(2)} for one complete cinematic-style trial video of about one minute. Limit one per account. Does not renew. Not credited toward a plan. Fully refundable on request at any time before Submission; non-refundable after Submission, except as stated in Section 10.4 or where required by law.`
}
