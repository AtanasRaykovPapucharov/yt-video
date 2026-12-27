<template>
  <!-- истински снимки на плакатите отзад + голяма снимка, докато водещият е в ъгъла -->
  <div class="photos">
    <div class="lbl">{{ t('photos.posters') }}</div>
    <div class="slots">
      <div
        v-for="i in count" :key="i" class="slot" :class="{ over: over === i }"
        role="button" tabindex="0" :aria-label="S.photos[i - 1] ? t('photos.change', { n: i }) : t('photos.add', { n: i })"
        @click="pick(i - 1)" @keydown.enter="pick(i - 1)"
        @dragover.prevent.stop="over = i" @dragleave="over = 0" @drop.prevent.stop="dropOn(i - 1, $event)"
      >
        <q-spinner v-if="working.has(i - 1)" size="20px" color="primary" />
        <img v-else-if="thumb(S.photos[i - 1])" :src="thumb(S.photos[i - 1])" alt="" :class="{ xerox: S.photoStyle === 'xerox' }">
        <q-icon v-else name="add_photo_alternate" size="20px" />
        <span class="n">{{ i }}</span>
        <q-btn
          v-if="S.photos[i - 1]" round dense unelevated size="8px" icon="close" color="dark" class="x"
          :aria-label="t('photos.remove', { n: i })" @click.stop="S.photos[i - 1] = ''"
        />
      </div>
    </div>
    <div class="row items-center q-mt-xs">
      <q-btn flat dense no-caps icon="collections" color="secondary" :label="t('photos.many')" :loading="manyBusy" @click="pickMany" />
      <q-space />
      <q-btn v-if="S.photos.some(Boolean)" flat dense no-caps color="grey-5" :label="t('photos.clear')" @click="S.photos = S.photos.map(() => '')" />
    </div>
    <q-toggle v-model="S.photoStyle" true-value="xerox" false-value="color" color="primary" dense :label="t('photos.xerox')" class="q-mt-xs" />
    <p v-if="S.bg !== 'basement'" class="note">
      {{ t('photos.onlyBasement') }}
      <q-btn flat dense no-caps color="secondary" :label="t('photos.toBasement')" @click="S.bg = 'basement'" />
    </p>

    <div class="lbl">{{ t('photos.pip') }}</div>
    <div class="row items-center no-wrap q-gutter-x-sm">
      <div
        class="slot wide" :class="{ over: over === 'pip' }" role="button" tabindex="0"
        :aria-label="S.pipPhoto ? t('photos.pipChange') : t('photos.pipAdd')"
        @click="pick('pip')" @keydown.enter="pick('pip')"
        @dragover.prevent.stop="over = 'pip'" @dragleave="over = 0" @drop.prevent.stop="dropOn('pip', $event)"
      >
        <q-spinner v-if="working.has('pip')" size="22px" color="primary" />
        <img v-else-if="thumb(S.pipPhoto)" :src="thumb(S.pipPhoto)" alt="" :class="{ xerox: S.photoStyle === 'xerox' }">
        <q-icon v-else name="wallpaper" size="22px" />
        <q-btn
          v-if="S.pipPhoto" round dense unelevated size="8px" icon="close" color="dark" class="x"
          :aria-label="t('photos.pipRemove')" @click.stop="S.pipPhoto = ''"
        />
      </div>
      <span class="note col">{{ t('photos.pipNote') }}</span>
    </div>

    <input ref="input" type="file" accept="image/*" hidden :multiple="target === 'many'" @change="onFile">
  </div>
</template>

<script setup>
import { ref, reactive, computed, useTemplateRef, nextTick } from 'vue'
import { Notify } from 'quasar'
import { S, ui } from '@/host/settings.js'
import { addImage, fillPosters, getImages, isImage } from '@/host/photos.js'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const input = useTemplateRef('input')
const target = ref(0) // номер на плакат | 'pip' | 'many'
const over = ref(0)
// докато снимка се смалява (голяма снимка от телефон — секунда-две): въртележка в мястото ѝ
const working = reactive(new Set())
const manyBusy = ref(false)
// при Shorts се виждат 4 плаката, иначе 5
const count = computed(() => (S.fmt === 'v' ? 4 : 5))

const thumb = id => { void ui.imgVer; return (id && getImages()[id]?.url) || '' }

async function pick (to) {
  target.value = to
  await nextTick()
  input.value?.click()
}
const pickMany = () => pick('many')

async function put (to, file) {
  if (!isImage(file)) {
    Notify.create({ message: t('photos.notImage', { name: file.name }), color: 'grey-9', position: 'top' })
    return
  }
  working.add(to)
  const id = await addImage(file).finally(() => working.delete(to))
  if (!id) { Notify.create({ message: t('photos.cantRead', { name: file.name }), color: 'negative', position: 'top' }); return }
  if (to === 'pip') S.pipPhoto = id
  else S.photos[to] = id
}

async function onFile (e) {
  const list = [...(e.target.files || [])]
  e.target.value = ''
  if (!list.length) return
  if (target.value === 'many') {
    manyBusy.value = true
    // празните плакати, които ще се попълнят — с въртележка
    S.photos.forEach((p, i) => { if (!p && i < count.value && working.size < list.length) working.add(i) })
    const n = await fillPosters(list.filter(isImage), count.value).finally(() => { working.clear(); manyBusy.value = false })
    if (n < list.length) Notify.create({ message: t('photos.full'), color: 'grey-9', position: 'top' })
  } else {
    await put(target.value, list[0])
  }
}

function dropOn (to, e) {
  over.value = 0
  ui.dragging = false
  const f = e.dataTransfer?.files?.[0]
  if (f) put(to, f)
}
</script>

<style scoped lang="scss">
.lbl { font-size: 13px; color: var(--mute); margin: 14px 0 6px; }
.slots { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
.slot {
  position: relative;
  aspect-ratio: 3 / 4;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px dashed #4a443e;
  border-radius: 5px;
  background: #1a1817;
  color: var(--mute);
  cursor: pointer;
  overflow: hidden;
  &:hover, &:focus-visible { border-color: var(--acc); color: var(--ink); outline: none; }
  &.over { border: 2px solid var(--acc); background: rgba(255, 77, 46, .12); }
  &.wide { aspect-ratio: 16 / 9; width: 120px; flex: none; }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  img.xerox { filter: grayscale(1) contrast(1.8); }
  .n { position: absolute; left: 4px; bottom: 2px; font: 600 10px Rubik, sans-serif; color: #fff; text-shadow: 0 1px 2px #000; }
  .x { position: absolute; top: 2px; right: 2px; opacity: .85; }
}
.note { font-size: 12px; color: var(--mute); margin: 6px 0 0; }
</style>
