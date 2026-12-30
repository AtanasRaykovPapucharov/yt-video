<template>
  <q-layout view="hHh lpR lFr" class="studio">
    <q-header class="ug-head">
      <q-toolbar class="tb">
        <!-- ляво: епизодът -->
        <div class="side left">
          <!-- обратно към Game Book Hub (блокът „Apps“; само логото – лентата е тясна) -->
          <gbh-hub-link to="apps" compact style="flex: none"></gbh-hub-link>
          <!-- настройките: бутонът е вляво от логото, чекмеджето се отваря отляво -->
          <q-btn
            flat round dense icon="tune" class="settings-btn" :class="{ on: ui.settings }"
            :aria-label="t('layout.settings')" :aria-expanded="ui.settings ? 'true' : 'false'" @click="ui.settings = !ui.settings"
          >
            <q-tooltip>{{ t('layout.settingsTip') }}</q-tooltip>
          </q-btn>
          <div class="logo" aria-hidden="true">Ъ</div>
          <button type="button" class="ep" :title="t('layout.rename', { name: epName })">
            <span class="ep-name display">{{ epName }}</span>
            <q-icon name="edit" size="14px" class="ep-edit" />
            <q-popup-edit v-slot="scope" v-model="ui.episode.name" auto-save buttons :label-set="t('common.done')" :label-cancel="t('common.cancel')" :validate="v => !!v.trim()">
              <q-input v-model="scope.value" dense autofocus dark :label="t('layout.episodeName')" maxlength="60" @keyup.enter="scope.set" />
            </q-popup-edit>
          </button>
          <span class="saved gt-sm" :class="{ dirty: !ui.episode.saved }">
            <q-icon :name="savedIcon" size="15px" />
            {{ savedText }}
          </span>
        </div>

        <!-- център: епизоди, нов, миниатюра -->
        <div class="center gt-xs">
          <q-btn-toggle
            :model-value="ui.mode" :options="modes" dense no-caps unelevated class="mode q-mr-sm"
            color="grey-10" text-color="grey-4" toggle-color="secondary" toggle-text-color="dark"
            :disable="busy" :aria-label="t('mode.label')" @update:model-value="setMode"
          >
            <template #build><q-tooltip>{{ t('mode.buildTip') }}</q-tooltip></template>
            <template #live><q-tooltip>{{ t('mode.liveTip') }}</q-tooltip></template>
          </q-btn-toggle>
          <q-btn flat no-caps icon="folder_open" :label="roomy ? t('layout.episodes') : ''" :aria-label="t('layout.episodes')" :disable="busy" @click="ui.dlg.episodes = true" />
          <q-btn flat no-caps icon="add" :label="roomy ? t('layout.new') : ''" :aria-label="t('layout.newEpisode')" :disable="busy" @click="ui.dlg.welcome = true" />
          <q-btn flat no-caps icon="image" :label="roomy ? t('layout.thumbnail') : ''" :aria-label="t('layout.thumbnailLong')" @click="ui.dlg.thumb = true" />
        </div>

        <!-- дясно: език, профил, настройки, помощ, изнасяне -->
        <div class="side right">
          <q-btn-toggle
            :model-value="locale" :options="langs" dense no-caps unelevated class="lang gt-xs"
            color="transparent" text-color="grey-5" toggle-color="grey-9" toggle-text-color="white"
            :aria-label="t('layout.language')" @update:model-value="setLocale"
          />
          <q-btn v-if="ui.cloud.enabled" flat round :icon="ui.cloud.user ? 'account_circle' : 'cloud_off'" :aria-label="t('cloud.account')" @click="ui.dlg.account = true">
            <q-badge v-if="ui.cloud.syncing" floating rounded color="secondary" text-color="dark"><q-spinner size="8px" /></q-badge>
            <q-tooltip>{{ ui.cloud.user ? ui.cloud.user.email : t('cloud.signInTip') }}</q-tooltip>
          </q-btn>
          <q-btn flat round icon="help_outline" class="gt-xs" :aria-label="t('layout.help')" @click="ui.dlg.help = true">
            <q-tooltip>{{ t('layout.helpTip') }}</q-tooltip>
          </q-btn>
          <!-- телефон: епизоди / нов / миниатюра / помощ в меню -->
          <q-btn class="lt-sm" flat round dense icon="more_vert" :aria-label="t('layout.more')">
            <q-menu anchor="bottom right" self="top right">
              <q-list style="min-width: 220px">
                <q-item>
                  <q-item-section>
                    <q-btn-toggle :model-value="ui.mode" :options="modesFull" dense no-caps unelevated spread color="grey-10" text-color="grey-4" toggle-color="secondary" toggle-text-color="dark" :disable="busy" @update:model-value="setMode" />
                  </q-item-section>
                </q-item>
                <q-separator />
                <q-item clickable v-close-popup :disable="busy" @click="ui.dlg.episodes = true"><q-item-section avatar><q-icon name="folder_open" /></q-item-section><q-item-section>{{ t('layout.episodes') }}</q-item-section></q-item>
                <q-item clickable v-close-popup :disable="busy" @click="ui.dlg.welcome = true"><q-item-section avatar><q-icon name="add" /></q-item-section><q-item-section>{{ t('layout.newEpisode') }}</q-item-section></q-item>
                <q-item clickable v-close-popup @click="ui.dlg.thumb = true"><q-item-section avatar><q-icon name="image" /></q-item-section><q-item-section>{{ t('layout.thumbnailLong') }}</q-item-section></q-item>
                <q-item clickable v-close-popup @click="ui.dlg.help = true"><q-item-section avatar><q-icon name="help_outline" /></q-item-section><q-item-section>{{ t('layout.help') }}</q-item-section></q-item>
                <q-item clickable v-close-popup to="/quick"><q-item-section avatar><q-icon name="bolt" /></q-item-section><q-item-section>{{ t('quick.title') }}</q-item-section></q-item>
                <q-separator />
                <q-item>
                  <q-item-section avatar><q-icon name="translate" /></q-item-section>
                  <q-item-section>
                    <q-btn-toggle :model-value="locale" :options="langs" dense no-caps unelevated spread color="grey-10" text-color="grey-4" toggle-color="secondary" toggle-text-color="dark" @update:model-value="setLocale" />
                  </q-item-section>
                </q-item>
              </q-list>
            </q-menu>
          </q-btn>
          <q-btn
            unelevated no-caps class="export"
            :color="ui.recording ? 'white' : ui.countdown ? 'grey-8' : 'primary'"
            :text-color="ui.recording ? 'negative' : ui.countdown ? 'white' : 'dark'"
            :icon="ui.recording ? 'stop' : ui.countdown ? 'close' : ui.mode === 'live' ? 'fiber_manual_record' : 'movie'"
            :label="exportLabel" @click="startExport"
          />
        </div>
      </q-toolbar>
    </q-header>

    <!-- ляво: настройките (с бутона вляво от логото) -->
    <q-drawer v-model="ui.settings" side="left" overlay bordered :width="drawerW" class="drawer" behavior="mobile">
      <q-btn flat round dense icon="close" class="close-fixed" :aria-label="t('settings.close')" @click="ui.settings = false" />
      <q-scroll-area class="fit"><SettingsPanel /></q-scroll-area>
    </q-drawer>

    <!-- дясно: кукловодът — винаги отворен на компютър; на телефон/таблет е раздел под сцената -->
    <q-drawer v-if="!compact" v-model="ui.panel" side="right" show-if-above :breakpoint="1023" bordered :width="320" class="drawer">
      <q-scroll-area class="fit"><PuppeteerPanel /></q-scroll-area>
    </q-drawer>

    <q-page-container>
      <router-view />
    </q-page-container>

    <WelcomeDialog />
    <EpisodesDialog />
    <ThumbnailDialog />
    <HelpDialog />
    <MidiDialog />
    <ExportDialog />
    <GalleryDialog />
    <PhotoPuppetDialog />
    <AccountDialog v-if="ui.cloud.enabled" />
  </q-layout>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import SettingsPanel from '@/components/SettingsPanel.vue'
import PuppeteerPanel from '@/components/PuppeteerPanel.vue'
import WelcomeDialog from '@/dialogs/WelcomeDialog.vue'
import EpisodesDialog from '@/dialogs/EpisodesDialog.vue'
import ThumbnailDialog from '@/dialogs/ThumbnailDialog.vue'
import HelpDialog from '@/dialogs/HelpDialog.vue'
import MidiDialog from '@/dialogs/MidiDialog.vue'
import ExportDialog from '@/dialogs/ExportDialog.vue'
import GalleryDialog from '@/dialogs/GalleryDialog.vue'
import PhotoPuppetDialog from '@/dialogs/PhotoPuppetDialog.vue'
import AccountDialog from '@/dialogs/AccountDialog.vue'
import { ui } from '@/host/settings.js'
import { startExport } from '@/host/recorder.js'
import { setMode } from '@/host/live.js'
import { initApp } from '@/host/app.js'
import { LOCALES, setLocale } from '@/i18n/index.js'

const $q = useQuasar()
const { t, locale } = useI18n()
const langs = LOCALES.map(l => ({ label: l.label, value: l.value, attrs: { title: l.name, lang: l.value } }))
const wide = computed(() => $q.screen.gt.sm)
// надписи и на „Епизоди / Нов / Миниатюра“ — само ако има място до превключвателя на режима
const roomy = computed(() => $q.screen.width >= 1380)
const compact = computed(() => $q.screen.lt.md) // под 1024px: кукловодът е раздел под сцената
const drawerW = computed(() => Math.min(360, $q.screen.width - 40))
const busy = computed(() => ui.recording || ui.countdown > 0)
const epName = computed(() => ui.episode.name || t('layout.untitled'))
const savedIcon = computed(() => (!ui.episode.saved ? 'sync' : ui.cloud.user ? (ui.cloud.error ? 'cloud_off' : 'cloud_done') : 'save'))
const savedText = computed(() => {
  if (!ui.episode.saved) return t('layout.saving')
  if (ui.cloud.user) return ui.cloud.error ? t('cloud.localOnly') : t('cloud.savedCloud')
  return t('layout.saved')
})
// режим: монтаж / на живо (на тесен екран — само иконки)
const modesFull = computed(() => [
  { value: 'build', icon: 'view_timeline', label: t('mode.build'), slot: 'build' },
  { value: 'live', icon: 'sensors', label: t('mode.live'), slot: 'live' }
])
const modes = computed(() => modesFull.value.map(m => ({ ...m, label: wide.value ? m.label : '', attrs: { 'aria-label': m.label } })))
const exportLabel = computed(() => {
  if (ui.recording) return t('layout.stop') + ' · ' + ui.recTime
  if (ui.countdown) return t('common.cancel')
  if (ui.mode === 'live') return $q.screen.gt.xs ? t('live.rec') : t('live.recShort')
  return $q.screen.gt.xs ? t('layout.export') : t('layout.exportShort')
})

onMounted(async () => {
  const restored = await initApp()
  if (!restored) ui.dlg.welcome = true
})
</script>

<style scoped lang="scss">
.ug-head { background: var(--bg); border-bottom: 1px solid var(--line); }
.tb {
  min-height: 56px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); // средата е точно в центъра
  gap: 8px;
  padding: 0 8px;
}
.side { display: flex; align-items: center; gap: 4px; min-width: 0; }
.right { justify-content: flex-end; }
.center { display: flex; align-items: center; gap: 2px; }
.mode { border: 1px solid var(--line); border-radius: 6px; :deep(.q-btn) { padding: 0 10px; min-height: 32px; font-weight: 600; } }
.settings-btn { color: var(--ink); &.on { color: var(--acc); background: #24211e; } }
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
  margin: 0 4px;
}
.ep {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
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
.lang { border: 1px solid var(--line); border-radius: 6px; margin-right: 4px; :deep(.q-btn) { min-width: 38px; font-weight: 600; } }
.export { min-height: 40px; font-weight: 700; padding: 0 16px; margin-left: 4px; white-space: nowrap; :deep(.q-btn__content) { flex-wrap: nowrap; } }
.drawer { background: var(--panel); }
// бутонът за затваряне остава на мястото си, докато превърташ (чекмеджето е неговият контейнер)
.close-fixed {
  position: fixed;
  top: 8px;
  right: 8px;
  z-index: 5;
  background: rgba(29, 27, 25, .92);
  color: var(--ink);
  box-shadow: 0 0 0 1px var(--line);
}
@media (max-width: 1100px) {
  .ep-name { font-size: 15px; }
}
@media (max-width: 599px) {
  .tb { grid-template-columns: minmax(0, 1fr) auto; gap: 2px; padding: 0 4px; }
  .logo { display: none; }
  .ep-name { font-size: 14px; }
  .export { padding: 0 10px; }
}
</style>
