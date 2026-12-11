import { createHash } from "node:crypto"
import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"
import Stripe from "stripe"
import { resolveRuntimeEnv } from "./env.js"
import { readSubscriptionCatalog } from "./stripe-catalog.js"

export async function handleSubscriptionPortal(req: IncomingMessage, res: ServerResponse, runtimeEnv: Record<string, string | undefined> = process.env) {
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  const send = (status: number, body: object) => { res.statusCode = status; res.end(JSON.stringify(body)) }
  if (req.method !== "POST") return send(405, { error: "method_not_allowed" })
  const env = resolveRuntimeEnv(runtimeEnv)
  if (!env.subscriptionsEnabled || !env.stripeSecretKey || !env.supabaseUrl || !env.supabaseAnonKey || !env.supabaseServiceRoleKey) return send(503, { error: "unavailable" })
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1]
  if (!token) return send(401, { error: "sign_in_required" })
  try {
    const userDb = createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const auth = await userDb.auth.getUser(token)
    if (auth.error || !auth.data.user) return send(401, { error: "sign_in_required" })
    const db = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: customer, error } = await db.from("stripe_billing_customers").select("stripe_customer_id").eq("user_id", auth.data.user.id).maybeSingle()
    if (error) throw error
    if (!customer) return send(404, { error: "billing_customer_not_found" })
    const stripe = new Stripe(env.stripeSecretKey, { timeout: 15000, maxNetworkRetries: 1 })
    const subs = await stripe.subscriptions.list({ customer: customer.stripe_customer_id, status: "all", limit: 100 })
    const active = subs.data.filter((sub) => ["active", "trialing", "past_due", "unpaid", "incomplete", "paused"].includes(sub.status))
    if (subs.has_more || active.length > 1 || active.some((sub) => sub.metadata.nextgen_user_id !== auth.data.user?.id || sub.metadata.nextgen_subscription !== "1" || sub.items.data.length !== 1)) throw new Error("unsupported_billing_customer")
    const catalog = await readSubscriptionCatalog(stripe)
    const current = active[0] && catalog.find((entry) => entry.priceId === active[0].items.data[0].price.id)
    const group = current && current.billingMonths > 0 ? catalog.filter((entry) => entry.style === current.style && entry.billingMonths === current.billingMonths).sort((a, b) => a.videosPerMonth - b.videosPerMonth) : []
    const safeGroup = group.length > 1 && group.every((item, index) => !index || (item.videosPerMonth > group[index - 1].videosPerMonth && item.amountCents > group[index - 1].amountCents))
    const products = safeGroup ? await Promise.all(group.map(async (item) => {
      const price = await stripe.prices.retrieve(item.priceId)
      return { product: typeof price.product === "string" ? price.product : price.product.id, prices: [item.priceId], adjustable_quantity: { enabled: false } }
    })) : []
    const origin = new URL(env.appPublicUrl)
    if (origin.protocol !== "https:" && !(env.isLocal && origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname))) throw new Error("invalid_billing_origin")
    const configParams: Stripe.BillingPortal.ConfigurationCreateParams = {
      business_profile: { headline: "Manage your NextGenAvatar subscription" },
      features: {
        invoice_history: { enabled: true }, payment_method_update: { enabled: true },
        subscription_cancel: { enabled: true, mode: "at_period_end", proration_behavior: "none" },
        subscription_update: products.length ? {
          enabled: true, default_allowed_updates: ["price"], products,
          proration_behavior: "always_invoice", billing_cycle_anchor: "unchanged",
          schedule_at_period_end: { conditions: [{ type: "decreasing_item_amount" }] },
        } : { enabled: false },
      },
      metadata: { nextgen_portal: "1" },
    }
    const digest = createHash("sha256").update(JSON.stringify(configParams)).digest("hex")
    let configuration: Stripe.BillingPortal.Configuration | undefined
    for await (const candidate of stripe.billingPortal.configurations.list({ active: true, limit: 100 })) {
      if (candidate.metadata?.nextgen_portal === "1" && candidate.metadata?.nextgen_configuration_hash === digest) {
        configuration = await stripe.billingPortal.configurations.retrieve(candidate.id, { expand: ["features.subscription_update.products"] })
        break
      }
    }
    if (!configuration) {
      configuration = await stripe.billingPortal.configurations.create({
        ...configParams, metadata: { ...configParams.metadata, nextgen_configuration_hash: digest },
      }, { idempotencyKey: `nextgen-portal-${digest}` })
    }
    // Configurations can be edited in Stripe after creation. Fail closed if
    // their actual options no longer match the permitted style and term.
    const checked = await stripe.billingPortal.configurations.retrieve(configuration.id, { expand: ["features.subscription_update.products"] })
    const cancel = checked.features.subscription_cancel
    const update = checked.features.subscription_update
    const normalized = (items: { product: string; prices: string[] }[]) => items.map((p) => `${p.product}:${[...p.prices].sort().join(",")}`).sort().join("|")
    const actualProducts = update.products ?? []
    const validUpdate = products.length === 0 ? !update.enabled : update.enabled && update.billing_cycle_anchor === "unchanged" &&
      update.proration_behavior === "always_invoice" && update.default_allowed_updates.length === 1 && update.default_allowed_updates[0] === "price" &&
      update.schedule_at_period_end.conditions.length === 1 && update.schedule_at_period_end.conditions[0].type === "decreasing_item_amount" &&
      actualProducts.every((p) => !p.adjustable_quantity.enabled) && normalized(actualProducts) === normalized(products)
    if (!checked.active || !cancel.enabled || cancel.mode !== "at_period_end" || cancel.proration_behavior !== "none" || !validUpdate) throw new Error("unsafe_portal_configuration")
    const session = await stripe.billingPortal.sessions.create({ customer: customer.stripe_customer_id, configuration: configuration.id, return_url: `${origin.origin}/en/workspace?tab=billing` })
    if (!session.url) throw new Error("portal_url_missing")
    return send(200, { url: session.url })
  } catch (err) {
    console.error("[subscription-portal]", err instanceof Error ? err.message : "error")
    return send(503, { error: "unavailable" })
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleSubscriptionPortal(req, res)
}
