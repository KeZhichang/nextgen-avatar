import { useLayoutEffect, useRef } from "react"
import { AnimatedMarkdown } from "flowtoken"
import "flowtoken/dist/styles.css"
import { useStickToBottom } from "use-stick-to-bottom"

import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

export type PlannerLang = "zh-CN" | "en" | "es"

export async function consumeSseStream(
  response: Response,
  onEvent: (event: string, data: Record<string, unknown>) => void
) {
  if (!response.body) {
    throw new Error("missing_stream_body")
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  const dispatchBlock = (block: string) => {
    const lines = block.split(/\r?\n/)
    let eventName = "message"
    const dataParts: string[] = []
    for (const rawLine of lines) {
      if (rawLine.startsWith("event:")) {
        eventName = rawLine.slice(6).trim()
      } else if (rawLine.startsWith("data:")) {
        dataParts.push(rawLine.slice(5).trim())
      }
    }
    if (!dataParts.length) return
    try {
      const parsed = JSON.parse(dataParts.join("\n")) as Record<string, unknown>
      onEvent(eventName, parsed)
    } catch {
      // Ignore malformed SSE event payload
    }
  }

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let boundary = buffer.indexOf("\n\n")
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      if (block.trim()) dispatchBlock(block)
      boundary = buffer.indexOf("\n\n")
    }
  }

  const tail = decoder.decode()
  if (tail) buffer += tail
  if (buffer.trim()) dispatchBlock(buffer)
}

export function StreamingScriptViewport({
  content,
  placeholder,
  animation,
  className,
  fadeTop = false,
  streamKey,
}: {
  content: string
  placeholder: string
  animation: string | null
  className: string
  fadeTop?: boolean
  streamKey?: string | number
}) {
  const { scrollRef, contentRef } = useStickToBottom({
    resize: "smooth",
    initial: "instant",
  })

  const showMask = fadeTop && content.length > 60
  const maskClass = showMask
    ? " [mask-image:linear-gradient(to_bottom,transparent_0%,black_28%,black_100%)]"
    : ""

  return (
    <div
      ref={scrollRef}
      className={`${className} overflow-y-auto no-scrollbar${maskClass}`}
    >
      <div
        ref={contentRef}
        className="[&_p]:mb-2 [&_p:last-child]:mb-0 [&_span]:!inline"
      >
        {content ? (
          <AnimatedMarkdown
            key={streamKey}
            content={content}
            animation={animation}
            sep="diff"
            animationDuration="0.45s"
            animationTimingFunction="ease-out"
          />
        ) : (
          <span className="text-muted-foreground">{placeholder}</span>
        )}
      </div>
    </div>
  )
}

export function AutoGrowTextarea({
  value,
  onChange,
  id,
  className,
}: {
  value: string
  onChange: (value: string) => void
  id?: string
  className?: string
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    const nextHeight = Math.max(240, el.scrollHeight + 4)
    el.style.height = `${nextHeight}px`
  }, [value])

  return (
    <Textarea
      ref={ref}
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`resize-none overflow-hidden ${className ?? ""}`}
    />
  )
}

export function PlannerLangToggle({
  value,
  onChange,
  label,
  size = "sm",
}: {
  value: PlannerLang
  onChange: (next: PlannerLang) => void
  label?: string
  size?: "sm" | "default"
}) {
  return (
    <div className="flex items-center gap-2">
      {label ? (
        <span className="text-xs text-muted-foreground">{label}</span>
      ) : null}
      <ToggleGroup
        type="single"
        value={value}
        onValueChange={(v) => {
          if (v === "zh-CN" || v === "en" || v === "es") {
            onChange(v)
          }
        }}
        variant="outline"
        size={size}
      >
        <ToggleGroupItem value="zh-CN">中文</ToggleGroupItem>
        <ToggleGroupItem value="en">EN</ToggleGroupItem>
        <ToggleGroupItem value="es">ES</ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}
