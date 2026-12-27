<template>
  <!-- Водещ от снимка: качваш снимка, нагласяш овала, очите и устата → анимирана кукла -->
  <q-dialog v-model="ui.photoPuppet.open" :maximized="$q.screen.lt.md" persistent @show="onShow" @hide="stop">
    <q-card class="pp-dlg">
      <q-card-section class="row items-center no-wrap q-pb-sm">
        <div class="col">
          <div class="display text-h6">{{ t('photoPuppet.title') }}</div>
          <div class="muted small">{{ p ? t('photoPuppet.hintGuides') : t('photoPuppet.hintUpload') }}</div>
        </div>
        <q-btn flat round dense icon="close" :aria-label="t('common.close')" @click="close" />
      </q-card-section>

      <q-card-section class="q-pt-none body">
        <!-- 1) качване -->
        <div
          v-if="!p" class="upload" :class="{ over }" role="button" tabindex="0"
          @click="pick" @keydown.enter="pick"
          @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="onDrop"
        >
          <q-spinner v-if="busy" size="42px" color="primary" />
          <template v-else>
            <q-icon name="add_a_photo" size="52px" color="primary" />
            <b>{{ t('photoPuppet.choose') }}</b>
            <span class="muted">{{ t('photoPuppet.tips') }}</span>
          </template>
        </div>

        <!-- 2) водачи + преглед -->
        <div v-else class="work">
          <div class="col-edit">
            <div ref="box" class="edit-box">
              <canvas
                ref="edit" class="edit" :aria-label="t('photoPuppet.editorAria')"
                @pointerdown="down" @pointermove="hover" @wheel.prevent="wheel"
              />
            </div>
            <div class="legend">
              <span><i class="dot oval" />{{ t('photoPuppet.oval') }}</span>
              <span><i class="dot eye" />{{ t('photoPuppet.eyes') }}</span>
              <span><i class="dot mouth" />{{ t('photoPuppet.mouth') }}</span>
              <q-btn flat dense no-caps size="sm" icon="restart_alt" :label="t('photoPuppet.reset')" @click="guess" />
              <q-btn flat dense no-caps size="sm" icon="image" :label="t('photoPuppet.other')" @click="pick" />
            </div>
          </div>
          <div class="col-prev">
            <canvas ref="prev" class="prev" width="520" height="560" :aria-label="t('photoPuppet.previewAria')" />
            <div class="opts">
              <div class="lbl">{{ t('photoPuppet.style') }}</div>
              <q-btn-toggle v-model="p.filter" :options="filters" v-bind="seg" dense />
              <div class="lbl">{{ t('photoPuppet.edge') }}</div>
              <q-btn-toggle v-model="p.edge" :options="edges" v-bind="seg" dense />
              <div class="row q-col-gutter-md">
                <div class="col-6">
                  <div class="lbl">{{ t('photoPuppet.pad') }}</div>
                  <q-slider v-model="p.pad" :min="1.05" :max="1.75" :step="0.01" dense color="primary" :aria-label="t('photoPuppet.pad')" />
                </div>
                <div class="col-6">
                  <div class="lbl">{{ t('photoPuppet.size') }}</div>
                  <q-slider v-model="p.size" :min="0.7" :max="1.45" :step="0.01" dense color="primary" :aria-label="t('photoPuppet.size')" />
                </div>
              </div>
              <div class="lbl">{{ t('look.body') }}</div>
              <q-btn-toggle v-model="look.body" :options="bodies" v-bind="seg" dense />
              <div class="row q-col-gutter-sm q-mt-xs">
                <div class="col-6"><div class="lbl">{{ t('look.cloth') }}</div><ColorButton v-model="look.cloth" :palette="clothPalette" /></div>
                <div class="col-6"><div class="lbl">{{ t('look.accent') }}</div><ColorButton v-model="look.acc" :palette="accentPalette" /></div>
              </div>
            </div>
          </div>
        </div>
      </q-card-section>

      <q-card-actions v-if="p" align="right" class="q-px-md q-pb-md">
        <span class="muted small q-mr-auto">{{ detected ? t('photoPuppet.detected') : t('photoPuppet.manual') }}</span>
        <q-btn flat no-caps :label="t('common.cancel')" @click="close" />
        <q-btn unelevated no-caps color="primary" text-color="dark" icon="check" :label="t('photoPuppet.done')" @click="save" />
      </q-card-actions>

      <input ref="input" type="file" accept="image/*" hidden @change="onFile">
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, reactive, computed, nextTick, onBeforeUnmount, useTemplateRef } from 'vue'
import { useQuasar } from 'quasar'
import ColorButton from '@/components/ColorButton.vue'
import { ui, addPuppet, lookOf } from '@/host/settings.js'
import { addImage, imageFor, isImage } from '@/host/photos.js'
import { drawHost, previewState, fullLook, KINDS } from '@/host/character.js'
import { PHOTO_DEFAULTS } from '@/host/photohead.js'
import { clamp } from '@/host/util.js'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const $q = useQuasar()
const input = useTemplateRef('input')
const edit = useTemplateRef('edit')
const prev = useTemplateRef('prev')
const box = useTemplateRef('box')

const p = ref(null)          // параметрите на снимката (look.photo)
const look = reactive({})    // тяло и цветове на куклата
const over = ref(false)
const busy = ref(false)
const detected = ref(false)

const seg = { spread: true, noCaps: true, unelevated: true, color: 'grey-10', textColor: 'grey-4', toggleColor: 'secondary', toggleTextColor: 'dark' }
const filters = computed(() => ['photo', 'xerox', 'comic', 'duo'].map(v => ({ label: t('photoPuppet.filter.' + v), value: v })))
const edges = computed(() => ['sticker', 'soft'].map(v => ({ label: t('photoPuppet.edges.' + v), value: v })))
const bodies = computed(() => ['hoodie', 'jacket', 'tee', 'none'].map(v => ({ label: t('body.' + v), value: v })))
const clothPalette = ['#1f1e24', '#111111', '#3b3f46', '#5b1f1f', '#23402f', '#1e2f52', '#4a3a2a', '#d9d2c0']
const accentPalette = ['#ff4d2e', '#f0d64a', '#ee5fa0', '#7dff6a', '#4fc3ff', '#b388ff', '#ffffff', '#ff9e1f']

/* ---------- отваряне ---------- */

function onShow () {
  const cur = ui.photoPuppet.target !== 'new' ? lookOf(ui.photoPuppet.target) : null
  const base = fullLook(cur || KINDS[0].look)
  for (const k of Object.keys(look)) delete look[k]
  Object.assign(look, JSON.parse(JSON.stringify(base)))
  p.value = cur?.photo?.img && imageFor(cur.photo.img) ? { ...PHOTO_DEFAULTS, ...JSON.parse(JSON.stringify(cur.photo)) } : null
  detected.value = false
  start()
  if (p.value) nextTick(fitEditor)
}
function close () { ui.photoPuppet.open = false }

/* ---------- снимка ---------- */

function pick () { input.value?.click() }
function onFile (e) { const f = e.target.files?.[0]; e.target.value = ''; if (f) load(f) }
function onDrop (e) { over.value = false; ui.dragging = false; const f = e.dataTransfer?.files?.[0]; if (f) load(f) }

async function load (file) {
  if (!isImage(file)) { $q.notify({ message: t('photos.notImage', { name: file.name }), color: 'grey-9', position: 'top' }); return }
  busy.value = true
  const id = await addImage(file)
  // чакаме снимката да се прочете (декодира)
  for (let i = 0; i < 100 && id && !imageFor(id); i++) await new Promise(r => setTimeout(r, 50))
  busy.value = false
  const img = id && imageFor(id)
  if (!img) { $q.notify({ message: t('photos.cantRead', { name: file.name }), color: 'negative', position: 'top' }); return }
  p.value = { ...PHOTO_DEFAULTS, img: id }
  await guess()
  await nextTick()
  fitEditor()
}

/** Първо предположение: лицето — с FaceDetector (ако браузърът го има), иначе в средата горе. */
async function guess () {
  const img = imageFor(p.value.img), w = img.width, h = img.height
  detected.value = false
  const ry = Math.min(h * 0.27, w * 0.36), rx = ry * 0.78
  Object.assign(p.value, { cx: w / 2, cy: h * 0.42, rx, ry, rot: 0 })
  placeFeatures()
  if ('FaceDetector' in window) {
    try {
      const [f] = await new window.FaceDetector({ fastMode: false, maxDetectedFaces: 1 }).detect(img)
      if (f) {
        const b = f.boundingBox
        Object.assign(p.value, { cx: b.x + b.width / 2, cy: b.y + b.height * 0.52, rx: b.width * 0.55, ry: b.height * 0.62, rot: 0 })
        placeFeatures()
        const lm = type => f.landmarks?.filter(l => l.type === type).map(l => l.locations.reduce((a, q) => [a[0] + q.x / l.locations.length, a[1] + q.y / l.locations.length], [0, 0]))
        const eyes = lm('eye'), mouth = lm('mouth')
        if (eyes?.length === 2) {
          p.value.eyes = eyes.sort((a, b) => a[0] - b[0])
          p.value.rot = Math.atan2(eyes[1][1] - eyes[0][1], eyes[1][0] - eyes[0][0])
        }
        if (mouth?.length) p.value.mouth = [mouth[0][0], mouth[0][1], p.value.rx * 0.3]
        detected.value = true
      }
    } catch { /* няма разпознаване — остава ръчно */ }
  }
}

/** Очите и устата спрямо овала (при ново лице или „Отначало“). */
function placeFeatures () {
  const q = p.value, c = Math.cos(q.rot), s = Math.sin(q.rot)
  const at = (dx, dy) => [q.cx + dx * c - dy * s, q.cy + dx * s + dy * c]
  q.eyes = [at(-q.rx * 0.4, -q.ry * 0.12), at(q.rx * 0.4, -q.ry * 0.12)]
  const m = at(0, q.ry * 0.5)
  q.mouth = [m[0], m[1], q.rx * 0.3]
}

/* ---------- редактор с водачи ---------- */

let view = { s: 1, ox: 0, oy: 0 } // снимка → canvas
function fitEditor () {
  const c = edit.value, wrap = box.value
  if (!c || !wrap || !p.value) return
  const img = imageFor(p.value.img)
  const W = wrap.clientWidth || 420, H = Math.min(520, Math.round(W * 1.1))
  const dpr = window.devicePixelRatio || 1
  c.width = W * dpr; c.height = H * dpr; c.style.height = H + 'px'
  const s = Math.min(W / img.width, H / img.height)
  view = { s, ox: (W - img.width * s) / 2, oy: (H - img.height * s) / 2, dpr }
}
const toC = (x, y) => [view.ox + x * view.s, view.oy + y * view.s]
const toP = (x, y) => [(x - view.ox) / view.s, (y - view.oy) / view.s]

function handles () {
  const q = p.value, c = Math.cos(q.rot), s = Math.sin(q.rot)
  const at = (dx, dy) => [q.cx + dx * c - dy * s, q.cy + dx * s + dy * c]
  const [mx, my, mw] = q.mouth
  return [
    { id: 'eye0', pt: q.eyes[0] }, { id: 'eye1', pt: q.eyes[1] },
    { id: 'mouthL', pt: [mx - mw * c, my - mw * s] }, { id: 'mouthR', pt: [mx + mw * c, my + mw * s] }, { id: 'mouth', pt: [mx, my] },
    { id: 'rx', pt: at(q.rx, 0) }, { id: 'ry', pt: at(0, q.ry) }, { id: 'rot', pt: at(0, -q.ry - 26 / view.s) }
  ]
}

function drawEditor () {
  const c = edit.value
  if (!c || !p.value) return
  const g = c.getContext('2d'), img = imageFor(p.value.img)
  if (!g || !img) return
  const q = p.value
  g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0)
  g.clearRect(0, 0, c.width, c.height)
  g.drawImage(img, view.ox, view.oy, img.width * view.s, img.height * view.s)
  // извън изрязаното — потъмнено
  g.save()
  g.fillStyle = 'rgba(0,0,0,.45)'
  g.beginPath(); g.rect(0, 0, c.width, c.height)
  const [cx, cy] = toC(q.cx, q.cy - q.ry * 0.12)
  g.ellipse(cx, cy, q.rx * q.pad * view.s, q.ry * q.pad * view.s, q.rot, 0, Math.PI * 2)
  g.fill('evenodd')
  g.restore()
  // овалът на лицето
  const [ox, oy] = toC(q.cx, q.cy)
  g.lineWidth = 2; g.strokeStyle = '#ff4d2e'; g.setLineDash([8, 6])
  g.beginPath(); g.ellipse(ox, oy, q.rx * view.s, q.ry * view.s, q.rot, 0, Math.PI * 2); g.stroke()
  g.setLineDash([])
  // устата
  const [mx, my, mw] = q.mouth, cs = Math.cos(q.rot), sn = Math.sin(q.rot)
  const [a1, b1] = toC(mx - mw * cs, my - mw * sn), [a2, b2] = toC(mx + mw * cs, my + mw * sn)
  g.strokeStyle = '#4fc3ff'; g.lineWidth = 3; g.beginPath(); g.moveTo(a1, b1); g.lineTo(a2, b2); g.stroke()
  for (const h of handles()) {
    const [x, y] = toC(...h.pt)
    const col = h.id.startsWith('eye') ? '#7dff6a' : h.id.startsWith('mouth') ? '#4fc3ff' : '#ff4d2e'
    g.beginPath(); g.arc(x, y, h.id === hoverId ? 9 : 7, 0, Math.PI * 2)
    g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0d0b0b'; g.stroke()
    if (h.id === 'rot') { g.strokeStyle = '#ff4d2e'; g.beginPath(); g.moveTo(...toC(...rotBase())); g.lineTo(x, y); g.stroke() }
  }
}
const rotBase = () => { const q = p.value; return [q.cx + q.ry * Math.sin(q.rot), q.cy - q.ry * Math.cos(q.rot)] }

let hoverId = ''
const pointAt = e => { const r = edit.value.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
function hit (x, y) {
  const near = handles().map(h => ({ h, d: Math.hypot(...toC(...h.pt).map((v, i) => v - [x, y][i])) })).sort((a, b) => a.d - b.d)[0]
  if (near && near.d < 16) return near.h.id
  const q = p.value, [px, py] = toP(x, y), c = Math.cos(-q.rot), s = Math.sin(-q.rot)
  const dx = (px - q.cx) * c - (py - q.cy) * s, dy = (px - q.cx) * s + (py - q.cy) * c
  return (dx / q.rx) ** 2 + (dy / q.ry) ** 2 <= 1 ? 'move' : ''
}
function hover (e) {
  if (dragging) return
  const id = hit(...pointAt(e))
  hoverId = id
  edit.value.style.cursor = id === 'move' ? 'move' : id ? 'grab' : 'default'
}

let dragging = false
function down (e) {
  const id = hit(...pointAt(e))
  if (!id) return
  e.preventDefault()
  dragging = true
  const q = p.value
  const start = toP(...pointAt(e)), orig = JSON.parse(JSON.stringify(q))
  const move = ev => {
    const [px, py] = toP(...pointAt(ev)), dx = px - start[0], dy = py - start[1]
    if (id === 'move') { // местят се овалът, очите и устата заедно
      q.cx = orig.cx + dx; q.cy = orig.cy + dy
      q.eyes = orig.eyes.map(([x, y]) => [x + dx, y + dy])
      q.mouth = [orig.mouth[0] + dx, orig.mouth[1] + dy, orig.mouth[2]]
    } else if (id === 'eye0' || id === 'eye1') {
      const i = +id.slice(3); q.eyes[i] = [orig.eyes[i][0] + dx, orig.eyes[i][1] + dy]
    } else if (id === 'mouth') {
      q.mouth = [orig.mouth[0] + dx, orig.mouth[1] + dy, orig.mouth[2]]
    } else if (id === 'mouthL' || id === 'mouthR') {
      q.mouth = [orig.mouth[0], orig.mouth[1], clamp(Math.hypot(px - orig.mouth[0], py - orig.mouth[1]), 4, orig.rx)]
    } else if (id === 'rx') {
      q.rx = clamp(Math.hypot(px - orig.cx, py - orig.cy), 10, orig.ry * 1.4)
    } else if (id === 'ry') {
      q.ry = clamp(Math.hypot(px - orig.cx, py - orig.cy), orig.rx * 0.7, orig.rx * 2.2)
    } else if (id === 'rot') {
      q.rot = clamp(Math.atan2(px - orig.cx, -(py - orig.cy)), -0.8, 0.8)
    }
  }
  const up = () => { dragging = false; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}
/** Колелце — уголемява/смалява овала (лицето). */
function wheel (e) {
  const q = p.value, f = Math.exp(-e.deltaY * 0.001)
  q.rx = clamp(q.rx * f, 10, 5000); q.ry = clamp(q.ry * f, 10, 5000)
}

/* ---------- жив преглед ---------- */

let raf = 0
function loop (now) {
  const time = now / 1000
  drawEditor()
  const c = prev.value
  if (c && p.value) {
    const g = c.getContext('2d')
    g.clearRect(0, 0, c.width, c.height)
    const grd = g.createRadialGradient(c.width / 2, c.height * 0.4, 20, c.width / 2, c.height * 0.4, c.width * 0.7)
    grd.addColorStop(0, '#3a2f2a'); grd.addColorStop(1, '#151312')
    g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height)
    drawHost(g, previewState(time, 0.3), { ...look, head: 'photo', photo: p.value }, time, { x: c.width / 2, y: c.height * 0.48, k: 0.82 })
  }
  raf = requestAnimationFrame(loop)
}
function start () { cancelAnimationFrame(raf); raf = requestAnimationFrame(loop) }
function stop () { cancelAnimationFrame(raf) }
const onResize = () => { if (ui.photoPuppet.open) fitEditor() }
window.addEventListener('resize', onResize)
onBeforeUnmount(() => { stop(); window.removeEventListener('resize', onResize) })

/* ---------- готово ---------- */

function save () {
  const out = JSON.parse(JSON.stringify({ ...look, head: 'photo', photo: p.value }))
  const to = ui.photoPuppet.target
  if (to === 'new') {
    const id = addPuppet(out)
    if (id) ui.puppet = id
  } else {
    const cur = lookOf(to)
    if (cur) Object.assign(cur, out)
  }
  close()
}
</script>

<style scoped lang="scss">
.pp-dlg { width: 1040px; max-width: 96vw; max-height: 94vh; display: flex; flex-direction: column; background: var(--panel); }
.body { overflow: auto; flex: 1 1 auto; min-height: 0; }
.upload {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  min-height: 340px; border: 2px dashed #4a443e; border-radius: 10px; cursor: pointer; text-align: center; padding: 20px;
  b { font: 700 18px Rubik, sans-serif; }
  .muted { max-width: 420px; font-size: 13px; }
  &:hover, &.over, &:focus-visible { border-color: var(--acc); background: rgba(255, 77, 46, .08); outline: none; }
}
.work { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 18px; }
@media (max-width: 1023px) { .work { grid-template-columns: 1fr; } }
.edit-box { width: 100%; }
.edit { display: block; width: 100%; border-radius: 8px; background: #111; touch-action: none; }
.legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; margin-top: 8px; font-size: 12px; color: var(--mute); }
.dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 5px; vertical-align: -1px; border: 1px solid #000;
  &.oval { background: #ff4d2e; } &.eye { background: #7dff6a; } &.mouth { background: #4fc3ff; } }
.prev { display: block; width: 100%; max-width: 420px; margin: 0 auto; aspect-ratio: 520 / 560; border-radius: 8px; }
.opts .lbl { font-size: 13px; color: var(--mute); margin: 10px 0 4px; }
</style>
