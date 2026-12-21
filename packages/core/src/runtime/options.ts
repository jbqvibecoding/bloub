/** Clock settings shared by flat and plush avatars. */
interface PlaybackOptions {
  /** Freeze at a time in seconds. Use zero for the first frame or undefined to resume live playback. */
  frozenAt?: number | undefined
  /** Maximum frames per second. Omit or pass zero to use the browser's refresh rate. */
  fps?: number
  /** Suspend playback offscreen or in a hidden tab. Defaults to `true`. */
  autoPause?: boolean
  /** Pause playback once transitions settle. Pointer tracking stays active. */
  paused?: boolean
  /** Starting offset in seconds, read once on mount and ignored when `frozenAt` is set. */
  initialPhase?: number
}

/** Omit undefined options while preserving explicit values such as null, false and zero. */
function definedOptions<Props extends object>(values: {
  [Key in keyof Props]?: Props[Key] | undefined
}): Partial<Props> {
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
export type { PlaybackOptions }
