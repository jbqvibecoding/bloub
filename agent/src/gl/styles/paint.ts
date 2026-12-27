/** Pigment on paper or canvas: washes, brush strokes, wax and graphite. */
const PAINT = `
float cut(float x) {
  float w = fwidth(x) * 0.7 + 1e-4;
  return smoothstep(-w, w, x);
}

// Fibers and pits of the paper. It stays in place while the character moves.
float tooth(vec2 v) {
  float scale = min(uPx, 210.0);
  return grain(v * scale * 0.42) * 0.55 + grain(v * scale * 0.21 + 9.0) * 0.45;
}

// Lines of a pencil or a crayon: the share of the area that they cover follows the tone.
float hatch(vec2 p, float pitch, float tone, float seed) {
  pitch = max(pitch, 3.4 / uPx);
  float y = p.y / pitch;
  float i = floor(y);
  float sway = (grain(vec2(p.x * 2.1, i * 3.7 + seed)) - 0.5) * 0.9;
  float f = abs(fract(y + sway) - 0.5) * 2.0;
  float press = 0.75 + 0.5 * grain(vec2(p.x * 5.0 + i * 11.0, seed));
  float w = pitch * uPx;
  return clamp((tone * press - f) * w * 0.5 + 0.5, 0.0, 1.0);
}

#if defined(OIL)
vec2 flow(vec2 p, vec2 slope) {
  float a = atan(slope.y, slope.x + 1e-4) + 1.5708;
  float turn = (fbm(p * 1.7 + 3.0) - 0.5) * 3.8;
  a = mix(0.7, a, smoothstep(0.15, 0.75, length(slope))) + turn;
  return vec2(cos(a), sin(a));
}

vec3 mixture(vec2 p, float lit, float id) {
  float hue = fbm(p * 2.3 + 8.0);
  vec3 dark = mix(uDeep, uAccent, 0.8);
  vec3 c = mix(dark, uBase, smoothstep(-0.12, 0.42, lit + (hue - 0.5) * 0.8));
  c = mix(c, uTip, smoothstep(0.48, 0.95, lit + (hue - 0.5) * 0.6));
  c = mix(c, uGlow, 0.75 * step(0.84, id) * smoothstep(-0.4, 0.2, lit));
  c = mix(c, uAccent, 0.75 * step(id, 0.12));
  c = mix(c, uFelt, 0.5 * step(0.62, lit) * step(0.5, id) * step(id, 0.62));
  return c * (0.88 + 0.24 * fract(id * 17.3));
}

// Lay one round of strokes over the picture. Each one overlaps those above it and to its left.
void lay(inout vec3 c, inout float thick, vec2 p, float size, float seed, float share) {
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
      vec2 way = flow(at, form.zw);
      vec2 d = p - at;
      vec2 q = vec2(dot(d, way), dot(d, vec2(-way.y, way.x))) / size;
      q.y += (hash(id + 3.0) - 0.5) * 0.7 * q.x * q.x;
      float span = 0.85 + 0.45 * hash(id + seed + 5.0);
      float wide = 0.34 + 0.16 * hash(id + seed + 11.0);

      if (abs(q.x) > span * 1.4 || abs(q.y) > wide * 1.3) {
        continue;
      }

      // Bristles run out of paint one after another.
      float hair = 0.65 * grain(vec2(q.y * 11.0 + order * 60.0, q.x * 0.7 + seed));
      hair += 0.35 * grain(vec2(q.y * 27.0 + order * 90.0, q.x * 1.6));
      float worn = (1.0 - smoothstep(0.2, 0.62, hair)) * step(0.0, q.x);
      float end = span * (1.0 - 0.55 * worn) - abs(q.x) * (1.0 + 0.2 * hair);
      float side = wide - abs(q.y) + 0.05 * (grain(vec2(q.x * 5.0, order * 40.0)) - 0.5);
      float soft = 1.2 / (uPx * size);
      float alpha = smoothstep(-soft, soft, min(end, side)) * (0.82 + 0.18 * hair);

      if (alpha <= 0.0) {
        continue;
      }

      float lit = dot(vec3(form.zw, sqrt(max(0.0, 1.0 - dot(form.zw, form.zw)))), uLight);
      vec3 paint = mixture(at, lit, order);
      paint *= 0.9 + 0.2 * hair;
      paint = mix(paint, c, 0.22 * smoothstep(0.0, 1.0, q.x / span));
      c = mix(c, paint, alpha);

      // Paint piles up along the lower side of a stroke and catches light there.
      float bank = smoothstep(wide * 0.55, wide, abs(q.y));
      float facing = sign(dot(vec2(-way.y, way.x) * q.y, uLight.xy));
      thick = mix(thick, (hair - 0.5) * 0.7 + bank * 0.55 * facing, alpha);
    }
  }
}
#endif

#if defined(AQUA) || defined(WASH)
vec3 pigment(vec2 p, float lit, out float load) {
  float cloud = fbm(p * 1.9 + 2.0);
  float bloom = fbm(p * 3.6 + 11.0);
  load = 0.42 + 0.62 * (0.5 - lit * 0.5) + (cloud - 0.5) * 0.75;

  // Water that ran back into a drying wash leaves a dark rim.
  load += 0.16 * exp(-abs(bloom - 0.52) * 60.0) * step(0.52, bloom) - 0.05 * step(0.52, bloom);
  return mix(uBase, uTip, clamp(cloud * 1.9 - 0.5 + (p.y - uCenter) * -0.28, 0.0, 1.0));
}
#endif

vec4 drawEyes(Body b, vec4 under) {
  for (int i = 0; i < 2; i++) {
    Eye e = eye(b.p, i);
    vec2 u = e.q / max(e.extent, vec2(0.02));
#if defined(OIL)
    float d = e.d + (grain(vec2(e.q.x * 30.0, e.q.y * 9.0)) - 0.5) * 0.03;
    float bristle = grain(e.q * vec2(60.0, 11.0)) - 0.2;
    vec3 paint = mix(uFeltShade, uFelt, smoothstep(-0.9, 0.5, 0.6 * bristle - dot(u, vec2(0.5, 0.6))));
    under = over(ink(uAccent * 0.55, cover(d - 0.035) * 0.8) * e.alpha, under);
    under = over(ink(paint, cover(d)) * e.alpha, under);
#elif defined(SUMI)
    float dry = grain(vec2(e.q.x * 70.0 + 3.0, e.q.y * 7.0));
    float d = e.d + (dry - 0.5) * 0.035;
    under = over(ink(uInk, cover(d) * (0.88 + 0.12 * step(0.24, dry))) * e.alpha, under);
#elif defined(PENCIL)
    float d = e.d + (grain(e.q * 22.0) - 0.5) * 0.012;
    vec2 pixel = 1.0 / (max(e.extent, vec2(0.02)) * uPx);
    float shine = oval(u - vec2(-0.25, -0.5), vec2(0.42, 0.2), pixel);
    float open = step(0.55, e.extent.y / max(e.extent.x, 0.01));
    float lead = (0.8 + 0.3 * tooth(vAt)) * (1.0 - shine * open);
    under = over(ink(mix(uPaper, uInk, lead), cover(d)) * e.alpha, under);
    under = over(ink(uInk, cover(abs(d - 0.012) - 0.007) * 0.8) * e.alpha, under);
#elif defined(CRAYON)
    float d = e.d + (grain(e.q * 17.0 + uBeat) - 0.5) * 0.03;
    float wax = smoothstep(0.2, 0.45, tooth(vAt) + 0.25);
    under = over(ink(uInk, cover(d - 0.026) * wax) * e.alpha, under);
    under = over(ink(uFelt, cover(d)) * e.alpha, under);
#elif defined(PULP)
    vec3 paint = mix(uFelt, uFeltShade, smoothstep(-0.2, 1.3, dot(u, vec2(0.4, 0.6))));
    under = over(ink(uAccent * 0.7, cover(e.d - 0.03, 0.045) * 0.8) * e.alpha, under);
    under = over(ink(paint, cover(e.d)) * e.alpha, under);
#elif defined(AQUA)
    // Dark watercolor that ran to the lower edge.
    float d = e.d + (fbm(e.q * 9.0 + 4.0) - 0.5) * 0.02;
    float pool = 0.72 + 0.3 * smoothstep(-0.8, 0.9, u.y) + 0.2 * exp(-pow((d + 0.012) / 0.012, 2.0));
    under = over(ink(mix(uPaper, uFelt, clamp(pool, 0.0, 1.0)), cover(d, 0.006)) * e.alpha, under);
#else
    float d = e.d + (fbm(e.q * 9.0 + 4.0) - 0.5) * 0.03;
    float ring = exp(-pow((d - 0.016) / 0.016, 2.0));
    under.rgb = mix(under.rgb, under.rgb * mix(uDeep, uBase, 0.4), ring * 0.8 * e.alpha);
    float load = luma(uFelt) < 0.45 ? 0.86 : 0.5;
    vec3 paint = mix(uPaper, uFelt, load) * (1.0 - 0.12 * smoothstep(0.1, 1.2, u.y));
    under = over(ink(paint, cover(d, 0.012)) * e.alpha, under);
#endif
  }

  return under;
}

vec4 drawBody() {
  Body b = body(vAt);

  if (b.skin > 0.5) {
    return vec4(0.0);
  }

  float lit = dot(b.n, uLight);
  vec4 paint = vec4(0.0);

#if defined(WASH)
  float d = b.d * 0.75 + (fbm(b.p * 5.0) - 0.5) * 0.11;
  float load;
  vec3 hue = pigment(b.at, lit, load);
  float pits = tooth(vAt);
  float edge = exp(-pow((d + 0.02) / 0.022, 2.0)) * (0.5 + 0.7 * grain(b.p * 4.0));
  load = clamp(load + edge * 0.5 + (pits - 0.5) * 0.34, 0.06, 1.25);
  vec3 stain = mix(uPaper, hue, min(load, 1.0));
  stain = mix(stain, stain * hue, clamp(load - 0.55, 0.0, 1.0));
  paint = ink(uPaper * (0.97 + 0.05 * pits), cover(d - 0.045, 0.012));
  paint = over(ink(stain, cover(d, 0.008)), paint);

  // Drops that fell off the brush.
  for (int i = 0; i < 7; i++) {
    float k = float(i);
    float a = 0.4 + k * 2.39;
    float reach = 1.12 + 0.2 * hash(vec2(k, 5.0));
    vec2 c = vec2(cos(a) * reach, uCenter + sin(a) * reach * 0.92);
    float r = 0.014 + 0.03 * hash(vec2(k, 8.0)) * hash(vec2(k, 9.0));
    float drop = length(b.p - c) - r;

    if (c.y < 0.7) {
      vec3 wet = mix(uPaper, uBase, 0.55 + 0.4 * smoothstep(-0.012, 0.0, drop));
      paint = over(paint, ink(wet, cover(drop, 0.006) * 0.9));
    }
  }
#elif defined(AQUA)
  float d = b.d * 0.6 + b.skin * 0.4 + (fbm(b.p * 3.0) - 0.5) * 0.05;
  float load;
  vec3 hue = pigment(b.at, lit, load);
  float height = clamp((b.p.y - uTop) / (0.96 - uTop), 0.0, 1.0);
  hue = mix(uTip, uBase, smoothstep(0.05, 0.6, height + (fbm(b.at * 2.0) - 0.5) * 0.7));
  hue = mix(hue, uAccent, smoothstep(0.5, 1.05, height + (fbm(b.at * 2.6 + 5.0) - 0.5) * 0.8));
  vec3 stain = mix(uPaper, hue, clamp(load * 0.95 + (tooth(vAt) - 0.5) * 0.16, 0.1, 1.0));
  paint = ink(stain, cover(d, 0.006) * 0.94);

  // Thin circles and rays, drawn with a compass.
  vec2 hub = vec2(0.34, uCenter + 0.42);
  float r = length(b.at - hub);
  float rings = min(abs(r - 0.3), min(abs(r - 0.52), min(abs(r - 0.56), abs(r - 0.86))));
  vec2 ray = turned(-0.42) * (b.at - hub);
  float rays = max(abs(ray.y), -ray.x - 1.6);
  vec2 other = turned(0.92) * (b.at - hub);
  rays = min(rays, max(abs(other.y), other.x - 0.3));
  float line = cover(min(rings, rays) - 0.0055);
  float a = atan(b.at.y - hub.y, b.at.x - hub.x);
  float beads = length(vec2((fract(a / TAU * 34.0) - 0.5) / 34.0 * TAU * r, r - 0.7)) - 0.014;
  float knot = min(length(b.at - hub - 0.52 * vec2(-0.913, 0.408)), length(b.at - hub)) - 0.026;
  paint = over(ink(uInk, max(line * 0.75, max(cover(beads), cover(knot)))) * cover(d), paint);
  paint = over(ink(uInk, cover(abs(d + 0.004) - 0.0075) * 0.85), paint);
#elif defined(OIL)
  float d = b.d * 0.85 + (grain(vec2(b.lap * 90.0, 3.0)) - 0.5) * 0.06;
  vec3 c = mix(uDeep, uAccent, 0.8) * 0.8;
  float thick = 0.0;
  lay(c, thick, b.at, max(0.3, 9.0 / uPx), 0.0, 1.1);
  lay(c, thick, b.at + 0.07, max(0.19, 7.0 / uPx), 13.0, 0.75);
  float glint = clamp(lit + 0.45, 0.0, 1.0);
  c += 0.12 * smoothstep(0.1, 0.7, thick) * glint;
  c *= 1.0 - 0.26 * smoothstep(0.05, 0.6, -thick);
  paint = ink(c * uDim, cover(d));
#elif defined(SUMI)
  float wash = fbm(b.at * 2.4 + 6.0);
  float d = b.d * 0.5 + b.skin * 0.5;
  float load = (1.0 - smoothstep(-0.72, 0.42, lit + (wash - 0.5) * 0.9)) * 0.78;
  float pool = abs(wash - 0.5);
  load += 0.1 * (1.0 - smoothstep(0.0, 0.03, pool)) * smoothstep(0.2, 0.5, load);
  load += 0.1 * (tooth(vAt) - 0.5) + uChosen * (0.26 + 0.2 * wash);
  vec3 stain = mix(uPaper, uBase, clamp(load, 0.0, 0.92));
  paint = ink(uPaper, cover(d - 0.05 - 0.05 * (fbm(b.p * 6.0) - 0.5), 0.02) * 0.96);
  paint = over(ink(stain, cover(d, 0.012)), paint);

  // One brush pulled around the body: heavy at first, dry at the end, and never quite closed.
  float turn = fract(b.lap + 0.3);
  float open = smoothstep(0.0, 0.03, turn) * (1.0 - smoothstep(0.88, 0.955, turn));
  float press = mix(0.15, 0.05, smoothstep(0.0, 0.85, turn)) * open;
  press *= 0.62 + 0.76 * grain(vec2(turn * 8.0, 2.0));
  float across = (d + 0.012 + 0.05 * (grain(vec2(turn * 6.0, 8.0)) - 0.5)) / max(press, 0.004);
  float hair = 0.6 * grain(vec2(across * 5.0 + 20.0, turn * 9.0));
  hair += 0.4 * grain(vec2(across * 12.0, turn * 26.0));
  float dry = 0.66 * smoothstep(0.1, 0.8, turn);
  float brush = cover((abs(across) - 0.5) * press) * step(0.004, press);
  brush *= smoothstep(dry - 0.14, dry + 0.04, hair + 0.1);
  paint = over(ink(uInk, brush * 0.96), paint);

  for (int i = 0; i < 6; i++) {
    float k = float(i);
    float a = -1.1 + k * 0.21 + hash(vec2(k, 2.0)) * 0.3;
    vec2 c = vec2(cos(a), sin(a)) * (1.08 + 0.26 * hash(vec2(k, 6.0))) + vec2(0.0, uCenter);
    float r = 0.012 + 0.034 * pow(hash(vec2(k, 4.0)), 3.0);
    paint = over(paint, ink(uInk, cover(length((b.p - c) * vec2(1.0, 1.25)) - r) * 0.9));
  }
#elif defined(CRAYON)
  vec2 p = b.p + (vec2(grain(b.p * 3.0 + uBeat), grain(b.p * 3.0 + 40.0 + uBeat)) - 0.5) * 0.03;
  float wax = tooth(vAt);
  float d = b.d * 0.8 + b.skin * 0.2;
  vec2 q = turned(0.72) * p;
  float pass = max(0.105, 6.0 / uPx);
  float sway = 0.22 * sin(q.x * 5.0 + 0.4 * sin(uBeat * 2.4)) + 0.35 * abs(fract(q.x * 0.7) - 0.5);
  float row = q.y / pass + sway;
  float slip = mix(hash(vec2(floor(row), 1.0)), hash(vec2(floor(row), uBeat + 1.0)), 0.3) - 0.5;
  float inside = cover(d + slip * 0.102 + 0.01, 0.012);
  float press = abs(fract(row) - 0.5) * 2.0;
  float one = 1.0 - smoothstep(0.52, 0.98, press + 0.55 * (grain(vec2(q.x * 7.0, floor(row) * 3.0)) - 0.5));
  float two = hatch(turned(-0.5) * p, 0.085, 1.2 * (1.0 - smoothstep(-0.55, 0.3, lit)), 5.0);
  float lead = smoothstep(0.3, 0.52, wax + 0.16 * one);
  paint = ink(uPaper, cover(d - 0.055 + 0.04 * (fbm(b.p * 5.0) - 0.5)));
  paint = over(ink(mix(uBase, uTip, 0.55 * smoothstep(0.35, 0.95, lit)), inside * one * lead), paint);
  paint = over(ink(mix(uDeep, uBase, 0.35), inside * two * smoothstep(0.3, 0.56, wax + 0.2) * 0.85), paint);

  for (int i = 0; i < 2; i++) {
    float k = float(i);
    float shake = 0.12 * (fbm(b.p * 3.4 + uBeat * 3.0 + k * 20.0) - 0.5);
    float line = abs(d + 0.016 + shake) - 0.024 * (0.6 + 0.8 * grain(b.p * 6.0 + k));
    paint = over(ink(uInk, cover(line, 0.008) * smoothstep(0.26, 0.5, wax + 0.1 - 0.1 * k)), paint);
  }
#elif defined(PENCIL)
  float pits = tooth(vAt);
  float d = b.d;
  paint = ink(uPaper * (0.98 + 0.03 * pits), cover(d - 0.03, 0.006));
  float tone = clamp(0.5 - lit * 0.62, 0.0, 1.0);
  float shade = 0.0;
  shade = max(shade, hatch(turned(-0.85) * b.at, 0.036, 0.75 * smoothstep(0.12, 0.62, tone), 1.0) * 0.6);
  shade = max(shade, hatch(turned(-0.45) * b.at, 0.038, 0.8 * smoothstep(0.42, 0.8, tone), 4.0) * 0.75);
  shade = max(shade, hatch(turned(0.5) * b.at, 0.04, 0.75 * smoothstep(0.64, 1.0, tone), 7.0) * 0.85);
  shade += 0.16 * smoothstep(0.2, 0.9, tone);
  shade *= 0.62 + 0.62 * pits;

  // The first strokes that found the form still show.
  float guide = abs(b.at.y - uCenter - 0.06 - b.at.x * b.at.x * 0.1);
  guide = min(guide, abs(b.at.x + 0.03 * sin(b.at.y * 3.0)));
  shade = max(shade, cover(guide - 0.004) * 0.34);
  paint = over(ink(mix(uBase, uInk, 0.25), clamp(shade, 0.0, 1.0) * cover(d, 0.006)), paint);

  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float off = (grain(vec2(b.lap * 5.0 + k * 9.0, k)) - 0.5) * 0.075 * (0.35 + k * 0.5);
    float line = abs(b.d + off + 0.006 * k) - 0.0075;
    float weight = (0.95 - 0.3 * k) * (0.45 + 0.75 * grain(vec2(b.lap * 14.0, k + 3.0)));
    paint = over(ink(uInk, cover(line, 0.005) * weight * (0.7 + 0.5 * pits)), paint);
  }

  float loose = abs(length((b.p - vec2(0.02, uCenter - 0.01)) / vec2(1.13, 1.0)) - 1.0) - 0.004;
  float faint = 0.35 * smoothstep(0.35, 0.65, grain(vec2(b.lap * 6.0, 1.0)));
  paint = over(paint, ink(uBase, cover(loose) * faint));
#elif defined(PULP)
  vec2 q = turned(-0.38) * (b.at - vec2(0.0, uCenter));
  float stir = 0.05 * sin(q.x * 3.6 + 1.0) + 0.03 * sin(q.x * 7.0 + q.y * 4.0);
  stir += 0.1 * (fbm(b.at * 3.0) - 0.5);
  float level = (q.y + stir) * 4.4 + 0.2;
  float band = fract(level);
  float id = hash(vec2(floor(level), 7.0));
  vec3 sky = mix(uBase, uTip, smoothstep(0.25, 0.95, id));
  sky = mix(sky, uGlow, step(0.78, id) * 0.8);
  sky = mix(sky, uDeep, step(id, 0.18) * 0.45);
  sky = mix(sky, sky * 0.86, smoothstep(0.75, 1.0, band));

  // Sprayed shadow with its coarse mist.
  float mist = hash(floor(vAt * min(uPx, 170.0))) - 0.5;
  float night = (1.0 - smoothstep(-0.28, 0.42, lit + mist * 0.5));
  vec3 c = mix(sky, uGlow, 0.55 * smoothstep(0.62, 1.0, lit + mist * 0.3));
  c = mix(c, uAccent, night * 0.94);
  vec2 cell = b.at * 11.0;
  vec2 f = fract(cell) - 0.5 - (vec2(hash(floor(cell)), hash(floor(cell) + 9.0)) - 0.5) * 0.7;
  float star = step(0.6, hash(floor(cell) + 3.0));
  float twinkle = 0.6 + 0.4 * sin(uTime * 2.0 + hash(floor(cell)) * 40.0);
  c = mix(c, uFelt, cover((length(f) - 0.09) / 11.0) * star * smoothstep(0.7, 0.98, night) * twinkle);
  float rim = smoothstep(0.62, 1.0, 1.0 - b.n.z) * smoothstep(0.1, 0.8, -dot(b.n.xy, normalize(uLight.xy)));
  c = mix(c, uTip, rim * 0.55);
  paint = ink(c * uDim, cover(b.d));
#endif

  return drawEyes(b, paint);
}

vec4 drawWire() {
  Wire w = wire(vAt);
  vec3 n = wireNormal(w);
  float lit = dot(n, uLight);
  float d = w.d - 0.006;
  float pits = tooth(vAt);

#if defined(WASH)
  d += (fbm(vAt * 9.0) - 0.5) * 0.05;
  float load = 0.62 - lit * 0.3 + (fbm(vAt * 5.0) - 0.5) * 0.9 + (pits - 0.5) * 0.3;
  load += 0.5 * exp(-pow((d + 0.012) / 0.014, 2.0));
  vec3 stain = mix(uPaper, uBase, clamp(load, 0.12, 1.0));
  return over(ink(stain, cover(d, 0.007)), ink(uPaper, cover(d - 0.035, 0.01)));
#elif defined(AQUA)
  vec3 stain = mix(uPaper, uBase, clamp(0.7 - lit * 0.3 + (fbm(vAt * 5.0) - 0.5) * 0.7, 0.15, 1.0));
  return over(ink(uInk, cover(abs(d) - 0.0075) * 0.85), ink(stain, cover(d) * 0.94));
#elif defined(OIL)
  d += (grain(vec2(w.along * 40.0, w.side)) - 0.5) * 0.03;
  float hair = grain(vec2(w.side * 6.0 + 9.0, w.along * 7.0));
  float chunk = floor(w.along / 0.13 + hair * 0.5);
  vec3 c = mix(mix(uDeep, uAccent, 0.4), uBase, smoothstep(-0.4, 0.3, lit + hash(vec2(chunk, 1.0)) * 0.4));
  c = mix(c, uTip, smoothstep(0.5, 0.9, lit));
  return ink(c * (0.8 + 0.45 * hair), cover(d));
#elif defined(SUMI)
  float reach = max(uWire.x, 0.001);
  float t = clamp(w.along / reach, 0.0, 1.0);
  bool drop = uWire.x < uWire.y;
  float press = drop ? 1.0 : mix(1.15, 0.72, t) * (0.8 + 0.4 * grain(vec2(w.along * 9.0, 1.0)));
  d = w.d + uWire.y * (1.0 - press) + (grain(vec2(w.along * 30.0, w.side * 2.0)) - 0.5) * 0.02;
  float hair = grain(vec2(w.side * 5.0 + 9.0, w.along * 16.0));
  float dry = drop ? 1.0 : smoothstep(t * 0.55 - 0.2, t * 0.55, hair);
  bool plain = luma(abs(uBase - uCoat)) < 0.08;
  vec3 c = plain ? uInk : mix(uBase, uPaper, 0.3 * (fbm(vAt * 9.0) - 0.2));
  return over(ink(c, cover(d, 0.006) * dry * 0.96), ink(uPaper, cover(d - 0.03, 0.012) * 0.9));
#elif defined(CRAYON)
  d += (grain(vAt * 13.0 + uBeat) - 0.5) * 0.035;
  float one = hatch(turned(0.72) * vAt, 0.05, 1.3, 2.0);
  vec4 paint = ink(uPaper, cover(d - 0.035));
  paint = over(ink(uBase, cover(d + 0.01) * smoothstep(0.24, 0.5, pits + 0.22 * one)), paint);
  float line = abs(d + 0.004) - 0.018;
  return over(ink(uInk, cover(line, 0.006) * smoothstep(0.2, 0.42, pits + 0.12)), paint);
#elif defined(PENCIL)
  vec4 paint = ink(uPaper, cover(d - 0.02, 0.005));
  float tone = 0.9 * (1.0 - smoothstep(-0.4, 0.75, lit));
  float shade = hatch(turned(-0.85) * vAt, 0.034, tone, 2.0) * 0.8 + 0.12;
  bool plain = luma(abs(uBase - uCoat)) < 0.08;
  float load = clamp(shade * (0.7 + 0.5 * pits), plain ? 0.0 : 0.6, 1.0);
  paint = over(ink(plain ? uInk : uBase, load * cover(d)), paint);
  float line = abs(d + (grain(vec2(w.along * 9.0, w.side)) - 0.5) * 0.014) - 0.0085;
  return over(ink(uInk, cover(line, 0.004) * (0.75 + 0.4 * pits)), paint);
#else
  float mist = hash(floor(vAt * min(uPx, 170.0))) - 0.5;
  vec3 c = mix(uBase, uTip, smoothstep(0.5, 1.0, lit + mist * 0.3));
  c = mix(c, uAccent, (1.0 - smoothstep(-0.5, 0.3, lit + mist * 0.5)) * 0.85);
  return ink(c, cover(d));
#endif
}
`

export { PAINT }
