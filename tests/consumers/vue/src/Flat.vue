<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { BloubBot } from '@meowsora/bloub-vue'
import type { StateId } from '@meowsora/bloub-vue'

const avatar = useTemplateRef('avatar')
const state = ref<StateId>('idle')
</script>

<template>
  <BloubBot
    ref="avatar"
    shape="ghost"
    :size="96"
    :color="state === 'thinking' ? 'purple' : undefined"
    follow
    @state-change="state = $event"
  />
  <button @click="avatar?.seek(state === 'idle' ? 1 : 0)">Toggle thinking</button>
  <output>{{ state }}</output>
</template>
