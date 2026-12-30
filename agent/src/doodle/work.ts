/** Work that pauses now and then, so that a page can go on in between. It returns its result at the end. */
type Work<Result> = Generator<undefined, Result, undefined>

/** Do all of it at once. */
function finish<Result>(work: Work<Result>): Result {
  for (;;) {
    const { done, value } = work.next()

    if (done) {
      return value
    }
  }
}

/** Go on with it for some milliseconds, or a little longer until its next pause. It is `null` until done. */
function continueWork<Result>(work: Work<Result>, milliseconds: number): { result: Result } | null {
  const end = performance.now() + milliseconds

  do {
    const { done, value } = work.next()

    if (done) {
      return {
        result: value,
      }
    }
  } while (performance.now() < end)

  return null
}

/**
 * Milliseconds for work in one frame. On a slow device, `seconds` without a frame pass. A quarter of them is
 * hardly noticeable there, and the work ends much sooner.
 */
function budget(milliseconds: number, seconds: number): number {
  return Math.max(milliseconds, seconds * 250)
}

export { budget, continueWork, finish }
export type { Work }
