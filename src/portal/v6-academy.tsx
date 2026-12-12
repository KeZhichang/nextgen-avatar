import { useEffect, useId, useMemo, useState } from "react"
import { LayoutGroup, motion, useReducedMotion } from "motion/react"
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  FileText,
  Film,
  Layers,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { usePortal } from "./demo"
import { DataPagination } from "./layout"
import {
  AppMorphIcon,
  statusMorphSpring,
  v6CopyMorphIcons,
  v6ExpandMorphIcons,
} from "./morph-icons"
import { clearScriptHandoff, saveScriptHandoff } from "./script-handoff"
import { V6CreateWizardDialog } from "./v6-create"
import { useV6Studio } from "./v6-store"
import { v6SpringTransition } from "./v6-types"

export type V6IndustryOption = {
  id: string
  zh: string
  en: string
}

export const V6_INDUSTRIES: readonly V6IndustryOption[] = [
  { id: "real_estate", zh: "房地产与置业顾问", en: "Real Estate & Mortgage" },
  { id: "finance", zh: "金融与财富管理", en: "Finance & Wealth Management" },
  { id: "legal", zh: "法律与移民顾问", en: "Legal & Immigration" },
  { id: "healthcare", zh: "医疗、牙科与健康", en: "Healthcare & Wellness" },
  { id: "ecommerce", zh: "电商与消费品牌", en: "E-Commerce & Consumer Brands" },
  { id: "saas_tech", zh: "SaaS、科技与创始人", en: "Tech, SaaS & Founders" },
  { id: "education", zh: "咨询、培训与教育", en: "Coaching & Consulting" },
  { id: "other", zh: "其他行业", en: "Other" },
] as const

export type V6AcademyPreset = {
  id: string
  industryId: string
  style: "presenter" | "cinematic"
  durationSeconds: number
  aspectRatio: "9:16" | "16:9" | "1:1"
  coverImage: string
  previewVideo: string
  titleZh: string
  titleEn: string
  summaryZh: string
  summaryEn: string
  outlineZh: string
  outlineEn: string
}

export const V6_ACADEMY_PRESETS: readonly V6AcademyPreset[] = [
  {
    id: "preset-re-rates",
    industryId: "real_estate",
    style: "presenter",
    durationSeconds: 60,
    aspectRatio: "9:16",
    coverImage: "/portal-media/review.jpg",
    previewVideo: "/marketing/assets/media/6a985fcdcf28d63365089e91.mp4",
    titleZh: "利率波动期，买家最容易错过的 3 个谈判窗口",
    titleEn: "3 Negotiation Windows Homebuyers Miss When Rates Shift",
    summaryZh: "标准口播 · 适合地产经纪日常市场观点输出与私信引流。",
    summaryEn: "Standard Presenter · Great for weekly market insights and DM leads.",
    outlineZh: "1. 开场破题：为什么等待最低利率反而错失议价空间\n2. 三个实操切入点（卖方补贴 / 挂牌超 30 天房源 / 买断利率）\n3. 结尾引导私信获取本地成交报告",
    outlineEn: "1. Hook: Why waiting for the lowest rate costs leverage\n2. Three practical openings (seller credits, 30+ DOM listings, rate buydowns)\n3. CTA for local neighborhood comp sheet",
  },
  {
    id: "preset-re-story",
    industryId: "real_estate",
    style: "cinematic",
    durationSeconds: 60,
    aspectRatio: "16:9",
    coverImage: "/portal-media/quote-hero-editorial.jpg",
    previewVideo: "/marketing/assets/media/6a96128a276f28ee53998d8f.mp4",
    titleZh: "高净值物业代理：我们的挂牌定位与品牌故事",
    titleEn: "Luxury Listing Playbook: Brand Story & Positioning",
    summaryZh: "电影口播 · 多场景转场，适合首页置顶与高端客户信任建立。",
    summaryEn: "Cinematic · Multi-scene storytelling for pinned profile & seller trust.",
    outlineZh: "1. 展示专业定位与服务理念\n2. 定价、影像呈现与精准买家分发体系\n3. 预约 15 分钟物业估值咨询",
    outlineEn: "1. Personal positioning & market authority\n2. Pricing, staging, and targeted buyer distribution\n3. Invite to book a 15-minute valuation call",
  },
  {
    id: "preset-fin-tax",
    industryId: "finance",
    style: "presenter",
    durationSeconds: 60,
    aspectRatio: "9:16",
    coverImage: "/portal-media/studio.jpg",
    previewVideo: "/marketing/assets/media/6a96155102832ae8618252bb.mp4",
    titleZh: "年底前企业主必须核对的 3 项税务与现金流清单",
    titleEn: "3 Year-End Tax & Liquidity Checks for Founders",
    summaryZh: "标准口播 · 专业可信赖，适合理财/税务顾问周期性获客。",
    summaryEn: "Standard Presenter · Authoritative recurring lead magnet for advisors.",
    outlineZh: "1. 企业主年底最容易遗漏的节税节点\n2. 现金流缓冲与账户结构核对\n3. 预约免费年度财务诊断",
    outlineEn: "1. Commonly missed year-end deductions\n2. Liquidity buffer and entity structure check\n3. Invite to book a complimentary diagnostic",
  },
  {
    id: "preset-saas-launch",
    industryId: "saas_tech",
    style: "cinematic",
    durationSeconds: 60,
    aspectRatio: "16:9",
    coverImage: "/portal-media/workspace.jpg",
    previewVideo: "/marketing/assets/media/6a96154cf6e7b31b8e2bd858.mp4",
    titleZh: "为什么我们重新设计了团队工作流：创始人 60 秒发布片",
    titleEn: "Why We Rebuilt Team Workflows: 60-Second Founder Launch",
    summaryZh: "电影口播 · 强节奏叙事，适合官网首屏与 Product Hunt 发布。",
    summaryEn: "Cinematic · Crisp founder narrative for hero banners and launches.",
    outlineZh: "1. 客户真实痛点引入\n2. 新方案的核心提效变化\n3. 引导立即免费试用",
    outlineEn: "1. The workflow bottleneck teams hit every week\n2. What changes in the new release\n3. Direct CTA to start a free trial",
  },
  {
    id: "preset-legal-visa",
    industryId: "legal",
    style: "presenter",
    durationSeconds: 60,
    aspectRatio: "9:16",
    coverImage: "/portal-media/billing.jpg",
    previewVideo: "/marketing/assets/media/6a9888c488f50741957ee278.mp4",
    titleZh: "递交申请前，最容易导致补件的 3 个材料细节",
    titleEn: "3 Documentation Mistakes That Trigger Delays Before Filing",
    summaryZh: "标准口播 · 干货清单型，适合律所与移民机构建立专业权威。",
    summaryEn: "Standard Presenter · Practical checklist format for legal authority.",
    outlineZh: "1. 为什么看似齐全的材料仍会被要求补件\n2. 三个高频踩坑细节拆解\n3. 领取自查清单并预约评估",
    outlineEn: "1. Why complete-looking packets still get delayed\n2. Three common documentation pitfalls\n3. Offer self-check list and case evaluation",
  },
  {
    id: "preset-health-clinic",
    industryId: "healthcare",
    style: "presenter",
    durationSeconds: 60,
    aspectRatio: "9:16",
    coverImage: "/portal-media/quote-hero-editorial.jpg",
    previewVideo: "/marketing/assets/media/6a9888c5738fb3768df9b28c.mp4",
    titleZh: "首次到诊前，客户最关心的 3 个问题",
    titleEn: "3 Questions New Patients Ask Before Their First Visit",
    summaryZh: "标准口播 · 降低首次预约心理门槛，提升到店率。",
    summaryEn: "Standard Presenter · Builds warmth and lowers first-visit anxiety.",
    outlineZh: "1. 初诊流程时长与透明费用说明\n2. 个性化舒适方案介绍\n3. 预约首次体验通道",
    outlineEn: "1. Transparent timeline & pricing for the first visit\n2. Personalized comfort-first care\n3. Simple booking invitation",
  },
]

type AcademyLang = "zh-CN" | "en" | "es"
type LocalizedText = Record<AcademyLang, string>

type AcademyIndustry = {
  id: string
  name: LocalizedText
  professionCount: number
  topicCount: number
}

type AcademyGuidanceEntry = {
  audience: string
  cadence: string
  channels: string
  callToAction: string
  materials: string
  checks: string
  starterPlan?: string[]
}

type AcademyTopic = {
  id: string
  goal: string
  format: string
  url: string
  content: Record<
    AcademyLang,
    {
      title: string
      angle: string
      script: string
    }
  >
}

type AcademyProfession = {
  id: string
  industryId: string
  name: LocalizedText
  url: string
  guidance: Record<AcademyLang, AcademyGuidanceEntry>
  topics: AcademyTopic[]
}

type AcademyPublishingGuide = {
  method: Array<{ title: LocalizedText; body: LocalizedText }>
  schedule: Array<{ title: LocalizedText; body: LocalizedText }>
  platforms: Array<{
    id: string
    name: string
    cadence: LocalizedText
    approach: LocalizedText
    measure: LocalizedText
  }>
}

type AcademyMaterialsPayload = {
  snapshotDate: string
  stats: {
    industryCount: number
    professionCount: number
    topicCount: number
  }
  industries: AcademyIndustry[]
  goalLabels: Record<string, LocalizedText>
  formatLabels: Record<string, LocalizedText>
  professions: AcademyProfession[]
  publishingGuide: AcademyPublishingGuide
}

let cachedAcademyMaterials: AcademyMaterialsPayload | null = null
let pendingAcademyFetch: Promise<AcademyMaterialsPayload> | null = null

async function fetchAcademyMaterials(): Promise<AcademyMaterialsPayload> {
  if (cachedAcademyMaterials) return cachedAcademyMaterials
  if (pendingAcademyFetch) return pendingAcademyFetch
  pendingAcademyFetch = fetch("/portal-media/academy-materials.json")
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json() as Promise<AcademyMaterialsPayload>
    })
    .then((parsed) => {
      cachedAcademyMaterials = parsed
      return parsed
    })
    .finally(() => {
      pendingAcademyFetch = null
    })
  return pendingAcademyFetch
}

export function prefetchAcademyMaterials() {
  if (cachedAcademyMaterials || pendingAcademyFetch) return
  void fetchAcademyMaterials().catch(() => {
    // Ignore background prefetch errors; page handles retry on demand
  })
}

function estimateSpeakingSeconds(script: string, lang: AcademyLang) {
  const clean = script.trim()
  if (!clean) return 0
  if (lang === "zh-CN") {
    const chars = clean.replace(/\s+/g, "").length
    return Math.max(15, Math.round(chars / 3.8))
  }
  const words = clean.split(/\s+/).filter(Boolean).length
  return Math.max(15, Math.round((words / 145) * 60))
}

function toHandoffLanguage(lang: AcademyLang): "zh" | "en" | "es" {
  if (lang === "zh-CN") return "zh"
  return lang
}

function toHandoffStyle(format: string): "presenter" | "cinematic" {
  return format === "C" ? "cinematic" : "presenter"
}

/**
 * Matches user's recorded industry / role / summary to the best profession in academy-materials.json.
 */
function matchRecommendedProfession(
  materials: AcademyMaterialsPayload,
  hints: { industry?: string; role?: string; summary?: string }
): AcademyProfession | null {
  const combined = `${hints.industry || ""} ${hints.role || ""} ${hints.summary || ""}`
    .trim()
    .toLowerCase()
  if (!combined) return null

  // 1. Direct keyword match against profession names
  for (const prof of materials.professions) {
    const zhName = prof.name["zh-CN"].toLowerCase()
    const enName = prof.name.en.toLowerCase()
    if (
      (zhName && combined.includes(zhName)) ||
      (enName && combined.includes(enName))
    ) {
      return prof
    }
  }

  // 2. Semantic mapping from V6 industry IDs & common terms
  const keywordToProfessionId: Array<[RegExp, string]> = [
    [/wealth|portfolio|retire|财富|理财|资产/i, "FI09"],
    [/tax|cpa|税务|会计/i, "FI10"],
    [/insurance|保险/i, "FI07"],
    [/mortgage|loan|lending|贷款|融资/i, "FI01"],
    [/finance|金融/i, "FI09"],
    [/luxury|豪宅/i, "RE03"],
    [/buyer|买方/i, "RE02"],
    [/real_estate|real estate|property|listing|地产|房产/i, "RE01"],
    [/immigration|visa|移民|签证/i, "PR02"],
    [/legal|law|attorney|法律|律师/i, "PR01"],
    [/dental|dentist|牙科|口腔/i, "HE01"],
    [/healthcare|health|clinic|medical|医疗|诊所|健康/i, "HE04"],
    [/saas|founder|tech|software|科技|创始人|软件/i, "B201"],
    [/ecommerce|e-commerce|dtc|电商|消费/i, "LO06"],
    [/education|coaching|consult|教育|培训|咨询/i, "ED04"],
    [/construction|renovation|hvac|装修|施工/i, "HS01"],
  ]

  for (const [pattern, profId] of keywordToProfessionId) {
    if (pattern.test(combined)) {
      const found = materials.professions.find((p) => p.id === profId)
      if (found) return found
    }
  }

  return null
}

/**
 * Matches the top-right LanguageSwitch pill style, keeping Spanish accessible
 * while syncing Chinese/English seamlessly with the global header toggle.
 */
function ScriptLanguagePill({
  value,
  onChange,
}: {
  value: AcademyLang
  onChange: (lang: AcademyLang) => void
}) {
  const { t } = usePortal()
  const prefersReducedMotion = useReducedMotion()
  const layoutId = `academy-lang-switch-${useId()}`
  const options: Array<{ value: AcademyLang; label: string }> = [
    { value: "zh-CN", label: "中文" },
    { value: "en", label: "EN" },
    { value: "es", label: "ES" },
  ]

  return (
    <LayoutGroup id={layoutId}>
      <div
        role="radiogroup"
        aria-label={t("口播稿语言", "Script language")}
        className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-border bg-muted p-0.5 text-foreground"
      >
        {options.map((opt) => {
          const selected = value === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(opt.value)}
              className={cn(
                "relative inline-flex h-7 min-w-10 items-center justify-center rounded-md px-2.5 text-xs font-medium outline-none transition-colors duration-200",
                selected
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {selected && (
                <motion.span
                  layoutId={layoutId}
                  aria-hidden="true"
                  transition={
                    prefersReducedMotion ? { duration: 0 } : v6SpringTransition
                  }
                  className="pointer-events-none absolute inset-0 z-0 rounded-md bg-card shadow-xs"
                />
              )}
              <span className="relative z-10">{opt.label}</span>
            </button>
          )
        })}
      </div>
    </LayoutGroup>
  )
}

export function V6ContentAcademyPage() {
  const { t, zh } = usePortal()
  const { projects, defaultBrandProfile } = useV6Studio()

  const [materials, setMaterials] = useState<AcademyMaterialsPayload | null>(
    cachedAcademyMaterials
  )
  const [loading, setLoading] = useState(!cachedAcademyMaterials)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<"library" | "guide">("library")
  const [langOverride, setLangOverride] = useState<{
    baseZh: boolean
    lang: AcademyLang
  } | null>(null)
  const scriptLang: AcademyLang =
    langOverride && langOverride.baseZh === zh
      ? langOverride.lang
      : zh
        ? "zh-CN"
        : "en"

  const [userPickedIndustry, setUserPickedIndustry] = useState<string | null>(
    null
  )
  const [userPickedProfessionId, setUserPickedProfessionId] = useState<
    string | null
  >(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [goalFilter, setGoalFilter] = useState<string>("all")
  const [formatFilter, setFormatFilter] = useState<string>("all")
  const [topicPage, setTopicPage] = useState(1)
  const [topicPageSize, setTopicPageSize] = useState(9)
  const [guidanceOpen, setGuidanceOpen] = useState(true)
  const [activeTopic, setActiveTopic] = useState<{
    profession: AcademyProfession
    topic: AcademyTopic
  } | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [wizardOpen, setWizardOpen] = useState(false)

  const userProfileHints = useMemo(() => {
    const latest = projects.find(
      (p) =>
        p.aboutSnapshot.industry ||
        p.aboutSnapshot.industryOther ||
        p.aboutSnapshot.businessSummary
    )
    return {
      industry: latest?.aboutSnapshot.industry || "",
      role:
        latest?.aboutSnapshot.industryOther ||
        defaultBrandProfile?.titleOrRole ||
        "",
      summary: latest?.aboutSnapshot.businessSummary || "",
    }
  }, [projects, defaultBrandProfile])

  async function retryLoadMaterials() {
    setLoading(true)
    setLoadError(null)
    try {
      const data = await fetchAcademyMaterials()
      setMaterials(data)
    } catch {
      setLoadError(
        t(
          "暂时无法加载短视频学院题库，请重试。",
          "Couldn't load the Content Academy library. Please retry."
        )
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (cachedAcademyMaterials) return
    let cancelled = false
    void fetchAcademyMaterials()
      .then((data) => {
        if (cancelled) return
        setMaterials(data)
        setLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setLoadError(
          zh
            ? "暂时无法加载短视频学院题库，请重试。"
            : "Couldn't load the Content Academy library. Please retry."
        )
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [zh])

  const recommendedProfession = useMemo(() => {
    if (!materials) return null
    return matchRecommendedProfession(materials, userProfileHints)
  }, [materials, userProfileHints])

  const availableIndustries = useMemo(() => {
    if (!materials) return []
    const populated = new Set(materials.professions.map((p) => p.industryId))
    return materials.industries.filter((industry) => populated.has(industry.id))
  }, [materials])

  const effectiveIndustryId =
    userPickedIndustry ?? recommendedProfession?.industryId ?? availableIndustries[0]?.id

  const industryProfessions = useMemo(() => {
    if (!materials) return []
    return materials.professions.filter(
      (p) => p.industryId === effectiveIndustryId
    )
  }, [materials, effectiveIndustryId])

  const currentProfession = useMemo(() => {
    if (!materials || !industryProfessions.length) return null
    if (userPickedProfessionId) {
      const explicit = industryProfessions.find(
        (p) => p.id === userPickedProfessionId
      )
      if (explicit) return explicit
    }
    if (
      recommendedProfession &&
      industryProfessions.some((p) => p.id === recommendedProfession.id)
    ) {
      return recommendedProfession
    }
    return industryProfessions[0]
  }, [
    materials,
    industryProfessions,
    userPickedProfessionId,
    recommendedProfession,
  ])

  const isRecommendedMatch = Boolean(
    recommendedProfession &&
      currentProfession &&
      recommendedProfession.id === currentProfession.id
  )

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredTopics = useMemo(() => {
    if (!currentProfession) return []
    return currentProfession.topics.filter((topic) => {
      if (goalFilter !== "all" && topic.goal !== goalFilter) return false
      if (formatFilter !== "all" && topic.format !== formatFilter) return false
      if (!normalizedQuery) return true
      const entry = topic.content[scriptLang]
      return (
        entry.title.toLowerCase().includes(normalizedQuery) ||
        entry.angle.toLowerCase().includes(normalizedQuery)
      )
    })
  }, [currentProfession, goalFilter, formatFilter, normalizedQuery, scriptLang])

  const availableGoals = useMemo(() => {
    if (!currentProfession || !materials) return []
    const set = new Set(currentProfession.topics.map((tp) => tp.goal))
    return Object.entries(materials.goalLabels).filter(([key]) => set.has(key))
  }, [currentProfession, materials])

  function handleLanguageChange(lang: AcademyLang) {
    setLangOverride({ baseZh: zh, lang })
  }

  function handleUseTopicForVideo(
    topic: AcademyTopic,
    lang: AcademyLang = scriptLang
  ) {
    const entry = topic.content[lang]
    saveScriptHandoff({
      source: "academy",
      title: entry.title,
      scriptText: entry.script,
      language: toHandoffLanguage(lang),
      style: toHandoffStyle(topic.format),
      topicId: topic.id,
    })
    setWizardOpen(true)
  }

  async function handleCopyScript(topic: AcademyTopic, lang: AcademyLang) {
    try {
      await navigator.clipboard.writeText(topic.content[lang].script)
      setCopiedId(topic.id)
      toast.success(t("已复制完整口播稿", "Full spoken script copied"))
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === topic.id ? null : prev))
      }, 1800)
    } catch {
      toast.error(t("复制失败，请手动复制", "Copy failed. Please copy manually."))
    }
  }

  const activeGuidance = currentProfession?.guidance[scriptLang]

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-3.5 py-4 sm:gap-6 sm:px-8 sm:py-6">
      {/* Clean Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          {t("短视频学院", "Content Academy")}
        </h2>

        <div className="flex flex-wrap items-center gap-2.5">
          <ScriptLanguagePill
            value={scriptLang}
            onChange={handleLanguageChange}
          />
          <Button
            size="sm"
            onClick={() => {
              clearScriptHandoff()
              setWizardOpen(true)
            }}
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            {t("新建视频", "New video")}
          </Button>
        </div>
      </div>

      {loadError && (
        <Alert variant="destructive">
          <AlertTitle>{t("题库加载失败", "Failed to load library")}</AlertTitle>
          <AlertDescription>{loadError}</AlertDescription>
          <AlertAction>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void retryLoadMaterials()}
            >
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              {t("重试", "Retry")}
            </Button>
          </AlertAction>
        </Alert>
      )}

      {loading && !materials ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-44 w-full rounded-xl" />
            ))}
          </div>
        </div>
      ) : materials ? (
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as "library" | "guide")}
          className="flex flex-col gap-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList className="w-fit">
              <TabsTrigger value="library">
                <BookOpen data-icon="inline-start" aria-hidden="true" />
                {t("选题与口播", "Topics & Scripts")}
              </TabsTrigger>
              <TabsTrigger value="guide">
                <Calendar data-icon="inline-start" aria-hidden="true" />
                {t("发布指南", "Publishing Playbook")}
              </TabsTrigger>
            </TabsList>

            {activeTab === "library" && currentProfession && (
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={effectiveIndustryId}
                  onValueChange={(v) => {
                    setUserPickedIndustry(v)
                    setUserPickedProfessionId(null)
                    setGoalFilter("all")
                    setFormatFilter("all")
                    setTopicPage(1)
                  }}
                >
                  <SelectTrigger aria-label={t("选择行业", "Industry")} className="w-auto min-w-[140px] bg-card">
                    <SelectValue placeholder={t("选择行业", "Industry")} />
                  </SelectTrigger>
                  <SelectContent className="w-max min-w-(--radix-select-trigger-width)">
                    <SelectGroup>
                      {availableIndustries.map((ind) => (
                        <SelectItem
                          key={ind.id}
                          value={ind.id}
                          className="whitespace-nowrap"
                        >
                          {ind.name[scriptLang]}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>

                <Select
                  value={currentProfession.id}
                  onValueChange={(v) => {
                    setUserPickedProfessionId(v)
                    setGoalFilter("all")
                    setFormatFilter("all")
                    setTopicPage(1)
                  }}
                >
                  <SelectTrigger aria-label={t("选择职业", "Profession")} className="w-auto min-w-[160px] bg-card">
                    <SelectValue placeholder={t("选择职业", "Profession")} />
                  </SelectTrigger>
                  <SelectContent className="w-max min-w-(--radix-select-trigger-width)">
                    <SelectGroup>
                      {industryProfessions.map((prof) => (
                        <SelectItem
                          key={prof.id}
                          value={prof.id}
                          className="whitespace-nowrap"
                        >
                          {prof.name[scriptLang]}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <TabsContent value="library" className="m-0 flex flex-col gap-4">
            {!currentProfession ? (
              <Empty className="rounded-xl border bg-card py-16">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Film aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>
                    {t("暂无可选职业", "No professions available")}
                  </EmptyTitle>
                  <EmptyDescription>
                    {t(
                      "请稍后重新加载题库。",
                      "Please try reloading the library later."
                    )}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setUserPickedIndustry(null)
                      setUserPickedProfessionId(null)
                      cachedAcademyMaterials = null
                      void retryLoadMaterials()
                    }}
                  >
                    {t("重新加载", "Reload")}
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              <>
                {/* Minimalist Profession Bar + Stable Collapsible Playbook */}
                <Card>
                  <CardHeader className="gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base font-semibold">
                        {currentProfession.name[scriptLang]}
                      </CardTitle>
                      {isRecommendedMatch && (
                        <Badge variant="secondary" className="text-xs">
                          {t("为您推荐", "Recommended for you")}
                        </Badge>
                      )}
                    </div>

                    <CardAction>
                      <Collapsible
                        open={guidanceOpen}
                        onOpenChange={setGuidanceOpen}
                      >
                        <CollapsibleTrigger asChild>
                          <Button size="sm" variant="outline">
                            {t("发布建议", "Playbook")}
                            <AppMorphIcon
                              icon={
                                guidanceOpen
                                  ? v6ExpandMorphIcons.active
                                  : v6ExpandMorphIcons.idle
                              }
                              spring={statusMorphSpring}
                              size={14}
                              data-icon="inline-end"
                            />
                          </Button>
                        </CollapsibleTrigger>
                      </Collapsible>
                    </CardAction>
                  </CardHeader>

                  <Collapsible open={guidanceOpen} onOpenChange={setGuidanceOpen}>
                    <CollapsibleContent>
                      <Separator />
                      <CardContent className="flex flex-col gap-4 pt-4 text-sm">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="flex flex-col gap-1">
                            <span className="text-xs font-medium text-muted-foreground">
                              {t("目标受众", "Target audience")}
                            </span>
                            <p className="text-foreground">
                              {activeGuidance?.audience}
                            </p>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-xs font-medium text-muted-foreground">
                              {t("建议渠道", "Channels")}
                            </span>
                            <p className="text-foreground">
                              {activeGuidance?.channels}
                            </p>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-xs font-medium text-muted-foreground">
                              {t("行动引导", "Call to action")}
                            </span>
                            <p className="text-foreground">
                              {activeGuidance?.callToAction}
                            </p>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-xs font-medium text-muted-foreground">
                              {t("发布前核查", "Pre-publish checks")}
                            </span>
                            <p className="text-foreground">
                              {activeGuidance?.checks}
                            </p>
                          </div>
                        </div>

                        {activeGuidance?.starterPlan &&
                          activeGuidance.starterPlan.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <span className="text-xs font-medium text-muted-foreground">
                                {t("起步顺序：", "Starter order:")}
                              </span>
                              {activeGuidance.starterPlan.map((stepTitle, idx) => (
                                <Badge
                                  key={`${stepTitle}-${idx}`}
                                  variant="secondary"
                                  className="text-xs font-normal"
                                >
                                  <span className="font-mono text-muted-foreground tabular-nums">
                                    {idx + 1}.
                                  </span>{" "}
                                  {stepTitle}
                                </Badge>
                              ))}
                            </div>
                          )}
                      </CardContent>
                    </CollapsibleContent>
                  </Collapsible>
                </Card>

                {/* Lightweight Topic Filter Row */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <InputGroup className="w-[220px] bg-card">
                      <InputGroupAddon>
                        <Search aria-hidden="true" />
                      </InputGroupAddon>
                      <InputGroupInput
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value)
                          setTopicPage(1)
                        }}
                        placeholder={t("搜索选题...", "Search topics...")}
                        aria-label={t("搜索选题", "Search topics")}
                      />
                    </InputGroup>

                    <Select
                      value={goalFilter}
                      onValueChange={(v) => {
                        setGoalFilter(v)
                        setTopicPage(1)
                      }}
                    >
                      <SelectTrigger className="w-auto min-w-[132px] bg-card">
                        <SelectValue
                          placeholder={t("全部目标", "All goals")}
                        />
                      </SelectTrigger>
                      <SelectContent className="w-max min-w-(--radix-select-trigger-width)">
                        <SelectGroup>
                          <SelectItem value="all" className="whitespace-nowrap">
                            {t("全部目标", "All goals")}
                          </SelectItem>
                          {availableGoals.map(([key, labels]) => (
                            <SelectItem
                              key={key}
                              value={key}
                              className="whitespace-nowrap"
                            >
                              {labels[scriptLang]}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>

                    <ToggleGroup
                      type="single"
                      value={formatFilter}
                      onValueChange={(v) => {
                        setFormatFilter(v || "all")
                        setTopicPage(1)
                      }}
                      variant="outline"
                      size="sm"
                    >
                      <ToggleGroupItem value="all">
                        {t("全部", "All")}
                      </ToggleGroupItem>
                      <ToggleGroupItem value="S">
                        {t("标准口播", "Presenter")}
                      </ToggleGroupItem>
                      <ToggleGroupItem value="C">
                        {t("电影口播", "Cinematic")}
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </div>

                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {filteredTopics.length} {t("条选题", "topics")}
                  </span>
                </div>

                {/* Clean 3-column Topic Grid */}
                {filteredTopics.length === 0 ? (
                  <Empty className="rounded-xl border bg-card py-12">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <FileText aria-hidden="true" />
                      </EmptyMedia>
                      <EmptyTitle>
                        {t("没有匹配的选题", "No matching topics")}
                      </EmptyTitle>
                      <EmptyDescription>
                        {t(
                          "清空搜索或重置筛选以查看全部选题。",
                          "Clear search or filters to view all topics."
                        )}
                      </EmptyDescription>
                    </EmptyHeader>
                    <EmptyContent>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSearchQuery("")
                          setGoalFilter("all")
                          setFormatFilter("all")
                          setTopicPage(1)
                        }}
                      >
                        {t("重置筛选", "Reset filters")}
                      </Button>
                    </EmptyContent>
                  </Empty>
                ) : (() => {
                  const topicTotalPages = Math.max(
                    1,
                    Math.ceil(filteredTopics.length / topicPageSize)
                  )
                  const safeTopicPage = Math.min(
                    Math.max(1, topicPage),
                    topicTotalPages
                  )
                  const pagedTopics = filteredTopics.slice(
                    (safeTopicPage - 1) * topicPageSize,
                    safeTopicPage * topicPageSize
                  )
                  return (
                    <div className="flex flex-col gap-4">
                      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                        {pagedTopics.map((topic) => {
                          const entry = topic.content[scriptLang]
                          const goalLabel =
                            materials.goalLabels[topic.goal]?.[scriptLang] ??
                            topic.goal
                          const estSec = estimateSpeakingSeconds(
                            entry.script,
                            scriptLang
                          )
                          return (
                            <Card
                              key={topic.id}
                              className="flex flex-col transition-shadow hover:shadow-sm"
                            >
                              <CardHeader className="gap-2">
                                <div className="flex items-center justify-between gap-2">
                                  <Badge
                                    variant="secondary"
                                    className="text-[0.6875rem] font-normal"
                                  >
                                    {goalLabel}
                                  </Badge>
                                  <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground tabular-nums">
                                    <Clock className="size-3" aria-hidden="true" />
                                    ~{estSec}s
                                  </span>
                                </div>
                                <CardTitle className="text-sm font-semibold leading-snug text-foreground">
                                  {entry.title}
                                </CardTitle>
                                <CardDescription className="line-clamp-2 text-xs">
                                  {entry.angle}
                                </CardDescription>
                              </CardHeader>

                              <CardFooter className="mt-auto justify-between gap-2 pt-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    setActiveTopic({
                                      profession: currentProfession,
                                      topic,
                                    })
                                  }
                                >
                                  <FileText
                                    data-icon="inline-start"
                                    aria-hidden="true"
                                  />
                                  {t("阅读口播稿", "Read script")}
                                </Button>

                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => handleUseTopicForVideo(topic)}
                                >
                                  {t("用于制作", "Use script")}
                                  <ArrowRight
                                    data-icon="inline-end"
                                    aria-hidden="true"
                                  />
                                </Button>
                              </CardFooter>
                            </Card>
                          )
                        })}
                      </div>
                      <DataPagination
                        page={safeTopicPage}
                        pageSize={topicPageSize}
                        total={filteredTopics.length}
                        onPageChange={setTopicPage}
                        pageSizeOptions={[9, 18, 36]}
                        onPageSizeChange={(nextSize) => {
                          setTopicPageSize(nextSize)
                          setTopicPage(1)
                        }}
                        className="rounded-xl border bg-card"
                      />
                    </div>
                  )
                })()}
              </>
            )}
          </TabsContent>

          {/* Publishing Playbook Tab — Unified Editorial Document Layout */}
          <TabsContent value="guide" className="m-0">
            <Card className="overflow-hidden">
              {/* Section 1: 4-step editorial principles strip */}
              <div className="px-6 py-5">
                <div className="mb-4 flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    {t("内容策划四步法", "Four-step content method")}
                  </h3>
                  <span className="text-xs text-muted-foreground">
                    {t("单条视频只解决一个真实问题", "One video, one concrete decision")}
                  </span>
                </div>
                <div className="grid divide-y divide-border/70 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                  {materials.publishingGuide.method.map((step, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        "flex flex-col gap-1.5 py-3 sm:py-2",
                        idx > 0 && "lg:pl-5",
                        idx < materials.publishingGuide.method.length - 1 &&
                          "lg:pr-5"
                      )}
                    >
                      <span className="font-mono text-xs font-medium text-muted-foreground tabular-nums">
                        0{idx + 1}
                      </span>
                      <p className="text-sm font-semibold text-foreground">
                        {step.title[scriptLang]}
                      </p>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {step.body[scriptLang]}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <Separator />

              {/* Section 2: 12-week horizontal timeline */}
              <div className="bg-muted/20 px-6 py-5">
                <h3 className="mb-4 text-sm font-semibold text-foreground">
                  {t("12 周起步节奏", "12-week rollout cadence")}
                </h3>
                <ol className="grid gap-5 md:grid-cols-3">
                  {materials.publishingGuide.schedule.map((phase, idx) => (
                    <li key={idx} className="relative flex flex-col gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-navy font-mono text-xs font-semibold text-white tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="text-sm font-semibold text-foreground">
                          {phase.title[scriptLang]}
                        </span>
                      </div>
                      <p className="pl-8 text-xs leading-relaxed text-muted-foreground">
                        {phase.body[scriptLang]}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>

              <Separator />

              {/* Section 3: Platform cadence table */}
              <div className="px-6 py-5">
                <h3 className="mb-3 text-sm font-semibold text-foreground">
                  {t("各平台起步发布节奏", "Platform starter cadence")}
                </h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[160px]">{t("平台", "Platform")}</TableHead>
                      <TableHead className="w-[140px]">{t("建议节奏", "Cadence")}</TableHead>
                      <TableHead>{t("执行方法", "Approach")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {materials.publishingGuide.platforms.map((pf) => (
                      <TableRow key={pf.id}>
                        <TableCell className="font-medium">{pf.name}</TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-xs">
                          {pf.cadence[scriptLang]}
                        </TableCell>
                        <TableCell className="whitespace-normal text-xs leading-relaxed text-muted-foreground">
                          {pf.approach[scriptLang]}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      ) : null}

      {/* Script Reader Sheet */}
      <Sheet
        open={Boolean(activeTopic)}
        onOpenChange={(open) => !open && setActiveTopic(null)}
      >
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 sm:max-w-xl"
        >
          {activeTopic && (
            <>
              <SheetHeader className="gap-2 border-b pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="text-xs">
                    {activeTopic.profession.name[scriptLang]}
                  </Badge>
                  <Badge variant="outline" className="font-mono text-xs tabular-nums">
                    ~
                    {estimateSpeakingSeconds(
                      activeTopic.topic.content[scriptLang].script,
                      scriptLang
                    )}
                    s
                  </Badge>
                </div>
                <SheetTitle className="text-base font-semibold leading-snug">
                  {activeTopic.topic.content[scriptLang].title}
                </SheetTitle>
                <SheetDescription className="text-xs leading-relaxed">
                  {activeTopic.topic.content[scriptLang].angle}
                </SheetDescription>
                <div className="pt-1">
                  <ScriptLanguagePill
                    value={scriptLang}
                    onChange={handleLanguageChange}
                  />
                </div>
              </SheetHeader>

              <ScrollArea className="flex-1 px-6 py-5">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <Layers className="size-3.5" aria-hidden="true" />
                    {t("完整口播稿", "Full spoken script")}
                  </div>
                  <div className="rounded-xl border bg-muted/35 p-4 text-sm leading-relaxed whitespace-pre-line text-foreground">
                    {activeTopic.topic.content[scriptLang].script}
                  </div>
                </div>
              </ScrollArea>

              <SheetFooter className="border-t pt-4 sm:flex-row sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    void handleCopyScript(activeTopic.topic, scriptLang)
                  }
                >
                  <AppMorphIcon
                    icon={
                      copiedId === activeTopic.topic.id
                        ? v6CopyMorphIcons.active
                        : v6CopyMorphIcons.idle
                    }
                    spring={statusMorphSpring}
                    size={15}
                    data-icon="inline-start"
                  />
                  {t("复制口播稿", "Copy script")}
                </Button>

                <Button
                  type="button"
                  onClick={() => {
                    const target = activeTopic.topic
                    setActiveTopic(null)
                    handleUseTopicForVideo(target, scriptLang)
                  }}
                >
                  {t("带入脚本去制作", "Create video")}
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Reused Workspace Create Video Wizard Modal */}
      <V6CreateWizardDialog open={wizardOpen} onOpenChange={setWizardOpen} />
    </main>
  )
}
