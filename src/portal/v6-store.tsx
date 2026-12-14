import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import type { SupabaseClient } from "@supabase/supabase-js"

import { getSupabaseClient, studioSession } from "@/lib/supabase"
import { withPortalBase } from "@/lib/portal-path"
import { useDemo } from "./demo"
import { createDemoProjectScenarios, demoFinalVideo } from "./v6-demo-scenarios"
import {
  computeExtraRuntimeBlocks,
  consumeBucketInMemory,
  grantBucketsInMemory,
  releaseBucketInMemory,
  reserveBucketInMemory,
  resolveOrderEntitlementGrants,
  revokeAvailableBucketsInMemory,
  sortBucketsForDeduction,
  summarizeEntitlementBuckets,
} from "./v6-entitlements"
import {
  createDefaultCreativeBrief,
  getApprovedDeliveries,
  getNextDeliveryVersionCode,
  normalizeCreativeBrief,
  V6_TERMS_VERSION,
  type AvatarCandidateImage,
  type AvatarCandidateSet,
  type AvatarProfile,
  type ProjectRawMaterials,
  type BrandProfile,
  type CandidateCategory,
  type ConsentRecord,
  type EntitlementBucket,
  type EntitlementLedgerEntry,
  type EntitlementSummaryMap,
  type EntitlementType,
  type ProjectActionItem,
  type ProjectBrandingSpec,
  type ProjectContentSpec,
  type ProjectDeliveryVersion,
  type ProjectNote,
  type UploadedMediaRef,
  type VideoProject,
  type VideoProjectStatus,
  type VideoCreditType,
} from "./v6-types"

export const V6_ORDER_GRANT_EVENT = "nextgen:v6-order-grant"

export type V6OrderGrantEventDetail = {
  orderId: string
  userId?: string
  planId: string
  addonIds: string[]
  videoCount: number
}

export function dispatchV6OrderGrant(detail: V6OrderGrantEventDetail) {
  if (typeof window === "undefined") return
  window.dispatchEvent(
    new CustomEvent<V6OrderGrantEventDetail>(V6_ORDER_GRANT_EVENT, { detail })
  )
}

const STORAGE_KEY = "nextgen_v6_studio_state_v1"
const DEMO_IDENTITY_PROJECT_ID = "v6-proj-identity-demo"
const LEGACY_DEMO_VIDEO = "/portal-media/demo-master-preview.mp4"

type LocalV6State = {
  hasDemoScenarios?: boolean
  buckets: EntitlementBucket[]
  ledger: EntitlementLedgerEntry[]
  avatars: AvatarProfile[]
  brandProfiles: BrandProfile[]
  projects: VideoProject[]
  candidateSets: AvatarCandidateSet[]
  actionItems: ProjectActionItem[]
  notes: ProjectNote[]
  consents: ConsentRecord[]
}

function emptyStudioState(): LocalV6State {
  return {
    buckets: [],
    ledger: [],
    avatars: [],
    brandProfiles: [],
    projects: [],
    candidateSets: [],
    actionItems: [],
    notes: [],
    consents: [],
  }
}

function nowIso() {
  return new Date().toISOString()
}

function makeId(prefix: string) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

export function createDefaultContentSpec(): ProjectContentSpec {
  return {
    entryMode: "own_script",
    scriptOption: "supplied",
    optimizeFree: true,
    scriptText: "",
    ideaBrief: "",
    spokenLanguage: "en",
    spokenLanguageOther: "",
    durationSeconds: 60,
    extraRuntimeBlocks: 0,
    aspectRatio: "9:16",
    auxiliaryFiles: [],
    targetPublishDate: "",
    additionalNotes: "",
    creativeBrief: createDefaultCreativeBrief(),
  }
}

export function createDefaultBrandingSpec(
  brand?: BrandProfile | null
): ProjectBrandingSpec {
  return {
    includeEndingCard: brand?.includeEndingCard ?? true,
    displayName: brand?.displayName ?? "",
    titleOrRole: brand?.titleOrRole ?? "",
    company: brand?.company ?? "",
    phone: brand?.phone ?? "",
    publicEmail: brand?.publicEmail ?? "",
    website: brand?.website ?? "",
    includeLogo: brand?.includeLogo ?? false,
    logoFileId: brand?.logoFileId ?? null,
    logoFileName: brand?.logoFileName ?? null,
    includeSubtitles: brand?.includeSubtitles ?? true,
    teamNote: "",
    saveAsBrandProfile: !brand,
  }
}

function demoCandidatePhotoUrl(
  category: CandidateCategory,
  slotIndex: number
): string {
  const clamped = ((Math.max(1, slotIndex) - 1) % 6) + 1
  return `/portal-media/demo-candidates/${category}-${clamped}.jpg`
}

function buildDemoCandidateImages(
  category: CandidateCategory,
  roundNumber: number
): AvatarCandidateImage[] {
  const ts = nowIso()

  return Array.from({ length: 6 }, (_, index) => {
    const num = index + 1
    return {
      id: `cand-${category}-r${roundNumber}-${num}`,
      slotIndex: num,
      fileId: demoCandidatePhotoUrl(category, num),
      fileName: `${category}-option-${num}.jpg`,
      uploadedAt: ts,
    }
  })
}

function createInitialMockState(userId: string, clientName: string): LocalV6State {
  const ts = nowIso()
  const project1Id = DEMO_IDENTITY_PROJECT_ID
  const project2Id = "v6-proj-ready-demo"
  const avatarDraftId = "v6-avatar-v1"
  const brandId = "v6-brand-default"

  const buckets: EntitlementBucket[] = [
    {
      id: "bkt-mock-presenter",
      userId,
      sourceOrderId: "NG-2026-001",
      entitlementType: "presenter",
      grantedQty: 4,
      reservedQty: 1,
      usedQty: 0,
      revokedQty: 0,
      availableQty: 3,
      effectiveAt: ts,
      expiresAt: null,
      isRollover: false,
      idempotencyKey: "mock-seed:presenter:1",
      createdAt: ts,
    },
    {
      id: "bkt-mock-cinematic",
      userId,
      sourceOrderId: "NG-2026-002",
      entitlementType: "cinematic",
      grantedQty: 2,
      reservedQty: 0,
      usedQty: 1,
      revokedQty: 0,
      availableQty: 1,
      effectiveAt: ts,
      expiresAt: null,
      isRollover: false,
      idempotencyKey: "mock-seed:cinematic:1",
      createdAt: ts,
    },
    {
      id: "bkt-mock-trial",
      userId,
      sourceOrderId: "NG-2026-TRIAL",
      entitlementType: "trial",
      grantedQty: 1,
      reservedQty: 0,
      usedQty: 0,
      revokedQty: 0,
      availableQty: 1,
      effectiveAt: ts,
      expiresAt: null,
      isRollover: false,
      idempotencyKey: "mock-seed:trial:1",
      createdAt: ts,
    },
    {
      id: "bkt-mock-script",
      userId,
      sourceOrderId: "NG-2026-001",
      entitlementType: "script_professional",
      grantedQty: 2,
      reservedQty: 0,
      usedQty: 0,
      revokedQty: 0,
      availableQty: 2,
      effectiveAt: ts,
      expiresAt: null,
      isRollover: false,
      idempotencyKey: "mock-seed:script_professional:1",
      createdAt: ts,
    },
  ]

  const ledger: EntitlementLedgerEntry[] = [
    {
      id: "ldg-mock-1",
      userId,
      bucketId: "bkt-mock-presenter",
      sourceOrderId: "NG-2026-001",
      projectId: null,
      entitlementType: "presenter",
      eventType: "grant",
      delta: 4,
      note: "Presenter Monthly (4 videos)",
      createdAt: ts,
    },
    {
      id: "ldg-mock-2",
      userId,
      bucketId: "bkt-mock-presenter",
      sourceOrderId: "NG-2026-001",
      projectId: project1Id,
      entitlementType: "presenter",
      eventType: "reserve",
      delta: -1,
      note: "Reserved for digital identity demo project",
      createdAt: ts,
    },
    {
      id: "ldg-mock-3",
      userId,
      bucketId: "bkt-mock-cinematic",
      sourceOrderId: "NG-2026-002",
      projectId: null,
      entitlementType: "cinematic",
      eventType: "grant",
      delta: 2,
      note: "Hybrid / Cinematic allocation",
      createdAt: ts,
    },
    {
      id: "ldg-mock-4",
      userId,
      bucketId: "bkt-mock-cinematic",
      sourceOrderId: "NG-2026-002",
      projectId: project2Id,
      entitlementType: "cinematic",
      eventType: "consume",
      delta: -1,
      note: "Consumed on initial delivery",
      createdAt: ts,
    },
  ]

  const brandProfiles: BrandProfile[] = [
    {
      id: brandId,
      userId,
      label: "Primary Business Card",
      includeEndingCard: true,
      displayName: clientName || "Alex Rivera",
      titleOrRole: "Managing Partner",
      company: "Northstar Advisory",
      phone: "(415) 555-0194",
      publicEmail: "alex@northstaradvisory.com",
      website: "northstaradvisory.com",
      includeLogo: false,
      logoFileId: null,
      logoFileName: null,
      includeSubtitles: true,
      isDefault: true,
      updatedAt: ts,
    },
  ]

  const avatars: AvatarProfile[] = [
    {
      id: avatarDraftId,
      userId,
      versionNumber: 1,
      displayName: "Digital Avatar v1",
      status: "awaiting_selection",
      sourcePhotos: [],
      voiceSample: null,
      appearancePreferences: "Warm studio lighting, crisp business casual jacket.",
      confirmedImages: {},
      confirmedAt: null,
      isActive: false,
      createdAt: ts,
      updatedAt: ts,
    },
  ]

  const candidateSets: AvatarCandidateSet[] = [
    {
      id: "cset-demo-front",
      projectId: project1Id,
      avatarProfileId: avatarDraftId,
      clientId: userId,
      roundNumber: 1,
      category: "front",
      images: buildDemoCandidateImages("front", 1),
      selectedImageId: null,
      replacementRequested: false,
      replacementNote: "",
      isPublished: true,
      publishedAt: ts,
      confirmedAt: null,
    },
  ]

  const projects: VideoProject[] = [
    {
      id: project1Id,
      clientId: userId,
      clientName,
      sourceOrderId: "NG-2026-001",
      entitlementBucketId: "bkt-mock-presenter",
      scriptBucketId: null,
      entitlementType: "presenter",
      videoStyle: "presenter",
      isTrial: false,
      avatarProfileId: avatarDraftId,
      usesExistingAvatar: false,
      brandProfileId: brandId,
      assignedMemberId: "tm-2",
      assignedMemberName: "Producer Lin",
      teamId: null,
      status: "awaiting_identity",
      currentStep: 7,
      title: "Q4 Market Outlook — 60s Presenter Brief",
      aboutSnapshot: {
        fullName: clientName || "Alex Rivera",
        industry: "Finance & Wealth Management",
        company: "Northstar Advisory",
        businessSummary:
          "Helping founders and executives structure tax-efficient portfolios and quarterly liquidity plans.",
      },
      rawMaterials: {
        photos: [],
        voice: null,
        appearancePreferences: "Warm studio lighting, crisp business casual jacket.",
      },
      contentSpec: {
        ...createDefaultContentSpec(),
        scriptText:
          "Three shifts are reshaping Q4 cash management for founders. Here is what to review before year-end...",
        aspectRatio: "9:16",
        durationSeconds: 60,
      },
      brandingSpec: createDefaultBrandingSpec(brandProfiles[0]),
      approvedScriptText:
        "Three shifts are reshaping Q4 cash management for founders. Here is what to review before year-end...",
      scriptApprovedAt: ts,
      estimatedDeliveryDate: "Within 48h after identity confirmation",
      addonDueCents: 0,
      addonPaymentSessionId: null,
      deliveries: [],
      entitlementReservedAt: ts,
      entitlementConsumedAt: null,
      submittedAt: ts,
      deliveredAt: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: project2Id,
      clientId: userId,
      clientName,
      sourceOrderId: "NG-2026-002",
      entitlementBucketId: "bkt-mock-cinematic",
      scriptBucketId: null,
      entitlementType: "cinematic",
      videoStyle: "cinematic",
      isTrial: false,
      avatarProfileId: null,
      usesExistingAvatar: true,
      brandProfileId: brandId,
      assignedMemberId: "tm-2",
      assignedMemberName: "Producer Lin",
      teamId: null,
      status: "ready_to_download",
      currentStep: 7,
      title: "Client Welcome & Brand Story (Cinematic)",
      aboutSnapshot: {
        fullName: clientName || "Alex Rivera",
        industry: "Finance & Wealth Management",
        company: "Northstar Advisory",
        businessSummary:
          "Helping founders and executives structure tax-efficient portfolios and quarterly liquidity plans.",
      },
      rawMaterials: { photos: [], voice: null },
      contentSpec: {
        ...createDefaultContentSpec(),
        scriptText:
          "Welcome to Northstar Advisory. Every decision starts with clarity...",
        aspectRatio: "16:9",
        durationSeconds: 60,
      },
      brandingSpec: createDefaultBrandingSpec(brandProfiles[0]),
      approvedScriptText:
        "Welcome to Northstar Advisory. Every decision starts with clarity...",
      scriptApprovedAt: ts,
      estimatedDeliveryDate: null,
      addonDueCents: 0,
      addonPaymentSessionId: null,
      deliveries: [
        {
          id: "del-demo-v1",
          versionCode: "v1.0",
          fileId: demoFinalVideo,
          fileName: "northstar-brand-story-final.mp4",
          aspectRatio: "16:9",
          resolution: "original",
          notes: "Initial master delivery with warm color grade and burned-in subtitles.",
          uploadedBy: "Producer Lin",
          createdAt: ts,
          isRevision: false,
        },
      ],
      entitlementReservedAt: ts,
      entitlementConsumedAt: ts,
      submittedAt: ts,
      deliveredAt: ts,
      createdAt: ts,
      updatedAt: ts,
    },
  ]

  const actionItems: ProjectActionItem[] = [
    {
      id: "act-demo-identity",
      projectId: project1Id,
      clientId: userId,
      actionType: "identity_selection",
      status: "open",
      titleZh: "挑选并确认定妆照（6 选 1）",
      titleEn: "Choose your look photo (1 of 6)",
      instructionsZh:
        "我们的团队已为您准备好 6 张完整定妆照候选图，视频将完全基于您选择的这张照片生成。",
      instructionsEn:
        "Our team has prepared 6 look photo options. Select 1 photo — your video will be generated from this photo.",
      payload: { roundNumber: 1 },
      response: {},
      createdAt: ts,
      resolvedAt: null,
    },
  ]

  const notes: ProjectNote[] = [
    {
      id: "note-demo-1",
      projectId: project1Id,
      authorUserId: "tm-2",
      authorSide: "studio",
      authorName: "Producer Lin",
      stage: "identity",
      timecode: null,
      body: "All 6 look photo options are ready for your 1-of-6 selection.",
      attachments: [],
      createdAt: ts,
    },
  ]

  return addDemoScenarios(
    { buckets, ledger, avatars, brandProfiles, projects, candidateSets, actionItems, notes, consents: [] },
    projects[0],
    ts
  )
}

function addDemoScenarios(
  state: LocalV6State,
  identityProject: VideoProject,
  now: string
): LocalV6State {
  const samples = createDemoProjectScenarios(identityProject, now)
  return {
    ...state,
    hasDemoScenarios: true,
    buckets: [...state.buckets, samples.bucket],
    ledger: [...state.ledger, ...samples.ledger],
    projects: [...state.projects, ...samples.projects],
    actionItems: [...state.actionItems, ...samples.actionItems],
    notes: [...state.notes, ...samples.notes],
  }
}

function readLocalState(userId: string, clientName: string): LocalV6State {
  if (typeof window === "undefined") {
    return createInitialMockState(userId, clientName)
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const seeded = createInitialMockState(userId, clientName)
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded))
      return seeded
    }
    const parsed = JSON.parse(raw) as Partial<LocalV6State>
    if (!Array.isArray(parsed.buckets) || !Array.isArray(parsed.projects)) {
      const seeded = createInitialMockState(userId, clientName)
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded))
      return seeded
    }
    let upgraded = false
    const migratedCandidateSets = (parsed.candidateSets ?? []).map((set) => ({
      ...set,
      images: set.images.map((img, idx) => {
        if (img.fileId.startsWith("data:image/svg+xml")) {
          upgraded = true
          const slot = img.slotIndex || idx + 1
          return {
            ...img,
            fileId: demoCandidatePhotoUrl(set.category, slot),
            fileName: `${set.category}-option-${slot}.jpg`,
          }
        }
        return img
      }),
    }))
    const migratedAvatars = (parsed.avatars ?? []).map((avatar) => {
      const nextConfirmed = { ...avatar.confirmedImages }
      for (const cat of ["front", "side", "half"] as const) {
        const entry = nextConfirmed[cat]
        if (entry && entry.fileId.startsWith("data:image/svg+xml")) {
          upgraded = true
          const match = /-(\d+)$/.exec(entry.candidateId)
          const slot = match ? Number(match[1]) : 1
          nextConfirmed[cat] = {
            ...entry,
            fileId: demoCandidatePhotoUrl(cat, slot),
            fileName: `${cat}-option-${slot}.jpg`,
          }
        }
      }
      return { ...avatar, confirmedImages: nextConfirmed }
    })
    let nextState: LocalV6State = {
      hasDemoScenarios: parsed.hasDemoScenarios,
      buckets: parsed.buckets,
      ledger: parsed.ledger ?? [],
      avatars: migratedAvatars,
      brandProfiles: parsed.brandProfiles ?? [],
      projects: parsed.projects.map((project) => ({
        ...project,
        deliveries: project.deliveries.map((delivery) => {
          if (delivery.fileId !== LEGACY_DEMO_VIDEO) return delivery
          upgraded = true
          return { ...delivery, fileId: demoFinalVideo }
        }),
      })),
      candidateSets: migratedCandidateSets,
      actionItems: parsed.actionItems ?? [],
      notes: parsed.notes ?? [],
      consents: parsed.consents ?? [],
    }
    if (!nextState.hasDemoScenarios) {
      const base = nextState.projects.find(
        (project) => project.id === DEMO_IDENTITY_PROJECT_ID
      )
      if (base) {
        nextState = addDemoScenarios(nextState, base, nowIso())
        upgraded = true
      }
    }
    if (upgraded) {
      writeLocalState(nextState)
    }
    return nextState
  } catch {
    return createInitialMockState(userId, clientName)
  }
}

function writeLocalState(state: LocalV6State) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore storage quota failures in private mode
  }
}

// ---------- Supabase row mappers ----------
type AnyRow = Record<string, unknown>

function mapBucketRow(row: AnyRow): EntitlementBucket {
  const grantedQty = Number(row.granted_qty ?? 0)
  const reservedQty = Number(row.reserved_qty ?? 0)
  const usedQty = Number(row.used_qty ?? 0)
  const revokedQty = Number(row.revoked_qty ?? 0)
  return {
    id: String(row.id),
    userId: String(row.user_id),
    sourceOrderId: (row.source_order_id as string | null) ?? null,
    entitlementType: row.entitlement_type as EntitlementType,
    grantedQty,
    reservedQty,
    usedQty,
    revokedQty,
    availableQty: Math.max(0, grantedQty - reservedQty - usedQty - revokedQty),
    effectiveAt: String(row.effective_at ?? row.created_at ?? nowIso()),
    expiresAt: (row.expires_at as string | null) ?? null,
    isRollover: Boolean(row.is_rollover),
    idempotencyKey: (row.idempotency_key as string | null) ?? null,
    metadata: (row.metadata as Record<string, unknown> | null) ?? undefined,
    createdAt: String(row.created_at ?? nowIso()),
  }
}

function mapLedgerRow(row: AnyRow): EntitlementLedgerEntry {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    bucketId: (row.bucket_id as string | null) ?? null,
    sourceOrderId: (row.source_order_id as string | null) ?? null,
    projectId: (row.project_id as string | null) ?? null,
    entitlementType: row.entitlement_type as EntitlementType,
    eventType: row.event_type as EntitlementLedgerEntry["eventType"],
    delta: Number(row.delta ?? 0),
    note: String(row.note ?? ""),
    actorUserId: (row.actor_user_id as string | null) ?? null,
    createdAt: String(row.created_at ?? nowIso()),
  }
}

function mapAvatarRow(row: AnyRow): AvatarProfile {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    versionNumber: Number(row.version_number ?? 1),
    displayName: String(row.display_name ?? "Digital Avatar"),
    status: row.status as AvatarProfile["status"],
    sourcePhotos: Array.isArray(row.source_photos)
      ? (row.source_photos as UploadedMediaRef[])
      : [],
    voiceSample: (row.voice_sample as UploadedMediaRef | null) ?? null,
    appearancePreferences: String(row.appearance_preferences ?? ""),
    confirmedImages:
      row.confirmed_images && typeof row.confirmed_images === "object"
        ? (row.confirmed_images as AvatarProfile["confirmedImages"])
        : {},
    confirmedAt: (row.confirmed_at as string | null) ?? null,
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at ?? nowIso()),
    updatedAt: String(row.updated_at ?? nowIso()),
  }
}

function mapBrandRow(row: AnyRow): BrandProfile {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    label: String(row.label ?? "Default Brand"),
    includeEndingCard: row.include_ending_card !== false,
    displayName: String(row.display_name ?? ""),
    titleOrRole: String(row.title_or_role ?? ""),
    company: String(row.company ?? ""),
    phone: String(row.phone ?? ""),
    publicEmail: String(row.public_email ?? ""),
    website: String(row.website ?? ""),
    includeLogo: Boolean(row.include_logo),
    logoFileId: (row.logo_file_id as string | null) ?? null,
    logoFileName: (row.logo_file_name as string | null) ?? null,
    includeSubtitles: row.include_subtitles !== false,
    isDefault: Boolean(row.is_default),
    updatedAt: String(row.updated_at ?? nowIso()),
  }
}

function mapProjectRow(row: AnyRow): VideoProject {
  const contentRaw =
    row.content_spec && typeof row.content_spec === "object"
      ? (row.content_spec as Partial<ProjectContentSpec>)
      : {}
  const brandingRaw =
    row.branding_spec && typeof row.branding_spec === "object"
      ? (row.branding_spec as Partial<ProjectBrandingSpec>)
      : {}
  const aboutRaw =
    row.about_snapshot && typeof row.about_snapshot === "object"
      ? (row.about_snapshot as Partial<VideoProject["aboutSnapshot"]>)
      : {}
  const materialsRaw =
    row.raw_materials && typeof row.raw_materials === "object"
      ? (row.raw_materials as Partial<VideoProject["rawMaterials"]>)
      : {}

  return {
    id: String(row.id),
    clientId: String(row.client_id),
    sourceOrderId: (row.source_order_id as string | null) ?? null,
    entitlementBucketId: (row.entitlement_bucket_id as string | null) ?? null,
    scriptBucketId: (row.script_bucket_id as string | null) ?? null,
    entitlementType: row.entitlement_type as VideoProject["entitlementType"],
    videoStyle: row.video_style as VideoProject["videoStyle"],
    isTrial: Boolean(row.is_trial),
    avatarProfileId: (row.avatar_profile_id as string | null) ?? null,
    usesExistingAvatar: Boolean(row.uses_existing_avatar),
    brandProfileId: (row.brand_profile_id as string | null) ?? null,
    assignedMemberId: (row.assigned_member_id as string | null) ?? null,
    teamId: (row.team_id as string | null) ?? null,
    status: row.status as VideoProjectStatus,
    currentStep: Number(row.current_step ?? 1),
    title: String(row.title ?? "Untitled Video"),
    aboutSnapshot: {
      fullName: aboutRaw.fullName ?? "",
      industry: aboutRaw.industry ?? "",
      industryOther: aboutRaw.industryOther ?? "",
      company: aboutRaw.company ?? "",
      businessSummary: aboutRaw.businessSummary ?? "",
    },
    rawMaterials: {
      photos: Array.isArray(materialsRaw.photos) ? materialsRaw.photos : [],
      voice: materialsRaw.voice ?? null,
      authorizationVideo: materialsRaw.authorizationVideo ?? null,
      appearancePreferences: materialsRaw.appearancePreferences ?? "",
      saveAsDefaultAvatar:
        typeof materialsRaw.saveAsDefaultAvatar === "boolean"
          ? materialsRaw.saveAsDefaultAvatar
          : undefined,
    },
    contentSpec: {
      ...createDefaultContentSpec(),
      ...contentRaw,
      creativeBrief: contentRaw.creativeBrief
        ? normalizeCreativeBrief(contentRaw.creativeBrief)
        : undefined,
    },
    brandingSpec: {
      ...createDefaultBrandingSpec(),
      ...brandingRaw,
    },
    approvedScriptText: (row.approved_script_text as string | null) ?? null,
    scriptApprovedAt: (row.script_approved_at as string | null) ?? null,
    estimatedDeliveryDate: (row.estimated_delivery_date as string | null) ?? null,
    addonDueCents: Number(row.addon_due_cents ?? 0),
    addonPaymentSessionId: (row.addon_payment_session_id as string | null) ?? null,
    deliveries: Array.isArray(row.deliveries)
      ? (row.deliveries as ProjectDeliveryVersion[])
      : [],
    entitlementReservedAt: (row.entitlement_reserved_at as string | null) ?? null,
    entitlementConsumedAt: (row.entitlement_consumed_at as string | null) ?? null,
    submittedAt: (row.submitted_at as string | null) ?? null,
    deliveredAt: (row.delivered_at as string | null) ?? null,
    createdAt: String(row.created_at ?? nowIso()),
    updatedAt: String(row.updated_at ?? nowIso()),
  }
}

function mapCandidateSetRow(row: AnyRow): AvatarCandidateSet {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    avatarProfileId: (row.avatar_profile_id as string | null) ?? null,
    clientId: String(row.client_id),
    roundNumber: Number(row.round_number ?? 1),
    category: row.category as CandidateCategory,
    images: Array.isArray(row.images)
      ? (row.images as AvatarCandidateImage[])
      : [],
    selectedImageId: (row.selected_image_id as string | null) ?? null,
    replacementRequested: Boolean(row.replacement_requested),
    replacementNote: String(row.replacement_note ?? ""),
    isPublished: Boolean(row.is_published),
    publishedAt: (row.published_at as string | null) ?? null,
    confirmedAt: (row.confirmed_at as string | null) ?? null,
  }
}

function mapActionItemRow(row: AnyRow): ProjectActionItem {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    clientId: String(row.client_id),
    actionType: row.action_type as ProjectActionItem["actionType"],
    status: row.status as ProjectActionItem["status"],
    titleZh: String(row.title_zh ?? ""),
    titleEn: String(row.title_en ?? ""),
    instructionsZh: String(row.instructions_zh ?? ""),
    instructionsEn: String(row.instructions_en ?? ""),
    payload:
      row.payload && typeof row.payload === "object"
        ? (row.payload as Record<string, unknown>)
        : {},
    response:
      row.response && typeof row.response === "object"
        ? (row.response as Record<string, unknown>)
        : {},
    createdAt: String(row.created_at ?? nowIso()),
    resolvedAt: (row.resolved_at as string | null) ?? null,
  }
}

function mapNoteRow(row: AnyRow): ProjectNote {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    authorUserId: (row.author_user_id as string | null) ?? null,
    authorSide: (row.author_side as "client" | "studio") ?? "client",
    authorName: String(row.author_name ?? ""),
    stage: (row.stage as ProjectNote["stage"]) ?? "general",
    timecode: (row.timecode as string | null) ?? null,
    body: String(row.body ?? ""),
    attachments: Array.isArray(row.attachments)
      ? (row.attachments as UploadedMediaRef[])
      : [],
    createdAt: String(row.created_at ?? nowIso()),
  }
}

function mapConsentRow(row: AnyRow): ConsentRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    projectId: (row.project_id as string | null) ?? null,
    avatarProfileId: (row.avatar_profile_id as string | null) ?? null,
    consentType: row.consent_type as ConsentRecord["consentType"],
    termsVersion: String(row.terms_version ?? V6_TERMS_VERSION),
    signerName: String(row.signer_name ?? ""),
    assetRefs: Array.isArray(row.asset_refs) ? (row.asset_refs as string[]) : [],
    accepted: Boolean(row.accepted),
    acceptedAt: String(row.accepted_at ?? nowIso()),
    revokedAt: (row.revoked_at as string | null) ?? null,
  }
}

export type V6StudioContextValue = {
  loading: boolean
  entitlementsError: string | null
  buckets: EntitlementBucket[]
  ledger: EntitlementLedgerEntry[]
  entitlementSummary: EntitlementSummaryMap
  avatars: AvatarProfile[]
  activeAvatar: AvatarProfile | null
  brandProfiles: BrandProfile[]
  defaultBrandProfile: BrandProfile | null
  projects: VideoProject[]
  candidateSets: AvatarCandidateSet[]
  actionItems: ProjectActionItem[]
  notes: ProjectNote[]
  consents: ConsentRecord[]
  refresh: () => Promise<void>
  // Client mutations
  createProjectDraft: (
    initial?: Partial<VideoProject>
  ) => Promise<VideoProject>
  loadProjectDraft: (projectId: string) => Promise<VideoProject | undefined>
  saveProjectDraft: (
    projectId: string,
    patch: Partial<VideoProject>
  ) => Promise<VideoProject | null>
  loadDraftAuthorization: (projectId: string, videoFileId: string | null) => Promise<ConsentRecord | null>
  saveDraftAuthorization: (params: {
    projectId: string
    videoFileId: string | null
    signerName: string
    accepted: boolean
    locale: "zh" | "en"
  }) => Promise<void>
  submitProject: (params: {
    projectId: string
    consents: Array<{
      consentType: ConsentRecord["consentType"]
      accepted: boolean
    }>
    signerName: string
  }) => Promise<
    { ok: true; project: VideoProject } | { ok: false; error: string }
  >
  cancelProject: (projectId: string, reason?: string) => Promise<boolean>
  selectCandidateImage: (
    candidateSetId: string,
    imageId: string
  ) => Promise<boolean>
  requestCandidateReplacement: (
    projectId: string,
    category: CandidateCategory,
    note: string
  ) => Promise<boolean>
  confirmDigitalIdentity: (params: {
    projectId: string
    approveScriptToo?: boolean
  }) => Promise<{ ok: boolean; error?: string }>
  resolveActionItem: (
    actionItemId: string,
    response: Record<string, unknown>,
    attachments?: UploadedMediaRef[]
  ) => Promise<boolean>
  approveProjectScript: (projectId: string) => Promise<boolean>
  addProjectNote: (params: {
    projectId: string
    authorSide: "client" | "studio"
    authorName?: string
    stage: ProjectNote["stage"]
    body: string
    timecode?: string
    attachments?: UploadedMediaRef[]
  }) => Promise<ProjectNote | null>
  requestRevision: (params: {
    projectId: string
    body: string
    timecode?: string
    attachments?: UploadedMediaRef[]
  }) => Promise<boolean>
  saveBrandProfile: (
    profile: Partial<BrandProfile> & { id?: string }
  ) => Promise<BrandProfile | null>
  saveAvatarDraft: (materials: ProjectRawMaterials) => Promise<AvatarProfile | null>
  // Studio / Team mutations
  studioUpdateProjectStatus: (
    projectId: string,
    status: VideoProjectStatus,
    extras?: {
      assignedMemberId?: string | null
      assignedMemberName?: string
      teamId?: string | null
      estimatedDeliveryDate?: string | null
    }
  ) => Promise<boolean>
  studioRequestMissingInfo: (params: {
    projectId: string
    titleZh: string
    titleEn: string
    instructionsZh: string
    instructionsEn: string
  }) => Promise<boolean>
  studioUpsertCandidateSet: (params: {
    projectId: string
    category: CandidateCategory
    images: AvatarCandidateImage[]
    roundNumber?: number
  }) => Promise<boolean>
  studioPublishCandidates: (
    projectId: string
  ) => Promise<{ ok: boolean; error?: string }>
  studioSubmitScriptForApproval: (
    projectId: string,
    scriptText: string
  ) => Promise<boolean>
  studioSubmitForApproval: (params: {
    projectId: string
    fileId: string
    fileName: string
    aspectRatio: string
    resolution?: string
    notes?: string
    uploadedBy?: string
  }) => Promise<{ ok: boolean; error?: string }>
  adminApproveDelivery: (params: {
    projectId: string
    deliveryId: string
    reviewedBy?: string
  }) => Promise<{ ok: boolean; error?: string }>
  adminRejectDelivery: (params: {
    projectId: string
    deliveryId: string
    reason: string
    reviewedBy?: string
  }) => Promise<{ ok: boolean; error?: string }>
  studioDeliverVideo: (params: {
    projectId: string
    fileId: string
    fileName: string
    aspectRatio: string
    resolution?: string
    notes?: string
    uploadedBy?: string
  }) => Promise<{ ok: boolean; error?: string }>
  adminGrantOrAdjustEntitlement: (params: {
    userId: string
    entitlementType: VideoCreditType
    orderId: string | null
    delta: number
    note: string
    requestId: string
  }) => Promise<{ ok: true } | { ok: false; error: string }>
}

const V6StudioContext = createContext<V6StudioContextValue | null>(null)

export function V6StudioProvider({ children }: { children: ReactNode }) {
  const { isLiveSupabase: supabaseConfigured, authUser, data, pushNotification } =
    useDemo()
  const isLiveSupabase = supabaseConfigured && !authUser?.isDemo
  const activeUserId = authUser?.id || "demo-client"
  const activeUserName =
    data.account.name || authUser?.fullName || authUser?.email || "Client"

  const [state, setState] = useState<LocalV6State>(() =>
    isLiveSupabase ? emptyStudioState() : readLocalState(activeUserId, activeUserName)
  )
  const refreshId = useRef(0)
  const [loading, setLoading] = useState(false)
  const [entitlementsError, setEntitlementsError] = useState<string | null>(
    null
  )
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])

  const updateLocal = useCallback(
    (updater: (current: LocalV6State) => LocalV6State) => {
      setState((current) => {
        const next = updater(current)
        stateRef.current = next
        if (!isLiveSupabase) {
          writeLocalState(next)
        }
        return next
      })
    },
    [isLiveSupabase]
  )

  const getLiveClient = useCallback((): SupabaseClient | null => {
    if (!isLiveSupabase || !authUser) return null
    return getSupabaseClient()
  }, [isLiveSupabase, authUser])

  const notifyV6Event = useCallback(
    (params: {
      kind:
        | "project_submitted"
        | "missing_info_requested"
        | "candidates_published"
        | "script_ready"
        | "video_delivered"
        | "revision_delivered"
        | "revision_requested"
      projectId: string
      projectTitle: string
      titleZh: string
      titleEn: string
      bodyZh: string
      bodyEn: string
      note?: string
      dedupeKey?: string
    }) => {
      const dedupeId = params.dedupeKey
        ? `notif-${params.dedupeKey}`
        : `notif-${params.kind}-${params.projectId}`

      if (params.kind !== "revision_requested") {
        pushNotification({
          id: dedupeId,
          orderId: params.projectId,
          eventType: params.kind,
          titleZh: params.titleZh,
          titleEn: params.titleEn,
          bodyZh: params.bodyZh,
          bodyEn: params.bodyEn,
        })
      }

      const sb = getLiveClient()
      if (!sb) return
      void sb.auth
        .getSession()
        .then(({ data: sessionData }) => {
          const token = sessionData.session?.access_token
          if (!token) return
          const locale =
            typeof window !== "undefined" &&
            window.location.pathname.startsWith(withPortalBase("/zh"))
              ? "zh"
              : "en"
          return fetch("/api/notifications/email", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              kind: params.kind,
              orderId: params.projectId,
              projectTitle: params.projectTitle,
              note: params.note,
              locale,
              idempotencyKey: params.dedupeKey || `${params.kind}:${params.projectId}`,
            }),
          })
        })
        .catch(() => undefined)
    },
    [getLiveClient, pushNotification]
  )

  const refresh = useCallback(async () => {
    const requestId = ++refreshId.current
    const sb = getLiveClient()
    if (!sb) {
      setLoading(false)
      setEntitlementsError(null)
      setState(
        isLiveSupabase ? emptyStudioState() : readLocalState(activeUserId, activeUserName)
      )
      return
    }
    setLoading(true)
    setEntitlementsError(null)
    try {
      // Staff may also use the customer workspace. Only load their own records there.
      const owner = studioSession ? {} : { user_id: activeUserId }
      const customer = studioSession ? {} : { client_id: activeUserId }
      const [
        bucketsRes,
        ledgerRes,
        avatarsRes,
        brandsRes,
        projectsRes,
        candidatesRes,
        actionsRes,
        notesRes,
        consentsRes,
      ] = await Promise.all([
        sb
          .from("entitlement_buckets")
          .select("*")
          .match(owner)
          .order("created_at", { ascending: false }),
        sb
          .from("entitlement_ledger")
          .select("*")
          .match(owner)
          .order("created_at", { ascending: false })
          .limit(100),
        sb
          .from("avatar_profiles")
          .select("*")
          .match(owner)
          .order("version_number", { ascending: false }),
        sb
          .from("brand_profiles")
          .select("*")
          .match(owner)
          .order("updated_at", { ascending: false }),
        sb
          .from("video_projects")
          .select("*")
          .match(customer)
          .order("updated_at", { ascending: false }),
        sb
          .from("avatar_candidate_sets")
          .select("*")
          .match(customer)
          .order("round_number", { ascending: false }),
        sb
          .from("project_action_items")
          .select("*")
          .match(customer)
          .order("created_at", { ascending: false }),
        studioSession
          ? sb.from("project_notes").select("*").order("created_at", { ascending: true })
          : sb.from("project_notes").select("*,video_projects!inner(client_id)")
              .eq("video_projects.client_id", activeUserId).order("created_at", { ascending: true }),
        sb
          .from("consent_records")
          .select("*")
          .match(owner)
          .order("accepted_at", { ascending: false }),
      ])

      if (requestId !== refreshId.current) return
      if (bucketsRes.error) {
        setEntitlementsError(bucketsRes.error.message)
      }

      setState({
        buckets: (bucketsRes.data ?? []).map((r) => mapBucketRow(r as AnyRow)),
        ledger: (ledgerRes.data ?? []).map((r) => mapLedgerRow(r as AnyRow)),
        avatars: (avatarsRes.data ?? []).map((r) => mapAvatarRow(r as AnyRow)),
        brandProfiles: (brandsRes.data ?? []).map((r) => mapBrandRow(r as AnyRow)),
        projects: (projectsRes.data ?? []).map((r) => mapProjectRow(r as AnyRow)),
        candidateSets: (candidatesRes.data ?? []).map((r) =>
          mapCandidateSetRow(r as AnyRow)
        ),
        actionItems: (actionsRes.data ?? []).map((r) =>
          mapActionItemRow(r as AnyRow)
        ),
        notes: (notesRes.data ?? []).map((r) => mapNoteRow(r as AnyRow)),
        consents: (consentsRes.data ?? []).map((r) => mapConsentRow(r as AnyRow)),
      })
    } catch (err) {
      if (requestId === refreshId.current) {
        setEntitlementsError(
          err instanceof Error ? err.message : "Failed to load entitlements"
        )
      }
    } finally {
      if (requestId === refreshId.current) setLoading(false)
    }
  }, [getLiveClient, isLiveSupabase, activeUserId, activeUserName])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active) return refresh()
    })
    return () => {
      active = false
    }
  }, [refresh])

  // Sync V6 entitlements immediately whenever Checkout creates an order
  useEffect(() => {
    if (typeof window === "undefined") return
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<V6OrderGrantEventDetail>).detail
      if (!detail || isLiveSupabase) return
      const grants = resolveOrderEntitlementGrants({
        orderId: detail.orderId,
        planId: detail.planId,
        addonIds: detail.addonIds,
        videoCount: detail.videoCount,
      })
      const targetUserId = detail.userId || activeUserId
      if (grants.length === 0) return
      const ts = nowIso()
      updateLocal((current) => {
        const { nextBuckets, added } = grantBucketsInMemory(
          current.buckets,
          targetUserId,
          detail.orderId,
          grants,
          ts
        )
        if (added.length === 0) return current
        const newLedger: EntitlementLedgerEntry[] = added.map((bkt) => ({
          id: makeId("ldg"),
          userId: targetUserId,
          bucketId: bkt.id,
          sourceOrderId: detail.orderId,
          projectId: null,
          entitlementType: bkt.entitlementType,
          eventType: "grant",
          delta: bkt.grantedQty,
          note: `Order ${detail.orderId} (${detail.planId})`,
          createdAt: ts,
        }))
        return {
          ...current,
          buckets: nextBuckets,
          ledger: [...newLedger, ...current.ledger],
        }
      })
    }
    window.addEventListener(V6_ORDER_GRANT_EVENT, handler)
    return () => window.removeEventListener(V6_ORDER_GRANT_EVENT, handler)
  }, [isLiveSupabase, activeUserId, updateLocal])

  const myBuckets = useMemo(
    () =>
      isLiveSupabase
        ? state.buckets.filter((b) => b.userId === activeUserId)
        : state.buckets,
    [state.buckets, isLiveSupabase, activeUserId]
  )

  const entitlementSummary = useMemo(
    () => summarizeEntitlementBuckets(myBuckets),
    [myBuckets]
  )

  const activeAvatar = useMemo(
    () =>
      state.avatars.find(
        (a) =>
          a.status === "ready" &&
          a.isActive &&
          (!isLiveSupabase || a.userId === activeUserId)
      ) ?? null,
    [state.avatars, isLiveSupabase, activeUserId]
  )

  const defaultBrandProfile = useMemo(
    () =>
      state.brandProfiles.find(
        (b) => b.isDefault && (!isLiveSupabase || b.userId === activeUserId)
      ) ??
      state.brandProfiles[0] ??
      null,
    [state.brandProfiles, isLiveSupabase, activeUserId]
  )

  // ---------- Mutations ----------

  const createProjectDraft = useCallback(
    async (initial?: Partial<VideoProject>): Promise<VideoProject> => {
      const ts = nowIso()
      const usesExistingAvatar = initial?.usesExistingAvatar ?? Boolean(activeAvatar)
      const entitlementType = initial?.entitlementType ?? "presenter"
      const videoStyle =
        initial?.videoStyle ??
        (entitlementType === "cinematic" ? "cinematic" : "presenter")
      const draft: VideoProject = {
        id: initial?.id || makeId("proj"),
        clientId: activeUserId,
        clientName: activeUserName,
        sourceOrderId: initial?.sourceOrderId ?? null,
        entitlementBucketId: null,
        scriptBucketId: null,
        entitlementType,
        videoStyle,
        isTrial: entitlementType === "trial",
        avatarProfileId: initial?.avatarProfileId ?? (usesExistingAvatar ? activeAvatar?.id ?? null : null),
        usesExistingAvatar,
        brandProfileId:
          initial?.brandProfileId ?? defaultBrandProfile?.id ?? null,
        assignedMemberId: null,
        teamId: null,
        status: "draft",
        currentStep: initial?.currentStep ?? 1,
        title: initial?.title ?? "Untitled Video Project",
        aboutSnapshot: {
          fullName: activeUserName,
          industry: "",
          company: data.account.company || defaultBrandProfile?.company || "",
          businessSummary: "",
          ...initial?.aboutSnapshot,
        },
        rawMaterials: {
          photos: [],
          voice: null,
          authorizationVideo: null,
          appearancePreferences: "",
          ...initial?.rawMaterials,
        },
        contentSpec: {
          ...createDefaultContentSpec(),
          ...initial?.contentSpec,
          creativeBrief: normalizeCreativeBrief(
            initial?.contentSpec?.creativeBrief
          ),
        },
        brandingSpec: {
          ...createDefaultBrandingSpec(defaultBrandProfile),
          ...initial?.brandingSpec,
        },
        approvedScriptText: null,
        scriptApprovedAt: null,
        estimatedDeliveryDate: null,
        addonDueCents: initial?.addonDueCents ?? 0,
        addonPaymentSessionId: null,
        deliveries: [],
        entitlementReservedAt: null,
        entitlementConsumedAt: null,
        submittedAt: null,
        deliveredAt: null,
        createdAt: ts,
        updatedAt: ts,
      }

      const sb = getLiveClient()
      if (sb) {
        const { data: inserted, error } = await sb
          .from("video_projects")
          .insert({
            id: draft.id,
            client_id: activeUserId,
            entitlement_type: draft.entitlementType,
            video_style: draft.videoStyle,
            is_trial: draft.isTrial,
            avatar_profile_id: draft.avatarProfileId,
            uses_existing_avatar: draft.usesExistingAvatar,
            brand_profile_id: draft.brandProfileId,
            status: "draft",
            current_step: draft.currentStep,
            title: draft.title,
            about_snapshot: draft.aboutSnapshot,
            raw_materials: draft.rawMaterials,
            content_spec: draft.contentSpec,
            branding_spec: draft.brandingSpec,
            addon_due_cents: draft.addonDueCents,
          })
          .select("*")
          .single()
        if (error) throw error
        const mapped = mapProjectRow(inserted as AnyRow)
        updateLocal((c) => ({ ...c, projects: [mapped, ...c.projects] }))
        return mapped
      }

      updateLocal((c) => ({ ...c, projects: [draft, ...c.projects] }))
      return draft
    },
    [
      activeAvatar,
      activeUserId,
      activeUserName,
      data.account.company,
      defaultBrandProfile,
      getLiveClient,
      updateLocal,
    ]
  )

  const loadProjectDraft = useCallback(
    async (projectId: string) => {
      const cached = stateRef.current.projects.find((project) => project.id === projectId)
      if (cached) return cached
      const sb = getLiveClient()
      if (!sb) return

      const { data, error } = await sb
        .from("video_projects")
        .select("*")
        .eq("id", projectId)
        .single()
      if (error) throw error
      const project = mapProjectRow(data as AnyRow)
      updateLocal((current) => ({
        ...current,
        projects: [project, ...current.projects.filter((item) => item.id !== projectId)],
      }))
      return project
    },
    [getLiveClient, updateLocal]
  )

  const persistProjectDraft = useCallback(
    async (
      projectId: string,
      patch: Partial<VideoProject>
    ): Promise<VideoProject | null> => {
      const existing = stateRef.current.projects.find((p) => p.id === projectId)
      if (!existing) throw new Error("project_not_found")

      const nextContentSpec = patch.contentSpec
        ? {
            ...existing.contentSpec,
            ...patch.contentSpec,
            creativeBrief: patch.contentSpec.creativeBrief
              ? normalizeCreativeBrief(patch.contentSpec.creativeBrief)
              : existing.contentSpec.creativeBrief,
            extraRuntimeBlocks: computeExtraRuntimeBlocks(
              patch.contentSpec.durationSeconds ??
                existing.contentSpec.durationSeconds
            ),
          }
        : existing.contentSpec

      const merged: VideoProject = {
        ...existing,
        ...patch,
        contentSpec: nextContentSpec,
        updatedAt: nowIso(),
      }

      const sb = getLiveClient()
      if (sb) {
        const { error } = await sb
          .from("video_projects")
          .update({
            status: merged.status,
            entitlement_type: merged.entitlementType,
            video_style: merged.videoStyle,
            is_trial: merged.isTrial,
            avatar_profile_id: merged.avatarProfileId,
            uses_existing_avatar: merged.usesExistingAvatar,
            brand_profile_id: merged.brandProfileId,
            current_step: merged.currentStep,
            title: merged.title,
            about_snapshot: merged.aboutSnapshot,
            raw_materials: merged.rawMaterials,
            content_spec: merged.contentSpec,
            branding_spec: merged.brandingSpec,
            addon_due_cents: merged.addonDueCents,
            addon_payment_session_id: merged.addonPaymentSessionId,
          })
          .eq("id", projectId)
          .in("status", ["draft", "payment_required"])
          .select("id")
          .single()
        if (error) throw error
      }

      updateLocal((c) => ({
        ...c,
        projects: c.projects.map((p) => (p.id === projectId ? merged : p)),
      }))
      return merged
    },
    [getLiveClient, updateLocal]
  )

  const pendingDraftSaves = useRef(new Map<string, Promise<VideoProject | null>>())
  const saveProjectDraft = useCallback(
    async (projectId: string, patch: Partial<VideoProject>) => {
      const queue = pendingDraftSaves.current
      const save = (queue.get(projectId)?.catch(() => null) ?? Promise.resolve())
        .then(() => persistProjectDraft(projectId, patch))
      queue.set(projectId, save)
      try {
        return await save
      } finally {
        if (queue.get(projectId) === save) queue.delete(projectId)
      }
    },
    [persistProjectDraft]
  )

  const loadDraftAuthorization = useCallback(async (projectId: string, videoFileId: string | null) => {
    const sb = getLiveClient()
    let latest: ConsentRecord | null = null
    if (sb) {
      const { data, error } = await sb.from("consent_records").select("*")
        .eq("user_id", activeUserId).eq("project_id", projectId)
        .eq("consent_type", "likeness_voice_processing")
        .order("accepted_at", { ascending: false }).limit(1)
      if (error) throw error
      if (data?.[0]) latest = mapConsentRow(data[0] as AnyRow)
    } else if (isLiveSupabase) {
      throw new Error("authentication_required")
    } else {
      latest = stateRef.current.consents.find((item) =>
        item.userId === activeUserId && item.projectId === projectId && item.consentType === "likeness_voice_processing"
      ) ?? null
    }
    if (!latest) return null
    const matchesVideo = videoFileId ? latest.assetRefs.includes(videoFileId) : latest.assetRefs.length === 0
    return matchesVideo ? latest : null
  }, [activeUserId, getLiveClient, isLiveSupabase])

  const saveDraftAuthorization = useCallback(async (params: {
    projectId: string
    videoFileId: string | null
    signerName: string
    accepted: boolean
    locale: "zh" | "en"
  }) => {
    const sb = getLiveClient()
    if (sb) {
      const { data: id, error } = await sb.rpc("record_draft_authorization", {
        p_project_id: params.projectId,
        p_video_file_id: params.videoFileId,
        p_signer_name: params.signerName.trim(),
        p_accepted: params.accepted,
        p_terms_version: V6_TERMS_VERSION,
        p_locale: params.locale,
      })
      if (error) throw error
      if (id) {
        const { data, error: readError } = await sb.from("consent_records").select("*").eq("id", id).single()
        if (readError || !data) throw readError ?? new Error("consent_read_failed")
        const record = mapConsentRow(data as AnyRow)
        updateLocal((current) => ({ ...current, consents: [record, ...current.consents.filter((item) => item.id !== record.id)] }))
      }
      return
    }
    if (isLiveSupabase) throw new Error("authentication_required")
    const existing = stateRef.current.consents.find((item) =>
      item.userId === activeUserId && item.projectId === params.projectId && item.consentType === "likeness_voice_processing"
    )
    if (!params.accepted && !existing) return
    const assets = params.videoFileId ? [params.videoFileId] : []
    if (existing && !existing.revokedAt && existing.accepted === params.accepted &&
      existing.signerName === params.signerName.trim() && existing.termsVersion === V6_TERMS_VERSION &&
      JSON.stringify(existing.assetRefs) === JSON.stringify(assets)) return
    const record: ConsentRecord = {
      id: makeId("consent"), userId: activeUserId, projectId: params.projectId,
      consentType: "likeness_voice_processing", termsVersion: V6_TERMS_VERSION,
      signerName: params.signerName.trim(), assetRefs: assets, accepted: params.accepted,
      acceptedAt: nowIso(), revokedAt: null,
    }
    updateLocal((current) => ({ ...current, consents: [record, ...current.consents] }))
  }, [activeUserId, getLiveClient, isLiveSupabase, updateLocal])

  const saveBrandProfile = useCallback(
    async (
      profile: Partial<BrandProfile> & { id?: string }
    ): Promise<BrandProfile | null> => {
      const ts = nowIso()
      const sb = getLiveClient()
      const existing = profile.id
        ? stateRef.current.brandProfiles.find((b) => b.id === profile.id)
        : defaultBrandProfile

      const next: BrandProfile = {
        id: existing?.id || makeId("brand"),
        userId: activeUserId,
        label: profile.label ?? existing?.label ?? "Primary Brand Profile",
        includeEndingCard:
          profile.includeEndingCard ?? existing?.includeEndingCard ?? true,
        displayName: profile.displayName ?? existing?.displayName ?? "",
        titleOrRole: profile.titleOrRole ?? existing?.titleOrRole ?? "",
        company: profile.company ?? existing?.company ?? "",
        phone: profile.phone ?? existing?.phone ?? "",
        publicEmail: profile.publicEmail ?? existing?.publicEmail ?? "",
        website: profile.website ?? existing?.website ?? "",
        includeLogo: profile.includeLogo ?? existing?.includeLogo ?? false,
        logoFileId:
          profile.logoFileId !== undefined
            ? profile.logoFileId
            : (existing?.logoFileId ?? null),
        logoFileName:
          profile.logoFileName !== undefined
            ? profile.logoFileName
            : (existing?.logoFileName ?? null),
        includeSubtitles:
          profile.includeSubtitles ?? existing?.includeSubtitles ?? true,
        isDefault: profile.isDefault ?? true,
        updatedAt: ts,
      }

      if (sb) {
        const payload = {
          user_id: activeUserId,
          label: next.label,
          include_ending_card: next.includeEndingCard,
          display_name: next.displayName,
          title_or_role: next.titleOrRole,
          company: next.company,
          phone: next.phone,
          public_email: next.publicEmail,
          website: next.website,
          include_logo: next.includeLogo,
          logo_file_id: next.logoFileId,
          logo_file_name: next.logoFileName,
          include_subtitles: next.includeSubtitles,
          is_default: next.isDefault,
        }
        const query = existing
          ? sb
              .from("brand_profiles")
              .update(payload)
              .eq("id", existing.id)
              .select("*")
              .single()
          : sb.from("brand_profiles").insert(payload).select("*").single()
        const { data: row } = await query
        if (row) {
          const mapped = mapBrandRow(row as AnyRow)
          updateLocal((c) => ({
            ...c,
            brandProfiles: existing
              ? c.brandProfiles.map((b) => (b.id === mapped.id ? mapped : b))
              : [mapped, ...c.brandProfiles],
          }))
          return mapped
        }
      }

      updateLocal((c) => ({
        ...c,
        brandProfiles: existing
          ? c.brandProfiles.map((b) => (b.id === next.id ? next : b))
          : [next, ...c.brandProfiles],
      }))
      return next
    },
    [activeUserId, defaultBrandProfile, getLiveClient, updateLocal]
  )

  const submitProject = useCallback(
    async (params: {
      projectId: string
      consents: Array<{
        consentType: ConsentRecord["consentType"]
        accepted: boolean
      }>
      signerName: string
    }): Promise<
      { ok: true; project: VideoProject } | { ok: false; error: string }
    > => {
      const project = stateRef.current.projects.find(
        (p) => p.id === params.projectId
      )
      if (!project) return { ok: false, error: "project_not_found" }

      // Save brand profile if opted in
      let brandId = project.brandProfileId
      if (project.brandingSpec.saveAsBrandProfile) {
        const savedBrand = await saveBrandProfile({
          includeEndingCard: project.brandingSpec.includeEndingCard,
          displayName: project.brandingSpec.displayName,
          titleOrRole: project.brandingSpec.titleOrRole,
          company: project.brandingSpec.company,
          phone: project.brandingSpec.phone,
          publicEmail: project.brandingSpec.publicEmail,
          website: project.brandingSpec.website,
          includeLogo: project.brandingSpec.includeLogo,
          logoFileId: project.brandingSpec.logoFileId,
          logoFileName: project.brandingSpec.logoFileName,
          includeSubtitles: project.brandingSpec.includeSubtitles,
          isDefault: true,
        })
        if (savedBrand) brandId = savedBrand.id
      }

      const ts = nowIso()
      const sb = getLiveClient()

      if (sb) {
        const { data: submittedRow, error } = await sb.rpc("submit_video_project", {
          p_project_id: project.id,
          p_brand_id: brandId,
          p_consents: params.consents,
          p_signer_name: params.signerName,
          p_terms_version: V6_TERMS_VERSION,
        })
        if (error || !submittedRow) {
          console.error("[video project] submission failed", error)
          return { ok: false, error: error?.message || "submit_failed" }
        }

        const submittedLive = mapProjectRow(submittedRow as AnyRow)
        await refresh()
        notifyV6Event({
          kind: "project_submitted",
          projectId: submittedLive.id,
          projectTitle: submittedLive.title || "Video Project",
          titleZh: "制作需求已提交",
          titleEn: "Video request submitted",
          bodyZh: `项目「${submittedLive.title || submittedLive.id}」已进入团队核查，关键节点将同步通知您。`,
          bodyEn: `"${submittedLive.title || submittedLive.id}" has been submitted. We'll notify you at each milestone.`,
          dedupeKey: `project_submitted:${submittedLive.id}`,
        })
        return { ok: true, project: submittedLive }
      }

      // Local mock atomic reservation (uses the same local bucket pool as entitlementSummary)
      const reserved = reserveBucketInMemory(
        stateRef.current.buckets,
        null,
        project.entitlementType
      )
      if (!reserved.ok) {
        return { ok: false, error: reserved.error }
      }

      let avatarProfileId = project.avatarProfileId
      let nextAvatars = stateRef.current.avatars
      if (!project.usesExistingAvatar && !avatarProfileId) {
        const newAvatar: AvatarProfile = {
          id: makeId("avatar"),
          userId: project.clientId,
          versionNumber: nextAvatars.length + 1,
          displayName: `Digital Avatar v${nextAvatars.length + 1}`,
          status: "preparing_candidates",
          sourcePhotos: project.rawMaterials.photos,
          voiceSample: project.rawMaterials.voice ?? null,
          appearancePreferences:
            project.rawMaterials.appearancePreferences ?? "",
          confirmedImages: {},
          confirmedAt: null,
          isActive: false,
          createdAt: ts,
          updatedAt: ts,
        }
        avatarProfileId = newAvatar.id
        nextAvatars = [newAvatar, ...nextAvatars]
      }

      const hasClientScript =
        project.contentSpec.entryMode === "own_script" ||
        (project.contentSpec.entryMode === "help_write" &&
          Boolean(project.contentSpec.scriptText.trim()))

      const updatedProject: VideoProject = {
        ...project,
        brandProfileId: brandId,
        avatarProfileId,
        entitlementBucketId: reserved.bucketId,
        entitlementReservedAt: ts,
        status: "submitted",
        submittedAt: ts,
        approvedScriptText: hasClientScript
          ? project.contentSpec.scriptText
          : project.approvedScriptText,
        scriptApprovedAt: hasClientScript ? ts : null,
        updatedAt: ts,
      }

      const newConsents: ConsentRecord[] = params.consents.map((item) => ({
        id: makeId("cns"),
        userId: project.clientId,
        projectId: project.id,
        avatarProfileId,
        consentType: item.consentType,
        termsVersion: V6_TERMS_VERSION,
        signerName: params.signerName,
        assetRefs: [
          ...project.rawMaterials.photos.map((p) => p.fileId),
          ...(project.rawMaterials.voice ? [project.rawMaterials.voice.fileId] : []),
        ],
        accepted: item.accepted,
        acceptedAt: ts,
        revokedAt: null,
      }))

      const newLedgerEntry: EntitlementLedgerEntry = {
        id: makeId("ldg"),
        userId: project.clientId,
        bucketId: reserved.bucketId,
        sourceOrderId: null,
        projectId: project.id,
        entitlementType: project.entitlementType,
        eventType: "reserve",
        delta: -1,
        note: `Reserved on submit: ${project.title}`,
        createdAt: ts,
      }

      updateLocal((c) => ({
        ...c,
        buckets: reserved.nextBuckets,
        ledger: [newLedgerEntry, ...c.ledger],
        avatars: nextAvatars,
        projects: c.projects.map((p) =>
          p.id === project.id ? updatedProject : p
        ),
        consents: [...newConsents, ...c.consents],
      }))

      notifyV6Event({
        kind: "project_submitted",
        projectId: updatedProject.id,
        projectTitle: updatedProject.title || "Video Project",
        titleZh: "制作需求已提交",
        titleEn: "Video request submitted",
        bodyZh: `项目「${updatedProject.title || updatedProject.id}」已进入团队核查，关键节点将同步通知您。`,
        bodyEn: `"${updatedProject.title || updatedProject.id}" has been submitted. We'll notify you at each milestone.`,
        dedupeKey: `project_submitted:${updatedProject.id}`,
      })

      return { ok: true, project: updatedProject }
    },
    [getLiveClient, notifyV6Event, refresh, saveBrandProfile, updateLocal]
  )

  const cancelProject = useCallback(
    async (projectId: string, reason = "Cancelled before delivery") => {
      const project = stateRef.current.projects.find((p) => p.id === projectId)
      if (!project) return false

      const sb = getLiveClient()
      if (sb) {
        if (project.entitlementReservedAt && !project.entitlementConsumedAt) {
          await sb.rpc("release_project_entitlement", {
            p_project_id: projectId,
            p_reason: reason,
          })
        }
        await sb
          .from("video_projects")
          .update({ status: "cancelled" })
          .eq("id", projectId)
        await refresh()
        return true
      }

      const ts = nowIso()
      const shouldRelease =
        Boolean(project.entitlementReservedAt) &&
        !project.entitlementConsumedAt &&
        Boolean(project.entitlementBucketId)

      updateLocal((c) => ({
        ...c,
        buckets: shouldRelease
          ? releaseBucketInMemory(c.buckets, project.entitlementBucketId)
          : c.buckets,
        ledger: shouldRelease
          ? [
              {
                id: makeId("ldg"),
                userId: project.clientId,
                bucketId: project.entitlementBucketId,
                sourceOrderId: null,
                projectId: project.id,
                entitlementType: project.entitlementType,
                eventType: "release",
                delta: 1,
                note: reason,
                createdAt: ts,
              },
              ...c.ledger,
            ]
          : c.ledger,
        projects: c.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                status: "cancelled",
                entitlementReservedAt: shouldRelease
                  ? null
                  : p.entitlementReservedAt,
                updatedAt: ts,
              }
            : p
        ),
      }))
      return true
    },
    [getLiveClient, refresh, updateLocal]
  )

  const selectCandidateImage = useCallback(
    async (candidateSetId: string, imageId: string) => {
      const sb = getLiveClient()
      if (sb) {
        const { error } = await sb
          .from("avatar_candidate_sets")
          .update({ selected_image_id: imageId })
          .eq("id", candidateSetId)
        if (error) return false
      }
      updateLocal((c) => ({
        ...c,
        candidateSets: c.candidateSets.map((s) =>
          s.id === candidateSetId ? { ...s, selectedImageId: imageId } : s
        ),
      }))
      return true
    },
    [getLiveClient, updateLocal]
  )

  const addProjectNote = useCallback(
    async (params: {
      projectId: string
      authorSide: "client" | "studio"
      authorName?: string
      stage: ProjectNote["stage"]
      body: string
      timecode?: string
      attachments?: UploadedMediaRef[]
    }): Promise<ProjectNote | null> => {
      const body = params.body.trim()
      if (!body) return null
      const ts = nowIso()
      const note: ProjectNote = {
        id: makeId("note"),
        projectId: params.projectId,
        authorUserId: activeUserId,
        authorSide: params.authorSide,
        authorName:
          params.authorName ||
          (params.authorSide === "studio" ? "Studio Producer" : activeUserName),
        stage: params.stage,
        timecode: params.timecode?.trim() || null,
        body,
        attachments: params.attachments ?? [],
        createdAt: ts,
      }

      const sb = getLiveClient()
      if (sb) {
        const { data: inserted, error } = await sb
          .from("project_notes")
          .insert({
            project_id: note.projectId,
            author_user_id: activeUserId,
            author_side: note.authorSide,
            author_name: note.authorName,
            stage: note.stage,
            timecode: note.timecode,
            body: note.body,
            attachments: note.attachments,
          })
          .select("*")
          .single()
        if (!error && inserted) {
          const mapped = mapNoteRow(inserted as AnyRow)
          updateLocal((c) => ({ ...c, notes: [...c.notes, mapped] }))
          return mapped
        }
        return null
      }

      updateLocal((c) => ({ ...c, notes: [...c.notes, note] }))
      return note
    },
    [activeUserId, activeUserName, getLiveClient, updateLocal]
  )

  const requestCandidateReplacement = useCallback(
    async (projectId: string, category: CandidateCategory, note: string) => {
      const sets = stateRef.current.candidateSets.filter(
        (s) => s.projectId === projectId && s.category === category
      )
      const latest = sets.sort((a, b) => b.roundNumber - a.roundNumber)[0]
      if (!latest) return false

      const sb = getLiveClient()
      if (sb) {
        await sb
          .from("avatar_candidate_sets")
          .update({
            replacement_requested: true,
            replacement_note: note.trim(),
          })
          .eq("id", latest.id)
      }

      await addProjectNote({
        projectId,
        authorSide: "client",
        stage: "identity",
        body: `[${category.toUpperCase()} — Request New Options] ${note.trim()}`,
      })

      updateLocal((c) => ({
        ...c,
        candidateSets: c.candidateSets.map((s) =>
          s.id === latest.id
            ? {
                ...s,
                replacementRequested: true,
                replacementNote: note.trim(),
              }
            : s
        ),
      }))
      return true
    },
    [addProjectNote, getLiveClient, updateLocal]
  )

  const confirmDigitalIdentity = useCallback(
    async (params: {
      projectId: string
      approveScriptToo?: boolean
    }): Promise<{ ok: boolean; error?: string }> => {
      const project = stateRef.current.projects.find(
        (p) => p.id === params.projectId
      )
      if (!project) return { ok: false, error: "project_not_found" }

      const projectSets = stateRef.current.candidateSets
        .filter((s) => s.projectId === params.projectId && s.images.length > 0)
        .sort((a, b) => {
          if (a.category === "front" && b.category !== "front") return -1
          if (b.category === "front" && a.category !== "front") return 1
          return b.roundNumber - a.roundNumber
        })
      const targetSet =
        projectSets.find((s) => s.selectedImageId && s.isPublished) ??
        projectSets.find((s) => s.selectedImageId) ??
        projectSets[0]
      if (!targetSet || !targetSet.selectedImageId) {
        return { ok: false, error: "missing_selection_look" }
      }
      const chosenImg = targetSet.images.find(
        (i) => i.id === targetSet.selectedImageId
      )
      if (!chosenImg) {
        return { ok: false, error: "invalid_selection_look" }
      }
      const ts = nowIso()
      const confirmedImages: AvatarProfile["confirmedImages"] = {
        front: {
          candidateId: chosenImg.id,
          fileId: chosenImg.fileId,
          fileName: chosenImg.fileName,
          confirmedAt: ts,
        },
      }
      const latestSets: AvatarCandidateSet[] = [targetSet]
      const shouldActivateNewAvatar =
        project.rawMaterials.saveAsDefaultAvatar !== false
      const hasClientScript =
        project.contentSpec.entryMode === "own_script" ||
        (project.contentSpec.entryMode === "help_write" &&
          Boolean(project.contentSpec.scriptText.trim()))
      const needsScriptApproval =
        !project.scriptApprovedAt &&
        !params.approveScriptToo &&
        !hasClientScript
      const nextStatus: VideoProjectStatus = needsScriptApproval
        ? "awaiting_script"
        : "in_production"

      const sb = getLiveClient()
      if (sb) {
        await Promise.all(
          latestSets.map((s) =>
            sb
              .from("avatar_candidate_sets")
              .update({ confirmed_at: ts })
              .eq("id", s.id)
          )
        )
        if (project.avatarProfileId) {
          if (shouldActivateNewAvatar) {
            await sb
              .from("avatar_profiles")
              .update({ is_active: false })
              .eq("user_id", project.clientId)
              .neq("id", project.avatarProfileId)
          }
          await sb
            .from("avatar_profiles")
            .update({
              status: "ready",
              confirmed_images: confirmedImages,
              confirmed_at: ts,
              is_active: shouldActivateNewAvatar,
            })
            .eq("id", project.avatarProfileId)
        }
        await sb
          .from("project_action_items")
          .update({
            status: "resolved",
            resolved_at: ts,
            response: { confirmedImages },
          })
          .eq("project_id", project.id)
          .eq("action_type", "identity_selection")
          .eq("status", "open")

        await sb
          .from("video_projects")
          .update({
            status: nextStatus,
            ...(params.approveScriptToo ? { script_approved_at: ts } : {}),
          })
          .eq("id", project.id)

        await refresh()
        return { ok: true }
      }

      updateLocal((c) => ({
        ...c,
        candidateSets: c.candidateSets.map((s) =>
          latestSets.some((ls) => ls.id === s.id)
            ? { ...s, confirmedAt: ts }
            : s
        ),
        avatars: c.avatars.map((a) => {
          if (a.id === project.avatarProfileId) {
            return {
              ...a,
              status: "ready",
              confirmedImages,
              confirmedAt: ts,
              isActive: shouldActivateNewAvatar,
              updatedAt: ts,
            }
          }
          if (shouldActivateNewAvatar && a.userId === project.clientId) {
            return { ...a, isActive: false }
          }
          return a
        }),
        actionItems: c.actionItems.map((item) =>
          item.projectId === project.id &&
          item.actionType === "identity_selection" &&
          item.status === "open"
            ? {
                ...item,
                status: "resolved",
                resolvedAt: ts,
                response: { confirmedImages },
              }
            : item
        ),
        projects: c.projects.map((p) =>
          p.id === project.id
            ? {
                ...p,
                status: nextStatus,
                scriptApprovedAt: params.approveScriptToo
                  ? ts
                  : p.scriptApprovedAt,
                updatedAt: ts,
              }
            : p
        ),
      }))
      return { ok: true }
    },
    [getLiveClient, refresh, updateLocal]
  )

  const resolveActionItem = useCallback(
    async (
      actionItemId: string,
      response: Record<string, unknown>,
      attachments?: UploadedMediaRef[]
    ) => {
      const item = stateRef.current.actionItems.find(
        (a) => a.id === actionItemId
      )
      if (!item) return false
      const ts = nowIso()

      const sb = getLiveClient()
      if (sb) {
        await sb
          .from("project_action_items")
          .update({
            status: "resolved",
            response: { ...response, attachments: attachments ?? [] },
            resolved_at: ts,
          })
          .eq("id", actionItemId)
        if (item.actionType === "missing_info") {
          await sb
            .from("video_projects")
            .update({ status: "submitted" })
            .eq("id", item.projectId)
            .eq("status", "action_required_info")
        }
        await refresh()
        return true
      }

      updateLocal((c) => ({
        ...c,
        actionItems: c.actionItems.map((a) =>
          a.id === actionItemId
            ? {
                ...a,
                status: "resolved",
                response: { ...response, attachments: attachments ?? [] },
                resolvedAt: ts,
              }
            : a
        ),
        projects:
          item.actionType === "missing_info"
            ? c.projects.map((p) =>
                p.id === item.projectId && p.status === "action_required_info"
                  ? { ...p, status: "submitted", updatedAt: ts }
                  : p
              )
            : c.projects,
      }))
      return true
    },
    [getLiveClient, refresh, updateLocal]
  )

  const approveProjectScript = useCallback(
    async (projectId: string) => {
      const project = stateRef.current.projects.find((p) => p.id === projectId)
      if (!project) return false
      const ts = nowIso()
      const nextStatus: VideoProjectStatus =
        project.status === "awaiting_script" ? "in_production" : project.status

      const sb = getLiveClient()
      if (sb) {
        await sb
          .from("video_projects")
          .update({
            script_approved_at: ts,
            status: nextStatus,
          })
          .eq("id", projectId)
        await sb
          .from("project_action_items")
          .update({ status: "resolved", resolved_at: ts })
          .eq("project_id", projectId)
          .eq("action_type", "script_approval")
          .eq("status", "open")
        await refresh()
        return true
      }

      updateLocal((c) => ({
        ...c,
        projects: c.projects.map((p) =>
          p.id === projectId
            ? { ...p, scriptApprovedAt: ts, status: nextStatus, updatedAt: ts }
            : p
        ),
        actionItems: c.actionItems.map((a) =>
          a.projectId === projectId &&
          a.actionType === "script_approval" &&
          a.status === "open"
            ? { ...a, status: "resolved", resolvedAt: ts }
            : a
        ),
      }))
      return true
    },
    [getLiveClient, refresh, updateLocal]
  )

  const requestRevision = useCallback(
    async (params: {
      projectId: string
      body: string
      timecode?: string
      attachments?: UploadedMediaRef[]
    }) => {
      const note = await addProjectNote({
        projectId: params.projectId,
        authorSide: "client",
        stage: "revision",
        body: params.body,
        timecode: params.timecode,
        attachments: params.attachments,
      })
      if (!note) return false

      const targetProject = stateRef.current.projects.find(
        (p) => p.id === params.projectId
      )
      const revisionTitle = targetProject?.title || params.projectId
      const ts = nowIso()
      const sb = getLiveClient()
      if (sb) {
        await sb
          .from("video_projects")
          .update({ status: "revision_in_progress" })
          .eq("id", params.projectId)
        await refresh()
        notifyV6Event({
          kind: "revision_requested",
          projectId: params.projectId,
          projectTitle: revisionTitle,
          titleZh: "收到修改意见",
          titleEn: "Revision requested",
          bodyZh: params.body,
          bodyEn: params.body,
          note: params.timecode ? `[${params.timecode}] ${params.body}` : params.body,
          dedupeKey: `revision_requested:${params.projectId}:${ts}`,
        })
        return true
      }

      updateLocal((c) => ({
        ...c,
        projects: c.projects.map((p) =>
          p.id === params.projectId
            ? { ...p, status: "revision_in_progress", updatedAt: ts }
            : p
        ),
      }))
      return true
    },
    [addProjectNote, getLiveClient, notifyV6Event, refresh, updateLocal]
  )

  const saveAvatarDraft = useCallback(
    async (materials: ProjectRawMaterials): Promise<AvatarProfile | null> => {
      const avatars = stateRef.current.avatars.filter((avatar) => avatar.userId === activeUserId)
      const existing = avatars.find((avatar) => avatar.status === "draft" && !avatar.isActive)
      const ts = nowIso()
      const nextVersion = avatars.reduce((max, avatar) => Math.max(max, avatar.versionNumber), 0) + 1
      const draft: AvatarProfile = {
        id: existing?.id ?? crypto.randomUUID(),
        userId: activeUserId,
        versionNumber: existing?.versionNumber ?? nextVersion,
        displayName: existing?.displayName ?? `Digital Avatar v${nextVersion}`,
        status: "draft",
        sourcePhotos: materials.photos,
        voiceSample: materials.voice,
        appearancePreferences: materials.appearancePreferences?.trim() ?? "",
        confirmedImages: {},
        confirmedAt: null,
        isActive: false,
        createdAt: existing?.createdAt ?? ts,
        updatedAt: ts,
      }

      const sb = getLiveClient()
      let saved = draft
      if (sb) {
        const fields = {
          source_photos: draft.sourcePhotos,
          voice_sample: draft.voiceSample ?? null,
          appearance_preferences: draft.appearancePreferences,
        }
        const query = existing
          ? sb
              .from("avatar_profiles")
              .update(fields)
              .eq("id", existing.id)
              .eq("user_id", activeUserId)
              .eq("status", "draft")
              .eq("is_active", false)
          : sb.from("avatar_profiles").insert({
              ...fields,
              id: draft.id,
              user_id: activeUserId,
              version_number: draft.versionNumber,
              display_name: draft.displayName,
              status: "draft",
              is_active: false,
            })
        const { data: row, error } = await query.select("*").single()
        if (error || !row) return null
        saved = mapAvatarRow(row as AnyRow)
      }

      updateLocal((state) => ({
        ...state,
        avatars: [saved, ...state.avatars.filter((avatar) => avatar.id !== saved.id)],
      }))
      return saved
    },
    [activeUserId, getLiveClient, updateLocal]
  )

  // ---------- Studio / Team Mutations ----------

  const studioUpdateProjectStatus = useCallback(
    async (
      projectId: string,
      status: VideoProjectStatus,
      extras?: {
        assignedMemberId?: string | null
        assignedMemberName?: string
        teamId?: string | null
        estimatedDeliveryDate?: string | null
      }
    ) => {
      const ts = nowIso()
      const sb = getLiveClient()
      if (sb) {
        const updatePayload: Record<string, unknown> = { status }
        if (extras?.assignedMemberId !== undefined) {
          updatePayload.assigned_member_id = extras.assignedMemberId
        }
        if (extras?.teamId !== undefined) {
          updatePayload.team_id = extras.teamId
        }
        if (extras?.estimatedDeliveryDate !== undefined) {
          updatePayload.estimated_delivery_date = extras.estimatedDeliveryDate
        }
        const { error } = await sb
          .from("video_projects")
          .update(updatePayload)
          .eq("id", projectId)
        if (error) return false
        await refresh()
        return true
      }

      updateLocal((c) => ({
        ...c,
        projects: c.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                status,
                assignedMemberId:
                  extras?.assignedMemberId !== undefined
                    ? extras.assignedMemberId
                    : p.assignedMemberId,
                assignedMemberName:
                  extras?.assignedMemberName !== undefined
                    ? extras.assignedMemberName
                    : p.assignedMemberName,
                teamId:
                  extras?.teamId !== undefined ? extras.teamId : p.teamId,
                estimatedDeliveryDate:
                  extras?.estimatedDeliveryDate !== undefined
                    ? extras.estimatedDeliveryDate
                    : p.estimatedDeliveryDate,
                updatedAt: ts,
              }
            : p
        ),
      }))
      return true
    },
    [getLiveClient, refresh, updateLocal]
  )

  const studioRequestMissingInfo = useCallback(
    async (params: {
      projectId: string
      titleZh: string
      titleEn: string
      instructionsZh: string
      instructionsEn: string
    }) => {
      const project = stateRef.current.projects.find(
        (p) => p.id === params.projectId
      )
      if (!project) return false
      const ts = nowIso()

      const sb = getLiveClient()
      if (sb) {
        await sb.from("project_action_items").insert({
          project_id: project.id,
          client_id: project.clientId,
          action_type: "missing_info",
          status: "open",
          title_zh: params.titleZh,
          title_en: params.titleEn,
          instructions_zh: params.instructionsZh,
          instructions_en: params.instructionsEn,
        })
        await sb
          .from("video_projects")
          .update({ status: "action_required_info" })
          .eq("id", project.id)
        await refresh()
        notifyV6Event({
          kind: "missing_info_requested",
          projectId: project.id,
          projectTitle: project.title || project.id,
          titleZh: params.titleZh || "需要补充资料",
          titleEn: params.titleEn || "Additional info requested",
          bodyZh: params.instructionsZh,
          bodyEn: params.instructionsEn,
          note: params.instructionsZh || params.instructionsEn,
          dedupeKey: `missing_info:${project.id}:${ts}`,
        })
        return true
      }

      const item: ProjectActionItem = {
        id: makeId("act"),
        projectId: project.id,
        clientId: project.clientId,
        actionType: "missing_info",
        status: "open",
        titleZh: params.titleZh,
        titleEn: params.titleEn,
        instructionsZh: params.instructionsZh,
        instructionsEn: params.instructionsEn,
        payload: {},
        response: {},
        createdAt: ts,
        resolvedAt: null,
      }
      updateLocal((c) => ({
        ...c,
        actionItems: [item, ...c.actionItems],
        projects: c.projects.map((p) =>
          p.id === project.id
            ? { ...p, status: "action_required_info", updatedAt: ts }
            : p
        ),
      }))
      notifyV6Event({
        kind: "missing_info_requested",
        projectId: project.id,
        projectTitle: project.title || project.id,
        titleZh: params.titleZh || "需要补充资料",
        titleEn: params.titleEn || "Additional info requested",
        bodyZh: params.instructionsZh,
        bodyEn: params.instructionsEn,
        dedupeKey: `missing_info:${project.id}:${ts}`,
      })
      return true
    },
    [getLiveClient, notifyV6Event, refresh, updateLocal]
  )

  const studioUpsertCandidateSet = useCallback(
    async (params: {
      projectId: string
      category: CandidateCategory
      images: AvatarCandidateImage[]
      roundNumber?: number
    }) => {
      const project = stateRef.current.projects.find(
        (p) => p.id === params.projectId
      )
      if (!project) return false
      const roundNumber = params.roundNumber ?? 1
      const existing = stateRef.current.candidateSets.find(
        (s) =>
          s.projectId === params.projectId &&
          s.category === params.category &&
          s.roundNumber === roundNumber
      )

      const sb = getLiveClient()
      if (sb) {
        await sb.from("avatar_candidate_sets").upsert(
          {
            project_id: project.id,
            avatar_profile_id: project.avatarProfileId,
            client_id: project.clientId,
            round_number: roundNumber,
            category: params.category,
            images: params.images,
            replacement_requested: false,
            replacement_note: "",
          },
          { onConflict: "project_id,round_number,category" }
        )
        await refresh()
        return true
      }

      const nextSet: AvatarCandidateSet = existing
        ? {
            ...existing,
            images: params.images,
            replacementRequested: false,
            replacementNote: "",
          }
        : {
            id: makeId("cset"),
            projectId: project.id,
            avatarProfileId: project.avatarProfileId,
            clientId: project.clientId,
            roundNumber,
            category: params.category,
            images: params.images,
            selectedImageId: null,
            replacementRequested: false,
            replacementNote: "",
            isPublished: false,
            publishedAt: null,
            confirmedAt: null,
          }

      updateLocal((c) => ({
        ...c,
        candidateSets: existing
          ? c.candidateSets.map((s) => (s.id === existing.id ? nextSet : s))
          : [nextSet, ...c.candidateSets],
      }))
      return true
    },
    [getLiveClient, refresh, updateLocal]
  )

  const studioPublishCandidates = useCallback(
    async (projectId: string): Promise<{ ok: boolean; error?: string }> => {
      const project = stateRef.current.projects.find((p) => p.id === projectId)
      if (!project) return { ok: false, error: "project_not_found" }

      // Unified 6-pick-1 look photo gate (stored under primary "front" set or active 6-photo set)
      const latestFront = stateRef.current.candidateSets
        .filter((s) => s.projectId === projectId && s.category === "front")
        .sort((a, b) => b.roundNumber - a.roundNumber)[0]
      const fallbackSet = stateRef.current.candidateSets
        .filter((s) => s.projectId === projectId && s.images.length >= 6)
        .sort((a, b) => b.roundNumber - a.roundNumber)[0]
      const primarySet = latestFront && latestFront.images.length >= 6 ? latestFront : fallbackSet
      if (!primarySet || primarySet.images.length < 6) {
        return { ok: false, error: "incomplete_candidates_front" }
      }
      const toPublish: AvatarCandidateSet[] = [primarySet]

      const ts = nowIso()
      const sb = getLiveClient()
      if (sb) {
        await Promise.all(
          toPublish.map((s) =>
            sb
              .from("avatar_candidate_sets")
              .update({ is_published: true, published_at: ts })
              .eq("id", s.id)
          )
        )
        await sb
          .from("video_projects")
          .update({ status: "awaiting_identity" })
          .eq("id", projectId)
        await sb.from("project_action_items").insert({
          project_id: project.id,
          client_id: project.clientId,
          action_type: "identity_selection",
          status: "open",
          title_zh: "挑选并确认定妆照（6 选 1）",
          title_en: "Choose your look photo (1 of 6)",
          instructions_zh:
            "团队已准备好 6 张定妆照候选图，视频将完全基于您选择的这张照片生成。",
          instructions_en:
            "Select 1 of the 6 look photos to confirm and start video production.",
        })
        await refresh()
        notifyV6Event({
          kind: "candidates_published",
          projectId: project.id,
          projectTitle: project.title || project.id,
          titleZh: "数字人定妆照已就绪（6 选 1）",
          titleEn: "Look photos ready (1 of 6)",
          bodyZh: `请前往「${project.title || project.id}」从 6 张定妆照中选择 1 张确认。`,
          bodyEn: `Pick 1 of 6 look photos for "${project.title || project.id}".`,
          dedupeKey: `candidates_published:${project.id}:${ts}`,
        })
        return { ok: true }
      }

      const actionItem: ProjectActionItem = {
        id: makeId("act"),
        projectId: project.id,
        clientId: project.clientId,
        actionType: "identity_selection",
        status: "open",
        titleZh: "挑选并确认定妆照（6 选 1）",
        titleEn: "Choose your look photo (1 of 6)",
        instructionsZh:
          "团队已准备好 6 张定妆照候选图，视频将完全基于您选择的这张照片生成。",
        instructionsEn:
          "Select 1 of the 6 look photos to confirm and start video production.",
        payload: {},
        response: {},
        createdAt: ts,
        resolvedAt: null,
      }

      updateLocal((c) => ({
        ...c,
        candidateSets: c.candidateSets.map((s) =>
          toPublish.some((tp) => tp.id === s.id)
            ? { ...s, isPublished: true, publishedAt: ts }
            : s
        ),
        projects: c.projects.map((p) =>
          p.id === projectId
            ? { ...p, status: "awaiting_identity", updatedAt: ts }
            : p
        ),
        actionItems: [actionItem, ...c.actionItems],
      }))
      notifyV6Event({
        kind: "candidates_published",
        projectId: project.id,
        projectTitle: project.title || project.id,
        titleZh: "数字人定妆照已就绪（6 选 1）",
        titleEn: "Look photos ready (1 of 6)",
        bodyZh: `请前往「${project.title || project.id}」从 6 张定妆照中选择 1 张确认。`,
        bodyEn: `Pick 1 of 6 look photos for "${project.title || project.id}".`,
        dedupeKey: `candidates_published:${project.id}:${ts}`,
      })
      return { ok: true }
    },
    [getLiveClient, notifyV6Event, refresh, updateLocal]
  )

  const studioSubmitScriptForApproval = useCallback(
    async (projectId: string, scriptText: string) => {
      const project = stateRef.current.projects.find((p) => p.id === projectId)
      if (!project) return false
      const ts = nowIso()

      const sb = getLiveClient()
      if (sb) {
        await sb
          .from("video_projects")
          .update({
            approved_script_text: scriptText.trim(),
            script_approved_at: null,
            status: "awaiting_script",
          })
          .eq("id", projectId)
        await sb.from("project_action_items").insert({
          project_id: project.id,
          client_id: project.clientId,
          action_type: "script_approval",
          status: "open",
          title_zh: "确认视频口播台词",
          title_en: "Review and approve your script",
          instructions_zh: "团队已完成台词撰写，请审阅并确认后进入正式制作。",
          instructions_en:
            "Our team has prepared your script. Please review and approve it to start video production.",
        })
        await refresh()
        notifyV6Event({
          kind: "script_ready",
          projectId: project.id,
          projectTitle: project.title || project.id,
          titleZh: "视频口播台词待确认",
          titleEn: "Script ready for approval",
          bodyZh: `项目「${project.title || project.id}」台词已撰写完成，请审阅确认后进入制作。`,
          bodyEn: `Your script for "${project.title || project.id}" is ready for review and approval.`,
          dedupeKey: `script_ready:${project.id}:${ts}`,
        })
        return true
      }

      const actionItem: ProjectActionItem = {
        id: makeId("act"),
        projectId: project.id,
        clientId: project.clientId,
        actionType: "script_approval",
        status: "open",
        titleZh: "确认视频口播台词",
        titleEn: "Review and approve your script",
        instructionsZh: "团队已完成台词撰写，请审阅并确认后进入正式制作。",
        instructionsEn:
          "Our team has prepared your script. Please review and approve it to start video production.",
        payload: {},
        response: {},
        createdAt: ts,
        resolvedAt: null,
      }

      updateLocal((c) => ({
        ...c,
        projects: c.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                approvedScriptText: scriptText.trim(),
                scriptApprovedAt: null,
                status: "awaiting_script",
                updatedAt: ts,
              }
            : p
        ),
        actionItems: [actionItem, ...c.actionItems],
      }))
      notifyV6Event({
        kind: "script_ready",
        projectId: project.id,
        projectTitle: project.title || project.id,
        titleZh: "视频口播台词待确认",
        titleEn: "Script ready for approval",
        bodyZh: `项目「${project.title || project.id}」台词已撰写完成，请审阅确认后进入制作。`,
        bodyEn: `Your script for "${project.title || project.id}" is ready for review and approval.`,
        dedupeKey: `script_ready:${project.id}:${ts}`,
      })
      return true
    },
    [getLiveClient, notifyV6Event, refresh, updateLocal]
  )

  const studioSubmitForApproval = useCallback(
    async (params: {
      projectId: string
      fileId: string
      fileName: string
      aspectRatio: string
      resolution?: string
      notes?: string
      uploadedBy?: string
    }): Promise<{ ok: boolean; error?: string }> => {
      const project = stateRef.current.projects.find(
        (p) => p.id === params.projectId
      )
      if (!project) return { ok: false, error: "project_not_found" }

      const ts = nowIso()
      const approvedCount = getApprovedDeliveries(project.deliveries).length
      const isRevision =
        approvedCount > 0 || Boolean(project.entitlementConsumedAt)
      const versionCode = getNextDeliveryVersionCode(project.deliveries)
      const actor = params.uploadedBy || "Studio Producer"
      const newDelivery: ProjectDeliveryVersion = {
        id: makeId("del"),
        versionCode,
        fileId: params.fileId,
        fileName: params.fileName,
        aspectRatio: params.aspectRatio,
        resolution: params.resolution || "original",
        notes: params.notes?.trim() || "",
        uploadedBy: actor,
        createdAt: ts,
        isRevision,
        approvalStatus: "pending",
      }
      const nextDeliveries: ProjectDeliveryVersion[] = [
        ...project.deliveries.map((d) =>
          d.approvalStatus === "pending"
            ? {
                ...d,
                approvalStatus: "rejected" as const,
                reviewedBy: actor,
                reviewedAt: ts,
                reviewNote: "Replaced by newer submission",
              }
            : d
        ),
        newDelivery,
      ]

      const sb = getLiveClient()
      if (sb) {
        const { error: updateErr } = await sb
          .from("video_projects")
          .update({
            deliveries: nextDeliveries,
            status: "pending_approval",
          })
          .eq("id", project.id)
        if (updateErr) return { ok: false, error: updateErr.message }
        await refresh()
        return { ok: true }
      }

      updateLocal((c) => ({
        ...c,
        projects: c.projects.map((p) =>
          p.id === project.id
            ? {
                ...p,
                deliveries: nextDeliveries,
                status: "pending_approval",
                updatedAt: ts,
              }
            : p
        ),
      }))
      return { ok: true }
    },
    [getLiveClient, refresh, updateLocal]
  )

  const adminApproveDelivery = useCallback(
    async (params: {
      projectId: string
      deliveryId: string
      reviewedBy?: string
    }): Promise<{ ok: boolean; error?: string }> => {
      const project = stateRef.current.projects.find(
        (p) => p.id === params.projectId
      )
      if (!project) return { ok: false, error: "project_not_found" }

      const target = project.deliveries.find((d) => d.id === params.deliveryId)
      if (!target) return { ok: false, error: "delivery_not_found" }
      if (
        target.approvalStatus === "approved" &&
        project.status === "ready_to_download"
      ) {
        return { ok: true }
      }

      const ts = nowIso()
      const reviewer = params.reviewedBy || "Admin"
      const approvedBefore = getApprovedDeliveries(project.deliveries).length
      const isRevision =
        approvedBefore > 0 || Boolean(project.entitlementConsumedAt)

      const nextDeliveries: ProjectDeliveryVersion[] = project.deliveries.map(
        (d) =>
          d.id === target.id
            ? {
                ...d,
                approvalStatus: "approved" as const,
                reviewedBy: reviewer,
                reviewedAt: ts,
                reviewNote: null,
              }
            : d
      )

      const sb = getLiveClient()
      if (sb) {
        if (!isRevision) {
          const { error: consumeErr } = await sb.rpc(
            "consume_project_entitlement",
            { p_project_id: project.id }
          )
          if (consumeErr) return { ok: false, error: consumeErr.message }
        }
        const { error: updateErr } = await sb
          .from("video_projects")
          .update({
            deliveries: nextDeliveries,
            status: "ready_to_download",
            delivered_at: project.deliveredAt ?? ts,
          })
          .eq("id", project.id)
        if (updateErr) return { ok: false, error: updateErr.message }
        await refresh()
        notifyV6Event({
          kind: isRevision ? "revision_delivered" : "video_delivered",
          projectId: project.id,
          projectTitle: project.title || project.id,
          titleZh: isRevision
            ? `修改版成片 ${target.versionCode} 已交付`
            : `正式成片 ${target.versionCode} 已交付`,
          titleEn: isRevision
            ? `Revised video ${target.versionCode} delivered`
            : `Final video ${target.versionCode} delivered`,
          bodyZh: `项目「${project.title || project.id}」已上传无水印 MP4，欢迎在线观看与下载。`,
          bodyEn: `Your watermark-free MP4 for "${project.title || project.id}" is ready to watch and download.`,
          note: target.notes,
          dedupeKey: `${isRevision ? "revision" : "delivery"}:${project.id}:${target.versionCode}`,
        })
        return { ok: true }
      }

      const shouldConsume = !isRevision && Boolean(project.entitlementBucketId)
      updateLocal((c) => ({
        ...c,
        buckets: shouldConsume
          ? consumeBucketInMemory(c.buckets, project.entitlementBucketId)
          : c.buckets,
        ledger: shouldConsume
          ? [
              {
                id: makeId("ldg"),
                userId: project.clientId,
                bucketId: project.entitlementBucketId,
                sourceOrderId: null,
                projectId: project.id,
                entitlementType: project.entitlementType,
                eventType: "consume",
                delta: 0,
                note: `Initial delivery (${target.versionCode})`,
                createdAt: ts,
              },
              ...c.ledger,
            ]
          : c.ledger,
        projects: c.projects.map((p) =>
          p.id === project.id
            ? {
                ...p,
                deliveries: nextDeliveries,
                status: "ready_to_download",
                deliveredAt: p.deliveredAt ?? ts,
                entitlementConsumedAt: p.entitlementConsumedAt ?? ts,
                updatedAt: ts,
              }
            : p
        ),
      }))
      notifyV6Event({
        kind: isRevision ? "revision_delivered" : "video_delivered",
        projectId: project.id,
        projectTitle: project.title || project.id,
        titleZh: isRevision
          ? `修改版成片 ${target.versionCode} 已交付`
          : `正式成片 ${target.versionCode} 已交付`,
        titleEn: isRevision
          ? `Revised video ${target.versionCode} delivered`
          : `Final video ${target.versionCode} delivered`,
        bodyZh: `项目「${project.title || project.id}」已上传无水印 MP4，欢迎在线观看与下载。`,
        bodyEn: `Your watermark-free MP4 for "${project.title || project.id}" is ready to watch and download.`,
        dedupeKey: `${isRevision ? "revision" : "delivery"}:${project.id}:${target.versionCode}`,
      })
      return { ok: true }
    },
    [getLiveClient, notifyV6Event, refresh, updateLocal]
  )

  const adminRejectDelivery = useCallback(
    async (params: {
      projectId: string
      deliveryId: string
      reason: string
      reviewedBy?: string
    }): Promise<{ ok: boolean; error?: string }> => {
      const project = stateRef.current.projects.find(
        (p) => p.id === params.projectId
      )
      if (!project) return { ok: false, error: "project_not_found" }

      const target = project.deliveries.find((d) => d.id === params.deliveryId)
      if (!target) return { ok: false, error: "delivery_not_found" }

      const ts = nowIso()
      const reviewer = params.reviewedBy || "Admin"
      const nextDeliveries: ProjectDeliveryVersion[] = project.deliveries.map(
        (d) =>
          d.id === target.id
            ? {
                ...d,
                approvalStatus: "rejected" as const,
                reviewedBy: reviewer,
                reviewedAt: ts,
                reviewNote: params.reason.trim(),
              }
            : d
      )
      const isRevision =
        getApprovedDeliveries(nextDeliveries).length > 0 ||
        Boolean(project.entitlementConsumedAt)
      const nextStatus: VideoProjectStatus = isRevision
        ? "revision_in_progress"
        : "in_production"

      const sb = getLiveClient()
      if (sb) {
        const { error: updateErr } = await sb
          .from("video_projects")
          .update({
            deliveries: nextDeliveries,
            status: nextStatus,
          })
          .eq("id", project.id)
        if (updateErr) return { ok: false, error: updateErr.message }
        await refresh()
        return { ok: true }
      }

      updateLocal((c) => ({
        ...c,
        projects: c.projects.map((p) =>
          p.id === project.id
            ? {
                ...p,
                deliveries: nextDeliveries,
                status: nextStatus,
                updatedAt: ts,
              }
            : p
        ),
      }))
      return { ok: true }
    },
    [getLiveClient, refresh, updateLocal]
  )

  const studioDeliverVideo = useCallback(
    async (params: {
      projectId: string
      fileId: string
      fileName: string
      aspectRatio: string
      resolution?: string
      notes?: string
      uploadedBy?: string
    }): Promise<{ ok: boolean; error?: string }> => {
      const project = stateRef.current.projects.find(
        (p) => p.id === params.projectId
      )
      if (!project) return { ok: false, error: "project_not_found" }

      const ts = nowIso()
      const approvedCount = getApprovedDeliveries(project.deliveries).length
      const isRevision =
        approvedCount > 0 || Boolean(project.entitlementConsumedAt)
      const versionCode = getNextDeliveryVersionCode(project.deliveries)
      const actor = params.uploadedBy || "Admin"
      const newDelivery: ProjectDeliveryVersion = {
        id: makeId("del"),
        versionCode,
        fileId: params.fileId,
        fileName: params.fileName,
        aspectRatio: params.aspectRatio,
        resolution: params.resolution || "original",
        notes: params.notes?.trim() || "",
        uploadedBy: actor,
        createdAt: ts,
        isRevision,
        approvalStatus: "approved",
        reviewedBy: actor,
        reviewedAt: ts,
      }
      const nextDeliveries: ProjectDeliveryVersion[] = [
        ...project.deliveries.map((d) =>
          d.approvalStatus === "pending"
            ? {
                ...d,
                approvalStatus: "rejected" as const,
                reviewedBy: actor,
                reviewedAt: ts,
                reviewNote: "Superseded by direct delivery",
              }
            : d
        ),
        newDelivery,
      ]

      const sb = getLiveClient()
      if (sb) {
        if (!isRevision) {
          const { error: consumeErr } = await sb.rpc(
            "consume_project_entitlement",
            { p_project_id: project.id }
          )
          if (consumeErr) return { ok: false, error: consumeErr.message }
        }
        const { error: updateErr } = await sb
          .from("video_projects")
          .update({
            deliveries: nextDeliveries,
            status: "ready_to_download",
            delivered_at: ts,
          })
          .eq("id", project.id)
        if (updateErr) return { ok: false, error: updateErr.message }
        await refresh()
        notifyV6Event({
          kind: isRevision ? "revision_delivered" : "video_delivered",
          projectId: project.id,
          projectTitle: project.title || project.id,
          titleZh: isRevision
            ? `修改版成片 ${newDelivery.versionCode} 已交付`
            : `正式成片 ${newDelivery.versionCode} 已交付`,
          titleEn: isRevision
            ? `Revised video ${newDelivery.versionCode} delivered`
            : `Final video ${newDelivery.versionCode} delivered`,
          bodyZh: `项目「${project.title || project.id}」已上传无水印 MP4，欢迎在线观看与下载。`,
          bodyEn: `Your watermark-free MP4 for "${project.title || project.id}" is ready to watch and download.`,
          note: params.notes,
          dedupeKey: `${isRevision ? "revision" : "delivery"}:${project.id}:${newDelivery.versionCode}`,
        })
        return { ok: true }
      }

      const shouldConsume = !isRevision && Boolean(project.entitlementBucketId)
      updateLocal((c) => ({
        ...c,
        buckets: shouldConsume
          ? consumeBucketInMemory(c.buckets, project.entitlementBucketId)
          : c.buckets,
        ledger: shouldConsume
          ? [
              {
                id: makeId("ldg"),
                userId: project.clientId,
                bucketId: project.entitlementBucketId,
                sourceOrderId: null,
                projectId: project.id,
                entitlementType: project.entitlementType,
                eventType: "consume",
                delta: 0,
                note: `Initial delivery (${newDelivery.versionCode})`,
                createdAt: ts,
              },
              ...c.ledger,
            ]
          : c.ledger,
        projects: c.projects.map((p) =>
          p.id === project.id
            ? {
                ...p,
                deliveries: nextDeliveries,
                status: "ready_to_download",
                deliveredAt: ts,
                entitlementConsumedAt: p.entitlementConsumedAt ?? ts,
                updatedAt: ts,
              }
            : p
        ),
      }))
      notifyV6Event({
        kind: isRevision ? "revision_delivered" : "video_delivered",
        projectId: project.id,
        projectTitle: project.title || project.id,
        titleZh: isRevision
          ? `修改版成片 ${newDelivery.versionCode} 已交付`
          : `正式成片 ${newDelivery.versionCode} 已交付`,
        titleEn: isRevision
          ? `Revised video ${newDelivery.versionCode} delivered`
          : `Final video ${newDelivery.versionCode} delivered`,
        bodyZh: `项目「${project.title || project.id}」已上传无水印 MP4，欢迎在线观看与下载。`,
        bodyEn: `Your watermark-free MP4 for "${project.title || project.id}" is ready to watch and download.`,
        dedupeKey: `${isRevision ? "revision" : "delivery"}:${project.id}:${newDelivery.versionCode}`,
      })
      return { ok: true }
    },
    [getLiveClient, notifyV6Event, refresh, updateLocal]
  )

  const adminGrantOrAdjustEntitlement = useCallback(
    async (params: {
      userId: string
      entitlementType: VideoCreditType
      orderId: string | null
      delta: number
      note: string
      requestId: string
    }): Promise<{ ok: true } | { ok: false; error: string }> => {
      const { userId, entitlementType, delta, note, requestId, orderId } = params
      const ts = nowIso()
      const sb = getLiveClient()
      if (isLiveSupabase) {
        if (!sb) return { ok: false, error: "adjustment_forbidden" }
        const { error } = await sb.rpc("adjust_client_entitlement", {
          p_user_id: userId,
          p_entitlement_type: entitlementType,
          p_delta: delta,
          p_note: note,
          p_request_id: requestId,
          p_order_id: orderId,
        })
        await refresh()
        return error ? { ok: false, error: error.message } : { ok: true }
      }

      const current = stateRef.current
      if (current.ledger.some((entry) => entry.id === `${requestId}:0`)) {
        return { ok: true }
      }
      const orderBuckets = current.buckets.filter((bucket) =>
        bucket.sourceOrderId === orderId && bucket.userId === userId && bucket.entitlementType === entitlementType
      )
      let changes
      if (orderId === null) {
        if (delta <= 0) return { ok: false, error: "invalid_adjustment" }
        changes = grantBucketsInMemory(current.buckets, userId, null, [
          { type: entitlementType, quantity: delta, idempotencyKey: requestId },
        ], ts).added.map((bucket) => ({ bucket, delta }))
      } else if (delta > 0) {
        const now = Date.parse(ts)
        const bucket = orderBuckets.filter((item) =>
          Date.parse(item.effectiveAt) <= now && (!item.expiresAt || Date.parse(item.expiresAt) > now)
        ).sort(sortBucketsForDeduction)[0]
        if (!bucket) return { ok: false, error: "adjustment_order_not_eligible" }
        changes = [{ bucket: { ...bucket, grantedQty: bucket.grantedQty + delta, availableQty: bucket.availableQty + delta }, delta }]
      } else {
        changes = revokeAvailableBucketsInMemory(orderBuckets, userId, entitlementType, -delta, ts)
      }
      if (!changes) return { ok: false, error: "insufficient_entitlement" }

      const changedBuckets = new Map(changes.map(({ bucket }) => [bucket.id, bucket]))
      const nextBuckets = orderId === null
        ? [...current.buckets, ...changedBuckets.values()]
        : current.buckets.map((bucket) => changedBuckets.get(bucket.id) ?? bucket)
      const entries = changes.map(({ bucket, delta: change }, index): EntitlementLedgerEntry => ({
        id: `${requestId}:${index}`,
        userId,
        bucketId: bucket.id,
        sourceOrderId: bucket.sourceOrderId,
        projectId: null,
        entitlementType,
        eventType: "admin_adjust",
        delta: change,
        note,
        actorUserId: activeUserId,
        createdAt: ts,
      }))
      const next = { ...current, buckets: nextBuckets, ledger: [...entries, ...current.ledger] }
      stateRef.current = next
      updateLocal(() => next)
      return { ok: true }
    },
    [activeUserId, getLiveClient, isLiveSupabase, refresh, updateLocal]
  )

  const value = useMemo<V6StudioContextValue>(
    () => ({
      loading,
      entitlementsError,
      buckets: state.buckets,
      ledger: state.ledger,
      entitlementSummary,
      avatars: state.avatars,
      activeAvatar,
      brandProfiles: state.brandProfiles,
      defaultBrandProfile,
      projects: state.projects,
      candidateSets: state.candidateSets,
      actionItems: state.actionItems,
      notes: state.notes,
      consents: state.consents,
      refresh,
      createProjectDraft,
      loadProjectDraft,
      saveProjectDraft,
      loadDraftAuthorization,
      saveDraftAuthorization,
      submitProject,
      cancelProject,
      selectCandidateImage,
      requestCandidateReplacement,
      confirmDigitalIdentity,
      resolveActionItem,
      approveProjectScript,
      addProjectNote,
      requestRevision,
      saveBrandProfile,
      saveAvatarDraft,
      studioUpdateProjectStatus,
      studioRequestMissingInfo,
      studioUpsertCandidateSet,
      studioPublishCandidates,
      studioSubmitScriptForApproval,
      studioSubmitForApproval,
      adminApproveDelivery,
      adminRejectDelivery,
      studioDeliverVideo,
      adminGrantOrAdjustEntitlement,
    }),
    [
      loading,
      entitlementsError,
      state,
      entitlementSummary,
      activeAvatar,
      defaultBrandProfile,
      refresh,
      createProjectDraft,
      loadProjectDraft,
      saveProjectDraft,
      loadDraftAuthorization,
      saveDraftAuthorization,
      submitProject,
      cancelProject,
      selectCandidateImage,
      requestCandidateReplacement,
      confirmDigitalIdentity,
      resolveActionItem,
      approveProjectScript,
      addProjectNote,
      requestRevision,
      saveBrandProfile,
      saveAvatarDraft,
      studioUpdateProjectStatus,
      studioRequestMissingInfo,
      studioUpsertCandidateSet,
      studioPublishCandidates,
      studioSubmitScriptForApproval,
      studioSubmitForApproval,
      adminApproveDelivery,
      adminRejectDelivery,
      studioDeliverVideo,
      adminGrantOrAdjustEntitlement,
    ]
  )

  return (
    <V6StudioContext.Provider value={value}>{children}</V6StudioContext.Provider>
  )
}

export function useV6Studio() {
  const ctx = useContext(V6StudioContext)
  if (!ctx) {
    throw new Error("useV6Studio must be used inside V6StudioProvider")
  }
  return ctx
}
