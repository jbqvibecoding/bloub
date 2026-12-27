/** Styles that live from light, fog and glow. */
const LIGHT = `
#define BACK

uniform sampler2D uPicture;
uniform vec4 uFrame;
uniform vec4 uPom;

// Room up to the borders of the picture, so no glow ends in a straight line.
float room(vec2 v) {
  vec2 q = abs((v * 2.0 - uFrame.xy - uFrame.zw) / (uFrame.zw - uFrame.xy));
  return 1.0 - smoothstep(0.6, 1.0, pow(dot(q * q, q * q * abs(q)), 0.2));
}

// Light around an edge. It ends within the reach of the box around an antenna.
float halo(float d, float power) {
  return exp(-max(d, 0.0) * power) * (1.0 - smoothstep(0.16, 0.36, d));
}

float gloss(vec3 n, float power) {
  return pow(max(dot(n, normalize(uLight + vec3(0.0, 0.0, 1.0))), 0.0), power);
}

// Specks of light that drift upward around the character.
float motes(vec2 v, float count, float size, float speed) {
  float sum = 0.0;

  for (int i = 0; i < 18; i++) {
    float k = float(i);

    if (k >= count) {
      break;
    }

    float t = fract(uTime * speed * (0.6 + 0.8 * hash(vec2(k, 1.0))) + hash(vec2(k, 2.0)));
    vec2 c = vec2((hash(vec2(k, 3.0)) - 0.5) * 2.7, 0.95 - t * 2.4);
    c.x += 0.08 * sin(uTime * 0.9 + k * 2.4);
    float r = size * (0.5 + hash(vec2(k, 4.0)));
    float d = length(v - c) / r;
    float bright = smoothstep(0.0, 0.18, t) * (1.0 - smoothstep(0.7, 1.0, t));
    sum += (exp(-d * d * 3.0) + 0.22 * exp(-d * 1.1)) * bright;
  }

  return min(sum, 1.0);
}

float cut(float x) {
  float w = fwidth(x) * 0.7 + 1e-4;
  return smoothstep(-w, w, x);
}

#if defined(NEON)
// A glass tube: a white core, a colored coat and light around it.
vec4 tube(float d, float far, float width, vec3 c, float glow) {
  float core = cover(abs(d) - width * 0.45, width * 0.4);
  float coat = cover(abs(d) - width, width * 0.35);
  vec4 light = ink(c, (halo(far, 9.0) * 0.45 + halo(far, 30.0) * 0.5) * glow);
  light = over(ink(c, coat), light);
  return over(ink(mix(c, vec3(1.0), 0.82), core), light);
}
#endif

#if defined(FOREST)
// Height of one ridge, with pines on it.
float ridge(float x, float k) {
  float h = 0.16 * sin(x * (1.7 + k * 0.5) + k * 2.7) + 0.09 * sin(x * (3.9 + k) + k * 5.1);
  return h + 0.05 * grain(vec2(x * 5.0 + k * 9.0, k));
}

float pines(vec2 v, float k, float size) {
  float d = 1e3;
  float cell = floor(v.x / size);

  for (int i = -1; i <= 1; i++) {
    float c = cell + float(i);
    float x = (c + 0.5 + 0.5 * (hash(vec2(c, k)) - 0.5)) * size;
    float tall = size * (1.5 + 1.5 * hash(vec2(c, k + 3.0)));
    float foot = ridge(x, k);
    float t = (foot - v.y) / tall; // from 0 at the ground to 1 at the top
    float tier = fract(t * 4.0);
    float wide = size * 0.44 * (1.0 - t) * (1.25 - 0.5 * tier);
    float tree = max(abs(v.x - x) - wide, max(-t, t - 1.0) * tall);
    d = min(d, step(0.25, hash(vec2(c, k + 7.0))) > 0.5 ? tree * 0.8 : 1e3);
  }

  return d;
}
#endif

#if defined(SILHOUETTE)
float blades(vec2 v) {
  // A flat mound that runs out to both sides.
  float rise = 1.0 - pow(v.x / 1.32, 2.0);
  float d = max(0.968 - 0.012 * rise - v.y, v.y - 0.968 - 0.085 * rise);

  for (int i = -2; i <= 2; i++) {
    float c = floor(v.x / 0.042) + float(i);
    float x = (c + hash(vec2(c, 5.0))) * 0.042;
    float fade = 1.0 - smoothstep(0.75, 1.3, abs(x));
    float tall = (0.05 + 0.15 * pow(hash(vec2(c, 6.0)), 2.0)) * fade;
    float t = clamp((0.99 - v.y) / max(tall, 0.01), 0.0, 1.0);
    float none = step(tall, 0.012);
    float bend = (hash(vec2(c, 7.0)) - 0.5) * 0.12 + 0.012 * sin(uTime * 1.3 + c * 0.6);
    float side = abs(v.x - x - bend * t * t) - 0.009 * (1.0 - t);
    float end = abs(v.y - 0.99 + tall * 0.5) - tall * 0.5;
    d = min(d, max(side, end) + none);
  }

  return d;
}
#endif

#if defined(HOLOGRAM)
float scanning(vec2 v) {
  return sin(v.y * TAU * min(uPx * 0.24, 22.0) - uTime * 3.0);
}

// Lines of a model that computers show while they build it.
vec2 wrapGrid(Body b) {
  vec2 q = b.at - vec2(0.0, uCenter);
  return q * (1.0 + 0.5 * pow(1.0 - b.z, 1.4)) / 0.21 + vec2(uTime * 0.12, 0.0);
}
#endif

vec4 drawEyes(Body b, vec4 under) {
  // Eyes that glow stay bright, even if the coat asks for dark ones.
  vec3 bright = luma(uFelt) < 0.5 ? mix(uGlow, vec3(1.0), 0.6) : uFelt;

  for (int i = 0; i < 2; i++) {
    Eye e = eye(b.p, i);
    vec2 u = e.q / max(e.extent, vec2(0.02));
    float r = max(min(e.extent.x, e.extent.y), 0.01);
    float open = smoothstep(0.55, 0.9, e.extent.y / max(e.extent.x, 0.01));
    float inside = cover(e.d);
    float dome = clamp(-e.d / r, 0.0, 1.0);

#if defined(GLOOM)
    float shine = halo(e.far, 14.0) * 0.55 + halo(e.far, 5.0) * 0.16;
    under.rgb = mix(under.rgb, uGlow * under.a, shine * e.alpha);
    float wobble = 0.012 * (grain(e.q * 24.0 + uBeat * 3.0) - 0.5);
    under = over(ink(uInk, cover(e.d - 0.02 + wobble) * 0.55) * e.alpha, under);
    vec3 c = mix(mix(uGlow, uFelt, 0.55), uFelt, smoothstep(0.0, 0.5, dome));
    under = over(ink(c, cover(e.d + wobble)) * e.alpha, under);
#elif defined(LANTERN)
    under.rgb = mix(under.rgb, uGlow * under.a, halo(e.far, 13.0) * 0.3 * e.alpha);
    under = over(ink(mix(bright, uGlow, 0.45 * smoothstep(-0.6, 1.0, u.y)), inside * 0.9) * e.alpha, under);
#elif defined(DUNES)
    under.rgb += uPaper * halo(e.far, 16.0) * 0.27 * e.alpha * under.a;
    float rise = luma(uFelt) < 0.45 ? smoothstep(0.0, 0.3, dome) : dome;
    under = over(ink(mix(uPaper, uFelt, rise), inside) * e.alpha, under);
#elif defined(SPIRIT)
    vec2 p = e.q + vec2(r * 0.26, e.extent.y * 0.42);
    vec3 c = mix(uInk, mix(uInk, uGlow, 0.6), smoothstep(0.1, 1.0, u.y) * 0.75);
    under = over(ink(uInk, cover(e.d, 0.03) * 0.3) * e.alpha, under);
    under = over(ink(c, inside) * e.alpha, under);
    under = over(ink(uFelt, cover(length(p) - r * 0.3) * open) * e.alpha, under);
    float spark = cover(length(e.q - vec2(r * 0.3, e.extent.y * 0.4)) - r * 0.13);
    under = over(ink(uFelt, spark * open * 0.7) * e.alpha, under);
#elif defined(SILHOUETTE)
    float shine = halo(e.far, 10.0) * 0.4 + halo(e.far, 4.0) * 0.1;
    under = over(ink(bright, max(cover(e.d, 0.014), shine)) * e.alpha, under);
#elif defined(FOREST)
    under = over(ink(uInk, cover(e.d - 0.004, 0.03) * 0.28) * e.alpha, under);
    under = over(ink(uFelt, inside) * e.alpha, under);
#elif defined(NEON)
    under = over(ink(uInk, cover(e.d - 0.05, 0.05) * 0.7) * e.alpha, under);
    under = over(tube(e.d + 0.012, abs(e.far + 0.012), 0.018, uAccent, 0.9) * e.alpha, under);
    under = over(ink(mix(uAccent, bright, 0.8), cover(e.d + 0.05, 0.012) * 0.92) * e.alpha, under);
#elif defined(HOLOGRAM)
    under = over(ink(uTip, halo(e.far, 14.0) * 0.5) * e.alpha, under);
    under = over(ink(uFelt * (0.95 + 0.05 * scanning(vAt)), inside) * e.alpha, under);
#else
    under = over(ink(uFelt, inside) * e.alpha, under);
#endif
  }

  return under;
}

// A hologram that loses its grip now and then: rows jump sideways for a moment.
vec2 glitch(vec2 v) {
#if defined(HOLOGRAM)
  float beat = floor(uTime * 11.0);
  float burst = step(0.93, hash(vec2(floor(uTime * 0.9), 3.0))) * step(fract(uTime * 0.9), 0.32);
  float row = floor(v.y * 9.0 + hash(vec2(beat, 1.0)) * 5.0);
  float jump = (hash(vec2(row, beat)) - 0.5) * step(0.6, hash(vec2(row, beat + 9.0)));
  v.x += jump * 0.22 * burst;
#endif
  return v;
}

// Whatever surrounds the character lies behind its antenna.
vec4 drawBack() {
  Body b = body(glitch(vAt));
  float space = room(vAt);
  float d = max(b.skin, 0.0);
  float drift = fbm(vAt * 2.3 + vec2(uTime * 0.06, -uTime * 0.04));

#if defined(GLOOM)
  return ink(mix(uAccent, uInk, 0.35), exp(-d * 5.5) * space * (0.2 + 0.42 * drift));
#elif defined(LANTERN)
  return ink(uInk, exp(-d * 4.2) * space * (0.2 + 0.18 * drift));
#elif defined(SPIRIT)
  float breath = 0.92 + 0.08 * sin(uTime * 1.3);
  return ink(mix(uBase, uGlow, 0.4), (exp(-d * 6.5) * 0.62 + exp(-d * 2.6) * 0.26) * space * breath);
#elif defined(SILHOUETTE)
  // Fog with the grain of an old film.
  float ring = exp(-d * 2.7);
  float flicker = 0.96 + 0.04 * hash(vec2(uBeat, 7.0));
  float noise = hash(floor(vAt * min(uPx, 150.0)) + uBeat * 13.0);
  vec3 air = mix(uBase, uPaper, 0.55 * ring) * (0.93 + 0.14 * noise);
  return ink(air, clamp(ring * (0.42 + 0.85 * drift) * space * flicker, 0.0, 1.0));
#elif defined(NEON)
  return ink(uBase, exp(-d * 6.0) * 0.5 * space);
#elif defined(HOLOGRAM)
  // Light comes up from a projector on the floor.
  float cone = max(abs(vAt.x) - 0.5 - (0.99 - vAt.y) * 0.62, vAt.y - 0.99);
  float beam = (1.0 - smoothstep(-0.14, 0.05, cone)) * smoothstep(-0.5, 1.0, vAt.y) * 0.42;
  return ink(uBase, max(exp(-d * 7.0) * 0.3, beam) * space);
#else
  return vec4(0.0);
#endif
}

vec4 drawBody() {
  float space = room(vAt);

#if defined(LANTERN)
  vec4 picture = texelFetch(uPicture, ivec2(gl_FragCoord.xy), 0);
  Body b = body(vAt);
  vec2 toLamp = uPom.xy - vAt;
  float away = length(toLamp);
  vec4 paint = vec4(0.0);

  // A beam from far above.
  float spread = 0.12 * (vAt.y + 1.9);
  float beam = 1.0 - smoothstep(0.55 + spread, 1.15 + spread, abs(vAt.x + 0.12 * (1.0 - vAt.y)));
  float haze = 0.6 + 0.4 * fbm(vAt * 2.2 + vec2(uTime * 0.07, uTime * 0.03));

  if (picture.a > 0.0) {
    vec3 c = picture.rgb / picture.a;
    float gray = luma(c);
    c = mix(vec3(gray), c, 0.62);

    // Only little light comes from above. The lamp on the antenna adds a warm pool.
    vec3 toward = normalize(vec3(toLamp, 0.42));
    float near = uPom.w / (1.0 + pow(away * 1.45, 2.4));
    float wrap = clamp(dot(b.n, toward) * 0.65 + 0.45, 0.0, 1.0);
    float top = smoothstep(-0.1, 0.95, dot(b.n, normalize(vec3(-0.25, -0.85, 0.42)))) * beam;
    vec3 cold = mix(uInk, uAccent, 0.62);
    vec3 lit = c * cold * (0.5 + 1.15 * top) + c * uGlow * near * wrap * 1.75;
    lit = mix(lit, lit * 0.5, smoothstep(0.35, 1.0, vAt.y) * 0.75);

    // The antenna is the filament of the lamp.
    vec3 filament = picture.rgb / picture.a;
    filament = filament / max(max(filament.r, max(filament.g, filament.b)), 0.2);
    lit = mix(lit, mix(filament, vec3(1.0), 0.22) * (0.55 + 0.6 * gray), smoothstep(0.1, 0.24, b.skin));
    paint = over(vec4(clamp(lit, 0.0, 1.0) * picture.a, picture.a), paint);
  }

  // The lamp itself.
  float bulb = away - uPom.z;
  float flicker = 0.94 + 0.06 * sin(uTime * 9.0) * sin(uTime * 5.3 + 1.0);
  float shine = (exp(-max(bulb, 0.0) * 5.0) * 0.5 + exp(-max(bulb, 0.0) * 18.0) * 0.4) * flicker * space;
  paint = over(ink(mix(uGlow, uPaper, 0.2), shine * uPom.w), paint);
  vec3 flame = mix(uGlow, uPaper, (1.0 - smoothstep(-0.1, 0.02, bulb)) * 0.95);
  paint = over(ink(flame, cover(bulb, 0.012) * uPom.w), paint);

  float dust = motes(vAt, 12.0, 0.014, 0.05) * beam;
  paint = over(ink(mix(uPaper, uGlow, 0.4), dust * 0.7 * space), paint);
  float fog = smoothstep(0.5, 1.0, vAt.y) * exp(-max(abs(vAt.x) - 0.8, 0.0) * 3.0) * haze;
  paint = over(ink(uInk, fog * 0.42 * space), paint);
  return drawEyes(b, paint);
#else
  Body b = body(glitch(vAt));
  float lit = dot(b.n, uLight);
  float height = clamp((b.p.y - uTop) / (0.96 - uTop), 0.0, 1.0);
  vec4 paint = vec4(0.0);

#if defined(GLOOM)
  float drift = fbm(vAt * 2.4 + vec2(uTime * 0.06, -uTime * 0.04));
  float rough = 0.02 * (grain(vec2(b.lap * 46.0, uBeat)) - 0.5);
  rough += 0.012 * (grain(vec2(b.lap * 130.0, uBeat + 4.0)) - 0.5);
  float d = b.d + rough;
  float tone = lit + 0.32 * (fbm(b.at * 2.6 + 3.0) - 0.5);
  vec3 c = mix(uBase, uTip, smoothstep(0.42, 0.62, tone) * 0.55);
  c = mix(c, uDeep, 1.0 - smoothstep(-0.12, 0.2, tone));
  c = mix(c, uInk, smoothstep(0.42, 0.98, height + 0.12 * (drift - 0.5)) * 0.94);

  // A few short strokes of the pen follow the form.
  vec2 q = turned(0.5) * b.at;
  float row = q.y / 0.062;
  float id = floor(row);
  float along = q.x + 0.3 * hash(vec2(id, 1.0));
  float dash = abs(fract(along / 0.34) - 0.5) - 0.12 - 0.3 * hash(vec2(id, floor(along / 0.34)));
  float stroke = abs(fract(row) - 0.5) - 0.13 * (1.0 - smoothstep(-0.25, 0.0, dash));
  float where = (1.0 - smoothstep(0.05, 0.34, tone)) * smoothstep(-0.4, -0.1, tone);
  c = mix(c, uInk, cover(max(stroke * 0.062, dash * 0.34)) * where * 0.7);
  float line = 0.034 + 0.03 * smoothstep(-0.3, 0.9, dot(b.n.xy, vec2(0.5, 0.85)));
  c = mix(c, uInk, cover(-(d + line), 0.006));
  float rim = cover(abs(d + line + 0.02) - 0.008, 0.007) * smoothstep(0.35, 0.8, lit) * (1.0 - height);
  c = mix(c, uGlow, rim * 0.75);
  paint = over(ink(c * uDim, cover(d)), paint);
  paint = over(ink(uGlow, motes(vAt, 11.0, 0.02, 0.05) * 0.8 * space), paint);
#elif defined(DUNES)
  vec3 c = mix(uTip, uBase, smoothstep(0.02, 0.55, height + 0.16 * b.at.x));
  c = mix(c, uDeep, smoothstep(0.5, 1.08, height + 0.2 * b.at.x));

  // Crests: long curves with one side in the light.
  float crest = b.at.y - uCenter + 0.34 * sin(b.at.x * 1.7 + 0.5) + 0.1 * sin(b.at.x * 3.7 + 2.0);
  float first = crest - 0.02;
  float second = b.at.y - uCenter - 0.52 + 0.2 * sin(b.at.x * 2.2 - 1.2);
  float third = b.at.y - uCenter + 0.62 + 0.16 * sin(b.at.x * 2.4 + 2.6);
  c = mix(c, mix(uDeep, uBase, 0.35), cut(third) * (1.0 - smoothstep(0.0, 0.55, third)) * 0.34);
  c = mix(c, uDeep, cut(first) * (1.0 - smoothstep(0.0, 0.62, first)) * 0.6);
  c = mix(c, uDeep * 0.8, cut(second) * (1.0 - smoothstep(0.0, 0.5, second)) * 0.5);
  c = mix(c, uTip, exp(-pow(first / 0.03, 2.0)) * step(first, 0.0) * 0.85);
  c = mix(c, uTip, exp(-pow(second / 0.03, 2.0)) * step(second, 0.0) * 0.6);
  c = mix(c, uTip, exp(-pow(third / 0.03, 2.0)) * step(third, 0.0) * 0.7);

  // Ripples in the sand.
  float fine = clamp((uPx - 40.0) / 60.0, 0.0, 1.0);
  float wave = sin((b.at.y * 1.0 + 0.24 * sin(b.at.x * 2.6) + 0.05 * grain(b.at * 6.0)) * 86.0);
  c *= 1.0 + 0.055 * wave * fine * smoothstep(-0.2, 0.6, lit);
  c = mix(c, uTip, smoothstep(0.62, 1.0, lit) * 0.4);
  c *= mix(0.86, 1.04, smoothstep(-0.6, 0.5, lit));

  // A woven band of gold, lit from within.
  float band = b.at.y - uCenter - 0.5 - 0.1 * b.at.x * b.at.x;
  float cell = b.at.x / 0.15;
  float f = abs(fract(cell) - 0.5);
  float glyph = min(abs(abs(band) + f * 0.13 - 0.068), length(vec2(f * 0.15, band)));
  float lines = min(abs(abs(band) - 0.095), min(abs(abs(band) - 0.122), glyph)) - max(0.0075, 0.6 / uPx);
  float pulse = 0.72 + 0.28 * sin(uTime * 1.4 - b.at.x * 2.0);
  c = mix(c, uPaper, cover(lines, 0.006) * pulse * smoothstep(0.0, 0.2, b.z));
  c += uPaper * exp(-abs(band) * 9.0) * 0.14 * pulse;

  // Single grains sparkle in the sun.
  vec2 g = b.at * 26.0;
  float twinkle = hash(floor(g));
  float spark = step(0.94, twinkle) * exp(-pow(length(fract(g) - 0.5) * 5.0, 2.0));
  spark *= pow(0.5 + 0.5 * sin(uTime * 2.2 + twinkle * 700.0), 4.0) * smoothstep(0.1, 0.7, lit);
  c += uPaper * spark * 0.9;
  paint = ink(clamp(c, 0.0, 1.0) * uDim, cover(b.skin));

  // Wind carries sand off the lee side.
  float lift = max(b.skin, 0.0);
  float wind = grain(vec2(vAt.x * 3.0 - uTime * 1.1, vAt.y * 26.0));
  wind *= grain(vec2(vAt.x * 7.0 - uTime * 1.9, vAt.y * 60.0));
  float lee = smoothstep(0.1, 0.8, b.n.x) * (1.0 - smoothstep(0.1, 0.42, lift));
  paint = over(paint, ink(uBase, smoothstep(0.22, 0.62, wind) * lee * 0.55 * space * (1.0 - height * 0.4)));
#elif defined(SPIRIT)
  vec3 c = mix(uBase, uTip, smoothstep(-0.35, 0.5, lit));
  c = mix(c, uPaper, smoothstep(0.2, 0.95, b.z) * 0.62);
  float paintStroke = fbm(turned(0.7) * b.at * vec2(3.0, 9.0) + 3.0);
  c = mix(c, uGlow, smoothstep(0.5, 0.72, paintStroke) * 0.32);
  c = mix(c, uPaper, smoothstep(0.55, 0.8, fbm(turned(-0.5) * b.at * vec2(2.4, 8.0) + 30.0)) * 0.5);
  c = mix(c, mix(uBase, uDeep, 0.4), smoothstep(0.55, 1.1, height + 0.25 * b.n.x) * 0.55);
  c = mix(c, uPaper, exp(-pow((b.d + 0.075) / 0.035, 2.0)) * 0.8);
  c = mix(c, mix(uBase, uDeep, 0.3), smoothstep(-0.05, -0.005, b.d) * 0.85);
  paint = over(ink(c * uDim, cover(b.d, 0.01)), paint);
  float specks = motes(vAt, 16.0, 0.032, 0.07);
  paint = over(ink(mix(uGlow, uPaper, 0.6), specks * space), paint);
#elif defined(SILHOUETTE)
  float noise = hash(floor(vAt * min(uPx, 150.0)) + uBeat * 13.0);
  vec3 c = uInk + 0.05 * noise * smoothstep(0.0, 0.9, lit);
  c = mix(c, uBase, pow(1.0 - b.n.z, 4.0) * 0.22 * smoothstep(-0.2, 0.7, lit));
  paint = over(ink(c, cover(b.d, 0.016)), paint);
  paint = drawEyes(b, paint);
  return over(ink(uInk, cover(blades(vAt), 0.006)), paint);
#elif defined(FOREST)
  vec2 q = b.at - vec2(0.0, uCenter);
  q -= uTurn * 0.4;
  float t = clamp((q.y + 0.95) / 1.5, 0.0, 1.0);
  vec3 c = mix(uGlow, uAccent, smoothstep(0.0, 1.0, t));
  c = mix(c, uPaper, exp(-pow((q.y + 0.02) / 0.4, 2.0)) * 0.42);
  float sun = length(q - vec2(-0.36, -0.42)) - 0.2;
  c = mix(c, uPaper, exp(-max(sun, 0.0) * 5.0) * 0.5);
  c = mix(c, uPaper, cover(sun));

  for (int i = 0; i < 5; i++) {
    float k = float(i);
    vec2 v = q + uTurn * (0.12 * k);
    v.y -= -0.3 + k * 0.235;
    float far = k / 4.0;
    float d = ridge(v.x, k + 1.0) - v.y;

    if (i > 1) {
      d = min(d, pines(v, k + 1.0, 0.05 + 0.045 * (k - 1.0)));
    }

    vec3 layer = mix(mix(uAccent, uBase, 0.55 + 0.2 * k), uDeep, smoothstep(0.25, 1.0, far));
    float haze = 1.0 - smoothstep(0.0, 0.42, v.y - ridge(v.x, k + 1.0));
    layer = mix(mix(layer, uAccent, 0.3 * (1.0 - far)), layer, haze);
    c = mix(c, layer, cover(d));
  }

  // Birds far away.
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 v = q - vec2(0.16 + 0.16 * k + 0.03 * sin(uTime * 0.4 + k), -0.6 + 0.09 * k * (k - 1.4));
    float flap = 0.8 + 0.3 * sin(uTime * 5.0 + k * 2.0);
    float wing = abs(v.y + 0.028 * sin(min(abs(v.x) / 0.05, 1.0) * 2.262) * flap) - 0.005;
    c = mix(c, uDeep, cover(max(wing, abs(v.x) - 0.05)) * 0.8);
  }

  c = mix(c, uGlow, smoothstep(0.72, 1.0, lit) * 0.16);
  c *= mix(0.8, 1.03, smoothstep(-0.75, 0.3, lit));
  paint = ink(c * uDim, cover(b.d));
#elif defined(NEON)
  vec2 q = b.at - vec2(0.0, uCenter);
  vec3 c = mix(uInk, uDeep, (1.0 - smoothstep(0.0, 0.7, height)) * 0.75);

  // A striped sun behind the horizon.
  float horizon = 0.34;
  vec2 s = q - vec2(0.0, -0.18);
  float sun = length(s) - 0.62;
  float stripe = step(fract((s.y - 0.02) * 7.5), clamp((s.y + 0.25) * 0.85, 0.0, 0.72)) * step(-0.2, s.y);
  vec3 hot = mix(uGlow, uBase, smoothstep(-0.55, 0.45, s.y));
  c = mix(c, hot, cover(sun) * (1.0 - stripe) * 0.72 * step(q.y, horizon));
  c = mix(c, uBase, exp(-abs(q.y - horizon) * 9.0) * 0.6 * step(q.y, horizon));

  // A grid runs toward the viewer.
  float depth = max(q.y - horizon, 0.0);
  float z = 0.5 / max(depth, 0.004);
  float across = abs(fract(q.x * z * 1.9 + 0.5) - 0.5) / (z * 1.9);
  float row = fract(z * 1.5 + uTime * 0.35);
  float rows = min(row, 1.0 - row) / 1.5 * depth * depth / 0.5;
  float grid = min(across, rows);
  float lines = cover(grid - max(0.0045, 0.5 / uPx), 0.004) + 0.35 * exp(-grid * 40.0);
  lines = clamp(lines * smoothstep(0.02, 0.16, depth), 0.0, 1.0) * smoothstep(0.0, 0.12, depth);
  c = mix(c, uInk, step(horizon, q.y) * 0.9);
  c = mix(c, uAccent, lines * step(horizon, q.y) * 0.9);

  float hum = 0.95 + 0.05 * sin(uTime * 23.0) * step(0.8, sin(uTime * 1.7));
  paint = ink(c, cover(b.d));
  vec4 light = tube(b.d + 0.03, abs(b.d + 0.03), 0.026, uBase, hum);
  paint = over(light * (b.d > 0.0 ? space : 1.0), paint);
#elif defined(HOLOGRAM)
  float rim = pow(1.0 - b.n.z, 1.5);
  float scan = scanning(vAt);
  float sweep = exp(-pow((fract(uTime * 0.22) * 3.6 - 2.1 - vAt.y) / 0.09, 2.0));
  float flick = 0.95 + 0.05 * sin(uTime * 31.0) * sin(uTime * 7.0);
  vec2 q = wrapGrid(b);
  vec2 thin = max(vec2(0.055), fwidth(q) * 0.8);
  vec2 near = 1.0 - smoothstep(vec2(0.0), thin, 0.5 - abs(fract(q) - 0.5));
  near *= 1.0 - smoothstep(0.16, 0.42, fwidth(q));
  float lines = max(near.x, near.y);
  float shade = smoothstep(-0.7, 0.9, lit);

  // See-through in the middle and dense at the edge, with gaps between the lines of the picture.
  float alpha = 0.4 + 0.5 * rim + 0.12 * shade;
  alpha *= 0.76 + 0.24 * smoothstep(-0.5, 0.4, scan);
  alpha = max(alpha, lines * 0.72);
  vec3 c = mix(uDeep, uBase, clamp(0.25 + 0.75 * rim + 0.4 * shade, 0.0, 1.0));
  c = mix(c, uTip, clamp(lines * 0.85 + smoothstep(0.62, 1.0, lit) * 0.35 + sweep * 0.5, 0.0, 1.0));

  // The colors drift apart at the edge.
  float apart = 0.02 + 0.03 * step(0.93, hash(vec2(floor(uTime * 0.9), 3.0)));
  float red = cover(abs(b.d + dot(normalize(b.n.xy + 1e-4), vec2(1.0, 0.0)) * apart) - 0.01, 0.007);
  float edge = cover(abs(b.d + 0.012) - 0.012, 0.007);
  paint = ink(clamp(c, 0.0, 1.0), clamp(alpha, 0.0, 0.97) * cover(b.d) * flick);
  paint = over(ink(uAccent, red * 0.75), paint);
  paint = over(ink(mix(uTip, vec3(1.0), 0.45), edge * 0.95), paint);
#endif

  return drawEyes(b, paint);
#endif
}

vec4 drawWire() {
  Wire w = wire(glitch(vAt));
  vec3 n = wireNormal(w);
  float lit = dot(n, uLight);
  float space = room(vAt);
  bool ball = uWire.x < uWire.y;

#if defined(GLOOM)
  float d = w.d - 0.018 + 0.016 * (grain(vec2(w.along * 14.0 + w.side, uBeat)) - 0.5);
  vec3 c = mix(uDeep, uBase, smoothstep(-0.1, 0.25, lit));
  c = mix(c, uTip, smoothstep(0.55, 0.75, lit) * 0.6);
  c = ball ? mix(uGlow, uFelt, 0.35 + 0.4 * lit) : c;
  vec4 paint = ball ? ink(uGlow, halo(w.d, 13.0) * 0.5 * space) : vec4(0.0);
  paint = over(ink(uInk, cover(d - 0.012)), paint);
  return over(ink(c, cover(d + 0.022)), paint);
#elif defined(DUNES)
  vec3 c = mix(uDeep, uBase, smoothstep(-0.6, 0.35, lit));
  c = mix(c, uTip, smoothstep(0.3, 0.95, lit));
  float ring = abs(fract(w.along / 0.13) - 0.5) * 0.13;
  c = mix(c, uPaper, cover(ring - 0.008, 0.004) * step(uWire.y, uWire.x) * 0.8);
  vec4 paint = ball ? ink(uPaper, halo(w.d, 12.0) * 0.4 * space) : vec4(0.0);
  return over(ink(ball ? mix(c, uPaper, 0.35) : c, cover(w.d)), paint);
#elif defined(SPIRIT)
  vec4 paint = ink(mix(uBase, uGlow, 0.4), (halo(w.d, 13.0) * 0.55 + halo(w.d, 5.0) * 0.16) * space);
  vec3 c = mix(uBase, uTip, smoothstep(-0.5, 0.5, lit));
  c = mix(c, uPaper, smoothstep(0.5, 1.0, n.z) * 0.62);

  // A darker edge keeps pale parts visible on a white page.
  vec3 rim = mix(luma(uBase) > 0.85 ? uCoat : uBase, uDeep, 0.45);
  c = mix(c, rim, smoothstep(-0.034, -0.01, w.d) * 0.95);
  return over(ink(c, cover(w.d, 0.01)), paint);
#elif defined(SILHOUETTE)
  vec4 paint = ink(mix(uBase, uPaper, 0.75), halo(w.d, 6.0) * 0.5 * space);
  return over(ink(uInk, cover(w.d - 0.01, 0.014)), paint);
#elif defined(FOREST)
  vec3 bark = mix(uDeep, mix(uDeep, uBase, 0.8), smoothstep(-0.4, 0.8, lit));
  vec3 c = ball ? mix(uGlow, uPaper, 0.55 + 0.35 * lit) : bark;
  vec4 paint = ball ? ink(uGlow, halo(w.d, 12.0) * 0.45 * space) : vec4(0.0);
  return over(ink(c, cover(w.d)), paint);
#elif defined(NEON)
  bool plain = luma(abs(uBase - uCoat)) < 0.05;
  vec3 c = ball ? (luma(abs(uBase - uGlow)) < 0.12 || plain ? uGlow : uBase) : plain ? uAccent : uBase;
  vec4 paint;

  if (ball) {
    float dome = clamp(-w.d / uWire.y, 0.0, 1.0);
    paint = ink(c, (halo(w.d, 9.0) * 0.45 + halo(w.d, 30.0) * 0.4) * space);
    paint = over(ink(mix(c, vec3(1.0), smoothstep(0.05, 0.9, dome) * 0.85), cover(w.d, 0.008)), paint);
  } else {
    float middle = w.d + uWire.y;
    paint = ink(c, (halo(middle, 9.0) * 0.4 + halo(middle, 26.0) * 0.5) * space);
    paint = over(ink(c, cover(middle - uWire.y * 0.78, 0.007)), paint);
    paint = over(ink(mix(c, vec3(1.0), 0.85), cover(middle - uWire.y * 0.3, 0.012)), paint);
  }

  return paint;
#elif defined(HOLOGRAM)
  float rim = pow(1.0 - n.z, 1.4);
  vec4 paint = ink(uBase, halo(w.d, 14.0) * 0.4 * space);
  vec3 c = mix(uDeep, uBase, clamp(rim + 0.45, 0.0, 1.0));
  float lines = 0.8 + 0.2 * smoothstep(-0.5, 0.4, scanning(vAt));
  paint = over(ink(c, cover(w.d) * (0.7 + 0.3 * rim) * lines), paint);
  return over(ink(mix(uTip, vec3(1.0), 0.5), cover(abs(w.d + 0.008) - 0.008, 0.005) * 0.85), paint);
#else
  return ink(uBase, cover(w.d));
#endif
}
`

/** Light instead of a shadow on the floor. */
const POOL = `
vec4 drawShadow(vec2 q) {
  float d = clamp(1.0 - length(q), 0.0, 1.0);
#if defined(HOLOGRAM)
  float r = length(q);
  float rings = exp(-pow((r - 0.52) / 0.05, 2.0)) + 0.7 * exp(-pow((r - 0.74) / 0.035, 2.0));
  return ink(uTip, clamp(d * 1.1 + rings, 0.0, 1.0) * 0.95);
#else
  return ink(mix(uBase, uGlow, 0.5), d * d * (3.0 - 2.0 * d) * 1.5);
#endif
}
`

export { LIGHT, POOL }
