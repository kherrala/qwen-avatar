/**
 * Browser Speech Recognition (Web Speech API) + Sentence-Queued TTS Engine
 * with word-boundary lip-sync callbacks and full-duplex barge-in interrupt.
 */
export class SpeechEngine {
  constructor({ onInterim, onFinal, onListenChange, onSpeakStart, onSpeakWord, onAudioFrame, onSpeakEnd, onError }) {
    this.onInterim = onInterim || (() => {});
    this.onFinal = onFinal || (() => {});
    this.onListenChange = onListenChange || (() => {});
    this.onSpeakStart = onSpeakStart || (() => {});
    this.onSpeakWord = onSpeakWord || (() => {});
    this.onAudioFrame = onAudioFrame || (() => {});
    this.onSpeakEnd = onSpeakEnd || (() => {});
    this.onError = onError || (() => {});

    this.lang = "fi-FI";
    this.gender = "feminine";
    this.rate = 1.00;
    this.pitch = 1.02;
    this.voiceURI = "";
    this.continuous = true;
    this.useLocalAudioTts = false; // Enabled automatically when /api/config reports localTtsAvailable!

    // In-browser neural TTS (SupertonicTTS); preferred over /api/tts and Web Speech once its model is ready
    this.neuralTts = null;
    this.useNeuralTts = false;
    this.neuralVoice = ""; // "" = auto-pick from avatar gender
    // (waiting: boolean) fired while the next sentence's audio is still being synthesized and nothing is audible
    this.onAudioWait = () => {};
    this._audioWaits = 0;
    // (timeline, audioDelaySec) fired at playback start when the audio has an aligned viseme timeline
    this.onSpeakTimeline = null;
    this._visemeTimelines = new WeakMap(); // AudioBuffer -> [{ viseme, start, end, strength }]

    this.isListening = false;
    this.wantListening = false;
    this.isSpeaking = false;
    this.ttsQueue = [];

    // Web Audio API real-time FFT analyzer for frame-exact audio-driven lip-sync
    this.audioCtx = null;
    this.activeSource = null;
    this.analyser = null;
    this.audioRaf = null;
    this.audioAbort = null;

    this._initRecognition();
  }

  _initRecognition() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      this.recognition = null;
      return;
    }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.lang = this.lang;

    rec.onstart = () => {
      this.isListening = true;
      this.onListenChange(true);
    };

    rec.onresult = (event) => {
      let interim = "";
      let finalChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript || "";
        if (res.isFinal) {
          finalChunk += transcript;
        } else {
          interim += transcript;
        }
      }

      // Full-duplex barge-in: if user starts speaking while avatar is talking, interrupt TTS!
      if ((interim.trim().length > 2 || finalChunk.trim().length > 0) && this.isSpeaking) {
        this.cancelSpeech();
      }

      if (interim.trim()) {
        this.onInterim(interim.trim());
      }
      if (finalChunk.trim()) {
        this.onInterim("");
        this.onFinal(finalChunk.trim());
      }
    };

    rec.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      if (event.error === "language-not-supported") {
        this.onError(`Browser speech recognition does not support "${this.lang}" here (try Chrome/Edge, or enable Finnish Dictation in macOS Settings, or use text chat).`);
        this.wantListening = false;
        return;
      }
      this.onError(`Speech recognition error (${event.error}) for ${this.lang}`);
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        this.wantListening = false;
      }
    };

    rec.onend = () => {
      this.isListening = false;
      this.onListenChange(false);
      // Auto-rearm in continuous hands-free mode when not speaking
      if (this.wantListening && this.continuous && !this.isSpeaking) {
        setTimeout(() => {
          if (this.wantListening && !this.isListening && !this.isSpeaking) {
            this._safeStartRecognition();
          }
        }, 280);
      }
    };

    this.recognition = rec;
  }

  isRecognitionSupported() {
    return Boolean(this.recognition);
  }

  _safeStartRecognition() {
    if (!this.recognition || this.isListening) return;
    try {
      this.recognition.lang = this.lang;
      this.recognition.start();
    } catch (_) {
      // Already starting
    }
  }

  startListening() {
    if (!this.recognition) {
      this.onError("Browser SpeechRecognition is unavailable here (use Chrome/Edge/Safari or type below).");
      return false;
    }
    this.wantListening = true;
    this.cancelSpeech();
    this._safeStartRecognition();
    return true;
  }

  stopListening() {
    this.wantListening = false;
    if (this.recognition && this.isListening) {
      try { this.recognition.stop(); } catch (_) {}
    }
  }

  setLanguage(lang) {
    this.lang = lang || "en-US";
    // Clear stale voiceURI if it belongs to a different language so pickBestVoice selects the right gender/lang voice
    if (this.voiceURI) {
      const curV = this.getVoices().find((v) => v.voiceURI === this.voiceURI);
      const wantPrefix = this.lang.split("-")[0].toLowerCase();
      if (curV && !curV.lang.toLowerCase().startsWith(wantPrefix)) {
        this.voiceURI = "";
      }
    }
    if (this.recognition) {
      this.recognition.lang = this.lang;
      if (this.isListening) {
        // Restart cleanly so the new language takes effect immediately!
        try { this.recognition.stop(); } catch (_) {}
      }
    }
  }

  toggleListening() {
    if (this.wantListening || this.isListening) {
      this.stopListening();
      return false;
    }
    return this.startListening();
  }

  getVoices() {
    return window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
  }

  _isKnownMaleVoice(voice) {
    if (!voice) return false;
    const n = `${voice.name || ""} ${voice.voiceURI || ""}`.toLowerCase();
    return /\b(harri|onni|mikko|ilmari|matti|pekka|daniel|alex|tom|aaron|guy|davis|david|mark|george|ryan|christopher|eric|andrew|brian|male|mies|standard-b|wavenet-b|neural2-b)\b/.test(n);
  }

  _isKnownFemaleVoice(voice) {
    if (!voice) return false;
    const n = `${voice.name || ""} ${voice.voiceURI || ""}`.toLowerCase();
    return /\b(satu|noora|selma|aino|samantha|ava|allison|victoria|karen|aria|jenny|zira|susan|helena|female|nainen|standard-a|wavenet-a|neural2-a)\b/.test(n);
  }

  pickBestVoice(preferFeminine = true) {
    const voices = this.getVoices();
    if (!voices.length) return null;
    const langPrefix = this.lang.split("-")[0].toLowerCase();
    const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
    const pool = matching.length ? matching : voices;

    // For Finnish, pick a genuine male voice (Harri / Onni / Mikko) for masculine preset
    // and Satu / Noora / Selma for feminine preset!
    if (langPrefix === "fi") {
      if (!preferFeminine) {
        const mascFiHints = [
          "harri (natural)", "harri", "onni", "mikko", "ilmari", "matti",
          "fi-fi-harri", "standard-b", "wavenet-b", "male", "mies",
        ];
        for (const h of mascFiHints) {
          const hit = pool.find((v) => v.name.toLowerCase().includes(h) || v.voiceURI.toLowerCase().includes(h));
          if (hit) return hit;
        }
        for (const h of mascFiHints) {
          const hit = voices.find((v) => v.lang.toLowerCase().startsWith("fi") && (v.name.toLowerCase().includes(h) || v.voiceURI.toLowerCase().includes(h)));
          if (hit) return hit;
        }
        // Prefer any non-female Finnish voice if available before falling back to Satu (with baritone pitch shift)
        const nonFem = pool.find((v) => !this._isKnownFemaleVoice(v));
        if (nonFem) return nonFem;
      }
      const femFiHints = ["noora", "selma", "satu (premium)", "satu (enhanced)", "satu", "suomi", "finnish"];
      for (const h of femFiHints) {
        const hit = pool.find((v) => v.name.toLowerCase().includes(h));
        if (hit) return hit;
      }
      const anySatu = voices.find((v) => v.name.toLowerCase().includes("satu"));
      if (anySatu) return anySatu;
      return pool[0];
    }

    const femHints = ["samantha", "ava", "allison", "victoria", "karen", "aria", "jenny", "google us english", "female", "zira"];
    const mascHints = ["daniel", "alex", "tom", "aaron", "guy", "davis", "ryan", "male", "david", "google uk english male"];
    const hints = preferFeminine ? femHints : mascHints;

    for (const h of hints) {
      const hit = pool.find((v) => v.name.toLowerCase().includes(h));
      if (hit) return hit;
    }
    return pool[0];
  }

  _ensureAudioCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!this.audioCtx) this.audioCtx = new AudioCtx();
    return this.audioCtx;
  }

  _prefetchLocalAudio(sentence, signal) {
    // Start synthesizing & decoding WAV immediately on enqueue so playback starts with zero queue gap!
    return (async () => {
      const resp = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sentence,
          lang: this.lang,
          gender: this.gender,
          rate: this.rate,
        }),
        signal,
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arrBuf = await resp.arrayBuffer();
      if (signal.aborted) return null;
      const ctx = this._ensureAudioCtx();
      return await ctx.decodeAudioData(arrBuf);
    })();
  }

  // Supertonic language code for the active language, or null when neural TTS can't speak right now
  _neuralLang() {
    const tts = this.neuralTts;
    return tts && this.useNeuralTts && tts.ready ? tts.langCode(this.lang) : null;
  }

  _computeProsody(text, meta = null) {
    const cues = Array.isArray(meta?.cues) ? meta.cues.map((c) => c.value || c.tag || "") : [];
    const has = (...names) => names.some((n) => cues.includes(n));
    const t = (text || "").trim();
    const isShouting = /[A-ZÄÖÅ]{4,}/.test(t) || t.includes("?!") || (t.match(/!/g) || []).length >= 2;
    const isExclaim  = t.endsWith("!") || t.includes("! ");
    const isQuestion = t.endsWith("?") || t.includes("?!") || t.includes("? ");
    const isTrailing = t.endsWith("...") || t.endsWith("…");
    const isQuoted   = /^['"“‘]/.test(t);

    let pitchMul = 1.0;
    let rateMul  = 1.0;
    let detuneCents = 0;

    if (has("angry", "rage", "meltdown", "scare") || isShouting) {
      pitchMul *= isShouting ? 1.24 : 1.15;
      rateMul  *= isShouting ? 1.12 : 1.07;
      detuneCents += isShouting ? 75 : 40;
    } else if (has("sad", "empathetic", "doom") || isTrailing) {
      pitchMul *= 0.89;
      rateMul  *= 0.88;
      detuneCents -= 60;
    } else if (has("surprised", "gasp")) {
      pitchMul *= 1.22;
      rateMul  *= 1.08;
      detuneCents += 85;
    } else if (has("smirk", "wink", "laugh", "smileBeam", "happy", "manic")) {
      pitchMul *= isQuoted ? 1.12 : 1.05;
      rateMul  *= has("laugh", "smileBeam") ? 1.05 : 0.94;
      detuneCents += isQuoted ? 45 : 15;
    } else if (has("skeptical", "curious", "thinking")) {
      pitchMul *= 1.08;
      rateMul  *= 0.94;
      detuneCents += 25;
    }

    if (isQuestion) {
      pitchMul *= 1.16;
      detuneCents += 55;
    } else if (isExclaim && !isShouting) {
      pitchMul *= 1.11;
      rateMul  *= 1.05;
      detuneCents += 35;
    }
    if (isQuoted && !isQuestion) {
      // Mocking quoted speech ("'Kohta'", "'Ne tiskit on liottamassa'") gets a slightly higher sarcastic lift!
      pitchMul *= 1.10;
      rateMul  *= 0.96;
      detuneCents += 35;
    }
    if (isTrailing) {
      pitchMul *= 0.93;
      rateMul  *= 0.92;
      detuneCents -= 35;
    }

    // Subtle organic phrase-to-phrase variation (±5% pitch, ±4% speed) so no two remarks sound identical
    const jitterP = 0.95 + Math.random() * 0.10;
    const jitterR = 0.96 + Math.random() * 0.08;
    return {
      pitchMul: pitchMul * jitterP,
      rateMul: rateMul * jitterR,
      detuneCents: detuneCents + (Math.random() - 0.5) * 35,
    };
  }

  _splitExpressiveClauses(text) {
    // Split long browser-TTS sentences on strong expressive breaks (!, ?, —, ...) so each clause
    // gets its own dynamic pitch/rate inflection instead of one flat monotone sweep!
    const parts = (text || "")
      .split(/(?<=[!?…])\s+|\s+[—–]\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    return parts.length > 1 ? parts : [text];
  }

  _prefetchNeuralAudio(sentence, lang, signal, meta = null) {
    // In-browser neural synthesis also starts on enqueue, so upcoming sentences render while the current one plays
    return (async () => {
      const voice = this.neuralVoice || (this.gender === "masculine" ? "M1" : "F1");
      const prosody = this._computeProsody(sentence, meta);
      const speed = Math.max(0.75, Math.min(1.38, this.rate * prosody.rateMul * (this.gender === "masculine" ? 0.94 : 1.0)));
      try {
        const { samples, sampleRate, visemes } = await this.neuralTts.synthesize(sentence, { lang, voice, speed });
        if (signal.aborted) return null;
        const audioBuf = this._ensureAudioCtx().createBuffer(1, samples.length, sampleRate);
        audioBuf.copyToChannel(samples, 0);
        if (visemes && visemes.length) this._visemeTimelines.set(audioBuf, visemes);
        return audioBuf;
      } catch (err) {
        if (signal.aborted) return null;
        // Neural synthesis failed: drop back to the system voices for this sentence
        if (!this.useLocalAudioTts) throw err;
        return this._prefetchLocalAudio(sentence, signal);
      }
    })();
  }

  enqueueSpeech(text, meta = null) {
    const cleaned = (text || "")
      .replace(/[*_`#~]+/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) return;
    const neuralLang = this._neuralLang();
    if (!neuralLang && !this.useLocalAudioTts && !window.speechSynthesis) return;

    // For browser Web Speech fallback, split on strong expressive punctuation so each clause gets
    // its own dynamic pitch & cadence shift; neural/local audio keeps full sentence prosody intact.
    const chunks = (!neuralLang && !this.useLocalAudioTts) ? this._splitExpressiveClauses(cleaned) : [cleaned];
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const chunkMeta = i === 0 ? meta : (meta ? { ...meta, cues: (meta.cues || []).filter((c) => c.type === "mood") } : null);
      const ac = new AbortController();
      let audioPromise = null;
      if (neuralLang) audioPromise = this._prefetchNeuralAudio(chunk, neuralLang, ac.signal, chunkMeta);
      else if (this.useLocalAudioTts) audioPromise = this._prefetchLocalAudio(chunk, ac.signal);
      this.ttsQueue.push({
        text: chunk,
        meta: chunkMeta,
        abort: ac,
        audioPromise,
        isNeural: Boolean(neuralLang),
      });
    }
    if (!this.isSpeaking) {
      this._pumpSpeechQueue();
    }
  }

  _pumpSpeechQueue() {
    if (!this.ttsQueue.length) {
      this.isSpeaking = false;
      this.onSpeakEnd();
      // Resume hands-free listening cleanly after speaking finishes!
      if (this.wantListening && this.continuous) {
        setTimeout(() => {
          if (this.wantListening && !this.isListening && !this.isSpeaking) {
            this._safeStartRecognition();
          }
        }, 320);
      }
      return;
    }

    // Pause browser mic briefly during TTS playback to prevent acoustic self-echo on speakers
    // (User can still tap Interrupt or Mic button anytime for barge-in!)
    if (this.recognition && this.isListening) {
      try { this.recognition.stop(); } catch (_) {}
    }

    const item = this.ttsQueue.shift();

    // Prefer prefetched audio (neural or local WAV TTS) + real-time 60 FPS WebAudio FFT lip-sync when enabled!
    if (item.audioPromise || this.useLocalAudioTts) {
      this._speakViaLocalAudio(item);
      return;
    }

    this._speakViaBrowserTTS(item.text, item.meta);
  }

  async _speakViaLocalAudio(item) {
    this.isSpeaking = true;
    const sentence = item.text;
    const ac = item.abort || new AbortController();
    this.audioAbort = ac;

    try {
      let audioBuf;
      if (++this._audioWaits === 1) this.onAudioWait(true);
      try {
        audioBuf = await (item.audioPromise || this._prefetchLocalAudio(sentence, ac.signal));
      } finally {
        if (--this._audioWaits === 0) this.onAudioWait(false);
      }
      if (!audioBuf || ac.signal.aborted) return;

      const ctx = this._ensureAudioCtx();
      if (ctx.state === "suspended") await ctx.resume();
      if (ac.signal.aborted) return;

      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      // Apply expressive emotional detune + smoky low-baritone warmth on masculine neural audio
      const prosody = this._computeProsody(sentence, item.meta || null);
      let detune = Math.max(-160, Math.min(140, prosody.detuneCents));
      if (item.isNeural && this.gender === "masculine") {
        detune -= 115; // deeper smoky baritone timbre for masculine neural voice
      }
      if (src.detune && Math.abs(detune) > 4) {
        src.detune.value = detune;
      }

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.78;
      if (item.isNeural && this.gender === "masculine") {
        // Warm close-mic chest bass shelf for sleazy masculine neural voice
        const bass = ctx.createBiquadFilter();
        bass.type = "lowshelf";
        bass.frequency.value = 150;
        bass.gain.value = 4.0;
        src.connect(bass);
        bass.connect(analyser);
      } else {
        src.connect(analyser);
      }
      analyser.connect(ctx.destination);
      this.activeSource = src;
      this.analyser = analyser;

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Uint8Array(analyser.fftSize);
      const binHz = ctx.sampleRate / analyser.fftSize;

      this.onSpeakStart(sentence, this.rate, item.meta || null);
      const timeline = this.onSpeakTimeline ? this._visemeTimelines.get(audioBuf) : null;
      if (timeline) {
        // Neural TTS audio comes with visemes aligned to the actual sound
        this.onSpeakTimeline(timeline, (ctx.outputLatency || 0) + (ctx.baseLatency || 0));
      } else {
        // Pair exact audio FFT volume/formants with soft phoneme cadence
        this.onSpeakWord(null, sentence, this.rate);
      }

      const pumpFFT = () => {
        if (!this.activeSource || this.activeSource !== src) return;
        analyser.getByteTimeDomainData(timeData);
        analyser.getByteFrequencyData(freqData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const v = (timeData[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const bandAvg = (hz0, hz1) => {
          const i0 = Math.max(0, Math.floor(hz0 / binHz));
          const i1 = Math.min(freqData.length - 1, Math.ceil(hz1 / binHz));
          let s = 0, n = 0;
          for (let i = i0; i <= i1; i++) { s += freqData[i] / 255; n++; }
          return n > 0 ? s / n : 0;
        };
        this.onAudioFrame({
          active: true,
          rms,
          low: bandAvg(180, 700),
          mid: bandAvg(700, 2200),
          high: bandAvg(3200, 7500),
        });
        this.audioRaf = requestAnimationFrame(pumpFFT);
      };

      src.onended = () => {
        if (this.activeSource === src) {
          this.activeSource = null;
          if (this.audioRaf) { cancelAnimationFrame(this.audioRaf); this.audioRaf = null; }
          this.onAudioFrame({ active: false });
          if (this.isSpeaking) this._pumpSpeechQueue();
        }
      };

      src.start(0);
      pumpFFT();
    } catch (err) {
      if (ac.signal.aborted) return;
      // Seamless automatic fallback to browser Web Speech TTS!
      this.onAudioFrame({ active: false });
      this._speakViaBrowserTTS(sentence, item.meta || null);
    }
  }

  _speakViaBrowserTTS(sentence, meta = null) {
    const utt = new SpeechSynthesisUtterance(sentence);
    utt.lang = this.lang;

    const voices = this.getVoices();
    const chosen = voices.find((v) => v.voiceURI === this.voiceURI) || this.pickBestVoice(this.gender !== "masculine");
    if (chosen) utt.voice = chosen;

    // Dynamic emotion-, punctuation-, and persona-driven prosody so browser Web Speech
    // modulates pitch & speed across questions, outbursts, sighs, and sarcastic punchlines!
    const prosody = this._computeProsody(sentence, meta);
    let effPitch = this.pitch * prosody.pitchMul;
    let effRate  = this.rate * prosody.rateMul;
    if (this.gender === "masculine") {
      effRate = Math.max(0.72, Math.min(1.38, effRate * 0.90));
      if (chosen && !this._isKnownMaleVoice(chosen)) {
        const isFiFallback = (this.lang || "").toLowerCase().startsWith("fi") || this._isKnownFemaleVoice(chosen);
        if (isFiFallback) {
          // Keep baritone register while preserving noticeable expressive pitch swing (0.28..0.64)
          effPitch = Math.max(0.28, Math.min(0.64, this.pitch * 0.48 * prosody.pitchMul));
        }
      } else {
        effPitch = Math.max(0.48, Math.min(1.02, this.pitch * 0.80 * prosody.pitchMul));
      }
    } else {
      effPitch = Math.max(0.72, Math.min(1.52, effPitch));
      effRate  = Math.max(0.74, Math.min(1.45, effRate));
    }
    utt.pitch = effPitch;
    utt.rate = effRate;

    let sawBoundary = false;

    utt.onstart = () => {
      this.isSpeaking = true;
      this.onSpeakStart(sentence, this.rate, meta);
      // Fallback cadence lip-sync if browser/OS voice doesn't emit onboundary within 240ms
      setTimeout(() => {
        if (this.isSpeaking && !sawBoundary) {
          this.onSpeakWord(null, sentence, this.rate);
        }
      }, 240);
    };

    utt.onboundary = (ev) => {
      if (ev.name === "word" || ev.charIndex !== undefined) {
        sawBoundary = true;
        const rest = sentence.slice(ev.charIndex || 0);
        const match = rest.match(/^[\w'äöåü-]+/i);
        if (match) {
          const w = match[0];
          const estDur = Math.max(0.14, (0.075 * w.length + 0.05) / Math.max(this.rate, 0.5));
          this.onSpeakWord(w, null, estDur);
        }
      }
    };

    utt.onend = () => {
      this._pumpSpeechQueue();
    };

    utt.onerror = () => {
      this._pumpSpeechQueue();
    };

    window.speechSynthesis.speak(utt);
  }

  cancelSpeech() {
    for (const item of this.ttsQueue) {
      if (item && item.abort) {
        try { item.abort.abort(); } catch (_) {}
      }
    }
    this.ttsQueue = [];
    this.isSpeaking = false;
    if (this.neuralTts) this.neuralTts.cancelAll();
    if (this.audioAbort) {
      try { this.audioAbort.abort(); } catch (_) {}
      this.audioAbort = null;
    }
    if (this.activeSource) {
      try { this.activeSource.stop(); } catch (_) {}
      this.activeSource = null;
    }
    if (this.audioRaf) {
      cancelAnimationFrame(this.audioRaf);
      this.audioRaf = null;
    }
    this.onAudioFrame({ active: false });
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    this.onSpeakEnd();
  }
}
