import { CELL, PATCHES, RELIEF_REACH, RELIEF_SIZE, SEAM_REACH } from '../doodle/relief.js'

/** Size of the texture with the colors of a drawing. Each dye has a column of its own. */
const DYE_COLUMNS = 32
const DYE_ROWS = 17

/** Rows from which the four shades start: as linear light, and as a screen shows them. */
const ROWS = {
  material: 0,
  style: 4,
} as const

/** Row from which the palettes of pixel art start. */
const PALETTE_ROW = 8

/** Prepare a shader for drawings. It then finds the colors of each place in a texture. */
function adaptToClay(source: string, use: keyof typeof ROWS): string {
  const at = source.indexOf('\n') + 1

  return `${source.slice(0, at)}#define DOODLE ${ROWS[use]}\n${source.slice(at)}`
}

const UNDRESS = `
// Take on the color that the app passes, as on all other bodies.
void undress() {
  dDeep = uDeep;
  dBase = uBase;
  dTip = uTip;
  dRim = uRim;
}
`

/**
 * A drawing has several colors. The ones of the place at hand stand in for the shades of the coat, so
 * the rest of a shader stays the same. Goes after the uniforms of the four shades. `undress` is for
 * shaders that also draw something else than the body.
 */
const writeDyes = (undress = '') => `
#ifdef DOODLE
uniform highp sampler2D uDyes;
vec3 dDeep;
vec3 dBase;
vec3 dTip;
vec3 dRim;

vec3 dyeShade(int dye, int shade) {
  return texelFetch(uDyes, ivec2(dye, DOODLE + shade), 0).rgb;
}

// Take on the color of a dye.
void wear(int dye) {
  dDeep = dyeShade(dye, 0);
  dBase = dyeShade(dye, 1);
  dTip = dyeShade(dye, 2);
  dRim = dyeShade(dye, 3);
}
${undress}
#define uDeep dDeep
#define uBase dBase
#define uTip dTip
#define uRim dRim
#endif
`

const DYES = writeDyes()
const DYES_AND_COAT = writeDyes(UNDRESS)

/** Finds the dye of a place, counted from the middle of the drawing. Needs the texture `uLap`. */
const DYE_AT = `
#ifdef DOODLE
int dyeAt(vec2 p) {
  vec2 cell = clamp((p + ${RELIEF_REACH.toFixed(2)}) / ${CELL.toFixed(8)}, vec2(0.0), vec2(${(RELIEF_SIZE - 1).toFixed(1)}));
  return int(texelFetch(uLap, ivec2(cell), 0).w + 1e-3) / ${PATCHES};
}

// Whether another dye begins one step to the right or below.
bool isBorder(vec2 p, int dye, float unit) {
  return dyeAt(p + vec2(unit, 0.0)) != dye || dyeAt(p + vec2(0.0, unit)) != dye;
}
#endif
`

/** Finds the pieces that meet at a place and takes on their colors. Needs `DYES` and the texture `uLap`. */
const DRESS = `
#ifdef DOODLE
// What shows at a place of a drawing. Borders between two pieces are sharp at any size, because each
// cell knows how far away the next piece is.
struct Meeting {
  ivec2 cell; // the first one of the four cells around the place
  vec4 own;   // share of each cell in the closest piece
  vec4 next;  // and in the one beside it
  int dye;    // of the closest piece
  int other;  // and of the one beside it
  float t;    // how much of that one shows, from 0 to 1
};

// Find the pieces at a place, counted from the middle of the drawing.
Meeting meet(vec2 p, float px) {
  vec2 g = (p + ${RELIEF_REACH.toFixed(2)}) / ${CELL.toFixed(8)} - 0.5;
  g = clamp(g, vec2(0.0), vec2(${(RELIEF_SIZE - 1.01).toFixed(2)}));
  vec2 f = g - floor(g);
  Meeting m;
  m.cell = ivec2(floor(g));
  vec4 found = vec4(
    texelFetch(uLap, m.cell, 0).w,
    texelFetch(uLap, m.cell + ivec2(1, 0), 0).w,
    texelFetch(uLap, m.cell + ivec2(0, 1), 0).w,
    texelFetch(uLap, m.cell + ivec2(1, 1), 0).w
  );
  vec4 pieces = floor(found + 1e-3);
  float piece = f.y > 0.5 ? (f.x > 0.5 ? pieces.w : pieces.z) : f.x > 0.5 ? pieces.y : pieces.x;
  vec4 same = vec4(equal(pieces, vec4(piece)));
  vec4 share = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
  m.own = share * same;
  m.next = vec4(0.0);
  m.dye = int(piece) / ${PATCHES};
  m.other = m.dye;
  m.t = 0.0;

  if (dot(same, vec4(1.0)) > 3.5) {
    return m;
  }

  float inside = dot(share * (same * 2.0 - 1.0), (found - pieces) * ${(SEAM_REACH * 2).toFixed(1)});
  vec4 rest = share * (1.0 - same);
  float most = max(max(rest.x, rest.y), max(rest.z, rest.w));
  float beside = rest.x == most ? pieces.x : rest.y == most ? pieces.y : rest.z == most ? pieces.z : pieces.w;
  m.next = share * vec4(equal(pieces, vec4(beside)));
  m.other = int(beside) / ${PATCHES};
  m.t = clamp(0.5 - inside * ${CELL.toFixed(8)} * px, 0.0, 1.0);
  return m;
}

// Take on the colors of a place.
void dress(Meeting m) {
  wear(m.dye);

  if (m.t > 0.0 && m.other != m.dye) {
    dDeep = mix(dDeep, dyeShade(m.other, 0), m.t);
    dBase = mix(dBase, dyeShade(m.other, 1), m.t);
    dTip = mix(dTip, dyeShade(m.other, 2), m.t);
    dRim = mix(dRim, dyeShade(m.other, 3), m.t);
  }
}
#endif
`

/** Finds the height and the normal of a place where pieces meet. Needs `DRESS` and the texture `uMap`. */
const FEEL = `
#ifdef DOODLE
vec4 feel(Meeting m) {
  mat4 cells = mat4(
    texelFetch(uMap, m.cell, 0),
    texelFetch(uMap, m.cell + ivec2(1, 0), 0),
    texelFetch(uMap, m.cell + ivec2(0, 1), 0),
    texelFetch(uMap, m.cell + ivec2(1, 1), 0)
  );
  vec4 one = cells * m.own / dot(m.own, vec4(1.0));

  if (m.t <= 0.0) {
    return one;
  }

  return mix(one, cells * m.next / max(dot(m.next, vec4(1.0)), 1e-4), m.t);
}
#endif
`

export { DRESS, DYES, FEEL, DYES_AND_COAT, DYE_AT, DYE_COLUMNS, DYE_ROWS, PALETTE_ROW, adaptToClay }
