/**
 * Shell fur for the beard and stubble meshes: real height instead of a painted layer.
 *
 * Each beard mesh is a single skin-hugging surface with hairs painted into its texture. That layer
 * stays as the shaded skin between the roots; on top of it go a stack of copies, each pushed a little
 * further out along the surface normal and drawing one cross-section of a procedural field of
 * individual hairs. Every hair has its own root position, length, thickness, bend and taper, and the
 * growth direction wanders across the face, so the stack reads as
 * bristles that stand off the skin, overlap the jawline and shift against the skin as the head turns.
 * The painted texture still decides where hair grows and how dense it is.
 */
import * as THREE from "three";

// Per beard style:
//   layers   shells above the painted base layer
//   height   length of the longest hairs in metres, measured straight out from the skin
//   cell     root spacing in metres (one hair per cell, in three overlapping grids)
//   radius   hair radius at the root, in cells
//   lean     how far a full-length tip ends up from its root, in cells (hairs grow roughly down the face)
//   density  painted alpha at which hair starts / is at full density and full length (hairs get
//            sparser and shorter toward the feathered edge of the painted beard)
//   fill     share of cells that carry a hair where the painted density is full
const SHELL_SPECS = [
  { match: "Stubble", layers: 5, height: 0.0010, cell: 0.00050, radius: 0.150, lean: 0.9, density: [0.06, 0.40], fill: 0.46 },
  { match: "Goatee", layers: 14, height: 0.0034, cell: 0.00042, radius: 0.160, lean: 5.6, density: [0.05, 0.62], fill: 0.66 },
  { match: "Trimmed", layers: 14, height: 0.0030, cell: 0.00042, radius: 0.160, lean: 5.0, density: [0.05, 0.62], fill: 0.66 },
];

/**
 * Hair roots are laid out on a grid in surface distance, but the beard UVs are stretched differently
 * on the jaw panel and the moustache strip. This adds a per-vertex copy of the UVs rescaled to metres,
 * one scale per UV island, so hairs come out the same size everywhere.
 */
function addFurCoordinates(geometry) {
  if (geometry.getAttribute("aFurUv")) return;
  const pos = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const n = pos.count;
  const index = geometry.index ? geometry.index.array : Uint32Array.from({ length: n }, (_, i) => i);

  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  };
  for (let t = 0; t < index.length; t += 3) {
    const a = find(index[t]);
    parent[find(index[t + 1])] = a;
    parent[find(index[t + 2])] = a;
  }

  // Metres per UV unit along u and along v for every island, from the grid edges that run along one axis
  const sums = new Map();
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = index[t + e], b = index[t + (e + 1) % 3];
      const du = Math.abs(uv.getX(a) - uv.getX(b)), dv = Math.abs(uv.getY(a) - uv.getY(b));
      if (du > 1e-6 && dv > 1e-6) continue;
      const root = find(a);
      if (!sums.has(root)) sums.set(root, [0, 0, 0, 0]);
      const s = sums.get(root);
      const len = p.fromBufferAttribute(pos, a).distanceTo(q.fromBufferAttribute(pos, b));
      if (du > 1e-6) { s[0] += len; s[1] += du; } else if (dv > 1e-6) { s[2] += len; s[3] += dv; }
    }
  }

  const fur = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const s = sums.get(find(i));
    fur[i * 2] = uv.getX(i) * (s && s[1] > 0 ? s[0] / s[1] : 0.1);
    fur[i * 2 + 1] = uv.getY(i) * (s && s[3] > 0 ? s[2] / s[3] : 0.1);
  }
  geometry.setAttribute("aFurUv", new THREE.BufferAttribute(fur, 2));
}

// Skin at the mouth corners is pulled to several times its rest size when the jaw opens, and what it
// then shows is the inside of the cheek: hairs there thin out with the stretch (surface area under
// this pixel now, against the same patch in the rest pose). Only around the corners (rest-pose
// position, +Y up, +Z front), so face-shape sliders that resize the jaw leave the beard alone.
const FUR_STRETCH_FADE = `
  float furCorner = smoothstep(0.017, 0.009, length(vec2(abs(vFurRest.x) - 0.024, vFurRest.y + 0.0365))) * step(0.04, vFurRest.z);
  if (furCorner > 0.0) {
    float furStretch = length(cross(dFdx(vViewPosition), dFdy(vViewPosition)))
                     / max(length(cross(dFdx(vFurRest), dFdy(vFurRest))), 1e-12);
    diffuseColor.a *= 1.0 - furCorner * smoothstep(2.0, 3.2, furStretch);
  }`;

/** The painted base layer thins out on stretched skin the same way the shells above it do. */
function fadeStretchedBase(material) {
  if (material.userData.furStretchFade) return;
  material.userData.furStretchFade = true;
  material.customProgramCacheKey = () => "avatar_beard_base_v3";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFurRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFurRest = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFurRest;")
      .replace("#include <map_fragment>", `#include <map_fragment>${FUR_STRETCH_FADE}`);
  };
  material.needsUpdate = true;
}

function shellMaterial(base, spec, t) {
  const mat = base.clone();
  const perLayer = spec.lean / spec.layers;
  const uniforms = {
    uShellOffset: { value: spec.height * t },
    uShellT: { value: t },
    uFurCell: { value: spec.cell },
    uFurRadius: { value: spec.radius },
    uFurLean: { value: spec.lean },
    // A leaning hair crosses each shell at a slant: stretch its cross-section along the lean so
    // consecutive shells overlap into one strand instead of a row of dots
    uFurStretch: { value: 1.0 + 0.5 * perLayer / spec.radius },
    uFurDensity: { value: new THREE.Vector3(spec.density[0], spec.density[1], spec.fill) },
  };
  mat.userData = {};
  mat.customProgramCacheKey = () => "avatar_beard_shell_v9";
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uShellOffset;\nattribute vec2 aFurUv;\nvarying vec2 vFurUv;\nvarying vec3 vFurRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += normalize(objectNormal) * uShellOffset;\nvFurUv = aFurUv;\nvFurRest = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform float uShellT;
         uniform float uFurCell;
         uniform float uFurRadius;
         uniform float uFurLean;
         uniform float uFurStretch;
         uniform vec3 uFurDensity;
         varying vec2 vFurUv;
         varying vec3 vFurRest;
         vec3 furHash(vec2 p) {
           vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
           q += dot(q, q.yxz + 33.33);
           return fract((q.xxy + q.yzz) * q.zyx);
         }
         float furNoise(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           return mix(mix(furHash(i).x, furHash(i + vec2(1.0, 0.0)).x, f.x),
                      mix(furHash(i + vec2(0.0, 1.0)).x, furHash(i + vec2(1.0, 1.0)).x, f.x), f.y);
         }
         // Cross-section at this shell of one family of hairs: x = coverage, y = per-hair tone variation.
         // frame: the family's own root grid; angle: its growth direction in radians off straight down
         // the face; reach: how far its hairs lean compared with uFurLean.
         vec2 furLayer(vec2 g, mat2 frame, float seed, float density, float angle, float reach) {
           vec2 dir = vec2(sin(angle), cos(angle));
           vec2 gl = frame * (g - uShellT * uFurLean * reach * dir) + seed;
           vec2 along = normalize(frame * dir);
           vec2 id = floor(gl);
           vec2 f = fract(gl);
           vec3 h = furHash(id);
           float pick = fract(h.x * 7.31 + h.y * 3.17);
           float thick = mix(0.58, 1.42, fract(h.y * 11.3 + h.z * 5.1));
           // Most hairs reach close to full length, a good share stop well short
           float len = mix(0.30, 1.0, pow(h.z, 0.75)) * mix(0.30, 1.0, density);
           float alive = step(pick, density * uFurDensity.z) * step(uShellT, len);
           float r = uFurRadius * thick * (1.0 - 0.78 * uShellT / len);
           // Root anywhere in the cell; every hair also bends its own way as it grows out
           vec2 c = 0.3 + 0.4 * h.xy + (vec2(h.z, pick) - 0.5) * vec2(0.55, 0.35) * uShellT * uShellT;
           vec2 v = f - c;
           float d = length(vec2(dot(v, vec2(along.y, -along.x)), dot(v, along) / uFurStretch));
           float aa = 0.6 * max(fwidth(gl.x), fwidth(gl.y));
           return vec2(alive * (1.0 - smoothstep(r - aa, r + aa, d)), h.y);
         }`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
         float furDensity = smoothstep(uFurDensity.x, uFurDensity.y, diffuseColor.a);
         vec2 furG = vFurUv / uFurCell;
         // Growth direction drifts across the face (whorls a centimetre or two across, plus finer disorder),
         // and three families of hairs cross each other at different angles and lengths
         float furSwirl = (furNoise(vFurUv * 70.0) - 0.5) * 1.2 + (furNoise(vFurUv * 300.0 + 9.0) - 0.5) * 0.6;
         vec2 furA = furLayer(furG, mat2(1.0, 0.0, 0.0, 1.0), 0.0, furDensity, furSwirl, 1.0);
         vec2 furB = furLayer(furG, mat2(0.78, -0.28, 0.28, 0.78), 17.3, furDensity, furSwirl + 0.60, 0.80);
         vec2 furC = furLayer(furG, mat2(0.92, 0.40, -0.40, 0.92), 41.7, furDensity, furSwirl - 0.65, 0.62);
         vec2 fur = furA.x > furB.x ? furA : furB;
         fur = fur.x > furC.x ? fur : furC;
         // Too far away to resolve single hairs: fade to their average coverage instead of sparkling
         float furPx = sqrt(fwidth(furG.x) * fwidth(furG.y));
         float furMean = furDensity * uFurDensity.z * 0.30 * (1.0 - 0.8 * uShellT);
         diffuseColor.a = mix(fur.x * 0.96, furMean, smoothstep(0.5, 1.2, furPx));
         ${FUR_STRETCH_FADE}
         // Roots sit in the shade of the tips; every hair is a slightly different tone
         diffuseColor.rgb = (diffuseColor.rgb * mix(0.55, 1.20, uShellT) + 0.030 * uShellT * uShellT) * mix(0.78, 1.22, fur.y);`
      );
  };
  return mat;
}

/**
 * Adds shell layers for one beard mesh as its siblings. Returns the created meshes; they share the
 * source's geometry, skeleton and morph weights, so they follow every expression automatically.
 */
export function addBeardShells(mesh) {
  const spec = SHELL_SPECS.find((s) => mesh.name.includes(s.match));
  if (!spec || !mesh.isMesh || !mesh.parent) return [];
  addFurCoordinates(mesh.geometry);
  const shells = [];
  const baseMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (let i = 1; i <= spec.layers; i++) {
    const t = i / spec.layers;
    const shell = mesh.clone(false);
    shell.name = `${mesh.name}_Shell${i}`;
    shell.material = Array.isArray(mesh.material)
      ? mesh.material.map((m) => shellMaterial(m, spec, t))
      : shellMaterial(mesh.material, spec, t);
    // Same weights array as the source: whatever drives its blendshapes drives the shells too
    if (mesh.morphTargetInfluences) shell.morphTargetInfluences = mesh.morphTargetInfluences;
    shell.renderOrder = mesh.renderOrder + i * 0.01;
    shell.castShadow = false;
    shell.receiveShadow = mesh.receiveShadow;
    shell.visible = mesh.visible;
    mesh.parent.add(shell);
    shells.push(shell);
  }
  // Only now: the shell materials above are clones of the unpatched base
  baseMaterials.forEach(fadeStretchedBase);
  return shells;
}
