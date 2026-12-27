<template>
  <div>
    <div class="lbl">{{ t('look.head') }}</div>
    <div class="heads">
      <button v-for="h in heads" :key="h.value" type="button" class="head-btn" :class="{ on: look.head === h.value }" :aria-pressed="look.head === h.value ? 'true' : 'false'" @click="setHead(h.value)">
        <!-- малка рисунка на главата с цветовете на куклата (снимката — икона, ако още няма) -->
        <canvas v-if="h.value !== 'photo' || look.photo" :ref="el => (thumbs[h.value] = el)" width="96" height="84" class="thumb" aria-hidden="true" />
        <q-icon v-else name="add_a_photo" size="22px" class="thumb-icon" />
        <span>{{ h.label }}</span>
      </button>
    </div>
    <q-btn v-if="look.head === 'photo'" unelevated no-caps color="secondary" text-color="dark" icon="add_a_photo" class="full-width q-mt-sm" :label="t('photoPuppet.adjust')" @click="$emit('photo')" />

    <div class="row q-col-gutter-sm">
      <div v-if="hasStyle" class="col-6">
        <div class="lbl">{{ t('look.style') }}</div>
        <q-select v-model="look.style" :options="styles" emit-value map-options dense filled dark options-dense />
      </div>
      <div class="col-6">
        <div class="lbl">{{ t('look.body') }}</div>
        <q-select v-model="look.body" :options="bodies" emit-value map-options dense filled dark options-dense />
      </div>
    </div>

    <div class="lbl">{{ t('look.skin') }}</div>
    <div class="row q-gutter-sm">
      <q-btn
        v-for="c in skins" :key="c" round unelevated size="13px"
        :style="{ background: c }" :class="{ picked: look.skin === c }"
        :aria-label="t('look.skin') + ' ' + c" @click="look.skin = c"
      />
    </div>

    <div class="row q-col-gutter-sm q-mt-sm">
      <div class="col-4">
        <div class="lbl">{{ t('look.cloth') }}</div>
        <ColorButton v-model="look.cloth" :palette="clothPalette" />
      </div>
      <div class="col-4">
        <div class="lbl">{{ t('look.accent') }}</div>
        <ColorButton v-model="look.acc" :palette="accentPalette" />
      </div>
      <div class="col-4">
        <div class="lbl">{{ t('look.hair') }}</div>
        <ColorButton v-model="look.hair" :palette="hairPalette" />
      </div>
    </div>

    <div v-if="look.head === 'human'" class="lbl">{{ t('look.paint') }}</div>
    <q-btn-toggle v-if="look.head === 'human'" v-model="look.paint" :options="paints" v-bind="seg" dense />

    <div class="q-mt-sm column">
      <q-toggle v-if="human" v-model="look.glasses" :label="t('look.glasses')" color="primary" />
      <q-toggle v-if="look.head === 'human'" v-model="look.beard" :label="t('look.beard')" color="primary" />
      <q-toggle v-if="look.head === 'human'" v-model="look.pierce" :label="t('look.pierce')" color="primary" />
      <q-toggle v-model="look.phones" :label="t('look.phones')" color="primary" />
    </div>

    <!-- запазени визии -->
    <div class="lbl">{{ t('look.presets') }}</div>
    <div class="row q-gutter-xs items-center">
      <q-chip
        v-for="(p, i) in P.presets" :key="p.name + i" clickable removable dense square
        :style="{ background: p.look.cloth, color: inkFor(p.look.cloth) }" icon="checkroom"
        @click="apply(p)" @remove="P.presets.splice(i, 1)"
      >
        {{ p.name }}
        <q-tooltip>{{ t('look.apply') }}</q-tooltip>
      </q-chip>
      <q-btn flat dense no-caps icon="add" :label="t('look.saveThis')" color="secondary">
        <q-popup-edit v-slot="scope" :model-value="''" auto-save buttons :label-set="t('common.save')" :label-cancel="t('common.cancel')" @save="savePreset">
          <q-input v-model="scope.value" dense autofocus dark :label="t('look.presetName')" maxlength="24" @keyup.enter="scope.set" />
        </q-popup-edit>
      </q-btn>
    </div>
  </div>
</template>

<script setup>
import ColorButton from '@/components/ColorButton.vue'
import { P, ui } from '@/host/settings.js'
import { inkFor } from '@/host/util.js'
import { fullLook, drawHost, ANIMALS } from '@/host/character.js'
import { computed, watchEffect, reactive, watch, nextTick, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

/** look — реактивен обект от settings (S.host или S.guest); променяме полетата му директно. */
const props = defineProps({ look: { type: Object, required: true } })
defineEmits(['photo']) // „Нагласи снимката“ — отваря прозореца за водещ от снимка

// по-старите визии нямат новите полета — допълват се, за да работят полетата за избор
watchEffect(() => {
  const full = fullLook(props.look)
  for (const k in full) if (!(k in props.look)) props.look[k] = full[k]
})
const human = computed(() => props.look.head === 'human' || props.look.head === 'photo')
function setHead (h) {
  props.look.head = h
  if (h === 'photo' && !props.look.photo) return
  if (NO_STYLE.includes(h)) props.look.style = 'none'
  if (h === 'skull' && props.look.style === 'none') props.look.style = 'hood'
}
// глави, на които прическа и шапка не стават — изборът им се скрива
const NO_STYLE = ['robot', 'alien', ...ANIMALS]
const hasStyle = computed(() => props.look.head !== 'photo' && !NO_STYLE.includes(props.look.head))
const heads = computed(() => ['human', 'skull', 'robot', 'alien', 'cat', 'dog', 'bear', 'photo'].map(value => ({ value, label: t('head.' + value) })))

// рисунките на бутоните: глава с цветовете на тази кукла, неподвижна
const thumbs = reactive({})
const still = { mouth: 0, wide: 0.5, blink: 0, kick: 0, lookX: 0, lookY: 0, headX: 0, headY: 0, tilt: 0, squash: 0, hair: 0, bodyY: 0, exp: { brow: 0, browY: 0, smile: 0.35, eye: 1, mouth: 0 } }
function drawThumbs () {
  for (const [head, c] of Object.entries(thumbs)) {
    const g = c?.getContext?.('2d')
    if (!g) continue
    g.clearRect(0, 0, c.width, c.height)
    const look = { ...fullLook(props.look), head, body: 'none', phones: false }
    if (head !== props.look.head && NO_STYLE.includes(head)) look.style = 'none'
    try { drawHost(g, still, look, 0, { x: c.width / 2, y: 50, k: 0.21 }) } catch { /* снимката още се зарежда */ }
  }
}
onMounted(() => nextTick(drawThumbs))
watch(() => [props.look.skin, props.look.hair, props.look.acc, props.look.style, props.look.paint, props.look.beard, props.look.glasses, props.look.photo, ui.imgVer], () => nextTick(drawThumbs))
const bodies = computed(() => ['hoodie', 'jacket', 'tee', 'none'].map(v => ({ label: t('body.' + v), value: v })))
const paints = computed(() => ['none', 'corpse', 'lips'].map(v => ({ label: t('paint.' + v), value: v })))
function apply (p) { Object.assign(props.look, JSON.parse(JSON.stringify(p.look))) }
function savePreset (name) {
  name = (name || '').trim()
  if (!name) return
  const look = JSON.parse(JSON.stringify(props.look))
  const i = P.presets.findIndex(p => p.name === name)
  if (i >= 0) P.presets[i].look = look
  else P.presets.push({ name, look })
}

const seg = {
  spread: true, noCaps: true, unelevated: true,
  color: 'grey-10', textColor: 'grey-4', toggleColor: 'secondary', toggleTextColor: 'dark'
}
const styles = computed(() => ['hood', 'mohawk', 'beanie', 'mask', 'long', 'bob', 'cap', 'afro', 'bun', 'spikes', 'bald', 'none'].map(v => ({ label: t('style.' + v), value: v })))
const skins = computed(() => ({
  robot: ['#9aa6b2', '#c9a86a', '#6f7f8f', '#d0d4d8', '#b5523b'],
  alien: ['#7bd17a', '#8fb3ff', '#c77dff', '#6ee7d6', '#b3b3b3'],
  cat: ['#e08a3c', '#3a3a3a', '#d9d2c0', '#8a6a4f', '#b0b0b0'],
  bear: ['#7a5232', '#3b2a1e', '#e9e3d6', '#a0703c', '#2b2b2b'],
  dog: ['#d9a066', '#f1e3c8', '#8a5a36', '#3a2b22', '#c9c2b8'],
  skull: ['#ece5d6', '#d9d2c0', '#c9c2b0', '#f6f1e6', '#b8b0a0']
})[props.look.head] || ['#f1c7a6', '#e0a982', '#c68863', '#9a6343', '#6b432c'])
const hairPalette = ['#16110e', '#3a2416', '#6b3a1e', '#b3122e', '#e8c26a', '#d9d4cc', '#39d353', '#38e1ff']
const clothPalette = ['#1f1e24', '#111111', '#3b3f46', '#5b1f1f', '#23402f', '#1e2f52', '#4a3a2a', '#d9d2c0']
const accentPalette = ['#ff4d2e', '#f0d64a', '#ee5fa0', '#7dff6a', '#4fc3ff', '#b388ff', '#ffffff', '#ff9e1f']
</script>

<style scoped lang="scss">
.lbl {
  font-size: 13px;
  color: var(--mute);
  margin: 14px 0 6px;
  &:first-child { margin-top: 4px; }
}
.picked { box-shadow: 0 0 0 3px var(--panel), 0 0 0 5px var(--paper); }
.heads { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.head-btn {
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  padding: 6px 2px; border: 1px solid var(--line); border-radius: 6px;
  background: #1a1817; color: var(--ink); font: 500 11px Rubik, sans-serif; cursor: pointer;
  span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  &:hover { border-color: #8a8279; }
  &.on { border-color: var(--acc); background: rgba(255, 77, 46, .14); }
  .thumb { width: 48px; height: 42px; display: block; }
  .thumb-icon { height: 42px; display: grid; place-items: center; color: var(--mute); }
}
</style>
