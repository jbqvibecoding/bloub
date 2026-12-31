import { forwardRef, useImperativeHandle, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { PageView } from './page-view'
import type { PageMessage, PageViewHandle } from './page-view'
import type { AgentArtStyle, AgentGesture, AgentMaterial, AgentShape, AgentState } from './types'
import type { StyleProp, ViewStyle } from 'react-native'

interface AgentAvatarProps {
  /** What the agent is doing. Defaults to `idle`. */
  state?: AgentState
  /** Completed share of the task from 0 to 1 while `working`, or `null` when it is unknown. */
  progress?: number | null
  /** Outline of the body. Defaults to `round`. */
  shape?: AgentShape
  /** A drawing from `AgentDoodlePad` that becomes the body and replaces `shape`. */
  doodle?: string | undefined
  /** What the character is made of. Defaults to `fur`. */
  material?: AgentMaterial
  /** How the character is drawn. Defaults to `original`. */
  artStyle?: AgentArtStyle
  /**
   * Name of a preset coat, such as `coral`, or a color such as `#4f6bff`. Defaults to the colors of the
   * art style.
   */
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
  },
})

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
    doodle,
    material = 'fur',
    artStyle = 'original',
    color = null,
    label,
    interactive = true,
    onTap,
    style,
  },
  ref,
) {
  const page = useRef<PageViewHandle>(null)
  const level = useRef<number | null>(null)

  useImperativeHandle(
    ref,
    () => ({
      play(gesture) {
        page.current?.call('play', JSON.stringify(gesture))
      },

      setLevel(value) {
        level.current = value
        page.current?.call('level', JSON.stringify(value))
      },
    }),
    [],
  )

  function receive({ type }: PageMessage) {
    if (type === 'ready') {
      page.current?.call('level', JSON.stringify(level.current))
    } else if (type === 'tap') {
      onTap?.()
    }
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
        <PageView
          ref={page}
          bridge="agentAvatar"
          doodle={doodle}
          options={JSON.stringify({ state, progress, shape, material, artStyle, color })}
          textInteractionEnabled={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          onMessage={receive}
        />
      </View>
    </View>
  )
})

export { AgentAvatar }
export type { AgentAvatarHandle, AgentAvatarProps }
