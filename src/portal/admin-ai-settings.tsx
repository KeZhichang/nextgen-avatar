import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import {
  AlertCircle,
  Check,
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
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
import { useDemo, usePortal, useTeamAuth } from "./demo"
import { DataPagination } from "./layout"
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

type PacingInputMap = Record<keyof PlannerPacingConfig, string>

function toPacingInputs(pacing: PlannerPacingConfig): PacingInputMap {
  return {
    defaultDurationSec: String(pacing.defaultDurationSec),
    enWpmMin: String(pacing.enWpmMin),
    enWpmMax: String(pacing.enWpmMax),
    zhCpmMin: String(pacing.zhCpmMin),
    zhCpmMax: String(pacing.zhCpmMax),
  }
}

function serializeSettingsSnapshot(
  config: PlannerAiSettingsState,
  skill: PlannerSkillConfig
): string {
  return JSON.stringify({
    config: {
      provider: config.provider,
      baseUrl: config.baseUrl,
      defaultModel: config.defaultModel,
      fastModel: config.fastModel,
      enabled: config.enabled,
      allowWebsiteFetch: config.allowWebsiteFetch,
      pacing: config.pacing,
    },
    skill: {
      enabled: skill.enabled,
      applyToRewrite: skill.applyToRewrite,
      name: skill.name,
      sourceType: skill.sourceType,
      files: skill.files,
      activePrompt: skill.activePrompt,
    },
  })
}

function formatSavedTime(iso: string | null | undefined, zh: boolean): string {
  if (!iso) return ""
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ""
  const d = new Date(ts)
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  const hh = String(d.getHours()).padStart(2, "0")
  const mi = String(d.getMinutes()).padStart(2, "0")
  return zh ? `${mm}月${dd}日 ${hh}:${mi}` : `${mm}/${dd} ${hh}:${mi}`
}

function settingsLoadErrorMessage(code: string | undefined, zh: boolean): string {
  if (code === "settings_storage_unavailable") {
    return zh
      ? "服务端未读取到当前环境的 Supabase service-role 密钥，请检查配置并重启服务。页面显示的可能是本地缓存。"
      : "The server could not read a Supabase service-role key for this environment. Check the configuration and restart the server. Displayed values may be cached."
  }
  return zh
    ? "无法读取服务端配置，请检查数据库连接和迁移状态。页面显示的可能是本地缓存。"
    : "Could not load server settings. Check database connectivity and migrations; displayed values may be cached."
}

export function AdminAiSettingsView() {
  const { t, zh } = usePortal()
  const { isLiveSupabase } = useDemo()
  const { member } = useTeamAuth()

  const isReadOnly =
    isLiveSupabase && Boolean(member && member.roleId !== "admin")

  const [config, setConfig] = useState<PlannerAiSettingsState>(readLocalConfig)
  const [pacingInputs, setPacingInputs] = useState<PacingInputMap>(() =>
    toPacingInputs(readLocalConfig().pacing)
  )
  const [skill, setSkill] = useState<PlannerSkillConfig>(readLocalSkill)
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    serializeSettingsSnapshot(readLocalConfig(), readLocalSkill())
  )
  const [defaultSkillPrompt, setDefaultSkillPrompt] = useState("")
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const dirtyRef = useRef(false)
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
  const [usagePage, setUsagePage] = useState(1)
  const [usagePageSize, setUsagePageSize] = useState(10)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [storageMode, setStorageMode] = useState<"memory" | null>(null)
  const [refreshConfirmOpen, setRefreshConfirmOpen] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    ok: boolean
    message: string
  } | null>(null)
  const [liveModels, setLiveModels] = useState<OpenCodeCatalogModel[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [modelQuery, setModelQuery] = useState("")
  const [modelsError, setModelsError] = useState<string | null>(null)

  const currentSnapshot = serializeSettingsSnapshot(config, skill)
  const hasPacingInputDiff =
    JSON.stringify(pacingInputs) !==
    JSON.stringify(toPacingInputs(config.pacing))
  const isDirty = currentSnapshot !== savedSnapshot || hasPacingInputDiff

  useEffect(() => {
    dirtyRef.current = isDirty
  }, [isDirty])

  useEffect(() => {
    if (!justSaved) return
    const timer = window.setTimeout(() => setJustSaved(false), 2500)
    return () => window.clearTimeout(timer)
  }, [justSaved])

  async function performFetchConfig() {
    setLoading(true)
    setLoadError(null)
    setSaveError(null)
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
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { code?: string }
        const errMsg = settingsLoadErrorMessage(data.code, zh)
        setLoadError(errMsg)
        toast.error(errMsg)
        return
      }
      const payload = (await res.json()) as {
        config?: PlannerAiSettingsState
        skill?: PlannerSkillConfig
        defaultSkillPrompt?: string
        keyAvailability?: Record<PlannerAiProviderId, boolean>
        recentUsage?: UsageLogRow[]
        storageMode?: "memory"
      }
      setStorageMode(payload.storageMode === "memory" ? "memory" : null)
      const nextConfig: PlannerAiSettingsState = payload.config
        ? {
            ...DEFAULT_STATE,
            ...payload.config,
            pacing: { ...DEFAULT_PLANNER_PACING, ...payload.config.pacing },
          }
        : config
      const nextSkill: PlannerSkillConfig = payload.skill
        ? {
            ...DEFAULT_SKILL_STATE,
            ...payload.skill,
            files: Array.isArray(payload.skill.files) ? payload.skill.files : [],
          }
        : skill
      if (payload.config) {
        setConfig(nextConfig)
        setPacingInputs(toPacingInputs(nextConfig.pacing))
      }
      if (payload.skill) {
        setSkill(nextSkill)
      }
      setSavedSnapshot(serializeSettingsSnapshot(nextConfig, nextSkill))
      setJustSaved(false)
      if (typeof payload.defaultSkillPrompt === "string") {
        setDefaultSkillPrompt(payload.defaultSkillPrompt)
      }
      if (payload.keyAvailability) setKeyAvailability(payload.keyAvailability)
      if (Array.isArray(payload.recentUsage)) setRecentUsage(payload.recentUsage)
      toast.success(t("已同步最新配置", "Synced latest settings"))
    } catch {
      const errMsg = t("网络异常，无法读取服务端配置。", "Network error fetching settings.")
      setLoadError(errMsg)
      toast.error(errMsg)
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
        if (cancelled) return
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { code?: string }
          if (!cancelled) setLoadError(settingsLoadErrorMessage(data.code, zh))
          return
        }
        const payload = (await res.json()) as {
          config?: PlannerAiSettingsState
          skill?: PlannerSkillConfig
          defaultSkillPrompt?: string
          keyAvailability?: Record<PlannerAiProviderId, boolean>
          recentUsage?: UsageLogRow[]
          storageMode?: "memory"
        }
        if (cancelled) return
        setLoadError(null)
        setStorageMode(payload.storageMode === "memory" ? "memory" : null)
        if (typeof payload.defaultSkillPrompt === "string") {
          setDefaultSkillPrompt(payload.defaultSkillPrompt)
        }
        if (payload.keyAvailability) setKeyAvailability(payload.keyAvailability)
        if (Array.isArray(payload.recentUsage)) setRecentUsage(payload.recentUsage)

        // Never overwrite unsaved edits if the user started typing before initial fetch settled
        if (dirtyRef.current) return

        const nextConfig = payload.config
          ? {
              ...DEFAULT_STATE,
              ...payload.config,
              pacing: { ...DEFAULT_PLANNER_PACING, ...payload.config.pacing },
            }
          : null
        const nextSkill = payload.skill
          ? {
              ...DEFAULT_SKILL_STATE,
              ...payload.skill,
              files: Array.isArray(payload.skill.files)
                ? payload.skill.files
                : [],
            }
          : null

        if (nextConfig) {
          setConfig(nextConfig)
          setPacingInputs(toPacingInputs(nextConfig.pacing))
        }
        if (nextSkill) {
          setSkill(nextSkill)
        }
        if (nextConfig || nextSkill) {
          setSavedSnapshot(
            serializeSettingsSnapshot(
              nextConfig ?? DEFAULT_STATE,
              nextSkill ?? DEFAULT_SKILL_STATE
            )
          )
        }
      } catch {
        if (!cancelled) {
          setLoadError(zh ? "无法读取服务端配置，页面显示的可能是本地缓存。" : "Could not load server settings; displayed values may be cached.")
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isLiveSupabase, zh])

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

  function focusFieldById(id: string) {
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" })
      el.focus()
    }
  }

  function reportValidationError(message: string, fieldId?: string) {
    setSaveError(message)
    toast.error(message)
    if (fieldId) focusFieldById(fieldId)
  }

  function parsePacingField(
    raw: string,
    label: string,
    min: number,
    max: number,
    fieldId: string
  ): number | null {
    const trimmed = raw.trim()
    if (!trimmed) {
      reportValidationError(
        t(`请填写${label}（范围 ${min}–${max}）`, `${label} is required (${min}–${max})`),
        fieldId
      )
      return null
    }
    const parsed = Math.round(Number(trimmed))
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
      reportValidationError(
        t(
          `${label}需在 ${min}–${max} 之间`,
          `${label} must be between ${min} and ${max}`
        ),
        fieldId
      )
      return null
    }
    return parsed
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    setSaveError(null)
    setJustSaved(false)

    if (isReadOnly) {
      reportValidationError(
        t(
          "当前账号角色仅可查看配置，修改并保存需要管理员权限。",
          "Only administrators can modify and save AI & Skill settings."
        )
      )
      return
    }
    if (!config.baseUrl.trim().startsWith("https://")) {
      reportValidationError(
        t("Base URL 必须以 https:// 开头", "Base URL must start with https://"),
        "ai-base-url"
      )
      return
    }
    if (!config.defaultModel.trim()) {
      reportValidationError(
        t("请填写主力选题与口播模型 ID", "Primary model ID is required"),
        "ai-default-model"
      )
      return
    }

    const defaultDurationSec = parsePacingField(
      pacingInputs.defaultDurationSec,
      t("默认时长", "Default duration"),
      15,
      120,
      "pacing-duration"
    )
    if (defaultDurationSec === null) return

    const enWpmMin = parsePacingField(
      pacingInputs.enWpmMin,
      t("英文最低语速", "English min WPM"),
      100,
      260,
      "pacing-en-min"
    )
    if (enWpmMin === null) return

    const enWpmMax = parsePacingField(
      pacingInputs.enWpmMax,
      t("英文最高语速", "English max WPM"),
      110,
      280,
      "pacing-en-max"
    )
    if (enWpmMax === null) return

    if (enWpmMin > enWpmMax) {
      reportValidationError(
        t(
          "英文最低语速不能大于最高语速",
          "English minimum WPM cannot exceed maximum WPM"
        ),
        "pacing-en-min"
      )
      return
    }

    const zhCpmMin = parsePacingField(
      pacingInputs.zhCpmMin,
      t("中文最低语速", "Chinese min CPM"),
      150,
      420,
      "pacing-zh-min"
    )
    if (zhCpmMin === null) return

    const zhCpmMax = parsePacingField(
      pacingInputs.zhCpmMax,
      t("中文最高语速", "Chinese max CPM"),
      160,
      460,
      "pacing-zh-max"
    )
    if (zhCpmMax === null) return

    if (zhCpmMin > zhCpmMax) {
      reportValidationError(
        t(
          "中文最低语速不能大于最高语速",
          "Chinese minimum CPM cannot exceed maximum CPM"
        ),
        "pacing-zh-min"
      )
      return
    }

    if (skill.enabled && !skill.activePrompt.trim()) {
      reportValidationError(
        t(
          "已启用 Skill 约束时规则内容不能为空；如需停用请关闭右上角「启用 Skill」开关。",
          "Skill prompt cannot be empty while Skill is enabled. Disable the Skill switch to turn it off."
        ),
        "planner-skill-prompt"
      )
      return
    }

    const nextPacing: PlannerPacingConfig = {
      defaultDurationSec,
      enWpmMin,
      enWpmMax,
      zhCpmMin,
      zhCpmMax,
    }
    const nextConfigPayload: PlannerAiSettingsState = {
      ...config,
      baseUrl: config.baseUrl.trim(),
      defaultModel: config.defaultModel.trim(),
      fastModel: (config.fastModel || config.defaultModel).trim(),
      pacing: nextPacing,
    }

    setSaving(true)
    try {
      const token = isLiveSupabase ? await getAccessToken() : null
      const res = await fetch("/api/content-planner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "save_config",
          ...nextConfigPayload,
          skill,
        }),
      })
      const data = (await res.json()) as {
        config?: PlannerAiSettingsState
        skill?: PlannerSkillConfig
        keyAvailability?: Record<PlannerAiProviderId, boolean>
        storageMode?: "memory"
        code?: string
        message?: string
      }
      if (!res.ok) {
        const msg =
          res.status === 403
            ? t(
                "权限不足：仅管理员账号可以保存 AI 与 Skill 配置。",
                "Permission denied: only administrators can save settings."
              )
            : data.code === "skill_save_failed"
              ? t("模型参数已保存，但 Skill 保存失败。请检查数据库连接和迁移状态后重试。", "Model settings were saved, but the Skill failed to save. Check database connectivity and migrations, then retry.")
              : data.code === "settings_storage_unavailable"
                ? t("服务端未读取到当前环境的 Supabase service-role 密钥，请检查配置并重启服务。", "The server could not read a Supabase service-role key for this environment. Check the configuration and restart the server.")
              : data.code === "settings_save_failed" || data.code === "settings_read_failed"
                ? t("配置未完整保存，请检查数据库连接和迁移状态后重试。", "Settings were not fully saved. Check database connectivity and migrations, then retry.")
                : data.message || t("保存失败，请检查配置后重试", "Failed to save settings")
        setSaveError(msg)
        toast.error(msg)
        return
      }

      const savedConfig: PlannerAiSettingsState = data.config
        ? {
            ...DEFAULT_STATE,
            ...data.config,
            pacing: { ...DEFAULT_PLANNER_PACING, ...data.config.pacing },
          }
        : nextConfigPayload
      const savedSkill: PlannerSkillConfig = data.skill
        ? {
            ...DEFAULT_SKILL_STATE,
            ...data.skill,
            files: Array.isArray(data.skill.files) ? data.skill.files : [],
          }
        : skill

      localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(savedConfig))
      localStorage.setItem(LOCAL_SKILL_KEY, JSON.stringify(savedSkill))

      setConfig(savedConfig)
      setPacingInputs(toPacingInputs(savedConfig.pacing))
      setSkill(savedSkill)
      setSavedSnapshot(serializeSettingsSnapshot(savedConfig, savedSkill))
      setLoadError(null)
      setJustSaved(true)
      if (data.keyAvailability) setKeyAvailability(data.keyAvailability)
      setStorageMode(data.storageMode === "memory" ? "memory" : null)
      if (data.storageMode === "memory") {
        const warnMsg = t(
          "当前为本地内存模式，配置不会保存到数据库，服务重启后会重置。",
          "Local memory mode: settings are not saved to the database and reset when the server restarts."
        )
        toast.warning(warnMsg)
      } else {
        toast.success(t("AI 模型与 Skill 配置已保存", "AI & Skill settings saved"))
      }
    } catch {
      const msg = t("保存失败，请检查网络连接", "Save failed. Check connection.")
      setSaveError(msg)
      toast.error(msg)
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
    setSaveError(null)
    setPacingInputs((prev) => ({ ...prev, [key]: raw }))
    if (!raw.trim()) return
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
      <form onSubmit={(e) => void handleSave(e)} noValidate>
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base font-semibold">
                {t("AI 内容策划模型配置", "AI Content Planner Model Routing")}
              </CardTitle>
              {isDirty && (
                <Badge
                  variant="outline"
                  className="border-amber-300 bg-amber-50 text-xs text-amber-900"
                >
                  {t("有未保存更改", "Unsaved changes")}
                </Badge>
              )}
            </div>
            <CardAction>
              <Badge variant={currentKeyReady ? "secondary" : "outline"} className="font-mono text-xs">
                {currentKeyReady
                  ? t(`服务端已配置 ${preset.envVar}`, `${preset.envVar} configured`)
                  : t(`待配置 ${preset.envVar}`, `Set ${preset.envVar} on server`)}
              </Badge>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-col gap-6">
            {isReadOnly && (
              <Alert>
                <AlertCircle aria-hidden="true" />
                <AlertTitle>
                  {t("当前为只读预览", "Read-only access")}
                </AlertTitle>
                <AlertDescription>
                  {t(
                    "您当前登录的团队角色没有修改权限，仅管理员账号可以编辑并保存 AI 模型与 Skill 配置。",
                    "Your current team role can inspect settings, but administrator access is required to save changes."
                  )}
                </AlertDescription>
              </Alert>
            )}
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
                        "自动路由协议，兼容 <id> 或 opencode/<id>。",
                        "Auto-routes protocols; accepts <id> or opencode/<id>."
                      )
                    : t(
                        "请求 {Base URL}/chat/completions。",
                        "Posts to {Base URL}/chat/completions."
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
                  {t("轻量快速模型", "Fast model")}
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
                  {t("关闭后暂停客户新生成", "Pauses new client generations")}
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
                    disabled={isReadOnly}
                    value={pacingInputs.defaultDurationSec}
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
                      disabled={isReadOnly}
                      value={pacingInputs.enWpmMin}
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
                      disabled={isReadOnly}
                      value={pacingInputs.enWpmMax}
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
                      disabled={isReadOnly}
                      value={pacingInputs.zhCpmMin}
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
                      disabled={isReadOnly}
                      value={pacingInputs.zhCpmMax}
                      onChange={(e) => updatePacingField("zhCpmMax", e.target.value)}
                      className="font-mono text-sm tabular-nums"
                      aria-label={t("中文最高语速", "Chinese max CPM")}
                    />
                  </div>
                </Field>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {skill.name} · ~{formatTokenEstimate(estimateTextTokens(skill.activePrompt))} tokens
                  </span>
                  <Badge variant="outline" className="text-[11px]">
                    {skill.sourceType === "builtin"
                      ? t("内置默认", "Built-in")
                      : t("已自定义", "Customized")}
                  </Badge>
                  {!skill.enabled && (
                    <Badge variant="secondary" className="text-[11px]">
                      {t("当前已停用", "Disabled")}
                    </Badge>
                  )}
                </div>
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
                    disabled={isReadOnly}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload data-icon="inline-start" aria-hidden="true" />
                    {t("上传 Skill", "Upload Skill")}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={isReadOnly}
                    onClick={handleResetDefaultSkill}
                  >
                    <RotateCcw data-icon="inline-start" aria-hidden="true" />
                    {t("恢复默认", "Reset")}
                  </Button>
                </div>
              </div>

              {skill.files.length > 1 && (
                <div className="flex flex-col gap-1.5 rounded-lg border bg-muted/20 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {skill.files.map((item) => (
                      <label
                        key={item.path}
                        className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
                      >
                        <Checkbox
                          disabled={isReadOnly}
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
                  <span className="text-[11px] text-muted-foreground">
                    {t(
                      "勾选或取消文件会按所选文件重新拼接下方规则文本。",
                      "Toggling files rebuilds the rule text below."
                    )}
                  </span>
                </div>
              )}

              <Field>
                <FieldLabel htmlFor="planner-skill-prompt">
                  {t("Skill 规则（可直接编辑）", "Skill rules (editable)")}
                </FieldLabel>
                <Textarea
                  id="planner-skill-prompt"
                  disabled={isReadOnly}
                  value={skill.activePrompt}
                  onChange={(e) => {
                    const nextPrompt = e.target.value
                    setSaveError(null)
                    setSkill((prev) => ({
                      ...prev,
                      sourceType:
                        prev.sourceType === "builtin"
                          ? "markdown"
                          : prev.sourceType,
                      activePrompt: nextPrompt,
                    }))
                  }}
                  rows={8}
                  placeholder={t(
                    "上传 .md / .txt / .zip 或直接在此编辑…",
                    "Upload .md / .txt / .zip or edit directly…"
                  )}
                  className="min-h-[160px] max-h-[320px] font-mono text-xs leading-relaxed"
                />
              </Field>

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

            {loadError && (
              <Alert variant="destructive">
                <AlertCircle aria-hidden="true" />
                <AlertTitle>{t("未能读取配置", "Could not load settings")}</AlertTitle>
                <AlertDescription>{loadError}</AlertDescription>
              </Alert>
            )}

            {saveError && (
              <Alert variant="destructive">
                <AlertCircle aria-hidden="true" />
                <AlertTitle>{t("未能保存配置", "Save blocked")}</AlertTitle>
                <AlertDescription>{saveError}</AlertDescription>
              </Alert>
            )}

            {storageMode === "memory" && (
              <Alert>
                <AlertCircle aria-hidden="true" />
                <AlertTitle>{t("本地演示模式", "Local demo mode")}</AlertTitle>
                <AlertDescription>{t("配置不会保存到数据库，服务重启后会重置。", "Settings are not saved to the database and reset when the server restarts.")}</AlertDescription>
              </Alert>
            )}
          </CardContent>

          <CardFooter className="sticky bottom-0 z-10 flex-wrap justify-between gap-3 rounded-b-xl border-t bg-card/95 pt-4 backdrop-blur-xs">
            <div className="flex flex-wrap items-center gap-3">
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
              <span className="text-xs text-muted-foreground">
                {isDirty ? (
                  <span className="font-medium text-amber-800">
                    {t("有未保存修改", "Unsaved changes")}
                  </span>
                ) : config.updatedAt ? (
                  t(
                    `已同步 · 上次保存：${formatSavedTime(config.updatedAt, zh)}${config.updatedBy ? ` (${config.updatedBy})` : ""}`,
                    `Synced · Last saved ${formatSavedTime(config.updatedAt, zh)}${config.updatedBy ? ` by ${config.updatedBy}` : ""}`
                  )
                ) : (
                  t("当前配置已同步", "Settings up to date")
                )}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {isLiveSupabase && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={loading}
                  onClick={() => {
                    if (isDirty) {
                      setRefreshConfirmOpen(true)
                      return
                    }
                    void performFetchConfig()
                  }}
                >
                  <RefreshCw data-icon="inline-start" aria-hidden="true" />
                  {t("刷新", "Refresh")}
                </Button>
              )}
              <Button type="submit" disabled={saving || isReadOnly}>
                {saving ? (
                  <Spinner data-icon="inline-start" />
                ) : justSaved && !isDirty ? (
                  <Check data-icon="inline-start" aria-hidden="true" />
                ) : (
                  <Save data-icon="inline-start" aria-hidden="true" />
                )}
                {justSaved && !isDirty
                  ? t("已保存", "Saved")
                  : isDirty
                    ? t("保存配置 *", "Save settings *")
                    : t("保存配置", "Save settings")}
              </Button>
            </div>
          </CardFooter>
        </Card>
      </form>

      <AlertDialog open={refreshConfirmOpen} onOpenChange={setRefreshConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("放弃未保存的更改并刷新？", "Discard unsaved changes and refresh?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "当前表单中还有尚未保存的模型或 Skill 修改。刷新将从服务端重新读取配置并覆盖当前未保存内容。",
                "You have unsaved edits to the model or Skill settings. Refreshing will overwrite them with the saved server values."
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("继续编辑", "Keep editing")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setRefreshConfirmOpen(false)
                void performFetchConfig()
              }}
            >
              {t("确认刷新并丢弃", "Discard & Refresh")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Recent Usage Logs (Live Supabase) */}
      {recentUsage.length > 0 && (() => {
        const usageTotalPages = Math.max(1, Math.ceil(recentUsage.length / usagePageSize))
        const safeUsagePage = Math.min(Math.max(1, usagePage), usageTotalPages)
        const pagedUsage = recentUsage.slice(
          (safeUsagePage - 1) * usagePageSize,
          safeUsagePage * usagePageSize
        )
        return (
          <Card className="gap-0 overflow-hidden py-0 shadow-xs">
            <CardHeader className="border-b px-6 py-4">
              <CardTitle className="flex items-center gap-2 text-base font-semibold">
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                {t("最近 AI 调用记录", "Recent AI usage logs")}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-6">{t("动作", "Action")}</TableHead>
                    <TableHead>{t("供应商 / 模型", "Provider / Model")}</TableHead>
                    <TableHead>{t("Token 消耗", "Tokens (in / out)")}</TableHead>
                    <TableHead>{t("耗时", "Latency")}</TableHead>
                    <TableHead className="px-6">{t("状态", "Status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedUsage.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="px-6 font-mono text-xs">{log.action}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {log.provider} / {log.model}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {log.input_tokens} / {log.output_tokens}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {log.latency_ms}ms
                      </TableCell>
                      <TableCell className="px-6">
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
              <DataPagination
                page={safeUsagePage}
                pageSize={usagePageSize}
                total={recentUsage.length}
                onPageChange={setUsagePage}
                onPageSizeChange={(nextSize) => {
                  setUsagePageSize(nextSize)
                  setUsagePage(1)
                }}
              />
            </CardContent>
          </Card>
        )
      })()}
    </div>
  )
}
