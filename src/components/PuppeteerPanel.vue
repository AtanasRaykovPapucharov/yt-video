<template>
  <div class="pp">
    <!-- коя кукла -->
    <section>
      <div class="sec-title">Кукла <span class="kbd">Q</span></div>
      <div class="who">
        <button
          v-for="p in puppetsList" :key="p.id" type="button" class="who-btn"
          :class="{ on: ui.puppet === p.id }" :disabled="p.disabled" :aria-pressed="ui.puppet === p.id ? 'true' : 'false'"
          @click="setPuppet(p.id)"
        >
          <span class="sw" :style="{ background: p.look.cloth, borderColor: p.look.acc }">
            <ExprFace :exp="ui.exp[p.id]" :size="30" :skin="p.look.skin" />
          </span>
          <span class="who-txt">
            <b>{{ p.label }}</b>
            <small>{{ p.disabled ? 'само при интервю' : EXP_LABELS[ui.exp[p.id]] }}</small>
          </span>
        </button>
      </div>
    </section>

    <!-- изражения -->
    <section>
      <div class="sec-title">Изражение · {{ activeLabel }}</div>
      <div class="pad">
        <button
          v-for="(x, i) in EXP_ORDER" :key="x" type="button" class="pad-btn" :class="{ on: currentExp === x }"
          :aria-pressed="currentExp === x ? 'true' : 'false'" @click="act('exp:' + x)"
        >
          <ExprFace :exp="x" :size="40" />
          <span>{{ EXP_LABELS[x] }}</span>
          <span class="kbd">{{ i + 1 }}</span>
        </button>
      </div>
    </section>

    <!-- поглед и движение -->
    <section>
      <div class="sec-title">Поглед <span class="kbd">G</span></div>
      <q-btn-toggle
        :model-value="ui.gaze" :options="gazeOpts" spread no-caps unelevated dense
        color="grey-10" text-color="grey-4" toggle-color="secondary" toggle-text-color="dark"
        @update:model-value="v => act('gaze:' + v)"
      />
      <div class="muted small q-mt-xs">Или влачи по сцената — активната кукла гледа натам.</div>

      <div class="row q-col-gutter-sm q-mt-sm">
        <div class="col-6">
          <q-btn class="full-width big" no-caps unelevated :color="hbOn ? 'primary' : 'grey-10'" :text-color="hbOn ? 'dark' : 'grey-3'" :aria-pressed="ui.hb ? 'true' : 'false'" @click="act('hb')">
            <span class="nw"><q-icon name="bolt" class="q-mr-xs" />Хедбенг<span class="kbd">H</span></span>
          </q-btn>
        </div>
        <div class="col-6">
          <q-btn class="full-width big" no-caps unelevated :color="ui.lower ? 'primary' : 'grey-10'" :text-color="ui.lower ? 'dark' : 'grey-3'" :aria-pressed="ui.lower ? 'true' : 'false'" @click="act('lower')">
            <span class="nw"><q-icon name="subtitles" class="q-mr-xs" />Лента<span class="kbd">L</span></span>
          </q-btn>
        </div>
      </div>
      <div v-if="ui.autoHb && !ui.hb" class="auto-note">Автопилотът пусна хедбенг на музиката</div>
    </section>

    <!-- кадър -->
    <section>
      <div class="sec-title">Кадър</div>
      <q-btn-toggle
        v-model="S.scene" :options="sceneOpts" spread no-caps unelevated dense
        color="grey-10" text-color="grey-4" toggle-color="secondary" toggle-text-color="dark"
      />
      <div class="muted small q-mt-xs">„Авто“ показва госта, щом пътечката „Интервю“ има звук.</div>
    </section>

    <!-- автопилот и ритъм -->
    <section>
      <q-toggle v-model="P.autopilot" color="primary" class="tgl">
        <span><b>Автопилот</b><br><small class="muted">Хедбенг на силната музика, леки усмивки, докато мълчат</small></span>
      </q-toggle>
      <div class="sec-title q-mt-sm">Кимане с ритъма · {{ nodLabel }}</div>
      <q-slider v-model="S.nod" :min="0" :max="1" :step="0.05" color="primary" dense aria-label="Кимане с ритъма" />
    </section>

    <!-- контролери -->
    <section>
      <div class="sec-title">Контролери</div>
      <div class="ctrl">
        <q-icon name="piano" size="18px" :color="ui.midi.state === 'on' ? 'positive' : 'grey-6'" />
        <span class="col">{{ midiText }}</span>
        <q-btn flat dense no-caps color="secondary" :label="ui.midi.state === 'on' ? 'Настрой' : 'Свържи'" @click="ui.dlg.midi = true" />
      </div>
      <div class="ctrl">
        <q-icon name="sports_esports" size="18px" :color="ui.pad.connected ? 'positive' : 'grey-6'" />
        <span class="col">{{ ui.pad.connected ? ui.pad.name || 'Геймпад' : 'Геймпад: натисни бутон, за да го видя' }}</span>
        <q-btn flat dense no-caps color="secondary" label="Бутони" @click="ui.dlg.help = true" />
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import ExprFace from '@/components/ExprFace.vue'
import { S, P, ui, isDuo } from '@/host/settings.js'
import { act, setPuppet, EXP_ORDER, EXP_LABELS, GAZE_ORDER, GAZE_LABELS } from '@/host/actions.js'

const duo = computed(() => isDuo())
const puppetsList = computed(() => [
  { id: 'host', label: 'Водещ', look: S.host, disabled: false },
  { id: 'guest', label: 'Гост', look: S.guest, disabled: !duo.value }
])
const activeWho = computed(() => (ui.puppet === 'guest' && duo.value ? 'guest' : 'host'))
const activeLabel = computed(() => (activeWho.value === 'guest' ? 'гост' : 'водещ'))
const currentExp = computed(() => ui.exp[activeWho.value])
const hbOn = computed(() => ui.hb)
const gazeOpts = GAZE_ORDER.map(v => ({ label: GAZE_LABELS[v], value: v }))
const sceneOpts = [{ label: 'Авто', value: 'auto' }, { label: 'Соло', value: 'solo' }, { label: 'Интервю', value: 'duo' }]
const nodLabel = computed(() => (S.nod < 0.05 ? 'няма' : S.nod < 0.4 ? 'леко' : S.nod < 0.8 ? 'здраво' : 'хедбенг'))
const midiText = computed(() => ({
  on: 'MIDI: ' + (ui.midi.inputs.join(', ') || 'свързан'),
  none: 'MIDI: няма включен контролер',
  denied: 'MIDI: достъпът е отказан',
  unsupported: 'MIDI: браузърът не поддържа',
  off: 'MIDI контролер (пад, клавиатура)'
})[ui.midi.state] || 'MIDI')
</script>

<style scoped lang="scss">
.pp { padding: 6px 14px 20px; }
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
.sw { width: 38px; height: 38px; border-radius: 50%; border: 3px solid; display: grid; place-items: center; color: #111; flex: none; }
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
</style>
