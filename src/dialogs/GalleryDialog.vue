<template>
  <!-- Галерия с водещи: избираш персонаж за кукла (или нова кукла); първата плочка — водещ от снимка -->
  <q-dialog v-model="ui.gallery.open" :maximized="$q.screen.lt.sm" @show="start" @hide="stop">
    <q-card class="gal">
      <q-card-section class="row items-center no-wrap q-pb-sm">
        <div class="col">
          <div class="display text-h6">{{ title }}</div>
          <div class="muted small">{{ t('gallery.hint') }}</div>
        </div>
        <q-btn flat round dense icon="close" :aria-label="t('common.close')" v-close-popup />
      </q-card-section>
      <q-card-section class="q-pt-none scroll grid-wrap">
        <div class="grid">
          <template v-for="g in groups" :key="g.id">
            <div class="grp">{{ g.label }}</div>
            <button v-if="g.id === 'people'" type="button" class="tile photo" @click="fromPhoto">
              <q-icon name="add_a_photo" size="44px" />
              <b>{{ t('gallery.fromPhoto') }}</b>
              <small>{{ t('gallery.fromPhotoHint') }}</small>
            </button>
            <button
              v-for="kd in g.items" :key="kd.id" type="button" class="tile"
              :class="{ on: isCurrent(kd) }" :aria-label="kd.name" @click="pick(kd)"
            >
              <canvas :ref="el => (canvases[kd.i] = el)" width="280" height="320" />
              <b>{{ kd.name }}</b>
            </button>
          </template>
        </div>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, onBeforeUnmount } from 'vue'
import { useQuasar } from 'quasar'
import { S, ui, P, addPuppet, lookOf } from '@/host/settings.js'
import { KINDS, drawHost, previewState, fullLook } from '@/host/character.js'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const $q = useQuasar()
const canvases = []

// готовите персонажи + запазените визии на потребителя
const tiles = computed(() => [
  ...KINDS.map(k => ({ id: k.id, name: t('kind.' + k.id), look: k.look, group: k.look.head === 'human' ? 'people' : 'creatures' })),
  ...P.presets.map((p, i) => ({ id: 'preset' + i, name: p.name, look: p.look, group: 'mine' }))
].map((x, i) => ({ ...x, i })))
// по групи: хора (и „От снимка“), създания, запазените ти визии
const groups = computed(() => ['people', 'creatures', 'mine']
  .map(id => ({ id, label: t('gallery.group.' + id), items: tiles.value.filter(x => x.group === id) }))
  .filter(g => g.items.length || g.id === 'people'))
const target = computed(() => ui.gallery.target)
const title = computed(() => target.value === 'new' ? t('gallery.titleNew') : t('gallery.title'))
const isCurrent = kd => {
  const cur = target.value !== 'new' && lookOf(target.value)
  return !!cur && cur.head === kd.look.head && cur.style === kd.look.style && cur.cloth === kd.look.cloth && cur.acc === kd.look.acc
}

/** Слага визията на избраната кукла или създава нова кукла с нея. */
function pick (kd) {
  const look = JSON.parse(JSON.stringify(fullLook(kd.look)))
  if (target.value === 'new') {
    const id = addPuppet(look)
    if (id) ui.puppet = id
    else $q.notify({ message: t('gallery.full'), color: 'grey-9', position: 'top' })
  } else {
    const cur = lookOf(target.value)
    if (cur) {
      for (const k of Object.keys(cur)) if (!(k in look)) delete cur[k] // напр. снимката на стария водещ
      Object.assign(cur, look)
    }
  }
  ui.gallery.open = false
}

function fromPhoto () {
  let to = target.value
  if (to === 'new') { // новата кукла получава снимката след като я нагласиш
    if (!S.more.some(m => !m)) { $q.notify({ message: t('gallery.full'), color: 'grey-9', position: 'top' }); return }
  }
  ui.gallery.open = false
  ui.photoPuppet = { open: true, target: to }
}

// анимирани плочки — един цикъл за всички
let raf = 0
function loop (now) {
  const time = now / 1000
  tiles.value.forEach((kd, i) => {
    const c = canvases[i]
    if (!c) return
    const g = c.getContext('2d')
    if (!g) return
    g.clearRect(0, 0, c.width, c.height)
    drawHost(g, previewState(time, i * 0.9), kd.look, time, { x: c.width / 2, y: 150, k: 0.5 })
  })
  raf = requestAnimationFrame(loop)
}
function start () { cancelAnimationFrame(raf); raf = requestAnimationFrame(loop) }
function stop () { cancelAnimationFrame(raf) }
onBeforeUnmount(stop)
</script>

<style scoped lang="scss">
.gal { width: 980px; max-width: 96vw; background: var(--panel); }
.grid-wrap { max-height: 72vh; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 10px; }
.grp {
  grid-column: 1 / -1;
  font: 800 13px Unbounded, sans-serif;
  color: var(--mute);
  margin: 6px 0 -2px;
  &:first-child { margin-top: 0; }
}
.tile {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 6px 6px 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: radial-gradient(circle at 50% 35%, #3a2f2a, #1a1716 70%);
  color: var(--ink);
  cursor: pointer;
  font: 600 13px Rubik, sans-serif;
  canvas { width: 100%; aspect-ratio: 280 / 320; }
  b { margin-top: 4px; font-weight: 600; text-align: center; }
  &:hover, &:focus-visible { border-color: var(--acc); outline: none; transform: translateY(-1px); }
  &.on { border-color: var(--acc); box-shadow: inset 0 0 0 1px var(--acc); }
  &.photo {
    justify-content: center;
    gap: 6px;
    background: repeating-linear-gradient(135deg, #2a2422 0 10px, #241f1d 10px 20px);
    border-style: dashed;
    border-color: var(--acc);
    color: var(--acc);
    small { color: var(--mute); font-weight: 400; font-size: 11px; text-align: center; }
    b { color: var(--ink); }
  }
}
</style>
