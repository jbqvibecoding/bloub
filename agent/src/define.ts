import { defineAgentAvatar } from './element.js'
import { defineAgentDoodlePad } from './pad-element.js'
import { defineAgentStylePicker } from './picker-element.js'

// Loading this module is enough to use <agent-avatar>, <agent-doodle-pad> and <agent-style-picker> in plain
// HTML.
defineAgentAvatar()
defineAgentDoodlePad()
defineAgentStylePicker()

export type { AgentAvatarElement } from './element.js'
export type { AgentDoodlePadElement, DoodleEvent, DoodleFileEvent } from './pad-element.js'
export type { AgentStylePickerElement, StylePickEvent } from './picker-element.js'
