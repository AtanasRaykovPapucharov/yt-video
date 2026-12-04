<template>
  <q-dialog :model-value="!!ui.outUrl" :maximized="$q.screen.lt.sm" @update:model-value="v => !v && closeOutput()">
    <q-card class="dlg">
      <q-card-section class="row items-center no-wrap">
        <div class="col">
          <div class="display text-h6">{{ t('export.ready') }}</div>
          <div class="muted small">{{ ui.outInfo }}</div>
        </div>
        <q-btn flat round dense icon="close" :aria-label="t('common.close')" @click="closeOutput" />
      </q-card-section>
      <q-card-section class="q-pt-none">
        <video :src="ui.outUrl" controls playsinline class="vid" />
        <q-banner v-if="ui.status" dense class="warn q-mt-sm" rounded>
          <template #avatar><q-icon name="warning" color="warning" /></template>
          {{ ui.status }}
        </q-banner>
      </q-card-section>
      <q-card-actions class="q-px-md q-pb-md">
        <span class="muted small gt-xs">{{ t('export.ytHint') }}</span>
        <q-space />
        <q-btn flat no-caps icon="image" :label="t('layout.thumbnail')" color="secondary" @click="ui.dlg.thumb = true" />
        <q-btn unelevated no-caps color="primary" text-color="dark" icon="download" :label="t('export.download', { ext: ui.outExt.toUpperCase() })" @click="saveVideo" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ui } from '@/host/settings.js'
import { saveVideo, closeOutput } from '@/host/recorder.js'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<style scoped lang="scss">
.dlg { background: var(--panel); width: 760px; max-width: 96vw; }
.small { font-size: 13px; }
.vid { width: 100%; max-height: 60vh; background: #000; border-radius: 6px; display: block; }
.warn { background: #2e2410; color: var(--ink); }
</style>
