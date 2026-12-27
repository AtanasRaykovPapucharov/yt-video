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
        <q-list dense style="min-width: 250px">
          <q-item clickable v-close-popup :disable="busy" @click="pick">
            <q-item-section avatar><q-icon name="library_add" /></q-item-section>
            <q-item-section>
              <q-item-label>{{ t('lane.addFiles') }}</q-item-label>
              <q-item-label caption>{{ t('lane.addFilesCap') }}</q-item-label>
            </q-item-section>
          </q-item>
          <q-item v-if="clips.length > 1" clickable v-close-popup :disable="busy" @click="C.pack(id)">
            <q-item-section avatar><q-icon name="view_week" /></q-item-section><q-item-section>{{ t('lane.pack') }}</q-item-section>
          </q-item>
          <q-item v-if="voice" clickable v-close-popup :disable="busy" @click="goLive(id)"><q-item-section avatar><q-icon name="mic" /></q-item-section><q-item-section>{{ t('lane.liveMic') }}</q-item-section></q-item>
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
          <q-separator v-if="active" spaced />
          <q-item v-if="active" clickable v-close-popup :disable="busy" @click="clearChannel(id)">
            <q-item-section avatar><q-icon name="delete_outline" color="negative" /></q-item-section><q-item-section>{{ t('lane.clear') }}</q-item-section>
          </q-item>
        </q-list>
      </q-menu>
    </q-btn>
    <input ref="fileInput" type="file" multiple accept="audio/*,video/*,.mp3,.m4a,.wav,.ogg,.flac" hidden @change="onFile">
  </div>

  <!-- тяло на пътечката: клиповете -->
  <div
    ref="body" class="body" :class="{ over: dragOver }" :data-ch="id"
    @dragenter.prevent.stop="dragOver = true" @dragover.prevent.stop="dragOver = true" @dragleave="dragOver = false"
    @drop.prevent.stop="onDrop" @pointerdown.self="bodyDown" @contextmenu.self.prevent
  >
    <canvas ref="cv" class="wavecv" aria-hidden="true" />
    <button v-if="ui.ch[id].kind === 'none' && !clips.length" class="empty" type="button" :disable="busy" @click="pick">
      {{ t('lane.dropHere') }} <u>{{ t('lane.choose') }}</u>
    </button>
    <div v-else-if="ui.ch[id].kind === 'mic'" class="mic">
      <q-icon name="mic" size="16px" /> {{ t('lane.liveMic') }}
      <span v-if="ui.calibrating === id" class="q-ml-sm">· {{ t('lane.calibrating') }}</span>
    </div>

    <div
      v-for="c in shown" :key="c.id"
      class="clip" :class="{ sel: ui.sel === c.id, drag: ui.dragClip === c.id, muted: S.mix[id].mute, narrow: C.len(c) / len * bodyW < 64 }"
      :style="{ left: pct(c.start - from), width: pct(C.len(c)) }"
      role="button" tabindex="-1" :aria-label="t('clip.aria', { name: nameOf(c), start: fmt(c.start), len: fmt(C.len(c)) })"
      :aria-pressed="ui.sel === c.id ? 'true' : 'false'"
      @pointerdown="down(c, $event, 'move')" @contextmenu.prevent="openMenu(c, $event.clientX, $event.currentTarget)"
    >
      <i class="trim l" :title="t('clip.trimTip')" @pointerdown.stop="down(c, $event, 'l')" />
      <i class="trim r" :title="t('clip.trimTip')" @pointerdown.stop="down(c, $event, 'r')" />
      <i class="fade l" :style="{ left: `calc(${(c.fin || 0) / C.len(c) * 100}% - 6px)` }" :title="t('clip.fadeTip')" @pointerdown.stop="down(c, $event, 'fin')" />
      <i class="fade r" :style="{ right: `calc(${(c.fout || 0) / C.len(c) * 100}% - 6px)` }" :title="t('clip.fadeTip')" @pointerdown.stop="down(c, $event, 'fout')" />
      <span class="clipname">{{ nameOf(c) }}</span>
      <span v-if="ui.dragClip === c.id && ui.dragInfo" class="badge">{{ ui.dragInfo }}</span>

      <span v-if="menu === c.id" class="anchor" :style="{ left: menuX + 'px' }">
        <q-menu :model-value="true" no-parent-event anchor="bottom left" self="top left" @update:model-value="v => { if (!v) menu = '' }">
          <!-- затваря се изрично: някои точки (напр. „Слей“) изчезват при щракване, преди Quasar да затвори менюто -->
          <q-list dense style="min-width: 250px" @click="e => { if (e.target.closest('.q-item--clickable')) menu = '' }">
            <q-item>
              <q-item-section>
                <q-item-label class="text-weight-medium ellipsis">{{ nameOf(c) }}</q-item-label>
                <q-item-label caption>{{ fmt(c.start) }} – {{ fmt(C.end(c)) }} · {{ fmt(C.len(c)) }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-separator />
            <q-item clickable v-close-popup :disable="!inside(c)" @click="splitClip(c)">
              <q-item-section avatar><q-icon name="content_cut" /></q-item-section>
              <q-item-section>{{ t('clip.split') }}</q-item-section>
              <q-item-section side><span class="kbd">S</span></q-item-section>
            </q-item>
            <q-item v-if="C.canJoin(c.id)" clickable v-close-popup @click="C.joinNext(c.id)">
              <q-item-section avatar><q-icon name="merge" /></q-item-section><q-item-section>{{ t('clip.join') }}</q-item-section>
            </q-item>
            <q-item v-if="C.gapBefore(c.id) > 0.01" clickable v-close-popup @click="C.closeGap(c.id)">
              <q-item-section avatar><q-icon name="format_indent_decrease" /></q-item-section>
              <q-item-section>
                <q-item-label>{{ t('clip.closeGap') }}</q-item-label>
                <q-item-label caption>{{ t('clip.closeGapCap', { s: C.gapBefore(c.id).toFixed(1) }) }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item clickable v-close-popup @click="toggleFade(c, 'fin')">
              <q-item-section avatar><q-icon name="trending_up" :color="c.fin ? 'primary' : undefined" /></q-item-section>
              <q-item-section>{{ c.fin ? t('clip.fadeInOff') : t('clip.fadeIn') }}</q-item-section>
            </q-item>
            <q-item clickable v-close-popup @click="toggleFade(c, 'fout')">
              <q-item-section avatar><q-icon name="trending_down" :color="c.fout ? 'primary' : undefined" /></q-item-section>
              <q-item-section>{{ c.fout ? t('clip.fadeOutOff') : t('clip.fadeOut') }}</q-item-section>
            </q-item>
            <q-item v-for="o in others" :key="o" clickable v-close-popup @click="moveTo(c, o)">
              <q-item-section avatar><q-icon name="swap_vert" /></q-item-section><q-item-section>{{ t('clip.moveTo', { track: chName(o) }) }}</q-item-section>
            </q-item>
            <q-separator />
            <q-item clickable v-close-popup @click="C.removeClip(c.id)">
              <q-item-section avatar><q-icon name="delete_outline" color="negative" /></q-item-section>
              <q-item-section>{{ t('common.delete') }}</q-item-section>
              <q-item-section side><span class="kbd">Del</span></q-item-section>
            </q-item>
            <q-item clickable v-close-popup @click="C.removeClip(c.id, true)">
              <q-item-section avatar><q-icon name="backspace" color="negative" /></q-item-section>
              <q-item-section>
                <q-item-label>{{ t('clip.ripple') }}</q-item-label>
                <q-item-label caption>{{ t('clip.rippleCap') }}</q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </q-menu>
      </span>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, useTemplateRef } from 'vue'
import { S, ui, CHANNELS } from '@/host/settings.js'
import { goLive } from '@/host/live.js'
import { addFiles, clearChannel, calibrate, getWave, getFiles, chName, position, syncUi } from '@/host/mixer.js'
import * as C from '@/host/clips.js'
import { checkpoint } from '@/host/history.js'
import { fillPosters, isImage } from '@/host/photos.js'
import { Notify } from 'quasar'
import { setMeter } from '@/host/renderer.js'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  id: { type: String, required: true },
  sub: { type: String, default: '' },
  icon: { type: String, default: 'graphic_eq' },
  voice: { type: Boolean, default: false },
  from: { type: Number, default: 0 }, // видимата част: от коя секунда
  len: { type: Number, required: true } // колко секунди се виждат
})
const emit = defineEmits(['seek'])
const { t } = useI18n()
const title = computed(() => chName(props.id))

const fileInput = useTemplateRef('fileInput')
const body = useTemplateRef('body')
const cv = useTemplateRef('cv')
const meter = useTemplateRef('meter')
const dragOver = ref(false)
const menu = ref('')
const menuX = ref(0)
const clips = computed(() => S.tracks[props.id])
const active = computed(() => ui.ch[props.id].kind !== 'none')
const busy = computed(() => ui.recording || ui.countdown > 0)
const others = computed(() => CHANNELS.filter(c => c !== props.id))
const pct = x => (x / props.len * 100) + '%'
const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`
const nameOf = c => getFiles()[c.file]?.name || '…'

// само клиповете във видимата част (и влаченият)
const shown = computed(() => {
  const a = props.from, b = props.from + props.len
  return clips.value.filter(c => (c.start < b && C.end(c) > a) || c.id === ui.dragClip)
})

onMounted(() => setMeter(props.id, meter.value))
onBeforeUnmount(() => setMeter(props.id, null))

/* ---------- файлове ---------- */

function pick () { fileInput.value?.click() }
function onFile (e) {
  const list = [...(e.target.files || [])]
  e.target.value = ''
  if (list.length) addFiles(props.id, list)
}
const timeAt = clientX => {
  const r = body.value.getBoundingClientRect()
  return Math.max(0, props.from + (clientX - r.left) / r.width * props.len)
}
function onDrop (e) {
  dragOver.value = false
  ui.dragging = false
  if (busy.value) return
  const list = [...(e.dataTransfer?.files || [])]
  // снимките отиват на плакатите отзад (като при пускане върху сцената), звукът — в пътечката
  const pics = list.filter(isImage), audio = list.filter(f => !isImage(f))
  if (pics.length) fillPosters(pics, S.fmt === 'v' ? 4 : 5).then(n => n && Notify.create({ message: t('photos.dropped', n), color: 'grey-9', position: 'top' }))
  if (audio.length) addFiles(props.id, audio, timeAt(e.clientX))
}
function bodyDown (e) {
  ui.sel = ''
  emit('seek', timeAt(e.clientX))
}

/* ---------- меню на клипа ---------- */

function openMenu (c, clientX, el) {
  if (busy.value) return
  ui.sel = c.id
  menuX.value = el ? Math.max(0, clientX - el.getBoundingClientRect().left) : 0
  menu.value = c.id
}
const inside = c => ui.pos > c.start + C.MIN && ui.pos < C.end(c) - C.MIN
function splitClip (c) {
  const [r] = C.split(position(), { id: c.id })
  if (r) ui.sel = r.id
}
function toggleFade (c, which) {
  checkpoint()
  C.setFade(c.id, which, c[which] ? 0 : Math.min(1, C.len(c) / 3))
}
function moveTo (c, ch) {
  checkpoint()
  C.moveClip(c.id, c.start, ch)
}

/**
 * След докосване телефонът праща и „щракване“. Ако менюто вече е отворено под пръста,
 * то натиска първата му точка — затова менюто се отваря чак след това щракване.
 */
function afterTap (fn) {
  let fired = false
  const go = () => { if (fired) return; fired = true; window.removeEventListener('click', onClick, true); fn() }
  const onClick = () => setTimeout(go, 0)
  window.addEventListener('click', onClick, true)
  setTimeout(go, 400) // ако щракване не дойде
}

/* ---------- влачене: преместване, рязане на краищата, плавни преходи ---------- */

// пътечката под пръста (за местене на клип в друга пътечка)
function laneAt (x, y) {
  const el = document.elementsFromPoint(x, y).find(n => n.dataset?.ch)
  return el?.dataset.ch
}

/**
 * mode: 'move' — местене (и в друга пътечка); 'l' / 'r' — рязане на началото / края; 'fin' / 'fout' — плавно начало / край.
 * Магнит: краищата се залепват за други клипове, началото и позицията. Shift — на цели секунди, Alt — без магнит.
 * Докосване: задържане → меню; докосване на вече избран клип → меню.
 */
function down (c, e, mode) {
  if (busy.value || e.button > 0) return
  e.preventDefault()
  const wasSel = ui.sel === c.id
  ui.sel = c.id
  const r = body.value.getBoundingClientRect()
  const k = props.len / r.width // секунди на пиксел
  const touch = e.pointerType === 'touch'
  const o = { start: c.start, end: C.end(c), fin: c.fin || 0, fout: c.fout || 0 }
  const x0 = e.clientX, y0 = e.clientY
  const clipEl = e.target.closest('.clip')
  let moved = false
  const hold = touch ? setTimeout(() => { if (!moved) { done(); openMenu(c, x0, clipEl) } }, 550) : 0

  const snapEdge = (tm, ev) => {
    if (ev.shiftKey) { ui.snap = null; return Math.round(tm) }
    if (ev.altKey) { ui.snap = null; return tm }
    const hit = C.snapTarget([tm], c.id, 8 * k, position())
    ui.snap = hit ? hit.t : null
    return hit ? hit.t : tm
  }

  const move = ev => {
    const dx = ev.clientX - x0
    if (!moved && Math.hypot(dx, ev.clientY - y0) < (touch ? 8 : 4)) return
    if (!moved) { moved = true; clearTimeout(hold); checkpoint(); ui.dragClip = c.id }
    const d = dx * k
    if (mode === 'move') {
      let s = o.start + d
      if (ev.shiftKey) { s = Math.round(s); ui.snap = null } else if (!ev.altKey) {
        const hit = C.snapTarget([s, s + (o.end - o.start)], c.id, 8 * k, position())
        if (hit) s += hit.d
        ui.snap = hit ? hit.t : null
      } else ui.snap = null
      C.moveClip(c.id, s, laneAt(ev.clientX, ev.clientY))
      ui.dragInfo = fmt(Math.max(0, s))
    } else if (mode === 'l') {
      C.trimStart(c.id, snapEdge(o.start + d, ev))
      ui.dragInfo = fmt(C.len(c))
    } else if (mode === 'r') {
      C.trimEnd(c.id, snapEdge(o.end + d, ev))
      ui.dragInfo = fmt(C.len(c))
    } else {
      C.setFade(c.id, mode, mode === 'fin' ? o.fin + d : o.fout - d)
      ui.dragInfo = (c[mode] || 0).toFixed(1) + ' ' + t('common.sec')
    }
  }
  const up = () => {
    const was = moved
    done()
    // докосване без движение (и по края) — като докосване на клипа: второто отваря менюто
    if (!was && touch && wasSel) afterTap(() => openMenu(c, x0, clipEl))
  }
  function done () {
    clearTimeout(hold)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    ui.dragClip = ''
    ui.dragInfo = ''
    ui.snap = null
    syncUi()
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
}

/* ---------- вълнова форма: един canvas за цялата видима част ---------- */

function draw () {
  const c = cv.value, el = body.value
  if (!c || !el) return
  const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight), dpr = window.devicePixelRatio || 1
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr)
  const g = c.getContext('2d')
  if (!g) return
  g.scale(dpr, dpr)
  g.clearRect(0, 0, w, h)
  const { from, len } = props, spp = len / w
  const px = tm => (tm - from) / len * w
  const fd = C.fades(props.id)
  const pad = h > 40 ? 5 : 3, top = pad + 1, hh = h - 2 * pad - 2, mid = top + hh / 2
  const col = props.id === 'music' ? '159,182,255' : '255,140,110'
  const list = clips.value

  for (const cl of list) {
    const x0 = px(cl.start), x1 = px(C.end(cl))
    if (x1 < 0 || x0 > w) continue
    g.fillStyle = ui.sel === cl.id ? '#3a2b25' : '#2b2723'
    g.fillRect(x0, pad, x1 - x0, h - 2 * pad)
    const wv = getWave(cl.file), f = fd.get(cl.id)
    g.fillStyle = `rgba(${col},${S.mix[props.id].mute ? 0.35 : 0.85})`
    if (wv) {
      for (let x = Math.max(0, Math.floor(x0)), e = Math.min(w, Math.ceil(x1)); x < e; x++) {
        const xs = from + x * spp - cl.start, src = cl.in + xs
        const i0 = Math.max(0, Math.floor(src * wv.pps)), i1 = Math.min(wv.peaks.length, Math.max(i0 + 1, Math.floor((src + spp) * wv.pps)))
        let m = 0
        for (let i = i0; i < i1; i++) if (wv.peaks[i] > m) m = wv.peaks[i]
        const bh = Math.max(1, m / wv.max * (hh - 4) * C.gainAt(cl, f, xs + spp / 2))
        g.fillRect(x, mid - bh / 2, 1, bh)
      }
    } else {
      g.fillRect(Math.max(0, x0), mid - 1, Math.min(w, x1) - Math.max(0, x0), 2)
    }
    // линия на силата при плавно начало/край
    if (f.fin > 0 || f.fout > 0) {
      g.strokeStyle = 'rgba(255,255,255,.6)'
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(x0, h - pad)
      g.lineTo(px(cl.start + f.fin), top)
      g.lineTo(px(C.end(cl) - f.fout), top)
      g.lineTo(x1, h - pad)
      g.stroke()
    }
  }
  // застъпвания — плавен преход (щриховка)
  g.strokeStyle = 'rgba(255,255,255,.18)'
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], e = Math.min(C.end(a), C.end(b))
      if (b.start >= e) continue
      const xa = px(b.start), xb = px(e)
      g.save()
      g.beginPath(); g.rect(xa, pad, xb - xa, h - 2 * pad); g.clip()
      g.beginPath()
      for (let x = xa - h; x < xb; x += 6) { g.moveTo(x, h - pad); g.lineTo(x + h, pad) }
      g.stroke()
      g.restore()
    }
  }
}

let raf = 0
const redraw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw) }
let ro = null
const bodyW = ref(1000) // ширина на тялото (px) — за тесните клипове
onMounted(() => {
  ro = new ResizeObserver(() => { bodyW.value = body.value?.clientWidth || 1000; redraw() })
  ro.observe(body.value)
  redraw()
})
onBeforeUnmount(() => { ro?.disconnect(); cancelAnimationFrame(raf) })
watch(() => [ui.waveVer, ui.sel, props.from, props.len, S.mix[props.id].mute, JSON.stringify(clips.value)], redraw)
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
  overflow: hidden;
  border-bottom: 1px solid #24211e;
  background: repeating-linear-gradient(90deg, transparent 0 59px, rgba(255, 255, 255, .025) 59px 60px);
  &.over { background: rgba(255, 77, 46, .12); outline: 2px dashed var(--acc); outline-offset: -2px; }
}
.wavecv { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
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

// клипът: прозрачна рамка над canvas-а (вълната е там)
.clip {
  position: absolute;
  top: 5px;
  bottom: 5px;
  min-width: 4px;
  border-radius: 4px;
  border: 1px solid #4a443e;
  cursor: grab;
  touch-action: none;
  outline: none;
  &:hover { border-color: #8a8279; }
  &.sel { border-color: var(--acc); box-shadow: inset 0 0 0 1px var(--acc); }
  &.sel .fade { opacity: 1; pointer-events: auto; }
  @media (hover: hover) { &:hover .fade { opacity: 1; pointer-events: auto; } }
  &.drag { cursor: grabbing; z-index: 2; }
  &.muted { opacity: .55; }
}
// краищата: хващаш и режеш
.trim {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 8px;
  cursor: ew-resize;
  z-index: 1;
  &.l { left: -1px; border-radius: 4px 0 0 4px; }
  &.r { right: -1px; border-radius: 0 4px 4px 0; }
  &:hover { background: rgba(255, 77, 46, .45); }
}
.sel .trim { background: rgba(255, 77, 46, .25); }
// ъглите: плавно начало / край
.fade {
  position: absolute;
  top: -1px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  border: 2px solid var(--acc);
  cursor: col-resize;
  opacity: 0;
  pointer-events: none;        // невидимите не хващат докосване
  z-index: 2;
  transform: scale(.75);
  transition: opacity .12s;
}
.clipname {
  position: absolute;
  left: 9px;
  right: 9px;
  top: 1px;
  font-size: 11px;
  color: #d9d2c7;
  text-shadow: 0 1px 2px #000;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
}
.badge {
  position: absolute;
  right: 10px;
  bottom: 1px;
  font: 600 11px Rubik, sans-serif;
  color: #fff;
  background: var(--acc);
  padding: 0 5px;
  border-radius: 3px;
  pointer-events: none;
  z-index: 3;
}
.anchor { position: absolute; bottom: 0; width: 1px; height: 1px; }
.kbd { font: 600 11px Rubik, sans-serif; color: var(--mute); border: 1px solid var(--line); border-radius: 3px; padding: 0 4px; }

// нисък екран (лаптоп) — по-тесни пътечки
@media (max-height: 820px) {
  .head, .body { height: 34px; }
  .clip { top: 3px; bottom: 3px; }
  .empty, .mic { inset: 3px 0; }
  .meter { margin-top: 2px; }
  .clipname { font-size: 10px; top: 0; }
}
// телефон/таблет: само икона + меню, по-високи пътечки и по-широки краища за пръст
@media (max-width: 1023px) {
  .head { padding-right: 2px; gap: 2px; :deep(.q-btn) { min-width: 40px; min-height: 40px; } }
  .title, .mute { display: none; }
  .meter { margin-top: 0; width: 18px; }
  .head, .body { height: 54px; }
  .clip { top: 5px; bottom: 5px; }
  .empty, .mic { inset: 5px 0; }
}
@media (pointer: coarse) {
  .clip:not(.narrow) .trim { width: 16px; }
  .narrow .trim { width: 6px; }
  .sel .trim { background: rgba(255, 77, 46, .35); }
  .fade { width: 18px; height: 18px; top: -4px; }
  .sel .fade { opacity: 1; }
}
</style>
