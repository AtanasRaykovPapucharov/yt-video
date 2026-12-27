<template>
  <q-page :style-fn="fill" class="studio-page">
    <!-- компютър (от 1024px): сцена горе, пътечки долу; делителят се влачи и се запомня -->
    <q-splitter
      v-if="!compact"
      v-model="split" horizontal unit="%" :limits="[25, 88]" class="split"
      separator-class="sep" before-class="before" after-class="after"
    >
      <template #before>
        <div class="stage-wrap"><StageView @pick="pick" /></div>
      </template>
      <template #separator>
        <div class="grip" :title="t('layout.splitTip')" @dblclick="split = 68">
          <q-icon name="drag_handle" size="18px" />
        </div>
      </template>
      <template #after>
        <LivePanel v-if="ui.mode === 'live'" />
        <TimelinePanel v-else />
      </template>
    </q-splitter>

    <!-- телефон/таблет: сцена, лента за пускане, раздели „Пътечки“ / „Кукловод“ -->
    <div v-else class="m" :class="{ side }">
      <div class="m-stage" :class="S.fmt === 'v' ? 'tall' : 'wide'"><StageView @pick="pick" /></div>
      <div class="m-controls">
        <TransportBar v-if="ui.mode !== 'live'" big />
        <q-tabs
          v-model="tab" dense no-caps align="justify" class="m-tabs"
          active-color="primary" indicator-color="primary" :aria-label="t('layout.sections')"
        >
          <q-tab name="tracks" :icon="ui.mode === 'live' ? 'mic' : 'view_timeline'" :label="ui.mode === 'live' ? t('live.mics') : t('layout.tracks')" />
          <q-tab name="puppet" icon="theater_comedy" :label="t('layout.puppeteer')">
            <q-badge v-if="ui.take" floating rounded color="negative" :label="t('tl.take')" />
          </q-tab>
        </q-tabs>
        <div class="m-panel">
          <LivePanel v-if="ui.mode === 'live'" v-show="tab === 'tracks'" compact />
          <TimelinePanel v-else v-show="tab === 'tracks'" :bar="false" />
          <PuppeteerPanel v-show="tab === 'puppet'" />
        </div>
      </div>
    </div>

    <input ref="fileInput" type="file" multiple accept="audio/*,video/*,.mp3,.m4a,.wav,.ogg,.flac" hidden @change="onFile">
  </q-page>
</template>

<script setup>
import { computed, useTemplateRef } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import StageView from '@/components/StageView.vue'
import TimelinePanel from '@/components/TimelinePanel.vue'
import TransportBar from '@/components/TransportBar.vue'
import PuppeteerPanel from '@/components/PuppeteerPanel.vue'
import LivePanel from '@/components/LivePanel.vue'
import { S, P, ui } from '@/host/settings.js'
import { addFiles } from '@/host/mixer.js'

const { t } = useI18n()
const $q = useQuasar()

// под 1024px — „етажи“ вместо делител и чекмедже
const compact = computed(() => $q.screen.lt.md)
// телефон легнал: сцената вляво, разделите вдясно
const side = computed(() => $q.screen.width > $q.screen.height && $q.screen.height < 600)

// страницата заема точно мястото под горната лента
const fill = (offset, height) => ({ height: `${height - offset}px` })

const split = computed({
  get: () => P.split,
  set: v => { P.split = Math.round(v * 10) / 10 }
})
const tab = computed({
  get: () => P.mtab,
  set: v => { P.mtab = v }
})

const fileInput = useTemplateRef('fileInput')
let target = 'narr'
function pick (id) { target = id; fileInput.value?.click() }
function onFile (e) {
  const list = [...(e.target.files || [])]
  e.target.value = ''
  if (list.length) addFiles(target, list)
}
</script>

<style scoped lang="scss">
.studio-page { display: flex; min-height: 0 !important; }
.split { flex: 1 1 auto; height: 100%; width: 100%; }
.split :deep(.before) { overflow: hidden; }
.split :deep(.after) { overflow: auto; background: #171615; }
.split :deep(.sep) {
  background: #171615;
  border-top: 1px solid var(--line);
  height: 12px !important;
  &:hover, &:active { background: #24211e; }
}
.stage-wrap { height: 100%; padding: 12px; display: flex; }
.grip {
  width: 56px;
  height: 12px;
  display: grid;
  place-items: center;
  color: #8a8279;
  cursor: row-resize;
}

// ---------------------------------------------------------------- телефон / таблет
.m {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  width: 100%;
  min-height: 0;
}
.m-stage {
  flex: none;
  display: flex;
  padding: 8px 8px 6px;
  // 16:9 — цялата ширина, но не повече от половината височина; Shorts — висок прозорец
  &.wide { height: min(calc(100vw * 9 / 16 + 14px), 46vh); }
  &.tall { height: 44vh; }
}
.m-controls {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: #171615;
  border-top: 1px solid var(--line);
}
.m-controls > .bar { flex: none; } // лентата за пускане не се свива
.m-tabs {
  flex: none;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  :deep(.q-tab) { min-height: 48px; }
}
.m-panel {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding-bottom: env(safe-area-inset-bottom);
}
// легнал телефон: две колони
.m.side {
  flex-direction: row;
  .m-stage { height: auto; width: 56%; padding: 6px; }
  .m-controls { width: 44%; border-top: 0; border-left: 1px solid var(--line); }
}
</style>
