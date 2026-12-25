import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { WebView } from 'react-native-webview'
import { PAGE } from './page'
import type { StyleProp, ViewStyle } from 'react-native'
import type { WebViewMessageEvent } from 'react-native-webview'

/** What the agent is doing. The names match the states of the web avatar. */
type AgentState =
  /** Nothing to do. The avatar breathes and looks around. */
  | 'idle'
  /** The microphone is open. */
  | 'listening'
  /** The request arrived and no output exists yet. */
  | 'thinking'
  /** Tools are running. Pass `progress` when the amount of work is known. */
  | 'working'
  /** The answer is streaming or being read aloud. */
  | 'speaking'
  /** The agent cannot continue without an answer or an approval. */
  | 'asking'
  /** A result or message is waiting to be opened. */
  | 'notify'
  /** The task just finished. */
  | 'success'
  /** The task stopped with an error. */
  | 'failed'
  /** The agent is offline, paused or outside its working hours. */
  | 'asleep'

/** A short reaction that plays over the current state. */
type AgentGesture = 'hello' | 'nod' | 'shake'

/** Outline of the body. The names match the shapes of the web avatar. */
type AgentShape =
  /** A ball that is a little wider than tall and rests on a flat base. */
  | 'round'
  | 'circle'
  | 'squircle'
  | 'hexagon'
  /** A hexagon with very soft corners. */
  | 'cushion'
  | 'triangle'
  /** A pill that lies on its side. */
  | 'capsule'
  | 'cloud'
  | 'droplet'
  /** A dome with a wavy hem. */
  | 'ghost'
  /** A wide bell with a scalloped edge. */
  | 'jellyfish'
  /** A round head on four feet. */
  | 'octopus'

/** What the character is made of. The names match the materials of the web avatar. */
type AgentMaterial =
  /** Long shaggy fur that falls from the crown. */
  | 'fur'
  /** The dense, very fine fibers of a cuddly toy. */
  | 'plush'
  /** Small curls like those of a poodle. */
  | 'curly'
  /** A short upright pile that glows along the outline. */
  | 'velvet'
  /** Matte modeling clay with fingerprints. */
  | 'clay'
  /** Clear fruit jelly with bubbles. It wobbles more than the others. */
  | 'jelly'

interface AgentAvatarProps {
  /** What the agent is doing. Defaults to `idle`. */
  state?: AgentState
  /** Completed share of the task from 0 to 1 while `working`, or `null` when it is unknown. */
  progress?: number | null
  /** Outline of the body. Defaults to `round`. */
  shape?: AgentShape
  /** What the character is made of. Defaults to `fur`. */
  material?: AgentMaterial
  /** Name of a preset coat, such as `coral`, or a color such as `#4f6bff`. Defaults to `blue`. */
  color?: string
  /** Describes the state to assistive technology. Defaults to English. */
  label?: string
  /**
   * Let people brush and press the body. Defaults to `true`. Turn it off in scrolling lists. Taps
   * still work there.
   */
  interactive?: boolean
  /** Called after a tap on the character. */
  onTap?: () => void
  /** Set a width here. The avatar stays square. */
  style?: StyleProp<ViewStyle>
}

/** Reaches a visible avatar for values that change too often for props. */
interface AgentAvatarHandle {
  /** Play a short reaction over the current state. */
  play(gesture: AgentGesture): void
  /** Loudness of the microphone or the voice from 0 to 1. `null` imitates a voice. */
  setLevel(level: number | null): void
}

const LABELS: Record<AgentState, string> = {
  idle: 'Idle',
  listening: 'Listening',
  thinking: 'Thinking',
  working: 'Working',
  speaking: 'Speaking',
  asking: 'Needs you',
  notify: 'New message',
  success: 'Done',
  failed: 'Failed',
  asleep: 'Asleep',
}

const styles = StyleSheet.create({
  avatar: {
    aspectRatio: 1,
  },
  page: {
    flex: 1,
    backgroundColor: 'transparent',
  },
})

/** Write the first options into the page, so it starts in the right state. */
function fillPage(options: string) {
  const script = `window.agentAvatarOptions = ${options.replace(/<\//g, '<\\/')}`

  return PAGE.replace('<head>', () => `<head><script>${script}</script>`)
}

function call(web: WebView | null, name: string, argument: string) {
  // Without the last value, iOS complains about results that it cannot send back.
  web?.injectJavaScript(`window.agentAvatar?.${name}(${argument}); true`)
}

/**
 * Animated avatar that shows what an agent is doing.
 *
 * ```tsx
 * <AgentAvatar state="working" progress={0.4} style={{ width: 96 }} />
 * ```
 */
const AgentAvatar = forwardRef<AgentAvatarHandle, AgentAvatarProps>(function AgentAvatar(
  {
    state = 'idle',
    progress = null,
    shape = 'round',
    material = 'fur',
    color = 'blue',
    label,
    interactive = true,
    onTap,
    style,
  },
  ref,
) {
  const options = JSON.stringify({ state, progress, shape, material, color })
  const web = useRef<WebView>(null)
  const level = useRef<number | null>(null)
  const [page, setPage] = useState(() => ({ id: 0, html: fillPage(options) }))
  const [readyId, setReadyId] = useState(-1)
  const isReady = readyId === page.id

  useImperativeHandle(
    ref,
    () => ({
      play(gesture) {
        call(web.current, 'play', JSON.stringify(gesture))
      },

      setLevel(value) {
        level.current = value
        call(web.current, 'level', JSON.stringify(value))
      },
    }),
    [],
  )

  // Both effects also repeat what changed while the page was loading.
  useEffect(() => {
    if (isReady) {
      call(web.current, 'update', options)
    }
  }, [isReady, options])

  useEffect(() => {
    if (isReady) {
      call(web.current, 'level', JSON.stringify(level.current))
    }
  }, [isReady])

  function receive(event: WebViewMessageEvent) {
    const { type } = JSON.parse(event.nativeEvent.data) as { type: string }

    if (type === 'ready') {
      setReadyId(page.id)
    } else if (type === 'tap') {
      onTap?.()
    }
  }

  /** The system ends the process of a web view when memory runs out. Start another one. */
  function restart() {
    setPage(({ id }) => ({ id: id + 1, html: fillPage(options) }))
  }

  return (
    <View
      accessible
      accessibilityLabel={label ?? LABELS[state]}
      accessibilityRole={onTap ? 'button' : 'image'}
      accessibilityActions={onTap ? [{ name: 'activate' }] : []}
      onAccessibilityAction={() => onTap?.()}
      // A page that ignores touches cannot report taps.
      onStartShouldSetResponder={() => !interactive && onTap !== undefined}
      onResponderRelease={() => onTap?.()}
      style={[styles.avatar, style]}
    >
      <View pointerEvents={interactive ? 'auto' : 'none'} style={styles.page}>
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
          textInteractionEnabled={false}
          setSupportMultipleWindows={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          onMessage={receive}
          onContentProcessDidTerminate={restart}
          onRenderProcessGone={restart}
        />
      </View>
    </View>
  )
})

export { AgentAvatar }
export type { AgentAvatarHandle, AgentAvatarProps, AgentGesture, AgentMaterial, AgentShape, AgentState }
