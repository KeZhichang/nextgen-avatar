import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import {
  Elements,
  PaymentElement as UpgradePaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js"
import {
  CheckoutElementsProvider,
  ExpressCheckoutElement,
  PaymentElement,
  useCheckoutElements,
} from "@stripe/react-stripe-js/checkout"
import { loadStripe } from "@stripe/stripe-js/pure"
import type {
  Appearance,
  StripeExpressCheckoutElementConfirmEvent,
} from "@stripe/stripe-js"
import { LayoutGroup, motion } from "motion/react"
import {
  AlertCircle,
  ExternalLink,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { BrandLoader } from "@/components/ui/brand-loader"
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
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { appRuntimeEnv } from "@/lib/app-env"
import { portalBrowserUrl } from "@/lib/portal-path"
import { getSupabaseClient } from "@/lib/supabase"
import { trialPriceDollars, type SubscriptionCatalogPrice } from "../../api/_lib/stripe-catalog"
import type { QuoteDetails } from "../../api/_lib/quote-checkout"
import { formatDollars, useDemo, usePortal } from "./demo"
import { BackLink, PageWidth, TopBar } from "./layout"
import { CheckoutConsentRows } from "./checkout-consents"
import { confirmedConsents, EMPTY_CONSENTS, type CheckoutConsents } from "../../api/_lib/subscription-disclosures"
import { LegalFooter } from "./legal/legal-components"
import { AppMorphIcon, checkoutPlanMorphIcons } from "./morph-icons"
import { useV6Studio } from "./v6-store"

type StyleKind = "presenter" | "cinematic"
type BillingMonths = 1 | 3 | 12
type CheckoutSessionInit = { id: string; clientSecret: string }

type ActiveSubscription = {
  subscriptionId: string
  key: string
  priceId: string
  style: StyleKind
  videosPerMonth: number
  billingMonths: BillingMonths
  amountCents: number
  currentPeriodEnd: number | null
  cancelAt: number | null
}

type UpgradePreview = {
  amountDueCents: number
  extraCredits: number
  setupClientSecret: string
  currentPriceId: string
  targetPriceId: string
}

const springTransition = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.88,
}

const stripeAppearance: Appearance = {
  theme: "stripe",
  variables: {
    colorPrimary: "#181818",
    colorBackground: "#ffffff",
    colorText: "#181818",
    colorTextSecondary: "#585753",
    colorDanger: "#dc2626",
    fontFamily:
      '"Manrope Variable", "PingFang SC", "Noto Sans SC", system-ui, sans-serif',
    spacingUnit: "3px",
    borderRadius: "8px",
  },
  rules: {
    ".Label": { fontWeight: "500", marginBottom: "4px" },
    ".Input": {
      padding: "8px 10px",
      border: "1px solid #cac8c0",
      boxShadow: "none",
    },
    ".Tab": { padding: "8px 12px" },
    ".TermsText": { lineHeight: "1.45" },
  },
}

const expressCheckoutOptions = {
  buttonHeight: 44,
  buttonTheme: { applePay: "black" as const },
  buttonType: { applePay: "buy" as const },
  layout: { maxColumns: 1, maxRows: 1 },
  paymentMethodOrder: ["apple_pay"],
  paymentMethods: {
    applePay: "auto" as const,
    googlePay: "never" as const,
    link: "never" as const,
    paypal: "never" as const,
    amazonPay: "never" as const,
    klarna: "never" as const,
  },
}

const paymentElementOptions = {
  layout: { type: "accordion" as const, defaultCollapsed: false },
  paymentMethodOrder: ["card"],
  wallets: { applePay: "never" as const, googlePay: "never" as const },
}

function subscribeToViewportResize(onResize: () => void) {
  window.addEventListener("resize", onResize)
  return () => window.removeEventListener("resize", onResize)
}

function getStripeFontSize() {
  const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  return `${Math.max(16, Math.round(rootSize * 0.85))}px`
}

async function readAccessToken() {
  const { data } =
    (await getSupabaseClient()?.auth.getSession()) ?? { data: { session: null } }
  return data.session?.access_token ?? ""
}

function resolveWorkspaceCreateDestination(
  locale: string,
  href: (page?: string, params?: Record<string, string>) => string
): string {
  const stored = window.sessionStorage.getItem("nextgen_subscription_return") ?? ""
  if (stored) {
    window.sessionStorage.removeItem("nextgen_subscription_return")
    try {
      const parsed = new URL(stored, window.location.origin)
      const isCreateRoute = parsed.pathname === `/${locale}/create`
      const isWorkspaceRoute = parsed.pathname === `/${locale}/workspace`
      if (isCreateRoute || isWorkspaceRoute) {
        const params = new URLSearchParams(parsed.search)
        if (!params.has("create")) params.set("create", "1")
        return `${href("workspace")}?${params.toString()}`
      }
      if (stored.startsWith(`/${locale}/`) && !stored.startsWith(`/${locale}//`)) {
        return stored
      }
    } catch {
      // Fallback to default workspace modal when stored path is malformed
    }
  }
  return href("workspace", { create: "1" })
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

function PaymentFormSkeleton() {
  return (
    <div aria-busy="true" className="flex min-h-[300px] flex-col gap-3">
      <Skeleton className="h-9 w-full motion-reduce:animate-none" />
      <Skeleton className="h-9 w-full motion-reduce:animate-none" />
      <div className="grid grid-cols-2 gap-2.5">
        <Skeleton className="h-9 w-full motion-reduce:animate-none" />
        <Skeleton className="h-9 w-full motion-reduce:animate-none" />
      </div>
      <Skeleton className="h-24 w-full motion-reduce:animate-none" />
      <Skeleton className="mt-auto h-11 w-full motion-reduce:animate-none" />
    </div>
  )
}

function EmbeddedUpgradeForm({
  preview,
  price,
  approvedConsents,
  returnTo,
  setBusy,
  retry,
}: {
  preview: UpgradePreview
  price: SubscriptionCatalogPrice
  approvedConsents: CheckoutConsents | null
  returnTo: string
  setBusy: (busy: boolean) => void
  retry: () => void
}) {
  const { t, href, locale } = usePortal()
  const { refresh: refreshStudio } = useV6Studio()
  const navigate = useNavigate()
  const stripe = useStripe()
  const elements = useElements()
  const [ready, setReady] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [submittingState, setSubmittingState] = useState(false)
  const [error, setError] = useState("")
  const submitting = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!stripe || !elements || submitting.current || !approvedConsents) return
    submitting.current = true
    setSubmittingState(true)
    setBusy(true)
    setError("")
    try {
      const access = await readAccessToken()
      if (!access) {
        setError(t("请先登录后继续。", "Please sign in to continue."))
        return
      }
      if (
        returnTo.startsWith(`/${locale}/`) &&
        !returnTo.startsWith(`/${locale}//`)
      ) {
        window.sessionStorage.setItem("nextgen_subscription_return", returnTo)
      }

      const setupRes = await stripe.confirmSetup({
        elements,
        confirmParams: {
          return_url: portalBrowserUrl(`/${locale}/checkout`),
        },
        redirect: "if_required",
      })
      if (setupRes.error) {
        setError(
          setupRes.error.message ||
            t(
              "卡信息校验未通过，请检查后重试。",
              "Could not verify payment method. Please check your card details."
            )
        )
        return
      }
      const pmRef = setupRes.setupIntent?.payment_method
      const paymentMethodId = typeof pmRef === "string" ? pmRef : pmRef?.id
      if (!paymentMethodId) {
        setError(t("未能获取支付方式，请重试。", "Missing payment method. Please retry."))
        return
      }

      const confirmRes = await fetch("/api/stripe/subscription-checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${access}`,
        },
        body: JSON.stringify({
          uiMode: "elements",
          action: "upgrade_confirm",
          lookupKey: price.key,
          priceId: price.priceId,
          amountCents: price.amountCents,
          paymentMethodId,
          locale,
          consents: approvedConsents,
        }),
      })
      const payload = (await confirmRes.json().catch(() => null)) as {
        ok?: boolean
        grantedQty?: number
        error?: string
        message?: string
      } | null

      if (!confirmRes.ok || !payload?.ok) {
        if (payload?.error === "price_changed" || payload?.error === "upgrade_not_eligible") {
          retry()
          return
        }
        setError(
          payload?.message ||
            t(
              "升级扣款未能完成，请检查银行卡后重试。",
              "Upgrade payment failed. Please check your card and try again."
            )
        )
        return
      }

      await refreshStudio().catch(() => undefined)
      if (!mountedRef.current) return
      const qty = payload.grantedQty ?? preview.extraCredits
      toast.success(
        t(
          `升级成功，已立即补发 ${qty} 条视频额度`,
          `Upgraded! ${qty} additional credits added.`
        )
      )
      navigate(resolveWorkspaceCreateDestination(locale, href), { replace: true })
    } catch {
      if (mountedRef.current) {
        setError(t("升级处理失败，请重试。", "Upgrade failed. Please try again."))
      }
    } finally {
      if (mountedRef.current) {
        submitting.current = false
        setSubmittingState(false)
        setBusy(false)
      }
    }
  }

  if (loadFailed) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertDescription className="flex flex-col gap-3">
          <span>
            {t(
              "暂时无法载入 Stripe 付款表单。",
              "Couldn't load the Stripe payment form."
            )}
          </span>
          <div>
            <Button variant="outline" size="xs" type="button" onClick={retry}>
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              {t("重试", "Retry")}
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <form className="flex min-w-0 flex-col gap-3.5" onSubmit={handleSubmit}>
      {!ready && <PaymentFormSkeleton />}
      <UpgradePaymentElement
        options={paymentElementOptions}
        onReady={() => setReady(true)}
        onLoadError={() => setLoadFailed(true)}
      />
      {error && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!appRuntimeEnv.stripePublishableKey.startsWith("pk_live_") && (
        <p className="text-xs text-muted-foreground">
          {t(
            "测试支付模式，请使用测试卡完成验证。",
            "Test mode. Use a Stripe test card to complete payment."
          )}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        className="min-h-11 w-full"
        disabled={!stripe || !elements || !ready || submittingState || !approvedConsents}
      >
        {submittingState ? (
          <>
            <Spinner data-icon="inline-start" />
            {t("正在扣款并补发额度…", "Upgrading & syncing credits…")}
          </>
        ) : (
          <>
            <LockKeyhole data-icon="inline-start" aria-hidden="true" />
            {t(
              `确认升级并支付 ${formatDollars(preview.amountDueCents / 100)}`,
              `Upgrade & pay ${formatDollars(preview.amountDueCents / 100)}`
            )}
          </>
        )}
      </Button>
    </form>
  )
}

function EmbeddedUpgradePayment({
  price,
  approvedConsents,
  returnTo,
  setBusy,
  onPreviewUpdate,
}: {
  price: SubscriptionCatalogPrice
  approvedConsents: CheckoutConsents | null
  returnTo: string
  setBusy: (busy: boolean) => void
  onPreviewUpdate: (preview: UpgradePreview | null) => void
}) {
  const { t, href, locale } = usePortal()
  const publishableKey = appRuntimeEnv.stripePublishableKey
  const [preview, setPreview] = useState<UpgradePreview | null>(null)
  const [failedCode, setFailedCode] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [stripe] = useState(() =>
    publishableKey ? loadStripe(publishableKey, { locale }) : null
  )
  const handlePreviewUpdate = useEffectEvent(onPreviewUpdate)

  const fontSizeBase = useSyncExternalStore(
    subscribeToViewportResize,
    getStripeFontSize,
    () => "16px"
  )
  useEffect(() => {
    if (!publishableKey) return
    const abort = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const access = await readAccessToken()
        if (!access) {
          if (!abort.signal.aborted) setFailedCode("signin")
          return
        }
        const response = await fetch("/api/stripe/subscription-checkout", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${access}`,
          },
          body: JSON.stringify({
            uiMode: "elements",
            action: "upgrade_preview",
            lookupKey: price.key,
            priceId: price.priceId,
            amountCents: price.amountCents,
            locale,
          }),
          signal: abort.signal,
        })
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as {
            error?: string
          } | null
          if (!abort.signal.aborted) {
            setFailedCode(payload?.error ?? "unavailable")
            handlePreviewUpdate(null)
          }
          return
        }
        const result = (await response.json()) as UpgradePreview
        if (!abort.signal.aborted) {
          setFailedCode(null)
          setPreview(result)
          handlePreviewUpdate(result)
        }
      } catch {
        if (!abort.signal.aborted) {
          setFailedCode("unavailable")
          handlePreviewUpdate(null)
        }
      }
    }, 180)
    return () => {
      window.clearTimeout(timer)
      abort.abort()
    }
  }, [publishableKey, price.key, price.priceId, price.amountCents, locale, attempt])

  const elementsOptions = useMemo(
    () =>
      preview
        ? {
            clientSecret: preview.setupClientSecret,
            appearance: {
              ...stripeAppearance,
              variables: {
                ...stripeAppearance.variables,
                fontSizeBase,
              },
            },
          }
        : null,
    [preview, fontSizeBase]
  )

  function retry() {
    setFailedCode(null)
    setPreview(null)
    onPreviewUpdate(null)
    setAttempt((v) => v + 1)
  }

  if (!publishableKey || !stripe) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertDescription>
          {t("Stripe 公钥未配置，暂无法载入收银台。", "Stripe publishable key is not configured.")}
        </AlertDescription>
      </Alert>
    )
  }

  if (failedCode) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertDescription className="flex flex-col gap-2.5">
          <span>
            {failedCode === "signin"
              ? t("请先登录后继续。", "Please sign in to continue.")
              : failedCode === "upgrade_not_eligible"
                ? t(
                    "当前订阅暂不支持升级到此档位，请刷新确认。",
                    "This plan is not eligible for your current subscription."
                  )
                : t(
                    "暂时无法计算升级差额，请重试。",
                    "Could not calculate upgrade amount. Please try again."
                  )}
          </span>
          <div className="flex flex-wrap gap-2">
            {failedCode === "signin" ? (
              <Button asChild size="xs" variant="outline">
                <Link to={href("auth")}>{t("前往登录", "Sign in")}</Link>
              </Button>
            ) : (
              <Button type="button" size="xs" variant="outline" onClick={retry}>
                <RefreshCw data-icon="inline-start" aria-hidden="true" />
                {t("重试", "Retry")}
              </Button>
            )}
          </div>
        </AlertDescription>
      </Alert>
    )
  }

  if (!preview || !elementsOptions) return <PaymentFormSkeleton />

  return (
    <Elements
      key={preview.setupClientSecret}
      stripe={stripe}
      options={elementsOptions}
    >
      <EmbeddedUpgradeForm
        preview={preview}
        price={price}
        approvedConsents={approvedConsents}
        returnTo={returnTo}
        setBusy={setBusy}
        retry={retry}
      />
    </Elements>
  )
}

function EmbeddedSubscriptionForm({
  session,
  price,
  approvedConsents,
  returnTo,
  setBusy,
  retry,
}: {
  session: CheckoutSessionInit
  price: SubscriptionCatalogPrice
  approvedConsents: CheckoutConsents | null
  returnTo: string
  setBusy: (busy: boolean) => void
  retry: () => void
}) {
  const { t, href, locale } = usePortal()
  const { refresh: refreshStudio } = useV6Studio()
  const navigate = useNavigate()
  const result = useCheckoutElements()
  const [error, setError] = useState("")
  const [submittingState, setSubmittingState] = useState(false)
  const [syncStage, setSyncStage] = useState<"idle" | "syncing" | "delayed">("idle")
  const [ready, setReady] = useState(false)
  const [walletVisible, setWalletVisible] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const submitting = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  async function waitAndEnterWorkspace(accessToken: string) {
    setSyncStage("syncing")
    for (let attemptIdx = 0; attemptIdx < 12; attemptIdx += 1) {
      if (!mountedRef.current) return
      try {
        const res = await fetch(
          `/api/stripe/subscription-status?session=${encodeURIComponent(session.id)}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            cache: "no-store",
          }
        )
        if (res.ok) {
          const payload = (await res.json()) as {
            state: "pending" | "complete" | "expired"
          }
          if (!mountedRef.current) return
          if (payload.state === "complete") {
            await refreshStudio().catch(() => undefined)
            if (!mountedRef.current) return
            toast.success(
              t("付款成功，额度已到账", "Payment confirmed. Credits added.")
            )
            navigate(resolveWorkspaceCreateDestination(locale, href), {
              replace: true,
            })
            return
          }
          if (payload.state === "expired") {
            setSyncStage("idle")
            retry()
            return
          }
        }
      } catch {
        // Keep polling briefly while webhook processes
      }
      if (attemptIdx === 7 && mountedRef.current) {
        setSyncStage("delayed")
      }
      await new Promise((resolve) => window.setTimeout(resolve, 1200))
    }
    if (mountedRef.current) {
      setSyncStage("delayed")
    }
  }

  async function confirm(wallet?: StripeExpressCheckoutElementConfirmEvent) {
    if (result.type !== "success" || submitting.current || !approvedConsents) return
    submitting.current = true
    setSubmittingState(true)
    setBusy(true)
    setError("")
    try {
      const access = await readAccessToken()
      if (!access) {
        setError(t("请先登录后继续。", "Please sign in to continue."))
        return
      }
      if (
        returnTo.startsWith(`/${locale}/`) &&
        !returnTo.startsWith(`/${locale}//`)
      ) {
        window.sessionStorage.setItem("nextgen_subscription_return", returnTo)
      }
      const acceptRes = await fetch("/api/stripe/subscription-checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${access}`,
        },
        body: JSON.stringify({
          uiMode: "elements",
          action: "accept",
          sessionId: session.id,
          lookupKey: price.key,
          priceId: price.priceId,
          amountCents: price.amountCents,
          locale,
          consents: approvedConsents,
        }),
      })
      if (!acceptRes.ok) {
        const acceptPayload = (await acceptRes.json().catch(() => null)) as {
          error?: string
        } | null
        if (
          acceptPayload?.error === "checkout_session_expired" ||
          acceptPayload?.error === "price_changed"
        ) {
          retry()
          return
        }
        setError(
          t(
            "无法确认条款记录，请刷新页面后重试。",
            "Could not record consent. Please refresh and try again."
          )
        )
        return
      }

      const response = await result.checkout.confirm({
        redirect: "if_required",
        expressCheckoutConfirmEvent: wallet,
      })
      if (response.type === "error") {
        setError(
          response.error.message ||
            t(
              "付款未能完成，请检查卡信息后重试。",
              "Payment couldn't be completed. Please check your details and try again."
            )
        )
      } else {
        await waitAndEnterWorkspace(access)
      }
    } catch {
      setError(
        t(
          "暂时无法确认付款，请重试。",
          "Couldn't verify the payment. Please try again."
        )
      )
    } finally {
      if (mountedRef.current) {
        submitting.current = false
        setSubmittingState(false)
        setBusy(false)
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void confirm()
  }

  if (result.type === "loading") return <PaymentFormSkeleton />
  if (result.type === "error" || loadFailed) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertDescription className="flex flex-col gap-3">
          <span>
            {t(
              "暂时无法载入 Stripe 付款表单。",
              "Couldn't load the Stripe payment form."
            )}
          </span>
          <div>
            <Button variant="outline" size="xs" type="button" onClick={retry}>
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              {t("重试", "Retry")}
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <form className="relative flex min-w-0 flex-col gap-3.5" onSubmit={handleSubmit}>
      <div
        className={
          walletVisible ? "" : "pointer-events-none absolute inset-x-0 h-0 overflow-hidden"
        }
        aria-hidden={!walletVisible}
        inert={!approvedConsents}
      >
        <ExpressCheckoutElement
          options={expressCheckoutOptions}
          onReady={(event) =>
            setWalletVisible(Boolean(event.availablePaymentMethods?.applePay))
          }
          onConfirm={(event) => void confirm(event)}
        />
      </div>
      {walletVisible && <Separator />}
      {!ready && <PaymentFormSkeleton />}
      <PaymentElement
        options={paymentElementOptions}
        onReady={() => setReady(true)}
        onLoadError={() => setLoadFailed(true)}
      />
      {error && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!appRuntimeEnv.stripePublishableKey.startsWith("pk_live_") && (
        <p className="text-xs text-muted-foreground">
          {t(
            "测试支付模式，请使用测试卡完成验证。",
            "Test mode. Use a Stripe test card to complete payment."
          )}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        className="min-h-11 w-full"
        disabled={!ready || submittingState || !approvedConsents}
      >
        {syncStage !== "idle" ? (
          <>
            <Spinner data-icon="inline-start" />
            {t("正在同步额度并进入工作台…", "Syncing credits & opening workspace…")}
          </>
        ) : submittingState ? (
          <>
            <Spinner data-icon="inline-start" />
            {t("正在确认付款…", "Confirming payment…")}
          </>
        ) : (
          <>
            <LockKeyhole data-icon="inline-start" aria-hidden="true" />
            {t(
              `支付 ${formatDollars(price.amountCents / 100)}`,
              `Pay ${formatDollars(price.amountCents / 100)}`
            )}
          </>
        )}
      </Button>
      {syncStage === "delayed" && (
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {t(
              "付款已提交，额度将在几秒内入账。",
              "Payment submitted; credits will arrive shortly."
            )}
          </span>
          <Button
            type="button"
            variant="link"
            size="xs"
            className="h-auto px-0"
            onClick={() => {
              void refreshStudio().catch(() => undefined)
              navigate(resolveWorkspaceCreateDestination(locale, href), {
                replace: true,
              })
            }}
          >
            {t("直接进入工作台", "Go to workspace")}
          </Button>
        </div>
      )}
    </form>
  )
}

function EmbeddedSubscriptionPayment({
  price,
  approvedConsents,
  returnTo,
  setBusy,
}: {
  price: SubscriptionCatalogPrice
  approvedConsents: CheckoutConsents | null
  returnTo: string
  setBusy: (busy: boolean) => void
}) {
  const { t, href, locale } = usePortal()
  const publishableKey = appRuntimeEnv.stripePublishableKey
  const [session, setSession] = useState<CheckoutSessionInit>()
  const [failedCode, setFailedCode] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [stripe] = useState(() =>
    publishableKey ? loadStripe(publishableKey, { locale }) : null
  )
  const fontSizeBase = useSyncExternalStore(
    subscribeToViewportResize,
    getStripeFontSize,
    () => "16px"
  )

  useEffect(() => {
    if (!publishableKey) return
    const abort = new AbortController()
    let retryTimer = 0
    const startTimer = window.setTimeout(async () => {
      const prepare = async (allowRetry: boolean): Promise<void> => {
        try {
          const access = await readAccessToken()
          if (!access) {
            if (!abort.signal.aborted) setFailedCode("signin")
            return
          }
          const response = await fetch("/api/stripe/subscription-checkout", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${access}`,
            },
            body: JSON.stringify({
              uiMode: "elements",
              action: "prepare",
              lookupKey: price.key,
              priceId: price.priceId,
              amountCents: price.amountCents,
              locale,
            }),
            signal: abort.signal,
          })
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as {
              error?: string
            } | null
            if (payload?.error === "checkout_in_progress" && allowRetry && !abort.signal.aborted) {
              retryTimer = window.setTimeout(() => void prepare(false), 450)
              return
            }
            if (!abort.signal.aborted) {
              setFailedCode(payload?.error ?? "unavailable")
            }
            return
          }
          const result = (await response.json()) as CheckoutSessionInit
          if (!abort.signal.aborted) {
            setFailedCode(null)
            setSession(result)
          }
        } catch {
          if (!abort.signal.aborted) setFailedCode("unavailable")
        }
      }
      await prepare(true)
    }, 180)

    return () => {
      window.clearTimeout(startTimer)
      window.clearTimeout(retryTimer)
      abort.abort()
    }
  }, [publishableKey, price.key, price.priceId, price.amountCents, locale, attempt])

  const providerOptions = useMemo(
    () =>
      session
        ? {
            clientSecret: session.clientSecret,
            elementsOptions: {
              appearance: {
                ...stripeAppearance,
                variables: {
                  ...stripeAppearance.variables,
                  fontSizeBase,
                },
              },
            },
          }
        : null,
    [session, fontSizeBase]
  )

  function retry() {
    setFailedCode(null)
    setSession(undefined)
    setAttempt((value) => value + 1)
  }

  if (!publishableKey || !stripe) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertDescription>
          {t("Stripe 公钥未配置，暂无法载入收银台。", "Stripe publishable key is not configured.")}
        </AlertDescription>
      </Alert>
    )
  }

  if (failedCode) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertDescription className="flex flex-col gap-2.5">
          <span>
            {failedCode === "signin"
              ? t("请先登录后继续。", "Please sign in to continue.")
              : failedCode === "trial_ineligible"
                ? t(
                    "体验单限新客首单一次，请选择其他套餐。",
                    "Trial is limited to one per new account. Please choose another plan."
                  )
                : failedCode === "price_changed"
                  ? t(
                      "价格刚有更新，请刷新页面后重试。",
                      "Price updated. Refresh the page and try again."
                    )
                  : t(
                      "暂时无法连接 Stripe 收银台，请重试。",
                      "Couldn't load Stripe checkout. Please try again."
                    )}
          </span>
          <div className="flex flex-wrap gap-2">
            {failedCode === "signin" ? (
              <Button asChild size="xs" variant="outline">
                <Link to={href("auth")}>{t("前往登录", "Sign in")}</Link>
              </Button>
            ) : failedCode !== "trial_ineligible" ? (
              <Button type="button" size="xs" variant="outline" onClick={retry}>
                <RefreshCw data-icon="inline-start" aria-hidden="true" />
                {t("重试", "Retry")}
              </Button>
            ) : null}
          </div>
        </AlertDescription>
      </Alert>
    )
  }

  if (!session || !providerOptions) return <PaymentFormSkeleton />

  return (
    <CheckoutElementsProvider
      key={session.id}
      stripe={stripe}
      options={providerOptions}
    >
      <EmbeddedSubscriptionForm
        session={session}
        price={price}
        approvedConsents={approvedConsents}
        returnTo={returnTo}
        setBusy={setBusy}
        retry={retry}
      />
    </CheckoutElementsProvider>
  )
}

async function requestQuote(id: string, body: Record<string, unknown>) {
  const access = await readAccessToken()
  if (!access) throw new Error("sign_in_required")
  const response = await fetch("/api/stripe/subscription-checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${access}` },
    body: JSON.stringify({ ...body, quoteId: id }),
  })
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error)
  return payload
}

function QuoteCheckout({ id }: { id: string }) {
  const { t, href, locale } = usePortal()
  const { authUser } = useDemo()
  const [quote, setQuote] = useState<QuoteDetails | null>(null)
  const [consents, setConsents] = useState(EMPTY_CONSENTS)
  const [problem, setProblem] = useState("")
  const [busy, setBusy] = useState(false)
  const approved = confirmedConsents(consents, true)

  useEffect(() => {
    let active = true
    void requestQuote(id, { action: "quote_details" })
      .then((result: QuoteDetails) => { if (active) setQuote(result) })
      .catch(error => { if (active) setProblem(error.message || "unavailable") })
    return () => { active = false }
  }, [id])

  async function pay() {
    if (!quote || !approved || busy) return
    setBusy(true)
    try {
      const result = await requestQuote(id, {
        action: "quote_pay", locale, consents: approved,
        amountCents: quote.amountCents, videoCount: quote.videoCount,
      })
      if (!result.url) throw new Error("unavailable")
      window.location.assign(result.url)
    } catch (error) {
      setProblem(error instanceof Error ? error.message || "unavailable" : "unavailable")
      setBusy(false)
    }
  }

  const messages: Record<string, string> = {
    already_paid: t("这份报价已付款，请到工作台查看订单。", "This quote has been paid. View your order in Workspace."),
    quote_closed: t("报价已失效或即将过期，请联系团队重新报价。", "This quote has closed or is expiring. Request a new link."),
    quote_in_progress: t("这份报价正在结算中，请稍后刷新。", "Payment is in progress. Refresh shortly."),
    quote_unavailable: t("未找到可用报价，请确认登录邮箱或联系团队重新生成链接。", "Check your account email or request a new quote link."),
    invalid_quote: t("报价链接无效，请联系团队。", "Invalid quote link. Contact the studio."),
    sign_in_required: t("请使用已验证的账号登录。", "Sign in with a verified account."),
  }
  const title = t("定制报价", "Custom quote")
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title={title}>
        <BackLink to={href("workspace")}>{t("返回工作台", "Back to workspace")}</BackLink>
        <span className="hidden text-xs text-muted-foreground lg:inline">{authUser?.email}</span>
      </TopBar>
      <PageWidth className="max-w-2xl flex-1">
        <Card>
          <CardHeader>
            <CardTitle>{quote?.title || title}</CardTitle>
            <CardDescription>{t("一次性付款 · 不自动续费", "One-time payment · No automatic renewal")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {problem ? (
              <Alert variant="destructive">
                <AlertCircle aria-hidden="true" />
                <AlertDescription>{messages[problem] ?? t("暂时无法结算，请刷新后重试。", "Unable to check out. Refresh to retry.")}</AlertDescription>
              </Alert>
            ) : quote ? (
              <>
                <div className="flex items-center justify-between gap-4">
                  <span>{t(`标准口播 · ${quote.videoCount} 条`, `Standard videos × ${quote.videoCount}`)}</span>
                  <strong className="font-mono text-xl">USD {formatDollars(quote.amountCents / 100)}</strong>
                </div>
                <CheckoutConsentRows price={{ amountCents: quote.amountCents, quoteCount: quote.videoCount }}
                  value={consents} onChange={setConsents} disabled={busy} />
                <Button disabled={busy || !approved} onClick={() => void pay()}>
                  {busy ? <Spinner /> : <LockKeyhole aria-hidden="true" />}
                  {t("前往 Stripe 支付", "Pay with Stripe")} {formatDollars(quote.amountCents / 100)}
                </Button>
              </>
            ) : <Spinner className="mx-auto" />}
          </CardContent>
        </Card>
      </PageWidth>
      <LegalFooter className="mt-auto" />
    </div>
  )
}

export function SubscriptionCheckoutPage() {
  const [query] = useSearchParams()
  const quoteId = query.get("quote")
  const { authUser } = useDemo()
  const { locale } = usePortal()
  if (quoteId !== null) return <QuoteCheckout key={`${authUser?.id}:${locale}:${quoteId}`} id={quoteId} />
  return <PlanCheckout />
}

function PlanCheckout() {
  const { t, href, locale } = usePortal()
  const { data, authUser } = useDemo()
  const { refresh: refreshStudio } = useV6Studio()
  const navigate = useNavigate()
  const [query] = useSearchParams()

  const [prices, setPrices] = useState<SubscriptionCatalogPrice[]>([])
  const [activeSubscription, setActiveSubscription] =
    useState<ActiveSubscription | null>(null)
  const [upgradePreview, setUpgradePreview] = useState<UpgradePreview | null>(null)
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState(false)
  const [reloadNonce, setReloadNonce] = useState(0)

  const [selected, setSelected] = useState("")
  const [preferredStyle, setPreferredStyle] = useState<StyleKind>("presenter")
  const [billingMonths, setBillingMonths] = useState<BillingMonths>(1)

  const [consents, setConsents] = useState(EMPTY_CONSENTS)
  const [busy, setBusy] = useState(false)
  const [portalBusy, setPortalBusy] = useState(false)

  const sessionId = query.get("subscription_session")
  const cancelledCheckout = query.get("subscription_cancelled") === "1"
  const requestedPlan = query.get("plan") ?? ""
  const returnTo = query.get("returnTo") ?? ""

  const [paymentState, setPaymentState] = useState<
    "pending" | "expired" | "error"
  >("pending")

  const price = prices.find((item) => item.key === selected)
  const accountEmail = data.account.email || authUser?.email || ""

  useEffect(() => {
    if (sessionId) return
    let active = true
    void (async () => {
      try {
        const access = await readAccessToken()
        const [catalogRes, currentRes] = await Promise.all([
          fetch("/api/catalog/subscriptions", { cache: "no-store" }),
          access
            ? fetch("/api/stripe/subscription-status?current=1", {
                headers: { Authorization: `Bearer ${access}` },
                cache: "no-store",
              }).catch(() => null)
            : Promise.resolve(null),
        ])
        if (!catalogRes.ok) throw new Error("catalog")
        const { prices: loaded } = (await catalogRes.json()) as {
          prices: SubscriptionCatalogPrice[]
        }
        const currentPayload =
          currentRes && currentRes.ok
            ? ((await currentRes.json().catch(() => null)) as {
                activeSubscription?: ActiveSubscription | null
              } | null)
            : null
        const currentSub = currentPayload?.activeSubscription ?? null
        if (!Array.isArray(loaded)) throw new Error("invalid_catalog")
        if (!currentSub && ["trial", "trial-once", "nextgen_trial_once"].includes(requestedPlan.trim().toLowerCase()) &&
            trialPriceDollars(loaded) === null) throw new Error("trial_unavailable")
        if (!active) return
        setConsents(EMPTY_CONSENTS)
        setPrices(loaded)
        setActiveSubscription(currentSub)
        setCatalogError(false)
        setCatalogLoading(false)

        if (currentSub) {
          const upgradeables = loaded
            .filter(
              (item) =>
                item.style === currentSub.style &&
                item.billingMonths === currentSub.billingMonths &&
                item.videosPerMonth > currentSub.videosPerMonth
            )
            .sort((a, b) => a.videosPerMonth - b.videosPerMonth)
          const matchedUpgrade = matchRequestedCatalogItem(upgradeables, requestedPlan)
          const initialUpgrade = matchedUpgrade ?? upgradeables[0]
          setPreferredStyle(currentSub.style)
          setBillingMonths(currentSub.billingMonths)
          setSelected(initialUpgrade?.key ?? "")
        } else {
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
        }
      } catch {
        if (!active) return
        setCatalogError(true)
        setCatalogLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [requestedPlan, reloadNonce, sessionId])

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
        if (result.state === "complete") {
          await refreshStudio().catch(() => undefined)
          if (!active) return
          toast.success(
            t("付款成功，额度已到账", "Payment confirmed. Credits added.")
          )
          navigate(resolveWorkspaceCreateDestination(locale, href), {
            replace: true,
          })
          return
        }
        setPaymentState(result.state)
        if (result.state === "pending") {
          timer = window.setTimeout(() => void check(), 1500)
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
  }, [sessionId, locale, href, navigate, refreshStudio, t])

  async function openBillingPortal() {
    setPortalBusy(true)
    try {
      const access = await readAccessToken()
      if (!access) throw new Error("sign_in_required")
      const response = await fetch("/api/stripe/subscription-portal", {
        method: "POST",
        headers: { Authorization: `Bearer ${access}` },
      })
      const payload = (await response.json().catch(() => null)) as { url?: string } | null
      if (!response.ok || !payload?.url) throw new Error("portal_unavailable")
      window.location.assign(payload.url)
    } catch {
      toast.error(
        t(
          "暂时无法打开 Stripe 订阅管理，请稍后重试。",
          "Could not open Stripe Portal. Please try again."
        )
      )
    } finally {
      setPortalBusy(false)
    }
  }

  function selectPlanKey(nextKey: string) {
    if (busy) return
    setSelected(nextKey)
    setUpgradePreview(null)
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
    setConsents(EMPTY_CONSENTS)
  }

  function selectStyle(nextStyle: StyleKind) {
    if (busy) return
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
    setConsents(EMPTY_CONSENTS)
  }

  function selectBilling(nextMonths: BillingMonths) {
    if (busy) return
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
    setConsents(EMPTY_CONSENTS)
  }

  if (sessionId) {
    return (
      <div className="flex min-h-dvh flex-col">
        <TopBar title={t("支付状态", "Payment status")}>
          <BackLink to={href("workspace")}>
            {t("返回工作台", "Back to workspace")}
          </BackLink>
          {accountEmail && (
            <span className="hidden text-xs text-muted-foreground lg:inline">
              {accountEmail}
            </span>
          )}
        </TopBar>
        <PageWidth className="max-w-2xl flex-1">
          <Card className="shadow-xs">
            <CardHeader className="border-b pb-4">
              <CardTitle className="text-base font-semibold">
                <h1>{t("Stripe 支付确认", "Payment confirmation")}</h1>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 pt-5">
              {paymentState === "pending" ? (
                <div
                  role="status"
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <Spinner className="size-4 shrink-0" />
                    <span className="font-medium text-foreground">
                      {t(
                        "正在同步额度并进入工作台…",
                        "Syncing credits & opening workspace…"
                      )}
                    </span>
                  </div>
                  <Button asChild size="xs" variant="outline">
                    <Link to={href("workspace", { create: "1" })} replace>
                      {t("进入工作台", "Workspace")}
                    </Link>
                  </Button>
                </div>
              ) : (
                <Alert variant="destructive">
                  <AlertCircle aria-hidden="true" />
                  <AlertTitle>
                    {paymentState === "expired"
                      ? t("支付链接已过期", "Payment link expired")
                      : t("暂时无法确认支付", "Could not confirm payment")}
                  </AlertTitle>
                  <AlertDescription className="flex flex-col gap-3">
                    <span>
                      {paymentState === "expired"
                        ? t(
                            "未发生扣款，请重新选择套餐。",
                            "You were not charged. Please choose a plan again."
                          )
                        : t(
                            "请确认已登录原账号后重试或联系支持。",
                            "Sign in with the purchasing account and retry."
                          )}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link to={href("checkout")}>
                          {t("返回套餐页", "Back to checkout")}
                        </Link>
                      </Button>
                      <Button asChild size="sm" variant="ghost">
                        <Link to={href("workspace")}>{t("工作台", "Workspace")}</Link>
                      </Button>
                    </div>
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </PageWidth>
        <LegalFooter className="mt-auto" />
      </div>
    )
  }

  if (catalogLoading) {
    return (
      <BrandLoader
        loading
        label={t("正在准备结算", "Preparing checkout")}
        caption={t("正在准备结算", "Preparing checkout")}
      />
    )
  }

  const trialPrice = prices.find((item) => item.billingMonths === 0)
  const recurringPrices = prices.filter((item) => item.billingMonths > 0)

  const isUpgradeMode = Boolean(activeSubscription)
  const upgradeablePrices = activeSubscription
    ? recurringPrices
        .filter(
          (item) =>
            item.style === activeSubscription.style &&
            item.billingMonths === activeSubscription.billingMonths &&
            item.videosPerMonth > activeSubscription.videosPerMonth
        )
        .sort((a, b) => a.videosPerMonth - b.videosPerMonth)
    : []

  const activeStyle: StyleKind =
    price && price.billingMonths > 0 ? price.style : preferredStyle

  const familyMeta: Record<
    StyleKind,
    {
      shortLabel: string
      summary: string
      morph: {
        idle: typeof checkoutPlanMorphIcons.presenter.idle
        active: typeof checkoutPlanMorphIcons.presenter.active
      }
    }
  > = {
    presenter: {
      shortLabel: t("标准口播", "Standard"),
      summary: t("单机位自然口播", "Single-angle presenter"),
      morph: checkoutPlanMorphIcons.presenter,
    },
    cinematic: {
      shortLabel: t("电影口播", "Cinematic"),
      summary: t("多场景电影运镜", "Multi-scene cinematography"),
      morph: checkoutPlanMorphIcons.cinematic,
    },
  }

  const stylePool = recurringPrices.filter((item) => item.style === activeStyle)
  const lowestPerVideoDollars =
    stylePool.length > 0
      ? Math.min(
          ...stylePool.map(
            (item) =>
              item.amountCents / 100 / (item.videosPerMonth * item.billingMonths)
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

  const billingOptions: {
    months: BillingMonths
    label: string
    badge?: string
  }[] = [
    { months: 1, label: t("月付", "Monthly") },
    { months: 3, label: t("季付", "Quarterly") },
    {
      months: 12,
      label: t("年付", "Annual"),
      badge:
        maxYearlySavingCents > 0
          ? t(
              `省 ${formatDollars(Math.round(maxYearlySavingCents / 100))}`,
              `Save ${formatDollars(Math.round(maxYearlySavingCents / 100))}`
            )
          : undefined,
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
  const approvedConsents = price && !busy ? confirmedConsents(consents, isTrialSelected) : null

  function cycleLabel(months: number) {
    if (months === 1) return t("月付", "Monthly")
    if (months === 3) return t("季付", "Quarterly")
    return t("年付", "Annual")
  }

  function billingUnitLabel(months: number) {
    if (months === 0) return t("一次性", "One-time")
    if (months === 1) return t("每月扣款", "Billed monthly")
    if (months === 3) return t("每 3 个月扣款", "Billed every 3 months")
    return t("每 12 个月扣款", "Billed every 12 months")
  }

  function selectedPlanTitle(item: SubscriptionCatalogPrice) {
    if (item.billingMonths === 0) {
      return t("电影版新客体验单（1 条）", "Cinematic Trial (1 video)")
    }
    const styleName =
      item.style === "presenter"
        ? t("AI 标准口播", "AI Standard")
        : t("AI 电影口播", "AI Cinematic")
    return `${styleName} · ${item.videosPerMonth} ${t("条/月", "videos/mo")}（${cycleLabel(item.billingMonths)}）`
  }

  const upgradeExtraCredits =
    activeSubscription && price
      ? Math.max(0, price.videosPerMonth - activeSubscription.videosPerMonth) *
        activeSubscription.billingMonths
      : 0

  return (
    <div className="flex min-h-dvh flex-col">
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

      <PageWidth className="grid max-w-6xl flex-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Left: Package or Upgrade Configurator */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          {cancelledCheckout && (
            <Alert className="border-amber-300/70 bg-amber-50/70 text-amber-950">
              <AlertCircle aria-hidden="true" className="text-amber-700" />
              <AlertDescription className="text-amber-900/90">
                {t(
                  "上次支付未完成且未扣款，可重新选择后支付。",
                  "Previous checkout was cancelled without charge."
                )}
              </AlertDescription>
            </Alert>
          )}

          {catalogError && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden="true" />
              <AlertTitle>
                {t("无法加载 Stripe 价格", "Could not load Stripe catalog")}
              </AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {t(
                    "请检查网络或 Stripe 配置后重试。",
                    "Check connection or Stripe config and retry."
                  )}
                </span>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    setCatalogLoading(true)
                    setCatalogError(false)
                    setReloadNonce((n) => n + 1)
                  }}
                >
                  <RefreshCw data-icon="inline-start" aria-hidden="true" />
                  {t("重试", "Retry")}
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <Card className="gap-0 py-0 shadow-xs">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b px-6 py-4">
              <div className="flex flex-col gap-0.5">
                <CardTitle className="text-base font-semibold">
                  <h1>
                    {isUpgradeMode
                      ? t("升级当前订阅", "Upgrade your plan")
                      : t("选择套餐", "Choose your plan")}
                  </h1>
                </CardTitle>
                <CardDescription className="text-xs">
                  {isUpgradeMode
                    ? t(
                        "仅展示当前周期可升级档位 · 按剩余时间补差额",
                        "Showing available upgrades in your current cycle · Prorated difference"
                      )
                    : t(
                        "每条含 60 秒 · 24 小时交付 · 无建档费",
                        "Up to 60s/video · 24h delivery · No setup fee"
                      )}
                </CardDescription>
              </div>
              <Badge variant="secondary" className="font-medium">
                {activeSubscription
                  ? t(
                      `当前：${familyMeta[activeSubscription.style].shortLabel} ${activeSubscription.videosPerMonth}条/月 · ${cycleLabel(activeSubscription.billingMonths)}`,
                      `Current: ${familyMeta[activeSubscription.style].shortLabel} ${activeSubscription.videosPerMonth}/mo · ${cycleLabel(activeSubscription.billingMonths)}`
                    )
                  : isTrialSelected
                    ? t("一次性体验", "One-time")
                    : t("自动续费", "Auto-renews")}
              </Badge>
            </CardHeader>

            <CardContent className="flex flex-col gap-5 px-6 py-5">
              {isUpgradeMode ? (
                upgradeablePrices.length > 0 ? (
                  <LayoutGroup id="sub-checkout-upgrade-tiers">
                    <div
                      className={cn(
                        "grid grid-cols-1 gap-3",
                        upgradeablePrices.length === 1
                          ? "sm:grid-cols-1"
                          : "sm:grid-cols-2"
                      )}
                    >
                      {upgradeablePrices.map((item) => {
                        const isSelected = selected === item.key
                        const totalCredits = item.videosPerMonth * item.billingMonths
                        const extraCredits =
                          (item.videosPerMonth -
                            (activeSubscription?.videosPerMonth ?? 0)) *
                          item.billingMonths
                        const perMonthDollars =
                          item.amountCents / 100 / item.billingMonths
                        const perVideoDollars =
                          item.amountCents / 100 / totalCredits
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
                                layoutId="sub-checkout-upgrade-active"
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
                              <Badge
                                variant="outline"
                                className="shrink-0 border-emerald-300 bg-emerald-50 px-1.5 py-0 text-[0.625rem] text-emerald-800"
                              >
                                {t(`立即补发 +${extraCredits} 条`, `+${extraCredits} credits now`)}
                              </Badge>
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
                              </div>
                              <span className="font-mono text-[0.6875rem] text-muted-foreground tabular-nums">
                                {item.billingMonths === 1
                                  ? t("每月续费额", "Monthly renewal")
                                  : item.billingMonths === 3
                                    ? t(
                                        `每季 ${formatDollars(item.amountCents / 100)}`,
                                        `${formatDollars(item.amountCents / 100)} / qtr`
                                      )
                                    : t(
                                        `每年 ${formatDollars(item.amountCents / 100)}`,
                                        `${formatDollars(item.amountCents / 100)} / yr`
                                      )}
                              </span>
                            </div>

                            <div className="relative z-10 flex items-center justify-between gap-2 border-t border-border/60 pt-2 text-[0.6875rem] text-muted-foreground tabular-nums">
                              <span className="truncate">
                                {t(`每周期 ${totalCredits} 条`, `${totalCredits} credits / term`)}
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
                ) : (
                  <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/25 p-4 text-sm">
                    <span className="font-semibold text-foreground">
                      {t(
                        `当前已是该周期最高档位（${activeSubscription?.videosPerMonth} 条/月）`,
                        `You are on the highest tier (${activeSubscription?.videosPerMonth} videos/mo)`
                      )}
                    </span>
                    <p className="text-xs text-muted-foreground">
                      {t(
                        "如需变更计费周期、管理付款方式或取消续费，请前往 Stripe 订阅管理。",
                        "Manage billing cycle, payment methods, or cancellation in Stripe Portal."
                      )}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={portalBusy}
                        onClick={() => void openBillingPortal()}
                      >
                        {portalBusy ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <ExternalLink data-icon="inline-start" aria-hidden="true" />
                        )}
                        {t("管理订阅", "Manage subscription")}
                      </Button>
                      <Button asChild size="sm" variant="outline">
                        <Link to={href("workspace")}>{t("返回工作台", "Workspace")}</Link>
                      </Button>
                    </div>
                  </div>
                )
              ) : prices.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {t("暂无可用套餐，请联系支持。", "No active plans available.")}
                </p>
              ) : (
                <>
                  {/* Step 1: Style */}
                  <div className="flex flex-col gap-2.5">
                    <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {t("1. 制作风格", "1. Production style")}
                    </span>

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

                    <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
                      <span>{familyMeta[activeStyle].summary}</span>
                      {lowestPerVideoDollars > 0 && (
                        <span className="font-mono font-medium text-primary tabular-nums">
                          {t("低至 ", "From ")}
                          {formatDollars(
                            Math.round(lowestPerVideoDollars * 100) / 100
                          )}
                          {t("/条", "/vid")}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Step 2: Cycle & Quantity */}
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold tracking-wide text-muted-foreground uppercase">
                        {t("2. 周期与条数", "2. Billing & quantity")}
                      </span>

                      <LayoutGroup id="sub-checkout-billing-toggle">
                        <div
                          role="radiogroup"
                          aria-label={t("计费周期", "Billing term")}
                          className="inline-flex items-center gap-0.5 rounded-lg border border-border/80 bg-muted/60 p-0.5"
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
                                        ? t("每月扣款", "Billed monthly")
                                        : item.billingMonths === 3
                                          ? t(
                                              `每季 ${formatDollars(item.amountCents / 100)}`,
                                              `${formatDollars(item.amountCents / 100)} / qtr`
                                            )
                                          : t(
                                              `每年 ${formatDollars(item.amountCents / 100)}`,
                                              `${formatDollars(item.amountCents / 100)} / yr`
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
                                    {t(`共 ${totalCredits} 条`, `${totalCredits} credits`)}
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
                              <span>{t("电影版新客体验", "Cinematic Trial")}</span>
                              <Badge
                                variant="outline"
                                className="border-brand-gold/50 bg-brand-gold/15 px-1.5 py-0 text-[0.625rem] text-amber-900"
                              >
                                {t("限 1 次", "One-time")}
                              </Badge>
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {t(
                                "1 条约 60 秒电影成片 · 不续费 · 提交前可退",
                                "1 cinematic video (~60s) · No renewal · Refundable before submission"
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
                </>
              )}
            </CardContent>

            <CardFooter className="border-t bg-muted/20 px-6 py-3 text-xs text-muted-foreground">
              {isUpgradeMode
                ? t(
                    "升级立即生效并补发差额额度 · 后续周期按新档位自动续费",
                    "Upgrade applies immediately with prorated credits · Renews at new tier"
                  )
                : t(
                    "超出 60 秒按每 30 秒 $10 计费 · 未用额度顺延 3 个月 · 不含修改",
                    "Over 60s: $10/30s · Unused credits roll over 3 mo · No revisions"
                  )}
            </CardFooter>
          </Card>
        </div>

        {/* Right: Sticky Order Summary + Embedded Stripe Checkout */}
        <Card className="gap-0 py-0 shadow-xs lg:sticky lg:top-20 lg:col-span-5">
          <CardHeader className="border-b px-6 py-4">
            <CardTitle className="text-base font-semibold">
              <h2>
                {isUpgradeMode
                  ? t("升级结算", "Upgrade summary")
                  : t("订单摘要", "Order summary")}
              </h2>
            </CardTitle>
            <CardDescription className="text-xs">
              {t("USD · 安全加密结账", "USD · Encrypted checkout")}
            </CardDescription>
            <CardAction>
              <Badge variant="secondary" className="gap-1">
                <ShieldCheck aria-hidden="true" />
                Stripe
              </Badge>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-col gap-4 px-6 py-5">
            {isUpgradeMode && activeSubscription ? (
              price ? (
                <>
                  <div className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-muted/25 p-3.5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="font-semibold text-foreground">
                          {t(
                            `${activeSubscription.videosPerMonth} 条/月 → ${price.videosPerMonth} 条/月`,
                            `${activeSubscription.videosPerMonth}/mo → ${price.videosPerMonth}/mo`
                          )}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {familyMeta[price.style].shortLabel} ·{" "}
                          {cycleLabel(price.billingMonths)}
                        </span>
                      </div>
                      <Badge
                        variant="outline"
                        className="shrink-0 border-emerald-300 bg-emerald-50 font-mono text-xs text-emerald-800"
                      >
                        {t(`+${upgradeExtraCredits} 条`, `+${upgradeExtraCredits} credits`)}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{t("下个续费周期起", "Next renewal rate")}</span>
                      <span className="font-mono font-medium text-foreground tabular-nums">
                        {formatDollars(price.amountCents / 100)} ·{" "}
                        {cycleLabel(price.billingMonths)}
                      </span>
                    </div>

                    <Separator className="my-0.5" />

                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex flex-col">
                        <span className="text-sm font-medium text-foreground">
                          {t("本次应付差额", "Prorated due today")}
                          <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                            {t("（未含税）", "(excl. tax)")}
                          </span>
                        </span>
                        <span className="text-[0.6875rem] text-muted-foreground">
                          {t("按剩余周期实时折算", "Calculated for remaining term")}
                        </span>
                      </div>
                      <strong className="font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                        {upgradePreview
                          ? formatDollars(upgradePreview.amountDueCents / 100)
                          : "—"}
                      </strong>
                    </div>
                  </div>

                  <CheckoutConsentRows
                    key={price.priceId}
                    price={price}
                    value={consents}
                    onChange={setConsents}
                    disabled={busy}
                  />

                  <EmbeddedUpgradePayment
                    key={`upgrade:${locale}:${price.key}:${price.priceId}`}
                    price={price}
                    approvedConsents={approvedConsents}
                    returnTo={returnTo}
                    setBusy={setBusy}
                    onPreviewUpdate={setUpgradePreview}
                  />
                </>
              ) : (
                <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-muted/25 p-4 text-xs text-muted-foreground">
                  <span>
                    {t(
                      "当前已是最高档位。如需降级或管理续费，请前往 Stripe 门户。",
                      "Already on highest tier. Open Stripe Portal to downgrade or manage renewal."
                    )}
                  </span>
                </div>
              )
            ) : price ? (
              <>
                <div className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-muted/25 p-3.5 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-semibold text-foreground">
                        {selectedPlanTitle(price)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t(
                          `含 ${selectedCredits} 条 1080P 成片（每条 60 秒内）`,
                          `${selectedCredits} × 1080P video ${selectedCredits === 1 ? "credit" : "credits"} (up to 60s)`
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
                          ? t("年付立省", "Annual savings")
                          : t("季付立省", "Quarterly savings")}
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
                        {t("应付总额", "Total due")}
                        <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                          {t("（未含税）", "(excl. tax)")}
                        </span>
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

                <CheckoutConsentRows
                  key={price.priceId}
                  price={price}
                  value={consents}
                  onChange={setConsents}
                  disabled={busy}
                />

                <EmbeddedSubscriptionPayment
                  key={`${locale}:${price.key}:${price.priceId}:${price.amountCents}`}
                  price={price}
                  approvedConsents={approvedConsents}
                  returnTo={returnTo}
                  setBusy={setBusy}
                />
              </>
            ) : (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {t("请在左侧选择套餐。", "Select a plan on the left.")}
              </p>
            )}
          </CardContent>

          <CardFooter className="justify-center border-t bg-muted/20 px-6 py-3 text-xs text-muted-foreground">
            {t(
              "付款后自动发放额度，可在工作台管理订阅与账单",
              "Credits unlock automatically. Manage billing anytime in Workspace"
            )}
          </CardFooter>
        </Card>
      </PageWidth>
      <LegalFooter className="mt-auto" />
    </div>
  )
}
