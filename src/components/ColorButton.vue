<template>
  <q-btn
    unelevated no-caps class="full-width" icon-right="palette" label="Цвят"
    :style="{ background: model, color: inkFor(model) }"
  >
    <q-popup-proxy cover>
      <q-color v-model="model" format-model="hex" default-view="palette" :palette="palette" no-header-tabs dark />
    </q-popup-proxy>
  </q-btn>
</template>

<script setup>
import { inkFor } from '@/host/util.js'

const model = defineModel({ type: String, required: true })
defineProps({ palette: { type: Array, default: () => [] } })
</script>
