import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"

import {
  sendTransactionalEmail,
  type EmailTemplateKind,
} from "../_lib/email.js"
import { resolveRuntimeEnv } from "../_lib/env.js"
import { publicAppBase } from "../_lib/app-url.js"

type Req = IncomingMessage & { body?: unknown }

const allowedKinds = new Set<EmailTemplateKind>([
  "order_created",
  "draft_ready",
  "revision_requested",
  "final_delivered",
  "project_submitted",
  "missing_info_requested",
  "candidates_published",
  "script_ready",
  "video_delivered",
  "revision_delivered",
])

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  res.end(JSON.stringify(body))
}

async function readBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object") {
    return req.body as Record<string, unknown>
  }
  let raw = ""
  for await (const chunk of req) {
    raw += chunk.toString()
    if (raw.length > 16384) throw new Error("Payload too large")
  }
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
}

function resolveRequestOrigin(
  req: IncomingMessage,
  fallbackPublicUrl: string
): string {
  const protoHeader = req.headers["x-forwarded-proto"]
  const proto = Array.isArray(protoHeader)
    ? protoHeader[0]
    : (protoHeader ?? "https")
  const hostHeader = req.headers["x-forwarded-host"] ?? req.headers.host
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader
  if (host && !/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(host)) {
    return `${proto}://${host}`.replace(/\/+$/, "")
  }
  return fallbackPublicUrl.replace(/\/+$/, "")
}

type RecipientResolution = {
  recipients: string[]
  locale: "en" | "zh"
  projectTitle: string
  amountDollars?: number
  isV6Project?: boolean
}

async function resolveAuthorizedOrderRecipients(params: {
  token: string
  orderId: string
  kind: EmailTemplateKind
  fallbackTitle: string
  fallbackLocale: "en" | "zh"
  fallbackAmountDollars?: number
  env: Record<string, string | undefined>
}): Promise<RecipientResolution | null> {
  const runtimeEnv = resolveRuntimeEnv(params.env)
  const supabaseUrl = runtimeEnv.supabaseUrl
  const anonKey = runtimeEnv.supabaseAnonKey
  if (!supabaseUrl || !anonKey) return null

  const userSb = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${params.token}`,
      },
    },
  })

  const { data: userData, error: userError } = await userSb.auth.getUser(
    params.token
  )
  if (userError || !userData.user) return null

  const directOrder = await userSb
    .from("orders")
    .select(
      "id, client_id, assigned_member_id, title_zh, title_en, amount_cents"
    )
    .eq("id", params.orderId)
    .maybeSingle()

  let hasAccess = Boolean(!directOrder.error && directOrder.data)
  let directV6Project: {
    id: string
    client_id: string
    assigned_member_id: string | null
    title: string | null
  } | null = null

  if (!hasAccess) {
    const v6Res = await userSb
      .from("video_projects")
      .select("id, client_id, assigned_member_id, title")
      .eq("id", params.orderId)
      .maybeSingle()
    if (!v6Res.error && v6Res.data) {
      hasAccess = true
      directV6Project = v6Res.data as {
        id: string
        client_id: string
        assigned_member_id: string | null
        title: string | null
      }
    }
  }
  if (!hasAccess) {
    const producerView = await userSb
      .from("producer_orders_view")
      .select("id")
      .eq("id", params.orderId)
      .maybeSingle()
    hasAccess = Boolean(!producerView.error && producerView.data)
  }
  if (!hasAccess) return null

  const readerSb = runtimeEnv.supabaseServiceRoleKey
    ? createClient(supabaseUrl, runtimeEnv.supabaseServiceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : userSb

  const isV6Project = Boolean(directV6Project)
  const orderRow = isV6Project
    ? null
    : (directOrder.data ??
      (
        await readerSb
          .from("orders")
          .select(
            "id, client_id, assigned_member_id, title_zh, title_en, amount_cents"
          )
          .eq("id", params.orderId)
          .maybeSingle()
      ).data)

  const resolvedClientId = directV6Project?.client_id ?? orderRow?.client_id
  const resolvedAssignedMemberId =
    directV6Project?.assigned_member_id ?? orderRow?.assigned_member_id

  let locale: "en" | "zh" = params.fallbackLocale
  const recipients = new Set<string>()

  if (params.kind === "revision_requested") {
    if (resolvedAssignedMemberId) {
      const { data: assigned } = await readerSb
        .from("team_members")
        .select("email, active")
        .eq("id", resolvedAssignedMemberId)
        .maybeSingle()
      if (assigned?.active && assigned.email?.includes("@")) {
        recipients.add(assigned.email.trim().toLowerCase())
      }
    }
    if (recipients.size === 0) {
      const { data: leads } = await readerSb
        .from("team_members")
        .select("email, role_id, active")
        .eq("active", true)
        .in("role_id", ["admin", "lead"])
        .limit(5)
      for (const member of leads ?? []) {
        if (member.email?.includes("@")) {
          recipients.add(member.email.trim().toLowerCase())
        }
      }
    }
  } else {
    if (resolvedClientId) {
      const { data: profile } = await readerSb
        .from("profiles")
        .select("email, preferred_locale")
        .eq("id", resolvedClientId)
        .maybeSingle()
      if (profile?.preferred_locale === "zh") locale = "zh"
      else if (profile?.preferred_locale === "en") locale = "en"
      if (profile?.email?.includes("@")) {
        recipients.add(profile.email.trim().toLowerCase())
      }
    }
    if (
      recipients.size === 0 &&
      (params.kind === "order_created" || params.kind === "project_submitted") &&
      userData.user.email?.includes("@")
    ) {
      recipients.add(userData.user.email.trim().toLowerCase())
    }
  }

  const projectTitle =
    directV6Project?.title?.trim() ||
    (locale === "zh" ? orderRow?.title_zh : orderRow?.title_en)?.trim() ||
    params.fallbackTitle ||
    params.orderId
  const amountDollars =
    typeof orderRow?.amount_cents === "number" && orderRow.amount_cents > 0
      ? orderRow.amount_cents / 100
      : params.fallbackAmountDollars

  return {
    recipients: Array.from(recipients),
    locale,
    projectTitle,
    amountDollars,
    isV6Project,
  }
}

export async function handleEmailNotificationRequest(
  req: Req,
  res: ServerResponse,
  env: Record<string, string | undefined> = process.env
) {
  const runtimeEnv = resolveRuntimeEnv(env)

  if (req.method === "GET") {
    sendJson(res, 200, {
      configured: Boolean(runtimeEnv.resendApiKey && runtimeEnv.mailFrom),
      mailFrom: runtimeEnv.mailFrom,
      appEnv: runtimeEnv.appEnv,
    })
    return
  }

  if (req.method !== "POST") {
    sendJson(res, 405, { error: "method_not_allowed" })
    return
  }

  const internalSecret = runtimeEnv.internalApiSecret
  const authHeader = req.headers.authorization || ""
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i)
  const bearerToken = bearerMatch?.[1]?.trim() ?? ""
  const isInternalCall = Boolean(
    internalSecret && bearerToken && bearerToken === internalSecret
  )

  try {
    const body = await readBody(req)
    const kind = typeof body.kind === "string" ? body.kind : ""
    const orderId = typeof body.orderId === "string" ? body.orderId.trim() : ""
    const rawProjectTitle =
      typeof body.projectTitle === "string" ? body.projectTitle.trim() : ""
    const rawLocale: "en" | "zh" = body.locale === "zh" ? "zh" : "en"
    const note = typeof body.note === "string" ? body.note.trim() : undefined
    const idempotencyKey =
      typeof body.idempotencyKey === "string"
        ? body.idempotencyKey.trim()
        : undefined
    const rawAmount =
      typeof body.amountDollars === "number" &&
      Number.isFinite(body.amountDollars) &&
      body.amountDollars > 0
        ? body.amountDollars
        : undefined

    if (!allowedKinds.has(kind as EmailTemplateKind) || !orderId) {
      sendJson(res, 400, { error: "invalid_payload" })
      return
    }

    const emailKind = kind as EmailTemplateKind

    if (isInternalCall) {
      const to = typeof body.to === "string" ? body.to.trim() : ""
      const actionUrl =
        typeof body.actionUrl === "string" ? body.actionUrl.trim() : ""
      if (!to.includes("@") || !rawProjectTitle || !actionUrl) {
        sendJson(res, 400, { error: "invalid_payload" })
        return
      }
      const result = await sendTransactionalEmail(
        {
          to,
          locale: rawLocale,
          kind: emailKind,
          orderId,
          projectTitle: rawProjectTitle,
          actionUrl,
          note,
          amountDollars: rawAmount,
          idempotencyKey,
        },
        env
      )
      sendJson(res, 200, result)
      return
    }

    if (!bearerToken) {
      sendJson(res, 401, { error: "unauthorized" })
      return
    }

    const resolved = await resolveAuthorizedOrderRecipients({
      token: bearerToken,
      orderId,
      kind: emailKind,
      fallbackTitle: rawProjectTitle,
      fallbackLocale: rawLocale,
      fallbackAmountDollars: rawAmount,
      env,
    })

    if (!resolved) {
      sendJson(res, 403, { error: "forbidden" })
      return
    }

    if (resolved.recipients.length === 0) {
      sendJson(res, 200, { sent: false, skipped: true, reason: "no_recipient" })
      return
    }

    const origin = runtimeEnv.isProduction
      ? publicAppBase(runtimeEnv.appPublicUrl, false)
      : resolveRequestOrigin(req, runtimeEnv.appPublicUrl)
    const actionUrl = resolved.isV6Project
      ? emailKind === "revision_requested"
        ? `${origin}/${resolved.locale}/admin-workspace?project=${encodeURIComponent(orderId)}`
        : `${origin}/${resolved.locale}/video-review?project=${encodeURIComponent(orderId)}`
      : `${origin}/${resolved.locale}/${
          emailKind === "revision_requested" ? "admin-workspace" : "video-review"
        }?order=${encodeURIComponent(orderId)}`

    const results = await Promise.all(
      resolved.recipients.map((to, idx) =>
        sendTransactionalEmail(
          {
            to,
            locale: resolved.locale,
            kind: emailKind,
            orderId,
            projectTitle: resolved.projectTitle,
            actionUrl,
            note,
            amountDollars: resolved.amountDollars,
            idempotencyKey: idempotencyKey
              ? `${idempotencyKey}:${idx}`
              : undefined,
          },
          env
        )
      )
    )

    const sentCount = results.filter((r) => r.sent).length
    const skippedAll = results.every((r) => r.skipped)
    sendJson(res, 200, {
      sent: sentCount > 0,
      sentCount,
      skipped: skippedAll,
      ...(sentCount === 0 && !skippedAll
        ? { error: results.find((r) => r.error)?.error }
        : {}),
    })
  } catch {
    sendJson(res, 500, { error: "email_dispatch_failed" })
  }
}

export default async function handler(req: Req, res: ServerResponse) {
  await handleEmailNotificationRequest(req, res, process.env)
}
