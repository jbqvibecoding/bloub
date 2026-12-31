import { StyleSheet, View, useColorScheme } from 'react-native'
import { PageView } from './page-view'
import type { PageMessage } from './page-view'
import type { AgentArtStyle, AgentMaterial, AgentShape } from './types'
import type { StyleProp, ViewStyle } from 'react-native'

/** Texts of the list in another language. Those left out stay English. */
interface AgentStylePickerLabels {
  /** Name of the list for assistive technology. */
  title?: string
  /** Hint in the search field. */
  search?: string
  /** Heading above the styles known from games. */
  game?: string
  /** Heading above the general techniques. */
  general?: string
  /** Heading above the styles of further games. */
  more?: string
  /** Read out after a search. `{count}` stands for the number of styles. */
  found?: string
  /** Shown when no style matches. */
  empty?: string
  /** Names of the styles. */
  names?: Partial<Record<AgentArtStyle, string>>
  /** Further words that find a style. The English ones keep working. */
  keywords?: Partial<Record<AgentArtStyle, readonly string[]>>
}

interface AgentStylePickerProps {
  /** The chosen art style. Defaults to `original`. */
  artStyle?: AgentArtStyle
  /** Called when someone chooses another style. Pass it on as `artStyle` and store it. */
  onPick?: (artStyle: AgentArtStyle) => void
  /** Outline of the character in the pictures. Defaults to `round`. */
  shape?: AgentShape
  /** A drawing from `AgentDoodlePad` that becomes the body and replaces `shape`. */
  doodle?: string | undefined
  /** What the character in the pictures is made of. Defaults to `fur`. */
  material?: AgentMaterial
  /**
   * Name of a preset coat, such as `coral`, or a color such as `#4f6bff`. By default, each style shows
   * its own colors.
   */
  color?: string
  /** Show the chosen style on a moving avatar above the list. Defaults to `true`. */
  preview?: boolean
  labels?: AgentStylePickerLabels
  /** Suit a light or a dark background. Follows the system by default. */
  theme?: 'light' | 'dark'
  /** Set a height or `flex: 1` here. The list scrolls by itself. */
  style?: StyleProp<ViewStyle>
}

const styles = StyleSheet.create({
  picker: {
    minHeight: 240,
  },
})

/**
 * List of all art styles, for example for the settings of your app. Each entry shows the character in
 * your shape, material and color.
 *
 * ```tsx
 * <AgentStylePicker artStyle={artStyle} onPick={setArtStyle} style={{ flex: 1 }} />
 * ```
 */
function AgentStylePicker({
  artStyle = 'original',
  onPick,
  shape = 'round',
  doodle,
  material = 'fur',
  color,
  preview = true,
  labels,
  theme,
  style,
}: AgentStylePickerProps) {
  const system = useColorScheme()
  const options = {
    artStyle,
    shape,
    material,
    color: color ?? null,
    preview,
    labels: labels ?? null,
    theme: theme ?? (system === 'dark' ? 'dark' : 'light'),
  }

  function receive({ type, artStyle: choice }: PageMessage) {
    if (type === 'pick') {
      onPick?.(choice as AgentArtStyle)
    }
  }

  return (
    <View style={[styles.picker, style]}>
      <PageView
        bridge="agentStylePicker"
        doodle={doodle}
        options={JSON.stringify(options)}
        nestedScrollEnabled
        onMessage={receive}
      />
    </View>
  )
}

export { AgentStylePicker }
export type { AgentStylePickerLabels, AgentStylePickerProps }
