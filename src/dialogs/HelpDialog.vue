<template>
  <q-dialog v-model="ui.dlg.help" :maximized="$q.screen.lt.sm">
    <q-card class="dlg">
      <q-card-section class="row items-center no-wrap">
        <div class="display text-h6 col">Как се работи</div>
        <q-btn flat round dense icon="close" aria-label="Затвори" v-close-popup />
      </q-card-section>

      <q-tabs v-model="tab" dense no-caps align="left" active-color="primary" indicator-color="primary" class="q-px-md">
        <q-tab name="steps" label="Стъпки" />
        <q-tab name="keys" label="Клавиши" />
        <q-tab name="pad" label="Геймпад и MIDI" />
      </q-tabs>
      <q-separator />

      <q-tab-panels v-model="tab" animated class="bg-transparent">
        <q-tab-panel name="steps">
          <ol class="steps">
            <li><b>Звук.</b> Пусни файловете върху сцената или в пътечките отдолу: музика, твоят глас (разказ), гласът на госта (интервю). Устните се нагласят сами.</li>
            <li><b>Подреди.</b> Влачи звука по пътечката, за да започне по-късно — напр. музика за интро, после гласът.</li>
            <li><b>Репетирай.</b> Пусни с интервал. Сменяй изражения (1–4), поглед (G), хедбенг (H), лента (L). Влачи по сцената, за да насочиш погледа.</li>
            <li><b>Дубъл.</b> Натисни R и пусни лентата — действията ти се записват като маркери в „Кукловод“. Сгреши ли — нов дубъл само там. Маркерите се влачат и трият.</li>
            <li><b>Изнеси.</b> „Изнеси видео“ брои 3-2-1 и записва целия епизод с маркерите. Остави таба видим. После — миниатюра.</li>
          </ol>
          <p class="note">Всичко се пази само в този браузър. Изчистиш ли данните на сайта, епизодите изчезват.</p>
        </q-tab-panel>

        <q-tab-panel name="keys">
          <table class="keys">
            <tbody>
              <tr v-for="a in ACTIONS" :key="a.id"><td><span class="kbd big">{{ a.key }}</span></td><td>{{ a.label }}</td></tr>
              <tr><td><span class="kbd big">← →</span></td><td>2 секунди назад / напред</td></tr>
              <tr><td><span class="kbd big">?</span></td><td>Този прозорец</td></tr>
            </tbody>
          </table>
          <p class="note">Работят и на българска подредба. Изключени са, докато пишеш в поле.</p>
        </q-tab-panel>

        <q-tab-panel name="pad">
          <div class="display text-subtitle2 q-mb-sm">Геймпад (Xbox / PlayStation)</div>
          <table class="keys">
            <tbody>
              <tr v-for="[b, l] in GAMEPAD_HELP" :key="b"><td><span class="kbd big">{{ b }}</span></td><td>{{ l }}</td></tr>
            </tbody>
          </table>
          <div class="display text-subtitle2 q-mt-md q-mb-sm">MIDI</div>
          <p class="muted">Падовете на стандартните барабанни ноти (36–45) работят веднага. Всяко действие може да се „научи“ на друг бутон от панела „Кукловод“ → Контролери.</p>
        </q-tab-panel>
      </q-tab-panels>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref } from 'vue'
import { ui } from '@/host/settings.js'
import { ACTIONS } from '@/host/actions.js'
import { GAMEPAD_HELP } from '@/host/gamepad.js'

const tab = ref('steps')
</script>

<style scoped lang="scss">
.dlg { background: var(--panel); width: 620px; max-width: 96vw; }
.steps { margin: 0; padding-left: 20px; li { margin: 8px 0; line-height: 1.5; } }
.keys { border-collapse: collapse; width: 100%; td { padding: 5px 8px 5px 0; vertical-align: middle; } td:first-child { width: 120px; } }
.kbd.big { font-size: 13px; padding: 2px 8px; margin: 0; }
</style>
