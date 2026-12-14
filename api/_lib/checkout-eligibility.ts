import type Stripe from "stripe"
import { readTrialPrice } from "./stripe-catalog.js"

export type CheckoutEligibilityEnv = {
  supabaseUrl?: string
  supabaseAnonKey?: string
  supabaseServiceRoleKey?: string
}

export type ServerPlanPricing = {
  id: string
  nameZh: string
  nameEn: string
  videoCount: number
  priceDollars: number
  renewalDollars?: number
}

export type EligibilityCheckResult = {
  ok: boolean
  status?: number
  error?: string
  isRepeatCustomer?: boolean
  appliedRenewal?: boolean
  authoritativePrice?: number
  authoritativeName?: string
  authoritativeCount?: number
}

const ANNUAL_SERVICE_MONTHS = 12
const ANNUAL_BILLED_MONTHS = 11

const fallbackPlans: Record<string, ServerPlanPricing> = {
  "presenter-single": {
    id: "presenter-single",
    nameZh: "AI 标准版口播 · 单条按次",
    nameEn: "AI Standard Presenter · Single",
    videoCount: 1,
    priceDollars: 75,
  },
  "presenter-4": {
    id: "presenter-4",
    nameZh: "AI 标准版口播 · 4 条/月",
    nameEn: "AI Standard Presenter · 4 Videos/mo",
    videoCount: 4,
    priceDollars: 249,
  },
  "presenter-8": {
    id: "presenter-8",
    nameZh: "AI 标准版口播 · 8 条/月",
    nameEn: "AI Standard Presenter · 8 Videos/mo",
    videoCount: 8,
    priceDollars: 469,
  },
  "presenter-12": {
    id: "presenter-12",
    nameZh: "AI 标准版口播 · 12 条/月",
    nameEn: "AI Standard Presenter · 12 Videos/mo",
    videoCount: 12,
    priceDollars: 669,
  },
  "presenter-4-yearly": {
    id: "presenter-4-yearly",
    nameZh: "AI 标准版口播 · 年付 48 条（4条/月）",
    nameEn: "AI Standard Presenter · Yearly 48 (4/mo)",
    videoCount: 48,
    priceDollars: 2739,
  },
  "presenter-8-yearly": {
    id: "presenter-8-yearly",
    nameZh: "AI 标准版口播 · 年付 96 条（8条/月）",
    nameEn: "AI Standard Presenter · Yearly 96 (8/mo)",
    videoCount: 96,
    priceDollars: 5159,
  },
  "presenter-12-yearly": {
    id: "presenter-12-yearly",
    nameZh: "AI 标准版口播 · 年付 144 条（12条/月）",
    nameEn: "AI Standard Presenter · Yearly 144 (12/mo)",
    videoCount: 144,
    priceDollars: 7359,
  },
  "cinematic-single": {
    id: "cinematic-single",
    nameZh: "AI 电影版口播 · 单条按次",
    nameEn: "AI Cinematic Presenter · Single",
    videoCount: 1,
    priceDollars: 89,
  },
  "cinematic-4": {
    id: "cinematic-4",
    nameZh: "AI 电影版口播 · 4 条/月",
    nameEn: "AI Cinematic Presenter · 4 Videos/mo",
    videoCount: 4,
    priceDollars: 299,
  },
  "cinematic-8": {
    id: "cinematic-8",
    nameZh: "AI 电影版口播 · 8 条/月",
    nameEn: "AI Cinematic Presenter · 8 Videos/mo",
    videoCount: 8,
    priceDollars: 569,
  },
  "cinematic-12": {
    id: "cinematic-12",
    nameZh: "AI 电影版口播 · 12 条/月",
    nameEn: "AI Cinematic Presenter · 12 Videos/mo",
    videoCount: 12,
    priceDollars: 819,
  },
  "cinematic-4-yearly": {
    id: "cinematic-4-yearly",
    nameZh: "AI 电影版口播 · 年付 48 条（4条/月）",
    nameEn: "AI Cinematic Presenter · Yearly 48 (4/mo)",
    videoCount: 48,
    priceDollars: 3289,
  },
  "cinematic-8-yearly": {
    id: "cinematic-8-yearly",
    nameZh: "AI 电影版口播 · 年付 96 条（8条/月）",
    nameEn: "AI Cinematic Presenter · Yearly 96 (8/mo)",
    videoCount: 96,
    priceDollars: 6259,
  },
  "cinematic-12-yearly": {
    id: "cinematic-12-yearly",
    nameZh: "AI 电影版口播 · 年付 144 条（12条/月）",
    nameEn: "AI Cinematic Presenter · Yearly 144 (12/mo)",
    videoCount: 144,
    priceDollars: 9009,
  },
  "mix-6-2": {
    id: "mix-6-2",
    nameZh: "个人品牌混合套餐（6 标准 + 2 电影）",
    nameEn: "Personal Brand Hybrid Plan (6 Standard + 2 Cinematic)",
    videoCount: 8,
    priceDollars: 499,
  },
}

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

function stripScriptSuffix(rawPlanId: string): string {
  const trimmed = rawPlanId.trim()
  if (trimmed.endsWith("-creative")) {
    return trimmed.slice(0, -"-creative".length)
  }
  if (trimmed.endsWith("-scripts")) {
    return trimmed.slice(0, -"-scripts".length)
  }
  return trimmed
}

function resolveFallbackPlan(rawPlanId: string): ServerPlanPricing | undefined {
  const cleanId = stripScriptSuffix(rawPlanId)
  if (fallbackPlans[cleanId]) return fallbackPlans[cleanId]
  const match = /^mix-(\d+)-(\d+)$/.exec(cleanId)
  if (!match) return undefined
  const standard = Number(match[1])
  const cinematic = Number(match[2])
  const total = standard + cinematic
  if (standard < 1 || cinematic < 1) return undefined
  const pMonthly = presenterMonthlyByCount[total]
  const cMonthly = cinematicMonthlyByCount[total]
  if (!pMonthly || !cMonthly) return undefined
  const monthlyDollars =
    Math.round(((standard * pMonthly + cinematic * cMonthly) * 100) / total) /
    100
  return {
    id: cleanId,
    nameZh: `自选混搭套餐（${standard} 标准 + ${cinematic} 电影）`,
    nameEn: `Mixed Presenter Plan (${standard} Standard + ${cinematic} Cinematic)`,
    videoCount: total,
    priceDollars: monthlyDollars,
  }
}

function readBearerToken(authorizationHeader: string | string[] | undefined) {
  const raw = Array.isArray(authorizationHeader)
    ? authorizationHeader[0]
    : authorizationHeader
  if (!raw) return ""
  const match = raw.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim() ?? ""
}

export async function verifyCheckoutEligibility(options: {
  stripe: Stripe
  planPrice?: unknown
  planId: string
  locale: "zh" | "en"
  authorizationHeader?: string | string[]
  clientId?: string
  env: CheckoutEligibilityEnv
}): Promise<EligibilityCheckResult> {
  const { planId, locale, authorizationHeader, clientId, env } = options
  const normalizedPlanId = stripScriptSuffix(planId)
  if (!normalizedPlanId || normalizedPlanId === "quote") {
    return { ok: true, isRepeatCustomer: false, appliedRenewal: false }
  }

  const supabaseUrl = env.supabaseUrl?.trim().replace(/\/+$/, "") ?? ""
  const anonKey = env.supabaseAnonKey?.trim() ?? ""
  const serviceRoleKey = env.supabaseServiceRoleKey?.trim() ?? ""
  const userToken = readBearerToken(authorizationHeader)

  let isRepeatCustomer = false
  let dbPlan: ServerPlanPricing | null = null

  if (supabaseUrl && (anonKey || serviceRoleKey)) {
    // 1. Authoritatively check whether the authenticated user already has >= 1 order
    try {
      if (userToken && anonKey) {
        const rpcRes = await fetch(
          `${supabaseUrl}/rest/v1/rpc/is_repeat_customer`,
          {
            method: "POST",
            headers: {
              apikey: anonKey,
              Authorization: `Bearer ${userToken}`,
              "Content-Type": "application/json",
            },
            body: "{}",
          }
        )
        if (rpcRes.ok) {
          const parsed = (await rpcRes.json()) as unknown
          if (typeof parsed === "boolean") {
            isRepeatCustomer = parsed
          }
        }
      } else if (serviceRoleKey && clientId) {
        const rpcRes = await fetch(
          `${supabaseUrl}/rest/v1/rpc/is_repeat_customer`,
          {
            method: "POST",
            headers: {
              apikey: serviceRoleKey,
              Authorization: `Bearer ${serviceRoleKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ target_user_id: clientId }),
          }
        )
        if (rpcRes.ok) {
          const parsed = (await rpcRes.json()) as unknown
          if (typeof parsed === "boolean") {
            isRepeatCustomer = parsed
          }
        }
      }
    } catch {
      // Fail open on transient lookup issues only for non-critical metadata
    }
  }

  if (normalizedPlanId === "trial") {
    if (isRepeatCustomer) return { ok: false, status: 403, error: "trial_new_customers_only" }
    const price = await readTrialPrice(options.stripe).catch(() => null)
    if (price === null) return { ok: false, status: 503, error: "stripe_catalog_unavailable" }
    if (options.planPrice !== price) return { ok: false, status: 409, error: "price_changed" }
    return {
      ok: true, isRepeatCustomer, appliedRenewal: false, authoritativePrice: price,
      authoritativeName: locale === "zh" ? "体验视频（单条）" : "Trial Video (1 video)",
      authoritativeCount: 1,
    }
  }

  if (supabaseUrl && (anonKey || serviceRoleKey)) {
    // Other legacy preview plans still use the database catalog.
    try {
      const apiKey = serviceRoleKey || anonKey
      const authBearer = serviceRoleKey || userToken || anonKey
      const fetchPlanRow = async (id: string) => {
        const res = await fetch(
          `${supabaseUrl}/rest/v1/plans?id=eq.${encodeURIComponent(id)}&select=id,name_zh,name_en,video_count,price_cents,renewal_price_cents&limit=1`,
          {
            headers: {
              apikey: apiKey,
              Authorization: `Bearer ${authBearer}`,
            },
          }
        )
        if (!res.ok) return null
        const rows = (await res.json()) as Array<{
          id: string
          name_zh: string
          name_en: string
          video_count: number
          price_cents: number
          renewal_price_cents?: number | null
        }>
        return rows[0] ?? null
      }

      const row = await fetchPlanRow(normalizedPlanId)
      if (row && row.price_cents > 0) {
        dbPlan = {
          id: row.id,
          nameZh: row.name_zh,
          nameEn: row.name_en,
          videoCount: row.video_count,
          priceDollars: Math.round(row.price_cents) / 100,
          renewalDollars:
            typeof row.renewal_price_cents === "number" &&
            row.renewal_price_cents > 0
              ? Math.round(row.renewal_price_cents) / 100
              : undefined,
        }
      } else if (normalizedPlanId.endsWith("-yearly")) {
        // Fallback: derive yearly pricing dynamically from monthly DB row if yearly row isn't seeded yet
        const monthlyId = normalizedPlanId.slice(0, -"-yearly".length)
        const monthlyRow = await fetchPlanRow(monthlyId)
        if (monthlyRow && monthlyRow.price_cents > 0) {
          const baseMonthlyDollars =
            typeof monthlyRow.renewal_price_cents === "number" &&
            monthlyRow.renewal_price_cents > 0
              ? Math.round(monthlyRow.renewal_price_cents) / 100
              : Math.round(monthlyRow.price_cents) / 100
          const fallbackMeta = fallbackPlans[normalizedPlanId]
          dbPlan = {
            id: normalizedPlanId,
            nameZh:
              fallbackMeta?.nameZh ??
              `${monthlyRow.name_zh}（年付）`,
            nameEn:
              fallbackMeta?.nameEn ??
              `${monthlyRow.name_en} (Yearly)`,
            videoCount: monthlyRow.video_count * ANNUAL_SERVICE_MONTHS,
            priceDollars:
              Math.round(baseMonthlyDollars * ANNUAL_BILLED_MONTHS * 100) / 100,
          }
        }
      }
    } catch {
      // Fall back to static catalog if DB lookup fails
    }
  }

  const authoritative = dbPlan ?? resolveFallbackPlan(normalizedPlanId)
  if (!authoritative) {
    return { ok: true, isRepeatCustomer, appliedRenewal: false }
  }

  const canApplyRenewal =
    isRepeatCustomer &&
    typeof authoritative.renewalDollars === "number" &&
    authoritative.renewalDollars > 0 &&
    authoritative.renewalDollars < authoritative.priceDollars

  return {
    ok: true,
    isRepeatCustomer,
    appliedRenewal: canApplyRenewal,
    authoritativePrice: canApplyRenewal
      ? authoritative.renewalDollars
      : authoritative.priceDollars,
    authoritativeName:
      locale === "zh" ? authoritative.nameZh : authoritative.nameEn,
    authoritativeCount: authoritative.videoCount,
  }
}
