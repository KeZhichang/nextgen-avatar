import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import Stripe from "stripe"
import { publicAppBase } from "./app-url.js"
import { handleQuoteCheckout } from "./quote-checkout.js"
import { resolveRuntimeEnv, type ResolvedRuntimeEnv } from "./env.js"
import { readSubscriptionCatalog } from "./stripe-catalog.js"
import { handleStripeSubscriptionEvent } from "./stripe-subscription-events.js"
import { checkoutCopy, confirmedConsents, CHECKOUT_TERMS_VERSION, type CheckoutConsents } from "./subscription-disclosures.js"

type Req = IncomingMessage & { body?: unknown }

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  res.end(JSON.stringify(body))
}

async function readBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body !== undefined) {
    const value = typeof req.body === "string" ? JSON.parse(req.body) : req.body
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
  }
  let body = ""
  for await (const chunk of req) {
    body += chunk.toString()
    if (body.length > 8192) throw new Error("body_too_large")
  }
  const value = body ? JSON.parse(body) : {}
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

async function getOrCreateCustomer(stripe: Stripe, db: SupabaseClient, user: { id: string; email: string }) {
  const lookup = () => db.from("stripe_billing_customers").select("stripe_customer_id").eq("user_id", user.id).maybeSingle()
  const existing = await lookup()
  if (existing.error) throw new Error("billing_customer_read_failed")
  if (existing.data?.stripe_customer_id) return String(existing.data.stripe_customer_id)
  const customer = await stripe.customers.create({
    email: user.email,
    metadata: { nextgen_customer: "1", nextgen_user_id: user.id },
  }, { idempotencyKey: `nextgen-customer:${user.id}` })
  const saved = await db.from("stripe_billing_customers").upsert({ user_id: user.id, stripe_customer_id: customer.id }, {
    onConflict: "user_id", ignoreDuplicates: true,
  })
  if (saved.error) throw new Error("billing_customer_save_failed")
  const reread = await lookup()
  if (reread.error || reread.data?.stripe_customer_id !== customer.id) throw new Error("billing_customer_conflict")
  return customer.id
}

async function releaseStalePendingAttempts(stripe: Stripe, db: SupabaseClient, userId: string) {
  const { data: pendingRows, error } = await db
    .from("stripe_checkout_attempts")
    .select("kind,token,stripe_checkout_session_id,updated_at")
    .eq("user_id", userId)
    .eq("status", "pending")
  if (error) throw new Error("billing_attempt_read_failed")
  if (!Array.isArray(pendingRows) || pendingRows.length === 0) return

  for (const row of pendingRows) {
    const existingSessionId = typeof row.stripe_checkout_session_id === "string" ? row.stripe_checkout_session_id : ""
    if (existingSessionId) {
      const existing = await stripe.checkout.sessions.retrieve(existingSessionId).catch(() => null)
      if (existing && (existing.status === "complete" || existing.payment_status === "paid")) {
        await db.from("stripe_checkout_attempts")
          .update({ status: "completed", updated_at: new Date().toISOString() })
          .eq("user_id", userId)
          .eq("kind", row.kind)
          .eq("token", row.token)
          .eq("status", "pending")
        continue
      }
      if (existing && existing.status === "open") {
        await stripe.checkout.sessions.expire(existing.id).catch(() => undefined)
      }
      await db.from("stripe_checkout_attempts")
        .update({ status: "released", updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .eq("kind", row.kind)
        .eq("token", row.token)
        .eq("status", "pending")
    } else {
      const updatedMs = typeof row.updated_at === "string" ? Date.parse(row.updated_at) : 0
      if (!updatedMs || Date.now() - updatedMs > 60_000) {
        await db.from("stripe_checkout_attempts")
          .update({ status: "released", updated_at: new Date().toISOString() })
          .eq("user_id", userId)
          .eq("kind", row.kind)
          .eq("token", row.token)
          .eq("status", "pending")
      }
    }
  }
}

function buildAcceptancePayload(
  locale: "zh" | "en",
  consents: CheckoutConsents | null,
  userAgent: string | undefined,
  lookupKey: string,
  price: { amountCents: number; billingMonths: number; videosPerMonth: number; style: "presenter" | "cinematic" }
) {
  if (!consents) throw new Error("missing_checkout_consents")
  return {
    locale, ...consents,
    ...checkoutCopy(locale, price.billingMonths, price.amountCents),
    userAgent: userAgent?.slice(0, 1024) || null,
    document: "NextGenAvatar Customer Agreement, Schedule 3",
    lookupKey, amountCents: price.amountCents, billingMonths: price.billingMonths,
    videosPerMonth: price.videosPerMonth, style: price.style,
  }
}

async function resolveActiveUpgradeTarget(
  stripe: Stripe,
  db: SupabaseClient,
  userId: string,
  lookupKey: string,
  expectedPriceId: string,
  expectedAmountCents: number
) {
  const catalog = await readSubscriptionCatalog(stripe)
  const targetPrice = catalog.find((item) => item.key === lookupKey)
  if (!targetPrice || targetPrice.billingMonths === 0) throw new Error("price_unavailable")
  if (targetPrice.priceId !== expectedPriceId || targetPrice.amountCents !== expectedAmountCents) {
    throw new Error("price_changed")
  }
  const { data: customer, error } = await db
    .from("stripe_billing_customers")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle()
  if (error || !customer?.stripe_customer_id) throw new Error("upgrade_not_eligible")
  const customerId = String(customer.stripe_customer_id)
  const subs = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 })
  const activeSub = subs.data.find((sub) =>
    ["active", "trialing", "past_due", "unpaid", "incomplete", "paused"].includes(sub.status) &&
    sub.metadata.nextgen_subscription === "1" &&
    sub.metadata.nextgen_user_id === userId &&
    sub.items.data.length === 1
  )
  if (!activeSub) throw new Error("upgrade_not_eligible")
  const subItem = activeSub.items.data[0]
  const currentPlan = catalog.find((entry) => entry.priceId === subItem.price.id && entry.billingMonths > 0)
  if (!currentPlan ||
      currentPlan.style !== targetPrice.style ||
      currentPlan.billingMonths !== targetPrice.billingMonths ||
      targetPrice.videosPerMonth <= currentPlan.videosPerMonth) {
    throw new Error("upgrade_not_eligible")
  }
  return { customerId, sub: activeSub, subItem, currentPlan, targetPrice }
}

export async function handleSubscriptionCheckout(
  req: Req, res: ServerResponse, runtime: ResolvedRuntimeEnv
) {
  if (req.method !== "POST") { send(res, 405, { error: "method_not_allowed" }); return }
  // This endpoint is intentionally inert until Checkout, webhooks, and database
  // migrations have been verified together in Stripe test mode.
  if (!runtime.subscriptionsEnabled || !runtime.stripeSecretKey || runtime.stripeSecretKeyError ||
      !runtime.supabaseUrl || !runtime.supabaseAnonKey || !runtime.supabaseServiceRoleKey || !runtime.stripeWebhookSecret) {
    send(res, 503, { error: "subscription_checkout_unavailable" }); return
  }
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1]
  if (!token) { send(res, 401, { error: "checkout_sign_in_required" }); return }

  let input: Record<string, unknown>
  try { input = await readBody(req) } catch { send(res, 400, { error: "invalid_request" }); return }
  if ("quoteId" in input) {
    await handleQuoteCheckout(input, token, req.headers, runtime, (status, body) => send(res, status, body))
    return
  }
  const uiMode = input.uiMode === "elements" ? "elements" : "hosted"
  const rawAction = uiMode === "elements" && typeof input.action === "string" ? input.action : "prepare"
  const action = (["prepare", "accept", "upgrade_preview", "upgrade_confirm"] as const).includes(rawAction as "prepare")
    ? (rawAction as "prepare" | "accept" | "upgrade_preview" | "upgrade_confirm")
    : "prepare"
  const lookupKey = typeof input.lookupKey === "string" ? input.lookupKey : ""
  const expectedPriceId = typeof input.priceId === "string" ? input.priceId : ""
  const expectedAmountCents = typeof input.amountCents === "number" ? input.amountCents : null
  const expectedSessionId = typeof input.sessionId === "string" ? input.sessionId : ""
  const paymentMethodId = typeof input.paymentMethodId === "string" ? input.paymentMethodId : ""
  const locale = input.locale === "zh" ? "zh" : "en"
  const trial = lookupKey === "nextgen_trial_once"

  const requiresConsents = uiMode === "hosted" || action === "accept" || action === "upgrade_confirm"
  const consents = confirmedConsents(input.consents, trial)
  const isUpgradeAction = action === "upgrade_preview" || action === "upgrade_confirm"
  if (!/^nextgen_(?:trial_once|(?:presenter|cinematic)_\d+_(?:monthly|quarterly|yearly))$/.test(lookupKey) ||
      !/^price_[A-Za-z0-9]+$/.test(expectedPriceId) || !Number.isSafeInteger(expectedAmountCents) ||
      (isUpgradeAction && trial) ||
      (requiresConsents && !consents) ||
      (action === "accept" && !/^cs_(?:test|live)_[A-Za-z0-9]+$/.test(expectedSessionId)) ||
      (action === "upgrade_confirm" && !/^pm_[A-Za-z0-9]+$/.test(paymentMethodId))) {
    send(res, 400, { error: "invalid_selection_or_consents" }); return
  }

  const userDb = createClient(runtime.supabaseUrl, runtime.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const authenticated = await userDb.auth.getUser(token)
  const user = authenticated.data.user
  if (authenticated.error || !user?.email) { send(res, 401, { error: "checkout_sign_in_required" }); return }

  const db = createClient(runtime.supabaseUrl, runtime.supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const stripe = new Stripe(runtime.stripeSecretKey, { timeout: 15000, maxNetworkRetries: 1 })
  const kind = trial ? "trial" : "subscription"

  if (action === "upgrade_preview") {
    try {
      const ctx = await resolveActiveUpgradeTarget(stripe, db, user.id, lookupKey, expectedPriceId, expectedAmountCents as number)
      const preview = await stripe.invoices.createPreview({
        customer: ctx.customerId,
        subscription: ctx.sub.id,
        subscription_details: {
          items: [{ id: ctx.subItem.id, price: ctx.targetPrice.priceId }],
          proration_behavior: "always_invoice",
        },
      })
      const setupIntent = await stripe.setupIntents.create({
        customer: ctx.customerId,
        allowed_payment_method_types: ["card"],
        usage: "off_session",
        metadata: {
          nextgen_upgrade: "1",
          nextgen_user_id: user.id,
          nextgen_subscription_id: ctx.sub.id,
          nextgen_target_price_id: ctx.targetPrice.priceId,
        },
      })
      if (!setupIntent.client_secret) throw new Error("setup_intent_failed")
      const extraCredits = (ctx.targetPrice.videosPerMonth - ctx.currentPlan.videosPerMonth) * ctx.targetPrice.billingMonths
      send(res, 200, {
        amountDueCents: Math.max(0, preview.amount_due),
        extraCredits,
        setupClientSecret: setupIntent.client_secret,
        currentPriceId: ctx.currentPlan.priceId,
        targetPriceId: ctx.targetPrice.priceId,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : "upgrade_preview_failed"
      console.error("[subscription-checkout:upgrade_preview]", message)
      const conflictErrors = new Set(["price_changed", "upgrade_not_eligible"])
      send(res, message === "price_unavailable" ? 400 : conflictErrors.has(message) ? 409 : 503, {
        error: message === "price_unavailable" || conflictErrors.has(message) ? message : "checkout_unavailable",
      })
    }
    return
  }

  if (action === "upgrade_confirm") {
    try {
      const ctx = await resolveActiveUpgradeTarget(stripe, db, user.id, lookupKey, expectedPriceId, expectedAmountCents as number)
      // Persist consent before Stripe can charge the upgrade. Attach its invoice once known.
      const acceptanceId = `upgrade:${crypto.randomUUID()}`
      const disclosures = {
        ...buildAcceptancePayload(locale, consents, req.headers["user-agent"], lookupKey, ctx.targetPrice),
        upgradeFromPriceId: ctx.currentPlan.priceId,
        upgradeFromLookupKey: ctx.currentPlan.key,
        stripeSubscriptionId: ctx.sub.id,
      }
      const acceptance = await db.from("stripe_checkout_acceptances").insert({
        stripe_checkout_session_id: acceptanceId,
        user_id: user.id,
        price_id: ctx.targetPrice.priceId,
        terms_version: CHECKOUT_TERMS_VERSION,
        ip_address: process.env.VERCEL ? (String(req.headers["x-vercel-forwarded-for"] || "").split(",")[0].trim() || null) : null,
        disclosures,
      })
      if (acceptance.error) throw new Error("checkout_acceptance_save_failed")
      const updated = await stripe.subscriptions.update(ctx.sub.id, {
        items: [{ id: ctx.subItem.id, price: ctx.targetPrice.priceId }],
        proration_behavior: "always_invoice",
        payment_behavior: "error_if_incomplete",
        default_payment_method: paymentMethodId,
        expand: ["latest_invoice"],
      })
      const latestInvoice = updated.latest_invoice
      const invoiceId = typeof latestInvoice === "string" ? latestInvoice : latestInvoice?.id
      if (!invoiceId) throw new Error("upgrade_invoice_missing")
      const linked = await db.from("stripe_checkout_acceptances").update({
        stripe_checkout_session_id: `upgrade:${invoiceId}`,
        disclosures: { ...disclosures, stripeInvoiceId: invoiceId },
      }).eq("stripe_checkout_session_id", acceptanceId)
      if (linked.error) console.error("[subscription-checkout:upgrade_confirm] invoice link failed:", linked.error.message)
      await handleStripeSubscriptionEvent(
        { id: `evt_upgrade_${invoiceId}`, type: "invoice.paid", data: { object: { id: invoiceId } } } as unknown as Stripe.Event,
        stripe,
        db
      )
      const grantedQty = (ctx.targetPrice.videosPerMonth - ctx.currentPlan.videosPerMonth) * ctx.targetPrice.billingMonths
      send(res, 200, { ok: true, invoiceId, grantedQty })
    } catch (error) {
      const stripeType = typeof error === "object" && error !== null && "type" in error ? String((error as { type?: unknown }).type) : ""
      if (stripeType === "StripeCardError") {
        send(res, 402, { error: "payment_failed", message: error instanceof Error ? error.message : "Payment failed" })
        return
      }
      const message = error instanceof Error ? error.message : "upgrade_confirm_failed"
      console.error("[subscription-checkout:upgrade_confirm]", message)
      const conflictErrors = new Set(["price_changed", "upgrade_not_eligible"])
      send(res, message === "price_unavailable" ? 400 : conflictErrors.has(message) ? 409 : 503, {
        error: message === "price_unavailable" || conflictErrors.has(message) ? message : "checkout_unavailable",
      })
    }
    return
  }

  if (action === "accept") {
    try {
      const attempt = await db.from("stripe_checkout_attempts")
        .select("stripe_checkout_session_id")
        .eq("user_id", user.id)
        .eq("kind", kind)
        .eq("stripe_checkout_session_id", expectedSessionId)
        .eq("status", "pending")
        .maybeSingle()
      if (attempt.error || !attempt.data) {
        send(res, 409, { error: "checkout_session_expired" }); return
      }
      const catalog = await readSubscriptionCatalog(stripe)
      const price = catalog.find((item) => item.key === lookupKey)
      if (!price || (trial ? price.billingMonths !== 0 : price.billingMonths === 0)) {
        send(res, 400, { error: "price_unavailable" }); return
      }
      if (price.priceId !== expectedPriceId || price.amountCents !== expectedAmountCents) {
        send(res, 409, { error: "price_changed" }); return
      }
      const record = await db.from("stripe_checkout_acceptances").upsert({
        stripe_checkout_session_id: expectedSessionId,
        accepted_at: new Date().toISOString(),
        user_id: user.id,
        price_id: price.priceId,
        terms_version: CHECKOUT_TERMS_VERSION,
        ip_address: process.env.VERCEL ? (String(req.headers["x-vercel-forwarded-for"] || "").split(",")[0].trim() || null) : null,
        disclosures: buildAcceptancePayload(locale, consents, req.headers["user-agent"], lookupKey, price),
      }, { onConflict: "stripe_checkout_session_id" })
      if (record.error) throw new Error("checkout_acceptance_save_failed")
      send(res, 200, { ok: true })
    } catch (error) {
      const message = error instanceof Error ? error.message : "checkout_failed"
      console.error("[subscription-checkout:accept]", message)
      send(res, 503, { error: "checkout_unavailable" })
    }
    return
  }

  let reservation: string | null = null
  let sessionId: string | null = null
  try {
    const catalog = await readSubscriptionCatalog(stripe)
    const price = catalog.find((item) => item.key === lookupKey)
    if (!price || (trial ? price.billingMonths !== 0 : price.billingMonths === 0)) {
      send(res, 400, { error: "price_unavailable" }); return
    }
    if (price.priceId !== expectedPriceId || price.amountCents !== expectedAmountCents) {
      send(res, 409, { error: "price_changed" }); return
    }
    await releaseStalePendingAttempts(stripe, db, user.id)
    const reserved = await db.rpc("reserve_stripe_checkout", { p_user_id: user.id, p_kind: kind })
    if (reserved.error || typeof reserved.data !== "string") {
      const message = reserved.error?.message ?? "checkout_unavailable"
      const known = ["trial_ineligible", "existing_subscription", "checkout_in_progress"].find((value) => message.includes(value))
      send(res, known ? 409 : 503, { error: known ?? "checkout_unavailable" }); return
    }
    reservation = reserved.data
    const customerId = await getOrCreateCustomer(stripe, db, { id: user.id, email: user.email })
    if (!trial) {
      for await (const sub of stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 })) {
        if (["active", "trialing", "past_due", "unpaid", "incomplete", "paused"].includes(sub.status)) {
          throw new Error("existing_subscription")
        }
      }
    }
    const appBase = publicAppBase(runtime.appPublicUrl, runtime.isLocal)
    const metadata = { nextgen_subscription: "1", nextgen_user_id: user.id, nextgen_checkout_kind: kind, nextgen_reservation: reservation }
    const session = await stripe.checkout.sessions.create({
      mode: trial ? "payment" : "subscription",
      ...(uiMode === "elements" ? { ui_mode: "elements" as const } : {}),
      customer: customerId,
      client_reference_id: user.id,
      locale,
      allowed_payment_method_types: ["card"],
      line_items: [{ price: price.priceId, quantity: 1 }],
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60 + 10,
      ...(uiMode === "elements"
        ? { return_url: `${appBase}/${locale}/checkout?subscription_session={CHECKOUT_SESSION_ID}` }
        : {
            success_url: `${appBase}/${locale}/checkout?subscription_session={CHECKOUT_SESSION_ID}`,
            cancel_url: `${appBase}/${locale}/checkout?subscription_cancelled=1`,
          }),
      metadata,
      ...(!trial ? { subscription_data: { metadata } } : {}),
    }, { idempotencyKey: `nextgen-checkout:${reservation}` })
    sessionId = session.id
    if (session.livemode !== runtime.isProduction || session.currency !== "usd" || session.amount_total !== price.amountCents ||
        (uiMode === "elements" ? !session.client_secret : !session.url)) {
      throw new Error("invalid_stripe_checkout")
    }
    const attempt = await db.from("stripe_checkout_attempts").update({
      stripe_checkout_session_id: session.id,
      expires_at: new Date((session.expires_at + 60) * 1000).toISOString(),
    })
      .eq("user_id", user.id).eq("kind", kind).eq("token", reservation).eq("status", "pending").select("user_id").maybeSingle()
    if (attempt.error || !attempt.data) throw new Error("checkout_reservation_lost")

    if (uiMode === "elements") {
      send(res, 200, { id: session.id, clientSecret: session.client_secret })
      return
    }

    const record = await db.from("stripe_checkout_acceptances").insert({
      stripe_checkout_session_id: session.id, user_id: user.id, price_id: price.priceId,
      terms_version: CHECKOUT_TERMS_VERSION,
      ip_address: process.env.VERCEL ? (String(req.headers["x-vercel-forwarded-for"] || "").split(",")[0].trim() || null) : null,
      disclosures: buildAcceptancePayload(locale, consents, req.headers["user-agent"], lookupKey, price),
    })
    if (record.error) throw new Error("checkout_acceptance_save_failed")
    send(res, 200, { url: session.url })
  } catch (error) {
    if (sessionId) await stripe.checkout.sessions.expire(sessionId).catch(() => undefined)
    if (reservation) await db.from("stripe_checkout_attempts").update({ status: "released" })
      .eq("user_id", user.id).eq("kind", kind).eq("token", reservation).eq("status", "pending")
    const message = error instanceof Error ? error.message : "checkout_failed"
    console.error("[subscription-checkout]", message)
    const conflictErrors = new Set(["existing_subscription", "trial_ineligible", "checkout_in_progress", "checkout_already_paid"])
    send(res, conflictErrors.has(message) ? 409 : 503, { error: conflictErrors.has(message) ? message : "checkout_unavailable" })
  }
}

export default function handler(req: Req, res: ServerResponse) {
  return handleSubscriptionCheckout(req, res, resolveRuntimeEnv(process.env))
}
