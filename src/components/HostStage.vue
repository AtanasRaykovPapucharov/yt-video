<template>
  <div class="screen">
    <canvas
      ref="canvas" class="cv" width="1920" height="1080" aria-label="Сцена с куклите"
      @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp" @pointerleave="onUp"
    />
    <div v-if="ui.recording" class="recbadge">● ЗАПИС {{ ui.recTime }}</div>
  </div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, useTemplateRef } from 'vue'
import { ui } from '@/host/settings.js'
import { startRenderer, pointer, getSize } from '@/host/renderer.js'

const canvas = useTemplateRef('canvas')
let stop = null
onMounted(() => { stop = startRenderer(canvas.value) })
onBeforeUnmount(() => stop?.())

// влачене по сцената → активната кукла гледа натам
function toCanvas (e) {
  const r = canvas.value.getBoundingClientRect(), { W, H } = getSize()
  return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]
}
function onDown (e) { canvas.value.setPointerCapture?.(e.pointerId); pointer(...toCanvas(e), true) }
function onMove (e) { pointer(...toCanvas(e)) }
function onUp (e) { pointer(...toCanvas(e), false) }
</script>

<style scoped lang="scss">
.screen {
  position: relative;
  background: #000;
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  justify-content: center;
}
.cv {
  display: block;
  max-width: 100%;
  max-height: 68vh;
  width: auto;
  height: auto;
  cursor: crosshair;
  touch-action: none;
}
.recbadge {
  position: absolute;
  top: 10px;
  right: 10px;
  background: #c21d00;
  color: #fff;
  font: 700 13px Rubik, sans-serif;
  padding: 4px 10px;
  border-radius: 4px;
}
</style>
