/**
 * Full-Face Organic Micro-Expression Engine (Every Facial Muscle Group)
 *
 * Brings continuous subtle living muscle micro-activity to BOTH:
 *  1. Speech output: vocal-envelope & formant-reactive brows, eye squints/wides,
 *     nostril flare, cheek pad lift, natural left/right mouth-corner asymmetry,
 *     chin/mentalis articulation, micro lip-peels, lateral jaw nuance, and
 *     post-phrase lip-press/settle beats.
 *  2. Idle / listening / emotional life: slow non-cyclic breathing-coupled muscle
 *     tone plus fleeting Ekman-style asymmetric micro-expressions (0.5s–1.6s)
 *     tailored to the active emotional mood across brows, eyes, nose, cheeks,
 *     lips, chin, jaw, and neck.
 *
 * Writes gently and additively into the frame's ARKit morph targets without
 * fighting active speech visemes, blinks, sleep, or extreme dramatic reactions.
 */

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function addSoft(targets, key, delta, maxCap = 0.92) {
  if (delta <= 0.0015) return;
  const cur = targets[key] || 0;
  // Soft diminishing-returns blend so micro-muscles layer naturally without clipping
  const room = Math.max(0, maxCap - cur);
  const next = cur + delta * (0.45 + 0.55 * (room / Math.max(maxCap, 0.01)));
  targets[key] = Math.min(maxCap, Math.max(cur, next));
}

// Curated full-face fleeting micro-expression templates grouped by emotional family.
// Each entry lists muscle weights; `mirrorable: true` randomly picks left or right bias
// so facial muscle activity has natural human asymmetry!
const MICRO_LIBRARY = {
  neutral: [
    // Subtle asymmetric warm micro-smirk (zygomaticus + dimple + cheek + eye)
    { dur: [0.85, 1.45], mirrorable: true, muscles: { mouthSmileL: 0.14, mouthSmileR: 0.06, mouthDimpleL: 0.11, cheekSquintL: 0.09, eyeSquintL: 0.08, browOuterUpL: 0.07 } },
    // Fleeting thoughtful lip-press + chin mentalis + faint brow knit
    { dur: [0.75, 1.35], mirrorable: true, muscles: { mouthPressL: 0.15, mouthPressR: 0.13, mouthRollLower: 0.10, mouthShrugLower: 0.11, browDownL: 0.09, browDownR: 0.06, eyeSquintL: 0.07, eyeSquintR: 0.07 } },
    // Curious one-brow micro-cock + alert eye wide + tiny nostril breath
    { dur: [0.65, 1.20], mirrorable: true, muscles: { browOuterUpL: 0.16, browInnerUp: 0.09, eyeWideL: 0.10, eyeWideR: 0.06, noseSneerL: 0.06, mouthPucker: 0.06 } },
    // Unconscious lateral mouth & jaw shift + dimple (contemplative micro-tic)
    { dur: [0.80, 1.40], mirrorable: true, muscles: { mouthSide: 0.13, jawSide: 0.10, mouthDimpleL: 0.10, mouthShrugUpper: 0.07, eyeSquintR: 0.07 } },
    // Soft micro-lip-tuck & swallow settle
    { dur: [0.70, 1.25], mirrorable: false, muscles: { mouthRollUpper: 0.08, mouthRollLower: 0.11, mouthPressL: 0.10, mouthPressR: 0.10, neckSwallow: 0.16, cheekPuff: 0.05 } },
    // Gentle attentive eye-cheek crinkle + micro nostril flare
    { dur: [0.80, 1.30], mirrorable: true, muscles: { cheekSquintL: 0.11, cheekSquintR: 0.09, eyeSquintL: 0.10, eyeSquintR: 0.08, noseSneerL: 0.05, noseSneerR: 0.05, mouthSmileL: 0.08, mouthSmileR: 0.07 } },
  ],
  tense: [
    // Angry / skeptical / disgruntled micro-sneer (nasalis + upper lip curl + brow)
    { dur: [0.60, 1.15], mirrorable: true, muscles: { noseSneerL: 0.18, noseSneerR: 0.08, mouthUpperUpL: 0.13, browDownL: 0.16, browDownR: 0.11, eyeSquintL: 0.13, cheekSquintL: 0.10 } },
    // Suppressed irritation: pressurized lip-press + chin dimple + micro cheek puff + jaw jut
    { dur: [0.75, 1.35], mirrorable: false, muscles: { mouthPressL: 0.18, mouthPressR: 0.18, mouthShrugLower: 0.16, cheekPuff: 0.12, jawForward: 0.12, browDownL: 0.12, browDownR: 0.12, noseSneerL: 0.08, noseSneerR: 0.08 } },
    // Bitter asymmetric corner pull (DAO + risorius + lateral jaw tension)
    { dur: [0.70, 1.25], mirrorable: true, muscles: { mouthFrownL: 0.15, mouthFrownR: 0.08, mouthStretchL: 0.12, mouthDimpleL: 0.13, jawSide: 0.11, eyeSquintL: 0.12, eyeSquintR: 0.08 } },
    // Sharp skeptical brow-cock + tight lower lip
    { dur: [0.65, 1.20], mirrorable: true, muscles: { browOuterUpL: 0.18, browDownR: 0.15, eyeSquintR: 0.14, eyeWideL: 0.09, mouthSide: 0.12, mouthLowerDownL: 0.08 } },
  ],
  worry: [
    // Fleeting grief/worry inner-brow flash + chin quiver tension + subtle frown
    { dur: [0.80, 1.45], mirrorable: true, muscles: { browInnerUp: 0.18, mouthFrownL: 0.13, mouthFrownR: 0.11, mouthShrugLower: 0.15, mouthRollLower: 0.10, eyeSquintL: 0.08, eyeSquintR: 0.08 } },
    // Anxious micro-swallow + wide eye check + tense nostril breath
    { dur: [0.70, 1.25], mirrorable: true, muscles: { eyeWideL: 0.11, eyeWideR: 0.11, browInnerUp: 0.13, noseSneerL: 0.07, noseSneerR: 0.07, mouthPressL: 0.11, mouthPressR: 0.11, neckSwallow: 0.22 } },
    // Deflated lip-pucker + micro corner drop
    { dur: [0.85, 1.40], mirrorable: true, muscles: { mouthPucker: 0.12, mouthFrownL: 0.12, mouthFrownR: 0.10, browInnerUp: 0.11, mouthShrugUpper: 0.08 } },
  ],
  warm: [
    // Genuine fleeting Duchenne eye/cheek warmth + asymmetric smile
    { dur: [0.80, 1.45], mirrorable: true, muscles: { cheekSquintL: 0.14, cheekSquintR: 0.11, eyeSquintL: 0.12, eyeSquintR: 0.09, mouthSmileL: 0.15, mouthSmileR: 0.11, mouthDimpleL: 0.11, browOuterUpL: 0.09 } },
    // Playful brow lift + tiny nose crinkle + soft grin
    { dur: [0.70, 1.25], mirrorable: true, muscles: { browOuterUpL: 0.13, browOuterUpR: 0.09, noseSneerL: 0.07, noseSneerR: 0.06, mouthSmileL: 0.12, mouthSmileR: 0.10, eyeWideL: 0.07 } },
    // Warm attentive lip press + soft cheek swell
    { dur: [0.75, 1.30], mirrorable: true, muscles: { mouthPressL: 0.10, mouthPressR: 0.09, mouthDimpleL: 0.12, mouthDimpleR: 0.08, cheekSquintL: 0.10, cheekSquintR: 0.08 } },
  ],
};

function moodToFamily(mood, state) {
  if (mood === "angry" || mood === "skeptical" || mood === "cheekPuff" || mood === "smirk") return "tense";
  if (mood === "sad" || mood === "empathetic" || mood === "surprised" || mood === "thinking" || state === "thinking") return "worry";
  if (mood === "happy" || mood === "smileSoft" || mood === "smileBeam" || mood === "laugh" || mood === "wink" || mood === "smileShy" || mood === "kiss") return "warm";
  return "neutral";
}

// Smooth asymmetric bell envelope: brisk natural onset (0..0.28), subtle peak hold (0.28..0.52), gentle release (0.52..1.0)
function microEnvelope(p) {
  if (p <= 0 || p >= 1) return 0;
  if (p < 0.28) {
    const u = p / 0.28;
    return u * u * (3 - 2 * u);
  }
  if (p < 0.52) return 1.0;
  const u = (p - 0.52) / 0.48;
  return 1.0 - u * u * (3 - 2 * u);
}

export class FaceMicroExpressions {
  constructor() {
    this.intensity = 1.0;
    this._activeMicros = []; // supports up to 2 overlapping subtle micro-expressions
    this._nextMicroAt = 1.2;
    this._prevRms = 0;
    this._attackPulse = 0;      // smoothed vocal onset impulse (drives micro brow/eye/nostril emphasis!)
    this._phraseSide = 1;       // subtle drifting left/right speech asymmetry sign
    this._nextSideFlipAt = 2.5;
    this._wasSpeaking = false;
    this._postSpeechSettle = 0; // brief post-phrase lip-press/chin-settle beat when finishing a sentence
    this._seedA = Math.random() * 100;
    this._seedB = Math.random() * 100;
    this._seedC = Math.random() * 100;
  }

  _spawnMicro(t, family, isSpeaking) {
    const pool = MICRO_LIBRARY[family] || MICRO_LIBRARY.neutral;
    const tpl = pool[Math.floor(Math.random() * pool.length)];
    const [dMin, dMax] = tpl.dur;
    const dur = dMin + Math.random() * (dMax - dMin);
    const dir = (tpl.mirrorable && Math.random() < 0.5) ? -1 : 1;
    // Slightly crisper & punchier during speech, softly varied in idle
    const amp = (0.72 + Math.random() * 0.48) * (isSpeaking ? 0.92 : 1.0);
    this._activeMicros.push({
      start: t,
      dur,
      dir,
      amp,
      muscles: tpl.muscles,
    });
    if (this._activeMicros.length > 2) {
      this._activeMicros.shift();
    }
  }

  _applyMappedMuscle(targets, rawKey, val, dir, speechMouthDamp) {
    if (val <= 0.001) return;
    // Mouth-closing / puckering micro-muscles yield gently to active lip-sync visemes so articulation stays crisp!
    const isClosure =
      rawKey === "mouthPressL" || rawKey === "mouthPressR" ||
      rawKey === "mouthRollUpper" || rawKey === "mouthRollLower" ||
      rawKey === "mouthPucker" || rawKey === "cheekPuff";
    const v = isClosure ? val * speechMouthDamp : val;
    if (v <= 0.001) return;

    if (rawKey === "mouthSide") {
      addSoft(targets, dir > 0 ? "mouthLeft" : "mouthRight", v);
      return;
    }
    if (rawKey === "jawSide") {
      addSoft(targets, dir > 0 ? "jawLeft" : "jawRight", v);
      return;
    }
    if (rawKey.endsWith("L") || rawKey.endsWith("R")) {
      const base = rawKey.slice(0, -1);
      const origLeft = rawKey.endsWith("L");
      const useLeft = dir > 0 ? origLeft : !origLeft;
      addSoft(targets, `${base}${useLeft ? "Left" : "Right"}`, v);
      return;
    }
    addSoft(targets, rawKey, v);
  }

  /**
   * Mutate `targets` with organic full-face micro-expressions for the current frame.
   */
  apply(targets, dt, t, ctx = {}) {
    const master = clamp01(this.intensity);
    if (master <= 0.001 || ctx.isAsleep || ctx.visionLive) return;

    // Scale gently down during extreme cinematic reactions (scare/rage/doom/manic/meltdown)
    // so full-strength cinematic keyframes remain clean while keeping faint micro-tremor life.
    const dramaticMul = ctx.dramaticActive ? 0.22 : 1.0;
    const scale = master * dramaticMul;

    const mood = ctx.mood || "neutral";
    const state = ctx.state || "idle";
    const isSpeaking = Boolean(ctx.isSpeaking);
    const speakE = clamp01(ctx.speakingEnergy || 0);
    const rms  = clamp01(ctx.rms || 0);
    const low  = clamp01(ctx.low || 0);
    const mid  = clamp01(ctx.mid || 0);
    const high = clamp01(ctx.high || 0);
    const breath = ctx.breath || 0; // -1..+1 sinusoidal chest breath
    const family = moodToFamily(mood, state);

    // Track vocal onset attacks (fast positive energy jumps drive realistic syllable micro-emphasis!)
    const rmsDelta = Math.max(0, rms - this._prevRms) / Math.max(dt, 0.008);
    this._prevRms = rms;
    const attackKick = clamp01(rmsDelta * 0.24) * speakE;
    this._attackPulse = Math.max(this._attackPulse * Math.exp(-7.5 * dt), attackKick);

    // Drift subtle human left/right speech asymmetry slowly across phrases
    if (t >= this._nextSideFlipAt) {
      this._phraseSide = Math.random() < 0.5 ? 1 : -1;
      this._nextSideFlipAt = t + 2.2 + Math.random() * 3.4;
    }

    // Trigger brief organic post-phrase lip-press & swallow settle when finishing speech
    if (this._wasSpeaking && !isSpeaking) {
      this._postSpeechSettle = 1.0;
    }
    this._wasSpeaking = isSpeaking;
    if (this._postSpeechSettle > 0.001) {
      this._postSpeechSettle = Math.max(0, this._postSpeechSettle - dt * 1.45);
    }

    // Mouth-closure damping when actively articulating speech phonemes
    const speechMouthDamp = 1.0 - clamp01(speakE * 0.85 + rms * 0.45);

    // -----------------------------------------------------------------------
    // 1. CONTINUOUS SUBTLE LIVING FACIAL TONUS (All Muscle Groups, Non-Cyclic)
    // -----------------------------------------------------------------------
    const a = t + this._seedA;
    const b = t + this._seedB;
    const c = t + this._seedC;
    const w1 = 0.5 + 0.5 * Math.sin(a * 0.43) * Math.cos(b * 0.29);
    const w2 = 0.5 + 0.5 * Math.sin(b * 0.67 + 1.1) * Math.sin(c * 0.37);
    const w3 = Math.sin(c * 0.51) * Math.cos(a * 0.73); // -1..+1 asymmetric drift
    const inhale = Math.max(0, breath); // 0..1 on breath inhale

    // Breathing nostril flare (nasalis) + faint soft periorbital & brow poise
    addSoft(targets, "noseSneerLeft",  (0.032 * inhale + 0.014 * w1) * scale);
    addSoft(targets, "noseSneerRight", (0.032 * inhale + 0.014 * w2) * scale);
    addSoft(targets, "eyeSquintLeft",  (0.028 * w1 + 0.014 * Math.max(0, w3)) * scale);
    addSoft(targets, "eyeSquintRight", (0.028 * w2 + 0.014 * Math.max(0, -w3)) * scale);
    addSoft(targets, "cheekSquintLeft",  0.026 * w1 * scale);
    addSoft(targets, "cheekSquintRight", 0.026 * w2 * scale);

    // Subtle living brow tonus (asymmetric micro-poise)
    if (family === "tense") {
      addSoft(targets, "browDownLeft",  (0.055 * w1 + 0.025 * Math.max(0, w3)) * scale);
      addSoft(targets, "browDownRight", (0.055 * w2 + 0.025 * Math.max(0, -w3)) * scale);
      addSoft(targets, "mouthShrugLower", 0.042 * w2 * speechMouthDamp * scale);
    } else if (family === "worry") {
      addSoft(targets, "browInnerUp", (0.060 * w1) * scale);
      addSoft(targets, "mouthFrownLeft",  0.036 * w1 * speechMouthDamp * scale);
      addSoft(targets, "mouthFrownRight", 0.036 * w2 * speechMouthDamp * scale);
    } else {
      addSoft(targets, "browInnerUp", 0.026 * w1 * scale);
      addSoft(targets, "browOuterUpLeft",  0.030 * Math.max(0, w3) * scale);
      addSoft(targets, "browOuterUpRight", 0.030 * Math.max(0, -w3) * scale);
    }

    // Tiny unconscious lip-corner & chin micro-tone when not speaking
    if (speechMouthDamp > 0.15) {
      const idleLip = speechMouthDamp * scale;
      addSoft(targets, "mouthDimpleLeft",  0.032 * Math.max(0, w3) * idleLip);
      addSoft(targets, "mouthDimpleRight", 0.032 * Math.max(0, -w3) * idleLip);
      addSoft(targets, "mouthShrugLower",  0.028 * w2 * idleLip);
      if (w3 > 0.25) addSoft(targets, "mouthLeft",  (w3 - 0.25) * 0.040 * idleLip);
      if (w3 < -0.25) addSoft(targets, "mouthRight", (-w3 - 0.25) * 0.040 * idleLip);
    }

    // -----------------------------------------------------------------------
    // 2. SPEECH-DRIVEN FULL-FACE PROSODIC MICRO-EXPRESSIONS (Every Muscle!)
    // -----------------------------------------------------------------------
    if (speakE > 0.03) {
      const sp = speakE * scale;
      const att = this._attackPulse * scale;
      const sL = this._phraseSide > 0 ? 1.0 : 0.62;
      const sR = this._phraseSide > 0 ? 0.62 : 1.0;
      const phraseWave = 0.5 + 0.5 * Math.sin(t * 3.1 + this._seedA * 0.2);
      const syllWave   = 0.5 + 0.5 * Math.sin(t * 6.8 + this._seedB * 0.3);

      // A. Brows: prosodic emphasis lifts on vocal attacks + emotional corrugator accent on tense/focused speech
      const browBoost = (0.08 * phraseWave + 0.16 * att + 0.08 * mid) * sp;
      if (family === "tense") {
        addSoft(targets, "browDownLeft",     (0.11 + 0.14 * att + 0.07 * low) * sp * sL);
        addSoft(targets, "browDownRight",    (0.11 + 0.14 * att + 0.07 * low) * sp * sR);
        addSoft(targets, "browOuterUpLeft",  0.09 * att * sp * (1.2 - sL * 0.5));
        addSoft(targets, "browOuterUpRight", 0.09 * att * sp * (1.2 - sR * 0.5));
      } else {
        addSoft(targets, "browInnerUp",      browBoost * 0.95);
        addSoft(targets, "browOuterUpLeft",  browBoost * 0.85 * sL);
        addSoft(targets, "browOuterUpRight", browBoost * 0.85 * sR);
      }

      // B. Eyes: emphatic orbicularis oculi micro-squint on loud/warm vowels + brief eyeWide flash on sharp vocal attacks!
      const eyeSq = (0.065 + 0.11 * mid + 0.07 * rms) * sp;
      addSoft(targets, "eyeSquintLeft",  eyeSq * sL);
      addSoft(targets, "eyeSquintRight", eyeSq * sR);
      if (att > 0.18) {
        const wideBurst = (att - 0.18) * 0.22;
        addSoft(targets, "eyeWideLeft",  wideBurst * sL);
        addSoft(targets, "eyeWideRight", wideBurst * sR);
      }

      // C. Nose: natural alar / nasalis nostril flare on loud vocal attacks, fricatives & tense speech!
      const noseAmt = (0.045 * rms + 0.11 * att + 0.07 * high + (family === "tense" ? 0.09 * syllWave : 0)) * sp;
      addSoft(targets, "noseSneerLeft",  noseAmt * sL);
      addSoft(targets, "noseSneerRight", noseAmt * sR);

      // D. Cheeks: malar pad elevation coupled to wide vowel resonance & prosodic peaks + subtle plosive air puff
      const cheekAmt = (0.065 * mid + 0.07 * rms + 0.08 * att) * sp;
      addSoft(targets, "cheekSquintLeft",  cheekAmt * sL);
      addSoft(targets, "cheekSquintRight", cheekAmt * sR);
      if (high > 0.25 || att > 0.30) {
        addSoft(targets, "cheekPuff", Math.min(0.085, (high * 0.06 + att * 0.07) * sp));
      }

      // E. Mouth corners, lip-peels & mentalis chin articulation (subtle natural human asymmetry!)
      addSoft(targets, "mouthDimpleLeft",  (0.06 + 0.07 * mid) * sp * sL);
      addSoft(targets, "mouthDimpleRight", (0.06 + 0.07 * mid) * sp * sR);
      addSoft(targets, "mouthStretchLeft",  (0.045 * high + 0.05 * att) * sp * sL);
      addSoft(targets, "mouthStretchRight", (0.045 * high + 0.05 * att) * sp * sR);
      addSoft(targets, "mouthUpperUpLeft",   (0.05 * rms + 0.08 * att + (family === "tense" ? 0.06 : 0)) * sp * sL);
      addSoft(targets, "mouthUpperUpRight",  (0.05 * rms + 0.08 * att + (family === "tense" ? 0.06 : 0)) * sp * sR);
      addSoft(targets, "mouthLowerDownLeft",  (0.045 * low + 0.06 * att) * sp * sL);
      addSoft(targets, "mouthLowerDownRight", (0.045 * low + 0.06 * att) * sp * sR);
      // Mentalis chin-pad tension during speech articulation & consonant transitions
      addSoft(targets, "mouthShrugLower", (0.055 * syllWave + 0.08 * high + 0.05 * att) * sp);
      addSoft(targets, "mouthShrugUpper", (0.040 * mid + 0.05 * att) * sp);

      // Subtle living asymmetric corner bias & micro lateral jaw nuance during phrasing
      const asymAmt = (0.045 * phraseWave + 0.055 * att) * sp;
      addSoft(targets, this._phraseSide > 0 ? "mouthLeft" : "mouthRight", asymAmt);
      addSoft(targets, this._phraseSide > 0 ? "jawLeft" : "jawRight", asymAmt * 0.72);
      if (family === "tense") {
        addSoft(targets, "jawForward", (0.055 + 0.08 * att) * sp);
        addSoft(targets, "mouthFrownLeft",  0.06 * phraseWave * sp * sL);
        addSoft(targets, "mouthFrownRight", 0.06 * phraseWave * sp * sR);
      } else if (family === "warm") {
        addSoft(targets, "mouthSmileLeft",  0.07 * phraseWave * sp * sL);
        addSoft(targets, "mouthSmileRight", 0.07 * phraseWave * sp * sR);
      }
    }

    // Brief organic post-sentence lip-press + chin-settle + laryngeal swallow beat!
    if (this._postSpeechSettle > 0.01 && speechMouthDamp > 0.4) {
      const env = Math.sin(this._postSpeechSettle * Math.PI) * scale;
      addSoft(targets, "mouthPressLeft",  0.14 * env);
      addSoft(targets, "mouthPressRight", 0.13 * env);
      addSoft(targets, "mouthRollLower", 0.09 * env);
      addSoft(targets, "mouthShrugLower", 0.09 * env);
      addSoft(targets, "neckSwallow", 0.20 * env);
    }

    // -----------------------------------------------------------------------
    // 3. FLEETING EKMAN-STYLE ASYMMETRIC MICRO-EXPRESSIONS (Scheduled Events)
    // -----------------------------------------------------------------------
    if (t >= this._nextMicroAt) {
      this._spawnMicro(t, family, isSpeaking);
      // Faster, livelier micro-expressions during speech/listening/tense moods; relaxed in calm idle
      const baseGap = isSpeaking ? 1.35 : (family === "tense" ? 1.75 : 2.35);
      const randGap = isSpeaking ? 1.65 : 2.65;
      this._nextMicroAt = t + baseGap + Math.random() * randGap;
    }

    for (let i = this._activeMicros.length - 1; i >= 0; i--) {
      const m = this._activeMicros[i];
      const p = (t - m.start) / m.dur;
      if (p >= 1.0) {
        this._activeMicros.splice(i, 1);
        continue;
      }
      const env = microEnvelope(p) * m.amp * scale;
      for (const [mk, mv] of Object.entries(m.muscles)) {
        this._applyMappedMuscle(targets, mk, mv * env, m.dir, speechMouthDamp);
      }
    }
  }
}
