import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"
import Stripe from "stripe"
import { readSubscriptionCatalog, readTrialPrice } from "../_lib/stripe-catalog.js"
import { marketingPricing } from "../_lib/marketing-pricing.js"

import { applyPublicCors } from "../_lib/cors.js"
import { resolveRuntimeEnv } from "../_lib/env.js"

type CatalogPlanRow = {
  id: string
  name_zh: string
  name_en: string
  video_count: number
  price_cents: number
  renewal_price_cents: number | null
  is_published: boolean
  sort_order: number
}

type CatalogAddonRow = {
  id: string
  name_zh: string
  name_en: string
  price_cents: number
  is_active: boolean
  sort_order: number
}

const FALLBACK_PLANS: CatalogPlanRow[] = [
  { id: "presenter-single", name_zh: "AI 标准版口播 · 单条按次", name_en: "AI Standard Presenter · Single", video_count: 1, price_cents: 7500, renewal_price_cents: null, is_published: true, sort_order: 20 },
  { id: "presenter-4", name_zh: "AI 标准版口播 · 4 条/月", name_en: "AI Standard Presenter · 4 Videos/mo", video_count: 4, price_cents: 24900, renewal_price_cents: null, is_published: true, sort_order: 21 },
  { id: "presenter-8", name_zh: "AI 标准版口播 · 8 条/月", name_en: "AI Standard Presenter · 8 Videos/mo", video_count: 8, price_cents: 46900, renewal_price_cents: null, is_published: true, sort_order: 22 },
  { id: "presenter-12", name_zh: "AI 标准版口播 · 12 条/月", name_en: "AI Standard Presenter · 12 Videos/mo", video_count: 12, price_cents: 66900, renewal_price_cents: null, is_published: true, sort_order: 23 },
  { id: "presenter-4-yearly", name_zh: "AI 标准版口播 · 年付 48 条（4条/月）", name_en: "AI Standard Presenter · Yearly 48 (4/mo)", video_count: 48, price_cents: 273900, renewal_price_cents: null, is_published: true, sort_order: 24 },
  { id: "presenter-8-yearly", name_zh: "AI 标准版口播 · 年付 96 条（8条/月）", name_en: "AI Standard Presenter · Yearly 96 (8/mo)", video_count: 96, price_cents: 515900, renewal_price_cents: null, is_published: true, sort_order: 25 },
  { id: "presenter-12-yearly", name_zh: "AI 标准版口播 · 年付 144 条（12条/月）", name_en: "AI Standard Presenter · Yearly 144 (12/mo)", video_count: 144, price_cents: 735900, renewal_price_cents: null, is_published: true, sort_order: 26 },
  { id: "cinematic-single", name_zh: "AI 电影版口播 · 单条按次", name_en: "AI Cinematic Presenter · Single", video_count: 1, price_cents: 8900, renewal_price_cents: null, is_published: true, sort_order: 30 },
  { id: "cinematic-4", name_zh: "AI 电影版口播 · 4 条/月", name_en: "AI Cinematic Presenter · 4 Videos/mo", video_count: 4, price_cents: 29900, renewal_price_cents: null, is_published: true, sort_order: 31 },
  { id: "cinematic-8", name_zh: "AI 电影版口播 · 8 条/月", name_en: "AI Cinematic Presenter · 8 Videos/mo", video_count: 8, price_cents: 56900, renewal_price_cents: null, is_published: true, sort_order: 32 },
  { id: "cinematic-12", name_zh: "AI 电影版口播 · 12 条/月", name_en: "AI Cinematic Presenter · 12 Videos/mo", video_count: 12, price_cents: 81900, renewal_price_cents: null, is_published: true, sort_order: 33 },
  { id: "cinematic-4-yearly", name_zh: "AI 电影版口播 · 年付 48 条（4条/月）", name_en: "AI Cinematic Presenter · Yearly 48 (4/mo)", video_count: 48, price_cents: 328900, renewal_price_cents: null, is_published: true, sort_order: 34 },
  { id: "cinematic-8-yearly", name_zh: "AI 电影版口播 · 年付 96 条（8条/月）", name_en: "AI Cinematic Presenter · Yearly 96 (8/mo)", video_count: 96, price_cents: 625900, renewal_price_cents: null, is_published: true, sort_order: 35 },
  { id: "cinematic-12-yearly", name_zh: "AI 电影版口播 · 年付 144 条（12条/月）", name_en: "AI Cinematic Presenter · Yearly 144 (12/mo)", video_count: 144, price_cents: 900900, renewal_price_cents: null, is_published: true, sort_order: 36 },
  { id: "mix-6-2", name_zh: "个人品牌混合套餐（6 标准 + 2 电影）", name_en: "Personal Brand Hybrid Plan (6 Standard + 2 Cinematic)", video_count: 8, price_cents: 49900, renewal_price_cents: null, is_published: true, sort_order: 40 },
]

const FALLBACK_ADDONS: CatalogAddonRow[] = [
  { id: "script", name_zh: "专业口播脚本撰写", name_en: "Professional Scriptwriting", price_cents: 2500, is_active: true, sort_order: 10 },
  { id: "creative-script", name_zh: "深度原创脚本撰写", name_en: "Creative Scriptwriting", price_cents: 5000, is_active: true, sort_order: 15 },
  { id: "duration", name_zh: "单条延长时长 (+30 秒)", name_en: "Extra runtime (+30 seconds)", price_cents: 1500, is_active: true, sort_order: 20 },
]

function centsToDollars(cents: number | null | undefined, fallback: number): number {
  if (typeof cents !== "number" || !Number.isFinite(cents) || cents <= 0) {
    return fallback
  }
  return Math.round(cents) / 100
}

function sendJson(res: ServerResponse, status: number, body: unknown, cacheControl: string) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", cacheControl)
  res.end(JSON.stringify(body))
}

function buildStudioPricingPayload(plans: CatalogPlanRow[], addons: CatalogAddonRow[]) {
  const byId = new Map(plans.map((p) => [p.id, p]))
  const addonById = new Map(addons.map((a) => [a.id, a]))

  const trial = byId.get("trial")
  const payAsYouGoPresenter = centsToDollars(byId.get("presenter-single")?.price_cents, 75)
  const payAsYouGoCinematic = centsToDollars(byId.get("cinematic-single")?.price_cents, 89)
  const hybridPrice = centsToDollars(byId.get("mix-6-2")?.price_cents, 499)
  const professionalSingle = centsToDollars(addonById.get("script")?.price_cents, 25)
  const creativeSingle = centsToDollars(addonById.get("creative-script")?.price_cents, 50)
  const extraTime = centsToDollars(addonById.get("duration")?.price_cents, 15)

  const readMonthly = (
    prefix: "presenter" | "cinematic",
    defaults: { videos: 4 | 8 | 12; monthly: number }[]
  ) =>
    defaults.map((item) => {
      const row = byId.get(`${prefix}-${item.videos}`)
      // v3 uses flat monthly price (no setup fee); if DB still has legacy v2 renewal_price_cents, prefer it
      const monthly =
        row?.renewal_price_cents && row.renewal_price_cents > 0
          ? centsToDollars(row.renewal_price_cents, item.monthly)
          : centsToDollars(row?.price_cents, item.monthly)
      return { videos: item.videos, renewal: monthly }
    })

  const presenterTiers = readMonthly("presenter", [
    { videos: 4, monthly: 249 },
    { videos: 8, monthly: 469 },
    { videos: 12, monthly: 669 },
  ])
  const cinematicTiers = readMonthly("cinematic", [
    { videos: 4, monthly: 299 },
    { videos: 8, monthly: 569 },
    { videos: 12, monthly: 819 },
  ])

  return {
    trial: trial ? trial.price_cents / 100 : null,
    payAsYouGo: {
      presenter: payAsYouGoPresenter,
      cinematic: payAsYouGoCinematic,
    },
    annual: { serviceMonths: 12, billedMonths: 11 },
    hybrid: {
      standard: 6,
      cinematic: 2,
      price: hybridPrice,
      scriptFees: { professional: 100, creative: 200 },
    },
    scripts: {
      optimization: 0,
      single: {
        professional: professionalSingle,
        creative: creativeSingle,
      },
      monthly: {
        4: { professional: 80, creative: 160 },
        8: { professional: 150, creative: 300 },
        12: { professional: 200, creative: 400 },
      },
    },
    baseMinutes: 1,
    extraSeconds: 30,
    extraTime,
    plans: {
      presenter: presenterTiers,
      cinematic: cinematicTiers,
    },
  }
}

export async function handleCatalogPricingRequest(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string | undefined> = process.env
) {
  if (applyPublicCors(req, res, env, { allowAnyGet: true })) return

  if (req.method !== "GET") {
    sendJson(res, 405, { error: "method_not_allowed" }, "no-store")
    return
  }

  const runtimeEnv = resolveRuntimeEnv(env)
  if (runtimeEnv.isProduction || runtimeEnv.subscriptionsEnabled) {
    try {
      if (!runtimeEnv.stripeSecretKey) throw new Error("stripe_not_configured")
      const stripe = new Stripe(runtimeEnv.stripeSecretKey, { timeout: 5000, maxNetworkRetries: 0 })
      const catalog = marketingPricing(await readSubscriptionCatalog(stripe))
      sendJson(res, 200, {
        source: "stripe", appEnv: runtimeEnv.appEnv, updatedAt: new Date().toISOString(), ...catalog,
      }, "public, max-age=30, s-maxage=60, stale-while-revalidate=120")
    } catch {
      sendJson(res, 503, { error: "stripe_catalog_unavailable" }, "no-store")
    }
    return
  }
  let plans: CatalogPlanRow[] = FALLBACK_PLANS
  let addons: CatalogAddonRow[] = FALLBACK_ADDONS
  let source: "supabase" | "fallback" = "fallback"

  if (runtimeEnv.supabaseUrl && runtimeEnv.supabaseAnonKey) {
    try {
      const sb = createClient(
        runtimeEnv.supabaseUrl,
        runtimeEnv.supabaseAnonKey,
        { auth: { persistSession: false, autoRefreshToken: false } }
      )
      const [plansRes, addonsRes] = await Promise.all([
        sb
          .from("plans")
          .select("id, name_zh, name_en, video_count, price_cents, renewal_price_cents, is_published, sort_order")
          .eq("is_published", true)
          .order("sort_order", { ascending: true }),
        sb
          .from("addons")
          .select("id, name_zh, name_en, price_cents, is_active, sort_order")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
      ])
      if (!plansRes.error && Array.isArray(plansRes.data) && plansRes.data.length > 0) {
        plans = plansRes.data as CatalogPlanRow[]
        source = "supabase"
      }
      if (!addonsRes.error && Array.isArray(addonsRes.data) && addonsRes.data.length > 0) {
        addons = addonsRes.data as CatalogAddonRow[]
      }
    } catch (err) {
      console.warn("[api/catalog/pricing] Supabase fetch failed, using fallback:", err)
    }
  }

  // Never publish an old Supabase trial price from a legacy preview environment.
  plans = plans.filter(plan => plan.id !== "trial")
  if (runtimeEnv.stripeSecretKey && !runtimeEnv.stripeSecretKeyError) {
    const stripe = new Stripe(runtimeEnv.stripeSecretKey, { timeout: 5000, maxNetworkRetries: 0 })
    const trial = await readTrialPrice(stripe).catch(() => null)
    if (trial !== null) plans.unshift({
      id: "trial", name_zh: "体验视频（单条）", name_en: "Trial Video (1 video)", video_count: 1,
      price_cents: Math.round(trial * 100), renewal_price_cents: null, is_published: true, sort_order: 10,
    })
  }
  const pricing = buildStudioPricingPayload(plans, addons)
  sendJson(
    res,
    200,
    {
      source,
      appEnv: runtimeEnv.appEnv,
      updatedAt: new Date().toISOString(),
      pricing,
      plans: plans.map((p) => ({
        id: p.id,
        zh: p.name_zh,
        en: p.name_en,
        count: p.video_count,
        price: centsToDollars(p.price_cents, 0),
        renewal:
          p.renewal_price_cents != null
            ? centsToDollars(p.renewal_price_cents, 0)
            : null,
      })),
      addons: addons.map((a) => ({
        id: a.id,
        zh: a.name_zh,
        en: a.name_en,
        price: centsToDollars(a.price_cents, 0),
      })),
    },
    "public, max-age=30, s-maxage=60, stale-while-revalidate=300"
  )
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    await handleCatalogPricingRequest(req, res, process.env)
  } catch (err) {
    console.error("[api/catalog/pricing] unhandled error:", err)
    sendJson(res, 500, { error: "pricing_unavailable" }, "no-store")
  }
}
