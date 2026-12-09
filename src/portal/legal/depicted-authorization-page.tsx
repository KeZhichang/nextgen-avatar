import { useState } from "react"
import { useParams } from "react-router"
import { CheckCircle2, Lock, ShieldAlert, UserCheck } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { usePortal } from "../demo"
import { BackLink, TopBar } from "../layout"
import { AuthorizationVideoSection } from "../v6-create-steps"
import type { UploadedMediaRef } from "../v6-types"
import {
  getAuthorizationLinkByToken,
  recordLegalAcceptance,
  updateAuthorizationLink,
  type DepictedAuthorizationLink,
} from "./legal-acceptance-store"
import {
  LegalCheckboxRow,
  LegalDocLink,
  LegalFooter,
} from "./legal-components"

const STATUS_BADGES: Record<
  DepictedAuthorizationLink["status"],
  { zh: string; en: string }
> = {
  sent: { zh: "待本人签署", en: "Awaiting signature" },
  signed: { zh: "待录制授权视频", en: "Record consent video" },
  video_recorded: { zh: "已完成授权", en: "Completed" },
  under_review: { zh: "团队核查中", en: "Under review" },
  active: { zh: "已激活", en: "Active" },
}

export function DepictedAuthorizationPage() {
  const { token = "" } = useParams()
  const { t, zh, href, locale } = usePortal()
  const [linkRecord, setLinkRecord] = useState<DepictedAuthorizationLink | undefined>(
    () => getAuthorizationLinkByToken(token)
  )
  const [accepted, setAccepted] = useState(false)
  const [typedSignature, setTypedSignature] = useState(
    () => linkRecord?.typedSignature || linkRecord?.depictedName || ""
  )
  const [consentVideo, setConsentVideo] = useState<UploadedMediaRef | null>(null)
  const [formError, setFormError] = useState("")

  if (!linkRecord) {
    return (
      <div className="flex min-h-dvh flex-col bg-background text-foreground">
        <TopBar title={t("出镜人授权", "Depicted Person Authorization")}>
          <BackLink to={href("auth")}>{t("返回平台", "Back to portal")}</BackLink>
        </TopBar>
        <main className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center px-4 py-12">
          <Card className="w-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldAlert className="size-4 text-amber-600" aria-hidden="true" />
                {t("授权链接无效或已过期", "Authorization link not found")}
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                {t(
                  "请联系购买方重新生成授权链接，或联系 support@nextgenavatar.com。",
                  "Please ask the client for a new link or contact support@nextgenavatar.com."
                )}
              </p>
            </CardHeader>
          </Card>
        </main>
        <LegalFooter />
      </div>
    )
  }

  const isCompleted =
    linkRecord.status === "video_recorded" ||
    linkRecord.status === "under_review" ||
    linkRecord.status === "active"

  function handleSignSchedule1() {
    if (!linkRecord) return
    setFormError("")
    if (!accepted) {
      const msg = t(
        "请先勾选同意授权协议与隐私告知。",
        "Please check the authorization box before signing."
      )
      setFormError(msg)
      toast.error(msg)
      return
    }
    if (!typedSignature.trim()) {
      const msg = t(
        "请输入法定全名作为电子签名。",
        "Please type your full legal name."
      )
      setFormError(msg)
      toast.error(msg)
      return
    }

    const updated = updateAuthorizationLink(linkRecord.token, {
      status: "signed",
      signedAt: new Date().toISOString(),
      typedSignature: typedSignature.trim(),
      showcaseOptIn: false,
    })
    if (updated) setLinkRecord(updated)

    recordLegalAcceptance({
      flow: "depicted_authorization",
      accountId: `depicted:${linkRecord.token}`,
      accountEmail: linkRecord.depictedEmail,
      orderOrProjectRef: linkRecord.orderOrProjectRef,
      documentNames: [
        "NextGenAvatar Customer Agreement (Schedule 1)",
        "Biometric Information Privacy Notice and Retention Policy",
      ],
      checkboxesChecked: [
        {
          id: "depicted_unified_authorization",
          text: "Schedule 1 Likeness, Voice & Biometric Authorization and Biometric Privacy Notice",
          checked: true,
        },
      ],
      typedSignature: typedSignature.trim(),
      metadata: {
        clientName: linkRecord.clientName,
        token: linkRecord.token,
      },
      locale,
    })

    toast.success(
      t(
        "电子签名已保存，请继续完成下方授权视频录制。",
        "Signed. Please record your Consent Video below."
      )
    )
  }

  function handleConsentVideoChange(next: UploadedMediaRef | null) {
    setConsentVideo(next)
    if (!linkRecord || !next) return
    const updated = updateAuthorizationLink(linkRecord.token, {
      status: "video_recorded",
      videoRecordedAt: new Date().toISOString(),
      consentVideoName: next.name,
      consentVideoFileId: next.fileId,
    })
    if (updated) {
      setLinkRecord(updated)
      toast.success(
        t(
          "授权完成，客户现可继续上传素材。",
          "Consent Video recorded. The client can now upload materials."
        )
      )
    }
  }

  const statusMeta = STATUS_BADGES[linkRecord.status]

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <TopBar title={t("出镜人授权", "Depicted Person Authorization")} />

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {t("肖像、声音与生物识别授权", "Likeness & Biometric Authorization")}
            </h1>
            <p className="text-xs text-muted-foreground">
              {t("出镜人：", "Depicted: ")}
              {linkRecord.depictedName} · {t("购买客户：", "Client: ")}
              {linkRecord.clientName || linkRecord.clientEmail}
            </p>
          </div>
          <Badge variant={isCompleted ? "default" : "secondary"}>
            {zh ? statusMeta.zh : statusMeta.en}
          </Badge>
        </div>

        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-sm font-semibold">
              {t("本人确认与电子签名", "Authorization & Signature")}
            </CardTitle>
          </CardHeader>

          <CardContent className="flex flex-col gap-3.5 pt-4">
            <FieldGroup className="gap-3">
              <LegalCheckboxRow
                id="depicted-unified-consent"
                checked={accepted}
                disabled={linkRecord.status !== "sent"}
                onCheckedChange={setAccepted}
                className="rounded-lg border border-border/80 bg-muted/20 px-3 py-2.5"
              >
                {zh ? (
                  <>
                    本人作为出镜人，同意{" "}
                    <LegalDocLink to="/terms#schedule-1">
                      《肖像、声音与生物识别授权》
                    </LegalDocLink>{" "}
                    与{" "}
                    <LegalDocLink to="/biometric-privacy">
                      《生物识别隐私告知》
                    </LegalDocLink>
                    。
                  </>
                ) : (
                  <>
                    I agree to the{" "}
                    <LegalDocLink to="/terms#schedule-1">
                      Likeness &amp; Biometric Authorization
                    </LegalDocLink>{" "}
                    and{" "}
                    <LegalDocLink to="/biometric-privacy">
                      Biometric Privacy Notice
                    </LegalDocLink>
                    .
                  </>
                )}
              </LegalCheckboxRow>

              <Field>
                <FieldLabel htmlFor="depicted-typed-signature" className="text-xs">
                  {t("电子签名（法定全名）*", "Electronic signature (full legal name) *")}
                </FieldLabel>
                <Input
                  id="depicted-typed-signature"
                  value={typedSignature}
                  disabled={linkRecord.status !== "sent"}
                  onChange={(e) => setTypedSignature(e.target.value)}
                  placeholder={t("输入法定全名", "Full legal name")}
                />
              </Field>

              {formError && <FieldError>{formError}</FieldError>}

              {linkRecord.status === "sent" ? (
                <Button type="button" onClick={handleSignSchedule1}>
                  <UserCheck data-icon="inline-start" aria-hidden="true" />
                  {t("签署并解锁授权视频录制", "Sign & Unlock Consent Video")}
                </Button>
              ) : (
                <Alert className="border-emerald-200 bg-emerald-50/70 text-emerald-950">
                  <CheckCircle2 className="text-emerald-600" aria-hidden="true" />
                  <AlertTitle className="text-xs text-emerald-950">
                    {t(
                      `已由 ${linkRecord.typedSignature} 签署`,
                      `Signed by ${linkRecord.typedSignature}`
                    )}
                  </AlertTitle>
                </Alert>
              )}
            </FieldGroup>
          </CardContent>
        </Card>

        {linkRecord.status === "sent" ? (
          <Alert>
            <Lock aria-hidden="true" />
            <AlertDescription className="text-xs">
              {t(
                "请先完成上方签署，再录制授权视频。",
                "Complete the signature above to unlock the Consent Video step."
              )}
            </AlertDescription>
          </Alert>
        ) : (
          <AuthorizationVideoSection
            projectId={`auth-${linkRecord.token}`}
            legalName={linkRecord.typedSignature || linkRecord.depictedName}
            clientName={linkRecord.clientName || linkRecord.clientEmail}
            authorizationVideo={consentVideo}
            onChange={handleConsentVideoChange}
          />
        )}

        {isCompleted && (
          <Alert className="border-emerald-200 bg-emerald-50/70 text-emerald-950">
            <CheckCircle2 className="text-emerald-600" aria-hidden="true" />
            <AlertTitle className="text-xs text-emerald-950">
              {t("授权流程已完成，客户可继续上传照片与声音素材。", "Authorization complete.")}
            </AlertTitle>
          </Alert>
        )}
      </main>

      <LegalFooter />
    </div>
  )
}
