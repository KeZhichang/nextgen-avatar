import { useState, type FormEvent, type ReactNode } from "react"
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router"
import { motion } from "motion/react"
import {
  Bell,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Film,
  Globe,
  Landmark,
  Mail,
  MessageSquare,
  Plus,
  Receipt,
  ShieldCheck,
  Smartphone,
  Upload,
  UserCheck,
  UserRound,
} from "lucide-react"
import { toast } from "sonner"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  clientImage,
  formatDollars,
  useDemo,
  usePortal,
} from "./demo"
import { downloadFile } from "./files"
import {
  ActionLink,
  LanguageSwitch,
  OrderIdLabel,
} from "./layout"
import {
  AppMorphIcon,
  clientNavMorphIcons,
  notificationBellMorphIcons,
} from "./morph-icons"
import {
  V6BillingBalanceSummary,
  V6DashboardHome,
} from "./v6-balance-bar"
import {
  V6BrandAndConsentsSection,
  V6MyAvatarSection,
} from "./v6-profile-assets"
import { V6ProjectStatusBadge } from "./v6-project-detail"
import { useV6Studio } from "./v6-store"
import { WorkbenchLayout } from "./workbench-layout"

function formatNotificationTime(iso: string, zh: boolean) {
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ""
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000))
  if (diffMin < 1) return zh ? "刚刚" : "Just now"
  if (diffMin < 60) return zh ? `${diffMin} 分钟前` : `${diffMin}m ago`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return zh ? `${diffHour} 小时前` : `${diffHour}h ago`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 7) return zh ? `${diffDay} 天前` : `${diffDay}d ago`
  const d = new Date(ts)
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function getNotificationVisual(eventType: string) {
  if (
    eventType === "draft_ready" ||
    eventType === "candidates_published" ||
    eventType === "script_ready" ||
    eventType === "missing_info_requested"
  ) {
    return {
      icon: Film,
      tone: "border-amber-200/80 bg-amber-50 text-amber-700",
    }
  }
  if (
    eventType === "final_delivered" ||
    eventType === "order_completed" ||
    eventType === "video_delivered" ||
    eventType === "revision_delivered"
  ) {
    return {
      icon: CheckCircle2,
      tone: "border-emerald-200/80 bg-emerald-50 text-emerald-700",
    }
  }
  if (eventType === "order_created" || eventType === "project_submitted") {
    return {
      icon: Upload,
      tone: "border-primary/20 bg-primary/8 text-primary",
    }
  }
  return {
    icon: MessageSquare,
    tone: "border-border bg-muted/60 text-muted-foreground",
  }
}

export function RequireClientAuth() {
  const { isLiveSupabase, authLoading, authUser } = useDemo()
  const { locale } = usePortal()
  const { pathname, search } = useLocation()

  if (!isLiveSupabase) return <Outlet />

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Spinner className="size-6 text-primary" />
      </div>
    )
  }

  if (!authUser) {
    const redirect = `${pathname}${search}`
    return (
      <Navigate
        to={`/${locale}/auth?redirect=${encodeURIComponent(redirect)}`}
        replace
      />
    )
  }

  return <Outlet />
}

export function ClientConsoleShell() {
  const { t, href, zh } = usePortal()
  const {
    data,
    isLiveSupabase,
    signOutAll,
    markNotificationRead,
    markAllNotificationsRead,
  } = useDemo()
  const { projects: v6Projects } = useV6Studio()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [query] = useSearchParams()
  const [notifOpen, setNotifOpen] = useState(false)

  const activeV6Projects = v6Projects.filter((p) => p.status !== "draft")
  const unreadNotifications = data.notifications.filter((item) => !item.isRead)
  const unreadCount = unreadNotifications.length
  const pendingReview = activeV6Projects.filter(
    (p) =>
      p.status === "awaiting_identity" ||
      p.status === "awaiting_script" ||
      p.status === "action_required_info" ||
      p.status === "payment_required"
  ).length
  const contextProjectId = query.get("project")
  const contextProject = contextProjectId
    ? activeV6Projects.find((p) => p.id === contextProjectId)
    : (activeV6Projects.find(
        (p) =>
          p.status === "awaiting_identity" ||
          p.status === "awaiting_script" ||
          p.status === "action_required_info"
      ) ?? activeV6Projects[0])
  const hubParams: Record<string, string> | undefined = contextProject
    ? { project: contextProject.id }
    : undefined

  const isHub =
    pathname.includes("/order-chat") || pathname.includes("/video-review")
  const isPlanner = pathname.includes("/content-planner")
  const isAcademy = pathname.includes("/academy")
  const workspaceTab =
    query.get("tab") === "billing"
      ? "billing"
      : query.get("tab") === "profile"
        ? "profile"
        : "overview"
  const activeNav = isHub
    ? "hub"
    : isPlanner
      ? "planner"
      : isAcademy
        ? "academy"
        : workspaceTab

  const transitionKey = isHub
    ? "client-hub"
    : isPlanner
      ? "content-planner"
      : isAcademy
        ? "academy"
        : `workspace:${workspaceTab}`

  const heading: ReactNode = (() => {
    if (isPlanner) {
      return <h1>{t("AI 内容策划", "AI Content Planner")}</h1>
    }
    if (isAcademy) {
      return <h1>{t("短视频学院", "Content Academy")}</h1>
    }
    if (isHub) {
      if (contextProject) {
        return (
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate">
              {t("订单与审片", "Orders & review")}
              <span className="hidden sm:inline">
                {" "}
                ·{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {contextProject.title}
                </span>
              </span>
            </span>
            <span className="hidden shrink-0 sm:inline-flex">
              <V6ProjectStatusBadge status={contextProject.status} zh={zh} />
            </span>
          </div>
        )
      }
      return <h1>{t("订单与审片", "Orders & review")}</h1>
    }
    if (workspaceTab === "billing") {
      return <h1>{t("账单与发票", "Billing & invoices")}</h1>
    }
    if (workspaceTab === "profile") {
      return <h1>{t("个人资料", "Profile")}</h1>
    }
    return <h1>{t("工作台", "Workspace")}</h1>
  })()

  return (
    <WorkbenchLayout
      navigationLabel={t("工作台导航", "Workspace navigation")}
      brandTo={href("workspace")}
      items={[
        {
          id: "overview",
          label: t("工作台", "Workspace"),
          morph: clientNavMorphIcons.overview,
          active: activeNav === "overview",
          to: href("workspace"),
        },
        {
          id: "planner",
          label: t("AI 内容策划", "AI Content Planner"),
          morph: clientNavMorphIcons.planner,
          active: activeNav === "planner",
          to: href("content-planner"),
        },
        {
          id: "academy",
          label: t("短视频学院", "Content Academy"),
          morph: clientNavMorphIcons.academy,
          active: activeNav === "academy",
          to: href("academy"),
        },
        {
          id: "hub",
          label: t("订单与审片", "Orders & review"),
          morph: clientNavMorphIcons.hub,
          active: activeNav === "hub",
          badge: pendingReview || undefined,
          to: href("video-review", hubParams),
        },
        {
          id: "billing",
          label: t("账单与发票", "Billing & invoices"),
          morph: clientNavMorphIcons.billing,
          active: activeNav === "billing",
          to: href("workspace", { tab: "billing" }),
        },
        {
          id: "profile",
          label: t("个人资料", "Profile"),
          morph: clientNavMorphIcons.profile,
          active: activeNav === "profile",
          to: href("workspace", { tab: "profile" }),
        },
      ]}
      account={{
        name: data.account.name || data.account.email || "Client",
        detail: data.account.company || data.account.email,
        image: data.account.avatarUrl || clientImage,
      }}
      onSignOut={
        isLiveSupabase
          ? () => {
              void signOutAll()
              toast.info(t("已退出登录", "Signed out"))
              void navigate(href("auth"), { replace: true })
            }
          : undefined
      }
      accountActions={
        <DropdownMenuItem asChild>
          <Link to={href("workspace", { tab: "profile" })}>
            <UserRound aria-hidden="true" />
            {t("个人资料", "Profile")}
          </Link>
        </DropdownMenuItem>
      }
      heading={heading}
      actions={
        <>
          <Popover open={notifOpen} onOpenChange={setNotifOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="icon-sm"
                className={
                  notifOpen
                    ? "relative border-primary/40 bg-accent/60 text-primary"
                    : "relative"
                }
                aria-label={
                  notifOpen
                    ? t("关闭通知", "Close notifications")
                    : t("通知", "Notifications")
                }
              >
                <AppMorphIcon
                  icon={
                    notifOpen
                      ? notificationBellMorphIcons.open
                      : unreadCount > 0
                        ? notificationBellMorphIcons.unread
                        : notificationBellMorphIcons.read
                  }
                  size={16}
                  strokeWidth={notifOpen || unreadCount > 0 ? 2.1 : 1.9}
                  className={
                    notifOpen || unreadCount > 0
                      ? "size-4 text-primary transition-colors duration-200"
                      : "size-4 text-foreground transition-colors duration-200"
                  }
                />
                {!notifOpen && unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-primary font-mono text-[0.625rem] font-semibold text-primary-foreground">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              sideOffset={8}
              className="w-[min(360px,calc(100vw-1.5rem))] gap-0 overflow-hidden rounded-xl p-0 shadow-lg"
            >
              <div className="flex items-center justify-between gap-2 border-b bg-card px-4 py-3">
                <PopoverHeader className="flex-row items-center gap-2">
                  <PopoverTitle className="text-sm font-semibold text-foreground">
                    {t("消息通知", "Notifications")}
                  </PopoverTitle>
                  {unreadCount > 0 && (
                    <Badge
                      variant="secondary"
                      className="h-5 rounded-full px-1.5 font-mono text-[0.6875rem] tabular-nums"
                    >
                      {unreadCount}
                    </Badge>
                  )}
                </PopoverHeader>
                {unreadCount > 0 && (
                  <Button
                    variant="ghost"
                    size="xs"
                    className="h-7 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      void markAllNotificationsRead()
                      toast.success(
                        t(
                          "已标记全部通知为已读",
                          "All notifications marked read"
                        )
                      )
                    }}
                  >
                    {t("全部已读", "Mark all read")}
                  </Button>
                )}
              </div>
              <ScrollArea className="max-h-88">
                <div className="flex flex-col divide-y divide-border/70">
                {data.notifications.length > 0 ? (
                  data.notifications.slice(0, 8).map((item) => {
                    const dest =
                      item.orderId &&
                      (item.orderId.startsWith("v6-proj-") ||
                        item.orderId.startsWith("PRJ-") ||
                        item.orderId.startsWith("v6-"))
                        ? href("video-review", { project: item.orderId })
                        : href("video-review")
                    const { icon: Icon, tone } = getNotificationVisual(
                      item.eventType
                    )
                    const timeText = formatNotificationTime(item.createdAt, zh)
                    return (
                      <Link
                        key={item.id}
                        to={dest}
                        onClick={() => {
                          if (!item.isRead) void markNotificationRead(item.id)
                          setNotifOpen(false)
                        }}
                        className={`group flex items-start gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted/55 ${
                          item.isRead ? "bg-card" : "bg-primary/[0.035]"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border transition-opacity ${tone} ${
                            item.isRead ? "opacity-70" : "opacity-100"
                          }`}
                        >
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={
                                item.isRead
                                  ? "line-clamp-1 text-xs font-medium text-foreground/80"
                                  : "line-clamp-1 text-xs font-semibold text-foreground"
                              }
                            >
                              {zh ? item.titleZh : item.titleEn}
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                              {timeText && (
                                <span className="font-mono text-[0.625rem] text-muted-foreground/80 tabular-nums">
                                  {timeText}
                                </span>
                              )}
                              {!item.isRead && (
                                <span
                                  aria-label={t("未读", "Unread")}
                                  className="size-1.5 rounded-full bg-primary"
                                />
                              )}
                            </div>
                          </div>
                          {(zh ? item.bodyZh : item.bodyEn) && (
                            <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                              {zh ? item.bodyZh : item.bodyEn}
                            </span>
                          )}
                        </div>
                      </Link>
                    )
                  })
                ) : (
                  <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                    <span className="flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      <Bell className="size-4" aria-hidden="true" />
                    </span>
                    <p className="text-xs text-muted-foreground">
                      {t("暂无消息通知", "No notifications yet")}
                    </p>
                  </div>
                )}
                </div>
              </ScrollArea>
            </PopoverContent>
          </Popover>
          <Button
            asChild
            size="sm"
            className="size-8 px-0 sm:w-auto sm:px-3"
          >
            <Link
              to={href("checkout")}
              aria-label={t("再次购买", "Buy a package")}
            >
              <Plus aria-hidden="true" className="size-4 sm:size-3.5" />
              <span className="hidden sm:inline">
                {t("再次购买", "Buy a package")}
              </span>
            </Link>
          </Button>
        </>
      }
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

function ProfileSettingsView({
  account,
  isGoogleLinked,
  onSave,
}: {
  account: { name: string; email: string; company: string; avatarUrl?: string }
  isGoogleLinked: boolean
  onSave: (profile: {
    name: string
    email: string
    company: string
  }) => Promise<boolean>
}) {
  const { t } = usePortal()
  const { activeAvatar } = useV6Studio()
  const [section, setSection] = useState<"account" | "avatar" | "brand">(
    "account"
  )
  const [name, setName] = useState(account.name)
  const [email, setEmail] = useState(account.email)
  const [company, setCompany] = useState(account.company)
  const [saving, setSaving] = useState(false)

  const isDirty =
    name.trim() !== account.name.trim() ||
    email.trim() !== account.email.trim() ||
    company.trim() !== account.company.trim()

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isDirty || saving) return
    setSaving(true)
    try {
      const ok = await onSave({
        name: name.trim(),
        email: email.trim(),
        company: company.trim(),
      })
      if (ok) {
        toast.success(t("个人设置已保存", "Profile settings saved"))
      } else {
        toast.error(
          t("保存失败，请稍后重试。", "Could not save profile. Please try again.")
        )
      }
    } finally {
      setSaving(false)
    }
  }

  function resetDraft() {
    setName(account.name)
    setEmail(account.email)
    setCompany(account.company)
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <Tabs
        value={section}
        onValueChange={(v) => setSection(v as "account" | "avatar" | "brand")}
      >
        <TabsList className="w-full">
          <TabsTrigger value="account" className="flex-1 gap-1.5 text-xs">
            <UserRound className="size-3.5" aria-hidden="true" />
            {t("账号资料", "Account")}
          </TabsTrigger>
          <TabsTrigger value="avatar" className="flex-1 gap-1.5 text-xs">
            <UserCheck className="size-3.5" aria-hidden="true" />
            {t("我的数字人", "My Avatar")}
            {activeAvatar && (
              <span
                className="size-1.5 rounded-full bg-emerald-500"
                aria-hidden="true"
              />
            )}
          </TabsTrigger>
          <TabsTrigger value="brand" className="flex-1 gap-1.5 text-xs">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            {t("品牌名片与授权", "Brand & Consents")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="account" className="mt-4">
          <Card className="gap-0 overflow-hidden py-0 shadow-xs">
        {/* 1. Brand Cover Banner */}
        <div className="relative h-32 w-full overflow-hidden bg-brand-navy sm:h-36">
          <img
            src="/portal-media/quote-header-bg.svg"
            alt=""
            className="size-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-brand-navy/50 via-transparent to-transparent" />
          <div className="absolute top-3.5 right-4">
            <Badge
              variant="outline"
              className="border-white/20 bg-brand-navy/65 text-[0.6875rem] font-medium text-white backdrop-blur-md"
            >
              <span
                className="mr-1.5 inline-block size-1.5 rounded-full bg-emerald-400"
                aria-hidden="true"
              />
              {isGoogleLinked
                ? t("Google 已关联", "Google connected")
                : t("已验证账户", "Verified account")}
            </Badge>
          </div>
        </div>

        {/* 2. Overlapping Avatar + Quick Reuse Action + Identity Meta */}
        <div className="px-4 pb-5 sm:px-6 sm:pb-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="relative -mt-12 flex items-end sm:-mt-14">
              <Avatar className="size-22 rounded-full bg-card shadow-md ring-4 ring-card sm:size-24">
                <AvatarImage
                  src={account.avatarUrl || clientImage}
                  alt=""
                  referrerPolicy="no-referrer"
                />
                <AvatarFallback className="rounded-full text-xl font-semibold">
                  {(account.name || account.email || "U")
                    .slice(0, 1)
                    .toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span
                className="absolute right-1 bottom-1 size-3.5 rounded-full bg-emerald-500 ring-2 ring-card"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-1.5">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              {account.name || t("未设置姓名", "Unnamed account")}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{account.email}</span>
              </span>
              {account.company && (
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{account.company}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <Separator />

        {/* 3. Unified Inline Profile Form + Language Preference */}
        <form onSubmit={(event) => void saveProfile(event)}>
          <CardContent className="flex flex-col gap-5 p-4 sm:p-6">
            <FieldGroup className="gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="profile-name">
                    {t("姓名", "Full name")}
                  </FieldLabel>
                  <Input
                    id="profile-name"
                    className="h-9"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="profile-company">
                    {t("公司 / 品牌", "Company / brand")}
                  </FieldLabel>
                  <Input
                    id="profile-company"
                    className="h-9"
                    placeholder={t(
                      "选填，如 Apex Labs",
                      "Optional, e.g. Apex Labs"
                    )}
                    value={company}
                    onChange={(event) => setCompany(event.target.value)}
                  />
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="profile-email">
                  {t("联系邮箱", "Email address")}
                </FieldLabel>
                <Input
                  id="profile-email"
                  className="h-9"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </Field>
            </FieldGroup>

            <Separator />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/40 text-muted-foreground">
                  <Globe className="size-4" aria-hidden="true" />
                </span>
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-foreground">
                    {t("界面语言", "Display language")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t(
                      "支持 English 与简体中文即时切换",
                      "Switch between English and Simplified Chinese"
                    )}
                  </span>
                </div>
              </div>
              <LanguageSwitch />
            </div>
          </CardContent>

          <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/20 px-4 py-3.5 sm:px-6">
            <span className="text-xs text-muted-foreground">
              {isDirty
                ? t("有尚未保存的更改", "You have unsaved changes")
                : t("所有资料已是最新", "All changes saved")}
            </span>
            <div className="flex items-center gap-2">
              {isDirty && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetDraft}
                  disabled={saving}
                >
                  {t("重置", "Reset")}
                </Button>
              )}
              <Button type="submit" size="sm" disabled={!isDirty || saving}>
                {saving && <Spinner data-icon="inline-start" />}
                {t("保存更改", "Save changes")}
              </Button>
            </div>
          </CardFooter>
        </form>
      </Card>
        </TabsContent>

        <TabsContent value="avatar" className="mt-4">
          <V6MyAvatarSection />
        </TabsContent>

        <TabsContent value="brand" className="mt-4">
          <V6BrandAndConsentsSection />
        </TabsContent>
      </Tabs>
    </div>
  )
}

export function WorkspacePage() {
  const { t, href, zh } = usePortal()
  const { data, authUser, saveAccountProfile } = useDemo()
  const [query] = useSearchParams()
  const tab: "overview" | "billing" | "profile" =
    query.get("tab") === "billing"
      ? "billing"
      : query.get("tab") === "profile"
        ? "profile"
        : "overview"
  const orders = data.orders.filter((value) =>
    authUser && !authUser.isDemo && value.clientId
      ? value.clientId === authUser.id
      : value.client === data.account.name
  )

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-3.5 py-4 sm:gap-6 sm:px-8 sm:py-6">
      <div className="flex flex-col gap-6">
        {tab === "overview" && <V6DashboardHome />}

        {tab === "billing" && (
          <div className="flex flex-col gap-4">
            <V6BillingBalanceSummary />
            <Card className="gap-0 overflow-hidden py-0 shadow-xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b px-4 py-3.5 sm:px-6 sm:py-4">
                <div className="flex flex-col gap-0.5">
                  <CardTitle className="text-base font-semibold">
                    <h2>{t("付款与收据记录", "Payment history")}</h2>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {t(
                      "查看历史美元支付记录，随时获取 Stripe 官方收据或下载凭证。",
                      "Review past USD payments and download official receipts."
                    )}
                  </CardDescription>
                </div>
                <Badge
                  variant="outline"
                  className="bg-muted/30 font-mono text-[0.6875rem] font-medium text-muted-foreground"
                >
                  USD · Stripe
                </Badge>
              </CardHeader>
              <CardContent className="p-0">
                {orders.length > 0 ? (
                  <Table className="min-w-[640px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="px-6">
                          {t("项目与订单号", "Order & package")}
                        </TableHead>
                        <TableHead>{t("支付方式", "Method")}</TableHead>
                        <TableHead>{t("付款状态", "Status")}</TableHead>
                        <TableHead className="text-right">
                          {t("金额 (USD)", "Amount (USD)")}
                        </TableHead>
                        <TableHead className="px-6 text-right">
                          {t("收据", "Receipt")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orders.map((value) => {
                        const matchedPlan = data.plans.find(
                          (item) => item.id === value.plan
                        )
                        const planLabel = matchedPlan
                          ? zh
                            ? matchedPlan.zh
                            : matchedPlan.en
                          : t("定制报价", "Custom quote")
                        return (
                          <TableRow key={value.id}>
                            <TableCell className="px-6 py-3.5">
                              <div className="flex min-w-0 flex-col gap-0.5">
                                <span className="truncate text-sm font-medium text-foreground">
                                  {zh ? value.zh : value.en}
                                </span>
                                <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                                  <OrderIdLabel id={value.id} />
                                  <span>·</span>
                                  <span className="truncate">{planLabel}</span>
                                </span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="secondary"
                                className="gap-1.5 font-normal"
                              >
                                {value.method === "apple" ? (
                                  <Smartphone
                                    className="size-3"
                                    aria-hidden="true"
                                  />
                                ) : value.method === "ach" ? (
                                  <Landmark
                                    className="size-3"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <CreditCard
                                    className="size-3"
                                    aria-hidden="true"
                                  />
                                )}
                                {value.method === "apple"
                                  ? "Apple Pay"
                                  : value.method === "ach"
                                    ? "ACH"
                                    : t("信用卡", "Card")}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className="border-emerald-200 bg-emerald-50/75 text-xs font-medium text-emerald-700"
                              >
                                <span
                                  className="mr-1.5 inline-block size-1.5 rounded-full bg-emerald-500"
                                  aria-hidden="true"
                                />
                                {t("已支付", "Paid")}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right text-sm font-semibold text-foreground tabular-nums">
                              {formatDollars(value.total)}
                            </TableCell>
                            <TableCell className="px-6 text-right">
                              {value.receiptUrl ? (
                                <Button asChild variant="outline" size="xs">
                                  <a
                                    href={value.receiptUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <ExternalLink
                                      data-icon="inline-start"
                                      aria-hidden="true"
                                    />
                                    {t("官方收据", "Stripe receipt")}
                                  </a>
                                </Button>
                              ) : (
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  className="text-muted-foreground hover:text-foreground"
                                  onClick={() => {
                                    downloadFile(
                                      new Blob(
                                        [
                                          `NextGen Avatar Receipt\nOrder: #${value.id}\nProject: ${zh ? value.zh : value.en}\nPackage: ${planLabel}\nStatus: Paid\nAmount Paid (USD): ${formatDollars(value.total)}\nSupport: support@nextgenavatar.com`,
                                        ],
                                        { type: "text/plain" }
                                      ),
                                      `${value.id}-receipt.txt`
                                    )
                                    toast.success(
                                      t("收据已下载", "Receipt downloaded")
                                    )
                                  }}
                                >
                                  <Download
                                    data-icon="inline-start"
                                    aria-hidden="true"
                                  />
                                  {t("下载收据", "Download")}
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                ) : (
                  <Empty className="py-14">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Receipt aria-hidden="true" />
                      </EmptyMedia>
                      <EmptyTitle>
                        {t("暂无付款记录", "No billing records yet")}
                      </EmptyTitle>
                      <EmptyDescription>
                        {t(
                          "完成首次套餐下单后，所有交易记录与官方收据将自动同步至此。",
                          "Your invoices and official Stripe receipts will appear here after your first order."
                        )}
                      </EmptyDescription>
                    </EmptyHeader>
                    <ActionLink primary size="sm" to={href("checkout")}>
                      <Plus data-icon="inline-start" aria-hidden="true" />
                      {t("前往选择套餐", "Browse packages")}
                    </ActionLink>
                  </Empty>
                )}
              </CardContent>
              <CardFooter className="border-t bg-muted/20 px-6 py-3">
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <ShieldCheck
                    className="size-3.5 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>
                    {t(
                      "所有交易均由 Stripe 加密处理；如需企业对公抬头发票，请联系 ",
                      "Payments are securely processed by Stripe. Need a custom company invoice? Contact "
                    )}
                    <a
                      href="mailto:support@nextgenavatar.com"
                      className="font-medium text-foreground underline decoration-border underline-offset-2 hover:text-primary"
                    >
                      support@nextgenavatar.com
                    </a>
                    {t("。", ".")}
                  </span>
                </p>
              </CardFooter>
            </Card>
          </div>
        )}

        {tab === "profile" && (
          <ProfileSettingsView
            key={`${data.account.email}:${data.account.name}:${data.account.company}`}
            account={data.account}
            isGoogleLinked={Boolean(authUser && !authUser.isDemo)}
            onSave={saveAccountProfile}
          />
        )}
      </div>
    </main>
  )
}
