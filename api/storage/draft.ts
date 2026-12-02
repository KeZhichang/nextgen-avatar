import { randomUUID } from "node:crypto"
import type { IncomingMessage, ServerResponse } from "node:http"

import { applyPublicCors } from "../_lib/cors.js"
import {
  isDraftFileKind,
  isValidDraftId,
  isValidDraftObjectKey,
  readDraftManifestFromR2,
  writeDraftManifestToR2,
  type DraftFileItem,
  type DraftManifest,
} from "../_lib/draft.js"
import { readR2Config, sanitizeR2FileName, signR2PutUrl } from "../_lib/r2.js"

const MAX_PROXY_BYTES = 4_200_000 // Stay comfortably below Vercel 4.5 MB request limit
const MAX_PRESIGN_IMAGE_BYTES = 15 * 1024 * 1024
const MAX_PRESIGN_VOICE_BYTES = 25 * 1024 * 1024

const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
])

function isAllowedMimeForKind(kind: string, mime: string): boolean {
  const base = mime.split(";")[0]?.trim().toLowerCase() ?? ""
  if (kind === "voice") {
    return (
      base.startsWith("audio/") ||
      base === "video/webm" ||
      base === "video/mp4" ||
      base === "application/octet-stream"
    )
  }
  return ALLOWED_IMAGE_MIME.has(base)
}

type Req = IncomingMessage & {
  body?: unknown
  query?: Record<string, string | string[] | undefined>
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  res.end(JSON.stringify(body))
}

function readRawBuffer(req: Req, maxBytes: number): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > maxBytes) {
      return Promise.reject(new Error("payload_too_large"))
    }
    return Promise.resolve(req.body)
  }
  if (req.body instanceof Uint8Array) {
    const buf = Buffer.from(req.body)
    if (buf.length > maxBytes) {
      return Promise.reject(new Error("payload_too_large"))
    }
    return Promise.resolve(buf)
  }
  if (typeof req.body === "string") {
    const buf = Buffer.from(req.body, "utf8")
    if (buf.length > maxBytes) {
      return Promise.reject(new Error("payload_too_large"))
    }
    return Promise.resolve(buf)
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on("data", (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buf.length
      if (total > maxBytes) {
        reject(new Error("payload_too_large"))
        req.destroy()
        return
      }
      chunks.push(buf)
    })
    req.on("end", () => resolve(Buffer.concat(chunks)))
    req.on("error", reject)
  })
}

async function readJsonBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body !== undefined && !Buffer.isBuffer(req.body)) {
    const parsed =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body
    return (parsed && typeof parsed === "object"
      ? parsed
      : {}) as Record<string, unknown>
  }
  const buf = await readRawBuffer(req, 64 * 1024)
  const raw = buf.toString("utf8").trim()
  if (!raw) return {}
  const parsed = JSON.parse(raw) as unknown
  return (parsed && typeof parsed === "object"
    ? parsed
    : {}) as Record<string, unknown>
}

function getSearchParams(req: Req): URLSearchParams {
  const url = new URL(req.url ?? "/", "http://localhost")
  return url.searchParams
}

export async function handleDraftStorageRequest(
  req: Req,
  res: ServerResponse,
  env: Record<string, string | undefined> = process.env
) {
  if (applyPublicCors(req, res, env, { allowAnyGet: true })) return

  const r2Config = readR2Config(env)
  const search = getSearchParams(req)

  if (req.method === "GET") {
    const draftId = search.get("id")?.trim() ?? ""
    if (!draftId) {
      sendJson(res, 200, {
        configured: Boolean(r2Config),
        maxDirectUploadBytes: MAX_PROXY_BYTES,
      })
      return
    }
    if (!isValidDraftId(draftId)) {
      sendJson(res, 400, { error: "invalid_draft_id" })
      return
    }
    if (!r2Config) {
      sendJson(res, 503, { error: "r2_not_configured" })
      return
    }
    const manifest = await readDraftManifestFromR2(draftId, env, {
      withPreviewUrls: true,
    })
    if (!manifest) {
      sendJson(res, 404, { error: "draft_not_found" })
      return
    }
    sendJson(res, 200, { draft: manifest })
    return
  }

  if (req.method !== "POST") {
    sendJson(res, 405, { error: "method_not_allowed" })
    return
  }

  if (!r2Config) {
    sendJson(res, 503, { error: "r2_not_configured" })
    return
  }

  const contentTypeHeader = String(req.headers["content-type"] ?? "")
  const isJson = contentTypeHeader.toLowerCase().includes("application/json")

  // Direct server-proxied binary upload (immune to cross-origin R2 CORS rules)
  if (!isJson) {
    const rawDraftId =
      search.get("draftId")?.trim() ||
      String(req.headers["x-draft-id"] ?? "").trim()
    const rawKind =
      search.get("kind")?.trim() ||
      String(req.headers["x-file-kind"] ?? "").trim()
    const rawFileName =
      search.get("fileName")?.trim() ||
      decodeURIComponent(String(req.headers["x-file-name"] ?? "").trim() || "")

    if (!isValidDraftId(rawDraftId) || !isDraftFileKind(rawKind)) {
      sendJson(res, 400, { error: "invalid_upload_params" })
      return
    }
    const contentType =
      contentTypeHeader.split(";")[0]?.trim().toLowerCase() ||
      "application/octet-stream"
    if (!isAllowedMimeForKind(rawKind, contentType)) {
      sendJson(res, 415, { error: "unsupported_media_type" })
      return
    }

    let buffer: Buffer
    try {
      buffer = await readRawBuffer(req, MAX_PROXY_BYTES)
    } catch (err) {
      const code =
        err instanceof Error && err.message === "payload_too_large" ? 413 : 400
      sendJson(res, code, { error: code === 413 ? "file_too_large" : "read_failed" })
      return
    }
    if (buffer.length === 0) {
      sendJson(res, 400, { error: "empty_file" })
      return
    }

    const fallbackName =
      rawKind === "voice" ? "voice-sample.webm" : `${rawKind}-photo.jpg`
    const displayName = (rawFileName || fallbackName).slice(0, 140)
    const safeName = sanitizeR2FileName(displayName)
    const objectKey = `drafts/${rawDraftId}/${rawKind}/${randomUUID()}-${safeName}`
    const putUrl = signR2PutUrl({
      config: r2Config,
      objectKey,
      expiresSeconds: 300,
    })

    const putRes = await fetch(putUrl, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: new Uint8Array(buffer),
    })
    if (!putRes.ok) {
      console.error("[api/storage/draft] R2 PUT failed:", putRes.status)
      sendJson(res, 502, { error: "r2_upload_failed" })
      return
    }

    sendJson(res, 200, {
      kind: rawKind,
      objectKey,
      fileId: `r2:${objectKey}`,
      name: displayName,
      contentType,
      size: buffer.length,
    })
    return
  }

  let body: Record<string, unknown>
  try {
    body = await readJsonBody(req)
  } catch {
    sendJson(res, 400, { error: "invalid_json" })
    return
  }

  const action = typeof body.action === "string" ? body.action : ""

  if (action === "presign") {
    const draftId =
      typeof body.draftId === "string" && isValidDraftId(body.draftId)
        ? body.draftId.trim()
        : `draft-${randomUUID()}`
    const kind = body.kind
    const fileName =
      typeof body.fileName === "string" ? body.fileName.trim() : ""
    const contentType =
      typeof body.contentType === "string"
        ? body.contentType.trim().toLowerCase()
        : "application/octet-stream"
    const sizeBytes =
      typeof body.sizeBytes === "number" && Number.isFinite(body.sizeBytes)
        ? body.sizeBytes
        : 0

    if (!isDraftFileKind(kind) || !fileName) {
      sendJson(res, 400, { error: "invalid_presign_request" })
      return
    }
    if (!isAllowedMimeForKind(kind, contentType)) {
      sendJson(res, 415, { error: "unsupported_media_type" })
      return
    }
    const maxBytes =
      kind === "voice" ? MAX_PRESIGN_VOICE_BYTES : MAX_PRESIGN_IMAGE_BYTES
    if (sizeBytes <= 0 || sizeBytes > maxBytes) {
      sendJson(res, 413, { error: "file_size_out_of_range" })
      return
    }

    const safeName = sanitizeR2FileName(fileName)
    const objectKey = `drafts/${draftId}/${kind}/${randomUUID()}-${safeName}`
    const uploadUrl = signR2PutUrl({
      config: r2Config,
      objectKey,
      expiresSeconds: 900,
    })

    sendJson(res, 200, {
      draftId,
      kind,
      uploadUrl,
      objectKey,
      fileId: `r2:${objectKey}`,
      name: fileName.slice(0, 140),
      contentType,
      size: Math.floor(sizeBytes),
    })
    return
  }

  if (action === "save_manifest") {
    const draftId =
      typeof body.draftId === "string" && isValidDraftId(body.draftId)
        ? body.draftId.trim()
        : `draft-${randomUUID()}`

    const rawFiles = Array.isArray(body.files) ? body.files : []
    const files: DraftFileItem[] = []
    for (const entry of rawFiles.slice(0, 6)) {
      if (!entry || typeof entry !== "object") continue
      const rec = entry as Record<string, unknown>
      if (
        !isDraftFileKind(rec.kind) ||
        typeof rec.objectKey !== "string" ||
        !isValidDraftObjectKey(rec.objectKey, draftId)
      ) {
        continue
      }
      files.push({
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
      })
    }

    const script =
      typeof body.script === "string" ? body.script.trim().slice(0, 6000) : ""
    const planId =
      typeof body.planId === "string" && body.planId.trim()
        ? body.planId.trim().slice(0, 64)
        : undefined
    const topicId =
      typeof body.topicId === "string" && body.topicId.trim()
        ? body.topicId.trim().slice(0, 80)
        : undefined
    const topicTitle =
      typeof body.topicTitle === "string" && body.topicTitle.trim()
        ? body.topicTitle.trim().slice(0, 140)
        : undefined
    const locale: "en" | "zh" = body.locale === "zh" ? "zh" : "en"

    if (files.length === 0 && !script) {
      sendJson(res, 400, { error: "empty_draft" })
      return
    }

    const manifest: DraftManifest = {
      draftId,
      createdAt: new Date().toISOString(),
      locale,
      planId,
      topicId,
      topicTitle,
      script,
      files,
    }

    const saved = await writeDraftManifestToR2(manifest, env)
    if (!saved) {
      sendJson(res, 502, { error: "manifest_save_failed" })
      return
    }

    sendJson(res, 200, { draftId, manifest })
    return
  }

  sendJson(res, 400, { error: "unsupported_action" })
}

export default async function handler(req: Req, res: ServerResponse) {
  try {
    await handleDraftStorageRequest(req, res, process.env)
  } catch (err) {
    console.error("[api/storage/draft] unhandled error:", err)
    sendJson(res, 500, { error: "draft_storage_failed" })
  }
}
