# Server rendering

The first frame depends on the avatar style and where its textures are available.

| Avatar                                   | Initial HTML                                                                                        | In the browser                                         |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `BloubBot`                               | Inline SVG with the selected pose.                                                                  | Playback starts when the avatar mounts.                |
| `PlushBot` with a preset                 | SVG placeholder by default. Set [`assetBase`](#hosting-textures) to include the character’s images. | The browser loads the WebP files.                      |
| `PlushBot` with a custom shape and color | SVG placeholder.                                                                                    | The browser tints the texture and displays the avatar. |

## Vanilla JavaScript

Use `BloubBot.renderToString(options)` or `PlushBot.renderToString(options)` to produce static inline SVG. Omit `target` and the browser-only `layer` callback.

```js
import { BloubBot, POSES } from '@meowsora/bloub'

const svg = BloubBot.renderToString({
  shape: 'cloud',
  color: '#449bee',
  state: 'wink',
  frozenAt: POSES.wink,
})
```

Include the returned string in your HTML. For live playback, remove the static SVG before [mounting a new instance](../packages/vanilla/README.md#mount-an-avatar) in the same container.

## Frameworks

Use the same initial props on the server and client so the first frames match.

- **React** supports both avatars in Server Components. Use a Client Component for refs, `gaze`, `layer`, and playback callbacks.
- **Vue** uses `createSSRApp` for hydration. For multiple apps on the same page, give each app a distinct `app.config.idPrefix` and reuse it on the client. This keeps SVG masks and gradients unique.
- **Solid** uses `renderToString` and `hydrate` from `@solidjs/web`. For manual setup, include the hydration script below.
- **Svelte** supports `render` from `svelte/server`. SvelteKit compiles the components for your app.

### Manual Solid hydration

When building the HTML yourself, include `generateHydrationScript()` once in the page head. Skip this step if your framework already includes the script.

```tsx
// Server
import { generateHydrationScript, renderToString } from '@solidjs/web'
import { BloubBot } from '@meowsora/bloub-solid'

const avatar = renderToString(() => <BloubBot size={96} />)
const html = `<!doctype html>
<html>
  <head>${generateHydrationScript()}</head>
  <body>
    <div id="app">${avatar}</div>
    <script type="module" src="/client.js"></script>
  </body>
</html>`
```

```tsx
// Client
import { hydrate } from '@solidjs/web'
import { BloubBot } from '@meowsora/bloub-solid'

hydrate(() => <BloubBot size={96} />, document.getElementById('app')!)
```

## Hosting textures

For client-side loading, bundlers such as Vite resolve the packaged WebP files at build time. To show a plush character before hydration, make its textures available at a public URL.

1. Copy the contents of the directory for your package to a public directory such as `/avatars/`.
2. Set `assetBase` to that public URL, including the trailing slash, on both server and client.

| Environment | Texture directory                                        |
| ----------- | -------------------------------------------------------- |
| Vanilla JS  | `node_modules/@meowsora/bloub/dist/plush/assets/`        |
| React       | `node_modules/@meowsora/bloub-react/dist/plush/assets/`  |
| Vue         | `node_modules/@meowsora/bloub-vue/dist/plush/assets/`    |
| Solid       | `node_modules/@meowsora/bloub-solid/dist/plush/assets/`  |
| Svelte      | `node_modules/@meowsora/bloub-svelte/dist/plush/assets/` |

```tsx
import { PlushBot } from '@meowsora/bloub-react/plush'

function ServerAvatar() {
  return <PlushBot character="nexo" assetBase="/avatars/" size={96} />
}

export { ServerAvatar }
```

Hosted presets show a compact vector pose while the body and visible eye textures load. SVG masks sample the opaque centers of the packaged images. Once all required images are ready, the masks hide the entire placeholder and reveal the textured pose, including translucent fur. After hydration the player checks image decoding directly. Keep the original artwork when hosting these files.

In this example, opening `/avatars/nexo-body.webp` should show Nexo’s body texture. Custom shapes still need the browser to apply their tint. See [texture loading](./plush.md#texture-loading) for fallback behavior.

If another origin hosts your images, allow anonymous CORS requests for tinting and live `warp` transitions. A frozen preset uses ordinary SVG images even when `transition="warp"`.
