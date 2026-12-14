import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { getSupabaseClient } from "@/lib/supabase"
import {
  finishInviteVerification, hasInviteProof, setVerifiedPassword, startInviteVerification,
} from "./team-invite-google"
import {
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router"
import { motion } from "motion/react"
import {
  Check,
  Clapperboard,
  Eye,
  EyeOff,
  LockKeyhole,
  LogIn,
  Mail,
  MoreHorizontal,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"

import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  demoExperienceEnabled,
  demoTeamPassword,
  isTestEnvironment,
  testEnvAccounts,
  useDemo,
  usePortal,
  useTeamAuth,
  type PermissionKey,
  type TeamRoleId,
} from "./demo"
import {
  allPermissions,
  defaultTeamMembers,
  getRoleConfig,
  type PermissionMeta,
} from "./rbac"
import {
  ActionLink,
  BrandMark,
  DataPagination,
  FadeTransition,
  LanguageSwitch,
} from "./layout"
import { teamNavMorphIcons } from "./morph-icons"
import { V6ProjectStatusBadge } from "./v6-project-detail"
import { useV6Studio } from "./v6-store"
import {
  WorkbenchLayout,
  type WorkbenchNavGroup,
  type WorkbenchNavItem,
} from "./workbench-layout"

export type TeamNavKey =
  "orders" | "production" | "pricing" | "quote" | "clients" | "permissions" | "previews" | "ai-models"

export function RequireTeamAuth() {
  const { isAuthenticated, authLoading } = useTeamAuth()
  const { locale } = usePortal()
  const { pathname, search } = useLocation()

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Spinner className="size-6 text-primary" />
      </div>
    )
  }

  if (!isAuthenticated) {
    const redirect = `${pathname}${search}`
    return (
      <Navigate
        to={`/${locale}/admin/login?redirect=${encodeURIComponent(redirect)}`}
        replace
      />
    )
  }

  return <TeamConsoleShell />
}

function resolveActiveNav(pathname: string, tab: string | null): TeamNavKey {
  if (pathname.includes("/admin-workspace")) return "production"
  if (pathname.includes("/admin-permissions")) return "permissions"
  if (pathname.includes("/admin-settings")) {
    if (tab === "quote") return "quote"
    if (tab === "clients") return "clients"
    if (tab === "previews") return "previews"
    if (tab === "ai-models") return "ai-models"
    return "pricing"
  }
  return "orders"
}

function TeamConsoleShell() {
  const { t, zh, href } = usePortal()
  const { member, memberAvatarUrl, roleConfig, can, signOutTeam } = useTeamAuth()
  const { projects } = useV6Studio()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [query] = useSearchParams()

  const tab = query.get("tab")
  const activeNav = resolveActiveNav(pathname, tab)
  const transitionKey = activeNav

  const canViewAll = can("orders:view_all")
  const visibleProjects = projects
    .filter((p) => p.status !== "draft")
    .filter(
      (p) =>
        canViewAll ||
        !p.assignedMemberName ||
        p.assignedMemberName === member?.name ||
        p.assignedMemberId === member?.id
    )
  const openCount = visibleProjects.filter(
    (p) => p.status !== "ready_to_download" && p.status !== "cancelled"
  ).length
  const contextProjectId = query.get("project")
  const studioTarget =
    visibleProjects.find((p) => p.id === contextProjectId) ?? visibleProjects[0]

  const heading: ReactNode = (() => {
    switch (activeNav) {
      case "production":
        return studioTarget ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate">
              {t("制作工作台", "Studio workbench")}
              <span className="hidden sm:inline">
                {" "}
                ·{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {studioTarget.title}
                </span>
              </span>
            </span>
            <span className="hidden shrink-0 sm:inline-flex">
              <V6ProjectStatusBadge
                status={studioTarget.status}
                zh={zh}
                audience="studio"
              />
            </span>
          </div>
        ) : (
          <h1>{t("制作工作台", "Studio workbench")}</h1>
        )
      case "pricing":
        return <h1>{t("套餐与定价", "Pricing")}</h1>
      case "quote":
        return <h1>{t("定制报价链接", "Custom quote link")}</h1>
      case "clients":
        return <h1>{t("客户管理与档案", "Clients & profiles")}</h1>
      case "permissions":
        return <h1>{t("权限与成员", "Roles & access")}</h1>
      case "previews":
        return <h1>{t("演示视频", "Demo videos")}</h1>
      case "ai-models":
        return <h1>{t("AI 模型配置", "AI model settings")}</h1>
      default:
        return (
          <h1>
            {canViewAll
              ? t("制作任务与额度台账", "Production tasks & ledger")
              : t("我的制作任务", "My production tasks")}
          </h1>
        )
    }
  })()

  const workItems: WorkbenchNavItem[] = [
    {
      id: "orders",
      label: t("任务队列", "Tasks"),
      morph: teamNavMorphIcons.orders,
      active: activeNav === "orders",
      badge: openCount || undefined,
      to: href("admin-orders"),
    },
    ...(can("production:work")
      ? [
          {
            id: "production",
            label: t("制作工作台", "Workbench"),
            morph: teamNavMorphIcons.production,
            active: activeNav === "production",
            to: href(
              "admin-workspace",
              studioTarget ? { project: studioTarget.id } : undefined
            ),
          },
        ]
      : []),
  ]

  const operationItems: WorkbenchNavItem[] = [
    ...(can("settings:pricing")
      ? [
          {
            id: "pricing",
            label: t("套餐与定价", "Pricing"),
            morph: teamNavMorphIcons.pricing,
            active: activeNav === "pricing",
            to: href("admin-settings", { tab: "pricing" }),
          },
        ]
      : []),
    ...(can("settings:quotes")
      ? [
          {
            id: "quote",
            label: t("定制报价", "Custom quotes"),
            morph: teamNavMorphIcons.quote,
            active: activeNav === "quote",
            to: href("admin-settings", { tab: "quote" }),
          },
        ]
      : []),
    ...(can("settings:clients")
      ? [
          {
            id: "clients",
            label: t("客户管理", "Clients"),
            morph: teamNavMorphIcons.clients,
            active: activeNav === "clients",
            to: href("admin-settings", { tab: "clients" }),
          },
        ]
      : []),
  ]

  const systemItems: WorkbenchNavItem[] = can("team:manage")
    ? [
        {
          id: "permissions",
          label: t("权限与成员", "Roles & access"),
          morph: teamNavMorphIcons.permissions,
          active: activeNav === "permissions",
          to: href("admin-permissions"),
        },
      ]
    : []
  if (member?.roleId === "admin") {
    // 暂不展示演示视频配置入口，保留配置页面以便后续恢复。
    /*
    systemItems.push({
      id: "previews",
      label: t("演示视频", "Demo videos"),
      morph: teamNavMorphIcons.previews,
      active: activeNav === "previews",
      to: href("admin-settings", { tab: "previews" }),
    })
    */
    systemItems.push({
      id: "ai-models",
      label: t("AI 模型配置", "AI models"),
      morph: teamNavMorphIcons["ai-models"],
      active: activeNav === "ai-models",
      to: href("admin-settings", { tab: "ai-models" }),
    })
  }

  const groups: WorkbenchNavGroup[] = [
    { label: t("制作中心", "Studio"), items: workItems },
    { label: t("运营配置", "Operations"), items: operationItems },
    { label: t("系统管理", "System"), items: systemItems },
  ]

  return (
    <WorkbenchLayout
      team
      navigationLabel={t("制作后台导航", "Team console navigation")}
      groups={groups}
      brandTo={href("admin-orders")}
      showHomeLink={false}
      onSignOut={() => {
        signOutTeam()
        toast.info(t("已退出后台登录", "Signed out of Studio Console"))
        void navigate(href("admin/login"), { replace: true })
      }}
      account={{
        name: member?.name ?? "Studio",
        detail: roleConfig
          ? zh
            ? roleConfig.zh
            : roleConfig.en
          : t("团队成员", "Team member"),
        image: memberAvatarUrl,
      }}
      heading={heading}
      actions={null}
    >
      <motion.div
        key={transitionKey}
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <Outlet />
      </motion.div>
    </WorkbenchLayout>
  )
}

export function TeamConsoleLayout({
  children,
}: {
  activeNav: TeamNavKey
  heading: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  return <>{children}</>
}

function inviteRequest(token: string, password?: string) {
  return fetch("/api/notifications/team-invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, password }),
  })
}

export function AdminLoginPage() {
  const { hash, search, pathname } = useLocation()
  const navigate = useNavigate()
  const query = new URLSearchParams(search)
  const returning = query.get("verify_invite") === "google"
  const code = query.get("code") ?? ""
  const { t } = usePortal()
  const [lostInvite, setLostInvite] = useState(false)
  useEffect(() => {
    if (!returning) return
    let active = true
    void finishInviteVerification(code).then(token => {
      if (!active) return
      if (!token) { setLostInvite(true); return }
      void navigate({ pathname, hash: "#invite=" + token }, { replace: true, state: { googleReturn: true } })
    }).catch(() => { if (active) setLostInvite(true) })
    return () => { active = false }
  }, [returning, code, navigate, pathname])
  if (returning) return (
    <div className="grid min-h-dvh place-items-center p-6 text-sm">
      {lostInvite ? t("验证未完成，请重新打开邀请链接。", "Reopen your invitation to try again.") : <Spinner />}
    </div>
  )
  const token = new URLSearchParams(hash.slice(1)).get("invite") ?? ""
  return <TeamLoginForm key={token} token={token} />
}

function TeamLoginForm({ token }: { token: string }) {
  const { t, zh, href, locale } = usePortal()
  const { data } = useDemo()
  const {
    isAuthenticated,
    isLiveSupabase,
    signInTeam,
    signInTeamWithPassword,
  } = useTeamAuth()
  const [query] = useSearchParams()
  const navigate = useNavigate()
  const demoMembers =
    data.teamMembers.length > 0 ? data.teamMembers : defaultTeamMembers
  const showDemoTeam = !token && (!isLiveSupabase || demoExperienceEnabled)
  const [email, setEmail] = useState(() =>
    showDemoTeam ? (demoMembers[0]?.email ?? "") : ""
  )
  const [password, setPassword] = useState(() =>
    showDemoTeam ? demoTeamPassword : ""
  )
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [inviteState, setInviteState] = useState<"loading" | "new" | "existing" | "google" | "verified" | "expired" | "failed">("loading")
  const [repeatPassword, setRepeatPassword] = useState("")
  const creating = Boolean(token) && (inviteState === "new" || inviteState === "verified")
  const verifyGoogle = inviteState === "google"
  const inviteReady = !token || creating || verifyGoogle || inviteState === "existing"
  const googleReturn = useLocation().state?.googleReturn
  useEffect(() => {
    if (!token) return
    let active = true
    void inviteRequest(token).then(async response => {
      if (!response.ok) {
        if (active) setInviteState([400, 410].includes(response.status) ? "expired" : "failed")
        return
      }
      const info = await response.json()
      if (active) {
        setEmail(info.email)
        setInviteState(info.needsGoogle
          ? hasInviteProof(token, info.email) ? "verified" : "google"
          : info.registered ? "existing" : "new")
      }
    }).catch(() => { if (active) setInviteState("failed") })
    return () => { active = false }
  }, [token])

  const rawRedirect = query.get("redirect")
  const targetUrl =
    rawRedirect && rawRedirect.startsWith(`/${locale}/admin`)
      ? rawRedirect
      : href("admin-orders")

  if (isAuthenticated && !token) {
    return <Navigate to={targetUrl} replace />
  }

  function loginWithMemberId(memberId: string) {
    const ok = signInTeam(memberId)
    if (!ok) {
      setError(
        t(
          "该账号已被停用，请联系管理员。",
          "This account is disabled. Contact an administrator."
        )
      )
      return
    }
    toast.success(t("已登录制作管理后台", "Signed in to Studio Console"))
    void navigate(targetUrl, { replace: true })
  }

  async function quickSignInTestTeam(
    account: (typeof testEnvAccounts.team)[number]
  ) {
    if (submitting) return
    setError("")
    setEmail(account.email)
    setPassword(account.password)
    setSubmitting(true)
    try {
      const res = await signInTeamWithPassword(account.email, account.password)
      if (!res.ok) {
        setError(
          res.reason === "not_team_member"
            ? t(
                "该测试账号尚未关联后台权限，请先执行 supabase/seed_test_environment.sql。",
                "Test team account is not linked yet. Run supabase/seed_test_environment.sql first."
              )
            : t(
                "测试后台账号登录失败，请先在测试 Supabase 执行 supabase/seed_test_environment.sql 初始化账号。",
                "Test team sign-in failed. Run supabase/seed_test_environment.sql in your test Supabase SQL Editor first."
              )
        )
        return
      }
      toast.success(t("已登录制作管理后台", "Signed in to Studio Console"))
      void navigate(targetUrl, { replace: true })
    } finally {
      setSubmitting(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    if (submitting || !inviteReady || (token && !isLiveSupabase)) return

    if (isLiveSupabase) {
      const normalized = email.trim().toLowerCase()
      const matchedDemo =
        !token && demoExperienceEnabled && password === demoTeamPassword
          ? demoMembers.find((item) => item.email.toLowerCase() === normalized)
          : undefined
      if (matchedDemo) {
        loginWithMemberId(matchedDemo.id)
        return
      }
      setSubmitting(true)
      try {
        if (verifyGoogle) {
          await startInviteVerification(token, email)
          return
        }
        if (creating) {
          if (password !== repeatPassword) {
            setError(t("两次输入的密码不一致。", "Passwords do not match."))
            return
          }
          const verified = inviteState === "verified"
          // Re-check expiry and password status after returning from Google.
          const created = await inviteRequest(token, verified ? undefined : password)
          if (created.status === 410) { setInviteState("expired"); return }
          if (created.status === 409) {
            setInviteState("existing")
            setPassword("")
            setError(t("此邮箱已有账号，请使用原密码。", "Use the existing password for this email."))
            return
          }
          if (!created.ok) {
            setError(created.status === 422
              ? t("请换用更强的密码，至少 10 个字符，最多 72 字节。", "Choose a stronger password (10+ characters, up to 72 bytes).")
              : t("暂时无法创建账号，请稍后重试。", "Unable to create the account. Try again later."))
            return
          }
          if (verified) {
            const current = await created.json()
            if (!current.needsGoogle || current.email !== email) {
              setInviteState("existing")
              setPassword("")
              setError(t("账号状态已变化，请刷新邀请页面。", "Account changed. Refresh your invitation."))
              return
            }
            if (new TextEncoder().encode(password).length > 72) {
              setError(t("密码最多 72 字节。", "Use at most 72 bytes for your password."))
              return
            }
            try {
              if (!await setVerifiedPassword(token, email, password)) {
                setInviteState("google")
                setPassword("")
                setRepeatPassword("")
                setError(t("验证已过期，请重新验证。", "Verification expired. Verify again."))
                return
              }
            } catch {
              setError(t("未能设置密码，请更换密码后重试。", "Could not set password. Try a different password."))
              return
            }
          }
          setInviteState("existing")
        }
        const res = await signInTeamWithPassword(email.trim(), password, token || undefined)
        if (!res.ok) {
          if (res.reason === "invalid_invite") {
            setInviteState("expired")
          } else if (res.reason === "not_team_member") {
            setError(
              t(
                "该账号未被分配后台管理权限，请联系管理员。",
                "This account does not have Studio Console access."
              )
            )
          } else if (res.reason === "account_disabled") {
            setError(
              t(
                "该账号已被管理员停用，无法登录后台。",
                "This account is disabled and cannot sign in."
              )
            )
          } else {
            setError(
              t(
                "工作邮箱或密码不正确，请检查后重试。",
                "Invalid work email or password. Please try again."
              )
            )
          }
          return
        }
        toast.success(t("已登录制作管理后台", "Signed in to Studio Console"))
        void navigate(targetUrl, { replace: true })
      } catch {
        setError(t("登录失败，请稍后重试。", "Sign-in failed. Please retry."))
      } finally {
        setSubmitting(false)
      }
      return
    }

    const normalized = email.trim().toLowerCase()
    const matched = data.teamMembers.find(
      (item) => item.email.toLowerCase() === normalized
    )
    if (!matched) {
      setError(
        t(
          "未找到该工作邮箱，请联系管理员分配账号。",
          "Work email not found. Ask an administrator to provision your account."
        )
      )
      return
    }
    if (!matched.active) {
      setError(
        t(
          "该账号已被管理员停用，无法登录后台。",
          "This account is disabled and cannot sign in."
        )
      )
      return
    }
    loginWithMemberId(matched.id)
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-14 items-center justify-between border-b border-white/10 bg-brand-navy px-4 text-brand-navy-foreground sm:px-6">
        <div className="flex items-center gap-3">
          <BrandMark studio dark />
          <Badge
            variant="outline"
            className="hidden border-white/20 bg-white/10 text-[0.6875rem] text-white/85 sm:inline-flex"
          >
            {t("内部制作与管理后台", "Internal Console")}
          </Badge>
        </div>
        <LanguageSwitch dark />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-8 sm:px-8">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <div className="inline-flex items-center gap-3 text-left">
            <img
              src="/portal-media/nextgen-avatar-mark-small.png"
              alt="NextGen Studio"
              width={44}
              height={40}
              decoding="async"
              className="h-10 w-auto shrink-0 object-contain"
            />
            <div className="flex flex-col leading-none">
              <span className="font-serif text-2xl font-bold tracking-tight text-foreground">
                NextGen Studio
              </span>
              <span className="mt-1 text-xs font-medium text-muted-foreground">
                by 2301 Pictures
              </span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              "内部数字人制作协同与订单管理平台",
              "Internal production workflow & order operations"
            )}
          </p>
        </div>

        <Card className="w-full max-w-md shadow-xs">
          <CardHeader className="gap-1.5 text-center">
            <CardTitle className="text-lg font-semibold tracking-tight">
              <h1>{token ? t("加入制作团队", "Join the studio team") : t("工作人员登录", "Studio Console sign in")}</h1>
            </CardTitle>
          </CardHeader>

          <CardContent className="flex flex-col gap-5">
            {!inviteReady ? (
              inviteState === "loading" ? <Spinner className="mx-auto" /> :
                <Alert><AlertDescription>{inviteState === "expired"
                  ? t("邀请已失效或已使用，请联系管理员重新生成链接。", "Invitation expired or already used. Request a new link from your administrator.")
                  : t("暂时无法读取邀请，请刷新重试。", "Cannot load invitation. Please refresh.")}</AlertDescription></Alert>
            ) : <form onSubmit={(event) => void submit(event)}>
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel htmlFor="team-login-email">
                    {t("工作邮箱", "Work email")}
                  </FieldLabel>
                  <InputGroup className="h-9">
                    <InputGroupAddon>
                      <Mail aria-hidden="true" />
                    </InputGroupAddon>
                    <InputGroupInput
                      id="team-login-email"
                      readOnly={Boolean(token)}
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

                {verifyGoogle ? (
                  <p className="text-sm text-muted-foreground">
                    {googleReturn
                      ? t("验证未通过，请选择与受邀邮箱一致的 Google 账号。", "Verification failed. Choose the invited Google account.")
                      : t("请先用此邮箱验证 Google 身份，再设置平台登录密码。", "Verify this Google account to set your platform password.")}
                  </p>
                ) : <Field>
                  <FieldLabel htmlFor="team-login-password">
                    {creating ? t("设置密码（至少 10 个字符）", "Set password (10+ characters)") :
                      token ? t("已有账号密码", "Existing account password") : t("密码", "Password")}
                  </FieldLabel>
                  <InputGroup className="h-9">
                    <InputGroupAddon>
                      <LockKeyhole aria-hidden="true" />
                    </InputGroupAddon>
                    <InputGroupInput
                      id="team-login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={creating ? "new-password" : "current-password"}
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value)
                        setError("")
                      }}
                      minLength={creating ? 10 : 6}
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
                        onClick={() => setShowPassword((value) => !value)}
                      >
                        {showPassword ? (
                          <EyeOff aria-hidden="true" />
                        ) : (
                          <Eye aria-hidden="true" />
                        )}
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                </Field>}

                {creating && (
                  <Field>
                    <FieldLabel htmlFor="team-repeat-password">{t("确认密码", "Confirm password")}</FieldLabel>
                    <Input id="team-repeat-password" type="password" autoComplete="new-password" required
                      value={repeatPassword} onChange={event => setRepeatPassword(event.target.value)} />
                  </Field>
                )}
                {error && (
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={submitting}
                >
                  {submitting ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <LogIn data-icon="inline-start" aria-hidden="true" />
                  )}
                  {submitting
                    ? t("正在验证身份…", "Signing in…")
                    : verifyGoogle ? t("使用 Google 验证身份", "Verify with Google")
                    : token ? t("加入团队并登录", "Join team and sign in") : t("登录管理后台", "Sign in")}
                </Button>
              </FieldGroup>
            </form>}

            {!token && isTestEnvironment && isLiveSupabase && demoExperienceEnabled && (
              <>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <Separator className="min-w-0 flex-1" />
                  <span>
                    {t("测试环境快捷登录", "Test environment quick sign-in")}
                  </span>
                  <Separator className="min-w-0 flex-1" />
                </div>

                <div className="flex flex-col gap-2">
                  {testEnvAccounts.team.map((item) => (
                    <Button
                      key={item.email}
                      type="button"
                      variant="outline"
                      disabled={submitting}
                      className="h-auto justify-between gap-3 px-3 py-2 text-left"
                      onClick={() => void quickSignInTestTeam(item)}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Avatar className="size-7">
                          <AvatarFallback className="bg-brand-navy text-[0.6875rem] font-semibold text-white">
                            {item.name.slice(0, 1)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm font-medium">
                            {item.name}
                          </span>
                          <span className="truncate font-mono text-[0.6875rem] text-muted-foreground">
                            {item.email}
                          </span>
                        </span>
                      </span>
                      <Badge
                        variant={
                          item.roleId === "admin" ? "default" : "secondary"
                        }
                      >
                        {zh ? item.roleZh : item.roleEn}
                      </Badge>
                    </Button>
                  ))}
                </div>
              </>
            )}

            {showDemoTeam && (
              <>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <Separator className="min-w-0 flex-1" />
                  <span>{t("测试环境账号", "Test environment accounts")}</span>
                  <Separator className="min-w-0 flex-1" />
                </div>

                <div className="flex flex-col gap-2">
                  {demoMembers.map((item) => {
                    const role = getRoleConfig(data.teamRoles, item.roleId)
                    return (
                      <Button
                        key={item.id}
                        type="button"
                        variant="outline"
                        disabled={!item.active}
                        className="h-auto justify-between gap-3 px-3 py-2 text-left"
                        onClick={() => loginWithMemberId(item.id)}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Avatar className="size-7">
                            <AvatarFallback className="bg-brand-navy text-[0.6875rem] font-semibold text-white">
                              {item.name.slice(0, 1)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate text-sm font-medium">
                              {item.name}
                            </span>
                            <span className="truncate font-mono text-[0.6875rem] text-muted-foreground">
                              {item.email}
                            </span>
                          </span>
                        </span>
                        <Badge
                          variant={
                            item.roleId === "admin" ? "default" : "secondary"
                          }
                        >
                          {role ? (zh ? role.zh : role.en) : item.roleId}
                        </Badge>
                      </Button>
                    )
                  })}
                </div>
              </>
            )}
          </CardContent>

          <CardFooter className="flex-col gap-2 border-t bg-muted/25 py-3 text-center text-xs text-muted-foreground">
            <span>
              {t(
                "内部账号由管理员分配，不开放公开注册。",
                "Accounts are provisioned by administrators."
              )}
            </span>
            {isTestEnvironment && demoExperienceEnabled && (
              <ActionLink size="xs" variant="ghost" to={href("auth")}>
                {t("← 返回客户端登录", "← Back to client sign in")}
              </ActionLink>
            )}
          </CardFooter>
        </Card>

        <p className="text-center text-xs text-muted-foreground/80">
          © 2301 Pictures · nextgenavatar.com
        </p>
      </main>
    </div>
  )
}

export function AdminPermissionsPage() {
  const { t, zh, href } = usePortal()
  const {
    data,
    isLiveSupabase,
    authUser,
    toggleTeamRolePermission,
    resetTeamRolePermissions,
    addTeamMember,
    updateTeamMember,
  } = useDemo()
  const { member, can } = useTeamAuth()
  const [query, setQuery] = useSearchParams()
  const tab = query.get("tab") === "members" ? "members" : "roles"

  const [addOpen, setAddOpen] = useState(false)
  const [invitation, setInvitation] = useState<{ email: string; url: string } | null>(null)
  const [inviting, setInviting] = useState(false)
  const liveTeam = isLiveSupabase && Boolean(authUser && !authUser.isDemo && authUser.id === member?.userId)
  const [newName, setNewName] = useState("")
  const [newEmail, setNewEmail] = useState("")
  const [newRoleId, setNewRoleId] = useState<TeamRoleId>("producer")
  const [focusedRole, setFocusedRole] = useState<TeamRoleId | null>(null)
  const [memberQuery, setMemberQuery] = useState("")
  const [memberRoleFilter, setMemberRoleFilter] = useState<"all" | TeamRoleId>(
    "all"
  )
  const [memberPage, setMemberPage] = useState(1)
  const [memberPageSize, setMemberPageSize] = useState(10)

  function setTab(next: string) {
    const params = new URLSearchParams(query)
    params.set("tab", next)
    setQuery(params, { replace: true })
  }

  if (!can("team:manage")) {
    return (
      <TeamConsoleLayout
        activeNav="permissions"
        heading={<h1>{t("权限与成员", "Roles & access")}</h1>}
      >
        <main className="flex flex-1 items-center justify-center p-6">
          <Empty className="max-w-md border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>
                {t("无权访问权限管理", "Access restricted")}
              </EmptyTitle>
              <EmptyDescription>
                {t(
                  "当前角色未被分配权限管理权，请联系管理员。",
                  "Your role does not include permission to manage team access."
                )}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <ActionLink primary to={href("admin-orders")}>
                {t("返回订单管理", "Back to orders")}
              </ActionLink>
            </EmptyContent>
          </Empty>
        </main>
      </TeamConsoleLayout>
    )
  }

  function togglePermission(roleId: TeamRoleId, permission: PermissionKey) {
    void toggleTeamRolePermission(roleId, permission).then((ok) => {
      if (ok) {
        toast.success(
          t(
            "角色权限已更新并即时生效。",
            "Role permissions updated immediately."
          )
        )
      } else {
        toast.error(
          t("权限更新失败，请稍后重试。", "Could not update role permissions.")
        )
      }
    })
  }

  function resetRoles() {
    void resetTeamRolePermissions().then((ok) => {
      if (ok) {
        toast.success(
          t("已恢复默认角色权限。", "Default role permissions restored.")
        )
      } else {
        toast.error(
          t("恢复默认权限失败，请重试。", "Could not restore default roles.")
        )
      }
    })
  }

  function changeMemberRole(memberId: string, roleId: TeamRoleId) {
    if (memberId === member?.id && roleId !== "admin") {
      toast.error(
        t(
          "不能降级当前登录的管理员账号。",
          "You cannot downgrade your own active administrator account."
        )
      )
      return
    }
    void updateTeamMember(memberId, { roleId }).then((ok) => {
      if (ok) toast.success(t("成员角色已更新。", "Member role updated."))
      else
        toast.error(
          t("成员角色更新失败，请重试。", "Could not update member role.")
        )
    })
  }

  function toggleMemberActive(memberId: string, active: boolean) {
    if (memberId === member?.id && !active) {
      toast.error(
        t("不能停用当前登录的账号。", "You cannot disable your own account.")
      )
      return
    }
    void updateTeamMember(memberId, { active }).then((ok) => {
      if (ok) {
        toast.success(
          active
            ? t("成员账号已启用。", "Member account enabled.")
            : t("成员账号已停用。", "Member account disabled.")
        )
      } else {
        toast.error(
          t("账号状态更新失败，请重试。", "Could not update account status.")
        )
      }
    })
  }

  async function generateInvite(email: string) {
    setInviting(true)
    try {
      const result = await getSupabaseClient()?.rpc("issue_team_invite", { p_email: email })
      if (!result?.data || result.error) throw new Error("invite_failed")
      const base = new URL(import.meta.env.BASE_URL, window.location.origin)
      const url = new URL(href("admin/login").slice(1), base)
      url.hash = "invite=" + result.data
      setInvitation({ email, url: url.toString() })
    } catch {
      toast.error(t("链接生成失败，请刷新成员列表后重试。", "Could not generate link. Refresh members and retry."))
    } finally {
      setInviting(false)
    }
  }

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanName = newName.trim()
    const cleanEmail = newEmail.trim().toLowerCase()
    if (!cleanName || !cleanEmail || inviting) return
    if (
      data.teamMembers.some((item) => item.email.toLowerCase() === cleanEmail)
    ) {
      toast.error(t("该工作邮箱已存在。", "This work email already exists."))
      return
    }
    setInviting(true)
    const ok = await addTeamMember({
      name: cleanName,
      email: cleanEmail,
      roleId: newRoleId,
    })
    setInviting(false)
    if (!ok) {
      toast.error(
        t("创建成员失败，请检查权限后重试。", "Could not create team member.")
      )
      return
    }
    setNewName("")
    setNewEmail("")
    setNewRoleId("producer")
    setAddOpen(false)
    if (liveTeam) await generateInvite(cleanEmail)
    else toast.success(t(`已创建演示成员 ${cleanName}。`, `Added demo member ${cleanName}.`))
  }

  const normalizedMemberQuery = memberQuery.trim().toLowerCase()
  const filteredMembers = data.teamMembers.filter((item) => {
    if (memberRoleFilter !== "all" && item.roleId !== memberRoleFilter) {
      return false
    }
    if (!normalizedMemberQuery) return true
    return (
      item.name.toLowerCase().includes(normalizedMemberQuery) ||
      item.email.toLowerCase().includes(normalizedMemberQuery)
    )
  })
  const safeMemberPage = Math.min(
    memberPage,
    Math.max(1, Math.ceil(filteredMembers.length / memberPageSize))
  )
  const pagedMembers = filteredMembers.slice(
    (safeMemberPage - 1) * memberPageSize,
    safeMemberPage * memberPageSize
  )

  const permissionGroups: {
    id: PermissionMeta["group"]
    zh: string
    en: string
  }[] = [
    { id: "orders", zh: "订单管理", en: "Orders" },
    { id: "production", zh: "制作协同", en: "Production" },
    { id: "operations", zh: "运营配置", en: "Operations" },
    { id: "system", zh: "系统安全", en: "System & access" },
  ]

  function roleIcon(roleId: TeamRoleId) {
    if (roleId === "admin") return ShieldCheck
    if (roleId === "lead") return UserCheck
    return Clapperboard
  }

  return (
    <TeamConsoleLayout
      activeNav="permissions"
      heading={<h1>{t("权限与成员", "Roles & access")}</h1>}
    >
      <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-3.5 py-4 sm:px-8 sm:py-6">
        <Dialog open={Boolean(invitation)} onOpenChange={open => { if (!open) setInvitation(null) }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{t("团队邀请链接", "Team invitation link")}</DialogTitle>
              <DialogDescription>
                {t(`请私下发送给 ${invitation?.email}。链接仅可使用一次，24 小时内有效。`,
                  `Share privately with ${invitation?.email}. Valid once for 24 hours.`)}
              </DialogDescription>
            </DialogHeader>
            <Input aria-label={t("邀请链接", "Invitation link")} readOnly value={invitation?.url ?? ""}
              onFocus={event => event.target.select()} />
            <DialogFooter>
              <Button onClick={async () => {
                if (!invitation) return
                try {
                  await navigator.clipboard.writeText(invitation.url)
                  toast.success(t("链接已复制", "Link copied"))
                } catch {
                  toast.error(t("请手动复制上面的链接。", "Copy the link above manually."))
                }
              }}>{t("复制链接", "Copy link")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Tabs value={tab} onValueChange={setTab} className="gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList>
              <TabsTrigger value="roles">
                <Shield data-icon="inline-start" aria-hidden="true" />
                {t("角色权限", "Roles & permissions")}
              </TabsTrigger>
              <TabsTrigger value="members">
                <Users data-icon="inline-start" aria-hidden="true" />
                {t("团队成员", "Team members")} ({data.teamMembers.length})
              </TabsTrigger>
            </TabsList>
            {tab === "roles" ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm">
                    <RotateCcw data-icon="inline-start" aria-hidden="true" />
                    {t("恢复默认权限", "Reset defaults")}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogMedia className="bg-amber-500/12 text-amber-600">
                      <RotateCcw aria-hidden="true" />
                    </AlertDialogMedia>
                    <AlertDialogTitle>
                      {t("恢复默认角色权限？", "Reset default role permissions?")}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {t(
                        "将恢复「制作主管」与「制作人员」的默认权限配置。",
                        "Restores Producer and Lead permissions to system defaults."
                      )}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t("取消", "Cancel")}</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={resetRoles}
                    >
                      {t("确认恢复", "Reset defaults")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : (
              <Dialog open={addOpen} onOpenChange={setAddOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <UserPlus data-icon="inline-start" aria-hidden="true" />
                    {t("新增成员", "Add member")}
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle>
                      {t("新增后台成员", "Add team member")}
                    </DialogTitle>
                    <DialogDescription>
                      {t(
                        liveTeam ? "生成链接后请私下转发给成员，系统不会发送邮件。" : "演示成员仅供本地预览。",
                        liveTeam ? "Share the link privately. No email is sent." : "Demo members are for preview only."
                      )}
                    </DialogDescription>
                  </DialogHeader>
                  <form
                    onSubmit={(event) => void addMember(event)}
                    className="flex flex-col gap-4"
                  >
                    <FieldGroup className="gap-4">
                      <Field>
                        <FieldLabel htmlFor="new-member-name">
                          {t("姓名", "Name")}
                        </FieldLabel>
                        <Input
                          id="new-member-name"
                          value={newName}
                          onChange={(event) => setNewName(event.target.value)}
                          placeholder="Liam"
                          required
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="new-member-email">
                          {t("工作邮箱", "Work email")}
                        </FieldLabel>
                        <Input
                          id="new-member-email"
                          type="email"
                          value={newEmail}
                          onChange={(event) => setNewEmail(event.target.value)}
                          placeholder="liam@nextgenstudio.io"
                          required
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="new-member-role">
                          {t("分配角色", "Role")}
                        </FieldLabel>
                        <Select
                          value={newRoleId}
                          onValueChange={(value) =>
                            setNewRoleId(value as TeamRoleId)
                          }
                        >
                          <SelectTrigger id="new-member-role">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {data.teamRoles.map((role) => (
                                <SelectItem key={role.id} value={role.id}>
                                  {zh ? role.zh : role.en}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    </FieldGroup>
                    <DialogFooter>
                      <DialogClose asChild>
                        <Button type="button" variant="outline">
                          {t("取消", "Cancel")}
                        </Button>
                      </DialogClose>
                      <Button type="submit" disabled={inviting}>
                        {liveTeam ? t("生成邀请链接", "Generate invite link") : t("创建成员", "Add member")}
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>

          <TabsContent value="roles" className="m-0">
            <FadeTransition key="roles">
              <Card className="gap-0 overflow-hidden py-0 shadow-xs">
                <CardContent className="p-0">
                  <Table className="min-w-[660px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="px-5">
                          {t("权限项与说明", "Capability")}
                        </TableHead>
                        {data.teamRoles.map((role) => {
                          const RoleIcon = roleIcon(role.id)
                          const countMembers = data.teamMembers.filter(
                            (item) => item.roleId === role.id && item.active
                          ).length
                          const selected = focusedRole === role.id
                          return (
                            <TableHead
                              key={role.id}
                              className={cn(
                                "w-40 px-4 py-3 text-center",
                                selected && "bg-primary/5"
                              )}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setFocusedRole((current) =>
                                    current === role.id ? null : role.id
                                  )
                                }
                                title={zh ? role.descriptionZh : role.descriptionEn}
                                className="inline-flex flex-col items-center gap-0.5 transition-colors hover:text-primary"
                              >
                                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                                  <RoleIcon
                                    className="size-3.5 text-muted-foreground"
                                    aria-hidden="true"
                                  />
                                  <span>{zh ? role.zh : role.en}</span>
                                  {role.locked && (
                                    <LockKeyhole
                                      className="size-3 text-muted-foreground"
                                      aria-hidden="true"
                                    />
                                  )}
                                </span>
                                <span className="font-normal text-xs text-muted-foreground">
                                  {t(
                                    `${countMembers} 人`,
                                    `${countMembers} ${countMembers === 1 ? "member" : "members"}`
                                  )}
                                </span>
                              </button>
                            </TableHead>
                          )
                        })}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {permissionGroups.map((group) => {
                        const items = allPermissions.filter(
                          (perm) => perm.group === group.id
                        )
                        return [
                          <TableRow
                            key={`group-${group.id}`}
                            className="bg-muted/35 hover:bg-muted/35"
                          >
                            <TableCell
                              colSpan={data.teamRoles.length + 1}
                              className="px-5 py-2 text-[0.6875rem] font-semibold tracking-wider text-muted-foreground uppercase"
                            >
                              {zh ? group.zh : group.en}
                            </TableCell>
                          </TableRow>,
                          ...items.map((perm) => (
                            <TableRow key={perm.key}>
                              <TableCell className="px-5 py-3.5 whitespace-normal">
                                <div className="flex flex-col gap-0.5">
                                  <span className="font-medium text-foreground">
                                    {zh ? perm.zh : perm.en}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {zh ? perm.descZh : perm.descEn}
                                  </span>
                                </div>
                              </TableCell>
                              {data.teamRoles.map((role) => {
                                const checked =
                                  role.locked ||
                                  role.permissions.includes(perm.key)
                                return (
                                  <TableCell
                                    key={role.id}
                                    className={cn(
                                      "px-4 text-center",
                                      focusedRole === role.id && "bg-primary/5"
                                    )}
                                  >
                                    {role.locked ? (
                                      <span
                                        className="inline-flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary"
                                        title={t(
                                          "管理员默认拥有全部权限",
                                          "Administrators always have full access"
                                        )}
                                      >
                                        <Check
                                          className="size-3.5"
                                          aria-hidden="true"
                                        />
                                      </span>
                                    ) : (
                                      <div className="flex justify-center">
                                        <Switch
                                          checked={checked}
                                          aria-label={`${zh ? role.zh : role.en} - ${zh ? perm.zh : perm.en}`}
                                          onCheckedChange={() =>
                                            togglePermission(role.id, perm.key)
                                          }
                                        />
                                      </div>
                                    )}
                                  </TableCell>
                                )
                              })}
                            </TableRow>
                          )),
                        ]
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </FadeTransition>
          </TabsContent>

          <TabsContent value="members" className="m-0">
            <FadeTransition key="members">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <ToggleGroup
                    type="single"
                    size="sm"
                    variant="outline"
                    className="max-w-full flex-wrap"
                    value={memberRoleFilter}
                    onValueChange={(value) => {
                      if (value) {
                        setMemberRoleFilter(value as "all" | TeamRoleId)
                        setMemberPage(1)
                      }
                    }}
                  >
                    <ToggleGroupItem value="all" className="px-3 text-xs">
                      {t("全部", "All")} ({data.teamMembers.length})
                    </ToggleGroupItem>
                    {data.teamRoles.map((role) => (
                      <ToggleGroupItem
                        key={role.id}
                        value={role.id}
                        className="px-3 text-xs"
                      >
                        {zh ? role.zh : role.en}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>

                  <InputGroup className="h-9 w-full bg-card sm:w-64">
                    <InputGroupAddon>
                      <Search aria-hidden="true" />
                    </InputGroupAddon>
                    <InputGroupInput
                      value={memberQuery}
                      onChange={(event) => {
                        setMemberQuery(event.target.value)
                        setMemberPage(1)
                      }}
                      placeholder={t(
                        "搜索成员姓名或邮箱…",
                        "Search member name or email…"
                      )}
                      aria-label={t("搜索团队成员", "Search team members")}
                    />
                  </InputGroup>
                </div>

                <Card className="gap-0 overflow-hidden py-0 shadow-xs">
                  <CardContent className="p-0">
                    {pagedMembers.length > 0 ? (
                      <Table className="min-w-[600px]">
                        <TableHeader>
                          <TableRow>
                            <TableHead className="px-5">
                              {t("成员", "Member")}
                            </TableHead>
                            <TableHead>{t("角色", "Role")}</TableHead>
                            <TableHead>{t("账号状态", "Status")}</TableHead>
                            <TableHead className="w-20 px-5 text-right">
                              {t("操作", "Actions")}
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {pagedMembers.map((item) => {
                            const isSelf = item.id === member?.id
                            const roleMeta = getRoleConfig(
                              data.teamRoles,
                              item.roleId
                            )
                            return (
                              <TableRow key={item.id}>
                                <TableCell className="px-5 py-3.5">
                                  <div className="flex items-center gap-3">
                                    <Avatar className="size-9">
                                      <AvatarFallback className="bg-brand-navy text-xs font-semibold text-white">
                                        {item.name.slice(0, 1).toUpperCase()}
                                      </AvatarFallback>
                                    </Avatar>
                                    <div className="flex min-w-0 flex-col">
                                      <div className="flex items-center gap-2">
                                        <span className="truncate font-medium text-foreground">
                                          {item.name}
                                        </span>
                                        {isSelf && (
                                          <Badge variant="secondary">
                                            {t("当前登录", "You")}
                                          </Badge>
                                        )}
                                      </div>
                                      <span className="truncate font-mono text-xs text-muted-foreground">
                                        {item.email}
                                      </span>
                                    </div>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <Badge
                                    variant={
                                      item.roleId === "admin"
                                        ? "default"
                                        : "outline"
                                    }
                                  >
                                    {roleMeta
                                      ? zh
                                        ? roleMeta.zh
                                        : roleMeta.en
                                      : item.roleId}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                                    <span
                                      className={cn(
                                        "size-2 rounded-full",
                                        item.active
                                          ? "bg-emerald-500"
                                          : "bg-muted-foreground/40"
                                      )}
                                    />
                                    <span
                                      className={
                                        item.active
                                          ? "text-foreground"
                                          : "text-muted-foreground"
                                      }
                                    >
                                      {!item.active ? t("已停用", "Disabled")
                                        : liveTeam && !item.userId ? t("待加入", "Pending")
                                        : t("已启用", "Active")}
                                    </span>
                                  </span>
                                </TableCell>
                                <TableCell className="px-5 text-right">
                                  {isSelf ? (
                                    <span className="text-xs text-muted-foreground">
                                      {t("受保护", "Protected")}
                                    </span>
                                  ) : (
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon-sm"
                                          aria-label={t(
                                            `管理 ${item.name}`,
                                            `Manage ${item.name}`
                                          )}
                                        >
                                          <MoreHorizontal aria-hidden="true" />
                                        </Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent
                                        align="end"
                                        className="w-48"
                                      >
                                        <DropdownMenuLabel className="text-xs text-muted-foreground">
                                          {t("变更角色", "Change role")}
                                        </DropdownMenuLabel>
                                        <DropdownMenuGroup>
                                          {data.teamRoles.map((role) => (
                                            <DropdownMenuItem
                                              key={role.id}
                                              onSelect={() => {
                                                if (role.id !== item.roleId) {
                                                  changeMemberRole(
                                                    item.id,
                                                    role.id
                                                  )
                                                }
                                              }}
                                            >
                                              <Check
                                                className={cn(
                                                  "size-3.5",
                                                  role.id === item.roleId
                                                    ? "opacity-100"
                                                    : "opacity-0"
                                                )}
                                                aria-hidden="true"
                                              />
                                              {zh ? role.zh : role.en}
                                            </DropdownMenuItem>
                                          ))}
                                        </DropdownMenuGroup>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuGroup>
                                          {liveTeam && item.active && !item.userId && (
                                            <DropdownMenuItem disabled={inviting} onSelect={() => void generateInvite(item.email)}>
                                              {t("重新生成邀请链接", "Regenerate invite link")}
                                            </DropdownMenuItem>
                                          )}
                                          <DropdownMenuItem
                                            variant={
                                              item.active
                                                ? "destructive"
                                                : "default"
                                            }
                                            onSelect={() =>
                                              toggleMemberActive(
                                                item.id,
                                                !item.active
                                              )
                                            }
                                          >
                                            {item.active
                                              ? t("停用账号", "Disable account")
                                              : t("重新启用", "Re-enable account")}
                                          </DropdownMenuItem>
                                        </DropdownMenuGroup>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  )}
                                </TableCell>
                              </TableRow>
                            )
                          })}
                        </TableBody>
                      </Table>
                    ) : (
                      <Empty className="py-12">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <Users aria-hidden="true" />
                          </EmptyMedia>
                          <EmptyTitle>
                            {t("没有匹配的团队成员", "No matching members")}
                          </EmptyTitle>
                          <EmptyDescription>
                            {t(
                              "尝试清除搜索或切换角色筛选。",
                              "Clear the search filter or select All roles."
                            )}
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    )}
                    <DataPagination
                      page={safeMemberPage}
                      pageSize={memberPageSize}
                      total={filteredMembers.length}
                      onPageChange={setMemberPage}
                      onPageSizeChange={(size) => {
                        setMemberPageSize(size)
                        setMemberPage(1)
                      }}
                    />
                  </CardContent>
                </Card>
              </div>
            </FadeTransition>
          </TabsContent>
        </Tabs>
      </main>
    </TeamConsoleLayout>
  )
}
