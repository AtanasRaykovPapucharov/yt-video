<template>
  <q-dialog v-model="ui.dlg.midi" @hide="ui.midi.learn = ''">
    <q-card class="dlg">
      <q-card-section class="row items-center no-wrap">
        <div class="col">
          <div class="display text-h6">MIDI контролер</div>
          <div class="muted small">Пад, клавиатура или контролер с бутони. Включи го с USB преди да натиснеш „Свържи“.</div>
        </div>
        <q-btn flat round dense icon="close" aria-label="Затвори" v-close-popup />
      </q-card-section>

      <q-card-section class="q-pt-none">
        <div class="row items-center q-gutter-sm">
          <q-icon name="piano" size="22px" :color="ui.midi.state === 'on' ? 'positive' : 'grey-6'" />
          <span class="col">{{ stateText }}</span>
          <q-btn unelevated no-caps color="secondary" text-color="dark" :label="ui.midi.state === 'on' ? 'Обнови' : 'Свържи'" @click="connectMidi" />
        </div>
      </q-card-section>

      <q-list separator dense class="q-mb-sm">
        <q-item v-for="a in learnable" :key="a.id" :class="{ learning: ui.midi.learn === a.id }">
          <q-item-section>{{ a.label }}</q-item-section>
          <q-item-section side class="mapped">{{ ui.midi.learn === a.id ? 'натисни бутон на контролера…' : keyFor(a.id) }}</q-item-section>
          <q-item-section side>
            <q-btn
              flat dense no-caps :label="ui.midi.learn === a.id ? 'Отказ' : 'Научи'" color="secondary"
              :disable="ui.midi.state !== 'on'" @click="ui.midi.learn = ui.midi.learn === a.id ? '' : a.id"
            />
          </q-item-section>
        </q-item>
      </q-list>

      <q-card-actions class="q-px-md q-pb-md">
        <q-btn flat no-caps icon="restart_alt" label="Върни подредбата по подразбиране" color="grey-5" @click="resetMidi" />
        <q-space />
        <q-btn unelevated no-caps label="Готово" color="primary" text-color="dark" v-close-popup />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed } from 'vue'
import { ui } from '@/host/settings.js'
import { ACTIONS } from '@/host/actions.js'
import { connectMidi, resetMidi, midiMap } from '@/host/midi.js'

const learnable = ACTIONS.filter(a => a.id !== 'home')
const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
function keyFor (id) {
  const k = Object.keys(midiMap()).find(x => midiMap()[x] === id)
  if (!k) return '—'
  const [t, n] = k.split(':')
  return t === 'note' ? `нота ${n} (${NOTE[n % 12]}${Math.floor(n / 12) - 1})` : `CC ${n}`
}
const stateText = computed(() => ({
  on: 'Свързан: ' + (ui.midi.inputs.join(', ') || 'MIDI'),
  none: 'Браузърът има достъп, но не вижда контролер. Включи го и натисни „Обнови“.',
  denied: 'Достъпът е отказан. Разреши MIDI от иконата в адресната лента.',
  unsupported: 'Този браузър не поддържа MIDI. Пробвай Chrome или Edge.',
  off: 'Не е свързан.'
})[ui.midi.state] || '')
</script>

<style scoped lang="scss">
.dlg { background: var(--panel); width: 520px; max-width: 96vw; }
.small { font-size: 13px; }
.mapped { font-size: 13px; color: var(--mute); }
.learning { background: #3a1410; }
</style>
