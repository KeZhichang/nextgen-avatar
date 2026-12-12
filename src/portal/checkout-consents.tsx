import { checkoutCopy, FORFEITURE, quoteCopy, type CheckoutConsents } from "../../api/_lib/subscription-disclosures"
import type { SubscriptionCatalogPrice } from "../../api/_lib/stripe-catalog"
import { usePortal } from "./demo"
import { LegalCheckboxRow, LegalDocLink } from "./legal/legal-components"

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

  function row(field: keyof CheckoutConsents, text: string) {
    return (
      <LegalCheckboxRow
        id={`sub-checkout-${field}`}
        checked={value[field]}
        disabled={disabled}
        onCheckedChange={checked => onChange({ ...value, [field]: checked })}
        labelClassName="leading-normal [overflow-wrap:anywhere]"
      >
        {field === "agreement" ? linkedAgreement(text) : text}
      </LegalCheckboxRow>
    )
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-border/80 bg-muted/20 px-3 py-2.5">
      {row("agreement", copy.agreementText)}
      <p className="text-xs leading-normal text-muted-foreground">
        {before}{after !== undefined && <><strong className="text-foreground">{forfeiture}</strong>{after}</>}
      </p>
      {copy.renewalConsentText && row("autoRenewal", copy.renewalConsentText)}
      {row("scripts", copy.scriptsText)}
      <LegalDocLink to="/refund-policy" className="self-start text-xs">
        {t("账单与退款政策", "Billing & Refund Policy")}
      </LegalDocLink>
    </div>
  )
}
