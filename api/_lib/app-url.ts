/** Validate the configured public app URL and preserve an optional deployment path. */
export function publicAppBase(raw: string, isLocal: boolean): string {
  const url = new URL(raw)
  const localHttp = isLocal && url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)
  if ((url.protocol !== "https:" && !localHttp) || url.username || url.password || url.search || url.hash) {
    throw new Error("invalid_public_app_url")
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`
}
