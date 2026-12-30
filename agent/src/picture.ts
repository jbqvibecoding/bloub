import { clamp } from '@meowsora/bloub-core/internal'
import { partEyes } from './cells.js'
import { drawFlat, frameFull, paintFlat, paintPixels } from './flat.js'
import type { FlatPalette } from './flat.js'
import type { FurRenderer, Palette } from './gl/renderer.js'
import type { Pose } from './pose.js'

/** Smallest display size at which flat shapes show tufts, in CSS pixels. */
const TUFT_SIZE = 40

/** Enlarge the eyes and the antenna at small sizes, where they carry the whole expression. */
function opticsFor(displaySize: number) {
  const small = clamp((72 - displaySize) / 48)

  return {
    eyes: 1 + 0.26 * small,
    wires: 1 + 0.08 * small,
  }
}

/**
 * Let the shared renderer draw a pose in the lower left corner of its canvas. `size` is in pixels, and
 * `detail` from 0 to 1 saves work on slow devices.
 *
 * @returns Pixels along each side of the drawing. They can be fewer than wanted, and 0 tells that flat
 * shapes have to do.
 */
function renderPose(renderer: FurRenderer, pose: Pose, palette: Palette, size: number, detail = 1): number {
  const { figure } = pose
  const frame = frameFull(figure)

  // Most art styles cost the same for every pixel, so slow devices draw fewer of them.
  const share = figure.look && !figure.look.grid ? Math.sqrt(detail) : 1
  const drawn = Math.round(size * share)
  const scale = drawn / frame.size
  const view = {
    width: drawn,
    height: drawn,
    scale,
    x: -frame.x * scale,
    y: -frame.y * scale,
  }

  return renderer.draw(pose, palette, view, share < 1 ? 1 : detail) ? drawn : 0
}

/** Copy what `renderPose` drew to a canvas that is `size` pixels wide and tall. */
function copyPicture(
  context: CanvasRenderingContext2D,
  { canvas }: FurRenderer,
  drawn: number,
  size: number,
) {
  context.drawImage(canvas, 0, canvas.height - drawn, drawn, drawn, 0, 0, size, size)
}

/** Draw a pose with flat shapes on a canvas that is `size` pixels wide and tall. */
function paintPose(
  context: CanvasRenderingContext2D,
  pose: Pose,
  palette: FlatPalette,
  size: number,
  displaySize: number,
) {
  const { figure } = pose
  const grid = figure.look?.grid
  const frame = frameFull(figure)
  const still = grid && figure.clay ? partEyes(pose, grid / frame.size) : pose
  const shapes = drawFlat(still, palette, { detail: displaySize >= TUFT_SIZE })

  if (grid) {
    paintPixels(context, shapes, frame, size, grid)
  } else {
    paintFlat(context, shapes, frame, size)
  }
}

export { copyPicture, opticsFor, paintPose, renderPose }
