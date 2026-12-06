import { useEffect, useState, type FormEvent } from "react"
import {
  CheckCircle2,
  Cpu,
  Globe,
  RefreshCw,
  Save,
  ShieldCheck,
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
      { id: "deepseek-v4-flash", noteZh: "极速高性价比（推荐）", noteEn: "Fast & low cost (Recommended)" },
      { id: "gm-3.8-flash", noteZh: "Flash 口播均衡", noteEn: "Balanced Flash copywriting" },
      { id: "gpt-5.4-mini", noteZh: "英文口播自然", noteEn: "Natural English scripts" },
      { id: "gemini-4-neon", noteZh: "强推理多语言", noteEn: "Stronger multilingual reasoning" },
    ],
  },
  gemini: {
    labelZh: "Google Gemini 官方直连",
    labelEn: "Google Gemini Official",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    envVar: "GEMINI_API_KEY",
    models: [
      { id: "gemini-2.5-flash", noteZh: "主力推荐 · 快且稳定", noteEn: "Recommended · Fast & reliable" },
      { id: "gemini-2.5-flash-lite", noteZh: "超低成本 · 适合改稿提取", noteEn: "Ultra low cost · Fast edits" },
    ],
  },
  openai: {
    labelZh: "OpenAI 官方直连",
    labelEn: "OpenAI Official",
    baseUrl: "https://api.openai.com/v1",
    envVar: "OPENAI_API_KEY",
    models: [
      { id: "gpt-4.1-mini", noteZh: "美式英语口播推荐", noteEn: "Recommended for US English" },
      { id: "gpt-4o-mini", noteZh: "经济稳定", noteEn: "Cost-effective & stable" },
    ],
  },
  deepseek: {
    labelZh: "DeepSeek 官方直连",
    labelEn: "DeepSeek Official",
    baseUrl: "https://api.deepseek.com/v1",
    envVar: "DEEPSEEK_API_KEY",
    models: [
      { id: "deepseek-chat", noteZh: "中文口播高性价比", noteEn: "High value for Chinese scripts" },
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

const MODEL_COST_BENCHMARKS = [
  {
    tierZh: "超低成本 Flash-Lite / DeepSeek",
    tierEn: "Ultra-budget Flash-Lite / DeepSeek",
    models: "gemini-2.5-flash-lite / deepseek-chat",
    unitPrice: "$0.10–$0.27 in · $0.40–$1.10 out / 1M",
    perBatch: "~$0.001–$0.003 (¥0.01–¥0.02)",
    recommendationZh: "官网提取、一键改稿首选",
    recommendationEn: "Best for extraction & quick edits",
  },
  {
    tierZh: "均衡主力 Flash / Mini（推荐）",
    tierEn: "Balanced Flash / Mini (Recommended)",
    models: "gemini-2.5-flash / gpt-4.1-mini / gpt-4o-mini",
    unitPrice: "$0.15–$0.40 in · $0.60–$2.50 out / 1M",
    perBatch: "~$0.002–$0.007 (¥0.015–¥0.05)",
    recommendationZh: "官方直连稳定、口播自然，成本可忽略",
    recommendationEn: "Official SLA, natural speech, negligible cost",
  },
  {
    tierZh: "中转站（如智信 AIGC）",
    tierEn: "Relay gateway (e.g. Zhixin AIGC)",
    models: "deepseek-v4-flash / gm-3.8-flash / gpt-5.4-mini",
    unitPrice: "按实时渠道估价计费",
    perBatch: "接近或略低于官方价",
    recommendationZh: "适合测试联调；生产建议保留官方直连兜底",
    recommendationEn: "Good for testing; keep official fallback for prod",
  },
  {
    tierZh: "旗舰大模型（不推荐日常写稿）",
    tierEn: "Flagship models (Overkill for scripts)",
    models: "GPT-5 / Claude Sonnet / Gemini Pro",
    unitPrice: "$1.25–$3.00 in · $10–$15 out / 1M",
    perBatch: "~$0.03–$0.05 (¥0.20–¥0.40)",
    recommendationZh: "贵 10–30 倍且延迟更高，写口播无必要",
    recommendationEn: "10–30x pricier and slower without clear gain",
  },
] as const

const DEFAULT_STATE: PlannerAiSettingsState = {
  provider: "zhixin",
  baseUrl: PROVIDER_PRESETS.zhixin.baseUrl,
  defaultModel: "deepseek-v4-flash",
  fastModel: "deepseek-v4-flash",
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
    if (!isLiveSupabase) {
      setConfig(readLocalConfig())
      return
    }
    setLoading(true)
    try {
      const token = await getAccessToken()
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
    if (!isLiveSupabase) return
    let cancelled = false
    void (async () => {
      try {
        const token = await getAccessToken()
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
      if (isLiveSupabase) {
        const token = await getAccessToken()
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
          message?: string
        }
        if (!res.ok) {
          toast.error(data.message || t("保存失败", "Failed to save"))
          return
        }
        if (data.config) setConfig(data.config)
      }
      toast.success(t("AI 模型配置已保存", "AI model settings saved"))
    } catch {
      toast.error(t("保存失败，请检查网络", "Save failed. Check connection."))
    } finally {
      setSaving(false)
    }
  }

  async function handleTestConnection() {
    if (!isLiveSupabase) {
      setTestResult({
        ok: true,
        message: t(
          "当前为本地演示模式，部署到测试/生产环境并配置服务端 API Key 后即可发起真实连通性测试。",
          "Local demo mode active. Configure the server API key in staging/production to run a live ping."
        ),
      })
      return
    }
    setTesting(true)
    setTestResult(null)
    try {
      const token = await getAccessToken()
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
          model: config.fastModel || config.defaultModel,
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
      void fetchConfig()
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
      <Alert>
        <ShieldCheck aria-hidden="true" />
        <AlertTitle>
          {t("统一 OpenAI 兼容协议 · 密钥仅存服务端", "OpenAI-compatible routing · Keys stay server-side")}
        </AlertTitle>
        <AlertDescription>
          {t(
            "在此切换中转站（智信 AIGC）或官方直连（Gemini / OpenAI / DeepSeek）与 Flash 模型，无需改代码。API Key 统一在 Vercel 环境变量中配置，前端不保存任何密钥。",
            "Switch between relay gateways and official providers (Gemini / OpenAI / DeepSeek) without code changes. API keys are read strictly from server environment variables."
          )}
        </AlertDescription>
      </Alert>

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
                  placeholder="deepseek-v4-flash"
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
                  placeholder="deepseek-v4-flash"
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

            <div className="grid gap-4 sm:grid-cols-2">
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

              <div className="flex items-center justify-between gap-3 rounded-xl border bg-muted/25 px-4 py-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">
                    {t("允许后端抓取客户官网", "Allow public website reading")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t(
                      "已内置 SSRF 内网地址拦截；关闭后客户仅走手动描述建档。",
                      "SSRF-protected public fetch; disable to require manual business description."
                    )}
                  </span>
                </div>
                <Switch
                  checked={config.allowWebsiteFetch}
                  onCheckedChange={(checked) =>
                    setConfig((prev) => ({
                      ...prev,
                      allowWebsiteFetch: checked,
                    }))
                  }
                  aria-label={t("允许后端抓取客户官网", "Allow public website reading")}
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

      {/* Model Cost Comparison Reference Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            {t(
              "主流模型成本参考（按单次生成 4 篇 60 秒口播稿估算）",
              "Model cost benchmark (per 4-script batch, ~3k in / 2.5k out tokens)"
            )}
          </CardTitle>
          <CardDescription>
            {t(
              "写短视频口播文案属于轻量结构化生成任务，优先选用 Flash / Mini 级小模型，官方直连单次仅需几分钱且稳定性更高。",
              "Short-video spoken scripts work best on Flash / Mini models—fast, natural, and under a cent per batch on official APIs."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("档位", "Tier")}</TableHead>
                <TableHead>{t("代表模型", "Models")}</TableHead>
                <TableHead>{t("参考单价", "Reference rate")}</TableHead>
                <TableHead>{t("单次 4 篇估算", "Est. per batch")}</TableHead>
                <TableHead>{t("适用建议", "Recommendation")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {MODEL_COST_BENCHMARKS.map((row) => (
                <TableRow key={row.models}>
                  <TableCell className="font-medium">
                    {zh ? row.tierZh : row.tierEn}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {row.models}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.unitPrice}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs font-semibold tabular-nums">
                    {row.perBatch}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {zh ? row.recommendationZh : row.recommendationEn}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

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
