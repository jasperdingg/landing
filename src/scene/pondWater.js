import { Mesh, Geometry, Shader, Texture } from 'pixi.js';
import { hexToRgb01 } from '../util/color.js';

const VERT = `
attribute vec2 aPosition;
attribute vec2 aUV;
varying vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUV;
uniform float uTime;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uCausticColor;
uniform float uCausticIntensity;
uniform float uCausticScale;
uniform float uCausticSpeed;
uniform vec3 uRayColor;
uniform float uRayIntensity;
uniform float uGrain;
uniform sampler2D uOcclusion;
uniform float uOccStrength;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = vUV;

  // Depth: darkest toward the deep center, lighter toward edges/top.
  float radial = distance(uv, vec2(0.5, 0.62));
  float depth = clamp(1.0 - radial * 1.35, 0.0, 1.0);
  vec3 col = mix(uShallowColor, uDeepColor, depth);

  // Caustics: two drifting fbm fields, ridge-combined into filaments,
  // stronger where the water is shallower.
  float t = uTime * uCausticSpeed;
  float n1 = fbm(uv * uCausticScale + vec2(t, -t * 0.7));
  float n2 = fbm(uv * uCausticScale * 1.3 - vec2(t * 0.8, t));
  float caustic = pow(1.0 - abs(n1 - n2), 6.0);
  float occ = texture2D(uOcclusion, vUV).r * uOccStrength;
  col += uCausticColor * caustic * uCausticIntensity * (0.35 + 0.65 * (1.0 - depth)) * (1.0 - occ);

  // God-rays: soft angled interference bands fading away from the top.
  // The beams hold still in place — only their brightness breathes
  // (driftLight scales uRayIntensity); no time term, so no sliding.
  float ray = max(sin(uv.x * 6.0 + uv.y * 2.2), 0.0)
            * max(sin(uv.x * 11.0 - uv.y * 3.1), 0.0);
  ray = pow(ray, 3.0) * (1.0 - uv.y) * (1.0 - uv.y);
  col += uRayColor * ray * uRayIntensity;
  col *= 1.0 - occ * 0.10;

  // Grain to prevent banding in the dark gradient.
  col += (hash(uv * 1013.0) - 0.5) * uGrain;

  gl_FragColor = vec4(col, 1.0);
}
`;

export function createPondWater(app, cfg) {
  const w = app.screen.width;
  const h = app.screen.height;
  const geometry = new Geometry({
    attributes: {
      aPosition: [0, 0, w, 0, w, h, 0, h],
      aUV: [0, 0, 1, 0, 1, 1, 0, 1],
    },
    indexBuffer: [0, 1, 2, 0, 2, 3],
  });
  const shader = Shader.from({
    gl: { vertex: VERT, fragment: FRAG },
    resources: {
      pondUniforms: {
        uTime: { value: 0, type: 'f32' },
        uDeepColor: { value: hexToRgb01(cfg.pond.deepColor), type: 'vec3<f32>' },
        uShallowColor: { value: hexToRgb01(cfg.pond.shallowColor), type: 'vec3<f32>' },
        uCausticColor: { value: hexToRgb01(cfg.pond.causticColor), type: 'vec3<f32>' },
        uCausticIntensity: { value: cfg.pond.causticIntensity, type: 'f32' },
        uCausticScale: { value: cfg.pond.causticScale, type: 'f32' },
        uCausticSpeed: { value: cfg.pond.causticSpeed, type: 'f32' },
        uRayColor: { value: hexToRgb01(cfg.pond.rayColor), type: 'vec3<f32>' },
        uRayIntensity: { value: cfg.pond.rayIntensity, type: 'f32' },
        uGrain: { value: cfg.pond.grain, type: 'f32' },
        uOccStrength: { value: cfg.pond.occlusionStrength, type: 'f32' },
      },
      uOcclusion: Texture.WHITE.source,
    },
  });
  const mesh = new Mesh({ geometry, shader });
  return {
    mesh,
    step(dtSec) {
      shader.resources.pondUniforms.uniforms.uTime += dtSec;
    },
    setOcclusion(source) {
      mesh.shader.resources.uOcclusion = source;
    },
    setLight(causticMul, rayMul) {
      const u = shader.resources.pondUniforms.uniforms;
      u.uCausticIntensity = cfg.pond.causticIntensity * causticMul;
      u.uRayIntensity = cfg.pond.rayIntensity * rayMul;
    },
  };
}
