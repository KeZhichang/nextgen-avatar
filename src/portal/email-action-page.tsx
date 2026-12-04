import { useRef, useState, type FormEvent } from "react"
import { Link, useLocation, useNavigate } from "react-router"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { getSupabaseClient, supabaseConfigured } from "@/lib/supabase"

import { usePortal } from "./demo"
import { TopBar } from "./layout"

export function EmailActionPage({
  action,
  destination,
}: {
  action: "confirm" | "reset"
  destination: string
}) {
  const { href, t } = usePortal()
  const { hash, search } = useLocation()
  const navigate = useNavigate()
  const tokenHash = new URLSearchParams(hash.slice(1)).get("token_hash")
  const reset = action === "reset"
  const verifiedUserId = useRef("")
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [error, setError] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const sb = getSupabaseClient()
    if (!tokenHash || !sb || submitting || invalid) return
    setError("")
    if (reset && password !== confirmation) {
      setError(t("两次输入的密码不一致。", "The passwords do not match."))
      return
    }
    setSubmitting(true)
    try {
      if (!verifiedUserId.current) {
        const result = await sb.auth.verifyOtp({
          token_hash: tokenHash,
          type: reset ? "recovery" : "email",
        })
        if (result.error || !result.data.user || !result.data.session) {
          if (result.error?.code === "otp_expired" || !result.error) {
            setInvalid(true)
          } else {
            setError(t("暂时无法验证链接，请稍后重试。", "Could not verify the link. Please try again."))
          }
          return
        }
        verifiedUserId.current = result.data.user.id
      }
      if (reset) {
        const { data: { session } } = await sb.auth.getSession()
        if (session?.user.id !== verifiedUserId.current) {
          setInvalid(true)
          return
        }
        const result = await sb.auth.updateUser({ password })
        if (result.error) {
          setError(
            result.error.code === "same_password"
              ? t("请输入与旧密码不同的新密码。", "Choose a password different from your old one.")
              : t("无法保存密码，请检查密码要求并重试。", "Could not save your password. Check the password requirements and try again.")
          )
          return
        }
      }
      toast.success(reset ? t("密码已更新", "Password updated") : t("邮箱已验证", "Email confirmed"))
      void navigate(destination, { replace: true })
    } catch {
      setError(t("操作未能完成，请稍后重试。", "Could not complete this action. Please try again."))
    } finally {
      setSubmitting(false)
    }
  }

  const title = reset ? t("设置新密码", "Set a new password") : t("验证您的邮箱", "Confirm your email")
  const retryQuery = new URLSearchParams(search)
  retryQuery.delete("email_action")
  retryQuery.set("mode", reset ? "forgot" : "register")
  const hasLink = Boolean(tokenHash && !invalid && supabaseConfigured)

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title={t("客户服务平台", "Client Service Platform")} />
      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <Card className="w-full max-w-md shadow-sm">
          <CardHeader>
            <CardTitle><h1>{title}</h1></CardTitle>
            <CardDescription>
              {reset
                ? t("为您的 NextGen Avatar 账号设置新密码。", "Choose a new password for your NextGen Avatar account.")
                : t("确认后即可使用邮箱登录 NextGen Avatar。", "Confirm to activate email sign-in for NextGen Avatar.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {hasLink ? (
              <form onSubmit={(event) => void submit(event)}>
                <FieldGroup>
                  {reset && (
                    <>
                      <Field>
                        <FieldLabel htmlFor="new-password">{t("新密码", "New password")}</FieldLabel>
                        <Input
                          id="new-password"
                          type="password"
                          autoComplete="new-password"
                          minLength={6}
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          required
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="confirm-password">{t("确认新密码", "Confirm new password")}</FieldLabel>
                        <Input
                          id="confirm-password"
                          type="password"
                          autoComplete="new-password"
                          minLength={6}
                          value={confirmation}
                          onChange={(event) => setConfirmation(event.target.value)}
                          required
                        />
                      </Field>
                    </>
                  )}
                  {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
                  <Button type="submit" disabled={submitting}>
                    {submitting && <Spinner data-icon="inline-start" />}
                    {reset ? t("保存新密码", "Save new password") : t("确认邮箱", "Confirm email")}
                  </Button>
                </FieldGroup>
              </form>
            ) : (
              <div className="flex flex-col gap-4">
                <Alert variant="destructive">
                  <AlertDescription>
                    {t("此链接无效或已过期。请重新申请邮件。", "This link is invalid or expired. Request a new email.")}
                  </AlertDescription>
                </Alert>
                <Button asChild variant="outline">
                  <Link to={href("auth") + "?" + retryQuery.toString()}>
                    {reset ? t("重新找回密码", "Request a new reset link") : t("返回注册", "Return to registration")}
                  </Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
