import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import type { User } from "@supabase/supabase-js"
import { useTranslation } from "react-i18next"
import { useParams } from "react-router"

import { appRuntimeEnv } from "@/lib/app-env"
import { withPortalBase } from "@/lib/portal-path"
import { getSupabaseClient, supabaseConfigured } from "@/lib/supabase"
import { isLocale } from "./i18n"
import {
  defaultAddonItems,
  defaultPlans,
  type Addon,
  type Plan,
} from "./checkout-catalog"
import {
  defaultTeamMembers,
  defaultTeamRoles,
  getRoleConfig,
  hasPermission,
  type PermissionKey,
  type TeamMember,
  type TeamRoleConfig,
  type TeamRoleId,
} from "./rbac"
import {
  addTeamMemberInDb,
  attachDraftToOrderInDb,
  createOrderInDb,
  fetchAuthenticatedSnapshot,
  fetchCustomQuoteInDb,
  fetchPublicCatalog,
  insertMessageInDb,
  insertNotificationInDb,
  insertVersionInDb,
  markCustomQuotePaidInDb,
  markNotificationReadInDb,
  markNotificationsReadInDb,
  saveCatalogToDb,
  saveCustomQuoteInDb,
  saveProfileInDb,
  subscribeWorkspaceRealtime,
  syncRolePermissionsInDb,
  updateOrderInDb,
  updateTeamMemberInDb,
  type ClientDirectoryEntry,
  type CustomQuoteRecord,
  type NotificationItem,
} from "./supabase-sync"
import { dispatchV6OrderGrant } from "./v6-store"

export type { Addon, Plan } from "./checkout-catalog"
export type {
  PermissionKey,
  TeamMember,
  TeamRoleConfig,
  TeamRoleId,
} from "./rbac"
export type {
  ClientDirectoryEntry,
  CustomQuoteRecord,
  NotificationItem,
} from "./supabase-sync"

export const sampleOrder = "NG-2026-001"
const storageKey = "nextgen-avatar-demo-v6"
const seededTestOrderIds = new Set([
  "NGA-20261125-WAIT",
  "NGA-20261125-PROD",
  "NGA-20261125-REVW",
  "NGA-20261125-DONE",
])
const seededTestQuoteIds = new Set(["QUOTE-9021", "QUOTE-8842"])
function isSeededTestEmail(email: string | undefined): boolean {
  return Boolean(email?.trim().toLowerCase().endsWith("@nextgenavatar.test"))
}
export const currentAppEnv = appRuntimeEnv.appEnv
export const isTestEnvironment = appRuntimeEnv.isTestEnvironment

export const testEnvAccounts = {
  client: {
    name: "Sarah Lin",
    email: "client@nextgenavatar.test",
    password: "NextGen2026!",
  },
  team: [
    {
      name: "Alex Chen",
      email: "admin@nextgenavatar.test",
      password: "NextGen2026!",
      roleId: "admin" as const,
      roleZh: "管理员",
      roleEn: "Admin",
    },
    {
      name: "Chloe Rivera",
      email: "producer@nextgenavatar.test",
      password: "NextGen2026!",
      roleId: "producer" as const,
      roleZh: "制作人员",
      roleEn: "Producer",
    },
  ],
} as const

const hideSampleData = !appRuntimeEnv.enableMockData

export const marketingSiteUrl = appRuntimeEnv.marketingSiteUrl

export const demoExperienceEnabled =
  currentAppEnv !== "production" && (!supabaseConfigured || !hideSampleData)
export const demoClientEmail = "sarah.lin@gmail.com"
export const demoClientPassword = "nextgen-demo"
export const demoTeamPassword = "studio-demo"
const demoAuthStorageKey = "nextgen-avatar-demo-auth-v1"

type PersistedDemoAuth = {
  client?: { email: string; fullName?: string } | null
  teamMemberId?: string | null
}

function readPersistedDemoAuth(): PersistedDemoAuth {
  if (!demoExperienceEnabled || typeof window === "undefined") return {}
  try {
    const raw = window.localStorage.getItem(demoAuthStorageKey)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Partial<PersistedDemoAuth>
    return {
      client:
        parsed.client && typeof parsed.client.email === "string"
          ? {
              email: parsed.client.email,
              fullName:
                typeof parsed.client.fullName === "string"
                  ? parsed.client.fullName
                  : undefined,
            }
          : null,
      teamMemberId:
        typeof parsed.teamMemberId === "string" ? parsed.teamMemberId : null,
    }
  } catch {
    return {}
  }
}

function writePersistedDemoAuth(patch: Partial<PersistedDemoAuth>) {
  if (!demoExperienceEnabled || typeof window === "undefined") return
  try {
    const current = readPersistedDemoAuth()
    const next: PersistedDemoAuth = {
      client: patch.client !== undefined ? patch.client : current.client,
      teamMemberId:
        patch.teamMemberId !== undefined
          ? patch.teamMemberId
          : current.teamMemberId,
    }
    if (!next.client && !next.teamMemberId) {
      window.localStorage.removeItem(demoAuthStorageKey)
    } else {
      window.localStorage.setItem(demoAuthStorageKey, JSON.stringify(next))
    }
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
}

function clearPersistedDemoAuth() {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(demoAuthStorageKey)
  } catch {
    // Ignore storage errors.
  }
}

function buildDemoClientAuthUser(email?: string, fullName?: string): AuthUser {
  return {
    id: "demo-client",
    email: email?.trim() || demoClientEmail,
    fullName: fullName?.trim() || initialDemo.account.name,
    isDemo: true,
  }
}

export type AuthUser = {
  id: string
  email: string
  fullName?: string
  avatarUrl?: string
  isDemo?: boolean
}

function readStringField(
  record: Record<string, unknown> | undefined,
  keys: string[]
): string | undefined {
  if (!record) return undefined
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "string" && value.trim()) {
      return value.trim()
    }
  }
  return undefined
}

function mapSupabaseUser(user: User, fallbackEmail = ""): AuthUser {
  const meta = user.user_metadata as Record<string, unknown> | undefined
  const googleIdentity = user.identities?.find(
    (item) => item.provider === "google"
  )?.identity_data as Record<string, unknown> | undefined
  const firstIdentity = user.identities?.[0]?.identity_data as
    | Record<string, unknown>
    | undefined

  const fullName =
    readStringField(meta, ["full_name", "name", "user_name"]) ??
    readStringField(googleIdentity, ["full_name", "name"]) ??
    readStringField(firstIdentity, ["full_name", "name"])

  const avatarUrl =
    readStringField(meta, ["avatar_url", "picture"]) ??
    readStringField(googleIdentity, ["avatar_url", "picture"]) ??
    readStringField(firstIdentity, ["avatar_url", "picture"])

  return {
    id: user.id,
    email: user.email ?? fallbackEmail,
    fullName,
    avatarUrl,
  }
}

export type Status =
  | "waiting_assets"
  | "producing"
  | "waiting_confirm"
  | "revision"
  | "approved"
  | "completed"
export type Role = "admin" | "producer"
export type ChatAttachment = {
  fileId: string
  name: string
  type?: string
  size?: number
}

export type EntryVersionRef = {
  id: string
  type: "preview" | "final"
  note?: string
  itemIndex?: number
}

export type Entry = {
  id: string
  side: "client" | "studio"
  text: string
  attachments?: ChatAttachment[]
  attachment?: string
  fileId?: string
  versionRef?: EntryVersionRef
  senderUserId?: string
  senderName?: string
  senderRoleId?: TeamRoleId
}
export type Version = {
  id: string
  code?: string
  itemIndex?: number
  itemTitle?: string
  type: "preview" | "final"
  note: string
  file?: string
  fileId?: string
}

export function getVersionItemIndex(version: Pick<Version, "itemIndex">): number {
  return typeof version.itemIndex === "number" && version.itemIndex >= 1
    ? Math.floor(version.itemIndex)
    : 1
}

export function getVersionCode(version: Pick<Version, "id" | "code">): string {
  return version.code || version.id.replace(/^#\d+-/, "")
}

export function countDeliveredVideos(order: Order): number {
  const deliveredItems = new Set<number>()
  for (const version of order.versions) {
    if (version.type === "final") {
      deliveredItems.add(getVersionItemIndex(version))
    }
  }
  if (deliveredItems.size > 0) return deliveredItems.size
  return order.status === "completed" ? Math.max(1, order.count) : 0
}

export type DeliverableSlot = {
  index: number
  title: string
  versions: Version[]
  hasFinal: boolean
}

export function getOrderDeliverableSlots(order: Order): DeliverableSlot[] {
  const indices = new Set<number>()
  for (const version of order.versions) {
    indices.add(getVersionItemIndex(version))
  }
  const sorted = [...indices].sort((a, b) => a - b)
  return sorted.map((index) => {
    const versions = getVersionsForItem(order, index)
    const latestTitled = [...versions]
      .reverse()
      .find((v) => v.itemTitle?.trim())
    return {
      index,
      title: latestTitled?.itemTitle?.trim() ?? "",
      versions,
      hasFinal: versions.some((v) => v.type === "final"),
    }
  })
}

export function getVersionsForItem(order: Order, itemIndex: number): Version[] {
  return order.versions.filter(
    (version) => getVersionItemIndex(version) === itemIndex
  )
}

export function buildNextVersionForItem(
  order: Order,
  itemIndex: number,
  type: "preview" | "final",
  options: { note: string; file?: string; fileId?: string; itemTitle?: string }
): Version {
  const itemVersions = getVersionsForItem(order, itemIndex)
  const code =
    type === "final"
      ? itemVersions.some((v) => v.type === "final")
        ? `final-${itemVersions.filter((v) => v.type === "final").length + 1}`
        : "final"
      : `v${itemVersions.filter((v) => v.type === "preview").length + 1}`
  return {
    id: itemIndex > 1 ? `#${itemIndex}-${code}` : code,
    code,
    itemIndex,
    itemTitle: options.itemTitle?.trim() || undefined,
    type,
    note: options.note,
    file: options.file,
    fileId: options.fileId,
  }
}
export type Order = {
  id: string
  zh: string
  en: string
  client: string
  clientId?: string
  status: Status
  plan: string
  count: number
  total: number
  method: string
  paymentSession?: string
  receiptUrl?: string
  owner: string
  entries: Entry[]
  versions: Version[]
  revision?: string
  demo?: boolean
}

function order(
  id: string,
  zh: string,
  en: string,
  client: string,
  status: Status,
  owner: string
): Order {
  return {
    id,
    zh,
    en,
    client,
    status,
    plan: "presenter-5",
    count: 5,
    total: 459,
    method: "card",
    owner,
    entries: [],
    versions: [],
  }
}

type DemoState = {
  plans: Plan[]
  orders: Order[]
  role: Role
  unread: boolean
  notifications: NotificationItem[]
  account: { name: string; email: string; company: string; avatarUrl?: string }
  addons: Addon[]
  teamRoles: TeamRoleConfig[]
  teamMembers: TeamMember[]
  teamSession: string | null
  clients: ClientDirectoryEntry[]
  customQuotes: CustomQuoteRecord[]
}

const defaultDemoQuotes: CustomQuoteRecord[] = [
  {
    id: "QUOTE-9021",
    clientEmail: "michael@eduscale.io",
    projectName: "EduScale Q4 Course Series",
    videoCount: 10,
    amountDollars: 1250,
    status: "open",
    createdAt: new Date(Date.now() - 4 * 3600_000).toISOString(),
  },
  {
    id: "QUOTE-8842",
    clientEmail: "sarah@apexlabs.io",
    projectName: "Apex Labs Launch Pack",
    videoCount: 15,
    amountDollars: 1650,
    status: "paid",
    createdAt: new Date(Date.now() - 3 * 24 * 3600_000).toISOString(),
  },
]

const defaultDemoNotifications: NotificationItem[] = [
  {
    id: "demo-notif-identity",
    orderId: "v6-proj-identity-demo",
    eventType: "draft_ready",
    titleZh: "6 张数字人定妆照已就绪，请 6 选 1 确认",
    titleEn: "Your 6 look photos are ready — select 1",
    bodyZh: "Q4 Market Outlook · 请在 6 张定妆照中选出 1 张确认后开始正式制作",
    bodyEn: "Q4 Market Outlook · Pick 1 look photo to confirm and start production",
    isRead: false,
    createdAt: new Date(Date.now() - 25 * 60_000).toISOString(),
  },
  {
    id: "demo-notif-delivered",
    orderId: "v6-proj-ready-demo",
    eventType: "final_delivered",
    titleZh: "正式无水印成片已交付",
    titleEn: "Your video is ready to download",
    bodyZh: "Client Welcome & Brand Story · 可在订单与审片页随时播放和下载原文件",
    bodyEn: "Client Welcome & Brand Story · Watch online or download the 1080P master anytime",
    isRead: true,
    createdAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
  },
]

const initialDemo: DemoState = {
  plans: defaultPlans,
  orders: [
    {
      ...order(
        "NG-2026-001",
        "AI 标准口播 · 4 条套餐",
        "AI Presenter · 4 Videos",
        "Sarah Lin",
        "completed",
        "Producer Lin"
      ),
      plan: "presenter-4",
      count: 4,
      total: 249,
      versions: [],
    },
    {
      ...order(
        "NG-2026-002",
        "AI 电影口播 · 4 条套餐",
        "AI Cinematic · 4 Videos",
        "Sarah Lin",
        "completed",
        "Producer Lin"
      ),
      plan: "cinematic-4",
      count: 4,
      total: 299,
      versions: [],
    },
    {
      ...order(
        "NG-2026-003",
        "新用户尝鲜体验（1 条）",
        "First-Time Trial (1 Video)",
        "Sarah Lin",
        "completed",
        "Producer Lin"
      ),
      plan: "trial",
      count: 1,
      total: 59,
      versions: [],
    },
  ],
  role: "admin",
  unread: true,
  notifications: defaultDemoNotifications,
  account: {
    name: "Sarah Lin",
    email: "sarah.lin@gmail.com",
    company: "Apex Labs (US)",
  },
  addons: defaultAddonItems,
  teamRoles: defaultTeamRoles,
  teamMembers: defaultTeamMembers,
  teamSession: null,
  clients: [],
  customQuotes: defaultDemoQuotes,
}

const initialLive: DemoState = {
  plans: defaultPlans,
  orders: [],
  role: "producer",
  unread: false,
  notifications: [],
  account: { name: "", email: "", company: "" },
  addons: defaultAddonItems,
  teamRoles: defaultTeamRoles,
  teamMembers: [],
  teamSession: null,
  clients: [],
  customQuotes: [],
}

function normalizePlans(raw: unknown): Plan[] {
  if (!Array.isArray(raw) || raw.length === 0) return initialDemo.plans
  return raw.map((item) => {
    const plan = item as Partial<Plan>
    const fallback = defaultPlans.find((preset) => preset.id === plan.id)
    return {
      id: typeof plan.id === "string" && plan.id ? plan.id : "plan",
      zh: typeof plan.zh === "string" ? plan.zh : (fallback?.zh ?? ""),
      en: typeof plan.en === "string" ? plan.en : (fallback?.en ?? ""),
      tagZh:
        typeof plan.tagZh === "string" ? plan.tagZh : (fallback?.tagZh ?? ""),
      tagEn:
        typeof plan.tagEn === "string" ? plan.tagEn : (fallback?.tagEn ?? ""),
      count:
        typeof plan.count === "number" && plan.count > 0
          ? plan.count
          : (fallback?.count ?? 1),
      price:
        typeof plan.price === "number" && plan.price > 0
          ? plan.price
          : (fallback?.price ?? 99),
      regular:
        typeof plan.regular === "number" &&
          plan.regular > (plan.price ?? fallback?.price ?? 0)
          ? plan.regular
          : undefined,
      renewal:
        typeof plan.renewal === "number" && plan.renewal > 0
          ? plan.renewal
          : fallback?.renewal,
      active: typeof plan.active === "boolean" ? plan.active : true,
    }
  })
}

function normalizeAddons(raw: unknown): Addon[] {
  if (Array.isArray(raw)) {
    return raw.map((item, idx) => {
      const addon = item as Partial<Addon>
      return {
        id:
          typeof addon.id === "string" && addon.id
            ? addon.id
            : `addon-${idx + 1}`,
        zh: typeof addon.zh === "string" ? addon.zh : "",
        en: typeof addon.en === "string" ? addon.en : "",
        price:
          typeof addon.price === "number" && addon.price >= 0 ? addon.price : 0,
        active: typeof addon.active === "boolean" ? addon.active : true,
      }
    })
  }
  if (raw && typeof raw === "object") {
    const legacy = raw as { script?: number; duration?: number }
    return defaultAddonItems.map((item) => ({
      ...item,
      price:
        item.id === "script" && typeof legacy.script === "number"
          ? legacy.script
          : item.id === "duration" && typeof legacy.duration === "number"
            ? legacy.duration
            : item.price,
    }))
  }
  return initialDemo.addons
}

function restoreDemoSessionState(): DemoState | null {
  try {
    const saved = sessionStorage.getItem(storageKey)
    if (!saved) return null
    const parsed = JSON.parse(saved) as Partial<DemoState>
    return {
      ...initialDemo,
      ...parsed,
      plans: normalizePlans(parsed.plans),
      addons: normalizeAddons(parsed.addons),
      teamRoles:
        Array.isArray(parsed.teamRoles) && parsed.teamRoles.length
          ? parsed.teamRoles
          : initialDemo.teamRoles,
      teamMembers:
        Array.isArray(parsed.teamMembers) && parsed.teamMembers.length
          ? parsed.teamMembers
          : initialDemo.teamMembers,
      teamSession:
        typeof parsed.teamSession === "string" || parsed.teamSession === null
          ? parsed.teamSession
          : initialDemo.teamSession,
    }
  } catch {
    return null
  }
}

function restore(): DemoState {
  if (supabaseConfigured) return initialLive
  const saved = restoreDemoSessionState()
  if (saved) return saved
  const persisted = readPersistedDemoAuth()
  if (persisted.teamMemberId) {
    return applyDemoTeamToState(initialDemo, persisted.teamMemberId) ?? initialDemo
  }
  return initialDemo
}

function applyDemoClientToState(current: DemoState, user: AuthUser): DemoState {
  const resolvedName = user.fullName || initialDemo.account.name
  return {
    ...current,
    account: {
      name: resolvedName,
      email: user.email,
      company: current.account.company || initialDemo.account.company,
    },
    orders:
      current.orders.length > 0
        ? current.orders
        : buildDemoOrdersForAccount(resolvedName, Boolean(current.teamSession)),
    notifications:
      current.notifications.length > 0
        ? current.notifications
        : defaultDemoNotifications,
    unread:
      current.notifications.length > 0
        ? current.notifications.some((item) => !item.isRead)
        : true,
  }
}

function applyDemoTeamToState(
  current: DemoState,
  memberId: string
): DemoState | null {
  const members =
    current.teamMembers.length > 0 ? current.teamMembers : defaultTeamMembers
  const target = members.find((item) => item.id === memberId && item.active)
  if (!target) return null
  const accountName = current.account.name || initialDemo.account.name
  return {
    ...current,
    teamMembers: members,
    teamRoles:
      current.teamRoles.length > 0 ? current.teamRoles : defaultTeamRoles,
    teamSession: target.id,
    role: target.roleId === "admin" ? "admin" : "producer",
    orders:
      current.orders.length > 0
        ? current.orders
        : buildDemoOrdersForAccount(accountName, true),
    customQuotes:
      current.customQuotes.length > 0 ? current.customQuotes : defaultDemoQuotes,
    unread:
      current.notifications.length > 0
        ? current.notifications.some((item) => !item.isRead)
        : true,
  }
}

function buildDemoOrdersForAccount(
  accountName: string,
  includeTeamSamples: boolean
): Order[] {
  const displayClient = accountName.trim() || "Client"
  const source = includeTeamSamples
    ? initialDemo.orders
    : initialDemo.orders.filter((item) => item.client === "Sarah Lin")

  return source.map((item) => ({
    ...item,
    client: item.client === "Sarah Lin" ? displayClient : item.client,
    entries: item.entries.map((entry) => ({ ...entry })),
    versions: item.versions.map((ver) => ({ ...ver })),
    demo: true,
  }))
}

function mergeWithSampleOrders(
  realOrders: Order[],
  existingOrders: Order[],
  accountName: string,
  includeTeamSamples: boolean
): Order[] {
  if (hideSampleData) return realOrders
  const realIds = new Set(realOrders.map((item) => item.id))
  const existingDemosById = new Map(
    existingOrders.filter((item) => item.demo).map((item) => [item.id, item])
  )
  const displayClient = accountName.trim() || "Client"
  const defaults = buildDemoOrdersForAccount(displayClient, includeTeamSamples)
  const demoOrders = defaults
    .filter((item) => !realIds.has(item.id))
    .map((item) => {
      const existing = existingDemosById.get(item.id)
      if (!existing) return item
      const isOwnSample = initialDemo.orders.some(
        (preset) => preset.id === item.id && preset.client === "Sarah Lin"
      )
      return {
        ...existing,
        client: isOwnSample ? displayClient : existing.client,
        demo: true,
      }
    })
  return [...realOrders, ...demoOrders]
}

export type AuthResult = { ok: true } | { ok: false; reason: string }

export type AuthTransitionState = {
  active: boolean
  portal: "client" | "team"
  step: 0 | 1 | 2
  captionZh?: string
  captionEn?: string
}

export type DraftAttachmentFile = {
  kind: "front" | "side" | "half" | "voice"
  objectKey: string
  fileId: string
  name: string
  contentType: string
  size: number
  previewUrl?: string
}

export type OrderDraftPayload = {
  draftId: string
  locale?: "en" | "zh"
  planId?: string
  topicId?: string
  topicTitle?: string
  script: string
  files: DraftAttachmentFile[]
}

function formatDraftSubmissionBody(draft: OrderDraftPayload): string {
  const zh = draft.locale === "zh"
  const lines: string[] = [
    zh
      ? "已从官网项目准备页同步初始制作素材："
      : "Initial production materials synced from the website project builder:",
  ]
  if (draft.topicTitle) {
    lines.push(
      zh ? `参考选题：${draft.topicTitle}` : `Selected topic: ${draft.topicTitle}`
    )
  }
  const photoCount = draft.files.filter((f) => f.kind !== "voice").length
  const hasVoice = draft.files.some((f) => f.kind === "voice")
  const parts: string[] = []
  if (photoCount > 0) {
    parts.push(zh ? `${photoCount} 张参考照片` : `${photoCount} reference photo(s)`)
  }
  if (hasVoice) {
    parts.push(zh ? "1 段声音样本" : "1 voice sample")
  }
  if (parts.length > 0) {
    lines.push(
      zh ? `附带文件：${parts.join("、")}` : `Attached files: ${parts.join(", ")}`
    )
  }
  if (draft.script.trim()) {
    lines.push("")
    lines.push(zh ? "【口播脚本】" : "[Spoken Script]")
    lines.push(draft.script.trim())
  }
  return lines.join("\n")
}

type DemoContextValue = {
  isLiveSupabase: boolean
  authLoading: boolean
  authTransition: AuthTransitionState
  setPortalTransition: (next: {
    portal?: "client" | "team"
    step: 0 | 1 | 2
    captionZh?: string
    captionEn?: string
  }) => void
  finishPortalTransition: (
    portal?: "client" | "team",
    caption?: { zh?: string; en?: string }
  ) => void
  clearPortalTransition: () => void
  authUser: AuthUser | null
  data: DemoState
  update: (fn: (current: DemoState) => DemoState) => void
  updateOrder: (id: string, fn: (value: Order) => Order) => void
  createOrder: (
    plan: Plan,
    total: number,
    method: string,
    options?: {
      paymentSession?: string
      projectName?: string
      addonIds?: string[]
      customQuoteId?: string
      receiptUrl?: string
      draftId?: string
      draftPayload?: OrderDraftPayload | null
    }
  ) => string
  refreshFromSupabase: () => Promise<void>
  loadCustomQuote: (quoteId: string) => Promise<CustomQuoteRecord | null>
  // Auth
  signInClient: (email: string, password: string) => Promise<AuthResult>
  signUpClient: (
    name: string,
    email: string,
    password: string,
    redirectTo: string,
    locale: string
  ) => Promise<AuthResult>
  signInWithGoogle: (redirectTo: string) => Promise<AuthResult>
  sendPasswordReset: (email: string, redirectTo: string) => Promise<AuthResult>
  signInTeamWithPassword: (
    email: string,
    password: string,
    inviteToken?: string
  ) => Promise<AuthResult>
  signInDemoClient: (email?: string, name?: string) => void
  signInDemoTeam: (memberId: string) => boolean
  signOutAll: () => Promise<void>
  // Persisted domain mutations
  saveCatalog: (plans: Plan[], addons: Addon[]) => Promise<boolean>
  saveAccountProfile: (profile: {
    name: string
    email: string
    company: string
  }) => Promise<boolean>
  renameOrder: (orderId: string, title: string) => Promise<boolean>
  assignOrderOwner: (orderId: string, ownerName: string) => Promise<boolean>
  startOrderProduction: (
    orderId: string,
    messageText: string
  ) => Promise<boolean>
  sendChatMessage: (
    orderId: string,
    side: Entry["side"],
    text: string,
    attachments?: ChatAttachment[]
  ) => Promise<boolean>
  publishOrderVersion: (
    orderId: string,
    version: Version,
    messageText: string
  ) => Promise<boolean>
  submitOrderReview: (
    orderId: string,
    action: "approve" | "revision",
    messageText: string,
    revisionNote?: string
  ) => Promise<boolean>
  completeOrder: (
    orderId: string,
    side: Entry["side"],
    messageText: string
  ) => Promise<boolean>
  reopenOrder: (orderId: string, messageText: string) => Promise<boolean>
  saveCustomQuote: (quote: {
    id: string
    clientEmail: string
    projectName: string
    videoCount: number
    amountDollars: number
  }) => Promise<boolean>
  toggleTeamRolePermission: (
    roleId: TeamRoleId,
    permission: PermissionKey
  ) => Promise<boolean>
  resetTeamRolePermissions: () => Promise<boolean>
  addTeamMember: (member: {
    name: string
    email: string
    roleId: TeamRoleId
  }) => Promise<boolean>
  updateTeamMember: (
    memberId: string,
    patch: { roleId?: TeamRoleId; active?: boolean }
  ) => Promise<boolean>
  markNotificationRead: (notificationId: string) => Promise<void>
  markAllNotificationsRead: () => Promise<void>
  pushNotification: (item: {
    id?: string
    orderId?: string
    eventType: string
    titleZh: string
    titleEn: string
    bodyZh: string
    bodyEn: string
  }) => void
}

const DemoContext = createContext<DemoContextValue | null>(null)

export function DemoProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<DemoState>(restore)
  const [authLoading, setAuthLoading] = useState(supabaseConfigured)
  const [authTransition, setAuthTransition] = useState<AuthTransitionState>({
    active: false,
    portal: "client",
    step: 0,
  })
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => {
    if (supabaseConfigured) return null
    const persisted = readPersistedDemoAuth()
    return persisted.client
      ? buildDemoClientAuthUser(persisted.client.email, persisted.client.fullName)
      : null
  })
  const authUserRef = useRef<AuthUser | null>(authUser)
  const dataRef = useRef(data)
  const manualAuthInProgressRef = useRef(false)
  const inFlightSnapshotRef = useRef<{
    userId: string
    promise: Promise<void>
  } | null>(null)
  const transitionDismissTimerRef = useRef<number | undefined>(undefined)
  const transitionStepTimerRef = useRef<number | undefined>(undefined)

  const clearAuthTransition = useCallback(() => {
    window.clearTimeout(transitionStepTimerRef.current)
    window.clearTimeout(transitionDismissTimerRef.current)
    setAuthTransition((current) =>
      current.active ? { ...current, active: false } : current
    )
  }, [])

  const setPortalTransition = useCallback(
    (next: {
      portal?: "client" | "team"
      step: 0 | 1 | 2
      captionZh?: string
      captionEn?: string
    }) => {
      window.clearTimeout(transitionStepTimerRef.current)
      window.clearTimeout(transitionDismissTimerRef.current)
      setAuthTransition({
        active: true,
        portal: next.portal ?? "client",
        step: next.step,
        captionZh: next.captionZh,
        captionEn: next.captionEn,
      })
    },
    []
  )

  const finishAuthTransition = useCallback(
    (
      portal: "client" | "team" = "client",
      caption?: { zh?: string; en?: string }
    ) => {
      window.clearTimeout(transitionStepTimerRef.current)
      window.clearTimeout(transitionDismissTimerRef.current)
      setAuthTransition({
        active: true,
        portal,
        step: 2,
        captionZh: caption?.zh,
        captionEn: caption?.en,
      })
      transitionDismissTimerRef.current = window.setTimeout(() => {
        setAuthTransition((current) => ({ ...current, active: false }))
      }, 360)
    },
    []
  )

  const playDemoAuthTransition = useCallback(
    (portal: "client" | "team") => {
      window.clearTimeout(transitionStepTimerRef.current)
      window.clearTimeout(transitionDismissTimerRef.current)
      setAuthTransition({
        active: true,
        portal,
        step: 0,
        captionZh:
          portal === "team" ? "正在进入制作团队管理后台" : "正在进入客户工作台",
        captionEn:
          portal === "team" ? "Entering Studio Console" : "Entering Workspace",
      })
      transitionStepTimerRef.current = window.setTimeout(() => {
        setAuthTransition((current) =>
          current.active ? { ...current, step: 1 } : current
        )
        transitionStepTimerRef.current = window.setTimeout(() => {
          finishAuthTransition(portal, {
            zh:
              portal === "team"
                ? "制作工作台已就绪"
                : "工作台已就绪",
            en:
              portal === "team"
                ? "Studio Console ready"
                : "Workspace ready",
          })
        }, 260)
      }, 200)
    },
    [finishAuthTransition]
  )

  function isDemoOrder(orderId: string): boolean {
    return Boolean(
      dataRef.current.orders.find((item) => item.id === orderId)?.demo
    )
  }

  function getLiveDbUser() {
    const sb = getSupabaseClient()
    const user = authUserRef.current
    if (!sb || !user || user.isDemo) return null
    return { sb, user }
  }

  function dispatchOrderEmailNotification(
    sb: NonNullable<ReturnType<typeof getSupabaseClient>>,
    payload: {
      kind:
        | "order_created"
        | "draft_ready"
        | "revision_requested"
        | "final_delivered"
      orderId: string
      projectTitle?: string
      note?: string
      amountDollars?: number
    }
  ) {
    void sb.auth
      .getSession()
      .then(({ data }) => {
        const token = data.session?.access_token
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
          body: JSON.stringify({ ...payload, locale }),
        })
      })
      .catch(() => undefined)
  }

  useEffect(() => {
    dataRef.current = data
  }, [data])

  useEffect(() => {
    if (supabaseConfigured && (!demoExperienceEnabled || (authUser && !authUser.isDemo))) {
      return
    }
    if (supabaseConfigured && !authUser?.isDemo && !data.teamSession) {
      return
    }
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(data))
    } catch {
      // The change is still available in the current page session.
    }
  }, [data, authUser])

  const loadCatalog = useCallback(async () => {
    const sb = getSupabaseClient()
    if (!sb) return
    try {
      const catalog = await fetchPublicCatalog(sb)
      setData((current) => ({
        ...current,
        plans: catalog.plans.length > 0 ? catalog.plans : current.plans,
        addons: catalog.addons.length > 0 ? catalog.addons : current.addons,
      }))
    } catch {
      // Keep fallback catalog until DB is seeded
    }
  }, [])

  const loadSnapshotForUser = useCallback(async (user: AuthUser | null) => {
    const sb = getSupabaseClient()
    if (!sb) return
    if (!user) {
      setData((current) => ({
        ...initialLive,
        plans: current.plans,
        addons: current.addons,
      }))
      return
    }
    if (inFlightSnapshotRef.current?.userId === user.id) {
      await inFlightSnapshotRef.current.promise
      return
    }
    const task = (async () => {
      try {
        const [catalog, snapshot] = await Promise.all([
          dataRef.current.plans.length > 0
            ? Promise.resolve(null)
            : fetchPublicCatalog(sb).catch(() => null),
          fetchAuthenticatedSnapshot(sb, user.id, user.email, {
            fullName: user.fullName,
            avatarUrl: user.avatarUrl,
          }),
        ])
        setData((current) => {
          const filteredRealOrders = hideSampleData
            ? snapshot.orders.filter((item) => !seededTestOrderIds.has(item.id))
            : snapshot.orders
          const filteredClients = hideSampleData
            ? snapshot.clients.filter((item) => !isSeededTestEmail(item.email))
            : snapshot.clients
          const filteredQuotes = hideSampleData
            ? snapshot.customQuotes.filter(
                (item) => !seededTestQuoteIds.has(item.id)
              )
            : snapshot.customQuotes
          const filteredNotifications = hideSampleData
            ? snapshot.notifications.filter(
                (item) => !item.orderId || !seededTestOrderIds.has(item.orderId)
              )
            : snapshot.notifications

          const mergedOrders = mergeWithSampleOrders(
            filteredRealOrders,
            current.orders,
            snapshot.account.name,
            Boolean(snapshot.teamMemberId)
          )
          return {
            ...current,
            plans:
              catalog && catalog.plans.length > 0 ? catalog.plans : current.plans,
            addons:
              catalog && catalog.addons.length > 0
                ? catalog.addons
                : current.addons,
            account: {
              name: snapshot.account.name,
              email: snapshot.account.email,
              company: snapshot.account.company,
              avatarUrl: snapshot.account.avatarUrl,
            },
            orders: mergedOrders,
            teamRoles: snapshot.teamRoles,
            teamMembers: snapshot.teamMembers,
            teamSession: snapshot.teamMemberId,
            role:
              snapshot.teamMembers.find((m) => m.id === snapshot.teamMemberId)
                ?.roleId === "admin"
                ? "admin"
                : "producer",
            clients: filteredClients,
            customQuotes:
              filteredQuotes.length > 0
                ? filteredQuotes
                : !hideSampleData
                  ? current.customQuotes.length > 0
                    ? current.customQuotes
                    : defaultDemoQuotes
                  : [],
            notifications:
              filteredNotifications.length > 0
                ? filteredNotifications
                : !hideSampleData
                  ? current.notifications.length > 0
                    ? current.notifications
                    : defaultDemoNotifications
                  : [],
            unread:
              filteredNotifications.length > 0
                ? filteredNotifications.some((item) => !item.isRead)
                : !hideSampleData &&
                  (current.notifications.length > 0
                    ? current.notifications.some((item) => !item.isRead)
                    : defaultDemoNotifications.some((item) => !item.isRead)),
          }
        })
      } catch {
        // Ignore transient sync errors; user can retry or refresh
      } finally {
        if (inFlightSnapshotRef.current?.userId === user.id) {
          inFlightSnapshotRef.current = null
        }
      }
    })()

    inFlightSnapshotRef.current = { userId: user.id, promise: task }
    await task
  }, [])

  const refreshFromSupabase = useCallback(async () => {
    await loadSnapshotForUser(authUserRef.current)
  }, [loadSnapshotForUser])

  useEffect(() => {
    if (!supabaseConfigured) return
    const sb = getSupabaseClient()
    if (!sb) return

    let active = true

    void fetchPublicCatalog(sb)
      .then((catalog) => {
        if (!active) return
        setData((current) => ({
          ...current,
          plans: catalog.plans.length > 0 ? catalog.plans : current.plans,
          addons: catalog.addons.length > 0 ? catalog.addons : current.addons,
        }))
      })
      .catch(() => undefined)

    void sb.auth
      .getSession()
      .then(async ({ data: sessionData }) => {
        if (!active) return
        const user = sessionData.session?.user
        if (user) {
          clearPersistedDemoAuth()
          const mapped = mapSupabaseUser(user)
          authUserRef.current = mapped
          setAuthUser(mapped)
          const isTeamPath = window.location.pathname.includes("/admin")
          setAuthTransition({
            active: true,
            portal: isTeamPath ? "team" : "client",
            step: 1,
          })
          await loadSnapshotForUser(mapped)
          if (active) {
            finishAuthTransition(isTeamPath ? "team" : "client")
          }
        } else if (demoExperienceEnabled) {
          const persisted = readPersistedDemoAuth()
          // Upgrade an existing client demo session on the test site to the
          // seeded Supabase test account so protected APIs receive a real JWT.
          if (currentAppEnv === "staging" && persisted.client && !window.location.pathname.includes("/admin")) {
            manualAuthInProgressRef.current = true
            let testUser: User | null
            try {
              const result = await sb.auth.signInWithPassword({
                email: testEnvAccounts.client.email,
                password: testEnvAccounts.client.password,
              })
              testUser = result.data.user
            } finally {
              manualAuthInProgressRef.current = false
            }
            if (!active) return
            if (testUser) {
              clearPersistedDemoAuth()
              const mapped = mapSupabaseUser(testUser)
              authUserRef.current = mapped
              setAuthUser(mapped)
              await loadSnapshotForUser(mapped)
              if (active) setAuthLoading(false)
              return
            }
          }
          const savedDemo =
            persisted.client || persisted.teamMemberId
              ? restoreDemoSessionState()
              : null
          if (persisted.client) {
            const demoUser = buildDemoClientAuthUser(
              persisted.client.email,
              persisted.client.fullName
            )
            authUserRef.current = demoUser
            setAuthUser(demoUser)
            setData((current) =>
              applyDemoClientToState(savedDemo ?? current, demoUser)
            )
          }
          if (persisted.teamMemberId) {
            const teamId = persisted.teamMemberId
            setData((current) => {
              const base = savedDemo ?? current
              return applyDemoTeamToState(base, teamId) ?? base
            })
          }
        }
        if (active) setAuthLoading(false)
      })
      .catch(() => {
        if (active) setAuthLoading(false)
      })

    const { data: listener } = sb.auth.onAuthStateChange((event, session) => {
      if (manualAuthInProgressRef.current) return
      if (event === "INITIAL_SESSION") return
      const user = session?.user
      const mapped = user ? mapSupabaseUser(user) : null
      if (!mapped) {
        if (authUserRef.current?.isDemo) return
        authUserRef.current = null
        setAuthUser(null)
        clearAuthTransition()
        void loadSnapshotForUser(null)
        return
      }
      clearPersistedDemoAuth()
      const prevId = authUserRef.current?.id
      authUserRef.current = mapped
      setAuthUser(mapped)
      if (event === "SIGNED_IN" && prevId !== mapped.id) {
        const isTeamPath = window.location.pathname.includes("/admin")
        setAuthTransition({
          active: true,
          portal: isTeamPath ? "team" : "client",
          step: 1,
        })
        void loadSnapshotForUser(mapped).then(() => {
          finishAuthTransition(isTeamPath ? "team" : "client")
        })
        return
      }
      if (event !== "TOKEN_REFRESHED") {
        void loadSnapshotForUser(mapped)
      }
    })

    return () => {
      active = false
      window.clearTimeout(transitionDismissTimerRef.current)
      listener.subscription.unsubscribe()
    }
  }, [loadSnapshotForUser, clearAuthTransition, finishAuthTransition])

  useEffect(() => {
    if (!supabaseConfigured || !authUser || authUser.isDemo) return
    const sb = getSupabaseClient()
    if (!sb) return
    let timer: number | undefined
    const unsubscribe = subscribeWorkspaceRealtime(sb, () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        void loadSnapshotForUser(authUserRef.current)
      }, 220)
    })
    return () => {
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [authUser, loadSnapshotForUser])

  function updateOrder(id: string, fn: (value: Order) => Order) {
    setData((current) => ({
      ...current,
      orders: current.orders.map((value) =>
        value.id === id ? fn(value) : value
      ),
    }))
  }

  function createOrder(
    plan: Plan,
    total: number,
    method: string,
    options?: {
      paymentSession?: string
      projectName?: string
      addonIds?: string[]
      customQuoteId?: string
      receiptUrl?: string
      draftId?: string
      draftPayload?: OrderDraftPayload | null
    }
  ) {
    const paymentSession = options?.paymentSession
    const cleanProject = options?.projectName?.trim()
    const existing =
      paymentSession &&
      dataRef.current.orders.find(
        (value) => value.paymentSession === paymentSession
      )
    if (existing) return existing.id

    const now = new Date()
    const date = now.toISOString().slice(0, 10).replaceAll("-", "")
    const shortDate = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
    const suffix = paymentSession?.slice(-12) ?? crypto.randomUUID().slice(0, 4)
    const id = `NGA-${date}-${suffix.toUpperCase()}`
    const titleZh = cleanProject || `${plan.zh} · ${shortDate}`
    const titleEn = cleanProject || `${plan.en} · ${shortDate}`

    const live = getLiveDbUser()
    const draftPayload = options?.draftPayload ?? null
    const draftAttachments: ChatAttachment[] = draftPayload
      ? draftPayload.files.map((file) => ({
          name: file.name,
          type: file.contentType || "application/octet-stream",
          size: file.size || 0,
          fileId: file.fileId,
        }))
      : []
    const draftBody = draftPayload ? formatDraftSubmissionBody(draftPayload) : ""

    const baseOrder = order(
      id,
      titleZh,
      titleEn,
      dataRef.current.account.name || authUserRef.current?.email || "Client",
      "waiting_assets",
      ""
    )
    const createdOrder: Order = {
      ...baseOrder,
      entries:
        draftPayload && (draftBody || draftAttachments.length > 0)
          ? [
              ...baseOrder.entries,
              {
                id: `draft-msg-${crypto.randomUUID().slice(0, 8)}`,
                side: "client",
                text: draftBody,
                ...(draftAttachments.length ? { attachments: draftAttachments } : {}),
              },
            ]
          : baseOrder.entries,
      clientId: live?.user.id,
      plan: plan.id,
      count: plan.count,
      total,
      method,
      paymentSession,
      receiptUrl: options?.receiptUrl,
      ...(!live && supabaseConfigured ? { demo: true } : {}),
    }

    const orderNotif: NotificationItem = {
      id: "notif-" + crypto.randomUUID().slice(0, 8),
      orderId: id,
      eventType: "order_created",
      titleZh: "新订单已创建，请上传制作素材",
      titleEn: "Order created — upload materials to begin",
      bodyZh: `${titleZh} (#${id})`,
      bodyEn: `${titleEn} (#${id})`,
      isRead: false,
      createdAt: now.toISOString(),
    }

    setData((current) =>
      paymentSession &&
        current.orders.some((value) => value.paymentSession === paymentSession)
        ? current
        : {
          ...current,
          unread: true,
          notifications: [orderNotif, ...current.notifications].slice(0, 20),
          orders: [createdOrder, ...current.orders],
        }
    )

    if (live) {
      void createOrderInDb(
        live.sb,
        live.user.id,
        createdOrder,
        options?.addonIds ?? [],
        {
          customQuoteId: options?.customQuoteId,
          receiptUrl: options?.receiptUrl,
        }
      )
        .then(async ({ orderId: persistedOrderId, existed }) => {
          const targetDraftId = options?.draftId || draftPayload?.draftId
          if (targetDraftId) {
            let resolvedDraft = draftPayload
            if (!resolvedDraft) {
              try {
                const draftRes = await fetch(
                  `/api/storage/draft?id=${encodeURIComponent(targetDraftId)}`
                )
                if (draftRes.ok) {
                  const json = (await draftRes.json()) as {
                    draft?: OrderDraftPayload
                  }
                  resolvedDraft = json.draft ?? null
                }
              } catch {
                resolvedDraft = null
              }
            }
            if (
              resolvedDraft &&
              (resolvedDraft.files.length > 0 || resolvedDraft.script.trim())
            ) {
              const attachmentsToPersist: ChatAttachment[] =
                resolvedDraft.files.map((file) => ({
                  name: file.name,
                  type: file.contentType || "application/octet-stream",
                  size: file.size || 0,
                  fileId: file.fileId,
                }))
              await attachDraftToOrderInDb(
                live.sb,
                persistedOrderId,
                live.user.id,
                resolvedDraft.draftId,
                formatDraftSubmissionBody(resolvedDraft),
                attachmentsToPersist,
                {
                  name:
                    dataRef.current.account.name ||
                    authUserRef.current?.fullName ||
                    authUserRef.current?.email ||
                    "Client",
                }
              ).catch(() => undefined)
            }
          }
          if (!existed) {
            if (options?.customQuoteId) {
              await markCustomQuotePaidInDb(
                live.sb,
                options.customQuoteId
              ).catch(() => undefined)
            }
            await insertNotificationInDb(live.sb, {
              recipientUserId: live.user.id,
              orderId: persistedOrderId,
              eventType: "order_created",
              titleZh: orderNotif.titleZh,
              titleEn: orderNotif.titleEn,
              bodyZh: orderNotif.bodyZh,
              bodyEn: orderNotif.bodyEn,
            }).catch(() => undefined)
            dispatchOrderEmailNotification(live.sb, {
              kind: "order_created",
              orderId: persistedOrderId,
              projectTitle: titleEn,
              amountDollars: total,
            })
          }
          await loadSnapshotForUser(live.user)
          dispatchV6OrderGrant({
            orderId: persistedOrderId,
            userId: live.user.id,
            planId: plan.id,
            addonIds: options?.addonIds ?? [],
            videoCount: plan.count ?? 1,
          })
        })
        .catch(() => undefined)
    } else {
      dispatchV6OrderGrant({
        orderId: id,
        planId: plan.id,
        addonIds: options?.addonIds ?? [],
        videoCount: plan.count ?? 1,
      })
    }

    return id
  }

  async function loadCustomQuote(
    quoteId: string
  ): Promise<CustomQuoteRecord | null> {
    const sb = getSupabaseClient()
    if (!sb || !quoteId.trim()) return null
    try {
      return await fetchCustomQuoteInDb(sb, quoteId.trim())
    } catch {
      return null
    }
  }

  async function signInClient(
    email: string,
    password: string
  ): Promise<AuthResult> {
    const sb = getSupabaseClient()
    if (!sb) return { ok: true }
    manualAuthInProgressRef.current = true
    setAuthTransition({ active: true, portal: "client", step: 0 })
    try {
      const { data: res, error } = await sb.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (error || !res.user) {
        clearAuthTransition()
        const reason = error?.code === "email_not_confirmed" ? "email_not_confirmed" : "invalid_credentials"
        return { ok: false, reason }
      }
      clearPersistedDemoAuth()
      setAuthTransition({ active: true, portal: "client", step: 1 })
      const mapped = mapSupabaseUser(res.user, email.trim())
      await loadSnapshotForUser(mapped)
      authUserRef.current = mapped
      setAuthUser(mapped)
      finishAuthTransition("client")
      return { ok: true }
    } finally {
      manualAuthInProgressRef.current = false
    }
  }

  async function signUpClient(
    name: string,
    email: string,
    password: string,
    redirectTo: string,
    locale: string
  ): Promise<AuthResult> {
    const sb = getSupabaseClient()
    if (!sb) return { ok: false, reason: "not_configured" }
    manualAuthInProgressRef.current = true
    try {
      const { data: res, error } = await sb.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: redirectTo,
          data: { full_name: name.trim(), locale },
        },
      })
      if (error || !res.user) {
        return { ok: false, reason: error?.code ?? "signup_failed" }
      }
      if (res.session) {
        await sb.auth.signOut({ scope: "local" })
        return { ok: false, reason: "email_confirmation_disabled" }
      }
      return { ok: true }
    } finally {
      manualAuthInProgressRef.current = false
    }
  }

  async function signInWithGoogle(redirectTo: string): Promise<AuthResult> {
    const sb = getSupabaseClient()
    if (!sb) return { ok: false, reason: "not_configured" }
    setAuthTransition({ active: true, portal: "client", step: 0 })
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    })
    if (error) {
      clearAuthTransition()
      return { ok: false, reason: "oauth_unavailable" }
    }
    return { ok: true }
  }

  async function sendPasswordReset(
    email: string,
    redirectTo: string
  ): Promise<AuthResult> {
    const sb = getSupabaseClient()
    if (!sb) return { ok: false, reason: "not_configured" }
    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    })
    if (error) return { ok: false, reason: "reset_failed" }
    return { ok: true }
  }

  async function signInTeamWithPassword(
    email: string,
    password: string,
    inviteToken?: string
  ): Promise<AuthResult> {
    const sb = getSupabaseClient()
    if (!sb) return { ok: false, reason: "not_configured" }
    manualAuthInProgressRef.current = true
    setAuthTransition({ active: true, portal: "team", step: 0 })
    try {
      const { data: res, error } = await sb.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (error || !res.user) {
        clearAuthTransition()
        return { ok: false, reason: "invalid_credentials" }
      }

      if (inviteToken) {
        const claim = await sb.rpc("accept_team_invite", { p_token: inviteToken })
        if (claim.error || !claim.data) {
          await sb.auth.signOut({ scope: "local" })
          clearAuthTransition()
          return { ok: false, reason: "invalid_invite" }
        }
      }
      const { data: memberRows } = await sb
        .from("team_members")
        .select("id, active")
        .eq("user_id", res.user.id)

      const member = memberRows?.[0]
      if (!member) {
        await sb.auth.signOut({ scope: "local" })
        clearAuthTransition()
        return { ok: false, reason: "not_team_member" }
      }
      if (!member.active) {
        await sb.auth.signOut({ scope: "local" })
        clearAuthTransition()
        return { ok: false, reason: "account_disabled" }
      }

      clearPersistedDemoAuth()
      setAuthTransition({ active: true, portal: "team", step: 1 })
      const mapped = mapSupabaseUser(res.user, email.trim())
      await loadSnapshotForUser(mapped)
      authUserRef.current = mapped
      setAuthUser(mapped)
      finishAuthTransition("team")
      return { ok: true }
    } finally {
      manualAuthInProgressRef.current = false
    }
  }

  function signInDemoClient(email?: string, name?: string) {
    playDemoAuthTransition("client")
    const demoUser = buildDemoClientAuthUser(email, name)
    writePersistedDemoAuth({
      client: { email: demoUser.email, fullName: demoUser.fullName },
    })
    authUserRef.current = demoUser
    setAuthUser(demoUser)
    setData((current) => ({
      ...current,
      account: {
        name: demoUser.fullName || initialDemo.account.name,
        email: demoUser.email,
        company: initialDemo.account.company,
      },
      orders: buildDemoOrdersForAccount(
        demoUser.fullName || initialDemo.account.name,
        false
      ),
      notifications: defaultDemoNotifications,
      unread: true,
    }))
  }

  function signInDemoTeam(memberId: string) {
    const pool =
      dataRef.current.teamMembers.length > 0
        ? dataRef.current.teamMembers
        : defaultTeamMembers
    const target = pool.find((item) => item.id === memberId && item.active)
    if (!target) return false
    playDemoAuthTransition("team")
    writePersistedDemoAuth({ teamMemberId: target.id })
    setData((current) => applyDemoTeamToState(current, target.id) ?? current)
    return true
  }

  async function signOutAll() {
    const sb = getSupabaseClient()
    const isRealUser = Boolean(authUserRef.current && !authUserRef.current.isDemo)
    manualAuthInProgressRef.current = true
    clearPersistedDemoAuth()
    try {
      sessionStorage.removeItem(storageKey)
    } catch {
      // Ignore storage errors.
    }
    clearAuthTransition()
    authUserRef.current = null
    setAuthUser(null)
    setData((current) =>
      supabaseConfigured
        ? { ...initialLive, plans: current.plans, addons: current.addons }
        : { ...current, teamSession: null }
    )
    try {
      if (sb && isRealUser) {
        await sb.auth.signOut({ scope: "local" })
      }
    } catch {
      // Local auth state is already cleared; ignore network/expired-token signOut errors.
    } finally {
      manualAuthInProgressRef.current = false
    }
  }

  async function saveCatalog(plans: Plan[], addons: Addon[]) {
    setData((current) => ({ ...current, plans, addons }))
    const live = getLiveDbUser()
    if (!live) return true
    try {
      await saveCatalogToDb(live.sb, plans, addons)
      return true
    } catch {
      await loadCatalog()
      return false
    }
  }

  async function saveAccountProfile(profile: {
    name: string
    email: string
    company: string
  }) {
    setData((current) => ({
      ...current,
      account: {
        ...profile,
        avatarUrl: current.account.avatarUrl,
      },
      orders: current.orders.map((value) =>
        value.client === current.account.name
          ? { ...value, client: profile.name }
          : value
      ),
    }))
    const live = getLiveDbUser()
    if (!live) return true
    try {
      await saveProfileInDb(live.sb, live.user.id, {
        name: profile.name,
        company: profile.company,
      })
      return true
    } catch {
      return false
    }
  }

  async function renameOrder(orderId: string, title: string) {
    const demoOnly = isDemoOrder(orderId)
    updateOrder(orderId, (value) => ({ ...value, zh: title, en: title }))
    const live = getLiveDbUser()
    if (!live || demoOnly) return true
    try {
      await updateOrderInDb(live.sb, orderId, {
        title_zh: title,
        title_en: title,
      })
      return true
    } catch {
      await refreshFromSupabase()
      return false
    }
  }

  async function assignOrderOwner(orderId: string, ownerName: string) {
    const demoOnly = isDemoOrder(orderId)
    const nextOwner = ownerName === "unassigned" ? "" : ownerName
    updateOrder(orderId, (value) => ({ ...value, owner: nextOwner }))
    const live = getLiveDbUser()
    if (!live || demoOnly) return true
    const matchedMember = dataRef.current.teamMembers.find(
      (m) => m.name === nextOwner
    )
    try {
      await updateOrderInDb(live.sb, orderId, {
        assigned_member_id: matchedMember?.id ?? null,
      })
      if (matchedMember?.userId && matchedMember.userId !== live.user.id) {
        const targetOrder = dataRef.current.orders.find((o) => o.id === orderId)
        await insertNotificationInDb(live.sb, {
          recipientUserId: matchedMember.userId,
          orderId,
          eventType: "order_assigned",
          titleZh: "你收到一个新的制作任务指派",
          titleEn: "New production order assigned to you",
          bodyZh: `${targetOrder?.zh ?? orderId} (#${orderId})`,
          bodyEn: `${targetOrder?.en ?? orderId} (#${orderId})`,
        }).catch(() => undefined)
      }
      return true
    } catch {
      await refreshFromSupabase()
      return false
    }
  }

  function getCurrentStudioSender() {
    const activeMember = dataRef.current.teamSession
      ? dataRef.current.teamMembers.find(
          (m) => m.id === dataRef.current.teamSession
        )
      : undefined
    const name =
      activeMember?.name ||
      dataRef.current.account.name ||
      authUserRef.current?.fullName ||
      ""
    const roleId = activeMember?.roleId
    return {
      userId: authUserRef.current?.id,
      meta: name ? { name, roleId } : undefined,
    }
  }

  async function startOrderProduction(orderId: string, messageText: string) {
    const demoOnly = isDemoOrder(orderId)
    const targetOrder = dataRef.current.orders.find((o) => o.id === orderId)
    const studioSender = getCurrentStudioSender()
    const messageId = crypto.randomUUID()
    updateOrder(orderId, (value) =>
      appendEntry(
        { ...value, status: "producing" },
        "studio",
        messageText,
        undefined,
        undefined,
        studioSender.meta
          ? {
              senderUserId: studioSender.userId,
              senderName: studioSender.meta.name,
              senderRoleId: studioSender.meta.roleId,
            }
          : undefined,
        messageId
      )
    )
    const live = getLiveDbUser()
    if (!live || demoOnly) return true
    try {
      await updateOrderInDb(live.sb, orderId, { status: "producing" })
      await insertMessageInDb(
        live.sb,
        orderId,
        live.user.id,
        "studio",
        messageText,
        undefined,
        undefined,
        studioSender.meta,
        messageId
      )
      if (targetOrder?.clientId && targetOrder.clientId !== live.user.id) {
        await insertNotificationInDb(live.sb, {
          recipientUserId: targetOrder.clientId,
          orderId,
          eventType: "production_started",
          titleZh: "制作团队已确认素材并开始制作",
          titleEn: "Production has started on your order",
          bodyZh: `${targetOrder.zh} (#${orderId})`,
          bodyEn: `${targetOrder.en} (#${orderId})`,
        }).catch(() => undefined)
      }
      return true
    } catch {
      await refreshFromSupabase()
      return false
    }
  }

  async function sendChatMessage(
    orderId: string,
    side: Entry["side"],
    text: string,
    attachments?: ChatAttachment[]
  ) {
    const target = dataRef.current.orders.find((o) => o.id === orderId)
    const demoOnly = Boolean(target?.demo)
    const shouldAdvance = Boolean(
      side === "client" &&
      attachments?.length &&
      target?.status === "waiting_assets"
    )
    const studioSender = side === "studio" ? getCurrentStudioSender() : null
    const messageId = crypto.randomUUID()
    updateOrder(orderId, (current) =>
      appendEntry(
        shouldAdvance ? { ...current, status: "producing" } : current,
        side,
        text,
        attachments,
        undefined,
        studioSender?.meta
          ? {
              senderUserId: studioSender.userId,
              senderName: studioSender.meta.name,
              senderRoleId: studioSender.meta.roleId,
            }
          : undefined,
        messageId
      )
    )
    const live = getLiveDbUser()
    if (!live || demoOnly) return true
    try {
      await insertMessageInDb(
        live.sb,
        orderId,
        live.user.id,
        side,
        text,
        undefined,
        attachments,
        studioSender?.meta,
        messageId
      )
      if (shouldAdvance) {
        await updateOrderInDb(live.sb, orderId, { status: "producing" })
      }
      return true
    } catch {
      await refreshFromSupabase()
      return false
    }
  }

  async function publishOrderVersion(
    orderId: string,
    version: Version,
    messageText: string
  ) {
    const demoOnly = isDemoOrder(orderId)
    const targetOrder = dataRef.current.orders.find((o) => o.id === orderId)
    const itemIndex = getVersionItemIndex(version)
    const nextVersions = targetOrder
      ? [...targetOrder.versions, version]
      : [version]
    const nextDeliveredCount = targetOrder
      ? countDeliveredVideos({ ...targetOrder, versions: nextVersions })
      : version.type === "final"
        ? 1
        : 0
    const nextStatus: Status =
      version.type === "final"
        ? targetOrder?.status === "completed"
          ? "completed"
          : "approved"
        : "waiting_confirm"
    const versionRef: EntryVersionRef = {
      id: version.id,
      type: version.type,
      note: version.note || undefined,
      itemIndex,
    }
    const studioSender = getCurrentStudioSender()
    const messageId = crypto.randomUUID()
    updateOrder(orderId, (value) =>
      appendEntry(
        {
          ...value,
          status: nextStatus,
          versions: [...value.versions, version],
          revision: undefined,
        },
        "studio",
        messageText,
        undefined,
        versionRef,
        studioSender.meta
          ? {
              senderUserId: studioSender.userId,
              senderName: studioSender.meta.name,
              senderRoleId: studioSender.meta.roleId,
            }
          : undefined,
        messageId
      )
    )
    setData((state) => ({ ...state, unread: true }))

    const live = getLiveDbUser()
    if (!live || demoOnly) return true
    try {
      await insertVersionInDb(live.sb, orderId, live.user.id, version)
      await updateOrderInDb(live.sb, orderId, {
        status: nextStatus,
        latest_revision_note: null,
        ...(version.type === "final"
          ? { video_credits_used: nextDeliveredCount }
          : {}),
      })
      await insertMessageInDb(
        live.sb,
        orderId,
        live.user.id,
        "studio",
        messageText,
        versionRef,
        undefined,
        studioSender.meta,
        messageId
      )
      if (targetOrder?.clientId && targetOrder.clientId !== live.user.id) {
        const videoPrefixZh = itemIndex > 1 ? `第 ${itemIndex} 条` : ""
        const videoPrefixEn = itemIndex > 1 ? `Video #${itemIndex} ` : ""
        await insertNotificationInDb(live.sb, {
          recipientUserId: targetOrder.clientId,
          orderId,
          eventType:
            version.type === "final" ? "final_delivered" : "draft_ready",
          titleZh:
            version.type === "final"
              ? `${videoPrefixZh}正式无水印成片已交付`
              : `${videoPrefixZh}预览版 ${getVersionCode(version)} 已上传，等待审片`,
          titleEn:
            version.type === "final"
              ? `${videoPrefixEn}final video delivered`
              : `${videoPrefixEn}preview ${getVersionCode(version)} is ready for review`,
          bodyZh: `${targetOrder.zh} (#${orderId})`,
          bodyEn: `${targetOrder.en} (#${orderId})`,
        }).catch(() => undefined)
      }
      dispatchOrderEmailNotification(live.sb, {
        kind: version.type === "final" ? "final_delivered" : "draft_ready",
        orderId,
        projectTitle: targetOrder?.en || targetOrder?.zh || orderId,
        note: version.note?.trim() || messageText.trim() || undefined,
      })
      return true
    } catch {
      await refreshFromSupabase()
      return false
    }
  }

  async function submitOrderReview(
    orderId: string,
    action: "approve" | "revision",
    messageText: string,
    revisionNote?: string
  ) {
    const demoOnly = isDemoOrder(orderId)
    const nextStatus: Status = action === "approve" ? "approved" : "revision"
    const messageId = crypto.randomUUID()
    updateOrder(orderId, (value) =>
      appendEntry(
        {
          ...value,
          status: nextStatus,
          revision: action === "revision" ? revisionNote : undefined,
        },
        "client",
        messageText,
        undefined,
        undefined,
        undefined,
        messageId
      )
    )
    if (action === "approve") {
      setData((state) => ({ ...state, unread: true }))
    }

    const live = getLiveDbUser()
    if (!live || demoOnly) return true
    try {
      await updateOrderInDb(live.sb, orderId, {
        status: nextStatus,
        latest_revision_note:
          action === "revision" ? (revisionNote ?? null) : null,
      })
      await insertMessageInDb(
        live.sb,
        orderId,
        live.user.id,
        "client",
        messageText,
        undefined,
        undefined,
        undefined,
        messageId
      )
      if (action === "revision") {
        const targetOrder = dataRef.current.orders.find((o) => o.id === orderId)
        dispatchOrderEmailNotification(live.sb, {
          kind: "revision_requested",
          orderId,
          projectTitle: targetOrder?.en || targetOrder?.zh || orderId,
          note: revisionNote?.trim() || messageText.trim() || undefined,
        })
      }
      return true
    } catch {
      await refreshFromSupabase()
      return false
    }
  }

  async function completeOrder(
    orderId: string,
    side: Entry["side"],
    messageText: string
  ) {
    const demoOnly = isDemoOrder(orderId)
    const targetOrder = dataRef.current.orders.find((o) => o.id === orderId)
    const studioSender = side === "studio" ? getCurrentStudioSender() : null
    const messageId = crypto.randomUUID()
    updateOrder(orderId, (value) =>
      appendEntry(
        {
          ...value,
          status: "completed",
          revision: undefined,
        },
        side,
        messageText,
        undefined,
        undefined,
        studioSender?.meta
          ? {
              senderUserId: studioSender.userId,
              senderName: studioSender.meta.name,
              senderRoleId: studioSender.meta.roleId,
            }
          : undefined,
        messageId
      )
    )
    const live = getLiveDbUser()
    if (!live || demoOnly) return true
    try {
      await updateOrderInDb(live.sb, orderId, {
        status: "completed",
        latest_revision_note: null,
      })
      await insertMessageInDb(
        live.sb,
        orderId,
        live.user.id,
        side,
        messageText,
        undefined,
        undefined,
        studioSender?.meta,
        messageId
      )
      if (
        side === "studio" &&
        targetOrder?.clientId &&
        targetOrder.clientId !== live.user.id
      ) {
        await insertNotificationInDb(live.sb, {
          recipientUserId: targetOrder.clientId,
          orderId,
          eventType: "final_delivered",
          titleZh: "订单已标记为办结",
          titleEn: "Order marked as completed",
          bodyZh: `${targetOrder.zh} (#${orderId})`,
          bodyEn: `${targetOrder.en} (#${orderId})`,
        }).catch(() => undefined)
      }
      return true
    } catch {
      await refreshFromSupabase()
      return false
    }
  }

  async function reopenOrder(orderId: string, messageText: string) {
    const demoOnly = isDemoOrder(orderId)
    const studioSender = getCurrentStudioSender()
    const messageId = crypto.randomUUID()
    updateOrder(orderId, (value) =>
      appendEntry(
        {
          ...value,
          status: "producing",
        },
        "studio",
        messageText,
        undefined,
        undefined,
        studioSender.meta
          ? {
              senderUserId: studioSender.userId,
              senderName: studioSender.meta.name,
              senderRoleId: studioSender.meta.roleId,
            }
          : undefined,
        messageId
      )
    )
    const live = getLiveDbUser()
    if (!live || demoOnly) return true
    try {
      await updateOrderInDb(live.sb, orderId, {
        status: "producing",
      })
      await insertMessageInDb(
        live.sb,
        orderId,
        live.user.id,
        "studio",
        messageText,
        undefined,
        undefined,
        studioSender.meta,
        messageId
      )
      return true
    } catch {
      await refreshFromSupabase()
      return false
    }
  }

  async function saveCustomQuote(quote: {
    id: string
    clientEmail: string
    projectName: string
    videoCount: number
    amountDollars: number
  }) {
    const localRecord: CustomQuoteRecord = {
      id: quote.id,
      clientEmail: quote.clientEmail.includes("@")
        ? quote.clientEmail
        : undefined,
      projectName: quote.projectName || quote.id,
      videoCount: quote.videoCount,
      amountDollars: quote.amountDollars,
      status: "open",
      createdAt: new Date().toISOString(),
    }
    const live = getLiveDbUser()
    if (!live && supabaseConfigured) return false
    if (live) {
      try {
        await saveCustomQuoteInDb(live.sb, live.user.id, quote)
      } catch {
        return false
      }
    }
    setData((current) => ({
      ...current,
      customQuotes: [
        localRecord,
        ...current.customQuotes.filter((item) => item.id !== quote.id),
      ],
    }))
    return true
  }

  async function toggleTeamRolePermission(
    roleId: TeamRoleId,
    permission: PermissionKey
  ) {
    const targetRole = dataRef.current.teamRoles.find((r) => r.id === roleId)
    if (!targetRole || targetRole.locked) return false
    const has = targetRole.permissions.includes(permission)
    const nextPermissions = has
      ? targetRole.permissions.filter((item) => item !== permission)
      : [...targetRole.permissions, permission]

    setData((current) => ({
      ...current,
      teamRoles: current.teamRoles.map((role) =>
        role.id === roleId ? { ...role, permissions: nextPermissions } : role
      ),
    }))

    const live = getLiveDbUser()
    if (!live) return true
    try {
      await syncRolePermissionsInDb(live.sb, roleId, nextPermissions)
      return true
    } catch {
      await refreshFromSupabase()
      return false
    }
  }

  async function resetTeamRolePermissions() {
    setData((current) => ({ ...current, teamRoles: defaultTeamRoles }))
    const live = getLiveDbUser()
    if (!live) return true
    try {
      for (const role of defaultTeamRoles) {
        if (!role.locked) {
          await syncRolePermissionsInDb(live.sb, role.id, role.permissions)
        }
      }
      return true
    } catch {
      await refreshFromSupabase()
      return false
    }
  }

  async function addTeamMember(member: {
    name: string
    email: string
    roleId: TeamRoleId
  }) {
    const live = getLiveDbUser()
    if (!live) {
      setData((current) => ({
        ...current,
        teamMembers: [
          ...current.teamMembers,
          {
            id: "member-" + crypto.randomUUID().slice(0, 8),
            name: member.name,
            email: member.email,
            roleId: member.roleId,
            active: true,
          },
        ],
      }))
      return true
    }
    try {
      const inserted = await addTeamMemberInDb(live.sb, member)
      setData((current) => ({
        ...current,
        teamMembers: [
          ...current.teamMembers,
          {
            id: inserted.id,
            name: inserted.name,
            email: inserted.email,
            roleId: inserted.role_id as TeamRoleId,
            active: inserted.active,
          },
        ],
      }))
      return true
    } catch {
      return false
    }
  }

  async function updateTeamMember(
    memberId: string,
    patch: { roleId?: TeamRoleId; active?: boolean }
  ) {
    setData((current) => ({
      ...current,
      teamMembers: current.teamMembers.map((item) =>
        item.id === memberId ? { ...item, ...patch } : item
      ),
    }))
    const live = getLiveDbUser()
    if (!live) return true
    try {
      await updateTeamMemberInDb(live.sb, memberId, {
        ...(patch.roleId !== undefined ? { role_id: patch.roleId } : {}),
        ...(patch.active !== undefined ? { active: patch.active } : {}),
      })
      return true
    } catch {
      await refreshFromSupabase()
      return false
    }
  }

  async function markNotificationRead(notificationId: string) {
    setData((current) => {
      const next = current.notifications.map((item) =>
        item.id === notificationId ? { ...item, isRead: true } : item
      )
      return {
        ...current,
        notifications: next,
        unread: next.some((item) => !item.isRead),
      }
    })
    if (notificationId.startsWith("demo-") || notificationId.startsWith("notif-"))
      return
    const live = getLiveDbUser()
    if (!live) return
    try {
      await markNotificationReadInDb(live.sb, live.user.id, notificationId)
    } catch {
      // Ignore
    }
  }

  async function markAllNotificationsRead() {
    setData((current) => ({
      ...current,
      unread: false,
      notifications: current.notifications.map((item) => ({
        ...item,
        isRead: true,
      })),
    }))
    const live = getLiveDbUser()
    if (!live) return
    try {
      await markNotificationsReadInDb(live.sb, live.user.id)
    } catch {
      // Ignore
    }
  }

  function pushNotification(item: {
    id?: string
    orderId?: string
    eventType: string
    titleZh: string
    titleEn: string
    bodyZh: string
    bodyEn: string
  }) {
    const id = item.id || `notif-${crypto.randomUUID().slice(0, 8)}`
    const createdAt = new Date().toISOString()
    setData((current) => {
      if (current.notifications.some((n) => n.id === id)) return current
      const next: NotificationItem[] = [
        {
          id,
          orderId: item.orderId,
          eventType: item.eventType,
          titleZh: item.titleZh,
          titleEn: item.titleEn,
          bodyZh: item.bodyZh,
          bodyEn: item.bodyEn,
          isRead: false,
          createdAt,
        },
        ...current.notifications,
      ].slice(0, 24)
      return {
        ...current,
        notifications: next,
        unread: true,
      }
    })
  }

  return (
    <DemoContext.Provider
      value={{
        isLiveSupabase: supabaseConfigured,
        authLoading,
        authTransition,
        setPortalTransition,
        finishPortalTransition: finishAuthTransition,
        clearPortalTransition: clearAuthTransition,
        authUser,
        data,
        update: setData,
        updateOrder,
        createOrder,
        refreshFromSupabase,
        loadCustomQuote,
        signInClient,
        signUpClient,
        signInWithGoogle,
        sendPasswordReset,
        signInTeamWithPassword,
        signInDemoClient,
        signInDemoTeam,
        signOutAll,
        saveCatalog,
        saveAccountProfile,
        renameOrder,
        assignOrderOwner,
        startOrderProduction,
        sendChatMessage,
        publishOrderVersion,
        submitOrderReview,
        completeOrder,
        reopenOrder,
        saveCustomQuote,
        toggleTeamRolePermission,
        resetTeamRolePermissions,
        addTeamMember,
        updateTeamMember,
        markNotificationRead,
        markAllNotificationsRead,
        pushNotification,
      }}
    >
      {children}
    </DemoContext.Provider>
  )
}

export function useDemo() {
  const demo = useContext(DemoContext)
  if (!demo) throw new Error("DemoProvider is missing")
  return demo
}

export function useTeamAuth() {
  const {
    data,
    update,
    isLiveSupabase,
    authLoading,
    authUser,
    setPortalTransition,
    finishPortalTransition,
    signInTeamWithPassword,
    signInDemoTeam,
    signOutAll,
  } = useDemo()
  const member = data.teamSession
    ? data.teamMembers.find(
      (item) => item.id === data.teamSession && item.active
    )
    : undefined
  const roleConfig = member
    ? getRoleConfig(data.teamRoles, member.roleId)
    : undefined

  function can(permission: PermissionKey) {
    return hasPermission(member, data.teamRoles, permission)
  }

  function signInTeam(memberId: string) {
    if (isLiveSupabase) {
      return signInDemoTeam(memberId)
    }
    const target = data.teamMembers.find(
      (item) => item.id === memberId && item.active
    )
    if (!target) return false
    setPortalTransition({
      portal: "team",
      step: 0,
      captionZh: "正在进入制作团队管理后台",
      captionEn: "Entering Studio Console",
    })
    window.setTimeout(() => {
      setPortalTransition({
        portal: "team",
        step: 1,
        captionZh: "同步制作队列与权限",
        captionEn: "Syncing studio queue",
      })
      window.setTimeout(() => {
        finishPortalTransition("team", {
          zh: "制作工作台已就绪",
          en: "Studio Console ready",
        })
      }, 240)
    }, 180)
    writePersistedDemoAuth({ teamMemberId: target.id })
    update((current) => ({
      ...current,
      teamSession: target.id,
      role: target.roleId === "admin" ? "admin" : "producer",
    }))
    return true
  }

  function signOutTeam() {
    writePersistedDemoAuth({ teamMemberId: null })
    if (isLiveSupabase && authUser && !authUser.isDemo) {
      void signOutAll()
      return
    }
    update((current) => ({
      ...current,
      teamSession: null,
    }))
  }

  return {
    member,
    memberAvatarUrl: authUser && member?.userId === authUser.id
      ? data.account.avatarUrl || authUser.avatarUrl
      : undefined,
    roleConfig,
    isAuthenticated: Boolean(member),
    isLiveSupabase,
    authLoading,
    can,
    signInTeam,
    signInTeamWithPassword,
    signOutTeam,
  }
}

export function usePortal() {
  const { locale: parameter } = useParams()
  const locale = isLocale(parameter) ? parameter : "en"
  const zh = locale === "zh"
  const { t: translate } = useTranslation(undefined, { lng: locale })
  return {
    locale,
    zh,
    translate,
    t: (chinese: string, english: string) => (zh ? chinese : english),
    href: (page = "", params?: Record<string, string>) => {
      const query = params ? new URLSearchParams(params).toString() : ""
      return `/${locale}${page ? `/${page}` : ""}${query ? `?${query}` : ""}`
    },
  }
}

export function appendEntry(
  value: Order,
  side: Entry["side"],
  text: string,
  attachments?: ChatAttachment[],
  versionRef?: EntryVersionRef,
  sender?: {
    senderUserId?: string
    senderName?: string
    senderRoleId?: TeamRoleId
  },
  id?: string
) {
  return {
    ...value,
    entries: [
      ...value.entries,
      {
        id: id ?? crypto.randomUUID(),
        side,
        text,
        attachments,
        versionRef,
        ...(sender ?? {}),
      },
    ],
  }
}

export function entryAttachments(entry: Entry): ChatAttachment[] {
  if (entry.attachments) return entry.attachments
  if (entry.fileId && entry.attachment) {
    return [{ fileId: entry.fileId, name: entry.attachment }]
  }
  return []
}

export function formatDollars(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(value)
}

export const coverImage = "/portal-media/review.jpg"
export const clientImage = "/portal-media/client.jpg"
export const studioImage = "/portal-media/studio.jpg"
export const sampleVideo =
  "/marketing/assets/media/6a985fcdcf28d63365089e91.mp4"
export const sampleMaterials = [
  { src: clientImage, zh: "Sarah_正面照.jpg", en: "Sarah_Headshot.jpg" },
  {
    src: "/portal-media/voice-sample.wav",
    zh: "干声样本_48kHz.wav",
    en: "Voice_Sample_48kHz.wav",
  },
  {
    src: "/portal-media/sample-script.txt",
    zh: "Q4_新品口播台词.txt",
    en: "Q4_Presenter_Script.txt",
  },
]
