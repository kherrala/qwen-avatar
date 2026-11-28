/**
 * Three.js Real-Time Talking-Head Avatar Controller
 * Drives:
 *  - Multi-mesh synchronized morph targets (52 ARKit + 15 Oculus Visemes + 10 Appearance Morphs)
 *  - 10-bone skeletal rig (breathing, head sway/nods, eye gaze tracking, micro-saccades, jaw)
 *  - Grapheme-to-Viseme real-time speech lip-sync scheduler
 *  - Emotional/conversational facial muscle moods
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import {
  loadStudioEnvironment, STUDIO_ENV_ROTATION_Y, StudioScenePass, installSoftboxShadows, softboxShadowRadius,
} from "./studio_environment.js";
import { ResolutionGovernor } from "./render_governor.js";
import { FaceSecondaryMotion } from "./secondary_motion.js";
import { FaceMicroExpressions } from "./micro_expressions.js?v=1";
import { addBeardShells } from "./beard_shells.js";
import { addScalpStrands } from "./scalp_strands.js";
import { addMouthDepthShade } from "./mouth_shading.js";
import { EYEWEAR_STYLES, EYEWEAR_COLORS, EYEWEAR_LENSES, EyewearRig } from "./eyewear.js?v=5";
import { FINANCE_BRANDS, FinanceBrandingRig } from "./finance_branding.js?v=3";
import { FinanceVestRig, FinanceOvershirtRig } from "./finance_vest.js?v=6";

export { EYEWEAR_STYLES, EYEWEAR_COLORS, EYEWEAR_LENSES, FINANCE_BRANDS };

// Simulated hair guide chains around the head (hair cards blend between the two nearest)
const HAIR_GUIDE_COUNT = 12;

const VISEME_NAMES = [
  "viseme_sil", "viseme_PP", "viseme_FF", "viseme_TH", "viseme_DD",
  "viseme_kk", "viseme_CH", "viseme_SS", "viseme_nn", "viseme_RR",
  "viseme_aa", "viseme_E", "viseme_I", "viseme_O", "viseme_U",
];

// Keep in step with HAIR_STYLES in blender/scripts/avatar_anatomy.py
export const HAIR_STYLE_MESHES = {
  long: "Hair_Long_Flowing",
  xlong: "Hair_Long_Extra",
  medium: "Hair_Medium_Layered",
  bangs: "Hair_Medium_Bangs",
  short: "Hair_Short_Modern",
  slick: "Hair_Slick_Back",
  ponytail: "Hair_Slick_Ponytail",
  bun: "Hair_Slick_Bun",
  none: null,
};

// Keep in step with GARMENT_STYLES in blender/scripts/avatar_anatomy.py
export const GARMENT_STYLE_MESHES = {
  sweater: "Avatar_Garment_Sweater",
  vest: "Avatar_Garment_Vest",
  overshirt: "Avatar_Garment_Overshirt",
  tee: "Avatar_Garment_Tee",
  turtleneck: "Avatar_Garment_Turtleneck",
  hoodie: "Avatar_Garment_Hoodie",
  leather: "Avatar_Garment_Leather",
};

// Garment colours; "default" leaves every garment in the colour it was made in
// (charcoal knit, white T-shirt, grey hoodie, black leather)
export const GARMENT_COLORS = {
  default: null,
  black: 0x0e0e10,
  charcoal: 0x2b3038,
  white: 0xe6e4df,
  navy: 0x17233f,
  burgundy: 0x5a1220,
  forest: 0x1d3a2a,
  camel: 0xa87d4f,
  red: 0xa5161c,
};

// Which of the four base cuts a style is built on: it shares that cut's hairline, and with it the
// painted hair-root mask on the scalp skin
const HAIR_STYLE_BASE = {
  long: "long", xlong: "long", medium: "medium", bangs: "medium",
  short: "short", slick: "slick", ponytail: "slick", bun: "slick",
};

export const BEARD_STYLE_MESHES = {
  none: null,
  stubble: "FacialHair_Beard_Stubble",
  goatee: "FacialHair_Beard_Goatee",
  full: "FacialHair_Beard_Trimmed",
};

// Calibrated for neutral high-key hair_albedo.png & beard/stubble maps
export const HAIR_COLOR_TINTS = {
  chestnut: 0x7d4628,
  dark_brown: 0x3b2316,
  black: 0x1a181b,
  auburn: 0xb84a24,
  blonde: 0xebd08c,
  silver: 0xd0d5de,
};

// Live Skin Tone multipliers applied cleanly to both face & ears (base baked as light_warm!)
export const SKIN_TONE_TINTS = {
  fair:         0xfff2ec,
  light_warm:   0xffffff,
  medium_olive: 0xe2cfb6,
  tan_golden:   0xd8b48e,
  brown:        0xa87658,
  deep_rich:    0x744b38,
};

export const LIP_SHADES = {
  soft_rose:    0xb86670,
  natural_nude: 0xa6625d,
  warm_coral:   0xc95a4c,
  berry_mauve:  0x8c3554,
  classic_red:  0x9a1c26,
  deep_plum:    0x5c1d34,
};

export const BLUSH_SHADES = {
  soft_peach:  0xd96858,
  rosy_pink:   0xd4506a,
  berry_flush: 0xa83854,
  terracotta:  0xba5a42,
};

export const SHADOW_SHADES = {
  warm_bronze: 0x7c4c34,
  rose_plum:   0x6c354c,
  smoky_slate: 0x2a2630,
  champagne:   0xa87c52,
  emerald:     0x285648,
  midnight:    0x24345c,
};

export const MASCARA_SHADES = {
  jet_black:     0x09080b,
  soft_espresso: 0x2a1810,
  midnight_blue: 0x102454,
  burgundy_plum: 0x4c1428,
  emerald_lash:  0x0f3b2e,
};

export const MAKEUP_PRESETS = {
  none: {
    lipShade: "natural_nude", lipAmount: 0.0,
    blushShade: "soft_peach", blushAmount: 0.0,
    shadowShade: "warm_bronze", shadowAmount: 0.0,
    linerAmount: 0.0, linerColor: 0x161110,
    mascaraShade: "soft_espresso", mascaraAmount: 0.0, lashLength: 0.0,
  },
  soft_glow: {
    lipShade: "soft_rose", lipAmount: 0.22,
    blushShade: "soft_peach", blushAmount: 0.26,
    shadowShade: "warm_bronze", shadowAmount: 0.36,
    linerAmount: 0.42, linerColor: 0x1d1513,
    mascaraShade: "jet_black", mascaraAmount: 0.48, lashLength: 0.35,
  },
  rose_glam: {
    lipShade: "berry_mauve", lipAmount: 0.76,
    blushShade: "rosy_pink", blushAmount: 0.56,
    shadowShade: "rose_plum", shadowAmount: 0.68,
    linerAmount: 0.78, linerColor: 0x140e10,
    mascaraShade: "jet_black", mascaraAmount: 0.78, lashLength: 0.72,
  },
  bold_red: {
    lipShade: "classic_red", lipAmount: 0.90,
    blushShade: "terracotta", blushAmount: 0.46,
    shadowShade: "champagne", shadowAmount: 0.54,
    linerAmount: 0.86, linerColor: 0x100d0e,
    mascaraShade: "jet_black", mascaraAmount: 0.86, lashLength: 0.80,
  },
  smoky_evening: {
    lipShade: "natural_nude", lipAmount: 0.58,
    blushShade: "berry_flush", blushAmount: 0.48,
    shadowShade: "smoky_slate", shadowAmount: 0.88,
    linerAmount: 0.95, linerColor: 0x0b0a0c,
    mascaraShade: "jet_black", mascaraAmount: 0.96, lashLength: 0.95,
  },
};

export const EYE_COLORS = {
  hazel:      { label: "Hazel",        rgb: 0x8f6b32 },
  brown:      { label: "Warm Brown",   rgb: 0x6b3e1f },
  espresso:   { label: "Dark Espresso", rgb: 0x3b2212 },
  blue:       { label: "Ice Blue",     rgb: 0x3b86c4 },
  green:      { label: "Emerald",     rgb: 0x2f8a52 },
  amber:      { label: "Amber Gold",  rgb: 0xc98a22 },
  gray:       { label: "Storm Gray",  rgb: 0x7a8a9c },
  violet:     { label: "Violet",      rgb: 0x7c4cc8 },
  cyber_cyan: { label: "Cyber Cyan",  rgb: 0x1ee6ff },
  crimson:    { label: "Crimson",     rgb: 0xc82236 },
};

export const TATTOO_COLORS = {
  ink_black:  0x181d22,
  ink_navy:   0x1b2d44,
  ink_red:    0x7e1d26,
  ink_white:  0xd8d6d0,
  ink_gold:   0xb88c3a,
};

export const CYBER_METALS = {
  chrome:    0xc8d0dc,
  gold:      0xd8b058,
  titanium:  0x2c3038,
  copper:    0xb86b42,
};

export const CYBER_NEONS = {
  none:    0x000000,
  cyan:    0x00e5ff,
  magenta: 0xff2a9d,
  lime:    0x88ff2a,
  amber:   0xffa21a,
  crimson: 0xff2442,
};

export const APPEARANCE_MORPHS = [
  { key: "morph_masculine", label: "Masculine Structure" },
  { key: "morph_feminine", label: "Extra Feminine" },
  { key: "morph_age_mature", label: "Mature Age" },
  { key: "morph_adams_apple", label: "Adam's Apple (Larynx)" },
  { key: "morph_neck_anatomy", label: "Neck Tendons & Relief" },
  { key: "morph_face_wide", label: "Face Width" },
  { key: "morph_face_long", label: "Face Length" },
  { key: "morph_jaw_strong", label: "Jaw Definition" },
  { key: "morph_chin_pointed", label: "Pointed V-Chin" },
  { key: "morph_chin_cleft", label: "Chin Cleft" },
  { key: "morph_cheekbones_high", label: "High Cheekbones" },
  { key: "morph_cheeks_hollow", label: "Hollow Cheekbones" },
  { key: "morph_cheeks_full", label: "Full Soft Cheeks" },
  { key: "morph_eyes_large", label: "Eye Size (Doe Eyes)" },
  { key: "morph_eyes_almond", label: "Almond / Cat-Eye Tilt" },
  { key: "morph_eyes_deep_set", label: "Deep-Set Eyes" },
  { key: "morph_eye_fold", label: "Soft Upper-Lid Fold" },
  { key: "morph_nose_bridge_high", label: "High Nose Bridge" },
  { key: "morph_nose_wide", label: "Nose Width" },
  { key: "morph_nose_narrow", label: "Narrow Nose" },
  { key: "morph_nose_long", label: "Nose Length" },
  { key: "morph_nose_upturn", label: "Nose Tip Upturn" },
  { key: "morph_midface_project", label: "Midface Projection" },
  { key: "morph_lips_full", label: "Lip Fullness" },
  { key: "morph_mouth_wide", label: "Wide Mouth" },
  { key: "morph_mouth_narrow", label: "Petite Rosebud Mouth" },
  { key: "morph_brow_prominent", label: "Brow Prominence" },
  { key: "morph_ears_pointed", label: "Pointed Ears" },
];

/**
 * Convert an English/European spoken word into a sequence of Oculus visemes
 * for crisp co-articulated lip-sync.
 */
function wordToVisemes(word) {
  const clean = (word || "").toLowerCase().replace(/[^a-zäöåü]/g, "");
  if (!clean) return ["viseme_sil"];
  const seq = [];
  let i = 0;
  while (i < clean.length) {
    const two = clean.slice(i, i + 2);
    const ch = clean[i];
    if (two === "th") { seq.push("viseme_TH"); i += 2; continue; }
    if (two === "ch" || two === "sh" || two === "zh") { seq.push("viseme_CH"); i += 2; continue; }
    if (two === "oo" || two === "ou" || two === "ow") { seq.push("viseme_U"); i += 2; continue; }
    if (two === "ee" || two === "ea" || two === "ie") { seq.push("viseme_I"); i += 2; continue; }
    if (two === "ph") { seq.push("viseme_FF"); i += 2; continue; }

    if ("pbm".includes(ch)) seq.push("viseme_PP");
    else if ("fv".includes(ch)) seq.push("viseme_FF");
    else if ("szcx".includes(ch)) seq.push("viseme_SS");
    else if ("dt".includes(ch)) seq.push("viseme_DD");
    else if ("kgq".includes(ch)) seq.push("viseme_kk");
    else if ("nl".includes(ch)) seq.push("viseme_nn");
    else if (ch === "r") seq.push("viseme_RR");
    else if ("j".includes(ch)) seq.push("viseme_CH");
    else if ("aä".includes(ch)) seq.push("viseme_aa");
    else if (ch === "e") seq.push("viseme_E");
    else if ("iy".includes(ch)) seq.push("viseme_I");
    else if ("oöå".includes(ch)) seq.push("viseme_O");
    else if ("uwü".includes(ch)) seq.push("viseme_U");
    i += 1;
  }
  // Collapse consecutive duplicates & cap per word so rapid speech stays smooth
  const dedup = [];
  for (const v of seq) {
    if (dedup[dedup.length - 1] !== v) dedup.push(v);
  }
  return dedup.length ? dedup.slice(0, 6) : ["viseme_aa"];
}

export class AvatarController {
  constructor(canvas) {
    this.canvas = canvas;
    const isMobileLike = typeof navigator !== "undefined" && (
      /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || "") || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)
    );
    this.renderQuality = isMobileLike ? "balanced" : "ultra";
    const initMaxDpr = this.renderQuality === "ultra" ? 2 : 1.5;

    // EffectComposer owns MSAA via HalfFloatType WebGLRenderTarget -> skip unused default-backbuffer MSAA!
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, initMaxDpr));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Cinema-grade AgX Tone Mapping (rich lifelike desaturated skin highlights, zero orange plastic clipping!)
    this.renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    // Enable crisp soft studio shadows (hair-on-forehead, chin-on-neck, nose depth!)
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Contact-hardening softbox penumbra (stock PCF soft shadows ignore shadow.radius and stay razor sharp)
    installSoftboxShadows();
    // Scales render resolution down when the GPU saturates (holds 60 FPS, keeps WebGPU speech synthesis fed)
    this.resGovernor = new ResolutionGovernor();
    this._synthBusy = false;
    this._synthWaiting = false;
    this._synthWaitingSince = 0;
    this._skipFrame = false;
    this._exactSpeech = false; // audio-aligned visemes are playing this frame
    this.secondaryMotion = new FaceSecondaryMotion();
    this.microExpressions = new FaceMicroExpressions();
    this.activeEyeYaw = 0;
    this.activeEyePitch = 0;

    // Reusable zero-GC scratch math objects for the 60fps animation hot loop
    this._tmp = {
      q1: new THREE.Quaternion(),
      q2: new THREE.Quaternion(),
      q3: new THREE.Quaternion(),
      q4: new THREE.Quaternion(),
      e1: new THREE.Euler(0, 0, 0, "XYZ"),
      v1: new THREE.Vector3(),
      v2: new THREE.Vector3(),
      v3: new THREE.Vector3(),
      v4: new THREE.Vector3(),
      v5: new THREE.Vector3(),
      v6: new THREE.Vector3(),
      m1: new THREE.Matrix4(),
      m2: new THREE.Matrix4(),
      m3: new THREE.Matrix4(),
      m4: new THREE.Matrix4(),
      whiteCol: new THREE.Color(0xffffff),
      targets: Object.create(null),
      visemeAccum: Object.create(null),
    };
    // Hair guide chains: HAIR_GUIDE_COUNT simulated strands evenly spaced around the head (index 0 at the
    // front, counting toward the avatar's left). Every hair card follows the two guides nearest its azimuth.
    this._hairGuideSpecs = Array.from({ length: HAIR_GUIDE_COUNT }, (_, k) => {
      const az = (2 * Math.PI * k) / HAIR_GUIDE_COUNT;
      return {
        anchor: new THREE.Vector3(0.098 * Math.sin(az), -0.068, 0.098 * Math.cos(az) - 0.012),
        // Slightly different stiffness per guide, so neighbouring sections never swing in perfect unison
        stiffnessMul: 0.86 + 0.20 * (0.5 + 0.5 * Math.sin(k * 2.4 + 0.7)),
      };
    });
    this._lastEffectiveLashGlam = -1;
    this._tabHidden = typeof document !== "undefined" ? document.hidden : false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1018);

    // Custom Photographic Beauty Portrait Studio Softbox IBL Environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(this._createPortraitStudioEnv(), 0.035).texture;
    this.scene.environmentIntensity = 0.28;
    pmrem.dispose();

    // Real captured studio HDRI replaces the procedural panels once loaded (true IBL + soft cyclorama backdrop)
    this._backdropColor = this.scene.background;
    this.studioEnv = null;
    loadStudioEnvironment().then((tex) => {
      const proceduralEnv = this.scene.environment;
      this.studioEnv = tex;
      this.scene.environment = tex;
      this.scene.environmentRotation.y = STUDIO_ENV_ROTATION_Y;
      this.scene.background = tex;
      this.scene.backgroundRotation.y = STUDIO_ENV_ROTATION_Y;
      this.scene.backgroundBlurriness = 0.3;
      if (proceduralEnv) proceduralEnv.dispose();
      this.setLightingPreset(this.activeLightingPreset);
    }).catch((err) => console.warn("Studio HDRI unavailable, keeping procedural studio environment:", err));

    // Classic 85mm f/1.8 Studio Portrait Telephoto Lens (fov 22 -> flattering facial compression, hero framing on 16:9!)
    this.camera = new THREE.PerspectiveCamera(22, 1, 0.05, 20);
    this.camera.position.set(0, 0.005, 1.06);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, -0.015, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 0.56;
    this.controls.maxDistance = 2.10;
    this.controls.minPolarAngle = Math.PI * 0.32;
    this.controls.maxPolarAngle = Math.PI * 0.68;
    this.controls.minAzimuthAngle = -Math.PI * 0.35;
    this.controls.maxAzimuthAngle = Math.PI * 0.35;
    this.controls.update();

    // Smooth camera focus tweening (cancels immediately when user drags OrbitControls!)
    this.camFocus = null;
    this.controls.addEventListener("start", () => { this.camFocus = null; });

    this.activeLightingPreset = "rembrandt";
    this._setupLights();
    this._setupPostProcessing();
    this._setupTransitionFX();

    // Loader with Draco decompression
    this.draco = new DRACOLoader();
    this.draco.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");
    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(this.draco);

    // Rig & Morph state
    this.avatarRoot = null;
    this.morphMeshes = [];
    this.styleMeshes = {};
    this.hairMaterials = [];
    this.beardMaterials = [];
    this.scalpMaterials = [];
    this.browMaterials = [];
    this.lashMaterials = [];
    this.lashMascaraUniforms = [];
    this.currentLashLength = 0.35;
    this._lastEffectiveLashGlam = -1;
    this.skinMaterials = [];
    this.skinAgeUniforms = [];
    this.skinMakeupUniforms = [];
    this.skinDetailUniforms = [];
    this.earSSSUniforms = [];
    this.sssStrength = 0.82;
    this.skinDetailStrength = 1.00;
    this.gestureAudioCtx = null;
    this._activeTransformGain = null;
    this._transformChordIdx = 0;
    this.eyeUniforms = { L: null, R: null };
    this.bones = {};
    this.boneRest = {};
    this.activeHairStyle = "long";
    this.activeBeardStyle = "none";
    this.activeGarment = "sweater";
    this.activeGarmentColor = "default";
    this.eyewearRig = new EyewearRig();
    this.eyewear = { style: "none", color: "black", lens: "clear_ar" };
    this.brandingRig = new FinanceBrandingRig();
    this.branding = { ...this.brandingRig.config };
    this.vestRig = new FinanceVestRig();
    this.overshirtRig = new FinanceOvershirtRig();
    this.activeHairColor = "chestnut";
    this.activeSkinTone = "light_warm";
    this.eyeConfig = { left: "hazel", right: "hazel", heterochromia: false, cyberOptics: 0.0, cyberColor: "cyan" };
    this.makeup = { ...MAKEUP_PRESETS.soft_glow };
    this.details = {
      freckles: 0.12,
      scar: "none",           // none | brow_slash | cheek_duel | nose_chin
      scarIntensity: 0.72,
      scarFreshness: 0.35,    // 0 = healed pale, 1 = fresh pinkish-red
      tattoo: "none",         // none | cyber_geo | tribal | star_neck
      tattooColor: "ink_black",
      tattooOpacity: 0.78,
      cyberware: "none",      // none | v_seams | neural_port | mantis_trim
      cyberMetal: "chrome",
      cyberNeon: "none",
      cyberGlow: 0.75,
    };
    this.ageAmount = 0;
    this.appearanceWeights = {};
    this.currentAppearanceWeights = {};
    this.hairShape = { volume: 0.0, length: 0.0, wave: 0.0 };

    // Smooth animated transition state (colors, shaders, 3D morphs & holographic scanline!)
    this.styleLerpSpeed = 8.5;
    this.animTargets = {
      skinColor: new THREE.Color(SKIN_TONE_TINTS[this.activeSkinTone]),
      hairColor: new THREE.Color(HAIR_COLOR_TINTS[this.activeHairColor]),
      beardColor: new THREE.Color(HAIR_COLOR_TINTS[this.activeHairColor]).multiplyScalar(0.78),
      scalpColor: new THREE.Color(HAIR_COLOR_TINTS[this.activeHairColor]).multiplyScalar(0.76),
      browColor: new THREE.Color(HAIR_COLOR_TINTS[this.activeHairColor]).multiplyScalar(0.78),
      hairShape: { volume: 0.0, length: 0.0, wave: 0.0 },
      ageAmount: 0,
      eyeL: { color: new THREE.Color(EYE_COLORS.hazel.rgb), cyberEye: 0, cyberColor: new THREE.Color(CYBER_NEONS.cyan) },
      eyeR: { color: new THREE.Color(EYE_COLORS.hazel.rgb), cyberEye: 0, cyberColor: new THREE.Color(CYBER_NEONS.cyan) },
      makeup: {
        lipColor: new THREE.Color(LIP_SHADES[this.makeup.lipShade]),
        lipAmount: this.makeup.lipAmount,
        blushColor: new THREE.Color(BLUSH_SHADES[this.makeup.blushShade]),
        blushAmount: this.makeup.blushAmount,
        shadowColor: new THREE.Color(SHADOW_SHADES[this.makeup.shadowShade]),
        shadowAmount: this.makeup.shadowAmount,
        linerColor: new THREE.Color(this.makeup.linerColor),
        linerAmount: this.makeup.linerAmount,
        mascaraColor: new THREE.Color(MASCARA_SHADES[this.makeup.mascaraShade] ?? MASCARA_SHADES.jet_black),
        mascaraAmount: this.makeup.mascaraAmount ?? 0.48,
        lashLength: this.makeup.lashLength ?? 0.35,
      },
      details: {
        freckles: this.details.freckles,
        scarWeights: new THREE.Vector3(0, 0, 0),
        scarIntensity: this.details.scarIntensity,
        scarFreshness: this.details.scarFreshness,
        tattooWeights: new THREE.Vector3(0, 0, 0),
        tattooColor: new THREE.Color(TATTOO_COLORS.ink_black),
        tattooOpacity: this.details.tattooOpacity,
        cyberWeights: new THREE.Vector3(0, 0, 0),
        cyberMetalColor: new THREE.Color(CYBER_METALS.chrome),
        cyberGlowColor: new THREE.Color(CYBER_NEONS.none),
        cyberGlowStrength: 0,
      },
    };
    this.transitionFx = {
      active: false,
      elapsed: 0,
      duration: 0.78,
      swapDone: true,
      pendingHair: null,
      pendingBeard: null,
      dir: 1,
      scanColor: new THREE.Color(0x46dcff),
      flourishAmt: 0,
      meshBloom: [], // [{ obj, elapsed, duration }]
    };

    // Real-time hair physics: HAIR_GUIDE_COUNT guide chains x 3 chain tiers (upper / mid / tip).
    // The chain node positions live directly in the uniform array every hair material shares.
    this.hairPhysicsUniforms = [];
    this._hairChainNodes = Array.from({ length: HAIR_GUIDE_COUNT * 3 }, () => new THREE.Vector3());
    this.hairPhysics = {
      headRestInv: null,
      headRestLocalInv: new THREE.Matrix4(),
      neckRestLocal: new THREE.Matrix4(),
      chestRestLocal: new THREE.Matrix4(),
      headToNeck: new THREE.Matrix4(),
      neckToHead: new THREE.Matrix4(),
      headToBody: new THREE.Matrix4(),
      bodyToHead: new THREE.Matrix4(),
      qPrev: new THREE.Quaternion(),
      guides: this._hairGuideSpecs.map((_, k) => ({
        pos: [this._hairChainNodes[k * 3], this._hairChainNodes[k * 3 + 1], this._hairChainNodes[k * 3 + 2]],
        vel: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
      })),
      initialized: false,
    };
    this.pupilScale = 1.0;

    // Load 2K dynamic Wrinkles, Makeup & Cyberpunk Detail/Scar/Tattoo/Cyberware maps with anisotropic filtering!
    const texLoader = new THREE.TextureLoader();
    const maxAniso = Math.min(this.renderQuality === "ultra" ? 8 : 4, this.renderer.capabilities.getMaxAnisotropy());
    const loadDataTex = (path, repeat = false) => {
      const t = texLoader.load(path);
      t.flipY = false; // glTF UV convention!
      t.colorSpace = THREE.NoColorSpace;
      t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.anisotropy = maxAniso;
      return t;
    };
    this.wrinkleTex     = loadDataTex("/assets/skin_wrinkles_normal.webp?v=4");
    this.tensionTex     = loadDataTex("/assets/skin_tension_masks.webp?v=4");
    this.microPoreTex   = loadDataTex("/assets/skin_micropore_normal.webp?v=5", true);
    this.makeupTex      = loadDataTex("/assets/skin_makeup_masks.webp?v=8");
    this.detailsTex     = loadDataTex("/assets/skin_details_masks.webp?v=3");
    this.scarsTex       = loadDataTex("/assets/skin_scars_masks.webp?v=2");
    this.scarsNrmTex    = loadDataTex("/assets/skin_scars_normal.webp?v=2");
    this.tattoosTex     = loadDataTex("/assets/skin_tattoos_masks.webp?v=2");
    this.cyberTex       = loadDataTex("/assets/skin_cyberware_masks.webp?v=2");
    this.cyberNrmTex    = loadDataTex("/assets/skin_cyberware_normal.webp?v=2");
    // Painted hair roots on the scalp skin, one mask per hairstyle (R long, G medium, B short, A slick)
    this.hairRootTex    = loadDataTex("/assets/skin_hairline_masks.webp?v=3");
    this.hairRootUniforms = {
      uHairRootMap:   { value: this.hairRootTex },
      uHairRootSel:   { value: new THREE.Vector4(0, 0, 0, 0) },
      uHairRootColor: { value: new THREE.Color(0x3b2316) },
    };
    this._sharedDataTexSet = new Set([
      this.wrinkleTex, this.tensionTex, this.microPoreTex, this.makeupTex,
      this.detailsTex, this.scarsTex, this.scarsNrmTex, this.tattoosTex,
      this.cyberTex, this.cyberNrmTex, this.hairRootTex,
    ]);
    this.currentWeights = {};
    this.morphVel = {};
    this.targetExpression = {};
    this.audioLip = { active: false, rms: 0, low: 0, mid: 0, high: 0 };
    this.audioLipSmooth = { rms: 0, low: 0, mid: 0, high: 0 };
    this.dynamicFlush = 0;
    this.visionTracking = {
      active: false,
      faceDetected: false,
      blendshapes: {},
      headPitch: 0,
      headYaw: 0,
      headRoll: 0,
      eyeYaw: 0,
      eyePitch: 0,
    };

    // Procedural life state
    this.clock = new THREE.Clock();
    this.state = "idle"; // idle | listening | thinking | speaking
    this.mood = "neutral"; // neutral | happy | curious | surprised | empathetic | focus | ...
    this.pointer = { x: 0, y: 0 };
    this.saccade = { x: 0, y: 0, nextAt: 1.8 };
    this.blink = { value: 0, nextAt: 2.5, phase: "idle", timer: 0 };
    this.swallow = { active: false, elapsed: 0, duration: 0.72, nextAt: 8.5 };
    this.activeHeadYaw = 0;
    this.nodTimer = 0;
    // Attentive Focus state when user is actively speaking into microphone!
    this.userSpeaking = {
      active: false,
      blend: 0,
      lastBurstAt: 0,
      nextNodAt: 0,
      nodPulse: 0,
      tiltDir: 1,
    };

    // Autonomous Idle Posture, Yawn & Sleep/Wake-Up Lifecycle Director
    this.idleLife = {
      active: null,
      fromSpeech: false,
      elapsed: 0,
      duration: 2.4,
      nextAt: 1.1,
      lastIdx: -1,
      dir: 1,
      headPitch: 0,
      headYaw: 0,
      headRoll: 0,
      eyeYaw: 0,
      eyePitch: 0,
      chestExtra: 0,
      morphs: {},
    };
    this.sleep = {
      phase: "awake", // awake | drowsy | sleeping | waking
      timer: 0,
      lastActivityAt: 0,
      idleTimeout: 26.0, // gently dozes off after ~26s of quiet waiting!
      dir: 1,
      blinkOverride: 0,
      suppressPointer: false,
    };
    this._lastPointer = { x: 0, y: 0 };

    // Lip-sync timeline queue: [{ viseme, startTime, endTime, strength }]
    this.visemeQueue = [];
    this.isSpeaking = false;
    this.speakingEnergy = 0;

    this._bindEvents();
    this._onResize();
    this._animate();
  }

  _createPortraitStudioEnv() {
    // Dedicated virtual portrait photography studio for realistic circular octabox eye catchlights & soft wrap
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x11151f);
    const addPanel = (geo, col, pos, lookAt = [0, 0, 0]) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
      m.position.set(...pos);
      m.lookAt(...lookAt);
      envScene.add(m);
    };
    // 1. Large warm beauty octabox (top-left front — primary circular eye catchlight!)
    addPanel(new THREE.CircleGeometry(1.15, 32), new THREE.Color(3.6, 3.35, 3.05), [-2.1, 1.55, 2.8]);
    // 2. Soft cool studio fill strip (right side)
    addPanel(new THREE.PlaneGeometry(2.2, 2.8), new THREE.Color(1.25, 1.42, 1.72), [3.2, 0.35, 2.2]);
    // 3. Curved clamshell beauty reflector (under chin)
    addPanel(new THREE.PlaneGeometry(2.4, 1.2), new THREE.Color(1.05, 0.90, 0.80), [0.0, -2.2, 2.0]);
    // 4. Crisp dual portrait rim strips behind shoulders
    addPanel(new THREE.PlaneGeometry(1.4, 3.2), new THREE.Color(2.4, 2.6, 3.0), [2.4, 1.4, -2.5]);
    addPanel(new THREE.PlaneGeometry(1.2, 2.8), new THREE.Color(1.8, 1.5, 1.25), [-2.4, 1.0, -2.4]);
    // 5. Overhead soft ambient ceiling fill
    addPanel(new THREE.CircleGeometry(2.2, 24), new THREE.Color(0.55, 0.62, 0.78), [0.0, 3.8, 0.2]);
    return envScene;
  }

  _setupLights() {
    // True Photographic Softbox Portrait Lighting (sculptural chiaroscuro modeling + crisp natural sheen!)
    const hemi = new THREE.HemisphereLight(0xd4e2ff, 0x2e1f1a, 0.11);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff0df, 2.85);
    key.position.set(-1.62, 1.22, 0.82);
    key.castShadow = true;
    const shadowRes = this.renderQuality === "ultra" ? 2048 : 1024;
    key.shadow.mapSize.set(shadowRes, shadowRes);
    key.shadow.camera.near = 0.65;
    key.shadow.camera.far = 3.4;
    // Tight head/bust frustum packs ~5x higher shadow texel density across hair, brow, nose & chin!
    key.shadow.camera.left = -0.24;
    key.shadow.camera.right = 0.24;
    key.shadow.camera.top = 0.24;
    key.shadow.camera.bottom = -0.26;
    key.shadow.bias = -0.00015;
    key.shadow.normalBias = 0.0018;
    key.shadow.radius = softboxShadowRadius(key);
    this.scene.add(key);

    // Restrained cool studio fill (preserves true 3D nose/cheek/jaw modeling without flattening shadows!)
    const fill = new THREE.DirectionalLight(0x9ebef2, 0.24);
    fill.position.set(1.80, 0.12, 0.68);
    this.scene.add(fill);

    // Subtle warm under-chin clamshell reflector bounce (lifts neck slightly without erasing chin shadow!)
    const bounce = new THREE.DirectionalLight(0xffd0b0, 0.12);
    bounce.position.set(0.0, -0.95, 1.05);
    this.scene.add(bounce);

    // Crisp portrait back-rim separation lights (placed cleanly behind head for silky hair/jaw rim!)
    const rimR = new THREE.DirectionalLight(0xdcecff, 0.58);
    rimR.position.set(0.72, 1.15, -1.65);
    this.scene.add(rimR);

    const rimL = new THREE.DirectionalLight(0xffcfa2, 0.34);
    rimL.position.set(-0.85, 0.65, -1.55);
    this.scene.add(rimL);

    // Keep extra eye point light off (primary catchlight is computed cleanly on optical cornea!)
    const eyeCatch = new THREE.PointLight(0xffffff, 0.0, 2.5);
    eyeCatch.position.set(-0.28, 0.24, 0.92);
    this.scene.add(eyeCatch);

    this.lights = { hemi, key, fill, bounce, rimR, rimL, eyeCatch };
  }

  setLightingPreset(preset = "rembrandt") {
    this.activeLightingPreset = preset;
    const L = this.lights;
    if (!L) return;
    const configs = {
      rembrandt: {
        bg: 0x0a0d14, env: 0.20, exp: 1.03, backdrop: 0.068,
        backdropGlow: [0.055, 0.078, 0.130],
        hemi: [0xd4e2ff, 0x2e1f1a, 0.11],
        key:  [0xfff0df, 2.85, [-1.62, 1.22, 0.82]],
        fill: [0x9ebef2, 0.24, [1.80, 0.12, 0.68]],
        bounce: [0xffd0b0, 0.12],
        rimR: [0xdcecff, 0.58],
        rimL: [0xffcfa2, 0.34],
      },
      golden: {
        bg: 0x110d0b, env: 0.20, exp: 1.00, backdrop: 0.08,
        backdropGlow: [0.130, 0.075, 0.045],
        hemi: [0x9eb8eb, 0x3a2014, 0.12],
        key:  [0xffc88a, 2.70, [-1.70, 0.62, 0.82]],
        fill: [0x7098e6, 0.30, [1.75, 0.30, 0.70]],
        bounce: [0xffbe88, 0.15],
        rimR: [0xffb260, 0.58],
        rimL: [0x7aa4f8, 0.22],
      },
      noir: {
        bg: 0x07090e, env: 0.11, exp: 1.04, backdrop: 0.035,
        backdropGlow: [0.045, 0.058, 0.088],
        hemi: [0x88a2cc, 0x121014, 0.08],
        key:  [0xfff6ee, 2.90, [-1.85, 0.88, 0.52]],
        fill: [0x6a90d8, 0.15, [1.75, 0.10, 0.65]],
        bounce: [0xc8b4a8, 0.08],
        rimR: [0xd8ecff, 0.62],
        rimL: [0xffdcba, 0.20],
      },
      daylight: {
        bg: 0x121721, env: 0.36, exp: 1.00, backdrop: 0.28,
        backdropGlow: [0.088, 0.108, 0.148],
        hemi: [0xf2f6ff, 0x4a3c36, 0.20],
        key:  [0xfffaf4, 2.00, [-1.25, 1.02, 1.20]],
        fill: [0xd2e4ff, 0.46, [1.55, 0.25, 1.00]],
        bounce: [0xffe0cc, 0.16],
        rimR: [0xf0f6ff, 0.30],
        rimL: [0xffe6d2, 0.22],
      },
    };
    const c = configs[preset] || configs.rembrandt;
    // With the captured studio HDRI active, ambient light comes from the image (occluded + reflected correctly)
    // instead of the flat hemisphere light, and the blurred cyclorama replaces the painted backdrop glow.
    const studio = Boolean(this.studioEnv);
    this._backdropColor.setHex(c.bg);
    this.scene.environmentIntensity = studio ? c.env * 1.15 : c.env;
    this.scene.backgroundIntensity = studio ? c.backdrop : 1.0;
    this.renderer.toneMappingExposure = c.exp;
    if (this.gradePass && this.gradePass.uniforms.uBackdropGlow) {
      if (studio) this.gradePass.uniforms.uBackdropGlow.value.set(0, 0, 0);
      else this.gradePass.uniforms.uBackdropGlow.value.set(...c.backdropGlow);
    }
    L.hemi.color.setHex(c.hemi[0]); L.hemi.groundColor.setHex(c.hemi[1]); L.hemi.intensity = c.hemi[2] * (studio ? 0.35 : 1.0);
    L.key.color.setHex(c.key[0]); L.key.intensity = c.key[1]; L.key.position.set(...c.key[2]);
    L.fill.color.setHex(c.fill[0]); L.fill.intensity = c.fill[1]; L.fill.position.set(...c.fill[2]);
    L.bounce.color.setHex(c.bounce[0]); L.bounce.intensity = c.bounce[1];
    L.rimR.color.setHex(c.rimR[0]); L.rimR.intensity = c.rimR[1];
    L.rimL.color.setHex(c.rimL[0]); L.rimL.intensity = c.rimL[1];
  }

  _setupPostProcessing() {
    if (this.composer) {
      try {
        this.composer.renderTarget1?.dispose();
        this.composer.renderTarget2?.dispose();
        this.bloomPass?.dispose();
        this.scenePass?.dispose();
      } catch (_) {}
    }
    this.composer = null;
    this.gradePass = null;
    this.bloomPass = null;
    this.scenePass = null;
    this.aoPass = null;
    try {
      const w = Math.max(this.canvas.clientWidth || window.innerWidth, 1);
      const h = Math.max(this.canvas.clientHeight || window.innerHeight, 1);
      const q = this.renderQuality || "ultra";
      const maxDpr = q === "ultra" ? 2 : (q === "balanced" ? 1.5 : 1.15);
      const basePr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const pr = basePr * this.resGovernor.scale;
      // 2x MSAA at 2x Retina = 8x effective samples/CSS-px at half the MSAA resolve cost; 4x MSAA on 1x screens!
      const msaaSamples = q === "performance" ? 0 : (basePr >= 1.75 ? 2 : 4);
      const rtW = Math.max(1, Math.floor(w * pr));
      const rtH = Math.max(1, Math.floor(h * pr));
      // Post chain runs on plain (non-MSAA) buffers; only the scene pass below is multisampled
      const rt = new THREE.WebGLRenderTarget(rtW, rtH, { type: THREE.HalfFloatType, depthBuffer: false });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);

      // MSAA scene render + tight contact ambient occlusion from its depth buffer
      // (grounds nostrils, eyelids, hair roots & collar without grey halos on sunlit cheeks)
      this.scenePass = new StudioScenePass(this.scene, this.camera, {
        samples: msaaSamples,
        ao: q === "performance" ? null : { resolutionScale: q === "ultra" ? 0.5 : 0.4, intensity: 0.42, radius: 0.022, samples: q === "ultra" ? 12 : 8 },
      });
      this.aoPass = this.scenePass.aoPass;
      this.composer.addPass(this.scenePass);

      // Whisper-subtle optical bloom at half CSS resolution (4x-16x lower GPU fill-rate + silkier catchlight/neon halo!)
      const bw = Math.max(1, Math.floor(w * 0.5));
      const bh = Math.max(1, Math.floor(h * 0.5));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(bw, bh), 0.055, 0.45, 0.94);
      this.bloomPass.enabled = q !== "performance";
      this.composer.addPass(this.bloomPass);
      this.bloomPass.setSize(bw, bh);

      // Studio DSLR Post-Grade: adaptive edge-clamped micro-sharpen + cyclorama backdrop glow + vignette + banding-free triangular dither!
      const sharpAmt = q === "ultra" ? 0.22 : (q === "balanced" ? 0.15 : 0.0);
      const PhotoGradeShader = {
        uniforms: {
          tDiffuse:      { value: null },
          uTime:         { value: 0.0 },
          uTexelSize:    { value: new THREE.Vector2(1.0 / Math.max(1, w * pr), 1.0 / Math.max(1, h * pr)) },
          uSharpness:    { value: sharpAmt },
          uBackdropGlow: { value: new THREE.Vector3(0.060, 0.082, 0.135) },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform float uTime;
          uniform vec2 uTexelSize;
          uniform float uSharpness;
          uniform vec3 uBackdropGlow;
          varying vec2 vUv;
          float hash12(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
          }
          void main() {
            vec4 col = texture2D(tDiffuse, vUv);
            // 1. Edge-clamped RCAS-lite micro-sharpen (tightens eyelashes, iris fibers, pores & hair strands with ZERO halos!)
            if (uSharpness > 0.005) {
              vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexelSize.y)).rgb;
              vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, uTexelSize.y)).rgb;
              vec3 e = texture2D(tDiffuse, vUv + vec2(uTexelSize.x, 0.0)).rgb;
              vec3 w = texture2D(tDiffuse, vUv - vec2(uTexelSize.x, 0.0)).rgb;
              vec3 avg = (n + s + e + w) * 0.25;
              vec3 mn = min(col.rgb, min(min(n, s), min(e, w)));
              vec3 mx = max(col.rgb, max(max(n, s), max(e, w)));
              // Automatically dampen sharpening on ultra-high-contrast silhouette edges to prevent haloing
              vec3 contrast = mx - mn;
              float edgeDamp = 1.0 - smoothstep(0.18, 0.55, max(contrast.r, max(contrast.g, contrast.b)));
              vec3 sharp = col.rgb + (col.rgb - avg) * (uSharpness * (0.45 + 0.55 * edgeDamp));
              col.rgb = clamp(sharp, mn, mx);
            }
            // 2. Subtle Portrait Studio Cyclorama Key-Glow on dark backdrop (clean separation behind dark hair!)
            vec2 d = (vUv - vec2(0.5, 0.52)) * vec2(1.15, 1.0);
            float r2 = dot(d, d);
            float lum = dot(col.rgb, vec3(0.299, 0.587, 0.114));
            float bgMask = smoothstep(0.115, 0.025, lum);
            float cycFalloff = exp(-r2 * 2.8);
            col.rgb += uBackdropGlow * (cycFalloff * bgMask * 0.48);

            // 3. Optical 85mm prime lens corner vignette
            float vig = clamp(1.0 - r2 * 0.62, 0.62, 1.0);
            col.rgb *= vig;

            // 4. Photographic darkroom S-curve contrast + subtle warm-highlight / cool-shadow tonal finish
            col.rgb = max(col.rgb, vec3(0.0));
            col.rgb = mix(col.rgb, col.rgb * col.rgb * (3.0 - 2.0 * clamp(col.rgb, 0.0, 1.0)), 0.13);
            float pLum = dot(col.rgb, vec3(0.299, 0.587, 0.114));
            vec3 gradeTint = mix(vec3(0.985, 0.992, 1.015), vec3(1.014, 1.003, 0.988), smoothstep(0.14, 0.68, pLum));
            col.rgb *= gradeTint;

            // 5. Triangular-PDF dithered fine ISO 100 grain (zero 8-bit backdrop banding!)
            float tOff = fract(uTime) * 113.0;
            float dither = (hash12(gl_FragCoord.xy + tOff) + hash12(gl_FragCoord.xy + tOff + 47.3) - 1.0) * 0.0055;
            col.rgb += vec3(dither);
            gl_FragColor = col;
          }`,
      };
      // Apply AgX cinema tone mapping + sRGB conversion BEFORE subtle display-space sharpen, vignette & dither!
      this.composer.addPass(new OutputPass());
      this.gradePass = new ShaderPass(PhotoGradeShader);
      this.composer.addPass(this.gradePass);
    } catch (err) {
      console.warn("Post-processing fallback to direct render:", err);
      this.composer = null;
    }
  }

  /** Speech synthesis jobs are in flight on the shared GPU. */
  setSynthesisBusy(busy) {
    this._synthBusy = Boolean(busy);
  }

  /** The listener is waiting for audio that is still being synthesized (nothing audible yet). */
  setSynthesisWaiting(waiting) {
    this._synthWaiting = Boolean(waiting);
    this._synthWaitingSince = performance.now();
  }

  setRenderQuality(mode = "ultra") {
    const valid = mode === "ultra" || mode === "balanced" || mode === "performance" ? mode : "ultra";
    this.renderQuality = valid;
    const maxDpr = valid === "ultra" ? 2 : (valid === "balanced" ? 1.5 : 1.15);
    const pr = Math.min(window.devicePixelRatio || 1, maxDpr) * this.resGovernor.scale;
    this.renderer.setPixelRatio(pr);

    // Update shadow map resolution & penumbra softness live
    if (this.lights?.key) {
      const shadowRes = valid === "ultra" ? 2048 : 1024;
      const k = this.lights.key;
      if (k.shadow.mapSize.x !== shadowRes) {
        k.shadow.mapSize.set(shadowRes, shadowRes);
        if (k.shadow.map) {
          k.shadow.map.dispose();
          k.shadow.map = null;
        }
      }
      k.shadow.radius = softboxShadowRadius(k);
    }

    // Update texture anisotropy on shared data textures
    const aniso = Math.min(valid === "ultra" ? 8 : (valid === "balanced" ? 4 : 2), this.renderer.capabilities.getMaxAnisotropy());
    if (this._sharedDataTexSet) {
      for (const tex of this._sharedDataTexSet) {
        tex.anisotropy = aniso;
        tex.needsUpdate = true;
      }
    }

    // Rebuild composer with matching MSAA/Bloom/Sharpness settings and re-sync lighting glow
    this._setupPostProcessing();
    this._onResize();
    this.setLightingPreset(this.activeLightingPreset);
  }

  _setupTransitionFX() {
    // 3D Volumetric Holographic Scan Ring + Halo + Dynamic Moving Light + Shimmer Particles
    this.scanGroup = new THREE.Group();
    this.scanGroup.visible = false;
    this.scene.add(this.scanGroup);

    this.scanRingMat = new THREE.MeshBasicMaterial({
      color: 0x46dcff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ringGeo = new THREE.TorusGeometry(0.185, 0.0022, 10, 72);
    const ringMesh = new THREE.Mesh(ringGeo, this.scanRingMat);
    ringMesh.rotation.x = Math.PI / 2;
    this.scanGroup.add(ringMesh);

    this.scanHaloMat = new THREE.MeshBasicMaterial({
      color: 0x46dcff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const haloGeo = new THREE.RingGeometry(0.135, 0.215, 64);
    const haloMesh = new THREE.Mesh(haloGeo, this.scanHaloMat);
    haloMesh.rotation.x = Math.PI / 2;
    this.scanGroup.add(haloMesh);

    const innerRingGeo = new THREE.TorusGeometry(0.162, 0.0011, 8, 64);
    const innerRing = new THREE.Mesh(innerRingGeo, this.scanHaloMat);
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.012;
    this.scanGroup.add(innerRing);

    // Moving PointLight riding along with the scan ring to cast real colored sheen on face/eyes/hair!
    this.scanLight = new THREE.PointLight(0x46dcff, 0, 1.35, 2.0);
    this.scanLight.position.set(0, 0.24, 0.30);
    this.scene.add(this.scanLight);

    // Lightweight floating energy motes around the holographic scan plane
    const sparkCanvas = document.createElement("canvas");
    sparkCanvas.width = 64;
    sparkCanvas.height = 64;
    const ctx = sparkCanvas.getContext("2d");
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0.0, "rgba(255,255,255,1.0)");
    grad.addColorStop(0.32, "rgba(215,245,255,0.75)");
    grad.addColorStop(1.0, "rgba(120,210,255,0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const sparkTex = new THREE.CanvasTexture(sparkCanvas);

    const count = 46;
    const positions = new Float32Array(count * 3);
    this.scanParticleSeeds = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const rad = 0.125 + Math.random() * 0.095;
      const yOff = (Math.random() - 0.5) * 0.14;
      const speed = 0.12 + Math.random() * 0.16;
      this.scanParticleSeeds.push({ ang, rad, yOff, speed, phase: Math.random() * Math.PI * 2 });
      positions[i * 3] = Math.cos(ang) * rad;
      positions[i * 3 + 1] = yOff;
      positions[i * 3 + 2] = Math.sin(ang) * rad + 0.01;
    }
    this.scanParticleGeo = new THREE.BufferGeometry();
    this.scanParticleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.scanParticleMat = new THREE.PointsMaterial({
      color: 0x72ecff,
      map: sparkTex,
      size: 0.020,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.scanParticles = new THREE.Points(this.scanParticleGeo, this.scanParticleMat);
    this.scanParticles.visible = false;
    this.scene.add(this.scanParticles);
  }

  _bindEvents() {
    window.addEventListener("resize", () => this._onResize());
    document.addEventListener("visibilitychange", () => {
      this._tabHidden = document.hidden;
      if (!document.hidden && this.clock) {
        // Reset delta clock on return so physics/transitions never jump!
        this.clock.getDelta();
      }
    });
    window.addEventListener("pointermove", (e) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -((e.clientY / window.innerHeight) * 2 - 1);
      const moveDist = Math.hypot(nx - this._lastPointer.x, ny - this._lastPointer.y);
      this.pointer.x = nx;
      this.pointer.y = ny;
      // Gentle brisk cursor movement wakes a napping avatar naturally!
      if (moveDist > 0.045) {
        this._lastPointer.x = nx;
        this._lastPointer.y = ny;
        this.notifyActivity();
      }
    });
  }

  notifyActivity() {
    const t = this.clock ? this.clock.elapsedTime : 0;
    this.sleep.lastActivityAt = t;
    if (this.sleep.phase === "drowsy" || this.sleep.phase === "sleeping") {
      this.wakeUp();
    }
  }

  triggerYawn() {
    this.triggerGesture("yawn", { withSound: false });
  }

  /**
   * Trigger a rich multi-phase human gesture (facial muscles, eyes, neck/larynx, chest & optional synthesized foley!):
   * Supported: "cough", "whistle", "sneeze", "throatClear", "sigh", "gasp", "nodYes", "shakeNo", "eyeRoll", "yawn"
   */
  triggerGesture(name, { withSound = true, duringSpeech = false } = {}) {
    const durations = {
      cough: 1.95,
      whistle: 2.75,
      sneeze: 2.55,
      throatClear: 1.45,
      sigh: 2.45,
      gasp: 1.55,
      nodYes: 1.65,
      shakeNo: 1.75,
      eyeRoll: 1.95,
      yawn: 4.40,
      scare: 2.65,
      rage: 2.85,
      doom: 2.85,
      manic: 2.75,
      meltdown: 2.80,
      tongueOut: 2.55,
    };
    if (!(name in durations)) return;
    this.notifyActivity();
    if (!duringSpeech && this.mood !== "neutral") this.mood = "neutral";
    this.idleLife.active = name;
    this.idleLife.fromSpeech = Boolean(duringSpeech);
    this.idleLife.elapsed = 0;
    this.idleLife.duration = durations[name];
    this.idleLife.dir = Math.random() < 0.5 ? 1 : -1;
    if (withSound && !duringSpeech) {
      this._playGestureSound(name);
    }
  }

  _getGestureAudioCtx() {
    if (typeof window === "undefined") return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!this.gestureAudioCtx) {
      this.gestureAudioCtx = new AC();
    }
    if (this.gestureAudioCtx.state === "suspended") {
      this.gestureAudioCtx.resume().catch(() => {});
    }
    return this.gestureAudioCtx;
  }

  _playGestureSound(name) {
    // Synthesize tonal/cinematic WebAudio stingers for whistle + extreme dramatic reactions.
    // Non-tonal vocal/respiratory gestures (cough, sneeze, sigh, gasp, ahem) stay cleanly visual.
    if (!["whistle", "scare", "rage", "doom", "manic", "meltdown"].includes(name)) return;
    try {
      const ctx = this._getGestureAudioCtx();
      if (!ctx) return;

      if (name === "rage") {
        // Volcanic fury sting: pressurized low growl -> scorching sub-bass slam + harsh brassy fifth/tritone roar
        const now = ctx.currentTime + 0.01;
        const hit = now + 0.56;
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, now);
        master.gain.linearRampToValueAtTime(0.26, hit + 0.03);
        master.gain.setValueAtTime(0.22, hit + 0.95);
        master.gain.exponentialRampToValueAtTime(0.0001, hit + 1.85);
        master.connect(ctx.destination);

        const rumble = ctx.createOscillator();
        rumble.type = "sawtooth";
        rumble.frequency.setValueAtTime(48, now);
        rumble.frequency.exponentialRampToValueAtTime(98, hit);
        const rlp = ctx.createBiquadFilter();
        rlp.type = "lowpass";
        rlp.frequency.setValueAtTime(190, now);
        rlp.frequency.exponentialRampToValueAtTime(900, hit);
        const rg = ctx.createGain();
        rg.gain.setValueAtTime(0.0001, now);
        rg.gain.linearRampToValueAtTime(0.28, hit);
        rg.gain.exponentialRampToValueAtTime(0.0001, hit + 0.14);
        rumble.connect(rlp).connect(rg).connect(master);
        rumble.start(now);
        rumble.stop(hit + 0.16);

        const slam = ctx.createOscillator();
        slam.type = "sine";
        slam.frequency.setValueAtTime(140, hit);
        slam.frequency.exponentialRampToValueAtTime(32, hit + 0.58);
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.0001, hit);
        sg.gain.linearRampToValueAtTime(0.80, hit + 0.015);
        sg.gain.exponentialRampToValueAtTime(0.0001, hit + 0.95);
        slam.connect(sg).connect(master);
        slam.start(hit);
        slam.stop(hit + 0.98);

        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.Q.value = 3.5;
        lp.frequency.setValueAtTime(260, hit);
        lp.frequency.exponentialRampToValueAtTime(2100, hit + 0.08);
        lp.frequency.exponentialRampToValueAtTime(360, hit + 1.50);
        lp.connect(master);
        for (const [f0, f1, amp] of [[82.4, 77.8, 0.36], [123.5, 116.5, 0.28], [174.6, 164.8, 0.22]]) {
          const o = ctx.createOscillator();
          o.type = "sawtooth";
          o.frequency.setValueAtTime(f0, hit);
          o.frequency.exponentialRampToValueAtTime(f1, hit + 1.45);
          const og = ctx.createGain();
          og.gain.setValueAtTime(0.0001, hit);
          og.gain.linearRampToValueAtTime(amp, hit + 0.04);
          og.gain.exponentialRampToValueAtTime(0.0001, hit + 1.55);
          o.connect(og).connect(lp);
          o.start(hit);
          o.stop(hit + 1.60);
        }
        return;
      }

      if (name === "doom") {
        // Existential dread thunderclap + icy glassy descending minor chord
        const now = ctx.currentTime + 0.01;
        const hit = now + 0.14;
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, now);
        master.gain.linearRampToValueAtTime(0.24, hit + 0.02);
        master.gain.exponentialRampToValueAtTime(0.0001, hit + 2.25);
        master.connect(ctx.destination);

        // Thunder boom
        const boom = ctx.createOscillator();
        boom.type = "sine";
        boom.frequency.setValueAtTime(96, hit);
        boom.frequency.exponentialRampToValueAtTime(28, hit + 0.85);
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.0001, hit);
        bg.gain.linearRampToValueAtTime(0.72, hit + 0.02);
        bg.gain.exponentialRampToValueAtTime(0.0001, hit + 1.15);
        boom.connect(bg).connect(master);
        boom.start(hit);
        boom.stop(hit + 1.18);

        // Eerie icy descending diminished/minor cluster
        for (const [f0, f1, amp] of [[293.66, 261.63, 0.16], [349.23, 311.13, 0.16], [415.30, 392.00, 0.14], [880.0, 830.6, 0.08]]) {
          const o = ctx.createOscillator();
          o.type = "triangle";
          o.frequency.setValueAtTime(f0, hit);
          o.frequency.exponentialRampToValueAtTime(f1, hit + 1.90);
          const og = ctx.createGain();
          og.gain.setValueAtTime(0.0001, hit);
          og.gain.linearRampToValueAtTime(amp, hit + 0.06);
          og.gain.exponentialRampToValueAtTime(0.0001, hit + 2.10);
          o.connect(og).connect(master);
          o.start(hit);
          o.stop(hit + 2.15);
        }
        return;
      }

      if (name === "manic") {
        // Sharp unhinged punchline stinger: quirky plucked rising notes -> wicked tritone snap!
        const now = ctx.currentTime + 0.01;
        const master = ctx.createGain();
        master.gain.value = 0.20;
        master.connect(ctx.destination);
        const notes = [
          [0.06, 392.0, 0.12],
          [0.22, 466.16, 0.12],
          [0.40, 554.37, 0.35],
          [0.42, 783.99, 0.42],
        ];
        for (const [dtN, freq, dur] of notes) {
          const o = ctx.createOscillator();
          o.type = "triangle";
          o.frequency.setValueAtTime(freq, now + dtN);
          o.frequency.exponentialRampToValueAtTime(freq * 0.96, now + dtN + dur);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now + dtN);
          g.gain.linearRampToValueAtTime(0.32, now + dtN + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, now + dtN + dur);
          o.connect(g).connect(master);
          o.start(now + dtN);
          o.stop(now + dtN + dur + 0.04);
        }
        return;
      }

      if (name === "meltdown") {
        // Rising tea-kettle pressure whistle -> sudden dramatic pop + bass release!
        const now = ctx.currentTime + 0.01;
        const pop = now + 0.98;
        const master = ctx.createGain();
        master.gain.value = 0.22;
        master.connect(ctx.destination);

        const whistle = ctx.createOscillator();
        whistle.type = "sine";
        whistle.frequency.setValueAtTime(520, now);
        whistle.frequency.exponentialRampToValueAtTime(1920, pop);
        const wg = ctx.createGain();
        wg.gain.setValueAtTime(0.0001, now);
        wg.gain.linearRampToValueAtTime(0.18, pop - 0.05);
        wg.gain.exponentialRampToValueAtTime(0.0001, pop + 0.06);
        whistle.connect(wg).connect(master);
        whistle.start(now);
        whistle.stop(pop + 0.08);

        const burst = ctx.createOscillator();
        burst.type = "sawtooth";
        burst.frequency.setValueAtTime(160, pop);
        burst.frequency.exponentialRampToValueAtTime(38, pop + 0.65);
        const blp = ctx.createBiquadFilter();
        blp.type = "lowpass";
        blp.frequency.setValueAtTime(1800, pop);
        blp.frequency.exponentialRampToValueAtTime(220, pop + 0.70);
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.0001, pop);
        bg.gain.linearRampToValueAtTime(0.55, pop + 0.02);
        bg.gain.exponentialRampToValueAtTime(0.0001, pop + 0.85);
        burst.connect(blp).connect(bg).connect(master);
        burst.start(pop);
        burst.stop(pop + 0.88);
        return;
      }

      if (name === "scare") {
        // Dramatic cinematic horror jump-scare sting: tense low riser -> sudden sub-bass boom + dissonant tritone/minor-2nd bowed brass-string shriek!
        const now = ctx.currentTime + 0.01;
        const hit = now + 0.38; // synced tightly with the explosive Phase 2 snap-lunge!

        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, now);
        master.gain.linearRampToValueAtTime(0.28, hit + 0.02);
        master.gain.setValueAtTime(0.24, hit + 0.75);
        master.gain.exponentialRampToValueAtTime(0.0001, hit + 1.85);
        master.connect(ctx.destination);

        // 1. Eerie coiled dark rumble riser (0.00 -> 0.38s)
        const riser = ctx.createOscillator();
        riser.type = "triangle";
        riser.frequency.setValueAtTime(52, now);
        riser.frequency.exponentialRampToValueAtTime(92, hit);
        const riserG = ctx.createGain();
        riserG.gain.setValueAtTime(0.0001, now);
        riserG.gain.linearRampToValueAtTime(0.18, hit - 0.02);
        riserG.gain.exponentialRampToValueAtTime(0.0001, hit + 0.08);
        riser.connect(riserG).connect(master);
        riser.start(now);
        riser.stop(hit + 0.10);

        // 2. Massive Cinema Sub-Bass Boom Impact at the snap-lunge
        const boom = ctx.createOscillator();
        boom.type = "sine";
        boom.frequency.setValueAtTime(118, hit);
        boom.frequency.exponentialRampToValueAtTime(34, hit + 0.55);
        const boomG = ctx.createGain();
        boomG.gain.setValueAtTime(0.0001, hit);
        boomG.gain.linearRampToValueAtTime(0.75, hit + 0.016);
        boomG.gain.exponentialRampToValueAtTime(0.0001, hit + 0.95);
        boom.connect(boomG).connect(master);
        boom.start(hit);
        boom.stop(hit + 0.98);

        // 3. Frightening Dissonant Horror Cluster (minor-2nd + tritone dark brass/string swell)
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.Q.value = 4.2;
        lp.frequency.setValueAtTime(320, hit);
        lp.frequency.exponentialRampToValueAtTime(2400, hit + 0.09);
        lp.frequency.exponentialRampToValueAtTime(480, hit + 1.45);
        const clusterG = ctx.createGain();
        clusterG.gain.setValueAtTime(0.0001, hit);
        clusterG.gain.linearRampToValueAtTime(0.32, hit + 0.035);
        clusterG.gain.setValueAtTime(0.24, hit + 0.65);
        clusterG.gain.exponentialRampToValueAtTime(0.0001, hit + 1.65);
        lp.connect(clusterG).connect(master);

        // Dissonant horror chord: A2 (110) + Bb2 (116.54) + Eb3 (155.56) + piercing high E5/F5 shriek (659/698)
        for (const [f0, f1, type, amp] of [
          [110.0,  104.0, "sawtooth", 0.34],
          [116.54, 113.0, "sawtooth", 0.34],
          [155.56, 148.0, "sawtooth", 0.28],
          [659.25, 622.2, "triangle", 0.14],
          [698.46, 668.0, "triangle", 0.14],
        ]) {
          const o = ctx.createOscillator();
          o.type = type;
          o.frequency.setValueAtTime(f0, hit);
          o.frequency.exponentialRampToValueAtTime(f1, hit + 1.40);
          const og = ctx.createGain();
          og.gain.value = amp;
          o.connect(og).connect(lp);
          o.start(hit);
          o.stop(hit + 1.68);
        }
        return;
      }

      const now = ctx.currentTime + 0.04;
      const isMasc = (this.appearanceWeights.morph_masculine || 0) > 0.5;
      const mul = isMasc ? 0.84 : 1.0;

      // Soft, organic 2-phrase airy human whistle with natural pitch slide-in & gentle vibrato
      const osc = ctx.createOscillator();
      osc.type = "sine";
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2600;

      const vib = ctx.createOscillator();
      vib.frequency.value = 5.2;
      const vibG = ctx.createGain();
      vibG.gain.value = 9.5;
      vib.connect(vibG).connect(osc.frequency);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);

      // Phrase 1: gentle rising casual glide (G5 -> C6)
      osc.frequency.setValueAtTime(760 * mul, now + 0.30);
      osc.frequency.exponentialRampToValueAtTime(1046 * mul, now + 0.72);
      osc.frequency.exponentialRampToValueAtTime(988 * mul, now + 0.92);
      g.gain.setValueAtTime(0.0001, now + 0.28);
      g.gain.linearRampToValueAtTime(0.048, now + 0.44);
      g.gain.setValueAtTime(0.042, now + 0.82);
      g.gain.linearRampToValueAtTime(0.0001, now + 0.98);

      // Phrase 2: warm playful answer glide (D6 -> B5 -> G5)
      osc.frequency.setValueAtTime(1120 * mul, now + 1.12);
      osc.frequency.exponentialRampToValueAtTime(1245 * mul, now + 1.38);
      osc.frequency.exponentialRampToValueAtTime(880 * mul, now + 2.08);
      g.gain.setValueAtTime(0.0001, now + 1.10);
      g.gain.linearRampToValueAtTime(0.052, now + 1.28);
      g.gain.setValueAtTime(0.040, now + 1.92);
      g.gain.linearRampToValueAtTime(0.0001, now + 2.22);

      osc.connect(lp).connect(g).connect(ctx.destination);
      osc.start(now + 0.26);
      vib.start(now + 0.26);
      osc.stop(now + 2.28);
      vib.stop(now + 2.28);
    } catch (_) {
      // Ignore if blocked by browser autoplay policy
    }
  }

  playTransformSound({ variant = "randomize", duration = 0.76 } = {}) {
    try {
      const ctx = this._getGestureAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime + 0.01;

      // Smoothly duck any overlapping previous transformation sound on rapid clicks
      if (this._activeTransformGain) {
        try {
          this._activeTransformGain.gain.cancelScheduledValues(now);
          this._activeTransformGain.gain.setTargetAtTime(0.0001, now, 0.018);
        } catch (_) {}
      }

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(variant === "restore" ? 0.16 : 0.24, now + 0.045);
      master.gain.setValueAtTime(variant === "restore" ? 0.14 : 0.22, now + duration * 0.62);
      master.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.34);
      master.connect(ctx.destination);
      this._activeTransformGain = master;

      if (variant === "restore") {
        // Gentle reverse-glide crystalline chime for Undo Look
        const notes = [880, 659.25, 523.25];
        notes.forEach((freq, i) => {
          const t0 = now + i * 0.075;
          const osc = ctx.createOscillator();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq * 1.03, t0);
          osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.14);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.22, t0 + 0.025);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);
          osc.connect(g).connect(master);
          osc.start(t0);
          osc.stop(t0 + 0.38);
        });
        return;
      }

      // 1. Tactile Sub-Bass Morph Swell (gives physical weight to 3D bone/face morphing)
      const sub = ctx.createOscillator();
      sub.type = "triangle";
      sub.frequency.setValueAtTime(96, now);
      sub.frequency.exponentialRampToValueAtTime(162, now + 0.24);
      sub.frequency.exponentialRampToValueAtTime(84, now + duration);
      const subLp = ctx.createBiquadFilter();
      subLp.type = "lowpass";
      subLp.frequency.setValueAtTime(220, now);
      subLp.frequency.exponentialRampToValueAtTime(420, now + 0.26);
      subLp.frequency.exponentialRampToValueAtTime(160, now + duration);
      const subG = ctx.createGain();
      subG.gain.setValueAtTime(0.0001, now);
      subG.gain.linearRampToValueAtTime(0.32, now + 0.09);
      subG.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.06);
      sub.connect(subLp).connect(subG).connect(master);
      sub.start(now);
      sub.stop(now + duration + 0.08);

      // 2. Dual-Detuned Holographic Scanline Beam Sweep (tracks crown -> collarbone glow!)
      const beamBp = ctx.createBiquadFilter();
      beamBp.type = "bandpass";
      beamBp.Q.value = 3.0;
      beamBp.frequency.setValueAtTime(380, now);
      beamBp.frequency.exponentialRampToValueAtTime(2350, now + duration * 0.42);
      beamBp.frequency.exponentialRampToValueAtTime(760, now + duration);
      const beamG = ctx.createGain();
      beamG.gain.setValueAtTime(0.0001, now);
      beamG.gain.linearRampToValueAtTime(0.24, now + 0.12);
      beamG.gain.setValueAtTime(0.20, now + duration * 0.55);
      beamG.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.08);
      beamBp.connect(beamG).connect(master);

      for (const det of [-7, 7]) {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.detune.value = det;
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + duration * 0.36);
        osc.frequency.exponentialRampToValueAtTime(340, now + duration);
        osc.connect(beamBp);
        osc.start(now);
        osc.stop(now + duration + 0.10);
      }

      // 3. Silky Filtered Air Whoosh (subtle holographic shimmer sweep)
      const noiseLen = Math.floor(ctx.sampleRate * (duration + 0.05));
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < noiseLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.04) * 0.55;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      const airBp = ctx.createBiquadFilter();
      airBp.type = "bandpass";
      airBp.Q.value = 1.8;
      airBp.frequency.setValueAtTime(620, now);
      airBp.frequency.exponentialRampToValueAtTime(2600, now + duration * 0.38);
      airBp.frequency.exponentialRampToValueAtTime(720, now + duration);
      const airG = ctx.createGain();
      airG.gain.setValueAtTime(0.0001, now);
      airG.gain.linearRampToValueAtTime(0.16, now + 0.10);
      airG.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      noiseSrc.connect(airBp).connect(airG).connect(master);
      noiseSrc.start(now);
      noiseSrc.stop(now + duration + 0.02);

      // 4. Crystalline Materialization Arpeggio (blooms right as hair/features lock in at ~0.16s!)
      const chords = [
        [587.33, 739.99, 880.00, 1318.51], // D maj9
        [523.25, 659.25, 783.99, 1174.66], // C maj9
        [659.25, 830.61, 987.77, 1479.98], // E maj9
        [493.88, 622.25, 739.99, 1108.73], // B maj9
      ];
      const chord = chords[this._transformChordIdx % chords.length];
      this._transformChordIdx += 1;

      chord.forEach((freq, i) => {
        const t0 = now + 0.15 + i * 0.068;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq * 0.965, t0);
        osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.09);

        const over = ctx.createOscillator();
        over.type = "triangle";
        over.frequency.setValueAtTime(freq * 2.0, t0);

        const g1 = ctx.createGain();
        g1.gain.setValueAtTime(0.0001, t0);
        g1.gain.linearRampToValueAtTime(0.18 - i * 0.015, t0 + 0.024);
        g1.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.44);

        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.0001, t0);
        g2.gain.linearRampToValueAtTime(0.045, t0 + 0.018);
        g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);

        osc.connect(g1).connect(master);
        over.connect(g2).connect(master);
        osc.start(t0);
        over.start(t0);
        osc.stop(t0 + 0.46);
        over.stop(t0 + 0.26);
      });
    } catch (_) {
      // Ignore if blocked by browser autoplay policy
    }
  }

  triggerSleep() {
    if (this.mood !== "neutral") this.mood = "neutral";
    this.idleLife.active = null;
    this.sleep.phase = "drowsy";
    this.sleep.timer = 0;
    this.sleep.dir = Math.random() < 0.5 ? 1 : -1;
    // Brief grace period so clicking the Nap button doesn't immediately wake her up!
    this.sleep.lastActivityAt = (this.clock ? this.clock.elapsedTime : 0) - this.sleep.idleTimeout;
    this._sleepGraceUntil = (this.clock ? this.clock.elapsedTime : 0) + 1.2;
  }

  wakeUp() {
    const t = this.clock ? this.clock.elapsedTime : 0;
    if (this._sleepGraceUntil && t < this._sleepGraceUntil) return;
    if (this.sleep.phase === "drowsy" || this.sleep.phase === "sleeping") {
      this.sleep.phase = "waking";
      this.sleep.timer = 0;
      this.sleep.lastActivityAt = t;
      this.idleLife.active = null;
      this.idleLife.nextAt = t + 3.5;
    }
  }

  _onResize() {
    const w = Math.max(this.canvas.clientWidth || window.innerWidth, 1);
    const h = Math.max(this.canvas.clientHeight || window.innerHeight, 1);
    const maxDpr = this.renderQuality === "ultra" ? 2 : (this.renderQuality === "balanced" ? 1.5 : 1.15);
    const pr = Math.min(window.devicePixelRatio || 1, maxDpr) * this.resGovernor.scale;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
      if (this.bloomPass) {
        this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
      }
      if (this.gradePass && this.gradePass.uniforms.uTexelSize) {
        this.gradePass.uniforms.uTexelSize.value.set(1.0 / Math.max(1, w * pr), 1.0 / Math.max(1, h * pr));
      }
    }
  }

  async loadModel(url, onProgress) {
    if (this.avatarRoot) {
      this.scene.remove(this.avatarRoot);
      const disposedTextures = new Set();
      this.avatarRoot.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.customDepthMaterial) obj.customDepthMaterial.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            for (const tk of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap", "alphaMap"]) {
              const tex = m[tk];
              if (tex && !disposedTextures.has(tex) && (!this._sharedDataTexSet || !this._sharedDataTexSet.has(tex))) {
                disposedTextures.add(tex);
                tex.dispose();
              }
            }
            m.dispose();
          });
        }
      });
      this.avatarRoot = null;
    }

    this.morphMeshes = [];
    this.styleMeshes = {};
    this.hairMaterials = [];
    this.beardMaterials = [];
    this.scalpMaterials = [];
    this.browMaterials = [];
    this.lashMaterials = [];
    this.lashMascaraUniforms = [];
    this.currentLashLength = 0.35;
    this._lastEffectiveLashGlam = -1;
    this.skinMaterials = [];
    this.skinAgeUniforms = [];
    this.skinMakeupUniforms = [];
    this.skinDetailUniforms = [];
    this.earSSSUniforms = [];
    this.hairPhysicsUniforms = [];
    this.hairPhysics.headRestInv = null;
    this.hairPhysics.headToNeck.identity();
    this.hairPhysics.neckToHead.identity();
    this.hairPhysics.headToBody.identity();
    this.hairPhysics.bodyToHead.identity();
    this.hairPhysics.initialized = false;
    for (const guide of this.hairPhysics.guides) {
      for (let i = 0; i < 3; i++) {
        guide.pos[i].set(0, 0, 0);
        guide.vel[i].set(0, 0, 0);
      }
    }
    this.eyeUniforms = { L: null, R: null };
    this.bones = {};
    this.boneRest = {};

    const gltf = await new Promise((resolve, reject) => {
      this.loader.load(url, resolve, onProgress, reject);
    });

    this.avatarRoot = gltf.scene;
    this.scene.add(this.avatarRoot);

    const allStyleNames = new Set([
      ...Object.values(HAIR_STYLE_MESHES).filter(Boolean),
      ...Object.values(BEARD_STYLE_MESHES).filter(Boolean),
      ...Object.values(GARMENT_STYLE_MESHES),
    ]);
    this.garmentMaterials = new Map();   // main fabric material -> the colour it came with

    this.avatarRoot.traverse((obj) => {
      // Track switchable hairstyle and beard objects (both Group and Mesh nodes)
      for (const sName of allStyleNames) {
        if (obj.name === sName || obj.name.startsWith(sName + "_")) {
          if (!this.styleMeshes[sName]) this.styleMeshes[sName] = [];
          this.styleMeshes[sName].push(obj);
        }
      }

      if (obj.isMesh) {
        if (obj.morphTargetDictionary && obj.morphTargetInfluences) {
          this.morphMeshes.push(obj);
        }
        // The main fabric of every garment can be re-coloured (not the T-shirt under the jacket, zips, cords)
        if (obj.isMesh && obj.name.includes("Avatar_Garment")) {
          for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) {
            if (m && /Garment_(Knit|Cotton|Fleece|Leather)_Mat/.test(m.name) && !this.garmentMaterials.has(m)) {
              this.garmentMaterials.set(m, m.color.clone());
            }
            if (m) {
              if (/Garment_(Knit|Cotton|Fleece)_Mat/.test(m.name)) {
                m.envMapIntensity = 0.30;
                if ("sheen" in m) {
                  m.sheen = 0.38;
                  m.sheenRoughness = 0.72;
                  m.sheenColor = new THREE.Color(0xd8d6d4);
                }
              } else if (/Garment_Leather_Mat/.test(m.name)) {
                m.roughness = Math.min(m.roughness ?? 0.42, 0.36);
                m.envMapIntensity = 0.55;
              }
            }
          }
        }
        // Enable realistic studio shadow casting & receiving across head, ears, garment, brows & lashes!
        if (obj.name.includes("Avatar_Head") || obj.name.includes("Avatar_Ear") || obj.name.includes("Avatar_Garment")) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        } else if (obj.name.includes("Eyelashes")) {
          // Soft alpha-feathered lashes look cleanest without coarse 1024px shadow-map blockiness on closed lids!
          obj.castShadow = false;
        } else if (obj.name.includes("Avatar_TearLine")) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            m.transparent = true;
            m.opacity = 0.16;
            m.roughness = 0.08;
            m.metalness = 0.0;
            m.envMapIntensity = 0.52;
            if ("clearcoat" in m) { m.clearcoat = 0.65; m.clearcoatRoughness = 0.06; }
            if ("specularIntensity" in m) { m.specularIntensity = 0.85; }
            m.depthWrite = false;
          });
          obj.renderOrder = 3;
        } else if (obj.name.includes("Avatar_Caruncles")) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            m.roughness = 0.16;
            m.metalness = 0.0;
            m.envMapIntensity = 0.38;
            if ("clearcoat" in m) { m.clearcoat = 0.40; m.clearcoatRoughness = 0.10; }
          });
        } else if (obj.name.includes("Avatar_Tongue")) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            m.roughness = 0.18;
            m.metalness = 0.0;
            m.envMapIntensity = 0.34;
            if ("clearcoat" in m) { m.clearcoat = 0.45; m.clearcoatRoughness = 0.10; }
            addMouthDepthShade(m, "tongue");
          });
        } else if (obj.name.includes("Avatar_Teeth")) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            m.metalness = 0.0;
            if (m.name && m.name.includes("Teeth")) {
              m.roughness = 0.15;
              m.envMapIntensity = 0.34;
              if ("clearcoat" in m) { m.clearcoat = 0.48; m.clearcoatRoughness = 0.08; }
            } else {
              m.roughness = 0.26;
              m.envMapIntensity = 0.28;
              if ("clearcoat" in m) { m.clearcoat = 0.38; m.clearcoatRoughness = 0.12; }
            }
            addMouthDepthShade(m, "teeth");
          });
        }
        // Enable anisotropic texture filtering on all avatar textures for razor-sharp grazing hair strands & skin detail!
        const anisoCap = this.renderQuality === "ultra" ? 8 : (this.renderQuality === "balanced" ? 4 : 2);
        const maxAniso = Math.min(anisoCap, this.renderer.capabilities.getMaxAnisotropy());
        const allMats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of allMats) {
          if (!mat) continue;
          for (const tex of [mat.map, mat.normalMap, mat.roughnessMap]) {
            if (tex && tex.anisotropy < maxAniso) {
              tex.anisotropy = maxAniso;
              tex.needsUpdate = true;
            }
          }
        }
        // Rich non-silver hair, semi-transparent beard/stubble, eyebrows & lashes shading in WebGL
        if (obj.name.includes("Hair") || obj.name.includes("Beard") || obj.name.includes("Eyebrows") || obj.name.includes("Eyelashes")) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            m.side = THREE.DoubleSide;
            // Clamp all hair/beard/eyebrow texture edges so v=1.0 tips NEVER wrap around to v=0.0 roots!
            for (const tex of [m.map, m.normalMap, m.roughnessMap]) {
              if (tex) {
                tex.wrapS = THREE.ClampToEdgeWrapping;
                tex.wrapT = THREE.ClampToEdgeWrapping;
                tex.needsUpdate = true;
              }
            }
            if (obj.name.includes("Beard")) {
              // Smooth true semi-transparent blending so real skin shines through beard & stubble!
              m.transparent = true;
              m.depthWrite = false;
              m.alphaTest = 0.01;
              m.opacity = obj.name.includes("Stubble") ? 0.68 : 1.0;
              m.roughness = 0.80;
              m.metalness = 0.0;
              m.envMapIntensity = 0.12;
              if (m.normalScale) m.normalScale.set(0.28, 0.28);
              obj.renderOrder = 2;
              this.beardMaterials.push(m);
            } else if (obj.name.includes("Hair")) {
              if (m.name && m.name.includes("Scalp")) {
                m.transparent = false;
                m.depthWrite = true;
                m.roughness = 0.88;
                m.metalness = 0.0;
                addScalpStrands(m);
                this.scalpMaterials.push(m);
              } else {
                // Clone per hair style so each length gets tailored Multi-Zone Verlet physics, live 3D sculpting & silky shading!
                const fullName = `${obj.name} ${obj.parent ? obj.parent.name : ""}`;
                // (a ponytail swings almost like long hair, a bun hardly at all)
                const flexVal = fullName.includes("Ponytail") ? 0.85
                  : fullName.includes("Bun") ? 0.10
                  : fullName.includes("Long") ? 1.00
                  : fullName.includes("Medium") ? 0.72
                  : fullName.includes("Slick") ? 0.26
                  : 0.22;
                const hm = m.clone();
                hm.alphaTest = 0.41;
                hm.transparent = false;
                hm.depthWrite = true;
                // Plain alpha cut-out, no alpha-to-coverage: with coverage on, every faint strand fragment in
                // every card layer is fully lit instead of discarded (+25 ms per frame at 2560x1600)
                hm.alphaToCoverage = false;
                // Natural silky human hair roughness + restrained IBL (anisotropic Kajiya-Kay drives true sheen!)
                hm.roughness = 0.74;
                hm.metalness = 0.0;
                hm.envMapIntensity = 0.13;
                if (hm.normalScale) hm.normalScale.set(0.58, 0.58);

                const hairU = {
                  uHairTime:   { value: 0.0 },
                  uHairFlex:   { value: flexVal },
                  uHairVolume: { value: this.hairShape.volume },
                  uHairLength: { value: this.hairShape.length },
                  uHairWave:   { value: this.hairShape.wave },
                  uHeadPitch:  { value: 0.0 },
                  uHeadToNeck: { value: this.hairPhysics.headToNeck },
                  uNeckToHead: { value: this.hairPhysics.neckToHead },
                  uHeadToBody: { value: this.hairPhysics.headToBody },
                  uBodyToHead: { value: this.hairPhysics.bodyToHead },
                  uHairChain:  { value: this._hairChainNodes },
                };
                this.hairPhysicsUniforms.push(hairU);
                hm.customProgramCacheKey = () => "avatar_hair_physics_v17";
                hm.onBeforeCompile = (shader) => {
                  Object.assign(shader.uniforms, hairU);
                  shader.vertexShader = shader.vertexShader
                    .replace(
                      "#include <common>",
                      `#include <common>
                       uniform float uHairTime;
                       uniform float uHairFlex;
                       uniform float uHairVolume;
                       uniform float uHairLength;
                       uniform float uHairWave;
                       uniform float uHeadPitch;
                       uniform mat4 uHeadToNeck;
                       uniform mat4 uNeckToHead;
                       uniform mat4 uHeadToBody;
                       uniform mat4 uBodyToHead;
                       uniform vec3 uHairChain[${HAIR_GUIDE_COUNT * 3}];
                       #ifndef USE_UV1
                         attribute vec2 uv1;
                       #endif
                       varying vec3 vHairPos;
                       varying vec3 vHairStrandDirView;
                       varying float vHairStrandVar;`
                    )
                    .replace(
                      "#include <begin_vertex>",
                      `#include <begin_vertex>
                       // 1. Strand root-to-tip parameter (uv.y=1 at scalp root, uv.y=0 at hanging tip)
                       #ifdef USE_UV
                         float tipT = clamp(1.0 - uv.y, 0.0, 1.0);
                       #else
                         float tipT = smoothstep(0.115, -0.145, transformed.y);
                       #endif
                       // Lock crown/upper-scalp dome firmly while lower strands swing freely below temples!
                       float hangMask = smoothstep(0.088, -0.015, transformed.y);
                       // Low-frequency coherent phase so adjacent strands move TOGETHER (never crossing each other!)
                       float phase = transformed.x * 4.2 + transformed.z * 3.4;

                       // 2. Live 3D Hair Geometry Sculpting (Volume, Length & 3D Beach-Wave / Curl!)
                       vec3 origPos = transformed;
                       float sculptT = pow(tipT, 1.25);
                       if (abs(uHairVolume) > 0.002) {
                         vec3 radDir = normalize(transformed - vec3(0.0, 0.028, 0.005) + vec3(0.0, 0.001, 0.0));
                         float volEnv = smoothstep(0.08, 0.68, tipT);
                         transformed += radDir * (uHairVolume * 0.034 * volEnv);
                       }
                       if (abs(uHairLength) > 0.002) {
                         transformed.y -= uHairLength * 0.115 * sculptT * hangMask * (0.35 + 0.65 * uHairFlex);
                       }
                       if (uHairWave > 0.005) {
                         float waveEnv = pow(tipT, 1.35) * hangMask * (0.25 + 0.75 * uHairFlex);
                         float wAng = tipT * 11.5 + phase * 0.55;
                         transformed.x += sin(wAng) * 0.0115 * uHairWave * waveEnv;
                         transformed.z += cos(wAng) * 0.0085 * uHairWave * waveEnv;
                       }

                       // 3. Natural Multi-Zone 3-Tier Verlet Hair Physics + Uphill Tangential Scalp-Slide!
                       float flex = pow(tipT, 1.40) * hangMask * uHairFlex;
                       vec3 nextPos = transformed;
                       if (flex > 0.001) {
                         // Follow the two guide chains nearest this strand's azimuth around the head
                         float guideF = fract(atan(transformed.x, transformed.z + 0.012) / 6.28318530718 + 1.0) * float(${HAIR_GUIDE_COUNT});
                         int g0 = int(floor(guideF)) % ${HAIR_GUIDE_COUNT};
                         int g1 = (g0 + 1) % ${HAIR_GUIDE_COUNT};
                         float gw = smoothstep(0.0, 1.0, fract(guideF));
                         vec3 d0 = mix(uHairChain[g0 * 3],     uHairChain[g1 * 3],     gw);
                         vec3 d1 = mix(uHairChain[g0 * 3 + 1], uHairChain[g1 * 3 + 1], gw);
                         vec3 d2 = mix(uHairChain[g0 * 3 + 2], uHairChain[g1 * 3 + 2], gw);

                         float s0 = smoothstep(0.08, 0.34, tipT);
                         float s1 = smoothstep(0.24, 0.62, tipT);
                         float s2 = smoothstep(0.52, 0.96, tipT);
                         // Each lock carries its own random sway gain (second UV set, constant per card), so the
                         // hair moves as many locks rather than three rigid curtains
                         vec3 disp = mix(mix(d0 * s0, d1, s1), d2, s2) * (hangMask * uHairFlex) * (0.78 + 0.44 * uv1.x);

                         float waveT = uHairTime * 1.45 - tipT * 3.0 + phase * 0.45;
                         disp.x += (sin(waveT) * 0.0014 + sin(waveT * 1.7 + 1.1) * 0.0005) * flex;
                         disp.z += (cos(waveT * 0.85) * 0.0010) * flex;

                         // KEY LAW: Project out ANY inward radial motion on the uphill side of a tilt or nod!
                         // Uphill hair glides tangentially around the scalp/neck; posterior back-hair NEVER
                         // swings forward through the spine/throat when the head nods down!
                         float backHairMask = smoothstep(0.008, -0.032, origPos.z);
                         vec3 headAxis = vec3(0.0, clamp(origPos.y, -0.19, 0.045), mix(-0.0115, -0.020, smoothstep(-0.03, -0.12, origPos.y)));
                         vec3 radOut = origPos - headAxis;
                         float radLen = length(radOut);
                         if (radLen > 1e-4) {
                           radOut /= radLen;
                           float inward = dot(disp, radOut);
                           if (inward < 0.0) {
                             float blockW = max(smoothstep(-0.145, -0.020, origPos.y), backHairMask);
                             disp -= radOut * (inward * blockW);
                           }
                         }
                         // Posterior nape/back strands must never creep forward (+Z) into the neck when nodding down;
                         // instead redirect a gentle portion downward/laterally over the upper back & shoulders!
                         if (disp.z > 0.0 && backHairMask > 0.001) {
                           float blockedFwd = disp.z * backHairMask;
                           disp.z -= blockedFwd;
                           float backSide = origPos.x >= 0.0 ? 1.0 : -1.0;
                           float latBias = smoothstep(0.012, 0.065, abs(origPos.x));
                           disp.x += backSide * blockedFwd * 0.16 * latBias;
                           disp.y -= blockedFwd * 0.12;
                         }

                         // When head nods forward (disp.z > 0), part side strands gently around cheeks without splaying sideways!
                         if (disp.z > 0.0) {
                           float sideSgn = origPos.x >= 0.0 ? 1.0 : -1.0;
                           float cheekBand = smoothstep(0.065, -0.025, origPos.y) * smoothstep(-0.04, 0.03, origPos.z);
                           disp.x += sideSgn * disp.z * 0.16 * cheekBand;
                         }

                         float swing2 = dot(disp.xz, disp.xz);
                         disp.y += min(swing2 * 1.8, 0.018);
                         nextPos = transformed + disp;
                       }

                       // 4. Smooth, Rest-Preserving Multi-Shell + Pitch-Compensated Neck/Chest Collision!
                       //    KEY RULE: Every shell respects each strand's rest clearance min(origD, 1.0) and blends smoothly
                       //    (NO hard Y/Z step walls and NO sideways X-crush flattening of long hair strands!).
                       // (a) Upper Cranial Vault & Scalp Shell
                       {
                         float crW = smoothstep(-0.035, 0.005, nextPos.y);
                         if (crW > 0.001) {
                           vec3 crC = vec3(0.0, 0.024, -0.0115);
                           vec3 crR = vec3(0.076, 0.096, 0.096);
                           float origDCr = length((origPos - crC) / crR);
                           float minDCr = min(origDCr, 1.004);
                           vec3 qCr = (nextPos - crC) / crR;
                           float dCr = length(qCr);
                           if (dCr < minDCr && dCr > 1e-4) {
                             vec3 pushedCr = crC + (qCr / dCr) * crR * minDCr;
                             nextPos = mix(nextPos, pushedCr, crW);
                           }
                         }
                       }
                       // (b) Smooth Forehead & Temple Guard Shell (blended, zero hard Z=-0.005 step!)
                       {
                         float fhW = smoothstep(-0.008, 0.022, nextPos.y) * smoothstep(-0.020, 0.015, nextPos.z);
                         if (fhW > 0.001) {
                           vec3 fhC = vec3(0.0, 0.046, 0.014);
                           vec3 fhR = vec3(0.068, 0.056, 0.074);
                           float origDFh = length((origPos - fhC) / fhR);
                           float minDFh = min(origDFh, 1.004);
                           vec3 qFh = (nextPos - fhC) / fhR;
                           float dFh = length(qFh);
                           if (dFh < minDFh && dFh > 1e-4) {
                             vec3 pushedFh = fhC + (qFh / dFh) * fhR * minDFh;
                             nextPos = mix(nextPos, pushedFh, fhW);
                           }
                         }
                       }
                       // (c) Smooth Anatomical Face / Cheekbone / Jaw Shell (ALWAYS respects origDFc -> zero invisible wall!)
                       {
                         float fcW = smoothstep(0.065, 0.028, nextPos.y) * smoothstep(-0.108, -0.074, nextPos.y);
                         if (fcW > 0.001) {
                           vec3 fcC = vec3(0.0, -0.012, 0.004);
                           float jawNarrow = mix(0.056, 0.074, smoothstep(-0.084, 0.018, nextPos.y));
                           vec3 fcR = vec3(jawNarrow, 0.084, 0.088);
                           float origDFc = length((origPos - fcC) / fcR);
                           float minDFc = min(origDFc, 1.005);
                           vec3 qFc = (nextPos - fcC) / fcR;
                           float dFc = length(qFc);
                           if (dFc < minDFc && dFc > 1e-4) {
                             vec3 pushedFc = fcC + (qFc / dFc) * fcR * minDFc;
                             nextPos = mix(nextPos, pushedFc, fcW);
                           }
                         }
                       }
                       // (d) Exact Dual-Space Neck (Neck-bone) & Chest/Shoulders (Chest-bone) Anti-Tunneling Collision!
                       //     Uses live exact bone transforms (full pitch + yaw + roll + exact pivots, ZERO sign flip!)
                       //     and enforces a posterior half-space invariant so back-hair can NEVER fold through the
                       //     throat or protrude onto the front of the neck during deep nods!
                       {
                         float lowerHairW = smoothstep(-0.018, -0.052, min(nextPos.y, origPos.y));
                         if (lowerHairW > 0.001) {
                           float isPosterior = smoothstep(0.004, -0.028, origPos.z);
                           float isCentralBack = smoothstep(0.068, 0.024, abs(origPos.x)) * isPosterior;

                           // (d1) Exact Neck-Bone Space: Upright Neck & Anterior Throat Guard Cylinder
                           vec3 neckP = (uHeadToNeck * vec4(nextPos, 1.0)).xyz;
                           float neckW = smoothstep(-0.028, -0.056, neckP.y) * smoothstep(-0.195, -0.155, neckP.y);
                           if (neckW > 0.001) {
                             float nT = clamp((neckP.y - (-0.146)) / (-0.0825 - (-0.146)), 0.0, 1.0);
                             vec2 neckC = vec2(0.0, mix(-0.020, -0.015, nT));
                             vec2 neckR = vec2(mix(0.061, 0.053, nT), mix(0.064, 0.056, nT));

                             // Posterior same-side invariant: if a back-hair vertex ever drifted past the neck
                             // axis toward the throat, push it strictly BACKWARD (-Z) / laterally using rest azimuth!
                             vec2 relOrigN = (origPos.xz - neckC) / neckR;
                             float origRN = length(relOrigN);
                             float targetRN = max(min(origRN, 1.04), 1.0);
                             vec2 relN = (neckP.xz - neckC) / neckR;
                             float curRN = length(relN);

                             // Hard posterior barrier across the neck width so back-hair NEVER crosses into throat (+Z)
                             if (isPosterior > 0.35 && abs(neckP.x) < neckR.x * 1.18) {
                               float maxBackZ = neckC.y - neckR.y * mix(0.28, 0.96, isCentralBack);
                               if (neckP.z > maxBackZ) {
                                 neckP.z = mix(neckP.z, maxBackZ, neckW * isPosterior);
                                 relN = (neckP.xz - neckC) / neckR;
                                 curRN = length(relN);
                               }
                             }

                             if (curRN < targetRN) {
                               vec2 pushDir = curRN > 1e-4 ? (relN / curRN) : vec2(0.0, -1.0);
                               // Never eject a posterior strand forward (+Z) out the front of the throat!
                               if (isPosterior > 0.35 && pushDir.y > -0.15) {
                                 vec2 safeDir = origRN > 1e-4 ? (relOrigN / origRN) : vec2(0.0, -1.0);
                                 safeDir.y = min(safeDir.y, -0.25);
                                 pushDir = normalize(mix(pushDir, normalize(safeDir), isPosterior));
                               }
                               vec2 pushedN = neckC + pushDir * neckR * targetRN;
                               neckP.xz = mix(neckP.xz, pushedN, neckW);
                             }
                             vec3 resolvedNeck = (uNeckToHead * vec4(neckP, 1.0)).xyz;
                             nextPos = mix(nextPos, resolvedNeck, lowerHairW);
                           }

                           // (d2) Exact Chest-Bone Space: Lower Throat, Collarbones, Upper Chest/Back & Shoulders
                           vec3 bodyP = (uHeadToBody * vec4(nextPos, 1.0)).xyz;
                           vec3 bodyOrig = origPos;

                           // 1) Lower-Neck / Jugular-Notch Guard Cylinder in Chest Space
                           float bNeckW = smoothstep(-0.055, -0.088, bodyP.y) * smoothstep(-0.205, -0.165, bodyP.y);
                           if (bNeckW > 0.001) {
                             float bnT = clamp((bodyP.y - (-0.150)) / (-0.085 - (-0.150)), 0.0, 1.0);
                             vec2 bNeckC = vec2(0.0, mix(-0.020, -0.015, bnT));
                             vec2 bNeckR = vec2(mix(0.064, 0.054, bnT), mix(0.067, 0.057, bnT));
                             vec2 relOrigB = (bodyOrig.xz - bNeckC) / bNeckR;
                             float origRB = length(relOrigB);
                             float targetRB = max(min(origRB, 1.04), 1.0);
                             vec2 relB = (bodyP.xz - bNeckC) / bNeckR;
                             float curRB = length(relB);

                             if (isPosterior > 0.35 && abs(bodyP.x) < bNeckR.x * 1.22) {
                               float maxBackBZ = bNeckC.y - bNeckR.y * mix(0.32, 0.98, isCentralBack);
                               if (bodyP.z > maxBackBZ) {
                                 bodyP.z = mix(bodyP.z, maxBackBZ, bNeckW * isPosterior);
                                 relB = (bodyP.xz - bNeckC) / bNeckR;
                                 curRB = length(relB);
                               }
                             }
                             if (curRB < targetRB) {
                               vec2 pushDirB = curRB > 1e-4 ? (relB / curRB) : vec2(0.0, -1.0);
                               if (isPosterior > 0.35 && pushDirB.y > -0.15) {
                                 vec2 safeDirB = origRB > 1e-4 ? (relOrigB / origRB) : vec2(0.0, -1.0);
                                 safeDirB.y = min(safeDirB.y, -0.25);
                                 pushDirB = normalize(mix(pushDirB, normalize(safeDirB), isPosterior));
                               }
                               vec2 pushedB = bNeckC + pushDirB * bNeckR * targetRB;
                               bodyP.xz = mix(bodyP.xz, pushedB, bNeckW);
                             }
                           }

                           // 2) Upper Chest / Clavicle / Upper-Back Ellipsoid (keeps back hair over the back, never inside chest!)
                           float chW = smoothstep(-0.082, -0.116, bodyP.y);
                           if (chW > 0.001) {
                             vec3 chC = vec3(0.0, -0.186, -0.008);
                             vec3 chR = vec3(0.148, 0.072, 0.082);
                             float origDCh = length((bodyOrig - chC) / chR);
                             float minDCh = mix(min(origDCh, 1.0), max(min(origDCh, 1.02), 1.0), isPosterior);
                             vec3 qCh = (bodyP - chC) / chR;
                             float dCh = length(qCh);
                             if (dCh < minDCh) {
                               vec3 pushQ = dCh > 1e-4 ? (qCh / dCh) : vec3(0.0, 0.3, -1.0);
                               if (isCentralBack > 0.25 && pushQ.z > -0.15) {
                                 pushQ.z = mix(pushQ.z, -0.85, isCentralBack);
                                 pushQ = normalize(pushQ);
                               }
                               vec3 pushedCh = chC + pushQ * chR * minDCh;
                               bodyP = mix(bodyP, pushedCh, chW);
                             }
                           }

                           // 3) Smooth Left & Right Shoulder Capsules (respects rest clearance -> zero outward wing flare!)
                           float shW = smoothstep(-0.095, -0.130, bodyP.y);
                           if (shW > 0.001) {
                             vec3 shC = vec3(bodyP.x >= 0.0 ? 0.106 : -0.106, -0.172, -0.010);
                             vec3 relSh = bodyP - shC;
                             float curRSh = length(relSh);
                             float origRSh = length(bodyOrig - shC);
                             float minRSh = min(origRSh, 0.056);
                             if (curRSh < minRSh && curRSh > 1e-4) {
                               vec3 pushedSh = shC + (relSh / curRSh) * minRSh;
                               bodyP = mix(bodyP, pushedSh, shW);
                             }
                           }

                           vec3 resolvedBody = (uBodyToHead * vec4(bodyP, 1.0)).xyz;
                           nextPos = mix(nextPos, resolvedBody, lowerHairW);
                         }
                       }
                       transformed = nextPos;
                       vHairPos = nextPos;
                       vHairStrandVar = uv1.x;
                       // Smooth artifact-free downward/radial strand tangent in view space (skinned with Head bone!)
                       vec3 localStrand = normalize(mix(vec3(0.0, -1.0, 0.0), normalize(vec3(nextPos.x, -0.35, nextPos.z) + vec3(0.0, -0.01, 0.0)), smoothstep(0.055, 0.115, nextPos.y)));
                       #ifdef USE_SKINNING
                         localStrand = normalize(mat3(skinMatrix) * localStrand);
                       #endif
                       vHairStrandDirView = normalize(normalMatrix * localStrand);`
                    );
                  shader.fragmentShader = shader.fragmentShader
                    .replace(
                      "#include <common>",
                      `#include <common>
                       varying vec3 vHairPos;
                       varying vec3 vHairStrandDirView;
                       varying float vHairStrandVar;`
                    )
                    .replace(
                      "#include <map_fragment>",
                      `#include <map_fragment>
                       #ifdef USE_MAP
                         // 1. Per-lock organic melanin/brightness variation + fine individual fiber striation!
                         float lockVar = clamp(vHairStrandVar, 0.0, 1.0) - 0.5;
                         float fineFiber = sin(vMapUv.x * 165.0 + vHairStrandVar * 31.4) * 0.045
                                         + sin(vMapUv.x * 340.0 + vHairStrandVar * 17.2) * 0.025;
                         vec3 melaninShift = vec3(1.0 + lockVar * 0.24, 1.0 + lockVar * 0.18, 1.0 + lockVar * 0.11);
                         diffuseColor.rgb *= melaninShift * (1.0 + fineFiber);
                         // 2. Natural root-depth AO along strand length (rich darker roots -> subtly sunlit tips)
                         float rootAO = mix(0.68, 1.04, smoothstep(0.98, 0.48, vMapUv.y));
                         // 3. True 3D Volumetric Multi-Layer Self-Occlusion: deep inner under-hair near
                         //    nape/skull/behind-ears sits naturally shaded beneath the sunlit outer canopy!
                         float rAxis = length(vHairPos.xz - vec2(0.0, -0.012));
                         float lowZone = smoothstep(0.085, -0.02, vHairPos.y);
                         float innerVolAO = mix(0.46, 1.0, smoothstep(0.050, 0.095, rAxis));
                         diffuseColor.rgb *= rootAO * mix(1.0, innerVolAO, 0.42 + 0.58 * lowZone);
                       #endif`
                    )
                    .replace(
                      "#include <lights_fragment_end>",
                      `#include <lights_fragment_end>
                       // Artifact-free Shifted-Tangent Kajiya-Kay Dual-Lobe Anisotropic Hair Specular + Translucent Studio Rim!
                       #if defined(USE_MAP) && (NUM_DIR_LIGHTS > 0)
                       {
                         vec3 Vh = normalize(geometryViewDir);
                         vec3 Nh = normalize(normal);
                         vec3 Traw = vHairStrandDirView - Nh * dot(vHairStrandDirView, Nh);
                         vec3 Th = dot(Traw, Traw) > 1e-5 ? normalize(Traw) : normalize(vec3(0.0, -1.0, 0.0));
                         vec3 L_key = directionalLights[0].direction;
                         vec3 C_key = directionalLights[0].color;
                         vec3 H_key = normalize(L_key + Vh);
                         float ndl = max(dot(Nh, L_key), 0.0);
                         float fiberLum = dot(diffuseColor.rgb, vec3(0.30, 0.59, 0.11));
                         float fiberMask = smoothstep(0.02, 0.26, fiberLum);
                         float lockShift = (clamp(vHairStrandVar, 0.0, 1.0) - 0.5) * 0.08;
                         float fiberSpark = 0.78 + 0.22 * sin(vMapUv.x * 210.0 + vHairStrandVar * 23.0);
                         float crownBand = sin(clamp(vMapUv.y, 0.02, 0.98) * 3.14159) * smoothstep(0.03, 0.24, vMapUv.y);
                         // Primary crisp cuticle sheen (shifted toward root) + Secondary rich melanin-tinted internal scatter band
                         vec3 T1 = normalize(Th - Nh * (0.09 - 0.04 * fiberLum + lockShift));
                         vec3 T2 = normalize(Th + Nh * (0.15 + 0.04 * fiberLum - lockShift * 0.6));
                         float tdh1 = dot(T1, H_key);
                         float tdh2 = dot(T2, H_key);
                         float kk1 = pow(sqrt(max(0.0, 1.0 - tdh1 * tdh1)), 76.0) * 0.21;
                         float kk2 = pow(sqrt(max(0.0, 1.0 - tdh2 * tdh2)), 24.0) * 0.26;
                         float specEnv = smoothstep(-0.05, 0.28, ndl) * fiberMask * (0.28 + 0.72 * crownBand) * fiberSpark;
                         vec3 primaryTint = mix(diffuseColor.rgb * 1.25 + vec3(0.10), vec3(0.98, 0.95, 0.92), 0.55);
                         vec3 secondaryTint = clamp(diffuseColor.rgb * 1.65 + vec3(0.06, 0.04, 0.02), 0.0, 1.0);
                         reflectedLight.directSpecular += C_key * (primaryTint * kk1 + secondaryTint * kk2) * specEnv;

                         // Soft dual back-rim translucent hair silhouette halo (warm & cool studio separation!)
                         float rimFres = pow(1.0 - clamp(abs(dot(Nh, Vh)), 0.0, 1.0), 2.6);
                         #if NUM_DIR_LIGHTS > 3
                         {
                           float rimWrap = smoothstep(-0.35, 0.65, dot(Nh, directionalLights[3].direction));
                           vec3 transTintR = mix(diffuseColor.rgb * 1.35 + vec3(0.04), vec3(1.0), 0.18);
                           reflectedLight.directDiffuse += directionalLights[3].color * transTintR * (rimFres * (0.08 + 0.14 * rimWrap));
                         }
                         #endif
                         #if NUM_DIR_LIGHTS > 4
                         {
                           float rimWrapL = smoothstep(-0.35, 0.65, dot(Nh, directionalLights[4].direction));
                           vec3 transTintL = mix(diffuseColor.rgb * 1.45 + vec3(0.05, 0.03, 0.01), vec3(1.0, 0.92, 0.84), 0.20);
                           reflectedLight.directDiffuse += directionalLights[4].color * transTintL * (rimFres * (0.06 + 0.11 * rimWrapL));
                         }
                         #endif
                       }
                       #endif`
                    );
                };
                hm.needsUpdate = true;
                // Crisp alpha-tested shadow casting synced with live hair sculpting & Verlet swing physics!
                // Hair also receives the soft key shadow: inner layers sit in the canopy's shade (real volume)
                obj.castShadow = true;
                obj.receiveShadow = true;
                if (hm.map) {
                  const hairDepthMat = new THREE.MeshDepthMaterial({
                    depthPacking: THREE.RGBADepthPacking,
                    map: hm.map,
                    alphaTest: 0.45,
                  });
                  hairDepthMat.customProgramCacheKey = () => "avatar_hair_depth_physics_v3";
                  hairDepthMat.onBeforeCompile = (shader) => {
                    Object.assign(shader.uniforms, hairU);
                    shader.vertexShader = shader.vertexShader
                      .replace(
                        "#include <common>",
                        `#include <common>
                         uniform float uHairFlex;
                         uniform float uHairVolume;
                         uniform float uHairLength;
                         uniform float uHairWave;
                         uniform vec3 uHairChain[${HAIR_GUIDE_COUNT * 3}];
                         #ifndef USE_UV1
                           attribute vec2 uv1;
                         #endif`
                      )
                      .replace(
                        "#include <begin_vertex>",
                        `#include <begin_vertex>
                         #ifdef USE_UV
                           float tipT = clamp(1.0 - uv.y, 0.0, 1.0);
                         #else
                           float tipT = smoothstep(0.115, -0.145, transformed.y);
                         #endif
                         float hangMask = smoothstep(0.088, -0.015, transformed.y);
                         float sculptT = pow(tipT, 1.25);
                         if (abs(uHairVolume) > 0.002) {
                           vec3 radDir = normalize(transformed - vec3(0.0, 0.028, 0.005) + vec3(0.0, 0.001, 0.0));
                           transformed += radDir * (uHairVolume * 0.034 * smoothstep(0.08, 0.68, tipT));
                         }
                         if (abs(uHairLength) > 0.002) {
                           transformed.y -= uHairLength * 0.115 * sculptT * hangMask * (0.35 + 0.65 * uHairFlex);
                         }
                         if (uHairWave > 0.005) {
                           float phase = transformed.x * 4.2 + transformed.z * 3.4;
                           float waveEnv = pow(tipT, 1.35) * hangMask * (0.25 + 0.75 * uHairFlex);
                           float wAng = tipT * 11.5 + phase * 0.55;
                           transformed.x += sin(wAng) * 0.0115 * uHairWave * waveEnv;
                           transformed.z += cos(wAng) * 0.0085 * uHairWave * waveEnv;
                         }
                         float flex = pow(tipT, 1.40) * hangMask * uHairFlex;
                         if (flex > 0.001) {
                           float guideF = fract(atan(transformed.x, transformed.z + 0.012) / 6.28318530718 + 1.0) * float(${HAIR_GUIDE_COUNT});
                           int g0 = int(floor(guideF)) % ${HAIR_GUIDE_COUNT};
                           int g1 = (g0 + 1) % ${HAIR_GUIDE_COUNT};
                           float gw = smoothstep(0.0, 1.0, fract(guideF));
                           vec3 d0 = mix(uHairChain[g0 * 3],     uHairChain[g1 * 3],     gw);
                           vec3 d1 = mix(uHairChain[g0 * 3 + 1], uHairChain[g1 * 3 + 1], gw);
                           vec3 d2 = mix(uHairChain[g0 * 3 + 2], uHairChain[g1 * 3 + 2], gw);
                           float s0 = smoothstep(0.08, 0.34, tipT);
                           float s1 = smoothstep(0.24, 0.62, tipT);
                           float s2 = smoothstep(0.52, 0.96, tipT);
                           transformed += mix(mix(d0 * s0, d1, s1), d2, s2) * (hangMask * uHairFlex) * (0.78 + 0.44 * uv1.x);
                         }`
                      );
                  };
                  obj.customDepthMaterial = hairDepthMat;
                }
                if (Array.isArray(obj.material)) {
                  const idx = obj.material.indexOf(m);
                  if (idx >= 0) obj.material[idx] = hm;
                } else {
                  obj.material = hm;
                }
                this.hairMaterials.push(hm);
              }
            } else if (obj.name.includes("Eyebrows")) {
              // Smooth feathered semi-transparent individual eyebrow hairs blending over skin!
              m.transparent = true;
              m.depthWrite = false;
              m.alphaTest = 0.01;
              m.roughness = 0.62;
              m.metalness = 0.0;
              m.envMapIntensity = 0.18;
              obj.renderOrder = 2;
              this.browMaterials.push(m);
            } else if (obj.name.includes("Eyelashes")) {
              // Silky alpha-feathered tapered eyelashes + Real-Time 3D Mascara Coat Shader (color, volume fullness & glossy wax sheen!)
              m.transparent = true;
              m.depthWrite = false;
              m.alphaTest = 0.015;
              m.roughness = 0.56;
              m.metalness = 0.0;
              m.envMapIntensity = 0.22;
              obj.renderOrder = 3;
              const mascHex = MASCARA_SHADES[this.makeup.mascaraShade] ?? MASCARA_SHADES.jet_black;
              const lashU = {
                uMascaraColor:  { value: new THREE.Color(mascHex) },
                uMascaraAmount: { value: this.makeup.mascaraAmount ?? 0.48 },
              };
              this.lashMascaraUniforms.push(lashU);
              m.customProgramCacheKey = () => "avatar_lashes_mascara_v1";
              m.onBeforeCompile = (shader) => {
                Object.assign(shader.uniforms, lashU);
                shader.fragmentShader = shader.fragmentShader
                  .replace(
                    "#include <common>",
                    `#include <common>
                     uniform vec3 uMascaraColor;
                     uniform float uMascaraAmount;`
                  )
                  .replace(
                    "#include <map_fragment>",
                    `#include <map_fragment>
                     // Bare wispy natural lashes -> lush glossy coated mascara shade & richer filament thickness!
                     float mascW = clamp(uMascaraAmount, 0.0, 1.0);
                     vec3 bareLash = vec3(0.065, 0.042, 0.032);
                     vec3 coatedLash = mix(bareLash, uMascaraColor, mascW);
                     diffuseColor.rgb = coatedLash * (0.85 + 0.30 * (1.0 - mascW));
                     // Coat volume boost: mascara fills out fine lash tips without harsh hard-card edges!
                     diffuseColor.a = clamp(pow(clamp(diffuseColor.a, 0.0, 1.0), mix(1.18, 0.52, mascW)) * mix(0.84, 1.28, mascW), 0.0, 1.0);`
                  )
                  .replace(
                    "#include <roughnessmap_fragment>",
                    `#include <roughnessmap_fragment>
                     roughnessFactor = mix(0.66, 0.24, clamp(uMascaraAmount, 0.0, 1.0));`
                  );
              };
              m.needsUpdate = true;
              this.lashMaterials.push(m);
            }
          });
        }
        // Optical Living Cornea Dome (crisp studio octabox catchlight + secondary fill spark + subtle wet Fresnel rim!)
        if (obj.name.includes("Cornea_")) {
          const origC = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (origC) {
            const cm = origC.clone();
            cm.color.setHex(0x000000);
            cm.transparent = true;
            cm.opacity = 1.0;
            cm.blending = THREE.AdditiveBlending;
            cm.depthWrite = false;
            cm.roughness = 0.12;
            cm.metalness = 0.0;
            cm.envMapIntensity = 0.0;
            if ("clearcoat" in cm) { cm.clearcoat = 0.0; cm.clearcoatRoughness = 1.0; }
            if ("specularIntensity" in cm) { cm.specularIntensity = 0.0; }
            cm.customProgramCacheKey = () => "avatar_cornea_optical_v5";
            cm.onBeforeCompile = (shader) => {
              shader.vertexShader = shader.vertexShader
                .replace("#include <common>", "#include <common>\nvarying vec2 vCorneaUv;")
                .replace("#include <uv_vertex>", "#include <uv_vertex>\n#ifdef USE_UV\nvCorneaUv = uv;\n#else\nvCorneaUv = vec2(0.5);\n#endif");
              shader.fragmentShader = shader.fragmentShader
                .replace("#include <common>", "#include <common>\nvarying vec2 vCorneaUv;")
                .replace(
                  "#include <lights_fragment_end>",
                  `#include <lights_fragment_end>
                   // Suppress all diffuse & broad wash -> razor-crisp studio octabox catchlight + fill spark + wet rim!
                   reflectedLight.directDiffuse = vec3(0.0);
                   reflectedLight.indirectDiffuse = vec3(0.0);
                   reflectedLight.indirectSpecular = vec3(0.0);
                   vec3 optSpec = vec3(0.0);
                   vec3 Vc = normalize(geometryViewDir);
                   float lidMaskC = smoothstep(0.24, 0.42, vCorneaUv.y);
                   float radC = length(vCorneaUv - vec2(0.5));
                   float domeMask = smoothstep(0.42, 0.21, radC) * lidMaskC;
                   #if NUM_DIR_LIGHTS > 0
                   {
                     vec3 L0 = directionalLights[0].direction;
                     vec3 C0 = directionalLights[0].color;
                     vec3 H0 = normalize(L0 + Vc);
                     float ndh0 = max(dot(normal, H0), 0.0);
                     // Razor-crisp photographic studio octabox catchlight + pinpoint specular core
                     float octaCore = smoothstep(0.9960, 0.9990, ndh0) * 0.95;
                     float pin0 = pow(ndh0, 620.0) * 0.48;
                     float softHalo = pow(ndh0, 150.0) * 0.025;
                     optSpec += C0 * (octaCore + pin0 + softHalo) * domeMask;
                   }
                   #endif
                   #if NUM_DIR_LIGHTS > 1
                   {
                     vec3 L1 = directionalLights[1].direction;
                     vec3 C1 = directionalLights[1].color;
                     vec3 H1 = normalize(L1 + Vc);
                     float ndh1 = max(dot(normal, H1), 0.0);
                     optSpec += C1 * (smoothstep(0.9968, 0.9992, ndh1) * 0.24 + pow(ndh1, 420.0) * 0.14) * domeMask;
                   }
                   #endif
                   // Subtle wet tear-film corneal grazing Fresnel
                   float fresC = pow(1.0 - clamp(dot(normal, Vc), 0.0, 1.0), 5.2) * 0.036 * domeMask;
                   optSpec += vec3(0.96, 0.97, 1.0) * fresC;
                   reflectedLight.directSpecular = optSpec;`
                );
            };
            cm.needsUpdate = true;
            obj.material = cm;
            obj.renderOrder = 2;
            obj.castShadow = false;
            obj.receiveShadow = false;
          }
        }
        // Clone eye material per side (L/R) & inject live Eye Color, Heterochromia, Wet Sclera, Fibrous Iris & Caustics!
        if (obj.name.includes("Eye_")) {
          const side = obj.name.includes("Eye_L") ? "L" : "R";
          const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (origMat) {
            const m = origMat.clone();
            // Wet natural ivory tear-film sclera + recessed matte fibrous iris (driven per-zone in shader)
            m.roughness = 0.28;
            m.metalness = 0.0;
            m.envMapIntensity = 0.14;
            if ("clearcoat" in m) { m.clearcoat = 0.0; m.clearcoatRoughness = 1.0; }
            if ("specularIntensity" in m) { m.specularIntensity = 0.36; }
            const eKey = side === "L" ? this.eyeConfig.left : (this.eyeConfig.heterochromia ? this.eyeConfig.right : this.eyeConfig.left);
            const eHex = (EYE_COLORS[eKey] ?? EYE_COLORS.hazel).rgb;
            const cyHex = CYBER_NEONS[this.eyeConfig.cyberColor] ?? CYBER_NEONS.cyan;
            const eyeU = {
              uIrisColor:  { value: new THREE.Color(eHex) },
              uCyberEye:   { value: this.eyeConfig.cyberOptics },
              uCyberColor: { value: new THREE.Color(cyHex) },
              uPupilScale: { value: 1.0 },
            };
            this.eyeUniforms[side] = eyeU;
            m.customProgramCacheKey = () => "avatar_eye_cyber_v6";
            m.onBeforeCompile = (shader) => {
              Object.assign(shader.uniforms, eyeU);
              shader.fragmentShader = shader.fragmentShader
                .replace(
                  "#include <map_pars_fragment>",
                  `#include <map_pars_fragment>
                   uniform vec3 uIrisColor;
                   uniform float uCyberEye;
                   uniform vec3 uCyberColor;
                   uniform float uPupilScale;
                   float gEyeIrisZone;`
                )
                .replace(
                  "#include <map_fragment>",
                  `gEyeIrisZone = 0.0;
                   #ifdef USE_MAP
                     vec2 eyeUv = vMapUv;
                     vec2 eD0 = eyeUv - vec2(0.5);
                     float eR0 = length(eD0);
                     // 1. Physical Corneal Refraction / Iris Depth Parallax (iris sits recessed behind curved cornea dome!)
                     float corneaZone = smoothstep(0.264, 0.195, eR0);
                     if (corneaZone > 0.005) {
                       vec3 dPx = dFdx(-vViewPosition);
                       vec3 dPy = dFdy(-vViewPosition);
                       vec2 dUx = dFdx(vMapUv);
                       vec2 dUy = dFdy(vMapUv);
                       float detE = dUx.x * dUy.y - dUx.y * dUy.x;
                       if (abs(detE) > 1e-8) {
                         vec3 eT = normalize((dPx * dUy.y - dPy * dUx.y) / detE);
                         vec3 eB = normalize((dPy * dUx.x - dPx * dUy.x) / detE);
                         vec3 vDirE = normalize(vViewPosition);
                         vec2 parallaxOff = vec2(dot(vDirE, eT), dot(vDirE, eB)) * (-0.016 * corneaZone);
                         eyeUv += parallaxOff;
                       }
                       // 2. Living Dynamic Pupil Dilation (expands/contracts iris radially around pupil margin!)
                       vec2 eDp = eyeUv - vec2(0.5);
                       float eRp = length(eDp);
                       if (eRp > 0.001 && eRp < 0.256) {
                         float pT = clamp((eRp - 0.100) / 0.156, 0.0, 1.0);
                         float dilate = mix(uPupilScale, 1.0, pT * pT);
                         eyeUv = vec2(0.5) + eDp * dilate;
                       }
                     }
                     vec4 sampledDiffuseColor = texture2D( map, eyeUv );
                     diffuseColor *= sampledDiffuseColor;

                     vec2 eD = eyeUv - vec2(0.5);
                     float eR = length(eD);
                     gEyeIrisZone = smoothstep(0.275, 0.245, eR);
                     // Smooth iris mask strictly between pupil (0.098) and outer limbus (0.258)
                     float irisMask = smoothstep(0.098, 0.118, eR) * smoothstep(0.258, 0.228, eR);
                     if (irisMask > 0.005) {
                       float fibLum = dot(diffuseColor.rgb, vec3(0.35, 0.50, 0.15));
                       float fibContrast = pow(clamp(fibLum * 1.42, 0.0, 1.0), 1.18);
                       float limbus = smoothstep(0.258, 0.212, eR);
                       // Inner collarette amber-gold warmth + deep dark limbal ring + opposite-side corneal caustic focus!
                       float collarette = exp(-0.5 * pow((eR - 0.145) / 0.028, 2.0));
                       float caustic = 0.78 + 0.58 * clamp(eD.x * 2.5 + eD.y * 2.8 + 0.16, 0.0, 1.0);
                       vec3 irisTint = mix(uIrisColor, uIrisColor * vec3(1.18, 1.06, 0.86), collarette * 0.35);
                       vec3 recolored = irisTint * (0.22 + fibContrast * 3.15) * (0.28 + 0.72 * limbus) * caustic;
                       diffuseColor.rgb = mix(diffuseColor.rgb, recolored, irisMask * 0.92);
                     }
                     // Deep velvety black pupil (never washed out!)
                     float pupilMask = smoothstep(0.109, 0.093, eR);
                     diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.005, 0.005, 0.007), pupilMask);

                     // 3. Natural Warm Ivory Sclera + Corner Warmth + Curved Upper Eyelid/Lash Cast Shadow + Orbital Socket AO!
                     diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.03, 0.99, 0.94), diffuseColor.rgb, gEyeIrisZone);
                     float scleraWarm = smoothstep(0.265, 0.43, eR0);
                     diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.04, 0.86, 0.82), scleraWarm * 0.50);
                     // Realistic curved upper-eyelid cast shadow across the upper ~34% of sclera & iris!
                     float lidArcY = 0.46 - 0.19 * (eD0.x * eD0.x) * 4.0;
                     float upperLidAO = 1.0 - 0.56 * smoothstep(lidArcY, lidArcY - 0.22, vMapUv.y);
                     // Soft lower-lid & orbital-corner ambient occlusion so eyeball sits deeply in socket
                     float cornerAO = 1.0 - 0.28 * smoothstep(0.27, 0.44, eR0);
                     diffuseColor.rgb *= upperLidAO * cornerAO;
                   #endif`
                )
                .replace(
                  "#include <roughnessmap_fragment>",
                  `#include <roughnessmap_fragment>
                   // Wet tear-film satin sclera vs matte fibrous recessed iris!
                   roughnessFactor = mix(0.26, 0.90, gEyeIrisZone);`
                )
                .replace(
                  "#include <lights_fragment_end>",
                  `#include <lights_fragment_end>
                   // Warm wet tear-film sheen on sclera while optical cornea handles iris catchlights cleanly!
                   float innerSpecKeep = 1.0 - gEyeIrisZone * 0.96;
                   reflectedLight.directSpecular *= innerSpecKeep * 0.42;
                   reflectedLight.indirectSpecular *= vec3(1.04, 0.99, 0.93) * (innerSpecKeep * 0.22);`
                )
                .replace(
                  "#include <emissivemap_fragment>",
                  `#include <emissivemap_fragment>
                   #ifdef USE_MAP
                     if (uCyberEye > 0.01) {
                       vec2 cD = vMapUv - vec2(0.5);
                       float cR = length(cD);
                       float cAng = atan(cD.y, cD.x);
                       float ring1 = exp(-0.5 * pow((cR - 0.196) / 0.006, 2.0));
                       float ring2 = exp(-0.5 * pow((cR - 0.132) / 0.004, 2.0)) * 0.65;
                       float ticks = smoothstep(0.75, 0.95, cos(cAng * 12.0)) * exp(-0.5 * pow((cR - 0.215) / 0.012, 2.0)) * 0.85;
                       totalEmissiveRadiance += uCyberColor * (ring1 + ring2 + ticks) * uCyberEye * 0.85;
                     }
                   #endif`
                );
            };
            m.needsUpdate = true;
            obj.material = m;
          }
        }
        // Inject AAA Multi-Layer Cyberpunk Skin Shader (Makeup, Freckles, Scars+Normals, Tattoos, Cyberware+Metal+Neon, Wrinkles!)
        if (obj.name.includes("Avatar_Head") || obj.name.includes("Avatar_Ear")) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m.name && m.name.includes("Conjunctiva")) {
              if ("clearcoat" in m) { m.clearcoat = 0.0; m.clearcoatRoughness = 1.0; }
              m.roughness = 0.28;
              m.metalness = 0.0;
              m.envMapIntensity = 0.18;
            }
            if (m.name && m.name.includes("Oral")) addMouthDepthShade(m, "lining");
            if (m.name && (m.name.includes("Skin") || m.name.includes("Ear"))) {
              // Drop unused glTF packed metalnessMap on dielectric skin (frees a WebGL texture unit so all
              // skin maps + shadowMap + envMap + skinning/morph textures stay <= 15 units on 16-unit GPUs!).
              m.metalnessMap = null;
              m.metalness = 0.0;
              // Physically calibrated human epidermis F0 (~0.025) & studio softbox IBL reflection!
              if ("clearcoat" in m) {
                m.clearcoat = 0.0;
                m.clearcoatRoughness = 1.0;
              }
              if ("specularIntensity" in m) {
                m.specularIntensity = 0.76;
              }
              m.envMapIntensity = 0.48;
              if (m.normalScale && m.name.includes("Skin")) {
                m.normalScale.set(0.56, 0.56);
              }
              this.skinMaterials.push(m);
            }
            if (m.name && m.name.includes("Skin") && !m.userData._wrinklePatched) {
              m.userData._wrinklePatched = true;
              const uAge = { value: this.ageAmount };
              const mkU = {
                uLipColor:    { value: new THREE.Color(LIP_SHADES[this.makeup.lipShade] ?? LIP_SHADES.soft_rose) },
                uLipAmount:   { value: this.makeup.lipAmount },
                uBlushColor:  { value: new THREE.Color(BLUSH_SHADES[this.makeup.blushShade] ?? BLUSH_SHADES.soft_peach) },
                uBlushAmount: { value: this.makeup.blushAmount },
                uShadowColor: { value: new THREE.Color(SHADOW_SHADES[this.makeup.shadowShade] ?? SHADOW_SHADES.warm_bronze) },
                uShadowAmount:{ value: this.makeup.shadowAmount },
                uLinerColor:  { value: new THREE.Color(this.makeup.linerColor) },
                uLinerAmount: { value: this.makeup.linerAmount },
              };
              const detU = {
                uFreckles:          { value: this.details.freckles },
                uScarWeights:       { value: new THREE.Vector3(0, 0, 0) },
                uScarIntensity:     { value: this.details.scarIntensity },
                uScarFreshness:     { value: this.details.scarFreshness },
                uTattooWeights:     { value: new THREE.Vector3(0, 0, 0) },
                uTattooColor:       { value: new THREE.Color(TATTOO_COLORS[this.details.tattooColor] ?? TATTOO_COLORS.ink_black) },
                uTattooOpacity:     { value: this.details.tattooOpacity },
                uCyberWeights:      { value: new THREE.Vector3(0, 0, 0) },
                uCyberMetalColor:   { value: new THREE.Color(CYBER_METALS[this.details.cyberMetal] ?? CYBER_METALS.chrome) },
                uCyberGlowColor:    { value: new THREE.Color(CYBER_NEONS[this.details.cyberNeon] ?? CYBER_NEONS.none) },
                uCyberGlowStrength: { value: this.details.cyberNeon === "none" ? 0.0 : this.details.cyberGlow },
                uScanY:             { value: -5.0 },
                uScanIntensity:     { value: 0.0 },
                uScanColor:         { value: new THREE.Color(0x46dcff) },
                uTension:           { value: new THREE.Vector3(0, 0, 0) },
                uDynamicFlush:      { value: 0.0 },
                uSSS:               { value: this.sssStrength },
                uSkinDetail:        { value: this.skinDetailStrength },
                uMasculine:         { value: this.appearanceWeights.morph_masculine || 0.0 },
              };
              this.skinAgeUniforms.push(uAge);
              this.skinMakeupUniforms.push(mkU);
              this.skinDetailUniforms.push(detU);
              m.customProgramCacheKey = () => "avatar_skin_cyberpunk_v28";
              m.onBeforeCompile = (shader) => {
                shader.uniforms.uAge = uAge;
                shader.uniforms.uWrinkleMap   = { value: this.wrinkleTex };
                shader.uniforms.uTensionMap   = { value: this.tensionTex };
                shader.uniforms.uMicroPoreMap = { value: this.microPoreTex };
                shader.uniforms.uMakeupMap    = { value: this.makeupTex };
                shader.uniforms.uDetailsMap   = { value: this.detailsTex };
                shader.uniforms.uScarsMap     = { value: this.scarsTex };
                shader.uniforms.uTattoosMap   = { value: this.tattoosTex };
                shader.uniforms.uCyberMap     = { value: this.cyberTex };
                Object.assign(shader.uniforms, mkU, detU, this.hairRootUniforms);
                shader.vertexShader = shader.vertexShader
                  .replace(
                    "#include <common>",
                    `#include <common>
                     varying float vWorldY;
                     varying vec3 vHeadPos;`
                  )
                  .replace(
                    "#include <project_vertex>",
                    `#include <project_vertex>
                     vWorldY = (modelMatrix * vec4(transformed, 1.0)).y;
                     vHeadPos = transformed;`
                  );
                const lightsBeginPatched = THREE.ShaderChunk.lights_fragment_begin.replace(
                  /(directLight\.color\s*\*=\s*)([^;]+getShadow\([^;]+);/,
                  `float _dirSh = $2;
                   #if UNROLLED_LOOP_INDEX == 0
                     gKeyShadow = _dirSh;
                   #endif
                   $1_dirSh;`
                );
                const normalMapsPatched = THREE.ShaderChunk.normal_fragment_maps.replace(
                  "mapN.xy *= normalScale;",
                  `mapN.xy *= normalScale;
                   // Reuse cached pore, makeup, scar & cyberware samples from map_fragment!
                   float detMask = clamp(uSkinDetail, 0.0, 1.8) * (1.0 - clamp(gCyberMask, 0.0, 1.0));
                   vec2 skinMicroN = (gPoreMid * (0.21 * gPoreZone) + gPoreFine * (0.17 * gPoreZone)) * (1.0 - gLipMask * 0.90);
                   if (gLipMask > 0.01) {
                     // Delicate vertical/organic lip micro-creases (breaks up specular cleanly like real lips!)
                     vec2 lipGrainN = texture2D(uMicroPoreMap, vec2(vNormalMapUv.x * 18.0, vNormalMapUv.y * 4.0)).xy * 2.0 - 1.0;
                     skinMicroN.x += lipGrainN.x * gLipMask * 0.18;
                     skinMicroN.y += lipGrainN.y * gLipMask * 0.04;
                   }
                   mapN.xy += skinMicroN * detMask;
                   // Dynamic Expression Tension Wrinkles + Mature Age Wrinkles (uniform-guarded zero-cost skip when neutral!)
                   float tensMask = 0.0;
                   if (dot(uTension, vec3(1.0)) > 0.005) {
                     tensMask = dot(texture2D(uTensionMap, vNormalMapUv).rgb, uTension);
                   }
                   float totalWrinkle = max(uAge * 1.25, tensMask * 0.95);
                   if (totalWrinkle > 0.008) {
                     vec2 wrN = texture2D(uWrinkleMap, vNormalMapUv).xy * 2.0 - 1.0;
                     mapN.xy += wrN * totalWrinkle;
                   }
                   // Derive crisp recessed groove normals directly from uScarsMap & uCyberMap (keeps <= 15 texture units!)
                   if (gScarMask > 0.01 && uScarIntensity > 0.01) {
                     float scDx = dot(texture2D(uScarsMap, vNormalMapUv + vec2(0.0008, 0.0)).rgb, uScarWeights) - gScarMask;
                     float scDy = dot(texture2D(uScarsMap, vNormalMapUv + vec2(0.0, 0.0008)).rgb, uScarWeights) - gScarMask;
                     mapN.xy += vec2(scDx, scDy) * clamp(uScarIntensity * 2.2, 0.0, 2.4);
                   }
                   if (gCyberMask > 0.01) {
                     float cyDx = dot(texture2D(uCyberMap, vNormalMapUv + vec2(0.0007, 0.0)).rgb, uCyberWeights) - gCyberMask;
                     float cyDy = dot(texture2D(uCyberMap, vNormalMapUv + vec2(0.0, 0.0007)).rgb, uCyberWeights) - gCyberMask;
                     mapN.xy += vec2(cyDx, cyDy) * 2.6;
                   }
                   mapN = normalize(mapN);`
                );
                shader.fragmentShader = shader.fragmentShader
                  .replace(
                    "#include <normalmap_pars_fragment>",
                    `#include <normalmap_pars_fragment>
                     uniform float uAge;
                     uniform sampler2D uWrinkleMap;
                     uniform sampler2D uTensionMap;
                     uniform sampler2D uMicroPoreMap;
                     uniform sampler2D uMakeupMap;
                     uniform sampler2D uDetailsMap;
                     uniform sampler2D uHairRootMap;
                     uniform vec4 uHairRootSel;
                     uniform vec3 uHairRootColor;
                     uniform sampler2D uScarsMap;
                     uniform sampler2D uTattoosMap;
                     uniform sampler2D uCyberMap;
                     uniform vec3 uLipColor;
                     uniform float uLipAmount;
                     uniform vec3 uBlushColor;
                     uniform float uBlushAmount;
                     uniform vec3 uShadowColor;
                     uniform float uShadowAmount;
                     uniform vec3 uLinerColor;
                     uniform float uLinerAmount;
                     uniform float uFreckles;
                     uniform vec3 uScarWeights;
                     uniform float uScarIntensity;
                     uniform float uScarFreshness;
                     uniform vec3 uTattooWeights;
                     uniform vec3 uTattooColor;
                     uniform float uTattooOpacity;
                     uniform vec3 uCyberWeights;
                     uniform vec3 uCyberMetalColor;
                     uniform vec3 uCyberGlowColor;
                     uniform float uCyberGlowStrength;
                     uniform float uScanY;
                     uniform float uScanIntensity;
                     uniform vec3 uScanColor;
                     uniform vec3 uTension;
                     uniform float uDynamicFlush;
                     uniform float uSSS;
                     uniform float uSkinDetail;
                     uniform float uMasculine;
                     varying float vWorldY;
                     varying vec3 vHeadPos;
                     float gKeyShadow;
                     float gSkinPoreDepth;
                     float gSkinOilMottle;
                     float gPoreZone;
                     vec2  gPoreMid;
                     vec2  gPoreFine;
                     vec3  gMkMask;
                     float gLipMask;
                     float gStomionMask;
                     float gScarMask;
                     float gCyberMask;
                     float gThinNose;
                     float gTZone;
                     float skinHash3(vec3 p) {
                       p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
                       p *= 17.0;
                       return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
                     }
                     float skinNoise3(vec3 x) {
                       vec3 i = floor(x);
                       vec3 f = fract(x);
                       f = f * f * (3.0 - 2.0 * f);
                       return mix(
                         mix(mix(skinHash3(i + vec3(0,0,0)), skinHash3(i + vec3(1,0,0)), f.x),
                             mix(skinHash3(i + vec3(0,1,0)), skinHash3(i + vec3(1,1,0)), f.x), f.y),
                         mix(mix(skinHash3(i + vec3(0,0,1)), skinHash3(i + vec3(1,0,1)), f.x),
                             mix(skinHash3(i + vec3(0,1,1)), skinHash3(i + vec3(1,1,1)), f.x), f.y), f.z
                       );
                     }`
                  )
                  .replace(
                    "#include <map_fragment>",
                    `#include <map_fragment>
                     gKeyShadow = 1.0;
                     gSkinPoreDepth = 0.0;
                     gSkinOilMottle = 0.0;
                     gPoreZone = 0.42;
                     gPoreMid = vec2(0.0);
                     gPoreFine = vec2(0.0);
                     gMkMask = vec3(0.0);
                     gLipMask = 0.0;
                     gStomionMask = 0.0;
                     gScarMask = 0.0;
                     gCyberMask = 0.0;
                     gThinNose = 0.0;
                     gTZone = 0.0;
                     #ifdef USE_MAP
                       // Sample Makeup mask ONCE and derive lip mask early so facial pores never roughen/darken smooth lips!
                       gMkMask  = texture2D(uMakeupMap, vMapUv).rgb;
                       gLipMask = gMkMask.r * step(0.50, vMapUv.y);
                       float mkLiner = gMkMask.r * step(vMapUv.y, 0.50);
                       float mkBlush = gMkMask.g;
                       float mkShad  = gMkMask.b;

                       // 0. Subtle Organic Living Chromophores (Hemoglobin/Melanin) + Single-Pass Multi-Scale Pore Cache!
                       {
                         float detS = clamp(uSkinDetail, 0.0, 1.8);
                         float nMacro = skinNoise3(vHeadPos * 24.0) - 0.5;
                         float nMed   = skinNoise3(vHeadPos * 68.0 + vec3(4.1, 1.7, 2.9)) - 0.5;
                         float mHemo  = (nMacro * 0.66 + nMed * 0.34) * detS;
                         float mMelan = (nMacro * 0.45 - nMed * 0.55) * detS;
                         gSkinOilMottle = (nMacro * 0.60 + nMed * 0.40);

                         float axA = abs(vHeadPos.x);
                         float frA = smoothstep(0.015, 0.068, vHeadPos.z);
                         float gNose = exp(-0.5 * ((axA / 0.017) * (axA / 0.017) + ((vHeadPos.y + 0.008) / 0.022) * ((vHeadPos.y + 0.008) / 0.022))) * frA;
                         float gCheek = exp(-0.5 * (((axA - 0.028) / 0.019) * ((axA - 0.028) / 0.019) + ((vHeadPos.y + 0.012) / 0.020) * ((vHeadPos.y + 0.012) / 0.020))) * frA;
                         float gChin = exp(-0.5 * ((axA / 0.022) * (axA / 0.022) + ((vHeadPos.y + 0.068) / 0.015) * ((vHeadPos.y + 0.068) / 0.015))) * frA;
                         gPoreZone = clamp(0.42 + 0.85 * gNose + 0.65 * gCheek + 0.55 * gChin, 0.35, 1.35);
                         gThinNose = gNose * smoothstep(0.066, 0.088, vHeadPos.z);
                         float tFore = exp(-0.5 * ((axA / 0.028) * (axA / 0.028) + ((vHeadPos.y - 0.062) / 0.018) * ((vHeadPos.y - 0.062) / 0.018))) * frA;
                         float tCheekHi = exp(-0.5 * (((axA - 0.042) / 0.016) * ((axA - 0.042) / 0.016) + ((vHeadPos.y - 0.004) / 0.012) * ((vHeadPos.y - 0.004) / 0.012))) * frA;
                         gTZone = clamp(gNose * 0.90 + 0.45 * tFore + 0.38 * gChin + 0.32 * tCheekHi, 0.0, 1.0);

                         // Sample uMicroPoreMap ONCE per scale & share directly with normal_fragment_maps!
                         vec2 uvRot1 = vec2(vMapUv.x * 0.80 - vMapUv.y * 0.60, vMapUv.x * 0.60 + vMapUv.y * 0.80);
                         vec2 uvRot2 = vec2(vMapUv.x * 0.52 + vMapUv.y * 0.85, -vMapUv.x * 0.85 + vMapUv.y * 0.52);
                         gPoreMid  = texture2D(uMicroPoreMap, uvRot1 * 8.5 + vec2(0.37, 0.19)).xy * 2.0 - 1.0;
                         gPoreFine = texture2D(uMicroPoreMap, uvRot2 * 17.5 + vec2(0.11, 0.63)).xy * 2.0 - 1.0;
                         gSkinPoreDepth = clamp((length(gPoreMid) * 0.72 + length(gPoreFine) * 0.68) * 1.10, 0.0, 1.0) * (gPoreZone * 0.85) * (1.0 - gLipMask * 0.92);

                         // Refined living vascular (hemoglobin) + melanin chromophores + natural 3-zone facial color temperature!
                         diffuseColor.rgb *= vec3(
                           1.0 + mHemo * 0.068 - mMelan * 0.032,
                           1.0 - mHemo * 0.028 - mMelan * 0.038,
                           1.0 - mHemo * 0.044 - mMelan * 0.048
                         );
                         diffuseColor.rgb *= (1.0 - gSkinPoreDepth * 0.064 * detS);

                         // Natural 3-zone portrait facial color temperature (warm golden forehead, rosy mid-face hemoglobin, cooler under-jaw)
                         float zoneFore = smoothstep(0.038, 0.078, vHeadPos.y) * frA * detS;
                         float zoneMid  = clamp(gNose * 0.65 + gCheek * 0.45 + gChin * 0.25, 0.0, 1.0) * detS * mix(1.0, 0.72, clamp(uMasculine, 0.0, 1.0));
                         float zoneJaw  = smoothstep(-0.045, -0.088, vHeadPos.y) * smoothstep(-0.145, -0.095, vHeadPos.y) * frA * detS;
                         diffuseColor.rgb *= mix(vec3(1.0), vec3(1.016, 1.006, 0.984), clamp(zoneFore * 0.55, 0.0, 0.55));
                         diffuseColor.rgb *= mix(vec3(1.0), vec3(1.038, 0.962, 0.950), clamp(zoneMid * 0.48, 0.0, 0.48));
                         diffuseColor.rgb *= mix(vec3(1.0), vec3(0.984, 0.990, 1.008), clamp(zoneJaw * 0.35, 0.0, 0.35));

                         // Subtle Anatomical Subdermal Color Zones & Hemoglobin-Shifted Micro-Cavity AO
                         float alarCap = exp(-0.5 * (((axA - 0.011) / 0.008) * ((axA - 0.011) / 0.008) + ((vHeadPos.y + 0.012) / 0.007) * ((vHeadPos.y + 0.012) / 0.007))) * frA * detS;
                         diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 0.90, 0.88), clamp(alarCap * 0.24, 0.0, 0.24));
                         float ueThin = exp(-0.5 * (((axA - 0.028) / 0.014) * ((axA - 0.028) / 0.014) + ((vHeadPos.y - 0.011) / 0.0055) * ((vHeadPos.y - 0.011) / 0.0055))) * frA * detS;
                         diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.96, 0.95, 0.99), clamp(ueThin * 0.14, 0.0, 0.14));

                         float nx1 = (axA - 0.0062) / 0.0055; float ny1 = (vHeadPos.y + 0.0168) / 0.0045;
                         float aoNostril = exp(-0.5 * (nx1 * nx1 + ny1 * ny1)) * smoothstep(0.072, 0.090, vHeadPos.z) * 0.28;
                         float ex1 = (axA - 0.029) / 0.0145; float ey1 = (vHeadPos.y - 0.031) / 0.0062;
                         float aoOrbit = exp(-0.5 * (ex1 * ex1 + ey1 * ey1)) * frA * 0.18;
                         float px1 = axA / 0.0045; float py1 = (vHeadPos.y + 0.0255) / 0.0055;
                         float aoPhiltrum = exp(-0.5 * (px1 * px1 + py1 * py1)) * frA * 0.06;
                         float lx1 = (axA - 0.0235) / 0.0055; float ly1 = (vHeadPos.y + 0.0435) / 0.0048;
                         float aoMouthC = exp(-0.5 * (lx1 * lx1 + ly1 * ly1)) * frA * 0.14;
                         float mx1 = axA / 0.016; float my1 = (vHeadPos.y + 0.055) / 0.0055;
                         float aoMento = exp(-0.5 * (mx1 * mx1 + my1 * my1)) * frA * 0.09;
                         float aoSubChin = smoothstep(-0.074, -0.098, vHeadPos.y) * smoothstep(-0.128, -0.098, vHeadPos.y) * smoothstep(0.010, 0.055, vHeadPos.z) * 0.16;
                         float jx1 = axA / 0.014; float jy1 = (vHeadPos.y + 0.150) / 0.0095;
                         float aoJugular = exp(-0.5 * (jx1 * jx1 + jy1 * jy1)) * smoothstep(-0.005, 0.025, vHeadPos.z) * 0.15;
                         float sx1 = (axA - 0.056) / 0.024; float sy1 = (vHeadPos.y + 0.141) / 0.0085;
                         float aoSupraclav = exp(-0.5 * (sx1 * sx1 + sy1 * sy1)) * smoothstep(-0.020, 0.018, vHeadPos.z) * 0.12;
                         float hasHairRoots = step(0.5, dot(uHairRootSel, vec4(1.0)));
                         float baldCrown = smoothstep(0.055, 0.118, vHeadPos.y) * (1.0 - hasHairRoots);
                         gTZone = clamp(gTZone + baldCrown * 0.58, 0.0, 1.0);
                         float aoHairline = smoothstep(0.078, 0.114, vHeadPos.y) * 0.14 * hasHairRoots;
                         float cavAO = clamp(1.0 - (aoNostril + aoOrbit + aoPhiltrum + aoMouthC + aoMento + aoSubChin + aoJugular + aoSupraclav + aoHairline), 0.45, 1.0);
                         vec3 aoRGB = vec3(pow(cavAO, 0.72), pow(cavAO, 1.15), pow(cavAO, 1.44));
                         diffuseColor.rgb *= aoRGB;
                       }

                       // 0b. Painted hair roots: the scalp under the hair cards and the last few millimetres in
                       //     front of them carry root stipple in the hair's own colour (soft hairline, no bare scalp)
                       if (dot(uHairRootSel, vec4(1.0)) > 0.5) {
                         vec4 hairRootMask = texture2D(uHairRootMap, vMapUv);
                         hairRootMask.a = (1.0 - hairRootMask.a) * 2.0; // the fourth style is stored as 1 - mask / 2
                         float hairRoot = dot(hairRootMask, uHairRootSel);
                         if (hairRoot > 0.01) {
                           // Fine streaks along the growth direction, so roots seen between strands read as hair
                           float hrX = vMapUv.x * 1500.0 + vMapUv.y * 41.0;
                           float hrI = floor(hrX);
                           float hrF = fract(hrX);
                           hrF = hrF * hrF * (3.0 - 2.0 * hrF);
                           float hrStreak = mix(fract(sin(hrI * 127.1) * 43758.5453), fract(sin((hrI + 1.0) * 127.1) * 43758.5453), hrF);
                           hrStreak = mix(0.5, hrStreak, clamp(1.4 - fwidth(hrX) * 1.2, 0.0, 1.0));
                           diffuseColor.rgb = mix(diffuseColor.rgb, uHairRootColor * mix(0.50, 1.0, hrStreak), clamp(hairRoot, 0.0, 1.0) * 0.80);
                         }
                       }

                       // 1. Natural Skin Details: Freckles (uniform-guarded: 0 texture taps when freckles == 0!)
                       if (uFreckles > 0.01) {
                         float frM = texture2D(uDetailsMap, vMapUv).r;
                         if (frM > 0.01) {
                           vec3 frCol = diffuseColor.rgb * vec3(0.46, 0.30, 0.20);
                           diffuseColor.rgb = mix(diffuseColor.rgb, frCol, clamp(frM * uFreckles * 0.72, 0.0, 0.78));
                         }
                       }

                       // 2. Real-Time Makeup (Blush, Eyeshadow, Winged Eyeliner, Lipstick)
                       float mascSkin = clamp(uMasculine, 0.0, 1.0);
                       if (uDynamicFlush > 0.005 && mkBlush > 0.01) {
                         float flAmt = mix(0.42, 0.22, mascSkin);
                         diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.10, 0.86, 0.84), clamp(mkBlush * uDynamicFlush * flAmt, 0.0, 0.35));
                       }
                       if (uBlushAmount > 0.005 && mkBlush > 0.005) {
                         float bw = clamp(mkBlush * uBlushAmount * 0.72, 0.0, 0.78);
                         vec3 blushPigment = mix(uBlushColor, diffuseColor.rgb * uBlushColor * 1.55, 0.45);
                         diffuseColor.rgb = mix(diffuseColor.rgb, blushPigment, bw);
                       }
                       if (uShadowAmount > 0.005 && mkShad > 0.005) {
                         float sw = clamp(mkShad * uShadowAmount * 0.84, 0.0, 0.90);
                         diffuseColor.rgb = mix(diffuseColor.rgb, uShadowColor, sw);
                       }
                       if (uLinerAmount > 0.005 && mkLiner > 0.005) {
                         float lw = clamp(mkLiner * uLinerAmount * 0.96, 0.0, 0.96);
                         diffuseColor.rgb = mix(diffuseColor.rgb, uLinerColor, lw);
                       }
                       if (gLipMask > 0.01) {
                         float stomSh = exp(-0.5 * pow((vHeadPos.y + 0.0365) / 0.0019, 2.0));
                         gStomionMask = stomSh * gLipMask;
                         float upperLipShade = smoothstep(-0.0365, -0.0315, vHeadPos.y) * 0.11;
                         float lipGrainCol = gPoreFine.x * 0.045;
                         // Living vascular vermilion depth + natural stomion parting line & vertical lip crease variation!
                         vec3 bareWarm = mix(vec3(1.03, 0.94, 0.93), vec3(1.01, 0.97, 0.96), mascSkin);
                         vec3 bareRichLip = diffuseColor.rgb * bareWarm * (1.0 + lipGrainCol - 0.22 * stomSh - upperLipShade);
                         diffuseColor.rgb = mix(diffuseColor.rgb, bareRichLip, clamp(gLipMask * 0.88, 0.0, 0.88));
                         if (uLipAmount > 0.005) {
                           // Feathered translucent lip stain / sheer lipstick that keeps natural lip depth & luminance variation
                           float lipW = clamp(gLipMask * uLipAmount * 0.72, 0.0, 0.80);
                           float lipLum = clamp(dot(diffuseColor.rgb, vec3(0.35, 0.45, 0.20)), 0.12, 1.0);
                           vec3 stainedLip = mix(uLipColor, uLipColor * (0.68 + 0.65 * lipLum), 0.55) * (1.0 + lipGrainCol * 0.5 - 0.18 * stomSh - upperLipShade * 0.6);
                           diffuseColor.rgb = mix(diffuseColor.rgb, stainedLip, lipW);
                         }
                       }

                       // 3. Facial Tattoos (uniform-guarded: 0 taps when none!)
                       if (dot(uTattooWeights, vec3(1.0)) > 0.005 && uTattooOpacity > 0.01) {
                         float tatM = clamp(dot(texture2D(uTattoosMap, vMapUv).rgb, uTattooWeights), 0.0, 1.0);
                         if (tatM > 0.01) {
                           vec3 subSkinInk = mix(uTattooColor, diffuseColor.rgb * uTattooColor * 1.35, 0.25);
                           diffuseColor.rgb = mix(diffuseColor.rgb, subSkinInk, clamp(tatM * uTattooOpacity * 0.90, 0.0, 0.92));
                         }
                       }

                       // 4. Facial Scars (uniform-guarded & cached in gScarMask: 0 taps when none!)
                       if (dot(uScarWeights, vec3(1.0)) > 0.005 && uScarIntensity > 0.01) {
                         gScarMask = clamp(dot(texture2D(uScarsMap, vMapUv).rgb, uScarWeights), 0.0, 1.0);
                         if (gScarMask > 0.01) {
                           vec3 healedCol = mix(diffuseColor.rgb * 1.18, vec3(0.76, 0.62, 0.56), 0.40);
                           vec3 freshCol  = vec3(0.42, 0.11, 0.10);
                           vec3 scarCol   = mix(healedCol, freshCol, uScarFreshness);
                           diffuseColor.rgb = mix(diffuseColor.rgb, scarCol, clamp(gScarMask * uScarIntensity * 0.82, 0.0, 0.88));
                         }
                       }

                       // 5. Cyberpunk Metallic Cyberware Seams (uniform-guarded & cached in gCyberMask: 0 taps when none!)
                       if (dot(uCyberWeights, vec3(1.0)) > 0.005) {
                         gCyberMask = clamp(dot(texture2D(uCyberMap, vMapUv).rgb, uCyberWeights), 0.0, 1.0);
                         if (gCyberMask > 0.01) {
                           diffuseColor.rgb = mix(diffuseColor.rgb, uCyberMetalColor, clamp(gCyberMask * 0.94, 0.0, 0.96));
                         }
                       }

                       // 6. Dynamic Aging Crevice AO
                       if (uAge > 0.005) {
                         float wCrev = clamp((1.0 - texture2D(uWrinkleMap, vMapUv).a) / 0.80, 0.0, 1.0);
                         float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
                         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum) * vec3(1.02, 0.99, 0.96), uAge * 0.14);
                         diffuseColor.rgb *= (1.0 - wCrev * uAge * 0.34);
                       }
                     #endif`
                  )
                  .replace(
                    "#include <roughnessmap_fragment>",
                    `#include <roughnessmap_fragment>
                     // Physically Calibrated Human Epidermis Roughness (driven by 2K roughnessMap + T-zone & micro-pores!)
                     {
                       float baseSkinR = clamp(roughnessFactor * 0.56 + 0.14, 0.39, 0.56);
                       roughnessFactor = mix(baseSkinR, 0.30, gTZone * 0.68);
                       float detR = clamp(uSkinDetail, 0.0, 1.8);
                       roughnessFactor = clamp(roughnessFactor + (gSkinOilMottle * 0.10 + gSkinPoreDepth * 0.13) * detR, 0.28, 0.66);
                     }
                     #ifdef USE_MAP
                       if (gLipMask > 0.03) {
                         float lipGrainR = gPoreFine.y * 0.045;
                         float bareLipR = mix(0.33, 0.45, clamp(uMasculine, 0.0, 1.0));
                         float baseLipRough = mix(bareLipR, 0.24, clamp(uLipAmount, 0.0, 1.0)) + lipGrainR + gStomionMask * 0.26;
                         roughnessFactor = mix(roughnessFactor, clamp(baseLipRough, 0.22, 0.64), clamp(gLipMask * 0.92, 0.0, 0.92));
                       }
                       if (uShadowAmount > 0.01 && gMkMask.b > 0.05) {
                         roughnessFactor = mix(roughnessFactor, 0.40, clamp(gMkMask.b * uShadowAmount * 0.55, 0.0, 0.55));
                       }
                       if (gScarMask > 0.02 && uScarIntensity > 0.01) {
                         roughnessFactor = mix(roughnessFactor, 0.32, clamp(gScarMask * uScarIntensity * 0.72, 0.0, 0.75));
                       }
                       if (gCyberMask > 0.02) {
                         roughnessFactor = mix(roughnessFactor, 0.18, clamp(gCyberMask * 0.95, 0.0, 0.95));
                       }
                     #endif`
                  )
                  .replace(
                    "#include <metalnessmap_fragment>",
                    `#include <metalnessmap_fragment>
                     #ifdef USE_MAP
                       if (gCyberMask > 0.02) {
                         metalnessFactor = mix(metalnessFactor, 0.92, clamp(gCyberMask * 0.96, 0.0, 0.96));
                       }
                     #endif`
                  )
                  .replace(
                    "#include <lights_fragment_begin>",
                    lightsBeginPatched
                  )
                  .replace(
                    "#include <lights_fragment_end>",
                    `#include <lights_fragment_end>
                     // Shadow-Aware Pre-Integrated RGB Skin Subsurface Scattering + Dual-Lobe Epidermis Specular!
                     #if NUM_DIR_LIGHTS > 0
                     {
                       float skinWeight = (1.0 - metalnessFactor) * clamp(uSSS, 0.0, 1.5);
                       if (skinWeight > 0.01) {
                         // 1. Dual-Normal dermal scatter: red light softens over smooth vertex normal, blue & specular keep pores!
                         vec3 N_sss = normalize(mix(normal, skinGeoN, 0.78));
                         vec3 V = geometryViewDir;
                         float shVis = clamp(gKeyShadow, 0.0, 1.0);
                         // Allow ~28% warm dermal bleed into cast shadows + warm hemoglobin penumbra edge!
                         float sssShadow = mix(0.28, 1.0, shVis);
                         float shPenumbra = 4.0 * shVis * (1.0 - shVis);

                         // 2. Subtle Anatomical Thinness (nose wings & eyelids)
                         float axH = abs(vHeadPos.x);
                         float frontH = smoothstep(0.025, 0.068, vHeadPos.z);
                         float ex = (axH - 0.030) / 0.014; float ey = (vHeadPos.y - 0.023) / 0.009;
                         float thinLids = exp(-0.5 * (ex * ex + ey * ey)) * frontH;
                         float thinness = clamp(0.20 + 0.42 * gThinNose + 0.22 * thinLids, 0.20, 0.72);

                         // Calibrate oxygenated hemoglobin scatter hue cleanly across fair -> deep skin tones
                         float skinLum = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.04);
                         float sqrtLum = sqrt(skinLum);
                         vec3 sssAlbedo = mix(diffuseColor.rgb, vec3(0.95, 0.25, 0.10) * sqrtLum, 0.52);
                         vec3 sssDeep   = vec3(0.90, 0.20, 0.08) * (0.25 + 0.75 * sqrtLum);

                         // 3. Sculpted Pre-Integrated Chromatic Terminator Wrap (rich warm red-orange dermal scatter!)
                         vec3 L_key = directionalLights[0].direction;
                         vec3 C_key = directionalLights[0].color;
                         vec3 Ci = C_key * RECIPROCAL_PI;
                         float ndl_g = dot(N_sss, L_key);
                         float ndl_n = max(dot(normal, L_key), 0.0);
                         vec3 wrapRGB = vec3(
                           clamp((ndl_g + 0.42) / 1.42, 0.0, 1.0),
                           clamp((ndl_g + 0.16) / 1.16, 0.0, 1.0),
                           clamp((ndl_g + 0.05) / 1.05, 0.0, 1.0)
                         );
                         vec3 scatterDiff = max(wrapRGB - vec3(ndl_n), vec3(0.0));
                         float tb = (ndl_g - 0.01) / 0.27;
                         float termBand = exp(-0.5 * tb * tb);
                         vec3 sssAccum = Ci * (
                           sssShadow * (
                             sssAlbedo * scatterDiff * (0.58 + 0.26 * thinness)
                             + sssDeep * (termBand * 0.17 * (0.55 + 0.45 * thinness))
                           )
                           + sssDeep * (shPenumbra * max(ndl_g, 0.0) * 0.22)
                         );

                         // Subtle backlit nose-wing translucency from studio rim lights!
                         #if NUM_DIR_LIGHTS > 3
                         {
                           float backNose = clamp(dot(V, -normalize(directionalLights[3].direction + N_sss * 0.35)), 0.0, 1.0);
                           sssAccum += directionalLights[3].color * RECIPROCAL_PI * sssDeep * (pow(backNose, 2.5) * gThinNose * 0.32);
                         }
                         #endif

                         reflectedLight.directDiffuse = reflectedLight.directDiffuse * mix(1.0, 0.88, clamp(skinWeight * 0.68, 0.0, 0.70))
                           + sssAccum * skinWeight;

                         // 4. Shadowed Vellus Peach-Fuzz + Photographic Dual-Lobe Lipid Specular + Rim Kiss!
                         float ndv = clamp(dot(normal, V), 0.0, 0.9999);
                         float fres3 = pow(1.0 - ndv, 3.0);
                         float peachFuzz = fres3 * (0.22 + 0.78 * clamp((ndl_g + 0.35) / 1.35, 0.0, 1.0)) * mix(0.22, 1.0, shVis);
                         reflectedLight.directDiffuse += Ci * diffuseColor.rgb * vec3(1.05, 0.96, 0.91) * (peachFuzz * 0.15 * (1.0 - metalnessFactor));

                         #if NUM_DIR_LIGHTS > 3
                         {
                           float rimVellus = fres3 * smoothstep(0.02, 0.78, dot(N_sss, directionalLights[3].direction));
                           reflectedLight.directDiffuse += directionalLights[3].color * RECIPROCAL_PI * diffuseColor.rgb * vec3(1.05, 0.97, 0.93) * (rimVellus * 0.11 * (1.0 - metalnessFactor));
                         }
                         #endif
                         #if NUM_DIR_LIGHTS > 4
                         {
                           float rimVellusL = fres3 * smoothstep(0.02, 0.78, dot(N_sss, directionalLights[4].direction));
                           reflectedLight.directDiffuse += directionalLights[4].color * RECIPROCAL_PI * diffuseColor.rgb * vec3(1.06, 0.95, 0.89) * (rimVellusL * 0.09 * (1.0 - metalnessFactor));
                         }
                         #endif

                         // Dual-lobe human epidermis specular: broad soft satin sheen + crisp pore-broken sebum/lip catchlights!
                         float detSpec = clamp(uSkinDetail, 0.0, 1.6);
                         float poreSpecBreak = clamp(1.0 - gSkinPoreDepth * 0.48 * detSpec, 0.44, 1.0);
                         vec3 H_lip = normalize(L_key + V);
                         float ndl_k = max(dot(normal, L_key), 0.0);
                         float ndh_k = max(dot(normal, H_lip), 0.0);
                         float oilMod = 0.50 + 0.50 * clamp(0.5 - gSkinOilMottle, 0.0, 1.0);
                         float fresSpec = 0.42 + 0.58 * pow(1.0 - max(dot(H_lip, V), 0.0), 4.0);
                         float stomSpecAtten = 1.0 - clamp(gStomionMask * 0.92, 0.0, 0.92);
                         float broadSheen = pow(ndh_k, 20.0) * (0.016 + 0.018 * gTZone);
                         float tightLipid = pow(ndh_k, 82.0) * (0.036 + 0.058 * gTZone + 0.095 * gThinNose + 0.088 * gLipMask * (0.45 + 0.55 * uLipAmount));
                         reflectedLight.directSpecular = reflectedLight.directSpecular * (poreSpecBreak * 0.92 * stomSpecAtten)
                           + C_key * ((broadSheen + tightLipid) * fresSpec * ndl_k * shVis * poreSpecBreak * oilMod * stomSpecAtten * (1.0 - metalnessFactor));
                         reflectedLight.indirectSpecular *= poreSpecBreak * 0.86 * mix(0.45, 1.0, stomSpecAtten);
                         reflectedLight.directDiffuse *= (1.0 - gSkinPoreDepth * 0.048 * detSpec);
                       }
                     }
                     #endif`
                  )
                  .replace(
                    "#include <emissivemap_fragment>",
                    `#include <emissivemap_fragment>
                     #ifdef USE_MAP
                       if (uCyberGlowStrength > 0.01 && gCyberMask > 0.05) {
                         totalEmissiveRadiance += uCyberGlowColor * pow(gCyberMask, 1.4) * uCyberGlowStrength * 0.85;
                       }
                       // Subtle, refined World-Space Contour Shimmer during Randomize / Archetype transitions!
                       if (uScanIntensity > 0.005) {
                         float dY = vWorldY - uScanY;
                         float bm = dY / 0.0075;
                         float beam = exp(-0.5 * bm * bm);
                         float trail = smoothstep(0.065, 0.0, dY) * step(0.0, dY) * 0.12;
                         totalEmissiveRadiance += uScanColor * (beam * 0.42 + trail) * uScanIntensity;
                       }
                     #endif`
                  )
                  .replace(
                    "#include <normal_fragment_maps>",
                    `vec3 skinGeoN = normal;\n${normalMapsPatched}`
                  );
              };
              m.needsUpdate = true;
            } else if (m.name && m.name.includes("Ear") && !m.userData._earSSSPatched) {
              // Dedicated Thin-Cartilage Ear Subsurface Scattering & Warm Ruby Backlit Translucency!
              m.userData._earSSSPatched = true;
              const earU = { uSSS: { value: this.sssStrength } };
              this.earSSSUniforms.push(earU);
              m.customProgramCacheKey = () => "avatar_ear_sss_v5";
              m.onBeforeCompile = (shader) => {
                shader.uniforms.uSSS = earU.uSSS;
                shader.fragmentShader = shader.fragmentShader
                  .replace(
                    "#include <common>",
                    `#include <common>
                     uniform float uSSS;`
                  )
                  .replace(
                    "#include <normal_fragment_maps>",
                    `vec3 earGeoN = normal;
                     #include <normal_fragment_maps>`
                  )
                  .replace(
                    "#include <lights_fragment_end>",
                    `#include <lights_fragment_end>
                     #if NUM_DIR_LIGHTS > 0
                     {
                       float sw = clamp(uSSS, 0.0, 1.5);
                       if (sw > 0.01) {
                         vec3 N_ear = normalize(mix(normal, earGeoN, 0.72));
                         float earLum = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.04);
                         vec3 earGlow = vec3(1.0, 0.22, 0.09) * (0.35 + 0.65 * sqrt(earLum));
                         vec3 earAccum = vec3(0.0);
                         {
                           vec3 Li = directionalLights[0].direction;
                           vec3 Ci = directionalLights[0].color * RECIPROCAL_PI;
                           float ndl = dot(N_ear, Li);
                           vec3 wrapRGB = vec3(clamp((ndl + 0.82) / 1.82, 0.0, 1.0), clamp((ndl + 0.34) / 1.34, 0.0, 1.0), clamp((ndl + 0.08) / 1.08, 0.0, 1.0));
                           float bE = clamp(dot(geometryViewDir, -normalize(Li + N_ear * 0.36)), 0.0001, 1.0);
                           earAccum += Ci * (diffuseColor.rgb * max(wrapRGB - vec3(max(dot(normal, Li), 0.0)), vec3(0.0)) * 0.92 + earGlow * pow(bE, 2.0) * 1.15);
                         }
                         #if NUM_DIR_LIGHTS > 3
                         {
                           vec3 Li = directionalLights[3].direction;
                           vec3 Ci = directionalLights[3].color * RECIPROCAL_PI;
                           float bE = clamp(dot(geometryViewDir, -normalize(Li + N_ear * 0.36)), 0.0001, 1.0);
                           earAccum += Ci * earGlow * (pow(bE, 2.0) * 1.45);
                         }
                         #endif
                         #if NUM_DIR_LIGHTS > 4
                         {
                           vec3 Li = directionalLights[4].direction;
                           vec3 Ci = directionalLights[4].color * RECIPROCAL_PI;
                           float bE = clamp(dot(geometryViewDir, -normalize(Li + N_ear * 0.36)), 0.0001, 1.0);
                           earAccum += Ci * earGlow * (pow(bE, 2.0) * 1.35);
                         }
                         #endif
                         reflectedLight.directDiffuse = reflectedLight.directDiffuse * mix(1.0, 0.85, clamp(sw * 0.75, 0.0, 0.85))
                           + earAccum * sw;
                       }
                     }
                     #endif`
                  );
              };
              m.needsUpdate = true;
            }
          });
        }
      }
      if (obj.isBone) {
        this.bones[obj.name] = obj;
        this.boneRest[obj.name] = obj.quaternion.clone();
      }
    });

    // Capture rest Head/Neck/Chest transforms for exact gravity-pendulum, rotational inertia & body collision!
    this.avatarRoot.updateMatrixWorld(true);
    if (this.bones.Head) {
      const qRest = new THREE.Quaternion();
      this.bones.Head.getWorldQuaternion(qRest);
      this.hairPhysics.headRestInv = qRest.clone().invert();
      const rootInv = this.avatarRoot.matrixWorld.clone().invert();
      this.hairPhysics.headRestLocalInv.copy(rootInv).multiply(this.bones.Head.matrixWorld).invert();
      if (this.bones.Neck) {
        this.hairPhysics.neckRestLocal.copy(rootInv).multiply(this.bones.Neck.matrixWorld);
      } else {
        this.hairPhysics.neckRestLocal.identity();
      }
      if (this.bones.Chest) {
        this.hairPhysics.chestRestLocal.copy(rootInv).multiply(this.bones.Chest.matrixWorld);
      } else {
        this.hairPhysics.chestRestLocal.identity();
      }
      this.hairPhysics.headToNeck.identity();
      this.hairPhysics.neckToHead.identity();
      this.hairPhysics.headToBody.identity();
      this.hairPhysics.bodyToHead.identity();
      this.hairPhysics.qPrev.identity();
      this.hairPhysics.initialized = true;
    }

    // Detect preset's initial morph_masculine weight (e.g. 1.0 in avatar_masculine.glb) & sync uMasculine!
    let initMasc = 0.0;
    const headMeshInit = this.morphMeshes.find((m) => m.name && m.name.includes("Avatar_Head")) || this.morphMeshes[0];
    if (headMeshInit && headMeshInit.morphTargetDictionary && headMeshInit.morphTargetInfluences) {
      const mIdx = headMeshInit.morphTargetDictionary.morph_masculine;
      if (mIdx !== undefined) {
        initMasc = THREE.MathUtils.clamp(headMeshInit.morphTargetInfluences[mIdx] || 0, 0, 1);
      }
    }
    this.appearanceWeights.morph_masculine = initMasc;
    this.currentAppearanceWeights.morph_masculine = initMasc;
    for (const u of this.skinDetailUniforms) {
      if (u.uMasculine) u.uMasculine.value = initMasc;
    }

    // Beard & stubble get real bristle height: shell layers stacked over each beard mesh. They join the
    // same style group (shown / hidden together) and colour list (tinted together) as their source.
    for (const meshName of Object.values(BEARD_STYLE_MESHES).filter(Boolean)) {
      const group = this.styleMeshes[meshName] || [];
      for (const src of group.filter((o) => o.isMesh)) {
        for (const shell of addBeardShells(src)) {
          group.push(shell);
          for (const sm of Array.isArray(shell.material) ? shell.material : [shell.material]) this.beardMaterials.push(sm);
        }
      }
    }

    // Attach procedural 3D PBR Eyewear to Head bone, Patagonia Finance Vest to Chest bone & Finance Branding!
    const earMeshInitL = this.morphMeshes.find((m) => m.name && m.name.includes("Avatar_Ear_L")) || null;
    if (this.bones.Head) {
      this.eyewearRig.attachToHead(this.bones.Head, this.avatarRoot, headMeshInit, earMeshInitL);
      this.eyewearRig.updateMorphFit(this.currentAppearanceWeights);
    }
    const sweaterMeshInit = (this.styleMeshes[GARMENT_STYLE_MESHES.sweater] || []).find((o) => o && o.isMesh) || null;
    this.vestRig.attachToChest(this.bones.Chest || this.bones.Neck, this.avatarRoot, sweaterMeshInit, headMeshInit);
    this.overshirtRig.attachToChest(this.bones.Chest || this.bones.Neck, this.avatarRoot, sweaterMeshInit, headMeshInit);

    const garmentMeshesByStyle = {};
    for (const [gKey, gName] of Object.entries(GARMENT_STYLE_MESHES)) {
      if (gKey === "vest") {
        garmentMeshesByStyle[gKey] = this.vestRig.getPrimaryMesh() ? [this.vestRig.getPrimaryMesh()] : [];
      } else if (gKey === "overshirt") {
        garmentMeshesByStyle[gKey] = this.overshirtRig.getPrimaryMesh() ? [this.overshirtRig.getPrimaryMesh()] : [];
      } else {
        garmentMeshesByStyle[gKey] = this.styleMeshes[gName] || [];
      }
    }
    this.brandingRig.attachToScene(this.scene, this.bones.Chest || this.bones.Neck, this.avatarRoot, garmentMeshesByStyle);

    // Apply current style, color, skin tone, eyes, eyewear, finance branding, makeup & details right after loading
    this.setHairStyle(this.activeHairStyle);
    this.setBeardStyle(this.activeBeardStyle);
    this.setGarmentStyle(this.activeGarment);
    this.setGarmentColor(this.activeGarmentColor);
    this.setEyewear(this.eyewear);
    this.setFinanceBranding(this.branding);
    this.setHairColor(this.activeHairColor, true);
    this.setSkinTone(this.activeSkinTone, true);
    this._syncEyeUniforms(true);
    this._syncMakeupUniforms(true);
    this._syncDetailUniforms(true);
    this._snapAllStyleTransitions();

    return {
      meshCount: this.morphMeshes.length,
      boneNames: Object.keys(this.bones),
      morphCount: this.morphMeshes[0]?.morphTargetDictionary ? Object.keys(this.morphMeshes[0].morphTargetDictionary).length : 0,
    };
  }

  setState(newState) {
    this.state = newState;
    if (newState !== "idle") this.notifyActivity();
    if (newState === "listening") {
      this.nodTimer = 0.8;
    } else {
      this.userSpeaking.active = false;
    }
    if (newState !== "speaking") {
      this.isSpeaking = false;
      this.visemeQueue = [];
      if (this.idleLife.fromSpeech) {
        this.idleLife.fromSpeech = false;
      }
    }
  }

  /**
   * Drive natural attentive "Focus" expression & organic comprehension nods while the user is speaking!
   */
  setUserSpeaking(active, interimText = "") {
    const t = this.clock ? this.clock.elapsedTime : 0;
    const us = this.userSpeaking;
    const wasActive = us.active;
    us.active = Boolean(active);
    if (us.active) {
      this.notifyActivity();
      if (!wasActive) {
        us.tiltDir = Math.random() < 0.5 ? 1 : -1;
        us.nextNodAt = t + 1.2 + Math.random() * 0.9;
      }
      us.lastBurstAt = t;
      // Trigger a subtle attentive comprehension nod periodically as the user speaks new phrases
      if (interimText && t >= us.nextNodAt) {
        us.nodPulse = 1.0;
        us.nextNodAt = t + 2.0 + Math.random() * 1.4;
      }
    }
  }

  /**
   * Apply explicit LLM-emitted expression/gesture cues synchronized to a spoken phrase!
   * Supports any combination of moods (smile, wink, laugh, curious...) and conversational gestures (nod, shake, sigh...).
   */
  applyExpressionCues(cues, { duringSpeech = true } = {}) {
    if (!Array.isArray(cues) || cues.length === 0) return false;
    let applied = false;
    for (const cue of cues) {
      if (!cue || !cue.type) continue;
      if (cue.type === "mood" && cue.value) {
        this.setMood(cue.value);
        applied = true;
      } else if (cue.type === "gesture" && cue.value) {
        this.triggerGesture(cue.value, { withSound: !duringSpeech, duringSpeech });
        applied = true;
      } else if (cue.type === "blink") {
        this.triggerBlink();
        applied = true;
      }
    }
    return applied;
  }

  setMood(mood) {
    this.mood = mood || "neutral";
    this.notifyActivity();
  }

  inferMoodFromText(text) {
    const t = (text || "").toLowerCase();
    if (/\b(cough|ahem|yskä|köh)\b/.test(t)) {
      this.triggerGesture("cough", { withSound: true });
      return;
    } else if (/\b(whistle|vihellä|vihellys)\b/.test(t)) {
      this.triggerGesture("whistle", { withSound: true });
      return;
    } else if (/\b(sneeze|achoo|atsii|aivast)\b/.test(t)) {
      this.triggerGesture("sneeze", { withSound: true });
      return;
    } else if (/\b(sigh|huokaus|huokais)\b/.test(t)) {
      this.triggerGesture("sigh", { withSound: true });
      return;
    } else if (/\b(scare|boo|frighten|terrify|monster|pelot|pöö|hirviö)\b/.test(t)) {
      this.triggerGesture("scare", { withSound: true });
      return;
    } else if (/\b(blep|tongue|silly|kieli|kieltä)\b|:-?[pP]\b/.test(t)) {
      this.triggerGesture("tongueOut", { withSound: false });
      return;
    }
    if (/\b(haha|hehe|lol|hilarious|funny|laugh|joke|hauska|hauskaa|naura|vitsi)\b/.test(t)) {
      this.setMood("laugh");
    } else if (/\b(wink|secret|between us|cheeky|flirt|silmää|salaisuus|meidän kesken)\b|;\)/.test(t)) {
      this.setMood("wink");
    } else if (/\b(wow|whoa|amazing|incredible|unbelievable|shock|surpris|vau|oho|uskomatonta|upeaa)\b/.test(t)) {
      this.setMood("surprised");
    } else if (/\b(hmm|let me think|wonder|interesting|suppose|ponder|mieti|pohdi|mielenkiintois)\b/.test(t)) {
      this.setMood("thinking");
    } else if (/\b(really\?|are you sure|doubt|skeptic|seriously\?|oikeastiko|epäilen)\b/.test(t)) {
      this.setMood("skeptical");
    } else if (/\b(sorry|sad|unfortunately|miss you|heartbreak|tragic|apolog|anteeksi|harmi|surull|ikävä)\b/.test(t)) {
      this.setMood("sad");
    } else if (/\b(angry|furious|annoyed|terrible|unacceptable|frustrat|vihainen|ärsytt|kamala)\b/.test(t)) {
      this.setMood("angry");
    } else if (/\b(great|awesome|wonderful|love|happy|glad|welcome|nice|smile|delighted|kiitos|mahtavaa|loistavaa|hienoa|kiva|ihana|tervetuloa|moi|hei)\b|!/.test(t)) {
      this.setMood("happy");
    } else if (/\?/.test(t)) {
      this.setMood("curious");
    } else {
      this.setMood("neutral");
    }
  }

  setGarmentStyle(style) {
    if (!(style in GARMENT_STYLE_MESHES)) return;
    this.activeGarment = style;
    for (const [key, meshName] of Object.entries(GARMENT_STYLE_MESHES)) {
      if (key === "vest" || key === "overshirt") continue;
      // Overshirt layers cleanly over the skinned & morphed GLB Turtleneck (tinted matte black)!
      const vis = key === style || (style === "overshirt" && key === "turtleneck");
      for (const o of this.styleMeshes[meshName] || []) o.visible = vis;
    }
    if (this.vestRig) this.vestRig.setVisible(style === "vest");
    if (this.overshirtRig) this.overshirtRig.setVisible(style === "overshirt");
    this._applyGarmentColors();
    if (this.brandingRig) this.brandingRig.syncGarmentSurface(this.activeGarment, this.activeGarmentColor);
  }

  setGarmentColor(colorKey) {
    if (!(colorKey in GARMENT_COLORS)) return;
    this.activeGarmentColor = colorKey;
    this._applyGarmentColors();
    if (this.brandingRig) this.brandingRig.syncGarmentSurface(this.activeGarment, this.activeGarmentColor);
  }

  _applyGarmentColors() {
    const hex = GARMENT_COLORS[this.activeGarmentColor];
    const turtleObjs = this.styleMeshes[GARMENT_STYLE_MESHES.turtleneck] || [];
    const turtleMats = new Set();
    for (const o of turtleObjs) {
      if (!o || !o.isMesh) continue;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m) turtleMats.add(m);
      }
    }
    for (const [material, original] of this.garmentMaterials || []) {
      if (this.activeGarment === "overshirt" && turtleMats.has(material)) {
        // Inner turtleneck under wool overshirt stays classic deep matte jet-black!
        material.color.setHex(0x040507);
        material.roughness = 0.96;
        material.envMapIntensity = 0.08;
        if ("sheen" in material) material.sheen = 0.08;
      } else if (hex === null) {
        material.color.copy(original);
      } else {
        material.color.set(hex);
      }
    }
    if (this.vestRig) this.vestRig.setColor(hex);
    if (this.overshirtRig) this.overshirtRig.setColor(hex);
  }

  setEyewear(partial = {}) {
    if (!partial || typeof partial !== "object") return;
    if (partial.style && partial.style in EYEWEAR_STYLES) {
      this.eyewear.style = partial.style;
      this.eyewearRig.setStyle(partial.style);
    }
    if (partial.color && partial.color in EYEWEAR_COLORS) {
      this.eyewear.color = partial.color;
      this.eyewearRig.setColor(partial.color);
    }
    if (partial.lens && partial.lens in EYEWEAR_LENSES) {
      this.eyewear.lens = partial.lens;
      this.eyewearRig.setLens(partial.lens);
    }
    this.eyewearRig.updateMorphFit(this.currentAppearanceWeights);
  }

  setFinanceBranding(partial = {}) {
    if (!partial || typeof partial !== "object") return;
    const resolved = this.brandingRig.setConfig(partial);
    this.branding = { ...this.brandingRig.config };
    if (resolved && typeof resolved.accentHex === "number") {
      this.eyewearRig.setBrandAccentColor(resolved.accentHex);
    }
    return resolved;
  }

  getResolvedBrand() {
    return this.brandingRig.getResolvedBrand();
  }

  setHairStyle(style, withScan = false) {
    this.activeHairStyle = style;
    const target = HAIR_STYLE_MESHES[style] ?? null;
    for (const meshName of Object.values(HAIR_STYLE_MESHES).filter(Boolean)) {
      const objs = this.styleMeshes[meshName] || [];
      for (const o of objs) {
        const show = (meshName === target);
        if (show && !o.visible && withScan) this._triggerMeshBloom(o);
        o.visible = show;
      }
    }
    if (withScan) this.triggerTransitionEffect({ duration: 0.44, quickPulse: true });
  }

  setBeardStyle(style, withScan = false) {
    this.activeBeardStyle = style;
    const target = BEARD_STYLE_MESHES[style] ?? null;
    for (const meshName of Object.values(BEARD_STYLE_MESHES).filter(Boolean)) {
      const objs = this.styleMeshes[meshName] || [];
      for (const o of objs) {
        const show = (meshName === target);
        if (show && !o.visible && withScan) this._triggerMeshBloom(o);
        o.visible = show;
      }
    }
    if (withScan) this.triggerTransitionEffect({ duration: 0.44, quickPulse: true });
  }

  _triggerMeshBloom(obj) {
    if (!obj) return;
    if (!obj.userData._baseScale) obj.userData._baseScale = obj.scale.clone();
    this.transitionFx.meshBloom = this.transitionFx.meshBloom.filter((b) => b.obj !== obj);
    obj.scale.copy(obj.userData._baseScale).multiplyScalar(0.955);
    this.transitionFx.meshBloom.push({ obj, elapsed: 0, duration: 0.34 });
  }

  setHairColor(colorKey, instant = false) {
    this.activeHairColor = colorKey;
    const hex = HAIR_COLOR_TINTS[colorKey] ?? HAIR_COLOR_TINTS.chestnut;
    const baseCol = new THREE.Color(hex);
    // Natural salt-and-pepper graying as Mature Age increases above 0.30!
    const grayMix = THREE.MathUtils.clamp((this.ageAmount - 0.30) / 0.70, 0, 1) * 0.62;
    const silverCol = new THREE.Color(0xc4c8d0);
    const col = baseCol.clone().lerp(silverCol, grayMix);
    // Scalp root under-cap matches hair tone naturally (never muddy dark brown under blonde/silver!)
    const rootCol = col.clone().multiplyScalar(0.76);
    // Eyebrows & beards harmonize richly (natural slightly deeper root tone so facial hair never looks washed out!)
    const browFactor = colorKey === "blonde" ? 0.56 : 0.78;
    const browCol = col.clone().multiplyScalar(browFactor);
    const beardCol = col.clone().multiplyScalar(colorKey === "blonde" ? 0.72 : 0.78);
    this.animTargets.hairColor.copy(col);
    this.animTargets.beardColor.copy(beardCol);
    this.animTargets.scalpColor.copy(rootCol);
    this.animTargets.browColor.copy(browCol);
    if (instant) {
      for (const m of this.hairMaterials) m.color.copy(col);
      for (const m of this.beardMaterials) m.color.copy(beardCol);
      for (const m of this.scalpMaterials) m.color.copy(rootCol);
      for (const m of this.browMaterials) m.color.copy(browCol);
    }
  }

  setSkinTone(toneKey, instant = false) {
    this.activeSkinTone = toneKey;
    const hex = SKIN_TONE_TINTS[toneKey] ?? SKIN_TONE_TINTS.light_warm;
    const col = new THREE.Color(hex);
    this.animTargets.skinColor.copy(col);
    if (instant) {
      for (const m of this.skinMaterials) m.color.copy(col);
    }
  }

  setMakeupPreset(presetKey, instant = false) {
    const p = MAKEUP_PRESETS[presetKey] ?? MAKEUP_PRESETS.none;
    this.makeup = { ...p };
    this._syncMakeupUniforms(instant);
    return { ...this.makeup };
  }

  setMakeupParam(key, value, instant = false) {
    if (key === "lipShade" || key === "blushShade" || key === "shadowShade" || key === "mascaraShade") {
      this.makeup[key] = value;
    } else if (key in this.makeup) {
      this.makeup[key] = typeof value === "number" ? THREE.MathUtils.clamp(value, 0, 1) : value;
    }
    this._syncMakeupUniforms(instant);
  }

  _syncMakeupUniforms(instant = false) {
    const lipHex     = LIP_SHADES[this.makeup.lipShade] ?? LIP_SHADES.soft_rose;
    const blushHex   = BLUSH_SHADES[this.makeup.blushShade] ?? BLUSH_SHADES.soft_peach;
    const shadowHex  = SHADOW_SHADES[this.makeup.shadowShade] ?? SHADOW_SHADES.warm_bronze;
    const mascaraHex = MASCARA_SHADES[this.makeup.mascaraShade] ?? MASCARA_SHADES.jet_black;
    const tm = this.animTargets.makeup;
    tm.lipColor.set(lipHex);
    tm.lipAmount = this.makeup.lipAmount;
    tm.blushColor.set(blushHex);
    tm.blushAmount = this.makeup.blushAmount;
    tm.shadowColor.set(shadowHex);
    tm.shadowAmount = this.makeup.shadowAmount;
    tm.linerColor.set(this.makeup.linerColor);
    tm.linerAmount = this.makeup.linerAmount;
    tm.mascaraColor.set(mascaraHex);
    tm.mascaraAmount = this.makeup.mascaraAmount ?? 0.0;
    tm.lashLength = this.makeup.lashLength ?? 0.0;
    if (instant) {
      for (const u of this.skinMakeupUniforms) {
        u.uLipColor.value.copy(tm.lipColor);
        u.uLipAmount.value = tm.lipAmount;
        u.uBlushColor.value.copy(tm.blushColor);
        u.uBlushAmount.value = tm.blushAmount;
        u.uShadowColor.value.copy(tm.shadowColor);
        u.uShadowAmount.value = tm.shadowAmount;
        u.uLinerColor.value.copy(tm.linerColor);
        u.uLinerAmount.value = tm.linerAmount;
      }
      for (const u of this.lashMascaraUniforms) {
        u.uMascaraColor.value.copy(tm.mascaraColor);
        u.uMascaraAmount.value = tm.mascaraAmount;
      }
      this.currentLashLength = tm.lashLength;
      this._setMorphImmediate("morph_lash_glam", this.currentLashLength);
    }
  }

  // --- Live Eye Color, Heterochromia & Cyber-Optics ---
  setEyeParam(key, value, instant = false) {
    if (key in this.eyeConfig) {
      this.eyeConfig[key] = value;
      if (key === "left" && !this.eyeConfig.heterochromia) {
        this.eyeConfig.right = value;
      }
      this._syncEyeUniforms(instant);
    }
  }

  _syncEyeUniforms(instant = false) {
    const lHex = (EYE_COLORS[this.eyeConfig.left] ?? EYE_COLORS.hazel).rgb;
    const rKey = this.eyeConfig.heterochromia ? this.eyeConfig.right : this.eyeConfig.left;
    const rHex = (EYE_COLORS[rKey] ?? EYE_COLORS.hazel).rgb;
    const cyHex = CYBER_NEONS[this.eyeConfig.cyberColor] ?? CYBER_NEONS.cyan;
    this.animTargets.eyeL.color.set(lHex);
    this.animTargets.eyeL.cyberEye = this.eyeConfig.cyberOptics;
    this.animTargets.eyeL.cyberColor.set(cyHex);
    this.animTargets.eyeR.color.set(rHex);
    this.animTargets.eyeR.cyberEye = this.eyeConfig.cyberOptics;
    this.animTargets.eyeR.cyberColor.set(cyHex);
    if (instant) {
      if (this.eyeUniforms.L) {
        this.eyeUniforms.L.uIrisColor.value.copy(this.animTargets.eyeL.color);
        this.eyeUniforms.L.uCyberEye.value = this.animTargets.eyeL.cyberEye;
        this.eyeUniforms.L.uCyberColor.value.copy(this.animTargets.eyeL.cyberColor);
      }
      if (this.eyeUniforms.R) {
        this.eyeUniforms.R.uIrisColor.value.copy(this.animTargets.eyeR.color);
        this.eyeUniforms.R.uCyberEye.value = this.animTargets.eyeR.cyberEye;
        this.eyeUniforms.R.uCyberColor.value.copy(this.animTargets.eyeR.cyberColor);
      }
    }
  }

  // --- Live Cyberpunk Skin Details (Freckles, Scars, Tattoos, Cyberware) ---
  setDetailParam(key, value, instant = false) {
    if (key in this.details) {
      this.details[key] = typeof value === "number" ? THREE.MathUtils.clamp(value, 0, 1) : value;
      this._syncDetailUniforms(instant);
    }
  }

  _syncDetailUniforms(instant = false) {
    const d = this.details;
    const scR = d.scar === "brow_slash" ? 1 : 0;
    const scG = d.scar === "cheek_duel" ? 1 : 0;
    const scB = d.scar === "nose_chin"  ? 1 : 0;
    const tR  = d.tattoo === "cyber_geo" ? 1 : 0;
    const tG  = d.tattoo === "tribal"    ? 1 : 0;
    const tB  = d.tattoo === "star_neck" ? 1 : 0;
    const cR  = d.cyberware === "v_seams"     ? 1 : 0;
    const cG  = d.cyberware === "neural_port" ? 1 : 0;
    const cB  = d.cyberware === "mantis_trim" ? 1 : 0;
    const tatHex   = TATTOO_COLORS[d.tattooColor] ?? TATTOO_COLORS.ink_black;
    const metHex   = CYBER_METALS[d.cyberMetal]   ?? CYBER_METALS.chrome;
    const neonHex  = CYBER_NEONS[d.cyberNeon]     ?? CYBER_NEONS.none;
    const glowAmt  = d.cyberNeon === "none" ? 0.0 : d.cyberGlow;

    const td = this.animTargets.details;
    td.freckles = d.freckles;
    td.scarWeights.set(scR, scG, scB);
    td.scarIntensity = d.scarIntensity;
    td.scarFreshness = d.scarFreshness;
    td.tattooWeights.set(tR, tG, tB);
    td.tattooColor.set(tatHex);
    td.tattooOpacity = d.tattooOpacity;
    td.cyberWeights.set(cR, cG, cB);
    td.cyberMetalColor.set(metHex);
    td.cyberGlowColor.set(neonHex);
    td.cyberGlowStrength = glowAmt;

    if (instant) {
      for (const u of this.skinDetailUniforms) {
        u.uFreckles.value = td.freckles;
        u.uScarWeights.value.copy(td.scarWeights);
        u.uScarIntensity.value = td.scarIntensity;
        u.uScarFreshness.value = td.scarFreshness;
        u.uTattooWeights.value.copy(td.tattooWeights);
        u.uTattooColor.value.copy(td.tattooColor);
        u.uTattooOpacity.value = td.tattooOpacity;
        u.uCyberWeights.value.copy(td.cyberWeights);
        u.uCyberMetalColor.value.copy(td.cyberMetalColor);
        u.uCyberGlowColor.value.copy(td.cyberGlowColor);
        u.uCyberGlowStrength.value = td.cyberGlowStrength;
      }
    }
  }

  // --- Holographic Scanline & Smooth Living Character Transition Engine ---
  triggerTransitionEffect({ duration = 0.72, accentColor = null, pendingHair = null, pendingBeard = null, quickPulse = false } = {}) {
    const fx = this.transitionFx;
    fx.active = true;
    fx.elapsed = 0;
    fx.duration = duration;
    fx.pendingHair = pendingHair;
    fx.pendingBeard = pendingBeard;
    fx.swapDone = !(pendingHair || pendingBeard);
    fx.dir = fx.dir * -1;
    fx.flourishAmt = quickPulse ? 0.25 : 1.0;
    const neonHex = accentColor ?? (this.details.cyberNeon !== "none" ? CYBER_NEONS[this.details.cyberNeon] : 0x46dcff);
    fx.scanColor.set(neonHex);
    this.styleLerpSpeed = quickPulse ? 9.5 : 4.8;
    if (!quickPulse) {
      this.triggerBlink();
    }
  }

  _snapAllStyleTransitions() {
    for (const [k, v] of Object.entries(this.appearanceWeights)) {
      this.currentAppearanceWeights[k] = v;
      this._setMorphImmediate(k, v);
    }
    for (const u of this.skinAgeUniforms) u.value = this.ageAmount;
    for (const u of this.skinDetailUniforms) {
      u.uScanY.value = -5.0;
      u.uScanIntensity.value = 0.0;
    }
    this.transitionFx.active = false;
    if (this.scanGroup) this.scanGroup.visible = false;
    if (this.scanParticles) this.scanParticles.visible = false;
    if (this.scanLight) this.scanLight.intensity = 0;
  }

  _updateStyleTransitions(dt) {
    const fx = this.transitionFx;
    // Gradually relax lerp speed back to snappy 8.5 after a dramatic full-character morph finishes
    if (!fx.active && this.styleLerpSpeed < 8.5) {
      this.styleLerpSpeed = Math.min(8.5, this.styleLerpSpeed + dt * 6.0);
    }
    const k = 1 - Math.exp(-this.styleLerpSpeed * dt);
    const t = this.animTargets;

    // 1. True 3D Volumetric Holographic Scan Ring + Dynamic Light + Shimmer Particles + Deferred Hair/Beard Materialization!
    if (fx.active) {
      fx.elapsed += dt;
      const p = Math.min(1, fx.elapsed / Math.max(fx.duration, 0.05));
      // Smooth ease-in-out sweep from crown (+0.235) straight down to collarbone (-0.235)
      const easeP = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const scanY = 0.235 - easeP * 0.47;
      const env = Math.sin(p * Math.PI); // silky 0 -> 1 -> 0 intensity envelope
      const pulseScale = fx.flourishAmt > 0.5 ? 1.0 : 0.65;

      if (!fx.swapDone && p >= 0.20) {
        fx.swapDone = true;
        if (fx.pendingHair) {
          this.setHairStyle(fx.pendingHair, false);
          const meshName = HAIR_STYLE_MESHES[fx.pendingHair];
          if (meshName && this.styleMeshes[meshName]) {
            this.styleMeshes[meshName].forEach((o) => this._triggerMeshBloom(o));
          }
        }
        if (fx.pendingBeard) {
          this.setBeardStyle(fx.pendingBeard, false);
          const meshName = BEARD_STYLE_MESHES[fx.pendingBeard];
          if (meshName && this.styleMeshes[meshName]) {
            this.styleMeshes[meshName].forEach((o) => this._triggerMeshBloom(o));
          }
        }
        fx.pendingHair = null;
        fx.pendingBeard = null;
      }

      // Update 3D Holographic Ring, Subtle Moving Light & Whisper-Soft Sparkles
      if (this.scanGroup) {
        this.scanGroup.visible = true;
        this.scanGroup.position.set(0, scanY, 0.01);
        const contour = 0.92 + 0.14 * Math.sin(easeP * Math.PI);
        this.scanGroup.scale.set(contour, 1, contour);
        this.scanRingMat.color.copy(fx.scanColor);
        this.scanRingMat.opacity = env * 0.22 * pulseScale;
        this.scanHaloMat.color.copy(fx.scanColor);
        this.scanHaloMat.opacity = env * 0.05 * pulseScale;
      }
      if (this.scanLight) {
        this.scanLight.color.copy(fx.scanColor);
        this.scanLight.position.set(0, scanY, 0.30);
        this.scanLight.intensity = env * 0.26 * pulseScale;
      }
      if (this.scanParticles && this.scanParticleGeo) {
        this.scanParticles.visible = true;
        this.scanParticleMat.color.copy(fx.scanColor).lerp(this._tmp.whiteCol, 0.45);
        this.scanParticleMat.opacity = env * 0.30 * pulseScale;
        const posAttr = this.scanParticleGeo.attributes.position;
        for (let i = 0; i < this.scanParticleSeeds.length; i++) {
          const s = this.scanParticleSeeds[i];
          const a = s.ang + fx.elapsed * 0.9;
          const r = s.rad + Math.sin(fx.elapsed * 3.5 + s.phase) * 0.012;
          const py = scanY + s.yOff * 0.55 + fx.elapsed * s.speed * 0.32;
          posAttr.setXYZ(i, Math.cos(a) * r, py, Math.sin(a) * r + 0.01);
        }
        posAttr.needsUpdate = true;
      }

      for (const u of this.skinDetailUniforms) {
        u.uScanY.value = scanY;
        u.uScanIntensity.value = env * 0.28 * pulseScale;
        u.uScanColor.value.copy(fx.scanColor);
      }
      if (p >= 1) {
        fx.active = false;
        if (this.scanGroup) this.scanGroup.visible = false;
        if (this.scanParticles) this.scanParticles.visible = false;
        if (this.scanLight) this.scanLight.intensity = 0;
        for (const u of this.skinDetailUniforms) {
          u.uScanY.value = -5.0;
          u.uScanIntensity.value = 0.0;
        }
      }
    }

    // 1b. Smooth spring-bloom settle on newly materialized hair/beard meshes
    if (fx.meshBloom.length > 0) {
      for (let i = fx.meshBloom.length - 1; i >= 0; i--) {
        const b = fx.meshBloom[i];
        b.elapsed += dt;
        const bp = Math.min(1, b.elapsed / b.duration);
        const easeOut = 1 - Math.pow(1 - bp, 3);
        const sc = 0.955 + 0.045 * easeOut;
        if (b.obj.userData._baseScale) {
          b.obj.scale.copy(b.obj.userData._baseScale).multiplyScalar(sc);
        }
        if (bp >= 1) fx.meshBloom.splice(i, 1);
      }
    }

    // 2. Smoothly lerp Skin, Hair, Beard, Scalp & Eyebrow colors + 3D Hair Geometry Sculpt!
    for (const m of this.skinMaterials)  m.color.lerp(t.skinColor, k);
    for (const m of this.hairMaterials)  m.color.lerp(t.hairColor, k);
    for (const m of this.beardMaterials) m.color.lerp(t.beardColor, k);
    for (const m of this.scalpMaterials) m.color.lerp(t.scalpColor, k);
    for (const m of this.browMaterials)  m.color.lerp(t.browColor, k);
    for (const u of this.hairPhysicsUniforms) {
      u.uHairVolume.value += (t.hairShape.volume - u.uHairVolume.value) * k;
      u.uHairLength.value += (t.hairShape.length - u.uHairLength.value) * k;
      u.uHairWave.value   += (t.hairShape.wave   - u.uHairWave.value)   * k;
    }

    // 3. Smoothly lerp Dynamic Wrinkles Age
    for (const u of this.skinAgeUniforms) {
      u.value += (t.ageAmount - u.value) * k;
    }

    // 4. Smoothly lerp Live Eye Colors & Cyber-Optics Rings (L & R)
    if (this.eyeUniforms.L) {
      this.eyeUniforms.L.uIrisColor.value.lerp(t.eyeL.color, k);
      this.eyeUniforms.L.uCyberEye.value += (t.eyeL.cyberEye - this.eyeUniforms.L.uCyberEye.value) * k;
      this.eyeUniforms.L.uCyberColor.value.lerp(t.eyeL.cyberColor, k);
    }
    if (this.eyeUniforms.R) {
      this.eyeUniforms.R.uIrisColor.value.lerp(t.eyeR.color, k);
      this.eyeUniforms.R.uCyberEye.value += (t.eyeR.cyberEye - this.eyeUniforms.R.uCyberEye.value) * k;
      this.eyeUniforms.R.uCyberColor.value.lerp(t.eyeR.cyberColor, k);
    }

    // 5. Smoothly lerp Makeup Layers (Lips, Blush, Eyeshadow, Eyeliner, Mascara & 3D Lash Glam!)
    const tm = t.makeup;
    for (const u of this.skinMakeupUniforms) {
      u.uLipColor.value.lerp(tm.lipColor, k);
      u.uLipAmount.value += (tm.lipAmount - u.uLipAmount.value) * k;
      u.uBlushColor.value.lerp(tm.blushColor, k);
      u.uBlushAmount.value += (tm.blushAmount - u.uBlushAmount.value) * k;
      u.uShadowColor.value.lerp(tm.shadowColor, k);
      u.uShadowAmount.value += (tm.shadowAmount - u.uShadowAmount.value) * k;
      u.uLinerColor.value.lerp(tm.linerColor, k);
      u.uLinerAmount.value += (tm.linerAmount - u.uLinerAmount.value) * k;
    }
    for (const u of this.lashMascaraUniforms) {
      u.uMascaraColor.value.lerp(tm.mascaraColor, k);
      u.uMascaraAmount.value += (tm.mascaraAmount - u.uMascaraAmount.value) * k;
    }
    if (Math.abs(tm.lashLength - this.currentLashLength) > 0.0008) {
      const nextLash = this.currentLashLength + (tm.lashLength - this.currentLashLength) * k;
      this.currentLashLength = Math.abs(tm.lashLength - nextLash) < 0.001 ? tm.lashLength : nextLash;
      this._setMorphImmediate("morph_lash_glam", this.currentLashLength);
    }

    // 6. Smoothly cross-fade Freckles, Scars, Tattoos & Cyberware
    const td = t.details;
    for (const u of this.skinDetailUniforms) {
      u.uFreckles.value += (td.freckles - u.uFreckles.value) * k;
      u.uScarWeights.value.lerp(td.scarWeights, k);
      u.uScarIntensity.value += (td.scarIntensity - u.uScarIntensity.value) * k;
      u.uScarFreshness.value += (td.scarFreshness - u.uScarFreshness.value) * k;
      u.uTattooWeights.value.lerp(td.tattooWeights, k);
      u.uTattooColor.value.lerp(td.tattooColor, k);
      u.uTattooOpacity.value += (td.tattooOpacity - u.uTattooOpacity.value) * k;
      u.uCyberWeights.value.lerp(td.cyberWeights, k);
      u.uCyberMetalColor.value.lerp(td.cyberMetalColor, k);
      u.uCyberGlowColor.value.lerp(td.cyberGlowColor, k);
      u.uCyberGlowStrength.value += (td.cyberGlowStrength - u.uCyberGlowStrength.value) * k;
    }

    // 7. Smoothly morph 3D Facial Appearance Blendshapes!
    let morphsChanged = false;
    for (const item of APPEARANCE_MORPHS) {
      const key = item.key;
      const targetVal = this.appearanceWeights[key] ?? 0;
      const curVal = this.currentAppearanceWeights[key] ?? 0;
      if (Math.abs(targetVal - curVal) > 0.0008) {
        const nextVal = curVal + (targetVal - curVal) * k;
        this.currentAppearanceWeights[key] = Math.abs(targetVal - nextVal) < 0.001 ? targetVal : nextVal;
        this._setMorphImmediate(key, this.currentAppearanceWeights[key]);
        morphsChanged = true;
      }
    }
    if (morphsChanged && this.eyewearRig) {
      this.eyewearRig.updateMorphFit(this.currentAppearanceWeights);
    }
  }

  // --- Smooth Category Camera Framing (85mm portrait telephoto distances, full-height 16:9 stage!) ---
  setCameraFocus(mode = "bust") {
    const presets = {
      bust: { pos: new THREE.Vector3(0, 0.005, 1.06), target: new THREE.Vector3(0, -0.015, 0) },
      face: { pos: new THREE.Vector3(0, 0.012, 0.80), target: new THREE.Vector3(0,  0.002, 0) },
      eyes: { pos: new THREE.Vector3(0, 0.026, 0.66), target: new THREE.Vector3(0,  0.018, 0) },
    };
    this.camFocus = presets[mode] || presets.bust;
  }

  // --- Live 3D Hair Geometry Sculpting (Volume, Length, Wave/Curl) ---
  setHairShapeParam(key, value, instant = false) {
    if (!(key in this.hairShape)) return;
    const ranges = { volume: [-0.25, 0.45], length: [-0.30, 0.45], wave: [0.0, 1.0] };
    const [lo, hi] = ranges[key];
    const v = THREE.MathUtils.clamp(Number(value) || 0, lo, hi);
    this.hairShape[key] = v;
    this.animTargets.hairShape[key] = v;
    if (instant) {
      const uKey = key === "volume" ? "uHairVolume" : key === "length" ? "uHairLength" : "uHairWave";
      for (const u of this.hairPhysicsUniforms) u[uKey].value = v;
    }
  }

  // --- Character DNA Serialization & Randomizer ---
  setSkinSSS(val) {
    this.sssStrength = Math.max(0, Math.min(1.5, Number(val) || 0));
    for (const u of this.skinDetailUniforms) {
      if (u.uSSS) u.uSSS.value = this.sssStrength;
    }
    for (const u of this.earSSSUniforms) {
      if (u.uSSS) u.uSSS.value = this.sssStrength;
    }
  }

  setSkinDetail(val) {
    this.skinDetailStrength = Math.max(0, Math.min(1.8, Number(val) || 0));
    for (const u of this.skinDetailUniforms) {
      if (u.uSkinDetail) u.uSkinDetail.value = this.skinDetailStrength;
    }
  }

  getCharacterDNA(basePreset = "feminine") {
    return {
      version: 1,
      basePreset,
      hairStyle: this.activeHairStyle,
      hairColor: this.activeHairColor,
      hairShape: { ...this.hairShape },
      beardStyle: this.activeBeardStyle,
      garment: this.activeGarment,
      garmentColor: this.activeGarmentColor,
      eyewear: { ...this.eyewear },
      branding: { ...this.branding },
      skinTone: this.activeSkinTone,
      eyes: { ...this.eyeConfig },
      makeup: { ...this.makeup },
      details: { ...this.details },
      morphs: { ...this.appearanceWeights },
    };
  }

  applyCharacterDNA(dna, { animated = true } = {}) {
    if (!dna || typeof dna !== "object") return;
    const instant = !animated;
    const nextHair = dna.hairStyle || null;
    const nextBeard = dna.beardStyle || null;

    if (instant) {
      if (nextHair)  this.setHairStyle(nextHair, false);
      if (nextBeard) this.setBeardStyle(nextBeard, false);
    } else {
      // Update state immediately for UI sync, while materializing the new hair/beard meshes right as the scan beam crosses!
      if (nextHair)  this.activeHairStyle = nextHair;
      if (nextBeard) this.activeBeardStyle = nextBeard;
    }

    if (dna.hairShape) {
      for (const [hk, hv] of Object.entries(dna.hairShape)) {
        this.setHairShapeParam(hk, hv, instant);
      }
    } else {
      this.setHairShapeParam("volume", 0.0, instant);
      this.setHairShapeParam("length", 0.0, instant);
      this.setHairShapeParam("wave", 0.15, instant);
    }

    if (dna.garment) this.setGarmentStyle(dna.garment);
    if (dna.garmentColor) this.setGarmentColor(dna.garmentColor);
    if (dna.eyewear) this.setEyewear(dna.eyewear);
    if (dna.branding) this.setFinanceBranding(dna.branding);
    if (dna.skinTone)  this.setSkinTone(dna.skinTone, instant);
    if (dna.eyes) {
      this.eyeConfig = { ...this.eyeConfig, ...dna.eyes };
      this._syncEyeUniforms(instant);
    }
    if (dna.makeup) {
      this.makeup = { ...this.makeup, ...dna.makeup };
      this._syncMakeupUniforms(instant);
    }
    if (dna.details) {
      const { marks: _ignoredMarks, ...cleanDetails } = dna.details;
      this.details = { ...this.details, ...cleanDetails };
      this._syncDetailUniforms(instant);
    }

    this.resetAppearanceMorphs(animated);
    if (dna.morphs) {
      for (const [k, v] of Object.entries(dna.morphs)) {
        this.setAppearanceMorph(k, Number(v) || 0, instant);
      }
    }
    if (dna.hairColor) this.setHairColor(dna.hairColor, instant);

    if (animated) {
      const scanTint = (this.details.cyberNeon && this.details.cyberNeon !== "none")
        ? CYBER_NEONS[this.details.cyberNeon]
        : 0x46dcff;
      this.triggerTransitionEffect({
        duration: 0.72,
        accentColor: scanTint,
        pendingHair: nextHair,
        pendingBeard: nextBeard,
      });
    } else {
      this._snapAllStyleTransitions();
    }
  }

  setAppearanceMorph(key, value, instant = true) {
    const clamped = THREE.MathUtils.clamp(value, 0, 1);
    this.appearanceWeights[key] = clamped;
    if (instant) {
      this.currentAppearanceWeights[key] = clamped;
      this._setMorphImmediate(key, clamped);
      if (this.eyewearRig) this.eyewearRig.updateMorphFit(this.currentAppearanceWeights);
    }
    if (key === "morph_age_mature") {
      this.ageAmount = clamped;
      this.animTargets.ageAmount = clamped;
      if (instant) {
        for (const u of this.skinAgeUniforms) u.value = clamped;
      }
      this.setHairColor(this.activeHairColor, instant);
    }
  }

  resetAppearanceMorphs(animated = false) {
    for (const item of APPEARANCE_MORPHS) {
      this.appearanceWeights[item.key] = 0;
      if (!animated) {
        this.currentAppearanceWeights[item.key] = 0;
        this._setMorphImmediate(item.key, 0);
      }
    }
    this.ageAmount = 0;
    this.animTargets.ageAmount = 0;
    if (!animated) {
      for (const u of this.skinAgeUniforms) u.value = 0;
    }
    this.setHairColor(this.activeHairColor, !animated);
  }

  triggerBlink() {
    this.blink.phase = "closing";
    this.blink.timer = 0;
  }

  /**
   * Schedule realistic viseme animation for a word currently being spoken by TTS.
   */
  speakWord(word, durationSec = 0.28) {
    const now = this.clock.elapsedTime;
    const visemes = wordToVisemes(word);
    const step = Math.max(0.068, Math.min(0.125, durationSec / Math.max(visemes.length, 1)));
    // Keep only still-fading active visemes for silky word-to-word co-articulation (no abrupt snap to 0!)
    this.visemeQueue = this.visemeQueue.filter((it) => it.endTime > now && it.startTime <= now);
    let t = now;
    for (const v of visemes) {
      const isVowel = ["viseme_aa", "viseme_O", "viseme_E", "viseme_I", "viseme_U"].includes(v);
      const isClosure = v === "viseme_PP" || v === "viseme_FF";
      this.visemeQueue.push({
        viseme: v,
        startTime: t,
        endTime: t + step * (isClosure ? 1.28 : 1.56),
        strength: v === "viseme_PP" ? 0.96 : (v === "viseme_FF" ? 0.78 : (isVowel ? 0.76 : 0.52)),
      });
      t += step;
    }
    this.isSpeaking = true;
    this.speakingEnergy = Math.max(this.speakingEnergy, 0.85);
  }

  /**
   * Schedule an entire sentence when browser TTS doesn't emit word boundaries.
   */
  speakSentenceFallback(sentence, rate = 1.0) {
    const words = (sentence || "").trim().split(/\s+/).filter(Boolean);
    const now = this.clock.elapsedTime;
    this.visemeQueue = this.visemeQueue.filter((it) => it.endTime > now && it.startTime <= now);
    let t = now;
    for (const w of words) {
      const visemes = wordToVisemes(w);
      const wordDur = Math.max(0.17, (0.078 * w.length + 0.07) / Math.max(rate, 0.5));
      const step = Math.max(0.065, wordDur / Math.max(visemes.length, 1));
      for (const v of visemes) {
        const isVowel = ["viseme_aa", "viseme_O", "viseme_E", "viseme_I", "viseme_U"].includes(v);
        const isClosure = v === "viseme_PP" || v === "viseme_FF";
        this.visemeQueue.push({
          viseme: v,
          startTime: t,
          endTime: t + step * (isClosure ? 1.26 : 1.56),
          strength: v === "viseme_PP" ? 0.92 : (v === "viseme_FF" ? 0.74 : (isVowel ? 0.72 : 0.48)),
        });
        t += step;
      }
      t += 0.055 / Math.max(rate, 0.5);
    }
    this.isSpeaking = true;
    this.speakingEnergy = Math.max(this.speakingEnergy, 0.85);
  }

  /**
   * Schedule exactly timed visemes from forced alignment of the audio that is about to play.
   * @param timeline    [{ viseme, start, end, strength }] in seconds from the start of the audio
   * @param audioDelay  seconds until the audio is actually audible (output latency)
   */
  speakVisemeTimeline(timeline, audioDelay = 0) {
    // clock.elapsedTime is only as fresh as the last rendered frame: add the time since then
    const now = this.clock.elapsedTime + Math.max(0, performance.now() - this.clock.oldTime) / 1000;
    this.visemeQueue = this.visemeQueue.filter((it) => it.endTime > now && it.startTime <= now);
    // Lead the sound by the articulation spring's lag, so each shape peaks on its sound
    const t0 = now + audioDelay - 0.05;
    const centre = (it) => (it.start + it.end) * 0.5;
    for (let i = 0; i < timeline.length; i++) {
      const it = timeline[i];
      const dur = it.end - it.start;
      // Long sounds hold their shape: overlapping Hann bells at 50% overlap sum to a flat plateau
      const parts = Math.max(1, Math.round(dur / 0.09));
      const spacing = dur / parts;
      let half = spacing;
      if (parts === 1) {
        // Short sound: one bell reaching its neighbours' centres, so adjacent sounds cross-fade
        const prev = i > 0 ? centre(timeline[i - 1]) : centre(it) - 0.12;
        const next = i < timeline.length - 1 ? centre(timeline[i + 1]) : centre(it) + 0.12;
        half = Math.min(0.14, Math.max(0.06, (next - prev) * 0.5));
        // Lip closures stay tight around the closure itself so the vowels on either side can still open
        if (it.viseme === "viseme_PP") half = Math.min(0.1, Math.max(0.06, dur * 0.5 + 0.045));
      }
      for (let p = 0; p < parts; p++) {
        const mid = t0 + it.start + spacing * (p + 0.5);
        this.visemeQueue.push({
          viseme: it.viseme,
          startTime: mid - half,
          endTime: mid + half,
          strength: it.strength,
          exact: true,
        });
      }
    }
    this.isSpeaking = true;
    this.speakingEnergy = Math.max(this.speakingEnergy, 0.85);
  }

  stopSpeaking() {
    this.isSpeaking = false;
    this.visemeQueue = [];
    this.speakingEnergy = 0;
    this.audioLip.active = false;
  }

  /**
   * Real-time WebAudio FFT frame feed for exact audio-synchronized lip-sync!
   */
  setAudioLipSync(frame) {
    if (!frame || !frame.active) {
      this.audioLip.active = false;
      return;
    }
    this.audioLip.active = true;
    this.audioLip.rms  = frame.rms  || 0;
    this.audioLip.low  = frame.low  || 0;
    this.audioLip.mid  = frame.mid  || 0;
    this.audioLip.high = frame.high || 0;
    this.isSpeaking = true;
    this.speakingEnergy = Math.max(this.speakingEnergy, Math.min(1, frame.rms * 3.5));
  }

  _setMorphImmediate(name, value) {
    for (const mesh of this.morphMeshes) {
      const idx = mesh.morphTargetDictionary[name];
      if (idx !== undefined) {
        mesh.morphTargetInfluences[idx] = value;
      }
    }
  }

  _updateMorphSmooth(targets, dt, speed = 12) {
    const safeDt = Math.min(dt, 0.04);
    const cw = this.currentWeights;
    const mv = this.morphVel;
    const isSpeakingNonVision = this.isSpeaking && !(this.visionTracking.active && this.visionTracking.faceDetected);

    // Ensure every new target key exists in currentWeights without allocating a Set + spread arrays every frame
    for (const key in targets) {
      if (!(key in cw)) cw[key] = 0;
    }

    for (const key in cw) {
      if (key.charCodeAt(0) === 109 && key.startsWith("morph_")) continue; // Appearance morphs set directly!
      const tgt = targets[key] ?? 0;
      const cur = cw[key];
      // Fast-path skip settled zero morphs (zero per-frame mesh writes!)
      if (cur === 0 && tgt === 0) continue;

      const isSpeechMouth = key.startsWith("viseme_") || key === "jawOpen" || key.startsWith("mouth");
      let next;
      if (isSpeechMouth && isSpeakingNonVision) {
        // Biomechanically split spring frequencies:
        // - Orbicularis oris / lips (PP, FF, SS, U, O, mouth*) are light muscular tissue -> crisp & agile!
        // - Mandible (jawOpen, aa, E) is heavier bone -> smooth natural weight (zero puppet jaw flutter!).
        const isAgileLip =
          key === "viseme_PP" || key === "viseme_FF" || key === "viseme_SS" ||
          key === "viseme_U" || key === "viseme_O" || key === "viseme_CH" ||
          key.startsWith("mouth");
        const baseRise = isAgileLip ? 20.5 : 14.2;
        const baseFall = isAgileLip ? 15.5 : 11.2;
        const omega = (tgt > cur ? baseRise : baseFall) * (this._exactSpeech ? 2.25 : 1.0);
        const vel = mv[key] ?? 0;
        const f = 1.0 + 2.0 * safeDt * omega;
        const oo = omega * omega;
        const hoo = safeDt * oo;
        const hhoo = safeDt * hoo;
        const detInv = 1.0 / (f + hhoo);
        next = (f * cur + safeDt * vel + hhoo * tgt) * detInv;
        mv[key] = (vel + hoo * (tgt - cur)) * detInv;
        next = Math.abs(next) < 0.001 && Math.abs(tgt) < 0.001 ? 0 : next;
      } else {
        const rate = (tgt < cur && isSpeechMouth) ? Math.min(speed, 10.5) : speed;
        const alpha = 1 - Math.exp(-rate * safeDt);
        next = cur + (tgt - cur) * alpha;
        mv[key] = (next - cur) / Math.max(safeDt, 1e-4) * 0.25;
        next = Math.abs(next) < 0.001 ? 0 : next;
      }
      if (next !== cur) {
        cw[key] = next;
        this._setMorphImmediate(key, next);
      }
    }
  }

  _updateBlink(dt, t) {
    if (this.idleLife.dramaticFx && this.idleLife.dramaticFx.noBlink) return 0; // Unblinking stare during extreme reactions!
    const b = this.blink;
    if (b.phase === "idle") {
      if (t >= b.nextAt) {
        b.phase = "closing";
        b.timer = 0;
      }
    } else if (b.phase === "closing") {
      b.timer += dt;
      b.value = Math.min(1, b.timer / 0.065);
      if (b.value >= 1) { b.phase = "opening"; b.timer = 0; }
    } else if (b.phase === "opening") {
      b.timer += dt;
      b.value = Math.max(0, 1 - b.timer / 0.14);
      if (b.value <= 0) {
        b.phase = "idle";
        // Occasional natural double-blink!
        const doubleBlink = Math.random() < 0.16;
        b.nextAt = t + (doubleBlink ? 0.22 : 2.3 + Math.random() * 3.8);
      }
    }
    return b.value;
  }

  _updateIdleLife(dt, t) {
    const il = this.idleLife;
    const sl = this.sleep;
    il.headPitch = 0;
    il.headYaw = 0;
    il.headRoll = 0;
    il.eyeYaw = 0;
    il.eyePitch = 0;
    il.chestExtra = 0;
    il.scareIntensity = 0;
    il.dramaticFx = null;
    il.morphs = {};
    sl.blinkOverride = 0;
    sl.suppressPointer = false;

    // If user is talking, listening, thinking, or previewing a mood, wake up cleanly!
    // Exception: allow explicitly LLM-triggered conversational gestures (fromSpeech) to finish cleanly during speech!
    if (this.state !== "idle" || this.mood !== "neutral" || this.isSpeaking) {
      const keepSpeechGesture = Boolean(il.active && il.fromSpeech);
      if (!keepSpeechGesture) {
        il.active = null;
        il.fromSpeech = false;
      }
      if (sl.phase === "drowsy" || sl.phase === "sleeping") {
        sl.phase = "waking";
        sl.timer = 0;
      }
      if (sl.phase !== "waking" && !keepSpeechGesture) return;
    }

    // --- Sleep / Drowsy / Wake-Up Lifecycle ---
    if (sl.phase === "awake" && !il.active && (t - sl.lastActivityAt) >= sl.idleTimeout) {
      sl.phase = "drowsy";
      sl.timer = 0;
      sl.dir = Math.random() < 0.5 ? 1 : -1;
    }

    if (sl.phase === "drowsy") {
      sl.timer += dt;
      sl.suppressPointer = true;
      const p = Math.min(1, sl.timer / 5.4);
      const d = sl.dir;
      // Heavy drooping eyelids that flutter once before peacefully closing!
      const flutter = Math.exp(-0.5 * Math.pow((p - 0.44) / 0.08, 2)) * 0.48;
      sl.blinkOverride = THREE.MathUtils.clamp(0.32 + p * 0.72 - flutter, 0, 0.98);
      // Two slow adorable head-nods downward before settling into sleep!
      const bob1 = Math.sin(Math.min(1, p / 0.55) * Math.PI) * 0.14;
      const settleDown = p * p * 0.25;
      il.headPitch = bob1 + settleDown;
      il.headRoll  = d * (0.04 + 0.09 * p);
      il.headYaw   = d * 0.05 * p;
      il.eyePitch  = 0.18 * p;
      il.morphs = {
        eyeSquintLeft: 0.14 * p, eyeSquintRight: 0.14 * p,
        jawOpen: 0.025 * p,
      };
      if (p >= 1) {
        sl.phase = "sleeping";
        sl.timer = 0;
      }
      return;
    }

    if (sl.phase === "sleeping") {
      sl.timer += dt;
      sl.suppressPointer = true;
      const d = sl.dir;
      const slowBreath = Math.sin(t * 0.78);
      sl.blinkOverride = 0.98;
      // Head peacefully nodded down & tilted slightly to the side (hair drapes softly forward!)
      il.headPitch  = 0.26 + slowBreath * 0.028;
      il.headRoll   = d * (0.12 + slowBreath * 0.015);
      il.headYaw    = d * 0.06;
      il.chestExtra = slowBreath * 0.036;
      il.morphs = {
        eyeSquintLeft: 0.12, eyeSquintRight: 0.12,
        jawOpen: 0.03 + 0.02 * Math.max(0, -slowBreath),
        mouthFunnel: 0.04,
      };
      return;
    }

    if (sl.phase === "waking") {
      sl.timer += dt;
      const p = Math.min(1, sl.timer / 1.9);
      const d = sl.dir;
      // Brisk cute wake-up lift from nodded sleep -> slight startled overshoot -> polite warm smile!
      const lift = 1 - Math.pow(1 - Math.min(1, p / 0.42), 3);
      const overshoot = Math.sin(Math.min(1, p / 0.65) * Math.PI) * -0.075;
      const smileEnv = Math.sin(Math.max(0, (p - 0.25) / 0.75) * Math.PI);
      const startleEnv = Math.sin(Math.min(1, p / 0.45) * Math.PI);
      // Refreshed quick wake-up double blink around p=0.35 and p=0.58
      const wb1 = Math.exp(-0.5 * Math.pow((p - 0.34) / 0.045, 2));
      const wb2 = Math.exp(-0.5 * Math.pow((p - 0.56) / 0.045, 2));
      sl.blinkOverride = Math.max((1 - lift) * 0.95, Math.max(wb1, wb2) * 0.96);

      il.headPitch = (1 - lift) * 0.26 + overshoot;
      il.headRoll  = (1 - lift) * d * 0.12 - d * 0.04 * smileEnv;
      il.headYaw   = (1 - lift) * d * 0.06;
      il.morphs = {
        eyeWideLeft: 0.24 * startleEnv, eyeWideRight: 0.24 * startleEnv,
        browInnerUp: 0.22 * startleEnv,
        browOuterUpLeft: 0.16 * startleEnv, browOuterUpRight: 0.16 * startleEnv,
        mouthSmileLeft: 0.34 * smileEnv, mouthSmileRight: 0.34 * smileEnv,
        cheekSquintLeft: 0.16 * smileEnv, cheekSquintRight: 0.16 * smileEnv,
      };
      if (p >= 1) {
        sl.phase = "awake";
        sl.timer = 0;
        sl.lastActivityAt = t;
      }
      return;
    }

    // --- Awake Autonomous Idle Gestures, Random Mini-Expressions & Spontaneous Yawns ---
    if (!il.active && t >= il.nextAt) {
      const behaviors = [
        "warm_smile",
        "curious_tilt",
        "daydream_glance",
        "friendly_nod",
        "playful_smirk",
        "soft_sigh",
        "brow_flash",
        "throatClear",
        "yawn",
      ];
      let idx = Math.floor(Math.random() * behaviors.length);
      if (idx === il.lastIdx) idx = (idx + 1) % behaviors.length;
      il.lastIdx = idx;
      il.active = behaviors[idx];
      il.elapsed = 0;
      il.dir = Math.random() < 0.5 ? 1 : -1;
      il.duration = {
        warm_smile: 2.8,
        curious_tilt: 3.0,
        daydream_glance: 3.3,
        friendly_nod: 2.1,
        playful_smirk: 2.4,
        soft_sigh: 2.7,
        brow_flash: 1.7,
        throatClear: 1.45,
        yawn: 4.4,
      }[il.active] || 2.5;
    }

    if (!il.active) return;

    il.elapsed += dt;
    const p = Math.min(1, il.elapsed / il.duration);
    // Smooth organic ease-in -> natural hold -> smooth ease-out envelope!
    const rampIn  = Math.min(1, p / 0.26);
    const rampOut = Math.min(1, (1 - p) / 0.30);
    const env = (rampIn * rampIn * (3 - 2 * rampIn)) * (rampOut * rampOut * (3 - 2 * rampOut));
    const d = il.dir;

    if (il.active === "cough") {
      // Natural polite human cough: smoothly turns head to the side FIRST, holds side pose through
      // two restrained natural cough pulses (chest dip, subtle chin bob, realistic mouth & larynx), then returns!
      const sideHold = THREE.MathUtils.smoothstep(p, 0.03, 0.18) * (1 - THREE.MathUtils.smoothstep(p, 0.68, 0.90));
      const inhale   = Math.exp(-0.5 * Math.pow((p - 0.16) / 0.065, 2));
      const cough1   = Math.exp(-0.5 * Math.pow((p - 0.33) / 0.055, 2));
      const cough2   = Math.exp(-0.5 * Math.pow((p - 0.54) / 0.055, 2)) * 0.78;
      const pulse    = Math.min(1, cough1 + cough2);
      const swRec    = Math.exp(-0.5 * Math.pow((p - 0.76) / 0.085, 2));
      const endSm    = Math.exp(-0.5 * Math.pow((p - 0.90) / 0.07, 2));
      sl.blinkOverride = Math.min(0.92, 0.86 * cough1 + 0.78 * cough2 + 0.15 * sideHold);
      il.chestExtra = 0.032 * inhale - 0.042 * pulse;
      il.headYaw    = d * (0.34 * sideHold);
      il.headRoll   = d * (0.08 * sideHold + 0.05 * pulse);
      il.headPitch  = 0.08 * sideHold - 0.04 * inhale + 0.12 * cough1 + 0.09 * cough2;
      il.eyeYaw     = d * 0.12 * sideHold;
      il.morphs = {
        jawOpen: 0.09 * inhale + 0.28 * cough1 + 0.22 * cough2,
        mouthFunnel: 0.14 * pulse,
        eyeSquintLeft: 0.28 * pulse, eyeSquintRight: 0.28 * pulse,
        browInnerUp: 0.18 * pulse,
        browDownLeft: 0.16 * pulse, browDownRight: 0.16 * pulse,
        cheekSquintLeft: 0.16 * pulse, cheekSquintRight: 0.16 * pulse,
        neckSwallow: Math.min(1, 0.62 * pulse + 0.68 * swRec),
        mouthPressLeft: 0.24 * swRec, mouthPressRight: 0.24 * swRec,
        mouthSmileLeft: 0.12 * endSm, mouthSmileRight: 0.12 * endSm,
      };
    } else if (il.active === "whistle") {
      // Breezy 2-phrase melodic human whistle: tight pursed O-lips, gentle head sway & playful brow lift!
      const puckerEnv = THREE.MathUtils.smoothstep(p, 0.04, 0.16) * (1 - THREE.MathUtils.smoothstep(p, 0.80, 0.94));
      const notePulse = Math.max(0, Math.sin(THREE.MathUtils.clamp((p - 0.10) / 0.76, 0, 1) * Math.PI * 2.5));
      const highNote  = Math.exp(-0.5 * Math.pow((p - 0.52) / 0.12, 2));
      const endSmile  = Math.exp(-0.5 * Math.pow((p - 0.90) / 0.08, 2));
      il.headYaw   = d * (0.11 * Math.sin(p * Math.PI * 2.0) * puckerEnv);
      il.headRoll  = d * (0.10 * Math.sin(p * Math.PI * 2.6) * puckerEnv);
      il.headPitch = -0.05 * puckerEnv - 0.04 * highNote;
      il.eyeYaw    = d * 0.16 * puckerEnv;
      il.eyePitch  = -0.09 * puckerEnv - 0.05 * highNote;
      il.chestExtra = 0.022 * Math.sin(p * Math.PI);
      il.morphs = {
        mouthPucker: (0.80 + 0.10 * notePulse) * puckerEnv,
        mouthFunnel: (0.26 + 0.08 * highNote) * puckerEnv,
        jawOpen: 0.048 * puckerEnv,
        mouthDimpleLeft: 0.20 * puckerEnv, mouthDimpleRight: 0.20 * puckerEnv,
        browInnerUp: (0.12 + 0.20 * highNote) * puckerEnv,
        browOuterUpLeft: (0.10 + 0.22 * highNote) * puckerEnv,
        browOuterUpRight: (0.10 + 0.22 * highNote) * puckerEnv,
        mouthSmileLeft: 0.24 * endSmile, mouthSmileRight: 0.24 * endSmile,
        cheekSquintLeft: 0.12 * endSmile, cheekSquintRight: 0.12 * endSmile,
      };
    } else if (il.active === "sneeze") {
      // Natural authentic human sneeze: gentle rising inhale build-up -> crisp forward sneeze snap -> sniffle & relief!
      const build   = THREE.MathUtils.smoothstep(p, 0.04, 0.44) * (1 - THREE.MathUtils.smoothstep(p, 0.46, 0.52));
      const achoo   = Math.exp(-0.5 * Math.pow((p - 0.56) / 0.058, 2));
      const sniff   = Math.exp(-0.5 * Math.pow((p - 0.78) / 0.058, 2));
      const endSm   = Math.exp(-0.5 * Math.pow((p - 0.90) / 0.07, 2));
      sl.blinkOverride = Math.min(1.0, 0.48 * build + 0.98 * achoo + 0.30 * sniff);
      il.chestExtra = 0.058 * build - 0.058 * achoo;
      il.headPitch  = -0.20 * build + 0.28 * achoo - 0.03 * sniff;
      il.headYaw    = d * (0.06 * build - 0.16 * achoo);
      il.headRoll   = d * (0.08 * build + 0.10 * achoo);
      il.morphs = {
        jawOpen: 0.24 * build + 0.44 * achoo,
        mouthFunnel: 0.18 * build + 0.22 * achoo,
        noseSneerLeft: 0.42 * build + 0.48 * achoo + 0.30 * sniff,
        noseSneerRight: 0.42 * build + 0.48 * achoo + 0.30 * sniff,
        eyeSquintLeft: 0.42 * build + 0.68 * achoo,
        eyeSquintRight: 0.42 * build + 0.68 * achoo,
        browInnerUp: 0.32 * build,
        browDownLeft: 0.40 * achoo, browDownRight: 0.40 * achoo,
        cheekSquintLeft: 0.32 * achoo, cheekSquintRight: 0.32 * achoo,
        neckSwallow: Math.min(1, 0.68 * achoo + 0.65 * sniff),
        mouthSmileLeft: 0.18 * endSm, mouthSmileRight: 0.18 * endSm,
      };
    } else if (il.active === "throatClear") {
      // Subtle poised double "ahem-ahem" throat clear with crisp visible larynx/Adam's apple bounce!
      const p1 = Math.exp(-0.5 * Math.pow((p - 0.24) / 0.075, 2));
      const p2 = Math.exp(-0.5 * Math.pow((p - 0.52) / 0.075, 2)) * 0.82;
      const pulse = Math.min(1, p1 + p2);
      const sw = Math.exp(-0.5 * Math.pow((p - 0.76) / 0.09, 2));
      il.chestExtra = -0.028 * pulse;
      il.headPitch  = 0.075 * pulse;
      il.headYaw    = d * 0.05 * pulse;
      il.morphs = {
        mouthPressLeft: 0.58 * pulse, mouthPressRight: 0.58 * pulse,
        mouthPucker: 0.18 * pulse,
        eyeSquintLeft: 0.26 * pulse, eyeSquintRight: 0.26 * pulse,
        browDownLeft: 0.18 * pulse, browDownRight: 0.18 * pulse,
        neckSwallow: Math.min(1, 0.92 * p1 + 0.82 * p2 + 0.70 * sw),
      };
    } else if (il.active === "sigh") {
      // Deep expressive human sigh: slow full chest inhale -> heavy relaxed parted-lip exhale & soft droop
      const inhale = Math.exp(-0.5 * Math.pow((p - 0.22) / 0.12, 2));
      const exhale = Math.sin(THREE.MathUtils.clamp((p - 0.28) / 0.66, 0, 1) * Math.PI);
      sl.blinkOverride = 0.72 * exhale;
      il.chestExtra = 0.060 * inhale - 0.030 * exhale;
      il.headPitch  = -0.07 * inhale + 0.12 * exhale;
      il.headRoll   = d * 0.09 * exhale;
      il.headYaw    = d * 0.05 * exhale;
      il.morphs = {
        browInnerUp: 0.28 * inhale,
        jawOpen: 0.18 * exhale,
        mouthFunnel: 0.26 * exhale,
        eyeSquintLeft: 0.22 * exhale, eyeSquintRight: 0.22 * exhale,
        mouthFrownLeft: 0.14 * exhale, mouthFrownRight: 0.14 * exhale,
      };
    } else if (il.active === "gasp") {
      // Startled sharp inhale gasp: wide eyes, raised brows, open O-mouth & quick recoil back!
      const peak = Math.sin(Math.pow(p, 0.55) * Math.PI);
      il.chestExtra = 0.065 * peak;
      il.headPitch  = -0.14 * peak;
      il.headRoll   = d * 0.04 * peak;
      il.morphs = {
        eyeWideLeft: 0.68 * peak, eyeWideRight: 0.68 * peak,
        browInnerUp: 0.72 * peak,
        browOuterUpLeft: 0.62 * peak, browOuterUpRight: 0.62 * peak,
        jawOpen: 0.44 * peak,
        mouthFunnel: 0.46 * peak,
      };
    } else if (il.active === "nodYes") {
      // Warm conversational triple agreement nod!
      const wave = Math.sin(p * Math.PI * 5.0) * env;
      il.headPitch = 0.15 * wave + 0.04 * env;
      il.headRoll  = d * 0.05 * env;
      il.morphs = {
        mouthSmileLeft: 0.32 * env, mouthSmileRight: 0.32 * env,
        cheekSquintLeft: 0.18 * env, cheekSquintRight: 0.18 * env,
        browInnerUp: 0.16 * env,
        browOuterUpLeft: 0.14 * env, browOuterUpRight: 0.14 * env,
      };
    } else if (il.active === "shakeNo") {
      // Natural side-to-side head shake (engages real contralateral SCM neck tendon tension!)
      const wave = Math.sin(p * Math.PI * 4.5) * env;
      il.headYaw   = 0.28 * wave * d;
      il.headRoll  = -0.05 * wave * d;
      il.headPitch = 0.04 * env;
      il.morphs = {
        mouthPressLeft: 0.34 * env, mouthPressRight: 0.34 * env,
        mouthFrownLeft: 0.22 * env, mouthFrownRight: 0.22 * env,
        browDownLeft: 0.22 * env, browDownRight: 0.22 * env,
        eyeSquintLeft: 0.16 * env, eyeSquintRight: 0.16 * env,
      };
    } else if (il.active === "eyeRoll") {
      // Expressive playful upward eye roll + cheeky smirk!
      const sweep = THREE.MathUtils.clamp((p - 0.10) / 0.76, 0, 1);
      const arcUp = Math.sin(sweep * Math.PI);
      il.eyeYaw    = d * (-0.25 + 0.50 * sweep) * env;
      il.eyePitch  = -0.22 * arcUp;
      il.headPitch = -0.07 * arcUp;
      il.headRoll  = -d * 0.10 * env;
      il.headYaw   = d * 0.06 * env;
      il.morphs = {
        browOuterUpLeft: (d > 0 ? 0.36 : 0.14) * env,
        browOuterUpRight: (d < 0 ? 0.36 : 0.14) * env,
        mouthSmileLeft: (d > 0 ? 0.30 : 0.06) * env,
        mouthSmileRight: (d < 0 ? 0.30 : 0.06) * env,
        mouthDimpleLeft: (d > 0 ? 0.22 : 0) * env,
        mouthDimpleRight: (d < 0 ? 0.22 : 0) * env,
      };
    } else if (il.active === "tongueOut") {
      // Playful cheeky "stick tongue out" gesture: tilted head + cheeky wink + natural open mouth + protruding pink tongue!
      const openEnv = THREE.MathUtils.smoothstep(p, 0.04, 0.18) * (1 - THREE.MathUtils.smoothstep(p, 0.78, 0.96));
      const tongueEnv = THREE.MathUtils.smoothstep(p, 0.12, 0.28) * (1 - THREE.MathUtils.smoothstep(p, 0.72, 0.90));
      const winkEnv = THREE.MathUtils.smoothstep(p, 0.10, 0.24) * (1 - THREE.MathUtils.smoothstep(p, 0.74, 0.92));
      il.headRoll  = d * 0.16 * openEnv;
      il.headYaw   = -d * 0.08 * openEnv;
      il.headPitch = 0.05 * openEnv;
      il.eyeYaw    = d * 0.06 * openEnv;
      il.eyePitch  = -0.05 * openEnv;
      // Subtle playful side-to-side tongue tip wiggle on Tongue_02 / Tongue_03 bones!
      il.tongueWiggle = Math.sin(t * 9.5) * 0.16 * tongueEnv;
      il.morphs = {
        jawOpen: 0.58 * openEnv,
        tongueOut: 0.96 * tongueEnv,
        mouthLowerDownLeft: 0.36 * openEnv,
        mouthLowerDownRight: 0.36 * openEnv,
        mouthUpperUpLeft: 0.16 * openEnv,
        mouthUpperUpRight: 0.16 * openEnv,
        mouthSmileLeft: 0.36 * openEnv,
        mouthSmileRight: 0.36 * openEnv,
        cheekSquintLeft: (d > 0 ? 0.58 : 0.20) * winkEnv,
        cheekSquintRight: (d < 0 ? 0.58 : 0.20) * winkEnv,
        eyeBlinkLeft: (d > 0 ? 0.92 : 0.0) * winkEnv,
        eyeBlinkRight: (d < 0 ? 0.92 : 0.0) * winkEnv,
        browOuterUpLeft: (d < 0 ? 0.42 : 0.0) * openEnv,
        browOuterUpRight: (d > 0 ? 0.42 : 0.0) * openEnv,
        browInnerUp: 0.18 * openEnv,
      };
    } else if (il.active === "scare") {
      // Frightening, fiercely angry predatory scare:
      // 1) Coiled Kubrick-stare glare (0.00-0.15) -> 2) Explosive forward lunge + bared-teeth roar + rage tremor (0.15-0.70) -> 3) Menacing clinch settle
      const coil = THREE.MathUtils.smoothstep(p, 0.0, 0.11) * (1 - THREE.MathUtils.smoothstep(p, 0.14, 0.20));
      const snap = THREE.MathUtils.smoothstep(p, 0.14, 0.21) * (1 - THREE.MathUtils.smoothstep(p, 0.66, 0.88));
      const glare = THREE.MathUtils.smoothstep(p, 0.02, 0.14) * (1 - THREE.MathUtils.smoothstep(p, 0.78, 1.0));
      const tremor = Math.sin(t * 48.0) * 0.024 * snap;
      const jawPulse = 0.5 + 0.5 * Math.sin(t * 28.0);

      // Lock eyes wide & unblinking straight into the camera (NO blinking during scare!)
      sl.blinkOverride = 0;
      il.scareIntensity = snap;
      il.dramaticFx = {
        intensity: snap,
        lightHex: 0xff2014,
        lightIntensity: snap * 1.15,
        lightPos: [0, -0.17, 0.28],
        lungeZ: snap * 0.088,
        flush: 0.68,
        pupilDelta: 0.24,
        noBlink: true,
        fastMorph: true,
        lockPointer: true,
      };
      il.chestExtra = -0.055 * coil + 0.075 * snap;
      il.headPitch  = 0.16 * coil + 0.01 * snap + 0.10 * glare * (1 - snap);
      il.headYaw    = -d * 0.05 * coil + tremor * 1.4;
      il.headRoll   = d * (0.12 * coil - 0.09 * snap) + tremor;
      // Upward piercing eye counter-pitch so she stares dead into the camera from beneath lowered brows!
      il.eyeYaw     = 0;
      il.eyePitch   = -0.11 * glare;

      il.morphs = {
        browDownLeft: Math.min(1.0, 0.92 * glare + 0.25 * snap),
        browDownRight: Math.min(1.0, 0.92 * glare + 0.25 * snap),
        eyeWideLeft: Math.min(1.0, 0.35 * coil + 1.0 * snap),
        eyeWideRight: Math.min(1.0, 0.35 * coil + 1.0 * snap),
        noseSneerLeft: Math.min(1.0, 0.58 * coil + 1.0 * snap + 0.42 * glare * (1 - snap)),
        noseSneerRight: Math.min(1.0, 0.58 * coil + 1.0 * snap + 0.42 * glare * (1 - snap)),
        mouthUpperUpLeft: 0.96 * snap,
        mouthUpperUpRight: 0.96 * snap,
        mouthLowerDownLeft: 0.45 * snap,
        mouthLowerDownRight: 0.45 * snap,
        mouthStretchLeft: 0.44 * snap,
        mouthStretchRight: 0.44 * snap,
        mouthFrownLeft: Math.min(1.0, 0.44 * glare + 0.18 * snap),
        mouthFrownRight: Math.min(1.0, 0.44 * glare + 0.18 * snap),
        mouthFunnel: 0.16 * snap,
        mouthPressLeft: 0.56 * coil + 0.44 * glare * (1 - snap),
        mouthPressRight: 0.56 * coil + 0.44 * glare * (1 - snap),
        jawOpen: (0.64 + 0.08 * jawPulse) * snap,
        jawForward: 0.38 * coil + 0.24 * snap,
        cheekSquintLeft: 0.38 * snap,
        cheekSquintRight: 0.38 * snap,
        neckSwallow: 0.72 * snap,
      };
    } else if (il.active === "rage") {
      // Volcanic Fury Outburst: pressurized clench -> molten lava flicker eruption -> seething huff
      const boil = Math.sin(THREE.MathUtils.clamp(p / 0.24, 0, 1) * Math.PI);
      const eruptIn  = THREE.MathUtils.smoothstep(p, 0.18, 0.27);
      const eruptOut = 1 - THREE.MathUtils.smoothstep(p, 0.68, 0.94);
      const erupt = eruptIn * eruptOut;
      const glare = THREE.MathUtils.smoothstep(p, 0.02, 0.14) * (1 - THREE.MathUtils.smoothstep(p, 0.86, 1.0));
      const flicker = 0.82 + 0.18 * Math.sin(t * 36.0) * Math.cos(t * 21.0);
      const tremor = Math.sin(t * 48.0) * 0.026 * (erupt + 0.4 * boil);
      const shoutPulse = 0.5 + 0.5 * Math.sin(t * 22.0);

      sl.blinkOverride = 0;
      il.dramaticFx = {
        intensity: Math.max(boil * 0.45, erupt),
        lightHex: 0xff3b06,
        lightIntensity: (boil * 0.42 + erupt * 1.38) * flicker,
        lightPos: [d * 0.06, -0.18, 0.28],
        lungeZ: erupt * 0.072 - boil * 0.014,
        flush: 0.95 * Math.max(boil, erupt),
        pupilDelta: 0.22 * glare,
        noBlink: true,
        fastMorph: true,
        lockPointer: true,
      };
      il.chestExtra = -0.04 * boil + 0.075 * erupt + 0.025 * shoutPulse * erupt;
      il.headPitch  = 0.14 * boil + 0.04 * erupt + 0.08 * glare * (1 - erupt);
      il.headYaw    = tremor * 1.8;
      il.headRoll   = d * (0.08 * boil - 0.10 * erupt) + tremor;
      il.eyeYaw     = 0;
      il.eyePitch   = -0.10 * glare;
      il.morphs = {
        browDownLeft: Math.min(1.0, 1.0 * glare),
        browDownRight: Math.min(1.0, 1.0 * glare),
        noseSneerLeft: Math.min(1.0, 0.72 * boil + 1.0 * erupt),
        noseSneerRight: Math.min(1.0, 0.72 * boil + 1.0 * erupt),
        eyeSquintLeft: 0.52 * glare,
        eyeSquintRight: 0.52 * glare,
        eyeWideLeft: 0.42 * erupt,
        eyeWideRight: 0.42 * erupt,
        cheekPuff: 0.44 * boil,
        mouthPressLeft: 0.78 * boil + 0.45 * glare * (1 - erupt),
        mouthPressRight: 0.78 * boil + 0.45 * glare * (1 - erupt),
        mouthUpperUpLeft: 1.0 * erupt,
        mouthUpperUpRight: 1.0 * erupt,
        mouthLowerDownLeft: 0.52 * erupt,
        mouthLowerDownRight: 0.52 * erupt,
        mouthStretchLeft: 0.50 * erupt,
        mouthStretchRight: 0.50 * erupt,
        mouthFrownLeft: Math.min(1.0, 0.48 * boil + 0.26 * erupt),
        mouthFrownRight: Math.min(1.0, 0.48 * boil + 0.26 * erupt),
        jawOpen: (0.56 + 0.11 * shoutPulse) * erupt,
        jawForward: 0.42 * boil + 0.28 * erupt,
        cheekSquintLeft: 0.48 * erupt,
        cheekSquintRight: 0.48 * erupt,
        neckSwallow: 0.65 * boil,
      };
    } else if (il.active === "doom") {
      // Existential Worry Dread: shocked recoil + storm-blue lightning strobe + wide paranoid eyes
      const shockIn = THREE.MathUtils.smoothstep(p, 0.03, 0.14);
      const shockOut = 1 - THREE.MathUtils.smoothstep(p, 0.74, 0.98);
      const dread = shockIn * shockOut;
      const flash1 = Math.exp(-Math.pow((p - 0.11) / 0.035, 2));
      const flash2 = Math.exp(-Math.pow((p - 0.34) / 0.040, 2)) * 0.85;
      const lightning = Math.min(1.0, flash1 + flash2);
      const shiver = Math.sin(t * 38.0) * 0.015 * dread;
      const dartEye = Math.sin(p * Math.PI * 5.0) * 0.24 * dread;

      sl.blinkOverride = 0;
      il.dramaticFx = {
        intensity: dread,
        lightHex: lightning > 0.35 ? 0xb8eeff : 0x2e88ff,
        lightIntensity: dread * 0.98 + lightning * 1.25,
        lightPos: [-d * 0.22, 0.22, 0.26],
        lungeZ: -dread * 0.052,
        flush: 0.0,
        pupilDelta: -0.22 * dread, // wide dilated terrified pupils!
        noBlink: true,
        fastMorph: true,
        lockPointer: true,
      };
      il.chestExtra = 0.055 * shockIn * (1 - p * 0.5);
      il.headPitch  = -0.09 * dread + 0.06 * THREE.MathUtils.smoothstep(p, 0.70, 0.95);
      il.headYaw    = dartEye * 0.22 + shiver;
      il.headRoll   = d * 0.07 * dread + shiver;
      il.eyeYaw     = dartEye;
      il.eyePitch   = 0.04 * dread;
      il.morphs = {
        browInnerUp: 1.0 * dread,
        browOuterUpLeft: 0.35 * dread,
        browOuterUpRight: 0.35 * dread,
        eyeWideLeft: 1.0 * dread,
        eyeWideRight: 1.0 * dread,
        jawOpen: (0.42 + 0.06 * Math.sin(t * 24.0)) * dread,
        mouthFrownLeft: 0.76 * dread,
        mouthFrownRight: 0.76 * dread,
        mouthStretchLeft: 0.34 * dread,
        mouthStretchRight: 0.34 * dread,
        mouthFunnel: 0.26 * dread,
        mouthLowerDownLeft: 0.30 * dread,
        mouthLowerDownRight: 0.30 * dread,
        neckSwallow: 0.75 * THREE.MathUtils.smoothstep(p, 0.45, 0.65) * shockOut,
      };
    } else if (il.active === "manic") {
      // Unhinged Sarcastic Punchline Snap: asymmetric twitch -> neon-magenta wicked grin/cackle -> cold smirk
      const twitch = Math.sin(THREE.MathUtils.clamp(p / 0.24, 0, 1) * Math.PI);
      const snapIn = THREE.MathUtils.smoothstep(p, 0.16, 0.26);
      const snapOut = 1 - THREE.MathUtils.smoothstep(p, 0.72, 0.96);
      const snap = snapIn * snapOut;
      const cackle = 0.5 + 0.5 * Math.sin(t * 24.0);

      sl.blinkOverride = 0;
      il.dramaticFx = {
        intensity: Math.max(twitch * 0.4, snap),
        lightHex: 0xd828ff,
        lightIntensity: (twitch * 0.35 + snap * 1.18) * (0.90 + 0.10 * cackle),
        lightPos: [d * 0.22, -0.10, 0.28],
        lungeZ: snap * 0.058,
        flush: 0.62 * snap,
        pupilDelta: 0.18 * snap,
        noBlink: true,
        fastMorph: true,
        lockPointer: true,
      };
      il.chestExtra = 0.045 * snap * cackle;
      il.headPitch  = 0.10 * snap + 0.06 * twitch;
      il.headYaw    = -d * 0.08 * twitch + d * 0.04 * snap;
      il.headRoll   = d * (0.18 * twitch + 0.16 * snap);
      il.eyeYaw     = d * 0.06 * twitch;
      il.eyePitch   = -0.09 * snap;
      il.morphs = {
        browOuterUpLeft: (d > 0 ? 1.0 : 0.35) * Math.max(twitch, snap),
        browOuterUpRight: (d < 0 ? 1.0 : 0.35) * Math.max(twitch, snap),
        browDownRight: (d > 0 ? 0.68 : 0.15) * Math.max(twitch, snap),
        browDownLeft: (d < 0 ? 0.68 : 0.15) * Math.max(twitch, snap),
        eyeWideLeft: (d > 0 ? 0.92 : 0.45) * Math.max(twitch, snap),
        eyeWideRight: (d < 0 ? 0.92 : 0.45) * Math.max(twitch, snap),
        eyeSquintRight: (d > 0 ? 0.68 : 0.25) * twitch,
        eyeSquintLeft: (d < 0 ? 0.68 : 0.25) * twitch,
        mouthSmileLeft: 1.0 * snap + 0.45 * twitch,
        mouthSmileRight: 0.88 * snap + 0.20 * twitch,
        mouthUpperUpLeft: 0.52 * snap,
        mouthUpperUpRight: 0.42 * snap,
        cheekSquintLeft: 0.72 * snap,
        cheekSquintRight: 0.65 * snap,
        jawOpen: (0.20 + 0.22 * cackle) * snap,
      };
    } else if (il.active === "meltdown") {
      // Pressurized Overload Meltdown: steaming cheek-puff buildup -> amber-to-crimson blow-off scream -> slump
      const build = Math.sin(THREE.MathUtils.clamp(p / 0.38, 0, 1) * Math.PI);
      const blowIn = THREE.MathUtils.smoothstep(p, 0.33, 0.41);
      const blowOut = 1 - THREE.MathUtils.smoothstep(p, 0.74, 0.95);
      const blow = blowIn * blowOut;
      const slump = THREE.MathUtils.smoothstep(p, 0.74, 0.90) * (1 - THREE.MathUtils.smoothstep(p, 0.90, 1.0));
      const vib = Math.sin(t * 54.0) * 0.024 * (build + 0.75 * blow);

      sl.blinkOverride = 0;
      il.dramaticFx = {
        intensity: Math.max(build * 0.7, blow),
        lightHex: blow > 0.25 ? 0xff2800 : 0xff9a14,
        lightIntensity: build * 0.85 + blow * 1.42,
        lightPos: [0, -0.15, 0.29],
        lungeZ: -build * 0.022 + blow * 0.064,
        flush: Math.min(1.0, build * 0.85 + blow * 1.0),
        pupilDelta: 0.20 * blow,
        noBlink: true,
        fastMorph: true,
        lockPointer: true,
      };
      il.chestExtra = 0.065 * build - 0.05 * slump + 0.05 * blow;
      il.headPitch  = 0.09 * build - 0.14 * blow + 0.16 * slump;
      il.headYaw    = vib * 1.6;
      il.headRoll   = d * (0.08 * build - 0.10 * blow) + vib;
      il.eyeYaw     = 0;
      il.eyePitch   = 0.04 * blow;
      il.morphs = {
        browDownLeft: Math.min(1.0, 0.95 * build + 0.85 * blow),
        browDownRight: Math.min(1.0, 0.95 * build + 0.85 * blow),
        eyeSquintLeft: 0.88 * build,
        eyeSquintRight: 0.88 * build,
        eyeWideLeft: 1.0 * blow,
        eyeWideRight: 1.0 * blow,
        cheekPuff: 1.0 * build,
        mouthPressLeft: 0.82 * build,
        mouthPressRight: 0.82 * build,
        noseSneerLeft: 0.82 * blow,
        noseSneerRight: 0.82 * blow,
        jawOpen: 0.64 * blow + 0.14 * slump,
        mouthFunnel: 0.42 * blow,
        mouthUpperUpLeft: 0.78 * blow,
        mouthUpperUpRight: 0.78 * blow,
        mouthLowerDownLeft: 0.46 * blow,
        mouthLowerDownRight: 0.46 * blow,
        mouthFrownLeft: 0.45 * slump,
        mouthFrownRight: 0.45 * slump,
      };
    } else if (il.active === "yawn") {
      // Natural sleepy eyes-closed yawn: gentle inhale -> full oval yawn peak -> soft refreshed sigh!
      const yawnPeak = Math.sin(Math.pow(p, 0.85) * Math.PI);
      const jawEnv = Math.pow(Math.max(0, Math.sin(THREE.MathUtils.clamp((p - 0.08) / 0.78, 0, 1) * Math.PI)), 1.35);
      const eyeShut = Math.sin(THREE.MathUtils.clamp((p - 0.03) / 0.84, 0, 1) * Math.PI);
      const endSmile = Math.sin(THREE.MathUtils.clamp((p - 0.74) / 0.26, 0, 1) * Math.PI);
      sl.blinkOverride = THREE.MathUtils.clamp(eyeShut * 1.15, 0, 0.98);
      il.chestExtra = 0.055 * yawnPeak;
      il.headPitch  = -0.11 * jawEnv + 0.04 * endSmile;
      il.headRoll   = d * 0.09 * yawnPeak;
      il.headYaw    = d * 0.06 * yawnPeak;
      il.morphs = {
        jawOpen: 0.56 * jawEnv,
        mouthFunnel: 0.44 * jawEnv,
        cheekSquintLeft: 0.28 * jawEnv, cheekSquintRight: 0.28 * jawEnv,
        eyeSquintLeft: 0.38 * eyeShut, eyeSquintRight: 0.38 * eyeShut,
        browInnerUp: 0.26 * yawnPeak,
        mouthSmileLeft: 0.16 * endSmile, mouthSmileRight: 0.16 * endSmile,
      };
    } else if (il.active === "warm_smile") {
      il.headYaw  = d * 0.11 * env;
      il.headRoll = d * 0.08 * env;
      il.headPitch = -0.035 * env;
      il.morphs = {
        mouthSmileLeft: 0.28 * env, mouthSmileRight: 0.28 * env,
        cheekSquintLeft: 0.16 * env, cheekSquintRight: 0.16 * env,
        eyeSquintLeft: 0.10 * env, eyeSquintRight: 0.10 * env,
        browOuterUpLeft: 0.08 * env, browOuterUpRight: 0.08 * env,
      };
    } else if (il.active === "curious_tilt") {
      il.headRoll  = d * 0.15 * env;
      il.headYaw   = -d * 0.07 * env;
      il.headPitch = -0.04 * env;
      il.eyeYaw    = d * 0.08 * env;
      il.morphs = {
        browOuterUpLeft: (d > 0 ? 0.30 : 0.08) * env,
        browOuterUpRight: (d < 0 ? 0.30 : 0.08) * env,
        browInnerUp: 0.12 * env,
        mouthSmileLeft: (d > 0 ? 0.18 : 0.06) * env,
        mouthSmileRight: (d < 0 ? 0.18 : 0.06) * env,
      };
    } else if (il.active === "daydream_glance") {
      il.headYaw   = d * 0.19 * env;
      il.headPitch = -0.06 * env;
      il.headRoll  = -d * 0.07 * env;
      il.eyeYaw    = d * 0.16 * env;
      il.eyePitch  = -0.10 * env;
      il.morphs = {
        mouthPucker: 0.16 * env,
        mouthLeft: (d > 0 ? 0.12 : 0) * env,
        mouthRight: (d < 0 ? 0.12 : 0) * env,
        browInnerUp: 0.10 * env,
        eyeSquintLeft: 0.12 * env, eyeSquintRight: 0.12 * env,
      };
    } else if (il.active === "friendly_nod") {
      const nodWave = Math.sin(p * Math.PI * 3.0) * env;
      il.headPitch = 0.09 * nodWave + 0.02 * env;
      il.headRoll  = d * 0.05 * env;
      il.morphs = {
        mouthSmileLeft: 0.22 * env, mouthSmileRight: 0.22 * env,
        cheekSquintLeft: 0.11 * env, cheekSquintRight: 0.11 * env,
        browInnerUp: 0.10 * env,
      };
    } else if (il.active === "playful_smirk") {
      il.headRoll  = -d * 0.10 * env;
      il.headYaw   = d * 0.09 * env;
      il.headPitch = 0.03 * env;
      il.morphs = {
        mouthSmileLeft: (d > 0 ? 0.30 : 0.08) * env,
        mouthSmileRight: (d < 0 ? 0.30 : 0.08) * env,
        mouthDimpleLeft: (d > 0 ? 0.20 : 0.0) * env,
        mouthDimpleRight: (d < 0 ? 0.20 : 0.0) * env,
        browOuterUpLeft: (d < 0 ? 0.18 : 0.0) * env,
        browOuterUpRight: (d > 0 ? 0.18 : 0.0) * env,
        eyeSquintLeft: 0.10 * env, eyeSquintRight: 0.10 * env,
      };
    } else if (il.active === "soft_sigh") {
      const breathArc = Math.sin(p * Math.PI);
      il.chestExtra = 0.032 * breathArc;
      il.headPitch  = -0.05 * Math.sin(p * Math.PI * 2.0) * env + 0.04 * env;
      il.headRoll   = d * 0.06 * env;
      il.morphs = {
        eyeSquintLeft: 0.18 * env, eyeSquintRight: 0.18 * env,
        jawOpen: 0.035 * Math.max(0, Math.sin((p - 0.18) * Math.PI * 1.4)),
        mouthFunnel: 0.06 * env,
      };
    } else if (il.active === "brow_flash") {
      il.headPitch = -0.055 * env;
      il.headYaw   = d * 0.06 * env;
      il.morphs = {
        browInnerUp: 0.22 * env,
        browOuterUpLeft: 0.20 * env, browOuterUpRight: 0.20 * env,
        mouthSmileLeft: 0.20 * env, mouthSmileRight: 0.20 * env,
      };
    }

    if (p >= 1) {
      il.active = null;
      il.fromSpeech = false;
      il.nextAt = t + 2.2 + Math.random() * 3.0;
    }
  }

  setVisionTrackingEnabled(enabled) {
    this.visionTracking.active = Boolean(enabled);
    if (enabled) {
      this.notifyActivity();
      this.idleLife.active = null;
      this.idleLife.morphs = {};
      this.mood = "neutral";
    } else {
      this.visionTracking.faceDetected = false;
      this.visionTracking.blendshapes = {};
      this.visionTracking.headPitch = 0;
      this.visionTracking.headYaw = 0;
      this.visionTracking.headRoll = 0;
      this.visionTracking.eyeYaw = 0;
      this.visionTracking.eyePitch = 0;
    }
  }

  updateVisionFrame(frame) {
    if (!this.visionTracking.active) return;
    if (!frame || !frame.faceDetected) {
      this.visionTracking.faceDetected = false;
      return;
    }
    this.visionTracking.faceDetected = true;
    this.visionTracking.blendshapes = frame.blendshapes || {};
    this.visionTracking.headPitch = frame.headPitch || 0;
    this.visionTracking.headYaw = frame.headYaw || 0;
    this.visionTracking.headRoll = frame.headRoll || 0;
    this.visionTracking.eyeYaw = frame.eyeYaw || 0;
    this.visionTracking.eyePitch = frame.eyePitch || 0;
  }

  _updateSkeletalLife(dt, t, activeJawOpen) {
    const isVision = this.visionTracking.active && this.visionTracking.faceDetected;
    const il = this.idleLife;
    const fx = il.dramaticFx;
    const isDramatic = Boolean(fx && fx.fastMorph);
    const boneSpeed = isVision ? 14.0 : (isDramatic ? 13.5 : 5.8);
    const slerpK = 1 - Math.exp(-boneSpeed * dt);
    const tmpQ1 = this._tmp.q1;
    const tmpQ2 = this._tmp.q2;
    const tmpE1 = this._tmp.e1;
    const setBoneEuler = (name, rx, ry, rz) => {
      const bone = this.bones[name];
      const rest = this.boneRest[name];
      if (!bone || !rest) return;
      tmpE1.set(rx, ry, rz, "XYZ");
      tmpQ1.setFromEuler(tmpE1);
      tmpQ2.copy(rest).multiply(tmpQ1);
      bone.quaternion.slerp(tmpQ2, slerpK);
    };

    const isAsleep = this.sleep.suppressPointer;
    const ptrMul = (isAsleep || (fx && fx.lockPointer)) ? 0.0 : 1.0;

    // Dramatic physical lunge/recoil + extreme cinematic colored lighting during dramatic reactions!
    if (this.avatarRoot) {
      const targetZ = fx ? (fx.lungeZ || 0) : 0;
      this.avatarRoot.position.z += (targetZ - this.avatarRoot.position.z) * (1 - Math.exp(-14.0 * dt));
    }
    if (this.scanLight && !this.transitionFx.active) {
      if (fx && fx.lightIntensity > 0.01) {
        this.scanLight.color.setHex(fx.lightHex ?? 0xff2014);
        const lp = fx.lightPos || [0, -0.17, 0.28];
        this.scanLight.position.set(lp[0], lp[1], lp[2]);
        this.scanLight.intensity = fx.lightIntensity;
      } else if (this.scanLight.intensity > 0.001) {
        this.scanLight.intensity = Math.max(0, this.scanLight.intensity - dt * 5.0);
      }
    }

    // Visible organic breathing on Chest & Neck
    const breath = Math.sin(t * (isAsleep ? 0.78 : 1.35));
    setBoneEuler("Chest", breath * 0.024 + (isVision ? 0 : il.chestExtra), 0, isVision ? 0 : Math.sin(t * 0.31) * 0.014 * ptrMul);

    if (isVision) {
      const vt = this.visionTracking;
      this.activeHeadYaw = vt.headYaw;
      this.activeHeadPitch = vt.headPitch;
      setBoneEuler("Neck", vt.headPitch * 0.40, vt.headYaw * 0.44, vt.headRoll * 0.38);
      setBoneEuler("Head", vt.headPitch * 0.60, vt.headYaw * 0.56, vt.headRoll * 0.62);
      setBoneEuler("Eye_L", vt.eyePitch, vt.eyeYaw, 0);
      setBoneEuler("Eye_R", vt.eyePitch, vt.eyeYaw, 0);
      setBoneEuler("Jaw", 0, 0, 0);
      return;
    }

    // Subtle spontaneous eye micro-saccades
    if (t >= this.saccade.nextAt) {
      this.saccade.x = (Math.random() - 0.5) * 0.12;
      this.saccade.y = (Math.random() - 0.5) * 0.07;
      this.saccade.nextAt = t + 0.8 + Math.random() * 2.2;
    }

    // Smoothly track user-speaking attentive Focus blend & comprehension micro-nod pulse!
    const us = this.userSpeaking;
    const focusTarget = (us.active || this.mood === "focus") ? 1.0 : (this.state === "listening" ? 0.55 : 0.0);
    us.blend += (focusTarget - us.blend) * (1 - Math.exp(-5.5 * dt));
    if (us.nodPulse > 0.001) {
      us.nodPulse = Math.max(0, us.nodPulse - dt * 1.65);
    }
    const focusLock = THREE.MathUtils.clamp(us.blend, 0, 1);

    // Lively natural head posture (organic drift + pointer attention + autonomous idle/yawn/sleep life!)
    const driftMul = ptrMul * (1.0 - focusLock * 0.68);
    let headPitch = (breath * 0.022 + Math.sin(t * 0.48) * 0.036 + Math.sin(t * 0.23 + 0.7) * 0.022 - this.pointer.y * 0.08) * driftMul + il.headPitch;
    let headYaw   = (Math.sin(t * 0.34) * 0.068 + Math.sin(t * 0.19 + 1.4) * 0.042 + this.pointer.x * 0.16) * driftMul + il.headYaw;
    let headRoll  = (Math.sin(t * 0.41 + 1.1) * 0.048 + Math.cos(t * 0.21) * 0.024) * driftMul + il.headRoll;

    if (this.state === "listening") {
      // Attentive Focus posture: gentle chin-forward listening poise + organic comprehension micro-nods!
      const compNod = Math.sin(us.nodPulse * Math.PI) * 0.075;
      const subtleNod = Math.sin(t * 2.4) * (this.nodTimer > 0 ? 0.038 : 0.010);
      headPitch += (0.032 * focusLock - 0.015 * (1 - focusLock)) + compNod + subtleNod;
      headRoll  += (0.052 * us.tiltDir) * (0.65 + 0.35 * focusLock);
      headYaw   += (-0.022 * us.tiltDir) * focusLock;
      this.nodTimer = Math.max(0, this.nodTimer - dt);
    } else if (this.state === "thinking") {
      headPitch += -0.055;
      headYaw += 0.085;
      headRoll += -0.05;
    } else if (this.state === "speaking") {
      // Smooth organic conversational head cadence (multi-frequency, zero mechanical metronome bob!)
      headPitch += (Math.sin(t * 1.85) * 0.020 + Math.sin(t * 1.05 + 0.4) * 0.014) * this.speakingEnergy;
      headYaw   += (Math.sin(t * 1.35 + 0.6) * 0.036 + Math.cos(t * 0.72) * 0.020) * this.speakingEnergy;
      headRoll  += Math.cos(t * 1.55) * 0.026 * this.speakingEnergy;
    }

    // Mood-coupled natural head & eye posture (full-body expressive acting!)
    let moodEyeYaw = 0;
    let moodEyePitch = 0;
    if (this.mood === "curious") {
      headRoll += 0.11;
      headPitch += -0.03;
    } else if (this.mood === "happy") {
      headRoll += 0.05;
      headPitch += -0.025;
    } else if (this.mood === "smileSoft") {
      headRoll += -0.055;
      headPitch += 0.02;
    } else if (this.mood === "smileBeam") {
      headRoll += 0.07;
      headPitch += -0.045;
    } else if (this.mood === "smirk") {
      headRoll += -0.095;
      headYaw += 0.075;
      headPitch += 0.03;
      moodEyeYaw = -0.07;
    } else if (this.mood === "smileShy") {
      headRoll += 0.11;
      headPitch += 0.065;
      headYaw += -0.05;
      moodEyePitch = -0.05;
    } else if (this.mood === "wink") {
      headRoll += -0.09;
      headYaw += 0.05;
    } else if (this.mood === "laugh") {
      headPitch += -0.06 + Math.sin(t * 11.5) * 0.035;
      headRoll += Math.sin(t * 5.2) * 0.04;
    } else if (this.mood === "sad" || this.mood === "empathetic") {
      headPitch += 0.09;
      headRoll += 0.05;
      moodEyePitch = 0.09;
    } else if (this.mood === "angry") {
      headPitch += 0.07;
      headYaw += -0.03;
    } else if (this.mood === "skeptical") {
      headRoll += -0.08;
      headYaw += 0.07;
      moodEyeYaw = -0.14;
    } else if (this.mood === "thinking") {
      headPitch += -0.05;
      headYaw += 0.09;
      headRoll += -0.06;
      moodEyeYaw = 0.17;
      moodEyePitch = -0.12;
    } else if (this.mood === "kiss") {
      headRoll += 0.07;
      headPitch += -0.04;
    } else if (this.mood === "surprised") {
      headPitch += -0.06;
    } else if (this.mood === "focus") {
      headPitch += 0.038;
      headRoll  += 0.055;
      headYaw   += -0.022;
    }

    // Graceful reveal head flourish during Randomize / Archetype transitions!
    if (this.transitionFx.active) {
      const p = Math.min(1, this.transitionFx.elapsed / Math.max(this.transitionFx.duration, 0.05));
      const wave = Math.sin(p * Math.PI) * this.transitionFx.flourishAmt;
      headYaw  += wave * 0.14 * this.transitionFx.dir;
      headRoll += wave * 0.055 * this.transitionFx.dir;
      headPitch += -wave * 0.045;
    }

    this.activeHeadYaw = headYaw;
    this.activeHeadPitch = headPitch;
    setBoneEuler("Neck", headPitch * 0.42, headYaw * 0.45, headRoll * 0.40);
    setBoneEuler("Head", headPitch * 0.58, headYaw * 0.55, headRoll * 0.60);

    // Eye gaze tracking: lock steady engaged eye contact onto viewer during user-speaking Focus!
    const gazeDrift = 1.0 - focusLock * 0.82;
    let eyeYaw = isDramatic ? il.eyeYaw : THREE.MathUtils.clamp((this.pointer.x * 0.18 + this.saccade.x) * gazeDrift + il.eyeYaw + moodEyeYaw, -0.30, 0.30);
    let eyePitch = isDramatic ? il.eyePitch : THREE.MathUtils.clamp((-this.pointer.y * 0.12 + this.saccade.y) * gazeDrift + il.eyePitch + moodEyePitch - 0.022 * focusLock, -0.22, 0.22);
    if (this.state === "thinking") {
      eyeYaw = 0.17;
      eyePitch = -0.12;
    }
    setBoneEuler("Eye_L", eyePitch, eyeYaw, 0);
    setBoneEuler("Eye_R", eyePitch, eyeYaw, 0);
    this.activeEyeYaw = eyeYaw;
    this.activeEyePitch = eyePitch;
    // Subtle playful articulated tongue tip wiggle during tongueOut gesture!
    const tWig = (il.active === "tongueOut" && il.tongueWiggle) ? il.tongueWiggle : 0;
    setBoneEuler("Tongue_02", 0, tWig * 0.45, 0);
    setBoneEuler("Tongue_03", -Math.abs(tWig) * 0.25, tWig * 0.75, 0);

    // Jaw opening is driven 100% by synchronized TMJ morph targets on Avatar_Head, Avatar_Teeth_Lower
    // and Avatar_Tongue so lower teeth stay locked pixel-for-pixel with the lower lip!
    setBoneEuler("Jaw", 0, 0, 0);
  }

  _updateHairPhysics(dt, t) {
    // 0. Living Organic Pupil Dilation (subtly reacts to mood, curiosity & conversation arousal!)
    let targetPupil = 1.0 + 0.03 * Math.sin(t * 0.9) + 0.015 * Math.sin(t * 2.1);
    if (this.idleLife.dramaticFx && typeof this.idleLife.dramaticFx.pupilDelta === "number") {
      targetPupil += this.idleLife.dramaticFx.pupilDelta;
    } else if (this.mood === "surprised" || this.mood === "kiss" || this.mood === "happy" || this.mood === "laugh") {
      targetPupil -= 0.11; // UV shrink inside iris expands pupil smoothly!
    } else if (this.mood === "curious" || this.mood === "focus" || this.state === "listening" || this.userSpeaking.active) {
      targetPupil -= this.userSpeaking.active ? 0.09 : 0.06;
    } else if (this.mood === "angry" || this.mood === "skeptical") {
      targetPupil += 0.09; // UV stretch contracts pupil slightly!
    }
    this.pupilScale += (targetPupil - this.pupilScale) * (1 - Math.exp(-4.5 * dt));
    if (this.eyeUniforms.L) this.eyeUniforms.L.uPupilScale.value = this.pupilScale;
    if (this.eyeUniforms.R) this.eyeUniforms.R.uPupilScale.value = this.pupilScale;

    const hp = this.hairPhysics;
    if (!hp.initialized || !this.bones.Head || !hp.headRestInv || this.hairPhysicsUniforms.length === 0) return;

    // Refresh Head/Neck/Chest world transforms right after skeletal life update (zero-GC scratch math!)
    if (this.bones.Chest) this.bones.Chest.updateWorldMatrix(true, false);
    if (this.bones.Neck) this.bones.Neck.updateWorldMatrix(true, false);
    this.bones.Head.updateWorldMatrix(true, false);
    const tmp = this._tmp;
    const qWorld = tmp.q1;
    this.bones.Head.getWorldQuaternion(qWorld);

    // Exact live Head->Neck and Head->Chest(Body) transforms in bind-pose mesh coordinates!
    // M_headToRef = M_refRestLocal * inv(M_refWorld) * M_headWorld * inv(M_headRestLocal)
    if (this.bones.Neck) {
      tmp.m1.copy(this.bones.Neck.matrixWorld).invert();
      hp.headToNeck
        .copy(hp.neckRestLocal)
        .multiply(tmp.m1)
        .multiply(this.bones.Head.matrixWorld)
        .multiply(hp.headRestLocalInv);
      hp.neckToHead.copy(hp.headToNeck).invert();
    } else {
      hp.headToNeck.identity();
      hp.neckToHead.identity();
    }
    if (this.bones.Chest) {
      tmp.m2.copy(this.bones.Chest.matrixWorld).invert();
      hp.headToBody
        .copy(hp.chestRestLocal)
        .multiply(tmp.m2)
        .multiply(this.bones.Head.matrixWorld)
        .multiply(hp.headRestLocalInv);
      hp.bodyToHead.copy(hp.headToBody).invert();
    } else {
      hp.headToBody.identity();
      hp.bodyToHead.identity();
    }

    // Rotation delta of Head relative to bind/rest pose in world Y-up space
    const qDelta = tmp.q2.copy(qWorld).multiply(hp.headRestInv);

    // 1. Exact world gravity vector (0, -1, 0) transformed into head-local bind space
    const qDeltaInv = tmp.q3.copy(qDelta).invert();
    const gLocal = tmp.v1.set(0, -1, 0).applyQuaternion(qDeltaInv);
    const gravDelta = tmp.v2.set(gLocal.x, gLocal.y + 1.0, gLocal.z);

    // 2. Exact 3D angular velocity (-omega) in head-local space for follow-through inertia
    const qStep = tmp.q4.copy(hp.qPrev).invert().multiply(qDelta);
    if (qStep.w < 0) qStep.set(-qStep.x, -qStep.y, -qStep.z, -qStep.w);
    const sinHalf = Math.sqrt(Math.max(0, 1.0 - qStep.w * qStep.w));
    const negOmega = tmp.v3.set(0, 0, 0);
    if (sinHalf > 1e-5 && dt > 1e-4) {
      const angle = 2.0 * Math.atan2(sinHalf, qStep.w);
      const speed = Math.min(angle / dt, 4.5);
      negOmega.set(-qStep.x / sinHalf * speed, -qStep.y / sinHalf * speed, -qStep.z / sinHalf * speed);
    }
    hp.qPrev.copy(qDelta);

    // 3. Coupled 3-tier chain solver, one chain per guide (upper / mid / tip)
    const stepDt = Math.min(dt, 0.025);
    const zoneSpecs = this._hairGuideSpecs;
    const tierK = [54.0, 36.0, 24.0];
    const tierC = [6.4,  5.2,  4.2];
    const tierGravAmp = [0.040, 0.095, 0.165];
    const tierLagAmp  = [0.28,  0.58,  0.95];
    const inertia = tmp.v4;
    const target = tmp.v5;
    const acc = tmp.v6;

    for (let zi = 0; zi < zoneSpecs.length; zi++) {
      const z = zoneSpecs[zi];
      const ch = hp.guides[zi];
      inertia.crossVectors(negOmega, z.anchor);
      for (let i = 0; i < 3; i++) {
        target.copy(gravDelta).multiplyScalar(tierGravAmp[i]).addScaledVector(inertia, tierLagAmp[i]);
        if (i > 0) target.addScaledVector(ch.pos[i - 1], 0.50);

        const kS = tierK[i] * z.stiffnessMul;
        const cD = tierC[i];
        acc.copy(target).sub(ch.pos[i]).multiplyScalar(kS).addScaledVector(ch.vel[i], -cD);
        ch.vel[i].addScaledVector(acc, stepDt);
        ch.pos[i].addScaledVector(ch.vel[i], stepDt);

        const maxLen = 0.032 + i * 0.034;
        if (ch.pos[i].lengthSq() > maxLen * maxLen) ch.pos[i].setLength(maxLen);
      }
    }

    // Chain nodes already live in the shared uniform array; push time + live headPitch
    // (for pitch-compensated neck/chest collision!)
    const livePitch = this.activeHeadPitch || 0;
    for (const u of this.hairPhysicsUniforms) {
      u.uHairTime.value = t;
      if (u.uHeadPitch) u.uHeadPitch.value = livePitch;
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    // Skip GPU/CPU work completely when browser tab is hidden (saves 100% GPU & battery!)
    if (this._tabHidden) return;
    const now = performance.now();
    // In-browser speech synthesis shares the GPU. Its load must not drag the resolution down, and while
    // nothing is audible yet, rendering every other frame roughly halves the wait for the first audio.
    this.resGovernor.paused = this._synthBusy;
    if (this._synthWaiting && now - this._synthWaitingSince < 6000) {
      this._skipFrame = !this._skipFrame;
      if (this._skipFrame) return;
    }
    if (this.resGovernor.update(now) !== null) this._onResize();
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    // Smooth category camera focus glide (cancels automatically if user drags OrbitControls)
    if (this.camFocus) {
      const k = 1 - Math.exp(-5.5 * dt);
      this.camera.position.lerp(this.camFocus.pos, k);
      this.controls.target.lerp(this.camFocus.target, k);
      if (this.camera.position.distanceTo(this.camFocus.pos) < 0.004) {
        this.camFocus = null;
      }
    }
    this.controls.update();

    const targets = {};
    const visionLive = this.visionTracking.active && this.visionTracking.faceDetected;
    let activeJaw = 0;

    if (visionLive) {
      // Live Local In-Browser Vision Mode: 1:1 52 ARKit blendshapes from webcam!
      this.sleep.lastActivityAt = t;
      for (const [k, v] of Object.entries(this.visionTracking.blendshapes)) {
        if (v > 0.002) targets[k] = v;
      }
      activeJaw = targets.jawOpen || 0;
    } else {
      // 1. Spontaneous eye blinking & autonomous idle / yawn / sleep-wake director
      const blinkVal = this._updateBlink(dt, t);
      if (!this.visionTracking.active) {
        this._updateIdleLife(dt, t);
      }
      const finalBlink = Math.max(blinkVal, this.sleep.blinkOverride || 0);
      targets.eyeBlinkLeft = finalBlink;
      targets.eyeBlinkRight = finalBlink;

      // 2. Multi-Muscle Human Facial Expression System (5 Distinct Anatomical Smiles + Full FACS Expressions!)
      if (this.mood === "smileSoft") {
      // Closed-lip Mona Lisa / Warm Polite Smile (gentle Zygomaticus Major + soft Buccinator dimples + relaxed eyes)
      targets.mouthSmileLeft = 0.38;
      targets.mouthSmileRight = 0.38;
      targets.mouthDimpleLeft = 0.22;
      targets.mouthDimpleRight = 0.22;
      targets.mouthPressLeft = 0.14;
      targets.mouthPressRight = 0.14;
      targets.cheekSquintLeft = 0.22;
      targets.cheekSquintRight = 0.22;
      targets.eyeSquintLeft = 0.10;
      targets.eyeSquintRight = 0.10;
      targets.browOuterUpLeft = 0.08;
      targets.browOuterUpRight = 0.08;
    } else if (this.mood === "happy") {
      // Authentic Duchenne Smile (Zygomaticus Major + Orbicularis Oculi smiling eyes + subtle flash of upper teeth!)
      targets.mouthSmileLeft = 0.56;
      targets.mouthSmileRight = 0.56;
      targets.cheekSquintLeft = 0.38;
      targets.cheekSquintRight = 0.38;
      targets.eyeSquintLeft = 0.16;
      targets.eyeSquintRight = 0.16;
      targets.jawOpen = 0.10;
      targets.mouthUpperUpLeft = 0.16;
      targets.mouthUpperUpRight = 0.16;
      targets.mouthDimpleLeft = 0.14;
      targets.mouthDimpleRight = 0.14;
      targets.browOuterUpLeft = 0.12;
      targets.browOuterUpRight = 0.12;
    } else if (this.mood === "smileBeam") {
      // Radiant Beaming Open-Tooth Grin (Zygomaticus Major + gentle Risorius + Levator/Depressor Labii + Duchenne!)
      targets.mouthSmileLeft = 0.68;
      targets.mouthSmileRight = 0.68;
      targets.mouthStretchLeft = 0.10;
      targets.mouthStretchRight = 0.10;
      targets.jawOpen = 0.20;
      targets.mouthUpperUpLeft = 0.26;
      targets.mouthUpperUpRight = 0.26;
      targets.mouthLowerDownLeft = 0.18;
      targets.mouthLowerDownRight = 0.18;
      targets.cheekSquintLeft = 0.46;
      targets.cheekSquintRight = 0.46;
      targets.eyeSquintLeft = 0.22;
      targets.eyeSquintRight = 0.22;
      targets.browOuterUpLeft = 0.18;
      targets.browOuterUpRight = 0.18;
      targets.browInnerUp = 0.08;
    } else if (this.mood === "smirk") {
      // Confident Asymmetric Coy Smirk (unilateral Zygomaticus + deep Buccinator cheek dimple + raised opposite brow!)
      targets.mouthSmileLeft = 0.54;
      targets.mouthSmileRight = 0.08;
      targets.mouthDimpleLeft = 0.44;
      targets.mouthDimpleRight = 0.10;
      targets.mouthLeft = 0.14;
      targets.mouthPressRight = 0.20;
      targets.cheekSquintLeft = 0.28;
      targets.eyeSquintLeft = 0.14;
      targets.browOuterUpRight = 0.30;
      targets.browDownLeft = 0.10;
    } else if (this.mood === "smileShy") {
      // Shy / Dimpled Pressed-Lip Smile (Buccinator + Risorius horizontal pull + Mentalis chin lift + soft brows!)
      targets.mouthSmileLeft = 0.28;
      targets.mouthSmileRight = 0.28;
      targets.mouthDimpleLeft = 0.48;
      targets.mouthDimpleRight = 0.48;
      targets.mouthStretchLeft = 0.14;
      targets.mouthStretchRight = 0.14;
      targets.mouthPressLeft = 0.38;
      targets.mouthPressRight = 0.38;
      targets.mouthShrugLower = 0.22;
      targets.cheekSquintLeft = 0.24;
      targets.cheekSquintRight = 0.24;
      targets.eyeSquintLeft = 0.12;
      targets.eyeSquintRight = 0.12;
      targets.browInnerUp = 0.20;
    } else if (this.mood === "laugh") {
      // Warm, genuine joyful laugh (bright crinkling Duchenne eyes + rhythmic open-tooth chuckle!)
      const chuckle = 0.5 + 0.5 * Math.sin(t * 8.5);
      targets.mouthSmileLeft = 0.62 + 0.06 * chuckle;
      targets.mouthSmileRight = 0.62 + 0.06 * chuckle;
      targets.cheekSquintLeft = 0.44 + 0.06 * chuckle;
      targets.cheekSquintRight = 0.44 + 0.06 * chuckle;
      targets.eyeSquintLeft = 0.22 + 0.05 * chuckle;
      targets.eyeSquintRight = 0.22 + 0.05 * chuckle;
      targets.jawOpen = 0.18 + 0.10 * chuckle;
      targets.mouthUpperUpLeft = 0.22;
      targets.mouthUpperUpRight = 0.22;
      targets.mouthLowerDownLeft = 0.16;
      targets.mouthLowerDownRight = 0.16;
      targets.mouthDimpleLeft = 0.16;
      targets.mouthDimpleRight = 0.16;
      targets.browOuterUpLeft = 0.14;
      targets.browOuterUpRight = 0.14;
    } else if (this.mood === "surprised") {
      targets.browInnerUp = 0.52;
      targets.browOuterUpLeft = 0.44;
      targets.browOuterUpRight = 0.44;
      targets.eyeWideLeft = 0.38;
      targets.eyeWideRight = 0.38;
      targets.jawOpen = 0.24;
      targets.mouthFunnel = 0.20;
    } else if (this.mood === "curious") {
      targets.browInnerUp = 0.20;
      targets.browOuterUpLeft = 0.44;
      targets.browDownRight = 0.12;
      targets.eyeSquintRight = 0.10;
      targets.mouthSmileLeft = 0.18;
      targets.mouthSmileRight = 0.06;
      targets.mouthLeft = 0.12;
    } else if (this.mood === "wink") {
      targets.eyeBlinkLeft = 0.96;
      targets.cheekSquintLeft = 0.28;
      targets.browDownLeft = 0.16;
      targets.browOuterUpRight = 0.18;
      targets.mouthSmileLeft = 0.44;
      targets.mouthSmileRight = 0.18;
      targets.mouthDimpleLeft = 0.20;
    } else if (this.mood === "thinking") {
      targets.browDownLeft = 0.26;
      targets.browDownRight = 0.16;
      targets.browInnerUp = 0.18;
      targets.eyeSquintLeft = 0.16;
      targets.eyeSquintRight = 0.16;
      targets.mouthPucker = 0.22;
      targets.mouthLeft = 0.18;
      targets.mouthShrugLower = 0.16;
    } else if (this.mood === "sad" || this.mood === "empathetic") {
      targets.browInnerUp = 0.48;
      targets.browDownLeft = 0.12;
      targets.browDownRight = 0.12;
      targets.mouthFrownLeft = 0.40;
      targets.mouthFrownRight = 0.40;
      targets.mouthShrugLower = 0.14;
      targets.eyeLookDownLeft = 0.26;
      targets.eyeLookDownRight = 0.26;
      targets.eyeSquintLeft = 0.10;
      targets.eyeSquintRight = 0.10;
    } else if (this.mood === "angry") {
      targets.browDownLeft = 0.64;
      targets.browDownRight = 0.64;
      targets.eyeSquintLeft = 0.24;
      targets.eyeSquintRight = 0.24;
      targets.noseSneerLeft = 0.28;
      targets.noseSneerRight = 0.28;
      targets.mouthPressLeft = 0.48;
      targets.mouthPressRight = 0.48;
      targets.mouthFrownLeft = 0.26;
      targets.mouthFrownRight = 0.26;
      targets.jawForward = 0.14;
    } else if (this.mood === "skeptical") {
      targets.browOuterUpRight = 0.54;
      targets.browDownLeft = 0.34;
      targets.eyeSquintLeft = 0.24;
      targets.eyeWideRight = 0.14;
      targets.mouthDimpleRight = 0.30;
      targets.mouthRight = 0.16;
      targets.mouthPressLeft = 0.20;
    } else if (this.mood === "kiss") {
      targets.mouthPucker = 0.62;
      targets.mouthFunnel = 0.16;
      targets.cheekSquintLeft = 0.16;
      targets.cheekSquintRight = 0.16;
      targets.eyeSquintLeft = 0.10;
      targets.eyeSquintRight = 0.10;
      targets.browInnerUp = 0.10;
    } else if (this.mood === "cheekPuff") {
      targets.cheekPuff = 0.68;
      targets.mouthPressLeft = 0.45;
      targets.mouthPressRight = 0.45;
      targets.mouthPucker = 0.18;
      targets.eyeWideLeft = 0.16;
      targets.eyeWideRight = 0.16;
      targets.browInnerUp = 0.16;
    } else if (this.mood === "focus") {
      // Attentive Engaged Focus (steady concentrated eyes, subtle listening brow focus, calm receptive lips!)
      targets.eyeSquintLeft = 0.15;
      targets.eyeSquintRight = 0.15;
      targets.browInnerUp = 0.12;
      targets.browDownLeft = 0.07;
      targets.browDownRight = 0.07;
      targets.cheekSquintLeft = 0.10;
      targets.cheekSquintRight = 0.10;
      targets.mouthSmileLeft = 0.11;
      targets.mouthSmileRight = 0.11;
      targets.mouthPressLeft = 0.08;
      targets.mouthPressRight = 0.08;
    } else {
      // Gentle relaxed natural rest + spontaneous idle mini-expressions while waiting for input!
      const microSmile = 0.06 + 0.03 * Math.sin(t * 0.7);
      targets.mouthSmileLeft = microSmile;
      targets.mouthSmileRight = microSmile;
      targets.eyeSquintLeft = 0.06;
      targets.eyeSquintRight = 0.06;
      for (const [mk, mv] of Object.entries(this.idleLife.morphs)) {
        targets[mk] = Math.max(targets[mk] || 0, mv);
      }
    }

    // Merge explicitly LLM-triggered speech gestures (e.g. [nod], [shake], [sigh], [eyeroll], [gasp]) cleanly on top!
    if (this.idleLife.active && this.idleLife.fromSpeech) {
      for (const [mk, mv] of Object.entries(this.idleLife.morphs)) {
        // Keep mouth/jaw clear when active speech visemes are driving articulation
        if (this.isSpeaking && (mk === "jawOpen" || mk.startsWith("mouth"))) continue;
        targets[mk] = Math.max(targets[mk] || 0, mv);
      }
    }

    if (this.state === "listening") {
      // Attentive listening Focus expression — deepens noticeably while the user is actively speaking!
      const fw = THREE.MathUtils.clamp(this.userSpeaking.blend, 0.35, 1.0);
      targets.eyeSquintLeft   = Math.max(targets.eyeSquintLeft || 0, 0.14 * fw);
      targets.eyeSquintRight  = Math.max(targets.eyeSquintRight || 0, 0.14 * fw);
      targets.browInnerUp     = Math.max(targets.browInnerUp || 0, 0.14 * fw);
      targets.browDownLeft    = Math.max(targets.browDownLeft || 0, 0.06 * fw);
      targets.browDownRight   = Math.max(targets.browDownRight || 0, 0.06 * fw);
      targets.cheekSquintLeft = Math.max(targets.cheekSquintLeft || 0, 0.10 * fw);
      targets.cheekSquintRight= Math.max(targets.cheekSquintRight || 0, 0.10 * fw);
      targets.mouthSmileLeft  = Math.max(targets.mouthSmileLeft || 0, 0.12);
      targets.mouthSmileRight = Math.max(targets.mouthSmileRight || 0, 0.12);
      targets.mouthPressLeft  = Math.max(targets.mouthPressLeft || 0, 0.07 * fw);
      targets.mouthPressRight = Math.max(targets.mouthPressRight || 0, 0.07 * fw);
    } else if (this.state === "thinking") {
      targets.browDownLeft = 0.22;
      targets.browDownRight = 0.14;
      targets.eyeSquintLeft = 0.16;
      targets.eyeSquintRight = 0.16;
      targets.mouthPucker = 0.14;
    }

    // 3. Silky Co-Articulated Speech Visemes (C1 Hann Bells + Smooth Audio Envelope + Zero Double-Jaw Stacking!)
    activeJaw = targets.jawOpen || 0;
    const as = this.audioLipSmooth;
    const rawRms  = this.audioLip.active ? Math.min(1, this.audioLip.rms * 3.0) : 0;
    const rawLow  = this.audioLip.active ? Math.min(1, this.audioLip.low * 2.4) : 0;
    const rawMid  = this.audioLip.active ? Math.min(1, this.audioLip.mid * 2.6) : 0;
    const rawHigh = this.audioLip.active ? Math.min(1, this.audioLip.high * 3.0) : 0;
    const followEnv = (cur, raw) => cur + (raw - cur) * (1 - Math.exp(-(raw > cur ? 13.0 : 6.8) * dt));
    as.rms  = followEnv(as.rms,  rawRms);
    as.low  = followEnv(as.low,  rawLow);
    as.mid  = followEnv(as.mid,  rawMid);
    as.high = followEnv(as.high, rawHigh);

    // Smooth continuous soft-knee vocal gate (eliminates hard rms > 0.04 snapping!)
    const vocalGate = THREE.MathUtils.smoothstep(as.rms, 0.02, 0.16);
    const visemeAccum = {};
    // Audio-aligned visemes already carry exact timing & loudness: they bypass the live amplitude gate
    // (a silent lip closure must not be faded out just because the sound is quiet at that moment)
    const exactAccum = {};
    let visemeTotal = 0;
    let anyActive = false;
    let exactActive = false;
    let roundAnticipation = 0;

    if (this.isSpeaking && this.visemeQueue.length > 0) {
      for (const item of this.visemeQueue) {
        if (t >= item.startTime && t <= item.endTime) {
          const prog = (t - item.startTime) / Math.max(item.endTime - item.startTime, 0.01);
          // C1-continuous raised-cosine (Hann) bell -> zero velocity kink at phoneme onset & release!
          const env = 0.5 - 0.5 * Math.cos(2.0 * Math.PI * prog);
          const w = item.strength * env;
          const accum = item.exact ? exactAccum : visemeAccum;
          accum[item.viseme] = (accum[item.viseme] || 0) + w;
          anyActive = true;
          if (item.exact) exactActive = true;
        } else if (
          (item.viseme === "viseme_O" || item.viseme === "viseme_U" || item.viseme === "viseme_CH") &&
          item.startTime > t &&
          item.startTime - t < 0.11
        ) {
          // Real human anticipatory lip-rounding co-articulation (~110 ms look-ahead before O/U/SH!)
          const lead = 1.0 - (item.startTime - t) / 0.11;
          roundAnticipation = Math.max(roundAnticipation, lead * lead * 0.24 * item.strength);
        }
      }
      if (!anyActive && t > this.visemeQueue[this.visemeQueue.length - 1].endTime + 0.25) {
        this.speakingEnergy = Math.max(0, this.speakingEnergy - dt * 2.6);
      }
    } else if (!this.audioLip.active) {
      this.speakingEnergy = Math.max(0, this.speakingEnergy - dt * 3.2);
    }

    if (this.audioLip.active) {
      // Smoothly modulate co-articulated phoneme shapes by live audio amplitude (and gently blend formants)
      const audioScale = 0.34 + 0.66 * vocalGate;
      for (const k of Object.keys(visemeAccum)) {
        visemeAccum[k] *= audioScale;
      }
      // Subtle formant fill when audio is active without conflicting with scheduled phonemes
      const fillAmt = (exactActive ? 0.08 : (anyActive ? 0.22 : 0.62)) * vocalGate;
      visemeAccum.viseme_aa = (visemeAccum.viseme_aa || 0) + as.low * 0.36 * fillAmt;
      visemeAccum.viseme_E  = (visemeAccum.viseme_E  || 0) + as.mid * 0.32 * fillAmt;
      visemeAccum.viseme_O  = (visemeAccum.viseme_O  || 0) + Math.max(0, as.low - as.mid * 0.45) * 0.34 * fillAmt;
      visemeAccum.viseme_SS = (visemeAccum.viseme_SS || 0) + as.high * 0.28 * fillAmt;
      this.speakingEnergy += (Math.max(vocalGate, anyActive ? 0.55 : 0.0) - this.speakingEnergy) * (1 - Math.exp(-5.0 * dt));
    }

    // Emotional mouth yielding during speech: mood expressions still color eyes/brows/corners,
    // while conflicting lip-locking morphs (mouthPress/mouthPucker/heavy frown) yield so speech reads clearly!
    const speechYield = THREE.MathUtils.clamp(this.speakingEnergy * (anyActive || vocalGate > 0.05 ? 1.0 : 0.55), 0, 1);
    if (speechYield > 0.01) {
      for (const k of ["mouthPressLeft", "mouthPressRight"]) {
        if (targets[k]) targets[k] *= 1.0 - 0.80 * speechYield;
      }
      if (targets.mouthPucker) targets.mouthPucker *= 1.0 - 0.65 * speechYield;
      for (const k of ["mouthFrownLeft", "mouthFrownRight", "mouthSmileLeft", "mouthSmileRight"]) {
        if (targets[k]) targets[k] *= 1.0 - 0.35 * speechYield;
      }
    }

    this._exactSpeech = exactActive;
    for (const [vk, vv] of Object.entries(exactAccum)) visemeAccum[vk] = (visemeAccum[vk] || 0) + vv;
    // Bilabial (p, b, m) and labiodental (f, v) closures cleanly override competing open vowels/jaw!
    const lipClosure = Math.min(1, visemeAccum.viseme_PP || 0);
    const ffSeal = Math.min(0.85, (visemeAccum.viseme_FF || 0) * 0.85);
    const closeOverride = Math.max(lipClosure, ffSeal * 0.72);
    if (lipClosure > 0.01) {
      for (const vk of Object.keys(visemeAccum)) {
        if (vk !== "viseme_PP") visemeAccum[vk] *= 1.0 - lipClosure;
      }
    } else if (ffSeal > 0.01) {
      for (const vk of Object.keys(visemeAccum)) {
        if (vk !== "viseme_FF") visemeAccum[vk] *= 1.0 - ffSeal * 0.78;
      }
    }

    // Normalize total stacked viseme weights so jaw NEVER over-opens or snaps when overlapping!
    for (const v of Object.values(visemeAccum)) visemeTotal += v;
    const normMul = visemeTotal > 0.90 ? (0.90 / visemeTotal) : 1.0;
    for (const [vk, vv] of Object.entries(visemeAccum)) {
      const wNorm = vv * normMul;
      if (wNorm > 0.002) {
        targets[vk] = Math.max(targets[vk] || 0, wNorm);
        activeJaw = Math.max(activeJaw, wNorm * 0.38);
      }
    }
    // Apply anticipatory lip rounding ahead of upcoming O/U/SH vowels (suppressed during bilabial closure)
    if (roundAnticipation > 0.005 && closeOverride < 0.4) {
      const ant = roundAnticipation * (1.0 - closeOverride);
      targets.mouthPucker = Math.max(targets.mouthPucker || 0, ant * 0.85);
      targets.mouthFunnel = Math.max(targets.mouthFunnel || 0, ant * 0.65);
    }
    // Gentle jaw support strictly complementary to viseme jaw (never double-stacks or flaps!)
    if (this.audioLip.active && vocalGate > 0.01) {
      const extraJaw = Math.max(0, vocalGate * 0.24 - visemeTotal * normMul * 0.26);
      targets.jawOpen = Math.max(targets.jawOpen || 0, extraJaw);
      activeJaw = Math.max(activeJaw, targets.jawOpen);
    }
    // ...and the jaw comes up cleanly on bilabial/labiodental seals!
    if (closeOverride > 0.01 && targets.jawOpen) {
      targets.jawOpen *= 1.0 - closeOverride;
      activeJaw *= 1.0 - closeOverride;
    }
    // Subtle natural organic speech asymmetry (real human mouths aren't 100% mirror-symmetric!)
    if (speechYield > 0.08 && !visionLive) {
      const asym = Math.sin(t * 1.45) * 0.045 * speechYield;
      if (asym > 0) {
        targets.mouthSmileLeft = (targets.mouthSmileLeft || 0) + asym;
        targets.jawLeft = Math.max(targets.jawLeft || 0, asym * 0.45);
      } else {
        targets.mouthSmileRight = (targets.mouthSmileRight || 0) - asym;
        targets.jawRight = Math.max(targets.jawRight || 0, -asym * 0.45);
      }
    }
    if (this.speakingEnergy > 0.02) {
      // Smooth organic expressive brow phrasing during speech
      const browBounce = 0.13 * (0.5 + 0.5 * Math.sin(t * 2.4)) * this.speakingEnergy;
      targets.browInnerUp = Math.max(targets.browInnerUp || 0, browBounce);
      targets.browOuterUpLeft = Math.max(targets.browOuterUpLeft || 0, browBounce * 0.75);
      targets.browOuterUpRight = Math.max(targets.browOuterUpRight || 0, browBounce * 0.75);
    }
    } // end non-vision branch

    // 4. Dynamic Neck Biomechanics (Contralateral SCM Tendon Tension on Head Turn + Periodic Laryngeal Swallow!)
    const yawTurn = this.activeHeadYaw || 0;
    targets.neckTurnLeft  = Math.min(1, Math.max(0,  yawTurn * 2.6));
    targets.neckTurnRight = Math.min(1, Math.max(0, -yawTurn * 2.6));
    const sw = this.swallow;
    if (!sw.active && t >= sw.nextAt && !this.isSpeaking && this.sleep.phase === "awake") {
      sw.active = true;
      sw.elapsed = 0;
      sw.duration = 0.68 + Math.random() * 0.22;
    }
    let swallowW = 0;
    if (sw.active) {
      sw.elapsed += dt;
      const sp = Math.min(1, sw.elapsed / sw.duration);
      // Fast natural laryngeal rise (first 38%) followed by smooth descent
      swallowW = sp < 0.38 ? Math.sin((sp / 0.38) * Math.PI * 0.5) : Math.cos(((sp - 0.38) / 0.62) * Math.PI * 0.5);
      swallowW = Math.max(0, swallowW) * 0.88;
      if (sp >= 1) {
        sw.active = false;
        sw.nextAt = t + 11.0 + Math.random() * 14.0;
      }
    } else if (this.isSpeaking) {
      // Subtle vocal-cord / laryngeal vertical resonance during speech!
      swallowW = (0.12 + 0.14 * (0.5 + 0.5 * Math.sin(t * 5.2))) * this.speakingEnergy;
    }
    targets.neckSwallow = Math.max(swallowW, targets.neckSwallow || 0);

    // Smoothly blend appearance colors, shaders, 3D face morphs & holographic scanline transitions!
    this._updateStyleTransitions(dt);

    // Couple eyeBlink with eyeSquint/cheekSquint & eye-shape morphs so closed eyelids NEVER pass
    // through each other or detach/fold the eyelashes during yawns, sneezes, coughs, sleep, or winks!
    const aw = this.currentAppearanceWeights;
    const blinkScale = THREE.MathUtils.clamp(
      1.0
        - 0.10 * (aw.morph_masculine || 0)
        - 0.06 * (aw.morph_eye_fold || 0)
        + 0.28 * (aw.morph_eyes_large || 0),
      0.86,
      1.26
    );
    for (const side of ["Left", "Right"]) {
      const bKey = `eyeBlink${side}`;
      const sqKey = `eyeSquint${side}`;
      const csKey = `cheekSquint${side}`;
      const bRaw = targets[bKey] || 0;
      if (bRaw > 0.01) {
        if (targets[sqKey]) {
          targets[sqKey] *= (1.0 - THREE.MathUtils.clamp(bRaw, 0, 1) * 0.92);
        }
        if (targets[csKey] && bRaw > 0.45) {
          targets[csKey] *= (1.0 - THREE.MathUtils.clamp((bRaw - 0.45) / 0.55, 0, 1) * 0.58);
        }
        targets[bKey] = bRaw * blinkScale;
      }
    }

    // Anatomical follow-through: lids track the eyeball, soft tissue lags the skull (uses last frame's rig pose)
    // Painted hair roots follow the active hairline and the scalp's (animated) root colour
    const rootSel = this.hairRootUniforms.uHairRootSel.value;
    const hairBase = HAIR_STYLE_BASE[this.activeHairStyle];
    rootSel.set(hairBase === "long" ? 1 : 0, hairBase === "medium" ? 1 : 0, hairBase === "short" ? 1 : 0, hairBase === "slick" ? 1 : 0);
    if (this.scalpMaterials[0]) this.hairRootUniforms.uHairRootColor.value.copy(this.scalpMaterials[0].color);

    // Full-face organic micro-expressions across every facial muscle group (speech prosody + idle life!)
    this.microExpressions.apply(targets, dt, t, {
      mood: this.mood,
      state: this.state,
      isSpeaking: this.isSpeaking,
      speakingEnergy: this.speakingEnergy,
      rms: this.audioLipSmooth.rms,
      low: this.audioLipSmooth.low,
      mid: this.audioLipSmooth.mid,
      high: this.audioLipSmooth.high,
      breath: Math.sin(t * 1.35),
      dramaticActive: Boolean(this.idleLife.dramaticFx),
      isAsleep: this.sleep.phase !== "awake",
      visionLive,
    });

    this.secondaryMotion.apply(targets, dt, {
      headYaw: this.activeHeadYaw,
      headPitch: this.activeHeadPitch,
      eyeYaw: this.activeEyeYaw,
      eyePitch: this.activeEyePitch,
    }, !visionLive);

    // Smoothly blend morph targets (silky spring co-articulation during speech, snappy for dramatic reactions & live webcam!)
    const dramaticFx = this.idleLife.dramaticFx;
    const morphRate = visionLive ? 26 : ((dramaticFx && dramaticFx.fastMorph) ? 22.0 : (this.isSpeaking ? 13.5 : 10.5));
    this._updateMorphSmooth(targets, dt, morphRate);

    // Automatically relax 3D open-eye lash glam extension completely during blink/yawn/nap/wink!
    const maxBlink = THREE.MathUtils.clamp(Math.max(this.currentWeights.eyeBlinkLeft || 0, this.currentWeights.eyeBlinkRight || 0), 0, 1);
    const effectiveLashGlam = this.currentLashLength * (1.0 - maxBlink);
    if (Math.abs(effectiveLashGlam - this._lastEffectiveLashGlam) > 0.0005) {
      this._lastEffectiveLashGlam = effectiveLashGlam;
      this._setMorphImmediate("morph_lash_glam", effectiveLashGlam);
    }

    // Drive Dynamic Expression Tension Wrinkles & Living Emotional Cheek Flush from live muscle weights!
    const cw = this.currentWeights;
    const tForehead = Math.min(1, (cw.browInnerUp || 0) * 0.9 + Math.max(cw.browOuterUpLeft || 0, cw.browOuterUpRight || 0) * 0.65);
    const tFrown    = Math.min(1, Math.max(cw.browDownLeft || 0, cw.browDownRight || 0) * 1.1 + Math.max(cw.noseSneerLeft || 0, cw.noseSneerRight || 0) * 0.8);
    const tSmile    = Math.min(1, Math.max(cw.mouthSmileLeft || 0, cw.mouthSmileRight || 0) * 0.85 + Math.max(cw.cheekSquintLeft || 0, cw.cheekSquintRight || 0) * 0.95 + Math.max(cw.eyeSquintLeft || 0, cw.eyeSquintRight || 0) * 0.65);
    const targetFlush = visionLive
      ? Math.min(0.45, Math.max(cw.mouthSmileLeft || 0, cw.mouthSmileRight || 0) * 0.55)
      : (dramaticFx && typeof dramaticFx.flush === "number") ? dramaticFx.flush
      : (this.mood === "laugh" || this.mood === "kiss" || this.mood === "smileBeam" || this.mood === "smileShy") ? 0.55
      : (this.mood === "happy" || this.mood === "smileSoft" || this.mood === "smirk" || this.mood === "wink" || this.sleep.phase === "waking") ? 0.34
      : 0.0;
    this.dynamicFlush += (targetFlush - this.dynamicFlush) * (1 - Math.exp(-3.5 * dt));
    const curMasc = THREE.MathUtils.clamp(this.currentAppearanceWeights.morph_masculine || 0, 0, 1);
    for (const u of this.skinDetailUniforms) {
      if (u.uTension) u.uTension.value.set(tForehead, tFrown, tSmile);
      if (u.uDynamicFlush) u.uDynamicFlush.value = this.dynamicFlush;
      if (u.uMasculine) u.uMasculine.value = curMasc;
    }

    // Update 10-bone skeletal rig
    this._updateSkeletalLife(dt, t, activeJaw);

    // Update real-time secondary hair physics (gravity pendulum + rotational inertia!)
    this._updateHairPhysics(dt, t);

    if (this.composer) {
      if (this.gradePass) this.gradePass.uniforms.uTime.value = t;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
