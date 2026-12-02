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

const fallbackPlans: Record<string, ServerPlanPricing> = {
  trial: {
    id: "trial",
    nameZh: "体验视频（单条）",
    nameEn: "Trial Video (1 video)",
    videoCount: 1,
    priceDollars: 39,
  },
  "presenter-single": {
    id: "presenter-single",
    nameZh: "AI 标准版口播 · 单条按次",
    nameEn: "AI Standard Presenter · Single",
    videoCount: 1,
    priceDollars: 69,
  },
  "presenter-4": {
    id: "presenter-4",
    nameZh: "AI 标准版口播 · 4 条套餐",
    nameEn: "AI Standard Presenter · 4 Videos",
    videoCount: 4,
    priceDollars: 349,
    renewalDollars: 249,
  },
  "presenter-8": {
    id: "presenter-8",
    nameZh: "AI 标准版口播 · 8 条套餐",
    nameEn: "AI Standard Presenter · 8 Videos",
    videoCount: 8,
    priceDollars: 569,
    renewalDollars: 469,
  },
  "presenter-12": {
    id: "presenter-12",
    nameZh: "AI 标准版口播 · 12 条套餐",
    nameEn: "AI Standard Presenter · 12 Videos",
    videoCount: 12,
    priceDollars: 769,
    renewalDollars: 669,
  },
  "cinematic-single": {
    id: "cinematic-single",
    nameZh: "AI 电影版口播 · 单条按次",
    nameEn: "AI Cinematic Presenter · Single",
    videoCount: 1,
    priceDollars: 79,
  },
  "cinematic-4": {
    id: "cinematic-4",
    nameZh: "AI 电影版口播 · 4 条套餐",
    nameEn: "AI Cinematic Presenter · 4 Videos",
    videoCount: 4,
    priceDollars: 399,
    renewalDollars: 299,
  },
  "cinematic-8": {
    id: "cinematic-8",
    nameZh: "AI 电影版口播 · 8 条套餐",
    nameEn: "AI Cinematic Presenter · 8 Videos",
    videoCount: 8,
    priceDollars: 669,
    renewalDollars: 569,
  },
  "cinematic-12": {
    id: "cinematic-12",
    nameZh: "AI 电影版口播 · 12 条套餐",
    nameEn: "AI Cinematic Presenter · 12 Videos",
    videoCount: 12,
    priceDollars: 919,
    renewalDollars: 819,
  },
  "mix-6-2": {
    id: "mix-6-2",
    nameZh: "个人品牌混合套餐（6 标准 + 2 电影）",
    nameEn: "Personal Brand Hybrid Plan (6 Standard + 2 Cinematic)",
    videoCount: 8,
    priceDollars: 499,
  },
}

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

function resolveFallbackPlan(rawPlanId: string): ServerPlanPricing | undefined {
  const cleanId = rawPlanId.endsWith("-scripts")
    ? rawPlanId.slice(0, -"-scripts".length)
    : rawPlanId
  if (fallbackPlans[cleanId]) return fallbackPlans[cleanId]
  const match = /^mix-(\d+)-(\d+)$/.exec(cleanId)
  if (!match) return undefined
  const standard = Number(match[1])
  const cinematic = Number(match[2])
  const total = standard + cinematic
  if (standard < 1 || cinematic < 1) return undefined
  const pRenewal = presenterRenewalByCount[total]
  const cRenewal = cinematicRenewalByCount[total]
  if (!pRenewal || !cRenewal) return undefined
  const renewalDollars =
    Math.round(((standard * pRenewal + cinematic * cRenewal) * 100) / total) /
    100
  return {
    id: cleanId,
    nameZh: `自选混搭套餐（${standard} 标准 + ${cinematic} 电影）`,
    nameEn: `Mixed Presenter Plan (${standard} Standard + ${cinematic} Cinematic)`,
    videoCount: total,
    priceDollars: Math.round((renewalDollars + 100) * 100) / 100,
    renewalDollars,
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
  planId: string
  locale: "zh" | "en"
  authorizationHeader?: string | string[]
  clientId?: string
  env: CheckoutEligibilityEnv
}): Promise<EligibilityCheckResult> {
  const { planId, locale, authorizationHeader, clientId, env } = options
  const normalizedPlanId = planId.endsWith("-scripts")
    ? planId.slice(0, -"-scripts".length)
    : planId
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

    // 2. Fetch authoritative plan pricing from database (supports dynamic admin edits)
    try {
      const apiKey = serviceRoleKey || anonKey
      const authBearer = serviceRoleKey || userToken || anonKey
      const planRes = await fetch(
        `${supabaseUrl}/rest/v1/plans?id=eq.${encodeURIComponent(normalizedPlanId)}&select=id,name_zh,name_en,video_count,price_cents,renewal_price_cents&limit=1`,
        {
          headers: {
            apikey: apiKey,
            Authorization: `Bearer ${authBearer}`,
          },
        }
      )
      if (planRes.ok) {
        const rows = (await planRes.json()) as Array<{
          id: string
          name_zh: string
          name_en: string
          video_count: number
          price_cents: number
          renewal_price_cents?: number | null
        }>
        const row = rows[0]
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
                : fallbackPlans[row.id]?.renewalDollars,
          }
        }
      }
    } catch {
      // Fall back to static catalog if DB lookup fails
    }
  }

  // Rule 1: Starter Trial ($39) is strictly limited to new customers (first order only)
  if (normalizedPlanId === "trial" && isRepeatCustomer) {
    return {
      ok: false,
      status: 403,
      error: "trial_new_customers_only",
    }
  }

  // Rule 2: Repeat customers automatically receive renewal pricing; new customers pay first-month price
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
