/** Clock settings shared by flat and plush avatars. */
interface PlaybackOptions {
  /** Freeze at a time in seconds. Use zero for the first frame or omit for live playback. */
  frozenAt?: number
  /** Maximum frames per second. Omit or pass zero to use the browser's refresh rate. */
  fps?: number
  /** Suspend playback offscreen or in a hidden tab. Defaults to `true`. */
  autoPause?: boolean
  /** Pause playback once transitions settle. Pointer tracking stays active. */
  paused?: boolean
  /** Starting offset in seconds, read once on mount and ignored when `frozenAt` is set. */
  initialPhase?: number
}

/** Accept dynamic values for optional inputs without widening required fields or nested objects. */
type InputProps<Props> = {
  [Key in keyof Props]: {} extends Pick<Props, Key> ? Props[Key] | undefined : Props[Key]
}

/** Omit undefined options while preserving explicit values such as null, false and zero. */
function definedOptions<Props extends object>(values: InputProps<Props>): Partial<Props> {
  const options: Partial<Props> = {}

  for (const key in values) {
    const value = values[key]

    if (value !== undefined && Object.hasOwn(values, key)) {
      options[key] = value
    }
  }

  return options
}

export { definedOptions }
export type { InputProps, PlaybackOptions }
