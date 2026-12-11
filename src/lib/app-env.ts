export type AppEnv = "local" | "staging" | "production"

export type PublicClientEnv = {
  appEnv: AppEnv
  subscriptionsEnabled: boolean
  isTestEnvironment: boolean
  enableMockData: boolean
  dataMode: string
  supabaseUrl: string
  supabasePublishableKey: string
  stripePublishableKey: string
  stripeKeyWarning?:
    | "live_key_in_non_production"
    | "test_key_in_production"
    | "invalid_key_format"
  marketingSiteUrl: string
  supportEmail: string
}

declare const __APP_RUNTIME_ENV__: PublicClientEnv | undefined

function normalizeFallbackEnv(): PublicClientEnv {
  const rawAppEnv = (
    (import.meta.env.VITE_APP_ENV as string | undefined)?.trim().toLowerCase() ??
    ""
  )
  const appEnv: AppEnv =
    rawAppEnv === "production" || rawAppEnv === "prod"
      ? "production"
      : rawAppEnv === "staging" ||
          rawAppEnv === "test" ||
          rawAppEnv === "preview"
        ? "staging"
        : rawAppEnv === "local" ||
            rawAppEnv === "development" ||
            rawAppEnv === "dev"
          ? "local"
          : import.meta.env.DEV
            ? "local"
            : "production"

  const isProduction = appEnv === "production"
  const rawDataMode = (
    (import.meta.env.VITE_DATA_MODE as string | undefined)
      ?.trim()
      .toLowerCase() ?? ""
  )
  const dataMode = isProduction && rawDataMode === "mock" ? "" : rawDataMode
  const supabaseUrl =
    (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ""
  const supabasePublishableKey =
    (
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
    )?.trim() ?? ""
  const rawStripe = (
    (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined) ||
    (!isProduction
      ? (import.meta.env.VITE_STRIPE_PREVIEW_PUBLISHABLE_KEY as
          | string
          | undefined)
      : "")
  )?.trim() ?? ""

  const stripePublishableKey =
    isProduction && rawStripe.startsWith("pk_test_")
      ? ""
      : !isProduction && rawStripe.startsWith("pk_live_")
        ? ""
        : rawStripe

  const supabaseConfigured =
    dataMode !== "mock" && Boolean(supabaseUrl && supabasePublishableKey)
  const enableDemoRaw = (
    import.meta.env.VITE_ENABLE_DEMO_MODE as string | undefined
  )
    ?.trim()
    .toLowerCase()
  const hideSampleRaw = (
    import.meta.env.VITE_HIDE_SAMPLE_DATA as string | undefined
  )
    ?.trim()
    .toLowerCase()

  const enableMockData = isProduction
    ? false
    : enableDemoRaw === "true"
      ? true
      : enableDemoRaw === "false"
        ? false
        : hideSampleRaw === "true"
          ? false
          : hideSampleRaw === "false"
            ? true
            : appEnv === "staging"
              ? true
              : !supabaseConfigured

  return {
    appEnv,
    subscriptionsEnabled: import.meta.env.VITE_STRIPE_SUBSCRIPTIONS_ENABLED === "true",
    isTestEnvironment: !isProduction,
    enableMockData,
    dataMode,
    supabaseUrl,
    supabasePublishableKey,
    stripePublishableKey,
    supportEmail: import.meta.env.VITE_SUPPORT_EMAIL?.trim() || "support@nextgenavatar.com",
    marketingSiteUrl: (
      (import.meta.env.VITE_MARKETING_SITE_URL as string | undefined)?.trim() ??
      ""
    ).replace(/\/+$/, ""),
  }
}

export const appRuntimeEnv: PublicClientEnv =
  typeof __APP_RUNTIME_ENV__ !== "undefined"
    ? __APP_RUNTIME_ENV__
    : normalizeFallbackEnv()
