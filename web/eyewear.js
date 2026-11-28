/**
 * Procedural 3D PBR Eyewear Rig for the Talking-Head Avatar.
 *
 * Builds anatomically fitted, studio-grade 3D glasses attached directly to the
 * Head bone (in avatar rest-pose meters), auto-measuring the active head & ear
 * geometry so nose pads rest cleanly on the bridge, lenses clear eyelashes &
 * brows, and temple arms sweep smoothly over the tops of both ears.
 */
import * as THREE from "three";

export const EYEWEAR_STYLES = {
  none:        { label: "None" },
  analyst:     { label: "Analyst Round" },
  navigator:   { label: "Gold Navigator" },
  wayfarer:    { label: "Executive Wayfarer" },
  browline:    { label: "Browline" },
  rectangular: { label: "Titanium Rect" },
  aviator:     { label: "Aviator" },
  cat_eye:     { label: "Studio Cat-Eye" },
};

export const EYEWEAR_COLORS = {
  black:    { label: "Obsidian Black", hex: 0x16181d, metalness: 0.14, roughness: 0.24, clearcoat: 0.72 },
  tortoise: { label: "Havana Tortoise", hex: 0x5c3317, metalness: 0.06, roughness: 0.20, clearcoat: 0.85, pattern: "tortoise" },
  gold:     { label: "Champagne Gold", hex: 0xdcb872, metalness: 0.90, roughness: 0.20, clearcoat: 0.35 },
  gunmetal: { label: "Gunmetal Titanium", hex: 0x4b5360, metalness: 0.88, roughness: 0.26, clearcoat: 0.30 },
  silver:   { label: "Brushed Silver", hex: 0xd4dbe4, metalness: 0.94, roughness: 0.18, clearcoat: 0.35 },
  navy:     { label: "Executive Navy", hex: 0x17284a, metalness: 0.18, roughness: 0.22, clearcoat: 0.78 },
  brand:    { label: "Brand Accent", hex: 0xf05a28, metalness: 0.28, roughness: 0.24, clearcoat: 0.75 },
};

export const EYEWEAR_LENSES = {
  clear_ar:   { label: "Clear AR",     tint: 0xf4fbff, opacity: 0.10, arColor: 0x62f0d0, roughness: 0.04, gradient: false },
  blue_light: { label: "Blue-Light",   tint: 0xfff5e2, opacity: 0.18, arColor: 0x60a5fa, roughness: 0.04, gradient: false },
  smoke:      { label: "Dark Sun",     tint: 0x14171d, opacity: 0.80, arColor: 0x94a3b8, roughness: 0.05, gradient: false },
  amber_grad: { label: "Amber Grad",   tint: 0x8b4a1c, opacity: 0.56, arColor: 0xfbbf24, roughness: 0.05, gradient: true },
  indigo:     { label: "Nordic Slate", tint: 0x1e3558, opacity: 0.44, arColor: 0x38bdf8, roughness: 0.04, gradient: true },
};

let _cachedTortoiseTex = null;
function getTortoiseTexture() {
  if (_cachedTortoiseTex) return _cachedTortoiseTex;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#2b160a";
  ctx.fillRect(0, 0, 256, 256);
  // Deterministic mottled Havana tortoiseshell flecks
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const palette = ["#8f4a16", "#c47426", "#42200c", "#d89236", "#1d0e06", "#a85c1b"];
  for (let i = 0; i < 160; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rx = 6 + rand() * 22;
    const ry = 4 + rand() * 14;
    const rot = rand() * Math.PI;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    ctx.globalAlpha = 0.42 + rand() * 0.45;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(3, 3);
  _cachedTortoiseTex = tex;
  return tex;
}

const _cachedGradTextures = new Map();
function getGradientAlphaTexture(topAlpha, bottomAlpha) {
  const key = `${topAlpha.toFixed(2)}_${bottomAlpha.toFixed(2)}`;
  if (_cachedGradTextures.has(key)) return _cachedGradTextures.get(key);
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  const tVal = Math.round(topAlpha * 255);
  const bVal = Math.round(bottomAlpha * 255);
  g.addColorStop(0.0, `rgb(${tVal},${tVal},${tVal})`);
  g.addColorStop(0.55, `rgb(${Math.round((tVal * 0.65 + bVal * 0.35))},${Math.round((tVal * 0.65 + bVal * 0.35))},${Math.round((tVal * 0.65 + bVal * 0.35))})`);
  g.addColorStop(1.0, `rgb(${bVal},${bVal},${bVal})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  _cachedGradTextures.set(key, tex);
  return tex;
}

/**
 * Sample a smooth closed 2D lens contour in local lens-plane coordinates (u = outward +X, v = +Y up).
 * Returns N points ordered CCW.
 */
function sampleLensContour(style, n = 64) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    let u = 0;
    let v = 0;

    if (style === "analyst") {
      // Classic Nordic panto/round frame (slightly fuller bottom, gently flattened brow)
      const rx = 0.0226;
      const ry = 0.0205;
      u = ca * rx;
      v = sa * ry;
      if (sa > 0) v *= (0.94 + 0.06 * Math.abs(ca));
      else v *= 1.03;
      // Subtle keystone narrowing toward outer bottom
      u *= (1.0 - 0.04 * Math.max(0, -sa));
    } else if (style === "wayfarer") {
      // Iconic sculpted rectangular-trapezoid executive acetate silhouette
      const p = 3.4;
      const sgnC = Math.sign(ca);
      const sgnS = Math.sign(sa);
      const su = sgnC * Math.pow(Math.abs(ca), 2 / p);
      const sv = sgnS * Math.pow(Math.abs(sa), 2 / p);
      u = su * 0.0246;
      v = sv * 0.0178;
      // Subtle wider top brow & gently tapered lower rim
      u *= (1.0 + 0.06 * sv);
      // Slight upward outer wing flare
      v += Math.max(0, su) * 0.0014 * (sv > 0 ? 1.0 : 0.4);
    } else if (style === "browline") {
      // Clubmaster / Browline: crisp upper brow + softly rounded lower rim
      const pTop = 3.6;
      const pBot = 2.3;
      const p = sa >= 0 ? pTop : pBot;
      const su = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / p);
      const sv = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / p);
      u = su * 0.0240;
      v = sv * (sa >= 0 ? 0.0172 : 0.0192);
      u *= (1.0 + 0.05 * Math.max(0, sv));
    } else if (style === "rectangular") {
      // Modern slim titanium rectangular frame
      const p = 4.2;
      const su = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / p);
      const sv = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / p);
      u = su * 0.0244;
      v = sv * 0.0148;
      v += su * 0.0007;
    } else if (style === "navigator") {
      // Delicate modern Scandinavian double-bridge optical Navigator (softly rounded aviator-rectangle silhouette!)
      const pTop = 3.1;
      const pBot = 2.15;
      const p = sa >= 0 ? pTop : pBot;
      const su = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / p);
      const sv = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / p);
      u = su * 0.0234;
      if (sa >= 0) {
        // Softly arched slender navigator brow line sitting neatly below eyebrows
        v = sv * 0.0156 + Math.max(0, -su) * 0.0007;
      } else {
        // Organic softly rounded optical aviator drop framing upper cheekbones
        const outerDrop = THREE.MathUtils.clamp((ca + 0.28) * 0.78, 0, 1);
        v = sv * (0.0192 + 0.0022 * outerDrop);
        u *= (0.97 + 0.03 * outerDrop);
      }
    } else if (style === "aviator") {
      // Classic pilot teardrop dipping slightly toward outer cheek
      const rx = 0.0252;
      const ry = 0.0212;
      u = ca * rx;
      v = sa * ry;
      if (sa > 0) {
        // Flatter crisp aviator top bar
        v = Math.pow(sa, 0.72) * 0.0168;
      } else {
        // Teardrop drop biased toward outer temple (u > 0)
        const outerBias = THREE.MathUtils.clamp((ca + 0.35) * 0.85, 0, 1);
        v = -Math.pow(-sa, 0.92) * (0.0185 + 0.0055 * outerBias);
        u *= (0.96 + 0.05 * outerBias);
      }
    } else if (style === "cat_eye") {
      // Refined studio cat-eye with flattering outer brow lift
      const p = sa >= 0 ? 3.0 : 2.2;
      const su = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / p);
      const sv = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / p);
      u = su * 0.0242;
      v = sv * (sa >= 0 ? 0.0168 : 0.0182);
      // Graceful upswept outer corner
      const wing = Math.max(0, su) * Math.max(0, sv + 0.25);
      v += wing * 0.0046;
      u += wing * 0.0022;
    }

    pts.push(new THREE.Vector2(u, v));
  }
  return pts;
}

/**
 * Measure exact rest-pose facial landmarks from Avatar_Head and Avatar_Ear_L/R
 * so eyewear fits seamlessly without clipping the nose bridge, brows, or ears.
 */
function measureFaceLandmarks(headMesh, earMeshL) {
  const defaults = {
    eyeX: 0.0308,
    eyeY: 0.0205,
    bridgeZ: 0.0865,
    browZ: 0.0845,
    templeX: 0.0720,
    earTopX: 0.0745,
    earTopY: 0.0275,
    earTopZ: -0.0085,
  };
  if (!headMesh?.geometry?.attributes?.position) return defaults;

  const pos = headMesh.geometry.attributes.position;
  let maxBridgeZ = -Infinity;
  let maxBrowZ = -Infinity;
  let maxTempleX = -Infinity;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(x);
    // Nasion / upper nose bridge (right where nose pads & bridge sit!)
    if (ax < 0.0055 && y > 0.016 && y < 0.025 && z > 0.04) {
      if (z > maxBridgeZ) maxBridgeZ = z;
    }
    // Supraorbital brow ridge
    if (ax > 0.018 && ax < 0.044 && y > 0.031 && y < 0.044 && z > 0.04) {
      if (z > maxBrowZ) maxBrowZ = z;
    }
    // Temporal width just ahead of ears
    if (y > 0.012 && y < 0.034 && z > -0.010 && z < 0.035) {
      if (ax > maxTempleX) maxTempleX = ax;
    }
  }

  const out = { ...defaults };
  if (Number.isFinite(maxBridgeZ) && maxBridgeZ > 0.06 && maxBridgeZ < 0.115) out.bridgeZ = maxBridgeZ;
  if (Number.isFinite(maxBrowZ) && maxBrowZ > 0.06 && maxBrowZ < 0.115) out.browZ = maxBrowZ;
  if (Number.isFinite(maxTempleX) && maxTempleX > 0.058 && maxTempleX < 0.092) out.templeX = maxTempleX;

  if (earMeshL?.geometry?.attributes?.position) {
    const ep = earMeshL.geometry.attributes.position;
    let topY = -Infinity;
    let bestX = out.earTopX;
    let bestZ = out.earTopZ;
    for (let i = 0; i < ep.count; i++) {
      const x = ep.getX(i);
      const y = ep.getY(i);
      const z = ep.getZ(i);
      if (y > topY) {
        topY = y;
        bestX = Math.abs(x);
        bestZ = z;
      }
    }
    if (Number.isFinite(topY) && topY > 0.005 && topY < 0.06) {
      // Groove sits right where the superior ear meets the temple (~3mm below very top of helix, slightly inward)
      out.earTopY = topY - 0.0035;
      out.earTopX = Math.max(out.templeX + 0.0025, bestX - 0.0045);
      out.earTopZ = bestZ - 0.002;
    }
  }
  return out;
}

export class EyewearRig {
  constructor() {
    this.anchor = new THREE.Group();
    this.anchor.name = "Avatar_Eyewear_Anchor";
    this.fitGroup = new THREE.Group();
    this.fitGroup.name = "Avatar_Eyewear_Fit";
    this.anchor.add(this.fitGroup);

    this.activeStyle = "none";
    this.activeColor = "black";
    this.activeLens = "clear_ar";
    this.brandAccentHex = 0xf05a28;
    this.landmarks = measureFaceLandmarks(null, null);

    this.frameMeshes = [];
    this.metalMeshes = [];
    this.lensMeshes = [];
    this.builtGroup = null;

    this.frameMat = this._makeFrameMaterial("black");
    this.metalMat = new THREE.MeshPhysicalMaterial({
      color: 0xcfd6df,
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.35,
      envMapIntensity: 0.95,
    });
    this.padMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4ece4,
      transparent: true,
      opacity: 0.52,
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 0.4,
      depthWrite: false,
    });
    this.lensMat = this._makeLensMaterial("clear_ar");
  }

  attachToHead(headBone, avatarRoot, headMesh, earMeshL) {
    if (!headBone || !avatarRoot) return;
    if (this.anchor.parent) this.anchor.parent.remove(this.anchor);
    this.landmarks = measureFaceLandmarks(headMesh, earMeshL);

    avatarRoot.updateMatrixWorld(true);
    const localM = new THREE.Matrix4()
      .copy(headBone.matrixWorld)
      .invert()
      .multiply(avatarRoot.matrixWorld);
    this.anchor.matrixAutoUpdate = false;
    this.anchor.matrix.copy(localM);
    this.anchor.matrixWorldNeedsUpdate = true;
    headBone.add(this.anchor);

    this._rebuildGeometry();
  }

  setStyle(style) {
    if (!(style in EYEWEAR_STYLES)) return;
    if (this.activeStyle === style && this.builtGroup) return;
    this.activeStyle = style;
    this._rebuildGeometry();
  }

  setColor(colorKey) {
    if (!(colorKey in EYEWEAR_COLORS)) return;
    this.activeColor = colorKey;
    this._applyFrameMaterial();
  }

  setLens(lensKey) {
    if (!(lensKey in EYEWEAR_LENSES)) return;
    this.activeLens = lensKey;
    this._applyLensMaterial();
  }

  setBrandAccentColor(hex) {
    if (typeof hex === "number") {
      this.brandAccentHex = hex;
      if (this.activeColor === "brand") this._applyFrameMaterial();
    }
  }

  /**
   * Dynamically adapt eyewear width & bridge depth to live facial structure morphs
   * so frames stay cleanly seated on both feminine & masculine faces!
   */
  updateMorphFit(morphs = {}) {
    const masc = morphs.morph_masculine || 0;
    const faceWide = morphs.morph_face_wide || 0;
    const noseHigh = morphs.morph_nose_bridge_high || 0;
    const midProj = morphs.morph_midface_project || 0;
    const browProm = morphs.morph_brow_prominent || 0;

    const sx = 1.0 + masc * 0.032 + faceWide * 0.048;
    const sy = 1.0 + masc * 0.010;
    const dz = masc * 0.0022 + noseHigh * 0.0028 + midProj * 0.0024 + browProm * 0.0018;
    const dy = masc * 0.0008;

    this.fitGroup.scale.set(sx, sy, 1.0);
    this.fitGroup.position.set(0, dy, dz);
  }

  _makeFrameMaterial(colorKey) {
    const spec = EYEWEAR_COLORS[colorKey] || EYEWEAR_COLORS.black;
    const isBrand = colorKey === "brand";
    const mat = new THREE.MeshPhysicalMaterial({
      color: isBrand ? this.brandAccentHex : spec.hex,
      metalness: spec.metalness,
      roughness: spec.roughness,
      clearcoat: spec.clearcoat,
      clearcoatRoughness: 0.14,
      envMapIntensity: spec.metalness > 0.5 ? 1.05 : 0.72,
    });
    if (spec.pattern === "tortoise") {
      mat.map = getTortoiseTexture();
      mat.color.setHex(0xffffff);
    }
    return mat;
  }

  _applyFrameMaterial() {
    const spec = EYEWEAR_COLORS[this.activeColor] || EYEWEAR_COLORS.black;
    const isBrand = this.activeColor === "brand";
    const isMetalStyle = this.activeStyle === "analyst" || this.activeStyle === "aviator" || this.activeStyle === "navigator" || this.activeStyle === "rectangular";

    if (spec.pattern === "tortoise") {
      this.frameMat.map = getTortoiseTexture();
      this.frameMat.color.setHex(0xffffff);
    } else {
      this.frameMat.map = null;
      this.frameMat.color.setHex(isBrand ? this.brandAccentHex : spec.hex);
    }
    this.frameMat.metalness = isMetalStyle ? Math.max(spec.metalness, 0.72) : spec.metalness;
    this.frameMat.roughness = isMetalStyle ? Math.min(spec.roughness, 0.24) : spec.roughness;
    this.frameMat.clearcoat = spec.clearcoat;
    this.frameMat.envMapIntensity = this.frameMat.metalness > 0.5 ? 1.05 : 0.72;
    this.frameMat.needsUpdate = true;

    // Hardware & lower wire-rim accent coordinates harmoniously with chosen frame finish
    if (this.activeColor === "gold" || this.activeColor === "tortoise") {
      this.metalMat.color.setHex(0xd4b068);
    } else if (this.activeColor === "black" || this.activeColor === "gunmetal") {
      this.metalMat.color.setHex(0x7c8492);
    } else {
      this.metalMat.color.setHex(0xd4dbe4);
    }
    this.metalMat.needsUpdate = true;
  }

  _makeLensMaterial(lensKey) {
    const spec = EYEWEAR_LENSES[lensKey] || EYEWEAR_LENSES.clear_ar;
    const mat = new THREE.MeshPhysicalMaterial({
      color: spec.tint,
      transparent: true,
      opacity: spec.opacity,
      roughness: spec.roughness,
      metalness: 0.0,
      reflectivity: 0.92,
      ior: 1.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.15,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this._patchARShader(mat, spec);
    return mat;
  }

  _patchARShader(mat, spec) {
    const arColor = new THREE.Color(spec.arColor || 0x4ef0c8);
    mat.userData.uARColor = { value: arColor };
    mat.userData.uARStrength = { value: spec.opacity < 0.3 ? 0.34 : 0.22 };
    mat.customProgramCacheKey = () => "avatar_eyewear_lens_ar_v1";
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uARColor = mat.userData.uARColor;
      shader.uniforms.uARStrength = mat.userData.uARStrength;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
           uniform vec3 uARColor;
           uniform float uARStrength;`
        )
        .replace(
          "#include <lights_fragment_end>",
          `#include <lights_fragment_end>
           // Realistic optical anti-reflective (AR) multi-coating Fresnel sheen + studio softbox reflection!
           vec3 Vl = normalize(geometryViewDir);
           float ndvL = clamp(abs(dot(normalize(normal), Vl)), 0.0, 1.0);
           float fresL = pow(1.0 - ndvL, 3.2);
           reflectedLight.indirectSpecular += uARColor * (fresL * uARStrength);
           #if NUM_DIR_LIGHTS > 0
           {
             vec3 H0 = normalize(directionalLights[0].direction + Vl);
             float sp0 = pow(max(dot(normalize(normal), H0), 0.0), 140.0);
             reflectedLight.directSpecular += mix(vec3(1.0), uARColor, 0.35) * directionalLights[0].color * (sp0 * 0.24);
           }
           #endif`
        );
    };
  }

  _applyLensMaterial() {
    const spec = EYEWEAR_LENSES[this.activeLens] || EYEWEAR_LENSES.clear_ar;
    this.lensMat.color.setHex(spec.tint);
    this.lensMat.opacity = spec.gradient ? 1.0 : spec.opacity;
    this.lensMat.roughness = spec.roughness;
    this.lensMat.alphaMap = spec.gradient
      ? getGradientAlphaTexture(Math.min(0.92, spec.opacity * 1.25), Math.max(0.10, spec.opacity * 0.28))
      : null;
    if (this.lensMat.userData.uARColor) {
      this.lensMat.userData.uARColor.value.setHex(spec.arColor || 0x4ef0c8);
      this.lensMat.userData.uARStrength.value = spec.opacity < 0.3 ? 0.34 : 0.22;
    }
    this.lensMat.needsUpdate = true;
  }

  _disposeCurrent() {
    if (!this.builtGroup) return;
    this.builtGroup.traverse((o) => {
      if (o.isMesh && o.geometry) o.geometry.dispose();
    });
    this.fitGroup.remove(this.builtGroup);
    this.builtGroup = null;
    this.frameMeshes = [];
    this.metalMeshes = [];
    this.lensMeshes = [];
  }

  _rebuildGeometry() {
    this._disposeCurrent();
    if (this.activeStyle === "none") return;

    this._applyFrameMaterial();
    this._applyLensMaterial();

    const style = this.activeStyle;
    const L = this.landmarks;
    const g = new THREE.Group();
    g.name = `Eyewear_${style}`;

    // Front lens plane sits cleanly ~10mm ahead of cornea & kisses nose bridge naturally!
    const lensCenterX = Math.max(0.0310, L.eyeX + 0.0010);
    const lensCenterY = L.eyeY - 0.0006;
    const frontZ = Math.max(L.bridgeZ + 0.0044, L.browZ + 0.0038, 0.0898);
    const wrapAngle = (style === "aviator" || style === "navigator") ? 0.092 : 0.072; // subtle anatomical wrap around cheeks
    const pantoscopicTilt = 0.070; // realistic ~4 deg downward optical tilt

    const isWire = style === "analyst" || style === "aviator" || style === "navigator";
    const isThin = style === "rectangular";
    const isBrowline = style === "browline";
    const rimRadius = style === "navigator" ? 0.00072 : (isWire ? 0.00105 : (isThin ? 0.00145 : (isBrowline ? 0.00110 : 0.00235)));

    const contour = sampleLensContour(style, 64);

    // Helper: map local lens-plane (u outward, v up) -> avatar 3D (x, y, z) for side s (+1 left / -1 right)
    const toWorld = (s, u, v, dzExtra = 0) => {
      // Gentle wrap curving backward toward temples + pantoscopic tilt
      const zWrap = -Math.sin(wrapAngle) * (u + 0.006) - 0.0032 * (u / 0.025) * (u / 0.025);
      const zTilt = v * Math.sin(pantoscopicTilt);
      const yTilt = v * Math.cos(pantoscopicTilt);
      return new THREE.Vector3(
        s * (lensCenterX + u * Math.cos(wrapAngle)),
        lensCenterY + yTilt,
        frontZ + zWrap + zTilt + dzExtra
      );
    };

    // Track extreme inner/outer points of contour for bridge & hinges
    let innerPt = contour[0];
    let outerPt = contour[0];
    let topInnerPt = contour[0];
    for (const p of contour) {
      if (p.x < innerPt.x) innerPt = p;
      if (p.x > outerPt.x) outerPt = p;
      if (p.y > 0.008 && p.x < topInnerPt.x) topInnerPt = p;
    }

    for (const s of [-1, 1]) {
      // 1. Closed 3D Rim Loop
      const rimPts = contour.map((p) => toWorld(s, p.x, p.y));
      const rimCurve = new THREE.CatmullRomCurve3(rimPts, true, "centripetal");
      const rimGeo = new THREE.TubeGeometry(rimCurve, 72, rimRadius, 12, true);
      const rimMat = isBrowline ? this.metalMat : this.frameMat;
      const rimMesh = new THREE.Mesh(rimGeo, rimMat);
      // Disable shadow-map casting on ultra-thin rims so they never project jagged pixelated black lines across cheeks/nose!
      rimMesh.castShadow = false;
      rimMesh.receiveShadow = false;
      g.add(rimMesh);

      // 1b. Browline / Clubmaster Sculpted Thick Acetate Upper Brow Bar!
      if (isBrowline) {
        const browPts = [];
        for (let i = 0; i <= 24; i++) {
          // Sample upper arc from inner upper rim across brow to outer endpiece
          const t = i / 24;
          const ang = THREE.MathUtils.lerp(Math.PI * 0.88, Math.PI * 0.04, t);
          const idx = Math.round(((ang / (Math.PI * 2)) % 1) * contour.length) % contour.length;
          const cp = contour[idx];
          browPts.push(toWorld(s, cp.x, cp.y + 0.0012, 0.0005));
        }
        const browCurve = new THREE.CatmullRomCurve3(browPts, false, "centripetal");
        const browGeo = new THREE.TubeGeometry(browCurve, 32, 0.00245, 10, false);
        const browMesh = new THREE.Mesh(browGeo, this.frameMat);
        browMesh.castShadow = false;
        g.add(browMesh);
      }

      // 2. Curved Spherical-Meniscus Optical Lens Mesh (cleanly recessed inside rim!)
      const lensGeo = this._buildMeniscusLensGeometry(contour, s, toWorld);
      const lensMesh = new THREE.Mesh(lensGeo, this.lensMat);
      lensMesh.renderOrder = 4;
      lensMesh.castShadow = false;
      lensMesh.receiveShadow = false;
      g.add(lensMesh);
      this.lensMeshes.push(lensMesh);

      // 3. Endpiece + Metallic Hinge Barrel + Decorative Front Pin
      const hingeY = outerPt.y + (style === "cat_eye" ? 0.0068 : (style === "wayfarer" || isBrowline ? 0.0065 : 0.0038));
      // Find closest contour point near outer hingeY
      let attachP = outerPt;
      let bestDist = Infinity;
      for (const p of contour) {
        if (p.x > 0.012) {
          const d = Math.abs(p.y - hingeY);
          if (d < bestDist) { bestDist = d; attachP = p; }
        }
      }
      const pEnd0 = toWorld(s, attachP.x, attachP.y);
      // Compact tailored optical endpiece lug (~3.4mm) -> zero protruding sideways wings!
      const endOutX = Math.abs(pEnd0.x) + (isWire ? 0.0028 : 0.0036);
      const pEnd1 = new THREE.Vector3(s * endOutX, pEnd0.y + 0.0002, pEnd0.z - 0.0022);

      // Front endpiece lug
      const lugCurve = new THREE.CatmullRomCurve3([pEnd0, pEnd1]);
      const lugMesh = new THREE.Mesh(
        new THREE.TubeGeometry(lugCurve, 6, Math.max(rimRadius * 1.02, 0.0013), 8, false),
        this.frameMat
      );
      g.add(lugMesh);

      // Metallic hinge barrel tucked right behind endpiece
      const hingeBarrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.00105, 0.00105, 0.0030, 10),
        this.metalMat
      );
      hingeBarrel.position.set(pEnd1.x - s * 0.0004, pEnd1.y, pEnd1.z - 0.0014);
      g.add(hingeBarrel);

      // Subtle executive silver/gold front corner rivet on acetate/browline frames
      if (!isWire) {
        const rivet = new THREE.Mesh(new THREE.BoxGeometry(0.0020, 0.0008, 0.0006), this.metalMat);
        rivet.position.set(pEnd1.x - s * 0.0010, pEnd1.y, pEnd1.z + rimRadius * 0.85);
        g.add(rivet);
      }

      // 4. Swept 3D Temple Arm flaring gently outward past temple & hooking cleanly down behind ear top!
      const templeClearX = Math.max(L.templeX + 0.0028, endOutX + 0.0035);
      const earX = Math.max(L.earTopX + 0.0010, templeClearX);
      const earY = L.earTopY;
      const earZ = L.earTopZ;

      const templePts = [
        pEnd1.clone(),
        new THREE.Vector3(s * THREE.MathUtils.lerp(endOutX, templeClearX, 0.65), THREE.MathUtils.lerp(pEnd1.y, earY + 0.0025, 0.35), THREE.MathUtils.lerp(pEnd1.z, earZ, 0.32)),
        new THREE.Vector3(s * (earX + 0.0016), earY + 0.0028, earZ + 0.012),
        new THREE.Vector3(s * (earX + 0.0006), earY + 0.0022, earZ - 0.004),
        new THREE.Vector3(s * (earX - 0.0016), earY - 0.0075, earZ - 0.018),
        new THREE.Vector3(s * (earX - 0.0040), earY - 0.0220, earZ - 0.026),
      ];
      const templeCurve = new THREE.CatmullRomCurve3(templePts, false, "centripetal");
      const templeR = isWire ? 0.00095 : (isThin ? 0.00125 : 0.00165);
      const templeGeo = new THREE.TubeGeometry(templeCurve, 36, templeR, 10, false);
      const templeMesh = new THREE.Mesh(templeGeo, (isBrowline || isWire) ? this.frameMat : this.frameMat);
      templeMesh.castShadow = false;
      g.add(templeMesh);

      // Sculpted acetate ear-tip sleeve on wire/metal frames
      if (isWire || isThin) {
        const tipCurve = new THREE.CatmullRomCurve3(templePts.slice(3), false, "centripetal");
        const tipGeo = new THREE.TubeGeometry(tipCurve, 14, templeR * 1.45, 8, false);
        const tipMesh = new THREE.Mesh(tipGeo, this.frameMat);
        g.add(tipMesh);
      }

      // 5. Anatomical Nose Pad Arm + Translucent Silicone Nose Pad resting gently on nasal bridge
      if (isWire || isThin || isBrowline) {
        const padAttach = toWorld(s, innerPt.x + 0.001, innerPt.y + 0.001, -0.0005);
        const padPos = new THREE.Vector3(s * 0.0072, lensCenterY + 0.0012, L.bridgeZ + 0.0008);
        const armCurve = new THREE.CatmullRomCurve3([
          padAttach,
          new THREE.Vector3(s * 0.0092, lensCenterY + 0.0005, (padAttach.z + padPos.z) * 0.5),
          padPos,
        ]);
        const armMesh = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 8, 0.00048, 6, false), this.metalMat);
        g.add(armMesh);

        const padGeo = new THREE.SphereGeometry(0.0026, 10, 8);
        padGeo.scale(0.45, 1.45, 0.72);
        const padMesh = new THREE.Mesh(padGeo, this.padMat);
        padMesh.position.copy(padPos);
        padMesh.rotation.y = s * 0.42;
        padMesh.rotation.z = -s * 0.16;
        padMesh.renderOrder = 3;
        g.add(padMesh);
      }
    }

    // 6. Sculpted Anatomical Nose Bridge connecting left & right inner rims!
    const bridgeY = innerPt.y + (style === "wayfarer" || isBrowline ? 0.0052 : 0.0044);
    let bridgeAttach = innerPt;
    let bestBD = Infinity;
    for (const p of contour) {
      if (p.x < -0.010) {
        const d = Math.abs(p.y - bridgeY);
        if (d < bestBD) { bestBD = d; bridgeAttach = p; }
      }
    }
    const bL = toWorld(1, bridgeAttach.x, bridgeAttach.y);
    const bR = toWorld(-1, bridgeAttach.x, bridgeAttach.y);
    const bridgeApexZ = Math.max(bL.z + 0.0008, L.bridgeZ + 0.0042);
    const bridgeCurve = new THREE.CatmullRomCurve3([
      bR,
      new THREE.Vector3(-bL.x * 0.45, bL.y + 0.0024, bridgeApexZ),
      new THREE.Vector3(0, bL.y + 0.0032, bridgeApexZ + 0.0006),
      new THREE.Vector3(bL.x * 0.45, bL.y + 0.0024, bridgeApexZ),
      bL,
    ]);
    const bridgeMat = isBrowline ? this.metalMat : this.frameMat;
    const bridgeMesh = new THREE.Mesh(
      new THREE.TubeGeometry(bridgeCurve, 18, Math.max(rimRadius * 0.92, 0.00078), 10, false),
      bridgeMat
    );
    bridgeMesh.castShadow = false;
    g.add(bridgeMesh);

    // 6b. Iconic Double-Bridge Brow Bar for Aviators & Optical Navigators!
    if (style === "aviator" || style === "navigator") {
      const topBarY = style === "navigator" ? 0.0144 : 0.0158;
      const tbL = toWorld(1, -0.011, topBarY);
      const tbR = toWorld(-1, -0.011, topBarY);
      const topCurve = new THREE.CatmullRomCurve3([
        tbR,
        new THREE.Vector3(0, tbL.y + 0.0007, tbL.z + 0.0011),
        tbL,
      ]);
      const topBarMesh = new THREE.Mesh(new THREE.TubeGeometry(topCurve, 16, style === "navigator" ? 0.00068 : 0.0010, 8, false), this.frameMat);
      topBarMesh.castShadow = false;
      g.add(topBarMesh);
    }

    this.builtGroup = g;
    this.fitGroup.add(g);
  }

  _buildMeniscusLensGeometry(contour, side, toWorld) {
    // Build a smooth fan-subdivided gently convex optical meniscus lens with clean [0..1] V UVs for gradients!
    const rings = 4;
    const n = contour.length;
    let minV = Infinity, maxV = -Infinity;
    for (const p of contour) {
      if (p.y < minV) minV = p.y;
      if (p.y > maxV) maxV = p.y;
    }

    const positions = [];
    const uvs = [];
    const indices = [];

    // Center vertex (slightly convex forward by +1.6mm like real optical meniscus lens)
    const cPos = toWorld(side, 0, 0, 0.0016);
    positions.push(cPos.x, cPos.y, cPos.z);
    uvs.push(0.5, (0 - minV) / Math.max(1e-5, maxV - minV));

    for (let r = 1; r <= rings; r++) {
      const t = r / rings;
      const bulge = (1.0 - t * t) * 0.0016;
      for (let i = 0; i < n; i++) {
        const u = contour[i].x * t * 0.985;
        const v = contour[i].y * t * 0.985;
        const p = toWorld(side, u, v, bulge);
        positions.push(p.x, p.y, p.z);
        uvs.push(0.5 + u / 0.052, THREE.MathUtils.clamp((v - minV) / Math.max(1e-5, maxV - minV), 0, 1));
      }
    }

    // Inner ring fan triangles
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      if (side > 0) indices.push(0, 1 + i, 1 + next);
      else indices.push(0, 1 + next, 1 + i);
    }
    // Outer concentric quads
    for (let r = 1; r < rings; r++) {
      const r0 = 1 + (r - 1) * n;
      const r1 = 1 + r * n;
      for (let i = 0; i < n; i++) {
        const next = (i + 1) % n;
        if (side > 0) {
          indices.push(r0 + i, r1 + i, r1 + next);
          indices.push(r0 + i, r1 + next, r0 + next);
        } else {
          indices.push(r0 + i, r1 + next, r1 + i);
          indices.push(r0 + i, r0 + next, r1 + next);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }
}
