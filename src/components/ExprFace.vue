<template>
  <!-- малко лице, нарисувано от същите параметри като куклата -->
  <svg :width="size" :height="size" viewBox="0 0 48 48" aria-hidden="true" class="face">
    <circle cx="24" cy="25" r="19" :fill="skin" stroke="currentColor" stroke-width="2.4" />
    <g stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none">
      <path :d="brow(-1)" />
      <path :d="brow(1)" />
    </g>
    <ellipse cx="17" cy="23" rx="3.2" :ry="eyeRy" fill="currentColor" />
    <ellipse cx="31" cy="23" rx="3.2" :ry="eyeRy" fill="currentColor" />
    <path :d="mouth" :fill="open > 1 ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'
import { EXPRESSIONS } from '@/host/renderer.js'

const props = defineProps({
  exp: { type: String, default: 'calm' },
  size: { type: Number, default: 32 },
  skin: { type: String, default: 'transparent' }
})

const E = computed(() => EXPRESSIONS[props.exp] || EXPRESSIONS.calm)
const eyeRy = computed(() => Math.max(1, 3.2 * E.value.eye))
const open = computed(() => E.value.mouth * 10)

// s = -1 лява, 1 дясна вежда; при яд (brow > 0) вътрешният край слиза надолу
function brow (s) {
  const cx = 24 + s * 7, y = 15 + E.value.browY * 0.22, b = E.value.brow * 8
  const inner = cx - s * 5, outer = cx + s * 5
  return `M${outer} ${y - b * 0.5} L${inner} ${y + b * 0.5}`
}

const mouth = computed(() => {
  const sm = E.value.smile, w = 8 + sm * 1.5 - E.value.mouth * 3, y = 33 - sm * 1.5
  if (open.value > 1) return `M${24 - w} ${y} Q24 ${y - 2} ${24 + w} ${y} Q24 ${y + open.value * 1.4} ${24 - w} ${y} Z`
  return `M${24 - w} ${y} Q24 ${y + sm * 6 + 1} ${24 + w} ${y}`
})
</script>

<style scoped>
.face { display: block; flex: none; }
</style>
