import { BloubBot } from '@meowsora/bloub'

const state = document.querySelector('output')!
const avatar = new BloubBot({
  target: document.getElementById('app')!,
  shape: 'ghost',
  size: 96,
  follow: true,
  onStateChange(next) {
    state.value = next
  },
})

document.querySelector('button')!.addEventListener('click', () => {
  avatar.seek(state.value === 'idle' ? 1 : 0)
})

window.addEventListener('pagehide', avatar.destroy)
