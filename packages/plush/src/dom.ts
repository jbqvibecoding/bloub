import { attributes, createDom, node, uniqueId } from '@meowsora/bloub-core/dom'
import type { Appearance, Child, SvgNode } from '@meowsora/bloub-core/dom'
import { renderAvatar } from '@meowsora/bloub-core/runtime'
import type { BotLayerContext } from '@meowsora/bloub-core/runtime'
import { createPlushPlayer } from './player.js'
import type { PlushFrame, PlushProps } from './player.js'
import { renderBody, bodyImage, warpCanvas } from './body.js'
import type { PlushBodyProps } from './body.js'
import { renderLayer, renderEye } from './layer.js'
import { createWarp } from './warp.js'
import type { Warp } from './warp.js'

/** Texture, animation and root SVG options for the DOM renderer. */
type PlushOptions = PlushProps & Appearance

type PlushPlayer = ReturnType<typeof createPlushPlayer>

function createRenderer(player: PlushPlayer) {
  let active: { canvas: HTMLCanvasElement; change: PlushBodyProps['change'] } | undefined
  let renderer: Warp | null = null
  let failed: PlushBodyProps['change'] | undefined
  let pending: PlushBodyProps | undefined
  let canvas: HTMLCanvasElement | undefined

  function dispose() {
    renderer?.dispose()
    renderer = null
    active = undefined
  }

  function warp(body: PlushBodyProps) {
    if (failed === body.change || !body.change.textures) {
      return bodyImage(node, body.change.after)
    }

    pending = body

    return warpCanvas(
      node,
      (element: HTMLCanvasElement) => {
        canvas = element
      },
      body.size,
    )
  }

  function render(props: PlushOptions, { view, frame }: PlushFrame, uid: string) {
    pending = undefined
    canvas = undefined

    if (failed !== view.change) {
      failed = undefined
    }

    function layer(context: BotLayerContext) {
      if (!view.ready) {
        return null
      }

      return renderLayer<Child>(
        node,
        context,
        view,
        (body) => renderBody<Child>(node, body, uid, () => warp(body)),
        (eye) => renderEye(node, eye),
      )
    }

    return renderAvatar<Child, SvgNode>(
      node,
      view.avatar,
      player,
      frame,
      uid,
      attributes(props),
      view.fallback ? undefined : layer,
    )
  }

  function afterRender() {
    if (active?.canvas !== canvas || active?.change !== pending?.change) {
      dispose()
    }

    if (!pending || !canvas) {
      return false
    }

    const { change, frame } = pending

    if (!renderer) {
      active = { canvas, change }
      renderer = createWarp(canvas, change.textures!, change.before.radii, change.after.radii)

      if (!renderer) {
        failed = change
        return true
      }
    }

    renderer.draw(frame.blend)
    return false
  }

  return { render, afterRender, dispose }
}

/** Prepare a textured avatar for server rendering or client mounting. */
function createPlushDom(initial: PlushOptions, assets: Readonly<Record<string, string>>, uid = uniqueId()) {
  const player = createPlushPlayer(initial, assets)
  return createDom(initial, player, createRenderer(player), uid)
}

export { createPlushDom }
export type { PlushOptions }
