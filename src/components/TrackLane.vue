<template>
  <!-- заглавие на пътечката -->
  <div class="head" :class="{ dim: S.mix[id].mute }">
    <q-icon :name="icon" size="18px" :color="active ? 'primary' : 'grey-6'" class="q-mr-xs" />
    <div class="names">
      <div class="title">{{ title }} <span v-if="sub" class="sub">· {{ sub }}</span></div>
      <div class="meter" aria-hidden="true">
        <i ref="meter" />
        <b v-if="voice" class="gate" :style="{ left: Math.min(100, S.lip[id].gate * 600) + '%' }" />
      </div>
    </div>
    <q-btn
      flat dense round size="sm" class="mute" :icon="S.mix[id].mute ? 'volume_off' : 'volume_up'"
      :color="S.mix[id].mute ? 'negative' : 'grey-5'" :aria-label="S.mix[id].mute ? t('lane.unmute', { track: title }) : t('lane.mute', { track: title })"
      @click="S.mix[id].mute = !S.mix[id].mute"
    />
    <q-btn flat dense round size="sm" icon="more_vert" color="grey-5" :aria-label="t('lane.more', { track: title })">
      <q-menu anchor="top right" self="bottom right" class="lane-menu">
        <q-list dense style="min-width: 240px">
          <q-item clickable v-close-popup :disable="busy" @click="pick"><q-item-section avatar><q-icon name="upload_file" /></q-item-section><q-item-section>{{ t('lane.loadFile') }}</q-item-section></q-item>
          <q-item v-if="voice" clickable v-close-popup :disable="busy" @click="useMic(id)"><q-item-section avatar><q-icon name="mic" /></q-item-section><q-item-section>{{ t('lane.liveMic') }}</q-item-section></q-item>
          <q-item v-if="voice" clickable v-close-popup :disable="!active || !!ui.calibrating" @click="calibrate(id)">
            <q-item-section avatar><q-icon name="auto_fix_high" /></q-item-section>
            <q-item-section>
              <q-item-label>{{ t('lane.calibrate') }}</q-item-label>
              <q-item-label caption>{{ ui.ch[id].kind === 'mic' ? t('lane.calMic') : t('lane.calFile') }}</q-item-label>
            </q-item-section>
          </q-item>
          <q-separator spaced />
          <q-item tag="label" class="lt-md">
            <q-item-section avatar><q-toggle :model-value="!S.mix[id].mute" dense color="primary" @update:model-value="v => (S.mix[id].mute = !v)" /></q-item-section>
            <q-item-section>{{ title }}</q-item-section>
          </q-item>
          <q-item>
            <q-item-section avatar><q-icon name="volume_up" /></q-item-section>
            <q-item-section><q-slider v-model="S.mix[id].vol" :min="0" :max="1.5" :step="0.05" dense color="primary" :aria-label="t('lane.volume', { track: title })" /></q-item-section>
          </q-item>
          <q-item v-if="id === 'music'" tag="label">
            <q-item-section avatar><q-toggle v-model="S.duck" dense color="primary" /></q-item-section>
            <q-item-section>{{ t('lane.duck') }}</q-item-section>
          </q-item>
          <q-item v-if="ui.ch[id].kind === 'file'">
            <q-item-section avatar><q-icon name="schedule" /></q-item-section>
            <q-item-section>
              <q-input v-model.number="S.mix[id].offset" type="number" :min="0" :step="0.5" dense filled dark :suffix="t('common.sec')" :label="t('lane.startsAfter')" :disable="busy" />
            </q-item-section>
          </q-item>
          <q-separator v-if="active" spaced />
          <q-item v-if="active" clickable v-close-popup :disable="busy" @click="clearChannel(id)">
            <q-item-section avatar><q-icon name="delete_outline" color="negative" /></q-item-section><q-item-section>{{ t('lane.clear') }}</q-item-section>
          </q-item>
        </q-list>
      </q-menu>
    </q-btn>
    <input ref="fileInput" type="file" accept="audio/*,video/*,.mp3,.m4a,.wav,.ogg,.flac" hidden @change="onFile">
  </div>

  <!-- тяло на пътечката -->
  <div
    ref="body" class="body" :class="{ over: dragOver }"
    @dragenter.prevent.stop="dragOver = true" @dragover.prevent.stop="dragOver = true" @dragleave="dragOver = false"
    @drop.prevent.stop="onDrop" @pointerdown.self="seekAt"
  >
    <button v-if="ui.ch[id].kind === 'none'" class="empty" type="button" :disable="busy" @click="pick">
      {{ t('lane.dropHere') }} <u>{{ t('lane.choose') }}</u>
    </button>
    <div v-else-if="ui.ch[id].kind === 'mic'" class="mic">
      <q-icon name="mic" size="16px" /> {{ t('lane.liveMic') }}
      <span v-if="ui.calibrating === id" class="q-ml-sm">· {{ t('lane.calibrating') }}</span>
    </div>
    <div
      v-else ref="clip" class="clip" :class="{ drag: dragging, muted: S.mix[id].mute }"
      :style="{ left: pct(S.mix[id].offset), width: pct(ui.ch[id].dur || 1) }"
      :title="t('lane.dragTip') + ' · ' + ui.ch[id].name"
      @pointerdown="clipDown"
    >
      <canvas ref="wave" class="wave" />
      <span class="clipname">{{ ui.ch[id].name }}</span>
      <span v-if="dragging" class="offset">{{ S.mix[id].offset.toFixed(1) }} {{ t('common.sec') }}</span>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, useTemplateRef, nextTick } from 'vue'
import { S, ui } from '@/host/settings.js'
import { loadFile, useMic, clearChannel, calibrate, getWave, chName } from '@/host/mixer.js'
import { setMeter } from '@/host/renderer.js'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  id: { type: String, required: true },
  sub: { type: String, default: '' },
  icon: { type: String, default: 'graphic_eq' },
  voice: { type: Boolean, default: false },
  view: { type: Number, required: true }
})
const emit = defineEmits(['seek'])
const { t } = useI18n()
const title = computed(() => chName(props.id))

const fileInput = useTemplateRef('fileInput')
const body = useTemplateRef('body')
const clip = useTemplateRef('clip')
const wave = useTemplateRef('wave')
const meter = useTemplateRef('meter')
const dragOver = ref(false)
const dragging = ref(false)
const active = computed(() => ui.ch[props.id].kind !== 'none')
const busy = computed(() => ui.recording || ui.countdown > 0)
const pct = x => (x / props.view * 100) + '%'

onMounted(() => setMeter(props.id, meter.value))
onBeforeUnmount(() => setMeter(props.id, null))

function pick () { fileInput.value?.click() }
function onFile (e) {
  const f = e.target.files?.[0]
  e.target.value = ''
  if (f) loadFile(props.id, f)
}
function onDrop (e) {
  dragOver.value = false
  ui.dragging = false
  if (busy.value) return
  const f = e.dataTransfer?.files?.[0]
  if (f) loadFile(props.id, f)
}
function seekAt (e) {
  const r = body.value.getBoundingClientRect()
  emit('seek', Math.max(0, (e.clientX - r.left) / r.width * props.view))
}

// влачене на клипа → отместване; кратко щракване → скок до мястото
function clipDown (e) {
  if (busy.value) return
  e.preventDefault()
  const r = body.value.getBoundingClientRect(), x0 = e.clientX, start = S.mix[props.id].offset
  let moved = false
  const move = ev => {
    const dx = ev.clientX - x0
    if (!moved && Math.abs(dx) < 4) return
    moved = true
    dragging.value = true
    const step = ev.shiftKey ? 1 : 0.1
    S.mix[props.id].offset = Math.max(0, Math.round((start + dx / r.width * props.view) / step) * step)
  }
  const up = ev => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    dragging.value = false
    if (!moved) emit('seek', Math.max(0, (ev.clientX - r.left) / r.width * props.view))
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

// вълнова форма
function draw () {
  const c = wave.value, el = clip.value
  if (!c || !el) return
  const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight), dpr = window.devicePixelRatio || 1
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr)
  const g = c.getContext('2d')
  g.scale(dpr, dpr)
  g.clearRect(0, 0, w, h)
  const wv = getWave(props.id)
  if (!wv) {
    g.fillStyle = 'rgba(255,255,255,.08)'
    g.fillRect(0, h / 2 - 1, w, 2)
    return
  }
  const { peaks } = wv
  let max = 0.01
  for (const p of peaks) if (p > max) max = p
  g.fillStyle = props.id === 'music' ? 'rgba(159,182,255,.75)' : 'rgba(255,140,110,.85)'
  for (let x = 0; x < w; x++) {
    const p = peaks[Math.floor(x / w * peaks.length)] / max
    const bh = Math.max(1, p * (h - 6))
    g.fillRect(x, (h - bh) / 2, 1, bh)
  }
}
let ro = null
watch(clip, el => { ro?.disconnect(); if (el) { ro = new ResizeObserver(draw); ro.observe(el) } })
watch(() => [ui.waveVer, ui.ch[props.id].dur, props.view], () => nextTick(draw))
onBeforeUnmount(() => ro?.disconnect())
</script>

<style scoped lang="scss">
.head {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 46px;
  padding-right: 8px;
  border-bottom: 1px solid #24211e;
  &.dim .names { opacity: .5; }
}
.names { flex: 1 1 auto; min-width: 0; }
.title { font: 600 13px Rubik, sans-serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sub { color: var(--mute); font-weight: 400; }
.meter {
  position: relative;
  height: 5px;
  margin-top: 4px;
  background: #2a2622;
  border-radius: 3px;
  overflow: hidden;
  i { display: block; height: 100%; width: 0; background: var(--acc); }
  .gate { position: absolute; top: 0; bottom: 0; width: 2px; background: #fff; opacity: .7; }
}
.body {
  position: relative;
  height: 46px;
  border-bottom: 1px solid #24211e;
  background: repeating-linear-gradient(90deg, transparent 0 59px, rgba(255, 255, 255, .025) 59px 60px);
  &.over { background: rgba(255, 77, 46, .12); outline: 2px dashed var(--acc); outline-offset: -2px; }
}
// нисък екран (лаптоп, панел до чата) — по-тесни пътечки, повече място за сцената
// телефон/таблет: само икона + меню, по-високи пътечки за пръст
@media (max-width: 1023px) {
  .head { padding-right: 2px; gap: 2px; :deep(.q-btn) { min-width: 40px; min-height: 40px; } }
  .title, .mute { display: none; }
  .meter { margin-top: 0; width: 18px; }
}
@media (max-height: 820px) {
  .head, .body { height: 34px; }
  .clip { top: 3px; bottom: 3px; }
  .empty, .mic { inset: 3px 0; }
  .meter { margin-top: 2px; }
}
.empty {
  position: absolute;
  inset: 5px 0;
  width: 100%;
  border: 1px dashed #4a443e;
  border-radius: 5px;
  background: transparent;
  color: var(--mute);
  font: 400 13px Rubik, sans-serif;
  cursor: pointer;
  &:hover:not(:disabled) { border-color: var(--acc); color: var(--ink); }
}
.mic {
  position: absolute;
  inset: 5px 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border-radius: 5px;
  background: rgba(255, 77, 46, .14);
  border: 1px solid rgba(255, 77, 46, .5);
  font-size: 13px;
}
.clip {
  position: absolute;
  top: 4px;
  bottom: 4px;
  min-width: 6px;
  border-radius: 5px;
  background: #2b2723;
  border: 1px solid #4a443e;
  cursor: grab;
  overflow: hidden;
  touch-action: none;
  &:hover { border-color: #8a8279; }
  &.drag { cursor: grabbing; border-color: var(--acc); }
  &.muted { opacity: .45; }
}
.wave { position: absolute; inset: 0; width: 100%; height: 100%; }
.clipname {
  position: absolute;
  left: 6px;
  top: 2px;
  font-size: 11px;
  color: #d9d2c7;
  text-shadow: 0 1px 2px #000;
  white-space: nowrap;
  pointer-events: none;
}
.offset {
  position: absolute;
  right: 6px;
  top: 2px;
  font: 600 11px Rubik, sans-serif;
  color: #fff;
  background: var(--acc);
  padding: 0 5px;
  border-radius: 3px;
}
@media (max-width: 1023px) {
  .head, .body { height: 50px; }
  .clip { top: 5px; bottom: 5px; }
  .empty, .mic { inset: 5px 0; }
}
</style>
