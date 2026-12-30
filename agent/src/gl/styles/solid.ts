import { DEPTH } from '../../body.js'
import { WIRE_POINTS } from '../../pose.js'
import { DYES, DYES_AND_COAT } from '../clay.js'
import { BODY, HEADER, NOISE } from '../shaders.js'
import { CELL_EYES, EYES, SPOT } from './scene.js'

const COMMON = `
uniform vec3 uLight;
uniform vec3 uDeep;
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uRim;
uniform vec3 uInk;
uniform vec3 uPaper;
uniform vec3 uAccent;
uniform vec3 uGlow;
uniform float uDim;
uniform float uTime;
uniform float uBeat;
uniform float uTop;
`

/** Corner of a rectangle that consists of two triangles, from 0 to 1 in both directions. */
const CORNER = `
vec2 cornerOf(int id) {
  return vec2(id == 1 || id == 4 || id == 5, id == 2 || id == 3 || id == 5);
}
`

/** Facets of the body. */
const FACET_VERTEX = `${HEADER}${BODY}${NOISE}${COMMON}
layout(location = 0) in vec4 aCorner;
layout(location = 1) in vec4 aNormal;
layout(location = 2) in vec4 aCenter;
#ifdef DOODLE
layout(location = 3) in vec4 aPiece;
flat out int vDye;
#endif
flat out vec4 vNormal;
flat out vec2 vCenter;
#ifdef CRYSTAL
flat out vec2 vKind;
#endif
out vec3 vEdge;
out vec2 vAt;

void main() {
#ifdef DOODLE
  vDye = int(aPiece.x);
#endif
  vec2 p = aCorner.xy + uTurn * aCorner.z * aCorner.z * ${(1 / DEPTH).toFixed(4)};
  vec2 q = deform(p);
#ifdef SNAP
  // Old consoles placed corners on whole pixels, so surfaces shiver when they move.
  vec2 shiver = vec2(hash(aCorner.xy), hash(aCorner.yx + 3.0)) - 0.5;
  q = floor(q * SNAP + 0.5 + shiver * 0.9 * step(0.6, hash(aCorner.xy + uBeat))) / SNAP;
#endif
  vec3 n = normalize(vec3(aNormal.xy - uTurn * 0.8, aNormal.z));
  vNormal = vec4(n, aNormal.w);
  vCenter = aCenter.xy;
#ifdef CRYSTAL
  vKind = aCenter.zw;

  if (aCenter.z > 1.5) {
    // Loose pieces hang in the air and turn slowly.
    float own = aNormal.w * 6.2831853;
    float a = 0.5 * sin(uTime * 0.35 + own);
    vec2 arm = aCorner.xy - aCenter.xy;
    p = aCenter.xy + mat2(cos(a), sin(a), -sin(a), cos(a)) * arm;
    p += 0.03 * vec2(sin(uTime * 0.7 + own), cos(uTime * 0.9 + own * 2.0)) - uTurn * 0.12;
    q = p + uBody.xy;
  }
#endif
  vAt = p;
  vEdge = vec3(aCorner.w == 0.0, aCorner.w == 1.0, aCorner.w == 2.0);
  gl_Position = project(q);
}
`

/** Facets of an antenna wire: three long faces with chamfered ends. */
const ROD_FACET_VERTEX = `${HEADER}${NOISE}${COMMON}${CORNER}
uniform vec4 uView;
uniform float uPx;
uniform vec4 uPoints[${WIRE_POINTS}];
uniform vec4 uWire;
uniform float uCenter;
flat out vec4 vNormal;
flat out vec2 vCenter;
#ifdef CRYSTAL
flat out vec2 vKind;
#endif
out vec3 vEdge;
out vec2 vAt;

const float STEPS = ROD_STEPS;

vec4 ring(float r) {
  float along = clamp(r - 1.0, 0.0, STEPS) / STEPS;
  float t = along * ${(WIRE_POINTS - 1).toFixed(1)};
  int i = int(min(floor(t), ${(WIRE_POINTS - 2).toFixed(1)}));
  vec4 from = uPoints[i];
  vec4 to = uPoints[i + 1];
  vec2 way = normalize(mix(from.zw, to.zw, t - float(i)) + 1e-5);
  vec2 at = mix(from.xy, to.xy, t - float(i));
  float cap = r < 0.5 ? -1.0 : r > STEPS + 1.5 ? 1.0 : 0.0;
  return vec4(at + way * cap * uWire.y * 0.86, way);
}

// Sides of the three faces that a rod shows.
float edgeOf(int i) {
  return i < 1 ? -1.0 : i < 2 ? -0.36 : i < 3 ? 0.44 : 1.0;
}

void main() {
  int quad = gl_VertexID / 6;
  float r = float(quad / 3);
  int face = quad % 3;
  vec2 c = cornerOf(gl_VertexID % 6);
  float side = edgeOf(face + int(c.x));
  float at = r + c.y;
  vec4 here = ring(at);
  float width = uWire.y * (at < 0.5 || at > STEPS + 1.5 ? 0.5 : 1.0) * 1.08;
  vec2 across = vec2(-here.w, here.z);
  float middle = (edgeOf(face) + edgeOf(face + 1)) * 0.62;
  float tilt = r < 0.5 ? -0.55 : r > STEPS + 0.5 ? 0.55 : 0.0;
  vec4 mid = ring(r + 0.5);
  vec2 way = mid.zw;
  vec2 slope = vec2(-way.y, way.x) * middle + way * tilt;
  vec3 n = normalize(vec3(slope, sqrt(max(0.05, 1.0 - middle * middle))));
  vNormal = vec4(n, hash(vec2(r, float(face) + 4.0)));
  vCenter = mid.xy;
#ifdef CRYSTAL
  vKind = vec2(0.0);
#endif
  vEdge = vec3(1.0);
  vec2 p = here.xy + across * side * width;
#ifdef SNAP
  p = floor(p * SNAP + 0.5) / SNAP;
#endif
  vAt = p;
  gl_Position = vec4(p * uView.xy + uView.zw, 0.0, 1.0);
}
`

const FACET_FRAGMENT = `${HEADER}${COMMON}${DYES}
uniform float uPart;
uniform float uPx;
#ifdef DOODLE
flat in int vDye;
#endif
flat in vec4 vNormal;
flat in vec2 vCenter;
#ifdef CRYSTAL
flat in vec2 vKind;
#endif
#ifdef ALARM
uniform float uCenter;
uniform vec4 uPlace[2];
uniform vec4 uMark;
#endif
in vec3 vEdge;
in vec2 vAt;
out vec4 color;

void main() {
#ifdef DOODLE
  wear(vDye);
#endif
  vec3 n = vNormal.xyz;
  float lit = dot(n, uLight);
  float chance = vNormal.w - 0.5;
  vec3 c;
#if defined(SHARD)
  float wrap = clamp(lit * 0.62 + 0.42 + chance * 0.34, 0.0, 1.0);
  c = mix(uDeep, uBase, smoothstep(0.05, 0.5, wrap));
  c = mix(c, uTip, smoothstep(0.55, 0.9, wrap));
  c = mix(c, uPaper, smoothstep(0.86, 1.0, wrap) * 0.9);

  // Light runs along the edges of the glass and through each piece.
  float edge = min(vEdge.x, min(vEdge.y, vEdge.z));
  float w = fwidth(edge) + 1e-4;
  float shine = 0.75 * (1.0 - uPart) * smoothstep(0.0, 1.0, 1.4 - w * 14.0);
  c = mix(c, mix(uTip, uPaper, 0.55), (1.0 - smoothstep(w * 0.7, w * 1.7, edge)) * shine);
  c += 0.12 * (vEdge.x - vEdge.y) * (1.0 - uPart);
#elif defined(RETRO)
  float wrap = clamp(lit * 0.55 + 0.45, 0.0, 1.0);
  c = mix(uDeep, uBase, smoothstep(0.0, 0.62, wrap));
  c = mix(c, uTip, smoothstep(0.62, 1.05, wrap) * 0.8);
  c *= 0.94 + 0.12 * (vEdge.x - vEdge.y) + chance * 0.1;
#elif defined(CRYSTAL)
  // Distance to the closest side where the shell ends.
  vec3 wide = fwidth(vEdge) + 1e-5;
  float seam = 1.0;
  float border = 1.0;

  for (int i = 0; i < 3; i++) {
    float away = vEdge[i] / wide[i] / uPx;
    int side = int(vKind.y + 0.5) >> i;
    seam = (side & 1) == 1 ? min(seam, away) : seam;
    border = (side & 8) == 8 ? min(border, away) : border;
  }

  if (uPart > 1.5) {
    // White around black things, so they show on a black page.
    c = uPaper;
  } else if (uPart > 0.5) {
    c = lit > 0.55 ? mix(uBase, uTip, 0.45) : lit > 0.0 ? uBase : mix(uDeep, uBase, 0.4);
  } else if (vKind.x > 0.5 && vKind.x < 2.5) {
    // Red glass. The faces behind it shine through as bands.
    float wrap = clamp(lit * 0.6 + 0.4 + chance * 0.5, 0.0, 1.0);
    c = mix(uDeep, uBase, smoothstep(0.0, 0.45, wrap));
    c = mix(c, uTip, smoothstep(0.5, 1.0, wrap) * 0.62);
    vec2 way = vec2(cos(chance * 9.0), sin(chance * 9.0));
    float band = fract(dot(vAt, way) * 2.3 + chance * 5.0);
    c *= band < 0.42 ? 0.86 : 1.06;
    float edge = min(vEdge.x / wide.x, min(vEdge.y / wide.y, vEdge.z / wide.z));
    c = mix(c, mix(uTip, uPaper, 0.35), (1.0 - smoothstep(0.7, 1.8, edge)) * 0.75);
    c = seam < 0.085 && vKind.x < 1.5 ? mix(uDeep, uBase, 0.3) : c;
  } else {
    // A white shell with hardly any shade.
    c = mix(uAccent, uPaper, smoothstep(-0.25, 0.75, lit + chance * 0.55));
    c = mix(uAccent * 0.84, c, smoothstep(-0.55, 0.0, lit));
    c = seam < 0.03 ? uPaper : c;
    c = mix(c, uAccent * 0.8, 1.0 - smoothstep(0.012, 0.012 + 1.5 / uPx, border));
  }
#elif defined(ALARM)
  // Flat gray in a few hard steps. Only the circle of a flashlight shows more than an outline.
  float shade = floor(clamp(lit * 0.55 + 0.5, 0.0, 0.99) * 5.0) / 4.0;
  vec2 aim = (uPlace[0].xy + uPlace[1].xy) * 0.5;
  vec2 q = vAt - mix(vec2(0.0, uCenter), aim, 0.7);
  float far = length(q * vec2(0.86, 1.0));

  if (uPart > 1.5) {
    c = uInk;
  } else if (uPart > 0.5) {
    c = mix(mix(uDeep, uBase, 0.4), uBase, step(0.0, lit));
    c = lit > 0.6 ? mix(uBase, uTip, 0.6) : c;
  } else {
    vec3 dark = mix(uInk, uBase, 0.14 + 0.34 * shade * shade);
    vec3 bright = mix(uBase * 0.8, uTip, 0.15 + 0.55 * shade);
    c = far < 0.5 ? bright : far < 0.58 ? mix(dark, bright, 0.45) : dark;

    // Small buttons in a row. One after the other lights up.
    vec2 b = vec2(abs(vAt.x), vAt.y - uCenter - 0.66);
    float spot = b.x < 0.1 ? 0.0 : 1.0;
    b.x -= spot * 0.2;
    float turn = floor(mod(uTime * 1.6, 4.0));
    bool on = spot < 0.5 ? turn == 1.0 : turn == 2.0 || turn == 0.0;

    if (max(abs(b.x), abs(b.y)) < 0.042) {
      // They go out while the antenna sounds the alarm, so there is only one red.
      bool quiet = distance(uMark.rgb, uGlow) > 0.12;
      c = quiet ? uAccent * (on ? 1.15 : 0.55) : mix(uInk, uBase, 0.5);
    }
  }
#else
  float height = clamp((0.96 - vCenter.y) / (0.96 - uTop), 0.0, 1.0);
  vec3 local = mix(uBase, uTip, (0.12 + 0.72 * height * height) * (1.0 - uPart));
  float wrap = clamp(lit * 0.6 + 0.46 + chance * 0.16, 0.0, 1.0);
  c = mix(mix(uDeep, local, 0.22), local, smoothstep(0.06, 0.62, wrap));
  c = mix(c, mix(local, uPaper, 0.55), smoothstep(0.66, 1.05, wrap));
  c *= mix(0.86, 1.0, smoothstep(0.0, 0.35, height + uPart));
#endif
  color = vec4(clamp(c, 0.0, 1.0) * uDim, 1.0);
}
`

/** One block, seen from above and from the right: top, side, front and, for bricks, a stud. */
const BLOCK_SIDES = `${CORNER}
#ifndef ROD_SIZE
#define ROD_SIZE 1.72
#endif

// Width of a dark line around the blocks of an antenna.
#ifndef ROD_RIM
#define ROD_RIM 0.0
#endif

// Depth at which nothing moves when the view is tilted.
#ifdef DOODLE
uniform float uWall;
flat out int vDye;
#define LEAN_AT uWall
#else
#define LEAN_AT 0.32
#endif

uniform vec3 uCell;
uniform vec2 uCorner;
uniform vec2 uLean;
out vec2 vUv;
out vec2 vAt;
out float vShade;
flat out ivec2 vFace;
flat out vec4 vBlock;
flat out vec2 vLayer;  // a corner that all fronts in the same depth share

// Corner of a side of a cube: the top, the right side or the front.
vec3 cubeCorner(int face, vec2 c) {
  if (face == 0) {
    return vec3(c.x - 0.5, -0.5, c.y - 0.5);
  }

  if (face == 1) {
    return vec3(0.5, c.y - 0.5, 0.5 - c.x);
  }

  return vec3(c.x - 0.5, c.y - 0.5, 0.5);
}
`

const BLOCK_VERTEX = `${HEADER}${BODY}${NOISE}${COMMON}${BLOCK_SIDES}
layout(location = 0) in vec4 aBlock;
layout(location = 1) in vec4 aInfo;
#ifdef DOODLE
layout(location = 2) in vec4 aPiece;
#endif

void main() {
#ifdef DOODLE
  vDye = int(aPiece.x);
#endif
  int face = gl_VertexID / 6;
  vec2 c = cornerOf(gl_VertexID % 6);
  int open = int(aInfo.x + 0.5);
  bool shown = face > 2 ? (open & 1) == 1 : (open >> face & 1) == 1;
  vec3 at;

  if (face > 2) {
    // The stud reaches from the back of its foot to its top.
    at = vec3((c.x - 0.5) * 0.74, -0.5 - (1.0 - c.y) * 0.62 + c.y * 0.2, 0.0);
  } else {
    at = cubeCorner(face, c);
  }

  // Corners are numbered from low to high in both directions of a face.
  int n = int(c.x + 0.5) + int(c.y + 0.5) * 2;

  if (face == 1) {
    n = 1 - int(c.x + 0.5) + int(c.y + 0.5) * 2;
  }

  int light = int(aInfo.y + 0.5) >> ((face * 4 + n) * 2) & 3;
  vShade = face > 2 ? 1.0 : float(light) / 3.0;
#ifdef RUBBLE
  float own = hash(aBlock.xy);
  bool loose = aInfo.w > 1.5;
  at *= loose ? aInfo.z : 1.0;
  vShade = loose ? 1.0 : vShade;
  vec3 place = aBlock.xyz + at * uCell;

  if (loose) {
    place.y += 0.03 * sin(uTime * 0.8 + own * 6.3);
    place.x += 0.02 * cos(uTime * 0.6 + own * 9.0);
  }
#else
  vec3 place = aBlock.xyz + at * uCell;
#endif
  vec2 lean = uLean + uTurn * 0.9;
  vec2 p = place.xy + lean * (place.z - LEAN_AT);
  vUv = c;
  vAt = p;
  vFace = ivec2(face, open);
  vBlock = vec4(aBlock.y, aBlock.w, aInfo.zw);
#ifdef RUBBLE
  // Boards are five blocks long, and each row starts at another place.
  float row = floor(aBlock.y / uCell.y + 0.5);
  vBlock.z = hash(vec2(floor(aBlock.x / uCell.x / 5.0 + 0.1 + hash(vec2(row, 7.0))), row + 40.0));
#endif
  vLayer = uCorner + lean * (aBlock.z + uCell.z * 0.5 - LEAN_AT);
  gl_Position = shown ? project(deform(p)) : vec4(2.0, 2.0, 2.0, 1.0);
}
`

/** Blocks along an antenna wire. */
const ROD_BLOCK_VERTEX = `${HEADER}${NOISE}${COMMON}${BLOCK_SIDES}
uniform vec4 uView;
uniform float uPx;
uniform vec4 uPoints[${WIRE_POINTS}];
uniform vec4 uWire;
uniform float uCount;

void main() {
#ifdef DOODLE
  vDye = -1;
#endif
  int face = gl_VertexID / 6;
  vec2 c = cornerOf(gl_VertexID % 6);
  float share = uCount < 1.5 ? 0.5 : float(gl_InstanceID) / (uCount - 1.0);
  float t = share * ${(WIRE_POINTS - 1).toFixed(1)};
  int i = int(min(floor(t), ${(WIRE_POINTS - 2).toFixed(1)}));
  vec2 middle = mix(uPoints[i].xy, uPoints[i + 1].xy, t - float(i));
  float size = uWire.y * ROD_SIZE * (uCount < 1.5 ? 1.14 : 1.0) + 1.5 * ROD_RIM;
  vec3 at = cubeCorner(min(face, 2), c) * size;
  vec2 p = middle + at.xy + uLean * (at.z - LEAN_AT);
  vShade = 1.0;
  vUv = c;
  vAt = p;
  vFace = ivec2(face, 7);
  vBlock = vec4(9.0, hash(vec2(float(gl_InstanceID), 3.0)), 6.0, 1.0);
#if defined(RUBBLE) || defined(TORCHLIGHT)
  vBlock.z = size;
#endif
#ifdef TORCHLIGHT
  vBlock.w = uCount < 1.5 ? 2.0 : 1.0;
#endif
  vLayer = uCorner;
  gl_Position = face > 2 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(p * uView.xy + uView.zw, 0.0, 1.0);
}
`

const BLOCK_FRAGMENT = `${HEADER}${NOISE}${COMMON}${DYES_AND_COAT}${CELL_EYES}
#ifdef DOODLE
flat in int vDye; // -1 for the antenna
#endif
uniform vec3 uFelt;
uniform vec3 uFeltShade;
uniform float uPart;
uniform float uPx;
uniform vec3 uCell;
uniform vec2 uSquare;
uniform float uCenter;
uniform vec3 uBlast; // middle of the hole and its radius
#ifdef TORCHLIGHT
uniform vec4 uPom;
uniform vec4 uMark;
${SPOT}
// The stone that glitters in the dark. Nothing else has its color.
const vec3 GEM = vec3(0.357, 0.227, 0.62);
#endif
in vec2 vUv;
in vec2 vAt;
in float vShade;
flat in ivec2 vFace;
flat in vec4 vBlock;
flat in vec2 vLayer;
out vec4 color;

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

void main() {
#ifdef DOODLE
  if (vDye < 0) {
    undress();
  } else {
    wear(vDye);
  }
#endif

  int face = vFace.x;
  vec3 c;
  float height = clamp((0.96 - vBlock.x) / (0.96 - uTop), 0.0, 1.0);
#if defined(CRAFT)
  // Every side has a small picture of its own.
  vec2 cell = floor(vUv * 8.0);
  float grit = hash(cell + floor(vBlock.y * 90.0) * 8.0 + float(face) * 31.0);
  bool open = (vFace.y & 1) == 1 && uPart < 0.5;
  float drip = 1.0 + floor(hash(vec2(cell.x + floor(vBlock.y * 90.0), 5.0)) * 2.6);
  bool grass = open && (face == 0 || cell.y < drip);
  vec3 low = grass ? mix(uTip, uAccent, 0.45) : mix(uBase, uDeep, 0.42);
  vec3 high = grass ? uTip : mix(uBase, uTip, uPart > 0.5 ? 0.45 : 0.0);

  // Glyphs are small, so their texture stays quiet.
  low = uPart > 0.5 ? mix(uBase, uDeep, 0.14) : low;

  if (!grass && uPart < 0.5) {
    high = mix(uBase, uPaper, 0.2);
  }

  c = mix(low, high, floor(grit * 4.0) / 3.0);
  c *= face == 0 ? 1.06 : face == 1 ? 0.66 : 0.86;
  c *= mix(0.62, 1.0, vShade);
#elif defined(TORCHLIGHT)
  // Every side has a picture of 16 by 16 squares. Small sizes show fewer and larger ones.
  bool rod = uPart > 0.5;
  float size = (rod ? vBlock.z : uCell.x) * uPx;
  float fine = rod ? 8.0 : 16.0;
  fine = size / fine < 1.6 ? fine * 0.5 : fine;
  fine = size / fine < 1.6 ? fine * 0.5 : fine;
  vec2 cell = floor(vUv * fine);
  float seed = floor(vBlock.y * 90.0) * 8.0 + float(face) * 31.0;
  float grit = hash(cell + seed);
  float lump = hash(floor(cell * 0.5) + seed + 5.0);
  float speck = floor((grit * 0.6 + lump * 0.4) * 5.0) / 4.0;

  // Each material has one color. Only its lightness changes from square to square.
  vec2 middle = vec2(floor((vAt.x - vLayer.x) / uCell.x) * uCell.x, vBlock.x - uFace.x);
  bool calm = face == 2 && abs(middle.x) < 0.66 && abs(middle.y) < 0.38;
  vec3 local = uBase;
  float tone = speck < 0.3 ? 0.42 : 0.62 + 0.5 * speck;

  if (rod) {
    // The torch has a pale core. Everything else on the antenna is wood or paint.
    bool flame = vBlock.w > 1.5 && uMark.w > 0.5;
    vec2 q = abs(cell + 0.5 - fine * 0.5) / fine;
    local = flame && max(q.x, q.y) < 0.27 ? mix(uGlow, uPaper, 0.7) : uBase;
    tone = 0.86 + 0.24 * speck;
  } else if (vBlock.y > 0.85 && !calm) {
    // Gems in dark rock.
    bool gem = lump > 0.55;
    local = gem ? GEM : mix(uInk, GEM, 0.3);
    tone = gem ? 1.0 + 0.6 * grit : 0.7 + 0.5 * grit;
  }

  // Light has whole steps, and each block gets one of them.
  vec2 torch = mix(CROWN - vec2(0.0, 0.3), uPom.xy, uPom.w);
  float far = length(vec2(middle.x + FACE.x, vBlock.x) - torch) / uCell.x;
  float level = rod ? 1.0 : max(1.08 - 0.075 * floor(max(far - 1.0, 0.0)), 0.5);
  c = local * tone;
  c *= face == 0 ? 1.16 : face == 1 ? 0.6 : 0.88;
  c *= mix(0.62, 1.0, floor(vShade * 3.0 + 0.5) / 3.0);
  c = c * level + uGlow * luma(c) * max(level - 0.7, 0.0) * 1.1;

  if (rod) {
    // A dark line keeps symbols clear on any page.
    vec2 rim = face == 0 ? vUv * vec2(1.0, 0.26) : (1.0 - vUv) * vec2(0.17, 1.0);
    rim = face == 2 ? vec2(vUv.x, 1.0 - vUv.y) : rim;
    c = mix(uInk, c, step(ROD_RIM, min(rim.x, rim.y) * vBlock.z));
  }
#elif defined(BRICK)
  vec3 tone = uBase;
  int row = int(vBlock.z + 0.5);

  if (face > 2) {
    // A stud: a short cylinder with a lit rim.
    vec2 q = (vUv - vec2(0.5, 0.0)) * vec2(0.74 * uCell.x, 0.82 * uCell.y);
    float r = 0.3 * uCell.x;
    float squat = 0.42;
    vec2 lid = vec2(q.x, (q.y - r * squat - 0.006) / squat);
    vec2 foot = vec2(q.x, (q.y - r * squat - 0.2 * uCell.y) / squat);
    float rim = (length(lid) - r) * squat;
    float wall = max(abs(q.x) - r, max(r * squat - q.y, q.y - r * squat - 0.2 * uCell.y));
    float d = min(min(rim, wall), (length(foot) - r) * squat);
    float alpha = clamp(0.5 - d * uPx, 0.0, 1.0);
    float around = clamp(q.x / r, -1.0, 1.0);
    c = mix(mix(tone, uTip, 0.35), mix(tone, uDeep, 0.6), smoothstep(-0.7, 0.9, around));
    float top = clamp(0.5 - rim * uPx, 0.0, 1.0);
    c = mix(c, mix(tone, uTip, 0.72), top);
    float ring = abs(length(lid + vec2(0.004, 0.012)) - r * 0.86) - r * 0.07;
    c = mix(c, uPaper, clamp(0.5 - ring * squat * uPx, 0.0, 1.0) * step(q.x + lid.y, 0.0) * 0.7 * top);
    color = vec4(min(clamp(c, 0.0, 1.0) * uDim, 1.0) * alpha, alpha);
    return;
  }

  c = face == 0 ? mix(tone, uTip, 0.55) : face == 1 ? mix(tone, uDeep, 0.62) : tone;
  c *= 0.97 + 0.06 * vBlock.y;
  c *= mix(0.7, 1.0, vShade);

  if (face == 2) {
    // Two blocks make a brick. A thin joint runs around it, and its upper edge shines.
    bool second = (row & 1) == 1;
    bool startsHere = !second || (row & 4) != 0;
    bool endsHere = second || (row & 2) != 0;
    vec2 q = vUv * uCell.xy;
    float left = startsHere ? q.x : 1.0;
    float right = endsHere ? uCell.x - q.x : 1.0;
    float joint = min(min(left, right), min(q.y, uCell.y - q.y));
    float w = max(0.007, 0.9 / uPx);
    c = mix(c * 0.62, c, smoothstep(0.0, w, joint));
    float bevel = min(q.y, left);
    float glint = smoothstep(w, w * 1.6, bevel) * (1.0 - smoothstep(w * 2.4, w * 3.4, bevel));
    c = mix(c, uPaper, 0.5 * glint);
    c = mix(c, uTip, 0.22 * (1.0 - smoothstep(0.1, 0.8, vUv.y)));
  }
#elif defined(RUBBLE)
  // Wooden boards under a gray roof, in the light of a bright sky.
  bool roof = vBlock.x < uTop + 0.36;
  float kind = uPart > 0.5 ? 0.0 : vBlock.w;
  float board = kind > 1.5 ? vBlock.y : vBlock.z;
  vec3 local = mix(mix(uDeep, uBase, 0.62), mix(uBase, uTip, 0.3), board);
  local = board > 0.86 ? uAccent : local;
  local = roof ? uPaper * mix(0.355, 0.543, board) : local;
  local = uPart > 0.5 ? uBase : local * (0.93 + 0.14 * vBlock.y);
  vec3 sky = mix(local, uPaper, uPart > 0.5 ? 0.35 : 0.72);
  c = face == 0 ? sky : face == 1 ? local * 0.52 : local * mix(0.8, 1.04, max(height, uPart));
  c *= mix(0.42, 1.0, smoothstep(0.0, 1.0, vShade));

  // Neighbors meet in a fine dark line.
  vec2 e = min(vUv, 1.0 - vUv) * uCell.xy * uPx;
  c *= 0.8 + 0.2 * smoothstep(0.0, 1.6, min(e.x, e.y));

  // The fire in the hole colors everything around it.
  vec2 q = vAt - uBlast.xy;
  float glow = uPart > 0.5 ? 0.0 : exp(-dot(q, q) * 5.5);
  float flicker = 0.86 + 0.14 * sin(uTime * 7.0) * sin(uTime * 4.3 + 1.0);

  if (kind > 0.5 && kind < 1.5) {
    float ember = hash(vec2(floor(vBlock.y * 97.0), floor(uTime * 1.5 + vBlock.y * 7.0)));
    c = mix(uInk, c, 0.35 + 0.3 * vBlock.y);
    c = mix(c, uGlow * (face == 1 ? 0.72 : 1.0), smoothstep(0.45, 0.8, ember) * smoothstep(0.55, 0.0, length(q)));
  }

  c = mix(c, uGlow * (0.45 + 0.55 * luma(c)), glow * 0.55 * flicker);

  if (uPart > 0.5) {
    // Symbols also stand on pages in their own color.
    vec2 rim = face == 0 ? vUv * vec2(1.0, 0.26) : (1.0 - vUv) * vec2(0.17, 1.0);
    rim = face == 2 ? vec2(vUv.x, 1.0 - vUv.y) : rim;
    c = mix(uInk, c, smoothstep(ROD_RIM * 0.5, ROD_RIM, min(rim.x, rim.y) * vBlock.z));
  }
#else
  vec3 local = mix(uBase, uTip, 0.62 * height * height * (1.0 - uPart));
  local = mix(local, uDeep, 0.2 * (1.0 - smoothstep(0.0, 0.5, height + uPart)));
  c = face == 0 ? mix(local, uPaper, 0.34) : face == 1 ? mix(local, uDeep, 0.52) : local;
  c *= 0.95 + 0.1 * vBlock.y;
  c *= mix(0.6, 1.0, smoothstep(0.0, 1.0, vShade));

  // A thin bevel separates neighbors.
  vec2 e = min(vUv, 1.0 - vUv);
  float bevel = 1.0 - smoothstep(0.0, 0.09, min(e.x, e.y));
  c = mix(c, face == 2 && vUv.y < 0.5 ? mix(c, uPaper, 0.4) : c * 0.88, bevel * 0.6);
#endif
  c = clamp(c, 0.0, 1.0) * uDim;

#ifdef RUBBLE
  if (vBlock.w > 1.5) {
    color = vec4(c, 1.0);
    return;
  }
#endif

  if (face == 2 && uPart < 0.5) {
    // The eyes are painted on the front in small squares, or smoothly where squares would be tiny.
    bool fine = uSquare.x <= 0.0;
    vec2 square = max(uSquare, vec2(1e-3));
    vec2 at = floor((vAt - vLayer) / square) + 0.5;

    for (int i = 0; i < 2; i++) {
      if (uShape[i].y <= 0.3) {
        continue;
      }

      vec2 u;
      float inside;

      if (fine) {
        Eye e = eye(vAt, i);
        u = e.q / max(e.extent, vec2(0.02));
        inside = clamp(0.5 - e.d * uPx, 0.0, 1.0);
      } else {
        vec2 middle = (uPlace[i].xy - vLayer) / square;
        CellEye e = findCellEye(i, middle, uAxes[i].xy / square, uAxes[i].zw / square);
        u = (at - e.middle) * 2.0 / uEyeCells[i];
        inside = step(cellEye(e, i, at - e.middle), FULL);
      }

      // An eye of one or two rows stays in one color, so its curve is clear.
      bool plain = !fine && uEyeCells[i].y < 2.5;
      float low = plain ? 0.0 : step(0.75, dot(u, vec2(0.6, 0.55)));
      vec3 paint = mix(uFelt, uFeltShade, low * 0.5) * mix(0.9, 1.0, vShade);
#ifdef CRAFT
      float open = step(0.75, uPlace[i].w / max(uPlace[i].z, 0.02));
      paint = mix(paint, uInk, step(abs(u.x), 0.55) * step(abs(u.y - 0.1), 0.5) * open);
#endif
      c = mix(c, paint, inside);
    }
  }

  color = vec4(c, 1.0);
}
`

/** Eyes on a body of facets. */
const FACET_EYE_FRAGMENT = `${HEADER}${COMMON}${EYES}
#ifndef RIM
#define RIM 0.6
#endif

uniform vec3 uFelt;
uniform vec3 uFeltShade;
uniform float uPx;
in vec2 vAt;
out vec4 color;

void main() {
  color = vec4(0.0);

  for (int i = 0; i < 2; i++) {
    Eye e = eye(vAt, i);
    float alpha = clamp(0.5 - e.d * uPx, 0.0, 1.0) * e.alpha;
    vec2 u = e.q / max(e.extent, vec2(0.02));
    vec3 c = mix(uFelt, mix(uFelt, uFeltShade, 0.45), step(0.0, u.x * 0.8 + u.y * 0.35 - 0.12));
#ifdef HARD
    alpha = step(0.5, alpha);
#endif
    float line = clamp(0.5 - (e.d - 0.02) * uPx, 0.0, 1.0) * e.alpha * RIM;
#ifdef HARD
    line = step(0.4, line) * RIM;
#endif
    color = color * (1.0 - line) + vec4(uDeep * 0.8, 1.0) * line;
    color = vec4(c * alpha, alpha) + color * (1.0 - alpha);
  }

  if (color.a <= 0.0) {
    discard;
  }
}
`

/** Covers a rectangle in body space, which bends with the body. */
const FACET_EYE_VERTEX = `${HEADER}${BODY}
uniform vec4 uBox;
out vec2 vAt;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vAt = mix(uBox.xy, uBox.zw, corner);
  gl_Position = project(deform(vAt));
}
`

export {
  FACET_EYE_FRAGMENT,
  FACET_EYE_VERTEX,
  BLOCK_FRAGMENT,
  BLOCK_VERTEX,
  FACET_FRAGMENT,
  FACET_VERTEX,
  ROD_BLOCK_VERTEX,
  ROD_FACET_VERTEX,
}
