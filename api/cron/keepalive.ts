import type { IncomingMessage, ServerResponse } from "node:http"

import { resolveRuntimeEnv } from "../_lib/env.js"

type KeepaliveTarget = {
  label: string
  host: string
  ok: boolean
  status?: number
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  res.end(JSON.stringify(body))
}

function safeHost(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return "invalid-url"
  }
}

async function pingSupabase(
  label: string,
  url: string,
  apiKey: string
): Promise<KeepaliveTarget> {
  const cleanUrl = url.replace(/\/+$/, "")
  const host = safeHost(cleanUrl)
  try {
    const response = await fetch(
      `${cleanUrl}/rest/v1/plans?select=id&limit=1`,
      {
        method: "GET",
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(8000),
      }
    )
    return { label, host, ok: response.ok, status: response.status }
  } catch {
    return { label, host, ok: false }
  }
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "method_not_allowed" })
    return
  }

  const cronSecret = process.env.CRON_SECRET?.trim()
  if (cronSecret && req.headers.authorization !== `Bearer ${cronSecret}`) {
    sendJson(res, 401, { error: "unauthorized" })
    return
  }

  const activeEnv = resolveRuntimeEnv(process.env)
  const prodEnv = resolveRuntimeEnv({
    ...process.env,
    VITE_APP_ENV: "production",
    APP_ENV: "production",
  })

  const candidates: Array<{ label: string; url: string; key: string }> = []
  const seenUrls = new Set<string>()

  const addCandidate = (label: string, url: string, key: string) => {
    const normalized = url.trim().replace(/\/+$/, "")
    if (!normalized || !key.trim() || seenUrls.has(normalized)) return
    seenUrls.add(normalized)
    candidates.push({ label, url: normalized, key: key.trim() })
  }

  addCandidate("production", prodEnv.supabaseUrl, prodEnv.supabaseAnonKey)
  addCandidate(activeEnv.appEnv, activeEnv.supabaseUrl, activeEnv.supabaseAnonKey)

  if (candidates.length === 0) {
    sendJson(res, 200, {
      ok: true,
      skipped: true,
      reason: "no_supabase_configured",
      checkedAt: new Date().toISOString(),
    })
    return
  }

  const results = await Promise.all(
    candidates.map((item) => pingSupabase(item.label, item.url, item.key))
  )
  const allOk = results.every((item) => item.ok)

  sendJson(res, allOk ? 200 : 502, {
    ok: allOk,
    checkedAt: new Date().toISOString(),
    targets: results,
  })
}
