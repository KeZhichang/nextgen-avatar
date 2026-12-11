import { getSupabaseClient } from "@/lib/supabase"
import { appRuntimeEnv } from "@/lib/app-env"
import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { format } from "date-fns"
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Save,
  UserCheck,
  X,
} from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperList,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from "@/components/ui/stepper"
import { isTestEnvironment, useDemo, usePortal } from "./demo"
import { BrandMark, LanguageSwitch } from "./layout"
import {
  hasAcceptedRegulatedProfessions,
  markRegulatedProfessionsAccepted,
  recordLegalAcceptance,
} from "./legal/legal-acceptance-store"
import {
  REGULATED_PROFESSIONS_ACK_TEXT,
  SCHEDULE_1_PART_E_SHOWCASE_TEXT,
} from "./legal/legal-registry"
import { V6_ACADEMY_PRESETS } from "./v6-academy"
import { consumeScriptHandoff } from "./script-handoff"
import { computeExtraRuntimeBlocks } from "./v6-entitlements"
import {
  createDefaultWizardConsentState,
  StepAboutYou,
  StepAppearance,
  StepBranding,
  StepFinalReview,
  StepVideoContent,
  StepVideoStyle,
  StepVoice,
  type WizardConsentState,
} from "./v6-create-steps"
import {
  createDefaultBrandingSpec,
  createDefaultContentSpec,
  useV6Studio,
} from "./v6-store"
import {
  createDefaultCreativeBrief,
  getMissingCreativeBriefReferences,
  V6_SUBMITTED_FIRST_TIME_NOTICE,
  V6_TERMS_VERSION,
  v6SpringTransition,
  v6StepSlideVariants,
  type VideoProject,
} from "./v6-types"

type StepId =
  | "about"
  | "style"
  | "photos"
  | "voice"
  | "content"
  | "branding"
  | "review"

const ALL_STEP_DEFS: ReadonlyArray<{
  id: StepId
  zh: string
  shortZh: string
  en: string
  shortEn: string
  firstTimeOnly?: boolean
}> = [
  { id: "about", zh: "基础资料", shortZh: "基础资料", en: "About you", shortEn: "About you" },
  { id: "style", zh: "风格与额度", shortZh: "风格与额度", en: "Style & balance", shortEn: "Style & balance" },
  { id: "photos", zh: "上传照片", shortZh: "上传照片", en: "Photo", shortEn: "Photo", firstTimeOnly: true },
  { id: "voice", zh: "采集声音", shortZh: "采集声音", en: "Voice", shortEn: "Voice", firstTimeOnly: true },
  { id: "content", zh: "视频内容", shortZh: "视频内容", en: "Your video", shortEn: "Your video" },
  { id: "branding", zh: "品牌与结尾", shortZh: "品牌与结尾", en: "Branding", shortEn: "Branding" },
  { id: "review", zh: "最终确认", shortZh: "最终确认", en: "Final review", shortEn: "Review" },
]

function V6CreateWizardBody({
  variant = "dialog",
  initialDraftId,
  initialTopicId,
  initialStep,
  addonPaidSessionId,
  forceNewAvatar = false,
  onDraftCreated,
  onAddonPaidHandled,
  onRequestClose,
  onCreateAnother,
}: {
  variant?: "dialog" | "page"
  initialDraftId?: string | null
  initialTopicId?: string | null
  initialStep?: number | null
  addonPaidSessionId?: string | null
  forceNewAvatar?: boolean
  onDraftCreated?: (draftId: string) => void
  onAddonPaidHandled?: () => void
  onRequestClose?: () => void
  onCreateAnother?: () => void
}) {
  const { t, href, zh } = usePortal()
  const { data, authUser, isLiveSupabase } = useDemo()
  const {
    projects,
    activeAvatar,
    avatars,
    defaultBrandProfile,
    entitlementSummary,
    buckets,
    entitlementsError,
    refresh,
    createProjectDraft,
    loadProjectDraft,
    saveProjectDraft,
    loadDraftAuthorization,
    saveDraftAuthorization,
    submitProject,
  } = useV6Studio()
  const trialStyle = useMemo<"presenter" | "cinematic">(() => {
    const now = Date.now()
    const available = buckets.filter((bucket) => bucket.entitlementType === "trial" && bucket.availableQty > 0 &&
      (!isLiveSupabase || authUser?.isDemo || bucket.userId === authUser?.id) &&
      new Date(bucket.effectiveAt).getTime() <= now && (!bucket.expiresAt || new Date(bucket.expiresAt).getTime() > now))
      .sort((a, b) => (a.expiresAt ? new Date(a.expiresAt).getTime() : Infinity) - (b.expiresAt ? new Date(b.expiresAt).getTime() : Infinity) ||
        new Date(a.effectiveAt).getTime() - new Date(b.effectiveAt).getTime() || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    return available[0]?.metadata?.style === "cinematic" ? "cinematic" : "presenter"
  }, [buckets, authUser, isLiveSupabase])
  const navigate = useNavigate()
  const prefersReducedMotion = useReducedMotion()
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const contentInnerRef = useRef<HTMLDivElement | null>(null)
  const [dialogBodyHeight, setDialogBodyHeight] = useState<number | "auto">(
    "auto"
  )

  const [draft, setDraft] = useState<VideoProject | null>(null)
  const [initializing, setInitializing] = useState(true)
  const [initializationFailed, setInitializationFailed] = useState(false)
  const [revokedAuthorizationVideos, setRevokedAuthorizationVideos] = useState<Set<string>>(() => new Set())
  const [revokedAuthorizationAvatars, setRevokedAuthorizationAvatars] = useState<Set<string>>(() => new Set())
  const [canReuseAuthorizationVideo, setCanReuseAuthorizationVideo] = useState(true)
  const [pendingPhotoUploads, setPendingPhotoUploads] = useState(0)
  const [stepIndex, setStepIndex] = useState(0)
  const [maxReachedStepIndex, setMaxReachedStepIndex] = useState(0)
  const [returnToReview, setReturnToReview] = useState(false)
  const [direction, setDirection] = useState(1)
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submittedProject, setSubmittedProject] = useState<VideoProject | null>(
    null
  )
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [consents, setConsents] = useState<WizardConsentState>(() =>
    createDefaultWizardConsentState(data.account.name || "")
  )
  const accountAckKey = data.account.email || authUser?.id || "demo-client"
  const needsRegulatedAck = !hasAcceptedRegulatedProfessions(accountAckKey)

  const initOnceRef = useRef(false)
  const usesExistingAvatar = draft
    ? draft.usesExistingAvatar
    : Boolean(activeAvatar) && !forceNewAvatar
  const activeAvatarVoice = useMemo(
    () =>
      activeAvatar?.voiceSample ??
      projects.find(
        (p) => p.avatarProfileId === activeAvatar?.id && p.rawMaterials.voice
      )?.rawMaterials.voice ??
      projects.find((p) => p.rawMaterials.voice)?.rawMaterials.voice ??
      null,
    [activeAvatar, projects]
  )

  const visibleSteps = useMemo(
    () =>
      ALL_STEP_DEFS.filter((s) => !(usesExistingAvatar && s.firstTimeOnly)),
    [usesExistingAvatar]
  )
  const priorAuthorizationVideo = useMemo(
    () =>
      (canReuseAuthorizationVideo ? projects : []).find(
        (p) =>
          p.id !== draft?.id &&
          p.status !== "draft" &&
          p.status !== "cancelled" &&
          !revokedAuthorizationVideos.has(p.rawMaterials.authorizationVideo?.fileId || "") &&
          !revokedAuthorizationAvatars.has(p.avatarProfileId || "") &&
          Boolean(p.rawMaterials.authorizationVideo?.fileId)
      )?.rawMaterials.authorizationVideo ?? null,
    [projects, draft?.id, revokedAuthorizationVideos, revokedAuthorizationAvatars, canReuseAuthorizationVideo]
  )

  useEffect(() => {
    if (initOnceRef.current || initializationFailed) return
    initOnceRef.current = true

    async function boot() {
      const revokedVideos = new Set<string>()
      const revokedAvatars = new Set<string>()
      let canReuseAuthorization = true
      if (isLiveSupabase && !authUser?.isDemo) {
        const sb = getSupabaseClient()
        const result = sb && authUser?.id
          ? await sb.from("authorization_video_reviews").select("video_file_id,avatar_profile_id")
              .eq("client_id", authUser.id).eq("decision", "revoked")
          : null
        if (!result || result.error) {
          canReuseAuthorization = false
        } else {
          for (const item of result.data ?? []) {
            revokedVideos.add(item.video_file_id)
            if (item.avatar_profile_id) revokedAvatars.add(item.avatar_profile_id)
          }
        }
      }
      setRevokedAuthorizationVideos(revokedVideos)
      setRevokedAuthorizationAvatars(revokedAvatars)
      setCanReuseAuthorizationVideo(canReuseAuthorization)
      let loaded: VideoProject | undefined
      if (initialDraftId) {
        loaded = await loadProjectDraft(initialDraftId)
        if (!loaded) throw new Error("project_not_found")
      }

      if (loaded) {
        if (!loaded.contentSpec.creativeBrief) {
          loaded = {
            ...loaded,
            contentSpec: {
              ...loaded.contentSpec,
              creativeBrief: createDefaultCreativeBrief(),
            },
          }
        }
        if (loaded.entitlementType === "trial") {
          loaded = { ...loaded, videoStyle: trialStyle }
        }
        const loadedAvail =
          entitlementSummary[loaded.entitlementType]?.available ?? 0
        if (loadedAvail <= 0) {
          const fallbackEntitlement: "presenter" | "cinematic" | "trial" | null =
            entitlementSummary.presenter.available > 0
              ? "presenter"
              : entitlementSummary.cinematic.available > 0
                ? "cinematic"
                : entitlementSummary.trial.available > 0
                  ? "trial"
                  : null
          if (fallbackEntitlement) {
            loaded = {
              ...loaded,
              entitlementType: fallbackEntitlement,
              videoStyle:
                fallbackEntitlement === "trial" ? trialStyle : fallbackEntitlement === "cinematic" ? "cinematic" : "presenter",
              isTrial: fallbackEntitlement === "trial",
            }
          }
        }
      }

      if (!loaded) {
        const handoff = consumeScriptHandoff()
        const matchedTopic = initialTopicId
          ? V6_ACADEMY_PRESETS.find((tp) => tp.id === initialTopicId)
          : undefined
        const preferredEntitlement =
          handoff?.style === "cinematic" &&
          entitlementSummary.cinematic.available > 0
            ? "cinematic"
            : handoff?.style === "presenter" &&
                entitlementSummary.presenter.available > 0
              ? "presenter"
              : null
        const defaultEntitlement: "presenter" | "cinematic" | "trial" =
          preferredEntitlement ??
          (entitlementSummary.presenter.available > 0
            ? "presenter"
            : entitlementSummary.cinematic.available > 0
              ? "cinematic"
              : entitlementSummary.trial.available > 0
                ? "trial"
                : "presenter")
        const defaultStyle: "presenter" | "cinematic" =
          defaultEntitlement === "trial" ? trialStyle : defaultEntitlement === "cinematic" ? "cinematic" : "presenter"

        const initialReuseDefault = Boolean(activeAvatar) && !forceNewAvatar && canReuseAuthorization && !revokedAvatars.has(activeAvatar?.id || "")

        const priorProjects = [...projects]
          .filter((p) => p.status !== "draft")
          .sort(
            (a, b) =>
              new Date(b.updatedAt || b.createdAt).getTime() -
              new Date(a.updatedAt || a.createdAt).getTime()
          )
        const latestAboutSource =
          priorProjects.find(
            (p) => p.aboutSnapshot.industry || p.aboutSnapshot.businessSummary
          ) ??
          projects.find((p) => p.aboutSnapshot.industry) ??
          priorProjects[0]
        const latestMediaSource = !forceNewAvatar
          ? priorProjects.find(
              (p) =>
                p.rawMaterials.photos.length > 0 || Boolean(p.rawMaterials.voice)
            )
          : undefined
        const priorAuth =
          priorProjects.find(
            (p) =>
              p.status !== "cancelled" &&
              canReuseAuthorization &&
              !revokedVideos.has(p.rawMaterials.authorizationVideo?.fileId || "") &&
              !revokedAvatars.has(p.avatarProfileId || "") &&
              Boolean(p.rawMaterials.authorizationVideo?.fileId)
          )?.rawMaterials.authorizationVideo ?? null

        const avatarDraft = !initialReuseDefault
          ? avatars.find(
              (avatar) =>
                avatar.status === "draft" &&
                !avatar.isActive &&
                (!authUser || avatar.userId === authUser.id)
            )
          : undefined

        loaded = await createProjectDraft({
          entitlementType: defaultEntitlement,
          videoStyle: defaultStyle,
          usesExistingAvatar: initialReuseDefault,
          avatarProfileId: initialReuseDefault ? (activeAvatar?.id ?? null) : null,
          title: handoff?.title
            ? handoff.title
            : matchedTopic
              ? zh
                ? matchedTopic.titleZh
                : matchedTopic.titleEn
              : "",
          aboutSnapshot: {
            fullName:
              latestAboutSource?.aboutSnapshot.fullName ||
              data.account.name ||
              authUser?.fullName ||
              "",
            industry:
              matchedTopic?.industryId ||
              latestAboutSource?.aboutSnapshot.industry ||
              "",
            industryOther: latestAboutSource?.aboutSnapshot.industryOther || "",
            company:
              latestAboutSource?.aboutSnapshot.company ||
              data.account.company ||
              defaultBrandProfile?.company ||
              "",
            businessSummary:
              latestAboutSource?.aboutSnapshot.businessSummary || "",
          },
          rawMaterials: avatarDraft
            ? {
                photos: avatarDraft.sourcePhotos,
                voice: avatarDraft.voiceSample ?? null,
                authorizationVideo: priorAuth,
                appearancePreferences: avatarDraft.appearancePreferences,
              }
            : !initialReuseDefault && latestMediaSource
              ? {
                  photos: [...latestMediaSource.rawMaterials.photos],
                  voice: latestMediaSource.rawMaterials.voice
                    ? { ...latestMediaSource.rawMaterials.voice }
                    : null,
                  authorizationVideo: priorAuth,
                  appearancePreferences:
                    latestMediaSource.rawMaterials.appearancePreferences || "",
                }
              : priorAuth
                ? {
                    photos: [],
                    voice: null,
                    authorizationVideo: priorAuth,
                    appearancePreferences: "",
                  }
                : undefined,
          contentSpec: handoff
            ? {
                ...createDefaultContentSpec(),
                entryMode: "own_script",
                scriptOption: "supplied",
                scriptText: handoff.scriptText,
                topicId: handoff.topicId ?? handoff.planItemId,
                topicTitle: handoff.title,
                spokenLanguage:
                  handoff.language === "zh"
                    ? "zh-CN"
                    : handoff.language === "es"
                      ? "es"
                      : "en",
              }
            : matchedTopic
              ? {
                  ...createDefaultContentSpec(),
                  entryMode: "find_topic",
                  scriptOption: "professional",
                  topicId: matchedTopic.id,
                  topicTitle: zh ? matchedTopic.titleZh : matchedTopic.titleEn,
                  ideaBrief: zh ? matchedTopic.outlineZh : matchedTopic.outlineEn,
                  aspectRatio: matchedTopic.aspectRatio,
                }
              : createDefaultContentSpec(),
          brandingSpec: createDefaultBrandingSpec(defaultBrandProfile),
        })

        onDraftCreated?.(loaded.id)
      }

      if (loaded && (revokedVideos.has(loaded.rawMaterials.authorizationVideo?.fileId || "") || revokedAvatars.has(loaded.avatarProfileId || ""))) {
        loaded = { ...loaded, avatarProfileId: null, usesExistingAvatar: false,
          rawMaterials: { ...loaded.rawMaterials, authorizationVideo: null } }
        toast.warning(zh ? "原授权已撤回，请重新录制授权并创建新形象。" : "The previous authorization was revoked. Record a new authorization and create a new avatar.")
      }
      if (initialDraftId) {
        const savedConsent = await loadDraftAuthorization(loaded.id, loaded.rawMaterials.authorizationVideo?.fileId ?? null)
        if (savedConsent && !savedConsent.revokedAt) {
          setConsents((current) => ({
            ...current,
            acceptSchedule1: savedConsent.accepted && savedConsent.termsVersion === V6_TERMS_VERSION,
            typedSignature: savedConsent.signerName,
          }))
        }
      }
      setDraft(loaded)
      const loadedSteps = ALL_STEP_DEFS.filter(
        (s) => !(loaded.usesExistingAvatar && s.firstTimeOnly)
      )
      let startIdx = 0
      if (initialStep && Number.isFinite(initialStep)) {
        startIdx = Math.max(
          0,
          Math.min(loadedSteps.length - 1, initialStep - 1)
        )
      } else if (loaded.currentStep > 1) {
        startIdx = Math.min(loadedSteps.length - 1, loaded.currentStep - 1)
      }
      setStepIndex(startIdx)
      setMaxReachedStepIndex(startIdx)
      setInitializing(false)
    }

    void boot().catch((error: unknown) => {
      console.error("[video draft] load failed", error)
      setInitializationFailed(true)
      setInitializing(false)
    })
  }, [
    initialDraftId,
    initialTopicId,
    initialStep,
    projects,
    entitlementSummary,
    trialStyle,
    forceNewAvatar,
    activeAvatar,
    avatars,
    defaultBrandProfile,
    data.account.name,
    data.account.company,
    authUser,
    isLiveSupabase,
    zh,
    createProjectDraft,
    initializationFailed,
    loadProjectDraft,
    loadDraftAuthorization,
    onDraftCreated,
  ])

  const currentStep = visibleSteps[stepIndex] ?? visibleSteps[0]
  const isReview = currentStep?.id === "review"
  const styleStepIndex = visibleSteps.findIndex((s) => s.id === "style")
  const hasSelectedStyleBalance = Boolean(
    draft &&
      !entitlementsError &&
      (entitlementSummary[draft.entitlementType]?.available ?? 0) > 0
  )

  useEffect(() => {
    if (variant !== "dialog" || initializing || submittedProject) return
    const el = contentInnerRef.current
    if (!el || typeof ResizeObserver === "undefined") return

    const measure = () => {
      const raw = Math.ceil(el.getBoundingClientRect().height)
      if (raw < 120) return
      const maxAllowed = Math.max(
        340,
        Math.floor(window.innerHeight * 0.9) - 188
      )
      const target = Math.min(maxAllowed, Math.max(340, raw))
      setDialogBodyHeight((prev) => (prev === target ? prev : target))
    }

    const observer = new ResizeObserver(measure)
    observer.observe(el)
    window.addEventListener("resize", measure)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [variant, initializing, submittedProject])

  const extraBlocks = draft
    ? computeExtraRuntimeBlocks(draft.contentSpec.durationSeconds)
    : 0
  const extraTimeFee = extraBlocks * 10
  const scriptFee =
    !draft ||
    draft.contentSpec.entryMode === "own_script" ||
    draft.contentSpec.entryMode === "help_write" ||
    draft.contentSpec.scriptOption === "supplied"
      ? 0
      : draft.contentSpec.scriptOption === "professional"
        ? entitlementSummary.script_professional.available > 0
          ? 0
          : 25
        : draft.contentSpec.scriptOption === "creative"
          ? entitlementSummary.script_creative.available > 0
            ? 0
            : 50
          : 0
  const dueTodayDollars = extraTimeFee + scriptFee
  const dueTodayCents = Math.round(dueTodayDollars * 100)
  const secureAddons = appRuntimeEnv.subscriptionsEnabled && isLiveSupabase && !authUser?.isDemo
  const [verifiedAddonPaidCents, setVerifiedAddonPaidCents] = useState(0)
  const [checkingAddon, setCheckingAddon] = useState(true)
  const [addonCheckFailed, setAddonCheckFailed] = useState(false)
  const addonHandledRef = useRef(onAddonPaidHandled)
  addonHandledRef.current = onAddonPaidHandled
  const effectiveAddonPaidSessionId = draft?.addonPaymentSessionId || addonPaidSessionId || null
  const needsAddonPayment = secureAddons ? dueTodayCents > verifiedAddonPaidCents : dueTodayCents > 0 && !effectiveAddonPaidSessionId

  useEffect(() => {
    if (!secureAddons || !draft?.id) return
    let active = true
    const projectId = draft.id
    const timer = window.setTimeout(() => {
      setCheckingAddon(true)
      setAddonCheckFailed(false)
      void (async () => {
      try {
        const token = (await getSupabaseClient()?.auth.getSession())?.data.session?.access_token
        if (!token) throw new Error("sign_in_required")
        const params = new URLSearchParams({ project: projectId })
        if (addonPaidSessionId) params.set("session", addonPaidSessionId)
        const response = await fetch(`/api/stripe/subscription-addons?${params}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
        const result = await response.json() as { state?: string; paidCents?: number }
        if (!response.ok || result.state !== "verified" || typeof result.paidCents !== "number") throw new Error("addon_unverified")
        if (!active) return
        setVerifiedAddonPaidCents(result.paidCents)
        if (addonPaidSessionId) {
          toast.success(zh ? "加项付款已核实，可以继续提交。" : "Add-on payment verified. You can continue.")
          addonHandledRef.current?.()
        }
      } catch {
        if (active) setAddonCheckFailed(true)
      } finally { if (active) setCheckingAddon(false) }
      })()
    }, 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [secureAddons, draft?.id, addonPaidSessionId, zh])

  useEffect(() => {
    if (secureAddons) return
    if (
      !addonPaidSessionId ||
      !draft ||
      draft.addonPaymentSessionId === addonPaidSessionId
    ) {
      return
    }
    let active = true
    const projectId = draft.id
    void saveProjectDraft(projectId, {
      addonPaymentSessionId: addonPaidSessionId,
      addonDueCents: dueTodayCents,
    }).then((updated) => {
      if (!active) return
      if (updated) setDraft(updated)
      toast.success(
        t(
          "加项费用已支付完成，请勾选授权后点击「提交制作」。",
          "Add-on payment completed! Check consents and submit for production."
        )
      )
      onAddonPaidHandled?.()
    }).catch(() => {
      if (active) toast.error(t("草稿未保存，请重试。", "Your draft couldn't be saved. Please try again."))
    })
    return () => {
      active = false
    }
  }, [
    secureAddons,
    addonPaidSessionId,
    draft,
    dueTodayCents,
    onAddonPaidHandled,
    saveProjectDraft,
    t,
  ])

  function scrollToTop() {
    if (variant !== "dialog") {
      window.scrollTo({ top: 0, behavior: "smooth" })
    }
  }

  function patchDraft(patch: Partial<VideoProject>) {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev))
    setFieldErrors({})
  }

  function showDraftSaveError() {
    toast.error(t("草稿或授权信息未能完整保存，请重试。", "The draft or authorization could not be fully saved. Please try again."))
  }

  function handleToggleReuseAvatar(reuse: boolean) {
    if (!draft || pendingPhotoUploads || saving || submitting) return
    if (reuse && !activeAvatar) return

    const nextDraft: VideoProject = reuse
      ? {
          ...draft,
          usesExistingAvatar: true,
          avatarProfileId: activeAvatar!.id,
        }
      : {
          ...draft,
          usesExistingAvatar: false,
          avatarProfileId: null,
          rawMaterials: {
            photos: [],
            voice: null,
            authorizationVideo: draft.rawMaterials.authorizationVideo ?? null,
            appearancePreferences: "",
            saveAsDefaultAvatar: true,
          },
        }

    setDraft(nextDraft)
    setFieldErrors({})
    if (!reuse) {
      setMaxReachedStepIndex(stepIndex)
      setReturnToReview(false)
    }
    void saveProjectDraft(nextDraft.id, {
      ...nextDraft,
      currentStep: stepIndex + 1,
    }).catch(showDraftSaveError)
  }

  async function persistCurrent(targetStepNum?: number) {
    if (!draft) return
    await saveProjectDraft(draft.id, {
      ...draft,
      currentStep: targetStepNum ?? stepIndex + 1,
    })
    if (!priorAuthorizationVideo) {
      await saveDraftAuthorization({
        projectId: draft.id,
        videoFileId: draft.rawMaterials.authorizationVideo?.fileId ?? null,
        signerName: consents.typedSignature,
        accepted: consents.acceptSchedule1 && Boolean(consents.typedSignature.trim()),
        locale: zh ? "zh" : "en",
      })
    }
  }

  function validateStep(stepId: StepId): boolean {
    if (!draft) return false
    const errs: Record<string, string> = {}

    if (stepId === "about") {
      if (!draft.aboutSnapshot.fullName.trim()) {
        errs.fullName = t("请填写您的姓名。", "Please enter your full name.")
      }
      if (!draft.aboutSnapshot.industry) {
        errs.industry = t("请选择您所属的行业。", "Please select your industry.")
      }
      if (
        draft.aboutSnapshot.industry === "other" &&
        !draft.aboutSnapshot.industryOther?.trim()
      ) {
        errs.industryOther = t(
          "请填写具体的职业或行业。",
          "Please specify your profession."
        )
      }
      if (!priorAuthorizationVideo) {
        if (!consents.acceptSchedule1) {
          errs.schedule1Authorization = t(
            "请先勾选同意《肖像、声音与生物识别授权》及《生物识别隐私告知》。",
            "Please agree to Schedule 1 and the Biometric Privacy Notice."
          )
        }
        if (!consents.typedSignature.trim()) {
          errs.typedSignature = t(
            "请输入您的法定全名作为电子签名。",
            "Please type your full legal name as your electronic signature."
          )
        }
        if (!draft.rawMaterials.authorizationVideo) {
          errs.authorizationVideo = t(
            "请先录制或上传本人身份与声音授权视频后再继续。",
            "Please record or upload your video authorization statement before continuing."
          )
        }
        if (
          consents.acceptSchedule1 &&
          consents.typedSignature.trim() &&
          draft.rawMaterials.authorizationVideo
        ) {
          recordLegalAcceptance({
            flow: "depicted_authorization",
            accountId: authUser?.id || "demo-client",
            accountEmail: data.account.email || authUser?.email || "",
            orderOrProjectRef: draft.id,
            documentNames: [
              "NextGenAvatar Customer Agreement (Schedule 1)",
              "Biometric Information Privacy Notice and Retention Policy",
            ],
            checkboxesChecked: [
              {
                id: "schedule1_unified_authorization",
                text: "Schedule 1 Likeness, Voice & Biometric Authorization and Biometric Privacy Notice",
                checked: consents.acceptSchedule1,
              },
            ],
            typedSignature: consents.typedSignature.trim(),
            locale: zh ? "zh" : "en",
          })
        }
      }
    }

    if (stepId === "style") {
      if (entitlementsError) {
        errs.style = t(
          "请先重试加载余额后再继续。",
          "Please retry loading your balance first."
        )
      } else if ((entitlementSummary[draft.entitlementType]?.available ?? 0) <= 0) {
        errs.style = t(
          "所选视频类型暂无可用额度，请点击「补购」或切换其他有余额的类型。",
          "No balance available for the selected style. Buy more or pick an available type."
        )
      }
    }

    if (stepId === "photos") {
      const hasFront = draft.rawMaterials.photos.some(
        (p) => p.category === "front"
      )
      const hasSide = draft.rawMaterials.photos.some(
        (p) => p.category === "side"
      )
      const hasHalf = draft.rawMaterials.photos.some(
        (p) => p.category === "half"
      )
      if (!hasFront || !hasSide || !hasHalf) {
        errs.photos = t(
          "首次建档需至少上传正脸、侧脸、半身各 1 张清晰照片。",
          "Please upload at least 1 photo for each of Front-facing, Side profile, and Half-body."
        )
      }

      const missingRefs = getMissingCreativeBriefReferences(
        draft.contentSpec.creativeBrief
      )
      if (missingRefs.wardrobe) {
        errs.wardrobeReference = t(
          "请至少上传 1 张服装参考图，或切换回预设服装。",
          "Please upload at least 1 wardrobe reference image, or choose a preset wardrobe."
        )
      }
      if (missingRefs.environment) {
        errs.environmentReference = t(
          "请至少上传 1 张场景参考图，或切换回预设场景。",
          "Please upload at least 1 scene reference image, or choose a preset environment."
        )
      }
    }

    if (stepId === "voice" && !draft.rawMaterials.voice) {
      errs.voice = t(
        "请先录制或上传一段不超过 15 秒的本人声音样本。",
        "Please record or upload a voice sample (up to 15s) to continue."
      )
    }

    if (stepId === "content") {
      if (!draft.title.trim()) {
        errs.content = t("请填写视频项目名称。", "Please enter a video title.")
      } else if (
        draft.contentSpec.entryMode === "own_script" &&
        !draft.contentSpec.scriptText.trim()
      ) {
        errs.content = t("请粘贴口播台词原文。", "Please paste your script.")
      } else if (
        draft.contentSpec.entryMode === "help_write" &&
        !draft.contentSpec.scriptText.trim()
      ) {
        errs.content = t(
          "请先点击「AI 生成口播稿」生成台词，或直接在下方输入口播稿。",
          "Please generate a script with AI or enter your script below."
        )
      } else if (
        draft.contentSpec.entryMode === "find_topic" &&
        !draft.contentSpec.ideaBrief.trim()
      ) {
        errs.content = t(
          "请填写主题与要点，或选择一条预设选题。",
          "Please share talking points or pick a preset topic."
        )
      } else if (
        draft.contentSpec.spokenLanguage === "other" &&
        !(draft.contentSpec.spokenLanguageOther || "").trim()
      ) {
        errs.content = t(
          "请填写具体的口播语言。",
          "Please specify the spoken language."
        )
      }
    }

    const publishDate = draft.contentSpec.targetPublishDate
    if (
      (stepId === "content" || stepId === "review") &&
      publishDate &&
      publishDate < format(new Date(), "yyyy-MM-dd")
    ) {
      errs.targetPublishDate = t(
        "目标发布日期已过去，请清空或改为今天及之后的日期。",
        "The target publish date has passed. Clear it or choose today or a later date."
      )
    }

    if (stepId === "review") {
      if (!usesExistingAvatar) {
        const missingRefs = getMissingCreativeBriefReferences(
          draft.contentSpec.creativeBrief
        )
        if (missingRefs.wardrobe && missingRefs.environment) {
          errs.reviewBrief = t(
            "已选择自定义服装与场景，请先返回「上传照片」上传参考图。",
            "Custom wardrobe and scene selected — return to Your Photos to upload reference images."
          )
        } else if (missingRefs.wardrobe) {
          errs.reviewBrief = t(
            "已选择自定义参考服装，请先返回「上传照片」上传服装参考图。",
            "Custom wardrobe selected — return to Your Photos to upload wardrobe reference images."
          )
        } else if (missingRefs.environment) {
          errs.reviewBrief = t(
            "已选择自定义参考场景，请先返回「上传照片」上传场景参考图。",
            "Custom scene selected — return to Your Photos to upload scene reference images."
          )
        }
      }
      if (!consents.confirmSubmission) {
        errs.review = t(
          "请先勾选同意条款与制作确认后再提交。",
          "Please check the confirmation box before submitting."
        )
      }
    }

    setFieldErrors(errs)
    const firstError =
      stepId === "photos" &&
      !errs.photos &&
      errs.wardrobeReference &&
      errs.environmentReference
        ? t(
            "请上传自定义服装和场景参考图（各至少 1 张），或切换回预设选项。",
            "Please upload at least 1 reference image for both your custom wardrobe and scene, or choose preset options."
          )
        : Object.values(errs)[0]
    if (firstError) {
      toast.error(firstError)
      window.requestAnimationFrame(() => {
        if (variant === "dialog") {
          const scroller = scrollContainerRef.current
          const invalidEl = scroller?.querySelector<HTMLElement>(
            '[aria-invalid="true"]'
          )
          if (scroller && invalidEl) {
            const scrollerRect = scroller.getBoundingClientRect()
            const elRect = invalidEl.getBoundingClientRect()
            const offsetInside =
              elRect.top - scrollerRect.top + scroller.scrollTop
            const targetTop = Math.max(
              0,
              offsetInside -
                Math.max(24, (scroller.clientHeight - elRect.height) / 2)
            )
            scroller.scrollTo({ top: targetTop, behavior: "smooth" })
            invalidEl.focus?.({ preventScroll: true })
          }
          return
        }
        const invalidEl = document.querySelector<HTMLElement>(
          '[aria-invalid="true"]'
        )
        invalidEl?.scrollIntoView({ behavior: "smooth", block: "center" })
        invalidEl?.focus?.({ preventScroll: true })
      })
      return false
    }
    return true
  }

  async function goToStepIndex(nextIdx: number, options?: { keepReturnFlag?: boolean }) {
    if (pendingPhotoUploads || saving || submitting) return
    const clamped = Math.max(0, Math.min(visibleSteps.length - 1, nextIdx))
    setSaving(true)
    try {
      await persistCurrent(clamped + 1)
    } catch {
      showDraftSaveError()
      return
    } finally {
      setSaving(false)
    }
    setDirection(clamped >= stepIndex ? 1 : -1)
    setStepIndex(clamped)
    setMaxReachedStepIndex((prev) => Math.max(prev, clamped))
    if (clamped === visibleSteps.length - 1 || !options?.keepReturnFlag) {
      setReturnToReview(false)
    }
    scrollToTop()
  }

  async function handleNext() {
    if (!draft || !currentStep || pendingPhotoUploads || saving || submitting) return
    if (isReview) {
      for (let i = 0; i < visibleSteps.length - 1; i++) {
        if (!validateStep(visibleSteps[i].id)) {
          setDirection(-1)
          setStepIndex(i)
          scrollToTop()
          return
        }
      }
    }
    if (!validateStep(currentStep.id)) return

    if (isReview) {
      if (secureAddons && (checkingAddon || addonCheckFailed)) {
        toast.error(t("无法核实加项付款，请刷新后重试。", "Could not verify add-on payments. Refresh and try again."))
        return
      }
      if (!priorAuthorizationVideo &&
        (!consents.acceptSchedule1 || !consents.typedSignature.trim() || !draft.rawMaterials.authorizationVideo)) {
        setDirection(-1)
        setStepIndex(0)
        setFieldErrors({ authorizationVideo: t("请先确认授权、签名并录制授权视频。", "Please confirm authorization, sign, and record your authorization video first.") })
        toast.error(t("请先完成授权确认。", "Please complete the authorization first."))
        scrollToTop()
        return
      }
      setSubmitting(true)
      try {
        await saveProjectDraft(draft.id, {
          ...draft,
          addonDueCents: dueTodayCents,
          currentStep: visibleSteps.length,
        })

        // Paid add-ons gate: redirect to Stripe Checkout when live, or simulate in local demo
        if (needsAddonPayment) {
          const addonLineItems: { name: string; price: number }[] = []
          if (extraTimeFee > 0) {
            addonLineItems.push({
              name: zh
                ? `延长视频时长 (+${extraBlocks * 30} 秒)`
                : `Extra runtime (+${extraBlocks * 30}s)`,
              price: extraTimeFee,
            })
          }
          if (scriptFee > 0) {
            addonLineItems.push({
              name:
                draft.contentSpec.scriptOption === "creative"
                  ? zh
                    ? "深度原创脚本撰写"
                    : "Creative Scriptwriting"
                  : zh
                    ? "专业口播脚本撰写"
                    : "Professional Scriptwriting",
              price: scriptFee,
            })
          }

          if (isLiveSupabase && !authUser?.isDemo) {
            const session = await getSupabaseClient()?.auth.getSession()
            const token = session?.data.session?.access_token
            const resp = await fetch(secureAddons ? "/api/stripe/subscription-addons" : "/api/stripe-preview/session", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({
                planId: "project-addons",
                projectId: draft.id,
                v6ProjectId: draft.id,
                locale: zh ? "zh" : "en",
                addons: addonLineItems,
              }),
            })
            const payload = (await resp.json().catch(() => ({}))) as {
              url?: string
              state?: string
              paidCents?: number
              error?: string
            }
            if (secureAddons && resp.ok && payload.state === "paid" && typeof payload.paidCents === "number") {
              setVerifiedAddonPaidCents(payload.paidCents)
              toast.success(t("加项费用已核实，请再次提交。", "Add-on balance verified. Please submit again."))
              return
            }
            if (resp.ok && payload.url) {
              await saveProjectDraft(draft.id, {
                status: "payment_required",
                addonDueCents: dueTodayCents,
              })
              window.location.assign(payload.url)
              return
            }
            const errMsg = t(
              "加项结算通道暂不可用，请稍后重试或联系客服。",
              "Add-on checkout is temporarily unavailable. Please retry shortly."
            )
            setFieldErrors({ review: errMsg })
            toast.error(errMsg)
            return
          }

          // Local demo mode: record simulated payment and continue smoothly
          const demoPaidId = `demo-addon-${Date.now().toString(36)}`
          patchDraft({
            addonPaymentSessionId: demoPaidId,
            addonDueCents: dueTodayCents,
          })
          await saveProjectDraft(draft.id, {
            addonPaymentSessionId: demoPaidId,
            addonDueCents: dueTodayCents,
          })
          toast.success(
            t(
              `演示模式已模拟完成加项支付 $${dueTodayDollars.toFixed(0)}`,
              `Demo mode: simulated $${dueTodayDollars.toFixed(0)} add-on payment`
            )
          )
        }

        if (needsRegulatedAck && consents.confirmSubmission) {
          markRegulatedProfessionsAccepted(accountAckKey, {
            accountId: authUser?.id || "demo-client",
            accountEmail: data.account.email || authUser?.email || "",
            orderOrProjectRef: draft.id,
            locale: zh ? "zh" : "en",
            checkboxText: REGULATED_PROFESSIONS_ACK_TEXT,
          })
        }

        recordLegalAcceptance({
          flow: "project_submission",
          accountId: authUser?.id || "demo-client",
          accountEmail: data.account.email || authUser?.email || "",
          orderOrProjectRef: draft.id,
          documentNames: [
            "NextGenAvatar Customer Agreement",
            "NextGenAvatar Privacy Policy",
            "Biometric Information Privacy Notice and Retention Policy",
            "Billing, Automatic Renewal, Cancellation and Refund Policy",
            "Notice to Clients in Regulated and Licensed Professions",
          ],
          checkboxesChecked: [
            {
              id: "submit_unified_confirmation",
              text: "Customer Agreement, Privacy Policy, Biometric Notice, Refund Policy, Regulated Professions Notice, runtime/no-revisions & compliance confirmed",
              checked: consents.confirmSubmission,
            },
            {
              id: "optional_part_e_showcase",
              text: SCHEDULE_1_PART_E_SHOWCASE_TEXT,
              checked: consents.publicShowcase,
            },
          ],
          typedSignature:
            consents.typedSignature.trim() ||
            draft.aboutSnapshot.fullName ||
            data.account.name ||
            "Client",
          metadata: {
            estimatedRuntimeSec: draft.contentSpec.durationSeconds,
            extraTimeFeeUsd: extraTimeFee,
          },
          locale: zh ? "zh" : "en",
        })

        const result = await submitProject({
          projectId: draft.id,
          signerName:
            consents.typedSignature.trim() ||
            draft.aboutSnapshot.fullName ||
            data.account.name ||
            "Client",
          consents: [
            {
              consentType: "likeness_voice_processing",
              accepted: true,
            },
            {
              consentType: "digital_avatar_creation",
              accepted: true,
            },
            { consentType: "service_terms", accepted: true },
            { consentType: "future_reuse", accepted: consents.futureReuse },
            {
              consentType: "public_showcase",
              accepted: consents.publicShowcase,
            },
          ],
        })
        if (!result.ok) {
          const msg =
            result.error.includes("insufficient_entitlement")
              ? t(
                  "该视频类型的剩余额度不足，请返回第 2 步购买后再提交。",
                  "You don't have enough credits left for this video style. Return to Step 2 to buy more."
                )
              : result.error.includes("addon_payment_required")
                ? t("加项费用有变化，请刷新并重新确认后再提交。", "Your add-on balance changed. Refresh and review it before submitting.")
                : result.error.includes("refund_review_required")
                  ? t("退款正在核对中，请联系客户支持后继续。", "A refund is under review. Please contact support before continuing.")
                  : t("提交未能完成，请稍后重试。", "We couldn't submit your request. Please try again.")
          setFieldErrors({ review: msg })
          toast.error(msg)
          return
        }
        setSubmittedProject(result.project)
        toast.success(
          t("制作需求已成功提交", "Request submitted for production")
        )
      } catch (error) {
        console.error("[video project] submission failed", error)
        showDraftSaveError()
      } finally {
        setSubmitting(false)
      }
      return
    }

    void goToStepIndex(stepIndex + 1)
  }

  function handleReturnToReview() {
    if (!currentStep) return
    if (!validateStep(currentStep.id)) return
    void goToStepIndex(visibleSteps.length - 1)
  }

  function handleBack() {
    if (returnToReview && !isReview) {
      void goToStepIndex(visibleSteps.length - 1)
      return
    }
    if (stepIndex === 0) {
      void handleSaveAndExit()
      return
    }
    void goToStepIndex(stepIndex - 1)
  }

  function handleJumpToStep(stepKey: string) {
    const idx = visibleSteps.findIndex((s) => s.id === stepKey)
    if (idx < 0) return
    const fromReview = isReview
    if (fromReview) {
      setReturnToReview(true)
      setMaxReachedStepIndex(visibleSteps.length - 1)
    }
    void goToStepIndex(idx, { keepReturnFlag: fromReview })
  }

  function handleStepperChange(nextStepId: string) {
    const idx = visibleSteps.findIndex((s) => s.id === nextStepId)
    if (idx < 0 || idx === stepIndex) return
    if (isTestEnvironment) {
      void goToStepIndex(idx)
      return
    }
    if (idx > maxReachedStepIndex && idx > stepIndex + 1) return
    if (styleStepIndex >= 0 && idx > styleStepIndex && !hasSelectedStyleBalance) {
      toast.error(
        t(
          "所选视频类型暂无可用额度，请先购买或切换有余额的类型。",
          "No balance available for this video style. Choose an available type or buy more."
        )
      )
      return
    }
    if (idx > stepIndex && !validateStep(currentStep.id)) return
    void goToStepIndex(idx)
  }

  async function handleSaveAndExit() {
    if (pendingPhotoUploads || submitting || saving) return
    setSaving(true)
    try {
      await persistCurrent(stepIndex + 1)
      toast.success(t("草稿已保存", "Draft saved"))
      if (onRequestClose) {
        onRequestClose()
      } else {
        void navigate(href("workspace"))
      }
    } catch {
      showDraftSaveError()
    } finally {
      setSaving(false)
    }
  }

  if (initializationFailed) {
    return (
      <div className="grid gap-4 p-6">
        {variant === "dialog" && <DialogTitle>{t("视频草稿", "Video draft")}</DialogTitle>}
        <Alert variant="destructive">
          <AlertDescription>
            {t("暂时无法打开视频草稿。", "Couldn't open the video draft.")}
          </AlertDescription>
        </Alert>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => onRequestClose ? onRequestClose() : void navigate(href("workspace"))}>
            {t("返回工作台", "Back to workspace")}
          </Button>
          <Button onClick={() => {
            initOnceRef.current = false
            setInitializing(true)
            setInitializationFailed(false)
          }}>
            {t("重试", "Retry")}
          </Button>
        </div>
      </div>
    )
  }

  if (initializing || !draft) {
    return (
      <div
        className={
          variant === "dialog"
            ? "relative flex min-h-[380px] items-center justify-center bg-background"
            : "flex min-h-dvh items-center justify-center bg-background"
        }
      >
        {variant === "dialog" && (
          <>
            <DialogHeader className="sr-only">
              <DialogTitle>{t("正在加载视频向导", "Loading video wizard")}</DialogTitle>
              <DialogDescription>
                {t("正在初始化您的视频草稿。", "Initializing your video draft.")}
              </DialogDescription>
            </DialogHeader>
            <DialogClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="absolute top-3 right-3 z-10"
                aria-label={t("关闭弹窗", "Close dialog")}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </DialogClose>
          </>
        )}
        <Spinner className="size-6 text-primary" />
      </div>
    )
  }

  if (submittedProject) {
    const isFirstTime = !submittedProject.usesExistingAvatar
    const confirmationCard = (
      <motion.div
        initial={
          prefersReducedMotion
            ? { opacity: 0 }
            : { opacity: 0, y: 10, scale: 0.98 }
        }
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={v6SpringTransition}
        className="w-full"
      >
        <Card className={variant === "dialog" ? "border-0 shadow-none ring-0" : ""}>
          <CardContent className="flex flex-col items-center gap-5 p-8 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="size-6" aria-hidden="true" />
            </div>
            <div className="flex flex-col items-center gap-2">
              <Badge variant="secondary">
                {t(
                  "已预留 1 条对应权益 · 已进入制作队列",
                  "1 credit reserved · Queued for studio"
                )}
              </Badge>
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                {t("制作需求已提交", "Your request has been submitted.")}
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              {isFirstTime
                ? t(
                    V6_SUBMITTED_FIRST_TIME_NOTICE.zh,
                    V6_SUBMITTED_FIRST_TIME_NOTICE.en
                  )
                : t(
                    "系统已自动关联您的数字人资产，团队将直接开始处理您的视频需求并在关键节点通知您。",
                    "Your confirmed avatar is attached automatically. Our team will begin processing your video and notify you at each milestone."
                  )}
            </p>
            <Separator />
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {onRequestClose ? (
                <Button onClick={onRequestClose}>
                  {t("返回工作台", "Back to Workspace")}
                </Button>
              ) : (
                <Button asChild>
                  <Link to={href("workspace")}>
                    {t("返回工作台", "Back to Workspace")}
                  </Link>
                </Button>
              )}
              {onCreateAnother ? (
                <Button variant="outline" onClick={onCreateAnother}>
                  {t("再创建一条视频", "Create Another Video")}
                </Button>
              ) : (
                <Button variant="outline" asChild>
                  <Link to={href("create")}>
                    {t("再创建一条视频", "Create Another Video")}
                  </Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    )

    if (variant === "dialog") {
      return (
        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center bg-card p-4">
          <DialogHeader className="sr-only">
            <DialogTitle>{t("制作需求已提交", "Request submitted")}</DialogTitle>
            <DialogDescription>
              {t("制作需求已提交进入制作队列。", "Request submitted to production.")}
            </DialogDescription>
          </DialogHeader>
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-3 right-3 z-10"
              aria-label={t("关闭弹窗", "Close dialog")}
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </DialogClose>
          <div className="w-full max-w-lg">{confirmationCard}</div>
        </div>
      )
    }

    return (
      <div className="flex min-h-dvh flex-col bg-background">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card/95 px-4 backdrop-blur-xs sm:px-8">
          <Link to={href("workspace")}>
            <BrandMark />
          </Link>
          <LanguageSwitch />
        </header>
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-12">
          {confirmationCard}
        </main>
      </div>
    )
  }

  const stepContent = (
    <AnimatePresence
      mode="wait"
      initial={false}
      custom={direction}
      onExitComplete={() => {
        if (variant === "dialog") {
          scrollContainerRef.current?.scrollTo({ top: 0, behavior: "auto" })
        }
      }}
    >
      <motion.div
        key={currentStep.id}
        custom={direction}
        variants={prefersReducedMotion ? undefined : v6StepSlideVariants}
        initial={prefersReducedMotion ? { opacity: 0 } : "enter"}
        animate={prefersReducedMotion ? { opacity: 1 } : "center"}
        exit={prefersReducedMotion ? { opacity: 0 } : "exit"}
        transition={
          prefersReducedMotion
            ? { duration: 0.1 }
            : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }
        }
      >
        {currentStep.id === "about" && (
          <StepAboutYou
            projectId={draft.id}
            about={draft.aboutSnapshot}
            onChange={(aboutSnapshot) => patchDraft({ aboutSnapshot })}
            errors={fieldErrors}
            activeAvatar={activeAvatar}
            activeAvatarVoice={activeAvatarVoice}
            usesExistingAvatar={usesExistingAvatar}
            onToggleReuseAvatar={handleToggleReuseAvatar}
            authorizationVideo={draft.rawMaterials.authorizationVideo}
            onAuthorizationVideoChange={(authorizationVideo) =>
              setDraft((current) =>
                current
                  ? {
                      ...current,
                      rawMaterials: {
                        ...current.rawMaterials,
                        authorizationVideo,
                      },
                    }
                  : current
              )
            }
            showAuthorizationSection={!priorAuthorizationVideo}
            consents={consents}
            onConsentsChange={setConsents}
            onUploadActivity={(change) =>
              setPendingPhotoUploads((count) => Math.max(0, count + change))
            }
          />
        )}

        {currentStep.id === "style" && (
          <StepVideoStyle
            projectId={draft.id}
            entitlementType={draft.entitlementType}
            entitlementSummary={entitlementSummary}
            trialStyle={trialStyle}
            entitlementsError={entitlementsError}
            onRetryBalance={() => void refresh()}
            onSelectType={(entitlementType, videoStyle) =>
              patchDraft({
                entitlementType,
                videoStyle,
                isTrial: entitlementType === "trial",
              })
            }
            error={fieldErrors.style}
          />
        )}

        {currentStep.id === "photos" && (
          <StepAppearance
            projectId={draft.id}
            materials={draft.rawMaterials}
            contentSpec={draft.contentSpec}
            onChange={(updateMaterials) => {
              setDraft((current) => current ? {
                ...current,
                rawMaterials: updateMaterials(current.rawMaterials),
              } : current)
              setFieldErrors({})
            }}
            onContentSpecChange={(nextOrUpdater) => {
              setDraft((current) => {
                if (!current) return current
                const contentSpec =
                  typeof nextOrUpdater === "function"
                    ? nextOrUpdater(current.contentSpec)
                    : nextOrUpdater
                return { ...current, contentSpec }
              })
              setFieldErrors({})
            }}
            onUploadActivity={(change) =>
              setPendingPhotoUploads((count) => Math.max(0, count + change))
            }
            error={fieldErrors.photos}
            errors={fieldErrors}
          />
        )}

        {currentStep.id === "voice" && (
          <StepVoice
            projectId={draft.id}
            materials={draft.rawMaterials}
            onChange={(rawMaterials) => patchDraft({ rawMaterials })}
            hasExistingActiveAvatar={Boolean(activeAvatar)}
            error={fieldErrors.voice}
          />
        )}

        {currentStep.id === "content" && (
          <StepVideoContent
            projectId={draft.id}
            entitlementType={draft.entitlementType}
            videoStyle={draft.videoStyle}
            entitlementSummary={entitlementSummary}
            industry={draft.aboutSnapshot.industry}
            about={draft.aboutSnapshot}
            title={draft.title}
            contentSpec={draft.contentSpec}
            onTitleChange={(title) => patchDraft({ title })}
            onChange={(nextOrUpdater) => {
              setDraft((current) => {
                if (!current) return current
                const contentSpec =
                  typeof nextOrUpdater === "function"
                    ? nextOrUpdater(current.contentSpec)
                    : nextOrUpdater
                return { ...current, contentSpec }
              })
              setFieldErrors({})
            }}
            onUploadActivity={(change) =>
              setPendingPhotoUploads((count) => Math.max(0, count + change))
            }
            onEditStyle={() => handleJumpToStep("style")}
            error={fieldErrors.content}
          />
        )}

        {currentStep.id === "branding" && (
          <StepBranding
            projectId={draft.id}
            branding={draft.brandingSpec}
            onChange={(brandingSpec) => patchDraft({ brandingSpec })}
          />
        )}

        {currentStep.id === "review" && (
          <StepFinalReview
            project={draft}
            usesExistingAvatar={usesExistingAvatar}
            hasExistingActiveAvatar={Boolean(activeAvatar)}
            entitlementSummary={entitlementSummary}
            consents={consents}
            onConsentsChange={setConsents}
            onJumpToStep={handleJumpToStep}
            needsRegulatedAck={needsRegulatedAck}
            error={fieldErrors.review}
            briefError={fieldErrors.reviewBrief}
          />
        )}
      </motion.div>
    </AnimatePresence>
  )

  const stepMetaLabel = isReview
    ? t("最终确认", "Final Review")
    : t(
        `步骤 ${stepIndex + 1} / ${visibleSteps.length}`,
        `Step ${stepIndex + 1} / ${visibleSteps.length}`
      )

  const stepperBar = (
    <div className="w-full space-y-2">
      {isTestEnvironment && (
        <p className="text-xs text-muted-foreground">
          {t("测试环境：点击步骤可直接预览，提交时仍需完成所有必填资料。", "Test environment: select any step to preview. All required information is still needed to submit.")}
        </p>
      )}
      <Stepper
        value={currentStep.id}
        onValueChange={handleStepperChange}
        disabled={saving || submitting || pendingPhotoUploads > 0}
        onValidate={(_target, navDir) =>
          isTestEnvironment || navDir === "prev" ? true : validateStep(currentStep.id)
        }
        className="w-full gap-0"
      >
        <StepperList className="flex w-full items-center gap-0">
          {visibleSteps.map((step, idx) => {
            const isFirst = idx === 0
            const isLast = idx === visibleSteps.length - 1
            const displayNumber = idx + 1
            const isCompleted =
              idx < maxReachedStepIndex && idx !== stepIndex
            const isBlockedByBalance =
              styleStepIndex >= 0 &&
              idx > styleStepIndex &&
              !hasSelectedStyleBalance
            const isReachable =
              isTestEnvironment ||
              (!isBlockedByBalance &&
                (idx <= maxReachedStepIndex || idx === stepIndex + 1))

            return (
              <StepperItem
                key={step.id}
                value={step.id}
                completed={isCompleted}
                disabled={!isReachable}
                className={isLast ? "flex-none" : "flex-1"}
              >
                <StepperTrigger
                  aria-label={zh ? step.zh : step.en}
                  className={cn(
                    "gap-1.5 py-0.5 whitespace-nowrap",
                    isFirst && isLast
                      ? "px-0"
                      : isFirst
                        ? "pr-1.5 pl-0"
                        : isLast
                          ? "pr-0 pl-1.5"
                          : "px-1.5"
                  )}
                >
                  <StepperIndicator className="size-5 border text-[0.6875rem] font-mono">
                    {isTestEnvironment || !isCompleted ? displayNumber : undefined}
                  </StepperIndicator>
                  <StepperTitle className="hidden text-[0.6875rem] font-medium whitespace-nowrap md:inline">
                    {zh ? step.shortZh : step.shortEn}
                  </StepperTitle>
                </StepperTrigger>
                {!isLast && <StepperSeparator className="mx-1.5 sm:mx-2" />}
              </StepperItem>
            )
          })}
        </StepperList>
      </Stepper>
    </div>
  )

  const showLeftBackButton =
    variant !== "dialog" || stepIndex > 0 || (returnToReview && !isReview)

  const footerActions = (
    <>
      <div>
        {showLeftBackButton && (
          <Button
            type="button"
            variant="outline"
            onClick={handleBack}
            disabled={submitting}
          >
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            {returnToReview && !isReview
              ? t("取消并返回确认", "Cancel")
              : stepIndex === 0
                ? t("返回工作台", "Back")
                : t("上一步", "Back")}
          </Button>
        )}
      </div>

      <div className="flex items-center gap-2">
        {returnToReview && !isReview ? (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleNext()}
              disabled={
                submitting || saving || pendingPhotoUploads > 0 ||
                (currentStep.id === "style" && !hasSelectedStyleBalance)
              }
            >
              {t("下一步", "Next Step")}
            </Button>
            <Button
              type="button"
              onClick={handleReturnToReview}
              disabled={
                submitting ||
                (currentStep.id === "style" && !hasSelectedStyleBalance)
              }
            >
              <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
              {t("保存并返回最终确认", "Save & Back to Review")}
            </Button>
          </>
        ) : (
          <Button
            type="button"
            onClick={() => void handleNext()}
            disabled={
              submitting ||
              saving ||
              pendingPhotoUploads > 0 ||
              ((currentStep.id === "style" || isReview) &&
                !hasSelectedStyleBalance)
            }
          >
            {submitting && <Spinner data-icon="inline-start" />}
            {isReview
              ? needsAddonPayment
                ? t(
                    `支付 $${dueTodayDollars.toFixed(0)} 并提交（消耗 1 条额度）`,
                    `Pay $${dueTodayDollars.toFixed(0)} & Submit and use 1 credit`
                  )
                : t("提交并消耗 1 条额度", "Submit and use 1 credit")
              : t("继续", "Continue")}
            {!isReview && (
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            )}
          </Button>
        )}
      </div>
    </>
  )

  if (variant === "dialog") {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-clip bg-background">
        <DialogHeader className="shrink-0 gap-3 border-b border-border/80 bg-card px-6 pt-4 pb-3.5 text-left">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <DialogTitle className="text-base leading-none font-semibold text-foreground">
                {zh ? currentStep.zh : currentStep.en}
              </DialogTitle>
              <Badge
                variant="secondary"
                className="font-mono text-[0.6875rem] tabular-nums"
              >
                {stepMetaLabel}
              </Badge>
              {usesExistingAvatar && (
                <Badge variant="outline" className="text-[0.6875rem]">
                  <UserCheck className="size-3" aria-hidden="true" />
                  {t("已复用数字人", "Avatar Reused")}
                </Badge>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={saving || submitting || pendingPhotoUploads > 0}
                onClick={() => void handleSaveAndExit()}
              >
                <Save data-icon="inline-start" aria-hidden="true" />
                {t("保存并退出", "Save & Exit")}
              </Button>
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="-mr-1.5"
                  onClick={() => {
                    if (!pendingPhotoUploads && !submitting && !saving) {
                      void persistCurrent(stepIndex + 1).catch(() => {})
                    }
                  }}
                  aria-label={t("关闭弹窗", "Close dialog")}
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </DialogClose>
            </div>
          </div>
          <div className="w-full">{stepperBar}</div>
          <DialogDescription className="sr-only">
            {t("分步引导填写视频制作需求并提交。", "Guided video creation wizard.")}
          </DialogDescription>
        </DialogHeader>

        <motion.div
          ref={scrollContainerRef}
          initial={false}
          animate={
            prefersReducedMotion ? undefined : { height: dialogBodyHeight }
          }
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-0 overflow-x-hidden overflow-y-auto"
        >
          <div ref={contentInnerRef} className="px-6 pt-5 pb-6">
            {stepContent}
          </div>
        </motion.div>

        <DialogFooter className="mx-0 mb-0 shrink-0 flex-row items-center justify-between rounded-none border-t border-border/80 bg-card px-6 py-3.5 sm:justify-between">
          {footerActions}
        </DialogFooter>
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link to={href("workspace")} className="shrink-0">
              <BrandMark />
            </Link>
            <Separator orientation="vertical" className="hidden h-4 sm:block" />
            <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
              <span className="font-semibold text-foreground">
                {stepMetaLabel}
              </span>
              <span>·</span>
              <span>{zh ? currentStep.zh : currentStep.en}</span>
              {usesExistingAvatar && (
                <Badge variant="secondary" className="text-[0.6875rem]">
                  <UserCheck className="size-3" aria-hidden="true" />
                  {t("已复用数字人", "Avatar Reused")}
                </Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSwitch />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving || submitting || pendingPhotoUploads > 0}
              onClick={() => void handleSaveAndExit()}
            >
              <Save data-icon="inline-start" aria-hidden="true" />
              <span className="hidden sm:inline">
                {t("保存并退出", "Save & Exit")}
              </span>
            </Button>
          </div>
        </div>
        <div className="mx-auto max-w-4xl border-t border-border/50 px-4 py-2.5 sm:px-6">
          {stepperBar}
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-7 pb-28 sm:px-6 sm:py-10">
        {stepContent}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          {footerActions}
        </div>
      </footer>
    </div>
  )
}

export function V6CreateWizardDialog({
  open,
  onOpenChange,
  initialDraftId,
  initialTopicId,
  initialStep,
  forceNewAvatar = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialDraftId?: string | null
  initialTopicId?: string | null
  initialStep?: number | null
  forceNewAvatar?: boolean
}) {
  const [sessionNonce, setSessionNonce] = useState(0)
  const [ignoreInitialDraft, setIgnoreInitialDraft] = useState(false)
  const effectiveDraftId = ignoreInitialDraft ? null : initialDraftId
  const wizardInstanceKey = `${sessionNonce}:${effectiveDraftId ?? "new"}:${initialStep ?? ""}`

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setIgnoreInitialDraft(false)
      setSessionNonce((n) => n + 1)
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
        className="flex max-h-[90dvh] w-full flex-col gap-0 overflow-hidden rounded-2xl border border-border/80 bg-card p-0 shadow-2xl ring-0 sm:max-w-3xl"
      >
        <V6CreateWizardBody
          key={wizardInstanceKey}
          variant="dialog"
          initialDraftId={effectiveDraftId}
          initialTopicId={initialTopicId}
          initialStep={initialStep}
          forceNewAvatar={forceNewAvatar}
          onRequestClose={() => handleOpenChange(false)}
          onCreateAnother={() => {
            setIgnoreInitialDraft(true)
            setSessionNonce((n) => n + 1)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

export function V6CreateWizardPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const draftIdParam = searchParams.get("draft")
  const topicIdParam = searchParams.get("topic")
  const stepParam = searchParams.get("step")
  const addonPaidParam = searchParams.get("addon_paid")
  const forceNewAvatar = searchParams.get("newAvatar") === "1"

  return (
    <V6CreateWizardBody
      variant="page"
      initialDraftId={draftIdParam}
      initialTopicId={topicIdParam}
      initialStep={stepParam ? Number(stepParam) : null}
      addonPaidSessionId={addonPaidParam}
      forceNewAvatar={forceNewAvatar}
      onAddonPaidHandled={() => {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev)
            next.delete("addon_paid")
            return next
          },
          { replace: true }
        )
      }}
      onDraftCreated={(draftId) => {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev)
            next.set("draft", draftId)
            return next
          },
          { replace: true }
        )
      }}
    />
  )
}
