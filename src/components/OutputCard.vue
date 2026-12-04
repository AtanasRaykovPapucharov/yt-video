<template>
  <q-card v-if="ui.outUrl" flat bordered class="card q-mt-md">
    <q-card-section class="row q-col-gutter-md items-center">
      <div class="col-12 col-sm-7">
        <video :src="ui.outUrl" controls playsinline class="vid" />
      </div>
      <div class="col-12 col-sm-5">
        <div class="display h3">Видеото е готово</div>
        <p class="muted">{{ ui.outInfo }}</p>
        <q-btn color="primary" text-color="dark" unelevated no-caps icon="download" label="Свали видео" @click="saveVideo" />
        <p class="muted q-mt-sm">{{ ui.saveMsg }}</p>
      </div>
    </q-card-section>
  </q-card>
</template>

<script setup>
import { ui } from '@/host/settings.js'
import { saveVideo } from '@/host/recorder.js'
</script>

<style scoped lang="scss">
.card { background: var(--panel); border-color: var(--line); }
.vid { width: 100%; max-height: 50vh; background: #000; border-radius: 6px; display: block; }
.h3 { font-size: 20px; line-height: 1.1; margin: 0 0 6px; }
</style>
