<template>
  <!-- малка глава на куклата: с нейната визия и текущото изражение -->
  <canvas ref="cv" class="pthumb" :width="size * 2" :height="size * 2" :style="{ width: size + 'px', height: size + 'px' }" aria-hidden="true" />
</template>

<script setup>
import { useTemplateRef, watch, onMounted } from 'vue'
import { drawHost } from '@/host/character.js'
import { EXPRESSIONS } from '@/host/renderer.js'
import { ui } from '@/host/settings.js'

const props = defineProps({
  look: { type: Object, required: true },
  exp: { type: String, default: 'calm' },
  size: { type: Number, default: 38 }
})
const cv = useTemplateRef('cv')

function draw () {
  const c = cv.value, g = c?.getContext?.('2d')
  if (!g) return
  g.clearRect(0, 0, c.width, c.height)
  const E = EXPRESSIONS[props.exp] || EXPRESSIONS.calm
  const st = { mouth: 0, wide: 0.5, blink: 0, kick: 0, lookX: 0, lookY: 0, headX: 0, headY: 0, tilt: 0, squash: 0, hair: 0, bodyY: 0, exp: { ...E } }
  const k = c.height * 0.72 / 264 // лицето заема ~3/4 от кръгчето
  try { drawHost(g, st, { ...props.look, body: 'none', phones: false }, 0, { x: c.width / 2, y: c.height * 0.54, k }) } catch { /* снимката още се зарежда */ }
}
onMounted(draw)
watch(() => [JSON.stringify(props.look), props.exp, props.size, ui.imgVer], draw, { flush: 'post' })
</script>

<style scoped>
.pthumb { display: block; }
</style>
