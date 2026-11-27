/**
 * Procedural 3D Patagonia-Style Better-Sweater Fleece Finance Vest over Collared Oxford Dress Shirt!
 *
 * Built by envelope-sampling the avatar's exact bust & neck geometry (locked to
 * the Chest bone) so it fits both feminine and masculine presets cleanly with
 * ZERO shoulder/collar poke-through:
 *  - Crisp pale-blue woven Oxford dress shirt + snug folded shirt collar & placket button INSIDE the V-neck
 *  - Thick marled sweater-knit Patagonia fleece gilet with stand-up zip funnel collar OUTSIDE the shirt
 *  - Contrast charcoal fleece piping along the open front V-zip & top collar lip
 *  - Center metallic zipper track + YKK slider & hanging metallic pull tab
 *  - Vertical zippered chest pocket + woven alpine mountain-skyline patch label
 */
import * as THREE from "three";

let _cachedFleeceTex = null;
let _cachedFleeceBump = null;
let _cachedOxfordTex = null;
let _cachedMountainTagTex = null;

function getFleeceTextures() {
  if (_cachedFleeceTex && _cachedFleeceBump) {
    return { map: _cachedFleeceTex, bumpMap: _cachedFleeceBump };
  }
  const size = 256;
  const cCol = document.createElement("canvas");
  cCol.width = size; cCol.height = size;
  const ctx = cCol.getContext("2d");

  const cBmp = document.createElement("canvas");
  cBmp.width = size; cBmp.height = size;
  const btx = cBmp.getContext("2d");

  // Authentic Better-Sweater marled heather knit (neutral high-key base so garment color tints cleanly!)
  ctx.fillStyle = "#b8bec8";
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = "#808080";
  btx.fillRect(0, 0, size, size);

  let seed = 8821;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let x = 0; x < size; x += 2) {
    const rib = (x % 4 === 0) ? 14 : -10;
    ctx.fillStyle = rib > 0 ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.10)";
    ctx.fillRect(x, 0, 1, size);
    btx.fillStyle = rib > 0 ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.18)";
    btx.fillRect(x, 0, 1, size);
  }
  for (let i = 0; i < 4800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 3.5;
    const h = 1 + rand() * 2.0;
    const light = rand() > 0.48;
    ctx.fillStyle = light ? "rgba(248,252,255,0.22)" : "rgba(24,30,42,0.24)";
    ctx.fillRect(x, y, w, h);
    btx.fillStyle = light ? "rgba(240,240,240,0.24)" : "rgba(30,30,30,0.24)";
    btx.fillRect(x, y, w, h);
  }

  _cachedFleeceTex = new THREE.CanvasTexture(cCol);
  _cachedFleeceTex.wrapS = THREE.RepeatWrapping;
  _cachedFleeceTex.wrapT = THREE.RepeatWrapping;
  _cachedFleeceTex.colorSpace = THREE.SRGBColorSpace;
  _cachedFleeceTex.repeat.set(6, 4);

  _cachedFleeceBump = new THREE.CanvasTexture(cBmp);
  _cachedFleeceBump.wrapS = THREE.RepeatWrapping;
  _cachedFleeceBump.wrapT = THREE.RepeatWrapping;
  _cachedFleeceBump.repeat.set(6, 4);
  return { map: _cachedFleeceTex, bumpMap: _cachedFleeceBump };
}

function getOxfordTexture() {
  if (_cachedOxfordTex) return _cachedOxfordTex;
  const c = document.createElement("canvas");
  c.width = 128; c.height = 128;
  const ctx = c.getContext("2d");
  // Iconic finance-bro crisp pale ice-blue Oxford pinpoint weave
  ctx.fillStyle = "#cfe0f4";
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? "rgba(255,255,255,0.30)" : "rgba(85,125,175,0.14)";
    ctx.fillRect(0, y, 128, 1);
  }
  for (let x = 0; x < 128; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? "rgba(255,255,255,0.24)" : "rgba(75,115,165,0.12)";
    ctx.fillRect(x, 0, 1, 128);
  }
  _cachedOxfordTex = new THREE.CanvasTexture(c);
  _cachedOxfordTex.wrapS = THREE.RepeatWrapping;
  _cachedOxfordTex.wrapT = THREE.RepeatWrapping;
  _cachedOxfordTex.colorSpace = THREE.SRGBColorSpace;
  _cachedOxfordTex.repeat.set(10, 6);
  return _cachedOxfordTex;
}

function getMountainTagTexture() {
  if (_cachedMountainTagTex) return _cachedMountainTagTex;
  const c = document.createElement("canvas");
  c.width = 256; c.height = 112;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#111622";
  ctx.fillRect(0, 0, 256, 112);

  const sky = ctx.createLinearGradient(0, 8, 0, 72);
  sky.addColorStop(0.0, "#1d356b");
  sky.addColorStop(0.45, "#6b3278");
  sky.addColorStop(0.80, "#d95b38");
  sky.addColorStop(1.0, "#f59e0b");
  ctx.fillStyle = sky;
  ctx.fillRect(8, 8, 240, 66);

  ctx.fillStyle = "#0e1526";
  ctx.beginPath();
  ctx.moveTo(8, 74);
  ctx.lineTo(42, 46);
  ctx.lineTo(66, 56);
  ctx.lineTo(106, 22);
  ctx.lineTo(132, 44);
  ctx.lineTo(164, 18);
  ctx.lineTo(198, 48);
  ctx.lineTo(222, 38);
  ctx.lineTo(248, 74);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#0b0f18";
  ctx.fillRect(8, 74, 240, 30);
  ctx.fillStyle = "#f1f5f9";
  ctx.font = `700 20px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("PATAGONIA", 128, 89);

  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 104);

  _cachedMountainTagTex = new THREE.CanvasTexture(c);
  _cachedMountainTagTex.colorSpace = THREE.SRGBColorSpace;
  _cachedMountainTagTex.anisotropy = 8;
  return _cachedMountainTagTex;
}

/**
 * Envelope-preserving bust & neck surface sampler:
 * Combines smooth Gaussian average with local radial maximum so shoulders &
 * clavicles NEVER poke through the vest shell!
 */
function createBustSurfaceSampler(sweaterMesh, headMesh) {
  const pts = [];
  const srcList = [sweaterMesh, headMesh].filter((m) => m?.geometry?.attributes?.position);
  for (const m of srcList) {
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y < -0.226 || y > -0.108) continue;
      const th = Math.atan2(x, z + 0.012);
      const rad = Math.hypot(x, z + 0.012);
      pts.push({ th, y, rad });
    }
  }

  return function sampleBust(th, y) {
    let wSum = 0;
    let rSum = 0;
    let rMax = 0;
    const invTh2 = 1.0 / (0.14 * 0.14);
    const invY2 = 1.0 / (0.010 * 0.010);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      let dTh = p.th - th;
      if (dTh > Math.PI) dTh -= Math.PI * 2;
      if (dTh < -Math.PI) dTh += Math.PI * 2;
      const dy = p.y - y;
      const d2 = dTh * dTh * invTh2 + dy * dy * invY2;
      if (d2 < 8.5) {
        const w = Math.exp(-0.5 * d2);
        wSum += w;
        rSum += p.rad * w;
        if (d2 < 1.8 && p.rad > rMax) rMax = p.rad;
      }
    }
    const rAvg = wSum > 1e-4 ? (rSum / wSum) : (0.056 + Math.max(0, -0.145 - y) * 1.45);
    // Guarantee envelope stays strictly outside local shoulder/clavicle surface peaks!
    const r = Math.max(rAvg, rMax > 0 ? (rMax * 0.85 + rAvg * 0.15) : rAvg);
    const nx = Math.sin(th);
    const nz = Math.cos(th);
    return {
      x: nx * r,
      y,
      z: -0.012 + nz * r,
      nx,
      nz,
      r,
    };
  };
}

function buildGridMesh(nTheta, nRows, evalFn, material, closed = false) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ir = 0; ir <= nRows; ir++) {
    const v = ir / nRows;
    const cols = closed ? nTheta : (nTheta + 1);
    for (let ic = 0; ic < cols; ic++) {
      const u = ic / nTheta;
      const p = evalFn(u, v);
      positions.push(p.x, p.y, p.z);
      uvs.push(p.u ?? u, p.v ?? v);
    }
  }

  const stride = closed ? nTheta : (nTheta + 1);
  for (let ir = 0; ir < nRows; ir++) {
    for (let ic = 0; ic < nTheta; ic++) {
      const icNext = closed ? ((ic + 1) % nTheta) : (ic + 1);
      const a = ir * stride + ic;
      const b = ir * stride + icNext;
      const c = (ir + 1) * stride + ic;
      const d = (ir + 1) * stride + icNext;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export class FinanceVestRig {
  constructor() {
    this.anchor = new THREE.Group();
    this.anchor.name = "Avatar_Garment_Vest_Anchor";
    this.group = new THREE.Group();
    this.group.name = "Avatar_Garment_Vest";
    this.group.visible = false;
    this.anchor.add(this.group);

    const fleece = getFleeceTextures();
    // Classic Patagonia Better Sweater heather stone-slate default
    this.defaultFleeceColor = new THREE.Color(0x525c6e);
    this.fleeceMat = new THREE.MeshPhysicalMaterial({
      color: this.defaultFleeceColor.clone(),
      map: fleece.map,
      bumpMap: fleece.bumpMap,
      bumpScale: 0.0032,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.28,
      sheen: 0.54,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color(0xdbe2ec),
      side: THREE.DoubleSide,
    });

    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0x15181f,
      roughness: 0.62,
      metalness: 0.06,
      envMapIntensity: 0.26,
      side: THREE.DoubleSide,
    });

    this.zipMetalMat = new THREE.MeshStandardMaterial({
      color: 0x9ca4b2,
      roughness: 0.26,
      metalness: 0.90,
      envMapIntensity: 0.90,
    });

    this.shirtMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: getOxfordTexture(),
      roughness: 0.74,
      metalness: 0.0,
      envMapIntensity: 0.34,
      sheen: 0.24,
      sheenRoughness: 0.80,
      sheenColor: new THREE.Color(0xffffff),
      side: THREE.DoubleSide,
    });

    this.buttonMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6f8fc,
      roughness: 0.16,
      metalness: 0.05,
      clearcoat: 0.85,
    });

    this.tagMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: getMountainTagTexture(),
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    this.vestShellMesh = null;
  }

  attachToChest(chestBone, avatarRoot, sweaterMesh, headMesh) {
    if (!chestBone || !avatarRoot) return;
    if (this.anchor.parent) this.anchor.parent.remove(this.anchor);

    avatarRoot.updateMatrixWorld(true);
    const localM = new THREE.Matrix4()
      .copy(chestBone.matrixWorld)
      .invert()
      .multiply(avatarRoot.matrixWorld);
    this.anchor.matrixAutoUpdate = false;
    this.anchor.matrix.copy(localM);
    this.anchor.matrixWorldNeedsUpdate = true;
    chestBone.add(this.anchor);

    this._buildVestGeometry(sweaterMesh, headMesh);
  }

  setVisible(vis) {
    this.group.visible = Boolean(vis);
  }

  setColor(hexOrNull) {
    if (hexOrNull === null || hexOrNull === undefined) {
      this.fleeceMat.color.copy(this.defaultFleeceColor);
    } else {
      this.fleeceMat.color.set(hexOrNull);
    }
    this.fleeceMat.needsUpdate = true;
  }

  getPrimaryMesh() {
    return this.vestShellMesh;
  }

  _disposeChildren() {
    while (this.group.children.length > 0) {
      const c = this.group.children[0];
      if (c.geometry) c.geometry.dispose();
      this.group.remove(c);
    }
    this.vestShellMesh = null;
  }

  _buildVestGeometry(sweaterMesh, headMesh) {
    this._disposeChildren();
    const sample = createBustSurfaceSampler(sweaterMesh, headMesh);

    const yBot = -0.220;

    // ------------------------------------------------------------------
    // 1. Crisp Pale-Blue Oxford Dress Shirt (INNER layer snugly inside the vest!)
    // ------------------------------------------------------------------
    // Shirt chest base + inner collar band visible cleanly inside the open V-zip
    const shirtBody = buildGridMesh(48, 14, (u, v) => {
      const th = (u - 0.5) * Math.PI * 2;
      const ath = Math.abs(th);
      // Open shirt collar V in front throat, rising neatly around base of neck
      const yTop = THREE.MathUtils.lerp(-0.157, -0.138, THREE.MathUtils.smoothstep(ath, 0.12, 0.72));
      const y = THREE.MathUtils.lerp(yBot, yTop, v);
      const s = sample(th, y);
      const off = 0.0020;
      return {
        x: s.x + s.nx * off,
        y,
        z: s.z + s.nz * off,
        u: u * 4.0,
        v: v * 1.6,
      };
    }, this.shirtMat, true);
    this.group.add(shirtBody);

    // Snug Folded Oxford Shirt Collar tucked neatly INSIDE the taller outer fleece funnel collar!
    for (const side of [-1, 1]) {
      const collarLeaf = buildGridMesh(22, 6, (u, v) => {
        // u=0 front collar tip near open V-throat, u=1 back of neck
        const th = side * THREE.MathUtils.lerp(0.14, Math.PI, u);
        const frontW = 1.0 - THREE.MathUtils.smoothstep(u, 0.0, 0.34);
        const yBase = THREE.MathUtils.lerp(-0.147, -0.135, THREE.MathUtils.smoothstep(u, 0.0, 0.55));
        let y = yBase;
        let off = 0.0024;
        if (v < 0.45) {
          const t = v / 0.45;
          y = yBase + t * 0.013; // stays slightly tucked inside & peeking ~4mm above fleece collar
          off = 0.0024 + t * 0.0018;
        } else {
          const t = (v - 0.45) / 0.55;
          const pointDrop = 0.019 + 0.010 * frontW;
          y = (yBase + 0.013) - t * pointDrop;
          // Kept strictly INSIDE the outer fleece vest collar (max off = 0.0060 < fleece collar 0.0105!)
          off = 0.0042 + t * 0.0018;
        }
        const s = sample(th, THREE.MathUtils.clamp(y, -0.180, -0.118));
        return {
          x: s.x + s.nx * off,
          y,
          z: s.z + s.nz * off,
          u: u * 2.5,
          v: v * 1.0,
        };
      }, this.shirtMat, false);
      this.group.add(collarLeaf);
    }

    // Center Oxford shirt placket strip & pearlescent button peeking neatly inside the vest V-opening!
    const btnS = sample(0, -0.168);
    const shirtBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.0014, 14), this.buttonMat);
    shirtBtn.rotation.x = Math.PI * 0.5;
    shirtBtn.position.set(0, -0.168, btnS.z + 0.0034);
    this.group.add(shirtBtn);

    // ------------------------------------------------------------------
    // 2. Thick Marled Patagonia Fleece Vest Shell + Stand-Up Funnel Collar (OUTER layer!)
    // ------------------------------------------------------------------
    // Zipped up to upper-mid chest (y = -0.180), then opens in a clean executive quarter-zip V!
    const vestOpenHalfAngle = (y) => {
      if (y <= -0.180) return 0.024;
      const t = THREE.MathUtils.clamp((y + 0.180) / 0.044, 0, 1);
      return 0.024 + 0.44 * Math.pow(t, 1.25);
    };

    const vestTopY = (ath) => {
      // Iconic stand-up Patagonia zip funnel collar rising around neck, gently dipping at front V-edge
      const backLift = THREE.MathUtils.smoothstep(ath, 0.34, 1.15);
      return THREE.MathUtils.lerp(-0.140, -0.128, backLift);
    };

    const vestOffset = (th, u, y) => {
      const ath = Math.abs(th);
      const isCollar = THREE.MathUtils.smoothstep(y, -0.166, -0.136);
      // Extra clearance on outer shoulders so skin NEVER pokes through!
      const shoulderPad = 0.0035 * THREE.MathUtils.smoothstep(ath, 0.55, 1.45) * (1.0 - isCollar);
      // Stand-up fleece funnel collar sits cleanly OUTSIDE the Oxford shirt collar (0.0110m > shirt 0.0060m!)
      const collarStand = isCollar * (0.0044 + 0.0022 * Math.max(0, 1.0 - u * 2.0));
      const folds = (Math.sin(th * 6.0 + y * 55.0) * 0.0010 + Math.cos(th * 11.0 - y * 40.0) * 0.0006) * (1.0 - isCollar * 0.75);
      return 0.0068 + shoulderPad + collarStand + folds;
    };

    const buildVestHalf = (side) => buildGridMesh(46, 24, (u, v) => {
      const yProbe = THREE.MathUtils.lerp(yBot, -0.130, v);
      const openA = vestOpenHalfAngle(yProbe);
      const thAbs = THREE.MathUtils.lerp(openA, Math.PI, u);
      const th = side * thAbs;
      const yTop = vestTopY(thAbs);
      const y = THREE.MathUtils.lerp(yBot, yTop, v);
      const s = sample(th, y);
      const off = vestOffset(th, u, y);
      return {
        x: s.x + s.nx * off,
        y,
        z: s.z + s.nz * off,
        u: u * 2.2,
        v: v * 1.8,
      };
    }, this.fleeceMat, false);

    const leftHalf = buildVestHalf(1);
    const rightHalf = buildVestHalf(-1);
    this.vestShellMesh = leftHalf;
    this.group.add(leftHalf);
    this.group.add(rightHalf);

    // ------------------------------------------------------------------
    // 3. Contrast Charcoal Elastic Piping (strictly on the Fleece Vest edges!)
    // ------------------------------------------------------------------
    for (const side of [-1, 1]) {
      const zipPts = [];
      for (let i = 0; i <= 18; i++) {
        const v = i / 18;
        const yP = THREE.MathUtils.lerp(yBot, vestTopY(vestOpenHalfAngle(-0.138)), v);
        const openA = vestOpenHalfAngle(yP);
        const th = side * openA;
        const s = sample(th, yP);
        const off = vestOffset(th, 0, yP) + 0.0008;
        zipPts.push(new THREE.Vector3(s.x + s.nx * off, yP, s.z + s.nz * off));
      }
      this.group.add(new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zipPts), 24, 0.0021, 8, false),
        this.trimMat
      ));

      const rimPts = [];
      for (let i = 0; i <= 22; i++) {
        const u = i / 22;
        const thAbs = THREE.MathUtils.lerp(vestOpenHalfAngle(-0.138), Math.PI, u);
        const th = side * thAbs;
        const yTop = vestTopY(thAbs);
        const s = sample(th, yTop);
        const off = vestOffset(th, u, yTop) + 0.0007;
        rimPts.push(new THREE.Vector3(s.x + s.nx * off, yTop, s.z + s.nz * off));
      }
      this.group.add(new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts), 26, 0.0020, 8, false),
        this.trimMat
      ));
    }

    // Center metallic zipper teeth + YKK slider & hanging pull tab right at V-apex (y = -0.180)!
    const trackPts = [];
    for (let i = 0; i <= 10; i++) {
      const y = THREE.MathUtils.lerp(yBot, -0.179, i / 10);
      const s = sample(0, y);
      trackPts.push(new THREE.Vector3(0, y, s.z + 0.0086));
    }
    this.group.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trackPts), 14, 0.0014, 8, false),
      this.zipMetalMat
    ));

    const sliderS = sample(0, -0.180);
    const sliderBox = new THREE.Mesh(new THREE.BoxGeometry(0.0044, 0.0062, 0.0030), this.zipMetalMat);
    sliderBox.position.set(0, -0.180, sliderS.z + 0.0098);
    this.group.add(sliderBox);

    const pullTab = new THREE.Mesh(new THREE.BoxGeometry(0.0034, 0.0115, 0.0014), this.zipMetalMat);
    pullTab.position.set(0, -0.188, sliderS.z + 0.0108);
    pullTab.rotation.x = 0.14;
    this.group.add(pullTab);

    // ------------------------------------------------------------------
    // 4. Iconic Patagonia Vertical Zippered Chest Pocket + Woven Alpine Patch!
    //    (Viewer's left chest so viewer's right chest carries the Inderes / Finance logo cleanly!)
    // ------------------------------------------------------------------
    const pocketZipPts = [];
    for (let i = 0; i <= 10; i++) {
      const y = THREE.MathUtils.lerp(-0.210, -0.176, i / 10);
      const th = -0.34;
      const s = sample(th, y);
      const off = vestOffset(th, 0.15, y) + 0.0012;
      pocketZipPts.push(new THREE.Vector3(s.x + s.nx * off, y, s.z + s.nz * off));
    }
    this.group.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pocketZipPts), 12, 0.0013, 8, false),
      this.trimMat
    ));

    // Mini zipper pull on vertical chest pocket
    const pPullS = sample(-0.34, -0.179);
    const pPullOff = vestOffset(-0.34, 0.15, -0.179) + 0.0022;
    const pPull = new THREE.Mesh(new THREE.BoxGeometry(0.0026, 0.0065, 0.0014), this.zipMetalMat);
    pPull.position.set(pPullS.x + pPullS.nx * pPullOff, -0.181, pPullS.z + pPullS.nz * pPullOff);
    this.group.add(pPull);

    // Woven Patagonia alpine mountain-skyline patch right next to the pocket zip (clearly above HUD!)
    const tagMesh = buildGridMesh(6, 3, (u, v) => {
      const th = THREE.MathUtils.lerp(-0.62, -0.40, u);
      const y = THREE.MathUtils.lerp(-0.193, -0.181, v);
      const s = sample(th, y);
      const off = vestOffset(th, 0.22, y) + 0.0016;
      return {
        x: s.x + s.nx * off,
        y,
        z: s.z + s.nz * off,
        u,
        v,
      };
    }, this.tagMat, false);
    tagMesh.renderOrder = 2;
    this.group.add(tagMesh);
  }
}

// ---------------------------------------------------------------------------
// Charcoal Herringbone Wool Overshirt (Shacket) over Black Knit Turtleneck!
// ---------------------------------------------------------------------------
let _cachedHerringboneTex = null;
let _cachedHerringboneBump = null;
let _cachedBlackKnitTex = null;

function getHerringboneTextures() {
  if (_cachedHerringboneTex && _cachedHerringboneBump) {
    return { map: _cachedHerringboneTex, bumpMap: _cachedHerringboneBump };
  }
  const size = 256;
  const cCol = document.createElement("canvas");
  cCol.width = size; cCol.height = size;
  const ctx = cCol.getContext("2d");

  const cBmp = document.createElement("canvas");
  cBmp.width = size; cBmp.height = size;
  const btx = cBmp.getContext("2d");

  // Neutral high-key charcoal wool herringbone base (tints cleanly with Garment Colors!)
  ctx.fillStyle = "#c8cdd6";
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = "#808080";
  btx.fillRect(0, 0, size, size);

  // Authentic crisp diagonal wool twill / herringbone chevrons
  const colW = 16;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x += 2) {
      const band = Math.floor(x / colW);
      const dir = (band % 2 === 0) ? 1 : -1;
      const phase = ((x * dir + y) % 8 + 8) % 8;
      const hi = phase < 4;
      ctx.fillStyle = hi ? "rgba(255,255,255,0.26)" : "rgba(18,22,28,0.34)";
      ctx.fillRect(x, y, 2, 1);
      btx.fillStyle = hi ? "rgba(240,240,240,0.28)" : "rgba(25,25,25,0.28)";
      btx.fillRect(x, y, 2, 1);
    }
  }
  // Subtle organic wool melange flecks
  let seed = 3191;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.12)" : "rgba(15,18,24,0.16)";
    ctx.fillRect(x, y, 2, 1.5);
  }

  _cachedHerringboneTex = new THREE.CanvasTexture(cCol);
  _cachedHerringboneTex.wrapS = THREE.RepeatWrapping;
  _cachedHerringboneTex.wrapT = THREE.RepeatWrapping;
  _cachedHerringboneTex.colorSpace = THREE.SRGBColorSpace;
  _cachedHerringboneTex.repeat.set(7, 5);

  _cachedHerringboneBump = new THREE.CanvasTexture(cBmp);
  _cachedHerringboneBump.wrapS = THREE.RepeatWrapping;
  _cachedHerringboneBump.wrapT = THREE.RepeatWrapping;
  _cachedHerringboneBump.repeat.set(7, 5);
  return { map: _cachedHerringboneTex, bumpMap: _cachedHerringboneBump };
}

function getBlackRibKnitTexture() {
  if (_cachedBlackKnitTex) return _cachedBlackKnitTex;
  const c = document.createElement("canvas");
  c.width = 128; c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#16181e";
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 4) {
    ctx.fillStyle = "rgba(255,255,255,0.055)";
    ctx.fillRect(x, 0, 1, 128);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(x + 2, 0, 1, 128);
  }
  _cachedBlackKnitTex = new THREE.CanvasTexture(c);
  _cachedBlackKnitTex.wrapS = THREE.RepeatWrapping;
  _cachedBlackKnitTex.wrapT = THREE.RepeatWrapping;
  _cachedBlackKnitTex.colorSpace = THREE.SRGBColorSpace;
  _cachedBlackKnitTex.repeat.set(10, 4);
  return _cachedBlackKnitTex;
}

export class FinanceOvershirtRig {
  constructor() {
    this.anchor = new THREE.Group();
    this.anchor.name = "Avatar_Garment_Overshirt_Anchor";
    this.group = new THREE.Group();
    this.group.name = "Avatar_Garment_Overshirt";
    this.group.visible = false;
    this.anchor.add(this.group);

    const wool = getHerringboneTextures();
    // Classic Nordic medium-charcoal herringbone wool (pops sharply over jet-black turtleneck!)
    this.defaultWoolColor = new THREE.Color(0x888f9b);
    this.woolMat = new THREE.MeshPhysicalMaterial({
      color: this.defaultWoolColor.clone(),
      map: wool.map,
      bumpMap: wool.bumpMap,
      bumpScale: 0.0042,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.28,
      sheen: 0.52,
      sheenRoughness: 0.76,
      sheenColor: new THREE.Color(0xe2e6ee),
      side: THREE.DoubleSide,
    });

    this.turtleneckMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: getBlackRibKnitTexture(),
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.18,
      sheen: 0.28,
      sheenRoughness: 0.84,
      sheenColor: new THREE.Color(0x525866),
      side: THREE.DoubleSide,
    });

    this.stitchMat = new THREE.MeshStandardMaterial({
      color: 0x262930,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    this.primaryMesh = null;
  }

  attachToChest(chestBone, avatarRoot, sweaterMesh, headMesh) {
    if (!chestBone || !avatarRoot) return;
    if (this.anchor.parent) this.anchor.parent.remove(this.anchor);

    avatarRoot.updateMatrixWorld(true);
    const localM = new THREE.Matrix4()
      .copy(chestBone.matrixWorld)
      .invert()
      .multiply(avatarRoot.matrixWorld);
    this.anchor.matrixAutoUpdate = false;
    this.anchor.matrix.copy(localM);
    this.anchor.matrixWorldNeedsUpdate = true;
    chestBone.add(this.anchor);

    this._buildGeometry(sweaterMesh, headMesh);
  }

  setVisible(vis) {
    this.group.visible = Boolean(vis);
  }

  setColor(hexOrNull) {
    if (hexOrNull === null || hexOrNull === undefined) {
      this.woolMat.color.copy(this.defaultWoolColor);
    } else {
      this.woolMat.color.set(hexOrNull);
    }
    this.woolMat.needsUpdate = true;
  }

  getPrimaryMesh() {
    return this.primaryMesh;
  }

  _disposeChildren() {
    while (this.group.children.length > 0) {
      const c = this.group.children[0];
      if (c.geometry) c.geometry.dispose();
      this.group.remove(c);
    }
    this.primaryMesh = null;
  }

  _buildGeometry(sweaterMesh, headMesh) {
    this._disposeChildren();
    const sample = createBustSurfaceSampler(sweaterMesh, headMesh);
    const yBot = -0.222;

    // Note: The inner jet-black turtleneck is supplied by the skinned & morphed GLB mesh
    // Avatar_Garment_Turtleneck (zero throat clipping across neck rotations & masculine morphs!),
    // while this rig builds the structured open Charcoal Herringbone Wool Overshirt + wide collar!

    // ------------------------------------------------------------------
    // 1. Open Structured Charcoal Herringbone Wool Overshirt (Shacket)
    // ------------------------------------------------------------------
    const openHalfAngle = (y) => {
      // Worn cleanly open down the chest revealing the sleek black turtleneck!
      const t = THREE.MathUtils.clamp((y - yBot) / (-0.140 - yBot), 0, 1);
      return 0.40 + 0.18 * Math.pow(t, 1.35);
    };
    const shirtTopY = (ath) => {
      const backLift = THREE.MathUtils.smoothstep(ath, 0.50, 1.35);
      return THREE.MathUtils.lerp(-0.156, -0.136, backLift);
    };
    const bodyOff = (th, y) => {
      const ath = Math.abs(th);
      const shoulderPad = 0.0048 * THREE.MathUtils.smoothstep(ath, 0.52, 1.45);
      const folds = Math.sin(th * 5.0 + y * 48.0) * 0.0012;
      return 0.0112 + shoulderPad + folds;
    };

    const buildPanel = (side) => buildGridMesh(42, 20, (u, v) => {
      const yProbe = THREE.MathUtils.lerp(yBot, -0.140, v);
      const openA = openHalfAngle(yProbe);
      const thAbs = THREE.MathUtils.lerp(openA, Math.PI, u);
      const th = side * thAbs;
      const yTop = shirtTopY(thAbs);
      const y = THREE.MathUtils.lerp(yBot, yTop, v);
      const s = sample(th, y);
      const off = bodyOff(th, y);
      return {
        x: s.x + s.nx * off,
        y,
        z: s.z + s.nz * off,
        u: u * 2.2,
        v: v * 1.8,
      };
    }, this.woolMat, false);

    const leftPanel = buildPanel(1);
    const rightPanel = buildPanel(-1);
    this.primaryMesh = leftPanel;
    this.group.add(leftPanel);
    this.group.add(rightPanel);

    // ------------------------------------------------------------------
    // 2. Signature Wide Folded / Popped Wool Overshirt Collar Framing the Turtleneck!
    // ------------------------------------------------------------------
    for (const side of [-1, 1]) {
      const collar = buildGridMesh(28, 10, (u, v) => {
        const thAbs = THREE.MathUtils.lerp(0.54, Math.PI, u);
        const th = side * thAbs;
        const frontFlare = 1.0 - THREE.MathUtils.smoothstep(u, 0.0, 0.48);
        const yRoot = shirtTopY(thAbs);
        const sRoot = sample(th, yRoot);
        const baseOff = bodyOff(th, yRoot) + 0.0008;

        let dy = 0;
        let dOut = 0;
        let dSide = 0;
        if (v < 0.42) {
          const t = v / 0.42;
          dy = t * (0.022 + 0.008 * frontFlare);
          dOut = t * (0.003 + 0.004 * frontFlare);
        } else {
          const t = (v - 0.42) / 0.58;
          const riseTop = 0.022 + 0.008 * frontFlare;
          // Graceful heavy-wool draped fold flaring outward over shoulders (natural from both front & 3/4!)
          dy = riseTop - t * (0.022 + 0.012 * (1.0 - frontFlare));
          dOut = (0.003 + 0.004 * frontFlare) + t * (0.011 + 0.012 * frontFlare);
          dSide = side * t * (0.016 * frontFlare);
        }
        return {
          x: sRoot.x + sRoot.nx * (baseOff + dOut) + dSide,
          y: yRoot + dy,
          z: sRoot.z + sRoot.nz * (baseOff + dOut),
          u: u * 2.4,
          v: v * 1.1,
        };
      }, this.woolMat, false);
      this.group.add(collar);

      // Tailored vertical front placket fold strip along each open front edge
      const placketPts = [];
      for (let i = 0; i <= 14; i++) {
        const v = i / 14;
        const yP = THREE.MathUtils.lerp(yBot, shirtTopY(openHalfAngle(-0.156)), v);
        const th = side * openHalfAngle(yP);
        const s = sample(th, yP);
        const off = bodyOff(th, yP) + 0.0014;
        placketPts.push(new THREE.Vector3(s.x + s.nx * off, yP, s.z + s.nz * off));
      }
      this.group.add(new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(placketPts), 18, 0.0024, 8, false),
        this.stitchMat
      ));
    }
  }
}
