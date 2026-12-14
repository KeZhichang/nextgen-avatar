import { createClient, type SupabaseClient } from "@supabase/supabase-js"

import { appRuntimeEnv } from "@/lib/app-env"
import type { Database } from "@/portal/database.types"

const dataMode = appRuntimeEnv.dataMode
const supabaseUrl = appRuntimeEnv.supabaseUrl
const supabasePublishableKey = appRuntimeEnv.supabasePublishableKey

export function isStudioPath(path: string) {
  return /^\/(?:(?:zh|en)\/)?admin(?:[-/]|$)/i.test(path)
}

// Bind the whole document to one auth store. Customer logins keep their
// existing storage key and OAuth callbacks, even for a member of the team.
const base = import.meta.env.BASE_URL.replace(/\/+$/, "")
export const studioSession = typeof window !== "undefined" &&
  isStudioPath(window.location.pathname.slice(base.length))

export const supabaseConfigured =
  dataMode !== "mock" && Boolean(supabaseUrl && supabasePublishableKey)

let client: SupabaseClient<Database> | null = null

export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (!supabaseConfigured) return null
  if (!client) {
    client = createClient<Database>(supabaseUrl!, supabasePublishableKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: !studioSession,
        ...(studioSession && { storageKey: `sb-${new URL(supabaseUrl!).hostname}-studio` }),
      },
    })
  }
  return client
}
