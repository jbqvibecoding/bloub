# @meowsora/bloub

Animated SVG avatars for vanilla JavaScript. Mount an avatar in a container, change its state as your app responds, and remove it with `destroy()`.

[Playground](https://bloub.meowsora.com/) · [Avatar reference](https://github.com/meowsora/bloub/blob/main/docs/avatars.md) · [Server rendering](https://github.com/meowsora/bloub/blob/main/docs/ssr.md) · [MIT License](https://github.com/meowsora/bloub/blob/main/LICENSE)

**Using React?** Install [`@meowsora/bloub-react`](https://github.com/meowsora/bloub/blob/main/packages/react/README.md). If you used Bloub 2.x, follow the [migration guide](https://github.com/meowsora/bloub/blob/main/docs/migration.md).

## Mount an avatar

```sh
npm install @meowsora/bloub@next
```

Add `<div id="avatar"></div>` to the page. Run this module after the container exists.

```js
import { BloubBot } from '@meowsora/bloub'

const avatar = new BloubBot({
  target: document.getElementById('avatar'),
  shape: 'ghost',
  color: '#7561ee',
  expression: 'curious',
  size: 96,
  follow: true,
})
```

The ghost follows the pointer while idle. Call `update()` when a reply starts or finishes.

```js
function showThinking(thinking) {
  avatar.update({
    state: thinking ? 'thinking' : 'idle',
    ariaLabel: thinking ? 'Assistant is thinking' : 'Assistant',
  })
}
```

Both avatar styles append an SVG to `target`. Read it through `avatar.svg`, or set `className` and a CSS string for `style`. An update keeps options you omit. Pass `undefined` to reset an option, such as `avatar.update({ frozenAt: undefined })` to resume playback.

Call `avatar.destroy()` when you remove the avatar. This stops playback, releases listeners, and removes its SVG.

## Plush characters

For a textured avatar, import `PlushBot` from `/plush`. Add a `<button id="switch" type="button">Show Vita</button>` next to the avatar to switch from Nexo to Vita.

```js
import { PlushBot } from '@meowsora/bloub/plush'

const plush = new PlushBot({
  target: document.getElementById('avatar'),
  character: 'nexo',
  size: 96,
})

document.getElementById('switch').addEventListener('click', () => {
  plush.update({
    character: 'vita',
    transition: 'pop',
  })
})
```

## HTML without a bundler

Serve the contents of `node_modules/@meowsora/bloub/dist/` at `/bloub/`. Preserve the directory structure so relative imports and texture URLs resolve. Use `/bloub/browser.js` for flat avatars and `/bloub/plush/browser.js` for plush avatars.

```html
<div data-bloub="ghost" data-color="purple" data-size="96" data-follow></div>
<script type="module">
  import { createAvatars } from '/bloub/browser.js'

  const avatars = createAvatars()
</script>
```

`createAvatars(root)` mounts flat avatars inside `root`, which defaults to `document`. Call it again after adding HTML. It returns only the newly mounted instances.

Use `data-bloub` for the shape. You can also set `data-color`, `data-expression`, `data-state`, `data-size`, `data-follow`, and `aria-label`. Omit `data-follow` or set it to `"false"` to disable pointer tracking.

## Playback and rendering

- For a flat avatar, set `playing: true` to loop the built-in sequence. Call `avatar.seek(1)` to jump to the second block or `avatar.renderAt(1.5)` to preview the cycle at 1.5 seconds.
- To draw a custom flat layer, supply `layer(context, group)`. Create children in the SVG group once and update them on each frame.
- For static HTML, call `BloubBot.renderToString(options)` or `PlushBot.renderToString(options)` without a target.

Explore [shapes and expressions](https://github.com/meowsora/bloub/blob/main/docs/api.md), [animation states and cycles](https://github.com/meowsora/bloub/blob/main/docs/animations.md), and [plush characters](https://github.com/meowsora/bloub/blob/main/docs/plush.md).
