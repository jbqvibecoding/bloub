interface SvgNode {
  tag: string
  attributes: Record<string, unknown>
  children: SvgNode[]
  element?: Element
}

type Child = SvgNode | null

const namespace = 'http://www.w3.org/2000/svg'

const names: Record<string, string> = {
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeWidth: 'stroke-width',
  stopColor: 'stop-color',
  fillOpacity: 'fill-opacity',
  colorInterpolationFilters: 'color-interpolation-filters',
  crossOrigin: 'crossorigin',
}

let nextId = 0

/** Map a shared SVG property to its DOM attribute name. */
function attributeName(key: string) {
  return names[key] ?? key
}

function uniqueId(prefix = 'bloub') {
  return `${prefix}-${++nextId}`
}

function node(tag: string, attributes: Record<string, unknown>, ...children: Child[]): SvgNode {
  return {
    tag,
    attributes,
    children: children.filter((child) => child !== null),
  }
}

function isAttribute(key: string) {
  return key !== 'key' && key !== 'ref' && key !== 'onErrorCapture'
}

function attributeValue(value: unknown) {
  if (value === null || value === undefined || typeof value === 'function') {
    return null
  }

  if (typeof value === 'object') {
    return Object.entries(value)
      .map(([name, property]) => {
        const css = name.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())
        return `${css}:${property}`
      })
      .join(';')
  }

  return String(value)
}

function escapeAttribute(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

// Only the shared SVG factories supply element and attribute names.
function serialize({ tag, attributes, children }: SvgNode): string {
  let start = '<' + tag

  for (const key in attributes) {
    if (!isAttribute(key)) {
      continue
    }

    const value = attributeValue(attributes[key])

    if (value !== null) {
      start += ` ${attributeName(key)}="${escapeAttribute(value)}"`
    }
  }

  return `${start}>${children.map(serialize).join('')}</${tag}>`
}

function setAttribute(element: Element, key: string, value: unknown) {
  const name = attributeName(key)
  const text = attributeValue(value)

  if (text === null) {
    element.removeAttribute(name)
  } else {
    element.setAttribute(name, text)
  }
}

function release(tree: SvgNode) {
  const listener = tree.attributes.onErrorCapture

  if (listener) {
    tree.element?.removeEventListener('error', listener as EventListener, true)
  }

  for (const child of tree.children) {
    release(child)
  }
}

function patch(parent: Element, tree: SvgNode, previous?: SvgNode, root?: SVGSVGElement) {
  const { tag, attributes, children } = tree
  const old = previous?.attributes
  const document = parent.ownerDocument
  const element =
    root ??
    previous?.element ??
    (tag === 'canvas' ? document.createElement('canvas') : document.createElementNS(namespace, tag))
  tree.element = element

  if (old) {
    for (const key in old) {
      if (!(key in attributes) && isAttribute(key)) {
        element.removeAttribute(attributeName(key))
      }
    }
  }

  if (old?.onErrorCapture !== attributes.onErrorCapture) {
    if (old?.onErrorCapture) {
      element.removeEventListener('error', old.onErrorCapture as EventListener, true)
    }

    if (attributes.onErrorCapture) {
      element.addEventListener('error', attributes.onErrorCapture as EventListener, true)
    }
  }

  for (const key in attributes) {
    if (old?.[key] !== attributes[key] && isAttribute(key)) {
      setAttribute(element, key, attributes[key])
    }
  }

  // Match siblings by position. A key change replaces the node in that slot, never reorders it.
  const before = previous?.children ?? []

  for (let i = 0; i < children.length; i++) {
    const next = children[i]!
    const prior = before[i]

    if (prior && (prior.tag !== next.tag || prior.attributes.key !== next.attributes.key)) {
      release(prior)
      prior.element!.replaceWith(patch(element, next))
    } else {
      const child = patch(element, next, prior)

      if (!prior) {
        element.appendChild(child)
      }
    }
  }

  for (let i = children.length; i < before.length; i++) {
    const child = before[i]!
    release(child)
    child.element!.remove()
  }

  if (typeof attributes.ref === 'function') {
    attributes.ref(element)
  }

  return element
}

export { attributeName, node, patch, release, serialize, uniqueId }
export type { Child, SvgNode }
