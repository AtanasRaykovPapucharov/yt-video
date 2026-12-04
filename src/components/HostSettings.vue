<template>
  <q-list class="settings">
    <q-expansion-item default-opened icon="face" label="Кукли">
      <q-tabs v-model="tab" dense no-caps active-color="primary" indicator-color="primary" align="justify" class="q-mx-md">
        <q-tab name="host" label="Водещ" />
        <q-tab name="guest" label="Гост" />
      </q-tabs>
      <q-tab-panels v-model="tab" animated class="bg-transparent">
        <q-tab-panel name="host" class="q-pt-sm"><PuppetLook :look="S.host" /></q-tab-panel>
        <q-tab-panel name="guest" class="q-pt-sm"><PuppetLook :look="S.guest" /></q-tab-panel>
      </q-tab-panels>
    </q-expansion-item>
    <q-separator />

    <q-expansion-item default-opened icon="landscape" label="Сцена">
      <div class="q-px-md q-pb-md">
        <div class="lbl">Фон</div>
        <q-btn-toggle v-model="S.bg" :options="backgrounds" v-bind="seg" dense class="q-py-xs" />
        <div class="lbl">Формат</div>
        <q-btn-toggle v-model="S.fmt" :options="formats" v-bind="seg" :disable="ui.recording" />
        <div class="q-mt-sm column">
          <q-toggle v-model="S.grain" label="Зърно" color="primary" :disable="S.bg === 'green'" />
          <q-toggle v-model="S.scan" label="Сканлинии (VHS)" color="primary" :disable="S.bg === 'green'" />
          <q-toggle v-model="S.recf" label="Рамка на камера с REC" color="primary" />
        </div>
        <p v-if="S.bg === 'green'" class="note">
          Зеленият екран е за монтаж върху клипове на групата (CapCut, DaVinci, Premiere).
          Зърното и сканлиниите са изключени, за да се изрязва чисто.
        </p>
      </div>
    </q-expansion-item>
    <q-separator />

    <q-expansion-item default-opened icon="title" label="Надписи">
      <div class="q-px-md q-pb-md q-gutter-y-sm">
        <q-input v-model="S.channel" label="Име на канала" filled dense dark maxlength="32" />
        <q-input v-model="S.wall" label="Неон на стената (фон „Мазе“)" filled dense dark maxlength="24" />
        <div class="lbl">Лента при соло</div>
        <q-input v-model="S.band" label="Група" filled dense dark maxlength="40" />
        <q-input v-model="S.info" label="Жанр, град, година" filled dense dark maxlength="48" />
        <div class="lbl">Лента при интервю</div>
        <q-input v-model="S.guestName" label="Име на госта" filled dense dark maxlength="40" />
        <q-input v-model="S.guestRole" label="Роля и група" filled dense dark maxlength="48" />
        <q-toggle v-model="S.lower" color="primary">
          <span>Покажи лентата <span class="kbd">L</span></span>
        </q-toggle>
        <p class="note">Имената и групата са примерни — смени ги с твоите.</p>
      </div>
    </q-expansion-item>
    <q-separator />

    <q-expansion-item icon="graphic_eq" label="Устни">
      <div class="q-px-md q-pb-md">
        <div class="lbl">Чувствителност — колко широко отварят уста</div>
        <q-slider v-model="S.gain" :min="0.4" :max="3" :step="0.1" label color="primary" />
        <div class="lbl">Праг на шума — над него започват да говорят</div>
        <q-slider v-model="S.gate" :min="0" :max="0.08" :step="0.002" label color="primary" />
        <q-btn flat dense no-caps icon="restart_alt" label="По подразбиране" class="q-mt-sm" @click="resetSound" />
      </div>
    </q-expansion-item>
  </q-list>
</template>

<script setup>
import { ref, watch } from 'vue'
import PuppetLook from '@/components/PuppetLook.vue'
import { S, ui, resetSound } from '@/host/settings.js'
import { setSize, invalidateBackground } from '@/host/renderer.js'

const tab = ref('host')
watch(() => ui.puppet, p => { tab.value = p }) // Q сменя и раздела

const seg = {
  spread: true, noCaps: true, unelevated: true,
  color: 'grey-10', textColor: 'grey-4', toggleColor: 'secondary', toggleTextColor: 'dark'
}
const backgrounds = [
  { label: 'Мазе', value: 'basement' }, { label: 'Сцена', value: 'stage' },
  { label: 'Тъмно', value: 'dark' }, { label: 'Зелено', value: 'green' }
]
const formats = [{ label: 'YouTube 16:9', value: 'h' }, { label: 'Shorts 9:16', value: 'v' }]

watch(() => S.fmt, setSize)
watch(() => S.bg, invalidateBackground)
</script>

<style scoped lang="scss">
.settings :deep(.q-expansion-item__container > .q-item) {
  font: 800 14px Unbounded, sans-serif;
  min-height: 52px;
}
.lbl {
  font-size: 13px;
  color: var(--mute);
  margin: 14px 0 6px;
  &:first-child { margin-top: 4px; }
}
</style>
