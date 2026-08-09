import * as THREE from 'three';
import { floorTexture } from './textures.js';
import { SPACING, CORRIDOR_START } from '../core/cameraRig.js';

/**
 * The empty stage everything else sits in: fog, floor, air.
 * Kept deliberately dark so the lit media planes carry the image.
 */

export function buildEnvironment(scene, sections, look) {
  const depth = sections.length * SPACING + 80;
  const group = new THREE.Group();
  group.name = 'environment';

  scene.background = new THREE.Color(look.fogColor);
  scene.fog = new THREE.FogExp2(look.fogColor, look.fogDensity);

  // Floor.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(240, depth + 160),
    new THREE.MeshStandardMaterial({
      map: floorTexture(),
      color: 0x2a3242,
      roughness: 0.72,
      metalness: 0.18,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = CORRIDOR_START - depth / 2;
  group.add(floor);

  // Ambient fill so nothing is ever pure black.
  const hemi = new THREE.HemisphereLight(look.fillLight, 0x05070c, 0.35);
  group.add(hemi);

  const amb = new THREE.AmbientLight(0x223047, 0.5);
  group.add(amb);

  group.add(buildDust(depth));

  scene.add(group);
  return group;
}

/**
 * Airborne dust. A tiny shader beats a texture here: the soft disc is computed
 * from gl_PointCoord, and drift/twinkle come free from a time uniform.
 */
function buildDust(depth) {
  const COUNT = 2600;
  const positions = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT);

  for (let i = 0; i < COUNT; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 120;
    positions[i * 3 + 1] = Math.random() * 18;
    positions[i * 3 + 2] = CORRIDOR_START + 20 - Math.random() * (depth + 60);
    seeds[i] = Math.random() * 100;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: 42 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uColor: { value: new THREE.Color(0xbcd2ff) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSize;
      uniform float uPixelRatio;
      attribute float aSeed;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.16 + aSeed) * 1.4;
        p.x += cos(uTime * 0.11 + aSeed * 1.7) * 1.1;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (uSize * uPixelRatio) / max(-mv.z, 0.001);

        // Twinkle, and fade the motes that stray too high.
        float twinkle = 0.45 + 0.55 * sin(uTime * 0.9 + aSeed * 6.2);
        vAlpha = twinkle * smoothstep(18.0, 4.0, p.y) * 0.5;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.05, d) * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.name = 'dust';
  points.userData.material = material;
  return points;
}
