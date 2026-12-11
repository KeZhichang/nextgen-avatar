import type { IncomingMessage, ServerResponse } from "node:http"
import Stripe from "stripe"
import { applyPublicCors } from "../_lib/cors.js"
import { readSubscriptionCatalog } from "../_lib/stripe-catalog.js"
import { resolveRuntimeEnv } from "../_lib/env.js"

export async function handleSubscriptionCatalog(req: IncomingMessage, res: ServerResponse, env = process.env) {
  if (applyPublicCors(req, res, env, { allowAnyGet: true })) return
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  if (req.method !== "GET") { res.statusCode = 405; res.end(JSON.stringify({ error: "method_not_allowed" })); return }
  const runtime = resolveRuntimeEnv(env)
  if (!runtime.stripeSecretKey || runtime.stripeSecretKeyError) {
    res.statusCode = 503; res.end(JSON.stringify({ error: "stripe_catalog_unavailable" })); return
  }
  try {
    const stripe = new Stripe(runtime.stripeSecretKey, { timeout: 15000, maxNetworkRetries: 1 })
    const prices = await readSubscriptionCatalog(stripe)
    res.statusCode = 200
    res.end(JSON.stringify({ prices, environment: runtime.appEnv }))
  } catch {
    res.statusCode = 503; res.end(JSON.stringify({ error: "stripe_catalog_unavailable" }))
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleSubscriptionCatalog(req, res)
}
