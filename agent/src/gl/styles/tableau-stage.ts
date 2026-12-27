/**
 * Marble on a floating building. Its watercourse climbs, falls and closes, which only works from here.
 *
 * Every block is seen along the diagonal of a cube: x runs to the lower right, y to the lower left
 * and z up, all in the same length. A ray through the picture is `(x + t, y + t, t)`.
 */
const PENROSE = `
const vec3 DUSK = vec3(0.494, 0.482, 0.78);

// The three values of a block: a lit top, a side in its own color, and one that lies in dusk.
struct Stone {
  vec3 top;
  vec3 left;
  vec3 right;
};

Stone hew(vec3 c) {
  return Stone(mix(c, uPaper, 0.46), c, DUSK * 0.8);
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  return over(ink(uFelt, cover(e.d - 0.008)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  Stone s = Stone(mix(uBase, vec3(1.0), 0.6), mix(uBase, DUSK, 0.13), mix(uBase, DUSK, 0.46));
  float side = cut(b.n.x - 0.3 * b.n.y - 0.42);
  float top = cut(-0.5 - b.n.y - 0.12 * b.n.x);
  vec3 c = mix(mix(s.left, s.right, side), s.top, top);

  // A plain band in the color of the building.
  float band = abs(q.y - 0.6 + 0.16 * q.x * q.x) - 0.055;
  Stone p = hew(uAccent);
  c = mix(c, mix(p.left, p.right, side), cover(band));
  return ink(c, cover(b.skin));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  vec3 shade = luma(uBase) > 0.8 ? mix(uBase, DUSK, 0.42) : uBase * 0.78;
  vec3 c = mix(uBase, shade, cover(0.3 - n.x - 0.6 * n.y));
  c = mix(c, mix(uBase, vec3(1.0), 0.45), cover(n.y + 0.45 + 0.4 * n.x));
  return over(ink(c, cover(w.d)), ink(uInk, cover(w.d - 0.036)));
}

// Where a ray meets the floor of a block, from the place of that floor's middle.
vec2 plan(vec2 q) {
  return vec2(q.y + q.x * 0.57735, q.y - q.x * 0.57735);
}

// A block over the middle of its floor.
vec4 block(vec4 under, vec2 q, vec3 size, Stone s) {
  vec3 from = vec3(plan(q), 0.0);
  vec3 a = vec3(-0.5 * size.xy, 0.0) - from;
  vec3 b = vec3(0.5 * size.xy, size.z) - from;
  float sides = min(b.x, b.y);
  float t = min(sides, b.z);
  vec3 c = mix(s.right, s.left, cover((b.y - b.x) * 0.866));
  c = mix(c, s.top, cover((b.z - sides) * 0.866));
  return over(ink(c, cover((max(max(a.x, a.y), a.z) - t) * 0.866)), under);
}

// An opening with a round top, from the middle of its sill.
float vault(vec2 p, float wide, float high) {
  return min(max(abs(p.x) - wide, max(-p.y, p.y - high)), max(length(p - vec2(0.0, high)) - wide, -p.y)) * 0.85;
}

// The same opening in a wall that has a depth.
vec4 opening(vec4 under, vec2 p, float wide, float high, float depth, vec3 inner, vec3 beyond) {
  float d = vault(p, wide, high);
  vec4 paint = over(ink(inner, cover(d)), under);
  return over(ink(beyond, cover(max(d, vault(p - depth, wide, high)))), paint);
}

// Water in a channel or down a wall. It runs along x, and light runs with it.
vec3 water(vec2 p, float pace) {
  float row = floor(p.y * 26.0);
  float dash = abs(fract(p.x * 0.9 - uTime * pace + 0.37 * row) - 0.5) - 0.17 - 0.1 * hash(vec2(row, 3.0));
  float thin = abs(fract(p.y * 26.0) - 0.5) - 0.26;
  return mix(uGlow, mix(uGlow, uPaper, 0.62), cover(max(dash, thin / 26.0)));
}

float pill(vec2 q, float reach, float wide) {
  return length(vec2(max(abs(q.x) - reach, 0.0), q.y)) - wide;
}

float cloud(vec2 q, float size) {
  q /= size;
  float d = min(pill(q, 0.62, 0.15), pill(q - vec2(-0.1, -0.19), 0.3, 0.16));
  return min(d, pill(q - vec2(0.26, -0.1), 0.24, 0.14)) * size;
}

// The outline of a cube that is seen along its diagonal, with round corners.
float hexagon(vec2 q, float size) {
  q = abs(q);
  q -= 2.0 * min(dot(vec2(0.5, -0.866), q), 0.0) * vec2(0.5, -0.866);
  q -= vec2(size, clamp(q.y, -0.57735 * size, 0.57735 * size));
  return length(q) * sign(q.x);
}

vec4 drawBack() {
  vec2 v = vAt;
  float air = hexagon(v - vec2(0.0, 0.04), 1.44) - 0.12;
  vec3 sky = mix(DUSK, mix(DUSK, uPaper, 0.66), smoothstep(-1.5, 1.4, v.y));
  sky = mix(sky, mix(sky, uPaper, 0.24), cover(length(v - vec2(0.5, -0.66)) - 0.84));
  vec4 paint = ink(sky, cover(air));

  float drift = 0.05 * sin(uTime * 0.22);
  paint = over(ink(mix(DUSK, uPaper, 0.44), cover(max(cloud(v - vec2(1.2 - drift, 0.5), 0.6), air))), paint);

  Stone rose = hew(uAccent);
  Stone sea = hew(uGlow);
  Stone marble = Stone(mix(uPaper, vec3(1.0), 0.3), mix(uPaper, DUSK, 0.26), mix(uPaper, DUSK, 0.58));
  vec3 deep = mix(DUSK, uInk, 0.96);
  vec2 foot = vec2(-1.42, 1.28);
  vec2 corner = vec2(1.178, -0.22);

  // The lower course leaves the foot of the tower and disappears behind the figure.
  vec2 q = v - (corner + vec2(-2.013, 1.1625));
  paint = block(paint, q - vec2(0.0, 0.22), vec3(0.3, 1.65, 0.22), rose);
  vec2 p = plan(q);
  paint = over(ink(water(vec2(-p.y, p.x), 0.22), cover(max(abs(p.x) - 0.075, abs(p.y) - 0.7) * 0.866)), paint);

  // The tower, with water down the wall that lies in dusk.
  paint = block(paint, v - foot - vec2(0.0, 0.66), vec3(0.2, 0.2, 0.46), sea);
  q = v - foot - vec2(0.0, 0.22);
  paint = block(paint, q, vec3(0.3, 0.3, 3.22), rose);
  p = plan(q);
  float rise = 0.15 - p.y;
  vec2 wall = vec2(p.x + rise, rise);

  for (int i = 0; i < 3; i++) {
    paint = opening(paint, wall - vec2(0.0, 0.62 + 0.86 * float(i)), 0.052, 0.16, -0.05, mix(uAccent, uInk, 0.4), deep);
  }

  rise = 0.15 - p.x;
  float fall = max(abs(p.y + rise) - 0.075, max(0.2 - rise, rise - 3.16));
  paint = over(ink(water(vec2(-rise, p.y + rise), 0.55), cover(fall * 0.866)), paint);

  // The upper course is level, and still it ends where the lower one does.
  q = v - vec2(-0.121, -0.97);
  paint = block(paint, q - vec2(0.0, 0.22), vec3(3.3, 0.3, 0.22), rose);
  p = plan(q);
  paint = over(ink(water(vec2(-p.x, p.y), 0.22), cover(max(abs(p.y) - 0.075, abs(p.x) - 1.575) * 0.866)), paint);

  // A gate with a dome stands over it.
  vec2 gate = v - vec2(0.72, -0.485);
  paint = block(paint, gate, vec3(0.32, 0.36, 0.4), marble);
  p = plan(gate);
  rise = 0.16 - p.x;
  paint = opening(paint, vec2(-p.y - rise, rise), 0.09, 0.18, 0.06, marble.left, deep);
  rise = 0.18 - p.y;
  paint = opening(paint, vec2(p.x + rise, rise), 0.045, 0.2, 0.04, marble.right, deep);
  paint = block(paint, gate + vec2(0.0, 0.4), vec3(0.4, 0.44, 0.05), marble);
  vec2 d = gate + vec2(0.0, 0.46);
  float dome = d.y > 0.0 ? length(d * vec2(1.0, 1.732)) - 0.2 : length(d) - 0.2;
  vec3 c = mix(sea.left, sea.right, cover(0.045 - d.x + 0.1 * d.y));
  c = mix(c, sea.top, cover(length((d - vec2(-0.06, -0.12)) * vec2(0.85, 1.3)) - 0.085));
  paint = over(ink(c, cover(dome)), paint);
  float pole = max(abs(d.x) - 0.011, max(-0.52 - d.y, d.y + 0.18));
  float wind = 0.018 * sin(d.x * 16.0 - uTime * 2.6) * smoothstep(0.0, 0.1, d.x);
  float flag = max(max(-d.x, d.x - 0.25), abs(d.y + 0.44 - wind) - 0.075 * (1.0 - d.x / 0.32));
  paint = over(ink(uAccent, cover(flag)), over(ink(marble.right, cover(pole)), paint));

  // The other half of the lower course closes the loop.
  q = v - (corner + vec2(-0.5846, 0.3375));
  paint = block(paint, q - vec2(0.0, 0.22), vec3(0.3, 1.65, 0.22), rose);
  p = plan(q);
  paint = over(ink(water(vec2(-p.y, p.x), 0.22), cover(max(abs(p.x) - 0.075, max(p.y - 0.825, -0.75 - p.y)) * 0.866)), paint);

  // Stairs lead from the terrace to that corner. The highest step is the farthest.
  vec2 landing = corner + vec2(0.312, 0.18);
  paint = block(paint, v - landing - vec2(0.0, 1.74), vec3(0.42, 0.3, 1.74), rose);
  p = plan(v - landing - vec2(0.0, 1.74));
  rise = 0.21 - p.x;

  for (int i = 0; i < 2; i++) {
    paint = opening(paint, vec2(-p.y - rise, rise - 0.44 - 0.62 * float(i)), 0.075, 0.24, 0.07, mix(uAccent, DUSK, 0.2), deep);
  }

  for (int i = 1; i < 7; i++) {
    float k = float(i);
    paint = block(paint, v - landing - vec2(-0.104 * k, 0.06 * k + 0.97), vec3(0.3, 0.14, 0.97 - 0.13 * k), rose);
  }

  // The terrace on its vaults.
  q = v - vec2(0.0, 1.79);
  paint = block(paint, q, vec3(0.96, 0.96, 0.5), sea);
  p = plan(q);

  for (int i = 0; i < 3; i++) {
    float at = -0.31 + 0.31 * float(i);
    rise = 0.48 - p.y;
    paint = opening(paint, vec2(p.x + rise - at, rise), 0.105, 0.22, 0.09, mix(uGlow, uInk, 0.3), deep);
    rise = 0.48 - p.x;
    paint = opening(paint, vec2(-p.y - rise - at, rise), 0.105, 0.22, 0.09, sea.left, deep);
  }

  paint = block(paint, v - vec2(0.0, 1.33), vec3(1.22, 1.22, 0.16), rose);
  p = plan(v - vec2(0.0, 1.17));
  float yard = max(abs(p.x), abs(p.y));
  paint = over(ink(mix(uAccent, uPaper, 0.28), cover((yard - 0.53) * 0.866)), paint);

  // The figure throws a clear shadow on it.
  float shade = max(length((v - vec2(0.16, 0.98)) * vec2(1.0, 1.9)) - 0.72, (yard - 0.61) * 0.866);
  paint = over(ink(DUSK, cover(shade)), paint);

  // Clouds carry it.
  paint = over(ink(mix(DUSK, uPaper, 0.62), cover(cloud(v - vec2(-1.2 - drift, 2.03), 0.88))), paint);
  paint = over(ink(mix(DUSK, uPaper, 0.62), cover(cloud(v - vec2(1.4 + drift, 1.86), 0.8))), paint);
  return over(ink(mix(DUSK, uPaper, 0.86), cover(cloud(v - vec2(0.1 + 1.4 * drift, 2.2), 0.98))), paint);
}

vec4 drawShadow(vec2 q) {
  return vec4(0.0);
}
`

/** A flat shape with a black line around it. */
const INKED = `
vec4 inked(vec4 under, vec3 c, float d, float width) {
  return over(ink(c, cover(d)), over(ink(uInk, cover(d - width)), under));
}
`

/** The star of an old film: hose arms, white gloves and pie eyes, in front of a pale painted circus. */
const MATINEE = `${INKED}
// An uneven pen: thick below and on the right, thin where light falls, never the same twice.
float nib(vec2 n, float seed) {
  float press = 0.55 + 0.45 * smoothstep(-0.7, 0.8, dot(n, vec2(0.5, 0.86)));
  return 0.064 * press * (0.8 + 0.4 * grain(vAt * 3.6 + seed + 4.0 * uBeat));
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  float open = opened(e);

  // The white of an eye stays, and the pupil moves in it.
  vec2 size = vec2(0.176, 0.29) * mix(1.0, uFace.y, 0.8) * vec2(1.0, mix(0.55, 1.0, open));
  vec2 p = e.q + 0.42 * gaze();
  float white = ellipse(p, size);
  float seen = smoothstep(0.1, 0.3, open) * e.alpha;
  under = over(ink(uInk, cover(white - 0.03) * seen), under);
  under = over(ink(uPaper, cover(white) * seen), under);

  // A slice is missing from the pupil.
  vec2 f = e.q - e.extent * vec2(0.06, 0.02);
  float far = length(f);
  float wedge = max((abs(atan(f.x, -f.y) - 0.86) - 0.36) * far, 0.012 - far);
  float d = max(e.d - 0.012, mix(-1.0, white, seen));
  under = over(ink(uFelt, cover(d) * e.alpha), under);
  return over(ink(uPaper, cover(max(wedge, d)) * seen), under);
}

vec4 paintBody(Body b, float lit) {
  // One flat color, and a line around it.
  float width = nib(b.n.xy, 1.0);
  vec4 paint = inked(vec4(0.0), uBase, b.skin, width);

  // A bow tie in the second color.
  vec2 q = (b.at - vec2(0.0, uFace.x)) / mix(1.0, uFace.y, 0.8) - vec2(0.0, 0.5);
  float side = abs(q.x);
  float bow = max(abs(q.y) - 0.035 - 0.42 * side, side - 0.25 + 0.5 * q.y * q.y) * 0.9;
  paint = inked(paint, uAccent, bow, 0.026);
  float pleat = max(abs(abs(q.y) - 0.02 - 0.16 * (side - 0.05)) - 0.008, max(0.07 - side, side - 0.15));
  paint = over(ink(uInk, cover(pleat)), paint);
  return inked(paint, uAccent, box(q, vec2(0.048, 0.06), 0.03), 0.026);
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  // The antenna is a hose, and signs are cut from colored paper.
  bool hose = uWire.w > 0.5 && uWire.x > uWire.y;
  return hose ? ink(uInk, cover(w.d - 0.004)) : inked(vec4(0.0), uBase, w.d, 0.036);
}

// Distance to a hose that bends at its middle.
float hose(vec2 v, vec2 a, vec2 b, vec2 c) {
  float d = 1.0;
  vec2 last = a;

  for (int i = 1; i <= 9; i++) {
    float t = float(i) / 9.0;
    vec2 next = mix(mix(a, b, t), mix(b, c, t), t);
    vec2 way = next - last;
    float along = clamp(dot(v - last, way) / dot(way, way), 0.0, 1.0);
    d = min(d, length(v - last - way * along));
    last = next;
  }

  return d;
}

float finger(vec2 q, float turn, float from, float to, float wide) {
  q = turned(-turn) * q;
  return length(vec2(q.x, q.y + clamp(-q.y, from, to))) - wide;
}

// A white glove with a rolled cuff. Its fingers point up.
vec4 glove(vec4 under, vec2 q, float spread) {
  float d = length(q * vec2(1.0, 0.95)) - 0.15;
  d = min(d, finger(q, -0.62 * spread, 0.05, 0.25, 0.058));
  d = min(d, finger(q, 0.0, 0.05, 0.29, 0.06));
  d = min(d, finger(q, 0.6 * spread, 0.05, 0.25, 0.058));
  d = min(d, finger(q - vec2(-0.05, 0.04), -1.75, 0.05, 0.2, 0.054));
  vec4 paint = inked(under, uPaper, box(q - vec2(0.0, 0.19), vec2(0.115, 0.045), 0.045), 0.032);
  paint = inked(paint, uPaper, d, 0.032);

  // Three darts on its back.
  float dart = abs(abs(q.x) - 0.055) - 0.011;
  dart = max(min(dart, abs(q.x) - 0.011), abs(q.y - 0.01) - 0.055);
  float gap = max(abs(abs(q.x) - 0.058 + 0.12 * (q.y + 0.1)) - 0.012, max(-0.2 - q.y, q.y + 0.1));
  return over(ink(uInk, cover(min(dart, gap))), paint);
}

// Thin paint on paper: paler than the stars of the film, and without a line.
vec3 wash(vec3 c, float t) {
  vec3 dull = mix(c, vec3(luma(c)), 0.5);
  return mix(uPaper * 0.93, dull, t);
}

// A striped tent: its middle at the ground, half of its width, and the colors of the stripes.
vec4 tent(vec4 under, vec2 v, vec2 at, float wide, vec3 a, vec3 b) {
  vec2 q = (v - at) / wide;
  float roof = clamp((q.y + 1.75) / 0.95, 0.0, 1.0);
  float span = mix(0.03, 1.12, pow(roof, 1.7));
  float top = max(abs(q.x) - span, max(-1.75 - q.y, q.y + 0.8));
  float scallop = 0.075 * abs(sin(q.x * 11.2));
  float eave = max(abs(q.x) - 1.12, max(-0.82 - q.y, q.y + 0.62 + scallop));
  float wall = max(abs(q.x) - 0.96, max(-0.8 - q.y, q.y));
  float across = q.y < -0.8 ? q.x / span * 1.12 : q.x;
  vec3 c = mix(a, b, cover((abs(fract(across * 1.785 + 0.5) - 0.5) - 0.25) * 0.56 * wide));
  vec3 dark = c * 0.9;
  float door = max(abs(q.x) - 0.1 - 0.3 * (q.y + 0.6), max(-0.6 - q.y, q.y));
  float flag = max(max(-q.x, q.x - 0.34), abs(q.y + 1.93 - 0.05 * sin(q.x * 9.0 - uTime * 2.0)) - 0.1 * (1.0 - q.x / 0.4));
  vec4 paint = over(ink(a, cover(flag * wide)), under);
  paint = over(ink(a, cover(max(abs(q.x) - 0.018, abs(q.y + 1.85) - 0.2) * wide)), paint);
  paint = over(ink(mix(c, dark, 0.8), cover(wall * wide)), paint);
  paint = over(ink(mix(a, uInk, 0.28), cover(door * wide)), paint);
  paint = over(ink(c, cover(top * wide * 0.8)), paint);
  return over(ink(mix(c, b, 0.3), cover(eave * wide)), paint);
}

vec4 drawBack() {
  vec2 v = vAt;
  vec2 m = v - vec2(0.0, -0.05);
  float far = length(m);
  float iris = far - 1.8 + 0.02 * (grain(m * 5.0) - 0.5);

  if (iris > 0.05) {
    return vec4(0.0);
  }

  // Paper, stained by thin paint.
  float stain = fbm(v * 2.3 + 6.0);
  vec3 red = wash(uBase, 0.46);
  vec3 blue = wash(uAccent, 0.5);
  vec3 cream = uPaper * 0.97;
  vec3 c = mix(wash(uAccent, 0.16), cream, smoothstep(-1.5, 0.2, v.y + 0.5 * (stain - 0.5)));

  // A big wheel turns behind the tents.
  vec2 w = v - vec2(0.98, -0.86);
  float r = length(w);
  float turn = atan(w.y, w.x) + 0.12 * uTime;
  float spoke = abs(fract(turn / TAU * 12.0 + 0.5) - 0.5) / 12.0 * TAU * r;
  float wheel = min(abs(r - 0.56) - 0.014, min(abs(r - 0.47) - 0.008, max(spoke - 0.008, r - 0.56)));
  c = mix(c, wash(uAccent, 0.34), cover(wheel));
  float cell = (floor(turn / TAU * 12.0 + 0.5) / 12.0) * TAU - 0.12 * uTime;
  vec2 cab = w - 0.56 * vec2(cos(cell), sin(cell)) - vec2(0.0, 0.05);
  c = mix(c, mix(red, blue, step(0.5, fract(floor(turn / TAU * 12.0 + 0.5) * 0.5 + 0.25))), cover(box(cab, vec2(0.052, 0.04), 0.025)));
  c = mix(c, wash(uAccent, 0.3), cover(max(abs(abs(w.x) - 0.42 * (w.y + 0.02)) - 0.018, max(-w.y, w.y - 1.4)) * 0.9));

  vec4 paint = vec4(c, 1.0);
  paint = tent(paint, v, vec2(1.24, 0.66), 0.6, blue, cream);
  paint = tent(paint, v, vec2(-1.0, 0.7), 0.86, red, cream);

  // A garland hangs over the place.
  float sag = -1.02 - 0.3 * cos(clamp(v.x * 1.05, -1.6, 1.6) * 2.0 + 3.1416) * 0.8;
  vec2 g = vec2(fract(v.x / 0.2) - 0.5, (v.y - sag) / 0.2);
  float pennant = max(max(-g.y, g.y - 0.72), abs(g.x) - 0.42 * (1.0 - g.y / 0.72)) * 0.2;
  float id = floor(v.x / 0.2);
  paint.rgb = mix(paint.rgb, mod(id, 2.0) < 0.5 ? red : blue, cover(pennant) * 0.8);
  paint.rgb = mix(paint.rgb, wash(uInk, 0.4), cover(abs(v.y - sag) - 0.007));

  // Trodden ground.
  float ground = 0.58 + 0.05 * sin(v.x * 2.2 + 1.0) - v.y;
  c = mix(wash(uInk, 0.2), wash(uInk, 0.3), smoothstep(0.35, 0.65, fbm(v * vec2(2.0, 6.0))));
  c = mix(c, cream, cover(abs(v.x + 0.35 * (v.y - 0.6)) - 0.34 - 0.9 * (v.y - 0.58)) * 0.8);
  paint = over(ink(c, cover(ground)), paint);
  paint.rgb *= 0.93 + 0.14 * stain;

  // The shadow is one flat shape as well.
  paint = over(ink(wash(uInk, 0.55), cover(ellipse(v - vec2(0.06, 1.06), vec2(0.98, 0.17)))), paint);

  // Legs, and arms that start behind the body.
  float sway = sin(uTime * 2.1);
  float legs = min(length(vec2(v.x + 0.36, max(abs(v.y - 0.95) - 0.08, 0.0))), length(vec2(v.x - 0.36, max(abs(v.y - 0.95) - 0.08, 0.0)))) - 0.058;
  vec2 left = rim(vec2(0.0, uFace.x + 0.3), vec2(-1.0, 0.0)) + vec2(0.12, 0.0);
  vec2 right = rim(vec2(0.0, uFace.x + 0.26), vec2(1.0, 0.0)) + vec2(-0.12, 0.0);
  vec2 low = vec2(min(left.x - 0.34, -1.12), 0.52 + 0.02 * sway);
  vec2 high = vec2(max(right.x + 0.4, 1.28) + 0.03 * sway, -0.3);
  float arms = min(hose(v, left, vec2(low.x - 0.16, left.y - 0.12), low), hose(v, right, vec2(high.x + 0.18, right.y + 0.18), high + vec2(0.0, 0.14))) - 0.052;
  paint = over(ink(uInk, cover(min(arms, legs))), paint);
  paint = glove(paint, turned(2.55) * (v - low), 0.45);
  paint = glove(paint, turned(-0.16 - 0.2 * sway) * (v - high), 1.0);

  // The iris of the lens is almost open.
  float dark = smoothstep(1.46, 1.74, far + 0.05 * (grain(m * 2.2) - 0.5));
  paint.rgb = mix(paint.rgb, uInk, 0.14 * smoothstep(0.9, 1.5, far) + 0.86 * dark);
  return paint * cover(iris, 0.012);
}

// Shoes stand in front, and the film is scratched over everything.
vec4 drawFront(vec4 under) {
  vec4 paint = under;

  for (int i = 0; i < 2; i++) {
    float side = float(i) * 2.0 - 1.0;
    vec2 q = vAt - vec2(side * 0.41, 1.02);
    float shoe = max(ellipse(q, vec2(0.27, 0.16)), q.y - 0.075);
    paint = inked(paint, uAccent, shoe, 0.034);
    paint = over(ink(uPaper, cover(max(abs(q.y - 0.05) - 0.018, abs(q.x) - 0.25))), paint);
  }

  float inside = cover(length(vAt - vec2(0.0, -0.05)) - 1.76);
  float speck = hash(floor(vAt * 80.0) + 17.0 * uBeat) - 0.5;
  paint = over(ink(speck > 0.0 ? uPaper : uInk, 0.14 * abs(speck) * inside), paint);

  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float roll = hash(vec2(floor(uBeat * 0.34) + k * 5.0, k + 2.0));
    float x = 3.0 * (hash(vec2(k, floor(uBeat * 0.21 + 0.3 * k))) - 0.5) + 0.012 * sin(vAt.y * 3.0 + k);
    float mark = cover(abs(vAt.x - x) - 0.004) * step(0.45, roll) * step(0.3, grain(vec2(vAt.y * 1.6 + k * 4.0, uBeat)));
    paint = over(ink(k < 1.5 ? uPaper : uInk, 0.5 * mark * inside), paint);
    vec2 at = 2.6 * vec2(hash(vec2(uBeat, k + 9.0)), hash(vec2(uBeat, k + 19.0))) - vec2(1.3, 1.4);
    float dust = length((vAt - at) * vec2(1.0, 0.7 + k * 0.4)) - 0.012 - 0.014 * grain(vAt * 60.0);
    paint = over(ink(uInk, 0.7 * cover(dust) * step(0.55, hash(vec2(uBeat, k + 29.0))) * inside), paint);
  }

  return paint;
}

vec4 drawShadow(vec2 q) {
  return vec4(0.0);
}
`

/** A red helmet in heavy ink, between two fires that are not of this world. */
const BRAZIER = `${INKED}
// An edge that a brush pulled out into points.
float ragged(float x, float gap, float seed) {
  float cell = floor(x / gap);
  float f = fract(x / gap);
  float tip = 0.4 + 0.6 * hash(vec2(cell, seed));
  return tip * (f < 0.72 ? f / 0.72 : (1.0 - f) / 0.28);
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  under = over(ink(mix(uInk, uPaper, 0.45), 0.8 * cover(e.d - 0.03, 0.03)) * e.alpha, under);
  return over(ink(uFelt, cover(e.d - 0.006)) * e.alpha, under);
}

// The hole of the helmet: a slot for the eyes and a gap below it.
float visor(vec2 q) {
  float x = abs(q.x);
  float slot = max(x - 0.6 - 0.06 * q.y, max(-q.y - 0.27 - 0.1 * x, q.y - 0.27 + 0.3 * max(x - 0.2, 0.0)));
  float gap = max(x - 0.13 + 0.26 * (q.y - 0.25), max(0.2 - q.y, q.y - 0.62));
  return min(slot, gap);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = (b.at - vec2(0.0, uFace.x)) / mix(1.0, uFace.y, 0.8);
  vec2 way = normalize(vec2(0.8, 0.6));
  float side = dot(b.n.xy, way);
  float along = dot(b.at, vec2(-way.y, way.x));

  // Flat planes with straight borders, and black where no light falls.
  float brow = dot(q, vec2(-0.5, -0.866));
  vec3 hot = mix(uBase, uPaper, 0.42);
  vec3 c = uBase;
  c = mix(c, hot, cover(0.52 - brow - 0.08 * abs(fract(q.x * 1.7) - 0.5)));
  float ribs = max(abs(abs(q.x) - 0.3 - 0.24 * q.y) - 0.012 - 0.022 * smoothstep(-0.5, -0.9, q.y), q.y + 0.3);
  c = mix(c, uInk, cover(ribs));
  float black = 0.66 - side - 0.42 * ragged(along, 0.19, 3.0) * smoothstep(0.1, 0.5, side);
  c = mix(c, uInk, cover(black * 0.7));

  // Cold light from the fire behind it.
  c = mix(c, uAccent, cover(max(-b.skin - 0.05, 0.5 - side - 0.1 * b.n.y)) * step(0.2, side));

  // Gold around the opening, and a guard for the nose.
  vec2 p = q - 0.6 * gaze();
  float hole = visor(p);
  vec3 gold = mix(uPaper, mix(uPaper, vec3(1.0), 0.45), cover(p.x + 0.8 * p.y + 0.2));
  gold = mix(gold, mix(uPaper, uBase, 0.62), cover(0.3 - p.x - 0.3 * p.y));
  c = mix(c, uInk, cover(hole - 0.115));
  c = mix(c, gold, cover(hole - 0.075));
  c = mix(c, uInk, cover(hole));
  float guard = max(abs(p.x) - 0.062 + 0.09 * max(p.y, 0.0), max(-0.42 - p.y, p.y - 0.26 + abs(p.x)));
  c = mix(c, uInk, cover(guard - 0.028));
  c = mix(c, mix(uPaper, uBase, cover(-p.x)), cover(guard));

  // The line around it is heavy, and heaviest below.
  float width = 0.045 + 0.04 * smoothstep(-0.4, 0.9, side) + 0.012 * (grain(vec2(b.lap * 40.0, 3.0)) - 0.5);
  return over(ink(c, cover(b.skin)), ink(uInk, cover(b.skin - width)));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  vec3 c = mix(uBase, uInk, cover((0.34 - dot(n.xy, vec2(0.8, 0.6))) * uWire.y));
  c = mix(c, mix(uBase, vec3(1.0), 0.5), cover((0.62 - dot(n.xy, vec2(-0.64, -0.77))) * uWire.y));
  return inked(vec4(0.0), c, w.d, 0.045);
}

// A fire with sharp tongues, from its foot. It burns in three flat colors.
vec4 blaze(vec4 under, vec2 q, float size, float seed) {
  q /= size;
  float t = clamp(-q.y, 0.0, 1.0);
  float sway = 0.12 * sin(uTime * 2.3 + seed + 3.0 * t) * t;
  float x = q.x - sway;
  float beat = uTime * 1.5 + seed;
  vec4 paint = under;

  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float s = 1.0 - 0.27 * k;
    vec2 p = vec2(x, q.y + 0.03 * k) / s;
    float d = 1.0;

    for (int j = 0; j < 5; j++) {
      float n = float(j) - 2.0;
      float tall = (1.0 - 0.21 * abs(n)) * (0.82 + 0.18 * sin(beat * (1.0 + 0.23 * n) + 2.4 * n + 0.6 * k));
      float u = clamp((-p.y) / tall, 0.0, 1.0);
      float wide = 0.17 * (1.0 - u) * (0.6 + 1.6 * u);
      d = min(d, max(abs(p.x - 0.155 * n * (1.0 + 0.35 * u)) - wide - 0.02 * (1.0 - u), max(p.y, -p.y - tall)));
    }

    d = min(d, max(ellipse(p + vec2(0.0, 0.03), vec2(0.42, 0.16)), p.y - 0.06));
    vec3 c = i == 0 ? mix(uInk, uAccent, 0.62) : i == 1 ? uAccent : mix(uAccent, vec3(1.0), 0.66);
    paint = over(ink(c, cover(d * s * size * 0.8)), paint);
  }

  return paint;
}

// A bowl on three legs, from its foot.
vec4 bowl(vec4 under, vec2 v, vec2 at, float size, float seed) {
  vec2 q = (v - at) / size;
  float dish = max(length((q - vec2(0.0, -0.72)) * vec2(1.0, 1.5)) - 0.4, -0.72 - q.y);
  float lip = max(abs(q.x) - 0.47, abs(q.y + 0.75) - 0.052);
  float leg = max(abs(abs(q.x) - 0.12 + 0.36 * q.y) - 0.034, max(-0.5 - q.y, q.y));
  leg = min(leg, max(abs(q.x) - 0.034, max(-0.5 - q.y, q.y - 0.04)));
  float d = min(min(dish, lip), leg) * size;
  vec4 paint = blaze(under, v - at - vec2(0.0, -0.76 * size), 0.98 * size, seed);
  vec3 c = mix(uPaper, uInk, cover((0.06 - q.x + 0.3 * ragged(q.y, 0.2, seed) - 0.14) * size));
  c = mix(c, mix(uPaper, vec3(1.0), 0.5), cover(max(abs(q.x + 0.27) - 0.035, abs(q.y + 0.6) - 0.1) * size));
  return inked(paint, c, d, 0.042);
}

// A band of keys: one turn of the pattern lies between 0 and 1 both ways.
float meander(vec2 p) {
  vec2 q = vec2(fract(p.x), p.y) * 6.0;
  float d = max(abs(q.y - 0.5) - 0.5, -10.0);
  d = min(d, max(abs(q.x - 0.5) - 0.5, abs(q.y - 3.0) - 2.6));
  d = min(d, max(abs(q.x - 2.4) - 2.3, abs(q.y - 5.1) - 0.5));
  d = min(d, max(abs(q.x - 4.3) - 0.5, abs(q.y - 3.8) - 1.6));
  return min(d, max(abs(q.x - 3.4) - 1.2, abs(q.y - 2.6) - 0.5)) / 6.0;
}

vec4 drawBack() {
  vec2 v = vAt;
  vec2 m = v - vec2(0.0, -0.03);

  // Spilled ink holds the picture. Its edge is all points, and no two are alike.
  float turn = (atan(m.y, m.x) / TAU + 0.5) * 42.0;
  float cell = floor(turn);
  float a = hash(vec2(cell, 5.0));
  float b = hash(vec2(mod(cell + 1.0, 42.0), 5.0));
  float splash = (length(m) - 1.5 - 0.3 * mix(a * a, b * b, turn - cell)) * 0.72;

  if (splash > 0.4) {
    return vec4(0.0);
  }

  vec4 paint = ink(uInk, cover(splash));

  for (int i = 0; i < 6; i++) {
    float k = float(i);
    float angle = TAU * (k + 0.8 * hash(vec2(k, 8.0))) / 6.0;
    vec2 q = turned(-angle) * m - vec2(1.77 + 0.04 * hash(vec2(k, 6.0)), 0.0);
    paint = over(ink(uInk, cover((abs(q.x) * 0.5 + abs(q.y)) * 0.9 - 0.026)), paint);
  }

  // A round floor, seen from above. It is darker than anything that stands on it.
  vec2 g = (v - vec2(0.0, 0.62)) * vec2(1.0, 1.55);
  float far = length(g);
  float light = exp(-length((v - vec2(-1.12, 0.42)) * vec2(1.0, 1.5)) * 1.7) + exp(-length((v - vec2(1.12, 0.3)) * vec2(1.0, 1.5)) * 1.7);
  float level = 0.1 + 0.1 * step(0.2, light) + 0.12 * step(0.42, light) + 0.14 * step(0.68, light);
  vec3 stone = mix(uInk, uAccent, level);
  float ray = atan(g.y, g.x) / TAU;
  float ring = far < 0.86 ? 8.0 : 24.0;
  float seam = abs(fract(ray * ring + 0.5) - 0.5) / ring * TAU * far;
  float slab = min(seam, min(abs(far - 0.86), min(abs(far - 1.17), abs(far - 1.44)))) - 0.02;
  vec3 c = mix(stone, uInk, cover(slab));
  float keys = meander(vec2(ray * 30.0, (1.13 - far) / 0.23)) * 0.23;
  c = mix(c, mix(uInk, uPaper, 0.2 + 1.1 * level), cover(max(keys, abs(far - 1.015) - 0.115)));
  paint = over(ink(c, cover(max(far - 1.98, max(splash + 0.07, -0.46 - v.y)))), paint);

  // Walls lie in the dark. Only their edges catch some of the cold light.
  float pillar = abs(abs(v.x) - 0.98 - 0.36 * step(1.15, abs(v.x))) - 0.13;
  float groove = abs(fract(v.x * 13.0) - 0.5) / 13.0 - 0.011;
  float wall = max(max(pillar, v.y + 0.5), splash + 0.09);
  paint = over(ink(mix(uInk, uAccent, 0.2), cover(max(wall, -groove))), paint);

  paint = bowl(paint, v, vec2(-1.3, 0.62), 0.74, 1.0);
  paint = bowl(paint, v, vec2(1.33, 0.4), 0.66, 4.0);

  // A black shadow holds the figure on the floor.
  paint = over(ink(uInk, cover(ellipse(v - vec2(0.1, 0.97), vec2(0.9, 0.15)))), paint);

  // The crest follows the head.
  vec2 u = undeform(v);
  float off = lookUp(u).x;
  float bend = atan(u.x - 0.02, uCenter + 0.12 - u.y);
  float rise = 0.36 * sqrt(max(1.0 - pow(bend / 1.18, 2.0), 0.0));
  float hair = bend * 9.5 + 0.5;
  float comb = rise - 0.11 * (1.0 - ragged(hair, 1.0, 5.0)) - off;
  vec3 plume = mix(uBase, uInk, cover((abs(fract(hair) - 0.88) - 0.03 - 0.12 * smoothstep(0.02, 0.36, off)) * 0.11));
  plume = mix(plume, uInk, cover((0.78 - bend - 0.3 * ragged(off + 1.0, 0.13, 2.0)) * 0.9));
  paint = inked(paint, plume, max(-comb, abs(bend) - 1.17) * 0.8, 0.045);
  float holder = max(abs(off - 0.075) - 0.034, abs(bend) - 1.1);
  return inked(paint, mix(uPaper, mix(uPaper, uBase, 0.62), cover(0.62 - bend)), holder, 0.028);
}

// The shield is the second thing that everybody knows it by.
vec4 drawFront(vec4 under) {
  vec2 q = turned(0.2) * (vAt - vec2(0.84, 0.66)) * vec2(1.12, 1.0);
  float far = length(q);
  float d = far - 0.4;

  if (d > 0.1) {
    return under;
  }

  vec3 bright = mix(uPaper, vec3(1.0), 0.5);
  vec3 c = mix(uPaper, bright, cover(length(q - vec2(-0.1, -0.12)) - 0.34) * cover(0.3 - far));
  c = mix(c, uInk, cover(abs(far - 0.285) - 0.016));
  c = mix(c, uBase, cover(far - 0.268));

  // Its sign is a flame.
  vec2 p = q - vec2(0.0, 0.16);
  float t = clamp(-p.y / 0.36, 0.0, 1.0);
  float tongue = max(abs(p.x - 0.025 * sin(t * 5.0)) - 0.12 * sin(3.1416 * pow(t, 0.55)), max(p.y, -p.y - 0.36)) * 0.8;
  c = mix(c, uInk, cover(tongue - 0.022));
  c = mix(c, uPaper, cover(tongue));
  float core = max(abs(p.x) - 0.05 * sin(3.1416 * pow(clamp((t - 0.06) / 0.5, 0.0, 1.0), 0.55)), abs(t - 0.31) * 0.36 - 0.09) * 0.8;
  c = mix(c, uInk, cover(core));

  // Rivets on the rim, and a black half.
  float rivet = abs(fract(atan(q.y, q.x) / TAU * 12.0) - 0.5) / 12.0 * TAU * far;
  c = mix(c, uInk, cover(length(vec2(rivet, far - 0.345)) - 0.018));
  float shade = 0.2 - dot(q, vec2(0.78, 0.62)) - 0.1 * ragged(dot(q, vec2(-0.62, 0.78)) + 2.0, 0.13, 7.0);
  c = mix(c, uInk, cover(shade * 0.75));
  return inked(under, c, d, 0.05);
}

vec4 drawShadow(vec2 q) {
  return vec4(0.0);
}
`

/** Thin pencil and thin paint on bare paper, in front of an instrument that measures stars. */
const ASTROLABE = `
// A pencil line. The hand shakes a little, and the lead wears.
float lead(float d, float width) {
  float wear = 0.7 + 0.5 * grain(vAt * 21.0);
  return line(d + 0.007 * (grain(vAt * 4.3) - 0.5), width) * min(wear, 1.0);
}

// Large clouds and small ones. All paint around one place shares them.
vec2 flow(vec2 v) {
  return vec2(fbm(v * 1.9 + 3.0), fbm(v * 5.2 + 7.0));
}

// How much pigment lies there: more along the edges, and in rings where water dried.
float pool(float d, vec2 f) {
  float ragged = d + 0.1 * (f.y - 0.5);
  float rim = (ragged + 0.014) / 0.017;
  float ring = (fract(f.x * 3.4) - 0.5) / 0.05;
  float body = 0.3 + 0.95 * smoothstep(0.25, 0.75, f.x) + 0.3 * (f.y - 0.5);
  body += 0.5 * exp(-rim * rim) + 0.22 * exp(-ring * ring) * smoothstep(0.3, 0.6, f.x);
  return cover(ragged, 0.007) * clamp(body, 0.0, 1.4);
}

vec3 tint(vec3 c, vec3 pigment, float t) {
  return c * mix(vec3(1.0), pigment, clamp(t, 0.0, 1.0)) * mix(1.0, 0.8, clamp(t - 0.95, 0.0, 0.45) / 0.45);
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  float d = e.d - 0.008 + 0.01 * (grain(e.q * 16.0) - 0.5);
  float strokes = 0.93 + 0.07 * step(0.42, grain(vec2(dot(e.q, vec2(0.8, 0.6)) * 34.0, dot(e.q, vec2(-0.6, 0.8)) * 5.0)));
  return over(ink(uFelt, cover(d) * strokes) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  vec2 f = flow(b.at + 11.0);

  // Water carried the color down to the hem. The head stays almost bare.
  float level = q.y + 0.7 * (f.x - 0.5) + 0.12 * (f.y - 0.5);
  float t = pool(b.skin + 0.03, f) * mix(0.06, 0.95, smoothstep(-0.35, 0.78, level));
  vec3 c = tint(uPaper, uBase, t);

  // It ran in tongues, and each of them dried with an edge.
  float tongue = level - 0.34 - 0.1 * sin(q.x * 7.0 + 1.0) - 0.06 * sin(q.x * 13.0);
  c = tint(c, uBase, 0.3 * exp(-pow(tongue / 0.016, 2.0)) * cover(b.skin + 0.04));

  // Stars on its coat, joined to a figure: a ladle.
  float lines = 0.0;
  float beads = 1.0;
  vec2 last = vec2(-0.68, 0.24);

  for (int i = 0; i < 8; i++) {
    vec2 at = i == 0 ? last : i == 1 ? vec2(-0.5, 0.4) : i == 2 ? vec2(-0.33, 0.47) : i == 3 || i == 7 ? vec2(-0.13, 0.53) : i == 4 ? vec2(-0.1, 0.72) : i == 5 ? vec2(0.15, 0.7) : vec2(0.19, 0.48);
    vec2 way = at - last;
    float along = clamp(dot(q - last, way) / max(dot(way, way), 1e-4), 0.0, 1.0);
    lines = max(lines, line(length(q - last - way * along), 0.0045));
    beads = min(beads, length(q - at) - (mod(float(i), 2.0) < 0.5 ? 0.022 : 0.032));
    last = at;
  }

  c = mix(c, uInk, 0.7 * lines * cover(0.012 - beads));
  c = mix(c, mix(uPaper, vec3(1.0), 0.6), cover(beads));
  c = mix(c, uInk, 0.85 * line(beads, 0.006));

  // The contour was drawn twice.
  float contour = max(lead(b.skin + 0.01, 0.01), 0.6 * lead(b.skin + 0.036 + 0.02 * sin(b.lap * TAU * 2.0 + 1.0), 0.0045));
  c = mix(c, uInk, contour);
  return ink(c, cover(b.skin - 0.005));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  // Symbols and beads hold more pigment than the antenna.
  float t = (uWire.x < uWire.y ? 0.95 : 0.4) + 0.6 * grain(vAt * 9.0 + 3.0) + 0.35 * smoothstep(0.03, 0.0, -w.d);
  vec3 c = mix(tint(uPaper, uBase, luma(uBase) > 0.8 ? 0.2 : t), uInk, lead(w.d + 0.008, 0.011));
  return over(ink(c, cover(w.d - 0.004)), ink(uPaper, 0.92 * cover(w.d - 0.05, 0.022)));
}

// An arcade on the line y = 0: distance to its contour, and to its openings.
vec2 arcade(vec2 q, float gap, float high) {
  float x = (fract(q.x / gap) - 0.5) * gap;
  float wide = gap * 0.34;
  float hole = min(max(abs(x) - wide, max(-q.y - high, q.y)), max(length(vec2(x, q.y + high)) - wide, q.y + high));
  return vec2(min(abs(hole), min(abs(q.y + high + gap * 0.5), abs(q.y + high + gap * 0.62))), hole);
}

vec4 drawBack() {
  vec2 v = vAt;
  vec2 m = v - vec2(0.0, -0.2);
  float far = length(m);
  float shore = v.y - 0.9;
  float disk = far - 1.6;
  float lake = max(-shore, ellipse(vec2(v.x, shore), vec2(1.8, 0.78)));

  // Things are circles, triangles and squares.
  float moon = length(v - vec2(1.36, -1.42)) - 0.27;
  float round0 = min(length(v - vec2(-1.55, 0.16)) - 0.27, length(v - vec2(-1.22, 0.5)) - 0.15);
  vec2 t = vec2(abs(v.x - 1.52), v.y + 0.12);
  float tall = max(dot(t, vec2(0.93, -0.36)), v.y - 0.62);
  t = vec2(abs(v.x - 1.2), v.y - 0.26);
  tall = min(tall, max(dot(t, vec2(0.93, -0.36)), v.y - 0.74));
  float trunk = min(max(abs(v.x + 1.55), max(0.0 - v.y, shore)), max(abs(v.x + 1.22), max(0.44 - v.y, shore)));
  trunk = min(trunk, min(max(abs(v.x - 1.52), max(0.34 - v.y, shore)), max(abs(v.x - 1.2), max(0.56 - v.y, shore))));
  float cut0 = 0.008 * (grain(v * 9.0) - 0.5);
  float sheet = min(min(min(disk, lake), min(moon, trunk - 0.02)), min(round0, tall)) + cut0;

  if (sheet > 0.3) {
    return vec4(0.0);
  }

  vec2 f = flow(v);
  float fiber = 0.965 + 0.035 * grain(v * vec2(60.0, 38.0)) + 0.02 * (grain(v * 140.0) - 0.5);
  vec3 bare = uPaper * fiber;
  float inside = cover(max(disk, shore));
  float free = cover(-min(min(moon, round0), min(tall, max(abs(shore + 0.3) - 0.3, 0.98 - abs(v.x)))));

  // A pale sky that runs out before it reaches the edge.
  float sky = pool(max(disk + 0.42, v.y + 0.02 + 0.5 * v.x), f) * smoothstep(0.7, -1.6, v.y + 0.5 * v.x);
  vec3 c = tint(bare, uGlow, 0.62 * sky);

  // The rim of the instrument with its scale. Every fifth mark is longer.
  float turn = (atan(m.y, m.x) + 0.02 * uTime) / TAU;
  float mark = abs(fract(turn * 120.0 + 0.5) - 0.5) / 120.0 * TAU * far;
  float fifth = step(abs(fract(turn * 24.0 + 0.5) - 0.5), 0.1);
  float tick = max(mark - 0.0045, abs(far - 1.52 + 0.02 * fifth) - 0.026 - 0.02 * fifth);
  float drawn = max(lead(disk + 0.012, 0.009), max(lead(far - 1.55, 0.006), lead(far - 1.44, 0.006)));
  drawn = max(drawn, 0.85 * cover(tick));

  // Rings that turn around each other, each with one star.
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float lean = 0.5 + 0.85 * k + uTime * (0.05 - 0.024 * k);
    vec2 p = turned(lean) * m;
    vec2 size = vec2(1.4, 1.4 * (0.42 + 0.17 * k));
    float orbit = ellipse(p, size);
    drawn = max(drawn, max(lead(orbit, 0.0075), 0.7 * lead(orbit + 0.045, 0.004)));
    float at = 0.9 + 2.1 * k + uTime * 0.12 * (1.0 - 0.3 * k);
    float bead = length(p - size * vec2(cos(at), sin(at))) - 0.075 + 0.012 * k;
    c = mix(c, tint(uPaper, i == 1 || i == 2 ? uGlow : uAccent, 0.95), inside * cover(bead));
    drawn = max(drawn * cover(-bead), lead(bead, 0.008));
  }

  drawn = max(drawn, 0.7 * lead(dot(m, vec2(0.94, 0.34)), 0.004));
  c = mix(c, uInk, 0.76 * drawn * inside * free);

  // An arcade in two rows stands in the water, and comes back upside down.
  float ripple = shore > 0.0 ? 0.016 * sin(v.y * 60.0 + 2.0 * sin(v.x * 5.0) + uTime * 1.2) : 0.0;
  float up = shore > 0.0 ? -shore * 1.4 : shore;
  float row = max(0.3 - abs(v.x), abs(v.x) - 1.02);
  vec2 low = arcade(vec2(v.x + 0.002 + ripple, up), 0.255, 0.27);
  vec2 high = arcade(vec2(v.x + ripple, up + 0.43), 0.1275, 0.13);
  float wall = min(max(row, -0.43 - up), max(row + 0.06, -0.64 - up));
  float solid = min(max(max(row, -0.43 - up), -low.y), max(max(row + 0.06, abs(up + 0.535) - 0.105), -high.y));
  c = mix(c, bare, 0.9 * inside * cover(wall));
  c = tint(c, mix(uInk, uGlow, 0.55), 0.34 * inside * cover(solid) * (0.5 + 0.8 * f.x));
  float built = max(lead(max(low.x, max(row, -0.45 - up)), 0.007), lead(max(high.x, max(row + 0.06, abs(up + 0.54) - 0.11)), 0.006));

  // Trees and the moon have each their own paint.
  float crowns = min(round0, tall);
  c = mix(c, bare, cover(min(crowns, moon)));
  c = tint(c, uAccent, 0.95 * max(pool(moon + 0.05, f), pool(round0 + 0.04, f)));
  c = tint(c, uGlow, 0.9 * pool(tall + 0.05, f));
  float shapes = max(lead(moon + 0.012, 0.009), max(lead(crowns + 0.012, 0.009), lead(trunk, 0.008)));

  // The water takes most of the blue.
  c = mix(c, bare, cover(lake));
  c = tint(c, uGlow, (0.9 - 0.62 * smoothstep(0.0, 0.62, shore)) * pool(lake + 0.05, f));
  c = tint(c, mix(uInk, uGlow, 0.5), 0.3 * cover(max(solid, -shore)) * step(0.0, shore));
  float wave = abs(fract(shore * 8.0) - 0.5) / 8.0;
  float broken = step(0.5, grain(vec2(v.x * 3.0 + 0.2 * uTime, floor(shore * 8.0) * 3.1)));
  float strokes = max(lead(shore, 0.008) * cover(abs(v.x) - 1.76), 0.7 * lead(wave, 0.0045) * broken * cover(lake + 0.12));
  c = mix(c, uInk, 0.8 * max(max(built * step(shore, 0.0), shapes), strokes));
  return ink(c, cover(sheet));
}

vec4 drawShadow(vec2 q) {
  return vec4(0.0);
}
`

export { ASTROLABE, BRAZIER, MATINEE, PENROSE }
