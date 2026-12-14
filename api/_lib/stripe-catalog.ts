import type Stripe from "stripe"

export type SubscriptionCatalogPrice = {
  key: string
  priceId: string
  style: "presenter" | "cinematic"
  videosPerMonth: number
  billingMonths: 0 | 1 | 3 | 12
  amountCents: number
  currency: "usd"
}

export function trialPriceDollars(prices: SubscriptionCatalogPrice[]): number | null {
  const trial = prices.find(item => item.key === "nextgen_trial_once")
  if (!trial || trial.billingMonths !== 0 || trial.currency !== "usd" ||
      !Number.isSafeInteger(trial.amountCents) || trial.amountCents <= 0) return null
  return trial.amountCents / 100
}

export async function readTrialPrice(stripe: Stripe): Promise<number | null> {
  const { data } = await stripe.prices.list({
    active: true, lookup_keys: ["nextgen_trial_once"], expand: ["data.product"],
  })
  const trial = data.length === 1 ? parseCatalogPrice(data[0]) : null
  return trial ? trialPriceDollars([trial]) : null
}

// The lookup key is authoritative: transferring it to a new Stripe price
// updates future checkouts without altering the price on existing subscriptions.
export function parseCatalogPrice(price: Stripe.Price): SubscriptionCatalogPrice | null {
  const key = price.lookup_key ?? ""
  const product = price.product
  if (!price.active || price.currency !== "usd" || !Number.isSafeInteger(price.unit_amount) || !price.unit_amount || price.unit_amount < 1) return null
  if (typeof product === "string" || product.deleted || !product.active || product.metadata.nextgen_catalog !== "1") return null
  if (price.metadata.nextgen_catalog !== "1") return null

  if (key === "nextgen_trial_once") {
    if (price.type !== "one_time" || product.metadata.nextgen_product_key !== "trial") return null
    return { key, priceId: price.id, style: "cinematic", videosPerMonth: 1, billingMonths: 0, amountCents: price.unit_amount, currency: "usd" }
  }
  const match = /^nextgen_(presenter|cinematic)_(\d+)_(monthly|quarterly|yearly)$/.exec(key)
  if (!match || price.type !== "recurring" || !price.recurring) return null
  const style = match[1] as "presenter" | "cinematic"
  const videosPerMonth = Number(match[2])
  const billingMonths = ({ monthly: 1, quarterly: 3, yearly: 12 } as const)[match[3] as "monthly" | "quarterly" | "yearly"]
  if (!Number.isSafeInteger(videosPerMonth) || videosPerMonth < 1 || videosPerMonth > 1000) return null
  if (price.recurring.interval !== "month" || price.recurring.interval_count !== billingMonths) return null
  if (product.metadata.nextgen_product_key !== `${style}-${videosPerMonth}` ||
      price.metadata.nextgen_product_key !== `${style}-${videosPerMonth}` ||
      price.metadata.style !== style || Number(price.metadata.videos_per_month) !== videosPerMonth ||
      Number(price.metadata.billing_months) !== billingMonths) return null
  return { key, priceId: price.id, style, videosPerMonth, billingMonths, amountCents: price.unit_amount, currency: "usd" }
}

export async function readSubscriptionCatalog(stripe: Stripe): Promise<SubscriptionCatalogPrice[]> {
  const result: SubscriptionCatalogPrice[] = []
  for await (const price of stripe.prices.list({ active: true, limit: 100, expand: ["data.product"] })) {
    const item = parseCatalogPrice(price)
    if (item) result.push(item)
  }
  const unique = new Set(result.map((item) => item.key))
  if (unique.size !== result.length) throw new Error("duplicate_catalog_lookup_key")
  return result.sort((a, b) => a.style.localeCompare(b.style) || a.videosPerMonth - b.videosPerMonth || a.billingMonths - b.billingMonths)
}
