import { defineAgentAvatar } from './element.js'
import { defineAgentStylePicker } from './picker-element.js'

// Loading this module is enough to use <agent-avatar> and <agent-style-picker> in plain HTML.
defineAgentAvatar()
defineAgentStylePicker()

export type { AgentAvatarElement } from './element.js'
export type { AgentStylePickerElement, StylePickEvent } from './picker-element.js'
