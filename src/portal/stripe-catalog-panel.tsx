import { useCallback, useEffect, useState } from "react"
import { AlertCircle, ExternalLink, RefreshCw } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { appRuntimeEnv } from "@/lib/app-env"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { SubscriptionCatalogPrice } from "../../api/_lib/stripe-catalog"
import { usePortal } from "./demo"

export function StripeCatalogPanel() {
  const { t } = usePortal()
  const [prices, setPrices] = useState<SubscriptionCatalogPrice[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const reload = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const response = await fetch("/api/catalog/subscriptions", { cache: "no-store" })
      if (!response.ok) throw new Error("catalog_unavailable")
      const payload = await response.json() as { prices?: SubscriptionCatalogPrice[] }
      if (!Array.isArray(payload.prices)) throw new Error("invalid_catalog")
      setPrices(payload.prices)
    } catch {
      setPrices([])
      setError(true)
    } finally { setLoading(false) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0)
    return () => window.clearTimeout(timer)
  }, [reload])

  const plans = prices.filter((price) => price.billingMonths > 0)
  const groups = [...new Set(plans.map((p) => `${p.style}:${p.videosPerMonth}`))]
  const formatPrice = (price: SubscriptionCatalogPrice | undefined) => price
    ? `$${(price.amountCents / 100).toFixed(2)}`
    : "—"
  return (
    <Card>
      <CardHeader className="gap-2 sm:grid-cols-[1fr_auto]">
        <div>
          <CardTitle>{t("Stripe 订阅价目表", "Stripe subscription catalog")}</CardTitle>
          <CardDescription className="mt-1">
            {t("从当前环境的 Stripe 实时读取；修改价格请前往 Stripe 商品目录。", "Read from Stripe in this environment. Update prices in your Stripe product catalog.")}
          </CardDescription>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void reload()} disabled={loading}>
            <RefreshCw data-icon="inline-start" aria-hidden="true" />{t("刷新", "Refresh")}
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href="https://dashboard.stripe.com/products" target="_blank" rel="noreferrer">
              <ExternalLink data-icon="inline-start" aria-hidden="true" />Stripe
            </a>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!appRuntimeEnv.subscriptionsEnabled && <Alert>
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{t("新版价格和订阅流程尚未启用；当前客户结算仍使用下方原价目表。", "The new subscription flow is not yet enabled; customer checkout still uses the existing catalog below.")}</AlertDescription>
        </Alert>}
        {error ? (
          <Alert variant="destructive"><AlertTitle>{t("无法读取 Stripe 价目表", "Could not load Stripe catalog")}</AlertTitle><AlertDescription>{t("请检查当前环境的 Stripe 服务端配置后重试。", "Check this environment's Stripe server configuration and retry.")}</AlertDescription></Alert>
        ) : loading ? <p className="text-sm text-muted-foreground">{t("正在读取…", "Loading…")}</p> : prices.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("当前 Stripe 环境尚未配置新版套餐。", "No new subscription prices are configured in this Stripe environment.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead>{t("风格", "Style")}</TableHead><TableHead>{t("每月视频", "Videos / month")}</TableHead><TableHead>{t("月付总额", "Monthly total")}</TableHead><TableHead>{t("季付总额", "Quarterly total")}</TableHead><TableHead>{t("年付总额", "Yearly total")}</TableHead></TableRow></TableHeader>
              <TableBody>{groups.map((key) => {
                const [style, count] = key.split(":")
                const find = (months: number) => plans.find((p) => p.style === style && p.videosPerMonth === Number(count) && p.billingMonths === months)
                return <TableRow key={key}><TableCell>{style === "presenter" ? t("标准版", "Standard") : t("电影版", "Cinematic")}</TableCell><TableCell>{count}</TableCell><TableCell>{formatPrice(find(1))}</TableCell><TableCell>{formatPrice(find(3))}</TableCell><TableCell>{formatPrice(find(12))}</TableCell></TableRow>
              })}</TableBody>
            </Table>
            <p className="mt-3 text-sm text-muted-foreground">{t("一次性体验单", "One-time trial")}: {formatPrice(prices.find((p) => p.billingMonths === 0))}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
