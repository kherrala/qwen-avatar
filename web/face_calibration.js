/**
 * "Calibrate to my face": fit the avatar's appearance to the person in the camera.
 *
 * Shape. A dozen face proportions (widths and heights in the frontal plane, divided by the distance
 * between the eyes) are measured on MediaPipe's face landmarks while the person looks straight at
 * the camera with a relaxed face. The avatar's own proportions, and how each appearance morph
 * changes them, come from assets/face_calibration.json (blender/scripts/build_face_metrics.py).
 * The person is compared with MediaPipe's average face, the avatar is moved by the same relative
 * amounts, and a small bounded least-squares fit finds the morph weights that do it.
 *
 * Colour. Skin, hair and iris colour are sampled from the video and matched to the nearest presets.
 * The white of the eye serves as the exposure reference, so a dim or bright room matters less.
 *
 * Everything runs locally on frames the face tracker already has; nothing leaves the browser.
 */

export const CALIBRATION_MODEL_URL = "/assets/face_calibration.json";

// MediaPipe Face Landmarker indices (R / L are the person's own right and left)
const LM = {
  eyeOuterR: 33, eyeInnerR: 133, eyeOuterL: 263, eyeInnerL: 362,
  lidUpR: 159, lidLoR: 145, lidUpL: 386, lidLoL: 374,
  nasion: 168, subnasale: 2, noseWingR: 48, noseWingL: 278,
  mouthCornerR: 61, mouthCornerL: 291, lipTop: 0, lipMeetUp: 13, lipMeetLo: 14, lipBottom: 17,
  menton: 152, cheekR: 234, cheekL: 454, jawR: 172, jawL: 397, chinR: 150, chinL: 379,
  foreheadTop: 10, foreheadMid: 151, cheekSkinR: 50, cheekSkinL: 280, irisR: 468, irisL: 473,
};
const EYE_RING_R = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const EYE_RING_L = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const IRIS_EDGE_R = [469, 470, 471, 472];
const IRIS_EDGE_L = [474, 475, 476, 477];

// How much each proportion counts in the fit: the ones a passing expression can change count less
const METRIC_TRUST = { eyeHeight: 0.5, lipHeight: 0.7, eyeTilt: 0.15 };
// A webcam at arm's length exaggerates some differences and landmarks jitter: stay within these bounds
const MAX_RATIO = 1.28;
const MIN_RATIO = 0.78;
const MAX_TILT_SHIFT = 0.1;

const FRAMES_WANTED = 36;
const MAX_YAW_DEG = 9;
const MAX_PITCH_DEG = 14;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const median = (values) => {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
};

/**
 * Face proportions from one set of landmarks, in the order of model.metrics.
 * Must stay in step with _measure() in blender/scripts/build_face_metrics.py.
 * Also returns how far the head is turned away from the camera, in degrees.
 */
export function measureFace(landmarks, videoWidth, videoHeight) {
  // Image space -> a right-handed space in pixels: x to the image's right, y up, z toward the camera
  const p = (name) => {
    const l = landmarks[LM[name]];
    return [l.x * videoWidth, -l.y * videoHeight, -l.z * videoWidth];
  };
  const mid = (a, b) => [0.5 * (a[0] + b[0]), 0.5 * (a[1] + b[1]), 0.5 * (a[2] + b[2])];

  // The face's own frame: across the eyes, up from chin to eyes, and out of the face
  const eyeR = mid(p("eyeOuterR"), p("eyeInnerR"));
  const eyeL = mid(p("eyeOuterL"), p("eyeInnerL"));
  const origin = mid(eyeR, eyeL);
  const across = unit(sub(eyeL, eyeR));
  const out = unit(cross(across, sub(origin, p("menton"))));
  const up = cross(out, across);
  const x = (name) => dot(sub(p(name), origin), across);
  const y = (name) => dot(sub(p(name), origin), up);

  const span = Math.hypot(...sub(eyeL, eyeR));
  const widthR = x("eyeInnerR") - x("eyeOuterR");
  const widthL = x("eyeOuterL") - x("eyeInnerL");
  const metrics = [
    (x("cheekL") - x("cheekR")) / span,
    (x("jawL") - x("jawR")) / span,
    (x("chinL") - x("chinR")) / span,
    -y("menton") / span,
    (y("subnasale") - y("menton")) / span,
    (y("nasion") - y("subnasale")) / span,
    (x("noseWingL") - x("noseWingR")) / span,
    (x("mouthCornerL") - x("mouthCornerR")) / span,
    ((y("lipTop") - y("lipMeetUp")) + (y("lipMeetLo") - y("lipBottom"))) / span,
    (0.5 * (widthR + widthL)) / span,
    (0.5 * ((y("lidUpR") - y("lidLoR")) + (y("lidUpL") - y("lidLoL")))) / span,
    0.5 * ((y("eyeOuterR") - y("eyeInnerR")) / widthR + (y("eyeOuterL") - y("eyeInnerL")) / widthL),
  ];
  return {
    metrics,
    yawDeg: (Math.asin(Math.max(-1, Math.min(1, across[2]))) * 180) / Math.PI,
    pitchDeg: (Math.asin(Math.max(-1, Math.min(1, up[2]))) * 180) / Math.PI,
  };
}

/**
 * Morph weights that give the avatar the measured proportions.
 * currentMorphs: the avatar's appearance weights now; morphs the fit does not own (gender, age, ...)
 * stay as they are and are accounted for. Returns { weights, report }.
 */
export function fitAppearance(model, measured, currentMorphs = {}, { strength = 1.0 } = {}) {
  const n = model.metrics.length;
  const fit = model.fit;

  // Where the avatar stands with the fitted morphs at zero
  const start = model.base.slice();
  for (const [key, effect] of Object.entries(model.morphs)) {
    if (fit.includes(key)) continue;
    const w = currentMorphs[key] || 0;
    if (w) for (let m = 0; m < n; m++) start[m] += w * effect[m];
  }

  // Move it by the same relative amount the person differs from the average face
  const wanted = new Array(n);
  const scale = new Array(n);
  for (let m = 0; m < n; m++) {
    const name = model.metrics[m];
    if (name === "eyeTilt") {
      const shift = Math.max(-MAX_TILT_SHIFT, Math.min(MAX_TILT_SHIFT, measured[m] - model.reference[m]));
      wanted[m] = strength * shift;
      scale[m] = (METRIC_TRUST[name] ?? 1) / 0.08;
    } else {
      const ratio = Math.max(MIN_RATIO, Math.min(MAX_RATIO, measured[m] / model.reference[m]));
      wanted[m] = start[m] * strength * (ratio - 1);
      scale[m] = (METRIC_TRUST[name] ?? 1) / Math.abs(start[m]);
    }
  }

  // Bounded least squares by coordinate descent: every weight in turn takes its best value in [0, 1]
  const J = fit.map((key) => model.morphs[key]);
  const w = new Array(fit.length).fill(0);
  const power = J.map((col) => col.reduce((acc, v, m) => acc + (scale[m] * v) ** 2, 0));
  const ridge = 0.08 * (power.reduce((a, b) => a + b, 0) / power.length);
  const residual = wanted.slice();
  for (let sweep = 0; sweep < 300; sweep++) {
    let moved = 0;
    for (let k = 0; k < fit.length; k++) {
      let grad = 0;
      for (let m = 0; m < n; m++) grad += scale[m] * scale[m] * J[k][m] * (residual[m] + J[k][m] * w[k]);
      const next = Math.max(0, Math.min(1, grad / (power[k] + ridge)));
      const step = next - w[k];
      if (step !== 0) {
        for (let m = 0; m < n; m++) residual[m] -= J[k][m] * step;
        w[k] = next;
        moved = Math.max(moved, Math.abs(step));
      }
    }
    if (moved < 1e-4) break;
  }

  const weights = {};
  // (a few hundredths of a morph are the fit trading errors around, not something seen in the camera)
  fit.forEach((key, k) => { weights[key] = w[k] < 0.06 ? 0 : Math.round(w[k] * 100) / 100; });
  // A feature is either wider or narrower, not both
  for (const [a, b] of [["morph_nose_wide", "morph_nose_narrow"], ["morph_mouth_wide", "morph_mouth_narrow"], ["morph_cheeks_full", "morph_cheeks_hollow"]]) {
    if (a in weights && b in weights) {
      const both = Math.min(weights[a], weights[b]);
      weights[a] = Math.round((weights[a] - both) * 100) / 100;
      weights[b] = Math.round((weights[b] - both) * 100) / 100;
    }
  }

  const report = model.metrics.map((name, m) => ({
    name,
    person: measured[m],
    average: model.reference[m],
    wanted: wanted[m],
    left: residual[m],
  }));
  return { weights, report };
}

// --- Colour -----------------------------------------------------------------------------------

const luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** Hue (degrees) and saturation of a linear-light colour, taken in display space where the usual colour names live. */
function hueSaturation(linear) {
  const c = linear.map((v) => Math.max(0, v) ** (1 / 2.2));
  const max = Math.max(c[0], c[1], c[2]);
  const min = Math.min(c[0], c[1], c[2]);
  const d = max - min;
  let hue = 0;
  if (d > 1e-6) {
    if (max === c[0]) hue = ((c[1] - c[2]) / d) % 6;
    else if (max === c[1]) hue = (c[2] - c[0]) / d + 2;
    else hue = (c[0] - c[1]) / d + 4;
    hue = (hue * 60 + 360) % 360;
  }
  return { hue, saturation: max > 1e-6 ? d / max : 0 };
}

function medianColour(pixels) {
  if (pixels.length < 12) return null;
  return [0, 1, 2].map((ch) => median(pixels.map((px) => px[ch])));
}

function insidePolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Linear-light RGB samples of skin, hair, iris and the white of the eye from one video frame. */
function sampleColours(ctx, width, height, landmarks) {
  const image = ctx.getImageData(0, 0, width, height).data;
  const toLinear = (v) => (v / 255) ** 2.2;
  const at = (px, py) => {
    const xi = Math.round(px);
    const yi = Math.round(py);
    if (xi < 0 || yi < 0 || xi >= width || yi >= height) return null;
    const o = (yi * width + xi) * 4;
    return [toLinear(image[o]), toLinear(image[o + 1]), toLinear(image[o + 2])];
  };
  const pt = (index) => [landmarks[index].x * width, landmarks[index].y * height];
  const disc = (centre, radius) => {
    const out = [];
    for (let dy = -radius; dy <= radius; dy += 2) {
      for (let dx = -radius; dx <= radius; dx += 2) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const c = at(centre[0] + dx, centre[1] + dy);
        if (c) out.push(c);
      }
    }
    return out;
  };

  const chin = pt(LM.menton);
  const top = pt(LM.foreheadTop);
  const faceHeight = Math.hypot(top[0] - chin[0], top[1] - chin[1]);
  const upDir = [(top[0] - chin[0]) / faceHeight, (top[1] - chin[1]) / faceHeight];
  const patch = Math.max(3, Math.round(faceHeight * 0.035));

  const skin = medianColour([
    ...disc(pt(LM.cheekSkinR), patch), ...disc(pt(LM.cheekSkinL), patch), ...disc(pt(LM.foreheadMid), patch),
  ]);

  // Hair: a band above the top of the forehead, across the middle of the head
  const hairPixels = [];
  const side = [-upDir[1], upDir[0]];
  for (const lift of [0.13, 0.18, 0.23]) {
    for (const across of [-0.18, -0.09, 0, 0.09, 0.18]) {
      hairPixels.push(...disc([
        top[0] + upDir[0] * faceHeight * lift + side[0] * faceHeight * across,
        top[1] + upDir[1] * faceHeight * lift + side[1] * faceHeight * across,
      ], patch));
    }
  }
  const hair = medianColour(hairPixels);

  // Eyes: the brightest part of the opening is the white, a ring around the pupil is the iris
  const whites = [];
  const iris = [];
  for (const [ring, irisCentre, irisEdge] of [[EYE_RING_R, LM.irisR, IRIS_EDGE_R], [EYE_RING_L, LM.irisL, IRIS_EDGE_L]]) {
    const poly = ring.map(pt);
    const xs = poly.map((q) => q[0]);
    const ys = poly.map((q) => q[1]);
    const hasIris = landmarks.length > irisEdge[3];
    const centre = hasIris ? pt(irisCentre) : null;
    const radius = hasIris ? irisEdge.reduce((acc, i) => acc + Math.hypot(pt(i)[0] - centre[0], pt(i)[1] - centre[1]), 0) / 4 : 0;
    const opening = [];
    for (let py = Math.floor(Math.min(...ys)); py <= Math.max(...ys); py++) {
      for (let px = Math.floor(Math.min(...xs)); px <= Math.max(...xs); px++) {
        if (!insidePolygon(px, py, poly)) continue;
        const c = at(px, py);
        if (!c) continue;
        const d = hasIris ? Math.hypot(px - centre[0], py - centre[1]) / radius : 9;
        if (d > 0.45 && d < 0.85) iris.push(c);
        else if (d > 1.15) opening.push(c);
      }
    }
    opening.sort((a, b) => luminance(a) - luminance(b));
    whites.push(...opening.slice(Math.floor(opening.length * 0.6), Math.floor(opening.length * 0.95)));
  }
  // Drop reflections of lamps and windows from the iris sample
  iris.sort((a, b) => luminance(a) - luminance(b));
  return { skin, hair, white: medianColour(whites), iris: medianColour(iris.slice(0, Math.floor(iris.length * 0.8))) };
}

/**
 * Nearest avatar presets for the sampled colours; a key is null when the sample is not trustworthy.
 * Levels are linear-light luminance relative to the white of the eye.
 */
export function classifyColours({ skin, hair, white, iris }) {
  const out = { skinTone: null, hairColor: null, eyeColor: null };
  if (!skin) return out;
  // Without a usable white (eyes in shadow, glasses glare) assume ordinary light skin for the exposure
  const exposure = white && luminance(white) > luminance(skin) * 1.05 ? luminance(white) : luminance(skin) / 0.52;
  const skinLevel = luminance(skin) / exposure;
  out.skinTone = skinLevel > 0.62 ? "fair"
    : skinLevel > 0.48 ? "light_warm"
    : skinLevel > 0.37 ? "medium_olive"
    : skinLevel > 0.27 ? "tan_golden"
    : skinLevel > 0.16 ? "brown"
    : "deep_rich";

  if (hair) {
    const level = luminance(hair) / exposure;
    const { hue, saturation } = hueSaturation(hair);
    const skinColour = hueSaturation(skin);
    const likeSkin = Math.abs(level - skinLevel) < 0.3 * skinLevel && Math.abs(saturation - skinColour.saturation) < 0.12
      && Math.abs(hue - skinColour.hue) < 14;
    if (!likeSkin) {              // otherwise: bald, shaved or a high forehead - leave the hair alone
      out.hairColor = level < 0.012 ? "black"
        : level < 0.05 ? "dark_brown"
        : saturation < 0.16 && level > 0.15 ? "silver"
        : (hue < 20 || hue > 345) && saturation > 0.62 && level < 0.30 ? "auburn"
        : level > 0.20 && hue >= 20 && hue < 62 ? "blonde"
        : "chestnut";
    }
  }

  if (iris) {
    const level = luminance(iris) / exposure;
    const { hue, saturation } = hueSaturation(iris);
    out.eyeColor = hue > 185 && hue < 265 && saturation > 0.14 ? "blue"
      : hue > 70 && hue <= 185 && saturation > 0.16 ? "green"
      : saturation < 0.14 ? (level > 0.10 ? "gray" : "brown")
      : level > 0.16 && saturation > 0.6 && hue > 24 && hue < 52 ? "amber"
      : level > 0.08 ? "hazel"
      : "brown";
  }
  return out;
}

// --- Collecting frames --------------------------------------------------------------------------

/**
 * Feed it the tracker's raw results; it keeps the frames where the person faces the camera with a
 * relaxed face, and once it has enough, result() gives the median proportions and colours.
 */
export class FaceCalibrator {
  constructor() {
    this.shapes = [];
    this.colours = [];
    this.hint = "Look straight at the camera, face relaxed";
    this._canvas = document.createElement("canvas");
    this._ctx = this._canvas.getContext("2d", { willReadFrequently: true });
  }

  get progress() {
    return Math.min(1, this.shapes.length / FRAMES_WANTED);
  }

  get done() {
    return this.shapes.length >= FRAMES_WANTED;
  }

  addFrame(result, video) {
    const landmarks = result?.faceLandmarks?.[0];
    if (!landmarks || !video?.videoWidth) {
      this.hint = "No face in view";
      return;
    }
    const face = measureFace(landmarks, video.videoWidth, video.videoHeight);
    if (Math.abs(face.yawDeg) > MAX_YAW_DEG || Math.abs(face.pitchDeg) > MAX_PITCH_DEG) {
      this.hint = "Face the camera straight on";
      return;
    }
    const scores = {};
    for (const c of result.faceBlendshapes?.[0]?.categories || []) scores[c.categoryName] = c.score;
    // Only clear cases: resting faces differ a lot in what the tracker scores them
    const smiling = Math.max(scores.mouthSmileLeft || 0, scores.mouthSmileRight || 0) > 0.55;
    const blinking = Math.max(scores.eyeBlinkLeft || 0, scores.eyeBlinkRight || 0) > 0.6;
    if ((scores.jawOpen || 0) > 0.25 || smiling || blinking) {
      this.hint = "Relax your face: mouth closed, eyes open";
      return;
    }
    this.hint = "Hold still…";
    this.shapes.push(face.metrics);

    // Colours from every sixth good frame are plenty
    if (this.shapes.length % 6 === 1) {
      const scaleDown = Math.min(1, 640 / video.videoWidth);
      const w = Math.round(video.videoWidth * scaleDown);
      const h = Math.round(video.videoHeight * scaleDown);
      if (this._canvas.width !== w || this._canvas.height !== h) {
        this._canvas.width = w;
        this._canvas.height = h;
      }
      this._ctx.drawImage(video, 0, 0, w, h);
      this.colours.push(sampleColours(this._ctx, w, h, landmarks));
    }
  }

  /** null until at least a third of the wanted frames have been collected. */
  result() {
    if (this.shapes.length < FRAMES_WANTED / 3) return null;
    const metrics = this.shapes[0].map((_, m) => median(this.shapes.map((s) => s[m])));
    const colour = {};
    for (const part of ["skin", "hair", "white", "iris"]) {
      const got = this.colours.map((c) => c[part]).filter(Boolean);
      colour[part] = got.length ? [0, 1, 2].map((ch) => median(got.map((c) => c[ch]))) : null;
    }
    return { metrics, colours: classifyColours(colour), frames: this.shapes.length };
  }
}

let modelPromise = null;
export function loadCalibrationModel() {
  if (!modelPromise) {
    modelPromise = fetch(CALIBRATION_MODEL_URL).then((r) => {
      if (!r.ok) throw new Error(`face calibration model: HTTP ${r.status}`);
      return r.json();
    }).catch((err) => {
      modelPromise = null;
      throw err;
    });
  }
  return modelPromise;
}
