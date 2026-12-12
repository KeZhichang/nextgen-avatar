import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import {
  formatRuntimeEnvSummary,
  resolveRuntimeEnv,
} from "./api/_lib/env.ts"
import { emailNotificationsPlugin } from "./server/email-notifications.ts"
import { publicApisPlugin } from "./server/public-apis.ts"
import { r2StoragePlugin } from "./server/r2-storage.ts"
import { stripePreviewPlugin } from "./server/stripe-preview.ts"

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), "")
  const mergedEnv: Record<string, string | undefined> = { ...fileEnv }
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && value !== "") {
      mergedEnv[key] = value
    }
  }

  const runtimeEnv = resolveRuntimeEnv(mergedEnv, { viteMode: mode })
  const configuredBase = (mergedEnv.VITE_PORTAL_BASE_PATH || "/").trim()
  if (!/^\/(?:[A-Za-z0-9_-]+\/?)*$/.test(configuredBase)) {
    throw new Error("VITE_PORTAL_BASE_PATH must be an absolute path such as /app/")
  }
  const base = configuredBase === "/" ? "/" : `${configuredBase.replace(/\/+$/, "")}/`
  console.info(formatRuntimeEnvSummary(runtimeEnv))
  if (runtimeEnv.stripePublishableKeyError) {
    console.warn(
      `[nextgen-env] Stripe publishable key blocked (${runtimeEnv.stripePublishableKeyError}) for VITE_APP_ENV=${runtimeEnv.appEnv}`
    )
  }
  if (runtimeEnv.stripeSecretKeyError) {
    console.warn(
      `[nextgen-env] Stripe secret key blocked (${runtimeEnv.stripeSecretKeyError}) for VITE_APP_ENV=${runtimeEnv.appEnv}`
    )
  }

  return {
  base,
  define: {
    __APP_RUNTIME_ENV__: JSON.stringify(runtimeEnv.client),
  },
  plugins: [
    react(),
    tailwindcss(),
    stripePreviewPlugin(runtimeEnv, mergedEnv),
    r2StoragePlugin({
      ...mergedEnv,
      VITE_APP_ENV: runtimeEnv.appEnv,
      APP_ENV: runtimeEnv.appEnv,
    }),
    emailNotificationsPlugin({
      ...mergedEnv,
      VITE_APP_ENV: runtimeEnv.appEnv,
      APP_ENV: runtimeEnv.appEnv,
    }),
    publicApisPlugin({
      ...mergedEnv,
      VITE_APP_ENV: runtimeEnv.appEnv,
      APP_ENV: runtimeEnv.appEnv,
    }),
  ],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "vendor-react",
              test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/,
            },
            {
              name: "vendor-supabase",
              test: /node_modules[\\/]@supabase[\\/]/,
            },
            {
              name: "vendor-ui",
              test: /node_modules[\\/](radix-ui|@radix-ui|lucide-react|motion|sonner|i18next|react-i18next)[\\/]/,
            },
            {
              name: "vendor-stripe",
              test: /node_modules[\\/]@stripe[\\/]/,
            },
          ],
        },
      },
    },
  },
}})
