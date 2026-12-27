<template>
  <q-layout view="hHh lpR fFf">
    <q-header class="ug-head">
      <q-toolbar>
        <div class="logo" aria-hidden="true">Ъ</div>
        <q-toolbar-title class="display ttl">{{ t('quick.title') }}</q-toolbar-title>
        <q-btn-toggle
          :model-value="locale" :options="langs" dense no-caps unelevated class="lang"
          color="transparent" text-color="grey-5" toggle-color="grey-9" toggle-text-color="white" @update:model-value="setLocale"
        />
        <q-btn flat no-caps icon="dashboard" :label="t('quick.studio')" to="/" />
      </q-toolbar>
    </q-header>

    <q-page-container>
      <q-page class="qp">
        <div class="stage" :class="S.fmt === 'v' ? 'tall' : 'wide'"><StageView @pick="pickVoice" /></div>

        <q-stepper v-model="step" vertical flat animated active-color="primary" done-color="positive" class="stepper">
          <!-- 1. глас -->
          <q-step :name="1" :title="t('quick.s1')" :caption="ui.ch.narr.kind === 'none' ? t('quick.s1cap') : ui.ch.narr.name" icon="mic" :done="ui.ch.narr.kind !== 'none'">
            <p class="muted">{{ t('quick.s1text') }}</p>
            <div class="column q-gutter-sm">
              <q-btn unelevated no-caps size="lg" color="primary" text-color="dark" icon="upload_file" :label="ui.ch.narr.kind === 'file' ? t('quick.change') : t('quick.pick')" @click="pickVoice" />
              <q-btn flat no-caps icon="music_note" :label="ui.ch.music.kind === 'file' ? t('track.music') + ': ' + ui.ch.music.name : t('quick.addMusic')" color="secondary" @click="pickMusic" />
            </div>
            <q-stepper-navigation>
              <q-btn unelevated no-caps color="secondary" text-color="dark" :label="t('quick.next')" :disable="ui.ch.narr.kind === 'none'" @click="step = 2" />
            </q-stepper-navigation>
          </q-step>

          <!-- 2. визия -->
          <q-step :name="2" :title="t('quick.s2')" icon="face" :done="step > 2">
            <div class="looks">
              <button v-for="s in styles" :key="s.value" type="button" class="look" :class="{ on: S.host.style === s.value }" @click="S.host.style = s.value">
                <q-icon :name="s.icon" size="28px" />{{ t('style.' + s.value) }}
              </button>
            </div>
            <div class="muted q-mt-md q-mb-xs">{{ t('look.skin') }}</div>
            <div class="row q-gutter-sm">
              <q-btn v-for="c in skins" :key="c" round unelevated size="14px" :style="{ background: c }" :class="{ picked: S.host.skin === c }" :aria-label="t('look.skin') + ' ' + c" @click="S.host.skin = c" />
            </div>
            <div class="muted q-mt-md q-mb-xs">{{ t('settings.format') }}</div>
            <q-btn-toggle v-model="S.fmt" :options="formats" spread no-caps unelevated color="grey-10" text-color="grey-4" toggle-color="secondary" toggle-text-color="dark" />
            <q-input v-model="S.band" filled dense dark :label="t('welcome.band')" class="q-mt-md" maxlength="40" />
            <q-stepper-navigation>
              <q-btn unelevated no-caps color="secondary" text-color="dark" :label="t('quick.next')" @click="step = 3" />
              <q-btn flat no-caps :label="t('quick.back')" class="q-ml-sm" @click="step = 1" />
            </q-stepper-navigation>
          </q-step>

          <!-- 3. изнеси -->
          <q-step :name="3" :title="t('quick.s3')" icon="movie">
            <p class="muted">{{ t('quick.s3text') }}</p>
            <q-btn
              unelevated no-caps size="lg" class="full-width"
              :color="ui.recording ? 'white' : 'primary'" :text-color="ui.recording ? 'negative' : 'dark'"
              :icon="ui.recording ? 'stop' : 'movie'" :label="ui.recording ? t('layout.stop') + ' · ' + ui.recTime : ui.countdown ? t('common.cancel') : t('layout.export')"
              @click="startExport"
            />
            <div class="muted q-mt-sm small">{{ ui.status }}</div>
            <q-stepper-navigation>
              <q-btn flat no-caps :label="t('quick.back')" :disable="ui.recording" @click="step = 2" />
            </q-stepper-navigation>
          </q-step>
        </q-stepper>

        <input ref="fileInput" type="file" accept="audio/*,video/*,.mp3,.m4a,.wav,.ogg" hidden @change="onFile">
      </q-page>
    </q-page-container>
    <ExportDialog />
  </q-layout>
</template>

<script setup>
import { ref, onMounted, useTemplateRef } from 'vue'
import StageView from '@/components/StageView.vue'
import ExportDialog from '@/dialogs/ExportDialog.vue'
import { S, P, ui } from '@/host/settings.js'
import { loadFile } from '@/host/mixer.js'
import { startExport } from '@/host/recorder.js'
import { initApp } from '@/host/app.js'
import { setMode } from '@/host/live.js'
import { newEpisode } from '@/host/episodes.js'
import { useI18n } from 'vue-i18n'
import { LOCALES, setLocale } from '@/i18n/index.js'

const { t, locale } = useI18n()
const langs = LOCALES.map(l => ({ label: l.label, value: l.value }))

const step = ref(1)
const fileInput = useTemplateRef('fileInput')
let target = 'narr'
const styles = [
  { value: 'hood', icon: 'checkroom' }, { value: 'mohawk', icon: 'bolt' },
  { value: 'beanie', icon: 'ac_unit' }, { value: 'mask', icon: 'masks' }
]
const skins = ['#f1c7a6', '#e0a982', '#c68863', '#9a6343', '#6b432c']
const formats = [{ label: 'Shorts 9:16', value: 'v' }, { label: 'YouTube 16:9', value: 'h' }]

function pickVoice () { target = 'narr'; fileInput.value?.click() }
function pickMusic () { target = 'music'; fileInput.value?.click() }
function onFile (e) {
  const f = e.target.files?.[0]
  e.target.value = ''
  if (f) loadFile(target, f)
}

onMounted(async () => {
  setMode('build') // бързият клип е от запис (файл), не на живо
  const restored = await initApp()
  if (!restored) { await newEpisode('narr', { name: t('quick.title') }); S.fmt = 'v' }
  P.welcomed = true
  S.scene = 'solo'
  if (ui.ch.narr.kind !== 'none') step.value = 2
})
</script>

<style scoped lang="scss">
.ug-head { background: var(--bg); border-bottom: 1px solid var(--line); }
.logo { width: 32px; height: 32px; display: grid; place-items: center; background: var(--acc); color: #140806; font: 900 18px Unbounded, sans-serif; transform: rotate(-4deg); margin-right: 8px; }
.ttl { font-size: 17px; }
.lang { border: 1px solid var(--line); border-radius: 6px; margin-right: 4px; :deep(.q-btn) { min-width: 34px; font-weight: 600; } }
.qp { max-width: 980px; margin: 0 auto; padding: 12px; display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) { .qp { grid-template-columns: minmax(0, 1fr) 380px; align-items: start; } }
.stage.tall { height: min(62vh, 640px); }
.stage.wide { aspect-ratio: 16 / 9; width: 100%; }
.stepper { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; }
.looks { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.look {
  display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 14px 8px; min-height: 84px;
  border-radius: 8px; border: 1px solid var(--line); background: #1a1816; color: var(--ink); font: 500 15px Rubik, sans-serif; cursor: pointer;
  &.on { background: var(--paper); color: #111; border-color: var(--paper); }
}
.picked { box-shadow: 0 0 0 3px var(--panel), 0 0 0 5px var(--paper); }
.small { font-size: 13px; }
</style>
