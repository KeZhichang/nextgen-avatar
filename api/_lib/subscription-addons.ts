import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"
import Stripe from "stripe"
import { resolveRuntimeEnv } from "./env.js"
import { recordPaidAddon } from "./subscription-addon-events.js"

type Req = IncomingMessage & { body?: unknown }
async function bodyOf(req: Req): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object") return req.body as Record<string, unknown>
  let text = ""
  for await (const chunk of req) { text += chunk.toString(); if (text.length > 4096) throw new Error("body_too_large") }
  const value = req.body && typeof req.body === "string" ? req.body : text
  return JSON.parse(value || "{}") as Record<string, unknown>
}

export async function handleSubscriptionAddons(req: Req, res: ServerResponse, runtimeEnv: Record<string, string | undefined> = process.env) {
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  const send = (status: number, value: object) => { res.statusCode = status; res.end(JSON.stringify(value)) }
  if (req.method !== "GET" && req.method !== "POST") return send(405, { error: "method_not_allowed" })
  const env = resolveRuntimeEnv(runtimeEnv)
  if (!env.subscriptionsEnabled || !env.stripeSecretKey || !env.supabaseUrl || !env.supabaseAnonKey || !env.supabaseServiceRoleKey) return send(503, { error: "unavailable" })
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1]
  if (!token) return send(401, { error: "sign_in_required" })
  let input: Record<string, unknown> = {}
  try { if (req.method === "POST") input = await bodyOf(req) } catch { return send(400, { error: "invalid_request" }) }
  const query = new URL(req.url ?? "", "https://localhost").searchParams
  const projectId = String(input.projectId ?? query.get("project") ?? "")
  const sessionId = query.get("session") ?? ""
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(projectId) || (sessionId && !/^cs_(?:test|live)_[A-Za-z0-9]+$/.test(sessionId))) return send(400, { error: "invalid_request" })
  const userDb = createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const auth = await userDb.auth.getUser(token)
  const user = auth.data.user
  if (auth.error || !user?.email) return send(401, { error: "sign_in_required" })
  const db = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const stripe = new Stripe(env.stripeSecretKey, { timeout: 15000, maxNetworkRetries: 1 })
  let reservation: string | null = null
  let createdSession: string | null = null
  try {
    if (req.method === "GET") {
      if (sessionId) {
        const session = await stripe.checkout.sessions.retrieve(sessionId)
        if (session.livemode !== env.isProduction || session.mode !== "payment" || session.currency !== "usd" ||
          session.client_reference_id !== user.id || session.metadata?.purpose !== "nextgen_project_addon" || session.metadata?.project_id !== projectId) return send(404, { error: "not_found" })
        if (session.payment_status !== "paid") return send(200, { state: session.status === "expired" ? "expired" : "pending" })
        await recordPaidAddon(session, db)
      }
      const { data, error } = await db.rpc("stripe_project_addon_quote", { p_project_id: projectId, p_user_id: user.id, p_reserved_script: false })
      if (error) throw new Error("addon_quote_failed")
      return send(200, { state: "verified", ...data })
    }
    const reserved = await db.rpc("reserve_stripe_project_addon", { p_project_id: projectId, p_user_id: user.id })
    if (reserved.error) {
      const inProgress = reserved.error.message.includes("checkout_in_progress")
      return send(inProgress ? 409 : 503, { error: inProgress ? "checkout_in_progress" : "unavailable" })
    }
    const quote = reserved.data as { token?: string; dueCents?: number }
    if (!quote.token || !quote.dueCents) return send(200, { state: "paid", ...quote })
    reservation = quote.token
    const origin = new URL(env.appPublicUrl)
    if (origin.protocol !== "https:" && !(env.isLocal && origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname))) throw new Error("invalid_origin")
    const locale = input.locale === "zh" ? "zh" : "en"
    const session = await stripe.checkout.sessions.create({
      mode: "payment", locale, client_reference_id: user.id, customer_email: user.email, allowed_payment_method_types: ["card"],
      success_url: `${origin.origin}/${locale}/create?draft=${encodeURIComponent(projectId)}&step=7&addon_paid={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin.origin}/${locale}/create?draft=${encodeURIComponent(projectId)}&step=7`,
      expires_at: Math.floor(Date.now()/1000)+1810,
      metadata: { purpose: "nextgen_project_addon", project_id: projectId, user_id: user.id, token: reservation },
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: quote.dueCents, product_data: { name: "Project add-on balance" } } }],
    }, { idempotencyKey: `nextgen-addon:${reservation}` })
    createdSession = session.id
    if (!session.url || session.livemode !== env.isProduction || session.amount_total !== quote.dueCents) throw new Error("invalid_session")
    const saved = await db.from("stripe_project_addon_attempts").update({ stripe_session_id: session.id, expires_at: new Date((session.expires_at+60)*1000).toISOString() })
      .eq("project_id", projectId).eq("user_id", user.id).eq("token", reservation).eq("status", "pending").select("project_id").maybeSingle()
    if (saved.error || !saved.data) throw new Error("reservation_lost")
    return send(200, { url: session.url })
  } catch (error) {
    if (createdSession) await stripe.checkout.sessions.expire(createdSession).catch(() => undefined)
    if (reservation) await db.from("stripe_project_addon_attempts").update({ status: "released" }).eq("project_id", projectId).eq("user_id", user.id).eq("token", reservation).eq("status", "pending")
    console.error("[subscription-addons]", error instanceof Error ? error.message : "error")
    return send(503, { error: "unavailable" })
  }
}

export default function handler(req: Req, res: ServerResponse) {
  return handleSubscriptionAddons(req, res)
}
