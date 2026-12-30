// The other modules already need the polyfills while they load.
import './polyfills.js'
import { connectHost, connectPad, connectPicker } from '../src/bridge.js'
import type { HostWindow } from '../src/bridge.js'

const target = document.getElementById('avatar')!
const host: HostWindow = window

if (host.agentDoodlePadOptions) {
  target.id = 'pad'
  connectPad(target)
} else if (host.agentStylePickerOptions) {
  target.id = 'styles'
  connectPicker(target)
} else {
  connectHost(target)
}
