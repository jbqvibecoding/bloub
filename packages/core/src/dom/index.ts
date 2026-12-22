import { createPlayer } from '../runtime/player.js'
import { renderAvatar } from '../runtime/render.js'
import type { PlaybackOptions } from '../runtime/options.js'
import type { AvatarProps, BotLayerContext, Player } from '../runtime/types.js'
import { node, patch, release, serialize, uniqueId } from './svg.js'
import type { Child, SvgNode } from './svg.js'

/** DOM options common to both avatar styles. */
interface Appearance {
  /** CSS classes for the root SVG. */
  className?: string
  /** Inline CSS for the root SVG. */
  style?: string
}

/** Mount an avatar inside this element, preserving existing content. */
interface MountOptions {
  /** The container that will receive the SVG. */
  target: Element
}

interface FrameRenderer<Props, Frame> {
  render(props: Props, frame: Frame, uid: string): SvgNode
  // Return true to redraw once if a browser capability is unavailable.
  afterRender?(): boolean
  dispose?(): void
}

type Root = MountOptions | { svg: SVGSVGElement }

/** DOM-specific flat appearance and optional custom SVG layer. */
interface FlatOptions extends Omit<AvatarProps, 'cut'>, Appearance {
  /** Draw into a persistent SVG group between the orbit paths in the browser. */
  layer?: (context: BotLayerContext, group: SVGGElement) => void
}

function attributes(props: Appearance) {
  return {
    class: props.className,
    style: props.style,
  }
}

function mountSvg(root: Root, tree: SvgNode) {
  const target = 'svg' in root ? root.svg : root.target

  if (!target || target.nodeType !== 1) {
    throw new TypeError('Bloub requires a target element')
  }

  if ('svg' in root) {
    // The framework keeps the root across hydration and teardown.
    root.svg.replaceChildren()
    patch(root.svg, tree, undefined, root.svg)
    return root.svg
  }

  const svg = patch(target, tree) as SVGSVGElement
  target.appendChild(svg)
  return svg
}

/** Attach the same player to an existing SVG or a new SVG inside a container. */
function createDom<Props extends PlaybackOptions, Frame>(
  initial: Props,
  player: Player<Props, Frame>,
  renderer: FrameRenderer<Props, Frame>,
  uid: string,
) {
  let cancelMount: (() => void) | undefined

  function disconnect() {
    player.disconnect?.()
    cancelMount?.()
  }

  function render() {
    return renderer.render(initial, player.frame(), uid)
  }

  function preview() {
    const tree = render()
    return { attributes: tree.attributes, content: tree.children.map(serialize).join('') }
  }

  function mount(root: Root) {
    let props = initial
    let tree = render()
    const svg = mountSvg(root, tree)
    let destroyed = false
    let stopObserving: (() => void) | undefined

    function draw() {
      if (destroyed) {
        return
      }

      const next = renderer.render(props, player.frame(), uid)
      patch(svg, next, tree)
      tree = next
      if (renderer.afterRender?.()) {
        draw()
      }
    }

    function observe() {
      stopObserving?.()
      stopObserving = props.frozenAt === undefined ? player.observe(svg) : undefined
    }

    const unsubscribe = player.subscribe(draw)
    let unmount: (() => void) | undefined

    const instance = { svg, update, destroy, active: () => !destroyed }
    cancelMount = destroy
    try {
      if (renderer.afterRender?.()) {
        draw()
      }

      // A layer can remove its owner during the initial draw.
      if (destroyed) {
        return instance
      }

      unmount = player.mount(svg)

      // A synchronous mount callback can call destroy() before unmount is assigned.
      if (destroyed) {
        unmount()
      } else {
        observe()
      }

      return instance
    } catch (error) {
      destroy()
      throw error
    } finally {
      cancelMount = undefined
    }

    // Each adapter supplies a complete set of props, regardless of who owns the SVG.
    function update(next: Props) {
      if (destroyed) {
        return
      }

      const frozen = props.frozenAt !== undefined
      props = next
      const before = tree
      player.update(props)

      // Playback callbacks can destroy the avatar before update returns.
      if (destroyed) {
        return
      }

      if (frozen !== (props.frozenAt !== undefined)) {
        observe()
      }

      // Color, label and size changes can leave the sampled frame untouched.
      if (before === tree) {
        draw()
      }
    }

    function destroy() {
      if (destroyed) {
        return
      }

      destroyed = true
      unsubscribe()
      stopObserving?.()
      unmount?.()
      renderer.dispose?.()
      release(tree)

      if ('target' in root) {
        svg.remove()
      }
    }
  }

  return { preview, mount, disconnect, renderToString: () => serialize(render()) }
}

/** Prepare a flat avatar for server rendering or client mounting. */
function createFlatDom(initial: FlatOptions, uid = uniqueId()) {
  const player = createPlayer(initial)
  let drawLayer: (() => void) | undefined

  const avatar = createDom(
    initial,
    player,
    {
      render(next: FlatOptions, frame, uid) {
        const { layer } = next

        return renderAvatar<Child, SvgNode>(
          node,
          next,
          player,
          frame,
          uid,
          attributes(next),
          layer
            ? (context) =>
                node('g', {
                  key: 'custom',
                  ref(group: SVGGElement) {
                    drawLayer = () => layer(context, group)
                  },
                })
            : undefined,
        )
      },

      afterRender() {
        // A layer can update the avatar synchronously. Finish patching its tree first.
        const draw = drawLayer
        drawLayer = undefined
        draw?.()
        return false
      },
    },
    uid,
  )

  return { ...avatar, seek: player.seek, renderAt: player.renderAt }
}

export { attributeName } from './svg.js'
export { attributes, createDom, createFlatDom, node, uniqueId }
export type { Appearance, Child, FlatOptions, MountOptions, SvgNode }
