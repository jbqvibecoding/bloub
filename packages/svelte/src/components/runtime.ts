import { createRawSnippet, onMount } from 'svelte'
import { renderRoot } from '#svg-root'

interface Avatar<Props> {
  renderToString(): string
  disconnect?(): void
  mount(root: { svg: SVGSVGElement }): { update(props: Props): void; destroy(): void }
}

function renderSvg<Props>(avatar: Avatar<Props>, initial: Props) {
  let svg: SVGSVGElement
  let mounted: ReturnType<typeof avatar.mount> | undefined
  let destroyed = false

  const root = createRawSnippet(() => ({
    render: () => renderRoot(avatar),
    setup(element) {
      svg = element as SVGSVGElement
      return destroy
    },
  }))

  // The snippet can be removed before onMount runs or while the first callback runs.
  function destroy() {
    destroyed = true
    if (mounted) {
      mounted.destroy()
    } else {
      avatar.disconnect?.()
    }
  }

  onMount(() => {
    mounted = avatar.mount({ svg })
    if (destroyed) {
      mounted.destroy()
    }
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
