import { definedOptions } from '@meowsora/bloub-core/runtime'
import type { InputProps } from '@meowsora/bloub-core/runtime'

function mergeUpdates<Props extends object>(
  initial: Partial<Props>,
  avatar: { active(): boolean; update(props: Partial<Props>): void },
) {
  let props = initial

  return (changes: InputProps<Props>) => {
    if (avatar.active()) {
      // Merge first so an explicit undefined clears the previous value.
      props = definedOptions<Props>({ ...props, ...changes })
      avatar.update(props)
    }
  }
}

export { mergeUpdates }
