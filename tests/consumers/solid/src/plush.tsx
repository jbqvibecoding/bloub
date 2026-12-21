import { createSignal } from 'solid-js'
import { render } from '@solidjs/web'
import { PlushBot } from '@meowsora/bloub-solid/plush'
import type { PlushCharacterId } from '@meowsora/bloub-solid/plush'

function PlushAvatar() {
  const [character, setCharacter] = createSignal<PlushCharacterId>('nexo')

  return (
    <>
      <PlushBot character={character()} size={96} transition="warp" />
      <button onClick={() => setCharacter(character() === 'nexo' ? 'vita' : 'nexo')}>
        Switch character
      </button>
    </>
  )
}

render(() => <PlushAvatar />, document.getElementById('app')!)
