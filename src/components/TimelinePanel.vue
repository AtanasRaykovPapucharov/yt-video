<template>
  <div class="tl">
    <TransportBar v-if="bar" />

    <div ref="lanes" class="lanes">
      <!-- линийка -->
      <div class="head ruler-head" />
      <div ref="ruler" class="ruler" @pointerdown="scrubStart">
        <span v-for="m in ticks" :key="m.t" class="tick" :style="{ left: pct(m.t) }">{{ m.label }}</span>
      </div>

      <TrackLane id="music" icon="music_note" :view="view" @seek="seekTo" />
      <TrackLane id="narr" :sub="t('track.host')" icon="record_voice_over" voice :view="view" @seek="seekTo" />
      <TrackLane id="intv" :sub="t('track.guest')" icon="forum" voice :view="view" @seek="seekTo" />
      <PerfLane :view="view" @seek="seekTo" />

      <div class="playhead" :style="{ left: `calc(var(--pad) + var(--head) + (100% - 2 * var(--pad) - var(--head)) * ${phFrac})` }" />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, useTemplateRef } from 'vue'
import TrackLane from '@/components/TrackLane.vue'
import TransportBar from '@/components/TransportBar.vue'
import PerfLane from '@/components/PerfLane.vue'
import { ui } from '@/host/settings.js'
import { position, seek } from '@/host/mixer.js'
import { fmtDur } from '@/host/util.js'
import { useI18n } from 'vue-i18n'

/** bar — с лентата за пускане отгоре (на телефон тя е отделно, над разделите) */
defineProps({ bar: { type: Boolean, default: true } })

const { t } = useI18n()

const ruler = useTemplateRef('ruler')
const busy = computed(() => ui.recording || ui.countdown > 0)

// изгледът побира целия епизод + малко въздух; минимум 30 сек
const view = computed(() => Math.max(30, Math.ceil((ui.dur * 1.1) / 5) * 5))
const pct = x => (x / view.value * 100) + '%'

const ticks = computed(() => {
  const v = view.value, step = v <= 40 ? 5 : v <= 120 ? 10 : v <= 300 ? 30 : 60, out = []
  for (let x = 0; x < v; x += step) out.push({ t: x, label: fmtDur(x) }) // последната не се побира
  return out
})

// плавна черта на позицията
const phFrac = ref(0)
let raf = 0
function loop () {
  phFrac.value = Math.min(1, position() / view.value)
  raf = requestAnimationFrame(loop)
}
onMounted(() => { raf = requestAnimationFrame(loop) })
onBeforeUnmount(() => cancelAnimationFrame(raf))

function seekTo (t) { if (!busy.value) seek(t) }

function scrubStart (e) {
  if (busy.value || !ui.dur) return
  const r = ruler.value.getBoundingClientRect()
  const at = ev => seekTo(Math.max(0, (ev.clientX - r.left) / r.width * view.value))
  at(e)
  const move = ev => at(ev)
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}
</script>

<style scoped lang="scss">
.tl {
  --head: 196px;
  --pad: 12px;
  background: #171615;
}
.lanes {
  position: relative;
  display: grid;
  grid-template-columns: var(--head) minmax(0, 1fr);
  padding: 0 var(--pad) 10px;
  column-gap: 0;
}
.ruler-head { height: 22px; }
.ruler {
  position: relative;
  height: 22px;
  cursor: ew-resize;
  border-bottom: 1px solid var(--line);
  user-select: none;
  touch-action: none;
}
.tick {
  position: absolute;
  top: 3px;
  font-size: 11px;
  color: #8a8279;
  transform: translateX(3px);
  white-space: nowrap;
  &::before { content: ''; position: absolute; left: -3px; top: 0; height: 18px; border-left: 1px solid #3a3530; }
}
.playhead {
  position: absolute;
  top: 0;
  bottom: 10px;
  width: 2px;
  background: #fff;
  box-shadow: 0 0 6px rgba(255, 255, 255, .5);
  pointer-events: none;
  transform: translateX(-1px);
}
// телефон/таблет: заглавията на пътечките стават само икона (менюто е под нея)
@media (max-width: 1023px) {
  .tl { --head: 64px; --pad: 8px; }
}
@media (max-height: 820px) {
  .ruler, .ruler-head { height: 18px; }
  .tick { font-size: 10px; top: 2px; &::before { height: 14px; } }
}
</style>
