import test from "node:test"
import assert from "node:assert/strict"
import { handleCheckoutSession } from "../api/stripe-preview/session.ts"

function response() {
  return { setHeader() {}, end(body) { this.body = JSON.parse(body) } }
}

test("production cannot create legacy checkout sessions even while subscriptions are disabled", async () => {
  const res = response()
  await handleCheckoutSession({ method: "POST", headers: {} }, res, { isProduction: true, subscriptionsEnabled: false }, {}, "https://example.com")
  assert.equal(res.statusCode, 410)
  assert.equal(res.body.error, "legacy_checkout_disabled")
})

test("legacy checkout is also blocked when new subscriptions are enabled in test", async () => {
  const res = response()
  await handleCheckoutSession({ method: "POST", headers: {} }, res, { isProduction: false, subscriptionsEnabled: true }, {}, "https://example.com")
  assert.equal(res.statusCode, 410)
})
