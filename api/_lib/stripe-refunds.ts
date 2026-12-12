import type { SupabaseClient } from "@supabase/supabase-js"
import type Stripe from "stripe"
import { recordPaidAddon } from "./subscription-addon-events.js"
import { recordPaidQuote } from "./quote-checkout.js"

/** Reconcile succeeded refunds only. Never initiate a refund from a webhook. */
export async function handleStripeRefundEvent(event: Stripe.Event, stripe: Stripe, db: SupabaseClient): Promise<boolean> {
  let chargeId: string | undefined
  if (event.type === "charge.refunded") chargeId = event.data.object.id
  else if (event.type === "refund.updated" || event.type === "refund.failed" || event.type === "refund.created") {
    const refund = await stripe.refunds.retrieve(event.data.object.id)
    chargeId = typeof refund.charge === "string" ? refund.charge : refund.charge?.id
  } else return false
  if (!chargeId) return false
  const charge = await stripe.charges.retrieve(chargeId)
  const payment = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id
  if (!payment || charge.currency !== "usd" || charge.amount <= 0) return false
  let refunded = 0
  for await (const refund of stripe.refunds.list({ charge: chargeId, limit: 100 })) if (refund.status === "succeeded") refunded += refund.amount
  if (refunded > charge.amount) throw new Error("invalid_refund_total")

  let kind: "trial" | "addon" | "invoice" | "quote" | undefined
  let objectId: string | undefined
  let userId: string | undefined
  for await (const session of stripe.checkout.sessions.list({ payment_intent: payment, limit: 100 })) {
    if (session.metadata?.purpose === "nextgen_quote") {
      await recordPaidQuote(session, db)
      kind = "quote"; objectId = session.id; userId = session.metadata.user_id
      break
    }
    if (session.metadata?.purpose === "nextgen_project_addon") {
      if (!session.metadata.user_id || session.client_reference_id !== session.metadata.user_id) throw new Error("invalid_refund_owner")
      await recordPaidAddon(session, db)
      kind = "addon"; objectId = session.id; userId = session.metadata.user_id
      break
    }
    if (session.metadata?.nextgen_subscription === "1" && session.metadata.nextgen_checkout_kind === "trial") {
      if (!session.metadata.nextgen_user_id || session.client_reference_id !== session.metadata.nextgen_user_id) throw new Error("invalid_refund_owner")
      kind = "trial"; objectId = session.id; userId = session.metadata.nextgen_user_id
      break
    }
  }
  if (!kind) {
    for await (const invoicePayment of stripe.invoicePayments.list({ payment: { type: "payment_intent", payment_intent: payment }, limit: 100 })) {
      const invoiceId = typeof invoicePayment.invoice === "string" ? invoicePayment.invoice : invoicePayment.invoice.id
      const invoice = await stripe.invoices.retrieve(invoiceId)
      const parent = invoice.parent?.subscription_details?.subscription
      const subscriptionId = typeof parent === "string" ? parent : parent?.id
      if (!subscriptionId) continue
      const subscription = await stripe.subscriptions.retrieve(subscriptionId)
      if (subscription.metadata.nextgen_subscription !== "1") continue
      if (!subscription.metadata.nextgen_user_id) throw new Error("invalid_refund_owner")
      kind = "invoice"; objectId = invoice.id; userId = subscription.metadata.nextgen_user_id
      break
    }
  }
  if (!kind || !objectId || !userId) return false
  const result = await db.rpc("record_stripe_refund", { p_charge: chargeId, p_kind: kind, p_object: objectId, p_user: userId, p_amount: charge.amount, p_refunded: refunded })
  if (result.error) throw new Error("refund_reconciliation_failed")
  return true
}
