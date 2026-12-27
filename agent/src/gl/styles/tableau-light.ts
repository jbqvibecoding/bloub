/** A foggy harbor in slabs of oil paint. Only lamps are warm. */
const HARBOR = `
const vec3 RUST = vec3(0.69, 0.259, 0.188);

// One slab from a palette knife, in its own coordinates. It starts sharp and breaks off at its end.
float knife(vec2 d, float order, vec2 size, out float thick) {
  float hair = 0.62 * grain(vec2(d.y * 8.0 + order * 70.0, d.x * 0.7 + 3.0));
  hair += 0.38 * grain(vec2(d.y * 21.0, d.x * 2.0 + order * 40.0));
  float end = size.x * (1.0 - 0.75 * smoothstep(0.35, 0.75, hair));
  float bank = smoothstep(size.y * 0.62, size.y, abs(d.y));
  thick = (hair - 0.5) * 0.55 - bank * sign(d.y) * 0.9 + 0.5 * smoothstep(-0.8, -1.0, d.x / size.x);
  float edge = min(min(d.x + size.x, end - d.x), size.y - abs(d.y) + 0.05 * (hair - 0.5));
  return edge;
}

// Whether a slab cannot reach a point, whatever its hairs do.
bool missed(vec2 d, vec2 size, float scale) {
  vec2 far = abs(d) - size - vec2(0.0, 0.03);
  return max(far.x, far.y) * scale * uPx > 0.6;
}

// The colors of the place. Houses stand on the left, masts are lost in the fog on the right.
vec3 view(vec2 v) {
  float low = smoothstep(-1.7, 0.4, v.y);
  vec3 c = mix(uAccent * 0.94, uPaper, 0.5 + 0.42 * low);
  c = mix(c, uPaper, 0.4 * smoothstep(0.9, 0.0, length(v - vec2(0.75, -0.55))));

  // Far houses are hardly darker than the air.
  float roof = -0.62 + 0.16 * step(0.9, v.x) - 0.2 * step(1.15, v.x);
  c = v.x > 0.62 && v.y > roof ? mix(uAccent, uPaper, 0.42) : c;

  if (v.x < -0.62 - 0.12 * (v.y + 1.0) && v.y > -1.12 + 0.3 * abs(v.x + 1.05)) {
    // A wall of brick, darker toward the ground.
    c = mix(RUST * 0.92, uInk, 0.18 + 0.5 * smoothstep(-0.5, 0.6, v.y));
    c = hash(floor(v * 7.0) + 3.0) > 0.7 ? mix(uAccent, uInk, 0.35) : c;
  }

  if (v.y > 0.42) {
    // Wet stones, with the sky in them.
    float wet = grain(v * vec2(2.2, 5.0) + 6.0);
    c = mix(uInk, uAccent, 0.18 + 0.75 * smoothstep(0.4, 0.75, wet));
    c = mix(c, uPaper, 0.35 * smoothstep(0.66, 0.85, wet));
  }

  return c;
}

// Lit windows and lamps, as a place and half of a size.
vec4 lamp(int i) {
  if (i == 0) {
    return vec4(-1.16, -0.72, 0.075, 0.1);
  }

  if (i == 1) {
    return vec4(-1.2, -0.28, 0.07, 0.1);
  }

  if (i == 2) {
    return vec4(-0.93, -0.8, 0.045, 0.08);
  }

  return i == 3 ? vec4(1.24, -0.18, 0.04, 0.05) : vec4(1.0, -0.36, 0.03, 0.04);
}

vec4 drawBack() {
  vec4 paint = vec4(0.0);

  for (int layer = 0; layer < 2; layer++) {
    float size = layer == 0 ? 0.36 : 0.19;
    float seed = float(layer) * 31.0 + 4.0;
    vec2 cell = floor(vAt / size);

    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 id = cell + vec2(float(i), float(j));
        float order = hash(id + seed);
        vec2 at = (id + 0.5 + 0.7 * (vec2(hash(id + seed + 3.0), hash(id.yx + seed + 9.0)) - 0.5)) * size;

        // Most slabs are too far away to matter, and slabs are expensive.
        if (length(vAt - at) > 1.13 * size + 1.0 / uPx) {
          continue;
        }

        // The painter never reached the corners.
        vec2 r = abs(at - vec2(0.0, -0.38)) / vec2(1.4, 1.4);
        float far = pow(dot(r * r * r, r * r * r), 0.1667) + 0.24 * (order - 0.5);

        if (far > 0.97 || (layer == 1 && order > (at.y > 0.5 ? 0.95 : 0.6))) {
          continue;
        }

        // Knives follow the walls, the water and the stones. They never cross the edge of the picture.
        bool ground = at.y > 0.42;
        float lean = ground ? (order > 0.5 ? 0.46 : -0.46) * smoothstep(0.98, 0.7, at.y) : at.x < -0.6 ? 1.5 : 0.12;
        lean += (ground ? 0.35 : 0.7) * (hash(id + seed + 5.0) - 0.5);
        vec2 along = abs(vec2(cos(lean), sin(lean)));
        vec2 room = 1.49 - abs(at - vec2(0.0, -0.4)) - (along * 0.98 + along.yx * 0.53) * size;

        if (min(room.x, room.y) < 0.0) {
          continue;
        }

        vec2 d = turned(-lean) * (vAt - at) / size;

        if (missed(d, vec2(0.98, 0.5), size)) {
          continue;
        }

        float thick;
        float edge = knife(d, order, vec2(0.98, 0.5), thick);
        float alpha = cover(-edge * size);
        vec3 c = view(at) * (0.9 + 0.2 * order) * (1.0 + 0.13 * thick);
        paint = over(ink(c, alpha), paint);
      }
    }
  }

  // Joints between the stones run in two directions, as seen from above.
  vec2 g = vec2(vAt.x * 0.5 + vAt.y, vAt.x * 0.5 - vAt.y) / 0.17;
  float joint = min(abs(fract(g.x) - 0.5), abs(fract(g.y) - 0.5)) * 0.17;
  float worn = smoothstep(0.35, 0.6, grain(vAt * 9.0));
  paint.rgb = mix(paint.rgb, uInk * paint.a * 0.8, cover(joint - 0.006, 0.007) * worn * smoothstep(0.42, 0.5, vAt.y) * 0.8);

  // Lamps, and what the puddles make of them.
  for (int i = 0; i < 5; i++) {
    vec4 l = lamp(i);
    float shine = 0.9 + 0.1 * sin(uTime * (1.3 + float(i) * 0.4) + float(i) * 2.0);
    vec2 q = turned(0.08 * float(i) - 0.12) * (vAt - l.xy);
    float rough = 0.02 * (grain(vAt * 24.0) - 0.5);
    float pane = box(q, l.zw, 0.0) + rough;
    vec3 c = mix(uGlow, vec3(1.0, 0.93, 0.76), step(q.y + 0.3 * q.x, -0.02) * 0.45) * shine;
    paint = over(ink(uInk, cover(pane - 0.022) * 0.75), paint);
    paint = over(ink(c, cover(pane)), paint);
    paint = over(ink(uInk, cover(max(abs(q.x + 0.01) - 0.007, pane)) * step(0.045, l.z)), paint);
    vec2 p = vAt - vec2(l.x + 0.02 * sin(vAt.y * 40.0 + uTime * 0.8), 0.78);
    float bits = step(0.42, grain(vec2(floor(p.y / 0.045) * 3.1, float(i) * 7.0)));
    float streak = max(abs(p.x) - l.z * (0.7 + 0.8 * hash(vec2(floor(p.y / 0.045), float(i)))), abs(p.y) - 0.2) + rough;
    paint = over(ink(uGlow * 0.92, cover(streak) * bits * paint.a * 0.9), paint);
  }

  return paint;
}

// The color of the figure at one place, in steps.
vec3 tint(vec2 at, vec4 form, float order) {
  vec3 n = vec3(form.zw, sqrt(max(0.0, 1.0 - dot(form.zw, form.zw))));
  float light = dot(n, normalize(vec3(-0.55, -0.62, 0.55))) + 0.34 * (order - 0.5);
  vec3 c = light > 0.93 ? mix(uBase, uPaper, 0.85) : light > 0.72 ? mix(uBase, uPaper, 0.42) : uBase;
  c = light < 0.36 ? mix(uBase, uInk, 0.42) : c;
  c = light < 0.02 ? uInk : c;

  // One cheek and a part of the back are rust. Nobody would call it a natural color.
  float patchy = fbm(at * 1.9 + 11.0) + 0.24 * smoothstep(0.1, 0.8, at.x) - 0.2 * smoothstep(0.35, 0.0, abs(at.y - uFace.x));
  return patchy > 0.63 && light < 0.8 ? mix(RUST, uInk, light < 0.2 ? 0.45 : 0.08) : c;
}

vec4 paintBody(Body b, float lit) {
  vec3 c = mix(uBase, uInk, 0.5);
  float thick = 0.0;

  for (int layer = 0; layer < 2; layer++) {
    float size = layer == 0 ? 0.32 : 0.17;
    float seed = float(layer) * 17.0 + 2.0;
    vec2 cell = floor(b.at / size);

    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 id = cell + vec2(float(i), float(j));
        float order = hash(id + seed);

        if (layer == 1 && order > 0.62) {
          continue;
        }

        vec2 at = (id + 0.5 + 0.7 * (vec2(hash(id + seed + 3.0), hash(id.yx + seed + 9.0)) - 0.5)) * size;

        if (length(b.at - at) > 1.13 * size + 1.0 / uPx) {
          continue;
        }

        vec4 form = lookUp(at);
        float a = atan(form.w, form.z + 1e-4) + 1.5708 + 1.1 * (hash(id + 5.0) - 0.5);
        vec2 d = turned(-a) * (b.at - at) / size;

        if (missed(d, vec2(0.95, 0.5), size)) {
          continue;
        }

        float height;
        float edge = knife(d, order, vec2(0.95, 0.5), height);
        float alpha = cover(-edge * size);
        c = mix(c, tint(at, form, hash(id + seed + 8.0)) * (0.92 + 0.16 * order), alpha);
        thick = mix(thick, height, alpha);
      }
    }
  }

  c *= 1.0 + 0.15 * thick;
  float ragged = b.skin + 0.05 * (grain(vec2(b.lap * 38.0, 2.0)) - 0.5) + 0.016 * (grain(b.p * 36.0) - 0.5);

  // Tar on the side of the shade, laid on in one pull.
  float dark = smoothstep(-0.1, 0.7, dot(b.n.xy, vec2(0.6, 0.65)));
  c = mix(c, uInk * 0.86, cover(-ragged - 0.034 - 0.034 * dark, 0.008) * (0.82 + 0.18 * dark));
  return ink(clamp(c, 0.0, 1.0), cover(ragged));
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // Two windows with a light behind them. One is larger, and neither is straight.
  float grown = e.side < 0.0 ? -0.024 : 0.006;
  float rough = 0.022 * (grain(e.q * 17.0 + e.side * 3.0) - 0.5);
  float d = e.d + grown + rough;
  vec2 u = e.q / max(e.extent, vec2(0.02));
  float hair = grain(vec2(e.q.x * 9.0 + e.side, e.q.y * 60.0));
  under = over(ink(uInk * 0.8, cover(d - 0.05 * rimmed(e) - 0.02 * grain(e.q * 9.0), 0.008)) * e.alpha, under);
  vec3 c = mix(uFelt, uGlow, step(0.05, u.y * 0.7 - u.x * 0.4 * e.side + 0.5 * (hair - 0.5)));
  c = mix(c, vec3(1.0, 0.95, 0.82), step(0.62, -u.y - 0.5 * u.x + 0.6 * (hair - 0.5)) * opened(e));
  float bars = min(abs(e.q.x - 0.012 * e.side), abs(e.q.y + 0.03 + 0.1 * e.side * e.q.x)) - 0.007;
  c = mix(c, uInk, cover(bars + 0.3 * rough) * opened(e) * 0.9 * detail(0.035));
  return over(ink(c, cover(d)) * e.alpha, under);
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  float hair = grain(vec2(w.along * 8.0, w.side * 3.0 + 7.0)) * 0.6 + grain(vec2(w.along * 4.0, w.side * 9.0)) * 0.4;
  float d = w.d + 0.02 * (hair - 0.5);
  vec3 c = mix(mix(uBase, uInk, 0.45), uBase, step(-0.05, lit + 0.5 * (hair - 0.5)));
  c = mix(c, mix(uBase, vec3(1.0, 0.96, 0.86), 0.55), step(0.72, lit + 0.4 * (hair - 0.5)));
  c *= 0.93 + 0.14 * hair;
  return over(ink(c, cover(d)), ink(uInk * 0.85, cover(d - 0.026 - 0.014 * hair, 0.008)));
}

vec4 drawShadow(vec2 q) {
  float r = length(q) + 0.5 * (grain(vec2(vAt.x * 4.0, vAt.y * 30.0)) - 0.5);
  return ink(uInk * 0.8, cover(r - 0.76, 0.03)) * 1.7;
}
`

/** A smooth black figure on a pier. Everything behind it is lost in the fog. */
const FOGBOUND = `
// Grain of a film. It changes with every picture.
float film(vec2 v) {
  vec2 cell = floor(v * min(uPx, 190.0));
  return hash(cell + 17.0 * uBeat) - 0.5;
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  under.rgb += uFelt * 0.34 * exp(-max(e.far, 0.0) * 17.0) * e.alpha * under.a;
  return over(ink(uFelt, cover(e.d, 0.007)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  // A silhouette shows nothing of what is inside it.
  vec3 c = uChosen > 0.5 ? uBase * 0.3 : uInk;
  return ink(c + 0.012 * film(vAt), cover(b.skin, 0.006));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  return ink(uBase, cover(w.d + 0.004, 0.006));
}

// An old waterwheel, larger than anything else. It turns very slowly.
float wheel(vec2 q) {
  float r = length(q);
  float a = atan(q.y, q.x) + uTime * 0.045;
  float d = min(abs(r - 1.02) - 0.03, abs(r - 0.8) - 0.022);
  float spoke = (fract(a / TAU * 8.0) - 0.5) / 8.0 * TAU * r;
  d = min(d, max(abs(spoke) - 0.024, r - 1.0));
  float bucket = (fract(a / TAU * 24.0) - 0.5) / 24.0 * TAU * r;
  d = min(d, max(abs(bucket - 0.35 * (r - 0.91)) - 0.018, abs(r - 0.94) - 0.15));
  return min(d, r - 0.11);
}

// A dead tree: a leaning trunk and a few bare branches.
float deadTree(vec2 q, float seed) {
  float bend = 0.05 * sin(q.y * 2.6 + seed) + 0.018 * sin(q.y * 9.0 + seed * 3.0);
  float d = abs(q.x - bend) - 0.028 - 0.035 * smoothstep(-0.4, 1.0, q.y);

  for (int i = 0; i < 5; i++) {
    float k = float(i);
    float y = 0.15 - 0.34 * k + 0.1 * hash(vec2(k, seed));
    float side = mod(k + seed, 2.0) < 1.0 ? -1.0 : 1.0;
    vec2 a = vec2(0.05 * sin(y * 2.6 + seed), y);
    vec2 tip = a + vec2(side * (0.36 - 0.05 * k), -0.24 - 0.08 * hash(vec2(k, seed + 4.0)));
    vec2 way = tip - a;
    float t = clamp(dot(q - a, way) / dot(way, way), 0.0, 1.0);
    d = min(d, length(q - a - way * t + vec2(0.0, 0.07 * sin(t * 3.1))) - 0.02 * (1.0 - 0.8 * t));
  }

  return d;
}

vec4 drawBack() {
  vec2 v = vAt - vec2(0.0, -0.38);
  vec2 q = abs(v) / vec2(1.43, 1.43);
  float frame = pow(dot(q * q * q, q * q * q), 0.1667);

  if (frame > 1.03) {
    return vec4(0.0);
  }

  // The sky is brightest behind the figure. Layers get darker and sharper as they come closer.
  float drift = fbm(vAt * vec2(1.1, 2.4) + vec2(uTime * 0.03, 0.0));
  float light = 1.0 - smoothstep(0.1, 1.75, length((vAt - vec2(0.1, -0.85)) * vec2(0.85, 0.95)));
  float g = mix(luma(uAccent) * 0.92, luma(uPaper) * 1.02, light) + 0.07 * (drift - 0.5);
  float air = 0.5 + 0.8 * drift;
  float wood = cover(wheel(vAt - vec2(-0.46, -0.56)), 0.022);
  g = mix(g, g * 0.56, wood * clamp(0.82 + 0.2 * vAt.y + 0.3 * drift, 0.0, 1.0));
  float hill = vAt.y - 0.3 - 0.12 * sin(vAt.x * 2.2 + 1.0) - 0.05 * sin(vAt.x * 7.0);
  g = mix(g, luma(uAccent) * 0.95, cover(-hill, 0.09) * 0.6);
  g = mix(g, luma(uAccent) * 0.8, cover(deadTree(vAt - vec2(0.98, 0.0), 1.0), 0.02) * 0.8);
  g = mix(g, luma(uGlow) * 1.1, cover(deadTree((vAt - vec2(-1.27, 0.12)) * 1.02, 4.0), 0.011) * 0.92);

  // Reeds stand in the water in front of the trees.
  float x = vAt.x + 0.03 * sin(uTime * 0.7 + vAt.x * 5.0) * (0.9 - vAt.y);
  float stem = abs(fract(x * 15.0) - 0.5) / 15.0;
  float tall = 0.62 - 0.5 * hash(vec2(floor(x * 15.0), 2.0)) * smoothstep(0.55, 1.25, abs(x));
  float reed = max(stem - 0.0065, tall - vAt.y);
  reed = min(reed, length(vec2(stem, (vAt.y - tall - 0.05) * 0.3)) - 0.013);
  g = mix(g, luma(uGlow) * 0.95, cover(reed, 0.006) * smoothstep(0.5, 0.75, abs(x)) * 0.95);

  // Mist rolls over all of it, and the corners stay dark.
  g = mix(g, luma(uPaper) * 0.82, 0.62 * smoothstep(0.35, 0.95, vAt.y) * smoothstep(0.38, 0.68, air * 0.62));
  g *= 1.0 - 0.66 * smoothstep(0.55, 1.0, frame);
  g += 0.085 * film(vAt) * (0.4 + g);
  g = max(g, 0.12);
  vec4 paint = vec4(vec3(g), 1.0);

  // The pier is as black as the figure on it.
  float board = floor((vAt.x + 3.0) / 0.21);
  float sag = 0.012 * (hash(vec2(board, 1.0)) - 0.5);
  float pier = max(abs(vAt.y - 0.978 - sag) - 0.024, abs(vAt.x) - 1.34);
  float post = max(abs(abs(abs(vAt.x) - 0.82) - 0.34) - 0.036, 0.97 - vAt.y);
  float rail = max(abs(abs(vAt.x) - 1.17) - 0.03, max(0.6 + 0.12 * step(0.0, vAt.x) - vAt.y, vAt.y - 1.0));
  paint = over(ink(uInk, cover(min(min(pier, post), rail), 0.006)), paint);

  // The film burns out toward its edge.
  float edge = frame + 0.05 * (grain(vAt * 11.0) - 0.5) + 0.05 * film(vAt);
  return paint * (1.0 - smoothstep(0.93, 1.0, edge));
}

vec4 drawShadow(vec2 q) {
  return vec4(0.0);
}
`

/** A dark room of huge things that lean. The small figure in it has a yellow scarf. */
const ATTIC = `
float quad(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) {
  return max(max(beyond(p, a, b), beyond(p, b, c)), max(beyond(p, c, d), beyond(p, d, a)));
}

vec2 findLamp() {
  return mix(vec2(0.2, uTop - 0.35), uPom.xy, uPom.w);
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // Pale, like a screen without a picture.
  under.rgb = mix(under.rgb, uInk * under.a, 0.85 * smoothstep(0.1, 0.0, e.far) * e.alpha);
  under.rgb += uFelt * 0.2 * exp(-max(e.far, 0.0) * 15.0) * e.alpha * under.a;
  under = over(ink(uInk * 0.7, cover(e.d - 0.022 * rimmed(e), 0.01)) * e.alpha, under);
  float snow = hash(floor(e.q * 90.0) + uBeat * 3.0) - 0.5;
  vec3 c = uFelt * (0.97 + 0.1 * snow * detail(0.03) - 0.16 * smoothstep(0.0, 1.2, e.q.y / max(e.extent.y, 0.02)));
  return over(ink(min(c, 1.0), cover(e.d, 0.005)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  vec2 lamp = findLamp();
  float key = dot(b.n, normalize(vec3(lamp - b.at, 0.6)));
  float cold = smoothstep(0.35, 1.0, b.n.x) * smoothstep(-0.9, 0.2, -b.n.y);

  // Coarse cloth with a seam down the side.
  vec2 w = wrapped(b) * 62.0;
  float weave = (sin(w.x) * sin(w.y) * 0.5 + 0.5) * detail(0.075);
  float worn = fbm(q * 3.1 + 2.0);
  vec3 c = uBase * (0.78 + 0.34 * worn) * (1.0 - 0.24 * weave);
  float seam = b.at.x + 0.62 - 0.1 * b.at.y * b.at.y;
  float stitch = max(abs(seam) - 0.045, abs(fract(b.at.y / 0.085) - 0.5) * 0.085 - 0.01);
  c = mix(c, uInk, 0.75 * cover(stitch, 0.006) + 0.5 * line(seam, 0.008));

  // The scarf goes around under the face, and one end hangs down.
  q.y -= 0.7 * max(gaze().y, 0.0);
  float sag = 0.43 - 0.11 * q.x * q.x + 0.02 * sin(q.x * 5.0 + 1.0);
  float wide = 0.105 + 0.02 * sin(q.x * 3.0);
  float band = abs(q.y - sag) - wide;
  vec2 t = turned(-0.14 - 0.03 * sin(uTime * 1.1)) * (q - vec2(0.4, 0.64));
  float tail = box(t, vec2(0.105, 0.19), 0.03);
  float tassels = max(tail - 0.045, abs(fract(t.x / 0.042) - 0.5) * 0.042 - 0.012);
  float knot = ellipse(q - vec2(0.38, 0.42), vec2(0.13, 0.12));
  float hang = min(tail, max(tassels, -t.y));
  float scarf = min(min(band, hang), knot);
  c = mix(c, uInk * 0.6, 0.75 * smoothstep(0.075, 0.0, min(band, min(hang, knot)) - 0.03 * b.n.y));
  bool below = band > 0.0 && knot > 0.0;
  float wrap = q.y - sag - 0.022 - 0.05 * sin(q.x * 2.3 - 0.4);
  float rib = below ? sin(t.y * 78.0) : sin((q.x + 0.35 * (q.y - sag)) * 74.0);
  float fold = below ? 1.0 - 0.35 * smoothstep(0.02, 0.1, abs(t.x)) : 1.0 - 0.4 * smoothstep(0.02, wide, q.y - sag);
  vec3 wool = uGlow * (0.9 + 0.13 * rib * detail(0.06)) * fold;
  wool *= below ? 1.0 : 1.0 - 0.45 * smoothstep(0.045, 0.0, wrap) * step(0.0, wrap);
  wool = knot < 0.0 ? uGlow * (1.04 + 1.6 * min(knot + 0.05, 0.0) - 0.5 * smoothstep(-0.02, 0.0, knot)) : wool;

  // The lamp reaches the head. The rest stays in the dark, but for a cold edge.
  vec2 way = lamp - b.at;
  float level = 0.26 + 0.86 * smoothstep(-0.55, 0.85, key) / (1.0 + 0.25 * dot(way, way));
  c *= level * 1.18;
  c = mix(c, uPaper, 0.34 * smoothstep(0.8, 1.05, key) * smoothstep(0.8, 0.2, length(way)));
  c += uCoat * 0.55 * cold * smoothstep(0.75, 0.25, b.z);

  // Nothing else in the room is as bright as the wool.
  c = mix(c, wool * mix(level, 1.0, 0.85), cover(scarf, 0.006));
  c *= mix(0.4, 1.0, smoothstep(0.0, 0.3, b.z));
  return ink(clamp(c, 0.0, 1.0), cover(b.skin, 0.005));
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  bool rod = uWire.x > uWire.y;
  float shine = rod ? 0.0 : uMark.w;
  vec3 c = mix(uBase * 0.4, uBase, smoothstep(-0.5, 0.5, lit));
  c = mix(c, mix(uBase, vec3(1.0), 0.5), smoothstep(0.6, 0.95, lit) * 0.8);
  vec4 paint = over(ink(c, cover(w.d)), ink(uInk * 0.8, cover(w.d - 0.02)));

  if (shine > 0.5) {
    // A bulb in the room gives the only warm light.
    float r = length(w.n);
    c = mix(mix(uBase, vec3(1.0), 0.72), uBase, smoothstep(0.2, 1.0, r));
    paint = over(ink(c, cover(w.d)), ink(uInk * 0.8, cover(w.d - 0.018)));
    paint = over(paint, ink(uBase, 0.4 * exp(-max(w.d, 0.0) * 10.0) * smoothstep(0.36, 0.1, w.d)));
  }

  return paint;
}

// Old wood with a grain along y.
vec3 plank(vec2 q, float light) {
  float fiber = grain(vec2(q.x * 34.0 + 1.5 * grain(q * 2.0), q.y * 2.2));
  vec3 c = mix(uInk, uAccent, clamp(0.5 + 0.9 * light, 0.0, 1.6)) * (0.76 + 0.42 * fiber);
  return c * (1.0 - 0.4 * step(0.87, grain(vec2(q.x * 60.0, q.y * 5.0))));
}

vec4 drawBack() {
  // The room was cut open, and its walls are not straight either.
  vec2 v = vAt;
  float rough = 0.014 * (grain(v * 9.0) - 0.5);
  float cutout = quad(v, vec2(-1.4, -1.78), vec2(1.27, -1.69), vec2(1.41, 1.03), vec2(-1.27, 1.045)) + rough;

  if (cutout > 0.02) {
    return vec4(0.0);
  }

  vec2 lamp = findLamp();
  float inner = cutout + 0.06;
  float damp = fbm(v * vec2(2.0, 1.2) + 5.0);
  float stripe = abs(fract((v.x - 0.05 * v.y) / 0.17) - 0.5) * 2.0;
  vec3 c = mix(uInk, uAccent, 0.42 + 0.7 * damp) * (0.84 + 0.16 * smoothstep(0.3, 0.6, stripe));
  c *= 1.0 - 0.5 * smoothstep(0.55, 0.9, grain(vec2(v.x * 7.0, v.y * 0.8))) * smoothstep(-1.0, 0.8, v.y);

  // A door that nobody of this size could open. Cold light comes through its gap.
  vec2 g = v - vec2(0.72 + 0.07 * (v.y + 0.3), -0.34);
  float gap = max(abs(g.x - 0.485 - 0.035 * g.y) - 0.022 - 0.018 * (g.y + 1.0), abs(g.y) - 1.2);
  float door = box(g, vec2(0.46, 1.2), 0.01);
  c = mix(c, uInk * 0.55, cover(box(g - vec2(0.02, -0.02), vec2(0.55, 1.28), 0.02)));
  vec3 leaf = plank(g, 0.28 + 0.25 * smoothstep(0.1, 0.46, g.x));
  vec2 h = vec2(g.x, abs(g.y + 0.02) - 0.56);
  float panel = box(h, vec2(0.3, 0.42), 0.02);
  leaf *= 1.0 - 0.42 * cover(abs(panel) - 0.018, 0.006);
  leaf += uCoat * 0.2 * cover(abs(panel + 0.03 + 0.012 * sign(h.x)) - 0.006, 0.005) * step(0.0, h.x + h.y);
  c = mix(c, leaf, cover(door));
  float knob = length(g - vec2(0.38, 0.0)) - 0.052;
  c = mix(c, uInk * 0.6, cover(knob - 0.014, 0.01));
  c = mix(c, mix(uAccent, uCoat, smoothstep(0.03, -0.05, knob + 0.4 * (g.y - 0.01))), cover(knob));
  float flicker = 0.93 + 0.07 * sin(uTime * 7.0) * sin(uTime * 3.1);
  float ray = exp(-max(gap, 0.0) * 9.0) * smoothstep(1.35, 0.9, abs(g.y));
  c += uCoat * ray * 0.6 * flicker;
  c = mix(c, mix(uCoat, uPaper, 0.75), cover(gap, 0.008));

  // The floor, and a chair whose seat is far above.
  float low = v.y - 0.86 - 0.02 * v.x;
  vec2 f = vec2(v.x / (1.0 + 1.4 * low), low);
  vec3 board = plank(vec2(f.x * 0.6, low * 9.0).yx * vec2(0.2, 1.0) + f.x, 0.4 + 0.5 * smoothstep(0.7, 1.2, v.x));
  board *= 1.0 - 0.6 * cover(abs(fract(f.x / 0.24) - 0.5) * 0.24 - 0.006, 0.004);
  board += uCoat * 0.5 * flicker * smoothstep(0.45, 0.0, abs(v.x - 1.2 + 0.6 * low)) * smoothstep(0.0, 0.05, low);
  c = mix(c, board, cover(-low));
  c *= 1.0 - 0.5 * smoothstep(0.06, 0.0, abs(low)) * step(low, 0.0);

  for (int i = 0; i < 2; i++) {
    float k = float(i);
    float x = v.x - (i == 0 ? -0.86 : -1.2) + (i == 0 ? -0.05 : 0.075) * (v.y + 0.3);
    float wide = (i == 0 ? 0.05 : 0.085) + 0.018 * sin(v.y * 7.0 + k) * step(0.5, k) + 0.02 * smoothstep(0.4, -1.4, v.y);
    float leg = max(abs(x) - wide, v.y - (i == 0 ? 0.88 : 0.97));
    float across = x / wide;
    vec3 wood = plank(vec2(x, v.y), (i == 0 ? -0.1 : 0.12) + 0.55 * smoothstep(-0.2, 1.0, across));
    wood = blend(wood, uGlow, 0.24 * smoothstep(0.2, 1.0, across) * smoothstep(1.4, 0.4, length(v - lamp)), 0.2);
    c = mix(c, uInk * 0.5, cover(leg - 0.03, 0.02) * 0.6);
    c = mix(c, wood, cover(leg));
  }

  vec2 s = turned(0.07) * (v - vec2(-1.0, -1.5));
  float seat = box(s, vec2(0.62, 0.1), 0.03);
  c = mix(c, uInk * 0.4, cover(box(s - vec2(0.0, 0.07), vec2(0.6, 0.1), 0.03), 0.04) * 0.7);
  c = mix(c, plank(s.yx, 0.1 + 0.5 * smoothstep(-0.02, 0.1, s.y)), cover(seat));

  // The lamp is weak, and the corners are black.
  c = blend(c, uGlow * 0.55, 0.42 * exp(-2.6 * length(v - lamp)) * uPom.w, 0.4);
  float far = length((v - vec2(0.05, -0.3)) / vec2(1.45, 1.5));
  c *= 1.0 - 0.72 * smoothstep(0.5, 1.12, far);
  c = mix(c, uInk * (0.75 + 0.5 * grain(v * 22.0)), cover(-inner));
  c = mix(c, uAccent * 1.15, 0.8 * cover(abs(inner - 0.052) - 0.006, 0.004));
  return ink(clamp(c, 0.0, 1.0), cover(cutout));
}

vec4 drawShadow(vec2 q) {
  float d = clamp(1.0 - length(q), 0.0, 1.0);
  return vec4(uInk * 0.35, 1.0) * d * (2.0 - d) * 1.6;
}
`

/** A round ship with wide stripes, on the cover of an old book about space. */
const STARSHIP = `
// Speckles of an airbrush. They stay where they are.
float speckle(vec2 v) {
  return hash(floor(v * min(uPx, 170.0)) + 5.0) - 0.5;
}

// A color with more light in it. Warm ones turn to cream, and cold ones to white.
vec3 pale(vec3 c, float t) {
  return mix(c, mix(vec3(1.0), uPaper, step(c.b, c.r)), t);
}

// One color with its light and its shade. Speckles break the borders between them.
vec3 sprayed(vec3 c, float light, float noise) {
  float t = light + 0.5 * noise;
  c = mix(c * 0.4, c, smoothstep(-0.2, 0.32, t));
  return mix(c, pale(c, 0.66), smoothstep(0.66, 1.02, t));
}

// The dark window of the cockpit. It follows the eyes a little.
float visor(vec2 q) {
  vec2 size = vec2(0.66 * mix(1.0, uFace.y, 0.8), 0.34);
  vec2 g = q - 0.55 * gaze();
  return box(g + vec2(0.0, 0.1 * g.x * g.x), size, 0.27);
}

vec4 paintEye(Body b, Eye e, vec4 under) {
  // Lights on the board of the ship.
  float glass = visor(b.at - vec2(0.0, uFace.x));
  under.rgb *= 1.0 + 1.1 * exp(-max(e.far, 0.0) * 13.0) * e.alpha * cover(glass);
  vec2 u = e.q / max(e.extent, vec2(0.02));
  vec3 c = mix(uFelt, uFeltShade, 0.75 * smoothstep(-0.2, 1.1, u.y + 0.5 * speckle(vAt)));
  return over(ink(c, cover(e.d - 0.004)) * e.alpha, under);
}

vec4 paintBody(Body b, float lit) {
  vec2 q = b.at - vec2(0.0, uFace.x);
  float noise = speckle(b.at);
  float light = dot(b.n, normalize(vec3(-0.52, -0.62, 0.6)));

  // Large fields of color, with thin pale lines between them.
  float bow = 0.13 * b.at.x * b.at.x;
  float cap = b.at.y + bow * 0.7 - uTop - 0.3;
  float belt = abs(q.y + bow - 0.6) - 0.115;
  vec3 local = uBase;
  local = cap < 0.0 ? uAccent : local;
  local = belt < 0.0 ? uGlow : local;
  local = q.y + bow > 0.78 ? uInk * 1.5 : local;
  float slant = q.x * 0.8 + q.y;
  float stripes = max(abs(mod(slant, 0.12) - 0.06) - 0.031, max(abs(slant - 0.66) - 0.18, max(q.y + bow - 0.45, -0.42 - q.y)));
  local = stripes < 0.0 && q.x > 0.0 ? uAccent : local;
  vec3 c = sprayed(local, light, noise);
  float thin = min(abs(cap) - 0.02, min(abs(belt) - 0.014, abs(q.y + bow - 0.78) - 0.006));
  c = mix(c, sprayed(uPaper, light - 0.1, noise), cover(thin));

  // Joints of the hull and a row of portholes on the belt.
  float joint = min(abs(abs(b.at.x) - 0.5 - 0.1 * b.at.y) - 0.004, abs(q.y + bow + 0.5) - 0.004);
  c = mix(c, c * 0.62, cover(joint, 0.004) * step(0.0, belt) * step(0.0, visor(q)));
  vec2 p = vec2((fract(b.at.x / 0.27) - 0.5) * 0.27, q.y + bow - 0.6);
  float port = length(p) - 0.062;
  c = blend(c, uInk, cover(port), 0.5);
  c = mix(c, mix(uPaper, uBase, 0.45 * step(0.0, p.y + 0.4 * p.x)), cover(port + 0.02));

  // A window with a pale frame.
  float glass = visor(q);
  c = mix(c, uInk * 0.8, cover(glass - 0.07, 0.012) * 0.5);
  c = mix(c, sprayed(uPaper, dot(b.n, normalize(vec3(-0.4, -0.8, 0.4))) - 0.1 + 6.0 * (glass - 0.02), noise), cover(glass - 0.045));
  vec2 g = q - 0.55 * gaze();
  float shine = max(abs(g.x + 0.62 * g.y + 0.42) - 0.045, glass + 0.045);
  vec3 dark = uInk * mix(0.72, 1.7, smoothstep(0.1, -0.5, g.y + 0.2 * noise));
  dark = mix(dark, uGlow * 0.72, 0.9 * cover(shine));
  c = mix(c, dark, cover(glass));

  // Haze lights the far side.
  float edge = smoothstep(0.55, 0.1, b.z) * smoothstep(0.1, 0.8, b.n.x) + 0.3 * noise;
  c = blend(c, pale(uGlow, 0.35), 0.75 * smoothstep(0.35, 0.75, edge), 0.3);
  return ink(clamp(c, 0.0, 1.0), cover(b.skin));
}

// Round feet carry the ship.
vec4 drawFront(vec4 under) {
  vec2 p = undeform(vAt);
  float side = p.x < 0.0 ? -1.0 : 1.0;
  float reach = abs(rim(vec2(0.0, 0.74), vec2(side, 0.0)).x);
  vec2 q = vec2(p.x * side - reach + 0.1, p.y);
  float noise = speckle(vAt);
  float strut = max(abs(q.x - 0.45 * (q.y - 0.8)) - 0.045, abs(q.y - 0.8) - 0.13);
  float pad = max(ellipse(q - vec2(0.1, 0.945), vec2(0.17, 0.085)), p.y - 0.975);
  vec4 paint = over(ink(sprayed(uGlow, 0.35 - q.x * 3.0, noise), cover(strut)), under);
  return over(ink(sprayed(uAccent, 0.62 - 9.0 * (q.y - 0.9) - 1.2 * (q.x - 0.1), noise), cover(pad)), paint);
}

vec4 paintWire(Wire w, vec3 n, float lit) {
  float noise = speckle(vAt);
  vec3 c = sprayed(uBase, lit + 0.1, noise);
  return lay(c, cover(w.d), ink(uInk, cover(w.d - 0.026)));
}

// A plant like a ball on a stick. Those far away take on the color of the mist.
vec4 plant(vec4 under, vec2 at, float size, float mist, float noise) {
  vec2 q = vAt - at;
  float sway = 0.03 * sin(uTime * 0.7 + at.x * 9.0);
  float stem = max(abs(q.x - sway * smoothstep(0.6, 0.0, q.y)) - size * 0.13, max(-q.y, vAt.y - 0.95));
  q.x -= sway;
  float ball = length(q) - size;
  float light = dot(q / size, vec2(-0.55, -0.65)) + 0.1;
  vec3 local = mist > 0.0 ? pale(uGlow * 0.86, mist) : uAccent;
  vec3 band = mist > 0.0 ? pale(uGlow, mist + 0.25) : uCoat;
  under = over(ink(local * 0.62, cover(stem)), under);
  under = over(ink(sprayed(local, light, noise), cover(ball)), under);
  float ring = ellipse(q - vec2(0.0, 0.25 * size), vec2(1.3, 0.24) * size);
  float shown = cover(abs(ring) - size * 0.05) * step(0.15 * size, q.y);
  return over(ink(sprayed(band, light + 0.2, noise), shown), under);
}

// Where a plant grows, its size, and how far it stands in the mist.
vec4 growing(int i) {
  if (i == 0) {
    return vec4(-1.3, 0.3, 0.075, 0.32);
  }

  if (i == 1) {
    return vec4(1.29, 0.16, 0.09, 0.22);
  }

  if (i == 2) {
    return vec4(-1.03, 0.42, 0.06, 0.12);
  }

  if (i == 3) {
    return vec4(1.08, 0.48, 0.065, 0.0);
  }

  return i == 4 ? vec4(-1.2, 0.62, 0.11, 0.0) : vec4(1.25, 0.66, 0.1, 0.0);
}

vec4 drawBack() {
  vec2 middle = vec2(0.02, -0.52);
  vec2 q = vAt - middle;
  float noise = speckle(vAt);
  float size = 1.13;

  // The ring is a flat disk. A part of it lies behind the planet.
  vec2 r = turned(0.27) * q;
  float far = length(r / vec2(1.44, 0.4));
  float lane = (far - 0.8) / 0.2;
  vec3 band = lane < 0.22 ? uCoat : lane < 0.3 ? uInk : lane < 0.62 ? uPaper : lane < 0.7 ? uInk : uAccent;
  vec3 disk = sprayed(band, 0.45 + 0.35 * r.x, noise);
  float shown = cover(max(ellipse(r, vec2(1.44, 0.4)), -ellipse(r, vec2(1.152, 0.32))));
  float depth = sqrt(max(1.0 - dot(q, q) / (size * size), 0.0));
  float light = dot(vec3(q / size, depth), normalize(vec3(-0.55, -0.5, 0.62)));
  vec4 paint = ink(disk, shown * step(r.y, 0.0));

  // Storms run around the planet in wide belts.
  float turn = r.y / max(0.35 + 0.65 * depth, 0.2) + 0.05 * sin(r.x * 5.0 + uTime * 0.05) + 0.1 * fbm(vec2(r.x * 1.6 - uTime * 0.02, r.y * 5.0));
  float belt = sin(turn * 11.0);
  vec3 c = pale(uGlow, 0.36 * smoothstep(0.15, 0.6, belt));
  c = mix(c, uGlow * 0.7, smoothstep(-0.3, -0.8, belt));
  float spot = ellipse(r - vec2(-0.5, -0.36), vec2(0.17, 0.085));
  c = mix(c, uAccent, cover(spot, 0.01));
  c = mix(c, uPaper, cover(abs(spot - 0.014) - 0.008));
  c = sprayed(c, light, noise);
  c *= 1.0 - 0.45 * smoothstep(0.1, 0.0, abs(far - 0.98)) * step(r.y, 0.0) * step(length(q), size);
  paint = over(ink(c, cover(length(q) - size)), paint);
  paint = over(ink(disk, shown * step(0.0, r.y)), paint);

  // A small moon.
  vec2 m = vAt - vec2(-1.14, -1.36);
  paint = over(ink(sprayed(uCoat, dot(m / 0.17, vec2(-0.6, -0.6)) + 0.2, noise), cover(length(m) - 0.17)), paint);

  // Colored mist lies over the ground and swallows whatever stands far away.
  float cloud = 0.1 * grain(vec2(vAt.x * 3.0 + uTime * 0.05, 2.0)) + 0.04 * sin(vAt.x * 7.0);
  float mist = smoothstep(-0.12, 0.5, vAt.y - cloud + 0.16 * noise) * smoothstep(1.46, 1.2, abs(vAt.x) + 0.24 * noise);
  paint = over(ink(pale(uGlow, 0.42 - 0.3 * smoothstep(0.4, 0.9, vAt.y)), mist * step(vAt.y, 1.0)), paint);

  for (int i = 0; i < 6; i++) {
    paint = plant(paint, growing(i).xy, growing(i).z, growing(i).w, noise);
  }

  float hill = 0.88 - vAt.y + 0.03 * sin(vAt.x * 4.0 + 1.0) + 0.012 * sin(vAt.x * 13.0);
  float ground = max(max(hill, vAt.y - 1.0 + 0.06 * pow(abs(vAt.x) / 1.4, 4.0)), abs(vAt.x) - 1.4);
  c = sprayed(uAccent, 0.5 + 2.6 * hill + 0.2 * sin(vAt.x * 3.0), noise);
  return over(ink(c, cover(ground)), paint);
}

vec4 drawShadow(vec2 q) {
  // It falls on the red ground, so it is a darker red.
  float d = 1.0 - length(q) + 0.35 * speckle(vAt);
  return ink(uAccent * 0.3, smoothstep(0.1, 0.5, d) * cover(vAt.y - 0.985)) * 1.5;
}
`

export { ATTIC, FOGBOUND, HARBOR, STARSHIP }
