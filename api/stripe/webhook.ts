import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"
import Stripe from "stripe"

import { resolveRuntimeEnv } from "../_lib/env.js"
import { handleStripeRefundEvent } from "../_lib/stripe-refunds.js"
import { recordPaidAddon } from "../_lib/subscription-addon-events.js"
import { recordPaidQuote } from "../_lib/quote-checkout.js"
import { handleStripeSubscriptionEvent, handleStripeTrialEvent } from "../_lib/stripe-subscription-events.js"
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

export async function handleStripeWebhook(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string | undefined> = process.env
) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "method_not_allowed" })
    return
  }

  const runtimeEnv = resolveRuntimeEnv(env)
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

  if (runtimeEnv.subscriptionsEnabled && event.livemode === runtimeEnv.isProduction &&
      (event.type === "charge.refunded" || event.type === "refund.created" || event.type === "refund.updated" || event.type === "refund.failed")) {
    try {
      const sb = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
      const handled = await handleStripeRefundEvent(event, stripe, sb)
      sendJson(res, 200, { received: true, handled })
    } catch (error) {
      console.error("[api/stripe/webhook] refund handling failed", error instanceof Error ? error.message : "error")
      sendJson(res, 500, { error: "refund_handling_failed" })
    }
    return
  }

  if (runtimeEnv.subscriptionsEnabled && event.livemode === runtimeEnv.isProduction &&
      (event.type === "invoice.paid" || event.type === "customer.subscription.created" ||
       event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted")) {
    try {
      const sb = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
      const handled = await handleStripeSubscriptionEvent(event, stripe, sb)
      sendJson(res, 200, { received: true, handled })
    } catch (error) {
      console.error("[api/stripe/webhook] subscription handling failed", error)
      sendJson(res, 500, { error: "subscription_handling_failed" })
    }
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
    if (session.metadata?.purpose === "nextgen_quote" && session.livemode === runtimeEnv.isProduction &&
        session.payment_status === "paid") {
      const db = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
      const orderId = await recordPaidQuote(session, db)
      sendJson(res, 200, { received: true, orderId })
      return
    }
    if (runtimeEnv.subscriptionsEnabled && session.livemode === runtimeEnv.isProduction && session.metadata?.purpose === "nextgen_project_addon") {
      const sb = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
      await recordPaidAddon(session, sb)
      sendJson(res, 200, { received: true })
      return
    }
    if (runtimeEnv.subscriptionsEnabled && session.livemode === runtimeEnv.isProduction &&
        session.metadata?.nextgen_subscription === "1" && session.metadata.nextgen_checkout_kind === "trial") {
      const sb = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
      await handleStripeTrialEvent(event, stripe, sb)
      sendJson(res, 200, { received: true })
      return
    }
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
      session, clientId, sb, runtimeEnv.appPublicUrl, env, true
    )
    sendJson(res, 200, { received: true, orderId })
  } catch (error) {
    console.error("[api/stripe/webhook] Checkout fulfillment failed", error)
    sendJson(res, 500, { error: "checkout_fulfillment_failed" })
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleStripeWebhook(req, res)
}
