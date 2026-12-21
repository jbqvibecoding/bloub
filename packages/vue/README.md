# @meowsora/bloub-vue

Animated SVG avatars for Vue. Bind an animation to a reactive value or use a template ref to control playback.

[Playground](https://bloub.meowsora.com/) · [Avatar reference](https://github.com/meowsora/bloub/blob/main/docs/avatars.md) · [Server rendering](https://github.com/meowsora/bloub/blob/main/docs/ssr.md) · [MIT License](https://github.com/meowsora/bloub/blob/main/LICENSE)

```sh
npm install @meowsora/bloub-vue@next
```

## Animate an avatar

Check the box to compare the `thinking` state in both styles. The ghost turns into three dots, and the octopus shows them above its head.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { BloubBot } from '@meowsora/bloub-vue'
import { PlushBot } from '@meowsora/bloub-vue/plush'

const thinking = ref(false)
</script>

<template>
  <label><input v-model="thinking" type="checkbox" /> Thinking</label>
  <BloubBot
    shape="ghost"
    color="#7561ee"
    expression="curious"
    :size="96"
    :state="thinking ? 'thinking' : 'idle'"
    follow
  />
  <PlushBot
    shape="octopus"
    color="#17b49a"
    expression="confused"
    :size="96"
    :state="thinking ? 'thinking' : 'idle'"
  />
</template>
```

Bind numeric props with a leading colon, as in `:size="96"` or `:frozen-at="1"`. To use a plush preset, replace `shape` and `color` with `character="nexo"`.

## Control playback

Set `playing` to loop the built-in sequence. A template ref on `BloubBot` exposes `svg`, `seek(index, offset?)`, and `renderAt(seconds)`. Listen for `@state-change`, `@block-change`, and `@elapsed-change` to keep your controls in sync.

```vue
<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { BloubBot } from '@meowsora/bloub-vue'
import type { StateId } from '@meowsora/bloub-vue'

const avatar = useTemplateRef('avatar')
const current = ref<StateId>('idle')
</script>

<template>
  <BloubBot ref="avatar" :size="96" playing @state-change="current = $event" />
  <button type="button" @click="avatar?.seek(1)">Jump to thinking</button>
  <output>{{ current }}</output>
</template>
```

## Draw a custom layer

Use the `layer` slot to supply your own SVG content between the back and front orbit paths. This example draws only the body inside the rings.

```vue
<BloubBot state="orbit" color="purple">
  <template #layer="{ frame, ink }">
    <path :d="frame().bodyPath" :fill="ink()" />
  </template>
</BloubBot>
```

Explore [shapes and expressions](https://github.com/meowsora/bloub/blob/main/docs/api.md), [animation states and cycles](https://github.com/meowsora/bloub/blob/main/docs/animations.md), and [plush characters](https://github.com/meowsora/bloub/blob/main/docs/plush.md).
