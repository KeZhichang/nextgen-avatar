export type AppEnv = "local" | "staging" | "production"

export type EnvRecord = Record<string, string | undefined>

export type StripeKeyMismatchReason =
  | "live_key_in_non_production"
  | "test_key_in_production"
  | "invalid_key_format"

export type PublicClientEnv = {
  appEnv: AppEnv
  subscriptionsEnabled: boolean
  isTestEnvironment: boolean
  enableMockData: boolean
  dataMode: string
  supabaseUrl: string
  supabasePublishableKey: string
  stripePublishableKey: string
  stripeKeyWarning?: StripeKeyMismatchReason
  marketingSiteUrl: string
  supportEmail: string
}

export type ResolvedR2Env = {
  accountId: string
  accessKeyId: string
  secretAccessKey: string
  bucketName: string
  endpoint: string
}

export type ResolvedRuntimeEnv = {
  appEnv: AppEnv
  subscriptionsEnabled: boolean
  isProduction: boolean
  isStaging: boolean
  isLocal: boolean
  isTestEnvironment: boolean
  enableMockData: boolean
  dataMode: string
  supabaseUrl: string
  supabaseAnonKey: string
  supabasePublishableKey: string
  supabaseServiceRoleKey: string
  stripePublishableKey: string
  stripeSecretKey: string
  stripeWebhookSecret: string
  stripePublishableKeyError?: StripeKeyMismatchReason
  stripeSecretKeyError?: StripeKeyMismatchReason
  appPublicUrl: string
  marketingSiteUrl: string
  internalApiSecret: string
  resendApiKey: string
  mailFrom: string
  r2: ResolvedR2Env
  client: PublicClientEnv
}

function clean(value: string | undefined): string {
  return value?.trim() ?? ""
}

function parseOptionalBool(value: string | undefined): boolean | undefined {
  const normalized = clean(value).toLowerCase()
  if (normalized === "true" || normalized === "1" || normalized === "yes") {
    return true
  }
  if (normalized === "false" || normalized === "0" || normalized === "no") {
    return false
  }
  return undefined
}

export function normalizeAppEnv(
  raw: string | undefined,
  fallback: AppEnv
): AppEnv {
  const normalized = clean(raw).toLowerCase()
  if (normalized === "production" || normalized === "prod") {
    return "production"
  }
  if (
    normalized === "staging" ||
    normalized === "test" ||
    normalized === "preview"
  ) {
    return "staging"
  }
  if (
    normalized === "local" ||
    normalized === "development" ||
    normalized === "dev"
  ) {
    return "local"
  }
  return fallback
}

export function resolveAppEnvName(
  env: EnvRecord,
  options?: { viteMode?: string }
): AppEnv {
  const explicit = clean(env.VITE_APP_ENV) || clean(env.APP_ENV)
  if (explicit) {
    return normalizeAppEnv(explicit, "production")
  }

  const vercelEnv = clean(env.VERCEL_ENV).toLowerCase()
  if (vercelEnv === "preview") return "staging"
  if (vercelEnv === "production") return "production"
  if (vercelEnv === "development") return "local"

  const mode = clean(options?.viteMode).toLowerCase()
  if (mode === "development" || mode === "local") return "local"
  if (mode === "staging" || mode === "test") return "staging"
  if (mode === "production") return "production"

  const nodeEnv = clean(env.NODE_ENV).toLowerCase()
  if (nodeEnv === "development") return "local"

  return "production"
}

function pickFirst(env: EnvRecord, keys: readonly string[]): string {
  for (const key of keys) {
    const value = clean(env[key])
    if (value) return value
  }
  return ""
}

function scopedKeyCandidates(
  appEnv: AppEnv,
  baseKeys: readonly string[],
  options?: {
    nonProdLegacyKeys?: readonly string[]
    allowUnscopedFallback?: boolean
  }
): string[] {
  const suffixes =
    appEnv === "production"
      ? ["_PROD", "_PRODUCTION"]
      : appEnv === "staging"
        ? ["_STAGING", "_TEST"]
        : ["_LOCAL", "_TEST"]

  const result: string[] = []
  for (const suffix of suffixes) {
    for (const base of baseKeys) {
      result.push(`${base}${suffix}`)
    }
  }

  if (options?.allowUnscopedFallback !== false) {
    for (const base of baseKeys) {
      result.push(base)
    }
  }

  if (appEnv !== "production" && options?.nonProdLegacyKeys) {
    for (const legacy of options.nonProdLegacyKeys) {
      result.push(legacy)
    }
  }

  return result
}

function pickScoped(
  env: EnvRecord,
  appEnv: AppEnv,
  baseKeys: readonly string[],
  options?: {
    nonProdLegacyKeys?: readonly string[]
    allowUnscopedFallback?: boolean
  }
): string {
  return pickFirst(env, scopedKeyCandidates(appEnv, baseKeys, options))
}

function validateStripePublishableKey(
  key: string,
  isProduction: boolean
): { value: string; error?: StripeKeyMismatchReason } {
  if (!key) return { value: "" }
  const isLive = key.startsWith("pk_live_")
  const isTest = key.startsWith("pk_test_")
  if (!isLive && !isTest) {
    return { value: "", error: "invalid_key_format" }
  }
  if (isProduction && isTest) {
    return { value: "", error: "test_key_in_production" }
  }
  if (!isProduction && isLive) {
    return { value: "", error: "live_key_in_non_production" }
  }
  return { value: key }
}

function validateStripeSecretKey(
  key: string,
  isProduction: boolean
): { value: string; error?: StripeKeyMismatchReason } {
  if (!key) return { value: "" }
  const isLive = /^(?:sk|rk)_live_/.test(key)
  const isTest = /^(?:sk|rk|rkcs)_test_/.test(key)
  if (!isLive && !isTest) {
    return { value: "", error: "invalid_key_format" }
  }
  if (isProduction && isTest) {
    return { value: "", error: "test_key_in_production" }
  }
  if (!isProduction && isLive) {
    return { value: "", error: "live_key_in_non_production" }
  }
  return { value: key }
}

export function resolveRuntimeEnv(
  env: EnvRecord = process.env,
  options?: { viteMode?: string }
): ResolvedRuntimeEnv {
  const appEnv = resolveAppEnvName(env, options)
  const isProduction = appEnv === "production"
  const isStaging = appEnv === "staging"
  const isLocal = appEnv === "local"
  const isTestEnvironment = !isProduction
  const subscriptionsEnabled = parseOptionalBool(pickScoped(env, appEnv, ["STRIPE_SUBSCRIPTIONS_ENABLED"])) === true

  const supabaseUrl = pickScoped(env, appEnv, [
    "VITE_SUPABASE_URL",
    "SUPABASE_URL",
  ])
  const supabasePublishableKey = pickScoped(env, appEnv, [
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_ANON_KEY",
  ])
  const supabaseAnonKey = pickScoped(env, appEnv, [
    "SUPABASE_ANON_KEY",
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_PUBLISHABLE_KEY",
  ])
  const supabaseServiceRoleKey = pickScoped(env, appEnv, [
    "SUPABASE_SERVICE_ROLE_KEY",
  ])

  const rawStripePublishable = pickScoped(
    env,
    appEnv,
    ["VITE_STRIPE_PUBLISHABLE_KEY", "STRIPE_PUBLISHABLE_KEY"],
    {
      nonProdLegacyKeys: ["VITE_STRIPE_PREVIEW_PUBLISHABLE_KEY"],
    }
  )
  const rawStripeSecret = pickScoped(env, appEnv, ["STRIPE_SECRET_KEY"], {
    nonProdLegacyKeys: ["STRIPE_PREVIEW_SECRET_KEY"],
  })
  const stripeWebhookSecret = pickScoped(env, appEnv, ["STRIPE_WEBHOOK_SECRET"])

  const validatedPublishable = validateStripePublishableKey(
    rawStripePublishable,
    isProduction
  )
  const validatedSecret = validateStripeSecretKey(rawStripeSecret, isProduction)

  const rawDataMode = pickScoped(env, appEnv, [
    "VITE_DATA_MODE",
    "DATA_MODE",
  ]).toLowerCase()
  const dataMode = isProduction && rawDataMode === "mock" ? "" : rawDataMode

  const explicitEnableDemo = parseOptionalBool(
    pickScoped(env, appEnv, ["VITE_ENABLE_DEMO_MODE", "ENABLE_MOCK_DATA"])
  )
  const explicitHideSample = parseOptionalBool(
    pickScoped(env, appEnv, ["VITE_HIDE_SAMPLE_DATA", "HIDE_SAMPLE_DATA"])
  )

  const supabaseConfigured =
    dataMode !== "mock" && Boolean(supabaseUrl && supabasePublishableKey)

  let enableMockData: boolean
  if (isProduction) {
    // Production never displays mock/preset sample data.
    enableMockData = false
  } else if (explicitEnableDemo !== undefined) {
    enableMockData = explicitEnableDemo
  } else if (explicitHideSample !== undefined) {
    enableMockData = !explicitHideSample
  } else if (isStaging) {
    // Online staging/test environment enables preset mock data by default so users can experience the full flow.
    enableMockData = true
  } else {
    // Local dev uses real test DB data when Supabase is configured, or falls back to mock when offline.
    enableMockData = !supabaseConfigured
  }

  const marketingSiteUrl = pickScoped(env, appEnv, [
    "VITE_MARKETING_SITE_URL",
    "MARKETING_SITE_URL",
  ]).replace(/\/+$/, "")

  const appPublicUrl = (
    pickScoped(env, appEnv, ["APP_PUBLIC_URL"]) || "https://nextgenavatar.com"
  ).replace(/\/+$/, "")

  const internalApiSecret = pickScoped(env, appEnv, ["INTERNAL_API_SECRET"])
  const resendApiKey = pickScoped(env, appEnv, ["RESEND_API_KEY"])
  const mailFrom = (
    pickScoped(env, appEnv, ["MAIL_FROM", "EMAIL_FROM"]) ||
    "NextGen Avatar <support@nextgenavatar.com>"
  )
    .replace(/^["']+|["']+$/g, "")
    .trim()

  const r2: ResolvedR2Env = {
    accountId: pickScoped(env, appEnv, ["R2_ACCOUNT_ID"]),
    accessKeyId: pickScoped(env, appEnv, ["R2_ACCESS_KEY_ID"]),
    secretAccessKey: pickScoped(env, appEnv, ["R2_SECRET_ACCESS_KEY"]),
    bucketName: pickScoped(env, appEnv, ["R2_BUCKET_NAME"]),
    endpoint: pickScoped(env, appEnv, ["R2_ENDPOINT"]),
  }

  const supportEmail =
    pickScoped(env, appEnv, ["VITE_SUPPORT_EMAIL", "SUPPORT_EMAIL"]) ||
    "support@nextgenavatar.com"

  const client: PublicClientEnv = {
    appEnv,
    subscriptionsEnabled,
    isTestEnvironment,
    enableMockData,
    dataMode,
    supabaseUrl,
    supabasePublishableKey,
    stripePublishableKey: validatedPublishable.value,
    ...(validatedPublishable.error
      ? { stripeKeyWarning: validatedPublishable.error }
      : {}),
    marketingSiteUrl,
    supportEmail,
  }

  return {
    appEnv,
    subscriptionsEnabled,
    isProduction,
    isStaging,
    isLocal,
    isTestEnvironment,
    enableMockData,
    dataMode,
    supabaseUrl,
    supabaseAnonKey,
    supabasePublishableKey,
    supabaseServiceRoleKey,
    stripePublishableKey: validatedPublishable.value,
    stripeSecretKey: validatedSecret.value,
    stripeWebhookSecret,
    stripePublishableKeyError: validatedPublishable.error,
    stripeSecretKeyError: validatedSecret.error,
    appPublicUrl,
    marketingSiteUrl,
    internalApiSecret,
    resendApiKey,
    mailFrom,
    r2,
    client,
  }
}

export function formatRuntimeEnvSummary(resolved: ResolvedRuntimeEnv): string {
  let dbHost = "none (offline mock)"
  if (resolved.supabaseUrl) {
    try {
      dbHost = new URL(resolved.supabaseUrl).host
    } catch {
      dbHost = "configured"
    }
  }
  const stripeMode = resolved.stripePublishableKey.startsWith("pk_live_")
    ? "live"
    : resolved.stripePublishableKey.startsWith("pk_test_")
      ? "test"
      : resolved.stripeSecretKey.startsWith("sk_live_") ||
          resolved.stripeSecretKey.startsWith("rk_live_")
        ? "live (server-only)"
        : resolved.stripeSecretKey
          ? "test (server-only)"
          : "unconfigured"

  return `[nextgen-env] VITE_APP_ENV=${resolved.appEnv} | DB=${dbHost} | Stripe=${stripeMode} | MockData=${resolved.enableMockData ? "ON" : "OFF"}`
}
