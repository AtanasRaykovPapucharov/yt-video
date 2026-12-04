<template>
  <div class="fullscreen bg-dark-page text-white text-center q-pa-md flex flex-center">
    <div>
      <div class="display" style="font-size: 30vh; line-height: 1">404</div>
      <div class="text-h5 q-mt-md" style="opacity: .6">{{ t('notFound.text') }}</div>
      <q-btn class="q-mt-xl" color="primary" text-color="dark" unelevated to="/" :label="t('notFound.back')" no-caps />
    </div>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
const { t } = useI18n()
</script>
