import { createClient } from "@supabase/supabase-js"
import { appRuntimeEnv } from "@/lib/app-env"

const pendingKey = "nextgen-studio-pending-invite"
let proof: { token: string; email: string; until: number } | undefined

// Isolate Google verification from both signed-in accounts. Only the PKCE
// verifier survives the redirect. The temporary session exists in memory.
function createVerificationClient() {
  const memory = new Map<string, string>()
  return createClient(appRuntimeEnv.supabaseUrl, appRuntimeEnv.supabasePublishableKey, {
    auth: {
      flowType: "pkce",
      storageKey: "nextgen-studio-google-check",
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: key => key.endsWith("-code-verifier")
          ? sessionStorage.getItem(key) : memory.get(key) ?? null,
        setItem(key, value) {
          if (key.endsWith("-code-verifier")) sessionStorage.setItem(key, value)
          else memory.set(key, value)
        },
        removeItem(key) {
          if (key.endsWith("-code-verifier")) sessionStorage.removeItem(key)
          else memory.delete(key)
        },
      },
    },
  })
}

let verification: ReturnType<typeof createVerificationClient> | undefined
function verificationAuth() {
  verification ??= createVerificationClient()
  return verification.auth
}

export async function startInviteVerification(token: string, email: string) {
  proof = undefined
  const redirect = new URL(window.location.pathname, window.location.origin)
  redirect.searchParams.set("verify_invite", "google")
  sessionStorage.setItem(pendingKey, token)
  const { error } = await verificationAuth().signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: redirect.href,
      queryParams: { login_hint: email, prompt: "select_account" },
    },
  })
  if (error) throw error
}

// A single-use code must be exchanged only once, even if React re-runs effects.
let returning: Promise<string> | undefined
export function finishInviteVerification(code: string) {
  returning ??= (async () => {
    const token = sessionStorage.getItem(pendingKey) ?? ""
    sessionStorage.removeItem(pendingKey)
    if (!token || !code) return token
    const auth = verificationAuth()
    const { data, error } = await auth.exchangeCodeForSession(code)
    const user = data.user
    if (!error && user?.email && user.email_confirmed_at &&
      (user.app_metadata.provider === "google" || user.identities?.some(i => i.provider === "google"))) {
      proof = { token, email: user.email.toLowerCase(), until: Date.now() + 10 * 60_000 }
    }
    return token
  })()
  return returning
}

export function hasInviteProof(token: string, email: string) {
  return proof?.token === token && proof.email === email.trim().toLowerCase() && proof.until > Date.now()
}

export async function setVerifiedPassword(token: string, email: string, password: string) {
  if (!hasInviteProof(token, email)) return false
  const auth = verificationAuth()
  const { error } = await auth.updateUser({ password })
  if (error) throw error
  proof = undefined
  await auth.signOut({ scope: "local" }).catch(() => undefined)
  return true
}
