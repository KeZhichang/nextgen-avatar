import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router"
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react"
import { startOfToday } from "date-fns"
import {
  AlertCircle,
  Briefcase,
  Building2,
  Calendar as CalendarIcon,
  Camera,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  Edit3,
  Eye,
  FileAudio,
  Film,
  Globe,
  ImagePlus,
  Mail,
  Mic,
  Phone,
  RefreshCw,
  RotateCcw,
  ScanFace,
  ShieldCheck,
  Sun,
  Ticket,
  Trash2,
  Upload,
  User,
  UserCheck,
  Video,
  X,
} from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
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
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadItem,
  FileUploadItemDelete,
  FileUploadItemMetadata,
  FileUploadItemPreview,
  FileUploadItemProgress,
  FileUploadList,
  FileUploadTrigger,
} from "@/components/ui/file-upload"
import { Input } from "@/components/ui/input"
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Progress } from "@/components/ui/progress"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { getSupabaseClient } from "@/lib/supabase"
import { useDemo, usePortal } from "./demo"
import { downloadFile, resolveFileSource, uploadProjectFiles, type UploadedFileRecord } from "./files"
import { SmoothHeight } from "./layout"
import {
  createAuthorizationLink,
  getAuthorizationLinkByToken,
  type DepictedAuthorizationLink,
} from "./legal/legal-acceptance-store"
import {
  LegalCheckboxRow,
  LegalDocLink,
} from "./legal/legal-components"
import {
  REGULATED_PROFESSIONS_ACK_TEXT,
  SCHEDULE_1_PART_E_SHOWCASE_TEXT,
} from "./legal/legal-registry"
import {
  AppMorphIcon,
  checkoutPlanMorphIcons,
  navMorphSpring,
  statusMorphSpring,
  v6ContentModeMorphIcons,
  v6PhotoSlotMorphIcons,
  v6VideoRecordMorphIcons,
  v6VoiceRecordMorphIcons,
} from "./morph-icons"
import {
  consumeSseStream,
  type PlannerLang,
  PlannerLangToggle,
  StreamingScriptViewport,
} from "./planner-stream-primitives"
import { V6_ACADEMY_PRESETS, V6_INDUSTRIES } from "./v6-academy"
import { computeExtraRuntimeBlocks } from "./v6-entitlements"
import {
  buildVideoAuthorizationStatement,
  CREATIVE_BRIEF_APPEARANCE_OPTIONS,
  CREATIVE_BRIEF_ENVIRONMENT_OPTIONS,
  CREATIVE_BRIEF_PERFORMANCE_OPTIONS,
  CREATIVE_BRIEF_WARDROBE_OPTIONS,
  formatSpokenLanguageLabel,
  getCreativeBriefLabels,
  getMissingCreativeBriefReferences,
  normalizeCreativeBrief,
  V6_PHOTO_QUALITY_REMINDER,
  V6_VOICE_READING_SCRIPTS,
  v6SpringTransition,
  type AvatarProfile,
  type CandidateCategory,
  type EntitlementSummaryMap,
  type ProjectAboutSnapshot,
  type ProjectBrandingSpec,
  type ProjectContentSpec,
  type ProjectCreativeBrief,
  type ProjectRawMaterials,
  type UploadedMediaRef,
  type VideoProject,
} from "./v6-types"
import {
  defaultVideoStylePreviews,
  loadVideoStylePreviews,
  useVideoStylePreview,
  type VideoStylePreviews,
} from "./video-style-previews"

const PHOTO_MAX_BYTES = 15 * 1024 * 1024
export const VOICE_MAX_BYTES = 20 * 1024 * 1024
export const VOICE_MAX_SECONDS = 15
const AUTH_VIDEO_MAX_BYTES = 100 * 1024 * 1024
const AUTH_VIDEO_MAX_SECONDS = 45
const AUTH_VIDEO_MIN_SECONDS = 10

export type WizardConsentState = {
  depictedMode: "self" | "someone_else"
  otherPersonName: string
  otherPersonEmail: string
  authLinkToken?: string
  acceptSchedule1: boolean
  typedSignature: string
  confirmSubmission: boolean
  futureReuse: boolean
  publicShowcase: boolean
}

export function createDefaultWizardConsentState(
  defaultName = ""
): WizardConsentState {
  return {
    depictedMode: "self",
    otherPersonName: "",
    otherPersonEmail: "",
    authLinkToken: undefined,
    acceptSchedule1: false,
    typedSignature: defaultName,
    confirmSubmission: false,
    futureReuse: false,
    publicShowcase: false,
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ""))
    reader.onerror = () => reject(new Error("read_failed"))
    reader.readAsDataURL(file)
  })
}

export function probeAudioDuration(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const audio = new Audio()
    audio.preload = "metadata"
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : null
      URL.revokeObjectURL(url)
      resolve(dur)
    }
    audio.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    audio.src = url
  })
}

function probeVideoDuration(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement("video")
    video.preload = "metadata"
    const finish = (duration: number | null) => {
      window.clearTimeout(timeout)
      video.onloadedmetadata = null
      video.onerror = null
      URL.revokeObjectURL(url)
      resolve(duration)
    }
    const timeout = window.setTimeout(() => finish(null), 10000)
    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : null
      finish(dur)
    }
    video.onerror = () => {
      finish(null)
    }
    video.src = url
  })
}

// Use mono PCM WAV. Downsample in the browser so the original video
// stays out of the transcription request and the request stays below server limits.
async function authorizationAudioAsWav(blob: Blob): Promise<Blob> {
  const AudioCtx = window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) throw new Error("audio_decode_unsupported")
  const context = new AudioCtx()
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer())
    if (!Number.isFinite(buffer.duration) || buffer.duration < AUTH_VIDEO_MIN_SECONDS || buffer.duration > AUTH_VIDEO_MAX_SECONDS) {
      throw new Error("audio_duration_invalid")
    }
    const sampleRate = 16000
    const count = Math.ceil(buffer.duration * sampleRate)
    const output = new ArrayBuffer(44 + count * 2)
    const view = new DataView(output)
    const writeString = (offset: number, text: string) => {
      for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
    }
    writeString(0, "RIFF")
    view.setUint32(4, 36 + count * 2, true)
    writeString(8, "WAVE")
    writeString(12, "fmt ")
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, sampleRate, true)
    view.setUint32(28, sampleRate * 2, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    writeString(36, "data")
    view.setUint32(40, count * 2, true)
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))
    if (!channels.length) throw new Error("audio_missing")
    let peak = 0
    for (let i = 0; i < count; i++) {
      const source = i * buffer.sampleRate / sampleRate
      const left = Math.min(buffer.length - 1, Math.floor(source))
      const right = Math.min(buffer.length - 1, left + 1)
      const fraction = source - left
      let sample = 0
      for (const channel of channels) sample += channel[left] * (1 - fraction) + channel[right] * fraction
      sample = Math.max(-1, Math.min(1, sample / channels.length))
      peak = Math.max(peak, Math.abs(sample))
      view.setInt16(44 + i * 2, sample < 0 ? sample * 32768 : sample * 32767, true)
    }
    if (peak < 0.003) throw new Error("audio_missing")
    return new Blob([output], { type: "audio/wav" })
  } finally {
    await context.close().catch(() => undefined)
  }
}

function blobAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("audio_read_failed"))
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : ""
      const comma = result.indexOf(",")
      if (comma < 0) reject(new Error("audio_read_failed"))
      else resolve(result.slice(comma + 1))
    }
    reader.readAsDataURL(blob)
  })
}

// ============================================================================
// Step 1 — About You
// ============================================================================
function ResolvedAvatarMiniThumb({
  fileId,
  alt,
}: {
  fileId?: string | null
  alt: string
}) {
  const [resolved, setResolved] = useState<{
    fileId: string
    url: string
  } | null>(null)

  useEffect(() => {
    if (!fileId || isDirectMediaUrl(fileId)) return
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

  const src = !fileId
    ? null
    : isDirectMediaUrl(fileId)
      ? fileId
      : resolved?.fileId === fileId
        ? resolved.url
        : null

  return (
    <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/40 text-muted-foreground">
      {src ? (
        <img src={src} alt={alt} className="size-full object-cover object-top" />
      ) : (
        <UserCheck className="size-4" aria-hidden="true" />
      )}
    </div>
  )
}

function ResolvedCompactVoiceBar({ voice }: { voice: UploadedMediaRef }) {
  const { t } = usePortal()
  const [resolved, setResolved] = useState<{
    fileId: string
    url: string
  } | null>(null)

  useEffect(() => {
    if (!voice.fileId || isDirectMediaUrl(voice.fileId)) return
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

  const src = isDirectMediaUrl(voice.fileId)
    ? voice.fileId
    : resolved?.fileId === voice.fileId
      ? resolved.url
      : null

  return (
    <div className="flex min-w-0 flex-1 items-center">
      {src ? (
        <MediaPlayer
          key={src}
          label={voice.name}
          fallbackDuration={voice.durationSec}
          autoHide={false}
          className="w-full min-w-0 overflow-hidden rounded-lg bg-brand-navy px-3 py-1.5 text-white"
        >
          <MediaPlayerAudio
            className="sr-only"
            src={src}
            preload="auto"
            playsInline
            onLoadedMetadata={(e) => {
              e.currentTarget.muted = false
              e.currentTarget.volume = 1
            }}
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
      ) : (
        <div className="flex w-full min-w-0 items-center gap-2 rounded-lg border bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
          <FileAudio className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{voice.name}</span>
        </div>
      )}
    </div>
  )
}

export function AuthorizationVideoSection({
  projectId,
  legalName,
  clientName,
  authorizationVideo,
  onChange,
  onUploadActivity,
  error,
}: {
  projectId: string
  legalName: string
  clientName?: string
  authorizationVideo?: UploadedMediaRef | null
  onChange: (next: UploadedMediaRef | null) => void
  onUploadActivity?: (change: number) => void
  error?: string
}) {
  const { t } = usePortal()
  const { authUser } = useDemo()
  const [inputMode, setInputMode] = useState<"record" | "upload">("record")
  const [recordModalOpen, setRecordModalOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [videoCheckError, setVideoCheckError] = useState<string | null>(null)
  const [videoCheckStage, setVideoCheckStage] = useState<"checking" | "uploading" | null>(null)
  const [videoUploadKey, setVideoUploadKey] = useState(0)
  const [localVideo, setLocalVideo] = useState<{
    fileId: string
    url: string
  } | null>(null)
  const [resolvedVideo, setResolvedVideo] = useState<{
    fileId: string
    url: string
  } | null>(null)

  const liveVideoRef = useRef<HTMLVideoElement | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const discardOnStopRef = useRef(false)
  const localObjectUrlRef = useRef<{ fileId: string; url: string } | null>(null)

  const attachLiveVideoRef = useCallback((el: HTMLVideoElement | null) => {
    liveVideoRef.current = el
    if (el && streamRef.current) {
      el.srcObject = streamRef.current
      void el.play().catch(() => undefined)
    }
  }, [])

  useEffect(() => {
    if (!recording || !recordModalOpen || !liveVideoRef.current || !streamRef.current) return
    const el = liveVideoRef.current
    el.srcObject = streamRef.current
    void el.play().catch(() => undefined)
  }, [recording, recordModalOpen])

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop()
      }
      streamRef.current?.getTracks().forEach((tr) => tr.stop())
      if (localObjectUrlRef.current) {
        URL.revokeObjectURL(localObjectUrlRef.current.url)
        localObjectUrlRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const fileId = authorizationVideo?.fileId
    if (
      !fileId ||
      isDirectMediaUrl(fileId) ||
      localObjectUrlRef.current?.fileId === fileId
    ) {
      return
    }
    let cancelled = false
    let revoke: (() => void) | undefined
    void resolveFileSource(fileId).then((resolved) => {
      if (cancelled) {
        resolved?.revoke?.()
        return
      }
      if (resolved?.url) {
        revoke = resolved.revoke
        setResolvedVideo({ fileId, url: resolved.url })
      }
    })
    return () => {
      cancelled = true
      revoke?.()
    }
  }, [authorizationVideo?.fileId])

  async function persistVideoBlob(
    blob: Blob,
    fileName: string,
    durationSec?: number
  ) {
    setUploading(true)
    setVideoCheckError(null)
    setVideoCheckStage("checking")
    onUploadActivity?.(1)
    try {
      const probed =
        durationSec ?? (await probeVideoDuration(blob).catch(() => null))
      if (probed === null || !Number.isFinite(probed) || probed <= 0) {
        throw new Error("video_duration_unavailable")
      }
      if (probed < AUTH_VIDEO_MIN_SECONDS) throw new Error("video_too_short")
      if (probed > AUTH_VIDEO_MAX_SECONDS) throw new Error("video_too_long")
      const resolvedDur = Math.round(probed)
      const wav = await authorizationAudioAsWav(blob).catch(() => { throw new Error("audio_decode_failed") })
      const audioBase64 = await blobAsBase64(wav)
      const session = await getSupabaseClient()?.auth.getSession()
      const token = session?.data.session?.access_token
      let response: Response
      try {
        response = await fetch("/api/authorization-video-check", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            audioBase64,
            context: clientName?.trim() ? "third_party" : "self",
          }),
        })
      } catch {
        throw new Error("speech_service_unavailable")
      }
      const result = await response.json().catch(() => null) as { passed?: boolean; code?: string } | null
      if (!response.ok || result?.passed !== true) {
        throw new Error(result?.code === "authentication_required" ? "authentication_required" : result?.code === "speech_mismatch" ? "speech_not_matched" : "speech_service_unavailable")
      }
      setVideoCheckStage("uploading")
      const file = new File([blob], fileName, {
        type: blob.type || "video/webm",
      })
      const objectUrl = URL.createObjectURL(file)
      let savedRef: UploadedMediaRef
      try {
        const remote = await uploadProjectFiles(
          projectId,
          "auxiliary",
          [file],
          { localOnly: authUser?.isDemo }
        )
        savedRef = {
          fileId: remote[0].fileId,
          name: remote[0].name,
          contentType: remote[0].type || file.type,
          size: remote[0].size || file.size,
          durationSec: resolvedDur,
          uploadedAt: new Date().toISOString(),
        }
      } catch {
        const fallbackDataUrl = await readAsDataUrl(file)
        savedRef = {
          fileId: fallbackDataUrl,
          name: file.name,
          contentType: file.type,
          size: file.size,
          durationSec: resolvedDur,
          uploadedAt: new Date().toISOString(),
        }
      }

      if (localObjectUrlRef.current) {
        URL.revokeObjectURL(localObjectUrlRef.current.url)
      }
      localObjectUrlRef.current = { fileId: savedRef.fileId, url: objectUrl }
      setLocalVideo({ fileId: savedRef.fileId, url: objectUrl })
      onChange(savedRef)
      toast.success(t("授权视频已保存", "Authorization video saved"))
    } catch (err) {
      const code = err instanceof Error ? err.message : "video_check_failed"
      const message = code === "video_too_short"
        ? t(`授权视频至少需要 ${AUTH_VIDEO_MIN_SECONDS} 秒，请重新录制。`, `The authorization video must be at least ${AUTH_VIDEO_MIN_SECONDS} seconds. Please record again.`)
        : code === "video_too_long"
          ? t(`授权视频不能超过 ${AUTH_VIDEO_MAX_SECONDS} 秒，请重新录制或上传。`, `The authorization video must be no longer than ${AUTH_VIDEO_MAX_SECONDS} seconds. Please record or upload another video.`)
          : code === "video_duration_unavailable"
            ? t("无法读取视频时长，请尝试其他视频格式或重新录制。", "Could not read the video duration. Please try another format or record again.")
            : code === "audio_decode_failed"
              ? t("无法读取或处理视频声音，请检查麦克风并尝试其他视频格式或浏览器。", "Could not process the video's audio. Check your microphone and try another video format or browser.")
              : code === "speech_not_matched"
                ? t("未能识别到授权意愿及肖像或声音相关内容，请检查麦克风并参考下方声明重试。", "We couldn't identify your consent and a reference to your likeness or voice. Check your microphone and use the statement below as a guide.")
                : code === "authentication_required"
                  ? t("当前授权链接暂不支持自动语音检查，请联系制作团队处理。", "Automatic speech checks are not yet available for this authorization link. Please contact the production team.")
                : t("暂时无法完成语音检查，请稍后重试或联系支持。", "The speech check is temporarily unavailable. Please retry later or contact support.")
      setVideoCheckError(message)
      toast.error(message)
    } finally {
      setVideoCheckStage(null)
      // The shared FileUpload retains accepted files internally; reset it so
      // a failed check can be retried, including with the same file.
      setVideoUploadKey((key) => key + 1)
      onUploadActivity?.(-1)
      setUploading(false)
    }
  }

  function stopRecording(discard = false) {
    discardOnStopRef.current = discard
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop()
    } else {
      streamRef.current?.getTracks().forEach((tr) => tr.stop())
      streamRef.current = null
    }
    setRecording(false)
    setRecordModalOpen(false)
  }

  async function startRecording() {
    setCameraError(null)
    discardOnStopRef.current = false
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setCameraError(
        t(
          "当前浏览器不支持网页录制视频，已切换至「上传视频」。",
          "Camera recording is unavailable here. Switched to Upload Video."
        )
      )
      setInputMode("upload")
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      streamRef.current = stream
      chunksRef.current = []
      const preferredMime = [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
        "video/mp4",
      ].find((m) => MediaRecorder.isTypeSupported(m))
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder
      const startedAt = Date.now()

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data)
      }
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop())
        streamRef.current = null
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = null
        }
        if (discardOnStopRef.current) {
          chunksRef.current = []
          return
        }
        const mimeType = recorder.mimeType || preferredMime || "video/webm"
        const blob = new Blob(chunksRef.current, { type: mimeType })
        const ext = mimeType.includes("mp4") ? "mp4" : "webm"
        const dur = Math.min(
          AUTH_VIDEO_MAX_SECONDS,
          Math.max(1, Math.round((Date.now() - startedAt) / 1000))
        )
        void persistVideoBlob(blob, `authorization-statement-${dur}s.${ext}`, dur)
      }

      recorder.start(250)
      setRecording(true)
      setRecordModalOpen(true)
      setElapsedSec(0)
      timerRef.current = window.setInterval(() => {
        const secs = (Date.now() - startedAt) / 1000
        if (secs >= AUTH_VIDEO_MAX_SECONDS - 0.5) {
          setElapsedSec(AUTH_VIDEO_MAX_SECONDS)
          stopRecording(false)
        } else {
          setElapsedSec(secs)
        }
      }, 100)
    } catch {
      setRecordModalOpen(false)
      setCameraError(
        t(
          "无法开启摄像头或麦克风，请检查浏览器权限，或改用「上传视频」。",
          "Camera or microphone access was denied. Please upload a recorded video instead."
        )
      )
      setInputMode("upload")
    }
  }

  async function handleVideoUpload(files: File[]) {
    const file = files[0]
    if (!file) return
    if (file.size > AUTH_VIDEO_MAX_BYTES) {
      toast.error(
        t("视频文件需小于 100 MB。", "Video file must be under 100 MB.")
      )
      return
    }
    await persistVideoBlob(file, file.name)
  }

  const currentFileId = authorizationVideo?.fileId
  const playableSrc = !currentFileId
    ? null
    : localVideo?.fileId === currentFileId
      ? localVideo.url
      : isDirectMediaUrl(currentFileId)
        ? currentFileId
        : resolvedVideo?.fileId === currentFileId
          ? resolvedVideo.url
          : null

  const displayLegalName = legalName.trim() || "[your full legal name]"
  const displayClientName = clientName?.trim()
  const statementText = buildVideoAuthorizationStatement(legalName, clientName)

  return (
    <Card
      aria-invalid={Boolean(error && !authorizationVideo) || undefined}
      className={cn(
        error && !authorizationVideo && "ring-1 ring-destructive/60"
      )}
    >
      <CardHeader className="border-b">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="size-4 text-foreground/80" aria-hidden="true" />
              {t("身份与声音授权视频（仅首次录制）", "Authorization Video (One-Time)")} *
            </CardTitle>
            <CardDescription className="text-xs">
              {t(
                "仅需完成一次。请对着镜头用英文参考下方声明，表达您同意使用肖像或声音；提交前会进行基础语音检查。",
                "Recorded once per account. On camera, use the statement below as a guide to express your consent to use your likeness or voice in English. A basic speech check runs before submission."
              )}
            </CardDescription>
          </div>
          {authorizationVideo && (
            <Badge
              variant="outline"
              className="border-emerald-200 bg-emerald-50 text-xs text-emerald-700"
            >
              <CheckCircle2 className="mr-1 size-3" aria-hidden="true" />
              {t("已保存授权视频", "Recorded")}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="rounded-lg border border-border/80 bg-muted/35 px-3.5 py-3">
          <p className="text-sm leading-relaxed text-foreground">
            &ldquo;My name is{" "}
            <span className="font-semibold underline decoration-primary/45 underline-offset-4">
              {displayLegalName}
            </span>
            . I am the person whose likeness and voice will be used.{" "}
            {displayClientName ? (
              <>
                The purchasing client is{" "}
                <span className="font-semibold underline decoration-primary/45 underline-offset-4">
                  {displayClientName}
                </span>
                . I authorize 2301 Pictures, Inc. to create and use an AI avatar
                and AI voice of me for the videos requested by{" "}
                <span className="font-semibold underline decoration-primary/45 underline-offset-4">
                  {displayClientName}
                </span>
                .
              </>
            ) : (
              "I authorize 2301 Pictures, Inc. to create and use an AI avatar and AI voice of me for the videos requested by me."
            )}
            &rdquo;
          </p>
          <span className="sr-only">{statementText}</span>
        </div>

        {cameraError && (
          <Alert>
            <AlertCircle aria-hidden="true" />
            <AlertDescription className="text-xs">{cameraError}</AlertDescription>
          </Alert>
        )}

        {videoCheckError && (
          <Alert variant="destructive" role="alert">
            <AlertCircle aria-hidden="true" />
            <AlertDescription className="text-xs">{videoCheckError}</AlertDescription>
          </Alert>
        )}
        {videoCheckStage && (
          <div role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            {videoCheckStage === "checking" ? t("正在检查视频时长和授权语音…", "Checking video length and authorization speech…") : t("检查通过，正在保存视频…", "Check complete. Saving video…")}
          </div>
        )}

        <Tabs
          value={inputMode}
          onValueChange={(v) => setInputMode(v as "record" | "upload")}
        >
          <TabsList className="w-fit">
            <TabsTrigger value="record" className="gap-1.5 text-xs">
              <Camera className="size-3.5" aria-hidden="true" />
              {t("在线录制", "Record video")}
            </TabsTrigger>
            <TabsTrigger value="upload" className="gap-1.5 text-xs">
              <Upload className="size-3.5" aria-hidden="true" />
              {t("上传视频", "Upload video")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="record" className="pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-dashed bg-muted/20 px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Video className="size-4 shrink-0 text-foreground/70" aria-hidden="true" />
                <span>
                  {authorizationVideo
                    ? t("可打开全脸取景窗口重录并替换", "Open the full-frame recorder to re-record")
                    : t("将打开全脸取景弹窗并提示朗读声明", "Opens full-frame camera dialog with statement prompt")}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={uploading}
                onClick={() => void startRecording()}
              >
                <AppMorphIcon
                  icon={
                    recording
                      ? v6VideoRecordMorphIcons.active
                      : v6VideoRecordMorphIcons.idle
                  }
                  spring={navMorphSpring}
                  size={14}
                  className="size-3.5"
                />
                {authorizationVideo
                  ? t("重新录制", "Re-record")
                  : t("开始录制授权视频", "Record Statement")}
              </Button>
            </div>
          </TabsContent>

          <Dialog
            open={recordModalOpen}
            onOpenChange={(open) => {
              if (!open && recording) {
                stopRecording(true)
              } else {
                setRecordModalOpen(open)
              }
            }}
          >
            <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base">
                  <Camera className="size-4" aria-hidden="true" />
                  {t("录制身份与声音授权视频", "Record Authorization Video")}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {t(
                    "请保持完整面部位于画面中，参考下方声明清晰表达授权意愿。",
                    "Keep your full face visible and use the statement below as a guide to express your consent clearly."
                  )}
                </DialogDescription>
              </DialogHeader>

              <div className="rounded-lg border border-border/80 bg-muted/35 px-3.5 py-2.5">
                <p className="text-sm leading-relaxed text-foreground">
                  &ldquo;My name is{" "}
                  <span className="font-semibold underline decoration-primary/45 underline-offset-4">
                    {displayLegalName}
                  </span>
                  . I am the person whose likeness and voice will be used.{" "}
                  {displayClientName ? (
                    <>
                      The purchasing client is{" "}
                      <span className="font-semibold underline decoration-primary/45 underline-offset-4">
                        {displayClientName}
                      </span>
                      . I authorize 2301 Pictures, Inc. to create and use an AI
                      avatar and AI voice of me for the videos requested by{" "}
                      <span className="font-semibold underline decoration-primary/45 underline-offset-4">
                        {displayClientName}
                      </span>
                      .
                    </>
                  ) : (
                    "I authorize 2301 Pictures, Inc. to create and use an AI avatar and AI voice of me for the videos requested by me."
                  )}
                  &rdquo;
                </p>
              </div>

              <div className="relative aspect-[4/3] max-h-[54dvh] w-full overflow-hidden rounded-xl bg-brand-navy">
                <video
                  ref={attachLiveVideoRef}
                  muted
                  autoPlay
                  playsInline
                  className="size-full -scale-x-100 object-contain"
                />
                <div className="absolute top-3 left-3 inline-flex items-center gap-2 rounded-full bg-brand-navy/85 px-3 py-1 text-xs font-medium text-white backdrop-blur-xs">
                  <span className="size-2 animate-pulse rounded-full bg-red-500" />
                  <span>{t("录制中", "Recording")}</span>
                  <span className="font-mono tabular-nums">
                    {Math.floor(elapsedSec)}s / {AUTH_VIDEO_MAX_SECONDS}s
                  </span>
                </div>
              </div>

              <DialogFooter className="gap-2 sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => stopRecording(true)}
                >
                  {t("取消", "Cancel")}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => stopRecording(false)}
                >
                  <AppMorphIcon
                    icon={v6VideoRecordMorphIcons.active}
                    spring={navMorphSpring}
                    size={14}
                    className="size-3.5"
                  />
                  {t("停止并保存", "Stop & Save")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <TabsContent value="upload" className="pt-3">
            <FileUpload
              key={videoUploadKey}
              accept="video/mp4,video/webm,video/quicktime,video/*"
              maxSize={AUTH_VIDEO_MAX_BYTES}
              maxFiles={1}
              disabled={uploading || recording}
              onAccept={(files) => void handleVideoUpload(files)}
              onFileReject={(file, message) => {
                toast.error(`${file.name}: ${message}`)
              }}
            >
              <FileUploadDropzone className="flex h-[156px] flex-col items-center justify-center gap-2.5 rounded-lg border border-dashed bg-muted/25 px-6 text-center">
                <Video className="size-6 text-muted-foreground" aria-hidden="true" />
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">
                    {t(
                      "拖拽或上传 MP4 / MOV / WebM 授权视频",
                      "Drop or upload MP4, MOV, or WebM video"
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t(`视频时长 ${AUTH_VIDEO_MIN_SECONDS}–${AUTH_VIDEO_MAX_SECONDS} 秒，文件不超过 100 MB。`, `${AUTH_VIDEO_MIN_SECONDS}–${AUTH_VIDEO_MAX_SECONDS} seconds, up to 100 MB.`)}
                  </span>
                </div>
                <FileUploadTrigger asChild>
                  <Button type="button" size="sm" disabled={uploading || recording}>
                    <Upload data-icon="inline-start" aria-hidden="true" />
                    {uploading
                      ? t("上传中…", "Uploading…")
                      : t("选择视频文件", "Choose Video File")}
                  </Button>
                </FileUploadTrigger>
              </FileUploadDropzone>
            </FileUpload>
          </TabsContent>
        </Tabs>

        <AnimatePresence initial={false}>
          {authorizationVideo && !recording && (
            <motion.div
              key="auth-video-preview"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-card p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-xs font-medium">
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span className="truncate">{authorizationVideo.name}</span>
                    {authorizationVideo.durationSec ? (
                      <Badge variant="outline" className="font-mono text-[0.6875rem]">
                        {authorizationVideo.durationSec}s
                      </Badge>
                    ) : null}
                    {authorizationVideo.size ? (
                      <span className="font-mono text-[0.6875rem] font-normal text-muted-foreground">
                        {formatFileSizeLabel(authorizationVideo.size)}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1">
                    {playableSrc && (
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          downloadFile(playableSrc, authorizationVideo.name)
                        }
                      >
                        <Download data-icon="inline-start" aria-hidden="true" />
                        {t("下载", "Download")}
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        onChange(null)
                        window.setTimeout(() => {
                          if (localObjectUrlRef.current) {
                            URL.revokeObjectURL(localObjectUrlRef.current.url)
                            localObjectUrlRef.current = null
                          }
                          setLocalVideo(null)
                          setResolvedVideo(null)
                        }, 240)
                      }}
                    >
                      <Trash2 data-icon="inline-start" aria-hidden="true" />
                      {t("移除", "Remove")}
                    </Button>
                  </div>
                </div>
                {playableSrc && (
                  <MediaPlayer
                    key={playableSrc}
                    label={authorizationVideo.name}
                    className="aspect-video max-h-[240px] w-full overflow-hidden rounded-lg bg-brand-navy text-white"
                  >
                    <MediaPlayerVideo
                      src={playableSrc}
                      playsInline
                      preload="metadata"
                      className="size-full object-contain"
                    />
                    <MediaPlayerLoading />
                    <MediaPlayerControls className="absolute inset-x-0 bottom-0 flex flex-col items-stretch gap-1 bg-gradient-to-t from-black/85 to-transparent p-2.5 pt-5 text-white">
                      <MediaPlayerSeek />
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <MediaPlayerPlay aria-label={t("播放或暂停", "Play or pause")} />
                          <MediaPlayerVolume />
                          <MediaPlayerTime className="font-mono text-xs" />
                        </div>
                        <MediaPlayerFullscreen />
                      </div>
                    </MediaPlayerControls>
                  </MediaPlayer>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {error && !authorizationVideo && (
          <FieldError>{error}</FieldError>
        )}
      </CardContent>
    </Card>
  )
}

export function StepAboutYou({
  projectId,
  about,
  onChange,
  errors,
  activeAvatar,
  activeAvatarVoice,
  usesExistingAvatar,
  onToggleReuseAvatar,
  authorizationVideo,
  onAuthorizationVideoChange,
  showAuthorizationSection = false,
  consents,
  onConsentsChange,
  clientName = "",
  clientEmail = "",
  onUploadActivity,
}: {
  projectId: string
  about: ProjectAboutSnapshot
  onChange: (next: ProjectAboutSnapshot) => void
  errors: Record<string, string>
  activeAvatar?: AvatarProfile | null
  activeAvatarVoice?: UploadedMediaRef | null
  usesExistingAvatar?: boolean
  onToggleReuseAvatar?: (reuse: boolean) => void
  authorizationVideo?: UploadedMediaRef | null
  onAuthorizationVideoChange?: (next: UploadedMediaRef | null) => void
  showAuthorizationSection?: boolean
  consents?: WizardConsentState
  onConsentsChange?: (next: WizardConsentState) => void
  clientName?: string
  clientEmail?: string
  onUploadActivity?: (change: number) => void
}) {
  const { t, zh } = usePortal()
  const [linkTick, setLinkTick] = useState(0)
  const activeAuthLink: DepictedAuthorizationLink | undefined = useMemo(() => {
    void linkTick
    return consents?.authLinkToken
      ? getAuthorizationLinkByToken(consents.authLinkToken)
      : undefined
  }, [consents?.authLinkToken, linkTick])
  const hasAboutContent = Boolean(
    about.fullName.trim() ||
      about.industry ||
      (about.industryOther || "").trim() ||
      about.company.trim() ||
      about.businessSummary.trim()
  )

  const avatarThumbs = useMemo(() => {
    if (!activeAvatar) return []
    const confirmedList = (["front", "side", "half"] as const)
      .map((cat) => {
        const img = activeAvatar.confirmedImages[cat]
        return img ? { fileId: img.fileId, alt: img.fileName || cat } : null
      })
      .filter((item): item is { fileId: string; alt: string } => Boolean(item))
    if (confirmedList.length > 0) return [confirmedList[0]]
    return activeAvatar.sourcePhotos.slice(0, 1).map((p, idx) => ({
      fileId: p.fileId,
      alt: p.name || `photo-${idx + 1}`,
    }))
  }, [activeAvatar])

  const voicePreview = activeAvatarVoice ?? activeAvatar?.voiceSample ?? null

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("填写您的基本信息", "About you")}
        </h1>
        {hasAboutContent && (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            onClick={() =>
              onChange({
                fullName: "",
                industry: "",
                industryOther: "",
                company: "",
                businessSummary: "",
              })
            }
          >
            <RotateCcw data-icon="inline-start" aria-hidden="true" />
            {t("清空重填", "Clear all")}
          </Button>
        )}
      </div>

      {activeAvatar && onToggleReuseAvatar && (
        <Card size="sm">
          <CardContent className="flex flex-col gap-3">
            <Field
              orientation="horizontal"
              className="items-center justify-between gap-3"
            >
              <FieldContent className="min-w-0 gap-0.5">
                <FieldLabel htmlFor="v6-reuse-avatar-switch">
                  {t(
                    "复用当前数字人形象与声音",
                    "Reuse current digital avatar & voice"
                  )}
                </FieldLabel>
                <FieldDescription className="text-xs">
                  {usesExistingAvatar
                    ? t(
                        "关闭后可上传新照片与声音",
                        "Turn off to upload new photos and voice"
                      )
                    : t(
                        "已关闭，将在后续步骤重新上传",
                        "Off: upload new photos and voice next"
                      )}
                </FieldDescription>
              </FieldContent>
              <Switch
                id="v6-reuse-avatar-switch"
                checked={Boolean(usesExistingAvatar)}
                onCheckedChange={onToggleReuseAvatar}
              />
            </Field>

            {(avatarThumbs.length > 0 || voicePreview) && (
              <div
                className={cn(
                  "flex flex-col gap-2.5 transition-opacity duration-200 sm:flex-row sm:items-center",
                  !usesExistingAvatar && "opacity-45"
                )}
              >
                {avatarThumbs.length > 0 && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {avatarThumbs.map((item, idx) => (
                      <ResolvedAvatarMiniThumb
                        key={`${item.fileId}-${idx}`}
                        fileId={item.fileId}
                        alt={item.alt}
                      />
                    ))}
                  </div>
                )}
                {voicePreview && (
                  <ResolvedCompactVoiceBar voice={voicePreview} />
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent>
          <FieldGroup>
            <Field data-invalid={Boolean(errors.fullName) || undefined}>
              <FieldLabel htmlFor="v6-full-name">
                {t("姓名", "Full name")} *
              </FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <User aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  id="v6-full-name"
                  value={about.fullName}
                  onChange={(e) =>
                    onChange({ ...about, fullName: e.target.value })
                  }
                  placeholder={t("例如：Alex Rivera", "e.g. Alex Rivera")}
                  aria-invalid={Boolean(errors.fullName)}
                />
              </InputGroup>
              {errors.fullName && <FieldError>{errors.fullName}</FieldError>}
            </Field>

            <Field data-invalid={Boolean(errors.industry) || undefined}>
              <FieldLabel htmlFor="v6-industry">
                {t("所属行业 / 职业", "Industry / Profession")} *
              </FieldLabel>
              <Select
                value={about.industry || undefined}
                onValueChange={(value) => onChange({ ...about, industry: value })}
              >
                <SelectTrigger
                  id="v6-industry"
                  className="w-full"
                  aria-invalid={Boolean(errors.industry)}
                >
                  <SelectValue
                    placeholder={t(
                      "请选择您的行业或职业…",
                      "Select your industry or profession…"
                    )}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {V6_INDUSTRIES.map((ind) => (
                      <SelectItem key={ind.id} value={ind.id}>
                        {zh ? ind.zh : ind.en}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {errors.industry && <FieldError>{errors.industry}</FieldError>}
            </Field>

            <Collapsible open={about.industry === "other"}>
              <CollapsibleContent className="-mx-1">
                <div className="px-1 pt-1 pb-1.5">
                  <Field
                    data-invalid={Boolean(errors.industryOther) || undefined}
                  >
                    <FieldLabel htmlFor="v6-industry-other">
                      {t("请填写具体职业", "Specify your profession")} *
                    </FieldLabel>
                    <InputGroup>
                      <InputGroupAddon>
                        <Briefcase aria-hidden="true" />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="v6-industry-other"
                        value={about.industryOther || ""}
                        onChange={(e) =>
                          onChange({ ...about, industryOther: e.target.value })
                        }
                        aria-invalid={Boolean(errors.industryOther)}
                        placeholder={t(
                          "例如：建筑设计师 / 税务顾问",
                          "e.g. Architect / Tax Advisor"
                        )}
                      />
                    </InputGroup>
                    {errors.industryOther && (
                      <FieldError>{errors.industryOther}</FieldError>
                    )}
                  </Field>
                </div>
              </CollapsibleContent>
            </Collapsible>

            <Field>
              <FieldLabel htmlFor="v6-company">
                {t("公司 / 机构名称（选填）", "Company name (Optional)")}
              </FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <Building2 aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  id="v6-company"
                  value={about.company}
                  onChange={(e) =>
                    onChange({ ...about, company: e.target.value })
                  }
                  placeholder={t(
                    "例如：Northstar Advisory",
                    "e.g. Northstar Advisory"
                  )}
                />
              </InputGroup>
            </Field>

            <Field>
              <FieldLabel htmlFor="v6-biz-summary">
                {t("主营业务与受众（选填）", "Tell us about your business (Optional)")}
              </FieldLabel>
              <InputGroup>
                <InputGroupTextarea
                  id="v6-biz-summary"
                  rows={3}
                  value={about.businessSummary}
                  onChange={(e) =>
                    onChange({ ...about, businessSummary: e.target.value })
                  }
                  placeholder={t(
                    "简单介绍您的核心服务与目标客户群…",
                    "Briefly share what you do and who you serve…"
                  )}
                />
                <InputGroupAddon
                  align="block-end"
                  className="justify-between border-t border-border/50 py-1.5"
                >
                  <InputGroupText className="font-mono text-[0.6875rem]">
                    {t(
                      `${about.businessSummary.length} 字`,
                      `${about.businessSummary.length} chars`
                    )}
                  </InputGroupText>
                  {about.businessSummary.length > 0 && (
                    <InputGroupButton
                      onClick={() =>
                        onChange({ ...about, businessSummary: "" })
                      }
                    >
                      <X aria-hidden="true" />
                      {t("清空", "Clear")}
                    </InputGroupButton>
                  )}
                </InputGroupAddon>
              </InputGroup>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      {showAuthorizationSection &&
        onAuthorizationVideoChange &&
        consents &&
        onConsentsChange && (
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader className="border-b">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base font-semibold">
                      <UserCheck className="size-4" aria-hidden="true" />
                      {t("出镜人授权", "Depicted Person Authorization")}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {t(
                        "需由出镜人本人签署并录制授权视频后才可上传素材。",
                        "Must be signed and video-confirmed by the Depicted Person before uploads unlock."
                      )}
                    </CardDescription>
                  </div>
                  <ToggleGroup
                    type="single"
                    size="sm"
                    variant="outline"
                    value={consents.depictedMode}
                    onValueChange={(v) => {
                      if (v === "self" || v === "someone_else") {
                        onConsentsChange({ ...consents, depictedMode: v })
                      }
                    }}
                  >
                    <ToggleGroupItem value="self">
                      {t("本人出镜", "Me")}
                    </ToggleGroupItem>
                    <ToggleGroupItem value="someone_else">
                      {t("他人出镜", "Someone else")}
                    </ToggleGroupItem>
                  </ToggleGroup>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3.5 pt-4">
                {consents.depictedMode === "someone_else" ? (
                  <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3.5">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t(
                        "他人出镜不可由您代签。输入对方姓名和邮箱生成专属授权链接：",
                        "You cannot sign for someone else. Send them an individual Authorization Link:"
                      )}
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="v6-other-depicted-name" className="text-xs">
                          {t("出镜人法定姓名", "Depicted Person's Full Name")} *
                        </FieldLabel>
                        <Input
                          id="v6-other-depicted-name"
                          value={consents.otherPersonName}
                          onChange={(e) =>
                            onConsentsChange({
                              ...consents,
                              otherPersonName: e.target.value,
                            })
                          }
                          placeholder="e.g. Jordan Lee"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="v6-other-depicted-email" className="text-xs">
                          {t("出镜人邮箱", "Depicted Person's Email")} *
                        </FieldLabel>
                        <Input
                          id="v6-other-depicted-email"
                          type="email"
                          value={consents.otherPersonEmail}
                          onChange={(e) =>
                            onConsentsChange({
                              ...consents,
                              otherPersonEmail: e.target.value,
                            })
                          }
                          placeholder="jordan@company.com"
                        />
                      </Field>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          if (
                            !consents.otherPersonName.trim() ||
                            !consents.otherPersonEmail.trim()
                          ) {
                            toast.error(
                              t(
                                "请填写出镜人姓名和邮箱。",
                                "Enter the depicted person's name and email."
                              )
                            )
                            return
                          }
                          const issued = createAuthorizationLink({
                            orderOrProjectRef: projectId,
                            clientName: clientName || about.fullName || "Client",
                            clientEmail: clientEmail || "",
                            depictedName: consents.otherPersonName,
                            depictedEmail: consents.otherPersonEmail,
                          })
                          onConsentsChange({
                            ...consents,
                            authLinkToken: issued.token,
                          })
                          setLinkTick((n) => n + 1)
                          toast.success(
                            t(
                              "已生成出镜人专属授权链接，请发送给对方本人签署并录制视频。",
                              "Authorization Link issued. Send this link to the depicted person."
                            )
                          )
                        }}
                      >
                        <Mail data-icon="inline-start" aria-hidden="true" />
                        {activeAuthLink
                          ? t("重新生成授权链接", "Re-issue Authorization Link")
                          : t("生成并发送授权链接", "Send Authorization Link")}
                      </Button>
                      {activeAuthLink && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setLinkTick((n) => n + 1)}
                        >
                          <RefreshCw data-icon="inline-start" aria-hidden="true" />
                          {t("刷新签署状态", "Refresh status")}
                        </Button>
                      )}
                    </div>

                    {activeAuthLink && (
                      <div className="flex flex-col gap-2 rounded-lg border bg-card p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-foreground">
                            {activeAuthLink.depictedName} ({activeAuthLink.depictedEmail})
                          </span>
                          <Badge
                            variant={
                              activeAuthLink.status === "video_recorded" ||
                              activeAuthLink.status === "under_review" ||
                              activeAuthLink.status === "active"
                                ? "default"
                                : "secondary"
                            }
                            className="font-mono text-[0.6875rem]"
                          >
                            {activeAuthLink.status === "sent"
                              ? t("已发送", "Sent")
                              : activeAuthLink.status === "signed"
                                ? t("已签署", "Signed")
                                : activeAuthLink.status === "video_recorded"
                                  ? t("已录视频", "Video recorded")
                                  : activeAuthLink.status === "under_review"
                                    ? t("审核中", "Under review")
                                    : t("已激活", "Active")}
                          </Badge>
                        </div>
                        <p className="truncate font-mono text-[0.6875rem] text-muted-foreground">
                          {`${window.location.origin}/authorize/${activeAuthLink.token}`}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => {
                              void navigator.clipboard.writeText(
                                `${window.location.origin}/authorize/${activeAuthLink.token}`
                              )
                              toast.success(t("已复制链接", "Link copied"))
                            }}
                          >
                            <Copy data-icon="inline-start" aria-hidden="true" />
                            {t("复制链接", "Copy link")}
                          </Button>
                          <Button asChild size="xs" variant="outline">
                            <Link
                              to={`/${zh ? "zh" : "en"}/authorize/${activeAuthLink.token}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {t("打开授权页面", "Open Authorization Link")}
                            </Link>
                          </Button>
                        </div>
                      </div>
                    )}
                    {errors.authorizationVideo && (
                      <FieldError>{errors.authorizationVideo}</FieldError>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <LegalCheckboxRow
                      id="v6-sch1-unified"
                      checked={consents.acceptSchedule1}
                      invalid={Boolean(errors.schedule1Authorization)}
                      onCheckedChange={(v) =>
                        onConsentsChange({
                          ...consents,
                          acceptSchedule1: v,
                        })
                      }
                      className={cn(
                        "rounded-lg border border-border/80 bg-muted/20 px-3 py-2.5",
                        errors.schedule1Authorization &&
                          "border-destructive/60"
                      )}
                    >
                      {zh ? (
                        <>
                          本人作为出镜人，同意{" "}
                          <LegalDocLink to="/terms#schedule-1">
                            《肖像、声音与生物识别授权》
                          </LegalDocLink>{" "}
                          与{" "}
                          <LegalDocLink to="/biometric-privacy">
                            《生物识别隐私告知》
                          </LegalDocLink>
                          。
                        </>
                      ) : (
                        <>
                          I agree to the{" "}
                          <LegalDocLink to="/terms#schedule-1">
                            Likeness &amp; Biometric Authorization
                          </LegalDocLink>{" "}
                          and{" "}
                          <LegalDocLink to="/biometric-privacy">
                            Biometric Privacy Notice
                          </LegalDocLink>
                          .
                        </>
                      )}
                    </LegalCheckboxRow>

                    <Field
                      data-invalid={
                        Boolean(errors.typedSignature) || undefined
                      }
                    >
                      <FieldLabel htmlFor="v6-auth-signature" className="text-xs">
                        {t(
                          "电子签名（请输入您的法定全名）*",
                          "Electronic signature (type your full legal name) *"
                        )}
                      </FieldLabel>
                      <Input
                        id="v6-auth-signature"
                        value={consents.typedSignature}
                        aria-invalid={Boolean(errors.typedSignature)}
                        onChange={(e) =>
                          onConsentsChange({
                            ...consents,
                            typedSignature: e.target.value,
                          })
                        }
                        placeholder={
                          about.fullName ||
                          t("输入法定全名", "Type your full legal name")
                        }
                      />
                      {errors.typedSignature && (
                        <FieldError>{errors.typedSignature}</FieldError>
                      )}
                    </Field>

                    {errors.schedule1Authorization && (
                      <FieldError>{errors.schedule1Authorization}</FieldError>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {consents.depictedMode === "self" && (
              <AuthorizationVideoSection
                projectId={projectId}
                legalName={consents.typedSignature || about.fullName}
                authorizationVideo={authorizationVideo}
                onChange={onAuthorizationVideoChange}
                onUploadActivity={onUploadActivity}
                error={errors.authorizationVideo}
              />
            )}
          </div>
        )}
    </div>
  )
}

// ============================================================================
// Step 2 — Video Style & Balance
// ============================================================================
export function StepVideoStyle({
  projectId,
  entitlementType,
  entitlementSummary,
  entitlementsError,
  onRetryBalance,
  onSelectType,
}: {
  projectId: string
  entitlementType: "presenter" | "cinematic" | "trial"
  entitlementSummary: EntitlementSummaryMap
  entitlementsError: string | null
  onRetryBalance: () => void
  onSelectType: (
    nextType: "presenter" | "cinematic" | "trial",
    style: "presenter" | "cinematic"
  ) => void
  error?: string
}) {
  const { t, href } = usePortal()

  const presenterAvail = entitlementSummary.presenter.available
  const cinematicAvail = entitlementSummary.cinematic.available
  const trialAvail = entitlementSummary.trial.available
  const presenterEverPurchased = entitlementSummary.presenter.granted > 0
  const cinematicEverPurchased = entitlementSummary.cinematic.granted > 0
  const { authUser } = useDemo()
  const demo = Boolean(authUser?.isDemo)
  const [previews, setPreviews] = useState<VideoStylePreviews>()
  const presenterPreview = useVideoStylePreview("presenter", previews?.presenter, demo)
  const cinematicPreview = useVideoStylePreview("cinematic", previews?.cinematic, demo)
  useEffect(() => {
    let active = true
    void loadVideoStylePreviews(demo).then((values) => {
      if (active) setPreviews(values)
    }).catch(() => undefined)
    return () => { active = false }
  }, [demo])

  const returnTo = href("workspace", {
    create: "1",
    draft: projectId,
    step: "2",
  })
  const buyPresenterUrl = href("checkout", { plan: "presenter-4", returnTo })
  const buyCinematicUrl = href("checkout", { plan: "cinematic-4", returnTo })
  const buyTrialUrl = href("checkout", { plan: "trial", returnTo })

  const allZero = presenterAvail === 0 && cinematicAvail === 0 && trialAvail === 0

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("选择视频风格", "Choose video style")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t(
            "提交时消耗 1 条对应额度",
            "Uses 1 matching credit on submission"
          )}
        </p>
      </div>

      {entitlementsError && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertTitle>{t("余额加载失败", "Unable to load balance")}</AlertTitle>
          <AlertDescription>
            {t(
              "暂时无法读取您的剩余额度，请点击重试刷新。",
              "We couldn't load your current balance right now. Please retry."
            )}
          </AlertDescription>
          <AlertAction>
            <Button size="sm" variant="outline" onClick={onRetryBalance}>
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              {t("重试", "Retry")}
            </Button>
          </AlertAction>
        </Alert>
      )}

      {allZero && !entitlementsError && (
        <Alert>
          <Ticket aria-hidden="true" />
          <AlertTitle>
            {t("暂无可用视频额度", "No video credits available")}
          </AlertTitle>
          <AlertDescription>
            {t(
              "购买后自动返回此步骤并保留草稿。",
              "You'll return right here with your draft saved."
            )}
          </AlertDescription>
          <AlertAction>
            <div className="flex items-center gap-2">
              <Button size="xs" variant="outline" asChild>
                <Link to={buyTrialUrl}>{t("尝鲜 $59", "Trial $59")}</Link>
              </Button>
              <Button size="xs" asChild>
                <Link to={buyPresenterUrl}>{t("购买额度", "Buy credits")}</Link>
              </Button>
            </div>
          </AlertAction>
        </Alert>
      )}

      <LayoutGroup id="v6-style-selection">
        <div
          role="radiogroup"
          aria-label={t("视频制作风格", "Video style")}
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div
              role={presenterAvail > 0 ? "radio" : undefined}
              tabIndex={presenterAvail > 0 ? 0 : -1}
              aria-checked={presenterAvail > 0 ? entitlementType === "presenter" : undefined}
              onClick={() => {
                if (presenterAvail > 0) onSelectType("presenter", "presenter")
              }}
              onKeyDown={(e) => {
                if (
                  presenterAvail > 0 &&
                  (e.key === "Enter" || e.key === " ")
                ) {
                  e.preventDefault()
                  onSelectType("presenter", "presenter")
                }
              }}
              className={cn(
                "relative flex min-w-0 flex-col rounded-xl border text-left transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                entitlementType === "presenter" && presenterAvail > 0
                  ? "z-10 cursor-pointer border-transparent bg-card"
                  : presenterAvail > 0
                    ? "z-0 cursor-pointer border-border bg-card hover:border-foreground/25 hover:bg-accent/25"
                    : "z-0 cursor-not-allowed border-border/80 bg-muted/30 opacity-75"
              )}
            >
              {entitlementType === "presenter" && presenterAvail > 0 && (
                <motion.span
                  layoutId="v6-style-active-ring"
                  layoutDependency={entitlementType}
                  aria-hidden="true"
                  transition={v6SpringTransition}
                  className="pointer-events-none absolute inset-0 z-0 rounded-xl border border-foreground/25 bg-accent/55 shadow-xs"
                />
              )}
              <Card className="relative z-10 h-full bg-transparent pt-0 shadow-none ring-0">
                <div
                  className="relative overflow-hidden rounded-t-xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MediaPlayer
                    label="AI Presenter Preview"
                    className="aspect-video w-full overflow-hidden rounded-none bg-brand-navy text-white"
                  >
                    <MediaPlayerVideo
                      src={presenterPreview.url || defaultVideoStylePreviews.presenter}
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      className="size-full object-cover"
                    />
                    <MediaPlayerLoading />
                    <MediaPlayerControls className="absolute inset-x-0 bottom-0 flex flex-col items-stretch gap-1 bg-gradient-to-t from-black/85 to-transparent p-2 pt-5 text-white">
                      <MediaPlayerSeek />
                      <div className="flex min-w-0 items-center gap-1">
                        <MediaPlayerPlay
                          aria-label={t("播放或暂停", "Play or pause")}
                        />
                        <MediaPlayerVolume />
                        <MediaPlayerTime className="shrink-0 font-mono text-[0.6875rem]" />
                      </div>
                    </MediaPlayerControls>
                  </MediaPlayer>
                  <Badge
                    variant="secondary"
                    className="pointer-events-none absolute top-3 left-3 z-20 bg-background/90 backdrop-blur-xs"
                  >
                    <AppMorphIcon
                      icon={
                        entitlementType === "presenter" && presenterAvail > 0
                          ? checkoutPlanMorphIcons.presenter.active
                          : checkoutPlanMorphIcons.presenter.idle
                      }
                      spring={navMorphSpring}
                      size={13}
                      className="size-3"
                    />
                    AI Presenter
                  </Badge>
                </div>
                <CardHeader>
                  <CardTitle>{t("AI 标准口播", "AI Presenter")}</CardTitle>
                  <CardDescription className="text-xs">
                    {t(
                      "单机位自然口播，适合日常分享与科普。",
                      "Single-angle natural delivery with clean subtitles."
                    )}
                  </CardDescription>
                </CardHeader>
                <CardFooter className="mt-auto justify-between gap-2 bg-transparent">
                  <div className="flex flex-col">
                    <span className="text-[0.6875rem] text-muted-foreground">
                      {t("可用额度", "Balance")}
                    </span>
                    <span className="font-mono text-sm font-semibold">
                      {presenterAvail > 0
                        ? t(`${presenterAvail} 条可用`, `${presenterAvail} remaining`)
                        : presenterEverPurchased
                          ? t("0 条剩余", "0 videos remaining")
                          : t("尚未购买", "Not purchased")}
                    </span>
                  </div>
                  {presenterAvail > 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        entitlementType === "presenter" ? "default" : "outline"
                      }
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelectType("presenter", "presenter")
                      }}
                    >
                      {entitlementType === "presenter" && (
                        <CheckCircle2
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                      )}
                      {entitlementType === "presenter"
                        ? t("已选 · 使用 1 条", "Selected · 1 video")
                        : t("使用 1 条视频", "Use 1 video")}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="default"
                      asChild
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Link to={buyPresenterUrl}>
                        {t("购买额度", "Buy credits")}
                      </Link>
                    </Button>
                  )}
                </CardFooter>
              </Card>
            </div>

            <div
              role={cinematicAvail > 0 ? "radio" : undefined}
              tabIndex={cinematicAvail > 0 ? 0 : -1}
              aria-checked={cinematicAvail > 0 ? entitlementType === "cinematic" : undefined}
              onClick={() => {
                if (cinematicAvail > 0) onSelectType("cinematic", "cinematic")
              }}
              onKeyDown={(e) => {
                if (
                  cinematicAvail > 0 &&
                  (e.key === "Enter" || e.key === " ")
                ) {
                  e.preventDefault()
                  onSelectType("cinematic", "cinematic")
                }
              }}
              className={cn(
                "relative flex min-w-0 flex-col rounded-xl border text-left transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                entitlementType === "cinematic" && cinematicAvail > 0
                  ? "z-10 cursor-pointer border-transparent bg-card"
                  : cinematicAvail > 0
                    ? "z-0 cursor-pointer border-border bg-card hover:border-foreground/25 hover:bg-accent/25"
                    : "z-0 cursor-not-allowed border-border/80 bg-muted/30 opacity-75"
              )}
            >
              {entitlementType === "cinematic" && cinematicAvail > 0 && (
                <motion.span
                  layoutId="v6-style-active-ring"
                  layoutDependency={entitlementType}
                  aria-hidden="true"
                  transition={v6SpringTransition}
                  className="pointer-events-none absolute inset-0 z-0 rounded-xl border border-foreground/25 bg-accent/55 shadow-xs"
                />
              )}
              <Card className="relative z-10 h-full bg-transparent pt-0 shadow-none ring-0">
                <div
                  className="relative overflow-hidden rounded-t-xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MediaPlayer
                    label="AI Cinematic Preview"
                    className="aspect-video w-full overflow-hidden rounded-none bg-brand-navy text-white"
                  >
                    <MediaPlayerVideo
                      src={cinematicPreview.url || defaultVideoStylePreviews.cinematic}
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      className="size-full object-cover"
                    />
                    <MediaPlayerLoading />
                    <MediaPlayerControls className="absolute inset-x-0 bottom-0 flex flex-col items-stretch gap-1 bg-gradient-to-t from-black/85 to-transparent p-2 pt-5 text-white">
                      <MediaPlayerSeek />
                      <div className="flex min-w-0 items-center gap-1">
                        <MediaPlayerPlay
                          aria-label={t("播放或暂停", "Play or pause")}
                        />
                        <MediaPlayerVolume />
                        <MediaPlayerTime className="shrink-0 font-mono text-[0.6875rem]" />
                      </div>
                    </MediaPlayerControls>
                  </MediaPlayer>
                  <Badge className="pointer-events-none absolute top-3 left-3 z-20">
                    <AppMorphIcon
                      icon={
                        entitlementType === "cinematic" && cinematicAvail > 0
                          ? checkoutPlanMorphIcons.cinematic.active
                          : checkoutPlanMorphIcons.cinematic.idle
                      }
                      spring={navMorphSpring}
                      size={13}
                      className="size-3"
                    />
                    AI Cinematic
                  </Badge>
                </div>
                <CardHeader>
                  <CardTitle>{t("AI 电影口播", "AI Cinematic")}</CardTitle>
                  <CardDescription className="text-xs">
                    {t(
                      "多场景运镜与精剪，适合品牌与发布片。",
                      "Multi-scene storytelling with camera motion and polish."
                    )}
                  </CardDescription>
                </CardHeader>
                <CardFooter className="mt-auto justify-between gap-2 bg-transparent">
                  <div className="flex flex-col">
                    <span className="text-[0.6875rem] text-muted-foreground">
                      {t("可用额度", "Balance")}
                    </span>
                    <span className="font-mono text-sm font-semibold">
                      {cinematicAvail > 0
                        ? t(`${cinematicAvail} 条可用`, `${cinematicAvail} remaining`)
                        : cinematicEverPurchased
                          ? t("0 条剩余", "0 videos remaining")
                          : t("尚未购买", "Not purchased")}
                    </span>
                  </div>
                  {cinematicAvail > 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        entitlementType === "cinematic" ? "default" : "outline"
                      }
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelectType("cinematic", "cinematic")
                      }}
                    >
                      {entitlementType === "cinematic" && (
                        <CheckCircle2
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                      )}
                      {entitlementType === "cinematic"
                        ? t("已选 · 使用 1 条", "Selected · 1 video")
                        : t("使用 1 条视频", "Use 1 video")}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="default"
                      asChild
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Link to={buyCinematicUrl}>
                        {t("购买额度", "Buy credits")}
                      </Link>
                    </Button>
                  )}
                </CardFooter>
              </Card>
            </div>
          </div>

          {trialAvail > 0 && (
            <div
              role="radio"
              tabIndex={0}
              aria-checked={entitlementType === "trial"}
              onClick={() => onSelectType("trial", "presenter")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  onSelectType("trial", "presenter")
                }
              }}
              className={cn(
                "relative flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border p-4 text-left transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                entitlementType === "trial"
                  ? "z-10 border-transparent bg-card"
                  : "z-0 border-border bg-card hover:border-foreground/25 hover:bg-accent/25"
              )}
            >
              {entitlementType === "trial" && (
                <motion.span
                  layoutId="v6-style-active-ring"
                  layoutDependency={entitlementType}
                  aria-hidden="true"
                  transition={v6SpringTransition}
                  className="pointer-events-none absolute inset-0 z-0 rounded-xl border border-foreground/25 bg-accent/55 shadow-xs"
                />
              )}
              <div className="relative z-10 flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-foreground">
                  <AppMorphIcon
                    icon={
                      entitlementType === "trial"
                        ? checkoutPlanMorphIcons.trial.active
                        : checkoutPlanMorphIcons.trial.idle
                    }
                    spring={navMorphSpring}
                    size={16}
                    className="size-4"
                  />
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold text-foreground">
                    {t("新客尝鲜体验（1 条）", "Trial Credit (1 available)")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t(
                      "按 AI 标准口播制作，提交消耗 1 条尝鲜额度。",
                      "Produced as AI Presenter using your 1-time trial credit."
                    )}
                  </span>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant={entitlementType === "trial" ? "default" : "outline"}
                className="relative z-10 shrink-0"
                onClick={(e) => {
                  e.stopPropagation()
                  onSelectType("trial", "presenter")
                }}
              >
                {entitlementType === "trial" && (
                  <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
                )}
                {entitlementType === "trial"
                  ? t("已选 · 使用 1 条", "Selected · 1 video")
                  : t("使用 1 条体验", "Use 1 video")}
              </Button>
            </div>
          )}
        </div>
      </LayoutGroup>
    </div>
  )
}

// ============================================================================
// Step 3 — Your Appearance (3-Angle Photo Upload)
// ============================================================================
const PHOTO_SLOTS: ReadonlyArray<{
  category: CandidateCategory
  titleZh: string
  titleEn: string
  whatZh: string
  whatEn: string
  tipZh: string
  tipEn: string
}> = [
  {
    category: "front",
    titleZh: "正脸",
    titleEn: "Front",
    whatZh: "平视正面 · 双肩入镜",
    whatEn: "Straight-on · shoulders visible",
    tipZh: "平视正面 · 双肩入镜",
    tipEn: "Straight-on · shoulders visible",
  },
  {
    category: "side",
    titleZh: "侧脸",
    titleEn: "Side",
    whatZh: "清晰轮廓 · 头发无遮挡",
    whatEn: "Clear jawline · hair off face",
    tipZh: "清晰轮廓 · 头发无遮挡",
    tipEn: "Clear jawline · hair off face",
  },
  {
    category: "half",
    titleZh: "半身",
    titleEn: "Half-body",
    whatZh: "头顶至腰 · 构图完整",
    whatEn: "Head to waist · uncropped",
    tipZh: "头顶至腰 · 构图完整",
    tipEn: "Head to waist · uncropped",
  },
]

type UploadSlotEntry = {
  file: File
  ref?: UploadedMediaRef
  previewUrl?: string
  uploading?: boolean
}

function isDirectMediaUrl(value?: string | null): value is string {
  return Boolean(
    value &&
      (value.startsWith("data:") ||
        value.startsWith("http://") ||
        value.startsWith("https://") ||
        value.startsWith("/"))
  )
}

function formatFileSizeLabel(bytes: number): string {
  if (!bytes || bytes <= 0) return ""
  const units = ["B", "KB", "MB", "GB"]
  const idx = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024))
  )
  return `${(bytes / 1024 ** idx).toFixed(idx ? 1 : 0)} ${units[idx]}`
}

const hydratedPhotoEntryCache = new Map<string, UploadSlotEntry>()

function photoCacheKey(ref: UploadedMediaRef): string {
  return `${ref.fileId}::${ref.name}`
}

async function hydrateMediaRefEntry(
  ref: UploadedMediaRef,
  fallbackMime: string
): Promise<UploadSlotEntry> {
  const key = photoCacheKey(ref)
  const cached = hydratedPhotoEntryCache.get(key)
  if (cached) return cached

  const mime = ref.contentType || fallbackMime
  if (isDirectMediaUrl(ref.fileId)) {
    const entry: UploadSlotEntry = {
      file: new File([], ref.name, { type: mime }),
      ref,
      previewUrl: ref.fileId,
    }
    hydratedPhotoEntryCache.set(key, entry)
    return entry
  }
  try {
    const resolved = await resolveFileSource(ref.fileId)
    if (resolved?.blob) {
      resolved.revoke?.()
      const entry: UploadSlotEntry = {
        file: new File([resolved.blob], ref.name, {
          type: mime || resolved.blob.type || fallbackMime,
        }),
        ref,
      }
      hydratedPhotoEntryCache.set(key, entry)
      return entry
    }
    if (resolved?.url) {
      const entry: UploadSlotEntry = {
        file: new File([], ref.name, { type: mime }),
        ref,
        previewUrl: resolved.url,
      }
      hydratedPhotoEntryCache.set(key, entry)
      return entry
    }
  } catch {
    // Fall through to metadata-only placeholder if file source cannot be resolved
  }
  const fallbackEntry: UploadSlotEntry = {
    file: new File([], ref.name, { type: mime }),
    ref,
  }
  hydratedPhotoEntryCache.set(key, fallbackEntry)
  return fallbackEntry
}

function buildInitialPhotoEntries(photos: UploadedMediaRef[]): UploadSlotEntry[] {
  const ready: UploadSlotEntry[] = []
  for (const ref of photos) {
    const key = photoCacheKey(ref)
    const cached = hydratedPhotoEntryCache.get(key)
    if (cached) {
      ready.push(cached)
      continue
    }
    if (isDirectMediaUrl(ref.fileId)) {
      const entry: UploadSlotEntry = {
        file: new File([], ref.name, { type: ref.contentType || "image/jpeg" }),
        ref,
        previewUrl: ref.fileId,
      }
      hydratedPhotoEntryCache.set(key, entry)
      ready.push(entry)
    }
  }
  return ready
}

function PhotoSlotPreview({ file, previewUrl }: { file: File; previewUrl?: string }) {
  const [local, setLocal] = useState<{ file: File; url: string } | null>(null)

  useEffect(() => {
    if (!file.size) return
    let mounted = true
    void readAsDataUrl(file).then((url) => {
      if (mounted) setLocal({ file, url })
    }).catch(() => undefined)
    return () => { mounted = false }
  }, [file])

  const src = file.size ? (local?.file === file ? local.url : undefined) : previewUrl
  return src
    ? <img src={src} alt={file.name} className="size-full object-cover" />
    : <ImagePlus aria-hidden="true" className="size-5 text-muted-foreground" />
}

function V6PhotoUploadSlot({
  uploadPhoto,
  slot,
  required,
  photos,
  onAddPhotos,
  onRemovePhoto,
  onUploadActivity,
}: {
  uploadPhoto: (file: File, onProgress: (percent: number) => void) => Promise<UploadedFileRecord>
  slot: (typeof PHOTO_SLOTS)[number]
  required: boolean
  photos: UploadedMediaRef[]
  onAddPhotos: (added: UploadedMediaRef[]) => void
  onRemovePhoto: (fileId: string, name: string) => void
  onUploadActivity: (change: number) => void
}) {
  const { t } = usePortal()
  const [entries, setEntries] = useState<UploadSlotEntry[]>(() =>
    buildInitialPhotoEntries(photos)
  )
  const entriesRef = useRef<UploadSlotEntry[]>(entries)
  useEffect(() => {
    entriesRef.current = entries
  }, [entries])

  useEffect(() => {
    let cancelled = false

    async function syncFromPersisted() {
      const current = entriesRef.current
      const persistedKeys = new Set(photos.map(photoCacheKey))
      const missing = photos.filter(
        (p) =>
          !current.some(
            (e) => e.ref?.fileId === p.fileId && e.ref?.name === p.name
          )
      )

      const hydrated =
        missing.length > 0
          ? await Promise.all(
              missing.map((ref) => hydrateMediaRefEntry(ref, "image/jpeg"))
            )
          : []

      if (cancelled) return

      setEntries((prev) => {
        const kept = prev.filter(
          (e) => !e.ref || persistedKeys.has(photoCacheKey(e.ref))
        )
        const dedupedNew = hydrated.filter(
          (h) =>
            !kept.some(
              (e) =>
                e.ref?.fileId === h.ref?.fileId && e.ref?.name === h.ref?.name
            )
        )
        if (dedupedNew.length === 0 && kept.length === prev.length) {
          return prev
        }
        return [...kept, ...dedupedNew]
      })
    }

    void syncFromPersisted()
    return () => {
      cancelled = true
    }
  }, [photos])

  const files = useMemo(() => entries.map((e) => e.file), [entries])

  function handleValueChange(nextFiles: File[]) {
    const nextSet = new Set(nextFiles)
    const removed = entriesRef.current.filter((e) => !nextSet.has(e.file))
    for (const item of removed) {
      if (item.ref) {
        onRemovePhoto(item.ref.fileId, item.ref.name)
      }
    }

    setEntries((prev) => {
      const kept = prev.filter((e) => nextSet.has(e.file))
      const keptFiles = new Set(kept.map((e) => e.file))
      const added: UploadSlotEntry[] = nextFiles
        .filter((f) => !keptFiles.has(f))
        .map((file) => ({ file, uploading: true }))
      if (added.length === 0 && kept.length === prev.length) {
        return prev
      }
      return [...kept, ...added]
    })
  }

  async function handleUpload(
    acceptedFiles: File[],
    options: {
      onProgress: (file: File, progress: number) => void
      onSuccess: (file: File) => void
      onError: (file: File, error: Error) => void
    }
  ) {
    if (acceptedFiles.length === 0) return
    onUploadActivity(1)
    try {
      const results = await Promise.allSettled(
        acceptedFiles.map(async (file): Promise<UploadedMediaRef> => {
          const item = await uploadPhoto(file, (percent) => options.onProgress(file, percent))
          return {
            fileId: item.fileId,
            name: item.name,
            contentType: item.type || file.type,
            size: item.size || file.size,
            category: slot.category,
            uploadedAt: new Date().toISOString(),
          }
        })
      )
      const refByFile = new Map<File, UploadedMediaRef>()
      const failedFiles = new Set<File>()
      results.forEach((result, index) => {
        const file = acceptedFiles[index]
        if (result.status === "fulfilled") {
          refByFile.set(file, result.value)
          options.onSuccess(file)
        } else {
          failedFiles.add(file)
          const message = t("上传失败，请重新选择此照片。", "Upload failed. Please select this photo again.")
          options.onError(file, new Error(message))
          toast.error(`${file.name}: ${message}`)
        }
      })
      setEntries((prev) => prev.filter((entry) => !failedFiles.has(entry.file)).map((entry) => {
        const ref = refByFile.get(entry.file)
        if (!ref) return entry
        const nextEntry = { ...entry, ref, uploading: false }
        hydratedPhotoEntryCache.set(photoCacheKey(ref), nextEntry)
        return nextEntry
      }))
      if (refByFile.size > 0) {
        onAddPhotos([...refByFile.values()])
        toast.success(t("照片已上传", "Photo uploaded"))
      }
    } finally {
      onUploadActivity(-1)
    }
  }

  return (
    <Card size="sm" className="flex h-full flex-col">
      <CardHeader className="border-b">
        <CardTitle>{t(slot.titleZh, slot.titleEn)}</CardTitle>
        {(required || photos.length > 0) && (
          <CardAction>
            <Badge
              variant={photos.length > 0 ? "default" : "outline"}
              className="gap-1 font-mono text-[0.6875rem]"
            >
              <AppMorphIcon
                icon={
                  photos.length > 0
                    ? v6PhotoSlotMorphIcons.active
                    : v6PhotoSlotMorphIcons.idle
                }
                spring={statusMorphSpring}
                size={12}
                className="size-3"
              />
              {photos.length > 0 ? photos.length : t("必填", "Required")}
            </Badge>
          </CardAction>
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col">
        <FileUpload
          value={files}
          onValueChange={handleValueChange}
          onUpload={handleUpload}
          accept="image/jpeg,image/png,image/webp"
          maxSize={PHOTO_MAX_BYTES}
          maxFiles={5}
          multiple
          onFileValidate={(file) => {
            if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
              return t(
                "仅支持 JPEG、PNG 或 WebP 图片",
                "Only JPEG, PNG, or WebP supported"
              )
            }
            if (file.size > PHOTO_MAX_BYTES) {
              return t("单张照片需小于 15 MB", "Must be under 15 MB")
            }
            return null
          }}
          onFileReject={(file, message) => {
            toast.error(`${file.name}: ${message}`)
          }}
          className="flex flex-1 flex-col gap-2.5"
        >
          {entries.length === 0 && photos.length > 0 ? (
            <div className="flex flex-1 flex-col gap-2.5">
              <Skeleton className="aspect-[4/3] w-full rounded-lg" />
              <Skeleton className="mt-auto h-9 w-full rounded-lg" />
            </div>
          ) : entries.length === 0 ? (
            <FileUploadDropzone className="flex min-h-[176px] w-full flex-1 cursor-pointer flex-col items-center justify-center gap-2.5 rounded-lg border border-dashed bg-muted/25 p-4 text-center">
              <div className="flex size-9 items-center justify-center rounded-full border bg-card text-muted-foreground">
                <ImagePlus className="size-4" aria-hidden="true" />
              </div>
              <span className="text-xs text-muted-foreground">
                {t(slot.tipZh, slot.tipEn)}
              </span>
              <FileUploadTrigger asChild>
                <Button type="button" variant="outline" size="xs">
                  <Upload data-icon="inline-start" aria-hidden="true" />
                  {t("上传照片", "Upload")}
                </Button>
              </FileUploadTrigger>
            </FileUploadDropzone>
          ) : (
            <>
              <FileUploadList
                className={cn(
                  "grid gap-2",
                  entries.length === 1 ? "grid-cols-1" : "grid-cols-2"
                )}
              >
                {entries.map((entry, index) => (
                  <FileUploadItem
                    key={
                      entry.ref
                        ? `${entry.ref.fileId.slice(0, 24)}-${entry.ref.name}-${index}`
                        : `${entry.file.name}-${entry.file.lastModified}-${index}`
                    }
                    value={entry.file}
                    className={cn(
                      "flex-col items-stretch overflow-hidden bg-card",
                      entries.length === 1 ? "gap-2 p-2" : "gap-1.5 p-1.5"
                    )}
                  >
                    <div className="relative w-full">
                      <FileUploadItemPreview
                        className={cn(
                          "size-auto w-full rounded-md border-0 bg-muted/40",
                          entries.length === 1
                            ? "aspect-[4/3]"
                            : "aspect-square"
                        )}
                        render={(file) => <PhotoSlotPreview file={file} previewUrl={entry.previewUrl} />}
                      >
                        {entry.uploading && (
                          <FileUploadItemProgress variant="fill" />
                        )}
                      </FileUploadItemPreview>

                      {entries.length > 1 && (
                        <FileUploadItemDelete asChild>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="secondary"
                            disabled={entry.uploading}
                            aria-label={t("删除照片", "Remove photo")}
                            className="absolute top-1.5 right-1.5 rounded-full bg-card/90 shadow-xs backdrop-blur-xs hover:bg-card"
                          >
                            <X aria-hidden="true" />
                          </Button>
                        </FileUploadItemDelete>
                      )}
                    </div>

                    {entries.length === 1 && (
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <FileUploadItemMetadata size="sm">
                          <span className="truncate text-xs font-medium text-foreground">
                            {entry.file.name}
                          </span>
                          <span className="truncate text-[0.6875rem] text-muted-foreground">
                            {formatFileSizeLabel(
                              entry.file.size || entry.ref?.size || 0
                            )}
                          </span>
                        </FileUploadItemMetadata>
                        <FileUploadItemDelete asChild>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            disabled={entry.uploading}
                            aria-label={t("删除照片", "Remove photo")}
                          >
                            <X aria-hidden="true" />
                          </Button>
                        </FileUploadItemDelete>
                      </div>
                    )}
                  </FileUploadItem>
                ))}
              </FileUploadList>

              <FileUploadDropzone className="mt-auto flex-row items-center justify-center gap-1.5 rounded-lg border border-dashed bg-muted/20 px-3 py-2 text-xs text-muted-foreground hover:bg-accent/30">
                <Upload className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{t("继续添加或拖入照片", "Add or drop more photos")}</span>
              </FileUploadDropzone>
            </>
          )}
        </FileUpload>
      </CardContent>
    </Card>
  )
}

export function StepAppearance({
  projectId,
  materials,
  contentSpec,
  onChange,
  onContentSpecChange,
  onUploadActivity,
  errors,
}: {
  projectId: string
  materials: ProjectRawMaterials
  contentSpec: ProjectContentSpec
  onChange: (update: (previous: ProjectRawMaterials) => ProjectRawMaterials) => void
  onContentSpecChange: (
    next:
      | ProjectContentSpec
      | ((previous: ProjectContentSpec) => ProjectContentSpec)
  ) => void
  onUploadActivity: (change: number) => void
  error?: string
  errors?: Record<string, string>
}) {
  const { t, zh } = usePortal()
  const { authUser } = useDemo()
  const brief = normalizeCreativeBrief(contentSpec.creativeBrief)
  const [wardrobePreview, setWardrobePreview] = useState<{
    title: string
    position: string
    vertical: string
  } | null>(null)
  const wardrobePreviewTrigger = useRef<HTMLButtonElement | null>(null)

  function updateBrief(
    patch:
      | Partial<ProjectCreativeBrief>
      | ((prev: ProjectCreativeBrief) => Partial<ProjectCreativeBrief>)
  ) {
    onContentSpecChange((prevSpec) => {
      const prevBrief = normalizeCreativeBrief(prevSpec.creativeBrief)
      const resolvedPatch =
        typeof patch === "function" ? patch(prevBrief) : patch
      return {
        ...prevSpec,
        creativeBrief: {
          ...prevBrief,
          ...resolvedPatch,
        },
      }
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("上传三视角照片", "Upload your photos")}
        </h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Sun className="size-3.5 text-foreground/70" aria-hidden="true" />
            {t("光线充足", "Good lighting")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ScanFace
              className="size-3.5 text-foreground/70"
              aria-hidden="true"
            />
            {t("无墨镜与重度滤镜", "No sunglasses or heavy filters")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck
              className="size-3.5 text-foreground/70"
              aria-hidden="true"
            />
            {t("仅用于专属数字人制作", "Private avatar use only")}
          </span>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        {zh ? (
          <>
            照片仅用于创建数字人，详见{" "}
            <LegalDocLink to="/biometric-privacy">《生物识别告知》</LegalDocLink> ·{" "}
            <LegalDocLink to="/privacy">《隐私政策》</LegalDocLink>。
          </>
        ) : (
          <>
            Photos are used only for your avatar ({" "}
            <LegalDocLink to="/biometric-privacy">Biometric Notice</LegalDocLink> ·{" "}
            <LegalDocLink to="/privacy">Privacy Policy</LegalDocLink>).
          </>
        )}
      </p>

      <V6AvatarAppearanceFields
        materials={materials}
        onChange={onChange}
        onUploadActivity={onUploadActivity}
        hideAppearancePreferences
        uploadPhoto={async (file, onProgress) => {
          const [uploaded] = await uploadProjectFiles(projectId, "photos", [file], {
            localOnly: Boolean(authUser?.isDemo),
            onProgress,
          })
          return uploaded
        }}
      />

      {/* Personal Creative Brief */}
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-base font-semibold text-foreground">
            {t("创作偏好", "Creative preferences")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup className="flex flex-col gap-4">
            {/* Row 1: Wardrobe & Environment (2 columns) */}
            <div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>{t("服装", "Wardrobe")}</FieldLabel>
                <RadioGroup
                  value={brief.wardrobe}
                  onValueChange={(v) =>
                    updateBrief({
                      wardrobe: v as ProjectCreativeBrief["wardrobe"],
                    })
                  }
                  className="flex flex-col gap-2"
                >
                  {CREATIVE_BRIEF_WARDROBE_OPTIONS.map((opt) => {
                    const id = `v6-brief-wardrobe-${opt.value}`
                    const selected = brief.wardrobe === opt.value
                    const examplePosition = {
                      business_formal: "13.2%",
                      business_casual: "56%",
                      relaxed_approachable: "98.7%",
                      my_own_reference: undefined,
                    }[opt.value]
                    return (
                      <div
                        key={opt.value}
                        className={cn(
                          "flex items-center gap-2.5 rounded-md py-0.5 text-sm transition-colors",
                          selected
                            ? "font-medium text-foreground"
                            : "text-foreground/80"
                        )}
                      >
                        <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 hover:text-foreground">
                          <RadioGroupItem id={id} value={opt.value} />
                          <span>{zh ? opt.zh : opt.en}</span>
                        </label>
                        {examplePosition && (
                          <div className="flex shrink-0 gap-1.5">
                            {[
                              { vertical: "11.5%", gender: t("男士", "Men") },
                              { vertical: "100%", gender: t("女士", "Women") },
                            ].map(({ vertical, gender }) => {
                              const title = `${zh ? opt.zh : opt.en} · ${gender}`
                              return (
                                <Button
                                  key={vertical}
                                  type="button"
                                  variant="ghost"
                                  className="group relative size-14 overflow-hidden rounded-md border p-0 focus-visible:ring-2 focus-visible:ring-ring"
                                  aria-label={t(`预览${title}服装示例`, `Preview ${title} outfit`)}
                                  onClick={(event) => {
                                    wardrobePreviewTrigger.current = event.currentTarget
                                    setWardrobePreview({ title, position: examplePosition, vertical })
                                  }}
                                >
                                  <span
                                    aria-hidden="true"
                                    className="size-full bg-muted bg-no-repeat"
                                    style={{
                                      backgroundImage: "url('/portal-media/guides/wardrobe-examples.png')",
                                      backgroundSize: "335% auto",
                                      backgroundPosition: `${examplePosition} ${vertical}`,
                                    }}
                                  />
                                  <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true">
                                    <Eye className="size-4" />
                                  </span>
                                </Button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </RadioGroup>
                <Dialog open={Boolean(wardrobePreview)} onOpenChange={(open) => { if (!open) setWardrobePreview(null) }}>
                  <DialogContent className="sm:max-w-lg" onCloseAutoFocus={(event) => {
                    event.preventDefault()
                    wardrobePreviewTrigger.current?.focus()
                  }}>
                    {wardrobePreview && (
                      <>
                        <DialogHeader>
                          <DialogTitle>{wardrobePreview.title}</DialogTitle>
                          <DialogDescription className="text-xs">
                            {t("服装风格示例，仅供参考。", "Outfit style example for reference only.")}
                          </DialogDescription>
                        </DialogHeader>
                        <div
                          role="img"
                          aria-label={wardrobePreview.title}
                          className="mx-auto aspect-square w-full max-w-[min(100%,60dvh)] rounded-xl border bg-muted bg-no-repeat"
                          style={{
                            backgroundImage: "url('/portal-media/guides/wardrobe-examples.png')",
                            backgroundSize: "335% auto",
                            backgroundPosition: `${wardrobePreview.position} ${wardrobePreview.vertical}`,
                          }}
                        />
                        <DialogFooter>
                          <Button type="button" variant="outline" onClick={() => setWardrobePreview(null)}>
                            {t("关闭", "Close")}
                          </Button>
                        </DialogFooter>
                      </>
                    )}
                  </DialogContent>
                </Dialog>
              </Field>

              <Field>
                <FieldLabel>{t("场景", "Environment")}</FieldLabel>
                <RadioGroup
                  value={brief.environment}
                  onValueChange={(v) =>
                    updateBrief({
                      environment: v as ProjectCreativeBrief["environment"],
                    })
                  }
                  className="flex flex-col gap-2"
                >
                  {CREATIVE_BRIEF_ENVIRONMENT_OPTIONS.map((opt) => {
                    const id = `v6-brief-env-${opt.value}`
                    const selected = brief.environment === opt.value
                    return (
                      <label
                        key={opt.value}
                        htmlFor={id}
                        className={cn(
                          "flex cursor-pointer items-center gap-2.5 rounded-md py-0.5 text-sm transition-colors hover:text-foreground",
                          selected
                            ? "font-medium text-foreground"
                            : "text-foreground/80"
                        )}
                      >
                        <RadioGroupItem id={id} value={opt.value} />
                        <span>{zh ? opt.zh : opt.en}</span>
                      </label>
                    )
                  })}
                </RadioGroup>
              </Field>
            </div>

            {/* Full-width conditional reference image uploaders */}
            <AnimatePresence initial={false}>
              {brief.wardrobe === "my_own_reference" && (
                <motion.div
                  key="my-own-wardrobe-reference-uploader"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={v6SpringTransition}
                  className="overflow-hidden"
                >
                  <V6ReferenceUploadField
                    projectId={projectId}
                    label={t("上传服装参考图", "Upload wardrobe reference images")}
                    description={t(
                      "请至少上传 1 张（最多 4 张）期望的穿搭/服装参考图，完成后方可继续下一步。",
                      "Upload 1–4 reference images of your preferred outfit (at least 1 required to continue)."
                    )}
                    files={brief.wardrobeReferenceFiles ?? []}
                    dropzoneLabel={t(
                      "拖入或选择服装参考图（JPG / PNG / WebP）",
                      "Drop or browse wardrobe reference images"
                    )}
                    successMessage={t(
                      "服装参考图已添加",
                      "Wardrobe reference image added"
                    )}
                    error={errors?.wardrobeReference}
                    onUploadActivity={onUploadActivity}
                    onChange={(nextOrUpdater) =>
                      updateBrief((prevBrief) => ({
                        wardrobeReferenceFiles:
                          typeof nextOrUpdater === "function"
                            ? nextOrUpdater(prevBrief.wardrobeReferenceFiles ?? [])
                            : nextOrUpdater,
                      }))
                    }
                  />
                </motion.div>
              )}
              {brief.environment === "my_own_reference" && (
                <motion.div
                  key="my-own-reference-uploader"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={v6SpringTransition}
                  className="overflow-hidden"
                >
                  <V6ReferenceUploadField
                    projectId={projectId}
                    label={t("上传场景参考图", "Upload scene reference images")}
                    description={t(
                      "请至少上传 1 张（最多 4 张）期望的背景/空间参考图，完成后方可继续下一步。",
                      "Upload 1–4 reference images of your preferred setting (at least 1 required to continue)."
                    )}
                    files={brief.environmentReferenceFiles}
                    dropzoneLabel={t(
                      "拖入或选择场景参考图（JPG / PNG / WebP）",
                      "Drop or browse scene reference images"
                    )}
                    successMessage={t(
                      "场景参考图已添加",
                      "Scene reference image added"
                    )}
                    error={errors?.environmentReference}
                    onUploadActivity={onUploadActivity}
                    onChange={(nextOrUpdater) =>
                      updateBrief((prevBrief) => ({
                        environmentReferenceFiles:
                          typeof nextOrUpdater === "function"
                            ? nextOrUpdater(prevBrief.environmentReferenceFiles)
                            : nextOrUpdater,
                      }))
                    }
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Row 2: Appearance & Performance (2 columns) */}
            <div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>{t("形象风格", "Appearance")}</FieldLabel>
                <RadioGroup
                  value={brief.appearance}
                  onValueChange={(v) =>
                    updateBrief({
                      appearance: v as ProjectCreativeBrief["appearance"],
                    })
                  }
                  className="flex flex-col gap-2"
                >
                  {CREATIVE_BRIEF_APPEARANCE_OPTIONS.map((opt) => {
                    const id = `v6-brief-appearance-${opt.value}`
                    const selected = brief.appearance === opt.value
                    return (
                      <label
                        key={opt.value}
                        htmlFor={id}
                        className={cn(
                          "flex cursor-pointer items-center gap-2.5 rounded-md py-0.5 text-sm transition-colors hover:text-foreground",
                          selected
                            ? "font-medium text-foreground"
                            : "text-foreground/80"
                        )}
                      >
                        <RadioGroupItem id={id} value={opt.value} />
                        <span>{zh ? opt.zh : opt.en}</span>
                      </label>
                    )
                  })}
                </RadioGroup>
              </Field>

              <Field>
                <FieldLabel>{t("表演风格", "Performance")}</FieldLabel>
                <RadioGroup
                  value={brief.performance}
                  onValueChange={(v) =>
                    updateBrief({
                      performance: v as ProjectCreativeBrief["performance"],
                    })
                  }
                  className="flex flex-col gap-2"
                >
                  {CREATIVE_BRIEF_PERFORMANCE_OPTIONS.map((opt) => {
                    const id = `v6-brief-performance-${opt.value}`
                    const selected = brief.performance === opt.value
                    return (
                      <label
                        key={opt.value}
                        htmlFor={id}
                        className={cn(
                          "flex cursor-pointer items-center gap-2.5 rounded-md py-0.5 text-sm transition-colors hover:text-foreground",
                          selected
                            ? "font-medium text-foreground"
                            : "text-foreground/80"
                        )}
                      >
                        <RadioGroupItem id={id} value={opt.value} />
                        <span>{zh ? opt.zh : opt.en}</span>
                      </label>
                    )
                  })}
                </RadioGroup>
              </Field>
            </div>

            <Separator />

            {/* 5. Special requests */}
            <Field>
              <FieldLabel htmlFor="v6-content-notes">
                {t("其他定制要求（选填）", "Special requests (Optional)")}
              </FieldLabel>
              <InputGroup>
                <InputGroupTextarea
                  id="v6-content-notes"
                  rows={2}
                  value={contentSpec.additionalNotes}
                  onChange={(e) =>
                    onContentSpecChange((prevSpec) => ({
                      ...prevSpec,
                      additionalNotes: e.target.value,
                    }))
                  }
                  placeholder={t(
                    "例如：保留自然面部特征，打光柔和显气色，整体专业得体，或补充关键词读音等说明…",
                    "Keep my natural facial features. Make the lighting flattering and the overall look professional."
                  )}
                />
                {contentSpec.additionalNotes.length > 0 && (
                  <InputGroupAddon
                    align="block-end"
                    className="justify-between border-t border-border/50 py-1"
                  >
                    <InputGroupText className="font-mono text-[0.6875rem]">
                      {contentSpec.additionalNotes.length} {t("字", "chars")}
                    </InputGroupText>
                    <InputGroupButton
                      onClick={() =>
                        onContentSpecChange((prevSpec) => ({
                          ...prevSpec,
                          additionalNotes: "",
                        }))
                      }
                    >
                      <X aria-hidden="true" />
                      {t("清空", "Clear")}
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>
    </div>
  )
}

export function V6AvatarAppearanceFields({
  materials,
  onChange,
  onUploadActivity,
  uploadPhoto,
  requireAllViews = true,
  hideAppearancePreferences = false,
}: {
  materials: ProjectRawMaterials
  requireAllViews?: boolean
  hideAppearancePreferences?: boolean
  onChange: (update: (previous: ProjectRawMaterials) => ProjectRawMaterials) => void
  onUploadActivity: (change: number) => void
  uploadPhoto: (file: File, onProgress: (percent: number) => void) => Promise<UploadedFileRecord>
}) {
  const { t } = usePortal()

  function addPhotos(added: UploadedMediaRef[]) {
    onChange((previous) => ({ ...previous, photos: [...previous.photos, ...added] }))
  }

  function removePhoto(fileId: string, name: string) {
    onChange((previous) => ({
      ...previous,
      photos: previous.photos.filter(
        (p) => !(p.fileId === fileId && p.name === name)
      ),
    }))
  }

  return (
    <>
      <Card size="sm">
        <CardContent className="space-y-3">
          <div>
            <p className="text-sm font-medium">
              {t("照片可以这样拍", "Photo examples")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("职业照或手机自拍均可，无需专门拍摄职业照。", "Professional photos or phone selfies both work; a professional shoot is not required.")}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex min-w-0 items-center gap-3 rounded-lg border bg-muted/20 p-2.5">
              <img
                src="/marketing/assets/media/45a6a4e9-5773-4eae-a474-b2e87a6f9636.png"
                alt={t("职业照示例", "Example professional photo")}
                className="h-20 w-16 shrink-0 rounded-md object-cover object-top"
                loading="lazy"
              />
              <div>
                <p className="text-sm font-medium">{t("职业照", "Professional photo")}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {t("清晰、自然、光线均匀。", "Clear, natural, and evenly lit.")}
                </p>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-3 rounded-lg border bg-muted/20 p-2.5">
              <img
                src="/examples/selfie-guide-generated.png"
                alt={t("手持手机自拍示例", "Example of taking a handheld phone selfie")}
                className="h-20 w-24 shrink-0 rounded-md object-cover"
                loading="lazy"
              />
              <div>
                <p className="text-sm font-medium">{t("手机手持自拍", "Handheld phone selfie")}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {t("手持手机，在明亮处拍摄，保持面部清晰。", "Hold your phone in a bright place and keep your face clear.")}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {PHOTO_SLOTS.map((slot) => (
          <V6PhotoUploadSlot
            key={slot.category}
            uploadPhoto={uploadPhoto}
            slot={slot}
            required={requireAllViews}
            photos={materials.photos.filter((p) => p.category === slot.category)}
            onAddPhotos={addPhotos}
            onRemovePhoto={removePhoto}
            onUploadActivity={onUploadActivity}
          />
        ))}
      </div>

      {!hideAppearancePreferences && (
        <Card size="sm">
          <CardContent>
            <Field>
              <FieldLabel htmlFor="v6-appearance-pref">
                {t("外观与造型偏好（选填）", "Appearance preferences (Optional)")}
              </FieldLabel>
              <InputGroup>
                <InputGroupTextarea
                  id="v6-appearance-pref"
                  rows={2}
                  value={materials.appearancePreferences || ""}
                  onChange={(e) => {
                    const appearancePreferences = e.target.value
                    onChange((previous) => ({ ...previous, appearancePreferences }))
                  }}
                  placeholder={t(
                    "例如：深色西装外套、自然妆容、温暖室内背景…",
                    "e.g. Navy blazer, natural look, bright modern office lighting…"
                  )}
                />
                {(materials.appearancePreferences || "").length > 0 && (
                  <InputGroupAddon
                    align="block-end"
                    className="justify-between border-t border-border/50 py-1"
                  >
                    <InputGroupText className="font-mono text-[0.6875rem]">
                      {(materials.appearancePreferences || "").length}{" "}
                      {t("字", "chars")}
                    </InputGroupText>
                    <InputGroupButton
                      onClick={() =>
                        onChange((previous) => ({ ...previous, appearancePreferences: "" }))
                      }
                    >
                      <X aria-hidden="true" />
                      {t("清空", "Clear")}
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
            </Field>
          </CardContent>
        </Card>
      )}
    </>
  )
}

// ============================================================================
// Step 4 — Your Voice (15s Recorder + Upload + Verbatim ZH / EN / ES Scripts)
// ============================================================================
export function StepVoice({
  projectId,
  materials,
  onChange,
  hasExistingActiveAvatar = false,
}: {
  projectId: string
  materials: ProjectRawMaterials
  onChange: (next: ProjectRawMaterials) => void
  hasExistingActiveAvatar?: boolean
  error?: string
}) {
  const { t, zh } = usePortal()
  const { authUser } = useDemo()
  const [inputMode, setInputMode] = useState<"record" | "upload">("record")
  const [scriptLang, setScriptLang] = useState<"zh-CN" | "en" | "es">(
    zh ? "zh-CN" : "en"
  )
  const [recording, setRecording] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [micBars, setMicBars] = useState<number[]>(() => Array(9).fill(8))
  const [micDevices, setMicDevices] = useState<
    Array<{ deviceId: string; label: string }>
  >([])
  const [selectedMicId, setSelectedMicId] = useState<string>("default")
  const [activeMicLabel, setActiveMicLabel] = useState<string | null>(null)
  const [audioCheck, setAudioCheck] = useState<{
    fileId: string
    hasSound: boolean
    peak: number
  } | null>(null)
  const [micError, setMicError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [localAudio, setLocalAudio] = useState<{
    fileId: string
    url: string
  } | null>(null)
  const [resolvedAudio, setResolvedAudio] = useState<{
    fileId: string
    url: string
  } | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const localObjectUrlRef = useRef<{ fileId: string; url: string } | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const levelRafRef = useRef<number | null>(null)

  async function refreshMicDevices() {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      return
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      const inputs = devices
        .filter((d) => d.kind === "audioinput" && d.deviceId)
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${idx + 1}`,
        }))
      if (inputs.length > 0) {
        setMicDevices(inputs)
      }
    } catch {
      // Ignore device enumeration failure
    }
  }

  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      return
    }
    let cancelled = false
    void navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        if (cancelled) return
        const inputs = devices
          .filter((d) => d.kind === "audioinput" && d.deviceId)
          .map((d, idx) => ({
            deviceId: d.deviceId,
            label: d.label || `Microphone ${idx + 1}`,
          }))
        if (inputs.length > 0) {
          setMicDevices(inputs)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  function stopMicMeter() {
    if (levelRafRef.current !== null) {
      cancelAnimationFrame(levelRafRef.current)
      levelRafRef.current = null
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined)
      audioCtxRef.current = null
    }
    setMicBars(Array(9).fill(8))
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      if (levelRafRef.current !== null) cancelAnimationFrame(levelRafRef.current)
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => undefined)
      }
      streamRef.current?.getTracks().forEach((tr) => tr.stop())
      if (localObjectUrlRef.current) {
        URL.revokeObjectURL(localObjectUrlRef.current.url)
        localObjectUrlRef.current = null
      }
    }
  }, [])

  async function inspectAudioBlob(blob: Blob): Promise<{
    hasSound: boolean
    peak: number
    decodedDuration?: number
  } | null> {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext
      if (!AudioCtx) return null
      const ctx = new AudioCtx()
      try {
        const buffer = await ctx.decodeAudioData(await blob.arrayBuffer())
        let peak = 0
        for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
          const data = buffer.getChannelData(ch)
          for (let i = 0; i < data.length; i++) {
            const amp = Math.abs(data[i])
            if (amp > peak) peak = amp
          }
        }
        return {
          hasSound: peak >= 0.003,
          peak,
          decodedDuration: Number.isFinite(buffer.duration)
            ? buffer.duration
            : undefined,
        }
      } finally {
        void ctx.close().catch(() => undefined)
      }
    } catch {
      return null
    }
  }

  async function persistAudioBlob(
    blob: Blob,
    fileName: string,
    durationSec?: number
  ) {
    setUploading(true)
    try {
      const inspected = await inspectAudioBlob(blob)
      const resolvedDur =
        durationSec ??
        (inspected?.decodedDuration
          ? Math.max(1, Math.round(inspected.decodedDuration))
          : undefined)
      const file = new File([blob], fileName, {
        type: blob.type || "audio/webm",
      })
      const objectUrl = URL.createObjectURL(file)
      let savedRef: UploadedMediaRef
      try {
        const remote = await uploadProjectFiles(projectId, "voice", [file], {
          localOnly: authUser?.isDemo,
        })
        savedRef = {
          fileId: remote[0].fileId,
          name: remote[0].name,
          contentType: remote[0].type || file.type,
          size: remote[0].size || file.size,
          durationSec: resolvedDur,
          scriptLocale: scriptLang,
          uploadedAt: new Date().toISOString(),
        }
      } catch {
        const fallbackDataUrl = await readAsDataUrl(file)
        savedRef = {
          fileId: fallbackDataUrl,
          name: file.name,
          contentType: file.type,
          size: file.size,
          durationSec: resolvedDur,
          scriptLocale: scriptLang,
          uploadedAt: new Date().toISOString(),
        }
      }
      if (localObjectUrlRef.current) {
        URL.revokeObjectURL(localObjectUrlRef.current.url)
      }
      localObjectUrlRef.current = { fileId: savedRef.fileId, url: objectUrl }
      setLocalAudio({ fileId: savedRef.fileId, url: objectUrl })
      if (inspected) {
        setAudioCheck({
          fileId: savedRef.fileId,
          hasSound: inspected.hasSound,
          peak: inspected.peak,
        })
      } else {
        setAudioCheck(null)
      }
      onChange({ ...materials, voice: savedRef })
      if (inspected && !inspected.hasSound) {
        toast.warning(
          t(
            "这段音频几乎没有声音（静音），请检查系统麦克风输入或更换有声文件。",
            "This audio clip appears silent. Check your microphone input or upload a clip with sound."
          )
        )
      } else {
        toast.success(t("声音样本已保存", "Voice sample saved"))
      }
    } finally {
      setUploading(false)
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    stopMicMeter()
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop()
    }
    setRecording(false)
  }

  async function startRecording() {
    setMicError(null)
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicError(
        t(
          "当前浏览器不支持网页录音，已切换至「上传音频」。",
          "Browser recording is unavailable here. Switched to Upload Audio."
        )
      )
      setInputMode("upload")
      return
    }
    try {
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(selectedMicId && selectedMicId !== "default"
          ? { deviceId: { exact: selectedMicId } }
          : {}),
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
      })
      const activeTrack = stream.getAudioTracks()[0]
      setActiveMicLabel(activeTrack?.label || null)
      void refreshMicDevices()
      streamRef.current = stream
      chunksRef.current = []
      const preferredMime = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
      ].find((m) => MediaRecorder.isTypeSupported(m))
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder
      const startedAt = Date.now()

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext
        const ctx = new AudioCtx()
        audioCtxRef.current = ctx
        if (ctx.state === "suspended") {
          await ctx.resume()
        }
        const source = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 256
        analyser.smoothingTimeConstant = 0.65
        const silentGain = ctx.createGain()
        silentGain.gain.value = 0
        source.connect(analyser)
        analyser.connect(silentGain)
        silentGain.connect(ctx.destination)
        const timeBuf = new Float32Array(analyser.fftSize)
        const freqBuf = new Uint8Array(analyser.frequencyBinCount)
        const tick = () => {
          analyser.getFloatTimeDomainData(timeBuf)
          analyser.getByteFrequencyData(freqBuf)
          let sum = 0
          let peak = 0
          for (let i = 0; i < timeBuf.length; i++) {
            const sample = Math.abs(timeBuf[i])
            if (sample > peak) peak = sample
            sum += sample * sample
          }
          const rms = Math.sqrt(sum / timeBuf.length)
          const level = Math.min(
            100,
            Math.round(Math.max(rms * 420, peak * 180))
          )

          const bandOffsets = [1, 2, 4, 6, 9, 13, 18, 24, 32]
          const nextBars = bandOffsets.map((bin, idx) => {
            const freqVal = (freqBuf[bin] ?? 0) / 255
            const centerWeight = 1 - Math.abs(idx - 4) * 0.1
            const heightPct = Math.max(
              10,
              Math.min(
                100,
                Math.round(
                  Math.max(freqVal * 115, (level / 100) * 95 * centerWeight)
                )
              )
            )
            return heightPct
          })
          setMicBars(nextBars)
          levelRafRef.current = requestAnimationFrame(tick)
        }
        levelRafRef.current = requestAnimationFrame(tick)
      } catch {
        // Optional live meter unavailable
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data)
      }
      recorder.onstop = () => {
        stopMicMeter()
        stream.getTracks().forEach((tr) => tr.stop())
        const mimeType = recorder.mimeType || preferredMime || "audio/webm"
        const blob = new Blob(chunksRef.current, { type: mimeType })
        const ext = mimeType.includes("mp4") ? "m4a" : "webm"
        const dur = Math.min(
          VOICE_MAX_SECONDS,
          Math.max(1, Math.round((Date.now() - startedAt) / 1000))
        )
        void persistAudioBlob(blob, `voice-sample-${dur}s.${ext}`, dur)
      }
      recorder.start(250)
      setRecording(true)
      setElapsedSec(0)
      timerRef.current = window.setInterval(() => {
        const secs = (Date.now() - startedAt) / 1000
        if (secs >= VOICE_MAX_SECONDS) {
          setElapsedSec(VOICE_MAX_SECONDS)
          stopRecording()
        } else {
          setElapsedSec(secs)
        }
      }, 100)
    } catch {
      setMicError(
        t(
          "麦克风权限被拒绝或设备不可用，您可直接上传本地录音文件替代。",
          "Microphone access was denied or unavailable. Upload an audio file instead."
        )
      )
      setInputMode("upload")
    }
  }

  async function handleAudioUpload(files: File[]) {
    const file = files[0]
    if (!file) return
    if (file.size > VOICE_MAX_BYTES) {
      toast.error(t("音频文件必须小于 20 MB。", "Audio file must be under 20 MB."))
      return
    }
    const duration = await probeAudioDuration(file)
    if (duration !== null && duration > VOICE_MAX_SECONDS + 0.5) {
      toast.error(
        t(
          `当前音频约 ${Math.ceil(duration)} 秒，超过 15 秒上限，请重新上传不超过 15 秒的录音。`,
          `This clip is ${Math.ceil(duration)}s (max 15s). Please upload a clip up to 15 seconds.`
        )
      )
      return
    }
    await persistAudioBlob(
      file,
      file.name,
      duration ? Math.round(duration) : undefined
    )
  }

  useEffect(() => {
    const fileId = materials.voice?.fileId
    if (
      !fileId ||
      isDirectMediaUrl(fileId) ||
      localObjectUrlRef.current?.fileId === fileId
    ) {
      return
    }
    let cancelled = false
    let revoke: (() => void) | undefined
    void resolveFileSource(fileId).then((resolved) => {
      if (cancelled) {
        resolved?.revoke?.()
        return
      }
      if (resolved?.url) {
        revoke = resolved.revoke
        setResolvedAudio({ fileId, url: resolved.url })
      }
    })
    return () => {
      cancelled = true
      revoke?.()
    }
  }, [materials.voice?.fileId])

  const activeScript = V6_VOICE_READING_SCRIPTS[scriptLang]
  const currentVoiceFileId = materials.voice?.fileId
  const playableSrc = !currentVoiceFileId
    ? null
    : localAudio?.fileId === currentVoiceFileId
      ? localAudio.url
      : isDirectMediaUrl(currentVoiceFileId)
        ? currentVoiceFileId
        : resolvedAudio?.fileId === currentVoiceFileId
          ? resolvedAudio.url
          : null

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("录制或上传声音样本", "Capture your voice")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t(
            "15 秒内 · 用于克隆您的自然音色",
            "Up to 15s · Used to clone your natural voice"
          )}
        </p>
      </div>

      <p className="text-xs text-muted-foreground">
        {zh ? (
          <>
            录音仅用于声音克隆，详见{" "}
            <LegalDocLink to="/biometric-privacy">《生物识别告知》</LegalDocLink>。
          </>
        ) : (
          <>
            Voice audio is used only for voice cloning ({" "}
            <LegalDocLink to="/biometric-privacy">Biometric Notice</LegalDocLink>).
          </>
        )}
      </p>

      {/* Trilingual Verbatim Reading Scripts using official spring-animated shadcn Tabs */}
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-sm">
            {t("朗读示范文案（任选一种语言即可）", "Reading script (pick any one language)")}
          </CardTitle>
          <CardAction>
            <Tabs
              value={scriptLang}
              onValueChange={(v) => setScriptLang(v as "zh-CN" | "en" | "es")}
            >
              <TabsList>
                <TabsTrigger value="zh-CN" className="text-xs">
                  {V6_VOICE_READING_SCRIPTS["zh-CN"].label}
                </TabsTrigger>
                <TabsTrigger value="en" className="text-xs">
                  {V6_VOICE_READING_SCRIPTS.en.label}
                </TabsTrigger>
                <TabsTrigger value="es" className="text-xs">
                  {V6_VOICE_READING_SCRIPTS.es.label}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </CardAction>
          <CardDescription className="text-xs">
            Up to 15 seconds. If the full script takes longer, read one or two
            complete sentences at your natural pace.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="rounded-lg border bg-background px-4 py-3.5">
            <p className="text-base leading-relaxed text-foreground">
              {activeScript.text}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {t(
                "仅作声音采集参考，不会作为正式视频台词（任选 1 种语言即可）",
                "Voice reference only — never used as your video script."
              )}
            </span>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => {
                void navigator.clipboard?.writeText(activeScript.text)
                toast.success(t("已复制示范文案", "Script copied"))
              }}
            >
              <Copy data-icon="inline-start" aria-hidden="true" />
              {t("复制文案", "Copy")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4">
          <Tabs
            value={inputMode}
            onValueChange={(v) => setInputMode(v as "record" | "upload")}
          >
            <TabsList className="w-full">
              <TabsTrigger value="record" className="flex-1">
                <Mic aria-hidden="true" />
                {t("网页麦克风录音", "Record My Voice")}
              </TabsTrigger>
              <TabsTrigger value="upload" className="flex-1">
                <Upload aria-hidden="true" />
                {t("上传音频文件", "Upload Audio")}
              </TabsTrigger>
            </TabsList>

            {micError && (
              <Alert className="mt-3">
                <AlertCircle aria-hidden="true" />
                <AlertDescription>{micError}</AlertDescription>
              </Alert>
            )}

            <TabsContent value="record" className="pt-3">
              <div className="flex h-[212px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/30 px-6 text-center">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-2xl font-semibold tabular-nums">
                    {elapsedSec.toFixed(1)}s{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      / 15.0s
                    </span>
                  </span>
                  {recording && (
                    <div
                      aria-label={t("实时麦克风信号", "Live microphone signal")}
                      className="flex h-6 items-center gap-0.5"
                    >
                      {micBars.map((pct, idx) => (
                        <span
                          key={idx}
                          className="w-1 rounded-full bg-emerald-600 transition-[height] duration-75"
                          style={{
                            height: `${Math.max(20, pct)}%`,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
                <Progress
                  value={Math.min(100, (elapsedSec / VOICE_MAX_SECONDS) * 100)}
                  className="max-w-xs"
                />
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    type="button"
                    variant={recording ? "destructive" : "default"}
                    onClick={
                      recording ? stopRecording : () => void startRecording()
                    }
                    disabled={!recording && uploading}
                  >
                    <AppMorphIcon
                      icon={
                        recording
                          ? v6VoiceRecordMorphIcons.active
                          : v6VoiceRecordMorphIcons.idle
                      }
                      spring={navMorphSpring}
                      size={15}
                      className="size-4"
                    />
                    {recording
                      ? t("停止录音", "Stop Recording")
                      : materials.voice
                        ? t("重新录制（最多 15 秒）", "Re-record (up to 15s)")
                        : t("开始录音（最多 15 秒）", "Start Recording (up to 15s)")}
                  </Button>

                  {micDevices.length > 1 && !recording && (
                    <Select
                      value={selectedMicId}
                      onValueChange={setSelectedMicId}
                    >
                      <SelectTrigger
                        size="sm"
                        className="max-w-[220px] bg-card text-xs"
                        aria-label={t("选择麦克风设备", "Select microphone")}
                      >
                        <SelectValue
                          placeholder={t("默认麦克风", "Default mic")}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {micDevices.map((dev) => (
                            <SelectItem
                              key={dev.deviceId}
                              value={dev.deviceId}
                              className="text-xs"
                            >
                              {dev.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  )}
                </div>
                {activeMicLabel && (
                  <span className="max-w-full truncate text-[0.6875rem] text-muted-foreground">
                    {t(`当前输入设备：${activeMicLabel}`, `Input: ${activeMicLabel}`)}
                  </span>
                )}
              </div>
            </TabsContent>

            <TabsContent value="upload" className="pt-3">
              <FileUpload
                accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/m4a,audio/webm,audio/*"
                maxSize={VOICE_MAX_BYTES}
                maxFiles={1}
                disabled={uploading}
                onAccept={(files) => void handleAudioUpload(files)}
                onFileReject={(file, message) => {
                  toast.error(`${file.name}: ${message}`)
                }}
              >
                <FileUploadDropzone className="flex h-[212px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/30 px-6 text-center">
                  <FileAudio className="size-7 text-muted-foreground" />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium">
                      {t(
                        "拖拽或上传 MP3 / WAV / M4A / WebM 录音",
                        "Drop or upload MP3, WAV, M4A, or WebM"
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t(
                        "最长 15 秒，文件小于 20 MB。",
                        "Up to 15 seconds, under 20 MB."
                      )}
                    </span>
                  </div>
                  <FileUploadTrigger asChild>
                    <Button type="button" disabled={uploading}>
                      <Upload data-icon="inline-start" aria-hidden="true" />
                      {uploading
                        ? t("上传中…", "Uploading…")
                        : t("选择音频文件", "Choose Audio File")}
                    </Button>
                  </FileUploadTrigger>
                </FileUploadDropzone>
              </FileUpload>
            </TabsContent>
          </Tabs>

          <AnimatePresence initial={false}>
            {materials.voice && (
              <motion.div
                key="v6-voice-preview-card"
                initial={{ opacity: 0, height: 0, y: -6 }}
                animate={{ opacity: 1, height: "auto", y: 0 }}
                exit={{ opacity: 0, height: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium">
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                      <span className="truncate">{materials.voice.name}</span>
                      {materials.voice.durationSec ? (
                        <Badge
                          variant="outline"
                          className="font-mono text-[0.6875rem]"
                        >
                          {materials.voice.durationSec}s
                        </Badge>
                      ) : null}
                      {materials.voice.size ? (
                        <span className="font-mono text-[0.6875rem] font-normal text-muted-foreground">
                          {formatFileSizeLabel(materials.voice.size)}
                        </span>
                      ) : null}
                      {audioCheck?.fileId === materials.voice.fileId && (
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[0.6875rem]",
                            audioCheck.hasSound
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                          )}
                        >
                          {audioCheck.hasSound
                            ? t("已检测到人声", "Voice detected")
                            : t("音频为静音", "Silent audio")}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {playableSrc && (
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() =>
                            downloadFile(playableSrc, materials.voice!.name)
                          }
                        >
                          <Download
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          {t("下载", "Download")}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() => {
                          onChange({ ...materials, voice: null })
                          window.setTimeout(() => {
                            if (localObjectUrlRef.current) {
                              URL.revokeObjectURL(localObjectUrlRef.current.url)
                              localObjectUrlRef.current = null
                            }
                            setLocalAudio(null)
                            setResolvedAudio(null)
                            setAudioCheck(null)
                          }, 260)
                        }}
                      >
                        <Trash2 data-icon="inline-start" aria-hidden="true" />
                        {t("移除", "Remove")}
                      </Button>
                    </div>
                  </div>
                  {audioCheck?.fileId === materials.voice.fileId &&
                    !audioCheck.hasSound && (
                      <p className="text-xs text-amber-800">
                        {t(
                          "这段音频文件内容几乎为静音。请检查 Windows 麦克风权限/输入音量，或在上方切换其他麦克风设备后重录。",
                          "The recorded/uploaded audio file contains near-zero sound. Check your OS microphone input or switch devices above."
                        )}
                      </p>
                    )}
                  {playableSrc && (
                    <MediaPlayer
                      key={playableSrc}
                      label={materials.voice.name}
                      fallbackDuration={materials.voice.durationSec}
                      autoHide={false}
                      className="overflow-hidden rounded-lg bg-brand-navy px-3 py-2 text-white"
                    >
                      <MediaPlayerAudio
                        className="sr-only"
                        src={playableSrc}
                        preload="auto"
                        playsInline
                        onLoadedMetadata={(e) => {
                          e.currentTarget.muted = false
                          e.currentTarget.volume = 1
                        }}
                      />
                      <MediaPlayerControls className="static relative inset-auto flex w-full items-center gap-2 p-0">
                        <MediaPlayerPlay
                          aria-label={t("播放或暂停", "Play or pause")}
                        />
                        <MediaPlayerSeek />
                        <MediaPlayerTime
                          variant="progress"
                          className="shrink-0 font-mono text-xs tabular-nums"
                        />
                        <MediaPlayerVolume />
                      </MediaPlayerControls>
                    </MediaPlayer>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {hasExistingActiveAvatar && (
        <Card size="sm">
          <CardContent>
            <Field orientation="horizontal" className="items-start gap-2.5">
              <Checkbox
                id="v6-save-default-avatar"
                checked={materials.saveAsDefaultAvatar !== false}
                onCheckedChange={(v) =>
                  onChange({ ...materials, saveAsDefaultAvatar: Boolean(v) })
                }
                className="mt-0.5"
              />
              <FieldContent className="gap-0.5">
                <FieldLabel
                  htmlFor="v6-save-default-avatar"
                  className="text-xs font-medium"
                >
                  {t(
                    "设为默认数字人形象与声音",
                    "Save as default avatar & voice"
                  )}
                </FieldLabel>
                <FieldDescription className="text-xs">
                  {t(
                    "确认定妆照后将替换原有默认数字人；临时更换造型可取消勾选。",
                    "Replaces current default after confirmation. Uncheck for a one-off look."
                  )}
                </FieldDescription>
              </FieldContent>
            </Field>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function FileImagePreviewPopover({
  file,
  previewUrl,
  title,
  showDarkVariant = false,
}: {
  file: File
  previewUrl?: string
  title: string
  showDarkVariant?: boolean
}) {
  const { t } = usePortal()
  const [open, setOpen] = useState(false)
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const blobUrlRef = useRef<string | null>(null)

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current)
        blobUrlRef.current = null
      }
    }
  }, [])

  const isImage =
    file.type.startsWith("image/") ||
    /\.(png|jpe?g|webp|svg|gif)$/i.test(file.name)
  const canPreview = isImage && (Boolean(previewUrl) || file.size > 0)
  if (!canPreview) return null

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen && !previewUrl && file.size > 0 && !blobUrlRef.current) {
      const url = URL.createObjectURL(file)
      blobUrlRef.current = url
      setBlobUrl(url)
    } else if (!nextOpen && blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current)
      blobUrlRef.current = null
      setBlobUrl(null)
    }
  }

  const src = previewUrl || blobUrl

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={t("预览图片", "Preview image")}
        >
          <Eye aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-2.5">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-foreground">
              {title}
            </span>
            <span className="shrink-0 font-mono text-[0.6875rem] text-muted-foreground">
              {formatFileSizeLabel(file.size)}
            </span>
          </div>
          {src ? (
            showDarkVariant ? (
              <div className="grid grid-cols-2 gap-2">
                <div className="flex h-24 items-center justify-center rounded-lg border bg-card p-2.5">
                  <img
                    src={src}
                    alt={title}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex h-24 items-center justify-center rounded-lg border bg-foreground p-2.5">
                  <img
                    src={src}
                    alt={title}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              </div>
            ) : (
              <div className="flex max-h-64 items-center justify-center overflow-hidden rounded-lg border bg-muted/30 p-1.5">
                <img
                  src={src}
                  alt={title}
                  className="max-h-60 w-auto max-w-full rounded object-contain"
                />
              </div>
            )
          ) : (
            <Skeleton className="h-32 w-full rounded-lg" />
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function V6AuxiliaryFilesField({
  projectId,
  files: persistedFiles,
  onChange,
  onUploadActivity,
  accept = "image/*,video/mp4,.pdf",
  maxFiles = 8,
  invalid = false,
  dropzoneLabel,
  successMessage,
}: {
  projectId: string
  files: UploadedMediaRef[]
  onChange: (
    next: UploadedMediaRef[] | ((prev: UploadedMediaRef[]) => UploadedMediaRef[])
  ) => void
  onUploadActivity?: (change: number) => void
  accept?: string
  maxFiles?: number
  invalid?: boolean
  dropzoneLabel?: string
  successMessage?: string
}) {
  const { t } = usePortal()
  const { authUser } = useDemo()
  const [entries, setEntries] = useState<UploadSlotEntry[]>(() =>
    buildInitialPhotoEntries(persistedFiles)
  )
  const entriesRef = useRef<UploadSlotEntry[]>(entries)
  useEffect(() => {
    entriesRef.current = entries
  }, [entries])

  useEffect(() => {
    let cancelled = false
    async function syncFromPersisted() {
      const current = entriesRef.current
      const persistedKeys = new Set(persistedFiles.map(photoCacheKey))
      const missing = persistedFiles.filter(
        (p) =>
          !current.some(
            (e) => e.ref?.fileId === p.fileId && e.ref?.name === p.name
          )
      )
      const hydrated =
        missing.length > 0
          ? await Promise.all(
              missing.map((ref) =>
                hydrateMediaRefEntry(
                  ref,
                  ref.contentType || "application/octet-stream"
                )
              )
            )
          : []
      if (cancelled) return
      setEntries((prev) => {
        const kept = prev.filter(
          (e) => !e.ref || persistedKeys.has(photoCacheKey(e.ref))
        )
        const dedupedNew = hydrated.filter(
          (h) =>
            !kept.some(
              (e) =>
                e.ref?.fileId === h.ref?.fileId && e.ref?.name === h.ref?.name
            )
        )
        if (dedupedNew.length === 0 && kept.length === prev.length) {
          return prev
        }
        return [...kept, ...dedupedNew]
      })
    }
    void syncFromPersisted()
    return () => {
      cancelled = true
    }
  }, [persistedFiles])

  const fileList = useMemo(() => entries.map((e) => e.file), [entries])

  function handleValueChange(nextFiles: File[]) {
    const nextSet = new Set(nextFiles)
    const removed = entriesRef.current.filter((e) => !nextSet.has(e.file))
    if (removed.length > 0) {
      const removedKeys = new Set(
        removed
          .map((item) => (item.ref ? photoCacheKey(item.ref) : null))
          .filter((k): k is string => Boolean(k))
      )
      if (removedKeys.size > 0) {
        onChange((prev) =>
          prev.filter((ref) => !removedKeys.has(photoCacheKey(ref)))
        )
      }
    }
    setEntries((prev) => {
      const kept = prev.filter((e) => nextSet.has(e.file))
      const keptFiles = new Set(kept.map((e) => e.file))
      const added: UploadSlotEntry[] = nextFiles
        .filter((f) => !keptFiles.has(f))
        .map((file) => ({ file, uploading: true }))
      if (added.length === 0 && kept.length === prev.length) {
        return prev
      }
      return [...kept, ...added]
    })
  }

  async function handleUpload(
    acceptedFiles: File[],
    options: {
      onProgress: (file: File, progress: number) => void
      onSuccess: (file: File) => void
      onError: (file: File, error: Error) => void
    }
  ) {
    if (acceptedFiles.length === 0) return
    onUploadActivity?.(1)
    const uploadedRefs: UploadedMediaRef[] = []
    const refByFile = new Map<File, UploadedMediaRef>()
    const failedFiles = new Set<File>()

    try {
      try {
        const remote = await uploadProjectFiles(
          projectId,
          "auxiliary",
          acceptedFiles,
          {
            localOnly: authUser?.isDemo,
            onProgress: (percent) => {
              acceptedFiles.forEach((f) => options.onProgress(f, percent))
            },
          }
        )
        acceptedFiles.forEach((file, idx) => {
          const item = remote[idx]
          if (!item) return
          const ref: UploadedMediaRef = {
            fileId: item.fileId,
            name: item.name,
            contentType: item.type || file.type,
            size: item.size || file.size,
            uploadedAt: new Date().toISOString(),
          }
          uploadedRefs.push(ref)
          refByFile.set(file, ref)
        })
      } catch {
        for (const file of acceptedFiles) {
          try {
            const fallbackId = file.type.startsWith("image/")
              ? await readAsDataUrl(file)
              : `local-aux-${Date.now()}-${file.name}`
            const ref: UploadedMediaRef = {
              fileId: fallbackId,
              name: file.name,
              contentType: file.type,
              size: file.size,
              uploadedAt: new Date().toISOString(),
            }
            uploadedRefs.push(ref)
            refByFile.set(file, ref)
          } catch {
            failedFiles.add(file)
            options.onError(file, new Error("Upload failed"))
          }
        }
      }

      setEntries((prev) =>
        prev
          .filter((entry) => !failedFiles.has(entry.file))
          .map((entry) => {
            const ref = refByFile.get(entry.file)
            if (!ref) return entry
            const nextEntry: UploadSlotEntry = { ...entry, ref, uploading: false }
            hydratedPhotoEntryCache.set(photoCacheKey(ref), nextEntry)
            return nextEntry
          })
      )

      refByFile.forEach((_ref, file) => {
        options.onSuccess(file)
      })

      if (uploadedRefs.length > 0) {
        onChange((prev) => [...prev, ...uploadedRefs])
        toast.success(
          successMessage ?? t("辅助视觉素材已添加", "Auxiliary files added")
        )
      }
    } finally {
      onUploadActivity?.(-1)
    }
  }

  return (
    <FileUpload
      value={fileList}
      onValueChange={handleValueChange}
      onUpload={handleUpload}
      multiple
      maxFiles={maxFiles}
      maxSize={VOICE_MAX_BYTES}
      accept={accept}
      onFileReject={(file, message) => {
        toast.error(`${file.name}: ${message}`)
      }}
      className="gap-2"
    >
      <FileUploadDropzone
        {...(invalid ? { "aria-invalid": true, "data-invalid": "" } : {})}
        className="flex-row items-center justify-between gap-2 rounded-lg border border-dashed bg-muted/20 px-3 py-2 text-left data-invalid:border-destructive/50 data-invalid:bg-card data-invalid:ring-2 data-invalid:ring-destructive/10"
      >
        <span className="truncate text-xs text-muted-foreground">
          {dropzoneLabel ??
            t("拖入或选择产品图 / 场地资料", "Drop or browse visuals / PDF")}
        </span>
        <FileUploadTrigger asChild>
          <Button type="button" size="xs" variant="outline">
            <Upload data-icon="inline-start" aria-hidden="true" />
            {t("上传", "Upload")}
          </Button>
        </FileUploadTrigger>
      </FileUploadDropzone>

      {entries.length === 0 && persistedFiles.length > 0 ? (
        <Skeleton className="h-14 w-full rounded-lg" />
      ) : (
        <FileUploadList className="gap-1.5">
          {entries.map((entry, index) => (
            <FileUploadItem
              key={
                entry.ref
                  ? `${entry.ref.fileId.slice(0, 24)}-${entry.ref.name}-${index}`
                  : `${entry.file.name}-${entry.file.lastModified}-${index}`
              }
              value={entry.file}
              className="gap-2 bg-card p-1.5"
            >
              <FileUploadItemPreview
                className="size-10 rounded-md bg-muted/40"
                render={(file, fallback) => {
                  if (entry.previewUrl && file.type.startsWith("image/")) {
                    return (
                      <img
                        src={entry.previewUrl}
                        alt={file.name}
                        className="size-full object-cover"
                      />
                    )
                  }
                  return fallback()
                }}
              >
                {entry.uploading && <FileUploadItemProgress variant="fill" />}
              </FileUploadItemPreview>

              <FileUploadItemMetadata size="sm">
                <span className="truncate text-xs font-medium text-foreground">
                  {entry.file.name}
                </span>
                <span className="truncate text-[0.6875rem] text-muted-foreground">
                  {formatFileSizeLabel(
                    entry.file.size || entry.ref?.size || 0
                  ) || t("已上传", "Uploaded")}
                </span>
              </FileUploadItemMetadata>

              <div className="flex shrink-0 items-center gap-0.5">
                <FileImagePreviewPopover
                  file={entry.file}
                  previewUrl={entry.previewUrl}
                  title={entry.file.name}
                />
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
              </div>
            </FileUploadItem>
          ))}
        </FileUploadList>
      )}
    </FileUpload>
  )
}

function V6BrandLogoUpload({
  projectId,
  logoFileId,
  logoFileName,
  previewUrl,
  onUploaded,
  onRemove,
}: {
  projectId: string
  logoFileId: string | null | undefined
  logoFileName: string | null | undefined
  previewUrl: string | null
  onUploaded: (next: {
    fileId: string
    fileName: string
    localUrl: string
  }) => void
  onRemove: () => void
}) {
  const { t } = usePortal()
  const { authUser } = useDemo()
  const [entry, setEntry] = useState<UploadSlotEntry | null>(() => {
    if (!logoFileId || !logoFileName) return null
    const ref: UploadedMediaRef = {
      fileId: logoFileId,
      name: logoFileName,
      contentType: "image/png",
      size: 0,
      uploadedAt: "",
    }
    const cached = hydratedPhotoEntryCache.get(photoCacheKey(ref))
    if (cached) return cached
    return {
      file: new File([], logoFileName, { type: "image/png" }),
      ref,
      previewUrl: previewUrl ?? undefined,
    }
  })

  const syncedFiles = useMemo(() => {
    if (entry?.uploading) {
      return [entry.file]
    }
    if (!logoFileId || !logoFileName) return []
    if (entry && entry.ref?.fileId === logoFileId) {
      return [entry.file]
    }
    return [new File([], logoFileName, { type: "image/png" })]
  }, [entry, logoFileId, logoFileName])

  const activeFile = syncedFiles[0] ?? null
  const displayLogoName = entry?.uploading
    ? entry.file.name
    : (logoFileName ?? activeFile?.name ?? "")
  const resolvedPreview =
    previewUrl ||
    (entry && logoFileId && entry.ref?.fileId === logoFileId
      ? entry.previewUrl
      : undefined)

  function handleValueChange(nextFiles: File[]) {
    if (nextFiles.length === 0) {
      setEntry(null)
      onRemove()
      return
    }
    const newest = nextFiles[nextFiles.length - 1]
    if (entry?.file === newest) return
    setEntry({ file: newest, uploading: true })
  }

  async function handleUpload(
    acceptedFiles: File[],
    options: {
      onProgress: (file: File, progress: number) => void
      onSuccess: (file: File) => void
      onError: (file: File, error: Error) => void
    }
  ) {
    const file = acceptedFiles[acceptedFiles.length - 1]
    if (!file) return
    try {
      const localUrl = await readAsDataUrl(file)
      let fileId = localUrl
      try {
        const remote = await uploadProjectFiles(
          projectId,
          "branding",
          [file],
          {
            localOnly: authUser?.isDemo,
            onProgress: (percent) => options.onProgress(file, percent),
          }
        )
        fileId = remote[0].fileId
      } catch {
        fileId = localUrl
      }
      const ref: UploadedMediaRef = {
        fileId,
        name: file.name,
        contentType: file.type || "image/png",
        size: file.size,
        uploadedAt: new Date().toISOString(),
      }
      const nextEntry: UploadSlotEntry = {
        file,
        ref,
        previewUrl: localUrl,
        uploading: false,
      }
      hydratedPhotoEntryCache.set(photoCacheKey(ref), nextEntry)
      setEntry(nextEntry)
      options.onSuccess(file)
      onUploaded({ fileId, fileName: file.name, localUrl })
      toast.success(t("品牌 Logo 已上传", "Brand logo uploaded"))
    } catch {
      options.onError(file, new Error("Upload failed"))
      toast.error(t("Logo 上传失败，请重试", "Logo upload failed"))
    }
  }

  return (
    <FileUpload
      value={syncedFiles}
      onValueChange={handleValueChange}
      onUpload={handleUpload}
      accept="image/png,image/svg+xml,image/webp,image/jpeg"
      maxSize={10 * 1024 * 1024}
      onFileReject={(file, message) => {
        toast.error(`${file.name}: ${message}`)
      }}
      className="gap-2"
    >
      {activeFile && displayLogoName && (
        <FileUploadList>
          <FileUploadItem value={activeFile} className="gap-2.5 bg-card p-2">
            <FileUploadItemPreview
              className="size-11 rounded-md bg-muted/30 p-1"
              render={(file, fallback) => {
                if (resolvedPreview) {
                  return (
                    <img
                      src={resolvedPreview}
                      alt={file.name}
                      className="size-full object-contain"
                    />
                  )
                }
                if (file.size > 0 && file.type.startsWith("image/")) {
                  return fallback()
                }
                return (
                  <ImagePlus
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                )
              }}
            >
              {entry?.uploading && <FileUploadItemProgress variant="fill" />}
            </FileUploadItemPreview>

            <FileUploadItemMetadata size="sm">
              <span className="truncate text-xs font-medium text-foreground">
                {displayLogoName}
              </span>
              <span className="truncate text-[0.6875rem] text-muted-foreground">
                {formatFileSizeLabel(activeFile.size) ||
                  t("已上传 · 点击右侧预览", "Uploaded · preview")}
              </span>
            </FileUploadItemMetadata>

            <div className="flex shrink-0 items-center gap-0.5">
              <FileImagePreviewPopover
                file={activeFile}
                previewUrl={resolvedPreview}
                title={displayLogoName}
                showDarkVariant
              />
              <FileUploadItemDelete asChild>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t("移除 Logo", "Remove logo")}
                >
                  <X aria-hidden="true" />
                </Button>
              </FileUploadItemDelete>
            </div>
          </FileUploadItem>
        </FileUploadList>
      )}

      <FileUploadDropzone className="flex-row items-center justify-between gap-2 rounded-lg border border-dashed bg-muted/20 px-3 py-2">
        <span className="truncate text-xs text-muted-foreground">
          {t("PNG / SVG / WebP（透明底更佳）", "PNG / SVG / WebP")}
        </span>
        <FileUploadTrigger asChild>
          <Button type="button" size="xs" variant="outline">
            <Upload data-icon="inline-start" aria-hidden="true" />
            {logoFileName
              ? t("更换 Logo", "Replace")
              : t("上传 Logo", "Upload Logo")}
          </Button>
        </FileUploadTrigger>
      </FileUploadDropzone>
    </FileUpload>
  )
}

function V6ReferenceUploadField({
  projectId,
  label,
  description,
  files,
  dropzoneLabel,
  successMessage,
  error,
  onChange,
  onUploadActivity,
}: {
  projectId: string
  label: string
  description: string
  files: UploadedMediaRef[]
  dropzoneLabel: string
  successMessage: string
  error?: string
  onChange: (
    next: UploadedMediaRef[] | ((prev: UploadedMediaRef[]) => UploadedMediaRef[])
  ) => void
  onUploadActivity?: (change: number) => void
}) {
  const { t } = usePortal()
  const uploadedCount = files.length
  const hasError = Boolean(error && uploadedCount === 0)

  return (
    <Field className="gap-2 rounded-lg border border-dashed border-border bg-muted/20 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <FieldLabel className="text-xs font-medium text-foreground">
            {label} *
          </FieldLabel>
          <FieldDescription className="text-xs">{description}</FieldDescription>
        </div>
        <Badge
          variant={uploadedCount > 0 ? "default" : "outline"}
          className="gap-1 font-mono text-[0.6875rem]"
        >
          <AppMorphIcon
            icon={
              uploadedCount > 0
                ? v6PhotoSlotMorphIcons.active
                : v6PhotoSlotMorphIcons.idle
            }
            spring={statusMorphSpring}
            size={12}
            className="size-3"
          />
          {uploadedCount > 0
            ? t(`${uploadedCount}/4 张`, `${uploadedCount}/4`)
            : t("必填", "Required")}
        </Badge>
      </div>
      <V6AuxiliaryFilesField
        projectId={projectId}
        files={files}
        accept="image/*"
        maxFiles={4}
        invalid={hasError}
        dropzoneLabel={dropzoneLabel}
        successMessage={successMessage}
        onChange={onChange}
        onUploadActivity={onUploadActivity}
      />
      {hasError && (
        <FieldError className="text-xs text-destructive/85">{error}</FieldError>
      )}
    </Field>
  )
}

type WizardSavedPlannerProfile = {
  roleLabel?: string
  description?: string
  servicesText?: string
  audiencesText?: string
  goals?: string[]
  tone?: string
  market?: string
  brandNotes?: string
}

function splitPlannerTags(raw?: string): string[] {
  if (!raw) return []
  return raw
    .split(/[,，、\n;；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function readSavedPlannerProfile(accountKey: string): WizardSavedPlannerProfile {
  try {
    const safe = accountKey.replace(/[^a-zA-Z0-9_-]/g, "_") || "demo"
    const raw = localStorage.getItem(`nextgen_planner_profile_v1_${safe}`)
    if (!raw) return {}
    return (JSON.parse(raw) as WizardSavedPlannerProfile) || {}
  } catch {
    return {}
  }
}

function buildFallbackWizardScript(
  direction: string,
  title: string,
  language: "zh-CN" | "en" | "es",
  about?: ProjectAboutSnapshot
): string {
  const topic = direction.trim() || title.trim()
  const roleHint = (about?.industryOther || about?.industry || "").trim()
  if (language === "en") {
    return [
      `When people ask about ${topic || "getting started"}, most skip the step that changes the outcome.`,
      roleHint
        ? `In ${roleHint} work, clarity upfront saves time and prevents costly back-and-forth later.`
        : `Getting the core priorities right upfront saves time and avoids costly rework later.`,
      topic
        ? `Here is the key point to focus on: ${topic}.`
        : `Focus on one clear decision at a time before committing your resources.`,
      `If you want a practical checklist for your own situation, reach out and let's walk through it together.`,
    ].join(" ")
  }
  if (language === "es") {
    return [
      `Cuando se trata de ${topic || "tomar una mejor decisión"}, muchos pasan por alto el punto clave desde el inicio.`,
      `Tener claridad sobre tus prioridades ahorra tiempo y evita errores costosos después.`,
      `Empieza por definir el objetivo principal${topic ? `: ${topic}` : ""} y da el siguiente paso con un plan concreto.`,
      `Si quieres revisar cómo aplicarlo a tu caso, escríbenos y lo vemos juntos.`,
    ].join(" ")
  }
  return [
    `很多人聊到「${topic || "这个核心问题"}」时，最容易忽略的其实是第一步该怎么判断。`,
    roleHint
      ? `在实际服务客户的过程中，先把关键边界理清，往往能少走很多弯路。`
      : `真正拉开差距的，往往不是做得有多复杂，而是有没有把重点说透。`,
    topic
      ? `围绕你提到的方向，可以重点展开：${topic}，用 1 个具体场景帮观众建立直观信任。`
      : `建议先点明常见误区，再给出可直接落地的判断标准。`,
    `如果你也想把这部分内容落到实际场景里，欢迎留言或私信预约进一步沟通。`,
  ].join("\n\n")
}

// ============================================================================
// Step 5 — Your Video (Content, Language & Specs)
// ============================================================================
export function StepVideoContent({
  projectId,
  entitlementType,
  videoStyle,
  entitlementSummary,
  industry,
  about,
  title,
  contentSpec,
  onTitleChange,
  onChange,
  onUploadActivity,
  onEditStyle,
  error,
}: {
  projectId: string
  entitlementType: "presenter" | "cinematic" | "trial"
  videoStyle: "presenter" | "cinematic"
  entitlementSummary: EntitlementSummaryMap
  industry: string
  about?: ProjectAboutSnapshot
  title: string
  contentSpec: ProjectContentSpec
  onTitleChange: (nextTitle: string) => void
  onChange: (
    next:
      | ProjectContentSpec
      | ((previous: ProjectContentSpec) => ProjectContentSpec)
  ) => void
  onUploadActivity?: (change: number) => void
  onEditStyle: () => void
  error?: string
}) {
  const { t, zh } = usePortal()
  const { authUser, data, isLiveSupabase } = useDemo()
  const prefersReducedMotion = useReducedMotion()
  const flowAnimation = prefersReducedMotion ? null : "blurIn"
  const [dateOpen, setDateOpen] = useState(false)
  const [generatingScript, setGeneratingScript] = useState(false)
  const [streamRunId, setStreamRunId] = useState(0)
  const [customAiLang, setCustomAiLang] = useState<PlannerLang | null>(null)
  const [streamingPreview, setStreamingPreview] = useState<{
    title: string
    angle: string
    scriptPreview: string
  } | null>(null)
  const [aiFallbackNotice, setAiFallbackNotice] = useState<string | null>(null)

  const aiScriptLang: PlannerLang =
    contentSpec.spokenLanguage === "zh-CN" ||
    contentSpec.spokenLanguage === "en" ||
    contentSpec.spokenLanguage === "es"
      ? contentSpec.spokenLanguage
      : (customAiLang ?? (zh ? "zh-CN" : "en"))

  const parsedTargetDate = useMemo(() => {
    const raw = contentSpec.targetPublishDate
    if (!raw) return undefined
    const [y, m, d] = raw.split("-").map(Number)
    if (!y || !m || !d) return undefined
    return new Date(y, m - 1, d)
  }, [contentSpec.targetPublishDate])

  const matchingPool = entitlementSummary[entitlementType]

  const estimatedSeconds = useMemo(() => {
    const text = contentSpec.scriptText.trim()
    if (!text) return 0
    const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length
    const words = text
      .replace(/[\u4e00-\u9fff]/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length
    return Math.round(cjk / 3.8 + words / 2.4)
  }, [contentSpec.scriptText])

  const extraBlocks = computeExtraRuntimeBlocks(contentSpec.durationSeconds)
  const extraTimeFee = extraBlocks * 10

  const suggestedTopics = useMemo(() => {
    const matched = V6_ACADEMY_PRESETS.filter((tp) => tp.industryId === industry)
    return matched.length >= 2 ? matched : V6_ACADEMY_PRESETS.slice(0, 4)
  }, [industry])

  async function handleGenerateAiScript() {
    const direction = contentSpec.ideaBrief.trim()
    const cleanTitle = title.trim()
    if (!direction && !cleanTitle) {
      toast.error(
        t(
          "请先输入创作方向或核心要点，再点击生成。",
          "Please enter your topic direction or key points first."
        )
      )
      return
    }

    const nextRunId = streamRunId + 1
    setStreamRunId(nextRunId)
    setGeneratingScript(true)
    setStreamingPreview({ title: "", angle: "", scriptPreview: "" })
    setAiFallbackNotice(null)

    const accountKey = authUser?.id || data.account.email || "demo"
    const savedProfile = readSavedPlannerProfile(accountKey)
    const plannerLang = aiScriptLang

    const langHint =
      contentSpec.spokenLanguage === "other" &&
      contentSpec.spokenLanguageOther?.trim()
        ? `Target spoken language: ${contentSpec.spokenLanguageOther.trim()}`
        : contentSpec.spokenLanguage === "fr"
          ? "Target spoken language: Français"
          : ""

    const focusNote = [
      cleanTitle ? `Video title: ${cleanTitle}` : "",
      direction ? `Topic & key points: ${direction}` : "",
      langHint,
    ]
      .filter(Boolean)
      .join("\n")

    const roleFallback =
      about?.industryOther?.trim() || about?.industry?.trim() || ""

    try {
      const session = isLiveSupabase
        ? await getSupabaseClient()?.auth.getSession()
        : null
      const token = session?.data.session?.access_token
      const res = await fetch("/api/content-planner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "generate_plan",
          stream: true,
          count: 1,
          language: plannerLang,
          focusNote,
          profile: {
            roleLabel: savedProfile.roleLabel?.trim() || roleFallback,
            description:
              savedProfile.description?.trim() ||
              about?.businessSummary?.trim() ||
              "",
            services: splitPlannerTags(savedProfile.servicesText),
            audiences: splitPlannerTags(savedProfile.audiencesText),
            goals: savedProfile.goals?.length
              ? savedProfile.goals
              : ["trust", "educate"],
            tone: savedProfile.tone || "conversational",
            market: savedProfile.market || "",
            brandNotes: savedProfile.brandNotes || "",
          },
        }),
      })

      const contentType = res.headers.get("content-type") || ""
      if (res.ok && contentType.includes("text/event-stream")) {
        let streamProducedScript = false
        let streamError: string | null = null

        await consumeSseStream(res, (event, eventData) => {
          if (event === "preview") {
            setStreamingPreview({
              title: typeof eventData.title === "string" ? eventData.title : "",
              angle: typeof eventData.angle === "string" ? eventData.angle : "",
              scriptPreview:
                typeof eventData.scriptPreview === "string"
                  ? eventData.scriptPreview
                  : "",
            })
            return
          }

          if (
            event === "item" &&
            eventData.item &&
            typeof eventData.item === "object"
          ) {
            const raw = eventData.item as {
              title?: string
              scriptText?: string
            }
            const generatedScript = raw.scriptText?.trim()
            if (generatedScript) {
              streamProducedScript = true
              onChange((prev) => ({
                ...prev,
                scriptOption: "supplied",
                scriptText: generatedScript,
              }))
              if (!cleanTitle && raw.title?.trim()) {
                onTitleChange(raw.title.trim())
              }
            }
            return
          }

          if (event === "error") {
            streamError =
              typeof eventData.message === "string"
                ? eventData.message
                : "stream_error"
          }
        })

        if (streamProducedScript) {
          toast.success(
            t("AI 已生成口播稿。", "AI script generated.")
          )
          return
        }
        if (streamError) {
          throw new Error(streamError)
        }
      } else {
        const payload = (await res.json().catch(() => ({}))) as {
          items?: Array<{ title?: string; scriptText?: string }>
        }
        const generated = payload.items?.[0]
        const generatedScript = generated?.scriptText?.trim()
        if (res.ok && generatedScript) {
          onChange((prev) => ({
            ...prev,
            scriptOption: "supplied",
            scriptText: generatedScript,
          }))
          if (!cleanTitle && generated?.title?.trim()) {
            onTitleChange(generated.title.trim())
          }
          toast.success(
            t("AI 已生成口播稿。", "AI script generated.")
          )
          return
        }
      }
    } catch {
      // Fallback handled cleanly below
    } finally {
      setGeneratingScript(false)
      setStreamingPreview(null)
    }

    const fallbackScript = buildFallbackWizardScript(
      direction,
      cleanTitle,
      plannerLang,
      about
    )
    onChange((prev) => ({
      ...prev,
      scriptOption: "supplied",
      scriptText: fallbackScript,
    }))
    setAiFallbackNotice(
      t(
        "当前处于演示回退模式，已根据您的方向生成示例稿；配置 AI 密钥后将实时流式生成。",
        "Preview fallback active: generated a sample script. Connect an AI key for live streaming."
      )
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <Item variant="outline" size="sm" className="bg-card">
        <ItemContent>
          <ItemTitle>
            <Badge variant="secondary">
              {entitlementType === "trial"
                ? t("尝鲜体验 · 标准版", "Trial · AI Presenter")
                : videoStyle === "cinematic"
                  ? "AI Cinematic"
                  : "AI Presenter"}
            </Badge>
            <span className="text-xs font-normal text-muted-foreground">
              {t(
                `可用余额：${matchingPool.available} 条`,
                `Available balance: ${matchingPool.available}`
              )}
            </span>
          </ItemTitle>
        </ItemContent>
        <ItemActions>
          <Button type="button" size="xs" variant="ghost" onClick={onEditStyle}>
            <Edit3 data-icon="inline-start" aria-hidden="true" />
            {t("修改类型", "Edit")}
          </Button>
        </ItemActions>
      </Item>

      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("填写视频内容与规格", "Content & video specs")}
        </h1>
      </div>

      <Card size="sm">
        <CardContent>
          <Field data-invalid={Boolean(error && !title.trim()) || undefined}>
            <FieldLabel htmlFor="v6-project-title">
              {t("视频项目名称", "Video title")} *
            </FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <Film aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                id="v6-project-title"
                value={title}
                aria-invalid={Boolean(error && !title.trim())}
                onChange={(e) => onTitleChange(e.target.value)}
                placeholder={t(
                  "例如：2026 年底税务检查 3 个要点",
                  "e.g. 3 Year-End Tax Checks for Founders"
                )}
              />
              {title.length > 0 && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label={t("清空名称", "Clear title")}
                    onClick={() => onTitleChange("")}
                  >
                    <X aria-hidden="true" />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
          </Field>
        </CardContent>
      </Card>

      <LayoutGroup id="v6-content-mode-selection">
        <div
          role="radiogroup"
          aria-label={t("内容来源模式", "Content entry mode")}
          className="grid grid-cols-1 gap-3 md:grid-cols-3"
        >
          {(
            [
              {
                id: "own_script" as const,
                titleZh: "我已有现成台词",
                titleEn: "I have my own script",
                descZh: "粘贴准确台词，不擅自改写；可选免费润色。",
                descEn: "Paste your script. Optional free polish.",
              },
              {
                id: "help_write" as const,
                titleZh: "我有想法，帮我写稿",
                titleEn: "Help me write it",
                descZh: "输入主题或方向，AI 生成可编辑口播稿。",
                descEn: "Enter your direction for an editable AI script.",
              },
              {
                id: "find_topic" as const,
                titleZh: "从灵感库挑选选题",
                titleEn: "Help me find a topic",
                descZh: "挑选预设行业选题并自由微调大纲。",
                descEn: "Start from a preset topic and customize it.",
              },
            ] as const
          ).map((mode) => {
            const active = contentSpec.entryMode === mode.id
            const morphPair = v6ContentModeMorphIcons[mode.id]
            return (
              <button
                key={mode.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() =>
                  onChange({
                    ...contentSpec,
                    entryMode: mode.id,
                    scriptOption: "supplied",
                  })
                }
                className={cn(
                  "relative flex min-w-0 cursor-pointer flex-col rounded-xl border p-4 text-left transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  active
                    ? "z-10 border-transparent bg-card"
                    : "z-0 border-border bg-card hover:border-foreground/25 hover:bg-accent/25"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="v6-content-mode-active"
                    layoutDependency={contentSpec.entryMode}
                    aria-hidden="true"
                    transition={v6SpringTransition}
                    className="pointer-events-none absolute inset-0 z-0 rounded-xl border border-foreground/25 bg-accent/55 shadow-xs"
                  />
                )}
                <div className="relative z-10 flex flex-col gap-1.5">
                  <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <AppMorphIcon
                      icon={active ? morphPair.active : morphPair.idle}
                      spring={navMorphSpring}
                      size={16}
                      strokeWidth={active ? 2.1 : 1.85}
                      className="size-4 shrink-0"
                    />
                    {t(mode.titleZh, mode.titleEn)}
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    {t(mode.descZh, mode.descEn)}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </LayoutGroup>

      <Card>
        <SmoothHeight>
          <CardContent>
            <FieldGroup>
              {contentSpec.entryMode === "own_script" && (
                <>
                  <Field
                    data-invalid={
                      Boolean(error && !contentSpec.scriptText.trim()) ||
                      undefined
                    }
                  >
                    <FieldLabel htmlFor="v6-own-script">
                      {t("口播台词原文", "Your script")} *
                    </FieldLabel>
                    <InputGroup>
                      <InputGroupTextarea
                        id="v6-own-script"
                        rows={5}
                        aria-invalid={Boolean(
                          error && !contentSpec.scriptText.trim()
                        )}
                        value={contentSpec.scriptText}
                        onChange={(e) =>
                          onChange({
                            ...contentSpec,
                            scriptText: e.target.value,
                          })
                        }
                        placeholder={t(
                          "粘贴您的完整台词，系统不会删减您的内容来强行凑时长。",
                          "Paste your exact script. We never trim your words without approval."
                        )}
                      />
                      <InputGroupAddon
                        align="block-end"
                        className="justify-between border-t border-border/50 py-1.5"
                      >
                        <InputGroupText className="font-mono text-[0.6875rem]">
                          {t(
                            `${contentSpec.scriptText.length} 字`,
                            `${contentSpec.scriptText.length} chars`
                          )}
                          {estimatedSeconds > 0
                            ? t(
                                ` · 约 ${estimatedSeconds} 秒`,
                                ` · ~${estimatedSeconds}s`
                              )
                            : ""}
                        </InputGroupText>
                        {contentSpec.scriptText.length > 0 && (
                          <InputGroupButton
                            onClick={() =>
                              onChange({ ...contentSpec, scriptText: "" })
                            }
                          >
                            <X aria-hidden="true" />
                            {t("清空", "Clear")}
                          </InputGroupButton>
                        )}
                      </InputGroupAddon>
                    </InputGroup>
                  </Field>

                <Field orientation="horizontal">
                  <Switch
                    id="v6-opt-free"
                    checked={contentSpec.optimizeFree}
                    onCheckedChange={(v) =>
                      onChange({ ...contentSpec, optimizeFree: v })
                    }
                  />
                  <FieldContent>
                    <FieldLabel htmlFor="v6-opt-free">
                      {t("免费口播润色优化（$0）", "Free Script Optimization ($0)")}
                    </FieldLabel>
                    <FieldDescription className="text-xs">
                      {t(
                        "仅优化断句与口语流畅度，优化稿会发给您确认；关闭则按原稿一字不改。",
                        "Light flow polish sent for approval. Turn off to lock exact wording."
                      )}
                    </FieldDescription>
                  </FieldContent>
                </Field>
              </>
            )}

            {contentSpec.entryMode === "help_write" && (
              <>
                <Field>
                  <FieldLabel htmlFor="v6-idea-brief">
                    {t("创作方向与核心要点", "Topic direction & key points")}
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupTextarea
                      id="v6-idea-brief"
                      rows={3}
                      value={contentSpec.ideaBrief}
                      onChange={(e) =>
                        onChange({ ...contentSpec, ideaBrief: e.target.value })
                      }
                      placeholder={t(
                        "输入想讲的主题、核心观点或受众痛点，选择语种后点击生成…",
                        "Enter your topic, talking points, or audience angle…"
                      )}
                    />
                    <InputGroupAddon
                      align="block-end"
                      className="justify-between border-t border-border/50 py-1.5"
                    >
                      <InputGroupText className="font-mono text-[0.6875rem]">
                        {t(
                          `${contentSpec.ideaBrief.length} 字`,
                          `${contentSpec.ideaBrief.length} chars`
                        )}
                      </InputGroupText>
                      {contentSpec.ideaBrief.length > 0 && (
                        <InputGroupButton
                          type="button"
                          disabled={generatingScript}
                          onClick={() =>
                            onChange({ ...contentSpec, ideaBrief: "" })
                          }
                        >
                          <X aria-hidden="true" />
                          {t("清空", "Clear")}
                        </InputGroupButton>
                      )}
                    </InputGroupAddon>
                  </InputGroup>
                </Field>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <PlannerLangToggle
                    value={aiScriptLang}
                    onChange={(nextLang) => {
                      setCustomAiLang(nextLang)
                      onChange((prev) => ({
                        ...prev,
                        spokenLanguage: nextLang,
                      }))
                    }}
                    label={t("口播语言", "Language")}
                  />

                  <Button
                    type="button"
                    size="sm"
                    disabled={generatingScript}
                    onClick={() => void handleGenerateAiScript()}
                  >
                    {generatingScript ? (
                      <Spinner data-icon="inline-start" />
                    ) : contentSpec.scriptText.trim() ? (
                      <RefreshCw data-icon="inline-start" aria-hidden="true" />
                    ) : (
                      <Compass data-icon="inline-start" aria-hidden="true" />
                    )}
                    {generatingScript
                      ? t("生成中…", "Generating…")
                      : contentSpec.scriptText.trim()
                        ? t("重新生成", "Regenerate")
                        : t("AI 生成口播稿", "Generate script")}
                  </Button>
                </div>

                {aiFallbackNotice && (
                  <Alert>
                    <AlertDescription className="text-xs">
                      {aiFallbackNotice}
                    </AlertDescription>
                  </Alert>
                )}

                <p className="text-xs leading-relaxed text-muted-foreground">
                  {zh ? (
                    <>
                      AI 草稿需您核实定稿，勿输入保密信息（
                      <LegalDocLink to="/privacy">《隐私政策》</LegalDocLink> ·{" "}
                      <LegalDocLink to="/terms">《客户协议》</LegalDocLink>）。
                    </>
                  ) : (
                    <>
                      Verify AI drafts before approval; avoid confidential data ({" "}
                      <LegalDocLink to="/privacy">Privacy Policy</LegalDocLink> ·{" "}
                      <LegalDocLink to="/terms">Agreement</LegalDocLink>).
                    </>
                  )}
                </p>

                <Field
                  data-invalid={
                    Boolean(error && !contentSpec.scriptText.trim()) ||
                    undefined
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="v6-help-script">
                      {t("AI 生成口播稿", "Generated script")} *
                    </FieldLabel>
                    {generatingScript && (
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Spinner className="size-3" />
                        {t("正在实时撰写...", "Writing live...")}
                      </span>
                    )}
                  </div>
                  {generatingScript ? (
                    <div className="flex flex-col gap-1.5">
                      <StreamingScriptViewport
                        streamKey={streamRunId}
                        content={streamingPreview?.scriptPreview || ""}
                        placeholder={t(
                          "正在组织口播内容...",
                          "Composing spoken script..."
                        )}
                        animation={flowAnimation}
                        fadeTop
                        className="min-h-[168px] max-h-[360px] rounded-lg border border-primary/35 bg-muted/25 px-3 py-2.5 text-sm leading-relaxed text-foreground"
                      />
                      <span className="font-mono text-[0.6875rem] text-muted-foreground tabular-nums">
                        {aiScriptLang === "zh-CN"
                          ? `已撰写 ${(streamingPreview?.scriptPreview || "").replace(/\s+/g, "").length} 字`
                          : `${(streamingPreview?.scriptPreview || "").split(/\s+/).filter(Boolean).length} words drafted`}
                      </span>
                    </div>
                  ) : (
                    <InputGroup>
                      <InputGroupTextarea
                        id="v6-help-script"
                        rows={6}
                        aria-invalid={Boolean(
                          error && !contentSpec.scriptText.trim()
                        )}
                        value={contentSpec.scriptText}
                        onChange={(e) =>
                          onChange({
                            ...contentSpec,
                            scriptOption: "supplied",
                            scriptText: e.target.value,
                          })
                        }
                        placeholder={t(
                          "生成后的口播稿将显示在这里…",
                          "Your generated script will appear here…"
                        )}
                      />
                      <InputGroupAddon
                        align="block-end"
                        className="justify-between border-t border-border/50 py-1.5"
                      >
                        <InputGroupText className="font-mono text-[0.6875rem]">
                          {t(
                            `${contentSpec.scriptText.length} 字`,
                            `${contentSpec.scriptText.length} chars`
                          )}
                          {estimatedSeconds > 0
                            ? t(
                                ` · 约 ${estimatedSeconds} 秒`,
                                ` · ~${estimatedSeconds}s`
                              )
                            : ""}
                        </InputGroupText>
                        {contentSpec.scriptText.length > 0 && (
                          <InputGroupButton
                            type="button"
                            onClick={() =>
                              onChange({ ...contentSpec, scriptText: "" })
                            }
                          >
                            <X aria-hidden="true" />
                            {t("清空", "Clear")}
                          </InputGroupButton>
                        )}
                      </InputGroupAddon>
                    </InputGroup>
                  )}
                </Field>
              </>
            )}

            {contentSpec.entryMode === "find_topic" && (
              <>
                <ItemGroup>
                  {suggestedTopics.map((tp) => {
                    const chosen = contentSpec.topicId === tp.id
                    return (
                      <Item
                        key={tp.id}
                        variant={chosen ? "muted" : "outline"}
                        size="sm"
                        className="cursor-pointer"
                        onClick={() => {
                          onTitleChange(zh ? tp.titleZh : tp.titleEn)
                          onChange({
                            ...contentSpec,
                            topicId: tp.id,
                            topicTitle: zh ? tp.titleZh : tp.titleEn,
                            ideaBrief: zh ? tp.outlineZh : tp.outlineEn,
                          })
                        }}
                      >
                        <ItemContent>
                          <ItemTitle>{zh ? tp.titleZh : tp.titleEn}</ItemTitle>
                          <ItemDescription className="text-xs">
                            {zh ? tp.summaryZh : tp.summaryEn}
                          </ItemDescription>
                        </ItemContent>
                        <ItemActions>
                          <Badge variant={chosen ? "default" : "outline"}>
                            {chosen ? t("已选用", "Selected") : t("选用", "Use")}
                          </Badge>
                        </ItemActions>
                      </Item>
                    )
                  })}
                </ItemGroup>

                <Field
                  data-invalid={
                    Boolean(error && !contentSpec.ideaBrief.trim()) || undefined
                  }
                >
                  <FieldLabel htmlFor="v6-topic-notes">
                    {t("选题大纲（可自由修改）", "Topic outline (editable)")}
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupTextarea
                      id="v6-topic-notes"
                      rows={3}
                      aria-invalid={Boolean(
                        error && !contentSpec.ideaBrief.trim()
                      )}
                      value={contentSpec.ideaBrief}
                      onChange={(e) =>
                        onChange({ ...contentSpec, ideaBrief: e.target.value })
                      }
                    />
                    <InputGroupAddon
                      align="block-end"
                      className="justify-between border-t border-border/50 py-1.5"
                    >
                      <InputGroupText className="font-mono text-[0.6875rem]">
                        {t(
                          `${contentSpec.ideaBrief.length} 字`,
                          `${contentSpec.ideaBrief.length} chars`
                        )}
                      </InputGroupText>
                      {contentSpec.ideaBrief.length > 0 && (
                        <InputGroupButton
                          onClick={() =>
                            onChange({ ...contentSpec, ideaBrief: "" })
                          }
                        >
                          <X aria-hidden="true" />
                          {t("清空", "Clear")}
                        </InputGroupButton>
                      )}
                    </InputGroupAddon>
                  </InputGroup>
                </Field>
              </>
            )}
            </FieldGroup>
          </CardContent>
        </SmoothHeight>
      </Card>

      {/* Video Specs */}
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-sm">
            {t("语言与视频规格", "Language & Video Specs")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                data-invalid={
                  Boolean(
                    error &&
                      contentSpec.spokenLanguage === "other" &&
                      !(contentSpec.spokenLanguageOther || "").trim()
                  ) || undefined
                }
              >
                <FieldLabel htmlFor="v6-spoken-lang">
                  {t("口播语言", "Spoken language")}
                </FieldLabel>
                <Select
                  value={contentSpec.spokenLanguage}
                  onValueChange={(v) =>
                    onChange({ ...contentSpec, spokenLanguage: v })
                  }
                >
                  <SelectTrigger id="v6-spoken-lang" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="en">English</SelectItem>
                      <SelectItem value="zh-CN">中文（普通话）</SelectItem>
                      <SelectItem value="es">Español</SelectItem>
                      <SelectItem value="fr">Français</SelectItem>
                      <SelectItem value="other">
                        {t("其他语言", "Other language")}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <AnimatePresence initial={false}>
                  {contentSpec.spokenLanguage === "other" && (
                    <motion.div
                      key="spoken-lang-other"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={v6SpringTransition}
                      className="overflow-hidden"
                    >
                      <div className="pt-2">
                        <InputGroup>
                          <InputGroupAddon>
                            <Globe aria-hidden="true" />
                          </InputGroupAddon>
                          <InputGroupInput
                            id="v6-spoken-lang-other"
                            value={contentSpec.spokenLanguageOther || ""}
                            onChange={(e) =>
                              onChange({
                                ...contentSpec,
                                spokenLanguageOther: e.target.value,
                              })
                            }
                            aria-invalid={
                              Boolean(
                                error &&
                                  !(contentSpec.spokenLanguageOther || "").trim()
                              ) || undefined
                            }
                            placeholder={t(
                              "请填写具体语言或方言，如：粤语、日语、韩语…",
                              "Specify language or dialect, e.g. Cantonese, Japanese…"
                            )}
                          />
                        </InputGroup>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </Field>

              <Field>
                <FieldLabel htmlFor="v6-duration">
                  {t("目标视频时长", "Video length")}
                </FieldLabel>
                <Select
                  value={String(contentSpec.durationSeconds)}
                  onValueChange={(v) => {
                    const dur = Number(v)
                    onChange({
                      ...contentSpec,
                      durationSeconds: dur,
                      extraRuntimeBlocks: computeExtraRuntimeBlocks(dur),
                    })
                  }}
                >
                  <SelectTrigger id="v6-duration" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="60">
                        {t("60 秒以内（已含 · $0）", "Up to 60s (Included · $0)")}
                      </SelectItem>
                      <SelectItem value="90">
                        {t("61–90 秒（+30 秒 · +$10）", "61–90s (+$10)")}
                      </SelectItem>
                      <SelectItem value="120">
                        {t("91–120 秒（+60 秒 · +$20）", "91–120s (+$20)")}
                      </SelectItem>
                      <SelectItem value="150">
                        {t("121–150 秒（+90 秒 · +$30）", "121–150s (+$30)")}
                      </SelectItem>
                      <SelectItem value="180">
                        {t("151–180 秒（+120 秒 · +$40）", "151–180s (+$40)")}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {extraTimeFee > 0 && (
                  <FieldDescription className="text-xs">
                    {t(
                      `超时加项：${extraBlocks} × 30s（+$${extraTimeFee}）`,
                      `Extended runtime add-on: ${extraBlocks} × 30s (+$${extraTimeFee})`
                    )}
                  </FieldDescription>
                )}
              </Field>
            </div>

            <Field>
              <FieldLabel>{t("画幅比例", "Video format")}</FieldLabel>
              <ToggleGroup
                type="single"
                variant="outline"
                value={contentSpec.aspectRatio}
                onValueChange={(v) => {
                  if (v === "9:16" || v === "16:9" || v === "1:1") {
                    onChange({ ...contentSpec, aspectRatio: v })
                  }
                }}
                className="w-full"
              >
                <ToggleGroupItem value="9:16" className="flex-1">
                  {t("9:16 竖屏（默认）", "9:16 Vertical")}
                </ToggleGroupItem>
                <ToggleGroupItem value="16:9" className="flex-1">
                  {t("16:9 横屏", "16:9 Landscape")}
                </ToggleGroupItem>
                <ToggleGroupItem value="1:1" className="flex-1">
                  {t("1:1 方形", "1:1 Square")}
                </ToggleGroupItem>
              </ToggleGroup>
            </Field>

            <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="v6-target-date">
                  {t("目标发布日期（选填）", "Target publish date (Optional)")}
                </FieldLabel>
                <Popover open={dateOpen} onOpenChange={setDateOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      id="v6-target-date"
                      type="button"
                      variant="outline"
                      className={cn(
                        "w-full justify-between font-normal",
                        !contentSpec.targetPublishDate && "text-muted-foreground"
                      )}
                    >
                      <span className="inline-flex items-center gap-2 font-mono text-xs">
                        <CalendarIcon className="size-3.5" aria-hidden="true" />
                        {contentSpec.targetPublishDate ||
                          t("选择期望日期…", "Pick a date…")}
                      </span>
                      {contentSpec.targetPublishDate ? (
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label={t("清除日期", "Clear date")}
                          onClick={(e) => {
                            e.stopPropagation()
                            onChange({ ...contentSpec, targetPublishDate: "" })
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault()
                              e.stopPropagation()
                              onChange({ ...contentSpec, targetPublishDate: "" })
                            }
                          }}
                          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </span>
                      ) : null}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      disabled={{ before: startOfToday() }}
                      selected={parsedTargetDate}
                      onSelect={(date) => {
                        if (!date) {
                          onChange({ ...contentSpec, targetPublishDate: "" })
                          setDateOpen(false)
                          return
                        }
                        const yyyy = date.getFullYear()
                        const mm = String(date.getMonth() + 1).padStart(2, "0")
                        const dd = String(date.getDate()).padStart(2, "0")
                        onChange({
                          ...contentSpec,
                          targetPublishDate: `${yyyy}-${mm}-${dd}`,
                        })
                        setDateOpen(false)
                      }}
                    />
                  </PopoverContent>
                </Popover>
                <FieldDescription className="text-xs">
                  {t(
                    "仅作参考，实际交期以团队审核确认为准。",
                    "Reference only; confirmed by studio after review."
                  )}
                </FieldDescription>
              </Field>

              <Field>
                <FieldLabel>
                  {t("辅助视觉素材（选填）", "Auxiliary files (Optional)")}
                </FieldLabel>
                <V6AuxiliaryFilesField
                  projectId={projectId}
                  files={contentSpec.auxiliaryFiles}
                  onUploadActivity={onUploadActivity}
                  onChange={(nextOrUpdater) =>
                    onChange((prevSpec) => ({
                      ...prevSpec,
                      auxiliaryFiles:
                        typeof nextOrUpdater === "function"
                          ? nextOrUpdater(prevSpec.auxiliaryFiles)
                          : nextOrUpdater,
                    }))
                  }
                />
              </Field>
            </div>
          </FieldGroup>
        </CardContent>
      </Card>
    </div>
  )
}

// ============================================================================
// Step 6 — Branding & Ending Card
// ============================================================================
export function StepBranding({
  projectId,
  branding,
  onChange,
}: {
  projectId: string
  branding: ProjectBrandingSpec
  onChange: (next: ProjectBrandingSpec) => void
}) {
  const { t } = usePortal()
  const [resolvedLogo, setResolvedLogo] = useState<{
    fileId: string
    url: string
  } | null>(null)

  useEffect(() => {
    const fileId = branding.logoFileId
    if (!fileId || isDirectMediaUrl(fileId)) return
    let cancelled = false
    let revoke: (() => void) | undefined
    void resolveFileSource(fileId).then((resolved) => {
      if (cancelled) {
        resolved?.revoke?.()
        return
      }
      if (resolved?.url) {
        revoke = resolved.revoke
        setResolvedLogo({ fileId, url: resolved.url })
      }
    })
    return () => {
      cancelled = true
      revoke?.()
    }
  }, [branding.logoFileId])

  const logoPreviewUrl = !branding.logoFileId
    ? null
    : isDirectMediaUrl(branding.logoFileId)
      ? branding.logoFileId
      : resolvedLogo?.fileId === branding.logoFileId
        ? resolvedLogo.url
        : null

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("品牌与片尾名片", "Branding & ending card")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t(
            "仅展示此处填写的公开信息，不暴露账号邮箱。",
            "Only public details entered here are shown."
          )}
        </p>
      </div>

      <Card>
        <CardContent>
          <FieldGroup>
            <div className="flex items-start justify-between gap-3">
              <Field orientation="horizontal">
                <Switch
                  id="v6-ending-switch"
                  checked={branding.includeEndingCard}
                  onCheckedChange={(v) =>
                    onChange({ ...branding, includeEndingCard: v })
                  }
                />
                <FieldContent>
                  <FieldLabel htmlFor="v6-ending-switch">
                    {t("添加片尾名片", "Add ending card")}
                  </FieldLabel>
                </FieldContent>
              </Field>
              {branding.includeEndingCard &&
                Boolean(
                  branding.displayName.trim() ||
                    branding.titleOrRole.trim() ||
                    branding.company.trim() ||
                    branding.phone.trim() ||
                    branding.publicEmail.trim() ||
                    branding.website.trim() ||
                    branding.logoFileId
                ) && (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    className="shrink-0"
                    onClick={() =>
                      onChange({
                        ...branding,
                        displayName: "",
                        titleOrRole: "",
                        company: "",
                        phone: "",
                        publicEmail: "",
                        website: "",
                        includeLogo: false,
                        logoFileId: null,
                        logoFileName: null,
                      })
                    }
                  >
                    <RotateCcw data-icon="inline-start" aria-hidden="true" />
                    {t("清空名片", "Clear card")}
                  </Button>
                )}
            </div>

            <Collapsible open={branding.includeEndingCard}>
              <CollapsibleContent className="-mx-1">
                <div className="grid grid-cols-1 gap-5 px-1 pt-2 pb-1.5 lg:grid-cols-5">
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:col-span-3">
                    <Field>
                      <FieldLabel htmlFor="v6-brand-name">
                        {t("展示姓名", "Display name")}
                      </FieldLabel>
                      <InputGroup>
                        <InputGroupAddon>
                          <User aria-hidden="true" />
                        </InputGroupAddon>
                        <InputGroupInput
                          id="v6-brand-name"
                          value={branding.displayName}
                          onChange={(e) =>
                            onChange({
                              ...branding,
                              displayName: e.target.value,
                            })
                          }
                          placeholder="Alex Rivera"
                        />
                      </InputGroup>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="v6-brand-role">
                        {t("头衔 / 职业", "Title or role")}
                      </FieldLabel>
                      <InputGroup>
                        <InputGroupAddon>
                          <Briefcase aria-hidden="true" />
                        </InputGroupAddon>
                        <InputGroupInput
                          id="v6-brand-role"
                          value={branding.titleOrRole}
                          onChange={(e) =>
                            onChange({
                              ...branding,
                              titleOrRole: e.target.value,
                            })
                          }
                          placeholder={t("管理合伙人", "Managing Partner")}
                        />
                      </InputGroup>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="v6-brand-company">
                        {t("公司 / 品牌", "Company")}
                      </FieldLabel>
                      <InputGroup>
                        <InputGroupAddon>
                          <Building2 aria-hidden="true" />
                        </InputGroupAddon>
                        <InputGroupInput
                          id="v6-brand-company"
                          value={branding.company}
                          onChange={(e) =>
                            onChange({ ...branding, company: e.target.value })
                          }
                          placeholder="Northstar Advisory"
                        />
                      </InputGroup>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="v6-brand-phone">
                        {t("公开联系电话", "Public phone")}
                      </FieldLabel>
                      <InputGroup>
                        <InputGroupAddon>
                          <Phone aria-hidden="true" />
                        </InputGroupAddon>
                        <InputGroupInput
                          id="v6-brand-phone"
                          value={branding.phone}
                          onChange={(e) =>
                            onChange({ ...branding, phone: e.target.value })
                          }
                          placeholder="(415) 555-0194"
                        />
                      </InputGroup>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="v6-brand-email">
                        {t("公开联系邮箱", "Public email")}
                      </FieldLabel>
                      <InputGroup>
                        <InputGroupAddon>
                          <Mail aria-hidden="true" />
                        </InputGroupAddon>
                        <InputGroupInput
                          id="v6-brand-email"
                          value={branding.publicEmail}
                          onChange={(e) =>
                            onChange({
                              ...branding,
                              publicEmail: e.target.value,
                            })
                          }
                          placeholder="hello@company.com"
                        />
                      </InputGroup>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="v6-brand-web">
                        {t("官网 / 链接", "Website")}
                      </FieldLabel>
                      <InputGroup>
                        <InputGroupAddon>
                          <Globe aria-hidden="true" />
                        </InputGroupAddon>
                        <InputGroupInput
                          id="v6-brand-web"
                          value={branding.website}
                          onChange={(e) =>
                            onChange({ ...branding, website: e.target.value })
                          }
                          placeholder="yourcompany.com"
                        />
                      </InputGroup>
                    </Field>
                  </div>

                  <div className="flex flex-col gap-2 lg:col-span-2">
                    <span className="text-xs text-muted-foreground">
                      {t("信息示意（不代表最终固定排版）", "Preview (illustrative)")}
                    </span>
                    <div className="flex aspect-video flex-col items-center justify-center rounded-xl bg-foreground px-5 py-6 text-center text-background">
                      {branding.includeLogo && branding.logoFileName && (
                        logoPreviewUrl ? (
                          <img
                            src={logoPreviewUrl}
                            alt={branding.logoFileName}
                            className="mb-2.5 max-h-9 max-w-28 object-contain"
                          />
                        ) : (
                          <Badge
                            variant="secondary"
                            className="mb-2 bg-white/15 text-[0.625rem] text-white"
                          >
                            LOGO · {branding.logoFileName}
                          </Badge>
                        )
                      )}
                      <p className="text-lg font-semibold">
                        {branding.displayName || t("展示姓名", "Display Name")}
                      </p>
                      {(branding.titleOrRole || branding.company) && (
                        <p className="mt-0.5 text-xs text-white/75">
                          {[branding.titleOrRole, branding.company]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                      {(branding.phone ||
                        branding.publicEmail ||
                        branding.website) && (
                        <div className="mt-2.5 flex flex-wrap justify-center gap-x-2.5 gap-y-0.5 text-[0.6875rem] text-white/65">
                          {branding.phone && <span>{branding.phone}</span>}
                          {branding.publicEmail && (
                            <span>{branding.publicEmail}</span>
                          )}
                          {branding.website && <span>{branding.website}</span>}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>

            <Separator />

            <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
              <div className="flex flex-col rounded-lg border p-3.5">
                <Field orientation="horizontal">
                  <Switch
                    id="v6-logo-switch"
                    checked={branding.includeLogo}
                    onCheckedChange={(v) =>
                      onChange({ ...branding, includeLogo: v })
                    }
                  />
                  <FieldLabel htmlFor="v6-logo-switch">
                    {t("在画面中加入品牌 Logo", "Include brand logo")}
                  </FieldLabel>
                </Field>
                <Collapsible open={branding.includeLogo}>
                  <CollapsibleContent className="-mx-1">
                    <div className="px-1 pt-3 pb-1">
                      <V6BrandLogoUpload
                        projectId={projectId}
                        logoFileId={branding.logoFileId}
                        logoFileName={branding.logoFileName}
                        previewUrl={logoPreviewUrl}
                        onUploaded={({ fileId, fileName, localUrl }) => {
                          setResolvedLogo({ fileId, url: localUrl })
                          onChange({
                            ...branding,
                            includeLogo: true,
                            logoFileId: fileId,
                            logoFileName: fileName,
                          })
                        }}
                        onRemove={() => {
                          setResolvedLogo(null)
                          onChange({
                            ...branding,
                            logoFileId: null,
                            logoFileName: null,
                          })
                        }}
                      />
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </div>

              <div className="flex flex-col gap-3 rounded-lg border p-3.5">
                <Field orientation="horizontal">
                  <Switch
                    id="v6-sub-switch"
                    checked={branding.includeSubtitles}
                    onCheckedChange={(v) =>
                      onChange({ ...branding, includeSubtitles: v })
                    }
                  />
                  <FieldLabel htmlFor="v6-sub-switch">
                    {t("包含屏幕字幕（默认开启）", "Include subtitles (Default ON)")}
                  </FieldLabel>
                </Field>
                <Separator />
                <Field orientation="horizontal">
                  <Checkbox
                    id="v6-save-brand"
                    checked={branding.saveAsBrandProfile}
                    onCheckedChange={(v) =>
                      onChange({ ...branding, saveAsBrandProfile: Boolean(v) })
                    }
                  />
                  <FieldLabel htmlFor="v6-save-brand" className="text-xs font-normal">
                    {t(
                      "保存为默认 Brand Profile 供后续复用",
                      "Save as Brand Profile for future videos"
                    )}
                  </FieldLabel>
                </Field>
              </div>
            </div>

            <Field>
              <FieldLabel htmlFor="v6-team-note">
                {t("给制作团队的留言（选填）", "Note to our production team (Optional)")}
              </FieldLabel>
              <InputGroup>
                <InputGroupTextarea
                  id="v6-team-note"
                  rows={2}
                  value={branding.teamNote}
                  onChange={(e) =>
                    onChange({ ...branding, teamNote: e.target.value })
                  }
                  placeholder={t(
                    "品牌色调、背景音乐氛围或其它交代…",
                    "Brand palette, music vibe, or final instructions…"
                  )}
                />
                {branding.teamNote.length > 0 && (
                  <InputGroupAddon
                    align="block-end"
                    className="justify-between border-t border-border/50 py-1"
                  >
                    <InputGroupText className="font-mono text-[0.6875rem]">
                      {branding.teamNote.length} {t("字", "chars")}
                    </InputGroupText>
                    <InputGroupButton
                      onClick={() => onChange({ ...branding, teamNote: "" })}
                    >
                      <X aria-hidden="true" />
                      {t("清空", "Clear")}
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>
    </div>
  )
}

// ============================================================================
// Final Review — Summary, Entitlement Impact, Photo Reminder & Consents
// ============================================================================
export function StepFinalReview({
  project,
  usesExistingAvatar,
  hasExistingActiveAvatar = false,
  entitlementSummary,
  consents,
  onConsentsChange,
  onJumpToStep,
  needsRegulatedAck: _needsRegulatedAck = true,
  error,
  briefError,
}: {
  project: VideoProject
  usesExistingAvatar: boolean
  hasExistingActiveAvatar?: boolean
  entitlementSummary: EntitlementSummaryMap
  consents: WizardConsentState
  onConsentsChange: (next: WizardConsentState) => void
  onJumpToStep: (stepKey: string) => void
  needsRegulatedAck?: boolean
  error?: string
  briefError?: string
}) {
  const { t, zh } = usePortal()

  const extraBlocks = computeExtraRuntimeBlocks(
    project.contentSpec.durationSeconds
  )
  const extraTimeFee = extraBlocks * 10
  const scriptFee = (() => {
    if (
      project.contentSpec.entryMode === "own_script" ||
      project.contentSpec.entryMode === "help_write" ||
      project.contentSpec.scriptOption === "supplied"
    ) {
      return 0
    }
    if (project.contentSpec.scriptOption === "professional") {
      return entitlementSummary.script_professional.available > 0 ? 0 : 25
    }
    if (project.contentSpec.scriptOption === "creative") {
      return entitlementSummary.script_creative.available > 0 ? 0 : 50
    }
    return 0
  })()
  const dueToday = extraTimeFee + scriptFee

  const presenterAfter =
    entitlementSummary.presenter.available -
    (project.entitlementType === "presenter" ? 1 : 0)
  const cinematicAfter =
    entitlementSummary.cinematic.available -
    (project.entitlementType === "cinematic" ? 1 : 0)
  const trialAfter =
    entitlementSummary.trial.available -
    (project.entitlementType === "trial" ? 1 : 0)

  const photoCounts = {
    front: project.rawMaterials.photos.filter((p) => p.category === "front")
      .length,
    side: project.rawMaterials.photos.filter((p) => p.category === "side").length,
    half: project.rawMaterials.photos.filter((p) => p.category === "half").length,
  }

  const missingBriefRefs = usesExistingAvatar
    ? { wardrobe: false, environment: false }
    : getMissingCreativeBriefReferences(project.contentSpec.creativeBrief)
  const hasMissingBriefRefs =
    missingBriefRefs.wardrobe || missingBriefRefs.environment

  void REGULATED_PROFESSIONS_ACK_TEXT
  void SCHEDULE_1_PART_E_SHOWCASE_TEXT

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("确认提交制作", "Review & submit")}
        </h1>
      </div>

      {/* Editable Summary via shadcn ItemGroup */}
      <ItemGroup>
        <Item variant="outline" className="bg-card">
          <ItemContent>
            <ItemTitle>{t("1. 基础资料", "1. About You")}</ItemTitle>
            <ItemDescription>
              {project.aboutSnapshot.fullName}
              {project.aboutSnapshot.company
                ? ` · ${project.aboutSnapshot.company}`
                : ""}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => onJumpToStep("about")}
            >
              {t("修改", "Edit")}
            </Button>
          </ItemActions>
        </Item>

        <Item variant="outline" className="bg-card">
          <ItemContent>
            <ItemTitle>{t("2. 人物与声音素材", "2. Appearance & Voice")}</ItemTitle>
            <ItemDescription>
              {usesExistingAvatar
                ? t(
                    "直接复用已确认的定妆照与声音资产",
                    "Reusing your confirmed look photo & voice"
                  )
                : t(
                    `正脸 ${photoCounts.front} 张 · 侧脸 ${photoCounts.side} 张 · 半身 ${photoCounts.half} 张 · 声音：${project.rawMaterials.voice?.name || "—"}`,
                    `Front (${photoCounts.front}) · Side (${photoCounts.side}) · Half-body (${photoCounts.half}) · Voice: ${project.rawMaterials.voice?.name || "—"}`
                  )}
            </ItemDescription>
            {!usesExistingAvatar && project.contentSpec.creativeBrief && (() => {
              const brief = project.contentSpec.creativeBrief
              const labels = getCreativeBriefLabels(brief, zh)
              const wardrobeRefCount =
                brief.wardrobe === "my_own_reference"
                  ? (brief.wardrobeReferenceFiles?.length ?? 0)
                  : 0
              const envRefCount =
                brief.environment === "my_own_reference"
                  ? brief.environmentReferenceFiles.length
                  : 0
              return (
                <p className="mt-1 text-xs text-muted-foreground">
                  {labels.wardrobe}
                  {wardrobeRefCount > 0 ? (
                    ` (${t(`${wardrobeRefCount} 张参考图`, `${wardrobeRefCount} ref`)})`
                  ) : missingBriefRefs.wardrobe ? (
                    <span className="text-destructive/85">
                      {" "}
                      ({t("未上传参考图", "missing ref")})
                    </span>
                  ) : null}{" "}
                  · {labels.environment}
                  {envRefCount > 0 ? (
                    ` (${t(`${envRefCount} 张参考图`, `${envRefCount} ref`)})`
                  ) : missingBriefRefs.environment ? (
                    <span className="text-destructive/85">
                      {" "}
                      ({t("未上传参考图", "missing ref")})
                    </span>
                  ) : null}{" "}
                  · {labels.appearance} · {labels.performance}
                </p>
              )
            })()}
            {!usesExistingAvatar && hasExistingActiveAvatar && (
              <p className="mt-1 text-xs text-muted-foreground">
                {project.rawMaterials.saveAsDefaultAvatar !== false
                  ? t(
                      "确认后将设为新的默认数字人（替换原有数字人）",
                      "Will replace your current default avatar after confirmation"
                    )
                  : t(
                      "仅本次视频使用，保留原有默认数字人",
                      "One-off avatar for this video · keeps current default avatar"
                    )}
              </p>
            )}
          </ItemContent>
          {!usesExistingAvatar && (
            <ItemActions>
              <Button
                type="button"
                size="xs"
                variant={hasMissingBriefRefs ? "outline" : "ghost"}
                aria-invalid={
                  Boolean(briefError && hasMissingBriefRefs) || undefined
                }
                onClick={() => onJumpToStep("photos")}
              >
                {hasMissingBriefRefs
                  ? t("去上传", "Upload")
                  : t("修改", "Edit")}
              </Button>
            </ItemActions>
          )}
        </Item>

        <Item variant="outline" className="bg-card">
          <ItemContent>
            <ItemTitle>{t("3. 视频内容与规格", "3. Video Content & Specs")}</ItemTitle>
            <ItemDescription>
              {project.title} · {project.contentSpec.aspectRatio} ·{" "}
              {project.contentSpec.durationSeconds}s ·{" "}
              {formatSpokenLanguageLabel(
                project.contentSpec.spokenLanguage,
                project.contentSpec.spokenLanguageOther,
                zh
              )}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => onJumpToStep("content")}
            >
              {t("修改", "Edit")}
            </Button>
          </ItemActions>
        </Item>

        <Item variant="outline" className="bg-card">
          <ItemContent>
            <ItemTitle>{t("4. 品牌与结尾卡", "4. Branding & Details")}</ItemTitle>
            <ItemDescription>
              {project.brandingSpec.includeEndingCard
                ? t(
                    `结尾卡：${project.brandingSpec.displayName || "已开启"}`,
                    `Ending card: ${project.brandingSpec.displayName || "ON"}`
                  )
                : t("无结尾卡", "No ending card")}{" "}
              · {t("字幕", "Subtitles")}:{" "}
              {project.brandingSpec.includeSubtitles ? "ON" : "OFF"}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => onJumpToStep("branding")}
            >
              {t("修改", "Edit")}
            </Button>
          </ItemActions>
        </Item>
      </ItemGroup>

      {/* Balance & Cost Table */}
      <Card size="sm">
        <CardHeader className="border-b">
          <CardTitle>{t("额度与费用明细", "Credits & Cost Summary")}</CardTitle>
          <CardAction>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => onJumpToStep("style")}
            >
              {t("更换风格", "Change style")}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col divide-y text-sm">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">
              {t("视频风格", "Video style")}
            </span>
            <span className="font-medium">
              {project.entitlementType === "trial"
                ? t("尝鲜体验（AI 标准口播）", "Trial (AI Presenter)")
                : project.videoStyle === "cinematic"
                  ? t("AI 电影口播", "AI Cinematic")
                  : t("AI 标准口播", "AI Presenter")}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">
              {t("本次消耗额度", "Credits used")}
            </span>
            <span className="font-medium">
              {project.entitlementType === "trial"
                ? t("1 条尝鲜额度", "1 Trial credit")
                : project.videoStyle === "cinematic"
                  ? t("1 条 AI 电影口播", "1 AI Cinematic credit")
                  : t("1 条 AI 标准口播", "1 AI Presenter credit")}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">
              {t("提交后剩余", "Remaining after")}
            </span>
            <span className="font-mono text-xs font-medium tabular-nums">
              {t("标准口播", "AI Presenter")} {Math.max(0, presenterAfter)} /{" "}
              {t("电影口播", "AI Cinematic")} {Math.max(0, cinematicAfter)}
              {entitlementSummary.trial.granted > 0
                ? ` / ${t("体验", "Trial")} ${Math.max(0, trialAfter)}`
                : ""}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">
              {t("额外加项费用", "Additional services")}
            </span>
            <span className="font-mono font-medium tabular-nums">
              ${dueToday.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5 font-semibold">
            <span>{t("本次应付金额", "Due today")}</span>
            <div className="flex items-center gap-2">
              {project.addonPaymentSessionId && dueToday > 0 && (
                <Badge
                  variant="outline"
                  className="border-emerald-200 bg-emerald-50 text-[0.6875rem] text-emerald-700"
                >
                  {t("已支付", "Paid")}
                </Badge>
              )}
              <span className="font-mono tabular-nums">
                ${project.addonPaymentSessionId ? "0.00" : dueToday.toFixed(2)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Mandatory Photo Quality Reminder via official shadcn Alert */}
      <Alert>
        <Film aria-hidden="true" />
        <AlertTitle>
          {t(
            V6_PHOTO_QUALITY_REMINDER.titleZh,
            V6_PHOTO_QUALITY_REMINDER.titleEn
          )}
        </AlertTitle>
        <AlertDescription>
          {t(
            V6_PHOTO_QUALITY_REMINDER.bodyZh,
            V6_PHOTO_QUALITY_REMINDER.bodyEn
          )}
        </AlertDescription>
      </Alert>

      {/* Single Unified Legal Confirmation */}
      <LegalCheckboxRow
        id="v6-cns-unified"
        checked={consents.confirmSubmission}
        invalid={Boolean(error && !consents.confirmSubmission)}
        onCheckedChange={(v) =>
          onConsentsChange({
            ...consents,
            confirmSubmission: v,
          })
        }
        className="rounded-lg border border-border/80 bg-muted/20 px-3 py-2.5"
      >
        {zh ? (
          <>
            我同意 <LegalDocLink to="/terms">《客户协议》</LegalDocLink>、
            <LegalDocLink to="/privacy">《隐私政策》</LegalDocLink>、
            <LegalDocLink to="/biometric-privacy">《生物识别告知》</LegalDocLink>、
            <LegalDocLink to="/refund-policy">《退款政策》</LegalDocLink> 与{" "}
            <LegalDocLink to="/regulated-professions">《受监管行业告知》</LegalDocLink>
          </>
        ) : (
          <>
            I agree to the{" "}
            <LegalDocLink to="/terms">Customer Agreement</LegalDocLink>,{" "}
            <LegalDocLink to="/privacy">Privacy Policy</LegalDocLink>,{" "}
            <LegalDocLink to="/biometric-privacy">Biometric Notice</LegalDocLink>,{" "}
            <LegalDocLink to="/refund-policy">Refund Policy</LegalDocLink>, and{" "}
            <LegalDocLink to="/regulated-professions">Regulated Professions Notice</LegalDocLink>
          </>
        )}
      </LegalCheckboxRow>
    </div>
  )
}
