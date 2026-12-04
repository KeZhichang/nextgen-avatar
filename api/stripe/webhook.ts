import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"
import Stripe from "stripe"

import { resolveRuntimeEnv } from "../_lib/env.js"
import {
  checkoutPaymentExpansion,
  fulfillPackageCheckout,
  isPackageCheckout,
} from "../_lib/stripe-fulfillment.js"

export const config = {
  api: {
    bodyParser: false,
  },
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.end(JSON.stringify(body))
}

async function readRawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buf.length
    if (size > 1024 * 1024) throw new Error("Payload too large")
    chunks.push(buf)
  }
  return Buffer.concat(chunks)
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "method_not_allowed" })
    return
  }

  const runtimeEnv = resolveRuntimeEnv(process.env)
  if (runtimeEnv.stripeSecretKeyError) {
    sendJson(res, 503, { error: runtimeEnv.stripeSecretKeyError })
    return
  }
  const stripeSecret = runtimeEnv.stripeSecretKey
  const webhookSecret = runtimeEnv.stripeWebhookSecret
  const supabaseUrl = runtimeEnv.supabaseUrl
  const serviceRoleKey = runtimeEnv.supabaseServiceRoleKey

  if (!stripeSecret || !webhookSecret || runtimeEnv.dataMode === "mock" || !supabaseUrl || !serviceRoleKey) {
    sendJson(res, 503, { error: "webhook_not_configured" })
    return
  }

  const signature = req.headers["stripe-signature"]
  if (typeof signature !== "string" || !signature) {
    sendJson(res, 400, { error: "missing_signature" })
    return
  }

  const stripe = new Stripe(stripeSecret, {
    timeout: 15000,
    maxNetworkRetries: 1,
  })

  let event: Stripe.Event
  try {
    const raw = await readRawBody(req)
    event = stripe.webhooks.constructEvent(raw, signature, webhookSecret)
  } catch {
    sendJson(res, 400, { error: "invalid_signature" })
    return
  }

  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded"
  ) {
    sendJson(res, 200, { received: true, ignored: event.type })
    return
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(event.data.object.id, {
      expand: checkoutPaymentExpansion,
    })
    if (
      !isPackageCheckout(session) ||
      session.payment_status !== "paid" ||
      session.livemode !== runtimeEnv.isProduction
    ) {
      sendJson(res, 200, { received: true, ignored: "not_paid_package" })
      return
    }

    const clientId = session.metadata?.clientId
    if (!clientId || session.metadata?.checkoutOwnerVerified !== "1") {
      sendJson(res, 200, { received: true, ignored: "unverified_checkout_owner" })
      return
    }

    const sb = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const orderId = await fulfillPackageCheckout(
      session, clientId, sb, runtimeEnv.appPublicUrl, process.env, true
    )
    sendJson(res, 200, { received: true, orderId })
  } catch (error) {
    console.error("[api/stripe/webhook] Checkout fulfillment failed", error)
    sendJson(res, 500, { error: "checkout_fulfillment_failed" })
  }
}
