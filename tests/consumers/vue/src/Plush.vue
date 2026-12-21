<script setup lang="ts">
import { ref } from 'vue'
import { PlushBot } from '@meowsora/bloub-vue/plush'
import type { PlushCharacterId } from '@meowsora/bloub-vue/plush'

const character = ref<PlushCharacterId>('nexo')
</script>

<template>
  <PlushBot
    :character="character"
    :size="96"
    :eye-scale="character === 'vita' ? 1.2 : undefined"
    transition="warp"
  />
  <button @click="character = character === 'nexo' ? 'vita' : 'nexo'">Switch character</button>
</template>
