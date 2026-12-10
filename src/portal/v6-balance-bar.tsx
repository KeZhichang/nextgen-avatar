import { useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router"
import { AnimatePresence, motion } from "motion/react"
import {
  AlertCircle,
  ArrowRight,
  Compass,
  Download,
  Film,
  Inbox,
  Play,
  Plus,
  RefreshCw,
} from "lucide-react"
import { toast } from "sonner"

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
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
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { coverImage, sampleVideo, useDemo, usePortal } from "./demo"
import { downloadOrderFile } from "./files"
import { ActionLink, DataPagination, SmoothHeight } from "./layout"
import { VideoDownloadDisclosureDialog } from "./legal/legal-components"
import {
  AppMorphIcon,
  statusMorphSpring,
  v6BalancePoolMorphIcons,
  v6ProjectStatusMorphIcons,
} from "./morph-icons"
import { V6CreateWizardDialog } from "./v6-create"
import { V6ProjectStatusBadge } from "./v6-project-detail"
import { useV6Studio } from "./v6-store"
import {
  getApprovedDeliveries,
  type EntitlementSummaryMap,
  type VideoProject,
} from "./v6-types"

function presenterBalance({ presenter, trial }: EntitlementSummaryMap) {
  return {
    available: presenter.available + trial.available,
    reserved: presenter.reserved + trial.reserved,
    used: presenter.used + trial.used,
  }
}

/**
 * Refined Editorial Dashboard Home (Pure V6):
 * - Preserves the accepted Workspace rhythm (Greeting -> Balanced 12-col Bento -> Focus Action -> Refined Table -> Delivered Gallery)
 * - Uses 100% official shadcn/ui primitives (Card, Item, Tabs, Table, Badge, Button, Alert, Separator, Empty)
 */
export function V6DashboardHome() {
  const { t, href, zh } = usePortal()
  const { data } = useDemo()
  const {
    entitlementSummary,
    entitlementsError,
    loading,
    refresh,
    projects,
    actionItems,
  } = useV6Studio()
  const [filter, setFilter] = useState("all")
  const [videoPage, setVideoPage] = useState(1)
  const [videoPageSize, setVideoPageSize] = useState(10)
  const [galleryPage, setGalleryPage] = useState(1)
  const [galleryPageSize, setGalleryPageSize] = useState(6)
  const [searchParams, setSearchParams] = useSearchParams()
  const [modalState, setModalState] = useState<{
    open: boolean
    draftId: string | null
    step: number | null
  }>({ open: false, draftId: null, step: null })
  const [downloadTargetProject, setDownloadTargetProject] =
    useState<VideoProject | null>(null)

  const createParamOpen = searchParams.get("create") === "1"
  const createParamDraft = searchParams.get("draft")
  const createParamStepRaw = searchParams.get("step")
  const createParamStep = createParamStepRaw
    ? Number(createParamStepRaw)
    : null

  const dialogOpen = modalState.open || createParamOpen
  const dialogDraftId = createParamOpen
    ? createParamDraft
    : modalState.draftId
  const dialogInitialStep = createParamOpen
    ? createParamStep
    : modalState.step

  function openWizardModal(opts?: { draftId?: string | null; step?: number | null }) {
    setModalState({
      open: true,
      draftId: opts?.draftId ?? null,
      step: opts?.step ?? null,
    })
  }

  function handleWizardOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setModalState({ open: false, draftId: null, step: null })
      if (
        searchParams.has("create") ||
        searchParams.has("draft") ||
        searchParams.has("step")
      ) {
        const nextParams = new URLSearchParams(searchParams)
        nextParams.delete("create")
        nextParams.delete("draft")
        nextParams.delete("step")
        setSearchParams(nextParams, { replace: true })
      }
    }
  }

  const firstName = (data.account.name || "").trim().split(/\s+/)[0] || ""
  const presenter = presenterBalance(entitlementSummary)
  const cinematicAvail = entitlementSummary.cinematic.available

  const activeProjects = useMemo(
    () =>
      [...projects]
        .filter((p) => p.status !== "cancelled")
        .sort(
          (a, b) =>
            (Date.parse(b.updatedAt || b.createdAt) || 0) -
            (Date.parse(a.updatedAt || a.createdAt) || 0)
        ),
    [projects]
  )

  const openV6Action = useMemo(
    () => actionItems.find((item) => item.status === "open"),
    [actionItems]
  )

  const shownProjects = useMemo(
    () =>
      activeProjects.filter((proj) => {
        const done = proj.status === "ready_to_download"
        return filter === "all" ? true : filter === "done" ? done : !done
      }),
    [activeProjects, filter]
  )

  const inProgressCount = activeProjects.filter(
    (p) => p.status !== "ready_to_download"
  ).length
  const pendingActionCount = actionItems.filter(
    (a) => a.status === "open"
  ).length

  const deliveredV6 = activeProjects.filter(
    (p) => p.status === "ready_to_download"
  )
  const deliveredTotal = deliveredV6.length

  const videoTotalPages = Math.max(1, Math.ceil(shownProjects.length / videoPageSize))
  const safeVideoPage = Math.min(Math.max(1, videoPage), videoTotalPages)
  const pagedProjects = shownProjects.slice(
    (safeVideoPage - 1) * videoPageSize,
    safeVideoPage * videoPageSize
  )

  const galleryTotalPages = Math.max(1, Math.ceil(deliveredV6.length / galleryPageSize))
  const safeGalleryPage = Math.min(Math.max(1, galleryPage), galleryTotalPages)
  const pagedDelivered = deliveredV6.slice(
    (safeGalleryPage - 1) * galleryPageSize,
    safeGalleryPage * galleryPageSize
  )

  async function handleDownloadProject(project: VideoProject) {
    const approved = getApprovedDeliveries(project.deliveries)
    const latest = approved[approved.length - 1]
    try {
      await downloadOrderFile(
        latest?.fileId,
        sampleVideo,
        latest?.fileName || `${project.id}.mp4`
      )
      toast.success(t("开始下载成片", "Downloading final video"))
    } catch {
      toast.error(
        t(
          "当前成片暂不可下载，请稍后重试。",
          "This video is temporarily unavailable. Please try again later."
        )
      )
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Page Heading (clean editorial typography, >= 13px above the fold, zero synthetic telemetry dots) */}
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          {firstName
            ? t(
                `欢迎回来，${firstName}`,
                `Welcome back, ${firstName}`
              )
            : t("工作台", "Workspace")}
        </h2>
        <p className="text-[0.8125rem] text-muted-foreground">
          {[
            t(`进行中 ${inProgressCount}`, `${inProgressCount} in progress`),
            ...(pendingActionCount > 0
              ? [
                  t(
                    `待确认 ${pendingActionCount}`,
                    `${pendingActionCount} action required`
                  ),
                ]
              : []),
            t(`已交付 ${deliveredTotal}`, `${deliveredTotal} delivered`),
          ].join(" · ")}
        </p>
      </div>

      {/* 2. Start a New Video Banner (clean architectural charcoal Card — zero decorative photos/doodles, single primary CTA) */}
      <Card className="bg-brand-navy py-0 text-brand-navy-foreground shadow-xs ring-1 ring-black/10">
        <CardContent className="flex flex-col justify-between gap-4 px-6 py-5 sm:flex-row sm:items-center sm:px-7 sm:py-6">
          <h3 className="text-lg font-semibold tracking-tight text-white">
            {t("开始新视频", "Start a New Video")}
          </h3>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              size="lg"
              variant="outline"
              asChild
              className="w-fit shrink-0 border-white/25 bg-white/10 px-4 text-white hover:bg-white/20 hover:text-white"
            >
              <Link to={href("content-planner")}>
                <Compass data-icon="inline-start" aria-hidden="true" />
                {t("AI 内容策划", "AI Content Planner")}
              </Link>
            </Button>
            <Button
              size="lg"
              variant="secondary"
              className="w-fit shrink-0 bg-white px-4 font-semibold text-[#181818] shadow-xs hover:bg-white/90"
              onClick={() => openWizardModal()}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              {t("新建视频", "New Video")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 3. Independent Video Balance SectionCards (shadcn dashboard-01 pattern, >= 13px above the fold, morphicons for active/empty states) */}
      {entitlementsError ? (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertTitle>
            {t("视频权益余额加载失败", "Unable to load video balance")}
          </AlertTitle>
          <AlertDescription>
            {t(
              "暂时无法读取您的剩余额度，请点击重试刷新。",
              "We couldn't load your current balance right now. Please retry."
            )}
          </AlertDescription>
          <AlertAction>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void refresh()}
              disabled={loading}
            >
              <RefreshCw
                data-icon="inline-start"
                className={loading ? "animate-spin" : undefined}
                aria-hidden="true"
              />
              {t("重试", "Retry")}
            </Button>
          </AlertAction>
        </Alert>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Card className="@container/card shadow-xs">
            <CardHeader>
              <CardDescription className="flex items-center gap-1.5 text-[0.8125rem]">
                <AppMorphIcon
                  icon={
                    presenter.available > 0
                      ? v6BalancePoolMorphIcons.presenter.active
                      : v6BalancePoolMorphIcons.presenter.idle
                  }
                  spring={statusMorphSpring}
                  size={14}
                  strokeWidth={1.9}
                  className="size-3.5 shrink-0"
                />
                {t("AI 标准口播", "AI Presenter")}
              </CardDescription>
              <CardTitle className="font-mono text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
                {presenter.available}
              </CardTitle>
              <CardAction>
                <Button variant="outline" size="xs" asChild>
                  <Link to={href("checkout", { plan: "presenter-4" })}>
                    {t("购买额度", "Buy credits")}
                  </Link>
                </Button>
              </CardAction>
            </CardHeader>
            <CardFooter className="flex-wrap justify-between gap-2 text-[0.8125rem] text-muted-foreground">
              <span>
                {t(
                  `预留 ${presenter.reserved} · 已交付 ${presenter.used}`,
                  `Reserved ${presenter.reserved} · Used ${presenter.used}`
                )}
              </span>
            </CardFooter>
          </Card>

          <Card className="@container/card shadow-xs">
            <CardHeader>
              <CardDescription className="flex items-center gap-1.5 text-[0.8125rem]">
                <AppMorphIcon
                  icon={
                    cinematicAvail > 0
                      ? v6BalancePoolMorphIcons.cinematic.active
                      : v6BalancePoolMorphIcons.cinematic.idle
                  }
                  spring={statusMorphSpring}
                  size={14}
                  strokeWidth={1.9}
                  className="size-3.5 shrink-0"
                />
                {t("AI 电影口播", "AI Cinematic")}
              </CardDescription>
              <CardTitle className="font-mono text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
                {cinematicAvail}
              </CardTitle>
              <CardAction>
                <Button variant="outline" size="xs" asChild>
                  <Link to={href("checkout", { plan: "cinematic-4" })}>
                    {t("购买额度", "Buy credits")}
                  </Link>
                </Button>
              </CardAction>
            </CardHeader>
            <CardFooter className="flex-wrap justify-between gap-2 text-[0.8125rem] text-muted-foreground">
              <span>
                {t(
                  `预留 ${entitlementSummary.cinematic.reserved} · 已交付 ${entitlementSummary.cinematic.used}`,
                  `Reserved ${entitlementSummary.cinematic.reserved} · Used ${entitlementSummary.cinematic.used}`
                )}
              </span>
            </CardFooter>
          </Card>

        </div>
      )}

      {/* 4. Subtle Single-Row Context Action Bar (only shown when client action is needed) */}
      {openV6Action ? (
        <Item variant="outline" className="bg-card px-5 py-4 shadow-xs">
          <ItemMedia
            variant="icon"
            className="rounded-lg border bg-accent/60 p-2 text-foreground"
          >
            <AppMorphIcon
              icon={
                openV6Action.actionType === "identity_selection"
                  ? v6ProjectStatusMorphIcons.awaiting_identity
                  : openV6Action.actionType === "script_approval"
                    ? v6ProjectStatusMorphIcons.awaiting_script
                    : openV6Action.actionType === "missing_info"
                      ? v6ProjectStatusMorphIcons.action_required_info
                      : v6ProjectStatusMorphIcons.payment_required
              }
              spring={statusMorphSpring}
              size={16}
              strokeWidth={1.9}
              className="size-4"
            />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>
              <span>{openV6Action.actionType === "identity_selection"
                ? t("挑选并确认定妆照", "Choose and confirm your look photo")
                : zh ? openV6Action.titleZh : openV6Action.titleEn}</span>
            </ItemTitle>
            <ItemDescription className="text-[0.8125rem]">
              {openV6Action.actionType === "identity_selection"
                ? t("团队已准备好 6 张定妆照，请挑选 1 张确认，视频将基于所选照片制作。", "The team has prepared 6 look photos. Choose 1 to confirm; your video will be based on that photo.")
                : zh ? openV6Action.instructionsZh : openV6Action.instructionsEn}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button size="sm" asChild>
              <Link
                to={href("video-review", { project: openV6Action.projectId })}
              >
                {openV6Action.actionType === "identity_selection"
                  ? t("去选形象", "Choose avatar")
                  : openV6Action.actionType === "script_approval"
                    ? t("去审台词", "Review script")
                    : openV6Action.actionType === "missing_info"
                      ? t("补充资料", "Add details")
                      : t("去付款", "Pay now")}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </ItemActions>
        </Item>
      ) : null}

      {/* 4. Refined Videos Table */}
      <Card className="gap-0 overflow-hidden py-0 shadow-xs">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base font-semibold">
              <h3>{t("我的视频项目", "Your videos")}</h3>
            </CardTitle>
            <Badge
              variant="secondary"
              className="font-mono text-[0.6875rem] tabular-nums"
            >
              {activeProjects.length}
            </Badge>
          </div>
          <Tabs
            value={filter}
            onValueChange={(nextFilter) => {
              setFilter(nextFilter)
              setVideoPage(1)
            }}
          >
            <TabsList>
              <TabsTrigger value="all" className="text-xs">
                {t("全部", "All")}
              </TabsTrigger>
              <TabsTrigger value="open" className="text-xs">
                {t("进行中", "In progress")}
              </TabsTrigger>
              <TabsTrigger value="done" className="text-xs">
                {t("已完成", "Completed")}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>

        <CardContent className="p-0">
          <SmoothHeight>
            <Table className="min-w-[640px] table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[50%] px-6">
                    {t("视频", "Video")}
                  </TableHead>
                  <TableHead className="w-[26%]">
                    {t("状态", "Status")}
                  </TableHead>
                  <TableHead className="w-[24%] px-6 text-right">
                    {t("操作", "Action")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <AnimatePresence initial={false}>
                  {pagedProjects.length > 0 ? (
                    pagedProjects.map((proj) => {
                      const styleLabel = proj.isTrial
                        ? t("尝鲜体验 · AI 标准口播", "Trial · AI Presenter")
                        : proj.videoStyle === "cinematic"
                          ? t("AI 电影口播", "AI Cinematic")
                          : t("AI 标准口播", "AI Presenter")
                      const approvedDeliveries = getApprovedDeliveries(
                        proj.deliveries
                      )
                      const latestDelivery =
                        approvedDeliveries[approvedDeliveries.length - 1]
                      return (
                        <motion.tr
                          key={proj.id}
                          data-slot="table-row"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{
                            duration: 0.18,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="border-b transition-colors hover:bg-muted/50"
                        >
                          <TableCell className="overflow-hidden px-6 py-3.5">
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <span className="truncate text-sm font-medium text-foreground">
                                {proj.title || t("未命名草稿", "Untitled draft")}
                              </span>
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                <span>{styleLabel}</span>
                                <span>·</span>
                                <span>{proj.contentSpec.durationSeconds}s</span>
                                <span>·</span>
                                <span>{proj.contentSpec.aspectRatio}</span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-2">
                              <V6ProjectStatusBadge
                                status={proj.status}
                                zh={zh}
                              />
                              {latestDelivery && (
                                <Badge
                                  variant="outline"
                                  className="h-5 px-1.5 font-mono text-[0.625rem] font-normal text-muted-foreground uppercase"
                                >
                                  {latestDelivery.versionCode}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="px-6">
                            <div className="flex justify-end gap-2">
                              {proj.status === "ready_to_download" ? (
                                <>
                                  <ActionLink
                                    size="sm"
                                    variant="ghost"
                                    to={href("video-review", {
                                      project: proj.id,
                                    })}
                                  >
                                    {t("查看", "Watch")}
                                  </ActionLink>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      void handleDownloadProject(proj)
                                    }
                                  >
                                    <Download
                                      data-icon="inline-start"
                                      aria-hidden="true"
                                    />
                                    {t("下载", "Download")}
                                  </Button>
                                </>
                              ) : proj.status === "draft" ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    openWizardModal({ draftId: proj.id })
                                  }
                                >
                                  {t("继续编辑", "Resume")}
                                </Button>
                              ) : (
                                <ActionLink
                                  size="sm"
                                  variant={
                                    proj.status === "awaiting_identity" ||
                                    proj.status === "awaiting_script" ||
                                    proj.status === "action_required_info"
                                      ? "default"
                                      : "ghost"
                                  }
                                  to={href("video-review", {
                                    project: proj.id,
                                  })}
                                >
                                  {proj.status === "awaiting_identity"
                                    ? t("去选形象", "Choose avatar")
                                    : proj.status === "awaiting_script"
                                      ? t("去审台词", "Review script")
                                      : proj.status === "action_required_info"
                                        ? t("补充资料", "Add details")
                                        : t("查看进度", "View")}
                                </ActionLink>
                              )}
                            </div>
                          </TableCell>
                        </motion.tr>
                      )
                    })
                  ) : (
                    <motion.tr
                      key="videos-empty"
                      data-slot="table-row"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{
                        duration: 0.18,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="border-b hover:bg-transparent"
                    >
                      <TableCell colSpan={3} className="p-0">
                        <Empty className="py-12">
                          <EmptyHeader>
                            <EmptyMedia variant="icon">
                              <Inbox aria-hidden="true" />
                            </EmptyMedia>
                            <EmptyTitle>
                              {t("暂无符合条件的视频", "No matching videos")}
                            </EmptyTitle>
                            <EmptyDescription>
                              {t(
                                "切换上方筛选，或新建一条视频。",
                                "Change the filter above or create a new video."
                              )}
                            </EmptyDescription>
                          </EmptyHeader>
                          <EmptyContent>
                            <Button size="sm" onClick={() => openWizardModal()}>
                              <Plus
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              {t("新建视频", "New video")}
                            </Button>
                          </EmptyContent>
                        </Empty>
                      </TableCell>
                    </motion.tr>
                  )}
                </AnimatePresence>
              </TableBody>
            </Table>
            {shownProjects.length > 0 && (
              <DataPagination
                page={safeVideoPage}
                pageSize={videoPageSize}
                total={shownProjects.length}
                onPageChange={setVideoPage}
                onPageSizeChange={(nextSize) => {
                  setVideoPageSize(nextSize)
                  setVideoPage(1)
                }}
              />
            )}
          </SmoothHeight>
        </CardContent>
      </Card>

      {/* 5. Clean Delivered Videos Gallery */}
      {deliveredV6.length > 0 && (
        <section className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Film
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold text-foreground">
                {t("已交付成片", "Delivered videos")}
              </h3>
              <Badge
                variant="secondary"
                className="font-mono text-[0.6875rem] tabular-nums"
              >
                {deliveredTotal}
              </Badge>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pagedDelivered.map((proj) => (
              <Card
                key={`del-v6-${proj.id}`}
                className="group gap-0 overflow-hidden py-0 shadow-xs transition-shadow hover:shadow-md"
              >
                <Link
                  to={href("video-review", { project: proj.id })}
                  aria-label={t("观看成片", "Watch delivery")}
                  className="relative block aspect-video w-full overflow-hidden bg-brand-navy"
                >
                  <img
                    className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    src={coverImage}
                    alt={proj.title}
                  />
                  <div className="absolute inset-0 bg-brand-navy/0 transition-colors duration-200 group-hover:bg-brand-navy/20" />
                  <Badge
                    variant="outline"
                    className="pointer-events-none absolute top-2.5 left-2.5 border-white/15 bg-brand-navy/75 font-mono text-[0.625rem] font-medium text-white backdrop-blur-xs"
                  >
                    {proj.contentSpec.aspectRatio}
                  </Badge>
                  <span
                    aria-hidden="true"
                    className="absolute right-3 bottom-3 flex size-9 items-center justify-center rounded-full bg-brand-navy/85 text-white shadow-sm backdrop-blur-xs transition-transform group-hover:scale-105"
                  >
                    <Play className="size-3.5 fill-current" />
                  </span>
                </Link>
                <CardContent className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm font-medium text-foreground">
                      {proj.title}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {proj.videoStyle === "cinematic"
                        ? t("AI 电影口播", "AI Cinematic")
                        : t("AI 标准口播", "AI Presenter")}{" "}
                      · {proj.contentSpec.durationSeconds}s
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => setDownloadTargetProject(proj)}
                  >
                    <Download data-icon="inline-start" aria-hidden="true" />
                    {t("下载", "Download")}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
          {deliveredV6.length > galleryPageSize && (
            <DataPagination
              page={safeGalleryPage}
              pageSize={galleryPageSize}
              total={deliveredV6.length}
              onPageChange={setGalleryPage}
              pageSizeOptions={[6, 12, 24]}
              onPageSizeChange={(nextSize) => {
                setGalleryPageSize(nextSize)
                setGalleryPage(1)
              }}
              className="rounded-xl border bg-card"
            />
          )}
        </section>
      )}

      <VideoDownloadDisclosureDialog
        open={Boolean(downloadTargetProject)}
        onOpenChange={(open) => {
          if (!open) setDownloadTargetProject(null)
        }}
        videoTitle={downloadTargetProject?.title || "Delivered Video"}
        projectId={downloadTargetProject?.id || ""}
        onConfirmDownload={() => {
          if (downloadTargetProject) {
            return handleDownloadProject(downloadTargetProject)
          }
        }}
      />

      <V6CreateWizardDialog
        open={dialogOpen}
        onOpenChange={handleWizardOpenChange}
        initialDraftId={dialogDraftId}
        initialStep={dialogInitialStep}
      />
    </div>
  )
}

/**
 * Compact shadcn Card inserted above the existing Billing & Invoices table.
 */
export function V6BillingBalanceSummary() {
  const { t, href } = usePortal()
  const { entitlementSummary, entitlementsError, refresh } = useV6Studio()

  if (entitlementsError) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertTitle>
          {t("权益余额读取失败", "Failed to load entitlements")}
        </AlertTitle>
        <AlertDescription>
          {t("请点击重试以刷新最新余额。", "Retry to refresh your balances.")}
        </AlertDescription>
        <AlertAction>
          <Button size="sm" variant="outline" onClick={() => void refresh()}>
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            {t("重试", "Retry")}
          </Button>
        </AlertAction>
      </Alert>
    )
  }

  const pools = [
    {
      key: "presenter" as const,
      morph: v6BalancePoolMorphIcons.presenter,
      label: t("AI 标准口播", "AI Presenter"),
      slot: presenterBalance(entitlementSummary),
      plan: "presenter-4",
    },
    {
      key: "cinematic" as const,
      morph: v6BalancePoolMorphIcons.cinematic,
      label: t("AI 电影口播", "AI Cinematic"),
      slot: entitlementSummary.cinematic,
      plan: "cinematic-4",
    },
  ]

  return (
    <Card size="sm" className="shadow-xs">
      <CardHeader className="border-b">
        <CardTitle>{t("视频额度", "Video Credits")}</CardTitle>
        <CardAction>
          <Button size="sm" variant="outline" asChild>
            <Link to={href("checkout")}>
              {t("购买额度", "Buy credits")}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {pools.map(({ key, morph, label, slot, plan }) => (
            <Item key={key} variant="muted" size="sm">
              <ItemMedia variant="icon">
                <AppMorphIcon
                  icon={slot.available > 0 ? morph.active : morph.idle}
                  spring={statusMorphSpring}
                  size={15}
                  className="size-4"
                />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{label}</ItemTitle>
                <ItemDescription className="font-mono text-xs">
                  {t(
                    `可用 ${slot.available} · 预留 ${slot.reserved} · 已用 ${slot.used}`,
                    `Avail ${slot.available} · Res ${slot.reserved} · Used ${slot.used}`
                  )}
                </ItemDescription>
              </ItemContent>
              {slot.available === 0 && (
                <ItemActions>
                  <Button size="xs" variant="outline" asChild>
                    <Link to={href("checkout", { plan })}>
                      {t("补购", "Buy")}
                    </Link>
                  </Button>
                </ItemActions>
              )}
            </Item>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
