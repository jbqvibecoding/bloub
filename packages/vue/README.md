# @meowsora/bloub-vue

Animated SVG avatars for Vue 3.5.2 and later in the Vue 3 series.

```sh
npm install @meowsora/bloub-vue
```

```vue
<script setup lang="ts">
import { BloubBot } from '@meowsora/bloub-vue'
import { PlushBot } from '@meowsora/bloub-vue/plush'
</script>

<template>
  <BloubBot shape="ghost" color="purple" :size="96" follow />
  <PlushBot character="nexo" state="thinking" :size="96" />
</template>
```

Mounted avatars keep their SVG masks and gradients separate across Vue apps. For multiple server-rendered apps on one page, give each app a distinct `app.config.idPrefix` and use the same prefix when hydrating it.

## Playback and slots

In templates, use `:frozen-at="1"`, `:eye-scale="0"` and other numeric bindings with `:` so Vue passes numbers. Listen to `@state-change`, `@block-change` or `@elapsed-change` for playback updates.

```vue
<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { BloubBot } from '@meowsora/bloub-vue'
import type { StateId } from '@meowsora/bloub-vue'

const avatar = useTemplateRef('avatar')
const current = ref<StateId>('idle')
</script>

<template>
  <BloubBot ref="avatar" playing @state-change="current = $event" />
  <button @click="avatar?.seek(1)">Jump to thinking</button>
  <output>{{ current }}</output>
</template>
```

The template ref exposes `svg`, `seek(index, offset?)` and `renderAt(seconds)`. For custom rendering, use the named `layer` slot. It receives a `BotLayerContext` and replaces the default body and decorations while keeping the orbit paths.

```vue
<BloubBot state="orbit" color="purple">
  <template #layer="{ frame, ink }">
    <path :d="frame().bodyPath" :fill="ink()" />
  </template>
</BloubBot>
```

See the [API](https://github.com/meowsora/bloub/blob/main/docs/api.md), [animation controls](https://github.com/meowsora/bloub/blob/main/docs/animations.md), [server rendering guide](https://github.com/meowsora/bloub/blob/main/docs/ssr.md) and [MIT License](https://github.com/meowsora/bloub/blob/main/LICENSE).
