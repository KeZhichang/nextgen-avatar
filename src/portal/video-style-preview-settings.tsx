import { useEffect, useState, type FormEvent } from "react"
import { Link2, Upload } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadTrigger,
} from "@/components/ui/file-upload"
import { Input } from "@/components/ui/input"
import {
  MediaPlayer,
  MediaPlayerControls,
  MediaPlayerError,
  MediaPlayerFullscreen,
  MediaPlayerLoading,
  MediaPlayerPlay,
  MediaPlayerSeek,
  MediaPlayerTime,
  MediaPlayerVideo,
  MediaPlayerVolume,
} from "@/components/ui/media-player"
import { Spinner } from "@/components/ui/spinner"
import { useDemo, usePortal } from "./demo"
import {
  emptyVideoStylePreview,
  isPreviewVideoUrl,
  loadVideoStylePreviews,
  previewStyles,
  previewVideoAccept,
  saveVideoStylePreviews,
  useVideoStylePreview,
  validatePreviewVideo,
  type PreviewStyle,
  type VideoStylePreview,
  type VideoStylePreviewFiles,
  type VideoStylePreviews,
} from "./video-style-previews"

function VideoStylePreviewField({
  style,
  source,
  file,
  demo,
  disabled,
  invalid,
  onSourceChange,
  onFileChange,
}: {
  style: PreviewStyle
  source: VideoStylePreview
  file?: File
  demo: boolean
  disabled: boolean
  invalid: boolean
  onSourceChange: (source: VideoStylePreview) => void
  onFileChange: (file?: File) => void
}) {
  const { t } = usePortal()
  const title =
    style === "presenter"
      ? t("AI 标准口播", "AI Presenter")
      : t("AI 电影口播", "AI Cinematic")
  const url = source.url.trim()
  const { url: playbackUrl, loading } = useVideoStylePreview(
    style,
    { ...source, url: isPreviewVideoUrl(url) ? url : "" },
    demo,
    file
  )
  const id = `style-preview-${style}`

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex min-w-0 flex-col gap-3 rounded-xl border p-4"
    >
      <h3 id={`${id}-title`} className="text-sm font-semibold">
        {title}
      </h3>
      {playbackUrl ? (
        <MediaPlayer
          key={playbackUrl}
          label={title}
          className="aspect-video w-full overflow-hidden rounded-lg bg-brand-navy text-white"
        >
          <MediaPlayerVideo
            src={playbackUrl}
            playsInline
            preload="metadata"
            className="size-full object-contain"
          />
          <MediaPlayerLoading />
          <MediaPlayerError
            label={t("无法播放此视频", "Couldn't play this video")}
          />
          <MediaPlayerControls className="absolute inset-x-0 bottom-0 flex flex-col items-stretch gap-1 bg-gradient-to-t from-black/85 to-transparent p-2 pt-5 text-white">
            <MediaPlayerSeek aria-label={t("播放进度", "Playback position")} />
            <div className="flex min-w-0 items-center gap-1">
              <MediaPlayerPlay aria-label={t("播放或暂停", "Play or pause")} />
              <MediaPlayerVolume aria-label={t("音量", "Volume")} />
              <MediaPlayerTime className="mr-auto text-xs" />
              <MediaPlayerFullscreen aria-label={t("全屏", "Fullscreen")} />
            </div>
          </MediaPlayerControls>
        </MediaPlayer>
      ) : (
        <div
          className="grid aspect-video place-items-center rounded-lg bg-muted p-4"
          role="status"
        >
          {loading ? (
            <Spinner aria-label={t("正在加载视频", "Loading video")} />
          ) : (
            <span className="text-center text-sm text-muted-foreground">
              {t(
                "暂时无法读取视频，请重新选择文件。",
                "Couldn't load this video. Select the file again."
              )}
            </span>
          )}
        </div>
      )}

      <FileUpload
        label={t(`上传${title}演示视频`, `Upload ${title} demo video`)}
        value={file ? [file] : []}
        accept={previewVideoAccept}
        disabled={disabled}
        onAccept={([selected]) => onFileChange(selected)}
        onFileValidate={(selected) => {
          const error = validatePreviewVideo(selected)
          if (error === "format")
            return t(
              "请选择 MP4 或 WebM 视频。",
              "Select an MP4 or WebM video."
            )
          if (error === "size")
            return t(
              "文件必须大于 0 且不超过 50 MB。",
              "The file must be larger than 0 and at most 50 MB."
            )
        }}
        onFileReject={(rejected, message) =>
          toast.error(`${rejected.name}: ${message}`)
        }
      >
        <FileUploadDropzone className="gap-1.5 rounded-lg border-dashed bg-muted/25 p-3 text-center">
          <FileUploadTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
            >
              <Upload data-icon="inline-start" aria-hidden="true" />
              {file || source.storagePath
                ? t("更换视频", "Replace video")
                : t("选择视频", "Choose video")}
            </Button>
          </FileUploadTrigger>
          <span
            className="max-w-full truncate text-xs text-muted-foreground"
            title={file?.name}
          >
            {file?.name ??
              t(
                "也可以拖入 MP4 或 WebM，最大 50 MB",
                "Or drop an MP4 or WebM here, up to 50 MB"
              )}
          </span>
        </FileUploadDropzone>
      </FileUpload>

      <Collapsible defaultOpen={Boolean(source.url)} className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CollapsibleTrigger asChild>
            <Button type="button" variant="ghost" size="sm" disabled={disabled}>
              <Link2 data-icon="inline-start" aria-hidden="true" />
              {t("使用视频链接", "Use a video link")}
            </Button>
          </CollapsibleTrigger>
          {(file || source.url || source.storagePath) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => {
                if (file) onFileChange()
                else onSourceChange(emptyVideoStylePreview)
              }}
            >
              {file
                ? t("取消本次选择", "Cancel selection")
                : t("恢复默认视频", "Restore default video")}
            </Button>
          )}
        </div>
        <CollapsibleContent>
          <Field data-invalid={invalid || undefined}>
            <FieldLabel htmlFor={id}>
              {t("视频直链", "Direct video URL")}
            </FieldLabel>
            <Input
              id={id}
              type="url"
              value={source.url}
              placeholder="https://…"
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? `${id}-error` : undefined}
              disabled={disabled}
              onChange={(event) => {
                onFileChange()
                onSourceChange({ url: event.target.value, storagePath: null })
              }}
            />
            {invalid && (
              <FieldError id={`${id}-error`}>
                {t(
                  "请输入有效的 HTTPS 视频链接。",
                  "Enter a valid HTTPS video URL."
                )}
              </FieldError>
            )}
          </Field>
        </CollapsibleContent>
      </Collapsible>
    </section>
  )
}

export function VideoStylePreviewSettings() {
  const { t } = usePortal()
  const { authUser } = useDemo()
  const demo = Boolean(authUser?.isDemo)
  const [previews, setPreviews] = useState<VideoStylePreviews>()
  const [files, setFiles] = useState<VideoStylePreviewFiles>({})
  const [loadFailed, setLoadFailed] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [validate, setValidate] = useState(false)

  useEffect(() => {
    let active = true
    void loadVideoStylePreviews(demo)
      .then((values) => {
        if (active) setPreviews(values)
      })
      .catch(() => {
        if (active) setLoadFailed(true)
      })
    return () => {
      active = false
    }
  }, [demo, loadAttempt])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!previews || saving) return
    const trimmed = {
      presenter: { ...previews.presenter, url: previews.presenter.url.trim() },
      cinematic: { ...previews.cinematic, url: previews.cinematic.url.trim() },
    }
    setValidate(true)
    if (
      !previewStyles.every(
        (style) => files[style] || isPreviewVideoUrl(trimmed[style].url)
      )
    )
      return

    setSaving(true)
    try {
      const saved = await saveVideoStylePreviews(trimmed, files, demo)
      setPreviews(saved)
      setFiles({})
      toast.success(t("演示视频已保存", "Demo videos saved"))
    } catch {
      toast.error(
        t(
          "无法保存演示视频，请重试。",
          "Couldn't save demo videos. Please try again."
        )
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="w-full max-w-5xl">
      <CardHeader>
        <CardTitle>{t("视频风格演示", "Video style previews")}</CardTitle>
        <CardDescription>
          {t(
            "选择文件后可立即预览。保存后，客户在选择视频风格时会看到新视频。",
            "Preview your selected files here. Save to show the new videos in the customer style picker."
          )}
        </CardDescription>
      </CardHeader>
      {previews ? (
        <form
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
          className="grid gap-6"
        >
          <CardContent>
            <FieldGroup className="grid lg:grid-cols-2">
              {previewStyles.map((style) => (
                <VideoStylePreviewField
                  key={style}
                  style={style}
                  source={previews[style]}
                  file={files[style]}
                  demo={demo}
                  disabled={saving}
                  invalid={
                    validate &&
                    !files[style] &&
                    !isPreviewVideoUrl(previews[style].url.trim())
                  }
                  onSourceChange={(source) =>
                    setPreviews(
                      (current) => current && { ...current, [style]: source }
                    )
                  }
                  onFileChange={(file) =>
                    setFiles((current) => ({ ...current, [style]: file }))
                  }
                />
              ))}
            </FieldGroup>
          </CardContent>
          <CardFooter>
            <Button type="submit" disabled={saving}>
              {saving && <Spinner data-icon="inline-start" />}
              {saving
                ? t("正在保存…", "Saving…")
                : t("保存演示视频", "Save demo videos")}
            </Button>
          </CardFooter>
        </form>
      ) : (
        <CardContent>
          {loadFailed ? (
            <Alert variant="destructive">
              <AlertDescription className="grid gap-2">
                {t(
                  "无法加载演示视频配置。",
                  "Couldn't load video preview settings."
                )}
                <Button
                  variant="outline"
                  className="justify-self-start"
                  onClick={() => {
                    setLoadFailed(false)
                    setLoadAttempt((attempt) => attempt + 1)
                  }}
                >
                  {t("重试", "Retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <Spinner
              aria-label={t(
                "正在加载演示视频配置",
                "Loading video preview settings"
              )}
            />
          )}
        </CardContent>
      )}
    </Card>
  )
}
