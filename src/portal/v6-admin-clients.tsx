import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import { LayoutGroup, motion, useReducedMotion } from "motion/react"
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  CreditCard,
  FileAudio,
  Film,
  Layers,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  Video,
} from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
  formatDollars,
  useDemo,
  usePortal,
  useTeamAuth,
} from "./demo"
import { resolveFileSource } from "./files"
import { DataPagination, FadeTransition, OrderIdLabel } from "./layout"
import { summarizeEntitlementBuckets } from "./v6-entitlements"
import { V6ProjectStatusBadge } from "./v6-project-detail"
import { useV6Studio } from "./v6-store"
import {
  v6SpringTransition,
  type ConsentRecord,
  type EntitlementType,
} from "./v6-types"

function isDirectUrl(value: string | undefined | null): boolean {
  return Boolean(
    value &&
      (value.startsWith("data:") ||
        value.startsWith("http://") ||
        value.startsWith("https://") ||
        value.startsWith("blob:") ||
        value.startsWith("/"))
  )
}

function formatDateTime(iso: string | null | undefined, zh: boolean): string {
  if (!iso) return "—"
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return iso
  const d = new Date(ts)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  const hh = String(d.getHours()).padStart(2, "0")
  const mi = String(d.getMinutes()).padStart(2, "0")
  return zh ? `${yyyy}/${mm}/${dd} ${hh}:${mi}` : `${yyyy}-${mm}-${dd} ${hh}:${mi}`
}

function ResolvedPortrait({
  fileId,
  alt,
  className,
}: {
  fileId: string
  alt: string
  className?: string
}) {
  const [resolved, setResolved] = useState<{ fileId: string; url: string } | null>(
    null
  )

  useEffect(() => {
    if (!fileId || isDirectUrl(fileId)) return
    let active = true
    let revoke: (() => void) | undefined
    void resolveFileSource(fileId).then((res) => {
      if (!active) {
        res?.revoke?.()
        return
      }
      if (res?.url) {
        revoke = res.revoke
        setResolved({ fileId, url: res.url })
      }
    })
    return () => {
      active = false
      revoke?.()
    }
  }, [fileId])

  const src = isDirectUrl(fileId)
    ? fileId
    : resolved?.fileId === fileId
      ? resolved.url
      : null

  if (!src) {
    return <div className={cn("animate-pulse bg-muted", className)} />
  }
  return <img src={src} alt={alt} className={className} />
}

const CONSENT_LABELS: Record<
  ConsentRecord["consentType"],
  { zh: string; en: string }
> = {
  likeness_voice_processing: {
    zh: "肖像与声音素材处理授权",
    en: "Likeness & voice processing",
  },
  digital_avatar_creation: {
    zh: "数字人形象创建授权",
    en: "Digital avatar creation",
  },
  service_terms: {
    zh: "服务条款与合规承诺",
    en: "Service terms & compliance",
  },
  future_reuse: {
    zh: "后续视频自动复用数字人",
    en: "Future avatar reuse",
  },
  public_showcase: {
    zh: "官方案例展示授权（可选）",
    en: "Public showcase permission",
  },
}

const ENTITLEMENT_LABELS: Record<
  EntitlementType,
  { zh: string; en: string }
> = {
  presenter: { zh: "AI 标准版口播", en: "AI Presenter" },
  cinematic: { zh: "AI 电影版口播", en: "AI Cinematic" },
  trial: { zh: "尝鲜体验视频", en: "Trial Video" },
  script_professional: { zh: "专业口播脚本", en: "Pro Scriptwriting" },
  script_creative: { zh: "深度原创脚本", en: "Creative Scriptwriting" },
}

type UnifiedClientRecord = {
  id: string
  name: string
  email: string
  company: string
  avatarUrl?: string
  industry?: string
}

export function V6AdminClientsDirectory() {
  const { t, href, zh } = usePortal()
  const { data } = useDemo()
  const { can } = useTeamAuth()
  const {
    buckets,
    ledger,
    avatars,
    brandProfiles,
    projects,
    consents,
    adminGrantOrAdjustEntitlement,
  } = useV6Studio()
  const prefersReducedMotion = useReducedMotion()

  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)
  const pageSize = 8
  const [selectedClientId, setSelectedClientId] = useState<string>("")
  const [lightbox, setLightbox] = useState<{
    fileId: string
    label: string
  } | null>(null)

  // Inline manual credit adjustment form state
  const [adjustType, setAdjustType] = useState<EntitlementType>("presenter")
  const [adjustDelta, setAdjustDelta] = useState("1")
  const [adjustNote, setAdjustNote] = useState("")
  const [adjusting, setAdjusting] = useState(false)

  const clients = useMemo<UnifiedClientRecord[]>(() => {
    const byId = new Map<string, UnifiedClientRecord>()

    for (const c of data.clients) {
      byId.set(c.id, {
        id: c.id,
        name: c.name || c.email || "Client",
        email: c.email || "",
        company: c.company || "",
        avatarUrl: c.avatarUrl,
      })
    }

    for (const proj of projects) {
      const existing = byId.get(proj.clientId)
      const fullName =
        proj.aboutSnapshot.fullName || proj.clientName || existing?.name || "Client"
      const company = proj.aboutSnapshot.company || existing?.company || ""
      byId.set(proj.clientId, {
        id: proj.clientId,
        name: existing?.name || fullName,
        email: existing?.email || "",
        company,
        avatarUrl: existing?.avatarUrl,
        industry: proj.aboutSnapshot.industry || existing?.industry,
      })
    }

    for (const bucket of buckets) {
      if (!byId.has(bucket.userId)) {
        byId.set(bucket.userId, {
          id: bucket.userId,
          name:
            bucket.userId === "demo-client"
              ? data.account.name || "Sarah Lin"
              : bucket.userId.slice(0, 8),
          email:
            bucket.userId === "demo-client" ? data.account.email || "" : "",
          company:
            bucket.userId === "demo-client" ? data.account.company || "" : "",
          avatarUrl:
            bucket.userId === "demo-client" ? data.account.avatarUrl : undefined,
        })
      }
    }

    if (byId.size === 0 && data.account.name) {
      byId.set("demo-client", {
        id: "demo-client",
        name: data.account.name,
        email: data.account.email,
        company: data.account.company,
        avatarUrl: data.account.avatarUrl,
      })
    }

    return Array.from(byId.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    )
  }, [buckets, data.account, data.clients, projects])

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return clients
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q)
    )
  }, [clients, query])

  const activeClient = useMemo(() => {
    return (
      filteredClients.find((c) => c.id === selectedClientId) ??
      filteredClients[0] ??
      clients[0] ??
      null
    )
  }, [clients, filteredClients, selectedClientId])

  const activeClientData = useMemo(() => {
    if (!activeClient) return null
    const clientBuckets = buckets.filter((b) => b.userId === activeClient.id)
    const summary = summarizeEntitlementBuckets(clientBuckets)
    const clientProjects = projects
      .filter((p) => p.clientId === activeClient.id)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    const clientAvatars = avatars
      .filter((a) => a.userId === activeClient.id)
      .sort((a, b) => b.versionNumber - a.versionNumber)
    const clientBrands = brandProfiles.filter(
      (b) => b.userId === activeClient.id
    )
    const clientConsents = consents
      .filter((c) => c.userId === activeClient.id)
      .sort((a, b) => Date.parse(b.acceptedAt) - Date.parse(a.acceptedAt))
    const clientLedger = ledger
      .filter((l) => l.userId === activeClient.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    const clientOrders = data.orders.filter(
      (o) =>
        o.client === activeClient.name ||
        (activeClient.email && o.client === activeClient.email)
    )
    const totalSpend = clientOrders.reduce((sum, o) => sum + o.total, 0)
    const totalVideoCredits =
      summary.presenter.available +
      summary.cinematic.available +
      summary.trial.available

    return {
      summary,
      clientProjects,
      clientAvatars,
      clientBrands,
      clientConsents,
      clientLedger,
      clientOrders,
      totalSpend,
      totalVideoCredits,
    }
  }, [
    activeClient,
    avatars,
    brandProfiles,
    buckets,
    consents,
    data.orders,
    ledger,
    projects,
  ])

  async function handleManualAdjust() {
    if (!activeClient) return
    const delta = Number.parseInt(adjustDelta, 10)
    if (!Number.isFinite(delta) || delta === 0) {
      toast.error(
        t("请输入非零整数额度变动。", "Please enter a non-zero integer delta.")
      )
      return
    }
    const cleanNote = adjustNote.trim()
    if (!cleanNote) {
      toast.error(
        t("请填写调整原因以便审计追踪。", "Please provide a reason for audit logging.")
      )
      return
    }
    setAdjusting(true)
    try {
      const ok = await adminGrantOrAdjustEntitlement({
        userId: activeClient.id,
        entitlementType: adjustType,
        delta,
        note: cleanNote,
      })
      if (ok) {
        toast.success(t("客户额度已更新并写入流水", "Entitlement updated & logged"))
        setAdjustNote("")
        setAdjustDelta("1")
      } else {
        toast.error(t("额度调整失败，请稍后重试。", "Could not update entitlement."))
      }
    } finally {
      setAdjusting(false)
    }
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-12">
      {/* Left: Client List */}
      <Card className="gap-0 overflow-hidden py-0 shadow-xs lg:col-span-4">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <CardTitle className="shrink-0 text-sm font-semibold">
            {t(
              `客户档案 (${filteredClients.length})`,
              `Clients (${filteredClients.length})`
            )}
          </CardTitle>
          <InputGroup className="h-8 w-full bg-muted/40 sm:max-w-44">
            <InputGroupAddon>
              <Search aria-hidden="true" className="size-3.5" />
            </InputGroupAddon>
            <InputGroupInput
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
              placeholder={t("筛选姓名、公司或邮箱…", "Filter clients…")}
              aria-label={t("筛选客户", "Filter clients")}
              className="text-xs"
            />
          </InputGroup>
        </CardHeader>

        <CardContent className="p-0">
          <LayoutGroup id="v6-admin-client-directory">
            <div className="divide-y">
              {filteredClients
                .slice((page - 1) * pageSize, page * pageSize)
                .map((client) => {
                  const summary = summarizeEntitlementBuckets(
                    buckets.filter((b) => b.userId === client.id)
                  )
                  const creditsLeft =
                    summary.presenter.available +
                    summary.cinematic.available +
                    summary.trial.available
                  const projectCount = projects.filter(
                    (p) => p.clientId === client.id
                  ).length
                  const hasReadyAvatar = avatars.some(
                    (a) => a.userId === client.id && a.status === "ready"
                  )
                  const isSelected = activeClient?.id === client.id

                  return (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => setSelectedClientId(client.id)}
                      className={cn(
                        "relative flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-200",
                        !isSelected && "hover:bg-muted/50"
                      )}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="v6-admin-client-row-active"
                          aria-hidden="true"
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : v6SpringTransition
                          }
                          className="pointer-events-none absolute inset-0 z-0 bg-accent/60"
                        >
                          <span className="absolute inset-y-0 left-0 w-0.5 bg-primary" />
                        </motion.span>
                      )}
                      <div className="relative z-10 flex min-w-0 items-center gap-3">
                        <Avatar className="size-9 shrink-0">
                          <AvatarImage
                            src={client.avatarUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                          />
                          <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                            {client.name.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium text-foreground">
                              {client.name}
                            </span>
                            {hasReadyAvatar && (
                              <UserCheck
                                className="size-3.5 shrink-0 text-emerald-600"
                                aria-label={t("已建档数字人", "Avatar ready")}
                              />
                            )}
                          </div>
                          <span className="truncate text-xs text-muted-foreground">
                            {client.company || client.email || "—"}
                          </span>
                        </div>
                      </div>
                      <div className="relative z-10 flex shrink-0 flex-col items-end gap-0.5">
                        <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                          {t(`余 ${creditsLeft} 条`, `${creditsLeft} left`)}
                        </span>
                        <span className="text-[0.6875rem] text-muted-foreground tabular-nums">
                          {t(`${projectCount} 项目`, `${projectCount} proj`)}
                        </span>
                      </div>
                    </button>
                  )
                })}
              {filteredClients.length === 0 && (
                <p className="p-6 text-center text-xs text-muted-foreground">
                  {t("未找到匹配客户", "No matching clients")}
                </p>
              )}
            </div>
          </LayoutGroup>
          <DataPagination
            compact
            page={page}
            pageSize={pageSize}
            total={filteredClients.length}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      {/* Right: Client V6 Detail Card */}
      <Card className="shadow-xs lg:col-span-8">
        {activeClient && activeClientData ? (
          <FadeTransition key={activeClient.id}>
            <CardContent className="flex flex-col gap-5 p-4 sm:p-6">
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <Avatar className="size-11 shrink-0">
                    <AvatarImage
                      src={activeClient.avatarUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                    />
                    <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
                      {activeClient.name.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-foreground">
                        {activeClient.name}
                      </h2>
                      {activeClient.company && (
                        <Badge variant="secondary" className="text-xs font-normal">
                          <Building2 className="size-3" aria-hidden="true" />
                          {activeClient.company}
                        </Badge>
                      )}
                    </div>
                    <p className="break-all text-xs text-muted-foreground">
                      {activeClient.email || "—"}
                    </p>
                  </div>
                </div>

                <div className="text-left tabular-nums sm:text-right">
                  <div className="font-mono text-sm font-semibold text-emerald-700">
                    {t("累计实付", "Total paid")}{" "}
                    {formatDollars(activeClientData.totalSpend)}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {t(
                      `${activeClientData.clientProjects.length} 个视频项目 · 可用视频额度 ${activeClientData.totalVideoCredits} 条`,
                      `${activeClientData.clientProjects.length} video projects · ${activeClientData.totalVideoCredits} video credits available`
                    )}
                  </div>
                </div>
              </div>

              {/* Typed Balance Strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {(
                  [
                    "presenter",
                    "cinematic",
                    "trial",
                    "script_professional",
                    "script_creative",
                  ] as EntitlementType[]
                ).map((typeKey) => {
                  const slot = activeClientData.summary[typeKey]
                  return (
                    <div
                      key={typeKey}
                      className="flex flex-col gap-1 rounded-xl border border-border/80 bg-muted/25 px-3 py-2.5"
                    >
                      <span className="truncate text-[0.6875rem] text-muted-foreground">
                        {zh
                          ? ENTITLEMENT_LABELS[typeKey].zh
                          : ENTITLEMENT_LABELS[typeKey].en}
                      </span>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-lg font-semibold text-foreground tabular-nums">
                          {slot.available}
                        </span>
                        {slot.reserved > 0 && (
                          <span className="font-mono text-[0.6875rem] text-amber-700 tabular-nums">
                            ({t(`预占 ${slot.reserved}`, `${slot.reserved} res`)})
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Detail Tabs */}
              <Tabs defaultValue="projects" className="flex flex-col gap-4">
                <TabsList className="w-fit">
                  <TabsTrigger value="projects">
                    <Video className="size-3.5" aria-hidden="true" />
                    {t(
                      `视频项目与账单 (${activeClientData.clientProjects.length})`,
                      `Projects & Billing (${activeClientData.clientProjects.length})`
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="assets">
                    <UserCheck className="size-3.5" aria-hidden="true" />
                    {t(
                      `数字人与品牌 (${activeClientData.clientAvatars.length})`,
                      `Avatar & Brand (${activeClientData.clientAvatars.length})`
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="compliance">
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    {t(
                      `授权与权益 (${activeClientData.clientConsents.length})`,
                      `Consents & Credits (${activeClientData.clientConsents.length})`
                    )}
                  </TabsTrigger>
                </TabsList>

                {/* Tab 1: V6 Projects & Billing */}
                <TabsContent value="projects" className="flex flex-col gap-5">
                  <section className="flex flex-col gap-2.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("V6 视频制作项目", "V6 Video Projects")}
                    </h3>
                    {activeClientData.clientProjects.length > 0 ? (
                      <ItemGroup>
                        {activeClientData.clientProjects.map((project) => (
                          <Item key={project.id} variant="outline" className="bg-card">
                            <ItemMedia variant="icon">
                              <Film className="size-4" aria-hidden="true" />
                            </ItemMedia>
                            <ItemContent>
                              <ItemTitle className="flex flex-wrap items-center gap-2">
                                <span className="truncate">
                                  {project.title || t("未命名草稿", "Untitled draft")}
                                </span>
                                <V6ProjectStatusBadge status={project.status} zh={zh} />
                              </ItemTitle>
                              <ItemDescription className="font-mono text-xs tabular-nums">
                                {project.id} ·{" "}
                                {project.entitlementType === "trial"
                                  ? t("尝鲜体验", "Trial")
                                  : project.videoStyle === "cinematic"
                                    ? t("电影版", "Cinematic")
                                    : t("标准版", "Presenter")}{" "}
                                · {project.contentSpec.durationSeconds}s ·{" "}
                                {project.contentSpec.aspectRatio} ·{" "}
                                {formatDateTime(project.updatedAt, zh)}
                              </ItemDescription>
                            </ItemContent>
                            {can("production:work") && (
                              <ItemActions>
                                <Button asChild size="xs" variant="outline">
                                  <Link
                                    to={href("admin-workspace", {
                                      project: project.id,
                                    })}
                                  >
                                    {t("进入制作台", "Open Studio")}
                                    <ArrowUpRight
                                      data-icon="inline-end"
                                      aria-hidden="true"
                                    />
                                  </Link>
                                </Button>
                              </ItemActions>
                            )}
                          </Item>
                        ))}
                      </ItemGroup>
                    ) : (
                      <Empty className="border bg-muted/20 py-8">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <Video aria-hidden="true" />
                          </EmptyMedia>
                          <EmptyTitle>
                            {t("该客户暂未创建视频项目", "No video projects yet")}
                          </EmptyTitle>
                        </EmptyHeader>
                      </Empty>
                    )}
                  </section>

                  <section className="flex flex-col gap-2.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("付款账单记录", "Billing Orders")}
                    </h3>
                    {activeClientData.clientOrders.length > 0 ? (
                      <div className="divide-y overflow-hidden rounded-xl border border-border">
                        {activeClientData.clientOrders.map((order) => (
                          <div
                            key={order.id}
                            className="flex flex-wrap items-center justify-between gap-3 bg-card px-4 py-3 text-sm"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <OrderIdLabel
                                id={order.id}
                                className="shrink-0 text-xs font-semibold text-foreground"
                              />
                              <span className="truncate text-muted-foreground">
                                {zh ? order.zh : order.en}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                                {t(`${order.count} 条`, `${order.count} videos`)}
                              </span>
                              <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                                {formatDollars(order.total)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed px-4 py-5 text-center text-xs text-muted-foreground">
                        {t("暂无历史付款记录", "No billing records yet")}
                      </p>
                    )}
                  </section>
                </TabsContent>

                {/* Tab 2: Confirmed Digital Avatar & Brand Profile */}
                <TabsContent value="assets" className="flex flex-col gap-5">
                  <section className="flex flex-col gap-3">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("数字人资产与三视角定妆照", "Digital Avatar Profiles")}
                    </h3>
                    {activeClientData.clientAvatars.length > 0 ? (
                      <div className="flex flex-col gap-4">
                        {activeClientData.clientAvatars.map((avatar) => {
                          const views: Array<{
                            key: "front" | "side" | "half"
                            label: string
                            img?: { fileId: string; label?: string }
                          }> = [
                            {
                              key: "front",
                              label: t("正面特写", "Front"),
                              img: avatar.confirmedImages.front,
                            },
                            {
                              key: "side",
                              label: t("侧面视角", "Side Profile"),
                              img: avatar.confirmedImages.side,
                            },
                            {
                              key: "half",
                              label: t("半身出镜", "Half-Body"),
                              img: avatar.confirmedImages.half,
                            },
                          ]
                          return (
                            <div
                              key={avatar.id}
                              className="flex flex-col gap-3 rounded-xl border border-border bg-muted/15 p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-foreground">
                                    {avatar.displayName || activeClient.name}
                                  </span>
                                  <Badge variant="outline" className="font-mono text-[0.6875rem]">
                                    v{avatar.versionNumber}
                                  </Badge>
                                  <Badge
                                    variant={
                                      avatar.status === "ready"
                                        ? "default"
                                        : "secondary"
                                    }
                                    className="text-[0.6875rem]"
                                  >
                                    {avatar.status === "ready"
                                      ? t("已定稿可复用", "Ready & Reusable")
                                      : avatar.status}
                                  </Badge>
                                </div>
                                {avatar.confirmedAt && (
                                  <span className="font-mono text-[0.6875rem] text-muted-foreground tabular-nums">
                                    {t("确认于", "Confirmed")}{" "}
                                    {formatDateTime(avatar.confirmedAt, zh)}
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-3 gap-3">
                                {views.map((view) => (
                                  <button
                                    key={view.key}
                                    type="button"
                                    disabled={!view.img?.fileId}
                                    onClick={() => {
                                      if (view.img?.fileId) {
                                        setLightbox({
                                          fileId: view.img.fileId,
                                          label: `${avatar.displayName || activeClient.name} · ${view.label}`,
                                        })
                                      }
                                    }}
                                    className="group flex flex-col gap-1.5 text-left disabled:cursor-default"
                                  >
                                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg border bg-muted">
                                      {view.img?.fileId ? (
                                        <ResolvedPortrait
                                          fileId={view.img.fileId}
                                          alt={view.label}
                                          className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                                        />
                                      ) : (
                                        <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
                                          {t("待定稿", "Pending")}
                                        </div>
                                      )}
                                    </div>
                                    <span className="text-xs font-medium text-muted-foreground">
                                      {view.label}
                                    </span>
                                  </button>
                                ))}
                              </div>

                              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                {avatar.voiceSample && (
                                  <span className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1">
                                    <FileAudio className="size-3.5" aria-hidden="true" />
                                    {avatar.voiceSample.name}
                                    {avatar.voiceSample.durationSec
                                      ? ` (${avatar.voiceSample.durationSec}s)`
                                      : ""}
                                  </span>
                                )}
                                {avatar.appearancePreferences && (
                                  <span className="truncate">
                                    {t("形象偏好：", "Style notes: ")}
                                    {avatar.appearancePreferences}
                                  </span>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <Empty className="border bg-muted/20 py-8">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <UserCheck aria-hidden="true" />
                          </EmptyMedia>
                          <EmptyTitle>
                            {t("暂未建立数字人档案", "No digital avatar yet")}
                          </EmptyTitle>
                          <EmptyDescription>
                            {t(
                              "客户完成首次三类候选图确认后，定稿数字人将自动沉淀在此。",
                              "Once the client confirms their 3-view candidates, their reusable avatar appears here."
                            )}
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    )}
                  </section>

                  <section className="flex flex-col gap-2.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("默认品牌名片配置", "Default Brand Profile")}
                    </h3>
                    {activeClientData.clientBrands.length > 0 ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {activeClientData.clientBrands.map((brand) => (
                          <div
                            key={brand.id}
                            className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-foreground">
                                {brand.displayName || brand.label}
                              </span>
                              <Badge variant="outline" className="text-[0.6875rem]">
                                {brand.includeEndingCard
                                  ? t("开启结尾卡", "Ending Card ON")
                                  : t("无结尾卡", "Ending Card OFF")}
                              </Badge>
                            </div>
                            <p className="text-muted-foreground">
                              {[brand.titleOrRole, brand.company]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </p>
                            <div className="flex flex-col gap-0.5 text-muted-foreground">
                              {brand.phone && <span>Tel: {brand.phone}</span>}
                              {brand.publicEmail && (
                                <span>Email: {brand.publicEmail}</span>
                              )}
                              {brand.website && <span>Web: {brand.website}</span>}
                            </div>
                            <div className="flex flex-wrap gap-2 pt-1">
                              <Badge variant="secondary" className="text-[0.6875rem]">
                                {t("默认字幕", "Subtitles")}:{" "}
                                {brand.includeSubtitles ? "ON" : "OFF"}
                              </Badge>
                              {brand.includeLogo && brand.logoFileName && (
                                <Badge variant="secondary" className="text-[0.6875rem]">
                                  Logo: {brand.logoFileName}
                                </Badge>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed px-4 py-5 text-center text-xs text-muted-foreground">
                        {t("客户暂未保存默认品牌名片", "No saved brand profile yet")}
                      </p>
                    )}
                  </section>
                </TabsContent>

                {/* Tab 3: Electronic Consents & Entitlement Ledger + Manual Adjust */}
                <TabsContent value="compliance" className="flex flex-col gap-5">
                  {can("team:manage") && (
                    <section className="flex flex-col gap-3 rounded-xl border border-border bg-muted/20 p-4">
                      <div className="flex items-center gap-2">
                        <CreditCard
                          className="size-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <h3 className="text-sm font-semibold text-foreground">
                          {t("手动调整该客户额度（写审计流水）", "Manual Credit Adjustment (Audited)")}
                        </h3>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-12">
                        <Field className="sm:col-span-4">
                          <FieldLabel className="text-xs">
                            {t("权益类型", "Entitlement type")}
                          </FieldLabel>
                          <Select
                            value={adjustType}
                            onValueChange={(v) =>
                              setAdjustType(v as EntitlementType)
                            }
                          >
                            <SelectTrigger className="h-9 bg-card text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                {(
                                  Object.keys(
                                    ENTITLEMENT_LABELS
                                  ) as EntitlementType[]
                                ).map((key) => (
                                  <SelectItem key={key} value={key}>
                                    {zh
                                      ? ENTITLEMENT_LABELS[key].zh
                                      : ENTITLEMENT_LABELS[key].en}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </Field>
                        <Field className="sm:col-span-2">
                          <FieldLabel className="text-xs">
                            {t("增减条数", "Delta")}
                          </FieldLabel>
                          <InputGroup className="h-9 bg-card">
                            <InputGroupInput
                              type="number"
                              value={adjustDelta}
                              onChange={(e) => setAdjustDelta(e.target.value)}
                              className="font-mono text-xs tabular-nums"
                            />
                          </InputGroup>
                        </Field>
                        <Field className="sm:col-span-6">
                          <FieldLabel className="text-xs">
                            {t("审计备注", "Audit reason")}
                          </FieldLabel>
                          <div className="flex gap-2">
                            <InputGroup className="h-9 flex-1 bg-card">
                              <InputGroupInput
                                value={adjustNote}
                                onChange={(e) => setAdjustNote(e.target.value)}
                                placeholder={t(
                                  "例如：线下转单补偿 1 条",
                                  "e.g. Offline invoice grant"
                                )}
                                className="text-xs"
                              />
                            </InputGroup>
                            <Button
                              type="button"
                              size="sm"
                              disabled={adjusting}
                              onClick={() => void handleManualAdjust()}
                            >
                              <Plus data-icon="inline-start" aria-hidden="true" />
                              {t("提交", "Apply")}
                            </Button>
                          </div>
                        </Field>
                      </div>
                    </section>
                  )}

                  <section className="flex flex-col gap-2.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("电子授权与合规签署记录", "Electronic Consent Records")}
                    </h3>
                    {activeClientData.clientConsents.length > 0 ? (
                      <div className="overflow-x-auto rounded-xl border border-border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>{t("授权项", "Consent")}</TableHead>
                              <TableHead>{t("签署人", "Signer")}</TableHead>
                              <TableHead>{t("条款版本", "Version")}</TableHead>
                              <TableHead>{t("签署时间", "Timestamp")}</TableHead>
                              <TableHead className="text-right">
                                {t("状态", "Status")}
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {activeClientData.clientConsents.map((record) => {
                              const label = CONSENT_LABELS[record.consentType]
                              return (
                                <TableRow key={record.id}>
                                  <TableCell className="text-xs font-medium">
                                    {label
                                      ? zh
                                        ? label.zh
                                        : label.en
                                      : record.consentType}
                                  </TableCell>
                                  <TableCell className="text-xs text-muted-foreground">
                                    {record.signerName || activeClient.name}
                                  </TableCell>
                                  <TableCell className="font-mono text-xs text-muted-foreground">
                                    {record.termsVersion}
                                  </TableCell>
                                  <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                                    {formatDateTime(record.acceptedAt, zh)}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    <Badge
                                      variant={
                                        record.accepted && !record.revokedAt
                                          ? "outline"
                                          : "secondary"
                                      }
                                      className={cn(
                                        "text-[0.6875rem]",
                                        record.accepted &&
                                          !record.revokedAt &&
                                          "border-emerald-200 bg-emerald-50 text-emerald-700"
                                      )}
                                    >
                                      <CheckCircle2
                                        className="size-3"
                                        aria-hidden="true"
                                      />
                                      {record.revokedAt
                                        ? t("已撤回", "Revoked")
                                        : record.accepted
                                          ? t("已授权", "Accepted")
                                          : t("未勾选", "Declined")}
                                    </Badge>
                                  </TableCell>
                                </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed px-4 py-5 text-center text-xs text-muted-foreground">
                        {t("暂无电子授权签署记录", "No consent records yet")}
                      </p>
                    )}
                  </section>

                  <section className="flex flex-col gap-2.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("近期权益变动流水", "Recent Entitlement Ledger")}
                    </h3>
                    {activeClientData.clientLedger.length > 0 ? (
                      <div className="overflow-x-auto rounded-xl border border-border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>{t("时间", "Time")}</TableHead>
                              <TableHead>{t("权益类型", "Type")}</TableHead>
                              <TableHead>{t("事件", "Event")}</TableHead>
                              <TableHead>{t("说明", "Note")}</TableHead>
                              <TableHead className="text-right">
                                {t("变动", "Delta")}
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {activeClientData.clientLedger.slice(0, 12).map((entry) => (
                              <TableRow key={entry.id}>
                                <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                                  {formatDateTime(entry.createdAt, zh)}
                                </TableCell>
                                <TableCell className="text-xs">
                                  {zh
                                    ? ENTITLEMENT_LABELS[entry.entitlementType].zh
                                    : ENTITLEMENT_LABELS[entry.entitlementType].en}
                                </TableCell>
                                <TableCell className="font-mono text-xs text-muted-foreground">
                                  {entry.eventType}
                                </TableCell>
                                <TableCell className="max-w-[220px] truncate text-xs text-muted-foreground">
                                  {entry.note || "—"}
                                </TableCell>
                                <TableCell
                                  className={cn(
                                    "text-right font-mono text-xs font-semibold tabular-nums",
                                    entry.delta > 0
                                      ? "text-emerald-700"
                                      : entry.delta < 0
                                        ? "text-amber-700"
                                        : "text-muted-foreground"
                                  )}
                                >
                                  {entry.delta > 0
                                    ? `+${entry.delta}`
                                    : String(entry.delta)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed px-4 py-5 text-center text-xs text-muted-foreground">
                        {t("暂无权益流水", "No ledger entries yet")}
                      </p>
                    )}
                  </section>
                </TabsContent>
              </Tabs>
            </CardContent>
          </FadeTransition>
        ) : (
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Layers aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{t("请选择左侧客户", "Select a client")}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
      </Card>

      {/* Lightbox for confirmed avatar photos */}
      <Dialog open={Boolean(lightbox)} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {lightbox?.label}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {t("数字人确认定妆照高清预览", "Confirmed avatar portrait preview")}
            </DialogDescription>
          </DialogHeader>
          {lightbox && (
            <div className="overflow-hidden rounded-xl border bg-muted">
              <ResolvedPortrait
                fileId={lightbox.fileId}
                alt={lightbox.label}
                className="max-h-[70dvh] w-full object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
