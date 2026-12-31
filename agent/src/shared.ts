import { DetailControl } from './detail.js'
import { createFurPool } from './gl/pool.js'

/** What everything on the page that shows the character has in common. */
const shared = {
  pool: createFurPool(),
  control: new DetailControl(),
}

let users = 0

/** Take part in the shared renderer. Call the result once to leave. */
function joinShared() {
  users++

  return () => {
    // Browsers limit the number of live WebGL contexts, so return this one with its last user.
    if (--users === 0) {
      shared.pool.release()
      shared.control = new DetailControl()
    }
  }
}

export { joinShared, shared }
