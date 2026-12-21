import { flushSync, hydrate, mount, unmount } from 'svelte'
import { fromStore, writable } from 'svelte/store'
import { BloubBot } from '@meowsora/bloub-svelte'
import Flat from './Flat.svelte'

const target = document.getElementById('server')!
const svg = target.querySelector('svg')!
const size = fromStore(writable(48))
const avatar = hydrate(BloubBot, {
  target,
  recover: false,
  props: {
    frozenAt: 0,
    get size() {
      return size.current
    },
  },
})
flushSync()
size.current = 72
flushSync()
if (
  target.childElementCount !== 1 ||
  target.firstElementChild !== svg ||
  svg.getAttribute('width') !== '72'
) {
  throw new Error('Hydration did not update the original SVG')
}

await unmount(avatar)
if (target.firstElementChild) {
  throw new Error('Hydrated SVG survived unmount')
}

mount(Flat, { target: document.getElementById('app')! })
