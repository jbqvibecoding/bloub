import { DEPTH } from '../../body.js'
import { WIRE_POINTS } from '../../pose.js'
import { DRESS, DYES_AND_COAT, FEEL } from '../clay.js'
import { MAP_REACH } from '../map.js'
import { BODY, EYE_DISTANCE, HEADER, NOISE } from '../shaders.js'
import { RELIEF } from '../surface.js'

/** Covers a rectangle in view space. */
const SCENE_VERTEX = `${HEADER}
uniform vec4 uView;
uniform vec4 uBox;
out vec2 vAt;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vAt = mix(uBox.xy, uBox.zw, corner);
  gl_Position = vec4(vAt * uView.xy + uView.zw, 0.0, 1.0);
}
`

/** Leads from a place in the picture to one on the body at rest. */
const UNDEFORM = `
// Undo the squash, the lean and the bend of the body.
vec2 undeform(vec2 v) {
  vec2 q = v - vec2(uBody.x, 0.96 + uBody.y);
  float c = cos(uBody.z);
  float s = sin(uBody.z);
  q = vec2(q.x * c + q.y * s, q.y * c - q.x * s);
  float root = sqrt(max(uSquash.y * uSquash.y + 4.0 * uSquash.w * q.y, 0.04));
  float h = -2.0 * q.y / (uSquash.y + root);
  return vec2((q.x - uBody.w * h - uSquash.z * h * h) / uSquash.x, 0.96 - h);
}
`

/** Finds the place on the body that shows at a point. */
const PLACE = `
uniform highp sampler2D uMap;
uniform float uCenter;

${UNDEFORM}
vec4 lookUp(vec2 p) {
  return textureLod(uMap, (p - vec2(0.0, uCenter)) / ${(MAP_REACH * 2).toFixed(2)} + 0.5, 0.0);
}
`

/** Finds the eyes from a place in body space. */
const EYES = `${EYE_DISTANCE}
uniform vec4 uAxes[2];
uniform vec4 uPlace[2];
uniform vec4 uShape[2];

struct Eye {
  float d;
  float far;    // a rounder distance, for the light around an eye
  vec2 q;       // place inside the eye
  vec2 extent;  // half of the width and the height
  float alpha;
  float side;   // -1 for the left one and 1 for the right one
};

Eye eye(vec2 p, int i) {
  vec4 axes = uAxes[i];
  vec2 d = p - uPlace[i].xy;
  float area = axes.x * axes.w - axes.y * axes.z;
  Eye e;
  e.q = vec2(d.x * axes.w - d.y * axes.z, d.y * axes.x - d.x * axes.y) / max(area, 0.05);
  e.extent = uPlace[i].zw * 0.5;
  e.d = eyeDistance(e.q, e.extent, uShape[i].x, uShape[i].zw);
  e.far = max(e.d, length(e.q) - length(e.extent));
  e.alpha = uShape[i].y;
  e.side = float(i) * 2.0 - 1.0;
  return e;
}

// The closer eye.
Eye eyes(vec2 p) {
  Eye a = eye(p, 0);
  Eye b = eye(p, 1);

  if (b.d < a.d) {
    return b;
  }

  return a;
}
`

/** Finds the eyes on a grid of cells. */
const CELL_EYES = `${EYES}
// How far a cell may stick out of an eye. Coarse eyes get square corners.
#ifndef FULL
#define FULL 0.1
#endif

uniform vec2 uEyeCells[2];  // width and height

struct CellEye {
  vec2 middle;
  vec2 lean;    // how far the next row moves to the side, and the next column down
  vec2 across;  // cells per unit
};

// Eyes cover whole cells, so both look alike wherever they are. The middle of an eye lies
// in the middle of a cell when it is an odd number of cells wide, and between two otherwise.
CellEye findCellEye(int i, vec2 middle, vec2 right, vec2 down) {
  CellEye e;
  e.lean = clamp(vec2(down.x / max(down.y, 0.01), right.y / max(right.x, 0.01)), -0.6, 0.6);
  e.across = vec2(length(right), length(down));
  vec2 odd = mod(uEyeCells[i], 2.0) * 0.5;
  e.middle = floor(middle - odd + 0.5) + odd;
  return e;
}

// Distance to an eye in cells. The offset from its middle is in cells as well.
float cellEye(CellEye e, int i, vec2 o) {
  // A tilt moves whole rows and columns, so the edges stay clean.
  o.x -= floor(e.lean.x * o.y + 0.5);
  o.y -= floor(e.lean.y * o.x + 0.5);

  // So does a curve. Even a slight one shows, because it tells a smile from a closed eye.
  float curve = uShape[i].x * e.across.y;
  float rise = abs(curve) < 0.4 ? 0.0 : max(floor(abs(curve) + 0.5), 1.0);
  float u = min(abs(o.x) * 2.0 / max(uEyeCells[i].x - 1.0, 1.0), 1.0);
  o.y += sign(curve) * (floor(rise * (1.0 - u * u) + 0.5) - floor(rise * 0.45 + 0.5));
  vec2 lid = vec2(uShape[i].z, uShape[i].w * e.across.y / max(e.across.x, 0.01));
  return eyeDistance(o, uEyeCells[i] * 0.5, 0.0, lid);
}
`

/** Finds the place on an antenna wire. */
const WIRES = `
uniform vec4 uPoints[${WIRE_POINTS}];
uniform vec4 uWire;

struct Wire {
  float d;
  vec2 n;       // offset from the middle, 1 at the surface
  float along;  // distance from the start
  float side;   // signed offset across, 1 at the surface
};

Wire wire(vec2 v) {
  vec4 best = vec4(0.0, 0.0, 1e6, 0.0);
  float turn = 1.0;

  for (int i = 0; i < ${WIRE_POINTS - 1}; i++) {
    vec2 a = uPoints[i].xy;
    vec2 b = uPoints[i + 1].xy - a;
    vec2 d = v - a;
    float t = clamp(dot(d, b) / max(dot(b, b), 1e-8), 0.0, 1.0);
    vec2 e = d - b * t;
    float size = dot(e, e);

    if (size < best.z) {
      best = vec4(e, size, float(i) + t);
      turn = b.x * d.y - b.y * d.x;
    }
  }

  float away = sqrt(best.z);
  Wire w;
  w.d = away - uWire.y;
  w.n = best.xy / max(uWire.y, 1e-4);
  w.along = best.w / ${(WIRE_POINTS - 1).toFixed(1)} * uWire.x;
  w.side = sign(turn) * away / max(uWire.y, 1e-4);
  return w;
}

vec3 wireNormal(Wire w) {
  vec2 n = w.n * min(1.0, 1.0 / max(length(w.n), 1e-4));
  return vec3(n, sqrt(max(0.0, 1.0 - dot(n, n))));
}
`

/** Finds what shows at a place of a drawing whose parts lie at different depths. Needs `PLACE`. */
const SLIDE = `
#ifdef DOODLE
// Find what shows at a place. Parts that stand out slide over the others as the body turns, so look
// from the front to the back.
vec2 slide(vec2 p) {
  vec2 way = uTurn * ${(1 / DEPTH).toFixed(4)};
  float hit = 0.0;
  float miss = 1.0;

  if (dot(way, way) < 1e-6) {
    return p;
  }

  for (int i = 7; i > 0; i--) {
    float s = float(i) * 0.125;

    if (pow(lookUp(p - way * s).y, 2.0) >= s) {
      hit = s;
      break;
    }

    miss = s;
  }

  for (int i = 0; i < 3; i++) {
    float s = (hit + miss) * 0.5;
    bool found = pow(lookUp(p - way * s).y, 2.0) >= s;
    hit = found ? s : hit;
    miss = found ? miss : s;
  }

  return p - way * hit;
}
#endif
`

/**
 * Names for places and sizes that styles need: the middle of the face, the middle of patterns, the top of
 * the head, and how large something around the eyes has to be. `SCALE` is that size where a style never
 * asked the shape, so it is 1 for everything but drawings.
 */
const SPOT = `
uniform vec4 uFace; // height of the middle, reach to the side and up, scale of the eyes

#ifdef DOODLE
uniform vec4 uSpot; // the face and the head from side to side, and the size of the face
#define FACE vec2(uSpot.x, uFace.x)
#define MIDDLE vec2(uSpot.x, uFace.x)
#define CROWN vec2(uSpot.y, uTop)
#define WIDE uSpot.z
#define TALL uSpot.w
#define REACH uSpot.z
#define SCALE uSpot.zw
#else
#define FACE vec2(0.0, uFace.x)
#define MIDDLE vec2(0.0, uCenter)
#define CROWN vec2(0.0, uTop)
#define WIDE mix(1.0, uFace.y, 0.8)
#define TALL 1.0
#define REACH uFace.y
#define SCALE vec2(1.0)
#endif
`

// Everything a style needs to know about the character at one point. Colors are ready for display.
const SCENE = `${HEADER}${BODY}${NOISE}${PLACE}${EYES}${WIRES}${RELIEF}
#define TAU 6.2831853

uniform highp sampler2D uLap;
uniform float uPart;
uniform float uTop;
uniform float uTime;
uniform float uBeat;
uniform float uDim;
uniform vec3 uLight;
uniform vec3 uDeep;
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uRim;
uniform vec3 uFelt;
uniform vec3 uFeltShade;
uniform vec3 uInk;
uniform vec3 uPaper;
uniform vec3 uAccent;
uniform vec3 uGlow;
uniform vec3 uCoat;
uniform float uChosen; // 1 while the app chooses the color
uniform vec4 uHull[3];
uniform vec4 uFringe;
uniform vec4 uShadow;
in vec2 vAt;
out vec4 color;
${DYES_AND_COAT}${DRESS}${FEEL}${SPOT}${SLIDE}
struct Body {
  vec2 p;     // place on the outline drawing, in body space
  vec2 at;    // point of the surface that shows there
  float d;    // distance to the outline, negative inside
  float skin; // the same without tufts or curls
  float z;    // height toward the viewer, from 0 to 1
  vec3 n;
  float lap;  // position along the outline, from 0 to 1
};

// Distance to a few straight cuts around the body.
float hull(vec2 p, float jitter, float seed) {
  vec2 q = p - vec2(0.0, uCenter);
  float d = -1e3;

  for (int i = 0; i < 12; i++) {
    float a = (float(i) + 0.5 * hash(vec2(float(i), 4.0))) / 12.0 * TAU;
    float reach = uHull[i >> 2][i & 3];
    float cut = mix(hash(vec2(float(i), 3.0)), hash(vec2(float(i), seed)), 0.28);
    d = max(d, dot(q, vec2(cos(a), sin(a))) - reach - jitter * cut);
  }

  return d;
}

// Direction from the middle of the body to the closest edge.
vec2 outward(vec2 at) {
#ifdef DOODLE
  return normalize(lookUp(at).zw + 1e-4);
#else
  return normalize(at - vec2(0.0, uCenter) + 1e-4);
#endif
}

// Share of a pixel inside an edge.
float cover(float d) {
  return clamp(0.5 - d * uPx, 0.0, 1.0);
}

float cover(float d, float soft) {
  return 1.0 - smoothstep(-soft, soft, d);
}

// An ellipse in an eye. Direct3D cannot take derivatives in a loop, so pixels have a known size.
float oval(vec2 u, vec2 size, vec2 pixel) {
  float far = length(u / size);
  vec2 slope = abs(u) / (size * size * max(far, 1e-3)) * pixel;
  float w = (slope.x + slope.y) * 0.7 + 1e-4;
  return 1.0 - smoothstep(-w, w, far - 1.0);
}

vec4 over(vec4 top, vec4 under) {
  return top + under * (1.0 - top.a);
}

vec4 ink(vec3 paint, float alpha) {
  return vec4(paint * alpha, alpha);
}

float fbm(vec2 p) {
  float coarse = grain(p) * 0.5 + grain(p * 2.03 + 17.0) * 0.27;
  return coarse + grain(p * 4.1 + 5.0) * 0.15 + grain(p * 8.3) * 0.08;
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

mat2 turned(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, s, -s, c);
}

// Tufts or curls along the outline of a furry body. Returns their height at a place.
float fringe(float lap, float away, float side, out float slope) {
  slope = 0.0;

  if (uFringe.x < 0.5) {
    return 0.0;
  }

  float along = lap * uFringe.y;

  if (uFringe.x < 1.5) {
    // Tips hang down with gravity and sway in the breeze.
    float hang = 0.7 * side + 0.12 * sin(uTime * 1.6 + lap * 40.0);
    along -= hang * clamp(away / uFringe.z, 0.0, 1.0) * 0.8;
  }

  float i = floor(along);
  float f = along - i;
  i = mod(i + uFringe.y, uFringe.y);
  float u = f * 2.0 - 1.0;

  if (uFringe.x > 1.5) {
    float size = uFringe.z * (0.75 + 0.4 * hash(vec2(i, 3.0)));
    float arch = sqrt(max(1.0 - u * u, 0.02));
    slope = min(size * abs(u) / arch * 2.0 * uFringe.w, 1.6);
    return size * arch;
  }

  // Wide and narrow tufts alternate with places where the coat lies flat.
  float size = uFringe.z * (0.3 + 0.7 * smoothstep(-0.5, 0.7, sin(i * 2.4) + 0.6 * sin(i * 5.1 + 1.0)));
  float t = 1.0 - abs(u);
  slope = min(size * 2.0 * uFringe.w * mix(0.6, 1.5, t), 1.6);
  return size * t * (0.55 + 0.45 * t);
}

#if defined(DOODLE) && (defined(NEON) || defined(DUNES))
#define MINGLE
// Light of several colors mixes on its way, the further from the body the more.
void mingle(vec2 p, float away) {
  vec3 sum = dBase;

  for (int i = 0; i < 8; i++) {
    float a = float(i) * 2.4;
    Meeting m = meet(p + away * sqrt((float(i) + 0.5) / 8.0) * vec2(cos(a), sin(a)), 25.0);
    sum += mix(dyeShade(m.dye, 1), dyeShade(m.other, 1), m.t);
  }

  dBase = sum / 9.0;
}
#endif

Body body(vec2 v) {
  Body b;
  b.p = undeform(v);
  vec4 form = lookUp(b.p);
  vec3 lap = textureLod(uLap, (b.p - vec2(0.0, uCenter)) / ${(MAP_REACH * 2).toFixed(2)} + 0.5, 0.0).xyz;
  b.lap = fract(atan(lap.y, lap.x + 1e-5) / TAU + 1.0);
  vec2 way = normalize(form.zw + 1e-5);

  // The surface slides toward the side that the body turns to.
#ifdef DOODLE
  b.at = slide(b.p);
  Meeting pieces = meet(b.at - vec2(0.0, uCenter), uPx);
  vec4 there = feel(pieces);
  b.n = vec3(there.zw, sqrt(max(0.0, 1.0 - dot(there.zw, there.zw))));
  float side = way.x;

  // Every piece is as round as a ball, however small it is.
  float front = b.n.z * ${DEPTH.toFixed(4)};
  b.z = front / max(length(vec3(there.zw, front)), 1e-4);

  if (uPart < 0.5) {
    dress(pieces);

#ifdef MINGLE
    if (form.x > 0.0) {
      mingle(b.at - vec2(0.0, uCenter), form.x);
    }
#endif
  }
#else
  b.at = b.p - uTurn * form.y * form.y * ${(1 / DEPTH).toFixed(4)};
  b.at = b.p - uTurn * pow(lookUp(b.at).y, 2.0) * ${(1 / DEPTH).toFixed(4)};
  vec4 there = lookUp(b.at);
  b.z = clamp(there.y * ${(1 / DEPTH).toFixed(4)}, 0.0, 1.0);
  b.n = vec3(there.zw, sqrt(max(0.0, 1.0 - dot(there.zw, there.zw))));
  float side = normalize(b.p - vec2(0.0, uCenter - 0.01)).x;
#endif

  vec3 bump = relief(b.at);
  b.n = normalize(b.n - vec3(bump.xy, 0.0));
  float slope;
  float rise = fringe(b.lap, form.x, side, slope) * lap.z;
  float stretch = length(way * uSquash.xy);
  b.skin = (form.x - bump.z) * stretch;

  // Tips that reach the floor lie flat on it.
  b.d = max((form.x - rise - bump.z) / sqrt(1.0 + slope * slope) * stretch, b.p.y - 0.985);
  return b;
}
`

/** Lets a style draw the body, an antenna wire and the contact shadow on its own. */
const SCENE_MAIN = `
void main() {
#ifdef DOODLE
  undress();
#endif

  if (uPart < 0.5) {
    color = drawBody();
  } else if (uPart < 1.5) {
    color = drawWire() * uWire.z;
#ifdef BACK
  } else if (uPart > 2.5) {
    color = drawBack();
#endif
#ifdef STICKER
  } else if (uPart > 2.5) {
    color = uPart < 4.5 ? drawSheet(uPart - 3.0) : drawWireSheet(uPart - 5.0) * uWire.z;
#endif
  } else {
    color = drawShadow((vAt - vec2(uShadow.x, 0.975)) / vec2(uShadow.y, uShadow.y * 0.112)) * uShadow.z;
  }

  if (color.a <= 0.002) {
    discard;
  }

  // Highlights can be brighter than white. On a soft edge, some browsers show such pixels in black.
  color.rgb = min(color.rgb, color.a);
}
`

/** Patterns and light that several styles use. */
const TOOLS = `
float cut(float x) {
  float w = fwidth(x) * 0.7 + 1e-4;
  return smoothstep(-w, w, x);
}

// Pieces with straight borders. Returns the distance to the closest border and a random number.
struct Piece {
  float edge;
  float id;
  vec2 from; // offset from its middle
};

Piece piece(vec2 p, float size, float loose) {
  vec2 cell = floor(p / size);
  vec2 best = vec2(0.0);
  vec2 bestCell = vec2(0.0);
  float least = 1e6;

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = cell + vec2(float(i), float(j));
      vec2 r = (id + 0.5 + (vec2(hash(id), hash(id + 31.0)) - 0.5) * loose) * size - p;
      float d = dot(r, r);

      if (d < least) {
        least = d;
        best = r;
        bestCell = id;
      }
    }
  }

  float edge = 1e6;

  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      vec2 id = bestCell + vec2(float(i), float(j));
      vec2 r = (id + 0.5 + (vec2(hash(id), hash(id + 31.0)) - 0.5) * loose) * size - p;
      vec2 between = r - best;

      if (dot(between, between) > 1e-6) {
        edge = min(edge, dot(0.5 * (r + best), normalize(between)));
      }
    }
  }

  return Piece(edge, hash(bestCell + 7.0), -best);
}

// Let a flat pattern shrink toward the outline, as it does on a ball.
vec2 wrapped(Body b) {
  vec2 q = b.at - MIDDLE;
#ifdef DOODLE
  // Each piece of a drawing is round by itself.
  return q + b.n.xy * 0.16 * pow(1.0 - b.z, 1.6);
#else
  return q * (1.0 + 0.42 * pow(1.0 - b.z, 1.6));
#endif
}

float gloss(vec3 n, float power) {
  return pow(max(dot(n, normalize(uLight + vec3(0.0, 0.0, 1.0))), 0.0), power);
}

// From 0 to 1. Fine patterns fade where a pixel would hold several of their parts.
float detail(float size) {
  return clamp(size * uPx * 0.5 - 0.7, 0.0, 1.0);
}
`

const ROOM = `
// Room up to the borders of the picture, so no glow ends in a straight line.
float room(vec2 v) {
  vec2 q = abs((v * 2.0 - uFrame.xy - uFrame.zw) / (uFrame.zw - uFrame.xy));
  return 1.0 - smoothstep(0.6, 1.0, pow(dot(q * q, q * q * abs(q)), 0.2));
}
`

const SOFT_SHADOW = `
vec4 drawShadow(vec2 q) {
  float d = clamp(1.0 - length(q), 0.0, 1.0);
  return vec4(vec3(0.0), d * d * (3.0 - 2.0 * d));
}
`

export {
  CELL_EYES,
  EYES,
  PLACE,
  ROOM,
  SCENE,
  SCENE_MAIN,
  SCENE_VERTEX,
  SLIDE,
  SOFT_SHADOW,
  SPOT,
  TOOLS,
  UNDEFORM,
  WIRES,
}
