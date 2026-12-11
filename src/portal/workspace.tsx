import { Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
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
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Film,
  Landmark,
  MessageSquare,
  Pencil,
  Plus,
  Receipt,
  ShieldCheck,
  Smartphone,
  Upload,
  UserRound,
} from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  Card,
  CardContent,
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
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { appRuntimeEnv } from "@/lib/app-env"
import { StripeBillingManager } from "./stripe-billing-manager"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  clientImage,
  formatDollars,
  useDemo,
  usePortal,
} from "./demo"
import { downloadFile } from "./files"
import {
  ActionLink,
  DataPagination,
  OrderIdLabel,
} from "./layout"
import {
  getCancelledSubscription,
  recordSubscriptionCancellation,
  type SubscriptionCancellationRecord,
} from "./legal/legal-acceptance-store"
import { LegalFooter } from "./legal/legal-components"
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
  V6AvatarPreview,
  V6BrandProfileSection,
} from "./v6-profile-assets"
import { V6ProjectStatusBadge } from "./v6-project-detail"
import { useV6Studio } from "./v6-store"
import { prefetchAcademyMaterials } from "./v6-academy"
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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      prefetchAcademyMaterials()
    }, 300)
    return () => window.clearTimeout(timer)
  }, [])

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
                              {item.eventType === "candidates_published"
                                ? t("数字人定妆照已就绪", "Your look photos are ready")
                                : zh ? item.titleZh : item.titleEn}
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
                          {(item.eventType === "candidates_published" || (zh ? item.bodyZh : item.bodyEn)) && (
                            <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                              {item.eventType === "candidates_published"
                                ? t("请挑选 1 张定妆照确认，视频将基于所选照片制作。", "Choose 1 look photo to confirm; your video will be based on that photo.")
                                : zh ? item.bodyZh : item.bodyEn}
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
        <Suspense
          fallback={
            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-3.5 py-4 sm:px-8 sm:py-6">
              <Skeleton className="h-24 w-full rounded-xl" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Skeleton className="h-40 w-full rounded-xl" />
                <Skeleton className="h-40 w-full rounded-xl" />
                <Skeleton className="h-40 w-full rounded-xl" />
              </div>
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </motion.div>
      <LegalFooter className="mt-auto" />
    </WorkbenchLayout>
  )
}

function AccountSettingsSection({
  account,
  avatarUrl,
  onSave,
}: {
  account: { name: string; email: string; company: string }
  avatarUrl?: string
  onSave: (profile: { name: string; email: string; company: string }) => Promise<boolean>
}) {
  const { t } = usePortal()
  const [name, setName] = useState(account.name)
  const [email, setEmail] = useState(account.email)
  const [company, setCompany] = useState(account.company)
  const [editing, setEditing] = useState(false)
  const editTrigger = useRef<HTMLButtonElement>(null)
  const [saving, setSaving] = useState(false)

  const isDirty =
    name.trim() !== account.name.trim() ||
    email.trim() !== account.email.trim() ||
    company.trim() !== account.company.trim()

  function changeEditing(open: boolean) {
    if (open) {
      setName(account.name)
      setEmail(account.email)
      setCompany(account.company)
    }
    setEditing(open)
  }

  function closeEditor() {
    setEditing(false)
    requestAnimationFrame(() => editTrigger.current?.focus({ preventScroll: true }))
  }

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
        closeEditor()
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

  return (
    <Collapsible open={editing} onOpenChange={changeEditing} asChild>
      <Card
        className="@container/account gap-0 p-0"
        role="region"
        aria-labelledby="profile-account-title"
      >
        <Item className="rounded-none px-4 py-3 sm:px-5 sm:py-4" size="sm">
          <ItemMedia>
            <Avatar className="size-12">
              <AvatarImage src={avatarUrl} alt="" referrerPolicy="no-referrer" />
              <AvatarFallback className="bg-accent text-base text-accent-foreground">
                {(account.name || account.email || "U").trim().slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          </ItemMedia>
          <ItemContent className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h2 id="profile-account-title" className="text-xs font-medium text-muted-foreground">
                {t("账号资料", "Account details")}
              </h2>
              <ItemTitle className="text-base wrap-anywhere">
                {account.name || t("未设置姓名", "Unnamed account")}
              </ItemTitle>
            </div>
            <ItemDescription className="line-clamp-none wrap-anywhere">
              {[account.email, account.company].filter(Boolean).join(" · ")}
            </ItemDescription>
          </ItemContent>
          {!editing && (
            <ItemActions>
              <CollapsibleTrigger asChild>
                <Button
                  ref={editTrigger}
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("编辑账号资料", "Edit account details")}
                >
                  <Pencil aria-hidden="true" />
                </Button>
              </CollapsibleTrigger>
            </ItemActions>
          )}
        </Item>
        <CollapsibleContent>
          <form className="border-t" onSubmit={(event) => void saveProfile(event)}>
            <CardContent className="pt-4">
              <FieldGroup className="grid gap-4 @[36rem]/account:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="profile-name">{t("姓名", "Full name")}</FieldLabel>
                  <Input
                    id="profile-name"
                    autoComplete="name"
                    autoFocus
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="profile-email">{t("联系邮箱", "Contact email")}</FieldLabel>
                  <Input
                    id="profile-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="profile-company">{t("公司 / 品牌", "Company / brand")}</FieldLabel>
                  <Input
                    id="profile-company"
                    autoComplete="organization"
                    value={company}
                    onChange={(event) => setCompany(event.target.value)}
                  />
                </Field>
              </FieldGroup>
            </CardContent>
            <CardFooter className="mt-4 flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={closeEditor} disabled={saving}>
                {t("取消", "Cancel")}
              </Button>
              <Button type="submit" size="sm" disabled={!isDirty || saving}>
                {saving && <Spinner data-icon="inline-start" />}
                {t("保存更改", "Save changes")}
              </Button>
            </CardFooter>
          </form>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  )
}

export function WorkspacePage() {
  const { t, href, zh, locale } = usePortal()
  const { data, authUser, isLiveSupabase, saveAccountProfile } = useDemo()
  const [query] = useSearchParams()
  const [billingPage, setBillingPage] = useState(1)
  const [billingPageSize, setBillingPageSize] = useState(10)
  const accountKey = data.account.email || authUser?.id || "demo-client"
  const [cancelledSub, setCancelledSub] = useState<
    SubscriptionCancellationRecord | undefined
  >(() => getCancelledSubscription(accountKey))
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
  const billingTotalPages = Math.max(1, Math.ceil(orders.length / billingPageSize))
  const safeBillingPage = Math.min(Math.max(1, billingPage), billingTotalPages)
  const pagedOrders = orders.slice(
    (safeBillingPage - 1) * billingPageSize,
    safeBillingPage * billingPageSize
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
                <CardTitle className="text-base font-semibold">
                  <h2>{t("付款与收据", "Payment history")}</h2>
                </CardTitle>
                <Badge
                  variant="outline"
                  className="bg-muted/30 font-mono text-[0.6875rem] font-medium text-muted-foreground"
                >
                  USD · Stripe
                </Badge>
              </CardHeader>
              <CardContent className="p-0">
                {orders.length > 0 ? (
                  <>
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
                      {pagedOrders.map((value) => {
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
                  <DataPagination
                    page={safeBillingPage}
                    pageSize={billingPageSize}
                    total={orders.length}
                    onPageChange={setBillingPage}
                    onPageSizeChange={(nextSize) => {
                      setBillingPageSize(nextSize)
                      setBillingPage(1)
                    }}
                  />
                  </>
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
                          "下单后将在此自动同步付款记录与官方收据。",
                          "Invoices and Stripe receipts appear here after purchase."
                        )}
                      </EmptyDescription>
                    </EmptyHeader>
                    <ActionLink primary size="sm" to={href("checkout")}>
                      <Plus data-icon="inline-start" aria-hidden="true" />
                      {t("购买额度", "Buy credits")}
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
                      "由 Stripe 加密处理 · 企业对公发票请联系 ",
                      "Processed by Stripe · Need a company invoice? Contact "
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

            {/* Stripe subscriptions must be cancelled with Stripe, not a local flag. */}
            {appRuntimeEnv.subscriptionsEnabled ? <StripeBillingManager /> : <Card size="sm" className="shadow-xs">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
                {cancelledSub ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CheckCircle2
                      className="size-4 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>
                      {t(
                        "已取消订阅，当前周期内仍可正常使用。",
                        "Subscription cancelled. Active through the end of your paid term."
                      )}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-sm font-medium text-foreground">
                        {orders[0]
                          ? zh
                            ? orders[0].zh
                            : orders[0].en
                          : t("订阅管理", "Subscription")}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t(
                          "取消后不再自动续订，当前周期内仍可使用。",
                          "Stops future renewals; stays active through your paid term."
                        )}
                      </span>
                    </div>

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button type="button" size="sm" variant="outline">
                          {t("取消订阅", "Cancel subscription")}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>
                            {t("确认取消订阅？", "Cancel subscription?")}
                          </AlertDialogTitle>
                          <AlertDialogDescription className="text-xs leading-relaxed">
                            {t(
                              "取消后下个周期不再自动扣款，当前已付费周期结束前仍可使用；到期后未使用额度作废不退。",
                              "Stops future renewals. Remains active until your paid term ends; unused credits then forfeit without refund."
                            )}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>
                            {t("保留", "Keep")}
                          </AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => {
                              const latestOrder = orders[0]
                              const rec = recordSubscriptionCancellation({
                                accountKey,
                                accountId: authUser?.id || "demo-client",
                                accountEmail:
                                  data.account.email || authUser?.email || "",
                                planId: latestOrder?.plan || "active-plan",
                                planName: latestOrder
                                  ? latestOrder.en
                                  : "Active Plan",
                                locale,
                              })
                              setCancelledSub(rec)
                              toast.success(
                                t(
                                  "已取消订阅，当前周期内仍可正常使用。",
                                  "Subscription cancelled."
                                )
                              )
                            }}
                          >
                            {t("确认取消", "Confirm")}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </>
                )}
              </CardContent>
            </Card>}
          </div>
        )}

        {tab === "profile" && (
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
            <AccountSettingsSection
              account={data.account}
              avatarUrl={
                data.account.avatarUrl ||
                (authUser?.isDemo || !isLiveSupabase ? clientImage : undefined)
              }
              onSave={saveAccountProfile}
            />
            <V6AvatarPreview />
            <V6BrandProfileSection />
            <p className="text-xs text-muted-foreground">
              <a href={`mailto:${appRuntimeEnv.supportEmail}`} className="underline underline-offset-4">
                {t("联系支持", "Contact support")}
              </a>
              {t(
                "，申请查阅、更正或删除素材，也可以申请撤回授权。",
                " to request access, correction, or deletion of your materials, or to withdraw consent."
              )}
            </p>
          </div>
        )}
      </div>
    </main>
  )
}
