// The other modules already need the polyfills while they load.
import './polyfills.js'
import { connectHost, connectPicker } from '../src/bridge.js'
import type { HostWindow } from '../src/bridge.js'

const target = document.getElementById('avatar')!
const host: HostWindow = window

if (host.agentStylePickerOptions) {
  target.id = 'styles'
  connectPicker(target)
} else {
  connectHost(target)
}
