<template>
  <div class="head">
    <q-icon name="theater_comedy" size="18px" :color="count ? 'primary' : 'grey-6'" class="q-mr-xs" />
    <div class="names">
      <div class="title">{{ t('perf.title') }}</div>
      <div class="sub" :class="{ rec: takeList.length }">{{ takeList.length ? t('perf.takeNew', { n: takeList.length }) : count ? t('perf.count', count) : t('perf.empty') }}</div>
    </div>
    <q-btn flat dense round size="sm" icon="more_vert" color="grey-5" :aria-label="t('perf.more')">
      <q-menu anchor="top right" self="bottom right">
        <q-list dense style="min-width: 220px">
          <q-item clickable v-close-popup @click="act('take')">
            <q-item-section avatar><q-icon name="fiber_manual_record" color="negative" /></q-item-section>
            <q-item-section>{{ ui.take ? t('perf.takeOff') : t('perf.takeOn') }}</q-item-section>
          </q-item>
          <q-item clickable v-close-popup :disable="!count || busy" @click="confirmClear = true">
            <q-item-section avatar><q-icon name="delete_sweep" color="negative" /></q-item-section>
            <q-item-section>{{ t('perf.clearAll') }}</q-item-section>
          </q-item>
        </q-list>
      </q-menu>
    </q-btn>
  </div>

  <div ref="body" class="body" @pointerdown.self="seekAt">
    <span v-if="!count && !takeList.length" class="empty">
      <i18n-t keypath="perf.emptyHint" scope="global" tag="span"><template #take><b>{{ t('tl.take') }}</b></template></i18n-t>
    </span>
    <button
      v-for="e in visible" :key="(e.live ? 't' : 'e') + e.id" type="button"
      class="mk" :class="['row-' + rowOf(e), { live: e.live, sel: sel === e.id }]"
      :style="{ left: pct(e.t - from), '--c': colorOf(e) }"
      :aria-label="t('perf.at', { what: describe(e), time: fmtTime(e.t) })"
      @pointerdown.stop="mkDown(e, $event)"
    >
      <ExprFace v-if="e.type === 'exp'" :exp="e.v" :size="18" />
      <q-icon v-else :name="iconOf(e)" size="14px" />
      <q-tooltip :delay="300">{{ describe(e) }} · {{ fmtTime(e.t) }}</q-tooltip>
      <q-menu v-if="!e.live" v-model="menus[e.id]" no-parent-event anchor="top middle" self="bottom middle">
        <q-list dense style="min-width: 200px">
          <q-item><q-item-section><b>{{ describe(e) }}</b><q-item-label caption>{{ t('perf.atDrag', { time: fmtTime(e.t) }) }}</q-item-label></q-item-section></q-item>
          <q-item clickable v-close-popup @click="emit('seek', e.t)"><q-item-section avatar><q-icon name="my_location" /></q-item-section><q-item-section>{{ t('perf.goHere') }}</q-item-section></q-item>
          <q-item clickable v-close-popup @click="e.ids ? removeEvents(e.ids) : removeEvent(e.id)"><q-item-section avatar><q-icon name="delete_outline" color="negative" /></q-item-section><q-item-section>{{ t('common.delete') }}</q-item-section></q-item>
        </q-list>
      </q-menu>
    </button>
  </div>

  <q-dialog v-model="confirmClear">
    <q-card class="dlg">
      <q-card-section class="display text-h6">{{ t('perf.clearQ') }}</q-card-section>
      <q-card-section class="q-pt-none muted">{{ t('perf.clearText', { n: count }) }}</q-card-section>
      <q-card-actions align="right">
        <q-btn flat no-caps :label="t('common.cancel')" v-close-popup />
        <q-btn unelevated no-caps color="negative" :label="t('common.delete')" v-close-popup @click="clearEvents()" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, reactive, computed, useTemplateRef } from 'vue'
import ExprFace from '@/components/ExprFace.vue'
import { S, ui, lookOf } from '@/host/settings.js'
import { getEvents, getTakeEvents, removeEvent, removeEvents, moveEvent, shiftEvents, beginMove, clearEvents } from '@/host/performance.js'
import { elName } from '@/host/elements.js'
import { act } from '@/host/actions.js'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  from: { type: Number, default: 0 }, // видимата част: от коя секунда
  len: { type: Number, required: true } // колко секунди се виждат
})
const emit = defineEmits(['seek'])
const { t } = useI18n()
const body = useTemplateRef('body')
const sel = ref(0)
const menus = reactive({})
const confirmClear = ref(false)
const busy = computed(() => ui.recording || ui.countdown > 0)

// ui.perfVer кара списъка да се преизчисли
/**
 * Промените на кадъра (set) идват на „серии“ (влачене = много малки промени) — показват се като един маркер.
 * Серия: промени, по-близки от 0,5 сек една до друга.
 */
function bursts (list, live) {
  const out = []
  let b = null
  for (const e of list) {
    if (e.type !== 'set') { out.push(live ? { ...e, live } : e); continue }
    if (b && e.t - b.end <= 0.5) { b.ids.push(e.id); b.paths.add(e.who); b.end = e.t; continue }
    b = { id: 'b' + e.id, t: e.t, end: e.t, type: 'set', ids: [e.id], paths: new Set([e.who]), live }
    out.push(b)
  }
  return out
}
const events = computed(() => { void ui.perfVer; return bursts(getEvents(), false) })
const takeList = computed(() => { void ui.perfVer; return bursts(getTakeEvents(), true) })
const all = computed(() => events.value.concat(takeList.value))
const count = computed(() => { void ui.perfVer; return getEvents().length })
const visible = computed(() => all.value.filter(e => e.t >= props.from - 1 && e.t <= props.from + props.len + 1))

const pct = x => (x / props.len * 100) + '%'
const fmtTime = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`
const rowOf = e => (e.type === 'exp' ? (e.who === 'host' || !e.who ? 1 : 2) : 3) // ред 2 — всички гости
const iconOf = e => ({ gaze: 'visibility', hb: 'bolt', lower: 'subtitles', pip: 'picture_in_picture_alt', set: 'dashboard_customize' })[e.type]
const colorOf = e => (e.type === 'exp' ? (lookOf(e.who)?.acc || S.host.acc) : e.type === 'set' ? '#d9b26a' : '#9fb6ff')

/** Какво е сменено в кадъра: път на настройка → дума за хората. */
function pathName (p) {
  const [a, b] = p.split('.')
  if (a === 'tf') return elName(b) || b
  if (a === 'show') return t('el.visibility')
  if (a === 'colors') return t('el.colors')
  if (a === 'media') return t('media.title')
  if (a === 'bg') return t('settings.background')
  if (a === 'host' || a === 'guest' || a === 'more') return t('perf.look')
  if (['channel', 'wall', 'band', 'info', 'guestName', 'guestRole'].includes(a)) return t('settings.captions')
  return t('perf.other')
}

function describe (e) {
  if (e.type === 'set') return t('perf.set', { what: [...new Set([...e.paths].map(pathName))].slice(0, 3).join(', ') })
  if (e.type === 'exp') return `${e.who === 'guest' ? t('track.guestCap') : e.who === 'p3' || e.who === 'p4' ? t('pp.puppetN', { n: e.who.slice(1) }) : t('track.hostCap')}: ${t('exp.' + e.v)}`
  if (e.type === 'gaze') return `${t('pp.gaze')}: ${t('gaze.' + e.v)}`
  if (e.type === 'hb') return t(e.v ? 'perf.hbOn' : 'perf.hbOff')
  if (e.type === 'pip') return t(e.v ? 'perf.pipOn' : 'perf.pipOff')
  return t(e.v ? 'perf.lowerOn' : 'perf.lowerOff')
}

function seekAt (e) {
  const r = body.value.getBoundingClientRect()
  emit('seek', Math.max(0, props.from + (e.clientX - r.left) / r.width * props.len))
}

// щракване → меню; влачене → премества маркера
function mkDown (mk, e) {
  if (mk.live || busy.value) return
  sel.value = mk.id
  const r = body.value.getBoundingClientRect(), x0 = e.clientX, start = mk.t
  // серия промени на кадъра се мести цялата
  const starts = mk.ids ? new Map(getEvents().filter(x => mk.ids.includes(x.id)).map(x => [x.id, x.t])) : null
  let moved = false
  const move = m => {
    const dx = m.clientX - x0
    if (!moved && Math.abs(dx) < 4) return
    if (!moved) beginMove() // за „Отмени“
    moved = true
    const dt = Math.max(-start, dx / r.width * props.len)
    if (starts) shiftEvents(starts, dt)
    else moveEvent(mk.id, Math.max(0, start + dt))
  }
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    if (!moved) menus[mk.id] = true
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}
</script>

<style scoped lang="scss">
.head {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 62px;
  padding-right: 8px;
}
.names { flex: 1 1 auto; min-width: 0; }
.title { font: 600 13px Rubik, sans-serif; }
.sub { font-size: 12px; color: var(--mute); &.rec { color: #ff6b5e; } }
.body {
  position: relative;
  height: 62px;
  overflow: clip;              // при приближаване маркерите извън изгледа не излизат върху заглавията
  overflow-clip-margin: 12px;  // но крайните се виждат цели
  background: repeating-linear-gradient(90deg, transparent 0 59px, rgba(255, 255, 255, .025) 59px 60px);
}
.empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  padding-left: 10px;
  font-size: 13px;
  color: var(--mute);
  pointer-events: none;
}
.mk {
  position: absolute;
  transform: translateX(-50%);
  width: 22px;
  height: 18px;
  padding: 0;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: var(--c);
  color: #111;
  cursor: grab;
  touch-action: none;
  &.row-1 { top: 2px; }
  &.row-2 { top: 22px; }
  &.row-3 { top: 42px; }
  &.live { background: transparent; outline: 2px solid #ff3b30; color: var(--ink); cursor: default; }
  &.sel { outline: 2px solid #fff; }
  &:focus-visible { outline: 2px solid #fff; }
}
.dlg { background: var(--panel); min-width: 300px; }
@media (max-height: 820px) {
  .head, .body { height: 50px; }
  .mk.row-1 { top: 1px; } .mk.row-2 { top: 16px; } .mk.row-3 { top: 31px; }
  .mk { height: 15px; }
}
// телефон/таблет: само икона + меню
@media (max-width: 1023px) {
  .names { display: none; }
  .head { padding-right: 2px; }
  .head, .body { height: 62px; }
  .mk { height: 18px; &.row-1 { top: 2px; } &.row-2 { top: 22px; } &.row-3 { top: 42px; } }
}
</style>
