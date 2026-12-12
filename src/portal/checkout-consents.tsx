import { checkoutCopy, FORFEITURE, quoteCopy, type CheckoutConsents } from "../../api/_lib/subscription-disclosures"
import type { SubscriptionCatalogPrice } from "../../api/_lib/stripe-catalog"
import { usePortal } from "./demo"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { LegalDocLink } from "./legal/legal-components"

function linkedAgreement(text: string) {
  return text.split(/(Customer Agreement|Privacy Policy|《客户协议》|《隐私政策》|info@2301pictures\.com)/).map((part, i) => {
    if (part === "info@2301pictures.com") {
      return <a key={i} className="underline underline-offset-2" href={`mailto:${part}`}>{part}</a>
    }
    if (part === "Customer Agreement" || part === "《客户协议》") {
      return <LegalDocLink key={i} to="/terms">{part}</LegalDocLink>
    }
    if (part === "Privacy Policy" || part === "《隐私政策》") {
      return <LegalDocLink key={i} to="/privacy">{part}</LegalDocLink>
    }
    return part
  })
}

export function CheckoutConsentRows({ price, value, onChange, disabled }: {
  price: SubscriptionCatalogPrice | { amountCents: number; quoteCount: number }
  value: CheckoutConsents
  onChange: (value: CheckoutConsents) => void
  disabled: boolean
}) {
  const { locale, t } = usePortal()
  const copy = "quoteCount" in price
    ? quoteCopy(locale, price.amountCents, price.quoteCount)
    : checkoutCopy(locale, price.billingMonths, price.amountCents)
  const forfeiture = FORFEITURE[locale]
  const [before, after] = copy.purchaseDisclosure.split(forfeiture)

  function row(field: keyof CheckoutConsents, title: string, text: string) {
    const id = `sub-checkout-${field}`
    const showPurchase = field === (copy.renewalConsentText ? "autoRenewal" : "agreement")
    const setChecked = (checked: boolean) => onChange({ ...value, [field]: checked })
    return (
      <div className="flex items-start gap-2.5">
        <Checkbox id={id} aria-labelledby={`${id}-label`} className="mt-0.5 shrink-0"
          checked={value[field]} disabled={disabled} onCheckedChange={v => setChecked(v === true)} />
        <Dialog>
          <DialogTrigger id={`${id}-label`} type="button"
            className="cursor-pointer rounded-sm text-left text-xs leading-relaxed underline decoration-border underline-offset-4 hover:decoration-current">
            {copy.labels[field]}
          </DialogTrigger>
          <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="pr-6 leading-snug">{title}</DialogTitle>
            </DialogHeader>
            {showPurchase && (
              <p className="text-sm leading-relaxed">
                {before}{after !== undefined && <><strong>{forfeiture}</strong>{after}</>}
              </p>
            )}
            <DialogDescription className="leading-relaxed text-foreground [overflow-wrap:anywhere]">
              {field === "agreement" ? linkedAgreement(text) : text}
            </DialogDescription>
            <DialogFooter>
              <DialogClose asChild>
                {value[field] || disabled ? (
                  <Button type="button">{t("关闭", "Close")}</Button>
                ) : (
                  <Button type="button" onClick={() => setChecked(true)}>{t("我同意", "I agree")}</Button>
                )}
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-border/80 bg-muted/20 px-3 py-2.5">
      {copy.renewalSummary && (
        <p className="text-xs leading-normal text-muted-foreground">
          {copy.renewalSummary} <strong className="text-foreground">{forfeiture}</strong>
        </p>
      )}
      {row("agreement", t("客户协议与隐私政策", "Customer Agreement and Privacy Policy"), copy.agreementText)}
      {copy.renewalConsentText && row("autoRenewal", t("自动续费与扣款授权", "Automatic renewal and recurring charges"), copy.renewalConsentText)}
      {row("scripts", t("脚本与发布责任", "Script and publishing responsibility"), copy.scriptsText)}
      <LegalDocLink to="/refund-policy" className="self-start text-xs">
        {t("账单与退款政策", "Billing & Refund Policy")}
      </LegalDocLink>
    </div>
  )
}
