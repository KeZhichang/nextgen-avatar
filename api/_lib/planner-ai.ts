import dns from "node:dns/promises"
import net from "node:net"

import {
  DEFAULT_PLANNER_PACING,
  type PlannerPacingConfig,
} from "./planner-skill.js"

export const PLANNER_AI_PROVIDERS = [
  "zhixin",
  "opencode",
  "gemini",
  "openai",
  "deepseek",
  "custom",
] as const

export type PlannerAiProviderId = (typeof PLANNER_AI_PROVIDERS)[number]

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
  if (provider === "opencode") {
    const key = (env.OPENCODE_API_KEY || generic).trim()
    return {
      key,
      envVarName: env.OPENCODE_API_KEY
        ? "OPENCODE_API_KEY"
        : "PLANNER_AI_API_KEY",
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
    opencode: Boolean(resolveProviderApiKey("opencode", env).key),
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

export type OpenCodeProtocol =
  | "chat-completions"
  | "responses"
  | "messages"
  | "generate-content"

export type OpenCodeModelMeta = {
  id: string
  name: string
  protocol: OpenCodeProtocol
  baseUrl?: string
  supportsTemperature: boolean
  inputPrice?: number
  outputPrice?: number
  isFree: boolean
}

const OPENCODE_CATALOG_TTL_MS = 10 * 60 * 1000
const openCodeCatalogCache = new Map<
  string,
  { expiresAt: number; models: OpenCodeModelMeta[] }
>()

const SUPPORTED_OPENCODE_PROTOCOLS: readonly OpenCodeProtocol[] = [
  "chat-completions",
  "responses",
  "messages",
  "generate-content",
]

function isOpenCodeProtocol(value: string): value is OpenCodeProtocol {
  return (SUPPORTED_OPENCODE_PROTOCOLS as readonly string[]).includes(value)
}

export function normalizeOpenCodeModelId(model: string): string {
  return model.trim().replace(/^opencode\//i, "")
}

function readNumericPrice(node: unknown): number | undefined {
  if (typeof node === "number" && Number.isFinite(node)) return node
  if (node && typeof node === "object") {
    const price = (node as { price?: unknown }).price
    if (typeof price === "number" && Number.isFinite(price)) return price
  }
  return undefined
}

export async function fetchOpenCodeCatalog(
  baseUrl: string,
  apiKey?: string,
  options?: { forceRefresh?: boolean }
): Promise<OpenCodeModelMeta[]> {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "")
  if (!cleanBase) return []

  const cached = openCodeCatalogCache.get(cleanBase)
  if (!options?.forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.models
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
    }
    if (apiKey?.trim()) {
      headers.Authorization = `Bearer ${apiKey.trim()}`
    }
    const response = await fetch(`${cleanBase}/models`, {
      method: "GET",
      signal: controller.signal,
      headers,
    })
    if (!response.ok) {
      const errText = await response.text().catch(() => "")
      throw new Error(
        `opencode_models_http_${response.status}: ${errText.slice(0, 180)}`
      )
    }
    const payload = (await response.json()) as {
      data?: Array<Record<string, unknown>>
    }
    const rows = Array.isArray(payload.data) ? payload.data : []
    const models: OpenCodeModelMeta[] = []

    for (const item of rows) {
      const id = typeof item.id === "string" ? item.id.trim() : ""
      if (!id) continue
      const type = typeof item.type === "string" ? item.type.trim() : ""
      if (type && type !== "chat") continue

      const apiObj =
        item.api && typeof item.api === "object"
          ? (item.api as Record<string, { base_url?: unknown } | undefined>)
          : {}
      const rec =
        typeof item.recommended_api === "string"
          ? item.recommended_api.trim()
          : ""

      let protocol: OpenCodeProtocol | undefined
      if (isOpenCodeProtocol(rec) && apiObj[rec]) {
        protocol = rec
      } else if (apiObj["generate-content"]) {
        protocol = "generate-content"
      } else {
        protocol = SUPPORTED_OPENCODE_PROTOCOLS.find((p) => Boolean(apiObj[p]))
      }
      if (!protocol) continue

      const rawEndpointBase = apiObj[protocol]?.base_url
      const endpointBase =
        typeof rawEndpointBase === "string" && rawEndpointBase.trim()
          ? rawEndpointBase.trim().replace(/\/+$/, "")
          : undefined

      const capabilities =
        item.capabilities && typeof item.capabilities === "object"
          ? (item.capabilities as { temperature?: unknown })
          : undefined
      const supportsTemperature = capabilities?.temperature !== false

      const costText =
        item.cost &&
        typeof item.cost === "object" &&
        (item.cost as { text?: unknown }).text &&
        typeof (item.cost as { text?: unknown }).text === "object"
          ? ((item.cost as { text: Record<string, unknown> }).text ?? undefined)
          : undefined
      const inputPrice = readNumericPrice(costText?.input)
      const outputPrice = readNumericPrice(costText?.output)
      const isFree = inputPrice === 0 || id.toLowerCase().endsWith("-free")

      const name =
        typeof item.name === "string" && item.name.trim()
          ? item.name.trim()
          : id

      models.push({
        id,
        name,
        protocol,
        ...(endpointBase ? { baseUrl: endpointBase } : {}),
        supportsTemperature,
        ...(inputPrice !== undefined ? { inputPrice } : {}),
        ...(outputPrice !== undefined ? { outputPrice } : {}),
        isFree,
      })
    }

    openCodeCatalogCache.set(cleanBase, {
      expiresAt: Date.now() + OPENCODE_CATALOG_TTL_MS,
      models,
    })
    return models
  } finally {
    clearTimeout(timer)
  }
}

export function inferOpenCodeModelRoute(
  configuredBaseUrl: string,
  rawModel: string,
  catalog?: OpenCodeModelMeta[]
): {
  model: string
  protocol: OpenCodeProtocol
  endpointBaseUrl: string
  supportsTemperature: boolean
} {
  const model = normalizeOpenCodeModelId(rawModel)
  const cleanConfigured = configuredBaseUrl.trim().replace(/\/+$/, "")

  let isOfficialOpenCodeHost: boolean
  try {
    const hostname = new URL(cleanConfigured).hostname.toLowerCase()
    isOfficialOpenCodeHost =
      hostname === "opencode.ai" || hostname.endsWith(".opencode.ai")
  } catch {
    isOfficialOpenCodeHost = false
  }

  const lower = model.toLowerCase()
  const match = catalog?.find((item) => item.id.toLowerCase() === lower)
  if (match) {
    return {
      model: match.id,
      protocol: match.protocol,
      endpointBaseUrl:
        isOfficialOpenCodeHost && match.baseUrl
          ? match.baseUrl
          : cleanConfigured,
      supportsTemperature: match.supportsTemperature,
    }
  }

  let protocol: OpenCodeProtocol = "chat-completions"
  if (/^(claude-|qwen3\.(5|6)-plus|qwen3\.8-flash)/i.test(model)) {
    protocol = "messages"
  } else if (/^(gpt-5|gpt-6|grok-|muse-|o[134](-|$))/i.test(model)) {
    protocol = "responses"
  } else if (/^gemini-/i.test(model)) {
    protocol = "generate-content"
  }

  const supportsTemperature =
    !/^(claude-(fable|opus-4\.[78]|opus-5|sonnet-5|haiku-5)|gpt-5($|-codex|-nano)|gpt-5\.[12]-codex|gpt-5\.3-codex-spark|gpt-5\.[45]-pro|gpt-6(\.\d)?-(astra|sol)|gemini-4-|kimi-k3|amazon-ergo)/i.test(
      model
    )

  return {
    model,
    protocol,
    endpointBaseUrl: cleanConfigured,
    supportsTemperature,
  }
}

export type PlannerChatOptions = {
  provider?: PlannerAiProviderId
  baseUrl: string
  apiKey: string
  model: string
  messages: ChatMessage[]
  temperature?: number
  maxTokens?: number
  expectJson?: boolean
  timeoutMs?: number
  disableReasoning?: boolean
  omitTemperature?: boolean
}

export type PlannerStreamOptions = Omit<PlannerChatOptions, "expectJson"> & {
  onDelta: (chunk: string) => void
}

function splitSystemAndTurns(messages: ChatMessage[]): {
  systemText: string
  turns: Array<{ role: "user" | "assistant"; content: string }>
} {
  const systemParts: string[] = []
  const turns: Array<{ role: "user" | "assistant"; content: string }> = []
  for (const msg of messages) {
    if (msg.role === "system") {
      if (msg.content.trim()) systemParts.push(msg.content.trim())
    } else {
      turns.push({ role: msg.role, content: msg.content })
    }
  }
  const systemText = systemParts.join("\n\n")
  if (turns.length === 0) {
    turns.push({ role: "user", content: systemText || "Hello" })
    return { systemText: "", turns }
  }
  return { systemText, turns }
}

async function consumeSseLines(
  body: ReadableStream<Uint8Array>,
  onLine: (line: string) => void
): Promise<void> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let lineBuffer = ""
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    lineBuffer += decoder.decode(value, { stream: true })
    let newlineIdx = lineBuffer.indexOf("\n")
    while (newlineIdx !== -1) {
      const line = lineBuffer.slice(0, newlineIdx)
      lineBuffer = lineBuffer.slice(newlineIdx + 1)
      onLine(line)
      newlineIdx = lineBuffer.indexOf("\n")
    }
  }
  const tail = decoder.decode()
  if (tail) lineBuffer += tail
  if (lineBuffer.trim()) onLine(lineBuffer)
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
  omitTemperature?: boolean
}): Promise<ChatCompletionResult> {
  const endpoint = `${options.baseUrl.replace(/\/+$/, "")}/chat/completions`
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 45_000)

  const reasoningOverrides =
    options.disableReasoning !== false
      ? buildFastReasoningOverrides(options.model)
      : {}
  const hasOptionalParams =
    !options.omitTemperature ||
    Object.keys(reasoningOverrides).length > 0 ||
    Boolean(options.expectJson)

  const makeRequest = async (relaxed: boolean) => {
    const body: Record<string, unknown> = {
      model: options.model,
      messages: options.messages,
      max_tokens: options.maxTokens ?? 3200,
      stream: false,
      ...(!relaxed && !options.omitTemperature
        ? { temperature: options.temperature ?? 0.65 }
        : {}),
      ...(!relaxed ? reasoningOverrides : {}),
    }
    if (!relaxed && options.expectJson) {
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
    let response = await makeRequest(false)
    if (response.status === 400 && hasOptionalParams) {
      await response.body?.cancel().catch(() => {})
      response = await makeRequest(true)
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
  omitTemperature?: boolean
  onDelta: (chunk: string) => void
}): Promise<ChatCompletionResult> {
  const endpoint = `${options.baseUrl.replace(/\/+$/, "")}/chat/completions`
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 60_000)

  const reasoningOverrides =
    options.disableReasoning !== false
      ? buildFastReasoningOverrides(options.model)
      : {}
  const hasOptionalParams =
    !options.omitTemperature || Object.keys(reasoningOverrides).length > 0

  const makeRequest = async (relaxed: boolean) => {
    const body: Record<string, unknown> = {
      model: options.model,
      messages: options.messages,
      max_tokens: options.maxTokens ?? 3200,
      stream: true,
      ...(!relaxed && !options.omitTemperature
        ? { temperature: options.temperature ?? 0.65 }
        : {}),
      ...(!relaxed ? reasoningOverrides : {}),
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
    let response = await makeRequest(false)
    if (response.status === 400 && hasOptionalParams) {
      await response.body?.cancel().catch(() => {})
      response = await makeRequest(true)
    }

    if (!response.ok || !response.body) {
      const rawText = await response.text().catch(() => "")
      throw new Error(
        `provider_http_${response.status}: ${rawText.slice(0, 240)}`
      )
    }

    let fullContent = ""
    let actualModel = options.model
    let inputTokens = 0
    let outputTokens = 0

    await consumeSseLines(response.body, (rawLine) => {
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
    })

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

type ResponsesPayload = {
  model?: string
  output_text?: string
  output?: Array<{
    type?: string
    text?: string
    content?: Array<{ type?: string; text?: string }>
  }>
  usage?: {
    input_tokens?: number
    output_tokens?: number
  }
}

function extractResponsesText(parsed: ResponsesPayload): string {
  if (typeof parsed.output_text === "string" && parsed.output_text.trim()) {
    return parsed.output_text.trim()
  }
  const chunks: string[] = []
  if (Array.isArray(parsed.output)) {
    for (const item of parsed.output) {
      if (item?.type === "message" && Array.isArray(item.content)) {
        for (const c of item.content) {
          if (
            (c?.type === "output_text" || c?.type === "text" || !c?.type) &&
            typeof c?.text === "string"
          ) {
            chunks.push(c.text)
          }
        }
      } else if (typeof item?.text === "string") {
        chunks.push(item.text)
      }
    }
  }
  return chunks.join("").trim()
}

export async function runOpenAiResponsesChat(
  options: PlannerChatOptions
): Promise<ChatCompletionResult> {
  const endpoint = `${options.baseUrl.replace(/\/+$/, "")}/responses`
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 45_000)
  const { systemText, turns } = splitSystemAndTurns(options.messages)
  const includeReasoning = options.disableReasoning !== false
  const hasOptionalParams =
    !options.omitTemperature || includeReasoning || Boolean(options.expectJson)

  const makeRequest = async (relaxed: boolean) => {
    const body: Record<string, unknown> = {
      model: options.model,
      input: turns,
      max_output_tokens: options.maxTokens ?? 3200,
      stream: false,
      ...(systemText ? { instructions: systemText } : {}),
      ...(!relaxed && !options.omitTemperature
        ? { temperature: options.temperature ?? 0.65 }
        : {}),
      ...(!relaxed && includeReasoning
        ? { reasoning: { effort: "low" } }
        : {}),
      ...(!relaxed && options.expectJson
        ? { text: { format: { type: "json_object" } } }
        : {}),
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
    let response = await makeRequest(false)
    if (response.status === 400 && hasOptionalParams) {
      await response.body?.cancel().catch(() => {})
      response = await makeRequest(true)
    }

    const rawText = await response.text()
    if (!response.ok) {
      throw new Error(
        `provider_http_${response.status}: ${rawText.slice(0, 240)}`
      )
    }

    const parsed = JSON.parse(rawText) as ResponsesPayload
    const content = extractResponsesText(parsed)
    if (!content) {
      throw new Error("empty_model_response")
    }

    return {
      content,
      model: parsed.model || options.model,
      inputTokens: parsed.usage?.input_tokens ?? 0,
      outputTokens: parsed.usage?.output_tokens ?? 0,
      latencyMs: Date.now() - startedAt,
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function streamOpenAiResponsesChat(
  options: PlannerStreamOptions
): Promise<ChatCompletionResult> {
  const endpoint = `${options.baseUrl.replace(/\/+$/, "")}/responses`
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 60_000)
  const { systemText, turns } = splitSystemAndTurns(options.messages)
  const includeReasoning = options.disableReasoning !== false
  const hasOptionalParams = !options.omitTemperature || includeReasoning

  const makeRequest = async (relaxed: boolean) => {
    const body: Record<string, unknown> = {
      model: options.model,
      input: turns,
      max_output_tokens: options.maxTokens ?? 3200,
      stream: true,
      ...(systemText ? { instructions: systemText } : {}),
      ...(!relaxed && !options.omitTemperature
        ? { temperature: options.temperature ?? 0.65 }
        : {}),
      ...(!relaxed && includeReasoning
        ? { reasoning: { effort: "low" } }
        : {}),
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
    let response = await makeRequest(false)
    if (response.status === 400 && hasOptionalParams) {
      await response.body?.cancel().catch(() => {})
      response = await makeRequest(true)
    }

    if (!response.ok || !response.body) {
      const rawText = await response.text().catch(() => "")
      throw new Error(
        `provider_http_${response.status}: ${rawText.slice(0, 240)}`
      )
    }

    let fullContent = ""
    let actualModel = options.model
    let inputTokens = 0
    let outputTokens = 0

    await consumeSseLines(response.body, (rawLine) => {
      const line = rawLine.trim()
      if (!line.startsWith("data:")) return
      const payloadStr = line.slice(5).trim()
      if (!payloadStr || payloadStr === "[DONE]") return
      try {
        const chunk = JSON.parse(payloadStr) as {
          type?: string
          delta?: string
          response?: ResponsesPayload
        }
        if (
          chunk.type === "response.output_text.delta" &&
          typeof chunk.delta === "string"
        ) {
          fullContent += chunk.delta
          options.onDelta(chunk.delta)
        } else if (
          (chunk.type === "response.completed" ||
            chunk.type === "response.done") &&
          chunk.response
        ) {
          if (chunk.response.model) actualModel = chunk.response.model
          if (chunk.response.usage) {
            inputTokens = chunk.response.usage.input_tokens ?? inputTokens
            outputTokens = chunk.response.usage.output_tokens ?? outputTokens
          }
          if (!fullContent.trim()) {
            const fallback = extractResponsesText(chunk.response)
            if (fallback) {
              fullContent = fallback
              options.onDelta(fallback)
            }
          }
        }
      } catch {
        // Ignore partial or non-JSON SSE frames
      }
    })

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

export async function runAnthropicMessagesChat(
  options: PlannerChatOptions
): Promise<ChatCompletionResult> {
  const endpoint = `${options.baseUrl.replace(/\/+$/, "")}/messages`
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 45_000)
  const { systemText, turns } = splitSystemAndTurns(options.messages)
  const hasOptionalParams = !options.omitTemperature

  const makeRequest = async (relaxed: boolean) => {
    const body: Record<string, unknown> = {
      model: options.model,
      messages: turns,
      max_tokens: options.maxTokens ?? 3200,
      stream: false,
      ...(systemText ? { system: systemText } : {}),
      ...(!relaxed && !options.omitTemperature
        ? { temperature: options.temperature ?? 0.65 }
        : {}),
    }

    return fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": options.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    })
  }

  try {
    let response = await makeRequest(false)
    if (response.status === 400 && hasOptionalParams) {
      await response.body?.cancel().catch(() => {})
      response = await makeRequest(true)
    }

    const rawText = await response.text()
    if (!response.ok) {
      throw new Error(
        `provider_http_${response.status}: ${rawText.slice(0, 240)}`
      )
    }

    const parsed = JSON.parse(rawText) as {
      model?: string
      content?: Array<{ type?: string; text?: string }>
      usage?: { input_tokens?: number; output_tokens?: number }
    }

    const content = (Array.isArray(parsed.content) ? parsed.content : [])
      .filter(
        (block) => block?.type === "text" && typeof block.text === "string"
      )
      .map((block) => block.text as string)
      .join("")
      .trim()
    if (!content) {
      throw new Error("empty_model_response")
    }

    return {
      content,
      model: parsed.model || options.model,
      inputTokens: parsed.usage?.input_tokens ?? 0,
      outputTokens: parsed.usage?.output_tokens ?? 0,
      latencyMs: Date.now() - startedAt,
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function streamAnthropicMessagesChat(
  options: PlannerStreamOptions
): Promise<ChatCompletionResult> {
  const endpoint = `${options.baseUrl.replace(/\/+$/, "")}/messages`
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 60_000)
  const { systemText, turns } = splitSystemAndTurns(options.messages)
  const hasOptionalParams = !options.omitTemperature

  const makeRequest = async (relaxed: boolean) => {
    const body: Record<string, unknown> = {
      model: options.model,
      messages: turns,
      max_tokens: options.maxTokens ?? 3200,
      stream: true,
      ...(systemText ? { system: systemText } : {}),
      ...(!relaxed && !options.omitTemperature
        ? { temperature: options.temperature ?? 0.65 }
        : {}),
    }

    return fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": options.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    })
  }

  try {
    let response = await makeRequest(false)
    if (response.status === 400 && hasOptionalParams) {
      await response.body?.cancel().catch(() => {})
      response = await makeRequest(true)
    }

    if (!response.ok || !response.body) {
      const rawText = await response.text().catch(() => "")
      throw new Error(
        `provider_http_${response.status}: ${rawText.slice(0, 240)}`
      )
    }

    let fullContent = ""
    let actualModel = options.model
    let inputTokens = 0
    let outputTokens = 0

    await consumeSseLines(response.body, (rawLine) => {
      const line = rawLine.trim()
      if (!line.startsWith("data:")) return
      const payloadStr = line.slice(5).trim()
      if (!payloadStr || payloadStr === "[DONE]") return
      try {
        const chunk = JSON.parse(payloadStr) as {
          type?: string
          message?: {
            model?: string
            usage?: { input_tokens?: number }
          }
          delta?: { type?: string; text?: string }
          usage?: { output_tokens?: number }
        }
        if (chunk.type === "message_start" && chunk.message) {
          if (chunk.message.model) actualModel = chunk.message.model
          if (typeof chunk.message.usage?.input_tokens === "number") {
            inputTokens = chunk.message.usage.input_tokens
          }
        } else if (
          chunk.type === "content_block_delta" &&
          chunk.delta?.type === "text_delta" &&
          typeof chunk.delta.text === "string"
        ) {
          fullContent += chunk.delta.text
          options.onDelta(chunk.delta.text)
        } else if (chunk.type === "message_delta" && chunk.usage) {
          if (typeof chunk.usage.output_tokens === "number") {
            outputTokens = chunk.usage.output_tokens
          }
        }
      } catch {
        // Ignore partial or non-JSON SSE frames
      }
    })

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

type GeminiGeneratePayload = {
  modelVersion?: string
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>
    }
  }>
  usageMetadata?: {
    promptTokenCount?: number
    candidatesTokenCount?: number
  }
}

function extractGeminiCandidateText(parsed: GeminiGeneratePayload): string {
  const parts = parsed.candidates?.[0]?.content?.parts
  if (!Array.isArray(parts)) return ""
  return parts
    .filter((part) => !part?.thought && typeof part?.text === "string")
    .map((part) => part.text as string)
    .join("")
}

export async function runGoogleGenerateContentChat(
  options: PlannerChatOptions
): Promise<ChatCompletionResult> {
  const endpoint = `${options.baseUrl.replace(/\/+$/, "")}/models/${encodeURIComponent(options.model)}:generateContent`
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 45_000)
  const { systemText, turns } = splitSystemAndTurns(options.messages)
  const hasOptionalParams =
    !options.omitTemperature || Boolean(options.expectJson)

  const makeRequest = async (relaxed: boolean) => {
    const generationConfig: Record<string, unknown> = {
      maxOutputTokens: options.maxTokens ?? 3200,
      ...(!relaxed && !options.omitTemperature
        ? { temperature: options.temperature ?? 0.65 }
        : {}),
      ...(!relaxed && options.expectJson
        ? { responseMimeType: "application/json" }
        : {}),
    }
    const body: Record<string, unknown> = {
      contents: turns.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      ...(systemText
        ? { systemInstruction: { parts: [{ text: systemText }] } }
        : {}),
      generationConfig,
    }

    return fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": options.apiKey,
      },
      body: JSON.stringify(body),
    })
  }

  try {
    let response = await makeRequest(false)
    if (response.status === 400 && hasOptionalParams) {
      await response.body?.cancel().catch(() => {})
      response = await makeRequest(true)
    }

    const rawText = await response.text()
    if (!response.ok) {
      throw new Error(
        `provider_http_${response.status}: ${rawText.slice(0, 240)}`
      )
    }

    const parsed = JSON.parse(rawText) as GeminiGeneratePayload
    const content = extractGeminiCandidateText(parsed).trim()
    if (!content) {
      throw new Error("empty_model_response")
    }

    return {
      content,
      model: parsed.modelVersion || options.model,
      inputTokens: parsed.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: parsed.usageMetadata?.candidatesTokenCount ?? 0,
      latencyMs: Date.now() - startedAt,
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function streamGoogleGenerateContentChat(
  options: PlannerStreamOptions
): Promise<ChatCompletionResult> {
  const endpoint = `${options.baseUrl.replace(/\/+$/, "")}/models/${encodeURIComponent(options.model)}:streamGenerateContent?alt=sse`
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 60_000)
  const { systemText, turns } = splitSystemAndTurns(options.messages)
  const hasOptionalParams = !options.omitTemperature

  const makeRequest = async (relaxed: boolean) => {
    const generationConfig: Record<string, unknown> = {
      maxOutputTokens: options.maxTokens ?? 3200,
      ...(!relaxed && !options.omitTemperature
        ? { temperature: options.temperature ?? 0.65 }
        : {}),
    }
    const body: Record<string, unknown> = {
      contents: turns.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      ...(systemText
        ? { systemInstruction: { parts: [{ text: systemText }] } }
        : {}),
      generationConfig,
    }

    return fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": options.apiKey,
      },
      body: JSON.stringify(body),
    })
  }

  try {
    let response = await makeRequest(false)
    if (response.status === 400 && hasOptionalParams) {
      await response.body?.cancel().catch(() => {})
      response = await makeRequest(true)
    }

    if (!response.ok || !response.body) {
      const rawText = await response.text().catch(() => "")
      throw new Error(
        `provider_http_${response.status}: ${rawText.slice(0, 240)}`
      )
    }

    let fullContent = ""
    let actualModel = options.model
    let inputTokens = 0
    let outputTokens = 0

    await consumeSseLines(response.body, (rawLine) => {
      const line = rawLine.trim()
      if (!line.startsWith("data:")) return
      const payloadStr = line.slice(5).trim()
      if (!payloadStr || payloadStr === "[DONE]") return
      try {
        const chunk = JSON.parse(payloadStr) as GeminiGeneratePayload
        if (chunk.modelVersion) actualModel = chunk.modelVersion
        if (chunk.usageMetadata) {
          inputTokens = chunk.usageMetadata.promptTokenCount ?? inputTokens
          outputTokens =
            chunk.usageMetadata.candidatesTokenCount ?? outputTokens
        }
        const delta = extractGeminiCandidateText(chunk)
        if (delta) {
          fullContent += delta
          options.onDelta(delta)
        }
      } catch {
        // Ignore partial or non-JSON SSE frames
      }
    })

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

export async function runPlannerChat(
  options: PlannerChatOptions
): Promise<ChatCompletionResult> {
  if (options.provider !== "opencode") {
    return runOpenAiCompatibleChat(options)
  }

  const catalog = await fetchOpenCodeCatalog(
    options.baseUrl,
    options.apiKey
  ).catch(() => [])
  const route = inferOpenCodeModelRoute(options.baseUrl, options.model, catalog)
  const routedOptions: PlannerChatOptions = {
    ...options,
    baseUrl: route.endpointBaseUrl,
    model: route.model,
    omitTemperature: options.omitTemperature ?? !route.supportsTemperature,
  }

  if (route.protocol === "responses") {
    return runOpenAiResponsesChat(routedOptions)
  }
  if (route.protocol === "messages") {
    return runAnthropicMessagesChat(routedOptions)
  }
  if (route.protocol === "generate-content") {
    return runGoogleGenerateContentChat(routedOptions)
  }
  return runOpenAiCompatibleChat(routedOptions)
}

export async function streamPlannerChat(
  options: PlannerStreamOptions
): Promise<ChatCompletionResult> {
  if (options.provider !== "opencode") {
    return streamOpenAiCompatibleChat(options)
  }

  const catalog = await fetchOpenCodeCatalog(
    options.baseUrl,
    options.apiKey
  ).catch(() => [])
  const route = inferOpenCodeModelRoute(options.baseUrl, options.model, catalog)
  const routedOptions: PlannerStreamOptions = {
    ...options,
    baseUrl: route.endpointBaseUrl,
    model: route.model,
    omitTemperature: options.omitTemperature ?? !route.supportsTemperature,
  }

  if (route.protocol === "responses") {
    return streamOpenAiResponsesChat(routedOptions)
  }
  if (route.protocol === "messages") {
    return streamAnthropicMessagesChat(routedOptions)
  }
  if (route.protocol === "generate-content") {
    return streamGoogleGenerateContentChat(routedOptions)
  }
  return streamOpenAiCompatibleChat(routedOptions)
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
