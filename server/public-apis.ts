import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"

import { handleCatalogPricingRequest } from "../api/catalog/pricing.ts"
import { handleSubscriptionCatalog } from "../api/catalog/subscriptions.ts"
import { handleContentPlannerRequest } from "../api/content-planner/index.ts"
import { handleDraftStorageRequest } from "../api/storage/draft.ts"
import { handleAuthorizationVideoCheck } from "../api/authorization-video-check.ts"

export function publicApisPlugin(
  env: Record<string, string | undefined>
): Plugin {
  const mergedEnv: Record<string, string | undefined> = {
    ...process.env,
    ...env,
  }

  const mountPricing = (req: IncomingMessage, res: ServerResponse) => {
    void handleCatalogPricingRequest(req, res, mergedEnv).catch((err) => {
      console.error("[vite/catalog-pricing] unhandled error:", err)
      res.statusCode = 500
      res.setHeader("Content-Type", "application/json; charset=utf-8")
      res.end(JSON.stringify({ error: "pricing_unavailable" }))
    })
  }

  const mountSubscriptionCatalog = (req: IncomingMessage, res: ServerResponse) => {
    void handleSubscriptionCatalog(req, res, mergedEnv)
  }

  const mountDraft = (req: IncomingMessage, res: ServerResponse) => {
    void handleDraftStorageRequest(req, res, mergedEnv).catch((err) => {
      console.error("[vite/storage-draft] unhandled error:", err)
      res.statusCode = 500
      res.setHeader("Content-Type", "application/json; charset=utf-8")
      res.end(JSON.stringify({ error: "draft_storage_failed" }))
    })
  }

  const mountPlanner = (req: IncomingMessage, res: ServerResponse) => {
    void handleContentPlannerRequest(req, res, mergedEnv).catch((err) => {
      console.error("[vite/content-planner] unhandled error:", err)
      res.statusCode = 500
      res.setHeader("Content-Type", "application/json; charset=utf-8")
      res.end(JSON.stringify({ code: "planner_unavailable", message: "Content planner error" }))
    })
  }

  const mountAuthorizationVideoCheck = (req: IncomingMessage, res: ServerResponse) => {
    void handleAuthorizationVideoCheck(req, res, mergedEnv).catch(() => {
      res.statusCode = 500
      res.setHeader("Content-Type", "application/json; charset=utf-8")
      res.end(JSON.stringify({ passed: false, code: "speech_unavailable" }))
    })
  }

  return {
    name: "nextgen-public-apis",
    configureServer(server) {
      server.middlewares.use("/api/catalog/pricing", mountPricing)
      server.middlewares.use("/api/catalog/subscriptions", mountSubscriptionCatalog)
      server.middlewares.use("/api/storage/draft", mountDraft)
      server.middlewares.use("/api/content-planner", mountPlanner)
      server.middlewares.use("/api/authorization-video-check", mountAuthorizationVideoCheck)
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/catalog/pricing", mountPricing)
      server.middlewares.use("/api/catalog/subscriptions", mountSubscriptionCatalog)
      server.middlewares.use("/api/storage/draft", mountDraft)
      server.middlewares.use("/api/content-planner", mountPlanner)
      server.middlewares.use("/api/authorization-video-check", mountAuthorizationVideoCheck)
    },
  }
}
