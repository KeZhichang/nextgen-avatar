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

export type ScriptOption = "supplied" | "professional" | "creative"
export type BillingPeriod = "monthly" | "yearly"

export type CheckoutExtras = {
  script: boolean
  creativeScript?: boolean
  duration: boolean
}

export const annualBillingConfig = {
  serviceMonths: 12,
  billedMonths: 11,
} as const

export const hybridOrderId = "mix-6-2"

export const monthlyScriptAddonRates: Record<
  number,
  { professional: number; creative: number }
> = {
  4: { professional: 80, creative: 160 },
  8: { professional: 150, creative: 300 },
  12: { professional: 200, creative: 400 },
}

export const hybridScriptAddonRates = {
  professional: 100,
  creative: 200,
} as const

export const singleScriptAddonRates = {
  professional: 25,
  creative: 50,
} as const

export function withTrialPrice(plans: Plan[], price: number | null | undefined): Plan[] {
  const others = plans.filter(item => item.id !== "trial")
  if (price == null) return others
  return [{
    id: "trial",
    zh: "体验视频（单条）",
    en: "Trial Video (1 video)",
    tagZh: "首单尝鲜",
    tagEn: "Starter Trial",
    count: 1,
    price,
    active: true,
  }, ...others]
}

export const defaultPlans: Plan[] = [
  {
    id: "presenter-single",
    zh: "AI 标准版口播 · 单条按次",
    en: "AI Standard Presenter · Single",
    tagZh: "按次购买",
    tagEn: "Pay as you go",
    count: 1,
    price: 75,
    active: true,
  },
  {
    id: "presenter-4",
    zh: "AI 标准版口播 · 4 条/月",
    en: "AI Standard Presenter · 4 Videos/mo",
    tagZh: "月度入门",
    tagEn: "Monthly 4",
    count: 4,
    price: 249,
    active: true,
  },
  {
    id: "presenter-8",
    zh: "AI 标准版口播 · 8 条/月",
    en: "AI Standard Presenter · 8 Videos/mo",
    tagZh: "最受欢迎",
    tagEn: "Most Popular",
    count: 8,
    price: 469,
    active: true,
  },
  {
    id: "presenter-12",
    zh: "AI 标准版口播 · 12 条/月",
    en: "AI Standard Presenter · 12 Videos/mo",
    tagZh: "批量优惠",
    tagEn: "Best Value",
    count: 12,
    price: 669,
    active: true,
  },
  {
    id: "presenter-4-yearly",
    zh: "AI 标准版口播 · 年付 48 条（4条/月）",
    en: "AI Standard Presenter · Yearly 48 (4/mo)",
    tagZh: "送 1 个月",
    tagEn: "1 month free",
    count: 48,
    price: 2739,
    regular: 2988,
    active: true,
  },
  {
    id: "presenter-8-yearly",
    zh: "AI 标准版口播 · 年付 96 条（8条/月）",
    en: "AI Standard Presenter · Yearly 96 (8/mo)",
    tagZh: "最受欢迎",
    tagEn: "Most Popular",
    count: 96,
    price: 5159,
    regular: 5628,
    active: true,
  },
  {
    id: "presenter-12-yearly",
    zh: "AI 标准版口播 · 年付 144 条（12条/月）",
    en: "AI Standard Presenter · Yearly 144 (12/mo)",
    tagZh: "送 1 个月",
    tagEn: "1 month free",
    count: 144,
    price: 7359,
    regular: 8028,
    active: true,
  },
  {
    id: "cinematic-single",
    zh: "AI 电影版口播 · 单条按次",
    en: "AI Cinematic Presenter · Single",
    tagZh: "按次购买",
    tagEn: "Pay as you go",
    count: 1,
    price: 89,
    active: true,
  },
  {
    id: "cinematic-4",
    zh: "AI 电影版口播 · 4 条/月",
    en: "AI Cinematic Presenter · 4 Videos/mo",
    tagZh: "电影版",
    tagEn: "Cinematic 4",
    count: 4,
    price: 299,
    active: true,
  },
  {
    id: "cinematic-8",
    zh: "AI 电影版口播 · 8 条/月",
    en: "AI Cinematic Presenter · 8 Videos/mo",
    tagZh: "最受欢迎",
    tagEn: "Most Popular",
    count: 8,
    price: 569,
    active: true,
  },
  {
    id: "cinematic-12",
    zh: "AI 电影版口播 · 12 条/月",
    en: "AI Cinematic Presenter · 12 Videos/mo",
    tagZh: "批量优惠",
    tagEn: "Best Value",
    count: 12,
    price: 819,
    active: true,
  },
  {
    id: "cinematic-4-yearly",
    zh: "AI 电影版口播 · 年付 48 条（4条/月）",
    en: "AI Cinematic Presenter · Yearly 48 (4/mo)",
    tagZh: "送 1 个月",
    tagEn: "1 month free",
    count: 48,
    price: 3289,
    regular: 3588,
    active: true,
  },
  {
    id: "cinematic-8-yearly",
    zh: "AI 电影版口播 · 年付 96 条（8条/月）",
    en: "AI Cinematic Presenter · Yearly 96 (8/mo)",
    tagZh: "最受欢迎",
    tagEn: "Most Popular",
    count: 96,
    price: 6259,
    regular: 6828,
    active: true,
  },
  {
    id: "cinematic-12-yearly",
    zh: "AI 电影版口播 · 年付 144 条（12条/月）",
    en: "AI Cinematic Presenter · Yearly 144 (12/mo)",
    tagZh: "送 1 个月",
    tagEn: "1 month free",
    count: 144,
    price: 9009,
    regular: 9828,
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

const presenterMonthlyByCount: Record<number, number> = {
  4: 249,
  8: 469,
  12: 669,
}
const cinematicMonthlyByCount: Record<number, number> = {
  4: 299,
  8: 569,
  12: 819,
}

export function isYearlyPlanId(planId: string): boolean {
  return planId.trim().endsWith("-yearly")
}

export function getMonthlyCounterpartId(planId: string): string {
  return isYearlyPlanId(planId)
    ? planId.trim().slice(0, -"-yearly".length)
    : planId.trim()
}

export function getYearlyCounterpartId(planId: string): string | undefined {
  const clean = getMonthlyCounterpartId(planId)
  if (/^(presenter|cinematic)-(4|8|12)$/.test(clean)) {
    return `${clean}-yearly`
  }
  return undefined
}

export function parseRequestedPlanParam(rawPlanId: string): {
  basePlanId: string
  scriptOption: ScriptOption
  withScripts: boolean
  billing: BillingPeriod
} {
  const trimmed = rawPlanId.trim()
  let basePlanId = trimmed
  let scriptOption: ScriptOption = "supplied"
  if (trimmed.endsWith("-creative")) {
    basePlanId = trimmed.slice(0, -"-creative".length)
    scriptOption = "creative"
  } else if (trimmed.endsWith("-scripts")) {
    basePlanId = trimmed.slice(0, -"-scripts".length)
    scriptOption = "professional"
  }
  return {
    basePlanId,
    scriptOption,
    withScripts: scriptOption === "professional",
    billing: isYearlyPlanId(basePlanId) ? "yearly" : "monthly",
  }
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
  const pMonthly = presenterMonthlyByCount[total]
  const cMonthly = cinematicMonthlyByCount[total]
  if (!pMonthly || !cMonthly) return undefined
  const monthlyPrice =
    Math.round(((standard * pMonthly + cinematic * cMonthly) * 100) / total) /
    100
  return {
    id: planId,
    zh: `自选混搭套餐（${standard} 标准 + ${cinematic} 电影）`,
    en: `Mixed Presenter Plan (${standard} Standard + ${cinematic} Cinematic)`,
    tagZh: "自选混搭",
    tagEn: "Custom Mix",
    count: total,
    price: monthlyPrice,
    active: true,
  }
}

export function getScriptAddonPriceForPlan(
  plan: Pick<Plan, "id" | "count">,
  optionOrBasePrice: Exclude<ScriptOption, "supplied"> | number = "professional",
  baseSinglePrice?: number
): number {
  const option: Exclude<ScriptOption, "supplied"> =
    typeof optionOrBasePrice === "string" ? optionOrBasePrice : "professional"
  const resolvedSingleBase =
    typeof optionOrBasePrice === "number"
      ? optionOrBasePrice
      : (baseSinglePrice ?? singleScriptAddonRates[option])

  if (plan.id === hybridOrderId) {
    return hybridScriptAddonRates[option]
  }
  if (isYearlyPlanId(plan.id)) {
    const monthlyCount = Math.round(
      plan.count / annualBillingConfig.serviceMonths
    )
    const monthlyTier = monthlyScriptAddonRates[monthlyCount]
    if (monthlyTier) {
      return monthlyTier[option] * annualBillingConfig.serviceMonths
    }
    return resolvedSingleBase * plan.count
  }
  if (plan.count <= 1) {
    return resolvedSingleBase
  }
  const monthlyTier = monthlyScriptAddonRates[plan.count]
  if (monthlyTier) {
    return monthlyTier[option]
  }
  return resolvedSingleBase * plan.count
}

export function getAnnualSavingForPlan(
  plan: Pick<Plan, "id" | "price" | "regular">
): number {
  if (!isYearlyPlanId(plan.id)) return 0
  if (plan.regular && plan.regular > plan.price) {
    return Math.round((plan.regular - plan.price) * 100) / 100
  }
  return (
    Math.round(
      (plan.price / annualBillingConfig.billedMonths) *
        (annualBillingConfig.serviceMonths - annualBillingConfig.billedMonths) *
        100
    ) / 100
  )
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
    en: "Professional Scriptwriting",
    price: 25,
    active: true,
  },
  {
    id: "creative-script",
    zh: "深度原创脚本撰写",
    en: "Creative Scriptwriting",
    price: 50,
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

export const defaultAddons = { script: 25, creativeScript: 50, duration: 15 }
export const stripePreviewPlans = [...defaultPlans, defaultQuote]

export function stripePreviewTotal(plan: Plan, extras: CheckoutExtras) {
  const scriptFee = extras.creativeScript
    ? getScriptAddonPriceForPlan(plan, "creative", defaultAddons.creativeScript)
    : extras.script
      ? getScriptAddonPriceForPlan(plan, "professional", defaultAddons.script)
      : 0
  return (
    plan.price +
    scriptFee +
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
  orderId?: string
  receiptUrl?: string
  livemode?: boolean
}
