/** What the agent is doing. */
type AgentState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'working'
  | 'speaking'
  | 'asking'
  | 'notify'
  | 'success'
  | 'failed'
  | 'asleep'

/** Colors the wire and the pom-pom can take. The order matches `WirePose.tones`. */
type Tone = 'coat' | 'pom' | 'live' | 'notify' | 'asking' | 'failed' | 'success'

/** Shape of one eye. Lengths are in body units and angles in degrees. */
interface EyeLook {
  width: number
  height: number
  /** Clockwise rotation. */
  tilt: number
  /** Curve of the eye. Positive smiles upward, and negative closes downward. */
  bend: number
  /** Share of the height hidden by the upper lid. */
  lid: number
  /** Slope of the lid. Positive drops toward the right. */
  slant: number
}

/** Rest pose of a state, before loops, pointer input and physics. */
interface StateLook {
  label: string
  /** Direction of the face in degrees. Positive pitch looks up. */
  yaw: number
  pitch: number
  roll: number
  /** How closely the eyes follow the pointer, from 0 to 1. */
  follow: number
  eyes: readonly [EyeLook, EyeLook]
  /** Tilt of the body in degrees, around the feet. */
  tilt: number
  /** Width and height of the body relative to rest. */
  width: number
  height: number
  /** Forward dip that lowers the head. */
  dip: number
  /** Depth of a breath and its length in seconds. */
  breath: number
  breathTime: number
  /** Fiber length, how far it lies down and overall brightness, relative to rest. */
  puff: number
  lay: number
  exposure: number
  wire: Tone
  pom: Tone
}

const TONES: readonly Tone[] = ['coat', 'pom', 'live', 'notify', 'asking', 'failed', 'success']

function eye(width: number, height: number, look: Partial<EyeLook> = {}): EyeLook {
  return {
    width,
    height,
    tilt: 0,
    bend: 0,
    lid: 0,
    slant: 0,
    ...look,
  }
}

function pair(left: EyeLook, right: EyeLook = left): readonly [EyeLook, EyeLook] {
  return [left, right]
}

const REST: StateLook = {
  label: 'Idle',
  yaw: 0,
  pitch: 0,
  roll: 0,
  follow: 1,
  eyes: pair(eye(0.23, 0.36)),
  tilt: 0,
  width: 1,
  height: 1,
  dip: 0,
  breath: 0.012,
  breathTime: 3.6,
  puff: 1,
  lay: 1,
  exposure: 1,
  wire: 'coat',
  pom: 'pom',
}

const STATES: Record<AgentState, StateLook> = {
  idle: REST,
  listening: {
    ...REST,
    label: 'Listening',
    pitch: 3,
    follow: 0.5,
    eyes: pair(eye(0.25, 0.43)),
    width: 0.97,
    height: 1.05,
    breath: 0.006,
    puff: 1.06,
    lay: 0.9,
    pom: 'live',
  },
  thinking: {
    ...REST,
    label: 'Thinking',
    yaw: 17,
    pitch: 17,
    roll: -4,
    follow: 0.15,
    eyes: pair(eye(0.22, 0.33), eye(0.22, 0.29, { lid: 0.1 })),
    tilt: 3,
    breathTime: 3.2,
    pom: 'coat',
  },
  working: {
    ...REST,
    label: 'Working',
    pitch: -9,
    follow: 0.12,
    eyes: pair(eye(0.245, 0.33, { lid: 0.32, slant: 3 }), eye(0.245, 0.33, { lid: 0.32, slant: -3 })),
    width: 1.015,
    height: 0.985,
    dip: 0.012,
    breath: 0.006,
    breathTime: 2.4,
  },
  speaking: {
    ...REST,
    label: 'Speaking',
    pitch: 2,
    follow: 0.5,
    eyes: pair(eye(0.235, 0.35)),
    breath: 0.004,
    puff: 1.04,
  },
  asking: {
    ...REST,
    label: 'Needs you',
    pitch: 2,
    roll: -7,
    follow: 0.5,
    eyes: pair(eye(0.22, 0.31), eye(0.255, 0.43)),
    tilt: -5,
    width: 0.985,
    height: 1.025,
    breath: 0.008,
    wire: 'asking',
    pom: 'asking',
  },
  notify: {
    ...REST,
    label: 'New message',
    pitch: 4,
    follow: 0.6,
    eyes: pair(eye(0.265, 0.45)),
    width: 0.98,
    height: 1.035,
    breath: 0.008,
    breathTime: 3,
    puff: 1.05,
    pom: 'notify',
  },
  success: {
    ...REST,
    label: 'Done',
    pitch: 4,
    follow: 0.4,
    eyes: pair(eye(0.3, 0.125, { bend: 0.1 })),
    puff: 1.12,
    lay: 0.85,
    exposure: 1.05,
    wire: 'success',
    pom: 'success',
  },
  failed: {
    ...REST,
    label: 'Failed',
    pitch: -11,
    follow: 0.25,
    eyes: pair(
      eye(0.235, 0.35, { tilt: 4, lid: 0.3, slant: -33 }),
      eye(0.235, 0.35, { tilt: -4, lid: 0.3, slant: 33 }),
    ),
    width: 1.045,
    height: 0.94,
    dip: 0.02,
    breath: 0.02,
    breathTime: 4.4,
    puff: 0.9,
    lay: 1.18,
    exposure: 0.86,
    wire: 'failed',
    pom: 'failed',
  },
  asleep: {
    ...REST,
    label: 'Asleep',
    pitch: -13,
    roll: 3,
    follow: 0,
    eyes: pair(eye(0.29, 0.095, { bend: -0.085 })),
    tilt: 1.5,
    width: 1.075,
    height: 0.9,
    dip: 0.015,
    breath: 0.032,
    breathTime: 4.8,
    puff: 0.96,
    lay: 1.12,
    exposure: 0.9,
  },
}

/** Every state, in the order an agent usually meets them. */
const STATE_IDS = Object.keys(STATES) as readonly AgentState[]

/** Whether a value names one of the built-in states. */
function isAgentState(value: unknown): value is AgentState {
  return typeof value === 'string' && Object.hasOwn(STATES, value)
}

export { STATES, STATE_IDS, TONES, isAgentState }
export type { AgentState, EyeLook, StateLook, Tone }
