export type InvoicePlanLine = {
  priceId: string
  style: "presenter" | "cinematic"
  videosPerMonth: number
  billingMonths: 1 | 3 | 12
  amount: number
  proration: boolean
  periodStart: number
  periodEnd: number
}

export type InvoiceGrant = {
  priceId: string
  style: "presenter" | "cinematic"
  quantity: number
  periodStart: number
  periodEnd: number
}

/** Calculate video entitlements from verified Stripe invoice lines, never from the browser. */
export function subscriptionGrantForInvoice(
  reason: string | null,
  lines: readonly InvoicePlanLine[]
): InvoiceGrant | null {
  for (const line of lines) {
    if (!Number.isSafeInteger(line.videosPerMonth) || line.videosPerMonth < 1 ||
        ![1, 3, 12].includes(line.billingMonths) ||
        !Number.isSafeInteger(line.periodStart) || !Number.isSafeInteger(line.periodEnd) ||
        line.periodEnd <= line.periodStart || !Number.isSafeInteger(line.amount)) {
      throw new Error("invalid_subscription_invoice_line")
    }
  }
  if (reason === "subscription_create" || reason === "subscription_cycle") {
    const candidates = lines.filter((line) => !line.proration && line.amount >= 0)
    if (candidates.length !== 1) throw new Error("ambiguous_subscription_invoice")
    const line = candidates[0]
    return { priceId: line.priceId, style: line.style, quantity: line.videosPerMonth * line.billingMonths, periodStart: line.periodStart, periodEnd: line.periodEnd }
  }
  if (reason === "subscription_update") {
    const previous = lines.filter((line) => line.proration && line.amount < 0)
    const next = lines.filter((line) => line.proration && line.amount > 0)
    if (previous.length !== 1 || next.length !== 1) throw new Error("ambiguous_subscription_change")
    const oldPlan = previous[0]
    const newPlan = next[0]
    if (oldPlan.style !== newPlan.style || oldPlan.billingMonths !== newPlan.billingMonths) {
      throw new Error("cross_style_or_term_change_requires_review")
    }
    const difference = (newPlan.videosPerMonth - oldPlan.videosPerMonth) * newPlan.billingMonths
    if (difference <= 0) return null
    return { priceId: newPlan.priceId, style: newPlan.style, quantity: difference, periodStart: newPlan.periodStart, periodEnd: newPlan.periodEnd }
  }
  return null
}
