/**
 * Strand shading for the scalp under-cap.
 *
 * The cap is an opaque shell in the hair's root colour that sits under the hair cards so no skin shows
 * through the crown. Wherever the cards part and expose it, a flat fill reads as a painted patch; fine
 * streaks running from the rim up to the crown make the same spot read as more hair lying underneath.
 */
export function addScalpStrands(material) {
  material.customProgramCacheKey = () => "avatar_scalp_strands_v2";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vScalpPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvScalpPos = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         varying vec3 vScalpPos;
         float scalpHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
         float scalpStreak(float x) {
           float i = floor(x);
           float f = fract(x);
           f = f * f * (3.0 - 2.0 * f);
           return mix(scalpHash(i), scalpHash(i + 1.0), f);
         }`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         // Streaks follow the meridians (azimuth around the vertical axis), slightly skewed so they do not
         // read as ruled lines; they converge at the crown, where they fade out before they can alias
         float scalpAz = atan(vScalpPos.x, vScalpPos.z);
         float scalpX = scalpAz * 170.0 + vScalpPos.y * 60.0;
         float scalpS = 0.6 * scalpStreak(scalpX) + 0.4 * scalpStreak(scalpX * 2.41 + 11.0);
         float scalpKeep = smoothstep(0.012, 0.045, length(vScalpPos.xz)) * clamp(1.4 - fwidth(scalpX) * 1.2, 0.0, 1.0);
         diffuseColor.rgb *= mix(0.66, mix(0.40, 0.90, scalpS), scalpKeep);`
      );
  };
}
