// The other modules already need the polyfills while they load.
import './polyfills.js'
import { connectHost } from '../src/bridge.js'

connectHost(document.getElementById('avatar')!)
