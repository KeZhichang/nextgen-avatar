import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import {
  CheckCircle2,
  Cpu,
  Globe,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Upload,
} from "lucide-react"
import { toast } from "sonner"

import { getSupabaseClient } from "@/lib/supabase"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useDemo, usePortal } from "./demo"
import {
  DEFAULT_PLANNER_PACING,
  composeSkillPrompt,
  estimateTextTokens,
  formatTokenEstimate,
  parseUploadedSkillFile,
  type PlannerPacingConfig,
  type PlannerSkillConfig,
} from "./skill-package-parser"

export type PlannerAiProviderId =
  | "zhixin"
  | "opencode"
  | "gemini"
  | "openai"
  | "deepseek"
  | "custom"

type OpenCodeProtocol =
  | "chat-completions"
  | "responses"
  | "messages"
  | "generate-content"

type OpenCodeCatalogModel = {
  id: string
  name: string
  protocol: OpenCodeProtocol
  supportsTemperature: boolean
  inputPrice?: number
  outputPrice?: number
  isFree: boolean
}

export type PlannerAiSettingsState = {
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

type UsageLogRow = {
  id: string
  action: string
  provider: string
  model: string
  input_tokens: number
  output_tokens: number
  latency_ms: number
  status: string
  error_code?: string | null
  created_at: string
}

const LOCAL_CONFIG_KEY = "nextgen_planner_ai_settings_v1"
const LOCAL_SKILL_KEY = "nextgen_planner_skill_config_v1"

const PROVIDER_PRESETS: Record<
  PlannerAiProviderId,
  {
    labelZh: string
    labelEn: string
    baseUrl: string
    envVar: string
    models: Array<{ id: string; noteZh: string; noteEn: string }>
    fastModels?: string[]
  }
> = {
  zhixin: {
    labelZh: "智信 AIGC（OpenAI 兼容中转）",
    labelEn: "Zhixin AIGC (OpenAI-compatible relay)",
    baseUrl: "https://zx.token6688.com/v1",
    envVar: "ZHIXIN_API_KEY",
    models: [
      { id: "deepseek-v4.1-flash", noteZh: "最新极速低价（推荐）", noteEn: "Latest fast & low cost (Recommended)" },
      { id: "gm-3.8-flash", noteZh: "Flash 均衡口播", noteEn: "Balanced Flash scripts" },
      { id: "gpt-6.2-sol", noteZh: "英文口播自然", noteEn: "Natural English copy" },
      { id: "gemini-4-neon", noteZh: "强推理多语言", noteEn: "Stronger multilingual reasoning" },
    ],
  },
  opencode: {
    labelZh: "OpenCode Console / Zen（多模型统一网关）",
    labelEn: "OpenCode Console / Zen (Unified model gateway)",
    baseUrl: "https://opencode.ai/zen/v1",
    envVar: "OPENCODE_API_KEY",
    models: [
      { id: "deepseek-v4.1-flash", noteZh: "60% off · 极速低价（推荐）", noteEn: "60% off · Fast & low cost (Recommended)" },
      { id: "glm-5.3", noteZh: "60% off · 中文写作主力", noteEn: "60% off · Strong Chinese copy" },
      { id: "glm-5.3-flash", noteZh: "轻量高速 · 改稿提取", noteEn: "Fast & light · Edits & extraction" },
      { id: "claude-sonnet-5-5", noteZh: "Anthropic 均衡主力", noteEn: "Anthropic balanced flagship" },
      { id: "claude-haiku-5-5", noteZh: "Anthropic 轻量极速", noteEn: "Anthropic fast & light" },
      { id: "gpt-5.4-mini", noteZh: "OpenAI 轻量英文口播", noteEn: "OpenAI light English copy" },
      { id: "gpt-6.1-sol", noteZh: "OpenAI 主力全能", noteEn: "OpenAI flagship" },
      { id: "gemini-3.8-flash", noteZh: "Google 多语言主力", noteEn: "Google multilingual Flash" },
      { id: "gemini-3.5-flash-lite", noteZh: "Google 超低成本", noteEn: "Google ultra low cost" },
      { id: "qwen3.8-flash", noteZh: "通义轻量极速", noteEn: "Qwen fast & light" },
      { id: "kimi-k3", noteZh: "Moonshot 长文表达", noteEn: "Moonshot long-context" },
      { id: "minimax-m3", noteZh: "MiniMax 高性价比", noteEn: "MiniMax cost-efficient" },
    ],
    fastModels: [
      "deepseek-v4.1-flash",
      "glm-5.3-flash",
      "claude-haiku-5-5",
      "gpt-5.4-nano",
      "gemini-3.5-flash-lite",
      "qwen3.8-flash",
    ],
  },
  gemini: {
    labelZh: "Google Gemini 官方直连",
    labelEn: "Google Gemini Official",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    envVar: "GEMINI_API_KEY",
    models: [
      { id: "gemini-3.8-flash", noteZh: "最新主力 Flash（推荐）", noteEn: "Latest flagship Flash (Recommended)" },
      { id: "gemini-3.5-flash-lite", noteZh: "超低成本 · 适合改稿提取", noteEn: "Ultra low cost · Fast edits" },
      { id: "gemini-4-neon", noteZh: "Gemini 4 · 强推理多语言", noteEn: "Gemini 4 · Strong multilingual" },
    ],
  },
  openai: {
    labelZh: "OpenAI 官方直连",
    labelEn: "OpenAI Official",
    baseUrl: "https://api.openai.com/v1",
    envVar: "OPENAI_API_KEY",
    models: [
      { id: "gpt-6-luna", noteZh: "最新高性价比高速（推荐）", noteEn: "Latest fast & cost-efficient (Recommended)" },
      { id: "gpt-6.1-terra", noteZh: "高速均衡", noteEn: "Fast & balanced" },
      { id: "gpt-6.2-sol", noteZh: "主力全能", noteEn: "Primary all-rounder" },
    ],
  },
  deepseek: {
    labelZh: "DeepSeek 官方直连",
    labelEn: "DeepSeek Official",
    baseUrl: "https://api.deepseek.com/v1",
    envVar: "DEEPSEEK_API_KEY",
    models: [
      { id: "deepseek-flash", noteZh: "V4.1 Flash · 极速高性价比（推荐）", noteEn: "V4.1 Flash · Fast & low cost (Recommended)" },
      { id: "deepseek-v4-pro", noteZh: "深度推理备用", noteEn: "Deep reasoning" },
    ],
  },
  custom: {
    labelZh: "自定义 OpenAI 兼容接口",
    labelEn: "Custom OpenAI-compatible gateway",
    baseUrl: "https://",
    envVar: "PLANNER_AI_API_KEY",
    models: [],
  },
}

const DEFAULT_STATE: PlannerAiSettingsState = {
  provider: "zhixin",
  baseUrl: PROVIDER_PRESETS.zhixin.baseUrl,
  defaultModel: "deepseek-v4.1-flash",
  fastModel: "deepseek-v4.1-flash",
  enabled: true,
  allowWebsiteFetch: true,
  pacing: { ...DEFAULT_PLANNER_PACING },
}

const DEFAULT_SKILL_STATE: PlannerSkillConfig = {
  enabled: true,
  applyToRewrite: false,
  name: "ai-content-planner-v3",
  sourceType: "builtin",
  files: [],
  activePrompt: "",
}

function readLocalConfig(): PlannerAiSettingsState {
  try {
    const raw = localStorage.getItem(LOCAL_CONFIG_KEY)
    if (!raw) return DEFAULT_STATE
    const parsed = JSON.parse(raw) as Partial<PlannerAiSettingsState>
    return {
      ...DEFAULT_STATE,
      ...parsed,
      pacing: { ...DEFAULT_PLANNER_PACING, ...parsed.pacing },
    }
  } catch {
    return DEFAULT_STATE
  }
}

function readLocalSkill(): PlannerSkillConfig {
  try {
    const raw = localStorage.getItem(LOCAL_SKILL_KEY)
    if (!raw) return DEFAULT_SKILL_STATE
    const parsed = JSON.parse(raw) as Partial<PlannerSkillConfig>
    return {
      ...DEFAULT_SKILL_STATE,
      ...parsed,
      files: Array.isArray(parsed.files) ? parsed.files : [],
    }
  } catch {
    return DEFAULT_SKILL_STATE
  }
}

async function getAccessToken(): Promise<string | null> {
  const client = getSupabaseClient()
  if (!client) return null
  const { data } = await client.auth.getSession()
  return data.session?.access_token ?? null
}

function formatProtocolLabel(protocol: OpenCodeProtocol): string {
  switch (protocol) {
    case "chat-completions":
      return "chat"
    case "responses":
      return "responses"
    case "messages":
      return "anthropic"
    case "generate-content":
      return "gemini"
  }
}

function formatModelPrice(model: OpenCodeCatalogModel): string {
  if (model.isFree) return "Free"
  if (
    typeof model.inputPrice === "number" &&
    typeof model.outputPrice === "number"
  ) {
    return `$${model.inputPrice} / $${model.outputPrice}`
  }
  return ""
}

export function AdminAiSettingsView() {
  const { t, zh } = usePortal()
  const { isLiveSupabase } = useDemo()

  const [config, setConfig] = useState<PlannerAiSettingsState>(readLocalConfig)
  const [skill, setSkill] = useState<PlannerSkillConfig>(readLocalSkill)
  const [defaultSkillPrompt, setDefaultSkillPrompt] = useState("")
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [keyAvailability, setKeyAvailability] = useState<
    Record<PlannerAiProviderId, boolean>
  >({
    zhixin: false,
    opencode: false,
    gemini: false,
    openai: false,
    deepseek: false,
    custom: false,
  })
  const [recentUsage, setRecentUsage] = useState<UsageLogRow[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    ok: boolean
    message: string
  } | null>(null)
  const [liveModels, setLiveModels] = useState<OpenCodeCatalogModel[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [modelQuery, setModelQuery] = useState("")
  const [modelsError, setModelsError] = useState<string | null>(null)

  async function fetchConfig() {
    setLoading(true)
    try {
      const token = isLiveSupabase ? await getAccessToken() : null
      const res = await fetch("/api/content-planner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: "get_config" }),
      })
      if (!res.ok) return
      const payload = (await res.json()) as {
        config?: PlannerAiSettingsState
        skill?: PlannerSkillConfig
        defaultSkillPrompt?: string
        keyAvailability?: Record<PlannerAiProviderId, boolean>
        recentUsage?: UsageLogRow[]
      }
      if (payload.config) {
        setConfig({
          ...DEFAULT_STATE,
          ...payload.config,
          pacing: { ...DEFAULT_PLANNER_PACING, ...payload.config.pacing },
        })
      }
      if (payload.skill) {
        setSkill({
          ...DEFAULT_SKILL_STATE,
          ...payload.skill,
          files: Array.isArray(payload.skill.files) ? payload.skill.files : [],
        })
      }
      if (typeof payload.defaultSkillPrompt === "string") {
        setDefaultSkillPrompt(payload.defaultSkillPrompt)
      }
      if (payload.keyAvailability) setKeyAvailability(payload.keyAvailability)
      if (Array.isArray(payload.recentUsage)) setRecentUsage(payload.recentUsage)
    } catch {
      // Keep local fallback state
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const token = isLiveSupabase ? await getAccessToken() : null
        const res = await fetch("/api/content-planner", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ action: "get_config" }),
        })
        if (!res.ok || cancelled) return
        const payload = (await res.json()) as {
          config?: PlannerAiSettingsState
          skill?: PlannerSkillConfig
          defaultSkillPrompt?: string
          keyAvailability?: Record<PlannerAiProviderId, boolean>
          recentUsage?: UsageLogRow[]
        }
        if (cancelled) return
        if (payload.config) {
          setConfig({
            ...DEFAULT_STATE,
            ...payload.config,
            pacing: { ...DEFAULT_PLANNER_PACING, ...payload.config.pacing },
          })
        }
        if (payload.skill) {
          setSkill({
            ...DEFAULT_SKILL_STATE,
            ...payload.skill,
            files: Array.isArray(payload.skill.files) ? payload.skill.files : [],
          })
        }
        if (typeof payload.defaultSkillPrompt === "string") {
          setDefaultSkillPrompt(payload.defaultSkillPrompt)
        }
        if (payload.keyAvailability) setKeyAvailability(payload.keyAvailability)
        if (Array.isArray(payload.recentUsage)) setRecentUsage(payload.recentUsage)
      } catch {
        // Keep local fallback state
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isLiveSupabase])

  function handleProviderChange(nextProvider: PlannerAiProviderId) {
    const preset = PROVIDER_PRESETS[nextProvider]
    setTestResult(null)
    setLiveModels([])
    setModelQuery("")
    setModelsError(null)
    setConfig((prev) => ({
      ...prev,
      provider: nextProvider,
      baseUrl: preset.baseUrl,
      defaultModel: preset.models[0]?.id ?? prev.defaultModel,
      fastModel: preset.models[0]?.id ?? prev.fastModel,
    }))
  }

  async function handleSyncOpenCodeModels() {
    if (!config.baseUrl.trim().startsWith("https://")) {
      toast.error(
        t("Base URL 必须以 https:// 开头", "Base URL must start with https://")
      )
      return
    }
    setLoadingModels(true)
    setModelsError(null)
    try {
      const token = isLiveSupabase ? await getAccessToken() : null
      const res = await fetch("/api/content-planner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "list_models",
          provider: config.provider,
          baseUrl: config.baseUrl,
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        models?: OpenCodeCatalogModel[]
        message?: string
      }
      if (!res.ok || !data.ok) {
        const msg =
          data.message || t("拉取 OpenCode 模型列表失败", "Failed to load models")
        setModelsError(msg)
        toast.error(msg)
        return
      }
      const models = Array.isArray(data.models) ? data.models : []
      setLiveModels(models)
      toast.success(
        t(
          `已同步 ${models.length} 个 OpenCode 可用模型`,
          `Synced ${models.length} OpenCode models`
        )
      )
    } catch {
      const msg = t("请求异常，无法拉取模型目录", "Network error syncing models")
      setModelsError(msg)
      toast.error(msg)
    } finally {
      setLoadingModels(false)
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!config.baseUrl.trim().startsWith("https://")) {
      toast.error(
        t("Base URL 必须以 https:// 开头", "Base URL must start with https://")
      )
      return
    }
    if (!config.defaultModel.trim()) {
      toast.error(t("请填写默认模型 ID", "Default model ID is required"))
      return
    }

    setSaving(true)
    try {
      localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(config))
      localStorage.setItem(LOCAL_SKILL_KEY, JSON.stringify(skill))
      const token = isLiveSupabase ? await getAccessToken() : null
      const res = await fetch("/api/content-planner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "save_config",
          ...config,
          skill,
        }),
      })
      const data = (await res.json()) as {
        config?: PlannerAiSettingsState
        skill?: PlannerSkillConfig
        keyAvailability?: Record<PlannerAiProviderId, boolean>
        skillStorageWarning?: string
        message?: string
      }
      if (!res.ok) {
        toast.error(data.message || t("保存失败", "Failed to save"))
        return
      }
      if (data.config) {
        setConfig({
          ...DEFAULT_STATE,
          ...data.config,
          pacing: { ...DEFAULT_PLANNER_PACING, ...data.config.pacing },
        })
      }
      if (data.skill) {
        setSkill({
          ...DEFAULT_SKILL_STATE,
          ...data.skill,
          files: Array.isArray(data.skill.files) ? data.skill.files : [],
        })
      }
      if (data.keyAvailability) setKeyAvailability(data.keyAvailability)
      toast.success(t("AI 模型与约束配置已保存", "AI & Skill settings saved"))
      if (data.skillStorageWarning) {
        toast.warning(
          t(
            "模型路由已保存，但数据库尚未执行 Skill 迁移脚本，当前约束仅在服务内存中生效。",
            "Model settings saved, but the Skill DB migration is not yet applied."
          )
        )
      }
    } catch {
      toast.error(t("保存失败，请检查网络", "Save failed. Check connection."))
    } finally {
      setSaving(false)
    }
  }

  async function handleSkillUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    try {
      const parsed = await parseUploadedSkillFile(file)
      setSkill((prev) => ({
        ...prev,
        enabled: true,
        name: parsed.name,
        sourceType: parsed.sourceType,
        files: parsed.files,
        activePrompt: parsed.activePrompt,
      }))
      toast.success(
        t(
          `已解析 ${parsed.name}（点击「保存配置」后生效）`,
          `Loaded ${parsed.name} — save settings to apply`
        )
      )
    } catch (err) {
      const code = err instanceof Error ? err.message : ""
      if (code === "no_valid_markdown_in_zip") {
        toast.error(
          t(
            "压缩包内未找到有效的 .md / .txt 规则文件",
            "No valid .md or .txt rule files found in archive"
          )
        )
      } else if (code === "empty_skill_file") {
        toast.error(t("上传的文件内容为空", "Uploaded file is empty"))
      } else {
        toast.error(
          t(
            "仅支持上传 .md、.txt 或 .zip 格式的 Skill 文件",
            "Only .md, .txt, or .zip Skill packages are supported"
          )
        )
      }
    }
  }

  function handleToggleSkillFile(path: string, checked: boolean) {
    setSkill((prev) => {
      const nextFiles = prev.files.map((f) =>
        f.path === path ? { ...f, selected: checked } : f
      )
      return {
        ...prev,
        files: nextFiles,
        activePrompt: composeSkillPrompt(nextFiles),
      }
    })
  }

  function handleResetDefaultSkill() {
    setSkill((prev) => ({
      ...prev,
      name: "ai-content-planner-v3",
      sourceType: "builtin",
      files: [],
      activePrompt: defaultSkillPrompt || prev.activePrompt,
    }))
    toast.success(
      t(
        "已恢复内置精炼约束（点击「保存配置」后生效）",
        "Restored built-in V3 constraints — save to apply"
      )
    )
  }

  function updatePacingField(key: keyof PlannerPacingConfig, raw: string) {
    const parsed = Number(raw)
    if (!Number.isFinite(parsed)) return
    setConfig((prev) => ({
      ...prev,
      pacing: {
        ...prev.pacing,
        [key]: Math.round(parsed),
      },
    }))
  }

  async function handleTestConnection() {
    setTesting(true)
    setTestResult(null)
    try {
      const token = isLiveSupabase ? await getAccessToken() : null
      const res = await fetch("/api/content-planner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "test_connection",
          provider: config.provider,
          baseUrl: config.baseUrl,
          model: config.defaultModel || config.fastModel,
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        model?: string
        latencyMs?: number
        message?: string
      }
      if (!res.ok || !data.ok) {
        setTestResult({
          ok: false,
          message: data.message || t("连通性测试失败", "Connection test failed"),
        })
        return
      }
      setTestResult({
        ok: true,
        message: t(
          `连通正常 · 模型 ${data.model} · 耗时 ${data.latencyMs}ms`,
          `Connected · Model ${data.model} · ${data.latencyMs}ms`
        ),
      })
    } catch {
      setTestResult({
        ok: false,
        message: t("请求异常，无法连接接口", "Network error reaching API"),
      })
    } finally {
      setTesting(false)
    }
  }

  const preset = PROVIDER_PRESETS[config.provider]
  const currentKeyReady = keyAvailability[config.provider]
  const normalizedModelQuery = modelQuery.trim().toLowerCase()
  const filteredLiveModels = normalizedModelQuery
    ? liveModels.filter(
        (m) =>
          m.id.toLowerCase().includes(normalizedModelQuery) ||
          m.name.toLowerCase().includes(normalizedModelQuery)
      )
    : liveModels

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={(e) => void handleSave(e)}>
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              {t("AI 内容策划模型配置", "AI Content Planner Model Routing")}
            </CardTitle>
            <CardDescription>
              {t(
                "控制客户「AI 内容策划」页面的模型供应商、默认写稿模型与轻量改稿模型。",
                "Configure provider, primary script model, and fast utility model for the client Content Planner."
              )}
            </CardDescription>
            <CardAction>
              <Badge variant={currentKeyReady ? "secondary" : "outline"} className="font-mono text-xs">
                {currentKeyReady
                  ? t(`服务端已配置 ${preset.envVar}`, `${preset.envVar} configured`)
                  : t(`待配置 ${preset.envVar}`, `Set ${preset.envVar} on server`)}
              </Badge>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-col gap-6">
            <FieldGroup className="grid gap-5 md:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="ai-provider">
                  {t("模型供应商 / 网关", "Provider / Gateway")}
                </FieldLabel>
                <Select
                  value={config.provider}
                  onValueChange={(v) =>
                    handleProviderChange(v as PlannerAiProviderId)
                  }
                >
                  <SelectTrigger id="ai-provider" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {(Object.keys(PROVIDER_PRESETS) as PlannerAiProviderId[]).map(
                        (id) => (
                          <SelectItem key={id} value={id}>
                            {zh
                              ? PROVIDER_PRESETS[id].labelZh
                              : PROVIDER_PRESETS[id].labelEn}
                          </SelectItem>
                        )
                      )}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <FieldDescription>
                  {t(
                    `对应服务端环境变量：${preset.envVar}（或通用 PLANNER_AI_API_KEY）`,
                    `Server env var: ${preset.envVar} (or fallback PLANNER_AI_API_KEY)`
                  )}
                </FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="ai-base-url">
                  {config.provider === "opencode"
                    ? t("OpenCode 网关 Base URL", "OpenCode Gateway Base URL")
                    : t("OpenAI 兼容 Base URL", "OpenAI-compatible Base URL")}
                </FieldLabel>
                <Input
                  id="ai-base-url"
                  value={config.baseUrl}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, baseUrl: e.target.value }))
                  }
                  placeholder={preset.baseUrl}
                  className="font-mono text-sm"
                />
                {config.provider === "opencode" && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Button
                      type="button"
                      size="xs"
                      variant={
                        config.baseUrl.replace(/\/+$/, "") ===
                        "https://opencode.ai/zen/v1"
                          ? "default"
                          : "outline"
                      }
                      onClick={() => {
                        setLiveModels([])
                        setModelQuery("")
                        setModelsError(null)
                        setConfig((prev) => ({
                          ...prev,
                          baseUrl: "https://opencode.ai/zen/v1",
                        }))
                      }}
                    >
                      {t("OpenCode Zen (按量)", "OpenCode Zen (Pay-as-you-go)")}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant={
                        config.baseUrl.replace(/\/+$/, "") ===
                        "https://opencode.ai/zen/go/v1"
                          ? "default"
                          : "outline"
                      }
                      onClick={() => {
                        setLiveModels([])
                        setModelQuery("")
                        setModelsError(null)
                        setConfig((prev) => ({
                          ...prev,
                          baseUrl: "https://opencode.ai/zen/go/v1",
                        }))
                      }}
                    >
                      {t("OpenCode Go (月付订阅)", "OpenCode Go (Monthly)")}
                    </Button>
                  </div>
                )}
                <FieldDescription>
                  {config.provider === "opencode"
                    ? t(
                        "后端按模型自动路由 OpenCode 协议（Chat Completions / Responses / Anthropic Messages / Gemini），兼容填写模型 ID 或 opencode/<id>。",
                        "Server auto-routes OpenCode protocols (Chat Completions / Responses / Anthropic Messages / Gemini); both <id> and opencode/<id> work."
                      )
                    : t(
                        "后端将请求 {Base URL}/chat/completions。",
                        "Server posts to {Base URL}/chat/completions."
                      )}
                </FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="ai-default-model">
                  {t("主力选题与口播模型", "Primary planning & script model")}
                </FieldLabel>
                <Input
                  id="ai-default-model"
                  value={config.defaultModel}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      defaultModel: e.target.value,
                    }))
                  }
                  placeholder="deepseek-v4.1-flash"
                  className="font-mono text-sm"
                />
                {preset.models.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {preset.models.map((m) => (
                      <Button
                        key={m.id}
                        type="button"
                        size="xs"
                        variant={
                          config.defaultModel === m.id ? "default" : "outline"
                        }
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            defaultModel: m.id,
                          }))
                        }
                        className="font-mono"
                      >
                        {m.id}
                      </Button>
                    ))}
                  </div>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="ai-fast-model">
                  {t("轻量快速模型（官网提取 / 一键改稿）", "Fast model (extraction & quick edits)")}
                </FieldLabel>
                <Input
                  id="ai-fast-model"
                  value={config.fastModel}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      fastModel: e.target.value,
                    }))
                  }
                  placeholder="deepseek-v4.1-flash"
                  className="font-mono text-sm"
                />
                {preset.fastModels && preset.fastModels.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {preset.fastModels.map((modelId) => (
                      <Button
                        key={modelId}
                        type="button"
                        size="xs"
                        variant={
                          config.fastModel === modelId ? "default" : "outline"
                        }
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            fastModel: modelId,
                          }))
                        }
                        className="font-mono"
                      >
                        {modelId}
                      </Button>
                    ))}
                  </div>
                )}
                <FieldDescription>
                  {t(
                    "建议使用 Flash / Mini 级小模型以降低延迟与单次费用。",
                    "Flash / Mini models are recommended for fast, low-cost extraction and edits."
                  )}
                </FieldDescription>
              </Field>
            </FieldGroup>

            {config.provider === "opencode" && (
              <div className="flex flex-col gap-3 rounded-xl border bg-muted/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-foreground">
                      {t("OpenCode 实时模型目录", "OpenCode live model catalog")}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t(
                        "从当前网关拉取全量可用模型、协议类型与官方参考单价（每百万 Token）。",
                        "Fetch live chat models, routed protocols, and reference prices per 1M tokens."
                      )}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={loadingModels}
                    onClick={() => void handleSyncOpenCodeModels()}
                  >
                    {loadingModels ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <RefreshCw data-icon="inline-start" aria-hidden="true" />
                    )}
                    {t("拉取 OpenCode 实时模型", "Sync live models")}
                  </Button>
                </div>

                {modelsError && (
                  <Alert variant="destructive">
                    <Globe aria-hidden="true" />
                    <AlertTitle>
                      {t("模型列表同步失败", "Failed to sync models")}
                    </AlertTitle>
                    <AlertDescription>{modelsError}</AlertDescription>
                  </Alert>
                )}

                {liveModels.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Input
                        value={modelQuery}
                        onChange={(e) => setModelQuery(e.target.value)}
                        placeholder={t(
                          "按模型 ID 或名称搜索...",
                          "Filter by model ID or name..."
                        )}
                        className="h-8 max-w-xs font-mono text-xs"
                      />
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {filteredLiveModels.length} / {liveModels.length}
                      </span>
                    </div>

                    <div className="flex max-h-60 flex-col divide-y overflow-y-auto rounded-lg border bg-background">
                      {filteredLiveModels.map((m) => {
                        const priceText = formatModelPrice(m)
                        return (
                          <div
                            key={m.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                          >
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-medium text-foreground">
                                {m.id}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {m.name}
                              </span>
                              <Badge
                                variant="outline"
                                className="font-mono text-[11px]"
                              >
                                {formatProtocolLabel(m.protocol)}
                              </Badge>
                              {priceText && (
                                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                                  {priceText}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="xs"
                                variant={
                                  config.defaultModel === m.id
                                    ? "default"
                                    : "outline"
                                }
                                onClick={() =>
                                  setConfig((prev) => ({
                                    ...prev,
                                    defaultModel: m.id,
                                  }))
                                }
                              >
                                {t("设为主力", "Set primary")}
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant={
                                  config.fastModel === m.id
                                    ? "default"
                                    : "outline"
                                }
                                onClick={() =>
                                  setConfig((prev) => ({
                                    ...prev,
                                    fastModel: m.id,
                                  }))
                                }
                              >
                                {t("设为轻量", "Set fast")}
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                      {filteredLiveModels.length === 0 && (
                        <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                          {t("没有匹配的模型", "No matching models")}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <Separator />

            <div className="flex items-center justify-between gap-3 rounded-xl border bg-muted/25 px-4 py-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  {t("启用 AI 内容策划", "Enable AI Content Planner")}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t(
                    "关闭后客户无法发起新的 AI 生成任务，已保存草稿不受影响。",
                    "Pauses new AI generation requests while preserving saved plans."
                  )}
                </span>
              </div>
              <Switch
                checked={config.enabled}
                onCheckedChange={(checked) =>
                  setConfig((prev) => ({ ...prev, enabled: checked }))
                }
                aria-label={t("启用 AI 内容策划", "Enable AI Content Planner")}
              />
            </div>

            <Separator />

            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-foreground">
                  {t("口播节奏与 Skill 约束", "Pacing & Skill constraints")}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {t("启用 Skill", "Enable Skill")}
                  </span>
                  <Switch
                    checked={skill.enabled}
                    onCheckedChange={(checked) =>
                      setSkill((prev) => ({ ...prev, enabled: checked }))
                    }
                    aria-label={t("启用 Skill 约束", "Enable Skill constraints")}
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="pacing-duration">
                    {t("默认时长 (秒)", "Default duration (s)")}
                  </FieldLabel>
                  <Input
                    id="pacing-duration"
                    type="number"
                    min={15}
                    max={120}
                    value={config.pacing.defaultDurationSec}
                    onChange={(e) =>
                      updatePacingField("defaultDurationSec", e.target.value)
                    }
                    className="font-mono text-sm tabular-nums"
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="pacing-en-min">
                    {t("英文语速 (WPM)", "English pace (WPM)")}
                  </FieldLabel>
                  <div className="flex items-center gap-2">
                    <Input
                      id="pacing-en-min"
                      type="number"
                      min={100}
                      max={260}
                      value={config.pacing.enWpmMin}
                      onChange={(e) => updatePacingField("enWpmMin", e.target.value)}
                      className="font-mono text-sm tabular-nums"
                      aria-label={t("英文最低语速", "English min WPM")}
                    />
                    <span className="text-xs text-muted-foreground">–</span>
                    <Input
                      id="pacing-en-max"
                      type="number"
                      min={110}
                      max={280}
                      value={config.pacing.enWpmMax}
                      onChange={(e) => updatePacingField("enWpmMax", e.target.value)}
                      className="font-mono text-sm tabular-nums"
                      aria-label={t("英文最高语速", "English max WPM")}
                    />
                  </div>
                </Field>

                <Field>
                  <FieldLabel htmlFor="pacing-zh-min">
                    {t("中文语速 (字/分)", "Chinese pace (CPM)")}
                  </FieldLabel>
                  <div className="flex items-center gap-2">
                    <Input
                      id="pacing-zh-min"
                      type="number"
                      min={150}
                      max={420}
                      value={config.pacing.zhCpmMin}
                      onChange={(e) => updatePacingField("zhCpmMin", e.target.value)}
                      className="font-mono text-sm tabular-nums"
                      aria-label={t("中文最低语速", "Chinese min CPM")}
                    />
                    <span className="text-xs text-muted-foreground">–</span>
                    <Input
                      id="pacing-zh-max"
                      type="number"
                      min={160}
                      max={460}
                      value={config.pacing.zhCpmMax}
                      onChange={(e) => updatePacingField("zhCpmMax", e.target.value)}
                      className="font-mono text-sm tabular-nums"
                      aria-label={t("中文最高语速", "Chinese max CPM")}
                    />
                  </div>
                </Field>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {skill.name} · ~{formatTokenEstimate(estimateTextTokens(skill.activePrompt))} tokens
                </span>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".md,.txt,.zip"
                    className="hidden"
                    onChange={(e) => void handleSkillUpload(e)}
                  />
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload data-icon="inline-start" aria-hidden="true" />
                    {t("上传 Skill", "Upload Skill")}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={handleResetDefaultSkill}
                  >
                    <RotateCcw data-icon="inline-start" aria-hidden="true" />
                    {t("恢复默认", "Reset")}
                  </Button>
                </div>
              </div>

              {skill.files.length > 1 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-muted/20 px-3 py-2">
                  {skill.files.map((item) => (
                    <label
                      key={item.path}
                      className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
                    >
                      <Checkbox
                        checked={item.selected}
                        onCheckedChange={(checked) =>
                          handleToggleSkillFile(item.path, Boolean(checked))
                        }
                      />
                      <span className="font-mono">{item.path}</span>
                      <span className="font-mono text-muted-foreground tabular-nums">
                        ~{formatTokenEstimate(item.estimatedTokens)}
                      </span>
                    </label>
                  ))}
                </div>
              )}

              <Textarea
                value={skill.activePrompt}
                onChange={(e) =>
                  setSkill((prev) => ({ ...prev, activePrompt: e.target.value }))
                }
                rows={8}
                placeholder={t(
                  "上传 .md / .txt / .zip 或直接编辑内容约束规则...",
                  "Upload .md / .txt / .zip or edit content constraints..."
                )}
                className="min-h-[160px] max-h-[300px] font-mono text-xs leading-relaxed"
              />

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  {t(
                    "一键改稿同步应用完整 Skill",
                    "Also apply full Skill on script rewrites"
                  )}
                </span>
                <Switch
                  checked={skill.applyToRewrite}
                  onCheckedChange={(checked) =>
                    setSkill((prev) => ({ ...prev, applyToRewrite: checked }))
                  }
                  aria-label={t(
                    "一键改稿同步应用完整 Skill",
                    "Apply full Skill on rewrites"
                  )}
                />
              </div>
            </div>

            {testResult && (
              <Alert variant={testResult.ok ? "default" : "destructive"}>
                {testResult.ok ? (
                  <CheckCircle2 aria-hidden="true" />
                ) : (
                  <Globe aria-hidden="true" />
                )}
                <AlertTitle>
                  {testResult.ok
                    ? t("连通性测试通过", "Connection test passed")
                    : t("连通性测试失败", "Connection test failed")}
                </AlertTitle>
                <AlertDescription>{testResult.message}</AlertDescription>
              </Alert>
            )}
          </CardContent>

          <CardFooter className="justify-between gap-3 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={testing || loading}
              onClick={() => void handleTestConnection()}
            >
              {testing ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Cpu data-icon="inline-start" aria-hidden="true" />
              )}
              {t("测试模型连通性", "Test connection")}
            </Button>

            <div className="flex items-center gap-2">
              {isLiveSupabase && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={loading}
                  onClick={() => void fetchConfig()}
                >
                  <RefreshCw data-icon="inline-start" aria-hidden="true" />
                  {t("刷新", "Refresh")}
                </Button>
              )}
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Save data-icon="inline-start" aria-hidden="true" />
                )}
                {t("保存配置", "Save settings")}
              </Button>
            </div>
          </CardFooter>
        </Card>
      </form>

      {/* Recent Usage Logs (Live Supabase) */}
      {recentUsage.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              {t("最近 AI 调用记录", "Recent AI usage logs")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("动作", "Action")}</TableHead>
                  <TableHead>{t("供应商 / 模型", "Provider / Model")}</TableHead>
                  <TableHead>{t("Token 消耗", "Tokens (in / out)")}</TableHead>
                  <TableHead>{t("耗时", "Latency")}</TableHead>
                  <TableHead>{t("状态", "Status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentUsage.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="font-mono text-xs">{log.action}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {log.provider} / {log.model}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {log.input_tokens} / {log.output_tokens}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {log.latency_ms}ms
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={log.status === "ok" ? "secondary" : "destructive"}
                        className="text-xs"
                      >
                        {log.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
