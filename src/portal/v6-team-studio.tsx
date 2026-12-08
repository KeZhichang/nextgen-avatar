import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router"
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react"
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clapperboard,
  Clock,
  Download,
  FileAudio,
  FileText,
  Film,
  ImagePlus,
  Inbox,
  Layers,
  PenLine,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  Video,
} from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"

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
import {
  Collapsible,
  CollapsibleContent,
} from "@/components/ui/collapsible"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadTrigger,
} from "@/components/ui/file-upload"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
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
  MediaPlayer,
  MediaPlayerAudio,
  MediaPlayerControls,
  MediaPlayerFullscreen,
  MediaPlayerLoading,
  MediaPlayerPlay,
  MediaPlayerSeek,
  MediaPlayerTime,
  MediaPlayerVideo,
  MediaPlayerVolume,
} from "@/components/ui/media-player"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
  demoExperienceEnabled,
  sampleVideo,
  useDemo,
  usePortal,
  useTeamAuth,
} from "./demo"
import {
  downloadOrderFile,
  resolveFileSource,
  uploadProjectFiles,
} from "./files"
import { ActionLink, SmoothHeight } from "./layout"
import {
  AppMorphIcon,
  statusMorphSpring,
  v6PhotoSlotMorphIcons,
} from "./morph-icons"
import { V6ProjectStatusBadge } from "./v6-project-detail"
import { useV6Studio } from "./v6-store"
import {
  formatSpokenLanguageLabel,
  getCreativeBriefLabels,
  LEDGER_EVENT_LABELS,
  v6SpringTransition,
  type AvatarCandidateImage,
  type AvatarCandidateSet,
  type CandidateCategory,
  type EntitlementType,
  type ProjectNote,
  type UploadedMediaRef,
  type VideoProject,
  type VideoProjectStatus,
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

function formatDateTime(iso: string, zh: boolean): string {
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ""
  const d = new Date(ts)
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  const hh = String(d.getHours()).padStart(2, "0")
  const mi = String(d.getMinutes()).padStart(2, "0")
  return zh ? `${mm}月${dd}日 ${hh}:${mi}` : `${mm}/${dd} ${hh}:${mi}`
}

function ResolvedThumb({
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

function ResolvedVoicePlayer({ voice }: { voice: UploadedMediaRef }) {
  const { t } = usePortal()
  const [resolved, setResolved] = useState<{ fileId: string; url: string } | null>(
    null
  )

  useEffect(() => {
    if (!voice.fileId || isDirectUrl(voice.fileId)) return
    let active = true
    let revoke: (() => void) | undefined
    void resolveFileSource(voice.fileId).then((res) => {
      if (!active) {
        res?.revoke?.()
        return
      }
      if (res?.url) {
        revoke = res.revoke
        setResolved({ fileId: voice.fileId, url: res.url })
      }
    })
    return () => {
      active = false
      revoke?.()
    }
  }, [voice.fileId])

  const src = isDirectUrl(voice.fileId)
    ? voice.fileId
    : resolved?.fileId === voice.fileId
      ? resolved.url
      : null

  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-muted/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <FileAudio className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate text-xs font-medium text-foreground">
            {voice.name}
          </span>
          {voice.durationSec ? (
            <Badge variant="secondary" className="font-mono text-[0.625rem]">
              {voice.durationSec}s
            </Badge>
          ) : null}
        </div>
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={() =>
            void downloadOrderFile(voice.fileId, "", voice.name)
          }
        >
          <Download data-icon="inline-start" aria-hidden="true" />
          {t("下载音频", "Download")}
        </Button>
      </div>
      {src && (
        <MediaPlayer
          key={src}
          label={voice.name}
          fallbackDuration={voice.durationSec}
          autoHide={false}
          className="w-full overflow-hidden rounded-lg bg-brand-navy px-3 py-1.5 text-white"
        >
          <MediaPlayerAudio
            className="sr-only"
            src={src}
            preload="auto"
            playsInline
          />
          <MediaPlayerControls className="static relative inset-auto flex w-full items-center gap-2 p-0">
            <MediaPlayerPlay aria-label={t("播放或暂停", "Play or pause")} />
            <MediaPlayerSeek />
            <MediaPlayerTime
              variant="progress"
              className="shrink-0 font-mono text-xs tabular-nums"
            />
          </MediaPlayerControls>
        </MediaPlayer>
      )}
    </div>
  )
}

const TEAM_CATEGORIES: ReadonlyArray<{
  id: CandidateCategory
  zh: string
  en: string
}> = [
  { id: "front", zh: "正脸特写", en: "Front Close-Up" },
  { id: "side", zh: "侧脸视角", en: "Side Profile" },
  { id: "half", zh: "半身视角", en: "Half-Body" },
]

const TEAM_QUEUE_STATUSES: Record<
  "team" | "client" | "production" | "revision" | "delivered",
  VideoProjectStatus[]
> = {
  team: ["submitted", "preparing_avatar", "revision_in_progress"],
  client: [
    "action_required_info",
    "awaiting_identity",
    "awaiting_script",
    "payment_required",
  ],
  production: ["in_production"],
  revision: ["revision_in_progress"],
  delivered: ["ready_to_download"],
}

const ENTITLEMENT_LABELS: Record<EntitlementType, { zh: string; en: string }> = {
  presenter: { zh: "AI 标准口播", en: "AI Presenter" },
  cinematic: { zh: "AI 电影口播", en: "AI Cinematic" },
  trial: { zh: "新用户尝鲜体验", en: "Trial Video" },
  script_professional: { zh: "专业代写脚本", en: "Professional Script" },
  script_creative: { zh: "深度原创脚本", en: "Creative Script" },
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ""))
    reader.onerror = () => reject(new Error("read_failed"))
    reader.readAsDataURL(file)
  })
}

// ============================================================================
// 1. Admin Projects Queue & Entitlement Ledger (/admin-orders)
// ============================================================================
export function V6AdminProjectsPage() {
  const { t, zh, href } = usePortal()
  const { data } = useDemo()
  const { member, can } = useTeamAuth()
  const {
    projects,
    entitlementSummary,
    ledger,
    studioUpdateProjectStatus,
  } = useV6Studio()

  const canViewAll = can("orders:view_all")
  const canAssign = can("orders:assign")

  const [topView, setTopView] = useState<"tasks" | "ledger">("tasks")
  const [filter, setFilter] = useState<
    "all" | "team" | "client" | "production" | "revision" | "delivered"
  >("all")
  const [search, setSearch] = useState("")

  const assignableMembers = useMemo(
    () =>
      data.teamMembers.filter(
        (m) =>
          m.active &&
          (m.roleId === "producer" || m.roleId === "lead" || m.roleId === "admin")
      ),
    [data.teamMembers]
  )

  const visibleProjects = useMemo(() => {
    const nonDraft = projects.filter((p) => p.status !== "draft")
    const scoped = canViewAll
      ? nonDraft
      : nonDraft.filter(
          (p) =>
            !p.assignedMemberName ||
            p.assignedMemberName === member?.name ||
            p.assignedMemberId === member?.id
        )
    return [...scoped].sort(
      (a, b) =>
        (Date.parse(b.updatedAt || b.createdAt) || 0) -
        (Date.parse(a.updatedAt || a.createdAt) || 0)
    )
  }, [projects, canViewAll, member?.name, member?.id])

  const counts = useMemo(
    () => ({
      all: visibleProjects.length,
      team: visibleProjects.filter((p) =>
        TEAM_QUEUE_STATUSES.team.includes(p.status)
      ).length,
      client: visibleProjects.filter((p) =>
        TEAM_QUEUE_STATUSES.client.includes(p.status)
      ).length,
      production: visibleProjects.filter((p) =>
        TEAM_QUEUE_STATUSES.production.includes(p.status)
      ).length,
      revision: visibleProjects.filter((p) =>
        TEAM_QUEUE_STATUSES.revision.includes(p.status)
      ).length,
      delivered: visibleProjects.filter((p) =>
        TEAM_QUEUE_STATUSES.delivered.includes(p.status)
      ).length,
    }),
    [visibleProjects]
  )

  const filteredProjects = useMemo(() => {
    const kw = search.trim().toLowerCase()
    return visibleProjects.filter((proj) => {
      if (
        filter !== "all" &&
        !TEAM_QUEUE_STATUSES[filter].includes(proj.status)
      ) {
        return false
      }
      if (!kw) return true
      return (
        proj.title.toLowerCase().includes(kw) ||
        (proj.clientName || "").toLowerCase().includes(kw) ||
        (proj.aboutSnapshot.fullName || "").toLowerCase().includes(kw) ||
        (proj.aboutSnapshot.company || "").toLowerCase().includes(kw)
      )
    })
  }, [visibleProjects, filter, search])

  async function handleAssign(proj: VideoProject, memberId: string) {
    const picked = assignableMembers.find((m) => m.id === memberId)
    const ok = await studioUpdateProjectStatus(proj.id, proj.status, {
      assignedMemberId: picked?.id ?? null,
      assignedMemberName: picked?.name ?? "",
    })
    if (ok) {
      toast.success(
        picked
          ? t(`已指派给 ${picked.name}`, `Assigned to ${picked.name}`)
          : t("已取消指派", "Unassigned")
      )
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-3.5 py-4 sm:gap-6 sm:px-8 sm:py-6">
      {/* Top KPI Cards (dashboard-01 SectionCards structure) */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Card className="@container/card">
          <CardHeader>
            <CardDescription>{t("等待团队处理", "Waiting on studio")}</CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold tabular-nums @[220px]/card:text-3xl">
              {counts.team}
            </CardTitle>
          </CardHeader>
          <CardFooter className="text-xs text-muted-foreground">
            {t("含新提交、准备候选图与待修改", "Submitted, preparing, revisions")}
          </CardFooter>
        </Card>

        <Card className="@container/card">
          <CardHeader>
            <CardDescription>{t("等待客户操作", "Waiting on client")}</CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold tabular-nums @[220px]/card:text-3xl">
              {counts.client}
            </CardTitle>
          </CardHeader>
          <CardFooter className="text-xs text-muted-foreground">
            {t("待 18 选 3、待审台词或补资料", "Identity, script, or missing info")}
          </CardFooter>
        </Card>

        <Card className="@container/card">
          <CardHeader>
            <CardDescription>{t("正式制作中", "In production")}</CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold tabular-nums @[220px]/card:text-3xl">
              {counts.production}
            </CardTitle>
          </CardHeader>
          <CardFooter className="text-xs text-muted-foreground">
            {t("已锁定三视角形象与台词定稿", "Identity & script locked")}
          </CardFooter>
        </Card>

        <Card className="@container/card">
          <CardHeader>
            <CardDescription>{t("已交付成片", "Delivered")}</CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold tabular-nums @[220px]/card:text-3xl">
              {counts.delivered}
            </CardTitle>
          </CardHeader>
          <CardFooter className="text-xs text-muted-foreground">
            {t("客户可随时在线观看与下载", "Ready for client download")}
          </CardFooter>
        </Card>
      </div>

      {/* Mode Switcher: Production Tasks vs Entitlement Ledger */}
      {canViewAll && (
        <Tabs
          value={topView}
          onValueChange={(v) => setTopView(v as "tasks" | "ledger")}
        >
          <TabsList className="w-full max-w-full sm:w-fit">
            <TabsTrigger
              value="tasks"
              className="min-w-0 whitespace-normal sm:flex-auto"
            >
              <Clapperboard className="size-3.5" aria-hidden="true" />
              <span className="min-w-0 wrap-anywhere">
                {t("制作任务队列", "Production Tasks")}
              </span>
              <Badge variant="secondary" className="font-mono text-[0.625rem]">
                {counts.all}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="ledger"
              className="min-w-0 whitespace-normal sm:flex-auto"
            >
              <Layers className="size-3.5" aria-hidden="true" />
              <span className="min-w-0 wrap-anywhere">
                {t("额度台账", "Entitlement Ledger")}
              </span>
              <Badge variant="secondary" className="font-mono text-[0.625rem]">
                {ledger.length}
              </Badge>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {topView === "tasks" ? (
        <Card className="gap-0 overflow-hidden py-0 shadow-xs">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b px-4 py-3.5 sm:px-6">
            <Tabs
              value={filter}
              onValueChange={(v) =>
                setFilter(
                  v as
                    | "all"
                    | "team"
                    | "client"
                    | "production"
                    | "revision"
                    | "delivered"
                )
              }
            >
              <TabsList className="flex-wrap">
                <TabsTrigger value="all" className="text-xs">
                  {t("全部", "All")} ({counts.all})
                </TabsTrigger>
                <TabsTrigger value="team" className="text-xs">
                  {t("待团队处理", "Team")} ({counts.team})
                </TabsTrigger>
                <TabsTrigger value="client" className="text-xs">
                  {t("待客户操作", "Client")} ({counts.client})
                </TabsTrigger>
                <TabsTrigger value="production" className="text-xs">
                  {t("正式制作", "Production")} ({counts.production})
                </TabsTrigger>
                <TabsTrigger value="revision" className="text-xs">
                  {t("待修改", "Revision")} ({counts.revision})
                </TabsTrigger>
                <TabsTrigger value="delivered" className="text-xs">
                  {t("已交付", "Delivered")} ({counts.delivered})
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <InputGroup className="h-9 w-full bg-muted/30 sm:w-64">
              <InputGroupAddon>
                <Search aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("搜索项目、客户或公司…", "Search project or client…")}
                aria-label={t("搜索制作任务", "Search tasks")}
              />
            </InputGroup>
          </CardHeader>

          <CardContent className="p-0">
            <SmoothHeight>
              <Table className="min-w-[840px] table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[34%] px-6 min-[1280px]:w-auto">
                      {t("视频项目与规格", "Project & Specs")}
                    </TableHead>
                    <TableHead className="w-[18%]">
                      {t("客户与建档模式", "Client & Avatar")}
                    </TableHead>
                    <TableHead className="w-[18%]">
                      {t("当前状态", "Status")}
                    </TableHead>
                    <TableHead className="w-[16%]">
                      {t("负责人", "Assignee")}
                    </TableHead>
                    <TableHead className="w-[14%] px-6 text-right min-[1280px]:w-36 min-[1280px]:px-3">
                      {t("操作", "Action")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <AnimatePresence initial={false}>
                    {filteredProjects.length > 0 ? (
                      filteredProjects.map((proj) => {
                        const styleLabel = proj.isTrial
                          ? t("尝鲜体验", "Trial")
                          : proj.videoStyle === "cinematic"
                            ? "AI Cinematic"
                            : "AI Presenter"
                        const latestDelivery =
                          proj.deliveries[proj.deliveries.length - 1]
                        return (
                          <motion.tr
                            key={proj.id}
                            data-slot="table-row"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{
                              duration: 0.16,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className="border-b transition-colors hover:bg-muted/45"
                          >
                            <TableCell className="overflow-hidden px-6 py-3.5">
                              <div className="flex min-w-0 flex-col gap-0.5">
                                <span className="truncate text-sm font-medium text-foreground">
                                  {proj.title || t("未命名项目", "Untitled")}
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                  <span>{styleLabel}</span>
                                  <span>·</span>
                                  <span className="font-mono">
                                    {proj.contentSpec.durationSeconds}s
                                  </span>
                                  <span>·</span>
                                  <span className="font-mono">
                                    {proj.contentSpec.aspectRatio}
                                  </span>
                                  {latestDelivery && (
                                    <>
                                      <span>·</span>
                                      <Badge
                                        variant="outline"
                                        className="h-4 px-1 font-mono text-[0.625rem]"
                                      >
                                        {latestDelivery.versionCode}
                                      </Badge>
                                    </>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="overflow-hidden py-3.5">
                              <div className="flex min-w-0 flex-col gap-0.5">
                                <span className="truncate text-sm font-medium text-foreground">
                                  {proj.aboutSnapshot.fullName ||
                                    proj.clientName ||
                                    "Client"}
                                </span>
                                <span className="truncate text-xs text-muted-foreground">
                                  {proj.usesExistingAvatar
                                    ? t("复用已确认形象", "Reusing avatar")
                                    : t("首次三视角建档", "First-time setup")}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="py-3.5">
                              <V6ProjectStatusBadge
                                status={proj.status}
                                zh={zh}
                              />
                            </TableCell>
                            <TableCell className="py-3.5">
                              {canAssign ? (
                                <Select
                                  value={proj.assignedMemberId || "unassigned"}
                                  onValueChange={(val) =>
                                    void handleAssign(
                                      proj,
                                      val === "unassigned" ? "" : val
                                    )
                                  }
                                >
                                  <SelectTrigger className="h-8 w-full text-xs">
                                    <SelectValue
                                      placeholder={t("指派制作师", "Assign…")}
                                    />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectGroup>
                                      <SelectItem value="unassigned">
                                        {t("暂未指派", "Unassigned")}
                                      </SelectItem>
                                      {assignableMembers.map((m) => (
                                        <SelectItem key={m.id} value={m.id}>
                                          {m.name}
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  </SelectContent>
                                </Select>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  {proj.assignedMemberName ||
                                    t("待分配", "Unassigned")}
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="px-6 py-3.5 text-right min-[1280px]:px-3">
                              <ActionLink
                                size="sm"
                                variant={
                                  TEAM_QUEUE_STATUSES.team.includes(proj.status)
                                    ? "default"
                                    : "outline"
                                }
                                to={href("admin-workspace", {
                                  project: proj.id,
                                })}
                              >
                                {t("进入处理", "Open")}
                                <ArrowRight
                                  data-icon="inline-end"
                                  aria-hidden="true"
                                />
                              </ActionLink>
                            </TableCell>
                          </motion.tr>
                        )
                      })
                    ) : (
                      <motion.tr
                        key="admin-empty"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                      >
                        <TableCell colSpan={5} className="p-0">
                          <Empty className="py-12">
                            <EmptyHeader>
                              <EmptyMedia variant="icon">
                                <Inbox aria-hidden="true" />
                              </EmptyMedia>
                              <EmptyTitle>
                                {t("暂无匹配任务", "No matching tasks")}
                              </EmptyTitle>
                              <EmptyDescription>
                                {t(
                                  "切换状态筛选或等待客户提交新的视频制作需求。",
                                  "Change filters or wait for new client submissions."
                                )}
                              </EmptyDescription>
                            </EmptyHeader>
                          </Empty>
                        </TableCell>
                      </motion.tr>
                    )}
                  </AnimatePresence>
                </TableBody>
              </Table>
            </SmoothHeight>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Type-isolated Balances Overview */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
            {(
              [
                "presenter",
                "cinematic",
                "trial",
                "script_professional",
                "script_creative",
              ] as EntitlementType[]
            ).map((type) => {
              const slot = entitlementSummary[type]
              return (
                <Card key={type} size="sm" className="@container/card">
                  <CardHeader>
                    <CardDescription className="text-xs">
                      {zh
                        ? ENTITLEMENT_LABELS[type].zh
                        : ENTITLEMENT_LABELS[type].en}
                    </CardDescription>
                    <CardTitle className="font-mono text-2xl font-semibold tabular-nums">
                      {slot.available}
                    </CardTitle>
                  </CardHeader>
                  <CardFooter className="justify-between text-[0.6875rem] text-muted-foreground">
                    <span>
                      {t(`预留 ${slot.reserved}`, `Res ${slot.reserved}`)}
                    </span>
                    <span>
                      {t(`已用 ${slot.used}`, `Used ${slot.used}`)}
                    </span>
                  </CardFooter>
                </Card>
              )
            })}
          </div>

          {/* Ledger Table */}
          <Card className="gap-0 overflow-hidden py-0 shadow-xs">
            <CardHeader className="border-b px-6 py-4">
              <CardTitle className="text-sm">
                {t("权益流水明细", "Entitlement Ledger History")}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table className="min-w-[720px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-6">{t("时间", "Time")}</TableHead>
                    <TableHead>{t("类型", "Credit Type")}</TableHead>
                    <TableHead>{t("事件", "Event")}</TableHead>
                    <TableHead className="text-right">
                      {t("变动", "Delta")}
                    </TableHead>
                    <TableHead className="px-6">{t("说明", "Note")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ledger.map((row) => {
                    const ev = LEDGER_EVENT_LABELS[row.eventType] ?? {
                      zh: row.eventType,
                      en: row.eventType,
                    }
                    return (
                      <TableRow key={row.id}>
                        <TableCell className="px-6 font-mono text-xs text-muted-foreground">
                          {formatDateTime(row.createdAt, zh)}
                        </TableCell>
                        <TableCell className="text-xs font-medium">
                          {zh
                            ? ENTITLEMENT_LABELS[row.entitlementType]?.zh
                            : ENTITLEMENT_LABELS[row.entitlementType]?.en}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[0.6875rem]">
                            {zh ? ev.zh : ev.en}
                          </Badge>
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right font-mono text-xs font-semibold tabular-nums",
                            row.delta > 0
                              ? "text-emerald-700"
                              : row.delta < 0
                                ? "text-amber-700"
                                : "text-muted-foreground"
                          )}
                        >
                          {row.delta > 0 ? `+${row.delta}` : row.delta}
                        </TableCell>
                        <TableCell className="px-6 text-xs text-muted-foreground">
                          {row.note}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </main>
  )
}

// ============================================================================
// 2. Studio Project Production Workbench (/admin-workspace)
// ============================================================================
function StudioCandidateManager({
  project,
  candidateSets,
}: {
  project: VideoProject
  candidateSets: AvatarCandidateSet[]
}) {
  const { t, zh } = usePortal()
  const { studioUpsertCandidateSet, studioPublishCandidates } = useV6Studio()
  const [activeCat, setActiveCat] = useState<CandidateCategory>("front")
  const [uploading, setUploading] = useState(false)
  const [publishing, setPublishing] = useState(false)

  const latestByCat = useMemo(() => {
    const map: Partial<Record<CandidateCategory, AvatarCandidateSet>> = {}
    for (const cat of TEAM_CATEGORIES) {
      const latest = candidateSets
        .filter((s) => s.projectId === project.id && s.category === cat.id)
        .sort((a, b) => b.roundNumber - a.roundNumber)[0]
      if (latest) map[cat.id] = latest
    }
    return map
  }, [candidateSets, project.id])

  const totalUploaded = TEAM_CATEGORIES.reduce(
    (sum, c) => sum + (latestByCat[c.id]?.images.length ?? 0),
    0
  )
  const allReady18 = TEAM_CATEGORIES.every(
    (c) => (latestByCat[c.id]?.images.length ?? 0) >= 6
  )

  async function handleUploadFiles(cat: CandidateCategory, files: File[]) {
    if (files.length === 0) return
    setUploading(true)
    try {
      const existing = latestByCat[cat]
      const currentImages = existing?.images ?? []
      const remaining = Math.max(0, 6 - currentImages.length)
      const batch = files.slice(0, remaining || 6)
      const uploaded: AvatarCandidateImage[] = []
      const ts = new Date().toISOString()

      try {
        const remote = await uploadProjectFiles(
          project.id,
          "candidates",
          batch
        )
        remote.forEach((r, idx) => {
          const slot = currentImages.length + idx + 1
          uploaded.push({
            id: `cand-${cat}-${Date.now()}-${slot}`,
            slotIndex: slot,
            fileId: r.fileId,
            fileName: r.name,
            uploadedAt: ts,
          })
        })
      } catch {
        for (let idx = 0; idx < batch.length; idx++) {
          const f = batch[idx]
          const url = await readFileAsDataUrl(f)
          const slot = currentImages.length + idx + 1
          uploaded.push({
            id: `cand-${cat}-${Date.now()}-${slot}`,
            slotIndex: slot,
            fileId: url,
            fileName: f.name,
            uploadedAt: ts,
          })
        }
      }

      const nextImages =
        remaining > 0 ? [...currentImages, ...uploaded].slice(0, 6) : uploaded.slice(0, 6)
      await studioUpsertCandidateSet({
        projectId: project.id,
        category: cat,
        images: nextImages.map((img, i) => ({ ...img, slotIndex: i + 1 })),
        roundNumber: existing?.roundNumber ?? 1,
      })
      toast.success(
        t(
          `已保存 ${nextImages.length}/6 张候选图`,
          `Saved ${nextImages.length}/6 options`
        )
      )
    } finally {
      setUploading(false)
    }
  }

  async function handleFillDemoSet(cat: CandidateCategory) {
    const ts = new Date().toISOString()
    const existing = latestByCat[cat]
    const round = existing?.roundNumber ?? 1
    const demoImages: AvatarCandidateImage[] = Array.from(
      { length: 6 },
      (_, idx) => ({
        id: `cand-${cat}-r${round}-${idx + 1}`,
        slotIndex: idx + 1,
        fileId: `/portal-media/demo-candidates/${cat}-${idx + 1}.jpg`,
        fileName: `${cat}-option-${idx + 1}.jpg`,
        uploadedAt: ts,
      })
    )
    await studioUpsertCandidateSet({
      projectId: project.id,
      category: cat,
      images: demoImages,
      roundNumber: round,
    })
    toast.success(
      t("已载入本组 6 张影棚演示候选图", "Loaded 6 studio preview options")
    )
  }

  async function handleFillAll18Demo() {
    for (const cat of TEAM_CATEGORIES) {
      await handleFillDemoSet(cat.id)
    }
  }

  async function handleRemoveImage(cat: CandidateCategory, imageId: string) {
    const existing = latestByCat[cat]
    if (!existing) return
    const next = existing.images
      .filter((i) => i.id !== imageId)
      .map((img, i) => ({ ...img, slotIndex: i + 1 }))
    await studioUpsertCandidateSet({
      projectId: project.id,
      category: cat,
      images: next,
      roundNumber: existing.roundNumber,
    })
  }

  async function handlePublishAll() {
    setPublishing(true)
    try {
      const res = await studioPublishCandidates(project.id)
      if (res.ok) {
        toast.success(
          t(
            "18 张候选图已统一发布给客户，项目状态已推进至「待三类人物确认」。",
            "All 18 candidates published to client for 3-view selection."
          )
        )
      } else {
        toast.error(
          t(
            "请确保正脸特写、侧脸、半身每组均满 6 张后再发布。",
            "Upload 6 images in all 3 categories (18 total) before publishing."
          )
        )
      }
    } finally {
      setPublishing(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {project.usesExistingAvatar && (
        <Alert>
          <UserCheck aria-hidden="true" />
          <AlertTitle>
            {t("老客复用已有数字人资产", "Reusing Confirmed Avatar")}
          </AlertTitle>
          <AlertDescription className="text-xs">
            {t(
              "本项目直接复用客户已确认的数字人形象，无需重新上传 18 张候选图。",
              "This project reuses the client's confirmed avatar. Candidate selection is skipped."
            )}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <CardTitle className="text-sm">
                {t("三类人物候选图管理（3 × 6 = 18 张）", "3-View Candidate Manager (18 total)")}
              </CardTitle>
              <CardDescription className="text-xs">
                {t(
                  "正脸特写、侧脸、半身每类满 6 张后才可统一发布给客户挑选确认。",
                  "Upload 6 cohesive images per category; publish once all 18 are ready."
                )}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={allReady18 ? "default" : "secondary"}
                className="font-mono text-xs tabular-nums"
              >
                {totalUploaded} / 18
              </Badge>
              {demoExperienceEnabled && !allReady18 && (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => void handleFillAll18Demo()}
                >
                  <ImagePlus data-icon="inline-start" aria-hidden="true" />
                  {t("一键填充 18 张演示图", "Fill 18 Demo Portraits")}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                disabled={!allReady18 || publishing}
                onClick={() => void handlePublishAll()}
              >
                {publishing ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Send data-icon="inline-start" aria-hidden="true" />
                )}
                {t("发布 18 张给客户确认", "Publish 18 to Client")}
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4 pt-4">
          <Tabs
            value={activeCat}
            onValueChange={(v) => setActiveCat(v as CandidateCategory)}
          >
            <TabsList className="w-full">
              {TEAM_CATEGORIES.map((cat) => {
                const set = latestByCat[cat.id]
                const count = set?.images.length ?? 0
                const done = count >= 6
                return (
                  <TabsTrigger
                    key={cat.id}
                    value={cat.id}
                    className="flex-1 gap-1.5 text-xs"
                  >
                    <AppMorphIcon
                      icon={
                        done
                          ? v6PhotoSlotMorphIcons.active
                          : v6PhotoSlotMorphIcons.idle
                      }
                      spring={statusMorphSpring}
                      size={13}
                      className={cn(
                        "size-3.5",
                        done ? "text-emerald-600" : "text-muted-foreground"
                      )}
                    />
                    <span>{zh ? cat.zh : cat.en}</span>
                    <span className="font-mono text-[0.6875rem] text-muted-foreground">
                      {count}/6
                    </span>
                  </TabsTrigger>
                )
              })}
            </TabsList>

            {TEAM_CATEGORIES.map((cat) => {
              const set = latestByCat[cat.id]
              const imgs = set?.images ?? []
              return (
                <TabsContent key={cat.id} value={cat.id} className="mt-4 flex flex-col gap-4">
                  {set?.replacementRequested && (
                    <Alert className="border-amber-300 bg-amber-50/70">
                      <RefreshCw aria-hidden="true" />
                      <AlertTitle>
                        {t("客户申请重新提供本组候选图", "Client requested new options")}
                      </AlertTitle>
                      <AlertDescription className="text-xs">
                        {set.replacementNote ||
                          t("请替换本组候选图后重新发布。", "Replace this set and republish.")}
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <FileUpload
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploading}
                      onAccept={(files) => void handleUploadFiles(cat.id, files)}
                      className="flex-1"
                    >
                      <FileUploadDropzone className="flex-row items-center justify-between gap-2 rounded-lg border border-dashed bg-muted/20 px-3 py-2">
                        <span className="text-xs text-muted-foreground">
                          {uploading
                            ? t("正在上传候选图…", "Uploading candidates…")
                            : t(
                                `拖入或批量选择「${cat.zh}」候选图（还缺 ${Math.max(0, 6 - imgs.length)} 张）`,
                                `Drop or browse ${cat.en} images (${Math.max(0, 6 - imgs.length)} needed)`
                              )}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {demoExperienceEnabled && imgs.length < 6 && (
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation()
                                void handleFillDemoSet(cat.id)
                              }}
                            >
                              {t("填满 6 张演示图", "Fill 6 demo")}
                            </Button>
                          )}
                          <FileUploadTrigger asChild>
                            <Button type="button" size="xs" variant="outline">
                              <Upload data-icon="inline-start" aria-hidden="true" />
                              {t("上传图片", "Upload")}
                            </Button>
                          </FileUploadTrigger>
                        </div>
                      </FileUploadDropzone>
                    </FileUpload>
                  </div>

                  {imgs.length > 0 ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {imgs.map((img, idx) => {
                        const clientPicked = set?.selectedImageId === img.id
                        return (
                          <div
                            key={img.id}
                            className={cn(
                              "relative flex flex-col overflow-hidden rounded-xl border bg-card p-1.5",
                              clientPicked
                                ? "border-emerald-500 ring-1 ring-emerald-500/30"
                                : "border-border"
                            )}
                          >
                            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-muted/40">
                              <ResolvedThumb
                                fileId={img.fileId}
                                alt={img.fileName}
                                className="size-full object-cover object-top"
                              />
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="secondary"
                                aria-label={t("移除候选图", "Remove image")}
                                className="absolute top-1.5 right-1.5 bg-card/90 shadow-xs"
                                onClick={() =>
                                  void handleRemoveImage(cat.id, img.id)
                                }
                              >
                                <Trash2 aria-hidden="true" />
                              </Button>
                              {clientPicked && (
                                <Badge className="absolute bottom-1.5 left-1.5 gap-1 bg-emerald-600 text-white">
                                  <Check className="size-3" aria-hidden="true" />
                                  {set?.confirmedAt
                                    ? t("客户已锁定", "Confirmed")
                                    : t("客户已选", "Selected")}
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center justify-between px-1 pt-1.5 text-[0.6875rem] text-muted-foreground">
                              <span className="font-mono">#{idx + 1}</span>
                              <span className="truncate">{img.fileName}</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed bg-muted/15 py-8 text-center text-xs text-muted-foreground">
                      {t(
                        "本组尚未上传候选图，请拖拽上传 6 张同人物一致的人像。",
                        "No options uploaded yet. Upload 6 cohesive images."
                      )}
                    </div>
                  )}
                </TabsContent>
              )
            })}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}

function StudioProjectDetailPanel({ project }: { project: VideoProject }) {
  const { t, zh } = usePortal()
  const { data } = useDemo()
  const { member, can } = useTeamAuth()
  const {
    candidateSets,
    actionItems,
    notes,
    studioUpdateProjectStatus,
    studioRequestMissingInfo,
    studioSubmitScriptForApproval,
    studioDeliverVideo,
    addProjectNote,
  } = useV6Studio()

  const canAssign = can("orders:assign")
  const [etaDraft, setEtaDraft] = useState(project.estimatedDeliveryDate || "")
  const [savingEta, setSavingEta] = useState(false)
  const [statusBusy, setStatusBusy] = useState(false)

  // Missing info request state
  const [missingOpen, setMissingOpen] = useState(false)
  const [missingTitle, setMissingTitle] = useState("")
  const [missingDesc, setMissingDesc] = useState("")
  const [sendingMissing, setSendingMissing] = useState(false)

  // Script submission state
  const [scriptDraft, setScriptDraft] = useState(
    project.approvedScriptText || project.contentSpec.scriptText || ""
  )
  const [sendingScript, setSendingScript] = useState(false)

  // Delivery upload state
  const [deliveryFile, setDeliveryFile] = useState<{
    fileId: string
    fileName: string
  } | null>(null)
  const [uploadingDelivery, setUploadingDelivery] = useState(false)
  const [deliveryRes, setDeliveryRes] = useState("1080p")
  const [deliveryNotes, setDeliveryNotes] = useState("")
  const [publishingDelivery, setPublishingDelivery] = useState(false)

  // Studio note state
  const [noteBody, setNoteBody] = useState("")
  const [savingNote, setSavingNote] = useState(false)

  const assignableMembers = useMemo(
    () =>
      data.teamMembers.filter(
        (m) =>
          m.active &&
          (m.roleId === "producer" || m.roleId === "lead" || m.roleId === "admin")
      ),
    [data.teamMembers]
  )

  const projectActions = useMemo(
    () => actionItems.filter((a) => a.projectId === project.id),
    [actionItems, project.id]
  )
  const projectNotes = useMemo(
    () =>
      notes
        .filter((n) => n.projectId === project.id)
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
    [notes, project.id]
  )

  // Production gate checks (V6 Section 6 & 10)
  const identityConfirmed = useMemo(() => {
    if (project.usesExistingAvatar) return true
    return TEAM_CATEGORIES.every((cat) => {
      const latest = candidateSets
        .filter((s) => s.projectId === project.id && s.category === cat.id)
        .sort((a, b) => b.roundNumber - a.roundNumber)[0]
      return Boolean(latest?.confirmedAt && latest?.selectedImageId)
    })
  }, [candidateSets, project.id, project.usesExistingAvatar])

  const hasOpenMissingInfo = projectActions.some(
    (a) => a.actionType === "missing_info" && a.status === "open"
  )
  const scriptReady =
    project.contentSpec.entryMode === "own_script" ||
    Boolean(project.scriptApprovedAt)
  const canEnterProduction =
    identityConfirmed && !hasOpenMissingInfo && scriptReady

  const styleLabel = project.isTrial
    ? t("尝鲜体验 · AI 标准口播", "Trial · AI Presenter")
    : project.videoStyle === "cinematic"
      ? "AI Cinematic"
      : "AI Presenter"

  async function handleSaveEta() {
    setSavingEta(true)
    try {
      const ok = await studioUpdateProjectStatus(project.id, project.status, {
        estimatedDeliveryDate: etaDraft.trim() || null,
      })
      if (ok) {
        toast.success(t("预计交付日已同步给客户", "Estimated delivery updated"))
      }
    } finally {
      setSavingEta(false)
    }
  }

  async function handleMoveStatus(nextStatus: VideoProjectStatus) {
    if (nextStatus === "in_production" && !canEnterProduction) {
      toast.error(
        t(
          "尚未满足正式制作门槛：请确认数字人三视角、资料完整性与口播台词。",
          "Production gate not met: confirm 3-view identity, materials, and script first."
        )
      )
      return
    }
    setStatusBusy(true)
    try {
      const ok = await studioUpdateProjectStatus(project.id, nextStatus)
      if (ok) {
        toast.success(t("项目状态已更新", "Project status updated"))
      }
    } finally {
      setStatusBusy(false)
    }
  }

  async function handleSendMissingInfo() {
    if (!missingDesc.trim()) {
      toast.error(t("请说明需要客户补充的具体资料", "Describe the missing materials"))
      return
    }
    setSendingMissing(true)
    try {
      const ok = await studioRequestMissingInfo({
        projectId: project.id,
        titleZh: missingTitle.trim() || "请补充制作资料",
        titleEn: missingTitle.trim() || "More information needed",
        instructionsZh: missingDesc.trim(),
        instructionsEn: missingDesc.trim(),
      })
      if (ok) {
        setMissingTitle("")
        setMissingDesc("")
        setMissingOpen(false)
        toast.success(
          t("已发起补资料待办，客户端将收到提示", "Missing-info request sent to client")
        )
      }
    } finally {
      setSendingMissing(false)
    }
  }

  async function handleSubmitScript() {
    if (!scriptDraft.trim()) {
      toast.error(t("请输入完整的代写口播台词", "Enter the script text"))
      return
    }
    setSendingScript(true)
    try {
      const ok = await studioSubmitScriptForApproval(
        project.id,
        scriptDraft.trim()
      )
      if (ok) {
        toast.success(
          t("台词已发送给客户确认", "Script sent for client approval")
        )
      }
    } finally {
      setSendingScript(false)
    }
  }

  async function handleUploadDeliveryVideo(files: File[]) {
    const file = files[0]
    if (!file) return
    setUploadingDelivery(true)
    try {
      try {
        const remote = await uploadProjectFiles(project.id, "deliveries", [
          file,
        ])
        setDeliveryFile({ fileId: remote[0].fileId, fileName: remote[0].name })
      } catch {
        const url = URL.createObjectURL(file)
        setDeliveryFile({ fileId: url, fileName: file.name })
      }
      toast.success(t("视频文件已就绪，点击发布即可交付", "Video file ready to publish"))
    } finally {
      setUploadingDelivery(false)
    }
  }

  async function handlePublishDelivery() {
    if (!deliveryFile) {
      toast.error(t("请先上传成片视频文件", "Upload a video file first"))
      return
    }
    setPublishingDelivery(true)
    try {
      const res = await studioDeliverVideo({
        projectId: project.id,
        fileId: deliveryFile.fileId,
        fileName: deliveryFile.fileName,
        aspectRatio: project.contentSpec.aspectRatio,
        resolution: deliveryRes,
        notes: deliveryNotes.trim(),
        uploadedBy: member?.name || "Studio Producer",
      })
      if (res.ok) {
        setDeliveryFile(null)
        setDeliveryNotes("")
        toast.success(
          t(
            "成片已发布给客户，客户端状态已更新为「已交付 · 可下载」。",
            "Video delivered. Client can now watch and download."
          )
        )
      } else {
        toast.error(t("发布失败，请重试", "Could not publish delivery"))
      }
    } finally {
      setPublishingDelivery(false)
    }
  }

  async function handleSaveNote() {
    if (!noteBody.trim()) return
    setSavingNote(true)
    try {
      const saved = await addProjectNote({
        projectId: project.id,
        authorSide: "studio",
        authorName: member?.name || "Studio Producer",
        stage:
          project.status === "awaiting_identity" ||
          project.status === "preparing_avatar"
            ? "identity"
            : project.status === "revision_in_progress"
              ? "revision"
              : project.status === "ready_to_download"
                ? "delivery"
                : "production",
        body: noteBody.trim(),
      })
      if (saved) {
        setNoteBody("")
        toast.success(t("团队留言已保存", "Studio note saved"))
      }
    } finally {
      setSavingNote(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Studio Context Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-3.5 sm:px-6">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold text-foreground">
              {project.title || t("未命名项目", "Untitled Project")}
            </h2>
            <V6ProjectStatusBadge status={project.status} zh={zh} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>
              {project.aboutSnapshot.fullName || project.clientName || "Client"}
            </span>
            {project.aboutSnapshot.company && (
              <>
                <span>·</span>
                <span>{project.aboutSnapshot.company}</span>
              </>
            )}
            <span>·</span>
            <span>{styleLabel}</span>
            <span>·</span>
            <span className="font-mono">
              {project.contentSpec.durationSeconds}s ·{" "}
              {project.contentSpec.aspectRatio} ·{" "}
              {formatSpokenLanguageLabel(
                project.contentSpec.spokenLanguage,
                project.contentSpec.spokenLanguageOther,
                zh
              )}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {project.status === "submitted" && !project.usesExistingAvatar && (
            <Button
              type="button"
              size="sm"
              disabled={statusBusy}
              onClick={() => void handleMoveStatus("preparing_avatar")}
            >
              {statusBusy ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <ArrowRight data-icon="inline-start" aria-hidden="true" />
              )}
              {t("推进：开始准备候选图", "Start Preparing Avatar")}
            </Button>
          )}
          {(project.status === "submitted" ||
            project.status === "awaiting_script" ||
            project.status === "revision_in_progress") &&
            canEnterProduction && (
              <Button
                type="button"
                size="sm"
                disabled={statusBusy}
                onClick={() => void handleMoveStatus("in_production")}
              >
                <Clapperboard data-icon="inline-start" aria-hidden="true" />
                {t("进入正式制作", "Move to Production")}
              </Button>
            )}
          {canAssign && (
            <Select
              value={project.assignedMemberId || "unassigned"}
              onValueChange={(val) => {
                const picked = assignableMembers.find((m) => m.id === val)
                void studioUpdateProjectStatus(project.id, project.status, {
                  assignedMemberId: picked?.id ?? null,
                  assignedMemberName: picked?.name ?? "",
                })
              }}
            >
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue placeholder={t("负责人", "Assignee")} />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="unassigned">
                    {t("暂未指派", "Unassigned")}
                  </SelectItem>
                  {assignableMembers.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {/* Main Studio Tabs */}
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-5 p-4 sm:p-6">
          {/* Estimated Delivery Date Control */}
          <Card size="sm">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Calendar className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  {t(
                    "预计交付时间（仅团队填写后才对客户展示）",
                    "Estimated delivery (shown to client only when set)"
                  )}
                </span>
              </div>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <InputGroup className="h-8 w-full sm:w-64">
                  <InputGroupInput
                    value={etaDraft}
                    onChange={(e) => setEtaDraft(e.target.value)}
                    placeholder={t(
                      "例如：2026-12-08 或 确认后 48 小时内",
                      "e.g. Dec 8 or Within 48h"
                    )}
                    className="text-xs"
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      disabled={savingEta}
                      onClick={() => void handleSaveEta()}
                    >
                      {savingEta ? <Spinner /> : t("保存", "Save")}
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
              </div>
            </CardContent>
          </Card>

          <Tabs
            defaultValue={
              project.status === "preparing_avatar" ||
              project.status === "awaiting_identity"
                ? "candidates"
                : project.status === "in_production" ||
                    project.status === "ready_to_download" ||
                    project.status === "revision_in_progress"
                  ? "delivery"
                  : "brief"
            }
          >
            <TabsList className="w-full flex-wrap">
              <TabsTrigger value="brief" className="flex-1 gap-1.5 text-xs">
                <FileText className="size-3.5" aria-hidden="true" />
                {t("客户资料与需求", "Brief & Materials")}
              </TabsTrigger>
              <TabsTrigger value="candidates" className="flex-1 gap-1.5 text-xs">
                <UserCheck className="size-3.5" aria-hidden="true" />
                {t("三类候选图 (18图)", "18 Candidates")}
              </TabsTrigger>
              <TabsTrigger value="delivery" className="flex-1 gap-1.5 text-xs">
                <Film className="size-3.5" aria-hidden="true" />
                {t("台词与成片交付", "Script & Delivery")}
              </TabsTrigger>
              <TabsTrigger value="notes" className="flex-1 gap-1.5 text-xs">
                <PenLine className="size-3.5" aria-hidden="true" />
                {t("项目留言", "Notes")} ({projectNotes.length})
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Brief & Raw Materials */}
            <TabsContent value="brief" className="mt-4 flex flex-col gap-4">
              <Card>
                <CardHeader className="border-b">
                  <CardTitle className="text-sm">
                    {t("原始三视角照片与声音样本", "Raw Reference Photos & Voice")}
                  </CardTitle>
                  <CardAction>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => setMissingOpen((v) => !v)}
                    >
                      <AlertCircle data-icon="inline-start" aria-hidden="true" />
                      {t("发起补资料待办", "Request Missing Info")}
                    </Button>
                  </CardAction>
                </CardHeader>
                <CardContent className="flex flex-col gap-4 pt-4">
                  <Collapsible open={missingOpen} onOpenChange={setMissingOpen}>
                    <CollapsibleContent className="-mx-1">
                      <div className="mx-1 mb-2 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3.5">
                        <span className="text-xs font-semibold text-foreground">
                          {t(
                            "向客户发起结构化「补充资料」请求",
                            "Send structured missing-info action to client"
                          )}
                        </span>
                        <InputGroup>
                          <InputGroupInput
                            value={missingTitle}
                            onChange={(e) => setMissingTitle(e.target.value)}
                            placeholder={t(
                              "标题（默认：请补充制作资料）",
                              "Title (default: More information needed)"
                            )}
                          />
                        </InputGroup>
                        <InputGroup>
                          <InputGroupTextarea
                            rows={2}
                            value={missingDesc}
                            onChange={(e) => setMissingDesc(e.target.value)}
                            placeholder={t(
                              "具体说明需要补传的照片、清晰音频或品牌文件…",
                              "Specify which photos, audio, or brand assets are needed…"
                            )}
                          />
                          <InputGroupAddon
                            align="block-end"
                            className="justify-end border-t border-border/50 py-1.5"
                          >
                            <InputGroupButton
                              disabled={sendingMissing || !missingDesc.trim()}
                              onClick={() => void handleSendMissingInfo()}
                            >
                              {sendingMissing && <Spinner />}
                              {t("发送给客户", "Send Request")}
                            </InputGroupButton>
                          </InputGroupAddon>
                        </InputGroup>
                      </div>
                    </CollapsibleContent>
                  </Collapsible>

                  {project.rawMaterials.photos.length > 0 ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {project.rawMaterials.photos.map((photo, idx) => (
                        <div
                          key={`${photo.fileId}-${idx}`}
                          className="flex flex-col overflow-hidden rounded-xl border bg-card p-1.5"
                        >
                          <div className="aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted/40">
                            <ResolvedThumb
                              fileId={photo.fileId}
                              alt={photo.name}
                              className="size-full object-cover"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-1 px-1 pt-1.5">
                            <span className="truncate text-[0.6875rem] font-medium">
                              {photo.category || "photo"} · {photo.name}
                            </span>
                            <Button
                              type="button"
                              size="icon-xs"
                              variant="ghost"
                              aria-label={t("下载照片", "Download photo")}
                              onClick={() =>
                                void downloadOrderFile(
                                  photo.fileId,
                                  "",
                                  photo.name
                                )
                              }
                            >
                              <Download aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed bg-muted/20 p-4 text-center text-xs text-muted-foreground">
                      {project.usesExistingAvatar
                        ? t(
                            "老客项目直接复用已确认数字人档案。",
                            "Reusing confirmed avatar profile."
                          )
                        : t("暂无客户上传的原始参考照片。", "No raw photos uploaded.")}
                    </p>
                  )}

                  {project.rawMaterials.voice && (
                    <ResolvedVoicePlayer voice={project.rawMaterials.voice} />
                  )}

                  {project.rawMaterials.appearancePreferences && (
                    <div className="rounded-lg border bg-muted/20 p-3 text-xs">
                      <span className="font-medium text-foreground">
                        {t("外观与造型偏好：", "Appearance preferences: ")}
                      </span>
                      <span className="text-muted-foreground">
                        {project.rawMaterials.appearancePreferences}
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="border-b">
                  <CardTitle className="text-sm">
                    {t("口播内容、品牌结尾卡与备注", "Content, Branding & Notes")}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 pt-4 text-xs">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <div className="text-muted-foreground">
                        {t("客户背景", "Client background")}
                      </div>
                      <div className="mt-1 font-medium text-foreground">
                        {project.aboutSnapshot.fullName} ·{" "}
                        {project.aboutSnapshot.industry || "—"}
                      </div>
                      {project.aboutSnapshot.businessSummary && (
                        <p className="mt-1 text-muted-foreground">
                          {project.aboutSnapshot.businessSummary}
                        </p>
                      )}
                    </div>
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <div className="text-muted-foreground">
                        {t("片尾名片与品牌设置", "Ending card & branding")}
                      </div>
                      <div className="mt-1 font-medium text-foreground">
                        {project.brandingSpec.includeEndingCard
                          ? `${project.brandingSpec.displayName || "ON"} · ${project.brandingSpec.company || ""}`
                          : t("不添加片尾名片", "Ending card OFF")}
                      </div>
                      <div className="mt-1 text-muted-foreground">
                        {[
                          project.brandingSpec.phone,
                          project.brandingSpec.publicEmail,
                          project.brandingSpec.website,
                        ]
                          .filter(Boolean)
                          .join(" · ") || t("未填公开联系方式", "No public contacts")}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-foreground">
                      {project.contentSpec.entryMode === "own_script"
                        ? t("客户自带台词", "Client-supplied script")
                        : t("主题与代写要点", "Topic & script brief")}
                    </span>
                    <p className="rounded-lg border bg-muted/20 p-3 leading-relaxed whitespace-pre-wrap text-foreground">
                      {project.contentSpec.scriptText ||
                        project.contentSpec.ideaBrief ||
                        "—"}
                    </p>
                  </div>

                  {project.contentSpec.creativeBrief && (() => {
                    const brief = project.contentSpec.creativeBrief
                    const labels = getCreativeBriefLabels(brief, zh)
                    const wardrobeRefFiles =
                      brief.wardrobe === "my_own_reference"
                        ? (brief.wardrobeReferenceFiles ?? [])
                        : []
                    const refFiles =
                      brief.environment === "my_own_reference"
                        ? brief.environmentReferenceFiles
                        : []
                    return (
                      <div className="flex flex-col gap-2.5 rounded-lg border bg-muted/20 p-3">
                        <span className="font-medium text-foreground">
                          {t("个人创作简报", "Personal Creative Brief")}
                        </span>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-muted-foreground">
                              {t("服装", "Wardrobe")}
                            </span>
                            <span className="font-medium text-foreground">
                              {labels.wardrobe}
                            </span>
                          </div>
                          <div className="flex flex-col gap-0.5">
                            <span className="text-muted-foreground">
                              {t("场景", "Environment")}
                            </span>
                            <span className="font-medium text-foreground">
                              {labels.environment}
                            </span>
                          </div>
                          <div className="flex flex-col gap-0.5">
                            <span className="text-muted-foreground">
                              {t("形象风格", "Appearance")}
                            </span>
                            <span className="font-medium text-foreground">
                              {labels.appearance}
                            </span>
                          </div>
                          <div className="flex flex-col gap-0.5">
                            <span className="text-muted-foreground">
                              {t("表演风格", "Performance")}
                            </span>
                            <span className="font-medium text-foreground">
                              {labels.performance}
                            </span>
                          </div>
                        </div>
                        {wardrobeRefFiles.length > 0 && (
                          <div className="flex flex-col gap-2 border-t border-border/60 pt-2">
                            <span className="text-muted-foreground">
                              {t(
                                "客户上传的服装参考图",
                                "Client wardrobe reference images"
                              )}
                            </span>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {wardrobeRefFiles.map((file, idx) => (
                                <div
                                  key={`${file.fileId}-${idx}`}
                                  className="flex flex-col overflow-hidden rounded-lg border bg-card p-1.5"
                                >
                                  <div className="aspect-[4/3] w-full overflow-hidden rounded-md bg-muted/40">
                                    <ResolvedThumb
                                      fileId={file.fileId}
                                      alt={file.name}
                                      className="size-full object-cover"
                                    />
                                  </div>
                                  <div className="mt-1 flex items-center justify-between gap-1 px-0.5">
                                    <span className="truncate text-[0.6875rem] text-muted-foreground">
                                      {file.name}
                                    </span>
                                    <Button
                                      type="button"
                                      size="icon-xs"
                                      variant="ghost"
                                      aria-label={t(
                                        "下载参考图",
                                        "Download reference"
                                      )}
                                      onClick={() =>
                                        void downloadOrderFile(
                                          file.fileId,
                                          "",
                                          file.name
                                        )
                                      }
                                    >
                                      <Download
                                        className="size-3"
                                        aria-hidden="true"
                                      />
                                    </Button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {refFiles.length > 0 && (
                          <div className="flex flex-col gap-2 border-t border-border/60 pt-2">
                            <span className="text-muted-foreground">
                              {t(
                                "客户上传的场景参考图",
                                "Client scene reference images"
                              )}
                            </span>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {refFiles.map((file, idx) => (
                                <div
                                  key={`${file.fileId}-${idx}`}
                                  className="flex flex-col overflow-hidden rounded-lg border bg-card p-1.5"
                                >
                                  <div className="aspect-[4/3] w-full overflow-hidden rounded-md bg-muted/40">
                                    <ResolvedThumb
                                      fileId={file.fileId}
                                      alt={file.name}
                                      className="size-full object-cover"
                                    />
                                  </div>
                                  <div className="mt-1 flex items-center justify-between gap-1 px-0.5">
                                    <span className="truncate text-[0.6875rem] text-muted-foreground">
                                      {file.name}
                                    </span>
                                    <Button
                                      type="button"
                                      size="icon-xs"
                                      variant="ghost"
                                      aria-label={t(
                                        "下载参考图",
                                        "Download reference"
                                      )}
                                      onClick={() =>
                                        void downloadOrderFile(
                                          file.fileId,
                                          "",
                                          file.name
                                        )
                                      }
                                    >
                                      <Download
                                        className="size-3"
                                        aria-hidden="true"
                                      />
                                    </Button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })()}

                  {project.contentSpec.additionalNotes && (
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <span className="font-medium text-foreground">
                        {t("其他定制要求：", "Special requests: ")}
                      </span>
                      <span className="whitespace-pre-wrap text-muted-foreground">
                        {project.contentSpec.additionalNotes}
                      </span>
                    </div>
                  )}

                  {project.brandingSpec.teamNote && (
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <span className="font-medium text-foreground">
                        {t("客户给团队的留言：", "Client note: ")}
                      </span>
                      <span className="text-muted-foreground">
                        {project.brandingSpec.teamNote}
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 2: 18-Candidate Manager */}
            <TabsContent value="candidates" className="mt-4">
              <StudioCandidateManager
                project={project}
                candidateSets={candidateSets}
              />
            </TabsContent>

            {/* Tab 3: Script Approval, Production Gate & Delivery */}
            <TabsContent value="delivery" className="mt-4 flex flex-col gap-4">
              {/* V6 Production Gate Card */}
              <Card>
                <CardHeader className="border-b">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="size-4" aria-hidden="true" />
                      <CardTitle className="text-sm">
                        {t("正式制作启动门槛校验", "Production Gate Checklist")}
                      </CardTitle>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        !canEnterProduction ||
                        statusBusy ||
                        project.status === "in_production" ||
                        project.status === "ready_to_download"
                      }
                      onClick={() => void handleMoveStatus("in_production")}
                    >
                      <Clapperboard data-icon="inline-start" aria-hidden="true" />
                      {project.status === "in_production"
                        ? t("正在正式制作中", "In Production")
                        : t("启动正式制作", "Start Production")}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-2.5 pt-4 sm:grid-cols-3">
                  <div className="flex items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs">
                    <CheckCircle2
                      className={cn(
                        "size-4 shrink-0",
                        identityConfirmed
                          ? "text-emerald-600"
                          : "text-muted-foreground/40"
                      )}
                      aria-hidden="true"
                    />
                    <span>
                      {identityConfirmed
                        ? t("数字人 3 视角已确认", "3-view avatar confirmed")
                        : t("等待客户确认 3 视角", "Awaiting 3-view identity")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs">
                    <CheckCircle2
                      className={cn(
                        "size-4 shrink-0",
                        !hasOpenMissingInfo
                          ? "text-emerald-600"
                          : "text-amber-600"
                      )}
                      aria-hidden="true"
                    />
                    <span>
                      {!hasOpenMissingInfo
                        ? t("必要资料已齐全", "Materials complete")
                        : t("有待补充资料未完成", "Missing info open")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs">
                    <CheckCircle2
                      className={cn(
                        "size-4 shrink-0",
                        scriptReady
                          ? "text-emerald-600"
                          : "text-muted-foreground/40"
                      )}
                      aria-hidden="true"
                    />
                    <span>
                      {scriptReady
                        ? t("口播台词已确认", "Script approved")
                        : t("待发送或客户确认台词", "Script approval pending")}
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Script Submission Card */}
              <Card>
                <CardHeader className="border-b">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm">
                      {t("团队代写 / 润色台词发送确认", "Submit Script for Approval")}
                    </CardTitle>
                    <Badge
                      variant={scriptReady ? "default" : "secondary"}
                      className="text-[0.6875rem]"
                    >
                      {scriptReady
                        ? t("已确认", "Approved")
                        : t("待确认", "Pending")}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="pt-4">
                  <InputGroup>
                    <InputGroupTextarea
                      rows={4}
                      value={scriptDraft}
                      onChange={(e) => setScriptDraft(e.target.value)}
                      placeholder={t(
                        "在此粘贴撰写或润色后的完整口播台词，发送给客户审阅确认…",
                        "Paste the studio-written or polished script for client approval…"
                      )}
                    />
                    <InputGroupAddon
                      align="block-end"
                      className="justify-between border-t border-border/50 py-1.5"
                    >
                      <InputGroupText className="font-mono text-[0.6875rem]">
                        {scriptDraft.length} {t("字", "chars")}
                      </InputGroupText>
                      <InputGroupButton
                        disabled={sendingScript || !scriptDraft.trim()}
                        onClick={() => void handleSubmitScript()}
                      >
                        {sendingScript ? <Spinner /> : <Send aria-hidden="true" />}
                        {t("发给客户确认台词", "Send for Approval")}
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                </CardContent>
              </Card>

              {/* Final / Revision Delivery Uploader */}
              <Card>
                <CardHeader className="border-b">
                  <CardTitle className="text-sm">
                    {project.deliveries.length > 0
                      ? t(
                          `上传修改版成片（将发布为 v${project.deliveries.length + 1}.0，不重复扣额度）`,
                          `Upload Revision (v${project.deliveries.length + 1}.0 · no extra credit)`
                        )
                      : t(
                          "上传最终无水印成片（首次交付将核销预留额度）",
                          "Upload Final Delivery (v1.0)"
                        )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 pt-4">
                  <FileUpload
                    accept="video/mp4,video/quicktime,video/webm"
                    disabled={uploadingDelivery}
                    onAccept={(files) => void handleUploadDeliveryVideo(files)}
                  >
                    <FileUploadDropzone className="flex-row items-center justify-between gap-2 rounded-lg border border-dashed bg-muted/20 px-3.5 py-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <Video className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="truncate text-xs text-muted-foreground">
                          {deliveryFile
                            ? deliveryFile.fileName
                            : uploadingDelivery
                              ? t("正在上传视频…", "Uploading video…")
                              : t(
                                  "拖入或选择 MP4 / MOV 成片原文件",
                                  "Drop or browse MP4 / MOV master file"
                                )}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {demoExperienceEnabled && !deliveryFile && (
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation()
                              setDeliveryFile({
                                fileId: sampleVideo,
                                fileName: `${project.title
                                  .toLowerCase()
                                  .replace(/[^a-z0-9]+/g, "-")
                                  .slice(0, 28) || "nextgen-master"}-1080p.mp4`,
                              })
                            }}
                          >
                            <Play data-icon="inline-start" aria-hidden="true" />
                            {t("选用演示成片", "Use demo MP4")}
                          </Button>
                        )}
                        <FileUploadTrigger asChild>
                          <Button type="button" size="xs" variant="outline">
                            <Upload data-icon="inline-start" aria-hidden="true" />
                            {t("选择视频", "Browse")}
                          </Button>
                        </FileUploadTrigger>
                      </div>
                    </FileUploadDropzone>
                  </FileUpload>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Field>
                      <FieldLabel className="text-xs">
                        {t("分辨率", "Resolution")}
                      </FieldLabel>
                      <Select
                        value={deliveryRes}
                        onValueChange={setDeliveryRes}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="1080p">1080p HD</SelectItem>
                            <SelectItem value="4K">4K UHD</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                    <div className="sm:col-span-2">
                      <Field>
                        <FieldLabel className="text-xs">
                          {t("交付版本说明（选填）", "Delivery notes (Optional)")}
                        </FieldLabel>
                        <InputGroup>
                          <InputGroupInput
                            value={deliveryNotes}
                            onChange={(e) => setDeliveryNotes(e.target.value)}
                            placeholder={t(
                              "例如：已按要求微调字幕节奏与片尾名片",
                              "e.g. Updated subtitle timing and ending card"
                            )}
                          />
                        </InputGroup>
                      </Field>
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="justify-end border-t bg-muted/20">
                  <Button
                    type="button"
                    disabled={!deliveryFile || publishingDelivery}
                    onClick={() => void handlePublishDelivery()}
                  >
                    {publishingDelivery ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
                    )}
                    {t("发布成片给客户", "Publish Delivery")}
                  </Button>
                </CardFooter>
              </Card>

              {/* Published Versions History */}
              {project.deliveries.length > 0 && (
                <Card size="sm">
                  <CardHeader className="border-b">
                    <CardTitle className="text-sm">
                      {t("已发布成片版本", "Published Deliveries")}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3 pt-4">
                    <div className="overflow-hidden rounded-xl bg-brand-navy">
                      <MediaPlayer
                        label={
                          project.deliveries[project.deliveries.length - 1]
                            ?.fileName || "Delivery"
                        }
                        className="aspect-video w-full overflow-hidden rounded-none bg-brand-navy text-white"
                      >
                        <MediaPlayerVideo
                          src={
                            isDirectUrl(
                              project.deliveries[project.deliveries.length - 1]
                                ?.fileId
                            )
                              ? project.deliveries[
                                  project.deliveries.length - 1
                                ]?.fileId
                              : sampleVideo
                          }
                          playsInline
                          preload="metadata"
                          className="size-full object-contain"
                        />
                        <MediaPlayerLoading />
                        <MediaPlayerControls className="absolute inset-x-0 bottom-0 flex flex-col items-stretch gap-1 bg-gradient-to-t from-black/85 to-transparent p-2.5 pt-5 text-white">
                          <MediaPlayerSeek />
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1">
                              <MediaPlayerPlay />
                              <MediaPlayerVolume />
                              <MediaPlayerTime className="font-mono text-xs" />
                            </div>
                            <MediaPlayerFullscreen />
                          </div>
                        </MediaPlayerControls>
                      </MediaPlayer>
                    </div>
                    <ItemGroup>
                      {[...project.deliveries].reverse().map((ver) => (
                        <Item key={ver.id} variant="outline" size="sm">
                          <ItemContent>
                            <ItemTitle className="text-xs">
                              <span className="font-mono">{ver.versionCode}</span>
                              <span className="truncate font-normal">
                                {ver.fileName}
                              </span>
                            </ItemTitle>
                            <ItemDescription className="text-[0.6875rem]">
                              {ver.uploadedBy} · {formatDateTime(ver.createdAt, zh)}
                              {ver.notes ? ` · ${ver.notes}` : ""}
                            </ItemDescription>
                          </ItemContent>
                          <ItemActions>
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              onClick={() =>
                                void downloadOrderFile(
                                  ver.fileId,
                                  sampleVideo,
                                  ver.fileName
                                )
                              }
                            >
                              <Download data-icon="inline-start" aria-hidden="true" />
                              {t("下载", "Download")}
                            </Button>
                          </ItemActions>
                        </Item>
                      ))}
                    </ItemGroup>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* Tab 4: Structured Notes */}
            <TabsContent value="notes" className="mt-4">
              <Card>
                <CardHeader className="border-b">
                  <CardTitle className="text-sm">
                    {t("客户与团队项目留言（Note）", "Project Notes")}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-4 pt-4">
                  {projectNotes.length > 0 ? (
                    <ItemGroup>
                      {projectNotes.map((note: ProjectNote) => (
                        <Item
                          key={note.id}
                          variant="outline"
                          size="sm"
                          className="items-start"
                        >
                          <ItemMedia
                            variant="icon"
                            className="mt-0.5 rounded-md border bg-muted/40 p-1.5"
                          >
                            {note.authorSide === "studio" ? (
                              <Clapperboard className="size-3.5" aria-hidden="true" />
                            ) : (
                              <FileText className="size-3.5" aria-hidden="true" />
                            )}
                          </ItemMedia>
                          <ItemContent>
                            <ItemTitle className="flex-wrap gap-1.5 text-xs">
                              <span>{note.authorName}</span>
                              <Badge variant="secondary" className="text-[0.625rem]">
                                {note.authorSide === "studio"
                                  ? t("制作团队", "Studio")
                                  : t("客户", "Client")}
                              </Badge>
                              {note.timecode && (
                                <Badge
                                  variant="outline"
                                  className="gap-1 font-mono text-[0.625rem]"
                                >
                                  <Clock className="size-2.5" aria-hidden="true" />
                                  {note.timecode}
                                </Badge>
                              )}
                              <span className="ml-auto font-mono text-[0.6875rem] font-normal text-muted-foreground">
                                {formatDateTime(note.createdAt, zh)}
                              </span>
                            </ItemTitle>
                            <p className="mt-1 text-xs leading-relaxed whitespace-pre-wrap text-foreground/90">
                              {note.body}
                            </p>
                          </ItemContent>
                        </Item>
                      ))}
                    </ItemGroup>
                  ) : (
                    <p className="rounded-lg border border-dashed bg-muted/20 py-6 text-center text-xs text-muted-foreground">
                      {t("暂无留言记录", "No project notes yet")}
                    </p>
                  )}

                  <InputGroup>
                    <InputGroupTextarea
                      rows={2}
                      value={noteBody}
                      onChange={(e) => setNoteBody(e.target.value)}
                      placeholder={t(
                        "回复客户说明、记录交付要点或修改处理反馈…",
                        "Add a studio note visible to the client…"
                      )}
                    />
                    <InputGroupAddon
                      align="block-end"
                      className="justify-end border-t border-border/50 py-1.5"
                    >
                      <InputGroupButton
                        disabled={savingNote || !noteBody.trim()}
                        onClick={() => void handleSaveNote()}
                      >
                        {savingNote ? <Spinner /> : <Send aria-hidden="true" />}
                        {t("保存团队留言", "Save Studio Note")}
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </ScrollArea>
    </div>
  )
}

export function V6StudioWorkbench() {
  const { t, zh, href } = usePortal()
  const { member, can } = useTeamAuth()
  const { projects } = useV6Studio()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const prefersReducedMotion = useReducedMotion()

  const [queueFilter, setQueueFilter] = useState<"all" | "team">("all")
  const [search, setSearch] = useState("")

  const canViewAll = can("orders:view_all")
  const visibleProjects = useMemo(() => {
    const nonDraft = projects.filter((p) => p.status !== "draft")
    const scoped = canViewAll
      ? nonDraft
      : nonDraft.filter(
          (p) =>
            !p.assignedMemberName ||
            p.assignedMemberName === member?.name ||
            p.assignedMemberId === member?.id
        )
    return [...scoped].sort(
      (a, b) =>
        (Date.parse(b.updatedAt || b.createdAt) || 0) -
        (Date.parse(a.updatedAt || a.createdAt) || 0)
    )
  }, [projects, canViewAll, member?.name, member?.id])

  const teamPendingCount = visibleProjects.filter((p) =>
    TEAM_QUEUE_STATUSES.team.includes(p.status)
  ).length

  const requestedId = searchParams.get("project")
  const selectedProject =
    (requestedId
      ? visibleProjects.find((p) => p.id === requestedId)
      : undefined) ??
    visibleProjects.find((p) => TEAM_QUEUE_STATUSES.team.includes(p.status)) ??
    visibleProjects[0]

  const kw = search.trim().toLowerCase()
  const filteredProjects = visibleProjects.filter((proj) => {
    if (queueFilter === "team" && !TEAM_QUEUE_STATUSES.team.includes(proj.status)) {
      return false
    }
    if (!kw) return true
    return (
      proj.title.toLowerCase().includes(kw) ||
      (proj.aboutSnapshot.fullName || "").toLowerCase().includes(kw) ||
      (proj.clientName || "").toLowerCase().includes(kw)
    )
  })

  if (!selectedProject) {
    return (
      <main className="flex min-h-[70dvh] flex-1 items-center justify-center p-6">
        <Empty className="max-w-md border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Clapperboard aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              {t("暂无可处理的视频项目", "No video projects yet")}
            </EmptyTitle>
            <EmptyDescription>
              {t(
                "客户在客户端提交视频需求后，将立即出现在此制作工作台。",
                "Submitted client video projects will appear here immediately."
              )}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </main>
    )
  }

  return (
    <div className="mx-auto grid w-full max-w-[1440px] min-h-0 flex-1 gap-4 px-3 py-3.5 sm:px-6 sm:py-5 xl:h-[calc(100dvh-3.5rem)] xl:max-h-[calc(100dvh-3.5rem)] xl:flex-none xl:grid-cols-[300px_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)] xl:overflow-hidden xl:px-8">
      {/* Left: Studio Project Queue */}
      <aside className="flex max-h-60 min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs xl:max-h-full">
        <div className="flex flex-col gap-2.5 border-b p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              {t("制作队列", "Studio queue")}
            </span>
            <Tabs
              value={queueFilter}
              onValueChange={(v) => setQueueFilter(v as "all" | "team")}
            >
              <TabsList className="h-7 p-0.5">
                <TabsTrigger value="all" className="h-6 px-2 text-[0.6875rem]">
                  {t("全部", "All")} ({visibleProjects.length})
                </TabsTrigger>
                <TabsTrigger value="team" className="h-6 px-2 text-[0.6875rem]">
                  {t("待处理", "Team")}
                  {teamPendingCount > 0 ? ` (${teamPendingCount})` : ""}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <InputGroup className="h-8 bg-muted/40">
            <InputGroupAddon>
              <Search aria-hidden="true" className="size-3.5" />
            </InputGroupAddon>
            <InputGroupInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("搜索项目或客户…", "Filter projects…")}
              className="text-xs"
            />
          </InputGroup>
        </div>

        <ScrollArea className="min-h-0 flex-1">
          <LayoutGroup id="studio-v6-queue">
            <div className="flex flex-col divide-y">
              {filteredProjects.map((proj) => {
                const isSelected = proj.id === selectedProject.id
                return (
                  <button
                    key={proj.id}
                    type="button"
                    aria-current={isSelected ? "page" : undefined}
                    onClick={() =>
                      void navigate(
                        href("admin-workspace", { project: proj.id }),
                        { replace: true }
                      )
                    }
                    className={cn(
                      "relative flex w-full flex-col gap-1.5 px-3.5 py-3 text-left transition-colors duration-200",
                      !isSelected && "hover:bg-muted/50"
                    )}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="studio-v6-queue-active"
                        aria-hidden="true"
                        transition={
                          prefersReducedMotion ? { duration: 0 } : v6SpringTransition
                        }
                        className="pointer-events-none absolute inset-0 z-0 bg-accent/65"
                      >
                        <span className="absolute inset-y-0 left-0 w-0.5 bg-primary" />
                      </motion.span>
                    )}
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="truncate text-[0.6875rem] font-medium text-muted-foreground">
                        {proj.aboutSnapshot.fullName || proj.clientName || "Client"}
                      </span>
                      <V6ProjectStatusBadge status={proj.status} zh={zh} />
                    </div>
                    <span className="relative z-10 truncate text-sm font-medium text-foreground">
                      {proj.title || t("未命名项目", "Untitled")}
                    </span>
                  </button>
                )
              })}
              {filteredProjects.length === 0 && (
                <p className="p-6 text-center text-xs text-muted-foreground">
                  {t("暂无匹配项目", "No matching projects")}
                </p>
              )}
            </div>
          </LayoutGroup>
        </ScrollArea>
      </aside>

      {/* Right: V6 Studio Detail Workbench */}
      <main className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <StudioProjectDetailPanel
          key={selectedProject.id}
          project={selectedProject}
        />
      </main>
    </div>
  )
}
