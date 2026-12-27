<template>
  <q-dialog v-model="ui.dlg.thumb" :maximized="$q.screen.lt.sm" @show="onShow">
    <q-card class="dlg">
      <q-card-section class="row items-center no-wrap">
        <div class="col">
          <div class="display text-h6">{{ t('thumb.title') }}</div>
          <div class="muted small">{{ t('thumb.lead') }}</div>
        </div>
        <q-btn flat round dense icon="close" :aria-label="t('common.close')" v-close-popup />
      </q-card-section>

      <q-card-section class="q-pt-none row q-col-gutter-md">
        <div class="col-12 col-md-7">
          <canvas ref="out" class="preview" width="1280" height="720" :aria-label="t('thumb.preview')" />
          <div v-if="ui.dur" class="q-mt-sm">
            <div class="muted small">{{ t('thumb.frameAt', { t: fmtDur(at) }) }}</div>
            <q-slider v-model="at" :min="0" :max="ui.dur" :step="0.5" color="primary" dense @change="grab" />
          </div>
          <q-btn v-else flat dense no-caps icon="photo_camera" :label="t('thumb.grab')" color="secondary" class="q-mt-sm" @click="grab" />
        </div>
        <div class="col-12 col-md-5 q-gutter-y-sm">
          <q-input v-model="o.title" filled dense dark :label="t('thumb.titleField')" maxlength="48" autogrow />
          <q-input v-model="o.sub" filled dense dark :label="t('thumb.sub')" maxlength="48" />
          <q-input v-model="o.badge" filled dense dark :label="t('thumb.badge')" :placeholder="t('thumb.badgePh')" maxlength="10" />
          <div class="muted small">{{ t('thumb.textIs') }}</div>
          <q-btn-toggle v-model="o.side" :options="sides" spread no-caps unelevated dense color="grey-10" text-color="grey-4" toggle-color="secondary" toggle-text-color="dark" />
          <div class="muted small">{{ t('look.color') }}</div>
          <div class="row q-gutter-sm">
            <q-btn
              v-for="c in colors" :key="c" round unelevated size="12px" :style="{ background: c }"
              :class="{ picked: o.acc === c }" :aria-label="t('look.color') + ' ' + c" @click="o.acc = c"
            />
          </div>
        </div>
      </q-card-section>

      <q-card-actions align="right" class="q-px-md q-pb-md">
        <q-btn flat no-caps :label="t('common.close')" v-close-popup />
        <q-btn unelevated no-caps color="primary" text-color="dark" icon="download" :label="t('thumb.download')" @click="download" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, reactive, computed, watch, useTemplateRef, nextTick } from 'vue'
import { S, ui, rt } from '@/host/settings.js'
import { snapshot } from '@/host/renderer.js'
import { seek, position } from '@/host/mixer.js'
import { drawThumbnail } from '@/host/thumbnail.js'
import { downloadName, saveBlobAs } from '@/host/recorder.js'
import { fmtDur } from '@/host/util.js'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const out = useTemplateRef('out')
const at = ref(0)
let frame = null
const o = reactive({ title: '', sub: '', badge: '', side: 'left', acc: '#ff4d2e' })
const sides = computed(() => ['left', 'bottom', 'right'].map(v => ({ label: t('thumb.side.' + v), value: v })))
const colors = computed(() => [...new Set([S.host.acc, S.guest.acc, '#ff4d2e', '#f0d64a', '#ffffff', '#7dff6a'])])

function render () { if (out.value) drawThumbnail(out.value, frame, o) }
watch(o, render)

// чист кадър: без лентата с надписи (заглавието на миниатюрата я замества)
function cleanFrame () {
  return new Promise(resolve => {
    rt.clean = true
    requestAnimationFrame(() => requestAnimationFrame(() => { const f = snapshot(); rt.clean = false; resolve(f) }))
  })
}

async function grab () {
  if (ui.dur) seek(at.value)
  frame = await cleanFrame()
  render()
}

async function onShow () {
  const generic = [t('tpl.blank.title'), t('welcome.trial'), t('layout.newEpisode')]
  o.title = ui.episode.name && !generic.includes(ui.episode.name) ? ui.episode.name : S.band
  o.sub = S.scene === 'duo' ? `${S.guestName} · ${S.guestRole}` : S.info
  o.acc = S.host.acc
  o.side = S.scene === 'duo' || S.fmt === 'v' ? 'bottom' : 'left' // при двама — не покривай лица
  if (ui.pip && S.fmt !== 'v' && S.scene !== 'duo') o.side = S.pipCorner[1] === 'l' ? 'right' : 'left' // не върху рамката на водещия
  at.value = Math.min(position(), ui.dur)
  await nextTick()
  frame = await cleanFrame()
  render()
}

function download () {
  out.value.toBlob(b => {
    if (!b) return
    const url = URL.createObjectURL(b)
    saveBlobAs(url, downloadName('png').replace('.png', '-miniatyura.png'), b)
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }, 'image/png')
}
</script>

<style scoped lang="scss">
.dlg { background: var(--panel); width: 980px; max-width: 96vw; }
.small { font-size: 13px; }
.preview { width: 100%; height: auto; display: block; border-radius: 6px; background: #000; aspect-ratio: 16 / 9; }
.picked { box-shadow: 0 0 0 3px var(--panel), 0 0 0 5px var(--paper); }
</style>
