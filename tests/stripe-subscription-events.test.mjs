import test from "node:test"
import assert from "node:assert/strict"
import { handleStripeSubscriptionEvent, handleStripeTrialEvent } from "../api/_lib/stripe-subscription-events.ts"

// The Stripe and Supabase boundary is faked here; database atomicity is tested
// separately inside a rolled-back transaction against the test database.
function fixture() {
  const calls = []
  const subscription = { id: "sub_test", status: "active", metadata: { nextgen_subscription: "1", nextgen_user_id: "user-test" }, customer: "cus_test", items: { data: [{ current_period_end: 200 }] }, cancel_at: null, cancel_at_period_end: false }
  const price = { id: "price_old", type: "recurring", currency: "usd", recurring: { interval: "month", interval_count: 3 }, metadata: { nextgen_catalog: "1", nextgen_product_key: "presenter-4", style: "presenter", videos_per_month: "4", billing_months: "3" } }
  const line = { amount: 50700, quantity: 1, pricing: { price_details: { price: price.id } }, period: { start: 100, end: 200 }, parent: { subscription_item_details: { proration: false } } }
  const stripe = {
    subscriptions: { retrieve: async () => subscription },
    prices: { retrieve: async () => price },
    invoices: { retrieve: async (id) => ({ id, status: "paid", currency: "usd", billing_reason: "subscription_cycle", parent: { subscription_details: { subscription: "sub_test" } } }), listLineItems: () => ({ async *[Symbol.asyncIterator]() { yield line } }) },
  }
  const db = { rpc: async (name, args) => { calls.push({ name, args }); return { error: null } } }
  return { subscription, price, line, stripe, db, calls }
}

test("paid quarterly invoice syncs ownership and grants twelve credits", async () => {
  const f = fixture()
  const event = { type: "invoice.paid", data: { object: { id: "in_test", status: "paid", currency: "usd", billing_reason: "subscription_cycle", parent: { subscription_details: { subscription: "sub_test" } } } } }
  assert.equal(await handleStripeSubscriptionEvent(event, f.stripe, f.db), true)
  assert.equal(f.calls[0].name, "sync_stripe_subscription")
  assert.equal(f.calls[1].name, "record_stripe_paid_invoice")
  assert.equal(f.calls[1].args.p_quantity, 12)
  assert.equal(f.calls[1].args.p_invoice_id, "in_test")
})

test("other applications' subscriptions are ignored", async () => {
  const f = fixture()
  f.subscription.metadata.nextgen_subscription = "0"
  const event = { type: "customer.subscription.updated", data: { object: { id: "sub_external" } } }
  assert.equal(await handleStripeSubscriptionEvent(event, f.stripe, f.db), false)
  assert.equal(f.calls.length, 0)
})

test("a cancellation scheduled at period end keeps credits until that end", async () => {
  const f = fixture()
  f.subscription.cancel_at_period_end = true
  const event = { type: "customer.subscription.updated", data: { object: { id: "sub_test" } } }
  await handleStripeSubscriptionEvent(event, f.stripe, f.db)
  assert.equal(f.calls[0].args.p_cancel_at, new Date(200000).toISOString())
})

test("failed database synchronization propagates for Stripe retry", async () => {
  const f = fixture()
  f.db.rpc = async () => ({ error: { message: "db unavailable" } })
  const event = { type: "customer.subscription.updated", data: { object: { id: "sub_test" } } }
  await assert.rejects(() => handleStripeSubscriptionEvent(event, f.stripe, f.db), /subscription_sync_failed/)
})

function trialFixture() {
  const calls = []
  const session = {id:"cs_test",mode:"payment",currency:"usd",payment_status:"paid",amount_total:3900,client_reference_id:"user-test",metadata:{nextgen_subscription:"1",nextgen_checkout_kind:"trial",nextgen_user_id:"user-test"}}
  const line = {quantity:1,price:{id:"price_trial"}}
  const stripe = { checkout: { sessions: { retrieve:async()=>session, listLineItems:async()=>({data:[line],has_more:false}) } } }
  const acceptance = {price_id:"price_trial",disclosures:{amountCents:3900}}
  const db = {from:()=>({select:()=>({eq:()=>({eq:()=>({maybeSingle:async()=>({data:acceptance,error:null})})})})}),rpc:async(name,args)=>{calls.push({name,args});return {error:null}}}
  const event = {type:"checkout.session.completed",data:{object:{id:"cs_test"}}}
  return {session,line,stripe,db,event,calls}
}
test("a paid trial grants credits only after matching the recorded acceptance", async () => {
  const f = trialFixture()
  assert.equal(await handleStripeTrialEvent(f.event, f.stripe, f.db), true)
  assert.equal(f.calls[0].name, "record_stripe_paid_trial")
  assert.equal(f.calls[0].args.p_amount_cents, 3900)
})
test("an unpaid or mismatched trial cannot grant credits", async () => {
  const f = trialFixture()
  f.session.payment_status = "unpaid"
  assert.equal(await handleStripeTrialEvent(f.event, f.stripe, f.db), true)
  assert.equal(f.calls.length, 0)
  f.session.payment_status = "paid"
  f.session.amount_total = 1
  await assert.rejects(() => handleStripeTrialEvent(f.event, f.stripe, f.db), /trial_payment_mismatch/)
  assert.equal(f.calls.length, 0)
})
