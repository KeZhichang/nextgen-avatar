import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import {
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Eye,
  FileAudio,
  Globe,
  ImagePlus,
  Mail,
  Maximize2,
  Phone,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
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
import { usePortal } from "./demo"
import { resolveFileSource, uploadProjectFiles } from "./files"
import {
  AppMorphIcon,
  statusMorphSpring,
  v6AvatarReadyMorphIcons,
} from "./morph-icons"
import { V6CreateWizardDialog } from "./v6-create"
import { useV6Studio } from "./v6-store"
import type {
  AvatarStatus,
  CandidateCategory,
  ConsentRecord,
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
          className="w-full rounded-lg border bg-card px-2 py-1.5"
        >
          <MediaPlayerAudio src={src} preload="metadata" />
          <MediaPlayerControls className="static flex items-center gap-1.5 bg-transparent p-0 text-foreground">
            <MediaPlayerPlay aria-label={t("播放或暂停", "Play or pause")} />
            <MediaPlayerSeek className="flex-1" />
            <MediaPlayerTime className="shrink-0 font-mono text-[0.6875rem]" />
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
    zh: "待三类人物确认",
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
    zh: "素材所有权与制作处理授权",
    en: "Likeness & voice processing authorization",
  },
  digital_avatar_creation: {
    zh: "专属数字肖像与声音模型创建授权",
    en: "Private digital avatar & voice creation",
  },
  service_terms: {
    zh: "服务条款与隐私说明",
    en: "Service Terms & Privacy Policy",
  },
  future_reuse: {
    zh: "账户内数字人与声音复用授权（可选）",
    en: "Reuse confirmed avatar & voice (Optional)",
  },
  public_showcase: {
    zh: "脱敏成片官网案例展示授权（可选）",
    en: "Public portfolio showcase (Optional)",
  },
}

// ============================================================================
// 1. My Avatar Assets Section
// ============================================================================
export function V6MyAvatarSection() {
  const { t, zh, href } = usePortal()
  const { avatars, activeAvatar, projects } = useV6Studio()
  const [wizardOpen, setWizardOpen] = useState(false)
  const [forceNewAvatar, setForceNewAvatar] = useState(false)
  const [lightbox, setLightbox] = useState<{
    title: string
    fileId: string
  } | null>(null)

  const featuredAvatar = activeAvatar ?? avatars[0] ?? null
  const pendingIdentityProject = useMemo(
    () => projects.find((p) => p.status === "awaiting_identity"),
    [projects]
  )

  const fallbackVoice = useMemo(() => {
    if (featuredAvatar?.voiceSample) return featuredAvatar.voiceSample
    const withVoice = projects.find((p) => Boolean(p.rawMaterials.voice))
    return withVoice?.rawMaterials.voice ?? null
  }, [featuredAvatar, projects])

  const confirmedEntries = AVATAR_VIEWS.map((view) => ({
    ...view,
    image: featuredAvatar?.confirmedImages[view.id],
  }))
  const hasConfirmedImages = confirmedEntries.some((item) => Boolean(item.image))

  return (
    <div className="flex flex-col gap-5">
      {featuredAvatar ? (
        <Card>
          <CardHeader className="border-b">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base">
                    {featuredAvatar.displayName}
                  </CardTitle>
                  <Badge variant="secondary" className="font-mono text-[0.6875rem]">
                    v{featuredAvatar.versionNumber}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn(
                      "gap-1.5 text-xs font-medium",
                      AVATAR_STATUS_META[featuredAvatar.status].tone
                    )}
                  >
                    <AppMorphIcon
                      icon={
                        featuredAvatar.status === "ready"
                          ? v6AvatarReadyMorphIcons.active
                          : v6AvatarReadyMorphIcons.idle
                      }
                      spring={statusMorphSpring}
                      size={13}
                      className="size-3.5"
                    />
                    {zh
                      ? AVATAR_STATUS_META[featuredAvatar.status].zh
                      : AVATAR_STATUS_META[featuredAvatar.status].en}
                  </Badge>
                </div>
                <CardDescription className="text-xs">
                  {featuredAvatar.status === "ready"
                    ? t(
                        `确认时间：${formatDateTime(featuredAvatar.confirmedAt, true)} · 创建新视频时自动复用，套餐用尽不影响资产保存。`,
                        `Confirmed ${formatDateTime(featuredAvatar.confirmedAt, false)} · Automatically reused for future videos.`
                      )
                    : t(
                        "完成三视角候选图挑选确认后，这里将展示您的正式专属数字人定妆资产。",
                        "Once you confirm your 3-view identity options, your reusable avatar will appear here."
                      )}
                </CardDescription>
              </div>
              {pendingIdentityProject && featuredAvatar.status !== "ready" && (
                <Button size="sm" asChild>
                  <Link
                    to={href("video-review", {
                      project: pendingIdentityProject.id,
                    })}
                  >
                    {t("前往完成 18 选 3", "Choose Identity")}
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </Link>
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-4 pt-4">
            {hasConfirmedImages ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {confirmedEntries.map((item) => (
                  <div
                    key={item.id}
                    className="group flex flex-col gap-1.5 rounded-xl border bg-card p-2"
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-muted/40">
                      {item.image ? (
                        <>
                          <ResolvedPortrait
                            fileId={item.image.fileId}
                            alt={zh ? item.zh : item.en}
                            className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="secondary"
                            aria-label={t("放大查看", "Inspect")}
                            className="absolute top-2 right-2 bg-card/90 shadow-xs backdrop-blur-xs"
                            onClick={() =>
                              setLightbox({
                                title: zh ? item.zh : item.en,
                                fileId: item.image!.fileId,
                              })
                            }
                          >
                            <Maximize2 aria-hidden="true" />
                          </Button>
                        </>
                      ) : (
                        <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
                          {t("待确认", "Pending")}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between px-0.5 text-xs">
                      <span className="font-medium text-foreground">
                        {zh ? item.zh : item.en}
                      </span>
                      {item.image && (
                        <CheckCircle2
                          className="size-3.5 text-emerald-600"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Alert>
                <UserCheck aria-hidden="true" />
                <AlertTitle>
                  {t("三视角数字人尚未定妆确认", "3-view avatar pending confirmation")}
                </AlertTitle>
                <AlertDescription className="text-xs">
                  {t(
                    "提交首个视频需求并完成正脸、侧脸与半身三视角选图确认后，您的 3 张定妆照将自动归档至此。",
                    "Your 3 confirmed avatar portraits will be saved here after your first identity confirmation."
                  )}
                </AlertDescription>
              </Alert>
            )}

            {fallbackVoice && <SavedVoicePreview voice={fallbackVoice} />}

            {featuredAvatar.appearancePreferences && (
              <div className="rounded-lg border bg-muted/20 px-3.5 py-2.5 text-xs">
                <span className="font-medium text-foreground">
                  {t("默认外观与造型偏好：", "Appearance preferences: ")}
                </span>
                <span className="text-muted-foreground">
                  {featuredAvatar.appearancePreferences}
                </span>
              </div>
            )}
          </CardContent>

          <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setForceNewAvatar(true)
                setWizardOpen(true)
              }}
            >
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              {t("申请创建 / 更新新形象版本", "Create / Update Avatar Version")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setForceNewAvatar(false)
                setWizardOpen(true)
              }}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              {t("使用此数字人制作新视频", "Create Video with Avatar")}
            </Button>
          </CardFooter>
        </Card>
      ) : (
        <Empty className="border bg-card py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UserCheck aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              {t("尚未建立专属数字人资产", "No digital avatar yet")}
            </EmptyTitle>
            <EmptyDescription>
              {t(
                "创建您的第一条视频并完成三视角选图确认后，专属数字人与声音将长期保存在此供一键复用。",
                "Start your first video and confirm your 3-view identity to save your reusable avatar here."
              )}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              size="sm"
              onClick={() => {
                setForceNewAvatar(true)
                setWizardOpen(true)
              }}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              {t("开始创建第一条视频", "Start First Video")}
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {avatars.length > 1 && (
        <Card size="sm">
          <CardHeader className="border-b">
            <CardTitle className="text-sm">
              {t("历史数字人版本记录", "Avatar Version History")}
            </CardTitle>
            <CardDescription className="text-xs">
              {t(
                "新版本确认前不会覆盖已生效旧版，历史项目引用的版本保持不变。",
                "Confirmed versions stay preserved until a new version is explicitly approved."
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <ItemGroup>
              {avatars.map((av) => (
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

      <V6CreateWizardDialog
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        forceNewAvatar={forceNewAvatar}
      />
    </div>
  )
}

// ============================================================================
// 2. Default Brand Profile Editor & Electronic Consent Records
// ============================================================================
export function V6BrandAndConsentsSection() {
  const { t, zh } = usePortal()
  const { defaultBrandProfile, saveBrandProfile, consents } = useV6Studio()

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
      } else {
        toast.error(t("保存失败，请重试", "Could not save brand profile"))
      }
    } finally {
      setSavingBrand(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Default Brand Profile Card */}
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-base">
            {t("默认品牌名片（Brand Profile）", "Default Brand Profile")}
          </CardTitle>
          <CardDescription className="text-xs">
            {t(
              "此处保存的片尾名片、Logo 与字幕偏好会在创建新视频时自动带入，仍可按单条视频自由微调。",
              "Saved ending card, logo, and subtitle preferences prefill automatically in new videos."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <FieldGroup>
            <Field orientation="horizontal">
              <Switch
                id="prof-ending-card"
                checked={includeEndingCard}
                onCheckedChange={setIncludeEndingCard}
              />
              <FieldContent>
                <FieldLabel htmlFor="prof-ending-card">
                  {t("默认添加片尾名片（Ending Card）", "Include ending card by default")}
                </FieldLabel>
                <FieldDescription className="text-xs">
                  {t(
                    "仅展示您主动填写的公开信息，不会自动暴露账号邮箱。",
                    "Shows only public details you enter below."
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
                      {t("默认开启屏幕字幕", "Include subtitles by default")}
                    </FieldLabel>
                    <FieldDescription className="text-xs">
                      {t(
                        "开启后团队会为成片自动匹配品牌风格字幕。",
                        "Studio adds clean on-screen captions matching your brand."
                      )}
                    </FieldDescription>
                  </FieldContent>
                </Field>
              </div>
            </div>
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-end border-t bg-muted/20">
          <Button
            type="button"
            size="sm"
            disabled={savingBrand}
            onClick={() => void handleSaveBrand()}
          >
            {savingBrand && <Spinner data-icon="inline-start" />}
            {t("保存默认品牌名片", "Save Brand Profile")}
          </Button>
        </CardFooter>
      </Card>

      {/* Electronic Consent Records Card */}
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4" aria-hidden="true" />
            {t("电子肖像与声音授权记录", "Electronic Consent Records")}
          </CardTitle>
          <CardDescription className="text-xs">
            {t(
              "您每次提交制作需求时独立勾选的授权条款、签署人与时间均留痕保存。",
              "Timestamped records of every independent likeness, voice, and service authorization."
            )}
          </CardDescription>
          <CardAction>
            <Badge variant="secondary" className="font-mono text-[0.6875rem]">
              {consents.length}
            </Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 pt-4">
          {consents.length > 0 ? (
            <ItemGroup>
              {consents.slice(0, 15).map((rec) => {
                const label = CONSENT_TYPE_LABELS[rec.consentType]
                return (
                  <Item key={rec.id} variant="outline" size="sm">
                    <ItemMedia
                      variant="icon"
                      className="rounded-md border bg-muted/40 p-1.5 text-muted-foreground"
                    >
                      <ShieldCheck className="size-3.5" aria-hidden="true" />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle className="flex-wrap gap-1.5 text-xs">
                        <span>{zh ? label.zh : label.en}</span>
                        <Badge
                          variant={rec.accepted ? "default" : "secondary"}
                          className="text-[0.625rem]"
                        >
                          {rec.accepted
                            ? t("已同意", "Accepted")
                            : t("未勾选", "Declined")}
                        </Badge>
                      </ItemTitle>
                      <ItemDescription className="font-mono text-[0.6875rem]">
                        {rec.signerName} · v{rec.termsVersion} ·{" "}
                        {formatDateTime(rec.acceptedAt, zh)}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      {rec.revokedAt && (
                        <Badge variant="outline" className="text-[0.625rem]">
                          {t("已撤回", "Revoked")}
                        </Badge>
                      )}
                    </ItemActions>
                  </Item>
                )
              })}
            </ItemGroup>
          ) : (
            <p className="rounded-lg border border-dashed bg-muted/20 py-6 text-center text-xs text-muted-foreground">
              {t(
                "提交首个视频制作需求后，您的独立电子授权留痕将自动归档显示在此。",
                "Your electronic consent records will appear here after your first video submission."
              )}
            </p>
          )}

          <Alert>
            <ShieldCheck aria-hidden="true" />
            <AlertDescription className="text-xs leading-relaxed">
              {t(
                "您的照片、录音、数字人模型与授权记录独立存储管理。如需申请查阅、导出、删除素材或撤回后续使用授权，请联系 support@nextgenavatar.com。",
                "Your photos, voice, avatar assets, and consents are managed separately. Contact support@nextgenavatar.com to request access, export, deletion, or consent withdrawal."
              )}
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </div>
  )
}
