/** Things that several inked scenes share. */
const PEN = `
// Where a ray from inside the body leaves it. Things that the character wears start there.
vec2 rim(vec2 from, vec2 way) {
  float far = 1.45;

  for (int i = 0; i < 6; i++) {
    far -= max(lookUp(from + way * far).x, 0.0);
  }

  return from + way * far;
}

// How far the eyes are from where they rest. Openings around them follow a part of the way.
vec2 gaze() {
  return 0.5 * (uPlace[0].xy + uPlace[1].xy) - vec2(0.0, uFace.x);
}

float ellipse(vec2 p, vec2 size) {
  float far = length(p / size);
  return far * (far - 1.0) / max(length(p / (size * size)), 1e-3);
}

// Distance beyond a straight edge from a to b. The inside is on the right of the way.
float beyond(vec2 p, vec2 a, vec2 b) {
  vec2 way = normalize(b - a);
  return dot(p - a, vec2(way.y, -way.x));
}

// Distance to the closest point of a star. Its edges are straight.
float spike(vec2 v, float count, float valley, float tip) {
  float open = 0.5 * TAU / count;
  float f = (fract((atan(v.y, v.x) / TAU + 0.5) * count) - 0.5) * 2.0 * open;
  vec2 q = length(v) * vec2(cos(f), abs(sin(f)));
  return beyond(q, vec2(tip, 0.0), valley * vec2(cos(open), sin(open)));
}

// Strokes of a pen along x. Each one has a width of its own, and it changes on the way.
float hatch(vec2 p, float gap, float width) {
  float row = floor(p.y / gap);
  float away = (fract(p.y / gap) - 0.5) * gap;
  away += gap * 0.5 * (grain(vec2(p.x * 2.2, row * 3.7)) - 0.5);
  return line(away, width * (0.45 + 1.1 * grain(vec2(p.x * 3.4 + 7.0, row * 1.9))));
}

// Cuts of a gouge along x. They are wide in the shade and end in a point toward the light.
float gouge(vec2 p, float gap, float share) {
  float row = floor(p.y / gap);
  float away = abs(fract(p.y / gap) - 0.5) * gap;
  float size = gap * 0.5 * clamp(share + 0.5 * (grain(vec2(p.x * 5.0, row * 2.3)) - 0.5), 0.0, 1.2);
  return cover(away - size) * step(0.02, share);
}

// A stroke from a to b that starts wide and ends thin.
float stroke(vec2 p, vec2 a, vec2 b, float width) {
  vec2 way = b - a;
  float t = clamp(dot(p - a, way) / max(dot(way, way), 1e-6), 0.0, 1.0);
  return length(p - a - way * t) - width * (1.0 - 0.8 * t);
}

// Lays a color over a picture. Edges turn gray for a moment and not into a third hue.
vec4 lay(vec3 c, float t, vec4 under) {
  float a = t + under.a * (1.0 - t);
  vec3 below = under.a > 0.0 ? under.rgb / under.a : c;
  return vec4(blend(below, c, t / max(a, 1e-4), 0.5) * a, a);
}
`

/** Yellow scrap metal, inked by hand, with mesas behind it. */
const SCRAPYARD = `
// Short scratches in groups of three. Not every cell has one.
float scratches(vec2 p, float size) {
  vec2 cell = floor(p / size);
  float chance = hash(cell + 3.0);
  vec2 q = turned(hash(cell + 8.0) * 3.0) * ((fract(p / size) - 0.5) * size);
  float reach = size * (0.12 + 0.2 * hash(cell + 5.0));
  float d = 1.0;

  for (int i = 0; i < 3; i++) {
    float k = float(i) - 1.0;
    vec2 a = vec2(-reach * (1.0 - 0.3 * abs(k)), k * size * 0.09);
    d = min(d, stroke(q, a, a + vec2(reach * (1.7 - 0.6 * abs(k)), 0.012), 0.009));
  }

  return chance > 0.42 ? d : 1.0;
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // The glass is the only cold color. A few tired lines hang below it.
  float rough = 0.014 * (grain(e.q * 14.0 + e.side * 5.0) - 0.5);
  under = over(ink(uInk, cover(e.d - 0.062 * rimmed(e) + rough)) * e.alpha, under);
  vec2 u = e.q / max(e.extent, vec2(0.02));
  float low = (0.42 - u.y * 0.8 - u.x * 0.35) * e.extent.y;
  vec3 c = mix(uFelt, uFeltShade, cover(low) * 0.55);
  c = mix(c, uInk, line(fract(e.q.y / 0.045) * 0.045 - 0.022, 0.006) * cover(low + 0.13 * e.extent.y));
  float spark = cover(length((u - vec2(-0.3, -0.45)) * vec2(1.0, 0.7)) * e.extent.x - 0.034);
  c = mix(c, mix(uFelt, vec3(1.0), 0.75), spark * opened(e));
  return over(ink(c, cover(e.d)) * e.alpha, under);
}

// A plate with straight sides. All of them lean a little, and no two are as wide.
struct Plate {
  vec2 from; // offset from its middle
  vec2 size; // half of the width and the height
  float id;
};

Plate plate(vec2 q) {
  q += vec2(0.05 * sin(q.y * 4.1 + 1.0), 0.05 * sin(q.x * 3.3 + 2.0));
  float row = floor(q.y / 0.37);
  float width = 0.46 + 0.26 * hash(vec2(row, 5.0));
  float along = q.x / width + hash(vec2(row, 2.0));
  Plate s;
  s.from = (fract(vec2(along, q.y / 0.37)) - 0.5) * vec2(width, 0.37);
  s.size = vec2(width, 0.37) * 0.5;
  s.id = hash(vec2(floor(along), row) + 7.0);
  return s;
}

// A plate that lies on top of the others.
Plate patched(vec2 q, vec2 at, vec2 size, float lean, float id) {
  return Plate(turned(lean) * (q - at), size, id);
}

float border(Plate s) {
  return box(s.from, s.size, 0.03);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = wrapped(b) - vec2(0.0, uFace.x - uCenter);
  float bent = 0.016 * (grain(q * 9.0) - 0.5);
  float wide = 0.6 * mix(1.0, uFace.y, 0.8);

  // Plates that were put on later. One of them carries the eyes.
  Plate s = plate(q + vec2(0.1, 0.03));
  Plate face = patched(q, vec2(0.0, 0.02), vec2(wide, 0.335), -0.03, 0.5);
  Plate brow = patched(q, vec2(0.36, -0.5), vec2(0.25, 0.16), -0.3, 0.9);
  Plate low = patched(q, vec2(-0.42, 0.55), vec2(0.27, 0.17), 0.16, 0.6);
  float above = min(border(face), min(border(brow), border(low))) + bent;
  float edge = above < 0.0 ? -above : min(-border(s) + bent, above);
  float drop = min(border(patched(q - vec2(0.02, 0.035), vec2(0.36, -0.5), vec2(0.25, 0.16), -0.3, 0.9)),
    border(patched(q - vec2(0.02, 0.035), vec2(-0.42, 0.55), vec2(0.27, 0.17), 0.16, 0.6)));
  drop = min(drop, border(patched(q - vec2(0.015, 0.04), vec2(0.0, 0.02), vec2(wide, 0.335), -0.03, 0.5)));

  if (border(low) < 0.0) {
    s = low;
  }

  if (border(brow) < 0.0) {
    s = brow;
  }

  if (border(face) < 0.0) {
    s = face;
  }

  vec3 local = uBase * (s.id > 0.7 ? 1.08 : s.id < 0.3 ? 0.84 : 1.0);

  // Light has two steps. The shade is flat and its form comes from strokes.
  float form = lit + 0.14 * (s.id - 0.5) + 0.1 * (grain(q * 5.0) - 0.5);
  form -= 0.5 * step(0.0, above) * cover(drop, 0.004);
  vec3 c = mix(local * 0.64, local, cut(form - 0.08));
  c = mix(c, mix(local, uPaper, 0.55), cut(form - 0.93) * cut(edge - 0.03));
  c = mix(c, mix(local, uPaper, 0.6), line(edge - 0.04, 0.009) * step(0.3, form) * step(s.from.y + s.from.x * 0.6, 0.0));

  // Someone counted days on the lower patch with red paint.
  vec2 m = low.from + vec2(0.015, 0.0);
  float mark = 1.0;

  for (int i = 0; i < 4; i++) {
    float k = float(i) - 1.5;
    mark = min(mark, stroke(m, vec2(k * 0.092 + 0.012, -0.1), vec2(k * 0.092 - 0.014, 0.1), 0.026));
  }

  mark = min(mark, stroke(m, vec2(-0.205, 0.07), vec2(0.215, -0.06), 0.027));
  c = mix(c, mix(uAccent, uInk, 0.35 * step(form, 0.08)), cover(mark + 0.014 * (grain(q * 30.0) - 0.4)) * step(border(low), 0.0));

  // Seams, rivets, scratches and the strokes of the shade are all the same ink.
  float fine = mix(0.3, 1.0, detail(0.045));
  float black = 1.0 - cut(edge - 0.013 - 0.012 * grain(q * 7.0));
  float rivet = length(abs(s.from) - s.size + 0.066);
  c = mix(c, mix(local, uPaper, 0.6), cover(rivet - 0.022));
  black = max(black, line(rivet - 0.024, 0.008) * fine);
  black = max(black, cover(length(abs(s.from) - s.size + 0.06) - 0.012) * step(rivet, 0.022) * fine);
  float outside = step(0.0, border(face)) * step(0.035, edge) * step(0.04, rivet) * fine;
  black = max(black, cover(scratches(q + 0.4, 0.37)) * outside);
  black = max(black, cover(scratches(q * vec2(1.0, 1.3) + 2.7, 0.29)) * outside);
  float dark = 0.12 - form;
  float first = hatch(turned(0.85) * q, 0.052, 0.0085) * cut(dark - 0.12 * grain(q * 6.0));
  float second = hatch(turned(-0.5) * q, 0.05, 0.0085) * cut(dark - 0.36 - 0.12 * grain(q * 6.0));
  black = max(black, max(first, second) * mix(0.4, 1.0, detail(0.05)));
  black = max(black, cut(dark - 0.8 + 0.2 * grain(q * vec2(4.0, 13.0))));

  // The line around the character is the widest one. It is heavier on the side of the shade.
  float heavy = 0.036 + 0.03 * smoothstep(0.5, -0.6, lit) + 0.02 * (grain(vec2(b.lap * 40.0, 2.0)) - 0.5);
  black = max(black, cover(-b.skin - heavy));
  return ink(mix(c, uInk, black), cover(b.skin - 0.012));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  bool rod = uWire.x > uWire.y;
  vec3 c = mix(uBase * 0.66, uBase, cut(lit - 0.15));
  c = mix(c, mix(uBase, uPaper, 0.6), cut(lit - 0.82));
  float marks = hatch(rod ? vec2(w.side, w.along) : turned(0.85) * (w.n * uWire.y), 0.045, 0.007);
  c = mix(c, uInk, marks * cut(0.3 - lit));
  return over(ink(c, cover(w.d)), ink(uInk, cover(w.d - 0.032 - 0.008 * sin(w.along * 30.0))));
}

// A mesa: a steep block of rock on a heap of its own stones.
float mesa(vec2 q, vec2 size, float seed) {
  q.x += 0.06 * (grain(vec2(q.y * 7.0, seed)) - 0.5);
  float foot = smoothstep(size.y * 0.5, size.y, q.y);
  float wide = size.x * (0.8 + 0.06 * q.y / size.y + 0.6 * foot * foot + 0.1 * step(size.y * 0.5, q.y));
  float top = q.y - 0.035 * (grain(vec2(q.x * 9.0, seed + 4.0)) - 0.5);
  return max(abs(q.x) - wide, -top) * 0.8;
}

vec4 drawBack() {
  vec4 paint = vec4(0.0);
  vec2 v = vAt;

  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 at = i == 0 ? vec2(0.83, -0.62) : i == 1 ? vec2(-1.02, -0.2) : vec2(1.1, 0.1);
    vec2 size = i == 0 ? vec2(0.2, 1.5) : i == 1 ? vec2(0.26, 1.15) : vec2(0.2, 0.85);
    vec2 q = v - at;
    float d = max(mesa(q, size, k * 7.0 + 2.0), v.y - 0.88);

    // Layers of rock. The left side catches the sun.
    float layer = q.y + 0.03 * grain(vec2(q.x * 5.0, k));
    float band = mod(layer, 0.34);
    bool light = q.x < -size.x * 0.12 + 0.06 * sin(layer * 17.0 + k);
    vec3 c = light ? mix(uAccent, uPaper, 0.1) : uAccent * 0.62;
    c = band < 0.08 ? c * 0.76 : c;
    float black = hatch(vec2(q.y, q.x), 0.052, 0.008) * (light ? 0.0 : 1.0);
    black = max(black, line(band - 0.08, 0.008) + 0.8 * cover(stroke(vec2(q.x, band), vec2(-0.1, 0.2), vec2(-0.09, 0.3), 0.012)));
    paint = over(ink(mix(c, uInk, black), cover(d)), over(ink(uInk, cover(d - 0.026)), paint));
  }

  // Dust rolls over the ground.
  float dust = 1.0;

  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float x = (k - 4.0) * 0.29 + 0.03 * sin(uTime * 0.5 + k * 2.0);
    float r = 0.13 + 0.07 * hash(vec2(k, 4.0));
    dust = min(dust, length((v - vec2(x, 0.95 - 0.05 * hash(vec2(k, 6.0)))) * vec2(1.0, 1.25)) - r);
  }

  dust = max(dust, v.y - 1.0);
  vec3 sand = mix(uBase, uPaper, 0.42);
  sand = v.y > 0.9 + 0.03 * sin(v.x * 9.0) ? mix(uBase, uPaper, 0.12) : sand;
  return over(ink(sand, cover(dust)), over(ink(uInk, cover(dust - 0.026)), paint));
}

vec4 drawShadow(vec2 q) {
  float black = hatch(vec2(q.x, q.y * 0.12), 0.03, 0.008);
  float r = length(q) + 0.2 * (grain(vec2(q.y * 5.0, 3.0)) - 0.5);
  return ink(uInk, cover(r - 0.95, 0.02) * max(black, cover(r - 0.6, 0.02)) * step(q.y, 0.1)) * 1.6;
}
`

/** A small animal in a red cloth, before trees and grass of cut paper. */
const ALTAR = `
// Flat shapes with a black line around them. The line lies outside.
vec4 cutout(vec4 under, float d, vec3 c, float width) {
  return over(ink(c, cover(d)), over(ink(uInk, cover(d - width)), under));
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // Large and round, with one spark. Closed ones are plain strokes.
  float grown = e.d - 0.03 * opened(e) - 0.012;
  vec2 u = e.q / max(e.extent, vec2(0.02));
  float spark = length((e.q - vec2(-0.028, -0.4 * e.extent.y)) * vec2(1.0, 0.85)) - 0.036;
  float low = length((e.q - vec2(0.03, 0.42 * e.extent.y)) * vec2(1.0, 0.85)) - 0.018;
  vec3 c = mix(uInk, uPaper, max(cover(spark), cover(low)) * opened(e));
  return over(ink(c, cover(grown)) * e.alpha, under);
}

// Marks of a language that nobody reads: strokes and dots around a ring.
float rune(vec2 q, float size) {
  q /= size;
  float d = abs(length(q) - 0.42) - 0.075;
  d = min(d, box(q - vec2(0.0, 0.32), vec2(0.075, 0.66), 0.05));
  d = min(d, box(turned(0.8) * (q - vec2(0.0, -0.66)), vec2(0.3, 0.075), 0.05));
  d = min(d, box(turned(-0.8) * (q - vec2(0.0, -0.66)), vec2(0.3, 0.075), 0.05));
  d = max(d, -box(q, vec2(0.16, 0.16), 0.08));
  d = min(d, length(q) - 0.09);
  return min(d, length(abs(q - vec2(0.0, 0.62)) - vec2(0.34, 0.0)) - 0.09) * size;
}

// The outline of the hood. It hangs a little lower on both sides of the face.
float opening(vec2 q) {
  vec2 size = vec2(0.67 * mix(1.0, uFace.y, 0.8), 0.43);
  float r = pow(dot(pow(abs(q / size), vec2(2.5)), vec2(1.0)), 0.4);
  return (r - 1.0) * 0.4;
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  vec2 f = q - 0.7 * gaze() - vec2(0.0, 0.01);
  float face = opening(f) + 0.008 * (grain(q * 7.0) - 0.5);

  // Cloth in one flat color, with a few folds and a hem of small teeth.
  float low = b.at.y - 0.96 + 0.1 * b.at.x * b.at.x;
  float tooth = abs(fract(b.at.x / 0.13) - 0.5) * 0.13;
  float hem = low + 0.19 - tooth * 0.9;
  vec3 c = mix(uBase, uBase * 0.72, cut(-b.n.x * 0.9 + b.n.y * 0.5 - 0.62));
  c = mix(c, uPaper, cover(-hem));
  c = mix(c, uInk, line(hem, 0.014));
  c = mix(c, uInk, line(low + 0.085, 0.01));

  for (int i = 0; i < 4; i++) {
    float side = i < 2 ? -1.0 : 1.0;
    float k = mod(float(i), 2.0);
    vec2 a = vec2(side * (0.72 + 0.12 * k), uFace.x + 0.24 + 0.1 * k);
    c = mix(c, uInk, cover(stroke(b.at, a + vec2(-side * 0.1, 0.36 - 0.1 * k), a, 0.017)));
  }

  // The sign on the chest.
  c = mix(c, uPaper, cover(rune(q - vec2(0.0, 0.63), 0.15)));

  // Bone under the hood, with a shade as flat as everything else.
  c = mix(c, uBase * 0.72, cover(face - 0.075));
  c = mix(c, uInk, cover(face - 0.034));
  c = mix(c, uPaper, cover(face));
  c = mix(c, mix(uPaper, uAccent, 0.24), cover(face) * cover(-opening(f - vec2(0.03, 0.05))));
  vec2 nose = f - 0.3 * gaze() - vec2(0.0, 0.12);
  c = mix(c, uInk, cover(length(nose * vec2(0.8, 1.2)) - 0.028));
  c = mix(c, uInk, cover(-b.skin - 0.042));
  return ink(c, cover(b.skin - 0.012));
}

// Ears stand behind the hood, and short arms and feet lie before the cloth.
vec4 drawFront(vec4 under) {
  vec2 p = undeform(vAt);
  vec2 side = vec2(p.x < 0.0 ? -1.0 : 1.0, 1.0);
  vec2 s = p * side;
  vec2 top = rim(vec2(0.0, uCenter), side * vec2(0.6, -0.8)) * side;
  float ear = length(s - top) - 0.185;
  vec4 paint = cutout(vec4(0.0), ear, uBase, 0.042);
  paint = over(ink(uInk, cover(ear + 0.075)), paint);
  paint = over(ink(uAccent, cover(ear + 0.1)), paint);
  paint = over(under, paint);
  float reach = abs(rim(vec2(0.0, uFace.x + 0.42), vec2(side.x, 0.0)).x);
  vec2 arm = turned(-0.55) * (s - vec2(reach - 0.1, uFace.x + 0.42 + 0.012 * sin(uTime * 1.4)));
  paint = cutout(paint, length(arm * vec2(1.35, 0.95)) - 0.125, uPaper, 0.036);
  float foot = max(length((s - vec2(0.25, 0.945)) * vec2(0.82, 1.35)) - 0.125, p.y - 0.965);
  return cutout(paint, foot, uPaper, 0.034);
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  vec3 c = mix(uBase * 0.72, uBase, cut(lit - 0.12));
  bool rod = uWire.x > uWire.y;
  c = rod || lit < 0.86 ? c : mix(uBase, uPaper, 0.8);
  return over(ink(c, cover(w.d)), ink(uInk, cover(w.d - 0.034)));
}

// A tree is one piece of paper: a trunk and three crowns, each cut with a few straight snips.
float tree(vec2 q, float size, float seed) {
  q /= size;
  float d = max(abs(q.x) - 0.07 + 0.03 * q.y, abs(q.y + 0.35) - 0.36);

  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float base = -0.42 - 0.42 * k;
    float wide = 0.52 - 0.12 * k;
    float tall = 0.7 - 0.08 * k;
    float up = (base - q.y) / tall;
    float snip = abs(fract(q.x * 4.5 + seed + k * 0.4) - 0.5) * 0.16;
    d = min(d, max(abs(q.x) - wide * (1.0 - up), q.y - base - snip) * 0.8);
  }

  return d * size;
}

vec4 drawBack() {
  // Night is a round piece of paper as well.
  vec4 paint = cutout(vec4(0.0), length(vAt - vec2(0.0, -0.24)) - 1.2, uAccent * 0.36, 0.024);
  paint = over(ink(uAccent, line(length(vAt - vec2(0.0, -0.24)) - 1.14, 0.008)), paint);

  for (int i = 0; i < 6; i++) {
    float k = float(i);
    float side = mod(k, 2.0) * 2.0 - 1.0;
    float near = floor(k / 2.0) * 0.5;
    vec2 at = vec2(side * (0.72 + 0.24 * near + 0.05 * hash(vec2(k, 2.0))), 0.62 + 0.24 * near);
    float size = 0.96 - 0.25 * near + 0.08 * hash(vec2(k, 5.0));
    float sway = 0.022 * sin(uTime * 0.9 + k * 1.7) + side * 0.05;
    vec2 q = turned(sway) * (vAt - at);
    float d = tree(q, size, k);
    vec3 c = uAccent * mix(0.62, 1.0, near);

    // The edge of the paper is lighter, and its back lies a little behind.
    paint = over(ink(uInk, cover(tree(q - vec2(0.035 * side, 0.0), size, k) - 0.02)), paint);
    paint = cutout(paint, d, c, 0.022);
    paint = over(ink(mix(c, uPaper, 0.25), cover(abs(d + 0.022) - 0.007) * cover(d)), paint);
  }

  // A round stone with signs along its rim.
  vec2 size = vec2(1.3, 0.12);
  vec2 g = (vAt - vec2(0.0, 0.89)) / size;
  float stone = ellipse(g * size, size);
  float side = ellipse(g * size - vec2(0.0, 0.048), size);
  paint = cutout(paint, min(stone, side), uAccent * 0.5, 0.026);
  paint = over(ink(uAccent, cover(stone)), paint);
  float turn = atan(g.y, g.x) / TAU * 26.0;
  float sign = max(abs(length(g) - 0.86) - 0.07, abs(fract(turn) - 0.5) - 0.2 - 0.12 * sin(floor(turn) * 2.4));
  paint = over(ink(uBase, step(sign, 0.0) * cover(stone)), paint);

  // Candles, with flames that lean and jump.
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float side = i < 2 ? -1.0 : 1.0;
    float outer = mod(k, 2.0);
    vec2 q = vAt - vec2(side * (1.02 + 0.17 * outer), 0.93 - 0.02 * outer);
    float tall = 0.36 - 0.15 * outer - (side > 0.0 ? 0.05 : 0.0);
    float body = box(q + vec2(0.0, tall * 0.5), vec2(0.058, tall * 0.5), 0.03);
    paint = cutout(paint, body, uPaper, 0.026);
    paint = over(ink(mix(uPaper, uAccent, 0.35), cover(body) * step(0.018, q.x)), paint);
    vec2 f = q + vec2(0.015 * sin(uTime * 7.0 + k * 2.0), tall + 0.085);
    float flame = length(vec2(f.x * (1.0 + max(-f.y, 0.0) * 9.0), f.y * 0.72)) - 0.052 - 0.006 * sin(uTime * 11.0 + k);
    paint = cutout(paint, flame, uBase, 0.024);
    paint = over(ink(uPaper, cover(length((f - vec2(0.0, 0.016)) * vec2(1.0, 0.8)) - 0.024)), paint);
  }

  return paint;
}

vec4 drawShadow(vec2 q) {
  return ink(uInk, cover(length(q) - 0.8, 0.02)) * 1.2;
}
`

/** An old woodcut: bone, rust and solid black, lit by a torch. */
const CRYPT = `
// Light of the torch on the body, from -1 to 1.
float torchlight(Body b) {
  vec2 torch = mix(vec2(0.35, uTop - 0.35), uPom.xy, uPom.w);
  return dot(b.n, normalize(vec3(torch - b.at + vec2(0.25, 0.0), 0.62)));
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // Nothing is in the sockets. Their corners are hard, and a rim of bone parts them from the dark.
  vec2 u = e.q / max(e.extent, vec2(0.02));
  float corner = max(abs(u.x) * 0.62 + abs(u.y) * 0.62 - 0.98, max(abs(u.x), abs(u.y)) - 1.02);
  float hard = max(e.d - 0.03, corner * min(e.extent.x, e.extent.y));
  float d = mix(e.d - 0.012, hard, opened(e));
  under = over(ink(uPaper, cover(d - 0.05 * rimmed(e))) * e.alpha, under);
  float crack = stroke(e.q, vec2(e.side * 0.02, e.extent.y), vec2(e.side * 0.035, e.extent.y + 0.16), 0.018);
  under = over(ink(uInk, cover(crack) * opened(e)) * e.alpha, under);
  return over(ink(uInk, cover(d)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  float level = torchlight(b);

  // Planes with straight borders catch the light as a whole.
  Piece s = piece(q + vec2(0.17, 0.4), 0.36, 0.95);
  float plane = level + 0.3 * (s.id - 0.5) + 0.05 * (grain(q * 21.0) - 0.5);

  // Bone around the sockets stays clear of the shade.
  vec2 f = q - 0.8 * gaze();
  vec2 size = vec2(0.6 * mix(1.0, uFace.y, 0.8), 0.33);
  vec2 a = abs(f - vec2(0.0, 0.02)) / size;
  float mask = max(max(a.x, a.y), (a.x + a.y) * 0.68) - 1.0;
  mask += 0.1 * (grain(q * 9.0) - 0.5);
  float dark = mix(0.6 - plane, -0.3 - 0.75 * plane, cut(-mask));

  // A leather hood ends in a ragged edge above the brow and below the jaw.
  float hood = min(q.y + 0.42 + 0.1 * abs(f.x) + 0.07 * (grain(vec2(q.x * 7.0, 2.0)) - 0.5), 0.52 - q.y + 0.2 * f.x * f.x);
  bool leather = hood < 0.0;
  vec3 local = leather ? uBase : uPaper;
  local *= 0.94 + 0.09 * step(0.45, grain(q * vec2(9.0, 26.0)));
  vec3 c = local;

  // Between light and shade there are only cuts, and they follow the form.
  vec2 way = normalize(b.n.xy + 1e-4);
  float along = dot(q, vec2(-way.y, way.x));
  float share = smoothstep(-0.34, 0.06, dark);
  float black = gouge(turned(0.7) * q, 0.047, share * 1.02 - 0.12);
  black = max(black, cut(dark));

  // Cracks in the bone, a seam in the leather and the edge of the hood.
  float seam = abs(hood) - 0.018 - 0.014 * grain(q * 12.0);
  black = max(black, cover(seam));
  float stitch = max(abs(hood + 0.06) - 0.009, abs(fract(q.x / 0.085) - 0.5) * 0.085 - 0.022);
  black = max(black, cover(stitch));
  float crack = abs(q.x + 0.1 * sin(q.y * 9.0) + 0.05 * sin(q.y * 23.0) - 0.19) - 0.012 * smoothstep(-0.1, -0.4, q.y);
  black = max(black, cover(crack) * step(-0.42, q.y) * step(q.y, -0.2));

  // Folds of the cloak are a few cuts in the dark. A buckle holds it.
  vec2 g = vec2(q.x * (1.0 - 0.35 * (q.y - 0.5)), q.y);
  float fold = gouge(vec2(g.y, g.x + 0.06 * sin(g.y * 6.0)), 0.115, 0.42 * smoothstep(-1.05, 0.25, level) - 0.09);
  float cloth = step(0.03, q.y - 0.52 - 0.2 * f.x * f.x);
  c = mix(c, uBase, cloth);
  black = mix(black, min(black, 1.0 - fold), cloth);
  vec2 k = q - vec2(0.0, 0.66);
  float buckle = max(abs(k.x) * 0.8 + abs(k.y), max(abs(k.x), abs(k.y)) * 1.3) - 0.105;
  black = max(black, cover(buckle - 0.035));
  c = mix(c, uPaper, cover(buckle));
  black = mix(black, cover(0.025 - abs(buckle + 0.055)), cover(buckle));
  black = max(black, cover(-b.skin - 0.045 - 0.03 * grain(vec2(b.lap * 60.0, 1.0))));

  // The outline has corners. An edge of light keeps it apart from a dark page.
  float turn = b.lap * 17.0;
  float notch = (0.5 - abs(fract(turn) - 0.5)) * 0.11 * (0.4 + 0.6 * hash(vec2(floor(turn), 6.0)));
  float d = b.skin + 0.03 - notch * 0.6;
  c = mix(c, uInk, black);
  float shine = 0.007 + 0.011 * smoothstep(-0.2, 0.7, level);
  c = mix(c, level > 0.25 ? uPaper : uBase, cover(abs(d + shine) - shine) * step(0.2, grain(vec2(b.lap * 34.0, 5.0)) + 0.1));
  return ink(c, cover(d));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  bool rod = uWire.x > uWire.y;

  vec2 away = uPom.xy - uPoints[0].xy;
  bool burns = uMark.w > 0.5 || uWire.y > 0.12;

  if (!rod && burns && uWire.w < 0.5 && dot(away, away) < 1e-4) {
    // The flame. Its middle is bare paper. Dots of a symbol do not burn.
    vec2 q = (vAt - uPom.xy) / uWire.y;
    float lick = 0.24 * sin(q.y * 3.0 + uTime * 9.0) * smoothstep(0.4, -1.6, q.y);
    float tall = q.y < 0.0 ? 0.56 : 1.0;
    float narrow = 1.0 + 0.55 * max(-q.y, 0.0);
    float d = length(vec2((q.x + lick) * narrow, q.y * tall)) - 1.15;
    vec4 paint = over(ink(uBase, cover(d * uWire.y)), ink(uInk, cover((d - 0.32) * uWire.y)));
    float core = length(vec2((q.x + lick * 0.7) * narrow, q.y * tall - 0.14)) - 0.66;
    return over(ink(uPaper, cover(core * uWire.y)), paint);
  }

  vec3 c = uBase;
  float black = gouge(rod ? vec2(w.side * uWire.y, w.along) : turned(0.7) * (w.n * uWire.y), 0.05, 0.55 - lit);
  black = max(black, cut(-0.25 - lit));
  return over(ink(mix(c, uInk, black), cover(w.d)), ink(uInk, cover(w.d - 0.028)));
}

// What is left of an arch. Its stones follow the curve.
vec4 ruin(vec2 v) {
  float side = v.x < 0.0 ? -1.0 : 1.0;
  vec2 q = vec2(abs(v.x), v.y + 0.3);
  float middle = 1.16;
  float far = q.y < 0.0 ? length(q) - middle : q.x - middle;
  float along = q.y < 0.0 ? -atan(-q.y, q.x) * middle : q.y;
  float row = floor(along / 0.27);
  float end = side < 0.0 ? -1.4 : -0.4;

  if (row * 0.27 < end - 0.1 * hash(vec2(row, side)) || v.y > 0.97) {
    return vec4(0.0);
  }

  // A pillar has two stones side by side in every second row.
  float shift = 0.02 * (hash(vec2(row, side + 5.0)) - 0.5);
  float edge = 0.18 - abs(far - shift);
  float joint = min(fract(along / 0.27), 1.0 - fract(along / 0.27)) * 0.27;
  float split = mod(row, 2.0) < 0.5 ? abs(far - shift + 0.03) : 1.0;
  float rough = 0.02 * (grain(v * 13.0) - 0.5);
  float stone = min(edge, min(joint, split)) + rough;

  // The torch lights the inner side.
  float light = 0.55 - far * 2.2 - 0.32 * along + 0.25 * (hash(vec2(row, side + 9.0)) - 0.5);
  vec3 c = mix(uAccent * 0.8, uAccent, step(0.4, light));
  float bright = gouge(vec2(far, along), 0.038, 0.62 * light - 0.12) * step(far, 0.06);
  c = mix(c, uPaper, bright);
  float black = max(1.0 - cut(stone - 0.014), gouge(turned(0.7) * v, 0.045, 0.75 - light));
  return ink(mix(c, uInk, black), cover(-edge - rough));
}

vec4 drawBack() {
  vec4 paint = ruin(vAt);

  // Flagstones lead away from the viewer.
  vec2 size = vec2(1.42, 0.12);
  vec2 q = vAt - vec2(0.0, 0.94);
  float d = ellipse(q, size) + 0.03 * (grain(vec2(vAt.x * 6.0, 3.0)) - 0.5);
  float deep = clamp((q.y + size.y) / (2.0 * size.y), 0.0, 1.0);
  float row = floor(deep * deep * 2.0 + deep * 1.6);
  float gap = min(fract(deep * deep * 2.0 + deep * 1.6), 1.0) * 0.07;
  float x = q.x / mix(0.75, 1.15, deep) / 0.34 + 0.5 * mod(row, 2.0);
  float joint = min(min(fract(x), 1.0 - fract(x)) * 0.34, gap);
  float light = 1.0 - abs(q.x - 0.35) + 0.3 * (hash(vec2(floor(x), row)) - 0.5);
  vec3 c = mix(uAccent, uPaper, step(0.72, light) * 0.85);
  float black = max(1.0 - cut(joint - 0.012), gouge(vec2(q.x, q.y), 0.024, 0.95 - light));
  return over(ink(mix(c, uInk, black), cover(d)), paint);
}

vec4 drawShadow(vec2 q) {
  float black = gouge(vec2(q.x, q.y * 0.12), 0.028, 1.15 - length(q));
  return ink(uInk, max(black * step(length(q), 0.95), cover(length(q) - 0.74, 0.03))) * 1.5;
}
`

/** Clean cel shading with headphones, before a burst that jumps with the beat. */
const BACKBEAT = `
// 1 on the beat, and then it fades.
float beat() {
  return exp(-fract(uTime * 1.7) * 4.5);
}

// Printed dots that grow with the tone, from 0 to 1.
float dots(vec2 p, float gap, float tone) {
  vec2 q = turned(0.78) * p / gap;
  return cover((length(fract(q) - 0.5) - 0.74 * sqrt(clamp(tone, 0.0, 1.0))) * gap);
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  float grown = e.d - 0.012 - 0.012 * opened(e);
  float spark = length((e.q - vec2(-0.03, -0.38 * e.extent.y)) * vec2(1.0, 0.8)) - 0.036;
  float low = length((e.q - vec2(0.03, 0.45 * e.extent.y)) * vec2(1.0, 0.8)) - 0.018;
  vec3 c = mix(uFelt, uPaper, max(cover(spark), cover(low)) * opened(e));
  return lay(c, cover(grown) * e.alpha, under);
}

// A bolt with straight sides.
float bolt(vec2 q, float size) {
  q /= size;
  vec2 a = vec2(-0.1, -1.0);
  vec2 c = vec2(0.48, -1.0);
  vec2 d = vec2(0.05, 0.16);
  vec2 e = vec2(-0.56, 0.16);
  float high = max(max(beyond(q, a, c), beyond(q, c, d)), max(beyond(q, d, e), beyond(q, e, a)));
  vec2 f = vec2(-0.12, -0.24);
  vec2 g = vec2(0.62, -0.24);
  vec2 h = vec2(-0.3, 1.05);
  return min(high, max(max(beyond(q, f, g), beyond(q, g, h)), beyond(q, h, f))) * size;
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  float form = dot(b.n, normalize(vec3(-0.5, -0.62, 0.6)));

  // Two tones with a hard border. Dots of the dark one run a little into the light.
  vec3 shade = uBase * vec3(0.76, 0.62, 0.7);
  float border = form - 0.16;
  float dark = cut(-border);
  dark = max(dark, dots(q, 0.062, 0.62 * (1.0 - smoothstep(0.0, 0.3, border))) * detail(0.05));
  vec3 c = mix(uBase, shade, dark);

  // Shine is a shape too: a wide streak and a thin one.
  vec2 r = b.at - vec2(0.0, uCenter);
  float curve = abs(-b.skin - 0.15);
  float angle = atan(r.y, r.x);
  float streak = max(curve - 0.045, max(angle + 1.95, -2.62 - angle) * 0.9);
  streak = min(streak, max(curve - 0.045, max(angle + 1.72, -1.84 - angle) * 0.9));
  c = blend(c, uGlow, cover(streak), 0.5);

  // A sprayed sign beside the belly.
  float mark = bolt(turned(-0.2) * (q - vec2(0.53, 0.5)), 0.2);
  c = blend(c, uInk, cover(mark - 0.03), 0.5);
  c = blend(c, uGlow, cover(mark), 0.5);
  float heavy = 0.036 + 0.018 * smoothstep(0.3, -0.7, form);
  return ink(blend(c, uInk, cover(-b.skin - heavy), 0.5), cover(b.skin - 0.012));
}

// Headphones follow the outline of any body.
vec4 drawFront(vec4 under) {
  vec2 p = undeform(vAt);
  float side = p.x < 0.0 ? -1.0 : 1.0;
  float d = lookUp(p).x;
  float level = uFace.x + 0.02;
  vec2 ear = rim(vec2(0.0, level), vec2(side, 0.0));
  ear.x = clamp(ear.x, -1.1, 1.1);
  float band = max(abs(d - 0.052) - 0.042, p.y - level);
  vec3 c = mix(uAccent, uAccent * vec3(0.7, 0.72, 0.86), cut(-(d - 0.045)));
  vec4 paint = lay(c, cover(band), lay(uInk, cover(band - 0.03), under));

  // Cups with a pad on the inner side. They press a little on every beat.
  vec2 q = (p - ear) * vec2(side, 1.0) - vec2(0.06 + 0.02 * beat(), 0.0);
  float pad = box(q + vec2(0.085, 0.0), vec2(0.062, 0.235), 0.055);
  float cup = box(q - vec2(0.03, 0.0), vec2(0.09, 0.2), 0.08);
  paint = lay(uInk, cover(min(pad, cup) - 0.032), paint);
  paint = lay(uInk * 1.9, cover(pad), paint);
  paint = lay(uInk, cover(cup - 0.026), paint);
  c = mix(uAccent, uAccent * vec3(0.7, 0.72, 0.86), cut(q.y * 0.9 + q.x * 0.8 - 0.08));
  c = mix(c, uPaper, cover(box(q - vec2(0.035, -0.115), vec2(0.03, 0.028), 0.02)));
  c = blend(c, uGlow, cover(box(q - vec2(0.045, 0.045), vec2(0.022, 0.075), 0.02)), 0.5);
  return lay(c, cover(cup), paint);
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  vec3 c = mix(uBase * vec3(0.76, 0.62, 0.7), uBase, cut(lit - 0.12));
  c = mix(c, uPaper, cut(lit - 0.9));
  return lay(c, cover(w.d), ink(uInk, cover(w.d - 0.032)));
}

vec4 drawBack() {
  float jump = 1.0 + 0.045 * beat();
  vec2 v = (vAt - vec2(0.0, -0.34)) / jump;
  v.y *= v.y > 0.0 ? 1.14 : 1.0;
  float point = floor((atan(v.y, v.x) / TAU + 0.5) * 16.0);
  float d = spike(v, 16.0, 1.12, mix(1.52, 1.12, 0.45 * hash(vec2(point, 3.0))));
  vec4 paint = lay(uGlow, cover(d), ink(uInk, cover(d - 0.034)));

  // Dots gather below, and lines run toward the points.
  float tone = smoothstep(-0.5, 0.9, vAt.y) * 0.62;
  paint = lay(uBase, dots(vAt, 0.085, tone) * cover(d + 0.03), paint);
  float turn = atan(v.y, v.x) / TAU * 48.0;
  float i = floor(turn);
  float from = 0.92 + 0.3 * hash(vec2(i, 8.0)) - 0.12 * beat() + 0.5 * step(abs(v.x), -0.36 * v.y);
  float wide = 0.34 * hash(vec2(i, 2.0)) * smoothstep(from, from + 0.42, length(v));
  float ray = (abs(fract(turn) - 0.5) - wide) * length(v) * TAU / 48.0;
  paint = lay(uInk, cover(ray) * step(from, length(v)) * cover(d + 0.02), paint);

  // Sound leaves the cups on both sides.
  vec2 s = vec2(abs(vAt.x), vAt.y - uFace.x - 0.02);

  for (int k = 0; k < 2; k++) {
    float far = 0.3 + 0.12 * float(k) + 0.04 * beat();
    float arc = max(abs(length(s - vec2(0.93, 0.0)) - far) - 0.02 - 0.012 * beat(), abs(s.y) - 0.62 * (s.x - 0.93));
    paint = lay(uAccent, cover(arc), lay(uInk, cover(arc - 0.026), paint));
  }

  return paint;
}

vec4 drawShadow(vec2 q) {
  return ink(uInk, max(cover(length(q) - 0.74, 0.02), dots(vAt, 0.05, 1.2 - length(q)) * step(length(q), 1.0)));
}
`

/** A round sheet of rice paper with brush lines, a blue wash and flowers. */
const RICEPAPER = `
// A brush runs out of ink. It covers everything at first and leaves stripes at the end.
float bristles(float across, float along, float dry) {
  float hair = grain(vec2(across * 5.0, along * 1.3)) * 0.6 + grain(vec2(across * 13.0 + 7.0, along * 2.6)) * 0.4;
  return smoothstep(dry - 0.07, dry + 0.07, hair + 0.18);
}

// One stroke from a to b. It presses down at the start and lifts toward the end.
float brush(vec2 p, vec2 a, vec2 b, float bend, float width) {
  vec2 way = b - a;
  float far = length(way);
  way /= far;
  vec2 q = p - a;
  float t = dot(q, way) / far;
  float s = dot(q, vec2(-way.y, way.x)) - bend * 4.0 * t * (1.0 - t);
  float end = max(max(-t, t - 1.0) * far, 0.0);
  t = clamp(t, 0.0, 1.0);
  float wide = width * mix(1.0, 0.16, t * t) * (0.6 + 0.4 * smoothstep(0.0, 0.12, t));
  wide *= 0.82 + 0.36 * grain(vec2(t * far * 11.0, a.x * 31.0 + a.y * 17.0));
  float full = cover(length(vec2(s, end * 1.6)) - wide, 0.007);
  return full * mix(1.0, bristles(s / width, t * far * 5.0, 0.62), smoothstep(0.4, 1.0, t));
}

// A thin color that dries darker at its border. The field is positive where it is wet.
vec3 wash(vec3 c, vec3 pigment, float field, float strength) {
  float wet = smoothstep(-0.03, 0.05, field);
  float pool = exp(-pow((field - 0.05) / 0.06, 2.0));
  return mix(c, pigment, wet * strength * (0.72 + 0.5 * pool));
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // One dab of the brush.
  float rough = 0.03 * (grain(e.q * 16.0 + e.side * 4.0) - 0.5);
  float d = e.d - 0.014 + rough;
  float hair = bristles(e.q.x * 14.0, e.q.y * 3.0, 0.42);
  float black = cover(d, 0.008) * mix(1.0, hair, 0.55 * smoothstep(0.1, 1.0, e.q.y / max(e.extent.y, 0.02)) * opened(e));
  return over(ink(uFelt, black) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  float cloud = fbm(q * 2.3 + 3.0);
  vec3 c = mix(uPaper, vec3(1.0), 0.55);

  // Two pale layers of the same pigment. The brow stays bare paper.
  float bare = -b.skin - 0.05 - 0.06 * grain(q * 5.0);
  c = wash(c, uBase, min(q.y * 0.75 + q.x * 0.28 + 0.4 * cloud + 0.02, bare), 0.34);
  c = wash(c, uBase, min(q.y * 0.9 + q.x * 0.35 + 0.55 * cloud - 0.52, bare - 0.05), 0.42);
  c *= 0.985 + 0.03 * grain(q * vec2(90.0, 60.0));

  // The shade is left to a few lines that follow the outline.
  float black = 0.0;
  float lap = b.lap;

  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float from = 0.99 + 0.035 * k;
    float t = fract(lap - from + 1.0) / (0.17 - 0.025 * k);
    float away = -b.skin - 0.15 - 0.085 * k - 0.05 * t;
    float wide = 0.017 * (1.0 - 0.85 * t) * (0.5 + 0.5 * smoothstep(0.0, 0.12, t));
    black = max(black, cover(abs(away) - wide, 0.006) * step(t, 1.0) * bristles(away * 40.0, t * 5.0, 0.7 * t));
  }

  // Two strokes make the outline. Both begin on the crown and end thin below.
  for (int i = 0; i < 2; i++) {
    float t = i == 0 ? (0.765 - lap) / 0.5 : fract(lap - 0.73) / 0.47;
    float press = (0.5 + 0.5 * smoothstep(0.0, 0.05, t)) * mix(1.0, 0.2, smoothstep(0.0, 1.0, t));
    float wide = (i == 0 ? 0.058 : 0.044) * press * (0.8 + 0.4 * grain(vec2(lap * 34.0, float(i) * 9.0)));
    float away = b.skin + 0.02;
    float hair = mix(1.0, bristles(away * 17.0, lap * 42.0, 0.66), smoothstep(0.3, 0.95, t));
    black = max(black, cover(abs(away) - wide, 0.007) * step(0.0, t) * step(t, 1.0) * hair);
  }

  // Ink reaches beyond the paper of the body.
  c = mix(c, uInk, black * 0.94);
  return ink(c, cover(b.skin + min(0.0, 1.0 - 2.0 * black)));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  bool rod = uWire.x > uWire.y;
  float t = rod ? w.along / max(uWire.x, 0.01) : 0.0;
  float thin = uWire.y * (0.42 * t + 0.1 * grain(vec2(w.along * 14.0, 2.0)));
  float d = w.d + thin;
  vec3 c = mix(uBase, uPaper, 0.22 * smoothstep(0.3, 1.0, lit));
  float hair = rod ? bristles(w.side * 0.9, w.along * 5.0, 0.52 * smoothstep(0.55, 1.0, t)) : 1.0;
  vec4 paint = ink(c, cover(d, 0.007) * mix(0.6, 1.0, hair));

  // A line of ink along the lower side, heavier at the start.
  vec2 s = w.n - vec2(0.1, 0.2) * 0.5;
  float edge = abs(d) - 0.014 * (1.15 - 0.7 * t) * (0.7 + 0.5 * smoothstep(-0.6, 0.8, dot(w.n, vec2(0.5, 0.85))));
  return over(ink(uInk, cover(edge, 0.006) * 0.94), paint);
}

// Five petals with a pale middle.
vec4 blossom(vec4 under, vec2 q, float size, vec3 pigment, float lean) {
  float turn = atan(q.y, q.x) + lean;
  float part = floor(turn / TAU * 5.0 + 0.5);
  float a = turn - part * TAU / 5.0;
  vec2 u = length(q) * vec2(cos(a), sin(a)) - vec2(size * 0.58, 0.0);
  float notch = 0.12 * size * smoothstep(0.3 * size, 0.0, abs(u.y)) * step(0.0, u.x);
  float d = ellipse(u, vec2(size * 0.46, size * 0.36)) + notch;
  vec3 c = mix(mix(uPaper, vec3(1.0), 0.6), pigment, 0.2 + 0.5 * smoothstep(-0.2 * size, 0.45 * size, u.x));
  float thread = cover(abs(d) - 0.0085 * (0.35 + 1.1 * grain(vec2(turn * 5.0, part))), 0.005);
  vec4 paint = over(ink(c, cover(d, 0.006)), under);
  paint = over(ink(uInk, thread * 0.85), paint);
  float middle = length(q) - size * 0.13;
  return over(ink(uAccent, cover(middle, 0.008)), paint);
}

vec4 drawBack() {
  vec2 v = vAt - vec2(0.0, -0.4);
  float d = length(v) - 1.445 + 0.022 * (grain(v * 6.0) - 0.5) + 0.012 * (grain(v * 27.0) - 0.5);

  if (d > 0.02) {
    return vec4(0.0);
  }

  // Long fibers lie in the sheet, some darker and some lighter than it.
  vec2 u = v + 0.12 * vec2(grain(v * 2.1), grain(v * 2.1 + 30.0));
  float dark = smoothstep(0.8, 0.95, grain(turned(0.5) * u * vec2(95.0, 7.0)));
  dark = max(dark, smoothstep(0.82, 0.95, grain(turned(-0.9) * u * vec2(110.0, 9.0) + 40.0)));
  float light = smoothstep(0.78, 0.95, grain(turned(1.7) * u * vec2(80.0, 6.0) + 9.0));
  vec3 c = uPaper * (0.97 + 0.05 * fbm(v * 3.0));
  c = mix(c, uAccent, 0.16 * dark + 0.2 * smoothstep(-0.09, 0.0, d));
  c = mix(c, vec3(1.0), 0.3 * light);

  // A far ridge of one stroke, and mist where it ends.
  float ridge = v.y + 0.62 + 0.26 * sin(v.x * 2.4 + 0.7) + 0.09 * sin(v.x * 6.1) + 0.035 * sin(v.x * 15.0);
  float side = smoothstep(0.32, 0.6, abs(v.x + 0.02));
  c = mix(c, uBase, 0.2 * smoothstep(-0.012, 0.012, ridge) * smoothstep(0.42, 0.0, ridge) * side);
  float press = 0.012 * (0.3 + grain(vec2(v.x * 5.0, 1.0)));
  c = mix(c, uInk, 0.62 * cover(abs(ridge) * 0.75 - press, 0.006) * side * bristles(ridge * 60.0, v.x * 6.0, 0.5));
  vec4 paint = vec4(c, 1.0);

  // Grass and flowers grow behind the character.
  for (int i = 0; i < 10; i++) {
    float k = float(i);
    float s = mod(k, 2.0) * 2.0 - 1.0;
    float far = floor(k / 2.0);
    float sway = 0.03 * sin(uTime * 0.8 + k * 1.3);
    vec2 top = vec2(s * (1.3 - 0.13 * far) + sway, 0.3 - 0.22 * far + 0.16 * hash(vec2(k, 3.0)));
    float bend = -s * (0.07 + 0.05 * hash(vec2(k, 5.0)));
    paint = over(ink(uInk, brush(vAt, vec2(s * (0.98 - 0.05 * far), 0.92), top, bend, 0.022) * 0.9), paint);
  }

  for (int i = 0; i < 6; i++) {
    float k = float(i);
    float s = mod(k, 2.0) * 2.0 - 1.0;
    float far = floor(k / 2.0);
    vec2 at = far < 0.5 ? vec2(1.17, -0.2) : far < 1.5 ? vec2(1.13, 0.27) : vec2(0.97, -0.56);
    at = at * vec2(s, 1.0) + vec2(0.025 * sin(uTime * 0.8 + k * 1.3), 0.09 * s);
    float size = far < 0.5 ? 0.215 : far < 1.5 ? 0.15 : 0.12;
    paint = blossom(paint, vAt - at, size, far > 0.5 && far < 1.5 ? uAccent : uBase, k * 0.8);
  }

  // Petals ride on the wind.
  for (int i = 0; i < 8; i++) {
    float k = float(i);
    float t = fract(uTime * 0.045 + k / 8.0);
    vec2 at = vec2(mix(-1.35, 1.35, t), -0.75 - 0.62 * hash(vec2(k, 4.0)) + 0.16 * sin(t * 9.0 + k * 2.0));
    vec2 q = turned(k * 2.1 + t * 7.0) * (vAt - at);
    float petal = ellipse(q, vec2(0.062, 0.036)) + 0.014 * smoothstep(0.02, 0.0, abs(q.y)) * step(0.02, q.x);
    float shown = smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.9, t);
    vec3 tint = mix(mix(uPaper, vec3(1.0), 0.6), uBase, 0.5 * smoothstep(-0.05, 0.05, q.x));
    paint = over(ink(tint, cover(petal, 0.005) * shown), paint);
    paint = over(ink(uInk, cover(abs(petal) - 0.005, 0.004) * shown * 0.85), paint);
  }

  return paint * cover(d, 0.008);
}

vec4 drawShadow(vec2 q) {
  // Two flat strokes in thinned ink.
  float first = brush(vAt, vec2(-1.02, 0.955), vec2(1.12, 0.975), 0.012, 0.05);
  float second = brush(vAt, vec2(0.86, 1.0), vec2(-0.5, 1.02), 0.004, 0.022);
  float sheet = cover(length(vAt - vec2(0.0, -0.4)) - 1.42, 0.02);
  return ink(uInk, max(first * 0.42, second * 0.3) * sheet) * 1.6;
}
`

/** A page of a manuscript with a halo of gold and a border of vines. */
const MARGINALIA = `
vec4 inked(vec4 under, float d, vec3 c, float width) {
  return over(ink(c, cover(d)), over(ink(uInk, cover(d - width)), under));
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // The white of the eye is bare parchment. Lids are two lines of a pen.
  under = over(ink(uInk, cover(e.d - 0.036 * mix(0.6, 1.0, opened(e)))) * e.alpha, under);
  vec2 look = clamp(gaze() * 0.35, vec2(-0.022), vec2(0.022));
  float pupil = length((e.q - look) * vec2(1.0, 0.72)) - 0.46 * e.extent.x;
  vec3 c = mix(uFelt, uInk, cover(pupil) * opened(e));
  c = mix(c, uFelt, cover(length(e.q - look + vec2(0.012, 0.024)) - 0.014) * opened(e));
  under = over(ink(c, cover(e.d)) * e.alpha, under);
  vec2 lid = e.q + vec2(0.0, e.extent.y + 0.085);
  float brow = abs(lid.y + 1.1 * lid.x * lid.x - 0.02) - 0.011 * (1.0 - smoothstep(0.5, 1.25, abs(lid.x) / max(e.extent.x, 0.02)));
  float shown = step(abs(lid.x), 1.25 * e.extent.x) * opened(e);
  return over(ink(uInk, cover(brow) * shown) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  float side = dot(b.n, normalize(vec3(0.75, 0.42, 0.5)));

  // Flat pigment. A little parchment shows where the brush was dry.
  vec3 c = uBase * (0.97 + 0.06 * step(0.5, grain(q * vec2(5.0, 17.0))));
  c = mix(c, mix(uBase, uPaper, 0.4), step(0.86, grain(q * vec2(31.0, 47.0))) * 0.55);

  // A band of blue and gold runs around the hem. The robe under it is bare parchment.
  float low = 0.96 - b.at.y - 0.13 * b.at.x * b.at.x;
  float hem = abs(low - 0.42) - 0.1;
  vec2 g = vec2((fract(b.at.x / 0.2 + 0.5) - 0.5) * 0.2, low - 0.42);
  float jewel = abs(g.x) * 0.9 + abs(g.y) - 0.062;
  vec3 robe = uPaper * (0.95 + 0.08 * step(0.5, grain(q * vec2(17.0, 5.0))));
  c = mix(c, robe, cover(low - 0.42));
  c = mix(c, uAccent, cover(hem));
  c = mix(c, uGlow, max(cover(abs(hem) - 0.02), cover(jewel)));
  float black = max(line(abs(hem) - 0.026, 0.008), line(jewel - 0.008, 0.008));
  c = mix(c, uPaper, cover(length(vec2(abs(g.x) - 0.1, g.y)) - 0.017));

  // The folds and the shade are cut into the wood.
  for (int i = 0; i < 7; i++) {
    float k = float(i);
    float x = (k - 3.0) * 0.24 + 0.05 * sin(k * 4.0);
    float tall = 0.2 + 0.1 * hash(vec2(k, 2.0));
    vec2 foot = vec2(x, 0.96 - 0.55 - 0.13 * x * x - uFace.x);
    black = max(black, cover(stroke(q, foot, foot + vec2(-0.12 * x, -tall), 0.015)) * cover(0.55 - low));
    foot.y += 0.26;
    black = max(black, cover(stroke(q, foot, foot + vec2(0.16 * x, 0.12 + 0.6 * tall), 0.017)) * cover(low - 0.29));
  }

  float share = smoothstep(0.3, 1.0, side + 0.12 * (grain(q * 6.0) - 0.5));
  black = max(black, gouge(turned(0.35) * q, 0.046, share * 0.78) * mix(0.5, 1.0, detail(0.045)));
  float heavy = 0.026 + 0.016 * smoothstep(-0.2, 0.9, side) + 0.01 * grain(vec2(b.lap * 50.0, 2.0));
  black = max(black, cover(-b.skin - heavy));
  return ink(mix(c, uInk, black), cover(b.skin - 0.012));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  float black = gouge(turned(0.35) * (vAt - uPom.xy), 0.034, 0.5 - lit) * detail(0.04);
  return over(ink(mix(uBase, uInk, black), cover(w.d)), ink(uInk, cover(w.d - 0.024)));
}

// A vine along x. Leaves and berries change sides on the way.
vec4 vine(vec4 under, vec2 q, float seed) {
  float pitch = 0.29;
  float i = floor(q.x / pitch);
  float side = mod(i, 2.0) * 2.0 - 1.0;
  vec2 g = vec2(q.x - (i + 0.5) * pitch, q.y * side);
  float stem = abs(q.y + side * 0.042 * sin(fract(q.x / pitch) * 0.5 * TAU)) - 0.0085;
  float twig = max(abs(g.x + 0.012) - 0.006, abs(g.y) - 0.04);
  under = over(ink(uInk, cover(min(stem, twig))), under);

  // One leaf has three points.
  vec2 l = g - vec2(-0.012, 0.03);
  float leaf = ellipse(l - vec2(0.0, 0.036), vec2(0.026, 0.052));
  vec2 m = turned(l.x < 0.0 ? -0.95 : 0.95) * l;
  leaf = min(leaf, ellipse(m - vec2(0.0, 0.034), vec2(0.024, 0.046)));
  vec3 c = hash(vec2(i, seed)) > 0.5 ? uBase : uAccent;
  under = inked(under, leaf, c, 0.011);
  under = over(ink(uInk, cover(max(abs(l.x) - 0.004, abs(l.y - 0.02) - 0.03))), under);
  vec2 a = vec2(abs(g.x) - 0.5 * pitch, q.y * side * sign(g.x) - 0.062);
  return inked(under, length(a) - 0.022, uGlow, 0.011);
}

vec4 drawBack() {
  vec2 v = vAt - vec2(0.0, -0.385);
  float rough = 0.02 * (grain(v * 8.0) - 0.5) + 0.012 * (grain(v * 31.0) - 0.5);
  vec2 size = vec2(1.4, 1.43);
  float page = box(v, size, 0.03) + rough;

  if (page > 0.05) {
    return vec4(0.0);
  }

  // Parchment has pores, stains and lines that were ruled before the painter came.
  float stain = fbm(v * 1.7 + 4.0);
  vec3 c = uPaper * (0.93 + 0.13 * stain);
  c = mix(c, uGlow, 0.1 * smoothstep(0.5, 0.75, stain) + 0.3 * smoothstep(-0.1, 0.0, page) * (0.5 + stain));
  c = mix(c, uGlow * 0.62, 0.32 * step(0.86, grain(v * 58.0)) * step(0.5, grain(v * 5.0 + 9.0)));
  c = mix(c, uGlow * 0.7, 0.26 * line(abs(fract(v.y / 0.17) - 0.5) * 0.17, 0.004) * step(abs(v.x), 1.08));
  vec4 paint = over(ink(c, cover(page)), ink(uInk, cover(page - 0.012) * 0.85));

  // The border.
  vec2 a = abs(v);
  float frame = box(v, vec2(1.115, 1.145), 0.0);
  paint = over(ink(uGlow, cover(abs(frame) - 0.013)), over(ink(uInk, cover(abs(frame) - 0.024)), paint));

  if (a.x > 1.14 && a.y < 1.19) {
    paint = vine(paint, vec2(v.y + 1.16, a.x - 1.265), v.x < 0.0 ? 3.0 : 8.0);
  } else if (a.y > 1.17 && a.x < 1.05) {
    paint = vine(paint, vec2(v.x + 1.015, a.y - 1.29), v.y < 0.0 ? 5.0 : 11.0);
  } else if (min(a.x, a.y) > 1.05) {
    // Corners hold a round flower.
    vec2 r = a - vec2(1.265, 1.29);
    float turn = atan(r.y, r.x);
    paint = inked(paint, length(r) - 0.078 - 0.014 * cos(turn * 6.0), uBase, 0.011);
    paint = inked(paint, length(r) - 0.036, uGlow, 0.01);
  }

  // Fields of wheat. They have no depth.
  vec2 g = vec2(v.x, vAt.y - 0.72 - 0.05 * sin(v.x * 4.0 + 1.0));
  float field = max(-g.y, frame + 0.03);
  float ear = gouge(vec2(vAt.y, v.x + 0.16 * g.y), 0.052, 0.34);
  paint = over(ink(mix(uGlow, uInk, ear * 0.85), cover(field)), paint);
  paint = over(ink(uInk, line(-g.y, 0.011) * step(frame, -0.03)), paint);

  // Gold leaf behind the head, with rays that were pressed into it.
  vec2 h = vAt - vec2(0.0, uTop + 0.72);
  float halo = max(length(h) - 1.0, vAt.y - 0.7);
  float ray = abs(fract(atan(h.y, h.x) / TAU * 48.0) - 0.5) * TAU / 48.0 * length(h);
  paint = inked(paint, halo, uGlow, 0.022);
  float crack = step(0.8, grain(h * vec2(7.0, 11.0) + 3.0)) * step(0.62, grain(h * 34.0));
  paint = over(ink(mix(uGlow, uPaper, 0.35), crack * cover(halo + 0.03)), paint);
  paint = over(ink(uInk, line(halo + 0.075, 0.008)), paint);
  return over(ink(uInk, cover(ray - 0.006) * cover(halo + 0.09) * step(0.0, halo + 0.45)), paint);
}

// The figure lies flat on the page, so it throws none.
vec4 drawShadow(vec2 q) {
  return vec4(0.0);
}
`

/** Scraps of paper in red, black and white. Hardly anything stands straight. */
const HEIST = `
// A torn edge. It changes a few times per second, as if somebody cut it again.
float torn(vec2 p, float seed) {
  float t = seed + uBeat * 3.7;
  return 0.03 * (grain(p * 9.0 + t) - 0.5) + 0.022 * (grain(p * 27.0 + t) - 0.5);
}

float quad(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) {
  return max(max(beyond(p, a, b), beyond(p, b, c)), max(beyond(p, c, d), beyond(p, d, a)));
}

// Paper shows its white core along a tear.
vec4 scrap(vec4 under, float d, vec3 c, float core) {
  return over(ink(c, cover(d)), over(ink(uPaper, cover(d - core)), under));
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // Hard ink with one sharp glint.
  vec2 u = e.q / max(e.extent, vec2(0.02));
  float corner = (abs(u.x + 0.16 * e.side * u.y) + 0.5 * abs(u.y) - 1.02) * e.extent.x;
  float d = mix(e.d - 0.016, max(e.d - 0.02, corner * 0.8), opened(e));
  under = over(ink(uFelt, cover(d)) * e.alpha, under);
  vec2 g = u - vec2(-0.26, -0.34);
  float glint = max(abs(g.x) * 1.5 + abs(g.y) * 0.72 - 0.36, g.x * 0.5 + g.y - 0.24) * e.extent.x;
  return over(ink(uPaper, cover(glint) * opened(e)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  float form = dot(b.n, normalize(vec3(-0.62, -0.6, 0.5)));

  // Shine is a red shape that ends in points. The rest is one block of black.
  float teeth = abs(fract((q.x - q.y) * 5.5 + 0.3) - 0.5) * 0.34;
  vec3 c = mix(uBase, uInk, cut(-form - 0.12 + teeth * 0.6));
  c = mix(c, uAccent, cut(form - 0.52 - teeth));
  float inset = max(abs(-b.skin - 0.1) - 0.016, 0.9 - form);
  c = mix(c, uPaper, cover(inset));

  // A red scrap with dots of ink lies across the belly.
  vec2 g = turned(0.24) * (q - vec2(0.46, 0.62));
  float cutting = quad(g, vec2(-0.5, -0.12), vec2(0.62, -0.2), vec2(0.62, 0.14), vec2(-0.42, 0.13)) + torn(q, 3.0);
  c = mix(c, uPaper, cover(cutting - 0.022));
  float raster = (length(fract(turned(0.78) * g / 0.062) - 0.5) - 0.5 + 0.7 * (0.5 - g.x)) * 0.062;
  c = mix(c, mix(uAccent, uInk, cover(raster) * detail(0.05)), cover(cutting));
  vec2 s = turned(0.3) * (q - vec2(-0.5, 0.56));
  float star = spike(s.yx, 5.0, 0.075, 0.165);
  c = mix(c, uPaper, cover(star));

  // The face is a strip of white paper, stuck on in a hurry.
  vec2 f = turned(0.13) * (q - 0.75 * gaze() - vec2(0.0, 0.01));
  float strip = quad(f, vec2(-2.0, -0.25), vec2(2.0, -0.31), vec2(2.0, 0.29), vec2(-2.0, 0.24)) + torn(q, 9.0);
  c = mix(c, uInk, cover(strip - 0.035 + 0.05 * step(0.0, -f.y)));
  c = mix(c, uGlow, cover(strip));
  c = mix(c, uPaper, cover(strip + 0.02 + 0.014 * grain(q * 19.0 + uBeat)));
  c = mix(c, uGlow, cover(abs(f.x + 0.72 + 0.1 * f.y) - 0.007) * cover(strip));
  c = mix(c, uInk, cover(-b.skin - 0.03));

  // Someone cut the figure out with scissors and left a white border.
  float turn = b.lap * 23.0;
  float snip = 0.035 * abs(fract(turn) - 0.5) + 0.03 * hash(vec2(floor(turn + 0.5), 4.0));
  vec4 paint = ink(c, cover(b.skin - 0.004));
  return over(paint, ink(uPaper, cover(b.skin - 0.03 - snip)));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  vec3 c = mix(uBase, luma(uBase) > 0.5 ? uGlow : uInk, cut(-0.12 - lit) * 0.9);
  c = mix(c, uPaper, cut(lit - 0.86));
  vec4 paint = over(ink(c, cover(w.d)), ink(uInk, cover(w.d - 0.03)));
  return over(paint, ink(uPaper, cover(w.d - 0.056)));
}

vec4 drawBack() {
  vec2 v = vAt - vec2(0.0, -0.38);
  float jag = torn(v, 1.0);

  // The ground is one large red scrap with a saw edge on the right, over a black one.
  float saw = 0.09 * abs(fract(v.y * 3.1 + 0.2) - 0.5) * 2.0;
  float red = quad(v, vec2(-1.36, -1.12), vec2(1.24, -1.4), vec2(1.4, 1.16), vec2(-1.2, 1.36)) + jag;
  red = max(red, beyond(v, vec2(1.24, -1.4), vec2(1.4, 1.16)) + saw);
  float black = quad(v, vec2(-1.42, -1.32), vec2(1.34, -1.2), vec2(1.24, 1.4), vec2(-1.4, 1.2)) + torn(v, 5.0);
  vec4 paint = scrap(vec4(0.0), black, uInk, 0.022);
  paint = scrap(paint, red, uAccent, 0.026);
  float inside = cover(red);

  // Dots gather in one corner, and a black band runs across.
  vec2 g = turned(0.6) * v / 0.092;
  float tone = clamp(0.84 - 0.66 * length(v - vec2(-1.3, -1.25)), 0.0, 1.0);
  paint = over(ink(uInk, cover((length(fract(g) - 0.5) - 0.62 * sqrt(tone)) * 0.092) * inside), paint);
  float band = quad(v, vec2(-1.6, 0.62), vec2(1.6, -0.62), vec2(1.6, -0.16), vec2(-1.6, 0.9)) + torn(v, 7.0);
  band = max(band, red + 0.02);
  paint = scrap(paint, band, uInk, 0.0);
  float thin = quad(v, vec2(-1.6, 0.46), vec2(1.6, -0.8), vec2(1.6, -0.74), vec2(-1.6, 0.53)) + 0.5 * torn(v, 11.0);
  paint = over(ink(uPaper, cover(max(thin, red + 0.02))), paint);

  // Stars lie anywhere and at any angle.
  for (int i = 0; i < 4; i++) {
    vec3 star = i == 0 ? vec3(-0.98, -0.78, 0.25) : i == 1 ? vec3(1.12, 0.3, 0.22) : i == 2 ? vec3(0.98, -1.02, 0.14) : vec3(-1.18, 0.12, 0.13);
    float lean = float(i) * 1.3 + 0.12 * sin(uBeat * 2.0 + float(i));
    float d = spike(turned(lean) * (v - star.xy), 5.0, star.z * 0.45, star.z);
    vec3 c = i == 1 ? uInk : uPaper;
    paint = over(ink(c, cover(d)), over(ink(i == 1 ? uPaper : uInk, cover(d - 0.026)), paint));
  }

  // The figure throws one flat shadow on the paper.
  float far = lookUp(undeform(vAt - vec2(0.085, 0.05))).x - 0.05;
  return over(ink(uInk, cover(far) * cover(min(red, black))), paint);
}

// The flat one on the paper is enough.
vec4 drawShadow(vec2 q) {
  return vec4(0.0);
}
`

export { ALTAR, BACKBEAT, CRYPT, HEIST, MARGINALIA, PEN, RICEPAPER, SCRAPYARD }
