import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { parseCatalogPrice, trialPriceDollars } from "../api/_lib/stripe-catalog.ts"
import { verifyCheckoutEligibility } from "../api/_lib/checkout-eligibility.ts"
import { withTrialPrice } from "../src/portal/checkout-catalog.ts"
import { marketingPricing } from "../api/_lib/marketing-pricing.ts"
import { handleCatalogPricingRequest } from "../api/catalog/pricing.ts"

test("the site displays monthly equivalents and preserves Stripe's full charge and credits", async () => {
  const data = JSON.parse(await readFile(new URL("../config/stripe-pricing-20261210.json", import.meta.url), "utf8"))
  const prices = [{ key: "nextgen_trial_once", amountCents: data.trial.amount_cents },
    ...data.plans.flatMap(p => ["monthly", "quarterly", "yearly"].map(term => ({
      key: `nextgen_${p.style}_${p.videos_per_month}_${term}`, amountCents: p[term],
    }))),
  ]
  const { pricing, plans } = marketingPricing(prices)
  assert.equal(plans.length, 19)
  assert.equal(pricing.trial, 39)
  assert.equal(pricing.plans.presenter[0].rates.quarterly, 169)
  assert.equal(plans.find(p => p.id === "presenter-4-quarterly").price, 507)
  assert.equal(plans.find(p => p.id === "cinematic-12-yearly").count, 144)
  assert.equal(plans.find(p => p.id === "presenter-8").price, 279)
  assert.throws(() => marketingPricing(prices.slice(1)))
  assert.throws(() => marketingPricing([...prices, prices[0]]))
})

test("production never falls back to historical prices when Stripe is unavailable", async () => {
  const res = { setHeader() {}, end(body) { this.body = JSON.parse(body) } }
  await handleCatalogPricingRequest({ method: "GET", headers: {} }, res, { VITE_APP_ENV: "production" })
  assert.equal(res.statusCode, 503)
  assert.equal(res.body.error, "stripe_catalog_unavailable")
})

test("trial links, preview plans and server checks follow Stripe including fractional dollars", async () => {
  const trial = {
    id: "price_trial", active: true, currency: "usd", type: "one_time", unit_amount: 4250,
    lookup_key: "nextgen_trial_once", metadata: { nextgen_catalog: "1" },
    product: { active: true, metadata: { nextgen_catalog: "1", nextgen_product_key: "trial" } },
  }
  const stripe = { prices: { list: async ({ lookup_keys }) => {
    assert.deepEqual(lookup_keys, ["nextgen_trial_once"])
    return { data: [trial] }
  } } }
  const plans = [{ id: "trial", price: 59, renewal: 50 }, { id: "presenter-4", price: 179 }]
  const check = planPrice => verifyCheckoutEligibility({ stripe, env: {}, locale: "zh", planId: "trial", planPrice })
  for (const amount of [3900, 4250]) {
    trial.unit_amount = amount
    const price = trialPriceDollars([parseCatalogPrice(trial)])
    assert.equal(price, amount / 100)
    const updated = withTrialPrice(plans, price)
    assert.equal(updated[0].price, price)
    assert.equal(updated[0].renewal, undefined)
    assert.deepEqual(updated.slice(1), [plans[1]])
    assert.equal((await check(price)).authoritativePrice, price)
    assert.equal((await check(59)).status, 409)
  }
  trial.active = false
  assert.equal((await check(39)).status, 503)
  assert.deepEqual(withTrialPrice(plans, null), [plans[1]])
})

test("missing or invalid Stripe offers never advertise an old trial price", async () => {
  const item = { key: "nextgen_trial_once", currency: "usd", amountCents: 3900, billingMonths: 0 }
  for (const patch of [{ currency: "eur" }, { amountCents: -5 }, { billingMonths: 1 }, { key: "other" }]) {
    assert.equal(trialPriceDollars([{ ...item, ...patch }]), null)
  }
  assert.equal(trialPriceDollars([]), null)
  const res = { setHeader() {}, end(body) { this.body = JSON.parse(body) } }
  await handleCatalogPricingRequest({ method: "GET", headers: {} }, res, { VITE_APP_ENV: "local" })
  assert.equal(res.body.pricing.trial, null)
  assert.equal(res.body.plans.some(plan => plan.id === "trial"), false)
})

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
