import { createSignal } from 'solid-js'
import { render } from '@solidjs/web'
import { BloubBot } from '@meowsora/bloub-solid'
import type { BloubBotRef, StateId } from '@meowsora/bloub-solid'

function FlatAvatar() {
  const [state, setState] = createSignal<StateId>('idle')
  const [avatar, setAvatar] = createSignal<BloubBotRef>()

  return (
    <>
      <BloubBot ref={setAvatar} shape="ghost" size={96} follow onStateChange={setState} />
      <button onClick={() => avatar()?.seek(state() === 'idle' ? 1 : 0)}>Toggle thinking</button>
      <output>{state()}</output>
    </>
  )
}

render(() => <FlatAvatar />, document.getElementById('app')!)
