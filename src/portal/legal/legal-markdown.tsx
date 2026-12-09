import { Fragment, type ReactNode } from "react"
import { Link } from "react-router"
import { cn } from "cn"
import { usePortal } from "../demo"

const AUTO_LINK_TARGETS: ReadonlyArray<{ phrase: string; to: string }> = [
  {
    phrase: "Billing, Automatic Renewal, Cancellation and Refund Policy",
    to: "/refund-policy",
  },
  {
    phrase: "Biometric Information Privacy Notice and Retention Policy",
    to: "/biometric-privacy",
  },
  {
    phrase: "Biometric Information Privacy Notice",
    to: "/biometric-privacy",
  },
  {
    phrase: "Notice to Clients in Regulated and Licensed Professions",
    to: "/regulated-professions",
  },
  {
    phrase: "Acceptable Use and Content Moderation Policy",
    to: "/acceptable-use",
  },
  {
    phrase: "Copyright and Intellectual Property Complaint Policy",
    to: "/copyright",
  },
  {
    phrase: "AI Content Disclosure Policy",
    to: "/consent",
  },
  {
    phrase: "Cookie and Browser Storage Notice",
    to: "/cookies",
  },
  {
    phrase: "Website Terms of Use",
    to: "/website-terms",
  },
  {
    phrase: "Accessibility Statement",
    to: "/accessibility",
  },
  {
    phrase: "NextGenAvatar Customer Agreement",
    to: "/terms",
  },
  {
    phrase: "Customer Agreement",
    to: "/terms",
  },
  {
    phrase: "Privacy Policy",
    to: "/privacy",
  },
]

const INTERNAL_HOST_PREFIXES = [
  "https://www.nextgenavatar.com",
  "https://nextgenavatar.com",
  "http://www.nextgenavatar.com",
  "http://nextgenavatar.com",
]

function normalizeHref(href: string): { internal: string | null; external: string } {
  const trimmed = href.trim()
  for (const prefix of INTERNAL_HOST_PREFIXES) {
    if (trimmed === prefix || trimmed === `${prefix}/`) {
      return { internal: "/", external: trimmed }
    }
    if (trimmed.startsWith(`${prefix}/`)) {
      return { internal: trimmed.slice(prefix.length), external: trimmed }
    }
  }
  if (trimmed.startsWith("/")) {
    return { internal: trimmed, external: trimmed }
  }
  return { internal: null, external: trimmed }
}

function slugifyHeading(text: string): string {
  const lower = text.toLowerCase().trim()
  if (lower.startsWith("2. personal information we collect")) {
    return "notice-at-collection"
  }
  if (lower.startsWith("schedule 1")) return "schedule-1"
  if (lower.startsWith("schedule 2")) return "schedule-2"
  if (lower.startsWith("schedule 3")) return "schedule-3"
  return lower
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function localizeLegalPath(path: string, locale: string): string {
  if (!path.startsWith("/")) return path
  if (path.startsWith("/en/") || path.startsWith("/zh/") || path === "/en" || path === "/zh") {
    return path
  }
  return `/${locale}${path}`
}

function renderAutoLinkedPlainText(
  text: string,
  keyPrefix: string,
  locale: string,
  currentPath?: string
): ReactNode {
  const activeTargets = AUTO_LINK_TARGETS.filter((t) => t.to !== currentPath)
  let segments: Array<string | { label: string; to: string }> = [text]

  for (const target of activeTargets) {
    const nextSegments: Array<string | { label: string; to: string }> = []
    for (const seg of segments) {
      if (typeof seg !== "string") {
        nextSegments.push(seg)
        continue
      }
      let cursor = 0
      while (cursor < seg.length) {
        const idx = seg.indexOf(target.phrase, cursor)
        if (idx === -1) {
          if (cursor < seg.length) nextSegments.push(seg.slice(cursor))
          break
        }
        if (idx > cursor) {
          nextSegments.push(seg.slice(cursor, idx))
        }
        nextSegments.push({ label: target.phrase, to: target.to })
        cursor = idx + target.phrase.length
      }
    }
    segments = nextSegments
  }

  return segments.map((seg, i) =>
    typeof seg === "string" ? (
      <Fragment key={`${keyPrefix}-t-${i}`}>{seg}</Fragment>
    ) : (
      <Link
        key={`${keyPrefix}-l-${i}`}
        to={localizeLegalPath(seg.to, locale)}
        className="font-medium text-foreground underline decoration-border underline-offset-4 hover:text-primary"
      >
        {seg.label}
      </Link>
    )
  )
}

function renderInline(
  text: string,
  keyPrefix: string,
  options?: { autoLink?: boolean; currentPath?: string; locale?: string }
): ReactNode {
  const locale = options?.locale ?? "en"
  const tokenRegex = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*|☐)/g
  const parts: ReactNode[] = []
  let lastIdx = 0
  let match: RegExpExecArray | null
  let tokenIdx = 0

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      const plain = text.slice(lastIdx, match.index)
      parts.push(
        options?.autoLink
          ? renderAutoLinkedPlainText(
              plain,
              `${keyPrefix}-p-${tokenIdx}`,
              locale,
              options.currentPath
            )
          : plain
      )
    }

    const token = match[0]
    if (token === "☐") {
      parts.push(
        <span
          key={`${keyPrefix}-cb-${tokenIdx}`}
          aria-hidden="true"
          className="mr-1.5 inline-flex size-3.5 translate-y-0.5 items-center justify-center rounded-[3px] border border-foreground/40 bg-background"
        />
      )
    } else if (token.startsWith("**") && token.endsWith("**")) {
      const inner = token.slice(2, -2)
      parts.push(
        <strong
          key={`${keyPrefix}-b-${tokenIdx}`}
          className="font-semibold text-foreground"
        >
          {renderInline(inner, `${keyPrefix}-bi-${tokenIdx}`, options)}
        </strong>
      )
    } else if (token.startsWith("*") && token.endsWith("*")) {
      const inner = token.slice(1, -1)
      parts.push(
        <em key={`${keyPrefix}-em-${tokenIdx}`} className="italic">
          {renderInline(inner, `${keyPrefix}-emi-${tokenIdx}`, options)}
        </em>
      )
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
      if (linkMatch) {
        const [, label, rawHref] = linkMatch
        const { internal, external } = normalizeHref(rawHref)
        if (internal && !internal.startsWith("/forms/")) {
          parts.push(
            <Link
              key={`${keyPrefix}-a-${tokenIdx}`}
              to={localizeLegalPath(internal, locale)}
              className="font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
            >
              {label}
            </Link>
          )
        } else {
          parts.push(
            <a
              key={`${keyPrefix}-ext-${tokenIdx}`}
              href={external}
              target={external.startsWith("mailto:") ? undefined : "_blank"}
              rel={external.startsWith("mailto:") ? undefined : "noopener noreferrer"}
              className="font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
            >
              {label}
            </a>
          )
        }
      }
    }

    lastIdx = match.index + token.length
    tokenIdx += 1
  }

  if (lastIdx < text.length) {
    const tail = text.slice(lastIdx)
    parts.push(
      options?.autoLink
        ? renderAutoLinkedPlainText(
            tail,
            `${keyPrefix}-tail`,
            locale,
            options.currentPath
          )
        : tail
    )
  }

  return parts
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.startsWith("|")) return false
  return /^\|[\s:-]+(\|[\s:-]+)*\|?$/.test(trimmed)
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "")
  return trimmed.split("|").map((cell) => cell.trim())
}

function createSlugger() {
  const used = new Map<string, number>()
  return (text: string): string => {
    const base = slugifyHeading(text) || "section"
    const count = used.get(base) ?? 0
    used.set(base, count + 1)
    return count === 0 ? base : `${base}-${count + 1}`
  }
}

export function extractLegalHeadings(
  markdown: string
): Array<{ id: string; level: 1 | 2; text: string }> {
  const headings: Array<{ id: string; level: 1 | 2; text: string }> = []
  const nextId = createSlugger()
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line.startsWith("# SCHEDULE ")) {
      const text = line.slice(2).trim()
      headings.push({ id: nextId(text), level: 1, text })
    } else if (line.startsWith("## ")) {
      const text = line.slice(3).trim()
      headings.push({ id: nextId(text), level: 2, text })
    }
  }
  return headings
}

export function LegalMarkdown({
  markdown,
  currentPath,
  hideTitle = false,
  className,
}: {
  markdown: string
  currentPath?: string
  hideTitle?: boolean
  className?: string
}) {
  const { locale } = usePortal()
  const lines = markdown.replace(/\r\n/g, "\n").split("\n")
  const blocks: ReactNode[] = []
  const nextId = createSlugger()
  let i = 0
  let blockKey = 0
  let skippedTopTitle = false

  while (i < lines.length) {
    const line = lines[i] ?? ""
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    if (trimmed === "---") {
      blocks.push(<hr key={`hr-${blockKey++}`} className="my-5 border-border" />)
      i += 1
      continue
    }

    if (trimmed.startsWith("# ")) {
      const text = trimmed.slice(2).trim()
      const isSchedule = text.toUpperCase().startsWith("SCHEDULE ")
      if (hideTitle && !skippedTopTitle && !isSchedule) {
        skippedTopTitle = true
        i += 1
        continue
      }
      const id = nextId(text)
      blocks.push(
        <h1
          key={`h1-${blockKey++}`}
          id={id}
          data-toc={isSchedule ? text : undefined}
          className={cn(
            "scroll-mt-20 font-sans font-semibold tracking-tight text-foreground",
            isSchedule ? "mt-6 border-t border-border pt-6 text-lg" : "text-xl"
          )}
        >
          {text}
        </h1>
      )
      i += 1
      continue
    }

    if (trimmed.startsWith("## ")) {
      const text = trimmed.slice(3).trim()
      const id = nextId(text)
      blocks.push(
        <h2
          key={`h2-${blockKey++}`}
          id={id}
          data-toc={text}
          className="mt-5 scroll-mt-20 font-sans text-base font-semibold tracking-tight text-foreground"
        >
          {text}
        </h2>
      )
      i += 1
      continue
    }

    if (trimmed.startsWith("### ")) {
      const text = trimmed.slice(4).trim()
      const id = nextId(text)
      blocks.push(
        <h3
          key={`h3-${blockKey++}`}
          id={id}
          className="mt-3 scroll-mt-20 font-sans text-sm font-semibold text-foreground"
        >
          {text}
        </h3>
      )
      i += 1
      continue
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = []
      while (i < lines.length && (lines[i] ?? "").trim().startsWith(">")) {
        quoteLines.push((lines[i] ?? "").trim().replace(/^>\s?/, ""))
        i += 1
      }
      blocks.push(
        <blockquote
          key={`bq-${blockKey++}`}
          className="rounded-xl border border-border/80 bg-muted/35 px-4 py-3 text-sm leading-relaxed text-foreground"
        >
          {renderInline(quoteLines.join(" "), `bq-${blockKey}`, {
            autoLink: true,
            currentPath,
            locale,
          })}
        </blockquote>
      )
      continue
    }

    // Markdown table
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1] ?? "")
    ) {
      const headerCells = parseTableRow(trimmed)
      i += 2
      const bodyRows: string[][] = []
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) {
        bodyRows.push(parseTableRow(lines[i] ?? ""))
        i += 1
      }
      const hasHeader = headerCells.some((cell) => cell.length > 0)
      blocks.push(
        <div
          key={`tbl-${blockKey++}`}
          className="overflow-x-auto rounded-lg border border-border"
        >
          <table className="w-full border-collapse text-left text-xs leading-relaxed">
            {hasHeader && (
              <thead className="bg-muted/50 text-foreground">
                <tr className="border-b border-border">
                  {headerCells.map((cell, idx) => (
                    <th
                      key={idx}
                      className="px-3 py-2 font-semibold whitespace-nowrap"
                    >
                      {renderInline(cell, `th-${blockKey}-${idx}`, {
                        autoLink: true,
                        currentPath,
                        locale,
                      })}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody className="divide-y divide-border bg-card">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="align-top">
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3 py-2 text-muted-foreground first:font-medium first:text-foreground"
                    >
                      {renderInline(cell, `td-${blockKey}-${rIdx}-${cIdx}`, {
                        autoLink: true,
                        currentPath,
                        locale,
                      })}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      continue
    }

    // Bullet list
    if (trimmed.startsWith("- ")) {
      const items: string[] = []
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("- ")) {
        items.push((lines[i] ?? "").trim().slice(2).trim())
        i += 1
      }
      blocks.push(
        <ul
          key={`ul-${blockKey++}`}
          className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted-foreground"
        >
          {items.map((item, idx) => (
            <li key={idx}>
              {renderInline(item, `li-${blockKey}-${idx}`, {
                autoLink: true,
                currentPath,
                locale,
              })}
            </li>
          ))}
        </ul>
      )
      continue
    }

    // Plain paragraph (preserve multi-line blocks like Schedule 1 Part F checkboxes as separate lines if each starts with ☐)
    const paraLines: string[] = []
    while (i < lines.length) {
      const cur = (lines[i] ?? "").trim()
      if (
        !cur ||
        cur === "---" ||
        cur.startsWith("#") ||
        cur.startsWith(">") ||
        cur.startsWith("- ") ||
        cur.startsWith("|")
      ) {
        break
      }
      paraLines.push(cur)
      i += 1
    }

    const hasCheckboxLines = paraLines.some((l) => l.startsWith("☐"))
    if (hasCheckboxLines) {
      blocks.push(
        <div
          key={`p-${blockKey++}`}
          className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground"
        >
          {paraLines.map((pl, idx) => (
            <p key={idx}>
              {renderInline(pl, `pl-${blockKey}-${idx}`, {
                autoLink: true,
                currentPath,
                locale,
              })}
            </p>
          ))}
        </div>
      )
    } else {
      blocks.push(
        <p
          key={`p-${blockKey++}`}
          className="text-sm leading-relaxed text-muted-foreground"
        >
          {renderInline(paraLines.join(" "), `p-${blockKey}`, {
            autoLink: true,
            currentPath,
            locale,
          })}
        </p>
      )
    }
  }

  return (
    <div className={cn("flex flex-col gap-3.5 text-sm", className)}>
      {blocks}
    </div>
  )
}
