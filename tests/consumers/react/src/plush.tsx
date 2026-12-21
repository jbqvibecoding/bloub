import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PlushBot } from '@meowsora/bloub-react/plush'
import type { PlushCharacterId } from '@meowsora/bloub-react/plush'

function PlushAvatar() {
  const [character, setCharacter] = useState<PlushCharacterId>('nexo')

  return (
    <>
      <PlushBot character={character} size={96} transition="warp" />
      <button onClick={() => setCharacter(character === 'nexo' ? 'vita' : 'nexo')}>Switch character</button>
    </>
  )
}

createRoot(document.getElementById('app')!).render(<PlushAvatar />)
