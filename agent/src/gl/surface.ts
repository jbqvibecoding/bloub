import { DEPTH, GROUND } from '../body.js'
import { MAX_STROKES, WIRE_POINTS } from '../pose.js'
import { DRESS, DYES } from './clay.js'
import { BODY, COLOR, EYE_DISTANCE, HEADER, NOISE } from './shaders.js'
import type { Surface } from '../materials.js'

/** Fragment shaders for the body, the antenna and the eyes of a smooth material. */
interface SurfaceShaders {
  body: string
  rod: string
  eye: string
}

/** Turns a height on the body into the height on a ball with a radius of 1. */
const RISE = (1 / DEPTH).toFixed(4)

/** What a drawing needs to find the colors of a place. */
const WARDROBE = `
#ifdef DOODLE
uniform highp sampler2D uLap;
#endif
${DYES}${DRESS}`

/** Fingerprints in clay and bubbles in jelly. */
const SPOTS: Readonly<Record<Surface, number>> = {
  clay: 3,
  jelly: 9,
}

// Everything that parts the fur of the other materials shapes a smooth body instead. `relief`
// returns the slope of the surface in xy and its height in z, in body units.
const RELIEF = `
uniform vec4 uRipple;
uniform vec4 uSwirl;
uniform vec4 uPress;
uniform vec4 uStrokes[${MAX_STROKES}];

vec3 relief(vec2 at) {
  vec2 d = at - vec2(0.0, uRipple.w);
  float ring = max(length(d), 0.05);
  vec2 ahead = d / ring;
  float phase = ring * uRipple.y - uRipple.z;
  float wave = 0.03 * uRipple.x * smoothstep(0.02, 0.3, ring);
  vec3 r = wave * vec3(ahead * uRipple.y * cos(phase), sin(phase));

  // The angle of the very center is undefined, so look beside it.
  float turn = atan(d.y, d.x + 1e-5) - uSwirl.y;
  float gust = uSwirl.x * exp(uSwirl.z * 2.0 * (cos(turn) - 1.0)) * smoothstep(0.1, 0.7, ring);
  r += 0.055 * gust * vec3(vec2(ahead.y, -ahead.x) * uSwirl.z * 2.0 * sin(turn) / ring, 1.0);

  for (int i = 0; i < ${MAX_STROKES}; i++) {
    vec2 e = at - uStrokes[i].xy;
    float near = length(uStrokes[i].zw) * exp(-dot(e, e) * 26.0);
    r -= 0.05 * near * vec3(-52.0 * e, 1.0);
  }

  vec2 away = at - uPress.xy;
  float dent = uPress.z * exp(-dot(away, away) * uPress.w);
  r -= 0.075 * dent * vec3(-2.0 * uPress.w * away, 1.0);
  return r;
}
`

const SURFACE_VERTEX = `${HEADER}${BODY}${RELIEF}
layout(location = 0) in vec4 aRoot;
layout(location = 1) in vec3 aNormal;
out vec3 vAt;
out vec3 vNormal;
out float vInset;
out float vHeight;

void main() {
  // The last ring lies just outside the outline, where the edge fades out.
  float outside = step(aRoot.w, -0.5);
  float height = relief(aRoot.xy).z;
  vec2 p = aRoot.xy + uTurn * aRoot.z * aRoot.z * ${RISE} + aNormal.xy * height;
  p += normalize(aNormal.xy + 1e-5) * outside * 1.5 / uPx;
  vAt = aRoot.xyz;
  vNormal = aNormal;
  vInset = mix(aRoot.w * uPx, -1.5, outside);
  vec2 q = deform(p);
  vHeight = ${GROUND.toFixed(4)} - q.y;
  gl_Position = project(q);
}
`

// Matte clay with a soft shadow line, thumb dents, fine pores and fingerprints.
const CLAY = `
uniform vec3 uLight;
uniform vec3 uDeep;
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uRim;
${WARDROBE}
vec3 shadeClay(vec3 n, float ambient) {
  float wrap = clamp(dot(n, uLight) * 0.5 + 0.5, 0.0, 1.0);
  float lit = smoothstep(0.12, 0.98, wrap);
  vec3 color = mix(mix(uDeep, uBase, 0.32), uBase, smoothstep(0.0, 0.62, lit));
  color = mix(color, uTip, lit * lit * 0.3);
  vec3 halfway = normalize(uLight + vec3(0.0, 0.0, 1.0));
  float gloss = pow(max(dot(n, halfway), 0.0), 16.0);
  color += mix(uTip, vec3(1.0), 0.45) * gloss * 0.09;
  float edge = 1.0 - clamp(n.z, 0.0, 1.0);
  color = mix(color, uRim, edge * edge * edge * clamp(dot(n.xy, normalize(uLight.xy)), 0.0, 1.0) * 0.4);
  float pale = paleness(uBase);
  color = mix(color, mix(uBase, uDeep, 0.35), edge * edge * pale * 0.8);
  return color * ambient * (1.0 - 0.1 * pale);
}
`

const CLAY_FRAGMENT = `${HEADER}${COLOR}${NOISE}${RELIEF}${CLAY}
uniform float uPx;
uniform float uExposure;
uniform vec4 uSpots[${SPOTS.clay}];
in vec3 vAt;
in vec3 vNormal;
in float vInset;
in float vHeight;
out vec4 color;

// Slope of soft lumps left by the hands.
vec2 lumps(vec2 p) {
  return 0.075 * vec2(
    cos(p.x * 5.1 + 1.3 * sin(p.y * 3.7)) + 0.7 * cos(p.x * 9.7 - p.y * 4.1 + 2.0),
    cos(p.y * 4.6 - 1.7 * sin(p.x * 3.1) + 1.1) + 0.7 * cos(p.y * 8.9 + p.x * 5.3 + 0.4)
  );
}

void main() {
  float alpha = clamp(vInset + 0.5, 0.0, 1.0);

  if (alpha <= 0.0) {
    discard;
  }

#ifdef DOODLE
  dress(meet(vAt.xy - vec2(0.0, uRipple.w), uPx));
#endif
  vec3 bump = relief(vAt.xy);
  vec2 slope = bump.xy + lumps(vAt.xy);
  float fine = clamp((uPx - 90.0) / 130.0, 0.0, 1.0);
  float groove = 0.0;

  // Each spot holds a place, a size and an angle.
  for (int i = 0; i < ${SPOTS.clay}; i++) {
    vec4 mark = uSpots[i];
    vec2 d = vAt.xy - mark.xy;
    float c = cos(mark.w);
    float s = sin(mark.w);
    d = vec2(d.x * c + d.y * s, d.y * c - d.x * s);
    vec2 e = d / vec2(mark.z, mark.z * 1.35);
    float inside = 1.0 - smoothstep(0.35, 1.0, length(e));

    // A shallow thumb dent with the arches of a fingerprint in it.
    vec2 pull = e * inside * 0.5;
    vec2 core = vec2(d.x * 1.1, d.y * 0.62 + mark.z * 0.85 + 0.9 * d.x * d.x / mark.z);
    float reach = length(core);
    float ridge = sin(reach * 300.0 + 2.2 * grain(d * 17.0) + 1.4 * sin(d.x * 23.0));
    float worn = 0.45 + 0.55 * grain(d * 29.0 + 3.0);
    pull += core / max(reach, 0.001) * ridge * 0.15 * worn * inside * fine;
    groove += (ridge * 0.5 + 0.5) * worn * inside * fine;
    slope += vec2(pull.x * c - pull.y * s, pull.x * s + pull.y * c);
  }

  float pores = grain(vAt.xy * 95.0) - 0.5;
  float specks = grain(vAt.xy * 210.0 + 7.0) - 0.5;
  slope += vec2(pores, grain(vAt.xy * 95.0 + 31.0) - 0.5) * 0.12 * fine;
  vec3 n = normalize(vNormal - vec3(slope, 0.0));

  // The floor takes light away from the lowest part, and dents hold a little shadow.
  float ambient = mix(0.62, 1.0, smoothstep(-0.05, 0.75, vHeight));
  ambient *= 1.0 + clamp(bump.z * 4.0, -0.3, 0.12) - groove * 0.05;
  vec3 paint = shadeClay(n, ambient) * (1.0 + (pores * 0.06 + specks * 0.05) * fine);
  color = vec4(toDisplay(paint * uExposure) * alpha, alpha);
}
`

// Clear jelly: light enters at the top left, gathers inside and leaves at the bottom right.
const JELLY = `
uniform vec3 uLight;
uniform vec3 uDeep;
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uRim;
${WARDROBE}
vec4 shadeJelly(vec3 n, float depth) {
  float edge = 1.0 - clamp(n.z, 0.0, 1.0);
  vec2 sun = normalize(uLight.xy);
  float toward = dot(n.xy, sun);
  float body = 1.0 - exp(-2.4 * depth);
  float pale = paleness(uBase);
  vec3 color = mix(uTip, uBase, clamp(body * 1.15, 0.0, 1.0));
  color = mix(color, mix(uDeep, uBase, 0.35), smoothstep(-0.3, 0.75, toward) * 0.5 * body);

  // The far side glows with the light that passed through.
  float glow = smoothstep(0.05, 0.95, -toward) * smoothstep(0.05, 0.75, edge);
  color = mix(color, mix(uTip, uRim, 0.55), glow * (0.8 - 0.5 * pale));
  color += uTip * exp(-7.0 * dot(n.xy + sun * 0.42, n.xy + sun * 0.42)) * 0.2;

  // A thin bright skin along the outline.
  float skin = smoothstep(0.72 - 0.3 * pale, 0.98, edge);
  color = mix(color, mix(uRim, uDeep, pale * 0.7), skin * 0.55);
  return vec4(color, mix(0.8, 0.94, max(body * 0.6, edge)));
}

// Reflection of a window with soft edges.
float window(vec3 n, vec3 toward, vec2 size) {
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toward));
  vec3 up = cross(toward, side);
  vec2 q = abs(vec2(dot(n, side), dot(n, up))) - size * 0.55;
  float d = length(max(q, 0.0)) - min(size.x, size.y) * 0.45;
  return (1.0 - smoothstep(-0.012, 0.014, d)) * step(0.0, dot(n, toward));
}
`

const JELLY_FRAGMENT = `${HEADER}${COLOR}${RELIEF}${JELLY}
uniform vec2 uTurn;
uniform float uPx;
uniform float uExposure;
uniform vec4 uSpots[${SPOTS.jelly}];
in vec3 vAt;
in vec3 vNormal;
in float vInset;
out vec4 color;

void main() {
  float alpha = clamp(vInset + 0.5, 0.0, 1.0);

  if (alpha <= 0.0) {
    discard;
  }

#ifdef DOODLE
  dress(meet(vAt.xy - vec2(0.0, uRipple.w), uPx));
#endif
  vec3 bump = relief(vAt.xy);
  vec3 n = normalize(vNormal - vec3(bump.xy * 1.15, 0.0));
  vec4 jelly = shadeJelly(n, max(vAt.z * 1.5 + bump.z * 3.0, 0.0));
  vec3 paint = jelly.rgb;
  vec2 sun = normalize(uLight.xy);

  // Air bubbles sit at different depths, so they slide against the skin as the body turns.
  for (int i = 0; i < ${SPOTS.jelly}; i++) {
    vec4 bubble = uSpots[i];
    vec2 d = (vAt.xy + n.xy * 0.05 - bubble.xy - uTurn * (bubble.z - vAt.z)) / bubble.w;
    float r = length(d);

    if (r < 1.25) {
      float shell = smoothstep(0.5, 0.92, r) * (1.0 - smoothstep(0.92, 1.0 + 1.5 / (bubble.w * uPx), r));
      float side = dot(d, sun);
      paint = mix(paint, uRim, shell * ease(0.35, -0.8, side) * 0.8);
      paint = mix(paint, uDeep, shell * smoothstep(-0.2, 0.9, side) * 0.28);
      paint += vec3(1.0) * (1.0 - smoothstep(0.1, 0.26, length(d - sun * 0.5))) * 0.5;
    }
  }

  // Reflections follow a rounder body, or the corners of the outline would tear them apart.
#ifdef DOODLE
  vec3 ball = normalize(vNormal - vec3(bump.xy * 0.8, 0.0));
#else
  float rise = max(vAt.z * ${RISE}, 0.0);
  vec2 ahead = vAt.xy - vec2(0.0, uRipple.w);
  vec2 lean = ahead / max(length(ahead), 1e-4) * sqrt(max(0.0, 1.0 - rise * rise));
  vec3 ball = normalize(vec3(lean - bump.xy * 0.8, rise + 1e-3));
#endif
  vec3 halfway = normalize(uLight + vec3(0.0, 0.0, 1.0));
  float gloss = window(ball, normalize(halfway + vec3(sun * 0.22, 0.0)), vec2(0.2, 0.13)) * 0.8;
  gloss += pow(max(dot(ball, halfway), 0.0), 60.0) * 0.2;
  gloss += window(ball, normalize(vec3(-sun * 0.92, 0.42)), vec2(0.34, 0.07)) * 0.25;
  float cover = clamp(jelly.a + gloss, 0.0, 1.0) * alpha;
  paint = mix(paint * uExposure, vec3(1.0), clamp(gloss, 0.0, 0.95));
  color = vec4(toDisplay(paint) * cover, cover);
}
`

const ROD_VERTEX = `${HEADER}
uniform vec4 uView;
uniform vec4 uBox;
out vec2 vAt;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vAt = mix(uBox.xy, uBox.zw, corner);
  gl_Position = vec4(vAt * uView.xy + uView.zw, 0.0, 1.0);
}
`

// A bent rod with round ends. With no length it is a ball.
const ROD = `
uniform float uPx;
uniform vec4 uPoints[${WIRE_POINTS}];
uniform vec4 uWire;
uniform float uExposure;
in vec2 vAt;
out vec4 color;

// Offset from the middle of the rod in xy and its length in z.
vec3 rod() {
  vec3 best = vec3(0.0, 0.0, 1e6);

  for (int i = 0; i < ${WIRE_POINTS - 1}; i++) {
    vec2 a = uPoints[i].xy;
    vec2 b = uPoints[i + 1].xy - a;
    vec2 d = vAt - a;
    d -= b * clamp(dot(d, b) / max(dot(b, b), 1e-8), 0.0, 1.0);
    float size = dot(d, d);

    if (size < best.z) {
      best = vec3(d, size);
    }
  }

  return vec3(best.xy, sqrt(best.z));
}

// The start of a rooted rod shows through a clear body, so it melts into it.
float root() {
  vec2 from = vAt - uPoints[0].xy;
  float ahead = dot(from, uPoints[0].zw);
  float near = 1.0 - smoothstep(0.12, 0.16, length(from));
  return 1.0 - (1.0 - smoothstep(0.0, 0.11, ahead)) * near * uWire.w;
}
`

const CLAY_ROD_FRAGMENT = `${HEADER}${COLOR}${NOISE}${CLAY}${ROD}
void main() {
  vec3 at = rod();
  float radius = uWire.y * 0.98 * (1.0 + 0.05 * (grain(vAt * 14.0) - 0.5));
  float alpha = clamp((radius - at.z) * uPx + 0.5, 0.0, 1.0) * uWire.z;

  if (alpha <= 0.0) {
    discard;
  }

  vec2 side = at.xy / radius;
  float fine = clamp((uPx - 90.0) / 130.0, 0.0, 1.0);
  vec2 pores = vec2(grain(vAt * 95.0), grain(vAt * 95.0 + 31.0)) - 0.5;
  vec3 n = normalize(vec3(side + pores * 0.12 * fine, sqrt(max(0.0, 1.0 - dot(side, side)))));
  color = vec4(toDisplay(shadeClay(n, 1.0) * uExposure) * alpha, alpha);
}
`

const JELLY_ROD_FRAGMENT = `${HEADER}${COLOR}${JELLY}${ROD}
void main() {
  vec3 at = rod();
  float radius = uWire.y * 0.98;
  float alpha = clamp((radius - at.z) * uPx + 0.5, 0.0, 1.0) * uWire.z;

  if (alpha <= 0.0) {
    discard;
  }

  vec2 side = at.xy / radius;
  float front = sqrt(max(0.0, 1.0 - dot(side, side)));
  vec3 n = normalize(vec3(side, front + 1e-3));
  vec4 jelly = shadeJelly(n, front * 0.55);
  alpha *= root();
  vec3 halfway = normalize(uLight + vec3(0.0, 0.0, 1.0));
  float gloss = smoothstep(0.93, 0.985, dot(n, halfway)) * 0.75;
  float cover = clamp(jelly.a + gloss, 0.0, 1.0) * alpha;
  color = vec4(toDisplay(mix(jelly.rgb * uExposure, vec3(1.0), gloss)) * cover, cover);
}
`

// Eyes made of pressed clay or glossy candy.
const BEAD = `
uniform float uPx;
uniform vec3 uFelt;
uniform vec3 uFeltShade;
in vec2 vLocal;
in vec2 vLight;
flat in vec4 vShape;
flat in vec3 vLid;
out vec4 color;

vec4 bead(float swell) {
  float d = eyeDistance(vLocal, vShape.xy, vShape.z, vLid.xy);
  float aa = 0.7 / uPx;
  float alpha = (1.0 - smoothstep(-aa, aa, d)) * vShape.w;
  float e = 0.008;
  vec2 slope = vec2(
    eyeDistance(vLocal + vec2(e, 0.0), vShape.xy, vShape.z, vLid.xy) - d,
    eyeDistance(vLocal + vec2(0.0, e), vShape.xy, vShape.z, vLid.xy) - d
  ) / e;
  float r = min(vShape.x, vShape.y);
  float flank = clamp(1.0 + d / max(r * swell, 0.001), 0.0, 1.0);
  return vec4(slope * flank, sqrt(max(0.0, 1.0 - 0.92 * flank * flank)), alpha);
}
`

const CLAY_EYE_FRAGMENT = `${HEADER}${COLOR}${NOISE}${EYE_DISTANCE}${BEAD}
void main() {
  vec4 at = bead(0.95);

  if (at.a <= 0.0) {
    discard;
  }

  float fine = clamp((uPx - 90.0) / 130.0, 0.0, 1.0);
  vec2 cell = (vLocal + vLid.z) * 95.0;
  vec2 pores = vec2(grain(cell), grain(cell + 31.0)) - 0.5;
  vec3 n = normalize(at.xyz + vec3(pores * 0.13 * fine, 0.0));
  float wrap = clamp(dot(n, normalize(vec3(vLight, 0.8))) * 0.6 + 0.42, 0.0, 1.0);
  color = vec4(toDisplay(mix(uFeltShade, uFelt, smoothstep(0.1, 0.92, wrap))) * at.a, at.a);
}
`

const JELLY_EYE_FRAGMENT = `${HEADER}${COLOR}${EYE_DISTANCE}${BEAD}
void main() {
  vec4 at = bead(0.8);

  if (at.a <= 0.0) {
    discard;
  }

  vec3 n = normalize(at.xyz);
  vec3 sun = normalize(vec3(vLight, 0.8));
  float wrap = clamp(dot(n, sun) * 0.55 + 0.47, 0.0, 1.0);
  vec3 candy = mix(uFeltShade, uFelt, smoothstep(0.05, 0.8, wrap));
  float gloss = smoothstep(0.955, 0.985, dot(n, normalize(sun + vec3(0.0, 0.0, 0.55))));
  float bounce = smoothstep(0.5, 1.0, dot(n.xy, -normalize(vLight))) * 0.3;
  candy = mix(candy + uFelt * bounce, vec3(1.0), gloss * 0.9);
  color = vec4(toDisplay(candy) * at.a, at.a);
}
`

const SURFACES: Readonly<Record<Surface, SurfaceShaders>> = {
  clay: {
    body: CLAY_FRAGMENT,
    rod: CLAY_ROD_FRAGMENT,
    eye: CLAY_EYE_FRAGMENT,
  },
  jelly: {
    body: JELLY_FRAGMENT,
    rod: JELLY_ROD_FRAGMENT,
    eye: JELLY_EYE_FRAGMENT,
  },
}

export { RELIEF, ROD_VERTEX, SPOTS, SURFACES, SURFACE_VERTEX }
