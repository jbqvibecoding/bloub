/** A plain robe with a scarf before a low sun. Everything else is sand. */
const MIRAGE = `
const vec2 SUN = vec2(-0.6, -0.94);

vec4 paintEye(Body b, Eye e, vec4 under) {
  return over(ink(uFelt, cover(e.d - 0.006)) * e.alpha, under);
}

// Where the scarf goes around the body. It rises toward the side on which its end flies.
float collar(vec2 q) {
  return 0.47 - 0.15 * q.x * q.x - 0.07 * q.x + 0.012 * sin(q.x * 5.0 + 1.0);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  vec2 sun = normalize(vec2(-0.72, -0.7));

  // The sun stands behind it, so the front has two flat shades. Cloth hangs straight below the scarf.
  vec3 light = mix(uBase, uPaper, 0.16);
  vec3 dark = mix(uBase, uInk, 0.62);
  float side = dot(vec2(b.n.x, b.n.y * mix(1.0, 0.15, smoothstep(-0.2, 0.35, b.n.y))), sun);
  vec3 c = mix(uBase, dark, cut(-0.42 - side));

  // Long folds hang from the scarf and open toward the hem.
  float neck = q.y - collar(q);

  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float x = -0.62 + 0.36 * k;
    float wide = 0.006 + 0.085 * (q.y - 0.52);
    float fold = max(abs(q.x - x - 0.3 * x * (q.y - 0.5)) - wide, -neck);
    c = mix(c, side > -0.42 ? dark : mix(uBase, uInk, 0.85), cover(fold));
  }

  // The scarf is lighter, with one plain stripe.
  float band = abs(neck - 0.02) - 0.085 - 0.015 * sin(q.x * 3.0);
  c = mix(c, dark, cover(abs(neck - 0.125) - 0.03));
  c = mix(c, mix(light, uBase, step(0.06, neck)), cover(band));
  c = mix(c, uAccent, cover(abs(neck + 0.032) - 0.0085));

  // One clean edge of light.
  float rise = dot(b.n.xy, sun);
  c = mix(c, uPaper, cover(-b.skin - 0.05 * smoothstep(0.25, 0.85, rise)) * step(0.3, rise));
  return ink(c, cover(b.skin));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  vec3 c = mix(mix(uBase, uInk, 0.4), uBase, cut(lit + 0.1));
  c = mix(c, mix(uBase, uPaper, 0.55), cut(lit - 0.8));
  return over(ink(c, cover(w.d)), ink(uInk, cover(w.d - 0.024)));
}

// A dune with one sharp ridge. The side toward the sun glows, and the other one is plain sand.
vec4 dune(vec4 under, vec2 v, vec2 peak, vec2 fall, float bend, vec3 sand, vec3 glow, float inside) {
  vec2 q = v - peak;
  float slope = q.x < 0.0 ? fall.x : fall.y;
  float high = q.y - slope * (sqrt(q.x * q.x + 0.003) - 0.055);
  float ridge = q.x - bend * sin(max(q.y, 0.0) * 2.7) - 0.08 * q.y;
  vec3 c = mix(sand, glow, cover(ridge));
  return over(ink(c, cover(-high / sqrt(1.0 + slope * slope)) * inside), under);
}

// Loose cloth in the wind. It starts at a point and gets narrow toward its end.
float cloth(vec2 v, vec2 from, float lean, float reach, float wide, float seed) {
  vec2 q = turned(-lean) * (v - from);
  float t = clamp(q.x / reach, 0.0, 1.0);
  float wave = (0.05 + 0.12 * t) * reach * sin(t * 6.0 - uTime * 2.1 + seed) * smoothstep(0.0, 0.35, t);
  float d = abs(q.y - wave) - wide * (1.0 - 0.55 * t);
  return max(d * 0.82, max(-q.x, q.x - reach - 0.35 * (q.y - wave)));
}

vec4 drawBack() {
  vec2 v = vAt;
  float disk = length(v - vec2(0.0, -0.31)) - 1.56;
  float sky = cover(disk);
  float far = length(v - SUN);

  // The air is brightest around the sun.
  vec3 c = mix(uPaper, uAccent, smoothstep(0.42, 0.84, far));
  c = mix(c, uGlow, 0.6 * smoothstep(1.5, 2.5, far));
  c = mix(c, mix(uPaper, vec3(1.0), 0.55), cover(far - 0.5));
  vec4 paint = ink(c, sky);

  // A gate of stone, larger than any house. Haze hides its feet.
  vec2 g = v - vec2(-1.04, -0.74);
  float gate = max(abs(g.x) - 0.2 - 0.04 * g.y, -g.y - 0.34);
  gate = max(gate, -max(0.1 - g.x, g.y + 0.25));
  float hole = max(abs(g.x) - 0.09, -g.y);
  hole = min(hole, length(g) - 0.09);
  float haze = smoothstep(0.42, -0.05, g.y);
  paint = over(ink(mix(uGlow, uAccent, 0.3), cover(max(gate, -hole)) * sky * haze), paint);

  // Dunes from far to near. The far ones are nearly as light as the sky.
  vec3 pale = mix(uAccent, uPaper, 0.32);
  paint = dune(paint, v, vec2(0.98, -0.72), vec2(0.7, 0.62), -0.14, pale, mix(uGlow, uAccent, 0.66), sky);
  paint = dune(paint, v, vec2(-1.3, -0.42), vec2(0.3, 0.36), 0.2, mix(uAccent, uPaper, 0.16), mix(uGlow, uAccent, 0.34), sky);
  paint = dune(paint, v, vec2(1.28, -0.3), vec2(0.62, 0.3), -0.34, uAccent, mix(uGlow, uAccent, 0.12), sky);

  // The ground reaches beyond the sky on both sides.
  float x = v.x / 1.84;
  float top = 0.7 - (0.58 - 0.05 * sin(v.x * 2.4 + 0.6)) * (1.0 - x * x);
  float low = 1.76 - 1.06 * pow(abs(x), 2.6);
  float land = max(max(top - v.y, v.y - low) * 0.9, abs(v.x) - 1.84);
  c = uAccent;

  // It mirrors the sun in one broad path that runs toward the viewer.
  float path = 0.94 + 0.56 * smoothstep(-1.7, 0.7, v.x) + 0.03 * sin(v.x * 6.0 + 1.0);
  float broad = 0.17 * (1.0 - smoothstep(-1.7, 1.2, v.x)) + 0.03;
  c = mix(c, mix(uPaper, uAccent, 0.12), cover(abs(v.y - path) - broad) * cover(v.x - 0.95 + 0.6 * (v.y - 1.0)));

  // The long shadow of the figure has a clear edge.
  float tall = (v.y - 0.92) / 0.56;
  vec2 from = vec2(v.x - 1.02 * tall, 0.96 - 1.86 * tall);
  float shade = max(lookUp(undeform(from)).x * 0.36, max(0.92 - v.y, tall - 1.1));
  c = mix(c, mix(uGlow, uInk, 0.16), cover(shade));
  paint = over(ink(c, cover(land)), paint);

  // The end of the scarf flies behind the body, and scraps of the same cloth cross the sky.
  vec2 knot = rim(vec2(0.0, uFace.x + 0.3), vec2(1.0, 0.0)) + vec2(-0.12, 0.0);
  float one = cloth(v, knot, -0.78, 0.94, 0.115, 0.0);
  float two = cloth(v, knot + vec2(0.0, 0.06), -0.42, 0.78, 0.095, 0.8);
  vec3 light = mix(uBase, uPaper, 0.16);
  paint = over(ink(mix(uBase, uInk, 0.35), cover(two)), paint);
  paint = over(ink(light, cover(one)), paint);

  for (int i = 0; i < 2; i++) {
    float k = float(i);
    vec2 at = i == 0 ? vec2(-1.0, -1.34) : vec2(0.72, -1.16);
    at += vec2(0.03 * sin(uTime * 0.5 + k), 0.04 * sin(uTime * 0.7 + k * 2.0));
    float d = cloth(v, at, i == 0 ? -0.45 : -0.2, 0.34 - 0.08 * k, 0.042, 1.0 + k * 3.0);
    paint = over(ink(uBase, cover(d)), paint);
  }

  return paint;
}

// It lies on the sand already.
vec4 drawShadow(vec2 q) {
  return vec4(0.0);
}
`

/** A body of light deep in a forest. Everything is painted with a soft brush. */
const GLADE = `
vec4 paintEye(Body b, Eye e, vec4 under) {
  return over(ink(uFelt, cover(e.d - 0.006, 0.013)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  // Light has no form inside. Its edge breathes like a calm flame.
  float turn = b.lap * TAU;
  float breath = sin(turn * 9.0 + uTime * 0.9) + sin(turn * 14.0 - uTime * 0.7) + sin(turn * 23.0 + uTime * 0.5);
  float d = b.skin + 0.007 * breath;
  vec3 c = mix(uBase, vec3(1.0), 0.45 + 0.45 * smoothstep(0.02, -0.3, d));
  return ink(c, cover(d, 0.022));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  vec3 c = mix(uBase, vec3(1.0), 0.5 * smoothstep(0.3, 1.0, luma(uBase)));
  vec4 halo = ink(uBase, 0.5 * exp(-max(w.d, 0.0) * 13.0) * smoothstep(0.3, 0.1, w.d));
  vec4 shade = ink(uInk, 0.55 * cover(w.d - 0.05, 0.05));
  return over(ink(c, cover(w.d, 0.014)), over(halo, shade));
}

// Trunks of one row. They bend, and their feet spread.
float trunks(vec2 v, float gap, float size, float seed) {
  float x = v.x + 0.05 * sin(v.y * 1.9 + seed) + 0.02 * sin(v.y * 5.0 + seed * 3.0);
  float cell = floor(x / gap);
  float d = 1.0;

  for (int i = -1; i <= 1; i++) {
    float id = cell + float(i);
    float at = (id + 0.5 + 0.55 * (hash(vec2(id, seed)) - 0.5)) * gap;
    float lean = 0.12 * (hash(vec2(id, seed + 4.0)) - 0.5) * v.y;
    float wide = size * (0.65 + 0.7 * hash(vec2(id, seed + 8.0)));
    wide *= 1.0 + 0.9 * smoothstep(0.4, 1.0, v.y) + 0.4 * smoothstep(-0.9, -1.7, v.y);
    d = min(d, abs(x - at - lean) - wide);
  }

  return d;
}

// One long leaf from its stem at 0 along x.
float leaf(vec2 q, float size, float wide) {
  float t = clamp(q.x / size, 0.0, 1.0);
  float d = abs(q.y - 0.16 * size * t * t) - wide * sin(3.1416 * pow(t, 0.75));
  return max(d * 0.85, max(-q.x, q.x - size));
}

// A plant that shines on its own: its place, its size and how far it leans.
vec4 mushroom(vec4 under, vec2 v, vec2 at, float size, float lean) {
  vec2 q = turned(lean) * (v - at) / size;
  float shine = 0.9 + 0.1 * sin(uTime * 0.9 + at.x * 7.0);
  float stem = max(abs(q.x) - 0.1 - 0.06 * q.y * q.y, abs(q.y + 0.42) - 0.46) * size;
  vec2 c = q - vec2(0.0, -0.82);
  float cap = max(length(c * vec2(0.72, 1.0)) - 0.42, c.y - 0.1 - 0.12 * cos(c.x * 3.0)) * size;
  vec4 paint = over(ink(uGlow, 0.55 * shine * exp(-max(length(v - at + vec2(0.0, 0.8 * size)) - 0.3 * size, 0.0) * 7.0)), under);
  paint = over(ink(mix(uGlow, uPaper, 0.25), cover(stem, 0.012)), paint);
  vec3 light = mix(uGlow, uPaper, 0.2 + 0.6 * smoothstep(0.2, -0.45, c.y + 0.3 * c.x));
  return over(ink(light * shine, cover(cap, 0.012)), paint);
}

vec4 drawBack() {
  vec2 v = vAt;
  vec2 m = v - vec2(0.0, -0.02);
  float brush = fbm(turned(0.5) * v * vec2(2.2, 5.0) + 3.0);
  float edge = length(m) + 0.1 * (brush - 0.5);

  if (edge > 2.05) {
    return vec4(0.0);
  }

  // Air takes on the color of the light, and it gets dark away from it.
  float far = length((v - vec2(-0.1, -0.5)) * vec2(0.95, 0.9));
  float air = smoothstep(1.45, 0.45, far + 0.4 * (brush - 0.5));
  vec3 c = mix(mix(uAccent, uInk, 0.18), mix(uAccent, uGlow, 0.85), air);

  // Trees, from pale to dark.
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float d = trunks(v, 0.36 + 0.2 * k, 0.05 + 0.04 * k, 3.0 + 7.0 * k);
    vec3 wood = i == 0 ? mix(uAccent, uGlow, 0.38) : i == 1 ? uAccent : mix(uAccent, uInk, 0.42);
    c = mix(c, mix(wood, mix(uAccent, uInk, 0.42), 0.6 * smoothstep(0.7, 1.5, far)), cover(d, 0.034 - 0.008 * k));
  }

  // Beams fall from the upper left through the leaves.
  float across = dot(v, vec2(0.84, -0.54)) + 0.1;
  float beam = smoothstep(0.4, 0.75, grain(vec2(across * 4.6, 0.05 * uTime))) * smoothstep(-0.95, -0.4, across) * smoothstep(1.5, 0.7, across);
  c = mix(c, mix(uGlow, uPaper, 0.35), beam * 0.6 * smoothstep(1.1, -1.2, v.y));

  // The canopy closes above.
  float crown = fbm(v * vec2(2.3, 3.1) + 11.0);
  c = mix(c, mix(uAccent, uInk, 0.28), cover(v.y + 1.5 - 1.3 * (crown - 0.45) - 0.3 * m.x * m.x, 0.09) * 0.92);

  // The body lights what is close to it.
  float near = max(lookUp(undeform(v)).x, 0.0);
  c = mix(c, mix(uGlow, uPaper, 0.42), 0.86 * exp(-near * 8.0));

  // Moss on a fallen trunk.
  float top = 0.93 + 0.055 * v.x * v.x + 0.03 * sin(v.x * 5.0 + 1.0) + 0.05 * (grain(vec2(v.x * 13.0, 2.0)) - 0.5);
  float low = v.y - top;
  float glow = exp(-v.x * v.x * 0.9) * smoothstep(0.42, 0.0, low + 0.2 * (brush - 0.5));
  vec3 moss = mix(uAccent, uInk, 0.62 * smoothstep(0.04, 0.6, low + 0.3 * (brush - 0.5)));
  c = mix(c, mix(moss, mix(uGlow, uPaper, 0.25), 0.8 * glow), cover(-low, 0.02));
  vec4 paint = vec4(c, 1.0);

  // Mushrooms stand along the way.
  for (int i = 0; i < 6; i++) {
    float k = float(i);
    vec2 at = i == 0 ? vec2(-1.38, 1.06) : i == 1 ? vec2(-1.12, 1.08) : i == 2 ? vec2(-0.9, 1.14) : i == 3 ? vec2(1.17, 1.08) : i == 4 ? vec2(1.43, 1.08) : vec2(0.95, 1.15);
    float size = i == 0 ? 0.3 : i == 1 ? 0.46 : i == 3 ? 0.52 : i == 4 ? 0.32 : 0.2;
    paint = mushroom(paint, v, at, size, 0.2 * sin(k * 2.4));
  }

  // A few motes rise.
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float t = fract(uTime * (0.03 + 0.02 * hash(vec2(k, 1.0))) + hash(vec2(k, 2.0)));
    vec2 at = vec2(2.9 * (hash(vec2(k, 3.0)) - 0.5) + 0.08 * sin(uTime * 0.6 + k), 1.0 - 2.4 * t);
    float mote = exp(-length(v - at) * (42.0 + 30.0 * hash(vec2(k, 5.0)))) * smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.7, t);
    paint.rgb = mix(paint.rgb, uPaper, min(mote * 1.8, 1.0));
  }

  // The painting ends in loose strokes, darker than the rest of the woods.
  paint.rgb = mix(paint.rgb, mix(uAccent, uInk, 0.36), 0.9 * smoothstep(1.2, 1.7, edge));
  paint *= cover(edge - 1.7 + 0.13 * (grain(turned(0.5) * v * vec2(2.4, 9.0)) - 0.5), 0.05);

  // Twigs hang into the picture. They are close, dark and without detail.
  float dark = 0.0;

  for (int i = 0; i < 4; i++) {
    float k = float(i);
    vec2 from = i == 0 ? vec2(-1.44, -1.02) : i == 1 ? vec2(1.36, -1.12) : i == 2 ? vec2(-1.36, 1.2) : vec2(1.42, 1.1);
    float way = i == 0 ? 0.36 : i == 1 ? 2.66 : i == 2 ? -0.3 : -2.86;
    way += 0.035 * sin(uTime * 0.6 + k * 2.0);
    float scale = i == 1 ? 1.12 : i == 2 ? 0.94 : 1.0;
    vec2 q = turned(-way) * (v - from) / scale;

    if (length(q - vec2(0.45, 0.0)) > 1.05) {
      continue;
    }

    q.y -= 0.24 * q.x * q.x * (mod(k, 2.0) * 2.0 - 1.0);
    float d = max(abs(q.y) - 0.024 * (1.2 - q.x), abs(q.x - 0.36) - 0.52);

    for (int j = 0; j < 8; j++) {
      float n = float(j);
      float side = mod(n, 2.0) * 2.0 - 1.0;
      float lean = side * (1.1 - 0.09 * n + 0.25 * (hash(vec2(n, k)) - 0.5));
      float size = (0.42 - 0.02 * n) * (0.8 + 0.4 * hash(vec2(n, k + 5.0)));
      vec2 p = turned(-lean) * (q - vec2(-0.04 + 0.125 * n, 0.0));
      d = min(d, leaf(vec2(p.x, p.y * side), size, 0.16 * size + 0.018));
    }

    dark = max(dark, cover(d * scale, 0.03));
  }

  return over(ink(uInk, dark), paint);
}

vec4 drawShadow(vec2 q) {
  return vec4(0.0);
}
`

/** A hood of shadow with a pale face, on a bridge before towers in the mist. */
const BELFRY = `
vec4 paintEye(Body b, Eye e, vec4 under) {
  vec4 paint = over(ink(uInk, cover(e.d - 0.012)) * e.alpha, under);

  // A small spark keeps the eye alive.
  vec2 c = (e.q - vec2(-0.3, -0.42) * e.extent) / (0.2 * e.extent.x);
  return over(ink(uPaper, cover((length(c) - 1.0) * 0.2 * e.extent.x)) * e.alpha * 0.9, paint);
}

// The lit part of the face: two discs that grow together, with a point below.
float mask(vec2 q) {
  vec2 p = q;
  p.x = abs(p.x);
  float lobe = length((p - vec2(0.27, -0.03)) * vec2(1.0, 0.92)) - 0.335;
  float low = length((p - vec2(0.1, 0.18)) * vec2(1.0, 0.95)) - 0.24;
  float t = clamp(0.5 + 0.5 * (low - lobe) / 0.12, 0.0, 1.0);
  return mix(low, lobe, t) - 0.12 * t * (1.0 - t);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = (b.at - vec2(0.0, uFace.x)) / mix(1.0, uFace.y, 0.8);
  float rough = 0.02 * (grain(b.at * 7.0) - 0.5) + 0.012 * (grain(b.at * 19.0) - 0.5);

  // The cloak is one dark shape. Its hem is torn.
  float tear = 0.13 * abs(fract(b.at.x * 3.7 + 0.12 * sin(b.at.x * 9.0)) - 0.5) * smoothstep(0.5, 0.85, b.at.y);
  vec4 paint = ink(uInk, cover(b.skin + tear + rough * 0.6));

  // Two folds show that it is cloth.
  for (int i = 0; i < 4; i++) {
    float x = -0.54 + 0.36 * float(i);
    float fold = abs(b.at.x - x * (0.62 + 0.55 * b.at.y)) - 0.032 * smoothstep(0.42, 0.95, b.at.y);
    paint = over(ink(mix(uInk, uAccent, 0.75), cover(max(fold, 0.44 - b.at.y) + rough * 0.5) * cover(b.skin + tear + 0.03)), paint);
  }

  // The face is the only light on it.
  float d = mask(q - 0.55 * gaze()) + rough;
  paint = over(ink(mix(uInk, uGlow, 0.35), cover(d - 0.045, 0.03) * 0.8), paint);
  float shade = smoothstep(-0.2, 0.42, q.y - 0.55 * gaze().y + 0.25 * abs(q.x)) * 0.35 + 0.5 * smoothstep(-0.09, 0.0, d);
  paint = over(ink(mix(uPaper, uGlow, shade * 0.62), cover(d)), paint);

  // A small beak.
  vec2 p = q - 0.85 * gaze() - vec2(0.0, 0.17);
  float beak = max(abs(p.x) - 0.05 * (1.0 - p.y / 0.13), max(-p.y, p.y - 0.13));
  return over(ink(uInk, cover(beak + rough * 0.4)), paint);
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  float rough = 0.008 * (grain(vAt * 24.0) - 0.5);

  // The antenna belongs to the cloak. Every sign is a small light.
  if (uWire.w > 0.5 && uWire.x > uWire.y) {
    vec4 mist = ink(uPaper, 0.4 * cover(w.d - 0.05, 0.05));
    return over(ink(uInk, cover(w.d + rough + 0.01)), mist);
  }

  vec4 halo = ink(uGlow, 0.7 * exp(-max(w.d, 0.0) * 15.0) * smoothstep(0.26, 0.1, w.d));
  vec4 rim = ink(uInk, cover(w.d - 0.03 + rough));
  return over(ink(uBase, cover(w.d + rough)), over(rim, halo));
}

// One bell tower: where its cross stands, how wide it is, and how far down it reaches.
float belltower(vec2 v, vec2 top, float wide) {
  vec2 q = (v - top) / wide;
  float side = abs(q.x);

  // Cross, pointed roof, room of the bell with a round opening, ledge and shaft.
  float d = min(max(side - 0.07, abs(q.y - 0.42) - 0.42), max(side - 0.26, abs(q.y - 0.32) - 0.06));
  d = min(d, max(side - 0.08 - 0.62 * pow(clamp((q.y - 0.8) / 1.5, 0.0, 1.0), 1.3), max(0.8 - q.y, q.y - 2.3)) * 0.85);
  float room = max(side - 0.62, max(2.25 - q.y, q.y - 3.9));
  float opening = min(max(side - 0.3, abs(q.y - 3.35) - 0.4), length(q - vec2(0.0, 2.95)) - 0.3);
  room = max(room, -opening);
  float bell = max(side - 0.09 - 0.17 * smoothstep(2.75, 3.3, q.y), max(2.65 - q.y, q.y - 3.32));
  d = min(d, min(room, min(bell, max(side - 0.02, abs(q.y - 2.7) - 0.2))));
  d = min(d, max(side - 0.8, abs(q.y - 3.95) - 0.1));
  d = min(d, max(side - 0.55 - 0.02 * q.y, 3.9 - q.y));
  return d * wide;
}

vec4 drawBack() {
  vec2 v = vAt;
  vec2 m = v - vec2(0.0, -0.13);
  float rough = fbm(v * 3.2 + 4.0) - 0.5;
  float edge = box(m, vec2(1.66, 1.66), 0.66) + 0.13 * rough + 0.02 * (grain(v * 17.0) - 0.5);

  if (edge > 0.12) {
    return vec4(0.0);
  }

  // Night above and in the depth. Some light comes through the clouds.
  float clouds = fbm(vec2(v.x * 1.3 - 0.02 * uTime, v.y * 2.6) + 8.0) - 0.5;
  vec2 moon = (v - vec2(-0.35, -0.95)) * vec2(0.8, 1.0);
  vec3 c = mix(uAccent, uGlow, clamp(0.4 * exp(-dot(moon, moon) * 1.6) + 0.3 * clouds, 0.0, 1.0));

  // Towers stand in two rows, the far ones nearly as pale as the air.
  float wobble = 0.018 * (grain(v * 6.0) - 0.5) + 0.01 * (grain(v * 15.0) - 0.5);
  float far = min(belltower(v, vec2(-0.42, -1.62), 0.1), min(belltower(v, vec2(0.6, -1.3), 0.09), belltower(v, vec2(-0.72, -1.12), 0.07)));
  c = mix(c, mix(uGlow, uPaper, 0.06), cover(far + wobble, 0.013) * 0.9);
  float middle = min(belltower(v, vec2(1.0, -1.58), 0.17), belltower(v, vec2(-1.06, -1.34), 0.155));
  c = mix(c, mix(uAccent, uGlow, 0.62), cover(middle + wobble, 0.011));

  // Mist rises between the towers and the bridge. It is always lighter than the figure.
  float near = max(lookUp(undeform(v)).x, 0.0);
  float mist = exp(-near * 4.4) * (0.95 + 0.5 * clouds);
  float bank = smoothstep(-0.65, 0.8, v.y + 0.6 * clouds) * smoothstep(1.2, 0.85, v.y);
  c = mix(c, mix(uGlow, uPaper, 0.12), clamp(0.9 * bank, 0.0, 1.0));
  c = mix(c, mix(uGlow, uPaper, 0.5), clamp(0.9 * mist, 0.0, 1.0));
  c = mix(c, mix(uAccent, uInk, 0.2), smoothstep(0.98, 1.3, v.y));
  vec4 paint = vec4(c, 1.0);

  // An iron bridge: a deck, posts with a rail, and an arch with braces below.
  float deck = max(0.93 - v.y, v.y - 1.03) + wobble;
  vec2 cell = vec2(mod(v.x + 0.2, 0.4) - 0.2, v.y);
  float post = max(abs(cell.x) - 0.017, max(0.6 - v.y, v.y - 0.95));
  float knob = length(cell - vec2(0.0, 0.59)) - 0.034;
  float railing = abs(v.y - 0.68) - 0.014;
  float bars = max(abs(mod(v.x, 0.1) - 0.05) - 0.007, abs(v.y - 0.81) - 0.14);
  float arch = abs(length(vec2(v.x, (v.y - 2.42) * 1.0)) - 1.28) - 0.035;
  vec2 b = vec2(mod(v.x, 0.36) - 0.18, v.y - 1.16);
  float brace = max(abs(abs(b.x) - 0.18 + 0.55 * abs(b.y)) - 0.014, abs(v.y - 1.12) - 0.14);

  // What stands above the deck is lighter than the figure, so the figure never merges with it.
  vec3 pale = mix(uAccent, uGlow, 0.34);
  paint = over(ink(pale, cover(min(min(post, knob), min(railing, bars)) + wobble * 0.5)), paint);
  paint = over(ink(uInk, cover(min(deck, min(arch, brace)) + wobble * 0.5)), paint);

  // The lamp at the end of the bridge.
  vec2 l = v - vec2(1.27, 0.3);
  float flame = 0.9 + 0.1 * sin(uTime * 1.7) * sin(uTime * 2.9);
  paint = over(ink(mix(uGlow, uPaper, 0.6), 0.8 * flame * exp(-dot(l, l) * 9.0)), paint);
  float pole = max(abs(l.x) - 0.02, max(0.1 - l.y, l.y - 0.63));
  float cage = max(abs(abs(l.x) - 0.075 + 0.12 * l.y) - 0.012, abs(l.y) - 0.13);
  float lid = max(abs(l.x) - 0.12 * smoothstep(-0.26, -0.12, l.y) - 0.012, max(-0.26 - l.y, l.y + 0.11));
  float foot = max(abs(l.x) - 0.09, abs(l.y - 0.13) - 0.022);
  paint = over(ink(uPaper, cover(length(l * vec2(1.25, 0.8)) - 0.062) * flame), paint);
  paint = over(ink(pale, cover(min(min(pole, cage), min(lid, foot)) + wobble * 0.3)), paint);

  // Three cold flowers grow at the other end.
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 at = i == 0 ? vec2(-1.2, 0.52) : i == 1 ? vec2(-1.38, 0.66) : vec2(-1.05, 0.72);
    at.x += 0.015 * sin(uTime * 0.8 + k * 2.0);
    vec2 q = v - at;
    float stem = max(abs(q.x + 0.12 * q.y * q.y - 0.02 * sin(q.y * 9.0)) - 0.011, max(-q.y, v.y - 0.93));
    float bud = max(length(q * vec2(1.0, 0.72)) - 0.055, q.y - 0.045);
    paint = over(ink(mix(uGlow, uPaper, 0.5), 0.55 * exp(-dot(q, q) * 60.0)), paint);
    paint = over(ink(pale, cover(stem)), paint);
    paint = over(ink(mix(uPaper, uGlow, smoothstep(-0.02, 0.06, q.y) * 0.6), cover(bud)), paint);
  }

  // Rock closes the picture, and vines hang from it.
  float rock = -edge - 0.09 - 0.5 * smoothstep(0.3, 1.6, abs(m.x)) * smoothstep(-0.7, -1.8, m.y) - 0.15 * (grain(vec2(v.x * 4.0, 1.0)) - 0.3) * smoothstep(0.2, -1.3, v.y);
  float stone = fbm(turned(0.4) * v * vec2(3.0, 7.0)) - 0.5;
  paint = over(ink(mix(uAccent, uInk, clamp(0.35 + 0.9 * stone, 0.0, 0.8)), cover(rock)), paint);

  for (int i = 0; i < 6; i++) {
    float k = float(i);
    float x = i == 0 ? -1.42 : i == 1 ? -1.24 : i == 2 ? -1.02 : i == 3 ? 1.02 : i == 4 ? 1.24 : 1.42;
    float reach = -0.35 - 0.75 * hash(vec2(k, 2.0));
    vec2 q = v - vec2(x + 0.05 * sin(v.y * 3.0 + uTime * 0.6 + k * 1.7) * smoothstep(-1.6, 0.0, v.y), 0.0);
    float stem = max(abs(q.x) - 0.011, q.y - reach);
    vec2 p = vec2(q.x, mod(q.y + 0.07 * k, 0.17) - 0.085);
    float side = mod(floor((q.y + 0.07 * k) / 0.17), 2.0) * 2.0 - 1.0;
    p = turned(-0.75 * side) * (p - vec2(side * 0.05, 0.0));
    float petal = max((length(p * vec2(1.0, 2.1)) - 0.062) * 0.6, q.y - reach);
    paint = over(ink(uInk, cover(min(stem, petal))), paint);
  }

  return paint * cover(edge, 0.012);
}

vec4 drawShadow(vec2 q) {
  return ink(uInk, 0.5 * cover(length(q * vec2(0.62, 6.0)) - 0.4, 0.12));
}
`

/** A hiker in the shade of a hill, before ridges that fade into the evening light. */
const LOOKOUT = `
const vec2 SUN = vec2(0.72, -0.86);

vec4 paintEye(Body b, Eye e, vec4 under) {
  return over(ink(uFelt, cover(e.d - 0.008)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  vec2 sun = normalize(vec2(0.78, -0.62));
  float rise = dot(b.n.xy, sun);
  vec3 dark = mix(uBase, uInk, 0.6);
  vec3 c = uBase;

  // The shirt is the only place with a pattern.
  float neck = q.y - 0.42 + 0.17 * q.x * q.x;
  vec2 g = vec2(q.x / (1.0 - 0.25 * max(q.y - 0.4, 0.0)), q.y + 0.1 * q.x * q.x);
  vec2 a = abs(fract(g / vec2(0.35, 0.27) + vec2(0.5, 0.05)) - 0.5) * vec2(0.35, 0.27);
  vec3 plaid = mix(uBase, uAccent, 0.42);
  plaid = mix(plaid, dark, 0.55 * cover(a.x - 0.07));
  plaid = mix(plaid, dark, 0.55 * cover(a.y - 0.055));
  plaid = mix(plaid, uAccent, 0.8 * max(cover(abs(a.x - 0.14) - 0.011), cover(a.y - 0.011)));
  c = mix(c, plaid, cover(-neck));

  // An open collar, and two straps of a pack.
  float fold = max(abs(neck - 0.045) - 0.055, 0.07 - abs(q.x));
  fold = max(fold, abs(q.x) - 0.42 + 1.1 * neck);
  c = mix(c, mix(uBase, uAccent, 0.5), cover(fold));
  float strap = max(abs(abs(q.x) - 0.56 + 0.12 * (q.y - 0.4)) - 0.06, -neck);
  c = mix(c, uInk, cover(strap));
  c = mix(c, uAccent, cover(max(abs(q.y - 0.66) - 0.026, strap + 0.012)));

  // Everything away from the sun lies in one flat shade.
  c = mix(c, mix(c, uInk, 0.52), cut(-0.3 - rise - 0.12 * b.n.y));

  // Low light catches the edge.
  float edge = -b.skin - 0.062 * smoothstep(0.2, 0.9, rise);
  c = mix(c, mix(uPaper, uFelt, 0.4), cover(edge) * step(0.22, rise));
  return ink(c, cover(b.skin));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  float rise = dot(n.xy, normalize(vec2(0.78, -0.62)));
  vec3 c = mix(uBase, mix(uBase, uFelt, 0.62), cover((0.42 - rise) * uWire.y));
  return over(ink(c, cover(w.d)), ink(uInk, cover(w.d - 0.026)));
}

// Hills in one color: the middle of their height, how high they are, how wide, and a number of their own.
float ridge(vec2 v, float y, float high, float wide, float seed) {
  float x = v.x / wide + seed * 7.3;
  float cell = floor(x);
  float f = fract(x);
  float a = hash(vec2(cell, seed));
  float b = hash(vec2(cell + 1.0, seed));
  float middle = 0.35 + 0.3 * hash(vec2(cell, seed + 9.0));
  float t = f < middle ? 0.5 * f / middle : 0.5 + 0.5 * (f - middle) / (1.0 - middle);

  // Slopes are straight, with one break on the way.
  float top = t < 0.5 ? mix(a, 0.5 * (a + b) + 0.34 * (hash(vec2(cell, seed + 4.0)) - 0.5), t * 2.0) : mix(0.5 * (a + b) + 0.34 * (hash(vec2(cell, seed + 4.0)) - 0.5), b, t * 2.0 - 1.0);
  return (y - high * (top - 0.5) - v.y) * 0.8;
}

// A tree cut from paper, in four steps.
float pine(vec2 v, vec2 foot, float size) {
  vec2 q = (v - foot) / size;
  float t = clamp((q.y + 1.0) / 0.88, 0.0, 0.999) * 4.0;
  float k = floor(t);
  float wide = 0.035 + 0.055 * k + (0.13 + 0.03 * k) * (t - k);
  float d = max(abs(q.x + 0.02 * sin(k * 5.0)) - wide, max(-1.0 - q.y, q.y + 0.12)) * 0.8;
  return min(d, max(abs(q.x) - 0.035, abs(q.y + 0.06) - 0.08)) * size;
}

// A row of them along a slope.
float woods(vec2 v, float gap, float size, float y, float slope, float seed) {
  float cell = floor(v.x / gap);
  float d = 1.0;

  for (int i = -1; i <= 1; i++) {
    float id = cell + float(i);
    float x = (id + 0.5 + 0.4 * (hash(vec2(id, seed)) - 0.5)) * gap;
    float tall = size * (0.65 + 0.6 * hash(vec2(id, seed + 3.0)));
    d = min(d, pine(v, vec2(x, y + slope * x * x + 0.05), tall));
  }

  return d;
}

vec4 drawBack() {
  vec2 v = vAt;
  float sheet = box(v - vec2(0.0, -0.025), vec2(1.8, 1.8), 0.1);

  if (sheet > 0.05) {
    return vec4(0.0);
  }

  // The sky decides the hue of everything below it.
  vec3 light = mix(uPaper, vec3(1.0), 0.5);
  vec3 c = mix(uPaper, light, 0.32 * cover(length(v - SUN) - 1.06));
  c = mix(c, light, cover(length(v - SUN) - 0.6));

  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 q = v - vec2(i == 0 ? -1.05 : i == 1 ? 1.0 : -0.2, i == 0 ? -1.42 : i == 1 ? -1.12 : -0.86);
    q.x += 0.06 * sin(uTime * 0.13 + k * 2.0);
    float bar = length(vec2(max(abs(q.x) - 0.42 + 0.08 * k, 0.0), q.y)) - 0.04;
    bar = min(bar, length(vec2(max(abs(q.x - 0.2) - 0.22, 0.0), q.y + 0.055)) - 0.036);
    c = mix(c, mix(uPaper, light, 0.72), cover(bar));
  }

  // One color for each distance. Far hills are nearly as light as the sky.
  vec3 far = mix(uPaper, uAccent, 0.34);
  c = mix(c, far, cover(ridge(v, -0.42, 0.5, 0.95, 2.0)));
  c = mix(c, mix(uPaper, uAccent, 0.74), cover(ridge(v, -0.1, 0.42, 0.8, 5.0)));

  // Two cables cross the valley, with a cabin on its way.
  float slope = 0.42;
  vec2 q = v - vec2(-1.8, -1.52);
  float hang = q.y - slope * q.x - 0.05 * sin(clamp(q.x / 3.6, 0.0, 1.0) * 3.1416);
  float wires = min(abs(hang) - 0.009, abs(hang - 0.075) - 0.009) * 0.92;
  float t = 0.62 + 0.36 * sin(uTime * 0.09);
  vec2 g = v - vec2(-1.8 + t, -1.52 + slope * t + 0.05 * sin(t / 3.6 * 3.1416));
  g = turned(0.03 * sin(uTime * 0.9)) * g;
  float cabin = box(g - vec2(0.0, 0.33), vec2(0.17, 0.11), 0.04);
  cabin = min(cabin, max(abs(g.x) - 0.012, abs(g.y - 0.12) - 0.13));
  cabin = min(cabin, box(g - vec2(0.0, 0.03), vec2(0.075, 0.02), 0.01));
  float glass = max(box(vec2(abs(g.x) - 0.077, g.y - 0.31), vec2(0.052, 0.042), 0.008), -1.0);

  c = mix(c, mix(uAccent, uGlow, 0.18), cover(ridge(v, 0.22, 0.4, 0.72, 11.0)));
  c = mix(c, uInk, cover(wires) * 0.85);
  c = mix(c, uInk, cover(cabin));
  c = mix(c, uFelt, cover(glass));

  // Woods in the shade of the hills.
  vec3 near = mix(uAccent, uGlow, 0.72);
  c = mix(c, near, cover(min(0.72 - 0.07 * v.x * v.x - v.y, woods(v, 0.19, 0.34, 0.72, -0.07, 3.0))));
  vec3 dusk = mix(uGlow, uInk, 0.36);
  c = mix(c, dusk, cover(min(0.9 - 0.04 * v.x * v.x - v.y, woods(v, 0.3, 0.42, 0.9, -0.04, 8.0) + 0.6 * step(abs(v.x), 0.9))));

  // The hill of the hiker, with a few rocks. The highest trees stand closest.
  float knoll = 0.9 + 0.1 * v.x * v.x + 0.05 * sin(v.x * 2.0 + 0.6) - v.y;
  float rock = max(dot(v - vec2(-0.98, 0.88), vec2(-0.5, -0.86)), dot(v - vec2(-0.86, 0.86), vec2(0.86, -0.5))) - 0.1;
  rock = min(rock, max(dot(v - vec2(0.98, 0.95), vec2(-0.76, -0.65)), dot(v - vec2(1.06, 0.92), vec2(0.6, -0.8))) - 0.08);
  float trees = min(pine(v, vec2(-1.62, 1.46), 1.88), pine(v, vec2(-1.24, 1.32), 0.86));
  trees = min(trees, min(pine(v, vec2(1.66, 1.42), 1.48), pine(v, vec2(1.33, 1.34), 0.72)));
  c = mix(c, uInk, cover(min(knoll, min(rock, trees))));

  // A path of light over the ground.
  float path = abs(v.y - 1.36 - 0.16 * sin(v.x * 1.7 + 0.4) - 0.1 * v.x) - 0.075 * (1.0 + 0.7 * v.x);
  c = mix(c, mix(uInk, uGlow, 0.55), cover(max(path, 0.99 - v.y)));
  return ink(c, cover(sheet));
}

vec4 drawShadow(vec2 q) {
  return vec4(0.0);
}
`

/** Hard shades of blue cloth on a windy hill. What is far gets pale and blue. */
const MEADOW = `
// Light falls from the upper left, and it is the same on everything.
const vec2 SKY = vec2(-0.62, -0.78);

vec4 paintEye(Body b, Eye e, vec4 under) {
  return over(ink(uFelt, cover(e.d - 0.008)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  float light = dot(b.n.xy, SKY);

  // Three shades, and their borders are hard. Cloth bends them a little.
  float bend = 0.05 * sin(q.x * 6.0 + q.y * 3.0);
  vec3 dark = uBase * 0.62;
  vec3 c = mix(uBase, dark, cut(-0.36 - light - bend));
  c = mix(c, mix(uBase, uPaper, 0.34), cut(light - 0.52 - bend));

  // A pale border with small leaves.
  float hem = q.y - 0.68 + 0.2 * q.x * q.x;
  vec3 linen = light < -0.36 ? mix(vec3(1.0), uBase, 0.5) : uPaper;
  c = mix(c, linen, cover(abs(hem) - 0.062));
  vec2 leaf = vec2((fract(q.x / 0.17 + 0.5) - 0.5) * 0.17, hem);
  leaf = turned(0.7) * leaf;
  c = mix(c, light < -0.36 ? dark : mix(uAccent, uInk, 0.35), cover((length(leaf * vec2(1.0, 2.3)) - 0.045) * 0.6));

  // A line of light runs along the edge.
  c = mix(c, mix(uPaper, vec3(1.0), 0.4), cover(-b.skin - 0.04 * smoothstep(0.3, 0.85, light)) * step(0.32, light));
  return ink(c, cover(b.skin));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  float light = dot(n.xy, SKY);
  vec3 c = mix(uBase, uBase * 0.66, cover((0.2 + light) * uWire.y));
  c = mix(c, mix(uBase, uPaper, 0.6), cover((0.55 - light) * uWire.y));
  return over(ink(c, cover(w.d)), ink(uInk, cover(w.d - 0.024)));
}

// A lobe of a cloud with one shade of its own.
vec4 puff(vec4 under, vec2 v, vec2 at, float size, vec3 light, vec3 dark) {
  vec2 q = v - at;
  float d = length(q) - size;
  float shade = size * 0.52 - length(q - SKY * size * 0.42) + size * 0.42;
  return over(ink(mix(light, dark, cover(shade)), cover(d)), under);
}

// Mountains with a flat shade on the side away from the light: distance to them, and to that shade.
vec2 peaks(vec2 v, float y, float high, float wide, float seed) {
  float x = v.x / wide + seed;
  float cell = floor(x);
  float f = x - cell;
  float tall = 0.45 + 0.55 * hash(vec2(cell, seed));
  float after = 0.45 + 0.55 * hash(vec2(cell + 1.0, seed));
  float at = 0.42 + 0.16 * hash(vec2(cell, seed + 5.0));
  float top = f < at ? mix(0.18, 1.0, f / at) * tall : mix(1.0, 0.18 * after / tall, (f - at) / (1.0 - at)) * tall;
  float rough = 0.05 * (grain(vec2(v.x * 9.0, seed)) - 0.5);
  high *= sqrt(max(1.0 - 0.33 * v.x * v.x, 0.0));
  float d = (y - high * (top + rough) - v.y) * 0.75;
  float zig = 0.07 * (abs(fract(v.y * 4.0 + seed) - 0.5) - 0.25);
  return vec2(d, (at - f) * wide + zig + 0.25 * (v.y - y + high * tall));
}

// A blade of grass from its foot. The wind bends it.
float blade(vec2 q, float high, float wide, float lean) {
  float t = clamp(-q.y / high, 0.0, 1.0);
  return max(abs(q.x - lean * t * t) - wide * (1.0 - t * t), max(q.y, -high - q.y)) * 0.85;
}

float wind(float x) {
  return 0.55 + 0.45 * sin(x * 1.4 - uTime * 1.5) + 0.12 * sin(x * 7.0 - uTime * 3.1);
}

// A row of blades along the ground.
float turf(vec2 v, float y, float gap, float high, float seed) {
  float cell = floor(v.x / gap);
  float d = 1.0;

  for (int i = -2; i <= 2; i++) {
    float id = cell + float(i);
    float tall = high * (0.55 + 0.75 * hash(vec2(id, seed)));
    float x = (id + 0.2 + 0.6 * hash(vec2(id, seed + 2.0))) * gap;
    float lean = tall * (0.16 + 0.5 * wind(x));
    d = min(d, blade(v - vec2(x, y + 0.35 * high * hash(vec2(id, seed + 4.0))), tall, gap * 0.3, lean));
  }

  return d;
}

// Where the grass begins, and where the picture ends below it.
vec2 field(float x) {
  float s = x / 1.86;
  float bay = 0.13 * exp(-pow((x + 1.12) / 0.4, 2.0));
  return vec2(0.1 - 0.2 * (1.0 - s * s) + 0.05 * sin(x * 2.1 + 0.8) + bay, 1.84 * sqrt(max(1.0 - s * s, 0.0)) - 0.03);
}

vec4 drawBack() {
  vec2 v = vAt;
  vec4 paint = vec4(0.0);

  // Clouds tower behind the hills. Beyond them there is only the page.
  vec3 light = mix(uPaper, vec3(1.0), 0.3);
  vec3 dark = mix(vec3(1.0), uGlow, 0.3);
  float drift = 0.025 * sin(uTime * 0.2);

  for (int i = 0; i < 9; i++) {
    vec3 lobe = i == 0 ? vec3(-0.72, -1.02, 0.43) : i == 1 ? vec3(0.6, -1.18, 0.46) : i == 2 ? vec3(0.02, -1.28, 0.54) : i == 3 ? vec3(-1.16, -0.58, 0.42) : i == 4 ? vec3(1.14, -0.72, 0.46) : i == 5 ? vec3(-0.5, -0.62, 0.62) : i == 6 ? vec3(0.56, -0.7, 0.66) : i == 7 ? vec3(-1.44, -0.2, 0.35) : vec3(1.45, -0.3, 0.33);
    paint = puff(paint, v, lobe.xy + vec2(drift * (0.5 + 0.2 * float(i)), 0.0), lobe.z, light, dark);
  }

  vec2 ground = field(v.x);
  float inside = cover(max(abs(v.x) - 1.72 + 0.1 * v.y, v.y - 0.3));

  // Ridges and water take the blue of the air. The farther they are, the paler they get.
  vec3 far = mix(uGlow, vec3(1.0), 0.62);
  vec2 m = peaks(v, -0.06, 0.74, 0.78, 3.0);
  paint = over(ink(mix(far, mix(far, uGlow, 0.24), cover(m.y)), cover(m.x) * inside), paint);
  vec3 near = mix(uGlow * 0.74, vec3(1.0), 0.36);
  m = peaks(v, 0.0, 0.46, 0.56, 8.0);
  paint = over(ink(mix(near, near * 0.84, cover(m.y)), cover(m.x) * inside), paint);

  // Water between the hills.
  float lake = abs(v.y - 0.02) - 0.11;
  vec3 c = mix(uGlow, vec3(1.0), 0.4);
  c = mix(c, light, cover(abs(fract(v.y * 17.0) - 0.5) - 0.12 - 0.3 * (grain(vec2(v.x * 5.0 - uTime * 0.1, floor(v.y * 17.0))) - 0.35)));
  paint = over(ink(c, cover(max(lake, abs(v.x + 1.05) - 0.62))), paint);

  // A hill with a mill on it.
  vec3 pale = mix(uAccent, uPaper, 0.34);
  float hill = max(0.06 - 0.34 * exp(-pow((v.x - 1.3) / 0.5, 2.0)) - v.y, v.y - 0.2);
  paint = over(ink(mix(pale, uAccent, cover(0.5 * (1.42 - v.x) + 0.4 * (v.y + 0.1))), cover(hill) * inside), paint);
  vec2 w = v - vec2(1.27, -0.26);
  float tower = max(abs(w.x) - 0.075 - 0.05 * (w.y + 0.42), max(-0.42 - w.y, w.y - 0.04));
  paint = over(ink(mix(light, dark, cover(0.012 - w.x)), cover(tower)), paint);
  float cap = max((abs(w.x) - 0.11 * smoothstep(-0.6, -0.41, w.y)) * 0.85, max(w.y + 0.4, -0.6 - w.y));
  paint = over(ink(mix(uGlow, uGlow * 0.62, cover(0.012 - w.x)), cover(cap)), paint);
  vec2 s = turned(uTime * 0.35) * (w - vec2(-0.02, -0.46));
  s = abs(s.x) > abs(s.y) ? s : vec2(s.y, -s.x);
  float side = sign(s.x);
  s = vec2(abs(s.x), s.y * side);
  float sail = max(abs(s.y - 0.036) - 0.036, abs(s.x - 0.225) - 0.135);
  paint = over(ink(mix(uGlow, vec3(1.0), 0.45), cover(sail)), paint);
  paint = over(ink(uInk, cover(min(max(abs(s.y) - 0.009, s.x - 0.37), length(s) - 0.026))), paint);

  // Round trees at the foot of the hills.
  for (int i = 0; i < 6; i++) {
    float k = float(i);
    vec2 at = i < 3 ? vec2(-1.52 + 0.2 * k, 0.1 - 0.05 * mod(k, 2.0)) : vec2(0.98 + 0.17 * (k - 3.0), 0.06 + 0.03 * k - 0.09);
    float size = 0.1 + 0.05 * hash(vec2(k, 3.0));
    float d = min(length(v - at) - size, length(v - at - vec2(size * 0.7, size * 0.35)) - size * 0.7);
    float lightful = length(v - at + vec2(0.35, 0.4) * size) - size * 0.62;
    paint = over(ink(mix(uInk, mix(uInk, uAccent, 0.5), cover(lightful)), cover(d)), paint);
  }

  // Grass, with gusts that run over it.
  float top = ground.x - v.y;
  float crest = turf(v, ground.x + 0.03, 0.05, 0.12, 4.0);
  c = uAccent;
  vec2 gust = vec2(v.x * 0.9 + 1.7 * v.y - uTime * 0.33, v.y * 2.3 - 0.3 * v.x);
  c = mix(c, mix(uAccent, uPaper, 0.27), cover(0.61 - grain(gust * vec2(1.0, 1.7)), 0.004));
  c = mix(c, mix(uAccent, uInk, 0.2), cover(0.63 - grain(gust * vec2(0.9, 1.5) + 20.0), 0.004));

  // The shadow of the figure is as hard as any other.
  float shade = length((v - vec2(0.24, 1.0)) * vec2(1.0, 2.6)) - 0.92;
  float tufts = 1.0;

  for (int i = 0; i < 3; i++) {
    float k = float(i);
    tufts = min(tufts, max(turf(v, 0.46 + 0.36 * k, 0.12, 0.13 + 0.03 * k, 11.0 + k), 0.4 - grain(vec2(v.x * 2.3 + 5.0 * k, k)) + 0.05));
  }

  c = mix(c, mix(uAccent, uInk, 0.38), cover(tufts));
  c = mix(c, mix(uAccent, uInk, 0.46), cover(shade));

  // Small flowers.
  vec2 cell = floor(v / 0.24);
  vec2 f = v - (cell + 0.25 + 0.5 * vec2(hash(cell + 3.0), hash(cell + 7.0))) * 0.24;
  float petals = length(f) - 0.021 * (1.0 + 0.3 * cos(atan(f.y, f.x) * 5.0));
  c = mix(c, light, cover(petals) * step(0.62, hash(cell + 13.0)) * step(0.3, v.y));

  // Tall grass close to the viewer lies in the shade.
  float middle = 1.0 - 0.29 * v.x * v.x;
  float close = min(ground.y - 0.15 * middle - v.y, turf(v, ground.y - 0.14 * middle, 0.085, 0.1 + 0.22 * middle, 51.0));
  c = mix(c, mix(uAccent, uInk, 0.36), cover(close));
  float land = max(min(top, crest), length(vec2(v.x, max(v.y + 0.03, 0.0))) - 1.84);
  return over(ink(c, cover(land)), paint);
}

// Blades stand in front of the cloth as well.
vec4 drawFront(vec4 under) {
  vec4 paint = under;
  float wide = abs(vAt.x) - 1.05;
  float back = max(turf(vAt, 0.98, 0.07, 0.24, 31.0), wide);
  float front = max(turf(vAt, 1.0, 0.085, 0.2, 37.0), wide);
  paint = over(ink(mix(uAccent, uInk, 0.46), cover(back)), paint);
  return over(ink(mix(uAccent, uPaper, 0.12), cover(front)), paint);
}

vec4 drawShadow(vec2 q) {
  return vec4(0.0);
}
`

export { BELFRY, GLADE, LOOKOUT, MEADOW, MIRAGE }
