import { useCallback, useEffect, useState } from "react"
import { AlertCircle, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { getSupabaseClient } from "@/lib/supabase"
import { usePortal } from "./demo"
import { resolveFileSource } from "./files"
import type { ConsentRecord, VideoProject } from "./v6-types"

type Review = {
  id: string
  project_id: string
  video_file_id: string
  decision: "reviewed" | "revoked"
  reason: string
  acted_at: string
  acted_by: string
}

function AuthorizationVideo({ fileId }: { fileId: string }) {
  const { t } = usePortal()
  const [resolved, setResolved] = useState<{ fileId: string; url: string; failed: boolean } | null>(null)
  useEffect(() => {
    let active = true
    let revoke: (() => void) | undefined
    if (/^(https?:|data:|blob:|\/)/.test(fileId)) return
    void resolveFileSource(fileId).then((result) => {
      if (!active) { result?.revoke?.(); return }
      if (!result?.url) { setResolved({ fileId, url: "", failed: true }); return }
      revoke = result.revoke
      setResolved({ fileId, url: result.url, failed: false })
    }).catch(() => { if (active) setResolved({ fileId, url: "", failed: true }) })
    return () => { active = false; revoke?.() }
  }, [fileId])
  const url = /^(https?:|data:|blob:|\/)/.test(fileId) ? fileId : resolved?.fileId === fileId ? resolved.url : ""
  if (resolved?.fileId === fileId && resolved.failed) return <p className="text-sm text-destructive">{t("无法读取授权视频，请检查素材权限。", "Could not load the authorization video. Check media permissions.")}</p>
  if (!url) return <p className="text-sm text-muted-foreground">{t("正在读取视频…", "Loading video…")}</p>
  return <video controls preload="metadata" src={url} className="max-h-72 w-full rounded-lg bg-black" />
}

export function V6AuthorizationReview({ clientId, projects, consents, live, canReview }: {
  clientId: string
  projects: VideoProject[]
  consents: ConsentRecord[]
  live: boolean
  canReview: boolean
}) {
  const { t, zh } = usePortal()
  const [reviews, setReviews] = useState<Review[]>([])
  const [loadError, setLoadError] = useState("")
  const [pendingId, setPendingId] = useState("")
  const [revokeId, setRevokeId] = useState("")
  const [reason, setReason] = useState("")
  const [refreshIndex, setRefreshIndex] = useState(0)

  useEffect(() => {
    let active = true
    if (!live) return
    const sb = getSupabaseClient()
    if (!sb) { queueMicrotask(() => { if (active) setLoadError(zh ? "无法连接数据库。" : "Database unavailable.") }); return () => { active = false } }
    void sb.from("authorization_video_reviews").select("id,project_id,video_file_id,decision,reason,acted_at,acted_by")
      .eq("client_id", clientId).order("acted_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return
        if (error) setLoadError(zh ? "无法读取审核记录，请检查数据库迁移与权限。" : "Could not load reviews. Check database migration and permissions.")
        else { setLoadError(""); setReviews((data ?? []) as Review[]) }
      })
    return () => { active = false }
  }, [clientId, live, refreshIndex, zh])

  const decide = useCallback(async (projectId: string, decision: "reviewed" | "revoked", note = "") => {
    const sb = getSupabaseClient()
    if (!live || !sb || !canReview) return
    const fileId = projects.find((p) => p.id === projectId)?.rawMaterials.authorizationVideo?.fileId
    if (!fileId) { toast.error(t("授权视频已变更，请刷新后重试。", "Authorization video changed; refresh and retry.")); return }
    setPendingId(projectId)
    const { error } = await sb.rpc("review_authorization_video", {
      p_project_id: projectId, p_video_file_id: fileId, p_decision: decision, p_reason: note.trim(),
    })
    setPendingId("")
    if (error) { toast.error(t("操作失败，请检查权限、授权资料和数据库迁移。", "Review failed. Check permissions, authorization material and database migration.")); return }
    setRefreshIndex((n) => n + 1)
    setRevokeId("")
    setReason("")
    toast.success(decision === "revoked" ? t("授权已撤回。", "Authorization revoked.") : t("已记录人工审核。", "Review recorded."))
  }, [canReview, live, projects, t])

  const withVideos = projects.filter((p) => p.rawMaterials.authorizationVideo?.fileId)
  return <section className="space-y-4">
    <div><h3 className="text-sm font-semibold">{t("授权资料审核", "Authorization review")}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{t("用户通过基础检查后可继续；人工审核不阻塞流程。撤回会阻止已撤回的视频或形象再次提交及继续推进制作。", "Users can proceed after basic checks. Review is optional; revocation prevents further submission and production using the revoked video or avatar.")}</p></div>
    {!live && <Alert><AlertCircle /><AlertDescription>{t("本地演示模式不能执行真实审核或撤回。", "Actual review and revocation are unavailable in local demo mode.")}</AlertDescription></Alert>}
    {loadError && <Alert variant="destructive"><AlertCircle /><AlertDescription>{loadError}</AlertDescription></Alert>}
    {withVideos.length === 0 && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t("暂无授权视频。", "No authorization videos yet.")}</p>}
    {withVideos.map((project) => {
      const video = project.rawMaterials.authorizationVideo!
      const event = reviews.find((r) => r.video_file_id === video.fileId)
      const relevantConsents = consents.filter((c) => c.projectId === project.id && c.consentType === "likeness_voice_processing")
      const signature = relevantConsents.find((c) => c.assetRefs.includes(video.fileId)) ??
        (project.status !== "draft" && project.status !== "payment_required" ? relevantConsents[0] : undefined)
      const revoked = event?.decision === "revoked" || Boolean(signature?.revokedAt)
      return <div key={project.id} className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-sm font-medium">{project.title || t("未命名项目", "Untitled project")}</p><p className="text-xs text-muted-foreground">{project.id}</p></div>
          <Badge variant={revoked ? "destructive" : "secondary"}>{loadError ? t("状态不可用", "Status unavailable") : revoked ? t("已撤回", "Revoked") : event ? t("已人工审核", "Reviewed") : t("待人工审核", "Awaiting review")}</Badge>
        </div>
        <AuthorizationVideo fileId={video.fileId} />
        <div className="text-xs text-muted-foreground">
          {signature?.accepted && !signature.revokedAt && !revoked
            ? <>{t("已记录签署人", "Recorded signer")}: {signature.signerName} · {t("确认时间", "Confirmed")}: {new Date(signature.acceptedAt).toLocaleString(zh ? "zh-CN" : "en-US")}</>
            : t("尚无有效签署记录", "No active signature record")}
          {" · "}{t("视频时长", "Video duration")}: {video.durationSec ? `${video.durationSec}s` : "—"}
        </div>
        {event && <p className="break-words text-xs text-muted-foreground">{t("操作时间", "Action time")}: {new Date(event.acted_at).toLocaleString(zh ? "zh-CN" : "en-US")} · {t("操作人", "Actor")}: {event.acted_by}{event.reason ? ` · ${t("原因", "Reason")}: ${event.reason}` : ""}</p>}
        {canReview && live && !loadError && !revoked && <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={!!pendingId} onClick={() => void decide(project.id, "reviewed")}><ShieldCheck />{t("标记已审核", "Mark reviewed")}</Button>
          <Button size="sm" variant="destructive" disabled={!!pendingId} onClick={() => setRevokeId(project.id)}>{t("撤回授权", "Revoke authorization")}</Button>
        </div>}
      </div>
    })}
    <AlertDialog open={Boolean(revokeId)} onOpenChange={(open) => { if (!open) { setRevokeId(""); setReason("") } }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{t("撤回该授权？", "Revoke this authorization?")}</AlertDialogTitle><AlertDialogDescription>{t("此操作会记录操作人、时间和原因，并阻止使用该视频或关联形象继续提交及推进制作。已交付文件需另行处理。", "This records the actor, time and reason and blocks further submissions and production using this video or linked avatar. Previously delivered files require separate handling.")}</AlertDialogDescription></AlertDialogHeader>
        <Textarea value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} placeholder={t("请输入撤回原因（至少 3 个字符）", "Enter a reason (at least 3 characters)")} aria-label={t("撤回原因", "Revocation reason")} />
        <AlertDialogFooter><AlertDialogCancel>{t("取消", "Cancel")}</AlertDialogCancel><Button variant="destructive" disabled={reason.trim().length < 3 || Boolean(pendingId)} onClick={() => void decide(revokeId, "revoked", reason)}>{t("确认撤回", "Confirm revocation")}</Button></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>
}
