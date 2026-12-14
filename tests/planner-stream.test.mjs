import assert from "node:assert/strict"
import test from "node:test"
import { consumeSseStream } from "../src/portal/planner-stream.ts"

const item = 'event: item\ndata: {"item":{"scriptText":"稿件"}}\n\n'
const done = "event: done\ndata: {}\n\n"
const failure = 'event: error\ndata: {"message":"provider detail"}\n\n'

test("正常收到完成事件后返回", async () => {
  const events = []
  await consumeSseStream(new Response(item + done), (event) => events.push(event))
  assert.deepEqual(events, ["item", "done"])
})

for (const [name, body] of [
  ["接口报错", failure],
  ["收到稿件后报错", item + failure],
  ["稿件流中断", item],
  ["改稿流中断", 'event: delta\ndata: {"text":"半句"}\n\n'],
  ["空响应", ""],
  ["事件内容损坏", "event: item\ndata: {\n\n" + done],
]) {
  test(name + "时拒绝保存结果", async () => {
    await assert.rejects(consumeSseStream(new Response(body), () => {}))
  })
}
