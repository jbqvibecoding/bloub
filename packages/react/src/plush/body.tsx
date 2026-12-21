import { createElement, useId, useLayoutEffect, useRef, useState } from 'react'
import { renderBody, bodyImage, warpCanvas, createWarp } from '@meowsora/bloub-plush/runtime'
import type { PlushBodyProps } from '@meowsora/bloub-plush/runtime'
import { useElement } from '../components/runtime.js'

function PlushBody(props: PlushBodyProps) {
  const uid = useId()

  return renderBody(createElement, props, uid, () => <WarpCanvas key={props.change.startTime} {...props} />)
}

function WarpCanvas({ change, size, frame }: PlushBodyProps) {
  const { element: canvas, attach } = useElement<HTMLCanvasElement>()
  const connected = useRef(false)
  const renderer = useRef<ReturnType<typeof createWarp>>(null)
  const [failed, setFailed] = useState(false)
  const { before, after, textures } = change

  useLayoutEffect(() => {
    if (!textures) {
      return
    }

    const gl = (renderer.current ??= createWarp(canvas.current!, textures, before.radii, after.radii))

    if (!gl) {
      setFailed(true)
      return
    }

    connected.current = true

    return () => {
      connected.current = false

      // Strict Mode immediately reconnects effects on the same canvas. Losing its
      // context is irreversible, so dispose only after the last cleanup.
      queueMicrotask(() => {
        if (!connected.current) {
          gl.dispose()
          renderer.current = null
        }
      })
    }
  }, [before, after, textures, canvas])

  useLayoutEffect(() => {
    renderer.current?.draw(frame.blend)
  })

  if (failed || !textures) {
    return bodyImage(createElement, after)
  }

  return warpCanvas(createElement, attach, size)
}

export { PlushBody }
