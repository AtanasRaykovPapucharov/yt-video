<template>
  <q-card flat bordered class="strip">
    <q-card-section class="q-pb-sm">
      <div class="row items-center no-wrap q-gutter-x-sm">
        <q-icon :name="icon" size="22px" :color="active ? 'primary' : 'grey-6'" />
        <div class="col">
          <div class="display name">{{ title }}</div>
          <div class="muted small">{{ subtitle }}</div>
        </div>
      </div>
      <div class="meter q-mt-sm" aria-hidden="true"><i ref="meter" /></div>
      <div class="ellipsis small q-mt-xs" :class="active ? '' : 'muted'">{{ label }}</div>
    </q-card-section>

    <q-card-section class="q-pt-none">
      <div class="row q-gutter-xs">
        <q-btn dense no-caps unelevated color="grey-9" text-color="grey-2" icon="upload_file" label="Файл" :disable="ui.recording" @click="fileInput.click()" />
        <q-btn v-if="allowMic" dense no-caps unelevated color="grey-9" text-color="grey-2" icon="mic" label="Микрофон" :disable="ui.recording" @click="useMic(id)" />
        <q-btn v-if="active" dense flat round icon="close" color="grey-5" :aria-label="'Изчисти ' + title" :disable="ui.recording" @click="clearChannel(id)" />
        <input ref="fileInput" type="file" :accept="accept" hidden @change="onFile">
      </div>

      <div class="row items-center no-wrap q-gutter-x-sm q-mt-sm">
        <q-icon name="volume_up" color="grey-6" size="18px" />
        <q-slider v-model="mix.vol" :min="0" :max="1.5" :step="0.05" color="primary" dense class="col" :aria-label="'Сила ' + title" />
      </div>
      <q-input
        v-model.number="mix.offset" type="number" :min="0" :step="0.5" dense filled dark suffix="сек"
        label="Започва след" :disable="ch.kind !== 'file' || ui.recording" class="q-mt-xs"
      />
      <slot />
    </q-card-section>
  </q-card>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, useTemplateRef } from 'vue'
import { S, ui } from '@/host/settings.js'
import { loadFile, useMic, clearChannel } from '@/host/mixer.js'
import { setMeter } from '@/host/renderer.js'
import { fmtDur } from '@/host/util.js'

const props = defineProps({
  id: { type: String, required: true },        // music | narr | intv
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  icon: { type: String, default: 'graphic_eq' },
  allowMic: { type: Boolean, default: false },
  accept: { type: String, default: 'audio/*,video/*' }
})

const fileInput = useTemplateRef('fileInput')
const meter = useTemplateRef('meter')
onMounted(() => setMeter(props.id, meter.value))
onBeforeUnmount(() => setMeter(props.id, null))

const ch = computed(() => ui.ch[props.id])
const mix = computed(() => S.mix[props.id])
const active = computed(() => ch.value.kind !== 'none')
const label = computed(() => ch.value.kind === 'none'
  ? 'Празен'
  : ch.value.kind === 'mic' ? ch.value.name : `${ch.value.name} · ${fmtDur(ch.value.dur)}`)

function onFile (e) {
  const f = e.target.files?.[0]
  e.target.value = ''
  loadFile(props.id, f)
}
</script>

<style scoped lang="scss">
.strip { background: var(--panel); border-color: var(--line); height: 100%; }
.name { font-size: 15px; line-height: 1.2; }
.small { font-size: 13px; }
.meter {
  height: 8px;
  background: #2a2622;
  border-radius: 4px;
  overflow: hidden;
  i { display: block; height: 100%; width: 0; background: var(--acc); }
}
</style>
