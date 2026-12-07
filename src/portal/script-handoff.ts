export type ScriptHandoffPayload = {
  source: "academy" | "planner"
  title: string
  scriptText: string
  language: "en" | "zh" | "es"
  style?: "presenter" | "cinematic"
  topicId?: string
  planItemId?: string
  createdAt: string
}

const STORAGE_KEY = "nextgen_v6_script_handoff_v1"

export function saveScriptHandoff(
  payload: Omit<ScriptHandoffPayload, "createdAt">
) {
  try {
    const full: ScriptHandoffPayload = {
      ...payload,
      createdAt: new Date().toISOString(),
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(full))
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function consumeScriptHandoff(): ScriptHandoffPayload | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    sessionStorage.removeItem(STORAGE_KEY)
    const parsed = JSON.parse(raw) as Partial<ScriptHandoffPayload>
    if (!parsed || typeof parsed.scriptText !== "string") return null
    return {
      source: parsed.source === "planner" ? "planner" : "academy",
      title: typeof parsed.title === "string" ? parsed.title : "",
      scriptText: parsed.scriptText,
      language:
        parsed.language === "zh" || parsed.language === "es"
          ? parsed.language
          : "en",
      style:
        parsed.style === "cinematic" || parsed.style === "presenter"
          ? parsed.style
          : undefined,
      topicId: typeof parsed.topicId === "string" ? parsed.topicId : undefined,
      planItemId:
        typeof parsed.planItemId === "string" ? parsed.planItemId : undefined,
      createdAt:
        typeof parsed.createdAt === "string"
          ? parsed.createdAt
          : new Date().toISOString(),
    }
  } catch {
    return null
  }
}

export function clearScriptHandoff(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage access errors in restricted environments
  }
}
