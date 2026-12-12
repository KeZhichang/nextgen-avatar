import test from "node:test"
import assert from "node:assert/strict"
import { recordPaidAddon } from "../api/_lib/subscription-addon-events.ts"
import { handleStripeRefundEvent } from "../api/_lib/stripe-refunds.ts"
import { quoteSessionParams, recordPaidQuote } from "../api/_lib/quote-checkout.ts"
import { quoteCopy } from "../api/_lib/subscription-disclosures.ts"

const quote = { id: "QUOTE-example", title: "Example", amountCents: 100, videoCount: 3 }
const quoteParams = quoteSessionParams(quote, { id: "buyer", email: "buyer@example.com" },
  "https://example.com/app", "zh", 1900000000)
const quotePayment = { ...quoteParams, id: "cs_test_quote", payment_status: "paid",
  amount_total: 100, currency: "usd", payment_intent: "pi_test_quote" }

test("a custom quote is charged once for the total, not once per credit", () => {
  assert.equal(quoteParams.mode, "payment")
  assert.equal(quoteParams.line_items[0].quantity, 1)
  assert.equal(quoteParams.line_items[0].price_data.unit_amount, 100)
  assert.equal(quoteParams.line_items[0].price_data.recurring, undefined)
  assert.equal(quoteParams.subscription_data, undefined)
  assert.equal(quoteParams.metadata.video_count, "3")
  assert.equal(quoteParams.cancel_url, "https://example.com/app/zh/checkout?quote=QUOTE-example")
  for (const locale of ["zh", "en"]) {
    const copy = quoteCopy(locale, 100, 3)
    assert.equal(copy.renewalConsentText, null)
    assert.doesNotMatch(copy.purchaseDisclosure, /trial|体验/i)
    assert.match(copy.purchaseDisclosure, /\$1\.00/)
  }
})

test("only a paid quote with matching owner and currency reaches the grant transaction", async () => {
  const calls = []
  const db = { rpc: async (name, args) => { calls.push({ name, args }); return { data: "order" } } }
  for (const invalid of [{ currency: "eur" }, { payment_status: "unpaid" }, { mode: "subscription" },
    { payment_intent: null }, { client_reference_id: "another" }]) {
    await assert.rejects(recordPaidQuote({ ...quotePayment, ...invalid }, db), /invalid_quote_payment/)
  }
  assert.equal(calls.length, 0)
  await recordPaidQuote(quotePayment, db)
  assert.equal(calls[0].name, "record_paid_quote")
  assert.equal(calls[0].args.p_count, 3)
  assert.equal(calls[0].args.p_amount, 100)
})

test("a quote refund arriving before the checkout event reconciles fulfillment first", async () => {
  const { stripe } = fixture()
  stripe.checkout.sessions.list = () => iterable([quotePayment])
  stripe.charges.retrieve = async () => ({ id: "ch_quote", payment_intent: quotePayment.payment_intent, amount: 100, currency: "usd" })
  stripe.refunds.list = () => iterable([{ status: "succeeded", amount: 100 }])
  const calls = []
  const db = { rpc: async (name, args) => { calls.push({ name, args }); return { data: "order" } } }
  await handleStripeRefundEvent({ type: "charge.refunded", data: { object: { id: "ch_quote" } } }, stripe, db)
  assert.deepEqual(calls.map(item => item.name), ["record_paid_quote", "record_stripe_refund"])
  assert.equal(calls[1].args.p_kind, "quote")
  assert.equal(calls[1].args.p_object, quotePayment.id)
})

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
