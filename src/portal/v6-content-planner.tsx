import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router"
import { AnimatedMarkdown } from "flowtoken"
import "flowtoken/dist/styles.css"
import { motion, useReducedMotion } from "motion/react"
import { useStickToBottom } from "use-stick-to-bottom"
import {
  ArrowRight,
  Clock,
  Compass,
  FilePenLine,
  FileText,
  Globe,
  History,
  Info,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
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
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useDemo, usePortal } from "./demo"
import { SmoothHeight } from "./layout"
import {
  AppMorphIcon,
  statusMorphSpring,
  v6BalancePoolMorphIcons,
  v6CheckToggleMorphIcons,
  v6CopyMorphIcons,
} from "./morph-icons"
import { saveScriptHandoff, clearScriptHandoff } from "./script-handoff"
import {
  DEFAULT_PLANNER_PACING,
  type PlannerPacingConfig,
} from "./skill-package-parser"
import { V6CreateWizardDialog } from "./v6-create"
import { useV6Studio } from "./v6-store"

type PlannerLang = "zh-CN" | "en" | "es"

type BusinessProfile = {
  roleLabel: string
  websiteUrl: string
  description: string
  servicesText: string
  audiencesText: string
  goals: string[]
  tone: string
  market: string
  language: PlannerLang
  brandNotes: string
  websiteEvidence?: {
    url: string
    title: string
    retrievedAt: string
  } | null
  confirmedAt?: string | null
}

type ScriptRevision = {
  id: string
  text: string
  note: string
  createdAt: string
}

type PlanItem = {
  id: string
  title: string
  angle: string
  pillar: string
  whySelected: string
  suggestedStyle: "presenter" | "cinematic"
  scriptText: string
  claimNotes: string[]
  status: "draft_ready" | "approved" | "handed_off"
  versions: ScriptRevision[]
}

type ContentPlan = {
  id: string
  periodLabel: string
  focusNote: string
  language: PlannerLang
  modelUsed: string
  createdAt: string
  items: PlanItem[]
}

const GOAL_OPTIONS = [
  { id: "trust", zh: "建立专业信任", en: "Build trust & credibility" },
  { id: "educate", zh: "教育潜在客户", en: "Educate my audience" },
  { id: "leads", zh: "吸引客户咨询", en: "Attract potential clients" },
  { id: "services", zh: "介绍核心服务", en: "Promote services & products" },
  { id: "decisions", zh: "帮客户做决策", en: "Help clients make decisions" },
  { id: "brand", zh: "打造个人品牌", en: "Build personal brand" },
] as const

const TONE_OPTIONS = [
  { id: "conversational", zh: "自然口语", en: "Conversational" },
  { id: "professional", zh: "专业稳重", en: "Professional" },
  { id: "warm", zh: "温和亲切", en: "Warm & approachable" },
  { id: "direct", zh: "直奔重点", en: "Direct & concise" },
  { id: "educational", zh: "耐心科普", en: "Educational" },
] as const

const REWRITE_PRESETS = [
  {
    id: "shorter",
    zh: "精简到 45 秒内",
    en: "Make shorter (~45s)",
    instructionZh: "保持核心事实不变，将口播稿精简得更紧凑，控制在 45 秒以内。",
    instructionEn: "Keep the core facts intact and tighten this script to under 45 seconds.",
  },
  {
    id: "conversational",
    zh: "更口语自然",
    en: "More conversational",
    instructionZh: "改得更像面对面聊天，减少书面语，读起来顺口自然。",
    instructionEn: "Make it sound more natural and conversational, like speaking directly to a client.",
  },
  {
    id: "professional",
    zh: "更专业权威",
    en: "More authoritative",
    instructionZh: "强化专业判断与逻辑条理，但不要夸大承诺或编造数据。",
    instructionEn: "Strengthen the professional tone and clarity without adding unverified claims.",
  },
  {
    id: "new_hook",
    zh: "换一个更抓人的开场",
    en: "Stronger opening hook",
    instructionZh: "保留中后段事实，重写前两句开场，直接点出客户最关心的痛点或决策代价。",
    instructionEn: "Keep the body facts and rewrite the opening two sentences with a sharper decision-focused hook.",
  },
] as const

function storageKeys(accountKey: string) {
  const safe = accountKey.replace(/[^a-zA-Z0-9_-]/g, "_") || "demo"
  return {
    profile: `nextgen_planner_profile_v1_${safe}`,
    plans: `nextgen_planner_plans_v1_${safe}`,
  }
}

function readLocalPacing(): PlannerPacingConfig {
  try {
    const raw = localStorage.getItem("nextgen_planner_ai_settings_v1")
    if (!raw) return DEFAULT_PLANNER_PACING
    const parsed = JSON.parse(raw) as { pacing?: Partial<PlannerPacingConfig> }
    return { ...DEFAULT_PLANNER_PACING, ...parsed.pacing }
  } catch {
    return DEFAULT_PLANNER_PACING
  }
}

function estimateSeconds(
  text: string,
  lang: PlannerLang,
  pacing: PlannerPacingConfig = DEFAULT_PLANNER_PACING
) {
  const clean = text.trim()
  if (!clean) return 0
  const pauseFactor = 0.91
  if (lang === "zh-CN") {
    const midCpm = (pacing.zhCpmMin + pacing.zhCpmMax) / 2
    const effectiveCps = Math.max(1.5, (midCpm / 60) * pauseFactor)
    return Math.max(
      15,
      Math.round(clean.replace(/\s+/g, "").length / effectiveCps)
    )
  }
  const midEnWpm = (pacing.enWpmMin + pacing.enWpmMax) / 2
  const targetWpm = lang === "es" ? midEnWpm * 0.92 : midEnWpm
  const effectiveWps = Math.max(1.2, (targetWpm / 60) * pauseFactor)
  const words = clean.split(/\s+/).filter(Boolean).length
  return Math.max(15, Math.round(words / effectiveWps))
}

function parseList(raw: string): string[] {
  return raw
    .split(/[,，、\n;；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function makePeriodLabel(zh: boolean) {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  return zh ? `${y} 年 ${m} 月内容计划` : `${y}-${m} Content Plan`
}

function buildLocalFallbackItems(
  profile: BusinessProfile,
  count: number,
  language: PlannerLang,
  focusNote: string
): PlanItem[] {
  const role = profile.roleLabel || (language === "zh-CN" ? "专业顾问" : "Business Advisor")
  const service = parseList(profile.servicesText)[0] || (language === "zh-CN" ? "核心服务" : "core service")
  const audience = parseList(profile.audiencesText)[0] || (language === "zh-CN" ? "目标客户" : "prospective clients")
  const focusSuffix = focusNote
    ? language === "zh-CN"
      ? `（结合本期重点：${focusNote.slice(0, 28)}）`
      : ` (Focus: ${focusNote.slice(0, 32)})`
    : ""

  const templates =
    language === "zh-CN"
      ? [
          {
            title: `选择${service}前，${audience}最容易忽略的 3 个判断标准${focusSuffix}`,
            angle: "先讲决策顺序与常见误区，帮助客户建立理性评估框架。",
            pillar: "决策指南",
            whySelected: `贴合你的「${role}」定位，直接回答${audience}首次咨询前的高频顾虑。`,
            suggestedStyle: "presenter" as const,
            scriptText: `很多${audience}在了解${service}时，一上来就只比价格，结果后面反而多花了不少时间和成本。\n\n作为${role}，我通常建议先看三件事：第一，你的真实目标和时间节点是什么；第二，方案里哪些条款和细节会影响最终结果；第三，服务方有没有清晰的交付流程，而不是口头承诺。\n\n把这三点理顺，你再去做横向对比，会发现很多看似划算的选项其实并不适合你。如果你正在评估下一步怎么选，可以把你的情况发给我，我们一起把清单过一遍。`,
          },
          {
            title: `第一次和我沟通${service}，我会先帮你核对哪 3 件事？`,
            angle: "透明展示服务流程，降低新客户首次联系的心理门槛。",
            pillar: "流程拆解",
            whySelected: "把专业工作方法可视化，提升信任度并减少重复沟通。",
            suggestedStyle: "presenter" as const,
            scriptText: `不少客户在正式预约前都会问：第一次沟通需要准备什么？会不会一上来就被推销？\n\n其实完全不会。我们第一次聊${service}，核心就做三件事：先确认你目前的现状和限制条件；再帮你把可行路径和潜在风险摆在桌面上；最后给出一份清晰的下一步清单，决定权完全在你手里。\n\n好的合作从来不是催着做决定，而是让你把账算明白、把路看清楚。需要准备清单的话，随时联系我领取。`,
          },
          {
            title: `为什么同样做${service}，最终体验差距这么大？`,
            angle: "对比常见做法与专业细节差异，突出自身服务方法。",
            pillar: "专业对比",
            whySelected: "适合打造差异化个人品牌，适合用电影感多镜头呈现。",
            suggestedStyle: "cinematic" as const,
            scriptText: `市面上讲${service}的人很多，但真正做到位和草草走流程，差距往往藏在细节里。\n\n同样一个需求，如果前期没有做充分的评估和方案对齐，执行到一半就很容易出现返工、延期或者预期落差。我的做法是在动工之前，把关键节点、风险预案和衡量标准全部书面确认清楚。\n\n这样客户全程心里有底，不用天天盯着进度问。如果你也更看重省心和确定性，欢迎预约一次简短的沟通。`,
          },
          {
            title: `关于${service}，最近客户问得最多的一个误区`,
            angle: "针对性澄清一个高频误解，给出务实建议。",
            pillar: "误区澄清",
            whySelected: "常青高完播题型，便于引发评论追问并衍生下一期选题。",
            suggestedStyle: "presenter" as const,
            scriptText: `最近几乎每周都有${audience}来问我同一个问题：做${service}是不是越早定越划算，还是应该再等等看？\n\n其实没有一刀切的答案。真正决定时机的，不是别人怎么说，而是你自己的预算节奏、时间窗口和抗风险能力。盲目赶时间容易踩坑，一味观望又可能错过合适节点。\n\n最稳妥的方式，是先做一次客观评估，明确你的底线和备选方案。如果你拿不准现在是不是好时机，欢迎留言告诉我你的具体情况。`,
          },
        ]
      : [
          {
            title: `3 things ${audience} often overlook before choosing ${service}${focusSuffix}`,
            angle: "Give prospective clients a calm, structured checklist before they compare quotes.",
            pillar: "Decision guide",
            whySelected: `Matches your role as ${role} and answers a top pre-consultation question.`,
            suggestedStyle: "presenter" as const,
            scriptText: `When ${audience} start looking into ${service}, it's tempting to compare price first and sort out the details later. Most of the time, that's what creates expensive surprises down the road.\n\nAs a ${role}, I recommend checking three things upfront: first, your real timeline and constraints; second, which terms or scope details actually affect your outcome; and third, whether there is a transparent process from start to finish.\n\nOnce those three pieces are clear, comparing options gets much simpler. If you're weighing your next step, reach out and we can walk through your checklist together.`,
          },
          {
            title: `What actually happens in a first ${service} consultation?`,
            angle: "Demystify the onboarding process so hesitant prospects feel comfortable reaching out.",
            pillar: "Process clarity",
            whySelected: "Builds immediate trust and saves repetitive pre-sales explanations.",
            suggestedStyle: "presenter" as const,
            scriptText: `A lot of people hold off on booking a first call because they aren't sure what to prepare—or they worry it'll turn into a hard sales pitch.\n\nHere's what we actually cover in our first conversation about ${service}: we look at where you are today, map out the realistic options along with their trade-offs, and leave you with a simple next-step checklist.\n\nNo pressure and no guesswork—just clarity so you can decide on your own timeline. Whenever you're ready, send a message to schedule a quick review.`,
          },
          {
            title: `Why two similar ${service} plans can deliver very different results`,
            angle: "Contrast surface-level execution with disciplined planning and communication.",
            pillar: "Differentiation",
            whySelected: "Great brand-positioning piece suited for Cinematic visual storytelling.",
            suggestedStyle: "cinematic" as const,
            scriptText: `On paper, most ${service} offers can sound pretty similar. The real difference usually shows up halfway through the work.\n\nWhen expectations, milestones, and edge cases aren't aligned upfront, small misunderstandings turn into delays and rework. That's why my approach puts the heavy lifting at the beginning—defining clear checkpoints and keeping every decision documented.\n\nIf you value predictability and clear communication, let's talk about what that looks like for your situation.`,
          },
          {
            title: `The most common myth ${audience} hear about ${service}`,
            angle: "Address a recurring misconception directly with practical, balanced advice.",
            pillar: "Myth busting",
            whySelected: "Evergreen engagement format that naturally invites follow-up questions.",
            suggestedStyle: "presenter" as const,
            scriptText: `Almost every week, ${audience} ask me whether they should move forward with ${service} right away or wait for conditions to change.\n\nThe honest answer is that timing depends less on headlines and more on your specific goals, budget, and flexibility. Rushing without a plan creates avoidable risk—while waiting without clear criteria just stalls progress.\n\nStart by defining the exact conditions that make sense for you. If you'd like a second pair of eyes on your plan, drop your question below or reach out directly.`,
          },
        ]

  return Array.from({ length: count }).map((_, idx) => {
    const tpl = templates[idx % templates.length]
    const id = `item-${Date.now()}-${idx + 1}`
    return {
      id,
      title: tpl.title,
      angle: tpl.angle,
      pillar: tpl.pillar,
      whySelected: tpl.whySelected,
      suggestedStyle: tpl.suggestedStyle,
      scriptText: tpl.scriptText,
      claimNotes: [],
      status: "draft_ready",
      versions: [
        {
          id: `v1-${id}`,
          text: tpl.scriptText,
          note: language === "zh-CN" ? "初稿生成" : "Initial draft",
          createdAt: new Date().toISOString(),
        },
      ],
    }
  })
}

async function getAccessToken(): Promise<string | null> {
  const client = getSupabaseClient()
  if (!client) return null
  const { data } = await client.auth.getSession()
  return data.session?.access_token ?? null
}

async function consumeSseStream(
  response: Response,
  onEvent: (event: string, data: Record<string, unknown>) => void
) {
  if (!response.body) {
    throw new Error("missing_stream_body")
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  const dispatchBlock = (block: string) => {
    const lines = block.split(/\r?\n/)
    let eventName = "message"
    const dataParts: string[] = []
    for (const rawLine of lines) {
      if (rawLine.startsWith("event:")) {
        eventName = rawLine.slice(6).trim()
      } else if (rawLine.startsWith("data:")) {
        dataParts.push(rawLine.slice(5).trim())
      }
    }
    if (!dataParts.length) return
    try {
      const parsed = JSON.parse(dataParts.join("\n")) as Record<string, unknown>
      onEvent(eventName, parsed)
    } catch {
      // Ignore malformed SSE event payload
    }
  }

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let boundary = buffer.indexOf("\n\n")
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      if (block.trim()) dispatchBlock(block)
      boundary = buffer.indexOf("\n\n")
    }
  }

  const tail = decoder.decode()
  if (tail) buffer += tail
  if (buffer.trim()) dispatchBlock(buffer)
}

function StreamingScriptViewport({
  content,
  placeholder,
  animation,
  className,
  fadeTop = false,
  streamKey,
}: {
  content: string
  placeholder: string
  animation: string | null
  className: string
  fadeTop?: boolean
  streamKey?: string | number
}) {
  const { scrollRef, contentRef } = useStickToBottom({
    resize: "smooth",
    initial: "instant",
  })

  const showMask = fadeTop && content.length > 60
  const maskClass = showMask
    ? " [mask-image:linear-gradient(to_bottom,transparent_0%,black_28%,black_100%)]"
    : ""

  return (
    <div
      ref={scrollRef}
      className={`${className} overflow-y-auto no-scrollbar${maskClass}`}
    >
      <div
        ref={contentRef}
        className="[&_p]:mb-2 [&_p:last-child]:mb-0 [&_span]:!inline"
      >
        {content ? (
          <AnimatedMarkdown
            key={streamKey}
            content={content}
            animation={animation}
            sep="diff"
            animationDuration="0.45s"
            animationTimingFunction="ease-out"
          />
        ) : (
          <span className="text-muted-foreground">{placeholder}</span>
        )}
      </div>
    </div>
  )
}

function AutoGrowTextarea({
  value,
  onChange,
  id,
  className,
}: {
  value: string
  onChange: (value: string) => void
  id?: string
  className?: string
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    const nextHeight = Math.max(240, el.scrollHeight + 4)
    el.style.height = `${nextHeight}px`
  }, [value])

  return (
    <Textarea
      ref={ref}
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`resize-none overflow-hidden ${className ?? ""}`}
    />
  )
}

export function V6ContentPlannerPage() {
  const { t, href, zh } = usePortal()
  const { data, authUser, isLiveSupabase } = useDemo()
  const { projects, defaultBrandProfile, entitlementSummary } = useV6Studio()
  const prefersReducedMotion = useReducedMotion()
  const flowAnimation = prefersReducedMotion ? null : "blurIn"
  const [wizardOpen, setWizardOpen] = useState(false)

  const accountKey = authUser?.id || data.account.email || "demo"
  const keys = useMemo(() => storageKeys(accountKey), [accountKey])

  // Prefill defaults from existing V6 account / project data
  const prefilledProfile = useMemo<BusinessProfile>(() => {
    const latestProject = projects.find(
      (p) => p.aboutSnapshot.industry || p.aboutSnapshot.businessSummary
    )
    return {
      roleLabel:
        latestProject?.aboutSnapshot.industryOther ||
        latestProject?.aboutSnapshot.industry ||
        defaultBrandProfile?.titleOrRole ||
        "",
      websiteUrl: defaultBrandProfile?.website || "",
      description: latestProject?.aboutSnapshot.businessSummary || "",
      servicesText: "",
      audiencesText: "",
      goals: ["trust", "educate"],
      tone: "conversational",
      market: "",
      language: zh ? "zh-CN" : "en",
      brandNotes: "",
      websiteEvidence: null,
      confirmedAt: null,
    }
  }, [projects, defaultBrandProfile, zh])

  const [profile, setProfile] = useState<BusinessProfile>(() => {
    try {
      const saved = localStorage.getItem(keys.profile)
      if (saved) {
        return {
          ...prefilledProfile,
          ...(JSON.parse(saved) as Partial<BusinessProfile>),
        }
      }
    } catch {
      // Ignore parse error
    }
    return prefilledProfile
  })

  const [plans, setPlans] = useState<ContentPlan[]>(() => {
    try {
      const saved = localStorage.getItem(keys.plans)
      if (saved) return JSON.parse(saved) as ContentPlan[]
    } catch {
      // Ignore parse error
    }
    return []
  })

  const [activeTab, setActiveTab] = useState<"plan" | "profile" | "history">(
    "plan"
  )
  const [setupMode, setSetupMode] = useState<"website" | "manual">("website")
  const [activePlanId, setActivePlanId] = useState<string | null>(
    () => plans[0]?.id ?? null
  )
  const [focusNote, setFocusNote] = useState("")
  const [planCount, setPlanCount] = useState<"2" | "4" | "6">("4")
  const [planLang, setPlanLang] = useState<PlannerLang>(
    profile.language || (zh ? "zh-CN" : "en")
  )
  const [extractingWebsite, setExtractingWebsite] = useState(false)
  const [websiteError, setWebsiteError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [streamingPreview, setStreamingPreview] = useState<{
    index: number
    title: string
    angle: string
    scriptPreview: string
  } | null>(null)
  const [replacingId, setReplacingId] = useState<string | null>(null)
  const [replacingPreview, setReplacingPreview] = useState<{
    itemId: string
    title: string
    angle: string
    scriptPreview: string
  } | null>(null)
  const [rewriting, setRewriting] = useState(false)
  const [rewritingPreview, setRewritingPreview] = useState("")
  const [customRewrite, setCustomRewrite] = useState("")
  const [reviewItemId, setReviewItemId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null)
  const [pacingConfig, setPacingConfig] =
    useState<PlannerPacingConfig>(readLocalPacing)

  const activePlan = useMemo(
    () => plans.find((p) => p.id === activePlanId) ?? plans[0] ?? null,
    [plans, activePlanId]
  )

  const reviewItem = useMemo(
    () => activePlan?.items.find((i) => i.id === reviewItemId) ?? null,
    [activePlan, reviewItemId]
  )

  const standardAvailable =
    entitlementSummary.presenter.available + entitlementSummary.trial.available
  const cinematicAvailable = entitlementSummary.cinematic.available
  const totalAvailableCredits = standardAvailable + cinematicAvailable

  function persistProfile(next: BusinessProfile) {
    setProfile(next)
    try {
      localStorage.setItem(keys.profile, JSON.stringify(next))
    } catch {
      // Ignore
    }
    if (isLiveSupabase && authUser?.id) {
      const client = getSupabaseClient()
      if (client) {
        void client.from("planner_business_profiles").upsert(
          {
            user_id: authUser.id,
            role_label: next.roleLabel,
            website_url: next.websiteUrl,
            description: next.description,
            services: parseList(next.servicesText),
            audiences: parseList(next.audiencesText),
            goals: next.goals,
            tone: next.tone,
            market: next.market,
            language: next.language,
            brand_notes: next.brandNotes,
            website_evidence: next.websiteEvidence ? [next.websiteEvidence] : [],
            confirmed_at: next.confirmedAt ?? new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        )
      }
    }
  }

  function persistPlans(next: ContentPlan[]) {
    setPlans(next)
    try {
      localStorage.setItem(keys.plans, JSON.stringify(next.slice(0, 12)))
    } catch {
      // Ignore
    }
  }

  // Hydrate from Supabase if logged in live
  useEffect(() => {
    if (!isLiveSupabase || !authUser?.id) return
    const client = getSupabaseClient()
    if (!client) return
    let cancelled = false
    void (async () => {
      const { data: row } = await client
        .from("planner_business_profiles")
        .select("*")
        .eq("user_id", authUser.id)
        .maybeSingle()
      if (!cancelled && row) {
        const r = row as Record<string, unknown>
        const hydrated: BusinessProfile = {
          roleLabel: String(r.role_label || ""),
          websiteUrl: String(r.website_url || ""),
          description: String(r.description || ""),
          servicesText: Array.isArray(r.services) ? r.services.join("、") : "",
          audiencesText: Array.isArray(r.audiences) ? r.audiences.join("、") : "",
          goals: Array.isArray(r.goals) ? r.goals.map(String) : ["trust", "educate"],
          tone: String(r.tone || "conversational"),
          market: String(r.market || ""),
          language:
            r.language === "en" || r.language === "es" ? r.language : "zh-CN",
          brandNotes: String(r.brand_notes || ""),
          websiteEvidence:
            Array.isArray(r.website_evidence) && r.website_evidence[0]
              ? (r.website_evidence[0] as BusinessProfile["websiteEvidence"])
              : null,
          confirmedAt:
            typeof r.confirmed_at === "string" ? r.confirmed_at : null,
        }
        setProfile(hydrated)
        setPlanLang(hydrated.language)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isLiveSupabase, authUser?.id])

  // Sync admin-configured speaking pace for accurate duration preview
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
          config?: { pacing?: Partial<PlannerPacingConfig> }
        }
        if (!cancelled && payload.config?.pacing) {
          setPacingConfig({ ...DEFAULT_PLANNER_PACING, ...payload.config.pacing })
        }
      } catch {
        // Keep local fallback pacing
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isLiveSupabase])

  const profileReady = Boolean(
    profile.confirmedAt && (profile.roleLabel.trim() || profile.description.trim())
  )

  async function handleExtractWebsite() {
    const url = profile.websiteUrl.trim()
    if (!url) {
      toast.error(t("请先输入您的业务官网地址", "Please enter your website URL"))
      return
    }
    setExtractingWebsite(true)
    setWebsiteError(null)
    try {
      const token = await getAccessToken()
      const res = await fetch("/api/content-planner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "extract_website",
          url,
          language: profile.language,
        }),
      })
      const payload = (await res.json()) as {
        extracted?: {
          roleLabel?: string
          description?: string
          services?: string[]
          audiences?: string[]
          market?: string
          tone?: string
        }
        evidence?: { url: string; title: string; retrievedAt: string }
        message?: string
      }
      if (!res.ok || !payload.extracted) {
        setWebsiteError(
          t(
            "暂时无法读取该官网内容（可能受防爬限制或服务端尚未配置 AI 密钥），您可以直接切换到「手动描述业务」继续。",
            "We couldn't read that website right now. Switch to manual description to continue."
          )
        )
        return
      }
      const ext = payload.extracted
      setProfile((prev) => ({
        ...prev,
        roleLabel: ext.roleLabel || prev.roleLabel,
        description: ext.description || prev.description,
        servicesText: ext.services?.length
          ? ext.services.join(zh ? "、" : ", ")
          : prev.servicesText,
        audiencesText: ext.audiences?.length
          ? ext.audiences.join(zh ? "、" : ", ")
          : prev.audiencesText,
        market: ext.market || prev.market,
        tone: ext.tone || prev.tone,
        websiteEvidence: payload.evidence ?? null,
      }))
      toast.success(
        t(
          "已从官网提取业务摘要，请核对后保存",
          "Extracted business summary from your website—review and confirm below"
        )
      )
    } catch {
      setWebsiteError(
        t(
          "无法连接官网提取服务，您可直接手填业务简介继续。",
          "Couldn't reach the website reader. You can describe your business manually instead."
        )
      )
    } finally {
      setExtractingWebsite(false)
    }
  }

  function handleSaveProfile(goToPlan = true) {
    if (!profile.roleLabel.trim() && !profile.description.trim()) {
      toast.error(
        t(
          "请至少填写您的职业/行业或简短业务说明",
          "Please enter at least your role or a short business description"
        )
      )
      return
    }
    const confirmed: BusinessProfile = {
      ...profile,
      confirmedAt: new Date().toISOString(),
    }
    persistProfile(confirmed)
    setPlanLang(confirmed.language)
    toast.success(t("业务档案已保存", "Business profile saved"))
    if (goToPlan) setActiveTab("plan")
  }

  async function handleGeneratePlan() {
    if (!profile.roleLabel.trim() && !profile.description.trim()) {
      toast.error(t("请先完成业务档案", "Complete your business profile first"))
      setActiveTab("profile")
      return
    }
    setGenerating(true)
    setStreamingPreview(null)
    setFallbackNotice(null)
    const countNum = Number(planCount)
    const avoidTitles = plans
      .flatMap((p) => p.items.map((i) => i.title))
      .slice(0, 15)

    try {
      const token = await getAccessToken()
      const res = await fetch("/api/content-planner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "generate_plan",
          stream: true,
          count: countNum,
          language: planLang,
          focusNote,
          avoidTitles,
          profile: {
            roleLabel: profile.roleLabel,
            description: profile.description,
            services: parseList(profile.servicesText),
            audiences: parseList(profile.audiencesText),
            goals: profile.goals,
            tone: profile.tone,
            market: profile.market,
            brandNotes: profile.brandNotes,
          },
        }),
      })

      const contentType = res.headers.get("content-type") || ""
      if (res.ok && contentType.includes("text/event-stream")) {
        const now = new Date().toISOString()
        const planId = `plan-${Date.now()}`
        const streamedPlan: ContentPlan = {
          id: planId,
          periodLabel: makePeriodLabel(zh),
          focusNote: focusNote.trim(),
          language: planLang,
          modelUsed: "ai-flash",
          createdAt: now,
          items: [],
        }

        const basePlans = plans
        let streamError: string | null = null

        setPlans([streamedPlan, ...basePlans])
        setActivePlanId(planId)
        setStreamingPreview({ index: 0, title: "", angle: "", scriptPreview: "" })

        await consumeSseStream(res, (event, data) => {
          if (event === "preview") {
            setStreamingPreview({
              index: Number(data.index ?? streamedPlan.items.length),
              title: typeof data.title === "string" ? data.title : "",
              angle: typeof data.angle === "string" ? data.angle : "",
              scriptPreview:
                typeof data.scriptPreview === "string" ? data.scriptPreview : "",
            })
            return
          }

          if (event === "item" && data.item && typeof data.item === "object") {
            const raw = data.item as {
              title?: string
              angle?: string
              pillar?: string
              whySelected?: string
              suggestedStyle?: "presenter" | "cinematic"
              scriptText?: string
              claimNotes?: string[]
            }
            const itemId = `item-${Date.now()}-${streamedPlan.items.length + 1}`
            const itemScript = String(raw.scriptText || "")
            const builtItem: PlanItem = {
              id: itemId,
              title: String(raw.title || "Untitled topic"),
              angle: String(raw.angle || ""),
              pillar: String(raw.pillar || "Education"),
              whySelected: String(raw.whySelected || ""),
              suggestedStyle:
                raw.suggestedStyle === "cinematic" ? "cinematic" : "presenter",
              scriptText: itemScript,
              claimNotes: Array.isArray(raw.claimNotes)
                ? raw.claimNotes.map(String).filter(Boolean)
                : [],
              status: "draft_ready",
              versions: [
                {
                  id: `v1-${itemId}`,
                  text: itemScript,
                  note: zh ? "AI 初稿" : "AI initial draft",
                  createdAt: new Date().toISOString(),
                },
              ],
            }
            streamedPlan.items = [...streamedPlan.items, builtItem]
            setPlans([
              { ...streamedPlan, items: [...streamedPlan.items] },
              ...basePlans,
            ])
            if (streamedPlan.items.length < countNum) {
              setStreamingPreview({
                index: streamedPlan.items.length,
                title: "",
                angle: "",
                scriptPreview: "",
              })
            } else {
              setStreamingPreview(null)
            }
            return
          }

          if (event === "done") {
            if (typeof data.model === "string" && data.model) {
              streamedPlan.modelUsed = data.model
            }
            setStreamingPreview(null)
            return
          }

          if (event === "error") {
            streamError =
              typeof data.message === "string" ? data.message : "stream_error"
          }
        })

        setStreamingPreview(null)
        if (streamedPlan.items.length > 0) {
          persistPlans([
            { ...streamedPlan, items: [...streamedPlan.items] },
            ...basePlans,
          ])
          toast.success(
            t(
              `已生成 ${streamedPlan.items.length} 条个性化选题与完整口播稿`,
              `Prepared ${streamedPlan.items.length} personalized topics & scripts`
            )
          )
          return
        }
        // Revert empty shell if stream failed before first item
        setPlans(basePlans)
        if (streamError) {
          throw new Error(streamError)
        }
      } else {
        const payload = (await res.json()) as {
          items?: Array<{
            title: string
            angle: string
            pillar: string
            whySelected: string
            suggestedStyle: "presenter" | "cinematic"
            scriptText: string
            claimNotes?: string[]
          }>
          model?: string
          code?: string
        }

        if (res.ok && payload.items && payload.items.length > 0) {
          const now = new Date().toISOString()
          const nextPlan: ContentPlan = {
            id: `plan-${Date.now()}`,
            periodLabel: makePeriodLabel(zh),
            focusNote: focusNote.trim(),
            language: planLang,
            modelUsed: payload.model || "ai-flash",
            createdAt: now,
            items: payload.items.map((item, idx) => {
              const itemId = `item-${Date.now()}-${idx + 1}`
              return {
                id: itemId,
                title: item.title,
                angle: item.angle,
                pillar: item.pillar,
                whySelected: item.whySelected,
                suggestedStyle: item.suggestedStyle,
                scriptText: item.scriptText,
                claimNotes: item.claimNotes ?? [],
                status: "draft_ready",
                versions: [
                  {
                    id: `v1-${itemId}`,
                    text: item.scriptText,
                    note: zh ? "AI 初稿" : "AI initial draft",
                    createdAt: now,
                  },
                ],
              }
            }),
          }
          persistPlans([nextPlan, ...plans])
          setActivePlanId(nextPlan.id)
          toast.success(
            t(
              `已生成 ${nextPlan.items.length} 条个性化选题与完整口播稿`,
              `Prepared ${nextPlan.items.length} personalized topics & scripts`
            )
          )
          return
        }
      }

      // Graceful local demo fallback when server key is not yet set
      const localItems = buildLocalFallbackItems(
        profile,
        countNum,
        planLang,
        focusNote
      )
      const fallbackPlan: ContentPlan = {
        id: `plan-${Date.now()}`,
        periodLabel: makePeriodLabel(zh),
        focusNote: focusNote.trim(),
        language: planLang,
        modelUsed: "local-preview",
        createdAt: new Date().toISOString(),
        items: localItems,
      }
      persistPlans([fallbackPlan, ...plans])
      setActivePlanId(fallbackPlan.id)
      setFallbackNotice(
        t(
          "当前服务端尚未配置大模型 API Key（或处于本地演示模式），已为您生成本地结构化示例稿以便预览完整交互流程；管理员在「AI 模型配置」接入密钥后即可实时调用大模型。",
          "Server AI key is not configured yet (or running in local preview). Generated structured preview drafts so you can test the full review & handoff flow."
        )
      )
    } catch {
      const localItems = buildLocalFallbackItems(
        profile,
        countNum,
        planLang,
        focusNote
      )
      const fallbackPlan: ContentPlan = {
        id: `plan-${Date.now()}`,
        periodLabel: makePeriodLabel(zh),
        focusNote: focusNote.trim(),
        language: planLang,
        modelUsed: "local-preview",
        createdAt: new Date().toISOString(),
        items: localItems,
      }
      persistPlans([fallbackPlan, ...plans])
      setActivePlanId(fallbackPlan.id)
      setFallbackNotice(
        t(
          "暂未连通实时 AI 接口，已自动使用本地示例稿便于继续体验审稿与交接流程。",
          "Live AI endpoint unavailable—loaded local preview drafts so you can continue reviewing."
        )
      )
    } finally {
      setStreamingPreview(null)
      setGenerating(false)
    }
  }

  function updatePlanItem(
    planId: string,
    itemId: string,
    updater: (item: PlanItem) => PlanItem
  ) {
    setPlans((prev) => {
      const next = prev.map((p) =>
        p.id === planId
          ? {
              ...p,
              items: p.items.map((item) =>
                item.id === itemId ? updater(item) : item
              ),
            }
          : p
      )
      try {
        localStorage.setItem(keys.plans, JSON.stringify(next.slice(0, 12)))
      } catch {
        // Ignore
      }
      return next
    })
  }

  async function handleReplaceItem(item: PlanItem) {
    if (!activePlan) return
    const targetPlanId = activePlan.id
    const targetLang = activePlan.language
    setReplacingId(item.id)
    setReplacingPreview({
      itemId: item.id,
      title: "",
      angle: "",
      scriptPreview: "",
    })
    try {
      const token = await getAccessToken()
      const res = await fetch("/api/content-planner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "replace_item",
          stream: true,
          language: targetLang,
          focusNote: activePlan.focusNote,
          avoidTitles: activePlan.items.map((i) => i.title),
          profile: {
            roleLabel: profile.roleLabel,
            description: profile.description,
            services: parseList(profile.servicesText),
            audiences: parseList(profile.audiencesText),
            goals: profile.goals,
            tone: profile.tone,
            market: profile.market,
            brandNotes: profile.brandNotes,
          },
        }),
      })

      type ReplacementPayload = {
        title: string
        angle: string
        pillar: string
        whySelected: string
        suggestedStyle: "presenter" | "cinematic"
        scriptText: string
        claimNotes?: string[]
      }

      let replacement: ReplacementPayload | null = null
      const contentType = res.headers.get("content-type") || ""

      if (res.ok && contentType.includes("text/event-stream")) {
        let streamError: string | null = null
        await consumeSseStream(res, (event, data) => {
          if (event === "preview") {
            setReplacingPreview({
              itemId: item.id,
              title: typeof data.title === "string" ? data.title : "",
              angle: typeof data.angle === "string" ? data.angle : "",
              scriptPreview:
                typeof data.scriptPreview === "string" ? data.scriptPreview : "",
            })
            return
          }
          if (event === "item" && data.item && typeof data.item === "object") {
            const raw = data.item as Partial<ReplacementPayload>
            replacement = {
              title: String(raw.title || "Untitled topic"),
              angle: String(raw.angle || ""),
              pillar: String(raw.pillar || "Education"),
              whySelected: String(raw.whySelected || ""),
              suggestedStyle:
                raw.suggestedStyle === "cinematic" ? "cinematic" : "presenter",
              scriptText: String(raw.scriptText || ""),
              claimNotes: Array.isArray(raw.claimNotes)
                ? raw.claimNotes.map(String).filter(Boolean)
                : [],
            }
            return
          }
          if (event === "error") {
            streamError =
              typeof data.message === "string" ? data.message : "replace_failed"
          }
        })
        if (!replacement && streamError) {
          throw new Error(streamError)
        }
      } else {
        const payload = (await res.json()) as { items?: ReplacementPayload[] }
        if (res.ok && payload.items?.[0]) {
          replacement = payload.items[0]
        }
      }

      const finalReplacement =
        replacement ??
        buildLocalFallbackItems(
          profile,
          1,
          targetLang,
          activePlan.focusNote
        )[0]

      const now = new Date().toISOString()
      updatePlanItem(targetPlanId, item.id, () => ({
        ...item,
        title: finalReplacement.title,
        angle: finalReplacement.angle,
        pillar: finalReplacement.pillar,
        whySelected: finalReplacement.whySelected,
        suggestedStyle: finalReplacement.suggestedStyle,
        scriptText: finalReplacement.scriptText,
        claimNotes: finalReplacement.claimNotes ?? [],
        status: "draft_ready",
        versions: [
          {
            id: `v-${Date.now()}`,
            text: finalReplacement.scriptText,
            note: zh ? "换题生成" : "Replaced topic",
            createdAt: now,
          },
          ...item.versions,
        ],
      }))
      toast.success(
        t(
          "已替换该选题，其他稿件保持不变",
          "Topic replaced; all other items remain untouched"
        )
      )
    } catch {
      toast.error(t("换题失败，请重试", "Failed to replace topic"))
    } finally {
      setReplacingPreview(null)
      setReplacingId(null)
    }
  }

  async function handleAiRewrite(instruction: string, label: string) {
    if (!activePlan || !reviewItem) return
    const targetPlanId = activePlan.id
    const targetItemId = reviewItem.id
    const originalScript = reviewItem.scriptText
    setRewriting(true)
    setRewritingPreview("")
    try {
      const token = await getAccessToken()
      const res = await fetch("/api/content-planner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "rewrite_script",
          stream: true,
          title: reviewItem.title,
          scriptText: originalScript,
          instruction,
          language: activePlan.language,
        }),
      })

      const contentType = res.headers.get("content-type") || ""
      if (res.ok && contentType.includes("text/event-stream")) {
        let streamedText = ""
        let streamError: string | null = null

        await consumeSseStream(res, (event, data) => {
          if (event === "delta" && typeof data.text === "string") {
            streamedText += data.text
            setRewritingPreview(streamedText)
            return
          }

          if (event === "done" && typeof data.scriptText === "string") {
            streamedText = data.scriptText.trim()
            return
          }

          if (event === "error") {
            streamError =
              typeof data.message === "string" ? data.message : "rewrite_failed"
          }
        })

        if (streamError && !streamedText.trim()) {
          throw new Error(streamError)
        }

        const revised = streamedText.trim() || originalScript
        updatePlanItem(targetPlanId, targetItemId, (prev) => ({
          ...prev,
          scriptText: revised,
          status: "draft_ready",
          versions: [
            {
              id: `v-${Date.now()}`,
              text: revised,
              note: label,
              createdAt: new Date().toISOString(),
            },
            ...prev.versions,
          ],
        }))
        setCustomRewrite("")
        toast.success(t("已生成改稿新版本，请重新确认", "Revised version created"))
        return
      }

      const payload = (await res.json()) as { scriptText?: string }
      if (!res.ok || !payload.scriptText) {
        toast.info(
          t(
            "当前未连通实时 AI 改稿接口，您可以直接在下方文本框中手动修改并保存。",
            "Live AI rewrite endpoint is not configured yet—you can edit the script directly below."
          )
        )
        return
      }
      const revised = payload.scriptText.trim()
      updatePlanItem(targetPlanId, targetItemId, (prev) => ({
        ...prev,
        scriptText: revised,
        status: "draft_ready",
        versions: [
          {
            id: `v-${Date.now()}`,
            text: revised,
            note: label,
            createdAt: new Date().toISOString(),
          },
          ...prev.versions,
        ],
      }))
      setCustomRewrite("")
      toast.success(t("已生成改稿新版本，请重新确认", "Revised version created"))
    } catch {
      toast.error(t("改稿请求失败，请手动编辑或重试", "Rewrite failed"))
    } finally {
      setRewritingPreview("")
      setRewriting(false)
    }
  }

  function handleHandoffToProduction(item: PlanItem) {
    if (!activePlan) return
    if (totalAvailableCredits <= 0) {
      toast.error(
        t(
          "当前可用视频额度为 0，请先购买套餐后再提交制作（本脚本已为您安全保存）。",
          "No video credits available. Purchase a package first—your script stays saved here."
        )
      )
      return
    }
    updatePlanItem(activePlan.id, item.id, (prev) => ({
      ...prev,
      status: "handed_off",
    }))
    saveScriptHandoff({
      source: "planner",
      title: item.title,
      scriptText: item.scriptText,
      language:
        activePlan.language === "zh-CN"
          ? "zh"
          : activePlan.language === "es"
            ? "es"
            : "en",
      style: item.suggestedStyle,
      planItemId: item.id,
    })
    toast.success(
      t(
        "已将核准口播稿带入视频创建流程",
        "Approved script handed off to video creation"
      )
    )
    setWizardOpen(true)
  }

  async function handleCopy(item: PlanItem) {
    try {
      await navigator.clipboard.writeText(item.scriptText)
      setCopiedId(item.id)
      toast.success(t("已复制口播稿", "Script copied"))
      window.setTimeout(
        () => setCopiedId((prev) => (prev === item.id ? null : prev)),
        1800
      )
    } catch {
      toast.error(t("复制失败", "Copy failed"))
    }
  }

  function toggleGoal(goalId: string) {
    setProfile((prev) => {
      const exists = prev.goals.includes(goalId)
      const next = exists
        ? prev.goals.filter((g) => g !== goalId)
        : [...prev.goals, goalId]
      return { ...prev, goals: next.length ? next : ["trust"] }
    })
  }

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-3.5 py-4 sm:gap-6 sm:px-8 sm:py-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            {t("AI 内容策划", "AI Content Planner")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t(
              "基于您的业务档案，为您准备可直接制作的口播脚本。",
              "Tailored video topics and ready-to-read scripts built from your business profile."
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => {
              clearScriptHandoff()
              setWizardOpen(true)
            }}
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            {t("开始新视频", "Start a New Video")}
          </Button>
        </div>
      </div>

      {/* Real V6 Balance Strip (2 pools: Standard includes Trial, localized) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-medium text-muted-foreground">
            {t("当前可用视频额度：", "Available video credits:")}
          </span>
          <Badge variant="outline" className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <AppMorphIcon
              icon={
                standardAvailable > 0
                  ? v6BalancePoolMorphIcons.presenter.active
                  : v6BalancePoolMorphIcons.presenter.idle
              }
              spring={statusMorphSpring}
              size={13}
            />
            {t("AI 标准口播", "AI Presenter")}: {standardAvailable}
          </Badge>
          <Badge variant="outline" className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <AppMorphIcon
              icon={
                cinematicAvailable > 0
                  ? v6BalancePoolMorphIcons.cinematic.active
                  : v6BalancePoolMorphIcons.cinematic.idle
              }
              spring={statusMorphSpring}
              size={13}
            />
            {t("AI 电影口播", "AI Cinematic")}: {cinematicAvailable}
          </Badge>
        </div>
        {totalAvailableCredits === 0 && (
          <Button size="xs" variant="outline" asChild>
            <Link to={href("checkout")}>
              {t("去购买视频套餐", "Buy video credits")}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        )}
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "plan" | "profile" | "history")}
        className="flex flex-col gap-5"
      >
        <TabsList className="w-fit">
          <TabsTrigger value="plan">
            <Compass data-icon="inline-start" aria-hidden="true" />
            {t("本期内容计划", "Content Plan")}
          </TabsTrigger>
          <TabsTrigger value="profile">
            <SlidersHorizontal data-icon="inline-start" aria-hidden="true" />
            {t("业务档案", "Business Profile")}
          </TabsTrigger>
          <TabsTrigger value="history">
            <History data-icon="inline-start" aria-hidden="true" />
            {t("历史计划", "History")}
            {plans.length > 0 && (
              <span className="ml-1 font-mono text-[0.6875rem] text-muted-foreground tabular-nums">
                ({plans.length})
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Plan Workspace */}
        <TabsContent value="plan" className="m-0 flex flex-col gap-5">
          {!profileReady ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  {t(
                    "第一步：一次建立您的业务与内容档案",
                    "Step 1: Tell us once about your business"
                  )}
                </CardTitle>
                <CardDescription>
                  {t(
                    "输入官网地址由 AI 自动提取，或直接用几句话描述您的业务。确认后将长期复用。",
                    "Read from your website or describe what you do in a few lines. We'll reuse this for future plans."
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <ToggleGroup
                  type="single"
                  value={setupMode}
                  onValueChange={(v) => {
                    if (v === "website" || v === "manual") setSetupMode(v)
                  }}
                  variant="outline"
                  size="sm"
                >
                  <ToggleGroupItem value="website">
                    <Globe data-icon="inline-start" aria-hidden="true" />
                    {t("读取我的官网", "Use my website")}
                  </ToggleGroupItem>
                  <ToggleGroupItem value="manual">
                    <FilePenLine data-icon="inline-start" aria-hidden="true" />
                    {t("手动描述业务", "Describe manually")}
                  </ToggleGroupItem>
                </ToggleGroup>

                {setupMode === "website" && (
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="planner-website">
                        {t("业务官网 URL", "Business website URL")}
                      </FieldLabel>
                      <InputGroup>
                        <InputGroupAddon>
                          <Globe aria-hidden="true" />
                        </InputGroupAddon>
                        <InputGroupInput
                          id="planner-website"
                          value={profile.websiteUrl}
                          onChange={(e) =>
                            setProfile((prev) => ({
                              ...prev,
                              websiteUrl: e.target.value,
                            }))
                          }
                          placeholder="https://yourbusiness.com"
                        />
                        <InputGroupButton
                          type="button"
                          disabled={extractingWebsite}
                          onClick={() => void handleExtractWebsite()}
                        >
                          {extractingWebsite ? (
                            <Spinner data-icon="inline-start" />
                          ) : null}
                          {t("读取官网", "Read Website")}
                        </InputGroupButton>
                      </InputGroup>
                      <FieldDescription>
                        {t(
                          "仅读取公开网页内容生成可编辑建议，不自动发布或修改现有项目。",
                          "Reads public pages only to suggest editable fields."
                        )}
                      </FieldDescription>
                    </Field>
                  </FieldGroup>
                )}

                {websiteError && (
                  <Alert>
                    <Info aria-hidden="true" />
                    <AlertTitle>{t("官网未能自动读取", "Website unavailable")}</AlertTitle>
                    <AlertDescription>{websiteError}</AlertDescription>
                  </Alert>
                )}

                <FieldGroup className="grid gap-4 md:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="onboard-role">
                      {t("您的职业 / 行业定位", "What do you do?")}
                    </FieldLabel>
                    <Input
                      id="onboard-role"
                      value={profile.roleLabel}
                      onChange={(e) =>
                        setProfile((prev) => ({
                          ...prev,
                          roleLabel: e.target.value,
                        }))
                      }
                      placeholder={t(
                        "例如：住宅贷款顾问 / 豪宅经纪人 / 口腔诊所创始人",
                        "e.g. Mortgage Broker, Listing Agent, Dental Clinic Owner"
                      )}
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="onboard-market">
                      {t("服务地区 / 市场（可选）", "Market / Service area (Optional)")}
                    </FieldLabel>
                    <Input
                      id="onboard-market"
                      value={profile.market}
                      onChange={(e) =>
                        setProfile((prev) => ({
                          ...prev,
                          market: e.target.value,
                        }))
                      }
                      placeholder={t("例如：加州湾区 / 纽约 / 线上全国", "e.g. Bay Area, CA / Nationwide")}
                    />
                  </Field>

                  <Field className="md:col-span-2">
                    <FieldLabel htmlFor="onboard-desc">
                      {t("业务简介与核心优势", "Describe your business")}
                    </FieldLabel>
                    <Textarea
                      id="onboard-desc"
                      rows={3}
                      value={profile.description}
                      onChange={(e) =>
                        setProfile((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                      placeholder={t(
                        "简单介绍您提供什么服务、主要帮哪类客户解决什么问题...",
                        "Briefly describe your services and the main problems you solve for clients..."
                      )}
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="onboard-services">
                      {t("核心服务项（逗号分隔）", "Key services (comma-separated)")}
                    </FieldLabel>
                    <Input
                      id="onboard-services"
                      value={profile.servicesText}
                      onChange={(e) =>
                        setProfile((prev) => ({
                          ...prev,
                          servicesText: e.target.value,
                        }))
                      }
                      placeholder={t("例如：首套房贷款、DSCR 投资房融资", "e.g. DSCR loans, First-time buyer mortgages")}
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="onboard-audiences">
                      {t("理想客户画像", "Ideal customers")}
                    </FieldLabel>
                    <Input
                      id="onboard-audiences"
                      value={profile.audiencesText}
                      onChange={(e) =>
                        setProfile((prev) => ({
                          ...prev,
                          audiencesText: e.target.value,
                        }))
                      }
                      placeholder={t("例如：自雇业主、首次购房家庭", "e.g. Self-employed buyers, real estate investors")}
                    />
                  </Field>
                </FieldGroup>

                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {t("希望视频达成的目标（可多选）", "What should your videos achieve?")}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {GOAL_OPTIONS.map((g) => {
                      const active = profile.goals.includes(g.id)
                      return (
                        <Button
                          key={g.id}
                          type="button"
                          size="sm"
                          variant={active ? "default" : "outline"}
                          onClick={() => toggleGoal(g.id)}
                        >
                          <AppMorphIcon
                            icon={
                              active
                                ? v6CheckToggleMorphIcons.active
                                : v6CheckToggleMorphIcons.idle
                            }
                            spring={statusMorphSpring}
                            size={14}
                            data-icon="inline-start"
                          />
                          {zh ? g.zh : g.en}
                        </Button>
                      )
                    })}
                  </div>
                </div>
              </CardContent>
              <CardFooter className="justify-end border-t pt-4">
                <Button type="button" onClick={() => handleSaveProfile(true)}>
                  <Save data-icon="inline-start" aria-hidden="true" />
                  {t("确认档案并进入内容策划", "Save profile & continue")}
                </Button>
              </CardFooter>
            </Card>
          ) : (
            <>
              {/* Generator Control Card */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base font-semibold">
                    {t("准备下一批个性化视频内容", "Prepare your next batch of videos")}
                  </CardTitle>
                  <CardAction>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setActiveTab("profile")}
                    >
                      <SlidersHorizontal
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      {t("编辑业务档案", "Edit profile")}
                    </Button>
                  </CardAction>
                </CardHeader>

                <CardContent className="flex flex-col gap-4">
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="planner-focus">
                        {t("本期重点（可选）", "This month's focus (Optional)")}
                      </FieldLabel>
                      <Textarea
                        id="planner-focus"
                        rows={2}
                        value={focusNote}
                        onChange={(e) => setFocusNote(e.target.value)}
                        placeholder={t(
                          "留空则自动生成常青选题；可补充新品、活动或近期案例...",
                          "Leave blank for an evergreen mix, or note a new offer or recent case..."
                        )}
                      />
                    </Field>
                  </FieldGroup>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {t("生成条数", "Count")}
                        </span>
                        <ToggleGroup
                          type="single"
                          value={planCount}
                          onValueChange={(v) => {
                            if (v === "2" || v === "4" || v === "6")
                              setPlanCount(v)
                          }}
                          variant="outline"
                          size="sm"
                        >
                          <ToggleGroupItem value="2">2</ToggleGroupItem>
                          <ToggleGroupItem value="4">4</ToggleGroupItem>
                          <ToggleGroupItem value="6">6</ToggleGroupItem>
                        </ToggleGroup>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {t("口播语言", "Language")}
                        </span>
                        <ToggleGroup
                          type="single"
                          value={planLang}
                          onValueChange={(v) => {
                            if (v === "zh-CN" || v === "en" || v === "es")
                              setPlanLang(v)
                          }}
                          variant="outline"
                          size="sm"
                        >
                          <ToggleGroupItem value="zh-CN">中文</ToggleGroupItem>
                          <ToggleGroupItem value="en">EN</ToggleGroupItem>
                          <ToggleGroupItem value="es">ES</ToggleGroupItem>
                        </ToggleGroup>
                      </div>
                    </div>

                    <Button
                      type="button"
                      disabled={generating}
                      onClick={() => void handleGeneratePlan()}
                    >
                      {generating ? (
                        <Spinner data-icon="inline-start" />
                      ) : (
                        <Compass data-icon="inline-start" aria-hidden="true" />
                      )}
                      {generating
                        ? t("正在策划选题与口播稿...", "Preparing plan & scripts...")
                        : t("生成本期内容计划", "Prepare my content plan")}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {fallbackNotice && (
                <Alert>
                  <Info aria-hidden="true" />
                  <AlertTitle>
                    {t("本地预览模式提示", "Local preview drafts")}
                  </AlertTitle>
                  <AlertDescription>{fallbackNotice}</AlertDescription>
                </Alert>
              )}

              {/* Generated Plan Items */}
              {!activePlan ? (
                <Empty className="rounded-xl border bg-card py-14">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Compass aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>
                      {t("还没有已生成的内容计划", "No content plan yet")}
                    </EmptyTitle>
                    <EmptyDescription>
                      {t(
                        "点击上方「生成本期内容计划」，AI 将根据您的业务档案准备完整的选题与口播稿。",
                        "Click 'Prepare my content plan' above to generate tailored topics and spoken scripts."
                      )}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-foreground">
                      {activePlan.periodLabel}
                    </h3>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    {activePlan.items.map((item, index) => {
                      const isReplacingThis =
                        replacingId === item.id &&
                        replacingPreview?.itemId === item.id

                      if (isReplacingThis && replacingPreview) {
                        const wordCount =
                          activePlan.language === "zh-CN"
                            ? replacingPreview.scriptPreview.replace(/\s+/g, "")
                                .length
                            : replacingPreview.scriptPreview
                                .split(/\s+/)
                                .filter(Boolean).length
                        return (
                          <Card
                            key={item.id}
                            className="flex flex-col border-primary/30 bg-card/90"
                          >
                            <CardHeader className="gap-2">
                              <div className="flex items-center gap-1.5">
                                <Badge
                                  variant="outline"
                                  className="font-mono text-[0.6875rem] tabular-nums"
                                >
                                  #{String(index + 1).padStart(2, "0")}
                                </Badge>
                                <Badge
                                  variant="secondary"
                                  className="inline-flex items-center gap-1.5 text-[0.6875rem]"
                                >
                                  <Spinner className="size-3" />
                                  {t("正在重新撰写...", "Replacing live...")}
                                </Badge>
                              </div>
                              <CardTitle className="text-sm font-semibold leading-snug text-foreground [&_p]:m-0 [&_span]:!inline">
                                {replacingPreview.title ? (
                                  <AnimatedMarkdown
                                    key={`replace-title-${item.id}`}
                                    content={replacingPreview.title}
                                    animation={flowAnimation}
                                    sep="diff"
                                    animationDuration="0.45s"
                                    animationTimingFunction="ease-out"
                                  />
                                ) : (
                                  t("正在构思新选题...", "Drafting new topic...")
                                )}
                              </CardTitle>
                              <CardDescription className="min-h-8 text-xs leading-relaxed [&_p]:m-0 [&_span]:!inline">
                                {replacingPreview.angle ? (
                                  <AnimatedMarkdown
                                    key={`replace-angle-${item.id}`}
                                    content={replacingPreview.angle}
                                    animation={flowAnimation}
                                    sep="diff"
                                    animationDuration="0.45s"
                                    animationTimingFunction="ease-out"
                                  />
                                ) : (
                                  t("正在匹配切入角度...", "Finding a fresh angle...")
                                )}
                              </CardDescription>
                            </CardHeader>
                            <CardContent className="flex flex-1 flex-col pt-0">
                              <StreamingScriptViewport
                                streamKey={`replace-script-${item.id}`}
                                content={replacingPreview.scriptPreview}
                                placeholder={t(
                                  "正在组织口播内容...",
                                  "Composing spoken script..."
                                )}
                                animation={flowAnimation}
                                fadeTop
                                className="h-[104px] flex-1 rounded-lg border bg-muted/35 px-3 py-2 text-xs leading-relaxed text-muted-foreground"
                              />
                            </CardContent>
                            <CardFooter className="mt-auto justify-between gap-2 pt-2">
                              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                                {activePlan.language === "zh-CN"
                                  ? `已撰写 ${wordCount} 字`
                                  : `${wordCount} words drafted`}
                              </span>
                            </CardFooter>
                          </Card>
                        )
                      }

                      const estSec = estimateSeconds(
                        item.scriptText,
                        activePlan.language,
                        pacingConfig
                      )
                      const isReplacing = replacingId === item.id

                      return (
                        <Card
                          key={item.id}
                          className="flex flex-col transition-shadow hover:shadow-sm"
                        >
                          <CardHeader className="gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant="outline"
                                className="font-mono text-[0.6875rem] tabular-nums"
                              >
                                #{String(index + 1).padStart(2, "0")}
                              </Badge>
                              <Badge variant="secondary" className="text-[0.6875rem]">
                                {item.pillar}
                              </Badge>
                              {item.status === "handed_off" && (
                                <Badge variant="default" className="text-[0.6875rem]">
                                  {t("已带入制作", "Sent to production")}
                                </Badge>
                              )}
                            </div>

                            <CardTitle className="text-sm font-semibold leading-snug text-foreground">
                              {item.title}
                            </CardTitle>

                            <CardAction>
                              <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground tabular-nums">
                                <Clock className="size-3" aria-hidden="true" />
                                ~{estSec}s
                              </span>
                            </CardAction>

                            <CardDescription className="text-xs leading-relaxed">
                              {item.whySelected || item.angle}
                            </CardDescription>
                          </CardHeader>

                          <CardContent className="pt-0">
                            <div className="rounded-lg border bg-muted/30 px-3 py-2.5 text-xs leading-5 text-muted-foreground">
                              <p className="line-clamp-3">{item.scriptText}</p>
                            </div>
                          </CardContent>

                          <CardFooter className="mt-auto flex-wrap justify-between gap-2 pt-2">
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setReviewItemId(item.id)}
                              >
                                <FileText
                                  data-icon="inline-start"
                                  aria-hidden="true"
                                />
                                {t("审阅与改稿", "Review & edit")}
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={isReplacing}
                                onClick={() => void handleReplaceItem(item)}
                              >
                                {isReplacing ? (
                                  <Spinner data-icon="inline-start" />
                                ) : (
                                  <RefreshCw
                                    data-icon="inline-start"
                                    aria-hidden="true"
                                  />
                                )}
                                {t("换一题", "Replace")}
                              </Button>
                            </div>

                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleHandoffToProduction(item)}
                            >
                              {t("去制作", "Create video")}
                              <ArrowRight
                                data-icon="inline-end"
                                aria-hidden="true"
                              />
                            </Button>
                          </CardFooter>
                        </Card>
                      )
                    })}

                    {streamingPreview && (
                      <Card className="flex flex-col border-primary/30 bg-card/90">
                        <CardHeader className="gap-2">
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className="font-mono text-[0.6875rem] tabular-nums"
                            >
                              #{String(streamingPreview.index + 1).padStart(2, "0")}
                            </Badge>
                            <Badge
                              variant="secondary"
                              className="inline-flex items-center gap-1.5 text-[0.6875rem]"
                            >
                              <Spinner className="size-3" />
                              {t("正在实时撰写...", "Writing live...")}
                            </Badge>
                          </div>
                          <CardTitle className="text-sm font-semibold leading-snug text-foreground [&_p]:m-0 [&_span]:!inline">
                            {streamingPreview.title ? (
                              <AnimatedMarkdown
                                key={`title-${streamingPreview.index}`}
                                content={streamingPreview.title}
                                animation={flowAnimation}
                                sep="diff"
                                animationDuration="0.45s"
                                animationTimingFunction="ease-out"
                              />
                            ) : (
                              t("正在构思下一条选题...", "Drafting next topic...")
                            )}
                          </CardTitle>
                          <CardDescription className="min-h-8 text-xs leading-relaxed [&_p]:m-0 [&_span]:!inline">
                            {streamingPreview.angle ? (
                              <AnimatedMarkdown
                                key={`angle-${streamingPreview.index}`}
                                content={streamingPreview.angle}
                                animation={flowAnimation}
                                sep="diff"
                                animationDuration="0.45s"
                                animationTimingFunction="ease-out"
                              />
                            ) : (
                              t("正在匹配切入角度...", "Shaping the content angle...")
                            )}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-1 flex-col pt-0">
                          <StreamingScriptViewport
                            streamKey={`script-${streamingPreview.index}`}
                            content={streamingPreview.scriptPreview}
                            placeholder={t(
                              "正在组织口播内容...",
                              "Composing spoken script..."
                            )}
                            animation={flowAnimation}
                            fadeTop
                            className="h-[104px] flex-1 rounded-lg border bg-muted/35 px-3 py-2 text-xs leading-relaxed text-muted-foreground"
                          />
                        </CardContent>
                        <CardFooter className="mt-auto justify-between gap-2 pt-2">
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {activePlan.language === "zh-CN"
                              ? `已撰写 ${streamingPreview.scriptPreview.replace(/\s+/g, "").length} 字`
                              : `${streamingPreview.scriptPreview.split(/\s+/).filter(Boolean).length} words drafted`}
                          </span>
                        </CardFooter>
                      </Card>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </TabsContent>

        {/* Tab 2: Business Profile Settings */}
        <TabsContent value="profile" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                {t("业务与内容档案", "Business & Content Profile")}
              </CardTitle>
              <CardDescription>
                {t(
                  "修改档案仅影响后续新生成的计划，不会改变已提交或已交付的历史视频项目。",
                  "Updates apply to future plans only and never alter submitted video projects."
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <FieldGroup className="grid gap-4 md:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="prof-role">
                    {t("职业 / 行业定位", "Role / Profession")}
                  </FieldLabel>
                  <Input
                    id="prof-role"
                    value={profile.roleLabel}
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        roleLabel: e.target.value,
                      }))
                    }
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="prof-website">
                    {t("官网地址（可选）", "Website URL (Optional)")}
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupInput
                      id="prof-website"
                      value={profile.websiteUrl}
                      onChange={(e) =>
                        setProfile((prev) => ({
                          ...prev,
                          websiteUrl: e.target.value,
                        }))
                      }
                      placeholder="https://yourbusiness.com"
                    />
                    <InputGroupButton
                      type="button"
                      disabled={extractingWebsite}
                      onClick={() => void handleExtractWebsite()}
                    >
                      {extractingWebsite ? <Spinner data-icon="inline-start" /> : null}
                      {t("重新提取", "Re-scan")}
                    </InputGroupButton>
                  </InputGroup>
                </Field>

                <Field className="md:col-span-2">
                  <FieldLabel htmlFor="prof-desc">
                    {t("业务简介", "Business description")}
                  </FieldLabel>
                  <Textarea
                    id="prof-desc"
                    rows={3}
                    value={profile.description}
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="prof-services">
                    {t("核心服务", "Services")}
                  </FieldLabel>
                  <Input
                    id="prof-services"
                    value={profile.servicesText}
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        servicesText: e.target.value,
                      }))
                    }
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="prof-audiences">
                    {t("目标受众", "Target audiences")}
                  </FieldLabel>
                  <Input
                    id="prof-audiences"
                    value={profile.audiencesText}
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        audiencesText: e.target.value,
                      }))
                    }
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="prof-tone">
                    {t("口播语气风格", "Tone of voice")}
                  </FieldLabel>
                  <Select
                    value={profile.tone}
                    onValueChange={(v) =>
                      setProfile((prev) => ({ ...prev, tone: v }))
                    }
                  >
                    <SelectTrigger id="prof-tone" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {TONE_OPTIONS.map((opt) => (
                          <SelectItem key={opt.id} value={opt.id}>
                            {zh ? opt.zh : opt.en}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                <Field>
                  <FieldLabel htmlFor="prof-market">
                    {t("服务地区 / 市场", "Market / Service area")}
                  </FieldLabel>
                  <Input
                    id="prof-market"
                    value={profile.market}
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        market: e.target.value,
                      }))
                    }
                  />
                </Field>

                <Field className="md:col-span-2">
                  <FieldLabel htmlFor="prof-notes">
                    {t(
                      "品牌边界 / 不希望提及的话题（可选）",
                      "Brand guidelines / topics to avoid (Optional)"
                    )}
                  </FieldLabel>
                  <Textarea
                    id="prof-notes"
                    rows={2}
                    value={profile.brandNotes}
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        brandNotes: e.target.value,
                      }))
                    }
                    placeholder={t(
                      "例如：不承诺审批通过率、不谈具体利率数字、结尾统一引导私信预约...",
                      "e.g. No rate guarantees, include compliance disclaimer, invite viewers to book a call..."
                    )}
                  />
                </Field>
              </FieldGroup>
            </CardContent>
            <CardFooter className="justify-end border-t pt-4">
              <Button type="button" onClick={() => handleSaveProfile(false)}>
                <Save data-icon="inline-start" aria-hidden="true" />
                {t("保存业务档案", "Save profile")}
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* Tab 3: History */}
        <TabsContent value="history" className="m-0">
          {plans.length === 0 ? (
            <Empty className="rounded-xl border bg-card py-14">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <History aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>{t("暂无历史计划", "No saved plans yet")}</EmptyTitle>
                <EmptyDescription>
                  {t(
                    "您生成的每一期内容计划都会保存在这里，随时可以回看或继续制作。",
                    "Every content plan you generate is archived here for reuse."
                  )}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab("plan")}
                >
                  {t("前往生成计划", "Create a plan")}
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {plans.map((p) => (
                <Card key={p.id}>
                  <CardHeader>
                    <CardTitle className="text-sm font-semibold">
                      {p.periodLabel}
                    </CardTitle>
                    <CardDescription className="font-mono text-xs">
                      {new Date(p.createdAt).toLocaleDateString()} ·{" "}
                      {p.items.length} {t("条", "items")}
                    </CardDescription>
                  </CardHeader>
                  {p.focusNote && (
                    <CardContent className="pt-0 text-xs text-muted-foreground">
                      {t("本期重点：", "Focus: ")}
                      {p.focusNote}
                    </CardContent>
                  )}
                  <CardFooter className="justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setActivePlanId(p.id)
                        setActiveTab("plan")
                      }}
                    >
                      {t("打开此计划", "Open plan")}
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Script Review & Quick-Edit Sheet */}
      <Sheet
        open={Boolean(reviewItem && activePlan)}
        onOpenChange={(open) => !open && setReviewItemId(null)}
      >
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 sm:max-w-xl"
        >
          {reviewItem && activePlan && (
            <>
              <SheetHeader className="gap-2 border-b pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="text-xs">
                    {reviewItem.pillar}
                  </Badge>
                  <Badge variant="outline" className="font-mono text-xs tabular-nums">
                    ~{estimateSeconds(reviewItem.scriptText, activePlan.language, pacingConfig)}s
                  </Badge>
                </div>
                <SheetTitle className="text-base font-semibold leading-snug">
                  {reviewItem.title}
                </SheetTitle>
                <SheetDescription className="text-xs leading-relaxed">
                  {reviewItem.whySelected || reviewItem.angle}
                </SheetDescription>
              </SheetHeader>

              <ScrollArea className="flex-1">
                <div className="flex flex-col gap-5 px-6 py-5">
                  {/* One-click AI rewrites */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      {t("一键 AI 改稿", "One-click AI adjustments")}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {REWRITE_PRESETS.map((preset) => (
                        <Button
                          key={preset.id}
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={rewriting}
                          onClick={() =>
                            void handleAiRewrite(
                              zh ? preset.instructionZh : preset.instructionEn,
                              zh ? preset.zh : preset.en
                            )
                          }
                        >
                          {zh ? preset.zh : preset.en}
                        </Button>
                      ))}
                    </div>
                    <InputGroup className="mt-1">
                      <InputGroupInput
                        value={customRewrite}
                        onChange={(e) => setCustomRewrite(e.target.value)}
                        placeholder={t(
                          "输入修改要求，如：结尾加预约引导",
                          "Custom edit, e.g. add a booking CTA"
                        )}
                        className="text-xs placeholder:text-xs"
                      />
                      <InputGroupButton
                        type="button"
                        disabled={rewriting || !customRewrite.trim()}
                        onClick={() =>
                          void handleAiRewrite(
                            customRewrite.trim(),
                            t("自定义改稿", "Custom edit")
                          )
                        }
                      >
                        {rewriting ? <Spinner data-icon="inline-start" /> : null}
                        {t("改稿", "Apply")}
                      </InputGroupButton>
                    </InputGroup>
                  </div>

                  {/* Direct Script Editor with SmoothHeight transition */}
                  <FieldGroup>
                    <Field>
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor="review-script-editor">
                          {t("完整口播稿", "Full spoken script")}
                        </FieldLabel>
                        {rewriting && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Spinner className="size-3" />
                            {t("正在实时改写...", "Rewriting live...")}
                          </span>
                        )}
                      </div>
                      <SmoothHeight className="-mx-1">
                        {rewriting ? (
                          <motion.div
                            key="streaming-editor"
                            className="p-1"
                            initial={prefersReducedMotion ? false : { opacity: 0.7 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.18 }}
                          >
                            <StreamingScriptViewport
                              content={rewritingPreview}
                              placeholder={t(
                                "正在组织改稿内容...",
                                "Composing revised script..."
                              )}
                              animation={flowAnimation}
                              className="min-h-[240px] max-h-[520px] rounded-md border border-primary/35 bg-muted/25 px-3 py-2 text-sm leading-relaxed text-foreground"
                            />
                          </motion.div>
                        ) : (
                          <motion.div
                            key="textarea-editor"
                            className="p-1"
                            initial={prefersReducedMotion ? false : { opacity: 0.75 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.18 }}
                          >
                            <AutoGrowTextarea
                              id="review-script-editor"
                              value={reviewItem.scriptText}
                              onChange={(val) =>
                                updatePlanItem(activePlan.id, reviewItem.id, (prev) => ({
                                  ...prev,
                                  scriptText: val,
                                  status: "draft_ready",
                                }))
                              }
                              className="leading-relaxed"
                            />
                          </motion.div>
                        )}
                      </SmoothHeight>
                    </Field>
                  </FieldGroup>

                  {reviewItem.claimNotes.length > 0 && (
                    <Alert>
                      <Info aria-hidden="true" />
                      <AlertTitle>
                        {t("请核对以下事实要点", "Please verify these details")}
                      </AlertTitle>
                      <AlertDescription>
                        {reviewItem.claimNotes.join(" · ")}
                      </AlertDescription>
                    </Alert>
                  )}

                  {reviewItem.versions.length > 1 && (
                    <div className="flex flex-col gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <Layers className="size-3.5" aria-hidden="true" />
                        {t("版本历史", "Version history")} (
                        {reviewItem.versions.length})
                      </span>
                      <div className="flex flex-col gap-1.5">
                        {reviewItem.versions.slice(0, 5).map((ver, idx) => (
                          <div
                            key={ver.id}
                            className="flex items-center justify-between gap-2 rounded-lg border bg-muted/25 px-3 py-2 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <Badge
                                variant="outline"
                                className="font-mono text-[0.6875rem]"
                              >
                                v{reviewItem.versions.length - idx}
                              </Badge>
                              <span className="truncate text-foreground">
                                {ver.note}
                              </span>
                            </div>
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              onClick={() => {
                                updatePlanItem(
                                  activePlan.id,
                                  reviewItem.id,
                                  (prev) => ({
                                    ...prev,
                                    scriptText: ver.text,
                                    status: "draft_ready",
                                  })
                                )
                                toast.success(
                                  t("已恢复该版本，请重新确认", "Version restored")
                                )
                              }}
                            >
                              <RotateCcw
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              {t("恢复", "Restore")}
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>

              <SheetFooter className="border-t pt-4 sm:flex-row sm:justify-between">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopy(reviewItem)}
                >
                  <AppMorphIcon
                    icon={
                      copiedId === reviewItem.id
                        ? v6CopyMorphIcons.active
                        : v6CopyMorphIcons.idle
                    }
                    spring={statusMorphSpring}
                    size={14}
                    data-icon="inline-start"
                  />
                  {t("复制", "Copy")}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const target = reviewItem
                    setReviewItemId(null)
                    handleHandoffToProduction(target)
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

      <V6CreateWizardDialog open={wizardOpen} onOpenChange={setWizardOpen} />
    </main>
  )
}
