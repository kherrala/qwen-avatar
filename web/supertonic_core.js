/**
 * Supertonic 3 text-to-speech inference pipeline (31 languages incl. Finnish + English).
 * Runtime-agnostic: pass in the `ort` namespace (onnxruntime-web in the browser worker).
 * Ported from supertone-inc/supertonic web/helper.js (MIT), flattened to typed arrays
 * for single-utterance synthesis.
 */
export const SUPERTONIC_LANGS = [
  "en", "ko", "ja", "ar", "bg", "cs", "da", "de", "el", "es", "et", "fi", "fr", "hi", "hr", "hu",
  "id", "it", "lt", "lv", "nl", "pl", "pt", "ro", "ru", "sk", "sl", "sv", "tr", "uk", "vi",
];

export const SUPERTONIC_VOICES = ["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5"];

const EMOJI_RE = /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]+/gu;

const CHAR_REPLACEMENTS = {
  "–": "-", "‑": "-", "—": "-", "_": " ",
  "“": '"', "”": '"', "‘": "'", "’": "'", "´": "'", "`": "'",
  "[": " ", "]": " ", "|": " ", "/": " ", "#": " ", "→": " ", "←": " ",
};

/** Normalize raw text exactly like the reference implementation and wrap it in language tags. */
export function preprocessText(text, lang) {
  if (!SUPERTONIC_LANGS.includes(lang)) {
    throw new Error(`Supertonic does not support language "${lang}"`);
  }
  let t = text.normalize("NFKD").replace(EMOJI_RE, "");
  for (const [k, v] of Object.entries(CHAR_REPLACEMENTS)) t = t.replaceAll(k, v);
  t = t.replace(/[♥☆♡©\\]/g, "");
  t = t.replaceAll("@", " at ");
  t = t.replace(/ ([,.!?;:'])/g, "$1");
  t = t.replace(/"{2,}/g, '"').replace(/'{2,}/g, "'");
  t = t.replace(/\s+/g, " ").trim();
  if (!t) return "";
  // The model expects sentence-final punctuation
  if (!/[.!?;:,'"')\]}…。」』】〉》›»]$/.test(t)) t += ".";
  return `<${lang}>${t}</${lang}>`;
}

/** Split long text on sentence boundaries so each chunk stays within the model's comfortable length. */
export function chunkText(text, maxLen = 300) {
  const chunks = [];
  for (const paragraph of text.trim().split(/\n\s*\n+/)) {
    let current = "";
    for (const sentence of paragraph.trim().split(/(?<=[.!?])\s+/)) {
      if (!sentence) continue;
      if (current.length + sentence.length + 1 <= maxLen) {
        current += (current ? " " : "") + sentence;
      } else {
        if (current) chunks.push(current);
        current = sentence;
      }
    }
    if (current) chunks.push(current);
  }
  return chunks;
}

function gaussianNoise(n) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // Box-Muller transform
    const u1 = Math.max(1e-4, Math.random());
    const u2 = Math.random();
    out[i] = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }
  return out;
}

// GPU-resident tensors are not garbage collected; CPU tensors need no cleanup
function releaseTensor(tensor) {
  if (tensor.location && tensor.location !== "cpu") tensor.dispose();
}

export class Supertonic {
  /**
   * @param ort       onnxruntime namespace (needs `Tensor`)
   * @param cfgs      parsed onnx/tts.json
   * @param indexer   parsed onnx/unicode_indexer.json (code point -> token id)
   * @param sessions  { durationPredictor, textEncoder, vectorEstimator, vocoder } InferenceSessions
   */
  constructor(ort, cfgs, indexer, sessions) {
    this.ort = ort;
    this.indexer = indexer;
    this.sessions = sessions;
    this.sampleRate = cfgs.ae.sample_rate;
    this.chunkSize = cfgs.ae.base_chunk_size * cfgs.ttl.chunk_compress_factor;
    this.latentDim = cfgs.ttl.latent_dim * cfgs.ttl.chunk_compress_factor;
  }

  /** Build reusable style tensors from a parsed voice_styles/*.json preset. */
  makeStyle(json) {
    const toTensor = (s) => new this.ort.Tensor("float32", Float32Array.from(s.data.flat(Infinity)), s.dims);
    return { ttl: toTensor(json.style_ttl), dp: toTensor(json.style_dp) };
  }

  _textToIds(text, lang) {
    const ids = [];
    for (const ch of preprocessText(text, lang)) {
      const id = this.indexer[ch.codePointAt(0)];
      if (id !== undefined && id >= 0) ids.push(BigInt(id));
    }
    return BigInt64Array.from(ids);
  }

  async _synthesizeChunk(text, lang, style, steps, speed, shouldAbort) {
    const { Tensor } = this.ort;
    const ids = this._textToIds(text, lang);
    if (!ids.length) return new Float32Array(0);

    const textIds = new Tensor("int64", ids, [1, ids.length]);
    const textMask = new Tensor("float32", new Float32Array(ids.length).fill(1), [1, 1, ids.length]);

    const dpOut = await this.sessions.durationPredictor.run({
      text_ids: textIds, style_dp: style.dp, text_mask: textMask,
    });
    const duration = dpOut.duration.data[0] / speed;

    const wavLen = Math.floor(duration * this.sampleRate);
    const latentLen = Math.floor((wavLen + this.chunkSize - 1) / this.chunkSize);
    if (latentLen <= 0) return new Float32Array(0);
    const latentMask = new Tensor("float32", new Float32Array(latentLen).fill(1), [1, 1, latentLen]);
    const totalStep = new Tensor("float32", Float32Array.of(steps), [1]);

    const encOut = await this.sessions.textEncoder.run({
      text_ids: textIds, style_ttl: style.ttl, text_mask: textMask,
    });
    const textEmb = encOut.text_emb;

    // Flow-matching denoising loop. Intermediate tensors are passed straight back in, so sessions
    // created with GPU output locations keep the latent on the GPU with no per-step readback.
    let xt = new Tensor("float32", gaussianNoise(this.latentDim * latentLen), [1, this.latentDim, latentLen]);
    try {
      for (let step = 0; step < steps; step++) {
        if (shouldAbort && shouldAbort()) return null;
        const out = await this.sessions.vectorEstimator.run({
          noisy_latent: xt,
          text_emb: textEmb,
          style_ttl: style.ttl,
          latent_mask: latentMask,
          text_mask: textMask,
          current_step: new Tensor("float32", Float32Array.of(step), [1]),
          total_step: totalStep,
        });
        releaseTensor(xt);
        xt = out.denoised_latent;
      }
      if (shouldAbort && shouldAbort()) return null;

      const vocOut = await this.sessions.vocoder.run({ latent: xt });
      return vocOut.wav_tts.data.slice(0, wavLen);
    } finally {
      releaseTensor(xt);
      releaseTensor(textEmb);
    }
  }

  /**
   * Synthesize mono PCM at `this.sampleRate`.
   * Returns a Float32Array, or null when `shouldAbort()` turned true mid-synthesis.
   */
  async synthesize(text, lang, style, { steps = 8, speed = 1.05, silence = 0.3, shouldAbort = null } = {}) {
    const parts = [];
    for (const chunk of chunkText(text)) {
      const wav = await this._synthesizeChunk(chunk, lang, style, steps, speed, shouldAbort);
      if (wav === null) return null;
      if (wav.length) parts.push(wav);
    }
    if (parts.length <= 1) return parts[0] || new Float32Array(0);

    const gap = Math.floor(silence * this.sampleRate);
    const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0) + gap * (parts.length - 1));
    let offset = 0;
    for (const p of parts) {
      out.set(p, offset);
      offset += p.length + gap;
    }
    return out;
  }
}
