/**
 * Clay that was pressed into shape by hand. The surface comes from `library/claykit.js` of claymation by
 * Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.
 */

/** Marks per body unit, and how deep they are. */
const MARKS = {
  scale: 2.2,
  depth: 0.12,
} as const

/** The marks that hands leave, and how light falls on them. Colors in here are linear light. */
const THUMBED = `
float clayHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)) * 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

// Smooth noise from -1 to 1.
float clayNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec4 low = vec4(
    clayHash(i),
    clayHash(i + vec3(1.0, 0.0, 0.0)),
    clayHash(i + vec3(0.0, 1.0, 0.0)),
    clayHash(i + vec3(1.0, 1.0, 0.0))
  );
  vec4 high = vec4(
    clayHash(i + vec3(0.0, 0.0, 1.0)),
    clayHash(i + vec3(1.0, 0.0, 1.0)),
    clayHash(i + vec3(0.0, 1.0, 1.0)),
    clayHash(i + vec3(1.0, 1.0, 1.0))
  );
  vec4 q = mix(low, high, f.z);
  return mix(mix(q.x, q.y, f.x), mix(q.z, q.w, f.x), f.y) * 2.0 - 1.0;
}

float clayFbm(vec3 p) {
  return clayNoise(p) * 0.55 + clayNoise(p * 2.03 + 7.1) * 0.28 + clayNoise(p * 4.11 + 3.7) * 0.17;
}

// Each press of a thumb leaves a shallow cup, and the cups meet in soft ridges. Some keep the lines of
// the skin that was dragged over them, and a few keep part of a print. Returns the height, its slope
// and the fine lines.
float dabs(vec3 p, float pixel, out vec3 slope, out float fine) {
  vec3 c = floor(p - 0.5);
  float sum = 0.0;
  float best = 9.0;
  float next = 9.0;
  vec3 id = vec3(0.0);
  vec3 q = vec3(0.0);
  slope = vec3(0.0);
  fine = 0.0;

  for (int i = 0; i < 8; i++) {
    vec3 g = c + vec3(float(i & 1), float((i >> 1) & 1), float(i >> 2));
    vec3 o = vec3(clayHash(g + 3.1), clayHash(g + 31.7), clayHash(g + 57.3)) * 0.6 + 0.2;
    vec3 d = p - g - o;
    float l = dot(d, d);

    // Gone by 0.7, the least distance of a dab that nobody looks at.
    float w = max(0.0, 1.0 - l / 0.49);
    float k = w * w * (0.25 + 1.5 * clayHash(g + 77.1));
    sum += w * k;
    slope -= d * k;

    if (l < best) {
      next = best;
      best = l;
      id = g;
      q = d;
    } else {
      next = min(next, l);
    }
  }

  slope *= -1.5 * 6.0 / 0.49 / 8.0 / (sum + 0.2);

  float middle = smoothstep(0.0, 0.25, next - best);
  float drag = smoothstep(0.35, 0.8, clayHash(id + 17.9));
  bool print = best < 0.2 && pixel * 95.0 / 6.2831 < 0.42 && clayHash(id + 11.3) >= 0.86;

  // Lines finer than about two pixels would shimmer, so they fade out.
  if (pixel * 17.0 < 0.4 && middle > 0.0 && (drag > 0.0 || print)) {
    float a = clayHash(id + 5.1) * 6.2831;
    float b = clayHash(id + 9.7) * 2.0 - 1.0;
    vec3 along = normalize(vec3(cos(a), b * 0.7, sin(a)));
    vec3 over = normalize(cross(along, vec3(0.31, 0.9, 0.17)));
    float far = dot(q, over);
    float near = dot(q, along);
    float lines = clayNoise(vec3(far * 17.0, near * 1.6, id.x + id.y * 3.0 + id.z * 7.0));
    fine += middle * drag * lines * (1.0 - smoothstep(0.12, 0.4, pixel * 17.0)) * 0.03;

    if (print) {
      float whorl = length(vec2(far, near * 0.55 + 0.35)) + 0.03 * clayNoise(p * 4.0);
      float ridges = sin(whorl * 95.0) * (1.0 - smoothstep(0.12, 0.42, pixel * 95.0 / 6.2831));
      ridges *= smoothstep(-0.1, 0.5, clayNoise(p * 2.3 + 8.0)) * (1.0 - smoothstep(0.08, 0.2, best));
      fine += ridges * middle * 0.045;
    }
  }

  return -log(sum + 0.2) / 8.0 * 1.5;
}

struct Marks {
  float height;
  vec3 slope;
  float fine;
};

// Find the marks at a point of the clay. Some places are thumbed and others are smoothed.
Marks thumb(vec3 p) {
  // Off the axes, or a flat side would show the rows that the dabs come in.
  const mat3 turn = mat3(0.73, 0.42, -0.54, -0.61, 0.75, -0.24, 0.31, 0.51, 0.8);
  const vec3 squash = vec3(1.3, 0.85, 1.15);
  float pixel = ${MARKS.scale.toFixed(2)} * 2.0 / uPx;
  vec3 o = turn * (p * ${MARKS.scale.toFixed(2)});
  o += 0.34 * vec3(clayNoise(o * 0.8), clayNoise(o * 0.8 + 9.0), clayNoise(o * 0.8 + 21.0));
  float nick = smoothstep(0.55, 0.8, clayNoise(o * 5.3)) * smoothstep(0.1, 0.5, clayNoise(o * 0.9 + 33.0));
  float worked = smoothstep(-0.55, 0.5, clayNoise(o * 0.55 + 71.0));
  float big = mix(0.25, 1.0, worked);
  float small = 0.22 * mix(1.0, 0.3, worked);
  vec3 s1;
  vec3 s2;
  float f1;
  float f2;
  float h = big * dabs(o * squash, pixel, s1, f1) + small * dabs(o * 2.7 + 5.0, pixel * 2.7, s2, f2);
  Marks m;
  m.height = h;
  m.slope = ((big * squash * s1 + small * 2.7 * s2) * turn) * ${(MARKS.scale * MARKS.depth).toFixed(4)};
  m.fine = (big * f1 + small * f2 - 0.1 * nick) * ${MARKS.depth.toFixed(4)};
  return m;
}

// Lean the normal with the marks. Those on a side that turns away would flash.
vec3 dent(vec3 n, Marks m) {
  vec2 fine = vec2(dFdx(m.fine) / dFdx(vAt.x), dFdy(m.fine) / dFdy(vAt.y));
  vec3 slope = m.slope + vec3(fine, 0.0);
  slope = (slope - n * dot(slope, n)) * smoothstep(0.12, 0.6, n.z);
  return normalize(n - slope / max(1.0, length(slope) / 0.55));
}

vec3 toLight(vec3 c) {
  return pow(c, vec3(2.2));
}

// The tone mapping that Khronos made for products: colors stay what they are up to the brightest ones.
vec3 toScreen(vec3 c) {
  float low = min(c.r, min(c.g, c.b));
  c -= low < 0.08 ? low - 6.25 * low * low : 0.04;
  float peak = max(c.r, max(c.g, c.b));

  if (peak > 0.76) {
    float next = 1.0 - 0.0576 / (peak - 0.52);
    c *= next / peak;
    c = mix(c, vec3(next), 1.0 - 1.0 / (0.15 * (peak - next) + 1.0));
  }

  return pow(max(c, 0.0), vec3(1.0 / 2.2));
}

// Uneven color, traces of other clay that was left on the fingers, and shade in the hollows.
vec3 tint(vec3 c, vec3 p, Marks m) {
  vec3 q = p * ${MARKS.scale.toFixed(2)};
  c *= 1.0 + 0.7 * (0.1 * clayFbm(q * 0.6 + 4.0) - 0.03 * smoothstep(0.3, 0.9, clayNoise(q * 3.0)));
  float on = smoothstep(0.0, 0.5, clayNoise(q * 0.5 + 80.0));
  vec3 way = vec3(
    q.x * 0.5 + clayNoise(q * 0.7) * 0.9,
    q.y * 1.5 + q.x * 0.8 + clayNoise(q * 0.6 + 5.0),
    q.z * 0.5
  );
  float smear = smoothstep(0.42, 0.75, clayNoise(way + 60.0)) * on;
  smear *= 0.2 * (0.6 + 0.4 * clayNoise(q * vec3(9.0, 3.0, 3.0)));
  c = mix(c, mix(vec3(0.95, 0.9, 0.82), c, 0.45), smear);
  return c * (1.0 - 0.126 * (1.0 - smoothstep(-0.9, 1.1, m.height * 6.0 + m.fine * 75.0)));
}

// Light a piece of clay. \`sun\` is the share of the lamp that reaches it, and \`air\` that of the room.
vec3 light(vec3 paint, vec3 n, float rough, float sun, float air) {
  const vec3 lamp = vec3(1.0, 0.9, 0.81) * 2.9 / 3.1416;
  const vec3 sky = vec3(1.0, 0.95, 0.9) * 1.2 / 3.1416;
  const vec3 table = vec3(0.87, 0.62, 0.47) * 1.2 / 3.1416;

  // Light goes a little way into clay and comes out with its color, so the shadow has a warm edge.
  vec3 deep = 0.05 + 0.3 * paint;
  float slope = dot(n, uLight);
  vec3 soaked = clamp((slope + deep) / (1.0 + deep), 0.0, 1.0) * sun;
  vec3 room = mix(table, sky, 0.5 - 0.5 * n.y) * air;
  vec3 c = paint * (soaked * lamp + room);

  float facing = clamp(n.z, 0.0, 1.0);
  float direct = max(slope, 0.0) * sun;
  float a = rough * rough;
  float half_ = max(dot(n, normalize(uLight + vec3(0.0, 0.0, 1.0))), 0.0);
  float spread = half_ * half_ * (a * a - 1.0) + 1.0;
  float shine = a * a / (spread * spread) * 0.012 * smoothstep(0.0, 0.3, facing);
  c += lamp * direct * shine;

  // A soft bloom where the surface turns away, as on wax.
  float edge = 1.0 - facing;
  c += mix(paint, vec3(1.0), 0.55) * (direct * lamp + room * 0.6) * edge * edge * edge * 0.2;
  float bright = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(bright), c, 1.0 + 0.3 * (1.0 - smoothstep(0.02, 0.55, bright))), 0.0);
  return c + 0.1 * paint * paint * edge * edge * (0.4 + bright);
}

// Height of the front in body units.
float front(vec2 at) {
  float y = lookUp(at).y;
  return y * y * THICKNESS;
}

// How much of the lamp and of the room reaches a place between raised parts.
vec2 reach(vec2 at, vec3 n) {
  float z = front(at);
  float sun = 1.0;
  float air = 0.0;

#ifdef DOODLE
  vec3 way = uLight;

  for (int i = 1; i <= 10; i++) {
    float far = 0.62 * pow(float(i) / 10.0, 1.6);
    float above = front(at + way.xy * far) - z - way.z * far - 0.012;
    sun = min(sun, 1.0 - smoothstep(0.0, 0.18 * far + 0.02, above));
  }

  for (int i = 0; i < 10; i++) {
    float a = float(i) * 2.39996;
    float far = 0.03 + 0.017 * float(i);
    vec2 way = vec2(cos(a), sin(a)) * far;
    float flat_ = z - dot(n.xy, way) / max(n.z, 0.35);
    air += clamp((front(at + way) - flat_) / far, 0.0, 1.0);
  }
#endif

  return vec2(sun, 1.0 - 0.09 * air);
}
`

export { THUMBED }
