import type { Plugin } from "vite"

import type { ResolvedRuntimeEnv } from "../api/_lib/env.ts"
import { handleCheckoutSession } from "../api/stripe-preview/session.ts"

export function stripePreviewPlugin(
  runtimeEnv: ResolvedRuntimeEnv,
  env: Record<string, string | undefined>
): Plugin {
  const configure: NonNullable<Plugin["configureServer"]> = (server) => {
    server.middlewares.use("/api/stripe-preview/session", (req, res) => {
      const host = req.headers.host
      const origin = `http://${host}`
      if (
        runtimeEnv.isProduction ||
        !host ||
        !/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(host) ||
        (req.headers.origin && req.headers.origin !== origin)
      ) {
        res.statusCode = 403
        res.end(JSON.stringify({ error: "preview_unavailable" }))
        return
      }
      void handleCheckoutSession(req, res, runtimeEnv, env, origin)
    })
  }
  return {
    name: "nextgen-stripe-checkout-preview",
    configureServer: configure,
    configurePreviewServer: configure as NonNullable<Plugin["configurePreviewServer"]>,
  }
}
