import dns from "node:dns/promises"
import net from "node:net"

import {
  DEFAULT_PLANNER_PACING,
  type PlannerPacingConfig,
} from "./planner-skill.js"

export type PlannerAiProviderId =
  | "zhixin"
  | "gemini"
  | "openai"
  | "deepseek"
  | "custom"

export type PlannerAiConfig = {
  provider: PlannerAiProviderId
  baseUrl: string
  defaultModel: string
  fastModel: string
  enabled: boolean
  allowWebsiteFetch: boolean
  pacing: PlannerPacingConfig
  updatedBy?: string | null
  updatedAt?: string | null
}

export const DEFAULT_PLANNER_AI_CONFIG: PlannerAiConfig = {
  provider: "zhixin",
  baseUrl: "https://zx.token6688.com/v1",
  defaultModel: "deepseek-v4.1-flash",
  fastModel: "deepseek-v4.1-flash",
  enabled: true,
  allowWebsiteFetch: true,
  pacing: { ...DEFAULT_PLANNER_PACING },
}

export function resolveProviderApiKey(
  provider: PlannerAiProviderId,
  env: Record<string, string | undefined> = process.env
): { key: string; envVarName: string } {
  const generic = (env.PLANNER_AI_API_KEY || "").trim()
  if (provider === "zhixin") {
    const key = (env.ZHIXIN_API_KEY || generic).trim()
    return {
      key,
      envVarName: env.ZHIXIN_API_KEY ? "ZHIXIN_API_KEY" : "PLANNER_AI_API_KEY",
    }
  }
  if (provider === "gemini") {
    const key = (env.GEMINI_API_KEY || generic).trim()
    return {
      key,
      envVarName: env.GEMINI_API_KEY ? "GEMINI_API_KEY" : "PLANNER_AI_API_KEY",
    }
  }
  if (provider === "openai") {
    const key = (env.OPENAI_API_KEY || generic).trim()
    return {
      key,
      envVarName: env.OPENAI_API_KEY ? "OPENAI_API_KEY" : "PLANNER_AI_API_KEY",
    }
  }
  if (provider === "deepseek") {
    const key = (env.DEEPSEEK_API_KEY || generic).trim()
    return {
      key,
      envVarName: env.DEEPSEEK_API_KEY
        ? "DEEPSEEK_API_KEY"
        : "PLANNER_AI_API_KEY",
    }
  }
  return { key: generic, envVarName: "PLANNER_AI_API_KEY" }
}

export function getProviderKeyAvailability(
  env: Record<string, string | undefined> = process.env
): Record<PlannerAiProviderId, boolean> {
  return {
    zhixin: Boolean(resolveProviderApiKey("zhixin", env).key),
    gemini: Boolean(resolveProviderApiKey("gemini", env).key),
    openai: Boolean(resolveProviderApiKey("openai", env).key),
    deepseek: Boolean(resolveProviderApiKey("deepseek", env).key),
    custom: Boolean(resolveProviderApiKey("custom", env).key),
  }
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map((n) => Number(n))
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true
    const [a, b] = parts
    if (a === 10) return true
    if (a === 127) return true
    if (a === 0) return true
    if (a === 169 && b === 254) return true
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
    if (a === 100 && b >= 64 && b <= 127) return true
    return false
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase()
    if (
      normalized === "::1" ||
      normalized === "::" ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe80") ||
      normalized.startsWith("::ffff:127.") ||
      normalized.startsWith("::ffff:10.") ||
      normalized.startsWith("::ffff:192.168.")
    ) {
      return true
    }
    return false
  }
  return true
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL
  try {
    const withScheme = /^https?:\/\//i.test(rawUrl.trim())
      ? rawUrl.trim()
      : `https://${rawUrl.trim()}`
    parsed = new URL(withScheme)
  } catch {
    throw new Error("invalid_url")
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("unsupported_protocol")
  }
  if (parsed.username || parsed.password) {
    throw new Error("credentials_not_allowed")
  }

  const hostname = parsed.hostname.toLowerCase()
  if (
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "metadata.google.internal"
  ) {
    throw new Error("blocked_host")
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) throw new Error("blocked_ip")
    return parsed
  }

  const resolved = await dns.lookup(hostname, { all: true })
  if (!resolved.length) throw new Error("dns_resolution_failed")
  for (const record of resolved) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error("blocked_ip")
    }
  }
  return parsed
}

function stripHtmlToText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const title = (titleMatch?.[1] || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180)
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()

  return { title, text: cleaned.slice(0, 9000) }
}

export async function fetchPublicWebsiteText(rawUrl: string): Promise<{
  finalUrl: string
  title: string
  text: string
  retrievedAt: string
}> {
  const safeUrl = await assertSafePublicUrl(rawUrl)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 9000)
  try {
    const response = await fetch(safeUrl.toString(), {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "NextGenAvatarContentPlanner/1.0 (+https://nextgenavatar.com)",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
      },
    })
    if (!response.ok) {
      throw new Error(`http_${response.status}`)
    }
    const finalUrl = response.url || safeUrl.toString()
    await assertSafePublicUrl(finalUrl)

    const contentType = (response.headers.get("content-type") || "").toLowerCase()
    if (
      !contentType.includes("text/html") &&
      !contentType.includes("text/plain") &&
      !contentType.includes("application/xhtml")
    ) {
      throw new Error("unsupported_content_type")
    }

    const html = (await response.text()).slice(0, 300_000)
    const { title, text } = stripHtmlToText(html)
    if (text.length < 40) {
      throw new Error("insufficient_page_text")
    }

    return {
      finalUrl,
      title,
      text,
      retrievedAt: new Date().toISOString(),
    }
  } finally {
    clearTimeout(timer)
  }
}

export type ChatMessage = {
  role: "system" | "user" | "assistant"
  content: string
}

export type ChatCompletionResult = {
  content: string
  model: string
  inputTokens: number
  outputTokens: number
  latencyMs: number
}

export function buildFastReasoningOverrides(
  model: string
): Record<string, unknown> {
  const m = model.trim().toLowerCase()
  if (/^deepseek-v4\.1-flash|^deepseek-flash$/.test(m)) {
    return { reasoning_effort: "none" }
  }
  if (/^deepseek-v4-flash/.test(m)) {
    return { thinking: false }
  }
  if (/^gpt-6|^gpt-5/.test(m)) {
    return { reasoning_effort: "low" }
  }
  if (/^gemini-4/.test(m)) {
    return { thinking_budget: "low" }
  }
  return {}
}

export async function runOpenAiCompatibleChat(options: {
  baseUrl: string
  apiKey: string
  model: string
  messages: ChatMessage[]
  temperature?: number
  maxTokens?: number
  expectJson?: boolean
  timeoutMs?: number
  disableReasoning?: boolean
}): Promise<ChatCompletionResult> {
  const endpoint = `${options.baseUrl.replace(/\/+$/, "")}/chat/completions`
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 45_000)

  const makeRequest = async (withReasoningOverrides: boolean) => {
    const reasoningOverrides =
      withReasoningOverrides && options.disableReasoning !== false
        ? buildFastReasoningOverrides(options.model)
        : {}
    const body: Record<string, unknown> = {
      model: options.model,
      messages: options.messages,
      temperature: options.temperature ?? 0.65,
      max_tokens: options.maxTokens ?? 3200,
      stream: false,
      ...reasoningOverrides,
    }
    if (options.expectJson) {
      body.response_format = { type: "json_object" }
    }

    return fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${options.apiKey}`,
      },
      body: JSON.stringify(body),
    })
  }

  try {
    const hasOverrides =
      options.disableReasoning !== false &&
      Object.keys(buildFastReasoningOverrides(options.model)).length > 0

    let response = await makeRequest(true)
    if (response.status === 400 && hasOverrides) {
      response = await makeRequest(false)
    }

    const rawText = await response.text()
    if (!response.ok) {
      throw new Error(
        `provider_http_${response.status}: ${rawText.slice(0, 240)}`
      )
    }

    const parsed = JSON.parse(rawText) as {
      model?: string
      choices?: Array<{ message?: { content?: string } }>
      usage?: {
        prompt_tokens?: number
        completion_tokens?: number
        input_tokens?: number
        output_tokens?: number
      }
    }

    const content = parsed.choices?.[0]?.message?.content?.trim() || ""
    if (!content) {
      throw new Error("empty_model_response")
    }

    return {
      content,
      model: parsed.model || options.model,
      inputTokens:
        parsed.usage?.prompt_tokens ?? parsed.usage?.input_tokens ?? 0,
      outputTokens:
        parsed.usage?.completion_tokens ?? parsed.usage?.output_tokens ?? 0,
      latencyMs: Date.now() - startedAt,
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function streamOpenAiCompatibleChat(options: {
  baseUrl: string
  apiKey: string
  model: string
  messages: ChatMessage[]
  temperature?: number
  maxTokens?: number
  timeoutMs?: number
  disableReasoning?: boolean
  onDelta: (chunk: string) => void
}): Promise<ChatCompletionResult> {
  const endpoint = `${options.baseUrl.replace(/\/+$/, "")}/chat/completions`
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 60_000)

  const makeRequest = async (withReasoningOverrides: boolean) => {
    const reasoningOverrides =
      withReasoningOverrides && options.disableReasoning !== false
        ? buildFastReasoningOverrides(options.model)
        : {}
    const body: Record<string, unknown> = {
      model: options.model,
      messages: options.messages,
      temperature: options.temperature ?? 0.65,
      max_tokens: options.maxTokens ?? 3200,
      stream: true,
      ...reasoningOverrides,
    }

    return fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${options.apiKey}`,
      },
      body: JSON.stringify(body),
    })
  }

  try {
    const hasOverrides =
      options.disableReasoning !== false &&
      Object.keys(buildFastReasoningOverrides(options.model)).length > 0

    let response = await makeRequest(true)
    if (response.status === 400 && hasOverrides) {
      response = await makeRequest(false)
    }

    if (!response.ok || !response.body) {
      const rawText = await response.text().catch(() => "")
      throw new Error(
        `provider_http_${response.status}: ${rawText.slice(0, 240)}`
      )
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let lineBuffer = ""
    let fullContent = ""
    let actualModel = options.model
    let inputTokens = 0
    let outputTokens = 0

    const processLine = (rawLine: string) => {
      const line = rawLine.trim()
      if (!line.startsWith("data:")) return
      const payloadStr = line.slice(5).trim()
      if (!payloadStr || payloadStr === "[DONE]") return
      try {
        const chunk = JSON.parse(payloadStr) as {
          model?: string
          choices?: Array<{
            delta?: { content?: string }
            message?: { content?: string }
          }>
          usage?: {
            prompt_tokens?: number
            completion_tokens?: number
            input_tokens?: number
            output_tokens?: number
          }
        }
        if (chunk.model) actualModel = chunk.model
        if (chunk.usage) {
          inputTokens =
            chunk.usage.prompt_tokens ?? chunk.usage.input_tokens ?? inputTokens
          outputTokens =
            chunk.usage.completion_tokens ??
            chunk.usage.output_tokens ??
            outputTokens
        }
        const delta =
          chunk.choices?.[0]?.delta?.content ??
          chunk.choices?.[0]?.message?.content ??
          ""
        if (delta) {
          fullContent += delta
          options.onDelta(delta)
        }
      } catch {
        // Ignore partial or non-JSON keepalive SSE frames
      }
    }

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      lineBuffer += decoder.decode(value, { stream: true })
      let newlineIdx = lineBuffer.indexOf("\n")
      while (newlineIdx !== -1) {
        const line = lineBuffer.slice(0, newlineIdx)
        lineBuffer = lineBuffer.slice(newlineIdx + 1)
        processLine(line)
        newlineIdx = lineBuffer.indexOf("\n")
      }
    }

    const tail = decoder.decode()
    if (tail) lineBuffer += tail
    if (lineBuffer.trim()) processLine(lineBuffer)

    const trimmed = fullContent.trim()
    if (!trimmed) {
      throw new Error("empty_model_response")
    }

    return {
      content: trimmed,
      model: actualModel,
      inputTokens,
      outputTokens,
      latencyMs: Date.now() - startedAt,
    }
  } finally {
    clearTimeout(timer)
  }
}

export function extractJsonObject<T>(raw: string): T {
  const trimmed = raw.trim()
  try {
    return JSON.parse(trimmed) as T
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim()) as T
    }
    const start = trimmed.indexOf("{")
    const end = trimmed.lastIndexOf("}")
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T
    }
    throw new Error("invalid_json_output")
  }
}
