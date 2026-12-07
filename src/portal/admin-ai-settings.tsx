import { useEffect, useState, type FormEvent } from "react"
import {
  CheckCircle2,
  Cpu,
  Globe,
  RefreshCw,
  Save,
  SlidersHorizontal,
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
import { useDemo, usePortal } from "./demo"

export type PlannerAiProviderId =
  | "zhixin"
  | "gemini"
  | "openai"
  | "deepseek"
  | "custom"

export type PlannerAiSettingsState = {
  provider: PlannerAiProviderId
  baseUrl: string
  defaultModel: string
  fastModel: string
  enabled: boolean
  allowWebsiteFetch: boolean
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

const PROVIDER_PRESETS: Record<
  PlannerAiProviderId,
  {
    labelZh: string
    labelEn: string
    baseUrl: string
    envVar: string
    models: Array<{ id: string; noteZh: string; noteEn: string }>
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
}

function readLocalConfig(): PlannerAiSettingsState {
  try {
    const raw = localStorage.getItem(LOCAL_CONFIG_KEY)
    if (!raw) return DEFAULT_STATE
    return { ...DEFAULT_STATE, ...(JSON.parse(raw) as Partial<PlannerAiSettingsState>) }
  } catch {
    return DEFAULT_STATE
  }
}

async function getAccessToken(): Promise<string | null> {
  const client = getSupabaseClient()
  if (!client) return null
  const { data } = await client.auth.getSession()
  return data.session?.access_token ?? null
}

export function AdminAiSettingsView() {
  const { t, zh } = usePortal()
  const { isLiveSupabase } = useDemo()

  const [config, setConfig] = useState<PlannerAiSettingsState>(readLocalConfig)
  const [keyAvailability, setKeyAvailability] = useState<
    Record<PlannerAiProviderId, boolean>
  >({
    zhixin: false,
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
        keyAvailability?: Record<PlannerAiProviderId, boolean>
        recentUsage?: UsageLogRow[]
      }
      if (payload.config) setConfig(payload.config)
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
          keyAvailability?: Record<PlannerAiProviderId, boolean>
          recentUsage?: UsageLogRow[]
        }
        if (cancelled) return
        if (payload.config) setConfig(payload.config)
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
    setConfig((prev) => ({
      ...prev,
      provider: nextProvider,
      baseUrl: preset.baseUrl,
      defaultModel: preset.models[0]?.id ?? prev.defaultModel,
      fastModel: preset.models[0]?.id ?? prev.fastModel,
    }))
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
        }),
      })
      const data = (await res.json()) as {
        config?: PlannerAiSettingsState
        keyAvailability?: Record<PlannerAiProviderId, boolean>
        message?: string
      }
      if (!res.ok) {
        toast.error(data.message || t("保存失败", "Failed to save"))
        return
      }
      if (data.config) setConfig(data.config)
      if (data.keyAvailability) setKeyAvailability(data.keyAvailability)
      toast.success(t("AI 模型配置已保存", "AI model settings saved"))
    } catch {
      toast.error(t("保存失败，请检查网络", "Save failed. Check connection."))
    } finally {
      setSaving(false)
    }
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
                  {t("OpenAI 兼容 Base URL", "OpenAI-compatible Base URL")}
                </FieldLabel>
                <Input
                  id="ai-base-url"
                  value={config.baseUrl}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, baseUrl: e.target.value }))
                  }
                  placeholder="https://zx.token6688.com/v1"
                  className="font-mono text-sm"
                />
                <FieldDescription>
                  {t(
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
                <FieldDescription>
                  {t(
                    "建议使用 Flash / Mini 级小模型以降低延迟与单次费用。",
                    "Flash / Mini models are recommended for fast, low-cost extraction and edits."
                  )}
                </FieldDescription>
              </Field>
            </FieldGroup>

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
