/**
 * Main-thread client for the Supertonic 3 in-browser neural TTS worker.
 * Text never leaves the device: weights are served from /assets/supertonic3 and run locally.
 */
import { SUPERTONIC_LANGS, SUPERTONIC_VOICES } from "./supertonic_core.js";

export { SUPERTONIC_VOICES };

export class SupertonicTTS {
  constructor({ baseUrl = "/assets/supertonic3", backend = "auto", onStatus, onBusy } = {}) {
    this.onBusy = onBusy || (() => {}); // (busy: boolean) fired when synthesis starts / fully drains
    this.busy = false;
    this.baseUrl = new URL(baseUrl, window.location.href).href.replace(/\/$/, "");
    this.preferredBackend = backend; // "auto" (WebGPU only) | "webgpu" | "wasm" (slower than real time)
    this.onStatus = onStatus || (() => {});
    this.state = "idle"; // idle | loading | ready | error
    this.backend = "";
    this.steps = 5;
    this.worker = null;
    this.nextId = 1;
    this.pending = new Map();
  }

  get ready() {
    return this.state === "ready";
  }

  /** Maps a BCP-47 tag like "fi-FI" to a Supertonic language code, or null when unsupported. */
  langCode(lang) {
    const code = (lang || "").split("-")[0].toLowerCase();
    return SUPERTONIC_LANGS.includes(code) ? code : null;
  }

  /** Start downloading + compiling the model (idempotent). */
  load() {
    if (this.state !== "idle") return;
    this.state = "loading";
    this.onStatus("loading", "Starting…");
    try {
      this.worker = new Worker(new URL("./supertonic_worker.js?v=blend2", import.meta.url), { type: "module" });
    } catch (err) {
      this._fail(String(err?.message || err));
      return;
    }
    this.worker.onmessage = ({ data }) => this._onMessage(data);
    this.worker.onerror = (ev) => this._fail(ev.message || "worker failed to start");
    this.worker.postMessage({ type: "load", baseUrl: this.baseUrl, backend: this.preferredBackend });
  }

  _fail(message) {
    this.state = "error";
    this.onStatus("error", message);
    for (const { reject } of this.pending.values()) reject(new Error(message));
    this.pending.clear();
    this._syncBusy();
  }

  _syncBusy() {
    const busy = this.pending.size > 0;
    if (busy === this.busy) return;
    this.busy = busy;
    this.onBusy(busy);
  }

  _onMessage(data) {
    if (data.type === "status") {
      this.onStatus("loading", data.detail);
    } else if (data.type === "ready") {
      this.state = "ready";
      this.backend = data.backend;
      this.onStatus("ready", data.backend === "webgpu" ? "WebGPU" : "WASM");
    } else if (data.type === "error") {
      this._fail(data.message);
    } else if (data.type === "audio" || data.type === "failed") {
      const job = this.pending.get(data.id);
      if (!job) return;
      this.pending.delete(data.id);
      this._syncBusy();
      if (data.type === "audio") job.resolve(data);
      else job.reject(new Error(data.message));
    }
  }

  /** Resolves with { samples: Float32Array, sampleRate, synthMs }. Rejects when cancelled or failed. */
  synthesize(text, { lang, voice = "F1", speed = 1.05 } = {}) {
    if (!this.ready) return Promise.reject(new Error("Supertonic is not ready"));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this._syncBusy();
      this.worker.postMessage({ type: "synthesize", id, text, lang, voice, speed, steps: this.steps });
    });
  }

  /** Abandon every queued / in-flight utterance (barge-in). */
  cancelAll() {
    if (!this.worker || !this.pending.size) return;
    this.worker.postMessage({ type: "cancel", upTo: this.nextId - 1 });
    for (const { reject } of this.pending.values()) reject(new Error("cancelled"));
    this.pending.clear();
    this._syncBusy();
  }
}
