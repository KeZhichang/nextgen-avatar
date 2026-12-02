export type Plan = {
  id: string
  zh: string
  en: string
  tagZh?: string
  tagEn?: string
  count: number
  price: number
  regular?: number
  renewal?: number
  active?: boolean
}

export type Addon = {
  id: string
  zh: string
  en: string
  price: number
  active: boolean
}

export type CheckoutExtras = { script: boolean; duration: boolean }

export const studioSetupFee = 100
export const hybridOrderId = "mix-6-2"

export const monthlyScriptAddonRates: Record<number, number> = {
  4: 80,
  8: 150,
  12: 200,
}

export const defaultPlans: Plan[] = [
  {
    id: "trial",
    zh: "体验视频（单条）",
    en: "Trial Video (1 video)",
    tagZh: "首单尝鲜",
    tagEn: "Starter Trial",
    count: 1,
    price: 39,
    active: true,
  },
  {
    id: "presenter-single",
    zh: "AI 标准版口播 · 单条按次",
    en: "AI Standard Presenter · Single",
    tagZh: "按次购买",
    tagEn: "Pay as you go",
    count: 1,
    price: 69,
    active: true,
  },
  {
    id: "presenter-4",
    zh: "AI 标准版口播 · 4 条套餐",
    en: "AI Standard Presenter · 4 Videos",
    tagZh: "月度入门",
    tagEn: "Monthly 4",
    count: 4,
    price: 349,
    renewal: 249,
    active: true,
  },
  {
    id: "presenter-8",
    zh: "AI 标准版口播 · 8 条套餐",
    en: "AI Standard Presenter · 8 Videos",
    tagZh: "最受欢迎",
    tagEn: "Most Popular",
    count: 8,
    price: 569,
    renewal: 469,
    active: true,
  },
  {
    id: "presenter-12",
    zh: "AI 标准版口播 · 12 条套餐",
    en: "AI Standard Presenter · 12 Videos",
    tagZh: "批量优惠",
    tagEn: "Best Value",
    count: 12,
    price: 769,
    renewal: 669,
    active: true,
  },
  {
    id: "cinematic-single",
    zh: "AI 电影版口播 · 单条按次",
    en: "AI Cinematic Presenter · Single",
    tagZh: "按次购买",
    tagEn: "Pay as you go",
    count: 1,
    price: 79,
    active: true,
  },
  {
    id: "cinematic-4",
    zh: "AI 电影版口播 · 4 条套餐",
    en: "AI Cinematic Presenter · 4 Videos",
    tagZh: "电影版",
    tagEn: "Cinematic 4",
    count: 4,
    price: 399,
    renewal: 299,
    active: true,
  },
  {
    id: "cinematic-8",
    zh: "AI 电影版口播 · 8 条套餐",
    en: "AI Cinematic Presenter · 8 Videos",
    tagZh: "最受欢迎",
    tagEn: "Most Popular",
    count: 8,
    price: 669,
    renewal: 569,
    active: true,
  },
  {
    id: "cinematic-12",
    zh: "AI 电影版口播 · 12 条套餐",
    en: "AI Cinematic Presenter · 12 Videos",
    tagZh: "批量优惠",
    tagEn: "Best Value",
    count: 12,
    price: 919,
    renewal: 819,
    active: true,
  },
  {
    id: hybridOrderId,
    zh: "个人品牌混合套餐（6 标准 + 2 电影）",
    en: "Personal Brand Hybrid Plan (6 Standard + 2 Cinematic)",
    tagZh: "特惠推荐",
    tagEn: "Special Offer",
    count: 8,
    price: 499,
    active: true,
  },
]

const presenterRenewalByCount: Record<number, number> = {
  4: 249,
  8: 469,
  12: 669,
}
const cinematicRenewalByCount: Record<number, number> = {
  4: 299,
  8: 569,
  12: 819,
}

export function parseRequestedPlanParam(rawPlanId: string): {
  basePlanId: string
  withScripts: boolean
} {
  const trimmed = rawPlanId.trim()
  if (trimmed.endsWith("-scripts")) {
    return {
      basePlanId: trimmed.slice(0, -"-scripts".length),
      withScripts: true,
    }
  }
  return { basePlanId: trimmed, withScripts: false }
}

export function resolveDynamicMixPlan(planId: string): Plan | undefined {
  const match = /^mix-(\d+)-(\d+)$/.exec(planId.trim())
  if (!match) return undefined
  const standard = Number(match[1])
  const cinematic = Number(match[2])
  const total = standard + cinematic
  if (standard < 1 || cinematic < 1) return undefined
  if (planId === hybridOrderId) {
    return defaultPlans.find((item) => item.id === hybridOrderId)
  }
  const pRenewal = presenterRenewalByCount[total]
  const cRenewal = cinematicRenewalByCount[total]
  if (!pRenewal || !cRenewal) return undefined
  const renewal =
    Math.round(((standard * pRenewal + cinematic * cRenewal) * 100) / total) /
    100
  return {
    id: planId,
    zh: `自选混搭套餐（${standard} 标准 + ${cinematic} 电影）`,
    en: `Mixed Presenter Plan (${standard} Standard + ${cinematic} Cinematic)`,
    tagZh: "自选混搭",
    tagEn: "Custom Mix",
    count: total,
    price: Math.round((renewal + studioSetupFee) * 100) / 100,
    renewal,
    active: true,
  }
}

export function getScriptAddonPriceForPlan(
  plan: Pick<Plan, "id" | "count">,
  baseSinglePrice = 25
): number {
  if (plan.id === hybridOrderId) return 100
  if (plan.count <= 1) return baseSinglePrice
  const monthlyRate = monthlyScriptAddonRates[plan.count]
  if (typeof monthlyRate === "number") return monthlyRate
  return baseSinglePrice * plan.count
}

export const defaultQuote: Plan = {
  id: "quote",
  zh: "定制报价单 #QUOTE-8842",
  en: "Custom quote #QUOTE-8842",
  count: 10,
  price: 1250,
  active: true,
}

export const defaultAddonItems: Addon[] = [
  {
    id: "script",
    zh: "专业口播脚本撰写",
    en: "Professional scriptwriting",
    price: 25,
    active: true,
  },
  {
    id: "duration",
    zh: "单条延长时长 (+30 秒)",
    en: "Extra runtime (+30 seconds)",
    price: 15,
    active: true,
  },
]

export const defaultAddons = { script: 25, duration: 15 }
export const stripePreviewPlans = [...defaultPlans, defaultQuote]

export function stripePreviewTotal(plan: Plan, extras: CheckoutExtras) {
  return (
    plan.price +
    (extras.script ? getScriptAddonPriceForPlan(plan, defaultAddons.script) : 0) +
    (extras.duration ? defaultAddons.duration : 0)
  )
}

export type StripePreviewReceipt = {
  id: string
  planId: string
  extras: CheckoutExtras
  total: number
  method: "card" | "apple" | "ach"
  status: "paid" | "processing" | "open" | "expired" | "failed"
  receiptUrl?: string
  livemode?: boolean
}
