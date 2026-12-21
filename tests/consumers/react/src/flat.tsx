import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BloubBot } from '@meowsora/bloub-react'
import type { BloubBotRef, StateId } from '@meowsora/bloub-react'

function FlatAvatar() {
  const avatar = useRef<BloubBotRef>(null)
  const [state, setState] = useState<StateId>('idle')

  return (
    <>
      <BloubBot ref={avatar} shape="ghost" size={96} follow onStateChange={setState} />
      <button onClick={() => avatar.current?.seek(state === 'idle' ? 1 : 0)}>Toggle thinking</button>
      <output>{state}</output>
    </>
  )
}

createRoot(document.getElementById('app')!).render(<FlatAvatar />)
