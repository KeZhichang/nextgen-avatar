/** Prefix browser redirects with the Vite deployment base while keeping router paths unchanged. */
export function withPortalBase(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, "")
  return `${base}${path.startsWith("/") ? path : `/${path}`}`
}

export function portalBrowserUrl(path: string): string {
  return new URL(withPortalBase(path), window.location.origin).href
}
