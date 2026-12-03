import type {
  EntitlementBucket,
  EntitlementLedgerEntry,
  ProjectActionItem,
  ProjectNote,
  VideoProject,
} from "./v6-types"

export const demoFinalVideo =
  "/marketing/assets/media/6aa2942b39e61b22d892a1ba.mp4"

export function createDemoProjectScenarios(base: VideoProject, now: string) {
  const userId = base.clientId
  const sourceOrderId = "NG-2026-003"
  const bucketId = "bkt-mock-presenter-scenarios"
  const date = (daysAgo: number) =>
    new Date(Date.parse(now) - daysAgo * 86_400_000).toISOString()
  const assignedMemberName = base.assignedMemberName ?? "Studio"
  const voice = {
    fileId: "/portal-media/voice-sample.wav",
    name: "voice-sample.wav",
    contentType: "audio/wav",
    size: 384078,
    durationSec: 4,
    uploadedAt: date(6),
  }
  const photos = (["front", "side", "half"] as const).map((category) => ({
    fileId: `/portal-media/demo-candidates/${category}-1.jpg`,
    name: `${category}-reference.jpg`,
    contentType: "image/jpeg",
    size: 0,
    category,
    uploadedAt: date(6),
  }))

  function scenario(
    key: string,
    title: string,
    status: VideoProject["status"],
    scriptText: string,
    daysAgo: number
  ): VideoProject {
    return {
      ...base,
      id: `v6-proj-demo-${key}`,
      sourceOrderId,
      entitlementBucketId: bucketId,
      entitlementReservedAt: date(6),
      entitlementConsumedAt: null,
      avatarProfileId: null,
      title,
      status,
      rawMaterials: { ...base.rawMaterials, photos, voice },
      contentSpec: { ...base.contentSpec, scriptText },
      approvedScriptText: scriptText,
      scriptApprovedAt: date(6),
      estimatedDeliveryDate: null,
      deliveries: [],
      submittedAt: date(6),
      deliveredAt: null,
      createdAt: date(6),
      updatedAt: date(daysAgo),
    }
  }

  const submitted = scenario(
    "submitted",
    "Year-End Planning Checklist",
    "submitted",
    "Review your cash reserves, upcoming tax deadlines, and short-term funding needs.",
    2
  )
  const missing = scenario(
    "missing-info",
    "October Market Update",
    "action_required_info",
    "This month, we are watching how interest rates affect short-term cash planning.",
    0
  )
  const preparing = scenario(
    "avatar-preparation",
    "Meet Your Advisor",
    "preparing_avatar",
    "I help business owners build a practical plan for each stage of growth.",
    3
  )
  const script = scenario(
    "script-review",
    "Cash Reserve Basics",
    "awaiting_script",
    "Start by estimating three months of operating costs. Keep that amount available for unexpected expenses.",
    0
  )
  script.usesExistingAvatar = true
  script.scriptApprovedAt = null
  script.contentSpec = {
    ...script.contentSpec,
    entryMode: "help_write",
    scriptOption: "professional",
    ideaBrief:
      "Explain how a small business can set a first cash reserve target.",
    scriptText: "",
  }

  const production = scenario(
    "production",
    "Quarterly Business Review",
    "in_production",
    "Before the next quarter, compare your budget with what you actually spent.",
    1
  )
  production.usesExistingAvatar = true
  production.estimatedDeliveryDate = date(-2).slice(0, 10)

  const revision = scenario(
    "revision",
    "Financial Habits for Founders",
    "revision_in_progress",
    "A short weekly review can help you spot unpaid invoices before they pile up.",
    1
  )
  revision.usesExistingAvatar = true
  revision.entitlementConsumedAt = date(4)
  revision.deliveredAt = date(3)
  revision.deliveries = [
    {
      id: "del-demo-founder-v1",
      versionCode: "v1.0",
      fileId: "/marketing/assets/media/6a96128a276f28ee53998d8f.mp4",
      fileName: "financial-habits-v1.mp4",
      aspectRatio: "9:16",
      resolution: "720p",
      notes: "First delivery for review.",
      uploadedBy: assignedMemberName,
      createdAt: date(4),
      isRevision: false,
    },
    {
      id: "del-demo-founder-v2",
      versionCode: "v1.1",
      fileId: "/marketing/assets/media/6a9731092ae01952f7459e2d.mp4",
      fileName: "financial-habits-v1.1.mp4",
      aspectRatio: "9:16",
      resolution: "720p",
      notes: "Updated opening and shorter end card.",
      uploadedBy: assignedMemberName,
      createdAt: date(3),
      isRevision: true,
    },
  ]

  const projects = [submitted, missing, preparing, script, production, revision]
  const bucket: EntitlementBucket = {
    id: bucketId,
    userId,
    sourceOrderId,
    entitlementType: "presenter",
    grantedQty: projects.length,
    reservedQty: projects.length - 1,
    usedQty: 1,
    revokedQty: 0,
    availableQty: 0,
    effectiveAt: date(7),
    idempotencyKey: "mock-seed:presenter:scenarios",
    createdAt: date(7),
  }
  const grant: EntitlementLedgerEntry = {
    id: "ldg-demo-projects-grant",
    userId,
    sourceOrderId,
    bucketId,
    entitlementType: "presenter",
    eventType: "grant",
    delta: bucket.grantedQty,
    note: "Presenter demo package",
    createdAt: date(7),
  }
  const ledger = [
    grant,
    ...projects.map((project): EntitlementLedgerEntry => ({
      ...grant,
      id: `ldg-${project.id}-reserve`,
      projectId: project.id,
      eventType: "reserve",
      delta: -1,
      note: project.title,
      createdAt: date(6),
    })),
    {
      ...grant,
      id: "ldg-demo-revision-consume",
      projectId: revision.id,
      eventType: "consume" as const,
      delta: -1,
      note: revision.title,
      createdAt: date(4),
    },
  ]
  const actionItems: ProjectActionItem[] = [
    {
      id: "act-demo-missing-info",
      projectId: missing.id,
      clientId: userId,
      actionType: "missing_info",
      status: "open",
      titleZh: "请补充片尾联系方式",
      titleEn: "Confirm your contact details",
      instructionsZh:
        "请回复成片最后一屏应展示的网站和联系电话，也可以附上品牌名片。",
      instructionsEn:
        "Reply with the website and phone number for the end card, or attach a business card.",
      payload: {},
      response: {},
      createdAt: now,
    },
    {
      id: "act-demo-script-approval",
      projectId: script.id,
      clientId: userId,
      actionType: "script_approval",
      status: "open",
      titleZh: "请确认口播台词",
      titleEn: "Review the voiceover script",
      instructionsZh:
        "请核对金额示例和措辞。确认后，制作团队会按该台词开始制作。",
      instructionsEn:
        "Please check the example and wording before production starts.",
      payload: {},
      response: {},
      createdAt: now,
    },
  ]
  const notes: ProjectNote[] = [
    {
      id: "note-demo-revision",
      projectId: revision.id,
      authorSide: "client",
      authorName: base.clientName ?? "Demo customer",
      stage: "revision",
      timecode: "00:12",
      body: "Please keep the definition on screen for two more seconds.",
      attachments: [],
      createdAt: date(1),
    },
  ]
  return { projects, bucket, ledger, actionItems, notes }
}
