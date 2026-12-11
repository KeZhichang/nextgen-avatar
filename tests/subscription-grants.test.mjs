import test from "node:test"
import assert from "node:assert/strict"
import { subscriptionGrantForInvoice } from "../api/_lib/subscription-grants.ts"

const base = { priceId: "price-old", style: "presenter", videosPerMonth: 4, billingMonths: 3, amount: 50700, proration: false, periodStart: 100, periodEnd: 200 }
test("a paid quarterly term allocates the whole term", () => {
  assert.equal(subscriptionGrantForInvoice("subscription_cycle", [base]).quantity, 12)
})
test("a paid upgrade allocates only the difference for the term", () => {
  const old = { ...base, amount: -10000, proration: true }
  const next = { ...base, priceId: "price-new", videosPerMonth: 8, amount: 20000, proration: true }
  assert.equal(subscriptionGrantForInvoice("subscription_update", [old, next]).quantity, 12)
})
test("an unsupported change fails closed instead of issuing incorrect credits", () => {
  const old = { ...base, amount: -10000, proration: true }
  const next = { ...base, style: "cinematic", amount: 20000, proration: true }
  assert.throws(() => subscriptionGrantForInvoice("subscription_update", [old, next]), /requires_review/)
  assert.throws(() => subscriptionGrantForInvoice("subscription_cycle", [base, base]), /ambiguous/)
})
