import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"

import { handleEmailNotificationRequest } from "../api/notifications/email.ts"

export function emailNotificationsPlugin(
  env: Record<string, string | undefined>
): Plugin {
  const mergedEnv: Record<string, string | undefined> = {
    ...process.env,
    ...env,
  }

  const mount = (req: IncomingMessage, res: ServerResponse) => {
    void handleEmailNotificationRequest(req, res, mergedEnv).catch((err) => {
      console.error("[vite/email-notifications] unhandled error:", err)
      res.statusCode = 500
      res.setHeader("Content-Type", "application/json; charset=utf-8")
      res.end(JSON.stringify({ error: "email_dispatch_failed" }))
    })
  }

  return {
    name: "nextgen-email-notifications",
    configureServer(server) {
      server.middlewares.use("/api/notifications/email", mount)
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/notifications/email", mount)
    },
  }
}
