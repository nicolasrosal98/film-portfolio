import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { ViewfinderShader } from './ViewfinderShader.js';

/**
 * Chain: scene → bloom → tone map / sRGB → viewfinder.
 *
 * The viewfinder pass deliberately sits *after* OutputPass so grain, vignette
 * and grade operate on display-referred pixels.
 */
export function buildComposer(renderer, scene, camera, look) {
  const size = renderer.getSize(new THREE.Vector2());

  const composer = new EffectComposer(renderer);
  composer.setSize(size.x, size.y);
  composer.setPixelRatio(renderer.getPixelRatio());

  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(size.x, size.y),
    look.bloom ?? 0.22,
    0.4, // radius
    // Above the exposed value of white, so bloom is a highlight halo rather
    // than a haze over every lit surface.
    1.15 // threshold
  );
  composer.addPass(bloom);

  composer.addPass(new OutputPass());

  const viewfinder = new ShaderPass(ViewfinderShader);
  viewfinder.renderToScreen = true;
  const u = viewfinder.uniforms;
  u.uResolution.value.set(size.x, size.y);
  u.uGrain.value = look.grain ?? 0.055;
  u.uVignette.value = look.vignette ?? 0.42;
  u.uAberration.value = look.aberration ?? 0.0022;
  u.uDistortion.value = look.distortion ?? 0.09;
  composer.addPass(viewfinder);

  return { composer, bloom, viewfinder };
}
