import { useEffect, useState } from "react"
import { trialPriceDollars } from "../../api/_lib/stripe-catalog"

// undefined while loading, null if the Stripe offer is unavailable.
export function useTrialPrice() {
  const [price, setPrice] = useState<number | null>()
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      const response = await fetch("/api/catalog/subscriptions", { cache: "no-store", signal })
      if (!response.ok) return null
      const { prices } = await response.json()
      return Array.isArray(prices) ? trialPriceDollars(prices) : null
    }
    void load().catch(() => null).then(value => {
      if (!signal.aborted) setPrice(value)
    })
    return () => controller.abort()
  }, [])
  return price
}
