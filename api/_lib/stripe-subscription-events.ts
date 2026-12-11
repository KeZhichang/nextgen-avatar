import type { SupabaseClient } from "@supabase/supabase-js"
import type Stripe from "stripe"
import { subscriptionGrantForInvoice, type InvoicePlanLine } from "./subscription-grants.js"

const iso = (seconds: number | null | undefined) => seconds == null ? null : new Date(seconds * 1000).toISOString()

function invoicePrice(price: Stripe.Price): { style: "presenter" | "cinematic"; videosPerMonth: number; billingMonths: 1 | 3 | 12 } | null {
  if (price.metadata.nextgen_catalog !== "1") return null
  const style = price.metadata.style
  const videos = Number(price.metadata.videos_per_month)
  const months = Number(price.metadata.billing_months)
  if ((style !== "presenter" && style !== "cinematic") || !Number.isSafeInteger(videos) || videos < 1 || videos > 1000 ||
      (months !== 1 && months !== 3 && months !== 12) || price.metadata.nextgen_product_key !== `${style}-${videos}` ||
      price.type !== "recurring" || price.currency !== "usd" || price.recurring?.interval !== "month" || price.recurring.interval_count !== months) {
    throw new Error("invalid_subscription_price_metadata")
  }
  return { style, videosPerMonth: videos, billingMonths: months }
}

async function syncSubscription(stripe: Stripe, db: SupabaseClient, subscriptionId: string) {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId)
  if (subscription.metadata.nextgen_subscription !== "1") return null
  const userId = subscription.metadata.nextgen_user_id
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id
  if (!userId || !customerId) throw new Error("missing_subscription_owner")
  const item = subscription.items.data[0]
  if (!item || subscription.items.data.length !== 1) throw new Error("invalid_subscription_items")
  const periodEnd = item.current_period_end
  const cutoff = subscription.status === "canceled"
    ? subscription.ended_at ?? subscription.cancel_at ?? periodEnd
    : subscription.cancel_at ?? (subscription.cancel_at_period_end ? periodEnd : null)
  const { error } = await db.rpc("sync_stripe_subscription", {
    p_subscription_id: subscription.id, p_user_id: userId, p_customer_id: customerId,
    p_status: subscription.status, p_period_end: iso(periodEnd), p_cancel_at: iso(cutoff),
  })
  if (error) throw new Error("subscription_sync_failed")
  return { subscription, userId }
}

export async function handleStripeTrialEvent(event: Stripe.Event, stripe: Stripe, db: SupabaseClient): Promise<boolean> {
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return false
  const session = await stripe.checkout.sessions.retrieve(event.data.object.id)
  if (session.metadata?.nextgen_subscription !== "1" || session.metadata.nextgen_checkout_kind !== "trial") return false
  if (session.mode !== "payment" || session.currency !== "usd" || !session.metadata.nextgen_user_id ||
      session.client_reference_id !== session.metadata.nextgen_user_id) throw new Error("invalid_trial_checkout")
  if (session.payment_status !== "paid") return true
  const userId = session.metadata.nextgen_user_id
  const accepted = await db.from("stripe_checkout_acceptances")
    .select("price_id,disclosures").eq("stripe_checkout_session_id", session.id).eq("user_id", userId).maybeSingle()
  if (accepted.error || !accepted.data) throw new Error("trial_acceptance_missing")
  const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 2 })
  const line = lineItems.data[0]
  if (lineItems.has_more || lineItems.data.length !== 1 || line.quantity !== 1 ||
      line.price?.id !== accepted.data.price_id || session.amount_total !== accepted.data.disclosures?.amountCents ||
      !session.amount_total || session.amount_total <= 0) throw new Error("trial_payment_mismatch")
  const result = await db.rpc("record_stripe_paid_trial", {
    p_user_id: userId, p_session_id: session.id, p_amount_cents: session.amount_total,
  })
  if (result.error) throw new Error("trial_grant_failed")
  return true
}

export async function handleStripeSubscriptionEvent(
  event: Stripe.Event, stripe: Stripe, db: SupabaseClient
): Promise<boolean> {
  if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted" || event.type === "customer.subscription.created") {
    const synced = await syncSubscription(stripe, db, event.data.object.id)
    return Boolean(synced)
  }
  if (event.type !== "invoice.paid") return false
  // Webhook endpoints can use an older API version. Retrieve the invoice with
  // the SDK version so its paid status and line-item schema are consistent.
  const invoice = await stripe.invoices.retrieve(event.data.object.id)
  const parent = invoice.parent?.subscription_details?.subscription
  const subscriptionId = typeof parent === "string" ? parent : parent?.id
  if (!subscriptionId) return false
  const synced = await syncSubscription(stripe, db, subscriptionId)
  if (!synced) return false
  if (invoice.status !== "paid" || invoice.currency !== "usd") throw new Error("invalid_paid_invoice")

  const lines: InvoicePlanLine[] = []
  for await (const line of stripe.invoices.listLineItems(invoice.id, { limit: 100 })) {
    const priceRef = line.pricing?.price_details?.price
    const priceId = typeof priceRef === "string" ? priceRef : priceRef?.id
    if (!priceId) continue
    const price = await stripe.prices.retrieve(priceId)
    const plan = invoicePrice(price)
    if (!plan) continue
    if (line.quantity !== 1) throw new Error("unsupported_subscription_quantity")
    lines.push({
      priceId, ...plan, amount: line.amount,
      proration: line.parent?.subscription_item_details?.proration ?? false,
      periodStart: line.period.start, periodEnd: line.period.end,
    })
  }
  const grant = subscriptionGrantForInvoice(invoice.billing_reason, lines)
  if (!grant) return true
  const { error } = await db.rpc("record_stripe_paid_invoice", {
    p_invoice_id: invoice.id, p_subscription_id: subscriptionId, p_user_id: synced.userId,
    p_price_id: grant.priceId, p_type: grant.style, p_quantity: grant.quantity,
    p_period_start: iso(grant.periodStart), p_period_end: iso(grant.periodEnd),
  })
  if (error) throw new Error("subscription_grant_failed")
  return true
}
