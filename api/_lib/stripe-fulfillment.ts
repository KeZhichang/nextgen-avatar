import type { SupabaseClient } from "@supabase/supabase-js"
import type Stripe from "stripe"

import {
  buildDraftMessageBody,
  readDraftManifestFromR2,
} from "./draft.js"
import { sendTransactionalEmail } from "./email.js"
import { resolveOrderEntitlementGrants } from "./entitlements.js"

export const packageCheckoutPurpose = "nextgen_avatar_checkout_preview"
export const checkoutPaymentExpansion = [
  "payment_intent.payment_method",
  "payment_intent.latest_charge",
]

export function isPackageCheckout(session: Stripe.Checkout.Session) {
  return (
    session.mode === "payment" &&
    session.currency === "usd" &&
    session.metadata?.purpose === packageCheckoutPurpose &&
    Boolean(session.metadata.planId) &&
    session.metadata.planId !== "project-addons"
  )
}

export function checkoutCustomerEmail(session: Stripe.Checkout.Session) {
  return (session.customer_email || session.customer_details?.email || "")
    .trim()
    .toLowerCase()
}

export function checkoutBelongsToUser(
  session: Stripe.Checkout.Session,
  user: { id: string; email?: string }
) {
  const meta = session.metadata ?? {}
  if (meta.checkoutOwnerVerified === "1") return meta.clientId === user.id
  return (
    meta.clientId === user.id &&
    Boolean(user.email) &&
    checkoutCustomerEmail(session) === user.email?.trim().toLowerCase()
  )
}

export async function fulfillPackageCheckout(
  session: Stripe.Checkout.Session,
  clientId: string,
  sb: SupabaseClient,
  appPublicUrl: string,
  env: Record<string, string | undefined>,
  serviceRole: boolean
): Promise<string> {
  if (!isPackageCheckout(session) || session.payment_status !== "paid") {
    throw new Error("invalid_paid_checkout")
  }

  const meta = session.metadata ?? {}
  const customerEmail = checkoutCustomerEmail(session)
  const preferredLocale = meta.locale === "zh" ? "zh" : "en"

  async function existingOrder() {
    const { data, error } = await sb
      .from("orders")
      .select("id, client_id")
      .eq("stripe_checkout_session_id", session.id)
      .maybeSingle()
    if (error) throw error
    if (data && data.client_id !== clientId) {
      throw new Error("checkout_order_owner_mismatch")
    }
    return data?.id as string | undefined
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
    const { data: planRow, error } = await sb
      .from("plans")
      .select("name_zh, name_en, video_count")
      .eq("id", planId)
      .maybeSingle()
    if (error) throw error
    if (planRow) {
      if (!meta.videoCount) videoCreditsTotal = planRow.video_count
      if (!meta.projectName?.trim()) {
        titleZh = planRow.name_zh
        titleEn = planRow.name_en
      }
    } else {
      persistedPlanId = null
    }
  } else if (customQuoteId) {
    const { data: quoteRow, error } = await sb
      .from("custom_quotes")
      .select("project_name, video_count")
      .eq("id", customQuoteId)
      .maybeSingle()
    if (error) throw error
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

  const datePart = new Date(session.created * 1000)
    .toISOString()
    .slice(0, 10)
    .replaceAll("-", "")
  const amountCents = session.amount_total ?? 0
  let orderId = await existingOrder()
  let inserted = false

  if (!orderId) {
    orderId = `NGA-${datePart}-${session.id.slice(-12).toUpperCase()}`
    const { error } = await sb.from("orders").insert({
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
      currency: session.currency,
      payment_method: method,
      stripe_checkout_session_id: session.id,
      stripe_payment_intent_id: intent?.id ?? null,
      receipt_url: latestCharge?.receipt_url ?? null,
    })
    if (error) {
      if (error.code !== "23505") throw error
      orderId = await existingOrder()
      if (!orderId) throw error
    } else {
      inserted = true
    }
  }

  if (inserted && serviceRole) {
    await sb.from("credit_ledger").insert({
      order_id: orderId,
      client_id: clientId,
      delta: videoCreditsTotal,
      reason: "purchase",
      note: `Stripe session ${session.id}`,
    })
  }

  if (customQuoteId) {
    await sb.from("custom_quotes").update({ status: "paid" }).eq("id", customQuoteId)
  }

  if (inserted) {

  const draftId = meta.draftId?.trim() || ""
  if (draftId) {
    try {
      const manifest = await readDraftManifestFromR2(draftId, env)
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
      console.warn("[stripe fulfillment] failed to attach draft:", draftErr)
    }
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

  if (customerEmail && serviceRole) {
    await sendTransactionalEmail({
      to: customerEmail,
      locale: preferredLocale,
      kind: "order_created",
      orderId,
      projectTitle: preferredLocale === "zh" ? titleZh : titleEn,
      actionUrl: `${appPublicUrl}/${preferredLocale}/order-chat?order=${encodeURIComponent(orderId)}`,
      amountDollars: amountCents / 100,
    }).catch(() => undefined)
  }

  }

  const grants = resolveOrderEntitlementGrants({
    orderId,
    planId: meta.planId,
    addonIds,
    videoCount: videoCreditsTotal,
  })
  const { error: grantError } = await sb.rpc("grant_order_entitlements", {
    p_user_id: clientId,
    p_order_id: orderId,
    p_grants: grants,
    p_actor_id: null,
  })
  if (grantError) throw grantError

  return orderId
}
