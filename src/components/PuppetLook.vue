<template>
  <div>
    <div class="lbl">Визия</div>
    <q-btn-toggle v-model="look.style" :options="styles" v-bind="seg" dense class="q-py-xs" />

    <div class="lbl">Тон на кожата</div>
    <div class="row q-gutter-sm">
      <q-btn
        v-for="c in skins" :key="c" round unelevated size="13px"
        :style="{ background: c }" :class="{ picked: look.skin === c }"
        :aria-label="'Тон на кожата ' + c" @click="look.skin = c"
      />
    </div>

    <div class="row q-col-gutter-sm q-mt-sm">
      <div class="col-6">
        <div class="lbl">Дреха</div>
        <ColorButton v-model="look.cloth" :palette="clothPalette" />
      </div>
      <div class="col-6">
        <div class="lbl">Акцент</div>
        <ColorButton v-model="look.acc" :palette="accentPalette" />
      </div>
    </div>

    <div class="q-mt-sm column">
      <q-toggle v-model="look.glasses" label="Тъмни очила" color="primary" />
      <q-toggle v-model="look.pierce" label="Пиърсинг" color="primary" />
      <q-toggle v-model="look.phones" label="Слушалки на врата" color="primary" />
    </div>

    <!-- запазени визии -->
    <div class="lbl">Запазени визии</div>
    <div class="row q-gutter-xs items-center">
      <q-chip
        v-for="(p, i) in P.presets" :key="p.name + i" clickable removable dense square
        :style="{ background: p.look.cloth, color: inkFor(p.look.cloth) }" icon="checkroom"
        @click="apply(p)" @remove="P.presets.splice(i, 1)"
      >
        {{ p.name }}
        <q-tooltip>Сложи тази визия</q-tooltip>
      </q-chip>
      <q-btn flat dense no-caps icon="add" label="Запази тази" color="secondary">
        <q-popup-edit v-slot="scope" :model-value="''" auto-save buttons label-set="Запази" label-cancel="Откажи" @save="savePreset">
          <q-input v-model="scope.value" dense autofocus dark label="Име на визията" maxlength="24" @keyup.enter="scope.set" />
        </q-popup-edit>
      </q-btn>
    </div>
  </div>
</template>

<script setup>
import ColorButton from '@/components/ColorButton.vue'
import { P } from '@/host/settings.js'
import { inkFor } from '@/host/util.js'

/** look — реактивен обект от settings (S.host или S.guest); променяме полетата му директно. */
const props = defineProps({ look: { type: Object, required: true } })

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
const styles = [
  { label: 'Качулка', value: 'hood' }, { label: 'Ирокез', value: 'mohawk' },
  { label: 'Шапка', value: 'beanie' }, { label: 'Маска', value: 'mask' }
]
const skins = ['#f1c7a6', '#e0a982', '#c68863', '#9a6343', '#6b432c']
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
</style>
