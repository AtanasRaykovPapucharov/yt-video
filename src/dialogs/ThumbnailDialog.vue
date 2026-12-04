<template>
  <q-dialog v-model="ui.dlg.thumb" :maximized="$q.screen.lt.sm" @show="onShow">
    <q-card class="dlg">
      <q-card-section class="row items-center no-wrap">
        <div class="col">
          <div class="display text-h6">Миниатюра за YouTube</div>
          <div class="muted small">1280×720 PNG. Големи думи, малко на брой — така се четат на телефон.</div>
        </div>
        <q-btn flat round dense icon="close" aria-label="Затвори" v-close-popup />
      </q-card-section>

      <q-card-section class="q-pt-none row q-col-gutter-md">
        <div class="col-12 col-md-7">
          <canvas ref="out" class="preview" width="1280" height="720" aria-label="Преглед на миниатюрата" />
          <div v-if="ui.dur" class="q-mt-sm">
            <div class="muted small">Кадър от {{ fmtDur(at) }}</div>
            <q-slider v-model="at" :min="0" :max="ui.dur" :step="0.5" color="primary" dense @change="grab" />
          </div>
          <q-btn v-else flat dense no-caps icon="photo_camera" label="Вземи нов кадър" color="secondary" class="q-mt-sm" @click="grab" />
        </div>
        <div class="col-12 col-md-5 q-gutter-y-sm">
          <q-input v-model="o.title" filled dense dark label="Заглавие" maxlength="48" autogrow />
          <q-input v-model="o.sub" filled dense dark label="Подзаглавие" maxlength="48" />
          <q-input v-model="o.badge" filled dense dark label="Стикер (по желание)" placeholder="НОВО, ПРЕМИЕРА…" maxlength="10" />
          <div class="muted small">Текстът е</div>
          <q-btn-toggle v-model="o.side" :options="sides" spread no-caps unelevated dense color="grey-10" text-color="grey-4" toggle-color="secondary" toggle-text-color="dark" />
          <div class="muted small">Цвят</div>
          <div class="row q-gutter-sm">
            <q-btn
              v-for="c in colors" :key="c" round unelevated size="12px" :style="{ background: c }"
              :class="{ picked: o.acc === c }" :aria-label="'Цвят ' + c" @click="o.acc = c"
            />
          </div>
        </div>
      </q-card-section>

      <q-card-actions align="right" class="q-px-md q-pb-md">
        <q-btn flat no-caps label="Затвори" v-close-popup />
        <q-btn unelevated no-caps color="primary" text-color="dark" icon="download" label="Свали PNG" @click="download" />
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

const out = useTemplateRef('out')
const at = ref(0)
let frame = null
const o = reactive({ title: '', sub: '', badge: '', side: 'left', acc: '#ff4d2e' })
const sides = [{ label: 'Отляво', value: 'left' }, { label: 'Отдолу', value: 'bottom' }, { label: 'Отдясно', value: 'right' }]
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
  o.title = ui.episode.name && !['Празен', 'Проба', 'Нов епизод'].includes(ui.episode.name) ? ui.episode.name : S.band
  o.sub = S.scene === 'duo' ? `${S.guestName} · ${S.guestRole}` : S.info
  o.acc = S.host.acc
  o.side = S.scene === 'duo' || S.fmt === 'v' ? 'bottom' : 'left' // при двама — не покривай лица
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
