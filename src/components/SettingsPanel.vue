<template>
  <q-list class="settings">
    <div class="top row items-center q-px-md q-py-sm">
      <div class="display text-subtitle1 col">Настройки</div>
      <q-btn flat round dense icon="close" aria-label="Затвори настройките" @click="ui.settings = false" />
    </div>

    <q-expansion-item default-opened icon="face" label="Кукли" group="s">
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

    <q-expansion-item icon="landscape" label="Сцена" group="s">
      <div class="q-px-md q-pb-md">
        <div class="lbl">Фон</div>
        <q-btn-toggle v-model="S.bg" :options="backgrounds" v-bind="seg" dense class="q-py-xs" />
        <div class="lbl">Формат</div>
        <q-btn-toggle v-model="S.fmt" :options="formats" v-bind="seg" :disable="busy" />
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

    <q-expansion-item icon="title" label="Надписи" group="s">
      <div class="q-px-md q-pb-md q-gutter-y-sm">
        <q-input v-model="S.channel" label="Име на канала" filled dense dark maxlength="32" />
        <q-input v-model="S.wall" label="Неон на стената (фон „Мазе“)" filled dense dark maxlength="24" />
        <div class="lbl">Лента при соло</div>
        <q-input v-model="S.band" label="Група" filled dense dark maxlength="40" />
        <q-input v-model="S.info" label="Жанр, град, година" filled dense dark maxlength="48" />
        <div class="lbl">Лента при интервю</div>
        <q-input v-model="S.guestName" label="Име на госта" filled dense dark maxlength="40" />
        <q-input v-model="S.guestRole" label="Роля и група" filled dense dark maxlength="48" />
        <q-toggle v-model="S.lower" color="primary" label="Лентата се вижда в началото" />
        <p class="note">Имената са примерни — смени ги с твоите. По време на епизода лентата се пуска и спира с <span class="kbd">L</span>.</p>
      </div>
    </q-expansion-item>
    <q-separator />

    <q-expansion-item icon="graphic_eq" label="Устни" group="s">
      <div class="q-px-md q-pb-md">
        <p class="note q-mt-none">Нагласят се сами при зареждане на глас. Пипай само ако устата мърда твърде много или малко.</p>
        <div v-for="v in voices" :key="v.id" class="voice">
          <div class="row items-center">
            <b class="col">{{ v.label }}</b>
            <q-btn flat dense no-caps icon="auto_fix_high" label="Калибрирай" color="secondary" :disable="ui.ch[v.id].kind === 'none' || !!ui.calibrating" @click="calibrate(v.id)" />
          </div>
          <div class="lbl">Чувствителност — колко широко отваря уста</div>
          <q-slider v-model="S.lip[v.id].gain" :min="0.4" :max="3" :step="0.05" label color="primary" dense />
          <div class="lbl">Праг на шума — под него устата е затворена</div>
          <q-slider v-model="S.lip[v.id].gate" :min="0" :max="0.08" :step="0.001" label color="primary" dense />
        </div>
      </div>
    </q-expansion-item>
    <q-separator />

    <q-expansion-item icon="visibility" label="Преглед" group="s">
      <div class="q-px-md q-pb-md column">
        <q-toggle v-model="P.marker" color="primary" label="Показвай коя кукла управлявам" />
        <q-toggle v-model="P.safe" color="primary" label="Зони на бутоните в Shorts" />
        <p class="note">Тези знаци са само в прегледа — не влизат във видеото.</p>
      </div>
    </q-expansion-item>
  </q-list>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import PuppetLook from '@/components/PuppetLook.vue'
import { S, P, ui } from '@/host/settings.js'
import { setSize, invalidateBackground } from '@/host/renderer.js'
import { calibrate } from '@/host/mixer.js'

const tab = ref('host')
watch(() => ui.puppet, p => { tab.value = p }) // Q сменя и раздела

const busy = computed(() => ui.recording || ui.countdown > 0)
const seg = {
  spread: true, noCaps: true, unelevated: true,
  color: 'grey-10', textColor: 'grey-4', toggleColor: 'secondary', toggleTextColor: 'dark'
}
const backgrounds = [
  { label: 'Мазе', value: 'basement' }, { label: 'Сцена', value: 'stage' },
  { label: 'Тъмно', value: 'dark' }, { label: 'Зелено', value: 'green' }
]
const formats = [{ label: 'YouTube 16:9', value: 'h' }, { label: 'Shorts 9:16', value: 'v' }]
const voices = [{ id: 'narr', label: 'Разказ (водещ)' }, { id: 'intv', label: 'Интервю (гост)' }]

watch(() => S.fmt, setSize)
watch(() => S.bg, invalidateBackground)
</script>

<style scoped lang="scss">
.settings :deep(.q-expansion-item__container > .q-item) {
  font: 800 14px Unbounded, sans-serif;
  min-height: 52px;
}
.top { border-bottom: 1px solid var(--line); }
.lbl {
  font-size: 13px;
  color: var(--mute);
  margin: 14px 0 6px;
  &:first-child { margin-top: 4px; }
}
.voice { padding: 8px 0 12px; border-bottom: 1px solid var(--line); &:last-child { border-bottom: 0; } }
</style>
