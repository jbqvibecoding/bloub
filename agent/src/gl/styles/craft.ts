import { DEPTH } from '../../body.js'
import { TOOLS } from './scene.js'
import { THUMBED } from './thumbed.js'

/** Things made by hand: paper, clay, yarn, cloth, glass, brass, ice, plastic and stone. */
const CRAFT = `
uniform sampler2D uPicture;
uniform vec2 uPictureSize;
uniform vec2 uCanvas;

${TOOLS}
vec3 thread(float across, float along, vec3 c) {
  float twist = 0.5 + 0.5 * sin(along * 6.2832 + across * 3.0);
  return c * (0.72 + 0.34 * sqrt(max(1.0 - across * across, 0.0))) * (0.9 + 0.16 * twist);
}

#if defined(PAPER)
float layer(vec2 p, float inset, float seed) {
  float wave = 0.055 * sin(p.x * 5.0 + seed * 2.1 + 1.4 * sin(p.y * 4.0 + seed));
  wave += 0.03 * sin(p.y * 9.0 - p.x * 6.0 + seed * 3.0);
  return lookUp(p).x + inset + wave * step(0.01, inset);
}

vec3 sheet(vec3 c, vec2 v) {
  float fibers = grain(vec2(v.x * 90.0 + v.y * 30.0, v.y * 24.0));
  return c * (0.95 + 0.07 * grain(v * min(uPx, 190.0) * 0.5) + 0.05 * fibers);
}
#endif

#if defined(YARN)
// Rows of stitches. Each one is a V of two strands.
vec3 stitch(vec2 q, vec3 c, out float lift) {
  vec2 cell = vec2(0.112, 0.082);
  vec2 g = q / cell;
  float shade = 0.0;
  vec3 result = c * 0.45;
  lift = 0.0;

  for (int j = -1; j <= 1; j++) {
    vec2 id = floor(g) + vec2(0.0, float(j));
    vec2 f = g - id - vec2(0.5, 0.5);
    float side = f.x < 0.0 ? -1.0 : 1.0;
    vec2 e = vec2(abs(f.x) - 0.25, f.y);

    // The strands lean outward on their way up.
    float t = e.y + 0.18;
    vec2 r = vec2(e.x + t * 0.27, t);
    float d = length(r / vec2(0.255, 0.86));

    if (d < 1.0) {
      float dome = sqrt(1.0 - d * d);
      vec3 strand = thread(r.x / 0.255, r.y * 1.5 + side * r.x * 2.0, c);
      result = mix(result, strand * (0.62 + 0.5 * dome), 1.0 - smoothstep(0.86, 1.0, d));
      lift = dome;
    }
  }

  return result;
}
#endif

#if defined(THUMBED)
#define THICKNESS ${(1 / DEPTH).toFixed(4)}
${THUMBED}
#endif

vec4 drawEyes(Body b, vec4 under) {
  for (int i = 0; i < 2; i++) {
    Eye e = eye(b.p, i);
    vec2 u = e.q / max(e.extent, vec2(0.02));
    float r = max(min(e.extent.x, e.extent.y), 0.01);
    float open = smoothstep(0.55, 0.9, e.extent.y / max(e.extent.x, 0.01));
    float inside = cover(e.d);
    float dome = clamp(-e.d / r, 0.0, 1.0);

#if defined(PAPER)
    Eye s = eye(b.p - vec2(0.02, 0.03), i);
    under = over(ink(uInk, cover(s.d, 0.018) * 0.42) * e.alpha, under);
    under = over(ink(sheet(uFelt, b.p), inside) * e.alpha, under);
#elif defined(PLASTICINE)
    Eye s = eye(b.p - vec2(0.018, 0.03), i);
    under = over(ink(uDeep * 0.5, cover(s.d - 0.01, 0.03) * 0.55) * e.alpha, under);
    vec2 pull = u * pow(1.0 - dome, 1.5);
    vec2 dents = vec2(grain(e.q * 40.0 + uBeat), grain(e.q * 40.0 + 20.0 + uBeat)) - 0.5;
    vec3 n = normalize(vec3(pull * 0.9 + dents * 0.25, 0.8));
    vec3 c = mix(uFeltShade, uFelt, smoothstep(0.1, 0.85, dot(n, uLight) * 0.6 + 0.45));
    vec2 p = e.q - vec2(-0.006 * e.side, e.extent.y * 0.18);
    float ball = length(p) - r * 0.6;
    c = mix(c, uInk * (0.8 + 0.6 * clamp(-p.y / r, 0.0, 1.0)), cover(ball) * open);
    c = mix(c, vec3(1.0), cover(length(p + vec2(0.024, 0.034)) - 0.0165) * open * 0.85);
    under = over(ink(c, cover(e.d - 0.012 + 0.012 * (grain(e.q * 14.0 + uBeat) - 0.5))) * e.alpha, under);
#elif defined(THUMBED)
    // A pellet of white clay with a dark one pressed into it.
    vec2 fall = -uLight.xy * 0.035;
    Eye s = eye(b.p - fall, i);
    vec3 shade = uDeep * 0.55;
    under = over(ink(shade, cover(s.d - 0.012, 0.05) * 0.6 * under.a) * e.alpha, under);
    vec2 core = max(e.extent - r, vec2(0.0));
    vec2 away = (e.q - clamp(e.q, -core, core)) / r;
    float lump = 0.05 * clayNoise(vec3(e.q / r * 1.3, float(i) * 5.0));
    vec3 n = normalize(vec3(away, 0.8 * sqrt(max(1.0 - dot(away, away), 0.02))));
    vec3 q = vec3(e.q * 6.0, float(i) * 9.0 + 3.0);
    n = normalize(n + 0.12 * vec3(clayNoise(q), clayNoise(q + 20.0), 0.0));
    vec3 c = light(toLight(uFelt), n, 0.57, 1.0, 1.0);
    vec2 p = (e.q - vec2(-0.05 * e.side, 0.1) * e.extent) / (r * 0.56);
    float far = length(p);
    c *= 1.0 - 0.5 * cover((length(p - vec2(0.1, 0.16)) - 1.0) * r * 0.56, r * 0.2) * open;

    // The dark clay is polished. A window shows in it.
    vec3 m = normalize(vec3(p * 0.95, sqrt(max(1.0 - far * far * 0.9, 0.02))));
    vec3 black = light(toLight(uInk), m, 0.36, 1.0, 1.0);
    vec2 pane = (p + vec2(0.34, 0.4)) * vec2(1.0, 1.25);
    black += 0.75 * (1.0 - smoothstep(0.14, 0.34, length(pane)));
    c = mix(c, black, cover((far - 1.0) * r * 0.56) * open);
    under = over(ink(toScreen(c) * uDim, cover(e.d - 0.01 - lump * r)) * e.alpha, under);
#elif defined(YARN)
    // A button, sewn on with two crossed threads.
    Eye s = eye(b.p - vec2(0.014, 0.024), i);
    under = over(ink(uDeep * 0.4, cover(s.d - 0.012, 0.025) * 0.6) * e.alpha, under);
    float d = e.d - 0.014;
    float dish = 1.0 - smoothstep(0.018, 0.034, -d);
    float low = dot(u, normalize(-uLight.xy));
    vec3 c = mix(uFelt, uFelt * 1.25 + 0.06, dish * (1.0 - smoothstep(-0.8, 0.3, low)));
    c = mix(c, uFeltShade * 0.7, (1.0 - dish) * 0.35 * (1.0 - smoothstep(-0.4, 0.7, -low)));
    vec2 hole = abs(e.q) - r * vec2(0.3, 0.42);
    c = mix(c, uFeltShade * 0.25, cover(length(hole) - r * 0.17) * open);
    vec2 x = abs(e.q);
    float sewn = max(abs(x.y * 0.3 - x.x * 0.42) / 0.52 - r * 0.075, length(x) - r * 0.56);
    c = mix(c, uPaper, cover(sewn) * open);
    c += 0.35 * cover(length((u - vec2(-0.45, -0.62)) * vec2(1.0, 1.4)) * r - r * 0.22, 0.02) * open;
    under = over(ink(c, cover(d)) * e.alpha, under);
#elif defined(CLOTH)
    // Light felt on a dark patch, held by a few stitches.
    float d = e.d - 0.058;
    Eye s = eye(b.p - vec2(0.012, 0.022), i);
    float felt = 0.92 + 0.14 * grain(e.q * 75.0);
    under = over(ink(uInk * 0.5, cover(s.d - 0.058, 0.02) * 0.45) * e.alpha, under);
    float hem = cover(abs(d + 0.012) - 0.006);
    under = over(ink(uInk * felt * (0.9 + 0.35 * hem), cover(d)) * e.alpha, under);
    under = over(ink(uFelt * felt, inside) * e.alpha, under);
    float a = atan(u.y, u.x) / TAU;
    float sew = max(abs(fract(a * 12.0) - 0.5) / 12.0 * TAU * length(e.q) - 0.0085, abs(d + 0.002) - 0.024);
    under = over(ink(uPaper, cover(sew) * 0.95) * e.alpha, under);
#elif defined(LEAD)
    vec3 c = mix(uFelt, vec3(1.0), 0.5 * dome) * (0.92 + 0.14 * grain(e.q * 20.0));
    under = over(ink(uInk, cover(e.d - 0.03)) * e.alpha, under);
    under = over(ink(c, inside) * e.alpha, under);
#elif defined(BRASS)
    // A porthole: a ring with bolts around lit glass.
    float d = e.d - 0.05;
    float across = clamp((e.d - 0.02) / 0.03, -1.0, 1.0);
    vec2 way = normalize(u + 1e-4);
    float metal = dot(normalize(vec3(way * across, 0.8)), uLight);
    vec3 ring = mix(uAccent * 0.35, uAccent, smoothstep(-0.2, 0.7, metal));
    ring = mix(ring, uPaper, smoothstep(0.75, 1.0, metal));
    under = over(ink(uInk, cover(d - 0.014)) * e.alpha, under);
    under = over(ink(ring, cover(d)) * e.alpha, under);
    float a = atan(e.q.y, e.q.x) / TAU;
    float around = (fract(a * 6.0) - 0.5) / 6.0 * TAU * max(length(e.q), 0.02);
    float bolt = length(vec2(around, e.d - 0.021)) - 0.011;
    under = over(ink(uAccent * 0.32, cover(bolt)) * e.alpha * open, under);
    vec3 glass = mix(uGlow, uFelt, 0.25 + 0.6 * dome);
    glass = mix(glass, uGlow * 0.55, smoothstep(0.2, 1.1, dot(u, vec2(0.35, 0.6))));
    glass += 0.35 * cover((abs(u.x + u.y * 0.45 + 0.42) - 0.13) * r) * open;
    under = over(ink(glass, inside) * e.alpha, under);
#elif defined(ICE)
    float halo = exp(-max(e.d, 0.0) * 13.0) * 0.6;
    under.rgb += uGlow * halo * e.alpha * under.a;
    float core = smoothstep(-0.1, 0.35, dome);
    under = over(ink(mix(uFelt, uGlow, (1.0 - core) * 0.55), inside) * e.alpha, under);
#elif defined(GLOSSY)
    Eye s = eye(b.p - vec2(0.012, 0.02), i);
    under = over(ink(uDeep * 0.4, cover(s.d - 0.012, 0.03) * 0.7) * e.alpha, under);
    vec2 pull = u * pow(1.0 - dome, 1.4);
    vec3 n = normalize(vec3(pull, 0.7));
    vec3 c = mix(uFeltShade * 0.8, uFelt, smoothstep(-0.15, 0.75, dot(n, uLight)));
    c += 0.8 * smoothstep(0.88, 0.99, dot(n, normalize(uLight + vec3(0.0, 0.0, 0.7))));
    under = over(ink(min(c, 1.0), inside) * e.alpha, under);
#elif defined(STONE)
    // A doorway with an arch. Its thick wall shows on one side.
    Eye s = eye(b.p + vec2(0.035, 0.028), i);
    vec3 c = mix(uGlow, uFelt, (1.0 - smoothstep(-0.9, 0.9, u.y)));
    c = mix(c, uInk, 0.62 * (1.0 - cover(s.d)));
    under = over(ink(c, inside) * e.alpha, under);
    under = over(ink(mix(uPaper, uTip, 0.3), cover(abs(e.d - 0.011) - 0.008)) * e.alpha * 0.9, under);
#else
    under = over(ink(uFelt, inside) * e.alpha, under);
#endif
  }

  return under;
}

vec4 drawBody() {
#if defined(LENS)
  // A small model on a tile, seen through a lens that keeps little of it sharp.
  float away = max(vAt.y - 0.62, 0.0) * 0.9 + max(-0.35 - vAt.y, 0.0) * 0.42;
  float blur = min(away * 0.062, 0.06);
  vec2 v = vAt - vec2(0.0, 0.95);
  float wide = 1.5;
  float tall = wide * 0.5;
  float thick = 0.17;
  float soft = max(blur * 0.75, 0.6 / uPx);

  // The tile: a diamond of turf on two walls of earth.
  float top = (abs(v.x) / wide + abs(v.y) / tall - 1.0) * tall * 0.894;
  float low = (abs(v.x) / wide + abs(v.y - thick) / tall - 1.0) * tall * 0.894;
  float wall = max(max(abs(v.x) - wide, -v.y), low);
  vec2 iso = vec2(v.x / wide + v.y / tall, v.y / tall - v.x / wide);
  float blocks = mod(floor(iso.x * 3.0) + floor(iso.y * 3.0), 2.0);
  float grass = grain(iso * 46.0) * 0.6 + grain(iso * 17.0) * 0.4;
  vec3 turf = uAccent * (0.86 + 0.16 * blocks + 0.26 * (grass - 0.5));
  vec3 earth = v.x < 0.0 ? uGlow * 0.92 : uGlow * 0.64;
  float depth = v.y - (1.0 - abs(v.x) / wide) * tall;
  earth *= 0.86 + 0.24 * grain(vec2(v.x * 9.0, depth * 34.0));
  float roots = depth + 0.012 * sin(v.x * 40.0);
  earth = mix(earth, uAccent * (v.x < 0.0 ? 0.88 : 0.6), 1.0 - smoothstep(0.03, 0.045, roots));
  vec4 paint = ink(earth, cover(wall, soft));
  paint = over(ink(turf, cover(top, soft)), paint);

  // Stones, flowers and two little trees.
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float side = mod(k, 2.0) * 2.0 - 1.0;
    vec2 at = vec2(side * (0.7 + 0.46 * hash(vec2(k, 1.0))), 0.0);
    at.y = (hash(vec2(k, 2.0)) - 0.32) * 1.3 * (1.0 - abs(at.x) / wide) * tall;
    vec2 q = v - at;
    float r = 0.022 + 0.016 * hash(vec2(k, 3.0));
    vec3 bloom = i < 5 ? mix(uPaper, uTip, hash(vec2(k, 4.0))) : uPaper * 0.72;
    float shade = cover(length((q - vec2(0.02, 0.018)) * vec2(1.0, 1.7)) - r, soft);
    paint.rgb *= 1.0 - 0.35 * shade * step(top, 0.0);
    paint = over(ink(bloom * (1.0 - 0.3 * smoothstep(-r, r, q.y)), cover(length(q) - r, soft)), paint);
  }

  // The sun throws the shadow to the lower right.
  vec2 thrown = (v - vec2(0.24, 0.1)) / vec2(1.12, 0.4);
  paint.rgb *= 1.0 - 0.42 * (1.0 - smoothstep(0.55, 1.05, length(thrown))) * cover(top, soft);

  for (int i = 0; i < 2; i++) {
    vec2 q = v - (i == 0 ? vec2(-1.24, 0.0) : vec2(1.26, 0.04));
    float size = i == 0 ? 1.0 : 0.78;
    q /= size;
    float open = smoothstep(0.6, 1.1, length((q - vec2(0.07, 0.03)) / vec2(0.17, 0.07)));
    paint.rgb *= 1.0 - 0.4 * (1.0 - open) * cover(top, soft);
    float trunk = max(abs(q.x) - 0.022, max(q.y, -q.y - 0.12));
    paint = over(ink(uGlow * 0.55, cover(trunk, soft)), paint);

    for (int j = 0; j < 3; j++) {
      float k = float(j);
      vec2 u = q + vec2(0.0, 0.1 + 0.115 * k);
      float w = 0.155 - 0.036 * k;
      float cone = max((abs(u.x) - w * (1.0 + u.y / 0.2)) * 0.8, u.y - 0.02 + 0.25 * u.x * u.x / w);
      vec3 leaf = mix(uAccent * 0.42, uAccent * 0.95, 1.0 - smoothstep(-0.09, 0.09, u.x + u.y * 0.3));
      paint = over(ink(leaf, cover(cone, soft)), paint);
    }
  }

  vec4 sum = vec4(0.0);

  for (int i = 0; i < 14; i++) {
    float a = float(i) * 2.39996;
    vec2 at = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 14.0) * blur;
    sum += textureLod(uPicture, min(gl_FragCoord.xy + at * uPx, uCanvas - 0.5) / uPictureSize, 0.0);
  }

  sum /= 14.0;

  // Strong light and strong colors make things look small.
  if (sum.a > 0.0) {
    Body b = body(vAt);
    vec3 c = sum.rgb / sum.a;
    float core = 1.0 - smoothstep(-0.3, 0.0, b.skin);
    float lit = dot(b.n, uLight);
    c *= mix(1.0, 0.86 + 0.34 * smoothstep(-0.3, 0.9, lit), core);
    c = mix(c, vec3(1.0), 0.22 * gloss(b.n, 22.0) * core);
    paint = over(vec4(c * sum.a, sum.a), paint);
  }

  if (paint.a <= 0.0) {
    return vec4(0.0);
  }

  vec3 c = paint.rgb / paint.a;
  c = mix(vec3(luma(c)), c, 1.24);
  c = clamp((c - 0.5) * 1.1 + 0.52, 0.0, 1.0);
  return vec4(c * paint.a, paint.a);
#else
  Body b = body(vAt);

  if (b.skin > 0.42) {
    return vec4(0.0);
  }

  float lit = dot(b.n, uLight);
  vec4 paint = vec4(0.0);

#if defined(PAPER)
  // Sheets lie on top of each other, and each one throws a shadow on the next.
  vec2 fall = vec2(0.035, 0.05);
  Body under = body(vAt - fall * 0.9);
  paint = ink(uInk, cover(under.d - 0.05, 0.05) * 0.32);
  paint = over(ink(sheet(uPaper, b.p), cover(b.d - 0.048)), paint);
  float first = body(vAt - fall * 0.35).d;
  paint = over(ink(uInk, cover(first, 0.02) * 0.24), paint);
  paint = over(ink(sheet(uDeep, b.p), cover(b.d)), paint);

  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float inset = i == 0 ? 0.13 : i == 1 ? 0.3 : 0.5;
    vec3 c = i == 0 ? mix(uDeep, uBase, 0.55) : i == 1 ? uBase : mix(uBase, uTip, 0.62);
    float edge = layer(b.at, inset, k + 1.0);
    float shade = layer(b.at - fall, inset, k + 1.0);
    paint.rgb = mix(paint.rgb, uInk, cover(shade, 0.03) * 0.34 * cover(b.d));
    float on = cover(edge) * cover(b.d);
    paint = over(ink(sheet(c, b.p + k), on), paint);
    paint.rgb = mix(paint.rgb, vec3(1.0), cover(abs(edge + 0.004) - 0.004) * on * 0.45);
  }
#elif defined(PLASTICINE)
  vec2 lumps = b.at * 3.4 + uBeat * 0.17;
  vec2 slope = 0.16 * (vec2(grain(lumps), grain(lumps + 30.0)) - 0.5);
  slope += 0.42 * (vec2(fbm(b.at * 5.0 + 2.0), fbm(b.at * 5.0 + 50.0)) - 0.5);
  float groove = 0.0;
  Piece print = piece(b.at + 0.02 * hash(vec2(uBeat, 1.0)), 0.52, 0.8);
  float turn = print.id * 9.0;
  vec2 q = turned(turn) * print.from;
  float press = (1.0 - smoothstep(0.09, 0.21, length(q * vec2(1.0, 0.78)))) * step(0.3, print.id);
  vec2 core = vec2(q.x, q.y * 0.6 + 0.12 + 2.2 * q.x * q.x);
  float ridge = sin(length(core) * 185.0 + 3.0 * grain(q * 14.0));
  float fine = clamp((uPx - 34.0) / 60.0, 0.0, 1.0);
  slope += normalize(core + 1e-4) * ridge * 0.36 * press * fine;
  slope += normalize(print.from + 1e-4) * press * 0.24;
  groove = (ridge * 0.5 + 0.5) * press * fine;

  // Seams where two lumps were pressed together.
  float seam = abs(b.at.y - uCenter + 0.34 * sin(b.at.x * 1.6 + 0.8) - 0.28 + 0.05 * grain(b.at * 8.0));
  slope += vec2(0.0, 1.0) * 0.5 * (1.0 - smoothstep(0.0, 0.035, seam)) * sign(b.at.y);
  vec3 n = normalize(b.n - vec3(slope, 0.0));
  float light = dot(n, uLight);
  float d = b.skin + 0.02 * (grain(vec2(b.lap * 34.0, uBeat * 0.3)) - 0.5);
  vec3 c = mix(mix(uDeep, uBase, 0.25), uBase, smoothstep(-0.3, 0.5, light));
  c = mix(c, uTip, 0.5 * smoothstep(0.4, 1.0, light));
  c *= 0.93 + 0.14 * grain(b.at * 2.2 + 4.0) - groove * 0.07;
  c = mix(c, uAccent, 0.5 * smoothstep(0.7, 0.8, fbm(b.at * vec2(2.0, 6.0) + 7.0)));
  c += 0.16 * gloss(n, 14.0);
  c *= mix(0.72, 1.0, (1.0 - smoothstep(0.45, 0.98, b.p.y)));
  paint = ink(c * uDim, cover(d));
#elif defined(THUMBED)
  vec3 p = vec3(b.at - vec2(0.0, uCenter), front(b.at));
  Marks m = thumb(p);
  vec3 n = dent(b.n, m);
  vec2 open = reach(b.at, b.n);
  float rough = 0.645 + 0.14 * clayFbm(p * 1.54 + 1.3);
  vec3 c = light(tint(toLight(uBase), p, m), n, rough, open.x, open.y);

  // The table takes light away from the lowest part.
  c *= mix(0.62, 1.0, smoothstep(-0.02, 0.5, 0.985 - b.p.y));
  paint = ink(toScreen(c) * uDim, cover(b.skin + 0.3 * m.fine));
#elif defined(YARN)
  vec2 q = wrapped(b);
  float row = floor(q.y / 0.082);
  float column = floor(q.x / 0.112);
  vec3 c = uBase;

  // A band with a pattern, as on a sweater.
  float r = row - floor((0.62 - uCenter) / 0.082);

  if (r >= -1.0 && r <= 5.0) {
    float zig = abs(mod(column, 6.0) - 3.0);
    c = r == -1.0 || r == 5.0 ? uTip : zig == r || zig + 1.0 == r ? uPaper : uAccent;
  }

  float lift;
  vec3 yarn = mix(c * 0.86, stitch(q, c, lift), detail(0.112));
  float shade = smoothstep(-0.55, 0.85, lit);
  yarn *= mix(0.55, 1.12, shade);
  yarn = mix(yarn, uPaper, 0.1 * grain(vAt * min(uPx, 200.0) * 0.6) * shade);
  float d = b.skin - 0.012 * abs(sin(b.lap * 150.0)) - 0.004;
  float fuzz = 0.03 * grain(vec2(b.lap * 420.0, 3.0)) * grain(vec2(b.lap * 60.0, 9.0));
  paint = ink(mix(uBase, uTip, 0.3) * mix(0.6, 1.05, shade), cover(b.skin - fuzz * 1.6, 0.012) * 0.5);
  paint = over(ink(yarn * uDim, cover(d)), paint);
#elif defined(CLOTH)
  vec2 q = wrapped(b);
  Piece p = piece(q + vec2(0.13, 0.05), 0.5, 0.62);
  float pick = p.id;

  // Five cloths, each with a second color for its print.
  vec3 one = mix(uBase, uDeep, 0.55);
  vec3 two = uTip;

  if (pick < 0.24) {
    one = uBase;
    two = mix(uBase, uPaper, 0.65);
  } else if (pick < 0.45) {
    one = uTip;
    two = uAccent;
  } else if (pick < 0.64) {
    one = uAccent;
    two = uPaper;
  } else if (pick < 0.84) {
    one = uGlow;
    two = uBase;
  }

  vec2 g = turned(pick * 5.0) * q;
  float print = 0.0;
  float kind = fract(pick * 13.7);

  if (kind < 0.28) {
    vec2 f = g / 0.13;
    f.x += 0.5 * mod(floor(f.y), 2.0);
    print = cover((length(fract(f) - 0.5) - 0.24) * 0.13);
  } else if (kind < 0.52) {
    print = cover((abs(fract(g.x / 0.12) - 0.5) - 0.17) * 0.12);
  } else if (kind < 0.76) {
    print = 0.5 * step(0.5, fract(g.x / 0.14)) + 0.5 * step(0.5, fract(g.y / 0.14));
  }

  vec3 c = mix(one, two, mix(0.3 * step(kind, 0.76), print, detail(0.12)));
  float weave = 0.5 + 0.25 * sin(g.x * 330.0) + 0.25 * sin(g.y * 330.0);
  c *= mix(1.0, 0.93 + 0.12 * weave, clamp((uPx - 50.0) / 60.0, 0.0, 1.0));

  // Stuffing makes every patch swell, and the thread pulls the seams down.
  float swell = smoothstep(0.0, 0.11, p.edge);
  vec2 lean = normalize(p.from + 1e-4) * (1.0 - swell) * 0.55;
  float light = dot(normalize(b.n + vec3(lean, 0.0)), uLight);
  c *= mix(0.5, 1.12, smoothstep(-0.5, 0.8, light)) * mix(0.72, 1.0, swell);
  c = mix(c, uInk, 0.5 * cover(p.edge - 0.006));
  float a = atan(p.from.y, p.from.x);
  float dash = max(abs(p.edge - 0.042) - max(0.0085, 0.7 / uPx), abs(fract(a * 7.0) - 0.5) * 0.09 - 0.026);
  c = mix(c, uPaper, cover(dash) * 0.95 * detail(0.13));
  paint = ink(c * uDim, cover(b.skin));
  float gap = abs(fract(b.lap * 52.0) - 0.5) - 0.3;
  float hem = max(abs(b.skin + 0.045) - max(0.0085, 0.7 / uPx), gap * 0.12);
  paint = over(ink(uPaper, cover(hem) * 0.95 * detail(0.13)), paint);
#elif defined(LEAD)
  Piece p = piece(b.at + vec2(0.04, 0.11), 0.44, 0.78);
  float pick = p.id;
  vec3 c = mix(uBase, uTip, smoothstep(0.2, 0.9, pick));
  c = mix(c, uAccent, step(0.78, pick) * 0.9);
  c = mix(c, uGlow, step(pick, 0.14) * 0.9);
  c = mix(c, uDeep, step(0.36, pick) * step(pick, 0.48) * 0.6);

  // Uneven glass with light behind it.
  float wave = fbm(b.at * vec2(5.0, 9.0) + pick * 30.0);
  float glow = 0.72 + 0.55 * smoothstep(0.0, 0.16, p.edge) * (0.6 + 0.8 * wave);
  glow *= mix(0.72, 1.18, smoothstep(-0.7, 0.8, lit));
  c = c * glow + 0.2 * smoothstep(0.62, 0.8, wave) * uTip;
  c += 0.5 * vec3(1.0) * gloss(normalize(b.n + vec3((wave - 0.5) * 0.3, 0.1 * (pick - 0.5), 0.0)), 70.0);
  float width = max(0.02, 0.55 / uPx);
  float line = cover(p.edge - width);
  float ridge = cover(abs(p.edge - width * 0.3) - width * 0.22) * smoothstep(-0.4, 0.8, lit);
  vec3 metal = mix(uInk, mix(uInk, uPaper, 0.55), ridge * 0.7);
  c = mix(c, metal, line);
  paint = ink(clamp(c, 0.0, 1.0) * uDim, cover(b.skin));
  float ring = abs(b.skin + 0.012) - 0.034;
  float bead = smoothstep(-0.034, 0.0, -abs(b.skin + 0.022));
  bead *= smoothstep(0.2, 0.9, dot(b.n.xy, normalize(uLight.xy)));
  paint = over(ink(mix(uInk, uPaper, 0.42 * bead), cover(ring)), paint);
#elif defined(BRASS)
  vec2 sun = normalize(uLight.xy);
  float band = 0.17;
  float inner = b.skin + band;

  // A fan of rays in enamel, set in brass.
  vec2 hub = vec2(0.0, 1.02);
  vec2 ray = b.at - hub;
  float a = atan(ray.x, -ray.y);
  float share = a / 3.1416 * 15.0;
  float beam = abs(fract(share) - 0.5) / 15.0 * 3.1416 * length(ray);
  bool odd = mod(floor(share), 2.0) < 0.5;
  vec3 enamel = mix(uDeep, uBase, smoothstep(-0.5, 0.9, lit) * 0.9 + 0.1);
  vec3 c = odd ? enamel : mix(enamel, uDeep, 0.42);
  c += 0.4 * uTip * gloss(b.n, 22.0);
  float strip = abs(beam - 0.5 / 15.0 * 3.1416 * length(ray)) - 0.0105;
  float r = length(ray);
  float arcs = min(abs(r - 0.52), min(abs(r - 0.6), min(abs(r - 1.18), abs(r - 1.26)))) - 0.0125;
  float inlay = cover(min(strip, arcs));
  float shine = 0.5 + 0.5 * sin(b.n.x * 5.0 - b.n.y * 7.0 + 1.0);
  vec3 brass = mix(uAccent * 0.42, uAccent, smoothstep(-0.5, 0.5, lit));
  brass = mix(brass, uPaper, smoothstep(0.55, 1.0, shine) * smoothstep(-0.1, 0.8, lit) * 0.8);
  brass *= 0.92 + 0.12 * grain(b.at * vec2(14.0, 60.0));
  c = mix(c, brass, inlay);

  // The rim is a round bar with rivets.
  float t = clamp((b.skin + band * 0.5) / (band * 0.5), -1.0, 1.0);
  vec3 n = normalize(vec3(b.n.xy / max(length(b.n.xy), 0.01) * t, sqrt(1.0 - t * t) + 0.15));
  float metal = dot(n, uLight);
  vec3 bar = mix(uAccent * 0.3, uAccent, smoothstep(-0.35, 0.5, metal));
  bar = mix(bar, uPaper, smoothstep(0.72, 0.98, metal) * 0.9);
  bar = mix(bar, uAccent * 0.62, smoothstep(0.35, 0.8, -dot(n.xy, sun)) * 0.5);
  c = mix(c, uInk, cover(abs(inner) - 0.012) * 0.85);
  c = mix(c, bar, cover(-inner + 0.004));
  float count = 26.0;
  vec2 rivet = vec2((fract(b.lap * count) - 0.5) / count * 6.0, b.skin + band * 0.5);
  float knob = length(rivet) - 0.034;
  float bump = clamp(-knob / 0.034, 0.0, 1.0);
  float facing = dot(rivet / 0.034, sun) * 0.8 + bump * 0.5;
  vec3 stud = mix(uAccent * 0.4, mix(uAccent, uPaper, 0.55), smoothstep(-0.6, 0.7, facing));
  c = mix(c, uInk, cover(length(rivet - vec2(0.006, 0.01)) - 0.042) * 0.5);
  c = mix(c, stud, cover(knob));
  paint = ink(clamp(c, 0.0, 1.0) * uDim, cover(b.skin));
#elif defined(ICE)
  float height = (b.p.y - uTop) / (0.96 - uTop);
  float crack = piece(b.at + 0.05 * vec2(grain(b.at * 6.0), grain(b.at * 6.0 + 9.0)), 0.4, 0.95).edge;
  float fine = piece(b.at + 5.0, 0.17, 0.95).edge;
  vec3 c = mix(uDeep, uBase, smoothstep(-0.55, 0.55, lit));
  c = mix(c, uTip, smoothstep(0.35, 1.0, lit) * 0.8);
  c = mix(c, uTip, 0.35 * (1.0 - smoothstep(0.0, 0.03, fine)) * smoothstep(0.2, 0.75, fbm(b.at * 3.0)));

  // Fire inside shines through the cracks of the belly.
  vec2 core = (b.at - vec2(0.02, uCenter + 0.44)) / vec2(0.66, 0.42);
  float heat = exp(-dot(core, core) * 1.5) * (0.86 + 0.14 * sin(uTime * 3.1 + 2.0 * sin(uTime * 1.3)));
  c = mix(c, uGlow * 0.92, heat * 0.72);
  float gap = 1.0 - smoothstep(0.004, 0.02, crack);
  c = mix(c, mix(uGlow, uPaper, 0.55), gap * smoothstep(0.12, 0.5, heat));
  c = mix(c, uTip, (1.0 - smoothstep(0.003, 0.012, crack)) * (1.0 - smoothstep(0.05, 0.3, heat)) * 0.6);
  float rim = smoothstep(0.55, 1.0, 1.0 - b.n.z);
  c = mix(c, uPaper, rim * 0.5 * smoothstep(-0.6, 0.6, -b.n.y + 0.3));

  // Snow on the head hangs over in soft lumps.
  float drift = 0.08 * sin(b.p.x * 7.0 + 0.6) + 0.05 * sin(b.p.x * 13.0 + 2.0) + 0.04 * sin(b.p.x * 23.0);
  float snow = b.p.y - (uTop + 0.34 + drift - 0.16 * b.p.x * b.p.x);
  float ridge = b.skin - 0.055 - 0.02 * sin(b.p.x * 9.0);
  float cap = max(snow, ridge);
  float shade = max(snow - 0.05, b.skin);
  c = mix(c, uDeep, 0.45 * cover(shade, 0.045));
  paint = ink(c * uDim, cover(b.skin));

  for (int i = 0; i < 5; i++) {
    float k = float(i);
    float x = -0.62 + k * 0.31 + 0.1 * (hash(vec2(k, 2.0)) - 0.5);
    float from = uTop + 0.3 - 0.16 * x * x + 0.08 * sin(x * 7.0 + 0.6);
    float reach = 0.14 + 0.13 * hash(vec2(k, 5.0));
    float t = clamp((b.p.y - from) / reach, 0.0, 1.0);
    float spike = abs(b.p.x - x) - 0.034 * (1.0 - t);
    spike = max(spike, max(from - b.p.y, b.p.y - from - reach));
    vec3 clear = mix(uPaper, uTip, 0.35 + 0.4 * step(x, b.p.x));
    paint = over(ink(clear, cover(spike) * 0.92 * cover(b.skin)), paint);
  }

  float soft = grain(b.p * 5.0) * 0.5 + grain(b.p * 80.0) * 0.12;
  float puff = 1.0 - smoothstep(-0.16, 0.02, snow);
  float pale = clamp(0.35 + puff * 0.6 + soft * 0.3 - 0.35 * max(b.n.x, 0.0), 0.0, 1.0);
  vec3 white = mix(mix(uTip, uBase, 0.25), uPaper, pale);

  // Cold light along the ridge keeps snow visible on a white page.
  white = mix(white, mix(uTip, uBase, 0.65), smoothstep(-0.075, 0.0, ridge) * 0.85);
  paint = over(ink(white, cover(cap)), paint);
#elif defined(GLOSSY)
  // Early computer graphics: a hard light, a colored fill and a painted sky in the reflections.
  vec3 c = mix(uDeep * 0.45, uBase, smoothstep(-0.25, 0.75, lit));
  c = mix(c, uTip, smoothstep(0.55, 1.0, lit) * 0.55);
  float back = max(dot(b.n, normalize(vec3(0.75, 0.42, 0.1))), 0.0);
  c += uAccent * pow(back, 2.6) * 0.85;
  vec3 mirror = reflect(vec3(0.0, 0.0, -1.0), b.n);
  float sky = (1.0 - smoothstep(-0.5, 0.05, mirror.y));
  float ground = smoothstep(0.0, 0.18, mirror.y);
  c = mix(c, uPaper, 0.2 * sky * (1.0 - b.n.z * 0.4));
  c *= 1.0 - 0.2 * ground * (1.0 - smoothstep(0.2, 0.75, mirror.y));
  vec3 toward = normalize(uLight + vec3(0.0, 0.0, 1.0));
  vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), toward));
  vec2 lamp = vec2(dot(b.n, across), dot(b.n, cross(toward, across)));
  float spot = 1.0 - smoothstep(0.1, 0.2, length(lamp * vec2(1.0, 1.25)));
  c = mix(c, vec3(1.0), spot * 0.92 + 0.5 * gloss(b.n, 9.0) * (1.0 - spot));

  // A palette with few colors left a fine pattern.
  vec2 screen = floor(vAt * min(uPx, 96.0));
  float checker = mod(screen.x + screen.y, 2.0) - 0.5;
  c = mix(c, floor(clamp(c, 0.0, 1.0) * 20.0 + 0.5 + checker * 0.62) / 20.0, detail(0.06));
  paint = ink(c * uDim, cover(b.skin));
#elif defined(STONE)
  // Three flat tones for the three directions of an impossible building.
  float top = dot(b.n, normalize(vec3(0.0, -1.0, 0.32)));
  float left = dot(b.n, normalize(vec3(-0.86, 0.34, 0.62)));
  float right = dot(b.n, normalize(vec3(0.86, 0.34, 0.62)));
  float height = clamp((b.p.y - uTop) / (0.96 - uTop), 0.0, 1.0);
  float roof = top - max(left, right);
  float wall = left - right;
  vec3 light = mix(uTip, uPaper, 0.25);
  vec3 one = mix(uBase, mix(uBase, uTip, 0.35), 1.0 - height);
  vec3 two = mix(uAccent, mix(uAccent, uPaper, 0.35), 1.0 - height);
  float share = cut(wall);
  vec3 c = mix(two, one, share);

  // Steps climb the corner between the walls and the roof.
  // The merlons have one height, no matter how fast the surface bends.
  float comb = abs(fract(b.at.x * 7.0) - 0.5) - 0.25;
  float bend = max(length(vec2(dFdx(roof), dFdy(roof))) * uPx, 0.5);
  float merlon = roof + 0.075 * min(bend, 2.6) * step(0.0, comb);
  float crown = cut(merlon);
  c = mix(c, light, crown);
  c = mix(c, mix(light, uPaper, 0.7), crown * (1.0 - cut(merlon - 0.05)) * 0.8);
  vec2 s = b.at - vec2(0.34, 0.9);
  float tread = floor(s.x * 9.0) / 9.0;
  float flight = max(abs(s.x - 0.12) - 0.36, -(s.y + 0.12 + tread * 0.62));
  float riser = fract(s.x * 9.0);
  c = mix(c, mix(uAccent, uInk, 0.32 - 0.22 * riser), cover(flight) * (1.0 - share));

  // Small arched windows.
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 w = b.at - vec2(-0.62 + 0.035 * k * k, uCenter + 0.1 + 0.24 * k);
    w.x = abs(w.x);
    float arch = w.y < 0.0 ? length(w) - 0.045 : max(w.x - 0.045, w.y - 0.075);
    c = mix(c, mix(uDeep, uInk, 0.35), cover(arch) * share);
  }

  c = mix(c, uPaper, cover(abs(wall) / 1.45 - 0.007) * (1.0 - crown) * 0.7);
  paint = ink(c * uDim, cover(b.skin));
#endif

  return drawEyes(b, paint);
#endif
}

vec4 drawWire() {
  Wire w = wire(vAt);
  vec3 n = wireNormal(w);
  float lit = dot(n, uLight);
  float d = w.d - 0.008;
  float side = w.side;

#if defined(PAPER)
  Wire s = wire(vAt - vec2(0.024, 0.036));
  vec4 paint = ink(uInk, cover(s.d - 0.03, 0.03) * 0.3);
  paint = over(ink(sheet(uPaper, vAt), cover(d - 0.03)), paint);
  return over(ink(sheet(mix(uBase, uTip, 0.25 * step(side, 0.0)), vAt), cover(d)), paint);
#elif defined(PLASTICINE)
  d += 0.02 * (grain(vec2(w.along * 9.0, uBeat * 0.4)) - 0.5);
  vec2 slope = 0.5 * (vec2(fbm(vAt * 9.0 + uBeat * 0.2), fbm(vAt * 9.0 + 50.0)) - 0.5);
  n = normalize(n - vec3(slope, 0.0));
  float light = dot(n, uLight);
  vec3 c = mix(mix(uDeep, uBase, 0.3), uBase, smoothstep(-0.3, 0.5, light));
  c = mix(c, uTip, 0.5 * smoothstep(0.4, 1.0, light)) + 0.14 * gloss(n, 14.0);
  return ink(c, cover(d - 0.008));
#elif defined(THUMBED)
  vec3 p = vec3(w.side * uWire.y * 2.0, w.along, n.z * uWire.y * 2.0) + 4.0;
  Marks m = thumb(p * 1.6);
  n = dent(n, m);
  vec3 c = light(tint(toLight(uBase), p, m), n, 0.645, 1.0, 1.0);
  return ink(toScreen(c) * uDim, cover(d + 0.012 * clayNoise(vec3(w.along * 5.0, side, 2.0))));
#elif defined(YARN)
  bool ball = uWire.x < uWire.y;
  float twist = ball ? w.n.x * 2.2 + 1.3 * w.n.y : w.along / (uWire.y * 0.95) + side * 0.42;
  float f = fract(twist) * 2.0 - 1.0;
  vec3 c = thread(f, side * 2.0, uBase) * mix(0.62, 1.15, smoothstep(-0.6, 0.8, lit));
  d -= 0.01 * (1.0 - f * f);
  vec4 fuzz = ink(uBase, cover(d - 0.018 * grain(vAt * 70.0), 0.012) * 0.45);
  return over(ink(c, cover(d)), fuzz);
#elif defined(CLOTH)
  float ring = fract(w.along / 0.16);
  float band = cover((abs(ring - 0.5) - 0.2) * 0.16) * step(uWire.y, uWire.x);
  vec3 c = mix(uBase, mix(uBase, uPaper, 0.6), band);
  c *= mix(0.6, 1.12, smoothstep(-0.5, 0.8, lit));
  float dash = max(abs(side) * uWire.y - 0.008, (abs(fract(w.along / 0.07) - 0.5) - 0.3) * 0.07);
  c = mix(c, uInk, cover(dash) * 0.8 * step(uWire.y, uWire.x));
  return ink(c, cover(d));
#elif defined(LEAD)
  float seg = w.along / 0.17;
  vec3 c = mix(uBase, uTip, 0.8 * hash(vec2(floor(seg), 4.0)));
  c *= 0.8 + 0.5 * smoothstep(-0.4, 0.9, lit);
  c += 0.6 * smoothstep(0.9, 0.98, dot(n, normalize(uLight + vec3(0.0, 0.0, 0.8))));
  float joint = min(fract(seg), 1.0 - fract(seg)) * 0.17 - 0.012;
  c = mix(c, uInk, cover(joint) * step(uWire.y, uWire.x));
  vec4 paint = ink(uInk, cover(d - 0.024));
  return over(ink(min(c, 1.0), cover(d + 0.006)), paint);
#elif defined(BRASS)
  bool plain = luma(abs(uBase - uCoat)) < 0.05;
  vec3 tone = plain ? uAccent : uBase;
  vec3 c = mix(tone * 0.3, tone, smoothstep(-0.4, 0.45, lit));
  c = mix(c, uPaper, smoothstep(0.7, 0.97, lit) * 0.85);
  float ring = max(abs(fract(w.along / 0.15) - 0.5) * 0.15 - 0.014, 0.0);
  c = mix(c, c * 0.45, cover(ring - 0.002) * step(uWire.y, uWire.x));
  return over(ink(c, cover(d)), ink(uInk, cover(d - 0.012)));
#elif defined(ICE)
  vec3 c = mix(uDeep, uBase, smoothstep(-0.5, 0.4, lit));
  c = mix(c, uPaper, smoothstep(0.35, 0.95, lit) * 0.85);
  float snow = smoothstep(0.1, 0.35, -n.y + 0.25 * (grain(vAt * 22.0) - 0.5));
  c = mix(c, uPaper, snow * 0.9);
  d -= 0.014 * snow;
  c = mix(c, mix(uTip, uBase, 0.65), smoothstep(-0.022, 0.0, d) * snow * 0.85);
  return ink(c, cover(d));
#elif defined(GLOSSY)
  vec3 c = mix(uDeep * 0.45, uBase, smoothstep(-0.25, 0.7, lit));
  c += uAccent * pow(max(dot(n, normalize(vec3(0.75, 0.42, 0.1))), 0.0), 2.6) * 0.8;
  c = mix(c, vec3(1.0), smoothstep(0.955, 0.985, dot(n, normalize(uLight + vec3(0.0, 0.0, 1.0)))) * 0.95);
  return ink(min(c, 1.0), cover(d));
#elif defined(STONE)
  // Parts that show a state keep their own color on both sides.
  bool plain = luma(abs(uBase - uCoat)) < 0.05;
  vec3 dark = plain && uWire.x > uWire.y ? uAccent : mix(uBase, uInk, 0.3);
  vec3 c = mix(dark, mix(uBase, uPaper, 0.1), cover(side * uWire.y));
  c = mix(c, mix(uTip, uPaper, 0.4), cut(-n.y - 0.72));
  return ink(c, cover(d));
#else
  return ink(uBase, cover(d));
#endif
}
`

export { CRAFT }
