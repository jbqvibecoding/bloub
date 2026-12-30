import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { StyleSheet } from 'react-native'
import { WebView } from 'react-native-webview'
import { PAGE } from './page'
import type { WebViewMessageEvent, WebViewProps } from 'react-native-webview'

/** Message of the page. Other fields depend on its type. */
interface PageMessage {
  type: string
  artStyle?: string
  doodle?: string | null
  name?: string
  mime?: string
  data?: string
}

interface PageViewProps extends Pick<
  WebViewProps,
  | 'accessibilityElementsHidden'
  | 'importantForAccessibility'
  | 'nestedScrollEnabled'
  | 'textInteractionEnabled'
> {
  /** Object of the page that takes calls. The page draws what belongs to it. */
  bridge: 'agentAvatar' | 'agentStylePicker' | 'agentDoodlePad'
  /** A drawing that becomes the body. */
  doodle: string | undefined
  /** Everything else the page needs to draw, as JSON. */
  options: string
  /** Called for each message of the page. */
  onMessage: (message: PageMessage) => void
}

interface PageViewHandle {
  /** Call the page with an argument in JSON. Nothing happens while it is loading. */
  call(name: string, argument: string): void
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: 'transparent',
  },
})

/** Write a drawing as an option. JSON knows no `undefined`. */
function toOption(doodle: string | undefined) {
  return JSON.stringify({ doodle: doodle ?? null })
}

/** Write the first options into the page, so it starts in the right state. */
function fillPage(bridge: string, options: string, doodle: string | undefined) {
  const script = `window.${bridge}Options = { ...${options}, ...${toOption(doodle)} }`

  return PAGE.replace('<head>', () => `<head><script>${script.replace(/<\//g, '<\\/')}</script>`)
}

/** Transparent web view with the bundled page, which starts with the options and follows them. */
const PageView = forwardRef<PageViewHandle, PageViewProps>(function PageView(
  { bridge, doodle, options, onMessage, ...others },
  ref,
) {
  const web = useRef<WebView>(null)

  // What the page shows: the last drawing of the app or the last one made on the page.
  const shown = useRef(doodle)
  const [page, setPage] = useState(() => ({ id: 0, html: fillPage(bridge, options, doodle) }))
  const [readyId, setReadyId] = useState(-1)
  const isReady = readyId === page.id

  const call = useCallback(
    (name: string, argument: string) => {
      // Without the last value, iOS complains about results that it cannot send back.
      web.current?.injectJavaScript(`window.${bridge}?.${name}(${argument}); true`)
    },
    [bridge],
  )

  useImperativeHandle(ref, () => ({ call }), [call])

  // This also repeats what changed while the page was loading.
  useEffect(() => {
    if (isReady) {
      call('update', options)
    }
  }, [call, isReady, options])

  // A drawing can be long, and people may go on with it meanwhile. It is news only when the app changes it.
  useEffect(() => {
    if (doodle !== shown.current) {
      shown.current = doodle
      call('update', toOption(doodle))
    }
  }, [call, doodle])

  function receive(event: WebViewMessageEvent) {
    const message = JSON.parse(event.nativeEvent.data) as PageMessage

    if (message.type === 'ready') {
      setReadyId(page.id)
      call('update', toOption(shown.current))
    } else if (message.type === 'change') {
      shown.current = message.doodle ?? undefined
    }

    onMessage(message)
  }

  /** The system ends the process of a web view when memory runs out. Start another one. */
  function restart() {
    setPage(({ id }) => ({ id: id + 1, html: fillPage(bridge, options, shown.current) }))
  }

  return (
    <WebView
      key={page.id}
      ref={web}
      source={{ html: page.html, baseUrl: 'https://agent-avatar.invalid/' }}
      style={styles.page}
      scrollEnabled={false}
      overScrollMode="never"
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      automaticallyAdjustContentInsets={false}
      contentInsetAdjustmentBehavior="never"
      setSupportMultipleWindows={false}
      // The drawing pad plays its films on its own.
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      onMessage={receive}
      onContentProcessDidTerminate={restart}
      onRenderProcessGone={restart}
      {...others}
    />
  )
})

export { PageView }
export type { PageMessage, PageViewHandle }
