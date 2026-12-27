import { BODY, NOISE } from '../shaders.js'

/** What a drawn sprite can ask for. */
const SPRITE_INPUTS = `
uniform float uTop;
uniform float uTime;
uniform float uBeat;
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uRim;
uniform vec3 uAccent;
uniform vec3 uGlow;
uniform vec4 uPom;
uniform vec4 uMark; // color of the pom-pom, and 1 while it is only an ornament
${NOISE}
mat2 turned(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, s, -s, c);
}
`

/**
 * Surfaces that are drawn cell by cell instead of being photographed. \`drawSkin\` picks the color of a
 * cell from its place on the body, its height toward the viewer and the light that it gets.
 */
const SKINS = `
#if defined(SWIRL)
#define SKIN
uniform vec3 uInk;
uniform vec3 uPaper;
${SPRITE_INPUTS}
// Ribbons of paint that turn around the face.
vec3 drawSkin(ivec2 cell, vec2 v, vec2 at, float height, float lit) {
  vec2 q = at - vec2(0.0, uCenter - 0.02);
  q += 0.1 * sin(q.yx * 4.3 + vec2(uTime * 0.5, 2.0 - uTime * 0.4));
  q += 0.05 * sin(q.yx * 9.1 + vec2(1.0 - uTime * 0.7, uTime * 0.6));
  float far = length(q);
  float arms = atan(q.y, q.x) / 3.14159265 + 1.35 * log(0.3 + far) - uTime * 0.06;
  float band = fract(arms);
  vec3 c = band < 0.2 ? uDeep : uBase;

  // A sheet of foil flashes while light passes over it.
  float foil = fract((at.x - at.y) * 0.32 - uTime * 0.09);
  bool shine = foil > 0.86 && foil < 0.95;

  if (far > 0.36) {
    c = band > 0.62 ? mix(uBase, uTip, 0.5) : c;
    c = band > 0.7 ? uDeep : c;
    c = band > 0.76 ? (mod(floor(arms), 2.0) < 0.5 ? uAccent : uGlow) : c;
  }

  c = shine ? min(c * 1.35 + 0.05, 1.0) : c;
  return lit < 0.0 ? c * 0.66 : lit > 0.93 ? mix(c, uPaper, 0.3) : c;
}
#elif defined(SUMMIT)
#define SKIN
uniform vec3 uInk;
uniform vec3 uPaper;
${SPRITE_INPUTS}
// Upper edge of a cliff. Ledges are level, and the rock between them drops at once. The second
// cliff is the tallest, because the face needs a calm wall.
float ledge(float x, float k) {
  float rock = grain(vec2(x * 3.1 + k * 7.3, k)) * 0.7 + grain(vec2(x * 7.7 + k * 3.1, k + 9.0)) * 0.3;
  float level = k < 0.5 ? uTop + 0.3 : k < 1.5 ? uTop + 0.62 : uCenter + 0.18 + 0.3 * k - 0.24;
  return level + 0.12 * x * (mod(k, 2.0) * 2.0 - 1.0) - floor(rock * 5.0) * 0.08;
}

// Cliffs of one cold color. The closer ones are darker, and snow lies on each ledge.
vec3 drawSkin(ivec2 cell, vec2 v, vec2 at, float height, float lit) {
  float unit = uCellSize / uPx;
  vec3 c = uPaper;

  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float top = ledge(at.x, k);
    float below = (at.y - top) / unit;

    if (below < 0.0) {
      break;
    }

    float snow = 1.0 + floor(hash(vec2(floor(at.x / unit * 0.5), k)) * 2.4);
    vec3 rock = i == 0 ? mix(uBase, uTip, 0.62) : i == 1 ? uBase : i == 2 ? mix(uDeep, uBase, 0.55) : uDeep;
    float crack = hash(vec2(floor(at.x / unit / 3.0), floor(below / 2.0) + k * 31.0));
    vec3 dark = i == 0 ? mix(uBase, uTip, 0.3) : i == 1 ? mix(uDeep, uBase, 0.7) : mix(uInk, uDeep, 0.75);
    c = below < snow ? uPaper : crack > 0.86 ? dark : rock;
    c = below >= snow && below < snow + 1.0 ? dark : c;
  }

  // Flakes pass in front of the rock.
  float fall = floor(uTime * 9.0);
  ivec2 p = cell + ivec2(int(fall), int(fall));
  bool flake = hash(vec2(p / 9)) > 0.72 && p.x % 9 == int(hash(vec2(p / 9) + 5.0) * 8.0) && p.y % 9 == 4;
  c = flake ? uPaper : c;
  return lit < -0.12 && c == uPaper ? mix(uBase, uPaper, 0.6) : c;
}
#elif defined(DUNGEON)
#define SKIN
uniform vec3 uInk;
uniform vec3 uPaper;
${SPRITE_INPUTS}
// Nearly black, with a red cloth around it. Neighboring cells are at most one shade apart.
vec3 drawSkin(ivec2 cell, vec2 v, vec2 at, float height, float lit) {
  float unit = uCellSize / uPx;
  float shade = clamp(floor((lit + 0.3) * 3.2 + bayer(cell) * 0.35), 0.0, 3.0);
  vec3 c = shade < 0.5 ? uInk : shade < 1.5 ? uDeep : shade < 2.5 ? uBase : mix(uBase, uTip, 0.3);

  // The light of the window catches the edge that faces it.
  c = lit > 0.55 && height < 0.52 ? mix(uBase, uTip, 0.6) : c;

  float top = uCenter + 0.32 + 0.1 * at.x - 0.05 * cos(at.x * 3.0);
  float hem = top + 0.27 + 0.05 * hash(vec2(floor(at.x / unit / 3.0), 2.0));
  float fold = sin(at.x * 9.0 + (at.y - top) * 7.0 + sin(at.x * 3.0) * 1.4);

  if (at.y > top - 1.5 * unit && at.y < hem + 1.5 * unit) {
    float light = lit * 0.8 + fold * 0.34;
    c = light < -0.02 ? uAccent * 0.5 : light < 0.5 ? uAccent * 0.78 : uAccent;
    c = at.y < top || at.y > hem ? uInk : c;
  }

  return c;
}
#elif defined(LAMPLIGHT)
#define SKIN
uniform vec3 uInk;
uniform vec3 uPaper;
${SPRITE_INPUTS}
// Old sheets of tin. The lamp lights only what is close to it, and dusk colors the rest.
vec3 drawSkin(ivec2 cell, vec2 v, vec2 at, float height, float lit) {
  float unit = uCellSize / uPx;
  vec2 q = vec2(asin(clamp(at.x / 1.1, -1.0, 1.0)), at.y - uCenter);

  // Sheets of different sizes lie over each other. Some of them are flat patches.
  float row = floor(q.y / 0.56 + 0.45);
  float across = q.x + row * 0.27;
  float column = floor(across / 0.72);
  vec2 size = vec2(0.72, 0.56);
  vec2 inside = vec2(across - column * size.x, q.y - (row - 0.45) * size.y);
  float kind = hash(vec2(column + 7.0, row + 3.0));
  bool mended = kind > 0.62;
  float wave = mended ? 0.0 : cos(across / 0.18 * 6.2831853);
  float tone = lit + wave * 0.3 + (kind - 0.5) * 0.24;

  // A pipe runs around the lower half.
  float pipe = (q.y - 0.5 - 0.04 * sin(at.x * 2.0)) / 0.08;
  bool tube = abs(pipe) < 1.0;

  if (tube) {
    tone = lit + (pipe < -0.15 ? 0.8 : pipe > 0.5 ? -0.9 : 0.3);
    wave = pipe < -0.15 ? 0.9 : 0.0;
  }

  // The antenna is the lamp of the street.
  vec2 lamp = mix(vec2(0.35, uTop - 0.3), uPom.xy, uPom.w);
  float away = length((v - lamp) * vec2(1.0, 0.9)) + bayer(cell) * 0.08;
  bool seam = !tube && (inside.x < unit * 1.05 || inside.y < unit * 1.05);
  vec2 corner = min(inside, size - inside);
  bool rivet = mended && !tube && abs(corner.x - 0.09) < unit * 0.55 && abs(corner.y - 0.09) < unit * 0.55;

  if (away < 1.3) {
    vec3 c = tone > 0.2 ? mix(uBase, uTip, 0.4) : tone > -0.25 ? uBase : mix(uDeep, uBase, 0.6);
    c = (wave > 0.6 || rivet) && tone + 0.6 - away * 0.5 > 0.45 ? uGlow : c;
    return seam ? mix(uDeep, uBase, 0.35) : c;
  }

  vec3 c = tone > -0.55 ? uAccent : mix(uAccent, uInk, 0.55);
  c = tone > 0.75 ? mix(uDeep, uBase, 0.55) : tone > 0.1 ? mix(uDeep, uAccent, 0.62) : c;
  return seam ? mix(uAccent, uInk, 0.7) : rivet ? mix(uAccent, uPaper, 0.35) : c;
}
#elif defined(VIDEOTAPE)
#define SKIN
uniform vec3 uInk;
uniform vec3 uPaper;
uniform float uChosen;
${SPRITE_INPUTS}
// Light covers the violet of a dark cell, or both would mix to a third color.
vec3 neon(vec3 light, float strength) {
  return mix(uInk * 0.7, light, strength);
}

// Color exists only where light falls: pink through blinds from the left, blue from a tube on the
// right, and violet where they mix. Everything else is nearly black.
vec3 drawSkin(ivec2 cell, vec2 v, vec2 at, float height, float lit) {
  float unit = uCellSize / uPx;
  vec4 form = lookUp(at);
  vec3 n = vec3(form.zw, sqrt(max(0.0, 1.0 - dot(form.zw, form.zw))));
  float pink = dot(n, normalize(vec3(-0.94, -0.2, 0.26)));
  float blue = dot(n, normalize(vec3(0.96, -0.16, 0.06)));

  if (blue > 0.7) {
    return blue > 0.93 ? uGlow : neon(uGlow, blue > 0.8 ? 0.66 : 0.4);
  }

  // The slats leave stripes that bend with the body.
  float row = floor((at.y + 0.16 * at.x * at.x) / unit + 0.5);
  bool open = mod(row, 4.0) < 2.5;

  if (open && pink > 0.55) {
    return pink > 0.87 ? uAccent : neon(uAccent, pink > 0.72 ? 0.63 : 0.34);
  }

  // The crown gets a little of both, and so does the edge near the floor. Any coat is dark here.
  vec3 coat = uChosen > 0.5 ? uBase * 0.36 : uBase;
  float crown = -n.y - 0.35 * abs(n.x);
  bool edge = form.x > -1.3 * unit;
  return crown > 0.62 ? mix(coat, uPaper, crown > 0.8 ? 0.9 : 0.5) : edge ? mix(coat, uPaper, 0.55) : coat;
}
#elif defined(LOGBOOK)
#define SKIN
uniform vec3 uInk;
uniform vec3 uPaper;
${SPRITE_INPUTS}
uniform vec4 uFace;
// A cask of dark staves between two ropes. Returns how light a cell is. Only a narrow band next to
// the lit side is neither black nor white, so few cells need a pattern of dots.
vec3 drawSkin(ivec2 cell, vec2 v, vec2 at, float height, float lit) {
  float unit = uCellSize / uPx;
  float light = dot(lookUp(at).zw, normalize(vec2(0.8, -0.6)));
  float level = light > 0.8 ? 1.0 : light > 0.69 ? 0.5 : 0.0;

  // The ropes bend around the body, and their strands lean.
  float bend = 0.07 * at.x * at.x;
  float upper = floor((at.y - bend - uFace.x + 0.47) / unit + 0.5);
  float lower = floor((at.y + bend - uFace.x - 0.55) / unit + 0.5);
  float rope = abs(upper) < abs(lower) ? upper : lower;
  float thick = max(floor(0.055 / unit + 0.5), 1.0);

  if (abs(rope) < thick + 1.5) {
    float count = thick * 2.0 + 2.0;
    float strand = mod(floor(at.x / unit + 0.5) + rope, count);
    return vec3(abs(rope) > thick + 0.5 || strand < 1.5 && thick > 1.5 ? 0.0 : 1.0);
  }

  // Staves follow the bulge of the body. A single wide one holds the face.
  float bulge = sqrt(max(1.0 - pow((at.y - uCenter) / 1.5, 2.0), 0.1)) * 1.12;
  float turn = asin(clamp(abs(at.x) / bulge, 0.0, 1.0));
  float own = abs(rope) == abs(upper) && upper < 0.0 || abs(rope) == abs(lower) && lower > 0.0 ? 0.0 : 0.5;
  float first = own > 0.0 ? 0.62 * uFace.y : 0.135;
  float pitch = max(0.27, 8.0 * unit);
  float away = turn < first ? first - turn : abs(fract((turn - first) / pitch + 0.5) - 0.5) * pitch;
  bool line = away * cos(turn) * bulge < 0.62 * unit && turn > 0.05;
  return vec3(line ? 1.0 - step(0.75, level) : level);
}
#elif defined(BOKEH)
#define SKIN
uniform vec3 uInk;
uniform vec3 uPaper;
uniform vec4 uFace;
${SPRITE_INPUTS}
// A hooded traveler in few large pixels. The lantern on the antenna lights the side that faces it.
vec3 drawSkin(ivec2 cell, vec2 v, vec2 at, float height, float lit) {
  float unit = uCellSize / uPx;
  vec4 form = lookUp(at);
  vec3 n = vec3(form.zw, sqrt(max(0.0, 1.0 - dot(form.zw, form.zw))));

  // The cloak opens around the face and hangs in folds below it.
  vec2 q = at - vec2(0.0, uFace.x - 0.02);
  float face = length(q / vec2(0.62 * uFace.y, 0.36)) - 1.0;

  if (face < 0.0) {
    return face > -0.2 && q.y < 0.08 ? mix(uAccent, uInk, 0.42) : mix(uInk, uAccent, 0.2);
  }

  float fold = sin(at.x * 11.0 + 1.6 * sin(at.y * 3.0)) * smoothstep(0.1, 0.5, q.y);
  float tone = dot(n, normalize(vec3(0.55, -0.6, 0.58))) + 0.22 * fold;
  vec3 dark = mix(uDeep, uBase, 0.32);
  vec3 c = tone > 0.86 ? mix(uBase, uTip, 0.5) : tone > 0.4 ? uBase : tone > 0.02 ? dark : mix(dark, uInk, 0.6);

  // Its hem is brown leather with one row of stitches.
  float hem = floor((0.96 - at.y - 0.1 * at.x * at.x) / unit);

  if (hem < 4.0) {
    c = tone > 0.4 ? uAccent : mix(uAccent, uInk, 0.45);
    c = hem > 1.5 && hem < 2.5 && mod(floor(at.x / unit), 3.0) < 1.5 ? mix(uAccent, uGlow, 0.7) : c;
    c = hem > 2.5 ? uInk : c;
  }

  // Warm light catches the edge that looks toward the lantern.
  vec2 lamp = mix(vec2(0.35, uTop - 0.3), uPom.xy, uPom.w);
  vec2 way = lamp - v;
  float warm = dot(normalize(form.zw + 1e-4), normalize(way)) * pow(1.0 - height, 1.4) - 0.3 * length(way);
  warm += bayer(cell) * 0.07;
  return warm > 0.2 ? mix(uGlow, uPaper, 0.35) : warm > 0.04 ? uGlow : warm > -0.05 ? mix(uAccent, uGlow, 0.4) : c;
}
#endif
`

/**
 * What stands behind the character on the same grid of cells. \`v\` is the middle of a cell in view
 * space.
 */
const SCENERY = `
#if defined(SWIRL)
#define SCENERY
uniform vec2 uOrigin;
uniform float uCellSize;
${BODY}${SPRITE_INPUTS}
// A flame above the pom-pom. Its tips jump from one picture to the next.
float flame(vec2 v, float size) {
  vec2 q = (v - uPom.xy) / uPom.z;
  float up = -q.y;
  float reach = (3.6 + 0.9 * hash(vec2(uBeat, 5.0))) * size;
  float t = clamp(up / reach, 0.0, 1.0);
  q.x -= (grain(vec2(up * 0.7 - uBeat * 0.8, 3.0)) - 0.5) * t * 2.2;
  return up < 0.0 ? length(q) - 1.6 * size : max(abs(q.x) - 1.6 * size * (1.0 - t) * (1.0 + 0.9 * t), up - reach);
}

vec4 drawScenery(ivec2 cell, vec2 v) {
  if (uMark.w * uPom.w < 0.6) {
    return vec4(0.0);
  }

  float size = uCellSize / uPx;
  float here = flame(v, 1.0);

  if (here < 0.0) {
    return vec4(flame(v, 0.62) < 0.0 ? uPaper : uMark.rgb, 1.0);
  }

  float beside = min(flame(v + vec2(size, 0.0), 1.0), flame(v - vec2(size, 0.0), 1.0));
  beside = min(beside, min(flame(v + vec2(0.0, size), 1.0), flame(v - vec2(0.0, size), 1.0)));
  return beside < 0.0 ? vec4(uInk, 1.0) : vec4(0.0);
}
#elif defined(SUMMIT)
#define SCENERY
uniform vec2 uOrigin;
uniform float uCellSize;
${BODY}${SPRITE_INPUTS}
// Clouds with a level lower side. Returns 1 below their bright edge and 2 on it.
float cloud(vec2 v, vec2 middle, float size, float unit) {
  vec2 q = (v - middle) / size;
  float d = min(length(q) - 0.5, length(q - vec2(0.55, 0.16)) - 0.36);
  d = min(d, length(q + vec2(0.55, -0.14)) - 0.38);
  d = max(d, q.y - 0.32);
  return d > 0.0 ? 0.0 : d > -1.3 * unit / size && q.y < 0.2 ? 2.0 : 1.0;
}

vec4 drawScenery(ivec2 cell, vec2 v) {
  float unit = uCellSize / uPx;

  // A flag on a pole shows where the wind blows.
  vec2 q = (v - vec2(-0.96, uTop - 0.3)) / unit;
  float wave = floor(sin(q.x * 0.55 - uBeat * 1.1) * min(q.x * 0.16, 1.1) + 0.5);

  if (q.x > 0.5 && q.x < 9.5 && q.y - wave > 0.0 && q.y - wave < 6.0 - q.x * 0.25) {
    return vec4(q.y - wave > 4.0 ? uGlow * 0.72 : uGlow, 1.0);
  }

  if (abs(q.x) < 0.5 && q.y > -1.0 && v.y < uCenter) {
    return vec4(uInk, 1.0);
  }

  // Lines of wind, all in one direction.
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float t = fract(uTime * (0.16 + 0.05 * hash(vec2(k, 1.0))) + hash(vec2(k, 2.0)));
    vec2 start = vec2(-1.9 + t * 3.8, -1.05 + k * 0.52);
    float row = floor((v.y - start.y) / unit + 0.5);
    float along = v.x - start.x;

    if (row == 0.0 && along > 0.0 && along < 0.34 + 0.2 * hash(vec2(k, 3.0))) {
      return vec4(mix(uBase, uPaper, 0.45), 1.0);
    }
  }

  float left = cloud(v, vec2(-1.04 + 0.03 * sin(uTime * 0.3), 0.1), 0.4, unit);
  float right = cloud(v, vec2(1.0 - 0.03 * sin(uTime * 0.24), -0.36), 0.42, unit);
  float found = max(left, right);
  return found > 1.5 ? vec4(mix(uAccent, uPaper, 0.6), 1.0) : found > 0.5 ? vec4(uAccent, 1.0) : vec4(0.0);
}
#elif defined(DUNGEON)
#define SCENERY
uniform vec2 uOrigin;
uniform float uCellSize;
${BODY}${SPRITE_INPUTS}
// The loose end of the cloth. It hangs in the wind behind the body.
float tail(vec2 v) {
  vec2 q = v - vec2(-0.72, uCenter + 0.36);
  float along = -q.x;
  float swing = 0.09 * sin(along * 6.0 - uTime * 3.2) * clamp(along * 1.6, 0.0, 1.0) - along * 0.34;
  float width = 0.13 - along * 0.05;
  float torn = 0.72 + 0.05 * sin(q.y * 60.0);
  return max(abs(q.y - swing) - width, max(-along, along - torn));
}

vec4 drawScenery(ivec2 cell, vec2 v) {
  float unit = uCellSize / uPx;
  float cloth = tail(v);

  if (cloth < 0.0) {
    vec2 q = v - vec2(-0.72, uCenter + 0.36);
    float fold = sin(-q.x * 13.0 - uTime * 3.2 + q.y * 9.0);
    return vec4(uAccent * (fold < -0.3 ? 0.5 : fold < 0.5 ? 0.78 : 1.0), 1.0);
  }

  if (cloth < unit * 1.05) {
    return vec4(uInk, 1.0);
  }

  // A ledge of dark stone in front of everything else.
  float under = (v.y - 0.955) / unit;
  float stone = 1.12 + 0.1 * hash(vec2(floor(under), 4.0)) - 0.07 * max(under, 0.0);

  if (under > 0.0 && under < 4.0 && abs(v.x) < stone) {
    return vec4(uInk, 1.0);
  }

  // A beam from a high window, and mist that it lights in steps.
  vec2 q = v - vec2(0.0, uCenter - 0.12);
  float across = dot(q, vec2(0.62, -0.78)) + bayer(cell) * 0.03;
  float along = dot(q, vec2(0.78, 0.62));
  float beam = abs(across - 0.12) < 0.42 + along * 0.05 && along < 0.9 ? 1.0 : 0.0;
  float drift = (grain(v * 2.2 + vec2(uTime * 0.12, 0.0)) - 0.5) * 0.24;
  float far = length(q / vec2(1.42, 1.3)) + drift + bayer(cell) * 0.12;
  float mist = far < 0.72 ? 0.85 : far < 0.86 ? 0.6 : far < 0.97 ? 0.3 : 0.0;
  mist *= step(v.y, 0.955);
  vec3 c = beam > 0.5 && far < 0.97 ? uPaper : uGlow;
  return vec4(c, 1.0) * mist;
}
#elif defined(LAMPLIGHT)
#define SCENERY
uniform vec2 uOrigin;
uniform float uCellSize;
${BODY}${SPRITE_INPUTS}
// The last blue of the day. Nothing but the sky has it.
const vec3 SKY = vec3(0.141, 0.765, 0.984);

vec4 drawScenery(ivec2 cell, vec2 v) {
  float unit = uCellSize / uPx;

  // The light of the lamp lies on the ground.
  vec2 pool = (v - vec2(0.12, 0.98)) / vec2(1.34, 0.12);

  if (length(pool) + bayer(cell) * 0.22 < 1.0) {
    return vec4(uGlow, 1.0) * 0.62;
  }

  if (v.y > 0.96) {
    return vec4(0.0);
  }

  // Sheds on both sides, and the sky behind their roofs.
  float side = v.x < 0.0 ? 0.0 : 1.0;
  float beyond = abs(v.x) - 0.7;
  float house = max(floor(beyond / 0.36), 0.0);
  float inside = beyond - house * 0.36;
  float roof = (house < 0.5 ? 0.12 : 0.42) + side * (house < 0.5 ? 0.2 : -0.22);
  roof += (inside - 0.18) * (house + side < 0.5 || house + side > 1.5 ? 0.45 : -0.4);

  if (beyond < -0.4 || beyond > 0.7) {
    return vec4(0.0);
  }

  if (v.y > roof) {
    vec2 window = abs(vec2(inside - 0.2, v.y - roof - 0.26));
    bool lamp = house > 0.5 && window.x < 0.055 && window.y < 0.075;
    vec3 wall = fract(inside / unit * 0.25) < 0.3 ? mix(uAccent, uInk, 0.3) : uAccent;
    return vec4(lamp ? uGlow : v.y - roof < unit * 1.5 ? mix(uAccent, uPaper, 0.25) : wall, 1.0);
  }

  float sky = (roof - v.y) / 0.26 + bayer(cell) * 0.7 + max(beyond - 0.4, 0.0);
  return sky < 0.5 ? vec4(SKY, 1.0) : vec4(0.0);
}
#elif defined(VIDEOTAPE)
#define SCENERY
uniform vec2 uOrigin;
uniform float uCellSize;
${BODY}${SPRITE_INPUTS}
// Light covers the violet of a dark cell, or both would mix to a third color.
vec3 neon(vec3 light, float strength) {
  return mix(uInk * 0.7, light, strength);
}

// A room from the side, with a window on the left and a tube of light on the right.
vec4 drawScenery(ivec2 cell, vec2 v) {
  float unit = uCellSize / uPx;
  float floorLine = 0.79;
  vec3 wall = uInk * 1.85;
  vec2 q = abs(v - vec2(0.0, -0.2)) / vec2(1.45, 1.25);
  float far = pow(dot(q * q, q * q), 0.25) + bayer(cell) * 0.09;

  if (far > 0.96) {
    return vec4(0.0);
  }

  // The floor mirrors both lights in broken rows.
  if (v.y > floorLine) {
    float row = floor((v.y - floorLine) / unit);
    float shift = 0.08 * (hash(vec2(row, 3.0)) - 0.5);
    float wide = 0.34 - 0.05 * row;
    vec3 c = abs(v.x + 0.98 + shift) < wide ? neon(uAccent, 0.6) : uInk;
    c = abs(v.x - 1.1 + shift) < wide * 0.5 ? neon(uGlow, 0.6) : c;
    return vec4(row < 0.5 ? mix(wall, uPaper, 0.3) : c, 1.0);
  }

  // The window: slats before the glow of a sign.
  vec2 w = v - vec2(-1.02, -0.42);
  vec2 inside = vec2(0.33, 0.5) - abs(w);

  if (min(inside.x, inside.y) > 0.0) {
    float slat = mod(floor(w.y / unit), 4.0);
    return vec4(slat < 2.0 ? (w.y > 0.2 ? uAccent : mix(uAccent, vec3(1.0), 0.22)) : neon(uAccent, 0.32), 1.0);
  }

  if (min(inside.x, inside.y) > -2.0 * unit) {
    return vec4(neon(uAccent, 0.2), 1.0);
  }

  // The tube, with a dark clip at each end.
  vec2 t = v - vec2(1.12, -0.16);

  if (abs(t.x) < unit * 1.1 && abs(t.y) < 0.62) {
    return vec4(abs(t.y) > 0.55 ? uInk : abs(t.x) < unit * 0.55 ? mix(uGlow, vec3(1.0), 0.5) : uGlow, 1.0);
  }

  // Light on the wall falls off in steps.
  float pink = length(vec2(max(abs(w.x) - 0.3, 0.0), max(abs(w.y) - 0.46, 0.0))) + bayer(cell) * 0.1;
  float blue = length(vec2(t.x, max(abs(t.y) - 0.55, 0.0))) + bayer(cell) * 0.1;
  vec3 c = wall;
  c = pink < 0.2 ? neon(uAccent, 0.32) : pink < 0.42 ? mix(wall, uPaper, 0.22) : c;
  c = blue < 0.3 ? neon(uGlow, blue < 0.14 ? 0.44 : 0.24) : c;
  return vec4(c, 1.0);
}
#elif defined(LOGBOOK)
#define SCENERY
uniform vec2 uOrigin;
uniform float uCellSize;
${BODY}${SPRITE_INPUTS}
// The deck of a ship at night, as an engraving with ragged sides. Every cell is black or white.
vec4 drawScenery(ivec2 cell, vec2 v) {
  float unit = uCellSize / uPx;
  float row = floor(v.y / unit);
  float side = abs(v.x);

  // The sky consists of level lines that end at different places.
  float tall = (v.y + 0.12) / 1.2;
  float wide = 1.47 * pow(max(1.0 - pow(abs(tall), 6.0), 0.0), 0.35);
  wide -= 0.17 * hash(vec2(row, v.x < 0.0 ? 1.0 : 2.0)) * (mod(row, 2.0) + 0.3);

  if (side > wide) {
    return vec4(0.0);
  }

  vec4 black = vec4(uInk, 1.0);
  vec4 white = vec4(uPaper, 1.0);

  // Planks of the deck run toward the horizon.
  float deck = 0.68;

  if (v.y > deck) {
    float board = 0.2 * (v.y + 0.5);
    float seam = abs(fract(v.x / board) - 0.5) * board;
    return v.y < deck + unit || seam > 0.5 * board - 0.55 * unit ? white : black;
  }

  // A post on each side. Ropes hang from it.
  float post = side - 1.24;
  float pole = max(0.05, 1.6 * unit);

  if (abs(post) < pole && v.y > 0.2 || abs(post) < pole + unit && v.y > 0.2 && v.y < 0.2 + 2.5 * unit) {
    return abs(post) > pole - unit || v.y < 0.2 + 2.5 * unit ? white : black;
  }

  float sag = post < 0.0 ? 0.27 - 1.1 * pow(min(-post, 0.5) - 0.5, 2.0) : 0.5 * post;

  if (abs(v.y - 0.26 - sag) < 0.6 * unit) {
    return white;
  }

  // A tower at the end of the land sends its beam around.
  vec2 q = v - vec2(1.13, -0.74);
  float tower = 0.055 + 0.06 * q.y;

  if (abs(q.x) < tower && q.y > 0.06 && v.y < 0.12) {
    return abs(q.x) > tower - 1.1 * unit || fract(q.y / 0.22) < 0.5 ? white : black;
  }

  float cabin = max(abs(q.x) - 0.075, abs(q.y) - 0.06);
  float roof = max(abs(q.x) - 0.08 - (q.y + 0.06) * 0.7, max(-0.17 - q.y, q.y + 0.06));

  if (min(cabin, roof) < 0.0) {
    return cabin < -1.1 * unit && abs(q.x) > unit ? black : white;
  }

  float a = uTime * 0.4 - 0.5;
  float reach = 3.0 * cos(a);
  vec2 way = normalize(vec2(-sign(reach), 0.2));
  float along = dot(q, way);
  float across = abs(q.x * way.y - q.y * way.x);

  if (along > 0.12 && along < abs(reach) && across < 0.1 * along + 0.01) {
    return white;
  }

  // The sea: a line at the horizon and a few crests.
  float sea = floor((v.y - 0.12) / unit + 0.5);
  float wave = hash(vec2(floor((v.x + 0.02 * uTime) / unit / 9.0), floor(sea / 4.0)));
  bool crest = sea > 2.0 && mod(sea, 4.0) < 0.5 && wave > 0.62;
  return sea == 0.0 || crest ? white : black;
}
#elif defined(BOKEH)
#define SCENERY
uniform vec2 uOrigin;
uniform float uCellSize;
${BODY}${SPRITE_INPUTS}
// One slab of an old bridge. The lantern lights a part of it, and the body throws a shadow.
vec4 drawScenery(ivec2 cell, vec2 v) {
  float unit = uCellSize / uPx;
  float back = 0.56;
  float front = 0.985;
  float deep = clamp((v.y - back) / (front - back), 0.0, 1.0);
  float wide = mix(0.98, 1.26, deep);
  vec2 lamp = mix(vec2(0.35, uTop - 0.3), uPom.xy, uPom.w);

  if (v.y < back || v.y > 1.1 || abs(v.x) > wide) {
    return vec4(0.0);
  }

  if (v.y > front) {
    // The side of the slab, with larger stones and a dark lower edge.
    float brick = (v.x + 2.0) / 0.36;
    bool joint = fract(brick) * 0.36 < unit || v.y > 1.1 - unit;
    vec3 c = uAccent * (0.5 + 0.2 * hash(vec2(floor(brick), 9.0)));
    return vec4(joint ? uInk : c, 1.0);
  }

  // Cobbles in four rows that get taller toward the front.
  float rows = 4.0 * pow(deep, 0.75);
  float row = floor(rows);
  float size = 0.25 * wide / 1.26;
  float x = v.x / size + 0.5 * mod(row, 2.0);
  float chance = hash(vec2(floor(x) + 9.0, row + 3.0));
  float next = floor(4.0 * pow(clamp((v.y + unit - back) / (front - back), 0.0, 1.0), 0.75));
  bool joint = fract(x) * size < unit || next > row;
  float far = length((v - vec2(lamp.x + 0.4, 0.8)) * vec2(1.0, 2.2)) + bayer(cell) * 0.1;
  vec2 q = (v - vec2(-0.42 - 0.3 * lamp.x, 0.86)) / vec2(0.86, 0.2);
  bool dark = length(q) < 1.0;
  float shade = (dark ? 0.42 : far < 0.62 ? 1.5 : far < 0.95 ? 1.2 : 0.86) * (0.86 + 0.28 * chance);
  vec3 c = shade > 1.0 ? mix(uAccent, uGlow, (shade - 1.0) * 1.1) : mix(uInk, uAccent, shade);
  return vec4(joint ? mix(uInk, c, 0.45) : c, 1.0);
}
#endif
`

export { SCENERY, SKINS }
