<template>
  <!-- пусни / позиция / дубъл / отмяна — над пътечките (компютър) или над разделите (телефон) -->
  <div class="bar" :class="{ big }" role="toolbar" :aria-label="t('tl.transport')">
    <q-btn round flat dense color="grey-4" icon="skip_previous" class="home" :size="big ? 'md' : undefined" :aria-label="t('tl.home')" :disable="!ui.dur || busy" @click="act('home')">
      <q-tooltip>{{ t('tl.home') }} · Home</q-tooltip>
    </q-btn>
    <q-btn
      round unelevated color="secondary" text-color="dark" class="play" :icon="ui.playing ? 'pause' : 'play_arrow'"
      :aria-label="ui.playing ? t('tl.pause') : t('tl.play')" :disable="!ui.dur || busy" @click="act('play')"
    >
      <q-tooltip>{{ t('act.play') }} · {{ t('keys.space') }}</q-tooltip>
    </q-btn>
    <span class="time"><b>{{ fmtPos(ui.pos) }}</b><span class="tot"> / {{ fmtDur(ui.dur) }}</span></span>

    <q-btn
      no-caps unelevated dense class="take q-px-sm" :class="{ on: ui.take }" :disable="busy"
      :aria-pressed="ui.take ? 'true' : 'false'" @click="act('take')"
    >
      <span class="dot" />{{ t('tl.take') }}<span v-if="!big" class="kbd">R</span>
      <q-tooltip max-width="280px">{{ t('tl.takeTip') }}</q-tooltip>
    </q-btn>
    <q-btn flat round dense icon="undo" color="grey-4" :disable="!ui.canUndo || busy || ui.take" :aria-label="t('act.undo')" @click="act('undo')">
      <q-tooltip>{{ t('act.undo') }} · Ctrl+Z</q-tooltip>
    </q-btn>
    <q-btn flat round dense icon="redo" color="grey-4" :disable="!ui.canRedo || busy || ui.take" :aria-label="t('act.redo')" @click="act('redo')">
      <q-tooltip>{{ t('act.redo') }} · Ctrl+Shift+Z</q-tooltip>
    </q-btn>
    <span class="sep" aria-hidden="true" />
    <q-btn flat round dense icon="content_cut" color="grey-4" class="edit" :disable="busy || ui.take || !splittable" :aria-label="t('act.split')" @click="act('split')">
      <q-tooltip>{{ t('act.split') }} · S</q-tooltip>
    </q-btn>
    <q-btn flat round dense icon="delete_outline" color="grey-4" class="edit" :disable="busy || ui.take || !ui.sel" :aria-label="t('act.del')" @click="act('del')">
      <q-tooltip>{{ t('act.del') }} · Delete</q-tooltip>
    </q-btn>
    <span v-if="ui.take" class="note">{{ ui.playing ? t('tl.takeRec') : t('tl.takeArmed') }}</span>
    <span v-else-if="ui.status" class="note">{{ ui.status }}</span>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ui } from '@/host/settings.js'
import { act, canSplit } from '@/host/actions.js'
import { fmtDur } from '@/host/util.js'

/** big — по-едри бутони за докосване (телефон/таблет) */
defineProps({ big: { type: Boolean, default: false } })

const { t } = useI18n()
const busy = computed(() => ui.recording || ui.countdown > 0)
const splittable = computed(() => canSplit(ui.pos))
const fmtPos = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`
</script>

<style scoped lang="scss">
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  min-height: 52px;
  background: #171615;
}
.time {
  font: 500 14px Rubik, sans-serif;
  font-variant-numeric: tabular-nums;
  color: var(--mute);
  white-space: nowrap;
  min-width: 96px;
  b { color: var(--ink); font-weight: 600; }
}
.take {
  background: #26231f;
  color: var(--ink);
  border: 1px solid var(--line);
  min-height: 34px;
  .dot { width: 10px; height: 10px; border-radius: 50%; background: #6a625a; margin-right: 8px; }
  &.on { background: #3a1410; border-color: #e2231a; .dot { background: #ff3b30; box-shadow: 0 0 8px #ff3b30; } }
}
.sep { width: 1px; height: 22px; background: var(--line); margin: 0 2px; }
.note { font-size: 13px; color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1 1 auto; }

// телефон: едри цели, всичко на един ред, бележката — на втори
.big {
  flex-wrap: wrap;
  gap: 4px;
  padding: 6px 8px;
  .play { width: 48px; height: 48px; }
  .time { min-width: 0; font-size: 15px; margin: 0 auto 0 4px; }
  .take { min-height: 44px; padding: 0 14px; }
  .note { flex-basis: 100%; order: 10; white-space: normal; }
  .sep { display: none; }
  :deep(.q-btn--round.q-btn--dense) { min-width: 44px; min-height: 44px; }
}
@media (max-height: 820px) {
  .bar:not(.big) { min-height: 44px; padding: 3px 12px; }
}
// тясно (телефон, или легнал телефон с две колони): без общата дължина
@media (max-width: 440px), (max-height: 599px) and (orientation: landscape) {
  .big .tot, .big .home, .big .sep { display: none; }
  .big .take { padding: 0 10px; }
}
</style>
