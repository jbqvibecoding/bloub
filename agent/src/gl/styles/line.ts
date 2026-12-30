/** Drawings with outlines, flat colors, screens and hatching. */
const LINE = `
#ifndef WIDTH
#define WIDTH 0.0
#endif
#ifndef VARY
#define VARY 0.0
#endif
#ifndef ROUGH
#define ROUGH 0.0
#endif
#ifndef ROUGH_SCALE
#define ROUGH_SCALE 9.0
#endif

float lineWidth(vec2 n) {
  return max(WIDTH * (1.0 - VARY * dot(n, normalize(uLight.xy))), 1.1 / uPx);
}

float wobble(vec2 p) {
  return (fbm(p * ROUGH_SCALE + uBeat * 7.31) - 0.5) * ROUGH;
}

// Dots on a turned grid. The share of the area they cover runs from 0 to 1.
float dots(vec2 p, float pitch, float share) {
  pitch = max(pitch, 5.0 / uPx);
  vec2 f = fract(turned(0.62) * p / pitch) - 0.5;
  float r = share > 0.6 ? mix(0.44, 0.74, (share - 0.6) / 0.4) : sqrt(share / 3.1416);
  return cover((length(f) - r) * pitch) * step(0.004, share);
}

// A saw that turns a soft shade into strokes that taper toward the light.
float strokes(vec2 p, float pitch, float bow, float seed) {
  pitch = max(pitch, 4.2 / uPx);
  float y = p.y / pitch + bow;
  float i = floor(y);
  float drift = (grain(vec2(p.x * 3.0 + i * 5.3, i + seed)) - 0.5) * 0.7;
  float f = fract(y + drift * 0.35);
  return (1.0 - abs(f * 2.0 - 1.0)) + (hash(vec2(floor(y + drift * 0.35), seed)) - 0.5) * 0.5;
}

float cut(float x) {
  float w = fwidth(x) * 0.7 + 1e-4;
  return smoothstep(-w, w, x);
}

// Hard reflections: an ellipse toward the light and a smaller one below it.
float shine(vec3 n, vec2 size) {
  vec2 sun = normalize(uLight.xy);
  vec2 side = vec2(-sun.y, sun.x);
  vec2 q = n.xy - sun * 0.66;
  vec2 e = vec2(dot(q, side), dot(q, sun));
  e.y += e.x * e.x * 0.7;
  float a = length(e / size) - 1.0;
  vec2 f = n.xy - sun * 0.6 - side * (size.x + 0.16);
  float b = length(f / (size.y * 0.8)) - 1.0;
  return 1.0 - cut(min(a, b));
}

vec4 drawEyes(vec2 p) {
  vec4 result = vec4(0.0);

  for (int i = 0; i < 2; i++) {
    Eye e = eye(p, i);
#ifdef HOSE
    float grow = 0.055;
#else
    float grow = 0.0;
#endif
    float d = e.d - grow;
    float inside = cover(d);
    vec3 paint = uFelt;
    vec2 size = max(e.extent + grow, vec2(0.02));
    vec2 u = e.q / size;
    vec2 pixel = 1.0 / (size * uPx);

#if defined(ANIME)
    float up = clamp(u.y * 0.5 + 0.5, 0.0, 1.0);
    paint = mix(uFelt, mix(uFeltShade, uGlow, 0.55), smoothstep(0.25, 1.0, up));
    paint = mix(paint, uFelt * 0.55, 1.0 - smoothstep(0.0, 0.3, up));
    float ring = abs(length((u - vec2(0.0, 0.42)) * vec2(1.0, 1.35)) - 0.5) - 0.07;
    paint = mix(paint, uGlow, 0.5 * (1.0 - smoothstep(0.0, 0.1, ring)));
    float open = smoothstep(0.4, 0.9, e.extent.y / max(e.extent.x, 0.01));
    float spark = oval(u - vec2(-0.3, -0.48), vec2(0.42, 0.24), pixel);
    float drop = oval(u - vec2(0.36, 0.5), vec2(0.22, 0.13), pixel);
    paint = mix(paint, vec3(1.0), max(spark, drop) * open);
#elif defined(HOSE)
    // A slice of light missing from a black pupil.
    paint = luma(uFelt) > 0.45 ? uInk : uFelt;
    vec2 f = e.q - e.extent * vec2(0.1, 0.05);
    float far = length(f);
    float wedge = max((abs(atan(f.x, -f.y) - 0.62) - 0.36) * far, 0.02 - far);
    float open = smoothstep(0.7, 1.2, e.extent.y / max(e.extent.x, 0.01));
    paint = mix(paint, uPaper, cover(wedge) * open);
#elif !defined(PASTEL) && !defined(WOODBLOCK) && !defined(QUILL)
    float w = dot(pixel, vec2(0.75, 0.5)) * 0.7;
    paint = mix(uFelt, uFeltShade, 0.35 * smoothstep(-w, w, dot(u, vec2(0.75, 0.5)) - 0.62));
#endif

    float edge = 0.0;
#ifdef EYE_LINE
    edge = cover(d - max(EYE_LINE, 1.0 / uPx)) * (1.0 - inside);
#endif
    vec4 one = ink(paint, inside);
    one = over(one, ink(uInk, max(edge, 0.0)));
    result = over(one * e.alpha, result);
  }

  return result;
}

vec4 drawBody() {
  Body b = body(vAt);
  float lit = dot(b.n, uLight);
  float rough = wobble(b.p);
  b.d += rough;
  float width = lineWidth(b.n.xy);

  if (b.d > 0.4) {
    return vec4(0.0);
  }

  vec2 sun = normalize(uLight.xy);
  vec3 fill = uBase;
  vec4 paint = vec4(0.0);
  float inside = cover(b.d);

#if defined(COMIC)
  float share = 1.0 - smoothstep(-0.18, 0.42, lit);
  fill = mix(uBase, uTip, 0.32 * cut(lit - 0.78));
  fill = mix(fill, mix(uBase, uDeep, 0.72), dots(b.p, 0.088, share));
  fill = mix(fill, vec3(1.0), shine(b.n, vec2(0.2, 0.075)));
#elif defined(INKED)
  vec2 q = turned(-0.75) * b.at;
  float saw = strokes(q, 0.085, b.z * 1.5, 2.0);
  float dark = cut(0.2 + saw * 0.32 - lit + 0.1 * (fbm(b.at * 5.0) - 0.5));
  fill = mix(uBase, uTip, 0.75 * cut(lit - 0.84 + 0.05 * sin(b.at.x * 14.0)));
  fill = mix(fill, uInk, dark);

  // Colored light from behind follows the dark side of the outline.
  float back = dot(b.n.xy, -sun);
  float rim = cut(b.d + 0.105 + 0.05 * back) * cut(back - 0.05);
  fill = mix(fill, mix(uAccent, uGlow, cut(back - 0.72)), rim);
#elif defined(HATCHED)
  float soil = fbm(b.at * 6.0);
  fill = mix(uBase, uTip, clamp(lit * 0.75 - 0.1, 0.0, 1.0));
  fill = mix(fill, mix(uDeep, uBase, 0.35), 0.75 * (1.0 - smoothstep(-0.25, 0.4, lit)));
  fill *= 0.86 + 0.28 * soil;
  vec2 q = turned(0.85) * b.at;
  float one = cut(0.02 + strokes(q, 0.09, b.z * 1.4, 1.0) * 0.52 - lit);
  vec2 r = turned(-0.5) * b.at;
  float two = cut(-0.42 + strokes(r, 0.095, -b.z * 1.2, 4.0) * 0.55 - lit);
  vec2 s = turned(1.25) * b.at;
  float scratch = cut(strokes(s, 0.16, 0.0, 9.0) - 1.12) * cut(grain(b.at * vec2(5.0, 9.0)) - 0.62);
  float grit = cut(fbm(turned(0.6) * b.at * vec2(30.0, 21.0)) - 0.69 - 0.1 * clamp(lit, 0.0, 1.0));
  fill = mix(fill, uInk, max(max(one, two), max(scratch, grit)) * 0.94);
#elif defined(GOTHIC)
  float soil = fbm(b.at * vec2(7.0, 11.0));
  fill = mix(uBase, uTip, smoothstep(0.55, 0.95, lit + (soil - 0.5) * 0.5));
  fill *= 0.78 + 0.4 * soil;
  vec2 q = turned(0.16) * b.at;
  float saw = strokes(q, 0.1, b.z * 0.7, 3.0);
  float dark = cut(0.16 + saw * 0.55 - lit + 0.22 * (grain(b.at * 4.0) - 0.5));
  vec2 r = turned(0.95) * b.at;
  dark = max(dark, cut(-0.1 + strokes(r, 0.07, 0.0, 7.0) * 0.6 - lit));
  fill = mix(fill, uInk, dark);

  // A cold edge keeps the dark side apart from the night behind it.
  float back = dot(b.n.xy, -sun);
  float gash = cut(b.d + 0.13 + 0.06 * saw) * cut(back - 0.35 + 0.3 * (saw - 0.5));
  fill = mix(fill, uAccent * (0.8 + 0.4 * soil), gash);
  float chip = cut(strokes(q, 0.13, 0.4, 6.0) - 1.05) * cut(grain(b.at * 8.0) - 0.55) * cut(lit - 0.4);
  fill = mix(fill, uInk, chip);
#elif defined(TOON)
  float t = smoothstep(0.12, 0.2, lit + (grain(b.at * 5.0) - 0.5) * 0.06);
  vec3 shade = mix(uDeep, uBase, 0.5);
  fill = mix(shade, uBase, t);
  fill = mix(fill, mix(uBase, uTip, 0.75), smoothstep(0.62, 0.8, lit) * 0.7);
  fill = mix(fill, uPaper, 0.18 * smoothstep(0.2, 0.95, b.p.y));
  float facing = 1.0 - b.n.z;
  float rim = smoothstep(0.52, 0.6, facing) * smoothstep(-0.25, 0.1, dot(b.n.xy, sun));
  fill = mix(fill, mix(uTip, uPaper, 0.6), rim * 0.85);
#elif defined(POP)
  float share = 1.0 - smoothstep(-0.2, 0.62, lit);
  fill = mix(uBase, uInk, dots(b.p, 0.115, share * 0.86));
  float jag = abs(fract(b.at.y * 3.2) * 2.0 - 1.0) * 2.0 - 1.0;
  float bolt = b.at.x * 0.9 + b.at.y * 0.45 - 0.62 + 0.09 * jag;
  fill = mix(fill, uInk, cut(bolt));
  fill = mix(fill, uPaper, cut(bolt) * (1.0 - cut(bolt - 0.05)));
  fill = mix(fill, uPaper, shine(b.n, vec2(0.24, 0.07)));
#elif defined(PASTEL)
  float t = cut(lit - 0.13);
  fill = mix(mix(uBase, uDeep, 0.3), uBase, t);
  fill = mix(fill, mix(uBase, uTip, 0.62), cut(lit - 0.72));
#elif defined(GRAFFITI)
  // The colors were printed a little beside the lines.
  Body c = body(vAt - vec2(0.05, 0.035));
  float glow = dot(c.n, uLight);
  inside = cover(c.d);
  fill = mix(uBase, uTip, cut(glow - 0.7));
  fill = mix(fill, uAccent, dots(b.p + 0.02, 0.105, 1.0 - smoothstep(-0.35, 0.4, glow)));
  vec2 tag = turned(-0.3) * (b.at - vec2(0.4, uCenter + 0.6));
  float zig = abs(tag.y - 0.075 * (abs(fract(tag.x * 5.2) * 2.0 - 1.0) * 2.0 - 1.0)) * 0.72 - 0.021;
  zig = max(zig, abs(tag.x) - 0.36);
  fill = mix(fill, uInk, cover(zig - 0.022));
  fill = mix(fill, uGlow, cover(zig));
#elif defined(HOSE)
  // A light face with cheeks on a dark body, as in the first cartoons.
  vec2 mid = (uPlace[0].xy + uPlace[1].xy) * 0.5;
  float face = 1e3;

  for (int i = 0; i < 2; i++) {
    Eye e = eye(b.p, i);
    vec2 reach = max(e.extent, vec2(0.08, 0.13) * SCALE) + vec2(0.13, 0.17) * SCALE;
    face = min(face, (length(e.q / reach) - 1.0) * min(reach.x, reach.y));
  }

  vec2 cheek = (b.p - mid - vec2(0.0, 0.27) * SCALE) / (vec2(0.5, 0.21) * SCALE);
  float low = (length(cheek) - 1.0) * 0.21 * SCALE.y;
  float h = clamp(0.5 + 0.5 * (low - face) / 0.09, 0.0, 1.0);
  face = mix(low, face, h) - 0.09 * h * (1.0 - h) + rough;
  fill = mix(uBase, uTip, 0.25 * cut(lit - 0.82));
  float taper = smoothstep(0.55, 0.6, b.lap) * (1.0 - smoothstep(0.69, 0.75, b.lap));
  float streak = abs(b.skin + 0.15 + rough) - 0.02 * taper;
  fill = mix(fill, uPaper, cover(streak) * step(0.55, b.lap) * step(b.lap, 0.75) * 0.9);
  fill = mix(fill, uPaper, cover(face));
#elif defined(QUILL)
  float wash = fbm(b.at * 4.0) * 0.6 + grain(b.at * 60.0) * 0.4;
  fill = mix(mix(uDeep, uBase, 0.62), mix(uBase, uTip, 0.3), clamp(wash * 0.9 + lit * 0.35, 0.0, 1.0));
  vec2 q = turned(-0.7) * b.at;
  float shade = cut(-0.16 + strokes(q, 0.05, b.z * 2.4, 1.0) * 0.42 - lit);
  fill = mix(fill, mix(uDeep, uInk, 0.35), 0.8 * shade);

  // Three dots at a time, set in white lead.
  vec2 cell = vec2(0.36, 0.31);
  vec2 g = b.at / cell + vec2(0.5 * mod(floor(b.at.y / cell.y), 2.0), 0.0);
  vec2 f = (fract(g) - 0.5) * cell;
  float trio = min(length(f - vec2(-0.035, 0.026)), length(f - vec2(0.035, 0.026)));
  trio = min(trio, length(f - vec2(0.0, -0.032)));
  float beside = step(0.09, eyes(b.p).d);
  fill = mix(fill, uPaper, cover(trio - 0.0185) * beside * 0.92);
  fill = mix(fill, uPaper, 0.8 * cut(lit - 1.5 + strokes(q, 0.05, b.z * 2.4, 5.0) * 0.62));
#elif defined(CLEAR)
  fill = mix(uBase, uTip, 0.55 * cut(lit - 0.68));
  fill = mix(fill, uAccent, 0.8 * cut(0.02 - lit));
  vec2 q = turned(-0.62) * b.at;
  float tick = strokes(q, 0.075, b.z * 1.1, 3.0);
  float dash = step(0.34, fract(q.x * 3.1 + hash(vec2(floor(q.y / 0.075 + b.z * 1.1), 1.0))));
  float nib = cut(-1.42 + tick) * cut(lit - 0.02) * cut(0.42 - lit) * dash;
  float point = cover(length((fract(turned(0.4) * b.at / 0.085) - 0.5) * 0.085) - 0.0095);
  point *= cut(lit - 0.4) * cut(0.6 - lit);
  fill = mix(fill, uInk, max(nib, point) * 0.85);
#elif defined(ANIME)
  float t = cut(lit - 0.06 + 0.05 * sin(b.at.x * 9.0 + 1.0));
  fill = mix(mix(uDeep, uBase, 0.5), uBase, t);
  fill = mix(fill, uTip, 0.5 * smoothstep(0.3, 0.95, b.p.y) * t);

  // The ring of light on glossy hair.
  float teeth = b.n.x * 6.5 + 0.35 * sin(b.n.x * 9.0);
  float zag = abs(fract(teeth) * 2.0 - 1.0) * (0.6 + 0.8 * hash(vec2(floor(teeth), 2.0)));
  float high = b.n.y + 0.5 + 0.34 * b.n.x * b.n.x;
  float fade = 1.0 - pow(abs(b.n.x) / 0.72, 3.0);
  float ring = max(high - (0.05 + 0.085 * zag) * fade, -high - (0.045 + 0.05 * (1.0 - zag)) * fade);
  float gap = abs(b.n.x + 0.3 + high * 0.5) - 0.045;
  fill = mix(fill, mix(uTip, vec3(1.0), 0.75), (1.0 - cut(ring)) * step(0.0, fade) * cut(gap));

  for (int i = 0; i < 2; i++) {
    vec2 f = (b.p - uPlace[i].xy - vec2(0.09 * (float(i) * 2.0 - 1.0), 0.25)) / vec2(0.13, 0.068);
    float blush = 1.0 - smoothstep(0.35, 1.0, length(f));
    fill = mix(fill, uAccent, blush * 0.62);
    float dash = abs(fract(f.x * 1.4 + f.y * 0.5) - 0.5) / 1.4 * 0.13 - 0.007;
    fill = mix(fill, uAccent * 0.86, cover(dash) * step(length(f), 0.72) * 0.8);
  }
#elif defined(WOODBLOCK)
  float level = (b.p.y - uCenter) * 0.62 + 0.42 + 0.05 * (fbm(vec2(b.p.x * 2.0, b.p.y * 9.0)) - 0.5);
  fill = mix(uPaper, uTip, smoothstep(-0.05, 0.28, level));
  fill = mix(fill, uBase, smoothstep(0.22, 0.78, level));

  // Overlapping waves rise from the hem.
  float size = 0.2;
  vec2 g = b.at / vec2(size, size * 0.42);
  float row = floor(g.y);
  float arch = 1e3;

  for (int i = 0; i < 3; i++) {
    float r = row + float(i);
    float odd = 0.5 * mod(r, 2.0);
    vec2 c = vec2(floor(g.x - odd) + 0.5 + odd, (r + 1.0) * 0.42) * size;
    float away = length(b.at - c);

    if (away < size * 0.5 && arch > 1e2) {
      arch = min(abs(away - size * 0.47), min(abs(away - size * 0.31), abs(away - size * 0.15)));
    }
  }

  float sea = cut(level - 0.52 - 0.05 * sin(b.at.x * 7.0));
  fill = mix(fill, mix(uPaper, uTip, 0.2), cover(arch - 0.0085) * sea * 0.9);
  fill *= 0.94 + 0.1 * grain(vec2(b.p.x * 4.0 + 2.0 * grain(b.p * 3.0), b.p.y * 60.0));
#endif

  fill *= uDim;
  paint = ink(fill, inside);
  paint = over(drawEyes(b.p) * inside, paint);

  float line = WIDTH > 0.0 ? cover(abs(b.d) - width * 0.5) : 0.0;
#ifdef GRAFFITI
  // Marks that say: look here.
  float mark = abs(fract((b.lap - 0.585) * 26.0) - 0.5) / 26.0 * 6.0 - 0.02;
  mark = max(mark, abs(b.skin - 0.33) - 0.06) + (b.lap > 0.585 && b.lap < 0.70 ? 0.0 : 1.0);
  paint = over(ink(uInk, cover(mark)), paint);
#endif
  paint = over(ink(uInk, line), paint);

#ifdef FILM
  // Dust and scratches of an old print.
  float speck = hash(floor(vAt * uPx * 0.5) + uBeat * 3.7);
  paint.rgb *= 1.0 - FILM * 0.5 + FILM * speck;
#endif
  return paint;
}

#ifdef STICKER
#ifndef EDGE
#define EDGE 0.0
#endif

// Paper around the character, with a line around the paper. It lies behind the antenna.
vec4 sheet(float d, float edge) {
  if (edge > 0.5) {
    return ink(uPaper, cover(d));
  }

  return EDGE > 0.0 ? ink(uInk, cover(d - max(EDGE, 1.2 / uPx))) : vec4(0.0);
}

vec4 drawSheet(float edge) {
  Body b = body(vAt);
  float d = b.d + wobble(b.p) - STICKER;
#ifdef POP
  // Cut out in a hurry with a few straight snips.
  float hem = uFringe.x > 0.5 ? uFringe.z * 0.55 : 0.0;
  d = max(hull(b.p, 0.15, uBeat) - hem - STICKER, b.p.y - 1.035);
#endif
#ifdef QUILL
  d += (fbm(b.p * 7.0 + 3.0) - 0.5) * 0.09;
#endif
  return sheet(d, edge);
}

vec4 drawWireSheet(float edge) {
  return sheet(wire(vAt).d - STICKER * 0.8, edge);
}
#endif

vec4 drawWire() {
  Wire w = wire(vAt);
  vec3 n = wireNormal(w);
  float lit = dot(n, uLight);
  float width = lineWidth(n.xy);
  w.d += wobble(vAt) * 0.6;
  float d = w.d - 0.006;
  vec3 fill = uBase;

#if defined(COMIC)
  fill = mix(uBase, mix(uBase, uDeep, 0.72), cut(0.1 - lit));
  fill = mix(fill, vec3(1.0), cut(lit - 0.9));
#elif defined(INKED)
  fill = mix(uBase, uInk, cut(-0.1 - lit));
  fill = mix(fill, uTip, cut(lit - 0.9));
#elif defined(HATCHED)
  fill = mix(mix(uDeep, uBase, 0.5), uTip, smoothstep(-0.2, 1.0, lit));
  fill = mix(fill, uInk, cut(strokes(vec2(0.0, w.along), 0.055, 0.0, 1.0) * 0.5 - lit - 0.3) * 0.9);
#elif defined(GOTHIC)
  fill = mix(uBase, uTip, cut(lit - 0.8) * 0.6);
  fill = mix(fill, uInk, cut(0.3 * strokes(vec2(0.0, w.along), 0.07, 0.0, 1.0) - lit - 0.15));
#elif defined(TOON)
  fill = mix(mix(uDeep, uBase, 0.5), uBase, smoothstep(0.1, 0.2, lit));
  fill = mix(fill, mix(uTip, uPaper, 0.5), smoothstep(0.78, 0.86, lit) * 0.8);
#elif defined(POP)
  fill = mix(uBase, uPaper, cut(lit - 0.86));
#elif defined(PASTEL)
  fill = mix(mix(uBase, uDeep, 0.3), uBase, cut(lit - 0.1));
#elif defined(GRAFFITI)
  fill = mix(mix(uBase, uTip, cut(lit - 0.75)), uAccent, cut(0.05 - lit));
#elif defined(HOSE)
  float streak = cover((abs(w.side + 0.38 * sign(-w.side)) - 0.1) * uWire.y);
  fill = mix(uBase, uPaper, streak * cut(lit - 0.25) * 0.85);
#elif defined(QUILL)
  // Gold leaf is thin and uneven.
  float leaf = grain(vAt * 26.0) * 0.5 + grain(vAt * 9.0) * 0.5;
  vec3 gold = mix(uAccent * 0.72, uGlow, smoothstep(0.2, 0.85, leaf * 0.5 + lit * 0.5));
  fill = mix(gold, uBase, cut(luma(abs(uBase - uCoat)) - 0.1) * 0.85);
#elif defined(CLEAR)
  fill = mix(uBase, uAccent, 0.8 * cut(-0.05 - lit));
#elif defined(ANIME)
  fill = mix(mix(uDeep, uBase, 0.5), uBase, cut(lit - 0.05));
  fill = mix(fill, vec3(1.0), 0.85 * cut(lit - 0.9));
#elif defined(WOODBLOCK)
  fill = mix(uBase, mix(uTip, uPaper, 0.4), smoothstep(-0.3, 0.9, lit) * 0.6);
#endif

  vec4 paint = ink(fill, cover(d));

  // The line leaves the color of thin parts visible, because symbols need it on a dark page.
  float line = WIDTH > 0.0 ? cover(max(d - width * 0.5, -d - min(width * 0.5, uWire.y * 0.3))) : 0.0;
  paint = over(ink(uInk, line), paint);

  return paint;
}
`

export { LINE }
