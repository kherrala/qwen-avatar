/**
 * Photographic studio grounding for the avatar renderer:
 *  - a real captured studio HDRI (Poly Haven "studio_small_09", CC0) for image-based lighting + backdrop
 *  - a ground-truth ambient occlusion pass driven by the main render's own depth buffer
 *  - contact-hardening softbox shadows for the key light
 */
import * as THREE from "three";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { CopyShader } from "three/addons/shaders/CopyShader.js";

export const STUDIO_HDRI_URL = "/assets/env/studio_small_09_1k.hdr";

/**
 * Loads the studio HDRI as an equirectangular environment texture.
 * The capture has its bright octabox on the right; rows are mirrored so it lands on the key-light
 * side (camera-left) once the caller rotates the environment by STUDIO_ENV_ROTATION_Y.
 */
export async function loadStudioEnvironment(url = STUDIO_HDRI_URL) {
  const tex = await new RGBELoader().loadAsync(url);
  const { data, width, height } = tex.image;
  const row = new data.constructor(width * 4);
  for (let y = 0; y < height; y++) {
    const start = y * width * 4;
    row.set(data.subarray(start, start + width * 4));
    for (let x = 0; x < width; x++) {
      const src = (width - 1 - x) * 4;
      const dst = start + x * 4;
      data[dst] = row[src];
      data[dst + 1] = row[src + 1];
      data[dst + 2] = row[src + 2];
      data[dst + 3] = row[src + 3];
    }
  }
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

// Puts the seamless white cyclorama behind the avatar and both octaboxes in front of it
export const STUDIO_ENV_ROTATION_Y = Math.PI;

const SOFTBOX_SHADOW_GLSL = /* glsl */`
	#define SOFTBOX_SHADOW_SAMPLES 12
	#define SOFTBOX_SEARCH_UV 0.03

	float softboxNoise( vec2 p ) {
		return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) );
	}

	vec2 softboxDisk( int i, float phi ) {
		float r = sqrt( ( float( i ) + 0.5 ) / float( SOFTBOX_SHADOW_SAMPLES ) );
		float a = float( i ) * 2.39996323 + phi;
		return r * vec2( cos( a ), sin( a ) );
	}

	// Percentage-closer soft shadows for an orthographic (directional) light: the penumbra widens with
	// the blocker-to-receiver gap like a real softbox. lightSize = penumbra width in UV per unit of depth.
	float softboxShadow( sampler2D shadowMap, vec2 shadowMapSize, float lightSize, vec3 coord ) {
		// Receiver-plane depth gradient keeps wide kernels from self-shadowing curved skin
		vec3 dcx = dFdx( coord );
		vec3 dcy = dFdy( coord );
		float det = dcx.x * dcy.y - dcx.y * dcy.x;
		vec2 zGrad = abs( det ) > 1e-12
			? vec2( dcy.y * dcx.z - dcx.y * dcy.z, dcx.x * dcy.z - dcy.x * dcx.z ) / det
			: vec2( 0.0 );
		zGrad = clamp( zGrad, vec2( -0.5 ), vec2( 0.5 ) );

		float texel = 1.0 / shadowMapSize.x;
		float phi = softboxNoise( gl_FragCoord.xy ) * 6.28318530718;

		float blockerDepth = 0.0;
		float blockers = 0.0;
		for ( int i = 0; i < SOFTBOX_SHADOW_SAMPLES; i ++ ) {
			vec2 off = softboxDisk( i, phi ) * SOFTBOX_SEARCH_UV;
			float d = unpackRGBAToDepth( texture2D( shadowMap, coord.xy + off ) );
			if ( d < coord.z + dot( off, zGrad ) - 0.0004 ) {
				blockerDepth += d;
				blockers += 1.0;
			}
		}
		if ( blockers < 0.5 ) return 1.0;

		float gap = max( coord.z - blockerDepth / blockers, 0.0 );
		float filterUv = clamp( lightSize * gap, 1.25 * texel, SOFTBOX_SEARCH_UV );
		float lit = 0.0;
		for ( int i = 0; i < SOFTBOX_SHADOW_SAMPLES; i ++ ) {
			vec2 off = softboxDisk( i, phi + 1.7 ) * filterUv;
			lit += texture2DCompare( shadowMap, coord.xy + off, coord.z + dot( off, zGrad ) );
		}
		return lit / float( SOFTBOX_SHADOW_SAMPLES );
	}

`;

/**
 * Replaces three's fixed-width PCFSoftShadowMap filter (which ignores shadow.radius) with contact-hardening
 * softbox shadows. Call once before any material compiles; shadow.radius then means softboxShadowRadius().
 */
export function installSoftboxShadows() {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (chunk.includes("softboxShadow")) return true;
  const fnAnchor = "float getShadow( sampler2D shadowMap";
  const start = chunk.indexOf("#elif defined( SHADOWMAP_TYPE_PCF_SOFT )");
  const end = chunk.indexOf("#elif defined( SHADOWMAP_TYPE_VSM )");
  if (start < 0 || end < start || !chunk.includes(fnAnchor)) {
    console.warn("Softbox shadows: unexpected three.js shadow chunk, keeping stock PCF soft shadows");
    return false;
  }
  const patched =
    chunk.slice(0, start) +
    "#elif defined( SHADOWMAP_TYPE_PCF_SOFT )\n\n\t\t\tshadow = softboxShadow( shadowMap, shadowMapSize, shadowRadius, shadowCoord.xyz );\n\n\t\t" +
    chunk.slice(end);
  THREE.ShaderChunk.shadowmap_pars_fragment = patched.replace(fnAnchor, SOFTBOX_SHADOW_GLSL + "\t" + fnAnchor);
  return true;
}

/** shadow.radius for a directional light whose source subtends `angularTan` (tan of its angular radius). */
export function softboxShadowRadius(light, angularTan = 0.12) {
  const cam = light.shadow.camera;
  return (angularTan * (cam.far - cam.near)) / (cam.right - cam.left);
}

/**
 * Composer entry pass: renders the scene once into its own MSAA target and hands a resolved,
 * optionally ambient-occluded image to the rest of the chain. Keeping MSAA out of the composer's
 * ping-pong buffers matters: every full-screen pass drawn into a multisampled target pays for the
 * extra samples plus another full-resolution resolve, which dominated the frame time.
 */
export class StudioScenePass extends Pass {
  /** @param ao  SceneDepthAOPass options, or null to skip ambient occlusion */
  constructor(scene, camera, { samples = 0, ao = null } = {}) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = true;
    this.sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples,
      depthTexture: ao ? new THREE.DepthTexture(1, 1) : null,
    });
    this.aoPass = ao ? new SceneDepthAOPass(scene, camera, ao) : null;
    this.copyQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms),
      vertexShader: CopyShader.vertexShader,
      fragmentShader: CopyShader.fragmentShader,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    }));
  }

  setSize(width, height) {
    this.sceneTarget.setSize(width, height);
    if (this.aoPass) this.aoPass.setSize(width, height);
  }

  render(renderer, writeBuffer /*, readBuffer, deltaTime, maskActive */) {
    renderer.setRenderTarget(this.sceneTarget);
    renderer.render(this.scene, this.camera);

    if (this.aoPass && this.aoPass.enabled) {
      this.aoPass.renderToScreen = this.renderToScreen;
      this.aoPass.render(renderer, writeBuffer, this.sceneTarget);
    } else {
      this.copyQuad.material.uniforms.tDiffuse.value = this.sceneTarget.texture;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.copyQuad.render(renderer);
    }
  }

  dispose() {
    this.sceneTarget.depthTexture?.dispose();
    this.sceneTarget.dispose();
    this.aoPass?.dispose();
    this.copyQuad.material.dispose();
    this.copyQuad.dispose();
  }
}

/**
 * GTAO that reads the depth already rendered for the scene instead of re-rendering it with an
 * override material. That keeps alpha-tested hair cards, morphs, skinning and shader-driven hair
 * physics pixel-exact in the occlusion, at no extra geometry cost.
 * The buffer passed as readBuffer must carry a depthTexture.
 */
export class SceneDepthAOPass extends GTAOPass {
  constructor(scene, camera, { resolutionScale = 0.5, intensity = 0.38, radius = 0.024, samples = 12 } = {}) {
    super(scene, camera, 256, 256);
    this.resolutionScale = resolutionScale;
    this.blendIntensity = intensity;
    this._sceneDepth = null;
    // Tight local contact occlusion (~2.4 cm): grounds nostrils, eyelids, hair roots & collar
    // without casting muddy grey halos across sunlit cheeks, forehead or jaw contours.
    this.updateGtaoMaterial({ radius, distanceExponent: 1.4, thickness: 0.85, scale: 1.05, samples, screenSpaceRadius: false });
    this.updatePdMaterial({ lumaPhi: 10, depthPhi: 3.5, normalPhi: 4.0, radius: 4, rings: 2, samples: 8 });
  }

  setSize(width, height) {
    super.setSize(
      Math.max(1, Math.floor(width * this.resolutionScale)),
      Math.max(1, Math.floor(height * this.resolutionScale)),
    );
  }

  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    // Tolerates a source whose depth texture changes between frames (e.g. composer ping-pong buffers)
    const depth = readBuffer.depthTexture;
    if (depth && depth !== this._sceneDepth) {
      if (this._sceneDepth === null) {
        // First frame: switch from the pass's own G-buffer to depth-reconstructed normals
        this.setGBuffer(depth);
        this.gtaoMaterial.needsUpdate = true;
        this.pdMaterial.needsUpdate = true;
      } else {
        this.gtaoMaterial.uniforms.tDepth.value = depth;
        this.pdMaterial.uniforms.tDepth.value = depth;
      }
      this._sceneDepth = depth;
    }
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}
