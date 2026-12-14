import test from "node:test"
import assert from "node:assert/strict"
import { handleTeamInvite } from "../api/notifications/team-invite.ts"

const env = {
  VITE_APP_ENV: "local",
  VITE_SUPABASE_URL_TEST: "https://mock.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY_TEST: "fixture-only",
}

test("team invites distinguish Google verification, password login and first signup", async t => {
  const email = "qa@example.test"
  const token = "a".repeat(64)
  const call = async password => {
    const req = { method: "POST", headers: { "content-type": "application/json" }, body: { token, password } }
    const res = {
      writeHead(status) { this.status = status },
      end(body) { this.body = JSON.parse(body) },
    }
    await handleTeamInvite(req, res, env)
    return res
  }
  let invite = { email, member_name: "QA", registered: true, needs_google: true }
  let creates = 0
  let legacy = false
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const path = new URL(url).pathname
    if (path === "/auth/v1/admin/users" && options.method === "POST") {
      creates++
      return Response.json({ id: "fixture", email })
    }
    if (legacy && path === "/rest/v1/rpc/inspect_team_invite_login") {
      return Response.json({ code: "PGRST202" }, { status: 404 })
    }
    assert.equal(path, legacy ? "/rest/v1/rpc/inspect_team_invite" : "/rest/v1/rpc/inspect_team_invite_login")
    assert.deepEqual(JSON.parse(options.body), { p_token: token })
    return Response.json(invite)
  })
  assert.deepEqual((await call()).body, { email, registered: true, needsGoogle: true })
  assert.equal((await call("fixture-password")).status, 409)
  invite.needs_google = false
  assert.deepEqual((await call()).body, { email, registered: true, needsGoogle: false })
  assert.equal((await call("fixture-password")).status, 409)
  assert.equal(creates, 0)
  invite.registered = false
  assert.equal((await call("fixture-password")).status, 201)
  assert.equal(creates, 1)
  legacy = true
  assert.equal((await call()).status, 200)
  invite = null
  assert.equal((await call()).status, 410)
})
