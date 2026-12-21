import { createComponent, createSignal, flush } from 'solid-js'
import { hydrate, render } from '@solidjs/web'
import { BloubBot } from '@meowsora/bloub-solid'
import type { BloubBotRef, StateId } from '@meowsora/bloub-solid'

function FlatAvatar() {
  const [state, setState] = createSignal<StateId>('idle')
  const [avatar, setAvatar] = createSignal<BloubBotRef>()

  return (
    <>
      <BloubBot
        ref={setAvatar}
        shape="ghost"
        size={96}
        color={state() === 'thinking' ? 'purple' : undefined}
        follow
        onStateChange={setState}
      />
      <button onClick={() => avatar()?.seek(state() === 'idle' ? 1 : 0)}>Toggle thinking</button>
      <output>{state()}</output>
    </>
  )
}

const target = document.getElementById('server')!
const svg = target.querySelector('svg')!
const [size, setSize] = createSignal(48)
const dispose = hydrate(
  () =>
    createComponent(BloubBot, {
      frozenAt: 0,
      get size() {
        return size()
      },
    }),
  target,
)
flush()
setSize(72)
flush()
if (
  target.childElementCount !== 1 ||
  target.firstElementChild !== svg ||
  svg.getAttribute('width') !== '72'
) {
  throw new Error('Hydration did not update the original SVG')
}

dispose()
flush()
if (target.firstElementChild) {
  throw new Error('Hydrated SVG survived unmount')
}

render(() => <FlatAvatar />, document.getElementById('app')!)
