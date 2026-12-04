<template>
  <q-page class="pg">
    <HostStage />
    <TransportBar />
    <PuppeteerBar />
    <MixerPanel />
    <OutputCard />
    <HowToCard />
  </q-page>
</template>

<script setup>
import HostStage from '@/components/HostStage.vue'
import TransportBar from '@/components/TransportBar.vue'
import PuppeteerBar from '@/components/PuppeteerBar.vue'
import MixerPanel from '@/components/MixerPanel.vue'
import OutputCard from '@/components/OutputCard.vue'
import HowToCard from '@/components/HowToCard.vue'
</script>

<style scoped lang="scss">
.pg {
  padding: 16px max(2vw, 12px) 40px;
  max-width: 1400px;
  margin: 0 auto;
}
</style>
