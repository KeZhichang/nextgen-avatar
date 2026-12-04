import { useEffect, useState } from "react"
import { getSupabaseClient } from "@/lib/supabase"
import { getFile, saveFile } from "./files"

export const previewStyles = ["presenter", "cinematic"] as const
export type PreviewStyle = (typeof previewStyles)[number]
export type VideoStylePreview = { url: string; storagePath: string | null }
export type VideoStylePreviews = Record<PreviewStyle, VideoStylePreview>
export type VideoStylePreviewFiles = Partial<Record<PreviewStyle, File>>

export const defaultVideoStylePreviews: Record<PreviewStyle, string> = {
  presenter: "/marketing/assets/media/6a985fcdcf28d63365089e91.mp4",
  cinematic: "/marketing/assets/media/6a96128a276f28ee53998d8f.mp4",
}

const storageKey = "nextgen_demo_video_style_previews"
const bucketName = "video-style-previews"
export const previewVideoMaxBytes = 50 * 1024 * 1024
export const previewVideoAccept = "video/mp4,video/webm,.mp4,.webm"

export const emptyVideoStylePreview: VideoStylePreview = {
  url: "",
  storagePath: null,
}

function videoExtension(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase()
  if (extension === "mp4" || extension === "webm") {
    if (!file.type || file.type === `video/${extension}`) return extension
  }
}

export function validatePreviewVideo(
  file: File
): "format" | "size" | undefined {
  if (!videoExtension(file)) return "format"
  if (!file.size || file.size > previewVideoMaxBytes) return "size"
}

export async function loadVideoStylePreviews(
  demo: boolean
): Promise<VideoStylePreviews> {
  const sb = demo ? null : getSupabaseClient()
  if (!sb) {
    const saved = JSON.parse(
      window.localStorage.getItem(storageKey) || "{}"
    ) as Partial<Record<PreviewStyle, VideoStylePreview | string>>
    const read = (style: PreviewStyle) => {
      const value = saved[style]
      return typeof value === "string"
        ? { url: value, storagePath: null }
        : (value ?? emptyVideoStylePreview)
    }
    return { presenter: read("presenter"), cinematic: read("cinematic") }
  }

  const { data, error } = await sb
    .from("video_style_previews")
    .select("video_style,video_url,storage_path")
  if (error) throw error
  const previews = {
    presenter: emptyVideoStylePreview,
    cinematic: emptyVideoStylePreview,
  }
  for (const row of data) {
    previews[row.video_style] = {
      url: row.video_url,
      storagePath: row.storage_path,
    }
  }
  return previews
}

export function isPreviewVideoUrl(value: string) {
  if (!value) return true
  if (value.length > 2048 || /\s/.test(value)) return false
  try {
    const url = new URL(value)
    return url.protocol === "https:" && !url.username && !url.password
  } catch {
    return false
  }
}

export async function saveVideoStylePreviews(
  previews: VideoStylePreviews,
  files: VideoStylePreviewFiles,
  demo: boolean
) {
  const sb = demo ? null : getSupabaseClient()
  const bucket = sb?.storage.from(bucketName)
  const next = { ...previews }
  const uploadedPaths: string[] = []

  try {
    for (const style of previewStyles) {
      const file = files[style]
      if (!file) {
        if (!isPreviewVideoUrl(next[style].url))
          throw new Error("invalid_preview_url")
        continue
      }
      const extension = videoExtension(file)
      if (!extension || validatePreviewVideo(file))
        throw new Error("invalid_preview_video")

      if (bucket) {
        const path = `${style}/${crypto.randomUUID()}.${extension}`
        const { error } = await bucket.upload(path, file, {
          contentType: `video/${extension}`,
        })
        if (error) throw error
        uploadedPaths.push(path)
        next[style] = { url: "", storagePath: path }
      } else {
        const playableFile = file.type
          ? file
          : new File([file], file.name, { type: `video/${extension}` })
        next[style] = { url: "", storagePath: await saveFile(playableFile) }
      }
    }

    if (sb) {
      const { error } = await sb.from("video_style_previews").upsert(
        previewStyles.map((style) => ({
          video_style: style,
          video_url: next[style].url,
          storage_path: next[style].storagePath,
        }))
      )
      if (error) throw error
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(next))
    }
    return next
  } catch (error) {
    if (uploadedPaths.length)
      await bucket?.remove(uploadedPaths).catch(() => undefined)
    throw error
  }
}

export function useVideoStylePreview(
  style: PreviewStyle,
  source: VideoStylePreview | undefined,
  demo: boolean,
  file?: File
) {
  const key = file ?? source?.storagePath
  const [resolved, setResolved] = useState<{
    key: File | string
    url?: string
  }>()

  useEffect(() => {
    if (!key) return
    let active = true
    let objectUrl: string | undefined

    async function resolvePreview(media: File | string) {
      const bucket =
        typeof media === "string" && !demo
          ? getSupabaseClient()?.storage.from(bucketName)
          : undefined
      if (typeof media === "string" && bucket) {
        const { data, error } = await bucket.createSignedUrl(media, 3600)
        if (error) throw error
        return data.signedUrl
      }
      const localFile = typeof media === "string" ? await getFile(media) : media
      if (!localFile || !active) return
      const extension = videoExtension(localFile)
      const blob =
        localFile.type || !extension
          ? localFile
          : localFile.slice(0, localFile.size, `video/${extension}`)
      objectUrl = URL.createObjectURL(blob)
      return objectUrl
    }

    void resolvePreview(key)
      .then((url) => {
        if (active) setResolved({ key, url })
      })
      .catch(() => {
        if (active) setResolved({ key })
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [demo, key])

  if (!key)
    return {
      url: source?.url || defaultVideoStylePreviews[style],
      loading: false,
    }
  if (resolved?.key !== key) return { url: undefined, loading: true }
  return { url: resolved.url, loading: false }
}
