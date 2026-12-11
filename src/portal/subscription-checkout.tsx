import { useEffect, useState } from "react"
import { useSearchParams } from "react-router"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getSupabaseClient } from "@/lib/supabase"
import type { SubscriptionCatalogPrice } from "../../api/_lib/stripe-catalog"
import { CHECKOUT_AGREEMENT, CHECKOUT_SCRIPTS, CHECKOUT_RENEWAL_CONSENT, renewalDisclosure, trialDisclosure } from "../../api/_lib/subscription-disclosures"
import { usePortal } from "./demo"

async function token() {
  const { data } = await getSupabaseClient()?.auth.getSession() ?? { data: { session: null } }
  return data.session?.access_token ?? ""
}

export function SubscriptionCheckoutPage() {
  const { t, href, locale } = usePortal()
  const [query] = useSearchParams()
  const [prices, setPrices] = useState<SubscriptionCatalogPrice[]>([])
  const [selected, setSelected] = useState("")
  const [agreement, setAgreement] = useState(false)
  const [scripts, setScripts] = useState(false)
  const [autoRenewal, setAutoRenewal] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [paymentState, setPaymentState] = useState<"pending" | "complete" | "expired" | "error">("pending")
  const sessionId = query.get("subscription_session")
  const price = prices.find((p) => p.key === selected)

  useEffect(() => {
    let active = true
    fetch("/api/catalog/subscriptions", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("catalog")
      return response.json() as Promise<{ prices: SubscriptionCatalogPrice[] }>
    }).then(({ prices: loaded }) => {
      if (!active || !Array.isArray(loaded)) return
      setPrices(loaded)
      const requested = query.get("plan") ?? ""
      const match = loaded.find((item) => {
        const slug = item.key.replace(/^nextgen_/, "").replaceAll("_", "-")
        return item.key === requested || slug === requested || slug === `${requested}-monthly` || (requested === "trial" && item.billingMonths === 0)
      })
      setSelected(match?.key ?? loaded.find((item) => item.key === "nextgen_presenter_4_monthly")?.key ?? loaded[0]?.key ?? "")
    }).catch(() => { if (active) setError("catalog") })
    return () => { active = false }
  }, [query])

  useEffect(() => {
    if (!sessionId) return
    let active = true
    let timer = 0
    const check = async () => {
      try {
        const access = await token()
        if (!access) { if (active) setPaymentState("error"); return }
        const response = await fetch(`/api/stripe/subscription-status?session=${encodeURIComponent(sessionId)}`, { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" })
        if (!response.ok) throw new Error("status")
        const result = await response.json() as { state: "pending" | "complete" | "expired" }
        if (!active) return
        setPaymentState(result.state)
        if (result.state === "pending") timer = window.setTimeout(() => void check(), 3000)
      } catch { if (active) setPaymentState("error") }
    }
    void check()
    return () => { active = false; window.clearTimeout(timer) }
  }, [sessionId])

  async function startCheckout() {
    if (!price) return
    setBusy(true); setError("")
    try {
      const access = await token()
      if (!access) { setError("signin"); return }
      const returnTo = query.get("returnTo") ?? ""
      if (returnTo.startsWith(`/${locale}/`) && !returnTo.startsWith(`/${locale}//`)) window.sessionStorage.setItem("nextgen_subscription_return", returnTo)
      const response = await fetch("/api/stripe/subscription-checkout", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${access}` },
        body: JSON.stringify({ lookupKey: price.key, priceId: price.priceId, amountCents: price.amountCents, locale, consents: { agreement, scripts, autoRenewal } }),
      })
      const payload = await response.json() as { url?: string; error?: string }
      if (!response.ok || !payload.url) { setError(payload.error ?? "unavailable"); return }
      window.location.assign(payload.url)
    } catch { setError("unavailable") } finally { setBusy(false) }
  }

  if (sessionId) return <main className="mx-auto max-w-2xl p-6"><Card><CardHeader><CardTitle>{t("支付状态", "Payment status")}</CardTitle></CardHeader><CardContent className="space-y-4"><p role="status">{paymentState === "complete" ? t("付款和额度发放已确认。", "Payment and credits confirmed.") : paymentState === "pending" ? t("正在确认付款与额度，请稍候……", "Confirming payment and credits…") : paymentState === "expired" ? t("支付链接已过期，请重新选择套餐。", "The payment link expired. Please choose a plan again.") : t("暂时无法确认支付状态，请登录后重试或联系支持。", "We could not confirm your payment. Please sign in and retry or contact support.")}</p><Button asChild><a href={paymentState === "complete" ? window.sessionStorage.getItem("nextgen_subscription_return") || href("workspace") : href("checkout")}>{paymentState === "complete" ? t("返回工作台", "Continue") : t("返回", "Back")}</a></Button></CardContent></Card></main>

  return <main className="mx-auto max-w-4xl space-y-6 p-6">
    <div><h1 className="text-2xl font-semibold">{t("选择套餐", "Choose your plan")}</h1><p className="mt-2 text-sm text-muted-foreground">{t("价格由 Stripe 实时提供，订阅在每个周期自动续费。", "Prices are provided by Stripe. Plans renew each billing term.")}</p></div>
    {query.get("quote") && <p role="alert">{t("定制报价暂不支持此结算流程，请联系团队。", "Custom quotes are not available in this checkout. Please contact the team.")}</p>}
    <div className="grid gap-3 sm:grid-cols-2">{prices.map((item) => <button key={item.key} type="button" onClick={() => { setSelected(item.key); setAgreement(false); setScripts(false); setAutoRenewal(false) }} className={`rounded-xl border p-4 text-left ${selected === item.key ? "border-primary ring-2 ring-primary" : "border-border"}`} aria-pressed={selected === item.key}>
      <span className="font-semibold">{item.billingMonths === 0 ? t("电影版体验", "Cinematic trial") : `${item.style === "presenter" ? t("标准版", "Standard") : t("电影版", "Cinematic")} · ${item.videosPerMonth} ${t("条/月", "videos/month")}`}</span><br />
      <span>${(item.amountCents / 100).toFixed(2)} {item.billingMonths === 0 ? t("一次性", "one time") : item.billingMonths === 1 ? t("每月", "/ month") : item.billingMonths === 3 ? t("每季度", "/ quarter") : t("每年", "/ year")}</span>
    </button>)}</div>
    {price && <Card><CardHeader><CardTitle>{t("订单确认", "Order summary")}</CardTitle></CardHeader><CardContent className="space-y-4 text-sm leading-relaxed">
      <p>{price.billingMonths ? `${t("每周期额度", "Credits per billing term")}: ${price.videosPerMonth * price.billingMonths}. ${t("每条包含 60 秒，超出每 30 秒或不足 30 秒加收 $10；从开始制作起 24 小时内交付，不包含修改。", "Up to 60 seconds per video; $10 per additional 30 seconds or part. Delivery within 24 hours from Production Start. No revisions.")}` : trialDisclosure(price.amountCents)}</p>
      {price.billingMonths > 0 && <p>{renewalDisclosure(price.billingMonths, price.amountCents)}</p>}
      <p>{t("首次收费及下次续费日期以 Stripe 结账页面和付款确认信息为准。", "The first charge and renewal dates are shown by Stripe at checkout and in the payment confirmation.")}</p>
      <p><a className="underline" href={href("terms")} target="_blank" rel="noreferrer">Customer Agreement</a> · <a className="underline" href={href("privacy")} target="_blank" rel="noreferrer">Privacy Policy</a> · <a className="underline" href={href("refund-policy")} target="_blank" rel="noreferrer">Billing, Cancellation and Refund Policy</a></p>
      <label className="flex items-start gap-3"><input type="checkbox" checked={agreement} onChange={(event) => setAgreement(event.target.checked)} className="mt-1" /><span>{CHECKOUT_AGREEMENT}</span></label>
      {price.billingMonths > 0 && <label className="flex items-start gap-3"><input type="checkbox" checked={autoRenewal} onChange={(event) => setAutoRenewal(event.target.checked)} className="mt-1" /><span>{CHECKOUT_RENEWAL_CONSENT}</span></label>}
      <label className="flex items-start gap-3"><input type="checkbox" checked={scripts} onChange={(event) => setScripts(event.target.checked)} className="mt-1" /><span>{CHECKOUT_SCRIPTS}</span></label>
      {error && <p role="alert" className="text-destructive">{error === "signin" ? t("请先登录后继续。", "Please sign in to continue.") : error === "price_changed" ? t("价格已变化，请刷新页面后重新确认。", "The price changed. Refresh and review it again.") : error === "existing_subscription" ? t("已有有效订阅，请在账单页面管理。", "You already have an active subscription. Manage it in Billing.") : error === "trial_ineligible" ? t("此账户不符合体验套餐购买条件。", "This account is not eligible for the trial.") : error === "checkout_in_progress" ? t("已有正在进行的结账，请完成支付或稍后再试。", "A checkout is already in progress. Complete it or try again later.") : t("暂时无法开始结账，请稍后重试。", "Checkout is unavailable. Please try again later.")}</p>}
      {error === "signin" && <a className="underline" href={href("auth")}>{t("登录", "Sign in")}</a>}
      <Button disabled={busy || !agreement || !scripts || (price.billingMonths > 0 && !autoRenewal) || Boolean(query.get("quote"))} onClick={() => void startCheckout()}>{busy ? t("正在打开支付页面…", "Opening checkout…") : t("前往安全支付", "Continue to secure checkout")}</Button>
    </CardContent></Card>}
    {error === "catalog" && <p role="alert">{t("无法读取套餐价格，请稍后重试。", "Could not load prices. Please try again later.")}</p>}
  </main>
}
