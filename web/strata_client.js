/**
 * OpenAI-compatible Streaming Client for Strata (https://github.com/niko1221/strata)
 * Supports both local reverse-proxy (/api/strata/*) to avoid CORS and direct fetch,
 * streams tokens via SSE, strips <think>...</think> blocks & inline [expression] cues
 * from spoken TTS/display, and emits complete sentences + synchronized avatar cues
 * immediately for low-latency expressive voice replies.
 */

// Canonical mapping of inline LLM [tag] tokens -> avatar mood / gesture actions
export const EXPRESSION_CUE_MAP = {
  // Smiles & Facial Expressions (Moods)
  smile:       { type: "mood", value: "happy" },
  happy:       { type: "mood", value: "happy" },
  soft_smile:  { type: "mood", value: "smileSoft" },
  warm:        { type: "mood", value: "smileSoft" },
  gentle:      { type: "mood", value: "smileSoft" },
  grin:        { type: "mood", value: "smileBeam" },
  beam:        { type: "mood", value: "smileBeam" },
  excited:     { type: "mood", value: "smileBeam" },
  smirk:       { type: "mood", value: "smirk" },
  cheeky:      { type: "mood", value: "smirk" },
  shy:         { type: "mood", value: "smileShy" },
  blush:       { type: "mood", value: "smileShy" },
  laugh:       { type: "mood", value: "laugh" },
  chuckle:     { type: "mood", value: "laugh" },
  giggle:      { type: "mood", value: "laugh" },
  haha:        { type: "mood", value: "laugh" },
  wink:        { type: "mood", value: "wink" },
  surprised:   { type: "mood", value: "surprised" },
  wow:         { type: "mood", value: "surprised" },
  shock:       { type: "mood", value: "surprised" },
  curious:     { type: "mood", value: "curious" },
  interested:  { type: "mood", value: "curious" },
  hmm:         { type: "mood", value: "curious" },
  thinking:    { type: "mood", value: "thinking" },
  think:       { type: "mood", value: "thinking" },
  ponder:      { type: "mood", value: "thinking" },
  skeptical:   { type: "mood", value: "skeptical" },
  doubt:       { type: "mood", value: "skeptical" },
  sad:         { type: "mood", value: "sad" },
  sorry:       { type: "mood", value: "sad" },
  empathetic:  { type: "mood", value: "empathetic" },
  sympathetic: { type: "mood", value: "empathetic" },
  angry:       { type: "mood", value: "angry" },
  serious:     { type: "mood", value: "angry" },
  stern:       { type: "mood", value: "angry" },
  focus:       { type: "mood", value: "focus" },
  focused:     { type: "mood", value: "focus" },
  kiss:        { type: "mood", value: "kiss" },
  puff:        { type: "mood", value: "cheekPuff" },
  cheekpuff:   { type: "mood", value: "cheekPuff" },
  neutral:     { type: "mood", value: "neutral" },
  calm:        { type: "mood", value: "neutral" },

  // Physical Human Gestures
  nod:         { type: "gesture", value: "nodYes" },
  nod_yes:     { type: "gesture", value: "nodYes" },
  yes:         { type: "gesture", value: "nodYes" },
  shake:       { type: "gesture", value: "shakeNo" },
  shake_head:  { type: "gesture", value: "shakeNo" },
  shake_no:    { type: "gesture", value: "shakeNo" },
  sigh:        { type: "gesture", value: "sigh" },
  gasp:        { type: "gesture", value: "gasp" },
  eyeroll:     { type: "gesture", value: "eyeRoll" },
  eye_roll:    { type: "gesture", value: "eyeRoll" },
  roll_eyes:   { type: "gesture", value: "eyeRoll" },
  yawn:        { type: "gesture", value: "yawn" },
  cough:       { type: "gesture", value: "cough" },
  ahem:        { type: "gesture", value: "throatClear" },
  throat_clear:{ type: "gesture", value: "throatClear" },
  sneeze:      { type: "gesture", value: "sneeze" },
  whistle:     { type: "gesture", value: "whistle" },
  tongue:      { type: "gesture", value: "tongueOut" },
  blep:        { type: "gesture", value: "tongueOut" },
  scare:       { type: "gesture", value: "scare" },
  rage:        { type: "gesture", value: "rage" },
  fury:        { type: "gesture", value: "rage" },
  doom:        { type: "gesture", value: "doom" },
  dread:       { type: "gesture", value: "doom" },
  panic:       { type: "gesture", value: "doom" },
  manic:       { type: "gesture", value: "manic" },
  snap:        { type: "gesture", value: "manic" },
  meltdown:    { type: "gesture", value: "meltdown" },
  explode:     { type: "gesture", value: "meltdown" },
  blink:       { type: "blink",   value: "blink" },
};

export const LLM_EXPRESSION_PROMPT_GUIDE = [
  "You control a live 3D facial avatar. You may naturally place 1 to 2 inline cue tags directly before the phrase they color using ONLY these exact bracketed tags:",
  "Expressions: [smile], [soft_smile], [grin], [smirk], [shy], [laugh], [wink], [curious], [thinking], [surprised], [skeptical], [sad], [empathetic], [serious], [focus], [neutral].",
  "Gestures: [nod], [shake], [sigh], [gasp], [eyeroll].",
  "Rules: Use them sparingly and naturally (e.g. '[smile] Kiva nähdä sinut! [nod]'). Never explain, quote, or mention the tags in your reply.",
].join(" ");

function normalizeCueKey(raw) {
  return (raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

/**
 * Extract recognized [expression/gesture] cues and return { text, cues }.
 * Leaves non-cue brackets (like [1] or [notes]) intact!
 */
export function extractExpressionCues(input) {
  const cues = [];
  if (!input) return { text: "", cues };
  const cleaned = input.replace(/\[([a-zA-Z][a-zA-Z _-]{1,22})\]/g, (full, inner) => {
    const key = normalizeCueKey(inner);
    const hit = EXPRESSION_CUE_MAP[key];
    if (hit) {
      cues.push({ tag: key, ...hit });
      return " ";
    }
    return full;
  });
  return {
    text: cleaned.replace(/\s{2,}/g, " ").replace(/\s+([,.!?…;:])/g, "$1").trim(),
    cues,
  };
}

/**
 * Strip complete recognized cues AND any in-flight trailing partial "[smi..." tag while streaming.
 */
export function stripExpressionCues(input, { hideTrailingPartial = false } = {}) {
  let out = extractExpressionCues(input).text;
  if (hideTrailingPartial) {
    out = out.replace(/\s*\[[a-zA-Z _-]{0,22}$/, "").trimEnd();
  }
  return out;
}

export const AI_PROVIDER_PRESETS = {
  strata: {
    label: "🖥️ Local Strata",
    baseUrl: "http://192.168.1.36:47832",
    defaultModel: "iq3_s",
    useProxy: true,
    strataExtras: true,
    keyHint: "Optional Bearer token",
  },
  groq: {
    label: "🚀 Groq",
    baseUrl: "https://api.groq.com/openai",
    defaultModel: "llama-3.3-70b-versatile",
    useProxy: false,
    strataExtras: false,
    keyHint: "gsk_... (console.groq.com)",
  },
  openai: {
    label: "⚡ OpenAI",
    baseUrl: "https://api.openai.com",
    defaultModel: "gpt-4o-mini",
    useProxy: false,
    strataExtras: false,
    keyHint: "sk-... (platform.openai.com)",
  },
  openrouter: {
    label: "🌐 OpenRouter",
    baseUrl: "https://openrouter.ai/api",
    defaultModel: "openai/gpt-4o-mini",
    useProxy: false,
    strataExtras: false,
    keyHint: "sk-or-... (openrouter.ai)",
  },
  ollama: {
    label: "🦙 Ollama",
    baseUrl: "http://127.0.0.1:11434",
    defaultModel: "llama3.2",
    useProxy: false,
    strataExtras: false,
    keyHint: "Optional (usually empty)",
  },
  custom: {
    label: "🔧 Custom",
    baseUrl: "",
    defaultModel: "",
    useProxy: false,
    strataExtras: false,
    keyHint: "Optional Bearer token",
  },
};

export class StrataClient {
  constructor() {
    this.provider = "strata";
    this.baseUrl = "http://192.168.1.36:47832";
    this.useProxy = true;
    this.strataExtras = true;
    this.model = "iq3_s";
    this.reasoningEffort = "none"; // none | low | medium | high (none = fastest ~2s voice replies!)
    this.apiKey = "";
    this.abortController = null;
  }

  _cleanBaseUrl() {
    // Strip trailing slashes and accidental trailing /v1 so /v1/chat/completions never doubles up!
    return (this.baseUrl || "").trim().replace(/\/+$/, "").replace(/\/v1$/i, "");
  }

  /**
   * Detect browser HTTPS -> plain HTTP private-network mixed-content blocks before fetch fails silently.
   */
  getMixedContentError() {
    if (this.useProxy) return null;
    const base = this._cleanBaseUrl();
    if (!base) return "No AI endpoint URL configured";
    if (typeof window !== "undefined" && window.location?.protocol === "https:" && /^http:\/\//i.test(base)) {
      const isLocal = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?/i.test(base);
      if (!isLocal) {
        return "HTTPS pages cannot reach plain http:// LAN hosts directly — pick an HTTPS provider (Groq, OpenAI, OpenRouter) or run web/server.py locally.";
      }
    }
    return null;
  }

  _endpoint(path) {
    const clean = path.startsWith("/") ? path : `/${path}`;
    if (this.useProxy) {
      return `/api/strata${clean}`;
    }
    return `${this._cleanBaseUrl()}${clean}`;
  }

  _headers(extra = {}) {
    const h = { ...extra };
    if (this.useProxy) {
      h["X-Strata-URL"] = this._cleanBaseUrl();
    }
    if (this.apiKey && this.apiKey.trim()) {
      h["Authorization"] = `Bearer ${this.apiKey.trim()}`;
    }
    if (!this.useProxy && /openrouter\.ai/i.test(this.baseUrl || "")) {
      h["HTTP-Referer"] = typeof window !== "undefined" ? window.location.origin : "https://simuvaimo.netlify.app";
      h["X-Title"] = "Strata 3D Talking Avatar";
    }
    return h;
  }

  _buildChatBody(messages, { stream = true, temperature = 0.7, maxTokens = 240 } = {}) {
    const body = {
      model: (this.model || "").trim() || "gpt-4o-mini",
      messages,
      stream,
      temperature,
      max_tokens: maxTokens,
    };
    // Only send Strata/Qwen-specific thinking fields to Strata endpoints;
    // OpenAI / Groq / OpenRouter reject unknown parameters with HTTP 400!
    if (this.strataExtras && this.provider === "strata") {
      const effort = this.reasoningEffort || "none";
      const thinkingEnabled = effort !== "none";
      const budgetMap = { none: 0, low: 96, medium: 256, high: 1024 };
      body.reasoning_effort = effort;
      body.enable_thinking = thinkingEnabled;
      body.reasoning_budget_tokens = budgetMap[effort] ?? 0;
      body.chat_template_kwargs = { enable_thinking: thinkingEnabled };
    }
    return body;
  }

  async fetchModels() {
    const mcErr = this.getMixedContentError();
    if (mcErr) throw new Error(mcErr);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const resp = await fetch(this._endpoint("/v1/models"), {
        method: "GET",
        headers: this._headers({ Accept: "application/json" }),
        signal: ctrl.signal,
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const json = await resp.json();
      const list = Array.isArray(json.data) ? json.data.map((m) => m.id).filter(Boolean) : [];
      return list;
    } finally {
      clearTimeout(timer);
    }
  }

  abort() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  /**
   * One-shot non-streaming completion with its own AbortController & timeout
   * (used by Mumble Mode improvisation without interrupting main chat state).
   */
  async completeOnce(messages, { temperature = 0.9, maxTokens = 120, timeoutMs = 6500, signal = null } = {}) {
    const mcErr = this.getMixedContentError();
    if (mcErr) throw new Error(mcErr);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const onExtAbort = () => ctrl.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        throw new DOMException("Aborted", "AbortError");
      }
      signal.addEventListener("abort", onExtAbort, { once: true });
    }
    try {
      const resp = await fetch(this._endpoint("/v1/chat/completions"), {
        method: "POST",
        headers: this._headers({
          "Content-Type": "application/json",
          Accept: "application/json",
        }),
        body: JSON.stringify(this._buildChatBody(messages, { stream: false, temperature, maxTokens })),
        signal: ctrl.signal,
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = await resp.json();
      const raw = data.choices?.[0]?.message?.content || "";
      return stripThinkTags(raw).trim();
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onExtAbort);
    }
  }

  /**
   * Stream chat completions from any OpenAI-compatible endpoint with real-time sentence chunking.
   */
  async streamChat(messages, { onToken, onSentence, onDone, timeoutMs = 14000 }) {
    const mcErr = this.getMixedContentError();
    if (mcErr) throw new Error(mcErr);

    this.abort();
    this.abortController = new AbortController();
    const connectTimer = setTimeout(() => {
      if (this.abortController) this.abortController.abort();
    }, timeoutMs);

    let resp;
    try {
      resp = await fetch(this._endpoint("/v1/chat/completions"), {
        method: "POST",
        headers: this._headers({
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
        }),
        body: JSON.stringify(this._buildChatBody(messages, { stream: true, temperature: 0.7, maxTokens: 240 })),
        signal: this.abortController.signal,
      });
    } finally {
      clearTimeout(connectTimer);
    }

    if (!resp.ok) {
      let msg = `HTTP ${resp.status}`;
      try {
        const errJson = await resp.json();
        msg = errJson.error?.message || errJson.error || msg;
      } catch (_) {}
      throw new Error(msg);
    }

    const contentType = resp.headers.get("Content-Type") || "";
    // Handle non-streaming JSON fallback gracefully
    if (contentType.includes("application/json")) {
      const data = await resp.json();
      const rawFull = stripThinkTags(data.choices?.[0]?.message?.content || "");
      const { text: cleanFull, cues } = extractExpressionCues(rawFull);
      onToken?.(cleanFull);
      if (cleanFull || cues.length) onSentence?.(cleanFull, cues);
      onDone?.(cleanFull, cues);
      return cleanFull;
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let sseBuf = "";
    let fullRaw = "";
    let spokenCursor = 0;
    let emittedCount = 0;
    let pendingCues = [];

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      sseBuf += decoder.decode(value, { stream: true });

      const lines = sseBuf.split(/\r?\n/);
      sseBuf = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const chunk = JSON.parse(payload);
          const delta = chunk.choices?.[0]?.delta?.content || "";
          if (!delta) continue;
          fullRaw += delta;

          const visible = stripThinkTags(fullRaw);
          onToken?.(stripExpressionCues(visible, { hideTrailingPartial: true }));

          // Flush first natural phrase quickly (clause or sentence >= 18 chars) while never slicing mid-[tag]!
          if (!isInsideOpenThinkTag(fullRaw) && !hasOpenCueBracket(visible.slice(spokenCursor))) {
            const unspoken = visible.slice(spokenCursor);
            const sentenceMatch = unspoken.match(/^([\s\S]*?[.!?…]+(?:\s+|$))/);
            const unspokenCleanLen = stripExpressionCues(unspoken).length;
            const firstClauseMatch = (emittedCount === 0 && unspokenCleanLen >= 18)
              ? unspoken.match(/^([\s\S]{14,}?[,;:—–]+(?:\s+|$))/)
              : null;
            const hit = sentenceMatch || firstClauseMatch;
            if (hit) {
              const rawChunk = hit[1];
              const { text: cleanChunk, cues: chunkCues } = extractExpressionCues(rawChunk);
              if (cleanChunk.length >= 2) {
                const mergedCues = pendingCues.length ? [...pendingCues, ...chunkCues] : chunkCues;
                pendingCues = [];
                spokenCursor += rawChunk.length;
                emittedCount += 1;
                onSentence?.(cleanChunk, mergedCues);
              } else if (chunkCues.length) {
                // Carry cue-only prefix (e.g. "[smile] ...") onto the next spoken sentence!
                pendingCues.push(...chunkCues);
                spokenCursor += rawChunk.length;
              }
            }
          }
        } catch (_) {
          // Ignore partial/malformed SSE frames
        }
      }
    }

    const finalRawVisible = stripThinkTags(fullRaw).trim();
    const remainingRaw = finalRawVisible.slice(spokenCursor).trim();
    if (remainingRaw || pendingCues.length) {
      const { text: remText, cues: remCues } = extractExpressionCues(remainingRaw);
      const mergedRemCues = pendingCues.length ? [...pendingCues, ...remCues] : remCues;
      if (remText || mergedRemCues.length) {
        onSentence?.(remText, mergedRemCues);
      }
    }
    const { text: finalClean, cues: allCues } = extractExpressionCues(finalRawVisible);
    onDone?.(finalClean, allCues);
    return finalClean;
  }
}

function hasOpenCueBracket(text) {
  const lastOpen = text.lastIndexOf("[");
  if (lastOpen === -1) return false;
  const lastClose = text.lastIndexOf("]");
  return lastOpen > lastClose && (text.length - lastOpen) <= 24;
}

function isInsideOpenThinkTag(text) {
  const lastOpen = text.lastIndexOf("<think>");
  const lastClose = text.lastIndexOf("</think>");
  return lastOpen > lastClose;
}

function stripThinkTags(text) {
  // Remove complete <think>...</think> blocks and any trailing incomplete <think>...
  let out = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  const openIdx = out.lastIndexOf("<think>");
  if (openIdx !== -1) {
    out = out.slice(0, openIdx);
  }
  return out.replace(/^\s+/, "");
}
