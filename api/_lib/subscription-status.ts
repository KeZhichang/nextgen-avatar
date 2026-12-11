import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"
import Stripe from "stripe"
import { resolveRuntimeEnv } from "./env.js"

export async function handleSubscriptionStatus(req: IncomingMessage, res: ServerResponse, runtimeEnv: Record<string, string | undefined> = process.env) {
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  const send = (status: number, value: object) => { res.statusCode = status; res.end(JSON.stringify(value)) }
  if (req.method !== "GET") return send(405, { error: "method_not_allowed" })
  const env = resolveRuntimeEnv(runtimeEnv)
  if (!env.subscriptionsEnabled || !env.stripeSecretKey || !env.supabaseUrl || !env.supabaseAnonKey || !env.supabaseServiceRoleKey) return send(503, { error: "unavailable" })
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1]
  const id = new URL(req.url ?? "", "https://localhost").searchParams.get("session") ?? ""
  if (!token) return send(401, { error: "sign_in_required" })
  if (!/^cs_(?:test|live)_[A-Za-z0-9]+$/.test(id)) return send(400, { error: "invalid_session" })
  try {
    const userClient = createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const auth = await userClient.auth.getUser(token)
    if (auth.error || !auth.data.user) return send(401, { error: "sign_in_required" })
    const stripe = new Stripe(env.stripeSecretKey)
    const session = await stripe.checkout.sessions.retrieve(id)
    if (session.livemode !== env.isProduction || session.client_reference_id !== auth.data.user.id || session.metadata?.nextgen_subscription !== "1") return send(404, { error: "not_found" })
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
