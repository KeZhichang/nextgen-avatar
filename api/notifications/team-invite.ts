import type { IncomingMessage, ServerResponse } from "node:http"
import { createClient } from "@supabase/supabase-js"
import { resolveRuntimeEnv } from "../_lib/env.js"

type Request = IncomingMessage & { body?: unknown }

export async function handleTeamInvite(req: Request, res: ServerResponse, env = process.env) {
  const send = (status: number, body: object) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" })
    res.end(JSON.stringify(body))
  }
  if (req.method !== "POST") return send(405, { error: "method_not_allowed" })
  if (!req.headers["content-type"]?.startsWith("application/json")) return send(415, {})
  let input: { token?: unknown; password?: unknown }
  try {
    let raw = ""
    if (req.body === undefined) {
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 4096) return send(413, {})
      }
    }
    input = req.body ?? JSON.parse(raw)
  } catch {
    return send(400, {})
  }
  const { token, password } = input ?? {}
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return send(400, {})
  if (password !== undefined &&
      (typeof password !== "string" || password.length < 10 || Buffer.byteLength(password) > 72)) {
    return send(422, { error: "password_invalid" })
  }
  try {
    const runtime = resolveRuntimeEnv(env)
    if (!runtime.supabaseUrl || !runtime.supabaseServiceRoleKey) return send(503, {})
    const db = createClient(runtime.supabaseUrl, runtime.supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const inspect = (fn: string) => db.rpc(fn, { p_token: token }).maybeSingle<{
      email: string; member_name: string; registered: boolean; needs_google?: boolean
    }>()
    const result = await inspect("inspect_team_invite_login")
    // Older test databases can still handle new users and password logins.
    const { data, error } = result.error?.code === "PGRST202"
      ? await inspect("inspect_team_invite")
      : result
    if (error) return send(503, {})
    if (!data) return send(410, { error: "invalid_invite" })
    if (password === undefined) return send(200, {
      email: data.email, registered: data.registered, needsGoogle: data.needs_google === true,
    })
    // Never update an existing password. Only a signed-in, matching account can claim the role.
    if (data.registered) return send(409, { error: "already_registered" })
    const created = await db.auth.admin.createUser({
      email: data.email, password, email_confirm: true, user_metadata: { full_name: data.member_name },
    })
    if (created.error) return send(created.error.code === "email_exists" ? 409 : 422, {})
    return send(201, { ok: true })
  } catch {
    return send(503, {})
  }
}

export default function handler(req: Request, res: ServerResponse) {
  return handleTeamInvite(req, res)
}
