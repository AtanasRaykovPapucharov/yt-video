<template>
  <div class="tl">
    <TransportBar v-if="bar" />

    <div ref="lanes" class="lanes" @wheel="onWheel">
      <!-- линийка + приближаване -->
      <div class="head ruler-head">
        <q-btn flat dense round size="xs" icon="remove" color="grey-5" :aria-label="t('act.zoomOut')" :disable="ui.tl.fit" @click="zoomOut">
          <q-tooltip>{{ t('act.zoomOut') }} · −</q-tooltip>
        </q-btn>
        <q-btn flat dense round size="xs" icon="add" color="grey-5" :aria-label="t('act.zoomIn')" :disable="ui.tl.len <= MIN_LEN + 0.01" @click="zoomIn">
          <q-tooltip>{{ t('act.zoomIn') }} · + · Ctrl + {{ t('tl.wheel') }}</q-tooltip>
        </q-btn>
        <q-btn flat dense round size="xs" icon="fit_screen" :color="ui.tl.fit ? 'grey-7' : 'primary'" :aria-label="t('act.zoomFit')" @click="fit">
          <q-tooltip>{{ t('act.zoomFit') }} · 0</q-tooltip>
        </q-btn>
      </div>
      <div
        ref="ruler" class="ruler" role="slider" tabindex="-1" :aria-label="t('tl.position')"
        :aria-valuemin="0" :aria-valuemax="Math.round(ui.dur * 10) / 10" :aria-valuenow="Math.round(ui.pos * 10) / 10"
        @pointerdown="scrubStart" @click.stop @dblclick="fit"
      >
        <span v-for="m in ticks" :key="m.t" class="tick" :style="{ left: pct(m.t - from) }">{{ m.label }}</span>
      </div>

      <TrackLane id="music" icon="music_note" :from="from" :len="len" @seek="seekTo" />
      <TrackLane v-for="c in lanesList" :id="c.voice" :key="c.voice" :sub="c.sub" :icon="c.icon" voice :from="from" :len="len" @seek="seekTo" />
      <PerfLane :from="from" :len="len" @seek="seekTo" />

      <!-- лента за превъртане, когато е приближено -->
      <div class="head" />
      <div class="hbar" :class="{ off: ui.tl.fit }" @pointerdown.self="barJump">
        <i v-if="!ui.tl.fit" :style="{ left: thumb.left + '%', width: thumb.width + '%' }" @pointerdown="thumbDown" />
      </div>

      <div v-if="ui.snap != null && inView(ui.snap)" class="guide" :style="{ left: lx(ui.snap) }" />
      <div v-show="phVis" class="playhead" :style="{ left: lx(ph) }" />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, useTemplateRef } from 'vue'
import TrackLane from '@/components/TrackLane.vue'
import TransportBar from '@/components/TransportBar.vue'
import PerfLane from '@/components/PerfLane.vue'
import { ui, cast } from '@/host/settings.js'
import { position, seek, isPlaying } from '@/host/mixer.js'
import { zoom, zoomIn, zoomOut, fit, scrollBy, scrollTo, follow, fitLen, MIN_LEN } from '@/host/viewport.js'
import { useI18n } from 'vue-i18n'

/** bar — с лентата за пускане отгоре (на телефон тя е отделно, над разделите) */
defineProps({ bar: { type: Boolean, default: true } })

const { t } = useI18n()
// по една гласова пътечка за всяка кукла
const ICONS = ['record_voice_over', 'forum', 'interpreter_mode', 'interpreter_mode']
const lanesList = computed(() => cast().map((c, i) => ({
  voice: c.voice,
  icon: ICONS[i],
  sub: c.id === 'host' ? t('track.host') : c.id === 'guest' ? t('track.guest') : t('pp.puppetN', { n: c.id.slice(1) }).toLowerCase()
})))
const lanes = useTemplateRef('lanes')
const ruler = useTemplateRef('ruler')
const busy = computed(() => ui.recording || ui.countdown > 0)

const from = computed(() => ui.tl.from)
const len = computed(() => ui.tl.len)
const pct = x => (x / len.value * 100) + '%'
const inView = tm => tm >= from.value && tm <= from.value + len.value
// x в .lanes: отстъп + заглавия + дял от тялото
const lx = tm => `calc(var(--pad) + var(--head) + (100% - 2 * var(--pad) - var(--head)) * ${(tm - from.value) / len.value})`

const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200]
const ticks = computed(() => {
  const step = STEPS.find(s => len.value / s <= 12) || 1200, out = []
  const first = Math.ceil(from.value / step - 1e-9) * step
  for (let x = first; x < from.value + len.value - step * 0.3; x += step) {
    const v = Math.round(x * 10) / 10
    const sec = v % 60
    out.push({ t: v, label: `${Math.floor(v / 60)}:${(step < 1 ? sec.toFixed(1).padStart(4, '0') : String(Math.round(sec)).padStart(2, '0'))}` })
  }
  return out
})

// лента за превъртане
const thumb = computed(() => {
  const total = Math.max(fitLen(), from.value + len.value)
  return { left: from.value / total * 100, width: Math.max(4, len.value / total * 100) }
})
function thumbDown (e) {
  e.preventDefault()
  const w = e.target.parentElement.getBoundingClientRect().width, x0 = e.clientX, f0 = from.value
  const total = Math.max(fitLen(), from.value + len.value)
  const move = ev => scrollTo(f0 + (ev.clientX - x0) / w * total)
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}
function barJump (e) {
  const r = e.currentTarget.getBoundingClientRect()
  const total = Math.max(fitLen(), from.value + len.value)
  scrollTo((e.clientX - r.left) / r.width * total - len.value / 2)
}

// колелце: Ctrl/Cmd (или щипване на тъчпада) — приближаване под мишката; хоризонтално или Shift — превъртане
function onWheel (e) {
  const r = ruler.value.getBoundingClientRect()
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault()
    const at = from.value + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * len.value
    zoom(Math.exp(e.deltaY * 0.003), at)
  } else if (!ui.tl.fit && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) {
    e.preventDefault()
    scrollBy((e.shiftKey ? e.deltaY || e.deltaX : e.deltaX) / r.width * len.value)
  }
}

// плавна черта на позицията; докато свири — изгледът я следва
const ph = ref(0)
const phVis = computed(() => inView(ph.value))
let raf = 0
function loop () {
  ph.value = position()
  if (isPlaying()) follow(ph.value)
  raf = requestAnimationFrame(loop)
}
onMounted(() => { raf = requestAnimationFrame(loop) })
onBeforeUnmount(() => cancelAnimationFrame(raf))

function seekTo (tm) { if (!busy.value) { seek(tm); follow(tm) } }

function scrubStart (e) {
  if (busy.value || !ui.dur) return
  const r = ruler.value.getBoundingClientRect()
  const at = ev => seekTo(Math.max(0, from.value + (ev.clientX - r.left) / r.width * len.value))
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
  padding: 0 var(--pad) 4px;
  column-gap: 0;
}
.ruler-head {
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  padding-right: 6px;
  :deep(.q-btn) { min-width: 20px; min-height: 20px; }
}
.ruler {
  position: relative;
  height: 22px;
  cursor: ew-resize;
  border-bottom: 1px solid var(--line);
  user-select: none;
  touch-action: none;
  overflow: hidden;
}
.tick {
  position: absolute;
  top: 3px;
  font-size: 11px;
  color: #8a8279;
  transform: translateX(3px);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  &::before { content: ''; position: absolute; left: -3px; top: 0; height: 18px; border-left: 1px solid #3a3530; }
}
// лентата за превъртане — като останалите скролери
.hbar {
  position: relative;
  height: 10px;
  margin-top: 3px;
  border-radius: 3px;
  touch-action: none;
  &.off { visibility: hidden; }
  i {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: 3px;
    background: rgba(255, 255, 255, .2);
    cursor: grab;
    &:hover { background: rgba(255, 255, 255, .3); }
    &:active { background: rgba(255, 255, 255, .5); cursor: grabbing; }
  }
}
.playhead, .guide {
  position: absolute;
  top: 0;
  bottom: 14px;
  pointer-events: none;
}
.playhead {
  width: 2px;
  background: #fff;
  box-shadow: 0 0 6px rgba(255, 255, 255, .5);
  transform: translateX(-1px);
}
// магнитът: къде се залепи клипът
.guide {
  border-left: 1px dashed var(--acc);
  z-index: 3;
}
// телефон/таблет: заглавията на пътечките стават само икона (менюто е под нея)
@media (max-width: 1023px) {
  .tl { --head: 64px; --pad: 8px; }
  .ruler-head { padding-right: 2px; gap: 0; }
}
// пръст: по-висока линийка (иначе докосване до разделите отгоре отива на тях)
@media (pointer: coarse) {
  .ruler, .ruler-head { height: 32px; }
  .tick { top: 8px; &::before { top: -8px; height: 32px; } }
}
@media (max-height: 820px) {
  .ruler, .ruler-head { height: 18px; }
  .tick { font-size: 10px; top: 2px; &::before { height: 14px; } }
}
</style>
