<template>
  <q-page class="studio-page" :style-fn="fill">
    <StageView @pick="pick" />
    <input ref="fileInput" type="file" accept="audio/*,video/*,.mp3,.m4a,.wav,.ogg,.flac" hidden @change="onFile">
  </q-page>
</template>

<script setup>
import { useTemplateRef } from 'vue'
import StageView from '@/components/StageView.vue'
import { loadFile } from '@/host/mixer.js'

// сцената заема точно мястото между горната лента и пътечките
const fill = (offset, height) => ({ height: `${height - offset}px` })

const fileInput = useTemplateRef('fileInput')
let target = 'narr'
function pick (id) { target = id; fileInput.value?.click() }
function onFile (e) {
  const f = e.target.files?.[0]
  e.target.value = ''
  if (f) loadFile(target, f)
}
</script>

<style scoped lang="scss">
.studio-page {
  padding: 12px;
  display: flex;
  min-height: 0 !important;
}
</style>
