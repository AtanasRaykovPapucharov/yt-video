<template>
  <!-- „Кадър“: всеки елемент — видим ли е, къде е, колко е голям, какъв цвят; снимки и видео в кадъра -->
  <div class="els q-px-md q-pb-md">
    <q-btn
      unelevated no-caps class="full-width q-mt-xs" icon="open_with"
      :color="ui.edit ? 'primary' : 'grey-10'" :text-color="ui.edit ? 'dark' : 'grey-3'"
      :label="ui.edit ? t('stage.editDone') : t('el.editOnStage')" @click="act('edit')"
    />
    <p class="note">{{ t('el.editNote') }} <span class="kbd">E</span></p>

    <div v-if="timed" class="timed">
      <q-icon name="schedule" size="16px" />
      <span>{{ t('el.timed', timed) }}</span>
    </div>

    <!-- елементите -->
    <div class="lbl">{{ t('el.list') }}</div>
    <div v-for="e in elements" :key="e.id" class="el" :class="{ sel: ui.elSel === e.id, off: !e.visible }">
      <q-toggle :model-value="e.visible" dense color="primary" :aria-label="t('el.showEl', { el: e.name })" @update:model-value="v => setElementVisible(e.id, v)" />
      <button type="button" class="el-name" :disabled="!e.movable || !e.visible" @click="select(e.id)">
        <q-icon :name="e.icon" size="16px" class="q-mr-xs" />{{ e.name }}
        <q-badge v-if="e.moved" color="grey-9" text-color="grey-4" :label="Math.round((S.tf[e.id]?.s ?? 1) * 100) + '%'" class="q-ml-xs" />
      </button>
      <q-btn v-if="e.moved" flat round dense size="sm" icon="restart_alt" color="grey-5" :aria-label="t('stage.resetEl') + ': ' + e.name" @click="setTfNow(e.id, null)">
        <q-tooltip>{{ t('stage.resetEl') }}</q-tooltip>
      </q-btn>
    </div>
    <q-btn v-if="anyMoved" flat dense no-caps color="secondary" icon="restart_alt" class="q-mt-xs" :label="t('el.resetAll')" @click="resetAllTransforms" />

    <!-- цветове -->
    <div class="lbl">{{ t('el.colors') }}</div>
    <div class="colors">
      <div v-for="c in colorKeys" :key="c" class="crow">
        <span class="col">{{ t('el.color.' + c) }}</span>
        <q-btn
          unelevated dense no-caps class="swatch" :class="{ auto: !S.colors[c] }"
          :style="S.colors[c] ? { background: S.colors[c], color: inkFor(S.colors[c]) } : {}"
          :label="S.colors[c] ? '' : t('el.auto')" :aria-label="t('el.color.' + c)"
        >
          <q-popup-proxy cover>
            <div class="cpop">
              <q-color :model-value="S.colors[c] || '#ff4d2e'" format-model="hex" default-view="palette" no-header-tabs dark @update:model-value="v => (S.colors[c] = v)" />
              <q-btn flat dense no-caps color="secondary" icon="auto_mode" :label="t('el.auto')" class="full-width" @click="S.colors[c] = ''" />
            </div>
          </q-popup-proxy>
        </q-btn>
      </div>
    </div>

    <!-- снимки и видео -->
    <div class="lbl">{{ t('media.title') }}</div>
    <p class="note q-mt-none">{{ t('media.note') }}</p>
    <q-btn unelevated no-caps color="grey-10" text-color="grey-3" icon="add_photo_alternate" class="full-width" :label="t('media.add')">
      <q-menu anchor="bottom middle" self="top middle">
        <q-list dense style="min-width: 220px">
          <q-item v-for="s in SLOTS" :key="s" clickable v-close-popup @click="pick(s)">
            <q-item-section avatar><q-icon :name="slotIcon[s]" /></q-item-section>
            <q-item-section>{{ t('media.slot.' + s) }}</q-item-section>
          </q-item>
        </q-list>
      </q-menu>
    </q-btn>

    <div v-for="m in S.media" :key="m.id" class="media" :class="{ sel: ui.elSel === 'media:' + m.id }">
      <div class="row items-center no-wrap q-gutter-x-sm">
        <div class="thumb">
          <video v-if="m.kind === 'video' && videoUrl(m.file)" :src="videoUrl(m.file)" muted playsinline preload="metadata" />
          <img v-else-if="imageUrl(m.file)" :src="imageUrl(m.file)" alt="">
          <q-icon v-else :name="m.kind === 'video' ? 'movie' : 'image'" size="20px" />
        </div>
        <div class="col">
          <q-select
            v-model="m.slot" :options="slotOptions" emit-value map-options dense filled dark options-dense
            :label="t(m.kind === 'video' ? 'media.video' : 'media.image')" @update:model-value="v => onSlot(m, v)"
          />
        </div>
        <q-toggle v-model="m.show" dense color="primary" :aria-label="t('el.showEl', { el: t('media.' + m.kind) })" />
        <q-btn flat round dense size="sm" icon="delete_outline" color="negative" :aria-label="t('common.delete')" @click="removeMediaUndo(m.id)" />
      </div>
      <template v-if="m.slot !== 'bg'">
        <div class="lbl lbl-sm">{{ t('media.size') }}</div>
        <q-slider v-model="m.size" :min="0.1" :max="0.8" :step="0.01" dense color="primary" :aria-label="t('media.size')" />
        <q-toggle v-model="m.frame" dense color="primary" :label="t('media.frame')" />
      </template>
      <template v-else>
        <div class="lbl lbl-sm">{{ t('media.dim') }}</div>
        <q-slider v-model="m.dim" :min="0" :max="0.8" :step="0.05" dense color="primary" :aria-label="t('media.dim')" />
        <p class="note">{{ t('media.bgNote') }}</p>
      </template>
      <div class="lbl lbl-sm">{{ t('media.opacity') }}</div>
      <q-slider v-model="m.opacity" :min="0.1" :max="1" :step="0.05" dense color="primary" :aria-label="t('media.opacity')" />
    </div>

    <input ref="input" type="file" accept="image/*,video/*" hidden @change="onFile">
  </div>
</template>

<script setup>
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { Notify } from 'quasar'
import { S, ui, cast } from '@/host/settings.js'
import { act } from '@/host/actions.js'
import { elName, isElementVisible, setElementVisible, isMoved, resetAllTransforms, removeMediaUndo } from '@/host/elements.js'
import { addMedia, getVideos, isMedia } from '@/host/media.js'
import { getImages } from '@/host/photos.js'
import { getEvents, setTfNow } from '@/host/performance.js'
import { inkFor } from '@/host/util.js'

const { t } = useI18n()

const SLOTS = ['bg', 'tl', 'tr', 'bl', 'br', 'c']
const slotIcon = { bg: 'wallpaper', tl: 'north_west', tr: 'north_east', bl: 'south_west', br: 'south_east', c: 'filter_center_focus' }
const slotOptions = computed(() => SLOTS.map(s => ({ label: t('media.slot.' + s), value: s })))
const colorKeys = ['logoBg', 'logoInk', 'logoBar', 'neon', 'lowerBg', 'lowerInk', 'subBg', 'subInk']

// елементите на кадъра — ред, както се виждат отпред назад
const elements = computed(() => {
  void ui.perfVer
  const list = [
    { id: 'logo', icon: 'badge', movable: true },
    { id: 'lower', icon: 'subtitles', movable: true },
    ...cast().map(c => ({ id: c.id, icon: 'face', movable: true })),
    { id: 'neon', icon: 'emoji_objects', movable: true },
    { id: 'posters', icon: 'photo_library', movable: false },
    { id: 'vignette', icon: 'vignette', movable: false }
  ]
  return list.map(e => ({ ...e, name: elName(e.id), visible: isElementVisible(e.id), moved: isMoved(e.id) }))
})
const anyMoved = computed(() => Object.keys(S.tf).some(isMoved))

// промени на кадъра във времето (записани по време на дубъл)
const timed = computed(() => {
  void ui.perfVer
  const n = getEvents().filter(e => e.type === 'set').length
  return n ? { n } : null
})

function select (id) {
  ui.edit = true
  ui.elSel = id
}

const imageUrl = id => { void ui.imgVer; return getImages()[id]?.url || '' }
const videoUrl = id => { void ui.imgVer; return getVideos()[id]?.url || '' }

// при смяна фон ↔ ъгъл: подходящ размер, рамка и потъмняване
function onSlot (m, v) {
  if (v === 'bg') { m.dim = m.dim || 0.25 } else { if (m.size > 0.8 || m.size < 0.1) m.size = 0.3 }
  delete S.tf['media:' + m.id]
}

const input = useTemplateRef('input')
let slot = 'bl'
function pick (s) { slot = s; input.value?.click() }
async function onFile (e) {
  const f = e.target.files?.[0]
  e.target.value = ''
  if (!f) return
  if (!isMedia(f)) { Notify.create({ message: t('media.notMedia', { name: f.name }), color: 'grey-9', position: 'top' }); return }
  const m = await addMedia(f, slot)
  if (!m) Notify.create({ message: t('media.cantRead', { name: f.name }), color: 'negative', position: 'top' })
}
</script>

<style scoped lang="scss">
.lbl {
  font-size: 13px;
  color: var(--mute);
  margin: 16px 0 6px;
  &.lbl-sm { margin: 8px 0 0; font-size: 12px; }
}
.timed {
  display: flex; gap: 6px; align-items: center;
  margin-top: 8px; padding: 6px 10px; border-radius: 6px;
  background: #2a2117; color: #e7c98f; font-size: 13px;
}
.el {
  display: flex; align-items: center; gap: 6px;
  padding: 2px 4px; border-radius: 6px;
  &.sel { background: #2b1a14; box-shadow: inset 0 0 0 1px var(--acc); }
  &.off .el-name { opacity: .45; text-decoration: line-through; }
}
.el-name {
  flex: 1; min-width: 0; display: flex; align-items: center;
  background: none; border: 0; color: var(--ink); text-align: left;
  font: 400 14px Rubik, sans-serif; padding: 6px 4px; border-radius: 4px; cursor: pointer;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  &:hover:not(:disabled) { background: #24211e; }
  &:disabled { cursor: default; }
}
.colors { display: grid; gap: 4px; }
.crow { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.swatch {
  width: 86px; min-height: 28px; border: 1px solid var(--line); font-size: 12px;
  &.auto { background: repeating-linear-gradient(45deg, #26231f 0 6px, #1d1b19 6px 12px); color: var(--mute); }
}
.cpop { background: #1d1b19; padding: 6px; }
.media {
  margin-top: 10px; padding: 8px; border: 1px solid var(--line); border-radius: 8px;
  &.sel { border-color: var(--acc); }
}
.thumb {
  width: 54px; height: 40px; flex: none; border-radius: 4px; overflow: hidden;
  background: #111; display: grid; place-items: center; color: var(--mute);
  img, video { width: 100%; height: 100%; object-fit: cover; display: block; }
}
</style>
