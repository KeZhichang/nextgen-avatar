export const VIDEO_CREDIT_TYPES = ["presenter", "cinematic"] as const
export type VideoCreditType = (typeof VIDEO_CREDIT_TYPES)[number]

export type EntitlementType =
  | VideoCreditType
  | "trial"
  | "script_professional"
  | "script_creative"

export type EntitlementLedgerEvent =
  | "grant"
  | "reserve"
  | "consume"
  | "release"
  | "revoke"
  | "expire"
  | "admin_adjust"
  | "rollover"

export const LEDGER_EVENT_LABELS: Record<EntitlementLedgerEvent, { zh: string; en: string }> = {
  grant: { zh: "购买到账", en: "Purchase credited" },
  reserve: { zh: "制作占用", en: "Held for production" },
  consume: { zh: "成片交付", en: "Video delivered" },
  release: { zh: "取消返还", en: "Returned on cancellation" },
  revoke: { zh: "额度收回", en: "Credits removed" },
  expire: { zh: "到期失效", en: "Credits expired" },
  admin_adjust: { zh: "人工调整", en: "Manual adjustment" },
  rollover: { zh: "额度结转", en: "Credits carried forward" },
}

export type AvatarStatus =
  | "draft"
  | "preparing_candidates"
  | "awaiting_selection"
  | "ready"
  | "archived"

export type CandidateCategory = "front" | "side" | "half"

export type VideoProjectStatus =
  | "draft"
  | "payment_required"
  | "submitted"
  | "action_required_info"
  | "preparing_avatar"
  | "awaiting_identity"
  | "awaiting_script"
  | "in_production"
  | "pending_approval"
  | "ready_to_download"
  | "revision_in_progress"
  | "cancelled"

export type ProjectActionType =
  | "missing_info"
  | "identity_selection"
  | "script_approval"
  | "addon_payment"

export type ProjectActionStatus = "open" | "resolved" | "cancelled"

export type EntitlementGrantSpec = {
  type: EntitlementType
  quantity: number
  note?: string
  effectiveAt?: string
  expiresAt?: string | null
  idempotencyKey?: string
  metadata?: Record<string, unknown>
}

export type EntitlementBucket = {
  id: string
  userId: string
  sourceOrderId?: string | null
  entitlementType: EntitlementType
  grantedQty: number
  reservedQty: number
  usedQty: number
  revokedQty: number
  availableQty: number
  effectiveAt: string
  expiresAt?: string | null
  isRollover?: boolean
  idempotencyKey?: string | null
  metadata?: Record<string, unknown>
  createdAt: string
}

export type EntitlementLedgerEntry = {
  id: string
  userId: string
  bucketId?: string | null
  sourceOrderId?: string | null
  projectId?: string | null
  entitlementType: EntitlementType
  eventType: EntitlementLedgerEvent
  delta: number
  note: string
  actorUserId?: string | null
  createdAt: string
}

export type EntitlementTypeSummary = {
  granted: number
  available: number
  reserved: number
  used: number
  revoked: number
  upcoming: number
}

export type EntitlementSummaryMap = Record<EntitlementType, EntitlementTypeSummary>

export type UploadedMediaRef = {
  fileId: string
  name: string
  contentType: string
  size: number
  category?: CandidateCategory
  durationSec?: number
  scriptLocale?: "zh-CN" | "en" | "es"
  uploadedAt?: string
}

export type ConfirmedAvatarImage = {
  candidateId: string
  fileId: string
  fileName: string
  confirmedAt: string
}

export type AvatarProfile = {
  id: string
  userId: string
  versionNumber: number
  displayName: string
  status: AvatarStatus
  sourcePhotos: UploadedMediaRef[]
  voiceSample?: UploadedMediaRef | null
  appearancePreferences: string
  confirmedImages: Partial<Record<CandidateCategory, ConfirmedAvatarImage>>
  confirmedAt?: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type AvatarCandidateImage = {
  id: string
  slotIndex: number
  fileId: string
  fileName: string
  uploadedAt: string
}

export type AvatarCandidateSet = {
  id: string
  projectId: string
  avatarProfileId?: string | null
  clientId: string
  roundNumber: number
  category: CandidateCategory
  images: AvatarCandidateImage[]
  selectedImageId?: string | null
  replacementRequested: boolean
  replacementNote: string
  isPublished: boolean
  publishedAt?: string | null
  confirmedAt?: string | null
}

export type BrandProfile = {
  id: string
  userId: string
  label: string
  includeEndingCard: boolean
  displayName: string
  titleOrRole: string
  company: string
  phone: string
  publicEmail: string
  website: string
  includeLogo: boolean
  logoFileId?: string | null
  logoFileName?: string | null
  includeSubtitles: boolean
  isDefault: boolean
  updatedAt: string
}

export type ProjectAboutSnapshot = {
  fullName: string
  industry: string
  industryOther?: string
  company: string
  businessSummary: string
}

export type ProjectRawMaterials = {
  photos: UploadedMediaRef[]
  voice?: UploadedMediaRef | null
  authorizationVideo?: UploadedMediaRef | null
  appearancePreferences?: string
  saveAsDefaultAvatar?: boolean
}

export type CreativeBriefWardrobe =
  | "business_formal"
  | "business_casual"
  | "relaxed_approachable"
  | "my_own_reference"

export type CreativeBriefEnvironment =
  | "executive_office"
  | "modern_studio"
  | "luxury_interior"
  | "lifestyle_setting"
  | "my_own_reference"

export type CreativeBriefAppearance =
  | "keep_me_as_i_am"
  | "naturally_refined"
  | "professionally_polished"

export type CreativeBriefPerformance =
  | "confident_professional"
  | "warm_approachable"
  | "calm_authoritative"
  | "energetic_engaging"

export type ProjectCreativeBrief = {
  wardrobe: CreativeBriefWardrobe
  wardrobeReferenceFiles?: UploadedMediaRef[]
  environment: CreativeBriefEnvironment
  environmentReferenceFiles: UploadedMediaRef[]
  appearance: CreativeBriefAppearance
  performance: CreativeBriefPerformance
}

export const CREATIVE_BRIEF_WARDROBE_OPTIONS: ReadonlyArray<{
  value: CreativeBriefWardrobe
  zh: string
  en: string
}> = [
  { value: "business_formal", zh: "商务正装", en: "Business Formal" },
  { value: "business_casual", zh: "商务休闲", en: "Business Casual" },
  {
    value: "relaxed_approachable",
    zh: "轻松亲和",
    en: "Relaxed & Approachable",
  },
  { value: "my_own_reference", zh: "自定义参考服装", en: "My Own Reference" },
]

export const CREATIVE_BRIEF_ENVIRONMENT_OPTIONS: ReadonlyArray<{
  value: CreativeBriefEnvironment
  zh: string
  en: string
}> = [
  { value: "executive_office", zh: "高管办公室", en: "Executive Office" },
  { value: "modern_studio", zh: "现代演播室", en: "Modern Studio" },
  { value: "luxury_interior", zh: "轻奢室内空间", en: "Luxury Interior" },
  { value: "lifestyle_setting", zh: "生活化场景", en: "Lifestyle Setting" },
  { value: "my_own_reference", zh: "自定义参考场景", en: "My Own Reference" },
]

export const CREATIVE_BRIEF_APPEARANCE_OPTIONS: ReadonlyArray<{
  value: CreativeBriefAppearance
  zh: string
  en: string
}> = [
  { value: "keep_me_as_i_am", zh: "保持原貌", en: "Keep Me As I Am" },
  { value: "naturally_refined", zh: "自然精致", en: "Naturally Refined" },
  {
    value: "professionally_polished",
    zh: "专业精修",
    en: "Professionally Polished",
  },
]

export const CREATIVE_BRIEF_PERFORMANCE_OPTIONS: ReadonlyArray<{
  value: CreativeBriefPerformance
  zh: string
  en: string
}> = [
  {
    value: "confident_professional",
    zh: "自信专业",
    en: "Confident & Professional",
  },
  { value: "warm_approachable", zh: "温暖亲切", en: "Warm & Approachable" },
  { value: "calm_authoritative", zh: "沉稳权威", en: "Calm & Authoritative" },
  { value: "energetic_engaging", zh: "活力有感染力", en: "Energetic & Engaging" },
]

export function createDefaultCreativeBrief(): ProjectCreativeBrief {
  return {
    wardrobe: "business_formal",
    wardrobeReferenceFiles: [],
    environment: "executive_office",
    environmentReferenceFiles: [],
    appearance: "naturally_refined",
    performance: "confident_professional",
  }
}

function pickValidOption<T extends string>(
  value: unknown,
  options: ReadonlyArray<{ value: T }>,
  fallback: T
): T {
  return typeof value === "string" &&
    options.some((opt) => opt.value === value)
    ? (value as T)
    : fallback
}

export function normalizeCreativeBrief(
  raw?: Partial<ProjectCreativeBrief> | null
): ProjectCreativeBrief {
  const defaults = createDefaultCreativeBrief()
  return {
    wardrobe: pickValidOption(
      raw?.wardrobe,
      CREATIVE_BRIEF_WARDROBE_OPTIONS,
      defaults.wardrobe
    ),
    wardrobeReferenceFiles: Array.isArray(raw?.wardrobeReferenceFiles)
      ? raw.wardrobeReferenceFiles
      : [],
    environment: pickValidOption(
      raw?.environment,
      CREATIVE_BRIEF_ENVIRONMENT_OPTIONS,
      defaults.environment
    ),
    environmentReferenceFiles: Array.isArray(raw?.environmentReferenceFiles)
      ? raw.environmentReferenceFiles
      : [],
    appearance: pickValidOption(
      raw?.appearance,
      CREATIVE_BRIEF_APPEARANCE_OPTIONS,
      defaults.appearance
    ),
    performance: pickValidOption(
      raw?.performance,
      CREATIVE_BRIEF_PERFORMANCE_OPTIONS,
      defaults.performance
    ),
  }
}

export function getCreativeBriefLabels(
  brief: ProjectCreativeBrief,
  zh: boolean
): {
  wardrobe: string
  environment: string
  appearance: string
  performance: string
} {
  const normalized = normalizeCreativeBrief(brief)
  const findLabel = <T extends string>(
    val: T,
    options: ReadonlyArray<{ value: T; zh: string; en: string }>
  ) => {
    const matched = options.find((opt) => opt.value === val) ?? options[0]
    return zh ? matched.zh : matched.en
  }
  return {
    wardrobe: findLabel(normalized.wardrobe, CREATIVE_BRIEF_WARDROBE_OPTIONS),
    environment: findLabel(
      normalized.environment,
      CREATIVE_BRIEF_ENVIRONMENT_OPTIONS
    ),
    appearance: findLabel(
      normalized.appearance,
      CREATIVE_BRIEF_APPEARANCE_OPTIONS
    ),
    performance: findLabel(
      normalized.performance,
      CREATIVE_BRIEF_PERFORMANCE_OPTIONS
    ),
  }
}

export function getMissingCreativeBriefReferences(
  brief?: Partial<ProjectCreativeBrief> | null
): { wardrobe: boolean; environment: boolean } {
  const normalized = normalizeCreativeBrief(brief)
  return {
    wardrobe:
      normalized.wardrobe === "my_own_reference" &&
      (normalized.wardrobeReferenceFiles?.length ?? 0) === 0,
    environment:
      normalized.environment === "my_own_reference" &&
      normalized.environmentReferenceFiles.length === 0,
  }
}

export function formatSpokenLanguageLabel(
  spokenLanguage: string,
  spokenLanguageOther?: string,
  zh?: boolean
): string {
  if (spokenLanguage === "other") {
    return spokenLanguageOther?.trim() || (zh ? "其他语言" : "Other")
  }
  if (spokenLanguage === "zh-CN") {
    return zh ? "中文（普通话）" : "ZH-CN"
  }
  if (spokenLanguage === "en") {
    return zh ? "英语" : "EN"
  }
  if (spokenLanguage === "es") {
    return zh ? "西班牙语" : "ES"
  }
  if (spokenLanguage === "fr") {
    return zh ? "法语" : "FR"
  }
  return spokenLanguage.toUpperCase()
}

export type ProjectContentSpec = {
  entryMode: "own_script" | "help_write" | "find_topic"
  scriptOption: "supplied" | "professional" | "creative"
  optimizeFree: boolean
  scriptText: string
  ideaBrief: string
  topicId?: string
  topicTitle?: string
  spokenLanguage: string
  spokenLanguageOther?: string
  durationSeconds: number
  extraRuntimeBlocks: number
  aspectRatio: "9:16" | "16:9" | "1:1"
  auxiliaryFiles: UploadedMediaRef[]
  targetPublishDate?: string
  additionalNotes: string
  creativeBrief?: ProjectCreativeBrief
}

export type ProjectBrandingSpec = {
  includeEndingCard: boolean
  displayName: string
  titleOrRole: string
  company: string
  phone: string
  publicEmail: string
  website: string
  includeLogo: boolean
  logoFileId?: string | null
  logoFileName?: string | null
  includeSubtitles: boolean
  teamNote: string
  saveAsBrandProfile: boolean
}

export type ProjectDeliveryVersion = {
  id: string
  versionCode: string
  fileId: string
  fileName: string
  aspectRatio: string
  resolution: string
  notes: string
  uploadedBy: string
  createdAt: string
  isRevision: boolean
  approvalStatus?: "pending" | "approved" | "rejected"
  reviewedBy?: string | null
  reviewedAt?: string | null
  reviewNote?: string | null
}

export function isDeliveryApproved(delivery: ProjectDeliveryVersion): boolean {
  return (
    delivery.approvalStatus !== "pending" &&
    delivery.approvalStatus !== "rejected"
  )
}

export function getApprovedDeliveries(
  deliveries: ProjectDeliveryVersion[]
): ProjectDeliveryVersion[] {
  return deliveries.filter(isDeliveryApproved)
}

export function getPendingDelivery(
  deliveries: ProjectDeliveryVersion[]
): ProjectDeliveryVersion | undefined {
  for (let i = deliveries.length - 1; i >= 0; i -= 1) {
    if (deliveries[i]?.approvalStatus === "pending") {
      return deliveries[i]
    }
  }
  return undefined
}

export function getNextDeliveryVersionCode(
  deliveries: ProjectDeliveryVersion[]
): string {
  return `v${getApprovedDeliveries(deliveries).length + 1}.0`
}

export type VideoProject = {
  id: string
  clientId: string
  clientName?: string
  sourceOrderId?: string | null
  entitlementBucketId?: string | null
  scriptBucketId?: string | null
  entitlementType: "presenter" | "cinematic" | "trial"
  videoStyle: "presenter" | "cinematic"
  isTrial: boolean
  avatarProfileId?: string | null
  usesExistingAvatar: boolean
  brandProfileId?: string | null
  assignedMemberId?: string | null
  assignedMemberName?: string
  teamId?: string | null
  status: VideoProjectStatus
  currentStep: number
  title: string
  aboutSnapshot: ProjectAboutSnapshot
  rawMaterials: ProjectRawMaterials
  contentSpec: ProjectContentSpec
  brandingSpec: ProjectBrandingSpec
  approvedScriptText?: string | null
  scriptApprovedAt?: string | null
  estimatedDeliveryDate?: string | null
  addonDueCents: number
  addonPaymentSessionId?: string | null
  deliveries: ProjectDeliveryVersion[]
  entitlementReservedAt?: string | null
  entitlementConsumedAt?: string | null
  submittedAt?: string | null
  deliveredAt?: string | null
  createdAt: string
  updatedAt: string
}

export type ProjectActionItem = {
  id: string
  projectId: string
  clientId: string
  actionType: ProjectActionType
  status: ProjectActionStatus
  titleZh: string
  titleEn: string
  instructionsZh: string
  instructionsEn: string
  payload: Record<string, unknown>
  response: Record<string, unknown>
  createdAt: string
  resolvedAt?: string | null
}

export type ProjectNote = {
  id: string
  projectId: string
  authorUserId?: string | null
  authorSide: "client" | "studio"
  authorName: string
  stage: "brief" | "identity" | "production" | "revision" | "delivery" | "general"
  timecode?: string | null
  body: string
  attachments: UploadedMediaRef[]
  createdAt: string
}

export type ConsentRecord = {
  id: string
  userId: string
  projectId?: string | null
  avatarProfileId?: string | null
  consentType:
    | "likeness_voice_processing"
    | "digital_avatar_creation"
    | "service_terms"
    | "future_reuse"
    | "public_showcase"
  termsVersion: string
  signerName: string
  assetRefs: string[]
  accepted: boolean
  acceptedAt: string
  revokedAt?: string | null
}

export const V6_TERMS_VERSION = "2026-11-19-final"

export function buildVideoAuthorizationStatement(
  legalName?: string,
  clientName?: string
): string {
  const name = legalName?.trim() || "[your full legal name]"
  const trimmedClient = clientName?.trim()
  if (trimmedClient) {
    return `My name is ${name}. I am the person whose likeness and voice will be used. The purchasing client is ${trimmedClient}. I authorize 2301 Pictures, Inc. to create and use an AI avatar and AI voice of me for the videos requested by ${trimmedClient}.`
  }
  return `My name is ${name}. I am the person whose likeness and voice will be used. I authorize 2301 Pictures, Inc. to create and use an AI avatar and AI voice of me for the videos requested by me.`
}

/** Verbatim V6 voice reading scripts (MUST keep original text intact) */
export const V6_VOICE_READING_SCRIPTS = {
  "zh-CN": {
    label: "中文",
    text: "早上，我骑车去附近的咖啡馆吃早餐，点了三片葡萄干面包和一杯热牛奶。窗外绿树成荫，心情真好！",
  },
  en: {
    label: "English",
    text: "Good morning! I usually enjoy breakfast at this cozy café. They serve hot coffee, fresh bread, and peach jam for three dollars. How about joining me?",
  },
  es: {
    label: "Español",
    text: "Hoy desayuné en mi cafetería favorita. Pedí churros, café y jugo de naranja por cinco dólares. ¡Qué rico! ¿Vamos juntos mañana?",
  },
} as const

export const V6_PHOTO_QUALITY_REMINDER = {
  titleEn: "Great photos make great videos.",
  titleZh: "优质照片是优质视频的基础。",
  bodyEn:
    "Your digital avatar videos are created using your reference photos. The clarity, lighting, and accuracy of these images directly affect how closely your avatar resembles you and how natural your finished videos look. Please make sure your uploaded photos clearly and accurately represent your appearance.",
  bodyZh:
    "数字人视频基于您提供的参考照片制作。照片的清晰度、光线及人物特征的准确性，会直接影响数字人的相似度、真实感及最终视频效果。请确保上传的照片能够清晰、真实地呈现您的形象。",
} as const

export const V6_IDENTITY_CONFIRM_REMINDER = {
  en: "Your videos will be generated entirely from this selected look photo. Confirm your selection to begin formal production.",
  zh: "视频将完全基于您选择的这张定妆照生成，确认选择后即可进入正式制作。",
} as const

export const V6_SUBMITTED_FIRST_TIME_NOTICE = {
  en: "Your request has been submitted. Our team will prepare 6 look photos for you to choose 1 before formal production begins.",
  zh: "您的制作需求已提交。我们的团队将为您制作 6 张定妆照候选图，准备完成后将第一时间通过站内和邮件通知您 6 选 1 确认。",
} as const

export const V6_STATUS_META: Record<
  VideoProjectStatus,
  { zh: string; en: string; owner: "client" | "studio" | "none" }
> = {
  draft: { zh: "草稿", en: "Draft", owner: "client" },
  payment_required: { zh: "待付款", en: "Payment required", owner: "client" },
  submitted: { zh: "已提交", en: "Request submitted", owner: "studio" },
  action_required_info: {
    zh: "待补充资料",
    en: "Action required: More information needed",
    owner: "client",
  },
  preparing_avatar: {
    zh: "准备定妆照候选图",
    en: "Preparing look photos",
    owner: "studio",
  },
  awaiting_identity: {
    zh: "确认定妆照（6 选 1）",
    en: "Confirm look photo",
    owner: "client",
  },
  awaiting_script: {
    zh: "待台词确认",
    en: "Review your script",
    owner: "client",
  },
  in_production: { zh: "正式制作中", en: "In production", owner: "studio" },
  pending_approval: {
    zh: "待审批交付",
    en: "Pending approval",
    owner: "studio",
  },
  ready_to_download: {
    zh: "已交付 · 可下载",
    en: "Ready to download",
    owner: "client",
  },
  revision_in_progress: {
    zh: "修改制作中",
    en: "Revision in progress",
    owner: "studio",
  },
  cancelled: { zh: "已取消", en: "Cancelled", owner: "none" },
}

/** Unified V6 spring physics — reuse across ALL tabs, radio cards, step transitions, and modals */
export const v6SpringTransition = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.88,
}

export const v6StepSlideVariants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 20 : -20,
  }),
  center: {
    opacity: 1,
    x: 0,
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -20 : 20,
  }),
}
