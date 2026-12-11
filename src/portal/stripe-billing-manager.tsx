import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { getSupabaseClient } from "@/lib/supabase"
import { usePortal } from "./demo"

export function StripeBillingManager() {
  const { t } = usePortal()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function openPortal() {
    setError(false); setBusy(true)
    try {
      const session = await getSupabaseClient()?.auth.getSession()
      const token = session?.data.session?.access_token
      if (!token) throw new Error("sign_in_required")
      const response = await fetch("/api/stripe/subscription-portal", { method: "POST", headers: { Authorization: `Bearer ${token}` } })
      const data = await response.json() as { url?: string }
      if (!response.ok || !data.url) throw new Error("portal_unavailable")
      window.location.assign(data.url)
    } catch { setError(true) } finally { setBusy(false) }
  }
  return <Card size="sm"><CardContent className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6"><div><p className="font-medium">{t("订阅与账单管理", "Subscription and billing")}</p><p className="text-xs text-muted-foreground">{t("通过 Stripe 管理续费、付款方式和账单。", "Manage renewal, payment methods, and invoices through Stripe.")}</p>{error && <p role="alert" className="mt-2 text-sm text-destructive">{t("暂时无法打开账单管理，请稍后重试或联系支持。", "Billing is unavailable. Please try again later or contact support.")}</p>}</div><Button variant="outline" onClick={() => void openPortal()} disabled={busy}>{busy ? t("正在打开…", "Opening…") : t("管理订阅", "Manage subscription")}</Button></CardContent></Card>
}
