import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react"
import { Link, useLocation } from "react-router"
import { motion, useReducedMotion } from "motion/react"
import { ChevronDown } from "lucide-react"
import { cn } from "cn"

import { usePortal } from "../demo"
import { LEGAL_DOCUMENTS, type LegalSlug } from "./legal-registry"

const ACTIVE_OFFSET = 128

interface TocItem {
  id: string
  title: string
}

function withLocalePrefix(path: string, locale: string): string {
  if (!path.startsWith("/")) return path
  if (
    path === "/en" ||
    path === "/zh" ||
    path.startsWith("/en/") ||
    path.startsWith("/zh/")
  ) {
    return path
  }
  return `/${locale}${path}`
}

function useTableOfContents(
  contentRef: RefObject<HTMLElement | null>,
  routeKey: string
) {
  const [items, setItems] = useState<TocItem[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const scrollLock = useRef<string | null>(null)

  useEffect(() => {
    const container = contentRef.current
    if (!container) return

    const syncToc = () => {
      const headings = container.querySelectorAll<HTMLElement>("[data-toc][id]")
      const nextItems = Array.from(headings, (heading) => ({
        id: heading.id,
        title: heading.dataset.toc || heading.textContent || heading.id,
      }))
      setItems(nextItems)
      setActiveId((prev) =>
        prev && nextItems.some((item) => item.id === prev)
          ? prev
          : (nextItems[0]?.id ?? null)
      )
    }

    syncToc()
    const frame = window.requestAnimationFrame(syncToc)
    const observer = new MutationObserver(syncToc)
    observer.observe(container, { childList: true, subtree: true })
    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [contentRef, routeKey])

  useEffect(() => {
    if (items.length === 0) return

    let frame = 0
    const update = () => {
      frame = 0
      if (scrollLock.current) return

      const root = document.documentElement
      const atBottom =
        window.innerHeight + window.scrollY >= root.scrollHeight - 2
      let current = items[0].id

      if (atBottom) {
        current = items[items.length - 1].id
      } else {
        for (const item of items) {
          const element = document.getElementById(item.id)
          if (element && element.getBoundingClientRect().top <= ACTIVE_OFFSET) {
            current = item.id
          }
        }
      }
      setActiveId(current)
    }

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
    }
  }, [items])

  const scrollTo = useCallback(
    (id: string) => {
      const container = contentRef.current
      const target =
        container?.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`) ??
        document.getElementById(id)
      if (!target) return false

      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches

      scrollLock.current = id
      setActiveId(id)
      const release = () => {
        scrollLock.current = null
        window.removeEventListener("scrollend", release)
      }
      window.addEventListener("scrollend", release, { once: true })
      window.setTimeout(release, reduceMotion ? 50 : 900)

      const targetTop = Math.max(
        0,
        target.getBoundingClientRect().top + window.scrollY - 76
      )
      window.scrollTo({
        top: targetTop,
        behavior: reduceMotion ? "auto" : "smooth",
      })
      window.history.replaceState(null, "", `#${id}`)
      return true
    },
    [contentRef]
  )

  return { items, activeId, scrollTo }
}

function TocLinks({
  items,
  activeId,
  onNavigate,
  className,
}: {
  items: TocItem[]
  activeId: string | null
  onNavigate: (event: MouseEvent<HTMLAnchorElement>, id: string) => void
  className?: string
}) {
  return (
    <ol className={cn("flex flex-col border-l border-border", className)}>
      {items.map((item) => {
        const isActive = item.id === activeId
        return (
          <li key={item.id}>
            <a
              aria-current={isActive ? "location" : undefined}
              className={cn(
                "-ml-px block truncate border-l py-1 pr-2 pl-3 text-xs leading-snug outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none",
                isActive
                  ? "border-foreground font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground"
              )}
              href={`#${item.id}`}
              onClick={(event) => onNavigate(event, item.id)}
            >
              {item.title}
            </a>
          </li>
        )
      })}
    </ol>
  )
}

function LegalNavigation({
  activeSlug,
  toc,
}: {
  activeSlug: LegalSlug
  toc: ReactNode
}) {
  const { zh, locale, t } = usePortal()

  return (
    <nav
      aria-label={t("法律文档", "Legal")}
      className="py-5 md:sticky md:top-16 md:max-h-[calc(100dvh-5rem)] md:overflow-y-auto md:py-8"
    >
      <ul className="flex flex-wrap gap-1 md:flex-col md:flex-nowrap md:gap-0.5">
        {LEGAL_DOCUMENTS.map((doc) => {
          const isActive = doc.slug === activeSlug
          const label = zh ? doc.shortTitleZh : doc.shortTitle
          const itemClassName =
            "relative flex items-center rounded-md px-3 py-1.5 text-[13px] tracking-tight md:rounded-r-md md:rounded-l-none md:py-1.5 md:pr-2 md:pl-3.5"

          return (
            <li className="md:w-full" key={doc.slug}>
              {isActive ? (
                <span
                  aria-current="page"
                  className={cn(
                    itemClassName,
                    "bg-accent/70 font-medium text-foreground before:absolute before:inset-y-0 before:left-0 before:hidden before:w-0.5 before:bg-primary md:before:block"
                  )}
                >
                  {label}
                </span>
              ) : (
                <Link
                  className={cn(
                    itemClassName,
                    "text-muted-foreground outline-none transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  )}
                  to={withLocalePrefix(doc.path, locale)}
                >
                  {label}
                </Link>
              )}
              {isActive ? toc : null}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function MobileToc({
  items,
  activeId,
  onNavigate,
}: {
  items: TocItem[]
  activeId: string | null
  onNavigate: (event: MouseEvent<HTMLAnchorElement>, id: string) => void
}) {
  const { t } = usePortal()
  const detailsRef = useRef<HTMLDetailsElement>(null)
  const activeTitle =
    items.find((item) => item.id === activeId)?.title ?? items[0]?.title

  if (items.length === 0) return null

  return (
    <nav
      aria-label={t("本页目录", "On this page")}
      className="sticky top-14 z-20 border-b border-border bg-card/95 backdrop-blur-sm md:hidden"
    >
      <details
        className="group"
        onKeyDown={(event) => {
          if (event.key === "Escape" && detailsRef.current?.open) {
            detailsRef.current.open = false
            detailsRef.current.querySelector("summary")?.focus()
          }
        }}
        ref={detailsRef}
      >
        <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
          <span className="shrink-0 text-xs font-medium text-muted-foreground">
            {t("目录", "On this page")}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs text-foreground">
            {activeTitle}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="max-h-[55svh] overflow-y-auto px-5 pt-1 pb-4">
          <TocLinks
            activeId={activeId}
            items={items}
            onNavigate={(event, id) => {
              if (detailsRef.current) detailsRef.current.open = false
              onNavigate(event, id)
            }}
          />
        </div>
      </details>
    </nav>
  )
}

export function LegalPageLayout({
  activeSlug,
  children,
}: {
  activeSlug: LegalSlug
  children: ReactNode
}) {
  const { pathname } = useLocation()
  const { t } = usePortal()
  const prefersReducedMotion = useReducedMotion()
  const contentRef = useRef<HTMLDivElement>(null)
  const { items, activeId, scrollTo } = useTableOfContents(
    contentRef,
    `${pathname}:${activeSlug}`
  )

  const handleNavigate = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, id: string) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return
      }
      event.preventDefault()
      scrollTo(id)
    },
    [scrollTo]
  )

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="rounded-xl bg-card ring-1 ring-foreground/10 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-[14rem_minmax(0,1fr)]">
          <aside className="border-b border-border px-4 md:border-r md:border-b-0 md:px-4">
            <LegalNavigation
              activeSlug={activeSlug}
              toc={
                items.length > 0 ? (
                  <div className="mt-4 hidden md:block">
                    <p className="mb-2 pl-3.5 text-xs font-medium text-muted-foreground">
                      {t("本页目录", "On this page")}
                    </p>
                    <TocLinks
                      activeId={activeId}
                      className="ml-3.5"
                      items={items}
                      onNavigate={handleNavigate}
                    />
                  </div>
                ) : null
              }
            />
          </aside>

          <MobileToc
            activeId={activeId}
            items={items}
            onNavigate={handleNavigate}
          />

          <div
            className="min-w-0 px-6 py-7 md:px-10 md:py-9 lg:px-12"
            ref={contentRef}
          >
            <motion.div
              key={activeSlug}
              initial={
                prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 4 }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }
              }
            >
              {children}
            </motion.div>
          </div>
        </div>
      </div>
    </main>
  )
}
