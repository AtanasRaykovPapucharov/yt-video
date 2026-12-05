<template>
  <div ref="box" class="stage-box" @dragover.prevent @drop.prevent>
    <div ref="frame" class="frame" :class="{ rec: ui.recording }">
      <canvas
        ref="canvas" class="cv" width="1920" height="1080" lang="bg" :aria-label="t('stage.label')"
        @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp"
      />
      <canvas ref="overlay" class="ov" width="960" height="540" aria-hidden="true" />

      <!-- 3-2-1 -->
      <div v-if="ui.countdown" class="countdown display" aria-live="assertive">{{ ui.countdown }}</div>

      <!-- надпис „ЗАПИС“ (само в прегледа) -->
      <div v-if="ui.recording" class="recbadge">● {{ t('stage.rec') }} {{ ui.recTime }}</div>

      <!-- празно: подсказка -->
      <button v-if="demo && !small && !ui.dragging && !ui.recording && !ui.countdown" class="hint" type="button" @click="emit('pick', 'narr')">
        <q-icon name="upload_file" size="18px" />
        {{ t('stage.demoHint') }}
      </button>

      <!-- влачене на файл: избери пътечка -->
      <div v-if="ui.dragging" class="zones">
        <div
          v-for="z in zones" :key="z.id" class="zone" :class="{ over: over === z.id }"
          @dragenter.prevent="over = z.id" @dragover.prevent="over = z.id" @dragleave="over = over === z.id ? '' : over"
          @drop.prevent.stop="drop(z.id, $event)"
        >
          <q-icon :name="z.icon" size="40px" />
          <div class="display">{{ t('track.' + z.id) }}</div>
          <div class="small">{{ t('stage.zone.' + z.id) }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, useTemplateRef, watch } from 'vue'
import { S, ui, isDemo } from '@/host/settings.js'
import { startRenderer, pointer, getSize } from '@/host/renderer.js'
import { addFiles } from '@/host/mixer.js'
import { fillPosters, isImage } from '@/host/photos.js'
import { Notify } from 'quasar'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const emit = defineEmits(['pick'])
const box = useTemplateRef('box')
const frame = useTemplateRef('frame')
const canvas = useTemplateRef('canvas')
const overlay = useTemplateRef('overlay')
const over = ref('')
const small = ref(false) // малка сцена — подсказката би покрила куклата (празните пътечки казват същото)
const demo = computed(() => isDemo())

const zones = [
  { id: 'music', icon: 'music_note' },
  { id: 'narr', icon: 'record_voice_over' },
  { id: 'intv', icon: 'forum' }
]

function drop (id, e) {
  over.value = ''
  ui.dragging = false
  const list = [...(e.dataTransfer?.files || [])]
  // снимките отиват на плакатите отзад, звукът — в пътечката (след последния клип)
  const pics = list.filter(isImage), audio = list.filter(f => !isImage(f))
  if (pics.length) fillPosters(pics, S.fmt === 'v' ? 4 : 5).then(n => n && Notify.create({ message: t('photos.dropped', n), color: 'grey-9', position: 'top' }))
  if (audio.length) addFiles(id, audio)
}

// canvas-ът се вписва в мястото, като пази пропорциите
let ro = null, stop = null
function fit () {
  if (!box.value || !frame.value) return
  const { W, H } = getSize()
  const bw = box.value.clientWidth, bh = box.value.clientHeight
  const s = Math.min(bw / W, bh / H)
  frame.value.style.width = Math.floor(W * s) + 'px'
  frame.value.style.height = Math.floor(H * s) + 'px'
  small.value = H * s < 380
}
onMounted(() => {
  stop = startRenderer(canvas.value, overlay.value)
  ro = new ResizeObserver(fit)
  ro.observe(box.value)
  fit()
})
onBeforeUnmount(() => { ro?.disconnect(); stop?.() })
watch(() => S.fmt, () => requestAnimationFrame(fit))

// влачене по сцената → активната кукла гледа натам
function toCanvas (e) {
  const r = canvas.value.getBoundingClientRect(), { W, H } = getSize()
  return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]
}
function onDown (e) { canvas.value.setPointerCapture?.(e.pointerId); pointer(...toCanvas(e), true) }
function onMove (e) { if (e.buttons) pointer(...toCanvas(e)) }
function onUp (e) { pointer(...toCanvas(e), false) }
</script>

<style scoped lang="scss">
.stage-box {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
}
.frame {
  position: relative;
  background: #000;
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 0 0 1px var(--line);
  transition: box-shadow .2s;
  &.rec { box-shadow: 0 0 0 3px #e2231a; }
}
.cv, .ov {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.cv { cursor: crosshair; touch-action: none; }
.ov { pointer-events: none; }
.countdown {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: min(30vh, 220px);
  color: #fff;
  background: rgba(0, 0, 0, .45);
  pointer-events: none;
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
  pointer-events: none;
}
.hint {
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  display: flex;
  gap: 8px;
  align-items: center;
  max-width: calc(100% - 24px);
  background: rgba(19, 18, 17, .88);
  color: var(--ink);
  border: 1px dashed #6a625a;
  border-radius: 999px;
  padding: 8px 16px;
  font: 500 14px Rubik, sans-serif;
  cursor: pointer;
  &:hover { border-color: var(--acc); }
}
.zones {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  padding: 10px;
  background: rgba(10, 9, 9, .72);
}
.zone {
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 6px;
  text-align: center;
  border: 2px dashed #6a625a;
  border-radius: 8px;
  color: var(--ink);
  font-size: 18px;
  &.over { border-color: var(--acc); background: rgba(255, 77, 46, .14); }
  .small { font: 400 14px Rubik, sans-serif; color: var(--mute); }
}
</style>
