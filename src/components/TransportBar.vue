<template>
  <div class="transport">
    <div class="row items-center q-gutter-sm no-wrap">
      <q-btn
        round unelevated color="grey-9" text-color="grey-2"
        :icon="ui.playing ? 'pause' : 'play_arrow'" :aria-label="ui.playing ? 'Пауза' : 'Пусни'"
        :disable="!ui.dur || ui.recording" @click="togglePlay"
      >
        <q-tooltip>Пусни / пауза (интервал)</q-tooltip>
      </q-btn>
      <q-btn round flat color="grey-4" icon="skip_previous" aria-label="Към началото" :disable="!ui.dur || ui.recording" @click="seek(0)">
        <q-tooltip>Към началото (Home)</q-tooltip>
      </q-btn>
      <q-slider
        class="col" :model-value="ui.pos" :min="0" :max="Math.max(ui.dur, 0.1)" :step="0.1"
        color="primary" :disable="!ui.dur || ui.recording" @change="seek"
      />
      <span class="time">{{ fmtDur(ui.pos) }} / {{ fmtDur(ui.dur) }}</span>
    </div>
    <div class="row items-center q-gutter-sm q-mt-xs">
      <q-btn
        unelevated no-caps size="lg"
        :color="ui.recording ? 'white' : 'primary'" :text-color="ui.recording ? 'negative' : 'dark'"
        :icon="ui.recording ? 'stop' : 'fiber_manual_record'" :label="ui.recording ? 'Спри записа' : 'Запиши видео'"
        @click="toggleRecording"
      />
      <div class="status col" aria-live="polite">{{ ui.status }}</div>
    </div>
  </div>
</template>

<script setup>
import { ui } from '@/host/settings.js'
import { togglePlay, seek } from '@/host/mixer.js'
import { toggleRecording } from '@/host/recorder.js'
import { fmtDur } from '@/host/util.js'
</script>

<style scoped lang="scss">
.transport { margin-top: 12px; }
.time { font-variant-numeric: tabular-nums; color: var(--mute); font-size: 14px; white-space: nowrap; min-width: 84px; text-align: right; }
.status { color: var(--mute); font-size: 14px; min-width: 200px; }
</style>
