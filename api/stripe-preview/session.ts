import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"
import Stripe from "stripe"

import { verifyCheckoutEligibility } from "../_lib/checkout-eligibility.js"
import { resolveRuntimeEnv, type ResolvedRuntimeEnv } from "../_lib/env.js"
import {
  checkoutBelongsToUser,
  checkoutPaymentExpansion,
  fulfillPackageCheckout,
  isPackageCheckout,
  packageCheckoutPurpose,
} from "../_lib/stripe-fulfillment.js"

const defaultAddons = { script: 25, creativeScript: 50, duration: 15 }
const defaultPlans = [
  { id: "trial", zh: "体验视频（单条）", en: "Trial Video (1 video)", price: 59, count: 1 },
  { id: "presenter-single", zh: "AI 标准版口播 · 单条按次", en: "AI Standard Presenter · Single", price: 75, count: 1 },
  { id: "presenter-4", zh: "AI 标准版口播 · 4 条/月", en: "AI Standard Presenter · 4 Videos/mo", price: 249, count: 4 },
  { id: "presenter-8", zh: "AI 标准版口播 · 8 条/月", en: "AI Standard Presenter · 8 Videos/mo", price: 469, count: 8 },
  { id: "presenter-12", zh: "AI 标准版口播 · 12 条/月", en: "AI Standard Presenter · 12 Videos/mo", price: 669, count: 12 },
  { id: "presenter-4-yearly", zh: "AI 标准版口播 · 年付 48 条（4条/月）", en: "AI Standard Presenter · Yearly 48 (4/mo)", price: 2739, count: 48 },
  { id: "presenter-8-yearly", zh: "AI 标准版口播 · 年付 96 条（8条/月）", en: "AI Standard Presenter · Yearly 96 (8/mo)", price: 5159, count: 96 },
  { id: "presenter-12-yearly", zh: "AI 标准版口播 · 年付 144 条（12条/月）", en: "AI Standard Presenter · Yearly 144 (12/mo)", price: 7359, count: 144 },
  { id: "cinematic-single", zh: "AI 电影版口播 · 单条按次", en: "AI Cinematic Presenter · Single", price: 89, count: 1 },
  { id: "cinematic-4", zh: "AI 电影版口播 · 4 条/月", en: "AI Cinematic Presenter · 4 Videos/mo", price: 299, count: 4 },
  { id: "cinematic-8", zh: "AI 电影版口播 · 8 条/月", en: "AI Cinematic Presenter · 8 Videos/mo", price: 569, count: 8 },
  { id: "cinematic-12", zh: "AI 电影版口播 · 12 条/月", en: "AI Cinematic Presenter · 12 Videos/mo", price: 819, count: 12 },
  { id: "cinematic-4-yearly", zh: "AI 电影版口播 · 年付 48 条（4条/月）", en: "AI Cinematic Presenter · Yearly 48 (4/mo)", price: 3289, count: 48 },
  { id: "cinematic-8-yearly", zh: "AI 电影版口播 · 年付 96 条（8条/月）", en: "AI Cinematic Presenter · Yearly 96 (8/mo)", price: 6259, count: 96 },
  { id: "cinematic-12-yearly", zh: "AI 电影版口播 · 年付 144 条（12条/月）", en: "AI Cinematic Presenter · Yearly 144 (12/mo)", price: 9009, count: 144 },
  { id: "mix-6-2", zh: "个人品牌混合套餐（6 标准 + 2 电影）", en: "Personal Brand Hybrid Plan (6 Standard + 2 Cinematic)", price: 499, count: 8 },
  { id: "quote", zh: "定制报价单", en: "Custom quote", price: 1250, count: 10 },
]

type CheckoutExtras = {
  script: boolean
  creativeScript?: boolean
  duration: boolean
}
type StripePreviewReceipt = {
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

type Req = IncomingMessage & {
  body?: unknown
  query?: Record<string, string | string[] | undefined>
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  res.end(JSON.stringify(body))
}

async function readBody(req: Req): Promise<unknown> {
  if (req.body !== undefined) {
    return typeof req.body === "string" ? JSON.parse(req.body) : req.body
  }
  let raw = ""
  for await (const chunk of req) {
    raw += chunk.toString()
    if (raw.length > 8192) throw new Error("Request too large")
  }
  return raw ? (JSON.parse(raw) as unknown) : {}
}

function extrasFrom(input: unknown): CheckoutExtras | undefined {
  if (!input || typeof input !== "object") return
  const record = input as Record<string, unknown>
  if (
    typeof record.script !== "boolean" ||
    typeof record.duration !== "boolean"
  )
    return
  return {
    script: record.script,
    creativeScript: record.creativeScript === true,
    duration: record.duration,
  }
}

function resolveOrigin(req: IncomingMessage) {
  const protoHeader = req.headers["x-forwarded-proto"]
  const proto = Array.isArray(protoHeader)
    ? protoHeader[0]
    : (protoHeader ?? "https")
  const host = req.headers["x-forwarded-host"] ?? req.headers.host
  const cleanHost = Array.isArray(host) ? host[0] : host
  return cleanHost ? `${proto}://${cleanHost}` : "https://nextgenavatar.com"
}

export default function handler(req: Req, res: ServerResponse) {
  return handleCheckoutSession(req, res, resolveRuntimeEnv(process.env), process.env)
}

export async function handleCheckoutSession(
  req: Req,
  res: ServerResponse,
  runtimeEnv: ResolvedRuntimeEnv,
  env: Record<string, string | undefined>,
  origin = resolveOrigin(req)
) {
  // Legacy package and addon checkout accepts client-provided amounts. It must
  // never remain available as a bypass when Stripe catalog subscriptions run.
  if ((runtimeEnv.isProduction || runtimeEnv.subscriptionsEnabled) && req.method === "POST") {
    sendJson(res, 410, { error: "legacy_checkout_disabled" })
    return
  }
  if (req.method !== "POST" && req.method !== "GET") {
    sendJson(res, 405, { error: "method_not_allowed" })
    return
  }
  if (runtimeEnv.stripeSecretKeyError) {
    sendJson(res, 503, { error: runtimeEnv.stripeSecretKeyError })
    return
  }
  const secret = runtimeEnv.stripeSecretKey
  const isLiveKey = /^(?:sk|rk)_live_/.test(secret)
  const isTestKey = /^(?:sk|rk|rkcs)_test_/.test(secret)
  if (!secret || (!isLiveKey && !isTestKey)) {
    sendJson(res, 503, { error: "stripe_unavailable" })
    return
  }

  const stripe = new Stripe(secret, { timeout: 15000, maxNetworkRetries: 1 })
  const { supabaseUrl, supabaseAnonKey, supabaseServiceRoleKey } = runtimeEnv
  if (runtimeEnv.dataMode === "mock" || !supabaseUrl || !supabaseAnonKey) {
    sendJson(res, 503, { error: "checkout_unavailable" })
    return
  }

  const authToken = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1]
  if (!authToken) {
    sendJson(res, 401, { error: "checkout_sign_in_required" })
    return
  }

  try {
    const userDb = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${authToken}` } },
    })
    const { data: auth, error: authError } = await userDb.auth.getUser(authToken)
    if (authError || !auth.user || !auth.user.email) {
      sendJson(res, 401, { error: "checkout_sign_in_required" })
      return
    }
    const { id: clientId, email: customerEmail } = auth.user
    const billingDb = supabaseServiceRoleKey
      ? createClient(supabaseUrl, supabaseServiceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : userDb

    if (req.method === "POST") {
      const input = (await readBody(req)) as Record<string, unknown>
      const planId = typeof input?.planId === "string" ? input.planId.trim() : ""
      const extras = extrasFrom(input?.extras) ?? {
        script: false,
        duration: false,
      }
      const locale = input?.locale === "zh" ? "zh" : "en"
      const zh = locale === "zh"

      // V6 Step 7 paid add-on checkout (extra runtime / scriptwriting only, no base plan)
      if (planId === "project-addons") {
        const v6ProjectId =
          typeof input?.v6ProjectId === "string" &&
          /^[A-Za-z0-9_-]{4,80}$/.test(input.v6ProjectId.trim())
            ? input.v6ProjectId.trim()
            : ""
        const addonItems = Array.isArray(input?.addons)
          ? (input.addons as unknown[])
              .filter(
                (item): item is { name: string; price: number } =>
                  Boolean(item) &&
                  typeof item === "object" &&
                  typeof (item as Record<string, unknown>).name === "string" &&
                  typeof (item as Record<string, unknown>).price === "number" &&
                  (item as Record<string, number>).price > 0
              )
              .slice(0, 10)
          : []
        if (!v6ProjectId || addonItems.length === 0) {
          sendJson(res, 400, { error: "invalid_addon_selection" })
          return
        }
        const addonSession = await stripe.checkout.sessions.create({
          mode: "payment",
          locale,
          success_url: `${origin}/${locale}/create?draft=${encodeURIComponent(v6ProjectId)}&step=7&addon_paid={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/${locale}/create?draft=${encodeURIComponent(v6ProjectId)}&step=7`,
          ...(customerEmail ? { customer_email: customerEmail } : {}),
          line_items: addonItems.map(({ name, price }) => ({
            quantity: 1,
            price_data: {
              currency: "usd",
              product_data: { name: name.slice(0, 80) },
              unit_amount: Math.round(price * 100),
            },
          })),
          metadata: {
            purpose: "nextgen_avatar_project_addons",
            planId: "project-addons",
            v6ProjectId,
            locale,
            clientId,
          },
        })

        sendJson(res, 200, {
          id: addonSession.id,
          url: addonSession.url,
          livemode: addonSession.livemode,
        })
        return
      }

      // All paid orders and grants must be fulfilled with server credentials.
      if (!supabaseServiceRoleKey) {
        sendJson(res, 503, { error: "checkout_unavailable" })
        return
      }
      const { error: entitlementSchemaError } = await billingDb
        .from("entitlement_buckets")
        .select("id", { head: true })
        .limit(1)
      if (entitlementSchemaError) {
        console.error("[api/stripe-preview/session] Entitlements unavailable", entitlementSchemaError.code)
        sendJson(res, 503, { error: "checkout_unavailable" })
        return
      }
      const eligibility = await verifyCheckoutEligibility({
        planId,
        locale,
        authorizationHeader: req.headers.authorization,
        clientId,
        env: {
          supabaseUrl: runtimeEnv.supabaseUrl,
          supabaseAnonKey: runtimeEnv.supabaseAnonKey,
          supabaseServiceRoleKey: runtimeEnv.supabaseServiceRoleKey,
        },
      })
      if (!eligibility.ok) {
        sendJson(res, eligibility.status ?? 403, {
          error: eligibility.error ?? "checkout_blocked",
        })
        return
      }

      const presetPlan = defaultPlans.find((item) => item.id === planId)
      const customName =
        typeof input?.planName === "string" && input.planName.trim()
          ? input.planName.trim().slice(0, 80)
          : undefined
      const customPrice =
        typeof input?.planPrice === "number" &&
          Number.isFinite(input.planPrice) &&
          input.planPrice > 0
          ? input.planPrice
          : undefined

      const basePlanName =
        eligibility.authoritativeName ??
        customName ??
        (presetPlan
          ? zh
            ? presetPlan.zh
            : presetPlan.en
          : "Production Package")
      const resolvedPlanName = eligibility.appliedRenewal
        ? zh
          ? `${basePlanName}（老客续费价）`
          : `${basePlanName} (Renewal Rate)`
        : basePlanName
      const resolvedPlanPrice =
        planId === "quote"
          ? (customPrice ?? presetPlan?.price)
          : (eligibility.authoritativePrice ?? customPrice ?? presetPlan?.price)

      if (!planId || !resolvedPlanPrice || resolvedPlanPrice <= 0) {
        sendJson(res, 400, { error: "invalid_selection" })
        return
      }

      const lineItems: { name: string; price: number }[] = [
        { name: resolvedPlanName, price: resolvedPlanPrice },
      ]

      const customAddons = Array.isArray(input?.addons)
        ? (input.addons as unknown[])
          .filter(
            (item): item is { name: string; price: number } =>
              Boolean(item) &&
              typeof item === "object" &&
              typeof (item as Record<string, unknown>).name === "string" &&
              typeof (item as Record<string, unknown>).price === "number" &&
              (item as Record<string, number>).price > 0
          )
          .slice(0, 10)
        : null

      if (customAddons) {
        for (const addon of customAddons) {
          lineItems.push({
            name: addon.name.slice(0, 80),
            price: addon.price,
          })
        }
      } else {
        if (extras.creativeScript) {
          lineItems.push({
            name: zh ? "深度原创脚本撰写" : "Creative Scriptwriting",
            price: defaultAddons.creativeScript,
          })
        } else if (extras.script) {
          lineItems.push({
            name: zh ? "专业口播脚本撰写" : "Professional Scriptwriting",
            price: defaultAddons.script,
          })
        }
        if (extras.duration) {
          lineItems.push({
            name: zh ? "单条延长时长 (+30 秒)" : "Extra runtime (+30 seconds)",
            price: defaultAddons.duration,
          })
        }
      }

      const expectedCents = lineItems.reduce(
        (sum, item) => sum + Math.round(item.price * 100),
        0
      )
      const returnQuery = new URLSearchParams({ plan: planId })
      if (extras.script) returnQuery.set("script", "1")
      if (extras.creativeScript) returnQuery.set("creative", "1")
      if (extras.duration) returnQuery.set("duration", "1")

      const customQuoteId =
        typeof input?.customQuoteId === "string" && input.customQuoteId.trim()
          ? input.customQuoteId.trim().slice(0, 64)
          : ""
      const draftId =
        typeof input?.draftId === "string" &&
        /^[A-Za-z0-9_-]{12,64}$/.test(input.draftId.trim())
          ? input.draftId.trim()
          : ""
      const projectName =
        typeof input?.projectName === "string" && input.projectName.trim()
          ? input.projectName.trim().slice(0, 100)
          : ""
      const videoCount =
        eligibility.authoritativeCount && planId !== "quote"
          ? String(eligibility.authoritativeCount)
          : typeof input?.videoCount === "number" &&
              Number.isFinite(input.videoCount) &&
              input.videoCount > 0
            ? String(Math.floor(input.videoCount))
            : presetPlan
              ? String(presetPlan.count)
              : ""
      const addonIds = Array.isArray(input?.addonIds)
        ? (input.addonIds as unknown[])
          .filter((v): v is string => typeof v === "string" && Boolean(v.trim()))
          .map((v) => v.trim().slice(0, 32))
          .slice(0, 10)
          .join(",")
        : ""
      if (customQuoteId) returnQuery.set("quote", customQuoteId)
      if (draftId) returnQuery.set("draft", draftId)

      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        ui_mode: "elements",
        excluded_payment_method_types: [
          "affirm",
          "amazon_pay",
          "cashapp",
          "klarna",
        ],
        locale,
        return_url: `${origin}/${locale}/checkout?${returnQuery}&stripe_session={CHECKOUT_SESSION_ID}`,
        customer_email: customerEmail,
        line_items: lineItems.map(({ name, price }) => ({
          quantity: 1,
          price_data: {
            currency: "usd",
            product_data: { name },
            unit_amount: Math.round(price * 100),
          },
        })),
        metadata: {
          purpose: packageCheckoutPurpose,
          checkoutOwnerVerified: "1",
          planId,
          locale,
          script: extras.script ? "1" : "0",
          creative: extras.creativeScript ? "1" : "0",
          duration: extras.duration ? "1" : "0",
          clientId,
          ...(customQuoteId ? { customQuoteId } : {}),
          ...(draftId ? { draftId } : {}),
          ...(projectName ? { projectName } : {}),
          ...(videoCount ? { videoCount } : {}),
          ...(addonIds ? { addonIds } : {}),
        },
      })

      if (
        session.livemode !== isLiveKey ||
        !session.client_secret ||
        session.amount_total !== expectedCents
      ) {
        sendJson(res, 502, { error: "invalid_session" })
        return
      }

      sendJson(res, 200, {
        id: session.id,
        clientSecret: session.client_secret,
        livemode: session.livemode,
      })
      return
    }

    if (req.method === "GET") {
      const urlObj = new URL(req.url ?? "/", origin)
      const id = urlObj.searchParams.get("id")
      const sessionPattern = isLiveKey
        ? /^cs_live_[A-Za-z0-9_]{1,180}$/
        : /^cs_test_[A-Za-z0-9_]{1,180}$/
      if (!id || !sessionPattern.test(id)) {
        sendJson(res, 400, { error: "invalid_session" })
        return
      }
      const session = await stripe.checkout.sessions.retrieve(id, {
        expand: checkoutPaymentExpansion,
      })
      const metadata = session.metadata
      const planId = metadata?.planId ?? ""
      const extras: CheckoutExtras = {
        script: metadata?.script === "1",
        creativeScript: metadata?.creative === "1",
        duration: metadata?.duration === "1",
      }
      if (
        session.livemode !== isLiveKey ||
        !isPackageCheckout(session) ||
        !checkoutBelongsToUser(session, auth.user)
      ) {
        sendJson(res, 404, { error: "invalid_session" })
        return
      }
      const intent =
        typeof session.payment_intent === "object"
          ? session.payment_intent
          : null
      const latestCharge =
        intent &&
          typeof intent.latest_charge === "object" &&
          intent.latest_charge !== null
          ? intent.latest_charge
          : null
      const payment =
        intent && typeof intent.payment_method === "object"
          ? intent.payment_method
          : null
      const method =
        payment?.type === "us_bank_account"
          ? "ach"
          : payment?.card?.wallet?.type === "apple_pay"
            ? "apple"
            : "card"
      const status =
        session.payment_status === "paid"
          ? "paid"
          : session.status === "expired"
            ? "expired"
            : intent?.status === "processing"
              ? "processing"
              : session.status === "complete"
                ? "failed"
                : "open"

      let orderId: string | undefined
      if (status === "paid") {
        try {
          if (!supabaseServiceRoleKey) {
            throw new Error("checkout_unavailable")
          }
          orderId = await fulfillPackageCheckout(
            session,
            clientId,
            billingDb,
            runtimeEnv.appPublicUrl,
            env,
            Boolean(supabaseServiceRoleKey)
          )
        } catch (error) {
          console.error("[api/stripe-preview/session] Checkout fulfillment failed", error)
          sendJson(res, 503, { error: "checkout_fulfillment_failed" })
          return
        }
      }

      const receipt: StripePreviewReceipt = {
        id,
        planId,
        extras,
        total: (session.amount_total ?? 0) / 100,
        method,
        status,
        orderId,
        receiptUrl: latestCharge?.receipt_url ?? undefined,
        livemode: session.livemode,
      }
      sendJson(res, 200, receipt)
      return
    }

    sendJson(res, 405, { error: "method_not_allowed" })
  } catch {
    sendJson(res, 502, { error: "stripe_request_failed" })
  }
}
