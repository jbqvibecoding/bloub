import { StyleSheet, View, useColorScheme } from 'react-native'
import { PageView } from './page-view'
import type { PageMessage } from './page-view'
import type { AgentArtStyle, AgentMaterial } from './types'
import type { StyleProp, ViewStyle } from 'react-native'

/** Color of a line. `main` is the color of the bot. */
type Crayon = 'main' | 'tomato' | 'mustard' | 'leaf' | 'sky' | 'plum' | 'pink' | 'bone' | 'liquorice'

type Sticker =
  | 'eyes'
  | 'glasses'
  | 'nose'
  | 'moustache'
  | 'smile'
  | 'ears'
  | 'tophat'
  | 'bow'
  | 'star'
  | 'heart'
  | 'bunny'
  | 'crown'
  | 'tie'
  | 'flower'
  | 'shoes'
  | 'party'
  | 'eye'

/** Texts of the pad in another language. Those left out stay English. */
interface AgentDoodlePadLabels {
  /** Name of the pad for assistive technology. */
  title?: string
  /** Shown on the empty paper. */
  hint?: string
  /** Button that makes a drawing on its own. */
  surprise?: string
  undo?: string
  clear?: string
  /** Button that opens a page with the three kinds of files below, and the title of that page. */
  share?: string
  /** Picture on paper. */
  picture?: string
  /** Picture without a background. */
  cutout?: string
  /** Film of a few seconds. */
  film?: string
  /** Shown while the film is made. `{percent}` stands for the finished share. */
  filming?: string
  /** Button that hands over a finished picture or film. */
  send?: string
  /** Shown on that button when a picture or a film did not come out. Pressing it tries again. */
  failed?: string
  /** Button that leaves the page. */
  back?: string
  save?: string
  /** Names of the four tools. */
  draw?: string
  knead?: string
  stickers?: string
  letters?: string
  /** What fingers can do with the clay. */
  press?: string
  pull?: string
  /** Name of the slider for the thickness of a line. */
  thickness?: string
  /** Name of the row of colors. */
  colors?: string
  /** What can be done with a sticker on the bot. */
  smaller?: string
  larger?: string
  turn?: string
  remove?: string
  /** Read out when lines have become a bot. */
  ready?: string
  /** Shown when nothing more fits on the bot. */
  full?: string
  /** Names of the colors. */
  crayons?: Partial<Record<Crayon, string>>
  /** Names of the stickers. Letters and digits go by themselves. */
  pieces?: Partial<Record<Sticker, string>>
}

/** A picture or a film that someone made on the drawing pad. */
interface AgentFile {
  /** Name with an ending, such as `my-bot.png`. */
  name: string
  /** MIME type, such as `image/png`. */
  type: string
  /** The file as Base64. */
  data: string
}

interface AgentDoodlePadProps {
  /** The drawing as text. `undefined` stands for empty paper. */
  doodle?: string | undefined
  /** Called after each change. Pass the drawing on as `doodle` and store it. */
  onChange?: (doodle: string | undefined) => void
  /** What the bot is made of. Defaults to `fur`. */
  material?: AgentMaterial
  /** How the bot is drawn. Defaults to `original`. */
  artStyle?: AgentArtStyle
  /**
   * Name of a preset coat, such as `coral`, or a color such as `#4f6bff`. Defaults to the colors of the
   * art style.
   */
  color?: string
  /** Adds a Save button and is called with the drawing when someone presses it. */
  onSave?: (doodle: string) => void
  /** Adds a Share button and is called with a finished picture or film. */
  onFile?: (file: AgentFile) => void
  labels?: AgentDoodlePadLabels
  /** Suit a light or a dark background. Follows the system by default. */
  theme?: 'light' | 'dark'
  /** Set a height or `flex: 1` here. */
  style?: StyleProp<ViewStyle>
}

const styles = StyleSheet.create({
  pad: {
    minHeight: 420,
  },
})

/**
 * Drawing pad on which people make their own bot. An outline puffs up into a body. People can then pull out
 * arms, press dents and add stickers. Keep the pad out of scroll views, which would take the lines for swipes.
 *
 * ```tsx
 * <AgentDoodlePad doodle={doodle} onChange={setDoodle} style={{ flex: 1 }} />
 * <AgentAvatar doodle={doodle} style={{ width: 96 }} />
 * ```
 */
function AgentDoodlePad({
  doodle,
  onChange,
  material = 'fur',
  artStyle = 'original',
  color,
  onSave,
  onFile,
  labels,
  theme,
  style,
}: AgentDoodlePadProps) {
  const system = useColorScheme()
  const options = {
    material,
    artStyle,
    color: color ?? null,
    share: onFile !== undefined,
    save: onSave !== undefined,
    labels: labels ?? null,
    theme: theme ?? (system === 'dark' ? 'dark' : 'light'),
  }

  function receive({ type, doodle: drawing, name, mime, data }: PageMessage) {
    if (type === 'change') {
      onChange?.(drawing ?? undefined)
    } else if (type === 'save') {
      onSave?.(drawing!)
    } else if (type === 'file') {
      onFile?.({ name: name!, type: mime!, data: data! })
    }
  }

  return (
    <View style={[styles.pad, style]}>
      <PageView
        bridge="agentDoodlePad"
        doodle={doodle}
        options={JSON.stringify(options)}
        nestedScrollEnabled
        textInteractionEnabled={false}
        onMessage={receive}
      />
    </View>
  )
}

export { AgentDoodlePad }
export type { AgentDoodlePadLabels, AgentDoodlePadProps, AgentFile }
