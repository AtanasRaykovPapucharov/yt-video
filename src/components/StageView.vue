<template>
  <div ref="box" class="stage-box" @dragenter="sniff" @dragover.prevent="sniff" @drop.prevent>
    <div ref="frame" class="frame" :class="{ rec: ui.recording, editing: ui.edit }">
      <canvas
        ref="canvas" class="cv" :class="{ edit: ui.edit }" width="1920" height="1080" lang="bg" :aria-label="t('stage.label')"
        @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp" @wheel="onWheel"
      />
      <canvas ref="overlay" class="ov" width="960" height="540" aria-hidden="true" />

      <!-- редактор на кадъра -->
      <q-btn
        v-if="!ui.countdown" class="edit-toggle" :class="{ on: ui.edit, below: ui.recording }" unelevated dense no-caps size="sm"
        :color="ui.edit ? 'primary' : 'dark'" :text-color="ui.edit ? 'dark' : 'grey-3'" icon="open_with"
        :label="ui.edit ? t('stage.editDone') : small ? '' : t('stage.edit')" :aria-label="ui.edit ? t('stage.editDone') : t('stage.edit')" :aria-pressed="ui.edit ? 'true' : 'false'" @click="act('edit')"
      >
        <q-tooltip>{{ t('stage.editTip') }} · E</q-tooltip>
      </q-btn>
      <div v-if="ui.edit && !ui.elSel" class="edit-hint">{{ t('stage.editHint') }}</div>
      <div v-if="ui.edit && selBox" class="el-bar" :style="barStyle" @pointerdown.stop>
        <span class="el-name">{{ elName(ui.elSel) }}</span>
        <q-btn flat dense round size="sm" icon="remove" :aria-label="t('stage.smaller')" @click="scaleBy(1 / 1.12)" />
        <q-btn flat dense round size="sm" icon="add" :aria-label="t('stage.bigger')" @click="scaleBy(1.12)" />
        <q-btn flat dense round size="sm" icon="restart_alt" :aria-label="t('stage.resetEl')" @click="resetEl"><q-tooltip>{{ t('stage.resetEl') }}</q-tooltip></q-btn>
        <q-btn flat dense round size="sm" icon="tune" :aria-label="t('stage.moreEl')" @click="ui.settings = true"><q-tooltip>{{ t('stage.moreEl') }}</q-tooltip></q-btn>
        <q-btn flat dense round size="sm" icon="visibility_off" :aria-label="t('stage.hideEl')" @click="hideEl"><q-tooltip>{{ t('stage.hideEl') }}</q-tooltip></q-btn>
        <q-btn v-if="ui.elSel.startsWith('media:')" flat dense round size="sm" icon="delete_outline" color="negative" :aria-label="t('common.delete')" @click="removeEl" />
      </div>

      <!-- 3-2-1 -->
      <div v-if="ui.countdown" class="countdown display" aria-live="assertive">{{ ui.countdown }}</div>

      <!-- надпис „ЗАПИС“ (само в прегледа) -->
      <div v-if="ui.recording" class="recbadge">● {{ t('stage.rec') }} {{ ui.recTime }}</div>

      <!-- празно: подсказка -->
      <button v-if="demo && !small && !ui.dragging && !ui.recording && !ui.countdown && !ui.edit && ui.mode !== 'live'" class="hint" type="button" @click="emit('pick', 'narr')">
        <q-icon name="upload_file" size="18px" />
        {{ t('stage.demoHint') }}
      </button>

      <!-- на живо без микрофон: един бутон, за да започнеш -->
      <button v-if="ui.mode === 'live' && !anyMic && !ui.dragging && !ui.recording && !ui.countdown && !ui.edit" class="hint live-hint" type="button" @click="startMic('host')">
        <q-icon name="mic" size="18px" />
        {{ small ? t('live.stageHintShort') : t('live.stageHint') }}
      </button>

      <!-- влачене на файл: звук → пътечка; снимка/видео → фон, ъгъл или плакат -->
      <div v-if="ui.dragging" class="zones" :class="{ media: dragKind === 'media' }">
        <div
          v-for="z in zones" :key="z.id" class="zone" :class="{ over: over === z.id }"
          @dragenter.prevent="over = z.id" @dragover.prevent="over = z.id" @dragleave="over = over === z.id ? '' : over"
          @drop.prevent.stop="drop(z.id, $event)"
        >
          <q-icon :name="z.icon" size="36px" />
          <div class="display">{{ z.label }}</div>
          <div v-if="z.sub" class="small">{{ z.sub }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, useTemplateRef, watch } from 'vue'
import { S, ui, isDemo, cast } from '@/host/settings.js'
import { startRenderer, pointer, getSize, getHits } from '@/host/renderer.js'
import { addFiles, chName } from '@/host/mixer.js'
import { fillPosters, isImage } from '@/host/photos.js'
import { addMedia, isMedia } from '@/host/media.js'
import { act } from '@/host/actions.js'
import { startMic } from '@/host/live.js'
import { elName, hideElement, scaleElement, removeMediaUndo } from '@/host/elements.js'
import { tfNow, setTfNow } from '@/host/performance.js'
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
const anyMic = computed(() => Object.values(ui.live.on).some(Boolean))
const dragKind = ref('audio')

/**
 * Какво се влачи (по типа на файла, преди да бъде пуснат): снимка, видео или звук.
 * Safari понякога не казва типа — тогава зоните са пътечките, а пускането пак разпознава файла.
 */
const dragTypes = ref({ image: false, video: false })
function sniff (e) {
  const types = [...(e.dataTransfer?.items || [])].map(i => i.type || '')
  if (!types.length) return
  dragTypes.value = { image: types.some(x => x.startsWith('image/')), video: types.some(x => x.startsWith('video/')) }
  dragKind.value = dragTypes.value.image || dragTypes.value.video ? 'media' : 'audio'
}

const SLOTS = ['bg', 'tl', 'tr', 'bl', 'br']
const zones = computed(() => {
  if (dragKind.value === 'media') {
    // средата долу: снимка → плакатите; видео → звукът му в пътечката „Музика“
    const mid = dragTypes.value.image
      ? { id: 'posters', icon: 'photo_library', label: t('media.posters'), sub: t('media.postersSub') }
      : { id: 'music', icon: 'music_note', label: t('track.music'), sub: t('media.videoSound') }
    return [
      { id: 'tl', icon: 'north_west', label: t('media.slot.tl') },
      { id: 'bg', icon: 'wallpaper', label: t('media.slot.bg'), sub: t('media.bgSub') },
      { id: 'tr', icon: 'north_east', label: t('media.slot.tr') },
      { id: 'bl', icon: 'south_west', label: t('media.slot.bl') },
      mid,
      { id: 'br', icon: 'south_east', label: t('media.slot.br') }
    ]
  }
  const icons = ['record_voice_over', 'forum', 'interpreter_mode', 'interpreter_mode']
  return [
    { id: 'music', icon: 'music_note', label: t('track.music'), sub: t('stage.zone.music') },
    ...cast().map((c, i) => ({ id: c.voice, icon: icons[i], label: chName(c.voice), sub: i === 0 ? t('stage.zone.narr') : i === 1 ? t('stage.zone.intv') : '' }))
  ]
})

async function drop (id, e) {
  over.value = ''
  ui.dragging = false
  const list = [...(e.dataTransfer?.files || [])]
  if (!list.length) return
  if (SLOTS.includes(id)) {
    // фон или ъгъл: снимките и видеото влизат в кадъра (и се избират — веднага можеш да ги нагласиш)
    const media = list.filter(isMedia)
    if (media.length < list.length) Notify.create({ message: t('media.notMedia', { name: list.find(f => !isMedia(f)).name }), color: 'grey-9', position: 'top' })
    for (const f of media) {
      const m = await addMedia(f, id)
      if (m) { ui.edit = true; ui.elSel = 'media:' + m.id } else Notify.create({ message: t('media.cantRead', { name: f.name }), color: 'negative', position: 'top' })
    }
    return
  }
  // пътечка: снимките отиват на плакатите, всичко друго (звук, звукът на видео) — в пътечката
  const pics = list.filter(isImage), sound = list.filter(f => !isImage(f))
  if (pics.length) fillPosters(pics, S.fmt === 'v' ? 4 : 5).then(n => n && Notify.create({ message: t('photos.dropped', n), color: 'grey-9', position: 'top' }))
  if (sound.length) addFiles(id === 'posters' ? 'music' : id, sound)
}

// canvas-ът се вписва в мястото, като пази пропорциите
let ro = null, stop = null
const cssScale = ref(1)
function fit () {
  if (!box.value || !frame.value) return
  const { W, H } = getSize()
  const bw = box.value.clientWidth, bh = box.value.clientHeight
  const s = Math.min(bw / W, bh / H)
  frame.value.style.width = Math.floor(W * s) + 'px'
  frame.value.style.height = Math.floor(H * s) + 'px'
  cssScale.value = s
  small.value = H * s < 380
}
onMounted(() => {
  stop = startRenderer(canvas.value, overlay.value)
  ro = new ResizeObserver(fit)
  ro.observe(box.value)
  fit()
})
onBeforeUnmount(() => { ro?.disconnect(); stop?.(); clearInterval(selTimer) })
watch(() => S.fmt, () => requestAnimationFrame(fit))

function toCanvas (e) {
  const r = canvas.value.getBoundingClientRect(), { W, H } = getSize()
  return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]
}

/* ---------- редактор на кадъра ---------- */

// кутийката на избрания елемент (обновява се, защото куклите се движат)
const selBox = ref(null)
const selTimer = setInterval(() => { selBox.value = ui.edit && ui.elSel ? getHits().find(h => h.id === ui.elSel) || null : null }, 100)
const barStyle = computed(() => {
  const b = selBox.value, s = cssScale.value
  if (!b) return {}
  const top = b.y * s - 40
  return { left: Math.max(4, b.x * s) + 'px', top: (top < 4 ? (b.y + b.h) * s + 6 : top) + 'px' }
})
// местене и размер — както се виждат в момента (и с промените във времето)
function scaleBy (f) { scaleElement(ui.elSel, f) }
function resetEl () { setTfNow(ui.elSel, null) }
function hideEl () { hideElement(ui.elSel); ui.elSel = '' }
function removeEl () { removeMediaUndo(ui.elSel.slice(6)) }

let drag = null
function onDown (e) {
  canvas.value.setPointerCapture?.(e.pointerId)
  const [x, y] = toCanvas(e)
  if (!ui.edit) { pointer(x, y, true); return }
  const list = getHits()
  const sel = list.find(h => h.id === ui.elSel)
  const { W, H } = getSize(), grab = 26 / cssScale.value
  // дръжка в ъгъла на избрания → размер
  const corner = sel && [[sel.x, sel.y], [sel.x + sel.w, sel.y], [sel.x, sel.y + sel.h], [sel.x + sel.w, sel.y + sel.h]].some(([cx, cy]) => Math.abs(cx - x) < grab && Math.abs(cy - y) < grab)
  const hit = corner ? sel : [...list].reverse().find(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h)
  if (!hit) { ui.elSel = ''; return }
  ui.elSel = hit.id
  const cx = hit.x + hit.w / 2, cy = hit.y + hit.h / 2
  drag = { mode: corner ? 'scale' : 'move', x, y, tf: tfNow(hit.id), d0: Math.hypot(x - cx, y - cy) || 1, cx, cy, W, H, moved: false }
}
function onMove (e) {
  const [x, y] = toCanvas(e)
  if (!ui.edit) { if (e.buttons) pointer(x, y); return }
  if (!drag || !e.buttons) return
  // щракване без движение не мести нищо (и не записва маркер в дубъл)
  if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 4 / cssScale.value) return
  drag.moved = true
  const tf = { ...drag.tf }
  if (drag.mode === 'move') {
    tf.dx = +(drag.tf.dx + (x - drag.x) / drag.W).toFixed(4)
    tf.dy = +(drag.tf.dy + (y - drag.y) / drag.H).toFixed(4)
  } else {
    tf.s = +Math.min(4, Math.max(0.2, drag.tf.s * Math.hypot(x - drag.cx, y - drag.cy) / drag.d0)).toFixed(3)
  }
  setTfNow(ui.elSel, tf)
}
function onUp (e) {
  if (!ui.edit) { pointer(...toCanvas(e), false); return }
  drag = null
}
function onWheel (e) {
  if (!ui.edit || !ui.elSel) return
  e.preventDefault()
  scaleBy(Math.exp(-e.deltaY * 0.0015))
}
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
.cv { cursor: crosshair; touch-action: none; &.edit { cursor: move; } }
.frame.editing { box-shadow: 0 0 0 2px var(--acc); }
.edit-toggle { position: absolute; top: 8px; right: 8px; z-index: 3; opacity: .85; &:hover, &.on { opacity: 1; } &.below { top: 42px; } }
.edit-hint {
  position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%); max-width: calc(100% - 24px);
  background: rgba(19, 18, 17, .88); border: 1px solid var(--acc); border-radius: 999px; padding: 6px 14px;
  font: 500 13px Rubik, sans-serif; color: var(--ink); pointer-events: none; text-align: center;
}
.el-bar {
  position: absolute; z-index: 4; display: flex; align-items: center; gap: 2px;
  background: #1d1b19; border: 1px solid var(--acc); border-radius: 6px; padding: 2px 4px; box-shadow: 0 4px 14px rgba(0, 0, 0, .5);
  .el-name { font: 600 12px Rubik, sans-serif; padding: 0 6px; white-space: nowrap; }
}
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
.live-hint { border-style: solid; border-color: var(--acc); }
.zones {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 10px;
  padding: 10px;
  background: rgba(10, 9, 9, .72);
  &.media { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: 1fr 1fr; }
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
