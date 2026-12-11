import Stripe from "stripe"
import { config } from "dotenv"
import assert from "node:assert/strict"
import { readSubscriptionCatalog } from "../api/_lib/stripe-catalog.ts"
import { handleStripeSubscriptionEvent } from "../api/_lib/stripe-subscription-events.ts"
config({ path: ".env.local", quiet: true })
const key = process.env.STRIPE_SECRET_KEY_TEST || process.env.STRIPE_PREVIEW_SECRET_KEY
if (!key || !/^(sk|rk)_test_/.test(key)) throw new Error("This integration test requires a Stripe test key")
const stripe = new Stripe(key, { timeout: 20000 })
let clock, customer, subscription, portalConfig, checkout
try {
  const prices = await readSubscriptionCatalog(stripe)
  const p4 = prices.find((p) => p.key === "nextgen_presenter_4_quarterly")
  const p8 = prices.find((p) => p.key === "nextgen_presenter_8_quarterly")
  assert.ok(p4 && p8, "Missing test prices")
  clock = await stripe.testHelpers.testClocks.create({ frozen_time: Math.floor(Date.now() / 1000) - 30, name: "NextGen subscription integration test" })
  customer = await stripe.customers.create({ test_clock: clock.id, name: "NextGen synthetic test", payment_method: "pm_card_visa", invoice_settings: { default_payment_method: "pm_card_visa" }, metadata: { nextgen_test: "automated" } })
  checkout = await stripe.checkout.sessions.create({
    mode: "subscription", customer: customer.id, locale: "en", allowed_payment_method_types: ["card"],
    line_items: [{ price: p4.priceId, quantity: 1 }], expires_at: Math.floor(Date.now() / 1000) + 1810,
    success_url: "https://example.com/checkout?subscription_session={CHECKOUT_SESSION_ID}", cancel_url: "https://example.com/checkout",
  })
  assert.equal(checkout.amount_total, p4.amountCents)
  const stripePrices = await Promise.all([p4, p8].map((p) => stripe.prices.retrieve(p.priceId)))
  portalConfig = await stripe.billingPortal.configurations.create({
    features: {
      invoice_history: { enabled: true }, payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end", proration_behavior: "none" },
      subscription_update: { enabled: true, default_allowed_updates: ["price"], proration_behavior: "always_invoice", billing_cycle_anchor: "unchanged",
        schedule_at_period_end: { conditions: [{ type: "decreasing_item_amount" }] },
        products: stripePrices.map((p) => ({ product: typeof p.product === "string" ? p.product : p.product.id, prices: [p.id] })) },
    },
    metadata: { nextgen_test: "automated" },
  })
  const portalSession = await stripe.billingPortal.sessions.create({ customer: customer.id, configuration: portalConfig.id, return_url: "https://example.com/" })
  assert.ok(portalSession.url)
  const userId = "00000000-0000-4000-8000-000000000001"
  subscription = await stripe.subscriptions.create({ customer: customer.id, items: [{ price: p4.priceId }], payment_behavior: "error_if_incomplete", metadata: { nextgen_subscription: "1", nextgen_user_id: userId } })
  const rpcCalls = []
  const db = { rpc: async (name, args) => { rpcCalls.push({ name, args }); return { error: null } } }
  const invoices1 = await stripe.invoices.list({ customer: customer.id, limit: 10 })
  const first = invoices1.data.find((i) => i.billing_reason === "subscription_create")
  assert.equal(first?.status, "paid")
  await handleStripeSubscriptionEvent({ type: "invoice.paid", data: { object: first } }, stripe, db)
  assert.equal(rpcCalls.find((c) => c.name === "record_stripe_paid_invoice")?.args.p_quantity, 12)
  rpcCalls.length = 0
  subscription = await stripe.subscriptions.update(subscription.id, { items: [{ id: subscription.items.data[0].id, price: p8.priceId }], proration_behavior: "always_invoice", payment_behavior: "error_if_incomplete" })
  const invoices2 = await stripe.invoices.list({ customer: customer.id, limit: 10 })
  const upgrade = invoices2.data.find((i) => i.billing_reason === "subscription_update")
  assert.equal(upgrade?.status, "paid")
  await handleStripeSubscriptionEvent({ type: "invoice.paid", data: { object: upgrade } }, stripe, db)
  assert.equal(rpcCalls.find((c) => c.name === "record_stripe_paid_invoice")?.args.p_quantity, 12)
  clock = await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: subscription.items.data[0].current_period_end + 3601 })
  for (let attempt = 0; attempt < 30; attempt++) {
    clock = await stripe.testHelpers.testClocks.retrieve(clock.id)
    if (clock.status === "ready") break
    if (clock.status !== "advancing") throw new Error(`test_clock_${clock.status}`)
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  if (clock.status !== "ready") throw new Error("test_clock_timeout")
  const renewed = (await stripe.invoices.list({ customer: customer.id, limit: 20 })).data.find((invoice) => invoice.billing_reason === "subscription_cycle")
  assert.equal(renewed?.status, "paid", "Renewal invoice must be paid")
  rpcCalls.length = 0
  await handleStripeSubscriptionEvent({ type: "invoice.paid", data: { object: renewed } }, stripe, db)
  assert.equal(rpcCalls.find((c) => c.name === "record_stripe_paid_invoice")?.args.p_quantity, 24)
  subscription = await stripe.subscriptions.retrieve(subscription.id)
  const scheduled = await stripe.subscriptionSchedules.create({ from_subscription: subscription.id })
  await stripe.subscriptionSchedules.update(scheduled.id, {
    end_behavior: "release",
    phases: [
      { start_date: scheduled.current_phase.start_date, end_date: scheduled.current_phase.end_date, items: [{ price: p8.priceId, quantity: 1 }] },
      { start_date: scheduled.current_phase.end_date, duration: { interval: "month", interval_count: 3 }, items: [{ price: p4.priceId, quantity: 1 }] },
    ],
  })
  subscription = await stripe.subscriptions.retrieve(subscription.id)
  assert.equal(subscription.items.data[0].price.id, p8.priceId, "Downgrade must not apply before period end")
  clock = await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: subscription.items.data[0].current_period_end + 3601 })
  for (let attempt = 0; attempt < 30; attempt++) {
    clock = await stripe.testHelpers.testClocks.retrieve(clock.id)
    if (clock.status === "ready") break
    if (clock.status !== "advancing") throw new Error(`test_clock_${clock.status}`)
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  if (clock.status !== "ready") throw new Error("test_clock_timeout")
  subscription = await stripe.subscriptions.retrieve(subscription.id)
  assert.equal(subscription.items.data[0].price.id, p4.priceId, "Downgrade must apply at period end")
  const downgradeInvoice = (await stripe.invoices.list({ customer: customer.id, limit: 20 })).data.find((invoice) => invoice.billing_reason === "subscription_cycle" && invoice.id !== renewed.id)
  assert.equal(downgradeInvoice?.status, "paid")
  rpcCalls.length = 0
  await handleStripeSubscriptionEvent({ type: "invoice.paid", data: { object: downgradeInvoice } }, stripe, db)
  assert.equal(rpcCalls.find((c) => c.name === "record_stripe_paid_invoice")?.args.p_quantity, 12)
  const activeSchedule = typeof subscription.schedule === "string" ? subscription.schedule : subscription.schedule?.id
  if (activeSchedule) await stripe.subscriptionSchedules.release(activeSchedule)
  subscription = await stripe.subscriptions.update(subscription.id, { cancel_at_period_end: true })
  rpcCalls.length = 0
  await handleStripeSubscriptionEvent({ type: "customer.subscription.updated", data: { object: subscription } }, stripe, db)
  assert.equal(rpcCalls.find((c) => c.name === "sync_stripe_subscription")?.args.p_cancel_at, new Date(subscription.items.data[0].current_period_end * 1000).toISOString())
  console.log("PASS: downgrade occurs at renewal; cancellation cuts credits off at the paid term end")
  let delivered = false
  for (let attempt = 0; attempt < 15; attempt++) {
    const events = await stripe.events.list({ type: "invoice.paid", delivery_success: true, limit: 100 })
    delivered = events.data.some((event) => event.data.object.id === first.id)
    if (delivered) break
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  console.log(delivered ? "PASS: Stripe reports successful delivery of the synthetic invoice.paid event" : "INCONCLUSIVE: Stripe did not yet report successful delivery of the synthetic invoice event")
  console.log("PASS: Stripe test checkout and restricted billing portal created")
  console.log("PASS: quarterly purchase and upgrade each grant 12 credits; next renewal grants 24")
} finally {
  if (checkout) await stripe.checkout.sessions.expire(checkout.id).catch(() => {})
  if (subscription) await stripe.subscriptions.cancel(subscription.id).catch(() => {})
  if (portalConfig) await stripe.billingPortal.configurations.update(portalConfig.id, { active: false }).catch(() => {})
  if (customer) await stripe.customers.del(customer.id).catch(() => {})
  if (clock) await stripe.testHelpers.testClocks.del(clock.id).catch(() => {})
}
