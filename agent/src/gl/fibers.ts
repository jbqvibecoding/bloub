import { DEPTH, GROUND } from '../body.js'
import { MAX_STROKES } from '../pose.js'
import { DYES } from './clay.js'
import { BODY, COLOR, HEADER } from './shaders.js'
import type { Pile } from '../materials.js'

/** The parts of the fiber shader that differ between coats. */
interface Weave {
  /** Bend the fiber. Sets the point `p` and its direction `along`, or `strand` in three dimensions. */
  path: string
  /** Set the half `width` in pixels and the `coverage`. */
  width: string
  /** Set the `color` and the `shade` that scales it. */
  light: string
  /** Functions that `light` and `skin` share. */
  shared?: string
  /** Color of the skin under the fibers, from its `normal`, its place `at` and the `wrap` of light. */
  skin: string
}

/** Long fibers that fall from the crown. */
const FALL: Weave = {
  path: `
  vec2 origin = at + uTurn * max(aRoot.z, 0.0);
  vec2 a = fiber * mix(normal.xy, comb, lay * 0.8);
  vec2 b = fiber * (comb * lay * 0.3 - normal.xy * 0.12 + push * 0.85) + aComb.zw * uFur.z;
  float curl = fiber * 0.07 * sin(s * 5.2 + aRandom.z * 6.283) * s;
  vec2 across = normalize(vec2(-a.y, a.x) + 1e-5);
  vec2 p = origin + a * s + b * s * s + across * curl;
  vec2 along = normalize(a + 2.0 * b * s + 1e-5);
  vec3 strand = normalize(vec3(a + 2.0 * b * s, fiber * normal.z * (1.0 - 0.85 * lay * s) + 1e-4));
`,
  width: `
  float wanted = 0.5 * uFur.w * aNormal.w * uPx * mix(1.0, 0.24, s * s);
  float width = max(wanted, 0.55);
  float coverage = min(1.0, wanted / width) * (1.0 - smoothstep(0.82, 1.0, s) * 0.75);
`,
  light: `
  vec3 facing = normalize(normal + strand * 0.35);
  float wrap = clamp(dot(facing, uLight) * 0.5 + 0.5, 0.0, 1.0);
  float lit = wrap * wrap;
  float open = smoothstep(0.0, 0.8, s);
  vec3 color = mix(uDeep, uBase, mix(open, 1.0, uSoft) * (0.3 + 0.7 * wrap));
  color = mix(color, uTip, smoothstep(0.35 - 0.3 * uSoft, 1.0, s) * clamp(lit * 0.8 + glow, 0.0, 0.95));

  vec3 halfway = normalize(uLight + vec3(0.0, 0.0, 1.0));
  float slope = dot(strand, halfway);
  float sheen = pow(sqrt(max(0.0, 1.0 - slope * slope)), 26.0);
  color += uTip * sheen * 0.16 * lit * open;

  float outline = 1.0 - clamp(normal.z * 1.35, 0.0, 1.0);
  float back = clamp(dot(normal.xy, normalize(uLight.xy)), 0.0, 1.0);
  color = mix(color, uRim, outline * outline * back * back * smoothstep(0.1, 0.9, s) * 0.85);

  float shade = 1.0 + open * 0.2 * aRandom.x + 0.13 * aRandom.w;
  shade *= mix(0.72, 1.06, ease(0.8, -0.6, normal.y));
  shade *= 1.0 - 0.5 * dent;
  shade *= 1.0 + 0.1 * parted;
`,
  skin: 'mix(uDeep * 0.7, uBase * 0.6, wrap * wrap)',
}

/** Very fine fibers in three layers that drift in wisps. */
const WISPS: Weave = {
  path: `
  float layer = aRandom.y;
  vec2 origin = at - normal.xy * 0.02 + uTurn * max(aRoot.z, 0.0);
  vec2 a = fiber * mix(normal.xy, comb, lay * 0.86);
  vec2 b = fiber * (comb * lay * 0.3 - normal.xy * 0.1 + push * 0.85) + aComb.zw * uFur.z;
  float curl = fiber * 0.16 * sin(s * 3.4 + aRandom.z * 6.283) * s;
  vec2 across = normalize(vec2(-a.y, a.x) + 1e-5);
  vec2 p = origin + a * s + b * s * s + across * curl;
  vec2 along = normalize(a + 2.0 * b * s + 1e-5);
  vec3 strand = normalize(vec3(a + 2.0 * b * s, fiber * normal.z * (1.0 - 0.85 * lay * s) + 1e-4));
`,
  width: `
  float thickness = layer < 0.5 ? 1.8 : layer > 1.5 ? 0.6 : 1.0;
  float wanted = 0.5 * uFur.w * aNormal.w * uPx * mix(1.0, 0.15, s) * thickness;
  float width = max(wanted, 0.5);
  float coverage = min(1.0, wanted / width) * (1.0 - smoothstep(0.4, 1.0, s) * 0.85) * 0.9;
`,
  light: `
  float wrap = clamp(dot(normalize(normal + strand * 0.25), uLight) * 0.5 + 0.5, 0.0, 1.0);

  // How far this point lies outside the outline of the skin. The fur is thin there.
#ifdef DOODLE
  float outside = dot(p - origin, normalize(normal.xy + 1e-5)) - aPiece.y;
#else
  float rise = aRoot.z * ${(1 / DEPTH).toFixed(4)};
  float rho = sqrt(clamp(1.0 - rise * rise, 0.04, 1.0));
  float outside = dot(p - origin, normalize(normal.xy + 1e-5)) - ring * (1.0 / rho - 1.0);
#endif
  float thin = smoothstep(-0.07, 0.1, outside) * (1.0 - 0.75 * smoothstep(0.35, 1.0, normal.y));

  // Wisps that lean toward the light catch more of it.
  float tone = wrap + 0.16 * dot(comb, uLight.xy) * normal.z + 0.12 * aRandom.w + 0.08 * aRandom.x;
  tone -= (layer < 0.5 ? 0.2 : 0.17) * (1.0 - s) * (1.0 - uSoft) * (1.0 - thin);
  tone -= 0.1 * smoothstep(0.1, 1.0, normal.y + normal.x * 0.4);
  vec3 color = mix(mix(uDeep, uBase, 0.12), uBase, clamp((tone - 0.08) / 0.62, 0.0, 1.0));
  color = mix(color, uTip, clamp((tone - 0.62) * 0.95 + glow * 0.8, 0.0, 0.9));
  color *= 1.0 + 0.16 * aRandom.w + 0.1 * aRandom.x;

  // Light passes through the thin fur along the outline, most of all toward the light.
  float back = clamp(dot(normal.xy, normalize(uLight.xy)) * 0.55 + 0.45, 0.0, 1.0);
  color = mix(color, mix(uBase, uTip, 0.3), thin * 0.45);
  color = mix(color, mix(uTip, uRim, 0.6), thin * back * back * 0.62);

  float shade = 1.0;
  shade *= 1.0 - 0.5 * dent;
  shade *= 1.0 + 0.1 * parted;
`,
  skin: 'mix(uDeep, uBase, clamp((wrap - 0.2) / 0.75, 0.0, 1.0))',
}

/** Locks that wind around a shared axis. */
const RINGLETS: Weave = {
  path: `
  float hand = aRandom.y;
  float grown = smoothstep(0.0, 0.22, s);
  vec2 origin = at + uTurn * max(aRoot.z, 0.0);
  vec2 axis = mix(normal.xy, comb, lay) + push * 0.5 * s;
  vec2 across = normalize(vec2(-axis.y, axis.x) + 1e-5);
  vec2 ahead = vec2(across.y, -across.x);
  const float TURNS = 8.6;
  float angle = hand * TURNS * s + aRandom.z * 7.0 + aRandom.x * 0.42;
  float radius = uFur.x * 0.3 * grown * (1.0 - 0.45 * s) * (0.86 + 0.28 * fract(aNormal.w * 17.0));
  vec2 coil = across * cos(angle) + ahead * sin(angle) * 0.85;
  vec2 spin = (ahead * cos(angle) * 0.85 - across * sin(angle)) * hand * TURNS;
  vec2 p = origin + aComb.zw * uFur.z * grown + axis * fiber * 0.5 * s + coil * radius;
  vec2 pull = axis * fiber * 0.5 + spin * radius + 1e-5;
  vec2 along = normalize(pull);
  float front = sin(angle + 0.6);
  vec3 strand = normalize(vec3(pull, uFur.x * (0.3 + hand * 2.4 * cos(angle + 0.6) * grown)));
`,
  width: `
  float wanted = 0.5 * uFur.w * aNormal.w * uPx * mix(1.0, 0.7, s);
  float width = max(wanted, 0.55);
  float coverage = min(1.0, wanted / width) * (1.0 - smoothstep(0.9, 1.0, s) * 0.8);
`,
  light: `
  vec3 facing = normalize(normal + vec3(coil * 0.9, front * 0.4) * grown);
  float wrap = clamp(dot(facing, uLight) * 0.5 + 0.5, 0.0, 1.0);
  float open = mix(0.3 + 0.7 * smoothstep(-0.95, 0.6, front), 0.92, uSoft) * mix(0.45, 1.0, grown);
  float gleam = open * open * smoothstep(0.45, 1.0, wrap) * 0.55 * grown;
  vec3 color = mix(uDeep, uBase, clamp(open * (0.2 + 0.95 * wrap), 0.0, 1.0));
  color = mix(color, uTip, clamp(gleam + glow * 0.7, 0.0, 0.95));

  vec3 halfway = normalize(uLight + vec3(0.0, 0.0, 1.0));
  float slope = dot(strand, halfway);
  float sheen = pow(sqrt(max(0.0, 1.0 - slope * slope)), 20.0);
  color += uTip * sheen * 0.22 * wrap * wrap * open;

  float outline = 1.0 - clamp(normal.z * 1.3, 0.0, 1.0);
  float back = clamp(dot(normal.xy, normalize(uLight.xy)), 0.0, 1.0);
  color = mix(color, uRim, outline * outline * back * back * grown * open * 0.6);

  float shade = 1.0 + 0.1 * aRandom.x + 0.1 * aRandom.w;
  shade *= mix(0.66, 1.06, ease(0.85, -0.6, normal.y));
  shade *= 1.0 - 0.45 * dent;
  shade *= 1.0 + 0.1 * parted;
`,
  skin: 'mix(uDeep * 0.7, uBase * 0.6, wrap * wrap)',
}

/** A short upright pile. Its color depends on how far the fibers lean toward the viewer. */
const NAP: Weave = {
  path: `
  vec2 origin = at - normal.xy * 0.018 + uTurn * max(aRoot.z, 0.0);
  vec2 a = (fiber + 0.012) * mix(normal.xy, comb, lay * 0.7);
  vec2 b = fiber * (comb * lay * 0.3 + push * 0.85);
  vec2 p = origin + a * s + b * s * s;
  vec2 along = normalize(a + 2.0 * b * s + 1e-5);
`,
  width: `
  float wanted = 0.5 * uFur.w * aNormal.w * uPx * mix(1.0, 0.5, s);
  float width = max(wanted, 0.5);
  float coverage = min(1.0, wanted / width) * (1.0 - smoothstep(0.4, 1.0, s) * 0.7) * 0.8;
`,
  shared: `
float drift(vec2 p, float scale, float phase) {
  return sin(p.x * scale + phase + 1.9 * sin(p.y * scale * 0.83 + phase * 1.7)) *
    cos(p.y * scale * 1.13 - phase + 1.6 * sin(p.x * scale * 0.71 + phase * 2.3));
}

// The pile looks deep head-on and glows at grazing angles. Brushed patches lean toward the light
// or away from it.
vec3 velvet(vec3 normal, vec2 at, float lean) {
  float nap = 1.1 * drift(at, 3.4, 0.9) + 0.4 * drift(at, 8.3, 3.1) + lean;
  float wrap = clamp(dot(normal, uLight) * 0.5 + 0.5 + nap * 0.06, 0.0, 1.0);
  float grazing = 1.0 - clamp(normal.z * 1.02, 0.0, 1.0);
  float back = clamp(dot(normal.xy, normalize(uLight.xy)) * 0.6 + 0.4, 0.0, 1.0);
  vec3 color = mix(uDeep, uBase, clamp((wrap - 0.08) / 0.72, 0.0, 1.0));
  color = mix(color, uTip, clamp((wrap - 0.68) * 0.5, 0.0, 1.0));
  color *= 1.0 + 0.12 * nap * (1.0 - grazing);
  color = mix(color, uTip, grazing * sqrt(grazing) * (0.24 + 0.62 * wrap));
  color = mix(color, uRim, grazing * grazing * grazing * back * 0.55);
  color = mix(color, mix(uBase, uDeep, 0.35), grazing * grazing * paleness(uBase) * 0.8);
  return color * mix(0.74, 1.03, ease(0.95, -0.4, normal.y));
}
`,
  light: `
  vec3 color = velvet(normal, at, 1.6 * dot(push, uLight.xy) + 0.9 * aRandom.x);
  color = mix(color, uTip, clamp(glow * 0.6, 0.0, 0.9));
  float shade = (1.0 - 0.45 * dent) * mix(mix(0.9, 1.0, uSoft), 1.05, s) * (1.0 + 0.08 * aRandom.x);
`,
  skin: 'velvet(aNormal, aRoot.xy, 0.0)',
}

const WEAVES: Record<Pile['flow'], Weave> = {
  fall: FALL,
  wisps: WISPS,
  ringlets: RINGLETS,
  nap: NAP,
}

/** Vertex shader for the fibers of one kind of coat. */
function fiberVertex({ flow, segments }: Pile) {
  const { path, width, light, shared = '' } = WEAVES[flow]

  return `${HEADER}${BODY}${COLOR}
const float FLOOR = ${(GROUND + 0.01).toFixed(4)};
layout(location = 0) in vec4 aRoot;
layout(location = 1) in vec4 aNormal;
layout(location = 2) in vec4 aComb;
layout(location = 3) in vec4 aRandom;
#ifdef DOODLE
layout(location = 4) in vec4 aPiece; // its dye, the distance to its edge, and half of its width there
#endif
uniform vec4 uFur;
uniform vec4 uSway;
uniform vec4 uRipple;
uniform vec4 uSwirl;
uniform vec4 uPress;
uniform vec4 uStrokes[${MAX_STROKES}];
uniform vec3 uLight;
uniform vec3 uDeep;
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uRim;
uniform float uExposure;
uniform float uSoft;
out vec3 vColor;
out vec3 vEdge;
${DYES}${shared}
void main() {
#ifdef DOODLE
  wear(int(aPiece.x));
#endif
  float s = float(gl_VertexID >> 1) / ${segments.toFixed(1)};
  float side = float(gl_VertexID & 1) * 2.0 - 1.0;
  vec2 at = aRoot.xy;
  vec3 normal = aNormal.xyz;
  vec2 comb = aComb.xy;
  float fiber = uFur.x * aRoot.w;
  float lay = uFur.y;
  float glow = 0.0;

  // Every influence below is a push on the tip, in fiber lengths.
  vec2 push = uSway.xy;
  push += uSway.z * vec2(
    sin(uSway.w * 1.7 + at.x * 3.1 + at.y * 1.3 + aRandom.z * 1.6),
    0.5 * cos(uSway.w * 1.3 + at.y * 3.7 + aRandom.z * 1.9)
  );

  vec2 ray = at - vec2(0.0, uRipple.w);
  float ring = length(ray);
  float crest = uRipple.x * sin(ring * uRipple.y - uRipple.z) * smoothstep(0.02, 0.3, ring);
  push += ray / max(ring, 0.05) * crest * 0.9;
  fiber *= 1.0 + 0.3 * crest;
  glow += max(crest, 0.0) * 0.8;

  float turn = cos(atan(ray.y, ray.x) - uSwirl.y) - 1.0;
  float gust = uSwirl.x * exp(uSwirl.z * turn) * smoothstep(0.1, 0.55, ring);
  push += vec2(-ray.y, ray.x) * gust * 1.3;
  glow += gust * 0.45;

  float parted = 0.0;

  for (int i = 0; i < ${MAX_STROKES}; i++) {
    vec2 d = at - uStrokes[i].xy;
    float near = exp(-dot(d, d) * 24.0);
    push += uStrokes[i].zw * near;
    parted += length(uStrokes[i].zw) * near;
  }

  vec2 away = at - uPress.xy;
  float dent = uPress.z * exp(-dot(away, away) * uPress.w);
  push += away * 4.0 * dent;
  fiber *= 1.0 - 0.3 * dent;

  push /= 1.0 + 0.55 * length(push);
${path}
  vec2 q = deform(p);
  vec2 tangent = normalize(deform(p + along * 0.01) - q);

  // The floor flattens fibers that would poke through it.
  float below = max(q.y - FLOOR, 0.0);
  q.y -= below * 0.8;

  // Keep subpixel fibers one pixel wide and lower their coverage instead.
${width}
  vEdge = vec3(side * (width + 0.8), width, coverage);
  gl_Position = project(q + vec2(-tangent.y, tangent.x) * vEdge.x / uPx);
${light}
  vColor = toDisplay(color * shade * uExposure);
}
`
}

/** Vertex shader for the skin under one kind of coat. */
function skinVertex({ flow }: Pile) {
  const { shared = '', skin } = WEAVES[flow]

  return `${HEADER}${BODY}${COLOR}
layout(location = 0) in vec4 aRoot;
layout(location = 1) in vec3 aNormal;
uniform vec3 uLight;
uniform vec3 uDeep;
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uRim;
uniform float uExposure;
#ifdef DOODLE
layout(location = 2) in float aDye;
#endif
out vec4 vColor;
${DYES}${shared}
void main() {
  float wrap = dot(aNormal, uLight) * 0.5 + 0.5;
#ifdef DOODLE
  vec2 p = aRoot.xy + uTurn * aRoot.z;
  float open = smoothstep(-0.002, 0.012, aRoot.w);
  wear(int(aDye + 0.5));
#else
  vec2 p = aRoot.xy * 0.99 + uTurn * aRoot.z;
  float open = smoothstep(0.0, 0.07, aNormal.z);
#endif
  vec3 color = ${skin} * uExposure;
  vColor = vec4(toDisplay(color), open);
  gl_Position = project(deform(p));
}
`
}

export { fiberVertex, skinVertex }
