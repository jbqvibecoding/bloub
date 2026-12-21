// Omit a property to keep it, or pass undefined to restore its default.
type Changes<Props> = { [Key in keyof Props]?: Props[Key] | undefined }

export type { Changes }
