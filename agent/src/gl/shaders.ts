import { GROUND } from '../body.js'
import { MAX_STROKES, WIRE_POINTS } from '../pose.js'

/** Ribbon segments per body fiber. */
const FIBER_SEGMENTS = 5

/** Ribbon segments per wire fiber. */
const WIRE_SEGMENTS = 3

const HEADER = `#version 300 es
precision highp float;
precision highp int;
`

const COLOR = `
vec3 toDisplay(vec3 c) {
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
`

// The CPU applies the same deformation to attach the antenna and flat artwork.
const BODY = `
uniform vec4 uView;
uniform float uPx;
uniform vec4 uBody;
uniform vec4 uSquash;
uniform vec2 uTurn;

vec2 deform(vec2 p) {
  float h = ${GROUND.toFixed(4)} - p.y;
  vec2 q = vec2(
    p.x * uSquash.x + uBody.w * h + uSquash.z * h * h,
    -h * uSquash.y + uSquash.w * h * h
  );
  float c = cos(uBody.z);
  float s = sin(uBody.z);
  q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  return q + vec2(uBody.x, ${GROUND.toFixed(4)} + uBody.y);
}

vec4 project(vec2 p) {
  return vec4(p * uView.xy + uView.zw, 0.0, 1.0);
}
`

const SKIN_VERTEX = `${HEADER}${BODY}${COLOR}
layout(location = 0) in vec3 aRoot;
layout(location = 1) in vec3 aNormal;
uniform vec3 uLight;
uniform vec3 uDeep;
uniform vec3 uBase;
uniform float uExposure;
out vec4 vColor;

void main() {
  vec2 p = aRoot.xy * 0.99 + uTurn * aRoot.z;
  float wrap = dot(aNormal, uLight) * 0.5 + 0.5;
  vec3 color = mix(uDeep * 0.7, uBase * 0.6, wrap * wrap) * uExposure;
  vColor = vec4(toDisplay(color), smoothstep(0.0, 0.07, aNormal.z));
  gl_Position = project(deform(p));
}
`

const SKIN_FRAGMENT = `${HEADER}
in vec4 vColor;
out vec4 color;

void main() {
  color = vec4(vColor.rgb * vColor.a, vColor.a);
}
`

const FIBER_VERTEX = `${HEADER}${BODY}${COLOR}
const float FLOOR = ${(GROUND + 0.01).toFixed(4)};
layout(location = 0) in vec4 aRoot;
layout(location = 1) in vec4 aNormal;
layout(location = 2) in vec4 aComb;
layout(location = 3) in vec4 aRandom;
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

void main() {
  float s = float(gl_VertexID >> 1) / ${FIBER_SEGMENTS.toFixed(1)};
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

  float ring = length(at);
  float crest = uRipple.x * sin(ring * uRipple.y - uRipple.z) * smoothstep(0.02, 0.3, ring);
  push += at / max(ring, 0.05) * crest * 0.9;
  fiber *= 1.0 + 0.3 * crest;
  glow += max(crest, 0.0) * 0.8;

  float gust = uSwirl.x * exp(uSwirl.z * (cos(atan(at.y, at.x) - uSwirl.y) - 1.0)) * smoothstep(0.1, 0.55, ring);
  push += vec2(-at.y, at.x) * gust * 1.3;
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

  vec2 origin = at + uTurn * max(aRoot.z, 0.0);
  vec2 a = fiber * mix(normal.xy, comb, lay * 0.8);
  vec2 b = fiber * (comb * lay * 0.3 - normal.xy * 0.12 + push * 0.85) + aComb.zw * uFur.z;
  float curl = fiber * 0.07 * sin(s * 5.2 + aRandom.z * 6.283) * s;
  vec2 across = normalize(vec2(-a.y, a.x) + 1e-5);
  vec2 p = origin + a * s + b * s * s + across * curl;
  vec2 along = normalize(a + 2.0 * b * s + 1e-5);
  vec2 q = deform(p);
  vec2 tangent = normalize(deform(p + along * 0.01) - q);

  // The floor flattens fibers that would poke through it.
  float below = max(q.y - FLOOR, 0.0);
  q.y -= below * 0.8;

  // Keep subpixel fibers one pixel wide and lower their coverage instead.
  float wanted = 0.5 * uFur.w * aNormal.w * uPx * mix(1.0, 0.24, s * s);
  float width = max(wanted, 0.55);
  float coverage = min(1.0, wanted / width) * (1.0 - smoothstep(0.82, 1.0, s) * 0.75);
  vEdge = vec3(side * (width + 0.8), width, coverage);
  gl_Position = project(q + vec2(-tangent.y, tangent.x) * vEdge.x / uPx);

  vec3 strand = normalize(vec3(a + 2.0 * b * s, fiber * normal.z * (1.0 - 0.85 * lay * s) + 1e-4));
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
  shade *= mix(0.72, 1.06, smoothstep(0.8, -0.6, normal.y));
  shade *= 1.0 - 0.5 * dent;
  shade *= 1.0 + 0.1 * parted;
  vColor = toDisplay(color * shade * uExposure);
}
`

const RIBBON_FRAGMENT = `${HEADER}
in vec3 vColor;
in vec3 vEdge;
out vec4 color;

void main() {
  float alpha = clamp(vEdge.y + 0.5 - abs(vEdge.x), 0.0, 1.0) * vEdge.z;
  color = vec4(vColor * alpha, alpha);
}
`

const EYE_VERTEX = `${HEADER}${BODY}
uniform vec4 uAxes[2];
uniform vec4 uPlace[2];
uniform vec4 uShape[2];
uniform vec3 uLight;
uniform float uMargin;
out vec2 vLocal;
out vec2 vLight;
flat out vec4 vShape;
flat out vec3 vLid;

void main() {
  int id = gl_InstanceID;
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vec4 axes = uAxes[id];
  vec4 place = uPlace[id];
  vec4 shape = uShape[id];
  vec2 reach = place.zw * 0.5 + uMargin * (1.0 + abs(shape.x) * 5.0) + vec2(0.0, abs(shape.x));
  vLocal = corner * reach;
  vShape = vec4(place.zw * 0.5, shape.xy);
  vLid = vec3(shape.zw, float(id) * 17.0);
  vLight = vec2(dot(axes.xy, uLight.xy), dot(axes.zw, uLight.xy));
  vec2 p = place.xy + axes.xy * vLocal.x + axes.zw * vLocal.y;
  gl_Position = project(deform(p));
}
`

// Bend a rounded box along a shallow arc so one shape covers open, smiling and closed eyes.
// The upper lid then cuts it along a slanted line with a soft corner.
const EYE_DISTANCE = `
float eyeDistance(vec2 q, vec2 extent, float bend, vec2 lid) {
  float edge = extent.y * (lid.x * 2.0 - 1.0) + lid.y * q.x - q.y;
  float cut = lid.x > 0.001 ? edge / sqrt(1.0 + lid.y * lid.y) : -1.0;
  float u = clamp(q.x / max(extent.x, 0.001), -1.25, 1.25);
  q.y += bend * (0.55 - u * u);
  float slope = 2.0 * bend * u / max(extent.x, 0.001);
  float r = min(extent.x, extent.y);
  vec2 d = abs(q) - (extent - r);
  float distance = (length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r) / sqrt(1.0 + slope * slope);
  float corner = max(0.03 - abs(distance - cut), 0.0) / 0.03;
  return max(distance, cut) + corner * corner * 0.0075;
}
`

const EYE_SHADOW_FRAGMENT = `${HEADER}${COLOR}${EYE_DISTANCE}
uniform vec3 uDeep;
in vec2 vLocal;
in vec2 vLight;
flat in vec4 vShape;
flat in vec3 vLid;
out vec4 color;

void main() {
  float d = eyeDistance(vLocal + vLight * 0.035, vShape.xy, vShape.z, vLid.xy);
  float alpha = (1.0 - smoothstep(-0.03, 0.13, d)) * 0.78 * vShape.w;
  color = vec4(toDisplay(uDeep * 0.32) * alpha, alpha);
}
`

const EYE_FRAGMENT = `${HEADER}${COLOR}${EYE_DISTANCE}
uniform float uPx;
uniform vec3 uFelt;
uniform vec3 uFeltShade;
in vec2 vLocal;
in vec2 vLight;
flat in vec4 vShape;
flat in vec3 vLid;
out vec4 color;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float grain(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  float d = eyeDistance(vLocal, vShape.xy, vShape.z, vLid.xy);
  float detail = clamp((uPx - 24.0) / 90.0, 0.0, 1.0);
  vec2 cell = (vLocal + vLid.z) * 120.0;
  float coarse = grain(cell * 0.36);
  float fine = grain(cell);
  float fuzz = ((coarse - 0.5) * 0.007 + (fine - 0.5) * 0.02) * detail;
  float aa = 0.7 / uPx;
  float alpha = (1.0 - smoothstep(-aa, aa + 0.008 * detail, d + fuzz)) * vShape.w;

  if (alpha <= 0.0) {
    discard;
  }

  float e = 0.012;
  vec2 slope = vec2(
    eyeDistance(vLocal + vec2(e, 0.0), vShape.xy, vShape.z, vLid.xy) - d,
    eyeDistance(vLocal + vec2(0.0, e), vShape.xy, vShape.z, vLid.xy) - d
  ) / e;
  float r = min(vShape.x, vShape.y);
  float rise = clamp(-d / max(r, 0.001), 0.0, 1.0);
  float flank = 1.0 - rise;
  vec3 normal = normalize(vec3(slope * flank * flank, 0.55 + 0.45 * rise));
  float wrap = clamp(dot(normal, normalize(vec3(vLight, 0.85))) * 0.62 + 0.4, 0.0, 1.0);
  vec3 felt = mix(uFeltShade, uFelt, wrap);
  felt *= 1.0 + ((fine - 0.5) * 0.16 + (coarse - 0.5) * 0.12) * detail;
  color = vec4(toDisplay(felt) * alpha, alpha);
}
`

const WIRE_VERTEX = `${HEADER}${COLOR}
uniform vec4 uView;
uniform float uPx;
layout(location = 0) in vec4 aFiber;
layout(location = 1) in vec4 aRandom;
uniform vec4 uPoints[${WIRE_POINTS}];
uniform vec4 uWire;
uniform vec4 uTuft;
uniform vec3 uLight;
uniform vec3 uDeep;
uniform vec3 uBase;
uniform vec3 uTip;
out vec3 vColor;
out vec3 vEdge;

const float SPAN = ${(WIRE_POINTS - 1).toFixed(1)};

void main() {
  float s = float(gl_VertexID >> 1) / ${WIRE_SEGMENTS.toFixed(1)};
  float side = float(gl_VertexID & 1) * 2.0 - 1.0;
  float length_ = uWire.x;
  float radius = uWire.y;
  float cap = radius * 1.45;

  // Walk the surface of a capsule. With no length it closes into a ball.
  float t = aFiber.x * (length_ + 2.0 * cap) - cap;
  float polar = t < 0.0 ? t / cap : t > length_ ? (t - length_) / cap : 0.0;
  float u = clamp(t / max(length_, 1e-4), 0.0, 1.0) * SPAN;
  int i = int(min(floor(u), SPAN - 1.0));
  float f = u - float(i);
  vec4 from = uPoints[i];
  vec4 to = uPoints[i + 1];
  vec2 center = mix(from.xy, to.xy, f);
  vec2 forward = normalize(mix(from.zw, to.zw, f) + 1e-5);
  vec2 across = vec2(-forward.y, forward.x);

  float waist = sqrt(max(0.0, 1.0 - polar * polar));
  vec3 normal = vec3(across * aFiber.y * waist + forward * polar, aFiber.z * waist);

  // Twisted wire leaves a spiral of longer fibers, like a pipe cleaner.
  float twist = 0.5 + 0.5 * sin(t / radius * 2.6 + atan(aFiber.z, aFiber.y) + aFiber.w);
  float fiber = radius * (0.66 + 0.26 * twist * uWire.w) * aRandom.w;
  vec2 lean = forward * 0.32 * uWire.w + aRandom.xy * mix(0.4, 0.9, max(normal.z, 0.0));
  vec2 a = (normal.xy + lean * mix(0.35, 0.85, max(normal.z, 0.0))) * fiber;
  vec2 b = (lean * 0.4 + uTuft.xy) * fiber;
  vec2 p = center + normal.xy * radius * 0.46 + a * s + b * s * s;
  vec2 along = normalize(a + 2.0 * b * s + 1e-5);

  float wanted = 0.5 * radius * uTuft.z * uPx * mix(1.0, 0.3, s);
  float width = max(wanted, 0.55);
  float coverage = min(1.0, wanted / width) * uWire.z * (1.0 - smoothstep(0.7, 1.0, s) * 0.7);
  vEdge = vec3(side * (width + 0.8), width, coverage);
  vec2 q = p + vec2(-along.y, along.x) * vEdge.x / uPx;
  gl_Position = vec4(q * uView.xy + uView.zw, 0.0, 1.0);

  float wrap = dot(normalize(vec3(normal.xy, normal.z + 0.15)), uLight) * 0.5 + 0.5;
  float lit = wrap * wrap;
  float open = mix(smoothstep(-0.2, 0.6, s), 1.0, max(normal.z, 0.0) * 0.7);
  vec3 color = mix(uDeep, uBase, open * (0.62 + 0.38 * wrap));
  color = mix(color, uTip, smoothstep(0.2, 1.0, s) * lit * 0.9);
  vColor = toDisplay(color * (0.96 + 0.22 * aRandom.z) * mix(1.0 - 0.16 * uWire.w, 1.08, twist));
}
`

const WIRE_CORE_VERTEX = `${HEADER}${COLOR}
uniform vec4 uView;
uniform float uPx;
uniform vec4 uPoints[${WIRE_POINTS}];
uniform vec4 uWire;
uniform vec3 uDeep;
uniform vec3 uBase;
out vec2 vLocal;
flat out float vLength;
flat out vec4 vColor;

// A quad per segment, wide enough for the round joins drawn by the fragment shader.
void main() {
  vec4 from = uPoints[gl_InstanceID];
  vec4 to = uPoints[gl_InstanceID + 1];
  vec2 delta = to.xy - from.xy;
  float size = length(delta);
  vec2 forward = size > 1e-5 ? delta / size : vec2(1.0, 0.0);
  float r = uWire.y * 0.8 + 1.5 / uPx;
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vLocal = vec2(mix(-r, size + r, corner.x), mix(-r, r, corner.y));
  vLength = size;
  vColor = vec4(toDisplay(mix(uDeep, uBase, 0.6)), uWire.z);
  vec2 p = from.xy + forward * vLocal.x + vec2(-forward.y, forward.x) * vLocal.y;
  gl_Position = vec4(p * uView.xy + uView.zw, 0.0, 1.0);
}
`

const WIRE_CORE_FRAGMENT = `${HEADER}
uniform vec4 uWire;
uniform float uPx;
in vec2 vLocal;
flat in float vLength;
flat in vec4 vColor;
out vec4 color;

void main() {
  vec2 d = vec2(vLocal.x - clamp(vLocal.x, 0.0, vLength), vLocal.y);
  float alpha = clamp((uWire.y * 0.8 - length(d)) * uPx + 0.5, 0.0, 1.0) * vColor.a;
  color = vec4(vColor.rgb * alpha, alpha);
}
`

const SHADOW_VERTEX = `${HEADER}
uniform vec4 uView;
uniform vec4 uShadow;
out vec2 vLocal;

void main() {
  vLocal = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vec2 p = vec2(uShadow.x, ${(GROUND + 0.015).toFixed(4)}) + vLocal * vec2(uShadow.y, uShadow.y * 0.112);
  gl_Position = vec4(p * uView.xy + uView.zw, 0.0, 1.0);
}
`

const SHADOW_FRAGMENT = `${HEADER}
uniform vec4 uShadow;
in vec2 vLocal;
out vec4 color;

void main() {
  float d = clamp(1.0 - length(vLocal), 0.0, 1.0);
  color = vec4(0.0, 0.0, 0.0, d * d * (3.0 - 2.0 * d) * uShadow.z);
}
`

export {
  EYE_FRAGMENT,
  EYE_SHADOW_FRAGMENT,
  EYE_VERTEX,
  FIBER_SEGMENTS,
  FIBER_VERTEX,
  RIBBON_FRAGMENT,
  SHADOW_FRAGMENT,
  SHADOW_VERTEX,
  SKIN_FRAGMENT,
  SKIN_VERTEX,
  WIRE_CORE_FRAGMENT,
  WIRE_CORE_VERTEX,
  WIRE_SEGMENTS,
  WIRE_VERTEX,
}
