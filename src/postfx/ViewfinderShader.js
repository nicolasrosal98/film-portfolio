import * as THREE from 'three';

/**
 * The "looking through a camera" pass.
 *
 * Runs after OutputPass, i.e. on tone-mapped sRGB pixels, so vignette, grain
 * and grade behave the way they would on a monitor rather than in linear light.
 *
 *   lens distortion → chromatic aberration → defocus → grade → vignette → grain
 */
export const ViewfinderShader = {
  name: 'ViewfinderShader',

  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uDistortion: { value: 0.09 },
    uAberration: { value: 0.0022 },
    uBlur: { value: 0.0 },
    uVignette: { value: 0.42 },
    uGrain: { value: 0.055 },
    uScanline: { value: 0.012 },
    uSaturation: { value: 0.92 },
    uExposure: { value: 1.0 },
    uFlash: { value: 0.0 },
  },

  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uDistortion;
    uniform float uAberration;
    uniform float uBlur;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uScanline;
    uniform float uSaturation;
    uniform float uExposure;
    uniform float uFlash;

    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    /* Six-tap ring blur. Cheap stand-in for depth of field: the amount is
       driven from scroll velocity so fast moves go soft, then snap to focus. */
    vec3 defocus(sampler2D tex, vec2 uv, float radius) {
      vec3 sum = texture2D(tex, uv).rgb;
      if (radius < 0.0005) return sum;
      float a = uTime * 0.7;
      for (int i = 0; i < 6; i++) {
        float ang = a + float(i) * 1.0471975; // 60 degrees
        vec2 off = vec2(cos(ang), sin(ang)) * radius;
        off.x *= uResolution.y / uResolution.x;
        sum += texture2D(tex, uv + off).rgb;
      }
      return sum / 7.0;
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      // Barrel distortion — the glass in front of the sensor.
      vec2 uv = 0.5 + centered * (1.0 - uDistortion * r2);

      // Lateral chromatic aberration, stronger toward the corners.
      float amt = uAberration * (0.35 + r2 * 4.0);
      vec2 dir = centered;

      vec3 color;
      color.r = defocus(tDiffuse, uv - dir * amt, uBlur).r;
      color.g = defocus(tDiffuse, uv, uBlur).g;
      color.b = defocus(tDiffuse, uv + dir * amt, uBlur).b;

      // Anything the lens pushed off-sensor reads as black.
      vec2 edge = step(vec2(0.0), uv) * step(uv, vec2(1.0));
      color *= edge.x * edge.y;

      color *= uExposure;

      // Grade: desaturate slightly, lift the shadows cold, warm the highlights.
      float lum = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(lum), color, uSaturation);
      color += vec3(-0.004, 0.002, 0.020) * (1.0 - lum);
      color += vec3(0.020, 0.006, -0.010) * pow(lum, 2.0);

      // Sensor readout banding. Very low by default; it just breaks up flats.
      float band = sin(vUv.y * uResolution.y * 1.1 + uTime * 2.0) * 0.5 + 0.5;
      color *= 1.0 - uScanline * band;

      // Vignette.
      color *= clamp(1.0 - uVignette * pow(r2 * 2.0, 1.25), 0.0, 1.0);

      // Animated grain, weighted toward the shadows like real film.
      float n = hash(vUv * uResolution + fract(uTime) * 941.0) - 0.5;
      color += n * uGrain * (1.25 - lum * 0.75);

      // Shutter flash on section change.
      color += uFlash;

      gl_FragColor = vec4(color, 1.0);
    }
  `,
};
