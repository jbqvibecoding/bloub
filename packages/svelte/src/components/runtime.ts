import { createRawSnippet, onMount } from 'svelte'

interface Avatar<Props> {
  renderToString(): string
  mount(root: { svg: SVGSVGElement }): { update(props: Props): void; destroy(): void }
}

function renderSvg<Props>(avatar: Avatar<Props>, initial: Props) {
  let svg: SVGSVGElement
  let mounted: ReturnType<typeof avatar.mount> | undefined

  // Hydration reuses the server SVG. A client mount only needs the root before the player draws.
  const root = createRawSnippet(() => ({
    render: () => (typeof window === 'undefined' ? avatar.renderToString() : '<svg></svg>'),
    setup(element) {
      svg = element as SVGSVGElement
    },
  }))

  onMount(() => {
    mounted = avatar.mount({ svg })
    return mounted.destroy
  })

  function update(next: Props) {
    if (next !== initial) {
      mounted?.update(next)
    }
  }

  return {
    root,
    update,
    get svg() {
      return svg
    },
  }
}

export { renderSvg }
