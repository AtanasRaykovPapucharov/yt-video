<template>
  <div class="pp">
    <!-- коя кукла -->
    <section>
      <div class="sec-title">{{ t('pp.puppet') }} <span class="kbd">Q</span></div>
      <div class="who">
        <button
          v-for="p in puppetsList" :key="p.id" type="button" class="who-btn"
          :class="{ on: ui.puppet === p.id }" :disabled="p.disabled" :aria-pressed="ui.puppet === p.id ? 'true' : 'false'"
          @click="setPuppet(p.id)"
        >
          <span class="sw" :style="{ background: p.look.cloth, borderColor: p.look.acc }">
            <PuppetThumb :look="p.look" :exp="ui.exp[p.id]" :size="40" />
          </span>
          <span class="who-txt">
            <b>{{ p.label }}</b>
            <small>{{ p.disabled ? t(ui.mode === 'live' ? 'pp.whenMic' : 'pp.whenVoice') : t('exp.' + ui.exp[p.id]) }}</small>
          </span>
        </button>
        <button v-if="puppetsList.length < 4" type="button" class="who-btn add" @click="openGallery('new')">
          <q-icon name="person_add" size="22px" />
          <span class="who-txt"><b>{{ t('pp.addPuppet') }}</b><small>{{ t('pp.addPuppetHint') }}</small></span>
        </button>
      </div>
      <q-btn flat dense no-caps size="sm" color="secondary" icon="theater_comedy" class="q-mt-xs" :label="t('pp.changeLook', { who: labelOf(activePuppet()) })" @click="openGallery(activePuppet())" />
    </section>

    <!-- изражения -->
    <section>
      <div class="sec-title">{{ t('pp.expression') }} · {{ activeLabel }}</div>
      <div class="pad">
        <button
          v-for="(x, i) in EXP_ORDER" :key="x" type="button" class="pad-btn" :class="{ on: currentExp === x }"
          :aria-pressed="currentExp === x ? 'true' : 'false'" @click="act('exp:' + x)"
        >
          <ExprFace :exp="x" :size="40" />
          <span>{{ t('exp.' + x) }}</span>
          <span class="kbd">{{ i + 1 }}</span>
        </button>
      </div>
    </section>

    <!-- поглед и движение -->
    <section>
      <div class="sec-title">{{ t('pp.gaze') }} <span class="kbd">G</span></div>
      <q-btn-toggle
        :model-value="ui.gaze" :options="gazeOpts" spread no-caps unelevated dense
        color="grey-10" text-color="grey-4" toggle-color="secondary" toggle-text-color="dark"
        @update:model-value="v => act('gaze:' + v)"
      />
      <div class="muted small q-mt-xs">{{ t('pp.gazeHint') }}</div>

      <div class="row q-col-gutter-sm q-mt-sm">
        <div class="col-6">
          <q-btn class="full-width big" no-caps unelevated :color="hbOn ? 'primary' : 'grey-10'" :text-color="hbOn ? 'dark' : 'grey-3'" :aria-pressed="ui.hb ? 'true' : 'false'" @click="act('hb')">
            <span class="nw"><q-icon name="bolt" class="q-mr-xs" />{{ t('act.hb') }}<span class="kbd">H</span></span>
          </q-btn>
        </div>
        <div class="col-6">
          <q-btn class="full-width big" no-caps unelevated :color="ui.lower ? 'primary' : 'grey-10'" :text-color="ui.lower ? 'dark' : 'grey-3'" :aria-pressed="ui.lower ? 'true' : 'false'" @click="act('lower')">
            <span class="nw"><q-icon name="subtitles" class="q-mr-xs" />{{ t('pp.lower') }}<span class="kbd">L</span></span>
          </q-btn>
        </div>
      </div>
      <div v-if="ui.autoHb && !ui.hb" class="auto-note">{{ t('pp.autoHbNote') }}</div>
    </section>

    <!-- кадър -->
    <section>
      <div class="sec-title">{{ t('pp.shot') }}</div>
      <q-btn-toggle
        v-model="S.scene" :options="sceneOpts" spread no-caps unelevated dense
        color="grey-10" text-color="grey-4" toggle-color="secondary" toggle-text-color="dark"
      />
      <div class="muted small q-mt-xs">{{ t(ui.mode === 'live' ? 'pp.shotHintLive' : 'pp.shotHint') }}</div>

      <!-- водещият в ъгъла -->
      <q-btn class="full-width big q-mt-md" no-caps unelevated :color="ui.pip ? 'primary' : 'grey-10'" :text-color="ui.pip ? 'dark' : 'grey-3'" :aria-pressed="ui.pip ? 'true' : 'false'" @click="act('pip')">
        <span class="nw"><q-icon name="picture_in_picture_alt" class="q-mr-xs" />{{ t('pp.pip') }}<span class="kbd">P</span></span>
      </q-btn>
      <div class="pipset">
        <div class="corners" role="radiogroup" :aria-label="t('pp.pipCorner')">
          <button
            v-for="c in CORNERS" :key="c" type="button" role="radio" class="corner" :class="[c, { on: S.pipCorner === c }]"
            :aria-checked="S.pipCorner === c ? 'true' : 'false'" :aria-label="t('pp.corner.' + c)" :title="t('pp.corner.' + c)"
            @click="S.pipCorner = c"
          ><i /></button>
        </div>
        <div class="col">
          <div class="muted small">{{ t('pp.pipSize') }} · {{ Math.round(S.pipSize * 100) }}%</div>
          <q-slider v-model="S.pipSize" :min="0.25" :max="0.6" :step="0.01" color="primary" dense :aria-label="t('pp.pipSize')" />
        </div>
      </div>
      <q-toggle v-model="S.pip" dense color="primary" class="q-mt-xs" :label="t('pp.pipStart')" @update:model-value="v => { if (!ui.playing) ui.pip = v }" />
    </section>

    <!-- автопилот и ритъм -->
    <section>
      <q-toggle v-model="P.autopilot" color="primary" class="tgl">
        <span><b>{{ t('pp.autopilot') }}</b><br><small class="muted">{{ t('pp.autopilotHint') }}</small></span>
      </q-toggle>
      <div class="sec-title q-mt-sm">{{ t('pp.nod') }} · {{ nodLabel }}</div>
      <q-slider v-model="S.nod" :min="0" :max="1" :step="0.05" color="primary" dense :aria-label="t('pp.nod')" />
    </section>

    <!-- контролери -->
    <section>
      <div class="sec-title">{{ t('pp.controllers') }}</div>
      <div class="ctrl">
        <q-icon name="piano" size="18px" :color="ui.midi.state === 'on' ? 'positive' : 'grey-6'" />
        <span class="col">{{ midiText }}</span>
        <q-btn flat dense no-caps color="secondary" :label="ui.midi.state === 'on' ? t('pp.setup') : t('pp.connect')" @click="ui.dlg.midi = true" />
      </div>
      <div class="ctrl">
        <q-icon name="sports_esports" size="18px" :color="ui.pad.connected ? 'positive' : 'grey-6'" />
        <span class="col">{{ ui.pad.connected ? ui.pad.name || t('pp.gamepad') : t('pp.gamepadHint') }}</span>
        <q-btn flat dense no-caps color="secondary" :label="t('pp.buttons')" @click="ui.dlg.help = true" />
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import PuppetThumb from '@/components/PuppetThumb.vue'
import ExprFace from '@/components/ExprFace.vue'
import { S, P, ui, cast, visibleCast } from '@/host/settings.js'
import { act, setPuppet, activePuppet, EXP_ORDER, GAZE_ORDER } from '@/host/actions.js'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const CORNERS = ['tl', 'tr', 'bl', 'br']

const labelOf = id => (id === 'host' ? t('track.hostCap') : id === 'guest' ? t('track.guestCap') : t('pp.puppetN', { n: id.slice(1) }))
const puppetsList = computed(() => {
  const vis = new Set(visibleCast().map(c => c.id))
  return cast().map(c => ({ id: c.id, label: labelOf(c.id), look: c.look, disabled: !vis.has(c.id) }))
})
const activeWho = computed(() => activePuppet())
const activeLabel = computed(() => labelOf(activeWho.value).toLowerCase())
const openGallery = target => { ui.gallery = { open: true, target } }
const currentExp = computed(() => ui.exp[activeWho.value])
const hbOn = computed(() => ui.hb)
const gazeOpts = computed(() => GAZE_ORDER.map(v => ({ label: t('gaze.' + v), value: v })))
const sceneOpts = computed(() => [{ label: t('scene.auto'), value: 'auto' }, { label: t('scene.solo'), value: 'solo' }, { label: t('scene.duo'), value: 'duo' }])
const nodLabel = computed(() => t('nod.' + (S.nod < 0.05 ? 'none' : S.nod < 0.4 ? 'light' : S.nod < 0.8 ? 'hard' : 'bang')))
const midiText = computed(() => ui.midi.state === 'on'
  ? 'MIDI: ' + (ui.midi.inputs.join(', ') || t('midi.connected'))
  : t('midi.short.' + (ui.midi.state || 'off')))
</script>

<style scoped lang="scss">
.pp { padding: 6px 14px 20px; padding-top: 10px; container-type: inline-size; }
// широко (таблет, раздел „Кукловод“): 4 изражения на ред
@container (min-width: 520px) {
  .pad { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
section { padding: 12px 0; border-bottom: 1px solid var(--line); &:last-child { border-bottom: 0; } }
.sec-title { font: 600 12px Rubik, sans-serif; color: var(--mute); margin-bottom: 8px; display: flex; align-items: center; gap: 4px; }
.small { font-size: 12px; }
.who { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.who-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: #1a1816;
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  min-height: 56px;
  &.on { border-color: var(--paper); background: #2a2622; }
  &:disabled { opacity: .45; cursor: not-allowed; }
}
.sw { width: 44px; height: 44px; border-radius: 50%; border: 3px solid; display: grid; place-items: center; color: #111; flex: none; overflow: hidden; }
.who-txt { display: flex; flex-direction: column; line-height: 1.2; min-width: 0; small { color: var(--mute); font-size: 12px; } }
.pad { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.pad-btn {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 10px 6px 8px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: #1a1816;
  color: var(--ink);
  font: 500 14px Rubik, sans-serif;
  cursor: pointer;
  min-height: 84px;
  .kbd { position: absolute; top: 6px; right: 6px; margin: 0; }
  &:hover { border-color: #6a625a; }
  &.on { background: var(--paper); color: #111; border-color: var(--paper); }
  &:active { transform: scale(.97); }
}
.big { min-height: 44px; padding: 0 6px; }
.nw { white-space: nowrap; display: inline-flex; align-items: center; }
.auto-note { margin-top: 8px; font-size: 12px; color: var(--acc); }
.tgl :deep(.q-toggle__label) { line-height: 1.3; }
.ctrl { display: flex; align-items: center; gap: 8px; font-size: 13px; min-height: 40px; }
.pipset { display: flex; align-items: center; gap: 14px; margin-top: 10px; }
// малък екран 16:9 с четирите ъгъла
.corners {
  flex: none;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px;
  width: 76px;
  height: 46px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: #151413;
}
.corner {
  position: relative;
  border: 0;
  border-radius: 3px;
  background: transparent;
  cursor: pointer;
  &:hover { background: #26231f; }
  i { position: absolute; width: 14px; height: 10px; border-radius: 2px; background: #4a443e; }
  &.tl i { left: 2px; top: 2px; } &.tr i { right: 2px; top: 2px; }
  &.bl i { left: 2px; bottom: 2px; } &.br i { right: 2px; bottom: 2px; }
  &.on i { background: var(--acc); }
  &:focus-visible { outline: 2px solid var(--acc); }
}
</style>
