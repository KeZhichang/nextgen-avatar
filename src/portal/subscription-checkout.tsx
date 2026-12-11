import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router"
import { LayoutGroup, motion } from "motion/react"
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
} from "lucide-react"
import { cn } from "cn"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { getSupabaseClient } from "@/lib/supabase"
import type { SubscriptionCatalogPrice } from "../../api/_lib/stripe-catalog"
import {
  CHECKOUT_AGREEMENT,
  CHECKOUT_RENEWAL_CONSENT,
  CHECKOUT_SCRIPTS,
  renewalDisclosure,
  trialDisclosure,
} from "../../api/_lib/subscription-disclosures"
import { formatDollars, useDemo, usePortal } from "./demo"
import { BackLink, PageWidth, TopBar } from "./layout"
import { LegalCheckboxRow, LegalDocLink, LegalFooter } from "./legal/legal-components"
import { AppMorphIcon, checkoutPlanMorphIcons } from "./morph-icons"

type StyleKind = "presenter" | "cinematic"
type BillingMonths = 1 | 3 | 12

const springTransition = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.88,
}

async function readAccessToken() {
  const { data } =
    (await getSupabaseClient()?.auth.getSession()) ?? { data: { session: null } }
  return data.session?.access_token ?? ""
}

function matchRequestedCatalogItem(
  loaded: SubscriptionCatalogPrice[],
  requested: string
): SubscriptionCatalogPrice | undefined {
  const normalized = requested.trim().toLowerCase()
  if (!normalized) return undefined
  return loaded.find((item) => {
    const slug = item.key.replace(/^nextgen_/, "").replaceAll("_", "-")
    return (
      item.key.toLowerCase() === normalized ||
      slug === normalized ||
      slug === `${normalized}-monthly` ||
      (normalized === "trial" && item.billingMonths === 0)
    )
  })
}

export function SubscriptionCheckoutPage() {
  const { t, zh, href, locale } = usePortal()
  const { data, authUser } = useDemo()
  const [query] = useSearchParams()

  const [prices, setPrices] = useState<SubscriptionCatalogPrice[]>([])
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState(false)
  const [reloadNonce, setReloadNonce] = useState(0)

  const [selected, setSelected] = useState("")
  const [preferredStyle, setPreferredStyle] = useState<StyleKind>("presenter")
  const [billingMonths, setBillingMonths] = useState<BillingMonths>(1)

  const [agreement, setAgreement] = useState(false)
  const [scripts, setScripts] = useState(false)
  const [autoRenewal, setAutoRenewal] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const sessionId = query.get("subscription_session")
  const cancelledCheckout = query.get("subscription_cancelled") === "1"
  const quoteParam = query.get("quote")
  const requestedPlan = query.get("plan") ?? ""

  const [paymentState, setPaymentState] = useState<
    "pending" | "complete" | "expired" | "error"
  >("pending")

  const price = prices.find((item) => item.key === selected)
  const accountEmail = data.account.email || authUser?.email || ""

  useEffect(() => {
    let active = true
    fetch("/api/catalog/subscriptions", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("catalog")
        return response.json() as Promise<{ prices: SubscriptionCatalogPrice[] }>
      })
      .then(({ prices: loaded }) => {
        if (!active || !Array.isArray(loaded)) return
        setPrices(loaded)
        setCatalogError(false)
        setCatalogLoading(false)

        const matched = matchRequestedCatalogItem(loaded, requestedPlan)
        const initial =
          matched ??
          loaded.find((item) => item.key === "nextgen_presenter_4_monthly") ??
          loaded[0]

        if (initial) {
          setSelected(initial.key)
          setPreferredStyle(initial.style)
          if (
            initial.billingMonths === 1 ||
            initial.billingMonths === 3 ||
            initial.billingMonths === 12
          ) {
            setBillingMonths(initial.billingMonths)
          }
        }
      })
      .catch(() => {
        if (!active) return
        setCatalogError(true)
        setCatalogLoading(false)
      })
    return () => {
      active = false
    }
  }, [requestedPlan, reloadNonce])

  useEffect(() => {
    if (!sessionId) return
    let active = true
    let timer = 0
    const check = async () => {
      try {
        const access = await readAccessToken()
        if (!access) {
          if (active) setPaymentState("error")
          return
        }
        const response = await fetch(
          `/api/stripe/subscription-status?session=${encodeURIComponent(sessionId)}`,
          {
            headers: { Authorization: `Bearer ${access}` },
            cache: "no-store",
          }
        )
        if (!response.ok) throw new Error("status")
        const result = (await response.json()) as {
          state: "pending" | "complete" | "expired"
        }
        if (!active) return
        setPaymentState(result.state)
        if (result.state === "pending") {
          timer = window.setTimeout(() => void check(), 3000)
        }
      } catch {
        if (active) setPaymentState("error")
      }
    }
    void check()
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [sessionId])

  function resetConsentsAndErrors() {
    setAgreement(false)
    setScripts(false)
    setAutoRenewal(false)
    setError("")
  }

  function selectPlanKey(nextKey: string) {
    setSelected(nextKey)
    const found = prices.find((item) => item.key === nextKey)
    if (found && found.billingMonths > 0) {
      setPreferredStyle(found.style)
      if (
        found.billingMonths === 1 ||
        found.billingMonths === 3 ||
        found.billingMonths === 12
      ) {
        setBillingMonths(found.billingMonths)
      }
    }
    resetConsentsAndErrors()
  }

  function selectStyle(nextStyle: StyleKind) {
    setPreferredStyle(nextStyle)
    const currentCount = price && price.billingMonths > 0 ? price.videosPerMonth : 4
    const target =
      prices.find(
        (item) =>
          item.style === nextStyle &&
          item.billingMonths === billingMonths &&
          item.videosPerMonth === currentCount
      ) ??
      prices.find(
        (item) =>
          item.style === nextStyle && item.billingMonths === billingMonths
      ) ??
      prices.find((item) => item.style === nextStyle && item.billingMonths > 0)

    if (target) {
      setSelected(target.key)
    }
    resetConsentsAndErrors()
  }

  function selectBilling(nextMonths: BillingMonths) {
    setBillingMonths(nextMonths)
    const targetStyle =
      price && price.billingMonths > 0 ? price.style : preferredStyle
    const currentCount = price && price.billingMonths > 0 ? price.videosPerMonth : 4
    const target =
      prices.find(
        (item) =>
          item.style === targetStyle &&
          item.billingMonths === nextMonths &&
          item.videosPerMonth === currentCount
      ) ??
      prices.find(
        (item) =>
          item.style === targetStyle && item.billingMonths === nextMonths
      )
    if (target) {
      setSelected(target.key)
    }
    resetConsentsAndErrors()
  }

  async function startCheckout() {
    if (!price || busy) return
    setBusy(true)
    setError("")
    try {
      const access = await readAccessToken()
      if (!access) {
        setError("signin")
        return
      }
      const returnTo = query.get("returnTo") ?? ""
      if (
        returnTo.startsWith(`/${locale}/`) &&
        !returnTo.startsWith(`/${locale}//`)
      ) {
        window.sessionStorage.setItem("nextgen_subscription_return", returnTo)
      }
      const response = await fetch("/api/stripe/subscription-checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${access}`,
        },
        body: JSON.stringify({
          lookupKey: price.key,
          priceId: price.priceId,
          amountCents: price.amountCents,
          locale,
          consents: { agreement, scripts, autoRenewal },
        }),
      })
      const payload = (await response.json().catch(() => ({}))) as {
        url?: string
        error?: string
      }
      if (!response.ok || !payload.url) {
        setError(payload.error ?? "unavailable")
        return
      }
      window.location.assign(payload.url)
    } catch {
      setError("unavailable")
    } finally {
      setBusy(false)
    }
  }

  if (sessionId) {
    const returnTarget =
      paymentState === "complete"
        ? window.sessionStorage.getItem("nextgen_subscription_return")
        : null

    return (
      <>
        <TopBar title={t("支付结果确认", "Payment status")}>
          <BackLink to={href("workspace")}>
            {t("返回工作台", "Back to workspace")}
          </BackLink>
          {accountEmail && (
            <span className="hidden text-xs text-muted-foreground lg:inline">
              {accountEmail}
            </span>
          )}
        </TopBar>
        <PageWidth className="max-w-2xl">
          <Card className="shadow-xs">
            <CardHeader className="border-b pb-4">
              <CardTitle className="text-base font-semibold">
                <h1>{t("Stripe 支付确认", "Stripe payment confirmation")}</h1>
              </CardTitle>
              <CardDescription className="text-xs">
                {t(
                  "系统正在同步您的付款记录与可用视频额度。",
                  "Syncing your payment record and video credits."
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 pt-5">
              {paymentState === "complete" ? (
                <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-950">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-emerald-600"
                    />
                    <div className="flex flex-col gap-1">
                      <strong className="text-sm font-semibold">
                        {t(
                          "付款和额度发放已确认",
                          "Payment and credits confirmed"
                        )}
                      </strong>
                      <p className="text-xs leading-relaxed text-emerald-900/85">
                        {t(
                          "对应周期的视频制作额度已自动入账，您现在可以开始创建视频或前往工作台查看账单记录。",
                          "Your credits for this billing term are now available. Start a video or open your workspace."
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    {returnTarget ? (
                      <Button asChild size="sm">
                        <Link to={returnTarget} replace>
                          {t("继续创建视频", "Continue creating your video")}
                        </Link>
                      </Button>
                    ) : (
                      <Button asChild size="sm">
                        <Link to={href("create")} replace>
                          {t("立即创建视频", "Create a video")}
                        </Link>
                      </Button>
                    )}
                    <Button asChild size="sm" variant="outline">
                      <Link to={href("workspace")} replace>
                        {t("前往工作台", "Go to workspace")}
                      </Link>
                    </Button>
                  </div>
                </div>
              ) : paymentState === "pending" ? (
                <div
                  role="status"
                  className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm"
                >
                  <Spinner className="size-4 shrink-0" />
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium text-foreground">
                      {t(
                        "正在确认付款与额度，请稍候…",
                        "Confirming payment and credits…"
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t(
                        "通常在几秒内自动完成，请勿关闭当前页面。",
                        "This usually finishes within a few seconds."
                      )}
                    </span>
                  </div>
                </div>
              ) : (
                <Alert variant="destructive">
                  <AlertCircle aria-hidden="true" />
                  <AlertTitle>
                    {paymentState === "expired"
                      ? t("支付链接已过期", "Payment session expired")
                      : t("暂时无法确认支付状态", "Could not confirm payment")}
                  </AlertTitle>
                  <AlertDescription className="flex flex-col gap-3">
                    <span>
                      {paymentState === "expired"
                        ? t(
                            "本次 Stripe 结账会话已超时，尚未产生扣款，请返回重新选择套餐。",
                            "This Stripe checkout session expired before completion. Please choose a plan again."
                          )
                        : t(
                            "请确认当前已登录原下单账号后刷新重试；如已扣款请前往工作台或联系支持。",
                            "Please make sure you are signed in with the purchasing account and retry, or contact support."
                          )}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link to={href("checkout")}>
                          {t("返回套餐页", "Back to checkout")}
                        </Link>
                      </Button>
                      <Button asChild size="sm" variant="ghost">
                        <Link to={href("workspace")}>
                          {t("查看工作台", "Workspace")}
                        </Link>
                      </Button>
                    </div>
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </PageWidth>
        <LegalFooter />
      </>
    )
  }

  const trialPrice = prices.find((item) => item.billingMonths === 0)
  const recurringPrices = prices.filter((item) => item.billingMonths > 0)

  const activeStyle: StyleKind =
    price && price.billingMonths > 0 ? price.style : preferredStyle

  const familyMeta: Record<
    StyleKind,
    {
      shortLabel: string
      title: string
      summary: string
      morph: { idle: typeof checkoutPlanMorphIcons.presenter.idle; active: typeof checkoutPlanMorphIcons.presenter.active }
    }
  > = {
    presenter: {
      shortLabel: t("标准口播", "Standard"),
      title: t("AI 标准口播", "AI Presenter"),
      summary: t(
        "单机位自然口播 · 适合科普与日常更新",
        "Single-angle delivery · Ideal for explainers & updates"
      ),
      morph: checkoutPlanMorphIcons.presenter,
    },
    cinematic: {
      shortLabel: t("电影口播", "Cinematic"),
      title: t("AI 电影口播", "AI Cinematic"),
      summary: t(
        "多场景电影运镜 · 适合广告与品牌发布",
        "Multi-scene cinematography · Built for launches & ads"
      ),
      morph: checkoutPlanMorphIcons.cinematic,
    },
  }

  const stylePool = recurringPrices.filter((item) => item.style === activeStyle)
  const lowestPerVideoDollars =
    stylePool.length > 0
      ? Math.min(
          ...stylePool.map(
            (item) => item.amountCents / 100 / (item.videosPerMonth * item.billingMonths)
          )
        )
      : 0

  const tierItems = stylePool
    .filter((item) => item.billingMonths === billingMonths)
    .sort((a, b) => a.videosPerMonth - b.videosPerMonth)

  function getMonthlyBaseline(item: SubscriptionCatalogPrice) {
    return recurringPrices.find(
      (candidate) =>
        candidate.style === item.style &&
        candidate.videosPerMonth === item.videosPerMonth &&
        candidate.billingMonths === 1
    )
  }

  function getCycleSavingCents(item: SubscriptionCatalogPrice) {
    if (item.billingMonths <= 1) return 0
    const base = getMonthlyBaseline(item)
    if (!base) return 0
    return Math.max(0, base.amountCents * item.billingMonths - item.amountCents)
  }

  const maxYearlySavingCents = stylePool
    .filter((item) => item.billingMonths === 12)
    .reduce((max, item) => Math.max(max, getCycleSavingCents(item)), 0)

  const maxQuarterlySavingCents = stylePool
    .filter((item) => item.billingMonths === 3)
    .reduce((max, item) => Math.max(max, getCycleSavingCents(item)), 0)

  const billingOptions: {
    months: BillingMonths
    label: string
    badge?: string
  }[] = [
    { months: 1, label: t("按月订阅", "Monthly") },
    {
      months: 3,
      label: t("按季订阅", "Quarterly"),
      badge:
        maxQuarterlySavingCents > 0
          ? t("省 3 个月锁价", "Save")
          : undefined,
    },
    {
      months: 12,
      label: t("按年订阅", "Annual"),
      badge:
        maxYearlySavingCents > 0
          ? t(
              `省至 ${formatDollars(Math.round(maxYearlySavingCents / 100))}`,
              `Save up to ${formatDollars(Math.round(maxYearlySavingCents / 100))}`
            )
          : t("年付优惠", "Best value"),
    },
  ]

  const isTrialSelected = Boolean(price && price.billingMonths === 0)
  const selectedCredits = price
    ? price.billingMonths === 0
      ? 1
      : price.videosPerMonth * price.billingMonths
    : 0
  const selectedSavingCents = price ? getCycleSavingCents(price) : 0
  const selectedBaselineCents =
    price && price.billingMonths > 1
      ? (getMonthlyBaseline(price)?.amountCents ?? 0) * price.billingMonths
      : 0
  const canSubmit =
    Boolean(price) &&
    !busy &&
    !quoteParam &&
    agreement &&
    scripts &&
    (isTrialSelected || autoRenewal)

  function billingUnitLabel(months: number) {
    if (months === 0) return t("一次性", "One-time")
    if (months === 1) return t("/ 月", "/ mo")
    if (months === 3) return t("/ 季（每 3 个月）", "/ quarter (3 mo)")
    return t("/ 年（每 12 个月）", "/ year (12 mo)")
  }

  function selectedPlanTitle(item: SubscriptionCatalogPrice) {
    if (item.billingMonths === 0) {
      return t("电影版新客体验单（1 条）", "Cinematic Trial (1 video)")
    }
    const styleName =
      item.style === "presenter"
        ? t("AI 标准口播", "AI Standard")
        : t("AI 电影口播", "AI Cinematic")
    const cycleName =
      item.billingMonths === 1
        ? t("月付", "Monthly")
        : item.billingMonths === 3
          ? t("季付", "Quarterly")
          : t("年付", "Annual")
    return `${styleName} · ${item.videosPerMonth} ${t("条/月", "videos/mo")}（${cycleName}）`
  }

  function renderErrorText(code: string) {
    if (code === "signin") {
      return t("请先登录后继续支付。", "Please sign in to continue.")
    }
    if (code === "price_changed") {
      return t(
        "Stripe 目录价格刚发生变更，请刷新页面核对最新金额后重试。",
        "The Stripe catalog price just updated. Refresh the page and review again."
      )
    }
    if (code === "existing_subscription") {
      return t(
        "当前账户已有生效中的订阅；如需升级或调整档位，请前往工作台「管理订阅」操作。",
        "You already have an active subscription. Manage upgrades or billing in Workspace."
      )
    }
    if (code === "trial_ineligible") {
      return t(
        "体验单仅限新客首次购买一次，当前账户不符合购买条件。",
        "The one-time trial is limited to new customers (one per account)."
      )
    }
    if (code === "checkout_in_progress") {
      return t(
        "当前已有未完成的结账会话，请先完成支付或等待几分钟后再试。",
        "A checkout session is already in progress. Complete it or try again shortly."
      )
    }
    return t(
      "暂时无法创建 Stripe 结账会话，请稍后重试或联系客户支持。",
      "Checkout is temporarily unavailable. Please try again later."
    )
  }

  return (
    <>
      <TopBar title={t("套餐确认与支付 (USD)", "Package & payment (USD)")}>
        <BackLink to={href("workspace")}>
          {t("返回工作台", "Back to workspace")}
        </BackLink>
        {accountEmail && (
          <span className="hidden text-xs text-muted-foreground lg:inline">
            {accountEmail}
          </span>
        )}
      </TopBar>

      <PageWidth className="grid max-w-6xl items-start gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Left: Editorial SaaS Package Configurator */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {quoteParam && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden="true" />
              <AlertTitle>
                {t("定制报价暂不走自助订阅通道", "Custom quote checkout unavailable")}
              </AlertTitle>
              <AlertDescription>
                {t(
                  "定制报价（Quote）需由团队单独开票处理，不可与标准自动续费订阅混用，请联系支持或制作团队。",
                  "Custom quotes are handled separately by our studio team and are not available in self-serve subscription checkout."
                )}
              </AlertDescription>
            </Alert>
          )}

          {cancelledCheckout && (
            <Alert className="border-amber-300/70 bg-amber-50/70 text-amber-950">
              <AlertCircle aria-hidden="true" className="text-amber-700" />
              <AlertTitle>
                {t("上次结账未完成", "Previous checkout was cancelled")}
              </AlertTitle>
              <AlertDescription className="text-amber-900/90">
                {t(
                  "您取消了 Stripe 托管支付页面，尚未发生扣款。可调整下方方案后重新前往支付。",
                  "You left Stripe Checkout before paying and were not charged. Adjust your plan below and try again."
                )}
              </AlertDescription>
            </Alert>
          )}

          {catalogError && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden="true" />
              <AlertTitle>
                {t("无法加载 Stripe 实时价格", "Could not load live Stripe catalog")}
              </AlertTitle>
              <AlertDescription className="flex flex-col gap-3">
                <span>
                  {t(
                    "请检查网络连接或服务端 Stripe 配置后刷新重试。",
                    "Please check your connection or Stripe configuration and retry."
                  )}
                </span>
                <div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCatalogLoading(true)
                      setCatalogError(false)
                      setReloadNonce((n) => n + 1)
                    }}
                  >
                    <RefreshCw data-icon="inline-start" aria-hidden="true" />
                    {t("重新读取价格", "Reload prices")}
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}

          <Card className="shadow-xs">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b pb-4">
              <div className="flex flex-col gap-0.5">
                <CardTitle className="text-base font-semibold">
                  <h1>
                    {t("配置您的制作套餐", "Configure your package")}
                  </h1>
                </CardTitle>
                <CardDescription className="text-xs">
                  {t(
                    "价格由 Stripe 实时同步 · 无建档费 · 1080P 成片 24 小时交付",
                    "Live Stripe pricing · No setup fee · 1080P delivery in 24h"
                  )}
                </CardDescription>
              </div>
              <Badge variant="secondary" className="font-medium">
                {isTrialSelected
                  ? t("一次性体验 · 不自动续费", "One-time · No renewal")
                  : t("按周期自动续费", "Auto-renewing plan")}
              </Badge>
            </CardHeader>

            <CardContent className="flex flex-col gap-6 pt-5">
              {catalogLoading ? (
                <div className="flex items-center justify-center gap-2.5 py-12 text-sm text-muted-foreground">
                  <Spinner className="size-4" />
                  <span>
                    {t("正在同步 Stripe 实时价目表…", "Loading live Stripe catalog…")}
                  </span>
                </div>
              ) : prices.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {t(
                    "当前环境暂未配置可用套餐，请联系支持。",
                    "No active plans are configured in this environment."
                  )}
                </p>
              ) : (
                <>
                  {/* Step 1: Production Style */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold tracking-wide text-muted-foreground uppercase">
                        {t("1. 选择制作风格", "1. Production style")}
                      </span>
                      <span className="text-muted-foreground">
                        {t("每条包含 60 秒时长", "Includes up to 60s per video")}
                      </span>
                    </div>

                    <LayoutGroup id="sub-checkout-style-tabs">
                      <div
                        role="tablist"
                        aria-label={t("制作风格", "Production style")}
                        className="grid grid-cols-2 gap-1 rounded-xl border border-border/70 bg-muted/55 p-1"
                      >
                        {(["presenter", "cinematic"] as const).map((styleKey) => {
                          const meta = familyMeta[styleKey]
                          const isActive =
                            !isTrialSelected && activeStyle === styleKey
                          return (
                            <button
                              key={styleKey}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              disabled={busy}
                              onClick={() => selectStyle(styleKey)}
                              className={cn(
                                "relative flex min-w-0 cursor-pointer items-center justify-center gap-2 rounded-lg px-2.5 py-2.5 text-sm font-semibold transition-colors duration-200",
                                isActive
                                  ? "text-foreground"
                                  : "text-muted-foreground hover:text-foreground",
                                busy && "cursor-not-allowed opacity-70"
                              )}
                            >
                              {isActive && (
                                <motion.span
                                  layoutId="sub-checkout-style-active-tab"
                                  aria-hidden="true"
                                  transition={springTransition}
                                  className="pointer-events-none absolute inset-0 z-0 rounded-lg border border-primary/25 bg-card shadow-xs"
                                />
                              )}
                              <AppMorphIcon
                                icon={
                                  isActive
                                    ? meta.morph.active
                                    : meta.morph.idle
                                }
                                size={15}
                                className={cn(
                                  "relative z-10 shrink-0 transition-colors",
                                  isActive
                                    ? "text-primary"
                                    : "text-muted-foreground"
                                )}
                                aria-hidden="true"
                              />
                              <span className="relative z-10 truncate whitespace-nowrap">
                                {meta.shortLabel}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </LayoutGroup>

                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-border/60 bg-muted/30 px-3.5 py-2.5 text-xs">
                      <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
                        <span className="shrink-0 font-semibold text-foreground">
                          {familyMeta[activeStyle].title}
                        </span>
                        <span
                          className="hidden text-muted-foreground/50 sm:inline"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="text-muted-foreground">
                          {familyMeta[activeStyle].summary}
                        </span>
                      </div>
                      {lowestPerVideoDollars > 0 && (
                        <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-primary tabular-nums">
                          {t("低至 ", "From ")}
                          {formatDollars(
                            Math.round(lowestPerVideoDollars * 100) / 100
                          )}
                          {t("/条", "/vid")}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Step 2: Billing Cycle & Tier Cards */}
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold tracking-wide text-muted-foreground uppercase">
                        {t("2. 选择计费周期与条数", "2. Billing term & quantity")}
                      </span>

                      <LayoutGroup id="sub-checkout-billing-toggle">
                        <div
                          role="radiogroup"
                          aria-label={t("计费周期", "Billing term")}
                          className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border/80 bg-muted/60 p-0.5"
                        >
                          {billingOptions.map((opt) => {
                            const active = billingMonths === opt.months
                            return (
                              <button
                                key={opt.months}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                disabled={busy}
                                onClick={() => selectBilling(opt.months)}
                                className={cn(
                                  "relative inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-200",
                                  active
                                    ? "text-foreground"
                                    : "text-muted-foreground hover:text-foreground",
                                  busy && "cursor-not-allowed opacity-70"
                                )}
                              >
                                {active && (
                                  <motion.span
                                    layoutId="sub-checkout-billing-pill"
                                    aria-hidden="true"
                                    transition={springTransition}
                                    className="pointer-events-none absolute inset-0 z-0 rounded-md bg-card shadow-xs"
                                  />
                                )}
                                <span className="relative z-10">{opt.label}</span>
                                {opt.badge && (
                                  <span className="relative z-10 rounded bg-brand-gold/25 px-1.5 py-0.5 text-[0.625rem] font-semibold text-accent-foreground">
                                    {opt.badge}
                                  </span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </LayoutGroup>
                    </div>

                    {tierItems.length > 0 && (
                      <LayoutGroup id={`sub-checkout-tier-${activeStyle}-${billingMonths}`}>
                        <div
                          className={cn(
                            "grid grid-cols-1 gap-3",
                            tierItems.length === 1
                              ? "sm:grid-cols-1"
                              : tierItems.length === 2
                                ? "sm:grid-cols-2"
                                : "sm:grid-cols-3"
                          )}
                        >
                          {tierItems.map((item) => {
                            const isSelected = selected === item.key
                            const totalCredits =
                              item.videosPerMonth * item.billingMonths
                            const perMonthDollars =
                              item.amountCents / 100 / item.billingMonths
                            const perVideoDollars =
                              item.amountCents / 100 / totalCredits
                            const monthlyBaseline = getMonthlyBaseline(item)
                            const savingCents = getCycleSavingCents(item)
                            const showPopular = item.videosPerMonth === 8

                            return (
                              <button
                                key={item.key}
                                type="button"
                                disabled={busy}
                                aria-pressed={isSelected}
                                onClick={() => selectPlanKey(item.key)}
                                className={cn(
                                  "relative flex min-w-0 cursor-pointer flex-col justify-between gap-3 rounded-xl border p-4 text-left transition-colors duration-200",
                                  isSelected
                                    ? "z-10 border-transparent bg-card"
                                    : "z-0 border-border bg-card hover:border-foreground/25 hover:bg-accent/25",
                                  busy && "cursor-not-allowed opacity-70"
                                )}
                              >
                                {isSelected && (
                                  <motion.span
                                    layoutId={`sub-checkout-tier-active-${activeStyle}-${billingMonths}`}
                                    aria-hidden="true"
                                    transition={springTransition}
                                    className="pointer-events-none absolute inset-0 z-0 rounded-xl border border-foreground/25 bg-accent/55 shadow-xs"
                                  />
                                )}

                                <div className="relative z-10 flex items-center justify-between gap-2">
                                  <span className="truncate text-sm font-semibold text-foreground">
                                    {t(
                                      `${item.videosPerMonth} 条 / 月`,
                                      `${item.videosPerMonth} videos/mo`
                                    )}
                                  </span>
                                  {showPopular && (
                                    <Badge
                                      variant="outline"
                                      className="shrink-0 border-brand-gold/50 bg-brand-gold/15 px-1.5 py-0 text-[0.625rem] text-amber-900"
                                    >
                                      {t("推荐", "Popular")}
                                    </Badge>
                                  )}
                                </div>

                                <div className="relative z-10 flex flex-col gap-1">
                                  <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums">
                                    <span className="font-mono text-2xl font-bold tracking-tight text-foreground">
                                      {formatDollars(
                                        Math.round(perMonthDollars * 100) / 100
                                      )}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                      {t("/月", "/mo")}
                                    </span>
                                    {monthlyBaseline &&
                                      item.billingMonths > 1 &&
                                      monthlyBaseline.amountCents >
                                        item.amountCents / item.billingMonths && (
                                        <span className="font-mono text-xs text-muted-foreground line-through">
                                          {formatDollars(
                                            monthlyBaseline.amountCents / 100
                                          )}
                                        </span>
                                      )}
                                  </div>
                                  <div className="flex flex-wrap items-center justify-between gap-1 text-[0.6875rem] tabular-nums">
                                    <span className="font-mono text-muted-foreground">
                                      {item.billingMonths === 1
                                        ? t(
                                            `每月扣款 ${formatDollars(item.amountCents / 100)}`,
                                            `Billed ${formatDollars(item.amountCents / 100)}/mo`
                                          )
                                        : item.billingMonths === 3
                                          ? t(
                                              `每季扣款 ${formatDollars(item.amountCents / 100)}`,
                                              `Billed ${formatDollars(item.amountCents / 100)}/qtr`
                                            )
                                          : t(
                                              `每年扣款 ${formatDollars(item.amountCents / 100)}`,
                                              `Billed ${formatDollars(item.amountCents / 100)}/yr`
                                            )}
                                    </span>
                                    {savingCents > 0 && (
                                      <span className="font-medium text-emerald-700">
                                        {t(
                                          `省 ${formatDollars(savingCents / 100)}`,
                                          `Save ${formatDollars(savingCents / 100)}`
                                        )}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="relative z-10 flex items-center justify-between gap-2 border-t border-border/60 pt-2 text-[0.6875rem] text-muted-foreground tabular-nums">
                                  <span className="truncate">
                                    {t(
                                      `本期共 ${totalCredits} 条`,
                                      `${totalCredits} credits / term`
                                    )}
                                  </span>
                                  <span className="shrink-0 whitespace-nowrap font-mono font-medium text-foreground tabular-nums">
                                    {formatDollars(
                                      Math.round(perVideoDollars * 100) / 100
                                    )}
                                    {t("/条", "/vid")}
                                  </span>
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      </LayoutGroup>
                    )}

                    {/* One-time Cinematic Trial Card */}
                    {trialPrice && (
                      <button
                        type="button"
                        disabled={busy}
                        aria-pressed={selected === trialPrice.key}
                        onClick={() => selectPlanKey(trialPrice.key)}
                        className={cn(
                          "relative flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors duration-200",
                          selected === trialPrice.key
                            ? "border-foreground/30 bg-accent/55 shadow-xs"
                            : "border-dashed border-border bg-muted/25 hover:border-foreground/25 hover:bg-accent/25",
                          busy && "cursor-not-allowed opacity-70"
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              "flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-200",
                              selected === trialPrice.key
                                ? "border-primary/30 bg-primary text-primary-foreground"
                                : "border-border bg-card text-primary"
                            )}
                          >
                            <AppMorphIcon
                              icon={
                                selected === trialPrice.key
                                  ? checkoutPlanMorphIcons.trial.active
                                  : checkoutPlanMorphIcons.trial.idle
                              }
                              size={16}
                              aria-hidden="true"
                            />
                          </span>
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
                              <span>
                                {t(
                                  "电影版新客体验单（1 条）",
                                  "Cinematic Trial Video (1 credit)"
                                )}
                              </span>
                              <Badge
                                variant="outline"
                                className="border-brand-gold/50 bg-brand-gold/15 px-1.5 py-0 text-[0.625rem] text-amber-900"
                              >
                                {t("新客限购 1 次 · 不自动续费", "Limit 1 · One-time")}
                              </Badge>
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {t(
                                "约 60 秒电影级成片 · 不抵扣正式套餐 · 提交制作前可申请全额退款",
                                "~60s cinematic video · Does not renew · Refundable before submission"
                              )}
                            </span>
                          </div>
                        </div>
                        <span className="font-mono text-lg font-bold tracking-tight text-foreground tabular-nums">
                          {formatDollars(trialPrice.amountCents / 100)}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Step 3: Policy & Overage Notes */}
                  <Separator />
                  <div className="flex flex-col gap-2.5">
                    <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {t("3. 额度规则与加项说明", "3. Credits, runtime & add-ons")}
                    </span>
                    <div className="grid gap-2.5 rounded-xl border border-border/70 bg-muted/25 p-3.5 text-xs leading-relaxed text-muted-foreground sm:grid-cols-2">
                      <div className="flex items-start gap-2">
                        <Clock
                          aria-hidden="true"
                          className="mt-0.5 size-3.5 shrink-0 text-primary"
                        />
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-foreground">
                            {t("时长与超时计费", "Runtime & overage")}
                          </span>
                          <span>
                            {t(
                              "每条视频含 60 秒；超出 60 秒部分每 30 秒（不足 30 秒按 30 秒计）加收 $10，将在提交具体视频时按估时单独核验结算。",
                              "Up to 60s per video. Beyond 60s, $10 per additional 30s or part, billed when you submit a project."
                            )}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <ShieldCheck
                          aria-hidden="true"
                          className="mt-0.5 size-3.5 shrink-0 text-primary"
                        />
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-foreground">
                            {t("周期发放与顺延规则", "Rollover & delivery")}
                          </span>
                          <span>
                            {t(
                              "季付/年付当期全部额度在付款后一次发放；未用额度可在原计费期结束后顺延 3 个月，取消续费到期后清零。开始制作起 24 小时交付，不含修改。",
                              "Full term credits unlock on payment. Unused credits roll over for 3 months after the term ends while active (forfeited on cancellation end). 24h delivery; no revisions."
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Sticky Stripe Order Summary & Legal Consent Card */}
        <Card className="shadow-xs lg:sticky lg:top-20 lg:col-span-5">
          <CardHeader className="border-b pb-4">
            <CardTitle className="text-base font-semibold">
              <h2>{t("订单结算", "Order summary")}</h2>
            </CardTitle>
            <CardDescription className="text-xs">
              {t(
                "美元 (USD) · Stripe 安全托管结账",
                "US Dollars (USD) · Stripe hosted checkout"
              )}
            </CardDescription>
            <CardAction>
              <Badge variant="secondary" className="gap-1">
                <ShieldCheck aria-hidden="true" />
                Stripe
              </Badge>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-col gap-4 pt-5">
            {price ? (
              <>
                <div className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-muted/25 p-3.5 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-semibold text-foreground">
                        {selectedPlanTitle(price)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t(
                          `包含 ${selectedCredits} 条 1080P 成片配额（每条含 60 秒）`,
                          `Includes ${selectedCredits} × 1080P video ${selectedCredits === 1 ? "credit" : "credits"} (up to 60s each)`
                        )}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono font-semibold text-foreground tabular-nums">
                      {formatDollars(
                        selectedBaselineCents > price.amountCents
                          ? selectedBaselineCents / 100
                          : price.amountCents / 100
                      )}
                    </span>
                  </div>

                  {selectedSavingCents > 0 && (
                    <div className="flex items-center justify-between text-xs text-emerald-700">
                      <span>
                        {price.billingMonths === 12
                          ? t("年付周期优惠", "Annual billing savings")
                          : t("季付周期优惠", "Quarterly billing savings")}
                      </span>
                      <span className="font-mono font-medium tabular-nums">
                        −{formatDollars(selectedSavingCents / 100)}
                      </span>
                    </div>
                  )}

                  <Separator className="my-0.5" />

                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-sm font-medium text-foreground">
                        {t("应付总额（未含税）", "Total due (excl. tax)")}
                      </span>
                      <span className="text-[0.6875rem] text-muted-foreground">
                        {billingUnitLabel(price.billingMonths)}
                      </span>
                    </div>
                    <strong className="font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                      {formatDollars(price.amountCents / 100)}
                    </strong>
                  </div>
                </div>

                {/* Statutory Billing / Trial Disclosure */}
                <div className="flex flex-col gap-2 rounded-xl border border-border/70 bg-muted/20 p-3 text-xs leading-relaxed text-muted-foreground">
                  <p className="text-foreground">
                    {isTrialSelected
                      ? trialDisclosure(price.amountCents)
                      : renewalDisclosure(price.billingMonths, price.amountCents)}
                  </p>
                  <p>
                    {t(
                      "首次扣款与下次续费日期以 Stripe 结账页及付款确认单为准。",
                      "The first charge and renewal dates are shown by Stripe at checkout and in your payment confirmation."
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5">
                    <LegalDocLink to="/terms">
                      {t("《客户协议》", "Customer Agreement")}
                    </LegalDocLink>
                    <span aria-hidden="true">·</span>
                    <LegalDocLink to="/privacy">
                      {t("《隐私政策》", "Privacy Policy")}
                    </LegalDocLink>
                    <span aria-hidden="true">·</span>
                    <LegalDocLink to="/refund-policy">
                      {t("《账单、取消与退款政策》", "Billing, Cancellation & Refund Policy")}
                    </LegalDocLink>
                  </div>
                </div>

                {/* Required Legal Consent Checkboxes */}
                <div className="flex flex-col gap-2.5">
                  <LegalCheckboxRow
                    id="sub-checkout-agreement"
                    checked={agreement}
                    disabled={busy}
                    onCheckedChange={setAgreement}
                    className="rounded-lg border border-border/80 bg-muted/20 px-3 py-2"
                  >
                    {zh && (
                      <strong className="mr-1 font-semibold text-foreground">
                        [客户协议与本人出镜授权确认]
                      </strong>
                    )}
                    {CHECKOUT_AGREEMENT}
                  </LegalCheckboxRow>

                  {!isTrialSelected && (
                    <LegalCheckboxRow
                      id="sub-checkout-renewal"
                      checked={autoRenewal}
                      disabled={busy}
                      onCheckedChange={setAutoRenewal}
                      className="rounded-lg border border-border/80 bg-muted/20 px-3 py-2"
                    >
                      {zh && (
                        <strong className="mr-1 font-semibold text-foreground">
                          [自动续费授权确认]
                        </strong>
                      )}
                      {CHECKOUT_RENEWAL_CONSENT}
                    </LegalCheckboxRow>
                  )}

                  <LegalCheckboxRow
                    id="sub-checkout-scripts"
                    checked={scripts}
                    disabled={busy}
                    onCheckedChange={setScripts}
                    className="rounded-lg border border-border/80 bg-muted/20 px-3 py-2"
                  >
                    {zh && (
                      <strong className="mr-1 font-semibold text-foreground">
                        [脚本与发布合规责任确认]
                      </strong>
                    )}
                    {CHECKOUT_SCRIPTS}
                  </LegalCheckboxRow>
                </div>

                {error && (
                  <Alert variant="destructive">
                    <AlertCircle aria-hidden="true" />
                    <AlertDescription className="flex flex-col gap-2">
                      <span>{renderErrorText(error)}</span>
                      {error === "signin" && (
                        <div>
                          <Button asChild size="xs" variant="outline">
                            <Link to={href("auth")}>{t("前往登录", "Sign in")}</Link>
                          </Button>
                        </div>
                      )}
                      {error === "existing_subscription" && (
                        <div>
                          <Button asChild size="xs" variant="outline">
                            <Link to={href("workspace")}>
                              {t("前往工作台管理订阅", "Manage in Workspace")}
                            </Link>
                          </Button>
                        </div>
                      )}
                    </AlertDescription>
                  </Alert>
                )}

                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={!canSubmit}
                  onClick={() => void startCheckout()}
                >
                  {busy ? (
                    <>
                      <Spinner data-icon="inline-start" />
                      {t("正在打开 Stripe 安全结账…", "Opening secure checkout…")}
                    </>
                  ) : (
                    <>
                      <LockKeyhole data-icon="inline-start" aria-hidden="true" />
                      {t("前往 Stripe 安全支付", "Continue to secure checkout")}
                    </>
                  )}
                </Button>
              </>
            ) : (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {catalogLoading
                  ? t("正在加载套餐摘要…", "Loading summary…")
                  : t("请在左侧选择一个套餐方案。", "Select a plan on the left to continue.")}
              </p>
            )}
          </CardContent>

          <CardFooter className="justify-center border-t bg-muted/20 py-3 text-xs text-muted-foreground">
            {t(
              "付款后自动发放额度，可在工作台通过 Stripe 客户门户管理续费与账单。",
              "Credits unlock automatically. Manage billing & renewal anytime via Stripe Portal."
            )}
          </CardFooter>
        </Card>
      </PageWidth>
      <LegalFooter />
    </>
  )
}
