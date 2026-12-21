import { EXPRESSIONS, SHAPES, STATES } from '@meowsora/bloub-core'
import { BloubBot } from './components/BloubBot.js'

const instances = new WeakMap<Element, BloubBot>()

/** Mount flat avatars in uninitialized descendants marked with data-bloub. */
function createAvatars(root: ParentNode = document): BloubBot[] {
  const created: BloubBot[] = []

  for (const target of root.querySelectorAll<HTMLElement>('[data-bloub]')) {
    const previous = instances.get(target)

    if (previous?.svg.parentNode === target) {
      continue
    }

    previous?.destroy()
    const { bloub, color, expression, state, size, follow } = target.dataset
    const width = Number(size)
    const bot = new BloubBot({
      target,
      shape: SHAPES.find(({ id }) => id === bloub)?.id,
      color,
      expression: EXPRESSIONS.find(({ id }) => id === expression)?.id,
      state: STATES.find(({ id }) => id === state)?.id,
      size: Number.isFinite(width) && width > 0 ? width : undefined,
      follow: follow !== undefined && follow !== 'false',
      ariaLabel: target.getAttribute('aria-label') ?? undefined,
    })

    instances.set(target, bot)
    created.push(bot)
  }

  return created
}

export { createAvatars }
