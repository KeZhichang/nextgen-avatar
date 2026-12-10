import assert from "node:assert/strict"
import { test } from "node:test"
import { matchesAuthorizationStatement } from "../api/_lib/authorization-speech.ts"

test("accepts natural authorization wording without an exact script", () => {
  for (const statement of [
    "My name is Sarah. I authorize 2301 Pictures to create and use my AI avatar and voice.",
    "I consent to use of my voice for the video.",
    "My likeness and my voice can be used. I agree to this.",
    "I give permission to use my image.",
    "I give you my permission to use my voice.",
    "I am authorizing use of my likeness.",
    "I hereby authorise you to create my avatar.",
  ]) assert.equal(matchesAuthorizationStatement(statement), true, statement)
})

test("rejects silence, unrelated speech and explicit refusal", () => {
  for (const statement of [
    "", "Hello, this is my video.", "I agree to watch the video.", "I authorize this.",
    "I do not authorize the use of my voice or avatar.",
    "I don't consent to using my voice.",
    "I refuse to authorize use of my image.",
    "I authorize my avatar but withdraw my consent.",
  ]) assert.equal(matchesAuthorizationStatement(statement), false, statement)
})
