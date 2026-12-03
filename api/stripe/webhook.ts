import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"
import Stripe from "stripe"

import {
  buildDraftMessageBody,
  readDraftManifestFromR2,
} from "../_lib/draft.js"
import { sendTransactionalEmail } from "../_lib/email.js"
import { resolveOrderEntitlementGrants } from "../_lib/entitlements.js"
import { resolveRuntimeEnv } from "../_lib/env.js"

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

  if (!stripeSecret || !webhookSecret || !supabaseUrl || !serviceRoleKey) {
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

  if (event.type !== "checkout.session.completed") {
    sendJson(res, 200, { received: true, ignored: event.type })
    return
  }

  const sessionObj = event.data.object as Stripe.Checkout.Session
  const session = await stripe.checkout.sessions.retrieve(sessionObj.id, {
    expand: ["payment_intent.payment_method", "payment_intent.latest_charge"],
  })

  const sb = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Idempotency check by stripe_checkout_session_id
  const { data: existingOrder } = await sb
    .from("orders")
    .select("id, client_id, plan_id, addon_ids, video_credits_total")
    .eq("stripe_checkout_session_id", session.id)
    .maybeSingle()

  if (existingOrder?.id) {
    // Even if frontend inserted the order row before the webhook arrived,
    // ensure V6 typed entitlements are granted idempotently.
    try {
      const existingMeta = session.metadata ?? {}
      const grants = resolveOrderEntitlementGrants({
        orderId: existingOrder.id,
        planId: existingMeta.planId || existingOrder.plan_id,
        addonIds: Array.isArray(existingOrder.addon_ids)
          ? existingOrder.addon_ids
          : [],
        videoCount: existingOrder.video_credits_total ?? 1,
      })
      if (grants.length > 0 && existingOrder.client_id) {
        await sb.rpc("grant_order_entitlements", {
          p_user_id: existingOrder.client_id,
          p_order_id: existingOrder.id,
          p_grants: grants,
          p_actor_id: null,
        })
      }
    } catch (entErr) {
      console.warn(
        "[api/stripe/webhook] V6 entitlement backfill skipped:",
        entErr
      )
    }
    sendJson(res, 200, { received: true, orderId: existingOrder.id })
    return
  }

  const meta = session.metadata ?? {}
  const customerEmail = (
    session.customer_details?.email ||
    session.customer_email ||
    ""
  )
    .trim()
    .toLowerCase()

  let clientId = meta.clientId?.trim() || ""
  let preferredLocale: "en" | "zh" = meta.locale === "zh" ? "zh" : "en"

  if (!clientId && customerEmail) {
    const { data: profile } = await sb
      .from("profiles")
      .select("id, preferred_locale")
      .ilike("email", customerEmail)
      .maybeSingle()
    if (profile?.id) {
      clientId = profile.id
      if (profile.preferred_locale === "zh") preferredLocale = "zh"
    }
  }

  if (!clientId) {
    sendJson(res, 200, { received: true, warning: "client_not_matched" })
    return
  }

  const planId = meta.planId && meta.planId !== "quote" ? meta.planId : null
  const customQuoteId = meta.customQuoteId?.trim() || null
  const addonIds = meta.addonIds
    ? meta.addonIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : []

  let videoCreditsTotal = Math.max(1, Number(meta.videoCount) || 1)
  let titleZh = meta.projectName?.trim() || "数字人视频制作"
  let titleEn = meta.projectName?.trim() || "Digital avatar video production"

  let persistedPlanId = planId
  if (planId) {
    const { data: planRow } = await sb
      .from("plans")
      .select("name_zh, name_en, video_count")
      .eq("id", planId)
      .maybeSingle()
    if (planRow) {
      videoCreditsTotal = planRow.video_count
      if (!meta.projectName?.trim()) {
        titleZh = planRow.name_zh
        titleEn = planRow.name_en
      }
    } else {
      persistedPlanId = null
    }
  } else if (customQuoteId) {
    const { data: quoteRow } = await sb
      .from("custom_quotes")
      .select("project_name, video_count")
      .eq("id", customQuoteId)
      .maybeSingle()
    if (quoteRow) {
      videoCreditsTotal = quoteRow.video_count
      if (!meta.projectName?.trim()) {
        titleZh = quoteRow.project_name
        titleEn = quoteRow.project_name
      }
    }
  }

  const intent =
    typeof session.payment_intent === "object" ? session.payment_intent : null
  const latestCharge =
    intent &&
    typeof intent.latest_charge === "object" &&
    intent.latest_charge !== null
      ? intent.latest_charge
      : null
  const paymentMethod =
    intent && typeof intent.payment_method === "object"
      ? intent.payment_method
      : null
  const method =
    paymentMethod?.type === "us_bank_account"
      ? "ach"
      : paymentMethod?.card?.wallet?.type === "apple_pay"
        ? "apple"
        : "card"

  const now = new Date()
  const datePart = now.toISOString().slice(0, 10).replaceAll("-", "")
  const orderId = `NGA-${datePart}-${session.id.slice(-8).toUpperCase()}`
  const amountCents = session.amount_total ?? 0

  const { error: insertErr } = await sb.from("orders").insert({
    id: orderId,
    client_id: clientId,
    title_zh: titleZh,
    title_en: titleEn,
    status: "waiting_assets",
    plan_id: persistedPlanId,
    custom_quote_id: customQuoteId,
    addon_ids: addonIds,
    video_credits_total: videoCreditsTotal,
    video_credits_used: 0,
    amount_cents: amountCents,
    currency: session.currency || "usd",
    payment_method: method,
    stripe_checkout_session_id: session.id,
    stripe_payment_intent_id: intent?.id ?? null,
    receipt_url: latestCharge?.receipt_url ?? null,
  })

  if (insertErr) {
    sendJson(res, 500, { error: "order_insert_failed" })
    return
  }

  await sb.from("credit_ledger").insert({
    order_id: orderId,
    client_id: clientId,
    delta: videoCreditsTotal,
    reason: "purchase",
    note: `Stripe session ${session.id}`,
  })

  // V6: Grant typed entitlements idempotently (gracefully no-ops if V6 migration not yet applied)
  try {
    const grants = resolveOrderEntitlementGrants({
      orderId,
      planId: meta.planId || persistedPlanId,
      addonIds,
      videoCount: videoCreditsTotal,
    })
    if (grants.length > 0) {
      await sb.rpc("grant_order_entitlements", {
        p_user_id: clientId,
        p_order_id: orderId,
        p_grants: grants,
        p_actor_id: null,
      })
    }
  } catch (entErr) {
    console.warn("[api/stripe/webhook] V6 entitlement grant skipped:", entErr)
  }

  const draftId = meta.draftId?.trim() || ""
  if (draftId) {
    try {
      const manifest = await readDraftManifestFromR2(draftId, process.env)
      if (manifest && (manifest.files.length > 0 || manifest.script)) {
        const { data: existingDraftMsg } = await sb
          .from("order_messages")
          .select("id")
          .eq("order_id", orderId)
          .contains("metadata", { draftId })
          .limit(1)
          .maybeSingle()

        if (!existingDraftMsg?.id) {
          const body = buildDraftMessageBody(manifest)
          const { data: msgRow } = await sb
            .from("order_messages")
            .insert({
              order_id: orderId,
              sender_user_id: clientId,
              sender_side: "client",
              body,
              metadata: { draftId, source: "marketing_builder" },
            })
            .select("id")
            .single()

          if (msgRow?.id && manifest.files.length > 0) {
            await sb.from("order_attachments").insert(
              manifest.files.map((file) => ({
                order_id: orderId,
                message_id: msgRow.id,
                uploader_user_id: clientId,
                r2_key: file.fileId,
                file_name: file.name,
                mime_type: file.contentType || "application/octet-stream",
                size_bytes: file.size || 0,
                status: "ready",
              }))
            )
          }
        }
      }
    } catch (draftErr) {
      console.warn("[api/stripe/webhook] failed to attach draft:", draftErr)
    }
  }

  if (customQuoteId) {
    await sb
      .from("custom_quotes")
      .update({ status: "paid" })
      .eq("id", customQuoteId)
  }

  await sb.from("notifications").insert({
    recipient_user_id: clientId,
    order_id: orderId,
    event_type: "order_created",
    title_zh: "新订单已付款，请上传制作素材",
    title_en: "Order paid — upload materials to begin",
    body_zh: `${titleZh} (#${orderId})`,
    body_en: `${titleEn} (#${orderId})`,
    is_read: false,
  })

  if (customerEmail) {
    const appOrigin = runtimeEnv.appPublicUrl
    await sendTransactionalEmail({
      to: customerEmail,
      locale: preferredLocale,
      kind: "order_created",
      orderId,
      projectTitle: preferredLocale === "zh" ? titleZh : titleEn,
      actionUrl: `${appOrigin}/${preferredLocale}/order-chat?order=${encodeURIComponent(orderId)}`,
      amountDollars: amountCents / 100,
    }).catch(() => undefined)
  }

  sendJson(res, 200, { received: true, orderId })
}
