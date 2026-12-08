import { useEffect, useMemo, useState } from "react"
import { LayoutGroup, motion } from "motion/react"
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  Clock,
  Download,
  FileText,
  Film,
  Maximize2,
  PenLine,
  Plus,
  RefreshCw,
  Send,
  Upload,
  UserCheck,
  X,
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
import { Checkbox } from "@/components/ui/checkbox"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadItem,
  FileUploadItemDelete,
  FileUploadItemMetadata,
  FileUploadItemPreview,
  FileUploadList,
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
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperList,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from "@/components/ui/stepper"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { sampleVideo, useDemo, usePortal } from "./demo"
import { downloadOrderFile, resolveFileSource, uploadProjectFiles } from "./files"
import {
  AppMorphIcon,
  statusMorphSpring,
  v6PhotoSlotMorphIcons,
  v6ProjectStatusMorphIcons,
} from "./morph-icons"
import { useV6Studio } from "./v6-store"
import {
  formatSpokenLanguageLabel,
  getCreativeBriefLabels,
  V6_IDENTITY_CONFIRM_REMINDER,
  V6_STATUS_META,
  v6SpringTransition,
  type AvatarCandidateImage,
  type AvatarCandidateSet,
  type CandidateCategory,
  type ProjectActionItem,
  type ProjectDeliveryVersion,
  type ProjectNote,
  type UploadedMediaRef,
  type VideoProject,
  type VideoProjectStatus,
} from "./v6-types"

const V6_BADGE_TONE: Record<VideoProjectStatus, string> = {
  draft: "border-border bg-muted/60 text-muted-foreground",
  payment_required: "border-amber-200 bg-amber-50 text-amber-800",
  submitted: "border-border bg-secondary text-foreground",
  action_required_info: "border-amber-300 bg-amber-50 text-amber-900",
  preparing_avatar: "border-border bg-accent/70 text-foreground",
  awaiting_identity: "border-amber-300 bg-amber-50 text-amber-900",
  awaiting_script: "border-amber-300 bg-amber-50 text-amber-900",
  in_production: "border-foreground/15 bg-foreground/8 text-foreground",
  ready_to_download: "border-emerald-200 bg-emerald-50 text-emerald-700",
  revision_in_progress: "border-amber-200 bg-amber-50/75 text-amber-800",
  cancelled: "border-border bg-muted/40 text-muted-foreground line-through",
}

export function V6ProjectStatusBadge({
  status,
  zh,
}: {
  status: VideoProjectStatus
  zh: boolean
}) {
  const meta = V6_STATUS_META[status]
  return (
    <Badge
      variant="outline"
      className={cn("gap-1.5 text-xs font-medium", V6_BADGE_TONE[status])}
    >
      <AppMorphIcon
        icon={v6ProjectStatusMorphIcons[status]}
        spring={statusMorphSpring}
        size={13}
        strokeWidth={2}
        className="size-3.5 shrink-0"
      />
      {zh ? meta.zh : meta.en}
    </Badge>
  )
}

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

function ResolvedMediaImage({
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

function formatEstimatedDelivery(value: string, zh: boolean): string {
  const trimmed = value.trim()
  if (!trimmed) return ""
  if (
    zh &&
    trimmed.toLowerCase() === "within 48h after identity confirmation"
  ) {
    return "形象确认后 48 小时内交付"
  }
  if (
    !zh &&
    trimmed === "形象确认后 48 小时内交付"
  ) {
    return "Within 48h after identity confirmation"
  }
  return trimmed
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

const IDENTITY_CATEGORIES: ReadonlyArray<{
  id: CandidateCategory
  titleZh: string
  titleEn: string
  shortZh: string
  shortEn: string
}> = [
  {
    id: "front",
    titleZh: "正脸特写",
    titleEn: "Front-facing Close-Up",
    shortZh: "正脸特写",
    shortEn: "Front Close-Up",
  },
  {
    id: "side",
    titleZh: "侧脸视角",
    titleEn: "Side Profile",
    shortZh: "侧脸",
    shortEn: "Side Profile",
  },
  {
    id: "half",
    titleZh: "半身视角",
    titleEn: "Half-Body",
    shortZh: "半身",
    shortEn: "Half-Body",
  },
]

const NOTE_STAGE_LABEL: Record<
  ProjectNote["stage"],
  { zh: string; en: string }
> = {
  brief: { zh: "需求说明", en: "Brief" },
  identity: { zh: "人物确认", en: "Identity" },
  production: { zh: "制作进度", en: "Production" },
  revision: { zh: "修改意见", en: "Revision" },
  delivery: { zh: "成片交付", en: "Delivery" },
  general: { zh: "项目留言", en: "General" },
}

function defaultNoteStageForStatus(
  status: VideoProjectStatus
): ProjectNote["stage"] {
  if (status === "awaiting_identity" || status === "preparing_avatar") {
    return "identity"
  }
  if (status === "revision_in_progress") return "revision"
  if (status === "ready_to_download") return "delivery"
  if (status === "in_production") return "production"
  return "brief"
}

// ============================================================================
// 1. Real Status Milestone Bar (No fake progress % or countdowns)
// ============================================================================
function V6StatusTimeline({ project }: { project: VideoProject }) {
  const { t, zh } = usePortal()

  const milestones = useMemo(() => {
    const base: Array<{ id: string; zh: string; en: string }> = [
      { id: "submitted", zh: "已提交需求", en: "Request submitted" },
    ]
    if (!project.usesExistingAvatar) {
      base.push(
        { id: "preparing_avatar", zh: "准备人物候选图", en: "Preparing avatar" },
        { id: "awaiting_identity", zh: "三类人物确认", en: "Choose identity" }
      )
    }
    base.push(
      { id: "in_production", zh: "正式制作中", en: "In production" },
      { id: "ready_to_download", zh: "成片已交付", en: "Ready to download" }
    )
    return base
  }, [project.usesExistingAvatar])

  const activeMilestoneId = useMemo(() => {
    switch (project.status) {
      case "draft":
      case "payment_required":
      case "submitted":
      case "action_required_info":
        return "submitted"
      case "preparing_avatar":
        return project.usesExistingAvatar ? "submitted" : "preparing_avatar"
      case "awaiting_identity":
        return project.usesExistingAvatar ? "submitted" : "awaiting_identity"
      case "awaiting_script":
        return project.usesExistingAvatar ? "submitted" : "awaiting_identity"
      case "in_production":
      case "revision_in_progress":
        return "in_production"
      case "ready_to_download":
        return "ready_to_download"
      default:
        return "submitted"
    }
  }, [project.status, project.usesExistingAvatar])

  const activeIdx = Math.max(
    0,
    milestones.findIndex((m) => m.id === activeMilestoneId)
  )

  return (
    <Card size="sm">
      <CardHeader className="border-b">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <CardTitle>
              {project.status === "in_production"
                ? t("正在为您制作这条视频。", "We're creating your video.")
                : project.status === "ready_to_download"
                  ? t("您的视频已制作完成。", "Your video is ready.")
                  : project.status === "awaiting_identity"
                    ? t("请挑选并确认您的专属数字人形象。", "Choose your digital identity.")
                    : project.status === "revision_in_progress"
                      ? t("团队正在根据您的意见制作修改版。", "Revision in progress.")
                      : t("制作进度", "Production timeline")}
            </CardTitle>
            <CardDescription className="text-xs">
              {project.status === "in_production"
                ? t(
                    "您的数字人形象已确认，制作团队正在按需求完成最终成片。",
                    "Your avatar is confirmed. Our production team is bringing your video to life."
                  )
                : project.status === "ready_to_download"
                  ? t(
                      "支持随时在线观看与下载原文件；如需微调，可直接在下方提交修改意见。",
                      "Made for you. Watch online, download the original file, or request a revision below."
                    )
                  : project.usesExistingAvatar
                    ? t(
                        "已复用您账户内已确认的数字人资产，无需重新挑选人物。",
                        "Using your confirmed digital avatar — identity selection skipped."
                      )
                    : t(
                        "每个关键环节完成后都会同步站内与邮件通知，您无需停留在此页面等待。",
                        "We'll notify you by email and in-portal as each milestone completes."
                      )}
            </CardDescription>
          </div>
          {project.estimatedDeliveryDate && (
            <Badge
              variant="outline"
              className="gap-1.5 bg-muted/40 text-xs font-medium"
            >
              <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
              {t("预计交付：", "Est. delivery: ")}
              {formatEstimatedDelivery(project.estimatedDeliveryDate, zh)}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        <Stepper value={activeMilestoneId} className="gap-0">
          <StepperList className="w-full gap-1 sm:gap-2">
            {milestones.map((ms, idx) => {
              const completed =
                idx < activeIdx ||
                (project.status === "ready_to_download" &&
                  idx === milestones.length - 1)
              return (
                <StepperItem
                  key={ms.id}
                  value={ms.id}
                  completed={completed}
                  className="not-last:flex-1"
                >
                  <StepperTrigger
                    type="button"
                    className="pointer-events-none gap-1.5 px-0.5 py-0.5"
                    tabIndex={-1}
                  >
                    <StepperIndicator className="size-5 border text-[0.6875rem] font-mono">
                      {completed ? (
                        <Check className="size-3" aria-hidden="true" />
                      ) : (
                        idx + 1
                      )}
                    </StepperIndicator>
                    <StepperTitle className="hidden text-xs font-medium whitespace-nowrap md:inline">
                      {zh ? ms.zh : ms.en}
                    </StepperTitle>
                  </StepperTrigger>
                  {idx < milestones.length - 1 && (
                    <StepperSeparator className="mx-0.5 sm:mx-1" />
                  )}
                </StepperItem>
              )
            })}
          </StepperList>
        </Stepper>
      </CardContent>
    </Card>
  )
}

// ============================================================================
// 2. 18-Choose-3 Digital Identity Confirmation (Tabs + Lightbox + Confirm)
// ============================================================================
function V6IdentitySelectionCard({
  project,
  candidateSets,
}: {
  project: VideoProject
  candidateSets: AvatarCandidateSet[]
}) {
  const { t, zh } = usePortal()
  const {
    selectCandidateImage,
    requestCandidateReplacement,
    confirmDigitalIdentity,
  } = useV6Studio()

  const [activeCategory, setActiveCategory] =
    useState<CandidateCategory>("front")
  const [lightbox, setLightbox] = useState<{
    set: AvatarCandidateSet
    image: AvatarCandidateImage
  } | null>(null)
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [replaceNote, setReplaceNote] = useState("")
  const [submittingReplace, setSubmittingReplace] = useState(false)
  const [approveScriptToo, setApproveScriptToo] = useState(true)
  const [confirming, setConfirming] = useState(false)

  const latestByCategory = useMemo(() => {
    const map: Partial<Record<CandidateCategory, AvatarCandidateSet>> = {}
    for (const cat of IDENTITY_CATEGORIES) {
      const sets = candidateSets
        .filter((s) => s.projectId === project.id && s.category === cat.id && s.isPublished)
        .sort((a, b) => b.roundNumber - a.roundNumber)
      if (sets[0]) map[cat.id] = sets[0]
    }
    return map
  }, [candidateSets, project.id])

  const selectedCount = IDENTITY_CATEGORIES.reduce(
    (acc, cat) => acc + (latestByCategory[cat.id]?.selectedImageId ? 1 : 0),
    0
  )
  const allSelected = selectedCount === 3
  const needsScriptApproval =
    !project.scriptApprovedAt &&
    project.contentSpec.entryMode !== "own_script" &&
    Boolean(project.approvedScriptText)

  const currentSet = latestByCategory[activeCategory]

  async function handleSelect(set: AvatarCandidateSet, imageId: string) {
    const ok = await selectCandidateImage(set.id, imageId)
    if (!ok) {
      toast.error(t("保存选择失败，请重试", "Could not save selection"))
    }
  }

  async function handleRequestReplacement() {
    if (!replaceNote.trim()) {
      toast.error(
        t("请说明希望调整的方向或细节。", "Please describe what you'd like adjusted.")
      )
      return
    }
    setSubmittingReplace(true)
    try {
      const ok = await requestCandidateReplacement(
        project.id,
        activeCategory,
        replaceNote.trim()
      )
      if (ok) {
        toast.success(
          t(
            "已提交本组重新出图请求，其他已选视角将为您保留。",
            "New options requested for this view. Your other selections are preserved."
          )
        )
        setReplaceNote("")
        setReplaceOpen(false)
      } else {
        toast.error(t("提交失败，请稍后重试", "Failed to submit request"))
      }
    } finally {
      setSubmittingReplace(false)
    }
  }

  async function handleConfirmIdentity() {
    if (!allSelected) {
      toast.error(
        t(
          "请先在正脸特写、侧脸与半身三组中各选择 1 张。",
          "Please pick one option in each of the three views first."
        )
      )
      return
    }
    setConfirming(true)
    try {
      const res = await confirmDigitalIdentity({
        projectId: project.id,
        approveScriptToo: needsScriptApproval ? approveScriptToo : false,
      })
      if (res.ok) {
        toast.success(
          t(
            "数字人形象已确认，项目已进入制作流程。",
            "Digital identity confirmed. Your video is moving into production."
          )
        )
      } else {
        toast.error(
          t("确认未能完成，请检查三组选择后重试。", "Could not confirm selection. Please try again.")
        )
      }
    } finally {
      setConfirming(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <CardTitle className="text-base">
                {t("挑选您的专属数字人形象（三组各六选一）", "Choose your digital identity.")}
              </CardTitle>
              <CardDescription className="text-xs">
                {t(
                  "请在正脸特写、侧脸、半身三个视角中各选出 1 张最满意的形象；切换标签页不会丢失已选内容。",
                  "Choose one image from each category to complete your reusable avatar."
                )}
              </CardDescription>
            </div>
            <Badge
              variant={allSelected ? "default" : "secondary"}
              className="gap-1.5 font-mono text-xs tabular-nums"
            >
              <AppMorphIcon
                icon={
                  allSelected
                    ? v6PhotoSlotMorphIcons.active
                    : v6PhotoSlotMorphIcons.idle
                }
                spring={statusMorphSpring}
                size={13}
                className="size-3.5"
              />
              {t(`已选 ${selectedCount} / 3 组`, `${selectedCount} / 3 selected`)}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4 pt-4">
          <Tabs
            value={activeCategory}
            onValueChange={(v) => {
              setActiveCategory(v as CandidateCategory)
              setReplaceOpen(false)
            }}
          >
            <TabsList className="w-full">
              {IDENTITY_CATEGORIES.map((cat) => {
                const chosen = Boolean(latestByCategory[cat.id]?.selectedImageId)
                return (
                  <TabsTrigger
                    key={cat.id}
                    value={cat.id}
                    className="flex-1 gap-1.5 text-xs"
                  >
                    <AppMorphIcon
                      icon={
                        chosen
                          ? v6PhotoSlotMorphIcons.active
                          : v6PhotoSlotMorphIcons.idle
                      }
                      spring={statusMorphSpring}
                      size={13}
                      className={cn(
                        "size-3.5",
                        chosen ? "text-emerald-600" : "text-muted-foreground"
                      )}
                    />
                    <span className="truncate">
                      {zh ? cat.titleZh : cat.shortEn}
                    </span>
                  </TabsTrigger>
                )
              })}
            </TabsList>

            {IDENTITY_CATEGORIES.map((cat) => {
              const set = latestByCategory[cat.id]
              return (
                <TabsContent key={cat.id} value={cat.id} className="mt-4">
                  {set && set.images.length > 0 ? (
                    <div className="flex flex-col gap-4">
                      {set.replacementRequested && (
                        <Alert>
                          <RefreshCw aria-hidden="true" />
                          <AlertTitle>
                            {t("已申请重新提供本组候选图", "New options requested for this view")}
                          </AlertTitle>
                          <AlertDescription className="text-xs">
                            {set.replacementNote ||
                              t(
                                "团队正在为您重新准备本组候选图，其他已选视角已为您保留。",
                                "Our team is preparing new options for this category."
                              )}
                          </AlertDescription>
                        </Alert>
                      )}

                      <LayoutGroup id={`identity-grid-${project.id}-${cat.id}`}>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                          {set.images.map((img, idx) => {
                            const selected = set.selectedImageId === img.id
                            return (
                              <div
                                key={img.id}
                                role="radio"
                                tabIndex={0}
                                aria-checked={selected}
                                onClick={() => void handleSelect(set, img.id)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault()
                                    void handleSelect(set, img.id)
                                  }
                                }}
                                className={cn(
                                  "group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card p-1.5 text-left transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                                  selected
                                    ? "z-10 border-transparent"
                                    : "z-0 border-border hover:border-foreground/25"
                                )}
                              >
                                {selected && (
                                  <motion.span
                                    layoutId={`identity-selected-${cat.id}`}
                                    layoutDependency={set.selectedImageId}
                                    aria-hidden="true"
                                    transition={v6SpringTransition}
                                    className="pointer-events-none absolute inset-0 z-0 rounded-xl border border-foreground/30 bg-accent/55 shadow-xs"
                                  />
                                )}
                                <div className="relative z-10 aspect-[4/5] w-full overflow-hidden rounded-lg bg-muted/40">
                                  <ResolvedMediaImage
                                    fileId={img.fileId}
                                    alt={`${zh ? cat.titleZh : cat.titleEn} #${idx + 1}`}
                                    className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                                  />
                                  <Button
                                    type="button"
                                    size="icon-xs"
                                    variant="secondary"
                                    aria-label={t("放大查看细节", "Inspect full size")}
                                    className="absolute top-2 right-2 bg-card/90 opacity-90 shadow-xs backdrop-blur-xs hover:bg-card"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setLightbox({ set, image: img })
                                    }}
                                  >
                                    <Maximize2 aria-hidden="true" />
                                  </Button>
                                  {selected && (
                                    <Badge className="absolute bottom-2 left-2 gap-1 shadow-xs">
                                      <Check className="size-3" aria-hidden="true" />
                                      {t("已选", "Selected")}
                                    </Badge>
                                  )}
                                </div>
                                <div className="relative z-10 flex items-center justify-between px-1 pt-1.5 text-xs">
                                  <span className="font-mono text-[0.6875rem] text-muted-foreground">
                                    #{idx + 1}
                                  </span>
                                  <span
                                    className={cn(
                                      "font-medium",
                                      selected
                                        ? "text-foreground"
                                        : "text-muted-foreground"
                                    )}
                                  >
                                    {selected
                                      ? t("当前选用", "Chosen")
                                      : t("点击选择", "Select")}
                                  </span>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </LayoutGroup>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                      {t(
                        "制作团队正在准备本组 6 张候选图，全部完成后将第一时间通知您。",
                        "Our team is preparing 6 options for this view."
                      )}
                    </div>
                  )}
                </TabsContent>
              )
            })}
          </Tabs>

          {/* Per-category Request New Options */}
          {currentSet && (
            <Collapsible open={replaceOpen} onOpenChange={setReplaceOpen}>
              <div className="flex items-center justify-between border-t pt-3">
                <span className="text-xs text-muted-foreground">
                  {t(
                    "对当前这一组都不满意？可仅申请重做本组，不影响其他已选视角。",
                    "Not happy with this view? Request new options for this category only."
                  )}
                </span>
                <CollapsibleTrigger asChild>
                  <Button type="button" size="xs" variant="ghost">
                    <RefreshCw data-icon="inline-start" aria-hidden="true" />
                    {t("申请本组换图", "Request New Options")}
                    <ChevronDown
                      data-icon="inline-end"
                      aria-hidden="true"
                      className={cn(
                        "transition-transform duration-200",
                        replaceOpen && "rotate-180"
                      )}
                    />
                  </Button>
                </CollapsibleTrigger>
              </div>
              <CollapsibleContent className="-mx-1">
                <div className="flex flex-col gap-2.5 px-1 pt-3 pb-1.5">
                  <InputGroup>
                    <InputGroupTextarea
                      rows={2}
                      value={replaceNote}
                      onChange={(e) => setReplaceNote(e.target.value)}
                      placeholder={t(
                        "例如：希望光线更柔和、减少锐化、发型更贴近原照片…",
                        "e.g. Softer lighting, closer hairline to original photo…"
                      )}
                    />
                    <InputGroupAddon
                      align="block-end"
                      className="justify-between border-t border-border/50 py-1.5"
                    >
                      <InputGroupText className="text-[0.6875rem]">
                        {t(
                          `仅针对「${IDENTITY_CATEGORIES.find((c) => c.id === activeCategory)?.titleZh}」`,
                          `For ${IDENTITY_CATEGORIES.find((c) => c.id === activeCategory)?.titleEn}`
                        )}
                      </InputGroupText>
                      <InputGroupButton
                        disabled={submittingReplace || !replaceNote.trim()}
                        onClick={() => void handleRequestReplacement()}
                      >
                        {submittingReplace && <Spinner />}
                        {t("提交换图说明", "Send request")}
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}
        </CardContent>
      </Card>

      {/* Final 3-View Confirmation Summary Card */}
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-sm">
            {t("三视角汇总与最终确认", "Selected Identity Summary")}
          </CardTitle>
          <CardDescription className="text-xs">
            {t(
              "三组均选择完成后，点击下方按钮锁定您的专属数字人并启动视频制作。",
              "Once all three views are selected, confirm to lock your avatar and start production."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 pt-4">
          <div className="grid grid-cols-3 gap-3">
            {IDENTITY_CATEGORIES.map((cat) => {
              const set = latestByCategory[cat.id]
              const chosenImg = set?.images.find(
                (i) => i.id === set.selectedImageId
              )
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={cn(
                    "flex flex-col gap-1.5 rounded-xl border p-2 text-left transition-colors hover:border-foreground/25",
                    chosenImg ? "bg-card" : "border-dashed bg-muted/20"
                  )}
                >
                  <div className="aspect-[4/5] w-full overflow-hidden rounded-lg bg-muted/40">
                    {chosenImg ? (
                      <ResolvedMediaImage
                        fileId={chosenImg.fileId}
                        alt={zh ? cat.titleZh : cat.titleEn}
                        className="size-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
                        {t("待选择", "Pending")}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1 px-0.5 text-xs">
                    <span className="truncate font-medium text-foreground">
                      {zh ? cat.shortZh : cat.shortEn}
                    </span>
                    {chosenImg && (
                      <CheckCircle2
                        className="size-3.5 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          <Alert>
            <UserCheck aria-hidden="true" />
            <AlertTitle>
              {t("数字人形象确认提醒", "Before you confirm")}
            </AlertTitle>
            <AlertDescription className="text-xs leading-relaxed">
              {t(
                V6_IDENTITY_CONFIRM_REMINDER.zh,
                V6_IDENTITY_CONFIRM_REMINDER.en
              )}
            </AlertDescription>
          </Alert>

          {needsScriptApproval && project.approvedScriptText && (
            <div className="flex flex-col gap-2.5 rounded-xl border bg-muted/25 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <FileText className="size-3.5" aria-hidden="true" />
                {t("待确认台词定稿", "Script awaiting your approval")}
              </div>
              <p className="text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
                {project.approvedScriptText}
              </p>
              <Field orientation="horizontal">
                <Checkbox
                  id={`approve-script-${project.id}`}
                  checked={approveScriptToo}
                  onCheckedChange={(v) => setApproveScriptToo(Boolean(v))}
                />
                <FieldLabel
                  htmlFor={`approve-script-${project.id}`}
                  className="text-xs font-normal"
                >
                  {t(
                    "我同时确认以上口播台词无误，可立即进入正式制作",
                    "I also approve this script for production"
                  )}
                </FieldLabel>
              </Field>
            </div>
          )}
        </CardContent>
        <CardFooter className="justify-between gap-3 border-t bg-muted/20">
          <span className="text-xs text-muted-foreground">
            {allSelected
              ? t(
                  "3 组视角已全部就绪，可随时确认开始制作。",
                  "All 3 views selected and ready to confirm."
                )
              : t(
                  `还需完成 ${3 - selectedCount} 组选择后才可确认。`,
                  `Select ${3 - selectedCount} more view(s) to continue.`
                )}
          </span>
          <Button
            type="button"
            disabled={!allSelected || confirming}
            onClick={() => void handleConfirmIdentity()}
          >
            {confirming ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
            )}
            {t("确认形象并开始制作", "Confirm & Start Production")}
          </Button>
        </CardFooter>
      </Card>

      {/* Lightbox Dialog */}
      <Dialog
        open={Boolean(lightbox)}
        onOpenChange={(open) => {
          if (!open) setLightbox(null)
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {lightbox && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {zh
                    ? IDENTITY_CATEGORIES.find(
                        (c) => c.id === lightbox.set.category
                      )?.titleZh
                    : IDENTITY_CATEGORIES.find(
                        (c) => c.id === lightbox.set.category
                      )?.titleEn}{" "}
                  · #{lightbox.image.slotIndex}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {t(
                    "查看面部细节与光线表现，满意可直接选用。",
                    "Inspect facial detail and lighting, then select if it looks right."
                  )}
                </DialogDescription>
              </DialogHeader>
              <div className="overflow-hidden rounded-xl border bg-muted/30">
                <ResolvedMediaImage
                  fileId={lightbox.image.fileId}
                  alt={lightbox.image.fileName}
                  className="max-h-[60dvh] w-full object-contain"
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLightbox(null)}
                >
                  {t("关闭", "Close")}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    void handleSelect(lightbox.set, lightbox.image.id)
                    setLightbox(null)
                  }}
                >
                  <Check data-icon="inline-start" aria-hidden="true" />
                  {lightbox.set.selectedImageId === lightbox.image.id
                    ? t("已选用此图", "Selected")
                    : t("选用这一张", "Select this image")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ============================================================================
// 3. Open Action Cards (Missing Info + Script Approval)
// ============================================================================
function V6ActionItemsCard({
  project,
  actions,
}: {
  project: VideoProject
  actions: ProjectActionItem[]
}) {
  const { t, zh } = usePortal()
  const { authUser } = useDemo()
  const { resolveActionItem, approveProjectScript, addProjectNote } =
    useV6Studio()
  const [replyText, setReplyText] = useState("")
  const [files, setFiles] = useState<File[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [scriptChangeNote, setScriptChangeNote] = useState("")
  const [scriptEditOpen, setScriptEditOpen] = useState(false)

  const nonIdentityActions = actions.filter(
    (a) => a.status === "open" && a.actionType !== "identity_selection"
  )
  const needsStandaloneScriptCard =
    project.status === "awaiting_script" &&
    !nonIdentityActions.some((a) => a.actionType === "script_approval")

  if (nonIdentityActions.length === 0 && !needsStandaloneScriptCard) {
    return null
  }

  async function handleSubmitMissingInfo(action: ProjectActionItem) {
    if (!replyText.trim() && files.length === 0) {
      toast.error(
        t("请填写补充说明或上传所需文件。", "Please add details or upload files.")
      )
      return
    }
    setBusyId(action.id)
    try {
      const uploadedRefs: UploadedMediaRef[] = []
      if (files.length > 0) {
        try {
          const remote = await uploadProjectFiles(
            project.id,
            "auxiliary",
            files,
            { localOnly: authUser?.isDemo }
          )
          remote.forEach((r) =>
            uploadedRefs.push({
              fileId: r.fileId,
              name: r.name,
              contentType: r.type,
              size: r.size,
              uploadedAt: new Date().toISOString(),
            })
          )
        } catch {
          files.forEach((f) =>
            uploadedRefs.push({
              fileId: `local-sup-${Date.now()}-${f.name}`,
              name: f.name,
              contentType: f.type,
              size: f.size,
              uploadedAt: new Date().toISOString(),
            })
          )
        }
      }
      const ok = await resolveActionItem(
        action.id,
        { note: replyText.trim() },
        uploadedRefs
      )
      if (ok) {
        if (replyText.trim()) {
          await addProjectNote({
            projectId: project.id,
            authorSide: "client",
            stage: "brief",
            body: replyText.trim(),
            attachments: uploadedRefs,
          })
        }
        setReplyText("")
        setFiles([])
        toast.success(t("补充资料已提交给团队", "Details submitted to team"))
      } else {
        toast.error(t("提交失败，请重试", "Could not submit"))
      }
    } finally {
      setBusyId(null)
    }
  }

  async function handleApproveScript(actionId?: string) {
    setBusyId(actionId || "script")
    try {
      const ok = await approveProjectScript(project.id)
      if (ok) {
        toast.success(
          t("台词已确认，制作团队将按此定稿推进。", "Script approved for production.")
        )
      } else {
        toast.error(t("确认失败，请重试", "Could not approve script"))
      }
    } finally {
      setBusyId(null)
    }
  }

  async function handleRequestScriptChanges() {
    if (!scriptChangeNote.trim()) {
      toast.error(t("请写明希望修改的台词内容。", "Please describe the script edits."))
      return
    }
    setBusyId("script-note")
    try {
      const note = await addProjectNote({
        projectId: project.id,
        authorSide: "client",
        stage: "brief",
        body: `[${t("台词修改意见", "Script revision")}] ${scriptChangeNote.trim()}`,
      })
      if (note) {
        setScriptChangeNote("")
        setScriptEditOpen(false)
        toast.success(t("台词修改意见已发送给团队", "Script feedback saved"))
      }
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {nonIdentityActions.map((action) => (
        <Card key={action.id} className="border-amber-200/80">
          <CardHeader className="border-b bg-amber-50/40">
            <div className="flex items-center gap-2">
              <AlertCircle
                className="size-4 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <CardTitle className="text-sm">
                {zh ? action.titleZh : action.titleEn}
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              {zh ? action.instructionsZh : action.instructionsEn}
            </CardDescription>
          </CardHeader>

          {action.actionType === "missing_info" && (
            <CardContent className="flex flex-col gap-3 pt-4">
              <InputGroup>
                <InputGroupTextarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={t(
                    "输入补充说明或直接上传下方文件…",
                    "Share the requested details or attach files below…"
                  )}
                />
              </InputGroup>

              <FileUpload
                value={files}
                onValueChange={setFiles}
                multiple
                maxFiles={6}
                accept="image/*,audio/*,video/mp4,.pdf"
                className="gap-2"
              >
                <FileUploadDropzone className="flex-row items-center justify-between gap-2 rounded-lg border border-dashed bg-muted/20 px-3 py-2">
                  <span className="text-xs text-muted-foreground">
                    {t(
                      "拖入或选择需要补充的照片、音频或文档",
                      "Drop or browse files to attach"
                    )}
                  </span>
                  <FileUploadTrigger asChild>
                    <Button type="button" size="xs" variant="outline">
                      <Upload data-icon="inline-start" aria-hidden="true" />
                      {t("选择文件", "Browse")}
                    </Button>
                  </FileUploadTrigger>
                </FileUploadDropzone>
                {files.length > 0 && (
                  <FileUploadList className="gap-1.5">
                    {files.map((file, idx) => (
                      <FileUploadItem
                        key={`${file.name}-${idx}`}
                        value={file}
                        className="gap-2 bg-card p-1.5"
                      >
                        <FileUploadItemPreview className="size-9 rounded-md" />
                        <FileUploadItemMetadata size="sm" />
                        <FileUploadItemDelete asChild>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            aria-label={t("移除文件", "Remove file")}
                          >
                            <X aria-hidden="true" />
                          </Button>
                        </FileUploadItemDelete>
                      </FileUploadItem>
                    ))}
                  </FileUploadList>
                )}
              </FileUpload>

              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  disabled={busyId === action.id}
                  onClick={() => void handleSubmitMissingInfo(action)}
                >
                  {busyId === action.id ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Send data-icon="inline-start" aria-hidden="true" />
                  )}
                  {t("提交补充资料", "Submit materials")}
                </Button>
              </div>
            </CardContent>
          )}

          {action.actionType === "script_approval" && (
            <CardContent className="flex flex-col gap-3 pt-4">
              <div className="rounded-xl border bg-muted/25 p-3.5 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                {String(
                  action.payload?.scriptText ||
                    project.approvedScriptText ||
                    project.contentSpec.scriptText ||
                    ""
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setScriptEditOpen((v) => !v)}
                >
                  <PenLine data-icon="inline-start" aria-hidden="true" />
                  {t("提出修改意见", "Request script edit")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busyId === action.id}
                  onClick={() => void handleApproveScript(action.id)}
                >
                  {busyId === action.id ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
                  )}
                  {t("确认台词并继续", "Approve script")}
                </Button>
              </div>
              <Collapsible open={scriptEditOpen} onOpenChange={setScriptEditOpen}>
                <CollapsibleContent className="-mx-1">
                  <div className="px-1 pt-2 pb-1.5">
                    <InputGroup>
                      <InputGroupTextarea
                        rows={2}
                        value={scriptChangeNote}
                        onChange={(e) => setScriptChangeNote(e.target.value)}
                        placeholder={t(
                          "写下希望调整的段落、措辞或语气…",
                          "Describe the phrasing or pacing changes you'd like…"
                        )}
                      />
                      <InputGroupAddon
                        align="block-end"
                        className="justify-end border-t border-border/50 py-1.5"
                      >
                        <InputGroupButton
                          disabled={
                            busyId === "script-note" || !scriptChangeNote.trim()
                          }
                          onClick={() => void handleRequestScriptChanges()}
                        >
                          {t("发送意见", "Send feedback")}
                        </InputGroupButton>
                      </InputGroupAddon>
                    </InputGroup>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </CardContent>
          )}
        </Card>
      ))}

      {needsStandaloneScriptCard && (
        <Card className="border-amber-200/80">
          <CardHeader className="border-b bg-amber-50/40">
            <CardTitle className="text-sm">
              {t("请确认最终口播台词", "Review your script")}
            </CardTitle>
            <CardDescription className="text-xs">
              {t(
                "确认台词无误后，团队将立即启动正式视频制作。",
                "Approve your final script to move directly into video production."
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 pt-4">
            <div className="rounded-xl border bg-muted/25 p-3.5 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
              {project.approvedScriptText || project.contentSpec.scriptText}
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={busyId === "script"}
                onClick={() => void handleApproveScript()}
              >
                {busyId === "script" ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
                )}
                {t("确认台词并开始制作", "Approve & start production")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ============================================================================
// 4. Delivery Player, Direct Download, Revision Request & Version History
// ============================================================================
function V6DeliverySection({
  project,
  onCreateAnother,
}: {
  project: VideoProject
  onCreateAnother: () => void
}) {
  const { t, zh } = usePortal()
  const { requestRevision } = useV6Studio()

  const sortedDeliveries = useMemo(
    () =>
      [...project.deliveries].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
      ),
    [project.deliveries]
  )
  const [selectedId, setSelectedId] = useState<string>(
    sortedDeliveries[0]?.id ?? ""
  )
  const activeVersion: ProjectDeliveryVersion | undefined =
    sortedDeliveries.find((d) => d.id === selectedId) ?? sortedDeliveries[0]

  const [resolvedVideo, setResolvedVideo] = useState<{
    fileId: string
    url: string
  } | null>(null)
  const [revisionOpen, setRevisionOpen] = useState(false)
  const [revTimecode, setRevTimecode] = useState("")
  const [revBody, setRevBody] = useState("")
  const [submittingRev, setSubmittingRev] = useState(false)

  useEffect(() => {
    const fid = activeVersion?.fileId
    if (!fid || isDirectUrl(fid)) return
    let active = true
    let revoke: (() => void) | undefined
    void resolveFileSource(fid).then((res) => {
      if (!active) {
        res?.revoke?.()
        return
      }
      if (res?.url) {
        revoke = res.revoke
        setResolvedVideo({ fileId: fid, url: res.url })
      }
    })
    return () => {
      active = false
      revoke?.()
    }
  }, [activeVersion?.fileId])

  if (!activeVersion) return null

  const videoSrc = isDirectUrl(activeVersion.fileId)
    ? activeVersion.fileId
    : resolvedVideo?.fileId === activeVersion.fileId
      ? resolvedVideo.url
      : sampleVideo

  async function handleDownload(ver: ProjectDeliveryVersion) {
    try {
      await downloadOrderFile(ver.fileId, sampleVideo, ver.fileName)
      toast.success(t("开始下载成片原文件", "Downloading video file"))
    } catch {
      toast.error(t("文件暂不可下载，请稍后重试", "Could not download video"))
    }
  }

  async function handleSubmitRevision() {
    if (!revBody.trim()) {
      toast.error(
        t("请描述需要修改的具体内容或时间点。", "Please describe the revision needed.")
      )
      return
    }
    setSubmittingRev(true)
    try {
      const ok = await requestRevision({
        projectId: project.id,
        timecode: revTimecode.trim() || undefined,
        body: revBody.trim(),
      })
      if (ok) {
        setRevTimecode("")
        setRevBody("")
        setRevisionOpen(false)
        toast.success(
          t(
            "修改请求已提交，制作团队将尽快处理（不重复扣除视频额度）。",
            "Revision requested. No additional video credit is deducted."
          )
        )
      } else {
        toast.error(t("提交修改失败，请重试", "Could not submit revision"))
      }
    } finally {
      setSubmittingRev(false)
    }
  }

  return (
    <Card className="overflow-hidden pt-0">
      <div className="bg-brand-navy">
        <MediaPlayer
          key={activeVersion.id}
          label={activeVersion.fileName}
          className="aspect-video w-full overflow-hidden rounded-none bg-brand-navy text-white"
        >
          <MediaPlayerVideo
            src={videoSrc}
            playsInline
            preload="metadata"
            className="size-full object-contain"
          />
          <MediaPlayerLoading />
          <MediaPlayerControls className="absolute inset-x-0 bottom-0 flex flex-col items-stretch gap-1 bg-gradient-to-t from-black/85 to-transparent p-3 pt-6 text-white">
            <MediaPlayerSeek />
            <div className="flex min-w-0 items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <MediaPlayerPlay aria-label={t("播放或暂停", "Play or pause")} />
                <MediaPlayerVolume />
                <MediaPlayerTime className="font-mono text-xs" />
              </div>
              <MediaPlayerFullscreen />
            </div>
          </MediaPlayerControls>
        </MediaPlayer>
      </div>

      <CardHeader className="border-b">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base">
                {activeVersion.fileName}
              </CardTitle>
              <Badge variant="secondary" className="font-mono text-[0.6875rem]">
                {activeVersion.versionCode}
              </Badge>
              <Badge variant="outline" className="font-mono text-[0.6875rem]">
                {activeVersion.resolution} · {activeVersion.aspectRatio}
              </Badge>
            </div>
            {activeVersion.notes && (
              <CardDescription className="text-xs">
                {activeVersion.notes}
              </CardDescription>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => void handleDownload(activeVersion)}
            >
              <Download data-icon="inline-start" aria-hidden="true" />
              {t("下载视频原文件", "Download Video")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setRevisionOpen((v) => !v)}
            >
              <PenLine data-icon="inline-start" aria-hidden="true" />
              {t("申请修改", "Request a Revision")}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4 pt-4">
        <Collapsible open={revisionOpen} onOpenChange={setRevisionOpen}>
          <CollapsibleContent className="-mx-1">
            <div className="flex flex-col gap-3 rounded-xl border bg-muted/20 p-3.5 mx-1 mb-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  {t("提交结构化修改意见（不重复扣额度）", "Request a revision (no extra credit used)")}
                </span>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t("关闭修改表单", "Close")}
                  onClick={() => setRevisionOpen(false)}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
              <FieldGroup className="gap-3">
                <Field>
                  <FieldLabel htmlFor={`rev-tc-${project.id}`} className="text-xs">
                    {t("时间点（选填）", "Timecode (Optional)")}
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupAddon>
                      <Clock aria-hidden="true" />
                    </InputGroupAddon>
                    <InputGroupInput
                      id={`rev-tc-${project.id}`}
                      value={revTimecode}
                      onChange={(e) => setRevTimecode(e.target.value)}
                      placeholder={t("例如：00:18 - 00:24", "e.g. 00:18 - 00:24")}
                      className="font-mono text-xs"
                    />
                  </InputGroup>
                </Field>
                <Field>
                  <FieldLabel htmlFor={`rev-body-${project.id}`} className="text-xs">
                    {t("修改说明与期望效果", "What should be changed?")} *
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupTextarea
                      id={`rev-body-${project.id}`}
                      rows={3}
                      value={revBody}
                      onChange={(e) => setRevBody(e.target.value)}
                      placeholder={t(
                        "请具体说明需要调整的字幕、配乐、画面或口播读音…",
                        "Describe the subtitle, pacing, visual, or pronunciation adjustment…"
                      )}
                    />
                    <InputGroupAddon
                      align="block-end"
                      className="justify-end border-t border-border/50 py-1.5"
                    >
                      <InputGroupButton
                        disabled={submittingRev || !revBody.trim()}
                        onClick={() => void handleSubmitRevision()}
                      >
                        {submittingRev && <Spinner />}
                        {t("提交修改意见", "Submit revision")}
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                </Field>
              </FieldGroup>
            </div>
          </CollapsibleContent>
        </Collapsible>

        {sortedDeliveries.length > 1 && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {t("交付版本记录（最新置顶）", "Delivery versions (latest first)")}
            </span>
            <ItemGroup>
              {sortedDeliveries.map((ver, idx) => {
                const isSelected = ver.id === activeVersion.id
                return (
                  <Item
                    key={ver.id}
                    variant={isSelected ? "muted" : "outline"}
                    size="sm"
                    className="cursor-pointer"
                    onClick={() => setSelectedId(ver.id)}
                  >
                    <ItemContent>
                      <ItemTitle className="text-xs">
                        <span className="font-mono">{ver.versionCode}</span>
                        <span className="truncate font-normal text-foreground">
                          {ver.fileName}
                        </span>
                        {idx === 0 && (
                          <Badge variant="secondary" className="text-[0.625rem]">
                            {t("最新", "Latest")}
                          </Badge>
                        )}
                      </ItemTitle>
                      <ItemDescription className="text-[0.6875rem]">
                        {formatDateTime(ver.createdAt, zh)} · {ver.resolution} ·{" "}
                        {ver.aspectRatio}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleDownload(ver)
                        }}
                      >
                        <Download data-icon="inline-start" aria-hidden="true" />
                        {t("下载", "Download")}
                      </Button>
                    </ItemActions>
                  </Item>
                )
              })}
            </ItemGroup>
          </div>
        )}

        <Separator />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-foreground">
              {t("准备制作下一条视频了吗？", "Ready for your next video?")}
            </span>
            <span className="text-xs text-muted-foreground">
              {t(
                "直接复用已确认的数字人形象与品牌名片，无需重复建档。",
                "Reuse your confirmed avatar and brand profile automatically."
              )}
            </span>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={onCreateAnother}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            {t("再做一条视频", "Create Another Video")}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ============================================================================
// 5. Project Brief Summary + Structured Notes (Replaces Live Chat)
// ============================================================================
function V6BriefSummaryCard({ project }: { project: VideoProject }) {
  const { t, zh } = usePortal()
  const [open, setOpen] = useState(false)

  const styleLabel = project.isTrial
    ? t("尝鲜体验 · AI 标准口播", "Trial · AI Presenter")
    : project.videoStyle === "cinematic"
      ? t("AI 电影口播", "AI Cinematic")
      : t("AI 标准口播", "AI Presenter")

  return (
    <Card size="sm">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CardHeader>
          <CardTitle className="text-sm">
            {t("已提交需求摘要", "Submitted Brief")}
          </CardTitle>
          <CardDescription className="text-xs">
            {styleLabel} · {project.contentSpec.durationSeconds}s ·{" "}
            {project.contentSpec.aspectRatio} ·{" "}
            {formatSpokenLanguageLabel(
              project.contentSpec.spokenLanguage,
              project.contentSpec.spokenLanguageOther,
              zh
            )}
          </CardDescription>
          <CardAction>
            <CollapsibleTrigger asChild>
              <Button type="button" size="xs" variant="ghost">
                {open ? t("收起", "Hide") : t("展开查看", "Details")}
                <ChevronDown
                  data-icon="inline-end"
                  aria-hidden="true"
                  className={cn(
                    "transition-transform duration-200",
                    open && "rotate-180"
                  )}
                />
              </Button>
            </CollapsibleTrigger>
          </CardAction>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="flex flex-col gap-3 border-t pt-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <span className="text-muted-foreground">
                  {t("客户与公司", "Client & company")}
                </span>
                <span className="font-medium text-foreground">
                  {project.aboutSnapshot.fullName}
                  {project.aboutSnapshot.company
                    ? ` · ${project.aboutSnapshot.company}`
                    : ""}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-muted-foreground">
                  {t("品牌与片尾名片", "Branding & ending card")}
                </span>
                <span className="font-medium text-foreground">
                  {project.brandingSpec.includeEndingCard
                    ? `${t("已开启", "ON")}${project.brandingSpec.displayName ? ` · ${project.brandingSpec.displayName}` : ""}`
                    : t("未开启", "OFF")}
                  {" · "}
                  {project.brandingSpec.includeSubtitles
                    ? t("含字幕", "Subtitles ON")
                    : t("无字幕", "Subtitles OFF")}
                </span>
              </div>
            </div>
            {(project.approvedScriptText ||
              project.contentSpec.scriptText ||
              project.contentSpec.ideaBrief) && (
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground">
                  {project.contentSpec.entryMode === "own_script"
                    ? t("口播台词", "Script")
                    : t("主题与核心要点", "Topic & brief")}
                </span>
                <p className="rounded-lg border bg-muted/25 p-3 leading-relaxed whitespace-pre-wrap text-foreground">
                  {project.approvedScriptText ||
                    project.contentSpec.scriptText ||
                    project.contentSpec.ideaBrief}
                </p>
              </div>
            )}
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
                <div className="flex flex-col gap-2 rounded-lg border bg-muted/20 p-3">
                  <span className="font-medium text-foreground">
                    {t("个人创作简报", "Personal Creative Brief")}
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">
                      <span className="text-muted-foreground">
                        {t("服装参考图：", "Wardrobe references:")}
                      </span>
                      {wardrobeRefFiles.map((file, idx) => (
                        <Button
                          key={`${file.fileId}-${idx}`}
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            void downloadOrderFile(file.fileId, "", file.name)
                          }
                        >
                          <Download data-icon="inline-start" aria-hidden="true" />
                          <span className="max-w-36 truncate">{file.name}</span>
                        </Button>
                      ))}
                    </div>
                  )}
                  {refFiles.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">
                      <span className="text-muted-foreground">
                        {t("场景参考图：", "Scene references:")}
                      </span>
                      {refFiles.map((file, idx) => (
                        <Button
                          key={`${file.fileId}-${idx}`}
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            void downloadOrderFile(file.fileId, "", file.name)
                          }
                        >
                          <Download data-icon="inline-start" aria-hidden="true" />
                          <span className="max-w-36 truncate">{file.name}</span>
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })()}
            {project.contentSpec.additionalNotes && (
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground">
                  {t("其他定制要求", "Special requests")}
                </span>
                <p className="rounded-lg border bg-muted/20 p-2.5 leading-relaxed whitespace-pre-wrap text-foreground">
                  {project.contentSpec.additionalNotes}
                </p>
              </div>
            )}
            {project.brandingSpec.teamNote && (
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground">
                  {t("给制作团队的备注", "Note to production team")}
                </span>
                <p className="text-foreground">
                  {project.brandingSpec.teamNote}
                </p>
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  )
}

function V6ProjectNotesCard({
  project,
  notes,
}: {
  project: VideoProject
  notes: ProjectNote[]
}) {
  const { t, zh } = usePortal()
  const { addProjectNote } = useV6Studio()
  const [body, setBody] = useState("")
  const [saving, setSaving] = useState(false)

  const projectNotes = useMemo(
    () =>
      notes
        .filter((n) => n.projectId === project.id)
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
    [notes, project.id]
  )

  async function handleAddNote() {
    if (!body.trim()) return
    setSaving(true)
    try {
      const saved = await addProjectNote({
        projectId: project.id,
        authorSide: "client",
        stage: defaultNoteStageForStatus(project.status),
        body: body.trim(),
      })
      if (saved) {
        setBody("")
        toast.success(t("项目留言已保存", "Project note saved"))
      } else {
        toast.error(t("留言保存失败，请重试", "Could not save note"))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader className="border-b">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <CardTitle className="text-sm">
              {t("项目留言（Note）", "Project Notes")}
            </CardTitle>
            <CardDescription className="text-xs">
              {t(
                "所有补充说明与修改备注按阶段归档保存，制作团队会同步查看处理。",
                "Structured notes archived by project stage for our production team."
              )}
            </CardDescription>
          </div>
          <Badge variant="secondary" className="font-mono text-[0.6875rem]">
            {projectNotes.length}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 pt-4">
        {projectNotes.length > 0 ? (
          <ItemGroup>
            {projectNotes.map((note) => {
              const stageMeta = NOTE_STAGE_LABEL[note.stage] ?? NOTE_STAGE_LABEL.general
              return (
                <Item key={note.id} variant="outline" size="sm" className="items-start bg-card">
                  <ItemMedia
                    variant="icon"
                    className={cn(
                      "mt-0.5 rounded-md border p-1.5",
                      note.authorSide === "studio"
                        ? "bg-accent/60 text-foreground"
                        : "bg-muted/50 text-muted-foreground"
                    )}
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
                        {zh ? stageMeta.zh : stageMeta.en}
                      </Badge>
                      {note.timecode && (
                        <Badge
                          variant="outline"
                          className="font-mono text-[0.625rem]"
                        >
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
              )
            })}
          </ItemGroup>
        ) : (
          <p className="rounded-lg border border-dashed bg-muted/20 px-4 py-5 text-center text-xs text-muted-foreground">
            {t(
              "暂无项目留言；如有发音说明、补充要求或修改备注，可随时在下方记录。",
              "No notes yet. Add pronunciation tips, extra context, or revision notes below."
            )}
          </p>
        )}

        <InputGroup>
          <InputGroupTextarea
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t(
              "写下与当前阶段相关的说明或备注，保存后制作团队即可查看…",
              "Leave a structured note for the production team…"
            )}
          />
          <InputGroupAddon
            align="block-end"
            className="justify-between border-t border-border/50 py-1.5"
          >
            <InputGroupText className="text-[0.6875rem]">
              {t(
                `当前归档阶段：${NOTE_STAGE_LABEL[defaultNoteStageForStatus(project.status)].zh}`,
                `Stage: ${NOTE_STAGE_LABEL[defaultNoteStageForStatus(project.status)].en}`
              )}
            </InputGroupText>
            <InputGroupButton
              disabled={saving || !body.trim()}
              onClick={() => void handleAddNote()}
            >
              {saving ? <Spinner /> : <Send aria-hidden="true" />}
              {t("保存留言", "Save Note")}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </CardContent>
    </Card>
  )
}

// ============================================================================
// Main Exported Detail Panel for ClientOrderHubPage
// ============================================================================
export function V6ProjectDetailPanel({
  project,
  onCreateAnother,
}: {
  project: VideoProject
  onCreateAnother: () => void
}) {
  const { t, zh } = usePortal()
  const { candidateSets, actionItems, notes } = useV6Studio()

  const projectActions = useMemo(
    () => actionItems.filter((a) => a.projectId === project.id),
    [actionItems, project.id]
  )

  const hasPublishedCandidates = useMemo(
    () =>
      candidateSets.some(
        (s) => s.projectId === project.id && s.isPublished && s.images.length > 0
      ),
    [candidateSets, project.id]
  )

  const showIdentitySelection =
    (project.status === "awaiting_identity" ||
      projectActions.some(
        (a) => a.actionType === "identity_selection" && a.status === "open"
      )) &&
    hasPublishedCandidates

  const confirmedIdentityImages = useMemo(() => {
    const picked: Array<{
      category: CandidateCategory
      titleZh: string
      titleEn: string
      image: AvatarCandidateImage
    }> = []
    for (const cat of IDENTITY_CATEGORIES) {
      const latest = candidateSets
        .filter((s) => s.projectId === project.id && s.category === cat.id)
        .sort((a, b) => b.roundNumber - a.roundNumber)[0]
      const chosen = latest?.images.find((i) => i.id === latest.selectedImageId)
      if (latest?.confirmedAt && chosen) {
        picked.push({
          category: cat.id,
          titleZh: cat.shortZh,
          titleEn: cat.shortEn,
          image: chosen,
        })
      }
    }
    return picked
  }, [candidateSets, project.id])

  const styleLabel = project.isTrial
    ? t("尝鲜体验 · AI 标准口播", "Trial · AI Presenter")
    : project.videoStyle === "cinematic"
      ? "AI Cinematic"
      : "AI Presenter"

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Unified Project Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-3.5 sm:px-6">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="truncate text-base font-semibold tracking-tight text-foreground">
            {project.title || t("未命名视频项目", "Untitled Video Project")}
          </h2>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>{styleLabel}</span>
            <span>·</span>
            <span className="font-mono">{project.contentSpec.durationSeconds}s</span>
            <span>·</span>
            <span className="font-mono">{project.contentSpec.aspectRatio}</span>
            {project.assignedMemberName && (
              <>
                <span>·</span>
                <span>
                  {t(
                    `制作师 ${project.assignedMemberName}`,
                    `Producer ${project.assignedMemberName}`
                  )}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <V6ProjectStatusBadge status={project.status} zh={zh} />
        </div>
      </div>

      {/* Scrollable Structured Project Workspace */}
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-5 p-4 sm:p-6">
          <V6StatusTimeline project={project} />

          <V6ActionItemsCard project={project} actions={projectActions} />

          {showIdentitySelection && (
            <V6IdentitySelectionCard
              project={project}
              candidateSets={candidateSets}
            />
          )}

          {!showIdentitySelection && confirmedIdentityImages.length > 0 && (
            <Card size="sm">
              <CardHeader className="border-b">
                <CardTitle className="text-sm">
                  {t("已确认的数字人形象（三视角）", "Confirmed Digital Identity")}
                </CardTitle>
                <CardDescription className="text-xs">
                  {t(
                    "本次视频将使用以下三视角已锁定形象制作，并已保存至您的账户供后续复用。",
                    "Locked 3-view avatar used for this video and saved for future projects."
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="grid grid-cols-3 gap-3">
                  {confirmedIdentityImages.map((item) => (
                    <div
                      key={item.category}
                      className="flex flex-col gap-1.5 rounded-xl border bg-card p-2"
                    >
                      <div className="aspect-[4/5] w-full overflow-hidden rounded-lg bg-muted/40">
                        <ResolvedMediaImage
                          fileId={item.image.fileId}
                          alt={zh ? item.titleZh : item.titleEn}
                          className="size-full object-cover object-top"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-1 px-0.5 text-xs">
                        <span className="truncate font-medium text-foreground">
                          {zh ? item.titleZh : item.titleEn}
                        </span>
                        <CheckCircle2
                          className="size-3.5 shrink-0 text-emerald-600"
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {project.deliveries.length > 0 && (
            <V6DeliverySection
              project={project}
              onCreateAnother={onCreateAnother}
            />
          )}

          {!showIdentitySelection &&
            project.deliveries.length === 0 &&
            project.status === "preparing_avatar" && (
              <Alert>
                <Film aria-hidden="true" />
                <AlertTitle>
                  {t(
                    "制作团队正在为您准备三类数字人候选图",
                    "Preparing your 3-view digital identity options"
                  )}
                </AlertTitle>
                <AlertDescription className="text-xs leading-relaxed">
                  {t(
                    "团队正根据您的三视角照片准备正脸特写、侧脸与半身各 6 张候选图。全部就绪后将第一时间发站内和邮件通知您挑选。",
                    "Our team is preparing 6 options each for front close-up, side profile, and half-body. We'll notify you as soon as they're ready."
                  )}
                </AlertDescription>
              </Alert>
            )}

          <V6BriefSummaryCard project={project} />

          <V6ProjectNotesCard project={project} notes={notes} />
        </div>
      </ScrollArea>
    </div>
  )
}
