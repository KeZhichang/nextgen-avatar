import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { Link } from "react-router"
import { LayoutGroup, motion, useReducedMotion } from "motion/react"
import {
  ArrowUpRight,
  Building2,
  FileAudio,
  Film,
  Layers,
  Search,
  UserCheck,
  Video,
} from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Spinner } from "@/components/ui/spinner"
import { getSupabaseClient } from "@/lib/supabase"
import { appRuntimeEnv } from "@/lib/app-env"
import { V6RefundReview } from "./v6-refund-review"
import {
  formatDollars,
  useDemo,
  usePortal,
  useTeamAuth,
  type Order,
} from "./demo"
import { resolveFileSource } from "./files"
import { DataPagination, FadeTransition, OrderIdLabel } from "./layout"
import { summarizeEntitlementBuckets } from "./v6-entitlements"
import { V6ProjectStatusBadge } from "./v6-project-detail"
import { useV6Studio } from "./v6-store"
import { V6AuthorizationReview } from "./v6-authorization-review"
import {
  LEDGER_EVENT_LABELS,
  VIDEO_CREDIT_TYPES,
  v6SpringTransition,
  type EntitlementBucket,
  type EntitlementType,
  type EntitlementSummaryMap,
  type VideoCreditType,
} from "./v6-types"

function isDirectUrl(value: string | undefined | null): boolean {
  return Boolean(
    value &&
      (value.startsWith("data:") ||
        value.startsWith("http://") ||
        value.startsWith("https://") ||
        value.startsWith("blob:") ||
        value.startsWith("/"))
  )
}

function formatDateTime(iso: string | null | undefined, zh: boolean): string {
  if (!iso) return "—"
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return iso
  const d = new Date(ts)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  const hh = String(d.getHours()).padStart(2, "0")
  const mi = String(d.getMinutes()).padStart(2, "0")
  return zh ? `${yyyy}/${mm}/${dd} ${hh}:${mi}` : `${yyyy}-${mm}-${dd} ${hh}:${mi}`
}

function ResolvedPortrait({
  fileId,
  alt,
  className,
}: {
  fileId: string
  alt: string
  className?: string
}) {
  const [resolved, setResolved] = useState<{ fileId: string; url: string } | null>(
    null
  )

  useEffect(() => {
    if (!fileId || isDirectUrl(fileId)) return
    let active = true
    let revoke: (() => void) | undefined
    void resolveFileSource(fileId).then((res) => {
      if (!active) {
        res?.revoke?.()
        return
      }
      if (res?.url) {
        revoke = res.revoke
        setResolved({ fileId, url: res.url })
      }
    })
    return () => {
      active = false
      revoke?.()
    }
  }, [fileId])

  const src = isDirectUrl(fileId)
    ? fileId
    : resolved?.fileId === fileId
      ? resolved.url
      : null

  if (!src) {
    return <div className={cn("animate-pulse bg-muted", className)} />
  }
  return <img src={src} alt={alt} className={className} />
}

const ENTITLEMENT_LABELS: Record<
  EntitlementType,
  { zh: string; en: string }
> = {
  presenter: { zh: "AI 标准版口播", en: "AI Presenter" },
  cinematic: { zh: "AI 电影级口播", en: "AI Cinematic" },
  trial: { zh: "尝鲜体验视频", en: "Trial Video" },
  script_professional: { zh: "专业口播脚本", en: "Pro Scriptwriting" },
  script_creative: { zh: "深度原创脚本", en: "Creative Scriptwriting" },
}

type UnifiedClientRecord = {
  id: string
  name: string
  email: string
  company: string
  avatarUrl?: string
  industry?: string
}

type VideoCreditBalance = {
  source_order_id: string | null
  entitlement_type: VideoCreditType
  available_qty: number
}

function ClientCreditAdjustment({
  client,
  summary,
  buckets,
  orders,
  live,
}: {
  client: UnifiedClientRecord
  summary: EntitlementSummaryMap
  buckets: EntitlementBucket[]
  orders: Order[]
  live: boolean
}) {
  const { t, zh } = usePortal()
  const { adminGrantOrAdjustEntitlement } = useV6Studio()
  const [mode, setMode] = useState<"gift" | "order">("gift")
  const [order, setOrder] = useState("")
  const [type, setType] = useState<VideoCreditType>("presenter")
  const [quantity, setQuantity] = useState("")
  const [note, setNote] = useState("")
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const requestId = useRef<string | null>(null)
  const reviewButton = useRef<HTMLButtonElement>(null)
  const [previewedAt] = useState(() => Date.now())
  const [balanceRevision, setBalanceRevision] = useState(0)
  const [balance, setBalance] = useState<{
    revision: number
    values: VideoCreditBalance[] | null
  }>()

  useEffect(() => {
    if (!live) return
    const sb = getSupabaseClient()
    let active = true
    async function readBalance() {
      try {
        const result = await sb?.rpc("get_client_video_credit_balances", { p_user_id: client.id })
        if (active && result && !result.error) {
          setBalance({ revision: balanceRevision, values: result.data })
          return
        }
      } catch {
        // A failed read leaves the adjustment disabled until the balance is reloaded.
      }
      if (active) setBalance({ revision: balanceRevision, values: null })
    }
    void readBalance()
    return () => { active = false }
  }, [balanceRevision, client.id, live])

  const loading = live && balance?.revision !== balanceRevision
  const balanceError = live && balance?.revision === balanceRevision && balance.values === null
  const balances = useMemo(() => {
    if (live) return balance?.values ?? []
    const grouped: VideoCreditBalance[] = VIDEO_CREDIT_TYPES.map((entitlement_type) => ({
      source_order_id: null,
      entitlement_type,
      available_qty: summary[entitlement_type].available,
    }))
    for (const bucket of buckets) {
      const entitlementType = bucket.entitlementType
      if (!bucket.sourceOrderId || (entitlementType !== "presenter" && entitlementType !== "cinematic") ||
        Date.parse(bucket.effectiveAt) > previewedAt || (bucket.expiresAt && Date.parse(bucket.expiresAt) <= previewedAt)) continue
      const existing = grouped.find((row) => row.source_order_id === bucket.sourceOrderId && row.entitlement_type === entitlementType)
      if (existing) existing.available_qty += bucket.availableQty
      else grouped.push({ source_order_id: bucket.sourceOrderId, entitlement_type: entitlementType, available_qty: bucket.availableQty })
    }
    return grouped
  }, [balance, buckets, live, previewedAt, summary])
  const orderIds = [...new Set(balances.flatMap((row) => row.source_order_id ? [row.source_order_id] : []))]
  const orderTitles = new Map(orders.map((item) => [item.id, zh ? item.zh : item.en]))
  const orderId = mode === "order" ? order : null
  const selectedBalance = balances.find((row) => row.source_order_id === orderId && row.entitlement_type === type)
  const available = selectedBalance?.available_qty ?? 0
  const hasOrderScope = mode === "gift" || Boolean(selectedBalance)
  const delta = Number(quantity)
  const typeLabel = zh ? ENTITLEMENT_LABELS[type].zh : ENTITLEMENT_LABELS[type].en
  const validDelta = Number.isInteger(delta) && delta !== 0 && delta >= (mode === "gift" ? 1 : -2147483648) && delta <= 2147483647
  const insufficient = validDelta && available + delta < 0
  const canReview = hasOrderScope && validDelta && !insufficient && Boolean(note.trim()) && !loading && !balanceError

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canReview) return
    requestId.current ??= crypto.randomUUID()
    setOpen(true)
  }

  async function apply() {
    if (busyRef.current || !requestId.current) return
    busyRef.current = true
    setBusy(true)
    try {
      const result = await adminGrantOrAdjustEntitlement({
        userId: client.id,
        entitlementType: type,
        orderId,
        delta,
        note: note.trim(),
        requestId: requestId.current,
      })
      if (result.ok) {
        setBalanceRevision((value) => value + 1)
        requestId.current = null
        setOpen(false)
        setQuantity("")
        setNote("")
        toast.success(t("客户额度已更新，变动已记入流水。", "Credit balance updated and recorded."))
      } else if (result.error === "insufficient_entitlement") {
        setBalanceRevision((value) => value + 1)
        setOpen(false)
        toast.error(t("该订单的可用额度不足，请核对余额后再调整。", "This order has insufficient available credits."))
      } else if (["adjustment_order_not_found", "adjustment_order_not_eligible"].includes(result.error)) {
        setBalanceRevision((value) => value + 1)
        setOpen(false)
        toast.error(t("该订单已无法调整，请重新选择。", "This order can no longer be adjusted. Select another order."))
      } else {
        toast.error(t("暂未能确认调账结果，请在此重试。", "The adjustment could not be confirmed. Retry here."))
      }
    } catch {
      toast.error(t("暂未能确认调账结果，请在此重试。", "The adjustment could not be confirmed. Retry here."))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="client-adjustment-title" className="flex flex-col gap-3 rounded-xl border border-border bg-muted/20 p-4">
      <h3 id="client-adjustment-title" className="text-sm font-semibold">
        {t("调整客户额度", "Adjust customer credits")}
      </h3>
      <form onSubmit={review} className="flex flex-col gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label={t("调整方式", "Adjustment method")}
          value={mode}
          onValueChange={(value) => {
            if (value !== "order" && value !== "gift") return
            setMode(value)
            setOrder("")
            setType("presenter")
            setQuantity("")
            requestId.current = null
          }}
        >
          <ToggleGroupItem value="gift">{t("赠送额度", "Gift credits")}</ToggleGroupItem>
          <ToggleGroupItem value="order">{t("按订单调整", "Adjust an order")}</ToggleGroupItem>
        </ToggleGroup>
        <FieldGroup className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
          {mode === "order" && (
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="client-adjustment-order">{t("来源订单", "Source order")}</FieldLabel>
              <Select value={order} onValueChange={(value) => {
                setOrder(value)
                const first = balances.find((row) => row.source_order_id === value)
                if (first) setType(first.entitlement_type)
                requestId.current = null
              }} disabled={orderIds.length === 0}>
                <SelectTrigger id="client-adjustment-order" className="w-full">
                  <SelectValue placeholder={orderIds.length > 0
                    ? t("选择要调整的订单", "Select an order")
                    : t("暂无可调整的视频订单", "No eligible video orders")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {orderIds.map((id) => (
                      <SelectItem key={id} value={id}>
                        {id}{orderTitles.get(id) && ` · ${orderTitles.get(id)}`}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="client-adjustment-type">{t("视频类型", "Video type")}</FieldLabel>
            <Select value={type} onValueChange={(value) => {
              if (value !== "presenter" && value !== "cinematic") return
              setType(value)
              requestId.current = null
            }} disabled={mode === "order" && !order}>
              <SelectTrigger id="client-adjustment-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {VIDEO_CREDIT_TYPES.map((key) => (
                    <SelectItem key={key} value={key} disabled={mode === "order" && !balances.some((row) => row.source_order_id === order && row.entitlement_type === key)}>
                      {zh ? ENTITLEMENT_LABELS[key].zh : ENTITLEMENT_LABELS[key].en}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          <Field data-invalid={insufficient || undefined}>
            <FieldLabel htmlFor="client-adjustment-quantity">{mode === "gift" ? t("赠送数量", "Credits to gift") : t("增减数量", "Credit change")}</FieldLabel>
            <InputGroup>
              <InputGroupInput
                id="client-adjustment-quantity"
                type="number"
                step={1}
                min={mode === "gift" ? 1 : -2147483648}
                max={2147483647}
                value={quantity}
                required
                aria-invalid={insufficient || undefined}
                aria-describedby="client-adjustment-balance"
                placeholder={mode === "gift" ? t("例如 1", "e.g. 1") : t("例如 1 或 -1", "e.g. 1 or -1")}
                onChange={(event) => {
                  setQuantity(event.target.value)
                  requestId.current = null
                }}
                className="font-mono"
              />
            </InputGroup>
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="client-adjustment-note">{t("调账原因（必填）", "Reason (required)")}</FieldLabel>
            <InputGroup>
              <InputGroupInput
                id="client-adjustment-note"
                value={note}
                required
                onChange={(event) => {
                  setNote(event.target.value)
                  requestId.current = null
                }}
              />
            </InputGroup>
          </Field>
        </FieldGroup>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p id="client-adjustment-balance" className="text-sm text-muted-foreground">
            {balanceError
              ? t("暂时无法读取额度，请刷新后重试。", "Could not load the balance. Refresh to try again.")
              : loading
                ? t("正在读取可用额度…", "Loading available credits…")
                : hasOrderScope
                  ? insufficient
                    ? t(`本订单仅剩 ${available} 条可用额度。`, `This order has only ${available} credits available.`)
                    : t(`当前可用 ${available} 条`, `${available} credits available`)
                  : t("请选择订单和视频类型。", "Choose an order and video type.")}
          </p>
          <Button ref={reviewButton} type="submit" disabled={!canReview}>
            {t("核对调账", "Review adjustment")}
          </Button>
        </div>
      </form>

      <AlertDialog open={open} onOpenChange={(next) => { if (!busyRef.current) setOpen(next) }}>
        <AlertDialogContent className="sm:max-w-[30rem]" onCloseAutoFocus={(event) => {
          event.preventDefault()
          reviewButton.current?.focus()
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("确认调整客户额度", "Confirm credit adjustment")}</AlertDialogTitle>
            <AlertDialogDescription>
              {client.name}{client.email && ` · ${client.email}`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-1 text-sm break-words">
            <p>{typeLabel} · <span className="font-mono">{delta > 0 ? `+${delta}` : delta}</span></p>
            <p>{orderId ? t(`订单 ${orderId}`, `Order ${orderId}`) : t("赠送到客户账户", "Gifted to the customer account")}</p>
            <p>{t(`可用额度 ${available} → 预计 ${available + delta}`, `Available credits ${available} → estimated ${available + delta}`)}</p>
            <p className="text-muted-foreground">{note.trim()}</p>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("取消", "Cancel")}</AlertDialogCancel>
            <Button type="button" disabled={busy} onClick={() => void apply()}>
              {busy && <Spinner data-icon="inline-start" />}
              {t("确认调账", "Apply adjustment")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

export function V6AdminClientsDirectory() {
  const { t, href, zh } = usePortal()
  const { data, isLiveSupabase, authUser } = useDemo()
  const { can, member } = useTeamAuth()
  const {
    buckets,
    ledger,
    avatars,
    brandProfiles,
    projects,
    consents,
  } = useV6Studio()
  const usingLiveData = isLiveSupabase && !authUser?.isDemo
  const prefersReducedMotion = useReducedMotion()

  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)
  const pageSize = 8
  const [ledgerPage, setLedgerPage] = useState(1)
  const [ledgerPageSize, setLedgerPageSize] = useState(10)
  const [selectedClientId, setSelectedClientId] = useState<string>("")
  const [lightbox, setLightbox] = useState<{
    fileId: string
    label: string
  } | null>(null)

  const clients = useMemo<UnifiedClientRecord[]>(() => {
    const byId = new Map<string, UnifiedClientRecord>()

    for (const c of data.clients) {
      byId.set(c.id, {
        id: c.id,
        name: c.name || c.email || "Client",
        email: c.email || "",
        company: c.company || "",
        avatarUrl: c.avatarUrl,
      })
    }

    for (const proj of projects) {
      const existing = byId.get(proj.clientId)
      const fullName =
        proj.aboutSnapshot.fullName || proj.clientName || existing?.name || "Client"
      const company = proj.aboutSnapshot.company || existing?.company || ""
      byId.set(proj.clientId, {
        id: proj.clientId,
        name: existing?.name || fullName,
        email: existing?.email || "",
        company,
        avatarUrl: existing?.avatarUrl,
        industry: proj.aboutSnapshot.industry || existing?.industry,
      })
    }

    for (const bucket of buckets) {
      if (!byId.has(bucket.userId)) {
        byId.set(bucket.userId, {
          id: bucket.userId,
          name:
            bucket.userId === "demo-client"
              ? data.account.name || "Sarah Lin"
              : bucket.userId.slice(0, 8),
          email:
            bucket.userId === "demo-client" ? data.account.email || "" : "",
          company:
            bucket.userId === "demo-client" ? data.account.company || "" : "",
          avatarUrl:
            bucket.userId === "demo-client" ? data.account.avatarUrl : undefined,
        })
      }
    }

    if (!usingLiveData && byId.size === 0 && data.account.name) {
      byId.set("demo-client", {
        id: "demo-client",
        name: data.account.name,
        email: data.account.email,
        company: data.account.company,
        avatarUrl: data.account.avatarUrl,
      })
    }

    return Array.from(byId.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    )
  }, [buckets, data.account, data.clients, projects, usingLiveData])

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return clients
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q)
    )
  }, [clients, query])

  const activeClient = useMemo(() => {
    return (
      filteredClients.find((c) => c.id === selectedClientId) ??
      filteredClients[0] ??
      clients[0] ??
      null
    )
  }, [clients, filteredClients, selectedClientId])

  const activeClientData = useMemo(() => {
    if (!activeClient) return null
    const clientBuckets = buckets.filter((b) => b.userId === activeClient.id)
    const summary = summarizeEntitlementBuckets(clientBuckets)
    const clientProjects = projects
      .filter((p) => p.clientId === activeClient.id)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    const clientAvatars = avatars
      .filter((a) => a.userId === activeClient.id)
      .sort((a, b) => b.versionNumber - a.versionNumber)
    const clientBrands = brandProfiles.filter(
      (b) => b.userId === activeClient.id
    )
    const clientLedger = ledger
      .filter((l) => l.userId === activeClient.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    const clientOrders = data.orders.filter(
      (o) =>
        o.clientId ? o.clientId === activeClient.id : !usingLiveData && (
          o.client === activeClient.name || (activeClient.email && o.client === activeClient.email)
        )
    )
    const totalSpend = clientOrders.reduce((sum, o) => sum + o.total, 0)
    const totalVideoCredits =
      summary.presenter.available +
      summary.cinematic.available +
      summary.trial.available

    return {
      summary,
      clientBuckets,
      clientProjects,
      clientAvatars,
      clientBrands,
      clientLedger,
      clientOrders,
      totalSpend,
      totalVideoCredits,
    }
  }, [
    activeClient,
    avatars,
    brandProfiles,
    buckets,
    data.orders,
    ledger,
    projects,
    usingLiveData,
  ])

  return (
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(14rem,1fr)_minmax(0,3fr)]">
      {/* Left: Client List */}
      <Card className="min-w-0 gap-0 overflow-hidden py-0 shadow-xs">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <CardTitle className="shrink-0 text-sm font-semibold">
            {t(
              `客户档案 (${filteredClients.length})`,
              `Clients (${filteredClients.length})`
            )}
          </CardTitle>
          <InputGroup className="h-8 w-full bg-muted/40 sm:max-w-44">
            <InputGroupAddon>
              <Search aria-hidden="true" className="size-3.5" />
            </InputGroupAddon>
            <InputGroupInput
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
              placeholder={t("筛选姓名、公司或邮箱…", "Filter clients…")}
              aria-label={t("筛选客户", "Filter clients")}
              className="text-xs"
            />
          </InputGroup>
        </CardHeader>

        <CardContent className="p-0">
          <LayoutGroup id="v6-admin-client-directory">
            <div className="divide-y">
              {filteredClients
                .slice((page - 1) * pageSize, page * pageSize)
                .map((client) => {
                  const summary = summarizeEntitlementBuckets(
                    buckets.filter((b) => b.userId === client.id)
                  )
                  const creditsLeft =
                    summary.presenter.available +
                    summary.cinematic.available +
                    summary.trial.available
                  const projectCount = projects.filter(
                    (p) => p.clientId === client.id
                  ).length
                  const hasReadyAvatar = avatars.some(
                    (a) => a.userId === client.id && a.status === "ready"
                  )
                  const isSelected = activeClient?.id === client.id

                  return (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => {
                        setSelectedClientId(client.id)
                        setLedgerPage(1)
                      }}
                      className={cn(
                        "relative flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-200",
                        !isSelected && "hover:bg-muted/50"
                      )}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="v6-admin-client-row-active"
                          aria-hidden="true"
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : v6SpringTransition
                          }
                          className="pointer-events-none absolute inset-0 z-0 bg-accent/60"
                        >
                          <span className="absolute inset-y-0 left-0 w-0.5 bg-primary" />
                        </motion.span>
                      )}
                      <div className="relative z-10 flex min-w-0 items-center gap-3">
                        <Avatar className="size-9 shrink-0">
                          <AvatarImage
                            src={client.avatarUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                          />
                          <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                            {client.name.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium text-foreground">
                              {client.name}
                            </span>
                            {hasReadyAvatar && (
                              <UserCheck
                                className="size-3.5 shrink-0 text-emerald-600"
                                aria-label={t("已建档数字人", "Avatar ready")}
                              />
                            )}
                          </div>
                          <span className="truncate text-xs text-muted-foreground">
                            {client.company || client.email || "—"}
                          </span>
                        </div>
                      </div>
                      <div className="relative z-10 flex shrink-0 flex-col items-end gap-0.5">
                        <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                          {t(`余 ${creditsLeft} 条`, `${creditsLeft} left`)}
                        </span>
                        <span className="text-[0.6875rem] text-muted-foreground tabular-nums">
                          {t(`${projectCount} 项目`, `${projectCount} proj`)}
                        </span>
                      </div>
                    </button>
                  )
                })}
              {filteredClients.length === 0 && (
                <p className="p-6 text-center text-xs text-muted-foreground">
                  {t("未找到匹配客户", "No matching clients")}
                </p>
              )}
            </div>
          </LayoutGroup>
          <DataPagination
            compact
            page={page}
            pageSize={pageSize}
            total={filteredClients.length}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      {/* Right: Client V6 Detail Card */}
      <Card className="min-w-0 shadow-xs">
        {activeClient && activeClientData ? (
          <FadeTransition key={activeClient.id}>
            <CardContent className="flex flex-col gap-5 p-4 sm:p-6">
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <Avatar className="size-11 shrink-0">
                    <AvatarImage
                      src={activeClient.avatarUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                    />
                    <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
                      {activeClient.name.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-foreground">
                        {activeClient.name}
                      </h2>
                      {activeClient.company && (
                        <Badge variant="secondary" className="text-xs font-normal">
                          <Building2 className="size-3" aria-hidden="true" />
                          {activeClient.company}
                        </Badge>
                      )}
                    </div>
                    <p className="break-all text-xs text-muted-foreground">
                      {activeClient.email || "—"}
                    </p>
                  </div>
                </div>

                <div className="text-left tabular-nums sm:text-right">
                  <div className="font-mono text-sm font-semibold text-emerald-700">
                    {t("累计实付", "Total paid")}{" "}
                    {formatDollars(activeClientData.totalSpend)}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {t(
                      `${activeClientData.clientProjects.length} 个视频项目 · 可用视频额度 ${activeClientData.totalVideoCredits} 条`,
                      `${activeClientData.clientProjects.length} video projects · ${activeClientData.totalVideoCredits} video credits available`
                    )}
                  </div>
                </div>
              </div>

              {/* Typed Balance Strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {(
                  [
                    "presenter",
                    "cinematic",
                    "trial",
                    "script_professional",
                    "script_creative",
                  ] as EntitlementType[]
                ).map((typeKey) => {
                  const slot = activeClientData.summary[typeKey]
                  return (
                    <div
                      key={typeKey}
                      className="flex flex-col gap-1 rounded-xl border border-border/80 bg-muted/25 px-3 py-2.5"
                    >
                      <span className="truncate text-[0.6875rem] text-muted-foreground">
                        {zh
                          ? ENTITLEMENT_LABELS[typeKey].zh
                          : ENTITLEMENT_LABELS[typeKey].en}
                      </span>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-lg font-semibold text-foreground tabular-nums">
                          {slot.available}
                        </span>
                        {slot.reserved > 0 && (
                          <span className="font-mono text-[0.6875rem] text-amber-700 tabular-nums">
                            ({t(`预占 ${slot.reserved}`, `${slot.reserved} res`)})
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Detail Tabs */}
              <Tabs defaultValue="projects" className="flex flex-col gap-4">
                <TabsList className="w-fit">
                  <TabsTrigger value="projects">
                    <Video className="size-3.5" aria-hidden="true" />
                    {t(
                      `视频项目与账单 (${activeClientData.clientProjects.length})`,
                      `Projects & Billing (${activeClientData.clientProjects.length})`
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="assets">
                    <UserCheck className="size-3.5" aria-hidden="true" />
                    {t(
                      `数字人与品牌 (${activeClientData.clientAvatars.length})`,
                      `Avatar & Brand (${activeClientData.clientAvatars.length})`
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="compliance">
                    <Layers aria-hidden="true" />
                    {t("额度管理", "Credits")}
                  </TabsTrigger>
                  <TabsTrigger value="authorization">
                    <UserCheck className="size-3.5" aria-hidden="true" />
                    {t("授权资料", "Authorization")}
                  </TabsTrigger>
                  {appRuntimeEnv.subscriptionsEnabled && <TabsTrigger value="refunds">{t("退款处理", "Refunds")}</TabsTrigger>}
                </TabsList>

                {/* Tab 1: V6 Projects & Billing */}
                <TabsContent value="projects" className="flex flex-col gap-5">
                  <section className="flex flex-col gap-2.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("V6 视频制作项目", "V6 Video Projects")}
                    </h3>
                    {activeClientData.clientProjects.length > 0 ? (
                      <ItemGroup>
                        {activeClientData.clientProjects.map((project) => (
                          <Item key={project.id} variant="outline" className="bg-card">
                            <ItemMedia variant="icon">
                              <Film className="size-4" aria-hidden="true" />
                            </ItemMedia>
                            <ItemContent>
                              <ItemTitle className="flex flex-wrap items-center gap-2">
                                <span className="truncate">
                                  {project.title || t("未命名草稿", "Untitled draft")}
                                </span>
                                <V6ProjectStatusBadge
                                  status={project.status}
                                  zh={zh}
                                  audience="studio"
                                />
                              </ItemTitle>
                              <ItemDescription className="font-mono text-xs tabular-nums">
                                {project.id} ·{" "}
                                {project.entitlementType === "trial"
                                  ? t("尝鲜体验", "Trial")
                                  : project.videoStyle === "cinematic"
                                    ? t("电影版", "Cinematic")
                                    : t("标准版", "Presenter")}{" "}
                                · {project.contentSpec.durationSeconds}s ·{" "}
                                {project.contentSpec.aspectRatio} ·{" "}
                                {formatDateTime(project.updatedAt, zh)}
                              </ItemDescription>
                            </ItemContent>
                            {can("production:work") && (
                              <ItemActions>
                                <Button asChild size="xs" variant="outline">
                                  <Link
                                    to={href("admin-workspace", {
                                      project: project.id,
                                    })}
                                  >
                                    {t("进入制作台", "Open Studio")}
                                    <ArrowUpRight
                                      data-icon="inline-end"
                                      aria-hidden="true"
                                    />
                                  </Link>
                                </Button>
                              </ItemActions>
                            )}
                          </Item>
                        ))}
                      </ItemGroup>
                    ) : (
                      <Empty className="border bg-muted/20 py-8">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <Video aria-hidden="true" />
                          </EmptyMedia>
                          <EmptyTitle>
                            {t("该客户暂未创建视频项目", "No video projects yet")}
                          </EmptyTitle>
                        </EmptyHeader>
                      </Empty>
                    )}
                  </section>

                  <section className="flex flex-col gap-2.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("付款账单记录", "Billing Orders")}
                    </h3>
                    {activeClientData.clientOrders.length > 0 ? (
                      <div className="divide-y overflow-hidden rounded-xl border border-border">
                        {activeClientData.clientOrders.map((order) => (
                          <div
                            key={order.id}
                            className="flex flex-wrap items-center justify-between gap-3 bg-card px-4 py-3 text-sm"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <OrderIdLabel
                                id={order.id}
                                className="shrink-0 text-xs font-semibold text-foreground"
                              />
                              <span className="truncate text-muted-foreground">
                                {zh ? order.zh : order.en}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                                {t(`${order.count} 条`, `${order.count} videos`)}
                              </span>
                              <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                                {formatDollars(order.total)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed px-4 py-5 text-center text-xs text-muted-foreground">
                        {t("暂无历史付款记录", "No billing records yet")}
                      </p>
                    )}
                  </section>
                </TabsContent>

                {/* Tab 2: Confirmed Digital Avatar & Brand Profile */}
                <TabsContent value="assets" className="flex flex-col gap-5">
                  <section className="flex flex-col gap-3">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("数字人资产与三视角定妆照", "Digital Avatar Profiles")}
                    </h3>
                    {activeClientData.clientAvatars.length > 0 ? (
                      <div className="flex flex-col gap-4">
                        {activeClientData.clientAvatars.map((avatar) => {
                          const views: Array<{
                            key: "front" | "side" | "half"
                            label: string
                            img?: { fileId: string; label?: string }
                          }> = [
                            {
                              key: "front",
                              label: t("正面特写", "Front"),
                              img: avatar.confirmedImages.front,
                            },
                            {
                              key: "side",
                              label: t("侧面视角", "Side Profile"),
                              img: avatar.confirmedImages.side,
                            },
                            {
                              key: "half",
                              label: t("半身出镜", "Half-Body"),
                              img: avatar.confirmedImages.half,
                            },
                          ]
                          return (
                            <div
                              key={avatar.id}
                              className="flex flex-col gap-3 rounded-xl border border-border bg-muted/15 p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-foreground">
                                    {avatar.displayName || activeClient.name}
                                  </span>
                                  <Badge variant="outline" className="font-mono text-[0.6875rem]">
                                    v{avatar.versionNumber}
                                  </Badge>
                                  <Badge
                                    variant={
                                      avatar.status === "ready"
                                        ? "default"
                                        : "secondary"
                                    }
                                    className="text-[0.6875rem]"
                                  >
                                    {avatar.status === "ready"
                                      ? t("已定稿可复用", "Ready & Reusable")
                                      : avatar.status}
                                  </Badge>
                                </div>
                                {avatar.confirmedAt && (
                                  <span className="font-mono text-[0.6875rem] text-muted-foreground tabular-nums">
                                    {t("确认于", "Confirmed")}{" "}
                                    {formatDateTime(avatar.confirmedAt, zh)}
                                  </span>
                                )}
                              </div>

                              <div
                                className={cn(
                                  "grid gap-3",
                                  views.filter((v) => v.img?.fileId).length <= 1
                                    ? "max-w-[160px] grid-cols-1"
                                    : "grid-cols-3"
                                )}
                              >
                                {views
                                  .filter((v) => v.img?.fileId)
                                  .map((view) => (
                                    <button
                                      key={view.key}
                                      type="button"
                                      disabled={!view.img?.fileId}
                                      onClick={() => {
                                        if (view.img?.fileId) {
                                          setLightbox({
                                            fileId: view.img.fileId,
                                            label: `${avatar.displayName || activeClient.name} · ${view.label}`,
                                          })
                                        }
                                      }}
                                      className="group flex flex-col gap-1.5 text-left disabled:cursor-default"
                                    >
                                      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg border bg-muted">
                                        {view.img?.fileId ? (
                                          <ResolvedPortrait
                                            fileId={view.img.fileId}
                                            alt={view.label}
                                            className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                                          />
                                        ) : null}
                                      </div>
                                      <span className="text-xs font-medium text-muted-foreground">
                                        {views.filter((v) => v.img?.fileId).length <= 1
                                          ? t("已选定妆照", "Look Photo")
                                          : view.label}
                                      </span>
                                    </button>
                                  ))}
                              </div>

                              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                {avatar.voiceSample && (
                                  <span className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1">
                                    <FileAudio className="size-3.5" aria-hidden="true" />
                                    {avatar.voiceSample.name}
                                    {avatar.voiceSample.durationSec
                                      ? ` (${avatar.voiceSample.durationSec}s)`
                                      : ""}
                                  </span>
                                )}
                                {avatar.appearancePreferences && (
                                  <span className="truncate">
                                    {t("形象偏好：", "Style notes: ")}
                                    {avatar.appearancePreferences}
                                  </span>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <Empty className="border bg-muted/20 py-8">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <UserCheck aria-hidden="true" />
                          </EmptyMedia>
                          <EmptyTitle>
                            {t("暂未建立数字人档案", "No digital avatar yet")}
                          </EmptyTitle>
                          <EmptyDescription>
                            {t(
                              "客户完成首次 6 选 1 定妆照确认后，定稿数字人将自动沉淀在此。",
                              "Once the client confirms their look photo, their reusable avatar appears here."
                            )}
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    )}
                  </section>

                  <section className="flex flex-col gap-2.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("默认品牌名片配置", "Default Brand Profile")}
                    </h3>
                    {activeClientData.clientBrands.length > 0 ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {activeClientData.clientBrands.map((brand) => (
                          <div
                            key={brand.id}
                            className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-foreground">
                                {brand.displayName || brand.label}
                              </span>
                              <Badge variant="outline" className="text-[0.6875rem]">
                                {brand.includeEndingCard
                                  ? t("开启结尾卡", "Ending Card ON")
                                  : t("无结尾卡", "Ending Card OFF")}
                              </Badge>
                            </div>
                            <p className="text-muted-foreground">
                              {[brand.titleOrRole, brand.company]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </p>
                            <div className="flex flex-col gap-0.5 text-muted-foreground">
                              {brand.phone && <span>Tel: {brand.phone}</span>}
                              {brand.publicEmail && (
                                <span>Email: {brand.publicEmail}</span>
                              )}
                              {brand.website && <span>Web: {brand.website}</span>}
                            </div>
                            <div className="flex flex-wrap gap-2 pt-1">
                              <Badge variant="secondary" className="text-[0.6875rem]">
                                {t("默认字幕", "Subtitles")}:{" "}
                                {brand.includeSubtitles ? "ON" : "OFF"}
                              </Badge>
                              {brand.includeLogo && brand.logoFileName && (
                                <Badge variant="secondary" className="text-[0.6875rem]">
                                  Logo: {brand.logoFileName}
                                </Badge>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed px-4 py-5 text-center text-xs text-muted-foreground">
                        {t("客户暂未保存默认品牌名片", "No saved brand profile yet")}
                      </p>
                    )}
                  </section>
                </TabsContent>

                {appRuntimeEnv.subscriptionsEnabled && <TabsContent value="refunds"><V6RefundReview key={activeClient.id} clientId={activeClient.id} /></TabsContent>}
                <TabsContent value="authorization">
                  <V6AuthorizationReview key={activeClient.id} clientId={activeClient.id}
                    projects={activeClientData.clientProjects} consents={consents.filter((c) => c.userId === activeClient.id)}
                    live={usingLiveData} canReview={member?.active === true && member.roleId === "admin" && can("orders:view_all") && (!usingLiveData || member.userId === authUser?.id)} />
                </TabsContent>

                {/* Tab 3: Credits & adjustment history */}
                <TabsContent value="compliance" className="flex flex-col gap-5">
                  {can("team:manage") && can("orders:view_all") && (
                    activeClient.id === selectedClientId && (!usingLiveData || activeClient.id !== "demo-client")
                      ? <ClientCreditAdjustment
                          key={activeClient.id}
                          client={activeClient}
                          summary={activeClientData.summary}
                          buckets={activeClientData.clientBuckets}
                          orders={activeClientData.clientOrders}
                          live={usingLiveData}
                        />
                      : <p className="text-sm text-muted-foreground">{t("请从列表选中要调账的客户。", "Select a customer from the list to adjust their credits.")}</p>
                  )}

                  <section className="flex flex-col gap-2.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("近期权益变动流水", "Recent Entitlement Ledger")}
                    </h3>
                    {activeClientData.clientLedger.length > 0 ? (() => {
                      const ledgerTotalPages = Math.max(
                        1,
                        Math.ceil(activeClientData.clientLedger.length / ledgerPageSize)
                      )
                      const safeLedgerPage = Math.min(
                        Math.max(1, ledgerPage),
                        ledgerTotalPages
                      )
                      const pagedLedger = activeClientData.clientLedger.slice(
                        (safeLedgerPage - 1) * ledgerPageSize,
                        safeLedgerPage * ledgerPageSize
                      )
                      return (
                        <div className="overflow-x-auto rounded-xl border border-border">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>{t("时间", "Time")}</TableHead>
                                <TableHead>{t("权益类型", "Type")}</TableHead>
                                <TableHead>{t("操作", "Activity")}</TableHead>
                                <TableHead>{t("说明", "Note")}</TableHead>
                                <TableHead className="text-right">
                                  {t("变动", "Delta")}
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {pagedLedger.map((entry) => (
                                <TableRow key={entry.id}>
                                  <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                                    {formatDateTime(entry.createdAt, zh)}
                                  </TableCell>
                                  <TableCell className="text-xs">
                                    {zh
                                      ? ENTITLEMENT_LABELS[entry.entitlementType].zh
                                      : ENTITLEMENT_LABELS[entry.entitlementType].en}
                                  </TableCell>
                                  <TableCell className="text-xs text-muted-foreground">
                                    {LEDGER_EVENT_LABELS[entry.eventType]?.[zh ? "zh" : "en"] ?? "—"}
                                  </TableCell>
                                  <TableCell className="max-w-[26rem] min-w-36 whitespace-normal wrap-anywhere text-xs text-muted-foreground">
                                    {entry.note || "—"}
                                    {entry.sourceOrderId && <div className="mt-1 font-mono">{entry.sourceOrderId}</div>}
                                  </TableCell>
                                  <TableCell
                                    className={cn(
                                      "text-right font-mono text-xs font-semibold tabular-nums",
                                      entry.delta > 0
                                        ? "text-emerald-700"
                                        : entry.delta < 0
                                          ? "text-amber-700"
                                          : "text-muted-foreground"
                                    )}
                                  >
                                    {entry.delta > 0
                                      ? `+${entry.delta}`
                                      : String(entry.delta)}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                          <DataPagination
                            page={safeLedgerPage}
                            pageSize={ledgerPageSize}
                            total={activeClientData.clientLedger.length}
                            onPageChange={setLedgerPage}
                            onPageSizeChange={(nextSize) => {
                              setLedgerPageSize(nextSize)
                              setLedgerPage(1)
                            }}
                          />
                        </div>
                      )
                    })() : (
                      <p className="rounded-xl border border-dashed px-4 py-5 text-center text-xs text-muted-foreground">
                        {t("暂无权益流水", "No ledger entries yet")}
                      </p>
                    )}
                  </section>
                </TabsContent>
              </Tabs>
            </CardContent>
          </FadeTransition>
        ) : (
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Layers aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{t("请选择左侧客户", "Select a client")}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
      </Card>

      {/* Lightbox for confirmed avatar photos */}
      <Dialog open={Boolean(lightbox)} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {lightbox?.label}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {t("数字人确认定妆照高清预览", "Confirmed avatar portrait preview")}
            </DialogDescription>
          </DialogHeader>
          {lightbox && (
            <div className="overflow-hidden rounded-xl border bg-muted">
              <ResolvedPortrait
                fileId={lightbox.fileId}
                alt={lightbox.label}
                className="max-h-[70dvh] w-full object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
