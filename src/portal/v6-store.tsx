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

import { getSupabaseClient } from "@/lib/supabase"
import { useDemo } from "./demo"
import { createDemoProjectScenarios, demoFinalVideo } from "./v6-demo-scenarios"
import {
  computeExtraRuntimeBlocks,
  consumeBucketInMemory,
  grantBucketsInMemory,
  releaseBucketInMemory,
  reserveBucketInMemory,
  resolveOrderEntitlementGrants,
  summarizeEntitlementBuckets,
} from "./v6-entitlements"
import {
  V6_TERMS_VERSION,
  type AvatarCandidateImage,
  type AvatarCandidateSet,
  type AvatarProfile,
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
    durationSeconds: 60,
    extraRuntimeBlocks: 0,
    aspectRatio: "9:16",
    auxiliaryFiles: [],
    targetPublishDate: "",
    additionalNotes: "",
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

  const candidateSets: AvatarCandidateSet[] = (
    ["front", "side", "half"] as CandidateCategory[]
  ).map((category) => ({
    id: `cset-demo-${category}`,
    projectId: project1Id,
    avatarProfileId: avatarDraftId,
    clientId: userId,
    roundNumber: 1,
    category,
    images: buildDemoCandidateImages(category, 1),
    selectedImageId: null,
    replacementRequested: false,
    replacementNote: "",
    isPublished: true,
    publishedAt: ts,
    confirmedAt: null,
  }))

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
          fileName: "northstar-brand-story-1080p.mp4",
          aspectRatio: "16:9",
          resolution: "1080p",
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
      titleZh: "挑选并确认三类数字人形象（18 选 3）",
      titleEn: "Choose your digital identity (3 views)",
      instructionsZh:
        "我们的团队已为您准备好正脸特写、侧脸与半身三类各 6 张候选图，请在每一类中选出 1 张最满意的形象并确认。",
      instructionsEn:
        "Our team has prepared 6 options for each of three views: front-facing close-up, side profile, and half-body. Pick one from each view to start production.",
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
      body: "All 18 digital identity options are ready across Front Close-Up, Side Profile, and Half-Body.",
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
      appearancePreferences: materialsRaw.appearancePreferences ?? "",
    },
    contentSpec: {
      ...createDefaultContentSpec(),
      ...contentRaw,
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
  saveProjectDraft: (
    projectId: string,
    patch: Partial<VideoProject>
  ) => Promise<VideoProject | null>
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
  requestNewAvatarVersion: (displayName?: string) => Promise<AvatarProfile | null>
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
    entitlementType: EntitlementType
    delta: number
    note: string
  }) => Promise<boolean>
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
            window.location.pathname.startsWith("/zh")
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
        ordersRes,
      ] = await Promise.all([
        sb
          .from("entitlement_buckets")
          .select("*")
          .order("created_at", { ascending: false }),
        sb
          .from("entitlement_ledger")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
        sb
          .from("avatar_profiles")
          .select("*")
          .order("version_number", { ascending: false }),
        sb
          .from("brand_profiles")
          .select("*")
          .order("updated_at", { ascending: false }),
        sb
          .from("video_projects")
          .select("*")
          .order("updated_at", { ascending: false }),
        sb
          .from("avatar_candidate_sets")
          .select("*")
          .order("round_number", { ascending: false }),
        sb
          .from("project_action_items")
          .select("*")
          .order("created_at", { ascending: false }),
        sb
          .from("project_notes")
          .select("*")
          .order("created_at", { ascending: true }),
        sb
          .from("consent_records")
          .select("*")
          .order("accepted_at", { ascending: false }),
        sb
          .from("orders")
          .select("id, client_id, plan_id, addon_ids, video_credits_total")
          .eq("client_id", activeUserId),
      ])

      if (requestId !== refreshId.current) return
      if (bucketsRes.error) {
        setEntitlementsError(bucketsRes.error.message)
      }

      let mappedBuckets = (bucketsRes.data ?? []).map((r) =>
        mapBucketRow(r as AnyRow)
      )
      let mappedLedger = (ledgerRes.data ?? []).map((r) =>
        mapLedgerRow(r as AnyRow)
      )

      // Self-healing idempotent backfill: if a paid order exists in public.orders
      // without any corresponding entitlement_buckets (e.g. client-vs-webhook race),
      // grant its typed entitlements idempotently and re-read buckets.
      if (!bucketsRes.error && !ordersRes.error && ordersRes.data?.length) {
        const grantedOrderIds = new Set(
          mappedBuckets
            .map((b) => b.sourceOrderId)
            .filter((id): id is string => Boolean(id))
        )
        const ungrantedOrders = (ordersRes.data as AnyRow[]).filter(
          (o) =>
            typeof o.id === "string" &&
            !grantedOrderIds.has(o.id) &&
            Number(o.video_credits_total ?? 0) > 0
        )
        if (ungrantedOrders.length > 0) {
          let grantedAny = false
          for (const ord of ungrantedOrders) {
            const ordId = String(ord.id)
            const grants = resolveOrderEntitlementGrants({
              orderId: ordId,
              planId: (ord.plan_id as string | null) ?? null,
              addonIds: Array.isArray(ord.addon_ids)
                ? (ord.addon_ids as string[])
                : [],
              videoCount: Number(ord.video_credits_total ?? 1),
            })
            if (grants.length === 0) continue
            const { error: rpcErr } = await sb.rpc("grant_order_entitlements", {
              p_user_id: String(ord.client_id || activeUserId),
              p_order_id: ordId,
              p_grants: grants,
              p_actor_id: activeUserId,
            })
            if (!rpcErr) grantedAny = true
          }
          if (grantedAny) {
            const [freshBuckets, freshLedger] = await Promise.all([
              sb
                .from("entitlement_buckets")
                .select("*")
                .order("created_at", { ascending: false }),
              sb
                .from("entitlement_ledger")
                .select("*")
                .order("created_at", { ascending: false })
                .limit(100),
            ])
            if (!freshBuckets.error && freshBuckets.data) {
              mappedBuckets = freshBuckets.data.map((r) =>
                mapBucketRow(r as AnyRow)
              )
            }
            if (!freshLedger.error && freshLedger.data) {
              mappedLedger = freshLedger.data.map((r) =>
                mapLedgerRow(r as AnyRow)
              )
            }
          }
        }
      }

      if (requestId !== refreshId.current) return
      setState({
        buckets: mappedBuckets,
        ledger: mappedLedger,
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
      if (!detail) return
      const grants = resolveOrderEntitlementGrants({
        orderId: detail.orderId,
        planId: detail.planId,
        addonIds: detail.addonIds,
        videoCount: detail.videoCount,
      })
      const targetUserId = detail.userId || activeUserId
      if (isLiveSupabase) {
        const sb = getLiveClient()
        if (sb && grants.length > 0) {
          void sb
            .rpc("grant_order_entitlements", {
              p_user_id: targetUserId,
              p_order_id: detail.orderId,
              p_grants: grants,
              p_actor_id: activeUserId,
            })
            .then(() => refresh())
        } else {
          void refresh()
        }
        return
      }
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
  }, [isLiveSupabase, activeUserId, getLiveClient, refresh, updateLocal])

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
      const hasReadyAvatar = Boolean(activeAvatar)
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
        avatarProfileId: initial?.avatarProfileId ?? activeAvatar?.id ?? null,
        usesExistingAvatar: initial?.usesExistingAvatar ?? hasReadyAvatar,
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
          appearancePreferences: "",
          ...initial?.rawMaterials,
        },
        contentSpec: {
          ...createDefaultContentSpec(),
          ...initial?.contentSpec,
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
        if (!error && inserted) {
          const mapped = mapProjectRow(inserted as AnyRow)
          updateLocal((c) => ({ ...c, projects: [mapped, ...c.projects] }))
          return mapped
        }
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

  const saveProjectDraft = useCallback(
    async (
      projectId: string,
      patch: Partial<VideoProject>
    ): Promise<VideoProject | null> => {
      const existing = stateRef.current.projects.find((p) => p.id === projectId)
      if (!existing) return null

      const nextContentSpec = patch.contentSpec
        ? {
            ...existing.contentSpec,
            ...patch.contentSpec,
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
        await sb
          .from("video_projects")
          .update({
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
      }

      updateLocal((c) => ({
        ...c,
        projects: c.projects.map((p) => (p.id === projectId ? merged : p)),
      }))
      return merged
    },
    [getLiveClient, updateLocal]
  )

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
        // Reserve typed entitlement atomically via DB RPC
        const { data: reserveData, error: reserveErr } = await sb.rpc(
          "reserve_project_entitlement",
          {
            p_project_id: project.id,
            p_entitlement_type: project.entitlementType,
          }
        )
        if (reserveErr) {
          return { ok: false, error: reserveErr.message }
        }
        const reserveJson = reserveData as {
          ok?: boolean
          error?: string
          bucket_id?: string
        }
        if (!reserveJson?.ok) {
          return {
            ok: false,
            error: reserveJson?.error || "insufficient_entitlement",
          }
        }

        // Persist independent consent records
        const assetRefs = [
          ...project.rawMaterials.photos.map((p) => p.fileId),
          ...(project.rawMaterials.voice ? [project.rawMaterials.voice.fileId] : []),
        ]
        if (params.consents.length > 0) {
          await sb.from("consent_records").insert(
            params.consents.map((item) => ({
              user_id: activeUserId,
              project_id: project.id,
              avatar_profile_id: project.avatarProfileId,
              consent_type: item.consentType,
              terms_version: V6_TERMS_VERSION,
              signer_name: params.signerName,
              asset_refs: assetRefs,
              accepted: item.accepted,
              accepted_at: ts,
            }))
          )
        }

        // Create draft avatar profile if first-time user without active avatar
        let avatarProfileId = project.avatarProfileId
        if (!project.usesExistingAvatar && !avatarProfileId) {
          const { data: avatarRow } = await sb
            .from("avatar_profiles")
            .insert({
              user_id: activeUserId,
              version_number: stateRef.current.avatars.length + 1,
              display_name: `${project.aboutSnapshot.fullName || activeUserName} Avatar`,
              status: "preparing_candidates",
              source_photos: project.rawMaterials.photos,
              voice_sample: project.rawMaterials.voice ?? null,
              appearance_preferences:
                project.rawMaterials.appearancePreferences ?? "",
              is_active: false,
            })
            .select("*")
            .single()
          if (avatarRow) avatarProfileId = String((avatarRow as AnyRow).id)
        }

        const { data: updatedRow, error: updateErr } = await sb
          .from("video_projects")
          .update({
            status: "submitted",
            brand_profile_id: brandId,
            avatar_profile_id: avatarProfileId,
            submitted_at: ts,
            approved_script_text:
              project.contentSpec.entryMode === "own_script"
                ? project.contentSpec.scriptText
                : null,
            script_approved_at:
              project.contentSpec.entryMode === "own_script" ? ts : null,
          })
          .eq("id", project.id)
          .select("*")
          .single()

        if (updateErr || !updatedRow) {
          return { ok: false, error: updateErr?.message || "submit_failed" }
        }

        await refresh()
        const submittedLive = mapProjectRow(updatedRow as AnyRow)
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

      const updatedProject: VideoProject = {
        ...project,
        brandProfileId: brandId,
        avatarProfileId,
        entitlementBucketId: reserved.bucketId,
        entitlementReservedAt: ts,
        status: "submitted",
        submittedAt: ts,
        approvedScriptText:
          project.contentSpec.entryMode === "own_script"
            ? project.contentSpec.scriptText
            : project.approvedScriptText,
        scriptApprovedAt:
          project.contentSpec.entryMode === "own_script" ? ts : null,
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
    [activeUserId, activeUserName, getLiveClient, notifyV6Event, refresh, saveBrandProfile, updateLocal]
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

      const categories: CandidateCategory[] = ["front", "side", "half"]
      const confirmedImages: AvatarProfile["confirmedImages"] = {}
      const latestSets: AvatarCandidateSet[] = []

      for (const cat of categories) {
        const latest = stateRef.current.candidateSets
          .filter((s) => s.projectId === params.projectId && s.category === cat)
          .sort((a, b) => b.roundNumber - a.roundNumber)[0]
        if (!latest || !latest.selectedImageId) {
          return { ok: false, error: `missing_selection_${cat}` }
        }
        const img = latest.images.find((i) => i.id === latest.selectedImageId)
        if (!img) {
          return { ok: false, error: `invalid_selection_${cat}` }
        }
        latestSets.push(latest)
        confirmedImages[cat] = {
          candidateId: img.id,
          fileId: img.fileId,
          fileName: img.fileName,
          confirmedAt: nowIso(),
        }
      }

      const ts = nowIso()
      const needsScriptApproval =
        !project.scriptApprovedAt &&
        !params.approveScriptToo &&
        project.contentSpec.entryMode !== "own_script"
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
          await sb
            .from("avatar_profiles")
            .update({ is_active: false })
            .eq("user_id", project.clientId)
            .neq("id", project.avatarProfileId)
          await sb
            .from("avatar_profiles")
            .update({
              status: "ready",
              confirmed_images: confirmedImages,
              confirmed_at: ts,
              is_active: true,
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
              isActive: true,
              updatedAt: ts,
            }
          }
          if (a.userId === project.clientId) {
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

  const requestNewAvatarVersion = useCallback(
    async (displayName?: string): Promise<AvatarProfile | null> => {
      const ts = nowIso()
      const nextVersion =
        stateRef.current.avatars.reduce(
          (max, a) => Math.max(max, a.versionNumber),
          0
        ) + 1
      const draft: AvatarProfile = {
        id: makeId("avatar"),
        userId: activeUserId,
        versionNumber: nextVersion,
        displayName: displayName?.trim() || `Digital Avatar v${nextVersion}`,
        status: "draft",
        sourcePhotos: [],
        voiceSample: null,
        appearancePreferences: "",
        confirmedImages: {},
        confirmedAt: null,
        isActive: false,
        createdAt: ts,
        updatedAt: ts,
      }

      const sb = getLiveClient()
      if (sb) {
        const { data: row, error } = await sb
          .from("avatar_profiles")
          .insert({
            user_id: activeUserId,
            version_number: draft.versionNumber,
            display_name: draft.displayName,
            status: "draft",
            is_active: false,
          })
          .select("*")
          .single()
        if (!error && row) {
          const mapped = mapAvatarRow(row as AnyRow)
          updateLocal((c) => ({ ...c, avatars: [mapped, ...c.avatars] }))
          return mapped
        }
        return null
      }

      updateLocal((c) => ({ ...c, avatars: [draft, ...c.avatars] }))
      return draft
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

      // Enforce V6 gate: 3 categories x 6 images = 18 images
      const categories: CandidateCategory[] = ["front", "side", "half"]
      const toPublish: AvatarCandidateSet[] = []
      for (const cat of categories) {
        const latest = stateRef.current.candidateSets
          .filter((s) => s.projectId === projectId && s.category === cat)
          .sort((a, b) => b.roundNumber - a.roundNumber)[0]
        if (!latest || latest.images.length < 6) {
          return { ok: false, error: `incomplete_candidates_${cat}` }
        }
        toPublish.push(latest)
      }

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
          title_zh: "挑选并确认三类数字人形象（18 选 3）",
          title_en: "Choose your digital identity (3 views)",
          instructions_zh:
            "请分别在正脸特写、侧脸与半身三类各 6 张候选图中各选出 1 张确认。",
          instructions_en:
            "Select 1 image from each of the 3 views (6 options each) to confirm your digital identity.",
        })
        await refresh()
        notifyV6Event({
          kind: "candidates_published",
          projectId: project.id,
          projectTitle: project.title || project.id,
          titleZh: "数字人候选图已就绪（18 选 3）",
          titleEn: "Digital identity options ready",
          bodyZh: `请前往「${project.title || project.id}」分别挑选正脸、侧脸与半身各 1 张确认形象。`,
          bodyEn: `Choose 1 favorite from Front, Side, and Half-body options for "${project.title || project.id}".`,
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
        titleZh: "挑选并确认三类数字人形象（18 选 3）",
        titleEn: "Choose your digital identity (3 views)",
        instructionsZh:
          "请分别在正脸特写、侧脸与半身三类各 6 张候选图中各选出 1 张确认。",
        instructionsEn:
          "Select 1 image from each of the 3 views (6 options each) to confirm your digital identity.",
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
        titleZh: "数字人候选图已就绪（18 选 3）",
        titleEn: "Digital identity options ready",
        bodyZh: `请前往「${project.title || project.id}」分别挑选正脸、侧脸与半身各 1 张确认形象。`,
        bodyEn: `Choose 1 favorite from Front, Side, and Half-body options for "${project.title || project.id}".`,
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
      const isRevision =
        project.deliveries.length > 0 || Boolean(project.entitlementConsumedAt)
      const versionNum = project.deliveries.length + 1
      const newDelivery: ProjectDeliveryVersion = {
        id: makeId("del"),
        versionCode: `v${versionNum}.0`,
        fileId: params.fileId,
        fileName: params.fileName,
        aspectRatio: params.aspectRatio,
        resolution: params.resolution || "1080p",
        notes: params.notes?.trim() || "",
        uploadedBy: params.uploadedBy || "Studio Producer",
        createdAt: ts,
        isRevision,
      }
      const nextDeliveries = [...project.deliveries, newDelivery]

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
      entitlementType: EntitlementType
      delta: number
      note: string
    }) => {
      if (params.delta === 0) return false
      const ts = nowIso()
      const sb = getLiveClient()
      if (sb) {
        if (params.delta > 0) {
          const { error } = await sb.from("entitlement_buckets").insert({
            user_id: params.userId,
            entitlement_type: params.entitlementType,
            granted_qty: params.delta,
            effective_at: ts,
            metadata: { adminNote: params.note },
          })
          if (error) return false
        }
        await sb.from("entitlement_ledger").insert({
          user_id: params.userId,
          entitlement_type: params.entitlementType,
          event_type: "admin_adjust",
          delta: params.delta,
          note: params.note,
          actor_user_id: activeUserId,
        })
        await refresh()
        return true
      }

      const bktId = makeId("bkt")
      updateLocal((c) => {
        const nextBuckets =
          params.delta > 0
            ? [
                ...c.buckets,
                {
                  id: bktId,
                  userId: params.userId,
                  sourceOrderId: null,
                  entitlementType: params.entitlementType,
                  grantedQty: params.delta,
                  reservedQty: 0,
                  usedQty: 0,
                  revokedQty: 0,
                  availableQty: params.delta,
                  effectiveAt: ts,
                  expiresAt: null,
                  isRollover: false,
                  idempotencyKey: null,
                  createdAt: ts,
                },
              ]
            : c.buckets
        return {
          ...c,
          buckets: nextBuckets,
          ledger: [
            {
              id: makeId("ldg"),
              userId: params.userId,
              bucketId: params.delta > 0 ? bktId : null,
              sourceOrderId: null,
              projectId: null,
              entitlementType: params.entitlementType,
              eventType: "admin_adjust",
              delta: params.delta,
              note: params.note,
              actorUserId: activeUserId,
              createdAt: ts,
            },
            ...c.ledger,
          ],
        }
      })
      return true
    },
    [activeUserId, getLiveClient, refresh, updateLocal]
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
      saveProjectDraft,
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
      requestNewAvatarVersion,
      studioUpdateProjectStatus,
      studioRequestMissingInfo,
      studioUpsertCandidateSet,
      studioPublishCandidates,
      studioSubmitScriptForApproval,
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
      saveProjectDraft,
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
      requestNewAvatarVersion,
      studioUpdateProjectStatus,
      studioRequestMissingInfo,
      studioUpsertCandidateSet,
      studioPublishCandidates,
      studioSubmitScriptForApproval,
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
