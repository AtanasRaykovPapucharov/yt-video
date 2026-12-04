<template>
  <q-list class="settings">
    <div class="top q-pl-md q-pr-xl q-py-sm">
      <div class="display text-subtitle1">{{ t('settings.title') }}</div>
    </div>

    <q-expansion-item default-opened icon="face" :label="t('settings.puppets')" group="s">
      <q-tabs v-model="tab" dense no-caps active-color="primary" indicator-color="primary" align="justify" class="q-mx-md">
        <q-tab name="host" :label="t('track.hostCap')" />
        <q-tab name="guest" :label="t('track.guestCap')" />
      </q-tabs>
      <q-tab-panels v-model="tab" animated class="bg-transparent">
        <q-tab-panel name="host" class="q-pt-sm"><PuppetLook :look="S.host" /></q-tab-panel>
        <q-tab-panel name="guest" class="q-pt-sm"><PuppetLook :look="S.guest" /></q-tab-panel>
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
      </div>
    </q-expansion-item>
    <q-separator />

    <q-expansion-item icon="title" :label="t('settings.captions')" group="s">
      <div class="q-px-md q-pb-md q-gutter-y-sm">
        <q-input v-model="S.channel" :label="t('settings.channel')" filled dense dark maxlength="32" />
        <q-input v-model="S.wall" :label="t('settings.wall')" filled dense dark maxlength="24" />
        <div class="lbl">{{ t('settings.lowerSolo') }}</div>
        <q-input v-model="S.band" :label="t('settings.band')" filled dense dark maxlength="40" />
        <q-input v-model="S.info" :label="t('settings.info')" filled dense dark maxlength="48" />
        <div class="lbl">{{ t('settings.lowerDuo') }}</div>
        <q-input v-model="S.guestName" :label="t('settings.guestName')" filled dense dark maxlength="40" />
        <q-input v-model="S.guestRole" :label="t('settings.guestRole')" filled dense dark maxlength="48" />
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
            <q-btn flat dense no-caps icon="auto_fix_high" :label="t('settings.calibrate')" color="secondary" :disable="ui.ch[v.id].kind === 'none' || !!ui.calibrating" @click="calibrate(v.id)" />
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
import { S, P, ui } from '@/host/settings.js'
import { setSize, invalidateBackground } from '@/host/renderer.js'
import { calibrate } from '@/host/mixer.js'
import { useI18n } from 'vue-i18n'
import { LOCALES, setLocale } from '@/i18n/index.js'

const { t, locale } = useI18n()
const langs = LOCALES.map(l => ({ label: l.name, value: l.value }))

const tab = ref('host')
watch(() => ui.puppet, p => { tab.value = p }) // Q сменя и раздела

const busy = computed(() => ui.recording || ui.countdown > 0)
const seg = {
  spread: true, noCaps: true, unelevated: true,
  color: 'grey-10', textColor: 'grey-4', toggleColor: 'secondary', toggleTextColor: 'dark'
}
const backgrounds = computed(() => ['basement', 'stage', 'dark', 'green'].map(v => ({ label: t('bg.' + v), value: v })))
const formats = [{ label: 'YouTube 16:9', value: 'h' }, { label: 'Shorts 9:16', value: 'v' }]
const voices = computed(() => [{ id: 'narr', label: t('settings.voiceNarr') }, { id: 'intv', label: t('settings.voiceIntv') }])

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
.voice { padding: 8px 0 12px; border-bottom: 1px solid var(--line); &:last-child { border-bottom: 0; } }
</style>
