import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate } from "react-router"
import { LayoutGroup, motion, useReducedMotion } from "motion/react"
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Compass,
  Copy,
  FileText,
  Film,
  Layers,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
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
import { saveScriptHandoff } from "./script-handoff"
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

/**
 * Preset Content Academy showcase items using existing local placeholder imagery & videos.
 * Ready to be swapped 1-for-1 when the client provides final Academy media and copy.
 */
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
    summaryZh: "标准口播 · 清晰结构化清单，高收藏与转发转化。",
    summaryEn: "Standard Presenter · High-save checklist format for business owners.",
    outlineZh: "1. 截止日前容易过期的三类节税空间\n2. 闲置现金收益与合规支出归集\n3. 引导获取年度检查清单",
    outlineEn: "1. Three tax-saving moves that expire December 31\n2. Idle cash yield & deductible expense review\n3. CTA to download the year-end checklist",
  },
  {
    id: "preset-saas-launch",
    industryId: "saas_tech",
    style: "cinematic",
    durationSeconds: 60,
    aspectRatio: "16:9",
    coverImage: "/portal-media/review.jpg",
    previewVideo: "/marketing/assets/media/6a9730d3a227fec6bd9b41ec.mp4",
    titleZh: "创始人 60 秒产品发布：把 3 小时流程缩到 5 分钟",
    titleEn: "60-Second Founder Launch: 3 Hours Down to 5 Minutes",
    summaryZh: "电影口播 · 适合官网首屏、LinkedIn 与产品更新发布。",
    summaryEn: "Cinematic · Built for landing pages, LinkedIn, and product launches.",
    outlineZh: "1. 精准点出团队重复手工工作痛点\n2. 对比展示核心自动化工作流效果\n3. 引导预约 Demo 或体验试用",
    outlineEn: "1. Spotlight the repetitive manual bottleneck\n2. Before/after workflow walkthrough\n3. Direct CTA to book a live demo",
  },
  {
    id: "preset-legal-faq",
    industryId: "legal",
    style: "presenter",
    durationSeconds: 60,
    aspectRatio: "9:16",
    coverImage: "/portal-media/studio.jpg",
    previewVideo: "/marketing/assets/media/6a987114efeed0ae259d460f.mp4",
    titleZh: "最常导致补件的 3 个申请材料误区一次讲清",
    titleEn: "3 Common Application Mistakes That Trigger Delays",
    summaryZh: "标准口播 · 专业可信赖口吻，适合高频问答获客。",
    summaryEn: "Standard Presenter · Authoritative FAQ structure for client intake.",
    outlineZh: "1. 80% 延迟往往源于材料结构而非条件本身\n2. 时间线一致性与核心佐证拆解\n3. 温和引导预约资质评估",
    outlineEn: "1. Why most delays are structural rather than eligibility issues\n2. Timeline consistency & supporting evidence\n3. Warm CTA for an eligibility review",
  },
  {
    id: "preset-health-visit",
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

async function fetchAcademyMaterials(): Promise<AcademyMaterialsPayload> {
  if (cachedAcademyMaterials) return cachedAcademyMaterials
  const response = await fetch("/portal-media/academy-materials.json")
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
  const parsed = (await response.json()) as AcademyMaterialsPayload
  cachedAcademyMaterials = parsed
  return parsed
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

export function V6ContentAcademyPage() {
  const { t, href, zh } = usePortal()
  const navigate = useNavigate()
  const prefersReducedMotion = useReducedMotion()

  const [materials, setMaterials] = useState<AcademyMaterialsPayload | null>(
    cachedAcademyMaterials
  )
  const [loading, setLoading] = useState(!cachedAcademyMaterials)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<"library" | "guide">("library")
  const [scriptLang, setScriptLang] = useState<AcademyLang>(
    zh ? "zh-CN" : "en"
  )
  const [industryId, setIndustryId] = useState<string>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedProfessionId, setSelectedProfessionId] = useState<string>(
    () => cachedAcademyMaterials?.professions[0]?.id ?? ""
  )
  const [goalFilter, setGoalFilter] = useState<string>("all")
  const [formatFilter, setFormatFilter] = useState<string>("all")
  const [guidanceOpen, setGuidanceOpen] = useState(false)
  const [activeTopic, setActiveTopic] = useState<{
    profession: AcademyProfession
    topic: AcademyTopic
  } | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  async function loadMaterials() {
    setLoading(true)
    setLoadError(null)
    try {
      const data = await fetchAcademyMaterials()
      setMaterials(data)
      if (!selectedProfessionId && data.professions.length > 0) {
        setSelectedProfessionId(data.professions[0].id)
      }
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
        setSelectedProfessionId((prev) => prev || data.professions[0]?.id || "")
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

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredProfessions = useMemo(() => {
    if (!materials) return []
    return materials.professions.filter((prof) => {
      if (industryId !== "all" && prof.industryId !== industryId) return false
      if (!normalizedQuery) return true
      const nameMatch =
        prof.id.toLowerCase().includes(normalizedQuery) ||
        prof.name["zh-CN"].toLowerCase().includes(normalizedQuery) ||
        prof.name.en.toLowerCase().includes(normalizedQuery) ||
        prof.name.es.toLowerCase().includes(normalizedQuery)
      if (nameMatch) return true
      return prof.topics.some((topic) => {
        const entry = topic.content[scriptLang]
        return (
          topic.id.toLowerCase().includes(normalizedQuery) ||
          entry.title.toLowerCase().includes(normalizedQuery) ||
          entry.angle.toLowerCase().includes(normalizedQuery)
        )
      })
    })
  }, [materials, industryId, normalizedQuery, scriptLang])

  const currentProfession = useMemo(() => {
    if (!filteredProfessions.length) return null
    return (
      filteredProfessions.find((p) => p.id === selectedProfessionId) ??
      filteredProfessions[0]
    )
  }, [filteredProfessions, selectedProfessionId])

  const filteredTopics = useMemo(() => {
    if (!currentProfession) return []
    return currentProfession.topics.filter((topic) => {
      if (goalFilter !== "all" && topic.goal !== goalFilter) return false
      if (formatFilter !== "all" && topic.format !== formatFilter) return false
      if (!normalizedQuery) return true
      const profNameHit =
        currentProfession.id.toLowerCase().includes(normalizedQuery) ||
        currentProfession.name["zh-CN"].toLowerCase().includes(normalizedQuery) ||
        currentProfession.name.en.toLowerCase().includes(normalizedQuery)
      if (profNameHit) return true
      const entry = topic.content[scriptLang]
      return (
        topic.id.toLowerCase().includes(normalizedQuery) ||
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
    toast.success(
      t(
        "已将口播稿带入视频创建向导",
        "Script loaded into the video creation wizard"
      )
    )
    void navigate(href("create"))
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              {t("短视频学院", "Content Academy")}
            </h2>
            {materials && (
              <Badge variant="secondary" className="font-mono text-xs tabular-nums">
                {materials.stats.industryCount} {t("行业", "industries")} ·{" "}
                {materials.stats.professionCount} {t("职业", "professions")} ·{" "}
                {materials.stats.topicCount} {t("选题", "topics")}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {t(
              "按行业与职业浏览三语口播选题库与发布节奏，挑选任意口播稿一键带入制作。",
              "Browse trilingual spoken scripts and publishing playbooks by profession, then send any script directly to production."
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            value={scriptLang}
            onValueChange={(v) => {
              if (v === "zh-CN" || v === "en" || v === "es") setScriptLang(v)
            }}
            variant="outline"
            size="sm"
            aria-label={t("口播稿语言", "Script language")}
          >
            <ToggleGroupItem value="zh-CN">中文</ToggleGroupItem>
            <ToggleGroupItem value="en">EN</ToggleGroupItem>
            <ToggleGroupItem value="es">ES</ToggleGroupItem>
          </ToggleGroup>

          <Button size="sm" variant="outline" asChild>
            <Link to={href("content-planner")}>
              <Compass data-icon="inline-start" aria-hidden="true" />
              {t("AI 内容策划", "AI Content Planner")}
            </Link>
          </Button>

          <Button size="sm" asChild>
            <Link to={href("create")}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              {t("开始新视频", "Start a New Video")}
            </Link>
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
              onClick={() => void loadMaterials()}
            >
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              {t("重试", "Retry")}
            </Button>
          </AlertAction>
        </Alert>
      )}

      {loading && !materials ? (
        <div className="grid gap-5 lg:grid-cols-[288px_1fr]">
          <Card className="p-4">
            <div className="flex flex-col gap-3">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Separator />
              {Array.from({ length: 8 }).map((_, idx) => (
                <Skeleton key={idx} className="h-10 w-full" />
              ))}
            </div>
          </Card>
          <div className="flex flex-col gap-4">
            <Skeleton className="h-28 w-full rounded-xl" />
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="h-44 w-full rounded-xl" />
              ))}
            </div>
          </div>
        </div>
      ) : materials ? (
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as "library" | "guide")}
          className="flex flex-col gap-5"
        >
          <TabsList className="w-fit">
            <TabsTrigger value="library">
              <BookOpen data-icon="inline-start" aria-hidden="true" />
              {t("行业选题与口播库", "Topic & Script Library")}
            </TabsTrigger>
            <TabsTrigger value="guide">
              <Calendar data-icon="inline-start" aria-hidden="true" />
              {t("12 周发布指南", "12-Week Publishing Playbook")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="library" className="m-0">
            <div className="grid items-start gap-5 lg:grid-cols-[288px_minmax(0,1fr)]">
              {/* Left Master Rail: Search + Industry Select + Profession List */}
              <Card className="flex flex-col overflow-hidden">
                <CardHeader className="gap-3 pb-3">
                  <CardTitle className="text-sm font-semibold">
                    {t("按行业与职业筛选", "Browse by profession")}
                  </CardTitle>
                  <div className="flex flex-col gap-2.5">
                    <InputGroup>
                      <InputGroupAddon>
                        <Search aria-hidden="true" />
                      </InputGroupAddon>
                      <InputGroupInput
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={t(
                          "搜索职业、ID 或选题关键词...",
                          "Search profession, ID, or topic..."
                        )}
                        aria-label={t("搜索职业或选题", "Search professions or topics")}
                      />
                    </InputGroup>

                    <Select
                      value={industryId}
                      onValueChange={(v) => {
                        setIndustryId(v)
                        setGoalFilter("all")
                        setFormatFilter("all")
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue
                          placeholder={t("全部行业", "All industries")}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="all">
                            {t("全部行业 (7)", "All industries (7)")}
                          </SelectItem>
                          {materials.industries.map((ind) => (
                            <SelectItem key={ind.id} value={ind.id}>
                              {ind.name[scriptLang]} ({ind.professionCount})
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>

                <Separator />

                <ScrollArea className="h-[420px] lg:h-[620px]">
                  <LayoutGroup id="academy-professions">
                    <div className="flex flex-col gap-1 p-2">
                      {filteredProfessions.length === 0 ? (
                        <div className="px-3 py-8 text-center text-xs text-muted-foreground">
                          {t("未找到匹配的职业", "No matching professions")}
                        </div>
                      ) : (
                        filteredProfessions.map((prof) => {
                          const active = currentProfession?.id === prof.id
                          return (
                            <button
                              key={prof.id}
                              type="button"
                              onClick={() => {
                                setSelectedProfessionId(prof.id)
                                setGoalFilter("all")
                                setFormatFilter("all")
                                setGuidanceOpen(false)
                              }}
                              className={cn(
                                "relative flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                active
                                  ? "font-medium text-foreground"
                                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                              )}
                            >
                              {active && (
                                <motion.span
                                  layoutId="academy-active-profession"
                                  aria-hidden="true"
                                  transition={
                                    prefersReducedMotion
                                      ? { duration: 0 }
                                      : v6SpringTransition
                                  }
                                  className="pointer-events-none absolute inset-0 rounded-lg bg-accent/80 ring-1 ring-foreground/10"
                                />
                              )}
                              <span className="relative z-10 flex min-w-0 items-center gap-2">
                                <span className="font-mono text-[0.6875rem] text-muted-foreground tabular-nums">
                                  {prof.id}
                                </span>
                                <span className="truncate">
                                  {prof.name[scriptLang]}
                                </span>
                              </span>
                              <Badge
                                variant={active ? "default" : "secondary"}
                                className="relative z-10 shrink-0 font-mono text-[0.6875rem] tabular-nums"
                              >
                                {prof.topics.length}
                              </Badge>
                            </button>
                          )
                        })
                      )}
                    </div>
                  </LayoutGroup>
                </ScrollArea>
              </Card>

              {/* Right Detail Canvas */}
              {!currentProfession ? (
                <Empty className="rounded-xl border bg-card py-16">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Film aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>
                      {t("没有符合筛选条件的职业", "No professions match your filter")}
                    </EmptyTitle>
                    <EmptyDescription>
                      {t(
                        "请清空搜索词或切换行业分类。",
                        "Clear your search or switch to another industry."
                      )}
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSearchQuery("")
                        setIndustryId("all")
                      }}
                    >
                      {t("重置筛选", "Reset filters")}
                    </Button>
                  </EmptyContent>
                </Empty>
              ) : (
                <div className="flex min-w-0 flex-col gap-4">
                  {/* Profession Summary & Collapsible Guidance */}
                  <Card>
                    <CardHeader className="gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono text-xs">
                          {currentProfession.id}
                        </Badge>
                        <CardTitle className="text-base font-semibold">
                          {currentProfession.name[scriptLang]}
                        </CardTitle>
                      </div>
                      <CardDescription className="text-sm">
                        {activeGuidance?.cadence}
                      </CardDescription>
                      <CardAction>
                        <Collapsible
                          open={guidanceOpen}
                          onOpenChange={setGuidanceOpen}
                        >
                          <CollapsibleTrigger asChild>
                            <Button size="sm" variant="outline">
                              <SlidersHorizontal
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              {guidanceOpen
                                ? t("收起职业指南", "Hide playbook")
                                : t("查看受众与发布建议", "Profession playbook")}
                              <ChevronDown
                                data-icon="inline-end"
                                aria-hidden="true"
                                className={cn(
                                  "transition-transform duration-200",
                                  guidanceOpen && "rotate-180"
                                )}
                              />
                            </Button>
                          </CollapsibleTrigger>
                        </Collapsible>
                      </CardAction>
                    </CardHeader>

                    {activeGuidance?.starterPlan &&
                      activeGuidance.starterPlan.length > 0 && (
                        <CardContent className="pt-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-medium text-muted-foreground">
                              {t("起步建议顺序：", "Suggested starter sequence:")}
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
                        </CardContent>
                      )}

                    <Collapsible open={guidanceOpen} onOpenChange={setGuidanceOpen}>
                      <CollapsibleContent>
                        <Separator />
                        <CardContent className="grid gap-3 pt-4 text-sm sm:grid-cols-2">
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
                              {t("建议渠道", "Recommended channels")}
                            </span>
                            <p className="text-foreground">
                              {activeGuidance?.channels}
                            </p>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-xs font-medium text-muted-foreground">
                              {t("行动引导 (CTA)", "Call to action")}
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
                        </CardContent>
                      </CollapsibleContent>
                    </Collapsible>
                  </Card>

                  {/* Topic Filters */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Select value={goalFilter} onValueChange={setGoalFilter}>
                        <SelectTrigger className="w-[210px] bg-card">
                          <SelectValue
                            placeholder={t("全部内容目标", "All content goals")}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="all">
                              {t("全部内容目标", "All content goals")}
                            </SelectItem>
                            {availableGoals.map(([key, labels]) => (
                              <SelectItem key={key} value={key}>
                                {labels[scriptLang]}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>

                      <ToggleGroup
                        type="single"
                        value={formatFilter}
                        onValueChange={(v) => setFormatFilter(v || "all")}
                        variant="outline"
                        size="sm"
                      >
                        <ToggleGroupItem value="all">
                          {t("全部形式", "All")}
                        </ToggleGroupItem>
                        <ToggleGroupItem value="S">
                          {t("标准口播", "Presenter")}
                        </ToggleGroupItem>
                        <ToggleGroupItem value="C">
                          {t("电影口播", "Cinematic")}
                        </ToggleGroupItem>
                        <ToggleGroupItem value="H">
                          {t("口播+素材", "Hybrid")}
                        </ToggleGroupItem>
                      </ToggleGroup>
                    </div>

                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {filteredTopics.length} / {currentProfession.topics.length}{" "}
                      {t("条选题", "topics")}
                    </span>
                  </div>

                  {/* Topic Cards Grid */}
                  {filteredTopics.length === 0 ? (
                    <Empty className="rounded-xl border bg-card py-12">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <FileText aria-hidden="true" />
                        </EmptyMedia>
                        <EmptyTitle>
                          {t("当前筛选下暂无选题", "No topics match these filters")}
                        </EmptyTitle>
                        <EmptyDescription>
                          {t(
                            "切换内容目标或视频形式即可查看该职业全部口播稿。",
                            "Clear the goal or format filter to see all scripts for this profession."
                          )}
                        </EmptyDescription>
                      </EmptyHeader>
                      <EmptyContent>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setGoalFilter("all")
                            setFormatFilter("all")
                          }}
                        >
                          {t("查看该职业全部选题", "Show all topics")}
                        </Button>
                      </EmptyContent>
                    </Empty>
                  ) : (
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      {filteredTopics.map((topic) => {
                        const entry = topic.content[scriptLang]
                        const goalLabel =
                          materials.goalLabels[topic.goal]?.[scriptLang] ??
                          topic.goal
                        const formatLabel =
                          materials.formatLabels[topic.format]?.[scriptLang] ??
                          topic.format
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
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge
                                  variant="outline"
                                  className="font-mono text-[0.6875rem] tabular-nums"
                                >
                                  {topic.id}
                                </Badge>
                                <Badge
                                  variant="secondary"
                                  className="text-[0.6875rem]"
                                >
                                  {goalLabel}
                                </Badge>
                                <Badge
                                  variant="outline"
                                  className="text-[0.6875rem]"
                                >
                                  {formatLabel}
                                </Badge>
                              </div>
                              <CardTitle className="text-sm font-semibold leading-snug text-foreground">
                                {entry.title}
                              </CardTitle>
                              <CardAction>
                                <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground tabular-nums">
                                  <Clock className="size-3" aria-hidden="true" />
                                  ~{estSec}s
                                </span>
                              </CardAction>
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
                  )}
                </div>
              )}
            </div>
          </TabsContent>

          {/* 12-Week Publishing Playbook Tab */}
          <TabsContent value="guide" className="m-0 flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {materials.publishingGuide.method.map((step, idx) => (
                <Card key={idx}>
                  <CardHeader>
                    <Badge
                      variant="secondary"
                      className="w-fit font-mono text-xs tabular-nums"
                    >
                      0{idx + 1}
                    </Badge>
                    <CardTitle className="text-sm font-semibold">
                      {step.title[scriptLang]}
                    </CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      {step.body[scriptLang]}
                    </CardDescription>
                  </CardHeader>
                </Card>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {materials.publishingGuide.schedule.map((phase, idx) => (
                <Card key={idx}>
                  <CardHeader>
                    <CardTitle className="text-sm font-semibold">
                      {phase.title[scriptLang]}
                    </CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      {phase.body[scriptLang]}
                    </CardDescription>
                  </CardHeader>
                </Card>
              ))}
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  {t("各平台起步发布节奏", "Platform starter cadence")}
                </CardTitle>
                <CardDescription>
                  {t(
                    "建议围绕同一类客户高频问题做系列，按答疑、对比、演示、回复评论轮换。",
                    "Build a repeatable series around one buyer question, rotating through Q&A, comparisons, demos, and comment replies."
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("平台", "Platform")}</TableHead>
                      <TableHead>{t("建议节奏", "Cadence")}</TableHead>
                      <TableHead>{t("执行方法", "Approach")}</TableHead>
                      <TableHead>{t("关注指标", "What to track")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {materials.publishingGuide.platforms.map((pf) => (
                      <TableRow key={pf.id}>
                        <TableCell className="font-medium">{pf.name}</TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-xs">
                          {pf.cadence[scriptLang]}
                        </TableCell>
                        <TableCell className="max-w-md whitespace-normal text-xs text-muted-foreground">
                          {pf.approach[scriptLang]}
                        </TableCell>
                        <TableCell className="max-w-xs whitespace-normal text-xs text-muted-foreground">
                          {pf.measure[scriptLang]}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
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
                  <Badge variant="outline" className="font-mono text-xs">
                    {activeTopic.topic.id}
                  </Badge>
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
                  <ToggleGroup
                    type="single"
                    value={scriptLang}
                    onValueChange={(v) => {
                      if (v === "zh-CN" || v === "en" || v === "es") {
                        setScriptLang(v)
                      }
                    }}
                    variant="outline"
                    size="sm"
                  >
                    <ToggleGroupItem value="zh-CN">简体中文</ToggleGroupItem>
                    <ToggleGroupItem value="en">English</ToggleGroupItem>
                    <ToggleGroupItem value="es">Español</ToggleGroupItem>
                  </ToggleGroup>
                </div>
              </SheetHeader>

              <ScrollArea className="flex-1 px-6 py-5">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <Layers className="size-3.5" aria-hidden="true" />
                    {t("完整口播稿（可直接朗读或按需微调）", "Full spoken script")}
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
                  {copiedId === activeTopic.topic.id ? (
                    <Check data-icon="inline-start" aria-hidden="true" />
                  ) : (
                    <Copy data-icon="inline-start" aria-hidden="true" />
                  )}
                  {copiedId === activeTopic.topic.id
                    ? t("已复制", "Copied")
                    : t("复制口播稿", "Copy script")}
                </Button>

                <Button
                  type="button"
                  onClick={() => {
                    const target = activeTopic.topic
                    setActiveTopic(null)
                    handleUseTopicForVideo(target, scriptLang)
                  }}
                >
                  {t("带入脚本去制作视频", "Create video with this script")}
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </main>
  )
}
