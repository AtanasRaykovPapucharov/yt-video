<template>
  <q-card flat bordered class="card q-mt-md">
    <q-card-section class="q-gutter-y-sm">
      <div class="row items-center q-gutter-sm">
        <div class="display h4">Кукловод</div>
        <q-btn-toggle v-model="S.scene" :options="scenes" v-bind="seg" dense />
        <q-space />
        <span class="muted gt-xs">Влачи по сцената — активната кукла гледа натам.</span>
      </div>

      <div class="row items-center q-gutter-sm">
        <q-btn-toggle v-model="ui.puppet" :options="puppetOpts" v-bind="seg" />
        <q-btn-toggle v-model="ui.exp[ui.puppet]" :options="expressions" v-bind="seg" />
      </div>

      <div class="row items-center q-gutter-sm">
        <q-btn-toggle v-model="ui.gaze" :options="gazes" v-bind="seg" />
        <q-btn no-caps unelevated v-bind="onBtn(ui.hb)" @click="ui.hb = !ui.hb">Хедбенг <span class="kbd">H</span></q-btn>
        <q-btn no-caps unelevated v-bind="onBtn(S.lower)" @click="S.lower = !S.lower">Лента <span class="kbd">L</span></q-btn>
      </div>
      <p class="note" style="margin: 0">
        Всичко тук се управлява и с клавиши — и влиза във видеото, ако го натиснеш по време на запис:
        <b>Q</b> смени куклата · <b>1–4</b> изражение · <b>G</b> поглед · <b>H</b> хедбенг · <b>L</b> лента · <b>интервал</b> пусни.
      </p>
    </q-card-section>
  </q-card>
</template>

<script setup>
import { computed } from 'vue'
import { S, ui, isDuo } from '@/host/settings.js'

const seg = { noCaps: true, unelevated: true, color: 'grey-10', textColor: 'grey-4', toggleColor: 'secondary', toggleTextColor: 'dark' }
const scenes = [
  { label: 'Авто', value: 'auto' }, { label: 'Соло', value: 'solo' }, { label: 'Интервю', value: 'duo' }
]
const puppetOpts = computed(() => [
  { label: 'Водещ', value: 'host', icon: 'record_voice_over' },
  { label: 'Гост', value: 'guest', icon: 'person', disable: !isDuo() }
])
const expressions = [
  { label: 'Спокоен 1', value: 'calm' }, { label: 'Усмивка 2', value: 'smile' },
  { label: 'Изненада 3', value: 'surp' }, { label: 'Яд 4', value: 'angry' }
]
const gazes = [
  { label: 'Поглед: авто', value: 'auto' }, { label: 'В камерата', value: 'camera' }, { label: 'Един към друг', value: 'partner' }
]
const onBtn = on => on ? { color: 'primary', textColor: 'dark' } : { color: 'grey-10', textColor: 'grey-4' }
</script>

<style scoped lang="scss">
.card { background: var(--panel); border-color: var(--line); }
.h4 { font-size: 16px; margin-right: 6px; }
</style>
