<template>
  <q-list class="settings">
    <div class="top q-pl-md q-pr-xl q-py-sm">
      <div class="display text-subtitle1">{{ t('settings.title') }}</div>
    </div>

    <q-expansion-item default-opened icon="face" :label="t('settings.puppets')" group="s">
      <q-tabs v-model="tab" dense no-caps active-color="primary" indicator-color="primary" align="justify" class="q-mx-md">
        <q-tab v-for="c in castTabs" :key="c.id" :name="c.id" :label="c.label" />
      </q-tabs>
      <q-tab-panels v-model="tab" animated class="bg-transparent">
        <q-tab-panel v-for="c in castTabs" :key="c.id" :name="c.id" class="q-pt-sm">
          <q-btn unelevated no-caps color="grey-10" text-color="grey-3" icon="theater_comedy" class="full-width q-mb-sm" :label="t('gallery.open')" @click="ui.gallery = { open: true, target: c.id }" />
          <PuppetLook :look="c.look" @photo="ui.photoPuppet = { open: true, target: c.id }" />
          <q-btn v-if="c.removable" flat dense no-caps color="negative" icon="person_remove" class="q-mt-sm" :label="t('pp.removePuppet')" @click="removePuppet(c.id)" />
        </q-tab-panel>
      </q-tab-panels>
    </q-expansion-item>
    <q-separator />

    <q-expansion-item icon="landscape" :label="t('settings.scene')" group="s">
      <div class="q-px-md q-pb-md">
        <div class="lbl">{{ t('settings.background') }}</div>
        <q-btn-toggle v-model="S.bg" :options="backgrounds" v-bind="seg" dense class="q-py-xs" />
        <div class="lbl">{{ t('settings.format') }}</div>
        <q-btn-toggle v-model="S.fmt" :options="formats" v-bind="seg" :disable="busy" />
        <div class="q-mt-sm column">
          <q-toggle v-model="S.grain" :label="t('settings.grain')" color="primary" :disable="S.bg === 'green'" />
          <q-toggle v-model="S.scan" :label="t('settings.scan')" color="primary" :disable="S.bg === 'green'" />
          <q-toggle v-model="S.recf" :label="t('settings.recFrame')" color="primary" />
        </div>
        <p v-if="S.bg === 'green'" class="note">{{ t('settings.greenNote') }}</p>
        <PhotoSlots />
      </div>
    </q-expansion-item>
    <q-separator />

    <q-expansion-item icon="dashboard_customize" :label="t('el.title')" group="s" :model-value="elOpen" @update:model-value="v => (elOpen = v)">
      <ElementsPanel />
    </q-expansion-item>
    <q-separator />

    <q-expansion-item icon="title" :label="t('settings.captions')" group="s">
      <div class="q-px-md q-pb-md q-gutter-y-sm">
        <p class="note q-mt-none">{{ t('settings.showNote') }}</p>
        <template v-for="f in fields" :key="f.id">
          <div v-if="f.group" class="lbl">{{ f.group }}</div>
          <q-input v-model="S[f.id]" :label="f.label" filled dense dark :maxlength="f.max" :class="{ off: !S.show[f.id] }">
            <template #before>
              <q-checkbox v-model="S.show[f.id]" dense color="primary" :aria-label="t('settings.showField', { field: f.label })">
                <q-tooltip>{{ S.show[f.id] ? t('settings.shown') : t('settings.hidden') }}</q-tooltip>
              </q-checkbox>
            </template>
          </q-input>
        </template>
        <q-toggle v-model="S.lower" color="primary" :label="t('settings.lowerStart')" />
        <p class="note">{{ t('settings.namesNote') }} <span class="kbd">L</span></p>
      </div>
    </q-expansion-item>
    <q-separator />

    <q-expansion-item icon="graphic_eq" :label="t('settings.lips')" group="s">
      <div class="q-px-md q-pb-md">
        <p class="note q-mt-none">{{ t('settings.lipsNote') }}</p>
        <div v-for="v in voices" :key="v.id" class="voice">
          <div class="row items-center">
            <b class="col">{{ v.label }}</b>
            <q-btn flat dense no-caps icon="auto_fix_high" :label="t('settings.calibrate')" color="secondary" :disable="!canCal(v) || !!ui.calibrating" @click="cal(v)" />
          </div>
          <div class="lbl">{{ t('settings.gain') }}</div>
          <q-slider v-model="S.lip[v.id].gain" :min="0.4" :max="3" :step="0.05" label color="primary" dense />
          <div class="lbl">{{ t('settings.gate') }}</div>
          <q-slider v-model="S.lip[v.id].gate" :min="0" :max="0.08" :step="0.001" label color="primary" dense />
        </div>
      </div>
    </q-expansion-item>
    <q-separator />

    <q-expansion-item icon="visibility" :label="t('settings.preview')" group="s">
      <div class="q-px-md q-pb-md column">
        <q-toggle v-model="P.marker" color="primary" :label="t('settings.marker')" />
        <q-toggle v-model="P.safe" color="primary" :label="t('settings.safe')" />
        <p class="note">{{ t('settings.previewNote') }}</p>
      </div>
    </q-expansion-item>
    <q-separator />

    <q-expansion-item icon="translate" :label="t('settings.language')" group="s">
      <div class="q-px-md q-pb-md">
        <q-btn-toggle
          :model-value="locale" :options="langs" v-bind="seg"
          @update:model-value="setLocale"
        />
        <p class="note">{{ t('settings.languageNote') }}</p>
      </div>
    </q-expansion-item>
  </q-list>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import PuppetLook from '@/components/PuppetLook.vue'
import PhotoSlots from '@/components/PhotoSlots.vue'
import ElementsPanel from '@/components/ElementsPanel.vue'
import { calibrateLive } from '@/host/live.js'
import { S, P, ui, cast, voiceOf, removePuppet as dropPuppet } from '@/host/settings.js'
import { clearChannel } from '@/host/mixer.js'
import { Dialog } from 'quasar'
import { setSize, invalidateBackground } from '@/host/renderer.js'
import { calibrate } from '@/host/mixer.js'
import { useI18n } from 'vue-i18n'
import { LOCALES, setLocale } from '@/i18n/index.js'

const { t, locale } = useI18n()
const langs = LOCALES.map(l => ({ label: l.name, value: l.value }))

const tab = ref('host')
watch(() => ui.puppet, p => { tab.value = p }) // Q сменя и раздела
/** Маха кукла 3/4; ако пътечката ѝ има звук — пита, защото и той се маха. */
function removePuppet (id) {
  const ch = voiceOf(id)
  const go = () => { clearChannel(ch); dropPuppet(id); tab.value = 'host' }
  if (!S.tracks[ch].length) return go()
  Dialog.create({ title: t('pp.removePuppet'), message: t('pp.removeWithAudio'), cancel: { label: t('common.cancel'), flat: true }, ok: { label: t('common.delete'), color: 'negative', unelevated: true }, dark: true }).onOk(go)
}
const castTabs = computed(() => cast().map(c => ({
  id: c.id,
  look: c.look,
  removable: c.id === 'p3' || c.id === 'p4',
  label: c.id === 'host' ? t('track.hostCap') : c.id === 'guest' ? t('track.guestCap') : t('pp.puppetN', { n: c.id.slice(1) })
})))

const busy = computed(() => ui.recording || ui.countdown > 0)
const seg = {
  spread: true, noCaps: true, unelevated: true,
  color: 'grey-10', textColor: 'grey-4', toggleColor: 'secondary', toggleTextColor: 'dark'
}
const backgrounds = computed(() => ['basement', 'stage', 'dark', 'green'].map(v => ({ label: t('bg.' + v), value: v })))
const formats = [{ label: 'YouTube 16:9', value: 'h' }, { label: 'Shorts 9:16', value: 'v' }]
// надписите в кадъра — всеки с отметка „показвай“
const fields = computed(() => [
  { id: 'channel', label: t('settings.channel'), max: 32 },
  { id: 'wall', label: t('settings.wall'), max: 24 },
  { id: 'band', label: t('settings.band'), max: 40, group: t('settings.lowerSolo') },
  { id: 'info', label: t('settings.info'), max: 48 },
  { id: 'guestName', label: t('settings.guestName'), max: 40, group: t('settings.lowerDuo') },
  { id: 'guestRole', label: t('settings.guestRole'), max: 48 }
])
// гласът на всяка кукла (на живо — по микрофона ѝ)
const voices = computed(() => cast().map(c => ({
  id: c.voice,
  who: c.id,
  label: c.id === 'host' ? t('settings.voiceNarr') : c.id === 'guest' ? t('settings.voiceIntv') : t('pp.puppetN', { n: c.id.slice(1) }) + (c.name ? ' · ' + c.name : '')
})))
const canCal = v => (ui.mode === 'live' ? ui.live.on[v.who] : ui.ch[v.id].kind !== 'none')
const cal = v => (ui.mode === 'live' ? calibrateLive(v.who) : calibrate(v.id))
// „Кадър“ се отваря сам, щом избереш елемент върху сцената
const elOpen = ref(false)
watch(() => ui.elSel, id => { if (id) elOpen.value = true })

watch(() => S.fmt, setSize)
watch(() => S.bg, invalidateBackground)
</script>

<style scoped lang="scss">
.settings :deep(.q-expansion-item__container > .q-item) {
  font: 800 14px Unbounded, sans-serif;
  min-height: 52px;
}
.top { border-bottom: 1px solid var(--line); }
.lbl {
  font-size: 13px;
  color: var(--mute);
  margin: 14px 0 6px;
  &:first-child { margin-top: 4px; }
}
.off :deep(.q-field__native) { text-decoration: line-through; opacity: .5; }
.settings :deep(.q-field__before) { padding-right: 6px; }
.voice { padding: 8px 0 12px; border-bottom: 1px solid var(--line); &:last-child { border-bottom: 0; } }
</style>
