import { DEPTH } from '../../body.js'
import { DYES, DYE_AT, PALETTE_ROW } from '../clay.js'
import { BODY, HEADER, NOISE } from '../shaders.js'
import { CELL_EYES, PLACE, SLIDE, SPOT, WIRES } from './scene.js'
import { SCENERY, SKINS } from './sprites.js'

const QUAD_VERTEX = `${HEADER}
void main() {
  gl_Position = vec4(vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0, 0.0, 1.0);
}
`

/** Shows a finished picture as it is, or the average of small squares from a larger one. */
const COPY_FRAGMENT = `${HEADER}
uniform sampler2D uPicture;
uniform int uFine;
out vec4 color;

void main() {
  ivec2 corner = ivec2(gl_FragCoord.xy) * uFine;
  int count = uFine * uFine;
  color = vec4(0.0);

  for (int i = 0; i < count; i++) {
    color += texelFetch(uPicture, corner + ivec2(i % uFine, i / uFine), 0);
  }

  color /= float(count);
}
`

const BAYER = `
float bayer(ivec2 p) {
  int x = p.x & 7;
  int y = p.y & 7;
  int v = 0;

  for (int i = 0; i < 3; i++) {
    int a = x >> i & 1;
    int b = y >> i & 1;
    v |= (a ^ b) << (5 - i * 2) | b << (4 - i * 2);
  }

  return (float(v) + 0.5) / 64.0 - 0.5;
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}
`

// Cells of an eye have a slightly lower alpha than those of the body, so later steps know them.
const EYE_ALPHA = '\n#define EYE_ALPHA 0.99\n'

// Marks dark cells of the antenna in the same way.
const SHADED = '\n#define SHADED 0.92\n'

/** Averages a picture into cells and gives each one a color of the palette. */
const CELLS_FRAGMENT = `${HEADER}${EYE_ALPHA}${BAYER}${BODY}${PLACE}${CELL_EYES}
uniform sampler2D uPicture;
uniform int uFine;
uniform float uCellSize;
uniform vec2 uOrigin;
uniform vec3 uLight;
uniform vec3 uFelt;
uniform vec3 uFeltShade;
uniform vec3 uDeep;
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uRim;
uniform vec3 uColors[9];
uniform int uCount;
out vec4 color;

#ifndef VOLUME
#define VOLUME 0.3
#endif

#ifdef DOODLE
uniform highp sampler2D uLap;
#define COLOR_OF(i) texelFetch(uDyes, ivec2(dye, ${PALETTE_ROW} + i), 0).rgb
#else
#define COLOR_OF(i) uColors[i]
#endif
${DYES}${DYE_AT}${SLIDE}${SPOT}${SKINS}
void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  vec4 sum = vec4(0.0);

  for (int y = 0; y < uFine; y++) {
    for (int x = 0; x < uFine; x++) {
      sum += texelFetch(uPicture, cell * uFine + ivec2(x, y), 0);
    }
  }

  sum /= float(uFine * uFine);
  float bulk = luma(sum.rgb);
  vec2 v = (gl_FragCoord.xy * uCellSize - uOrigin) * vec2(1.0, -1.0) / uPx;

#ifdef DOODLE
  // Every cell has the colors of one dye.
  vec2 seen = slide(undeform(v));
  int dye = dyeAt(seen - vec2(0.0, uCenter));
  wear(dye);
#endif

  float unit = uPx / uCellSize;
  bool framed = true;
#ifdef DOODLE
  // Dark eyes need no frame, and small ones would run together with it.
  framed = luma(uFelt) > 0.5;
#endif

  for (int i = 0; i < 2; i++) {
    if (uShape[i].y < 0.4) {
      continue;
    }

    vec2 place = uPlace[i].xy;
    vec2 middle = deform(place);
    vec2 right = (deform(place + uAxes[i].xy * 0.02) - middle) * 50.0 * unit;
    vec2 down = (deform(place + uAxes[i].zw * 0.02) - middle) * 50.0 * unit;
    vec2 corner = uOrigin * vec2(1.0, -1.0) / uCellSize;
    CellEye e = findCellEye(i, middle * unit + corner, right, down);
    vec2 o = gl_FragCoord.xy * vec2(1.0, -1.0) - e.middle;
    float d = cellEye(e, i, o);

    if (d < FULL) {
      // An eye of one or two rows stays in one color, so its curve is clear.
      vec2 u = o * 2.0 / uEyeCells[i];
      bool low = u.y > 0.55 && u.x > 0.1 && uEyeCells[i].y > 2.5;
      color = vec4(low ? mix(uFelt, uFeltShade, 0.5) : uFelt, EYE_ALPHA);
      return;
    }

#ifdef RING
    if (framed && d < 1.3) {
      color = vec4(uInk, 1.0);
      return;
    }
#endif
#ifdef HALO
    // Dark eyes keep a lighter edge, so they show on a dark side too.
    if (d < 1.3) {
      color = vec4(vec3(HALO), 1.0);
      return;
    }
#endif
#ifdef SOCKET
    if (framed && cellEye(e, i, o - 1.0) < FULL) {
      color = vec4(uDeep, 1.0);
      return;
    }
#endif
  }

  // The contact shadow is black and see-through. Everything else is solid.
  bool shadow = sum.a < 0.62 && bulk < 0.06 * sum.a + 0.004;

  if (shadow) {
    float dark = sum.a + bayer(cell) * SHADOW_GRAIN;

    if (dark <= 0.13) {
      discard;
    }

    color = vec4(0.0, 0.0, 0.0, 0.3);
    return;
  }

  if (sum.a < 0.5) {
    discard;
  }

  vec3 c = sum.rgb / sum.a;
#ifdef LIFT
  c = clamp((c - 0.5) * LIFT + 0.5, 0.0, 1.0);
#endif

  // Light the body as a ball. The material alone would look flat with so few colors.
#ifdef DOODLE
  vec4 form = lookUp(seen);
#else
  vec2 p = undeform(v);
  vec4 form = lookUp(p);
#endif

#ifdef SKIN
  // The surface slides toward the side that the body turns to.
#ifdef DOODLE
  vec2 at = seen;
  float front = sqrt(max(0.0, 1.0 - dot(form.zw, form.zw)));
  float height = front * ${DEPTH.toFixed(4)};
  height /= max(length(vec3(form.zw, height)), 1e-4);
#else
  vec2 at = p - uTurn * form.y * form.y * ${(1 / DEPTH).toFixed(4)};
  form = lookUp(at);
  float front = sqrt(max(0.0, 1.0 - dot(form.zw, form.zw)));
  float height = form.y * ${(1 / DEPTH).toFixed(4)};
#endif
  color = vec4(drawSkin(cell, v, at, height, dot(vec3(form.zw, front), uLight)), 1.0);
  return;
#endif

  if (form.x < 0.0) {
    float lit = dot(vec3(form.zw, sqrt(max(0.0, 1.0 - dot(form.zw, form.zw)))), uLight);
    c *= 1.0 + VOLUME * (smoothstep(-0.35, 0.85, lit) * 1.7 - 1.0);
#if defined(DOODLE) && (defined(LCD) || defined(MONO))
    // Without colors of their own, a line has to part two dyes.
    c *= isBorder(seen - vec2(0.0, uCenter), dye, 1.0 / unit) ? 0.25 : 1.0;
#endif
  }

  c += bayer(cell) * GRAIN;
  vec3 best = c;
  float least = 1e6;

  for (int i = 0; i < 9; i++) {
    if (i >= uCount) {
      break;
    }

    vec3 d = c - COLOR_OF(i);
    float l = luma(d);
    float size = dot(d * d, vec3(0.3, 0.45, 0.25)) + l * l * 1.4;

    if (size < least) {
      least = size;
      best = COLOR_OF(i);
    }
  }

  color = vec4(best, 1.0);
}
`

/** Draws an antenna wire in whole cells. Its alpha marks the cells for the outline. */
const CELL_WIRE_FRAGMENT = `${HEADER}${SHADED}${BAYER}${WIRES}
uniform float uPx;
uniform float uCellSize;
uniform vec2 uOrigin;
uniform vec2 uShift;
uniform vec3 uLetter; // middle cell of a letter that is drawn as a pattern, and 1 while there is one
uniform vec3 uLight;
uniform vec3 uDeep;
uniform vec3 uBase;
uniform vec3 uTip;
out vec4 color;

void main() {
  if (uLetter.z > 0.5) {
    ivec2 p = ivec2(floor(gl_FragCoord.xy) - uLetter.xy);

    // A Z of five by five cells.
    if (max(abs(p.x), abs(p.y)) > 2 || (abs(p.y) < 2 && p.x != p.y) || uWire.z < 0.25) {
      discard;
    }

    color = vec4(uBase, 0.95);
    return;
  }

  float unit = uPx / uCellSize;
  vec2 v = (gl_FragCoord.xy * uCellSize - uOrigin) * vec2(1.0, -1.0) / uPx - uShift;
  Wire w = wire(v);
  float radius = max(uWire.y, 0.56 / unit);

#ifdef LOGBOOK
  // Dots are kept for light and shade, so a fading part is either there or not.
  float least = 0.5;
#else
  // Fading parts lose one cell after the other.
  float least = 0.5 + bayer(ivec2(gl_FragCoord.xy)) * 0.9;
#endif

  if (w.d + uWire.y > radius || uWire.z < least) {
    discard;
  }

  w.n *= uWire.y / radius;
  float lit = radius * unit < 1.1 ? 0.2 : dot(wireNormal(w), uLight);
  vec3 c = lit > 0.62 ? uTip : lit > 0.0 ? uBase : mix(uDeep, uBase, 0.45);

  // Styles with two colors shade balls with dots. Lines are too thin for that.
  bool dark = uWire.x < uWire.y && lit + bayer(ivec2(gl_FragCoord.xy)) * 0.6 < 0.12;
  color = vec4(c, dark ? SHADED : 0.95);
}
`

/** Cleans the outline of the cells and draws a line around them. */
const EDGE_FRAGMENT = `${HEADER}${EYE_ALPHA}${SHADED}${BAYER}
uniform sampler2D uPicture;
uniform vec2 uCells;
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uRim;
uniform vec3 uInk;
uniform vec3 uPaper;
uniform vec3 uShades[4];
uniform float uCenter;
${SPOT}${SCENERY}
out vec4 color;

vec4 raw(ivec2 p) {
  if (p.x < 0 || p.y < 0 || p.x >= int(uCells.x) || p.y >= int(uCells.y)) {
    return vec4(0.0);
  }

  return texelFetch(uPicture, p, 0);
}

// 1 for a cell of the antenna. Its alpha is a little lower than that of the body.
float slim(vec4 c) {
  return step(0.9, c.a) * step(c.a, 0.98);
}

#ifdef MONO
// Whether the antenna is at most two cells away. The last cells of a fading part do not count.
bool nearWire(ivec2 p) {
  float near = 0.0;
  float around = 0.0;

  for (int i = 0; i < 25; i++) {
    ivec2 o = ivec2(i % 5, i / 5) - 2;
    float found = slim(raw(p + o));
    around += found;
    near += abs(o.x) + abs(o.y) < 3 ? found : 0.0;
  }

  return near > 0.5 && around > 2.5;
}
#endif

// A single cell that sticks out of the body is noise.
vec4 at(ivec2 p) {
  vec4 here = raw(p);
  float up = step(0.9, raw(p + ivec2(0, 1)).a);
  float down = step(0.9, raw(p - ivec2(0, 1)).a);
  float left = step(0.9, raw(p - ivec2(1, 0)).a);
  float right = step(0.9, raw(p + ivec2(1, 0)).a);

  if (here.a > 0.98 && up + down + left + right < 1.5) {
    return vec4(0.0);
  }

  return here;
}

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  vec4 here = at(cell);
  vec4 above = at(cell + ivec2(0, 1));
  vec4 below = at(cell - ivec2(0, 1));
  vec4 before = at(cell - ivec2(1, 0));
  vec4 after = at(cell + ivec2(1, 0));
  float full = step(0.9, here.a);
  float up = step(0.9, above.a);
  float down = step(0.9, below.a);
  float left = step(0.9, before.a);
  float right = step(0.9, after.a);
  float beside = max(max(up, down), max(left, right));
  float within = min(min(up, down), min(left, right));
  bool thin = slim(here) > 0.5;

  // A lone color among others is noise as well, except at the ends of a thin eye.
  if (within > 0.5 && here.a > EYE_ALPHA + 0.005) {
    vec3 c = here.rgb;
    bool alone = c != above.rgb && c != below.rgb && c != before.rgb && c != after.rgb;

    if (alone && above.rgb == below.rgb) {
      here.rgb = above.rgb;
    } else if (alone && before.rgb == after.rgb) {
      here.rgb = before.rgb;
    }
  }

  vec4 paint = here;

#if defined(MONO)
  // Two colors only. The pattern of the dots makes the tones.
  if (thin) {
    paint = vec4(uPaper, 1.0);

#ifndef LOGBOOK
    paint.rgb = here.a > SHADED + 0.015 ? uPaper : uInk;
#endif
  } else if (full > 0.5) {
    float l = clamp((luma(here.rgb) - 0.46) * 1.9 + 0.5, 0.0, 1.0);
    l = luma(here.rgb) < 0.12 ? 0.0 : l;
    paint = vec4(l + bayer(cell) * 0.96 > 0.5 ? uPaper : uInk, 1.0);
    paint.rgb = within < 0.5 ? uPaper : paint.rgb;
  } else if (beside > 0.5 || nearWire(cell)) {
    // Symbols need the thicker line on a page as pale as they are.
    paint = vec4(uInk, 1.0);
  } else {
    paint = vec4(uInk, 1.0) * step(0.05, here.a) * step(0.0, bayer(cell));
  }
#elif defined(LCD)
  float l = luma(here.rgb);
  int shade = l > 0.62 ? 0 : l > 0.4 ? 1 : l > 0.26 ? 2 : 3;

  if (thin) {
    paint = vec4(uShades[l > 0.6 ? 0 : 1], 1.0);
  } else if (full > 0.5) {
    paint = vec4(uShades[within < 0.5 ? 3 : shade], 1.0);
  } else if (max(max(slim(above), slim(below)), max(slim(before), slim(after))) > 0.5) {
    paint = vec4(uShades[3], 1.0);
  } else {
    paint = vec4(uShades[3], 1.0) * 0.45 * step(0.05, here.a);
  }
#elif defined(OUTLINE)
  if (full < 0.5 && beside > 0.5) {
    paint = vec4(uInk, 1.0);
  }
#else
  // The outline takes on a darker shade of the color that it surrounds.
  if (full > 0.5 && !thin && within < 0.5) {
#ifdef EDGE_INK
    paint.rgb = mix(here.rgb * EDGE_TONE, uInk, EDGE_INK);
#else
    float lower = max(1.0 - down, 1.0 - right);
    paint.rgb = mix(here.rgb * EDGE_TONE, uInk, 0.35 + 0.3 * lower);
#endif
  } else if (full < 0.5) {
    vec4 near = slim(above) > 0.5 ? above : slim(below) > 0.5 ? below : slim(before) > 0.5 ? before : after;

    if (slim(near) > 0.5) {
#ifdef EDGE_INK
      paint = vec4(mix(near.rgb * 0.42, uInk, EDGE_INK), 1.0);
#else
      paint = vec4(mix(near.rgb * 0.42, uInk, 0.4), 1.0);
#endif
    }
  }
#endif

#ifdef SCENERY
  if (paint.a < 0.9) {
    vec2 v = (gl_FragCoord.xy * uCellSize - uOrigin) * vec2(1.0, -1.0) / uPx;
    paint += drawScenery(cell, v) * (1.0 - paint.a);
  }
#endif
#ifdef COVER
  // Clothes that are wider than the body lie over its outline.
  if (!thin) {
    paint = drawCover(paint, (gl_FragCoord.xy * uCellSize - uOrigin) * vec2(1.0, -1.0) / uPx);
  }
#endif

  color = paint.a > 0.9 ? vec4(paint.rgb, 1.0) : paint;
}
`

/** Shows cells as squares, with the lines of a display or a glow. */
const PIXEL_FRAGMENT = `${HEADER}${BAYER}${NOISE}
uniform sampler2D uPicture;
uniform vec2 uPictureSize;
uniform vec2 uCanvas;
uniform vec2 uCells;
uniform float uCellSize;
uniform float uTime;
uniform vec3 uAccent;
uniform vec3 uGlow;
uniform vec3 uShades[4];
#ifdef BOKEH
uniform vec4 uFrame;
uniform vec4 uPom;
uniform vec4 uMark;
uniform vec3 uCoat;
uniform vec3 uInk;
uniform vec3 uPaper;
#endif
out vec4 color;

// A beam of light with soft edges.
float shaft(float across, float width) {
  across /= width;
  return exp(-across * across);
}

void main() {
  vec2 place = gl_FragCoord.xy / uCellSize;
  ivec2 cell = ivec2(floor(place));
  vec4 paint = texelFetch(uPicture, cell, 0);

#if defined(LCD)
  // Dots of the display with the light between them.
  vec2 f = fract(place);
  float gap = min(1.0, 1.1 / uCellSize) * step(3.0, uCellSize);
  float line = max(step(f.x, gap), step(f.y, gap));
  paint.rgb = mix(paint.rgb, uShades[0], 0.34 * line * step(0.9, paint.a));
#elif defined(BLOOM)
  // Light spreads from the bright parts, as through a lens.
  float up = step(0.9, texelFetch(uPicture, min(cell + ivec2(0, 1), ivec2(uCells) - 1), 0).a);
  float left = step(0.9, texelFetch(uPicture, max(cell - ivec2(1, 0), ivec2(0)), 0).a);
  vec4 glow = vec4(0.0);
  float total = 0.0;

  for (int i = 0; i < 20; i++) {
    float a = float(i) * 2.39996;
    float r = sqrt((float(i) + 0.5) / 20.0) * 5.5;
    vec2 from = min(place + vec2(cos(a), sin(a)) * r, uCells - 0.5);
    vec4 s = textureLod(uPicture, from / uPictureSize, 0.0);
    s *= step(0.9, s.a);
    float w = 1.0 - r / 7.0;
    glow += vec4(s.rgb * smoothstep(0.45, 0.95, luma(s.rgb)), s.a) * w;
    total += w;
  }

  glow /= total;
  vec2 view = gl_FragCoord.xy / uCanvas;

  if (paint.a > 0.9) {
    // Sunlight from the upper left, cold shade at the lower right.
    float sun = clamp(0.5 + (view.y - 0.42) * 1.3 - (view.x - 0.5) * 0.9, 0.0, 1.0);
    paint.rgb *= mix(vec3(0.6, 0.62, 0.86), vec3(1.16, 1.08, 0.92), sun);
    float rim = (1.0 - min(up, left)) * sun;
    paint.rgb = mix(paint.rgb, uGlow, rim * 0.72);
  }

  paint.rgb += glow.rgb * uGlow * 0.42;
  float halo = clamp(glow.a * 0.5 + luma(glow.rgb) * 0.8, 0.0, 1.0) * (1.0 - paint.a);
  paint += vec4(uGlow, 1.0) * halo * 0.42;

  // Shafts of light with dust in them.
  float across = dot(view - vec2(0.36, 0.5), vec2(0.8, 0.6));
  float below = dot(view - vec2(0.0, 1.0), vec2(0.6, -0.8));
  float beam = shaft(across + 0.09, 0.045) + 0.8 * shaft(across - 0.05, 0.028);
  beam += 0.5 * shaft(across - 0.14, 0.02);
  beam *= smoothstep(0.02, 0.3, below) * (1.0 - smoothstep(0.55, 0.98, below));
  float ray = beam * 0.24;
  paint = paint * (1.0 - ray * 0.5) + vec4(uGlow, 1.0) * ray;

  for (int i = 0; i < 12; i++) {
    float k = float(i);
    float t = fract(uTime * (0.03 + 0.03 * hash(vec2(k, 1.0))) + hash(vec2(k, 2.0)));
    vec2 c = vec2(hash(vec2(k, 3.0)) * 0.86 + 0.07 + 0.03 * sin(uTime * 0.7 + k), 0.12 + t * 0.8);
    float size = (0.004 + 0.007 * hash(vec2(k, 4.0))) * uCanvas.x;
    float mote = shaft(length(gl_FragCoord.xy - c * uCanvas), size);
    mote *= smoothstep(0.0, 0.2, t) * (1.0 - smoothstep(0.8, 1.0, t));
    paint = paint * (1.0 - mote * 0.7) + vec4(uGlow, 1.0) * mote * 0.85;
  }

  paint = min(paint, vec4(1.0));
#elif defined(SWIRL)
  // An old tube: its lines bend, and red and blue do not quite meet.
  vec2 view = gl_FragCoord.xy / uCanvas * 2.0 - 1.0;
  float lines = fract((place.y - view.y * view.x * view.x * 4.0) * 0.5);
  paint.rgb *= 1.0 - 0.2 * step(0.5, lines) * step(3.0, uCellSize);

  if (paint.a < 0.9 && uCellSize > 1.5) {
    ivec2 last = ivec2(uCells) - 1;
    float right = texelFetch(uPicture, min(ivec2(floor(place + vec2(0.5, 0.0))), last), 0).a;
    float left = texelFetch(uPicture, max(ivec2(floor(place - vec2(0.5, 0.0))), ivec2(0)), 0).a;
    vec4 seam = right > 0.9 ? vec4(uAccent, 1.0) : left > 0.9 ? vec4(uGlow, 1.0) : vec4(0.0);
    paint += seam * 0.7 * (1.0 - paint.a);
  }
#elif defined(VIDEOTAPE)
  // A worn tape. Now and then a few rows slip to the side for a moment.
  ivec2 last = ivec2(uCells) - 1;
  float turn = uTime * 0.35;
  float from = floor(hash(vec2(floor(turn), 1.0)) * uCells.y * 0.8);
  float row = place.y - from;

  if (fract(turn) < 0.07 && row > 0.0 && row < 6.0) {
    float slip = hash(vec2(float(cell.y), floor(uTime * 20.0)));
    place.x += floor(slip * 5.0) - 2.0;
    cell.x = clamp(int(floor(place.x)), 0, last.x);
    paint = texelFetch(uPicture, cell, 0);
  }

  // Red and blue do not quite meet, so bright things have a ghost on each side.
  if (uCellSize > 1.5) {
    vec4 left = texelFetch(uPicture, clamp(ivec2(floor(place - vec2(0.45, 0.0))), ivec2(0), last), 0);
    vec4 right = texelFetch(uPicture, clamp(ivec2(floor(place + vec2(0.45, 0.0))), ivec2(0), last), 0);
    float own = luma(paint.rgb);
    paint = left.a > 0.5 && luma(left.rgb) - own > 0.24 ? vec4(uAccent * 0.62, 1.0) : paint;
    paint = right.a > 0.5 && luma(right.rgb) - own > 0.24 ? vec4(uGlow * 0.62, 1.0) : paint;
  }

  // Nothing casts a shadow outside of the room.
  paint *= step(0.5, paint.a);
  paint.rgb *= 1.0 - 0.24 * step(fract(place.y), 0.5) * step(3.0, uCellSize);
#elif defined(BOKEH)
  // A lens that shows only the middle clearly. Far lights over the water turn into disks.
  vec2 v = mix(uFrame.xw, uFrame.zy, gl_FragCoord.xy / uCanvas);
  vec2 far = abs(v - vec2(0.0, -0.22)) / vec2(1.44, 1.3);
  float fade = 1.0 - smoothstep(0.76, 1.0, pow(dot(far * far * far, far * far * far), 0.1667));
  float shore = v.y + 0.02 + 0.05 * sin(v.x * 2.3 + 1.0);
  float roofs = v.y + 0.5 + 0.26 * sin(v.x * 3.1 + 0.6) * cos(v.x * 5.3);
  vec3 air = mix(uCoat, uInk, 0.32 + 0.4 * smoothstep(-0.2, -1.4, v.y));
  air = mix(air, mix(uInk, uAccent, 0.4), 0.85 * smoothstep(-0.09, 0.09, roofs));
  air = mix(air, mix(uInk, uCoat, 0.66), smoothstep(-0.06, 0.06, shore));
  vec4 back = vec4(air, 1.0);

  for (int i = 0; i < 18; i++) {
    float k = float(i);
    bool mirrored = i > 12;
    float side = mod(k, 2.0) * 2.0 - 1.0;
    vec2 at = vec2(side * (0.62 + 0.72 * hash(vec2(k, 1.0))), mirrored ? 0.12 + 0.09 * (k - 13.0) : -1.12 + k * 0.088);
    float size = 0.075 + 0.1 * hash(vec2(k, 3.0));
    vec2 q = (v - at) * (mirrored ? vec2(0.8, 3.0) : vec2(1.0));
    q.x += mirrored ? 0.06 * sin(v.y * 34.0 + uTime) : 0.0;
    float d = length(q) - size;
    float disk = 1.0 - smoothstep(-0.01, 0.02, d);
    float rim = smoothstep(-0.05, -0.005, d);
    float shine = 0.84 + 0.16 * sin(uTime * (0.4 + hash(vec2(k, 4.0))) + k);
    vec3 c = hash(vec2(k, 5.0)) > 0.3 ? uGlow : mix(uCoat, uPaper, 0.35);
    back = mix(back, vec4(c, 1.0), disk * (0.46 + 0.3 * rim) * shine);
  }

  paint += back * fade * (1.0 - paint.a);

  // Light hangs around the lantern, unless it is a part of a symbol.
  vec2 lamp = v - uPom.xy;
  float halo = exp(-dot(lamp, lamp) * 11.0) * smoothstep(0.5, 0.2, length(lamp)) * uPom.w * uMark.w * 0.36;
  paint = vec4(uGlow, 1.0) * halo + paint * (1.0 - halo);

  // Flowers right in front of the lens are only soft spots.
  for (int i = 0; i < 8; i++) {
    float k = float(i);
    float side = mod(k, 2.0) * 2.0 - 1.0;
    float place = floor(k / 2.0);
    vec2 at = vec2(side * (1.3 - 0.17 * place), 0.76 + 0.075 * place - 0.05 * side);
    at.x += 0.02 * sin(uTime * 0.7 + k);
    vec2 q = v - at;
    float r = length(q);
    float petals = r - 0.1 - 0.035 * cos(atan(q.y, q.x) * 5.0 + k);
    float stem = max(abs(q.x + 0.12 * side * q.y) - 0.02, -q.y);
    bool flower = petals < stem;
    float soft = (1.0 - smoothstep(-0.07, 0.065, min(petals, stem))) * smoothstep(1.1, 1.0, v.y) * 0.95;
    vec3 c = mod(place + step(0.0, side), 2.0) < 0.5 ? uGlow : mix(uCoat, uPaper, 0.5);
    c = flower ? mix(c, uAccent, 0.75 * smoothstep(0.06, 0.02, r)) : uCoat * 0.55;
    paint = paint * (1.0 - soft) + vec4(c, 1.0) * soft;
  }
#endif

  color = vec4(min(paint.rgb, vec3(paint.a)), paint.a);
}
`

/** Dithers a picture down to the colors of an early 3D console. */
const DITHER_FRAGMENT = `${HEADER}${BAYER}${NOISE}
uniform sampler2D uPicture;
uniform float uCellSize;
uniform float uBeat;
uniform vec3 uCoat;
out vec4 color;

void main() {
  ivec2 cell = ivec2(floor(gl_FragCoord.xy / uCellSize));
  vec4 here = texelFetch(uPicture, cell, 0);

  if (here.a < 0.5) {
    color = vec4(0.0, 0.0, 0.0, here.a > 0.08 + bayer(cell) * 0.16 ? 0.34 : 0.0);
    return;
  }

  vec3 c = here.rgb / here.a;
#ifdef ALARM
  // Fewer steps of light, but the same hue, with grain and the lines of a dirty screen.
  float l = max(luma(c), 0.004);

  // The edge that faces the light stays visible in the dark.
  bool open = texelFetch(uPicture, cell + ivec2(0, 1), 0).a < 0.5;
  open = open || (cell.x > 0 && texelFetch(uPicture, cell - ivec2(1, 0), 0).a < 0.5);
  c = open && l < 0.2 ? mix(c, uCoat, 0.55) : c;
  l = max(luma(c), 0.004);
  float noise = hash(vec2(cell) + uBeat * 7.0) - 0.5;
  c *= max(floor(l * 13.0 + 0.5 + bayer(cell) * 0.8 + noise * 0.55), 0.35) / 13.0 / l;
  color = vec4(min(c, 1.0) * (1.0 - 0.17 * float(cell.y & 1)), 1.0);
  return;
#endif
  color = vec4(floor(c * 15.0 + 0.5 + bayer(cell) * 1.1) / 15.0, 1.0);
}
`

/** Shows a finished picture, with smoke that rises from the hole in the body. */
const SMOKE_FRAGMENT = `${HEADER}${NOISE}
uniform sampler2D uPicture;
uniform int uFine;
uniform vec2 uCanvas;
uniform vec4 uFrame;
uniform vec4 uBody;
uniform vec3 uBlast;
uniform vec3 uPaper;
uniform vec3 uGlow;
uniform float uTime;
out vec4 color;

void main() {
  ivec2 corner = ivec2(gl_FragCoord.xy) * uFine;
  int count = uFine * uFine;
  color = vec4(0.0);

  for (int i = 0; i < count; i++) {
    color += texelFetch(uPicture, corner + ivec2(i % uFine, i / uFine), 0);
  }

  color /= float(count);
  vec2 v = mix(uFrame.xw, uFrame.zy, gl_FragCoord.xy / uCanvas) - uBody.xy - uBlast.xy;

  // Puffs grow and thin out on their way up.
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float t = fract(uTime * 0.09 + k / 9.0);
    float sway = 0.1 * sin(k * 2.7 + uTime * 0.4) * t;
    vec2 middle = vec2(0.12 * (hash(vec2(k, 1.0)) - 0.5) + sway + 0.14 * t, 0.06 - 0.62 * t);
    float size = uBlast.z * (0.2 + 0.42 * t);
    vec2 q = (v - middle) / size;
    float d = length(q) + 0.5 * (grain(v * 9.0 + vec2(k * 5.0, uTime * 0.5)) - 0.5);
    float puff = (1.0 - smoothstep(0.35, 1.05, d)) * smoothstep(0.0, 0.12, t) * (1.0 - t) * 0.72;
    float lit = clamp(0.62 - 0.3 * (q.x + q.y), 0.0, 1.0);
    vec3 c = mix(uPaper * mix(0.44, 0.848, lit), uGlow, (1.0 - smoothstep(0.0, 0.3, t)) * 0.6);
    color = vec4(c, 1.0) * puff + color * (1.0 - puff);
  }
}
`

/** Shows a finished picture before a wall of blocks that a torch lights in whole steps. */
const CAVE_FRAGMENT = `${HEADER}${NOISE}
uniform sampler2D uPicture;
uniform int uFine;
uniform vec2 uCanvas;
uniform vec4 uFrame;
uniform vec4 uPom;
uniform vec3 uCell;
uniform vec3 uInk;
uniform vec3 uAccent;
uniform vec3 uGlow;
uniform float uTop;
uniform float uPx;
${SPOT}
out vec4 color;

void main() {
  ivec2 corner = ivec2(gl_FragCoord.xy) * uFine;
  int count = uFine * uFine;
  color = vec4(0.0);

  for (int i = 0; i < count; i++) {
    color += texelFetch(uPicture, corner + ivec2(i % uFine, i / uFine), 0);
  }

  color /= float(count);
  vec2 v = mix(uFrame.xw, uFrame.zy, gl_FragCoord.xy / uCanvas);
  vec2 block = floor(v / uCell.xy + 0.5);
  vec2 middle = block * uCell.xy;
  vec2 torch = mix((CROWN + vec2(0.0, -0.3)), uPom.xy, uPom.w);
  float far = floor(length(middle - torch) / uCell.x + 0.3 * hash(block + 9.0));

  // Only whole blocks that fit into the picture belong to the wall.
  vec2 room = vec2(1.5 - abs(middle.x), middle.y + 1.9) - 0.5 * uCell.xy;

  if (far > 3.5 || min(room.x, room.y) < 0.0) {
    return;
  }

  // The same squares as on the body, and one color for each material.
  float size = uCell.x * uPx;
  float fine = 16.0;
  fine = size / fine < 1.6 ? fine * 0.5 : fine;
  fine = size / fine < 1.6 ? fine * 0.5 : fine;
  vec2 cell = floor((v / uCell.xy + 0.5 - block) * fine);
  float seed = floor(hash(block) * 80.0);
  float grit = hash(cell + seed);
  float lump = hash(floor(cell * 0.5) + seed + 5.0);
  float tone = 0.7 + 0.4 * floor((grit * 0.6 + lump * 0.4) * 5.0) / 4.0;
  vec2 edge = min(cell, fine - 1.0 - cell);
  tone *= min(edge.x, edge.y) < 0.5 ? 0.82 : 1.0;
  float level = 1.0 - 0.17 * far;
  vec3 c = mix(mix(uInk, uAccent, 0.3 + 0.55 * level), uGlow, 0.32 * max(level - 0.4, 0.0)) * tone;
  color += vec4(c, 1.0) * min(1.7 - 0.36 * far, 1.0) * (1.0 - color.a);
}
`

export {
  CAVE_FRAGMENT,
  CELLS_FRAGMENT,
  CELL_WIRE_FRAGMENT,
  COPY_FRAGMENT,
  DITHER_FRAGMENT,
  EDGE_FRAGMENT,
  PIXEL_FRAGMENT,
  QUAD_VERTEX,
  SMOKE_FRAGMENT,
}
