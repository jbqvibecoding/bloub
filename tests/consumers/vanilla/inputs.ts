import { BloubBot } from '@meowsora/bloub'
import type { ExpressionId } from '@meowsora/bloub'
import { PlushBot } from '@meowsora/bloub/plush'

declare const target: Element
declare const expression: ExpressionId | undefined
const props = { expression, size: undefined, color: undefined }
const flat = new BloubBot({ target, ...props })
const plush = new PlushBot({ target, ...props })

BloubBot.renderToString(props)
PlushBot.renderToString(props)
flat.update({ frozenAt: undefined, cycle: undefined })
plush.update({ frozenAt: undefined, character: undefined })

// @ts-expect-error Mounting requires a target.
new BloubBot({ target: undefined })
// @ts-expect-error Cycle blocks still require a duration.
flat.update({ cycle: [{ state: 'idle' }] })
