export type EntitlementType =
  | "presenter"
  | "cinematic"
  | "trial"
  | "script_professional"
  | "script_creative"

export type EntitlementGrantSpec = {
  type: EntitlementType
  quantity: number
  note?: string
  effectiveAt?: string
  expiresAt?: string | null
  idempotencyKey?: string
  metadata?: Record<string, unknown>
}

export type EntitlementBucketSnapshot = {
  id: string
  entitlementType: EntitlementType
  sourceOrderId?: string | null
  grantedQty: number
  reservedQty: number
  usedQty: number
  revokedQty: number
  availableQty: number
  effectiveAt: string
  expiresAt?: string | null
  isRollover?: boolean
}

export type EntitlementTypeSummary = {
  granted: number
  available: number
  reserved: number
  used: number
  revoked: number
  upcoming: number
}

export type EntitlementSummaryMap = Record<EntitlementType, EntitlementTypeSummary>

const ANNUAL_SERVICE_MONTHS = 12

function stripScriptSuffix(rawPlanId: string): {
  baseId: string
  suffixScript?: "script_professional" | "script_creative"
} {
  const trimmed = rawPlanId.trim()
  if (trimmed.endsWith("-creative")) {
    return {
      baseId: trimmed.slice(0, -"-creative".length),
      suffixScript: "script_creative",
    }
  }
  if (trimmed.endsWith("-scripts")) {
    return {
      baseId: trimmed.slice(0, -"-scripts".length),
      suffixScript: "script_professional",
    }
  }
  return { baseId: trimmed }
}

/**
 * Deterministically maps any v3 planId + addonIds + videoCount into typed V6 entitlements.
 * - Trial ($59) -> 1 independent `trial` credit (cannot be exchanged for Cinematic)
 * - Presenter single/monthly/yearly -> `presenter` credits (1 / 4 / 8 / 12 / 48 / 96 / 144)
 * - Cinematic single/monthly/yearly -> `cinematic` credits (1 / 4 / 8 / 12 / 48 / 96 / 144)
 * - Hybrid 6+2 / Custom Mix S+C -> separate `presenter` (S) + `cinematic` (C) credits
 * - Script addons (`script` / `creative-script` or plan suffix) -> independent script credits
 */
export function resolveOrderEntitlementGrants(params: {
  orderId: string
  planId?: string | null
  addonIds?: string[]
  videoCount?: number
}): EntitlementGrantSpec[] {
  const { orderId, planId, addonIds = [], videoCount } = params
  const { baseId, suffixScript } = stripScriptSuffix(planId || "")
  const grants: EntitlementGrantSpec[] = []
  let totalVideos: number

  if (baseId === "trial") {
    grants.push({
      type: "trial",
      quantity: 1,
      note: "Trial video entitlement (limit 1 per account)",
      idempotencyKey: `${orderId}:trial:1`,
      metadata: { planId: baseId },
    })
    totalVideos = 1
  } else if (/^mix-(\d+)-(\d+)$/.test(baseId)) {
    const match = /^mix-(\d+)-(\d+)$/.exec(baseId)!
    const standard = Math.max(0, Number(match[1]))
    const cinematic = Math.max(0, Number(match[2]))
    if (standard > 0) {
      grants.push({
        type: "presenter",
        quantity: standard,
        note: `Hybrid/Mixed plan (${baseId}) Standard videos`,
        idempotencyKey: `${orderId}:presenter:1`,
        metadata: { planId: baseId, mix: { standard, cinematic } },
      })
    }
    if (cinematic > 0) {
      grants.push({
        type: "cinematic",
        quantity: cinematic,
        note: `Hybrid/Mixed plan (${baseId}) Cinematic videos`,
        idempotencyKey: `${orderId}:cinematic:2`,
        metadata: { planId: baseId, mix: { standard, cinematic } },
      })
    }
    totalVideos = standard + cinematic
  } else if (baseId.startsWith("cinematic-")) {
    const isYearly = baseId.endsWith("-yearly")
    const monthlyMatch = /^cinematic-(\d+)(?:-yearly)?$/.exec(baseId)
    const computedCount = baseId === "cinematic-single"
      ? 1
      : monthlyMatch
        ? Number(monthlyMatch[1]) * (isYearly ? ANNUAL_SERVICE_MONTHS : 1)
        : Math.max(1, videoCount ?? 1)
    grants.push({
      type: "cinematic",
      quantity: computedCount,
      note: `AI Cinematic Presenter (${baseId})`,
      idempotencyKey: `${orderId}:cinematic:1`,
      metadata: { planId: baseId, billing: isYearly ? "yearly" : "monthly" },
    })
    totalVideos = computedCount
  } else if (baseId.startsWith("presenter-")) {
    const isYearly = baseId.endsWith("-yearly")
    const monthlyMatch = /^presenter-(\d+)(?:-yearly)?$/.exec(baseId)
    const computedCount = baseId === "presenter-single"
      ? 1
      : monthlyMatch
        ? Number(monthlyMatch[1]) * (isYearly ? ANNUAL_SERVICE_MONTHS : 1)
        : Math.max(1, videoCount ?? 1)
    grants.push({
      type: "presenter",
      quantity: computedCount,
      note: `AI Standard Presenter (${baseId})`,
      idempotencyKey: `${orderId}:presenter:1`,
      metadata: { planId: baseId, billing: isYearly ? "yearly" : "monthly" },
    })
    totalVideos = computedCount
  } else {
    // Custom quote or fallback standard plan
    const fallbackCount = Math.max(1, videoCount ?? 1)
    grants.push({
      type: "presenter",
      quantity: fallbackCount,
      note: `Package credits (${baseId || "quote"})`,
      idempotencyKey: `${orderId}:presenter:1`,
      metadata: { planId: baseId || "quote" },
    })
    totalVideos = fallbackCount
  }

  const normalizedAddons = new Set(addonIds.map((a) => a.trim().toLowerCase()))
  const scriptType: "script_professional" | "script_creative" | undefined =
    normalizedAddons.has("creative-script") || suffixScript === "script_creative"
      ? "script_creative"
      : normalizedAddons.has("script") || suffixScript === "script_professional"
        ? "script_professional"
        : undefined

  if (scriptType && totalVideos > 0) {
    grants.push({
      type: scriptType,
      quantity: totalVideos,
      note:
        scriptType === "script_creative"
          ? `Creative scriptwriting credits (${totalVideos})`
          : `Professional scriptwriting credits (${totalVideos})`,
      idempotencyKey: `${orderId}:${scriptType}:3`,
      metadata: { planId: baseId || "quote" },
    })
  }

  return grants
}

export function createEmptyEntitlementSummary(): EntitlementSummaryMap {
  return {
    presenter: { granted: 0, available: 0, reserved: 0, used: 0, revoked: 0, upcoming: 0 },
    cinematic: { granted: 0, available: 0, reserved: 0, used: 0, revoked: 0, upcoming: 0 },
    trial: { granted: 0, available: 0, reserved: 0, used: 0, revoked: 0, upcoming: 0 },
    script_professional: { granted: 0, available: 0, reserved: 0, used: 0, revoked: 0, upcoming: 0 },
    script_creative: { granted: 0, available: 0, reserved: 0, used: 0, revoked: 0, upcoming: 0 },
  }
}

export function summarizeEntitlementBuckets(
  buckets: readonly EntitlementBucketSnapshot[],
  now: Date = new Date()
): EntitlementSummaryMap {
  const summary = createEmptyEntitlementSummary()
  const nowMs = now.getTime()

  for (const bucket of buckets) {
    const slot = summary[bucket.entitlementType]
    if (!slot) continue
    const effectiveMs = Date.parse(bucket.effectiveAt)
    const expiresMs = bucket.expiresAt ? Date.parse(bucket.expiresAt) : Number.POSITIVE_INFINITY
    const isExpired = Number.isFinite(expiresMs) && expiresMs <= nowMs
    const isUpcoming = Number.isFinite(effectiveMs) && effectiveMs > nowMs
    const computedAvail = Math.max(
      0,
      bucket.grantedQty - bucket.reservedQty - bucket.usedQty - bucket.revokedQty
    )

    slot.granted += bucket.grantedQty
    slot.reserved += bucket.reservedQty
    slot.used += bucket.usedQty
    slot.revoked += bucket.revokedQty
    if (!isExpired) {
      if (isUpcoming) {
        slot.upcoming += computedAvail
      } else {
        slot.available += computedAvail
      }
    }
  }

  return summary
}
