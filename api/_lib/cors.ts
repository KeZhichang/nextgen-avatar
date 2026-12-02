import type { IncomingMessage, ServerResponse } from "node:http"

import { resolveRuntimeEnv } from "./env.js"

function isAllowedOrigin(
  origin: string,
  env: Record<string, string | undefined>
): boolean {
  try {
    const parsed = new URL(origin)
    const host = parsed.hostname.toLowerCase()
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "nextgenavatar.com" ||
      host.endsWith(".nextgenavatar.com") ||
      host.endsWith(".vercel.app")
    ) {
      return true
    }
    const { marketingSiteUrl, appPublicUrl } = resolveRuntimeEnv(env)
    for (const candidate of [marketingSiteUrl, appPublicUrl]) {
      if (!candidate) continue
      try {
        if (new URL(candidate).origin === parsed.origin) return true
      } catch {
        // Ignore malformed env URL
      }
    }
    return false
  } catch {
    return false
  }
}

export function applyPublicCors(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string | undefined> = process.env,
  options?: { allowAnyGet?: boolean }
): boolean {
  const origin =
    typeof req.headers.origin === "string" ? req.headers.origin.trim() : ""

  if (origin && isAllowedOrigin(origin, env)) {
    res.setHeader("Access-Control-Allow-Origin", origin)
    res.setHeader("Vary", "Origin")
  } else if (options?.allowAnyGet && req.method === "GET") {
    res.setHeader("Access-Control-Allow-Origin", "*")
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Draft-Id, X-File-Name, X-File-Kind"
  )
  res.setHeader("Access-Control-Max-Age", "86400")

  if (req.method === "OPTIONS") {
    res.statusCode = 204
    res.end()
    return true
  }
  return false
}
