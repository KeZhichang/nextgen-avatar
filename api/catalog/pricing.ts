import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"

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
  { id: "trial", name_zh: "体验视频（单条）", name_en: "Trial Video (1 video)", video_count: 1, price_cents: 3900, renewal_price_cents: null, is_published: true, sort_order: 10 },
  { id: "presenter-single", name_zh: "AI 标准版口播 · 单条按次", name_en: "AI Standard Presenter · Single", video_count: 1, price_cents: 6900, renewal_price_cents: null, is_published: true, sort_order: 20 },
  { id: "presenter-4", name_zh: "AI 标准版口播 · 4 条套餐", name_en: "AI Standard Presenter · 4 Videos", video_count: 4, price_cents: 34900, renewal_price_cents: 24900, is_published: true, sort_order: 21 },
  { id: "presenter-8", name_zh: "AI 标准版口播 · 8 条套餐", name_en: "AI Standard Presenter · 8 Videos", video_count: 8, price_cents: 56900, renewal_price_cents: 46900, is_published: true, sort_order: 22 },
  { id: "presenter-12", name_zh: "AI 标准版口播 · 12 条套餐", name_en: "AI Standard Presenter · 12 Videos", video_count: 12, price_cents: 76900, renewal_price_cents: 66900, is_published: true, sort_order: 23 },
  { id: "cinematic-single", name_zh: "AI 电影版口播 · 单条按次", name_en: "AI Cinematic Presenter · Single", video_count: 1, price_cents: 7900, renewal_price_cents: null, is_published: true, sort_order: 30 },
  { id: "cinematic-4", name_zh: "AI 电影版口播 · 4 条套餐", name_en: "AI Cinematic Presenter · 4 Videos", video_count: 4, price_cents: 39900, renewal_price_cents: 29900, is_published: true, sort_order: 31 },
  { id: "cinematic-8", name_zh: "AI 电影版口播 · 8 条套餐", name_en: "AI Cinematic Presenter · 8 Videos", video_count: 8, price_cents: 66900, renewal_price_cents: 56900, is_published: true, sort_order: 32 },
  { id: "cinematic-12", name_zh: "AI 电影版口播 · 12 条套餐", name_en: "AI Cinematic Presenter · 12 Videos", video_count: 12, price_cents: 91900, renewal_price_cents: 81900, is_published: true, sort_order: 33 },
  { id: "mix-6-2", name_zh: "个人品牌混合套餐（6 标准 + 2 电影）", name_en: "Personal Brand Hybrid Plan (6 Standard + 2 Cinematic)", video_count: 8, price_cents: 49900, renewal_price_cents: null, is_published: true, sort_order: 40 },
]

const FALLBACK_ADDONS: CatalogAddonRow[] = [
  { id: "script", name_zh: "定制口播脚本撰写", name_en: "Professional scriptwriting", price_cents: 2500, is_active: true, sort_order: 10 },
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

  const trial = centsToDollars(byId.get("trial")?.price_cents, 39)
  const payAsYouGoPresenter = centsToDollars(byId.get("presenter-single")?.price_cents, 69)
  const payAsYouGoCinematic = centsToDollars(byId.get("cinematic-single")?.price_cents, 79)
  const hybridPrice = centsToDollars(byId.get("mix-6-2")?.price_cents, 499)
  const scriptWriting = centsToDollars(addonById.get("script")?.price_cents, 25)
  const extraTime = centsToDollars(addonById.get("duration")?.price_cents, 15)

  const readMonthly = (prefix: "presenter" | "cinematic", defaults: { videos: 4 | 8 | 12; firstMonth: number; renewal: number }[]) =>
    defaults.map((item) => {
      const row = byId.get(`${prefix}-${item.videos}`)
      const firstMonth = centsToDollars(row?.price_cents, item.firstMonth)
      const renewal = centsToDollars(row?.renewal_price_cents, item.renewal)
      return { videos: item.videos, firstMonth, renewal }
    })

  const presenterTiers = readMonthly("presenter", [
    { videos: 4, firstMonth: 349, renewal: 249 },
    { videos: 8, firstMonth: 569, renewal: 469 },
    { videos: 12, firstMonth: 769, renewal: 669 },
  ])
  const cinematicTiers = readMonthly("cinematic", [
    { videos: 4, firstMonth: 399, renewal: 299 },
    { videos: 8, firstMonth: 669, renewal: 569 },
    { videos: 12, firstMonth: 919, renewal: 819 },
  ])

  const inferredSetupFee = Math.max(
    0,
    Math.round((presenterTiers[0].firstMonth - presenterTiers[0].renewal) * 100) / 100
  )

  return {
    trial,
    payAsYouGo: {
      presenter: payAsYouGoPresenter,
      cinematic: payAsYouGoCinematic,
    },
    setupFee: inferredSetupFee > 0 ? inferredSetupFee : 100,
    hybrid: {
      standard: 6,
      cinematic: 2,
      price: hybridPrice,
      scriptFee: 100,
    },
    scripts: {
      optimization: 0,
      writing: scriptWriting,
      creativeFrom: 50,
      monthly: { 4: 80, 8: 150, 12: 200 },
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
