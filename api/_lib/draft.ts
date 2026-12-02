import { readR2Config, signR2GetUrl, signR2PutUrl } from "./r2.js"

export const DRAFT_FILE_KINDS = ["front", "side", "half", "voice"] as const
export type DraftFileKind = (typeof DRAFT_FILE_KINDS)[number]

export type DraftFileItem = {
  kind: DraftFileKind
  objectKey: string
  fileId: string
  name: string
  contentType: string
  size: number
  previewUrl?: string
}

export type DraftManifest = {
  draftId: string
  createdAt: string
  locale: "en" | "zh"
  planId?: string
  topicId?: string
  topicTitle?: string
  script: string
  files: DraftFileItem[]
}

const DRAFT_ID_RE = /^[A-Za-z0-9_-]{12,64}$/
const DRAFT_KEY_RE =
  /^drafts\/([A-Za-z0-9_-]{12,64})\/(front|side|half|voice)\/([A-Za-z0-9._-]+)$/

export function isValidDraftId(value: unknown): value is string {
  return typeof value === "string" && DRAFT_ID_RE.test(value.trim())
}

export function isValidDraftObjectKey(
  objectKey: string,
  expectedDraftId?: string
): boolean {
  const match = DRAFT_KEY_RE.exec(objectKey)
  if (!match) return false
  if (expectedDraftId && match[1] !== expectedDraftId) return false
  return true
}

export function isDraftFileKind(value: unknown): value is DraftFileKind {
  return (
    typeof value === "string" &&
    (DRAFT_FILE_KINDS as readonly string[]).includes(value)
  )
}

export function manifestObjectKey(draftId: string): string {
  return `drafts/${draftId}/manifest.json`
}

export async function writeDraftManifestToR2(
  manifest: DraftManifest,
  env: Record<string, string | undefined> = process.env
): Promise<boolean> {
  const config = readR2Config(env)
  if (!config) return false
  const putUrl = signR2PutUrl({
    config,
    objectKey: manifestObjectKey(manifest.draftId),
    expiresSeconds: 300,
  })
  const res = await fetch(putUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(manifest),
  })
  return res.ok
}

export async function readDraftManifestFromR2(
  draftId: string,
  env: Record<string, string | undefined> = process.env,
  options?: { withPreviewUrls?: boolean }
): Promise<DraftManifest | null> {
  if (!isValidDraftId(draftId)) return null
  const config = readR2Config(env)
  if (!config) return null

  const getUrl = signR2GetUrl({
    config,
    objectKey: manifestObjectKey(draftId.trim()),
    expiresSeconds: 300,
  })
  const res = await fetch(getUrl, { method: "GET" })
  if (!res.ok) return null

  const raw = (await res.json().catch(() => null)) as Partial<DraftManifest> | null
  if (!raw || typeof raw !== "object" || raw.draftId !== draftId.trim()) {
    return null
  }

  const rawFiles = Array.isArray(raw.files) ? raw.files : []
  const files: DraftFileItem[] = []
  for (const item of rawFiles.slice(0, 6)) {
    if (!item || typeof item !== "object") continue
    const rec = item as Partial<DraftFileItem>
    if (
      !isDraftFileKind(rec.kind) ||
      typeof rec.objectKey !== "string" ||
      !isValidDraftObjectKey(rec.objectKey, raw.draftId)
    ) {
      continue
    }
    const cleanItem: DraftFileItem = {
      kind: rec.kind,
      objectKey: rec.objectKey,
      fileId: `r2:${rec.objectKey}`,
      name:
        typeof rec.name === "string" && rec.name.trim()
          ? rec.name.trim().slice(0, 140)
          : `${rec.kind}-file`,
      contentType:
        typeof rec.contentType === "string" && rec.contentType.trim()
          ? rec.contentType.trim().slice(0, 100)
          : "application/octet-stream",
      size:
        typeof rec.size === "number" && Number.isFinite(rec.size) && rec.size > 0
          ? Math.floor(rec.size)
          : 0,
    }
    if (options?.withPreviewUrls) {
      cleanItem.previewUrl = signR2GetUrl({
        config,
        objectKey: rec.objectKey,
        expiresSeconds: 1800,
      })
    }
    files.push(cleanItem)
  }

  return {
    draftId: raw.draftId,
    createdAt:
      typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString(),
    locale: raw.locale === "zh" ? "zh" : "en",
    planId:
      typeof raw.planId === "string" && raw.planId.trim()
        ? raw.planId.trim().slice(0, 64)
        : undefined,
    topicId:
      typeof raw.topicId === "string" && raw.topicId.trim()
        ? raw.topicId.trim().slice(0, 80)
        : undefined,
    topicTitle:
      typeof raw.topicTitle === "string" && raw.topicTitle.trim()
        ? raw.topicTitle.trim().slice(0, 140)
        : undefined,
    script:
      typeof raw.script === "string" ? raw.script.trim().slice(0, 6000) : "",
    files,
  }
}

export function buildDraftMessageBody(manifest: DraftManifest): string {
  const zh = manifest.locale === "zh"
  const lines: string[] = []
  lines.push(
    zh
      ? "已从官网项目准备页同步初始制作素材："
      : "Initial production materials synced from the website project builder:"
  )
  if (manifest.topicTitle) {
    lines.push(
      zh ? `参考选题：${manifest.topicTitle}` : `Selected topic: ${manifest.topicTitle}`
    )
  }
  const photoCount = manifest.files.filter((f) => f.kind !== "voice").length
  const hasVoice = manifest.files.some((f) => f.kind === "voice")
  const summaryParts: string[] = []
  if (photoCount > 0) {
    summaryParts.push(zh ? `${photoCount} 张参考照片` : `${photoCount} reference photo(s)`)
  }
  if (hasVoice) {
    summaryParts.push(zh ? "1 段声音样本" : "1 voice sample")
  }
  if (summaryParts.length > 0) {
    lines.push(
      zh ? `附带文件：${summaryParts.join("、")}` : `Attached files: ${summaryParts.join(", ")}`
    )
  }
  if (manifest.script) {
    lines.push("")
    lines.push(zh ? "【口播脚本】" : "[Spoken Script]")
    lines.push(manifest.script)
  }
  return lines.join("\n")
}
