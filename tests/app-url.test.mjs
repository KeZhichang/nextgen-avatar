import test from "node:test"
import assert from "node:assert/strict"
import { publicAppBase } from "../api/_lib/app-url.ts"

test("payment return URLs preserve a configured portal path", () => {
  assert.equal(publicAppBase("https://www.nextgenavatar.com/app/", false), "https://www.nextgenavatar.com/app")
  assert.equal(publicAppBase("https://example.com/", false), "https://example.com")
  assert.equal(publicAppBase("http://localhost:5173/app", true), "http://localhost:5173/app")
})

test("payment return base rejects unsafe URLs", () => {
  for (const url of ["http://example.com/app", "https://user:pass@example.com/app", "https://example.com/app?x=1", "https://example.com/app#fragment"]) {
    assert.throws(() => publicAppBase(url, false))
  }
  assert.throws(() => publicAppBase("http://localhost:5173/app", false))
})
