import type { IncomingMessage, ServerResponse } from "node:http"
import addons from "../_lib/subscription-addons.js"
import checkout from "../_lib/subscription-checkout.js"
import portal from "../_lib/subscription-portal.js"
import status from "../_lib/subscription-status.js"

// A shared function keeps the subscription endpoints within Vercel Hobby's
// serverless function limit. Vercel rewrites the public URLs to this router.
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const action = new URL(req.url ?? "", "https://localhost").searchParams.get("action")
  if (action === "addons") return addons(req, res)
  if (action === "checkout") return checkout(req, res)
  if (action === "portal") return portal(req, res)
  if (action === "status") return status(req, res)
  res.statusCode = 404
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.end(JSON.stringify({ error: "not_found" }))
}
