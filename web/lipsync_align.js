/**
 * Text-to-audio forced alignment for lip-sync.
 *
 * Given synthesized speech and the text it was made from, finds when each sound is spoken and returns
 * a viseme timeline. Works on clean TTS audio with near-phonemic spelling (Finnish) and tolerably on
 * English: letters become acoustic classes (vowel, nasal, sibilant, stop closure, ...) that a small
 * left-to-right HMM aligns against per-frame energy and spectral balance. No model download needed.
 */

const FRAME_HZ = 100; // 10 ms analysis hop
const FFT_SIZE = 1024;

// Acoustic classes
const SIL = 0, VOWEL = 1, SONORANT = 2, SIBILANT = 3, WEAK = 4, STOP = 5, ANY = 6;
const NUM_CLASSES = 7;

const VOWEL_VISEMES = {
  a: "viseme_aa", "ä": "viseme_aa", e: "viseme_E", i: "viseme_I", y: "viseme_U",
  o: "viseme_O", "ö": "viseme_O", "å": "viseme_O", u: "viseme_U", "ü": "viseme_U",
};

const CONSONANTS = {
  m: [SONORANT, "viseme_PP"], n: [SONORANT, "viseme_nn"], l: [SONORANT, "viseme_nn"], r: [SONORANT, "viseme_RR"],
  s: [SIBILANT, "viseme_SS"], z: [SIBILANT, "viseme_SS"], x: [SIBILANT, "viseme_SS"],
  f: [WEAK, "viseme_FF"], v: [WEAK, "viseme_FF"], h: [WEAK, null], w: [SONORANT, "viseme_U"],
  p: [STOP, "viseme_PP"], b: [STOP, "viseme_PP"], t: [STOP, "viseme_DD"], d: [STOP, "viseme_DD"],
  k: [STOP, "viseme_kk"], g: [STOP, "viseme_kk"], q: [STOP, "viseme_kk"], c: [STOP, "viseme_kk"],
};

const EN_DIGRAPHS = {
  th: [WEAK, "viseme_TH", false], sh: [SIBILANT, "viseme_CH", false], ch: [SIBILANT, "viseme_CH", false],
  ph: [WEAK, "viseme_FF", false], ee: [VOWEL, "viseme_I", true], ea: [VOWEL, "viseme_I", true],
  oo: [VOWEL, "viseme_U", true], ou: [VOWEL, "viseme_U", true], ng: [SONORANT, "viseme_kk", false],
};

/**
 * Turns text into the sequence of sounds to align: { cls, viseme, weight, optional }.
 * `weight` is the expected duration relative to an average short sound.
 */
export function textToSoundUnits(text, lang = "fi") {
  const units = [];
  const pause = (weight) => {
    const last = units[units.length - 1];
    if (last && last.optional) last.weight = Math.max(last.weight, weight);
    else units.push({ cls: SIL, viseme: null, weight, optional: true });
  };
  const s = (text || "").toLowerCase();
  const en = lang === "en";
  pause(2);
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const next = s[i + 1];
    if (/\s/.test(ch)) { pause(0.3); continue; }
    if (/[.,;:!?…\-–—()"]/.test(ch)) { pause(/[,\-–—()"]/.test(ch) ? 3 : 5); continue; }
    if (/[0-9]/.test(ch)) {
      // Digits are read out as whole words we cannot spell here: reserve open-ended speech time
      units.push({ cls: ANY, viseme: null, weight: 5, optional: false });
      continue;
    }
    if (en && next && EN_DIGRAPHS[ch + next]) {
      const [cls, viseme, long] = EN_DIGRAPHS[ch + next];
      units.push({ cls, viseme, weight: long ? 1.5 : 1, optional: false });
      i++;
      continue;
    }
    const long = next === ch; // Finnish long vowels and geminate consonants are written doubled
    if (VOWEL_VISEMES[ch]) {
      units.push({ cls: VOWEL, viseme: VOWEL_VISEMES[ch], weight: long ? 1.9 : 1.1, optional: false });
    } else if (ch === "j") {
      // Finnish j is a glide (as in "yes"); English j is an affricate
      units.push(en
        ? { cls: SIBILANT, viseme: "viseme_CH", weight: 1, optional: false }
        : { cls: SONORANT, viseme: "viseme_I", weight: 0.8, optional: false });
    } else if (CONSONANTS[ch]) {
      const [cls, viseme] = CONSONANTS[ch];
      units.push({ cls, viseme, weight: long ? 1.7 : 0.85, optional: false });
    } else {
      continue; // symbols that are not spoken
    }
    if (long) i++;
  }
  pause(2);
  return units;
}

// In-place iterative radix-2 FFT
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let tmp = re[i]; re[i] = re[j]; re[j] = tmp;
      tmp = im[i]; im[i] = im[j]; im[j] = tmp;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wRe = Math.cos(ang), wIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let curRe = 1, curIm = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xRe = re[b] * curRe - im[b] * curIm;
        const xIm = re[b] * curIm + im[b] * curRe;
        re[b] = re[a] - xRe; im[b] = im[a] - xIm;
        re[a] += xRe; im[a] += xIm;
        const nRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nRe;
      }
    }
  }
}

/** Per-frame loudness (dB below the utterance peak) and share of energy above ~3.5 kHz. */
export function analyzeFrames(samples, sampleRate) {
  const hop = Math.round(sampleRate / FRAME_HZ);
  const frames = Math.max(1, Math.floor(samples.length / hop));
  const energyDb = new Float32Array(frames);
  const highShare = new Float32Array(frames);
  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);
  const window = new Float32Array(FFT_SIZE);
  for (let i = 0; i < FFT_SIZE; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1));
  const binHz = sampleRate / FFT_SIZE;
  const kLow = Math.max(1, Math.round(80 / binHz));
  const kHigh = Math.round(3500 / binHz);
  const kTop = Math.min(FFT_SIZE / 2 - 1, Math.round(11000 / binHz));

  let peak = -Infinity;
  for (let f = 0; f < frames; f++) {
    const start = f * hop - (FFT_SIZE - hop) / 2;
    for (let i = 0; i < FFT_SIZE; i++) {
      const idx = Math.floor(start + i);
      re[i] = idx >= 0 && idx < samples.length ? samples[idx] * window[i] : 0;
      im[i] = 0;
    }
    fft(re, im);
    let total = 0, high = 0;
    for (let k = kLow; k <= kTop; k++) {
      const p = re[k] * re[k] + im[k] * im[k];
      total += p;
      if (k >= kHigh) high += p;
    }
    energyDb[f] = 10 * Math.log10(total + 1e-12);
    highShare[f] = total > 0 ? high / total : 0;
    if (energyDb[f] > peak) peak = energyDb[f];
  }
  for (let f = 0; f < frames; f++) energyDb[f] -= peak;
  return { frames, energyDb, highShare };
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

// log P(frame | class) from hand-shaped soft scores
function emissionLogProbs(energyDb, highShare) {
  const frames = energyDb.length;
  const out = new Float32Array(frames * NUM_CLASSES);
  for (let f = 0; f < frames; f++) {
    const e = energyDb[f];
    const speech = sigmoid((e + 38) / 4);
    const loud = sigmoid((e + 20) / 4);
    const quiet = 1 - sigmoid((e + 30) / 4);
    const hiss = sigmoid((highShare[f] - 0.3) / 0.07);
    const p = [
      1 - sigmoid((e + 42) / 4),                          // SIL
      loud * (1 - 0.8 * hiss),                            // VOWEL
      speech * (1 - hiss) * (0.55 + 0.45 * (1 - loud)),   // SONORANT
      hiss * speech,                                      // SIBILANT
      0.25 + 0.5 * (1 - loud),                            // WEAK
      0.15 + 0.85 * quiet,                                // STOP (closure)
      speech,                                             // ANY speech
    ];
    for (let c = 0; c < NUM_CLASSES; c++) out[f * NUM_CLASSES + c] = Math.log(Math.max(p[c], 0.003));
  }
  return out;
}

const MIN_FRAMES = [0, 3, 2, 3, 2, 2, 8];

/**
 * Aligns `text` to `samples` and returns [{ viseme, start, end, strength }] in seconds,
 * or null when there is nothing to align.
 */
export function alignVisemes(samples, sampleRate, text, lang = "fi") {
  const units = textToSoundUnits(text, lang);
  if (units.every((u) => u.optional) || samples.length < sampleRate * 0.05) return null;
  const { frames, energyDb, highShare } = analyzeFrames(samples, sampleRate);
  const emit = emissionLogProbs(energyDb, highShare);

  // Average frames per unit of weight, from how much of the audio is actually speech
  let speechFrames = 0;
  for (let f = 0; f < frames; f++) if (energyDb[f] > -38) speechFrames++;
  let totalWeight = 0;
  for (const u of units) if (!u.optional) totalWeight += u.weight;
  const framesPerWeight = Math.max(2, speechFrames / Math.max(totalWeight, 1));

  // Expand units into HMM states: a chain of `min` states, the last one self-looping
  const stateUnit = [];
  const stateLast = [];
  const stayLog = [];
  const leaveLog = [];
  const firstState = [];
  for (let u = 0; u < units.length; u++) {
    const unit = units[u];
    const expected = Math.max(1, unit.weight * (unit.optional ? 10 : framesPerWeight));
    const min = unit.optional ? 1 : Math.max(MIN_FRAMES[unit.cls], Math.round(expected * 0.35));
    firstState.push(stateUnit.length);
    const stay = 1 - 1 / Math.max(1.5, expected - min + 1);
    for (let k = 0; k < min; k++) {
      const last = k === min - 1;
      stateUnit.push(u);
      stateLast.push(last);
      stayLog.push(last ? Math.log(stay) : -Infinity);
      leaveLog.push(last ? Math.log(1 - stay) : 0);
    }
  }
  const S = stateUnit.length;
  if (S > frames) return null; // audio too short for this text

  // Viterbi. Transitions: stay (last states), step to next state, or hop over one optional unit.
  const NEG = -1e30;
  let prev = new Float64Array(S).fill(NEG);
  let cur = new Float64Array(S);
  const back = new Int32Array(frames * S);
  const startOf = (u) => firstState[u];
  prev[0] = emit[units[0].cls];
  if (units[0].optional && units.length > 1) prev[startOf(1)] = emit[units[1].cls];
  for (let t = 1; t < frames; t++) {
    const row = t * S;
    for (let s = 0; s < S; s++) {
      let best = prev[s] + stayLog[s];
      let from = s;
      if (s > 0) {
        const cand = prev[s - 1] + leaveLog[s - 1];
        if (cand > best) { best = cand; from = s - 1; }
        const u = stateUnit[s];
        // Entering unit u straight from unit u-2 when u-1 is an optional pause
        if (s === firstState[u] && u >= 2 && units[u - 1].optional) {
          const src = firstState[u - 1] - 1;
          const hop = prev[src] + leaveLog[src];
          if (hop > best) { best = hop; from = src; }
        }
      }
      cur[s] = best > NEG / 2 ? best + emit[t * NUM_CLASSES + units[stateUnit[s]].cls] : NEG;
      back[row + s] = from;
    }
    const tmp = prev; prev = cur; cur = tmp;
  }

  // The trailing pause is optional: finish in whichever of the last two units scores best
  let end = S - 1;
  const lastUnit = units.length - 1;
  if (units[lastUnit].optional && lastUnit >= 1) {
    const alt = firstState[lastUnit] - 1;
    if (prev[alt] > prev[end]) end = alt;
  }
  if (prev[end] <= NEG / 2) return null;

  const unitStart = new Int32Array(units.length).fill(-1);
  const unitEnd = new Int32Array(units.length).fill(-1);
  for (let t = frames - 1, s = end; t >= 0; t--) {
    const u = stateUnit[s];
    if (unitEnd[u] < 0) unitEnd[u] = t + 1;
    unitStart[u] = t;
    s = back[t * S + s];
  }

  const timeline = [];
  for (let u = 0; u < units.length; u++) {
    const unit = units[u];
    if (!unit.viseme || unitStart[u] < 0) continue;
    let strength = 0.56;
    if (unit.cls === VOWEL) {
      let sum = 0;
      for (let f = unitStart[u]; f < unitEnd[u]; f++) sum += energyDb[f];
      const mean = sum / Math.max(1, unitEnd[u] - unitStart[u]);
      strength = 0.56 + 0.34 * Math.min(1, Math.max(0, (mean + 26) / 18)); // louder vowels open wider naturally
    } else if (unit.viseme === "viseme_PP") {
      strength = 1.35; // ensures crisp bilabial lip contact through spring smoothing
    } else if (unit.viseme === "viseme_FF") {
      strength = 0.96; // clear lower-lip-under-upper-teeth tuck
    } else if (unit.viseme === "viseme_SS" || unit.viseme === "viseme_CH") {
      strength = 0.72;
    }
    let start = unitStart[u] / FRAME_HZ;
    const end = unitEnd[u] / FRAME_HZ;
    // A stop's closure is indistinguishable from a preceding pause: keep only the part just before release
    if (unit.cls === STOP) start = Math.max(start, end - (unit.weight > 1 ? 0.22 : 0.13));
    timeline.push({ viseme: unit.viseme, start, end, strength });
  }
  return timeline;
}
