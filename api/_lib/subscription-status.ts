import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"
import Stripe from "stripe"
import { resolveRuntimeEnv } from "./env.js"
import { readSubscriptionCatalog } from "./stripe-catalog.js"

export async function handleSubscriptionStatus(req: IncomingMessage, res: ServerResponse, runtimeEnv: Record<string, string | undefined> = process.env) {
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  const send = (status: number, value: object) => { res.statusCode = status; res.end(JSON.stringify(value)) }
  if (req.method !== "GET") return send(405, { error: "method_not_allowed" })
  const env = resolveRuntimeEnv(runtimeEnv)
  if (!env.subscriptionsEnabled || !env.stripeSecretKey || !env.supabaseUrl || !env.supabaseAnonKey || !env.supabaseServiceRoleKey) return send(503, { error: "unavailable" })
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1]
  const params = new URL(req.url ?? "", "https://localhost").searchParams
  const id = params.get("session") ?? ""
  const wantCurrent = params.get("current") === "1"
  if (!token) return send(401, { error: "sign_in_required" })
  if (!wantCurrent && !/^cs_(?:test|live)_[A-Za-z0-9]+$/.test(id)) return send(400, { error: "invalid_session" })
  try {
    const userClient = createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const auth = await userClient.auth.getUser(token)
    if (auth.error || !auth.data.user) return send(401, { error: "sign_in_required" })
    const stripe = new Stripe(env.stripeSecretKey, { timeout: 15000, maxNetworkRetries: 1 })
    if (wantCurrent) {
      const db = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
      const { data: customer, error } = await db.from("stripe_billing_customers").select("stripe_customer_id").eq("user_id", auth.data.user.id).maybeSingle()
      if (error) throw error
      if (!customer?.stripe_customer_id) return send(200, { activeSubscription: null })
      const subs = await stripe.subscriptions.list({ customer: customer.stripe_customer_id, status: "all", limit: 100 })
      const activeSub = subs.data.find((sub) =>
        ["active", "trialing", "past_due", "unpaid", "incomplete", "paused"].includes(sub.status) &&
        sub.metadata.nextgen_subscription === "1" &&
        sub.metadata.nextgen_user_id === auth.data.user?.id &&
        sub.items.data.length === 1
      )
      if (!activeSub) return send(200, { activeSubscription: null })
      const catalog = await readSubscriptionCatalog(stripe)
      const currentPriceId = activeSub.items.data[0].price.id
      const plan = catalog.find((entry) => entry.priceId === currentPriceId && entry.billingMonths > 0)
      if (!plan) return send(200, { activeSubscription: null })
      const periodEnd = activeSub.items.data[0]?.current_period_end ?? null
      const cancelAt = activeSub.cancel_at ?? (activeSub.cancel_at_period_end ? periodEnd : null)
      return send(200, {
        activeSubscription: {
          subscriptionId: activeSub.id,
          key: plan.key,
          priceId: plan.priceId,
          style: plan.style,
          videosPerMonth: plan.videosPerMonth,
          billingMonths: plan.billingMonths,
          amountCents: plan.amountCents,
          currentPeriodEnd: periodEnd,
          cancelAt,
        },
      })
    }
    const session = await stripe.checkout.sessions.retrieve(id)
    const isQuote = session.metadata?.purpose === "nextgen_quote" && session.mode === "payment"
    if (session.livemode !== env.isProduction || session.client_reference_id !== auth.data.user.id ||
        (!isQuote && session.metadata?.nextgen_subscription !== "1")) return send(404, { error: "not_found" })
    if (session.status === "expired") return send(200, { state: "expired" })
    if (session.payment_status !== "paid") return send(200, { state: "pending" })
    const db = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
    if (session.mode === "payment") {
      const { data, error } = await db.from("orders").select("id").eq("client_id", auth.data.user.id).eq("stripe_checkout_session_id", id).maybeSingle()
      if (error) throw error
      return send(200, { state: data ? "complete" : "pending" })
    }
    const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id
    if (!subId) return send(200, { state: "pending" })
    const { data, error } = await db.from("stripe_paid_invoice_grants").select("stripe_invoice_id").eq("user_id", auth.data.user.id).eq("stripe_subscription_id", subId).limit(1)
    if (error) throw error
    return send(200, { state: data.length ? "complete" : "pending" })
  } catch (error) {
    console.error("[subscription-status]", error instanceof Error ? error.message : "error")
    return send(503, { error: "unavailable" })
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleSubscriptionStatus(req, res)
}
