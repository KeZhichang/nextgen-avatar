import type { SubscriptionCatalogPrice } from "./stripe-catalog.js"

// The customer site displays a monthly equivalent, but checkout charges the full term.
export function marketingPricing(prices: SubscriptionCatalogPrice[]) {
  const amounts = new Map(prices.map(p => [p.key, p.amountCents]))
  if (amounts.size !== prices.length) throw new Error("duplicate_price")
  function dollars(key: string) {
    const cents = amounts.get(key)
    if (!cents || !Number.isSafeInteger(cents) || cents < 1) throw new Error("missing_price")
    return cents / 100
  }
  const trial = dollars("nextgen_trial_once")
  const plans: { id: string; zh: string; en: string; price: number; renewal: number | null; count: number }[] = [
    { id: "trial", zh: "电影版体验", en: "Trial video", price: trial, renewal: null, count: 1 },
  ]
  function tiers(style: "presenter" | "cinematic") {
    return [4, 8, 12].map(videos => {
      const rates = { monthly: 0, quarterly: 0, yearly: 0 }
      for (const [term, months] of [["monthly", 1], ["quarterly", 3], ["yearly", 12]] as const) {
        const price = dollars(`nextgen_${style}_${videos}_${term}`)
        rates[term] = price / months
        const id = `${style}-${videos}${months === 1 ? "" : "-" + term}`
        const standard = style === "presenter"
        plans.push({ id, price, renewal: price, count: videos * months,
          zh: `${standard ? "标准版" : "电影版"} · ${videos} 条/月`,
          en: `${standard ? "Standard" : "Cinematic"} · ${videos} videos/month`,
        })
      }
      return { videos, rates }
    })
  }
  const presenter = tiers("presenter")
  const cinematic = tiers("cinematic")
  return {
    pricing: { trial, plans: { presenter, cinematic }, includedRuntimeSeconds: 60, extraSeconds: 30, extraTime: 10 },
    plans,
    addons: [{ id: "duration", zh: "延长 30 秒", en: "Extra 30 seconds", price: 10 }],
  }
}
