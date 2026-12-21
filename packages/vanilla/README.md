# @meowsora/bloub

Animated SVG avatars for vanilla JavaScript. No framework required.

```sh
npm install @meowsora/bloub
```

## Mount and update

Add `<div id="avatar"></div>` and `<div id="plush"></div>` to the page. Run this module after the elements exist.

```js
import { BloubBot } from '@meowsora/bloub'
import { PlushBot } from '@meowsora/bloub/plush'

const bot = new BloubBot({
  target: document.getElementById('avatar'),
  shape: 'ghost',
  color: 'purple',
  expression: 'curious',
  size: 96,
  follow: true,
})

const plush = new PlushBot({
  target: document.getElementById('plush'),
  character: 'nexo',
  size: 96,
})

bot.update({ state: 'thinking' })
plush.update({ character: 'vita', transition: 'pop' })
```

Call `bot.destroy()` and `plush.destroy()` to stop playback, release listeners and remove each SVG. Image requests already in flight may finish. The destroyed avatar ignores their results.

## HTML without a bundler

Serve the contents of `node_modules/@meowsora/bloub/dist/` at `/bloub/`. Keep the directory structure so the browser can load the shared runtime and textures. Use `/bloub/browser.js` for flat avatars and `/bloub/plush/browser.js` for plush avatars.

```html
<div data-bloub="ghost" data-color="purple" data-size="96" data-follow></div>
<script type="module">
  import { createAvatars } from '/bloub/browser.js'

  const avatars = createAvatars()
</script>
```

Call `createAvatars(root)` again after adding HTML. It returns only newly mounted instances and defaults to the whole document.

## Playback and custom layers

Pass a container element as `target` to `new BloubBot()` or `new PlushBot()`. Each instance appends its own `svg` to the container. Use `className` for CSS classes and a CSS string for `style`. Call `update()` with just the options that changed. Pass `undefined` to clear an option, for example to resume after a frozen frame.

```js
import { BloubBot } from '@meowsora/bloub'

const bot = new BloubBot({
  target: document.getElementById('avatar'),
  size: 96,
  playing: true,
  frozenAt: 1,
})

bot.update({ frozenAt: undefined })
bot.seek(1, 0.5)
```

For a custom flat avatar, pass `layer(context, group)`. Bloub calls it on each frame with a `BotLayerContext` and a persistent SVG `<g>`. Create your child elements once, then update their attributes.

For HTML initialization, `createAvatars()` reads the shape from `data-bloub`. It also accepts `data-color`, `data-expression`, `data-state`, `data-size`, `data-follow` and `aria-label`. Omit `data-follow` or set it to `"false"` to disable pointer tracking.

See the [API](https://github.com/meowsora/bloub/blob/main/docs/api.md), [animation controls](https://github.com/meowsora/bloub/blob/main/docs/animations.md), [server rendering guide](https://github.com/meowsora/bloub/blob/main/docs/ssr.md) and [component licenses](https://github.com/meowsora/bloub/blob/main/LICENSE).
