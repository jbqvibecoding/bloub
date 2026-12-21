import { definedOptions } from '@meowsora/bloub-core/runtime'

// Omit a property to keep it, or pass undefined to restore its default.
type Changes<Props> = { [Key in keyof Props]?: Props[Key] | undefined }

function mergeUpdates<Props extends object>(
  initial: Partial<Props>,
  avatar: { active(): boolean; update(props: Partial<Props>): void },
) {
  let props = initial

  return (changes: Changes<Props>) => {
    if (avatar.active()) {
      props = definedOptions<Props>({ ...props, ...changes })
      avatar.update(props)
    }
  }
}

export { mergeUpdates }
export type { Changes }
