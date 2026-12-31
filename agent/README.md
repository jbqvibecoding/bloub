# Agent avatar

A small character that shows what your personal agent is doing. Give it one of 12 shapes or draw your own, pick one of 6 materials and any color, or redraw it in one of 91 art styles. One renderer draws it on macOS, Windows, iOS, Android and the web, so your agent looks and moves the same everywhere.

<p>
  <img src="./icons/stills/idle.png" width="140" alt="A blue fur ball with cream-colored eyes and a bent antenna." />
  <img src="./icons/stills/listening.png" width="140" alt="It listens with large eyes, and sound waves surround the antenna." />
  <img src="./icons/stills/working.png" width="140" alt="It works with narrowed eyes under a ring that shows the progress." />
  <img src="./icons/stills/asking.png" width="140" alt="It tilts its head under a question mark." />
  <img src="./icons/stills/success.png" width="140" alt="It smiles under a check mark." />
</p>

[States](#states) · [Shapes and materials](#shapes-and-materials) · [Art styles](#art-styles) · [Draw your own](#draw-your-own) · [Web](#web-apps) · [macOS and iOS](#macos-and-ios) · [Windows](#windows) · [Android](#android) · [Electron](#electron) · [Tauri](#tauri) · [React Native](#react-native) · [Flutter](#flutter) · [Other toolkits](#other-toolkits) · [Icons](#icons) · [Test status](#test-status)

## Build and try it

Run these commands from the repository root with Node.js 26.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm --filter agent-avatar dev
```

Open the URL printed by Vite. The demo shows every state, shape, material, color, art style and size, and plays a sample conversation. Press “Draw your own” to give all of it your drawing.

The build creates `agent/dist/` and copies the avatar into each folder under `agent/native/`. Git ignores these files. Build again after cloning the repository or changing `agent/src/`.

## Choose a package

| Your app                         | Use                                    | Floating companion | Menu bar or tray icon |
| -------------------------------- | -------------------------------------- | ------------------ | --------------------- |
| SwiftUI, AppKit or UIKit         | [`native/apple`](#macos-and-ios)       | On macOS           | On macOS              |
| WPF                              | [`native/windows`](#windows)           | Yes                | Yes                   |
| Jetpack Compose or Android views | [`native/android`](#android)           | No                 | Status bar icons      |
| Electron                         | [`agent-avatar/electron`](#electron)   | Yes                | Yes                   |
| Tauri                            | [`agent-avatar`](#tauri)               | Example code       | Icon files            |
| React Native                     | [`native/react-native`](#react-native) | No                 | No                    |
| Flutter                          | [`native/flutter`](#flutter)           | No                 | No                    |
| Web, React or Vue                | [`agent-avatar`](#web-apps)            | No                 | No                    |
| WinUI 3, Qt or another toolkit   | [The embed page](#other-toolkits)      | No                 | Icon files            |

The floating companion is a small window that stays above other apps. People can drag it anywhere, its eyes follow the cursor, and clicks beside the body reach the window behind it.

## States

|                                                              | State       | Show it when                                           | What people see                                                                     |
| ------------------------------------------------------------ | ----------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| <img src="./icons/stills/idle.png" width="72" alt="" />      | `idle`      | There is nothing to do.                                | It breathes, blinks, looks around and follows the pointer.                          |
| <img src="./icons/stills/listening.png" width="72" alt="" /> | `listening` | The microphone is open.                                | It stretches and opens its eyes. Sound waves widen with the voice.                  |
| <img src="./icons/stills/thinking.png" width="72" alt="" />  | `thinking`  | The request arrived, but there is no output yet.       | It looks up while three dots bounce above its head.                                 |
| <img src="./icons/stills/working.png" width="72" alt="" />   | `working`   | Tools are running.                                     | It narrows its eyes and reads. The ring fills with `progress`, or spins without it. |
| <img src="./icons/stills/speaking.png" width="72" alt="" />  | `speaking`  | The answer is streaming or being read aloud.           | The body bounces with the voice.                                                    |
| <img src="./icons/stills/asking.png" width="72" alt="" />    | `asking`    | The agent needs an answer or an approval to go on.     | It tilts its head under a question mark and hops every few seconds.                 |
| <img src="./icons/stills/notify.png" width="72" alt="" />    | `notify`    | A result or a message is waiting to be opened.         | The antenna swings a large orange ball, and the eyes glance up at it.               |
| <img src="./icons/stills/success.png" width="72" alt="" />   | `success`   | The task just finished.                                | It jumps and smiles under a check mark with some confetti.                          |
| <img src="./icons/stills/failed.png" width="72" alt="" />    | `failed`    | The task stopped with an error.                        | It shakes its head, then sinks under an exclamation mark and sighs.                 |
| <img src="./icons/stills/asleep.png" width="72" alt="" />    | `asleep`    | The agent is offline, paused or outside working hours. | It nods off and snores.                                                             |

The avatar never changes its state by itself. These rules keep it easy to read:

- Go back to `idle` two or three seconds after `success`. Keep `asking`, `notify` and `failed` until someone reacts.
- Use `success` while people watch, and `notify` when the task ended in the background.
- If several tasks run at once, show the one that needs people most: `asking`, `failed`, `notify`, then `working`.
- Skip states that would last less than about half a second, so short steps do not flicker.

### Sound and gestures

While `listening` or `speaking`, send the loudness of the sound as a level from 0 to 1. You can send it as often as you like. Without a level, the avatar imitates a voice.

A gesture plays over the current state: `hello` waves the antenna, `nod` agrees and `shake` declines. Entering another state ends it.

## Shapes and materials

The character starts as a round body with long fur. `shape` and `material` change that, in any combination and at any time.

<img src="./docs/shapes.webp" width="768" alt="Twelve shapes in blue fur: round, circle, squircle, hexagon, cushion, triangle, capsule, cloud, droplet, ghost, jellyfish and octopus." />

<img src="./docs/materials.webp" width="768" alt="Six materials on the round body: fur, plush, curly, velvet, clay and jelly." />

This is a coral ghost made of clay in each package:

| Package      | Code                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------- |
| Web          | `avatar.update({ shape: 'ghost', material: 'clay', color: 'coral' })`                             |
| HTML         | `<agent-avatar shape="ghost" material="clay" color="coral"></agent-avatar>`                       |
| SwiftUI      | `AgentAvatar(state, shape: .ghost, material: .clay, color: "coral")`                              |
| WPF          | `<agent:AgentAvatarView Shape="Ghost" Material="Clay" Coat="coral" />`                            |
| Compose      | `AgentAvatar(state, coat = "coral", shape = AgentShape.GHOST, material = AgentMaterial.CLAY)`     |
| React Native | `<AgentAvatar state={state} shape="ghost" material="clay" color="coral" />`                       |
| Flutter      | `AgentAvatar(state: state, shape: AgentShape.ghost, material: AgentMaterial.clay, coat: 'coral')` |

- The floating companions take the same options when you create them. Clicks beside the body reach the window behind it with every shape.
- Below 28 pixels the avatar shows its shape and its color, but not its material.
- Icons do not change by themselves. [Redraw them](#icons) to match your agent.

## Art styles

An art style redraws the whole character, for example in large pixels, with ink or as knitted yarn. 40 styles are known from games and crafts, 11 are general techniques, and 40 more follow the colors and the light of further games. The shape, the states and the gestures stay the same.

<img src="./docs/art-styles-game.webp" width="800" alt="The avatar in 40 game styles, such as country pixels, heavy ink, a rubber hose cartoon, neon synthwave, knitted yarn and stained glass." />

<img src="./docs/art-styles-general.webp" width="500" alt="The avatar in 11 general styles: detailed pixels, pixel diorama, voxels, low poly, retro 3D, isometric miniature, watercolor, comic ink, paper cutout, claymation and hand-thumbed clay." />

<img src="./docs/art-styles-more.webp" width="800" alt="The avatar in 40 more game styles, such as a swirling card table, a sunken ballroom, candy-colored summit pixels, a handmade puppet, a foggy harbor in oil, a black figure before a waterwheel, a gilded manuscript page, a circus on worn film, impossible stairs in the clouds and a small farm in pixels." />

This is the neon style in each package:

| Package      | Code                                                      |
| ------------ | --------------------------------------------------------- |
| Web          | `avatar.update({ artStyle: 'neon' })`                     |
| HTML         | `<agent-avatar art-style="neon"></agent-avatar>`          |
| SwiftUI      | `AgentAvatar(state, artStyle: .neon)`                     |
| WPF          | `<agent:AgentAvatarView ArtStyle="Neon" />`               |
| Compose      | `AgentAvatar(state, artStyle = AgentArtStyle.NEON)`       |
| React Native | `<AgentAvatar state={state} artStyle="neon" />`           |
| Flutter      | `AgentAvatar(state: state, artStyle: AgentArtStyle.neon)` |

- Every style brings its own colors. Pass a color to draw it in yours.
- The 40 styles of the third picture also color the state symbols from their own palette. A check mark is white in `boiler` and black in `crystal`, for example, so the shape of a symbol tells the state, not its color.
- Pixel styles, `lantern` and `miniature` show the chosen material. Drawn and painted styles take only its edge, such as tufts or curls. Styles that are a material themselves, such as `knit` or `glass`, replace it, and so do the 40 styles of the third picture.
- Below 28 pixels a style keeps its colors and its outline, but not its texture.
- The floating companions take an art style as well. Icons have to be [redrawn](#icons).
- The default is `original`, which shows the material itself.

### Let people choose

Every package includes a list of all styles for the settings of your app. The pictures show your avatar with the shape, the material and the color that you pass. The search also finds the games that inspired a style.

<img src="./docs/style-picker.jpg" width="360" alt="A list with a picture of the avatar in each art style. Next to the search field, the avatar moves in the chosen style." />

```js
import { AgentAvatar, createStylePicker } from 'agent-avatar'

const artStyle = localStorage.getItem('artStyle') ?? 'original'
const avatar = new AgentAvatar({
  target: document.getElementById('avatar'),
  artStyle,
})

createStylePicker({
  target: document.getElementById('art-styles'),
  artStyle,
  onPick(choice) {
    avatar.update({ artStyle: choice })
    localStorage.setItem('artStyle', choice)
  },
})
```

- `onPick` runs as soon as someone chooses a style. Storing the choice is up to your app.
- Give the target a height, such as `480px`. The styles then scroll below the search field.
- `preview: false` hides the moving avatar above the list. Use it when your own avatar is in sight.
- The list takes the font and the text color from your page. Set the CSS variable `--agent-accent` to the color that marks the chosen style.

As HTML, the list is an element that sends a `pick` event.

```html
<agent-style-picker art-style="neon" style="height: 480px"></agent-style-picker>
<script type="module">
  import 'agent-avatar/define'

  document.querySelector('agent-style-picker').addEventListener('pick', (event) => {
    document.querySelector('agent-avatar').setAttribute('art-style', event.detail.artStyle)
  })
</script>
```

In React, write `<agent-style-picker art-style={artStyle} onpick={(event) => setArtStyle(event.detail.artStyle)} />` with the types from [Custom element](#custom-element). In Vue, use `@pick`.

The native packages show the same list. It follows the light or dark mode and scrolls inside its own view, so give it a height on a longer page.

| Package       | Code                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------- |
| SwiftUI       | `AgentStylePicker(selection: $artStyle)`                                                    |
| AppKit, UIKit | `AgentStylePickerView(artStyle: artStyle)` with `onPick`                                    |
| WPF           | `<agent:AgentStylePickerView ArtStyle="{Binding ArtStyle}" />`                              |
| Compose       | `AgentStylePicker(artStyle, onPick = { artStyle = it })`                                    |
| Android views | `AgentStylePickerView(context)` with `onPick`                                               |
| React Native  | `<AgentStylePicker artStyle={artStyle} onPick={setArtStyle} />`                             |
| Flutter       | `AgentStylePicker(artStyle: artStyle, onPick: (value) => setState(() => artStyle = value))` |

In SwiftUI, `@AppStorage("artStyle") private var artStyle = AgentArtStyle.original` stores the choice. Declare it next to the list and next to the avatar, and both stay in step.

### Translate the list

`labels` replaces the English texts. Every package takes the same names, so one JSON file serves all your apps. Swift, Kotlin and C# expect the text of the file, and the web, React Native and Flutter the decoded object.

```json
{
  "title": "Art style",
  "search": "Search styles",
  "game": "Game styles",
  "general": "General styles",
  "more": "More game styles",
  "found": "Styles found: {count}",
  "empty": "No style found",
  "names": {
    "neon": "Neon synthwave"
  },
  "keywords": {
    "neon": ["arcade", "night drive"]
  }
}
```

This example shows the English texts and adds two search words. Leave out what should stay as it is. `names` and `keywords` can have an entry for every style, and the English words keep finding it.

Names wrap between words. In a language without spaces, such as Chinese or Japanese, write `\u200b` where a long name may wrap.

### Where the styles come from

Shaders draw every style from scratch. They follow the common traits of a look, such as its lines, colors and light, and contain no characters, logos or artwork of any game. All titles belong to their owners, who have nothing to do with this project. The list shows only the names in the second column.

The last 40 styles take their colors from practice palettes by [Game Design Map](https://gamedesignmap.com/village/). They are not the official colors of the games.

<details>
<summary>What inspired each style</summary>

| `artStyle`    | Name                   | Inspired by                             |
| ------------- | ---------------------- | --------------------------------------- |
| `gloom`       | Hand-drawn gloom       | Hollow Knight                           |
| `farm`        | Country pixels         | Stardew Valley                          |
| `inked`       | Heavy ink              | Hades                                   |
| `aquarelle`   | Airy watercolor        | GRIS                                    |
| `dither`      | 1-bit dither           | Return of the Obra Dinn                 |
| `oil`         | Expressive oil         | Disco Elysium                           |
| `hatched`     | Hatched comic          | Borderlands 3                           |
| `gothic`      | Gothic etching         | Darkest Dungeon                         |
| `lantern`     | Dark miniature         | Little Nightmares II                    |
| `graffiti`    | Graffiti cel           | Hi-Fi RUSH                              |
| `pulp`        | Sci-fi pulp cover      | No Man's Sky                            |
| `deco`        | Art deco deep sea      | BioShock                                |
| `frost`       | Frost and furnace      | Frostpunk                               |
| `rubberhose`  | Rubber hose cartoon    | Cuphead                                 |
| `toon`        | Soft toon              | The Legend of Zelda: Breath of the Wild |
| `dunes`       | Desert light           | Journey                                 |
| `spirit`      | Glowing spirit         | Ori and the Blind Forest                |
| `silhouette`  | Silhouette             | LIMBO                                   |
| `sumi`        | Ink wash               | Okami                                   |
| `pop`         | Pop collage            | Persona 5 Royal                         |
| `temple`      | Impossible temple      | Monument Valley                         |
| `block`       | Block world            | Minecraft                               |
| `shard`       | Red shards             | SUPERHOT                                |
| `manuscript`  | Illuminated manuscript | Pentiment                               |
| `forest`      | Layered forest         | Firewatch                               |
| `cartridge`   | 8-bit cartridge        | Games for the NES                       |
| `handheld`    | Four-shade handheld    | Games for the first Game Boy            |
| `neon`        | Neon synthwave         | Sayonara Wild Hearts                    |
| `clearline`   | Clear line             | Sable                                   |
| `anime`       | Anime cel              | Genshin Impact                          |
| `knit`        | Knitted yarn           | Yoshi's Woolly World                    |
| `patchwork`   | Patchwork              | LittleBigPlanet                         |
| `bricks`      | Toy bricks             | Games with LEGO bricks                  |
| `crayon`      | Crayon                 | Crayon Physics Deluxe                   |
| `pencil`      | Pencil sketch          | Machinarium                             |
| `woodblock`   | Woodblock print        | Japanese ukiyo-e prints                 |
| `glass`       | Stained glass          | Church windows                          |
| `hologram`    | Hologram               | Displays in science fiction             |
| `glossy`      | 90s render             | Donkey Kong Country                     |
| `pastel`      | Flat pastel            | Untitled Goose Game                     |
| `pixel`       | Detailed pixels        | Games with 16-bit graphics              |
| `diorama`     | Pixel diorama          | Octopath Traveler                       |
| `voxel`       | Voxels                 | Models built from small cubes           |
| `lowpoly`     | Low poly               | Illustrations with few polygons         |
| `retro`       | Retro 3D               | Games for the first PlayStation         |
| `miniature`   | Isometric miniature    | Tilt-shift photographs of models        |
| `watercolor`  | Watercolor             | Paintings on rough paper                |
| `comic`       | Comic ink              | Printed comics                          |
| `papercut`    | Paper cutout           | Paper Mario                             |
| `claymation`  | Claymation             | The Neverhood                           |
| `thumbprint`  | Hand-thumbed clay      | Figures pressed from plasticine         |
| `vortex`      | Swirling card table    | Balatro                                 |
| `marble`      | Sunken ballroom        | BioShock                                |
| `summit`      | Candy summit pixels    | Celeste                                 |
| `chiaroscuro` | Belle epoque oils      | Clair Obscur: Expedition 33             |
| `dungeon`     | Vivid dungeon pixels   | Dead Cells                              |
| `clockwork`   | Painted clockwork      | Dishonored 2                            |
| `lamplight`   | Lamplit town pixels    | Eastward                                |
| `boiler`      | Frozen steam city      | Frostpunk                               |
| `puppet`      | Handmade puppet        | It Takes Two                            |
| `panels`      | White test panels      | Portal 2                                |
| `chiseled`    | Chiseled kung fu film  | Sifu                                    |
| `alarm`       | Red alert horror       | SIGNALIS                                |
| `crystal`     | White and scarlet      | SUPERHOT                                |
| `rubble`      | Wrecked voxels         | Teardown                                |
| `filigree`    | Gilded night city      | Transistor                              |
| `scrapyard`   | Scrapyard comic        | Borderlands 3                           |
| `altar`       | Candlelit paper altar  | Cult of the Lamb                        |
| `crypt`       | Torchlit woodcut       | Darkest Dungeon                         |
| `harbor`      | Foggy harbor oils      | Disco Elysium                           |
| `backbeat`    | Backbeat cartoon       | Hi-Fi RUSH                              |
| `videotape`   | Neon videotape pixels  | Katana ZERO                             |
| `fogbound`    | Fogbound silhouette    | LIMBO                                   |
| `attic`       | Oversized attic        | Little Nightmares II                    |
| `torchlight`  | Torchlit blocks        | Minecraft                               |
| `starship`    | Retro starship cover   | No Man's Sky                            |
| `logbook`     | 1-bit ship log         | Return of the Obra Dinn                 |
| `bokeh`       | Shallow-focus pixels   | Octopath Traveler II                    |
| `ricepaper`   | Rice paper brush       | Okami                                   |
| `marginalia`  | Gilded manuscript page | Pentiment                               |
| `heist`       | Cut-out heist poster   | Persona 5 Royal                         |
| `meadow`      | Windy meadow           | The Legend of Zelda: Breath of the Wild |
| `matinee`     | Circus matinee         | Cuphead                                 |
| `lookout`     | Sunset lookout         | Firewatch                               |
| `astrolabe`   | Astrolabe sketch       | GRIS                                    |
| `brazier`     | Ghost-fire warrior     | Hades                                   |
| `belfry`      | Belfry in the mist     | Hollow Knight                           |
| `mirage`      | Backlit dunes          | Journey                                 |
| `penrose`     | Stairs in the clouds   | Monument Valley                         |
| `glade`       | Glowing glade          | Ori and the Blind Forest                |
| `homestead`   | Homestead pixels       | Stardew Valley                          |

</details>

## Draw your own

People can draw their bot instead of picking a shape. An outline puffs up into a body, two dots become its eyes, and a line that leaves the body becomes an arm or a leg. The bot then has the same states, gestures, materials and art styles as every other shape.

<img src="./docs/doodles.webp" width="768" alt="Two drawings with a few crayon lines, a whale and a penguin. Next to each are five bots that they turned into: in fur, hand-thumbed clay, watercolor, patchwork and neon, and in claymation, comic ink, voxels, knitted yarn and a gilded city at night." />

```js
import { AgentAvatar, createDoodlePad } from 'agent-avatar'

const doodle = localStorage.getItem('doodle') ?? undefined
const avatar = new AgentAvatar({
  target: document.getElementById('avatar'),
  doodle,
})

createDoodlePad({
  target: document.getElementById('pad'),
  doodle,
  onChange(drawing) {
    avatar.update({ doodle: drawing })
  },
  onSave(drawing) {
    localStorage.setItem('doodle', drawing)
  },
})
```

- A drawing is a text of up to 24,000 characters. Most need fewer than 2,000. Store it and pass it as `doodle` to the avatar, the companion and the list of art styles. It replaces `shape`.
- `onChange` runs after each change, with `undefined` once the paper is empty. `onSave` adds a button to the pad.
- Give the target a height, such as `560px`. On a pad that is wider than high, the tools move beside the paper.
- `material`, `artStyle` and `color` change the bot on the paper. The first crayon draws in the color of the bot, and the other eight keep theirs in every art style, as far as its palette allows.
- The pad takes the font and the text color from your page, and follows its light or dark mode. Set the CSS variables `--agent-accent` and `--agent-paper` to the colors of buttons and of the paper.

<img src="./docs/doodle-pad.jpg" width="360" alt="The drawing pad: a clay penguin with colored arms and legs on paper, a row of crayons, a row of stickers, and tabs to draw, shape, and add stickers or letters." />

The pad has four tools:

| Tool     | What people do                                                                                                                            |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Draw     | Draw lines, tap for dots. After a short rest, the drawing becomes a bot. More lines go on top of it. “Draw one for me” draws an example.  |
| Shape    | Press to leave a dent, or pull from the edge for an arm, a leg or an ear.                                                                 |
| Stickers | Tap one of 17 pieces, such as a hat or glasses, to put it where it belongs, or drag it to a place. Chosen pieces can grow, turn and move. |
| Letters  | Tap or type a name. The letters make room for each other.                                                                                 |

Undo takes back up to 80 changes. Everything works with a mouse, a finger or a pen. Buttons, stickers and letters also work with the keyboard: arrow keys move a chosen piece, and Backspace removes it.

### Pictures and films

The button “Share” makes a picture, a picture without a background, or a film of about six seconds in which the drawing draws itself, comes to life and says hello. Phones open their share sheet, and computers save the file. `onFile` hands the file to your app instead, and `share: false` hides the button.

Your code can make the same files without the pad:

```js
import { renderFilm, renderPicture } from 'agent-avatar'

const picture = await renderPicture({ doodle, artStyle: 'patchwork', background: 'transparent' })
const film = await renderFilm({
  doodle,
  onProgress: (share) => console.log(`${Math.round(share * 100)} %`),
})
```

Both are square with 1080 pixels on each side, unless you pass another `size`. Pictures are PNG files. Films are MP4 files with H.264 where the browser can write them, which needs a page on `https` or `localhost`. Other browsers record the film while it plays, some of them as WebM. The `type` of the result tells which one it is. Where a browser can do neither, such as WebKitGTK without its video plugins, the pad offers no film and `renderFilm` rejects.

A strict content security policy has to allow `blob:` in `img-src` and `media-src`.

### HTML

As HTML, the pad is an element. It sends `draw` after each change, `save` when someone presses the button that the attribute `save` adds, and `file` before it shares or saves a file. Call `preventDefault()` on that last event to handle the file yourself.

```html
<agent-doodle-pad save style="height: 560px"></agent-doodle-pad>
<script type="module">
  import 'agent-avatar/define'

  document.querySelector('agent-doodle-pad').addEventListener('save', (event) => {
    document.querySelector('agent-avatar').setAttribute('doodle', event.detail.doodle)
  })
</script>
```

### Native apps

Every native package has the same pad. Give it a height, and keep it out of scrolling pages, which take lines for swipes.

| Package       | Code                                                                                   |
| ------------- | -------------------------------------------------------------------------------------- |
| SwiftUI       | `AgentDoodlePad(doodle: $doodle)`                                                      |
| AppKit, UIKit | `AgentDoodlePadView(doodle: doodle)` with `onChange`                                   |
| WPF           | `<agent:AgentDoodlePadView Doodle="{Binding Doodle}" />`                               |
| Compose       | `AgentDoodlePad(doodle, onChange = { doodle = it })`                                   |
| Android views | `AgentDoodlePadView(context)` with `onChange`                                          |
| React Native  | `<AgentDoodlePad doodle={doodle} onChange={setDoodle} />`                              |
| Flutter       | `AgentDoodlePad(doodle: doodle, onChanged: (value) => setState(() => doodle = value))` |

Store the text, and pass it as `doodle` to the avatar, the companion and the list of art styles. In SwiftUI, `@AppStorage("doodle") private var doodle: String?` does both. `onSave`, which WPF calls `Saved`, adds a button for apps that store a drawing only when people ask for it.

What the button “Share” does depends on the system:

| System  | A finished picture or film                                                                                                                                                                                                                                        |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iOS     | Opens the share sheet. It can save to the photo library once your Info.plist explains why in `NSPhotoLibraryAddUsageDescription`.                                                                                                                                 |
| macOS   | Opens the share menu, which ends with “Save…”. A sandboxed app shows that entry only with the entitlement `com.apple.security.files.user-selected.read-write`.                                                                                                    |
| Android | Goes into the photo library, and the share sheet opens. This needs Android 10, so older versions show no button without `onFile`. Android also has the text `saved`, “Saved to your photos”, which `labels` can translate like those [below](#translate-the-pad). |
| Windows | Asks where to save the file.                                                                                                                                                                                                                                      |

`onFile` hands the file to your app instead. In WPF, handle `FileReady` and set `Handled`. React Native and Flutter bring no share sheet of their own, so their button appears with `onFile`. Their sections show how to share the file from there.

### Translate the pad

`labels` replaces the English texts of the pad, in the same way as those of the [list of art styles](#translate-the-list).

```json
{
  "title": "Drawing pad",
  "hint": "Draw anything. It comes to life as your bot.",
  "surprise": "Draw one for me",
  "undo": "Undo",
  "clear": "Clear",
  "share": "Share",
  "picture": "Picture",
  "cutout": "No background",
  "film": "Short film",
  "filming": "Making the film: {percent}%",
  "send": "Save or share",
  "failed": "That did not work. Try again",
  "back": "Back to the drawing",
  "save": "Save",
  "draw": "Draw",
  "knead": "Shape",
  "stickers": "Stickers",
  "letters": "Letters",
  "press": "Press into the clay to leave a dent.",
  "pull": "Start on the clay and pull past its edge for an arm, a leg or an ear.",
  "thickness": "Line thickness",
  "colors": "Colors",
  "smaller": "Smaller",
  "larger": "Larger",
  "turn": "Turn",
  "remove": "Remove",
  "ready": "Your bot is ready",
  "full": "Nothing more fits on this bot",
  "crayons": {
    "main": "Color of the bot"
  },
  "pieces": {
    "tophat": "Top hat"
  }
}
```

`crayons` can also name `tomato`, `mustard`, `leaf`, `sky`, `plum`, `pink`, `bone` and `liquorice`, and `pieces` can name `eyes`, `glasses`, `nose`, `moustache`, `smile`, `ears`, `tophat`, `bow`, `star`, `heart`, `bunny`, `crown`, `tie`, `flower`, `shoes`, `party` and `eye`.

### Where the pad comes from

The rules that turn lines into clay, the stickers and the examples come from [claymation](https://github.com/jbqvibecoding/claymation) by Narinthon Yangngam, under the MIT license. The pad also opens links to drawings that were made there. See the [notices](./THIRD_PARTY_NOTICES.md).

## Options

These names apply to the web package. The native packages use the same values.

| Option        | Default    | Purpose                                                                                                                                      |
| ------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `state`       | `idle`     | What the agent is doing.                                                                                                                     |
| `progress`    | None       | Completed share of the task from 0 to 1 while `working`.                                                                                     |
| `shape`       | `round`    | `round`, `circle`, `squircle`, `hexagon`, `cushion`, `triangle`, `capsule`, `cloud`, `droplet`, `ghost`, `jellyfish` or `octopus`.           |
| `doodle`      | None       | A [drawing](#draw-your-own) that replaces the shape.                                                                                         |
| `material`    | `fur`      | `fur`, `plush`, `curly`, `velvet`, `clay` or `jelly`.                                                                                        |
| `artStyle`    | `original` | One of the [art styles](#art-styles), such as `neon` or `sumi`.                                                                              |
| `color`       | `blue`     | `blue`, `coral`, `green`, `violet`, `honey`, `cream`, `charcoal` or any color such as `#4f6bff`. Art styles use their own colors by default. |
| `size`        | None       | Width and height in CSS pixels. Without it, the avatar fills the width of its container.                                                     |
| `follow`      | `true`     | Look toward the pointer.                                                                                                                     |
| `interactive` | `false`    | Let the pointer stroke and press the body. The native packages turn this on.                                                                 |
| `shadow`      | `true`     | Draw a contact shadow.                                                                                                                       |
| `finish`      | `auto`     | `fur` draws the material at any size and `flat` a simple drawing. `auto` switches to `flat` below 28 pixels and without WebGL 2.             |
| `motion`      | `auto`     | `full`, `reduced` or `auto`, which follows the system setting. Reduced motion shows a still pose per state.                                  |
| `fps`         | `60`       | Highest frame rate. Calm states run at half of it.                                                                                           |
| `ariaLabel`   | English    | Accessible name.                                                                                                                             |

Omitted options keep their value in an update, and `undefined` restores the default.

## Web apps

Pack the library and install the file in your app.

```sh
# In bloub/agent
pnpm pack

# In your app
npm install ../bloub/agent/agent-avatar-0.1.0.tgz
```

```js
import { AgentAvatar } from 'agent-avatar'

const avatar = new AgentAvatar({
  target: document.getElementById('avatar'),
  state: 'idle',
  size: 96,
})

avatar.update({ state: 'working', progress: 0.4 })
avatar.play('hello')
```

Set `avatar.level` to the loudness of the sound. Call `avatar.destroy()` when you remove the avatar.

### Custom element

Import `agent-avatar/define` to use the avatar as HTML. Attributes match the options, and the element also has `level` and `play()`.

```html
<script type="module">
  import 'agent-avatar/define'
</script>
<agent-avatar state="thinking" size="96"></agent-avatar>
```

React 19 passes the props on. TypeScript needs to know the elements.

```tsx
import 'agent-avatar/define'
import type {
  AgentArtStyle,
  AgentAvatarElement,
  AgentDoodlePadElement,
  AgentMaterial,
  AgentShape,
  AgentState,
  AgentStylePickerElement,
  DoodleEvent,
  DoodleFileEvent,
  StylePickEvent,
} from 'agent-avatar'
import type { DetailedHTMLProps, HTMLAttributes } from 'react'

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'agent-avatar': DetailedHTMLProps<HTMLAttributes<AgentAvatarElement>, AgentAvatarElement> & {
        state?: AgentState
        progress?: number | undefined
        shape?: AgentShape
        doodle?: string | undefined
        material?: AgentMaterial
        'art-style'?: AgentArtStyle
        color?: string
        size?: number
        level?: number | null
      }
      'agent-style-picker': DetailedHTMLProps<
        HTMLAttributes<AgentStylePickerElement>,
        AgentStylePickerElement
      > & {
        'art-style'?: AgentArtStyle
        shape?: AgentShape
        doodle?: string | undefined
        material?: AgentMaterial
        color?: string
        onpick?: (event: StylePickEvent) => void
      }
      'agent-doodle-pad': DetailedHTMLProps<
        HTMLAttributes<AgentDoodlePadElement>,
        AgentDoodlePadElement
      > & {
        doodle?: string | undefined
        material?: AgentMaterial
        'art-style'?: AgentArtStyle
        color?: string
        save?: boolean
        share?: 'false'
        ondraw?: (event: DoodleEvent) => void
        onsave?: (event: DoodleEvent) => void
        onfile?: (event: DoodleFileEvent) => void
      }
    }
  }
}

interface AgentHeaderProps {
  state: AgentState
  progress?: number
}

function AgentHeader({ state, progress }: AgentHeaderProps) {
  return <agent-avatar state={state} progress={progress} size={96} />
}

export { AgentHeader }
```

In Vue, set `compilerOptions.isCustomElement` to `(tag) => tag.startsWith('agent-')`. Then write `<agent-avatar :state="state" size="96" />`.

## macOS and iOS

Build the repository, then add `agent/native/apple` to your Xcode project as a local package. It supports macOS 12, iOS 15 and later.

```swift
import AgentAvatar
import SwiftUI

struct AgentHeader: View {
  let state: AgentState
  let progress: Double?
  @State private var controller = AgentAvatarController()

  var body: some View {
    AgentAvatar(state, progress: progress, controller: controller) {
      controller.play(.hello)
    }
    .frame(width: 96)
  }
}
```

Set `controller.level` to the loudness of the sound. AppKit and UIKit apps use `AgentAvatarView` with the same properties.

On a Mac, add the floating companion and the menu bar icon.

```swift
import AgentAvatar
import AppKit

@MainActor
final class AgentPresence {
  private let companion = AgentCompanion()
  private let status = AgentStatusItem()

  init(menu: NSMenu, openChat: @escaping () -> Void) {
    companion.avatar.onTap = openChat
    companion.menu = menu
    companion.show()
    status.item.menu = menu
  }

  func show(_ state: AgentState, progress: Double? = nil) {
    companion.avatar.progress = progress
    companion.avatar.state = state
    status.state = state
  }
}
```

Run `swift run Demo` in `agent/native/apple` on a Mac to try both.

- A sandboxed Mac app needs the **Outgoing Connections (Client)** capability. WebKit requires it even for local pages.
- In a sheet, add `.interactiveDismissDisabled()` to the [drawing pad](#native-apps), or a line down closes the sheet. UIKit calls this `isModalInPresentation`.
- WebKit has no public switch for a transparent web view on macOS, so the package sets the `drawsBackground` key of `WKWebView`. Keep this in mind for the Mac App Store.

## Windows

Build the repository, then reference `agent/native/windows/AgentAvatar/AgentAvatar.csproj` from your WPF app. It targets .NET 10 and Windows 10 version 2004 or later.

```xml
<Window
    x:Class="MyApp.MainWindow"
    xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
    xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
    xmlns:agent="clr-namespace:AgentAvatar;assembly=AgentAvatar">
    <agent:AgentAvatarView
        Width="96"
        Height="96"
        State="{Binding State}"
        Progress="{Binding Progress}" />
</Window>
```

Set `Level` to the loudness of the sound and call `Play` for a gesture. The companion and the tray icon are separate classes.

```csharp
using AgentAvatar;

sealed class AgentPresence : IDisposable
{
    private readonly CompanionWindow companion = new();
    private readonly AgentTrayIcon tray = new();

    public AgentPresence(Action openChat)
    {
        companion.Avatar.Tapped += (_, _) => openChat();
        tray.Click += (_, _) => openChat();
        companion.Show();
    }

    public void Show(AgentState state, double? progress = null)
    {
        companion.Avatar.Progress = progress;
        companion.Avatar.State = state;
        tray.State = state;
    }

    public void Dispose()
    {
        companion.Close();
        tray.Dispose();
    }
}
```

Run `dotnet run --project Demo` in `agent/native/windows` to try both.

The avatar needs the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/), which Windows 11 includes. Handle `Unavailable` to show a still image without it. The companion counts as a window, so close it when the app should quit after its last window. Call `Dispose` on an avatar, a list of art styles or a drawing pad when its own window closes, which ends its web process.

## Android

Build the repository, then add the three folders to your app module. Android 8 (API level 26) or later is required.

```kotlin
// build.gradle.kts
val avatar = "../../bloub/agent/native/android/src/main"

android {
    sourceSets.getByName("main") {
        kotlin.srcDir("$avatar/kotlin")
        res.srcDir("$avatar/res")
        assets.srcDir("$avatar/assets")
    }
}
```

```kotlin
import agent.avatar.AgentAvatar
import agent.avatar.AgentGesture
import agent.avatar.AgentState
import agent.avatar.rememberAgentAvatarController
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun AgentHeader(
    state: AgentState,
    progress: Float?,
) {
    val controller = rememberAgentAvatarController()

    AgentAvatar(
        state = state,
        modifier = Modifier.size(96.dp),
        progress = progress,
        controller = controller,
        onTap = { controller.play(AgentGesture.HELLO) },
    )
}
```

Set `controller.level` to the loudness of the sound. Without Compose, copy the folders, leave out `AgentAvatar.kt`, `AgentStylePicker.kt` and `AgentDoodlePad.kt`, and use `AgentAvatarView`, `AgentStylePickerView` and `AgentDoodlePadView`. Call `destroy()` on them when the screen goes away.

The avatar needs Android System WebView 85 or later. The view stays empty in older ones, which some phones never update.

## Electron

Install the packed library as for [web apps](#web-apps). Inside your windows, use the avatar like on any page. In the main process, add the companion and the tray icon. Electron 30 or later is required.

```js
import { AgentCompanion, AgentTray } from 'agent-avatar/electron'
import { Menu, app } from 'electron'

let companion
let tray

app.whenReady().then(() => {
  const menu = Menu.buildFromTemplate([{ role: 'quit' }])

  companion = new AgentCompanion({ color: 'blue' })
  companion.onTap = () => companion.play('hello')
  companion.menu = menu
  companion.show()

  tray = new AgentTray()
  tray.tray.setContextMenu(menu)
})

function showState(state, progress = null) {
  companion.update({ state, progress })
  tray.state = state
}
```

- For a [drawing](#draw-your-own), show the pad in one of your windows, send its text to the main process and call `companion.update({ doodle })`. Clicks beside the drawn body reach the window behind.
- Keep `agent-avatar` external when you bundle the main process. It loads its page and images from its own folder.
- The companion counts as a window. Call `companion.destroy()` if the app should quit after its last window, because `window-all-closed` waits for it.
- Apps cannot place windows on Wayland, so the desktop decides where the companion opens there.

## Tauri

Install the packed library as for [web apps](#web-apps) and use it in your windows. For a companion, add a second window to `tauri.conf.json`. Transparent windows need `macOSPrivateApi`, which the Mac App Store does not accept.

```json
{
  "app": {
    "macOSPrivateApi": true,
    "windows": [
      {
        "label": "companion",
        "url": "companion.html",
        "width": 160,
        "height": 160,
        "transparent": true,
        "decorations": false,
        "shadow": false,
        "resizable": false,
        "focusable": false,
        "acceptFirstMouse": true,
        "alwaysOnTop": true,
        "visibleOnAllWorkspaces": true,
        "skipTaskbar": true
      }
    ]
  }
}
```

Enable the `macos-private-api` feature of the `tauri` crate and allow the window to move itself in a capability file.

```json
{
  "identifier": "companion",
  "windows": ["companion"],
  "permissions": [
    "core:default",
    "core:window:allow-set-ignore-cursor-events",
    "core:window:allow-set-position"
  ]
}
```

Give the body of `companion.html` no margin and no background, then load this module.

```ts
import { AgentAvatar } from 'agent-avatar'
import { PhysicalPosition } from '@tauri-apps/api/dpi'
import { listen } from '@tauri-apps/api/event'
import { cursorPosition, getCurrentWindow } from '@tauri-apps/api/window'
import type { AgentAvatarOptions } from 'agent-avatar'

const companion = getCurrentWindow()
const avatar = new AgentAvatar({
  target: document.body,
  interactive: true,
})
const { canvas } = avatar
let press: { x: number; y: number; isDrag: boolean } | null = null
let isSolid = true

/** Follow the cursor with the eyes, or with the window during a drag. */
async function follow() {
  const [cursor, corner] = await Promise.all([cursorPosition(), companion.outerPosition()])
  const x = (cursor.x - corner.x) / devicePixelRatio
  const y = (cursor.y - corner.y) / devicePixelRatio

  if (press?.isDrag) {
    const right = Math.round((x - press.x) * devicePixelRatio)
    const down = Math.round((y - press.y) * devicePixelRatio)
    await companion.setPosition(new PhysicalPosition(corner.x + right, corner.y + down))
    avatar.carry(right / devicePixelRatio, down / devicePixelRatio)
  } else {
    avatar.lookAt(x, y)

    // Clicks beside the body reach the window behind.
    if (!press && avatar.contains(x, y) !== isSolid) {
      isSolid = !isSolid
      await companion.setIgnoreCursorEvents(!isSolid)
    }
  }

  setTimeout(follow, 16)
}

canvas.addEventListener('pointerdown', ({ button, pointerId, clientX: x, clientY: y }) => {
  if (button === 0 && avatar.contains(x, y)) {
    canvas.setPointerCapture(pointerId)
    press = { x, y, isDrag: false }
  }
})
canvas.addEventListener('pointermove', ({ clientX, clientY }) => {
  if (press && !press.isDrag && Math.hypot(clientX - press.x, clientY - press.y) > 5) {
    press.isDrag = true
    avatar.release()
  }
})
canvas.addEventListener('pointerup', () => {
  if (press && !press.isDrag) {
    avatar.play('hello')
  }

  press = null
})

await listen<Partial<AgentAvatarOptions>>('agent', ({ payload }) => avatar.update(payload))
await follow()
```

Emit `agent` with new options from anywhere in the app, for example `emit('agent', { state: 'working', progress: 0.4 })`.

The [drawing pad](#draw-your-own) works in your windows as on any page, but not every web view saves files. Pass this function as `onFile`, and allow `dialog:allow-save` and `fs:allow-write-file` in a capability file.

```ts
import { save } from '@tauri-apps/plugin-dialog'
import { writeFile } from '@tauri-apps/plugin-fs'

async function saveFile(file: File) {
  const path = await save({ defaultPath: file.name })

  if (path) {
    await writeFile(path, new Uint8Array(await file.arrayBuffer()))
  }
}

export { saveFile }
```

## React Native

Build the repository, then pack `agent/native/react-native` and install the file together with [`react-native-webview`](https://github.com/react-native-webview/react-native-webview).

```sh
npm pack ../bloub/agent/native/react-native
npm install react-native-webview ./agent-avatar-react-native-0.1.0.tgz
```

```tsx
import { useRef } from 'react'
import { AgentAvatar } from 'agent-avatar-react-native'
import type { AgentAvatarHandle, AgentState } from 'agent-avatar-react-native'

interface AgentHeaderProps {
  state: AgentState
  progress: number | null
}

function AgentHeader({ state, progress }: AgentHeaderProps) {
  const avatar = useRef<AgentAvatarHandle>(null)

  return (
    <AgentAvatar
      ref={avatar}
      state={state}
      progress={progress}
      onTap={() => avatar.current?.play('hello')}
      style={{ width: 96 }}
    />
  )
}

export { AgentHeader }
```

Send the loudness of the sound with `avatar.current?.setLevel(level)`.

The [drawing pad](#native-apps) hands finished pictures and films to `onFile`. This example shares them with [`expo-file-system`](https://docs.expo.dev/versions/latest/sdk/filesystem/) and [`expo-sharing`](https://docs.expo.dev/versions/latest/sdk/sharing/).

```tsx
import { AgentDoodlePad } from 'agent-avatar-react-native'
import { File, Paths } from 'expo-file-system'
import { shareAsync } from 'expo-sharing'
import type { AgentFile } from 'agent-avatar-react-native'

interface DrawingScreenProps {
  doodle: string | undefined
  onChange: (doodle: string | undefined) => void
}

/** Write the file to the cache first, because the share sheet takes an address. */
async function share({ name, data }: AgentFile) {
  const file = new File(Paths.cache, name)
  await file.write(data, { encoding: 'base64' })
  await shareAsync(file.uri)
}

function DrawingScreen({ doodle, onChange }: DrawingScreenProps) {
  return <AgentDoodlePad doodle={doodle} onChange={onChange} onFile={share} style={{ flex: 1 }} />
}

export { DrawingScreen }
```

## Flutter

Build the repository, then add the package by its path. It supports Android, iOS, macOS and Windows through [`flutter_inappwebview`](https://pub.dev/packages/flutter_inappwebview). Follow that plugin’s setup for each platform.

```yaml
dependencies:
  agent_avatar:
    path: ../bloub/agent/native/flutter
```

```dart
import 'package:agent_avatar/agent_avatar.dart';
import 'package:flutter/widgets.dart';

class AgentHeader extends StatefulWidget {
  const AgentHeader({super.key, required this.state, this.progress});

  final AgentState state;
  final double? progress;

  @override
  State<AgentHeader> createState() => _AgentHeaderState();
}

class _AgentHeaderState extends State<AgentHeader> {
  final _controller = AgentAvatarController();

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 96,
      child: AgentAvatar(
        state: widget.state,
        progress: widget.progress,
        controller: _controller,
        onTap: () => _controller.play(AgentGesture.hello),
      ),
    );
  }
}
```

Set `_controller.level` to the loudness of the sound. On macOS, add `com.apple.security.network.client` to both entitlement files. WebKit requires it even for local pages.

The [drawing pad](#native-apps) hands finished pictures and films to `onFile`. This example shares them with [`share_plus`](https://pub.dev/packages/share_plus).

```dart
import 'package:agent_avatar/agent_avatar.dart';
import 'package:flutter/widgets.dart';
import 'package:share_plus/share_plus.dart';

class DrawingScreen extends StatelessWidget {
  const DrawingScreen({super.key, this.doodle, required this.onChanged});

  final String? doodle;
  final ValueChanged<String?> onChanged;

  @override
  Widget build(BuildContext context) {
    return AgentDoodlePad(
      doodle: doodle,
      onChanged: onChanged,
      onFile: (file) => SharePlus.instance.share(
        ShareParams(
          files: [XFile.fromData(file.bytes, mimeType: file.type)],
          fileNameOverrides: [file.name],
        ),
      ),
    );
  }
}
```

## Other toolkits

Any toolkit with a web view can show `agent/dist/agent-avatar.html`. The file contains everything, loads nothing from the network and has a transparent background. The avatar stays square and centered in the view.

To start in the right state, insert this script right after `<head>`.

```html
<script>
  window.agentAvatarOptions = { state: 'working', progress: 0.4, shape: 'ghost', color: 'coral' }
</script>
```

The page then offers `window.agentAvatar`. WebView2 and parent frames can also post the messages in the second column.

| Call                            | Message                                  | Effect                                                          |
| ------------------------------- | ---------------------------------------- | --------------------------------------------------------------- |
| `agentAvatar.update({ state })` | `{ type: 'update', options: { state } }` | Change some options. `null` restores a default.                 |
| `agentAvatar.level(0.6)`        | `{ type: 'level', value: 0.6 }`          | Send the loudness of the sound, or `null` to imitate a voice.   |
| `agentAvatar.play('hello')`     | `{ type: 'play', gesture: 'hello' }`     | Play a gesture.                                                 |
| `agentAvatar.look(x, y)`        | `{ type: 'look', x, y }`                 | Look at a point, measured from the top left corner of the page. |
| `agentAvatar.carry(dx, dy)`     | `{ type: 'carry', x: dx, y: dy }`        | Let the body trail while the window moves.                      |
| `agentAvatar.release()`         | `{ type: 'release' }`                    | End a press when the app takes over the pointer.                |

It reports `{ type }` messages through the first channel it finds: `webkit.messageHandlers.agentAvatar`, `agentAvatarHost.postMessage` with JSON text, `ReactNativeWebView`, `chrome.webview` or the parent frame.

| Message   | Meaning                                                                                                                                                                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `outline` | The body has the outline `points`, which are pairs of x and y from 0 at the top left to 1 at the bottom right of the square avatar. Use them to let clicks beside the body through. This message comes before `ready` and after each change of shape, drawing, material or art style. |
| `ready`   | The avatar is on screen and accepts calls. Repeat what changed until then.                                                                                                                                                                                                            |
| `press`   | Someone pressed the character at `x` and `y`.                                                                                                                                                                                                                                         |
| `tap`     | Someone clicked or tapped the character.                                                                                                                                                                                                                                              |
| `drag`    | The press turned into a drag. A companion can move its window now.                                                                                                                                                                                                                    |
| `lift`    | The press ended.                                                                                                                                                                                                                                                                      |
| `menu`    | Someone clicked with the secondary button.                                                                                                                                                                                                                                            |

Listen for the end of the web process, which the system may stop when memory runs out, and load the page again.

The same file shows the [list of art styles](#let-people-choose) if you set `agentStylePickerOptions` instead.

```html
<script>
  window.agentStylePickerOptions = { artStyle: 'neon', shape: 'ghost', theme: 'dark' }
</script>
```

Change its options with `agentStylePicker.update(options)` or the message `{ type: 'update', options }`. The list reports `ready`, and `{ type: 'pick', artStyle }` after each choice.

`agentDoodlePadOptions` shows the [drawing pad](#draw-your-own). `save: true` adds the button to save, and `share: false` hides the one for pictures and films.

```html
<script>
  window.agentDoodlePadOptions = { artStyle: 'claymation', save: true, theme: 'dark' }
</script>
```

Change its options with `agentDoodlePad.update(options)` or the same message as for the list. Leave `doodle` out unless your app has another drawing, because people may be drawing at that moment.

| Message  | Meaning                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------ |
| `ready`  | The pad is on screen and accepts calls.                                                                |
| `change` | The drawing changed. `doodle` is its text, or `null` for empty paper.                                  |
| `save`   | Someone pressed the button to save `doodle`.                                                           |
| `file`   | A picture or a film is finished. It has a `name`, a `mime` type and the file as Base64 text in `data`. |

For films, give the page an address that starts with `https` or `file`, which lets it write MP4 files, and let the web view play videos inline and without a tap.

## Icons

| Purpose                                  | Files                                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| iOS and macOS app icon                   | `icons/AppIcon.appiconset` for Xcode, or `icons/AppIcon.icns`                    |
| Windows app icon                         | `icons/AppIcon.ico`                                                              |
| Android launcher icon                    | `@mipmap/agent_launcher`                                                         |
| macOS menu bar                           | `dist/tray/menubar-<state>.png`, already part of the Swift and Electron packages |
| Windows tray                             | `dist/tray/tray-<state>.ico`, already part of the WPF and Electron packages      |
| Android status bar                       | `@drawable/ic_stat_agent_<state>`                                                |
| Widgets, notifications, lists and emails | `icons/stills/<state>.png`                                                       |

To match another look, pass its color, shape and material, or its art style. This redraws every icon with Chrome. Run `pnpm build` afterwards, which copies the tray icons into the Electron package.

```sh
pnpm --filter agent-avatar icons coral --shape ghost --material clay
pnpm --filter agent-avatar icons --shape cloud --art-style neon
pnpm --filter agent-avatar icons --doodle "$(cat my-bot.txt)" --material clay
```

App icons show the face up close, so they leave out the shape. With the text of a [drawing](#draw-your-own), they show the whole bot on a light background. Icons for menu bars, trays and status bars are flat drawings without a texture.

## Performance and accessibility

- Every native avatar runs in its own web view, which takes a process and some memory. Show one live avatar per screen, and use the still images in lists, widgets and notifications.
- Drawing stops while the avatar is hidden or out of view. On a slow device the fur gets thinner and art styles get coarser until the frame rate holds.
- With the system’s reduced motion setting, each state shows a still pose and changes dissolve.
- No state relies on color alone. Each has its own symbol or pose.
- The list of art styles works with the keyboard and with screen readers. It draws each picture once, when it comes into view.
- Turning a drawing into a body takes up to a quarter of a second of work, once per drawing. It is spread over many frames, so the page keeps moving. Drawing itself needs a pointer. For people who cannot use one, the pad offers “Draw one for me”, stickers and letters by keyboard.
- The accessible name describes the state in English. Pass your own text to localize it: `ariaLabel` on the web, `label` in SwiftUI, Compose, React Native and Flutter, `accessibleName` in AppKit, UIKit and Android views, and `AutomationProperties.Name` in WPF. Menu bar and tray icons take a function or a table of labels.

## Test status

The avatar and the packages were developed on Linux. Check the native ones on real devices before you ship them.

| Part                        | Tested                                                                                                                                                                                                                                    | Not tested                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Avatar and embed page       | Every state, shape, material, color and art style in Chromium 85, 88, 92 and current, Firefox 162 and WebKitGTK 2.52. The flat drawing also in WebKitGTK 2.34 and 2.36, which have no WebGL 2. All shaders built for Direct3D 11 in Wine. | Safari, phones, real graphics hardware |
| Drawing pad                 | Lines, stickers, pulled arms and pictures in the same browsers, with a mouse, and in current Chromium also with fingers and the keyboard. Films as MP4 and as recordings in Chromium, and as recordings in Firefox.                       | Safari, phones, real fingers           |
| Art style list              | Pictures, search and choice in Chromium 85 and current, Firefox 162, WebKitGTK 2.34 and 2.52, Electron and Tauri.                                                                                                                         | Safari, phones                         |
| Electron companion and tray | Electron 30 and 45 on Linux, and the Windows build of Electron 30 in Wine, with a real pointer: dragging, clicks beside bodies of different shapes and art styles, menu, and recovery after a crash. Drawings on Linux.                   | macOS and a real Windows PC            |
| Tauri companion             | Tauri 2 on Linux with a real pointer: choosing an art style, dragging and clicks beside the body.                                                                                                                                         | macOS and Windows                      |
| Swift package               | Type-checked in Swift 5 and 6 mode against hand-written declarations of Apple’s frameworks. Logic of the drawing pad run on Linux with stand-ins for them.                                                                                | Compiled with Xcode, run on a device   |
| WPF package                 | Compiled against WPF and WebView2.                                                                                                                                                                                                        | Run on Windows                         |
| Android views and Compose   | Compiled against Android 16 and Compose. Logic of the drawing pad run with stand-ins for the web view and the photo library.                                                                                                              | Built with Gradle, run on a device     |
| React Native                | Type-checked with the real packages. Logic run in a browser with a stand-in for the web view.                                                                                                                                             | Run on a device                        |
| Flutter                     | Analyzed and tested as a widget with a stand-in for the web view.                                                                                                                                                                         | Run on a device                        |

## Change the avatar

- `src/states.ts` describes the pose of each state, and `src/rig.ts` adds springs, loops and reactions.
- `src/shapes.ts` holds the outlines and places the face and the antenna. `src/materials.ts` describes how fibers grow and how each material moves. `src/coats.ts` holds the colors.
- `src/styles.ts` names the art styles and lists their search words. `src/looks.ts` holds their colors and settings, and `src/gl/styles/` the shaders. `src/picker.ts` is the list to choose from.
- `src/gl/` draws the materials. `src/flat.ts` draws the flat version and the outlines for icons.
- `src/doodle/` turns a drawing into a body: `mend.ts` closes its lines, `raise.ts` decides what each of them is, `swell.ts` puffs the outline up, `face.ts` finds a place for the eyes, and `recipe.ts` packs all of it into a text.
- `src/pad.ts` is the drawing pad, `src/export.ts` makes its pictures and `src/film.ts` its films.
- `src/bridge.ts` connects the embed page in `embed/` with its host.

After adding a state, a shape, a material or an art style, `src/states.test.ts` lists the native packages and icons that still need it. Redraw the overviews on this page with `pnpm --filter agent-avatar gallery`. The animation reuses the frame loop of `packages/core/`.
