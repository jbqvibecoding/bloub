/** A shader program with the places of its uniforms. */
interface Program {
  handle: WebGLProgram
  uniforms: Map<string, WebGLUniformLocation>
}

/** A program that the browser may still compile in the background. */
interface Draft {
  handle: WebGLProgram
  shaders: readonly WebGLShader[]
}

/** `COMPLETION_STATUS_KHR`, which the types of WebGL 2 leave out. */
const COMPLETION_STATUS = 0x91b1

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)

  return shader
}

/** Start to build a program. Nothing waits for the graphics driver yet. */
function draftProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): Draft {
  const handle = gl.createProgram()!
  const shaders = [compile(gl, gl.VERTEX_SHADER, vertex), compile(gl, gl.FRAGMENT_SHADER, fragment)]

  for (const shader of shaders) {
    gl.attachShader(handle, shader)
  }

  gl.linkProgram(handle)

  return { handle, shaders }
}

/** Whether a program is built. Browsers that cannot tell always say yes. */
function isBuilt(gl: WebGL2RenderingContext, { handle }: Draft): boolean {
  if (!gl.getExtension('KHR_parallel_shader_compile')) {
    return true
  }

  return gl.getProgramParameter(handle, COMPLETION_STATUS) !== false
}

/** Wait for a program and look up its uniforms. */
function finishProgram(gl: WebGL2RenderingContext, { handle, shaders }: Draft): Program {
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
    const log = shaders.map((shader) => gl.getShaderInfoLog(shader)).join('\n')
    throw new Error(`Avatar shader failed: ${gl.getProgramInfoLog(handle)}\n${log}`)
  }

  for (const shader of shaders) {
    gl.deleteShader(shader)
  }

  const uniforms = new Map<string, WebGLUniformLocation>()
  const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number

  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(handle, i)

    if (info) {
      uniforms.set(info.name.replace('[0]', ''), gl.getUniformLocation(handle, info.name)!)
    }
  }

  return { handle, uniforms }
}

/** Build a program at once. */
function link(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  return finishProgram(gl, draftProgram(gl, vertex, fragment))
}

export { draftProgram, finishProgram, isBuilt, link }
export type { Draft, Program }
