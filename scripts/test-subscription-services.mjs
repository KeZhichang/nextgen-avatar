import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { config } from "dotenv"
import { createClient } from "@supabase/supabase-js"
import Stripe from "stripe"
import { resolveRuntimeEnv } from "../api/_lib/env.ts"
import { readSubscriptionCatalog } from "../api/_lib/stripe-catalog.ts"
import { handleSubscriptionCheckout } from "../api/_lib/subscription-checkout.ts"
import handleBillingPortal from "../api/_lib/subscription-portal.ts"
import { handleStripeSubscriptionEvent } from "../api/_lib/stripe-subscription-events.ts"
config({ path: ".env.local", quiet: true })
process.env.VITE_APP_ENV = "local"
process.env.STRIPE_SUBSCRIPTIONS_ENABLED_LOCAL = "true"
process.env.APP_PUBLIC_URL_LOCAL = "http://127.0.0.1:5197"
const env = resolveRuntimeEnv(process.env)
if (new URL(env.supabaseUrl).hostname !== "xhuhldhllyzfjzceralj.supabase.co" || !/^(sk|rk)_test_/.test(env.stripeSecretKey)) throw new Error("Integration test requires the designated test DB and Stripe test mode")
const db = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const userDb = createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { autoRefreshToken: false, persistSession: false } })
const stripe = new Stripe(env.stripeSecretKey)
const userEmail = `subscription-test-${randomUUID()}@example.invalid`
const password = `${randomUUID()}aA0!`
let userId, customerId, sessionId, subscriptionId
try {
  const created = await db.auth.admin.createUser({ email: userEmail, password, email_confirm: true })
  if (created.error || !created.data.user) throw new Error(`test_user_create_failed:${created.error?.message}`)
  userId = created.data.user.id
  const signedIn = await userDb.auth.signInWithPassword({ email: userEmail, password })
  if (signedIn.error || !signedIn.data.session) throw new Error("test_user_signin_failed")
  const price = (await readSubscriptionCatalog(stripe)).find((p) => p.key === "nextgen_presenter_4_quarterly")
  assert.ok(price)
  const res = { headers: {}, setHeader(key, value) { this.headers[key] = value }, end(body) { this.body = JSON.parse(body) } }
  await handleSubscriptionCheckout({ method: "POST", headers: { authorization: `Bearer ${signedIn.data.session.access_token}` }, body: { lookupKey: price.key, priceId: price.priceId, amountCents: price.amountCents, locale: "en", consents: { agreement: true, scripts: true, autoRenewal: true } } }, res, env)
  assert.equal(res.statusCode, 200, `checkout failed: ${res.body?.error}`)
  const attempt = await db.from("stripe_checkout_attempts").select("stripe_checkout_session_id").eq("user_id", userId).eq("kind", "subscription").single()
  assert.ifError(attempt.error)
  sessionId = attempt.data.stripe_checkout_session_id
  const checkout = await stripe.checkout.sessions.retrieve(sessionId)
  customerId = typeof checkout.customer === "string" ? checkout.customer : checkout.customer?.id
  assert.ok(customerId)
  assert.equal(checkout.amount_total, price.amountCents)
  const acceptance = await db.from("stripe_checkout_acceptances").select("terms_version,disclosures").eq("user_id", userId).eq("stripe_checkout_session_id", sessionId).single()
  assert.ifError(acceptance.error)
  assert.equal(acceptance.data.disclosures.autoRenewal, true)
  assert.ok(acceptance.data.disclosures.renewalConsentText)
  const paymentMethod = await stripe.paymentMethods.attach("pm_card_visa", { customer: customerId })
  const subscription = await stripe.subscriptions.create({ customer: customerId, items: [{ price: price.priceId }], default_payment_method: paymentMethod.id, payment_behavior: "error_if_incomplete", metadata: { nextgen_subscription: "1", nextgen_user_id: userId } })
  subscriptionId = subscription.id
  const invoice = (await stripe.invoices.list({ customer: customerId, limit: 10 })).data.find((i) => i.billing_reason === "subscription_create")
  assert.equal(invoice?.status, "paid")
  const event = { type: "invoice.paid", data: { object: invoice } }
  await handleStripeSubscriptionEvent(event, stripe, db)
  await handleStripeSubscriptionEvent(event, stripe, db)
  const grants = await db.from("entitlement_buckets").select("granted_qty").eq("user_id", userId).eq("idempotency_key", `stripe-invoice:${invoice.id}`)
  assert.ifError(grants.error)
  assert.equal(grants.data.length, 1)
  assert.equal(grants.data[0].granted_qty, 12)
  const portalRes = { headers: {}, setHeader(key, value) { this.headers[key] = value }, end(body) { this.body = JSON.parse(body) } }
  await handleBillingPortal({ method: "POST", headers: { authorization: `Bearer ${signedIn.data.session.access_token}` } }, portalRes)
  assert.equal(portalRes.statusCode, 200, `portal failed: ${portalRes.body?.error}`)
  assert.match(portalRes.body.url, /^https:\/\//)
  console.log("PASS: authenticated checkout, agreement record, paid Stripe invoice, DB grant, replay and billing portal against test services")
} finally {
  if (sessionId) await stripe.checkout.sessions.expire(sessionId).catch(() => {})
  if (subscriptionId) await stripe.subscriptions.cancel(subscriptionId).catch(() => {})
  if (customerId) await stripe.customers.del(customerId).catch(() => {})
  if (userId) {
    const deleted = await db.auth.admin.deleteUser(userId)
    if (deleted.error) console.error("WARNING: synthetic test account cleanup failed:", deleted.error.message)
  }
}
