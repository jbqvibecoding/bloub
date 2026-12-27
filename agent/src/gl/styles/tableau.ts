import { DEPTH } from '../../body.js'
import { ROOM, TOOLS } from './scene.js'
import { ALTAR, BACKBEAT, CRYPT, HEIST, MARGINALIA, PEN, RICEPAPER, SCRAPYARD } from './tableau-ink.js'
import { BELFRY, GLADE, LOOKOUT, MEADOW, MIRAGE } from './tableau-land.js'
import { ATTIC, FOGBOUND, HARBOR, STARSHIP } from './tableau-light.js'
import { ASTROLABE, BRAZIER, MATINEE, PENROSE } from './tableau-stage.js'

/** Dark marble with inlays of brass, lit by two wall lamps. */
const MARBLE = `
// The outline of a stepped frame, wide at its foot and narrow at its top.
float stepped(vec2 q) {
  float d = box(q, vec2(0.66, 0.19), 0.0);
  d = min(d, box(q, vec2(0.57, 0.26), 0.0));
  d = min(d, box(q, vec2(0.46, 0.33), 0.0));
  return min(d, box(q, vec2(0.33, 0.4), 0.0));
}

vec3 brass(float ramp) {
  vec3 c = mix(uAccent * 0.36, uAccent, smoothstep(0.05, 0.6, ramp));
  return mix(c, uPaper, smoothstep(0.7, 1.0, ramp) * 0.85);
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // Fluted glass in a brass frame. It lights the wall around it.
  float glow = 0.62 * exp(-max(e.far, 0.0) * 6.0) + 0.3 * exp(-max(e.far, 0.0) * 20.0);
  under.rgb = blend(under.rgb, uGlow * under.a, glow * e.alpha, 0.2);
  float wide = rimmed(e);
  under = over(ink(uInk, cover(e.d - 0.05 * wide)) * e.alpha, under);
  under = over(ink(brass(0.62 - 2.4 * (e.q.x + e.q.y)), cover(e.d - 0.036 * wide)) * e.alpha, under);
  float flute = 0.5 + 0.5 * cos(e.q.x * 95.0);
  vec3 c = mix(uGlow, uFelt, 0.35 + 0.65 * smoothstep(0.0, 0.07, -e.d));
  c = mix(c, uGlow, 0.22 * flute * smoothstep(60.0, 130.0, uPx));
  return over(ink(c, cover(e.d)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uCenter);
  vec2 bent = q * 1.5 + 0.8 * vec2(fbm(q * 1.8 + 3.0), fbm(q * 1.8 + 40.0));
  float wide = abs(fbm(bent * 1.2) - 0.5);
  float thin = abs(fbm(bent * 1.9 + 20.0) - 0.49);
  float shade = smoothstep(-0.45, 0.75, lit);
  vec3 c = mix(uInk, uBase, shade);
  c = mix(uInk, c, 0.45 + 0.55 * smoothstep(0.0, 0.1, wide));
  c = mix(c, uTip, (1.0 - smoothstep(0.002, 0.014, thin)) * 0.6 * (0.25 + 0.75 * shade));

  // Light moves on the walls as it does under water.
  vec2 u = q * 5.2 + 0.7 * sin(q.yx * 5.0 + vec2(uTime * 0.7, 1.0 - uTime * 0.5));
  float net = pow(1.0 - abs(sin(u.x + 1.1 * sin(u.y * 0.8 + uTime * 0.6))), 7.0);
  net += pow(1.0 - abs(sin(u.y * 1.1 + 1.2 * sin(u.x * 0.7 - uTime * 0.5))), 7.0);
  c += uBase * net * 0.55 * smoothstep(-0.1, 0.7, lit);

  // A fan on the crown, a stepped frame around the lamps and scales below, the same on both sides.
  float w = 0.0095;
  float size = mix(1.0, uFace.y, 0.8);
  vec2 g = (b.at - vec2(0.0, uFace.x)) / size;
  vec2 f = g - vec2(0.0, -0.36);
  float r = length(f);
  float angle = atan(abs(f.x), -f.y);
  float ray = abs(fract(angle / 0.2 + 0.5) - 0.5) * 0.2 * max(r, 0.01);
  float tall = 0.6 - 0.085 * floor(angle / 0.2 + 0.5);
  float inside = step(angle, 1.1) * step(0.15, r);
  float gold = line(ray, w) * inside * step(r, tall);
  gold = max(gold, line(r - 0.15, w) * step(angle, 1.1));
  gold = max(gold, line(r - 0.11, w * 0.6) * step(angle, 1.1));
  float own = 0.6 - 0.085 * floor(angle / 0.2);
  gold = max(gold, line(r - own, w) * step(angle, 1.1));
  float frame = stepped(g - vec2(0.0, 0.05));
  gold = max(gold, max(line(frame, w), line(frame - 0.042, w * 0.6)));
  vec2 scale = vec2(g.x / 0.27, (g.y - 0.42) / 0.13);
  float row = floor(scale.y);
  float across = fract(scale.x + mod(row, 2.0) * 0.5) - 0.5;
  float bow = length(vec2(across * 0.27, (fract(scale.y) - 0.05) * 0.13)) - 0.125;
  gold = max(gold, line(bow, w * 0.8) * step(0.44, g.y) * step(0.055, frame - 0.02));

  // Water has eaten into the brass and left streaks below it.
  float old = smoothstep(0.52, 0.72, fbm(q * 4.0 + 9.0));
  float streak = grain(vec2(q.x * 22.0, q.y * 1.4)) * smoothstep(0.35, 0.8, grain(vec2(q.x * 5.0, 3.0)));
  c *= 1.0 - 0.5 * streak * smoothstep(-0.3, 0.5, q.y);
  c = blend(c, uGlow * 0.42, 0.75 * streak * smoothstep(0.1, 0.7, q.y), 0.3);
  float ramp = 0.35 + 0.5 * lit + 0.28 * sin((q.x - q.y) * 7.0 + 1.0);
  c = trace(c, mix(brass(ramp), uGlow * 0.46, old * 0.75), gold);

  c = mix(c, mix(uTip, vec3(1.0), 0.6), gloss(b.n, 46.0) * 0.5);
  c *= mix(0.6, 1.0, smoothstep(0.0, 0.35, b.z));
  return ink(c, cover(b.skin));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  float ring = abs(fract(w.along / 0.13) - 0.5) * 0.13;
  bool rod = uWire.x > uWire.y;
  vec3 c = mix(uBase * 0.4, uBase, smoothstep(-0.45, 0.4, lit));
  c = mix(c, mix(uBase, uPaper, 0.75), smoothstep(0.62, 0.95, lit));
  c = rod && ring < 0.012 ? c * 0.5 : c;
  return over(ink(c, cover(w.d)), ink(uInk, cover(w.d - 0.016)));
}

vec4 drawBack() {
  return vec4(0.0);
}

// The floor stands under water. The lamps shine in it.
vec4 drawShadow(vec2 q) {
  float r = length(q) + 0.16 * (grain(q * vec2(4.0, 2.0) + 4.0) - 0.5);
  float ripple = sin(q.y * 17.0 + 2.2 * sin(q.x * 5.0 + uTime * 1.1) - uTime * 0.8);
  float lamp = exp(-pow((abs(q.x + 0.03 * ripple) - 0.27) / 0.085, 2.0));
  vec3 c = mix(uInk, uBase, 0.3 + 0.35 * ripple);
  c = blend(c, uGlow, lamp * (0.6 + 0.4 * ripple), 0.2);
  return ink(c, 1.0 - smoothstep(0.86, 0.92, r)) * 2.6;
}
`

/** A boiler of black iron, half buried in snow. */
const BOILER = `
float drift(vec2 q) {
  return grain(q * 4.0 + 5.0) * 0.6 + grain(q * 11.0) * 0.25 + grain(q * 23.0) * 0.15;
}

vec3 snow(float light, float seed) {
  vec3 c = mix(mix(uAccent, uPaper, 0.35), uPaper, smoothstep(-0.25, 0.45, light));
  return c + 0.05 * (seed - 0.5);
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // Dark air around the eyes keeps them apart from the snow on the hoops.
  float air = 0.9 * smoothstep(0.15, 0.03, e.far) * e.alpha;
  under.rgb = mix(under.rgb, uInk * 0.6 * under.a, air);
  under = over(ink(uInk * 0.45, cover(e.d - 0.045 * rimmed(e), 0.02)) * e.alpha, under);
  vec2 u = e.q / max(e.extent, vec2(0.02));
  vec3 c = mix(uFelt, uAccent, 0.45 * smoothstep(-0.1, 1.3, dot(u, vec2(0.45, 0.6))));
  return over(ink(c, cover(e.d)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uCenter);
  float rough = grain(q * 46.0);

  // Iron hoops around the fire, closer together near it.
  vec2 f = b.at - vec2(0.0, 0.6);
  float r = length(f * vec2(1.0, 1.12));
  float turn = r / 0.215;
  float hoop = fract(turn);
  float lip = smoothstep(0.0, 0.14, hoop) * (1.0 - smoothstep(0.72, 0.8, hoop));
  vec2 away = f / max(r, 0.01);
  float slope = hoop < 0.16 ? -1.0 : hoop > 0.66 && hoop < 0.8 ? 1.0 : 0.0;
  float face = dot(normalize(b.n + vec3(away * slope * 0.8, 0.0)), uLight);
  vec3 c = mix(uInk * 0.5, uInk * 1.35, smoothstep(-0.3, 0.7, face));
  c = mix(c, uBase, 0.5 * smoothstep(0.45, 0.95, face));
  c *= mix(0.55, 1.0, lip) * (0.86 + 0.28 * rough);

  // Windows of small houses on the hoops. Few of them are lit.
  float ring = floor(turn);
  float a = atan(f.x, -f.y);
  float count = ring * 9.0 + 5.0;
  float cell = a / TAU * count;
  float chance = hash(vec2(floor(cell) + 40.0, ring));
  vec2 pane = vec2((fract(cell) - 0.5) / count * TAU * r, (hoop - 0.42) * 0.215);
  float glass = box(pane, vec2(0.016, 0.026), 0.0);
  float warm = step(0.55, chance) * step(1.0, ring) * step(ring, 4.0);
  c = mix(c, uGlow * (0.55 + 0.5 * exp(-r * 1.4)), cover(glass) * warm);
  c = mix(c, uInk * 0.4, cover(glass) * step(1.0, ring) * (1.0 - warm) * step(0.3, chance));

  // The door of the furnace is the only warm place.
  float flicker = 0.92 + 0.08 * sin(uTime * 9.0) * sin(uTime * 5.3 + 1.0);
  float door = f.y < -0.04 ? length(f + vec2(0.0, 0.04)) - 0.185 : max(abs(f.x) - 0.185, f.y - 0.2);
  c += uGlow * exp(-max(door, 0.0) * 7.5) * 0.62 * flicker;
  c = mix(c, uInk * 0.55, cover(door - 0.045));
  c = mix(c, uInk * 1.5, cover(abs(door - 0.036) - 0.007));
  float tongue = 0.17 * grain(vec2(f.x * 9.0, uTime * 1.7)) + 0.1 * grain(vec2(f.x * 21.0, uTime * 3.1 + 9.0));
  float flame = 0.2 - f.y - 0.2 - tongue - 0.1 * cos(f.x * 9.0);
  vec3 fire = mix(uGlow * 0.5, uGlow, smoothstep(0.16, -0.02, flame));
  fire = mix(fire, min(uGlow * vec3(1.14, 1.55, 1.3), 1.0), smoothstep(-0.03, -0.12, flame));
  c = mix(c, fire * flicker, cover(door));

  // Frost creeps in from the edge. Snow lies on the head and on every ledge below it.
  float pile = drift(q);
  float frost = smoothstep(0.62, 0.05, b.z + 0.45 * (grain(q * 17.0) - 0.5) + 0.2 * (rough - 0.5));
  c = mix(c, snow(lit + 0.2, rough), frost * 0.8);
  float ledge = smoothstep(0.16, 0.0, abs(hoop - 0.02)) * smoothstep(0.25, 0.7, -away.y) * step(1.5, turn);
  ledge = smoothstep(0.45, 0.6, ledge * (0.55 + 0.7 * pile)) * mix(0.25, 1.0, detail(0.07));
  c = mix(c, snow(0.5, rough), ledge);
  float cap = b.at.y - uTop - min(0.43, uFace.x - uTop - 0.32) - 0.2 * (pile - 0.5) - 0.2 * q.x * q.x;
  cap += 0.05 * sin(q.x * 19.0) * grain(vec2(q.x * 6.0, 2.0));
  c = mix(c, uInk * 0.5, 0.6 * cover(cap - 0.035, 0.03));
  float bulge = lit + 0.35 * smoothstep(-0.12, 0.0, -cap) - 0.5 * smoothstep(-0.09, 0.0, cap) + 0.3 * (pile - 0.5);
  c = mix(c, snow(bulge, rough), cover(cap));

  // The snow on the head is thicker than the iron under it.
  float thick = 0.045 * smoothstep(0.1, -0.12, cap) * (0.6 + 0.8 * pile);
  c = mix(c, mix(uAccent, uPaper, 0.3), 0.7 * smoothstep(-0.05, 0.0, b.skin - thick));
  return ink(c, cover(b.skin - thick));
}

// The body stands in a drift, which covers its foot.
vec4 drawFront(vec4 under) {
  float x = vAt.x;
  float rise = 0.15 * exp(-pow((x + 0.62) / 0.42, 2.0)) + 0.17 * exp(-pow((x - 0.7) / 0.36, 2.0));
  float top = 0.955 - rise - 0.035 * (grain(vec2(x * 5.0, 1.0)) - 0.5);
  float side = 1.3 + 0.03 * sin(vAt.y * 40.0) - abs(x);
  float low = 1.03 - 0.05 * pow(abs(x) / 1.3, 3.0);
  float d = max(max(top - vAt.y, vAt.y - low), -side * 0.4);
  float depth = clamp((vAt.y - top) / 0.16, 0.0, 1.0);
  vec3 c = snow(0.6 - 1.1 * depth - 0.25 * x, grain(vAt * 40.0));
  vec4 paint = over(ink(c, cover(d)), under);

  // Flakes drift past on both sides.
  for (int i = 0; i < 16; i++) {
    float k = float(i);
    float t = fract(uTime * (0.05 + 0.05 * hash(vec2(k, 1.0))) + hash(vec2(k, 2.0)));
    vec2 at = vec2((hash(vec2(k, 3.0)) - 0.5) * 2.8 + 0.12 * sin(uTime * 0.6 + k), -1.65 + t * 2.6);
    float size = 0.012 + 0.014 * hash(vec2(k, 4.0));
    float flake = cover(length(vAt - at) - size, size * 0.6) * smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.9, t);
    paint = over(ink(mix(uPaper, uAccent, 0.18), flake * 0.95), paint);
  }

  return paint;
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  vec3 c = mix(uBase * 0.45, uBase, smoothstep(-0.4, 0.45, lit));
  c = mix(c, mix(uBase, uPaper, 0.55), smoothstep(0.55, 0.95, lit));
  bool rod = uWire.x > uWire.y;
  c = rod && abs(fract(w.along / 0.17) - 0.5) < 0.09 ? c * 0.72 : c;

  // Snow stays on the upper side of the pipe.
  float white = cover(n.y * uWire.y + uWire.y * 0.5 + 0.012 * (grain(vAt * 30.0) - 0.5)) * uWire.w;
  c = mix(c, uPaper, white * step(luma(uBase), 0.4));
  vec4 paint = over(ink(c, cover(w.d)), ink(uInk, cover(w.d - 0.016)));
  return paint;
}

// Steam rises from behind the boiler.
vec4 drawBack() {
  vec4 paint = vec4(0.0);

  for (int i = 0; i < 12; i++) {
    float k = float(i);
    float side = mod(k, 2.0) * 2.0 - 1.0;
    float t = fract(uTime * 0.07 + k / 12.0);
    float sway = 0.1 * sin(k * 2.3 + uTime * 0.5) * t;
    vec2 at = vec2(side * (0.62 + 0.36 * t) + sway, uCenter - 0.45 - 0.92 * t);
    float size = 0.13 + 0.26 * t;
    vec2 q = (vAt - at) / size;
    float d = length(q) + 0.55 * (grain(vAt * 7.0 + vec2(k * 4.0, uTime * 0.4)) - 0.5);
    float puff = (1.0 - smoothstep(0.45, 1.0, d)) * smoothstep(0.0, 0.15, t) * (1.0 - t) * 0.95;
    vec3 c = mix(mix(uAccent, uPaper, 0.42), uPaper, clamp(0.65 - 0.5 * (q.x + q.y), 0.0, 1.0));
    paint = over(ink(c, puff), paint);
  }

  return paint * room(vAt);
}

vec4 drawShadow(vec2 q) {
  float d = clamp(1.0 - length(q), 0.0, 1.0);
  return vec4(uInk, 1.0) * d * d * (3.0 - 2.0 * d);
}
`

/** White panels with thin gaps. Some of them stand open and show the machine behind. */
const PANELS = `
vec4 paintEye(Body b, Eye e, vec4 under) {
  // Gel in the one bright color, thick enough to have a bright edge.
  Eye s = eye(b.p - vec2(0.018, 0.03), e.side < 0.0 ? 0 : 1);
  under = over(ink(uInk, cover(s.d, 0.03) * 0.5) * e.alpha, under);
  under = over(ink(mix(uInk, uFeltShade, 0.3), cover(e.d - 0.014)) * e.alpha, under);
  vec2 u = e.q / max(e.extent, vec2(0.02));
  vec3 c = mix(uFelt, uFeltShade, 0.55 * smoothstep(-0.2, 1.4, dot(u, vec2(0.4, 0.7))));
  c = mix(c, mix(uFelt, uPaper, 0.45), 0.6 * smoothstep(0.024, 0.006, -e.d) * step(u.y, 0.35));
  float spark = cover(length((u - vec2(-0.3, -0.52)) * vec2(1.0, 0.8)) * e.extent.x - 0.026, 0.008);
  c = mix(c, uPaper, spark * opened(e) * cover(e.d + 0.024, 0.008));
  return over(ink(c, cover(e.d)) * e.alpha, under);
}

// Pipes and struts behind the wall.
vec3 machine(vec2 q, float light) {
  float pipe = abs(fract(q.x / 0.12) - 0.5) * 2.0;
  vec3 c = uInk * mix(0.45, 0.95, sqrt(max(1.0 - pipe * pipe, 0.0)));
  float beam = abs(fract((q.y + q.x * 0.5) / 0.23) - 0.5) * 0.23;
  c = beam < 0.03 ? uInk * 1.25 : beam < 0.044 ? uInk * 0.4 : c;
  return c * light;
}

// Panels stand in a grid. The one behind the face is wide.
struct Slab {
  vec2 cell;
  vec2 middle;
  vec2 size; // half of the width and the height
};

Slab slab(vec2 q) {
  Slab s;
  vec2 wide = vec2(0.52 * mix(1.0, uFace.y, 0.8), 0.31);
  vec2 far = abs(q - vec2(0.0, 0.02)) - wide;
  vec2 side = vec2(q.x < 0.0 ? -1.0 : 1.0, q.y < 0.02 ? -1.0 : 1.0);
  vec2 tile = vec2(0.5, 0.5);
  vec2 count = max(floor(far / tile) + 1.0, 0.0);
  s.cell = count * side;
  s.size = mix(wide, tile * 0.5, step(0.5, count));
  s.middle = side * step(0.5, count) * (wide + (count - 0.5) * tile) + vec2(0.0, 0.02);

  if (count.y > 0.5 && count.x < 0.5) {
    // Two panels share the width of the face above and below it.
    s.cell.x = side.x * 0.5;
    s.middle.x = side.x * 0.5 * wide.x;
    s.size.x = 0.5 * wide.x;
  }

  return s;
}

vec4 paintBody(Body b, float lit) {
  vec2 q = wrapped(b) - vec2(0.0, uFace.x - uCenter);
  float px = pixel(q);
  Slab s = slab(q);
  float chance = hash(s.cell * 2.0 + 11.0);
  bool loose = s.cell == vec2(1.0, -1.0) || s.cell == vec2(-1.0, 1.0) || s.cell == vec2(0.5, 2.0);
  loose = loose || s.cell == vec2(-0.5, -2.0) || s.cell == vec2(-2.0, 0.0) || s.cell == vec2(2.0, 1.0);

  // Loose panels stand on arms. They lean and move a little.
  float open = loose ? 0.06 + 0.014 * sin(uTime * 0.6 + chance * 20.0) : 0.0;
  vec2 shift = open * vec2(sign(s.cell.x), -0.8);
  float lean = loose ? sign(s.cell.x) * 0.15 : 0.0;
  vec2 size = s.size - (loose ? 0.045 : 0.0105);
  vec2 g = turned(lean) * (q - s.middle - shift);
  vec2 thick = turned(lean) * vec2(0.016, 0.03);
  float edge = box(g, size, 0.012);
  float under = loose ? min(box(g - thick, size, 0.012), box(g - thick * 0.5, size, 0.012)) : 1.0;

  // Sun comes through a hole in the roof and falls across the wall.
  vec2 sun = vec2(q.x + 0.55 * q.y, q.y);
  float spot = max(abs(abs(sun.x + 0.2) - 0.215) - 0.19, abs(sun.y + 0.02) - 0.56);
  float bright = 1.0 - smoothstep(-0.008, 0.012, spot);
  float level = 0.72 + 0.17 * lit + 0.06 * (hash(s.cell + 5.0) - 0.5) + (loose ? 0.05 : 0.0);
  vec3 c = mix(uInk, uPaper, clamp(level, 0.0, 0.92));
  c = mix(c, min(uPaper * 1.07, 1.0), bright * 0.95);

  // Bevels, a few cracks and a little rust.
  float bevel = smoothstep(0.018, 0.004, -edge);
  c = mix(c, g.x + g.y < 0.0 ? uPaper : uInk, bevel * 0.32);
  float crack = abs(q.x * 0.6 + q.y - 0.72 + 0.16 * (fbm(q * 5.0) - 0.5) + 0.03 * sin(q.x * 31.0));
  crack = min(crack, abs(q.x - 0.78 * q.y - 0.99 + 0.2 * (fbm(q * 6.0 + 8.0) - 0.5)));
  float shown = s.cell.x == 0.0 && s.cell.y == 0.0 ? 0.0 : 1.0;
  float wide = max(0.0055, px * 0.5);
  c = mix(c, uInk, 0.7 * within(crack - wide, px) * 0.0055 / wide * shown);
  float stain = grain(vec2(q.x * 19.0, q.y * 2.0)) * smoothstep(0.02, -0.2, g.y) * step(0.62, hash(s.cell + 21.0));
  c = mix(c, uInk, 0.2 * stain);

  // Behind a loose panel, the machine lies in its shadow.
  float gap = box(turned(lean) * (q - s.middle - shift - vec2(0.03, 0.06)), size, 0.02);
  vec3 back = loose ? machine(q, 0.55 + 0.45 * smoothstep(-0.02, 0.05, gap)) : uInk * 0.62;
  back = mix(back, mix(uInk, uPaper, 0.22), within(under, px));
  c = mix(back, c, within(edge, px));
  c *= mix(0.62, 1.0, smoothstep(0.0, 0.42, b.z));
  return ink(c, cover(b.skin));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  bool rod = uWire.x > uWire.y * 2.0;
  bool arm = uWire.w > 0.5;
  vec3 c = mix(uBase * 0.72, uBase, smoothstep(-0.3, 0.4, lit));
  c = mix(c, mix(uBase, uPaper, 0.5), smoothstep(0.7, 0.9, lit) * 0.8);
  float d = w.d;

  if (rod && arm) {
    // A white arm with dark joints.
    float joint = abs(fract(w.along / 0.2 + 0.25) - 0.5) * 0.2;
    vec3 white = mix(mix(uInk, uPaper, 0.5), uPaper, smoothstep(-0.3, 0.6, lit));
    c = joint < 0.032 ? uInk : white;
  } else if (rod) {
    // Marks that lead somewhere are dashed, with a full dash at both ends.
    float count = max(floor(uWire.x / 0.165 + 0.5), 1.0);
    float turn = w.along / uWire.x * count;
    float place = floor(turn + 0.5);
    float gap = 0.03 - abs(turn - place) * uWire.x / count;
    bool signal = uBase.r > uBase.b || uWire.x > 0.6;
    d = signal && place > 0.5 && place < count - 0.5 ? max(d, gap) : d;
  }

  return over(ink(c, cover(d)), ink(uInk, cover(d - 0.016)));
}

vec4 drawBack() {
  return vec4(0.0);
}

vec4 drawShadow(vec2 q) {
  float d = clamp(1.0 - length(q), 0.0, 1.0);
  return vec4(uInk * 0.4, 1.0) * d * d * (3.0 - 2.0 * d);
}
`

/** A figure cut from wood with few strokes of a wide chisel, lit from behind. */
const CHISELED = `
// Cut along a plane with a direction and a depth. Two planes meet in a straight edge.
void carve(inout vec3 n, inout vec2 depth, vec2 u, vec4 way) {
  float z = (way.w - dot(way.xy, u)) / way.z;

  if (z < depth.x) {
    depth = vec2(z, depth.x);
    n = way.xyz;
  } else if (z < depth.y) {
    depth.y = z;
  }
}

// The cut that shows at a place, and how far it is to the next one. Older drivers fail with the
// cuts in an array.
vec4 carved(vec2 u) {
  vec3 n = vec3(0.0, 0.0, 1.0);
  vec2 depth = vec2(1e3);
  carve(n, depth, u, vec4(-0.03, 0.06, 0.998, 0.9));
  carve(n, depth, u, vec4(0.1, -0.64, 0.762, 0.95));
  carve(n, depth, u, vec4(0.7, -0.06, 0.712, 0.97));
  carve(n, depth, u, vec4(-0.67, 0.02, 0.742, 0.95));
  carve(n, depth, u, vec4(-0.3, 0.74, 0.602, 0.96));
  carve(n, depth, u, vec4(0.5, 0.62, 0.605, 0.98));
  carve(n, depth, u, vec4(-0.6, -0.64, 0.48, 0.97));
  carve(n, depth, u, vec4(0.7, -0.6, 0.387, 0.985));
  carve(n, depth, u, vec4(0.965, 0.14, 0.222, 0.985));
  carve(n, depth, u, vec4(-0.96, -0.12, 0.253, 0.975));
  carve(n, depth, u, vec4(-0.1, -0.965, 0.243, 0.985));
  carve(n, depth, u, vec4(0.08, 0.96, 0.268, 0.98));
  carve(n, depth, u, vec4(-0.8, 0.56, 0.216, 0.98));

  return vec4(n, depth.y - depth.x);
}

// Bristles of a wide and nearly dry brush.
float bristles(vec2 p, float seed) {
  float hair = grain(vec2(p.x * 1.6 + seed, p.y * 30.0)) * 0.6;
  return hair + grain(vec2(p.x * 3.1, p.y * 67.0 + seed)) * 0.4;
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  under = over(ink(uInk, cover(e.d - 0.036 * rimmed(e))) * e.alpha, under);
  vec2 u = e.q / max(e.extent, vec2(0.02));
  vec3 c = u.x * 0.7 + u.y * 0.5 > 0.32 ? mix(uFelt, uGlow, 0.7) : uFelt;
  return over(ink(c, cover(e.d)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uCenter);
  vec2 u = normalize(vec3(q, b.z * 0.95 + 0.01)).xy;
  u += 0.02 * (vec2(grain(q * 3.0), grain(q * 3.0 + 9.0)) - 0.5);
  vec4 cutting = carved(u);
  vec3 n = cutting.xyz;

  // One lamp from the upper right and behind. Shadows are hard, and one brush paints each plane.
  float key = dot(n, normalize(vec3(0.66, -0.62, 0.32)));
  float seed = n.x * 7.0 + n.y * 13.0;
  float hair = bristles(turned(atan(n.y, n.x) + 1.2 + n.z) * q, seed);
  float tone = key + 0.2 * (hair - 0.5);
  vec3 c = uInk;
  c = tone > -0.2 ? mix(uInk, uBase, 0.36) : c;
  c = tone > 0.12 ? mix(uInk, uBase, 0.72) : c;
  c = tone > 0.4 ? uBase : c;
  c = tone > 0.78 ? mix(uBase, uTip, 0.8) : c;
  c *= 0.92 + 0.16 * hair;

  // The chisel leaves a crisp edge that catches the light on one side.
  float ridge = 1.0 - smoothstep(0.006, 0.02, cutting.w);
  c = mix(c, key > 0.4 ? mix(uTip, vec3(1.0), 0.4) : c * 0.7, ridge * (key > 0.4 ? 0.8 : 0.5));

  // A band around the head, painted with one stroke.
  float top = uFace.x - uCenter - 0.44 + 0.13 * q.x + 0.05 * q.x * q.x;
  float worn = 0.03 * (grain(vec2(q.x * 8.0, 4.0)) - 0.5);
  float band = abs(q.y - top - worn) - 0.088;
  float dry = bristles(vec2(q.x * 0.6, q.y - 0.13 * q.x) + 3.0, 5.0);
  vec3 red = uAccent * (key > 0.4 ? 1.06 : key > 0.12 ? 0.86 : 0.56) * (0.84 + 0.3 * dry);
  c = mix(c, uInk, 0.75 * cover(band - 0.026));
  c = mix(c, red, cover(band) * smoothstep(0.08, 0.2, dry + 0.4 - 0.45 * smoothstep(0.2, 1.0, q.x)));

  // Light from behind draws the edge. The dark side gets a thin one that the floor throws back.
  c = trace(c, mix(uInk, uBase, 0.8), smoothstep(-0.034, -0.018, b.skin));
  float facing = dot(normalize(q + 1e-4), normalize(vec2(0.8, -0.6)));
  float edge = smoothstep(-0.06, -0.034, b.skin) * smoothstep(-0.3, 0.25, facing + 0.3 * (hair - 0.5));
  c = trace(c, uPaper, edge);
  float rough = 0.012 * (grain(vec2(b.lap * 60.0, 1.0)) - 0.5);
  return ink(c, cover(b.skin + rough));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  float key = dot(n.xy, normalize(vec2(0.7, -0.7)));
  float hair = bristles(vec2(w.along * 2.0, w.side * 0.12), 2.0);
  bool dark = luma(uBase) < 0.2;
  vec3 c = mix(uBase, mix(uBase, uInk, 0.55), step(key + 0.3 * (hair - 0.5), -0.15));
  c = mix(c, mix(uTip, uPaper, 0.55), step(0.55 + 0.2 * (hair - 0.5), key) * (dark ? 0.6 : 1.0));
  c *= 0.92 + 0.16 * hair;
  return over(ink(c, cover(w.d)), ink(dark ? uPaper : uInk, cover(w.d - (dark ? 0.028 : 0.02))));
}

vec4 drawBack() {
  return vec4(0.0);
}

// A hard shadow, thrown toward the viewer.
vec4 drawShadow(vec2 q) {
  float d = length(q * vec2(1.05, 1.15) + vec2(0.12, 0.0)) + 0.1 * (grain(q * vec2(18.0, 3.0)) - 0.5);
  return ink(uInk, 1.0 - smoothstep(0.84, 0.88, d)) * 1.9;
}
`

/** Oil paint in the dark. One warm beam from behind lights the edge of the figure. */
const CHIAROSCURO = `
// The beam comes from the upper left, behind the figure.
const vec2 BEAM = vec2(-0.8, -0.6);

// How much of the beam reaches a place on the body: the edge that faces it, and nothing else.
float touched(vec2 at, vec4 form) {
  vec2 away = normalize(at - vec2(0.0, uCenter) + 1e-4);
  float thin = 1.0 - clamp(form.y * ${(1 / DEPTH).toFixed(4)}, 0.0, 1.0);
  return smoothstep(0.1, 0.72, thin) * smoothstep(-0.25, 0.85, dot(away, BEAM));
}

// Strokes of a flat brush that follow the form. Each one has a single color.
void stroke(inout vec3 c, inout float thick, vec2 p, float size, float seed, float share) {
  vec2 cell = floor(p / size);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = cell + vec2(float(i), float(j));
      float order = hash(id + seed + 21.0);

      if (order > share) {
        continue;
      }

      vec2 at = (id + 0.5 + (vec2(hash(id + seed), hash(id.yx + seed + 7.0)) - 0.5) * 0.9) * size;
      vec4 form = lookUp(at);
      float a = atan(form.w, form.z + 1e-4) + 1.5708 + (hash(id + 5.0) - 0.5) * 0.9;
      vec2 d = turned(-a) * (p - at) / size;
      d.y += (hash(id + 3.0) - 0.5) * 0.5 * d.x * d.x;
      float span = 0.95 + 0.4 * hash(id + seed + 5.0);
      float wide = 0.36 + 0.16 * hash(id + seed + 11.0);

      if (abs(d.x) > span * 1.1 || abs(d.y) > wide * 1.2) {
        continue;
      }

      float hair = 0.65 * grain(vec2(d.y * 11.0 + order * 60.0, d.x * 0.7 + seed));
      hair += 0.35 * grain(vec2(d.y * 26.0, d.x * 1.5));
      float worn = (1.0 - smoothstep(0.2, 0.6, hair)) * step(0.0, d.x);
      float soft = 1.3 / (uPx * size);
      float alpha = smoothstep(-soft, soft, min(span * (1.0 - 0.5 * worn) - abs(d.x), wide - abs(d.y)));
      float light = touched(at, form) + (order - 0.5) * 0.22;
      vec3 paint = mix(uInk * 0.62, uInk * 1.2, smoothstep(-0.2, 0.9, form.y + 0.3 * (order - 0.5)));
      paint = blend(paint, uBase, 0.8 * smoothstep(0.1, 0.6, light) + 0.2 * smoothstep(0.5, 0.7, light), 0.0);
      paint = mix(paint, uPaper, smoothstep(0.68, 1.0, light) * 0.85);
      paint *= 0.88 + 0.24 * hair;
      c = mix(c, paint, alpha * 0.96);
      float bank = smoothstep(wide * 0.5, wide, abs(d.y)) * sign(d.y);
      thick = mix(thick, (hair - 0.5) * 0.8 + bank * 0.5, alpha);
    }
  }
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  float d = e.d + (grain(vec2(e.q.x * 30.0, e.q.y * 9.0)) - 0.5) * 0.018;
  float hair = grain(e.q * vec2(58.0, 10.0));
  under = over(ink(uInk * 0.4, cover(d - 0.035, 0.02) * 0.8) * e.alpha, under);
  under.rgb *= 1.0 + 0.7 * exp(-max(e.far, 0.0) * 11.0) * e.alpha;
  vec2 u = e.q / max(e.extent, vec2(0.02));
  vec3 c = mix(uFelt, uBase * 0.72, smoothstep(-0.3, 1.2, dot(u, vec2(0.5, 0.6)) + 0.5 * (hair - 0.5)));
  return over(ink(c, cover(d)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec3 c = uInk * 0.8;
  float thick = 0.0;
  stroke(c, thick, b.at, 0.24, 1.0, 1.0);
  stroke(c, thick, b.at, 0.12, 40.0, 0.62);

  // A breath of the cold mist on the side that faces away.
  vec2 q = normalize(b.at - vec2(0.0, uCenter) + 1e-4);
  float cold = smoothstep(0.42, 0.95, 1.0 - b.z) * smoothstep(0.35, 1.0, dot(q, vec2(0.85, 0.35)));
  c = blend(c, uAccent, cold * 0.75, 0.3);
  c *= 1.0 + 0.16 * thick;
  float ragged = b.skin + 0.03 * (grain(vec2(b.lap * 46.0, 2.0)) - 0.5) + 0.012 * (grain(b.p * 40.0) - 0.5);
  return ink(clamp(c, 0.0, 1.0), cover(ragged));
}

// One stroke around the figure: thin where it starts, wide in the middle, and torn into petals.
vec4 sweep(vec2 v, float front) {
  vec2 p = turned(0.3) * (v - vec2(0.04, 0.18)) / vec2(1.3, 0.62);
  float a = atan(p.y, p.x);

  // From the back on the left, over the belly, to the upper right.
  float t = fract((2.75 - a) / TAU + 1.0) / 0.62;

  if (t > 1.0) {
    return vec4(0.0);
  }

  float away = (length(p) - 1.0 - 0.05 * sin(t * 9.0)) * mix(1.3, 0.62, abs(sin(a)));
  float width = 0.082 * pow(sin(3.14159 * pow(t, 0.8)), 0.7) + 0.004;
  float hair = grain(vec2(away * 150.0 / max(width * 12.0, 0.3), t * 7.0)) * 0.6;
  hair += grain(vec2(away * 260.0, t * 13.0 + 5.0)) * 0.4;
  float torn = smoothstep(0.5, 1.0, t);
  float alpha = cover(abs(away) - width) * smoothstep(torn * 0.75 - 0.2, torn * 0.75, hair);
  vec3 c = uGlow * (0.68 + 0.5 * hair) * mix(0.72, 1.08, smoothstep(width, -width, away));
  float behind = step(p.y, 0.0);
  return ink(c, alpha * smoothstep(0.0, 0.05, t)) * (front > 0.5 ? 1.0 - behind : behind);
}

vec4 drawFront(vec4 under) {
  vec4 paint = over(sweep(vAt, 1.0), under);

  // Petals on their way along the stroke.
  for (int i = 0; i < 11; i++) {
    float k = float(i);
    float t = fract(uTime * 0.05 + k / 11.0);
    float a = 0.95 - 2.3 * t;
    vec2 at = vec2(cos(a) * (1.12 + 0.24 * hash(vec2(k, 1.0))), sin(a) * (0.78 + 0.4 * hash(vec2(k, 2.0))));
    at = at * vec2(1.0, 1.05) + vec2(0.06, 0.05 * sin(uTime * 0.8 + k * 2.0) - 0.02);
    vec2 q = turned(k * 2.4 + uTime * (0.4 + 0.3 * hash(vec2(k, 3.0)))) * (vAt - at);
    float size = 0.032 + 0.022 * hash(vec2(k, 4.0));
    float leaf = length(q / vec2(1.0, 0.55 + 0.25 * sin(uTime + k))) - size * (1.0 - 0.28 * q.x / size);
    float shown = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.8, t);
    paint = over(ink(uGlow * (0.75 + 0.4 * step(0.0, q.y)), cover(leaf) * shown), paint);
  }

  return paint;
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  float hair = grain(vec2(w.along * 9.0, w.side * 4.0 + 7.0)) * 0.6 + grain(vec2(w.along * 5.0, w.side * 11.0)) * 0.4;
  float d = w.d + 0.012 * (hair - 0.5);
  float beam = smoothstep(0.1, 0.85, dot(n.xy, BEAM));
  vec3 c = mix(uBase * 0.72, uBase, smoothstep(-0.7, 0.3, lit)) * (0.86 + 0.28 * hair);
  c = mix(c, mix(uTip, uPaper, 0.4), beam * 0.75);
  vec4 paint = ink(uInk * 0.7, cover(d - 0.02));

  // The antenna is a street lamp: second brightest, and only at rest.
  if (uWire.x < uWire.y && luma(abs(uBase - uCoat)) < 0.05) {
    c = mix(uPaper, uCoat, smoothstep(0.0, 1.0, length(w.n))) * (0.92 + 0.12 * hair);
    paint = over(paint, ink(uCoat, 0.55 * exp(-max(w.d, 0.0) * 13.0) * smoothstep(0.34, 0.1, w.d)));
  }

  return over(ink(clamp(c, 0.0, 1.0), cover(d)), paint);
}

// Mist behind the figure takes on the color of the light.
vec4 drawBack() {
  vec2 q = vAt - vec2(0.0, uCenter);
  vec2 s = turned(0.7) * vAt;
  float brush = grain(vec2(s.x * 3.0, s.y * 26.0)) * 0.6 + grain(vec2(s.x * 7.0 + 4.0, s.y * 60.0)) * 0.4;
  float cloud = fbm(vAt * 1.5 + vec2(uTime * 0.05, 3.0));
  float beam = length(q - vec2(-0.62, -0.5)) + 0.4 * (cloud - 0.5) + 0.14 * (brush - 0.5);
  float mist = length(q * vec2(0.8, 0.95)) + 0.45 * (cloud - 0.5) + 0.16 * (brush - 0.5);
  float dense = smoothstep(1.24, 0.72, mist);
  vec3 c = mix(uAccent * 0.92, mix(uAccent, vec3(1.0), 0.3), smoothstep(1.1, 0.5, mist));
  c = blend(c, uCoat, smoothstep(0.9, 0.3, beam), 0.3);
  c = mix(c, uPaper, smoothstep(0.45, 0.1, beam) * 0.85) * (0.9 + 0.2 * brush);
  vec4 paint = ink(clamp(c, 0.0, 1.0), max(dense * 0.9, smoothstep(0.9, 0.35, beam)) * room(vAt));
  return over(sweep(vAt, 0.0), paint);
}

vec4 drawShadow(vec2 q) {
  float d = clamp(1.0 - length(q) + 0.12 * (fbm(q * vec2(5.0, 1.5)) - 0.5), 0.0, 1.0);
  return vec4(uInk * 0.6, 1.0) * smoothstep(0.0, 0.7, d) * 1.5;
}
`

/** Planes of wood, copper and wallpaper around a clockwork, lit by one lamp from the side. */
const CLOCKWORK = `
// Boards around the plate of the face, as on a wall with panels.
struct Board {
  float edge; // way to the closest seam
  float id;   // 0 for the plate of the face
  vec3 n;
  vec2 q;     // place on the board, with the first axis along it
};

Board board(vec2 q) {
  Board b;
  vec2 far = abs(q - vec2(-0.02, 0.0)) - vec2(0.6 * mix(1.0, uFace.y, 0.8), 0.335);
  float face = max(far.x, far.y);

  if (face < 0.0) {
    b.edge = -face;
    b.id = 0.0;
    b.n = normalize(vec3(-0.08, -0.06, 1.0));
    b.q = q;
    return b;
  }

  // Corners are mitered. Each side has a few boards.
  bool level = far.y > far.x;
  float side = level ? sign(q.y) : sign(q.x);
  float seed = (level ? 1.0 : 3.0) + step(0.0, side);
  float away = level ? far.y : far.x;
  float along = (level ? q.x : q.y) + away * (hash(vec2(seed, 2.0)) - 0.5) * 0.9;
  float size = level ? 0.62 : 0.5;
  float cell = along / size + 0.6 * hash(vec2(seed, 5.0));
  float middle = (floor(cell) + 0.5 - 0.6 * hash(vec2(seed, 5.0))) * size;
  float f = fract(cell);
  float strip = fract(away / 0.44);
  b.edge = min(min(face, abs(far.x - far.y) * 0.7071), min(f, 1.0 - f) * size);
  b.edge = min(b.edge, min(strip + step(away, 0.44), 1.0 - strip) * 0.44);
  b.id = seed * 10.0 + floor(cell) + 100.0 * floor(away / 0.44);
  vec2 way = level ? vec2(middle * 0.7, side * 0.75) : vec2(side * 0.8, middle * 0.7);
  way *= 1.0 + 0.5 * floor(away / 0.44);
  b.n = normalize(vec3(way + 0.3 * (vec2(hash(vec2(b.id, 1.0)), hash(vec2(b.id, 2.0))) - 0.5), 0.62));
  b.q = level ? q.yx : q;
  return b;
}

// A wheel with teeth. Returns the distance to its edge, negative on the metal.
float wheel(vec2 p, float r, float teeth, float a) {
  float far = length(p);
  float turn = atan(p.y, p.x) + a;
  float tooth = clamp(sin(turn * teeth) * 2.6, -1.0, 1.0) * r * 0.085;
  float d = far - r - tooth;
  float spoke = abs(sin(turn * 2.5)) * far - r * 0.1;
  float window = max(far - r * 0.7, max(r * 0.3 - far, -spoke));
  return max(d, max(-window, r * 0.12 - far));
}

// Paint a wheel. Its edges shine on the side of the lamp.
vec3 gear(vec3 c, vec2 p, float r, float teeth, float a, vec3 tint, vec3 shine, float rim) {
  float full = cover(wheel(p, r, teeth, a));
  float inner = cover(wheel(p + vec2(0.8, 0.6) * rim, r, teeth, a));
  return mix(mix(c, tint, full), shine, full * (1.0 - inner));
}

vec3 metal(vec3 c, float light) {
  return light > 0.62 ? mix(c, uPaper, 0.62) : light > 0.2 ? c : light > -0.2 ? c * 0.62 : c * 0.34;
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // The wallpaper is pale, so even a closed eye needs a clear rim.
  under = over(ink(uInk, cover(e.d - 0.04 * max(rimmed(e), 0.65))) * e.alpha, under);
  under = over(ink(uBase * 1.2, cover(abs(e.d - 0.033) - 0.006)) * e.alpha * 0.8 * opened(e), under);
  vec2 u = e.q / max(e.extent, vec2(0.02));
  vec3 c = u.x * 0.8 + u.y * 0.45 > 0.28 ? mix(uFelt, uAccent, 0.72) : uFelt;
  return over(ink(c, cover(e.d)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uCenter);
  vec2 v = wrapped(b) - vec2(0.0, uFace.x - uCenter);
  float px = pixel(v);
  Board wall = board(v);
  float chance = hash(vec2(wall.id, 4.0));

  // A brass lamp on the left. Every board is either in its light or not.
  float key = dot(wall.n, normalize(vec3(-0.8, -0.42, 0.42)));
  vec3 c;

  if (wall.id < 0.5) {
    // Old wallpaper with a pattern of leaves.
    vec2 g = vec2(q.x / 0.17, q.y / 0.2);
    g.x += 0.5 * mod(floor(g.y), 2.0);
    vec2 f = fract(g) - 0.5;
    float leaf = length(vec2(abs(f.x) - 0.16, f.y - 0.1) * vec2(1.0, 0.7)) - 0.11;
    leaf = min(leaf, length((f - vec2(0.0, -0.17)) * vec2(1.5, 1.0)) - 0.17);
    c = mix(uAccent, uAccent * 0.8, cover(leaf * 0.18) * detail(0.09));
    c = q.x * 0.9 + q.y < -0.16 ? mix(c, uPaper, 0.5) : c;
  } else {
    // Wood with a wide grain, or copper without any.
    bool copper = chance > 0.72;
    float vein = sin(wall.q.y * 40.0 + 6.0 * fbm(vec2(wall.q.x * 1.2, wall.q.y * 5.0) + chance * 20.0));
    vec3 wood = mix(uBase, uInk, 0.12 + 0.3 * chance) * (vein > 0.55 ? 0.78 : vein < -0.75 ? 1.14 : 1.0);
    c = copper ? mix(uBase, uTip, 0.4) : wood;
    c = key > 0.62 ? mix(c, uPaper, 0.36) : key > 0.22 ? c * 1.08 : key > -0.25 ? c * 0.58 : c * 0.34;
  }

  // A round hole at the lower right shows the wheels.
  vec2 hole = b.at - vec2(0.46, 0.52);
  float rim = length(hole) - 0.265;

  if (rim > 0.05) {
    // Every edge has one highlight, on the side of the lamp.
    float w = wall.id < 0.5 ? 0.024 : 0.013;
    vec3 shine = wall.id < 0.5 ? mix(uAccent, uPaper, 0.75) : mix(c, uPaper, key > 0.0 ? 0.66 : 0.2);
    shine = mix(c, shine, smoothstep(0.1, 0.45, b.z));
    c = mix(c, shine, within(wall.edge - w - 0.013, px));
    c = mix(c, uInk, within(wall.edge - w, px));
  }

  if (rim < 0.0) {
    c = uInk * (rim > -0.05 && dot(hole, vec2(-0.7, -0.6)) > 0.0 ? 0.35 : 0.7);
    float t = uTime * 0.35;
    c = gear(c, hole - vec2(0.1, -0.13), 0.15, 13.0, -t * 1.1, uInk * 1.9, uAccent * 0.7, 0.0154);
    c = gear(c, hole - vec2(0.13, 0.13), 0.12, 10.0, t * 1.35 + 0.2, uBase * 0.8, uAccent, 0.011);
    vec2 front = hole - vec2(-0.09, 0.03);
    c = mix(c, uInk * 0.4, 0.7 * cover(wheel(front, 0.17, 14.0, t) - 0.02, 0.02));
    c = gear(c, front, 0.17, 14.0, t, uAccent * 0.86, uPaper, 0.011);
  }

  // The brass ring around the hole, with bolts.
  float ring = abs(rim - 0.022) - 0.026;
  float light = dot(normalize(hole + 1e-4), vec2(-0.8, -0.6)) * sign(rim - 0.022);
  float bolt = abs(fract(atan(hole.y, hole.x) / TAU * 8.0) - 0.5) * TAU / 8.0 * length(hole);
  c = mix(c, uInk, cover(ring - 0.014));
  c = mix(c, metal(uAccent, light), cover(ring));
  c = mix(c, uInk * 1.4, cover(length(vec2(bolt, rim - 0.022)) - 0.013));

  // Red vine climbs from below on the lit side.
  float stem = q.x + 0.66 - 0.12 * sin(q.y * 5.0 + 0.6) - 0.1 * q.y;
  float grows = step(-0.12, q.y);
  c = mix(c, uGlow * 0.55, cover(abs(stem) - 0.012) * grows);

  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float y = 0.86 - k * 0.115;
    float x = -0.66 + 0.12 * sin(y * 5.0 + 0.6) + 0.1 * y;
    float turn = mod(k, 2.0) * 2.0 - 1.0;
    vec2 p = turned(-turn * 0.6) * (q - vec2(x + turn * 0.062, y - 0.02));
    float leaf = length(vec2(p.x, p.y * (1.3 + 0.3 * sign(p.y)))) - 0.052 * (1.0 - 0.04 * k);
    c = mix(c, uGlow * (p.y * turn > 0.0 ? 0.68 : 1.08), cover(leaf));
  }

  c *= mix(0.7, 1.0, smoothstep(0.0, 0.2, b.z));
  c = trace(c, uBase * 0.85, smoothstep(-0.026, -0.014, b.skin));
  return ink(clamp(c, 0.0, 1.0), cover(b.skin));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  float key = dot(n.xy, normalize(vec2(-0.8, -0.6)));
  bool rod = uWire.x > uWire.y;
  vec3 c = metal(uBase, key + 0.25);
  c = rod && abs(fract(w.along / 0.16 + 0.2) - 0.5) < 0.08 ? metal(mix(uBase, uInk, 0.35), key + 0.25) : c;
  return over(ink(max(c, uBase * 0.56), cover(w.d)), ink(uInk, cover(w.d - 0.018)));
}

vec4 drawBack() {
  return vec4(0.0);
}

vec4 drawShadow(vec2 q) {
  float d = length(q - vec2(0.08, 0.0));
  return ink(uInk, 1.0 - smoothstep(0.74, 0.98, d)) * 1.5;
}
`

/** A small figure of coarse clay between huge things from a desk, photographed from up close. */
const PUPPET = `
// Coarse and matte: pits, lumps and the marks of a thumb.
vec3 clay(vec3 c, vec2 p, vec3 n, float blur) {
  vec2 slope = 0.5 * (vec2(fbm(p * 4.5 + 2.0), fbm(p * 4.5 + 50.0)) - 0.5);
  slope += 0.35 * (vec2(grain(p * 38.0), grain(p * 38.0 + 20.0)) - 0.5) * blur;
  n = normalize(n - vec3(slope, 0.0));
  float light = dot(n, normalize(vec3(-0.72, -0.5, 0.62)));
  float pits = smoothstep(0.7, 0.86, grain(p * 27.0 + 7.0)) * blur;
  c *= mix(0.42, 1.06, smoothstep(-0.55, 0.75, light)) * (1.0 - 0.22 * pits);
  return c * (0.94 + 0.12 * grain(p * 64.0));
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  Eye s = eye(b.p - vec2(0.02, 0.028), e.side < 0.0 ? 0 : 1);
  under = over(ink(uDeep * 0.6, cover(s.d - 0.01, 0.03) * 0.6) * e.alpha, under);
  float r = max(min(e.extent.x, e.extent.y), 0.01);
  vec2 u = e.q / max(e.extent, vec2(0.02));
  float dome = clamp(-e.d / r, 0.0, 1.0);
  vec3 n = normalize(vec3(u * pow(1.0 - dome, 1.4) * 0.9, 0.8));
  vec3 c = clay(uFelt * 1.08, e.q * 1.4 + e.side, n, 0.7);
  return over(ink(min(c, 1.0), cover(e.d + 0.01 * (grain(e.q * 17.0) - 0.5))) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec3 c = clay(uBase, b.at, b.n, 1.0);
  float edge = 1.0 - b.z;

  // Warm light from the left, cold light from the right.
  vec2 way = normalize(b.at - vec2(0.0, uCenter) + 1e-4);
  c = mix(c, uGlow, 0.42 * smoothstep(0.35, 0.95, edge) * smoothstep(0.1, 0.9, dot(way, vec2(-0.86, -0.5))));
  float cold = smoothstep(0.5, 0.95, edge) * smoothstep(0.25, 0.9, dot(way, vec2(0.98, -0.1)));
  c = blend(c, uAccent, 0.8 * cold, 0.25);

  // Marks of a thumb.
  vec2 t = turned(0.5) * (b.at - vec2(0.46, uCenter - 0.52)) / vec2(0.17, 0.12);
  vec2 u = turned(-0.7) * (b.at - vec2(-0.6, uCenter + 0.45)) / vec2(0.15, 0.11);
  t = dot(t, t) < dot(u, u) ? t : u;
  float dent = smoothstep(1.0, 0.72, length(t));
  c *= 1.0 + dent * (0.16 * clamp(t.x + t.y, -1.0, 1.0) - 0.05);
  float d = b.skin + 0.022 * (grain(vec2(b.lap * 34.0, 1.0)) - 0.5);
  return ink(clamp(c, 0.0, 1.0), cover(d));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  vec3 c = clay(uBase * 1.04, vAt * 1.2, n, 0.6);
  float d = w.d + 0.012 * (grain(vec2(w.along * 11.0, w.side)) - 0.5);
  return over(ink(clamp(c, 0.0, 1.0), cover(d)), ink(uDeep * 0.7, cover(d - 0.014, 0.012) * 0.7));
}

// Threads of a ball of wool that change direction from patch to patch.
vec3 wool(vec2 p, float r) {
  vec2 q = p / r;
  float z = sqrt(max(1.0 - dot(q, q), 0.0));
  vec3 way = vec3(q, z);
  float best = -1.0;
  vec3 axis = vec3(0.0);

  for (int i = 0; i < 6; i++) {
    float k = float(i);
    vec3 a = normalize(vec3(sin(k * 2.4), cos(k * 1.9 + 1.0), 0.35 + 0.6 * hash(vec2(k, 2.0))));
    float near = dot(way, a);

    if (near > best) {
      best = near;
      axis = vec3(-a.y, a.x, 0.2 * sin(k));
    }
  }

  float t = dot(way, normalize(axis)) * 15.0;
  float f = fract(t) * 2.0 - 1.0;
  float light = dot(way, normalize(vec3(-0.6, -0.5, 0.6)));
  vec3 c = uAccent * mix(0.45, 1.22, smoothstep(-0.5, 0.9, light));
  c *= 0.62 + 0.42 * sqrt(max(1.0 - f * f, 0.0));
  return c * (0.88 + 0.24 * sin(p.x * 90.0 + p.y * 40.0) * 0.4 + 0.1);
}

// Things behind the figure are out of focus.
vec4 drawBack() {
  vec4 paint = vec4(0.0);
  float soft = 0.022;

  // The screen that everyone watches hangs above the middle.
  vec2 s = vAt - vec2(0.0, uTop - 0.3);
  float screen = box(s, vec2(0.86, 0.46), 0.07);
  paint = ink(uAccent, 0.34 * smoothstep(0.34, 0.0, screen) * room(vAt));
  paint = over(ink(uAccent * 0.26, cover(screen, 0.05)), paint);
  float show = box(s, vec2(0.79, 0.39), 0.04);
  float lamp = smoothstep(0.75, -0.2, length(s * vec2(0.9, 1.3) + vec2(0.1, 0.12)));
  vec3 picture = mix(uAccent * 0.85, mix(uAccent, vec3(1.0), 0.72), lamp);
  paint = over(ink(picture, cover(show, 0.045)), paint);

  // A pencil as tall as a tree.
  vec2 foot = vec2(-1.22, 0.98);
  vec2 way = normalize(vec2(0.13, -1.0));
  vec2 p = vec2(dot(vAt - foot, vec2(-way.y, way.x)), dot(vAt - foot, way));
  float shaft = max(abs(p.x) - 0.115, max(-p.y, p.y - 1.72));
  float tip = max(max(abs(p.x) - 0.115 * (2.05 - p.y) / 0.33, 1.72 - p.y), p.y - 2.05);
  float face = p.x < -0.042 ? 1.12 : p.x < 0.046 ? 0.94 : 0.66;
  vec3 wood = p.y > 1.94 ? uDeep * 0.55 : mix(uPaper, uGlow, 0.35) * (p.x < 0.0 ? 1.0 : 0.82);
  paint = over(ink(p.y < 0.2 ? uAccent * face : uGlow * face, cover(shaft, soft)), paint);
  paint = over(ink(wood, cover(tip, soft)), paint);

  // A ball of wool, larger than the figure would like.
  vec2 w = vAt - vec2(0.97, 0.5);
  float ball = length(w) - 0.47;
  vec4 thing = ink(wool(w, 0.48), cover(ball, soft));
  float end = abs(vAt.y - 0.94 - 0.03 * sin(vAt.x * 9.0)) - 0.017;
  paint = over(ink(uAccent, cover(max(end, max(0.4 - vAt.x, vAt.x - 1.3)), 0.012)), paint);
  return over(thing, paint);
}

// The green cloth on the table.
vec4 drawShadow(vec2 q) {
  float d = clamp(1.0 - length(q), 0.0, 1.0);
  return vec4(uDeep * 0.5, 1.0) * d * d * (3.0 - 2.0 * d) * 1.5;
}
`

/** A city at night behind thin arcs of gold. */
const FILIGREE = `
const vec3 GRIP = vec3(0.827, 0.38, 0.039);

vec4 paintEye(Body b, Eye e, vec4 under) {
  // Lit windows with a thin frame.
  float open = opened(e);
  under = over(ink(uInk * 0.5, cover(e.d - 0.05 * rimmed(e))) * e.alpha, under);
  under = over(ink(uAccent, cover(abs(e.d - 0.034) - 0.007)) * e.alpha * open, under);
  vec2 u = e.q / max(e.extent, vec2(0.02));
  vec3 c = mix(uFelt, uAccent, 0.75 * smoothstep(-0.5, 1.2, u.y));
  float bars = min(abs(e.q.x), abs(e.q.y + e.extent.y * 0.3)) - 0.006;
  c = mix(c, uInk, cover(bars) * open * 0.55);
  return over(ink(c, cover(e.d)) * e.alpha, under);
}

// One row of houses with steps on their roofs. Returns the height above the ground line.
float houses(float x, float k, out float cell, out float inside) {
  float wide = 0.2 + 0.05 * k;
  cell = floor(x / wide + 0.37 * k);
  inside = (fract(x / wide + 0.37 * k) - 0.5) * wide;
  float tall = 0.1 + 0.34 * hash(vec2(cell, k + 2.0));
  float ledge = floor(max(wide * 0.5 - abs(inside), 0.0) / (wide * 0.13));
  float spire = hash(vec2(cell, k + 9.0)) > 0.55 ? 0.13 * step(abs(inside), 0.008) : 0.0;
  return tall + min(ledge, 3.0) * 0.045 + spire;
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uCenter);
  float wash = fbm(turned(0.6) * q * vec2(2.0, 9.0) + 3.0);

  // Ink green above, held by dark red below.
  float low = smoothstep(-0.15, 0.95, q.y + 0.35 * (wash - 0.5));
  vec3 dusk = uBase * min(1.0, 0.3 / max(luma(uBase), 0.01));
  vec3 night = mix(dusk * 1.15, dusk * 0.5, smoothstep(0.5, -0.5, lit));
  vec3 c = blend(night, uInk, low, 0.3);
  c *= 0.86 + 0.3 * wash;

  // Railings: arcs that spread from one point, between two bows.
  vec2 f = b.at - vec2(0.0, uFace.x + 0.34);
  float r = length(f);
  float a = atan(f.x, -f.y);
  float w = 0.0058;
  float bend = a + 0.55 * sin((r - 0.34) * 4.2) * sign(a);
  float ray = abs(fract(bend / 0.262 + 0.5) - 0.5) * 0.262 * r;
  float upper = step(abs(a), 1.75) * step(0.62, r);
  float gold = line(ray, w) * upper * step(r, 1.02);
  gold = max(gold, max(line(r - 0.62, w), line(r - 0.585, w * 0.7)) * step(abs(a), 1.75));
  gold = max(gold, line(r - 1.02, w * 1.2) * step(abs(a), 1.75));
  float bow = abs(fract(a / 0.262 + 0.5) - 0.5) * 0.262;
  gold = max(gold, line(length(vec2(bow * r, r - 1.02)) - 0.066, w) * step(1.02, r) * step(abs(a), 1.7));
  gold *= smoothstep(1.4, 1.0, abs(a) + 0.4 * step(1.2, abs(a)));

  // Three rows of houses. Air between them keeps their outlines apart.
  float base = 0.72;

  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float cell;
    float inside;
    float tall = houses(q.x * (1.0 + 0.3 * b.z) + k * 0.13, k, cell, inside);
    float roof = base + k * 0.1 - tall * (1.0 - 0.16 * k);
    float d = roof - q.y;
    vec3 wall = i == 0 ? dusk * 0.5 : i == 1 ? uInk * 0.8 : uInk * 0.5;
    c = blend(c, i == 0 ? dusk * 0.9 : i == 1 ? uInk * 1.2 : uInk * 0.9, 0.7 * smoothstep(0.1, 0.0, d), 0.1);
    gold *= smoothstep(-0.004, 0.004, d);
    c = mix(c, wall, cover(d * 0.8));
    vec2 pane = vec2(inside, q.y - roof) / (vec2(0.036, 0.05) * max(1.0, 88.0 / uPx));
    float light = hash(vec2(floor(pane.x) + cell * 7.0, floor(pane.y) + k * 40.0));
    pane = abs(fract(pane) - 0.5);
    float window = step(pane.x, 0.26) * step(pane.y, 0.3) * step(0.72, light) * step(d, -0.03);
    c = mix(c, mix(uAccent, uPaper, 0.3) * (0.62 + 0.38 * light), window);
  }

  vec3 leaf = uAccent * (0.5 + 0.5 * smoothstep(-0.4, 0.9, lit + 0.3 * sin(q.x * 8.0 - q.y * 5.0)));
  c = trace(c, leaf, gold);

  // A thin edge of gold where the sky is, and hardly any at the foot.
  float edge = cover(abs(b.skin + 0.02) - 0.0075) * mix(0.36, 1.0, smoothstep(0.55, -0.35, q.y));
  c = trace(c, uAccent, edge);
  float near = smoothstep(0.55, 0.0, length(q - vec2(0.02, uTop - uCenter)));
  c = mix(c, uGlow, 0.28 * near * smoothstep(0.3, 0.9, 1.0 - b.z));
  return ink(clamp(c, 0.0, 1.0), cover(b.skin));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  // The blade is the only thing that glows. Other signs are cast in flat color.
  bool blade = luma(abs(uBase - uGlow)) < 0.06 && uBase.g > uBase.r;
  float edge = cover(w.d);

  if (!blade) {
    vec3 c = mix(uBase * 0.66, uBase, smoothstep(-0.5, 0.3, lit));
    c = mix(c, mix(uBase, uPaper, 0.5), smoothstep(0.6, 0.9, lit));
    return over(ink(c, edge), ink(uInk * 0.7, cover(w.d - 0.018)));
  }

  vec3 c = mix(uGlow, vec3(1.0), 0.72 * smoothstep(0.75, 0.0, abs(length(w.n))));
  vec4 light = ink(uGlow, 0.5 * exp(-max(w.d, 0.0) * 13.0) * smoothstep(0.36, 0.12, w.d));
  light = over(ink(uInk * 0.55, cover(w.d - 0.016) * 0.75), light);

  // Orange grips at its foot.
  float grip = uWire.w * step(uWire.y, uWire.x) * step(w.along, 0.2);
  c = mix(c, uInk * 0.8, grip);
  c = mix(c, GRIP, grip * step(abs(fract(w.along / 0.07) - 0.5), 0.24));
  return over(ink(c, edge), light);
}

vec4 drawBack() {
  return vec4(0.0);
}

vec4 drawShadow(vec2 q) {
  float d = clamp(1.0 - length(q), 0.0, 1.0);
  return vec4(uInk * 0.45, 1.0) * d * d * (3.0 - 2.0 * d) * 1.5;
}
`

/** Small stages with a light of their own, each in four colors. */
const TABLEAU = `
#define BACK

uniform vec4 uFrame;
uniform vec4 uPom;
uniform vec4 uFace; // height of the middle, reach to the side and up, scale of the eyes
${TOOLS}
${ROOM}
// Distance to a rectangle with round corners.
float box(vec2 p, vec2 size, float r) {
  vec2 d = abs(p) - size + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

// Size of a pixel on a surface that turns away from the viewer.
float pixel(vec2 q) {
  return 0.5 * (length(dFdx(q)) + length(dFdy(q)));
}

// Share of such a pixel inside an edge.
float within(float d, float size) {
  return clamp(0.5 - d / max(size, 1e-4), 0.0, 1.0);
}

// Mixing two colors of a palette gives a third one that is not in it. This keeps to the hue of the
// stronger color and only mixes their lightness. A soft change passes through gray.
vec3 blend(vec3 a, vec3 b, float t, float soft) {
  float l = mix(luma(a), luma(b), t);
  vec3 c = t < 0.5 ? a : b;
  c *= l / max(luma(c), 0.02);
  return mix(vec3(l), c, smoothstep(0.0, max(soft, 1e-3), abs(t - 0.5)));
}

// A thin line keeps its own hue, even where it covers little of a pixel.
vec3 trace(vec3 c, vec3 thread, float t) {
  float l = mix(luma(c), luma(thread), t);
  return t < 0.22 ? c : thread * l / max(luma(thread), 0.02);
}

// How far an eye is open, from 0 to 1.
float opened(Eye e) {
  return smoothstep(0.4, 1.0, e.extent.y / max(e.extent.x, 0.01));
}

// Share of the width of a rim. A full one around a closed eye would look like a frown.
float rimmed(Eye e) {
  return mix(0.32, 1.0, opened(e));
}

// A line around a distance of 0. It gets paler instead of thinner than a pixel.
float line(float d, float width) {
  float w = max(width, 0.5 / uPx);
  return cover(abs(d) - w) * width / w;
}

#if defined(MARBLE)
${MARBLE}
#elif defined(BOILER)
#define FRONT
${BOILER}
#elif defined(PANELS)
${PANELS}
#elif defined(CHISELED)
${CHISELED}
#elif defined(CHIAROSCURO)
#define FRONT
${CHIAROSCURO}
#elif defined(CLOCKWORK)
${CLOCKWORK}
#elif defined(PUPPET)
${PUPPET}
#elif defined(FILIGREE)
${FILIGREE}
#elif defined(SCRAPYARD)
${PEN}${SCRAPYARD}
#elif defined(ALTAR)
#define FRONT
${PEN}${ALTAR}
#elif defined(CRYPT)
uniform vec4 uMark;
${PEN}${CRYPT}
#elif defined(BACKBEAT)
#define FRONT
${PEN}${BACKBEAT}
#elif defined(RICEPAPER)
${PEN}${RICEPAPER}
#elif defined(MARGINALIA)
${PEN}${MARGINALIA}
#elif defined(HEIST)
${PEN}${HEIST}
#elif defined(HARBOR)
${HARBOR}
#elif defined(FOGBOUND)
${FOGBOUND}
#elif defined(ATTIC)
uniform vec4 uMark;
${PEN}${ATTIC}
#elif defined(STARSHIP)
#define FRONT
${PEN}${STARSHIP}
#elif defined(MIRAGE)
${PEN}${MIRAGE}
#elif defined(GLADE)
${GLADE}
#elif defined(BELFRY)
${PEN}${BELFRY}
#elif defined(PENROSE)
${PENROSE}
#elif defined(LOOKOUT)
${LOOKOUT}
#elif defined(MEADOW)
#define FRONT
${MEADOW}
#elif defined(MATINEE)
#define FRONT
${PEN}${MATINEE}
#elif defined(BRAZIER)
#define FRONT
${PEN}${BRAZIER}
#elif defined(ASTROLABE)
${PEN}${ASTROLABE}
#endif

vec4 drawBody() {
  Body b = body(vAt);
  vec4 paint = vec4(0.0);

  if (b.skin < 0.3) {
    paint = paintBody(b, dot(b.n, uLight));

    for (int i = 0; i < 2; i++) {
      Eye e = eye(b.p, i);

      if (e.alpha > 0.01) {
        paint = paintEye(b, e, paint);
      }
    }

    paint.rgb *= min(uDim, 1.0);
  }

#ifdef FRONT
  paint = drawFront(paint);
#endif
  return paint;
}

vec4 drawWire() {
  Wire w = wire(vAt);
  vec3 n = wireNormal(w);
  return paintWire(w, n, dot(n, uLight));
}
`

export { TABLEAU }
