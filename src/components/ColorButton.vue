<template>
  <q-btn
    unelevated no-caps class="full-width" icon-right="palette" :label="t('look.color')"
    :style="{ background: model, color: inkFor(model) }"
  >
    <q-popup-proxy cover>
      <q-color v-model="model" format-model="hex" default-view="palette" :palette="palette" no-header-tabs dark />
    </q-popup-proxy>
  </q-btn>
</template>

<script setup>
import { inkFor } from '@/host/util.js'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const model = defineModel({ type: String, required: true })
defineProps({ palette: { type: Array, default: () => [] } })
</script>
