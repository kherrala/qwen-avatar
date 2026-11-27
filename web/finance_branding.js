/**
 * Custom Finance Branding System (including Inderes & Custom Institutions).
 *
 * Delivers cohesive 3D & studio-grade corporate branding across three layers:
 *  1. 3D Embroidered Garment Chest Logo / Enamel Badge conformed directly onto
 *     the active outfit mesh (sweater, tee, turtleneck, hoodie, leather jacket)
 *     and locked to the Chest bone.
 *  2. 3D Studio Cyclorama Backdrop Wall Logo softly illuminating behind the
 *     avatar with real 3D camera parallax (like an Inderes TV / investor studio).
 *  3. High-DPI badge artwork & metadata for the live Broadcast Lower-Third HUD.
 */
import * as THREE from "three";

export const FINANCE_BRANDS = {
  none: {
    id: "none",
    name: "None",
    wordmark: "",
    subtitle: "",
    ticker: "",
    accent: "#6aa9ff",
    accentHex: 0x6aa9ff,
    secondary: "#1e293b",
    bgTint: "#0b111b",
    markType: "none",
  },
  inderes: {
    id: "inderes",
    name: "Inderes",
    wordmark: "inderes",
    subtitle: "Equity Research · Helsinki",
    ticker: "INDERES  €21.40  +2.4%",
    accent: "#f05a28",
    accentHex: 0xf05a28,
    secondary: "#0f223d",
    bgTint: "#0b1526",
    markType: "inderes",
    recommendedGarmentColor: "navy",
  },
  nordea: {
    id: "nordea",
    name: "Nordea Markets",
    wordmark: "Nordea",
    subtitle: "Markets · Macro & FX",
    ticker: "NDA FI  €11.82  +1.1%",
    accent: "#2563eb",
    accentHex: 0x2563eb,
    secondary: "#00005e",
    bgTint: "#081028",
    markType: "nordea",
    recommendedGarmentColor: "navy",
  },
  op_markets: {
    id: "op_markets",
    name: "OP Markets",
    wordmark: "OP",
    subtitle: "Corporate Bank · Equities",
    ticker: "OMXH25  4,812  +0.8%",
    accent: "#ff5b00",
    accentHex: 0xff5b00,
    secondary: "#181c24",
    bgTint: "#121010",
    markType: "op",
    recommendedGarmentColor: "charcoal",
  },
  nasdaq: {
    id: "nasdaq",
    name: "Nasdaq Nordic",
    wordmark: "Nasdaq",
    subtitle: "Helsinki · Market Open",
    ticker: "OMXHPI  10,420  +0.6%",
    accent: "#0090ba",
    accentHex: 0x0090ba,
    secondary: "#0a1c2b",
    bgTint: "#071520",
    markType: "nasdaq",
    recommendedGarmentColor: "charcoal",
  },
  bloomberg: {
    id: "bloomberg",
    name: "Bloomberg",
    wordmark: "Bloomberg",
    subtitle: "Markets Live · Studio",
    ticker: "SX5E  5,184  +0.9%",
    accent: "#ff9900",
    accentHex: 0xff9900,
    secondary: "#12141a",
    bgTint: "#0c0d11",
    markType: "bloomberg",
    recommendedGarmentColor: "black",
  },
  goldman: {
    id: "goldman",
    name: "Goldman Sachs",
    wordmark: "Goldman Sachs",
    subtitle: "Global Investment Research",
    ticker: "S&P 500  5,940  +0.7%",
    accent: "#7399c6",
    accentHex: 0x7399c6,
    secondary: "#101b2c",
    bgTint: "#0b121e",
    markType: "goldman",
    recommendedGarmentColor: "navy",
  },
  custom: {
    id: "custom",
    name: "Custom Brand",
    wordmark: "NORDIC CAPITAL",
    subtitle: "Equity Research · Live",
    ticker: "ALPHA  +1.8%",
    accent: "#f05a28",
    accentHex: 0xf05a28,
    secondary: "#0f172a",
    bgTint: "#0b111b",
    markType: "custom",
  },
};

function parseHexNumber(hexStr, fallback = 0xf05a28) {
  if (typeof hexStr === "number") return hexStr;
  const clean = String(hexStr || "").trim().replace(/^#/, "");
  const n = parseInt(clean, 16);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Draw crisp vector brand mark onto any Canvas2D context inside box (x, y, size).
 */
function drawBrandMark(ctx, markType, x, y, size, accent, fgColor) {
  ctx.save();
  ctx.translate(x + size * 0.5, y + size * 0.5);
  const r = size * 0.44;

  if (markType === "inderes") {
    // Authentic Inderes-inspired crisp modern dot + orbital arc / rising equity spark
    ctx.strokeStyle = accent;
    ctx.lineWidth = size * 0.115;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, -Math.PI * 0.72, Math.PI * 0.82);
    ctx.stroke();

    // Precision geometric core dot + subtle upward equity tick
    ctx.fillStyle = fgColor;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.30, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(r * 0.68, -r * 0.56, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
  } else if (markType === "nordea") {
    // Stylized Nordic compass-wave crest
    ctx.strokeStyle = accent;
    ctx.lineWidth = size * 0.10;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.90, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = fgColor;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.62);
    ctx.lineTo(r * 0.24, 0);
    ctx.lineTo(0, r * 0.62);
    ctx.lineTo(-r * 0.24, 0);
    ctx.closePath();
    ctx.fill();
  } else if (markType === "op") {
    // Clean geometric double-ring OP mark
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = size * 0.11;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2);
    ctx.stroke();
  } else if (markType === "nasdaq") {
    // Iconic dual diagonal Nasdaq ribbons
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-r * 0.78, r * 0.55);
    ctx.lineTo(-r * 0.16, -r * 0.62);
    ctx.lineTo(r * 0.16, -r * 0.62);
    ctx.lineTo(-r * 0.46, r * 0.55);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = fgColor;
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, r * 0.62);
    ctx.lineTo(r * 0.46, -r * 0.55);
    ctx.lineTo(r * 0.78, -r * 0.55);
    ctx.lineTo(r * 0.16, r * 0.62);
    ctx.closePath();
    ctx.fill();
  } else if (markType === "bloomberg") {
    // Clean terminal bar-chart cube
    ctx.fillStyle = accent;
    const bw = r * 0.34;
    ctx.fillRect(-r * 0.72, 0.10 * r, bw, 0.66 * r);
    ctx.fillStyle = fgColor;
    ctx.fillRect(-bw * 0.5, -0.32 * r, bw, 1.08 * r);
    ctx.fillStyle = accent;
    ctx.fillRect(r * 0.38, -0.72 * r, bw, 1.48 * r);
  } else if (markType === "goldman") {
    // Institutional square monogram box
    ctx.strokeStyle = accent;
    ctx.lineWidth = size * 0.085;
    ctx.strokeRect(-r * 0.84, -r * 0.84, r * 1.68, r * 1.68);
    ctx.fillStyle = fgColor;
    ctx.font = `700 ${Math.round(size * 0.42)}px "Georgia", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("GS", 0, size * 0.03);
  } else {
    // Custom finance diamond + rising trend bars
    ctx.strokeStyle = accent;
    ctx.lineWidth = size * 0.095;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.90);
    ctx.lineTo(r * 0.90, 0);
    ctx.lineTo(0, r * 0.90);
    ctx.lineTo(-r * 0.90, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = fgColor;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Render high-DPI embroidered chest logo texture (transparent background, subtle stitched relief).
 */
function buildChestBadgeTexture(brand, isLightGarment = false) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, c.width, c.height);

  const fg = isLightGarment ? "#101828" : "#f4f7fb";
  const subFg = isLightGarment ? "rgba(16, 24, 40, 0.72)" : "rgba(232, 240, 250, 0.78)";
  const accent = brand.accent || "#f05a28";
  const word = (brand.wordmark || brand.name || "").trim();
  if (!word) return new THREE.CanvasTexture(c);

  // Subtle woven dark/light backing pill for crisp legibility on textured knitwear
  ctx.save();
  ctx.fillStyle = isLightGarment ? "rgba(255, 255, 255, 0.42)" : "rgba(8, 13, 24, 0.46)";
  ctx.strokeStyle = isLightGarment ? "rgba(15, 23, 42, 0.16)" : "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 3;
  const rx = 24;
  ctx.beginPath();
  ctx.roundRect(14, 24, 484, 144, rx);
  ctx.fill();
  ctx.stroke();

  // Left vertical brand accent bar
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(14, 24, 10, 144, [rx, 0, 0, rx]);
  ctx.fill();
  ctx.restore();

  // Brand emblem icon
  drawBrandMark(ctx, brand.markType, 38, 46, 100, accent, fg);

  // Crisp wordmark typography
  ctx.save();
  ctx.fillStyle = fg;
  const isLowerInderes = brand.markType === "inderes";
  const fontSize = word.length > 11 ? 48 : (word.length > 7 ? 58 : 68);
  ctx.font = isLowerInderes
    ? `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif`
    : `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  // Slight stitched drop shadow
  ctx.shadowColor = isLightGarment ? "rgba(255,255,255,0.6)" : "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillText(word, 152, 86, 330);

  // Clean micro-subtitle ("EQUITY RESEARCH")
  const tag = (brand.subtitle || "EQUITY RESEARCH").split("·")[0].trim().toUpperCase();
  ctx.shadowBlur = 0;
  ctx.fillStyle = subFg;
  ctx.font = `600 22px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
  ctx.fillText(tag, 154, 134, 326);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Render subtle out-of-focus studio wall backdrop panel (like Inderes TV / investor studio glass wall).
 */
function buildStudioWallTexture(brand) {
  const c = document.createElement("canvas");
  c.width = 1280;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, c.width, c.height);

  const word = (brand.wordmark || brand.name || "").trim();
  if (!word) return new THREE.CanvasTexture(c);
  const accent = brand.accent || "#f05a28";

  // Subtle architectural horizontal studio wall accent rule (fades smoothly to 0 well inside edges!)
  const lineG = ctx.createLinearGradient(90, 0, 1190, 0);
  lineG.addColorStop(0.0, "rgba(255,255,255,0)");
  lineG.addColorStop(0.18, accent);
  lineG.addColorStop(0.82, accent);
  lineG.addColorStop(1.0, "rgba(255,255,255,0)");
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = lineG;
  ctx.fillRect(90, 292, 1100, 3);
  ctx.restore();

  // Broadcast interview set composition: clean brand emblem + wordmark positioned cleanly
  // inside the right studio wall framing (100% legible inside 85mm frustum, never clipped or behind head!)
  ctx.save();
  ctx.globalAlpha = 0.28;
  const iconSize = 68;
  const fontSize = word.length > 10 ? 46 : 58;
  ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif`;
  const startX = 768;
  drawBrandMark(ctx, brand.markType, startX, 186, iconSize, accent, "#edf2fa");

  ctx.fillStyle = "#edf2fa";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(word, startX + iconSize + 16, 221, 310);

  if (brand.subtitle) {
    ctx.globalAlpha = 0.20;
    ctx.fillStyle = "#cbd5e1";
    ctx.font = `600 18px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
    ctx.fillText(brand.subtitle.toUpperCase(), startX + 2, 322, 380);
  }

  // Subtle mirror geometric emblem watermark on the far upper-left studio wall for symmetrical depth
  ctx.globalAlpha = 0.14;
  drawBrandMark(ctx, brand.markType, 210, 174, 102, accent, "#edf2fa");
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Conform a smooth curved rectangular patch onto the active garment's upper-left chest
 * using exact vertex-surface sampling (sits clearly above the Broadcast HUD on all garments!).
 */
function buildConformedChestPatchGeometry(garmentMesh) {
  const segX = 8;
  const segY = 4;
  // Upper-left chest (+X = viewer's right), right above the pectoral/vest zone & completely clear of the HUD!
  const xMin = 0.040;
  const xMax = 0.094;
  const yMin = -0.194;
  const yMax = -0.175;

  // Fallback smooth cylinder chest surface if garment vertices unavailable
  const fallbackZ = (x, y) => {
    const r = Math.hypot(x, y + 0.195);
    return 0.068 - 0.16 * (x * x) - 0.025 * Math.max(0, y + 0.198) - r * 0.02;
  };

  // Collect front-chest garment vertices for fast nearest-surface interpolation
  const frontPts = [];
  if (garmentMesh?.geometry?.attributes?.position) {
    const pos = garmentMesh.geometry.attributes.position;
    const norm = garmentMesh.geometry.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (x > 0.022 && x < 0.118 && y > -0.222 && y < -0.168 && z > 0.015) {
        const nx = norm ? norm.getX(i) : 0.25;
        const ny = norm ? norm.getY(i) : 0.15;
        const nz = norm ? norm.getZ(i) : 0.95;
        if (nz > 0.25) {
          frontPts.push({ x, y, z, nx, ny, nz });
        }
      }
    }
  }

  const sampleSurface = (tx, ty) => {
    if (frontPts.length < 12) {
      return {
        x: tx,
        y: ty,
        z: fallbackZ(tx, ty) + 0.0018,
        nx: 0.24,
        ny: 0.16,
        nz: 0.95,
      };
    }
    // Smooth inverse-distance weighted interpolation over nearest garment chest vertices
    // (guarantees C1-smooth badge conforming over knit folds without sharp triangle kinks!)
    let wSum = 0;
    let zSum = 0;
    let nxSum = 0, nySum = 0, nzSum = 0;
    const invSigma2 = 1.0 / (0.0085 * 0.0085);
    let bestZ = -Infinity;
    let bestD2 = Infinity;
    for (let i = 0; i < frontPts.length; i++) {
      const p = frontPts[i];
      const dx = p.x - tx;
      const dy = p.y - ty;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; bestZ = p.z; }
      if (d2 < 0.00045) {
        const w = Math.exp(-d2 * invSigma2);
        wSum += w;
        zSum += p.z * w;
        nxSum += p.nx * w;
        nySum += p.ny * w;
        nzSum += p.nz * w;
      }
    }
    if (wSum < 1e-5) {
      return { x: tx, y: ty, z: (Number.isFinite(bestZ) ? bestZ : fallbackZ(tx, ty)) + 0.0020, nx: 0.24, ny: 0.16, nz: 0.95 };
    }
    const nLen = Math.hypot(nxSum, nySum, nzSum) || 1;
    const nx = nxSum / nLen;
    const ny = nySum / nLen;
    const nz = nzSum / nLen;
    const lift = 0.0019; // sits 1.9mm proud of outer fabric so knit folds never poke through!
    return {
      x: tx + nx * lift,
      y: ty + ny * lift,
      z: (zSum / wSum) + nz * lift,
      nx,
      ny,
      nz,
    };
  };

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const ty = THREE.MathUtils.lerp(yMin, yMax, v);
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const tx = THREE.MathUtils.lerp(xMin, xMax, u);
      const s = sampleSurface(tx, ty);
      positions.push(s.x, s.y, s.z);
      normals.push(s.nx, s.ny, s.nz);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export class FinanceBrandingRig {
  constructor() {
    this.config = {
      brand: "none",
      customName: "NORDIC CAPITAL",
      customSubtitle: "Equity Research · Live",
      customTicker: "INDERES  €21.40  +2.4%",
      customAccent: "#f05a28",
      showGarmentLogo: true,
      showBackdropLogo: true,
      showLowerThird: true,
    };

    this.chestAnchor = new THREE.Group();
    this.chestAnchor.name = "Avatar_Brand_ChestAnchor";
    this.chestMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      roughness: 0.52,
      metalness: 0.08,
      envMapIntensity: 0.35,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.chestMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.chestMat);
    this.chestMesh.name = "Avatar_Brand_ChestBadge";
    this.chestMesh.visible = false;
    this.chestMesh.renderOrder = 3;
    this.chestAnchor.add(this.chestMesh);

    this.wallMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.37), this.wallMat);
    this.wallMesh.name = "Studio_Brand_WallSign";
    // Positioned cleanly behind avatar in upper-mid studio cyclorama
    this.wallMesh.position.set(0.0, 0.095, -0.62);
    this.wallMesh.visible = false;
    this.wallMesh.renderOrder = -1;

    this._garmentMeshesByStyle = {};
    this._activeGarment = "sweater";
    this._activeGarmentColor = "default";
    this._chestTex = null;
    this._wallTex = null;
  }

  attachToScene(scene, chestBone, avatarRoot, garmentMeshesByStyle) {
    if (scene && this.wallMesh.parent !== scene) {
      scene.add(this.wallMesh);
    }
    this._garmentMeshesByStyle = garmentMeshesByStyle || {};
    if (chestBone && avatarRoot) {
      if (this.chestAnchor.parent) this.chestAnchor.parent.remove(this.chestAnchor);
      avatarRoot.updateMatrixWorld(true);
      const localM = new THREE.Matrix4()
        .copy(chestBone.matrixWorld)
        .invert()
        .multiply(avatarRoot.matrixWorld);
      this.chestAnchor.matrixAutoUpdate = false;
      this.chestAnchor.matrix.copy(localM);
      this.chestAnchor.matrixWorldNeedsUpdate = true;
      chestBone.add(this.chestAnchor);
    }
    this.syncGarmentSurface(this._activeGarment, this._activeGarmentColor);
    this._refreshTextures();
  }

  getResolvedBrand() {
    const base = FINANCE_BRANDS[this.config.brand] || FINANCE_BRANDS.none;
    if (this.config.brand === "custom") {
      const accent = this.config.customAccent || "#f05a28";
      return {
        ...base,
        name: this.config.customName || "CUSTOM BRAND",
        wordmark: this.config.customName || "CUSTOM BRAND",
        subtitle: this.config.customSubtitle || "Equity Research · Live",
        ticker: this.config.customTicker || "",
        accent,
        accentHex: parseHexNumber(accent, 0xf05a28),
      };
    }
    return {
      ...base,
      ticker: this.config.customTicker && this.config.brand === "custom" ? this.config.customTicker : base.ticker,
    };
  }

  setConfig(partial = {}) {
    const prevBrand = this.config.brand;
    Object.assign(this.config, partial);
    // When switching to a preset brand, seed custom fields cleanly if empty
    if (partial.brand && partial.brand !== prevBrand && partial.brand !== "custom" && FINANCE_BRANDS[partial.brand]) {
      const p = FINANCE_BRANDS[partial.brand];
      if (!this.config.customName) this.config.customName = p.wordmark || p.name;
    }
    this._refreshTextures();
    return this.getResolvedBrand();
  }

  syncGarmentSurface(garmentKey, garmentColorKey = "default") {
    this._activeGarment = garmentKey || "sweater";
    this._activeGarmentColor = garmentColorKey || "default";

    const list = this._garmentMeshesByStyle[this._activeGarment] || [];
    const primaryMesh = list.find((o) => o && o.isMesh) || null;
    if (this.chestMesh.geometry) this.chestMesh.geometry.dispose();
    this.chestMesh.geometry = buildConformedChestPatchGeometry(primaryMesh);
    this._refreshTextures();
  }

  _isLightGarment() {
    if (this._activeGarmentColor === "white" || this._activeGarmentColor === "camel") return true;
    if (this._activeGarmentColor === "default" && this._activeGarment === "tee") return true;
    return false;
  }

  _refreshTextures() {
    const active = this.config.brand && this.config.brand !== "none";
    const resolved = this.getResolvedBrand();

    if (this._chestTex) { this._chestTex.dispose(); this._chestTex = null; }
    if (this._wallTex) { this._wallTex.dispose(); this._wallTex = null; }

    if (!active) {
      this.chestMesh.visible = false;
      this.wallMesh.visible = false;
      return;
    }

    this._chestTex = buildChestBadgeTexture(resolved, this._isLightGarment());
    this.chestMat.map = this._chestTex;
    this.chestMat.needsUpdate = true;
    this.chestMesh.visible = Boolean(this.config.showGarmentLogo);

    this._wallTex = buildStudioWallTexture(resolved);
    this.wallMat.map = this._wallTex;
    this.wallMat.needsUpdate = true;
    this.wallMesh.visible = Boolean(this.config.showBackdropLogo);
  }
}

/**
 * Helper to generate an inline SVG data-URL / mark string for the Broadcast HUD.
 */
export function renderBrandMarkCanvas(canvasEl, resolvedBrand) {
  if (!canvasEl || !resolvedBrand) return;
  const ctx = canvasEl.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
  if (resolvedBrand.markType === "none") return;
  drawBrandMark(ctx, resolvedBrand.markType, 2, 2, canvasEl.width - 4, resolvedBrand.accent, "#f8fafc");
}
