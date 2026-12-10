import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react"
import { Link } from "react-router"
import {
  ArrowRight,
  Briefcase,
  Building2,
  Eye,
  FileAudio,
  Globe,
  ImagePlus,
  Mail,
  Maximize2,
  Phone,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Upload,
  User,
  UserCheck,
  X,
} from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"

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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadTrigger,
} from "@/components/ui/file-upload"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item"
import {
  MediaPlayer,
  MediaPlayerAudio,
  MediaPlayerControls,
  MediaPlayerPlay,
  MediaPlayerSeek,
  MediaPlayerTime,
} from "@/components/ui/media-player"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { useDemo, usePortal } from "./demo"
import { SmoothHeight } from "./layout"
import { getLegalAcceptances } from "./legal/legal-acceptance-store"
import { LegalDocLink } from "./legal/legal-components"
import { resolveFileSource, uploadAvatarMaterial, uploadProjectFiles } from "./files"
import { V6CreateWizardDialog } from "./v6-create"
import {
  VOICE_MAX_BYTES,
  VOICE_MAX_SECONDS,
  V6AvatarAppearanceFields,
  probeAudioDuration,
} from "./v6-create-steps"
import { useV6Studio } from "./v6-store"
import type {
  AvatarProfile,
  AvatarStatus,
  CandidateCategory,
  ConsentRecord,
  ProjectRawMaterials,
  UploadedMediaRef,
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

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ""))
    reader.onerror = () => reject(new Error("read_failed"))
    reader.readAsDataURL(file)
  })
}

function formatDateTime(iso: string | null | undefined, zh: boolean): string {
  if (!iso) return "—"
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return "—"
  const d = new Date(ts)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  const hh = String(d.getHours()).padStart(2, "0")
  const mi = String(d.getMinutes()).padStart(2, "0")
  return zh ? `${yyyy}年${mm}月${dd}日 ${hh}:${mi}` : `${yyyy}-${mm}-${dd} ${hh}:${mi}`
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

  if (!src) return <div className={cn("animate-pulse bg-muted", className)} />
  return <img src={src} alt={alt} className={className} />
}

function SavedVoicePreview({ voice }: { voice: UploadedMediaRef }) {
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
          <FileAudio
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="truncate text-xs font-medium text-foreground">
            {voice.name}
          </span>
          {voice.durationSec ? (
            <Badge variant="secondary" className="font-mono text-[0.625rem]">
              {voice.durationSec}s
            </Badge>
          ) : null}
        </div>
        <Badge variant="outline" className="text-[0.625rem]">
          {t("已保存声音样本", "Saved voice sample")}
        </Badge>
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

const AVATAR_STATUS_META: Record<
  AvatarStatus,
  { zh: string; en: string; tone: string }
> = {
  ready: {
    zh: "已就绪 · 自动复用",
    en: "Ready to use",
    tone: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  awaiting_selection: {
    zh: "待定妆照确认",
    en: "Awaiting selection",
    tone: "border-amber-300 bg-amber-50 text-amber-900",
  },
  preparing_candidates: {
    zh: "准备候选图中",
    en: "Preparing candidates",
    tone: "border-border bg-accent/70 text-foreground",
  },
  draft: {
    zh: "建档中",
    en: "Draft",
    tone: "border-border bg-muted/60 text-muted-foreground",
  },
  archived: {
    zh: "历史版本",
    en: "Archived",
    tone: "border-border bg-muted/40 text-muted-foreground",
  },
}

const AVATAR_VIEWS: ReadonlyArray<{
  id: CandidateCategory
  zh: string
  en: string
}> = [
  { id: "front", zh: "正脸特写", en: "Front Close-Up" },
  { id: "side", zh: "侧脸视角", en: "Side Profile" },
  { id: "half", zh: "半身视角", en: "Half-Body" },
]

const CONSENT_TYPE_LABELS: Record<
  ConsentRecord["consentType"],
  { zh: string; en: string }
> = {
  likeness_voice_processing: {
    zh: "肖像、声音与生物识别处理授权（Schedule 1）",
    en: "Likeness, voice & biometric processing (Schedule 1)",
  },
  digital_avatar_creation: {
    zh: "第三方 AI 模型处理与数字人创建授权",
    en: "Third-party AI processing & avatar creation",
  },
  service_terms: {
    zh: "NextGenAvatar 客户协议、隐私政策与受监管行业告知",
    en: "Customer Agreement, Privacy Policy & Disclosures",
  },
  future_reuse: {
    zh: "账户内数字人与声音复用授权（可选）",
    en: "Reuse confirmed avatar & voice (Optional)",
  },
  public_showcase: {
    zh: "官网案例展示授权（Part E 可选）",
    en: "Showcase / portfolio opt-in (Part E Optional)",
  },
}

function AvatarConsentDetails({ records }: { records: ConsentRecord[] }) {
  const { t, zh } = usePortal()
  const localAcceptances = getLegalAcceptances().filter(
    (item) =>
      item.flow === "depicted_authorization" ||
      item.flow === "project_submission"
  )

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <ShieldCheck data-icon="inline-start" aria-hidden="true" />
          {t("查看授权", "View consent")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("当前形象的授权", "Consent for this avatar")}</DialogTitle>
          <DialogDescription>
            {t(
              "查看此形象对应的签署记录与最新法律文件。",
              "View the signed records and governing legal documents for this avatar."
            )}{" "}
            <LegalDocLink to="/terms#schedule-1" className="text-xs">
              Schedule 1
            </LegalDocLink>{" "}
            ·{" "}
            <LegalDocLink to="/biometric-privacy" className="text-xs">
              Biometric Notice
            </LegalDocLink>
          </DialogDescription>
        </DialogHeader>
        <ItemGroup className="gap-2">
          {records.map((record) => {
            const label = CONSENT_TYPE_LABELS[record.consentType]
            return (
              <Item key={record.id} variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle className="flex-wrap">
                    {zh ? label.zh : label.en}
                    <Badge variant="secondary">
                      {record.revokedAt
                        ? t("已撤回", "Revoked")
                        : record.accepted
                          ? t("已同意", "Accepted")
                          : t("未同意", "Declined")}
                    </Badge>
                  </ItemTitle>
                  <ItemDescription className="line-clamp-none wrap-anywhere">
                    {record.signerName} · v{record.termsVersion} · {formatDateTime(record.acceptedAt, zh)}
                  </ItemDescription>
                </ItemContent>
              </Item>
            )
          })}
          {localAcceptances.slice(0, 4).map((entry) => (
            <Item key={entry.id} variant="muted" size="sm">
              <ItemContent>
                <ItemTitle className="flex-wrap text-xs">
                  {entry.documentNames.join(" · ")}
                  <Badge variant="outline" className="font-mono text-[0.6875rem]">
                    v{entry.documentVersion}
                  </Badge>
                </ItemTitle>
                <ItemDescription className="line-clamp-none wrap-anywhere text-xs">
                  {entry.typedSignature ? `${entry.typedSignature} · ` : ""}
                  {formatDateTime(entry.timestamp, zh)} ·{" "}
                  {entry.checkboxesChecked.filter((c) => c.checked).length} boxes
                </ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
      </DialogContent>
    </Dialog>
  )
}

function AvatarEditorDialog({
  open,
  source,
  onClose,
  onReturnFocus,
}: {
  open: boolean
  source?: AvatarProfile | null
  onClose: () => void
  onReturnFocus: () => void
}) {
  const { t } = usePortal()
  const { authUser } = useDemo()
  const { saveAvatarDraft } = useV6Studio()
  const [materials, setMaterials] = useState<ProjectRawMaterials>(() => ({
    photos: source?.sourcePhotos ?? [],
    voice: source?.voiceSample ?? null,
    appearancePreferences: source?.appearancePreferences ?? "",
  }))
  const [photoUploads, setPhotoUploads] = useState(0)
  const [voiceUploading, setVoiceUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const busy = photoUploads > 0 || voiceUploading || saving
  const localOnly = Boolean(authUser?.isDemo)
  const hasMaterials = Boolean(materials.photos.length || materials.voice || materials.appearancePreferences?.trim())

  async function uploadVoice(file: File) {
    setVoiceUploading(true)
    try {
      const duration = await probeAudioDuration(file)
      if (duration === null || duration <= 0 || duration > VOICE_MAX_SECONDS) {
        toast.error(t("请选择可播放且不超过 15 秒的录音。", "Choose a playable recording up to 15 seconds."))
        return
      }
      const uploaded = await uploadAvatarMaterial("voice", file, { localOnly })
      setMaterials((current) => ({
        ...current,
        voice: {
          fileId: uploaded.fileId,
          name: uploaded.name,
          contentType: uploaded.type,
          size: uploaded.size,
          durationSec: Math.round(duration * 10) / 10,
          uploadedAt: new Date().toISOString(),
        },
      }))
    } catch {
      toast.error(t("录音上传失败，请重试。", "Could not upload the recording. Try again."))
    } finally {
      setVoiceUploading(false)
    }
  }

  async function save() {
    if (busy || !hasMaterials) return
    setSaving(true)
    try {
      const saved = await saveAvatarDraft(materials)
      if (!saved) throw new Error("Avatar draft was not saved")
      toast.success(t("形象草稿已保存", "Avatar draft saved"))
      onClose()
    } catch {
      toast.error(t("形象草稿保存失败，请重试。", "Could not save the avatar draft. Try again."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen && !busy) onClose() }}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onReturnFocus()
        }}
        showCloseButton={false}
        className="grid max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-3xl"
      >
        <DialogHeader className="border-b p-4 sm:p-5">
          <DialogTitle>{t("更新形象", "Update avatar")}</DialogTitle>
          <DialogDescription>
            {t("保存为形象草稿，不影响当前已生效数字人。", "Saved as draft; your active avatar stays available.")}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4 sm:p-5">
          <FieldSet>
            <FieldLegend>{t("人物照片", "Portrait photos")}</FieldLegend>
            <V6AvatarAppearanceFields
              materials={materials}
              requireAllViews={false}
              onChange={setMaterials}
              onUploadActivity={(change) => setPhotoUploads((count) => count + change)}
              uploadPhoto={(file, onProgress) =>
                uploadAvatarMaterial("photos", file, { localOnly, onProgress })
              }
            />
          </FieldSet>
          <FieldSet className="gap-2">
            <FieldLegend>{t("声音样本", "Voice sample")}</FieldLegend>
            {materials.voice && <SavedVoicePreview voice={materials.voice} />}
            <FileUpload
              accept="audio/*"
              maxFiles={1}
              maxSize={VOICE_MAX_BYTES}
              disabled={voiceUploading || saving}
              onAccept={([file]) => { if (file) void uploadVoice(file) }}
              onFileReject={(file, message) => toast.error(`${file.name}: ${message}`)}
            >
              <FileUploadTrigger asChild>
                <Button type="button" variant="outline" size="sm" disabled={voiceUploading || saving}>
                  {voiceUploading ? <Spinner data-icon="inline-start" /> : <Upload data-icon="inline-start" aria-hidden="true" />}
                  {materials.voice ? t("更换录音", "Replace recording") : t("上传录音", "Upload recording")}
                </Button>
              </FileUploadTrigger>
            </FileUpload>
            <FieldDescription>{t("最长 15 秒，文件不超过 20 MB。", "Up to 15 seconds and 20 MB.")}</FieldDescription>
          </FieldSet>
        </div>
        <DialogFooter className="mx-0 mb-0 border-t p-4 sm:p-5">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {t("取消", "Cancel")}
          </Button>
          <Button type="button" onClick={() => void save()} disabled={busy || !hasMaterials}>
            {saving && <Spinner data-icon="inline-start" />}
            {t("保存形象草稿", "Save avatar draft")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function V6AvatarPreview() {
  const { t, zh, href } = usePortal()
  const { authUser } = useDemo()
  const { avatars, activeAvatar, projects, consents } = useV6Studio()
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorSession, setEditorSession] = useState(0)
  const editorTrigger = useRef<HTMLButtonElement>(null)
  const [wizardMode, setWizardMode] = useState<"current" | "draft" | null>(null)
  const [lightbox, setLightbox] = useState<{
    title: string
    fileId: string
  } | null>(null)

  const myAvatars = avatars.filter((avatar) => !authUser || avatar.userId === authUser.id)
  const avatarDraft = myAvatars.find((avatar) => avatar.status === "draft" && !avatar.isActive)
  const featuredAvatar = activeAvatar ?? myAvatars.find((avatar) => avatar.status !== "draft") ?? null
  const myProjects = projects.filter((project) => !authUser || project.clientId === authUser.id)
  const pendingIdentityProject = myProjects.find((project) => project.status === "awaiting_identity")
  const needsIdentity = Boolean(pendingIdentityProject && featuredAvatar?.status !== "ready")
  const voice =
    featuredAvatar?.voiceSample ??
    myProjects.find((project) => project.rawMaterials.voice)?.rawMaterials.voice
  const confirmedEntries = AVATAR_VIEWS.map((view) => ({
    ...view,
    image: featuredAvatar?.confirmedImages[view.id],
  })).filter((entry) => Boolean(entry.image))
  const hasConfirmedImages = confirmedEntries.length > 0
  const avatarConsents = featuredAvatar
    ? consents.filter(
        (record) =>
          record.avatarProfileId === featuredAvatar.id &&
          record.consentType !== "service_terms" &&
          record.consentType !== "public_showcase"
      )
    : []

  return (
    <Card role="region" aria-labelledby="profile-avatar-title">
      <CardHeader>
        <CardTitle>
          <h2 id="profile-avatar-title">{t("我的数字人", "My Avatar")}</h2>
        </CardTitle>
        {avatarDraft && (
          <CardDescription className="text-xs">
            {t("已保存新的形象草稿。", "New avatar materials saved as a draft.")}
          </CardDescription>
        )}
        <CardAction>
          <Button
            ref={editorTrigger}
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setEditorSession((session) => session + 1)
              setEditorOpen(true)
            }}
          >
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            {t("更新形象", "Update avatar")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className={cn(
        "grid items-start gap-4",
        (voice || featuredAvatar?.appearancePreferences) && "md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
      )}>
        {hasConfirmedImages ? (
          <div
            className={cn(
              "grid gap-2 sm:gap-3",
              confirmedEntries.length === 1
                ? "max-w-[200px] grid-cols-1"
                : "grid-cols-3"
            )}
          >
            {confirmedEntries.map(({ id, image, zh: titleZh, en: titleEn }) => {
              const title =
                confirmedEntries.length === 1
                  ? t("已确认定妆照", "Confirmed Look")
                  : zh
                    ? titleZh
                    : titleEn
              return (
                <figure key={id} className="min-w-0">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-muted">
                    {image ? (
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={t(`放大查看${title}`, `Inspect ${title}`)}
                        className="size-full rounded-none p-0 focus-visible:ring-inset"
                        onClick={() => setLightbox({ title, fileId: image.fileId })}
                      >
                        <ResolvedPortrait fileId={image.fileId} alt="" className="size-full object-cover object-top" />
                        <span className="absolute end-1.5 top-1.5 rounded-sm bg-card p-1 shadow-xs">
                          <Maximize2 aria-hidden="true" />
                        </span>
                      </Button>
                    ) : (
                      <div className="flex size-full items-center justify-center p-1 text-center text-xs text-muted-foreground">
                        {t("待确认", "Pending")}
                      </div>
                    )}
                  </div>
                  <figcaption className="mt-1.5 text-xs text-muted-foreground">{title}</figcaption>
                </figure>
              )
            })}
          </div>
        ) : (
          <Empty className="gap-3 border bg-card p-4">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UserCheck aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>
                {featuredAvatar
                  ? t("三视角数字人尚未定妆确认", "3-view avatar pending confirmation")
                  : t("尚未建立专属数字人资产", "No digital avatar yet")}
              </EmptyTitle>
              <EmptyDescription>
                {t(
                  "选定三视角照片后可在此复用。",
                  "Confirm your 3-view photos to reuse your avatar here."
                )}
              </EmptyDescription>
            </EmptyHeader>
            {!featuredAvatar && (
              <EmptyContent>
                <Button size="sm" onClick={() => setWizardMode(avatarDraft ? "draft" : "current")}>
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  {t("新建视频", "New video")}
                </Button>
              </EmptyContent>
            )}
          </Empty>
        )}

        {(voice || featuredAvatar?.appearancePreferences) && (
          <div className="flex min-w-0 flex-col gap-3">
            {voice && <SavedVoicePreview voice={voice} />}
            {featuredAvatar?.appearancePreferences && (
              <p className="text-xs text-muted-foreground wrap-anywhere">
                <span className="font-medium text-foreground">{t("造型偏好", "Appearance preferences")}</span>
                {" · "}{featuredAvatar.appearancePreferences}
              </p>
            )}
          </div>
        )}
      </CardContent>
      {(featuredAvatar || avatarDraft) && (
        <CardFooter className="flex-wrap gap-2">
          {pendingIdentityProject && needsIdentity && (
            <Button size="sm" asChild>
              <Link to={href("video-review", { project: pendingIdentityProject.id })}>
                {t("前往挑选定妆照", "Choose your look photo")}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          )}
          {featuredAvatar && (
            <Button
              type="button"
              size="sm"
              variant={needsIdentity ? "outline" : "default"}
              onClick={() => setWizardMode("current")}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              {featuredAvatar.status === "ready"
                ? t("用此形象新建视频", "New video with avatar")
                : t("新建视频", "New video")}
            </Button>
          )}
          {avatarDraft && featuredAvatar && (
            <Button type="button" size="sm" variant="outline" onClick={() => setWizardMode("draft")}>
              {t("使用草稿素材制作视频", "Create video with draft materials")}
            </Button>
          )}
          {avatarConsents.length > 0 && <AvatarConsentDetails records={avatarConsents} />}
        </CardFooter>
      )}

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
                <DialogTitle>{lightbox.title}</DialogTitle>
                <DialogDescription className="text-xs">
                  {t("已确认归档的数字人定妆照", "Confirmed digital avatar portrait")}
                </DialogDescription>
              </DialogHeader>
              <div className="overflow-hidden rounded-xl border bg-muted/30">
                <ResolvedPortrait
                  fileId={lightbox.fileId}
                  alt={lightbox.title}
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
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AvatarEditorDialog
        key={editorSession}
        open={editorOpen}
        source={avatarDraft ?? featuredAvatar}
        onClose={() => setEditorOpen(false)}
        onReturnFocus={() => editorTrigger.current?.focus({ preventScroll: true })}
      />
      {wizardMode && (
        <V6CreateWizardDialog
          open
          onOpenChange={(open) => { if (!open) setWizardMode(null) }}
          forceNewAvatar={wizardMode === "draft"}
        />
      )}
    </Card>
  )
}

export function V6AvatarVersionHistory() {
  const { t, zh } = usePortal()
  const { avatars } = useV6Studio()
  const versions = avatars.filter((avatar) => avatar.status !== "draft")
  if (versions.length < 2) return null

  return (
    <Card size="sm">
      <CardHeader className="border-b">
        <CardTitle className="text-sm">
          {t("历史形象版本", "Avatar Versions")}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-4">
        <ItemGroup>
          {versions.map((av) => (
            <Item key={av.id} variant="outline" size="sm">
              <ItemContent>
                <ItemTitle className="text-xs">
                  <span className="font-mono">v{av.versionNumber}</span>
                  <span>{av.displayName}</span>
                  {av.isActive && (
                    <Badge variant="default" className="text-[0.625rem]">
                      {t("当前默认", "Active")}
                    </Badge>
                  )}
                </ItemTitle>
                <ItemDescription className="text-[0.6875rem]">
                  {zh
                    ? AVATAR_STATUS_META[av.status].zh
                    : AVATAR_STATUS_META[av.status].en}{" "}
                  · {formatDateTime(av.confirmedAt || av.createdAt, zh)}
                </ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
      </CardContent>
    </Card>
  )
}

// ============================================================================
// 2. Default Brand Profile Editor
// ============================================================================
export function V6BrandProfileSection() {
  const { t } = usePortal()
  const { defaultBrandProfile: brand } = useV6Studio()
  const [editing, setEditing] = useState(false)
  const editTrigger = useRef<HTMLButtonElement>(null)
  const prefersReducedMotion = useReducedMotion()
  const transition = { duration: prefersReducedMotion ? 0 : 0.18, ease: "easeOut" as const }
  const brandFields = [
    [t("姓名", "Name"), brand?.displayName],
    [t("职位", "Title"), brand?.titleOrRole],
    [t("公司 / 品牌", "Company / brand"), brand?.company],
    [t("公开电话", "Public phone"), brand?.phone],
    [t("公开邮箱", "Public email"), brand?.publicEmail],
    [t("官网", "Website"), brand?.website],
  ].filter(([, value]) => Boolean(value?.trim()))

  function closeEditor() {
    setEditing(false)
    requestAnimationFrame(() => editTrigger.current?.focus({ preventScroll: true }))
  }

  return (
    <Card className="@container/brand" role="region" aria-labelledby="profile-brand-title">
      <CardHeader>
        <CardTitle><h2 id="profile-brand-title">{t("默认品牌名片", "Default Brand Profile")}</h2></CardTitle>
        {!editing && (
          <CardAction>
            <Button
              ref={editTrigger}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("编辑品牌名片", "Edit brand profile")}
              onClick={() => setEditing(true)}
            >
              <Pencil aria-hidden="true" />
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <SmoothHeight className="relative">
        <AnimatePresence initial={false} mode="popLayout">
          {editing ? (
            <motion.div
              key="edit"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={transition}
            >
              <BrandProfileEditor onExit={closeEditor} />
            </motion.div>
          ) : (
            <motion.div
              key="summary"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={transition}
            >
              <CardContent className="flex flex-col gap-4">
                {brandFields.length ? (
                  <dl className="grid gap-x-6 gap-y-4 @sm/brand:grid-cols-2 @[36rem]/brand:grid-cols-3">
                    {brandFields.map(([label, value]) => (
                      <div key={label} className="min-w-0">
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="mt-1 text-sm wrap-anywhere">{value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {t("尚未填写品牌联系信息。", "No brand contact details yet.")}
                  </p>
                )}
                {brand?.includeLogo && brand.logoFileId && (
                  <ResolvedPortrait
                    fileId={brand.logoFileId}
                    alt={t("品牌标志", "Brand logo")}
                    className="h-14 w-28 object-contain object-left"
                  />
                )}
                <dl className="flex flex-wrap gap-x-6 gap-y-2 border-t pt-3 text-xs">
                  <div className="flex items-baseline gap-2">
                    <dt className="text-muted-foreground">{t("片尾名片", "Ending card")}</dt>
                    <dd>{brand?.includeEndingCard === false ? t("关闭", "Off") : t("开启", "On")}</dd>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <dt className="text-muted-foreground">{t("屏幕字幕", "On-screen captions")}</dt>
                    <dd>{brand?.includeSubtitles === false ? t("关闭", "Off") : t("开启", "On")}</dd>
                  </div>
                </dl>
              </CardContent>
            </motion.div>
          )}
        </AnimatePresence>
      </SmoothHeight>
    </Card>
  )
}

function BrandProfileEditor({ onExit }: { onExit: () => void }) {
  const { t } = usePortal()
  const isPresent = useIsPresent()
  const { defaultBrandProfile, saveBrandProfile } = useV6Studio()

  const [includeEndingCard, setIncludeEndingCard] = useState(
    defaultBrandProfile?.includeEndingCard ?? true
  )
  const [displayName, setDisplayName] = useState(
    defaultBrandProfile?.displayName ?? ""
  )
  const [titleOrRole, setTitleOrRole] = useState(
    defaultBrandProfile?.titleOrRole ?? ""
  )
  const [company, setCompany] = useState(defaultBrandProfile?.company ?? "")
  const [phone, setPhone] = useState(defaultBrandProfile?.phone ?? "")
  const [publicEmail, setPublicEmail] = useState(
    defaultBrandProfile?.publicEmail ?? ""
  )
  const [website, setWebsite] = useState(defaultBrandProfile?.website ?? "")
  const [includeLogo, setIncludeLogo] = useState(
    defaultBrandProfile?.includeLogo ?? false
  )
  const [logoFileId, setLogoFileId] = useState<string | null>(
    defaultBrandProfile?.logoFileId ?? null
  )
  const [logoFileName, setLogoFileName] = useState<string | null>(
    defaultBrandProfile?.logoFileName ?? null
  )
  const [includeSubtitles, setIncludeSubtitles] = useState(
    defaultBrandProfile?.includeSubtitles ?? true
  )
  const [savingBrand, setSavingBrand] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [resolvedLogo, setResolvedLogo] = useState<{
    fileId: string
    url: string
  } | null>(null)

  useEffect(() => {
    if (!logoFileId || isDirectUrl(logoFileId)) return
    let active = true
    let revoke: (() => void) | undefined
    void resolveFileSource(logoFileId).then((res) => {
      if (!active) {
        res?.revoke?.()
        return
      }
      if (res?.url) {
        revoke = res.revoke
        setResolvedLogo({ fileId: logoFileId, url: res.url })
      }
    })
    return () => {
      active = false
      revoke?.()
    }
  }, [logoFileId])

  const logoPreviewUrl = !logoFileId
    ? null
    : isDirectUrl(logoFileId)
      ? logoFileId
      : resolvedLogo?.fileId === logoFileId
        ? resolvedLogo.url
        : null

  async function handleLogoUpload(files: File[]) {
    const file = files[0]
    if (!file) return
    setUploadingLogo(true)
    try {
      const localUrl = await readAsDataUrl(file)
      let nextFileId = localUrl
      try {
        const remote = await uploadProjectFiles("brand-profile", "branding", [
          file,
        ])
        nextFileId = remote[0].fileId
      } catch {
        nextFileId = localUrl
      }
      setResolvedLogo({ fileId: nextFileId, url: localUrl })
      setLogoFileId(nextFileId)
      setLogoFileName(file.name)
      setIncludeLogo(true)
      toast.success(t("品牌 Logo 已上传", "Brand logo uploaded"))
    } finally {
      setUploadingLogo(false)
    }
  }

  async function handleSaveBrand() {
    if (!isPresent || savingBrand) return
    setSavingBrand(true)
    try {
      const saved = await saveBrandProfile({
        id: defaultBrandProfile?.id,
        includeEndingCard,
        displayName: displayName.trim(),
        titleOrRole: titleOrRole.trim(),
        company: company.trim(),
        phone: phone.trim(),
        publicEmail: publicEmail.trim(),
        website: website.trim(),
        includeLogo,
        logoFileId,
        logoFileName,
        includeSubtitles,
        isDefault: true,
      })
      if (saved) {
        toast.success(
          t("默认品牌名片已保存，后续新建视频将自动带入。", "Brand profile saved.")
        )
        onExit()
      } else {
        toast.error(t("保存失败，请重试", "Could not save brand profile"))
      }
    } finally {
      setSavingBrand(false)
    }
  }

  return (
    <div inert={!isPresent}>
      <CardContent>
        <FieldGroup>
          <Field orientation="horizontal">
            <Switch
              id="prof-ending-card"
              autoFocus
              checked={includeEndingCard}
              onCheckedChange={setIncludeEndingCard}
            />
            <FieldContent>
              <FieldLabel htmlFor="prof-ending-card">
                {t("默认添加片尾名片", "Include ending card")}
              </FieldLabel>
              <FieldDescription className="text-xs">
                {t(
                  "仅展示此处填写的公开信息，不暴露账号邮箱。",
                  "Shows only public details entered below."
                )}
              </FieldDescription>
            </FieldContent>
          </Field>

          <Collapsible open={includeEndingCard}>
            <CollapsibleContent className="-mx-1">
              <div className="grid grid-cols-1 gap-5 px-1 pt-2 pb-1.5 lg:grid-cols-5">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:col-span-3">
                  <Field>
                    <FieldLabel htmlFor="prof-brand-name">
                      {t("展示姓名", "Display name")}
                    </FieldLabel>
                    <InputGroup>
                      <InputGroupAddon>
                        <User aria-hidden="true" />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="prof-brand-name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Sarah Lin"
                      />
                    </InputGroup>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="prof-brand-role">
                      {t("头衔 / 职业", "Title or role")}
                    </FieldLabel>
                    <InputGroup>
                      <InputGroupAddon>
                        <Briefcase aria-hidden="true" />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="prof-brand-role"
                        value={titleOrRole}
                        onChange={(e) => setTitleOrRole(e.target.value)}
                        placeholder={t("管理合伙人", "Managing Partner")}
                      />
                    </InputGroup>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="prof-brand-company">
                      {t("公司 / 品牌", "Company")}
                    </FieldLabel>
                    <InputGroup>
                      <InputGroupAddon>
                        <Building2 aria-hidden="true" />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="prof-brand-company"
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        placeholder="Northstar Advisory"
                      />
                    </InputGroup>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="prof-brand-phone">
                      {t("公开联系电话", "Public phone")}
                    </FieldLabel>
                    <InputGroup>
                      <InputGroupAddon>
                        <Phone aria-hidden="true" />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="prof-brand-phone"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="(415) 555-0194"
                      />
                    </InputGroup>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="prof-brand-email">
                      {t("公开联系邮箱", "Public email")}
                    </FieldLabel>
                    <InputGroup>
                      <InputGroupAddon>
                        <Mail aria-hidden="true" />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="prof-brand-email"
                        value={publicEmail}
                        onChange={(e) => setPublicEmail(e.target.value)}
                        placeholder="hello@company.com"
                      />
                    </InputGroup>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="prof-brand-web">
                      {t("官网 / 链接", "Website")}
                    </FieldLabel>
                    <InputGroup>
                      <InputGroupAddon>
                        <Globe aria-hidden="true" />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="prof-brand-web"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                        placeholder="yourcompany.com"
                      />
                    </InputGroup>
                  </Field>
                </div>

                <div className="flex flex-col gap-2 lg:col-span-2">
                  <span className="text-xs text-muted-foreground">
                    {t("片尾名片示意", "Ending card preview")}
                  </span>
                  <div className="flex aspect-video flex-col items-center justify-center rounded-xl bg-foreground px-5 py-6 text-center text-background">
                    {includeLogo && logoPreviewUrl && (
                      <img
                        src={logoPreviewUrl}
                        alt={logoFileName || "Logo"}
                        className="mb-2.5 max-h-9 max-w-28 object-contain"
                      />
                    )}
                    <p className="text-lg font-semibold">
                      {displayName || t("展示姓名", "Display Name")}
                    </p>
                    {(titleOrRole || company) && (
                      <p className="mt-0.5 text-xs text-white/75">
                        {[titleOrRole, company].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    {(phone || publicEmail || website) && (
                      <div className="mt-2.5 flex flex-wrap justify-center gap-x-2.5 gap-y-0.5 text-[0.6875rem] text-white/65">
                        {phone && <span>{phone}</span>}
                        {publicEmail && <span>{publicEmail}</span>}
                        {website && <span>{website}</span>}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>

          <Separator />

          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-3 rounded-lg border p-3.5">
              <Field orientation="horizontal">
                <Switch
                  id="prof-logo-switch"
                  checked={includeLogo}
                  onCheckedChange={setIncludeLogo}
                />
                <FieldLabel htmlFor="prof-logo-switch">
                  {t("默认展示品牌 Logo", "Include brand logo")}
                </FieldLabel>
              </Field>
              <Collapsible open={includeLogo}>
                <CollapsibleContent className="-mx-1">
                  <div className="flex flex-col gap-2 px-1 pb-1">
                    {logoFileName && (
                      <div className="flex items-center gap-2 rounded-lg border bg-card p-2">
                        <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted/30 p-1">
                          {logoPreviewUrl ? (
                            <img
                              src={logoPreviewUrl}
                              alt={logoFileName}
                              className="size-full object-contain"
                            />
                          ) : (
                            <ImagePlus
                              className="size-4 text-muted-foreground"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <span className="min-w-0 flex-1 truncate text-xs font-medium">
                          {logoFileName}
                        </span>
                        {logoPreviewUrl && (
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="ghost"
                                aria-label={t("预览 Logo", "Preview logo")}
                              >
                                <Eye aria-hidden="true" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent align="end" className="w-64 p-2.5">
                              <div className="grid grid-cols-2 gap-2">
                                <div className="flex h-20 items-center justify-center rounded-lg border bg-card p-2">
                                  <img
                                    src={logoPreviewUrl}
                                    alt={logoFileName}
                                    className="max-h-full max-w-full object-contain"
                                  />
                                </div>
                                <div className="flex h-20 items-center justify-center rounded-lg border bg-foreground p-2">
                                  <img
                                    src={logoPreviewUrl}
                                    alt={logoFileName}
                                    className="max-h-full max-w-full object-contain"
                                  />
                                </div>
                              </div>
                            </PopoverContent>
                          </Popover>
                        )}
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          aria-label={t("移除 Logo", "Remove logo")}
                          onClick={() => {
                            setLogoFileId(null)
                            setLogoFileName(null)
                            setResolvedLogo(null)
                          }}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                    <FileUpload
                      accept="image/png,image/svg+xml,image/webp,image/jpeg"
                      disabled={uploadingLogo}
                      onAccept={(files) => void handleLogoUpload(files)}
                    >
                      <FileUploadDropzone className="flex-row items-center justify-between gap-2 rounded-lg border border-dashed bg-muted/20 px-3 py-2">
                        <span className="truncate text-xs text-muted-foreground">
                          PNG / SVG / WebP
                        </span>
                        <FileUploadTrigger asChild>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={uploadingLogo}
                          >
                            <Upload
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                            {logoFileName
                              ? t("更换 Logo", "Replace")
                              : t("上传 Logo", "Upload")}
                          </Button>
                        </FileUploadTrigger>
                      </FileUploadDropzone>
                    </FileUpload>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </div>

            <div className="flex flex-col gap-2 rounded-lg border p-3.5">
              <Field orientation="horizontal">
                <Switch
                  id="prof-subtitles-switch"
                  checked={includeSubtitles}
                  onCheckedChange={setIncludeSubtitles}
                />
                <FieldContent>
                  <FieldLabel htmlFor="prof-subtitles-switch">
                    {t("默认开启字幕", "Include subtitles")}
                  </FieldLabel>
                </FieldContent>
              </Field>
            </div>
          </div>
        </FieldGroup>
      </CardContent>
      <CardFooter className="flex-wrap justify-end gap-2">
        <Button type="button" size="sm" variant="outline" disabled={savingBrand || uploadingLogo} onClick={onExit}>
          {t("取消", "Cancel")}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={savingBrand || uploadingLogo}
          onClick={() => void handleSaveBrand()}
        >
          {savingBrand && <Spinner data-icon="inline-start" />}
          {t("保存默认品牌名片", "Save Brand Profile")}
        </Button>
      </CardFooter>
    </div>
  )
}
