import { useCallback, useEffect, useState } from "react"
import type { SupabaseClient } from "@supabase/supabase-js"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { getSupabaseClient } from "@/lib/supabase"
import { usePortal } from "./demo"

type RefundCase = { stripe_charge_id: string; object_kind: string; object_id: string; charge_cents: number; refunded_cents: number; status: string }
export function V6RefundReview({ clientId }: { clientId: string }) {
  const { t } = usePortal()
  const [cases, setCases] = useState<RefundCase[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState("")
  const reload = useCallback(async () => {
    const db = getSupabaseClient() as SupabaseClient | null
    if (!db) { setError(true); return }
    const { data, error: err } = await db.from("stripe_refund_cases").select("stripe_charge_id,object_kind,object_id,charge_cents,refunded_cents,status").eq("user_id", clientId).eq("status", "needs_review").order("updated_at", { ascending: false })
    if (err) { setError(true); return }
    setCases((data ?? []) as RefundCase[]); setError(false)
  }, [clientId])
  useEffect(() => { const timer = window.setTimeout(() => void reload(), 0); return () => window.clearTimeout(timer) }, [reload])
  async function resolve(id: string) {
    const note = notes[id]?.trim() ?? ""
    if (note.length < 3) return
    setBusy(id)
    const db = getSupabaseClient() as SupabaseClient | null
    const result = await db?.rpc("resolve_stripe_refund_case", { p_charge: id, p_note: note })
    if (!result || result.error) setError(true); else await reload()
    setBusy("")
  }
  return <section className="space-y-3"><h3 className="font-semibold">{t("退款待处理", "Refund review")}</h3><p className="text-sm text-muted-foreground">{t("部分退款或已使用额度的退款需要核对。确认已处理额度后填写说明并解除限制。", "Review partial refunds and refunds involving used credits. Record your resolution before releasing the hold.")}</p>{error && <p role="alert" className="text-destructive">{t("读取或处理失败，请检查权限后重试。", "Could not load or resolve the case. Check permissions and retry.")}</p>}{!error && cases.length === 0 && <p className="text-sm text-muted-foreground">{t("暂无待处理退款。", "No refunds require review.")}</p>}{cases.map((item) => <div key={item.stripe_charge_id} className="space-y-2 rounded-lg border p-4 text-sm"><p>{item.object_kind} · {item.object_id}</p><p>{t("已退款", "Refunded")} ${(item.refunded_cents / 100).toFixed(2)} / ${(item.charge_cents / 100).toFixed(2)}</p><p className="break-all text-xs text-muted-foreground">{item.stripe_charge_id}</p><label className="block">{t("处理说明", "Resolution note")}<Input value={notes[item.stripe_charge_id] ?? ""} onChange={(event) => setNotes((prev) => ({ ...prev, [item.stripe_charge_id]: event.target.value }))} /></label><Button size="sm" disabled={busy === item.stripe_charge_id || (notes[item.stripe_charge_id]?.trim().length ?? 0) < 3} onClick={() => void resolve(item.stripe_charge_id)}>{t("确认处理并解除限制", "Resolve and release hold")}</Button></div>)}</section>
}
