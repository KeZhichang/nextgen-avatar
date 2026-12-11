import test from "node:test"
import assert from "node:assert/strict"
import { recordPaidAddon } from "../api/_lib/subscription-addon-events.ts"
import { handleStripeRefundEvent } from "../api/_lib/stripe-refunds.ts"

const iterable = (items) => ({ async *[Symbol.asyncIterator]() { yield* items } })
function fixture() {
  const calls = []
  const session = { id: "cs_test_addon", mode: "payment", currency: "usd", payment_status: "paid", amount_total: 1000, payment_intent: "pi_test", client_reference_id: "u1", metadata: { purpose: "nextgen_project_addon", user_id: "u1", project_id: "p1" } }
  const refunds = [{ status: "succeeded", amount: 400 }, { status: "failed", amount: 600 }]
  const stripe = { charges: { retrieve: async () => ({ id: "ch_test", payment_intent: "pi_test", currency: "usd", amount: 1000 }) }, refunds: { retrieve: async () => ({ charge: "ch_test" }), list: () => iterable(refunds) }, checkout: { sessions: { list: () => iterable([session]) } }, invoicePayments: { list: () => iterable([]) } }
  const db = { rpc: async (name, args) => { calls.push({ name, args }); return { error: null } } }
  return { calls, session, refunds, stripe, db }
}
test("verified paid addon is bound to its owner, amount and project", async () => {
  const f = fixture()
  assert.equal(await recordPaidAddon(f.session, f.db), true)
  assert.equal(f.calls[0].args.p_project_id, "p1")
  assert.equal(f.calls[0].args.p_amount, 1000)
  f.session.client_reference_id = "other"
  await assert.rejects(() => recordPaidAddon(f.session, f.db), /invalid_addon_session/)
})
test("unpaid addon never grants a payment record", async () => {
  const f = fixture(); f.session.payment_status = "unpaid"
  assert.equal(await recordPaidAddon(f.session, f.db), true)
  assert.equal(f.calls.length, 0)
})
test("refund reconciliation counts succeeded refunds, not failed refunds", async () => {
  const f = fixture()
  assert.equal(await handleStripeRefundEvent({type:"charge.refunded", data:{object:{id:"ch_test"}}}, f.stripe, f.db), true)
  const result = f.calls.find((c) => c.name === "record_stripe_refund")
  assert.equal(result.args.p_refunded, 400)
  assert.equal(result.args.p_kind, "addon")
  assert.equal(result.args.p_object, f.session.id)
})
test("failed refund update reconciles current succeeded total", async () => {
  const f = fixture(); f.refunds.splice(0)
  await handleStripeRefundEvent({type:"refund.failed",data:{object:{id:"re_test"}}}, f.stripe, f.db)
  assert.equal(f.calls.find((c) => c.name === "record_stripe_refund").args.p_refunded, 0)
})
test("subscription invoice refund is mapped to its owner", async () => {
  const f = fixture()
  f.stripe.checkout.sessions.list = () => iterable([])
  f.stripe.invoicePayments.list = () => iterable([{ invoice: "in_test" }])
  f.stripe.invoices = { retrieve: async () => ({ id:"in_test", parent:{subscription_details:{subscription:"sub_test"}} }) }
  f.stripe.subscriptions = { retrieve: async () => ({ metadata:{nextgen_subscription:"1",nextgen_user_id:"u1"} }) }
  await handleStripeRefundEvent({type:"charge.refunded",data:{object:{id:"ch_test"}}}, f.stripe, f.db)
  const record = f.calls.find((c) => c.name === "record_stripe_refund")
  assert.equal(record.args.p_kind, "invoice"); assert.equal(record.args.p_object, "in_test"); assert.equal(record.args.p_user, "u1")
})
