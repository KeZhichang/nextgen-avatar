import type { IncomingHttpHeaders } from "node:http"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import Stripe from "stripe"
import type { ResolvedRuntimeEnv } from "./env.js"
import { publicAppBase } from "./app-url.js"
import { CHECKOUT_TERMS_VERSION, confirmedConsents, quoteCopy } from "./subscription-disclosures.js"

export type QuoteDetails = { id: string; title: string; amountCents: number; videoCount: number }

export function quoteSessionParams(quote: QuoteDetails, user: { id: string; email: string },
  base: string, locale: "zh" | "en", expires: number): Stripe.Checkout.SessionCreateParams {
  return {
    mode: "payment",
    locale,
    allowed_payment_method_types: ["card"],
    customer_email: user.email,
    client_reference_id: user.id,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: "usd", unit_amount: quote.amountCents,
        product_data: { name: quote.title.slice(0, 200), description: quoteCopy(locale, quote.amountCents, quote.videoCount).purchaseDisclosure },
      },
    }],
    metadata: {
      purpose: "nextgen_quote", quote_id: quote.id, user_id: user.id,
      video_count: String(quote.videoCount),
    },
    expires_at: expires,
    success_url: `${base}/${locale}/checkout?subscription_session={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/${locale}/checkout?quote=${encodeURIComponent(quote.id)}`,
  }
}

export async function handleQuoteCheckout(input: Record<string, unknown>, bearer: string,
  headers: IncomingHttpHeaders, runtime: ResolvedRuntimeEnv, send: (status: number, body: object) => void) {
  const { quoteId, action } = input
  if (typeof quoteId !== "string" || !/^QUOTE-[A-Za-z0-9-]{4,64}$/.test(quoteId) ||
    (action !== "quote_details" && action !== "quote_pay")) return send(400, { error: "invalid_quote" })
  const locale = input.locale === "zh" ? "zh" : "en"
  const db = createClient(runtime.supabaseUrl, runtime.supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
  try {
    const auth = await db.auth.getUser(bearer)
    const user = auth.data.user
    if (auth.error || !user?.email || !user.email_confirmed_at) return send(401, { error: "sign_in_required" })
    const { data: row, error } = await db.from("custom_quotes")
      .select("id,client_email,project_name,amount_cents,video_count,status,expires_at").eq("id", quoteId).maybeSingle()
    if (error) throw new Error("quote_read")
    if (!row || (row.client_email && row.client_email.trim().toLowerCase() !== user.email.toLowerCase()))
      return send(404, { error: "quote_unavailable" })
    if (row.status === "paid") return send(409, { error: "already_paid" })
    const now = Math.floor(Date.now() / 1000)
    const expires = Math.min(now + 3600, row.expires_at ? Math.floor(Date.parse(row.expires_at) / 1000) : Infinity)
    if (row.status !== "open" || expires <= now) return send(410, { error: "quote_closed" })
    const quote: QuoteDetails = {
      id: row.id, title: row.project_name || row.id, amountCents: row.amount_cents, videoCount: row.video_count,
    }
    if (action === "quote_details") return send(200, quote)
    const consents = confirmedConsents(input.consents, true)
    if (!consents || input.amountCents !== quote.amountCents || input.videoCount !== quote.videoCount) {
      return send(400, { error: "quote_changed_or_missing_consents" })
    }

    const stripe = new Stripe(runtime.stripeSecretKey, { timeout: 15000, maxNetworkRetries: 1 })
    const previous = await db.from("stripe_quote_checkouts").select("user_id,session_id").eq("quote_id", quoteId).maybeSingle()
    if (previous.error) throw new Error("quote_lookup")
    const previousId = previous.data?.session_id
    if (previousId) {
      const session = await stripe.checkout.sessions.retrieve(previousId)
      if (session.status !== "expired") {
        if (session.status === "open" && session.url && previous.data?.user_id === user.id &&
            session.client_reference_id === user.id && session.metadata?.quote_id === quoteId &&
            session.mode === "payment" && session.amount_total === quote.amountCents) {
          return send(200, { url: session.url })
        }
        return send(409, { error: "quote_in_progress" })
      }
    }
    if (expires < now + 1860) return send(410, { error: "quote_closed" })
    const reserved = await db.rpc("reserve_quote_checkout", {
      p_quote: quoteId, p_user: user.id, p_amount: quote.amountCents, p_count: quote.videoCount, p_expired_session: previousId ?? null,
    })
    if (reserved.error || !reserved.data) {
      if (reserved.error?.message.includes("checkout_in_progress")) return send(409, { error: "quote_in_progress" })
      throw new Error("quote_reservation")
    }
    const params = quoteSessionParams(quote, { id: user.id, email: user.email },
      publicAppBase(runtime.appPublicUrl, runtime.isLocal), locale, expires)
    const session = await stripe.checkout.sessions.create(params, { idempotencyKey: "nextgen-quote:" + reserved.data })
    try {
      if (!session.url || session.livemode !== runtime.isProduction || session.amount_total !== quote.amountCents)
        throw new Error("quote_session")
      const acceptance = await db.from("stripe_checkout_acceptances").insert({
        stripe_checkout_session_id: session.id, user_id: user.id, price_id: "quote:" + quoteId,
        terms_version: CHECKOUT_TERMS_VERSION,
        ip_address: process.env.VERCEL ? String(headers["x-vercel-forwarded-for"] || "").split(",")[0].trim() || null : null,
        disclosures: { ...consents, ...quote, ...quoteCopy(locale, quote.amountCents, quote.videoCount),
          locale, userAgent: headers["user-agent"]?.slice(0, 1024), billingMonths: 0, style: "presenter" },
      })
      if (acceptance.error) throw new Error("quote_acceptance")
      const saved = await db.from("stripe_quote_checkouts").update({ session_id: session.id })
        .eq("quote_id", quoteId).eq("token", reserved.data).is("session_id", null).select("quote_id").single()
      if (saved.error || !saved.data) throw new Error("quote_session_save")
      send(200, { url: session.url })
    } catch (failure) {
      await stripe.checkout.sessions.expire(session.id).catch(() => undefined)
      throw failure
    }
  } catch (err) {
    console.error("[quote-checkout]", err instanceof Stripe.errors.StripeError ? err.type :
      err instanceof Error && err.message.startsWith("quote_") ? err.message : "unavailable")
    send(503, { error: "quote_checkout_unavailable" })
  }
}

export async function recordPaidQuote(session: Stripe.Checkout.Session, db: SupabaseClient) {
  const meta = session.metadata
  const payment = typeof session.payment_intent === "object" ? session.payment_intent : null
  const paymentId = typeof session.payment_intent === "string" ? session.payment_intent : payment?.id
  const count = Number(meta?.video_count)
  if (meta?.purpose !== "nextgen_quote" || !meta.quote_id || !meta.user_id ||
      session.client_reference_id !== meta.user_id || session.mode !== "payment" ||
      session.currency !== "usd" || session.payment_status !== "paid" || !paymentId ||
      !session.amount_total || !Number.isSafeInteger(count) || count <= 0) throw new Error("invalid_quote_payment")
  const result = await db.rpc("record_paid_quote", {
    p_quote: meta.quote_id, p_user: meta.user_id, p_session: session.id, p_intent: paymentId,
    p_amount: session.amount_total, p_count: count,
    p_receipt: typeof payment?.latest_charge === "object" ? payment.latest_charge?.receipt_url ?? null : null,
  })
  if (result.error || !result.data) throw new Error("quote_fulfillment_failed")
  return result.data
}
