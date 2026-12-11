import { Fragment, useEffect, useState, type ReactNode } from "react"
import { Link, useLocation } from "react-router"
import { Download } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Separator } from "@/components/ui/separator"
import { useDemo, usePortal } from "../demo"
import { BackLink, TopBar } from "../layout"
import { recordLegalAcceptance } from "./legal-acceptance-store"
import { LegalMarkdown } from "./legal-markdown"
import { LegalPageLayout } from "./legal-page-layout"
import {
  DOWNLOAD_DISCLOSURE_BANNER,
  DOWNLOAD_DISCLOSURE_CHECKBOX,
  ENGLISH_CONTROLS_NOTICE_ZH,
  LEGAL_CONTACT,
  LEGAL_DOC_BY_SLUG,
  LEGAL_EFFECTIVE_DATE,
  type LegalSlug,
} from "./legal-registry"

function withLocalePrefix(path: string, locale: string): string {
  if (!path.startsWith("/")) return path
  if (
    path === "/en" ||
    path === "/zh" ||
    path.startsWith("/en/") ||
    path.startsWith("/zh/")
  ) {
    return path
  }
  return `/${locale}${path}`
}

export function LegalDocLink({
  to,
  children,
  newTab = true,
  className,
}: {
  to: string
  children: ReactNode
  newTab?: boolean
  className?: string
}) {
  const { locale } = usePortal()
  return (
    <Link
      to={withLocalePrefix(to, locale)}
      target={newTab ? "_blank" : undefined}
      rel={newTab ? "noopener noreferrer" : undefined}
      className={cn(
        "font-medium text-foreground underline decoration-border underline-offset-4 hover:text-primary",
        className
      )}
    >
      {children}
    </Link>
  )
}

/**
 * Checkbox row keeping long prose + inline links flowing naturally as a single paragraph.
 */
export function LegalCheckboxRow({
  id,
  checked,
  onCheckedChange,
  disabled,
  invalid,
  children,
  className,
  labelClassName,
}: {
  id: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
  invalid?: boolean
  children: ReactNode
  className?: string
  labelClassName?: string
}) {
  return (
    <Field
      orientation="horizontal"
      data-invalid={invalid || undefined}
      className={cn("items-start gap-2.5", className)}
    >
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        className="mt-0.5 shrink-0"
      />
      <FieldLabel
        htmlFor={id}
        className={cn(
          "block w-full cursor-pointer text-xs leading-relaxed font-normal text-foreground",
          labelClassName
        )}
      >
        <span className="inline">{children}</span>
      </FieldLabel>
    </Field>
  )
}

const FOOTER_LINKS: ReadonlyArray<{
  labelZh: string
  labelEn: string
  to: string
}> = [
  { labelZh: "客户协议", labelEn: "Terms", to: "/terms" },
  { labelZh: "隐私政策", labelEn: "Privacy", to: "/privacy" },
  { labelZh: "生物识别告知", labelEn: "Biometric Notice", to: "/biometric-privacy" },
  { labelZh: "账单与退款", labelEn: "Billing & Refunds", to: "/refund-policy" },
  { labelZh: "AI 披露", labelEn: "AI Disclosure", to: "/consent" },
  { labelZh: "Cookie", labelEn: "Cookies", to: "/cookies" },
  { labelZh: "全部条款", labelEn: "All Legal", to: "/website-terms" },
]

export function LegalFooter({ className }: { className?: string }) {
  const { zh, locale, t } = usePortal()

  return (
    <footer
      className={cn(
        "border-t border-border bg-card/50 px-4 py-3.5 text-xs text-muted-foreground sm:px-8",
        className
      )}
    >
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <nav
          aria-label={t("法律与合规文档", "Legal documents")}
          className="flex flex-wrap items-center gap-x-2 gap-y-1"
        >
          {FOOTER_LINKS.map((item, idx) => (
            <Fragment key={item.to}>
              {idx > 0 && (
                <span aria-hidden="true" className="text-border">
                  ·
                </span>
              )}
              <Link
                to={withLocalePrefix(item.to, locale)}
                className="transition-colors hover:text-foreground hover:underline hover:underline-offset-4"
              >
                {zh ? item.labelZh : item.labelEn}
              </Link>
            </Fragment>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>2301 Pictures, Inc.</span>
          <a
            href={`mailto:${LEGAL_CONTACT.supportEmail}`}
            className="hover:text-foreground hover:underline hover:underline-offset-4"
          >
            {LEGAL_CONTACT.supportEmail}
          </a>
          <a
            href={`mailto:${LEGAL_CONTACT.supportEmail}?subject=Report%20Misuse%20or%20Withdraw%20Consent`}
            className="font-medium text-foreground underline decoration-border underline-offset-4 hover:text-primary"
          >
            {t("举报或撤回授权", "Report / Withdraw")}
          </a>
        </div>
      </div>
    </footer>
  )
}

export function VideoDownloadDisclosureDialog({
  open,
  onOpenChange,
  videoTitle,
  projectId,
  onConfirmDownload,
}: {
  open: boolean
  onOpenChange: (next: boolean) => void
  videoTitle: string
  projectId: string
  onConfirmDownload: () => void | Promise<void>
}) {
  const { t, zh, locale } = usePortal()
  const { data, authUser } = useDemo()
  const [acknowledged, setAcknowledged] = useState(false)
  const [downloading, setDownloading] = useState(false)

  function handleOpenChange(next: boolean) {
    if (!next) {
      setAcknowledged(false)
      setDownloading(false)
    }
    onOpenChange(next)
  }

  async function handleConfirm() {
    if (!acknowledged || downloading) return
    setDownloading(true)
    try {
      recordLegalAcceptance({
        flow: "video_download",
        accountId: authUser?.id || "demo-client",
        accountEmail: data.account.email || authUser?.email || "",
        orderOrProjectRef: projectId,
        documentNames: [
          "AI Content Disclosure Policy and Posting Guide",
          "NextGenAvatar Customer Agreement",
        ],
        checkboxesChecked: [
          {
            id: "download_disclosure_06_2_5",
            text: DOWNLOAD_DISCLOSURE_CHECKBOX.en,
            checked: true,
          },
        ],
        metadata: { videoTitle },
        locale,
      })
      await onConfirmDownload()
      handleOpenChange(false)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">
            {t("发布前 AI 披露确认", "AI Disclosure Before Download")}
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            {zh ? DOWNLOAD_DISCLOSURE_BANNER.zh : DOWNLOAD_DISCLOSURE_BANNER.en}{" "}
            <LegalDocLink to="/consent">
              {t("AI 披露政策", "AI Disclosure Policy")}
            </LegalDocLink>
          </DialogDescription>
        </DialogHeader>

        <LegalCheckboxRow
          id="download-disclosure-checkbox"
          checked={acknowledged}
          onCheckedChange={setAcknowledged}
          className="rounded-lg border border-border bg-muted/20 px-3 py-2.5"
        >
          {zh ? DOWNLOAD_DISCLOSURE_CHECKBOX.zh : DOWNLOAD_DISCLOSURE_CHECKBOX.en}
        </LegalCheckboxRow>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={downloading}
          >
            {t("取消", "Cancel")}
          </Button>
          <Button
            type="button"
            disabled={!acknowledged || downloading}
            onClick={() => void handleConfirm()}
          >
            <Download data-icon="inline-start" aria-hidden="true" />
            {downloading ? t("准备下载…", "Downloading…") : t("下载", "Download")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Ready-made legal reader built on the @tentui/legal-page-01 layout pattern.
 * When `slug` is omitted, reads the active legal slug from the current route so
 * a parent route shell keeps TopBar, sidebar, and LegalFooter mounted without flashing.
 */
export function LegalDocumentPage({ slug: propSlug }: { slug?: LegalSlug }) {
  const { pathname, hash } = useLocation()
  const { href, t, zh } = usePortal()

  const slug: LegalSlug = (() => {
    if (propSlug) return propSlug
    const tail = pathname.split("/").filter(Boolean).pop() ?? "terms"
    return (tail in LEGAL_DOC_BY_SLUG ? tail : "terms") as LegalSlug
  })()

  const doc = LEGAL_DOC_BY_SLUG[slug]

  useEffect(() => {
    document.title = `${zh ? doc.shortTitleZh : doc.title} · NextGenAvatar`
  }, [doc.title, doc.shortTitleZh, zh])

  useEffect(() => {
    if (!hash) {
      if (window.scrollY > 80) {
        window.scrollTo({ top: 0, behavior: "smooth" })
      }
      return
    }
    const targetId = hash.replace(/^#/, "")
    const timer = window.setTimeout(() => {
      const el = document.getElementById(targetId)
      if (el) {
        window.scrollTo({
          top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 76),
          behavior: "smooth",
        })
      }
    }, 100)
    return () => window.clearTimeout(timer)
  }, [hash, slug])

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <TopBar title={zh ? doc.shortTitleZh : doc.shortTitle}>
        <BackLink to={href("auth")}>{t("返回平台", "Back to portal")}</BackLink>
      </TopBar>

      <LegalPageLayout activeSlug={slug}>
        <article className="max-w-2xl">
          <header className="flex flex-col gap-2 pb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {zh ? doc.shortTitleZh : doc.title}
            </h1>
            <p className="text-xs text-muted-foreground">
              {t(`生效日期：${LEGAL_EFFECTIVE_DATE}`, `Effective ${LEGAL_EFFECTIVE_DATE}`)}
              {zh ? ` · ${ENGLISH_CONTROLS_NOTICE_ZH}` : ""}
            </p>
            {slug === "consent" && (
              <p className="text-xs text-muted-foreground">
                <a
                  href={`mailto:${LEGAL_CONTACT.supportEmail}?subject=Report%20Misuse%20or%20Withdraw%20Consent`}
                  className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
                >
                  {t("举报滥用或撤回授权", "Report misuse or withdraw consent")}
                </a>
              </p>
            )}
          </header>

          <LegalMarkdown
            markdown={doc.markdown}
            currentPath={doc.path}
            hideTitle
          />

          <Separator className="my-8" />

          <section aria-labelledby="legal-contact" className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            <h2 id="legal-contact" className="text-sm font-semibold text-foreground">
              {t("联系方式", "Contact")}
            </h2>
            <p>
              {LEGAL_CONTACT.company} · {LEGAL_CONTACT.address} · {LEGAL_CONTACT.phone} ·{" "}
              <a
                href={`mailto:${LEGAL_CONTACT.supportEmail}`}
                className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                {LEGAL_CONTACT.supportEmail}
              </a>{" "}
              ·{" "}
              <a
                href={`mailto:${LEGAL_CONTACT.legalEmail}`}
                className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                {LEGAL_CONTACT.legalEmail}
              </a>
            </p>
          </section>
        </article>
      </LegalPageLayout>

      <LegalFooter />
    </div>
  )
}
