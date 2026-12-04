import type {
  EntitlementBucket,
  EntitlementGrantSpec,
  EntitlementSummaryMap,
  EntitlementType,
} from "./v6-types"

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
    const computedCount =
      baseId === "cinematic-single"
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
    const computedCount =
      baseId === "presenter-single"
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
  buckets: readonly EntitlementBucket[],
  now: Date = new Date()
): EntitlementSummaryMap {
  const summary = createEmptyEntitlementSummary()
  const nowMs = now.getTime()

  for (const bucket of buckets) {
    const slot = summary[bucket.entitlementType]
    if (!slot) continue
    const effectiveMs = Date.parse(bucket.effectiveAt)
    const expiresMs = bucket.expiresAt
      ? Date.parse(bucket.expiresAt)
      : Number.POSITIVE_INFINITY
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

export function sortBucketsForDeduction(a: EntitlementBucket, b: EntitlementBucket) {
  const aExp = a.expiresAt ? Date.parse(a.expiresAt) : Number.POSITIVE_INFINITY
  const bExp = b.expiresAt ? Date.parse(b.expiresAt) : Number.POSITIVE_INFINITY
  if (aExp !== bExp) return aExp - bExp
  const aEff = Date.parse(a.effectiveAt)
  const bEff = Date.parse(b.effectiveAt)
  if (aEff !== bEff) return aEff - bEff
  return Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id)
}

export function revokeAvailableBucketsInMemory(
  buckets: readonly EntitlementBucket[],
  userId: string,
  type: EntitlementType,
  quantity: number,
  nowIso: string,
) {
  let remaining = quantity
  const now = Date.parse(nowIso)
  const changes: { bucket: EntitlementBucket; delta: number }[] = []
  const eligible = buckets.filter((bucket) =>
    bucket.userId === userId && bucket.entitlementType === type &&
    Date.parse(bucket.effectiveAt) <= now && (!bucket.expiresAt || Date.parse(bucket.expiresAt) > now) &&
    bucket.availableQty > 0
  ).sort(sortBucketsForDeduction)

  for (const bucket of eligible) {
    const taken = Math.min(bucket.availableQty, remaining)
    changes.push({
      bucket: { ...bucket, revokedQty: bucket.revokedQty + taken, availableQty: bucket.availableQty - taken },
      delta: -taken,
    })
    remaining -= taken
    if (remaining === 0) return changes
  }

  return null
}

export function grantBucketsInMemory(
  existing: readonly EntitlementBucket[],
  userId: string,
  orderId: string | null,
  grants: readonly EntitlementGrantSpec[],
  nowIso: string = new Date().toISOString()
): { nextBuckets: EntitlementBucket[]; added: EntitlementBucket[] } {
  const seenKeys = new Set(
    existing.map((b) => b.idempotencyKey).filter(Boolean)
  )
  const added: EntitlementBucket[] = []

  grants.forEach((grant, idx) => {
    if (grant.quantity <= 0) return
    const key =
      grant.idempotencyKey || `${orderId ?? "manual"}:${grant.type}:${idx + 1}`
    if (seenKeys.has(key)) return
    seenKeys.add(key)
    added.push({
      id: `bkt-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      sourceOrderId: orderId,
      entitlementType: grant.type,
      grantedQty: grant.quantity,
      reservedQty: 0,
      usedQty: 0,
      revokedQty: 0,
      availableQty: grant.quantity,
      effectiveAt: grant.effectiveAt ?? nowIso,
      expiresAt: grant.expiresAt ?? null,
      isRollover: false,
      idempotencyKey: key,
      createdAt: nowIso,
    })
  })

  return {
    nextBuckets: [...existing, ...added],
    added,
  }
}

export function reserveBucketInMemory(
  existing: readonly EntitlementBucket[],
  userId: string | null,
  entitlementType: EntitlementType,
  now: Date = new Date()
): { ok: true; bucketId: string; nextBuckets: EntitlementBucket[] } | { ok: false; error: "insufficient_entitlement" } {
  const nowMs = now.getTime()
  const eligible = existing
    .filter((b) => {
      if ((userId && b.userId !== userId) || b.entitlementType !== entitlementType) {
        return false
      }
      const effMs = Date.parse(b.effectiveAt)
      const expMs = b.expiresAt ? Date.parse(b.expiresAt) : Number.POSITIVE_INFINITY
      const avail = Math.max(0, b.grantedQty - b.reservedQty - b.usedQty - b.revokedQty)
      return avail >= 1 && effMs <= nowMs && expMs > nowMs
    })
    .sort(sortBucketsForDeduction)

  const chosen = eligible[0]
  if (!chosen) {
    return { ok: false, error: "insufficient_entitlement" }
  }

  const nextBuckets = existing.map((b) => {
    if (b.id !== chosen.id) return b
    const reservedQty = b.reservedQty + 1
    return {
      ...b,
      reservedQty,
      availableQty: Math.max(0, b.grantedQty - reservedQty - b.usedQty - b.revokedQty),
    }
  })

  return { ok: true, bucketId: chosen.id, nextBuckets }
}

export function consumeBucketInMemory(
  existing: readonly EntitlementBucket[],
  bucketId: string | null | undefined
): EntitlementBucket[] {
  if (!bucketId) return [...existing]
  return existing.map((b) => {
    if (b.id !== bucketId || b.reservedQty < 1) return b
    const reservedQty = b.reservedQty - 1
    const usedQty = b.usedQty + 1
    return {
      ...b,
      reservedQty,
      usedQty,
      availableQty: Math.max(0, b.grantedQty - reservedQty - usedQty - b.revokedQty),
    }
  })
}

export function releaseBucketInMemory(
  existing: readonly EntitlementBucket[],
  bucketId: string | null | undefined
): EntitlementBucket[] {
  if (!bucketId) return [...existing]
  return existing.map((b) => {
    if (b.id !== bucketId || b.reservedQty < 1) return b
    const reservedQty = b.reservedQty - 1
    return {
      ...b,
      reservedQty,
      availableQty: Math.max(0, b.grantedQty - reservedQty - b.usedQty - b.revokedQty),
    }
  })
}

export function computeExtraRuntimeBlocks(durationSeconds: number): number {
  const extraSec = Math.max(0, Math.floor(durationSeconds) - 60)
  return extraSec <= 0 ? 0 : Math.ceil(extraSec / 30)
}
