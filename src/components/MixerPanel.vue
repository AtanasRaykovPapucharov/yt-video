<template>
  <section class="q-mt-md">
    <div class="row items-baseline q-gutter-sm q-mb-sm">
      <div class="display h3">Пулт</div>
      <span class="muted">Три канала, обща лента. Всеки канал може да започне по-късно — напр. музика за интро.</span>
    </div>
    <div class="row q-col-gutter-md">
      <div class="col-12 col-md-4">
        <ChannelStrip id="music" title="Музика" subtitle="Ритъмът движи главите и светлините" icon="music_note">
          <q-toggle v-model="S.duck" dense color="primary" label="Приглушавай при говор" class="q-mt-sm" />
          <div class="muted small q-mt-sm">Кимане с ритъма — {{ nodLabel }}</div>
          <q-slider v-model="S.nod" :min="0" :max="1" :step="0.05" color="primary" dense aria-label="Кимане с ритъма" />
        </ChannelStrip>
      </div>
      <div class="col-12 col-sm-6 col-md-4">
        <ChannelStrip id="narr" title="Говор — разказ" subtitle="Гласът на водещия" icon="record_voice_over" allow-mic />
      </div>
      <div class="col-12 col-sm-6 col-md-4">
        <ChannelStrip id="intv" title="Говор — интервю" subtitle="Гласът на госта · включва втората кукла" icon="forum" allow-mic />
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import ChannelStrip from '@/components/ChannelStrip.vue'
import { S } from '@/host/settings.js'

const nodLabel = computed(() => S.nod < 0.05 ? 'няма' : S.nod < 0.4 ? 'леко' : S.nod < 0.8 ? 'здраво' : 'хедбенг')
</script>

<style scoped lang="scss">
.h3 { font-size: 20px; line-height: 1.1; }
.small { font-size: 13px; }
</style>
