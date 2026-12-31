/** A picture that a later step reads. It can be larger than what is drawn into it. */
interface Target {
  frame: WebGLFramebuffer
  texture: WebGLTexture
  width: number
  height: number
  /** Several samples per pixel, for smooth edges. `merge` moves them into the texture. */
  samples?: {
    frame: WebGLFramebuffer
    buffer: WebGLRenderbuffer
  }
}

/** Samples per pixel for smooth edges. */
const SAMPLES = 4

/**
 * Pictures between the steps of a frame. They only grow, because avatars of different sizes take
 * turns with them.
 */
class Targets {
  /** Samples that the graphics driver can take per pixel. Some virtual machines offer none. */
  readonly samples: number

  #gl: WebGL2RenderingContext
  #known = new Map<string, Target>()

  constructor(gl: WebGL2RenderingContext) {
    const offers = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA8, gl.SAMPLES) as Int32Array | null
    this.#gl = gl
    this.samples = Math.min(offers?.[0] ?? 0, SAMPLES)
  }

  /**
   * Empty the lower left corner of a picture and draw there from now on. A smooth one takes
   * several samples per pixel if the graphics driver can.
   */
  open(name: string, width: number, height: number, smooth = false): Target {
    const gl = this.#gl
    let target = this.#known.get(name)

    if (!target || target.width < width || target.height < height) {
      const before = target
      this.#delete(before)
      target = this.#create(
        Math.max(width, before?.width ?? 0),
        Math.max(height, before?.height ?? 0),
        smooth,
      )
      this.#known.set(name, target)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.samples?.frame ?? target.frame)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, 0, width, height)
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)

    return target
  }

  /** Make one sample out of several in the corner of a picture. */
  merge({ frame, samples }: Target, width: number, height: number) {
    if (samples) {
      const gl = this.#gl
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, samples.frame)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame)
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    }
  }

  #create(width: number, height: number, smooth: boolean): Target {
    const gl = this.#gl
    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height)
    filterTexture(gl)
    const frame = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    const target: Target = { frame, texture, width, height }

    if (smooth && this.samples > 1) {
      const buffer = gl.createRenderbuffer()!
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.RGBA8, width, height)
      target.samples = {
        frame: gl.createFramebuffer()!,
        buffer,
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.samples.frame)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, buffer)
    }

    return target
  }

  #delete(target: Target | undefined) {
    const gl = this.#gl

    if (target) {
      gl.deleteTexture(target.texture)
      gl.deleteFramebuffer(target.frame)
    }

    if (target?.samples) {
      gl.deleteFramebuffer(target.samples.frame)
      gl.deleteRenderbuffer(target.samples.buffer)
    }
  }
}

/** Read the current texture smoothly and without repeating it. */
function filterTexture(gl: WebGL2RenderingContext) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
}

export { Targets, filterTexture }
export type { Target }
