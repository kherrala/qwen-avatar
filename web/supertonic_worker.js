/**
 * Supertonic 3 TTS Web Worker: keeps ONNX inference (WebGPU, optional WASM) off the render thread
 * so the avatar keeps animating at 60 FPS while speech is synthesized.
 *
 * Messages in:  { type: "load", baseUrl, backend }
 *               { type: "synthesize", id, text, lang, voice, speed, steps }
 *               { type: "cancel", upTo }            // drop every job with id <= upTo
 * Messages out: { type: "status", detail } | { type: "ready", backend, sampleRate } | { type: "error", message }
 *               { type: "audio", id, samples, sampleRate, visemes, synthMs } | { type: "failed", id, message }
 */
import * as ort from "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.bundle.min.mjs";
import { Supertonic } from "./supertonic_core.js";
import { alignVisemes } from "./lipsync_align.js";

const ORT_DIST = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";
ort.env.wasm.wasmPaths = ORT_DIST;
ort.env.wasm.numThreads = 1;   // Avoid SharedArrayBuffer / cross-origin pthread worker failures without COOP/COEP
ort.env.wasm.proxy = false;    // Already running inside a dedicated Web Worker

const CACHE_NAME = "supertonic3-v1";
const MODELS = [
  ["durationPredictor", "duration_predictor.onnx"],
  ["textEncoder", "text_encoder.onnx"],
  ["vectorEstimator", "vector_estimator.onnx"],
  ["vocoder", "vocoder.onnx"],
];
const GPU_RESIDENT_OUTPUTS = new Set(["textEncoder", "vectorEstimator"]);

let baseUrl = "";
let backend = "auto"; // "auto" (WebGPU -> WASM fallback) | "webgpu" | "wasm"
let activeProvider = "";
let tts = null;
let cancelledUpTo = 0;
let jobChain = Promise.resolve();
const styles = new Map();

// Persist the ~400 MB of weights in Cache Storage so later visits skip the download entirely
async function fetchCached(url) {
  let cache = null;
  try { cache = await caches.open(CACHE_NAME); } catch (_) {}
  let resp = cache ? await cache.match(url) : null;
  if (!resp) {
    resp = await fetch(url);
    if (!resp.ok) throw new Error(`${url}: HTTP ${resp.status}`);
    if (cache) cache.put(url, resp.clone()).catch(() => {});
  }
  return resp;
}

async function getStyle(voice) {
  if (!styles.has(voice)) {
    const resp = await fetchCached(`${baseUrl}/voice_styles/${voice}.json`);
    styles.set(voice, tts.makeStyle(await resp.json()));
  }
  return styles.get(voice);
}

async function createEngine(provider, cfgs, indexer, weights) {
  const sessions = {};
  for (const [key] of MODELS) {
    const options = { executionProviders: [provider], graphOptimizationLevel: "all" };
    // Keep the text embedding + denoising latent on the GPU between steps (no readback stalls)
    if (provider === "webgpu" && GPU_RESIDENT_OUTPUTS.has(key)) options.preferredOutputLocation = "gpu-buffer";
    sessions[key] = await ort.InferenceSession.create(weights[key], options);
  }
  return new Supertonic(ort, cfgs, indexer, sessions);
}

async function load() {
  const status = (detail) => postMessage({ type: "status", detail });
  status("Loading config…");
  const cfgs = await (await fetchCached(`${baseUrl}/onnx/tts.json`)).json();
  const indexer = await (await fetchCached(`${baseUrl}/onnx/unicode_indexer.json`)).json();

  const weights = {};
  for (let i = 0; i < MODELS.length; i++) {
    const [key, file] = MODELS[i];
    status(`Loading model ${i + 1}/${MODELS.length}…`);
    weights[key] = new Uint8Array(await (await fetchCached(`${baseUrl}/onnx/${file}`)).arrayBuffer());
  }

  let hasWebGPU = false;
  if (self.navigator?.gpu) {
    try {
      const adapter = await self.navigator.gpu.requestAdapter();
      hasWebGPU = Boolean(adapter);
    } catch (_) {
      hasWebGPU = false;
    }
  }
  const providers = backend === "auto"
    ? (hasWebGPU ? ["webgpu", "wasm"] : ["wasm"])
    : [backend];

  let lastErr = null;
  for (const provider of providers) {
    try {
      status(`Starting ${provider === "webgpu" ? "WebGPU" : "WASM"} engine…`);
      tts = await createEngine(provider, cfgs, indexer, weights);
      // Warm-up compiles shaders / kernels and verifies this backend produces sane audio
      const warm = await tts.synthesize("Hei.", "fi", await getStyle("F1"), { steps: 2 });
      if (!warm.length || !warm.every(Number.isFinite)) throw new Error("warm-up produced invalid audio");
      activeProvider = provider;
      postMessage({ type: "ready", backend: provider, sampleRate: tts.sampleRate });
      return;
    } catch (err) {
      console.warn(`[Supertonic] ${provider} init failed:`, err);
      lastErr = err;
      tts = null;
      styles.clear();
    }
  }
  throw lastErr || new Error("No usable ONNX execution provider");
}

async function synthesize({ id, text, lang, voice, speed, steps }) {
  if (id <= cancelledUpTo) return;
  try {
    if (!tts) throw new Error("Supertonic is not loaded");
    const t0 = performance.now();
    // Use 5 denoising steps on CPU WASM for faster-than-realtime synthesis, full steps on WebGPU
    const effSteps = activeProvider === "wasm" ? Math.min(steps || 8, 5) : (steps || 8);
    const samples = await tts.synthesize(text, lang, await getStyle(voice), {
      steps: effSteps,
      speed,
      shouldAbort: () => id <= cancelledUpTo,
    });
    if (samples === null) return;
    // Time each sound against the finished audio so the mouth can follow it exactly
    let visemes = null;
    try {
      visemes = alignVisemes(samples, tts.sampleRate, text, lang);
    } catch (_) {}
    postMessage(
      { type: "audio", id, samples, sampleRate: tts.sampleRate, visemes, synthMs: performance.now() - t0 },
      [samples.buffer],
    );
  } catch (err) {
    postMessage({ type: "failed", id, message: String(err?.message || err) });
  }
}

self.onmessage = ({ data }) => {
  if (data.type === "cancel") {
    cancelledUpTo = Math.max(cancelledUpTo, data.upTo);
  } else if (data.type === "load") {
    baseUrl = data.baseUrl;
    backend = data.backend || "auto";
    jobChain = jobChain
      .then(load)
      .catch((err) => postMessage({ type: "error", message: String(err?.message || err) }));
  } else if (data.type === "synthesize") {
    // Serialize jobs: one utterance on the GPU at a time, in request order
    jobChain = jobChain.then(() => synthesize(data));
  }
};
