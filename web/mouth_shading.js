/**
 * Depth shading for everything inside the mouth.
 *
 * The mouth is a cave: the studio environment does not reach into it and light falls off within a
 * couple of centimetres behind the lips. Without that, the cavity lining mirrors the bright studio and
 * reads as pale flat panels, and the back teeth are as bright as the front ones.
 *
 * Depth is taken from the rest-pose position (front of the face = +Z), so it stays attached to each
 * surface while the jaw opens.
 */

// near: depth (metres along +Z) that is still fully lit; far: where the light has dropped to `floor`
const MOUTH_SHADE = {
  lining: { near: 0.090, far: 0.054, floor: 0.14, envMapIntensity: 0.03, roughness: 0.55 },
  teeth: { near: 0.080, far: 0.058, floor: 0.42 },
  tongue: { near: 0.076, far: 0.044, floor: 0.32 },
};

export function addMouthDepthShade(material, kind) {
  const spec = MOUTH_SHADE[kind];
  if (!spec || material.userData.mouthDepthShade) return;
  material.userData.mouthDepthShade = true;
  if (spec.envMapIntensity !== undefined) material.envMapIntensity = spec.envMapIntensity;
  if (spec.roughness !== undefined) material.roughness = spec.roughness;
  material.customProgramCacheKey = () => `avatar_mouth_depth_${kind}_v1`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vMouthDepth;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMouthDepth = position.z;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vMouthDepth;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         diffuseColor.rgb *= mix(${spec.floor.toFixed(3)}, 1.0, smoothstep(${spec.far.toFixed(4)}, ${spec.near.toFixed(4)}, vMouthDepth));`
      );
  };
  material.needsUpdate = true;
}
