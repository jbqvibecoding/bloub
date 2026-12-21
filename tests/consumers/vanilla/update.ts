import type { BloubBot } from '@meowsora/bloub'
import type { PlushBot } from '@meowsora/bloub/plush'

declare const flat: BloubBot
declare const plush: PlushBot

// Consumers can clear individual options with exactOptionalPropertyTypes enabled.
flat.update({ frozenAt: undefined, cycle: undefined })
plush.update({ frozenAt: undefined, character: undefined })
