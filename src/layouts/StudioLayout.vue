<template>
  <q-layout view="hHh lpR lFf" class="studio">
    <q-header class="ug-head">
      <q-toolbar class="tb">
        <div class="logo" aria-hidden="true">Ъ</div>

        <!-- име на епизода -->
        <button type="button" class="ep" :title="'Преименувай „' + ui.episode.name + '“'">
          <span class="ep-name display">{{ ui.episode.name }}</span>
          <q-icon name="edit" size="14px" class="ep-edit" />
          <q-popup-edit v-slot="scope" v-model="ui.episode.name" auto-save buttons label-set="Готово" label-cancel="Откажи" :validate="v => !!v.trim()">
            <q-input v-model="scope.value" dense autofocus dark label="Име на епизода" maxlength="60" @keyup.enter="scope.set" />
          </q-popup-edit>
        </button>
        <span class="saved gt-xs" :class="{ dirty: !ui.episode.saved }">
          <q-icon :name="ui.episode.saved ? 'cloud_done' : 'sync'" size="15px" />
          {{ ui.episode.saved ? 'Запазено' : 'Запазва се…' }}
        </span>

        <q-space />

        <div class="acts">
          <q-btn flat no-caps icon="folder_open" :label="wide ? 'Епизоди' : ''" aria-label="Епизоди" :disable="busy" @click="ui.dlg.episodes = true" />
          <q-btn flat no-caps icon="add" :label="wide ? 'Нов' : ''" aria-label="Нов епизод" :disable="busy" @click="ui.dlg.welcome = true" />
          <q-btn flat no-caps icon="image" :label="wide ? 'Миниатюра' : ''" aria-label="Миниатюра за YouTube" @click="ui.dlg.thumb = true" />
          <q-btn flat round icon="tune" aria-label="Настройки" @click="ui.settings = !ui.settings">
            <q-tooltip>Визия, сцена, надписи, устни</q-tooltip>
          </q-btn>
          <q-btn flat round icon="help_outline" aria-label="Помощ и клавиши" @click="ui.dlg.help = true">
            <q-tooltip>Помощ и клавиши · ?</q-tooltip>
          </q-btn>
          <q-btn class="lt-md" flat round icon="theater_comedy" aria-label="Кукловод" @click="ui.panel = !ui.panel" />
        </div>

        <q-btn
          unelevated no-caps class="export q-ml-sm"
          :color="ui.recording ? 'white' : ui.countdown ? 'grey-8' : 'primary'"
          :text-color="ui.recording ? 'negative' : ui.countdown ? 'white' : 'dark'"
          :icon="ui.recording ? 'stop' : ui.countdown ? 'close' : 'movie'"
          :label="exportLabel" @click="startExport"
        />
      </q-toolbar>
    </q-header>

    <q-drawer v-model="ui.settings" side="left" overlay bordered :width="360" class="drawer">
      <q-scroll-area class="fit"><SettingsPanel /></q-scroll-area>
    </q-drawer>

    <q-drawer v-model="ui.panel" side="right" show-if-above :breakpoint="1023" bordered :width="320" class="drawer">
      <q-scroll-area class="fit"><PuppeteerPanel /></q-scroll-area>
    </q-drawer>

    <q-footer class="foot">
      <TimelinePanel />
    </q-footer>

    <q-page-container>
      <router-view />
    </q-page-container>

    <WelcomeDialog />
    <EpisodesDialog />
    <ThumbnailDialog />
    <HelpDialog />
    <MidiDialog />
    <ExportDialog />
  </q-layout>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import SettingsPanel from '@/components/SettingsPanel.vue'
import PuppeteerPanel from '@/components/PuppeteerPanel.vue'
import TimelinePanel from '@/components/TimelinePanel.vue'
import WelcomeDialog from '@/dialogs/WelcomeDialog.vue'
import EpisodesDialog from '@/dialogs/EpisodesDialog.vue'
import ThumbnailDialog from '@/dialogs/ThumbnailDialog.vue'
import HelpDialog from '@/dialogs/HelpDialog.vue'
import MidiDialog from '@/dialogs/MidiDialog.vue'
import ExportDialog from '@/dialogs/ExportDialog.vue'
import { ui } from '@/host/settings.js'
import { startExport } from '@/host/recorder.js'
import { initApp } from '@/host/app.js'

const $q = useQuasar()
const wide = computed(() => $q.screen.gt.sm)
const busy = computed(() => ui.recording || ui.countdown > 0)
const exportLabel = computed(() => {
  if (ui.recording) return 'Спри · ' + ui.recTime
  if (ui.countdown) return 'Отказ'
  return $q.screen.gt.xs ? 'Изнеси видео' : 'Изнеси'
})

onMounted(async () => {
  if ($q.screen.lt.md) ui.panel = false // на телефон/таблет панелът се отваря с бутон
  const restored = await initApp()
  if (!restored) ui.dlg.welcome = true
})
</script>

<style scoped lang="scss">
.ug-head { background: var(--bg); border-bottom: 1px solid var(--line); }
.tb { min-height: 56px; gap: 4px; }
.logo {
  width: 34px;
  height: 34px;
  flex: none;
  display: grid;
  place-items: center;
  background: var(--acc);
  color: #140806;
  font: 900 20px Unbounded, sans-serif;
  transform: rotate(-4deg);
  margin-right: 6px;
}
.ep {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 38vw;
  background: none;
  border: 0;
  color: var(--ink);
  padding: 6px 8px;
  border-radius: 6px;
  cursor: text;
  &:hover { background: #24211e; .ep-edit { opacity: 1; } }
}
.ep-name { font-size: 17px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ep-edit { opacity: .4; flex: none; }
.saved { font-size: 12px; color: var(--mute); display: flex; align-items: center; gap: 4px; white-space: nowrap; &.dirty { color: #d9b26a; } }
.acts { display: flex; align-items: center; }
.export { min-height: 40px; font-weight: 700; padding: 0 16px; }
.drawer { background: var(--panel); }
.foot { background: transparent; color: var(--ink); }
@media (max-width: 600px) {
  .ep { max-width: 30vw; }
  .ep-name { font-size: 14px; }
}
</style>
