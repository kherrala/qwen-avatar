/**
 * Local In-Browser Camera Vision Face Tracker (MediaPipe Face Landmarker)
 *
 * Runs 100% locally in the browser via WebGL/WASM — zero video frames leave the device.
 * Lazy-loaded on demand when the user enables "Face Mirror" mode.
 *
 * Outputs at 30-60 FPS:
 *  - All 52 ARKit facial blendshapes (1:1 match with AvatarController morph targets)
 *  - Calibrated 3D head pose (pitch, yaw, roll) from 4x4 facial transformation matrix
 *  - Live eye gaze (eyeYaw, eyePitch)
 *  - Optional 468-point facial landmark mesh overlay drawn onto the PiP preview canvas
 */
import * as THREE from "three";

const MP_VISION_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18";
const MP_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

// Clean facial feature contour index loops for the 468-point MediaPipe Face Mesh overlay
const CONTOUR_LOOPS = [
  // Face oval
  [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
   152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10],
  // Left eye
  [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7, 33],
  // Right eye
  [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249, 263],
  // Outer lips
  [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 61],
  // Inner lips
  [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 78],
];
const CONTOUR_OPEN = [
  // Left eyebrow
  [70, 63, 105, 66, 107],
  // Right eyebrow
  [300, 293, 334, 296, 336],
  // Nose bridge & tip
  [168, 6, 197, 195, 5, 4, 1],
];
const IRIS_INDICES = [468, 473];

function swapLeftRightName(name) {
  if (name.endsWith("Left")) return name.slice(0, -4) + "Right";
  if (name.endsWith("Right")) return name.slice(0, -5) + "Left";
  return name;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export class VisionFaceTracker {
  constructor({ videoEl, overlayCanvas, onFrame, onStatus } = {}) {
    this.videoEl = videoEl;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas ? overlayCanvas.getContext("2d") : null;
    this.onFrame = onFrame || (() => {});
    this.onStatus = onStatus || (() => {});
    // Optional tap on the landmarker's unprocessed output: (result, videoEl) for every frame with a face
    this.onRawResult = null;

    this.landmarker = null;
    this.stream = null;
    this.running = false;
    this.rafId = null;
    this.lastVideoTime = -1;

    this.mirror = true;
    this.showMesh = true;

    // Neutral pose & neutral gaze calibration (auto-calibrated on startup & on Recenter click)
    this.neutralPose = { pitch: 0, yaw: 0, roll: 0 };
    this.neutralGaze = { yaw: 0, pitch: 0 };
    this._calibSamples = [];
    this._gazeCalibSamples = [];
    this._needAutoCalib = true;
    this._needGazeCalib = true;

    // Smoothed state
    this._smoothPose = { pitch: 0, yaw: 0, roll: 0 };
    this._smoothEye = { yaw: 0, pitch: 0 };
    this._smoothShapes = {};
    this._tmpMat4 = new THREE.Matrix4();
    this._tmpEuler = new THREE.Euler(0, 0, 0, "YXZ");

    // Live FPS telemetry
    this._fpsFrames = 0;
    this._fpsLastAt = performance.now();
    this.fps = 0;
    this.faceDetected = false;
  }

  async _ensureModelLoaded() {
    if (this.landmarker) return;
    this.onStatus({ phase: "loading", text: "Loading local AI vision model..." });

    const visionMod = await import(`${MP_VISION_CDN}/vision_bundle.mjs`);
    const { FilesetResolver, FaceLandmarker } = visionMod;
    const fileset = await FilesetResolver.forVisionTasks(`${MP_VISION_CDN}/wasm`);

    const makeOptions = (delegate) => ({
      baseOptions: {
        modelAssetPath: MP_MODEL_URL,
        delegate,
      },
      runningMode: "VIDEO",
      numFaces: 1,
      minFaceDetectionConfidence: 0.45,
      minFacePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    });

    try {
      this.landmarker = await FaceLandmarker.createFromOptions(fileset, makeOptions("GPU"));
    } catch (gpuErr) {
      console.warn("MediaPipe GPU delegate unavailable, falling back to local CPU WASM:", gpuErr);
      this.landmarker = await FaceLandmarker.createFromOptions(fileset, makeOptions("CPU"));
    }
  }

  async start() {
    if (this.running) return;
    if (!window.isSecureContext) {
      const port = window.location.port ? `:${window.location.port}` : "";
      throw new Error(
        `Browser blocks camera on insecure HTTP (${window.location.origin}). Open http://localhost${port} or start server.py with --https.`
      );
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Camera API (navigator.mediaDevices.getUserMedia) is not available in this browser.");
    }

    this.onStatus({ phase: "camera", text: "Requesting webcam access..." });
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: "user",
        },
        audio: false,
      });
    } catch (firstErr) {
      if (firstErr && (firstErr.name === "OverconstrainedError" || firstErr.name === "ConstraintNotSatisfiedError")) {
        this.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } else if (firstErr && (firstErr.name === "NotAllowedError" || firstErr.name === "PermissionDeniedError")) {
        throw new Error(
          "Camera permission denied or blocked. Click the camera/lock icon in your browser address bar (and check macOS Privacy & Security → Camera)."
        );
      } else if (firstErr && firstErr.name === "NotFoundError") {
        throw new Error("No webcam detected on this device.");
      } else {
        throw firstErr;
      }
    }

    if (this.videoEl) {
      this.videoEl.srcObject = this.stream;
      this.videoEl.playsInline = true;
      this.videoEl.muted = true;
      await this.videoEl.play();
    }

    try {
      await this._ensureModelLoaded();
    } catch (err) {
      this.stop();
      throw err;
    }

    this.running = true;
    this.lastVideoTime = -1;
    this._needAutoCalib = true;
    this._needGazeCalib = true;
    this._calibSamples = [];
    this._gazeCalibSamples = [];
    this._smoothShapes = {};
    this._fpsFrames = 0;
    this._fpsLastAt = performance.now();
    this.onStatus({ phase: "active", text: "Local Vision Active · Looking for face...", fps: 0, faceDetected: false });

    this._loop();
  }

  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.srcObject = null;
    }
    if (this.overlayCtx && this.overlayCanvas) {
      this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    }
    this.faceDetected = false;
    this.onStatus({ phase: "idle", text: "Face Mirror off", fps: 0, faceDetected: false });
  }

  recenter() {
    this._needAutoCalib = true;
    this._needGazeCalib = true;
    this._calibSamples = [];
    this._gazeCalibSamples = [];
  }

  setMirror(enabled) {
    this.mirror = Boolean(enabled);
  }

  setShowMesh(enabled) {
    this.showMesh = Boolean(enabled);
    if (!this.showMesh && this.overlayCtx && this.overlayCanvas) {
      this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    }
  }

  _loop() {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(() => this._loop());

    const v = this.videoEl;
    if (!v || v.readyState < 2 || v.videoWidth === 0) return;

    const nowMs = performance.now();
    if (v.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = v.currentTime;

    let result;
    try {
      result = this.landmarker.detectForVideo(v, nowMs);
    } catch (err) {
      return;
    }

    // Update live FPS counter every ~500ms
    this._fpsFrames += 1;
    const elapsed = nowMs - this._fpsLastAt;
    if (elapsed >= 500) {
      this.fps = Math.round((this._fpsFrames * 1000) / elapsed);
      this._fpsFrames = 0;
      this._fpsLastAt = nowMs;
      this.onStatus({
        phase: "active",
        text: this.faceDetected ? `Local AI · ${this.fps} FPS` : "No face in view",
        fps: this.fps,
        faceDetected: this.faceDetected,
      });
    }

    const hasFace =
      result &&
      Array.isArray(result.faceBlendshapes) &&
      result.faceBlendshapes.length > 0 &&
      result.faceBlendshapes[0].categories;

    if (!hasFace) {
      if (this.faceDetected) {
        this.faceDetected = false;
        this.onStatus({ phase: "active", text: "No face in view", fps: this.fps, faceDetected: false });
      }
      if (this.overlayCtx && this.overlayCanvas) {
        this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
      }
      this.onFrame({ faceDetected: false });
      return;
    }

    if (!this.faceDetected) {
      this.faceDetected = true;
      this.onStatus({ phase: "active", text: `Local AI · ${this.fps || 30} FPS`, fps: this.fps, faceDetected: true });
    }
    if (this.onRawResult) this.onRawResult(result, v);

    // 1. Extract & calibrate 3D head pose from MediaPipe's 4x4 facial transformation matrix
    let rawPitch = 0;
    let rawYaw = 0;
    let rawRoll = 0;
    if (result.facialTransformationMatrixes && result.facialTransformationMatrixes.length > 0) {
      const mData = result.facialTransformationMatrixes[0].data;
      this._tmpMat4.fromArray(mData);
      this._tmpEuler.setFromRotationMatrix(this._tmpMat4, "YXZ");
      rawPitch = this._tmpEuler.x;
      rawYaw = this._tmpEuler.y;
      rawRoll = this._tmpEuler.z;

      if (this._needAutoCalib) {
        this._calibSamples.push([rawPitch, rawYaw, rawRoll]);
        if (this._calibSamples.length >= 8) {
          let sp = 0, sy = 0, sr = 0;
          for (const [p, y, r] of this._calibSamples) {
            sp += p; sy += y; sr += r;
          }
          const n = this._calibSamples.length;
          this.neutralPose = { pitch: sp / n, yaw: sy / n, roll: sr / n };
          this._needAutoCalib = false;
        }
      }
    }

    // Convert camera pose into avatar rig angles (natural mirror behavior by default!)
    const signM = this.mirror ? -1 : 1;
    const targetPitch = THREE.MathUtils.clamp((rawPitch - this.neutralPose.pitch) * 1.15, -0.45, 0.45);
    const targetYaw   = THREE.MathUtils.clamp(signM * (rawYaw - this.neutralPose.yaw) * 1.15, -0.58, 0.58);
    const targetRoll  = THREE.MathUtils.clamp(signM * (rawRoll - this.neutralPose.roll) * 1.05, -0.42, 0.42);

    const poseAlpha = 0.34;
    this._smoothPose.pitch += (targetPitch - this._smoothPose.pitch) * poseAlpha;
    this._smoothPose.yaw   += (targetYaw   - this._smoothPose.yaw)   * poseAlpha;
    this._smoothPose.roll  += (targetRoll  - this._smoothPose.roll)  * poseAlpha;

    // 2. Map & calibrate all 52 ARKit blendshapes with fast-attack / smooth-release jitter suppression
    const rawCats = result.faceBlendshapes[0].categories;
    const mapped = {};
    for (const cat of rawCats) {
      const rawName = cat.categoryName;
      if (!rawName || rawName === "_neutral") continue;
      // In Mirror mode, user's right side mirrors to avatar's left side (screen right)
      const targetName = this.mirror ? swapLeftRightName(rawName) : rawName;
      let val = cat.score;

      // Natural perceptual response curves so blinks close fully & speech/smiles feel crisp
      if (targetName === "eyeBlinkLeft" || targetName === "eyeBlinkRight") {
        val = smoothstep(0.10, 0.68, val);
      } else if (targetName === "jawOpen") {
        val = clamp01(Math.max(0, val - 0.02) * 1.18);
      } else if (targetName.startsWith("mouthSmile")) {
        val = clamp01(val * 0.92);
      } else if (targetName.startsWith("brow")) {
        val = clamp01(val * 1.05);
      } else if (targetName === "mouthPucker" || targetName === "mouthFunnel") {
        val = clamp01(val * 0.90);
      } else {
        val = clamp01(val);
      }

      // Fast response on blinks/jaw, silky smoothing on subtle cheeks/brows
      const isFast =
        targetName.startsWith("eyeBlink") ||
        targetName === "jawOpen" ||
        targetName.startsWith("mouth");
      const alpha = isFast ? 0.58 : 0.36;
      const prev = this._smoothShapes[targetName] ?? 0;
      const next = prev + (val - prev) * alpha;
      this._smoothShapes[targetName] = next;
      mapped[targetName] = next;
    }

    // 3. Hybrid High-Precision Gaze & Full 360° Eye-Roll Tracking
    //    Fuses direct 3D iris landmarks (468 & 473 inside eye sockets) + MediaPipe ARKit eyeLook* scores!
    const lookScreenRight = ((mapped.eyeLookOutLeft || 0) + (mapped.eyeLookInRight || 0)) * 0.5;
    const lookScreenLeft  = ((mapped.eyeLookInLeft || 0) + (mapped.eyeLookOutRight || 0)) * 0.5;
    const lookUp   = ((mapped.eyeLookUpLeft || 0) + (mapped.eyeLookUpRight || 0)) * 0.5;
    const lookDown = ((mapped.eyeLookDownLeft || 0) + (mapped.eyeLookDownRight || 0)) * 0.5;
    const bsYaw   = (lookScreenRight - lookScreenLeft) * 0.62;
    const bsPitch = (lookDown - lookUp) * 0.52;

    let lmYaw = bsYaw;
    let lmPitch = bsPitch;
    const lms = result.faceLandmarks?.[0];
    const blinkAmt = Math.max(mapped.eyeBlinkLeft || 0, mapped.eyeBlinkRight || 0);
    if (lms && lms[468] && lms[473] && blinkAmt < 0.55) {
      // Measure exact normalized iris position inside both eye sockets:
      // Eye A (image-left): outer=33, inner=133, top=159, bottom=145, iris=468
      // Eye B (image-right): inner=362, outer=263, top=386, bottom=374, iris=473
      const measureEye = (outerI, innerI, topI, botI, irisI) => {
        const o = lms[outerI], inn = lms[innerI], tp = lms[topI], bt = lms[botI], ir = lms[irisI];
        const dx = inn.x - o.x, dy = inn.y - o.y;
        const w2 = dx * dx + dy * dy + 1e-6;
        // Horizontal fraction in [0..1] along eye axis, centered at 0.5
        const u = ((ir.x - o.x) * dx + (ir.y - o.y) * dy) / w2 - 0.5;
        // Vertical offset relative to eye corner centerline, normalized by eye width (robust to lid blink!)
        const eyeW = Math.sqrt(w2);
        const midY = 0.5 * (o.y + inn.y);
        const lidMidY = 0.5 * (tp.y + bt.y);
        const refY = 0.65 * midY + 0.35 * lidMidY;
        const v = (ir.y - refY) / Math.max(eyeW * 0.42, 1e-4);
        return { u, v };
      };
      const eA = measureEye(33, 133, 159, 145, 468);
      const eB = measureEye(362, 263, 386, 374, 473);
      // Both eA.u and eB.u increase toward image-right (+X raw); flip sign when mirrored!
      const rawIrisX = 0.5 * (eA.u + eB.u);
      const rawIrisY = 0.5 * (eA.v + eB.v);
      const signEyeX = this.mirror ? -1 : 1;
      lmYaw   = signEyeX * rawIrisX * 1.45;
      lmPitch = rawIrisY * 0.72;
    }

    const fusedYaw   = 0.58 * lmYaw + 0.42 * bsYaw;
    const fusedPitch = 0.52 * lmPitch + 0.48 * bsPitch;

    if (this._needGazeCalib && blinkAmt < 0.25) {
      this._gazeCalibSamples.push([fusedYaw, fusedPitch]);
      if (this._gazeCalibSamples.length >= 8) {
        let gy = 0, gp = 0;
        for (const [y, p] of this._gazeCalibSamples) { gy += y; gp += p; }
        this.neutralGaze = {
          yaw: gy / this._gazeCalibSamples.length,
          pitch: gp / this._gazeCalibSamples.length,
        };
        this._needGazeCalib = false;
      }
    }

    // Freeze gaze smoothly during hard blinks so lids closing never tug irises downward
    if (blinkAmt < 0.62) {
      const tgtEyeYaw   = THREE.MathUtils.clamp(fusedYaw - this.neutralGaze.yaw, -0.46, 0.46);
      const tgtEyePitch = THREE.MathUtils.clamp(fusedPitch - this.neutralGaze.pitch, -0.36, 0.34);
      this._smoothEye.yaw   += (tgtEyeYaw   - this._smoothEye.yaw)   * 0.52;
      this._smoothEye.pitch += (tgtEyePitch - this._smoothEye.pitch) * 0.52;
    }

    // Also boost eyelid follow-through morphs gently so big upward eye rolls lift upper lids naturally!
    if (this._smoothEye.pitch < -0.10) {
      const upBoost = clamp01((-this._smoothEye.pitch - 0.08) * 1.8);
      mapped.eyeLookUpLeft  = Math.max(mapped.eyeLookUpLeft || 0, upBoost);
      mapped.eyeLookUpRight = Math.max(mapped.eyeLookUpRight || 0, upBoost);
    } else if (this._smoothEye.pitch > 0.10) {
      const dnBoost = clamp01((this._smoothEye.pitch - 0.08) * 1.8);
      mapped.eyeLookDownLeft  = Math.max(mapped.eyeLookDownLeft || 0, dnBoost);
      mapped.eyeLookDownRight = Math.max(mapped.eyeLookDownRight || 0, dnBoost);
    }

    // 4. Optional real-time 468-point facial landmark mesh overlay on PiP preview canvas
    if (this.showMesh && this.overlayCtx && this.overlayCanvas && result.faceLandmarks?.[0]) {
      this._drawMeshOverlay(result.faceLandmarks[0], v.videoWidth, v.videoHeight);
    }

    this.onFrame({
      faceDetected: true,
      blendshapes: mapped,
      headPitch: this._smoothPose.pitch,
      headYaw: this._smoothPose.yaw,
      headRoll: this._smoothPose.roll,
      eyeYaw: this._smoothEye.yaw,
      eyePitch: this._smoothEye.pitch,
      fps: this.fps,
    });
  }

  _drawMeshOverlay(landmarks, vw, vh) {
    const canvas = this.overlayCanvas;
    const ctx = this.overlayCtx;
    if (canvas.width !== vw || canvas.height !== vh) {
      canvas.width = vw;
      canvas.height = vh;
    }
    ctx.clearRect(0, 0, vw, vh);

    const px = (lm) => (this.mirror ? (1 - lm.x) * vw : lm.x * vw);
    const py = (lm) => lm.y * vh;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Subtle glowing facial contour loops (oval, eyes, lips)
    ctx.strokeStyle = "rgba(82, 232, 255, 0.78)";
    ctx.lineWidth = Math.max(1.4, vw / 320);
    for (const loop of CONTOUR_LOOPS) {
      ctx.beginPath();
      for (let i = 0; i < loop.length; i++) {
        const lm = landmarks[loop[i]];
        if (!lm) continue;
        if (i === 0) ctx.moveTo(px(lm), py(lm));
        else ctx.lineTo(px(lm), py(lm));
      }
      ctx.stroke();
    }

    // Eyebrows & nose bridge
    ctx.strokeStyle = "rgba(166, 214, 255, 0.72)";
    for (const seg of CONTOUR_OPEN) {
      ctx.beginPath();
      for (let i = 0; i < seg.length; i++) {
        const lm = landmarks[seg[i]];
        if (!lm) continue;
        if (i === 0) ctx.moveTo(px(lm), py(lm));
        else ctx.lineTo(px(lm), py(lm));
      }
      ctx.stroke();
    }

    // Iris tracking dots
    ctx.fillStyle = "#3ddc97";
    const r = Math.max(2.6, vw / 190);
    for (const idx of IRIS_INDICES) {
      const lm = landmarks[idx];
      if (!lm) continue;
      ctx.beginPath();
      ctx.arc(px(lm), py(lm), r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
