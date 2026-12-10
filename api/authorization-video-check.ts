import type { IncomingMessage, ServerResponse } from "node:http"
import * as SpeechSDK from "microsoft-cognitiveservices-speech-sdk"
import { createClient } from "@supabase/supabase-js"

import { applyPublicCors } from "./_lib/cors.js"
import { resolveRuntimeEnv } from "./_lib/env.js"

type Req = IncomingMessage & { body?: unknown }

const MAX_JSON_BYTES = 2_050_000
const MAX_WAV_BYTES = 44 + 45 * 16_000 * 2
const MIN_WAV_BYTES = 44 + 10 * 16_000 * 2
const rateWindows = new Map<string, { since: number; count: number }>()

function sendJson(res: ServerResponse, status: number, body: object) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  res.end(JSON.stringify(body))
}

async function readJson(req: Req): Promise<Record<string, unknown>> {
  if (req.body !== undefined && !Buffer.isBuffer(req.body)) {
    const data = typeof req.body === "string" ? JSON.parse(req.body) : req.body
    if (Buffer.byteLength(JSON.stringify(data)) > MAX_JSON_BYTES) throw new Error("too_large")
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("invalid")
    return data as Record<string, unknown>
  }
  const chunks: Buffer[] = []
  let total = 0
  for await (const part of req) {
    const chunk = Buffer.isBuffer(part) ? part : Buffer.from(part)
    total += chunk.length
    if (total > MAX_JSON_BYTES) throw new Error("too_large")
    chunks.push(chunk)
  }
  const data: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"))
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("invalid")
  return data as Record<string, unknown>
}

function parseWav(value: unknown): Buffer | null {
  if (typeof value !== "string" || value.length > Math.ceil(MAX_WAV_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null
  const bytes = Buffer.from(value, "base64")
  if (bytes.length < MIN_WAV_BYTES || bytes.length > MAX_WAV_BYTES) return null
  if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WAVE" || bytes.toString("ascii", 12, 16) !== "fmt " || bytes.toString("ascii", 36, 40) !== "data") return null
  if (bytes.readUInt32LE(4) !== bytes.length - 8 || bytes.readUInt32LE(16) !== 16 || bytes.readUInt16LE(20) !== 1 || bytes.readUInt16LE(22) !== 1 || bytes.readUInt32LE(24) !== 16_000 || bytes.readUInt32LE(28) !== 32_000 || bytes.readUInt16LE(32) !== 2 || bytes.readUInt16LE(34) !== 16 || bytes.readUInt32LE(40) !== bytes.length - 44 || (bytes.length - 44) % 2 !== 0) return null
  return bytes
}

/** Heuristic only: a human must still review the authorization material. */
export function matchesAuthorizationStatement(transcript: string, context: "self" | "third_party"): boolean {
  const text = transcript.toLowerCase()
    .replace(/[’']/g, "")
    .replace(/\ba[. ]+i\b/g, "ai")
    .replace(/\b(?:twenty[ -]three[ -](?:oh|zero)[ -]one|two thousand three hundred (?:and )?one)\b/g, "2301")
    .replace(/[^a-z0-9]+/g, " ").trim()
  const words = text.split(/\s+/)
  // Reject negation conservatively: checking for keywords alone could accept a refusal.
  if (/\b(?:no|not|never|without|cannot|cant|dont|wont|shouldnt|wouldnt|couldnt|isnt|arent|deny|denies|denied|denying|denial|refus(?:e|es|ed|ing|al)|declin(?:e|es|ed|ing)|revok(?:e|es|ed|ing)|revocation|withdraw(?:s|n|al|ing)?|withh(?:old(?:s|ing)?|eld))\b/.test(text)) return false
  function matchAfter(phrase: string, start: number, tolerance: number): number {
    const expected = phrase.split(" ")
    for (let i = start; i < words.length; i++) {
      let matched = 0
      let end = i
      for (; end < words.length && end < i + expected.length + tolerance; end++) {
        if (words[end] === expected[matched]) matched++
        if (matched === expected.length) return end + 1
      }
    }
    return -1
  }
  const intro = matchAfter("my name is", 0, 1)
  if (intro < 0) return false
  const identity = matchAfter("i am the person whose likeness and voice will be used", intro + 1, 4)
  if (identity < 0) return false
  let next = identity
  if (context === "third_party") {
    next = matchAfter("the purchasing client is", next, 2)
    if (next < 0) return false
    next++ // At least one word naming the client before the authorization.
  }
  const authorize = matchAfter("i authorize", next, 1)
  if (authorize < 0) return false
  const organization = matchAfter("2301 pictures", authorize, 2)
  if (organization < 0) return false
  const grant = matchAfter("to create and use an ai avatar and ai voice of me", organization, 4)
  if (grant < 0) return false
  const purpose = matchAfter("for the videos requested by", grant, 3)
  if (purpose < 0 || purpose >= words.length) return false
  return context === "third_party" || words[purpose] === "me"
}

function transcribePcm(pcm: Buffer, key: string, region: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const config = SpeechSDK.SpeechConfig.fromSubscription(key, region)
    config.speechRecognitionLanguage = "en-US"
    const stream = SpeechSDK.AudioInputStream.createPushStream(SpeechSDK.AudioStreamFormat.getWaveFormatPCM(16_000, 16, 1))
    const audio = SpeechSDK.AudioConfig.fromStreamInput(stream)
    const recognizer = new SpeechSDK.SpeechRecognizer(config, audio)
    const phrases: string[] = []
    let complete = false
    const timer = setTimeout(() => finish(new Error("timeout")), 60_000)
    function finish(error?: Error) {
      if (complete) return
      complete = true
      clearTimeout(timer)
      recognizer.close()
      audio.close()
      if (error) reject(error)
      else resolve(phrases.join(" "))
    }
    recognizer.recognized = (_sender, event) => {
      if (event.result.reason === SpeechSDK.ResultReason.RecognizedSpeech && event.result.text) phrases.push(event.result.text)
    }
    recognizer.canceled = (_sender, event) => {
      if (event.reason === SpeechSDK.CancellationReason.Error) finish(new Error("speech_failed"))
    }
    recognizer.sessionStopped = () => finish()
    recognizer.startContinuousRecognitionAsync(() => {
      const arrayBuffer = pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength) as ArrayBuffer
      stream.write(arrayBuffer)
      stream.close()
    }, () => finish(new Error("speech_failed")))
  })
}

async function transcribeDeepgram(wav: Buffer, key: string): Promise<string> {
  const response = await fetch("https://api.deepgram.com/v1/listen?model=nova-3&language=en-US&mip_opt_out=true", {
    method: "POST",
    headers: {
      Authorization: `Token ${key}`,
      "Content-Type": "audio/wav",
    },
    body: new Uint8Array(wav),
    signal: AbortSignal.timeout(50_000),
  })
  if (!response.ok) throw new Error("speech_failed")
  const result: unknown = await response.json()
  const transcript = (result as {
    results?: { channels?: Array<{ alternatives?: Array<{ transcript?: unknown }> }> }
  })?.results?.channels?.[0]?.alternatives?.[0]?.transcript
  if (typeof transcript !== "string") throw new Error("speech_failed")
  return transcript
}

export async function handleAuthorizationVideoCheck(req: Req, res: ServerResponse, env: Record<string, string | undefined> = process.env) {
  if (applyPublicCors(req, res, env)) return
  if (req.method !== "POST") return sendJson(res, 405, { passed: false, code: "method_not_allowed" })

  const runtime = resolveRuntimeEnv(env)
  if (!(runtime.isLocal && runtime.dataMode === "mock")) {
    const authorization = req.headers.authorization || ""
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : ""
    if (!token || !runtime.supabaseUrl || !runtime.supabaseAnonKey) {
      return sendJson(res, 401, { passed: false, code: "authentication_required" })
    }
    try {
      const client = createClient(runtime.supabaseUrl, runtime.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } })
      const { data, error } = await client.auth.getUser(token)
      if (error || !data.user) return sendJson(res, 401, { passed: false, code: "authentication_required" })
    } catch {
      return sendJson(res, 503, { passed: false, code: "authentication_unavailable" })
    }
  }

  // Best-effort per-instance limit only. Production public links need a server-verifiable token and shared rate limiting.
  const ip = req.socket.remoteAddress || "unknown"
  const now = Date.now()
  for (const [id, entry] of rateWindows) if (now - entry.since > 60_000) rateWindows.delete(id)
  const entry = rateWindows.get(ip)
  if (entry && now - entry.since < 60_000 && entry.count >= 10) return sendJson(res, 429, { passed: false, code: "rate_limited" })
  if (!entry || now - entry.since >= 60_000) rateWindows.set(ip, { since: now, count: 1 })
  else entry.count++

  const deepgramKey = env.DEEPGRAM_API_KEY?.trim() || ""
  const key = env.AZURE_SPEECH_KEY?.trim() || ""
  const region = env.AZURE_SPEECH_REGION?.trim().toLowerCase() || ""
  if (!deepgramKey && (!key || !/^[a-z0-9]{3,32}$/.test(region))) return sendJson(res, 503, { passed: false, code: "speech_not_configured" })

  let body: Record<string, unknown>
  try { body = await readJson(req) } catch { return sendJson(res, 400, { passed: false, code: "invalid_request" }) }
  const wav = parseWav(body.audioBase64)
  if (!wav || (body.context !== "self" && body.context !== "third_party")) return sendJson(res, 422, { passed: false, code: "invalid_audio" })
  try {
    const transcript = deepgramKey
      ? await transcribeDeepgram(wav, deepgramKey)
      : await transcribePcm(wav.subarray(44), key, region)
    if (!matchesAuthorizationStatement(transcript, body.context)) return sendJson(res, 422, { passed: false, code: "speech_mismatch" })
    return sendJson(res, 200, { passed: true })
  } catch {
    return sendJson(res, 503, { passed: false, code: "speech_unavailable" })
  }
}

export default function handler(req: Req, res: ServerResponse) {
  return handleAuthorizationVideoCheck(req, res)
}
