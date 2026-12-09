import { useEffect, useRef, useState, type FormEvent } from "react"
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router"
import { LayoutGroup, motion } from "motion/react"
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileAudio,
  FileText,
  LockKeyhole,
  LogIn,
  Mail,
  Paperclip,
  ShieldCheck,
  UserRound,
} from "lucide-react"
import { toast } from "sonner"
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
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { CheckoutPayment } from "./checkout-payment"
import {
  annualBillingConfig,
  defaultAddons,
  defaultQuote,
  getAnnualSavingForPlan,
  getMonthlyCounterpartId,
  getScriptAddonPriceForPlan,
  getYearlyCounterpartId,
  hybridOrderId,
  isYearlyPlanId,
  parseRequestedPlanParam,
  resolveDynamicMixPlan,
  stripePreviewPlans,
  type BillingPeriod,
  type ScriptOption,
  type StripePreviewReceipt,
} from "./checkout-catalog"
import {
  demoClientEmail,
  demoClientPassword,
  demoExperienceEnabled,
  formatDollars,
  isTestEnvironment,
  testEnvAccounts,
  useDemo,
  usePortal,
  type CustomQuoteRecord,
  type OrderDraftPayload,
  type Plan,
} from "./demo"
import {
  StripePreviewPayment,
  StripePreviewStatus,
  stripePreviewConfigured,
} from "./stripe-preview-payment"
import { EmailActionPage } from "./email-action-page"
import { BackLink, MarketingHomeLink, PageWidth, TopBar } from "./layout"
import {
  createAuthorizationLink,
  getAuthorizationLinkByToken,
  recordLegalAcceptance,
  type DepictedAuthorizationLink,
} from "./legal/legal-acceptance-store"
import {
  LegalCheckboxRow,
  LegalDocLink,
  LegalFooter,
} from "./legal/legal-components"
import { useV6Studio } from "./v6-store"
import {
  AppMorphIcon,
  checkoutPlanMorphIcons,
  type MorphIconPair,
} from "./morph-icons"

const authModes = ["login", "register", "forgot"] as const
type AuthMode = (typeof authModes)[number]

function resolveAuthDestination(
  query: URLSearchParams,
  href: ReturnType<typeof usePortal>["href"],
  locale: string
) {
  const rawRedirect = query.get("redirect")
  if (rawRedirect && rawRedirect.startsWith(`/${locale}/`)) {
    return rawRedirect
  }
  const checkout =
    query.has("plan") ||
    query.has("quote") ||
    query.has("draft") ||
    rawRedirect === "checkout"
  const next = new URLSearchParams(query)
  next.delete("redirect")
  next.delete("mode")
  next.delete("email_action")
  return (
    href(checkout ? "checkout" : "workspace") +
    (checkout && next.size ? "?" + next.toString() : "")
  )
}

export function AuthPage() {
  const { href, locale } = usePortal()
  const { hash } = useLocation()
  const [query] = useSearchParams()
  const destination = resolveAuthDestination(query, href, locale)
  const emailAction = query.get("email_action")
  if (emailAction === "confirm" || emailAction === "reset") {
    return (
      <EmailActionPage
        key={emailAction + hash}
        action={emailAction}
        destination={destination}
      />
    )
  }
  return <AuthForm destination={destination} />
}

function AuthForm({ destination }: { destination: string }) {
  const { href, t, locale, zh } = usePortal()
  const [query] = useSearchParams()
  const navigate = useNavigate()
  const {
    data,
    isLiveSupabase,
    authLoading,
    authUser,
    signInClient,
    signUpClient,
    signInWithGoogle,
    signInDemoClient,
    sendPasswordReset,
  } = useDemo()
  const [mode, setMode] = useState<AuthMode>(() => {
    const raw = query.get("mode")?.trim().toLowerCase()
    if (raw === "register" || raw === "signup") return "register"
    if (raw === "forgot" || raw === "recover" || raw === "reset") return "forgot"
    return "login"
  })
  const shouldPrefillDemo = !isLiveSupabase || demoExperienceEnabled
  const [email, setEmail] = useState(() =>
    shouldPrefillDemo && query.get("mode") !== "register"
      ? data.account.email || demoClientEmail
      : ""
  )
  const [password, setPassword] = useState(() =>
    shouldPrefillDemo && query.get("mode") !== "register"
      ? demoClientPassword
      : ""
  )
  const [showPassword, setShowPassword] = useState(false)
  const [name, setName] = useState("")
  const [resetSent, setResetSent] = useState(false)
  const [registrationSent, setRegistrationSent] = useState(false)
  const [signupAccepted, setSignupAccepted] = useState(false)
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const labels = {
    login: t("登录", "Sign in"),
    register: t("注册", "Create account"),
    forgot: t("找回密码", "Reset password"),
  }

  const isDemoLogin =
    shouldPrefillDemo &&
    email.trim().toLowerCase() === demoClientEmail &&
    password === demoClientPassword

  if (isLiveSupabase && authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Spinner className="size-6 text-primary" />
      </div>
    )
  }

  if (isLiveSupabase && authUser) {
    return <Navigate to={destination} replace />
  }

  function finishDemo(address: string, displayName?: string) {
    signInDemoClient(address, displayName)
    void navigate(destination)
  }

  async function handleGoogle() {
    setError("")
    if (mode === "register" && !signupAccepted) {
      setError(
        t(
          "请先勾选确认年满 18 岁并同意《客户协议》与《隐私政策》。",
          "Please confirm you are 18+ and agree to the Customer Agreement and Privacy Policy."
        )
      )
      return
    }
    if (mode === "register") {
      recordLegalAcceptance({
        flow: "signup",
        accountId: "google-signup",
        accountEmail: email.trim(),
        documentNames: [
          "NextGenAvatar Customer Agreement",
          "NextGenAvatar Privacy Policy",
          "Notice at Collection",
        ],
        checkboxesChecked: [
          {
            id: "signup_age_business_agreement",
            text: "I am 18 or older and am using NextGenAvatar for my business or profession. I agree to the Customer Agreement and acknowledge the Privacy Policy.",
            checked: true,
          },
        ],
        locale,
      })
    }
    const target = new URL(destination, window.location.origin).href
    const res = await signInWithGoogle(target)
    if (!res.ok) {
      toast.info(
        res.reason === "not_configured"
          ? t(
              "当前环境尚未配置云端登录服务，请确认已配置环境变量并重新部署。",
              "Cloud sign-in is not configured in this environment yet."
            )
          : t(
              "Google 登录暂时不可用，请稍后重试或使用邮箱密码登录。",
              "Google sign-in is temporarily unavailable. Please try again or continue with email."
            )
      )
    }
  }

  async function quickSignInTestClient() {
    if (submitting) return
    setError("")
    const { email: testEmail, password: testPassword } = testEnvAccounts.client
    setEmail(testEmail)
    setPassword(testPassword)
    if (!isLiveSupabase) {
      finishDemo(testEmail, testEnvAccounts.client.name)
      return
    }
    setSubmitting(true)
    try {
      const res = await signInClient(testEmail, testPassword)
      if (!res.ok) {
        setError(
          t(
            "测试客户账号登录失败，请先在测试 Supabase 执行 supabase/seed_test_environment.sql 初始化账号。",
            "Test account sign-in failed. Run supabase/seed_test_environment.sql in your test Supabase SQL Editor first."
          )
        )
        return
      }
      toast.success(t("已登录测试客户工作台", "Signed in as test client"))
      void navigate(destination, { replace: true })
    } finally {
      setSubmitting(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError("")
    setResetSent(false)
    setRegistrationSent(false)

    function emailActionUrl(action: "confirm" | "reset") {
      const target = new URL(href("auth"), window.location.origin)
      if (action === "confirm") target.search = query.toString()
      target.searchParams.delete("mode")
      target.searchParams.set("email_action", action)
      return target.href
    }

    if (mode === "forgot") {
      setSubmitting(true)
      try {
        const res = await sendPasswordReset(email.trim(), emailActionUrl("reset"))
        if (!res.ok) {
          setError(
            t(
              "重置邮件发送失败，请稍后重试。",
              "Could not send reset email. Please try again later."
            )
          )
          return
        }
        setResetSent(true)
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (!isLiveSupabase && mode === "login") {
      finishDemo(email.trim(), name.trim())
      return
    }

    if (
      mode === "login" &&
      demoExperienceEnabled &&
      email.trim().toLowerCase() === demoClientEmail &&
      password === demoClientPassword
    ) {
      signInDemoClient(demoClientEmail)
      toast.success(t("已进入演示工作台", "Signed in to demo workspace"))
      void navigate(destination, { replace: true })
      return
    }

    if (mode === "register" && !signupAccepted) {
      setError(
        t(
          "请先勾选确认年满 18 岁并同意《客户协议》与《隐私政策》。",
          "Please confirm you are 18+ and agree to the Customer Agreement and Privacy Policy."
        )
      )
      return
    }

    setSubmitting(true)
    try {
      const res =
        mode === "register"
          ? await signUpClient(
              name.trim(),
              email.trim(),
              password,
              emailActionUrl("confirm"),
              locale
            )
          : await signInClient(email.trim(), password)
      if (!res.ok) {
        if (res.reason === "email_not_confirmed") {
          setError(
            t("请先验证您的邮箱，再登录。", "Confirm your email before signing in.")
          )
        } else if (
          res.reason === "not_configured" ||
          res.reason === "email_confirmation_disabled"
        ) {
          setError(
            t("邮箱注册暂不可用，请稍后重试。", "Email registration is temporarily unavailable.")
          )
        } else {
          setError(
            mode === "register"
              ? t(
                  "注册未能完成，请检查邮箱与密码，或稍后重试。",
                  "Could not complete registration. Check your email and password, or try again later."
                )
              : t("邮箱或密码不正确，请检查后重试。", "Invalid email or password. Please try again.")
          )
        }
        return
      }
      if (mode === "register") {
        recordLegalAcceptance({
          flow: "signup",
          accountId: "email-signup",
          accountEmail: email.trim(),
          documentNames: [
            "NextGenAvatar Customer Agreement",
            "NextGenAvatar Privacy Policy",
            "Notice at Collection",
          ],
          checkboxesChecked: [
            {
              id: "signup_age_business_agreement",
              text: "I am 18 or older and am using NextGenAvatar for my business or profession. I agree to the Customer Agreement and acknowledge the Privacy Policy.",
              checked: true,
            },
          ],
          locale,
        })
        setRegistrationSent(true)
        setPassword("")
        return
      }
      toast.success(t("已登录工作台", "Signed in to workspace"))
      void navigate(destination, { replace: true })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title={t("客户服务平台", "Client Service Platform")} />
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-8 sm:px-8">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <MarketingHomeLink className="inline-flex items-center gap-3 text-left">
            <img
              src="/portal-media/nextgen-avatar-mark-small.png"
              alt=""
              width={44}
              height={40}
              decoding="async"
              className="h-10 w-auto shrink-0 object-contain"
            />
            <div className="flex flex-col leading-none">
              <span className="font-serif text-2xl font-bold tracking-tight text-foreground">
                NextGen Avatar
              </span>
              <span className="mt-1 text-xs font-medium text-muted-foreground">
                by 2301 Pictures
              </span>
            </div>
          </MarketingHomeLink>
          <p className="max-w-sm text-xs text-muted-foreground">
            {t(
              "人工精制 AI 数字人短视频、品牌广告与影视制作",
              "Human-directed AI films, ads and digital humans."
            )}
          </p>
        </div>

        <Card className="w-full max-w-md shadow-sm">
          <CardHeader className="gap-1.5 text-center">
            <CardTitle className="text-lg font-semibold tracking-tight">
              <h1>
                {mode === "login"
                  ? t("登录客户工作台", "Sign in to your workspace")
                  : labels[mode]}
              </h1>
            </CardTitle>
            <CardDescription className="text-xs">
              {t(
                "查看订单进度、在线审片确认与下载 1080P 正式成片",
                "Manage your avatar video orders, reviews, and 1080P deliveries."
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <Tabs
              value={mode}
              onValueChange={(value) => {
                if (submitting) return
                const nextMode = value as AuthMode
                setMode(nextMode)
                setShowPassword(false)
                setResetSent(false)
                setRegistrationSent(false)
                setSignupAccepted(false)
                setError("")
                if (
                  nextMode !== "login" &&
                  email.trim().toLowerCase() === demoClientEmail &&
                  password === demoClientPassword
                ) {
                  setEmail("")
                  setPassword("")
                } else if (
                  nextMode === "login" &&
                  shouldPrefillDemo &&
                  !email.trim() &&
                  !password
                ) {
                  setEmail(demoClientEmail)
                  setPassword(demoClientPassword)
                }
              }}
            >
              <TabsList
                aria-label={t("账号操作", "Account actions")}
                className="grid w-full grid-cols-3"
              >
                {authModes.map((value) => (
                  <TabsTrigger key={value} value={value} disabled={submitting}>
                    {labels[value]}
                  </TabsTrigger>
                ))}
              </TabsList>
              {authModes.map((panel) => (
                <TabsContent
                  key={panel}
                  value={panel}
                  className="mt-5 flex flex-col gap-5"
                >
                  {panel !== "forgot" && (
                    <div className="flex flex-col gap-4">
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        className="w-full"
                        disabled={submitting}
                        onClick={() => void handleGoogle()}
                      >
                        <img
                          src="/portal-media/google-g.png"
                          width={16}
                          height={16}
                          alt=""
                          data-icon="inline-start"
                        />
                        {t("使用 Google 登录", "Continue with Google")}
                      </Button>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <Separator className="min-w-0 flex-1" />
                        <span>
                          {t("或使用工作邮箱密码", "Or continue with email")}
                        </span>
                        <Separator className="min-w-0 flex-1" />
                      </div>
                    </div>
                  )}
                  <form onSubmit={(event) => void submit(event)}>
                    <FieldGroup className="gap-4">
                      {panel === "register" && (
                        <Field>
                          <FieldLabel htmlFor="auth-name">
                            {t("姓名", "Name")}
                          </FieldLabel>
                          <InputGroup className="h-10">
                            <InputGroupAddon>
                              <UserRound aria-hidden="true" />
                            </InputGroupAddon>
                            <InputGroupInput
                              id="auth-name"
                              value={name}
                              onChange={(event) => setName(event.target.value)}
                              autoComplete="name"
                              required
                            />
                          </InputGroup>
                        </Field>
                      )}
                      <Field>
                        <FieldLabel htmlFor={"auth-" + panel + "-email"}>
                          {t("邮箱地址", "Email address")}
                        </FieldLabel>
                        <InputGroup className="h-10">
                          <InputGroupAddon>
                            <Mail aria-hidden="true" />
                          </InputGroupAddon>
                          <InputGroupInput
                            id={"auth-" + panel + "-email"}
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(event) => {
                              setEmail(event.target.value)
                              setError("")
                            }}
                            required
                          />
                        </InputGroup>
                      </Field>
                      {panel !== "forgot" && (
                        <Field>
                          <FieldLabel htmlFor={"auth-" + panel + "-password"}>
                            {t("密码", "Password")}
                          </FieldLabel>
                          <InputGroup className="h-10">
                            <InputGroupAddon>
                              <LockKeyhole aria-hidden="true" />
                            </InputGroupAddon>
                            <InputGroupInput
                              id={"auth-" + panel + "-password"}
                              type={showPassword ? "text" : "password"}
                              autoComplete={
                                panel === "register"
                                  ? "new-password"
                                  : "current-password"
                              }
                              value={password}
                              onChange={(event) => {
                                setPassword(event.target.value)
                                setError("")
                              }}
                              minLength={6}
                              required
                            />
                            <InputGroupAddon align="inline-end">
                              <InputGroupButton
                                size="icon-sm"
                                aria-label={
                                  showPassword
                                    ? t("隐藏密码", "Hide password")
                                    : t("显示密码", "Show password")
                                }
                                onClick={() =>
                                  setShowPassword((value) => !value)
                                }
                              >
                                {showPassword ? (
                                  <EyeOff aria-hidden="true" />
                                ) : (
                                  <Eye aria-hidden="true" />
                                )}
                              </InputGroupButton>
                            </InputGroupAddon>
                          </InputGroup>
                        </Field>
                      )}
                      {panel === "register" && (
                        <LegalCheckboxRow
                          id="auth-signup-consent"
                          checked={signupAccepted}
                          invalid={Boolean(error && !signupAccepted)}
                          onCheckedChange={(checked) => {
                            setSignupAccepted(checked)
                            if (checked) setError("")
                          }}
                          className="rounded-lg border border-border/80 bg-muted/20 px-3 py-2"
                        >
                          {zh ? (
                            <>
                              我已年满 18 岁并用于商业/职业用途，同意{" "}
                              <LegalDocLink to="/terms">《客户协议》</LegalDocLink>
                              与{" "}
                              <LegalDocLink to="/privacy">《隐私政策》</LegalDocLink>
                              。
                            </>
                          ) : (
                            <>
                              I am 18+, using this for business, and agree to the{" "}
                              <LegalDocLink to="/terms">
                                Customer Agreement
                              </LegalDocLink>{" "}
                              and{" "}
                              <LegalDocLink to="/privacy">
                                Privacy Policy
                              </LegalDocLink>
                              .
                            </>
                          )}
                        </LegalCheckboxRow>
                      )}
                      {error && (
                        <Alert variant="destructive">
                          <AlertDescription>{error}</AlertDescription>
                        </Alert>
                      )}
                      {panel === "login" && (
                        <p className="text-center text-xs leading-relaxed text-muted-foreground">
                          {t(
                            "登录即表示您适用最新的",
                            "By signing in you remain subject to the"
                          )}{" "}
                          <LegalDocLink to="/terms">
                            {t("客户协议", "Customer Agreement")}
                          </LegalDocLink>{" "}
                          {t("与", "and")}{" "}
                          <LegalDocLink to="/privacy">
                            {t("隐私政策", "Privacy Policy")}
                          </LegalDocLink>
                          .
                        </p>
                      )}
                      <Button
                        type="submit"
                        size="lg"
                        className="w-full"
                        disabled={submitting}
                      >
                        {submitting ? (
                          <Spinner data-icon="inline-start" />
                        ) : panel === "forgot" ? (
                          <Mail data-icon="inline-start" aria-hidden="true" />
                        ) : (
                          <LogIn data-icon="inline-start" aria-hidden="true" />
                        )}
                        {submitting
                          ? panel === "forgot"
                            ? t("正在发送重置邮件…", "Sending reset email…")
                            : panel === "register"
                              ? t("正在发送验证邮件…", "Sending confirmation email…")
                              : t("正在登录…", "Signing in…")
                          : panel === "login"
                            ? isDemoLogin
                              ? t("登录演示工作台", "Sign in to demo workspace")
                              : t("登录工作台", "Sign in to workspace")
                            : panel === "forgot"
                              ? t("发送重置链接", "Send reset link")
                              : labels.register}
                      </Button>
                      {panel === "login" &&
                        isTestEnvironment &&
                        demoExperienceEnabled && (
                        <div className="flex flex-col gap-3 pt-1">
                          <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <Separator className="min-w-0 flex-1" />
                            <span>
                              {t("测试环境快捷登录", "Test environment quick sign-in")}
                            </span>
                            <Separator className="min-w-0 flex-1" />
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={submitting}
                            className="h-auto justify-between gap-3 px-3 py-2 text-left"
                            onClick={() => void quickSignInTestClient()}
                          >
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate text-sm font-medium">
                                {testEnvAccounts.client.name}
                              </span>
                              <span className="truncate font-mono text-[0.6875rem] text-muted-foreground">
                                {testEnvAccounts.client.email}
                              </span>
                            </span>
                            <Badge variant="secondary">
                              {t("测试客户", "Test client")}
                            </Badge>
                          </Button>
                        </div>
                      )}
                      {panel === "forgot" && resetSent && (
                        <Alert>
                          <CheckCircle2 aria-hidden="true" />
                          <AlertDescription>
                            {t(
                              "如果该邮箱已注册，您会收到密码重置邮件。",
                              "If this email is registered, you will receive a password reset email."
                            )}
                          </AlertDescription>
                        </Alert>
                      )}
                      {panel === "register" && registrationSent && (
                        <Alert>
                          <CheckCircle2 aria-hidden="true" />
                          <AlertDescription>
                            {t(
                              "请查收 NextGen Avatar 的验证邮件，点击链接完成注册。若已有账号，可直接登录。",
                              "Check your inbox for a NextGen Avatar confirmation email to finish signing up. If you already have an account, sign in."
                            )}
                          </AlertDescription>
                        </Alert>
                      )}
                    </FieldGroup>
                  </form>
                </TabsContent>
              ))}
            </Tabs>
          </CardContent>
          {isTestEnvironment && demoExperienceEnabled && (
            <CardFooter className="justify-between border-t bg-muted/25 py-3 text-xs text-muted-foreground">
              <span>{t("测试环境 · 内部制作后台", "Test env · Studio Console")}</span>
              <Link
                to={href("admin/login")}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("前往管理后台登录 →", "Studio Console sign in →")}
              </Link>
            </CardFooter>
          )}
        </Card>
      </main>
      <LegalFooter />
    </div>
  )
}

export function CheckoutPage() {
  const [query] = useSearchParams()
  return <CheckoutForm key={JSON.stringify([query.get("plan"), query.get("quote")])} />
}

function CheckoutForm() {
  const { href, t, zh, locale } = usePortal()
  const { refresh: refreshEntitlements } = useV6Studio()
  const navigate = useNavigate()
  const [query, setQuery] = useSearchParams()
  const {
    data,
    authUser,
    isLiveSupabase,
    refreshFromSupabase,
    createOrder,
    loadCustomQuote,
    setPortalTransition,
    finishPortalTransition,
    clearPortalTransition,
  } = useDemo()
  const amount = Number(query.get("amount"))
  const quota = Number(query.get("quota"))
  const quote = query.get("quote")?.trim() || ""
  const draftId = query.get("draft")?.trim() || ""
  const queryProject = query.get("project")?.trim().slice(0, 80) ?? ""
  const hasStripeReturn = Boolean(query.get("stripe_session"))
  const [acceptCheckoutTerms, setAcceptCheckoutTerms] =
    useState(hasStripeReturn)
  const [whoAppears, setWhoAppears] = useState<"me" | "other" | null>(null)
  const [otherPersonName, setOtherPersonName] = useState("")
  const [otherPersonEmail, setOtherPersonEmail] = useState("")
  const [issuedAuthLink, setIssuedAuthLink] =
    useState<DepictedAuthorizationLink | null>(null)
  const [dbQuote, setDbQuote] = useState<CustomQuoteRecord | null>(null)
  const [draftPayload, setDraftPayload] = useState<OrderDraftPayload | null>(
    null
  )

  useEffect(() => {
    if (!draftId) return
    let active = true
    void fetch(`/api/storage/draft?id=${encodeURIComponent(draftId)}`, {
      headers: { Accept: "application/json" },
    })
      .then(async (res) => {
        if (!res.ok) return null
        const json = (await res.json()) as { draft?: OrderDraftPayload }
        return json.draft ?? null
      })
      .then((loaded) => {
        if (active) setDraftPayload(loaded)
      })
      .catch(() => {
        if (active) setDraftPayload(null)
      })
    return () => {
      active = false
    }
  }, [draftId])

  const activeDraftPayload =
    draftId && draftPayload?.draftId === draftId ? draftPayload : null

  useEffect(() => {
    if (!quote) return
    let active = true
    void loadCustomQuote(quote).then((record) => {
      if (active) setDbQuote(record)
    })
    return () => {
      active = false
    }
  }, [quote, loadCustomQuote])

  const activeDbQuote = dbQuote && dbQuote.id === quote ? dbQuote : null
  const quoteBlocked =
    activeDbQuote !== null && activeDbQuote.status !== "open"
  const resolvedQuoteAmount = activeDbQuote?.amountDollars ?? amount
  const resolvedQuoteQuota = activeDbQuote?.videoCount ?? quota
  const resolvedQuoteName = activeDbQuote?.projectName || queryProject || quote
  const quotedPlan: Plan | undefined =
    quote &&
    !quoteBlocked &&
    Number.isFinite(resolvedQuoteAmount) &&
    resolvedQuoteAmount > 0 &&
    Number.isSafeInteger(resolvedQuoteQuota) &&
    resolvedQuoteQuota > 0
      ? {
          id: "quote",
          zh: "定制报价 · " + resolvedQuoteName,
          en: "Custom quote · " + resolvedQuoteName,
          count: resolvedQuoteQuota,
          price: resolvedQuoteAmount,
          active: true,
        }
      : undefined
  const rawRequestedPlanParam = query.get("plan")?.trim() || ""
  const rawReturnTo = query.get("returnTo")?.trim() || ""
  const stripeSessionId = query.get("stripe_session")
  const requestedReturnTo = rawReturnTo.startsWith(`/${locale}/`)
    ? rawReturnTo
    : null
  useEffect(() => {
    if (typeof window === "undefined") return
    if (requestedReturnTo) {
      window.sessionStorage.setItem("nextgen_checkout_return_to", requestedReturnTo)
    } else if (!stripeSessionId) {
      window.sessionStorage.removeItem("nextgen_checkout_return_to")
    }
  }, [requestedReturnTo, stripeSessionId])
  const {
    basePlanId: requestedPlanId,
    scriptOption: requestedScriptOption,
    billing: requestedBilling,
  } = parseRequestedPlanParam(rawRequestedPlanParam)
  const rawActivePlans = data.plans.filter((item) => item.active !== false)
  // Synthesize missing *-yearly plans dynamically if DB hasn't run v3 migration yet
  const synthesizedYearlyPlans: Plan[] = []
  for (const item of rawActivePlans) {
    const yearlyId = getYearlyCounterpartId(item.id)
    if (
      yearlyId &&
      !rawActivePlans.some((existing) => existing.id === yearlyId)
    ) {
      const monthlyBase =
        item.renewal && item.renewal > 0 && item.renewal < item.price
          ? item.renewal
          : item.price
      const presetYearly = stripePreviewPlans.find((p) => p.id === yearlyId)
      synthesizedYearlyPlans.push({
        id: yearlyId,
        zh: presetYearly?.zh ?? `${item.zh}（年付）`,
        en: presetYearly?.en ?? `${item.en} (Yearly)`,
        tagZh: "送 1 个月",
        tagEn: "1 month free",
        count: item.count * annualBillingConfig.serviceMonths,
        price:
          Math.round(monthlyBase * annualBillingConfig.billedMonths * 100) /
          100,
        regular:
          Math.round(monthlyBase * annualBillingConfig.serviceMonths * 100) /
          100,
        active: true,
      })
    }
  }
  const activePlans = [...rawActivePlans, ...synthesizedYearlyPlans]
  const fallbackRequestedPlan =
    requestedPlanId &&
    !activePlans.some((item) => item.id === requestedPlanId)
      ? (stripePreviewPlans.find(
          (item) => item.id === requestedPlanId && item.id !== "quote"
        ) ?? resolveDynamicMixPlan(requestedPlanId))
      : undefined
  const basePlans = fallbackRequestedPlan
    ? [fallbackRequestedPlan, ...activePlans]
    : activePlans
  const plans = quotedPlan
    ? [...basePlans, quotedPlan]
    : basePlans.length
      ? basePlans
      : [defaultQuote]
  const ownOrders = data.orders.filter((value) =>
    authUser && !authUser.isDemo && value.clientId
      ? value.clientId === authUser.id
      : value.client === data.account.name
  )
  const isRepeatCustomer = ownOrders.length > 0
  const isTrialLocked = (item: Plan) =>
    item.id === "trial" && isRepeatCustomer
  const isRenewalApplied = (item: Plan) =>
    isRepeatCustomer &&
    item.id !== "quote" &&
    !isYearlyPlanId(item.id) &&
    Boolean(item.renewal && item.renewal > 0 && item.renewal < item.price)
  const getEffectivePlanPrice = (item: Plan) =>
    isRenewalApplied(item) && item.renewal ? item.renewal : item.price

  const selectablePlans = plans.filter((item) => !isTrialLocked(item))
  const activeAddons = data.addons.filter((item) => item.active)
  const professionalScriptAddon = activeAddons.find((a) => a.id === "script")
  const creativeScriptAddon = activeAddons.find(
    (a) => a.id === "creative-script"
  )
  const extraNonScriptAddons = activeAddons.filter(
    (a) => a.id !== "script" && a.id !== "creative-script"
  )

  const [billing, setBilling] = useState<BillingPeriod>(requestedBilling)
  const [choice, setChoice] = useState<string>()
  const requestedTrialWhileRepeat =
    requestedPlanId === "trial" && isRepeatCustomer && !quotedPlan
  const isDemoCheckout = isTestEnvironment && (!isLiveSupabase || authUser?.isDemo)
  const stripeSession = stripePreviewConfigured ? stripeSessionId : null
  const [scriptOption, setScriptOption] = useState<ScriptOption>(() => {
    if (Boolean(stripeSession) && query.get("creative") === "1") {
      return "creative"
    }
    if (Boolean(stripeSession) && query.get("script") === "1") {
      return "professional"
    }
    return requestedScriptOption
  })
  const [selectedAddons, setSelectedAddons] = useState<Record<string, boolean>>(
    () => ({
      duration: Boolean(stripeSession) && query.get("duration") === "1",
    })
  )
  const [completedPayment, setCompletedPayment] = useState<{
    orderId: string
    draftReturnTo: string | null
  }>()
  const created = completedPayment?.orderId
  const draftReturnTo = completedPayment?.draftReturnTo
  const paymentSuccessPath = draftReturnTo ?? href("workspace")
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState<StripePreviewReceipt>()
  const startedConfirmRef = useRef("")
  const redirectedOrderRef = useRef("")

  useEffect(() => {
    if (!stripeSession || isDemoCheckout || created) return
    if (startedConfirmRef.current === stripeSession) return
    startedConfirmRef.current = stripeSession
    setPortalTransition({
      portal: "client",
      step: 0,
      captionZh: "正在确认付款结果…",
      captionEn: "Confirming your payment…",
    })
  }, [stripeSession, isDemoCheckout, created, setPortalTransition])

  useEffect(() => {
    if (!created) return
    if (!draftReturnTo) {
      clearPortalTransition()
      return
    }
    if (redirectedOrderRef.current === created) return
    redirectedOrderRef.current = created
    setPortalTransition({
      portal: "client",
      step: 1,
      captionZh: "付款成功，正在返回视频创建步骤…",
      captionEn: "Payment confirmed · Returning to your video draft…",
    })
    window.setTimeout(() => {
      void navigate(paymentSuccessPath, { replace: true })
      finishPortalTransition("client", {
        zh: "权益已入账",
        en: "Credits added",
      })
    }, 600)
  }, [
    created,
    draftReturnTo,
    paymentSuccessPath,
    navigate,
    setPortalTransition,
    finishPortalTransition,
    clearPortalTransition,
  ])
  const locked = Boolean(created || stripeSession) || busy
  const selected =
    selectablePlans.find((item) => item.id === choice) ??
    quotedPlan ??
    selectablePlans.find((item) => item.id === requestedPlanId) ??
    selectablePlans.find(
      (item) => item.id === "presenter-4" || (!item.id.endsWith("-single") && !isYearlyPlanId(item.id))
    ) ??
    selectablePlans[0] ??
    plans[0]
  const plan =
    plans.find((item) => item.id === receipt?.planId) ??
    stripePreviewPlans.find((item) => item.id === receipt?.planId) ??
    selected
  const professionalScriptFee = getScriptAddonPriceForPlan(
    plan,
    "professional",
    professionalScriptAddon?.price ?? defaultAddons.script
  )
  const creativeScriptFee = getScriptAddonPriceForPlan(
    plan,
    "creative",
    creativeScriptAddon?.price ?? defaultAddons.creativeScript
  )
  const activeScriptFee =
    scriptOption === "creative"
      ? creativeScriptFee
      : scriptOption === "professional"
        ? professionalScriptFee
        : 0
  const selectedExtraAddonList = extraNonScriptAddons.filter(
    (item) => selectedAddons[item.id]
  )
  const extraAddonsTotal = selectedExtraAddonList.reduce(
    (sum, item) => sum + item.price,
    0
  )
  const addonsTotal = activeScriptFee + extraAddonsTotal
  const effectivePlanPrice = getEffectivePlanPrice(plan)
  const annualSaving = getAnnualSavingForPlan(plan)
  const renewalDiscount =
    isRenewalApplied(plan) &&
    (!receipt || receipt.total < plan.price + addonsTotal)
      ? plan.price - effectivePlanPrice
      : 0
  const total = receipt?.total ?? effectivePlanPrice + addonsTotal
  const stripeExtras = {
    script: scriptOption === "professional",
    creativeScript: scriptOption === "creative",
    duration: Boolean(selectedAddons.duration),
  }
  const activeAddonIds = [
    ...(scriptOption === "professional"
      ? ["script"]
      : scriptOption === "creative"
        ? ["creative-script"]
        : []),
    ...selectedExtraAddonList.map((item) => item.id),
  ]
  const stripeAddonPayload = [
    ...(scriptOption === "professional"
      ? [
          {
            name: zh
              ? (professionalScriptAddon?.zh ?? "专业口播脚本撰写")
              : (professionalScriptAddon?.en ?? "Professional Scriptwriting"),
            price: professionalScriptFee,
          },
        ]
      : scriptOption === "creative"
        ? [
            {
              name: zh
                ? (creativeScriptAddon?.zh ?? "深度原创脚本撰写")
                : (creativeScriptAddon?.en ?? "Creative Scriptwriting"),
              price: creativeScriptFee,
            },
          ]
        : []),
    ...selectedExtraAddonList.map((item) => ({
      name: zh ? item.zh : item.en,
      price: item.price,
    })),
  ]
  const useStripe = stripePreviewConfigured && !isDemoCheckout && total > 0

  const isTrialPlan = plan.id === "trial"
  const allCheckoutConsentsAccepted = acceptCheckoutTerms

  function selectPlanChoice(nextPlanId: string) {
    setChoice(nextPlanId)
    if (!stripeSession) {
      setAcceptCheckoutTerms(false)
    }
  }

  function completeCheckout(orderId: string) {
    const storedReturnTo = stripeSessionId
      ? window.sessionStorage.getItem("nextgen_checkout_return_to")
      : null
    window.sessionStorage.removeItem("nextgen_checkout_return_to")
    recordLegalAcceptance({
      flow: "checkout",
      accountId: authUser?.id || "demo-client",
      accountEmail: data.account.email || authUser?.email || "",
      orderOrProjectRef: orderId,
      documentNames: [
        "NextGenAvatar Customer Agreement",
        "NextGenAvatar Privacy Policy",
        "Billing, Automatic Renewal, Cancellation and Refund Policy",
        "Notice at Collection",
      ],
      checkboxesChecked: [
        {
          id: "checkout_unified_agreement",
          text: "Customer Agreement (incl. arbitration & class-action waiver), Privacy Policy, Billing & Refunds, auto-renewal (if applicable), personal authorization, and script responsibility",
          checked: acceptCheckoutTerms,
        },
      ],
      metadata: {
        planId: plan.id,
        totalUsd: total,
        isTrial: isTrialPlan,
      },
      locale,
    })
    setCompletedPayment({
      orderId,
      draftReturnTo:
        requestedReturnTo ??
        (storedReturnTo?.startsWith(`/${locale}/`) ? storedReturnTo : null),
    })
  }

  async function recordPayment(paid: StripePreviewReceipt) {
    if (!paid.orderId) return
    await refreshFromSupabase()
    await refreshEntitlements()
    setReceipt(paid)
    completeCheckout(paid.orderId)
  }

  function resumeCheckout() {
    setQuery(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete("stripe_session")
        return next
      },
      { replace: true }
    )
  }

  async function copyOrderId(orderId: string) {
    try {
      await navigator.clipboard.writeText(orderId)
      setCopied(true)
      toast.success(t("订单号已复制", "Order ID copied"))
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.info(orderId)
    }
  }

  const trialPlan = plans.find((item) => item.id === "trial")
  const presenterPlans = plans
    .filter((item) => item.id.startsWith("presenter-"))
    .sort((a, b) => a.count - b.count)
  const cinematicPlans = plans
    .filter((item) => item.id.startsWith("cinematic-"))
    .sort((a, b) => a.count - b.count)
  const otherStandardPlans = plans
    .filter(
      (item) =>
        item.id !== "trial" &&
        item.id !== "quote" &&
        !item.id.startsWith("presenter-") &&
        !item.id.startsWith("cinematic-")
    )
    .sort((a, b) => a.count - b.count)

  type PlanFamily = "presenter" | "cinematic" | "other"
  const families: {
    id: PlanFamily
    shortLabel: string
    title: string
    summary: string
    morph: MorphIconPair
    items: Plan[]
  }[] = [
    ...(presenterPlans.length > 0
      ? [
          {
            id: "presenter" as const,
            shortLabel: t("标准口播", "Standard"),
            title: t("AI 标准口播", "AI Presenter"),
            summary: t(
              "单机位自然口播 · 适合科普与日常更新",
              "Single-angle delivery · Ideal for explainers & updates"
            ),
            morph: checkoutPlanMorphIcons.presenter,
            items: presenterPlans,
          },
        ]
      : []),
    ...(cinematicPlans.length > 0
      ? [
          {
            id: "cinematic" as const,
            shortLabel: t("电影口播", "Cinematic"),
            title: t("AI 电影口播", "AI Cinematic"),
            summary: t(
              "多场景电影运镜 · 适合广告与品牌发布",
              "Multi-scene cinematography · Built for launches & ads"
            ),
            morph: checkoutPlanMorphIcons.cinematic,
            items: cinematicPlans,
          },
        ]
      : []),
    ...(otherStandardPlans.length > 0
      ? [
          {
            id: "other" as const,
            shortLabel: t("混合套餐", "Hybrid"),
            title: t("标准 + 电影混合套餐", "Hybrid & Mixed Plans"),
            summary: t(
              "标准与电影组合 · 含 6+2 个人品牌特惠套餐",
              "Standard + Cinematic bundles · Includes 6+2 Hybrid offer"
            ),
            morph: checkoutPlanMorphIcons.other,
            items: otherStandardPlans,
          },
        ]
      : []),
  ]

  const derivedFamily: PlanFamily = plan.id.startsWith("cinematic-")
    ? "cinematic"
    : plan.id.startsWith("presenter-")
      ? "presenter"
      : otherStandardPlans.some((item) => item.id === plan.id)
        ? "other"
        : (families[0]?.id ?? "presenter")
  const [preferredFamily, setPreferredFamily] = useState<PlanFamily | null>(null)
  const activeFamilyId =
    plan.id === "trial" || plan.id === "quote"
      ? (preferredFamily ?? families[0]?.id ?? "presenter")
      : derivedFamily
  const activeFamily =
    families.find((f) => f.id === activeFamilyId) ?? families[0]
  const isQuoteSelected = Boolean(quotedPlan && plan.id === "quote")
  const springTransition = {
    type: "spring" as const,
    stiffness: 420,
    damping: 34,
    mass: 0.88,
  }

  function selectFamily(familyId: PlanFamily) {
    if (locked) return
    setPreferredFamily(familyId)
    const target = families.find((f) => f.id === familyId)
    if (target && target.items.length > 0) {
      const preferredTier =
        target.items.find(
          (item) =>
            !item.id.endsWith("-single") &&
            (familyId === "other" ||
              (billing === "yearly"
                ? isYearlyPlanId(item.id)
                : !isYearlyPlanId(item.id)))
        ) ??
        target.items.find((item) => !item.id.endsWith("-single")) ??
        target.items[0]
      selectPlanChoice(preferredTier.id)
    }
  }

  function selectBilling(nextBilling: BillingPeriod) {
    if (locked || nextBilling === billing) return
    setBilling(nextBilling)
    if (
      plan.id.startsWith("presenter-") ||
      plan.id.startsWith("cinematic-")
    ) {
      if (plan.id.endsWith("-single")) return
      const nextId =
        nextBilling === "yearly"
          ? getYearlyCounterpartId(plan.id)
          : getMonthlyCounterpartId(plan.id)
      if (nextId && plans.some((item) => item.id === nextId)) {
        selectPlanChoice(nextId)
      }
    }
  }

  return (
    <>
      <TopBar title={t("套餐确认与支付 (USD)", "Package & payment (USD)")}>
        <BackLink to={href("workspace")}>
          {t("返回工作台", "Back to workspace")}
        </BackLink>
        <span className="hidden text-xs text-muted-foreground lg:inline">
          {data.account.email}
        </span>
      </TopBar>
      <PageWidth className="grid max-w-6xl items-start gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Left: Two-step Clean SaaS Package Configurator */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {quoteBlocked && (
            <Alert variant="destructive">
              <AlertTitle>
                {t("该定制报价链接已失效", "This custom quote is no longer open")}
              </AlertTitle>
              <AlertDescription>
                {activeDbQuote?.status === "paid"
                  ? t(
                      "该报价单已完成支付，无需重复付款。您可以直接前往工作台查看订单，或选择下方标准套餐。",
                      "This quote has already been paid. Open your workspace to view the order, or pick a standard package below."
                    )
                  : t(
                      "该报价单已过期或取消，请联系制作团队重新生成链接。",
                      "This quote has expired or been cancelled. Contact the studio for an updated link."
                    )}
              </AlertDescription>
            </Alert>
          )}
          {requestedTrialWhileRepeat && (
            <Alert className="border-amber-300/70 bg-amber-50/70 text-amber-950">
              <AlertTitle>
                {t(
                  "体验单仅限新客首单购买",
                  "Trial video is for first-time customers only"
                )}
              </AlertTitle>
              <AlertDescription className="text-amber-900/90">
                {t(
                  "您的账号已有历史订单，已为您自动切换至月度套餐并开启老客续费优惠价。",
                  "Your account already has a previous order. We switched to a monthly package with your automatic renewal rate."
                )}
              </AlertDescription>
            </Alert>
          )}
          {query.get("profile") && (
            <Alert className="border-primary/20 bg-accent/60">
              <UserRound aria-hidden="true" className="text-primary" />
              <AlertTitle>
                {t("复用人物档案", "Reusing presenter profile")}
              </AlertTitle>
              <AlertDescription>{query.get("profile")}</AlertDescription>
            </Alert>
          )}
          {activeDraftPayload && (
            <Card className="gap-3 border-primary/20 bg-accent/40 py-4 shadow-xs">
              <CardHeader className="gap-1 pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <Paperclip aria-hidden="true" className="size-4 text-primary" />
                    {t(
                      "已同步您在官网准备的项目素材",
                      "Prepared materials from website attached"
                    )}
                  </CardTitle>
                  <Badge variant="outline" className="bg-card text-[0.6875rem]">
                    {t("付款后自动带入订单", "Auto-attached after payment")}
                  </Badge>
                </div>
                <CardDescription className="text-xs">
                  {t(
                    "您上传的参考照片、声音样本与口播脚本将在付款完成后自动发送到订单工作台，无需重复上传。",
                    "Your reference photos, voice sample, and script will appear automatically inside your order chat once payment completes."
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 pt-0">
                {activeDraftPayload.files.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {activeDraftPayload.files
                      .filter((f) => f.kind !== "voice")
                      .map((photo) => (
                        <div
                          key={photo.objectKey}
                          className="flex items-center gap-2 rounded-lg border border-border bg-card p-1.5 pr-2.5 text-xs"
                        >
                          {photo.previewUrl ? (
                            <img
                              src={photo.previewUrl}
                              alt={photo.name}
                              className="size-8 rounded object-cover"
                            />
                          ) : null}
                          <span className="max-w-[120px] truncate font-medium">
                            {photo.name}
                          </span>
                        </div>
                      ))}
                    {activeDraftPayload.files
                      .filter((f) => f.kind === "voice")
                      .map((voiceFile) => (
                        <div
                          key={voiceFile.objectKey}
                          className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-2 text-xs font-medium"
                        >
                          <FileAudio aria-hidden="true" className="size-3.5 text-primary" />
                          <span className="max-w-[160px] truncate">
                            {voiceFile.name}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
                {activeDraftPayload.script.trim() && (
                  <div className="rounded-lg border border-border/70 bg-card/85 px-3 py-2 text-xs text-muted-foreground">
                    <div className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
                      <FileText aria-hidden="true" className="size-3.5 text-primary" />
                      {activeDraftPayload.topicTitle || t("口播脚本预览", "Script preview")}
                    </div>
                    <p className="line-clamp-2 leading-relaxed">
                      {activeDraftPayload.script.trim()}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {isQuoteSelected && quotedPlan ? (
            <Card className="gap-0 overflow-hidden py-0 shadow-sm">
              {/* 1. Editorial Cinema Hero Header */}
              <div className="relative overflow-hidden bg-[#0c1626] px-6 pt-5 pb-7 text-white sm:px-7 sm:pt-6 sm:pb-8">
                <img
                  src="/portal-media/quote-hero-editorial.jpg"
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 size-full object-cover object-right select-none"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0b1525]/92 via-[#0b1525]/72 to-[#0b1525]/15"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0b1525]/70 to-transparent"
                />

                <div className="relative z-10 flex flex-col gap-6">
                  {/* Top Brand Masthead */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2.5">
                      <img
                        src="/portal-media/nextgen-avatar-mark-small.png"
                        alt="NextGen Avatar"
                        width={28}
                        height={25}
                        decoding="async"
                        className="h-6 w-auto shrink-0 object-contain"
                      />
                      <div className="flex flex-col leading-none">
                        <span className="font-serif text-[0.875rem] font-bold tracking-tight text-[#ffe8d1]">
                          NextGen Avatar
                        </span>
                        <span className="mt-0.5 text-[0.625rem] font-medium tracking-wide text-white/65">
                          by 2301 Pictures
                        </span>
                      </div>
                    </div>

                    <span className="inline-flex items-center rounded-md border border-[#f8cfaa]/25 bg-[#0a1322]/70 px-2.5 py-1 font-mono text-[0.6875rem] font-medium tracking-[0.08em] text-[#ffe8d1]/95 backdrop-blur-md">
                      #{quote}
                    </span>
                  </div>

                  {/* Proposal Title & Amount (anchored on left clean space, never collides with lens) */}
                  <div className="flex max-w-md flex-col gap-2">
                    <span className="text-[0.625rem] font-semibold tracking-[0.18em] text-[#f8cfaa]/85 uppercase">
                      {t("专属定制报价单 · PRODUCTION PROPOSAL", "PRODUCTION PROPOSAL · CUSTOM QUOTE")}
                    </span>
                    <h1 className="font-serif text-2xl leading-[1.2] font-bold tracking-tight text-white sm:text-[1.75rem]">
                      {resolvedQuoteName}
                    </h1>
                    <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="text-3xl font-bold tracking-tight text-[#ffe8d1] tabular-nums">
                        {formatDollars(quotedPlan.price)}
                      </span>
                      <span className="text-xs font-medium text-white/75 tabular-nums">
                        USD ·{" "}
                        {t(
                          `${quotedPlan.count} 条 1080P 成片（约 ${formatDollars(Math.round((quotedPlan.price / quotedPlan.count) * 100) / 100)}/条）`,
                          `${quotedPlan.count} × 1080P videos (~${formatDollars(Math.round((quotedPlan.price / quotedPlan.count) * 100) / 100)}/vid)`
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Clean Paper-Style Proposal Body (hairlines & whitespace, zero nested box clutter) */}
              <CardContent className="flex flex-col gap-6 p-6 sm:p-7">
                {/* Issued-to / Issued-by Ledger Meta */}
                <div className="grid grid-cols-1 gap-4 border-b border-border/80 pb-5 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <span className="text-[0.625rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                      {t("致客户 · PREPARED FOR", "PREPARED FOR")}
                    </span>
                    <span className="truncate font-mono text-sm font-medium text-foreground">
                      {activeDbQuote?.clientEmail ||
                        data.account.email ||
                        t("当前登录客户", "Signed-in client")}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t(
                        "单次美元结算 · 无自动续费扣款",
                        "One-time USD charge · No recurring billing"
                      )}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1 sm:items-end sm:text-right">
                    <span className="text-[0.625rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                      {t("签发出品 · ISSUED BY", "ISSUED BY")}
                    </span>
                    <span className="text-sm font-semibold text-foreground">
                      2301 Pictures Studio
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      support@nextgenavatar.com
                    </span>
                  </div>
                </div>

                {/* Formal Line-Item Schedule */}
                <div className="flex flex-col">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-4 border-b border-border/80 pb-2 text-[0.625rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                    <span>{t("交付项目明细", "Deliverable")}</span>
                    <span className="text-right">{t("数量", "Qty")}</span>
                    <span className="w-20 text-right">{t("小计", "Amount")}</span>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-4 border-b border-border/60 py-4">
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="text-sm font-semibold text-foreground">
                        {resolvedQuoteName}
                      </span>
                      <span className="text-xs leading-relaxed text-muted-foreground">
                        {t(
                          "1080P 无水印正式成片 · 含专属制作师精制、在线审片修订及人物档案留存",
                          "1080P watermark-free masters · Dedicated producer, online review & reusable presenter profile"
                        )}
                      </span>
                    </div>
                    <span className="pt-0.5 font-mono text-xs font-medium text-muted-foreground tabular-nums">
                      {t(`${quotedPlan.count} 条`, `${quotedPlan.count} vid`)}
                    </span>
                    <span className="w-20 pt-0.5 text-right font-mono text-sm font-semibold text-foreground tabular-nums">
                      {formatDollars(quotedPlan.price)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 pt-3.5">
                    <span className="text-xs text-muted-foreground">
                      {t(
                        `锁定报价总额 · 折合单条 ${formatDollars(Math.round((quotedPlan.price / quotedPlan.count) * 100) / 100)}`,
                        `Locked quote total · ~${formatDollars(Math.round((quotedPlan.price / quotedPlan.count) * 100) / 100)} per video`
                      )}
                    </span>
                    <div className="flex items-baseline gap-1.5 tabular-nums">
                      <span className="text-lg font-bold tracking-tight text-foreground">
                        {formatDollars(quotedPlan.price)}
                      </span>
                      <span className="font-mono text-[0.6875rem] font-medium text-muted-foreground">
                        USD
                      </span>
                    </div>
                  </div>
                </div>

                {/* Production Terms + Subtle 2301 Pictures Studio Seal */}
                <div className="flex items-center justify-between gap-6 border-t border-dashed border-border pt-5">
                  <ul className="flex min-w-0 flex-1 flex-col gap-2 text-xs">
                    {[
                      {
                        key: "activation",
                        label: t("自动建单", "Instant activation"),
                        text: t(
                          "付款后立即解锁额度并开具收据",
                          "Credits unlock on payment with receipt"
                        ),
                      },
                      {
                        key: "review",
                        label: t("先审片后交付", "Approve before final"),
                        text: t(
                          "确认满意后再交付无水印母版",
                          "Online review before watermark-free delivery"
                        ),
                      },
                      {
                        key: "reuse",
                        label: t("资产永久复用", "Reusable assets"),
                        text: t(
                          "人物与声音素材留存复用，无需重拍",
                          "Avatar & voice stay archived for future batches"
                        ),
                      },
                    ].map((term) => (
                      <li key={term.key} className="leading-relaxed text-muted-foreground">
                        <strong className="font-semibold text-foreground">
                          {term.label}
                        </strong>
                        {" — "}
                        {term.text}
                      </li>
                    ))}
                  </ul>

                  {/* Minimalist Circular Studio Seal */}
                  <div
                    aria-hidden="true"
                    className="relative hidden size-22 shrink-0 items-center justify-center select-none sm:flex"
                  >
                    <svg
                      viewBox="0 0 100 100"
                      className="size-full text-brand-navy/35"
                    >
                      <defs>
                        <path
                          id="quote-studio-seal-circle"
                          d="M 50, 50 m -36, 0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
                        />
                      </defs>
                      <circle
                        cx="50"
                        cy="50"
                        r="46"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="0.9"
                        strokeDasharray="2 2.5"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="26"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="0.7"
                      />
                      {/* ViewBox units keep the seal lettering proportional to the graphic. */}
                      <text
                        fill="currentColor"
                        fontSize="7.4"
                        fontWeight="600"
                        letterSpacing="2.1"
                      >
                        <textPath href="#quote-studio-seal-circle" startOffset="0%">
                          2301 PICTURES · VERIFIED QUOTE ·
                        </textPath>
                      </text>
                    </svg>
                    <img
                      src="/portal-media/nextgen-avatar-mark-small.png"
                      alt=""
                      className="absolute size-7 object-contain opacity-85"
                    />
                  </div>
                </div>
              </CardContent>

              <CardFooter className="flex-wrap justify-between gap-2 border-t bg-muted/20 px-6 py-3 text-xs text-muted-foreground sm:px-7">
                <span>
                  {t(
                    "专属定制报价已锁定金额与交付配额",
                    "Custom quote pricing and video credits are locked"
                  )}
                </span>
                {families.length > 0 && !locked && (
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    className="h-auto px-0"
                    onClick={() => selectPlanChoice(families[0].items[0].id)}
                  >
                    {t("改选标准套餐", "Switch to standard plans")}
                  </Button>
                )}
              </CardFooter>
            </Card>
          ) : (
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
                      "无建档费 · 含专属数字人 · 1080P 交付",
                      "No setup fee · Custom avatar · 1080P delivery"
                    )}
                  </CardDescription>
                </div>
                <Badge variant="secondary" className="font-medium">
                  {t("无自动扣费", "No auto-renewal")}
                </Badge>
              </CardHeader>

              <CardContent className="flex flex-col gap-6 pt-5">
                {/* Step 1: Production Style (Clean Segmented Control + Active Info Bar) */}
                {families.length > 0 && activeFamily && (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold tracking-wide text-muted-foreground uppercase">
                        {t("1. 选择制作风格", "1. Production style")}
                      </span>
                      {quotedPlan && !locked && (
                        <Button
                          type="button"
                          variant="link"
                          size="xs"
                          className="h-auto px-0"
                          onClick={() => selectPlanChoice("quote")}
                        >
                          {t(`返回定制报价 #${quote}`, `Back to quote #${quote}`)}
                        </Button>
                      )}
                    </div>
                    <LayoutGroup id="checkout-family-tabs-group">
                      <div
                        role="tablist"
                        aria-label={t("制作风格", "Production style")}
                        className={cn(
                          "grid gap-1 rounded-xl border border-border/70 bg-muted/55 p-1",
                          families.length === 1
                            ? "grid-cols-1"
                            : families.length === 2
                              ? "grid-cols-2"
                              : "grid-cols-3"
                        )}
                      >
                        {families.map((family) => {
                          const isFamilyActive =
                            plan.id !== "trial" &&
                            plan.id !== "quote" &&
                            activeFamily.id === family.id
                          return (
                            <button
                              key={family.id}
                              type="button"
                              role="tab"
                              aria-selected={isFamilyActive}
                              disabled={locked}
                              onClick={() => selectFamily(family.id)}
                              className={cn(
                                "relative flex min-w-0 items-center justify-center gap-2 rounded-lg px-2.5 py-2.5 text-sm font-semibold transition-colors duration-200",
                                isFamilyActive
                                  ? "text-foreground"
                                  : "text-muted-foreground hover:text-foreground",
                                locked && "cursor-not-allowed opacity-70"
                              )}
                            >
                              {isFamilyActive && (
                                <motion.span
                                  layoutId="checkout-family-active-tab"
                                  aria-hidden="true"
                                  transition={springTransition}
                                  className="pointer-events-none absolute inset-0 z-0 rounded-lg border border-primary/25 bg-card shadow-xs"
                                />
                              )}
                              <AppMorphIcon
                                icon={
                                  isFamilyActive
                                    ? family.morph.active
                                    : family.morph.idle
                                }
                                size={15}
                                className={cn(
                                  "relative z-10 shrink-0 transition-colors",
                                  isFamilyActive
                                    ? "text-primary"
                                    : "text-muted-foreground"
                                )}
                                aria-hidden="true"
                              />
                              <span className="relative z-10 truncate whitespace-nowrap">
                                {family.shortLabel}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </LayoutGroup>
                    {(() => {
                      const lowestPerVideo = Math.min(
                        ...activeFamily.items.map(
                          (item) => getEffectivePlanPrice(item) / item.count
                        )
                      )
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-border/60 bg-muted/30 px-3.5 py-2.5 text-xs">
                          <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
                            <span className="shrink-0 font-semibold text-foreground">
                              {activeFamily.title}
                            </span>
                            <span
                              className="hidden text-muted-foreground/50 sm:inline"
                              aria-hidden="true"
                            >
                              ·
                            </span>
                            <span className="text-muted-foreground">
                              {activeFamily.summary}
                            </span>
                          </div>
                          <span className="shrink-0 whitespace-nowrap font-semibold text-primary tabular-nums">
                            {t("低至 ", "From ")}
                            {formatDollars(Math.round(lowestPerVideo * 10) / 10)}
                            {t("/条", "/vid")}
                          </span>
                        </div>
                      )
                    })()}
                  </div>
                )}

                {/* Step 2: Plan Selection (In-place Tier Cards with soft-border layoutId spring slide) */}
                <div className="flex flex-col gap-3">
                  {activeFamily && activeFamily.items.length > 0 && (() => {
                    const singleItem = activeFamily.items.find((item) =>
                      item.id.endsWith("-single")
                    )
                    const monthlyBundleItems = activeFamily.items.filter(
                      (item) =>
                        !item.id.endsWith("-single") && !isYearlyPlanId(item.id)
                    )
                    const yearlyBundleItems = activeFamily.items.filter(
                      (item) =>
                        !item.id.endsWith("-single") && isYearlyPlanId(item.id)
                    )
                    const supportsYearly =
                      activeFamily.id !== "other" && yearlyBundleItems.length > 0
                    const bundleItems =
                      supportsYearly && billing === "yearly"
                        ? yearlyBundleItems
                        : monthlyBundleItems
                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold tracking-wide text-muted-foreground uppercase">
                            {activeFamily.id === "other"
                              ? t("2. 选择混合套餐方案", "2. Hybrid & mixed packages")
                              : t("2. 选择计费周期与条数", "2. Billing & quantity")}
                          </span>
                          {supportsYearly && (
                            <LayoutGroup id="checkout-billing-toggle">
                              <div
                                role="radiogroup"
                                aria-label={t("计费周期", "Billing period")}
                                className="inline-flex items-center gap-0.5 rounded-lg border border-border/80 bg-muted/60 p-0.5"
                              >
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={billing === "monthly"}
                                  disabled={locked}
                                  onClick={() => selectBilling("monthly")}
                                  className={cn(
                                    "relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-200",
                                    billing === "monthly"
                                      ? "text-foreground"
                                      : "text-muted-foreground hover:text-foreground",
                                    locked && "cursor-not-allowed opacity-70"
                                  )}
                                >
                                  {billing === "monthly" && (
                                    <motion.span
                                      layoutId="checkout-billing-active-pill"
                                      aria-hidden="true"
                                      transition={springTransition}
                                      className="pointer-events-none absolute inset-0 z-0 rounded-md bg-card shadow-xs"
                                    />
                                  )}
                                  <span className="relative z-10">
                                    {t("按月购买", "Monthly")}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={billing === "yearly"}
                                  disabled={locked}
                                  onClick={() => selectBilling("yearly")}
                                  className={cn(
                                    "relative inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-200",
                                    billing === "yearly"
                                      ? "text-foreground"
                                      : "text-muted-foreground hover:text-foreground",
                                    locked && "cursor-not-allowed opacity-70"
                                  )}
                                >
                                  {billing === "yearly" && (
                                    <motion.span
                                      layoutId="checkout-billing-active-pill"
                                      aria-hidden="true"
                                      transition={springTransition}
                                      className="pointer-events-none absolute inset-0 z-0 rounded-md bg-card shadow-xs"
                                    />
                                  )}
                                  <span className="relative z-10">
                                    {t("年付套餐", "Yearly")}
                                  </span>
                                  <span className="relative z-10 rounded bg-brand-gold/25 px-1.5 py-0.2 text-[0.625rem] font-semibold text-accent-foreground">
                                    {t("送 1 个月", "1 mo free")}
                                  </span>
                                </button>
                              </div>
                            </LayoutGroup>
                          )}
                        </div>

                        {bundleItems.length > 0 && (
                          <LayoutGroup id={`checkout-tier-${activeFamily.id}`}>
                            <div
                              className={cn(
                                "grid grid-cols-1 gap-3",
                                bundleItems.length === 1
                                  ? "sm:grid-cols-1"
                                  : bundleItems.length === 2
                                    ? "sm:grid-cols-2"
                                    : "sm:grid-cols-3"
                              )}
                            >
                              {bundleItems.map((item) => {
                                const isSelected = plan.id === item.id
                                const isYearly = isYearlyPlanId(item.id)
                                const displayPrice = getEffectivePlanPrice(item)
                                const itemSaving = getAnnualSavingForPlan(item)
                                const strikePrice =
                                  item.regular && item.regular > displayPrice
                                    ? item.regular
                                    : undefined
                                const perVideo = displayPrice / item.count
                                const monthlyCount = isYearly
                                  ? Math.round(
                                      item.count /
                                        annualBillingConfig.serviceMonths
                                    )
                                  : item.count
                                const isHybridSpecial =
                                  item.id === hybridOrderId
                                const isCustomMix =
                                  item.id.startsWith("mix-") && !isHybridSpecial
                                const showPopularBadge =
                                  item.id === "presenter-8" ||
                                  item.id === "cinematic-8" ||
                                  item.id === "presenter-8-yearly" ||
                                  item.id === "cinematic-8-yearly" ||
                                  isHybridSpecial
                                const tierHeading = isHybridSpecial
                                  ? t(
                                      "个人品牌混合套餐 · 8 条",
                                      "Personal Brand Hybrid · 8 videos"
                                    )
                                  : isCustomMix
                                    ? zh
                                      ? item.zh
                                      : item.en
                                    : isYearly
                                      ? t(
                                          `${item.count} 条 / 年（${monthlyCount}条/月）`,
                                          `${item.count} videos/yr (${monthlyCount}/mo)`
                                        )
                                      : t(
                                          `${item.count} 条 / 月`,
                                          `${item.count} videos/mo`
                                        )
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    disabled={locked}
                                    onClick={() => selectPlanChoice(item.id)}
                                    className={cn(
                                      "relative flex min-w-0 cursor-pointer flex-col justify-between gap-3 rounded-xl border p-4 text-left transition-colors duration-200",
                                      isSelected
                                        ? "z-10 border-transparent bg-card"
                                        : "z-0 border-border bg-card hover:border-foreground/25 hover:bg-accent/25",
                                      locked && "cursor-not-allowed opacity-70"
                                    )}
                                  >
                                    {isSelected && (
                                      <motion.span
                                        layoutId={`checkout-tier-active-${activeFamily.id}`}
                                        aria-hidden="true"
                                        transition={springTransition}
                                        className="pointer-events-none absolute inset-0 z-0 rounded-xl border border-foreground/25 bg-accent/55 shadow-xs"
                                      />
                                    )}
                                    <div className="relative z-10 flex items-center justify-between gap-2">
                                      <span className="truncate text-sm font-semibold text-foreground">
                                        {tierHeading}
                                      </span>
                                      {showPopularBadge && (
                                        <Badge
                                          variant="outline"
                                          className="shrink-0 border-brand-gold/50 bg-brand-gold/15 px-1.5 py-0 text-[0.625rem] text-amber-900"
                                        >
                                          {isHybridSpecial
                                            ? t("特惠", "Special")
                                            : t("推荐", "Popular")}
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="relative z-10 flex flex-wrap items-baseline gap-1.5 tabular-nums">
                                      <span className="text-2xl font-bold tracking-tight text-foreground">
                                        {formatDollars(displayPrice)}
                                      </span>
                                      {strikePrice && (
                                        <span className="text-xs text-muted-foreground line-through">
                                          {formatDollars(strikePrice)}
                                        </span>
                                      )}
                                      {isHybridSpecial && (
                                        <span className="text-xs text-muted-foreground">
                                          {t("一口价", "Flat fee")}
                                        </span>
                                      )}
                                      {isYearly && itemSaving > 0 && (
                                        <span className="text-[0.6875rem] font-medium text-emerald-700">
                                          {t(
                                            `省 ${formatDollars(itemSaving)}`,
                                            `Save ${formatDollars(itemSaving)}`
                                          )}
                                        </span>
                                      )}
                                    </div>
                                    <div className="relative z-10 flex items-center justify-between gap-2 border-t border-border/60 pt-2 text-[0.6875rem] text-muted-foreground tabular-nums">
                                      <span className="truncate">
                                        {isHybridSpecial
                                          ? t(
                                              "6 标准 + 2 电影",
                                              "6 Standard + 2 Cinematic"
                                            )
                                          : t("折合单条", "Per video")}
                                      </span>
                                      <span className="shrink-0 whitespace-nowrap font-medium text-foreground tabular-nums">
                                        {formatDollars(
                                          Math.round(perVideo * 100) / 100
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

                        {/* Pay-As-You-Go Single Video Option */}
                        {singleItem && (() => {
                          const isSelected = plan.id === singleItem.id
                          return (
                            <button
                              key={singleItem.id}
                              type="button"
                              disabled={locked}
                              onClick={() => selectPlanChoice(singleItem.id)}
                              className={cn(
                                "relative flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors duration-200",
                                isSelected
                                  ? "border-foreground/30 bg-accent/55 shadow-xs"
                                  : "border-border bg-card hover:border-foreground/25 hover:bg-accent/25",
                                locked && "cursor-not-allowed opacity-70"
                              )}
                            >
                              <div className="flex min-w-0 flex-col gap-0.5">
                                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
                                  <span>
                                    {t(
                                      "单条按次购买（1 条）",
                                      "Pay as you go · 1 video"
                                    )}
                                  </span>
                                  <Badge
                                    variant="secondary"
                                    className="px-1.5 py-0 text-[0.625rem] font-medium"
                                  >
                                    {t("无建档费", "No setup fee")}
                                  </Badge>
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {t(
                                    "按条随买随用，不绑月度套餐",
                                    "Single video on demand, no monthly plan"
                                  )}
                                </span>
                              </div>
                              <span className="shrink-0 whitespace-nowrap text-lg font-bold tracking-tight text-foreground tabular-nums">
                                {formatDollars(singleItem.price)}
                              </span>
                            </button>
                          )
                        })()}

                        {/* First-time Customer Trial Banner */}
                        {trialPlan && !isRepeatCustomer && (() => {
                          const isSelected = plan.id === trialPlan.id
                          return (
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => selectPlanChoice(trialPlan.id)}
                              className={cn(
                                "relative flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors duration-200",
                                isSelected
                                  ? "border-foreground/30 bg-accent/55 shadow-xs"
                                  : "border-dashed border-border bg-muted/25 hover:border-foreground/25 hover:bg-accent/25",
                                locked && "cursor-not-allowed opacity-70"
                              )}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span
                                  className={cn(
                                    "flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-200",
                                    isSelected
                                      ? "border-primary/30 bg-primary text-primary-foreground"
                                      : "border-border bg-card text-primary"
                                  )}
                                >
                                  <AppMorphIcon
                                    icon={
                                      isSelected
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
                                      {zh ? trialPlan.zh : trialPlan.en}
                                    </span>
                                    <Badge
                                      variant="outline"
                                      className="border-brand-gold/50 bg-brand-gold/15 px-1.5 py-0 text-[0.625rem] text-amber-900"
                                    >
                                      {t("新客首单专享", "New customers")}
                                    </Badge>
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {t(
                                      "新客限购 1 次 · 体验专属数字人成片",
                                      "Limit 1 · Try a custom digital presenter video"
                                    )}
                                  </span>
                                </div>
                              </div>
                              <span className="text-lg font-bold tracking-tight text-foreground tabular-nums">
                                {formatDollars(trialPlan.price)}
                              </span>
                            </button>
                          )
                        })()}
                      </>
                    )
                  })()}
                </div>

                {/* Step 3: Script Service (3-way layoutId spring slide) + Optional Extra Add-ons */}
                <Separator />
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold tracking-wide text-muted-foreground uppercase">
                      {t("3. 脚本服务方案", "3. Script options")}
                    </span>
                    {plan.count > 1 && (
                      <span className="text-muted-foreground">
                        {t(
                          `价格涵盖整包全部 ${plan.count} 条视频脚本`,
                          `Covers all ${plan.count} videos in this package`
                        )}
                      </span>
                    )}
                  </div>
                  <LayoutGroup id="checkout-script-options">
                    <div
                      role="radiogroup"
                      aria-label={t("脚本服务方案", "Script options")}
                      className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
                    >
                      {[
                        {
                          id: "supplied" as const,
                          title: t("自带脚本", "Use my script"),
                          desc: t("免费口播润色优化", "Free pacing polish"),
                          priceText: t("免费", "Free"),
                        },
                        {
                          id: "professional" as const,
                          title: t("专业脚本撰写", "Professional"),
                          desc: t("提供主题与要点代写", "From your key points"),
                          priceText: `+${formatDollars(professionalScriptFee)}`,
                        },
                        {
                          id: "creative" as const,
                          title: t("深度原创脚本", "Creative"),
                          desc: t("行业调研与策略创意", "Strategy & storytelling"),
                          priceText: `+${formatDollars(creativeScriptFee)}`,
                        },
                      ].map((opt) => {
                        const active = scriptOption === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            disabled={locked}
                            onClick={() => setScriptOption(opt.id)}
                            className={cn(
                              "relative flex min-w-0 cursor-pointer flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition-colors duration-200",
                              active
                                ? "z-10 border-transparent bg-card"
                                : "z-0 border-border bg-card hover:border-foreground/25 hover:bg-accent/25",
                              locked && "cursor-not-allowed opacity-70"
                            )}
                          >
                            {active && (
                              <motion.span
                                layoutId="checkout-script-active"
                                aria-hidden="true"
                                transition={springTransition}
                                className="pointer-events-none absolute inset-0 z-0 rounded-xl border border-foreground/25 bg-accent/55 shadow-xs"
                              />
                            )}
                            <span className="relative z-10 text-sm font-semibold text-foreground">
                              {opt.title}
                            </span>
                            <div className="relative z-10 flex items-baseline justify-between gap-2">
                              <span className="text-[0.6875rem] leading-snug text-muted-foreground">
                                {opt.desc}
                              </span>
                              <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-foreground tabular-nums">
                                {opt.priceText}
                              </span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </LayoutGroup>

                  {extraNonScriptAddons.length > 0 && (
                    <div className="grid grid-cols-1 gap-2.5 pt-1">
                      {extraNonScriptAddons.map((addon) => (
                        <Label
                          key={addon.id}
                          className={cn(
                            "flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-3 transition-colors duration-200 hover:border-foreground/25 hover:bg-accent/35 has-[[data-state=checked]]:border-foreground/30 has-[[data-state=checked]]:bg-accent/55",
                            locked && "cursor-not-allowed opacity-70"
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Checkbox
                              className="shrink-0"
                              disabled={locked}
                              checked={Boolean(selectedAddons[addon.id])}
                              onCheckedChange={(checked) =>
                                setSelectedAddons((value) => ({
                                  ...value,
                                  [addon.id]: checked === true,
                                }))
                              }
                            />
                            <span className="truncate text-sm font-medium leading-snug text-foreground">
                              {zh ? addon.zh : addon.en}
                            </span>
                          </span>
                          <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-foreground tabular-nums">
                            +{formatDollars(addon.price)}
                          </span>
                        </Label>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: Sticky Stripe Checkout Summary Card */}
        <Card className="shadow-xs lg:sticky lg:top-20 lg:col-span-5">
          <CardHeader className="border-b pb-4">
            <CardTitle className="text-base font-semibold">
              <h2>{t("订单结算", "Order summary")}</h2>
            </CardTitle>
            <CardDescription className="text-xs">
              {t("美元 (USD) · 安全加密支付", "US Dollars (USD) · Encrypted checkout")}
            </CardDescription>
            <CardAction>
              <Badge variant="secondary" className="gap-1">
                <ShieldCheck aria-hidden="true" />
                Stripe
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 pt-5">
            <div className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-muted/25 p-3.5 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-semibold text-foreground">
                    {zh ? plan.zh : plan.en}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t(
                      `${plan.count} 条 1080P 成片配额`,
                      `${plan.count} × 1080P video ${plan.count === 1 ? "credit" : "credits"}`
                    )}
                  </span>
                </div>
                <span className="shrink-0 font-semibold text-foreground tabular-nums">
                  {formatDollars(
                    renewalDiscount > 0
                      ? plan.price
                      : plan.regular && plan.regular > plan.price
                        ? plan.regular
                        : effectivePlanPrice
                  )}
                </span>
              </div>
              {annualSaving > 0 ? (
                <div className="flex items-center justify-between text-xs text-emerald-700">
                  <span>{t("年付立省 1 个月", "Annual saving (1 month free)")}</span>
                  <span className="font-medium tabular-nums">
                    −{formatDollars(annualSaving)}
                  </span>
                </div>
              ) : renewalDiscount > 0 ? (
                <div className="flex items-center justify-between text-xs text-emerald-700">
                  <span>{t("老客续费优惠", "Returning-customer renewal")}</span>
                  <span className="font-medium tabular-nums">
                    −{formatDollars(renewalDiscount)}
                  </span>
                </div>
              ) : (
                plan.regular &&
                plan.regular > plan.price && (
                  <div className="flex items-center justify-between text-xs text-emerald-700">
                    <span>{t("套餐立减", "Package discount")}</span>
                    <span className="font-medium tabular-nums">
                      −{formatDollars(plan.regular - plan.price)}
                    </span>
                  </div>
                )
              )}
              {scriptOption !== "supplied" && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {scriptOption === "creative"
                      ? t("深度原创脚本撰写", "Creative Scriptwriting")
                      : t("专业口播脚本撰写", "Professional Scriptwriting")}
                  </span>
                  <span className="tabular-nums">
                    +{formatDollars(activeScriptFee)}
                  </span>
                </div>
              )}
              {selectedExtraAddonList.map((addon) => (
                <div
                  key={addon.id}
                  className="flex items-center justify-between text-xs text-muted-foreground"
                >
                  <span>{zh ? addon.zh : addon.en}</span>
                  <span className="tabular-nums">
                    +{formatDollars(addon.price)}
                  </span>
                </div>
              ))}
              <Separator className="my-0.5" />
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-foreground">
                  {t("应付总额", "Total due")}
                </span>
                <strong className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {formatDollars(total)}
                </strong>
              </div>
            </div>

            {!created && !stripeSession && (
              <LegalCheckboxRow
                id="checkout-unified-consent"
                checked={acceptCheckoutTerms}
                disabled={locked}
                onCheckedChange={setAcceptCheckoutTerms}
                className="rounded-lg border border-border/80 bg-muted/20 px-3 py-2"
              >
                {zh ? (
                  <>
                    我同意 <LegalDocLink to="/terms">《客户协议》</LegalDocLink>、
                    <LegalDocLink to="/privacy">《隐私政策》</LegalDocLink> 与{" "}
                    <LegalDocLink to="/refund-policy">《账单与退款政策》</LegalDocLink>
                  </>
                ) : (
                  <>
                    I agree to the{" "}
                    <LegalDocLink to="/terms">Customer Agreement</LegalDocLink>,{" "}
                    <LegalDocLink to="/privacy">Privacy Policy</LegalDocLink>, and{" "}
                    <LegalDocLink to="/refund-policy">Billing &amp; Refunds</LegalDocLink>
                  </>
                )}
              </LegalCheckboxRow>
            )}

            {created ? (
              <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-950">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-emerald-600"
                  />
                  <div className="flex flex-col gap-1">
                    <strong className="text-sm font-semibold">
                      {t(
                        "付款成功，订单已创建",
                        "Payment complete. Your order is ready."
                      )}
                    </strong>
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className="border-emerald-300 bg-card font-mono text-emerald-900"
                      >
                        #{created}
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={t("复制订单号", "Copy order ID")}
                        onClick={() => void copyOrderId(created)}
                      >
                        {copied ? (
                          <Check aria-hidden="true" />
                        ) : (
                          <Copy aria-hidden="true" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>

                {draftReturnTo ? (
                  <>
                    <p className="text-xs text-emerald-800/90">
                      {t("正在返回视频创建步骤…", "Returning to your video draft…")}
                    </p>
                    <Button asChild size="lg" className="w-full">
                      <Link to={paymentSuccessPath} replace>
                        {t("继续创建视频", "Continue creating your video")}
                      </Link>
                    </Button>
                  </>
                ) : (
                  <div className="flex flex-col gap-3 rounded-lg border border-emerald-200/90 bg-card p-3 text-foreground">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-semibold">
                        {t("谁将出现在您的视频中？", "Who will appear in your videos?")}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t(
                          "出镜人本人必须签署授权并录制授权视频，之后才能上传照片和声音。",
                          "The depicted person must personally sign Schedule 1 and record a consent video before photo/voice uploads unlock."
                        )}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={whoAppears === "me" ? "default" : "outline"}
                        onClick={() => {
                          setWhoAppears("me")
                          void navigate(href("create"), { replace: true })
                        }}
                      >
                        {t("我本人出镜", "Me")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={whoAppears === "other" ? "default" : "outline"}
                        onClick={() => setWhoAppears("other")}
                      >
                        {t("其他人员出镜", "Someone else")}
                      </Button>
                    </div>

                    {whoAppears === "other" && (
                      <div className="flex flex-col gap-2.5 border-t border-border pt-2.5">
                        <Field>
                          <FieldLabel htmlFor="checkout-other-name" className="text-xs">
                            {t("出镜人法定姓名", "Depicted Person's Full Name")}
                          </FieldLabel>
                          <Input
                            id="checkout-other-name"
                            value={otherPersonName}
                            onChange={(e) => setOtherPersonName(e.target.value)}
                            placeholder="e.g. Jordan Lee"
                          />
                        </Field>
                        <Field>
                          <FieldLabel htmlFor="checkout-other-email" className="text-xs">
                            {t("出镜人邮箱", "Depicted Person's Email")}
                          </FieldLabel>
                          <Input
                            id="checkout-other-email"
                            type="email"
                            value={otherPersonEmail}
                            onChange={(e) => setOtherPersonEmail(e.target.value)}
                            placeholder="jordan@company.com"
                          />
                        </Field>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            if (!otherPersonName.trim() || !otherPersonEmail.trim()) {
                              toast.error(
                                t(
                                  "请填写出镜人姓名和邮箱。",
                                  "Enter the depicted person's name and email."
                                )
                              )
                              return
                            }
                            const link = createAuthorizationLink({
                              orderOrProjectRef: created,
                              clientName: data.account.name || data.account.email,
                              clientEmail: data.account.email,
                              depictedName: otherPersonName,
                              depictedEmail: otherPersonEmail,
                            })
                            setIssuedAuthLink(link)
                            toast.success(
                              t(
                                "已生成并记录专属授权链接（仅限出镜人本人开启）。",
                                "Individual Authorization Link issued."
                              )
                            )
                          }}
                        >
                          {t("生成并发送授权链接", "Send Authorization Link")}
                        </Button>

                        {issuedAuthLink && (() => {
                          const latest =
                            getAuthorizationLinkByToken(issuedAuthLink.token) ??
                            issuedAuthLink
                          const fullUrl = `${window.location.origin}/${locale}/authorize/${latest.token}`
                          return (
                            <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-2.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium">
                                  {latest.depictedName} ({latest.depictedEmail})
                                </span>
                                <Badge variant="secondary" className="font-mono text-[0.6875rem]">
                                  {latest.status === "sent"
                                    ? t("已发送", "Sent")
                                    : latest.status === "signed"
                                      ? t("已签署", "Signed")
                                      : latest.status === "video_recorded"
                                        ? t("已录视频", "Video recorded")
                                        : latest.status === "under_review"
                                          ? t("审核中", "Under review")
                                          : t("已激活", "Active")}
                                </Badge>
                              </div>
                              <p className="truncate font-mono text-[0.6875rem] text-muted-foreground">
                                {fullUrl}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="outline"
                                  onClick={() => {
                                    void navigator.clipboard.writeText(fullUrl)
                                    toast.success(t("已复制授权链接", "Link copied"))
                                  }}
                                >
                                  {t("复制链接", "Copy link")}
                                </Button>
                                <Button asChild size="xs" variant="outline">
                                  <Link
                                    to={`/${locale}/authorize/${latest.token}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    {t("预览出镜人页面", "Open link")}
                                  </Link>
                                </Button>
                              </div>
                            </div>
                          )
                        })()}
                      </div>
                    )}

                    <Button asChild size="sm" variant="outline" className="w-full">
                      <Link to={paymentSuccessPath} replace>
                        {t("前往工作台查看额度", "View credits in workspace")}
                      </Link>
                    </Button>
                  </div>
                )}
              </div>
            ) : stripeSession && isDemoCheckout ? (
              <Alert>
                <AlertDescription className="grid gap-3">
                  {t(
                    "这笔 Stripe 付款无法关联到演示账号。演示订单会使用模拟支付。",
                    "This Stripe payment cannot be linked to a demo account. Demo orders use simulated payments."
                  )}
                  <Button variant="outline" className="justify-self-start" onClick={resumeCheckout}>
                    {t("返回结算", "Back to checkout")}
                  </Button>
                </AlertDescription>
              </Alert>
            ) : stripeSession ? (
              <StripePreviewStatus
                key={stripeSession}
                sessionId={stripeSession}
                onPaid={recordPayment}
                onNonPaid={clearPortalTransition}
                reset={resumeCheckout}
              />
            ) : useStripe ? (
              <StripePreviewPayment
                key={`${locale}:${plan.id}:${effectivePlanPrice}:${total}`}
                planId={plan.id}
                planName={zh ? plan.zh : plan.en}
                planPrice={effectivePlanPrice}
                videoCount={plan.count}
                extras={stripeExtras}
                addons={stripeAddonPayload}
                addonIds={activeAddonIds}
                customQuoteId={plan.id === "quote" && quote ? quote : undefined}
                draftId={draftId || undefined}
                projectName={
                  plan.id === "quote"
                    ? resolvedQuoteName
                    : queryProject || activeDraftPayload?.topicTitle || undefined
                }
                canSubmit={allCheckoutConsentsAccepted}
                total={total}
                setBusy={setBusy}
              />
            ) : isDemoCheckout ? (
              <div className="flex flex-col gap-3">
                <p className="text-xs text-muted-foreground">
                  {t(
                    "演示支付只更新当前浏览器的演示额度。要测试 Stripe，请使用测试客户账号登录。",
                    "Simulated payments update demo credits in this browser. Sign in as a test customer to use Stripe."
                  )}
                </p>
                <CheckoutPayment
                  total={total}
                  email={data.account.email}
                  onPay={(method) => {
                    if (!allCheckoutConsentsAccepted) {
                      toast.warning(
                        t(
                          "请先逐项勾选上方全部必选法律确认后再完成支付。",
                          "Please check all required legal consent boxes before paying."
                        )
                      )
                      return
                    }
                    completeCheckout(
                      createOrder(plan, total, method, {
                        projectName:
                          queryProject || activeDraftPayload?.topicTitle || undefined,
                        addonIds: activeAddonIds,
                        draftId: draftId || undefined,
                        draftPayload: activeDraftPayload,
                      })
                    )
                  }}
                />
              </div>
            ) : (
              <Alert variant="destructive">
                <AlertDescription>
                  {t("支付暂不可用，请稍后重试。", "Checkout is temporarily unavailable. Please try again later.")}
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
          <CardFooter className="justify-center text-xs text-muted-foreground">
            {t(
              "付款后自动到账，可在账单页下载收据。",
              "Credits unlock immediately. Download receipts in Billing."
            )}
          </CardFooter>
        </Card>
      </PageWidth>
      <LegalFooter />
    </>
  )
}
