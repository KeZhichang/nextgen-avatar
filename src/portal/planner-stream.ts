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

  let completed = false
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
    if (eventName === "error") throw new Error("planner_failed")
    const parsed = JSON.parse(dataParts.join("\n")) as Record<string, unknown>
    onEvent(eventName, parsed)
    if (eventName === "done") completed = true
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
  if (!completed) throw new Error("incomplete_planner_stream")
}
