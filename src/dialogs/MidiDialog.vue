<template>
  <q-dialog :position="$q.screen.lt.sm ? 'bottom' : 'standard'" v-model="ui.dlg.midi" @hide="ui.midi.learn = ''">
    <q-card class="dlg">
      <q-card-section class="row items-center no-wrap">
        <div class="col">
          <div class="display text-h6">{{ t('midi.title') }}</div>
          <div class="muted small">{{ t('midi.lead') }}</div>
        </div>
        <q-btn flat round dense icon="close" :aria-label="t('common.close')" v-close-popup />
      </q-card-section>

      <q-card-section class="q-pt-none">
        <div class="row items-center q-gutter-sm">
          <q-icon name="piano" size="22px" :color="ui.midi.state === 'on' ? 'positive' : 'grey-6'" />
          <span class="col">{{ stateText }}</span>
          <q-btn unelevated no-caps color="secondary" text-color="dark" :label="ui.midi.state === 'on' ? t('midi.refresh') : t('pp.connect')" @click="connectMidi" />
        </div>
      </q-card-section>

      <q-list separator dense class="q-mb-sm">
        <q-item v-for="a in learnable" :key="a.id" :class="{ learning: ui.midi.learn === a.id }">
          <q-item-section>{{ t('act.' + a.id) }}</q-item-section>
          <q-item-section side class="mapped">{{ ui.midi.learn === a.id ? t('midi.pressNow') : keyFor(a.id) }}</q-item-section>
          <q-item-section side>
            <q-btn
              flat dense no-caps :label="ui.midi.learn === a.id ? t('common.cancel') : t('midi.learn')" color="secondary"
              :disable="ui.midi.state !== 'on'" @click="ui.midi.learn = ui.midi.learn === a.id ? '' : a.id"
            />
          </q-item-section>
        </q-item>
      </q-list>

      <q-card-actions class="q-px-md q-pb-md">
        <q-btn flat no-caps icon="restart_alt" :label="t('midi.reset')" color="grey-5" @click="resetMidi" />
        <q-space />
        <q-btn unelevated no-caps :label="t('common.done')" color="primary" text-color="dark" v-close-popup />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed } from 'vue'
import { ui } from '@/host/settings.js'
import { ACTIONS } from '@/host/actions.js'
import { connectMidi, resetMidi, midiMap } from '@/host/midi.js'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const learnable = ACTIONS.filter(a => !['home', 'undo', 'redo'].includes(a.id))
const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
function keyFor (id) {
  const k = Object.keys(midiMap()).find(x => midiMap()[x] === id)
  if (!k) return '—'
  const [kind, n] = k.split(':')
  return kind === 'note' ? t('midi.note', { n, name: `${NOTE[n % 12]}${Math.floor(n / 12) - 1}` }) : `CC ${n}`
}
const stateText = computed(() => ui.midi.state === 'on'
  ? t('midi.connectedTo', { names: ui.midi.inputs.join(', ') || 'MIDI' })
  : t('midi.long.' + (ui.midi.state || 'off')))
</script>

<style scoped lang="scss">
.dlg { background: var(--panel); width: 520px; max-width: 96vw; }
.small { font-size: 13px; }
.mapped { font-size: 13px; color: var(--mute); }
.learning { background: #3a1410; }
</style>
