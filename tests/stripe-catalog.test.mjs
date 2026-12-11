import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { parseCatalogPrice } from "../api/_lib/stripe-catalog.ts"

const product = { id: "prod_test", active: true, metadata: { nextgen_catalog: "1", nextgen_product_key: "presenter-4" } }
const price = {
  id: "price_test", active: true, type: "recurring", currency: "usd", unit_amount: 50700,
  lookup_key: "nextgen_presenter_4_quarterly", product,
  recurring: { interval: "month", interval_count: 3 },
  metadata: { nextgen_catalog: "1", nextgen_product_key: "presenter-4", style: "presenter", videos_per_month: "4", billing_months: "3" },
}

test("catalog returns the Stripe charge for the whole billing period", () => {
  assert.deepEqual(parseCatalogPrice(price), {
    key: "nextgen_presenter_4_quarterly", priceId: "price_test", style: "presenter",
    videosPerMonth: 4, billingMonths: 3, amountCents: 50700, currency: "usd",
  })
})
test("catalog rejects incomplete or inconsistent Stripe metadata", () => {
  assert.equal(parseCatalogPrice({ ...price, recurring: { interval: "month", interval_count: 1 } }), null)
  assert.equal(parseCatalogPrice({ ...price, metadata: { ...price.metadata, videos_per_month: "8" } }), null)
  assert.equal(parseCatalogPrice({ ...price, active: false }), null)
  assert.equal(parseCatalogPrice({ ...price, lookup_key: null }), null)
  assert.equal(parseCatalogPrice({ ...price, product: "prod_test" }), null)
})
test("legal price matrix contains the full-period amounts and the one-time trial", async () => {
  const catalog = JSON.parse(await readFile(new URL("../config/stripe-pricing-20261210.json", import.meta.url), "utf8"))
  assert.equal(catalog.trial.amount_cents, 3900)
  assert.equal(catalog.overage.amount_cents, 1000)
  assert.equal(catalog.plans.length, 6)
  assert.deepEqual(catalog.plans.map((p) => [p.monthly, p.quarterly, p.yearly]), [
    [17900, 50700, 190800], [27900, 80700, 298800], [37900, 107700, 406800],
    [19900, 56700, 214800], [29900, 86700, 322800], [39900, 113700, 430800],
  ])
})
test("sync preview does not need a key and live writes require explicit opt-in", () => {
  const env = { ...process.env, STRIPE_SECRET_KEY_TEST: "", STRIPE_SECRET_KEY_PROD: "" }
  const output = execFileSync(process.execPath, ["scripts/sync-stripe-pricing.mjs", "--test"], { cwd: process.cwd(), env, encoding: "utf8" })
  assert.match(output, /不会写入/)
  assert.match(output, /nextgen_presenter_4_quarterly=\$507\.00/)
  assert.throws(() => execFileSync(process.execPath, ["scripts/sync-stripe-pricing.mjs", "--live", "--apply"], { cwd: process.cwd(), env, stdio: "pipe" }))
})
