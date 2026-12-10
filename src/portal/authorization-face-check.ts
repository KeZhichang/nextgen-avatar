import { FaceDetector } from "@mediapipe/tasks-vision"
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_internal.js?url"
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url"

type FaceSamples = { checked: number; found: number }

let detectorPromise: Promise<FaceDetector> | undefined

export function getAuthorizationFaceDetector(): Promise<FaceDetector> {
  if (!detectorPromise) {
    detectorPromise = FaceDetector.createFromOptions(
      { wasmLoaderPath, wasmBinaryPath },
      {
        baseOptions: { modelAssetPath: "/models/blaze-face-short-range.tflite", delegate: "CPU" },
        runningMode: "IMAGE",
        minDetectionConfidence: 0.5,
      }
    ).catch((error: unknown) => {
      detectorPromise = undefined
      throw error
    })
  }
  return detectorPromise
}

export function hasEnoughFaceSamples(samples: FaceSamples): boolean {
  return samples.checked >= 3 && samples.found >= 2 && samples.found / samples.checked >= 0.3
}

function waitForVideoEvent(video: HTMLVideoElement, event: "loadedmetadata" | "seeked"): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => finish(false), 10_000)
    function finish(success: boolean) {
      window.clearTimeout(timeout)
      video.removeEventListener(event, onSuccess)
      video.removeEventListener("error", onError)
      if (success) resolve()
      else reject(new Error("face_check_unavailable"))
    }
    function onSuccess() { finish(true) }
    function onError() { finish(false) }
    video.addEventListener(event, onSuccess, { once: true })
    video.addEventListener("error", onError, { once: true })
  })
}

/** Analyze several frames of the selected file, without sending them to a service. */
export async function checkAuthorizationVideoFaces(blob: Blob, duration: number): Promise<boolean> {
  const detector = await getAuthorizationFaceDetector()
  const video = document.createElement("video")
  const url = URL.createObjectURL(blob)
  video.muted = true
  video.playsInline = true
  video.preload = "auto"
  try {
    const metadata = waitForVideoEvent(video, "loadedmetadata")
    video.src = url
    await metadata
    const samples: FaceSamples = { checked: 0, found: 0 }
    for (const fraction of [0.15, 0.32, 0.5, 0.68, 0.85]) {
      const seeked = waitForVideoEvent(video, "seeked")
      video.currentTime = Math.max(0.05, duration * fraction)
      await seeked
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) {
        throw new Error("face_check_unavailable")
      }
      samples.checked++
      if (detector.detect(video).detections.length > 0) samples.found++
    }
    return hasEnoughFaceSamples(samples)
  } finally {
    video.removeAttribute("src")
    video.load()
    URL.revokeObjectURL(url)
  }
}
