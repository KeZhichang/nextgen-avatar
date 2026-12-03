import { useMemo, useState } from "react"
import { Link } from "react-router"
import {
  ArrowRight,
  Clock,
  Info,
  Play,
  Plus,
  Film,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePortal } from "./demo"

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

export const V6_PRESENTER_PREVIEW_VIDEO =
  "/marketing/assets/media/6a985fcdcf28d63365089e91.mp4"
export const V6_CINEMATIC_PREVIEW_VIDEO =
  "/marketing/assets/media/6a96128a276f28ee53998d8f.mp4"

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

export function V6ContentAcademyPage() {
  const { t, href, zh } = usePortal()
  const [industry, setIndustry] = useState("all")
  const [previewItem, setPreviewItem] = useState<V6AcademyPreset | null>(null)

  const filtered = useMemo(
    () =>
      industry === "all"
        ? V6_ACADEMY_PRESETS
        : V6_ACADEMY_PRESETS.filter((item) => item.industryId === industry),
    [industry]
  )

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-3.5 py-4 sm:gap-6 sm:px-8 sm:py-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            {t("内容灵感库", "Content Academy")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t(
              "按行业浏览预设视频模版与脚本框架，一键带入创建流程。",
              "Browse preset industry video frameworks and launch straight into creation."
            )}
          </p>
        </div>
        <Button size="sm" asChild>
          <Link to={href("create")}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            {t("开始新视频", "Start a New Video")}
          </Link>
        </Button>
      </div>

      <Alert>
        <Info aria-hidden="true" />
        <AlertTitle>
          {t("精选行业灵感模板", "Featured industry templates")}
        </AlertTitle>
        <AlertDescription>
          {t(
            "挑选贴近您行业的参考主题，可直接带入新视频并按需微调大纲。",
            "Browse curated topic ideas for your industry and customize any outline for your next video."
          )}
        </AlertDescription>
      </Alert>

      <Tabs value={industry} onValueChange={setIndustry}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="all" className="text-xs">
            {t("全部行业", "All")}
          </TabsTrigger>
          {V6_INDUSTRIES.slice(0, 6).map((ind) => (
            <TabsTrigger key={ind.id} value={ind.id} className="text-xs">
              {zh ? ind.zh : ind.en}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {filtered.length === 0 ? (
        <Empty className="rounded-xl border bg-card py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Film aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{t("该行业暂无预设模版", "No presets in this category yet")}</EmptyTitle>
            <EmptyDescription>
              {t(
                "您可以直接切换到全部行业，或自拟主题开始新视频。",
                "Switch to All or start a custom video request directly."
              )}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button size="sm" variant="outline" onClick={() => setIndustry("all")}>
              {t("查看全部", "View all")}
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <Card key={item.id} className="group transition-shadow hover:shadow-md">
              <button
                type="button"
                onClick={() => setPreviewItem(item)}
                className="relative block aspect-video w-full overflow-hidden bg-foreground/95 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <img
                  src={item.coverImage}
                  alt={zh ? item.titleZh : item.titleEn}
                  className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-black/15 transition-colors group-hover:bg-black/30" />
                <Badge
                  variant="secondary"
                  className="pointer-events-none absolute top-2.5 left-2.5 bg-background/90 text-[11px] backdrop-blur-xs"
                >
                  {item.style === "cinematic" ? "AI Cinematic" : "AI Presenter"}
                </Badge>
                <span
                  aria-hidden="true"
                  className="absolute right-3 bottom-3 flex size-9 items-center justify-center rounded-full bg-foreground/85 text-background shadow-sm backdrop-blur-xs transition-transform group-hover:scale-105"
                >
                  <Play className="size-3.5 fill-current" />
                </span>
              </button>

              <CardHeader>
                <CardTitle className="line-clamp-2 text-sm font-semibold">
                  {zh ? item.titleZh : item.titleEn}
                </CardTitle>
                <CardAction>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    <Clock className="size-3" aria-hidden="true" />
                    {item.durationSeconds}s
                  </Badge>
                </CardAction>
                <CardDescription className="line-clamp-2 text-xs">
                  {zh ? item.summaryZh : item.summaryEn}
                </CardDescription>
              </CardHeader>

              <CardFooter className="mt-auto justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setPreviewItem(item)}
                >
                  {t("预览样片", "Preview")}
                </Button>
                <Button size="sm" asChild>
                  <Link to={href("create", { topic: item.id })}>
                    {t("使用此选题", "Use topic")}
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Preview Dialog with playable placeholder video & outline */}
      <Dialog
        open={Boolean(previewItem)}
        onOpenChange={(open) => !open && setPreviewItem(null)}
      >
        <DialogContent className="sm:max-w-xl">
          {previewItem && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {zh ? previewItem.titleZh : previewItem.titleEn}
                </DialogTitle>
                <DialogDescription>
                  {previewItem.style === "cinematic"
                    ? "AI Cinematic"
                    : "AI Presenter"}{" "}
                  · {previewItem.aspectRatio} · ~{previewItem.durationSeconds}s
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-4">
                <div className="aspect-video overflow-hidden rounded-lg bg-foreground">
                  <video
                    src={previewItem.previewVideo}
                    controls
                    playsInline
                    className="size-full object-cover"
                  />
                </div>
                <Separator />
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("参考脚本结构", "Suggested script structure")}
                  </span>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                    {zh ? previewItem.outlineZh : previewItem.outlineEn}
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewItem(null)}
                >
                  {t("关闭", "Close")}
                </Button>
                <Button asChild>
                  <Link to={href("create", { topic: previewItem.id })}>
                    {t("以此选题开始创建", "Create with this topic")}
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </Link>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </main>
  )
}
