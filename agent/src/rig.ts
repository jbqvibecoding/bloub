import { TAU, clamp, createRng, eyePoses, lerp, loopNoise } from '@meowsora/bloub-core/internal'
import { GROUND } from './body.js'
import { createFigure } from './figure.js'
import { GLYPHS, RING, placeBall, traceWire } from './glyphs.js'
import { EXPOSURE, MAX_STROKES, WIRE_POINTS, deform } from './pose.js'
import { STEP, Spring, motion } from './springs.js'
import { STATES, TONES } from './states.js'
import type { Figure } from './figure.js'
import type { Pose, WirePose } from './pose.js'
import type { Motion } from './springs.js'
import type { AgentState, EyeLook, Tone } from './states.js'

/** A short reaction that plays over the current state. */
type Gesture = 'hello' | 'nod' | 'shake'

interface Vector {
  x: number
  y: number
}

/** Everything the outside world can tell the rig. */
interface RigInput {
  /** Shape and material. Defaults to the round body with fur. */
  figure?: Figure
  state: AgentState
  /** Completed share of the current task from 0 to 1, or `null` when unknown. */
  progress: number | null
  /** Loudness of the microphone or the voice from 0 to 1, or `null` to imitate it. */
  level: number | null
  /** Direction toward the pointer from -1 to 1 on each axis, or `null` when it is away. */
  look: Vector | null
  /** Finger position on the body in body units, or `null` when released. */
  press: Vector | null
  /** Stand upright and hold the breath, so that a hand can work on the body. */
  still?: boolean
  /** Show each state as a still pose. */
  reduced: boolean
  /** Enlarge the eyes and the antenna so they survive small sizes. */
  optics: Optics
}

interface Optics {
  eyes: number
  wires: number
  /** Raise the eyes toward the top of the head, from 0 to 1. */
  peek?: number
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  tone: number
  age: number
  life: number
}

type EyeKey = keyof EyeLook

const DEGREE = Math.PI / 180

const EYE_KEYS: readonly EyeKey[] = ['width', 'height', 'tilt', 'bend', 'lid', 'slant']

const SPARKS = 7

const SNORES = 3

/** Half of the angle that each sound wave covers, in radians. */
const WAVE_SPAN = 0.8

/** Seconds of nodding off before the eyes stay closed. */
const NOD_OFF = 1.5

/** Share of its height that the body loses while its shape or material changes. */
const FOLD = 0.42

/** Seconds from the start of a change until the body is flat enough to swap it. */
const FOLD_TIME = 0.15

// Moments that read well when a state is shown as a still.
const STILLS: Record<AgentState, number> = {
  idle: 0,
  listening: 0.12,
  thinking: 0.2,
  working: 0,
  speaking: 0.3,
  asking: 0,
  notify: 0,
  success: 0,
  failed: 0,
  asleep: 2.6,
}

const FACE = motion(0.26, 0.24)

const BODY = motion(0.5, 0.3)

/** Slow settling for a body that is falling asleep. */
const DROWSY = motion(1.5, 0.1)

const SOFT = motion(0.42)

const FOLDING = motion(0.24)

const UNFOLDING = motion(0.42, 0.45)

/** The root of the antenna hides behind a lower head before the body shrinks to it. */
const DUCKING = motion(0.16)

const RISING = motion(0.3, 0.3)

// The tip of the antenna is lighter, so it arrives later and swings longer.
const WHIP: readonly Motion[] = Array.from({ length: WIRE_POINTS }, (_, i) => {
  const u = i / (WIRE_POINTS - 1)

  return motion(lerp(0.34, 0.56, u), lerp(0.22, 0.42, u))
})

/**
 * Where a drawing differs from the other bodies: the place of the top of the head, the height above it,
 * the place of the foot, the slide of the face, and the changes of both eyes.
 */
function listPlaces({ clay, face: { drawn } }: Figure): number[] {
  return [
    clay?.crown ?? 0,
    clay?.ridge ?? 0,
    clay?.foot ?? 0,
    drawn?.rise ?? 0,
    ...(drawn
      ? [drawn.left, drawn.right].flatMap(({ x, y, size, turn }) => [x, y, size, turn])
      : [0, 0, 1, 0, 0, 0, 1, 0]),
  ]
}

/** Rise and fall within the first part of each cycle. */
function pulse(cycle: number, share: number) {
  const t = ((cycle % 1) + 1) % 1

  return t < share ? Math.sin((t / share) * Math.PI) ** 2 : 0
}

/** Imitate the loudness of a voice: about four syllables per second in short phrases. */
function murmur(time: number) {
  const phrase = clamp(loopNoise(time, 3.9, 0.7) * 1.8 + 0.9)
  const syllable = 0.5 + 0.5 * Math.sin(TAU * 4.1 * time + 1.7 * Math.sin(TAU * 0.9 * time))

  return phrase * (0.2 + 0.8 * syllable) * (0.8 + 0.2 * loopNoise(time, 1.3, 2))
}

function createWire(): WirePose {
  const wire: WirePose = {
    points: new Float32Array(WIRE_POINTS * 4),
    length: 0,
    radius: 0,
    alpha: 0,
    rooted: 0,
    swayX: 0,
    swayY: 0,
    tones: new Float32Array(TONES.length),
  }
  wire.tones[0] = 1

  return wire
}

/**
 * Turn agent states into poses. The simulation runs in fixed steps and never reads a clock, so the
 * same input always gives the same motion.
 */
class Rig {
  /** Latest pose. The object is reused between frames. */
  readonly pose: Pose
  #state: AgentState
  #input: RigInput
  #random: () => number
  #time = 0
  #since = 0
  #carry = 0
  #queue: { at: number; run: () => void }[] = []

  // Shape and material. The next one waits until the body is flat.
  #figure: Figure
  #next: Figure | null = null
  #swapAt = 0
  #fold = new Spring(0, FOLDING)
  #top: Spring
  #base: Spring
  #faceY: Spring
  #faceWidth: Spring
  #faceHeight: Spring
  #faceEyes: Spring
  /** Values of `listPlaces`. */
  #places: readonly Spring[]

  // Body
  #tilt = new Spring(0, BODY)
  #sway = new Spring(0, motion(0.34, 0.5))
  #width = new Spring(1, BODY)
  #height = new Spring(1, BODY)
  #dip = new Spring(0, BODY)
  #squash = new Spring(0, motion(0.4, 0.58))
  #breath = new Spring(0, SOFT)
  #breathPhase = 0
  #lift = 0
  #rise = 0
  #still = new Spring(0, motion(0.16))

  // Face
  #yaw = new Spring(0, motion(0.24, 0.1))
  #pitch = new Spring(0, motion(0.24, 0.1))
  #roll = new Spring(0, motion(0.4, 0.2))
  #turnX = new Spring(0, motion(0.55, 0.15))
  #turnY = new Spring(0, motion(0.55, 0.15))
  #eyes = [0, 1].map(
    (side) =>
      new Map(
        EYE_KEYS.map((key) => [key, new Spring(STATES.idle.eyes[side as 0 | 1][key], FACE)] as const),
      ),
  )
  #glance = { yaw: 0, pitch: 0, until: 0, step: 0 }
  #blinkAt = 1.6
  #blink = 1
  #joy = new Spring(0, motion(0.24, 0.1))
  #joyUntil = 0
  #petting = 0

  // Coat
  #puff = new Spring(1, motion(0.44, 0.5))
  #lay = new Spring(1, SOFT)
  #exposure = new Spring(EXPOSURE, SOFT)
  #lagX = new Spring(0, motion(0.38, 0.6))
  #lagY = new Spring(0, motion(0.38, 0.6))
  #press = new Spring(0, motion(0.22, 0.34))
  #pressX = 0
  #pressY = 0
  #stroke = 0

  // Loops fade in and out while their phases keep running
  #level = 0
  #loops = {
    listen: new Spring(0, SOFT),
    think: new Spring(0, motion(0.36, 0.3)),
    work: new Spring(0, SOFT),
    speak: new Spring(0, SOFT),
    sleep: new Spring(0, motion(0.9)),
    track: new Spring(0, SOFT),
  }
  #ripplePhase = 0
  #swirlAngle = 0
  #wave = 0

  // Antenna
  #angles = WHIP.map((kind, i) => new Spring(GLYPHS.idle.angles[i]! * DEGREE, kind))
  #wireX = new Spring(GLYPHS.idle.x, motion(0.36, 0.2))
  #wireY = new Spring(GLYPHS.idle.y, motion(0.36, 0.2))
  #wireLength = new Spring(GLYPHS.idle.length, motion(0.36, 0.24))
  #wireRadius = new Spring(GLYPHS.idle.radius, SOFT)
  #attach = new Spring(1, SOFT)
  #floatX = new Spring(0, motion(0.5, 0.45))
  #floatY = new Spring(0, motion(0.5, 0.45))
  #spin = new Spring(0, motion(0.6, 0.1))
  #swing = new Spring(0, motion(0.52, 0.72))
  #crownX = 0
  #crownSpeed = 0
  /** Height of the head as far as the shape and the fold decide it. */
  #perch = 0
  #pomX = new Spring(0, motion(0.38, 0.3))
  #pomY = new Spring(0, motion(0.38, 0.3))
  #pomRadius = new Spring(GLYPHS.idle.pomRadius, motion(0.4, 0.5))
  #pomAnchor: Vector = { x: 0, y: 0 }

  #wires = {
    track: createWire(),
    main: createWire(),
    pom: createWire(),
    left: createWire(),
    right: createWire(),
  }
  #sparkWires = Array.from({ length: SPARKS }, createWire)
  #snoreWires = Array.from({ length: SNORES }, createWire)
  #sparks: Spark[] = []

  constructor(input: RigInput, seed = 0x5eed) {
    this.#input = input
    this.#state = input.state
    this.#random = createRng(seed)
    this.#figure = input.figure ?? createFigure()
    const { top, base, face } = this.#figure
    this.#top = new Spring(top, RISING)
    this.#base = new Spring(base, motion(0.3, 0.2))
    this.#faceY = new Spring(face.y, motion(0.3, 0.2))
    this.#faceWidth = new Spring(face.width, motion(0.3, 0.2))
    this.#faceHeight = new Spring(face.height, motion(0.3, 0.2))
    this.#faceEyes = new Spring(face.eyes, motion(0.3, 0.2))
    this.#places = listPlaces(this.#figure).map((place) => new Spring(place, motion(0.3, 0.2)))
    const eyePose = () => ({
      x: 0,
      y: 0,
      ax: 1,
      ay: 0,
      bx: 0,
      by: 1,
      width: 0,
      height: 0,
      bend: 0,
      lid: 0,
      slant: 0,
      alpha: 1,
    })
    const { track, main, pom, left, right } = this.#wires

    this.pose = {
      figure: this.#figure,
      body: { x: 0, y: 0, roll: 0, lean: 0, bend: 0, dip: 0, sx: 1, sy: 1, turnX: 0, turnY: 0 },
      eyes: [eyePose(), eyePose()],
      fur: {
        length: 0,
        lay: 0,
        clump: 0,
        swayX: 0,
        swayY: 0,
        wind: 0,
        windPhase: 0,
        ripple: 0,
        ripplePhase: 0,
        swirl: 0,
        swirlAngle: 0,
        press: 0,
        pressX: 0,
        pressY: 0,
        strokes: new Float32Array(MAX_STROKES * 4),
        exposure: 1,
      },
      wires: [track, main, left, right, pom, ...this.#sparkWires, ...this.#snoreWires],
      shadow: { x: 0, width: 1, alpha: 0 },
    }

    this.#wires.pom.tones.fill(0)
    this.#wires.pom.tones[TONES.indexOf(STATES[input.state].pom)] = 1
    this.#wires.main.tones.fill(0)
    this.#wires.main.tones[TONES.indexOf(STATES[input.state].wire)] = 1
    this.settle()
  }

  get state() {
    return this.#state
  }

  /** Advance by some seconds and refresh `pose`. Long gaps are cut short. */
  advance(seconds: number, input: RigInput = this.#input): Pose {
    this.#input = input
    this.#change(input.figure ?? createFigure())

    if (input.reduced) {
      if (input.state !== this.#state) {
        this.#state = input.state
      }

      this.settle()

      return this.pose
    }

    if (input.state !== this.#state) {
      this.#enter(input.state)
    }

    this.#carry += Math.min(seconds, 0.1)

    while (this.#carry >= STEP) {
      this.#carry -= STEP
      this.#step()
    }

    this.#write()

    return this.pose
  }

  /** Jump to a representative still of the current state. */
  settle() {
    this.#wear(this.#next ?? this.#figure)
    this.#queue = []
    this.#sparks = []
    this.#time = 0
    this.#since = 10
    this.#blink = 1
    this.#blinkAt = Infinity
    this.#glance = { yaw: 0, pitch: 0, until: Infinity, step: 0 }
    this.#lift = 0
    this.#rise = 0
    this.#breathPhase = 0
    this.#level = this.#input.level ?? 0.55
    this.#aim()

    const still = STILLS[this.#state]
    this.#time = still
    this.#wave = -still * 11
    this.#ripplePhase = 1.4
    this.#swirlAngle = -0.8

    for (const spring of this.#springs()) {
      spring.value = spring.target
      spring.velocity = 0
    }

    if (this.#state === 'working' && this.#input.progress === null) {
      this.#spin.value = 0.6
      this.#spin.target = 0.6
    }

    this.#paint(this.#wires.main, STATES[this.#state].wire, 1)
    this.#paint(this.#wires.pom, STATES[this.#state].pom, 1)
    this.#crown()
    this.#floatX.value = this.#floatX.target
    this.#floatY.value = this.#floatY.target
    this.#pomAnchor = this.#anchor()
    this.#pomX.value = 0
    this.#pomY.value = 0
    this.#blinkAt = 1.2
    this.#glance.until = 0.8
    this.#write()
  }

  /** Play a short reaction without leaving the current state. */
  play(gesture: Gesture) {
    if (this.#input.reduced) {
      return
    }

    // Entering a state ends any gesture, so catch up with a change made just before.
    if (this.#input.state !== this.#state) {
      this.#enter(this.#input.state)
    }

    if (gesture === 'hello') {
      this.#joyUntil = this.#time + 1.7
      this.#jump(2.1)

      for (const [i, at] of [0.1, 0.38, 0.66, 0.94].entries()) {
        this.#after(at, () => {
          this.#swing.velocity += i % 2 ? -13 : 13
        })
      }
    } else if (gesture === 'nod') {
      for (const at of [0, 0.34]) {
        this.#after(at, () => {
          this.#pitch.velocity -= 330
          this.#squash.velocity -= 1.1
        })
      }
    } else {
      for (const [i, at] of [0, 0.15, 0.3, 0.45].entries()) {
        this.#after(at, () => {
          this.#yaw.velocity += i % 2 ? -520 : 520
          this.#sway.velocity += i % 2 ? -0.7 : 0.7
        })
      }
    }
  }

  /** Come up from the floor, with an antenna that still has to grow. */
  arise() {
    if (this.#input.reduced) {
      return
    }

    this.#fold.value = 1
    this.#fold.motion = UNFOLDING
    this.#wireLength.value = 0
    this.#pomRadius.value = 0
    this.#crown()
    this.#floatX.value = this.#floatX.target
    this.#floatY.value = this.#floatY.target
    this.#pomAnchor = this.#anchor()
    this.#blinkAt = this.#time
    this.#write()
  }

  /**
   * Take on a figure that a hand made out of the present one. It takes its place at once, and all that has
   * not changed stays where it is. `push` makes the body wobble.
   */
  reshape(figure: Figure, push = 1) {
    if (figure === this.#figure && !this.#next) {
      return
    }

    this.#wear(figure)
    this.#input = { ...this.#input, figure }
    this.#aim()

    const face = [this.#faceY, this.#faceWidth, this.#faceHeight, this.#faceEyes]

    for (const spring of [this.#top, this.#base, ...face, ...this.#places]) {
      spring.value = spring.target
      spring.velocity = 0
    }

    const [x] = deform(this.pose.body, this.#places[0]!.value, this.#top.value)
    this.#floatX.shift(x - this.#crownX)
    this.#crownX = x
    this.#crownSpeed = 0
    this.#squash.velocity -= 1.5 * push
    this.#puff.velocity += 2.4 * push
    this.#write()
  }

  /** Brush the coat from one point to another, in body units. */
  brush(from: Vector, to: Vector) {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const distance = Math.hypot(dx, dy)

    if (distance < 0.002 || this.#input.reduced) {
      return
    }

    const push = Math.min(1.7, distance * 9) / distance
    const { strokes } = this.pose.fur
    strokes.set([(from.x + to.x) / 2, (from.y + to.y) / 2, dx * push, dy * push], this.#stroke * 4)
    this.#stroke = (this.#stroke + 1) % MAX_STROKES
    this.#petting = Math.min(1.6, this.#petting + distance * 0.32)

    if (this.#petting > 0.9 && !['failed', 'asleep', 'asking'].includes(this.#state)) {
      this.#joyUntil = Math.max(this.#joyUntil, this.#time + 0.9)
    }
  }

  /** Trail behind while the whole character is moved, for example with its window, in body units. */
  carry(dx: number, dy: number) {
    if (this.#input.reduced) {
      return
    }

    const x = clamp(dx, -0.3, 0.3)
    const y = clamp(dy, -0.3, 0.3)
    this.#sway.velocity -= x * 7
    this.#swing.velocity -= x * 15
    this.#squash.velocity -= y * 2.4
    this.#lagX.velocity -= x * 26
    this.#lagY.velocity -= y * 26
  }

  *#springs(): Generator<Spring> {
    yield* [this.#fold, this.#top, this.#base]
    yield* [this.#faceY, this.#faceWidth, this.#faceHeight, this.#faceEyes]
    yield* this.#places
    yield* [this.#tilt, this.#sway, this.#width, this.#height, this.#dip, this.#squash, this.#breath]
    yield* [this.#yaw, this.#pitch, this.#roll, this.#turnX, this.#turnY, this.#joy]
    yield* [this.#puff, this.#lay, this.#exposure, this.#lagX, this.#lagY, this.#press, this.#still]
    yield* Object.values(this.#loops)
    yield* this.#angles
    yield* [this.#wireX, this.#wireY, this.#wireLength, this.#wireRadius, this.#attach]
    yield* [this.#floatX, this.#floatY, this.#spin, this.#swing, this.#pomX, this.#pomY, this.#pomRadius]

    for (const eye of this.#eyes) {
      yield* eye.values()
    }
  }

  #after(seconds: number, run: () => void) {
    this.#queue.push({ at: this.#time + seconds, run })
  }

  /** Crouch, then leave the floor at a speed in body units per second. */
  #jump(speed: number) {
    this.#squash.velocity -= speed * 0.95
    this.#after(0.12, () => {
      this.#rise = speed
      this.#squash.velocity += speed * 1.5
    })
  }

  /** Start to change into another figure, or turn around halfway. */
  #change(figure: Figure) {
    if (figure === (this.#next ?? this.#figure)) {
      return
    }

    if (figure === this.#figure) {
      this.#wear(figure)

      return
    }

    if (!this.#next) {
      this.#swapAt = this.#time + FOLD_TIME
      this.#fold.motion = FOLDING
      this.#top.motion = DUCKING

      // The eyes are closed while they move to their new place.
      this.#blinkAt = this.#time + FOLD_TIME * 0.4
    }

    this.#next = figure
  }

  /** Show a figure and let the body spring back. */
  #wear(figure: Figure) {
    this.#figure = figure
    this.#next = null
    this.pose.figure = figure
    this.#fold.motion = UNFOLDING
    this.#top.motion = RISING
    this.#squash.motion = motion(...figure.spring)
  }

  #enter(state: AgentState) {
    const before = this.#state
    this.#state = state
    this.#since = 0
    this.#queue = []
    this.#joyUntil = 0
    this.#glance = { yaw: 0, pitch: 0, until: this.#time + 0.7, step: 0 }

    // A blink hides the change of eye shape.
    if (before !== 'asleep' && state !== 'asleep') {
      this.#blinkAt = this.#time
    }

    // Unwind the ring to the nearest upright turn instead of spinning all the way back.
    if (before === 'working') {
      this.#spin.target = Math.ceil((this.#spin.value + this.#spin.velocity * 0.1) / TAU) * TAU
    } else if (state === 'working') {
      // Whole turns look the same. Drop them, but continue from any turn still in progress.
      this.#spin.shift(-Math.round(this.#spin.value / TAU) * TAU)
    }

    // Keep the pom-pom where it is while its anchor moves elsewhere.
    const old = this.#pomAnchor
    const next = this.#anchor()
    this.#pomX.value += old.x - next.x
    this.#pomY.value += old.y - next.y
    this.#pomAnchor = next

    const pace = state === 'asleep' ? DROWSY : BODY
    this.#width.motion = pace
    this.#height.motion = pace
    this.#dip.motion = pace
    this.#loops.sleep.motion = motion(state === 'asleep' ? 0.9 : 0.2)

    if (before === 'asleep') {
      this.#squash.velocity += 2.6
      this.#puff.velocity += 5
      this.#after(0.24, () => {
        this.#sway.velocity += 1.1
      })
      this.#after(0.36, () => {
        this.#sway.velocity -= 2
      })
      this.#after(0.48, () => {
        this.#sway.velocity += 1.6
      })
    }

    if (state === 'listening') {
      this.#squash.velocity += 1.3
    } else if (state === 'thinking') {
      this.#squash.velocity -= 0.7
    } else if (state === 'working') {
      this.#squash.velocity -= 1.3
    } else if (state === 'speaking') {
      this.#squash.velocity += 0.9
    } else if (state === 'asking') {
      this.#jump(1.3)
    } else if (state === 'notify') {
      this.#jump(1.5)
      this.#pomRadius.velocity += 0.8
    } else if (state === 'success') {
      this.#jump(2.3)
      this.#puff.velocity += 4
      this.#after(0.16, () => this.#burst())
    } else if (state === 'failed') {
      for (const [i, at] of [0.04, 0.17, 0.3, 0.43].entries()) {
        this.#after(at, () => {
          const side = i % 2 ? -1 : 1
          const fade = 1 - i * 0.18
          this.#yaw.velocity += side * 640 * fade
          this.#sway.velocity += side * 1.5 * fade
        })
      }
    }
  }

  #burst() {
    const center = { x: this.#floatX.value, y: this.#floatY.value - 0.45 }
    const tones = [6, 1, 6, 2, 6, 3, 1]
    this.#sparks = tones.map((tone, i) => {
      const angle = (-168 + (156 * (i + this.#random() * 0.7)) / (SPARKS - 0.65)) * DEGREE
      const speed = 1.5 + this.#random() * 0.9

      return {
        x: center.x + Math.cos(angle) * 0.12,
        y: center.y + Math.sin(angle) * 0.1,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.9,
        radius: 0.032 + this.#random() * 0.022,
        tone,
        age: 0,
        life: 0.62 + this.#random() * 0.35,
      }
    })
  }

  /** Decide where to look next and for how long. Angles are in degrees. */
  #look() {
    const random = this.#random
    const glance = this.#glance
    glance.step++

    function spread(amount: number) {
      return (random() * 2 - 1) * amount
    }

    function hold(yaw: number, pitch: number, least: number, most: number) {
      glance.yaw = yaw
      glance.pitch = pitch

      return lerp(least, most, random())
    }

    let seconds = 2

    if (this.#state === 'idle') {
      seconds =
        random() < 0.42 ? hold(spread(3), spread(2), 1.6, 3.6) : hold(spread(21), spread(8) + 1, 0.7, 2.2)
    } else if (this.#state === 'thinking') {
      // Drift along the ceiling, then cross to the other side.
      seconds =
        random() < 0.3 ? hold(-34 + spread(5), spread(3), 0.9, 1.7) : hold(spread(7), spread(5), 0.6, 1.5)
    } else if (this.#state === 'working') {
      // Read a line in short hops, then return. Every few lines, check on the user.
      const word = glance.step % 6

      if (word === 0 && random() < 0.3) {
        seconds = hold(spread(3), 13, 0.7, 1.1)
      } else {
        seconds = hold(-11 + word * 4.4, -glance.step % 12 > -6 ? 0 : -3, 0.15, 0.27)
      }
    } else if (this.#state === 'asking') {
      seconds = glance.step % 4 === 2 ? hold(spread(4), 19, 0.6, 0.9) : hold(spread(3), spread(2), 1.1, 2.1)
    } else if (this.#state === 'notify') {
      seconds = glance.step % 3 === 1 ? hold(spread(5), 23, 0.6, 1) : hold(spread(4), spread(2), 1.2, 2.2)
    } else if (this.#state === 'failed') {
      seconds = hold(spread(9), spread(2) - 1, 1.2, 2.6)
    } else if (this.#state === 'asleep' || this.#state === 'success') {
      seconds = hold(0, 0, 2, 3)
    } else {
      seconds = hold(spread(6), spread(3), 0.8, 2.2)
    }

    glance.until = this.#time + seconds
  }

  /** Point every spring at the current state. */
  #aim() {
    const { progress, look, press } = this.#input
    const state = this.#state
    const rest = STATES[state]
    const drowsy = state === 'asleep' && this.#since < NOD_OFF
    const glyph = GLYPHS[drowsy ? 'idle' : state]
    const joy = this.#joy.value
    const { base, face, top } = this.#next ?? this.#figure
    const places = listPlaces(this.#next ?? this.#figure)

    this.#fold.target = this.#next ? 1 : 0
    this.#top.target = Math.max(top, this.#figure.top)
    this.#base.target = base
    this.#faceY.target = face.y
    this.#faceWidth.target = face.width
    this.#faceHeight.target = face.height
    this.#faceEyes.target = face.eyes

    for (const [i, place] of this.#places.entries()) {
      place.target = places[i]!
    }

    this.#tilt.target = rest.tilt * DEGREE
    this.#width.target = rest.width
    this.#height.target = rest.height
    this.#dip.target = rest.dip
    this.#breath.target = rest.breath
    this.#puff.target = rest.puff + (state === 'speaking' || state === 'listening' ? this.#level * 0.07 : 0)
    this.#lay.target = rest.lay
    this.#exposure.target = rest.exposure * EXPOSURE

    let yaw = rest.yaw + this.#glance.yaw
    let pitch = rest.pitch + this.#glance.pitch

    if (look) {
      yaw = lerp(yaw, clamp(look.x, -1, 1) * 27, rest.follow)
      pitch = lerp(pitch, -clamp(look.y, -1, 1) * 19, rest.follow)
    }

    this.#yaw.target = yaw
    this.#pitch.target = pitch
    this.#roll.target = rest.roll
    this.#turnX.target = yaw
    this.#turnY.target = pitch
    this.#joy.target = this.#time < this.#joyUntil ? 1 : 0

    for (const [side, eye] of this.#eyes.entries()) {
      const shape = rest.eyes[side as 0 | 1]
      const smile = STATES.success.eyes[side as 0 | 1]

      for (const [key, spring] of eye) {
        spring.target = lerp(shape[key], smile[key], joy)
      }

      if (drowsy) {
        // The lids drop, struggle open once and give up.
        const struggle = this.#since > 0.7 && this.#since < 1.05
        eye.get('width')!.target = STATES.idle.eyes[0].width
        eye.get('height')!.target = 0.31
        eye.get('bend')!.target = 0
        eye.get('lid')!.target = struggle ? 0.34 : 0.68
      }
    }

    this.#press.target = press ? 1 : 0
    this.#still.target = this.#input.still ? 1 : 0

    if (press) {
      this.#pressX = press.x
      this.#pressY = press.y
    }

    const { listen, think, work, speak, sleep, track } = this.#loops
    listen.target = state === 'listening' ? 1 : 0
    think.target = state === 'thinking' ? 1 : 0
    work.target = state === 'working' ? 1 : 0
    speak.target = state === 'speaking' ? 1 : 0
    sleep.target = state === 'asleep' && !drowsy ? 1 : 0
    track.target = state === 'working' && progress !== null ? 1 : 0

    this.#wireX.target = glyph.x
    this.#wireY.target = glyph.y
    this.#wireRadius.target = glyph.radius
    this.#attach.target = glyph.attached ? 1 : 0
    this.#pomRadius.target = glyph.pomRadius

    if (state === 'working' && progress !== null) {
      // The wire closes the ring as the task completes.
      const arc = clamp(progress, 0.015, 1) * 360
      this.#wireLength.target = arc * DEGREE * RING.radius

      for (const [i, spring] of this.#angles.entries()) {
        spring.target = ((arc * i) / (WIRE_POINTS - 1)) * DEGREE
      }
    } else {
      this.#wireLength.target = glyph.length

      for (const [i, spring] of this.#angles.entries()) {
        spring.target = glyph.angles[i]! * DEGREE
      }
    }
  }

  #paint(wire: WirePose, tone: Tone, rate: number) {
    for (const [i, id] of TONES.entries()) {
      wire.tones[i]! += ((id === tone ? 1 : 0) - wire.tones[i]!) * rate
    }
  }

  #step() {
    const { level, progress } = this.#input
    const state = this.#state
    this.#time += STEP
    this.#since += STEP
    const time = this.#time

    while (this.#queue.length > 0) {
      const due = this.#queue.findIndex(({ at }) => at <= time)

      if (due < 0) {
        break
      }

      this.#queue.splice(due, 1)[0]!.run()
    }

    if (this.#next && time >= this.#swapAt) {
      this.#wear(this.#next)
    }

    // Follow the voice quickly and let go slowly.
    const heard =
      level ??
      (state === 'speaking' ? murmur(time) : state === 'listening' ? 0.2 + 0.1 * Math.sin(time * 4.4) : 0)
    this.#level += (clamp(heard) - this.#level) * (1 - Math.exp(-(heard > this.#level ? 26 : 8) * STEP))

    if (time >= this.#glance.until) {
      this.#look()
    }

    this.#aim()
    this.#steer(time)

    // Spin freely while the amount of work is unknown.
    if (state === 'working' && progress === null) {
      const speed = 5.4 * (1 + 0.35 * Math.sin(time * 2.3)) * clamp(this.#since / 0.35)
      this.#spin.shift(speed * STEP)
      this.#spin.velocity = speed
      this.#spin.target = this.#spin.value
    } else if (state === 'working') {
      this.#spin.target = Math.round(this.#spin.target / TAU) * TAU
    }

    for (const spring of this.#springs()) {
      if (spring === this.#spin && state === 'working' && progress === null) {
        continue
      }

      spring.step()
    }

    this.#fly()
    this.#crown()
    const rate = 1 - Math.exp(-10 * STEP)
    this.#paint(this.#wires.main, STATES[state].wire, rate)
    this.#paint(this.#wires.pom, STATES[state].pom, rate)

    // Keep the pom-pom on its anchor. The springs only carry it across when the anchor changes.
    this.#pomAnchor = this.#anchor()

    this.#breathPhase += (TAU / STATES[state].breathTime) * STEP
    this.#ripplePhase += (state === 'listening' ? -8 : 10) * STEP
    this.#swirlAngle += 2.7 * STEP
    this.#wave -= (9 + 4 * this.#level) * STEP
    this.#petting *= Math.exp(-0.9 * STEP)
    const { strokes } = this.pose.fur

    for (let i = 0; i < MAX_STROKES; i++) {
      strokes[i * 4 + 2]! *= Math.exp(-1.5 * STEP)
      strokes[i * 4 + 3]! *= Math.exp(-1.5 * STEP)
    }

    if (time >= this.#blinkAt) {
      const phase = (time - this.#blinkAt) / 0.19
      this.#blink = phase < 0.38 ? 1 - phase / 0.38 : (phase - 0.38) / 0.62

      if (phase >= 1) {
        this.#blink = 1
        this.#blinkAt = time + (this.#random() < 0.16 ? 0.12 : 1.9 + this.#random() * 3.4)
      }
    }
  }

  /** Add the rhythm of each state as pushes on the springs. */
  #steer(time: number) {
    const state = this.#state
    const since = this.#since

    if (state === 'speaking') {
      this.#squash.target = (this.#level - 0.3) * 0.075
    } else if (state === 'listening') {
      this.#squash.target = this.#level * 0.03
    } else if (state === 'working') {
      this.#squash.target = -0.018 * pulse(time * 2.6, 0.5)
      this.#sway.target = 0.012 * Math.sin(time * TAU * 1.3)
    } else {
      this.#squash.target = 0
    }

    if (state !== 'working') {
      this.#sway.target = 0
    }

    if (state === 'asking') {
      // Nudge the user until they answer.
      if (since > 1 && (since - 1) % 3.1 < STEP) {
        this.#jump(1.25)
        this.#swing.velocity += 7
      }
    } else if (state === 'notify') {
      if (since > 1.1 && (since - 1.1) % 3.4 < STEP) {
        this.#swing.velocity += 15
        this.#pomRadius.velocity += 0.9
      }
    } else if (state === 'success') {
      if (since > 0.66 && since - 0.66 < STEP) {
        this.#jump(1.4)
      }
    } else if (state === 'failed') {
      if (since > 2 && (since - 2) % 4.4 < STEP) {
        this.#squash.velocity -= 1.2
      }
    } else if (state === 'idle' && since > 4 && (since - 4) % 9.7 < STEP) {
      // A small fidget keeps a long wait from looking frozen.
      this.#swing.velocity += this.#random() < 0.5 ? -9 : 9
    }
  }

  #fly() {
    if (this.#lift > 0 || this.#rise > 0) {
      this.#rise -= 15 * STEP
      this.#lift += this.#rise * STEP

      if (this.#lift <= 0) {
        const impact = -this.#rise
        this.#lift = 0
        this.#rise = impact > 1.8 ? impact * 0.24 : 0
        this.#squash.velocity -= impact * 0.95
      }
    }

    for (const spark of this.#sparks) {
      spark.age += STEP
      spark.vy += 4.6 * STEP
      spark.vx *= Math.exp(-1.6 * STEP)
      spark.x += spark.vx * STEP
      spark.y += spark.vy * STEP
    }

    this.#sparks = this.#sparks.filter((spark) => spark.age < spark.life)
  }

  /** Place the body, then let the antenna and the coat lag behind the top of the head. */
  #crown() {
    const { body } = this.pose
    const press = Math.max(0, this.#press.value)

    // A hand that works on the body only leaves a dent.
    const free = 1 - clamp(this.#still.value)
    const push = press * free
    const breath = this.#breath.value * Math.sin(this.#breathPhase) * free
    const stretch = 1 + this.#squash.value + breath + clamp(this.#rise * 0.03, -0.05, 0.07)
    const pressed = 1 - 0.2 * push
    const fold = this.#fold.value
    body.x = 0
    body.y = -this.#lift
    body.roll = (this.#tilt.value * 0.45 + this.#sway.value * 0.35) * free - this.#pressX * push * 0.05
    body.lean = (this.#tilt.value * 0.4 + this.#sway.value * 0.5) * free - this.#pressX * push * 0.04
    body.bend = (this.#sway.value * 0.12 + this.#turnX.value * 0.0006) * free
    body.dip = this.#dip.value
    body.sx =
      ((this.#width.value * (1 + 0.12 * push)) / Math.sqrt(Math.max(0.5, stretch))) * (1 + 0.1 * fold)
    body.sy = this.#height.value * stretch * pressed * (1 - FOLD * fold)
    body.turnX = Math.sin(this.#turnX.value * DEGREE) * 0.3 * free
    body.turnY = -Math.sin(this.#turnY.value * DEGREE) * 0.24 * free

    const [crown, ridge] = this.#places as [Spring, Spring]
    const [x, y] = deform(body, crown.value, this.#top.value)
    const speed = (x - this.#crownX) / STEP
    const pull = speed - this.#crownSpeed

    if (this.#time > STEP) {
      this.#swing.velocity -= pull * 1.5
    }

    this.#crownX = x
    this.#crownSpeed = speed
    this.#lagX.target = -clamp(speed, -3, 3) * 0.3
    this.#lagY.target = clamp(this.#rise, -3, 3) * 0.2 - this.#squash.velocity * 0.1
    this.#floatX.target = x

    // The head carries floating symbols along while its shape changes.
    const perch = (GROUND - this.#top.value) * (1 - FOLD * fold)
    this.#floatY.shift(this.#perch - perch)
    this.#perch = perch

    // Symbols stay behind during a hop, which keeps them inside the canvas. They float above the
    // highest part of a drawing.
    this.#floatY.target = y + this.#lift * 0.75 - ridge.value * body.sy
  }

  /** Root of the wire and the point it turns around, in view space. */
  #root(): Vector {
    const { wires } = this.#input.optics
    const attach = this.#attach.value
    const [x, y] = deform(this.pose.body, this.#places[0]!.value, this.#top.value)

    return {
      x: lerp(this.#floatX.value, x, attach) + this.#wireX.value * lerp(wires, 1, attach),
      y: lerp(this.#floatY.value, y, attach) + this.#wireY.value * lerp(wires, 1, attach),
    }
  }

  #traceAntenna() {
    const { wires } = this.#input.optics
    const { main } = this.#wires
    const root = this.#root()
    const attach = this.#attach.value
    const spin = this.#spin.value
    const base = this.pose.body.roll * attach + this.pose.body.lean * attach * 0.6
    const listen = this.#loops.listen.value * this.#level
    const speak = this.#loops.speak.value
    const swing = this.#swing.value

    // Turn the whole stroke around the middle of the ring.
    const cx = this.#floatX.value + RING.x * wires
    const cy = this.#floatY.value + RING.y * wires
    const cos = Math.cos(spin)
    const sin = Math.sin(spin)
    const dx = root.x - cx
    const dy = root.y - cy
    const x = cx + dx * cos - dy * sin
    const y = cy + dx * sin + dy * cos

    traceWire(main, x, y, Math.max(0.001, this.#wireLength.value * wires), (i) => {
      const u = i / (WIRE_POINTS - 1)
      const wave = speak * (0.35 + 0.6 * this.#level) * Math.sin(TAU * 1.2 * u + this.#wave) * Math.sqrt(u)
      const buzz = listen * 0.16 * Math.sin(this.#time * 46 + u * 5) * u

      return this.#angles[i]!.value + spin + base + swing * u ** 1.3 + wave + buzz
    })

    // A wire that has been pulled into the head should not leave a stub.
    main.radius = Math.max(0, this.#wireRadius.value) * wires * clamp(this.#wireLength.value / 0.14)
    main.alpha = clamp(this.#wireLength.value / 0.06)
    main.rooted = clamp(attach)
    main.swayX = this.#lagX.value * 0.5
    main.swayY = this.#lagY.value * 0.5
  }

  #anchor(): Vector {
    this.#traceAntenna()
    const { pom } = GLYPHS[this.#state]
    const { wires } = this.#input.optics

    if (pom) {
      return {
        x: this.#floatX.value + pom[0] * wires,
        y: this.#floatY.value + pom[1] * wires,
      }
    }

    const { points } = this.#wires.main
    const tip = (WIRE_POINTS - 1) * 4
    const beyond = Math.max(0, this.#pomRadius.value) * 0.35

    return {
      x: points[tip]! + points[tip + 2]! * beyond,
      y: points[tip + 1]! + points[tip + 3]! * beyond,
    }
  }

  #write() {
    const { fur, shadow, body } = this.pose
    const { listen, work, speak } = this.#loops
    const { pile, trim } = this.#figure
    const press = Math.max(0, this.#press.value)
    this.#pomAnchor = this.#anchor()
    this.#writeEyes(press)
    this.#writeBits()

    fur.length = (pile?.length ?? 0) * trim * Math.max(0.4, this.#puff.value)
    fur.lay = clamp((pile?.lay ?? 0) * this.#lay.value)
    fur.clump = pile?.clump ?? 0
    fur.exposure = this.#exposure.value
    fur.swayX = this.#lagX.value
    fur.swayY = this.#lagY.value
    fur.wind = 0.07 + 0.03 * this.#puff.value
    fur.windPhase = this.#time
    fur.ripple = listen.value * (0.08 + 0.5 * this.#level) + speak.value * (0.04 + 0.62 * this.#level)
    fur.ripplePhase = this.#ripplePhase
    fur.swirl = work.value * 0.85
    fur.swirlAngle = this.#swirlAngle
    fur.press = press
    fur.pressX = this.#pressX
    fur.pressY = this.#pressY

    const height = clamp(this.#lift / 0.5)
    shadow.x = body.x + body.lean * 0.2 + this.#places[2]!.value * body.sx
    shadow.width = this.#base.value * body.sx * (1 - 0.3 * height)
    shadow.alpha = 0.36 * (1 - 0.6 * height)
  }

  #writeEyes(press: number) {
    const { optics } = this.#input
    const peek = optics.peek ?? 0
    const gaze = {
      yaw: this.#yaw.value * lerp(1, 0.7, peek),
      pitch: lerp(this.#pitch.value - 6, this.#pitch.value * 0.4 + 19, peek),
      roll: this.#roll.value,
    }
    const sockets = eyePoses(gaze, 1, 17)
    const { turnX, turnY } = this.pose.body
    const { drawn } = this.#figure.face
    const rise = this.#places[3]!.value

    for (const [side, eye] of this.#eyes.entries()) {
      const pose = this.pose.eyes[side as 0 | 1]
      const socket = sockets[side as 0 | 1]
      const get = (key: EyeKey) => eye.get(key)!.value
      const [shiftX, shiftY, share, turn] = this.#places
        .slice(4 + side * 4, 8 + side * 4)
        .map(({ value }) => value) as [number, number, number, number]
      const size = this.#faceEyes.value * share

      // Blinking squashes the eye. Closed and smiling eyes are already thin and barely change.
      const lid = 1 - this.#blink
      const squeeze = clamp(press * 0.9)
      const open = (1 - 0.88 * lid) * (1 - 0.72 * squeeze)
      const tilt = get('tilt') * DEGREE + turn
      const cos = Math.cos(tilt)
      const sin = Math.sin(tilt)
      pose.x = socket.x * this.#faceWidth.value + shiftX + turnX * rise
      pose.y = socket.y * this.#faceHeight.value + this.#faceY.value + shiftY + turnY * rise
      pose.ax = socket.a * cos + socket.c * sin
      pose.ay = socket.b * cos + socket.d * sin
      pose.bx = socket.c * cos - socket.a * sin
      pose.by = socket.d * cos - socket.b * sin
      pose.width =
        Math.max(0.02, get('width') * (1 + 0.1 * lid + 0.12 * squeeze)) * lerp(1, optics.eyes, 0.8) * size
      const height = Math.max(0.03, get('height')) * optics.eyes * size
      pose.height = Math.max(Math.min(height, 0.055 * optics.eyes * size), height * open)
      pose.bend = get('bend') * optics.eyes * size - 0.03 * lid * clamp(get('height') * 4 - 0.4)
      pose.lid = clamp(get('lid')) * open
      pose.slant = Math.tan(get('slant') * DEGREE)
      pose.alpha = 1
    }

    // Both eyes of a head that is seen from the side are the same one.
    if (drawn?.isSingle) {
      Object.assign(this.pose.eyes[1], this.pose.eyes[0])
    }
  }

  /** Place the pom-pom, the thinking dots, the sound waves, the ring track, the sparks and the snores. */
  #writeBits() {
    const { track, main, pom, left, right } = this.#wires
    const { wires } = this.#input.optics
    const think = clamp(this.#loops.think.value, 0, 1.2)
    const radius = Math.max(0, this.#pomRadius.value) * wires
    const x = this.#pomAnchor.x + this.#pomX.value
    const y = this.#pomAnchor.y + this.#pomY.value
    const beat = this.#time / 1.25

    for (const [i, dot] of [left, pom, right].entries()) {
      const bounce = pulse(beat - i * 0.15, 0.46) * clamp(think)
      const side = i - 1
      placeBall(
        dot,
        x + side * 0.31 * think * wires,
        y - bounce * 0.1 * wires + Math.abs(side) * 0.035 * think,
      )
      dot.radius = radius * (1 + bounce * 0.16) * (side ? clamp(think) : 1)
      dot.alpha = side ? clamp(think * 3) : clamp(radius / 0.03)
      dot.swayX = this.#lagX.value * 0.6
      dot.swayY = this.#lagY.value * 0.6 + bounce * 0.3

      if (side) {
        dot.tones.set(pom.tones)
      }
    }

    if (this.#loops.listen.value > 0.01) {
      pom.radius *= 1 + this.#loops.listen.value * this.#level * 0.34
    }

    // The dots become two sound waves once they have closed in on the ball. An open microphone must
    // never look like an unread message, not even in one color.
    const hearing = clamp((this.#loops.listen.value - 0.3) / 0.7) * clamp(1 - think * 8)

    if (hearing > 0.01) {
      const reach = pom.radius + (0.13 + 0.08 * this.#level) * wires

      for (const [middle, wave] of [
        [Math.PI, left],
        [0, right],
      ] as const) {
        const from = middle - WAVE_SPAN
        const turn = (2 * WAVE_SPAN) / (WIRE_POINTS - 1)
        traceWire(
          wave,
          x + Math.cos(from) * reach,
          y + Math.sin(from) * reach,
          2 * WAVE_SPAN * reach,
          (i) => from + Math.PI / 2 + turn * i,
        )
        wave.radius = 0.034 * wires * hearing
        wave.alpha = hearing
      }
    }

    const shown = clamp(this.#loops.track.value)
    track.alpha = shown * 0.3
    track.radius = shown > 0.01 ? 0.03 * wires : 0

    if (shown > 0.01) {
      const cx = this.#floatX.value + RING.x * wires
      const cy = this.#floatY.value + RING.y * wires
      const size = RING.radius * wires
      traceWire(track, cx, cy - size, TAU * size, (i) => (i / (WIRE_POINTS - 1)) * TAU)
      track.tones.set(main.tones)
    }

    for (const [i, wire] of this.#sparkWires.entries()) {
      const spark = this.#sparks[i]
      wire.alpha = 0

      if (spark) {
        const left_ = 1 - spark.age / spark.life
        placeBall(wire, spark.x, spark.y)
        wire.radius = spark.radius * wires * Math.min(1, spark.age * 14) * clamp(left_ * 2.4)
        wire.alpha = clamp(left_ * 4)
        wire.tones.fill(0)
        wire.tones[spark.tone] = 1
      }
    }

    this.#writeSnores(clamp(this.#loops.sleep.value))
  }

  #writeSnores(sleep: number) {
    const { wires } = this.#input.optics

    for (const [i, wire] of this.#snoreWires.entries()) {
      const cycle = (((this.#time / 4.2 + i / SNORES) % 1) + 1) % 1
      const fade = clamp(cycle * 5) * clamp((1 - cycle) * 3.2) * sleep
      wire.alpha = fade

      if (fade < 0.01) {
        continue
      }

      const size = lerp(0.1, 0.24, cycle) * wires
      const cx =
        this.#floatX.value + (0.56 + cycle * 0.4 + Math.sin(cycle * TAU * 1.2) * 0.05) * lerp(1, wires, 0.5)
      const cy = this.#floatY.value - 0.02 - cycle * 0.62 * wires
      const tilt = -0.12 + Math.sin(cycle * TAU) * 0.16
      drawSnore(wire, cx, cy, size, tilt)
      wire.radius = lerp(0.02, 0.036, cycle) * wires
    }
  }
}

/** Fold a wire into the letter Z. */
function drawSnore(wire: WirePose, cx: number, cy: number, size: number, tilt: number) {
  const corners = [
    [-0.5, -0.55],
    [0.5, -0.55],
    [-0.5, 0.55],
    [0.5, 0.55],
  ] as const
  const cos = Math.cos(tilt) * size
  const sin = Math.sin(tilt) * size
  const { points } = wire
  const per = (WIRE_POINTS - 1) / 3

  for (let i = 0; i < WIRE_POINTS; i++) {
    const leg = Math.min(2, Math.floor(i / per))
    const t = i / per - leg
    const from = corners[leg]!
    const to = corners[leg + 1]!
    const x = lerp(from[0], to[0], t)
    const y = lerp(from[1], to[1], t)
    const dx = to[0] - from[0]
    const dy = to[1] - from[1]
    const reach = Math.hypot(dx, dy) * size
    points.set(
      [
        cx + x * cos - y * sin,
        cy + x * sin + y * cos,
        (dx * cos - dy * sin) / reach,
        (dx * sin + dy * cos) / reach,
      ],
      i * 4,
    )
  }

  wire.length = size * 3.5
}

export { Rig }
export type { Gesture, Optics, RigInput, Vector }
