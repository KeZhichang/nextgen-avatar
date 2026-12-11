import type { SupabaseClient } from "@supabase/supabase-js"
import type Stripe from "stripe"

export async function recordPaidAddon(session: Stripe.Checkout.Session, db: SupabaseClient): Promise<boolean> {
  if (session.metadata?.purpose !== "nextgen_project_addon") return false
  const userId = session.metadata.user_id
  const projectId = session.metadata.project_id
  if (!userId || !projectId || session.client_reference_id !== userId || session.mode !== "payment" || session.currency !== "usd") throw new Error("invalid_addon_session")
  if (session.payment_status !== "paid") return true
  const payment = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id
  if (!payment || !session.amount_total || session.amount_total <= 0) throw new Error("addon_payment_missing")
  const result = await db.rpc("record_stripe_project_addon", { p_project_id: projectId, p_user_id: userId, p_session_id: session.id, p_payment_intent: payment, p_amount: session.amount_total })
  if (result.error) throw new Error("addon_record_failed")
  return true
}
