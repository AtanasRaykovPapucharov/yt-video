<template>
  <!-- „На живо“: микрофон за всяка кукла и запис направо във видео -->
  <div class="live" :class="{ compact }">
    <div class="bar">
      <q-btn
        unelevated no-caps class="rec" :class="{ on: ui.live.rec, paused: ui.live.paused }"
        :icon="ui.live.rec ? 'stop' : ui.countdown ? 'close' : 'fiber_manual_record'"
        :label="ui.live.rec ? t('layout.stop') + ' · ' + ui.recTime : ui.countdown ? t('common.cancel') : t('live.rec')"
        :aria-label="ui.live.rec ? t('layout.stop') : t('live.rec')" @click="toggleLiveRec"
      >
        <q-tooltip v-if="!ui.live.rec">{{ t('live.recTip') }} · R</q-tooltip>
      </q-btn>
      <q-btn
        v-if="ui.live.rec" unelevated no-caps color="grey-9" text-color="grey-2" :icon="ui.live.paused ? 'play_arrow' : 'pause'"
        :label="ui.live.paused ? t('live.resume') : t('live.pause')" @click="pauseLive"
      />
      <span v-if="ui.live.rec" class="state" :class="{ paused: ui.live.paused }">
        <span class="dot" />{{ ui.live.paused ? t('live.paused') : t('live.onAir') }}
      </span>
      <span v-else class="hint">{{ anyMic ? t('live.ready') : t('live.needMic') }}</span>
      <q-space />
      <div class="opts">
        <q-toggle v-model="P.liveKeep" dense color="primary" :disable="ui.live.rec" :label="t('live.keep')">
          <q-tooltip max-width="260px">{{ t('live.keepTip') }}</q-tooltip>
        </q-toggle>
        <q-toggle v-model="P.liveMusic" dense color="primary" :disable="ui.live.rec || !hasMusic" :label="t('live.music')">
          <q-tooltip max-width="260px">{{ hasMusic ? t('live.musicTip') : t('live.noMusic') }}</q-tooltip>
        </q-toggle>
        <q-toggle :model-value="P.liveMonitor" dense color="primary" :label="t('live.monitor')" @update:model-value="setMonitor">
          <q-tooltip max-width="260px">{{ t('live.monitorTip') }}</q-tooltip>
        </q-toggle>
      </div>
    </div>

    <div class="mics">
      <div v-for="c in people" :key="c.id" class="mic" :class="{ on: ui.live.on[c.id], hidden: c.hidden }">
        <div class="who">
          <span class="sw" :style="{ background: c.look.cloth, borderColor: c.look.acc }"><PuppetThumb :look="c.look" :exp="ui.exp[c.id]" :size="32" /></span>
          <b class="name">{{ c.label }}</b>
          <q-btn
            round unelevated size="sm" :icon="ui.live.on[c.id] ? 'mic' : 'mic_off'"
            :color="ui.live.on[c.id] ? 'primary' : 'grey-9'" :text-color="ui.live.on[c.id] ? 'dark' : 'grey-4'"
            :aria-label="(ui.live.on[c.id] ? t('live.micOff') : t('live.micOn')) + ': ' + c.label"
            :aria-pressed="ui.live.on[c.id] ? 'true' : 'false'" @click="toggleMic(c.id)"
          >
            <q-tooltip>{{ ui.live.on[c.id] ? t('live.micOff') : t('live.micOn') }}</q-tooltip>
          </q-btn>
        </div>
        <div class="meter" aria-hidden="true"><i :ref="el => (meters[c.id] = el)" /></div>
        <q-select
          :model-value="P.mics[c.id] === 'off' ? '' : P.mics[c.id]" :options="devOptions" emit-value map-options
          dense filled dark options-dense :label="t('live.device')" class="dev" @update:model-value="v => setDevice(c.id, v)"
        />
        <div class="row items-center no-wrap">
          <q-btn
            flat dense no-caps size="sm" color="secondary" icon="auto_fix_high" :label="t('settings.calibrate')"
            :disable="!ui.live.on[c.id] || !!ui.calibrating" :loading="ui.calibrating === c.voice" @click="calibrateLive(c.id)"
          />
          <q-space />
          <span v-if="c.hidden" class="small">{{ t('live.hiddenPuppet') }}</span>
        </div>
      </div>
      <button v-if="people.length < 4" type="button" class="mic add" :disabled="ui.live.rec" @click="ui.gallery = { open: true, target: 'new' }">
        <q-icon name="person_add" size="22px" />
        <span>{{ t('pp.addPuppet') }}</span>
      </button>
    </div>

    <p class="note">{{ t('live.note') }}</p>
  </div>
</template>

<script setup>
import { computed, reactive, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import PuppetThumb from '@/components/PuppetThumb.vue'
import { S, P, ui, cast } from '@/host/settings.js'
import { toggleLiveRec, pauseLive, startMic, stopMic, setDevice, setMonitor, calibrateLive, liveLevel, refreshDevices } from '@/host/live.js'

defineProps({ compact: { type: Boolean, default: false } })
const { t } = useI18n()

const people = computed(() => cast().map(c => ({
  ...c,
  hidden: S.show[c.id] === false,
  label: c.id === 'host' ? t('track.hostCap') : c.name || (c.id === 'guest' ? t('track.guestCap') : t('pp.puppetN', { n: c.id.slice(1) }))
})))
const anyMic = computed(() => Object.values(ui.live.on).some(Boolean))
const hasMusic = computed(() => S.tracks.music.length > 0)
const devOptions = computed(() => [{ label: t('live.defaultMic'), value: '' }, ...ui.live.devices.map(d => ({ label: d.label, value: d.id }))])

function toggleMic (id) {
  if (ui.live.on[id]) { stopMic(id); P.mics[id] = 'off' } else startMic(id)
}

// индикаторите за сила — без реактивност (60 пъти в секунда)
const meters = reactive({})
let raf = 0
function tick () {
  for (const id in meters) if (meters[id]) meters[id].style.width = (liveLevel(id) * 100).toFixed(1) + '%'
  raf = requestAnimationFrame(tick)
}
onMounted(() => { refreshDevices(); tick() })
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<style scoped lang="scss">
.live { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 10px; min-height: 100%; background: #171615; }
.bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.rec {
  min-height: 44px; padding: 0 18px; font-weight: 800; letter-spacing: .02em;
  background: #c21d00; color: #fff;
  &.on { background: #fff; color: #c21d00; }
}
.state {
  display: flex; align-items: center; gap: 6px; font: 700 13px Rubik, sans-serif; color: #ff6a55; text-transform: uppercase;
  .dot { width: 10px; height: 10px; border-radius: 50%; background: #ff3b30; box-shadow: 0 0 8px #ff3b30; animation: blink 1s infinite; }
  &.paused { color: #d9b26a; .dot { background: #d9b26a; box-shadow: none; animation: none; } }
}
@keyframes blink { 50% { opacity: .3; } }
.hint { color: var(--mute); font-size: 14px; }
.opts { display: flex; gap: 14px; flex-wrap: wrap; font-size: 14px; }
.mics { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
.mic {
  border: 1px solid var(--line); border-radius: 8px; padding: 10px; background: #1d1b19;
  display: flex; flex-direction: column; gap: 8px;
  &.on { border-color: var(--acc); }
  &.hidden { opacity: .6; }
  &.add {
    align-items: center; justify-content: center; color: var(--mute); border-style: dashed; cursor: pointer;
    font: 500 14px Rubik, sans-serif; min-height: 120px;
    &:hover:not(:disabled) { color: var(--ink); border-color: var(--acc); }
    &:disabled { cursor: default; opacity: .5; }
  }
}
.who { display: flex; align-items: center; gap: 8px; .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } }
.sw { width: 36px; height: 36px; border-radius: 50%; border: 2px solid; flex: none; overflow: hidden; display: grid; place-items: center; }
.meter {
  height: 6px; border-radius: 3px; background: #2a2724; overflow: hidden;
  i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, #5fbf6a, #d9b26a 70%, #ff4d2e); transition: width .06s linear; }
}
.small { font-size: 12px; color: var(--mute); }
.note { margin: 0; }
.compact { .mics { grid-template-columns: 1fr; } .opts { gap: 10px; } }
</style>
