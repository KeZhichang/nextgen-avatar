import test from "node:test"
import assert from "node:assert/strict"
import { Readable } from "node:stream"
import { handleContentPlannerRequest } from "../api/content-planner/index.ts"

test("planner respects the selected count in JSON and streamed results", async (t) => {
  const env = {
    VITE_APP_ENV: "local",
    VITE_DATA_MODE: "mock",
    DEEPSEEK_API_KEY: "fixture",
    ZHIXIN_API_KEY: "fixture",
    OPENCODE_API_KEY: "fixture",
  }
  t.mock.method(globalThis, "fetch", async (_, options) => {
    if (!options?.body) return Response.json({ data: [] })
    const body = JSON.parse(options.body)
    const prompt = body.messages.at(-1).content
    const count = Number(prompt.match(/Generate EXACTLY (\d+)/)[1])
    const items = Array.from({ length: count }, (_, i) => ({
      title: "Topic " + i,
      scriptText: "Example script " + i,
    }))
    if (body.stream) {
      const content = items.map(item => JSON.stringify(item)).join("\n") + "\n"
      const event = JSON.stringify({ choices: [{ delta: { content } }] })
      return new Response("data: " + event + "\n\ndata: [DONE]\n\n", {
        headers: { "Content-Type": "text/event-stream" },
      })
    }
    return Response.json({ choices: [{ message: { content: JSON.stringify({ items }) } }] })
  })
  for (const stream of [true, false]) {
    for (const [count, expected, action = "generate_plan"] of [
      [4, 4], [8, 8], [12, 12], [16, 12], [undefined, 4], [12, 1, "replace_item"],
    ]) {
      const req = Object.assign(Readable.from([JSON.stringify({ action, count, stream })]), {
        method: "POST", headers: {},
      })
      let result = ""
      const res = {
        setHeader() {},
        write(value) { result += value },
        end(value) { result += value ?? "" },
      }
      await handleContentPlannerRequest(req, res, env)
      assert.equal(res.statusCode, 200, result.slice(0, 150))
      const actual = stream ? (result.match(/^event: item$/gm) ?? []).length : JSON.parse(result).items.length
      assert.equal(actual, expected, result.slice(0, 150))
    }
  }
})
