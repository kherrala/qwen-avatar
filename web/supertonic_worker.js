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

async function getRawStyleJson(voice) {
  const rawKey = `__raw_${voice}`;
  if (!styles.has(rawKey)) {
    const resp = await fetchCached(`${baseUrl}/voice_styles/${voice}.json`);
    styles.set(rawKey, await resp.json());
  }
  return styles.get(rawKey);
}

/**
 * Parse a blend spec like "M4*0.65+M1*0.35" into normalized [{ name, w }].
 */
function parseBlendSpec(spec) {
  const terms = String(spec || "F1").split("+").map((part) => {
    const [name, wStr] = part.trim().split("*");
    return { name: (name || "F1").trim(), weight: wStr !== undefined ? parseFloat(wStr) : 1.0 };
  }).filter((t) => t.name && Number.isFinite(t.weight) && t.weight > 0);
  if (!terms.length) return [{ name: "F1", w: 1.0 }];
  const wSum = terms.reduce((acc, t) => acc + t.weight, 0) || 1.0;
  return terms.map((t) => ({ name: t.name, w: t.weight / wSum }));
}

async function buildBlendedTensor(spec, field) {
  const terms = parseBlendSpec(spec);
  const loaded = await Promise.all(terms.map(async (t) => ({
    w: t.w,
    json: await getRawStyleJson(t.name),
  })));
  const dims = loaded[0].json[field].dims;
  const firstFlat = Float32Array.from(loaded[0].json[field].data.flat(Infinity));
  const out = new Float32Array(firstFlat.length);
  for (const item of loaded) {
    const flat = Float32Array.from(item.json[field].data.flat(Infinity));
    for (let i = 0; i < out.length; i++) out[i] += flat[i] * item.w;
  }
  return new ort.Tensor("float32", out, dims);
}

/**
 * Resolve a single Supertonic style ("M4"), a weighted blend ("M4*0.68+M1*0.32"),
 * OR a split timbre/rhythm blend ("ttl=M4*0.65+M1*0.35|dp=M3*0.50+M4*0.50")!
 */
async function getStyle(voiceSpec) {
  const key = String(voiceSpec || "F1").trim();
  if (styles.has(key)) return styles.get(key);

  if (key.includes("|") && (key.includes("ttl=") || key.includes("dp="))) {
    let ttlSpec = "M4";
    let dpSpec = "M4";
    for (const seg of key.split("|")) {
      const s = seg.trim();
      if (s.startsWith("ttl=")) ttlSpec = s.slice(4).trim();
      else if (s.startsWith("dp=")) dpSpec = s.slice(3).trim();
    }
    const [ttl, dp] = await Promise.all([
      buildBlendedTensor(ttlSpec, "style_ttl"),
      buildBlendedTensor(dpSpec, "style_dp"),
    ]);
    const blended = { ttl, dp };
    styles.set(key, blended);
    return blended;
  }

  if (key.includes("+") || key.includes("*")) {
    const [ttl, dp] = await Promise.all([
      buildBlendedTensor(key, "style_ttl"),
      buildBlendedTensor(key, "style_dp"),
    ]);
    const blended = { ttl, dp };
    styles.set(key, blended);
    return blended;
  }

  const json = await getRawStyleJson(key);
  const tensorStyle = tts.makeStyle(json);
  styles.set(key, tensorStyle);
  return tensorStyle;
}

function prefetchAllStylesInBackground() {
  const all = ["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5"];
  Promise.allSettled(all.map((v) => getRawStyleJson(v))).catch(() => {});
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
  status("Loading config & models…");
  const [cfgs, indexer] = await Promise.all([
    fetchCached(`${baseUrl}/onnx/tts.json`).then((r) => r.json()),
    fetchCached(`${baseUrl}/onnx/unicode_indexer.json`).then((r) => r.json()),
  ]);

  // Download all 4 ONNX weights in parallel instead of sequentially (~2x faster cold start)
  let loadedCount = 0;
  const weights = {};
  await Promise.all(MODELS.map(async ([key, file]) => {
    const buf = await (await fetchCached(`${baseUrl}/onnx/${file}`)).arrayBuffer();
    weights[key] = new Uint8Array(buf);
    loadedCount++;
    status(`Loaded ${loadedCount}/${MODELS.length} models…`);
  }));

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
      // Fast 1-step warm-up compiles shaders / kernels and verifies sane audio
      const warm = await tts.synthesize("Hei.", "fi", await getStyle("M4"), { steps: 1 });
      if (!warm.length || !warm.every(Number.isFinite)) throw new Error("warm-up produced invalid audio");
      activeProvider = provider;
      postMessage({ type: "ready", backend: provider, sampleRate: tts.sampleRate });
      // Pre-fetch all 10 voice style JSONs in background so preset switching has zero fetch lag
      prefetchAllStylesInBackground();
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
    const style = await getStyle(voice);
    if (id <= cancelledUpTo) return;
    // 5 flow-matching steps on WebGPU (4 on WASM) cuts voice-switch latency ~40% with natural quality
    const effSteps = activeProvider === "wasm" ? Math.min(steps || 5, 4) : (steps || 5);
    const samples = await tts.synthesize(text, lang, style, {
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
