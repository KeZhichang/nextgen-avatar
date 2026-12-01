import { createClient, type SupabaseClient } from "@supabase/supabase-js"

import { appRuntimeEnv } from "@/lib/app-env"
import type { Database } from "@/portal/database.types"

const dataMode = appRuntimeEnv.dataMode
const supabaseUrl = appRuntimeEnv.supabaseUrl
const supabasePublishableKey = appRuntimeEnv.supabasePublishableKey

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
        detectSessionInUrl: true,
      },
    })
  }
  return client
}
