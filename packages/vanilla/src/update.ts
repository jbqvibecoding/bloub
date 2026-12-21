// Omit a property to keep it, or pass undefined to restore its default.
type Changes<Props> = { [Key in keyof Props]?: Props[Key] | undefined }

function mergeUpdates<Props>(initial: Props, avatar: { active(): boolean; update(props: Props): void }) {
  let props = initial

  return (changes: Changes<Props>) => {
    if (avatar.active()) {
      props = { ...props, ...changes }
      avatar.update(props)
    }
  }
}

export { mergeUpdates }
export type { Changes }
