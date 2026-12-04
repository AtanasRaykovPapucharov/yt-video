<template>
  <div class="tl" :class="{ collapsed: !ui.timeline }">
    <!-- пусни / дубъл -->
    <div class="bar">
      <q-btn round flat dense color="grey-4" icon="skip_previous" aria-label="Към началото" :disable="!ui.dur || busy" @click="act('home')">
        <q-tooltip>Към началото · Home</q-tooltip>
      </q-btn>
      <q-btn
        round unelevated color="secondary" text-color="dark" :icon="ui.playing ? 'pause' : 'play_arrow'"
        :aria-label="ui.playing ? 'Пауза' : 'Пусни'" :disable="!ui.dur || busy" @click="act('play')"
      >
        <q-tooltip>Пусни / пауза · интервал</q-tooltip>
      </q-btn>
      <span class="time"><b>{{ fmtPos(ui.pos) }}</b> / {{ fmtDur(ui.dur) }}</span>

      <q-btn
        no-caps unelevated dense class="take q-px-sm" :class="{ on: ui.take }" :disable="busy"
        :aria-pressed="ui.take ? 'true' : 'false'" @click="act('take')"
      >
        <span class="dot" />Дубъл<span class="kbd">R</span>
        <q-tooltip max-width="280px">
          Докато е включен и лентата върви, изражения, поглед, хедбенг и лента се записват в пътечката „Кукловод“.
          Пипнатото заменя старото само в изсвирения отрязък.
        </q-tooltip>
      </q-btn>
      <span v-if="ui.take" class="take-note gt-xs">{{ ui.playing ? 'Записвам действията ти…' : 'Пусни лентата и действай' }}</span>
      <span v-else-if="ui.status" class="take-note gt-xs">{{ ui.status }}</span>

      <q-space />
      <q-btn
        flat dense round color="grey-5" :icon="ui.timeline ? 'expand_more' : 'expand_less'"
        :aria-label="ui.timeline ? 'Скрий пътечките' : 'Покажи пътечките'" @click="ui.timeline = !ui.timeline"
      />
    </div>

    <div v-show="ui.timeline" ref="lanes" class="lanes">
      <!-- линийка -->
      <div class="head ruler-head" />
      <div ref="ruler" class="ruler" @pointerdown="scrubStart">
        <span v-for="m in ticks" :key="m.t" class="tick" :style="{ left: pct(m.t) }">{{ m.label }}</span>
      </div>

      <TrackLane id="music" title="Музика" icon="music_note" :view="view" @seek="seekTo" />
      <TrackLane id="narr" title="Разказ" sub="водещ" icon="record_voice_over" voice :view="view" @seek="seekTo" />
      <TrackLane id="intv" title="Интервю" sub="гост" icon="forum" voice :view="view" @seek="seekTo" />
      <PerfLane :view="view" @seek="seekTo" />

      <div class="playhead" :style="{ left: `calc(12px + var(--head) + (100% - 24px - var(--head)) * ${phFrac})` }" />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, useTemplateRef } from 'vue'
import TrackLane from '@/components/TrackLane.vue'
import PerfLane from '@/components/PerfLane.vue'
import { ui } from '@/host/settings.js'
import { position, seek } from '@/host/mixer.js'
import { act } from '@/host/actions.js'
import { fmtDur } from '@/host/util.js'

const ruler = useTemplateRef('ruler')
const busy = computed(() => ui.recording || ui.countdown > 0)

// изгледът побира целия епизод + малко въздух; минимум 30 сек
const view = computed(() => Math.max(30, Math.ceil((ui.dur * 1.1) / 5) * 5))
const pct = t => (t / view.value * 100) + '%'
const fmtPos = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`

const ticks = computed(() => {
  const v = view.value, step = v <= 40 ? 5 : v <= 120 ? 10 : v <= 300 ? 30 : 60, out = []
  for (let t = 0; t < v; t += step) out.push({ t, label: fmtDur(t) }) // последната не се побира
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
  background: #171615;
  border-top: 1px solid var(--line);
}
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  min-height: 52px;
}
.time {
  font: 500 14px Rubik, sans-serif;
  font-variant-numeric: tabular-nums;
  color: var(--mute);
  white-space: nowrap;
  min-width: 96px;
  b { color: var(--ink); font-weight: 600; }
}
.take {
  background: #26231f;
  color: var(--ink);
  border: 1px solid var(--line);
  min-height: 34px;
  .dot { width: 10px; height: 10px; border-radius: 50%; background: #6a625a; margin-right: 8px; }
  &.on { background: #3a1410; border-color: #e2231a; .dot { background: #ff3b30; box-shadow: 0 0 8px #ff3b30; } }
}
.take-note { font-size: 13px; color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1 1 auto; }
.lanes {
  position: relative;
  display: grid;
  grid-template-columns: var(--head) minmax(0, 1fr);
  padding: 0 12px 10px;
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
@media (max-width: 600px) {
  .tl { --head: 120px; }
}
@media (max-height: 820px) {
  .bar { min-height: 44px; padding: 3px 12px; }
  .ruler, .ruler-head { height: 18px; }
  .tick { font-size: 10px; top: 2px; &::before { height: 14px; } }
}
</style>
