<template>
  <q-dialog v-model="ui.dlg.help" :maximized="$q.screen.lt.sm">
    <q-card class="dlg">
      <q-card-section class="row items-center no-wrap">
        <div class="display text-h6 col">{{ t('help.title') }}</div>
        <q-btn flat round dense icon="close" :aria-label="t('common.close')" v-close-popup />
      </q-card-section>

      <q-tabs v-model="tab" dense no-caps align="left" active-color="primary" indicator-color="primary" class="q-px-md">
        <q-tab name="steps" :label="t('help.steps')" />
        <q-tab name="keys" :label="t('help.keys')" />
        <q-tab name="pad" :label="t('help.pad')" />
      </q-tabs>
      <q-separator />

      <q-tab-panels v-model="tab" animated class="bg-transparent">
        <q-tab-panel name="steps">
          <ol class="steps">
            <li v-for="n in 5" :key="n"><b>{{ t(`help.s${n}.title`) }}</b> {{ t(`help.s${n}.text`) }}</li>
          </ol>
          <p class="note">{{ ui.cloud.enabled ? t('help.storageCloud') : t('help.storageLocal') }}</p>
        </q-tab-panel>

        <q-tab-panel name="keys">
          <table class="keys">
            <tbody>
              <tr v-for="a in ACTIONS" :key="a.id">
                <td><span class="kbd big">{{ a.key === 'space' ? t('keys.space') : a.key }}</span></td>
                <td>{{ t('act.' + a.id) }}</td>
              </tr>
              <tr><td><span class="kbd big">← →</span></td><td>{{ t('help.seek') }}</td></tr>
              <tr><td><span class="kbd big">Esc</span></td><td>{{ t('help.esc') }}</td></tr>
              <tr><td><span class="kbd big">?</span></td><td>{{ t('help.this') }}</td></tr>
            </tbody>
          </table>
          <p class="note">{{ t('help.keysNote') }}</p>
        </q-tab-panel>

        <q-tab-panel name="pad">
          <div class="display text-subtitle2 q-mb-sm">{{ t('help.gamepad') }}</div>
          <table class="keys">
            <tbody>
              <tr v-for="[b, l] in GAMEPAD_HELP" :key="b">
                <td><span class="kbd big">{{ b === 'stick' ? t('help.leftStick') : b }}</span></td>
                <td>{{ t(l) }}</td>
              </tr>
            </tbody>
          </table>
          <div class="display text-subtitle2 q-mt-md q-mb-sm">MIDI</div>
          <p class="muted">{{ t('help.midi') }}</p>
        </q-tab-panel>
      </q-tab-panels>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ui } from '@/host/settings.js'
import { ACTIONS } from '@/host/actions.js'
import { GAMEPAD_HELP } from '@/host/gamepad.js'

const { t } = useI18n()
const tab = ref('steps')
</script>

<style scoped lang="scss">
.dlg { background: var(--panel); width: 620px; max-width: 96vw; }
.steps { margin: 0; padding-left: 20px; li { margin: 8px 0; line-height: 1.5; } }
.keys { border-collapse: collapse; width: 100%; td { padding: 5px 8px 5px 0; vertical-align: middle; } td:first-child { width: 140px; } }
.kbd.big { font-size: 13px; padding: 2px 8px; margin: 0; }
</style>
