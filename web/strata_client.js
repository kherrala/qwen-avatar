/**
 * OpenAI-compatible Streaming Client for Strata (https://github.com/niko1221/strata)
 * Supports both local reverse-proxy (/api/strata/*) to avoid CORS and direct fetch,
 * streams tokens via SSE, strips <think>...</think> blocks from spoken TTS,
 * and emits complete sentences immediately for low-latency voice replies.
 */
export class StrataClient {
  constructor() {
    this.baseUrl = "http://192.168.1.36:47832";
    this.useProxy = true;
    this.model = "iq3_s";
    this.reasoningEffort = "none"; // none | low | medium | high (none = fastest ~2s voice replies!)
    this.apiKey = "";
    this.abortController = null;
  }

  _endpoint(path) {
    const clean = path.startsWith("/") ? path : `/${path}`;
    if (this.useProxy) {
      return `/api/strata${clean}`;
    }
    return `${this.baseUrl.replace(/\/+$/, "")}${clean}`;
  }

  _headers(extra = {}) {
    const h = { ...extra };
    if (this.useProxy) {
      h["X-Strata-URL"] = this.baseUrl.replace(/\/+$/, "");
    }
    if (this.apiKey && this.apiKey.trim()) {
      h["Authorization"] = `Bearer ${this.apiKey.trim()}`;
    }
    return h;
  }

  async fetchModels() {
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
   * Stream chat completions from Strata with real-time sentence chunking.
   */
  async streamChat(messages, { onToken, onSentence, onDone }) {
    this.abort();
    this.abortController = new AbortController();

    const effort = this.reasoningEffort || "none";
    const thinkingEnabled = effort !== "none";
    const budgetMap = { none: 0, low: 96, medium: 256, high: 1024 };

    const resp = await fetch(this._endpoint("/v1/chat/completions"), {
      method: "POST",
      headers: this._headers({
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      }),
      body: JSON.stringify({
        model: this.model,
        messages,
        stream: true,
        temperature: 0.7,
        max_tokens: 240,
        reasoning_effort: effort,
        enable_thinking: thinkingEnabled,
        reasoning_budget_tokens: budgetMap[effort] ?? 0,
        chat_template_kwargs: { enable_thinking: thinkingEnabled },
      }),
      signal: this.abortController.signal,
    });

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
      const full = stripThinkTags(data.choices?.[0]?.message?.content || "");
      onToken?.(full);
      if (full.trim()) onSentence?.(full.trim());
      onDone?.(full);
      return full;
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let sseBuf = "";
    let fullRaw = "";
    let spokenCursor = 0;
    let emittedCount = 0;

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
          onToken?.(visible);

          // Flush first natural phrase quickly (clause or sentence >= 18 chars) so TTS starts ~1.5-2s sooner!
          if (!isInsideOpenThinkTag(fullRaw)) {
            const unspoken = visible.slice(spokenCursor);
            const sentenceMatch = unspoken.match(/^([\s\S]*?[.!?…]+(?:\s+|$))/);
            const firstClauseMatch = (emittedCount === 0 && unspoken.length >= 18)
              ? unspoken.match(/^([\s\S]{14,}?[,;:—–]+(?:\s+|$))/)
              : null;
            const hit = sentenceMatch || firstClauseMatch;
            if (hit && hit[1].trim().length >= 3) {
              const sentence = hit[1].trim();
              spokenCursor += hit[1].length;
              emittedCount += 1;
              onSentence?.(sentence);
            }
          }
        } catch (_) {
          // Ignore partial/malformed SSE frames
        }
      }
    }

    const finalVisible = stripThinkTags(fullRaw).trim();
    const remaining = finalVisible.slice(spokenCursor).trim();
    if (remaining) {
      onSentence?.(remaining);
    }
    onDone?.(finalVisible);
    return finalVisible;
  }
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
