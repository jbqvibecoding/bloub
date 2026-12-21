import { PlushBot } from '@meowsora/bloub/plush'
import type { PlushCharacterId } from '@meowsora/bloub/plush'

let character: PlushCharacterId = 'nexo'
const avatar = new PlushBot({
  target: document.getElementById('app')!,
  character,
  size: 96,
  transition: 'warp',
})

document.querySelector('button')!.addEventListener('click', () => {
  character = character === 'nexo' ? 'vita' : 'nexo'
  avatar.update({ character })
})

window.addEventListener('pagehide', avatar.destroy)
