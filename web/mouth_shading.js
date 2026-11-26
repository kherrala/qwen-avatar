/**
 * Shading and depth ordering for everything inside the mouth.
 *
 * Light. The mouth is a cave: the studio environment does not reach into it and light falls off
 * within a couple of centimetres behind the lips. Without that, the cavity lining mirrors the bright
 * studio and reads as pale flat panels, and the back teeth are as bright as the front ones.
 * Depth is taken from the rest-pose position (front of the face = +Z), so it stays attached to each
 * surface while the jaw opens.
 *
 * Order. Teeth, gums and tongue ride rigidly on the jaw while the skin over them is soft blend shapes
 * added up. In strong mixed expressions (a wide grin with the jaw open while a P or F is spoken) the
 * sums move the skin of the chin or lips a few millimetres behind the gums, and the gums show through.
 * So these meshes are depth-tested as if they stood `behind` metres further from the camera than they
 * are drawn: skin up to that far behind them still covers them, and they are seen only where the face
 * really is open. Among themselves they keep their order, and the cavity lining is further back still.
 */

// near: depth (metres along +Z) that is still fully lit; far: where the light has dropped to `floor`;
// behind: depth-test offset in metres (see above)
const MOUTH_SHADE = {
  lining: { near: 0.090, far: 0.054, floor: 0.14, envMapIntensity: 0.03, roughness: 0.55 },
  teeth: { near: 0.080, far: 0.058, floor: 0.42, behind: 0.009 },
  tongue: { near: 0.076, far: 0.044, floor: 0.32, behind: 0.009 },
};

export function addMouthDepthShade(material, kind) {
  const spec = MOUTH_SHADE[kind];
  if (!spec || material.userData.mouthDepthShade) return;
  material.userData.mouthDepthShade = true;
  if (spec.envMapIntensity !== undefined) material.envMapIntensity = spec.envMapIntensity;
  if (spec.roughness !== undefined) material.roughness = spec.roughness;
  material.customProgramCacheKey = () => `avatar_mouth_depth_${kind}_v2`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vMouthDepth;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMouthDepth = position.z;");
    if (spec.behind) {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <project_vertex>",
        `#include <project_vertex>
         {
           // Same place on screen, depth of a point further along the view axis
           vec4 mouthBehind = projectionMatrix * (mvPosition + vec4(0.0, 0.0, -${spec.behind.toFixed(4)}, 0.0));
           gl_Position.z = mouthBehind.z / mouthBehind.w * gl_Position.w;
         }`
      );
    }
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
