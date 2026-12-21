import { defineComponent, h, onBeforeUnmount, onMounted, onUpdated, shallowRef } from 'vue'
import type { PropType, VNodeChild } from 'vue'
import { bodyImage, renderBody, warpCanvas, createWarp } from '@meowsora/bloub-plush/runtime'
import type { PlushBodyProps } from '@meowsora/bloub-plush/runtime'
import { svgNode } from '../components/runtime.js'

const WarpCanvas = defineComponent({
  name: 'WarpCanvas',
  props: {
    body: {
      type: Object as PropType<PlushBodyProps>,
      required: true,
    },
  },
  setup(props) {
    const canvas = shallowRef<HTMLCanvasElement>()
    const failed = shallowRef(false)
    let renderer: ReturnType<typeof createWarp>

    onMounted(() => {
      const { before, after, textures } = props.body.change

      if (textures && canvas.value) {
        renderer = createWarp(canvas.value, textures, before.radii, after.radii)
        failed.value = !renderer
        renderer?.draw(props.body.frame.blend)
      }
    })

    onUpdated(() => renderer?.draw(props.body.frame.blend))

    onBeforeUnmount(() => renderer?.dispose())

    return () =>
      failed.value || !props.body.change.textures
        ? bodyImage(svgNode, props.body.change.after)
        : warpCanvas(svgNode, canvas, props.body.size)
  },
})

function plushBody(body: PlushBodyProps, uid: string) {
  return renderBody<VNodeChild>(svgNode, body, uid, () =>
    h(WarpCanvas, {
      key: body.change.startTime,
      body,
    }),
  )
}

export { plushBody }
