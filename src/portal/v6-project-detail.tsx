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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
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
  ItemContent,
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
import { sampleVideo, useDemo, usePortal } from "./demo"
import { downloadOrderFile, resolveFileSource, uploadProjectFiles } from "./files"
import {
  LegalDocLink,
  VideoDownloadDisclosureDialog,
} from "./legal/legal-components"
import { SCRIPT_APPROVAL_REMINDER } from "./legal/legal-registry"
import {
  AppMorphIcon,
  statusMorphSpring,
  v6PhotoSlotMorphIcons,
  v6ProjectStatusMorphIcons,
} from "./morph-icons"
import { useV6Studio } from "./v6-store"
import {
  formatSpokenLanguageLabel,
  getApprovedDeliveries,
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
  pending_approval: "border-amber-300 bg-amber-50 text-amber-900",
  ready_to_download: "border-emerald-200 bg-emerald-50 text-emerald-700",
  revision_in_progress: "border-amber-200 bg-amber-50/75 text-amber-800",
  cancelled: "border-border bg-muted/40 text-muted-foreground line-through",
}

export function V6ProjectStatusBadge({
  status,
  zh,
  audience = "client",
}: {
  status: VideoProjectStatus
  zh: boolean
  audience?: "client" | "studio"
}) {
  const displayStatus: VideoProjectStatus =
    audience === "client" && status === "pending_approval"
      ? "in_production"
      : status
  const meta = V6_STATUS_META[displayStatus]
  return (
    <Badge
      variant="outline"
      className={cn("gap-1.5 text-xs font-medium", V6_BADGE_TONE[displayStatus])}
    >
      <AppMorphIcon
        icon={v6ProjectStatusMorphIcons[displayStatus]}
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
    titleZh: "定妆照",
    titleEn: "Look Photo",
    shortZh: "定妆照",
    shortEn: "Look Photo",
  },
  {
    id: "side",
    titleZh: "定妆照",
    titleEn: "Look Photo",
    shortZh: "定妆照",
    shortEn: "Look Photo",
  },
  {
    id: "half",
    titleZh: "定妆照",
    titleEn: "Look Photo",
    shortZh: "定妆照",
    shortEn: "Look Photo",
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
  if (status === "in_production" || status === "pending_approval") {
    return "production"
  }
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
        { id: "preparing_avatar", zh: "准备定妆照候选图", en: "Preparing look photos" },
        { id: "awaiting_identity", zh: "确认定妆照（6 选 1）", en: "Select look photo" }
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
      case "pending_approval":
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
          <CardTitle>
            {project.status === "in_production" ||
            project.status === "pending_approval"
              ? t("正在制作视频", "Creating your video")
              : project.status === "ready_to_download"
                ? t("成片已交付", "Video ready")
                : project.status === "awaiting_identity"
                  ? t("待确认数字人形象", "Choose your avatar")
                  : project.status === "revision_in_progress"
                    ? t("修改制作中", "Revision in progress")
                    : t("制作进度", "Timeline")}
          </CardTitle>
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
        {(project.submittedAt ||
          project.status === "in_production" ||
          project.status === "pending_approval" ||
          project.status === "ready_to_download" ||
          project.status === "revision_in_progress" ||
          project.deliveredAt) && (
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-border/70 pt-3 text-xs text-muted-foreground">
            {project.submittedAt && (
              <span>
                {t("提交时间：", "Submitted: ")}{" "}
                <span className="font-mono text-foreground">
                  {formatDateTime(project.submittedAt, zh)}
                </span>
              </span>
            )}
            {(project.status === "in_production" ||
              project.status === "pending_approval" ||
              project.status === "ready_to_download" ||
              project.status === "revision_in_progress") && (
              <span>
                {t("开始制作（Production Start）：", "Production started: ")}{" "}
                <span className="font-mono text-foreground">
                  {formatDateTime(
                    project.scriptApprovedAt || project.updatedAt,
                    zh
                  )}
                </span>
              </span>
            )}
            {project.deliveredAt && (
              <span>
                {t("交付时间：", "Delivered: ")}{" "}
                <span className="font-mono text-foreground">
                  {formatDateTime(project.deliveredAt, zh)}
                </span>
              </span>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ============================================================================
// 2. 6-Choose-1 Look Photo Confirmation (Grid + Lightbox + Confirm Dialog)
// ============================================================================
function V6IdentitySelectionCard({
  project,
  candidateSets,
}: {
  project: VideoProject
  candidateSets: AvatarCandidateSet[]
}) {
  const { t } = usePortal()
  const {
    selectCandidateImage,
    requestCandidateReplacement,
    confirmDigitalIdentity,
  } = useV6Studio()

  const [lightbox, setLightbox] = useState<{
    set: AvatarCandidateSet
    image: AvatarCandidateImage
  } | null>(null)
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [replaceNote, setReplaceNote] = useState("")
  const [submittingReplace, setSubmittingReplace] = useState(false)
  const [approveScriptToo, setApproveScriptToo] = useState(true)
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const currentSet = useMemo(() => {
    const published = candidateSets
      .filter(
        (s) => s.projectId === project.id && s.isPublished && s.images.length > 0
      )
      .sort((a, b) => {
        if (a.category === "front" && b.category !== "front") return -1
        if (b.category === "front" && a.category !== "front") return 1
        return b.roundNumber - a.roundNumber
      })
    return published[0]
  }, [candidateSets, project.id])

  const selectedImg = currentSet?.images.find(
    (img) => img.id === currentSet.selectedImageId
  )
  const hasSelected = Boolean(selectedImg)
  const needsScriptApproval =
    !project.scriptApprovedAt &&
    project.contentSpec.entryMode !== "own_script" &&
    Boolean(project.approvedScriptText)

  async function handleSelect(set: AvatarCandidateSet, imageId: string) {
    const ok = await selectCandidateImage(set.id, imageId)
    if (!ok) {
      toast.error(t("保存选择失败，请重试", "Could not save selection"))
    }
  }

  async function handleRequestReplacement() {
    if (!currentSet) return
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
        currentSet.category,
        replaceNote.trim()
      )
      if (ok) {
        toast.success(
          t(
            "已提交重新出图请求，制作团队将更新 6 张定妆照。",
            "New look photo options requested."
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
    if (!hasSelected) {
      toast.error(
        t("请先从 6 张定妆照中选择 1 张。", "Please pick 1 of the 6 look photos first.")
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
        setConfirmDialogOpen(false)
        toast.success(
          t(
            "定妆照已确认，项目已进入正式制作流程。",
            "Look photo confirmed. Your video is moving into formal production."
          )
        )
      } else {
        toast.error(
          t("确认未能完成，请刷新后重试。", "Could not confirm selection. Please try again.")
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
                {t("选择数字人定妆照（6 选 1）", "Choose your look photo (1 of 6)")}
              </CardTitle>
              <CardDescription className="text-xs">
                {t(
                  "请从以下 6 张完整定妆照中挑选 1 张，视频将完全基于这张照片生成。",
                  "Select 1 look photo below. Your video will be generated entirely from this photo."
                )}
              </CardDescription>
            </div>
            <Badge
              variant={hasSelected ? "default" : "secondary"}
              className="gap-1.5 font-mono text-xs tabular-nums"
            >
              <AppMorphIcon
                icon={
                  hasSelected
                    ? v6PhotoSlotMorphIcons.active
                    : v6PhotoSlotMorphIcons.idle
                }
                spring={statusMorphSpring}
                size={13}
                className="size-3.5"
              />
              {hasSelected ? t("已选 1 / 1", "1 / 1 selected") : t("0 / 1 未选", "0 / 1")}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4 pt-4">
          {currentSet && currentSet.images.length > 0 ? (
            <div className="flex flex-col gap-4">
              {currentSet.replacementRequested && (
                <Alert>
                  <RefreshCw aria-hidden="true" />
                  <AlertTitle>
                    {t("已申请重新提供定妆照", "New look photos requested")}
                  </AlertTitle>
                  <AlertDescription className="text-xs">
                    {currentSet.replacementNote ||
                      t(
                        "制作团队正在为您重新准备 6 张定妆照候选图。",
                        "Our team is preparing 6 updated look photo options."
                      )}
                  </AlertDescription>
                </Alert>
              )}

              <LayoutGroup id={`identity-grid-${project.id}`}>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {currentSet.images.slice(0, 6).map((img, idx) => {
                    const selected = currentSet.selectedImageId === img.id
                    return (
                      <div
                        key={img.id}
                        role="radio"
                        tabIndex={0}
                        aria-checked={selected}
                        onClick={() => void handleSelect(currentSet, img.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault()
                            void handleSelect(currentSet, img.id)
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
                            layoutId={`identity-selected-${project.id}`}
                            layoutDependency={currentSet.selectedImageId}
                            aria-hidden="true"
                            transition={v6SpringTransition}
                            className="pointer-events-none absolute inset-0 z-0 rounded-xl border border-foreground/30 bg-accent/55 shadow-xs"
                          />
                        )}
                        <div className="relative z-10 aspect-[4/5] w-full overflow-hidden rounded-lg bg-muted/40">
                          <ResolvedMediaImage
                            fileId={img.fileId}
                            alt={t(`定妆照 #${idx + 1}`, `Look photo #${idx + 1}`)}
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
                              setLightbox({ set: currentSet, image: img })
                            }}
                          >
                            <Maximize2 aria-hidden="true" />
                          </Button>
                          {selected && (
                            <Badge className="absolute bottom-2 left-2 gap-1 shadow-xs">
                              <Check className="size-3" aria-hidden="true" />
                              {t("已选定", "Selected")}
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
                "制作团队正在准备 6 张定妆照候选图，完成后将第一时间通知您。",
                "Our team is preparing 6 look photo options for you."
              )}
            </div>
          )}

          {/* Request New Options */}
          {currentSet && (
            <Collapsible open={replaceOpen} onOpenChange={setReplaceOpen}>
              <div className="flex items-center justify-between border-t pt-3">
                <span className="text-xs text-muted-foreground">
                  {t(
                    "都不满意？可附说明请团队重新提供 6 张定妆照",
                    "Need adjustments? Request 6 revised look photos"
                  )}
                </span>
                <CollapsibleTrigger asChild>
                  <Button type="button" size="xs" variant="ghost">
                    <RefreshCw data-icon="inline-start" aria-hidden="true" />
                    {t("重新出图", "Redo photos")}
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
                      className="justify-end border-t border-border/50 py-1.5"
                    >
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

      {/* Final Look Confirmation Card + Reminder */}
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-sm">
            {t("确认定妆照并开始制作", "Confirm look photo")}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 pt-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="aspect-[4/5] w-28 shrink-0 overflow-hidden rounded-xl border bg-muted/40">
              {selectedImg ? (
                <ResolvedMediaImage
                  fileId={selectedImg.fileId}
                  alt={t("已选定妆照", "Selected look photo")}
                  className="size-full object-cover object-top"
                />
              ) : (
                <div className="flex size-full items-center justify-center px-2 text-center text-xs text-muted-foreground">
                  {t("待选择", "None selected")}
                </div>
              )}
            </div>
            <Alert className="flex-1">
              <UserCheck aria-hidden="true" />
              <AlertTitle>{t("生成说明", "Important")}</AlertTitle>
              <AlertDescription className="text-xs leading-relaxed">
                {t(
                  V6_IDENTITY_CONFIRM_REMINDER.zh,
                  V6_IDENTITY_CONFIRM_REMINDER.en
                )}
              </AlertDescription>
            </Alert>
          </div>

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
            {selectedImg
              ? t(
                  `已选择 #${selectedImg.slotIndex} 定妆照`,
                  `Look photo #${selectedImg.slotIndex} selected`
                )
              : t("请先在上方 6 张定妆照中选择 1 张", "Select 1 of 6 look photos above")}
          </span>
          <Button
            type="button"
            disabled={!hasSelected || confirming}
            onClick={() => setConfirmDialogOpen(true)}
          >
            {confirming ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
            )}
            {t("确认定妆照并开始制作", "Confirm & Start Production")}
          </Button>
        </CardFooter>
      </Card>

      {/* Standalone Confirmation Popup Dialog */}
      <AlertDialog
        open={confirmDialogOpen}
        onOpenChange={(open) => {
          if (!confirming) setConfirmDialogOpen(open)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("确认使用这张定妆照？", "Confirm this look photo?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "视频将完全基于您选择的这张定妆照生成。确认选择后，订单将立即进入正式制作阶段。",
                "Your video will be generated entirely from this look photo. Confirming moves your order straight into formal production."
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {selectedImg && (
            <div className="flex items-center gap-3 rounded-xl border bg-muted/25 p-3">
              <div className="aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-lg border bg-muted">
                <ResolvedMediaImage
                  fileId={selectedImg.fileId}
                  alt={t("已选定妆照预览", "Selected look preview")}
                  className="size-full object-cover object-top"
                />
              </div>
              <div className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-foreground">
                  {t(
                    `定妆照 #${selectedImg.slotIndex}`,
                    `Look photo #${selectedImg.slotIndex}`
                  )}
                </span>
                <span className="text-muted-foreground">
                  {t(
                    "确认后不可更改本单人物外观",
                    "Locks the visual appearance for this video"
                  )}
                </span>
              </div>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={confirming}>
              {t("返回重选", "Choose another")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={confirming}
              onClick={(e) => {
                e.preventDefault()
                void handleConfirmIdentity()
              }}
            >
              {confirming && <Spinner data-icon="inline-start" />}
              {t("确认选择，进入正式制作", "Confirm & Start Production")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
                  {t("定妆照", "Look Photo")} · #{lightbox.image.slotIndex}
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
                      "拖入或选择照片、音频、文档",
                      "Drop or browse files"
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
              <p className="text-xs leading-relaxed text-muted-foreground">
                {zh ? SCRIPT_APPROVAL_REMINDER.zh : SCRIPT_APPROVAL_REMINDER.en}{" "}
                <LegalDocLink to="/terms">
                  {t("客户协议第 11 条", "Customer Agreement §11")}
                </LegalDocLink>
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setScriptEditOpen((v) => !v)}
                >
                  <PenLine data-icon="inline-start" aria-hidden="true" />
                  {t("修改台词", "Request edits")}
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
                  {t("确认台词", "Approve script")}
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
              {t("确认口播台词", "Approve script")}
            </CardTitle>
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
  const { t } = usePortal()
  const { requestRevision } = useV6Studio()
  const [downloadDialogOpen, setDownloadDialogOpen] = useState(false)

  const latestVersion: ProjectDeliveryVersion | undefined = useMemo(
    () =>
      [...getApprovedDeliveries(project.deliveries)].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
      )[0],
    [project.deliveries]
  )

  const [resolvedVideo, setResolvedVideo] = useState<{
    fileId: string
    url: string
  } | null>(null)
  const [revisionOpen, setRevisionOpen] = useState(false)
  const [revTimecode, setRevTimecode] = useState("")
  const [revBody, setRevBody] = useState("")
  const [submittingRev, setSubmittingRev] = useState(false)

  useEffect(() => {
    const fid = latestVersion?.fileId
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
  }, [latestVersion?.fileId])

  if (!latestVersion) return null

  const videoSrc = isDirectUrl(latestVersion.fileId)
    ? latestVersion.fileId
    : resolvedVideo?.fileId === latestVersion.fileId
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
          key={latestVersion.id}
          label={latestVersion.fileName}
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
                {latestVersion.fileName}
              </CardTitle>
              <Badge variant="secondary" className="font-mono text-[0.6875rem]">
                {latestVersion.versionCode}
              </Badge>
            </div>
            {latestVersion.notes && (
              <CardDescription className="text-xs">
                {latestVersion.notes}
              </CardDescription>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setDownloadDialogOpen(true)}
            >
              <Download data-icon="inline-start" aria-hidden="true" />
              {t("下载成片", "Download video")}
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

      <VideoDownloadDisclosureDialog
        open={downloadDialogOpen}
        onOpenChange={setDownloadDialogOpen}
        videoTitle={latestVersion.fileName}
        projectId={project.id}
        onConfirmDownload={() => handleDownload(latestVersion)}
      />

      <CardContent className="flex flex-col gap-4 pt-4">
        <Collapsible open={revisionOpen} onOpenChange={setRevisionOpen}>
          <CollapsibleContent className="-mx-1">
            <div className="flex flex-col gap-3 rounded-xl border bg-muted/20 p-3.5 mx-1 mb-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  {t("申请修改（免费）", "Request revision (free)")}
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

        {revisionOpen && <Separator />}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium text-foreground">
            {t("再做一条视频？", "Ready for your next video?")}
          </span>
          <Button type="button" size="sm" variant="outline" onClick={onCreateAnother}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            {t("新建视频", "New video")}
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
          <CardTitle className="text-sm">
            {t("项目留言", "Project Notes")}
          </CardTitle>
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
              "暂无留言，可在下方补充说明或修改意见。",
              "No notes yet. Add instructions or feedback below."
            )}
          </p>
        )}

        <InputGroup>
          <InputGroupTextarea
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t(
              "输入补充说明或修改备注…",
              "Add a note for the production team…"
            )}
          />
          <InputGroupAddon
            align="block-end"
            className="justify-between border-t border-border/50 py-1.5"
          >
            <InputGroupText className="text-[0.6875rem]">
              {t(
                `阶段：${NOTE_STAGE_LABEL[defaultNoteStageForStatus(project.status)].zh}`,
                `Stage: ${NOTE_STAGE_LABEL[defaultNoteStageForStatus(project.status)].en}`
              )}
            </InputGroupText>
            <InputGroupButton
              disabled={saving || !body.trim()}
              onClick={() => void handleAddNote()}
            >
              {saving ? <Spinner /> : <Send aria-hidden="true" />}
              {t("发送留言", "Send note")}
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
      ? t("AI 电影口播", "AI Cinematic")
      : t("AI 标准口播", "AI Presenter")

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
                  {t("已确认定妆照", "Confirmed Look Photo")}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <div
                  className={cn(
                    "grid gap-3",
                    confirmedIdentityImages.length === 1
                      ? "max-w-[200px] grid-cols-1"
                      : "grid-cols-3"
                  )}
                >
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

          {getApprovedDeliveries(project.deliveries).length > 0 && (
            <V6DeliverySection
              project={project}
              onCreateAnother={onCreateAnother}
            />
          )}

          {!showIdentitySelection &&
            getApprovedDeliveries(project.deliveries).length === 0 &&
            project.status === "preparing_avatar" && (
              <Alert>
                <Film aria-hidden="true" />
                <AlertTitle>
                  {t(
                    "正在准备数字人候选图",
                    "Preparing avatar options"
                  )}
                </AlertTitle>
                <AlertDescription className="text-xs leading-relaxed">
                  {t(
                    "团队正在准备三视角候选图，完成后将通知您挑选。",
                    "We'll notify you once your 3-view options are ready."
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
