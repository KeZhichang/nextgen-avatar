import { strFromU8, unzipSync } from "fflate"

export type PlannerPacingConfig = {
  defaultDurationSec: number
  enWpmMin: number
  enWpmMax: number
  zhCpmMin: number
  zhCpmMax: number
}

export type PlannerSkillFileItem = {
  path: string
  content: string
  selected: boolean
  estimatedTokens: number
}

export type PlannerSkillConfig = {
  enabled: boolean
  applyToRewrite: boolean
  name: string
  sourceType: "builtin" | "markdown" | "zip"
  files: PlannerSkillFileItem[]
  activePrompt: string
  updatedBy?: string | null
  updatedAt?: string | null
}

export const DEFAULT_PLANNER_PACING: PlannerPacingConfig = {
  defaultDurationSec: 45,
  enWpmMin: 170,
  enWpmMax: 190,
  zhCpmMin: 250,
  zhCpmMax: 285,
}

const MAX_SINGLE_FILE_BYTES = 150_000
const MAX_ACTIVE_PROMPT_CHARS = 45_000

export function estimateTextTokens(text: string): number {
  if (!text) return 0
  const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length
  const other = text.length - cjk
  return Math.max(0, Math.round(cjk * 1.1 + other / 3.8))
}

export function formatTokenEstimate(tokens: number): string {
  if (tokens >= 1000) {
    return `${(tokens / 1000).toFixed(1)}k`
  }
  return String(tokens)
}

export function composeSkillPrompt(files: PlannerSkillFileItem[]): string {
  const joined = files
    .filter((f) => f.selected && f.content.trim())
    .map((f) => f.content.trim())
    .join("\n\n---\n\n")
  return joined.slice(0, MAX_ACTIVE_PROMPT_CHARS)
}

function stripCommonRootPrefix(paths: string[]): string[] {
  if (paths.length === 0) return paths
  const firstSlash = paths.map((p) => {
    const idx = p.indexOf("/")
    return idx > 0 ? p.slice(0, idx) : null
  })
  const candidate = firstSlash[0]
  if (!candidate) return paths
  if (firstSlash.every((seg) => seg === candidate)) {
    return paths.map((p) => p.slice(candidate.length + 1))
  }
  return paths
}

function isIgnoredZipPath(normalizedPath: string): boolean {
  if (!normalizedPath || normalizedPath.endsWith("/")) return true
  const lower = normalizedPath.toLowerCase()
  if (
    lower.startsWith("__macosx/") ||
    lower.includes("/__macosx/") ||
    /(^|\/)\./.test(lower) ||
    /(^|\/)(tests|node_modules|examples)\//.test(lower)
  ) {
    return true
  }
  if (!/\.(md|txt)$/.test(lower)) return true
  const base = lower.split("/").pop() || ""
  if (
    base === "readme.md" ||
    base === "integration.md" ||
    base === "references.md" ||
    base === "validation.md"
  ) {
    return true
  }
  return false
}

export async function parseUploadedSkillFile(file: File): Promise<{
  name: string
  sourceType: "markdown" | "zip"
  files: PlannerSkillFileItem[]
  activePrompt: string
}> {
  const lowerName = file.name.toLowerCase()
  if (lowerName.endsWith(".md") || lowerName.endsWith(".txt")) {
    const content = (await file.text()).trim()
    if (!content) {
      throw new Error("empty_skill_file")
    }
    const item: PlannerSkillFileItem = {
      path: file.name,
      content: content.slice(0, 120_000),
      selected: true,
      estimatedTokens: estimateTextTokens(content),
    }
    return {
      name: file.name.replace(/\.(md|txt)$/i, "") || file.name,
      sourceType: "markdown",
      files: [item],
      activePrompt: content.slice(0, MAX_ACTIVE_PROMPT_CHARS),
    }
  }

  if (lowerName.endsWith(".zip")) {
    const buffer = new Uint8Array(await file.arrayBuffer())
    const entries = unzipSync(buffer)
    const rawCandidates: Array<{ path: string; bytes: Uint8Array }> = []

    for (const [rawPath, bytes] of Object.entries(entries)) {
      const normalized = rawPath.replace(/\\/g, "/").replace(/^\/+/, "")
      if (isIgnoredZipPath(normalized)) continue
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_SINGLE_FILE_BYTES) continue
      rawCandidates.push({ path: normalized, bytes })
    }

    if (rawCandidates.length === 0) {
      throw new Error("no_valid_markdown_in_zip")
    }

    const strippedPaths = stripCommonRootPrefix(rawCandidates.map((c) => c.path))
    const decoded: Array<Omit<PlannerSkillFileItem, "selected">> = []

    rawCandidates.forEach((candidate, idx) => {
      const relPath = strippedPaths[idx] || candidate.path
      // Re-check after root stripping (e.g., skill-root/tests/... or root README.md)
      if (isIgnoredZipPath(relPath)) return
      const text = strFromU8(candidate.bytes).trim()
      if (!text) return
      decoded.push({
        path: relPath,
        content: text.slice(0, 120_000),
        estimatedTokens: estimateTextTokens(text),
      })
    })

    if (decoded.length === 0) {
      throw new Error("no_valid_markdown_in_zip")
    }

    decoded.sort((a, b) => {
      const aIsRootSkill = a.path.toLowerCase() === "skill.md" ? 0 : 1
      const bIsRootSkill = b.path.toLowerCase() === "skill.md" ? 0 : 1
      if (aIsRootSkill !== bIsRootSkill) return aIsRootSkill - bIsRootSkill
      const aIsAnySkill = a.path.toLowerCase().endsWith("/skill.md") ? 0 : 1
      const bIsAnySkill = b.path.toLowerCase().endsWith("/skill.md") ? 0 : 1
      if (aIsAnySkill !== bIsAnySkill) return aIsAnySkill - bIsAnySkill
      return a.path.localeCompare(b.path)
    })

    const hasSkillEntry = decoded.some(
      (f) => f.path.toLowerCase() === "skill.md" || f.path.toLowerCase().endsWith("/skill.md")
    )
    const files: PlannerSkillFileItem[] = decoded.slice(0, 20).map((item, idx) => ({
      ...item,
      selected: hasSkillEntry
        ? idx === 0
        : idx === 0,
    }))

    return {
      name: file.name.replace(/\.zip$/i, "") || "uploaded-skill",
      sourceType: "zip",
      files,
      activePrompt: composeSkillPrompt(files),
    }
  }

  throw new Error("unsupported_skill_format")
}
