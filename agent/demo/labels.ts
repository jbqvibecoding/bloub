import type {
  AgentMaterial,
  AgentShape,
  AgentState,
  DoodlePadLabels,
  StylePickerLabels,
} from '../src/index.js'

interface StateText {
  name: string
  /** When an app should show the state, and what people see. */
  when: string
  /** What the agent says in the sample conversation. */
  line: string
}

const STATES: Record<AgentState, StateText> = {
  idle: {
    name: 'Idle',
    when: 'Nothing to do. It breathes, blinks and looks around.',
    line: 'What can I do for you?',
  },
  listening: {
    name: 'Listening',
    when: 'The microphone is open. The sound waves open with the voice.',
    line: 'Listening…',
  },
  thinking: {
    name: 'Thinking',
    when: 'The request arrived, but there is no output yet.',
    line: 'Let me see…',
  },
  working: {
    name: 'Working',
    when: 'Tools are running. The ring fills when the progress is known.',
    line: 'Looking for a free table…',
  },
  speaking: {
    name: 'Speaking',
    when: 'The answer is streaming or being read aloud.',
    line: 'Booked: Friday at 7 pm, table for four.',
  },
  asking: {
    name: 'Needs you',
    when: 'It cannot go on without you. It nudges until you answer.',
    line: 'They want a $20 deposit. Shall I pay it?',
  },
  notify: {
    name: 'New message',
    when: 'A result is waiting. The ball stays until you open it.',
    line: 'Your table is confirmed.',
  },
  success: {
    name: 'Done',
    when: 'The task just finished. Two or three seconds are enough.',
    line: 'All done!',
  },
  failed: {
    name: 'Failed',
    when: 'The task stopped with an error.',
    line: 'The booking did not go through.',
  },
  asleep: {
    name: 'Asleep',
    when: 'Offline, paused or outside working hours.',
    line: 'Back at 9 am.',
  },
}

const SHAPE_NAMES: Record<AgentShape, string> = {
  round: 'Round',
  circle: 'Circle',
  squircle: 'Squircle',
  hexagon: 'Hexagon',
  cushion: 'Cushion',
  triangle: 'Triangle',
  capsule: 'Capsule',
  cloud: 'Cloud',
  droplet: 'Droplet',
  ghost: 'Ghost',
  jellyfish: 'Jellyfish',
  octopus: 'Octopus',
}

const MATERIAL_NAMES: Record<AgentMaterial, string> = {
  fur: 'Fur',
  plush: 'Plush',
  curly: 'Curly',
  velvet: 'Velvet',
  clay: 'Clay',
  jelly: 'Jelly',
}

const COAT_NAMES: Record<string, string> = {
  style: 'Colors of the art style',
  blue: 'Blue',
  coral: 'Coral',
  green: 'Green',
  violet: 'Violet',
  honey: 'Honey',
  cream: 'Cream',
  charcoal: 'Charcoal',
}

/** Texts of the list of art styles. It brings its own in English, so only translations go here. */
const PICKER_LABELS: Partial<StylePickerLabels> = {}

/** Translations of the drawing pad. */
const PAD_LABELS: Partial<DoodlePadLabels> = {}

const TEXT = {
  agent: 'Agent',
  request: 'Book a table for four on Friday evening.',
  allow: 'Pay',
  deny: 'Not now',
  run: 'Run a sample task',
  stop: 'Stop',
  draw: 'Draw your own',
  edit: 'Change the drawing',
  done: 'Done',
}

/** Name of the agent with its state, for notifications and screen readers. */
function describe(state: AgentState) {
  return `${TEXT.agent}: ${STATES[state].name}`
}

export { COAT_NAMES, MATERIAL_NAMES, PAD_LABELS, PICKER_LABELS, SHAPE_NAMES, STATES, TEXT, describe }
