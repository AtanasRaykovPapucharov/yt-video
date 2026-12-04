// Облак (Supabase) — пуска се само ако е настроен при build.
import { defineBoot } from '#q-app'
import { watch } from 'vue'
import { ui } from '@/host/settings.js'
import { initCloud, cloudConfigured } from '@/host/cloud.js'
import { syncAll } from '@/host/episodes.js'

export default defineBoot(() => {
  if (!cloudConfigured()) return
  initCloud()
  // при вход: качи това, което е само в браузъра
  watch(() => ui.cloud.user?.id, (id, was) => { if (id && id !== was) syncAll() })
})
