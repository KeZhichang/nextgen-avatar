import { LEGAL_VERSION } from "./legal-registry"

export type LegalAcceptanceFlow =
  | "signup"
  | "checkout"
  | "depicted_authorization"
  | "regulated_professions"
  | "project_submission"
  | "video_download"
  | "subscription_cancel"

export type LegalCheckboxRecord = {
  id: string
  text: string
  checked: boolean
}

export type LegalAcceptanceLogEntry = {
  id: string
  flow: LegalAcceptanceFlow
  accountId: string
  accountEmail: string
  orderOrProjectRef?: string
  timestamp: string
  documentNames: string[]
  documentVersion: string
  checkboxesChecked: LegalCheckboxRecord[]
  typedSignature?: string
  metadata?: Record<string, string | number | boolean>
  userAgent: string
  locale: string
}

export type AuthorizationLinkStatus =
  | "sent"
  | "signed"
  | "video_recorded"
  | "under_review"
  | "active"

export type DepictedAuthorizationLink = {
  token: string
  orderOrProjectRef: string
  clientName: string
  clientEmail: string
  depictedName: string
  depictedEmail: string
  status: AuthorizationLinkStatus
  createdAt: string
  signedAt?: string
  videoRecordedAt?: string
  typedSignature?: string
  consentVideoName?: string
  consentVideoFileId?: string
  showcaseOptIn?: boolean
  documentVersion: string
}

export type SubscriptionCancellationRecord = {
  accountKey: string
  cancelledAt: string
  planId: string
  planName: string
  effectiveEndNote: string
}

const ACCEPTANCE_STORAGE_KEY = "nextgen_legal_acceptances_v1"
const AUTH_LINKS_STORAGE_KEY = "nextgen_authorization_links_v1"
const REGULATED_ACK_STORAGE_KEY = "nextgen_regulated_professions_ack_v1"
const CANCELLED_SUB_STORAGE_KEY = "nextgen_cancelled_subscriptions_v1"

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore storage quota errors
  }
}

export function getLegalAcceptances(): LegalAcceptanceLogEntry[] {
  const list = safeReadJson<LegalAcceptanceLogEntry[]>(ACCEPTANCE_STORAGE_KEY, [])
  return Array.isArray(list) ? list : []
}

export function recordLegalAcceptance(
  entry: Omit<
    LegalAcceptanceLogEntry,
    "id" | "timestamp" | "documentVersion" | "userAgent"
  > & {
    documentVersion?: string
  }
): LegalAcceptanceLogEntry {
  const fullEntry: LegalAcceptanceLogEntry = {
    ...entry,
    id: `lgl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    documentVersion: entry.documentVersion ?? LEGAL_VERSION,
    userAgent:
      typeof navigator !== "undefined" ? navigator.userAgent : "unknown",
  }
  const existing = getLegalAcceptances()
  safeWriteJson(ACCEPTANCE_STORAGE_KEY, [fullEntry, ...existing].slice(0, 250))
  return fullEntry
}

export function getRegulatedAckMap(): Record<string, string> {
  const map = safeReadJson<Record<string, string>>(REGULATED_ACK_STORAGE_KEY, {})
  return map && typeof map === "object" ? map : {}
}

export function hasAcceptedRegulatedProfessions(accountKey: string): boolean {
  const key = accountKey.trim().toLowerCase() || "guest"
  const map = getRegulatedAckMap()
  return Boolean(map[key])
}

export function markRegulatedProfessionsAccepted(
  accountKey: string,
  meta: {
    accountId: string
    accountEmail: string
    orderOrProjectRef?: string
    locale: string
    checkboxText: string
  }
): void {
  const key = accountKey.trim().toLowerCase() || "guest"
  const map = getRegulatedAckMap()
  if (!map[key]) {
    map[key] = new Date().toISOString()
    safeWriteJson(REGULATED_ACK_STORAGE_KEY, map)
  }
  recordLegalAcceptance({
    flow: "regulated_professions",
    accountId: meta.accountId,
    accountEmail: meta.accountEmail,
    orderOrProjectRef: meta.orderOrProjectRef,
    documentNames: ["Notice to Clients in Regulated and Licensed Professions"],
    checkboxesChecked: [
      {
        id: "regulated_professions_07_6",
        text: meta.checkboxText,
        checked: true,
      },
    ],
    locale: meta.locale,
  })
}

export function getAuthorizationLinks(): DepictedAuthorizationLink[] {
  const list = safeReadJson<DepictedAuthorizationLink[]>(
    AUTH_LINKS_STORAGE_KEY,
    []
  )
  return Array.isArray(list) ? list : []
}

export function getAuthorizationLinkByToken(
  token: string
): DepictedAuthorizationLink | undefined {
  return getAuthorizationLinks().find((item) => item.token === token)
}

export function createAuthorizationLink(params: {
  orderOrProjectRef: string
  clientName: string
  clientEmail: string
  depictedName: string
  depictedEmail: string
}): DepictedAuthorizationLink {
  const token = `auth_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`
  const link: DepictedAuthorizationLink = {
    token,
    orderOrProjectRef: params.orderOrProjectRef,
    clientName: params.clientName.trim(),
    clientEmail: params.clientEmail.trim(),
    depictedName: params.depictedName.trim(),
    depictedEmail: params.depictedEmail.trim(),
    status: "sent",
    createdAt: new Date().toISOString(),
    documentVersion: LEGAL_VERSION,
  }
  const existing = getAuthorizationLinks()
  safeWriteJson(AUTH_LINKS_STORAGE_KEY, [link, ...existing].slice(0, 100))
  return link
}

export function updateAuthorizationLink(
  token: string,
  patch: Partial<DepictedAuthorizationLink>
): DepictedAuthorizationLink | undefined {
  const existing = getAuthorizationLinks()
  let updated: DepictedAuthorizationLink | undefined
  const next = existing.map((item) => {
    if (item.token !== token) return item
    updated = { ...item, ...patch }
    return updated
  })
  if (updated) {
    safeWriteJson(AUTH_LINKS_STORAGE_KEY, next)
  }
  return updated
}

export function getCancelledSubscription(
  accountKey: string
): SubscriptionCancellationRecord | undefined {
  const key = accountKey.trim().toLowerCase() || "guest"
  const map = safeReadJson<Record<string, SubscriptionCancellationRecord>>(
    CANCELLED_SUB_STORAGE_KEY,
    {}
  )
  return map[key]
}

export function recordSubscriptionCancellation(params: {
  accountKey: string
  accountId: string
  accountEmail: string
  planId: string
  planName: string
  locale: string
}): SubscriptionCancellationRecord {
  const key = params.accountKey.trim().toLowerCase() || "guest"
  const map = safeReadJson<Record<string, SubscriptionCancellationRecord>>(
    CANCELLED_SUB_STORAGE_KEY,
    {}
  )
  const record: SubscriptionCancellationRecord = {
    accountKey: key,
    cancelledAt: new Date().toISOString(),
    planId: params.planId,
    planName: params.planName,
    effectiveEndNote:
      "Plan stays active through the end of the paid Billing Term. All unused credits are forfeited when the paid term ends, with no refund.",
  }
  map[key] = record
  safeWriteJson(CANCELLED_SUB_STORAGE_KEY, map)
  recordLegalAcceptance({
    flow: "subscription_cancel",
    accountId: params.accountId,
    accountEmail: params.accountEmail,
    orderOrProjectRef: params.planId,
    documentNames: [
      "NextGenAvatar Customer Agreement",
      "Billing, Automatic Renewal, Cancellation and Refund Policy",
    ],
    checkboxesChecked: [
      {
        id: "online_subscription_cancellation",
        text: "Online cancellation confirmed via Account Billing",
        checked: true,
      },
    ],
    metadata: { planName: params.planName },
    locale: params.locale,
  })
  return record
}
